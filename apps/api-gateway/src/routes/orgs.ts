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
  createOrganization,
  listUserOrganizations,
  getOrganizationById,
  updateOrganization,
  deleteOrganization,
  listOrganizationMembers,
  updateMemberRole,
  removeOrganizationMember,
  createInvitation,
  listInvitations,
  acceptInvitation,
  countLegacyRecords,
  claimLegacyRecords,
  LastOwnerError,
  InvitationError,
  getMembership,
} from '../services/tenants.js';
import type { OrgRole } from '../services/rbac.js';

const VALID_ROLES = new Set<OrgRole>(['OWNER', 'ADMIN', 'OPERATOR', 'VIEWER']);

export function createOrgsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  // GET /api/v1/orgs - List organizations the authenticated user belongs to
  router.get('/', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const organizations = listUserOrganizations(req.user!.userId, targetDb);
      return res.json({ organizations });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/orgs - Create a new organization (creator becomes OWNER)
  router.post('/', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (!name || name.length < 2 || name.length > 100) {
        return res.status(400).json({ error: 'Organization name must be 2-100 characters' });
      }
      const org = createOrganization(
        { name, ownerUserId: req.user!.userId, ownerEmail: req.user!.email || '' },
        targetDb
      );
      return res.status(201).json({ organization: org, role: 'OWNER' });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/orgs/invitations/accept - Accept an invitation token
  router.post('/invitations/accept', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      if (!token) {
        return res.status(400).json({ error: 'Invitation token is required' });
      }
      const accepted = acceptInvitation(
        { token, userId: req.user!.userId, userEmail: req.user!.email || '' },
        targetDb
      );
      return res.json({ status: 'accepted', ...accepted });
    } catch (err) {
      if (err instanceof InvitationError) {
        return res.status(err.status).json({ error: err.message });
      }
      return next(err);
    }
  });

  // GET /api/v1/orgs/current - Get active organization details + current role
  router.get('/current', requireAuth, requireOrg, requirePermission('org:read'), (req: AuthenticatedRequest, res: Response) => {
    const org = getOrganizationById(req.orgId!, targetDb);
    return res.json({ organization: org, role: req.orgRole });
  });

  // PATCH /api/v1/orgs/current - Update active organization
  router.patch('/current', requireAuth, requireOrg, requirePermission('org:update'), (req: AuthenticatedRequest, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length < 2 || name.length > 100) {
      return res.status(400).json({ error: 'Organization name must be 2-100 characters' });
    }
    const updated = updateOrganization(req.orgId!, name, targetDb);
    return res.json({ organization: updated });
  });

  // DELETE /api/v1/orgs/current - Delete active organization (OWNER only)
  router.delete('/current', requireAuth, requireOrg, requirePermission('org:delete'), (req: AuthenticatedRequest, res: Response) => {
    deleteOrganization(req.orgId!, targetDb);
    return res.json({ status: 'deleted', id: req.orgId });
  });

  // GET /api/v1/orgs/current/members - List organization members
  router.get('/current/members', requireAuth, requireOrg, requirePermission('members:read'), (req: AuthenticatedRequest, res: Response) => {
    const members = listOrganizationMembers(req.orgId!, targetDb);
    const invitations = listInvitations(req.orgId!, targetDb);
    return res.json({ members, invitations });
  });

  // POST /api/v1/orgs/current/invitations - Invite a member
  router.post('/current/invitations', requireAuth, requireOrg, requirePermission('members:invite'), (req: AuthenticatedRequest, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = (req.body?.role || 'OPERATOR') as 'ADMIN' | 'OPERATOR' | 'VIEWER';
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (!['ADMIN', 'OPERATOR', 'VIEWER'].includes(role)) {
      return res.status(400).json({ error: 'Invitation role must be ADMIN, OPERATOR, or VIEWER' });
    }
    if (role === 'ADMIN' && req.orgRole !== 'OWNER') {
      return res.status(403).json({ error: 'Only an OWNER can invite an ADMIN' });
    }

    const invite = createInvitation(
      { orgId: req.orgId!, email, role, invitedByUserId: req.user!.userId },
      targetDb
    );
    return res.status(201).json({ invitation: invite });
  });

  // PATCH /api/v1/orgs/current/members/:userId - Update member role
  router.patch('/current/members/:userId', requireAuth, requireOrg, requirePermission('members:update_role'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const targetUserId = String(req.params.userId);
      const newRole = req.body?.role as OrgRole;
      if (!VALID_ROLES.has(newRole)) {
        return res.status(400).json({ error: 'Invalid role' });
      }
      const existing = getMembership(req.orgId!, targetUserId, targetDb);
      if (!existing) {
        return res.status(404).json({ error: 'Member not found' });
      }
      // ADMIN cannot modify an OWNER or promote someone to OWNER
      if (req.orgRole !== 'OWNER' && (existing.role === 'OWNER' || newRole === 'OWNER')) {
        return res.status(403).json({ error: 'Only an OWNER can assign or modify OWNER roles' });
      }
      const updated = updateMemberRole(req.orgId!, targetUserId, newRole, targetDb);
      return res.json({ member: updated });
    } catch (err) {
      if (err instanceof LastOwnerError) {
        return res.status(409).json({ error: err.message, code: 'LAST_OWNER_PROTECTED' });
      }
      return next(err);
    }
  });

  // DELETE /api/v1/orgs/current/members/:userId - Remove member
  router.delete('/current/members/:userId', requireAuth, requireOrg, requirePermission('members:remove'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const targetUserId = String(req.params.userId);
      const existing = getMembership(req.orgId!, targetUserId, targetDb);
      if (!existing) {
        return res.status(404).json({ error: 'Member not found' });
      }
      if (req.orgRole !== 'OWNER' && existing.role === 'OWNER') {
        return res.status(403).json({ error: 'Only an OWNER can remove an OWNER' });
      }
      removeOrganizationMember(req.orgId!, targetUserId, targetDb);
      return res.json({ status: 'removed', userId: targetUserId });
    } catch (err) {
      if (err instanceof LastOwnerError) {
        return res.status(409).json({ error: err.message, code: 'LAST_OWNER_PROTECTED' });
      }
      return next(err);
    }
  });

  // GET /api/v1/orgs/current/legacy-status - Check quarantined unassigned records (OWNER only)
  router.get('/current/legacy-status', requireAuth, requireOrg, requirePermission('admin:claim_legacy'), (_req: AuthenticatedRequest, res: Response) => {
    const counts = countLegacyRecords(targetDb);
    return res.json({ unassignedRecords: counts });
  });

  // POST /api/v1/orgs/current/claim-legacy - Controlled administrative ownership assignment (OWNER only)
  router.post('/current/claim-legacy', requireAuth, requireOrg, requirePermission('admin:claim_legacy'), (req: AuthenticatedRequest, res: Response) => {
    const claimed = claimLegacyRecords(req.orgId!, req.user!.userId, targetDb);
    return res.json({ status: 'claimed', organizationId: req.orgId, claimed });
  });

  return router;
}
