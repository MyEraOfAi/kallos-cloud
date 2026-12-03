# Telephony Security Controls

1. **No Frontend Phone-Number Trust:** `POST /api/v1/telephony/calls` resolves `leadId`, `agentId`, and `campaignId` strictly from `organization_id`-scoped SQLite records.
2. **Encrypted Org Credentials:** Exotel & Twilio credentials are encrypted at rest via AES-256-GCM and decrypted only inside authorized backend call/webhook handlers for that specific organization.
3. **Signed Provider Webhooks:** `/api/v1/webhooks/exotel` (`X-Exotel-Signature` HMAC-SHA256) and `/api/v1/webhooks/twilio` (`X-Twilio-Signature` HMAC-SHA1) verify signatures against the resolved call's organization credentials before updating any state.
4. **Compliance & Abuse Prevention:** Enforces `dnc_suppression`, TRAI calling hours (`09:00-21:00 IST` when enabled), positive wallet balance, and bounded retry limits (`max_attempts = 3`) in `campaign_jobs`.
