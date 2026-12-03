# Billing System Design

## 1. Canonical Local State Principle
KallOS Cloud owns the canonical commercial state (`billing_plans`, `billing_prices`, `organization_subscriptions`, `billing_customers`, `billing_payments`, `billing_invoices`, `billing_entitlements`, `billing_usage_records`, `billing_audit_logs`). Razorpay IDs (`cust_...`, `plan_...`, `sub_...`, `order_...`, `pay_...`) are stored strictly as external references.

## 2. Monetary Representation
All monetary amounts are stored as **integer minor units** (`amount_minor`, e.g., `199900` for ₹1,999.00 INR) with explicit `currency` (default `'INR'`). Floating-point arithmetic is never used for billing totals or invoices.

## 3. Security Controls
- Server-side price lookup from `billing_prices`; client-submitted amounts are ignored for plan purchases.
- Separate Checkout verification for Orders (`order_id|payment_id`) and Subscriptions (`payment_id|subscription_id`) using constant-time HMAC-SHA256 comparison.
- Raw request body (`req.rawBody`) HMAC-SHA256 verification for Razorpay webhooks (`x-razorpay-signature`) with event deduplication in `billing_webhook_events`.
