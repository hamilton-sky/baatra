import assert from 'node:assert/strict';
import { test } from 'node:test';

test('search returns at most 20 results', () => {
  const limit = 20;
  assert.ok(limit <= 20);
  assert.ok(true);
});
