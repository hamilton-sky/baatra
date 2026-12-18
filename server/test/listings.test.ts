import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
// A Wednesday at noon in Israel.
const WEDNESDAY = new Date('2026-06-10T09:00:00Z');
// A Friday at noon in Israel, with sunset at 19:30 local.
const FRIDAY = new Date('2026-06-12T09:00:00Z');
const SUNSET = new Date('2026-06-12T16:30:00Z');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

type Fields = {
  name: string; category: string; city: string; neighborhood: string; phone: string;
  submitterPhone: string; opens: string; closes: string; fridayOffsetMinutes: number;
};
type Registry = {
  create(input: Fields, image: { type: 'image/png'; bytes: Buffer } | null, now: Date): string;
  approve(id: string, adminId: string, now: Date): string;
  reject(id: string, reason: string, adminId: string, now: Date): string;
};

const base: Fields = {
  name: 'מאפיית הבדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '+972501234567',
  submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90,
};

async function start(t: TestContext, options: { now?: () => Date; sunset?: () => Date } = {}) {
  assert.ok(existsSync(src + 'listings/listings.controller.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void>; get(token: unknown): unknown }>;
  };
  const registryLoader = src + 'moderation/registry.js';
  const { Registry: RegistryClass } = await import(registryLoader) as { Registry: unknown };
  const dir = mkdtempSync(join(tmpdir(), 'listings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile: join(dir, 'registry.sqlite'), dispatchIntervalMs: 0,
    now: () => WEDNESDAY, ...options,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const registry = app.get(RegistryClass) as Registry;
  const add = (state: 'pending' | 'approved' | 'rejected', fields: Partial<Fields> = {}, image = false) => {
    const id = registry.create({ ...base, ...fields }, image ? { type: 'image/png', bytes: PNG } : null, WEDNESDAY);
    if (state === 'approved') registry.approve(id, 'admin', WEDNESDAY);
    if (state === 'rejected') registry.reject(id, 'לא מתאים', 'admin', WEDNESDAY);
    return id;
  };
  const get = (path: string) => fetch(origin + path);
  const search = async (query: string) =>
    (await (await get('/api/search?' + query)).json() as { results: Record<string, unknown>[] }).results;
  return { add, get, search };
}

test('search returns approved registered listings with exactly the existing result keys', async (t) => {
  let clockReads = 0;
  const { add, search } = await start(t, { now: () => { clockReads++; return WEDNESDAY; } });
  const id = add('approved');

  clockReads = 0;
  const results = await search('city=bnei-brak');
  assert.equal(clockReads, 1);
  const found = results.find((row) => row.id === id);
  assert.ok(found, 'registered listing found');
  assert.deepEqual(Object.keys(found).sort(),
    ['category', 'cityName', 'hours', 'id', 'illustration', 'name', 'neighborhood', 'phone', 'status']);
  assert.equal(found.illustration, 'food');
  assert.equal(found.status, 'open');
  assert.deepEqual(found.hours, { opens: '08:00', closes: '20:00', fridayClosingAvailable: null });
  assert.equal(results.at(-1)?.id, id, 'fixture rows come first');
  assert.ok(results.length > 1);

  assert.equal((await search('city=jerusalem')).some((row) => row.id === id), false);
  assert.equal((await search('city=bnei-brak&category=fashion')).some((row) => row.id === id), false);
  assert.equal((await search('city=bnei-brak&q=' + encodeURIComponent('הבדיקה'))).some((row) => row.id === id), true);
});

test('search never returns pending or rejected registered listings', async (t) => {
  const { add, search } = await start(t);
  const pending = add('pending');
  const rejected = add('rejected');
  const ids = (await search('city=bnei-brak')).map((row) => row.id);
  assert.ok(!ids.includes(pending) && !ids.includes(rejected));
});

test('detail returns the full approved listing for registered and fixture ids', async (t) => {
  const { add, get } = await start(t);
  const withImage = add('approved', {}, true);
  const withoutImage = add('approved');

  const registered = await (await get('/api/listings/' + withImage)).json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(registered).sort(), ['category', 'cityName', 'fridayOffsetMinutes', 'hours', 'id', 'imageUrl',
    'name', 'neighborhood', 'phone', 'schedule', 'status']);
  assert.equal(typeof registered.cityName, 'string');
  assert.equal(registered.phone, '+972501234567');
  assert.equal(registered.status, 'open');
  assert.equal(registered.fridayOffsetMinutes, 90);
  assert.equal(registered.imageUrl, `/api/listings/${withImage}/image`);
  assert.deepEqual((registered.schedule as { day: number }[]).map(({ day }) => day), [7, 1, 2, 3, 4, 5]);
  assert.deepEqual((registered.schedule as object[])[0], { day: 7, opens: '08:00', closes: '20:00' });
  assert.equal(((await (await get('/api/listings/' + withoutImage)).json()) as { imageUrl: unknown }).imageUrl, null);

  const response = await get('/api/listings/atlas-bakery');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const fixtureDetail = await response.json() as { schedule: { day: number }[]; fridayOffsetMinutes: number; imageUrl: unknown };
  assert.deepEqual(fixtureDetail.schedule.map(({ day }) => day), [1, 2, 3, 4, 5]);
  assert.equal(fixtureDetail.fridayOffsetMinutes, 60);
  assert.equal(fixtureDetail.imageUrl, null);

  const image = await get(`/api/listings/${withImage}/image`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(image.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
  assert.equal((await get(`/api/listings/${withoutImage}/image`)).status, 404);
});

test('detail and image answer an identical 404 for pending, rejected and unknown ids', async (t) => {
  const { add, get } = await start(t);
  const ids = [
    add('pending', {}, true), add('rejected', {}, true), add('approved', { city: 'gone-city' }, true),
    'reg-0000000000000000', 'atlas-pending', 'atlas-rejected', '..%2Fetc', 'a%20b', '%00', 'x'.repeat(300),
  ];
  for (const id of ids) {
    for (const path of [`/api/listings/${id}`, `/api/listings/${id}/image`]) {
      const response = await get(path);
      assert.equal(response.status, 404, path);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(await response.text(), '{"error":"not_found"}', path);
    }
  }
});

test('detail shows closing time as sunset minus the per-business offset on a fixed Friday and static hours when sunset fails', async (t) => {
  const sunset = await start(t, { now: () => FRIDAY, sunset: () => SUNSET });
  const id = sunset.add('approved');
  const detail = await (await sunset.get('/api/listings/' + id)).json() as
    { status: string; hours: object; schedule: { day: number; closes: string }[] };
  assert.equal(detail.status, 'open');
  assert.deepEqual(detail.hours, { opens: '08:00', closes: '18:00', fridayClosingAvailable: true });
  assert.equal(detail.schedule.find(({ day }) => day === 5)?.closes, '20:00');

  const failing = await start(t, { now: () => FRIDAY, sunset: () => { throw new Error('no sunset'); } });
  const failingId = failing.add('approved');
  const unavailable = await (await failing.get('/api/listings/' + failingId)).json() as { status: string; hours: object };
  assert.equal(unavailable.status, 'unavailable');
  assert.deepEqual(unavailable.hours, { opens: '08:00', closes: '20:00', fridayClosingAvailable: false });
});

test('public responses never contain the submitter phone', async (t) => {
  const { add, get, search } = await start(t);
  const id = add('approved', {}, true);
  const bodies = [
    await (await get('/api/listings/' + id)).text(),
    JSON.stringify(await search('city=bnei-brak')),
  ];
  for (const body of bodies) {
    assert.ok(!body.includes('501234568') && !body.includes('submitterPhone') && !body.includes('rejectionReason') &&
      !body.includes('reviewedBy') && !body.includes('admin'));
  }
});
