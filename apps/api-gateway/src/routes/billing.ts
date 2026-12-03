import { Router, Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db, getOrgWallet, creditOrgWallet, getOrgTransactions } from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import { PaymentProviderError } from '../services/paymentProviders/paymentProvider.js';
import { PaymentProviderRegistry, defaultPaymentRegistry } from '../services/paymentProviders/paymentProviderRegistry.js';
import {
  ensureOrganizationSubscription,
  initiatePlanCheckout,
  issueInvoiceForPayment,
  listPlansWithPrices,
  logBillingAudit,
  transitionSubscriptionStatus,
} from '../services/billing/subscriptionService.js';
import { getOrganizationEntitlements, getRemainingUsage } from '../services/billing/entitlementsService.js';

export interface BillingRouterOptions {
  targetDb?: DatabaseSync;
  jwtOpts?: JwtVerificationOptions;
  registry?: PaymentProviderRegistry;
}

export function createBillingRouter(
  targetDbOrOpts: DatabaseSync | BillingRouterOptions = db,
  jwtOptsArg: JwtVerificationOptions = {}
): Router {
  const isOpts = targetDbOrOpts && typeof targetDbOrOpts === 'object' && ('targetDb' in targetDbOrOpts || 'registry' in targetDbOrOpts || 'jwtOpts' in targetDbOrOpts);
  const targetDb = isOpts ? (targetDbOrOpts as BillingRouterOptions).targetDb || db : (targetDbOrOpts as DatabaseSync);
  const jwtOpts = isOpts ? (targetDbOrOpts as BillingRouterOptions).jwtOpts || {} : jwtOptsArg;
  const registry = isOpts ? (targetDbOrOpts as BillingRouterOptions).registry || defaultPaymentRegistry : defaultPaymentRegistry;

  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  // 1. Plan Catalog & Versioned Prices
  router.get('/plans', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    return res.json({ plans: listPlansWithPrices(targetDb) });
  });

  // 2. Current Organization Subscription, Entitlements & Usage
  router.get('/subscription', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response) => {
    const { subscription, entitlements } = getOrganizationEntitlements(req.orgId!, targetDb);
    const { period, usage } = getRemainingUsage(req.orgId!, targetDb);
    const plan = targetDb.prepare('SELECT id, code, name, description FROM billing_plans WHERE id = ?').get(subscription.plan_id);
    return res.json({ subscription, plan, entitlements, period, usage });
  });

  router.get('/usage', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response) => {
    return res.json(getRemainingUsage(req.orgId!, targetDb));
  });

  router.get('/invoices', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response) => {
    const invoices = targetDb
      .prepare('SELECT * FROM billing_invoices WHERE organization_id = ? ORDER BY issued_at DESC LIMIT 50')
      .all(req.orgId!);
    const payments = targetDb
      .prepare('SELECT * FROM billing_payments WHERE organization_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.orgId!);
    return res.json({ invoices, payments });
  });

  // 3. Initiate Server-Side Checkout (Subscription or One-Time Order — never accepts client price)
  router.post('/checkout/initiate', requireAuth, requireOrg, requirePermission('billing:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { planCode, mode = 'subscription' } = req.body || {};
      if (!planCode) return res.status(400).json({ error: 'planCode is required' });
      const result = await initiatePlanCheckout(
        req.orgId!,
        {
          planCode: String(planCode),
          mode: mode === 'order' ? 'order' : 'subscription',
          actorId: req.user?.userId,
          customerEmail: req.user?.email,
        },
        registry,
        targetDb
      );
      return res.status(201).json(result);
    } catch (err: any) {
      if (err instanceof PaymentProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err?.message?.includes('not found') || err?.message?.includes('Free plan')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  // 4. Verify Razorpay Order Checkout (Server-Side Signature & Stored Order Lookup)
  router.post('/checkout/verify-order', requireAuth, requireOrg, requirePermission('billing:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required' });
      }

      const localPay = targetDb
        .prepare('SELECT * FROM billing_payments WHERE organization_id = ? AND provider_order_id = ?')
        .get(req.orgId!, String(razorpay_order_id)) as Record<string, any> | undefined;
      if (!localPay) {
        return res.status(404).json({ error: 'Order record not found for this organization' });
      }

      const provider = registry.get('razorpay');
      const valid = provider.verifyOrderCheckoutSignature(String(localPay.provider_order_id), String(razorpay_payment_id), String(razorpay_signature));
      if (!valid) {
        return res.status(400).json({ error: 'Invalid Razorpay order signature', code: 'INVALID_PAYMENT_SIGNATURE' });
      }

      const fetched = await provider.fetchPayment(String(razorpay_payment_id));
      if (fetched.status !== 'captured' && fetched.status !== 'authorized') {
        return res.status(400).json({ error: `Payment is in state '${fetched.status}'`, code: 'PAYMENT_NOT_CAPTURED' });
      }
      if (fetched.amount !== localPay.amount_minor || fetched.currency !== localPay.currency) {
        return res.status(400).json({ error: 'Payment amount or currency mismatch', code: 'PAYMENT_MISMATCH' });
      }

      const paymentStatus = fetched.status === 'captured' ? 'captured' : 'authorized';
      targetDb
        .prepare(
          `UPDATE billing_payments
           SET provider_payment_id = ?, status = ?, payment_method_category = ?,
               captured_at = CASE WHEN ? = 'captured' THEN datetime('now') ELSE captured_at END,
               updated_at = datetime('now')
           WHERE id = ?`
        )
        .run(fetched.id, paymentStatus, fetched.method || null, paymentStatus, localPay.id);

      let invoice = null;
      if (paymentStatus === 'captured') {
        const now = new Date();
        const periodEnd = new Date(now.getTime() + 30 * 86_400_000).toISOString();
        invoice = issueInvoiceForPayment(
          req.orgId!,
          {
            paymentId: localPay.id,
            amountMinor: localPay.amount_minor,
            currency: localPay.currency,
            periodStart: now.toISOString(),
            periodEnd,
          },
          targetDb
        );
      }

      return res.json({ verified: true, status: paymentStatus, paymentId: localPay.id, invoice });
    } catch (err: any) {
      if (err instanceof PaymentProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  // 5. Verify Razorpay Recurring Subscription Checkout
  router.post('/checkout/verify-subscription', requireAuth, requireOrg, requirePermission('billing:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { razorpay_subscription_id, razorpay_payment_id, razorpay_signature } = req.body || {};
      if (!razorpay_subscription_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ error: 'razorpay_subscription_id, razorpay_payment_id, and razorpay_signature are required' });
      }

      const sub = targetDb
        .prepare('SELECT * FROM organization_subscriptions WHERE organization_id = ? AND provider_subscription_id = ?')
        .get(req.orgId!, String(razorpay_subscription_id)) as Record<string, any> | undefined;
      if (!sub) {
        return res.status(404).json({ error: 'Subscription not found for this organization' });
      }

      const provider = registry.get('razorpay');
      const valid = provider.verifySubscriptionCheckoutSignature(
        String(sub.provider_subscription_id),
        String(razorpay_payment_id),
        String(razorpay_signature)
      );
      if (!valid) {
        return res.status(400).json({ error: 'Invalid Razorpay subscription signature', code: 'INVALID_SUBSCRIPTION_SIGNATURE' });
      }

      const payId = `bpay_${crypto.randomUUID()}`;
      targetDb
        .prepare(
          `INSERT INTO billing_payments (id, organization_id, subscription_id, provider, provider_payment_id, amount_minor, currency, status, captured_at)
           VALUES (?, ?, ?, 'razorpay', ?, ?, ?, 'captured', datetime('now'))
           ON CONFLICT(provider_payment_id) DO NOTHING`
        )
        .run(payId, req.orgId!, sub.id, String(razorpay_payment_id), sub.amount_minor, sub.currency);

      const updatedSub = transitionSubscriptionStatus(
        req.orgId!,
        sub.id,
        'active',
        { actor: req.user?.userId, source: 'checkout_verify' },
        targetDb
      );

      const invoice = issueInvoiceForPayment(
        req.orgId!,
        {
          subscriptionId: sub.id,
          paymentId: payId,
          amountMinor: sub.amount_minor,
          currency: sub.currency,
          periodStart: sub.current_period_start,
          periodEnd: sub.current_period_end,
        },
        targetDb
      );

      return res.json({ verified: true, subscription: updatedSub, invoice });
    } catch (err: any) {
      if (err instanceof PaymentProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  // 6. Cancel / Pause / Resume Subscription
  router.post('/subscription/cancel', requireAuth, requireOrg, requirePermission('billing:write'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { cancelAtPeriodEnd = true } = req.body || {};
      const sub = ensureOrganizationSubscription(req.orgId!, targetDb);
      if (sub.provider_subscription_id) {
        try {
          await registry.get('razorpay').cancelSubscription(sub.provider_subscription_id, Boolean(cancelAtPeriodEnd));
        } catch {}
      }

      if (cancelAtPeriodEnd) {
        targetDb
          .prepare("UPDATE organization_subscriptions SET cancel_at_period_end = 1, updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
          .run(sub.id, req.orgId!);
        logBillingAudit(req.orgId!, { actor: req.user?.userId, action: 'subscription_cancel_scheduled', newValue: { cancelAtPeriodEnd: true } }, targetDb);
        return res.json({ subscription: targetDb.prepare('SELECT * FROM organization_subscriptions WHERE id = ?').get(sub.id) });
      }

      const cancelled = transitionSubscriptionStatus(req.orgId!, sub.id, 'cancelled', { actor: req.user?.userId, source: 'api' }, targetDb);
      return res.json({ subscription: cancelled });
    } catch (err) {
      return next(err);
    }
  });

  // 7. Legacy Prepaid Wallet Endpoints (Hardened — no signature bypass!)
  router.get('/wallet', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const wallet = getOrgWallet(req.orgId!, targetDb);
      const balance = wallet.balance_inr;
      return res.json({
        balanceInr: balance,
        currency: 'INR',
        minutesAvailable: {
          standardVoice: Math.floor(balance / 5.0),
          regionalVoice: Math.floor(balance / 6.8),
        },
        autoRecharge: { enabled: false, thresholdInr: 1000.0, rechargeAmountInr: 5000.0 },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/razorpay/verify', requireAuth, requireOrg, requirePermission('billing:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount } = req.body || {};
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required' });
      }
      const valid = registry.get('razorpay').verifyOrderCheckoutSignature(
        String(razorpay_order_id),
        String(razorpay_payment_id),
        String(razorpay_signature)
      );
      if (!valid) {
        return res.status(400).json({ error: 'Invalid payment signature verification failed' });
      }

      const numAmount = Number(amount);
      if (Number.isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: 'Valid positive amount is required' });
      }

      const newBalance = creditOrgWallet(req.orgId!, numAmount, { type: 'recharge', desc: `Razorpay Recharge (${razorpay_payment_id})` }, targetDb);
      return res.json({ status: 'verified', paymentId: razorpay_payment_id, creditedInr: numAmount, newBalanceInr: newBalance });
    } catch (err: any) {
      if (err instanceof PaymentProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  router.get('/transactions', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const transactions = getOrgTransactions(req.orgId!, 50, targetDb);
      return res.json({ count: transactions.length, transactions });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const billingRouter: Router = createBillingRouter();
