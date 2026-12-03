import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { ensureOrganizationSubscription } from './subscriptionService.js';

export interface UsageDecision {
  allowed: boolean;
  featureCode: string;
  currentUsage: number;
  limit: number | null;
  remaining: number | null;
  subscriptionStatus: string;
  reason?: string;
  upgradeUrl: string;
}

export function getCurrentBillingPeriod(orgId: string, targetDb: DatabaseSync = db) {
  const sub = ensureOrganizationSubscription(orgId, targetDb);
  return {
    subscriptionId: sub.id as string,
    status: sub.status as string,
    gracePeriodEnd: sub.grace_period_end as string | null,
    periodStart: sub.current_period_start as string,
    periodEnd: sub.current_period_end as string,
  };
}

export function getOrganizationEntitlements(orgId: string, targetDb: DatabaseSync = db) {
  const sub = ensureOrganizationSubscription(orgId, targetDb);
  const rows = targetDb
    .prepare(
      `SELECT feature_code, enabled, numeric_limit, source
       FROM billing_entitlements
       WHERE organization_id = ? AND (effective_until IS NULL OR effective_until > datetime('now'))`
    )
    .all(orgId) as { feature_code: string; enabled: number; numeric_limit: number | null; source: string }[];

  const map: Record<string, { enabled: boolean; limit: number | null; source: string }> = {};
  for (const r of rows) {
    map[r.feature_code] = { enabled: Boolean(r.enabled), limit: r.numeric_limit, source: r.source };
  }
  return { subscription: sub, entitlements: map };
}

export function hasFeatureAccess(orgId: string, featureCode: string, targetDb: DatabaseSync = db): boolean {
  const { subscription, entitlements } = getOrganizationEntitlements(orgId, targetDb);
  if (subscription.status === 'halted' || subscription.status === 'expired') {
    if (featureCode === 'advanced_analytics') return false;
  }
  if (subscription.status === 'past_due' && subscription.grace_period_end) {
    if (new Date(subscription.grace_period_end).getTime() < Date.now()) {
      if (featureCode === 'advanced_analytics') return false;
    }
  }
  const ent = entitlements[featureCode];
  return ent ? ent.enabled : false;
}

function getLiveResourceCount(orgId: string, featureCode: string, periodStart: string, periodEnd: string, targetDb: DatabaseSync): number {
  if (featureCode === 'voice_agents') {
    return (targetDb.prepare('SELECT COUNT(*) AS c FROM voice_agents WHERE organization_id = ?').get(orgId) as { c: number }).c;
  }
  if (featureCode === 'team_members') {
    return (targetDb.prepare('SELECT COUNT(*) AS c FROM organization_members WHERE organization_id = ?').get(orgId) as { c: number }).c;
  }
  if (featureCode === 'knowledge_base_documents') {
    return (targetDb.prepare('SELECT COUNT(*) AS c FROM knowledge_sources WHERE organization_id = ?').get(orgId) as { c: number }).c;
  }

  const row = targetDb
    .prepare(
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM billing_usage_records
       WHERE organization_id = ? AND usage_type = ? AND recorded_at >= ? AND recorded_at <= ?`
    )
    .get(orgId, featureCode, periodStart, periodEnd) as { total: number } | undefined;
  return Number(row?.total || 0);
}

export function checkUsageLimit(
  orgId: string,
  featureCode: string,
  increment = 1,
  targetDb: DatabaseSync = db
): UsageDecision {
  const period = getCurrentBillingPeriod(orgId, targetDb);
  const { entitlements } = getOrganizationEntitlements(orgId, targetDb);
  const ent = entitlements[featureCode];
  const currentUsage = getLiveResourceCount(orgId, featureCode, period.periodStart, period.periodEnd, targetDb);

  if (!ent || !ent.enabled) {
    return {
      allowed: false,
      featureCode,
      currentUsage,
      limit: 0,
      remaining: 0,
      subscriptionStatus: period.status,
      reason: 'feature_disabled_on_plan',
      upgradeUrl: '/billing',
    };
  }

  if (ent.limit === null || ent.limit === undefined) {
    return {
      allowed: true,
      featureCode,
      currentUsage,
      limit: null,
      remaining: null,
      subscriptionStatus: period.status,
      upgradeUrl: '/billing',
    };
  }

  const remaining = Math.max(0, ent.limit - currentUsage);
  const allowed = currentUsage + increment <= ent.limit;
  return {
    allowed,
    featureCode,
    currentUsage,
    limit: ent.limit,
    remaining,
    subscriptionStatus: period.status,
    reason: allowed ? undefined : 'plan_limit_exceeded',
    upgradeUrl: '/billing',
  };
}

export function recordUsage(
  orgId: string,
  input: {
    usageType: string;
    quantity: number;
    unit: string;
    sourceType: string;
    sourceId?: string;
    idempotencyKey?: string;
    metadata?: Record<string, unknown>;
  },
  targetDb: DatabaseSync = db
): { recorded: boolean; id: string } {
  const period = getCurrentBillingPeriod(orgId, targetDb);
  const id = `use_${crypto.randomUUID()}`;
  const res = targetDb
    .prepare(
      `INSERT INTO billing_usage_records
       (id, organization_id, usage_type, quantity, unit, period_start, period_end, source_type, source_id, idempotency_key, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(organization_id, idempotency_key) DO NOTHING`
    )
    .run(
      id,
      orgId,
      input.usageType,
      Math.max(0, Math.round(input.quantity)),
      input.unit,
      period.periodStart,
      period.periodEnd,
      input.sourceType,
      input.sourceId || null,
      input.idempotencyKey || null,
      JSON.stringify(input.metadata || {})
    );
  return { recorded: Number(res.changes) > 0, id };
}

export function reserveUsage(orgId: string, featureCode: string, quantity: number, targetDb: DatabaseSync = db): UsageDecision {
  return checkUsageLimit(orgId, featureCode, quantity, targetDb);
}

export function commitUsage(
  orgId: string,
  input: Parameters<typeof recordUsage>[1],
  targetDb: DatabaseSync = db
) {
  return recordUsage(orgId, input, targetDb);
}

export function releaseUsage(orgId: string, idempotencyKey: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb
    .prepare('DELETE FROM billing_usage_records WHERE organization_id = ? AND idempotency_key = ?')
    .run(orgId, idempotencyKey);
  return Number(res.changes) > 0;
}

export function getRemainingUsage(orgId: string, targetDb: DatabaseSync = db) {
  const period = getCurrentBillingPeriod(orgId, targetDb);
  const { entitlements } = getOrganizationEntitlements(orgId, targetDb);
  const summary: Record<string, UsageDecision> = {};
  for (const featureCode of Object.keys(entitlements)) {
    summary[featureCode] = checkUsageLimit(orgId, featureCode, 0, targetDb);
  }
  return { period, usage: summary };
}
