import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from './db.js';
import type { OrgRole } from './rbac.js';

export class LastOwnerError extends Error {
  constructor() {
    super('Cannot remove or demote the final organization OWNER');
    this.name = 'LastOwnerError';
  }
}

export class InvitationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'InvitationError';
    this.status = status;
  }
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'workspace';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export function createOrganization(
  input: { name: string; ownerUserId: string; ownerEmail: string },
  targetDb: DatabaseSync = db
) {
  const orgId = `org_${crypto.randomUUID()}`;
  const memberId = `mem_${crypto.randomUUID()}`;
  const walletId = `wal_${orgId}`;
  const slug = slugify(input.name);

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    targetDb.prepare(`
      INSERT INTO organizations (id, name, slug, owner_user_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(orgId, input.name.trim(), slug, input.ownerUserId);

    targetDb.prepare(`
      INSERT INTO organization_members (id, organization_id, user_id, email, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'OWNER', datetime('now'), datetime('now'))
    `).run(memberId, orgId, input.ownerUserId, input.ownerEmail.toLowerCase());

    targetDb.prepare(`
      INSERT INTO wallet (id, balance_inr, organization_id, updated_at)
      VALUES (?, 100.0, ?, datetime('now'))
    `).run(walletId, orgId);

    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return targetDb.prepare('SELECT * FROM organizations WHERE id = ?').get(orgId);
}

export function listUserOrganizations(userId: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare(`
    SELECT o.id, o.name, o.slug, o.owner_user_id, o.created_at, m.role
    FROM organizations o
    INNER JOIN organization_members m ON m.organization_id = o.id
    WHERE m.user_id = ?
    ORDER BY o.created_at ASC
  `).all(userId);
}

export function getMembership(
  orgId: string,
  userId: string,
  targetDb: DatabaseSync = db
): { organization_id: string; user_id: string; role: OrgRole; email: string } | null {
  const row = targetDb.prepare(`
    SELECT organization_id, user_id, role, email
    FROM organization_members
    WHERE organization_id = ? AND user_id = ?
  `).get(orgId, userId) as any;
  return row || null;
}

export function getOrganizationById(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare('SELECT * FROM organizations WHERE id = ?').get(orgId) || null;
}

export function updateOrganization(orgId: string, name: string, targetDb: DatabaseSync = db) {
  targetDb.prepare(`
    UPDATE organizations SET name = ?, updated_at = datetime('now') WHERE id = ?
  `).run(name.trim(), orgId);
  return getOrganizationById(orgId, targetDb);
}

export function deleteOrganization(orgId: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM organizations WHERE id = ?').run(orgId);
  return Number(res.changes) > 0;
}

export function listOrganizationMembers(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare(`
    SELECT id, organization_id, user_id, email, role, created_at, updated_at
    FROM organization_members
    WHERE organization_id = ?
    ORDER BY created_at ASC
  `).all(orgId);
}

function countOwners(orgId: string, targetDb: DatabaseSync): number {
  const row = targetDb.prepare(
    `SELECT count(*) as cnt FROM organization_members WHERE organization_id = ? AND role = 'OWNER'`
  ).get(orgId) as { cnt: number };
  return row.cnt;
}

export function updateMemberRole(
  orgId: string,
  targetUserId: string,
  newRole: OrgRole,
  targetDb: DatabaseSync = db
) {
  const member = getMembership(orgId, targetUserId, targetDb);
  if (!member) return null;

  if (member.role === 'OWNER' && newRole !== 'OWNER' && countOwners(orgId, targetDb) <= 1) {
    throw new LastOwnerError();
  }

  targetDb.prepare(`
    UPDATE organization_members
    SET role = ?, updated_at = datetime('now')
    WHERE organization_id = ? AND user_id = ?
  `).run(newRole, orgId, targetUserId);

  return getMembership(orgId, targetUserId, targetDb);
}

export function removeOrganizationMember(
  orgId: string,
  targetUserId: string,
  targetDb: DatabaseSync = db
): boolean {
  const member = getMembership(orgId, targetUserId, targetDb);
  if (!member) return false;

  if (member.role === 'OWNER' && countOwners(orgId, targetDb) <= 1) {
    throw new LastOwnerError();
  }

  const res = targetDb.prepare(
    'DELETE FROM organization_members WHERE organization_id = ? AND user_id = ?'
  ).run(orgId, targetUserId);
  return Number(res.changes) > 0;
}

export function createInvitation(
  input: {
    orgId: string;
    email: string;
    role: 'ADMIN' | 'OPERATOR' | 'VIEWER';
    invitedByUserId: string;
    expiresInHours?: number;
  },
  targetDb: DatabaseSync = db
) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const id = `inv_${crypto.randomUUID()}`;
  const hours = input.expiresInHours ?? 48;
  const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();

  targetDb.prepare(`
    INSERT INTO organization_invitations (id, organization_id, email, role, token_hash, invited_by_user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(id, input.orgId, input.email.trim().toLowerCase(), input.role, tokenHash, input.invitedByUserId, expiresAt);

  return {
    id,
    organizationId: input.orgId,
    email: input.email.trim().toLowerCase(),
    role: input.role,
    expiresAt,
    token: rawToken,
  };
}

export function listInvitations(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare(`
    SELECT id, organization_id, email, role, invited_by_user_id, expires_at, used_at, created_at
    FROM organization_invitations
    WHERE organization_id = ?
    ORDER BY created_at DESC
  `).all(orgId);
}

export function acceptInvitation(
  input: { token: string; userId: string; userEmail: string },
  targetDb: DatabaseSync = db
) {
  const tokenHash = crypto.createHash('sha256').update(input.token.trim()).digest('hex');

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    const invite = targetDb.prepare(`
      SELECT * FROM organization_invitations WHERE token_hash = ?
    `).get(tokenHash) as any;

    if (!invite) {
      throw new InvitationError('Invalid invitation token', 404);
    }
    if (invite.used_at) {
      throw new InvitationError('Invitation token has already been used', 409);
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      throw new InvitationError('Invitation token has expired', 410);
    }
    if (input.userEmail && invite.email.toLowerCase() !== input.userEmail.toLowerCase()) {
      throw new InvitationError('Invitation email does not match authenticated user', 403);
    }

    targetDb.prepare(`
      UPDATE organization_invitations SET used_at = datetime('now') WHERE id = ?
    `).run(invite.id);

    const existing = getMembership(invite.organization_id, input.userId, targetDb);
    if (!existing) {
      targetDb.prepare(`
        INSERT INTO organization_members (id, organization_id, user_id, email, role, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      `).run(`mem_${crypto.randomUUID()}`, invite.organization_id, input.userId, input.userEmail.toLowerCase(), invite.role);
    }

    targetDb.exec('COMMIT');
    return {
      organizationId: invite.organization_id,
      role: invite.role,
    };
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }
}

const TENANT_TABLES = [
  'leads',
  'call_sessions',
  'voice_agents',
  'campaigns',
  'app_settings',
  'encrypted_credentials',
  'wallet',
  'transactions',
];

export function countLegacyRecords(targetDb: DatabaseSync = db): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tbl of TENANT_TABLES) {
    const row = targetDb.prepare(`SELECT count(*) as cnt FROM ${tbl} WHERE organization_id IS NULL`).get() as { cnt: number };
    counts[tbl] = row.cnt;
  }
  return counts;
}

export function claimLegacyRecords(
  orgId: string,
  performedByUserId: string,
  targetDb: DatabaseSync = db
): Record<string, number> {
  const claimed: Record<string, number> = {};

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    for (const tbl of TENANT_TABLES) {
      const res = targetDb.prepare(
        `UPDATE ${tbl} SET organization_id = ? WHERE organization_id IS NULL`
      ).run(orgId);
      const count = Number(res.changes);
      claimed[tbl] = count;
      if (count > 0) {
        targetDb.prepare(`
          INSERT INTO ownership_audit_logs (id, organization_id, table_name, record_count, performed_by_user_id)
          VALUES (?, ?, ?, ?, ?)
        `).run(`aud_${crypto.randomUUID()}`, orgId, tbl, count, performedByUserId);
      }
    }
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return claimed;
}
