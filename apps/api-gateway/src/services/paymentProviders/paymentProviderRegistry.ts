import { PaymentProvider, PaymentProviderName } from './paymentProvider.js';
import { RazorpayProvider } from './razorpayProvider.js';

export class PaymentProviderRegistry {
  private providers = new Map<PaymentProviderName, PaymentProvider>();

  constructor(custom?: Partial<Record<PaymentProviderName, PaymentProvider>>) {
    this.providers.set('razorpay', custom?.razorpay || new RazorpayProvider());
  }

  get(name: PaymentProviderName = 'razorpay'): PaymentProvider {
    const p = this.providers.get(name);
    if (!p) throw new Error(`Unsupported payment provider: ${name}`);
    return p;
  }
}

export const defaultPaymentRegistry = new PaymentProviderRegistry();
