# Batch 8 — Razorpay Billing, Subscriptions, Usage Metering & Entitlements Report

**Date:** 2026-12-03
**Status:** Implemented & Verified with Mocked Razorpay Adapter (live Razorpay test/live account & Checkout verification pending real merchant credentials)

## 1. Summary of Changes
- **Migration v9 (`009_billing_subscriptions_and_entitlements`):** Added `billing_plans`, `billing_prices`, `billing_customers`, `organization_subscriptions`, `billing_payments`, `billing_invoices`, `billing_webhook_events`, `billing_entitlements`, `billing_usage_records`, `billing_audit_logs`, and `billing_jobs`.
- **Razorpay Provider (`paymentProvider.ts`, `razorpayProvider.ts`, `paymentProviderRegistry.ts`):** Separate order & subscription workflows, server-side HMAC-SHA256 checkout verification, and raw-body webhook signature verification. Removed the legacy signature-verification bypass in `routes/billing.ts`.
- **Subscription Lifecycle & Entitlements (`subscriptionService.ts`, `entitlementsService.ts`):** Canonical local billing state in integer minor units (`INR`), versioned prices, state machine preventing out-of-order reactivation, immutable `billing_invoices`, and server-side `PLAN_LIMIT_EXCEEDED` (HTTP `402`) enforcement in `agents.ts` and `calls.ts`.
- **Webhooks & UI (`routes/billingWebhooks.ts`, `BillingModal.tsx`, `api.ts`):** Raw-body `x-razorpay-signature` verification, event deduplication, plan catalog, usage meters, and invoice history.

## 2. Verification Results
- `apps/api-gateway` `npm test`: **25/25 passed** (`1239.9608ms`)
- `apps/voice-engine` `python -m unittest discover -s tests -v`: **6/6 passed** (`0.529s`)
- `apps/web`: `voiceAudio.test.mjs` **1/1 passed** (`106.1305ms`), `npm run build` **0 errors** (`5.02s`)
