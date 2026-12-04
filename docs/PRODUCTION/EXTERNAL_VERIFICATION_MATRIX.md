# External Verification Matrix — KallOS Cloud

**Date:** 2026-12-04 | **Baseline Commit:** `1e62113`

| Integration | Code Implemented | Unit / Mock Tested | Real Sandbox / Test Account Connected | Live End-to-End Operation Completed | Exact Blocker |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Supabase Auth & PostgreSQL RLS** | Yes (`jwt.ts`, `db/schema.sql`) | Yes (`batch3.test.mjs`) | No | No | Live `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` |
| **Exotel / Twilio PSTN** | Yes (`exotelProvider.ts`, `twilioProvider.ts`, `webhooks.ts`) | Yes (`batch4.test.mjs`) | No | No | Carrier SID/Token, DLT header/template, virtual number, public HTTPS/WSS |
| **Google TTS (Voice Engine)** | Yes (`tts_providers.py`) | Yes (`test_voice_engine.py`) | Yes | Yes (`test_real_google_tts_synthesis`) | None for baseline synthesis |
| **Sarvam AI / OpenAI TTS & GPT-4o-mini** | Yes (`voice_engine.py`, `routes/voice.ts`) | Yes (fallback tested) | No | No | Live `SARVAM_API_KEY`, `OPENAI_API_KEY` |
| **Google Calendar OAuth** | Yes (`googleCalendarProvider.ts`, `scheduling.ts`) | Yes (`batch7.test.mjs`) | No | No | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, redirect URI |
| **Cal.com OAuth & Webhooks** | Yes (`calComProvider.ts`, `schedulingWebhooks.ts`) | Yes (`batch7.test.mjs`) | No | No | `CALCOM_CLIENT_ID`, `CALCOM_CLIENT_SECRET`, `CALCOM_WEBHOOK_SECRET` |
| **Razorpay Checkout & Webhooks** | Yes (`razorpayProvider.ts`, `billing.ts`, `billingWebhooks.ts`) | Yes (`batch8.test.mjs`) | No | No | `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| **Meta WhatsApp Cloud API** | Yes (`routes/whatsapp.ts`) | No | No | No | `whatsappCloudToken`, `whatsappPhoneId`, approved template |
| **Off-Host Encrypted Backups** | Yes (`backupService.ts`) | Yes (`batch9.test.mjs`) | No | No | S3 / GCS / R2 bucket + IAM upload credentials |
