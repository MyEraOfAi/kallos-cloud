import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getCampaigns,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  CampaignRecord,
} from '../services/db.js';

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

export function createCampaignsRouter(targetDb: DatabaseSync = db): Router {
  const router: Router = Router();

  // GET /api/v1/campaigns - List campaigns with optional status filter & pagination
  router.get('/', (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status as string | undefined;
      if (status && status !== 'all' && !VALID_STATUSES.has(status)) {
        return res.status(400).json({ error: `Invalid status filter. Allowed: running, paused, completed, scheduled` });
      }

      const limit = req.query.limit !== undefined ? Number(req.query.limit) : 50;
      const offset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

      if (Number.isNaN(limit) || limit < 1 || limit > 200) {
        return res.status(400).json({ error: 'limit must be between 1 and 200' });
      }
      if (Number.isNaN(offset) || offset < 0) {
        return res.status(400).json({ error: 'offset must be >= 0' });
      }

      const { campaigns, total } = getCampaigns({ status, limit, offset }, targetDb);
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

  // GET /api/v1/campaigns/:id - Get single campaign
  router.get('/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = getCampaignById(String(req.params.id), targetDb);
      if (!campaign) {
        return res.status(404).json({ error: 'Campaign not found' });
      }
      return res.json({ campaign: formatCampaign(campaign) });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/campaigns - Create persistent campaign
  router.post('/', (req: Request, res: Response, next: NextFunction) => {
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
      return next(err);
    }
  });

  // PATCH /api/v1/campaigns/:id - Update campaign
  router.patch('/:id', (req: Request, res: Response, next: NextFunction) => {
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
      if (body.totalLeads !== undefined && (!Number.isInteger(Number(body.totalLeads)) || Number(body.totalLeads) < 0)) {
        return res.status(400).json({ error: 'totalLeads must be a non-negative integer' });
      }
      if (body.completedLeads !== undefined && (!Number.isInteger(Number(body.completedLeads)) || Number(body.completedLeads) < 0)) {
        return res.status(400).json({ error: 'completedLeads must be a non-negative integer' });
      }
      if (body.qualifiedLeads !== undefined && (!Number.isInteger(Number(body.qualifiedLeads)) || Number(body.qualifiedLeads) < 0)) {
        return res.status(400).json({ error: 'qualifiedLeads must be a non-negative integer' });
      }

      const updated = updateCampaign(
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

  // DELETE /api/v1/campaigns/:id - Delete campaign
  router.delete('/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const deleted = deleteCampaign(id, targetDb);
      if (!deleted) {
        return res.status(404).json({ error: 'Campaign not found' });
      }
      return res.json({ status: 'deleted', id });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const campaignsRouter: Router = createCampaignsRouter(db);
