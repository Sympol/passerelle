import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toCheckoutUiModel } from '../dist/components/checkout/checkoutMapper.js';
import { toTransactionListUiModel } from '../dist/components/transactionList/transactionListMapper.js';

const now = Date.parse('2026-12-16T12:00:00Z');
const tx = {
  id: 'pay_1', object: 'payment', operator: 'mtn_momo', amount: 15000, currency: 'XAF', phone: '+237670000000',
  reference: 'CMD-1042', status: 'pending', failure_code: null, created_at: '2026-12-16T11:59:00Z', expires_at: '2026-12-16T12:03:57Z',
};
const context = { merchant: 'Boutique Akwa', lang: 'fr', marks: 'logos', resendable: true, now };

describe('checkout mapper', () => {
  it('asks the customer to act while the payment is pending', () => {
    const m = toCheckoutUiModel(tx, context);
    assert.deepEqual(m.merchant, { caption: 'Paiement à', name: 'Boutique Akwa' });
    assert.equal(m.countdown, 'Expire dans 3:57');
    assert.ok(m.instructions && m.resendLabel && m.safety);
    assert.deepEqual(m.rows.map((r) => [r.value, r.number]), [['+237 6 70 00 00 00', true], ['CMD-1042', true], ['MTN MoMo', false]]);
  });
  // Paying again could charge twice: nothing may invite to it once the payment has left "pending".
  for (const status of ['unconfirmed', 'succeeded', 'failed', 'expired']) {
    it(`asks for nothing once ${status}`, () => {
      const m = toCheckoutUiModel({ ...tx, status }, context);
      assert.deepEqual([m.instructions, m.countdown, m.resendLabel, m.safety], [undefined, undefined, undefined, undefined]);
      assert.equal(m.crossing.state, status);
      assert.ok(m.title);
    });
  }
  it('stops the countdown at zero, and has none without an expiry', () => {
    assert.equal(toCheckoutUiModel(tx, { ...context, now: now + 3_600_000 }).countdown, 'Expire dans 0:00');
    assert.equal(toCheckoutUiModel({ ...tx, expires_at: undefined }, context).countdown, undefined);
  });
  it('falls back for an unknown operator, a missing reference and no merchant, in English', () => {
    const m = toCheckoutUiModel({ ...tx, operator: 'other', reference: null }, { ...context, lang: 'en-GB', merchant: '', resendable: false });
    assert.equal(m.lang, 'en');
    assert.equal(m.merchant, undefined);
    assert.equal(m.resendLabel, undefined);
    assert.ok(m.instructions);
    assert.deepEqual(m.rows.map((r) => r.value), ['+237 6 70 00 00 00', 'pay_1', 'other']);
  });
});

describe('transaction list mapper', () => {
  it('says so when there is nothing', () => {
    assert.deepEqual(toTransactionListUiModel([], { empty: 'Rien' }), { kind: 'empty', text: 'Rien' });
  });
  it('titles a row by its reference, or its id, and marks the selected one', () => {
    const { rows } = toTransactionListUiModel([tx, { ...tx, id: 'out_1', object: 'payout', reference: null }], { empty: '', selected: 'out_1' });
    assert.deepEqual(rows.map((r) => [r.title, r.kindLabel, r.selected]), [['CMD-1042', 'Payment', false], ['out_1', 'Payout', true]]);
  });
});
