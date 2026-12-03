import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.RAZORPAY_KEY_ID = 'rzp_test_mock_key_id';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_mock_key_secret_32chars';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_32chars';

import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';
const { openDatabase, initDatabase } = await import('../dist/services/db.js');
const { createOrganization } = await import('../dist/services/tenants.js');
const { RazorpayProvider } = await import('../dist/services/paymentProviders/razorpayProvider.js');
const { PaymentProviderRegistry } = await import('../dist/services/paymentProviders/paymentProviderRegistry.js');
const { createBillingRouter } = await import('../dist/routes/billing.js');
const { createBillingWebhooksRouter } = await import('../dist/routes/billingWebhooks.js');
const { createAgentsRouter } = await import('../dist/routes/agents.js');
const { createCallsRouter } = await import('../dist/routes/calls.js');
const {
  ensureOrganizationSubscription,
  transitionSubscriptionStatus,
} = await import('../dist/services/billing/subscriptionService.js');
const { recordUsage, getRemainingUsage } = await import('../dist/services/billing/entitlementsService.js');

function makeTempDb(name) {
  const dbPath = path.join(os.tmpdir(), `kallos-b8-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  return { db, dbPath };
}

function makeMockRazorpayRegistry() {
  const realRzp = new RazorpayProvider();
  const mockProvider = {
    provider: 'razorpay',
    getPublicKeyId: () => process.env.RAZORPAY_KEY_ID,
    createCustomer: async () => ({ id: `cust_rzp_${crypto.randomUUID().slice(0, 8)}` }),
    createOrder: async ({ amountMinor, currency }) => ({
      id: `order_rzp_${crypto.randomUUID().slice(0, 8)}`,
      amount: amountMinor,
      currency,
      status: 'created',
    }),
    createSubscription: async () => ({
      id: `sub_rzp_${crypto.randomUUID().slice(0, 8)}`,
      status: 'created',
    }),
    fetchPayment: async (paymentId) => ({
      id: paymentId,
      status: 'captured',
      amount: 299900,
      currency: 'INR',
      method: 'upi',
    }),
    fetchSubscription: async (subId) => ({ id: subId, status: 'active' }),
    cancelSubscription: async (subId) => ({ id: subId, status: 'cancelled' }),
    pauseSubscription: async (subId) => ({ id: subId, status: 'paused' }),
    resumeSubscription: async (subId) => ({ id: subId, status: 'active' }),
    refundPayment: async (payId, amount) => ({ id: 'rfnd_1', status: 'processed', amount: amount || 299900 }),
    verifyOrderCheckoutSignature: (orderId, paymentId, sig) => realRzp.verifyOrderCheckoutSignature(orderId, paymentId, sig),
    verifySubscriptionCheckoutSignature: (subId, paymentId, sig) => realRzp.verifySubscriptionCheckoutSignature(subId, paymentId, sig),
    verifyWebhookSignature: (raw, sig, override) => realRzp.verifyWebhookSignature(raw, sig, override),
  };
  return new PaymentProviderRegistry({ razorpay: mockProvider });
}

function startBillingServer(db, registry) {
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
  app.use('/api/v1/billing', createBillingRouter({ targetDb: db, jwtOpts: TEST_JWT_OPTS, registry }));
  app.use('/api/v1/billing-webhooks', createBillingWebhooksRouter({ targetDb: db, registry }));
  app.use('/api/v1/agents', createAgentsRouter(db, TEST_JWT_OPTS));
  app.use('/api/v1/calls', createCallsRouter(db, TEST_JWT_OPTS));
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

test('Batch 8: Plan catalog, Razorpay subscription checkout, signature verification, and entitlement upgrade', async () => {
  const { db } = makeTempDb('sub');
  const orgA = createOrganization({ name: 'Billing Org A', ownerUserId: 'uA', ownerEmail: 'a@test.in' }, db);
  const orgB = createOrganization({ name: 'Billing Org B', ownerUserId: 'uB', ownerEmail: 'b@test.in' }, db);
  const tokenA = signTestJwt({ sub: 'uA', email: 'a@test.in' });
  const tokenB = signTestJwt({ sub: 'uB', email: 'b@test.in' });

  const registry = makeMockRazorpayRegistry();
  const { server, baseUrl } = await startBillingServer(db, registry);

  try {
    // 1. Free plan limit allows 2 voice agents, 3rd returns 402 PLAN_LIMIT_EXCEEDED
    for (let i = 1; i <= 2; i++) {
      const r = await fetch(`${baseUrl}/api/v1/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
        body: JSON.stringify({ name: `Agent ${i}`, system_prompt: 'Hi', first_message: 'Hello' }),
      });
      assert.equal(r.status, 200);
    }
    const r3 = await fetch(`${baseUrl}/api/v1/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ name: 'Agent 3', system_prompt: 'Hi', first_message: 'Hello' }),
    });
    assert.equal(r3.status, 402);
    const r3Json = await r3.json();
    assert.equal(r3Json.code, 'PLAN_LIMIT_EXCEEDED');
    assert.equal(r3Json.limit, 2);

    // 2. Initiate Starter subscription checkout (server-side price 299900 paise)
    const initRes = await fetch(`${baseUrl}/api/v1/billing/checkout/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ planCode: 'starter', mode: 'subscription' }),
    });
    assert.equal(initRes.status, 201);
    const initData = await initRes.json();
    assert.equal(initData.amountMinor, 299900);
    assert.equal(initData.currency, 'INR');

    // 3. Tampered signature rejected
    const badVerify = await fetch(`${baseUrl}/api/v1/billing/checkout/verify-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({
        razorpay_subscription_id: initData.providerSubscriptionId,
        razorpay_payment_id: 'pay_mock_1',
        razorpay_signature: 'invalid_sig',
      }),
    });
    assert.equal(badVerify.status, 400);

    // 4. Valid HMAC-SHA256 subscription signature activates subscription & issues invoice
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`pay_mock_1|${initData.providerSubscriptionId}`)
      .digest('hex');

    const okVerify = await fetch(`${baseUrl}/api/v1/billing/checkout/verify-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({
        razorpay_subscription_id: initData.providerSubscriptionId,
        razorpay_payment_id: 'pay_mock_1',
        razorpay_signature: validSig,
      }),
    });
    assert.equal(okVerify.status, 200);
    const okData = await okVerify.json();
    assert.equal(okData.verified, true);
    assert.equal(okData.subscription.status, 'active');
    assert.equal(okData.invoice.total_minor, 299900);

    // 5. After upgrading to Starter (limit 5), creating Agent 3 now succeeds!
    const r3After = await fetch(`${baseUrl}/api/v1/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ name: 'Agent 3', system_prompt: 'Hi', first_message: 'Hello' }),
    });
    assert.equal(r3After.status, 200);

    // 6. Cross-tenant isolation: Org B cannot verify Org A's subscription or see Org A's invoices
    const crossVerify = await fetch(`${baseUrl}/api/v1/billing/checkout/verify-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
      body: JSON.stringify({
        razorpay_subscription_id: initData.providerSubscriptionId,
        razorpay_payment_id: 'pay_mock_1',
        razorpay_signature: validSig,
      }),
    });
    assert.equal(crossVerify.status, 404);

    const invB = await fetch(`${baseUrl}/api/v1/billing/invoices`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
    });
    assert.equal((await invB.json()).invoices.length, 0);
  } finally {
    server.close();
  }
});

test('Batch 8: Razorpay raw-body webhook verification, deduplication, state machine, and idempotent usage metering', async () => {
  const { db } = makeTempDb('webhook');
  const org = createOrganization({ name: 'Webhook Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);
  const registry = makeMockRazorpayRegistry();
  const { server, baseUrl } = await startBillingServer(db, registry);

  try {
    // Seed an active subscription with provider_subscription_id
    const freeSub = ensureOrganizationSubscription(org.id, db);
    const activeSubId = 'sub_local_wh_1';
    db.prepare(
      `INSERT INTO organization_subscriptions
       (id, organization_id, plan_id, price_id, provider, provider_subscription_id, status, billing_interval, currency, amount_minor, current_period_end)
       VALUES (?, ?, 'plan_starter', 'price_starter_inr_m', 'razorpay', 'sub_rzp_wh_99', 'active', 'month', 'INR', 299900, datetime('now', '+30 days'))`
    ).run(activeSubId, org.id);
    assert.ok(freeSub);

    // 1. payment.failed webhook -> past_due
    const failPayload = JSON.stringify({
      event: 'payment.failed',
      created_at: 1796300000,
      payload: {
        subscription: { entity: { id: 'sub_rzp_wh_99' } },
        payment: { entity: { id: 'pay_fail_1', error_code: 'BAD_REQUEST_ERROR', error_description: 'Insufficient funds' } },
      },
    });
    const failSig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(failPayload).digest('hex');

    const wh1 = await fetch(`${baseUrl}/api/v1/billing-webhooks/razorpay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': failSig, 'x-razorpay-event-id': 'ev_fail_1' },
      body: failPayload,
    });
    assert.equal(wh1.status, 200);
    assert.equal(db.prepare('SELECT status FROM organization_subscriptions WHERE id = ?').get(activeSubId).status, 'past_due');

    // Duplicate event ignored
    const wh1Dup = await fetch(`${baseUrl}/api/v1/billing-webhooks/razorpay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': failSig, 'x-razorpay-event-id': 'ev_fail_1' },
      body: failPayload,
    });
    assert.equal((await wh1Dup.json()).status, 'duplicate_ignored');

    // Invalid signature rejected (403)
    const whBad = await fetch(`${baseUrl}/api/v1/billing-webhooks/razorpay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'wrong', 'x-razorpay-event-id': 'ev_bad' },
      body: failPayload,
    });
    assert.equal(whBad.status, 403);

    // 2. Cancel subscription and verify state machine blocks delayed reactivation
    transitionSubscriptionStatus(org.id, activeSubId, 'cancelled', { actor: 'u1', source: 'test' }, db);
    assert.throws(
      () => transitionSubscriptionStatus(org.id, activeSubId, 'active', { actor: 'webhook', source: 'delayed' }, db),
      /Invalid subscription transition/
    );

    // 3. Idempotent usage metering
    const u1 = recordUsage(org.id, { usageType: 'monthly_call_minutes', quantity: 5, unit: 'minutes', sourceType: 'call', idempotencyKey: 'c1' }, db);
    const u2 = recordUsage(org.id, { usageType: 'monthly_call_minutes', quantity: 5, unit: 'minutes', sourceType: 'call', idempotencyKey: 'c1' }, db);
    assert.equal(u1.recorded, true);
    assert.equal(u2.recorded, false);
    const rem = getRemainingUsage(org.id, db);
    assert.equal(rem.usage.monthly_call_minutes.currentUsage, 5);
  } finally {
    server.close();
  }
});
