import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import type { BusyInterval, CalendarProviderName } from './types.js';
import { getDecryptedConnectionTokens, updateConnectionTokens } from './oauthState.js';
import { CalendarProviderRegistry, defaultCalendarRegistry } from './providers/registry.js';

export type WorkingHoursMap = Record<string, [string, string][]>;

export interface SchedulingPolicy {
  id: string;
  organization_id: string;
  name: string;
  timezone: string;
  working_hours_json: string;
  min_notice_minutes: number;
  max_horizon_days: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  cancellation_cutoff_minutes: number;
  reschedule_cutoff_minutes: number;
  is_default: number;
}

export interface AvailableSlot {
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  timezone: string;
}

const DEFAULT_WORKING_HOURS: WorkingHoursMap = {
  mon: [['09:00', '18:00']],
  tue: [['09:00', '18:00']],
  wed: [['09:00', '18:00']],
  thu: [['09:00', '18:00']],
  fri: [['09:00', '18:00']],
  sat: [['10:00', '16:00']],
  sun: [],
};

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function getLocalParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Converts a wall-clock local date+time in an IANA timezone to a UTC Date.
 * Detects nonexistent local times (e.g. DST spring-forward gap) and returns null.
 */
export function zonedLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date | null {
  if (!isValidIanaTimezone(timeZone)) return null;
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = new Date(approxUtc);

  for (let i = 0; i < 3; i++) {
    const lp = getLocalParts(candidate, timeZone);
    const localAsUtc = Date.UTC(lp.year, lp.month - 1, lp.day, lp.hour, lp.minute, 0, 0);
    const diffMs = approxUtc - localAsUtc;
    if (diffMs === 0) break;
    candidate = new Date(candidate.getTime() + diffMs);
  }

  const verify = getLocalParts(candidate, timeZone);
  if (
    verify.year !== year ||
    verify.month !== month ||
    verify.day !== day ||
    verify.hour !== hour ||
    verify.minute !== minute
  ) {
    // Nonexistent local time (e.g. DST spring-forward skipped hour)
    return null;
  }
  return candidate;
}

export function formatLocalIso(date: Date, timeZone: string): string {
  const lp = getLocalParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${lp.year}-${pad(lp.month)}-${pad(lp.day)}T${pad(lp.hour)}:${pad(lp.minute)}`;
}

export function getOrCreateDefaultPolicy(orgId: string, targetDb: DatabaseSync = db): SchedulingPolicy {
  const existing = targetDb
    .prepare('SELECT * FROM scheduling_policies WHERE organization_id = ? AND is_default = 1 LIMIT 1')
    .get(orgId) as SchedulingPolicy | undefined;
  if (existing) return existing;

  const id = `pol_${crypto.randomUUID()}`;
  targetDb
    .prepare(
      `INSERT INTO scheduling_policies (id, organization_id, name, timezone, working_hours_json, is_default)
       VALUES (?, ?, 'Default Policy', 'Asia/Kolkata', ?, 1)`
    )
    .run(id, orgId, JSON.stringify(DEFAULT_WORKING_HOURS));

  return targetDb.prepare('SELECT * FROM scheduling_policies WHERE id = ?').get(id) as unknown as SchedulingPolicy;
}

export function upsertSchedulingPolicy(
  orgId: string,
  input: {
    timezone?: string;
    workingHours?: WorkingHoursMap;
    minNoticeMinutes?: number;
    maxHorizonDays?: number;
    bufferBeforeMinutes?: number;
    bufferAfterMinutes?: number;
    cancellationCutoffMinutes?: number;
    rescheduleCutoffMinutes?: number;
  },
  targetDb: DatabaseSync = db
): SchedulingPolicy {
  if (input.timezone && !isValidIanaTimezone(input.timezone)) {
    throw new Error(`Invalid IANA timezone: ${input.timezone}`);
  }
  const current = getOrCreateDefaultPolicy(orgId, targetDb);
  targetDb
    .prepare(
      `UPDATE scheduling_policies
       SET timezone = COALESCE(?, timezone),
           working_hours_json = COALESCE(?, working_hours_json),
           min_notice_minutes = COALESCE(?, min_notice_minutes),
           max_horizon_days = COALESCE(?, max_horizon_days),
           buffer_before_minutes = COALESCE(?, buffer_before_minutes),
           buffer_after_minutes = COALESCE(?, buffer_after_minutes),
           cancellation_cutoff_minutes = COALESCE(?, cancellation_cutoff_minutes),
           reschedule_cutoff_minutes = COALESCE(?, reschedule_cutoff_minutes),
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(
      input.timezone ?? null,
      input.workingHours ? JSON.stringify(input.workingHours) : null,
      input.minNoticeMinutes ?? null,
      input.maxHorizonDays ?? null,
      input.bufferBeforeMinutes ?? null,
      input.bufferAfterMinutes ?? null,
      input.cancellationCutoffMinutes ?? null,
      input.rescheduleCutoffMinutes ?? null,
      current.id,
      orgId
    );
  return targetDb.prepare('SELECT * FROM scheduling_policies WHERE id = ?').get(current.id) as unknown as SchedulingPolicy;
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

async function fetchProviderBusyIntervals(
  orgId: string,
  connectionId: string | null | undefined,
  startUtc: string,
  endUtc: string,
  registry: CalendarProviderRegistry,
  targetDb: DatabaseSync
): Promise<BusyInterval[]> {
  if (!connectionId) return [];
  const conn = targetDb
    .prepare('SELECT id, provider, selected_calendar_id, status FROM calendar_connections WHERE id = ? AND organization_id = ?')
    .get(connectionId, orgId) as
    | { id: string; provider: CalendarProviderName; selected_calendar_id: string | null; status: string }
    | undefined;
  if (!conn || conn.status !== 'connected') return [];

  const tokens = getDecryptedConnectionTokens(orgId, conn.id, targetDb);
  if (!tokens) return [];

  const adapter = registry.get(conn.provider);
  let accessToken = tokens.accessToken;

  if (tokens.expiresAt && new Date(tokens.expiresAt).getTime() <= Date.now() + 30_000 && tokens.refreshToken) {
    const refreshed = await adapter.refreshToken(tokens.refreshToken);
    updateConnectionTokens(orgId, conn.id, refreshed, targetDb);
    accessToken = refreshed.accessToken;
  }

  return adapter.getBusyIntervals(accessToken, conn.selected_calendar_id || 'primary', startUtc, endUtc);
}

export async function getAvailability(
  orgId: string,
  input: {
    startDate: string; // YYYY-MM-DD
    endDate: string;   // YYYY-MM-DD
    timezone?: string;
    durationMinutes?: number;
    connectionId?: string | null;
    now?: Date;
    maxSuggestions?: number;
  },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
): Promise<{ timezone: string; slots: AvailableSlot[]; busyCount: number }> {
  const policy = getOrCreateDefaultPolicy(orgId, targetDb);
  const requestedTz = input.timezone || policy.timezone || 'Asia/Kolkata';
  if (!isValidIanaTimezone(requestedTz)) {
    throw new Error(`Invalid IANA timezone: ${requestedTz}`);
  }

  const duration = Math.max(10, Math.min(240, Number(input.durationMinutes ?? 30)));
  const maxSuggestions = Math.max(1, Math.min(50, Number(input.maxSuggestions ?? 20)));
  const now = input.now || new Date();
  const minStartMs = now.getTime() + policy.min_notice_minutes * 60_000;
  const maxEndMs = now.getTime() + policy.max_horizon_days * 86_400_000;

  let workingHours: WorkingHoursMap = DEFAULT_WORKING_HOURS;
  try {
    workingHours = JSON.parse(policy.working_hours_json || '{}');
  } catch {
    workingHours = DEFAULT_WORKING_HOURS;
  }

  const rangeStartUtc = new Date(`${input.startDate}T00:00:00.000Z`);
  const rangeEndUtc = new Date(`${input.endDate}T23:59:59.999Z`);
  if (Number.isNaN(rangeStartUtc.getTime()) || Number.isNaN(rangeEndUtc.getTime())) {
    throw new Error('Invalid startDate or endDate (expected YYYY-MM-DD)');
  }

  // Local appointments in org
  const localAppts = targetDb
    .prepare(
      `SELECT start_utc, end_utc FROM appointments
       WHERE organization_id = ?
         AND status IN ('pending', 'confirmed', 'reschedule_pending')
         AND end_utc >= ? AND start_utc <= ?`
    )
    .all(orgId, new Date(rangeStartUtc.getTime() - 86_400_000).toISOString(), new Date(rangeEndUtc.getTime() + 86_400_000).toISOString()) as {
      start_utc: string;
      end_utc: string;
    }[];

  const providerBusy = await fetchProviderBusyIntervals(
    orgId,
    input.connectionId,
    new Date(rangeStartUtc.getTime() - 86_400_000).toISOString(),
    new Date(rangeEndUtc.getTime() + 86_400_000).toISOString(),
    registry,
    targetDb
  );

  const busyRanges = [
    ...localAppts.map((a) => ({
      start: new Date(a.start_utc).getTime() - policy.buffer_before_minutes * 60_000,
      end: new Date(a.end_utc).getTime() + policy.buffer_after_minutes * 60_000,
    })),
    ...providerBusy.map((b) => ({
      start: new Date(b.startUtc).getTime() - policy.buffer_before_minutes * 60_000,
      end: new Date(b.endUtc).getTime() + policy.buffer_after_minutes * 60_000,
    })),
  ];

  const slots: AvailableSlot[] = [];
  const seenStart = new Set<string>();

  const [sY, sM, sD] = input.startDate.split('-').map(Number);
  const [eY, eM, eD] = input.endDate.split('-').map(Number);
  const cursor = new Date(Date.UTC(sY, sM - 1, sD));
  const endCursor = new Date(Date.UTC(eY, eM - 1, eD));

  while (cursor <= endCursor && slots.length < maxSuggestions) {
    const y = cursor.getUTCFullYear();
    const m = cursor.getUTCMonth() + 1;
    const d = cursor.getUTCDate();
    const dayKey = WEEKDAY_KEYS[cursor.getUTCDay()];
    const windows = workingHours[dayKey] || [];

    for (const [wStart, wEnd] of windows) {
      const [sh, sm] = wStart.split(':').map(Number);
      const [eh, em] = wEnd.split(':').map(Number);

      const winStart = zonedLocalToUtc(y, m, d, sh, sm, policy.timezone);
      let winEnd = zonedLocalToUtc(y, m, d, eh, em, policy.timezone);
      if (!winStart || !winEnd) continue;

      // Support cross-midnight working hours (e.g., 22:00 -> 02:00 next day)
      if (winEnd.getTime() <= winStart.getTime()) {
        const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
        winEnd = zonedLocalToUtc(
          nextDay.getUTCFullYear(),
          nextDay.getUTCMonth() + 1,
          nextDay.getUTCDate(),
          eh,
          em,
          policy.timezone
        );
        if (!winEnd) continue;
      }

      let slotMs = winStart.getTime();
      while (slotMs + duration * 60_000 <= winEnd.getTime() && slots.length < maxSuggestions) {
        const slotEndMs = slotMs + duration * 60_000;
        if (slotMs >= minStartMs && slotEndMs <= maxEndMs) {
          const hasConflict = busyRanges.some((b) => intervalsOverlap(slotMs, slotEndMs, b.start, b.end));
          if (!hasConflict) {
            const startIso = new Date(slotMs).toISOString();
            if (!seenStart.has(startIso)) {
              seenStart.add(startIso);
              slots.push({
                startUtc: startIso,
                endUtc: new Date(slotEndMs).toISOString(),
                startLocal: formatLocalIso(new Date(slotMs), requestedTz),
                endLocal: formatLocalIso(new Date(slotEndMs), requestedTz),
                timezone: requestedTz,
              });
            }
          }
        }
        slotMs += duration * 60_000;
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { timezone: requestedTz, slots, busyCount: busyRanges.length };
}

export async function getAvailableSlots(
  orgId: string,
  input: Parameters<typeof getAvailability>[1],
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
): Promise<AvailableSlot[]> {
  const res = await getAvailability(orgId, input, registry, targetDb);
  return res.slots;
}

export async function validateSlot(
  orgId: string,
  input: {
    startUtc: string;
    endUtc: string;
    timezone: string;
    connectionId?: string | null;
    excludeAppointmentId?: string;
    now?: Date;
  },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
): Promise<{ valid: boolean; reason?: string }> {
  if (!isValidIanaTimezone(input.timezone)) {
    return { valid: false, reason: 'invalid_timezone' };
  }
  const startMs = new Date(input.startUtc).getTime();
  const endMs = new Date(input.endUtc).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return { valid: false, reason: 'invalid_time_range' };
  }

  const policy = getOrCreateDefaultPolicy(orgId, targetDb);
  const now = input.now || new Date();
  if (startMs < now.getTime() + policy.min_notice_minutes * 60_000) {
    return { valid: false, reason: 'violates_minimum_notice' };
  }
  if (endMs > now.getTime() + policy.max_horizon_days * 86_400_000) {
    return { valid: false, reason: 'exceeds_booking_horizon' };
  }

  const localConflicts = targetDb
    .prepare(
      `SELECT id FROM appointments
       WHERE organization_id = ?
         AND status IN ('pending', 'confirmed', 'reschedule_pending')
         AND id != COALESCE(?, '')
         AND start_utc < ? AND end_utc > ?`
    )
    .all(
      orgId,
      input.excludeAppointmentId || null,
      new Date(endMs + policy.buffer_after_minutes * 60_000).toISOString(),
      new Date(startMs - policy.buffer_before_minutes * 60_000).toISOString()
    );

  if (localConflicts.length > 0) {
    return { valid: false, reason: 'local_conflict' };
  }

  const providerBusy = await fetchProviderBusyIntervals(
    orgId,
    input.connectionId,
    new Date(startMs - policy.buffer_before_minutes * 60_000).toISOString(),
    new Date(endMs + policy.buffer_after_minutes * 60_000).toISOString(),
    registry,
    targetDb
  );

  const hasProviderConflict = providerBusy.some((b) =>
    intervalsOverlap(
      startMs,
      endMs,
      new Date(b.startUtc).getTime() - policy.buffer_before_minutes * 60_000,
      new Date(b.endUtc).getTime() + policy.buffer_after_minutes * 60_000
    )
  );
  if (hasProviderConflict) {
    return { valid: false, reason: 'provider_busy_conflict' };
  }

  return { valid: true };
}

export const revalidateSlotBeforeBooking = validateSlot;
