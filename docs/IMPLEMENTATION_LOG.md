# KallOS Cloud — Implementation Log

## Batch 1 — Persistent Data Foundation & Configuration Reliability (2026-12-03)
- **Database Audit:** Inspected `kallos_production.sqlite` and documented existing 6 tables, missing indexes, unused `settings` table, and lack of `campaigns` table in `docs/batches/BATCH_01_DATABASE_AUDIT.md`.
- **Migrations (`apps/api-gateway/src/services/migrations.ts`):** Implemented `schema_migrations` tracking, automatic `.bak-<timestamp>` backup before applying pending migrations, transactional `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` execution, and 3 idempotent migrations (`001_baseline_indexes_and_tenant_prep`, `002_settings_and_encrypted_credentials`, `003_campaigns_persistence`).
- **Encryption (`apps/api-gateway/src/services/crypto.ts`):** Implemented AES-256-GCM encryption/decryption using `CREDENTIALS_ENCRYPTION_KEY` from environment, `MissingEncryptionKeyError` (no plaintext fallback), and `maskSecret()`.
- **Settings & Campaigns APIs (`routes/settings.ts`, `routes/campaigns.ts`, `index.ts`):** Replaced RAM-only settings with SQLite-backed plain settings + encrypted credentials; added validated `/api/v1/campaigns` CRUD with pagination and centralized Express error handling.
- **Frontend (`api.ts`, `SettingsCenter.tsx`, `CampaignsManager.tsx`):** Removed `localStorage` credential storage; wired `SettingsCenter` and `CampaignsManager` to persistent APIs with loading, empty, and error states.
- **Verification:** `apps/api-gateway` `npm test` (4/4 passing), `apps/web` `npm run build` (0 errors).
