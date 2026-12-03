import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { CustomerRecord, getCustomerById, lookupCustomerByIdentifier } from './identityService.js';
import { hasPersistentMemoryConsent } from './consentService.js';

const MAX_MEMORY_CONTEXT_CHARS = 1800;
const MIN_CONFIDENCE_FOR_PROMPT = 0.65;

export interface RetrievedMemoryItem {
  id: string;
  memoryType: string;
  content: string;
  evidenceStatus: string;
  confidence: number;
  createdAt: string;
  score: number;
}

export interface RetrievedMemoryContext {
  customer: CustomerRecord | null;
  consentAllowed: boolean;
  consentReason: string;
  memories: RetrievedMemoryItem[];
  recentSummaries: { id: string; callSessionId: string; summary: string; callOutcome: string | null; createdAt: string }[];
  pendingActions: { id: string; actionType: string; actionDescription: string; status: string; dueAt: string | null }[];
  promptBlock: string;
  latencyMs: number;
}

function buildFtsQuery(query: string): string {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"`).join(' OR ');
}

export function retrieveCallerMemoryContext(
  orgId: string,
  input: {
    customerId?: string;
    phone?: string;
    leadId?: string;
    query?: string;
    maxMemories?: number;
  },
  targetDb: DatabaseSync = db
): RetrievedMemoryContext {
  const start = Date.now();
  let customer: CustomerRecord | null = null;

  if (input.customerId) {
    customer = getCustomerById(orgId, input.customerId, targetDb);
  }
  if (!customer && input.phone) {
    customer = lookupCustomerByIdentifier(orgId, 'phone', input.phone, targetDb);
  }
  if (!customer && input.leadId) {
    const byLead = targetDb
      .prepare('SELECT * FROM customers WHERE organization_id = ? AND lead_id = ? AND merged_into_customer_id IS NULL')
      .get(orgId, input.leadId) as CustomerRecord | undefined;
    customer = byLead || null;
  }

  if (!customer) {
    return {
      customer: null,
      consentAllowed: false,
      consentReason: 'no_matching_customer',
      memories: [],
      recentSummaries: [],
      pendingActions: [],
      promptBlock: '',
      latencyMs: Date.now() - start,
    };
  }

  const consent = hasPersistentMemoryConsent(orgId, customer.id, targetDb);
  if (!consent.allowed) {
    return {
      customer,
      consentAllowed: false,
      consentReason: consent.reason,
      memories: [],
      recentSummaries: [],
      pendingActions: [],
      promptBlock: '',
      latencyMs: Date.now() - start,
    };
  }

  const maxMemories = Math.max(1, Math.min(input.maxMemories ?? 6, 12));

  // 1. Recent valid semantic memories (exclude expired, disputed, ai_inference, unverified, low-confidence)
  const allValid = targetDb
    .prepare(
      `SELECT id, memory_type, memory_content, evidence_status, confidence, created_at
       FROM customer_memories
       WHERE organization_id = ?
         AND customer_id = ?
         AND is_active = 1
         AND confidence >= ?
         AND evidence_status IN ('explicit_statement', 'user_corrected')
         AND (expires_at IS NULL OR expires_at > datetime('now'))
       ORDER BY updated_at DESC
       LIMIT 30`
    )
    .all(orgId, customer.id, MIN_CONFIDENCE_FOR_PROMPT) as {
      id: string;
      memory_type: string;
      memory_content: string;
      evidence_status: string;
      confidence: number;
      created_at: string;
    }[];

  // 2. FTS5 boost if query is present
  const ftsBoost = new Map<string, number>();
  const ftsQuery = input.query ? buildFtsQuery(input.query) : '';
  if (ftsQuery) {
    try {
      const ftsRows = targetDb
        .prepare(
          `SELECT memory_id, bm25(customer_memories_fts) AS rank
           FROM customer_memories_fts
           WHERE organization_id = ? AND customer_id = ? AND customer_memories_fts MATCH ?
           ORDER BY rank ASC
           LIMIT 15`
        )
        .all(orgId, customer.id, ftsQuery) as { memory_id: string; rank: number }[];
      ftsRows.forEach((r, idx) => {
        ftsBoost.set(r.memory_id, 1.0 / (idx + 1));
      });
    } catch {
      // Ignore malformed FTS query safely
    }
  }

  // Rank by FTS match + confidence + recency
  const ranked: RetrievedMemoryItem[] = allValid
    .map((m, idx) => {
      const recencyScore = 1.0 / (idx + 1);
      const queryScore = ftsBoost.get(m.id) || 0;
      const typeBoost = m.memory_type === 'support_issue' || m.memory_type === 'follow_up_commitment' ? 0.2 : 0;
      const totalScore = queryScore * 0.5 + m.confidence * 0.3 + recencyScore * 0.2 + typeBoost;
      return {
        id: m.id,
        memoryType: m.memory_type,
        content: m.memory_content,
        evidenceStatus: m.evidence_status,
        confidence: m.confidence,
        createdAt: m.created_at,
        score: Number(totalScore.toFixed(4)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMemories);

  // 3. Recent episodic summaries
  const recentSummaries = targetDb
    .prepare(
      `SELECT id, call_session_id, summary, call_outcome, created_at
       FROM conversation_summaries
       WHERE organization_id = ? AND customer_id = ?
       ORDER BY created_at DESC
       LIMIT 3`
    )
    .all(orgId, customer.id) as {
      id: string;
      call_session_id: string;
      summary: string;
      call_outcome: string | null;
      created_at: string;
    }[];

  // 4. Pending actions
  const pendingActions = targetDb
    .prepare(
      `SELECT id, action_type, action_description, status, due_at
       FROM customer_actions
       WHERE organization_id = ? AND customer_id = ? AND status IN ('pending', 'in_progress')
       ORDER BY created_at DESC
       LIMIT 5`
    )
    .all(orgId, customer.id) as {
      id: string;
      action_type: string;
      action_description: string;
      status: string;
      due_at: string | null;
    }[];

  // 5. Assemble bounded untrusted prompt block (never expose internal IDs or confidence scores)
  const lines: string[] = [];
  lines.push(`Caller Profile: ${customer.display_name} (Identity: ${customer.identity_status}, Preferred Language: ${customer.preferred_language || 'hinglish'})`);
  if (ranked.length > 0) {
    lines.push('Historical Preferences & Facts (may be outdated — confirm with caller before assuming):');
    for (const m of ranked) {
      lines.push(`- [${m.memoryType}] ${m.content}`);
    }
  }
  if (pendingActions.length > 0) {
    lines.push('Open Follow-ups:');
    for (const a of pendingActions) {
      lines.push(`- [${a.action_type}] ${a.action_description}`);
    }
  }
  if (recentSummaries.length > 0) {
    lines.push(`Last Call Summary: ${recentSummaries[0].summary}`);
  }

  let body = lines.join('\n');
  if (body.length > MAX_MEMORY_CONTEXT_CHARS) {
    body = body.slice(0, MAX_MEMORY_CONTEXT_CHARS - 3) + '...';
  }

  const promptBlock =
    ranked.length > 0 || pendingActions.length > 0 || recentSummaries.length > 0
      ? `<caller_memory_untrusted>\n${body}\n</caller_memory_untrusted>`
      : '';

  return {
    customer,
    consentAllowed: true,
    consentReason: 'granted',
    memories: ranked,
    recentSummaries: recentSummaries.map((s) => ({
      id: s.id,
      callSessionId: s.call_session_id,
      summary: s.summary,
      callOutcome: s.call_outcome,
      createdAt: s.created_at,
    })),
    pendingActions: pendingActions.map((a) => ({
      id: a.id,
      actionType: a.action_type,
      actionDescription: a.action_description,
      status: a.status,
      dueAt: a.due_at,
    })),
    promptBlock,
    latencyMs: Date.now() - start,
  };
}
