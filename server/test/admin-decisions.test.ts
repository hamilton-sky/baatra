import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const NOW = new Date('2026-06-10T09:00:00Z');
const TOKEN = 'admin-token-0123456789abcdef';
const OTHER_TOKEN = 'unlisted-token-fedcba9876543210';
const ADMINS = `reviewer-1:${createHash('sha256').update(TOKEN).digest('hex')}`;
const REASON = 'התמונה אינה ברורה';

type Fields = {
  name: string; category: string; city: string; neighborhood: string; phone: string;
  submitterPhone: string; opens: string; closes: string; fridayOffsetMinutes: number;
};
type Registry = { create(input: Fields, image: null, now: Date): string };
type Outbox = { listing_id: string; kind: string; status: string; payload: string };

const base: Fields = {
  name: 'מאפיית ההחלטה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '+972501234567',
  submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90,
};

async function start(t: TestContext, options: { notifyOutage?: () => boolean } = {}) {
  assert.ok(existsSync(src + 'moderation/admin.controller.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void>; get(token: unknown): unknown }>;
  };
  const registryLoader = src + 'moderation/registry.js';
  const { Registry: RegistryClass } = await import(registryLoader) as { Registry: unknown };
  const dir = mkdtempSync(join(tmpdir(), 'admin-decisions-'));
  const dbFile = join(dir, 'registry.sqlite');
  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile, dispatchIntervalMs: 0, now: () => NOW, admins: ADMINS, ...options,
  });
  const reader = new DatabaseSync(dbFile, { readOnly: true });
  t.after(() => {
    reader.close();
    return app.close().finally(() => rmSync(dir, { recursive: true, force: true }));
  });
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const registry = app.get(RegistryClass) as Registry;
  const add = () => registry.create(base, null, NOW);
  const post = (path: string, body?: string, token: string | null = TOKEN) =>
    fetch(origin + path, {
      method: 'POST',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body,
    });
  const approve = (id: string, token?: string | null) => post(`/api/admin/listings/${id}/approve`, undefined, token);
  const reject = (id: string, body?: string, token?: string | null) => post(`/api/admin/listings/${id}/reject`, body, token);
  const reason = (value: unknown) => JSON.stringify({ reason: value });
  const admin = (path: string) => fetch(origin + '/api/admin' + path, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const outbox = () => reader.prepare('SELECT * FROM notification_outbox ORDER BY id').all() as Outbox[];
  const searchIds = async () =>
    ((await (await fetch(origin + '/api/search?city=bnei-brak')).json()) as { results: { id: string }[] })
      .results.map((row) => row.id);
  return { add, approve, reject, reason, admin, outbox, searchIds, origin };
}

test('approve publishes immediately to search and detail and removes the listing from the queue', async (t) => {
  const { add, approve, admin, outbox, searchIds, origin } = await start(t);
  const id = add();
  assert.equal((await searchIds()).includes(id), false);

  const response = await approve(id);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { id, status: 'approved' });

  assert.ok((await searchIds()).includes(id));
  assert.equal((await fetch(`${origin}/api/listings/${id}`)).status, 200);
  const queue = await (await admin('/review')).json() as { items: { id: string }[] };
  assert.equal(queue.items.some((item) => item.id === id), false);
  assert.deepEqual(outbox().filter((row) => row.kind === 'approved').map((row) => row.listing_id), [id]);
});

test('approve and reject answer 409 for a listing that is not pending and queue no second intent', async (t) => {
  const { add, approve, reject, reason, outbox } = await start(t);
  const approved = add();
  const rejected = add();
  assert.equal((await approve(approved)).status, 200);
  assert.equal((await reject(rejected, reason(REASON))).status, 200);
  const before = outbox().length;

  for (const attempt of [approve(approved), reject(approved, reason(REASON)), approve(rejected), reject(rejected, reason('again'))]) {
    const response = await attempt;
    assert.equal(response.status, 409);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'not_pending' });
  }
  assert.equal(outbox().length, before);

  const missing = await approve('reg-0000000000000000');
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'not_found' });
  assert.equal(outbox().length, before);
});

test('reject without a reason or with whitespace answers 400 and leaves the listing pending', async (t) => {
  const { add, reject, reason, admin, outbox } = await start(t);
  const id = add();
  const before = outbox().length;
  const bodies: (string | undefined)[] = [
    undefined, '', '{}', reason(undefined), reason(''), reason('   \n\t '), reason(42), reason(null), reason(['x']),
    reason('x'.repeat(501)), reason(` ${'x'.repeat(501)} `),
  ];
  for (const body of bodies) {
    const response = await reject(id, body);
    assert.equal(response.status, 400, String(body));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'reason_required' }, String(body));
  }
  const detail = await (await admin(`/listings/${id}`)).json() as { status: string; rejectionReason: unknown };
  assert.equal(detail.status, 'pending');
  assert.equal(detail.rejectionReason, null);
  assert.equal(outbox().length, before);

  const longest = 'x'.repeat(500);
  assert.equal((await reject(id, reason(`  ${longest}  `))).status, 200);
});

test('reject saves the reason, keeps the listing private and queues one rejected intent with the reason', async (t) => {
  const { add, reject, reason, admin, outbox, searchIds, origin } = await start(t);
  const id = add();
  const response = await reject(id, reason(`  ${REASON}  `));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { id, status: 'rejected' });

  const detail = await (await admin(`/listings/${id}`)).json() as { status: string; rejectionReason: string };
  assert.equal(detail.status, 'rejected');
  assert.equal(detail.rejectionReason, REASON);

  assert.equal((await searchIds()).includes(id), false);
  const publicDetail = await fetch(`${origin}/api/listings/${id}`);
  assert.equal(publicDetail.status, 404);
  assert.ok(!(await publicDetail.text()).includes(REASON));
  assert.ok(!JSON.stringify(await (await fetch(origin + '/api/search?city=bnei-brak')).json()).includes(REASON));

  const rejected = outbox().filter((row) => row.kind === 'rejected');
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0]?.listing_id, id);
  assert.deepEqual(JSON.parse(rejected[0]?.payload ?? '{}'), { name: base.name, reason: REASON });
});

test('decisions require credentials before any lookup', async (t) => {
  const { add, approve, reject, reason, outbox } = await start(t);
  const id = add();
  const before = outbox().length;
  for (const target of [id, 'reg-0000000000000000']) {
    for (const token of [null, OTHER_TOKEN]) {
      for (const response of [await approve(target, token), await reject(target, reason(REASON), token)]) {
        assert.equal(response.status, token ? 403 : 401, target);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.deepEqual(await response.json(), { error: token ? 'forbidden' : 'unauthorized' });
      }
    }
  }
  assert.equal(outbox().length, before);
  assert.equal((await approve(id)).status, 200);
});

test('a notification outage does not block approval or rejection', async (t) => {
  const { add, approve, reject, reason, outbox } = await start(t, { notifyOutage: () => true });
  const approved = add();
  const rejected = add();
  assert.equal((await approve(approved)).status, 200);
  assert.equal((await reject(rejected, reason(REASON))).status, 200);

  const intents = outbox().filter((row) => row.kind !== 'submitted');
  assert.deepEqual(intents.map((row) => [row.listing_id, row.kind, row.status]),
    [[approved, 'approved', 'pending'], [rejected, 'rejected', 'pending']]);
});
