import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../services/db.js';
import { TelephonyRegistry, defaultTelephonyRegistry } from '../services/telephony/registry.js';
import type { TelephonyProviderName } from '../services/telephony/types.js';
import { applyWebhookEvent } from '../services/callLifecycle.js';
import { enqueueMemoryExtractionJob } from '../services/memory/jobWorker.js';

export interface WebhooksRouterOptions {
  targetDb?: DatabaseSync;
  registry?: TelephonyRegistry;
  onCallUpdated?: (orgId: string, call: any) => void;
}

export function createWebhooksRouter(options: WebhooksRouterOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;
  const registry = options.registry || defaultTelephonyRegistry;

  async function handleProviderWebhook(providerName: TelephonyProviderName, req: Request, res: Response, next: NextFunction) {
    try {
      const body = req.body || {};
      const providerCallId = String(body.CallSid || body.Sid || '').trim();
      if (!providerCallId) {
        return res.status(400).json({ error: 'Missing provider CallSid/Sid in webhook payload' });
      }

      // Resolve internal call securely by provider_call_id + provider
      const call = targetDb
        .prepare('SELECT id, organization_id FROM call_sessions WHERE provider_call_id = ? AND provider = ?')
        .get(providerCallId, providerName) as { id: string; organization_id: string | null } | undefined;

      if (!call || !call.organization_id) {
        return res.status(404).json({ error: 'Call record not found' });
      }

      // Verify provider signature using THAT call's organization credentials
      const creds = registry.getOrgCredentials(call.organization_id, providerName, targetDb);
      const adapter = registry.getProvider(providerName);
      const fullUrl = `${req.protocol}://${req.get('host') || 'localhost'}${req.originalUrl}`;

      const verified = adapter.verifyWebhook(creds, {
        headers: req.headers,
        url: fullUrl,
        body,
        rawBody: (req as any).rawBody,
      });

      if (!verified) {
        return res.status(403).json({ error: 'Invalid provider webhook signature', code: 'INVALID_WEBHOOK_SIGNATURE' });
      }

      const normalized = adapter.normalizeWebhookEvent(body);
      const result = applyWebhookEvent(call.organization_id, call.id, normalized, targetDb);

      if (result.processed && result.call?.status === 'completed') {
        enqueueMemoryExtractionJob(call.organization_id, call.id, targetDb);
      }

      if (result.processed && options.onCallUpdated && result.call) {
        options.onCallUpdated(call.organization_id, result.call);
      }

      return res.status(200).json({
        status: result.duplicate ? 'duplicate_ignored' : result.ignoredOutOfOrder ? 'out_of_order_ignored' : 'processed',
        callId: call.id,
        callStatus: result.call?.status,
      });
    } catch (err) {
      return next(err);
    }
  }

  router.post('/exotel', (req, res, next) => handleProviderWebhook('exotel', req, res, next));
  router.post('/twilio', (req, res, next) => handleProviderWebhook('twilio', req, res, next));

  return router;
}

export const webhooksRouter: Router = createWebhooksRouter();
