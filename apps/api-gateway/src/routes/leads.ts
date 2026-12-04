import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getLeads,
  insertLead,
  updateLeadStatus,
  deleteLead,
  clearAllLeads,
  getDecryptedCredential,
  createCampaign,
} from '../services/db.js';
import { normalizeE164Phone } from '../services/memory/identityService.js';
import { isPhoneSuppressed, isWithinCallingHoursIST, recordConsent } from '../services/callLifecycle.js';
import { enqueueCampaignLeads } from '../services/campaignWorker.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';

export interface LeadsRouterOptions {
  targetDb?: DatabaseSync;
  jwtOpts?: JwtVerificationOptions;
  metaAppSecret?: string;
  enforceCallingHours?: boolean;
}

export function verifyMetaWebhookSignature(rawBody: string, sigHeader: string, appSecret: string): boolean {
  if (!rawBody || !sigHeader || !appSecret) return false;
  if (!sigHeader.startsWith('sha256=')) return false;
  const presented = sigHeader.slice('sha256='.length).trim();
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  if (presented.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(presented, 'utf8'), Buffer.from(expected, 'utf8'));
}

export function createLeadsRouter(
  targetDbOrOpts: DatabaseSync | LeadsRouterOptions = db,
  jwtOptsArg: JwtVerificationOptions = {}
): Router {
  const isOpts =
    targetDbOrOpts &&
    typeof targetDbOrOpts === 'object' &&
    ('targetDb' in targetDbOrOpts || 'metaAppSecret' in targetDbOrOpts || 'jwtOpts' in targetDbOrOpts || 'enforceCallingHours' in targetDbOrOpts);
  const targetDb = isOpts ? (targetDbOrOpts as LeadsRouterOptions).targetDb || db : (targetDbOrOpts as DatabaseSync);
  const jwtOpts = isOpts ? (targetDbOrOpts as LeadsRouterOptions).jwtOpts || {} : jwtOptsArg;
  const routerOpts = isOpts ? (targetDbOrOpts as LeadsRouterOptions) : {};

  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  // Public Meta Ads Webhook Verification (GET hub.challenge)
  router.get('/webhook', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === (process.env.META_WEBHOOK_VERIFY_TOKEN || 'kallos_meta_verify_2026')) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Verification token mismatch' });
  });

  // Authenticated Meta Lead Webhook Receiver with X-Hub-Signature-256 & Durable Dial Queue
  router.post('/webhook', (req: Request, res: Response) => {
    try {
      // Never trust organization_id from arbitrary JSON payload; require verified orgId query param
      const orgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
      if (!orgId) {
        return res.status(400).json({ error: 'orgId query parameter is required for external webhook ingestion' });
      }
      const orgExists = targetDb.prepare('SELECT id FROM organizations WHERE id = ?').get(orgId);
      if (!orgExists) {
        return res.status(404).json({ error: 'Target organization not found' });
      }

      // Resolve Meta App Secret for signature verification (fail closed if missing)
      let appSecret = (routerOpts.metaAppSecret || process.env.META_APP_SECRET || '').trim();
      if (!appSecret) {
        try {
          appSecret = (getDecryptedCredential(orgId, 'metaAppSecret', targetDb) || '').trim();
        } catch {}
      }
      if (!appSecret) {
        return res.status(503).json({ error: 'Meta webhook secret is not configured', code: 'MISSING_WEBHOOK_SECRET' });
      }

      const sigHeader = String(req.headers['x-hub-signature-256'] || '').trim();
      const rawBody = String((req as any).rawBody || '');
      if (!verifyMetaWebhookSignature(rawBody, sigHeader, appSecret)) {
        return res.status(403).json({ error: 'Invalid Meta X-Hub-Signature-256 signature', code: 'INVALID_WEBHOOK_SIGNATURE' });
      }

      const payload = req.body || {};
      let name = payload.name;
      let phone = payload.phone;
      let source = payload.source || 'Meta Webhook';
      let property = payload.property;
      let budget = payload.budget;
      let leadgenId = payload.leadgen_id || payload.eventId || '';

      if (payload.entry?.[0]?.changes?.[0]?.value) {
        const val = payload.entry[0].changes[0].value;
        source = 'Meta Instant Form';
        if (val.leadgen_id) {
          leadgenId = String(val.leadgen_id);
          name = name || `Meta Lead #${leadgenId.slice(-4)}`;
        }
        if (val.field_data && Array.isArray(val.field_data)) {
          for (const field of val.field_data) {
            if (field.name.includes('phone')) phone = field.values?.[0];
            if (field.name.includes('name')) name = field.values?.[0];
            if (field.name.includes('property') || field.name.includes('requirement')) property = field.values?.[0];
            if (field.name.includes('budget')) budget = field.values?.[0];
          }
        }
      }

      const formattedPhone = normalizeE164Phone(phone ? String(phone) : null);
      if (!formattedPhone) {
        return res.status(400).json({ error: 'Valid phone number is required in lead payload' });
      }

      const payloadHash = crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex');
      const providerEventId = leadgenId ? `meta:${orgId}:${leadgenId}` : `meta:${orgId}:${payloadHash}`;

      // 1. Deduplicate webhook event
      const dupEvent = targetDb
        .prepare('SELECT id, lead_id, status FROM lead_webhook_events WHERE provider_event_id = ?')
        .get(providerEventId) as { id: string; lead_id: string | null; status: string } | undefined;
      if (dupEvent) {
        return res.status(200).json({ status: 'duplicate_ignored', leadId: dupEvent.lead_id, queueStatus: dupEvent.status });
      }

      // 2. Deduplicate lead by normalized phone within org
      const existingLead = targetDb
        .prepare('SELECT * FROM leads WHERE organization_id = ? AND phone_number = ? LIMIT 1')
        .get(orgId, formattedPhone) as Record<string, any> | undefined;

      const savedLead =
        existingLead ||
        insertLead(
          orgId,
          {
            name: name || 'Prospective Buyer',
            phone: formattedPhone,
            source,
            property: property || '3BHK Luxury Residence',
            budget: budget || '₹1.25 Cr - ₹1.75 Cr',
            status: 'pending',
          },
          targetDb
        );

      const leadId = String((savedLead as any).id);

      // 3. Record consent if explicitly provided in verified form
      if (payload.consentGranted === true) {
        recordConsent(orgId, { leadId, phone: formattedPhone, source: 'meta_instant_form', purpose: 'telecalling' }, targetDb);
      }

      // 4. Compliance & Admission Gates (DNC, Consent, Calling Hours)
      let queueStatus: 'queued' | 'pending_calling_window' | 'rejected_dnc' | 'rejected_no_consent' = 'queued';
      let reason = 'eligible';

      const hasConsent = Boolean(
        targetDb
          .prepare("SELECT id FROM consent_records WHERE organization_id = ? AND phone_number = ? AND consent_purpose = 'telecalling' LIMIT 1")
          .get(orgId, formattedPhone)
      );

      if (isPhoneSuppressed(orgId, formattedPhone, targetDb)) {
        queueStatus = 'rejected_dnc';
        reason = 'dnc_suppressed';
      } else if (!hasConsent) {
        queueStatus = 'rejected_no_consent';
        reason = 'telecalling_consent_missing';
      } else if (!isWithinCallingHoursIST(new Date(), routerOpts.enforceCallingHours ?? true)) {
        queueStatus = 'pending_calling_window';
        reason = 'outside_calling_hours_ist';
      }

      let campaignId: string | null = null;
      if (queueStatus === 'queued') {
        const reqCampId = typeof req.query.campaignId === 'string' ? req.query.campaignId : null;
        let camp = reqCampId
          ? (targetDb.prepare('SELECT id, agent_id FROM campaigns WHERE id = ? AND organization_id = ?').get(reqCampId, orgId) as { id: string; agent_id: string | null } | undefined)
          : (targetDb.prepare("SELECT id, agent_id FROM campaigns WHERE organization_id = ? AND status = 'running' ORDER BY created_at DESC LIMIT 1").get(orgId) as { id: string; agent_id: string | null } | undefined);

        if (!camp) {
          const createdCamp = createCampaign(
            orgId,
            { name: 'Meta Instant Lead Dialer', agentName: 'Priya Instant Closer', status: 'running', concurrency: 2 },
            targetDb
          );
          camp = { id: (createdCamp as any).id, agent_id: (createdCamp as any).agent_id || null };
        }
        campaignId = camp.id;
        enqueueCampaignLeads(orgId, camp.id, [leadId], camp.agent_id, targetDb);
      }

      targetDb
        .prepare(
          `INSERT INTO lead_webhook_events (id, provider, provider_event_id, organization_id, lead_id, payload_hash, status, reason)
           VALUES (?, 'meta', ?, ?, ?, ?, ?, ?)`
        )
        .run(`lwe_${crypto.randomUUID()}`, providerEventId, orgId, leadId, payloadHash, queueStatus, reason);

      return res.status(201).json({
        status: queueStatus,
        reason,
        campaignId,
        lead: savedLead,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Protected Tenant-Scoped Routes
  router.get('/', requireAuth, requireOrg, requirePermission('leads:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status as string | undefined;
      const limit = Number(req.query.limit) || 100;
      const leads = getLeads(req.orgId!, status, limit, targetDb);
      return res.json({ count: leads.length, leads });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { name, phone, property, budget, source } = req.body || {};
      if (!phone) {
        return res.status(400).json({ error: 'Phone number is required' });
      }
      const cleanedPhone = String(phone).replace(/[^\d+]/g, '');
      const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;

      const lead = insertLead(
        req.orgId!,
        {
          name: name || 'Direct Prospect',
          phone: formattedPhone,
          source: source || 'Dashboard Manual Entry',
          property: property || '3BHK Luxury Residence',
          budget: budget || '₹1.25 Cr - ₹1.75 Cr',
          status: 'pending',
        },
        targetDb
      );
      return res.status(201).json({ status: 'created', lead });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/batch', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { items } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'items array is required' });
      }
      let insertedCount = 0;
      const insertedLeads = [];
      for (const item of items) {
        if (item.phone) {
          const cleanedPhone = String(item.phone).replace(/[^\d+]/g, '');
          const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;
          const lead = insertLead(
            req.orgId!,
            {
              name: item.name || 'Batch Lead',
              phone: formattedPhone,
              source: item.source || 'CSV Bulk Upload',
              property: item.property || '3BHK Luxury Residence',
              budget: item.budget || '₹1.25 Cr - ₹1.75 Cr',
              status: 'pending',
            },
            targetDb
          );
          insertedLeads.push(lead);
          insertedCount++;
        }
      }
      return res.status(201).json({ status: 'success', inserted: insertedCount, leads: insertedLeads });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/status', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { status, notes, visit_date } = req.body || {};
      if (!status) return res.status(400).json({ error: 'status is required' });
      const updated = updateLeadStatus(req.orgId!, String(req.params.id), status, notes, visit_date, targetDb);
      if (!updated) return res.status(404).json({ error: 'Lead not found' });
      return res.json({ status: 'updated', lead: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireAuth, requireOrg, requirePermission('leads:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = deleteLead(req.orgId!, String(req.params.id), targetDb);
      if (!deleted) return res.status(404).json({ error: 'Lead not found' });
      return res.json({ status: 'deleted', id: req.params.id });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/', requireAuth, requireOrg, requirePermission('leads:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      clearAllLeads(req.orgId!, targetDb);
      return res.json({ status: 'cleared' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const leadsRouter: Router = createLeadsRouter(db);
