import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { createDirectoryApp } from '../src/directory-app.js';
import { Registry, type NewListing } from '../src/moderation/registry.js';

const fixture = resolve('server/data/directory.json');
const NOW = new Date('2026-06-10T09:00:00.000Z');
const TOKEN = 'admin-token-0123456789abcdef';
const ADMINS = `reviewer-1:${createHash('sha256').update(TOKEN).digest('hex')}`;
const NOTHING_FOUND = '/api/search?city=jerusalem&category=fashion';
const LISTING: NewListing = {
  name: 'מאפיית הבדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '+972501234567',
  submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90,
};

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'zero-results-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function query(file: string, sql: string): Record<string, unknown>[] {
  const db = new DatabaseSync(file);
  try {
    return db.prepare(sql).all().map((row) => ({ ...row }));
  } finally {
    db.close();
  }
}

async function start(t: TestContext) {
  const dir = tempDir(t);
  const dbFile = join(dir, 'registry.sqlite');
  const directoryFile = join(dir, 'directory.json');
  writeFileSync(directoryFile, readFileSync(fixture));
  const clock = { now: NOW };
  const app = await createDirectoryApp({
    directoryFile, dbFile, dispatchIntervalMs: 0, now: () => clock.now, admins: ADMINS,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const get = async (path: string, token?: string) => {
    const response = await fetch(origin + path, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  };
  const events = () => query(dbFile, 'SELECT category, city, created_at FROM zero_result_events ORDER BY id');
  return { app, clock, dbFile, directoryFile, get, events };
}

test('every search that finds nothing adds one event with its category, city and time', async (t) => {
  const { clock, get, events } = await start(t);
  assert.deepEqual(await get(NOTHING_FOUND), { status: 200, body: { results: [] } });
  assert.deepEqual(events(), [{ category: 'fashion', city: 'jerusalem', created_at: NOW.toISOString() }]);

  clock.now = new Date('2026-06-10T09:00:05.000Z');
  await get(NOTHING_FOUND);
  await get('/api/search?city=bnei-brak&q=zzzz');
  assert.deepEqual(events().slice(1), [
    { category: 'fashion', city: 'jerusalem', created_at: clock.now.toISOString() },
    { category: null, city: 'bnei-brak', created_at: clock.now.toISOString() },
  ]);
});

test('searches with results and refused or failed searches add no event', async (t) => {
  const { directoryFile, get, events } = await start(t);
  const found = await get('/api/search?city=jerusalem&category=food');
  assert.equal(found.status, 200);
  assert.equal((found.body.results as unknown[]).length, 1);
  for (const path of ['/api/search?city=atlantis', '/api/search?city=jerusalem&category=unknown', '/api/search?category=fashion']) {
    assert.equal((await get(path)).status, 400, path);
  }
  writeFileSync(directoryFile, '{');
  assert.equal((await get(NOTHING_FOUND)).status, 503);
  assert.deepEqual(events(), []);
});

test('a search still answers when its event cannot be stored and logs one line without the search word', async (t) => {
  const { dbFile, get } = await start(t);
  const db = new DatabaseSync(dbFile);
  db.exec('DROP TABLE zero_result_events');
  db.close();
  const log = t.mock.method(console, 'error', () => undefined);
  assert.deepEqual(await get('/api/search?city=jerusalem&q=secretword'), { status: 200, body: { results: [] } });
  assert.equal(log.mock.callCount(), 1);
  const line = log.mock.calls[0]!.arguments.join(' ');
  assert.match(line, /^zero-result event not stored: .+$/);
  assert.doesNotMatch(line, /secretword/);
});

test('the admin list groups events by category and city, most frequent first with a fixed order for ties', async (t) => {
  const { app, get } = await start(t);
  assert.deepEqual(await get('/api/admin/zero-results', TOKEN), { status: 200, body: { items: [] } });

  const registry = app.get(Registry);
  // Stored in an order that differs from the expected one.
  for (const [category, city, times] of [
    ['fashion', 'jerusalem', 1], ['education', 'jerusalem', 1], [null, 'jerusalem', 1],
    ['food', 'gone-city', 2], ['professionals', 'bnei-brak', 1], ['home-services', 'jerusalem', 3],
  ] as const) {
    for (let index = 0; index < times; index++) registry.recordZeroResult(category, city, NOW);
  }
  assert.deepEqual(await get('/api/admin/zero-results', TOKEN), { status: 200, body: { items: [
    { category: 'home-services', city: 'jerusalem', cityName: 'ירושלים', count: 3 },
    { category: 'food', city: 'gone-city', cityName: 'gone-city', count: 2 },
    { category: 'professionals', city: 'bnei-brak', cityName: 'בני ברק', count: 1 },
    { category: null, city: 'jerusalem', cityName: 'ירושלים', count: 1 },
    { category: 'education', city: 'jerusalem', cityName: 'ירושלים', count: 1 },
    { category: 'fashion', city: 'jerusalem', cityName: 'ירושלים', count: 1 },
  ] } });
});

test('the admin list answers 401 without a token and 403 with a wrong one, without items', async (t) => {
  const { get } = await start(t);
  await get(NOTHING_FOUND);
  assert.deepEqual(await get('/api/admin/zero-results'), { status: 401, body: { error: 'unauthorized' } });
  assert.deepEqual(await get('/api/admin/zero-results', 'wrong-token'), { status: 403, body: { error: 'forbidden' } });
});

test('opening a database with only migration 1 adds the empty table and keeps the listing', (t) => {
  const file = join(tempDir(t), 'registry.sqlite');
  const old = Registry.open(file);
  const id = old.create(LISTING, null, NOW);
  old.close();
  // Undo migration 2, which leaves the file as the previous version wrote it.
  const db = new DatabaseSync(file);
  db.exec('DROP TABLE zero_result_events; DELETE FROM schema_migrations WHERE version = 2');
  db.close();
  const listings = query(file, 'SELECT * FROM listings');
  const [first] = query(file, 'SELECT * FROM schema_migrations');
  assert.equal(listings[0]?.id, id);

  Registry.open(file).close();
  const migrations = query(file, 'SELECT * FROM schema_migrations ORDER BY version');
  assert.deepEqual(migrations.map(({ version }) => version), [1, 2]);
  assert.deepEqual(migrations[0], first);
  assert.deepEqual(query(file, 'SELECT * FROM listings'), listings);
  assert.deepEqual(query(file, 'SELECT * FROM zero_result_events'), []);

  Registry.open(file).close();
  assert.deepEqual(query(file, 'SELECT * FROM schema_migrations ORDER BY version'), migrations);
  assert.deepEqual(query(file, 'SELECT * FROM listings'), listings);
  assert.deepEqual(query(file, 'SELECT * FROM zero_result_events'), []);
});
