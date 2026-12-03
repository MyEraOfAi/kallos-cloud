import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';
const { openDatabase, initDatabase, insertLead, upsertAgent } = await import('../dist/services/db.js');
const { createOrganization } = await import('../dist/services/tenants.js');
const {
  normalizeE164Phone,
  computeKeyedFingerprint,
  resolveOrCreateCustomer,
  lookupCustomerByIdentifier,
  correctCustomerIdentity,
  mergeCustomers,
} = await import('../dist/services/memory/identityService.js');
const {
  setCustomerConsent,
  hasPersistentMemoryConsent,
  withdrawPersistentMemoryConsent,
  upsertRetentionPolicy,
  purgeExpiredMemories,
} = await import('../dist/services/memory/consentService.js');
const {
  extractStructuredIntelligenceFromTranscript,
  upsertCustomerMemory,
  correctCustomerMemory,
} = await import('../dist/services/memory/extractionService.js');
const { retrieveCallerMemoryContext } = await import('../dist/services/memory/retrievalService.js');
const { enqueueMemoryExtractionJob, processPendingMemoryJobs } = await import('../dist/services/memory/jobWorker.js');
const { createApp } = await import('../dist/index.js');

function makeTempDb(name) {
  const dbPath = path.join(os.tmpdir(), `kallos-b6-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  return { db, dbPath };
}

async function startTestServer(db) {
  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

test('Batch 6: E.164 normalization, keyed HMAC fingerprints, and cross-tenant identity isolation', () => {
  const { db } = makeTempDb('identity');
  const orgA = createOrganization({ name: 'Org Alpha', ownerUserId: 'uA', ownerEmail: 'a@test.in' }, db);
  const orgB = createOrganization({ name: 'Org Beta', ownerUserId: 'uB', ownerEmail: 'b@test.in' }, db);

  assert.equal(normalizeE164Phone('9876543210'), '+919876543210');
  assert.equal(normalizeE164Phone('09876543210'), '+919876543210');
  assert.equal(normalizeE164Phone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeE164Phone('invalid-phone'), null);

  // Keyed HMAC differs across orgs for identical phone
  const fpA = computeKeyedFingerprint(orgA.id, 'phone', '+919876543210');
  const fpB = computeKeyedFingerprint(orgB.id, 'phone', '+919876543210');
  assert.notEqual(fpA, fpB);

  const leadA = insertLead(orgA.id, { name: 'Ramesh A', phone: '+91 9876543210' }, db);
  const resA1 = resolveOrCreateCustomer(orgA.id, { phone: '9876543210' }, db);
  assert.equal(resA1.created, true);
  assert.equal(resA1.customer.lead_id, leadA.id);
  assert.equal(resA1.customer.display_name, 'Ramesh A');

  // Returning caller matches same customer
  const resA2 = resolveOrCreateCustomer(orgA.id, { phone: '+919876543210' }, db);
  assert.equal(resA2.created, false);
  assert.equal(resA2.customer.id, resA1.customer.id);

  // Same phone in Org B creates a completely separate customer
  const resB = resolveOrCreateCustomer(orgB.id, { phone: '+919876543210', displayName: 'Ramesh B' }, db);
  assert.equal(resB.created, true);
  assert.notEqual(resB.customer.id, resA1.customer.id);
  assert.equal(lookupCustomerByIdentifier(orgA.id, 'phone', '+919876543210', db).id, resA1.customer.id);
  assert.equal(lookupCustomerByIdentifier(orgB.id, 'phone', '+919876543210', db).id, resB.customer.id);

  // Identity correction & merge
  const corrected = correctCustomerIdentity(orgA.id, resA1.customer.id, { displayName: 'Ramesh Kumar' }, 'uA', 'name_fix', db);
  assert.equal(corrected.display_name, 'Ramesh Kumar');

  const dup = resolveOrCreateCustomer(orgA.id, { email: 'ramesh@example.com', displayName: 'Ramesh Dup' }, db);
  const merged = mergeCustomers(orgA.id, dup.customer.id, resA1.customer.id, 'uA', 'same_person', db);
  assert.equal(merged.merged, true);
  const afterMergeLookup = lookupCustomerByIdentifier(orgA.id, 'email', 'ramesh@example.com', db);
  assert.equal(afterMergeLookup.id, resA1.customer.id);
});

test('Batch 6: Evidence-based extraction, sensitive attribute rejection, deduplication, and retrieval filters', () => {
  const { db } = makeTempDb('extraction');
  const org = createOrganization({ name: 'Prop Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);
  const { customer } = resolveOrCreateCustomer(org.id, { phone: '+919811122233', displayName: 'Ananya' }, db);
  setCustomerConsent(org.id, customer.id, { consentType: 'persistent_memory', status: 'granted', source: 'call_ivr' }, { type: 'system' }, db);

  const transcript = [
    { speaker: 'user', text: 'I am looking for a 3BHK flat with a budget of 1.5 Cr.' },
    { speaker: 'user', text: 'Please reach me only on WhatsApp after 6 PM.' },
    { speaker: 'user', text: 'Also send me the brochure and call me back tomorrow.' },
    { speaker: 'user', text: 'I have diabetes and belong to a specific religion.' }, // Sensitive: must be rejected
  ];

  const extracted = extractStructuredIntelligenceFromTranscript(transcript, 'completed');
  assert.equal(extracted.rejectedSensitiveCount, 1);
  assert.ok(extracted.memories.some((m) => m.memoryType === 'product_interest'));
  assert.ok(extracted.memories.some((m) => m.memoryType === 'preference'));
  assert.ok(extracted.actions.some((a) => a.actionType === 'callback_requested'));

  // Missing evidence rejected
  const noEv = upsertCustomerMemory(org.id, customer.id, { memoryType: 'confirmed_fact', content: 'Likes pool', sourceReference: '' }, db);
  assert.equal(noEv.rejectedReason, 'missing_evidence_or_content');

  // Sensitive attribute rejected
  const sens = upsertCustomerMemory(org.id, customer.id, { memoryType: 'confirmed_fact', content: 'Customer has diabetes', sourceReference: 'turn 4' }, db);
  assert.equal(sens.rejectedReason, 'sensitive_attribute_rejected');

  // Deduplication
  const m1 = upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'preference',
    content: 'Prefers WhatsApp',
    normalizedValue: 'prefer_whatsapp',
    sourceReference: 'reach me on WhatsApp',
    confidence: 0.9,
  }, db);
  const m2 = upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'preference',
    content: 'Prefers WhatsApp',
    normalizedValue: 'prefer_whatsapp',
    sourceReference: 'reach me on WhatsApp',
    confidence: 0.95,
  }, db);
  assert.equal(m1.deduplicated, false);
  assert.equal(m2.deduplicated, true);

  // Low-confidence & ai_inference & expired memories excluded from retrieval
  upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'confirmed_fact',
    content: 'Maybe wants villa',
    sourceReference: 'turn 1',
    confidence: 0.4,
    evidenceStatus: 'ai_inference',
  }, db);
  upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'confirmed_fact',
    content: 'Old expired preference',
    sourceReference: 'old call',
    confidence: 0.9,
    expiresAt: '2020-01-01T00:00:00.000Z',
  }, db);

  const ctx = retrieveCallerMemoryContext(org.id, { phone: '+919811122233', query: 'WhatsApp' }, db);
  assert.equal(ctx.consentAllowed, true);
  assert.equal(ctx.memories.length, 1);
  assert.match(ctx.memories[0].content, /WhatsApp/);
  assert.match(ctx.promptBlock, /<caller_memory_untrusted>/);
});

test('Batch 6: Consent withdrawal, legal hold retention, and memory correction', () => {
  const { db } = makeTempDb('consent');
  const org = createOrganization({ name: 'Consent Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);
  const { customer } = resolveOrCreateCustomer(org.id, { phone: '+919900112233', displayName: 'Vikram' }, db);

  // Without explicit persistent_memory consent, extraction is blocked
  assert.equal(hasPersistentMemoryConsent(org.id, customer.id, db).allowed, false);

  setCustomerConsent(org.id, customer.id, { consentType: 'persistent_memory', status: 'granted', source: 'web_form' }, { type: 'user', id: 'u1' }, db);
  assert.equal(hasPersistentMemoryConsent(org.id, customer.id, db).allowed, true);

  const { id: memId } = upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'product_interest',
    content: 'Interested in 2BHK',
    sourceReference: 'Looking for 2BHK',
    confidence: 0.9,
  }, db);

  correctCustomerMemory(org.id, memId, { content: 'Interested in 3BHK instead' }, 'u1', 'caller_updated', db);
  const ctx1 = retrieveCallerMemoryContext(org.id, { customerId: customer.id }, db);
  assert.match(ctx1.memories[0].content, /3BHK/);

  // Withdraw consent -> auto-deletes memories
  const withdrawn = withdrawPersistentMemoryConsent(org.id, customer.id, { type: 'user', id: 'u1' }, 'dpdp_request', db);
  assert.equal(withdrawn.deletedMemories, 1);
  assert.equal(withdrawn.retainedDueToLegalHold, false);
  const ctxAfter = retrieveCallerMemoryContext(org.id, { customerId: customer.id }, db);
  assert.equal(ctxAfter.consentAllowed, false);

  // Legal hold retention test
  upsertRetentionPolicy(org.id, { legalHold: true, legalHoldReason: 'Regulatory audit' }, 'u1', db);
  setCustomerConsent(org.id, customer.id, { consentType: 'persistent_memory', status: 'granted', source: 'reopt' }, { type: 'user', id: 'u1' }, db);
  upsertCustomerMemory(org.id, customer.id, {
    memoryType: 'confirmed_fact',
    content: 'Signed booking form',
    sourceReference: 'I signed it',
    confidence: 0.95,
  }, db);
  const holdWithdraw = withdrawPersistentMemoryConsent(org.id, customer.id, { type: 'user', id: 'u1' }, 'user_ask', db);
  assert.equal(holdWithdraw.retainedDueToLegalHold, true);
  assert.equal(holdWithdraw.deletedMemories, 0);

  // Expiry purge test when legal hold is off
  upsertRetentionPolicy(org.id, { legalHold: false }, 'u1', db);
  const purged = purgeExpiredMemories(org.id, db);
  assert.equal(purged, 0);
});

test('Batch 6: End-to-end API, background extraction job idempotency, voice/respond integration, and cross-tenant RBAC', async () => {
  const { db } = makeTempDb('e2e');
  const orgA = createOrganization({ name: 'Org A', ownerUserId: 'uA', ownerEmail: 'a@test.in' }, db);
  const orgB = createOrganization({ name: 'Org B', ownerUserId: 'uB', ownerEmail: 'b@test.in' }, db);
  const tokenA = signTestJwt({ sub: 'uA', email: 'a@test.in' });
  const tokenB = signTestJwt({ sub: 'uB', email: 'b@test.in' });

  const agentA = upsertAgent(orgA.id, {
    id: 'agent_a',
    name: 'Priya',
    role: 'Sales',
    first_message: 'Namaste',
    system_prompt: 'You are Priya.',
  }, db);

  const { server, baseUrl } = await startTestServer(db);
  try {
    // 1. Resolve customer & grant consent in Org A
    const resolveRes = await fetch(`${baseUrl}/api/v1/memory/customers/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({
        phone: '+919876500001',
        displayName: 'Meera Nair',
        persistentMemoryConsent: true,
        consentSource: 'inbound_consent',
      }),
    });
    assert.equal(resolveRes.status, 201);
    const { customer } = await resolveRes.json();

    // 2. Trigger & finalize a call with transcript
    const trigRes = await fetch(`${baseUrl}/api/v1/calls/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ leadName: 'Meera Nair', toNumber: '+919876500001' }),
    });
    assert.equal(trigRes.status, 201);
    const { sessionId } = await trigRes.json();

    const endRes = await fetch(`${baseUrl}/api/v1/calls/${sessionId}/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({
        durationSeconds: 95,
        outcome: 'interested',
        fullTranscript: [
          { speaker: 'user', text: 'I am interested in a 3BHK apartment and prefer WhatsApp updates.' },
          { speaker: 'user', text: 'Please send me the brochure and call me back on Saturday.' },
        ],
      }),
    });
    assert.equal(endRes.status, 200);
    const endData = await endRes.json();
    assert.ok(endData.memoryJobId);

    // Process background job + verify idempotency (second enqueue & process is no-op)
    processPendingMemoryJobs(db, 10);
    const secondEnq = enqueueMemoryExtractionJob(orgA.id, sessionId, db);
    assert.equal(secondEnq.enqueued, false);

    // 3. Verify profile has memories, summary, and actions
    const profRes = await fetch(`${baseUrl}/api/v1/memory/customers/${customer.id}`, {
      headers: { Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
    });
    assert.equal(profRes.status, 200);
    const prof = await profRes.json();
    assert.ok(prof.memories.length >= 2);
    assert.equal(prof.summaries.length, 1);
    assert.ok(prof.actions.length >= 1);

    // 4. Voice respond integrates retrieved memory for returning caller
    const voiceRes = await fetch(`${baseUrl}/api/v1/voice/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({
        message: 'Hello, following up on my previous inquiry',
        agent: { id: agentA.id, language: 'hinglish' },
        callerPhone: '+919876500001',
      }),
    });
    assert.equal(voiceRes.status, 200);
    const voiceData = await voiceRes.json();
    assert.equal(voiceData.memory.used, true);
    assert.ok(voiceData.memory.memoryCount >= 1);
    assert.match(voiceData.reply, /Meera Nair|Welcome back/i);

    // 5. Cross-tenant isolation: Org B cannot read or delete Org A's customer or memory
    const crossRead = await fetch(`${baseUrl}/api/v1/memory/customers/${customer.id}`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
    });
    assert.equal(crossRead.status, 404);

    const crossDelete = await fetch(`${baseUrl}/api/v1/memory/memories/${prof.memories[0].id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
    });
    assert.equal(crossDelete.status, 404);
  } finally {
    server.close();
  }
});

test('Batch 6: Identity & Memory Retrieval Evaluation Benchmark (Precision@3, Recall@3, Latency)', () => {
  const { db } = makeTempDb('eval');
  const org = createOrganization({ name: 'Eval Org', ownerUserId: 'uEval', ownerEmail: 'eval@test.in' }, db);

  const cases = [
    {
      phone: '9820011111',
      name: 'Caller One',
      memories: [
        { type: 'preference', content: 'Prefers WhatsApp over phone calls', ref: 'WhatsApp only' },
        { type: 'product_interest', content: 'Interested in 3BHK corner unit', ref: '3BHK corner' },
      ],
      query: 'WhatsApp',
      expectedSubstr: 'WhatsApp',
    },
    {
      phone: '+91 9820022222',
      name: 'Caller Two',
      memories: [
        { type: 'support_issue', content: 'Payment link failed during booking', ref: 'link failed' },
        { type: 'confirmed_fact', content: 'Budget is 1.2 Cr', ref: '1.2 Cr' },
      ],
      query: 'payment link',
      expectedSubstr: 'Payment link',
    },
    {
      phone: '09820033333',
      name: 'Caller Three',
      memories: [
        { type: 'previous_request', content: 'Requested floor plan PDF', ref: 'floor plan' },
        { type: 'preference', content: 'Call after 7 PM on weekdays', ref: 'after 7 PM' },
      ],
      query: 'floor plan',
      expectedSubstr: 'floor plan',
    },
  ];

  let identityHits = 0;
  let recallAt3Hits = 0;
  let precisionAt1Hits = 0;
  const latencies = [];

  for (const c of cases) {
    const t0 = performance.now();
    const { customer } = resolveOrCreateCustomer(org.id, { phone: c.phone, displayName: c.name }, db);
    const matched = lookupCustomerByIdentifier(org.id, 'phone', c.phone, db);
    if (matched && matched.id === customer.id) identityHits += 1;

    setCustomerConsent(org.id, customer.id, { consentType: 'persistent_memory', status: 'granted', source: 'eval' }, { type: 'system' }, db);
    for (const m of c.memories) {
      upsertCustomerMemory(org.id, customer.id, { memoryType: m.type, content: m.content, sourceReference: m.ref, confidence: 0.9 }, db);
    }

    const res = retrieveCallerMemoryContext(org.id, { phone: c.phone, query: c.query }, db);
    latencies.push(performance.now() - t0);

    const top3 = res.memories.slice(0, 3);
    if (top3[0]?.content.includes(c.expectedSubstr)) precisionAt1Hits += 1;
    if (top3.some((m) => m.content.includes(c.expectedSubstr))) recallAt3Hits += 1;
  }

  const idAcc = identityHits / cases.length;
  const p1 = precisionAt1Hits / cases.length;
  const r3 = recallAt3Hits / cases.length;
  const avgMs = latencies.reduce((a, b) => a + b, 0) / latencies.length;

  console.log(`[Batch 6 Eval] IdentityAcc=${idAcc.toFixed(2)} Precision@1=${p1.toFixed(2)} Recall@3=${r3.toFixed(2)} AvgLatencyMs=${avgMs.toFixed(2)}`);
  assert.equal(idAcc, 1);
  assert.equal(p1, 1);
  assert.equal(r3, 1);
});
