import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import {
  openDatabase,
  initDatabase,
  insertLead,
  upsertAgent,
  createCampaign,
  createCallSession,
  setEncryptedCredential,
} from '../dist/services/db.js';
import { createOrganization } from '../dist/services/tenants.js';
import { createApp, attachAuthenticatedWebSocket } from '../dist/index.js';
import { verifySupabaseJwt, JwtVerificationError } from '../dist/services/jwt.js';
import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';

async function startSecuredServer(db) {
  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  attachAuthenticatedWebSocket(server, db, TEST_JWT_OPTS);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, baseUrl: `http://127.0.0.1:${addr.port}`, wsUrl: `ws://127.0.0.1:${addr.port}/ws/telemetry` };
}

test('JWT Verification: rejects missing, malformed, alg=none, bad signature, expired, bad issuer, bad audience', async () => {
  const valid = signTestJwt({ sub: 'u1', email: 'u1@a.in' });
  const verified = await verifySupabaseJwt(valid, TEST_JWT_OPTS);
  assert.equal(verified.userId, 'u1');

  await assert.rejects(() => verifySupabaseJwt('', TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt('not-a-jwt', TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt(signTestJwt({}, { alg: 'none' }), TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt(signTestJwt({}, { secret: 'wrong-secret-32-chars-minimum-123' }), TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt(signTestJwt({ exp: Math.floor(Date.now() / 1000) - 60 }), TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt(signTestJwt({ iss: 'https://evil.example/auth/v1' }), TEST_JWT_OPTS), JwtVerificationError);
  await assert.rejects(() => verifySupabaseJwt(signTestJwt({ aud: 'anon' }), TEST_JWT_OPTS), JwtVerificationError);
});

test('Multi-Tenant Isolation (Org A vs Org B), RBAC, Invitations, Legacy Quarantine & WebSocket Auth', async () => {
  const db = openDatabase(':memory:');
  initDatabase(db, ':memory:');

  // Pre-existing legacy lead with organization_id = NULL
  db.prepare(
    "INSERT INTO leads (id, first_name, phone_number, organization_id) VALUES ('legacy_1', 'Legacy Buyer', '+919000000000', NULL)"
  ).run();

  const orgA = createOrganization({ name: 'Org Alpha', ownerUserId: 'ownerA', ownerEmail: 'ownera@alpha.in' }, db);
  const orgB = createOrganization({ name: 'Org Beta', ownerUserId: 'ownerB', ownerEmail: 'ownerb@beta.in' }, db);

  const tokenA = signTestJwt({ sub: 'ownerA', email: 'ownera@alpha.in' });
  const tokenB = signTestJwt({ sub: 'ownerB', email: 'ownerb@beta.in' });

  const headersA = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}`, 'x-organization-id': orgA.id };
  const headersB = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id };

  // Populate separate resources in Org A and Org B
  const agentA = upsertAgent(orgA.id, { name: 'Alpha Priya', role: 'Closer', first_message: 'Hi', system_prompt: 'Prompt' }, db);
  const leadA = insertLead(orgA.id, { name: 'Alpha Lead', phone: '+919111111111' }, db);
  const campA = createCampaign(orgA.id, { name: 'Alpha Camp', agentId: agentA.id, agentName: 'Alpha Priya' }, db);
  const callA = createCallSession(orgA.id, { leadId: leadA.id, toNumber: '+919111111111' }, db);
  setEncryptedCredential(orgA.id, 'openaiApiKey', 'sk-alpha-secret-1111', db);

  const leadB = insertLead(orgB.id, { name: 'Beta Lead', phone: '+919222222222' }, db);

  const srv = await startSecuredServer(db);
  try {
    // 1. Unauthenticated requests must fail with 401
    const noAuth = await fetch(`${srv.baseUrl}/api/v1/leads`);
    assert.equal(noAuth.status, 401);

    // 2. Org B trying to spoof x-organization-id = orgA.id -> 403
    const spoofRes = await fetch(`${srv.baseUrl}/api/v1/leads`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgA.id },
    });
    assert.equal(spoofRes.status, 403);

    // 3. Org B only sees Beta Lead (never Alpha Lead and never Legacy Buyer!)
    const leadsBRes = await fetch(`${srv.baseUrl}/api/v1/leads`, { headers: headersB });
    const leadsB = (await leadsBRes.json()).leads;
    assert.equal(leadsB.length, 1);
    assert.equal(leadsB[0].id, leadB.id);

    // 4. Org B trying to update/delete Org A's lead, campaign, call -> 404
    const crossLeadPatch = await fetch(`${srv.baseUrl}/api/v1/leads/${leadA.id}/status`, {
      method: 'PATCH',
      headers: headersB,
      body: JSON.stringify({ status: 'meeting_booked' }),
    });
    assert.equal(crossLeadPatch.status, 404);

    const crossCampDel = await fetch(`${srv.baseUrl}/api/v1/campaigns/${campA.id}`, {
      method: 'DELETE',
      headers: headersB,
    });
    assert.equal(crossCampDel.status, 404);

    const crossCallEnd = await fetch(`${srv.baseUrl}/api/v1/calls/${callA.id}/end`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ durationSeconds: 10, outcome: 'completed' }),
    });
    assert.equal(crossCallEnd.status, 404);

    // 5. Cross-tenant FK reference: Org B creating campaign referencing Org A's agentId -> 403
    const crossAgentCamp = await fetch(`${srv.baseUrl}/api/v1/campaigns`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ name: 'Hijack', agentId: agentA.id, agent: 'Alpha Priya' }),
    });
    assert.equal(crossAgentCamp.status, 403);

    // 6. Org B cannot see Org A's encrypted credentials
    const settingsBRes = await fetch(`${srv.baseUrl}/api/v1/settings`, { headers: headersB });
    const settingsB = await settingsBRes.json();
    assert.equal(settingsB.openaiApiKey, '');

    // 7. Invitations & RBAC (VIEWER, OPERATOR, ADMIN, OWNER + Final Owner Protection)
    const invViewerRes = await fetch(`${srv.baseUrl}/api/v1/orgs/current/invitations`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ email: 'viewer@alpha.in', role: 'VIEWER' }),
    });
    assert.equal(invViewerRes.status, 201);
    const invToken = (await invViewerRes.json()).invitation.token;

    const viewerJwt = signTestJwt({ sub: 'viewer1', email: 'viewer@alpha.in' });
    const wrongEmailJwt = signTestJwt({ sub: 'attacker', email: 'attacker@evil.in' });

    // Wrong email cannot accept invite
    const wrongAccept = await fetch(`${srv.baseUrl}/api/v1/orgs/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wrongEmailJwt}` },
      body: JSON.stringify({ token: invToken }),
    });
    assert.equal(wrongAccept.status, 403);

    // Correct email accepts invite
    const okAccept = await fetch(`${srv.baseUrl}/api/v1/orgs/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${viewerJwt}` },
      body: JSON.stringify({ token: invToken }),
    });
    assert.equal(okAccept.status, 200);

    // Reused invite must be rejected (409)
    const reuseAccept = await fetch(`${srv.baseUrl}/api/v1/orgs/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${viewerJwt}` },
      body: JSON.stringify({ token: invToken }),
    });
    assert.equal(reuseAccept.status, 409);

    // VIEWER can read leads, but gets 403 when creating leads or modifying settings
    const viewerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${viewerJwt}`, 'x-organization-id': orgA.id };
    assert.equal((await fetch(`${srv.baseUrl}/api/v1/leads`, { headers: viewerHeaders })).status, 200);
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/v1/leads`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ name: 'X', phone: '+919333333333' }),
      })).status,
      403
    );

    // Final OWNER cannot be removed or demoted
    const demoteOwner = await fetch(`${srv.baseUrl}/api/v1/orgs/current/members/ownerA`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(demoteOwner.status, 409);

    // 8. Legacy Data Claiming (OWNER only, audited)
    const legacyStatus = await (await fetch(`${srv.baseUrl}/api/v1/orgs/current/legacy-status`, { headers: headersA })).json();
    assert.equal(legacyStatus.unassignedRecords.leads, 1);

    const claimRes = await fetch(`${srv.baseUrl}/api/v1/orgs/current/claim-legacy`, { method: 'POST', headers: headersA });
    assert.equal(claimRes.status, 200);
    const claimJson = await claimRes.json();
    assert.equal(claimJson.claimed.leads, 1);

    // 9. WebSocket Authorization
    const wsNoAuth = await new Promise((resolve) => {
      const ws = new WebSocket(`${srv.wsUrl}?orgId=${orgA.id}`);
      ws.on('close', (code) => resolve(code));
    });
    assert.equal(wsNoAuth, 4001);

    const wsCrossOrg = await new Promise((resolve) => {
      const ws = new WebSocket(`${srv.wsUrl}?token=${tokenB}&orgId=${orgA.id}`);
      ws.on('close', (code) => resolve(code));
    });
    assert.equal(wsCrossOrg, 4003);

    const wsValid = await new Promise((resolve, reject) => {
      const ws = new WebSocket(`${srv.wsUrl}?token=${tokenA}&orgId=${orgA.id}`);
      ws.on('message', (data) => {
        const parsed = JSON.parse(data.toString());
        ws.close();
        resolve(parsed);
      });
      ws.on('error', reject);
    });
    assert.equal(wsValid.type, 'CONNECTION_READY');
    assert.equal(wsValid.organizationId, orgA.id);
  } finally {
    await new Promise((r) => srv.server.close(r));
    db.close();
  }
});
