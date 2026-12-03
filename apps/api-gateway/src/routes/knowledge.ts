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
  createKnowledgeBase,
  listKnowledgeBases,
  getKnowledgeBaseById,
  updateKnowledgeBase,
  deleteKnowledgeBase,
  listKnowledgeSources,
  getKnowledgeSourceById,
  deleteKnowledgeSource,
  listIngestionJobs,
  ingestFileSource,
  ingestTextSource,
  ingestUrlSource,
  reprocessKnowledgeSource,
  searchKnowledgeBases,
} from '../services/rag/knowledgeService.js';
import { DocumentValidationError, MAX_UPLOAD_BYTES } from '../services/rag/extractor.js';
import { SsrfBlockedError, DnsLookupFn } from '../services/rag/urlSecurity.js';

export interface KnowledgeRouterOptions {
  targetDb?: DatabaseSync;
  jwtOpts?: JwtVerificationOptions;
  dnsLookup?: DnsLookupFn;
  fetchFn?: typeof fetch;
}

export function createKnowledgeRouter(options: KnowledgeRouterOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;
  const requireAuth = createAuthMiddleware(options.jwtOpts || {});
  const requireOrg = createOrgMiddleware(targetDb);

  router.get('/', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const knowledgeBases = listKnowledgeBases(req.orgId!, targetDb);
      return res.json({ count: knowledgeBases.length, knowledgeBases });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAuth, requireOrg, requirePermission('agents:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      if (!name || name.length < 2 || name.length > 100) {
        return res.status(400).json({ error: 'Knowledge base name must be 2-100 characters' });
      }
      const kb = createKnowledgeBase(req.orgId!, { name, description }, targetDb);
      return res.status(201).json({ knowledgeBase: kb });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response) => {
    const kb = getKnowledgeBaseById(req.orgId!, String(req.params.id), targetDb);
    if (!kb) return res.status(404).json({ error: 'Knowledge base not found' });
    return res.json({ knowledgeBase: kb });
  });

  router.patch('/:id', requireAuth, requireOrg, requirePermission('agents:write'), (req: AuthenticatedRequest, res: Response) => {
    const updated = updateKnowledgeBase(
      req.orgId!,
      String(req.params.id),
      { name: req.body?.name, description: req.body?.description },
      targetDb
    );
    if (!updated) return res.status(404).json({ error: 'Knowledge base not found' });
    return res.json({ knowledgeBase: updated });
  });

  router.delete('/:id', requireAuth, requireOrg, requirePermission('agents:delete'), (req: AuthenticatedRequest, res: Response) => {
    const deleted = deleteKnowledgeBase(req.orgId!, String(req.params.id), targetDb);
    if (!deleted) return res.status(404).json({ error: 'Knowledge base not found' });
    return res.json({ status: 'deleted', id: req.params.id });
  });

  router.get('/:id/sources', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response) => {
    const kb = getKnowledgeBaseById(req.orgId!, String(req.params.id), targetDb);
    if (!kb) return res.status(404).json({ error: 'Knowledge base not found' });
    const sources = listKnowledgeSources(req.orgId!, String(req.params.id), targetDb);
    return res.json({ count: sources.length, sources });
  });

  router.get('/:id/sources/:sourceId', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response) => {
    const src = getKnowledgeSourceById(req.orgId!, String(req.params.id), String(req.params.sourceId), targetDb);
    if (!src) return res.status(404).json({ error: 'Source not found' });
    return res.json({ source: src });
  });

  router.delete('/:id/sources/:sourceId', requireAuth, requireOrg, requirePermission('agents:delete'), (req: AuthenticatedRequest, res: Response) => {
    const deleted = deleteKnowledgeSource(req.orgId!, String(req.params.id), String(req.params.sourceId), targetDb);
    if (!deleted) return res.status(404).json({ error: 'Source not found' });
    return res.json({ status: 'deleted', id: req.params.sourceId });
  });

  router.get('/:id/jobs', requireAuth, requireOrg, requirePermission('agents:read'), (req: AuthenticatedRequest, res: Response) => {
    const kb = getKnowledgeBaseById(req.orgId!, String(req.params.id), targetDb);
    if (!kb) return res.status(404).json({ error: 'Knowledge base not found' });
    const jobs = listIngestionJobs(req.orgId!, String(req.params.id), targetDb);
    return res.json({ count: jobs.length, jobs });
  });

  router.post('/:id/sources/upload', requireAuth, requireOrg, requirePermission('agents:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { filename, mimeType, contentBase64 } = req.body || {};
      if (typeof filename !== 'string' || !filename.trim()) {
        return res.status(400).json({ error: 'filename is required' });
      }
      if (typeof contentBase64 !== 'string' || !contentBase64) {
        return res.status(400).json({ error: 'contentBase64 is required' });
      }

      const buf = Buffer.from(contentBase64, 'base64');
      if (buf.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ error: `File exceeds maximum size of ${MAX_UPLOAD_BYTES} bytes` });
      }

      const result = await ingestFileSource(
        req.orgId!,
        String(req.params.id),
        { filename, mimeType, buffer: buf },
        targetDb
      );
      if (!result) return res.status(404).json({ error: 'Knowledge base not found' });
      return res.status(201).json(result);
    } catch (err: any) {
      if (err instanceof DocumentValidationError) {
        return res.status(400).json({ error: err.message });
      }
      if (err?.status === 409) {
        return res.status(409).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/:id/sources/text', requireAuth, requireOrg, requirePermission('agents:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { name, content, sourceType } = req.body || {};
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Source name is required' });
      }
      const result = await ingestTextSource(
        req.orgId!,
        String(req.params.id),
        { name, content, sourceType: sourceType === 'faq' ? 'faq' : 'text' },
        targetDb
      );
      if (!result) return res.status(404).json({ error: 'Knowledge base not found' });
      return res.status(201).json(result);
    } catch (err: any) {
      if (err?.status === 400 || err?.status === 409) {
        return res.status(err.status).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/:id/sources/url', requireAuth, requireOrg, requirePermission('agents:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { url, name } = req.body || {};
      if (typeof url !== 'string' || !url.trim()) {
        return res.status(400).json({ error: 'url is required' });
      }
      const result = await ingestUrlSource(
        req.orgId!,
        String(req.params.id),
        { url: url.trim(), name },
        { dnsLookup: options.dnsLookup, fetchFn: options.fetchFn },
        targetDb
      );
      if (!result) return res.status(404).json({ error: 'Knowledge base not found' });
      return res.status(201).json(result);
    } catch (err: any) {
      if (err instanceof SsrfBlockedError) {
        return res.status(403).json({ error: err.message, code: err.code });
      }
      if (err instanceof DocumentValidationError) {
        return res.status(400).json({ error: err.message });
      }
      if (err?.status === 409) {
        return res.status(409).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/:id/sources/:sourceId/reprocess', requireAuth, requireOrg, requirePermission('agents:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await reprocessKnowledgeSource(req.orgId!, String(req.params.id), String(req.params.sourceId), targetDb);
      if (!result) return res.status(404).json({ error: 'Source not found' });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/search', requireAuth, requireOrg, requirePermission('agents:read'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const kbId = String(req.params.id);
      const kb = getKnowledgeBaseById(req.orgId!, kbId, targetDb);
      if (!kb) return res.status(404).json({ error: 'Knowledge base not found' });

      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query) return res.status(400).json({ error: 'query is required' });

      const topK = req.body?.topK !== undefined ? Number(req.body.topK) : 4;
      const minScore = req.body?.minScore !== undefined ? Number(req.body.minScore) : 0.01;
      const searchRes = await searchKnowledgeBases(req.orgId!, [kbId], query, { topK, minScore }, targetDb);
      return res.json(searchRes);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const knowledgeRouter: Router = createKnowledgeRouter();
