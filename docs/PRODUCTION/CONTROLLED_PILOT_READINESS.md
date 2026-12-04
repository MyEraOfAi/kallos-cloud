# Controlled Pilot Readiness — KallOS Cloud

**Date:** 2026-12-04T13:28:00+05:30
**Baseline Commit:** `8004a22` (`master`)
**Controlled Pilot Decision:** **NO-GO** *(Pending operator staging provisioning & live external integration verification)*

## Gate-by-Gate Status
| Gate | Status | Evidence / Exact Blocker |
| :--- | :---: | :--- |
| **Gate 1 — Staging Deployment** | **BLOCKED** | Dockerfiles & `docker-compose.yml` ready; awaiting operator EC2/Docker host, domain, HTTPS/WSS, and secret manager. |
| **Gate 2 — Off-Host Disaster Recovery** | **BLOCKED** | Local `VACUUM INTO` + AES-256-GCM restore drill **PASS** (`batch9.test.mjs`); awaiting S3/GCS/R2 bucket for remote restore verification. |
| **Gate 3 — Supabase Live Multi-User RLS** | **BLOCKED** | SQLite tenant isolation **PASS** (`batch3.test.mjs`); awaiting live staging `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`. |
| **Gate 4 — Real Voice (Exotel/Twilio) & Meta** | **BLOCKED** | Local mocked `batch10.test.mjs` **PASS**; awaiting carrier SID/Token, DLT registration, public WSS URL, and `META_APP_SECRET`. |
| **Gate 5 — Calendar & Razorpay Test Mode** | **BLOCKED** | Local mocked `batch7.test.mjs` & `batch8.test.mjs` **PASS**; awaiting Google/Cal.com OAuth credentials & Razorpay `rzp_test_...` keys/webhook secret. |
| **Gate 6 — Controlled Pilot Authorization** | **NO-GO** | Cannot approve until Gates 1–5 pass with recorded live evidence. |

## Next Operator Actions
1. Provision staging AWS EC2 (`ap-south-1`) + EBS volume + S3 backup bucket + HTTPS/WSS domain.
2. Supply staging/sandbox credentials in the host secret manager (`Supabase`, `Exotel/Twilio`, `Meta`, `Google Calendar`, `Cal.com`, `Razorpay Test Mode`, `Sarvam/OpenAI`).
3. Execute `STAGING_RELEASE_CHECKLIST.md` and `LIVE_INTEGRATION_VERIFICATION.md` against the deployed staging environment.
