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
