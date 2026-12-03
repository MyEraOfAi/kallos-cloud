# Batch 6 — Persistent Caller Memory & Conversation Intelligence Implementation Report

**Date:** 2026-12-03
**Status:** Complete & Verified (controlled conversation fixtures; live PSTN transcripts pending real Exotel/Twilio credentials)

## 1. Summary of Changes
- **Migration v7 (`apps/api-gateway/src/services/migrations.ts`):** Added `customers`, `customer_identifiers`, `customer_memories`, `customer_memories_fts` (FTS5), `conversation_summaries`, `customer_actions`, `memory_consents`, `memory_retention_policies`, `memory_audit_logs`, and `memory_extraction_jobs`.
- **Identity Service (`apps/api-gateway/src/services/memory/identityService.ts`):** E.164 phone normalization, AES-256-GCM encrypted identifier storage, tenant-scoped keyed HMAC-SHA256 fingerprints, lead linking, identity correction, and explicit merge with audit logging.
- **Consent & Retention (`apps/api-gateway/src/services/memory/consentService.ts`):** Separate consent types (`recording`, `transcription`, `ai_processing`, `persistent_memory`), withdrawal cascading deletion/legal-hold handling, and retention expiry purge.
- **Extraction & Background Worker (`extractionService.ts`, `jobWorker.ts`):** Evidence-backed transcript intelligence extraction, sensitive attribute rejection, deduplication, idempotent `memory_extraction_jobs` triggered on `POST /api/v1/calls/:id/end` and terminal `completed` webhooks.
- **Hybrid Memory Retrieval & Voice Integration (`retrievalService.ts`, `routes/voice.ts`):** FTS5 + confidence + recency ranking, bounded `<caller_memory_untrusted>` block strictly separated from Batch 5 `<retrieved_knowledge_untrusted>`.
- **Memory API & UI (`routes/memory.ts`, `CustomerMemoryDrawer.tsx`, `LeadCenter.tsx`, `CallLogs.tsx`):** Full CRUD, consent grant/withdraw, memory correction/deletion, evidence inspection, and follow-up action completion.

## 2. Verification Results
- `apps/api-gateway` `npm test`: **18/18 passed** (`1218.9956ms`)
  - `[Batch 6 Eval] IdentityAcc=1.00 Precision@1=1.00 Recall@3=1.00 AvgLatencyMs=6.48`
  - `[RAG Eval] Precision@1=1.00, Recall@3=1.00, MRR=1.00`
- `apps/voice-engine` `python -m unittest discover -s tests -v`: **6/6 passed** (`0.471s`)
- `apps/web`: `voiceAudio.test.mjs` **1/1 passed**, `npm run build` **0 errors** (`5.58s`)
