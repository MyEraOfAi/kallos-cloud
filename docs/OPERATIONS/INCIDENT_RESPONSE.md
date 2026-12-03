# Incident Response Runbook

1. **API Failure Spike / 5xx:** Inspect `GET /metrics` and JSON logs filtered by `x-request-id`. Check `/health/ready` for DB or encryption key issues.
2. **Worker Backlog (`memory_extraction_jobs`, `scheduling_jobs`, `billing_jobs`):** Trigger manual worker tick or restart `api-gateway`; all workers recover `processing` jobs safely on startup.
3. **Webhook Verification Failures:** Check `RAZORPAY_WEBHOOK_SECRET`, `CALCOM_WEBHOOK_SECRET`, or Google watch channel expiry; never disable signature verification.
4. **Database Corruption:** Stop `api-gateway`, restore latest verified `.enc` backup via `restoreEncryptedBackup()`, and verify `/health/ready`.
