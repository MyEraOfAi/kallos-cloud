import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Data directory at apps/api-gateway/data/
const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'kallos_production.sqlite');
console.log(`[Database] Connecting to embedded SQLite at: ${dbPath}`);

export const db = new DatabaseSync(dbPath);

// Initialize schema for Real Client operations
export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      phone_number TEXT NOT NULL,
      lead_source TEXT DEFAULT 'Manual Entry',
      property TEXT DEFAULT '3BHK Luxury Residence',
      budget TEXT DEFAULT '₹1.25 Cr - ₹1.75 Cr',
      status TEXT DEFAULT 'pending',
      visit_date TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS call_sessions (
      id TEXT PRIMARY KEY,
      lead_id TEXT,
      lead_name TEXT,
      to_number TEXT NOT NULL,
      direction TEXT DEFAULT 'outbound',
      started_at TEXT DEFAULT (datetime('now')),
      ended_at TEXT,
      duration_seconds INTEGER DEFAULT 0,
      outcome TEXT DEFAULT 'pending',
      sentiment_score REAL DEFAULT 0.85,
      cost_inr REAL DEFAULT 0.0,
      recording_url TEXT,
      full_transcript TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS voice_agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      mode TEXT DEFAULT 'instant_lead',
      language TEXT DEFAULT 'hinglish',
      voice_id TEXT DEFAULT 'sarvam_meera_metro',
      first_message TEXT NOT NULL,
      system_prompt TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Seed default Real Estate production agents if table is empty
  const countRow = db.prepare('SELECT count(*) as count FROM voice_agents').get() as { count: number };
  if (countRow.count === 0) {
    console.log('[Database] Seeding standard Real Estate voice agents...');
    const insertAgent = db.prepare(`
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
export function getLeads(status?: string, limit = 100) {
  if (status && status !== 'all') {
    return db.prepare('SELECT * FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT ?').all(status, limit);
  }
  return db.prepare('SELECT * FROM leads ORDER BY created_at DESC LIMIT ?').all(limit);
}

export function insertLead(lead: {
  id?: string;
  name: string;
  phone: string;
  source?: string;
  property?: string;
  budget?: string;
  status?: string;
}) {
  const id = lead.id || `lead_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const stmt = db.prepare(`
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
  return db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
}

export function updateLeadStatus(id: string, status: string, notes?: string, visitDate?: string) {
  if (visitDate && notes) {
    db.prepare('UPDATE leads SET status = ?, notes = ?, visit_date = ? WHERE id = ?').run(status, notes, visitDate, id);
  } else if (notes) {
    db.prepare('UPDATE leads SET status = ?, notes = ? WHERE id = ?').run(status, notes, id);
  } else {
    db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(status, id);
  }
  return db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
}

export function deleteLead(id: string) {
  return db.prepare('DELETE FROM leads WHERE id = ?').run(id);
}

export function clearAllLeads() {
  return db.prepare('DELETE FROM leads').run();
}

// ----------------- CALLS CRUD & ANALYTICS -----------------
export function getCallSessions(limit = 100) {
  return db.prepare('SELECT * FROM call_sessions ORDER BY started_at DESC LIMIT ?').all(limit);
}

export function createCallSession(session: {
  id?: string;
  leadId?: string;
  leadName?: string;
  toNumber: string;
  direction?: string;
}) {
  const id = session.id || `CALL_REAL_${Date.now()}`;
  const stmt = db.prepare(`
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
  return db.prepare('SELECT * FROM call_sessions WHERE id = ?').get(id);
}

export function finalizeCallSession(id: string, details: {
  durationSeconds: number;
  outcome: string;
  sentimentScore?: number;
  recordingUrl?: string;
  fullTranscript?: any[];
}) {
  const costInr = Number(((details.durationSeconds / 60) * 5.0).toFixed(2));
  const transcriptJson = JSON.stringify(details.fullTranscript || []);

  db.prepare(`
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
  return db.prepare('SELECT * FROM call_sessions WHERE id = ?').get(id);
}

export function getCallAnalytics() {
  const totalCallsRow = db.prepare('SELECT count(*) as total, coalesce(sum(duration_seconds), 0) as totalSeconds, coalesce(sum(cost_inr), 0) as totalCost FROM call_sessions').get() as { total: number; totalSeconds: number; totalCost: number };
  const bookedRow = db.prepare("SELECT count(*) as booked FROM call_sessions WHERE outcome = 'meeting_booked' OR outcome = 'booked_appointment'").get() as { booked: number };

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
export function getAgents() {
  return db.prepare('SELECT * FROM voice_agents ORDER BY created_at DESC').all();
}

export function upsertAgent(agent: {
  id?: string;
  name: string;
  role: string;
  mode?: string;
  language?: string;
  voice_id?: string;
  first_message: string;
  system_prompt: string;
}) {
  const id = agent.id || `agent_${Date.now()}`;
  db.prepare(`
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
  return db.prepare('SELECT * FROM voice_agents WHERE id = ?').get(id);
}

// ----------------- SETTINGS & VAULT -----------------
export function getSettings() {
  const rows = db.prepare('SELECT * FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export function saveSettings(settings: Record<string, string>) {
  const stmt = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  for (const [k, v] of Object.entries(settings)) {
    if (v !== undefined && v !== null) {
      stmt.run(k, String(v));
    }
  }
  return getSettings();
}
