# Caller Memory & Conversation Intelligence Architecture

## 1. Five-Layer Memory Model

1. **Layer 1 — Identity & Profile (`customers`, `customer_identifiers`)**
   - Organization-scoped customer entity optionally linked to `leads.id`.
   - Identifiers (`phone`, `email`) normalized (E.164 for phone), encrypted via AES-256-GCM (`encryptSecret`), and indexed via tenant-scoped keyed HMAC-SHA256 (`HMAC(CREDENTIALS_ENCRYPTION_KEY, orgId + ':' + type + ':' + normalized)`).
   - `verification_status`: `unverified_caller_id` | `otp_verified` | `agent_verified` | `crm_verified`. Caller ID alone never grants access to sensitive account records.
2. **Layer 2 — Episodic Memory (`conversation_summaries`)**
   - Per-call structured summary: `summary`, `unresolved_issues` (JSON), `commitments` (JSON), `call_outcome`, `call_session_id`.
3. **Layer 3 — Semantic Memory (`customer_memories` + `customer_memories_fts`)**
   - Categories: `preference`, `product_interest`, `confirmed_fact`, `previous_request`, `support_issue`, `follow_up_commitment`.
   - Evidence statuses: `explicit_statement`, `indirect_suggestion`, `ai_inference`, `unverified`.
   - Only `explicit_statement` (and `confirmed_fact` / `preference` / `product_interest` / `previous_request` / `support_issue` / `follow_up_commitment` above confidence threshold `>= 0.65`) are injected into live conversation prompts.
   - Sensitive personal attributes (health, religion, political views, sexual orientation, financial vulnerability) are rejected by extraction & validation guards.
4. **Layer 4 — Working Memory**
   - In-call conversation `history` (bounded to last 10 turns) + active session metadata; never persisted verbatim as semantic memory.
5. **Layer 5 — Pending Actions (`customer_actions`)**
   - `callback_requested`, `quotation_promised`, `support_unresolved`, `info_requested`, `follow_up_required`.
   - Compatible with future Google Calendar / Cal.com integrations (`due_at`, `reminder_metadata`).
   - Never auto-triggers outbound calls; future outbound execution must pass Batch 4 DNC, consent, calling-window, RBAC, and wallet checks.

## 2. Consent, Retention & Audit

- Separate consent types: `recording`, `transcription`, `ai_processing`, `persistent_memory`.
- `persistent_memory` defaults to explicit check: if denied or withdrawn, new semantic/episodic extraction is blocked.
- Withdrawing `persistent_memory` consent triggers policy-driven deletion/anonymization of `customer_memories`, `customer_memories_fts`, `conversation_summaries`, and derived identifiers while logging an immutable `memory_audit_logs` entry.
- Configurable `memory_retention_policies` per organization (`retention_days`, `auto_delete_on_withdrawal`, `legal_hold`).
