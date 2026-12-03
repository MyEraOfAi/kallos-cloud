# Batch 4 — Telephony Provider Research (Exotel & Twilio)

**Audit Date:** 2026-12-03
**Primary Target:** Exotel (India-first PRI/SIP)
**Secondary Target:** Twilio (Global + India)

---

## 1. Exotel (Primary India Provider)
- **Outbound Call API:** `POST https://{api_key}:{api_token}@{subdomain}/v1/Accounts/{sid}/Calls/connect.json` (Form-urlencoded, Basic Auth).
  - Required fields: `From` (agent/callee or ExoPhone), `To` (customer `+91` number), `CallerId` (DLT-registered ExoPhone virtual number), `Url` (Exotel App/Passthru/Voicebot flow URL), `StatusCallback` (HTTPS callback URL), `StatusCallbackEvents[0]=terminal` or `all`, `Record=true/false`.
- **Call Statuses:** `queued`, `ringing`, `in-progress`, `completed`, `busy`, `no-answer`, `failed`, `canceled`.
- **Media Streaming (Voicebot / AgentStream):** WebSocket (`wss://`) streaming 16-bit linear PCM (`audio/l16`), 8kHz or 16kHz mono, base64-encoded JSON payloads (`event: connected | start | media | dtmf | stop | clear`).
- **Webhook Verification:** Exotel supports HMAC-SHA256 / shared webhook signing secret header (`X-Exotel-Signature` or query token verification) configured per account/app.
- **India Regulatory Constraints:** Requires business KYC (GST/PAN/COI), ExoPhone provisioning, and TRAI DLT Entity + Header + Consent Template registration; commercial calls restricted to `09:00–21:00 IST` (09:00–20:00 IST conservative window) with DNC scrubbing.

## 2. Twilio (Secondary Provider)
- **Outbound Call API:** `POST https://api.twilio.com/2010-04-01/Accounts/{AccountSid}/Calls.json` (Form-urlencoded, Basic Auth `AccountSid:AuthToken`).
  - Required fields: `To`, `From` (Twilio number), `Url` or `Twiml` (e.g. `<Response><Connect><Stream url="wss://..."/></Connect></Response>`), `StatusCallback`, `StatusCallbackEvent` (`initiated`, `ringing`, `answered`, `completed`), `Record`.
- **Call Termination:** `POST /2010-04-01/Accounts/{AccountSid}/Calls/{CallSid}.json` with `Status=completed`.
- **Media Streaming:** Twilio Media Streams WebSocket (`wss://`) using **G.711 mu-law (`audio/x-mulaw`) at 8000 Hz**, 1 channel, base64-encoded JSON frames (`connected`, `start`, `media`, `mark`, `clear`, `stop`).
- **Webhook Verification:** `X-Twilio-Signature` header computed as Base64(HMAC-SHA1(AuthToken, fullWebhookUrl + sortedFormParams)).

## 3. Observed Limitations & Unverified Items
- Live Exotel & Twilio credentials (`EXOTEL_SID`, `EXOTEL_TOKEN`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`) and DLT-registered `+91` numbers are **not yet configured** in `.env`.
- Therefore, all adapter HTTP requests, webhook signatures, and media codec pipelines are verified via automated tests with mocked HTTP/WS endpoints, while **live PSTN call initiation remains unverified until real sandbox/production credentials are supplied**.
