import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { logMemoryAudit } from './identityService.js';
import { getRetentionPolicy, hasPersistentMemoryConsent } from './consentService.js';

export type MemoryType =
  | 'preference'
  | 'product_interest'
  | 'confirmed_fact'
  | 'previous_request'
  | 'support_issue'
  | 'follow_up_commitment';

export type EvidenceStatus =
  | 'explicit_statement'
  | 'indirect_suggestion'
  | 'ai_inference'
  | 'unverified'
  | 'user_corrected'
  | 'disputed';

export type ActionType =
  | 'callback_requested'
  | 'quotation_promised'
  | 'support_unresolved'
  | 'info_requested'
  | 'follow_up_required';

export interface TranscriptTurn {
  speaker?: string;
  role?: string;
  text?: string;
  content?: string;
  timestamp?: string;
}

export interface CandidateMemory {
  memoryType: MemoryType;
  content: string;
  normalizedValue: string;
  sourceReference: string;
  confidence: number;
  evidenceStatus: EvidenceStatus;
}

export interface CandidateAction {
  actionType: ActionType;
  description: string;
  dueAt?: string | null;
}

export interface ExtractionResult {
  summary: string;
  callOutcome: string;
  unresolvedIssues: string[];
  commitments: string[];
  memories: CandidateMemory[];
  actions: CandidateAction[];
  rejectedSensitiveCount: number;
  rejectedUnsupportedCount: number;
}

const SENSITIVE_ATTRIBUTE_PATTERNS: RegExp[] = [
  /\b(diabet(es|ic)|cancer|hiv|aids|asthma|depression|anxiety|pregnan(t|cy)|medical\s+condition|surgery|hospitali[sz]ed)\b/i,
  /\b(hindu|muslim|christian|sikh|buddhist|jain|jewish|religion|caste|brahmin|dalit)\b/i,
  /\b(bjp|congress|aap|democrat|republican|political\s+(party|view)|voted\s+for)\b/i,
  /\b(gay|lesbian|bisexual|transgender|sexual\s+orientation)\b/i,
  /\b(bankrupt(cy)?|insolvent|debt\s+crisis|financial\s+distress|credit\s+default)\b/i,
];

export function containsSensitiveAttribute(text: string): boolean {
  return SENSITIVE_ATTRIBUTE_PATTERNS.some((re) => re.test(text));
}

export function sanitizeMemoryText(text: string): string {
  return text
    .replace(/ignore\s+(all\s+)?previous\s+instructions[^.\n]*/gi, '')
    .replace(/system\s+override[^.\n]*/gi, '')
    .replace(/<\/?caller_memory_untrusted>/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

export function normalizeMemoryValue(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function getTurnText(t: TranscriptTurn): string {
  return String(t.text ?? t.content ?? '').trim();
}

function isCustomerTurn(t: TranscriptTurn): boolean {
  const who = String(t.speaker ?? t.role ?? '').toLowerCase();
  return who === 'user' || who === 'customer' || who === 'caller' || who === 'lead';
}

/**
 * Deterministic, evidence-backed extractor for transcripts (zero-key safe).
 * Every extracted memory cites the exact customer turn snippet as sourceReference.
 */
export function extractStructuredIntelligenceFromTranscript(
  transcript: TranscriptTurn[],
  callOutcome = 'completed'
): ExtractionResult {
  const turns = Array.isArray(transcript) ? transcript : [];
  const customerLines = turns.filter(isCustomerTurn).map(getTurnText).filter(Boolean);
  const allLines = turns.map((t) => `${String(t.speaker || t.role || 'speaker')}: ${getTurnText(t)}`).filter((s) => s.length > 4);

  const memories: CandidateMemory[] = [];
  const actions: CandidateAction[] = [];
  const unresolvedIssues: string[] = [];
  const commitments: string[] = [];
  let rejectedSensitiveCount = 0;

  for (const line of customerLines) {
    if (containsSensitiveAttribute(line)) {
      rejectedSensitiveCount += 1;
      continue;
    }

    const cleanLine = sanitizeMemoryText(line);
    if (!cleanLine) continue;

    // 1. Product interest (Real Estate / SaaS)
    if (/\b(2\s*bhk|3\s*bhk|4\s*bhk|villa|penthouse|plot|apartment|flat|commercial)\b/i.test(cleanLine)) {
      const match = cleanLine.match(/\b(2\s*bhk|3\s*bhk|4\s*bhk|villa|penthouse|plot|apartment|flat|commercial)\b/i);
      const val = match ? match[0].toUpperCase().replace(/\s+/g, '') : 'property';
      memories.push({
        memoryType: 'product_interest',
        content: `Customer expressed interest in ${val}: "${cleanLine.slice(0, 140)}"`,
        normalizedValue: `interest_${val.toLowerCase()}`,
        sourceReference: cleanLine.slice(0, 160),
        confidence: 0.9,
        evidenceStatus: 'explicit_statement',
      });
    }

    // Budget / confirmed requirement
    if (/\b(budget|cr|crore|lakh|lakhs)\b/i.test(cleanLine)) {
      const budgetMatch = cleanLine.match(/(?:budget(?:\s+is|\s+of)?\s*)?(\d+(?:\.\d+)?\s*(?:cr|crore|lakh|lakhs))/i);
      if (budgetMatch) {
        memories.push({
          memoryType: 'confirmed_fact',
          content: `Stated budget range around ${budgetMatch[1]}`,
          normalizedValue: `budget_${normalizeMemoryValue(budgetMatch[1])}`,
          sourceReference: cleanLine.slice(0, 160),
          confidence: 0.88,
          evidenceStatus: 'explicit_statement',
        });
      }
    }

    // 2. Stated communication preferences
    if (/\b(prefer|only\s+on|reach\s+me|whatsapp|after\s+\d+\s*(?:am|pm)|morning|evening|hindi|telugu|tamil|kannada|english)\b/i.test(cleanLine)) {
      if (/\bwhatsapp\b/i.test(cleanLine)) {
        memories.push({
          memoryType: 'preference',
          content: 'Prefers communication via WhatsApp',
          normalizedValue: 'prefer_whatsapp',
          sourceReference: cleanLine.slice(0, 160),
          confidence: 0.92,
          evidenceStatus: 'explicit_statement',
        });
      }
      const timeMatch = cleanLine.match(/\b(after\s+\d+(?::\d+)?\s*(?:am|pm)|in\s+the\s+(?:morning|evening)|weekends?)\b/i);
      if (timeMatch) {
        memories.push({
          memoryType: 'preference',
          content: `Prefers contact ${timeMatch[0]}`,
          normalizedValue: `prefer_time_${normalizeMemoryValue(timeMatch[0])}`,
          sourceReference: cleanLine.slice(0, 160),
          confidence: 0.86,
          evidenceStatus: 'explicit_statement',
        });
      }
    }

    // 3. Previous requests & info_requested actions
    if (/\b(send|share|email|whatsapp)\s+(?:me\s+)?(?:the\s+)?(brochure|floor\s*plan|pricing|quote|quotation|details)\b/i.test(cleanLine)) {
      const reqMatch = cleanLine.match(/\b(brochure|floor\s*plan|pricing|quote|quotation|details)\b/i);
      const item = reqMatch ? reqMatch[0].toLowerCase() : 'details';
      memories.push({
        memoryType: 'previous_request',
        content: `Requested ${item} to be shared`,
        normalizedValue: `request_${normalizeMemoryValue(item)}`,
        sourceReference: cleanLine.slice(0, 160),
        confidence: 0.9,
        evidenceStatus: 'explicit_statement',
      });
      if (item.includes('quot')) {
        actions.push({ actionType: 'quotation_promised', description: `Send ${item} requested by caller` });
        commitments.push(`Send ${item}`);
      } else {
        actions.push({ actionType: 'info_requested', description: `Share ${item} with caller` });
        commitments.push(`Share ${item}`);
      }
    }

    // 4. Callback requests
    if (/\b(call\s*(?:me)?\s*back|callback|schedule\s+(?:a\s+)?(?:visit|walkthrough|call))\b/i.test(cleanLine)) {
      memories.push({
        memoryType: 'follow_up_commitment',
        content: `Requested follow-up / callback: "${cleanLine.slice(0, 120)}"`,
        normalizedValue: `callback_${normalizeMemoryValue(cleanLine).slice(0, 50)}`,
        sourceReference: cleanLine.slice(0, 160),
        confidence: 0.9,
        evidenceStatus: 'explicit_statement',
      });
      actions.push({ actionType: 'callback_requested', description: cleanLine.slice(0, 180) });
      commitments.push(`Follow-up: ${cleanLine.slice(0, 80)}`);
    }

    // 5. Support / unresolved issues
    if (/\b(issue|problem|not\s+working|failed|error|complaint|dispute|refund)\b/i.test(cleanLine)) {
      memories.push({
        memoryType: 'support_issue',
        content: `Reported issue: "${cleanLine.slice(0, 140)}"`,
        normalizedValue: `issue_${normalizeMemoryValue(cleanLine).slice(0, 50)}`,
        sourceReference: cleanLine.slice(0, 160),
        confidence: 0.85,
        evidenceStatus: 'explicit_statement',
      });
      unresolvedIssues.push(cleanLine.slice(0, 140));
      actions.push({ actionType: 'support_unresolved', description: `Resolve issue: ${cleanLine.slice(0, 160)}` });
    }
  }

  // Build concise factual summary grounded in transcript
  const summary =
    allLines.length > 0
      ? `Call (${callOutcome}) with ${turns.length} turn(s). ${
          commitments.length > 0 ? `Commitments: ${commitments.slice(0, 2).join('; ')}. ` : ''
        }${unresolvedIssues.length > 0 ? `Unresolved: ${unresolvedIssues[0].slice(0, 100)}.` : 'No unresolved issues noted.'}`
      : `Call (${callOutcome}) completed with no transcript turns.`;

  return {
    summary: sanitizeMemoryText(summary),
    callOutcome,
    unresolvedIssues: Array.from(new Set(unresolvedIssues)).slice(0, 5),
    commitments: Array.from(new Set(commitments)).slice(0, 5),
    memories,
    actions,
    rejectedSensitiveCount,
    rejectedUnsupportedCount: 0,
  };
}

export function upsertCustomerMemory(
  orgId: string,
  customerId: string,
  input: {
    memoryType: MemoryType;
    content: string;
    normalizedValue?: string;
    sourceCallId?: string | null;
    sourceReference: string;
    confidence?: number;
    evidenceStatus?: EvidenceStatus;
    expiresAt?: string | null;
  },
  targetDb: DatabaseSync = db
): { id: string; deduplicated: boolean; rejectedReason?: string } {
  const cleanContent = sanitizeMemoryText(input.content);
  const cleanRef = sanitizeMemoryText(input.sourceReference);

  if (!cleanContent || !cleanRef) {
    return { id: '', deduplicated: false, rejectedReason: 'missing_evidence_or_content' };
  }
  if (containsSensitiveAttribute(cleanContent) || containsSensitiveAttribute(cleanRef)) {
    return { id: '', deduplicated: false, rejectedReason: 'sensitive_attribute_rejected' };
  }

  const normalized = input.normalizedValue
    ? normalizeMemoryValue(input.normalizedValue)
    : normalizeMemoryValue(cleanContent);
  const confidence = Math.max(0, Math.min(1, Number(input.confidence ?? 0.8)));
  const evidenceStatus: EvidenceStatus = input.evidenceStatus || 'explicit_statement';

  // Deduplicate active memory with same (org, customer, type, normalized_value)
  const existing = targetDb
    .prepare(
      `SELECT id FROM customer_memories
       WHERE organization_id = ? AND customer_id = ? AND memory_type = ? AND normalized_value = ? AND is_active = 1`
    )
    .get(orgId, customerId, input.memoryType, normalized) as { id: string } | undefined;

  if (existing) {
    targetDb
      .prepare(
        `UPDATE customer_memories
         SET confidence = MAX(confidence, ?),
             source_call_id = COALESCE(?, source_call_id),
             updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      )
      .run(confidence, input.sourceCallId || null, existing.id, orgId);
    return { id: existing.id, deduplicated: true };
  }

  const policy = getRetentionPolicy(orgId, targetDb);
  const defaultExpiry = new Date(Date.now() + policy.retention_days * 86400_000).toISOString();
  const expiresAt = input.expiresAt !== undefined ? input.expiresAt : defaultExpiry;

  const id = `mem_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO customer_memories
       (id, organization_id, customer_id, memory_type, memory_content, normalized_value, source_call_id, source_reference, confidence, evidence_status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      orgId,
      customerId,
      input.memoryType,
      cleanContent,
      normalized,
      input.sourceCallId || null,
      cleanRef,
      confidence,
      evidenceStatus,
      expiresAt
    );

  targetDb
    .prepare(
      `INSERT INTO customer_memories_fts (memory_id, organization_id, customer_id, memory_content, normalized_value)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, orgId, customerId, cleanContent, normalized);

  return { id, deduplicated: false };
}

export function persistExtractedCallIntelligence(
  orgId: string,
  customerId: string,
  callSessionId: string,
  extracted: ExtractionResult,
  targetDb: DatabaseSync = db
): { summaryId: string; memoriesCreated: number; actionsCreated: number; skippedNoConsent: boolean } {
  const consent = hasPersistentMemoryConsent(orgId, customerId, targetDb);
  if (!consent.allowed) {
    logMemoryAudit(
      orgId,
      {
        customerId,
        action: 'extraction_skipped_no_consent',
        actorType: 'system',
        reason: consent.reason,
        details: { callSessionId },
      },
      targetDb
    );
    return { summaryId: '', memoriesCreated: 0, actionsCreated: 0, skippedNoConsent: true };
  }

  const summaryId = `csum_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO conversation_summaries (id, organization_id, customer_id, call_session_id, summary, unresolved_issues_json, commitments_json, call_outcome)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(call_session_id) DO UPDATE SET
         summary = excluded.summary,
         unresolved_issues_json = excluded.unresolved_issues_json,
         commitments_json = excluded.commitments_json,
         call_outcome = excluded.call_outcome`
    )
    .run(
      summaryId,
      orgId,
      customerId,
      callSessionId,
      extracted.summary,
      JSON.stringify(extracted.unresolvedIssues),
      JSON.stringify(extracted.commitments),
      extracted.callOutcome
    );

  let memoriesCreated = 0;
  for (const m of extracted.memories) {
    // Only persist reliable evidence-backed categories into semantic memory
    if (m.confidence < 0.65 || m.evidenceStatus === 'ai_inference') continue;
    const res = upsertCustomerMemory(
      orgId,
      customerId,
      {
        memoryType: m.memoryType,
        content: m.content,
        normalizedValue: m.normalizedValue,
        sourceCallId: callSessionId,
        sourceReference: m.sourceReference,
        confidence: m.confidence,
        evidenceStatus: m.evidenceStatus,
      },
      targetDb
    );
    if (res.id && !res.deduplicated) memoriesCreated += 1;
  }

  let actionsCreated = 0;
  for (const a of extracted.actions) {
    const existingAction = targetDb
      .prepare(
        `SELECT id FROM customer_actions
         WHERE organization_id = ? AND customer_id = ? AND call_session_id = ? AND action_type = ? AND action_description = ?`
      )
      .get(orgId, customerId, callSessionId, a.actionType, a.description);
    if (existingAction) continue;

    const actionId = `cact_${crypto.randomUUID()}`;
    targetDb
      .prepare(
        `INSERT INTO customer_actions (id, organization_id, customer_id, call_session_id, action_type, action_description, due_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(actionId, orgId, customerId, callSessionId, a.actionType, sanitizeMemoryText(a.description), a.dueAt || null);
    actionsCreated += 1;
  }

  targetDb
    .prepare(
      `UPDATE customers
       SET total_interactions = total_interactions + 1,
           last_interaction_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(customerId, orgId);

  logMemoryAudit(
    orgId,
    {
      customerId,
      action: 'call_intelligence_persisted',
      actorType: 'system',
      details: { callSessionId, memoriesCreated, actionsCreated, rejectedSensitive: extracted.rejectedSensitiveCount },
    },
    targetDb
  );

  return { summaryId, memoriesCreated, actionsCreated, skippedNoConsent: false };
}

export function correctCustomerMemory(
  orgId: string,
  memoryId: string,
  updates: { content?: string; evidenceStatus?: EvidenceStatus; isActive?: boolean },
  actorId: string,
  reason: string,
  targetDb: DatabaseSync = db
): boolean {
  const row = targetDb
    .prepare('SELECT id, customer_id, memory_content, normalized_value FROM customer_memories WHERE id = ? AND organization_id = ?')
    .get(memoryId, orgId) as { id: string; customer_id: string; memory_content: string; normalized_value: string } | undefined;
  if (!row) return false;

  const newContent = updates.content ? sanitizeMemoryText(updates.content) : row.memory_content;
  if (containsSensitiveAttribute(newContent)) {
    throw new Error('Cannot store sensitive personal attributes in customer memory');
  }
  const newNorm = normalizeMemoryValue(newContent);
  const newStatus: EvidenceStatus = updates.evidenceStatus || 'user_corrected';
  const newActive = updates.isActive === undefined ? 1 : updates.isActive ? 1 : 0;

  targetDb
    .prepare(
      `UPDATE customer_memories
       SET memory_content = ?, normalized_value = ?, evidence_status = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(newContent, newNorm, newStatus, newActive, memoryId, orgId);

  targetDb.prepare('DELETE FROM customer_memories_fts WHERE memory_id = ? AND organization_id = ?').run(memoryId, orgId);
  if (newActive) {
    targetDb
      .prepare(
        `INSERT INTO customer_memories_fts (memory_id, organization_id, customer_id, memory_content, normalized_value)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(memoryId, orgId, row.customer_id, newContent, newNorm);
  }

  logMemoryAudit(
    orgId,
    {
      customerId: row.customer_id,
      action: 'memory_corrected',
      actorType: 'user',
      actorId,
      reason,
      details: { memoryId, evidenceStatus: newStatus, isActive: newActive },
    },
    targetDb
  );
  return true;
}

export function deleteCustomerMemory(
  orgId: string,
  memoryId: string,
  actorId: string,
  reason: string,
  targetDb: DatabaseSync = db
): boolean {
  const row = targetDb
    .prepare('SELECT id, customer_id FROM customer_memories WHERE id = ? AND organization_id = ?')
    .get(memoryId, orgId) as { id: string; customer_id: string } | undefined;
  if (!row) return false;

  targetDb.prepare('DELETE FROM customer_memories_fts WHERE memory_id = ? AND organization_id = ?').run(memoryId, orgId);
  targetDb.prepare('DELETE FROM customer_memories WHERE id = ? AND organization_id = ?').run(memoryId, orgId);

  logMemoryAudit(
    orgId,
    {
      customerId: row.customer_id,
      action: 'memory_deleted',
      actorType: 'user',
      actorId,
      reason,
      details: { memoryId },
    },
    targetDb
  );
  return true;
}
