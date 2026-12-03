import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { getAvailability, getOrCreateDefaultPolicy } from './availabilityService.js';
import { bookAppointment, cancelAppointment, rescheduleAppointment } from './bookingService.js';
import { CalendarProviderRegistry, defaultCalendarRegistry } from './providers/registry.js';

export interface VoiceSchedulingResult {
  handled: boolean;
  intent?: 'check_availability' | 'book_appointment' | 'get_customer_appointments' | 'cancel_appointment' | 'reschedule_appointment';
  reply?: string;
  slots?: any[];
  appointment?: any;
  appointments?: any[];
  requiresConfirmation?: boolean;
}

/**
 * Controlled Voice Agent Scheduling Tools:
 * - Never invents availability.
 * - Never books or cancels without explicit confirmation.
 * - Strictly organization-scoped and customer-isolated.
 */
export async function handleVoiceSchedulingIntent(
  orgId: string,
  input: {
    message: string;
    customerId?: string | null;
    customerName?: string;
    customerPhone?: string;
    agentId?: string;
    timezone?: string;
    confirmedSlot?: { startUtc: string; endUtc: string; title?: string; idempotencyKey?: string };
    cancelConfirmedAppointmentId?: string;
    rescheduleConfirmed?: { appointmentId: string; startUtc: string; endUtc: string };
    now?: Date;
  },
  registry: CalendarProviderRegistry = defaultCalendarRegistry,
  targetDb: DatabaseSync = db
): Promise<VoiceSchedulingResult> {
  const text = input.message.toLowerCase();
  const policy = getOrCreateDefaultPolicy(orgId, targetDb);
  const tz = input.timezone || policy.timezone || 'Asia/Kolkata';

  // 1. Explicit confirmation to book a selected slot
  if (input.confirmedSlot) {
    if (!input.customerName && !input.customerId) {
      return {
        handled: true,
        intent: 'book_appointment',
        requiresConfirmation: true,
        reply: 'Could you please confirm your full name before I finalize the appointment?',
      };
    }
    const res = await bookAppointment(
      orgId,
      {
        customerId: input.customerId || undefined,
        agentId: input.agentId,
        title: input.confirmedSlot.title || 'Consultation',
        customerName: input.customerName || 'Caller',
        customerPhone: input.customerPhone,
        startUtc: input.confirmedSlot.startUtc,
        endUtc: input.confirmedSlot.endUtc,
        timezone: tz,
        idempotencyKey: input.confirmedSlot.idempotencyKey,
        now: input.now,
      },
      registry,
      targetDb
    );
    return {
      handled: true,
      intent: 'book_appointment',
      appointment: res.appointment,
      reply: `Your appointment is confirmed for ${input.confirmedSlot.startUtc} (${tz}). I have recorded it for you.`,
    };
  }

  // 2. Explicit confirmation to cancel
  if (input.cancelConfirmedAppointmentId) {
    if (!input.customerId) {
      return {
        handled: true,
        intent: 'cancel_appointment',
        requiresConfirmation: true,
        reply: 'For security, please verify your account before I can cancel an appointment.',
      };
    }
    const existing = targetDb
      .prepare('SELECT id FROM appointments WHERE id = ? AND organization_id = ? AND customer_id = ?')
      .get(input.cancelConfirmedAppointmentId, orgId, input.customerId);
    if (!existing) {
      return {
        handled: true,
        intent: 'cancel_appointment',
        reply: 'I could not find that appointment on your profile.',
      };
    }
    const cancelled = await cancelAppointment(orgId, input.cancelConfirmedAppointmentId, { now: input.now }, registry, targetDb);
    return {
      handled: true,
      intent: 'cancel_appointment',
      appointment: cancelled,
      reply: 'Your appointment has been cancelled.',
    };
  }

  // 3. Explicit confirmation to reschedule
  if (input.rescheduleConfirmed) {
    const resched = await rescheduleAppointment(
      orgId,
      input.rescheduleConfirmed.appointmentId,
      { startUtc: input.rescheduleConfirmed.startUtc, endUtc: input.rescheduleConfirmed.endUtc, timezone: tz, now: input.now },
      registry,
      targetDb
    );
    return {
      handled: true,
      intent: 'reschedule_appointment',
      appointment: resched,
      reply: resched ? `Your appointment has been rescheduled to ${input.rescheduleConfirmed.startUtc} (${tz}).` : 'Appointment not found.',
    };
  }

  // 4. Retrieve customer appointments
  if (/\b(my\s+appointment|existing\s+booking|when\s+is\s+my\s+(?:call|visit|meeting|appointment))\b/i.test(text)) {
    if (!input.customerId) {
      return {
        handled: true,
        intent: 'get_customer_appointments',
        appointments: [],
        reply: 'I will need to verify your profile first before sharing appointment details.',
      };
    }
    const appts = targetDb
      .prepare(
        `SELECT id, title, start_utc, end_utc, timezone, status
         FROM appointments
         WHERE organization_id = ? AND customer_id = ? AND status IN ('pending', 'confirmed', 'reschedule_pending')
         ORDER BY start_utc ASC LIMIT 5`
      )
      .all(orgId, input.customerId) as any[];
    if (appts.length === 0) {
      return {
        handled: true,
        intent: 'get_customer_appointments',
        appointments: [],
        reply: 'You do not have any upcoming appointments scheduled right now. Would you like me to check available slots?',
      };
    }
    return {
      handled: true,
      intent: 'get_customer_appointments',
      appointments: appts,
      reply: `You have ${appts.length} upcoming appointment(s), starting with ${appts[0].title} at ${appts[0].start_utc} (${appts[0].timezone}).`,
    };
  }

  // 5. Availability / booking inquiry (offers real slots, never auto-books)
  if (/\b(book|schedule|appointment|slot|availability|available|consultation|visit|walkthrough)\b/i.test(text)) {
    const now = input.now || new Date();
    const startDate = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
    const endDate = new Date(now.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);

    const avail = await getAvailability(
      orgId,
      { startDate, endDate, timezone: tz, durationMinutes: 30, now, maxSuggestions: 3 },
      registry,
      targetDb
    );

    if (avail.slots.length === 0) {
      return {
        handled: true,
        intent: 'check_availability',
        slots: [],
        reply: `I checked our calendar in ${tz}, and there are no open slots in the next 3 days. Would you like me to check next week?`,
      };
    }

    const choices = avail.slots.map((s) => s.startLocal).join(', ');
    return {
      handled: true,
      intent: 'check_availability',
      slots: avail.slots,
      requiresConfirmation: true,
      reply: `I have these open slots (${tz}): ${choices}. Which one works best for you so I can confirm it?`,
    };
  }

  return { handled: false };
}
