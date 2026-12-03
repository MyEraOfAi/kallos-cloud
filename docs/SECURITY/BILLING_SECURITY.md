# Billing Security Architecture

- **No Client-Trusted Prices:** Checkout initiation loads `amount_minor` and `currency` strictly from `billing_prices` on the server.
- **Strict Signature Verification:** Both `/checkout/verify-order` (`order_id|payment_id`) and `/checkout/verify-subscription` (`payment_id|subscription_id`) use constant-time HMAC-SHA256 verification against locally persisted `provider_order_id` / `provider_subscription_id`. Missing Razorpay credentials return HTTP `503` (never bypassed).
- **Raw-Body Webhook Verification:** `/api/v1/billing-webhooks/razorpay` verifies `x-razorpay-signature` against `req.rawBody` and deduplicates `provider_event_id` in `billing_webhook_events`.
- **Tenant Isolation:** Organization ownership is resolved strictly from local `organization_subscriptions` / `billing_payments` records, never webhook payload notes.
