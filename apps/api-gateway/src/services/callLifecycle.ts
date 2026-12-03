import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db, getOrgWallet } from './db.js';
import type { NormalizedCallStatus, NormalizedWebhookEvent, TelephonyProviderName } from './telephony/types.js';

const TERMINAL_STATUSES = new Set<NormalizedCallStatus>(['completed', 'busy', 'no_answer', 'failed', 'cancelled']);

const STATUS_RANK: Record<NormalizedCallStatus, number> = {
  queued: 1,
  initiating: 2,
  ringing: 3,
  answered: 4,
  in_progress: 5,
  completed: 10,
  busy: 10,
  no_answer: 10,
  failed: 10,
  cancelled: 10,
};

export function isPhoneSuppressed(orgId: string, phone: string, targetDb: DatabaseSync = db): boolean {
  const row = targetDb
    .prepare('SELECT id FROM dnc_suppression WHERE organization_id = ? AND phone_number = ?')
    .get(orgId, phone);
  return Boolean(row);
}

export function addSuppression(
  orgId: string,
  phone: string,
  reason = 'opt_out',
  source = 'api',
  targetDb: DatabaseSync = db
) {
  const id = `dnc_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO dnc_suppression (id, organization_id, phone_number, reason, source)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(organization_id, phone_number) DO UPDATE SET reason = excluded.reason, source = excluded.source`
    )
    .run(id, orgId, phone, reason, source);
}

export function removeSuppression(orgId: string, phone: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb
    .prepare('DELETE FROM dnc_suppression WHERE organization_id = ? AND phone_number = ?')
    .run(orgId, phone);
  return Number(res.changes) > 0;
}

export function recordConsent(
  orgId: string,
  input: { leadId?: string; phone: string; source: string; purpose?: string },
  targetDb: DatabaseSync = db
) {
  const id = `cns_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO consent_records (id, organization_id, lead_id, phone_number, consent_source, consent_purpose)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, orgId, input.leadId || null, input.phone, input.source, input.purpose || 'telecalling');
  return id;
}

export function isWithinCallingHoursIST(now: Date = new Date(), enforce = true): boolean {
  if (!enforce) return true;
  // Convert to IST (UTC+5:30)
  const istMs = now.getTime() + 330 * 60_000;
  const istDate = new Date(istMs);
  const hour = istDate.getUTCHours();
  return hour >= 9 && hour < 21;
}

export function createTelephonyCallRecord(
  orgId: string,
  input: {
    leadId: string;
    leadName: string;
    agentId: string;
    campaignId?: string | null;
    provider: TelephonyProviderName;
    toNumber: string;
    fromNumber: string;
    idempotencyKey?: string;
  },
  targetDb: DatabaseSync = db
) {
  if (input.idempotencyKey) {
    const existing = targetDb
      .prepare('SELECT * FROM call_sessions WHERE organization_id = ? AND idempotency_key = ?')
      .get(orgId, input.idempotencyKey);
    if (existing) {
      return { call: existing, deduplicated: true };
    }
  }

  const id = `call_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO call_sessions (
        id, organization_id, lead_id, lead_name, agent_id, campaign_id,
        provider, to_number, from_number, direction, status, idempotency_key, started_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'outbound', 'queued', ?, datetime('now'))`
    )
    .run(
      id,
      orgId,
      input.leadId,
      input.leadName,
      input.agentId,
      input.campaignId || null,
      input.provider,
      input.toNumber,
      input.fromNumber,
      input.idempotencyKey || null
    );

  return {
    call: targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(id, orgId),
    deduplicated: false,
  };
}

export function markCallInitiated(
  orgId: string,
  callId: string,
  providerCallId: string,
  status: NormalizedCallStatus,
  rawMeta: Record<string, any> = {},
  targetDb: DatabaseSync = db
) {
  targetDb
    .prepare(
      `UPDATE call_sessions
       SET provider_call_id = ?, status = ?, provider_metadata = ?
       WHERE id = ? AND organization_id = ?`
    )
    .run(providerCallId, status, JSON.stringify(rawMeta), callId, orgId);
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(callId, orgId);
}

export function markCallFailed(
  orgId: string,
  callId: string,
  reason: string,
  targetDb: DatabaseSync = db
) {
  targetDb
    .prepare(
      `UPDATE call_sessions
       SET status = 'failed', failure_reason = ?, ended_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(reason, callId, orgId);
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(callId, orgId);
}

/**
 * Idempotent usage & wallet debit for a completed call.
 * Uses usage_ledger(call_id UNIQUE) so retried webhooks never double-charge.
 */
export function settleCallUsage(
  orgId: string,
  callId: string,
  provider: string,
  durationSeconds: number,
  providerCost?: number,
  targetDb: DatabaseSync = db
) {
  const existing = targetDb
    .prepare('SELECT * FROM usage_ledger WHERE call_id = ? AND organization_id = ?')
    .get(callId, orgId);
  if (existing) {
    return { settled: false, reason: 'already_settled', ledger: existing };
  }

  const billedMinutes = durationSeconds > 0 ? Math.max(1, Math.ceil(durationSeconds / 60)) : 0;
  const estimatedCostInr = Number((billedMinutes * 5.0).toFixed(2));
  const finalCostInr = providerCost !== undefined && Number.isFinite(providerCost) ? Number(providerCost.toFixed(2)) : estimatedCostInr;

  const wallet = getOrgWallet(orgId, targetDb);
  const newBalance = Math.max(0, Number((wallet.balance_inr - finalCostInr).toFixed(2)));
  const ledgerId = `usg_${crypto.randomUUID()}`;

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    targetDb
      .prepare(
        `INSERT INTO usage_ledger (id, organization_id, call_id, provider, duration_seconds, estimated_cost_inr, provider_cost_inr, final_cost_inr, currency, billing_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'settled')`
      )
      .run(ledgerId, orgId, callId, provider, durationSeconds, estimatedCostInr, providerCost ?? null, finalCostInr);

    targetDb
      .prepare("UPDATE wallet SET balance_inr = ?, updated_at = datetime('now') WHERE organization_id = ?")
      .run(newBalance, orgId);

    if (finalCostInr > 0) {
      targetDb
        .prepare(
          `INSERT INTO transactions (id, type, desc, amount, status, organization_id, created_at)
           VALUES (?, 'Outbound PSTN Call', ?, ?, 'Settled', ?, datetime('now'))`
        )
        .run(
          `TXN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          `${provider.toUpperCase()} call ${callId.slice(0, 12)} (${durationSeconds}s)`,
          `- ₹ ${finalCostInr.toFixed(2)}`,
          orgId
        );
    }

    targetDb
      .prepare(
        `UPDATE call_sessions
         SET estimated_cost_inr = ?, provider_cost_inr = ?, cost_inr = ?, billing_status = 'settled'
         WHERE id = ? AND organization_id = ?`
      )
      .run(estimatedCostInr, providerCost ?? null, finalCostInr, callId, orgId);

    targetDb.exec('COMMIT');
    return {
      settled: true,
      newBalanceInr: newBalance,
      ledger: targetDb.prepare('SELECT * FROM usage_ledger WHERE id = ?').get(ledgerId),
    };
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }
}

export function applyWebhookEvent(
  orgId: string,
  callId: string,
  event: NormalizedWebhookEvent,
  targetDb: DatabaseSync = db
): { processed: boolean; duplicate: boolean; ignoredOutOfOrder: boolean; call: any } {
  // Check idempotent event_key
  const existingEvent = targetDb
    .prepare('SELECT status FROM webhook_events WHERE event_key = ?')
    .get(event.eventKey) as { status: string } | undefined;

  if (existingEvent && existingEvent.status === 'processed') {
    const call = targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(callId, orgId);
    return { processed: false, duplicate: true, ignoredOutOfOrder: false, call };
  }

  const eventId = `whe_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO webhook_events (id, provider, event_key, call_id, organization_id, payload_json, status, attempts)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', 1)
       ON CONFLICT(event_key) DO UPDATE SET attempts = attempts + 1`
    )
    .run(eventId, event.provider, event.eventKey, callId, orgId, JSON.stringify(event.raw));

  const call = targetDb
    .prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?')
    .get(callId, orgId) as any;

  if (!call) {
    targetDb
      .prepare("UPDATE webhook_events SET status = 'failed', error_message = 'Call not found for organization' WHERE event_key = ?")
      .run(event.eventKey);
    return { processed: false, duplicate: false, ignoredOutOfOrder: false, call: null };
  }

  const currentStatus = (call.status || 'queued') as NormalizedCallStatus;
  const currentRank = STATUS_RANK[currentStatus] || 0;
  const nextRank = STATUS_RANK[event.status] || 0;

  // Prevent out-of-order status regressions (e.g., ringing arriving after completed)
  if (nextRank < currentRank || (TERMINAL_STATUSES.has(currentStatus) && currentStatus !== event.status)) {
    targetDb
      .prepare("UPDATE webhook_events SET status = 'ignored', processed_at = datetime('now') WHERE event_key = ?")
      .run(event.eventKey);
    return { processed: false, duplicate: false, ignoredOutOfOrder: true, call };
  }

  const isAnswered = event.status === 'answered' || event.status === 'in_progress';
  const isTerminal = TERMINAL_STATUSES.has(event.status);

  targetDb
    .prepare(
      `UPDATE call_sessions
       SET status = ?,
           duration_seconds = COALESCE(?, duration_seconds),
           recording_url = COALESCE(?, recording_url),
           failure_reason = COALESCE(?, failure_reason),
           answer_timestamp = CASE WHEN ? AND answer_timestamp IS NULL THEN datetime('now') ELSE answer_timestamp END,
           ended_at = CASE WHEN ? THEN datetime('now') ELSE ended_at END,
           outcome = CASE WHEN ? THEN ? ELSE outcome END
       WHERE id = ? AND organization_id = ?`
    )
    .run(
      event.status,
      event.durationSeconds ?? null,
      event.recordingUrl ?? null,
      event.failureReason ?? null,
      isAnswered ? 1 : 0,
      isTerminal ? 1 : 0,
      isTerminal ? 1 : 0,
      event.status,
      callId,
      orgId
    );

  if (isTerminal) {
    const dur = event.durationSeconds ?? call.duration_seconds ?? 0;
    settleCallUsage(orgId, callId, event.provider, dur, event.providerCost, targetDb);
  }

  targetDb
    .prepare("UPDATE webhook_events SET status = 'processed', processed_at = datetime('now') WHERE event_key = ?")
    .run(event.eventKey);

  return {
    processed: true,
    duplicate: false,
    ignoredOutOfOrder: false,
    call: targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(callId, orgId),
  };
}
