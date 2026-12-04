# Remaining Gaps & Go / No-Go Criteria

**Date:** 2026-12-04 | **Baseline Commit:** `1e62113`

## 1. Prioritized Remaining Gaps

### P0 — Critical for Commercial / Live Customer Traffic
1. **Live Bidirectional PSTN Audio Pipeline (`mediaBridge.ts` -> `voice_engine.py` -> `voice/respond`):**
   - `mediaBridge.ts` handles mu-law/PCM16 codecs and barge-in RMS detection, but does not yet stream caller speech to STT -> `voice/respond` -> TTS -> carrier WS output in real time.
2. **Inbound Call Authentication & Org Routing (`routes/telephony.ts` `POST /inbound`):**
   - Must verify Twilio/Exotel webhook signatures on `/inbound` and resolve `organization_id` from the called virtual number.
3. **Meta Lead Ads Webhook Security & Instant Auto-Dial (`routes/leads.ts` `POST /webhook`):**
   - Add `X-Hub-Signature-256` verification and enqueue an outbound call job for speed-to-lead (<18s) when org auto-dial is enabled.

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
