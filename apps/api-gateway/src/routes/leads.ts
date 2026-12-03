import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getLeads,
  insertLead,
  updateLeadStatus,
  deleteLead,
  clearAllLeads,
} from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';

export function createLeadsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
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

  // Public Inbound Lead Webhook Receiver (requires valid organizationId query or authenticated org)
  router.post('/webhook', (req: Request, res: Response) => {
    try {
      const orgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
      if (!orgId) {
        return res.status(400).json({ error: 'orgId query parameter is required for external webhook ingestion' });
      }
      const orgExists = targetDb.prepare('SELECT id FROM organizations WHERE id = ?').get(orgId);
      if (!orgExists) {
        return res.status(404).json({ error: 'Target organization not found' });
      }

      const payload = req.body || {};
      let name = payload.name;
      let phone = payload.phone;
      let source = payload.source || 'Meta Webhook';
      let property = payload.property;
      let budget = payload.budget;

      if (payload.entry?.[0]?.changes?.[0]?.value) {
        const val = payload.entry[0].changes[0].value;
        source = 'Meta Instant Form';
        if (val.leadgen_id) name = name || `Meta Lead #${val.leadgen_id.slice(-4)}`;
        if (val.field_data && Array.isArray(val.field_data)) {
          for (const field of val.field_data) {
            if (field.name.includes('phone')) phone = field.values?.[0];
            if (field.name.includes('name')) name = field.values?.[0];
            if (field.name.includes('property') || field.name.includes('requirement')) property = field.values?.[0];
            if (field.name.includes('budget')) budget = field.values?.[0];
          }
        }
      }

      if (!phone) {
        return res.status(400).json({ error: 'Phone number is required in lead payload' });
      }

      const cleanedPhone = String(phone).replace(/[^\d+]/g, '');
      const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;

      const savedLead = insertLead(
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

      return res.status(201).json({
        status: 'queued',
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
