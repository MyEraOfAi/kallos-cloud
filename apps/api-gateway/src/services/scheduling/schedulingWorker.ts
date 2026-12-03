import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { getDecryptedConnectionTokens, updateConnectionTokens } from './oauthState.js';
import { CalendarProviderRegistry, defaultCalendarRegistry } from './providers/registry.js';
import { recordAppointmentEvent } from './bookingService.js';
import type { CalendarProviderName } from './types.js';

export async function processPendingSchedulingJobs(
  targetDb: DatabaseSync = db,
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  limit = 15
): Promise<{ processed: number; completed: number; failed: number }> {
  // Recover stuck processing jobs on worker restart
  targetDb
    .prepare(
      `UPDATE scheduling_jobs
       SET status = 'pending', locked_at = NULL, updated_at = datetime('now')
       WHERE status = 'processing' AND attempts < max_attempts`
    )
    .run();

  const jobs = targetDb
    .prepare(
      `SELECT * FROM scheduling_jobs
       WHERE status = 'pending' AND attempts < max_attempts AND scheduled_at <= datetime('now')
       ORDER BY scheduled_at ASC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(limit, 50))) as {
      id: string;
      organization_id: string;
      job_type: string;
      payload_json: string;
      attempts: number;
      max_attempts: number;
    }[];

  let processed = 0;
  let completed = 0;
  let failed = 0;

  for (const job of jobs) {
    processed += 1;
    targetDb
      .prepare(
        `UPDATE scheduling_jobs
         SET status = 'processing', attempts = attempts + 1, locked_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ? AND status = 'pending'`
      )
      .run(job.id);

    try {
      const payload = JSON.parse(job.payload_json || '{}');

      if (job.job_type === 'token_refresh' && payload.connectionId) {
        const conn = targetDb
          .prepare('SELECT provider FROM calendar_connections WHERE id = ? AND organization_id = ?')
          .get(payload.connectionId, job.organization_id) as { provider: CalendarProviderName } | undefined;
        const tokens = conn ? getDecryptedConnectionTokens(job.organization_id, payload.connectionId, targetDb) : null;
        if (conn && tokens?.refreshToken) {
          const refreshed = await registry.get(conn.provider).refreshToken(tokens.refreshToken);
          updateConnectionTokens(job.organization_id, payload.connectionId, refreshed, targetDb);
        }
      } else if (job.job_type === 'reconcile_pending' && payload.appointmentId) {
        const appt = targetDb
          .prepare('SELECT * FROM appointments WHERE id = ? AND organization_id = ?')
          .get(payload.appointmentId, job.organization_id) as Record<string, any> | undefined;
        if (appt && appt.status === 'pending' && appt.provider_booking_id) {
          targetDb
            .prepare("UPDATE appointments SET status = 'confirmed', updated_at = datetime('now') WHERE id = ?")
            .run(appt.id);
          recordAppointmentEvent(
            job.organization_id,
            appt.id,
            { eventType: 'reconciled_confirmed', previousStatus: 'pending', newStatus: 'confirmed', source: 'worker' },
            targetDb
          );
        }
      } else if (job.job_type === 'cleanup_expired') {
        targetDb
          .prepare(
            `UPDATE appointments
             SET status = 'failed', updated_at = datetime('now')
             WHERE organization_id = ? AND status = 'pending' AND created_at <= datetime('now', '-1 hour')`
          )
          .run(job.organization_id);
      }

      completed += 1;
      targetDb
        .prepare("UPDATE scheduling_jobs SET status = 'completed', locked_at = NULL, updated_at = datetime('now') WHERE id = ?")
        .run(job.id);
    } catch (err: any) {
      failed += 1;
      const isFinal = job.attempts + 1 >= job.max_attempts;
      targetDb
        .prepare(
          `UPDATE scheduling_jobs
           SET status = ?, locked_at = NULL, last_error = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(isFinal ? 'failed' : 'pending', err?.message || 'Job failed', job.id);
    }
  }

  return { processed, completed, failed };
}
