import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { encryptSecret, decryptSecret } from '../crypto.js';

export type IdentifierType = 'phone' | 'email' | 'crm_id';
export type VerificationStatus = 'unverified_caller_id' | 'otp_verified' | 'agent_verified' | 'crm_verified';

export interface CustomerRecord {
  id: string;
  organization_id: string;
  lead_id: string | null;
  primary_contact_reference: string | null;
  display_name: string;
  preferred_language: string | null;
  identity_status: VerificationStatus;
  memory_enabled: number;
  merged_into_customer_id: string | null;
  last_interaction_at: string | null;
  total_interactions: number;
  created_at: string;
  updated_at: string;
}

/**
 * Normalizes a phone number into E.164 format.
 * Supports Indian 10-digit numbers (defaults to +91) and international +[country][number].
 * Returns null if the input is not a valid phone number.
 */
export function normalizeE164Phone(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (hasPlus) {
    if (digits.length < 8 || digits.length > 15) return null;
    return `+${digits}`;
  }

  // Indian 10-digit mobile starting with 6-9
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  // 0-prefixed 11-digit Indian number
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  // 91-prefixed 12-digit Indian number
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export function normalizeIdentifier(type: IdentifierType, raw: string): string | null {
  if (type === 'phone') return normalizeE164Phone(raw);
  if (type === 'email') {
    const email = raw.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  }
  const clean = raw.trim();
  return clean.length >= 2 && clean.length <= 128 ? clean : null;
}

function getFingerprintKey(): Buffer {
  const raw = (process.env.CREDENTIALS_ENCRYPTION_KEY || '').trim();
  if (!raw) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY is required for keyed caller identity fingerprinting.');
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Computes a tenant-scoped keyed HMAC-SHA256 fingerprint (never a plain unsalted hash).
 */
export function computeKeyedFingerprint(orgId: string, type: IdentifierType, normalizedValue: string): string {
  const key = getFingerprintKey();
  return crypto
    .createHmac('sha256', key)
    .update(`${orgId}:${type}:${normalizedValue}`, 'utf8')
    .digest('hex');
}

export function maskIdentifier(type: IdentifierType, normalizedValue: string): string {
  if (type === 'phone') {
    if (normalizedValue.length <= 6) return '••••';
    return `${normalizedValue.slice(0, 3)}•••••${normalizedValue.slice(-4)}`;
  }
  if (type === 'email') {
    const [local, domain] = normalizedValue.split('@');
    if (!domain) return '••••';
    return `${local.slice(0, 1)}***@${domain}`;
  }
  return `${normalizedValue.slice(0, 2)}••••`;
}

export function logMemoryAudit(
  orgId: string,
  input: {
    customerId?: string | null;
    action: string;
    actorType: 'system' | 'user' | 'agent' | 'webhook';
    actorId?: string | null;
    reason?: string;
    details?: Record<string, unknown>;
  },
  targetDb: DatabaseSync = db
): string {
  const id = `maud_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO memory_audit_logs (id, organization_id, customer_id, action, actor_type, actor_id, reason, details_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      orgId,
      input.customerId || null,
      input.action,
      input.actorType,
      input.actorId || null,
      input.reason || null,
      JSON.stringify(input.details || {})
    );
  return id;
}

function followMergedCustomer(orgId: string, customer: CustomerRecord, targetDb: DatabaseSync): CustomerRecord {
  let current: CustomerRecord | undefined = customer;
  const visited = new Set<string>();
  while (current && current.merged_into_customer_id && !visited.has(current.id)) {
    visited.add(current.id);
    current = targetDb
      .prepare('SELECT * FROM customers WHERE id = ? AND organization_id = ?')
      .get(current.merged_into_customer_id, orgId) as CustomerRecord | undefined;
  }
  return current || customer;
}

export function lookupCustomerByIdentifier(
  orgId: string,
  type: IdentifierType,
  rawValue: string,
  targetDb: DatabaseSync = db
): CustomerRecord | null {
  const normalized = normalizeIdentifier(type, rawValue);
  if (!normalized) return null;

  const fp = computeKeyedFingerprint(orgId, type, normalized);
  const ident = targetDb
    .prepare(
      `SELECT customer_id FROM customer_identifiers
       WHERE organization_id = ? AND identifier_type = ? AND keyed_fingerprint = ?`
    )
    .get(orgId, type, fp) as { customer_id: string } | undefined;

  if (!ident) return null;

  const customer = targetDb
    .prepare('SELECT * FROM customers WHERE id = ? AND organization_id = ?')
    .get(ident.customer_id, orgId) as CustomerRecord | undefined;

  return customer ? followMergedCustomer(orgId, customer, targetDb) : null;
}

export function attachIdentifierToCustomer(
  orgId: string,
  customerId: string,
  type: IdentifierType,
  rawValue: string,
  verificationStatus: VerificationStatus = 'unverified_caller_id',
  targetDb: DatabaseSync = db
): { id: string; masked: string } | null {
  const normalized = normalizeIdentifier(type, rawValue);
  if (!normalized) return null;

  const fp = computeKeyedFingerprint(orgId, type, normalized);
  const existing = targetDb
    .prepare(
      `SELECT id, customer_id, masked_identifier FROM customer_identifiers
       WHERE organization_id = ? AND identifier_type = ? AND keyed_fingerprint = ?`
    )
    .get(orgId, type, fp) as { id: string; customer_id: string; masked_identifier: string } | undefined;

  if (existing) {
    return { id: existing.id, masked: existing.masked_identifier };
  }

  const encrypted = JSON.stringify(encryptSecret(normalized));
  const masked = maskIdentifier(type, normalized);
  const id = `cid_${crypto.randomUUID()}`;

  targetDb
    .prepare(
      `INSERT INTO customer_identifiers
       (id, organization_id, customer_id, identifier_type, encrypted_identifier, masked_identifier, keyed_fingerprint, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, orgId, customerId, type, encrypted, masked, fp, verificationStatus);

  return { id, masked };
}

export function resolveOrCreateCustomer(
  orgId: string,
  input: {
    customerId?: string;
    leadId?: string;
    phone?: string;
    email?: string;
    displayName?: string;
    preferredLanguage?: string;
    verificationStatus?: VerificationStatus;
    actorId?: string;
  },
  targetDb: DatabaseSync = db
): { customer: CustomerRecord; created: boolean; matchedBy: string } {
  // 1. Direct customerId lookup (strictly org-scoped)
  if (input.customerId) {
    const byId = targetDb
      .prepare('SELECT * FROM customers WHERE id = ? AND organization_id = ?')
      .get(input.customerId, orgId) as CustomerRecord | undefined;
    if (byId) {
      return { customer: followMergedCustomer(orgId, byId, targetDb), created: false, matchedBy: 'customer_id' };
    }
  }

  // 2. Phone identifier lookup
  if (input.phone) {
    const byPhone = lookupCustomerByIdentifier(orgId, 'phone', input.phone, targetDb);
    if (byPhone) {
      return { customer: byPhone, created: false, matchedBy: 'phone_fingerprint' };
    }
  }

  // 3. Email identifier lookup
  if (input.email) {
    const byEmail = lookupCustomerByIdentifier(orgId, 'email', input.email, targetDb);
    if (byEmail) {
      return { customer: byEmail, created: false, matchedBy: 'email_fingerprint' };
    }
  }

  // 4. Existing lead lookup within the same organization
  let linkedLeadId: string | null = input.leadId || null;
  let leadName = input.displayName;
  let leadPhone = input.phone;
  let leadEmail = input.email;

  if (linkedLeadId) {
    const byLeadCustomer = targetDb
      .prepare('SELECT * FROM customers WHERE organization_id = ? AND lead_id = ?')
      .get(orgId, linkedLeadId) as CustomerRecord | undefined;
    if (byLeadCustomer) {
      return { customer: followMergedCustomer(orgId, byLeadCustomer, targetDb), created: false, matchedBy: 'lead_id' };
    }
    const leadRow = targetDb
      .prepare('SELECT id, first_name, phone_number FROM leads WHERE id = ? AND organization_id = ?')
      .get(linkedLeadId, orgId) as { id: string; first_name: string; phone_number: string } | undefined;
    if (leadRow) {
      leadName = leadName || leadRow.first_name;
      leadPhone = leadPhone || leadRow.phone_number;
    } else {
      linkedLeadId = null;
    }
  } else if (leadPhone) {
    const normPhone = normalizeE164Phone(leadPhone);
    if (normPhone) {
      const leads = targetDb
        .prepare('SELECT id, first_name, phone_number FROM leads WHERE organization_id = ?')
        .all(orgId) as { id: string; first_name: string; phone_number: string }[];
      const matchedLead = leads.find((l) => normalizeE164Phone(l.phone_number) === normPhone);
      if (matchedLead) {
        linkedLeadId = matchedLead.id;
        leadName = leadName || matchedLead.first_name;
        const existingForLead = targetDb
          .prepare('SELECT * FROM customers WHERE organization_id = ? AND lead_id = ?')
          .get(orgId, matchedLead.id) as CustomerRecord | undefined;
        if (existingForLead) {
          attachIdentifierToCustomer(orgId, existingForLead.id, 'phone', normPhone, input.verificationStatus || 'unverified_caller_id', targetDb);
          return { customer: followMergedCustomer(orgId, existingForLead, targetDb), created: false, matchedBy: 'lead_phone' };
        }
      }
    }
  }

  // 5. Create new organization-scoped customer
  const normPhone = normalizeE164Phone(leadPhone);
  const normEmail = leadEmail ? normalizeIdentifier('email', leadEmail) : null;
  const primaryRef = normPhone
    ? maskIdentifier('phone', normPhone)
    : normEmail
      ? maskIdentifier('email', normEmail)
      : null;

  const customerId = `cust_${crypto.randomUUID()}`;
  const status: VerificationStatus = input.verificationStatus || (linkedLeadId ? 'crm_verified' : 'unverified_caller_id');
  const displayName = (leadName || 'Caller').trim().slice(0, 120) || 'Caller';
  const prefLang = (input.preferredLanguage || 'hinglish').toLowerCase();

  targetDb
    .prepare(
      `INSERT INTO customers
       (id, organization_id, lead_id, primary_contact_reference, display_name, preferred_language, identity_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(customerId, orgId, linkedLeadId, primaryRef, displayName, prefLang, status);

  if (normPhone) {
    attachIdentifierToCustomer(orgId, customerId, 'phone', normPhone, status, targetDb);
  }
  if (normEmail) {
    attachIdentifierToCustomer(orgId, customerId, 'email', normEmail, status, targetDb);
  }

  logMemoryAudit(
    orgId,
    {
      customerId,
      action: 'customer_created',
      actorType: input.actorId ? 'user' : 'system',
      actorId: input.actorId || null,
      details: { identity_status: status, has_lead: Boolean(linkedLeadId) },
    },
    targetDb
  );

  const created = targetDb
    .prepare('SELECT * FROM customers WHERE id = ? AND organization_id = ?')
    .get(customerId, orgId) as unknown as CustomerRecord;

  return { customer: created, created: true, matchedBy: 'created' };
}

export function listCustomers(orgId: string, limit = 100, targetDb: DatabaseSync = db): CustomerRecord[] {
  return targetDb
    .prepare(
      `SELECT * FROM customers
       WHERE organization_id = ? AND merged_into_customer_id IS NULL
       ORDER BY COALESCE(last_interaction_at, updated_at) DESC
       LIMIT ?`
    )
    .all(orgId, Math.max(1, Math.min(limit, 500))) as unknown as CustomerRecord[];
}

export function getCustomerById(orgId: string, customerId: string, targetDb: DatabaseSync = db): CustomerRecord | null {
  const row = targetDb
    .prepare('SELECT * FROM customers WHERE id = ? AND organization_id = ?')
    .get(customerId, orgId) as CustomerRecord | undefined;
  return row ? followMergedCustomer(orgId, row, targetDb) : null;
}

export function listCustomerIdentifiers(orgId: string, customerId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      `SELECT id, identifier_type, masked_identifier, verification_status, created_at
       FROM customer_identifiers
       WHERE organization_id = ? AND customer_id = ?
       ORDER BY created_at ASC`
    )
    .all(orgId, customerId);
}

export function decryptCustomerIdentifierForAuthorizedAction(
  orgId: string,
  identifierId: string,
  targetDb: DatabaseSync = db
): string | null {
  const row = targetDb
    .prepare('SELECT encrypted_identifier FROM customer_identifiers WHERE id = ? AND organization_id = ?')
    .get(identifierId, orgId) as { encrypted_identifier: string } | undefined;
  if (!row) return null;
  const payload = JSON.parse(row.encrypted_identifier);
  return decryptSecret(payload);
}

export function correctCustomerIdentity(
  orgId: string,
  customerId: string,
  updates: { displayName?: string; preferredLanguage?: string; identityStatus?: VerificationStatus },
  actorId: string,
  reason: string,
  targetDb: DatabaseSync = db
): CustomerRecord | null {
  const existing = getCustomerById(orgId, customerId, targetDb);
  if (!existing) return null;

  targetDb
    .prepare(
      `UPDATE customers
       SET display_name = COALESCE(?, display_name),
           preferred_language = COALESCE(?, preferred_language),
           identity_status = COALESCE(?, identity_status),
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(
      updates.displayName ?? null,
      updates.preferredLanguage ?? null,
      updates.identityStatus ?? null,
      existing.id,
      orgId
    );

  logMemoryAudit(
    orgId,
    {
      customerId: existing.id,
      action: 'identity_corrected',
      actorType: 'user',
      actorId,
      reason,
      details: updates,
    },
    targetDb
  );

  return getCustomerById(orgId, existing.id, targetDb);
}

export function mergeCustomers(
  orgId: string,
  sourceCustomerId: string,
  targetCustomerId: string,
  actorId: string,
  reason: string,
  targetDb: DatabaseSync = db
): { merged: boolean; targetCustomer: CustomerRecord | null } {
  if (sourceCustomerId === targetCustomerId) {
    throw new Error('Cannot merge a customer into itself');
  }
  const source = getCustomerById(orgId, sourceCustomerId, targetDb);
  const target = getCustomerById(orgId, targetCustomerId, targetDb);
  if (!source || !target) {
    return { merged: false, targetCustomer: null };
  }

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    targetDb
      .prepare('UPDATE OR IGNORE customer_identifiers SET customer_id = ? WHERE organization_id = ? AND customer_id = ?')
      .run(target.id, orgId, source.id);
    targetDb
      .prepare('UPDATE customer_memories SET customer_id = ? WHERE organization_id = ? AND customer_id = ?')
      .run(target.id, orgId, source.id);
    targetDb
      .prepare('UPDATE customer_memories_fts SET customer_id = ? WHERE organization_id = ? AND customer_id = ?')
      .run(target.id, orgId, source.id);
    targetDb
      .prepare('UPDATE conversation_summaries SET customer_id = ? WHERE organization_id = ? AND customer_id = ?')
      .run(target.id, orgId, source.id);
    targetDb
      .prepare('UPDATE customer_actions SET customer_id = ? WHERE organization_id = ? AND customer_id = ?')
      .run(target.id, orgId, source.id);
    targetDb
      .prepare(
        `UPDATE customers
         SET total_interactions = total_interactions + ?,
             updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      )
      .run(source.total_interactions, target.id, orgId);
    targetDb
      .prepare(
        `UPDATE customers
         SET merged_into_customer_id = ?, updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      )
      .run(target.id, source.id, orgId);

    logMemoryAudit(
      orgId,
      {
        customerId: target.id,
        action: 'customer_merged',
        actorType: 'user',
        actorId,
        reason,
        details: { sourceCustomerId: source.id, targetCustomerId: target.id },
      },
      targetDb
    );
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return { merged: true, targetCustomer: getCustomerById(orgId, target.id, targetDb) };
}
