import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { resolveOrCreateCustomer } from '../memory/identityService.js';
import { getDecryptedConnectionTokens, updateConnectionTokens } from './oauthState.js';
import { getOrCreateDefaultPolicy, revalidateSlotBeforeBooking } from './availabilityService.js';
import { CalendarProviderRegistry, defaultCalendarRegistry } from './providers/registry.js';
import { CalendarProviderError, CalendarProviderName } from './types.js';

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'reschedule_pending'
  | 'cancelled'
  | 'completed'
  | 'no_show'
  | 'failed';

const ALLOWED_TRANSITIONS: Record<AppointmentStatus, Set<AppointmentStatus>> = {
  pending: new Set(['confirmed', 'failed', 'cancelled']),
  confirmed: new Set(['reschedule_pending', 'cancelled', 'completed', 'no_show']),
  reschedule_pending: new Set(['confirmed', 'cancelled', 'failed']),
  cancelled: new Set([]),
  completed: new Set([]),
  no_show: new Set([]),
  failed: new Set([]),
};

export function recordAppointmentEvent(
  orgId: string,
  appointmentId: string,
  input: {
    eventType: string;
    previousStatus?: string | null;
    newStatus: string;
    source: string;
    actor?: string | null;
    metadata?: Record<string, unknown>;
  },
  targetDb: DatabaseSync = db
) {
  const id = `aevt_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO appointment_events
       (id, appointment_id, organization_id, event_type, previous_status, new_status, source, actor, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      appointmentId,
      orgId,
      input.eventType,
      input.previousStatus ?? null,
      input.newStatus,
      input.source,
      input.actor ?? null,
      JSON.stringify(input.metadata || {})
    );
  return id;
}

export function enqueueSchedulingJob(
  orgId: string,
  jobType: 'token_refresh' | 'appointment_confirmation' | 'reminder_schedule' | 'provider_sync' | 'webhook_process' | 'reconcile_pending' | 'cleanup_expired',
  payload: Record<string, unknown>,
  idempotencyKey?: string,
  targetDb: DatabaseSync = db
) {
  const id = `sjob_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO scheduling_jobs (id, organization_id, job_type, payload_json, status, idempotency_key)
       VALUES (?, ?, ?, ?, 'pending', ?)
       ON CONFLICT(organization_id, idempotency_key) DO NOTHING`
    )
    .run(id, orgId, jobType, JSON.stringify(payload), idempotencyKey || null);
  return id;
}

function hasWriteScope(provider: CalendarProviderName, scopes: string[]): boolean {
  if (scopes.length === 0) return true; // Local / custom test tokens without explicit scope list
  if (provider === 'google') {
    return scopes.some((s) => s.includes('calendar.events') || s === 'https://www.googleapis.com/auth/calendar');
  }
  return scopes.some((s) => s.includes('WRITE_BOOKING') || s.includes('write'));
}

export async function bookAppointment(
  orgId: string,
  input: {
    customerId?: string;
    leadId?: string;
    agentId?: string;
    callSessionId?: string;
    connectionId?: string;
    appointmentTypeId?: string;
    title: string;
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    startUtc: string;
    endUtc: string;
    timezone: string;
    notes?: string;
    idempotencyKey?: string;
    actorId?: string;
    now?: Date;
  },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
) {
  // 1. Idempotency check
  if (input.idempotencyKey) {
    const existing = targetDb
      .prepare('SELECT * FROM appointments WHERE organization_id = ? AND idempotency_key = ?')
      .get(orgId, input.idempotencyKey);
    if (existing) {
      return { appointment: existing, deduplicated: true };
    }
  }

  // 2. Resolve organization-scoped customer
  let customerId = input.customerId || null;
  if (!customerId && (input.customerPhone || input.customerEmail || input.leadId)) {
    const resolved = resolveOrCreateCustomer(
      orgId,
      {
        leadId: input.leadId,
        phone: input.customerPhone,
        email: input.customerEmail,
        displayName: input.customerName,
        actorId: input.actorId,
      },
      targetDb
    );
    customerId = resolved.customer.id;
  }

  // 3. Validate slot availability immediately before booking
  const check = await revalidateSlotBeforeBooking(
    orgId,
    {
      startUtc: input.startUtc,
      endUtc: input.endUtc,
      timezone: input.timezone,
      connectionId: input.connectionId,
      now: input.now,
    },
    registry,
    targetDb
  );
  if (!check.valid) {
    throw new CalendarProviderError('google', 'SLOT_UNAVAILABLE', `Requested slot is unavailable: ${check.reason}`, 409);
  }

  // 4. Determine provider
  let provider: CalendarProviderName | 'local' = 'local';
  let selectedCalendarId = 'primary';
  if (input.connectionId) {
    const conn = targetDb
      .prepare('SELECT id, provider, selected_calendar_id, status FROM calendar_connections WHERE id = ? AND organization_id = ?')
      .get(input.connectionId, orgId) as
      | { id: string; provider: CalendarProviderName; selected_calendar_id: string | null; status: string }
      | undefined;
    if (!conn || conn.status !== 'connected') {
      throw new Error('Calendar connection is not active');
    }
    provider = conn.provider;
    selectedCalendarId = conn.selected_calendar_id || 'primary';
  }

  const apptId = `appt_${crypto.randomUUID()}`;
  let actionId: string | null = null;

  // 5. Create local pending record transactionally
  targetDb.exec('BEGIN IMMEDIATE');
  try {
    // Re-check local overlap inside IMMEDIATE lock
    const overlap = targetDb
      .prepare(
        `SELECT id FROM appointments
         WHERE organization_id = ? AND status IN ('pending', 'confirmed', 'reschedule_pending')
           AND start_utc < ? AND end_utc > ?`
      )
      .get(orgId, input.endUtc, input.startUtc);
    if (overlap) {
      throw new CalendarProviderError('google', 'LOCAL_DOUBLE_BOOKING', 'Slot was just booked by another request', 409);
    }

    if (customerId) {
      actionId = `cact_${crypto.randomUUID()}`;
      targetDb
        .prepare(
          `INSERT INTO customer_actions (id, organization_id, customer_id, call_session_id, action_type, action_description, status, due_at)
           VALUES (?, ?, ?, ?, 'follow_up_required', ?, 'pending', ?)`
        )
        .run(actionId, orgId, customerId, input.callSessionId || null, `Appointment: ${input.title}`, input.startUtc);
    }

    targetDb
      .prepare(
        `INSERT INTO appointments
         (id, organization_id, customer_id, lead_id, agent_id, call_session_id, connection_id, appointment_type_id, customer_action_id,
          provider, title, customer_name, customer_phone, customer_email, start_utc, end_utc, timezone, status, idempotency_key, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
      )
      .run(
        apptId,
        orgId,
        customerId,
        input.leadId || null,
        input.agentId || null,
        input.callSessionId || null,
        input.connectionId || null,
        input.appointmentTypeId || null,
        actionId,
        provider,
        input.title,
        input.customerName,
        input.customerPhone || null,
        input.customerEmail || null,
        input.startUtc,
        input.endUtc,
        input.timezone,
        input.idempotencyKey || null,
        input.notes || null,
        input.actorId || null
      );

    recordAppointmentEvent(
      orgId,
      apptId,
      {
        eventType: 'booking_initiated',
        previousStatus: null,
        newStatus: 'pending',
        source: 'api',
        actor: input.actorId || 'system',
      },
      targetDb
    );
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  // 6. Execute external provider booking (if connected)
  if (provider !== 'local' && input.connectionId) {
    const tokens = getDecryptedConnectionTokens(orgId, input.connectionId, targetDb);
    if (!tokens) {
      targetDb.prepare("UPDATE appointments SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(apptId);
      throw new Error('Missing or disconnected calendar tokens');
    }
    if (!hasWriteScope(provider, tokens.scopes)) {
      targetDb.prepare("UPDATE appointments SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(apptId);
      throw new CalendarProviderError(provider, 'INSUFFICIENT_SCOPE', 'Calendar connection lacks booking write permission', 403);
    }

    const adapter = registry.get(provider);
    let accessToken = tokens.accessToken;
    if (tokens.expiresAt && new Date(tokens.expiresAt).getTime() <= Date.now() + 30_000 && tokens.refreshToken) {
      const refreshed = await adapter.refreshToken(tokens.refreshToken);
      updateConnectionTokens(orgId, input.connectionId, refreshed, targetDb);
      accessToken = refreshed.accessToken;
    }

    try {
      const res = await adapter.createBooking(accessToken, {
        calendarOrEventTypeId: selectedCalendarId,
        title: input.title,
        startUtc: input.startUtc,
        endUtc: input.endUtc,
        timezone: input.timezone,
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
      });

      targetDb
        .prepare(
          `UPDATE appointments
           SET status = 'confirmed',
               provider_booking_id = ?,
               provider_event_id = ?,
               join_url = ?,
               updated_at = datetime('now')
           WHERE id = ? AND organization_id = ?`
        )
        .run(res.providerBookingId, res.providerEventId || res.providerBookingId, res.joinUrl || null, apptId, orgId);

      recordAppointmentEvent(
        orgId,
        apptId,
        {
          eventType: 'provider_confirmed',
          previousStatus: 'pending',
          newStatus: 'confirmed',
          source: provider,
          actor: 'provider',
          metadata: { providerBookingId: res.providerBookingId },
        },
        targetDb
      );
      enqueueSchedulingJob(orgId, 'reminder_schedule', { appointmentId: apptId }, `rem:${apptId}`, targetDb);
    } catch (err: any) {
      // Timeout or 5xx: keep pending and schedule reconciliation instead of blind duplicate
      const isTimeoutOrRetryable = err?.retryable || err?.name === 'TimeoutError' || err?.name === 'AbortError';
      if (isTimeoutOrRetryable) {
        enqueueSchedulingJob(
          orgId,
          'reconcile_pending',
          { appointmentId: apptId, connectionId: input.connectionId },
          `rec:${apptId}`,
          targetDb
        );
        recordAppointmentEvent(
          orgId,
          apptId,
          {
            eventType: 'provider_uncertain_pending_reconcile',
            previousStatus: 'pending',
            newStatus: 'pending',
            source: provider,
            metadata: { error: err?.message },
          },
          targetDb
        );
      } else {
        targetDb.prepare("UPDATE appointments SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(apptId);
        recordAppointmentEvent(
          orgId,
          apptId,
          {
            eventType: 'provider_booking_failed',
            previousStatus: 'pending',
            newStatus: 'failed',
            source: provider,
            metadata: { error: err?.message },
          },
          targetDb
        );
        throw err;
      }
    }
  } else {
    // Local scheduling mode (no external provider attached)
    targetDb.prepare("UPDATE appointments SET status = 'confirmed', updated_at = datetime('now') WHERE id = ?").run(apptId);
    recordAppointmentEvent(
      orgId,
      apptId,
      { eventType: 'local_confirmed', previousStatus: 'pending', newStatus: 'confirmed', source: 'local', actor: input.actorId || 'system' },
      targetDb
    );
    enqueueSchedulingJob(orgId, 'reminder_schedule', { appointmentId: apptId }, `rem:${apptId}`, targetDb);
  }

  const finalAppt = targetDb.prepare('SELECT * FROM appointments WHERE id = ?').get(apptId);
  return { appointment: finalAppt, deduplicated: false };
}

export async function rescheduleAppointment(
  orgId: string,
  appointmentId: string,
  input: { startUtc: string; endUtc: string; timezone?: string; actorId?: string; now?: Date },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
) {
  const appt = targetDb
    .prepare('SELECT * FROM appointments WHERE id = ? AND organization_id = ?')
    .get(appointmentId, orgId) as Record<string, any> | undefined;
  if (!appt) return null;

  if (!ALLOWED_TRANSITIONS[appt.status as AppointmentStatus]?.has('reschedule_pending')) {
    throw new Error(`Cannot reschedule appointment in status '${appt.status}'`);
  }

  const policy = getOrCreateDefaultPolicy(orgId, targetDb);
  const now = input.now || new Date();
  const msUntilStart = new Date(appt.start_utc).getTime() - now.getTime();
  if (msUntilStart < policy.reschedule_cutoff_minutes * 60_000) {
    throw new Error('Reschedule cutoff window has passed');
  }

  const tz = input.timezone || appt.timezone;
  const check = await revalidateSlotBeforeBooking(
    orgId,
    { startUtc: input.startUtc, endUtc: input.endUtc, timezone: tz, connectionId: appt.connection_id, excludeAppointmentId: appt.id, now },
    registry,
    targetDb
  );
  if (!check.valid) {
    throw new CalendarProviderError('google', 'SLOT_UNAVAILABLE', `Requested reschedule slot is unavailable: ${check.reason}`, 409);
  }

  const prevStart = appt.start_utc;
  const prevEnd = appt.end_utc;

  if (appt.provider !== 'local' && appt.connection_id && appt.provider_booking_id) {
    const tokens = getDecryptedConnectionTokens(orgId, appt.connection_id, targetDb);
    if (tokens) {
      const adapter = registry.get(appt.provider as CalendarProviderName);
      const conn = targetDb.prepare('SELECT selected_calendar_id FROM calendar_connections WHERE id = ?').get(appt.connection_id) as { selected_calendar_id: string | null } | undefined;
      await adapter.rescheduleBooking(tokens.accessToken, conn?.selected_calendar_id || 'primary', appt.provider_booking_id, input.startUtc, input.endUtc, tz);
    }
  }

  targetDb
    .prepare(
      `UPDATE appointments
       SET start_utc = ?, end_utc = ?, timezone = ?, status = 'confirmed', updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(input.startUtc, input.endUtc, tz, appt.id, orgId);

  recordAppointmentEvent(
    orgId,
    appt.id,
    {
      eventType: 'rescheduled',
      previousStatus: appt.status,
      newStatus: 'confirmed',
      source: 'api',
      actor: input.actorId || 'system',
      metadata: { previousStartUtc: prevStart, previousEndUtc: prevEnd, newStartUtc: input.startUtc, newEndUtc: input.endUtc },
    },
    targetDb
  );

  if (appt.customer_action_id) {
    targetDb
      .prepare("UPDATE customer_actions SET due_at = ?, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(input.startUtc, appt.customer_action_id, orgId);
  }

  return targetDb.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id);
}

export async function cancelAppointment(
  orgId: string,
  appointmentId: string,
  input: { reason?: string; actorId?: string; now?: Date },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
) {
  const appt = targetDb
    .prepare('SELECT * FROM appointments WHERE id = ? AND organization_id = ?')
    .get(appointmentId, orgId) as Record<string, any> | undefined;
  if (!appt) return null;

  if (appt.status === 'cancelled') {
    return appt; // Idempotent cancellation
  }
  if (!ALLOWED_TRANSITIONS[appt.status as AppointmentStatus]?.has('cancelled')) {
    throw new Error(`Cannot cancel appointment in status '${appt.status}'`);
  }

  const policy = getOrCreateDefaultPolicy(orgId, targetDb);
  const now = input.now || new Date();
  const msUntilStart = new Date(appt.start_utc).getTime() - now.getTime();
  if (msUntilStart < policy.cancellation_cutoff_minutes * 60_000) {
    throw new Error('Cancellation cutoff window has passed');
  }

  if (appt.provider !== 'local' && appt.connection_id && appt.provider_booking_id) {
    const tokens = getDecryptedConnectionTokens(orgId, appt.connection_id, targetDb);
    if (tokens) {
      const adapter = registry.get(appt.provider as CalendarProviderName);
      const conn = targetDb.prepare('SELECT selected_calendar_id FROM calendar_connections WHERE id = ?').get(appt.connection_id) as { selected_calendar_id: string | null } | undefined;
      await adapter.cancelBooking(tokens.accessToken, conn?.selected_calendar_id || 'primary', appt.provider_booking_id, input.reason);
    }
  }

  targetDb
    .prepare(
      `UPDATE appointments
       SET status = 'cancelled', cancellation_reason = ?, updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(input.reason || 'cancelled_by_user', appt.id, orgId);

  recordAppointmentEvent(
    orgId,
    appt.id,
    {
      eventType: 'cancelled',
      previousStatus: appt.status,
      newStatus: 'cancelled',
      source: 'api',
      actor: input.actorId || 'system',
      metadata: { reason: input.reason || 'cancelled_by_user' },
    },
    targetDb
  );

  if (appt.customer_action_id) {
    targetDb
      .prepare("UPDATE customer_actions SET status = 'cancelled', updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(appt.customer_action_id, orgId);
  }

  return targetDb.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id);
}

export function transitionAppointmentStatus(
  orgId: string,
  appointmentId: string,
  newStatus: AppointmentStatus,
  actorId = 'system',
  targetDb: DatabaseSync = db
) {
  const appt = targetDb
    .prepare('SELECT * FROM appointments WHERE id = ? AND organization_id = ?')
    .get(appointmentId, orgId) as Record<string, any> | undefined;
  if (!appt) return null;

  if (!ALLOWED_TRANSITIONS[appt.status as AppointmentStatus]?.has(newStatus)) {
    throw new Error(`Invalid status transition from '${appt.status}' to '${newStatus}'`);
  }

  targetDb
    .prepare("UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
    .run(newStatus, appt.id, orgId);

  recordAppointmentEvent(
    orgId,
    appt.id,
    { eventType: `status_${newStatus}`, previousStatus: appt.status, newStatus, source: 'api', actor: actorId },
    targetDb
  );

  if (newStatus === 'completed' && appt.customer_action_id) {
    targetDb
      .prepare("UPDATE customer_actions SET status = 'completed', completed_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(appt.customer_action_id, orgId);
  }

  return targetDb.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id);
}
