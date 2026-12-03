import type { DatabaseSync } from 'node:sqlite';
import fs from 'fs';

export interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function addColumnIfMissing(db: DatabaseSync, table: string, column: string, definition: string): void {
  if (!hasColumn(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_baseline_indexes_and_tenant_prep',
    up: (db) => {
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

        CREATE TABLE IF NOT EXISTS wallet (
          id TEXT PRIMARY KEY,
          balance_inr REAL DEFAULT 500.0,
          updated_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          desc TEXT NOT NULL,
          amount TEXT NOT NULL,
          status TEXT DEFAULT 'Completed',
          created_at TEXT DEFAULT (datetime('now'))
        );
      `);

      // Non-destructive nullable organization_id prep for future multi-tenancy
      for (const tbl of ['leads', 'call_sessions', 'voice_agents', 'settings', 'wallet', 'transactions']) {
        addColumnIfMissing(db, tbl, 'organization_id', 'TEXT');
      }

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
        CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_call_sessions_started_at ON call_sessions(started_at DESC);
        CREATE INDEX IF NOT EXISTS idx_call_sessions_lead_id ON call_sessions(lead_id);
      `);
    },
  },
  {
    version: 2,
    name: '002_settings_and_encrypted_credentials',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          organization_id TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS encrypted_credentials (
          key TEXT PRIMARY KEY,
          encrypted_value TEXT NOT NULL,
          iv TEXT NOT NULL,
          auth_tag TEXT NOT NULL,
          key_version INTEGER NOT NULL DEFAULT 1,
          masked_preview TEXT NOT NULL,
          organization_id TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_app_settings_org ON app_settings(organization_id);
        CREATE INDEX IF NOT EXISTS idx_encrypted_credentials_org ON encrypted_credentials(organization_id);
      `);

      // Preserve any legacy plain settings rows without dropping data
      db.exec(`
        INSERT OR IGNORE INTO app_settings (key, value, organization_id, updated_at)
        SELECT key, value, organization_id, COALESCE(updated_at, datetime('now'))
        FROM settings;
      `);
    },
  },
  {
    version: 3,
    name: '003_campaigns_persistence',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS campaigns (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          agent_id TEXT REFERENCES voice_agents(id) ON DELETE SET NULL,
          agent_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('running', 'paused', 'completed', 'scheduled')),
          total_leads INTEGER NOT NULL DEFAULT 0 CHECK(total_leads >= 0),
          completed_leads INTEGER NOT NULL DEFAULT 0 CHECK(completed_leads >= 0),
          qualified_leads INTEGER NOT NULL DEFAULT 0 CHECK(qualified_leads >= 0),
          concurrency INTEGER NOT NULL DEFAULT 20 CHECK(concurrency >= 1 AND concurrency <= 200),
          trai_compliant INTEGER NOT NULL DEFAULT 1,
          dnc_scrubbing INTEGER NOT NULL DEFAULT 1,
          organization_id TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
        CREATE INDEX IF NOT EXISTS idx_campaigns_created_at ON campaigns(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_campaigns_org ON campaigns(organization_id);
      `);
    },
  },
];

export function runMigrations(db: DatabaseSync, dbFilePath?: string): { applied: number[] } {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations ORDER BY version ASC').all() as { version: number }[];
  const appliedSet = new Set(appliedRows.map((r) => r.version));
  const pending = MIGRATIONS.filter((m) => !appliedSet.has(m.version));

  // Create a pre-migration backup snapshot if pending migrations exist on an existing file DB
  if (pending.length > 0 && dbFilePath && dbFilePath !== ':memory:' && fs.existsSync(dbFilePath)) {
    const stat = fs.statSync(dbFilePath);
    if (stat.size > 0) {
      const backupPath = `${dbFilePath}.bak-${Date.now()}`;
      fs.copyFileSync(dbFilePath, backupPath);
      console.log(`[Migrations] Created pre-migration backup: ${backupPath}`);
    }
  }

  const applied: number[] = [];
  for (const migration of pending) {
    db.exec('BEGIN IMMEDIATE');
    try {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(migration.version, migration.name);
      db.exec('COMMIT');
      applied.push(migration.version);
      console.log(`[Migrations] Applied v${migration.version}: ${migration.name}`);
    } catch (err) {
      db.exec('ROLLBACK');
      console.error(`[Migrations] Failed v${migration.version} (${migration.name}), rolled back:`, err);
      throw err;
    }
  }

  return { applied };
}
