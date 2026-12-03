# Usage Metering & Entitlements Architecture

## 1. Metered Dimensions
- `voice_agents` (active agent count limit)
- `team_members` (organization member count limit)
- `knowledge_base_documents` (ingested KB document count limit)
- `monthly_call_minutes` (outbound + inbound call duration)
- `monthly_tts_characters` (TTS synthesis volume)
- `monthly_campaign_calls` (campaign dial attempts)
- `monthly_appointments` (booked appointments)

## 2. Reservation & Idempotent Recording
- Every `billing_usage_records` row enforces `UNIQUE(organization_id, idempotency_key)` to prevent duplicate metering on webhook or worker retries.
- Pre-call admission checks `checkUsageLimit()` / `reserveUsage()` before dialing; active calls are never terminated mid-call if a threshold is crossed during the call.
- Structured `402` / `403` `PLAN_LIMIT_EXCEEDED` responses include `{ code, featureCode, currentUsage, limit, remaining, upgradeUrl }`.
