# Telephony & Real-Time PSTN Architecture

```
Authenticated User / Campaign Worker
  │  POST /api/v1/telephony/calls (leadId, agentId, campaignId, idempotencyKey)
  ▼
Node API Gateway (apps/api-gateway)
  │  1. JWT Auth + Org Membership + RBAC (calls:trigger)
  │  2. Resolve lead, agent, campaign from tenant-scoped SQLite (rejects cross-tenant IDs)
  │  3. Check DNC suppression, calling hours (09:00-20:00 IST), wallet balance, idempotency_key
  │  4. Decrypt org's Exotel/Twilio credentials (AES-256-GCM)
  ▼
TelephonyProvider Adapter (ExotelProvider / TwilioProvider)
  │  Outbound REST API -> returns providerCallId
  ▼
Real PSTN Network ──► Customer Phone
  │
  ├──► Status Webhooks: POST /api/v1/webhooks/exotel | /twilio
  │      - Signature verification (HMAC-SHA1 / HMAC-SHA256)
  │      - Idempotent webhook_events deduplication
  │      - Out-of-order state guard -> call_sessions update
  │      - Idempotent usage_ledger & wallet debit
  │
  └──► Media Stream WebSocket: WS /ws/telephony/media/:provider
         - Twilio: 8kHz G.711 mu-law <-> PCM16
         - Exotel: 8kHz/16kHz PCM16
         - Bounded audio buffer + barge-in clear + timeout cleanup
```
