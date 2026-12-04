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
  {
    version: 4,
    name: '004_multi_tenant_organizations_and_isolation',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS organizations (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          owner_user_id TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS organization_members (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL CHECK(role IN ('OWNER', 'ADMIN', 'OPERATOR', 'VIEWER')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, user_id)
        );

        CREATE TABLE IF NOT EXISTS organization_invitations (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          email TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('ADMIN', 'OPERATOR', 'VIEWER')),
          token_hash TEXT UNIQUE NOT NULL,
          invited_by_user_id TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS ownership_audit_logs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          table_name TEXT NOT NULL,
          record_count INTEGER NOT NULL DEFAULT 0,
          performed_by_user_id TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);
        CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id);
        CREATE INDEX IF NOT EXISTS idx_org_invites_org ON organization_invitations(organization_id);
        CREATE INDEX IF NOT EXISTS idx_leads_org ON leads(organization_id);
        CREATE INDEX IF NOT EXISTS idx_call_sessions_org ON call_sessions(organization_id);
        CREATE INDEX IF NOT EXISTS idx_voice_agents_org ON voice_agents(organization_id);
        CREATE INDEX IF NOT EXISTS idx_wallet_org ON wallet(organization_id);
        CREATE INDEX IF NOT EXISTS idx_transactions_org ON transactions(organization_id);
      `);

      // Rebuild app_settings with tenant-scoped composite uniqueness, preserving all legacy rows
      db.exec(`
        CREATE TABLE app_settings_v4 (
          id TEXT PRIMARY KEY,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          organization_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO app_settings_v4 (id, key, value, organization_id, created_at, updated_at)
        SELECT COALESCE(organization_id, '__legacy__') || ':' || key, key, value, organization_id, created_at, updated_at
        FROM app_settings;
        DROP TABLE app_settings;
        ALTER TABLE app_settings_v4 RENAME TO app_settings;
        CREATE UNIQUE INDEX idx_app_settings_org_key ON app_settings(COALESCE(organization_id, '__legacy__'), key);
      `);

      // Rebuild encrypted_credentials with tenant-scoped composite uniqueness, preserving all legacy rows
      db.exec(`
        CREATE TABLE encrypted_credentials_v4 (
          id TEXT PRIMARY KEY,
          key TEXT NOT NULL,
          encrypted_value TEXT NOT NULL,
          iv TEXT NOT NULL,
          auth_tag TEXT NOT NULL,
          key_version INTEGER NOT NULL DEFAULT 1,
          masked_preview TEXT NOT NULL,
          organization_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO encrypted_credentials_v4 (id, key, encrypted_value, iv, auth_tag, key_version, masked_preview, organization_id, created_at, updated_at)
        SELECT COALESCE(organization_id, '__legacy__') || ':' || key, key, encrypted_value, iv, auth_tag, key_version, masked_preview, organization_id, created_at, updated_at
        FROM encrypted_credentials;
        DROP TABLE encrypted_credentials;
        ALTER TABLE encrypted_credentials_v4 RENAME TO encrypted_credentials;
        CREATE UNIQUE INDEX idx_encrypted_credentials_org_key ON encrypted_credentials(COALESCE(organization_id, '__legacy__'), key);
      `);
    },
  },
  {
    version: 5,
    name: '005_pstn_telephony_lifecycle_and_compliance',
    up: (db) => {
      // Preserve existing call_sessions data and add PSTN lifecycle columns
      addColumnIfMissing(db, 'call_sessions', 'campaign_id', 'TEXT REFERENCES campaigns(id) ON DELETE SET NULL');
      addColumnIfMissing(db, 'call_sessions', 'agent_id', 'TEXT REFERENCES voice_agents(id) ON DELETE SET NULL');
      addColumnIfMissing(db, 'call_sessions', 'provider', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'provider_call_id', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'from_number', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'status', "TEXT DEFAULT 'queued'");
      addColumnIfMissing(db, 'call_sessions', 'failure_reason', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'answer_timestamp', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'idempotency_key', 'TEXT');
      addColumnIfMissing(db, 'call_sessions', 'provider_metadata', "TEXT DEFAULT '{}'");
      addColumnIfMissing(db, 'call_sessions', 'estimated_cost_inr', 'REAL DEFAULT 0');
      addColumnIfMissing(db, 'call_sessions', 'provider_cost_inr', 'REAL');
      addColumnIfMissing(db, 'call_sessions', 'billing_status', "TEXT DEFAULT 'pending'");

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_call_sessions_campaign ON call_sessions(campaign_id);
        CREATE INDEX IF NOT EXISTS idx_call_sessions_provider_cid ON call_sessions(provider_call_id);
        CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_call_sessions_org_idem
          ON call_sessions(organization_id, idempotency_key)
          WHERE idempotency_key IS NOT NULL;

        CREATE TABLE IF NOT EXISTS webhook_events (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL,
          event_key TEXT UNIQUE NOT NULL,
          call_id TEXT REFERENCES call_sessions(id) ON DELETE SET NULL,
          organization_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processed', 'failed', 'ignored')),
          error_message TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          processed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS dnc_suppression (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          phone_number TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT 'opt_out',
          source TEXT NOT NULL DEFAULT 'manual',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, phone_number)
        );

        CREATE TABLE IF NOT EXISTS consent_records (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
          phone_number TEXT NOT NULL,
          consent_source TEXT NOT NULL,
          consent_purpose TEXT NOT NULL DEFAULT 'telecalling',
          consented_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS campaign_jobs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
          lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
          agent_id TEXT REFERENCES voice_agents(id) ON DELETE SET NULL,
          status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued', 'processing', 'completed', 'failed', 'cancelled', 'suppressed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 3,
          next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_error TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(campaign_id, lead_id)
        );

        CREATE TABLE IF NOT EXISTS usage_ledger (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          call_id TEXT UNIQUE NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
          provider TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          estimated_cost_inr REAL NOT NULL DEFAULT 0,
          provider_cost_inr REAL,
          final_cost_inr REAL NOT NULL DEFAULT 0,
          currency TEXT NOT NULL DEFAULT 'INR',
          billing_status TEXT NOT NULL DEFAULT 'settled' CHECK(billing_status IN ('pending', 'settled', 'failed')),
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_webhook_events_status ON webhook_events(status);
        CREATE INDEX IF NOT EXISTS idx_dnc_org_phone ON dnc_suppression(organization_id, phone_number);
        CREATE INDEX IF NOT EXISTS idx_campaign_jobs_camp_status ON campaign_jobs(campaign_id, status);
        CREATE INDEX IF NOT EXISTS idx_usage_ledger_org ON usage_ledger(organization_id);
      `);
    },
  },
  {
    version: 6,
    name: '006_knowledge_bases_and_hybrid_rag',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS knowledge_bases (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          embedding_model TEXT NOT NULL DEFAULT 'local-ngram-256',
          embedding_dimensions INTEGER NOT NULL DEFAULT 256,
          status TEXT NOT NULL DEFAULT 'ready' CHECK(status IN ('ready', 'indexing', 'error')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS knowledge_sources (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
          source_type TEXT NOT NULL CHECK(source_type IN ('file', 'url', 'text', 'faq')),
          source_name TEXT NOT NULL,
          original_filename TEXT,
          source_url TEXT,
          mime_type TEXT,
          file_hash TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          raw_content TEXT NOT NULL DEFAULT '',
          processing_status TEXT NOT NULL DEFAULT 'queued' CHECK(processing_status IN ('queued', 'processing', 'ready', 'failed')),
          error_message TEXT,
          chunk_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(knowledge_base_id, file_hash)
        );

        CREATE TABLE IF NOT EXISTS document_chunks (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
          source_id TEXT NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
          chunk_index INTEGER NOT NULL,
          section_title TEXT NOT NULL DEFAULT '',
          page_number INTEGER,
          content TEXT NOT NULL,
          content_hash TEXT NOT NULL,
          token_count INTEGER NOT NULL DEFAULT 0,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
          chunk_id UNINDEXED,
          organization_id UNINDEXED,
          knowledge_base_id UNINDEXED,
          source_id UNINDEXED,
          section_title,
          content
        );

        CREATE TABLE IF NOT EXISTS document_embeddings (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
          chunk_id TEXT UNIQUE NOT NULL REFERENCES document_chunks(id) ON DELETE CASCADE,
          embedding_model TEXT NOT NULL,
          embedding_dimensions INTEGER NOT NULL,
          embedding_vector TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS agent_knowledge_bases (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          agent_id TEXT NOT NULL REFERENCES voice_agents(id) ON DELETE CASCADE,
          knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
          top_k INTEGER NOT NULL DEFAULT 4,
          min_score REAL NOT NULL DEFAULT 0.01,
          grounding_mode TEXT NOT NULL DEFAULT 'strict' CHECK(grounding_mode IN ('strict', 'balanced')),
          fallback_message TEXT NOT NULL DEFAULT 'I do not have verified information on that right now. Let me have our specialist follow up with you.',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(agent_id, knowledge_base_id)
        );

        CREATE TABLE IF NOT EXISTS ingestion_jobs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
          source_id TEXT NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
          status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued', 'processing', 'ready', 'failed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          duration_ms INTEGER,
          error_message TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_kb_org ON knowledge_bases(organization_id);
        CREATE INDEX IF NOT EXISTS idx_kb_sources_kb ON knowledge_sources(knowledge_base_id, organization_id);
        CREATE INDEX IF NOT EXISTS idx_doc_chunks_kb ON document_chunks(knowledge_base_id, organization_id);
        CREATE INDEX IF NOT EXISTS idx_doc_chunks_src ON document_chunks(source_id);
        CREATE INDEX IF NOT EXISTS idx_doc_emb_kb ON document_embeddings(knowledge_base_id, organization_id);
        CREATE INDEX IF NOT EXISTS idx_agent_kb_agent ON agent_knowledge_bases(agent_id, organization_id);
        CREATE INDEX IF NOT EXISTS idx_ing_jobs_kb ON ingestion_jobs(knowledge_base_id, status);
      `);
    },
  },
  {
    version: 7,
    name: '007_caller_memory_and_intelligence',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS customers (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
          primary_contact_reference TEXT,
          display_name TEXT NOT NULL DEFAULT 'Caller',
          preferred_language TEXT DEFAULT 'hinglish',
          identity_status TEXT NOT NULL DEFAULT 'unverified_caller_id'
            CHECK(identity_status IN ('unverified_caller_id', 'otp_verified', 'agent_verified', 'crm_verified')),
          memory_enabled INTEGER NOT NULL DEFAULT 1,
          merged_into_customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          last_interaction_at TEXT,
          total_interactions INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS customer_identifiers (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          identifier_type TEXT NOT NULL CHECK(identifier_type IN ('phone', 'email', 'crm_id')),
          encrypted_identifier TEXT NOT NULL,
          masked_identifier TEXT NOT NULL,
          keyed_fingerprint TEXT NOT NULL,
          verification_status TEXT NOT NULL DEFAULT 'unverified_caller_id'
            CHECK(verification_status IN ('unverified_caller_id', 'otp_verified', 'agent_verified', 'crm_verified')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, identifier_type, keyed_fingerprint)
        );

        CREATE TABLE IF NOT EXISTS customer_memories (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          memory_type TEXT NOT NULL
            CHECK(memory_type IN ('preference', 'product_interest', 'confirmed_fact', 'previous_request', 'support_issue', 'follow_up_commitment')),
          memory_content TEXT NOT NULL,
          normalized_value TEXT NOT NULL,
          source_call_id TEXT REFERENCES call_sessions(id) ON DELETE SET NULL,
          source_reference TEXT,
          confidence REAL NOT NULL DEFAULT 0.8,
          evidence_status TEXT NOT NULL DEFAULT 'explicit_statement'
            CHECK(evidence_status IN ('explicit_statement', 'indirect_suggestion', 'ai_inference', 'unverified', 'user_corrected', 'disputed')),
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          expires_at TEXT
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS customer_memories_fts USING fts5(
          memory_id UNINDEXED,
          organization_id UNINDEXED,
          customer_id UNINDEXED,
          memory_content,
          normalized_value
        );

        CREATE TABLE IF NOT EXISTS conversation_summaries (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          call_session_id TEXT UNIQUE NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
          summary TEXT NOT NULL,
          unresolved_issues_json TEXT NOT NULL DEFAULT '[]',
          commitments_json TEXT NOT NULL DEFAULT '[]',
          call_outcome TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS customer_actions (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          call_session_id TEXT REFERENCES call_sessions(id) ON DELETE SET NULL,
          action_type TEXT NOT NULL
            CHECK(action_type IN ('callback_requested', 'quotation_promised', 'support_unresolved', 'info_requested', 'follow_up_required')),
          action_description TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'completed', 'cancelled')),
          assigned_to TEXT,
          due_at TEXT,
          reminder_metadata_json TEXT DEFAULT '{}',
          completed_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS memory_consents (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          consent_type TEXT NOT NULL CHECK(consent_type IN ('recording', 'transcription', 'ai_processing', 'persistent_memory')),
          consent_status TEXT NOT NULL CHECK(consent_status IN ('granted', 'denied', 'withdrawn')),
          consent_source TEXT NOT NULL,
          granted_at TEXT,
          withdrawn_at TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, customer_id, consent_type)
        );

        CREATE TABLE IF NOT EXISTS memory_retention_policies (
          organization_id TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
          retention_days INTEGER NOT NULL DEFAULT 180,
          auto_delete_on_withdrawal INTEGER NOT NULL DEFAULT 1,
          legal_hold INTEGER NOT NULL DEFAULT 0,
          legal_hold_reason TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS memory_audit_logs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          actor_type TEXT NOT NULL,
          actor_id TEXT,
          reason TEXT,
          details_json TEXT DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS memory_extraction_jobs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          call_session_id TEXT UNIQUE NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'processing', 'completed', 'failed', 'skipped_no_consent')),
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 3,
          last_error TEXT,
          result_summary_id TEXT,
          memories_created INTEGER NOT NULL DEFAULT 0,
          actions_created INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          completed_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_customers_org ON customers(organization_id, updated_at);
        CREATE INDEX IF NOT EXISTS idx_customers_lead ON customers(lead_id);
        CREATE INDEX IF NOT EXISTS idx_cust_ident_lookup ON customer_identifiers(organization_id, identifier_type, keyed_fingerprint);
        CREATE INDEX IF NOT EXISTS idx_cust_mem_active ON customer_memories(organization_id, customer_id, is_active);
        CREATE INDEX IF NOT EXISTS idx_conv_sum_cust ON conversation_summaries(organization_id, customer_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_cust_actions_status ON customer_actions(organization_id, customer_id, status);
        CREATE INDEX IF NOT EXISTS idx_mem_jobs_status ON memory_extraction_jobs(status, created_at);
        CREATE INDEX IF NOT EXISTS idx_mem_audit_org ON memory_audit_logs(organization_id, customer_id, created_at);
      `);
    },
  },
  {
    version: 8,
    name: '008_calendar_scheduling_and_appointments',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS calendar_connections (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          provider TEXT NOT NULL CHECK(provider IN ('google', 'calcom')),
          account_label TEXT,
          provider_account_id TEXT,
          selected_calendar_id TEXT,
          selected_calendar_name TEXT,
          scopes_json TEXT NOT NULL DEFAULT '[]',
          encrypted_access_token TEXT NOT NULL,
          encrypted_refresh_token TEXT,
          token_expires_at TEXT,
          status TEXT NOT NULL DEFAULT 'connected'
            CHECK(status IN ('connected', 'expired', 'revoked', 'error', 'disconnected')),
          last_error TEXT,
          watch_channel_id TEXT,
          watch_channel_token TEXT,
          watch_expires_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS scheduling_policies (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          name TEXT NOT NULL DEFAULT 'Default Policy',
          timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
          working_hours_json TEXT NOT NULL DEFAULT '{"mon":[["09:00","18:00"]],"tue":[["09:00","18:00"]],"wed":[["09:00","18:00"]],"thu":[["09:00","18:00"]],"fri":[["09:00","18:00"]],"sat":[["10:00","16:00"]],"sun":[]}',
          min_notice_minutes INTEGER NOT NULL DEFAULT 60,
          max_horizon_days INTEGER NOT NULL DEFAULT 30,
          buffer_before_minutes INTEGER NOT NULL DEFAULT 0,
          buffer_after_minutes INTEGER NOT NULL DEFAULT 15,
          cancellation_cutoff_minutes INTEGER NOT NULL DEFAULT 120,
          reschedule_cutoff_minutes INTEGER NOT NULL DEFAULT 120,
          is_default INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS appointment_types (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          duration_minutes INTEGER NOT NULL DEFAULT 30,
          description TEXT,
          location_type TEXT NOT NULL DEFAULT 'video' CHECK(location_type IN ('video', 'phone', 'in_person')),
          policy_id TEXT REFERENCES scheduling_policies(id) ON DELETE SET NULL,
          provider_event_type_id TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, slug)
        );

        CREATE TABLE IF NOT EXISTS appointments (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
          agent_id TEXT REFERENCES voice_agents(id) ON DELETE SET NULL,
          call_session_id TEXT REFERENCES call_sessions(id) ON DELETE SET NULL,
          connection_id TEXT REFERENCES calendar_connections(id) ON DELETE SET NULL,
          appointment_type_id TEXT REFERENCES appointment_types(id) ON DELETE SET NULL,
          customer_action_id TEXT REFERENCES customer_actions(id) ON DELETE SET NULL,
          provider TEXT NOT NULL CHECK(provider IN ('google', 'calcom', 'local')),
          provider_booking_id TEXT,
          provider_event_id TEXT,
          title TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT,
          customer_email TEXT,
          start_utc TEXT NOT NULL,
          end_utc TEXT NOT NULL,
          timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'confirmed', 'reschedule_pending', 'cancelled', 'completed', 'no_show', 'failed')),
          idempotency_key TEXT,
          join_url TEXT,
          cancellation_reason TEXT,
          notes TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, idempotency_key)
        );

        CREATE TABLE IF NOT EXISTS appointment_events (
          id TEXT PRIMARY KEY,
          appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL,
          previous_status TEXT,
          new_status TEXT NOT NULL,
          source TEXT NOT NULL,
          actor TEXT,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS scheduling_webhook_events (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL CHECK(provider IN ('google', 'calcom')),
          provider_event_id TEXT NOT NULL,
          organization_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL,
          payload_hash TEXT NOT NULL,
          processing_status TEXT NOT NULL DEFAULT 'pending'
            CHECK(processing_status IN ('pending', 'processed', 'failed', 'ignored')),
          failure_reason TEXT,
          received_at TEXT NOT NULL DEFAULT (datetime('now')),
          processed_at TEXT,
          UNIQUE(provider, provider_event_id)
        );

        CREATE TABLE IF NOT EXISTS scheduling_jobs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          job_type TEXT NOT NULL
            CHECK(job_type IN ('token_refresh', 'appointment_confirmation', 'reminder_schedule', 'provider_sync', 'webhook_process', 'reconcile_pending', 'cleanup_expired')),
          payload_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'failed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 4,
          scheduled_at TEXT NOT NULL DEFAULT (datetime('now')),
          locked_at TEXT,
          last_error TEXT,
          idempotency_key TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, idempotency_key)
        );

        CREATE INDEX IF NOT EXISTS idx_cal_conn_org ON calendar_connections(organization_id, provider, status);
        CREATE INDEX IF NOT EXISTS idx_cal_conn_watch ON calendar_connections(watch_channel_id);
        CREATE INDEX IF NOT EXISTS idx_sched_pol_org ON scheduling_policies(organization_id, is_default);
        CREATE INDEX IF NOT EXISTS idx_appt_types_org ON appointment_types(organization_id, is_active);
        CREATE INDEX IF NOT EXISTS idx_appts_org_time ON appointments(organization_id, start_utc, end_utc, status);
        CREATE INDEX IF NOT EXISTS idx_appts_cust ON appointments(organization_id, customer_id);
        CREATE INDEX IF NOT EXISTS idx_appts_prov ON appointments(provider, provider_booking_id);
        CREATE INDEX IF NOT EXISTS idx_appt_events_appt ON appointment_events(appointment_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_sched_jobs_run ON scheduling_jobs(status, scheduled_at);
      `);
    },
  },
  {
    version: 9,
    name: '009_billing_subscriptions_and_entitlements',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS billing_plans (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          active INTEGER NOT NULL DEFAULT 1,
          display_order INTEGER NOT NULL DEFAULT 0,
          default_entitlements_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_prices (
          id TEXT PRIMARY KEY,
          plan_id TEXT NOT NULL REFERENCES billing_plans(id) ON DELETE CASCADE,
          amount_minor INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          billing_interval TEXT NOT NULL CHECK(billing_interval IN ('month', 'year', 'one_time')),
          interval_count INTEGER NOT NULL DEFAULT 1,
          provider TEXT NOT NULL DEFAULT 'razorpay',
          provider_plan_id TEXT,
          effective_from TEXT NOT NULL DEFAULT (datetime('now')),
          effective_until TEXT,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_customers (
          id TEXT PRIMARY KEY,
          organization_id TEXT UNIQUE NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          provider TEXT NOT NULL DEFAULT 'razorpay',
          provider_customer_id TEXT,
          billing_name TEXT,
          billing_email TEXT,
          billing_phone TEXT,
          billing_address TEXT,
          tax_identifier TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS organization_subscriptions (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          plan_id TEXT NOT NULL REFERENCES billing_plans(id),
          price_id TEXT NOT NULL REFERENCES billing_prices(id),
          provider TEXT NOT NULL DEFAULT 'razorpay',
          provider_customer_id TEXT,
          provider_subscription_id TEXT UNIQUE,
          status TEXT NOT NULL DEFAULT 'trialing'
            CHECK(status IN ('trialing', 'active', 'past_due', 'halted', 'paused', 'cancelled', 'expired', 'incomplete', 'pending')),
          billing_interval TEXT NOT NULL DEFAULT 'month',
          currency TEXT NOT NULL DEFAULT 'INR',
          amount_minor INTEGER NOT NULL DEFAULT 0,
          current_period_start TEXT NOT NULL DEFAULT (datetime('now')),
          current_period_end TEXT NOT NULL,
          trial_start TEXT,
          trial_end TEXT,
          next_billing_at TEXT,
          cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
          cancelled_at TEXT,
          grace_period_end TEXT,
          pending_plan_id TEXT REFERENCES billing_plans(id),
          pending_price_id TEXT REFERENCES billing_prices(id),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_payments (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          subscription_id TEXT REFERENCES organization_subscriptions(id) ON DELETE SET NULL,
          provider TEXT NOT NULL DEFAULT 'razorpay',
          provider_order_id TEXT,
          provider_payment_id TEXT UNIQUE,
          amount_minor INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded', 'disputed')),
          payment_method_category TEXT,
          failure_code TEXT,
          failure_description TEXT,
          captured_at TEXT,
          refunded_amount_minor INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_invoices (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          subscription_id TEXT REFERENCES organization_subscriptions(id) ON DELETE SET NULL,
          payment_id TEXT REFERENCES billing_payments(id) ON DELETE SET NULL,
          invoice_number TEXT UNIQUE NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          subtotal_minor INTEGER NOT NULL,
          tax_minor INTEGER NOT NULL DEFAULT 0,
          total_minor INTEGER NOT NULL,
          invoice_status TEXT NOT NULL DEFAULT 'issued'
            CHECK(invoice_status IN ('draft', 'issued', 'paid', 'void', 'uncollectible')),
          billing_period_start TEXT NOT NULL,
          billing_period_end TEXT NOT NULL,
          issued_at TEXT NOT NULL DEFAULT (datetime('now')),
          due_at TEXT,
          paid_at TEXT,
          document_reference TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_webhook_events (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL DEFAULT 'razorpay',
          provider_event_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          payload_hash TEXT NOT NULL,
          processing_status TEXT NOT NULL DEFAULT 'pending'
            CHECK(processing_status IN ('pending', 'processed', 'failed', 'ignored')),
          received_at TEXT NOT NULL DEFAULT (datetime('now')),
          processed_at TEXT,
          failure_reason TEXT,
          retry_count INTEGER NOT NULL DEFAULT 0,
          UNIQUE(provider, provider_event_id)
        );

        CREATE TABLE IF NOT EXISTS billing_entitlements (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          feature_code TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1,
          numeric_limit INTEGER,
          effective_from TEXT NOT NULL DEFAULT (datetime('now')),
          effective_until TEXT,
          source TEXT NOT NULL DEFAULT 'plan',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, feature_code)
        );

        CREATE TABLE IF NOT EXISTS billing_usage_records (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          usage_type TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unit TEXT NOT NULL,
          period_start TEXT NOT NULL,
          period_end TEXT NOT NULL,
          source_type TEXT NOT NULL,
          source_id TEXT,
          idempotency_key TEXT,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, idempotency_key)
        );

        CREATE TABLE IF NOT EXISTS billing_audit_logs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          actor TEXT,
          action TEXT NOT NULL,
          previous_value_json TEXT,
          new_value_json TEXT,
          source TEXT NOT NULL DEFAULT 'system',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS billing_jobs (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          job_type TEXT NOT NULL CHECK(job_type IN ('reconcile_payment', 'webhook_process', 'grace_check', 'trial_expiry')),
          payload_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'failed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 4,
          last_error TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_bill_prices_plan ON billing_prices(plan_id, active);
        CREATE INDEX IF NOT EXISTS idx_org_subs_org ON organization_subscriptions(organization_id, status);
        CREATE INDEX IF NOT EXISTS idx_bill_pay_org ON billing_payments(organization_id, status);
        CREATE INDEX IF NOT EXISTS idx_bill_pay_order ON billing_payments(provider_order_id);
        CREATE INDEX IF NOT EXISTS idx_bill_inv_org ON billing_invoices(organization_id, issued_at);
        CREATE INDEX IF NOT EXISTS idx_bill_ent_org ON billing_entitlements(organization_id, feature_code);
        CREATE INDEX IF NOT EXISTS idx_bill_usage_period ON billing_usage_records(organization_id, usage_type, period_start, period_end);
        CREATE INDEX IF NOT EXISTS idx_bill_audit_org ON billing_audit_logs(organization_id, created_at);
      `);
    },
  },
  {
    version: 10,
    name: '010_inbound_routing_and_lead_webhooks',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS phone_number_routes (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          provider TEXT NOT NULL CHECK(provider IN ('exotel', 'twilio')),
          phone_number TEXT NOT NULL UNIQUE,
          agent_id TEXT REFERENCES voice_agents(id) ON DELETE SET NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS lead_webhook_events (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL DEFAULT 'meta',
          provider_event_id TEXT NOT NULL UNIQUE,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
          payload_hash TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('queued', 'pending_calling_window', 'rejected_dnc', 'rejected_no_consent', 'rejected_invalid', 'failed')),
          reason TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_phone_routes_lookup ON phone_number_routes(phone_number, provider, is_active);
        CREATE INDEX IF NOT EXISTS idx_lead_wh_org ON lead_webhook_events(organization_id, created_at);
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
