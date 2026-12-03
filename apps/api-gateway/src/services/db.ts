import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { runMigrations } from './migrations.js';
import { encryptSecret, decryptSecret, maskSecret, isMaskedPlaceholder } from './crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDataDir = path.resolve(__dirname, '../../data');
const defaultDbPath = process.env.DB_PATH || path.join(defaultDataDir, 'kallos_production.sqlite');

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

  // Seed default Real Estate production agents if table is empty
  const countRow = targetDb.prepare('SELECT count(*) as count FROM voice_agents').get() as { count: number };
  if (countRow.count === 0) {
    const insertAgent = targetDb.prepare(`
      INSERT INTO voice_agents (id, name, role, mode, language, voice_id, first_message, system_prompt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAgent.run(
      'agent_re_priya',
      'Priya Sharma',
      'Real Estate Site Visit Closer',
      'instant_lead',
      'hinglish',
      'sarvam_meera_metro',
      'Namaste! Main Priya baat kar rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke liye enquiry form submit kiya tha?',
      'You are Priya, a courteous and consultative senior sales telecaller for Horizon Residences. Your primary objective is to qualify budget/unit requirements and confirm an in-person physical site walkthrough for Saturday or Sunday at 11:30 AM.'
    );

    insertAgent.run(
      'agent_re_kavya',
      'Kavya Rao',
      'Luxury Villa Tele-Closer',
      'instant_lead',
      'telugu',
      'sarvam_kavya_telugu',
      'Namaskaram andi! Nenu Kavya Fortune Palm Villas nundi call chestunnanu. Kokapet gated community villa brochure kosam query chesaru kada?',
      'You are Kavya, speaking polite conversational Telugu for Fortune Palm Villas Kokapet. Qualify the prospect for 4BHK triplex villas and dispatch the site visit pass with GPS location on WhatsApp.'
    );

    insertAgent.run(
      'agent_re_vikram',
      'Vikram Malhotra',
      'Post-Visit Followup Specialist',
      'bulk_campaign',
      'hindi',
      'sarvam_arun_urban',
      'Namaste ji, main Vikram baat kar raha hoon Horizon Heights sales desk se. Aapne kal humare sample flat ka walkthrough kiya tha, builder price freeze offer ke baare mein quick update dena tha.',
      'You are Vikram from Horizon Heights. Follow up on the yesterday visit, address pricing and parking queries, and book a final token advance meeting with the sales director.'
    );
  }
}

// ----------------- LEADS CRUD -----------------
export function getLeads(status?: string, limit = 100, targetDb: DatabaseSync = db) {
  if (status && status !== 'all') {
    return targetDb.prepare('SELECT * FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT ?').all(status, limit);
  }
  return targetDb.prepare('SELECT * FROM leads ORDER BY created_at DESC LIMIT ?').all(limit);
}

export function insertLead(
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
  const stmt = targetDb.prepare(`
    INSERT INTO leads (id, first_name, phone_number, lead_source, property, budget, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    id,
    lead.name || 'New Prospect',
    lead.phone,
    lead.source || 'Direct Meta Lead Form',
    lead.property || '3BHK Premium Residence',
    lead.budget || '₹1.25 Cr - ₹1.75 Cr',
    lead.status || 'pending'
  );
  return targetDb.prepare('SELECT * FROM leads WHERE id = ?').get(id);
}

export function updateLeadStatus(id: string, status: string, notes?: string, visitDate?: string, targetDb: DatabaseSync = db) {
  if (visitDate && notes) {
    targetDb.prepare('UPDATE leads SET status = ?, notes = ?, visit_date = ? WHERE id = ?').run(status, notes, visitDate, id);
  } else if (notes) {
    targetDb.prepare('UPDATE leads SET status = ?, notes = ? WHERE id = ?').run(status, notes, id);
  } else {
    targetDb.prepare('UPDATE leads SET status = ? WHERE id = ?').run(status, id);
  }
  return targetDb.prepare('SELECT * FROM leads WHERE id = ?').get(id);
}

export function deleteLead(id: string, targetDb: DatabaseSync = db) {
  return targetDb.prepare('DELETE FROM leads WHERE id = ?').run(id);
}

export function clearAllLeads(targetDb: DatabaseSync = db) {
  return targetDb.prepare('DELETE FROM leads').run();
}

// ----------------- CALLS CRUD & ANALYTICS -----------------
export function getCallSessions(limit = 100, targetDb: DatabaseSync = db) {
  return targetDb.prepare('SELECT * FROM call_sessions ORDER BY started_at DESC LIMIT ?').all(limit);
}

export function createCallSession(
  session: {
    id?: string;
    leadId?: string;
    leadName?: string;
    toNumber: string;
    direction?: string;
  },
  targetDb: DatabaseSync = db
) {
  const id = session.id || `CALL_REAL_${Date.now()}`;
  const stmt = targetDb.prepare(`
    INSERT INTO call_sessions (id, lead_id, lead_name, to_number, direction, started_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `);
  stmt.run(
    id,
    session.leadId || null,
    session.leadName || 'Client Prospect',
    session.toNumber,
    session.direction || 'outbound'
  );
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ?').get(id);
}

export function finalizeCallSession(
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

  targetDb.prepare(`
    UPDATE call_sessions
    SET ended_at = datetime('now'),
        duration_seconds = ?,
        outcome = ?,
        sentiment_score = ?,
        cost_inr = ?,
        recording_url = ?,
        full_transcript = ?
    WHERE id = ?
  `).run(
    details.durationSeconds,
    details.outcome,
    details.sentimentScore ?? 0.88,
    costInr,
    details.recordingUrl || null,
    transcriptJson,
    id
  );
  return targetDb.prepare('SELECT * FROM call_sessions WHERE id = ?').get(id);
}

export function getCallAnalytics(targetDb: DatabaseSync = db) {
  const totalCallsRow = targetDb.prepare('SELECT count(*) as total, coalesce(sum(duration_seconds), 0) as totalSeconds, coalesce(sum(cost_inr), 0) as totalCost FROM call_sessions').get() as { total: number; totalSeconds: number; totalCost: number };
  const bookedRow = targetDb.prepare("SELECT count(*) as booked FROM call_sessions WHERE outcome = 'meeting_booked' OR outcome = 'booked_appointment'").get() as { booked: number };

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
      estimatedHumanSalarySavedInr: Math.round(totalCallingMinutes * 25.0)
    }
  };
}

// ----------------- AGENTS CRUD -----------------
export function getAgents(targetDb: DatabaseSync = db) {
  return targetDb.prepare('SELECT * FROM voice_agents ORDER BY created_at DESC').all();
}

export function upsertAgent(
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
  const id = agent.id || `agent_${Date.now()}`;
  targetDb.prepare(`
    INSERT INTO voice_agents (id, name, role, mode, language, voice_id, first_message, system_prompt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      role = excluded.role,
      mode = excluded.mode,
      language = excluded.language,
      voice_id = excluded.voice_id,
      first_message = excluded.first_message,
      system_prompt = excluded.system_prompt
  `).run(
    id,
    agent.name,
    agent.role,
    agent.mode || 'instant_lead',
    agent.language || 'hinglish',
    agent.voice_id || 'sarvam_meera_metro',
    agent.first_message,
    agent.system_prompt
  );
  return targetDb.prepare('SELECT * FROM voice_agents WHERE id = ?').get(id);
}

// ----------------- PERSISTENT SETTINGS & ENCRYPTED CREDENTIALS -----------------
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

export function setAppSetting(key: string, value: string, targetDb: DatabaseSync = db): void {
  targetDb.prepare(`
    INSERT INTO app_settings (key, value, created_at, updated_at)
    VALUES (?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

export function getAppSetting(key: string, targetDb: DatabaseSync = db): string | null {
  const row = targetDb.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function getAllAppSettings(targetDb: DatabaseSync = db): Record<string, string> {
  const rows = targetDb.prepare('SELECT key, value FROM app_settings ORDER BY key ASC').all() as { key: string; value: string }[];
  const result: Record<string, string> = {};
  for (const r of rows) {
    result[r.key] = r.value;
  }
  return result;
}

export function deleteAppSetting(key: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM app_settings WHERE key = ?').run(key);
  return Number(res.changes) > 0;
}

export function setEncryptedCredential(
  key: string,
  plaintext: string,
  targetDb: DatabaseSync = db,
  encryptionKeyOverride?: string
): { key: string; maskedPreview: string; keyVersion: number } {
  const payload = encryptSecret(plaintext, encryptionKeyOverride);
  const masked = maskSecret(plaintext);

  targetDb.prepare(`
    INSERT INTO encrypted_credentials (key, encrypted_value, iv, auth_tag, key_version, masked_preview, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(key) DO UPDATE SET
      encrypted_value = excluded.encrypted_value,
      iv = excluded.iv,
      auth_tag = excluded.auth_tag,
      key_version = excluded.key_version,
      masked_preview = excluded.masked_preview,
      updated_at = datetime('now')
  `).run(key, payload.encryptedValue, payload.iv, payload.authTag, payload.keyVersion, masked);

  return { key, maskedPreview: masked, keyVersion: payload.keyVersion };
}

export function getDecryptedCredential(
  key: string,
  targetDb: DatabaseSync = db,
  encryptionKeyOverride?: string
): string | null {
  const row = targetDb.prepare(
    'SELECT encrypted_value, iv, auth_tag FROM encrypted_credentials WHERE key = ?'
  ).get(key) as { encrypted_value: string; iv: string; auth_tag: string } | undefined;

  if (!row) return null;
  return decryptSecret(
    { encryptedValue: row.encrypted_value, iv: row.iv, authTag: row.auth_tag },
    encryptionKeyOverride
  );
}

export function getCredentialMetadata(
  targetDb: DatabaseSync = db
): Record<string, { configured: boolean; maskedPreview: string; updatedAt: string; keyVersion: number }> {
  const rows = targetDb.prepare(
    'SELECT key, masked_preview, updated_at, key_version FROM encrypted_credentials ORDER BY key ASC'
  ).all() as { key: string; masked_preview: string; updated_at: string; key_version: number }[];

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

export function deleteEncryptedCredential(key: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM encrypted_credentials WHERE key = ?').run(key);
  return Number(res.changes) > 0;
}

export function saveSettingsBatch(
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
        setEncryptedCredential(key, val, targetDb, encryptionKeyOverride);
        updatedSecrets.push(key);
      } else {
        setAppSetting(key, val, targetDb);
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

// ----------------- CAMPAIGNS CRUD -----------------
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
  options: { status?: string; limit?: number; offset?: number } = {},
  targetDb: DatabaseSync = db
): { campaigns: CampaignRecord[]; total: number } {
  const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 200);
  const offset = Math.max(Number(options.offset) || 0, 0);

  if (options.status && options.status !== 'all') {
    const countRow = targetDb.prepare('SELECT count(*) as total FROM campaigns WHERE status = ?').get(options.status) as { total: number };
    const rows = targetDb.prepare(
      'SELECT * FROM campaigns WHERE status = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
    ).all(options.status, limit, offset) as unknown as CampaignRecord[];
    return { campaigns: rows, total: countRow.total };
  }

  const countRow = targetDb.prepare('SELECT count(*) as total FROM campaigns').get() as { total: number };
  const rows = targetDb.prepare(
    'SELECT * FROM campaigns ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(limit, offset) as unknown as CampaignRecord[];
  return { campaigns: rows, total: countRow.total };
}

export function getCampaignById(id: string, targetDb: DatabaseSync = db): CampaignRecord | null {
  const row = targetDb.prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as CampaignRecord | undefined;
  return row || null;
}

export function createCampaign(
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
  const id = input.id || `camp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const validAgentId = input.agentId
    ? (targetDb.prepare('SELECT id FROM voice_agents WHERE id = ?').get(input.agentId) as { id: string } | undefined)?.id ?? null
    : null;

  targetDb.prepare(`
    INSERT INTO campaigns (
      id, name, agent_id, agent_name, status, total_leads, completed_leads,
      qualified_leads, concurrency, trai_compliant, dnc_scrubbing, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, datetime('now'), datetime('now'))
  `).run(
    id,
    input.name.trim(),
    validAgentId,
    input.agentName.trim(),
    input.status || 'scheduled',
    Number(input.totalLeads ?? 0),
    Number(input.concurrency ?? 20),
    input.traiCompliant === false ? 0 : 1,
    input.dncScrubbing === false ? 0 : 1
  );

  return getCampaignById(id, targetDb)!;
}

export function updateCampaign(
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
  const existing = getCampaignById(id, targetDb);
  if (!existing) return null;

  targetDb.prepare(`
    UPDATE campaigns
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
    WHERE id = ?
  `).run(
    updates.name !== undefined ? updates.name.trim() : existing.name,
    updates.agentName !== undefined ? updates.agentName.trim() : existing.agent_name,
    updates.status !== undefined ? updates.status : existing.status,
    updates.totalLeads !== undefined ? Number(updates.totalLeads) : existing.total_leads,
    updates.completedLeads !== undefined ? Number(updates.completedLeads) : existing.completed_leads,
    updates.qualifiedLeads !== undefined ? Number(updates.qualifiedLeads) : existing.qualified_leads,
    updates.concurrency !== undefined ? Number(updates.concurrency) : existing.concurrency,
    updates.traiCompliant !== undefined ? (updates.traiCompliant ? 1 : 0) : existing.trai_compliant,
    updates.dncScrubbing !== undefined ? (updates.dncScrubbing ? 1 : 0) : existing.dnc_scrubbing,
    id
  );

  return getCampaignById(id, targetDb);
}

export function deleteCampaign(id: string, targetDb: DatabaseSync = db): boolean {
  const res = targetDb.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}
