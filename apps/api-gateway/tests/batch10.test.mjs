import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket } from 'ws';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.META_APP_SECRET = 'test-meta-app-secret-32-chars-ok';

import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';
const { openDatabase, initDatabase, upsertAgent, setEncryptedCredential } = await import('../dist/services/db.js');
const { createOrganization } = await import('../dist/services/tenants.js');
const { createTelephonyRouter } = await import('../dist/routes/telephony.js');
const { createLeadsRouter } = await import('../dist/routes/leads.js');
const { addSuppression } = await import('../dist/services/callLifecycle.js');
const { attachTelephonyMediaWebSocket, pcm16BufferToMulaw } = await import('../dist/services/mediaBridge.js');

function makeTempDb(name) {
  const dbPath = path.join(os.tmpdir(), `kallos-b10-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  return { db, dbPath };
}

function signTwilio(url, body, authToken) {
  const keys = Object.keys(body).sort();
  let data = url;
  for (const k of keys) data += k + String(body[k] ?? '');
  return crypto.createHmac('sha1', authToken).update(data).digest('base64');
}

function signMeta(rawBody, secret = process.env.META_APP_SECRET) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

test('Batch 10 Phase 1: Inbound telephony signature verification, tenant number routing & idempotency', async () => {
  const { db } = makeTempDb('inbound');
  const orgA = createOrganization({ name: 'Org A', ownerUserId: 'uA', ownerEmail: 'a@test.in' }, db);
  const orgB = createOrganization({ name: 'Org B', ownerUserId: 'uB', ownerEmail: 'b@test.in' }, db);
  const tokenA = signTestJwt({ sub: 'uA', email: 'a@test.in' });
  const tokenB = signTestJwt({ sub: 'uB', email: 'b@test.in' });

  const agentA = upsertAgent(orgA.id, { name: 'Priya Inbound', role: 'Inbound', first_message: 'Hi', system_prompt: 'Prompt' }, db);
  setEncryptedCredential(orgA.id, 'twilioAccountSid', 'AC_test_a', db);
  setEncryptedCredential(orgA.id, 'twilioAuthToken', 'twilio_secret_a', db);
  setEncryptedCredential(orgA.id, 'twilioCallerId', '+918045678901', db);
  setEncryptedCredential(orgA.id, 'exotelSid', 'exo_a', db);
  setEncryptedCredential(orgA.id, 'exotelToken', 'exotel_secret_a', db);
  setEncryptedCredential(orgA.id, 'exotelCallerId', '+918045678902', db);

  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
  app.use('/api/v1/telephony', createTelephonyRouter({ targetDb: db, jwtOpts: TEST_JWT_OPTS }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Register Twilio & Exotel numbers for Org A
    const regTw = await fetch(`${baseUrl}/api/v1/telephony/numbers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ provider: 'twilio', phoneNumber: '+918045678901', agentId: agentA.id }),
    });
    assert.equal(regTw.status, 201);

    const regEx = await fetch(`${baseUrl}/api/v1/telephony/numbers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id },
      body: JSON.stringify({ provider: 'exotel', phoneNumber: '+918045678902', agentId: agentA.id }),
    });
    assert.equal(regEx.status, 201);

    // Cross-tenant number claiming rejected (409)
    const crossClaim = await fetch(`${baseUrl}/api/v1/telephony/numbers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
      body: JSON.stringify({ provider: 'twilio', phoneNumber: '+918045678901' }),
    });
    assert.equal(crossClaim.status, 409);

    // Unknown receiving number -> 404
    const unknownRes = await fetch(`${baseUrl}/api/v1/telephony/inbound/twilio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ To: '+919999999999', From: '+919876543210', CallSid: 'CA_unknown' }),
    });
    assert.equal(unknownRes.status, 404);

    // Invalid & missing Twilio signature -> 403
    const twBody = { To: '+918045678901', From: '+919876543210', CallSid: 'CA_valid_1' };
    const badTw = await fetch(`${baseUrl}/api/v1/telephony/inbound/twilio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-twilio-signature': 'invalid_sig' },
      body: JSON.stringify(twBody),
    });
    assert.equal(badTw.status, 403);

    // Valid Twilio signature -> 200 TwiML + creates 1 call session
    const twUrl = `${baseUrl}/api/v1/telephony/inbound/twilio`;
    const validTwSig = signTwilio(twUrl, twBody, 'twilio_secret_a');
    const okTw = await fetch(twUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-twilio-signature': validTwSig },
      body: JSON.stringify(twBody),
    });
    assert.equal(okTw.status, 200);
    const xml = await okTw.text();
    assert.match(xml, new RegExp(orgA.id));

    // Duplicate Twilio inbound webhook -> idempotent (still 1 call_sessions row)
    const dupTw = await fetch(twUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-twilio-signature': validTwSig },
      body: JSON.stringify(twBody),
    });
    assert.equal(dupTw.status, 200);
    const countRows = db.prepare("SELECT COUNT(*) AS c FROM call_sessions WHERE provider_call_id = 'CA_valid_1'").get();
    assert.equal(countRows.c, 1);

    // Valid Exotel signature & expired replay test
    const exoBodyStr = JSON.stringify({ CallTo: '+918045678902', CallFrom: '+919876543211', Sid: 'EXO_1' });
    const exoSig = crypto.createHmac('sha256', 'exotel_secret_a').update(exoBodyStr).digest('hex');

    const badExo = await fetch(`${baseUrl}/api/v1/telephony/inbound/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': 'bad_exo' },
      body: exoBodyStr,
    });
    assert.equal(badExo.status, 403);

    const expiredExo = await fetch(`${baseUrl}/api/v1/telephony/inbound/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': exoSig, 'x-exotel-timestamp': '1000' },
      body: exoBodyStr,
    });
    assert.equal(expiredExo.status, 403);

    const okExo = await fetch(`${baseUrl}/api/v1/telephony/inbound/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': exoSig },
      body: exoBodyStr,
    });
    assert.equal(okExo.status, 200);
  } finally {
    server.close();
  }
});

test('Batch 10 Phase 2: Meta Lead Webhook X-Hub-Signature-256, deduplication, DNC, consent & dial queue', async () => {
  const { db } = makeTempDb('meta');
  const org = createOrganization({ name: 'Meta Org', ownerUserId: 'uM', ownerEmail: 'm@test.in' }, db);

  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
  app.use('/api/v1/leads', createLeadsRouter({ targetDb: db, jwtOpts: TEST_JWT_OPTS, enforceCallingHours: false }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const eligiblePayload = JSON.stringify({
      leadgen_id: 'lg_1001',
      name: 'Suresh',
      phone: '+919876540001',
      consentGranted: true,
    });

    // Missing / invalid / modified signature rejected (403)
    const missingSig = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: eligiblePayload,
    });
    assert.equal(missingSig.status, 403);

    const badSig = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': 'sha256=deadbeef' },
      body: eligiblePayload,
    });
    assert.equal(badSig.status, 403);

    // Valid signature -> queued into campaign_jobs
    const okRes = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signMeta(eligiblePayload) },
      body: eligiblePayload,
    });
    assert.equal(okRes.status, 201);
    const okData = await okRes.json();
    assert.equal(okData.status, 'queued');
    assert.ok(okData.campaignId);

    // Duplicate webhook event -> duplicate_ignored (still 1 job)
    const dupRes = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signMeta(eligiblePayload) },
      body: eligiblePayload,
    });
    assert.equal(dupRes.status, 200);
    assert.equal((await dupRes.json()).status, 'duplicate_ignored');
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM campaign_jobs WHERE organization_id = ?').get(org.id).c, 1);

    // DNC lead -> rejected_dnc
    addSuppression(org.id, '+919876540002', 'opt_out', 'test', db);
    const dncPayload = JSON.stringify({ leadgen_id: 'lg_1002', phone: '+919876540002', consentGranted: true });
    const dncRes = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signMeta(dncPayload) },
      body: dncPayload,
    });
    assert.equal((await dncRes.json()).status, 'rejected_dnc');

    // Missing consent -> rejected_no_consent
    const noConsentPayload = JSON.stringify({ leadgen_id: 'lg_1003', phone: '+919876540003', consentGranted: false });
    const noCRes = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signMeta(noConsentPayload) },
      body: noConsentPayload,
    });
    assert.equal((await noCRes.json()).status, 'rejected_no_consent');

    // Missing phone -> 400
    const noPhonePayload = JSON.stringify({ leadgen_id: 'lg_1004', name: 'No Phone' });
    const noPRes = await fetch(`${baseUrl}/api/v1/leads/webhook?orgId=${org.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signMeta(noPhonePayload) },
      body: noPhonePayload,
    });
    assert.equal(noPRes.status, 400);
  } finally {
    server.close();
  }
});

test('Batch 10 Phase 3: Bidirectional PSTN Audio Bridge (STT -> LLM -> TTS -> Outbound Audio & Barge-in)', async () => {
  const { db } = makeTempDb('bridge');
  const org = createOrganization({ name: 'Bridge Org', ownerUserId: 'uB', ownerEmail: 'br@test.in' }, db);
  const telemetryEvents = [];

  const server = http.createServer();
  attachTelephonyMediaWebSocket(server, {
    targetDb: db,
    bargeInRmsThreshold: 500,
    silenceEndpointFrames: 2,
    sttProvider: {
      transcribe: async () => ({ text: 'What is the 3BHK price?', confidence: 0.95 }),
    },
    llmOrchestrator: {
      respond: async () => ({ reply: '3BHK units start at 1.35 Cr.', language: 'hinglish' }),
    },
    ttsSynthesizer: {
      synthesizePcm8k: async () => Buffer.alloc(640, 12), // 2 x 320-byte PCM8k chunks (2 x 160-byte mu-law)
    },
    onTurnTelemetry: (t) => telemetryEvents.push(t),
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/telephony/media/twilio`);
    const receivedEvents = [];

    await new Promise((resolve, reject) => {
      ws.on('open', resolve);
      ws.on('error', reject);
    });

    ws.on('message', (data) => {
      receivedEvents.push(JSON.parse(data.toString()));
    });

    ws.send(JSON.stringify({
      event: 'start',
      start: { streamSid: 'MZ_test_1', customParameters: { organizationId: org.id, callSessionId: 'call_1' } },
    }));

    // Send 1 loud speech frame (PCM16 5000 -> mu-law) followed by 2 silent frames to trigger endpointing
    const loudPcm = Buffer.alloc(320);
    for (let i = 0; i < 160; i++) loudPcm.writeInt16LE(5000, i * 2);
    const loudMulaw = pcm16BufferToMulaw(loudPcm);
    const silentMulaw = pcm16BufferToMulaw(Buffer.alloc(320, 0));

    ws.send(JSON.stringify({ event: 'media', media: { payload: loudMulaw.toString('base64') } }));
    ws.send(JSON.stringify({ event: 'media', media: { payload: silentMulaw.toString('base64') } }));
    ws.send(JSON.stringify({ event: 'media', media: { payload: silentMulaw.toString('base64') } }));

    await new Promise((resolve) => setTimeout(resolve, 120));

    // Verify outbound media audio frames + mark event + telemetry
    const mediaOut = receivedEvents.filter((e) => e.event === 'media');
    const markOut = receivedEvents.filter((e) => e.event === 'mark');
    assert.ok(mediaOut.length >= 2);
    assert.equal(markOut.length, 1);
    assert.equal(telemetryEvents.length, 1);
    assert.equal(telemetryEvents[0].orgId, org.id);

    // Send barge-in speech frame while AI is speaking -> should emit clear frame
    ws.send(JSON.stringify({ event: 'media', media: { payload: loudMulaw.toString('base64') } }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(receivedEvents.some((e) => e.event === 'clear'));

    ws.close();
  } finally {
    server.close();
  }
});
