# Repository & Outpero Reverse Engineering Audit

**Workspace:** `D:\TelMind\ai voice agnecy` (`KallOS Cloud`)
**Reference Product:** `https://outpero.com/` / `https://app.outpero.com/`
**Audit Date:** 2026-12-03

---

## 1. Current Repository Architecture

The workspace is a 3-service monorepo:

1. **Frontend (`apps/web`)**
   - **Stack:** React 18 + Vite 5 + TypeScript + Tailwind CSS + Framer Motion + Lucide React + Sonner.
   - **Views:**
     - `MarketingLanding.tsx`: Public landing page with hero prompt stage, 5-language voice sample player, live interactive call demo modal, pricing calculator, and features.
     - `LiveCallMonitor.tsx`: WebRTC/browser microphone cockpit with real-time Web Audio API level meter, Web Speech API transcription, quick objection buttons, Whisper Coach & Barge-In toggles, and WhatsApp Gate Pass trigger.
     - `AgentStudio.tsx`: "Hire AI Voice Employee" wizard, 6 industry canned templates, pre-call variable chips (`{lead_name}`, `{property}`, `{budget}`, `{date}`), dialect & voice selector.
     - `LeadCenter.tsx`: Real Estate lead queue with CSV batch import, manual lead modal, status filtering, and `<18s` auto-dial trigger.
     - `CallLogs.tsx`: Call history, search/outcome filters, transcript viewer, and MP3 playback.
     - `CampaignsManager.tsx`: Bulk outbound campaign manager UI with concurrency slider and TRAI DLT compliance toggles.
     - `IntegrationsHub.tsx`: Webhook URLs for Meta Lead Ads, 99acres/Housing.com, WhatsApp, Exotel/Plivo, and Google Calendar/Cal.com, plus a "Dispatch Test Lead" button.
     - `SettingsCenter.tsx`: In-app API key & telecom credentials vault with masking, show/hide, and "Test Key" buttons.
     - `BillingModal.tsx`: Prepaid INR wallet, Razorpay recharge packs, and transaction ledger.
2. **API Gateway (`apps/api-gateway`)**
   - **Stack:** Node.js 24 + Express + TypeScript + WebSocket (`ws`) + Embedded SQLite (`node:sqlite` at `apps/api-gateway/data/kallos_production.sqlite`).
   - **Routes:** `/api/v1/leads`, `/api/v1/agents`, `/api/v1/calls`, `/api/v1/billing`, `/api/v1/whatsapp`, `/api/v1/telephony`, `/api/v1/settings`, `/api/v1/voice`.
3. **Voice Engine (`apps/voice-engine`)**
   - **Stack:** Python 3.11 + FastAPI + Uvicorn (`voice_engine.py`, port 8000).
   - **TTS Pipeline:** Tier 1 Sarvam AI (`bulbul:v1`) -> Tier 2 OpenAI (`tts-1`) -> Tier 3 Google TTS HTTP / `edge-tts`.
   - **LLM Pipeline:** OpenAI `gpt-4o-mini` -> local heuristic closer fallback.

---

## 2. Outpero vs. Current Implementation Comparison

| Layer | Outpero (`outpero.com` / `app.outpero.com`) | Current Repo (`KallOS Cloud`) | Status |
|---|---|---|---|
| **Marketing Site Stack** | Next.js App Router + Turbopack + Vercel (`outpero.com`) | Single-page React+Vite component (`MarketingLanding.tsx`) | Partial (no multi-page SEO routes) |
| **SEO / Content Pages** | 100+ URLs: `/pricing`, `/voices`, `/compare`, `/alternatives`, `/glossary/*`, `/blog`, `/questions`, `/ai-voice-agentsterms-and-conditions` | Single landing page; no `/voices`, `/compare`, `/glossary`, `/blog`, or legal routes | Missing |
| **Bot / AI Crawler SEO** | `robots.txt` explicitly allows 26+ AI crawlers + dynamic `/og` image | No `robots.txt` or dynamic OG image endpoint | Missing |
| **Auth & Multi-Tenancy** | Supabase Auth (Email/Password + Google OAuth) + Cloudflare Turnstile CAPTCHA + `business_name`/`owner_phone` signup | No login/signup UI or auth middleware; single-tenant local SQLite | Missing |
| **Database** | Supabase PostgreSQL (`eqormeymmhddytcvpvbz.supabase.co`) with multi-tenant RLS | Embedded local SQLite (`node:sqlite`) active; Supabase client code exists in `supabase.ts` | Partial (works locally, not multi-tenant cloud) |
| **Agent Metaphor ("Hire")** | `Hire`, `Employees`, `EmployeeDetail`, `examplePrompts`, `prevars` | Implemented in `AgentStudio.tsx` with Hire Wizard, 6 templates, and `{var}` chips | Implemented |
| **Voice Engine (TTS/STT)** | 16kHz low-latency Indian TTS (7 languages + mid-call English switch), Deepgram/streaming STT, barge-in | Python FastAPI `voice_engine.py` has Sarvam + OpenAI + Google TTS, but **Web UI (`LiveCallMonitor.tsx`) is not calling `voice_engine.py` WebSocket**—it uses pre-recorded `/audio/*.mp3` + browser `SpeechRecognition` | Partial (Backend exists, not wired live) |
| **Voice Examples** | Dedicated `/voices` page + 7 interactive language tabs on homepage | 5 languages on landing page (`hinglish`, `telugu`, `hindi`, `tamil`, `kannada`) backed by 9 static MP3s in `public/audio/` (missing Malayalam & Marathi) | Partial |
| **Knowledge Base / RAG** | Upload docs / URLs for agent context | Not implemented (no file upload, chunking, embeddings, or vector retrieval) | Missing |
| **Caller Memory** | Cross-session memory ("Remembered Rahul") | Not implemented (no cross-call lead memory injection into system prompt) | Missing |
| **Live Calendar Booking** | Real-time Google Calendar / Cal.com slot check & booking mid-call | UI card in `IntegrationsHub.tsx` only; no OAuth or real Calendar API calls | Missing (UI only) |
| **Telephony (Real PSTN)** | Indian PRI/SIP (Exotel/Plivo/Airtel/Tata), DLT-registered `+91` numbers, AMD, Warm Transfer | `/api/v1/telephony/inbound` XML stub exists; **no outbound Exotel/Twilio API call in `/calls/trigger`** | Partial (Needs provider credentials & outbound call logic) |
| **WhatsApp Mid-Call** | WhatsApp Business API sends confirmations mid-call | `whatsapp.ts` has real Meta Graph API code, falls back to simulated log when token missing | Ready (Needs Meta token) |
| **Payments (Razorpay)** | On-demand Razorpay checkout + webhook credit top-up | `billing.ts` has HMAC-SHA256 verification; `BillingModal.tsx` simulates payment instead of opening Razorpay Checkout SDK | Partial |
| **Recordings Storage** | Cloudflare R2 audio storage | Not implemented (no audio recording upload or R2 bucket) | Missing |
| **Campaigns Persistence** | Persistent bulk campaigns with CSV dialer worker | `CampaignsManager.tsx` uses React `useState` only (resets on refresh; no backend DB/worker) | Partial (UI only) |
| **Settings Persistence** | Persisted in DB per tenant | `settings.ts` stores credentials **in-memory** (resets on server restart; `db.ts` has a `settings` table that `settings.ts` isn't using yet) | Bug / Partial |
