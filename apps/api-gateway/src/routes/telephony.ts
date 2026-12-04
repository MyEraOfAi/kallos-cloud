import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db, getAgentById, getCampaignById, getOrgWallet } from '../services/db.js';
import { normalizeE164Phone } from '../services/memory/identityService.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import { TelephonyRegistry, defaultTelephonyRegistry } from '../services/telephony/registry.js';
import type { TelephonyProviderName } from '../services/telephony/types.js';
import {
  isPhoneSuppressed,
  addSuppression,
  removeSuppression,
  isWithinCallingHoursIST,
  createTelephonyCallRecord,
  markCallInitiated,
  markCallFailed,
} from '../services/callLifecycle.js';

export interface TelephonyRouterOptions {
  targetDb?: DatabaseSync;
  jwtOpts?: JwtVerificationOptions;
  registry?: TelephonyRegistry;
  publicBaseUrl?: string;
  enforceCallingHours?: boolean;
}

export function createTelephonyRouter(options: TelephonyRouterOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;
  const registry = options.registry || defaultTelephonyRegistry;
  const requireAuth = createAuthMiddleware(options.jwtOpts || {});
  const requireOrg = createOrgMiddleware(targetDb);

  function handleInboundWebhook(providerParam: TelephonyProviderName, req: Request, res: Response) {
    const body = req.body || {};
    const provider: TelephonyProviderName = providerParam === 'exotel' ? 'exotel' : 'twilio';
    const rawTo = String(body.To || body.CallTo || '').trim();
    const rawFrom = String(body.From || body.CallFrom || '').trim();
    const providerCallId = String(body.CallSid || body.Sid || '').trim();
    const toNumber = normalizeE164Phone(rawTo);
    const fromNumber = normalizeE164Phone(rawFrom) || rawFrom || 'unknown';

    if (!toNumber || !providerCallId) {
      return res.status(400).json({ error: 'Valid receiving phone number (To/CallTo) and CallSid/Sid are required' });
    }

    // 1. Resolve receiving number to authorized organization & agent (prevents cross-tenant routing)
    const route = targetDb
      .prepare('SELECT id, organization_id, agent_id FROM phone_number_routes WHERE phone_number = ? AND provider = ? AND is_active = 1')
      .get(toNumber, provider) as { id: string; organization_id: string; agent_id: string | null } | undefined;

    if (!route) {
      console.warn(JSON.stringify({ event: 'inbound_unknown_number', provider, callSid: providerCallId }));
      return res.status(404).json({ error: 'Receiving phone number is not assigned to any active organization', code: 'UNKNOWN_RECEIVING_NUMBER' });
    }

    // 2. Provider-specific signature verification using that organization's credentials
    const creds = registry.getOrgCredentials(route.organization_id, provider, targetDb);
    const adapter = registry.getProvider(provider);
    const fullUrl = `${req.protocol}://${req.get('host') || 'localhost'}${req.originalUrl}`;

    const verified = adapter.verifyWebhook(creds, {
      headers: req.headers,
      url: fullUrl,
      body,
      rawBody: (req as any).rawBody,
    });

    if (!verified) {
      console.warn(JSON.stringify({ event: 'inbound_signature_rejected', provider, orgId: route.organization_id, callSid: providerCallId }));
      return res.status(403).json({ error: 'Invalid provider inbound webhook signature', code: 'INVALID_WEBHOOK_SIGNATURE' });
    }

    // 3. Optional timestamp replay guard (if x-kallos-webhook-ts or x-exotel-timestamp is provided)
    const tsHeader = req.headers['x-exotel-timestamp'] || req.headers['x-twilio-timestamp'];
    if (tsHeader) {
      const tsMs = Number(tsHeader) > 1e12 ? Number(tsHeader) : Number(tsHeader) * 1000;
      if (!Number.isNaN(tsMs) && Math.abs(Date.now() - tsMs) > 300_000) {
        return res.status(403).json({ error: 'Expired webhook timestamp', code: 'WEBHOOK_REPLAY_EXPIRED' });
      }
    }

    // 4. Idempotent inbound call-session creation & deduplication
    const eventKey = `${provider}:inbound:${providerCallId}`;
    const existingEvt = targetDb.prepare('SELECT id FROM webhook_events WHERE event_key = ?').get(eventKey);
    let session = targetDb
      .prepare('SELECT * FROM call_sessions WHERE organization_id = ? AND provider = ? AND provider_call_id = ?')
      .get(route.organization_id, provider, providerCallId) as Record<string, any> | undefined;

    if (!existingEvt && !session) {
      const sessionId = `call_${crypto.randomUUID()}`;
      targetDb.exec('BEGIN IMMEDIATE');
      try {
        targetDb
          .prepare(
            `INSERT INTO call_sessions
             (id, organization_id, agent_id, provider, provider_call_id, to_number, from_number, direction, status, lead_name)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'inbound', 'in_progress', 'Inbound Caller')`
          )
          .run(sessionId, route.organization_id, route.agent_id, provider, providerCallId, toNumber, fromNumber);

        targetDb
          .prepare(
            `INSERT INTO webhook_events (id, provider, event_key, call_id, organization_id, payload_json, status, processed_at)
             VALUES (?, ?, ?, ?, ?, ?, 'processed', datetime('now'))`
          )
          .run(`wevt_${crypto.randomUUID()}`, provider, eventKey, sessionId, route.organization_id, JSON.stringify({ callSid: providerCallId, toNumber }));
        targetDb.exec('COMMIT');
      } catch (err) {
        targetDb.exec('ROLLBACK');
        throw err;
      }
      session = targetDb.prepare('SELECT * FROM call_sessions WHERE id = ?').get(sessionId) as Record<string, any>;
    }

    const host = req.headers.host || 'localhost:3001';
    const wsStreamUrl = `wss://${host}/ws/telephony/media/${provider}`;
    res.type('text/xml');
    return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsStreamUrl}">
      <Parameter name="callSessionId" value="${String(session?.id || '')}" />
      <Parameter name="organizationId" value="${route.organization_id}" />
      <Parameter name="agentId" value="${String(route.agent_id || '')}" />
      <Parameter name="customerPhone" value="${fromNumber}" />
      <Parameter name="callerId" value="${toNumber}" />
    </Stream>
  </Connect>
</Response>`);
  }

  // Authenticated, tenant-routed inbound carrier webhooks
  router.post('/inbound/:provider', (req: Request, res: Response) => {
    const provider = String(req.params.provider) === 'exotel' ? 'exotel' : 'twilio';
    return handleInboundWebhook(provider, req, res);
  });

  router.post('/inbound', (req: Request, res: Response) => {
    const inferred: TelephonyProviderName =
      req.headers['x-exotel-signature'] || req.query.provider === 'exotel' ? 'exotel' : 'twilio';
    return handleInboundWebhook(inferred, req, res);
  });

  // Tenant-Scoped Receiving Phone Number Routing Management
  router.get('/numbers', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const routes = targetDb
      .prepare('SELECT id, provider, phone_number, agent_id, is_active, created_at FROM phone_number_routes WHERE organization_id = ?')
      .all(req.orgId!);
    return res.json({ numbers: routes });
  });

  router.post('/numbers', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    const { provider = 'twilio', phoneNumber, agentId } = req.body || {};
    const norm = normalizeE164Phone(phoneNumber);
    if (!norm || (provider !== 'twilio' && provider !== 'exotel')) {
      return res.status(400).json({ error: 'Valid provider (twilio|exotel) and E.164 phoneNumber are required' });
    }
    if (agentId) {
      const owned = getAgentById(req.orgId!, String(agentId), targetDb);
      if (!owned) return res.status(403).json({ error: 'Agent does not belong to this organization' });
    }
    const existing = targetDb
      .prepare('SELECT organization_id FROM phone_number_routes WHERE phone_number = ?')
      .get(norm) as { organization_id: string } | undefined;
    if (existing && existing.organization_id !== req.orgId!) {
      return res.status(409).json({ error: 'Phone number is already assigned to another organization' });
    }

    const id = `pnr_${crypto.randomUUID()}`;
    targetDb
      .prepare(
        `INSERT INTO phone_number_routes (id, organization_id, provider, phone_number, agent_id, is_active)
         VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT(phone_number) DO UPDATE SET
           agent_id = excluded.agent_id,
           provider = excluded.provider,
           is_active = 1,
           updated_at = datetime('now')`
      )
      .run(id, req.orgId!, provider, norm, agentId || null);

    const saved = targetDb.prepare('SELECT * FROM phone_number_routes WHERE phone_number = ?').get(norm);
    return res.status(201).json({ number: saved });
  });

  // GET /api/v1/telephony/providers - List configured provider readiness for active org
  router.get('/providers', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const orgId = req.orgId!;
    const exotelCreds = registry.getOrgCredentials(orgId, 'exotel', targetDb);
    const twilioCreds = registry.getOrgCredentials(orgId, 'twilio', targetDb);

    return res.json({
      providers: [
        {
          provider: 'exotel',
          configured: Boolean(exotelCreds.accountSid && exotelCreds.authToken && exotelCreds.callerId),
          callerId: exotelCreds.callerId || null,
        },
        {
          provider: 'twilio',
          configured: Boolean(twilioCreds.accountSid && twilioCreds.authToken && twilioCreds.callerId),
          callerId: twilioCreds.callerId || null,
        },
      ],
    });
  });

  // POST /api/v1/telephony/providers/:provider/test - Validate org's provider credentials
  router.post('/providers/:provider/test', requireAuth, requireOrg, requirePermission('settings:write'), async (req: AuthenticatedRequest, res: Response) => {
    const providerName = String(req.params.provider) as TelephonyProviderName;
    if (providerName !== 'exotel' && providerName !== 'twilio') {
      return res.status(400).json({ error: 'Provider must be exotel or twilio' });
    }
    const creds = registry.getOrgCredentials(req.orgId!, providerName, targetDb);
    const adapter = registry.getProvider(providerName);
    const result = await adapter.validateCredentials(creds);
    return res.status(result.valid ? 200 : 400).json(result);
  });

  // POST /api/v1/telephony/calls - Initiate real PSTN outbound call
  router.post('/calls', requireAuth, requireOrg, requirePermission('calls:trigger'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.orgId!;
      const body = req.body || {};
      const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : '';
      const agentId = typeof body.agentId === 'string' ? body.agentId.trim() : '';
      const campaignId = typeof body.campaignId === 'string' && body.campaignId.trim() ? body.campaignId.trim() : null;
      const idempotencyKey = typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim()
        : undefined;
      const requestedProvider = body.provider as TelephonyProviderName | undefined;

      if (!leadId || !agentId) {
        return res.status(400).json({ error: 'leadId and agentId are required' });
      }
      if (requestedProvider && requestedProvider !== 'exotel' && requestedProvider !== 'twilio') {
        return res.status(400).json({ error: 'provider must be exotel or twilio' });
      }

      // 1. Verify tenant-owned lead, agent, and optional campaign
      const lead = targetDb
        .prepare('SELECT * FROM leads WHERE id = ? AND organization_id = ?')
        .get(leadId, orgId) as any;
      if (!lead) {
        return res.status(404).json({ error: 'Lead not found in this organization' });
      }

      const agent = getAgentById(orgId, agentId, targetDb);
      if (!agent) {
        return res.status(404).json({ error: 'Agent not found in this organization' });
      }

      if (campaignId) {
        const campaign = getCampaignById(orgId, campaignId, targetDb);
        if (!campaign) {
          return res.status(404).json({ error: 'Campaign not found in this organization' });
        }
      }

      // 2. Compliance & Balance Guards
      if (isPhoneSuppressed(orgId, lead.phone_number, targetDb)) {
        return res.status(403).json({ error: 'Destination number is on organization DNC suppression list', code: 'SUPPRESSED_DNC' });
      }

      const enforceHours = options.enforceCallingHours ?? process.env.ENFORCE_TRAI_HOURS === 'true';
      if (!isWithinCallingHoursIST(new Date(), enforceHours)) {
        return res.status(403).json({ error: 'Outside permitted TRAI calling hours (09:00 - 21:00 IST)', code: 'OUTSIDE_CALLING_HOURS' });
      }

      const wallet = getOrgWallet(orgId, targetDb);
      if (wallet.balance_inr <= 0) {
        return res.status(402).json({ error: 'Insufficient calling wallet balance', code: 'INSUFFICIENT_BALANCE' });
      }

      // 3. Load encrypted provider credentials
      const creds = registry.getOrgCredentials(orgId, requestedProvider, targetDb);
      if (!creds.accountSid || !creds.authToken || !creds.callerId) {
        return res.status(400).json({
          error: `Telephony provider (${creds.provider}) credentials are not configured for this organization`,
          code: 'PROVIDER_NOT_CONFIGURED',
        });
      }

      // 4. Create or return idempotent call record
      const { call, deduplicated } = createTelephonyCallRecord(
        orgId,
        {
          leadId: lead.id,
          leadName: lead.first_name || 'Prospect',
          agentId,
          campaignId,
          provider: creds.provider,
          toNumber: lead.phone_number,
          fromNumber: creds.callerId,
          idempotencyKey,
        },
        targetDb
      );

      if (deduplicated) {
        return res.status(200).json({ status: 'deduplicated', call });
      }

      const baseUrl = (options.publicBaseUrl || process.env.PUBLIC_API_URL || `http://${req.headers.host || 'localhost:3001'}`).replace(/\/+$/, '');
      const wsBase = baseUrl.replace(/^http/, 'ws');
      const adapter = registry.getProvider(creds.provider);

      try {
        const initiated = await adapter.initiateCall(creds, {
          internalCallId: (call as any).id,
          toNumber: lead.phone_number,
          fromNumber: creds.callerId,
          statusCallbackUrl: `${baseUrl}/api/v1/webhooks/${creds.provider}`,
          mediaStreamUrl: `${wsBase}/ws/telephony/media/${creds.provider}`,
          record: true,
        });

        const updatedCall = markCallInitiated(
          orgId,
          (call as any).id,
          initiated.providerCallId,
          initiated.status,
          initiated.raw || {},
          targetDb
        );

        return res.status(201).json({ status: 'initiated', call: updatedCall });
      } catch (providerErr: any) {
        const failedCall = markCallFailed(orgId, (call as any).id, providerErr?.message || 'Provider rejected call', targetDb);
        return res.status(502).json({
          error: providerErr?.message || 'Telephony provider rejected call',
          code: 'PROVIDER_REJECTED',
          call: failedCall,
        });
      }
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/v1/telephony/calls - List org's telephony calls
  router.get('/calls', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const rows = targetDb
      .prepare('SELECT * FROM call_sessions WHERE organization_id = ? ORDER BY started_at DESC LIMIT ?')
      .all(req.orgId!, limit);
    return res.json({ count: rows.length, calls: rows });
  });

  // GET /api/v1/telephony/calls/:id - Get single call
  router.get('/calls/:id', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const call = targetDb
      .prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?')
      .get(String(req.params.id), req.orgId!);
    if (!call) return res.status(404).json({ error: 'Call not found' });
    return res.json({ call });
  });

  // POST /api/v1/telephony/calls/:id/terminate - Hang up live provider call
  router.post('/calls/:id/terminate', requireAuth, requireOrg, requirePermission('calls:trigger'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.orgId!;
      const call = targetDb
        .prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?')
        .get(String(req.params.id), orgId) as any;

      if (!call) return res.status(404).json({ error: 'Call not found' });

      if (call.provider_call_id && (call.provider === 'exotel' || call.provider === 'twilio')) {
        const creds = registry.getOrgCredentials(orgId, call.provider, targetDb);
        const adapter = registry.getProvider(call.provider);
        await adapter.terminateCall(creds, call.provider_call_id);
      }

      targetDb
        .prepare("UPDATE call_sessions SET status = 'cancelled', ended_at = datetime('now') WHERE id = ? AND organization_id = ?")
        .run(call.id, orgId);

      return res.json({
        status: 'cancelled',
        call: targetDb.prepare('SELECT * FROM call_sessions WHERE id = ?').get(call.id),
      });
    } catch (err) {
      return next(err);
    }
  });

  // DNC Suppression Management
  router.post('/dnc', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'opt_out';
    if (!phone) return res.status(400).json({ error: 'phone is required' });
    addSuppression(req.orgId!, phone, reason, 'dashboard', targetDb);
    return res.status(201).json({ status: 'suppressed', phone });
  });

  router.delete('/dnc', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    if (!phone) return res.status(400).json({ error: 'phone is required' });
    const removed = removeSuppression(req.orgId!, phone, targetDb);
    if (!removed) return res.status(404).json({ error: 'Number not found in suppression list' });
    return res.json({ status: 'removed', phone });
  });

  return router;
}

export const telephonyRouter: Router = createTelephonyRouter();
