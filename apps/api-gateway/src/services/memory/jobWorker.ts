import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { resolveOrCreateCustomer } from './identityService.js';
import {
  extractStructuredIntelligenceFromTranscript,
  persistExtractedCallIntelligence,
  TranscriptTurn,
} from './extractionService.js';

export function enqueueMemoryExtractionJob(
  orgId: string,
  callSessionId: string,
  targetDb: DatabaseSync = db
): { jobId: string; enqueued: boolean } {
  const existing = targetDb
    .prepare('SELECT id FROM memory_extraction_jobs WHERE call_session_id = ?')
    .get(callSessionId) as { id: string } | undefined;

  if (existing) {
    return { jobId: existing.id, enqueued: false };
  }

  const jobId = `mjob_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO memory_extraction_jobs (id, organization_id, call_session_id, status)
       VALUES (?, ?, ?, 'pending')
       ON CONFLICT(call_session_id) DO NOTHING`
    )
    .run(jobId, orgId, callSessionId);

  return { jobId, enqueued: true };
}

export function processPendingMemoryJobs(
  targetDb: DatabaseSync = db,
  limit = 10
): { processed: number; completed: number; skippedNoConsent: number; failed: number } {
  // Recover any jobs stuck in 'processing' across worker restarts
  targetDb
    .prepare(
      `UPDATE memory_extraction_jobs
       SET status = 'pending', updated_at = datetime('now')
       WHERE status = 'processing' AND attempts < max_attempts`
    )
    .run();

  const jobs = targetDb
    .prepare(
      `SELECT * FROM memory_extraction_jobs
       WHERE status = 'pending' AND attempts < max_attempts
       ORDER BY created_at ASC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(limit, 50))) as {
      id: string;
      organization_id: string;
      call_session_id: string;
      attempts: number;
      max_attempts: number;
    }[];

  let processed = 0;
  let completed = 0;
  let skippedNoConsent = 0;
  let failed = 0;

  for (const job of jobs) {
    processed += 1;
    targetDb
      .prepare(
        `UPDATE memory_extraction_jobs
         SET status = 'processing', attempts = attempts + 1, updated_at = datetime('now')
         WHERE id = ? AND status = 'pending'`
      )
      .run(job.id);

    try {
      const call = targetDb
        .prepare(
          `SELECT id, organization_id, lead_id, lead_name, to_number, from_number, direction, outcome, full_transcript
           FROM call_sessions
           WHERE id = ? AND organization_id = ?`
        )
        .get(job.call_session_id, job.organization_id) as
        | {
            id: string;
            organization_id: string;
            lead_id: string | null;
            lead_name: string | null;
            to_number: string | null;
            from_number: string | null;
            direction: string;
            outcome: string | null;
            full_transcript: string | null;
          }
        | undefined;

      if (!call) {
        throw new Error(`Call session ${job.call_session_id} not found for organization ${job.organization_id}`);
      }

      const phone = call.direction === 'inbound' ? call.from_number || call.to_number : call.to_number;
      const { customer } = resolveOrCreateCustomer(
        job.organization_id,
        {
          leadId: call.lead_id || undefined,
          phone: phone || undefined,
          displayName: call.lead_name || undefined,
        },
        targetDb
      );

      let transcript: TranscriptTurn[] = [];
      try {
        transcript = call.full_transcript ? JSON.parse(call.full_transcript) : [];
      } catch {
        transcript = [];
      }

      const extracted = extractStructuredIntelligenceFromTranscript(transcript, call.outcome || 'completed');

      targetDb.exec('BEGIN IMMEDIATE');
      let persisted;
      try {
        persisted = persistExtractedCallIntelligence(
          job.organization_id,
          customer.id,
          call.id,
          extracted,
          targetDb
        );
        targetDb.exec('COMMIT');
      } catch (innerErr) {
        targetDb.exec('ROLLBACK');
        throw innerErr;
      }

      if (persisted.skippedNoConsent) {
        skippedNoConsent += 1;
        targetDb
          .prepare(
            `UPDATE memory_extraction_jobs
             SET status = 'skipped_no_consent', completed_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?`
          )
          .run(job.id);
      } else {
        completed += 1;
        targetDb
          .prepare(
            `UPDATE memory_extraction_jobs
             SET status = 'completed',
                 result_summary_id = ?,
                 memories_created = ?,
                 actions_created = ?,
                 completed_at = datetime('now'),
                 updated_at = datetime('now')
             WHERE id = ?`
          )
          .run(persisted.summaryId, persisted.memoriesCreated, persisted.actionsCreated, job.id);
      }
    } catch (err: any) {
      failed += 1;
      const isFinal = job.attempts + 1 >= job.max_attempts;
      targetDb
        .prepare(
          `UPDATE memory_extraction_jobs
           SET status = ?, last_error = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(isFinal ? 'failed' : 'pending', err?.message || 'Extraction error', job.id);
    }
  }

  return { processed, completed, skippedNoConsent, failed };
}
