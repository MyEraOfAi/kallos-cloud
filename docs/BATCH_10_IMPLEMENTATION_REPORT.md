# Batch 10 — Critical Voice Workflow Completion Report

**Date:** 2026-12-04
**Branch:** `master`
**Status:** Locally Complete & Verified with Mocked/Deterministic Adapters (**STAGING READY**; Controlled Pilot remains **NO-GO** until live carrier & Meta credentials are verified)

## 1. Exact Source Files Changed
- **Migration v10 (`apps/api-gateway/src/services/migrations.ts`):** Added `phone_number_routes` and `lead_webhook_events` (`010_inbound_routing_and_lead_webhooks`). Updated `apps/api-gateway/tests/batch1.test.mjs` (`[1..10]`) and `apps/api-gateway/tests/batch9.test.mjs` (`schemaVersion = 10`).
- **Phase 1 — Inbound Telephony Security (`apps/api-gateway/src/routes/telephony.ts`):**
  - Provider-specific signature verification on `POST /api/v1/telephony/inbound` and `POST /api/v1/telephony/inbound/:provider` (`Exotel` HMAC-SHA256 rawBody, `Twilio` HMAC-SHA1 URL+params).
  - Timestamp replay guard, tenant-safe E.164 receiving number lookup (`phone_number_routes`), cross-tenant number-claim rejection (`409`), idempotent inbound `call_sessions` creation, and `GET/POST /api/v1/telephony/numbers`.
- **Phase 2 — Meta Lead Webhook & Automatic Dial Queue (`apps/api-gateway/src/routes/leads.ts`):**
  - Constant-time `X-Hub-Signature-256` verification over `req.rawBody` (`META_APP_SECRET` or org `metaAppSecret`).
  - Provider event & phone deduplication (`lead_webhook_events`), DNC suppression check, telecalling consent check, IST calling-hours check, and durable `campaign_jobs` enqueueing without synchronous dialing inside the webhook.
- **Phase 3 — Real-Time PSTN Audio Bridge (`apps/api-gateway/src/services/pstnAudioPipeline.ts`, `apps/api-gateway/src/services/mediaBridge.ts`):**
  - Full `PSTN inbound audio -> decoding -> BoundedAudioBuffer -> silence endpointing -> STT -> DefaultVoiceOrchestrator (RAG + Caller Memory) -> TTS -> mu-law/PCM16 outbound audio` pipeline.
  - Barge-in cancellation (`AbortController` + `clear` frame), transcription consent check, termination safety, and per-stage latency telemetry.
- **Phase 4 — Tests (`apps/api-gateway/tests/batch10.test.mjs`):** Added comprehensive tests for Phases 1–3.

## 2. Verification Results (Run After Final Edit)
- `apps/api-gateway` `npm test`: **31/31 passed** (`1360.5643ms`)
- `apps/voice-engine` `python -m unittest discover -s tests -v`: **6/6 passed** (`0.661s`)
- `apps/web`: `voiceAudio.test.mjs` **1/1 passed** (`145.9013ms`), `npm run build` **0 errors** (`6.28s`)

## 3. Release Recommendation
- **Staging:** **GO (`STAGING READY`)**
- **Controlled Pilot:** **NO-GO** until live Exotel/Twilio PSTN calls, Meta Lead Ads app secret, Supabase live RLS, Google/Cal.com OAuth, Razorpay Test Mode, and off-host S3 backups are verified in staging.
