import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';
const {
  openDatabase,
  initDatabase,
  upsertAgent,
  insertLead,
} = await import('../dist/services/db.js');
const { storeCalendarConnection, getDecryptedConnectionTokens } = await import('../dist/services/scheduling/oauthState.js');
const { createOrganization } = await import('../dist/services/tenants.js');
const { createEncryptedBackup, restoreEncryptedBackup, syncBackupToOffHost } = await import('../dist/services/backupService.js');
const { createKnowledgeBase, ingestTextSource, attachKnowledgeBaseToAgent } = await import('../dist/services/rag/knowledgeService.js');
const { resolveOrCreateCustomer } = await import('../dist/services/memory/identityService.js');
const { setCustomerConsent } = await import('../dist/services/memory/consentService.js');
const { processPendingMemoryJobs } = await import('../dist/services/memory/jobWorker.js');
const { bookAppointment, cancelAppointment } = await import('../dist/services/scheduling/bookingService.js');
const { upsertSchedulingPolicy } = await import('../dist/services/scheduling/availabilityService.js');
const { ensureOrganizationSubscription } = await import('../dist/services/billing/subscriptionService.js');
const { createApp } = await import('../dist/index.js');

function makeTempDb(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `kallos-b9-${name}-`));
  const dbPath = path.join(dir, 'kallos.db');
  const db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  return { dir, db, dbPath };
}

test('Batch 9: Security headers, correlation IDs, /health/live, /health/ready, and /metrics', async () => {
  const { db } = makeTempDb('obs');
  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const live = await fetch(`${baseUrl}/health/live`);
    assert.equal(live.status, 200);
    assert.equal(live.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(live.headers.get('x-frame-options'), 'DENY');
    assert.ok(live.headers.get('x-request-id'));
    assert.equal((await live.json()).status, 'alive');

    const ready = await fetch(`${baseUrl}/health/ready`);
    assert.equal(ready.status, 200);
    const readyJson = await ready.json();
    assert.equal(readyJson.status, 'ready');
    assert.equal(readyJson.checks.database, 'ok');
    assert.equal(readyJson.checks.encryptionKey, 'configured');

    // Missing encryption key flips /health/ready to 503 without exposing secrets
    const prevKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    process.env.CREDENTIALS_ENCRYPTION_KEY = '';
    const notReady = await fetch(`${baseUrl}/health/ready`);
    assert.equal(notReady.status, 503);
    process.env.CREDENTIALS_ENCRYPTION_KEY = prevKey;

    // Unauthenticated /metrics must be rejected (401)
    const unauthMetrics = await fetch(`${baseUrl}/metrics`);
    assert.equal(unauthMetrics.status, 401);

    // Authenticated /metrics via METRICS_TOKEN succeeds (200)
    process.env.METRICS_TOKEN = 'staging-metrics-secret-token';
    const metrics = await fetch(`${baseUrl}/metrics`, {
      headers: { Authorization: 'Bearer staging-metrics-secret-token' },
    });
    assert.equal(metrics.status, 200);
    const mJson = await metrics.json();
    assert.ok(mJson.totalRequests >= 3);
    assert.ok(mJson.memoryRssMb > 0);
    delete process.env.METRICS_TOKEN;
  } finally {
    server.close();
  }
});

test('Batch 9: Encrypted SQLite backup, off-host sync failure handling & full disaster recovery restore drill', async () => {
  const { dir, db, dbPath } = makeTempDb('dr');
  const backupDir = path.join(dir, 'backups');

  // Seed representative multi-module data
  const org = createOrganization({ name: 'DR Org', ownerUserId: 'uDR', ownerEmail: 'dr@kallos.in' }, db);
  upsertAgent(org.id, { name: 'Priya DR', role: 'Closer', first_message: 'Hi', system_prompt: 'Prompt' }, db);
  insertLead(org.id, { name: 'DR Lead', phone: '+919876543210' }, db);
  const conn = storeCalendarConnection(org.id, 'google', { accessToken: 'dr-secret-access-token', scopes: ['calendar.readonly'] }, {}, db);
  ensureOrganizationSubscription(org.id, db);

  const { archivePath, manifestPath, manifest } = createEncryptedBackup(db, backupDir, { keepCount: 5 });
  assert.equal(manifest.schemaVersion, 10);

  // Off-host sync failure handling (storage unavailable)
  const failedSync = await syncBackupToOffHost(archivePath, manifestPath, manifest, {
    targetName: 's3-unavailable',
    upload: async () => { throw new Error('S3 endpoint unreachable'); },
  });
  assert.equal(failedSync.synced, false);
  assert.match(failedSync.error, /unreachable/i);

  // Encrypted archive must not expose SQLite plaintext header
  const encHead = fs.readFileSync(archivePath).subarray(0, 32).toString('utf8');
  assert.equal(encHead.includes('SQLite format 3'), false);

  // Simulate total database loss
  db.close();
  fs.unlinkSync(dbPath);
  assert.equal(fs.existsSync(dbPath), false);

  // Restore into fresh path
  const restoredPath = path.join(dir, 'restored.db');
  const drill = restoreEncryptedBackup(archivePath, manifestPath, restoredPath);
  assert.equal(drill.restored, true);
  assert.equal(drill.integrityOk, true);
  assert.equal(drill.fkViolations, 0);
  assert.equal(drill.schemaVersion, 10);

  const restoredDb = openDatabase(restoredPath);
  try {
    const recovered = getDecryptedConnectionTokens(org.id, conn.id, restoredDb);
    assert.equal(recovered.accessToken, 'dr-secret-access-token');
  } finally {
    restoredDb.close();
  }
});

test('Batch 9: End-to-End Integrated Product Workflows & Performance Load Benchmark', async () => {
  const { db } = makeTempDb('e2e');
  const org = createOrganization({ name: 'E2E Org', ownerUserId: 'u1', ownerEmail: 'u1@kallos.in' }, db);
  const token = signTestJwt({ sub: 'u1', email: 'u1@kallos.in' });
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-organization-id': org.id };

  // Setup KB, Customer Memory, Scheduling & Subscription
  const agent = upsertAgent(org.id, { name: 'Priya E2E', role: 'Sales', first_message: 'Namaste', system_prompt: 'Be helpful.' }, db);
  const kb = createKnowledgeBase(org.id, { name: 'Project KB', groundingMode: 'strict' }, db);
  await ingestTextSource(org.id, kb.id, { name: 'Pricing', content: '3BHK units start at 1.35 Cr with clubhouse access.' }, db);
  attachKnowledgeBaseToAgent(org.id, agent.id, kb.id, {}, db);

  const { customer } = resolveOrCreateCustomer(org.id, { phone: '+919876512345', displayName: 'Kiran Rao' }, db);
  setCustomerConsent(org.id, customer.id, { consentType: 'persistent_memory', status: 'granted', source: 'e2e' }, { type: 'system' }, db);
  upsertSchedulingPolicy(org.id, { timezone: 'UTC', minNoticeMinutes: 0, maxHorizonDays: 60 }, db);
  ensureOrganizationSubscription(org.id, db);

  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Voice respond (RAG + Memory)
    const vRes = await fetch(`${baseUrl}/api/v1/voice/respond`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 'What is the 3BHK price?', agent: { id: agent.id }, callerPhone: '+919876512345' }),
    });
    assert.equal(vRes.status, 200);
    const vData = await vRes.json();
    assert.equal(vData.rag.grounded, true);

    // Trigger & end call -> background memory extraction
    const cTrig = await fetch(`${baseUrl}/api/v1/calls/trigger`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ leadName: 'Kiran Rao', toNumber: '+919876512345' }),
    });
    assert.equal(cTrig.status, 201);
    const { sessionId } = await cTrig.json();

    const cEnd = await fetch(`${baseUrl}/api/v1/calls/${sessionId}/end`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        durationSeconds: 120,
        outcome: 'completed',
        fullTranscript: [{ speaker: 'user', text: 'I prefer WhatsApp updates for 3BHK.' }],
      }),
    });
    assert.equal(cEnd.status, 200);
    processPendingMemoryJobs(db, 10);

    // Book & cancel local appointment
    const appt = await bookAppointment(
      org.id,
      {
        customerId: customer.id,
        title: 'E2E Walkthrough',
        customerName: 'Kiran Rao',
        startUtc: '2026-12-08T10:00:00.000Z',
        endUtc: '2026-12-08T10:30:00.000Z',
        timezone: 'UTC',
        idempotencyKey: 'e2e-appt-1',
        now: new Date('2026-12-07T00:00:00.000Z'),
      },
      undefined,
      db
    );
    assert.equal(appt.appointment.status, 'confirmed');
    const cancelled = await cancelAppointment(org.id, appt.appointment.id, { reason: 'e2e_done', now: new Date('2026-12-07T00:00:00.000Z') }, undefined, db);
    assert.equal(cancelled.status, 'cancelled');

    // Performance & Concurrency Load Test: 50 concurrent API requests
    const loadStart = performance.now();
    const latencies = [];
    const reqs = Array.from({ length: 50 }, async (_, idx) => {
      const t0 = performance.now();
      const url = idx % 2 === 0 ? `${baseUrl}/api/v1/agents` : `${baseUrl}/api/v1/billing/subscription`;
      const res = await fetch(url, { headers });
      latencies.push(performance.now() - t0);
      return res.status;
    });
    const statuses = await Promise.all(reqs);
    const totalMs = performance.now() - loadStart;
    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)];
    const p95 = latencies[Math.floor(latencies.length * 0.95)];
    const p99 = latencies[Math.floor(latencies.length * 0.99)];
    const errors = statuses.filter((s) => s >= 400).length;
    const throughput = (50 / (totalMs / 1000)).toFixed(1);

    console.log(`[Batch 9 Load] Requests=50 Errors=${errors} p50=${p50.toFixed(2)}ms p95=${p95.toFixed(2)}ms p99=${p99.toFixed(2)}ms Throughput=${throughput}req/s`);
    assert.equal(errors, 0);
  } finally {
    server.close();
  }
});
