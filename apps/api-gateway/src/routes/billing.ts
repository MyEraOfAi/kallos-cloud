import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../services/db.js';

export const billingRouter: Router = Router();

// Ensure billing table exists in SQLite
db.exec(`
  CREATE TABLE IF NOT EXISTS wallet (
    id TEXT PRIMARY KEY,
    balance_inr REAL DEFAULT 500.0,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    desc TEXT NOT NULL,
    amount TEXT NOT NULL,
    status TEXT DEFAULT 'Completed',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Initialize welcome trial credits if wallet is empty
const walletRow = db.prepare('SELECT balance_inr FROM wallet WHERE id = ?').get('primary') as { balance_inr: number } | undefined;
if (!walletRow) {
  db.prepare('INSERT INTO wallet (id, balance_inr) VALUES (?, ?)').run('primary', 500.0);
  db.prepare(`
    INSERT INTO transactions (id, type, desc, amount, status)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    'TXN-INIT-01',
    'Platform Onboarding Credit',
    'Free Trial Calling Credits for Real Estate Pilot',
    '+ ₹ 500.00',
    'Completed'
  );
}

function getWalletBalance(): number {
  const row = db.prepare('SELECT balance_inr FROM wallet WHERE id = ?').get('primary') as { balance_inr: number } | undefined;
  return row ? row.balance_inr : 0;
}

function updateWalletBalance(newBal: number) {
  db.prepare('UPDATE wallet SET balance_inr = ?, updated_at = datetime("now") WHERE id = ?').run(newBal, 'primary');
}

// GET /api/v1/billing/wallet - Current calling credits
billingRouter.get('/wallet', (_req: Request, res: Response) => {
  const balance = getWalletBalance();
  const standardMinsAvailable = Math.floor(balance / 5.00);
  const regionalMinsAvailable = Math.floor(balance / 6.80);

  return res.json({
    balanceInr: balance,
    currency: 'INR',
    minutesAvailable: {
      standardVoice: standardMinsAvailable,
      regionalVoice: regionalMinsAvailable
    },
    autoRecharge: {
      enabled: false,
      thresholdInr: 1000.00,
      rechargeAmountInr: 5000.00
    }
  });
});

// POST /api/v1/billing/razorpay/order - Create Razorpay payment order
billingRouter.post('/razorpay/order', (req: Request, res: Response) => {
  const { amount = 5000, packId = 'growth_scale' } = req.body;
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
      pack: packId
    },
    status: 'created'
  });
});

// POST /api/v1/billing/razorpay/verify - HMAC-SHA256 Payment Verification & Credit
billingRouter.post('/razorpay/verify', (req: Request, res: Response) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount = 5000 } = req.body;
  const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_secret_placeholder';

  let isValid = true;
  // If real key secret is provided, verify cryptographic signature
  if (secret !== 'rzp_secret_placeholder' && razorpay_signature) {
    const generatedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    isValid = (generatedSignature === razorpay_signature);
  }

  if (!isValid) {
    return res.status(400).json({ error: 'Invalid payment signature verification failed' });
  }

  // Credit user wallet balance in SQLite
  const current = getWalletBalance();
  const updatedBalance = current + Number(amount);
  updateWalletBalance(updatedBalance);

  const txId = `TXN-${Date.now().toString().slice(-4)}`;
  db.prepare(`
    INSERT INTO transactions (id, type, desc, amount, status)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    txId,
    'Razorpay Instant Top-up',
    `Prepaid Calling Credits • Order ${razorpay_order_id || 'Direct'}`,
    `+ ₹ ${Number(amount).toLocaleString('en-IN')}.00`,
    'Completed'
  );

  console.log(`[Billing] Credited ₹${amount} to wallet. New Balance: ₹${updatedBalance}`);

  return res.json({
    status: 'verified',
    newBalanceInr: updatedBalance,
    transaction: {
      id: txId,
      type: 'Razorpay Instant Top-up',
      amount: `+ ₹ ${Number(amount).toLocaleString('en-IN')}.00`,
      time: 'Just now',
      status: 'Completed'
    }
  });
});

// GET /api/v1/billing/transactions - Ledger transactions
billingRouter.get('/transactions', (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT id, type, desc, amount, status, created_at as time FROM transactions ORDER BY created_at DESC LIMIT 50').all();
  return res.json({
    count: rows.length,
    transactions: rows
  });
});
