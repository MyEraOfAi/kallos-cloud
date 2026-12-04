# KallOS Cloud — Implementation Log

## Batch 5 — Enterprise Knowledge Base & Hybrid RAG (2026-12-03)
- **Schema & RAG Services (`migrations.ts` v6, `services/rag/`):** Added `knowledge_bases`, `knowledge_sources`, `document_chunks`, `document_chunks_fts` (FTS5), `document_embeddings`, `agent_knowledge_bases`, `ingestion_jobs`; built `extractor.ts` (PDF/DOCX/TXT/MD/CSV/HTML), `urlSecurity.ts` (SSRF guard), `chunker.ts`, `embeddings.ts`, and `knowledgeService.ts` (RRF hybrid search).
- **APIs, Grounding & UI (`routes/knowledge.ts`, `routes/agents.ts`, `routes/voice.ts`, `KnowledgeBaseCenter.tsx`, `AgentStudio.tsx`):** Added full KB CRUD/upload/URL/text/search/reprocess APIs, agent KB attachment, grounded `/api/v1/voice/respond` with citations & prompt-injection defense, and Knowledge Base UI.
- **Verification:** Node `npm test` 13/13 passed (Eval: Precision@1=1.00, Recall@3=1.00, MRR=1.00), Python 6/6 passed, Web `voiceAudio.test.mjs` 1/1 passed, Web `npm run build` 0 errors.

## Batch 4 — Real PSTN Telephony, Exotel & Twilio Integration (2026-12-03)
- **Adapters (`services/telephony/`):** Implemented `ExotelProvider`, `TwilioProvider`, and `TelephonyRegistry` with org-scoped encrypted credential lookup.
- **Lifecycle, Webhooks, Worker & Media (`migrations.ts` v5, `callLifecycle.ts`, `campaignWorker.ts`, `mediaBridge.ts`, `routes/telephony.ts`, `routes/webhooks.ts`):** Added `POST /api/v1/telephony/calls` (idempotent, DNC/TRAI/balance checked), signed `/api/v1/webhooks/exotel|twilio`, `usage_ledger` idempotent settlement, `campaign_jobs` worker, and `WS /ws/telephony/media/*` with mu-law<->PCM16 codecs & barge-in `clear`.
- **Verification:** Node `npm test` 12/12 passed, Python 6/6 passed, Web `voiceAudio.test.mjs` 1/1 passed, Web `npm run build` 0 errors. Live PSTN call initiation remains unverified until real Exotel/Twilio credentials and public webhook URLs are configured.

## Batch 3 — Supabase Auth, Organizations, RBAC & Multi-Tenant Security (2026-12-03)
- **JWT & RBAC (`services/jwt.ts`, `services/rbac.ts`, `middleware/auth.ts`):** Added cryptographic JWT verification (HS256/RS256/ES256), centralized RBAC (`OWNER`, `ADMIN`, `OPERATOR`, `VIEWER`), and `requireAuth -> requireOrg -> requirePermission` middleware.
- **SQLite Tenant Isolation (`migrations.ts` v4, `tenants.ts`, `db.ts`):** Added `organizations`, `organization_members`, `organization_invitations`, `ownership_audit_logs`; rebuilt `app_settings` and `encrypted_credentials` for multi-tenant keys; scoped all CRUD and cross-tenant FK checks by `organization_id`; quarantined legacy `NULL` records.
- **API, WebSocket & Supabase RLS (`routes/orgs.ts`, `index.ts`, `db/schema.sql`):** Secured all tenant endpoints and `/ws/telemetry` upgrade; added membership-based RLS policies across all 7 tables in `db/schema.sql`.
- **Frontend (`AuthContext.tsx`, `AuthPage.tsx`, `OrganizationCenter.tsx`, `App.tsx`, `api.ts`):** Added Supabase login/signup/recovery, protected console routing, org switcher with state reset, and member/invite UI.
- **Verification:** Node `npm test` 8/8 passed, Python 6/6 passed, Web `voiceAudio.test.mjs` 1/1 passed, Web `npm run build` 0 errors.

## Batch 2 — Dynamic AI Voice Engine Integration (2026-12-03)
- **Voice Engine (`apps/voice-engine/tts_providers.py`, `voice_engine.py`):** Extracted isolated provider handlers (`sarvam`, `openai`, `google`, `edge`), added `VOICE_REGISTRY` + `GET /api/voices`, fixed placeholder-key detection and Google TTS URL encoding, and standardized `POST /api/tts` with timing headers.
- **Node Gateway (`apps/api-gateway/src/routes/voice.ts`):** Added `POST /api/v1/voice/tts`, `GET /api/v1/voice/health`, and `GET /api/v1/voice/voices` with validation, per-IP rate limiting, timeout/error sanitization, and SQLite-encrypted `openaiApiKey` lookup in `/respond`.
- **Frontend (`voiceAudio.ts`, `api.ts`, `LiveCallMonitor.tsx`):** Implemented `speakDynamic()` with cancellation, deduplication, stale-response guard, pause/resume/stop, and dynamic TTS playback in `LiveCallMonitor`.
- **Verification:** Python `unittest` 6/6 passed (including real Google TTS synthesis), Node `npm test` 6/6 passed, Web `voiceAudio.test.mjs` 1/1 passed, `npm run build` 0 errors.

## Batch 1 — Persistent Data Foundation & Configuration Reliability (2026-12-03)
- **Database Audit:** Inspected `kallos_production.sqlite` and documented existing 6 tables, missing indexes, unused `settings` table, and lack of `campaigns` table in `docs/batches/BATCH_01_DATABASE_AUDIT.md`.
- **Migrations (`apps/api-gateway/src/services/migrations.ts`):** Implemented `schema_migrations` tracking, automatic `.bak-<timestamp>` backup before applying pending migrations, transactional `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` execution, and 3 idempotent migrations (`001_baseline_indexes_and_tenant_prep`, `002_settings_and_encrypted_credentials`, `003_campaigns_persistence`).
- **Encryption (`apps/api-gateway/src/services/crypto.ts`):** Implemented AES-256-GCM encryption/decryption using `CREDENTIALS_ENCRYPTION_KEY` from environment, `MissingEncryptionKeyError` (no plaintext fallback), and `maskSecret()`.
- **Settings & Campaigns APIs (`routes/settings.ts`, `routes/campaigns.ts`, `index.ts`):** Replaced RAM-only settings with SQLite-backed plain settings + encrypted credentials; added validated `/api/v1/campaigns` CRUD with pagination and centralized Express error handling.
- **Frontend (`api.ts`, `SettingsCenter.tsx`, `CampaignsManager.tsx`):** Removed `localStorage` credential storage; wired `SettingsCenter` and `CampaignsManager` to persistent APIs with loading, empty, and error states.
- **Verification:** `apps/api-gateway` `npm test` (4/4 passing), `apps/web` `npm run build` (0 errors).


### 2026-12-03 — Batch 6: Persistent Caller Memory & Conversation Intelligence
- Added SQLite Migration v7 (`007_caller_memory_and_intelligence`) with 10 tables including `customer_memories_fts` (FTS5).
- Implemented E.164 normalization, AES-256-GCM encrypted identifier storage, and tenant-scoped keyed HMAC-SHA256 fingerprints.
- Implemented granular consent (`recording`, `transcription`, `ai_processing`, `persistent_memory`), withdrawal purge / legal-hold retention, sensitive-attribute filtering, evidence-backed extraction, idempotent `memory_extraction_jobs`, and hybrid FTS5+recency retrieval.
- Integrated `<caller_memory_untrusted>` into `POST /api/v1/voice/respond` strictly separated from Batch 5 `<retrieved_knowledge_untrusted>`.
- Added `CustomerMemoryDrawer.tsx` to `LeadCenter.tsx` and `CallLogs.tsx`.
- Verified: `npm test` (18/18), `python -m unittest` (6/6), `voiceAudio.test.mjs` (1/1), `vite build` (0 errors).


### 2026-12-03 — Batch 7: Calendar Scheduling, Google Calendar & Cal.com Integrations
- Added SQLite Migration v8 (`008_calendar_scheduling_and_appointments`) with 7 scheduling tables.
- Implemented Google Calendar & Cal.com OAuth 2.0 adapters with signed CSRF state, PKCE, and AES-256-GCM token encryption.
- Implemented timezone/DST-safe `availabilityService.ts`, idempotent `bookingService.ts` with timeout reconciliation, `schedulingWebhooks.ts`, `schedulingWorker.ts`, and `voiceSchedulingTools.ts`.
- Added `AppointmentsCenter.tsx` and live OAuth cards in `IntegrationsHub.tsx`.
- Verified: `npm test` (23/23), `python -m unittest` (6/6), `voiceAudio.test.mjs` (1/1), `vite build` (0 errors).


### 2026-12-03 — Batch 8: Razorpay Billing, Subscriptions, Usage Metering & Entitlements
- Added SQLite Migration v9 (`009_billing_subscriptions_and_entitlements`) with 11 billing tables.
- Implemented `RazorpayProvider` with separate Orders & Subscriptions flows, constant-time HMAC-SHA256 verification, and raw-body webhook verification.
- Removed insecure verification bypass in `routes/billing.ts`; added server-side `PLAN_LIMIT_EXCEEDED` enforcement in `agents.ts` & `calls.ts`.
- Verified: `npm test` (25/25), `python -m unittest` (6/6), `voiceAudio.test.mjs` (1/1), `vite build` (0 errors).


### 2026-12-03 — Batch 9: Production Hardening & Release Readiness
- Hardened `index.ts` (security headers, CORS allowlist, correlation logging, `/health/live`, `/health/ready`, `/metrics`) and `oauthState.ts`.
- Implemented `backupService.ts` with AES-256-GCM encryption, SHA-256 manifests, rotation, and verified restore drill.
- Added Dockerfiles, `docker-compose.yml`, `.github/workflows/ci.yml`, and React `ErrorBoundary.tsx`.
- Created `docs/PRODUCTION/*`, `docs/OPERATIONS/INCIDENT_RESPONSE.md`, `docs/SECURITY/BATCH_09_SECURITY_AUDIT.md`, and `docs/batches/BATCH_09_*`.
- Verified: `npm test` (28/28), `python -m unittest` (6/6), `voiceAudio.test.mjs` (1/1), `vite build` (0 errors).


### 2026-12-04 — Batch 10: Critical Voice Workflow Completion
- Added SQLite Migration v10 (`010_inbound_routing_and_lead_webhooks`).
- Secured `/api/v1/telephony/inbound` with provider-specific signature verification, replay checks, and tenant number routing.
- Secured `/api/v1/leads/webhook` with `X-Hub-Signature-256`, deduplication, DNC/consent/calling-hours gates, and `campaign_jobs` enqueueing.
- Wired `STT -> LLM (RAG + Caller Memory) -> TTS` into `mediaBridge.ts` with barge-in cancellation and latency telemetry.
- Verified: `npm test` (31/31), `python -m unittest` (6/6), `voiceAudio.test.mjs` (1/1), `vite build` (0 errors).
