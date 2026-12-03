import { Router, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getCampaigns,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  CampaignRecord,
  CrossTenantAccessError,
} from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import { enqueueCampaignLeads, cancelCampaignJobs, processCampaignTick } from '../services/campaignWorker.js';

const VALID_STATUSES = new Set(['running', 'paused', 'completed', 'scheduled']);

function formatCampaign(row: CampaignRecord) {
  return {
    id: row.id,
    name: row.name,
    agentId: row.agent_id,
    agent: row.agent_name,
    status: row.status,
    totalLeads: row.total_leads,
    completedLeads: row.completed_leads,
    qualifiedLeads: row.qualified_leads,
    concurrency: row.concurrency,
    traiCompliant: Boolean(row.trai_compliant),
    dncScrubbing: Boolean(row.dnc_scrubbing),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createCampaignsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  router.get('/', requireAuth, requireOrg, requirePermission('campaigns:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status as string | undefined;
      if (status && status !== 'all' && !VALID_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid status filter. Allowed: running, paused, completed, scheduled' });
      }

      const limit = req.query.limit !== undefined ? Number(req.query.limit) : 50;
      const offset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

      if (Number.isNaN(limit) || limit < 1 || limit > 200) {
        return res.status(400).json({ error: 'limit must be between 1 and 200' });
      }
      if (Number.isNaN(offset) || offset < 0) {
        return res.status(400).json({ error: 'offset must be >= 0' });
      }

      const { campaigns, total } = getCampaigns(req.orgId!, { status, limit, offset }, targetDb);
      return res.json({
        count: campaigns.length,
        total,
        limit,
        offset,
        campaigns: campaigns.map(formatCampaign),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', requireAuth, requireOrg, requirePermission('campaigns:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const campaign = getCampaignById(req.orgId!, String(req.params.id), targetDb);
      if (!campaign) {
        return res.status(404).json({ error: 'Campaign not found' });
      }
      return res.json({ campaign: formatCampaign(campaign) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, requireOrg, requirePermission('campaigns:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const body = req.body || {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const agent = typeof body.agent === 'string' ? body.agent.trim() : (typeof body.agentName === 'string' ? body.agentName.trim() : '');
      const status = body.status || 'scheduled';
      const totalLeads = body.totalLeads !== undefined ? Number(body.totalLeads) : 0;
      const concurrency = body.concurrency !== undefined ? Number(body.concurrency) : 20;

      if (!name || name.length < 2 || name.length > 140) {
        return res.status(400).json({ error: 'Campaign name is required (2-140 characters)' });
      }
      if (!agent) {
        return res.status(400).json({ error: 'Assigned AI agent name is required' });
      }
      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid status. Allowed: running, paused, completed, scheduled' });
      }
      if (!Number.isInteger(totalLeads) || totalLeads < 0) {
        return res.status(400).json({ error: 'totalLeads must be a non-negative integer' });
      }
      if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 200) {
        return res.status(400).json({ error: 'concurrency must be an integer between 1 and 200' });
      }

      const created = createCampaign(
        req.orgId!,
        {
          name,
          agentId: typeof body.agentId === 'string' ? body.agentId : null,
          agentName: agent,
          status,
          totalLeads,
          concurrency,
          traiCompliant: body.traiCompliant !== false,
          dncScrubbing: body.dncScrubbing !== false,
        },
        targetDb
      );

      return res.status(201).json({
        status: 'created',
        campaign: formatCampaign(created),
      });
    } catch (err) {
      if (err instanceof CrossTenantAccessError) {
        return res.status(403).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.patch('/:id', requireAuth, requireOrg, requirePermission('campaigns:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const body = req.body || {};

      if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 140)) {
        return res.status(400).json({ error: 'Campaign name must be 2-140 characters' });
      }
      if (body.status !== undefined && !VALID_STATUSES.has(body.status)) {
        return res.status(400).json({ error: 'Invalid status. Allowed: running, paused, completed, scheduled' });
      }
      if (body.concurrency !== undefined) {
        const c = Number(body.concurrency);
        if (!Number.isInteger(c) || c < 1 || c > 200) {
          return res.status(400).json({ error: 'concurrency must be an integer between 1 and 200' });
        }
      }

      const updated = updateCampaign(
        req.orgId!,
        id,
        {
          name: body.name,
          agentName: body.agent ?? body.agentName,
          status: body.status,
          totalLeads: body.totalLeads !== undefined ? Number(body.totalLeads) : undefined,
          completedLeads: body.completedLeads !== undefined ? Number(body.completedLeads) : undefined,
          qualifiedLeads: body.qualifiedLeads !== undefined ? Number(body.qualifiedLeads) : undefined,
          concurrency: body.concurrency !== undefined ? Number(body.concurrency) : undefined,
          traiCompliant: body.traiCompliant,
          dncScrubbing: body.dncScrubbing,
        },
        targetDb
      );

      if (!updated) {
        return res.status(404).json({ error: 'Campaign not found' });
      }

      return res.json({
        status: 'updated',
        campaign: formatCampaign(updated),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireAuth, requireOrg, requirePermission('campaigns:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const deleted = deleteCampaign(req.orgId!, id, targetDb);
      if (!deleted) {
        return res.status(404).json({ error: 'Campaign not found' });
      }
      return res.json({ status: 'deleted', id });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/campaigns/:id/enqueue - Queue tenant leads into persistent campaign_jobs
  router.post('/:id/enqueue', requireAuth, requireOrg, requirePermission('campaigns:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const campaign = getCampaignById(req.orgId!, id, targetDb);
      if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

      const leadIds = Array.isArray(req.body?.leadIds) ? req.body.leadIds.map(String) : [];
      if (leadIds.length === 0) return res.status(400).json({ error: 'leadIds array is required' });

      const result = enqueueCampaignLeads(req.orgId!, id, leadIds, campaign.agent_id, targetDb);
      return res.status(201).json({ status: 'enqueued', ...result });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/campaigns/:id/tick - Process a batch of queued campaign jobs
  router.post('/:id/tick', requireAuth, requireOrg, requirePermission('campaigns:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const result = await processCampaignTick(req.orgId!, id, { targetDb });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/campaigns/:id/cancel - Cancel queued campaign jobs & pause campaign
  router.post('/:id/cancel', requireAuth, requireOrg, requirePermission('campaigns:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const campaign = getCampaignById(req.orgId!, id, targetDb);
      if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
      const cancelled = cancelCampaignJobs(req.orgId!, id, targetDb);
      return res.json({ status: 'cancelled', cancelledJobs: cancelled });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const campaignsRouter: Router = createCampaignsRouter(db);
