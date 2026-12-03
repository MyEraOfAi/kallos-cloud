import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../services/db.js';
import { enqueueSchedulingJob, recordAppointmentEvent } from '../services/scheduling/bookingService.js';

export interface SchedulingWebhooksOptions {
  targetDb?: DatabaseSync;
  calcomWebhookSecret?: string;
}

export function createSchedulingWebhooksRouter(options: SchedulingWebhooksOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;

  function computePayloadHash(raw: string): string {
    return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  }

  // Google Calendar Push Notification Channel
  router.post('/google', (req: Request, res: Response, next: NextFunction) => {
    try {
      const channelId = String(req.headers['x-goog-channel-id'] || '').trim();
      const channelToken = String(req.headers['x-goog-channel-token'] || '').trim();
      const messageNum = String(req.headers['x-goog-message-number'] || '').trim();
      const resourceState = String(req.headers['x-goog-resource-state'] || 'exists').trim();

      if (!channelId || !channelToken || !messageNum) {
        return res.status(400).json({ error: 'Missing Google Calendar watch channel headers' });
      }

      const conn = targetDb
        .prepare('SELECT id, organization_id, watch_channel_token FROM calendar_connections WHERE watch_channel_id = ?')
        .get(channelId) as { id: string; organization_id: string; watch_channel_token: string | null } | undefined;

      if (!conn || conn.watch_channel_token !== channelToken) {
        return res.status(403).json({ error: 'Invalid Google watch channel token' });
      }

      const providerEventId = `${channelId}:${messageNum}`;
      const existing = targetDb
        .prepare("SELECT id FROM scheduling_webhook_events WHERE provider = 'google' AND provider_event_id = ?")
        .get(providerEventId);
      if (existing) {
        return res.status(200).json({ status: 'duplicate_ignored' });
      }

      const eventId = `swevt_${crypto.randomUUID()}`;
      const payloadHash = computePayloadHash((req as any).rawBody || JSON.stringify(req.body || {}));
      targetDb
        .prepare(
          `INSERT INTO scheduling_webhook_events (id, provider, provider_event_id, organization_id, event_type, payload_hash, processing_status, processed_at)
           VALUES (?, 'google', ?, ?, ?, ?, 'processed', datetime('now'))`
        )
        .run(eventId, providerEventId, conn.organization_id, resourceState, payloadHash);

      enqueueSchedulingJob(
        conn.organization_id,
        'provider_sync',
        { connectionId: conn.id, resourceState },
        `gsync:${providerEventId}`,
        targetDb
      );

      return res.status(200).json({ status: 'processed', organizationId: conn.organization_id });
    } catch (err) {
      return next(err);
    }
  });

  // Cal.com Webhook Endpoint
  router.post('/calcom', (req: Request, res: Response, next: NextFunction) => {
    try {
      const secret = (options.calcomWebhookSecret ?? process.env.CALCOM_WEBHOOK_SECRET ?? '').trim();
      const sigHeader = String(req.headers['x-cal-signature-256'] || '').trim();
      const rawBody = String((req as any).rawBody || JSON.stringify(req.body || {}));

      if (!secret || !sigHeader) {
        return res.status(403).json({ error: 'Missing Cal.com webhook signature or secret' });
      }
      const expectedSig = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
      if (sigHeader.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sigHeader), Buffer.from(expectedSig))) {
        return res.status(403).json({ error: 'Invalid Cal.com webhook signature' });
      }

      const body = req.body || {};
      const triggerEvent = String(body.triggerEvent || '').toUpperCase();
      const payload = body.payload || {};
      const providerBookingId = String(payload.uid || payload.bookingId || payload.id || '').trim();
      const providerEventId = String(body.id || `${triggerEvent}:${providerBookingId}:${body.createdAt || ''}`);

      if (!triggerEvent || !providerBookingId) {
        return res.status(400).json({ error: 'Invalid Cal.com webhook payload' });
      }

      const dup = targetDb
        .prepare("SELECT id FROM scheduling_webhook_events WHERE provider = 'calcom' AND provider_event_id = ?")
        .get(providerEventId);
      if (dup) {
        return res.status(200).json({ status: 'duplicate_ignored' });
      }

      // Resolve organization strictly from verified local appointment record (never payload)
      const appt = targetDb
        .prepare("SELECT * FROM appointments WHERE provider = 'calcom' AND provider_booking_id = ?")
        .get(providerBookingId) as Record<string, any> | undefined;

      const payloadHash = computePayloadHash(rawBody);
      const wevtId = `swevt_${crypto.randomUUID()}`;

      if (!appt) {
        targetDb
          .prepare(
            `INSERT INTO scheduling_webhook_events (id, provider, provider_event_id, organization_id, event_type, payload_hash, processing_status, failure_reason)
             VALUES (?, 'calcom', ?, NULL, ?, ?, 'ignored', 'appointment_not_found')`
          )
          .run(wevtId, providerEventId, triggerEvent, payloadHash);
        return res.status(200).json({ status: 'ignored_unknown_booking' });
      }

      if (triggerEvent === 'BOOKING_CANCELLED') {
        if (appt.status !== 'cancelled') {
          targetDb
            .prepare("UPDATE appointments SET status = 'cancelled', cancellation_reason = 'provider_webhook', updated_at = datetime('now') WHERE id = ?")
            .run(appt.id);
          recordAppointmentEvent(
            appt.organization_id,
            appt.id,
            { eventType: 'webhook_cancelled', previousStatus: appt.status, newStatus: 'cancelled', source: 'calcom_webhook' },
            targetDb
          );
          if (appt.customer_action_id) {
            targetDb
              .prepare("UPDATE customer_actions SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?")
              .run(appt.customer_action_id);
          }
        }
      } else if (triggerEvent === 'BOOKING_RESCHEDULED' && payload.startTime && payload.endTime) {
        targetDb
          .prepare("UPDATE appointments SET start_utc = ?, end_utc = ?, status = 'confirmed', updated_at = datetime('now') WHERE id = ?")
          .run(payload.startTime, payload.endTime, appt.id);
        recordAppointmentEvent(
          appt.organization_id,
          appt.id,
          {
            eventType: 'webhook_rescheduled',
            previousStatus: appt.status,
            newStatus: 'confirmed',
            source: 'calcom_webhook',
            metadata: { startTime: payload.startTime, endTime: payload.endTime },
          },
          targetDb
        );
      }

      targetDb
        .prepare(
          `INSERT INTO scheduling_webhook_events (id, provider, provider_event_id, organization_id, event_type, payload_hash, processing_status, processed_at)
           VALUES (?, 'calcom', ?, ?, ?, ?, 'processed', datetime('now'))`
        )
        .run(wevtId, providerEventId, appt.organization_id, triggerEvent, payloadHash);

      return res.status(200).json({ status: 'processed', appointmentId: appt.id });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const schedulingWebhooksRouter: Router = createSchedulingWebhooksRouter();
