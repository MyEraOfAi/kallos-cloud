import { Router, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db, getAgents, upsertAgent, deleteAgent, getAgentById, CrossTenantAccessError } from '../services/db.js';
import {
  attachKnowledgeBaseToAgent,
  detachKnowledgeBaseFromAgent,
  getAgentKnowledgeBases,
} from '../services/rag/knowledgeService.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import { checkUsageLimit } from '../services/billing/entitlementsService.js';

export function createAgentsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  router.get('/', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const agents = getAgents(req.orgId!, targetDb);
      return res.json({ count: agents.length, agents });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, requireOrg, requirePermission('agents:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { id, name, role, mode, language, voice_id, system_prompt, first_message } = req.body || {};
      if (!name || !system_prompt || !first_message) {
        return res.status(400).json({ error: 'name, system_prompt, and first_message are required' });
      }
      if (!id) {
        const decision = checkUsageLimit(req.orgId!, 'voice_agents', 1, targetDb);
        if (!decision.allowed) {
          return res.status(402).json({ error: 'Plan limit exceeded for voice agents', code: 'PLAN_LIMIT_EXCEEDED', ...decision });
        }
      }
      const saved = upsertAgent(
        req.orgId!,
        {
          id,
          name,
          role: role || 'AI Telecalling Specialist',
          mode: mode || 'instant_lead',
          language: language || 'hinglish',
          voice_id: voice_id || 'sarvam_meera_metro',
          system_prompt,
          first_message,
        },
        targetDb
      );
      return res.status(200).json({ status: 'published', agent: saved });
    } catch (err) {
      if (err instanceof CrossTenantAccessError) {
        return res.status(403).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.delete('/:id', requireAuth, requireOrg, requirePermission('agents:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = deleteAgent(req.orgId!, String(req.params.id), targetDb);
      if (!deleted) return res.status(404).json({ error: 'Agent not found' });
      return res.json({ status: 'deleted', id: req.params.id });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id/knowledge-bases', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response) => {
    const agent = getAgentById(req.orgId!, String(req.params.id), targetDb);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    const knowledgeBases = getAgentKnowledgeBases(req.orgId!, String(req.params.id), targetDb);
    return res.json({ knowledgeBases });
  });

  router.post('/:id/knowledge-bases', requireAuth, requireOrg, requirePermission('agents:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { knowledgeBaseId, topK, minScore, groundingMode, fallbackMessage } = req.body || {};
      if (!knowledgeBaseId || typeof knowledgeBaseId !== 'string') {
        return res.status(400).json({ error: 'knowledgeBaseId is required' });
      }
      const attached = attachKnowledgeBaseToAgent(
        req.orgId!,
        String(req.params.id),
        knowledgeBaseId,
        { topK, minScore, groundingMode, fallbackMessage },
        targetDb
      );
      return res.status(201).json({ knowledgeBases: attached });
    } catch (err) {
      if (err instanceof CrossTenantAccessError) {
        return res.status(403).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.delete('/:id/knowledge-bases/:kbId', requireAuth, requireOrg, requirePermission('agents:write'), (req: AuthenticatedRequest, res: Response) => {
    const removed = detachKnowledgeBaseFromAgent(req.orgId!, String(req.params.id), String(req.params.kbId), targetDb);
    if (!removed) return res.status(404).json({ error: 'Knowledge base attachment not found' });
    return res.json({ status: 'detached', knowledgeBaseId: req.params.kbId });
  });

  return router;
}

export const agentsRouter: Router = createAgentsRouter(db);
