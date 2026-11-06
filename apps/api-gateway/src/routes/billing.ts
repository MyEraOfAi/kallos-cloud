import { Router, Request, Response } from 'express';
import crypto from 'crypto';

export const billingRouter: Router = Router();

// In-memory ledger fallback for fast local demonstration
let currentWalletBalance = 12450.00;
const transactionLedger: any[] = [
  { id: 'TXN-9021', type: 'Outbound Call Usage', desc: '14 Calls · Real Estate Instant Lead Qualifier', amount: '- ₹ 84.50', time: '12 mins ago', status: 'Settled' },
  { id: 'TXN-9020', type: 'Inbound Reception', desc: '8 Calls · Dedicated Bangalore Virtual Line', amount: '- ₹ 54.40', time: '1 hr ago', status: 'Settled' },
  { id: 'TXN-9019', type: 'Razorpay Auto-Recharge', desc: 'UPI Auto-debit · Axis Bank · Ref 849102', amount: '+ ₹ 5,000.00', time: 'Yesterday, 4:30 PM', status: 'Completed' },
  { id: 'TXN-9018', type: 'Number Rental', desc: 'Dedicated +91 80 4567 8901 (Monthly recurring)', amount: '- ₹ 649.00', time: '01 Nov 2026', status: 'Settled' }
];

// GET /api/v1/billing/wallet - Current calling credits
billingRouter.get('/wallet', (_req: Request, res: Response) => {
  const standardMinsAvailable = Math.floor(currentWalletBalance / 5.00);
  const regionalMinsAvailable = Math.floor(currentWalletBalance / 6.80);

  return res.json({
    balanceInr: currentWalletBalance,
    currency: 'INR',
    minutesAvailable: {
      standardVoice: standardMinsAvailable,
      regionalVoice: regionalMinsAvailable
    },
    autoRecharge: {
      enabled: true,
      thresholdInr: 2000.00,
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

  // Credit user wallet balance
  currentWalletBalance += Number(amount);
  const newTx = {
    id: `TXN-${Date.now().toString().slice(-4)}`,
    type: 'Razorpay Instant Top-up',
    desc: `Prepaid Calling Credits · Order ${razorpay_order_id || 'Direct'}`,
    amount: `+ ₹ ${Number(amount).toLocaleString('en-IN')}.00`,
    time: 'Just now',
    status: 'Completed'
  };
  transactionLedger.unshift(newTx);

  console.log(`[Billing] Credited ₹${amount} to wallet. New Balance: ₹${currentWalletBalance}`);

  return res.json({
    status: 'verified',
    newBalanceInr: currentWalletBalance,
    transaction: newTx
  });
});

// GET /api/v1/billing/transactions - Ledger transactions
billingRouter.get('/transactions', (_req: Request, res: Response) => {
  return res.json({
    count: transactionLedger.length,
    transactions: transactionLedger
  });
});
