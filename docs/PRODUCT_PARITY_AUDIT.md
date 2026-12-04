# KallOS Cloud — Outpero Product Parity & Deployment Gap Audit

**Date:** 2026-12-04
**Branch:** `master` | **Audited Commit:** `1e62113`
**Mode:** Audit Only (No code, migration, or deployment changes made)

## 1. Executive Summary
KallOS Cloud implements the core commercial SaaS stack (multi-tenant RBAC, encrypted credentials, dynamic TTS, Hybrid RAG, 5-layer caller memory with DPDP consent controls, Google Calendar & Cal.com scheduling, Razorpay billing with server-side entitlements, and encrypted SQLite backup/DR). However, comparing actual repository behavior against Outpero's end-to-end commercial workflows reveals specific **live-verification gates** and **partially/unimplemented workflows** (notably live PSTN STT->LLM->TTS streaming, webhook-to-instant-dial automation, human call transfer, and custom user-defined extraction schemas).

---

## 2. Feature-by-Feature Comparison Matrix

### Area 1 — Real-Time Voice Infrastructure
| Capability | Classification | Repository Evidence |
| :--- | :--- | :--- |
| **PSTN Outbound Calling** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `apps/api-gateway/src/routes/telephony.ts` (`POST /api/v1/telephony/calls/outbound`), `services/telephony/exotelProvider.ts`, `twilioProvider.ts`, `migrations.ts` (v5), `tests/batch4.test.mjs` (mocked HTTP). |
| **PSTN Inbound Calling** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/telephony.ts` (`POST /api/v1/telephony/inbound/:provider`, `phone_number_routes` in v10) verifies Twilio/Exotel signatures, prevents cross-tenant routing, deduplicates `CallSid`, and creates inbound `call_sessions` (`batch10.test.mjs`). Live carrier test pending. |
| **Bidirectional Audio Streaming** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `services/mediaBridge.ts` + `services/pstnAudioPipeline.ts` wire `mu-law/PCM16 -> BoundedAudioBuffer -> silence endpointing -> STT -> LLM (RAG+Memory) -> TTS -> outbound media` with barge-in cancellation (`batch10.test.mjs` mocked adapters). Live carrier test pending. |
| **Barge-in & Interruption Handling** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `mediaBridge.ts` (`computePcm16Rms`, emits Twilio `clear` frame on speech detection; tested in `batch4.test.mjs` with synthetic audio). |
| **STT / LLM / TTS Latency & Dynamic TTS** | `IMPLEMENTED AND TESTED` | `apps/voice-engine/voice_engine.py`, `tts_providers.py` (`sarvam`, `openai`, `google`, `edge`), `routes/voice.ts` (`/tts`, `/respond`), `apps/web/src/lib/voiceAudio.ts`. Tested in `tests/test_voice_engine.py` (6/6, live Google TTS) & `tests/batch2.test.mjs`. |
| **Telugu, Hindi, English & Code-Switching** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/voice.ts` (`ALLOWED_LANGUAGES`), `voice_engine.py` (`VOICE_REGISTRY` + Sarvam/Google/Edge). Live conversational voice-quality benchmark in Telugu/Hindi/Hinglish pending real calls. |
| **Provider Fallback & Call Recovery** | `IMPLEMENTED AND TESTED` | TTS fallback verified in `test_voice_engine.py` (`test_provider_selection_and_fallback`); telephony webhook out-of-order & replay guards in `services/callLifecycle.ts` & `routes/webhooks.ts` (`batch4.test.mjs`). |

### Area 2 — AI Agent Creation
| Capability | Classification | Repository Evidence |
| :--- | :--- | :--- |
| **Agent Config & Prompt Management** | `IMPLEMENTED AND TESTED` | `routes/agents.ts` (`GET/POST/DELETE /api/v1/agents`), `apps/web/src/components/AgentStudio.tsx`, `migrations.ts` (v1, v4), `tests/batch1.test.mjs`, `tests/batch8.test.mjs`. |
| **Dynamic Voice Selection** | `IMPLEMENTED AND TESTED` | `GET /api/v1/voice/voices`, `voice_engine.py` (`VOICE_REGISTRY`), `AgentStudio.tsx`, `LiveCallMonitor.tsx`, `tests/batch2.test.mjs`. |
| **Knowledge Base Integration (RAG)** | `IMPLEMENTED AND TESTED` | `routes/knowledge.ts`, `agents.ts` (`/knowledge-bases` attach/detach), `services/rag/knowledgeService.ts`, `KnowledgeBaseCenter.tsx`, `migrations.ts` (v6), `tests/batch5.test.mjs` (`Precision@1=1.00, Recall@3=1.00, MRR=1.00`). |
| **Custom Data Capture Schema Builder** | `PARTIALLY IMPLEMENTED` | Fixed-category caller memory extraction exists (`services/memory/extractionService.ts`, `tests/batch6.test.mjs`), but user-defined custom field schemas per agent do not exist. |
| **Agent Testing & Publishing** | `IMPLEMENTED AND TESTED` | `LiveCallMonitor.tsx` (`POST /api/v1/voice/respond` + `speakDynamic`), `AgentStudio.tsx` publish (`POST /api/v1/agents`). |

### Area 3 — Lead Automation
| Capability | Classification | Repository Evidence |
| :--- | :--- | :--- |
| **Instant Lead Intake (API & Webhook)** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/leads.ts` (`POST /api/v1/leads/webhook`) verifies `X-Hub-Signature-256`, deduplicates `lead_webhook_events`, enforces DNC/consent/calling-hours, and enqueues eligible leads into durable `campaign_jobs` (`batch10.test.mjs`). Live Meta Lead Form test pending. |
| **CSV Bulk Upload & Campaigns** | `IMPLEMENTED AND TESTED` | `LeadCenter.tsx`, `routes/leads.ts` (`/batch`), `routes/campaigns.ts`, `services/campaignWorker.ts`, `CampaignsManager.tsx`, `migrations.ts` (v3, v5), `tests/batch1.test.mjs`, `tests/batch4.test.mjs`. |
| **Retry Scheduling, Concurrency & Throttling** | `IMPLEMENTED AND TESTED` | `campaign_jobs` (`attempts`, `max_attempts`, `next_attempt_at`), `processCampaignTick` in `services/campaignWorker.ts` (`tests/batch4.test.mjs`). |
| **DND & Consent Safeguards** | `IMPLEMENTED AND TESTED` | `dnc_suppression`, `consent_records`, `isWithinCallingHoursIST` in `services/callLifecycle.ts`, `routes/telephony.ts`, `memory_consents` in `consentService.ts` (`batch4.test.mjs`, `batch6.test.mjs`). |

### Area 4 — Business Workflows
| Capability | Classification | Repository Evidence |
| :--- | :--- | :--- |
| **Appointment Booking (Google & Cal.com)** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/scheduling.ts`, `routes/schedulingWebhooks.ts`, `services/scheduling/*`, `AppointmentsCenter.tsx`, `IntegrationsHub.tsx`, `migrations.ts` (v8), `tests/batch7.test.mjs` (mocked OAuth/booking). |
| **WhatsApp Messaging** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/whatsapp.ts` (`POST /api/v1/whatsapp/dispatch` calling Meta Graph API `v19.0`, with sandbox fallback). No dedicated automated test suite yet. |
| **CRM Integrations (99acres/Meta/Webhooks)** | `PARTIALLY IMPLEMENTED` | `routes/leads.ts` (`/webhook`) and `IntegrationsHub.tsx` handle inbound lead ingestion, but outbound CRM sync (HubSpot/Zoho/Salesforce) is not implemented. |
| **Custom API Actions (Tool Calling)** | `PARTIALLY IMPLEMENTED` | Controlled scheduling tools exist (`voiceSchedulingTools.ts`), but arbitrary user-configured HTTP webhook tools during calls do not exist. |
| **Human Call Transfer / Handoff** | `NOT IMPLEMENTED` | No SIP/PSTN `<Dial>` warm-transfer or live agent escalation endpoint exists in `routes/telephony.ts` or `mediaBridge.ts`. |

### Area 5 & 6 — Customer Experience, Commercial & Operational Readiness
| Capability | Classification | Repository Evidence |
| :--- | :--- | :--- |
| **Dashboard, Call Logs, Transcripts & Summaries** | `IMPLEMENTED AND TESTED` | `LiveCallMonitor.tsx`, `CallLogs.tsx`, `LeadCenter.tsx`, `CustomerMemoryDrawer.tsx`, `routes/calls.ts`, `routes/memory.ts`, `tests/batch6.test.mjs`. |
| **Caller Memory & Retention Controls** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `services/memory/*`, `migrations.ts` (v7), `tests/batch6.test.mjs` (verified with controlled transcript fixtures; live PSTN transcripts pending). |
| **Razorpay Billing & Server Entitlements** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `routes/billing.ts`, `routes/billingWebhooks.ts`, `services/billing/*`, `services/paymentProviders/razorpayProvider.ts`, `BillingModal.tsx`, `migrations.ts` (v9), `tests/batch8.test.mjs` (mocked Razorpay). |
| **Multi-Tenant Auth, RBAC & RLS** | `IMPLEMENTED BUT NOT LIVE-VERIFIED` | `middleware/auth.ts`, `services/jwt.ts`, `services/rbac.ts`, `services/tenants.ts`, `routes/orgs.ts`, `db/schema.sql`, `tests/batch3.test.mjs` (SQLite verified; live Supabase RLS pending). |
| **Observability, Health Probes & Backup/DR** | `IMPLEMENTED AND TESTED` | `index.ts` (`/health/live`, `/health/ready`, `/metrics` with `timingSafeEqual`), `services/backupService.ts`, `tests/batch9.test.mjs`. Off-host S3/GCS/R2 sync pending operator bucket. |

---

## 3. Recommended Deployment Architecture (SQLite Single-Writer Compatible)
- **Compute:** Single AWS EC2 instance (Mumbai `ap-south-1`) running `docker-compose.yml` (`web` Nginx + `api-gateway` Node.js 24 single-writer + `voice-engine` Python FastAPI on private bridge network).
- **Storage:** Persistent EBS volume mounted at `/app/data` for SQLite WAL (`kallos.db`). Do **not** horizontally scale `api-gateway` replicas against local SQLite.
- **Off-Host Backups:** Sync `backupService.ts` AES-256-GCM `.enc` + `.manifest.json` files hourly to AWS S3 (`ap-south-1`), keeping `CREDENTIALS_ENCRYPTION_KEY` in AWS Secrets Manager.
- **External Services:** Supabase Auth (with live RLS), Exotel/Twilio, Sarvam/OpenAI, Google Calendar, Cal.com, and Razorpay.
