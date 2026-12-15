import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minorUnits, toMajorString, toWholeMajor } from './money.js';

test('minor units follow ISO 4217', () => {
  assert.equal(minorUnits('XAF'), 0);
  assert.equal(minorUnits('XOF'), 0);
  assert.equal(minorUnits('KES'), 2);
  assert.equal(minorUnits('TZS'), 2);
  assert.equal(minorUnits('CDF'), 2);
  assert.equal(minorUnits('UGX'), 0);
});

test('toMajorString is exact', () => {
  assert.equal(toMajorString(1500, 'XAF'), '1500');
  assert.equal(toMajorString(150000, 'KES'), '1500.00');
  assert.equal(toMajorString(5, 'EUR'), '0.05');
  assert.equal(toMajorString(-1234, 'EUR'), '-12.34');
});

test('toWholeMajor refuses cents', () => {
  assert.equal(toWholeMajor(150000, 'KES'), 1500);
  assert.equal(toWholeMajor(150050, 'KES'), null);
  assert.equal(toWholeMajor(1500, 'XAF'), 1500);
});
