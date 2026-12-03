# Staging Validation Report — KallOS Cloud

**Date:** 2026-12-03
**Branch:** `master`
**Baseline Commit:** `8cbd397`
**Final Release Recommendation:** **STAGING READY** *(Not yet `LIMITED PILOT READY` — external staging credentials & live infrastructure verification required)*

## 1. Remediations Completed During Staging Validation
1. **Protected `/metrics` (`apps/api-gateway/src/index.ts`):**
   - Previously unauthenticated; now requires `Authorization: Bearer <METRICS_TOKEN>` or a valid JWT (`createAuthMiddleware`).
   - Regression test in `batch9.test.mjs`: unauthenticated `GET /metrics` returns `401`; authenticated returns `200`.
2. **Hardened `/health/ready` Encryption Check (`apps/api-gateway/src/index.ts`):**
   - Now performs an `encryptSecret` / `decryptSecret` roundtrip probe instead of only checking env var presence.
3. **Off-Host Backup Sync Abstraction (`apps/api-gateway/src/services/backupService.ts`):**
   - Added `OffHostBackupTarget` and `syncBackupToOffHost()` with explicit failure handling when off-host storage is unreachable.

## 2. Automated Verification & Performance Results
- **API Gateway (`npm test`):** **28/28 passed** (`1482.3859ms`)
- **Voice Engine (`python -m unittest discover -s tests -v`):** **6/6 passed** (`0.599s`)
- **Web (`voiceAudio.test.mjs` & `npm run build`):** **1/1 passed** (`116.1181ms`), **0 build errors** (`5.31s`)
- **Documented Load Benchmark:**
  - **Config:** `concurrency=50`, `sampleCount=50`, endpoints `GET /api/v1/agents` & `GET /api/v1/billing/subscription`, local Windows Node.js 24 (`node:sqlite` WAL)
  - **Results:** `Errors=0`, `p50=122.06ms`, `p95=122.33ms`, `p99=122.68ms`, `Throughput=384.1 req/s`
- **Disaster Recovery Drill:** Encrypted SQLite backup (`VACUUM INTO` + AES-256-GCM + SHA-256 manifest) restored after simulated DB deletion with `integrityOk=true`, `fkViolations=0`, `schemaVersion=9`, and intact OAuth token decryption.

## 3. External Staging Gates Remaining (Blocked on Credentials / Hosting)
| Gate | Status | Required From Operator |
| :--- | :--- | :--- |
| Staging Host & Docker Deployment | Pending | Deploy `docker-compose.yml` on staging host with persistent volume |
| Off-Host Backup Bucket | Pending | S3 / GCS / R2 bucket & credentials |
| Supabase Live Multi-User RLS | Pending | Live `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` |
| Google Calendar & Cal.com OAuth | Pending | OAuth Client IDs & Secrets in staging `.env` |
| Razorpay Test-Mode Checkout & Webhooks | Pending | `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Exotel / Twilio Controlled Test Call | Pending | Carrier SID/Token, virtual number, DLT registration, public HTTPS/WSS |
