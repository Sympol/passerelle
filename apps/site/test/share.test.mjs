import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fromHash, toHash } from '../src/playground/share.ts';

const ENDPOINTS = ['create', 'get', 'refresh', 'checkout', 'refund', 'list', 'operators'];
const SCENARIOS = ['0000', '0001', '0012'];
const request = {
  endpoint: 'create',
  scenario: '0012',
  method: 'POST',
  path: '/v1/payments',
  key: 'key-abc123',
  body: '{\n  "amount": 15000,\n  "description": "Boutique Akwa, café à Douala ₦"\n}',
};
const hashOf = (data) => `#req=${Buffer.from(JSON.stringify(data)).toString('base64url')}`;

describe('playground link', () => {
  it('gives back the same request', () => {
    assert.deepEqual(fromHash(toHash(request), ENDPOINTS, SCENARIOS), request);
  });
  it('writes only address-safe characters', () => {
    assert.match(toHash(request), /^#req=[A-Za-z0-9_-]+$/);
  });
  it('keeps a body that is not valid JSON as it was typed', () => {
    const r = { ...request, body: '{ "amount": ' };
    assert.deepEqual(fromHash(toHash(r), ENDPOINTS, SCENARIOS), r);
  });
  it('keeps an empty key and an empty body', () => {
    const r = { ...request, endpoint: 'list', method: 'GET', path: '/v1/payments?limit=5', key: '', body: '' };
    assert.deepEqual(fromHash(toHash(r), ENDPOINTS, SCENARIOS), r);
  });
  for (const [name, hash] of [
    ['no hash', ''],
    ['another hash', '#webhooks'],
    ['an empty link', '#req='],
    ['characters outside base64url', '#req=%%%'],
    ['text that is not JSON', `#req=${Buffer.from('not json').toString('base64url')}`],
    ['JSON that is not an object', hashOf(42)],
    ['bytes that are not UTF-8', `#req=${Buffer.from([0xff, 0xfe]).toString('base64url')}`],
    ['an old version', hashOf({ v: 0, e: 'create', s: '0000', m: 'GET', p: '/v1/operators', k: '', b: '' })],
    ['an unknown endpoint', hashOf({ v: 1, e: 'delete', s: '0000', m: 'GET', p: '/v1/operators', k: '', b: '' })],
    ['an unknown ending', hashOf({ v: 1, e: 'create', s: '9999', m: 'GET', p: '/v1/operators', k: '', b: '' })],
    ['another method', hashOf({ v: 1, e: 'create', s: '0000', m: 'DELETE', p: '/v1/operators', k: '', b: '' })],
    ['a path that is not a path', hashOf({ v: 1, e: 'create', s: '0000', m: 'GET', p: 'https://example.com', k: '', b: '' })],
    ['a missing field', hashOf({ v: 1, e: 'create', s: '0000', m: 'GET', p: '/v1/operators', k: '' })],
    ['a link too long for an address', `#req=${'A'.repeat(9_000)}`],
  ]) {
    it(`ignores ${name}`, () => {
      assert.equal(fromHash(hash, ENDPOINTS, SCENARIOS), null);
    });
  }
});
