# Memory Extraction Pipeline

1. **Trigger:** `POST /api/v1/calls/:id/end` or terminal `completed` webhook enqueues an idempotent row in `memory_extraction_jobs` (`UNIQUE(call_session_id)`).
2. **Worker (`jobWorker.ts`):** Recovers stuck `processing` jobs on restart, loads the call session & transcript, resolves or creates the organization-scoped customer (`resolveOrCreateCustomer`), and verifies `persistent_memory` consent.
3. **Extraction (`extractionService.ts`):** Parses customer turns for product interests, budgets, communication preferences, previous requests, callback commitments, and unresolved support issues. Every candidate memory must carry a transcript `sourceReference`.
4. **Safety Filters:** Rejects sensitive personal attributes (medical conditions, religion, caste, political views, sexual orientation, financial distress) and strips prompt-injection phrases.
5. **Deduplication & Persistence:** Deduplicates active memories by `(organization_id, customer_id, memory_type, normalized_value)` and writes to `customer_memories`, `customer_memories_fts`, `conversation_summaries`, `customer_actions`, and `memory_audit_logs` inside a single SQLite transaction.
