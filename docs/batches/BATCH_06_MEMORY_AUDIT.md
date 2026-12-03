# Batch 6 — Caller Memory & Conversation Intelligence Audit

**Date:** 2026-12-03
**Target:** KallOS Cloud (`D:\TelMind\ai voice agnecy`)

## 1. Existing Pipeline Findings

1. **Leads (`leads` table in `db.ts` / `migrations.ts`)**
   - Stores `id`, `organization_id`, `name`, `phone`, `email`, `status`, `industry`, `notes`, `created_at`.
   - Phone numbers are stored in plaintext and not normalized to E.164 or keyed via HMAC fingerprints.
   - No distinction between verified vs. unverified caller identity.
2. **Call Sessions (`call_sessions` table)**
   - Stores `id`, `organization_id`, `lead_id`, `lead_name`, `to_number`, `from_number`, `direction`, `status`, `duration_seconds`, `outcome`, `sentiment_score`, `full_transcript` (JSON array), `created_at`.
   - `POST /api/v1/calls/:id/end` finalizes the call session with `fullTranscript`, `outcome`, `durationSeconds`, and `sentimentScore`, but performs **zero** post-call summary generation, fact extraction, or follow-up action creation.
   - `POST /api/v1/webhooks/exotel` and `/twilio` update call lifecycle via `applyWebhookEvent()` in `callLifecycle.ts`, but do not enqueue post-call memory extraction on terminal `completed` status.
3. **Consent (`consent_records` & `dnc_suppression` from Batch 4)**
   - Batch 4 tracks `telecalling` consent and DNC opt-outs, but does **not** separate consent types (`recording`, `transcription`, `ai_processing`, `persistent_memory`), nor does it support consent withdrawal with cascading memory/summary/identifier deletion and audit logging.
4. **AI Conversation (`POST /api/v1/voice/respond` in `routes/voice.ts`)**
   - Currently loads `agent` and attached `knowledge_bases` (Batch 5), wraps RAG chunks in `<retrieved_knowledge_untrusted>`, and calls `gpt-4o-mini` (or deterministic fallback).
   - Has **no** caller identity resolution, **no** historical memory retrieval, **no** unresolved action awareness, and **no** separation between organizational knowledge and customer-specific memory.
5. **UI (`LeadCenter.tsx`, `CallLogs.tsx`)**
   - `LeadCenter.tsx` lists leads and DNC toggle, and `CallLogs.tsx` lists call transcripts, but neither exposes customer profiles, conversation timelines, extracted memories with provenance, consent controls, or pending follow-up actions.

## 2. Gaps Addressed in Batch 6

- **Migration v7:** `customers`, `customer_identifiers`, `customer_memories`, `customer_memories_fts` (FTS5), `conversation_summaries`, `customer_actions`, `memory_consents`, `memory_audit_logs`, `memory_extraction_jobs`, `memory_retention_policies`.
- **Identity & Privacy:** E.164 normalization, AES-256-GCM encrypted identifier storage, keyed HMAC-SHA256 tenant-scoped fingerprints (never unsalted hashes), explicit merge/correction with audit trail, and caller-ID non-verification rule.
- **5-Layer Memory Architecture:**
  1. Identity & Profile (`customers`, `customer_identifiers`)
  2. Episodic Memory (`conversation_summaries`)
  3. Semantic Memory (`customer_memories` with evidence status & confidence)
  4. Working Memory (bounded in-turn `history` + active call context)
  5. Pending Actions (`customer_actions` — callbacks, quotes, unresolved issues)
- **Strict Separation in `voice/respond`:** Separate `<retrieved_knowledge_untrusted>` (Batch 5 org KB) and `<caller_memory_untrusted>` (Batch 6 historical customer context), both subordinate to system instructions and agent config.
- **Persistent Background Post-Call Processing:** Idempotent `memory_extraction_jobs` triggered on call finalization or terminal webhook completion, surviving restarts and preventing duplicate extractions.
