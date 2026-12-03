# Staging Release Checklist

- [ ] Provision single-writer `api-gateway` + `voice-engine` + `web` via `docker-compose.yml`
- [ ] Set staging `CREDENTIALS_ENCRYPTION_KEY`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS`, `NODE_ENV=production`
- [ ] Run automated migrations v1–v9 and verify `GET /health/ready` returns `200`
- [ ] Verify `GET /health/live` and `GET /metrics`
- [ ] Run `createEncryptedBackup` & `restoreEncryptedBackup` drill on staging volume
- [ ] Configure Sandbox/Test credentials for Razorpay, Google Calendar, Cal.com, and Exotel/Twilio
- [ ] Execute multi-user Supabase RLS check
