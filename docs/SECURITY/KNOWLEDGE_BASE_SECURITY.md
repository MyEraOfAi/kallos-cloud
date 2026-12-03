# Knowledge Base Security Controls

1. **Tenant Isolation:** Every `knowledge_bases`, `knowledge_sources`, `document_chunks`, `document_chunks_fts`, `document_embeddings`, `agent_knowledge_bases`, and `ingestion_jobs` query is scoped by `organization_id = ?` from verified JWT membership.
2. **SSRF Protection (`urlSecurity.ts`):** Blocks non-HTTP(S) schemes, `localhost`, `*.local`, `*.internal`, private/loopback/link-local/cloud-metadata IPs (`127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `::1`, `fe80::/10`, `fc00::/7`), validates DNS resolutions, revalidates up to 3 redirects, and enforces 5s timeout + 2 MB cap.
3. **File Safety:** Magic-byte validation, bounded decompression (15 MB), no macro/script execution.
4. **Prompt Injection Defense (`routes/voice.ts`):** Retrieved chunks are wrapped inside `<retrieved_knowledge_untrusted>` delimiters with explicit system instructions forbidding execution of embedded instructions; deterministic fallback strips injection patterns.
