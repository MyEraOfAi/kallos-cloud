import { Router, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getCallSessions,
  createCallSession,
  finalizeCallSession,
  getCallAnalytics,
  CrossTenantAccessError,
} from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import { enqueueMemoryExtractionJob, processPendingMemoryJobs } from '../services/memory/jobWorker.js';
import { checkUsageLimit, recordUsage } from '../services/billing/entitlementsService.js';

export function createCallsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  router.post('/trigger', requireAuth, requireOrg, requirePermission('calls:trigger'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const admission = checkUsageLimit(req.orgId!, 'monthly_call_minutes', 1, targetDb);
      if (!admission.allowed) {
        return res.status(402).json({ error: 'Monthly call minute limit reached', code: 'PLAN_LIMIT_EXCEEDED', ...admission });
      }
      const { leadId, leadName, toNumber } = req.body || {};
      const destNumber = toNumber || '+919876543210';
      const virtualCallerId = process.env.EXOTEL_VIRTUAL_NUMBER || '+918045678901';

      const session = createCallSession(
        req.orgId!,
        {
          leadId,
          leadName,
          toNumber: destNumber,
          direction: 'outbound',
        },
        targetDb
      );

      return res.status(201).json({
        status: 'call_dispatched',
        sessionId: (session as any)?.id,
        destination: destNumber,
        callerId: virtualCallerId,
        session,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof CrossTenantAccessError) {
        return res.status(403).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/:id/end', requireAuth, requireOrg, requirePermission('calls:finalize'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const sessionId = String(req.params.id);
      const {
        durationSeconds = 0,
        outcome = 'completed',
        sentimentScore = 0.88,
        recordingUrl,
        fullTranscript = [],
      } = req.body || {};

      const finalized = finalizeCallSession(
        req.orgId!,
        sessionId,
        {
          durationSeconds: Number(durationSeconds) || 0,
          outcome,
          sentimentScore: Number(sentimentScore) || 0.88,
          recordingUrl,
          fullTranscript,
        },
        targetDb
      );

      if (!finalized) {
        return res.status(404).json({ error: 'Call session not found' });
      }

      const { jobId } = enqueueMemoryExtractionJob(req.orgId!, sessionId, targetDb);
      const mins = Math.max(1, Math.ceil((Number(durationSeconds) || 0) / 60));
      recordUsage(
        req.orgId!,
        {
          usageType: 'monthly_call_minutes',
          quantity: mins,
          unit: 'minutes',
          sourceType: 'call_session',
          sourceId: sessionId,
          idempotencyKey: `call_min:${sessionId}`,
        },
        targetDb
      );
      setImmediate(() => {
        try {
          processPendingMemoryJobs(targetDb, 5);
        } catch (bgErr) {
          console.error('[MemoryWorker] Post-call extraction failed:', bgErr);
        }
      });

      return res.json({ status: 'call_finalized', session: finalized, memoryJobId: jobId });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const limit = Number(req.query.limit) || 100;
      const calls = getCallSessions(req.orgId!, limit, targetDb);
      return res.json({ count: calls.length, calls });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/analytics', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const analytics = getCallAnalytics(req.orgId!, targetDb);
      return res.json(analytics);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const callsRouter: Router = createCallsRouter(db);
