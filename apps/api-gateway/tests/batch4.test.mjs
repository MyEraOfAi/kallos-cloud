import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocket } from 'ws';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import {
  openDatabase,
  initDatabase,
  insertLead,
  upsertAgent,
  createCampaign,
  setEncryptedCredential,
  setAppSetting,
  getOrgWallet,
} from '../dist/services/db.js';
import { createOrganization } from '../dist/services/tenants.js';
import { ExotelProvider } from '../dist/services/telephony/exotel.js';
import { TwilioProvider } from '../dist/services/telephony/twilio.js';
import { TelephonyRegistry } from '../dist/services/telephony/registry.js';
import { createTelephonyRouter } from '../dist/routes/telephony.js';
import { createWebhooksRouter } from '../dist/routes/webhooks.js';
import { addSuppression, isWithinCallingHoursIST } from '../dist/services/callLifecycle.js';
import { enqueueCampaignLeads, processCampaignTick, cancelCampaignJobs } from '../dist/services/campaignWorker.js';
import {
  mulawBufferToPcm16,
  pcm16BufferToMulaw,
  resamplePcm16,
  BoundedAudioBuffer,
  attachTelephonyMediaWebSocket,
} from '../dist/services/mediaBridge.js';
import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';

async function startMockProviderServer(handler) {
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  return { server, url: `http://127.0.0.1:${addr.port}` };
}

test('Telephony Adapters (Exotel & Twilio): outbound call, termination, validation, and webhook signatures', async () => {
  let providerCalls = 0;
  const mockSrv = await startMockProviderServer((req, res) => {
    if (req.url?.includes('/Calls/connect.json')) {
      providerCalls += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ Call: { Sid: `exo_${providerCalls}`, Status: 'queued' } }));
      return;
    }
    if (req.url?.includes('/Calls.json') && req.method === 'POST') {
      providerCalls += 1;
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ sid: `tw_${providerCalls}`, status: 'queued' }));
      return;
    }
    if (req.url?.includes('/Calls/exo_1.json') && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ Call: { Sid: 'exo_1', Status: 'completed' } }));
      return;
    }
    if (req.url?.includes('/Calls.json?PageSize=1')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ Calls: [] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const exotel = new ExotelProvider(mockSrv.url);
    const exCreds = { provider: 'exotel', accountSid: 'exo_sid', authToken: 'exo_tok', callerId: '+918045678901', webhookSecret: 'exo_wh_sec' };
    assert.equal((await exotel.validateCredentials(exCreds)).valid, true);
    const exCall = await exotel.initiateCall(exCreds, {
      internalCallId: 'c1',
      toNumber: '+919876543210',
      fromNumber: '+918045678901',
      statusCallbackUrl: 'https://example.com/wh',
      mediaStreamUrl: 'wss://example.com/ws',
    });
    assert.equal(exCall.providerCallId, 'exo_1');
    assert.equal((await exotel.terminateCall(exCreds, 'exo_1')).terminated, true);

    const rawBody = JSON.stringify({ CallSid: 'exo_1', Status: 'completed', Duration: 42 });
    const validExoSig = crypto.createHmac('sha256', 'exo_wh_sec').update(rawBody).digest('hex');
    assert.equal(exotel.verifyWebhook(exCreds, { headers: { 'x-exotel-signature': validExoSig }, url: '', body: {}, rawBody }), true);
    assert.equal(exotel.verifyWebhook(exCreds, { headers: { 'x-exotel-signature': 'bad' }, url: '', body: {}, rawBody }), false);

    const twilio = new TwilioProvider(mockSrv.url);
    const twCreds = { provider: 'twilio', accountSid: 'AC123', authToken: 'tw_tok', callerId: '+918045678902' };
    const twCall = await twilio.initiateCall(twCreds, {
      internalCallId: 'c2',
      toNumber: '+919876543210',
      fromNumber: '+918045678902',
      statusCallbackUrl: 'https://example.com/tw',
      mediaStreamUrl: 'wss://example.com/tw',
    });
    assert.equal(twCall.providerCallId, 'tw_2');

    const whUrl = 'https://example.com/api/v1/webhooks/twilio';
    const whBody = { CallSid: 'tw_2', CallStatus: 'completed', CallDuration: '65' };
    const sigData = whUrl + 'CallDuration65CallSidtw_2CallStatuscompleted';
    const validTwSig = crypto.createHmac('sha1', 'tw_tok').update(sigData).digest('base64');
    assert.equal(twilio.verifyWebhook(twCreds, { headers: { 'x-twilio-signature': validTwSig }, url: whUrl, body: whBody }), true);
    assert.equal(twilio.verifyWebhook(twCreds, { headers: { 'x-twilio-signature': 'invalid' }, url: whUrl, body: whBody }), false);
  } finally {
    await new Promise((r) => mockSrv.server.close(r));
  }
});

test('Outbound Call API, Idempotency, Signed Webhooks, Out-of-Order Guard & Idempotent Billing', async () => {
  let outboundCount = 0;
  const mockExotelSrv = await startMockProviderServer((req, res) => {
    if (req.url?.includes('/Calls/connect.json')) {
      outboundCount += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ Call: { Sid: `exo_call_${outboundCount}`, Status: 'queued' } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const db = openDatabase(':memory:');
  initDatabase(db, ':memory:');
  const orgA = createOrganization({ name: 'Tel Org A', ownerUserId: 'uA', ownerEmail: 'a@tel.in' }, db);
  const orgB = createOrganization({ name: 'Tel Org B', ownerUserId: 'uB', ownerEmail: 'b@tel.in' }, db);
  const tokenA = signTestJwt({ sub: 'uA', email: 'a@tel.in' });
  const tokenB = signTestJwt({ sub: 'uB', email: 'b@tel.in' });
  const headersA = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id };
  const headersB = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id };

  const agentA = upsertAgent(orgA.id, { name: 'Priya', role: 'Closer', first_message: 'Hi', system_prompt: 'Prompt' }, db);
  const leadA = insertLead(orgA.id, { name: 'Buyer A', phone: '+919876543210' }, db);
  const leadDnc = insertLead(orgA.id, { name: 'DNC Buyer', phone: '+919000011111' }, db);
  addSuppression(orgA.id, '+919000011111', 'opt_out', 'test', db);

  const registry = new TelephonyRegistry({ exotel: new ExotelProvider(mockExotelSrv.url) });
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
  app.use('/api/v1/telephony', createTelephonyRouter({ targetDb: db, jwtOpts: TEST_JWT_OPTS, registry, enforceCallingHours: false }));
  app.use('/api/v1/webhooks', createWebhooksRouter({ targetDb: db, registry }));

  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;

  try {
    // 1. Missing provider credentials -> 400 PROVIDER_NOT_CONFIGURED
    const noCredsRes = await fetch(`${baseUrl}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ leadId: leadA.id, agentId: agentA.id }),
    });
    assert.equal(noCredsRes.status, 400);
    assert.equal((await noCredsRes.json()).code, 'PROVIDER_NOT_CONFIGURED');

    // Configure Org A's encrypted Exotel credentials
    setEncryptedCredential(orgA.id, 'exotelSid', 'exo_sid_a', db);
    setEncryptedCredential(orgA.id, 'exotelToken', 'exo_tok_a', db);
    setEncryptedCredential(orgA.id, 'webhookSigningSecret', 'wh_sec_a', db);
    setAppSetting(orgA.id, 'exotelVirtualNumber', '+918045678901', db);

    // 2. DNC blocked -> 403 SUPPRESSED_DNC
    const dncRes = await fetch(`${baseUrl}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ leadId: leadDnc.id, agentId: agentA.id }),
    });
    assert.equal(dncRes.status, 403);
    assert.equal((await dncRes.json()).code, 'SUPPRESSED_DNC');

    // 3. Cross-tenant call attempt (Org B using Org A's lead/agent) -> 404
    const crossRes = await fetch(`${baseUrl}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ leadId: leadA.id, agentId: agentA.id }),
    });
    assert.equal(crossRes.status, 404);

    // 4. Real call initiation + Idempotency deduplication
    const callRes1 = await fetch(`${baseUrl}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ leadId: leadA.id, agentId: agentA.id, idempotencyKey: 'idem-1' }),
    });
    assert.equal(callRes1.status, 201);
    const call1 = (await callRes1.json()).call;
    assert.equal(call1.provider_call_id, 'exo_call_1');
    assert.equal(outboundCount, 1);

    const callResDup = await fetch(`${baseUrl}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ leadId: leadA.id, agentId: agentA.id, idempotencyKey: 'idem-1' }),
    });
    assert.equal(callResDup.status, 200);
    assert.equal((await callResDup.json()).status, 'deduplicated');
    assert.equal(outboundCount, 1);

    // 5. Unsigned / invalid signature webhook -> 403
    const badWh = await fetch(`${baseUrl}/api/v1/webhooks/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': 'wrong' },
      body: JSON.stringify({ CallSid: 'exo_call_1', Status: 'completed', Duration: 60 }),
    });
    assert.equal(badWh.status, 403);

    // 6. Valid signed webhook -> completes call & settles INR 5.00 once
    const whPayload = JSON.stringify({ CallSid: 'exo_call_1', Status: 'completed', Duration: 60 });
    const whSig = crypto.createHmac('sha256', 'wh_sec_a').update(whPayload).digest('hex');
    const okWh = await fetch(`${baseUrl}/api/v1/webhooks/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': whSig },
      body: whPayload,
    });
    assert.equal(okWh.status, 200);
    assert.equal((await okWh.json()).callStatus, 'completed');
    assert.equal(getOrgWallet(orgA.id, db).balance_inr, 95.0);

    // 7. Replayed duplicate webhook -> ignored, wallet stays 95.00 (no double charge!)
    const dupWh = await fetch(`${baseUrl}/api/v1/webhooks/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': whSig },
      body: whPayload,
    });
    assert.equal((await dupWh.json()).status, 'duplicate_ignored');
    assert.equal(getOrgWallet(orgA.id, db).balance_inr, 95.0);

    // 8. Out-of-order ringing after completed -> ignored
    const oooPayload = JSON.stringify({ CallSid: 'exo_call_1', Status: 'ringing' });
    const oooSig = crypto.createHmac('sha256', 'wh_sec_a').update(oooPayload).digest('hex');
    const oooWh = await fetch(`${baseUrl}/api/v1/webhooks/exotel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-exotel-signature': oooSig },
      body: oooPayload,
    });
    assert.equal((await oooWh.json()).status, 'out_of_order_ignored');

    // 9. Calling hours check helper
    assert.equal(isWithinCallingHoursIST(new Date('2026-12-03T06:00:00Z'), true), true); // 11:30 IST
    assert.equal(isWithinCallingHoursIST(new Date('2026-12-03T18:00:00Z'), true), false); // 23:30 IST
  } finally {
    await new Promise((r) => srv.close(r));
    await new Promise((r) => mockExotelSrv.server.close(r));
    db.close();
  }
});

test('Campaign Queue Worker: enqueue, DNC suppression, concurrency tick, and cancellation', async () => {
  let dialCount = 0;
  const mockSrv = await startMockProviderServer((req, res) => {
    if (req.url?.includes('/Calls/connect.json')) {
      dialCount += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ Call: { Sid: `camp_call_${dialCount}`, Status: 'queued' } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const db = openDatabase(':memory:');
  initDatabase(db, ':memory:');
  const org = createOrganization({ name: 'Worker Org', ownerUserId: 'uW', ownerEmail: 'w@tel.in' }, db);
  setEncryptedCredential(org.id, 'exotelSid', 'w_sid', db);
  setEncryptedCredential(org.id, 'exotelToken', 'w_tok', db);
  setAppSetting(org.id, 'exotelVirtualNumber', '+918045678901', db);

  const agent = upsertAgent(org.id, { name: 'Priya', role: 'Closer', first_message: 'Hi', system_prompt: 'P' }, db);
  const l1 = insertLead(org.id, { name: 'Lead 1', phone: '+919811111111' }, db);
  const l2 = insertLead(org.id, { name: 'Lead 2 DNC', phone: '+919822222222' }, db);
  const l3 = insertLead(org.id, { name: 'Lead 3', phone: '+919833333333' }, db);
  addSuppression(org.id, '+919822222222', 'opt_out', 'test', db);

  const camp = createCampaign(org.id, { name: 'Batch Test', agentId: agent.id, agentName: 'Priya', status: 'running', concurrency: 1 }, db);
  const enq = enqueueCampaignLeads(org.id, camp.id, [l1.id, l2.id, l3.id], agent.id, db);
  assert.equal(enq.enqueued, 2);
  assert.equal(enq.suppressed, 1);

  const registry = new TelephonyRegistry({ exotel: new ExotelProvider(mockSrv.url) });
  try {
    // Concurrency = 1 -> processes 1 lead per tick
    const tick1 = await processCampaignTick(org.id, camp.id, { targetDb: db, registry, enforceCallingHours: false });
    assert.equal(tick1.processed, 1);
    assert.equal(dialCount, 1);

    // Cancel remaining queued jobs
    const cancelled = cancelCampaignJobs(org.id, camp.id, db);
    assert.equal(cancelled, 1);

    const tickAfterCancel = await processCampaignTick(org.id, camp.id, { targetDb: db, registry, enforceCallingHours: false });
    assert.equal(tickAfterCancel.processed, 0);
    assert.equal(dialCount, 1);
  } finally {
    await new Promise((r) => mockSrv.server.close(r));
    db.close();
  }
});

test('Media Bridge: mu-law <-> PCM16 codecs, resampling, bounded buffer, and WebSocket barge-in', async () => {
  const pcm = Buffer.alloc(160);
  for (let i = 0; i < 80; i++) {
    pcm.writeInt16LE(Math.round(Math.sin(i / 5) * 12000), i * 2);
  }
  const mulaw = pcm16BufferToMulaw(pcm);
  assert.equal(mulaw.length, 80);
  const decoded = mulawBufferToPcm16(mulaw);
  assert.equal(decoded.length, 160);

  const resampled = resamplePcm16(decoded, 8000, 16000);
  assert.equal(resampled.length, 320);

  const bounded = new BoundedAudioBuffer(100);
  bounded.push(Buffer.alloc(60));
  bounded.push(Buffer.alloc(60));
  assert.equal(bounded.size, 60);

  const srv = http.createServer();
  attachTelephonyMediaWebSocket(srv, { bargeInRmsThreshold: 500 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${srv.address().port}/ws/telephony/media/twilio`;

  try {
    const clearMsg = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      ws.on('open', () => {
        ws.send(JSON.stringify({ event: 'start', start: { streamSid: 'STR_1' } }));
        ws.send(JSON.stringify({ event: 'mark', mark: { name: 'ai_speaking' } }));
        ws.send(JSON.stringify({ event: 'media', media: { payload: mulaw.toString('base64') } }));
      });
      ws.on('message', (data) => {
        const parsed = JSON.parse(data.toString());
        if (parsed.event === 'clear') {
          ws.send(JSON.stringify({ event: 'stop' }));
          resolve(parsed);
        }
      });
      ws.on('error', reject);
    });
    assert.equal(clearMsg.event, 'clear');
    assert.equal(clearMsg.streamSid, 'STR_1');
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
