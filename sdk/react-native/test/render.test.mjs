import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { payment } from './support.mjs';

// Draws the real components with React Native for the web: no phone needed to see that each step renders.
const { outputFiles } = await build({
  stdin: {
    contents: `export * from './dist/index.js';
      export { createElement } from 'react';
      export { renderToStaticMarkup } from 'react-dom/server';`,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  mainFields: ['module', 'main'],
  alias: { 'react-native': 'react-native-web' },
  resolveExtensions: ['.web.js', '.js'],
  loader: { '.png': 'dataurl' },
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
  logLevel: 'error',
});
const module = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, createRequire(import.meta.url));
const sdk = module.exports;

const akwa = { amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa' };
const draw = (state, { marks, checkout = akwa } = {}) =>
  sdk.renderToStaticMarkup(
    sdk.createElement(sdk.PaymentSheetScreen, { state: sdk.presentPaymentSheet(state, checkout, 'fr'), onEvent() {}, marks }),
  );
const count = (html, what) => html.split(what).length - 1;

describe('the sheet renders', () => {
  test('entry: operators as radio buttons, the number grouped, the error instead of the hint', () => {
    const html = draw({ step: 'entering', operator: 'mtn_momo', digits: '670000000', error: sdk.GENERIC_ERROR });
    assert.equal(count(html, 'role="radio"'), 2);
    assert.equal(count(html, 'aria-checked="true"'), 1);
    assert.match(html, /value="6 70 00 00 00"/);
    assert.match(html, /La demande n’a pas pu partir/);
    assert.doesNotMatch(html, /Le numéro qui recevra la demande/);
    assert.match(html, /aria-label="15 000 FCFA"/);
  });

  test('operator marks: the logos, or none of them', () => {
    const state = { step: 'entering', operator: null, digits: '', error: null };
    const checkout = { ...akwa, operators: Object.keys(sdk.OPERATOR_NAMES) };
    assert.equal(count(draw(state, { checkout }), '<img'), checkout.operators.length, 'every operator shows its own logo');
    assert.equal(count(draw(state, { checkout, marks: 'neutral' }), '<img'), 0);
  });

  test('waiting, unconfirmed and done', () => {
    const waiting = (status) => draw({ step: 'waiting', payment: payment(status), secondsLeft: 237, offline: false });
    assert.match(waiting('pending'), /Expire dans 3:57/);
    assert.doesNotMatch(waiting('unconfirmed'), /Expire dans/);
    const paid = draw({ step: 'done', payment: payment('succeeded') });
    assert.match(paid, /CMD-1042/);
    assert.equal(count(paid, 'role="button"'), 1);
    assert.equal(count(draw({ step: 'done', payment: payment('failed') }), 'role="button"'), 2);
  });
});
