# Embedding & Hybrid Retrieval Architecture

- **Embedding Abstraction (`embeddings.ts`):**
  - `LocalNGramEmbeddingProvider` (`local-ngram-256`, 256 dims, L2-normalized word unigrams/bigrams + char 3-grams, zero external API cost).
  - `OpenAIEmbeddingProvider` (`text-embedding-3-small`, 1536 dims).
  - Model name and dimensions are stored per `knowledge_base` and per `document_embeddings` row so incompatible vector dimensions are never mixed.
- **Hybrid Retrieval (`knowledgeService.ts`):**
  - **Lexical:** SQLite FTS5 `BM25` on `document_chunks_fts` with sanitized query tokens (`sanitizeFtsQuery`).
  - **Semantic:** Cosine similarity over `document_embeddings` (`sim >= 0.22` threshold).
  - **Fusion:** Reciprocal Rank Fusion (`k = 60`) + relevance filtering (`minScore`).
