# Remaining Gaps & Go / No-Go Criteria

**Date:** 2026-12-04 | **Baseline Commit:** `1e62113`

## 1. Prioritized Remaining Gaps

### P0 — External Staging & Live Verification Gates (Local Code Gaps Closed in Batch 10)
*Batch 10 closed the 3 local P0 code gaps (`mediaBridge.ts` STT->LLM->TTS pipeline, `/telephony/inbound` signature + org routing, and `/leads/webhook` `X-Hub-Signature-256` + durable dial queue). Live verification with real provider credentials remains pending:*
1. **Live Bidirectional PSTN Audio Verification** (Exotel/Twilio credentials + public HTTPS/WSS).
2. **Live Meta Lead Ads Webhook Verification** (`META_APP_SECRET` + Meta Lead Form test event).

### P1 — High Priority for Feature Parity & Pilot
4. **Human Call Transfer / Handoff:** Implement `<Dial>` / carrier transfer tool for live escalation to human sales reps.
5. **WhatsApp Dispatch Automated Tests:** Add `routes/whatsapp.ts` unit/mock tests and verify delivery status webhooks.
6. **External Staging Verification:** Execute `EXTERNAL_VERIFICATION_MATRIX.md` against real Supabase, Razorpay Test Mode, Google/Cal.com, Exotel/Twilio sandbox, and S3 off-host backup storage.

### P2 — Medium Priority (Post-Pilot Enhancement)
7. **Custom Per-Agent Data Capture & Custom HTTP Tool Actions** in `AgentStudio.tsx`.
8. **Outbound CRM Connectors** (Zoho CRM, HubSpot, Salesforce) in `IntegrationsHub.tsx`.

---

## 2. Explicit Go / No-Go Criteria

### Staging Release Gate (**CURRENT STATUS: GO / STAGING READY**)
- All Batches 1–9 unit, integration, security, and local DR tests pass (`28/28` Node, `6/6` Python, `1/1` Web, `0` build errors).
- Zero open P0 local code defects.

### Controlled Pilot Gate (**CURRENT STATUS: NO-GO until items below pass**)
1. Staging Docker Compose deployed behind HTTPS with persistent single-writer EBS volume.
2. Off-host encrypted backup uploaded to S3/GCS/R2 and restored in an isolated environment.
3. Live Supabase multi-user RLS verified across 2+ organizations.
4. Real Razorpay Test Mode checkout, subscription activation, and raw-body webhook verified.
5. Real Google Calendar / Cal.com OAuth booking & cancellation verified.
6. Live Exotel/Twilio sandbox call completed with bidirectional audio, DNC check, transcript, caller memory update, and usage ledger deduction.
