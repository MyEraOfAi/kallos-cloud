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

export function createBillingRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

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
        autoRecharge: {
          enabled: false,
          thresholdInr: 1000.0,
          rechargeAmountInr: 5000.0,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/razorpay/order', requireAuth, requireOrg, requirePermission('billing:write'), (req: AuthenticatedRequest, res: Response) => {
    const { amount = 5000, packId = 'growth_scale' } = req.body || {};
    const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_live_kallos_cloud';

    return res.json({
      orderId,
      amount,
      currency: 'INR',
      packId,
      razorpay_key_id: keyId,
      notes: {
        service: 'KallOS AI Telecalling Platform',
        pack: packId,
        organizationId: req.orgId,
      },
      status: 'created',
    });
  });

  router.post('/razorpay/verify', requireAuth, requireOrg, requirePermission('billing:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount = 5000 } = req.body || {};
      const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_secret_placeholder';

      let isValid = true;
      if (secret !== 'rzp_secret_placeholder' && razorpay_signature) {
        const generatedSignature = crypto
          .createHmac('sha256', secret)
          .update(`${razorpay_order_id}|${razorpay_payment_id}`)
          .digest('hex');
        isValid = generatedSignature === razorpay_signature;
      }

      if (!isValid) {
        return res.status(400).json({ error: 'Invalid payment signature verification failed' });
      }

      const numAmount = Number(amount);
      if (Number.isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: 'Valid positive amount is required' });
      }

      const result = creditOrgWallet(
        req.orgId!,
        numAmount,
        {
          type: 'Razorpay Instant Top-up',
          desc: `Prepaid Calling Credits • Order ${razorpay_order_id || 'Direct'}`,
        },
        targetDb
      );

      return res.json({
        status: 'verified',
        newBalanceInr: result.newBalanceInr,
        transaction: result.transaction,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/transactions', requireAuth, requireOrg, requirePermission('billing:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rows = getOrgTransactions(req.orgId!, 50, targetDb);
      return res.json({ count: rows.length, transactions: rows });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export const billingRouter: Router = createBillingRouter(db);
