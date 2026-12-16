import { PaymentError } from '../dist/payment.js';

export const checkout = { amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042' };

export const payment = (status, extra) => ({
  id: 'pay_01JF8Z3K',
  amount: 15000,
  currency: 'XAF',
  operator: 'mtn_momo',
  phone: '+237 6•• ••• •00',
  status,
  reference: 'CMD-1042',
  ...extra,
});

/** A backend that answers from a script: each status read takes the next payment, or throws the next error. */
export function fakeBackend({ created = payment('pending'), reads = [] } = {}) {
  const answer = (v) => {
    if (v instanceof Error) throw v;
    return v;
  };
  return {
    requests: [],
    async createPayment(request) {
      this.requests.push(request);
      return answer(created);
    },
    async getPayment() {
      return answer(reads.shift() ?? payment('pending'));
    },
  };
}

export const error = (message, options) => new PaymentError(message, options);
