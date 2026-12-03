# KallOS Cloud — Project Decisions

1. **AES-256-GCM Encryption at Rest (Batch 1):** Sensitive API keys (`openaiApiKey`, `sarvamApiKey`, `deepgramApiKey`, Exotel/Twilio/WhatsApp/Razorpay secrets) are stored in `encrypted_credentials` using Node's built-in `crypto` AES-256-GCM with random 12-byte IVs and 16-byte auth tags. Requires `CREDENTIALS_ENCRYPTION_KEY` in environment; if missing, writes fail with HTTP 503 (`MISSING_ENCRYPTION_KEY`) rather than falling back to plaintext. Key rotation requires decrypting with old key and re-encrypting with `key_version + 1`.
2. **Removed `localStorage` Credential Fallback (Batch 1):** `apps/web/src/lib/api.ts` no longer writes `kallos_credentials` to `localStorage`; all credentials are persisted server-side and only masked previews + metadata are returned to the browser.
3. **Non-Destructive Multi-Tenant Prep (Batch 1):** Nullable `organization_id` columns were added via `ALTER TABLE` to existing and new tables without inventing fake tenant IDs or trusting frontend-supplied org headers; actual auth and tenant isolation are deferred to Batch 3.
4. **SQLite WAL + Busy Timeout (Batch 1):** `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA busy_timeout = 5000` are enforced on database open for safe concurrency and relational integrity.
5. **Gateway-Proxied Dynamic TTS (Batch 2):** Browser clients call Node `/api/v1/voice/tts` rather than Python FastAPI directly, keeping `VOICE_ENGINE_URL` and provider API keys strictly server-side with centralized validation and rate limiting.
6. **Conservative Voice Capability Registry (Batch 2):** Malayalam (`ml-IN`) and Marathi (`mr-IN`) are registered with `available: false` and rejected with HTTP 400 until real synthesis verification succeeds.
7. **Hybrid Auth + SQLite Tenant Isolation (Batch 3):** Supabase Auth handles user identity, Node API gateway verifies JWTs cryptographically and enforces RBAC + `organization_id` isolation in SQLite, while `db/schema.sql` enforces membership-based RLS for Supabase PostgreSQL tables. Legacy `organization_id IS NULL` rows are quarantined until explicitly claimed by an `OWNER`.
8. **Idempotent Telephony & Usage Ledger (Batch 4):** Call creation deduplicates via `(organization_id, idempotency_key)`, webhooks deduplicate via `webhook_events.event_key`, and wallet debits are guarded by `usage_ledger.call_id UNIQUE` so retried provider callbacks never double-charge.
9. **Embedded SQLite FTS5 + Local/OpenAI Hybrid RAG (Batch 5):** Chose built-in SQLite FTS5 + `document_embeddings` with Reciprocal Rank Fusion (`k=60`) and `local-ngram-256` zero-key embeddings (plus OpenAI `text-embedding-3-small` option) instead of adding an external paid vector database.


### Batch 6 Decisions (2026-12-03)
- **Keyed HMAC Fingerprinting:** Used `HMAC-SHA256(CREDENTIALS_ENCRYPTION_KEY, orgId:type:normalized)` for tenant-scoped lookup without exposing plaintext identifiers or using unsalted hashes.
- **Explicit Persistent Memory Consent:** Recording/telecalling consent does not authorize persistent memory storage; `persistent_memory` consent must be explicitly granted.
- **Prompt Separation:** Caller memory (`<caller_memory_untrusted>`) and organizational knowledge (`<retrieved_knowledge_untrusted>`) are strictly separated and subordinate to system instructions.


### Batch 7 Decisions (2026-12-03)
- **Local-Pending + Timeout Reconciliation:** External calendar APIs are not atomic with SQLite; bookings are persisted locally as `pending` first, and provider timeouts enqueue `reconcile_pending` jobs rather than blindly retrying booking creation.
- **Native Intl Timezone Engine:** Used standard `Intl.DateTimeFormat` for IANA timezone conversion and DST nonexistent-time detection without adding external date dependencies.
- **Billing Independence:** Appointment booking remains independent of Razorpay/billing (reserved for Batch 8).


### Batch 8 Decisions (2026-12-03)
- **Canonical Minor-Unit Ledger:** All plan prices, payments, and invoices are stored in integer minor units (`amount_minor` in paise for INR) to avoid floating-point rounding drift.
- **No Mid-Call Termination:** `monthly_call_minutes` is checked at call admission (`POST /api/v1/calls/trigger`) and committed on call end; active calls are never dropped mid-conversation.


### Batch 9 Decisions (2026-12-03)
- **Single-Writer SQLite Deployment:** `api-gateway` must run as a single-writer container with persistent volume until migrated to PostgreSQL.
- **Release Classification — B. STAGING READY:** Based strictly on verified automated tests + restore drill, with live external provider credentials (Supabase RLS, Exotel/Twilio, Google/Cal.com, Razorpay) explicitly gated before Limited Pilot or General Availability.
