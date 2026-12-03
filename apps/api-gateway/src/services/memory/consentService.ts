import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { logMemoryAudit } from './identityService.js';

export type MemoryConsentType = 'recording' | 'transcription' | 'ai_processing' | 'persistent_memory';
export type MemoryConsentStatus = 'granted' | 'denied' | 'withdrawn';

export interface RetentionPolicy {
  organization_id: string;
  retention_days: number;
  auto_delete_on_withdrawal: number;
  legal_hold: number;
  legal_hold_reason: string | null;
  updated_at: string;
}

export function getRetentionPolicy(orgId: string, targetDb: DatabaseSync = db): RetentionPolicy {
  const row = targetDb
    .prepare('SELECT * FROM memory_retention_policies WHERE organization_id = ?')
    .get(orgId) as RetentionPolicy | undefined;
  if (row) return row;
  return {
    organization_id: orgId,
    retention_days: 180,
    auto_delete_on_withdrawal: 1,
    legal_hold: 0,
    legal_hold_reason: null,
    updated_at: new Date().toISOString(),
  };
}

export function upsertRetentionPolicy(
  orgId: string,
  input: { retentionDays?: number; autoDeleteOnWithdrawal?: boolean; legalHold?: boolean; legalHoldReason?: string | null },
  actorId: string,
  targetDb: DatabaseSync = db
): RetentionPolicy {
  const current = getRetentionPolicy(orgId, targetDb);
  const retentionDays = Math.max(1, Math.min(3650, Number(input.retentionDays ?? current.retention_days)));
  const autoDelete = input.autoDeleteOnWithdrawal === undefined ? current.auto_delete_on_withdrawal : input.autoDeleteOnWithdrawal ? 1 : 0;
  const legalHold = input.legalHold === undefined ? current.legal_hold : input.legalHold ? 1 : 0;
  const reason = input.legalHoldReason !== undefined ? input.legalHoldReason : current.legal_hold_reason;

  targetDb
    .prepare(
      `INSERT INTO memory_retention_policies (organization_id, retention_days, auto_delete_on_withdrawal, legal_hold, legal_hold_reason, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(organization_id) DO UPDATE SET
         retention_days = excluded.retention_days,
         auto_delete_on_withdrawal = excluded.auto_delete_on_withdrawal,
         legal_hold = excluded.legal_hold,
         legal_hold_reason = excluded.legal_hold_reason,
         updated_at = datetime('now')`
    )
    .run(orgId, retentionDays, autoDelete, legalHold, reason);

  logMemoryAudit(
    orgId,
    {
      action: 'retention_policy_updated',
      actorType: 'user',
      actorId,
      details: { retentionDays, autoDelete, legalHold, reason },
    },
    targetDb
  );

  return getRetentionPolicy(orgId, targetDb);
}

export function getCustomerConsents(orgId: string, customerId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      `SELECT id, consent_type, consent_status, consent_source, granted_at, withdrawn_at, updated_at
       FROM memory_consents
       WHERE organization_id = ? AND customer_id = ?
       ORDER BY consent_type ASC`
    )
    .all(orgId, customerId) as {
      id: string;
      consent_type: MemoryConsentType;
      consent_status: MemoryConsentStatus;
      consent_source: string;
      granted_at: string | null;
      withdrawn_at: string | null;
      updated_at: string;
    }[];
}

export function hasPersistentMemoryConsent(
  orgId: string,
  customerId: string,
  targetDb: DatabaseSync = db
): { allowed: boolean; reason: string } {
  const customer = targetDb
    .prepare('SELECT memory_enabled FROM customers WHERE id = ? AND organization_id = ?')
    .get(customerId, orgId) as { memory_enabled: number } | undefined;

  if (!customer) {
    return { allowed: false, reason: 'customer_not_found' };
  }
  if (!customer.memory_enabled) {
    return { allowed: false, reason: 'memory_disabled_on_profile' };
  }

  const consent = targetDb
    .prepare(
      `SELECT consent_status FROM memory_consents
       WHERE organization_id = ? AND customer_id = ? AND consent_type = 'persistent_memory'`
    )
    .get(orgId, customerId) as { consent_status: MemoryConsentStatus } | undefined;

  if (!consent) {
    return { allowed: false, reason: 'persistent_memory_consent_not_granted' };
  }
  if (consent.consent_status !== 'granted') {
    return { allowed: false, reason: `persistent_memory_consent_${consent.consent_status}` };
  }
  return { allowed: true, reason: 'granted' };
}

export function setCustomerConsent(
  orgId: string,
  customerId: string,
  input: {
    consentType: MemoryConsentType;
    status: MemoryConsentStatus;
    source: string;
  },
  actor: { type: 'user' | 'system' | 'agent'; id?: string },
  targetDb: DatabaseSync = db
) {
  const id = `mcns_${crypto.randomUUID()}`;
  const grantedAt = input.status === 'granted' ? new Date().toISOString() : null;
  const withdrawnAt = input.status === 'withdrawn' ? new Date().toISOString() : null;

  targetDb
    .prepare(
      `INSERT INTO memory_consents (id, organization_id, customer_id, consent_type, consent_status, consent_source, granted_at, withdrawn_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(organization_id, customer_id, consent_type) DO UPDATE SET
         consent_status = excluded.consent_status,
         consent_source = excluded.consent_source,
         granted_at = COALESCE(excluded.granted_at, memory_consents.granted_at),
         withdrawn_at = excluded.withdrawn_at,
         updated_at = datetime('now')`
    )
    .run(id, orgId, customerId, input.consentType, input.status, input.source, grantedAt, withdrawnAt);

  if (input.consentType === 'persistent_memory' && input.status === 'granted') {
    targetDb
      .prepare("UPDATE customers SET memory_enabled = 1, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(customerId, orgId);
  }

  logMemoryAudit(
    orgId,
    {
      customerId,
      action: `consent_${input.status}`,
      actorType: actor.type,
      actorId: actor.id || null,
      details: { consentType: input.consentType, source: input.source },
    },
    targetDb
  );
}

export function withdrawPersistentMemoryConsent(
  orgId: string,
  customerId: string,
  actor: { type: 'user' | 'system' | 'agent'; id?: string },
  reason: string,
  targetDb: DatabaseSync = db
): {
  withdrawn: boolean;
  deletedMemories: number;
  deletedSummaries: number;
  retainedDueToLegalHold: boolean;
  retentionBasis: string;
} {
  const policy = getRetentionPolicy(orgId, targetDb);
  let deletedMemories = 0;
  let deletedSummaries = 0;
  let retainedDueToLegalHold = false;
  let retentionBasis = 'deleted_per_withdrawal_policy';

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    setCustomerConsent(
      orgId,
      customerId,
      { consentType: 'persistent_memory', status: 'withdrawn', source: reason || 'customer_request' },
      actor,
      targetDb
    );

    targetDb
      .prepare("UPDATE customers SET memory_enabled = 0, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(customerId, orgId);

    if (policy.legal_hold) {
      retainedDueToLegalHold = true;
      retentionBasis = policy.legal_hold_reason || 'organization_legal_hold';
    } else if (policy.auto_delete_on_withdrawal) {
      const memRes = targetDb
        .prepare('DELETE FROM customer_memories WHERE organization_id = ? AND customer_id = ?')
        .run(orgId, customerId);
      deletedMemories = Number(memRes.changes);

      targetDb
        .prepare('DELETE FROM customer_memories_fts WHERE organization_id = ? AND customer_id = ?')
        .run(orgId, customerId);

      const sumRes = targetDb
        .prepare('DELETE FROM conversation_summaries WHERE organization_id = ? AND customer_id = ?')
        .run(orgId, customerId);
      deletedSummaries = Number(sumRes.changes);

      targetDb
        .prepare("UPDATE customer_actions SET status = 'cancelled', updated_at = datetime('now') WHERE organization_id = ? AND customer_id = ? AND status IN ('pending', 'in_progress')")
        .run(orgId, customerId);
    } else {
      retentionBasis = 'disabled_new_extraction_existing_retained_until_expiry';
    }

    logMemoryAudit(
      orgId,
      {
        customerId,
        action: 'memory_consent_withdrawn_enforced',
        actorType: actor.type,
        actorId: actor.id || null,
        reason,
        details: { deletedMemories, deletedSummaries, retainedDueToLegalHold, retentionBasis },
      },
      targetDb
    );
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return {
    withdrawn: true,
    deletedMemories,
    deletedSummaries,
    retainedDueToLegalHold,
    retentionBasis,
  };
}

export function purgeExpiredMemories(orgId: string, targetDb: DatabaseSync = db): number {
  const policy = getRetentionPolicy(orgId, targetDb);
  if (policy.legal_hold) return 0;

  const expiredIds = targetDb
    .prepare(
      `SELECT id FROM customer_memories
       WHERE organization_id = ? AND expires_at IS NOT NULL AND expires_at <= datetime('now')`
    )
    .all(orgId) as { id: string }[];

  if (expiredIds.length === 0) return 0;

  for (const row of expiredIds) {
    targetDb.prepare('DELETE FROM customer_memories_fts WHERE memory_id = ? AND organization_id = ?').run(row.id, orgId);
  }
  const res = targetDb
    .prepare(
      `DELETE FROM customer_memories
       WHERE organization_id = ? AND expires_at IS NOT NULL AND expires_at <= datetime('now')`
    )
    .run(orgId);

  const count = Number(res.changes);
  if (count > 0) {
    logMemoryAudit(
      orgId,
      {
        action: 'expired_memories_purged',
        actorType: 'system',
        details: { purgedCount: count },
      },
      targetDb
    );
  }
  return count;
}
