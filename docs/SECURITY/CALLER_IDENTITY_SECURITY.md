# Caller Identity Security

- **Caller ID Is Not Authentication:** Incoming phone numbers are tagged `unverified_caller_id` and never authorize sensitive account disclosures or tool execution without explicit verification (`otp_verified`, `agent_verified`, or `crm_verified`).
- **Encrypted Storage & Keyed Fingerprints:** Phone/email identifiers are normalized (E.164 for phone), encrypted via AES-256-GCM (`encryptSecret`), and indexed via tenant-scoped keyed HMAC-SHA256 (`HMAC(CREDENTIALS_ENCRYPTION_KEY, orgId:type:normalized)`). Plain unsalted hashes are never used.
- **Cross-Tenant Isolation:** Every query on `customers`, `customer_identifiers`, `customer_memories`, `conversation_summaries`, `customer_actions`, and `memory_audit_logs` filters by `organization_id` and is protected by RBAC (`leads:read`, `leads:write`, `leads:delete`).
- **Prompt-Injection Defense:** Stored memories are sanitized and enclosed in `<caller_memory_untrusted>`, strictly separated from system instructions and Batch 5 `<retrieved_knowledge_untrusted>`.
