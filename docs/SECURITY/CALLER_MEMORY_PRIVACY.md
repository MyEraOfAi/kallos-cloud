# Caller Memory Privacy & Retention

- **Granular Consents:** `recording`, `transcription`, `ai_processing`, and `persistent_memory` are tracked independently in `memory_consents`. Recording consent never implies persistent memory storage.
- **Withdrawal Enforcement:** `POST /api/v1/memory/customers/:id/consents/withdraw` marks `persistent_memory` as `withdrawn`, disables `customers.memory_enabled`, and checks `memory_retention_policies`:
  - If `legal_hold = 1`: preserves records and records `legal_hold_reason` in `memory_audit_logs`.
  - Otherwise (when `auto_delete_on_withdrawal = 1`): deletes `customer_memories`, `customer_memories_fts`, `conversation_summaries`, cancels pending `customer_actions`, and logs the state in `memory_audit_logs`.
- **Sensitive Data Ban:** Health, religion, caste, political views, sexual orientation, and financial distress attributes are blocked at extraction and manual-edit boundaries.
- **Auditability:** All profile creations, corrections, merges, consent changes, withdrawals, memory edits, and deletions write immutable rows to `memory_audit_logs`.
