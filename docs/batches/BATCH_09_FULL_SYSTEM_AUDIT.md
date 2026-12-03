# Batch 9 — Full System Audit

**Date:** 2026-12-03
**Branch:** `master` (Pre-Batch 9 HEAD: `9957e8d`)

## Domain-by-Domain Findings

| Domain | Severity | Finding | Remediation in Batch 9 |
| :--- | :--- | :--- | :--- |
| **Security / OAuth** | **P1** | `oauthState.ts` used `'dev-oauth-state-fallback'` when `CREDENTIALS_ENCRYPTION_KEY` was unset. | Reject fallback in `NODE_ENV=production`; require `CREDENTIALS_ENCRYPTION_KEY`. |
| **Network / Headers** | **P1** | `index.ts` used wide-open `cors()` and lacked HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`). | Add security headers middleware + `CORS_ORIGINS` allowlist in production. |
| **Observability** | **P1** | Only `/health` existed; no `/health/live`, `/health/ready`, `/metrics`, or `x-request-id` correlation logging. | Implement `/health/live`, `/health/ready`, `/metrics`, and structured JSON request logger. |
| **Backup & DR** | **P1** | Pre-migration `.bak-*` existed, but no scheduled encrypted backup, SHA-256 manifest, or verified restore drill. | Implement `backupService.ts` (AES-256-GCM + SHA-256 manifest + restore drill). |
| **CI/CD & Containers** | **P1** | No `Dockerfile`s, `docker-compose.yml`, or `.github/workflows/ci.yml`. | Add multi-service Dockerfiles, Compose, and GitHub Actions CI workflow. |
| **Frontend Resilience** | **P2** | No root React `ErrorBoundary` wrapping `<App />`. | Add `ErrorBoundary.tsx` in `apps/web/src/components/ErrorBoundary.tsx`. |
| **Live External Integrations** | **P1 (Gate)** | Supabase RLS, Exotel/Twilio PSTN, Google/Cal.com OAuth, and Razorpay live keys are not provisioned locally. | Documented in `LIVE_INTEGRATION_VERIFICATION.md` & `RELEASE_BLOCKERS.md`; classifies release as **STAGING READY**. |
