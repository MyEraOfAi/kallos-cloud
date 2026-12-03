# Batch 1 — Database Forensic Audit

**Target Database:** `apps/api-gateway/data/kallos_production.sqlite`
**Engine:** Node.js 24 built-in `node:sqlite` (`DatabaseSync`)
**Audit Date:** 2026-12-03

---

## 1. Initialization & Connection Lifecycle
- [`apps/api-gateway/src/services/db.ts`](file:///D:/TelMind/ai%20voice%20agnecy/apps/api-gateway/src/services/db.ts) opens a single synchronous `DatabaseSync` instance at module load time (`dbPath = apps/api-gateway/data/kallos_production.sqlite`) and exposes `initDatabase()`, called from [`apps/api-gateway/src/index.ts`](file:///D:/TelMind/ai%20voice%20agnecy/apps/api-gateway/src/index.ts).
- [`apps/api-gateway/src/routes/billing.ts`](file:///D:/TelMind/ai%20voice%20agnecy/apps/api-gateway/src/routes/billing.ts) also executes top-level DDL (`CREATE TABLE IF NOT EXISTS wallet`, `CREATE TABLE IF NOT EXISTS transactions`) and seed inserts on module import, outside `initDatabase()`.
- `PRAGMA journal_mode` (WAL) and `PRAGMA busy_timeout` are not explicitly configured.

## 2. Existing Schema (Observed in `kallos_production.sqlite`)
| Table | Columns | Notes |
|---|---|---|
| `leads` | `id TEXT PK`, `first_name`, `phone_number`, `lead_source`, `property`, `budget`, `status`, `visit_date`, `notes`, `created_at` | No indexes on `status` or `created_at`; no `organization_id`. |
| `call_sessions` | `id TEXT PK`, `lead_id`, `lead_name`, `to_number`, `direction`, `started_at`, `ended_at`, `duration_seconds`, `outcome`, `sentiment_score`, `cost_inr`, `recording_url`, `full_transcript` | `lead_id` has no FK constraint; no index on `started_at` or `lead_id`. |
| `voice_agents` | `id TEXT PK`, `name`, `role`, `mode`, `language`, `voice_id`, `first_message`, `system_prompt`, `created_at` | Seeded with 3 Real Estate agents when empty. |
| `settings` | `key TEXT PK`, `value TEXT NOT NULL`, `updated_at TEXT` | **Unused by `routes/settings.ts`**, which currently stores all API keys in an in-memory `credentials` object. No separation between plain settings and encrypted secrets. |
| `wallet` | `id TEXT PK`, `balance_inr REAL`, `updated_at TEXT` | Initialized with `primary` row (`500.0`). |
| `transactions` | `id TEXT PK`, `type`, `desc`, `amount`, `status`, `created_at` | Initialized with `TXN-INIT-01`. |

## 3. Missing Structures & Gaps
1. **Migration Mechanism:** No `schema_migrations` tracking table, no versioned up-migrations, no transactional DDL wrapper, and no backup-before-destructive-change safeguard.
2. **Campaigns:** No `campaigns` table exists; `CampaignsManager.tsx` stores campaigns only in React `useState`.
3. **Settings & Secrets Security:**
   - `routes/settings.ts` stores secrets in RAM and mutates `process.env` in memory; restarts lose all saved keys.
   - `settings` table lacks `is_secret`, `encrypted_value`, `iv`, `auth_tag`, `key_version`, and `organization_id` metadata.
   - No AES-256-GCM encryption-at-rest abstraction exists (`CREDENTIALS_ENCRYPTION_KEY` env var).
4. **Indexes & Foreign Keys:**
   - Only SQLite primary-key `sqlite_autoindex_*` indexes exist.
   - `PRAGMA foreign_keys` defaults to `1` in Node 24, but should be explicitly enforced on every connection.
5. **Multi-Tenant Readiness:** No nullable `organization_id` columns exist on core tables for non-destructive future tenant isolation.

## 4. Plan for Batch 1 Implementation
1. Add a versioned, transactional migration runner (`apps/api-gateway/src/services/migrations.ts`) with `schema_migrations` tracking and automatic pre-migration `.sqlite.bak` snapshot when pending migrations exist.
2. Create `Migration 001` (baseline + indexes + `organization_id` nullable columns on existing tables), `Migration 002` (upgraded `settings` / `secret_credentials` storage), and `Migration 003` (`campaigns` table with foreign key `agent_id REFERENCES voice_agents(id) ON DELETE SET NULL`).
3. Implement `apps/api-gateway/src/services/crypto.ts` (AES-256-GCM using `CREDENTIALS_ENCRYPTION_KEY`, failing safely without plaintext fallback if missing).
4. Update `routes/settings.ts` and `routes/campaigns.ts` with strict input validation, consistent JSON responses, centralized error handling, and backward compatibility.
5. Connect `SettingsCenter.tsx` and `CampaignsManager.tsx` to the persistent APIs.
