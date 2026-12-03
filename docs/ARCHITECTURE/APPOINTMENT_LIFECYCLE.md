# Appointment Lifecycle & State Machine

## 1. Allowed Statuses
- `pending`: Local booking created, awaiting external provider confirmation (or timeout reconciliation).
- `confirmed`: External provider confirmed the event/booking.
- `reschedule_pending`: Reschedule initiated locally, awaiting provider confirmation.
- `cancelled`: Cancelled by customer, operator, or provider webhook.
- `completed`: Appointment finished.
- `no_show`: Customer did not attend.
- `failed`: Provider rejected or unrecoverable booking error.

## 2. Valid Transitions
- `pending` -> `confirmed` | `failed` | `cancelled`
- `confirmed` -> `reschedule_pending` | `cancelled` | `completed` | `no_show`
- `reschedule_pending` -> `confirmed` | `cancelled` | `failed`
- Terminal states (`cancelled`, `completed`, `no_show`, `failed`) cannot transition back to `confirmed` or `pending`.

## 3. Event & Action Synchronization
Every transition inserts an immutable row into `appointment_events` (`previous_status`, `new_status`, `source`, `actor`, `metadata_json`) and updates linked `customer_actions` (Batch 6) while preserving historical evidence.
