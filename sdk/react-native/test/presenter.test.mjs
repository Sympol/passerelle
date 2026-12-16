import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { presentPaymentSheet } from '../dist/feature/paymentSheet/presentation/paymentSheetPresenter.js';
import { mapDone, mapEntry, mapWaiting } from '../dist/feature/paymentSheet/ui/paymentSheetComponentMapper.js';
import { STRINGS } from '../dist/strings.generated.js';
import { checkout, payment } from './support.mjs';

const entering = (extra) => ({ step: 'entering', operator: null, digits: '', error: null, ...extra });
const waiting = (p, extra) => ({ step: 'waiting', payment: p, secondsLeft: null, offline: false, ...extra });
const done = (p) => ({ step: 'done', payment: p });
const present = (state, locale = 'fr', c = checkout) => presentPaymentSheet(state, c, locale);

describe('presenter', () => {
  test('header: merchant and amount, worded for the locale', () => {
    const { header } = present(entering());
    assert.deepEqual([header.caption, header.amountFigures, header.amountUnit], ['Paiement à', '15 000', 'FCFA']);
    assert.equal(present(entering(), 'en').header.caption, 'Paying');
  });

  test('entry: operators to choose, pay disabled until the number is complete', () => {
    const s = present(entering({ digits: '67000' }));
    assert.equal(s.operatorsLabel, 'Payer avec');
    assert.deepEqual(s.operators.map((o) => o.brand), ['mtn_momo', 'orange_money']);
    assert.equal(s.selectedOperator, null);
    assert.equal(s.canPay, false);
    assert.equal(s.payLabel, 'Payer 15 000 FCFA');
    assert.equal(s.phone.prefix, '+237');
    const ready = present(entering({ operator: 'mtn_momo', digits: '670000000' }));
    assert.equal(ready.selectedOperator, 0);
    assert.equal(ready.canPay, true);
    assert.equal(present(entering(), 'fr', { ...checkout, operators: ['mtn_momo'] }).operatorsLabel, null);
  });

  test('entry: the generic error, a message from the backend, and busy while sending', () => {
    assert.match(present(entering({ error: 'generic' })).phone.error, /^La demande n’a pas pu partir/);
    assert.equal(present(entering({ error: 'Numéro bloqué' })).phone.error, 'Numéro bloqué');
    const s = present({ step: 'sending', operator: 'mtn_momo', digits: '670000000' }, 'en');
    assert.deepEqual([s.busy, s.canPay, s.payLabel], [true, false, 'Sending the request…']);
  });

  test('waiting: instructions per operator, countdown, offline note, operator page', () => {
    const s = present(waiting(payment('pending'), { secondsLeft: 237, offline: true }));
    assert.match(s.instructions, /MoMo/);
    assert.match(s.instructions, /\+237 6••/);
    assert.equal(s.expiry, 'Expire dans 3:57');
    assert.ok(s.offline);
    assert.equal(s.openOperatorLabel, null);
    const wave = payment('pending', { operator: 'wave', redirectUrl: 'https://pay.wave.com/x' });
    assert.equal(present(waiting(wave), 'en').openOperatorLabel, 'Open Wave');
  });

  test('unconfirmed: no countdown, no way to pay again, a close button', () => {
    const s = present(waiting(payment('unconfirmed', { redirectUrl: 'https://x' }), { secondsLeft: 0 }));
    assert.equal(s.title, STRINGS.fr.statusUnconfirmed);
    assert.match(s.instructions, /Ne payez pas une seconde fois/);
    assert.deepEqual([s.expiry, s.openOperatorLabel, s.cancelLabel], [null, null, 'Fermer']);
  });

  test('done: paid, failed with its reason, expired', () => {
    const paid = present(done(payment('succeeded')));
    assert.deepEqual([paid.outcome, paid.primaryLabel, paid.closeLabel], ['paid', 'Fermer', null]);
    assert.deepEqual(paid.summary.map((l) => [l.label, l.isNumber]), [['Référence', true], ['Opérateur', false], ['Numéro', true]]);
    const failed = present(done(payment('failed', { failureCode: 'insufficient_funds' })));
    assert.equal(failed.detail, 'Le solde est insuffisant. Aucun argent n’a été débité. Vous pouvez réessayer.');
    assert.deepEqual([failed.primaryLabel, failed.closeLabel], ['Réessayer', 'Fermer']);
    assert.equal(present(done(payment('expired')), 'en').title, 'The request expired');
  });
});

describe('component mapper', () => {
  test('entry: marks, buttons and field follow the state', () => {
    const s = present(entering({ operator: 'orange_money', digits: '690000000' }));
    const m = mapEntry(s, 'logos');
    assert.equal(m.operatorChoice.selectedIndex, 1);
    assert.deepEqual(m.operatorChoice.options[1].mark, { kind: 'logo', brand: 'orange_money' });
    assert.deepEqual(mapEntry(s, 'neutral').operatorChoice.options.map((o) => o.mark.raised), [true, false]);
    assert.deepEqual(m.payButton, { kind: 'primary', label: 'Payer 15 000 FCFA', enabled: true });
    const busy = mapEntry(present({ step: 'sending', operator: 'mtn_momo', digits: '670000000' }), 'logos');
    assert.deepEqual([busy.operatorChoice, busy.phoneField, busy.payButton, busy.cancelButton].map((x) => x.enabled), [false, false, false, false]);
  });

  test('outcomes map to the crossing states', () => {
    const of = (status) => mapDone(present(done(payment(status)))).crossing.state;
    assert.deepEqual([of('succeeded'), of('failed'), of('expired')], ['joined', 'parted', 'faded']);
  });

  test('waiting maps the optional parts only when present', () => {
    const bare = mapWaiting(present(waiting(payment('pending'))));
    assert.deepEqual([bare.expiry, bare.offline, bare.openOperatorButton, bare.cancelButton.kind], [null, null, null, 'quiet']);
    const full = mapWaiting(present(waiting(payment('pending'), { secondsLeft: 60, offline: true })));
    assert.equal(full.expiry.text, 'Expire dans 1:00');
    assert.ok(full.offline);
  });
});
