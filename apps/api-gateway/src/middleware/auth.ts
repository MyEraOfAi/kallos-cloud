import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { verifySupabaseJwt, JwtVerificationError, JwtVerificationOptions, VerifiedJwtUser } from '../services/jwt.js';
import { getMembership, listUserOrganizations } from '../services/tenants.js';
import { hasPermission, OrgRole, Permission } from '../services/rbac.js';
import { db } from '../services/db.js';

export interface AuthenticatedRequest extends Request {
  user?: VerifiedJwtUser;
  orgId?: string;
  orgRole?: OrgRole;
}

export function createAuthMiddleware(jwtOptions: JwtVerificationOptions = {}) {
  return async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required', code: 'MISSING_TOKEN' });
    }

    const token = header.slice('Bearer '.length).trim();
    try {
      req.user = await verifySupabaseJwt(token, jwtOptions);
      return next();
    } catch (err) {
      if (err instanceof JwtVerificationError) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      return res.status(401).json({ error: 'Invalid authentication token', code: 'INVALID_TOKEN' });
    }
  };
}

export function createOrgMiddleware(targetDb: DatabaseSync = db) {
  return function requireOrg(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
    }

    const headerOrgId = typeof req.headers['x-organization-id'] === 'string'
      ? req.headers['x-organization-id'].trim()
      : '';

    let resolvedOrgId = headerOrgId;
    if (!resolvedOrgId) {
      const memberships = listUserOrganizations(req.user.userId, targetDb) as any[];
      if (memberships.length === 1) {
        resolvedOrgId = memberships[0].id;
      } else if (memberships.length === 0) {
        return res.status(403).json({ error: 'User does not belong to any organization', code: 'NO_ORGANIZATION' });
      } else {
        return res.status(400).json({ error: 'x-organization-id header is required when belonging to multiple organizations', code: 'ORGANIZATION_REQUIRED' });
      }
    }

    const membership = getMembership(resolvedOrgId, req.user.userId, targetDb);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied to this organization', code: 'FORBIDDEN_ORG' });
    }

    req.orgId = resolvedOrgId;
    req.orgRole = membership.role;
    return next();
  };
}

export function requirePermission(permission: Permission) {
  return function permissionGuard(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.orgRole) {
      return res.status(403).json({ error: 'Organization role missing', code: 'FORBIDDEN' });
    }
    if (!hasPermission(req.orgRole, permission)) {
      return res.status(403).json({
        error: `Insufficient permissions: ${permission} required`,
        code: 'INSUFFICIENT_PERMISSIONS',
      });
    }
    return next();
  };
}
