# Release Blockers & Remediation

## P0 — Critical Blockers
*None open.* All identified P0 risks (cross-tenant isolation, payment signature bypass, plaintext credentials, unauthenticated routes, OAuth state fallback in production) have been resolved and covered by automated tests.

## P1 — High Blockers (Required for General Availability)
1. **Live Supabase PostgreSQL RLS Verification** — Run multi-user RLS verification against a live Supabase project.
2. **Live PSTN Telephony (Exotel/Twilio)** — Provision carrier credentials, DLT registration, and public HTTPS/WSS endpoint; run live audio/barge-in test.
3. **Live Razorpay Test & Merchant Verification** — Provision `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; verify real Test Mode checkout & webhook delivery.
4. **Live Google Calendar & Cal.com OAuth Verification** — Provision OAuth app credentials and test real calendar sync.
5. **Off-Host Backup Storage** — Configure S3/GCS/R2 sync for `backupService.ts` archives in staging/production.
