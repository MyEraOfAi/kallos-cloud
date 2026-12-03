import crypto from 'crypto';
import { PaymentProvider, PaymentProviderError } from './paymentProvider.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export class RazorpayProvider implements PaymentProvider {
  readonly provider = 'razorpay' as const;
  private fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  private getCredentials() {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret || keyId.includes('xxxxx') || keySecret.includes('placeholder') || keySecret === 'your_razorpay_secret') {
      throw new PaymentProviderError('razorpay', 'MISSING_RAZORPAY_CONFIG', 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required', 503);
    }
    return { keyId, keySecret };
  }

  getPublicKeyId(): string {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    if (!keyId || keyId.includes('xxxxx')) {
      throw new PaymentProviderError('razorpay', 'MISSING_RAZORPAY_CONFIG', 'RAZORPAY_KEY_ID is not configured', 503);
    }
    return keyId;
  }

  private async request(path: string, method: 'GET' | 'POST', body?: Record<string, any>) {
    const { keyId, keySecret } = this.getCredentials();
    const auth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
    const res = await this.fetchImpl(`${RAZORPAY_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new PaymentProviderError(
        'razorpay',
        data?.error?.code || 'RAZORPAY_API_ERROR',
        data?.error?.description || `Razorpay API returned ${res.status}`,
        res.status,
        res.status >= 500
      );
    }
    return data;
  }

  async createCustomer(input: { name: string; email?: string; contact?: string; notes?: Record<string, string> }) {
    const data = await this.request('/customers', 'POST', {
      name: input.name,
      email: input.email,
      contact: input.contact,
      fail_existing: 0,
      notes: input.notes,
    });
    return { id: data.id };
  }

  async createOrder(input: { amountMinor: number; currency: string; receipt: string; notes?: Record<string, string> }) {
    const data = await this.request('/orders', 'POST', {
      amount: input.amountMinor,
      currency: input.currency,
      receipt: input.receipt,
      notes: input.notes,
    });
    return { id: data.id, amount: data.amount, currency: data.currency, status: data.status };
  }

  async createSubscription(input: { planId: string; customerId?: string; totalCount?: number; notes?: Record<string, string> }) {
    const data = await this.request('/subscriptions', 'POST', {
      plan_id: input.planId,
      customer_id: input.customerId,
      total_count: input.totalCount ?? 12,
      customer_notify: 1,
      notes: input.notes,
    });
    return { id: data.id, status: data.status, shortUrl: data.short_url };
  }

  async fetchPayment(paymentId: string) {
    const data = await this.request(`/payments/${encodeURIComponent(paymentId)}`, 'GET');
    return {
      id: data.id,
      status: data.status,
      amount: Number(data.amount),
      currency: data.currency,
      method: data.method,
      orderId: data.order_id,
    };
  }

  async fetchSubscription(subscriptionId: string) {
    const data = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}`, 'GET');
    return {
      id: data.id,
      status: data.status,
      currentStart: data.current_start,
      currentEnd: data.current_end,
    };
  }

  async cancelSubscription(subscriptionId: string, cancelAtCycleEnd = false) {
    const data = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, 'POST', {
      cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
    });
    return { id: data.id, status: data.status };
  }

  async pauseSubscription(subscriptionId: string) {
    const data = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}/pause`, 'POST', { pause_at: 'now' });
    return { id: data.id, status: data.status };
  }

  async resumeSubscription(subscriptionId: string) {
    const data = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}/resume`, 'POST', { resume_at: 'now' });
    return { id: data.id, status: data.status };
  }

  async refundPayment(paymentId: string, amountMinor?: number) {
    const data = await this.request(`/payments/${encodeURIComponent(paymentId)}/refund`, 'POST', amountMinor ? { amount: amountMinor } : {});
    return { id: data.id, status: data.status, amount: Number(data.amount) };
  }

  private constantTimeHmacMatch(payload: string, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;
    const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
    if (signature.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expected, 'utf8'));
  }

  verifyOrderCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
    const { keySecret } = this.getCredentials();
    return this.constantTimeHmacMatch(`${orderId}|${paymentId}`, signature, keySecret);
  }

  verifySubscriptionCheckoutSignature(subscriptionId: string, paymentId: string, signature: string): boolean {
    const { keySecret } = this.getCredentials();
    return this.constantTimeHmacMatch(`${paymentId}|${subscriptionId}`, signature, keySecret);
  }

  verifyWebhookSignature(rawBody: string, signature: string, secretOverride?: string): boolean {
    const secret = (secretOverride ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
    if (!secret || secret === 'your_razorpay_webhook_secret') return false;
    return this.constantTimeHmacMatch(rawBody, signature, secret);
  }
}
