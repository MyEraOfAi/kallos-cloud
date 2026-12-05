# KallOS Cloud — Staging Environment Variables Inventory

**Baseline:** Branch `master` @ `20aa080`  
**Security Rule:** This document lists **variable names, behavior, and sources only**. Never place real credentials or `.env` values in this file or in Git.

---

## 1. Complete Staging Environment Matrix

| Variable Name | Req / Opt | Consuming Service | Provider / Source | Can Staging Start Without It? | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Required | `api-gateway` | Compose / Host (`production`) | Yes (defaults dev behavior; must be `production` in staging) | Non-secret |
| `PORT` | Required | `api-gateway` | Compose / Host (`3001`) | Yes (defaults `3001`) | Non-secret |
| `DB_PATH` | Required | `api-gateway` | Compose (`/app/data/kallos.db`) | Yes (falls back to local file, **loses persistence** if not on volume) | Non-secret |
| `CREDENTIALS_ENCRYPTION_KEY` | **Required** | `api-gateway` | Generate 32-byte hex/base64 key (`openssl rand -hex 32`) | **No** — `/health/ready` returns `503` (`encryptionKey: missing_or_invalid`) and startup warns in production | **Secret** |
| `VOICE_ENGINE_URL` | Required | `api-gateway` | Compose (`http://voice-engine:8000`) | Yes (defaults `http://127.0.0.1:8000`, breaks Docker inter-service calls) | Non-secret |
| `CORS_ORIGINS` | Required | `api-gateway` | Staging frontend origin (`https://staging.<domain>`) | Yes (defaults permissive/localhost; must lock down in staging) | Non-secret |
| `PUBLIC_API_URL` | Required | `api-gateway` | Staging API HTTPS URL (`https://staging-api.<domain>`) | Yes (needed for absolute webhook/callback URLs) | Non-secret |
| `METRICS_TOKEN` | Recommended | `api-gateway` | Generate random bearer token (`openssl rand -hex 24`) | Yes (`/metrics` falls back to Supabase JWT auth) | **Secret** |
| `ENFORCE_TRAI_HOURS` | Optional | `api-gateway` | Operator config (`true` / `false`) | Yes (defaults off unless explicitly enabled) | Non-secret |
| `SUPABASE_URL` | **Required** | `api-gateway` | Supabase Dashboard → Project Settings → API | Yes (starts in embedded/dev mode, **fails live JWT auth**) | Non-secret |
| `SUPABASE_JWT_SECRET` | **Required** | `api-gateway` | Supabase Dashboard → Project Settings → API → JWT Secret | Yes (starts, **rejects live Supabase JWTs** if JWKS/secret absent) | **Secret** |
| `SUPABASE_JWT_AUDIENCE` | Optional | `api-gateway` | Supabase JWT config (`authenticated`) | Yes (defaults `authenticated`) | Non-secret |
| `SUPABASE_SERVICE_ROLE_KEY` | Required (for admin/sync) | `api-gateway` | Supabase Dashboard → Project Settings → API (`service_role`) | Yes (server-side Supabase admin queries disabled without it) | **Secret** |
| `OPENAI_API_KEY` | **Required** (for AI turns) | `api-gateway`, `voice-engine` | OpenAI Platform → API Keys | Yes (API boots; live LLM/voice turns fail) | **Secret** |
| `SARVAM_API_KEY` | **Required** (for Indic TTS/STT) | `voice-engine` | Sarvam AI Dashboard → API Keys | Yes (`voice-engine` boots; Sarvam speech synthesis/STT fails) | **Secret** |
| `EXOTEL_SID` | Optional (per-org or fallback) | `api-gateway` | Exotel Dashboard → API Settings (or Org Settings UI) | Yes | **Secret** |
| `EXOTEL_TOKEN` | Optional (per-org or fallback) | `api-gateway` | Exotel Dashboard → API Settings (or Org Settings UI) | Yes | **Secret** |
| `EXOTEL_VIRTUAL_NUMBER` | Optional (per-org or fallback) | `api-gateway` | Exotel Dashboard → ExoPhones | Yes | Non-secret |
| `META_APP_SECRET` | Required for WA webhooks | `api-gateway` | Meta Developer Portal → App Settings → Basic | Yes (HMAC webhook verification fails without it) | **Secret** |
| `META_WEBHOOK_VERIFY_TOKEN` | Required for WA webhooks | `api-gateway` | Operator-chosen verify token matching Meta Webhook config | Yes (Meta webhook challenge GET fails without it) | **Secret** |
| `META_WHATSAPP_CLOUD_TOKEN` | Optional (per-org or fallback) | `api-gateway` | Meta Developer Portal → WhatsApp → API Setup (or Org Settings UI) | Yes | **Secret** |
| `META_WHATSAPP_PHONE_ID` | Optional (per-org or fallback) | `api-gateway` | Meta Developer Portal → WhatsApp → Phone Number ID (or Org Settings UI) | Yes | Non-secret |
| `RAZORPAY_KEY_ID` | Required for Billing | `api-gateway` | Razorpay Dashboard → Account & Settings → API Keys (Test mode) | Yes (billing endpoints return not configured) | **Secret** (or semi-secret key ID) |
| `RAZORPAY_KEY_SECRET` | Required for Billing | `api-gateway` | Razorpay Dashboard → API Keys (Test mode) | Yes (billing order creation/verification disabled) | **Secret** |
| `RAZORPAY_WEBHOOK_SECRET` | Required for Billing webhooks | `api-gateway` | Razorpay Dashboard → Webhooks | Yes (webhook signature verification fails) | **Secret** |
| `RAZORPAY_MODE` | Optional | `api-gateway` | Operator config (`test` for staging) | Yes | Non-secret |
| `GOOGLE_CLIENT_ID` | Required for Google Cal | `api-gateway` | Google Cloud Console → OAuth 2.0 Client IDs | Yes (Google Calendar OAuth disabled) | Non-secret |
| `GOOGLE_CLIENT_SECRET` | Required for Google Cal | `api-gateway` | Google Cloud Console → OAuth 2.0 Client Secret | Yes (Google Calendar OAuth disabled) | **Secret** |
| `GOOGLE_REDIRECT_URI` | Required for Google Cal | `api-gateway` | Must match `https://staging-api.<domain>/api/v1/scheduling/google/callback` | Yes (OAuth callback fails if mismatched) | Non-secret |
| `CALCOM_CLIENT_ID` | Required for Cal.com | `api-gateway` | Cal.com Developer Portal → OAuth App | Yes (Cal.com OAuth disabled) | Non-secret |
| `CALCOM_CLIENT_SECRET` | Required for Cal.com | `api-gateway` | Cal.com Developer Portal → OAuth App | Yes (Cal.com OAuth disabled) | **Secret** |
| `CALCOM_REDIRECT_URI` | Required for Cal.com | `api-gateway` | Must match `https://staging-api.<domain>/api/v1/scheduling/calcom/callback` | Yes | Non-secret |
| `CALCOM_WEBHOOK_SECRET` | Required for Cal.com webhooks | `api-gateway` | Cal.com Webhook Settings | Yes (webhook signature verification fails) | **Secret** |
| `VITE_SUPABASE_URL` | **Required (Build-time)** | `web` (Vite build) | Supabase Dashboard → Project URL | Yes (builds in offline/demo fallback mode) | Non-secret |
| `VITE_SUPABASE_ANON_KEY` | **Required (Build-time)** | `web` (Vite build) | Supabase Dashboard → Project Settings → API (`anon` public key) | Yes (builds in offline/demo fallback mode) | Non-secret (Public Anon) |
| `VITE_API_BASE_URL` | **Required (Build-time)** | `web` (Vite build) | Staging API HTTPS URL (`https://staging-api.<domain>`) | Yes (defaults localhost; **breaks browser API calls** in staging if unset) | Non-secret |
| `VITE_WS_URL` | **Required (Build-time)** | `web` (Vite build) | Staging WebSocket WSS URL (`wss://staging-api.<domain>/ws/telemetry`) | Yes (defaults localhost; **breaks live telemetry** in staging if unset) | Non-secret |

---

## 2. Critical Notes for AWS Secrets Manager & Vite Builds

1. **Staging Template & File Separation:** Use `.env.staging.example` as the safe template (public config, `VITE_*` build-time vars, and AWS Secrets Manager keys separated). On the EC2 host, render `/opt/kallos/.env.staging` (`chmod 600`, gitignored). Never commit `.env.staging` or place credentials in Compose YAML.
2. **Pre-Startup Validation:** Run `node scripts/validate-staging-config.mjs --env-file .env.staging` before `docker compose up` to verify required variable presence without printing secret values.
3. **Vite Build-Time Injection:** `apps/web/Dockerfile`, `docker-compose.yml`, and `docker-compose.staging.yml` wire `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`, and `VITE_WS_URL` via `ARG` / `ENV` / `build.args`. These values are **embedded into the client JS bundle** during `npm run build` — never pass server-side secrets via `VITE_*`.
4. **Per-Org Encrypted Credentials:** Telephony (Exotel/Twilio) and WhatsApp credentials can also be stored per organization in SQLite encrypted with `CREDENTIALS_ENCRYPTION_KEY` (AES-256-GCM). Rotating or losing `CREDENTIALS_ENCRYPTION_KEY` without re-encrypting breaks stored tenant credentials and causes `/health/ready` to return `503`.
