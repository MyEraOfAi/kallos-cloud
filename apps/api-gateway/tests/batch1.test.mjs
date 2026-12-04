import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const TEST_ENC_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.CREDENTIALS_ENCRYPTION_KEY = TEST_ENC_KEY;

import {
  openDatabase,
  initDatabase,
  insertLead,
  getLeads,
  getAppSetting,
  getDecryptedCredential,
  createCampaign,
  upsertAgent,
} from '../dist/services/db.js';
import { createOrganization } from '../dist/services/tenants.js';
import { runMigrations } from '../dist/services/migrations.js';
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  MissingEncryptionKeyError,
} from '../dist/services/crypto.js';
import { createApp } from '../dist/index.js';
import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';

function makeTempDbPath(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kallos-test-'));
  return path.join(dir, `${name}.sqlite`);
}

async function startTestServer(db) {
  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl };
}

test('Database migrations: init, idempotency, FK enforcement, and existing data preservation', () => {
  const dbPath = makeTempDbPath('migrations');
  const db1 = openDatabase(dbPath);
  initDatabase(db1, dbPath);

  const fk = db1.prepare('PRAGMA foreign_keys').get();
  assert.equal(fk.foreign_keys, 1);

  const migrations1 = db1.prepare('SELECT version FROM schema_migrations ORDER BY version').all();
  assert.deepEqual(migrations1.map((m) => m.version), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const secondRun = runMigrations(db1, dbPath);
  assert.deepEqual(secondRun.applied, []);

  const org = createOrganization({ name: 'Test Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db1);
  const agent = upsertAgent(
    org.id,
    { id: 'agent_1', name: 'Priya', role: 'Closer', first_message: 'Hi', system_prompt: 'Prompt' },
    db1
  );
  insertLead(org.id, { name: 'Test Buyer', phone: '+919999988888' }, db1);
  const camp = createCampaign(org.id, { name: 'Seeded Agent Campaign', agentId: agent.id, agentName: 'Priya' }, db1);
  assert.equal(camp.agent_id, agent.id);

  db1.prepare('DELETE FROM voice_agents WHERE id = ?').run(agent.id);
  const campAfterAgentDelete = db1.prepare('SELECT agent_id FROM campaigns WHERE id = ?').get(camp.id);
  assert.equal(campAfterAgentDelete.agent_id, null);

  db1.close();

  const db2 = openDatabase(dbPath);
  initDatabase(db2, dbPath);
  const leads = getLeads(org.id, undefined, 50, db2);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].first_name, 'Test Buyer');
  db2.close();
});

test('Crypto: AES-256-GCM encryption, tamper detection, masking, and missing key failure', () => {
  const secret = 'sk-proj-super-secret-value-9876';
  const enc = encryptSecret(secret, TEST_ENC_KEY);
  assert.notEqual(enc.encryptedValue, secret);

  const dec = decryptSecret(enc, TEST_ENC_KEY);
  assert.equal(dec, secret);

  assert.throws(() => {
    decryptSecret({ ...enc, authTag: Buffer.from('tampered-auth-tag').toString('base64') }, TEST_ENC_KEY);
  });

  const savedKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
  delete process.env.CREDENTIALS_ENCRYPTION_KEY;
  try {
    assert.throws(() => encryptSecret(secret), MissingEncryptionKeyError);
  } finally {
    process.env.CREDENTIALS_ENCRYPTION_KEY = savedKey;
  }

  assert.equal(maskSecret(secret), 'sk-p••••••••9876');
});

test('Settings & Encrypted Credentials API: CRUD, masking, missing-key 503, and restart persistence', async () => {
  const dbPath = makeTempDbPath('settings-api');
  let db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  const org = createOrganization({ name: 'Settings Org', ownerUserId: 'user-settings', ownerEmail: 's@test.in' }, db);
  const token = signTestJwt({ sub: 'user-settings', email: 's@test.in' });
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-organization-id': org.id };
  let { server, baseUrl } = await startTestServer(db);

  try {
    const postRes = await fetch(`${baseUrl}/api/v1/settings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ telephonyProvider: 'twilio', openaiApiKey: 'sk-test-1234567890abcd' }),
    });
    assert.equal(postRes.status, 200);
    const postData = await postRes.json();
    assert.equal(postData.success, true);
    assert.ok(postData.updatedSecrets.includes('openaiApiKey'));

    const getRes = await fetch(`${baseUrl}/api/v1/settings`, { headers });
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.telephonyProvider, 'twilio');
    assert.equal(getData.openaiApiKey, 'sk-t••••••••abcd');
    assert.ok(!JSON.stringify(getData).includes('sk-test-1234567890abcd'));

    const putRes = await fetch(`${baseUrl}/api/v1/settings/customTag`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ value: 'real-estate-pilot' }),
    });
    assert.equal(putRes.status, 200);
    assert.equal(getAppSetting(org.id, 'customTag', db), 'real-estate-pilot');

    const delRes = await fetch(`${baseUrl}/api/v1/settings/customTag`, { method: 'DELETE', headers });
    assert.equal(delRes.status, 200);
    const delMissing = await fetch(`${baseUrl}/api/v1/settings/customTag`, { method: 'DELETE', headers });
    assert.equal(delMissing.status, 404);

    const savedKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    try {
      const failRes = await fetch(`${baseUrl}/api/v1/settings/sarvamApiKey`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ value: 'sarvam-live-secret-9999', isSecret: true }),
      });
      assert.equal(failRes.status, 503);
      assert.equal((await failRes.json()).code, 'MISSING_ENCRYPTION_KEY');
    } finally {
      process.env.CREDENTIALS_ENCRYPTION_KEY = savedKey;
    }

    await new Promise((resolve) => server.close(resolve));
    db.close();

    db = openDatabase(dbPath);
    initDatabase(db, dbPath);
    ({ server, baseUrl } = await startTestServer(db));

    const afterRestartRes = await fetch(`${baseUrl}/api/v1/settings`, { headers });
    const afterRestart = await afterRestartRes.json();
    assert.equal(afterRestart.telephonyProvider, 'twilio');
    assert.equal(afterRestart.openaiApiKey, 'sk-t••••••••abcd');
    assert.equal(getDecryptedCredential(org.id, 'openaiApiKey', db), 'sk-test-1234567890abcd');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});

test('Campaigns API: CRUD, validation, pagination, 404, and restart persistence', async () => {
  const dbPath = makeTempDbPath('campaigns-api');
  let db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  const org = createOrganization({ name: 'Campaigns Org', ownerUserId: 'user-camp', ownerEmail: 'c@test.in' }, db);
  const token = signTestJwt({ sub: 'user-camp', email: 'c@test.in' });
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-organization-id': org.id };
  let { server, baseUrl } = await startTestServer(db);

  try {
    const badRes = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'A', agent: 'Priya', concurrency: 999 }),
    });
    assert.equal(badRes.status, 400);

    const createRes = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Whitefield 3BHK Launch',
        agent: 'Priya Sharma',
        status: 'scheduled',
        totalLeads: 250,
        concurrency: 25,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).campaign;

    const patchRes = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'running', concurrency: 30 }),
    });
    assert.equal(patchRes.status, 200);

    await new Promise((resolve) => server.close(resolve));
    db.close();

    db = openDatabase(dbPath);
    initDatabase(db, dbPath);
    ({ server, baseUrl } = await startTestServer(db));

    const listRes = await fetch(`${baseUrl}/api/v1/campaigns?status=running`, { headers });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.total, 1);
    assert.equal(listData.campaigns[0].id, created.id);
    assert.equal(listData.campaigns[0].concurrency, 30);

    const delRes = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`, { method: 'DELETE', headers });
    assert.equal(delRes.status, 200);

    const getMissing = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`, { headers });
    assert.equal(getMissing.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
