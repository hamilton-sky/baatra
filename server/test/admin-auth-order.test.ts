import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const NOW = new Date('2026-06-10T09:00:00Z');
const TOKEN = 'admin-token-0123456789abcdef';
const OTHER_TOKEN = 'unlisted-token-fedcba9876543210';
const ADMINS = `reviewer-1:${createHash('sha256').update(TOKEN).digest('hex')}`;
const BAD_JSON = '{"reason": ';

async function start(t: TestContext) {
  assert.ok(existsSync(src + 'directory-app.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void> }>;
  };
  const dir = mkdtempSync(join(tmpdir(), 'admin-auth-order-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile: join(dir, 'registry.sqlite'), dispatchIntervalMs: 0,
    now: () => NOW, admins: ADMINS,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  return (path: string, token?: string) =>
    fetch(origin + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: BAD_JSON,
    });
}

test('a malformed json body without a token answers 401 with no-store', async (t) => {
  const post = await start(t);
  const response = await post('/api/admin/listings/reg-0000000000000000/reject');
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  assert.deepEqual(await response.json(), { error: 'unauthorized' });
});

test('a malformed json body with a non-admin token answers 403 with no-store', async (t) => {
  const post = await start(t);
  const response = await post('/api/admin/listings/reg-0000000000000000/reject', OTHER_TOKEN);
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { error: 'forbidden' });
});

test('a malformed json body with an admin token answers 400 with no-store', async (t) => {
  const post = await start(t);
  const response = await post('/api/admin/listings/reg-0000000000000000/reject', TOKEN);
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
