import crypto from 'crypto';
import { Router, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import {
  correctCustomerIdentity,
  getCustomerById,
  listCustomerIdentifiers,
  listCustomers,
  mergeCustomers,
  resolveOrCreateCustomer,
  VerificationStatus,
} from '../services/memory/identityService.js';
import {
  getCustomerConsents,
  getRetentionPolicy,
  MemoryConsentStatus,
  MemoryConsentType,
  purgeExpiredMemories,
  setCustomerConsent,
  upsertRetentionPolicy,
  withdrawPersistentMemoryConsent,
} from '../services/memory/consentService.js';
import {
  correctCustomerMemory,
  deleteCustomerMemory,
  EvidenceStatus,
  MemoryType,
  upsertCustomerMemory,
} from '../services/memory/extractionService.js';
import { processPendingMemoryJobs } from '../services/memory/jobWorker.js';

export function createMemoryRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  router.get('/customers', requireAuth, requireOrg, requirePermission('leads:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const limit = Number(req.query.limit) || 100;
      const customers = listCustomers(req.orgId!, limit, targetDb);
      return res.json({ count: customers.length, customers });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/resolve', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { customerId, leadId, phone, email, displayName, preferredLanguage, persistentMemoryConsent, consentSource } = req.body || {};
      const resolved = resolveOrCreateCustomer(
        req.orgId!,
        {
          customerId,
          leadId,
          phone,
          email,
          displayName,
          preferredLanguage,
          actorId: req.user?.userId,
        },
        targetDb
      );

      if (typeof persistentMemoryConsent === 'boolean') {
        setCustomerConsent(
          req.orgId!,
          resolved.customer.id,
          {
            consentType: 'persistent_memory',
            status: persistentMemoryConsent ? 'granted' : 'denied',
            source: consentSource || 'api_resolve',
          },
          { type: 'user', id: req.user?.userId },
          targetDb
        );
      }

      return res.status(resolved.created ? 201 : 200).json(resolved);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/customers/:id', requireAuth, requireOrg, requirePermission('leads:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const customer = getCustomerById(req.orgId!, customerId, targetDb);
      if (!customer) {
        return res.status(404).json({ error: 'Customer not found' });
      }

      const identifiers = listCustomerIdentifiers(req.orgId!, customer.id, targetDb);
      const consents = getCustomerConsents(req.orgId!, customer.id, targetDb);
      const memories = targetDb
        .prepare(
          `SELECT id, memory_type, memory_content, source_call_id, source_reference, confidence, evidence_status, is_active, created_at, updated_at, expires_at
           FROM customer_memories
           WHERE organization_id = ? AND customer_id = ?
           ORDER BY updated_at DESC`
        )
        .all(req.orgId!, customer.id);

      const summaries = targetDb
        .prepare(
          `SELECT id, call_session_id, summary, unresolved_issues_json, commitments_json, call_outcome, created_at
           FROM conversation_summaries
           WHERE organization_id = ? AND customer_id = ?
           ORDER BY created_at DESC
           LIMIT 20`
        )
        .all(req.orgId!, customer.id);

      const actions = targetDb
        .prepare(
          `SELECT * FROM customer_actions
           WHERE organization_id = ? AND customer_id = ?
           ORDER BY created_at DESC
           LIMIT 50`
        )
        .all(req.orgId!, customer.id);

      const auditLogs = targetDb
        .prepare(
          `SELECT id, action, actor_type, actor_id, reason, details_json, created_at
           FROM memory_audit_logs
           WHERE organization_id = ? AND customer_id = ?
           ORDER BY created_at DESC
           LIMIT 30`
        )
        .all(req.orgId!, customer.id);

      return res.json({
        customer,
        identifiers,
        consents,
        memories,
        summaries,
        actions,
        auditLogs,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/customers/:id/identity', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const { displayName, preferredLanguage, identityStatus, reason } = req.body || {};
      const updated = correctCustomerIdentity(
        req.orgId!,
        customerId,
        {
          displayName,
          preferredLanguage,
          identityStatus: identityStatus as VerificationStatus | undefined,
        },
        req.user?.userId || 'unknown',
        reason || 'manual_identity_correction',
        targetDb
      );
      if (!updated) return res.status(404).json({ error: 'Customer not found' });
      return res.json({ customer: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/:id/merge', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const targetCustomerId = String(req.params.id);
      const { sourceCustomerId, reason } = req.body || {};
      if (!sourceCustomerId) {
        return res.status(400).json({ error: 'sourceCustomerId is required' });
      }
      const result = mergeCustomers(
        req.orgId!,
        String(sourceCustomerId),
        targetCustomerId,
        req.user?.userId || 'unknown',
        reason || 'manual_merge',
        targetDb
      );
      if (!result.merged) return res.status(404).json({ error: 'Source or target customer not found' });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/:id/consents', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const customer = getCustomerById(req.orgId!, customerId, targetDb);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      const { consentType, status, source } = req.body || {};
      if (!consentType || !status) {
        return res.status(400).json({ error: 'consentType and status are required' });
      }
      setCustomerConsent(
        req.orgId!,
        customer.id,
        {
          consentType: consentType as MemoryConsentType,
          status: status as MemoryConsentStatus,
          source: source || 'dashboard_ui',
        },
        { type: 'user', id: req.user?.userId },
        targetDb
      );
      return res.json({ consents: getCustomerConsents(req.orgId!, customer.id, targetDb) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/:id/consents/withdraw', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const customer = getCustomerById(req.orgId!, customerId, targetDb);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      const { reason } = req.body || {};
      const result = withdrawPersistentMemoryConsent(
        req.orgId!,
        customer.id,
        { type: 'user', id: req.user?.userId },
        reason || 'customer_withdrawal_request',
        targetDb
      );
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/:id/memories', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const customer = getCustomerById(req.orgId!, customerId, targetDb);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      const { memoryType, content, sourceReference, confidence, evidenceStatus } = req.body || {};
      if (!memoryType || !content || !sourceReference) {
        return res.status(400).json({ error: 'memoryType, content, and sourceReference are required' });
      }
      const created = upsertCustomerMemory(
        req.orgId!,
        customer.id,
        {
          memoryType: memoryType as MemoryType,
          content,
          sourceReference,
          confidence: confidence ?? 0.95,
          evidenceStatus: (evidenceStatus as EvidenceStatus) || 'explicit_statement',
        },
        targetDb
      );
      if (created.rejectedReason) {
        return res.status(400).json({ error: created.rejectedReason });
      }
      return res.status(201).json(created);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/memories/:memoryId', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const memoryId = String(req.params.memoryId);
      const { content, evidenceStatus, isActive, reason } = req.body || {};
      const ok = correctCustomerMemory(
        req.orgId!,
        memoryId,
        { content, evidenceStatus, isActive },
        req.user?.userId || 'unknown',
        reason || 'manual_correction',
        targetDb
      );
      if (!ok) return res.status(404).json({ error: 'Memory not found' });
      return res.json({ updated: true });
    } catch (err: any) {
      if (err?.message?.includes('sensitive personal attributes')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.delete('/memories/:memoryId', requireAuth, requireOrg, requirePermission('leads:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const memoryId = String(req.params.memoryId);
      const reason = String((req.body && req.body.reason) || req.query.reason || 'manual_deletion');
      const ok = deleteCustomerMemory(req.orgId!, memoryId, req.user?.userId || 'unknown', reason, targetDb);
      if (!ok) return res.status(404).json({ error: 'Memory not found' });
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/customers/:id/actions', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = String(req.params.id);
      const customer = getCustomerById(req.orgId!, customerId, targetDb);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      const { actionType, description, dueAt, assignedTo, callSessionId } = req.body || {};
      if (!actionType || !description) {
        return res.status(400).json({ error: 'actionType and description are required' });
      }
      const id = `cact_${crypto.randomUUID()}`;
      targetDb
        .prepare(
          `INSERT INTO customer_actions (id, organization_id, customer_id, call_session_id, action_type, action_description, due_at, assigned_to)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, req.orgId!, customer.id, callSessionId || null, actionType, description, dueAt || null, assignedTo || null);

      const action = targetDb.prepare('SELECT * FROM customer_actions WHERE id = ?').get(id);
      return res.status(201).json({ action });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/actions/:actionId', requireAuth, requireOrg, requirePermission('leads:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actionId = String(req.params.actionId);
      const { status, assignedTo, dueAt } = req.body || {};
      const existing = targetDb
        .prepare('SELECT id FROM customer_actions WHERE id = ? AND organization_id = ?')
        .get(actionId, req.orgId!);
      if (!existing) return res.status(404).json({ error: 'Action not found' });

      const completedAt = status === 'completed' ? new Date().toISOString() : null;
      targetDb
        .prepare(
          `UPDATE customer_actions
           SET status = COALESCE(?, status),
               assigned_to = COALESCE(?, assigned_to),
               due_at = COALESCE(?, due_at),
               completed_at = COALESCE(?, completed_at),
               updated_at = datetime('now')
           WHERE id = ? AND organization_id = ?`
        )
        .run(status ?? null, assignedTo ?? null, dueAt ?? null, completedAt, actionId, req.orgId!);

      const updated = targetDb.prepare('SELECT * FROM customer_actions WHERE id = ?').get(actionId);
      return res.json({ action: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/retention-policy', requireAuth, requireOrg, requirePermission('settings:read'), (req: AuthenticatedRequest, res: Response) => {
    return res.json({ policy: getRetentionPolicy(req.orgId!, targetDb) });
  });

  router.put('/retention-policy', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    const policy = upsertRetentionPolicy(req.orgId!, req.body || {}, req.user?.userId || 'unknown', targetDb);
    return res.json({ policy });
  });

  router.post('/retention/purge', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    const purgedCount = purgeExpiredMemories(req.orgId!, targetDb);
    return res.json({ purgedCount });
  });

  router.post('/jobs/process', requireAuth, requireOrg, requirePermission('calls:finalize'), (_req: AuthenticatedRequest, res: Response) => {
    const stats = processPendingMemoryJobs(targetDb, 20);
    return res.json(stats);
  });

  return router;
}

export const memoryRouter: Router = createMemoryRouter();
