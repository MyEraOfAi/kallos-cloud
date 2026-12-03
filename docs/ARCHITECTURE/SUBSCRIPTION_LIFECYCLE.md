# Subscription Lifecycle & State Machine

## 1. Allowed Statuses
- `trialing`: Active free trial period (`trial_start` .. `trial_end`).
- `pending` / `incomplete`: Subscription created, awaiting initial checkout or webhook confirmation.
- `active`: Paid subscription in good standing.
- `past_due`: Renewal payment failed; organization is in configurable grace period (`grace_period_end`).
- `halted`: Grace period expired or Razorpay halted subscription; paid features restricted, data preserved.
- `paused`: Temporarily paused.
- `cancelled`: Cancelled immediately or at period end (`cancel_at_period_end`).
- `expired`: Trial or fixed term ended without renewal.

## 2. Transition Rules
- `trialing` -> `active` | `pending` | `cancelled` | `expired`
- `pending` / `incomplete` -> `active` | `cancelled` | `expired`
- `active` -> `past_due` | `paused` | `cancelled` | `expired`
- `past_due` -> `active` | `halted` | `cancelled`
- `halted` -> `active` | `cancelled` | `expired`
- `paused` -> `active` | `cancelled`
- `cancelled` / `expired` -> `pending` (new reactivation checkout only; old delayed webhooks cannot reactivate a cancelled subscription).
