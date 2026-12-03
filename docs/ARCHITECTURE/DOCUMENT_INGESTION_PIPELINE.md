# Document Ingestion Pipeline

1. **Validation:** Max 5 MB upload, normalized filename, extension + MIME + magic-byte signature verification (`%PDF-`, `PK\x03\x04` for DOCX, null-byte rejection for text).
2. **Extraction (`extractor.ts`):**
   - `.txt`, `.md` (heading-aware sections), `.csv` (header:value rows)
   - `.docx` (bounded ZIP decompression <= 15 MB, `word/document.xml` paragraphs)
   - `.pdf` (plain + FlateDecode `BT...ET` text streams, page numbers preserved; scanned/encrypted PDFs rejected cleanly)
   - Public URLs (SSRF-hardened HTML extraction) and Manual Text / FAQs
3. **Chunking (`chunker.ts`):** Heading-aware recursive splitter (default `800` chars, `120` overlap) preserving tables, FAQ pairs, page numbers, and SHA-256 `content_hash`.
4. **Job Tracking:** Persisted in `knowledge_sources` and `ingestion_jobs` (`queued` -> `processing` -> `ready` | `failed`) with `/reprocess` retry support.
