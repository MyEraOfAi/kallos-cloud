import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../services/db.js';
import { PaymentProviderRegistry, defaultPaymentRegistry } from '../services/paymentProviders/paymentProviderRegistry.js';
import {
  issueInvoiceForPayment,
  logBillingAudit,
  transitionSubscriptionStatus,
} from '../services/billing/subscriptionService.js';

export interface BillingWebhooksOptions {
  targetDb?: DatabaseSync;
  registry?: PaymentProviderRegistry;
  webhookSecret?: string;
}

export function createBillingWebhooksRouter(options: BillingWebhooksOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;
  const registry = options.registry || defaultPaymentRegistry;

  router.post('/razorpay', (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawBody = String((req as any).rawBody || '');
      const signature = String(req.headers['x-razorpay-signature'] || '').trim();
      if (!rawBody || !signature) {
        return res.status(400).json({ error: 'Missing rawBody or x-razorpay-signature header' });
      }

      const provider = registry.get('razorpay');
      const verified = provider.verifyWebhookSignature(rawBody, signature, options.webhookSecret);
      if (!verified) {
        return res.status(403).json({ error: 'Invalid Razorpay webhook signature', code: 'INVALID_WEBHOOK_SIGNATURE' });
      }

      const body = req.body || {};
      const eventType = String(body.event || '').trim();
      const paymentEntity = body?.payload?.payment?.entity;
      const subEntity = body?.payload?.subscription?.entity;
      const providerEventId = String(
        req.headers['x-razorpay-event-id'] ||
          body.event_id ||
          `${eventType}:${subEntity?.id || paymentEntity?.id || 'unknown'}:${body.created_at || ''}`
      );

      if (!eventType) {
        return res.status(400).json({ error: 'Missing Razorpay event type' });
      }

      const dup = targetDb
        .prepare("SELECT id FROM billing_webhook_events WHERE provider = 'razorpay' AND provider_event_id = ?")
        .get(providerEventId);
      if (dup) {
        return res.status(200).json({ status: 'duplicate_ignored' });
      }

      const payloadHash = crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex');
      const wevtId = `bwevt_${crypto.randomUUID()}`;

      // Resolve organization strictly from verified local provider records (never payload notes alone)
      let sub: Record<string, any> | undefined;
      if (subEntity?.id) {
        sub = targetDb
          .prepare('SELECT * FROM organization_subscriptions WHERE provider_subscription_id = ?')
          .get(String(subEntity.id)) as Record<string, any> | undefined;
      }
      let localPayment: Record<string, any> | undefined;
      if (paymentEntity?.order_id) {
        localPayment = targetDb
          .prepare('SELECT * FROM billing_payments WHERE provider_order_id = ?')
          .get(String(paymentEntity.order_id)) as Record<string, any> | undefined;
      } else if (paymentEntity?.id) {
        localPayment = targetDb
          .prepare('SELECT * FROM billing_payments WHERE provider_payment_id = ?')
          .get(String(paymentEntity.id)) as Record<string, any> | undefined;
      }

      const orgId = sub?.organization_id || localPayment?.organization_id || null;
      if (!orgId) {
        targetDb
          .prepare(
            `INSERT INTO billing_webhook_events (id, provider, provider_event_id, event_type, payload_hash, processing_status, failure_reason)
             VALUES (?, 'razorpay', ?, ?, ?, 'ignored', 'unmatched_provider_entity')`
          )
          .run(wevtId, providerEventId, eventType, payloadHash);
        return res.status(200).json({ status: 'ignored_unmatched' });
      }

      targetDb.exec('BEGIN IMMEDIATE');
      try {
        if (eventType === 'subscription.activated' || eventType === 'subscription.charged') {
          if (sub && sub.status !== 'cancelled' && sub.status !== 'expired') {
            const periodEnd = subEntity?.current_end
              ? new Date(Number(subEntity.current_end) * 1000).toISOString()
              : sub.current_period_end;
            transitionSubscriptionStatus(
              orgId,
              sub.id,
              'active',
              { actor: 'razorpay_webhook', source: eventType, periodEndIso: periodEnd },
              targetDb
            );
          }
          if (paymentEntity?.id) {
            const payId = `bpay_${crypto.randomUUID()}`;
            targetDb
              .prepare(
                `INSERT INTO billing_payments (id, organization_id, subscription_id, provider, provider_payment_id, amount_minor, currency, status, captured_at)
                 VALUES (?, ?, ?, 'razorpay', ?, ?, ?, 'captured', datetime('now'))
                 ON CONFLICT(provider_payment_id) DO UPDATE SET status = 'captured', captured_at = datetime('now')`
              )
              .run(payId, orgId, sub?.id || null, String(paymentEntity.id), Number(paymentEntity.amount || sub?.amount_minor || 0), String(paymentEntity.currency || 'INR'));

            if (sub) {
              issueInvoiceForPayment(
                orgId,
                {
                  subscriptionId: sub.id,
                  paymentId: payId,
                  amountMinor: Number(paymentEntity.amount || sub.amount_minor),
                  currency: String(paymentEntity.currency || sub.currency),
                  periodStart: sub.current_period_start,
                  periodEnd: sub.current_period_end,
                },
                targetDb
              );
            }
          }
        } else if (eventType === 'payment.failed') {
          if (localPayment) {
            targetDb
              .prepare(
                `UPDATE billing_payments
                 SET status = 'failed', failure_code = ?, failure_description = ?, updated_at = datetime('now')
                 WHERE id = ?`
              )
              .run(paymentEntity?.error_code || null, paymentEntity?.error_description || 'Payment failed', localPayment.id);
          }
          if (sub && sub.status === 'active') {
            transitionSubscriptionStatus(orgId, sub.id, 'past_due', { actor: 'razorpay_webhook', source: eventType }, targetDb);
          }
        } else if (eventType === 'subscription.halted' && sub) {
          if (sub.status !== 'cancelled' && sub.status !== 'expired') {
            transitionSubscriptionStatus(orgId, sub.id, 'halted', { actor: 'razorpay_webhook', source: eventType }, targetDb);
          }
        } else if (eventType === 'subscription.cancelled' && sub) {
          if (sub.status !== 'cancelled' && sub.status !== 'expired') {
            transitionSubscriptionStatus(orgId, sub.id, 'cancelled', { actor: 'razorpay_webhook', source: eventType }, targetDb);
          }
        } else if (eventType === 'payment.captured' && localPayment) {
          targetDb
            .prepare("UPDATE billing_payments SET provider_payment_id = ?, status = 'captured', captured_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
            .run(String(paymentEntity?.id || ''), localPayment.id);
          const now = new Date();
          issueInvoiceForPayment(
            orgId,
            {
              paymentId: localPayment.id,
              amountMinor: localPayment.amount_minor,
              currency: localPayment.currency,
              periodStart: now.toISOString(),
              periodEnd: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
            },
            targetDb
          );
        }

        targetDb
          .prepare(
            `INSERT INTO billing_webhook_events (id, provider, provider_event_id, event_type, payload_hash, processing_status, processed_at)
             VALUES (?, 'razorpay', ?, ?, ?, 'processed', datetime('now'))`
          )
          .run(wevtId, providerEventId, eventType, payloadHash);

        logBillingAudit(orgId, { actor: 'razorpay_webhook', action: `webhook_${eventType}`, source: 'webhook' }, targetDb);
        targetDb.exec('COMMIT');
      } catch (innerErr) {
        targetDb.exec('ROLLBACK');
        throw innerErr;
      }

      return res.status(200).json({ status: 'processed', eventType });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const billingWebhooksRouter: Router = createBillingWebhooksRouter();
