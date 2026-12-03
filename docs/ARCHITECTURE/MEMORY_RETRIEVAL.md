# Hybrid Memory Retrieval

1. **Scope & Consent Gate:** `retrieveCallerMemoryContext()` resolves the customer strictly within `orgId` and verifies `memory_enabled === 1` and `persistent_memory` consent status `=== 'granted'`.
2. **Filtering:** Excludes expired (`expires_at <= datetime('now')`), inactive (`is_active = 0`), disputed, `ai_inference`/`unverified`, and low-confidence (`< 0.65`) records.
3. **Hybrid Ranking:** Combines SQLite FTS5 `bm25(customer_memories_fts)` keyword match (0.5 weight), confidence (0.3), recency (0.2), and priority boost (+0.2) for `support_issue` and `follow_up_commitment`.
4. **Context Assembly:** Combines top 6 semantic memories, top 3 episodic `conversation_summaries`, and top 5 pending `customer_actions` within a strict `1800`-character budget, wrapped in `<caller_memory_untrusted>`.
5. **Measured Benchmark:** `IdentityAcc=1.00`, `Precision@1=1.00`, `Recall@3=1.00`, `AvgLatencyMs=6.48` on controlled evaluation fixtures.
