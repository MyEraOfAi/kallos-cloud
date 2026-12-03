# Batch 8 — Billing Audit & Gap Analysis

**Date:** 2026-12-03
**Target:** KallOS Cloud (`D:\TelMind\ai voice agnecy`)

## 1. Existing Billing Surface Audit
1. **`apps/api-gateway/src/routes/billing.ts`:**
   - Exposes `GET /wallet`, `POST /razorpay/order`, `POST /razorpay/verify`, `GET /transactions`.
   - **Critical Gaps Found:**
     - `POST /razorpay/order` fabricates a local `order_` ID and accepts client-submitted `amount`.
     - `POST /razorpay/verify` skips signature verification when `RAZORPAY_KEY_SECRET` is a placeholder (`let isValid = true`) and credits the wallet using client-submitted `amount`.
     - No `billing_plans`, `billing_prices`, `organization_subscriptions`, `billing_invoices`, `billing_entitlements`, or `billing_webhook_events`.
2. **`usage_ledger` (Migration v5):**
   - Tracks per-call `duration_seconds`, `estimated_cost_inr`, `provider_cost_inr`, `final_cost_inr` for PSTN calls, but does not meter AI minutes, TTS characters, knowledge base documents, campaign calls, or appointments, nor does it enforce plan entitlements.
3. **`apps/web/src/components/BillingModal.tsx`:**
   - Only displays prepaid wallet packs and a simulated payment trigger; lacks subscription plans, trial/grace status, usage limit meters, and invoice history.

## 2. Batch 8 Remediation
- Replace insecure verification bypasses with strict server-side HMAC-SHA256 verification and server-side price catalog lookup (`billing_prices` in integer minor units).
- Introduce canonical local billing tables (Migration v9) and a provider-independent `PaymentProvider` abstraction (`RazorpayProvider`).
- Enforce entitlements server-side across `agents.ts`, `knowledge.ts`, `campaigns.ts`, `calls.ts`, and `orgs.ts`.
