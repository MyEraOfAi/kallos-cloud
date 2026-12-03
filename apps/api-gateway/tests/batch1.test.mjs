import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

// Set a test encryption key before importing modules that may read env
const TEST_ENC_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.CREDENTIALS_ENCRYPTION_KEY = TEST_ENC_KEY;

import {
  openDatabase,
  initDatabase,
  insertLead,
  getLeads,
  setAppSetting,
  getAppSetting,
  deleteAppSetting,
  setEncryptedCredential,
  getDecryptedCredential,
  createCampaign,
  getCampaigns,
  deleteCampaign,
} from '../dist/services/db.js';
import { runMigrations } from '../dist/services/migrations.js';
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  MissingEncryptionKeyError,
} from '../dist/services/crypto.js';
import { createApp } from '../dist/index.js';

function makeTempDbPath(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kallos-test-'));
  return path.join(dir, `${name}.sqlite`);
}

async function startTestServer(db) {
  const app = createApp(db);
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
  assert.deepEqual(migrations1.map((m) => m.version), [1, 2, 3]);

  // Repeated migration execution must be a no-op
  const secondRun = runMigrations(db1, dbPath);
  assert.deepEqual(secondRun.applied, []);

  // Insert lead and campaign linked to seeded agent
  insertLead({ name: 'Test Buyer', phone: '+919999988888' }, db1);
  const camp = createCampaign({ name: 'Seeded Agent Campaign', agentId: 'agent_re_priya', agentName: 'Priya Sharma' }, db1);
  assert.equal(camp.agent_id, 'agent_re_priya');

  // Verify FK ON DELETE SET NULL when agent is deleted
  db1.prepare('DELETE FROM voice_agents WHERE id = ?').run('agent_re_priya');
  const campAfterAgentDelete = db1.prepare('SELECT agent_id FROM campaigns WHERE id = ?').get(camp.id);
  assert.equal(campAfterAgentDelete.agent_id, null);

  db1.close();

  // Reopen database after simulated restart
  const db2 = openDatabase(dbPath);
  initDatabase(db2, dbPath);
  const leads = getLeads(undefined, 50, db2);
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

  // Tamper authTag
  assert.throws(() => {
    decryptSecret({ ...enc, authTag: Buffer.from('tampered-auth-tag').toString('base64') }, TEST_ENC_KEY);
  });

  // Missing encryption key must throw, never fall back to plaintext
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
  let { server, baseUrl } = await startTestServer(db);

  try {
    // 1. Save plain + secret settings via POST
    const postRes = await fetch(`${baseUrl}/api/v1/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telephonyProvider: 'twilio',
        openaiApiKey: 'sk-test-1234567890abcd',
      }),
    });
    assert.equal(postRes.status, 200);
    const postData = await postRes.json();
    assert.equal(postData.success, true);
    assert.ok(postData.updatedSecrets.includes('openaiApiKey'));

    // 2. GET must return masked preview, NEVER plaintext
    const getRes = await fetch(`${baseUrl}/api/v1/settings`);
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.telephonyProvider, 'twilio');
    assert.equal(getData.openaiApiKey, 'sk-t••••••••abcd');
    assert.ok(!JSON.stringify(getData).includes('sk-test-1234567890abcd'));

    // 3. PUT single setting & DELETE + 404 check
    const putRes = await fetch(`${baseUrl}/api/v1/settings/customTag`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 'real-estate-pilot' }),
    });
    assert.equal(putRes.status, 200);
    assert.equal(getAppSetting('customTag', db), 'real-estate-pilot');

    const delRes = await fetch(`${baseUrl}/api/v1/settings/customTag`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delMissing = await fetch(`${baseUrl}/api/v1/settings/customTag`, { method: 'DELETE' });
    assert.equal(delMissing.status, 404);

    // 4. Missing encryption key on secret write must fail with 503
    const savedKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    try {
      const failRes = await fetch(`${baseUrl}/api/v1/settings/sarvamApiKey`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: 'sarvam-live-secret-9999', isSecret: true }),
      });
      assert.equal(failRes.status, 503);
      const failJson = await failRes.json();
      assert.equal(failJson.code, 'MISSING_ENCRYPTION_KEY');
    } finally {
      process.env.CREDENTIALS_ENCRYPTION_KEY = savedKey;
    }

    // 5. Simulate full API + DB restart
    await new Promise((resolve) => server.close(resolve));
    db.close();

    db = openDatabase(dbPath);
    initDatabase(db, dbPath);
    ({ server, baseUrl } = await startTestServer(db));

    const afterRestartRes = await fetch(`${baseUrl}/api/v1/settings`);
    const afterRestart = await afterRestartRes.json();
    assert.equal(afterRestart.telephonyProvider, 'twilio');
    assert.equal(afterRestart.openaiApiKey, 'sk-t••••••••abcd');
    assert.equal(getDecryptedCredential('openaiApiKey', db), 'sk-test-1234567890abcd');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});

test('Campaigns API: CRUD, validation, pagination, 404, and restart persistence', async () => {
  const dbPath = makeTempDbPath('campaigns-api');
  let db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  let { server, baseUrl } = await startTestServer(db);

  try {
    // 1. Validation error on invalid payload
    const badRes = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', agent: 'Priya', concurrency: 999 }),
    });
    assert.equal(badRes.status, 400);

    // 2. Create campaign
    const createRes = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    assert.equal(created.name, 'Whitefield 3BHK Launch');
    assert.equal(created.status, 'scheduled');

    // 3. Update campaign status
    const patchRes = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'running', concurrency: 30 }),
    });
    assert.equal(patchRes.status, 200);
    const updated = (await patchRes.json()).campaign;
    assert.equal(updated.status, 'running');
    assert.equal(updated.concurrency, 30);

    // 4. Restart API + DB and verify persistence
    await new Promise((resolve) => server.close(resolve));
    db.close();

    db = openDatabase(dbPath);
    initDatabase(db, dbPath);
    ({ server, baseUrl } = await startTestServer(db));

    const listRes = await fetch(`${baseUrl}/api/v1/campaigns?status=running`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.total, 1);
    assert.equal(listData.campaigns[0].id, created.id);
    assert.equal(listData.campaigns[0].concurrency, 30);

    // 5. Delete & 404 check
    const delRes = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    const getMissing = await fetch(`${baseUrl}/api/v1/campaigns/${created.id}`);
    assert.equal(getMissing.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
