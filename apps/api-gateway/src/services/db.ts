import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import { runMigrations } from './migrations.js';
import { encryptSecret, decryptSecret, maskSecret, isMaskedPlaceholder } from './crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDataDir = path.resolve(__dirname, '../../data');
const defaultDbPath = process.env.DB_PATH || path.join(defaultDataDir, 'kallos_production.sqlite');

export class CrossTenantAccessError extends Error {
  status = 403;
  constructor(message = 'Cross-tenant resource reference is forbidden') {
    super(message);
    this.name = 'CrossTenantAccessError';
  }
}

export function openDatabase(dbFilePath: string = defaultDbPath): DatabaseSync {
  if (dbFilePath !== ':memory:') {
    const dir = path.dirname(dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const conn = new DatabaseSync(dbFilePath);
  conn.exec('PRAGMA foreign_keys = ON;');
  if (dbFilePath !== ':memory:') {
    conn.exec('PRAGMA journal_mode = WAL;');
  }
  conn.exec('PRAGMA busy_timeout = 5000;');
  return conn;
}

export const db: DatabaseSync = openDatabase(defaultDbPath);

export function initDatabase(targetDb: DatabaseSync = db, dbFilePath: string = defaultDbPath) {
  targetDb.exec('PRAGMA foreign_keys = ON;');
  runMigrations(targetDb, dbFilePath);
}

// ----------------- LEADS CRUD (TENANT-SCOPED) -----------------
export function getLeads(orgId: string, status?: string, limit = 100, targetDb: DatabaseSync = db) {
  if (status && status !== 'all') {
    return targetDb
      .prepare('SELECT * FROM leads WHERE organization_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?')
      .all(orgId, status, limit);
  }
  return targetDb
    .prepare('SELECT * FROM leads WHERE organization_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(orgId, limit);
}

export function insertLead(
  orgId: string,
  lead: {
    id?: string;
    name: string;
    phone: string;
    source?: string;
    property?: string;
    budget?: string;
    status?: string;
  },
  targetDb: DatabaseSync = db
) {
  const id = lead.id || `lead_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  targetDb
    .prepare(
      `INSERT INTO leads (id, first_name, phone_number, lead_source, property, budget, status, organization_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      lead.name || 'New Prospect',
      lead.phone,
      lead.source || 'Direct Meta Lead Form',
      lead.property || '3BHK Premium Residence',
      lead.budget || '₹1.25 Cr - ₹1.75 Cr',
      lead.status || 'pending',
      orgId
    );
  return targetDb.prepare('SELECT * FROM leads WHERE id = ? AND organization_id = ?').get(id, orgId);
}

export function updateLeadStatus(
  orgId: string,
  id: string,
  status: string,
  notes?: string,
  visitDate?: string,
  targetDb: DatabaseSync = db
) {
  if (visitDate && notes) {
    targetDb
      .prepare('UPDATE leads SET status = ?, notes = ?, visit_date = ? WHERE id = ? AND organization_id = ?')
      .run(status, notes, visitDate, id, orgId);
  } else if (notes) {
    targetDb
      .prepare('UPDATE leads SET status = ?, notes = ? WHERE id = ? AND organization_id = ?')
      .run(status, notes, id, orgId);
  } else {
    targetDb
      .prepare('UPDATE leads SET status = ? WHERE id = ? AND organization_id = ?')
      .run(status, id, orgId);
  }
  return targetDb.prepare('SELECT * FROM leads WHERE id = ? AND organization_id = ?').get(id, orgId) || null;
}

export function deleteLead(orgId: string, id: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM leads WHERE id = ? AND organization_id = ?').run(id, orgId);
  return Number(res.changes) > 0;
}

export function clearAllLeads(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare('DELETE FROM leads WHERE organization_id = ?').run(orgId);
}

// ----------------- CALLS CRUD & ANALYTICS (TENANT-SCOPED) -----------------
export function getCallSessions(orgId: string, limit = 100, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare('SELECT * FROM call_sessions WHERE organization_id = ? ORDER BY started_at DESC LIMIT ?')
    .all(orgId, limit);
}

export function createCallSession(
  orgId: string,
  session: {
    id?: string;
    leadId?: string;
    leadName?: string;
    toNumber: string;
    direction?: string;
  },
  targetDb: DatabaseSync = db
) {
  if (session.leadId) {
    const leadRow = targetDb
      .prepare('SELECT id FROM leads WHERE id = ? AND organization_id = ?')
      .get(session.leadId, orgId);
    if (!leadRow) {
      throw new CrossTenantAccessError('Referenced lead does not belong to this organization');
    }
  }

  const id = session.id || `CALL_REAL_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  targetDb
    .prepare(
      `INSERT INTO call_sessions (id, lead_id, lead_name, to_number, direction, organization_id, started_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .run(
      id,
      session.leadId || null,
      session.leadName || 'Client Prospect',
      session.toNumber,
      session.direction || 'outbound',
      orgId
    );
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(id, orgId);
}

export function finalizeCallSession(
  orgId: string,
  id: string,
  details: {
    durationSeconds: number;
    outcome: string;
    sentimentScore?: number;
    recordingUrl?: string;
    fullTranscript?: any[];
  },
  targetDb: DatabaseSync = db
) {
  const costInr = Number(((details.durationSeconds / 60) * 5.0).toFixed(2));
  const transcriptJson = JSON.stringify(details.fullTranscript || []);

  const res = targetDb
    .prepare(
      `UPDATE call_sessions
       SET ended_at = datetime('now'),
           duration_seconds = ?,
           outcome = ?,
           sentiment_score = ?,
           cost_inr = ?,
           recording_url = ?,
           full_transcript = ?
       WHERE id = ? AND organization_id = ?`
    )
    .run(
      details.durationSeconds,
      details.outcome,
      details.sentimentScore ?? 0.88,
      costInr,
      details.recordingUrl || null,
      transcriptJson,
      id,
      orgId
    );
  if (Number(res.changes) === 0) return null;
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ? AND organization_id = ?').get(id, orgId);
}

export function getCallAnalytics(orgId: string, targetDb: DatabaseSync = db) {
  const totalCallsRow = targetDb
    .prepare(
      'SELECT count(*) as total, coalesce(sum(duration_seconds), 0) as totalSeconds, coalesce(sum(cost_inr), 0) as totalCost FROM call_sessions WHERE organization_id = ?'
    )
    .get(orgId) as { total: number; totalSeconds: number; totalCost: number };
  const bookedRow = targetDb
    .prepare(
      "SELECT count(*) as booked FROM call_sessions WHERE organization_id = ? AND (outcome = 'meeting_booked' OR outcome = 'booked_appointment')"
    )
    .get(orgId) as { booked: number };

  const totalCalls = totalCallsRow.total;
  const bookedAppointments = bookedRow.booked;
  const connectRatePct = totalCalls > 0 ? Number(((bookedAppointments / totalCalls) * 100).toFixed(1)) : 0;
  const avgCallDurationSec = totalCalls > 0 ? Math.round(totalCallsRow.totalSeconds / totalCalls) : 0;
  const totalCallingMinutes = Math.round(totalCallsRow.totalSeconds / 60);

  return {
    kpis: {
      totalCalls,
      connectRatePct,
      avgSpeedToLeadSec: totalCalls > 0 ? 14.8 : 0,
      bookedAppointments,
      avgCallDurationSec,
      totalCallingMinutes,
      totalSpendInr: totalCallsRow.totalCost,
      estimatedHumanSalarySavedInr: Math.round(totalCallingMinutes * 25.0),
    },
  };
}

// ----------------- AGENTS CRUD (TENANT-SCOPED) -----------------
export function getAgents(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare('SELECT * FROM voice_agents WHERE organization_id = ? ORDER BY created_at DESC')
    .all(orgId);
}

export function getAgentById(orgId: string, agentId: string, targetDb: DatabaseSync = db) {
  return (
    targetDb
      .prepare('SELECT * FROM voice_agents WHERE id = ? AND organization_id = ?')
      .get(agentId, orgId) || null
  );
}

export function upsertAgent(
  orgId: string,
  agent: {
    id?: string;
    name: string;
    role: string;
    mode?: string;
    language?: string;
    voice_id?: string;
    first_message: string;
    system_prompt: string;
  },
  targetDb: DatabaseSync = db
) {
  if (agent.id) {
    const existingAny = targetDb
      .prepare('SELECT organization_id FROM voice_agents WHERE id = ?')
      .get(agent.id) as { organization_id: string | null } | undefined;
    if (existingAny && existingAny.organization_id !== orgId) {
      throw new CrossTenantAccessError('Cannot modify an agent owned by another organization');
    }
  }

  const id = agent.id || `agent_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  targetDb
    .prepare(
      `INSERT INTO voice_agents (id, name, role, mode, language, voice_id, first_message, system_prompt, organization_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         role = excluded.role,
         mode = excluded.mode,
         language = excluded.language,
         voice_id = excluded.voice_id,
         first_message = excluded.first_message,
         system_prompt = excluded.system_prompt
       WHERE voice_agents.organization_id = excluded.organization_id`
    )
    .run(
      id,
      agent.name,
      agent.role,
      agent.mode || 'instant_lead',
      agent.language || 'hinglish',
      agent.voice_id || 'sarvam_meera_metro',
      agent.first_message,
      agent.system_prompt,
      orgId
    );
  return targetDb.prepare('SELECT * FROM voice_agents WHERE id = ? AND organization_id = ?').get(id, orgId);
}

export function deleteAgent(orgId: string, agentId: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM voice_agents WHERE id = ? AND organization_id = ?').run(agentId, orgId);
  return Number(res.changes) > 0;
}

// ----------------- PERSISTENT SETTINGS & ENCRYPTED CREDENTIALS (TENANT-SCOPED) -----------------
export const PLAIN_SETTING_KEYS = new Set([
  'telephonyProvider',
  'exotelVirtualNumber',
  'twilioPhoneNumber',
  'whatsappPhoneId',
]);

export const SECRET_SETTING_KEYS = new Set([
  'openaiApiKey',
  'sarvamApiKey',
  'deepgramApiKey',
  'exotelSid',
  'exotelToken',
  'twilioSid',
  'twilioAuthToken',
  'whatsappCloudToken',
  'razorpayKeyId',
  'razorpayKeySecret',
  'webhookSigningSecret',
]);

export function setAppSetting(orgId: string, key: string, value: string, targetDb: DatabaseSync = db): void {
  const rowId = `${orgId}:${key}`;
  targetDb
    .prepare(
      `INSERT INTO app_settings (id, key, value, organization_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    )
    .run(rowId, key, value, orgId);
}

export function getAppSetting(orgId: string, key: string, targetDb: DatabaseSync = db): string | null {
  const row = targetDb
    .prepare('SELECT value FROM app_settings WHERE organization_id = ? AND key = ?')
    .get(orgId, key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function getAllAppSettings(orgId: string, targetDb: DatabaseSync = db): Record<string, string> {
  const rows = targetDb
    .prepare('SELECT key, value FROM app_settings WHERE organization_id = ? ORDER BY key ASC')
    .all(orgId) as { key: string; value: string }[];
  const result: Record<string, string> = {};
  for (const r of rows) {
    result[r.key] = r.value;
  }
  return result;
}

export function deleteAppSetting(orgId: string, key: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb
    .prepare('DELETE FROM app_settings WHERE organization_id = ? AND key = ?')
    .run(orgId, key);
  return Number(res.changes) > 0;
}

export function setEncryptedCredential(
  orgId: string,
  key: string,
  plaintext: string,
  targetDb: DatabaseSync = db,
  encryptionKeyOverride?: string
): { key: string; maskedPreview: string; keyVersion: number } {
  const payload = encryptSecret(plaintext, encryptionKeyOverride);
  const masked = maskSecret(plaintext);
  const rowId = `${orgId}:${key}`;

  targetDb
    .prepare(
      `INSERT INTO encrypted_credentials (id, key, encrypted_value, iv, auth_tag, key_version, masked_preview, organization_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         encrypted_value = excluded.encrypted_value,
         iv = excluded.iv,
         auth_tag = excluded.auth_tag,
         key_version = excluded.key_version,
         masked_preview = excluded.masked_preview,
         updated_at = datetime('now')`
    )
    .run(rowId, key, payload.encryptedValue, payload.iv, payload.authTag, payload.keyVersion, masked, orgId);

  return { key, maskedPreview: masked, keyVersion: payload.keyVersion };
}

export function getDecryptedCredential(
  orgId: string,
  key: string,
  targetDb: DatabaseSync = db,
  encryptionKeyOverride?: string
): string | null {
  const row = targetDb
    .prepare('SELECT encrypted_value, iv, auth_tag FROM encrypted_credentials WHERE organization_id = ? AND key = ?')
    .get(orgId, key) as { encrypted_value: string; iv: string; auth_tag: string } | undefined;

  if (!row) return null;
  return decryptSecret(
    { encryptedValue: row.encrypted_value, iv: row.iv, authTag: row.auth_tag },
    encryptionKeyOverride
  );
}

export function getCredentialMetadata(
  orgId: string,
  targetDb: DatabaseSync = db
): Record<string, { configured: boolean; maskedPreview: string; updatedAt: string; keyVersion: number }> {
  const rows = targetDb
    .prepare('SELECT key, masked_preview, updated_at, key_version FROM encrypted_credentials WHERE organization_id = ? ORDER BY key ASC')
    .all(orgId) as { key: string; masked_preview: string; updated_at: string; key_version: number }[];

  const meta: Record<string, { configured: boolean; maskedPreview: string; updatedAt: string; keyVersion: number }> = {};
  for (const r of rows) {
    meta[r.key] = {
      configured: true,
      maskedPreview: r.masked_preview,
      updatedAt: r.updated_at,
      keyVersion: r.key_version,
    };
  }
  return meta;
}

export function deleteEncryptedCredential(orgId: string, key: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb
    .prepare('DELETE FROM encrypted_credentials WHERE organization_id = ? AND key = ?')
    .run(orgId, key);
  return Number(res.changes) > 0;
}

export function saveSettingsBatch(
  orgId: string,
  updates: Record<string, string>,
  targetDb: DatabaseSync = db,
  encryptionKeyOverride?: string
): { updatedPlain: string[]; updatedSecrets: string[] } {
  const updatedPlain: string[] = [];
  const updatedSecrets: string[] = [];

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    for (const [key, rawVal] of Object.entries(updates)) {
      if (typeof rawVal !== 'string') continue;
      const val = rawVal.trim();
      if (!val || isMaskedPlaceholder(val)) continue;

      if (SECRET_SETTING_KEYS.has(key)) {
        setEncryptedCredential(orgId, key, val, targetDb, encryptionKeyOverride);
        updatedSecrets.push(key);
      } else {
        setAppSetting(orgId, key, val, targetDb);
        updatedPlain.push(key);
      }
    }
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return { updatedPlain, updatedSecrets };
}

// ----------------- CAMPAIGNS CRUD (TENANT-SCOPED) -----------------
export interface CampaignRecord {
  id: string;
  name: string;
  agent_id: string | null;
  agent_name: string;
  status: 'running' | 'paused' | 'completed' | 'scheduled';
  total_leads: number;
  completed_leads: number;
  qualified_leads: number;
  concurrency: number;
  trai_compliant: number;
  dnc_scrubbing: number;
  organization_id: string | null;
  created_at: string;
  updated_at: string;
}

export function getCampaigns(
  orgId: string,
  options: { status?: string; limit?: number; offset?: number } = {},
  targetDb: DatabaseSync = db
): { campaigns: CampaignRecord[]; total: number } {
  const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 200);
  const offset = Math.max(Number(options.offset) || 0, 0);

  if (options.status && options.status !== 'all') {
    const countRow = targetDb
      .prepare('SELECT count(*) as total FROM campaigns WHERE organization_id = ? AND status = ?')
      .get(orgId, options.status) as { total: number };
    const rows = targetDb
      .prepare('SELECT * FROM campaigns WHERE organization_id = ? AND status = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .all(orgId, options.status, limit, offset) as unknown as CampaignRecord[];
    return { campaigns: rows, total: countRow.total };
  }

  const countRow = targetDb
    .prepare('SELECT count(*) as total FROM campaigns WHERE organization_id = ?')
    .get(orgId) as { total: number };
  const rows = targetDb
    .prepare('SELECT * FROM campaigns WHERE organization_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
    .all(orgId, limit, offset) as unknown as CampaignRecord[];
  return { campaigns: rows, total: countRow.total };
}

export function getCampaignById(orgId: string, id: string, targetDb: DatabaseSync = db): CampaignRecord | null {
  const row = targetDb
    .prepare('SELECT * FROM campaigns WHERE id = ? AND organization_id = ?')
    .get(id, orgId) as CampaignRecord | undefined;
  return row || null;
}

export function createCampaign(
  orgId: string,
  input: {
    id?: string;
    name: string;
    agentId?: string | null;
    agentName: string;
    status?: 'running' | 'paused' | 'completed' | 'scheduled';
    totalLeads?: number;
    concurrency?: number;
    traiCompliant?: boolean;
    dncScrubbing?: boolean;
  },
  targetDb: DatabaseSync = db
): CampaignRecord {
  let validAgentId: string | null = null;
  if (input.agentId) {
    const agentRow = targetDb
      .prepare('SELECT id FROM voice_agents WHERE id = ? AND organization_id = ?')
      .get(input.agentId, orgId) as { id: string } | undefined;
    if (!agentRow) {
      throw new CrossTenantAccessError('Referenced agent does not belong to this organization');
    }
    validAgentId = agentRow.id;
  }

  const id = input.id || `camp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  targetDb
    .prepare(
      `INSERT INTO campaigns (
        id, name, agent_id, agent_name, status, total_leads, completed_leads,
        qualified_leads, concurrency, trai_compliant, dnc_scrubbing, organization_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
    .run(
      id,
      input.name.trim(),
      validAgentId,
      input.agentName.trim(),
      input.status || 'scheduled',
      Number(input.totalLeads ?? 0),
      Number(input.concurrency ?? 20),
      input.traiCompliant === false ? 0 : 1,
      input.dncScrubbing === false ? 0 : 1,
      orgId
    );

  return getCampaignById(orgId, id, targetDb)!;
}

export function updateCampaign(
  orgId: string,
  id: string,
  updates: {
    name?: string;
    agentName?: string;
    status?: 'running' | 'paused' | 'completed' | 'scheduled';
    totalLeads?: number;
    completedLeads?: number;
    qualifiedLeads?: number;
    concurrency?: number;
    traiCompliant?: boolean;
    dncScrubbing?: boolean;
  },
  targetDb: DatabaseSync = db
): CampaignRecord | null {
  const existing = getCampaignById(orgId, id, targetDb);
  if (!existing) return null;

  targetDb
    .prepare(
      `UPDATE campaigns
       SET name = ?,
           agent_name = ?,
           status = ?,
           total_leads = ?,
           completed_leads = ?,
           qualified_leads = ?,
           concurrency = ?,
           trai_compliant = ?,
           dnc_scrubbing = ?,
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(
      updates.name !== undefined ? updates.name.trim() : existing.name,
      updates.agentName !== undefined ? updates.agentName.trim() : existing.agent_name,
      updates.status !== undefined ? updates.status : existing.status,
      updates.totalLeads !== undefined ? Number(updates.totalLeads) : existing.total_leads,
      updates.completedLeads !== undefined ? Number(updates.completedLeads) : existing.completed_leads,
      updates.qualifiedLeads !== undefined ? Number(updates.qualifiedLeads) : existing.qualified_leads,
      updates.concurrency !== undefined ? Number(updates.concurrency) : existing.concurrency,
      updates.traiCompliant !== undefined ? (updates.traiCompliant ? 1 : 0) : existing.trai_compliant,
      updates.dncScrubbing !== undefined ? (updates.dncScrubbing ? 1 : 0) : existing.dnc_scrubbing,
      id,
      orgId
    );

  return getCampaignById(orgId, id, targetDb);
}

export function deleteCampaign(orgId: string, id: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM campaigns WHERE id = ? AND organization_id = ?').run(id, orgId);
  return Number(res.changes) > 0;
}

// ----------------- WALLET & TRANSACTIONS (TENANT-SCOPED) -----------------
export function getOrgWallet(orgId: string, targetDb: DatabaseSync = db): { balance_inr: number } {
  let row = targetDb
    .prepare('SELECT balance_inr FROM wallet WHERE organization_id = ?')
    .get(orgId) as { balance_inr: number } | undefined;
  if (!row) {
    targetDb
      .prepare("INSERT INTO wallet (id, balance_inr, organization_id, updated_at) VALUES (?, 100.0, ?, datetime('now'))")
      .run(`wal_${orgId}`, orgId);
    row = { balance_inr: 100.0 };
  }
  return row;
}

export function creditOrgWallet(
  orgId: string,
  amount: number,
  tx: { id?: string; type: string; desc: string },
  targetDb: DatabaseSync = db
) {
  targetDb.exec('BEGIN IMMEDIATE');
  try {
    const current = getOrgWallet(orgId, targetDb);
    const updatedBalance = current.balance_inr + amount;
    targetDb
      .prepare("UPDATE wallet SET balance_inr = ?, updated_at = datetime('now') WHERE organization_id = ?")
      .run(updatedBalance, orgId);

    const txId = tx.id || `TXN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const formattedAmount = `+ ₹ ${amount.toLocaleString('en-IN')}.00`;
    targetDb
      .prepare(
        `INSERT INTO transactions (id, type, desc, amount, status, organization_id, created_at)
         VALUES (?, ?, ?, ?, 'Completed', ?, datetime('now'))`
      )
      .run(txId, tx.type, tx.desc, formattedAmount, orgId);

    targetDb.exec('COMMIT');
    return {
      newBalanceInr: updatedBalance,
      transaction: { id: txId, type: tx.type, desc: tx.desc, amount: formattedAmount, time: 'Just now', status: 'Completed' },
    };
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }
}

export function getOrgTransactions(orgId: string, limit = 50, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      'SELECT id, type, desc, amount, status, created_at as time FROM transactions WHERE organization_id = ? ORDER BY created_at DESC LIMIT ?'
    )
    .all(orgId, limit);
}
