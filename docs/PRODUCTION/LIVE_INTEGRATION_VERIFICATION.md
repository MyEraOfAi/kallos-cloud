# Live Integration Verification Matrix

| Integration | Implemented | Unit Tested | Mock Tested | Real Account Connected | Live Operation Completed | Remaining Blocker |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **SQLite + Migrations v1–v9** | Yes | Yes | N/A | Local Embedded | Yes | None (single-writer constraint documented) |
| **Supabase Auth & RLS** | Yes | Yes | Yes | Pending | Pending | Live multi-user Supabase project & RLS verification |
| **Voice Engine (TTS)** | Yes | Yes | Yes | Google TTS Verified | Yes (Google TTS) | Sarvam/OpenAI live keys optional for premium voices |
| **Exotel / Twilio PSTN** | Yes | Yes | Yes | No | No | Carrier credentials, DLT/TRAI setup, public HTTPS/WSS |
| **Hybrid RAG (Batch 5)** | Yes | Yes | Yes | Local FTS5 + Embeddings | Yes | Optional OpenAI key for `text-embedding-3-small` |
| **Caller Memory (Batch 6)** | Yes | Yes | Yes | Controlled Fixtures | No (Live Transcripts) | Real PSTN transcripts from Batch 4 |
| **Google Calendar & Cal.com** | Yes | Yes | Yes | No | No | Google & Cal.com OAuth client credentials |
| **Razorpay Billing** | Yes | Yes | Yes | No | No | Razorpay Test/Live merchant keys & webhook secret |


## Staging Verification Run — 2026-12-04T13:28:00+05:30 (Commit `8004a22`)
- `INT-SUP-01` (Live Supabase Multi-User RLS): **BLOCKED** — awaiting live staging Supabase keys.
- `INT-TEL-01` (Live Exotel/Twilio Inbound/Outbound + Audio): **BLOCKED** — awaiting carrier credentials & public HTTPS/WSS.
- `INT-META-01` (Live Meta Lead Ads Webhook): **BLOCKED** — awaiting `META_APP_SECRET` & Meta Lead Form event.
- `INT-CAL-01` (Live Google Calendar & Cal.com OAuth): **BLOCKED** — awaiting OAuth client credentials.
- `INT-PAY-01` (Live Razorpay Test-Mode Checkout & Webhooks): **BLOCKED** — awaiting `rzp_test_...` keys & webhook secret.
- `INT-BKP-01` (Off-Host S3/GCS/R2 Backup & Restore): **BLOCKED** — awaiting off-host bucket credentials.
