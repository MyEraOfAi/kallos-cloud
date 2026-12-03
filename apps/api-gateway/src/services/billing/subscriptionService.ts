import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { PaymentProviderRegistry, defaultPaymentRegistry } from '../paymentProviders/paymentProviderRegistry.js';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'halted'
  | 'paused'
  | 'cancelled'
  | 'expired'
  | 'incomplete'
  | 'pending';

const VALID_SUB_TRANSITIONS: Record<SubscriptionStatus, Set<SubscriptionStatus>> = {
  trialing: new Set(['active', 'pending', 'incomplete', 'cancelled', 'expired']),
  pending: new Set(['active', 'incomplete', 'cancelled', 'expired', 'past_due']),
  incomplete: new Set(['active', 'cancelled', 'expired']),
  active: new Set(['past_due', 'paused', 'cancelled', 'expired']),
  past_due: new Set(['active', 'halted', 'cancelled']),
  halted: new Set(['active', 'cancelled', 'expired']),
  paused: new Set(['active', 'cancelled']),
  cancelled: new Set(['pending']),
  expired: new Set(['pending']),
};

export interface PlanEntitlementMap {
  voice_agents: number;
  monthly_call_minutes: number;
  monthly_tts_characters: number;
  knowledge_base_documents: number;
  monthly_campaign_calls: number;
  monthly_appointments: number;
  team_members: number;
  caller_memory: boolean;
  advanced_analytics: boolean;
}

const DEFAULT_PLANS: {
  id: string;
  code: string;
  name: string;
  description: string;
  displayOrder: number;
  amountMinor: number;
  entitlements: PlanEntitlementMap;
}[] = [
  {
    id: 'plan_free',
    code: 'free',
    name: 'Free Sandbox',
    description: 'Evaluation tier for single-agent testing',
    displayOrder: 1,
    amountMinor: 0,
    entitlements: {
      voice_agents: 2,
      monthly_call_minutes: 60,
      monthly_tts_characters: 25000,
      knowledge_base_documents: 5,
      monthly_campaign_calls: 25,
      monthly_appointments: 15,
      team_members: 2,
      caller_memory: true,
      advanced_analytics: false,
    },
  },
  {
    id: 'plan_starter',
    code: 'starter',
    name: 'Starter',
    description: 'Small sales teams launching AI telecalling',
    displayOrder: 2,
    amountMinor: 299900, // ₹2,999.00 INR in minor units (paise)
    entitlements: {
      voice_agents: 5,
      monthly_call_minutes: 600,
      monthly_tts_characters: 250000,
      knowledge_base_documents: 25,
      monthly_campaign_calls: 500,
      monthly_appointments: 150,
      team_members: 5,
      caller_memory: true,
      advanced_analytics: true,
    },
  },
  {
    id: 'plan_growth',
    code: 'growth',
    name: 'Growth',
    description: 'High-volume teams with RAG & calendar scheduling',
    displayOrder: 3,
    amountMinor: 999900, // ₹9,999.00 INR
    entitlements: {
      voice_agents: 20,
      monthly_call_minutes: 2500,
      monthly_tts_characters: 1000000,
      knowledge_base_documents: 150,
      monthly_campaign_calls: 3000,
      monthly_appointments: 1000,
      team_members: 20,
      caller_memory: true,
      advanced_analytics: true,
    },
  },
  {
    id: 'plan_enterprise',
    code: 'enterprise',
    name: 'Enterprise',
    description: 'Dedicated capacity & custom SLA',
    displayOrder: 4,
    amountMinor: 2999900, // ₹29,999.00 INR
    entitlements: {
      voice_agents: 100,
      monthly_call_minutes: 15000,
      monthly_tts_characters: 5000000,
      knowledge_base_documents: 1000,
      monthly_campaign_calls: 25000,
      monthly_appointments: 10000,
      team_members: 100,
      caller_memory: true,
      advanced_analytics: true,
    },
  },
];

export function seedDefaultPlanCatalog(targetDb: DatabaseSync = db) {
  const count = (targetDb.prepare('SELECT COUNT(*) AS c FROM billing_plans').get() as { c: number }).c;
  if (count > 0) return;

  for (const p of DEFAULT_PLANS) {
    targetDb
      .prepare(
        `INSERT INTO billing_plans (id, code, name, description, active, display_order, default_entitlements_json)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      )
      .run(p.id, p.code, p.name, p.description, p.displayOrder, JSON.stringify(p.entitlements));

    targetDb
      .prepare(
        `INSERT INTO billing_prices (id, plan_id, amount_minor, currency, billing_interval, interval_count, provider, provider_plan_id, active)
         VALUES (?, ?, ?, 'INR', 'month', 1, 'razorpay', ?, 1)`
      )
      .run(`price_${p.code}_inr_m`, p.id, p.amountMinor, `rzp_plan_${p.code}_inr`);
  }
}

export function listPlansWithPrices(targetDb: DatabaseSync = db) {
  seedDefaultPlanCatalog(targetDb);
  const plans = targetDb
    .prepare('SELECT * FROM billing_plans WHERE active = 1 ORDER BY display_order ASC')
    .all() as Record<string, any>[];
  const prices = targetDb
    .prepare("SELECT * FROM billing_prices WHERE active = 1 AND (effective_until IS NULL OR effective_until > datetime('now'))")
    .all() as Record<string, any>[];

  return plans.map((p) => ({
    ...p,
    entitlements: JSON.parse(p.default_entitlements_json || '{}'),
    prices: prices.filter((pr) => pr.plan_id === p.id),
  }));
}

export function logBillingAudit(
  orgId: string,
  input: { actor?: string | null; action: string; previousValue?: any; newValue?: any; source?: string },
  targetDb: DatabaseSync = db
) {
  const id = `baud_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO billing_audit_logs (id, organization_id, actor, action, previous_value_json, new_value_json, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      orgId,
      input.actor || 'system',
      input.action,
      input.previousValue ? JSON.stringify(input.previousValue) : null,
      input.newValue ? JSON.stringify(input.newValue) : null,
      input.source || 'system'
    );
  return id;
}

export function syncOrganizationEntitlementsFromPlan(orgId: string, planId: string, source = 'subscription', targetDb: DatabaseSync = db) {
  const plan = targetDb.prepare('SELECT default_entitlements_json FROM billing_plans WHERE id = ?').get(planId) as
    | { default_entitlements_json: string }
    | undefined;
  if (!plan) return;
  const map = JSON.parse(plan.default_entitlements_json || '{}');

  for (const [featureCode, val] of Object.entries(map)) {
    const enabled = typeof val === 'boolean' ? (val ? 1 : 0) : 1;
    const numericLimit = typeof val === 'number' ? val : null;
    targetDb
      .prepare(
        `INSERT INTO billing_entitlements (id, organization_id, feature_code, enabled, numeric_limit, source, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(organization_id, feature_code) DO UPDATE SET
           enabled = excluded.enabled,
           numeric_limit = excluded.numeric_limit,
           source = excluded.source,
           updated_at = datetime('now')`
      )
      .run(`bent_${crypto.randomUUID()}`, orgId, featureCode, enabled, numericLimit, source);
  }
}

export function ensureOrganizationSubscription(orgId: string, targetDb: DatabaseSync = db) {
  seedDefaultPlanCatalog(targetDb);
  const existing = targetDb
    .prepare('SELECT * FROM organization_subscriptions WHERE organization_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(orgId) as Record<string, any> | undefined;
  if (existing) return existing;

  const now = new Date();
  const periodEnd = new Date(now.getTime() + 14 * 86_400_000).toISOString();
  const subId = `sub_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO organization_subscriptions
       (id, organization_id, plan_id, price_id, provider, status, billing_interval, currency, amount_minor,
        current_period_start, current_period_end, trial_start, trial_end)
       VALUES (?, ?, 'plan_free', 'price_free_inr_m', 'razorpay', 'trialing', 'month', 'INR', 0, ?, ?, ?, ?)`
    )
    .run(subId, orgId, now.toISOString(), periodEnd, now.toISOString(), periodEnd);

  syncOrganizationEntitlementsFromPlan(orgId, 'plan_free', 'trial_init', targetDb);
  return targetDb.prepare('SELECT * FROM organization_subscriptions WHERE id = ?').get(subId) as Record<string, any>;
}

export function transitionSubscriptionStatus(
  orgId: string,
  subscriptionId: string,
  newStatus: SubscriptionStatus,
  options: { actor?: string; source?: string; graceDays?: number; periodEndIso?: string } = {},
  targetDb: DatabaseSync = db
) {
  const sub = targetDb
    .prepare('SELECT * FROM organization_subscriptions WHERE id = ? AND organization_id = ?')
    .get(subscriptionId, orgId) as Record<string, any> | undefined;
  if (!sub) return null;

  if (sub.status === newStatus) return sub;
  const allowed = VALID_SUB_TRANSITIONS[sub.status as SubscriptionStatus];
  if (!allowed || !allowed.has(newStatus)) {
    throw new Error(`Invalid subscription transition from '${sub.status}' to '${newStatus}'`);
  }

  const graceEnd =
    newStatus === 'past_due'
      ? new Date(Date.now() + (options.graceDays ?? 7) * 86_400_000).toISOString()
      : newStatus === 'active'
        ? null
        : sub.grace_period_end;

  const cancelledAt = newStatus === 'cancelled' ? new Date().toISOString() : sub.cancelled_at;
  const periodEnd = options.periodEndIso || sub.current_period_end;

  targetDb
    .prepare(
      `UPDATE organization_subscriptions
       SET status = ?, grace_period_end = ?, cancelled_at = ?, current_period_end = ?, updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(newStatus, graceEnd, cancelledAt, periodEnd, subscriptionId, orgId);

  if (newStatus === 'active') {
    syncOrganizationEntitlementsFromPlan(orgId, sub.plan_id, 'subscription_active', targetDb);
  } else if (newStatus === 'halted' || newStatus === 'cancelled' || newStatus === 'expired') {
    // Restrict back to free-tier limits while preserving all organization data
    syncOrganizationEntitlementsFromPlan(orgId, 'plan_free', `restricted_${newStatus}`, targetDb);
  }

  logBillingAudit(
    orgId,
    {
      actor: options.actor || 'system',
      action: `subscription_${newStatus}`,
      previousValue: { status: sub.status },
      newValue: { status: newStatus },
      source: options.source || 'system',
    },
    targetDb
  );

  return targetDb.prepare('SELECT * FROM organization_subscriptions WHERE id = ?').get(subscriptionId);
}

export async function initiatePlanCheckout(
  orgId: string,
  input: { planCode: string; mode: 'subscription' | 'order'; actorId?: string; customerName?: string; customerEmail?: string },
  registry: PaymentProviderRegistry = defaultPaymentRegistry,
  targetDb: DatabaseSync = db
) {
  seedDefaultPlanCatalog(targetDb);
  const plan = targetDb.prepare('SELECT * FROM billing_plans WHERE code = ? AND active = 1').get(input.planCode) as Record<string, any> | undefined;
  if (!plan) throw new Error('Selected plan not found');

  const price = targetDb
    .prepare("SELECT * FROM billing_prices WHERE plan_id = ? AND active = 1 AND (effective_until IS NULL OR effective_until > datetime('now')) ORDER BY created_at DESC LIMIT 1")
    .get(plan.id) as Record<string, any> | undefined;
  if (!price) throw new Error('No active price configured for plan');
  if (price.amount_minor <= 0) throw new Error('Free plan does not require payment checkout');

  const provider = registry.get('razorpay');
  const publicKeyId = provider.getPublicKeyId();

  // Create or reuse billing_customer for org
  let bCust = targetDb.prepare('SELECT * FROM billing_customers WHERE organization_id = ?').get(orgId) as Record<string, any> | undefined;
  if (!bCust) {
    const rzpCust = await provider.createCustomer({
      name: input.customerName || `Org ${orgId}`,
      email: input.customerEmail,
      notes: { organizationId: orgId },
    });
    const bcId = `bcust_${crypto.randomUUID()}`;
    targetDb
      .prepare(
        `INSERT INTO billing_customers (id, organization_id, provider, provider_customer_id, billing_name, billing_email)
         VALUES (?, ?, 'razorpay', ?, ?, ?)`
      )
      .run(bcId, orgId, rzpCust.id, input.customerName || null, input.customerEmail || null);
    bCust = targetDb.prepare('SELECT * FROM billing_customers WHERE id = ?').get(bcId) as Record<string, any>;
  }

  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 86_400_000).toISOString();

  if (input.mode === 'subscription') {
    const rzpSub = await provider.createSubscription({
      planId: price.provider_plan_id || `rzp_plan_${plan.code}`,
      customerId: bCust.provider_customer_id,
      notes: { organizationId: orgId, planCode: plan.code },
    });

    const subId = `sub_${crypto.randomUUID()}`;
    targetDb
      .prepare(
        `INSERT INTO organization_subscriptions
         (id, organization_id, plan_id, price_id, provider, provider_customer_id, provider_subscription_id, status,
          billing_interval, currency, amount_minor, current_period_start, current_period_end)
         VALUES (?, ?, ?, ?, 'razorpay', ?, ?, 'pending', ?, ?, ?, ?, ?)`
      )
      .run(subId, orgId, plan.id, price.id, bCust.provider_customer_id, rzpSub.id, price.billing_interval, price.currency, price.amount_minor, now.toISOString(), periodEnd);

    return {
      mode: 'subscription',
      subscriptionId: subId,
      providerSubscriptionId: rzpSub.id,
      razorpayKeyId: publicKeyId,
      amountMinor: price.amount_minor,
      currency: price.currency,
      planCode: plan.code,
    };
  }

  // One-time order workflow
  const rzpOrder = await provider.createOrder({
    amountMinor: price.amount_minor,
    currency: price.currency,
    receipt: `rcpt_${orgId.slice(0, 8)}_${Date.now()}`,
    notes: { organizationId: orgId, planCode: plan.code },
  });

  const payId = `bpay_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO billing_payments (id, organization_id, provider, provider_order_id, amount_minor, currency, status)
       VALUES (?, ?, 'razorpay', ?, ?, ?, 'pending')`
    )
    .run(payId, orgId, rzpOrder.id, price.amount_minor, price.currency);

  return {
    mode: 'order',
    paymentRecordId: payId,
    providerOrderId: rzpOrder.id,
    razorpayKeyId: publicKeyId,
    amountMinor: price.amount_minor,
    currency: price.currency,
    planCode: plan.code,
  };
}

export function issueInvoiceForPayment(
  orgId: string,
  input: { subscriptionId?: string | null; paymentId: string; amountMinor: number; currency: string; periodStart: string; periodEnd: string },
  targetDb: DatabaseSync = db
) {
  const existing = targetDb.prepare('SELECT * FROM billing_invoices WHERE payment_id = ?').get(input.paymentId);
  if (existing) return existing;

  const id = `inv_${crypto.randomUUID()}`;
  const invNum = `KALLOS-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  // Store exact historical subtotal & total in minor units
  targetDb
    .prepare(
      `INSERT INTO billing_invoices
       (id, organization_id, subscription_id, payment_id, invoice_number, currency, subtotal_minor, tax_minor, total_minor,
        invoice_status, billing_period_start, billing_period_end, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'paid', ?, ?, datetime('now'))`
    )
    .run(id, orgId, input.subscriptionId || null, input.paymentId, invNum, input.currency, input.amountMinor, input.amountMinor, input.periodStart, input.periodEnd);

  return targetDb.prepare('SELECT * FROM billing_invoices WHERE id = ?').get(id);
}
