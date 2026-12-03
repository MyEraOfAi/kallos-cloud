import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db, CrossTenantAccessError, getAgentById } from '../db.js';
import { extractDocumentBuffer, extractHtmlText, ExtractedSection } from './extractor.js';
import { fetchSafePublicUrl, DnsLookupFn } from './urlSecurity.js';
import { chunkSections } from './chunker.js';
import { LocalNGramEmbeddingProvider, cosineSimilarity, EmbeddingProvider } from './embeddings.js';

const defaultEmbedder = new LocalNGramEmbeddingProvider();

function sha256(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function sanitizeFtsQuery(query: string): string {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0d7f\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"`).join(' OR ');
}

export function createKnowledgeBase(
  orgId: string,
  input: { name: string; description?: string },
  targetDb: DatabaseSync = db
) {
  const id = `kb_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO knowledge_bases (id, organization_id, name, description, embedding_model, embedding_dimensions, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ready')`
    )
    .run(id, orgId, input.name.trim(), (input.description || '').trim(), defaultEmbedder.modelName, defaultEmbedder.dimensions);

  return getKnowledgeBaseById(orgId, id, targetDb)!;
}

export function listKnowledgeBases(orgId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      `SELECT kb.*,
              (SELECT count(*) FROM knowledge_sources s WHERE s.knowledge_base_id = kb.id AND s.organization_id = kb.organization_id) as source_count
       FROM knowledge_bases kb
       WHERE kb.organization_id = ?
       ORDER BY kb.created_at DESC`
    )
    .all(orgId);
}

export function getKnowledgeBaseById(orgId: string, kbId: string, targetDb: DatabaseSync = db) {
  return (
    targetDb
      .prepare(
        `SELECT kb.*,
                (SELECT count(*) FROM knowledge_sources s WHERE s.knowledge_base_id = kb.id AND s.organization_id = kb.organization_id) as source_count
         FROM knowledge_bases kb
         WHERE kb.id = ? AND kb.organization_id = ?`
      )
      .get(kbId, orgId) || null
  );
}

export function updateKnowledgeBase(
  orgId: string,
  kbId: string,
  updates: { name?: string; description?: string },
  targetDb: DatabaseSync = db
) {
  const existing = getKnowledgeBaseById(orgId, kbId, targetDb) as any;
  if (!existing) return null;
  targetDb
    .prepare("UPDATE knowledge_bases SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
    .run(
      updates.name !== undefined ? updates.name.trim() : existing.name,
      updates.description !== undefined ? updates.description.trim() : existing.description,
      kbId,
      orgId
    );
  return getKnowledgeBaseById(orgId, kbId, targetDb);
}

export function deleteKnowledgeBase(orgId: string, kbId: string, targetDb: DatabaseSync = db): boolean {
  const existing = getKnowledgeBaseById(orgId, kbId, targetDb);
  if (!existing) return false;
  targetDb.exec('BEGIN IMMEDIATE');
  try {
    targetDb.prepare('DELETE FROM document_chunks_fts WHERE knowledge_base_id = ? AND organization_id = ?').run(kbId, orgId);
    targetDb.prepare('DELETE FROM knowledge_bases WHERE id = ? AND organization_id = ?').run(kbId, orgId);
    targetDb.exec('COMMIT');
    return true;
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }
}

export function listKnowledgeSources(orgId: string, kbId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      `SELECT id, organization_id, knowledge_base_id, source_type, source_name, original_filename, source_url,
              mime_type, file_hash, version, processing_status, error_message, chunk_count, created_at, updated_at
       FROM knowledge_sources
       WHERE knowledge_base_id = ? AND organization_id = ?
       ORDER BY created_at DESC`
    )
    .all(kbId, orgId);
}

export function getKnowledgeSourceById(orgId: string, kbId: string, sourceId: string, targetDb: DatabaseSync = db) {
  return (
    targetDb
      .prepare('SELECT * FROM knowledge_sources WHERE id = ? AND knowledge_base_id = ? AND organization_id = ?')
      .get(sourceId, kbId, orgId) || null
  );
}

export function deleteKnowledgeSource(orgId: string, kbId: string, sourceId: string, targetDb: DatabaseSync = db): boolean {
  const existing = getKnowledgeSourceById(orgId, kbId, sourceId, targetDb);
  if (!existing) return false;
  targetDb.exec('BEGIN IMMEDIATE');
  try {
    targetDb.prepare('DELETE FROM document_chunks_fts WHERE source_id = ? AND organization_id = ?').run(sourceId, orgId);
    targetDb.prepare('DELETE FROM knowledge_sources WHERE id = ? AND knowledge_base_id = ? AND organization_id = ?').run(sourceId, kbId, orgId);
    targetDb.exec('COMMIT');
    return true;
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }
}

export function listIngestionJobs(orgId: string, kbId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare('SELECT * FROM ingestion_jobs WHERE knowledge_base_id = ? AND organization_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(kbId, orgId);
}

async function indexSectionsForSource(
  orgId: string,
  kbId: string,
  sourceId: string,
  jobId: string,
  sections: ExtractedSection[],
  embedder: EmbeddingProvider = defaultEmbedder,
  targetDb: DatabaseSync = db
) {
  const started = Date.now();
  targetDb
    .prepare("UPDATE ingestion_jobs SET status = 'processing', attempts = attempts + 1, updated_at = datetime('now') WHERE id = ?")
    .run(jobId);
  targetDb
    .prepare("UPDATE knowledge_sources SET processing_status = 'processing', error_message = NULL, updated_at = datetime('now') WHERE id = ?")
    .run(sourceId);

  try {
    const chunks = chunkSections(sections);
    if (chunks.length === 0) {
      throw new Error('Document produced zero indexable chunks');
    }

    const vectors = await embedder.embedBatch(chunks.map((c) => c.content));

    targetDb.exec('BEGIN IMMEDIATE');
    try {
      // Clear any previous chunks for reprocess idempotency
      targetDb.prepare('DELETE FROM document_chunks_fts WHERE source_id = ? AND organization_id = ?').run(sourceId, orgId);
      targetDb.prepare('DELETE FROM document_chunks WHERE source_id = ? AND organization_id = ?').run(sourceId, orgId);

      const insertChunk = targetDb.prepare(`
        INSERT INTO document_chunks (id, organization_id, knowledge_base_id, source_id, chunk_index, section_title, page_number, content, content_hash, token_count, metadata_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertFts = targetDb.prepare(`
        INSERT INTO document_chunks_fts (chunk_id, organization_id, knowledge_base_id, source_id, section_title, content)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const insertEmb = targetDb.prepare(`
        INSERT INTO document_embeddings (id, organization_id, knowledge_base_id, chunk_id, embedding_model, embedding_dimensions, embedding_vector)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        const chunkId = `chk_${crypto.randomUUID()}`;
        insertChunk.run(
          chunkId,
          orgId,
          kbId,
          sourceId,
          ch.chunkIndex,
          ch.sectionTitle,
          ch.pageNumber ?? null,
          ch.content,
          ch.contentHash,
          ch.tokenCount,
          JSON.stringify({ pageNumber: ch.pageNumber ?? null, sectionTitle: ch.sectionTitle })
        );
        insertFts.run(chunkId, orgId, kbId, sourceId, ch.sectionTitle, ch.content);
        insertEmb.run(
          `emb_${crypto.randomUUID()}`,
          orgId,
          kbId,
          chunkId,
          embedder.modelName,
          embedder.dimensions,
          JSON.stringify(vectors[i])
        );
      }

      const durationMs = Date.now() - started;
      targetDb
        .prepare("UPDATE knowledge_sources SET processing_status = 'ready', chunk_count = ?, updated_at = datetime('now') WHERE id = ?")
        .run(chunks.length, sourceId);
      targetDb
        .prepare("UPDATE ingestion_jobs SET status = 'ready', duration_ms = ?, error_message = NULL, updated_at = datetime('now') WHERE id = ?")
        .run(durationMs, jobId);

      targetDb.exec('COMMIT');
    } catch (err) {
      targetDb.exec('ROLLBACK');
      throw err;
    }

    return { chunkCount: chunks.length, durationMs: Date.now() - started };
  } catch (err: any) {
    const msg = err?.message || 'Ingestion failed';
    targetDb
      .prepare("UPDATE knowledge_sources SET processing_status = 'failed', error_message = ?, updated_at = datetime('now') WHERE id = ?")
      .run(msg, sourceId);
    targetDb
      .prepare("UPDATE ingestion_jobs SET status = 'failed', error_message = ?, duration_ms = ?, updated_at = datetime('now') WHERE id = ?")
      .run(msg, Date.now() - started, jobId);
    throw err;
  }
}

export async function ingestFileSource(
  orgId: string,
  kbId: string,
  input: { filename: string; mimeType?: string; buffer: Buffer },
  targetDb: DatabaseSync = db,
  embedder: EmbeddingProvider = defaultEmbedder
) {
  const kb = getKnowledgeBaseById(orgId, kbId, targetDb);
  if (!kb) return null;

  const extracted = extractDocumentBuffer(input.filename, input.mimeType, input.buffer);
  const fileHash = sha256(input.buffer);

  const duplicate = targetDb
    .prepare('SELECT id FROM knowledge_sources WHERE knowledge_base_id = ? AND file_hash = ?')
    .get(kbId, fileHash) as { id: string } | undefined;
  if (duplicate) {
    const err: any = new Error('Duplicate document already exists in this knowledge base');
    err.status = 409;
    throw err;
  }

  const sourceId = `src_${crypto.randomUUID()}`;
  const jobId = `ing_${crypto.randomUUID()}`;

  targetDb
    .prepare(
      `INSERT INTO knowledge_sources (id, organization_id, knowledge_base_id, source_type, source_name, original_filename, mime_type, file_hash, raw_content, processing_status)
       VALUES (?, ?, ?, 'file', ?, ?, ?, ?, ?, 'queued')`
    )
    .run(sourceId, orgId, kbId, extracted.normalizedFilename, extracted.normalizedFilename, input.mimeType || 'text/plain', fileHash, JSON.stringify(extracted.sections));

  targetDb
    .prepare(
      `INSERT INTO ingestion_jobs (id, organization_id, knowledge_base_id, source_id, status)
       VALUES (?, ?, ?, ?, 'queued')`
    )
    .run(jobId, orgId, kbId, sourceId);

  const stats = await indexSectionsForSource(orgId, kbId, sourceId, jobId, extracted.sections, embedder, targetDb);
  return { source: getKnowledgeSourceById(orgId, kbId, sourceId, targetDb), ...stats };
}

export async function ingestTextSource(
  orgId: string,
  kbId: string,
  input: { name: string; content: string; sourceType?: 'text' | 'faq' },
  targetDb: DatabaseSync = db,
  embedder: EmbeddingProvider = defaultEmbedder
) {
  const kb = getKnowledgeBaseById(orgId, kbId, targetDb);
  if (!kb) return null;

  const cleaned = (input.content || '').trim();
  if (!cleaned) {
    const err: any = new Error('Text content must not be empty');
    err.status = 400;
    throw err;
  }

  const fileHash = sha256(cleaned);
  const duplicate = targetDb
    .prepare('SELECT id FROM knowledge_sources WHERE knowledge_base_id = ? AND file_hash = ?')
    .get(kbId, fileHash);
  if (duplicate) {
    const err: any = new Error('Duplicate text source already exists in this knowledge base');
    err.status = 409;
    throw err;
  }

  const sections: ExtractedSection[] = [{ title: input.name.trim(), text: cleaned }];
  const sourceId = `src_${crypto.randomUUID()}`;
  const jobId = `ing_${crypto.randomUUID()}`;

  targetDb
    .prepare(
      `INSERT INTO knowledge_sources (id, organization_id, knowledge_base_id, source_type, source_name, mime_type, file_hash, raw_content, processing_status)
       VALUES (?, ?, ?, ?, ?, 'text/plain', ?, ?, 'queued')`
    )
    .run(sourceId, orgId, kbId, input.sourceType || 'text', input.name.trim(), fileHash, JSON.stringify(sections));

  targetDb
    .prepare('INSERT INTO ingestion_jobs (id, organization_id, knowledge_base_id, source_id, status) VALUES (?, ?, ?, ?, ?)')
    .run(jobId, orgId, kbId, sourceId, 'queued');

  const stats = await indexSectionsForSource(orgId, kbId, sourceId, jobId, sections, embedder, targetDb);
  return { source: getKnowledgeSourceById(orgId, kbId, sourceId, targetDb), ...stats };
}

export async function ingestUrlSource(
  orgId: string,
  kbId: string,
  input: { url: string; name?: string },
  options: { dnsLookup?: DnsLookupFn; fetchFn?: typeof fetch } = {},
  targetDb: DatabaseSync = db,
  embedder: EmbeddingProvider = defaultEmbedder
) {
  const kb = getKnowledgeBaseById(orgId, kbId, targetDb);
  if (!kb) return null;

  const fetched = await fetchSafePublicUrl(input.url, options);
  const sections = fetched.contentType.includes('html')
    ? extractHtmlText(fetched.body, input.name || fetched.finalUrl)
    : [{ title: input.name || fetched.finalUrl, text: fetched.body.trim() }];

  const fileHash = sha256(fetched.body);
  const duplicate = targetDb
    .prepare('SELECT id FROM knowledge_sources WHERE knowledge_base_id = ? AND file_hash = ?')
    .get(kbId, fileHash);
  if (duplicate) {
    const err: any = new Error('Duplicate URL content already indexed in this knowledge base');
    err.status = 409;
    throw err;
  }

  const sourceId = `src_${crypto.randomUUID()}`;
  const jobId = `ing_${crypto.randomUUID()}`;

  targetDb
    .prepare(
      `INSERT INTO knowledge_sources (id, organization_id, knowledge_base_id, source_type, source_name, source_url, mime_type, file_hash, raw_content, processing_status)
       VALUES (?, ?, ?, 'url', ?, ?, ?, ?, ?, 'queued')`
    )
    .run(sourceId, orgId, kbId, (input.name || sections[0]?.title || fetched.finalUrl).slice(0, 120), fetched.finalUrl, fetched.contentType, fileHash, JSON.stringify(sections));

  targetDb
    .prepare('INSERT INTO ingestion_jobs (id, organization_id, knowledge_base_id, source_id, status) VALUES (?, ?, ?, ?, ?)')
    .run(jobId, orgId, kbId, sourceId, 'queued');

  const stats = await indexSectionsForSource(orgId, kbId, sourceId, jobId, sections, embedder, targetDb);
  return { source: getKnowledgeSourceById(orgId, kbId, sourceId, targetDb), ...stats };
}

export async function reprocessKnowledgeSource(
  orgId: string,
  kbId: string,
  sourceId: string,
  targetDb: DatabaseSync = db,
  embedder: EmbeddingProvider = defaultEmbedder
) {
  const source = getKnowledgeSourceById(orgId, kbId, sourceId, targetDb) as any;
  if (!source) return null;

  const sections = JSON.parse(source.raw_content || '[]') as ExtractedSection[];
  const jobId = `ing_${crypto.randomUUID()}`;
  targetDb
    .prepare('INSERT INTO ingestion_jobs (id, organization_id, knowledge_base_id, source_id, status) VALUES (?, ?, ?, ?, ?)')
    .run(jobId, orgId, kbId, sourceId, 'queued');

  const stats = await indexSectionsForSource(orgId, kbId, sourceId, jobId, sections, embedder, targetDb);
  return { source: getKnowledgeSourceById(orgId, kbId, sourceId, targetDb), ...stats };
}

export interface RetrievedChunkResult {
  chunkId: string;
  knowledgeBaseId: string;
  sourceId: string;
  sourceName: string;
  sectionTitle: string;
  pageNumber: number | null;
  content: string;
  score: number;
  lexicalScore: number;
  semanticScore: number;
}

/**
 * Hybrid Lexical (SQLite FTS5) + Semantic (Cosine Similarity) Retrieval with Reciprocal Rank Fusion (RRF).
 */
export async function searchKnowledgeBases(
  orgId: string,
  kbIds: string[],
  query: string,
  options: { topK?: number; minScore?: number; embedder?: EmbeddingProvider } = {},
  targetDb: DatabaseSync = db
): Promise<{ results: RetrievedChunkResult[]; latencyMs: number }> {
  const started = Date.now();
  if (!kbIds || kbIds.length === 0 || !query.trim()) {
    return { results: [], latencyMs: 0 };
  }

  const topK = Math.min(Math.max(options.topK ?? 4, 1), 20);
  const minScore = options.minScore ?? 0.01;
  const embedder = options.embedder || defaultEmbedder;
  const placeholders = kbIds.map(() => '?').join(', ');

  // 1. Lexical FTS5 Search (Tenant-Scoped)
  const ftsQuery = sanitizeFtsQuery(query);
  const lexicalRanks = new Map<string, number>();
  if (ftsQuery) {
    const ftsRows = targetDb
      .prepare(
        `SELECT chunk_id, bm25(document_chunks_fts) as rank_score
         FROM document_chunks_fts
         WHERE document_chunks_fts MATCH ?
           AND organization_id = ?
           AND knowledge_base_id IN (${placeholders})
         ORDER BY rank_score ASC
         LIMIT 20`
      )
      .all(ftsQuery, orgId, ...kbIds) as { chunk_id: string; rank_score: number }[];

    ftsRows.forEach((r, idx) => {
      lexicalRanks.set(r.chunk_id, idx + 1);
    });
  }

  // 2. Semantic Vector Search (Tenant-Scoped, Matching Model & Dimensions)
  const [queryVec] = await embedder.embedBatch([query]);
  const embRows = targetDb
    .prepare(
      `SELECT e.chunk_id, e.embedding_vector, c.knowledge_base_id, c.source_id, c.section_title, c.page_number, c.content, s.source_name
       FROM document_embeddings e
       INNER JOIN document_chunks c ON c.id = e.chunk_id AND c.organization_id = e.organization_id
       INNER JOIN knowledge_sources s ON s.id = c.source_id AND s.organization_id = c.organization_id
       WHERE e.organization_id = ?
         AND e.knowledge_base_id IN (${placeholders})
         AND e.embedding_model = ?
         AND e.embedding_dimensions = ?`
    )
    .all(orgId, ...kbIds, embedder.modelName, embedder.dimensions) as any[];

  const semanticScored = embRows
    .map((row) => {
      const vec = JSON.parse(row.embedding_vector) as number[];
      const sim = cosineSimilarity(queryVec, vec);
      return { row, sim };
    })
    .filter((item) => item.sim >= 0.22)
    .sort((a, b) => b.sim - a.sim);

  const semanticRanks = new Map<string, { rank: number; sim: number }>();
  semanticScored.slice(0, 20).forEach((item, idx) => {
    semanticRanks.set(item.row.chunk_id, { rank: idx + 1, sim: item.sim });
  });

  // 3. Reciprocal Rank Fusion (k = 60)
  const RRF_K = 60;
  const rowMap = new Map<string, any>();
  for (const r of embRows) rowMap.set(r.chunk_id, r);

  const fused: RetrievedChunkResult[] = [];
  for (const [chunkId, row] of rowMap.entries()) {
    const lexRank = lexicalRanks.get(chunkId);
    const semEntry = semanticRanks.get(chunkId);
    if (!lexRank && !semEntry) continue;

    const rrfScore =
      (lexRank ? 1 / (RRF_K + lexRank) : 0) +
      (semEntry ? 1 / (RRF_K + semEntry.rank) : 0);

    // Relevance filter: must either match lexically OR have meaningful semantic similarity
    if (rrfScore < minScore) continue;

    fused.push({
      chunkId,
      knowledgeBaseId: row.knowledge_base_id,
      sourceId: row.source_id,
      sourceName: row.source_name,
      sectionTitle: row.section_title,
      pageNumber: row.page_number ?? null,
      content: row.content,
      score: Number(rrfScore.toFixed(5)),
      lexicalScore: lexRank ? Number((1 / lexRank).toFixed(4)) : 0,
      semanticScore: semEntry ? Number(semEntry.sim.toFixed(4)) : 0,
    });
  }

  fused.sort((a, b) => b.score - a.score);
  return {
    results: fused.slice(0, topK),
    latencyMs: Date.now() - started,
  };
}

// ----------------- AGENT KNOWLEDGE BASE ATTACHMENT -----------------
export function attachKnowledgeBaseToAgent(
  orgId: string,
  agentId: string,
  kbId: string,
  config: { topK?: number; minScore?: number; groundingMode?: 'strict' | 'balanced'; fallbackMessage?: string } = {},
  targetDb: DatabaseSync = db
) {
  const agent = getAgentById(orgId, agentId, targetDb);
  if (!agent) {
    throw new CrossTenantAccessError('Agent does not belong to this organization');
  }
  const kb = getKnowledgeBaseById(orgId, kbId, targetDb);
  if (!kb) {
    throw new CrossTenantAccessError('Knowledge base does not belong to this organization');
  }

  const id = `akb_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO agent_knowledge_bases (id, organization_id, agent_id, knowledge_base_id, top_k, min_score, grounding_mode, fallback_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(agent_id, knowledge_base_id) DO UPDATE SET
         top_k = excluded.top_k,
         min_score = excluded.min_score,
         grounding_mode = excluded.grounding_mode,
         fallback_message = excluded.fallback_message`
    )
    .run(
      id,
      orgId,
      agentId,
      kbId,
      config.topK ?? 4,
      config.minScore ?? 0.01,
      config.groundingMode || 'strict',
      config.fallbackMessage || 'I do not have verified information on that right now. Let me have our specialist follow up with you.'
    );

  return getAgentKnowledgeBases(orgId, agentId, targetDb);
}

export function detachKnowledgeBaseFromAgent(
  orgId: string,
  agentId: string,
  kbId: string,
  targetDb: DatabaseSync = db
): boolean {
  const res = targetDb
    .prepare('DELETE FROM agent_knowledge_bases WHERE organization_id = ? AND agent_id = ? AND knowledge_base_id = ?')
    .run(orgId, agentId, kbId);
  return Number(res.changes) > 0;
}

export function getAgentKnowledgeBases(orgId: string, agentId: string, targetDb: DatabaseSync = db) {
  return targetDb
    .prepare(
      `SELECT akb.*, kb.name as kb_name, kb.description as kb_description
       FROM agent_knowledge_bases akb
       INNER JOIN knowledge_bases kb ON kb.id = akb.knowledge_base_id AND kb.organization_id = akb.organization_id
       WHERE akb.agent_id = ? AND akb.organization_id = ?`
    )
    .all(agentId, orgId) as any[];
}
