# Razorpay Setup Guide

1. Create a Razorpay account and generate API Keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) in **Test Mode** first.
2. Create Subscription Plans in Razorpay Dashboard matching `billing_prices.provider_plan_id` (`rzp_plan_starter_inr`, `rzp_plan_growth_inr`, `rzp_plan_enterprise_inr`).
3. Configure Webhook URL `https://<your-api>/api/v1/billing-webhooks/razorpay` with events:
   - `payment.captured`, `payment.failed`
   - `subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`
4. Set environment variables in `apps/api-gateway/.env`:
   - `RAZORPAY_KEY_ID=...`
   - `RAZORPAY_KEY_SECRET=...`
   - `RAZORPAY_WEBHOOK_SECRET=...`
   - `RAZORPAY_MODE=test`
