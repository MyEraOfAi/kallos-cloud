export type PaymentProviderName = 'razorpay';

export class PaymentProviderError extends Error {
  code: string;
  statusCode: number;
  retryable: boolean;
  provider: PaymentProviderName;

  constructor(provider: PaymentProviderName, code: string, message: string, statusCode = 502, retryable = false) {
    super(message);
    this.name = 'PaymentProviderError';
    this.provider = provider;
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export interface PaymentProvider {
  readonly provider: PaymentProviderName;
  getPublicKeyId(): string;
  createCustomer(input: { name: string; email?: string; contact?: string; notes?: Record<string, string> }): Promise<{ id: string }>;
  createOrder(input: { amountMinor: number; currency: string; receipt: string; notes?: Record<string, string> }): Promise<{ id: string; amount: number; currency: string; status: string }>;
  createSubscription(input: {
    planId: string;
    customerId?: string;
    totalCount?: number;
    notes?: Record<string, string>;
  }): Promise<{ id: string; status: string; shortUrl?: string }>;
  fetchPayment(paymentId: string): Promise<{ id: string; status: string; amount: number; currency: string; method?: string; orderId?: string }>;
  fetchSubscription(subscriptionId: string): Promise<{ id: string; status: string; currentStart?: number; currentEnd?: number }>;
  cancelSubscription(subscriptionId: string, cancelAtCycleEnd?: boolean): Promise<{ id: string; status: string }>;
  pauseSubscription(subscriptionId: string): Promise<{ id: string; status: string }>;
  resumeSubscription(subscriptionId: string): Promise<{ id: string; status: string }>;
  refundPayment(paymentId: string, amountMinor?: number): Promise<{ id: string; status: string; amount: number }>;
  verifyOrderCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean;
  verifySubscriptionCheckoutSignature(subscriptionId: string, paymentId: string, signature: string): boolean;
  verifyWebhookSignature(rawBody: string, signature: string, secretOverride?: string): boolean;
}
