import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fromHash, toCurl, toHash } from '../src/playground/share.ts';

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

/** The words a POSIX shell gives curl for this command, with curl replaced by a function that prints them. */
function wordsOf(command) {
  const run = spawnSync('sh', ['-c', `curl() { for a in "$@"; do printf '%s\\0' "$a"; done; }\n${command}`], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.split('\0').slice(0, -1);
}
const hasShell = spawnSync('sh', ['-c', 'exit 0']).status === 0;

describe('toCurl', () => {
  it('builds the command for a POST with a key and a JSON body', () => {
    assert.equal(
      toCurl(request),
      [
        `curl -X POST 'http://localhost:8787/v1/payments'`,
        `  -H 'Authorization: Bearer sk_test_passerelle'`,
        `  -H 'Idempotency-Key: key-abc123'`,
        `  -d '{"amount":15000,"description":"Boutique Akwa, café à Douala ₦"}'`,
      ].join(' \\\n'),
    );
  });
  it('leaves out the key and the body when there are none, and the body of a GET', () => {
    assert.equal(toCurl({ ...request, key: '', body: '' }), `curl -X POST 'http://localhost:8787/v1/payments' \\\n  -H 'Authorization: Bearer sk_test_passerelle'`);
    assert.doesNotMatch(toCurl({ ...request, method: 'GET' }), / -d /);
  });
  it('sends a body that is not valid JSON as it was typed', () => {
    assert.match(toCurl({ ...request, body: '{ "amount": ' }), / -d '\{ "amount": '$/);
  });
  it('quotes a single quote inside a value', () => {
    assert.match(toCurl({ ...request, key: "it's" }), / -H 'Idempotency-Key: it'\\''s'/);
  });

  // What a shared link can put in the editor: once pasted in a terminal, it stays text.
  const hostile = { ...request, path: '/v1/payments;echo PATH-RAN', key: 'k$(echo KEY-RAN)', body: `{"note":"'$(echo BODY-RAN)' \`echo TICK-RAN\`"}` };
  it('gives the shell each hostile value as one plain word', { skip: !hasShell && 'no POSIX shell' }, () => {
    const words = wordsOf(toCurl(hostile));
    assert.deepEqual(words, [
      '-X',
      'POST',
      'http://localhost:8787/v1/payments;echo PATH-RAN',
      '-H',
      'Authorization: Bearer sk_test_passerelle',
      '-H',
      'Idempotency-Key: k$(echo KEY-RAN)',
      '-d',
      hostile.body,
    ]);
  });
});
