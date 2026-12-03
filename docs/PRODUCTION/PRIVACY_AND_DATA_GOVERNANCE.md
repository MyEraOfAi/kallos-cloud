# Privacy & Data Governance

- **Granular Consent Separation:** `recording`, `transcription`, `ai_processing`, and `persistent_memory` are tracked independently (`memory_consents`). Withdrawing `persistent_memory` stops extraction and enforces `memory_retention_policies` (cascade deletion or documented legal hold).
- **Sensitive Attribute Filtering:** Health, religion, caste, political views, sexual orientation, and financial distress are blocked from caller memory extraction.
- **Encryption at Rest:** Provider credentials, OAuth tokens, and SQLite database backups use AES-256-GCM (`CREDENTIALS_ENCRYPTION_KEY`); phone/email lookup uses tenant-scoped keyed HMAC-SHA256.
- **Compliance Note:** Technical DPDP/TRAI/DLT/GST controls are implemented, but formal legal/regulatory sign-off is required before live commercial launch.
