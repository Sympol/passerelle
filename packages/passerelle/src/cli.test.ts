import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cliPath = fileURLToPath(new URL('./cli.js', import.meta.url));

test('scenarios --json prints only a JSON array', () => {
  const stdout = execFileSync(process.execPath, [cliPath, 'scenarios', '--json'], { encoding: 'utf8' });
  const scenarios = JSON.parse(stdout) as Array<Record<string, unknown>>;
  assert.ok(Array.isArray(scenarios));
  assert.ok(scenarios.length > 0);
  for (const scenario of scenarios) {
    assert.equal(typeof scenario.suffix, 'string');
    assert.equal(typeof scenario.name, 'string');
    assert.equal(typeof scenario.description, 'string');
  }
});
