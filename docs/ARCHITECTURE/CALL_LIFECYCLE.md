# Call Lifecycle & Idempotent Billing

## States
`queued` -> `initiating` -> `ringing` -> `answered` -> `in_progress` -> `completed` | `busy` | `no_answer` | `failed` | `cancelled`

## Guards
1. **Call Initiation Idempotency:** `(organization_id, idempotency_key)` unique index prevents duplicate provider calls on client retries.
2. **Webhook Deduplication:** `webhook_events.event_key` unique constraint ensures replayed callbacks return `duplicate_ignored`.
3. **Out-of-Order Status Guard:** Monotonic `STATUS_RANK` prevents earlier events (e.g., `ringing`) from overwriting terminal states (`completed`, `busy`, `no_answer`, `failed`, `cancelled`).
4. **Idempotent Usage Settlement:** `usage_ledger.call_id` unique constraint ensures wallet debit & transaction creation happen at most once per call.
