import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const [tests, acceptance] = process.argv.slice(2).map(file => readFileSync(file, 'utf8'));
function count(field) {
  const matches = [...tests.matchAll(new RegExp('^(?:ℹ|#) ' + field + ' (\\d+)\\s*$', 'gm'))];
  assert.equal(matches.length, 1, 'expected one Node summary for ' + field);
  return Number(matches[0][1]);
}
const total = count('tests');
assert.ok(total >= 100, 'fewer tests than the existing baseline');
assert.equal(count('pass'), total);
for (const field of ['fail', 'cancelled', 'skipped', 'todo']) assert.equal(count(field), 0);

function report(name) {
  const lines = acceptance.split('\n').filter(line => line.startsWith(name + ' '));
  assert.equal(lines.length, 1, 'expected one ' + name);
  return JSON.parse(lines[0].slice(name.length + 1));
}
const result = report('FLOW-VERIFICATION');
const criteria = report('FLOW-ACCEPTANCE');
const plan = readFileSync('plans/listing-moderation/commands.md', 'utf8');
const expected = [...plan.matchAll(/^Acceptance (?:criteria|existing): (.+)$/gm)]
  .flatMap(match => match[1].split(', '));
assert.ok(expected.length >= 26);
assert.deepEqual(criteria.passed.sort(), expected.sort());
assert.deepEqual(criteria.failed, []);
assert.equal(result.status, 'passed');
assert.equal(result.failure_type, null);
for (const field of ['executed', 'passed']) assert.equal(result[field], expected.length);
for (const field of ['failed', 'skipped', 'errors']) assert.equal(result[field], 0);
console.log(`Passed ${total} tests and ${expected.length} discovery and moderation criteria`);
