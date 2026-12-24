import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

type Dispatcher = { runDue(): Promise<void> };
type App = {
  listen(port: number, host: string): Promise<unknown>;
  getUrl(): Promise<string>;
  close(): Promise<void>;
  get(token: unknown): unknown;
};
type Row = Record<string, unknown>;

const src = fileURLToPath(new URL('../src/', import.meta.url));
const directoryFile = resolve('server/data/directory.json');
const ADMIN = 'resubmit-test-admin-token-0123456789abcdef';
const admins = 'reviewer:' + createHash('sha256').update(ADMIN).digest('hex');
const T0 = new Date('2026-06-10T09:00:00.000Z');
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
const REASON = 'חסרה כתובת <b>מלאה</b> & תמונה ברורה';
const LINK = /\nלתיקון ולשליחה מחדש: http:\/\/127\.0\.0\.1:3000\/resubmit#([A-Za-z0-9_-]{43})$/;

const form = {
  name: 'מאפיית הבדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז',
  phone: '+972501234567', submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: '90',
};
const corrected = {
  name: 'מאפיית התיקון', category: 'fashion', city: 'jerusalem', neighborhood: 'גאולה',
  phone: '+972501234577', submitterPhone: '+972501234578', opens: '09:00', closes: '21:00', fridayOffsetMinutes: '40',
};
const typed = (fields: typeof form) => ({ ...fields, fridayOffsetMinutes: Number(fields.fridayOffsetMinutes) });

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAOklEQVR4AayNwQkAMAgDgyu5U53JztSd2ldE+tCPwiGEC5GjeisEzYVgy5FhLwQG/x8UfBsynGonHgAAAP//5AwARQAAAAZJREFUAwA2kh2Z6wrncQAAAABJRU5ErkJggg==',
  'base64',
);

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** Has no metadata, so it is stored byte for byte. */
const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  Buffer.from([0x12, 0x34, 0x56, 0xff, 0xd9]),
]);

type Upload = { bytes: Buffer; type: string };

function multipart(fields: Record<string, string>, image?: Upload): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  if (image) body.append('image', new Blob([new Uint8Array(image.bytes)], { type: image.type }), 'photo');
  return body;
}

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'resubmit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function start(t: TestContext, dbFile = join(tempDir(t), 'registry.sqlite'), options: { publicUrl?: string } = {}) {
  const loaders = [src + 'directory-app.js', src + 'notifications/dispatcher.js'];
  const { createDirectoryApp } = await import(loaders[0]!) as { createDirectoryApp(options: object): Promise<App> };
  const { NotificationDispatcher } = await import(loaders[1]!) as { NotificationDispatcher: unknown };
  let clock = T0;
  let down = false;
  const app = await createDirectoryApp({
    directoryFile, dbFile, admins, dispatchIntervalMs: 0, now: () => clock, notifyOutage: () => down, ...options,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const reader = new DatabaseSync(dbFile, { readOnly: true });
  t.after(() => reader.close());
  const rows = (table: string) => reader.prepare(`SELECT * FROM ${table} ORDER BY 1`).all() as Row[];
  const dump = () => Object.fromEntries(
    ['listings', 'listing_images', 'notification_outbox', 'captured_notifications', 'resubmit_tokens', 'schema_migrations']
      .map(table => [table, rows(table)]));
  const admin = (path: string, body?: object) => fetch(origin + '/api/admin/' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { authorization: 'Bearer ' + ADMIN, 'content-type': 'application/json' },
  });
  const deliver = () => (app.get(NotificationDispatcher) as Dispatcher).runDue();
  const messages = (kind: string, listingId: string) => reader.prepare(
    `SELECT c.recipient, c.body FROM captured_notifications c JOIN notification_outbox o ON o.id = c.outbox_id
     WHERE o.kind = ? AND o.listing_id = ? ORDER BY o.id`).all(kind, listingId) as { recipient: string; body: string }[];
  const call = (method: string, path: string, authorization?: string, body?: FormData) =>
    fetch(origin + '/api/resubmit' + path, { method, body, headers: authorization === undefined ? {} : { authorization } });
  const api = {
    origin, rows, dump, admin, deliver, messages, call,
    setClock: (date: Date) => { clock = date; },
    setDown: (value: boolean) => { down = value; },
    async register(fields = form, image?: Upload): Promise<string> {
      const response = await fetch(origin + '/api/listings', { method: 'POST', body: multipart(fields, image) });
      assert.equal(response.status, 201);
      return (await response.json() as { id: string }).id;
    },
    async reject(id: string, reason = REASON): Promise<void> {
      assert.equal((await admin(`listings/${id}/reject`, { reason })).status, 200);
    },
    /** The token in the newest rejection message of a listing. */
    tokenOf(id: string): string {
      const token = LINK.exec(messages('rejected', id).at(-1)?.body ?? '')?.[1];
      assert.ok(token, 'the rejection message ends with a link');
      return token;
    },
    async rejected(image?: Upload, fields = form): Promise<{ id: string; token: string }> {
      const id = await api.register(fields, image);
      await api.reject(id);
      await deliver();
      return { id, token: api.tokenOf(id) };
    },
    read: (token: string) => call('GET', '', 'Bearer ' + token),
    image: (token: string) => call('GET', '/image', 'Bearer ' + token),
    send: (token: string, fields: Record<string, string> = corrected, image?: Upload) =>
      call('POST', '', 'Bearer ' + token, multipart(fields, image)),
    async queue(): Promise<Row[]> {
      return (await (await admin('review')).json() as { items: Row[] }).items;
    },
  };
  return api;
}

async function assertForbidden(response: Response, label: string): Promise<void> {
  assert.equal(response.status, 403, label);
  assert.equal(response.headers.get('cache-control'), 'no-store', label);
  assert.deepEqual(await response.json(), { error: 'forbidden' }, label);
}

test('only the rejection message carries a link, and each listing has its own', async (t) => {
  const s = await start(t);
  const first = await s.rejected();
  const second = await s.rejected();
  assert.notEqual(first.token, second.token);
  assert.equal(s.messages('rejected', first.id)[0]?.body,
    `הרישום של "${form.name}" לא אושר. סיבה: ${REASON}\nלתיקון ולשליחה מחדש: http://127.0.0.1:3000/resubmit#${first.token}`);
  const approved = await s.register();
  assert.equal((await s.admin(`listings/${approved}/approve`, {})).status, 200);
  await s.deliver();
  for (const kind of ['submitted', 'approved']) {
    const [message] = s.messages(kind, approved);
    assert.ok(message, kind);
    assert.doesNotMatch(message.body, /https?:|resubmit|#/, kind);
  }
  assert.equal(s.rows('resubmit_tokens').length, 2, 'an approved listing has no token');
  for (const intent of s.rows('notification_outbox')) {
    assert.ok(![first.token, second.token].some(token => String(intent.payload).includes(token)), 'the payload holds no token');
  }
  const detail = await (await s.admin('listings/' + first.id)).text();
  assert.ok(!detail.includes(first.token), 'the admin answer holds no token');
});

test('the message retried after an outage has a link that works', async (t) => {
  const s = await start(t);
  const id = await s.register();
  await s.deliver();
  const warn = t.mock.method(console, 'warn', () => undefined);
  s.setDown(true);
  await s.reject(id);
  await s.deliver();
  assert.equal(s.messages('rejected', id).length, 0);
  assert.equal(warn.mock.callCount(), 1);
  s.setDown(false);
  s.setClock(at(1));
  await s.deliver();
  const token = s.tokenOf(id);
  assert.equal((await s.read(token)).status, 200);
  assert.ok(!String(warn.mock.calls[0]?.arguments.join(' ')).includes(token), 'the log holds no token');
});

test('the link starts with the configured public address', async (t) => {
  const s = await start(t, undefined, { publicUrl: 'https://baatra.example/' });
  const id = await s.register();
  await s.reject(id);
  await s.deliver();
  assert.match(s.messages('rejected', id)[0]!.body, /: https:\/\/baatra\.example\/resubmit#[A-Za-z0-9_-]{43}$/);
});

test('a malformed BAATRA_PUBLIC_URL stops the start', () => {
  for (const value of ['', 'baatra.example', 'ftp://baatra.example', 'javascript:alert(1)', 'https://baatra.example/path',
    'https://baatra.example/?a=1', 'https://baatra.example/#a', 'https://user:secret@baatra.example']) {
    const result = spawnSync(process.execPath, [src + 'main.js'], {
      env: { ...process.env, PORT: '0', BAATRA_PUBLIC_URL: value, DIRECTORY_DB_FILE: ':memory:' }, encoding: 'utf8', timeout: 20_000,
    });
    assert.equal(result.signal, null, `"${value}" stops by itself`);
    assert.notEqual(result.status, 0, value);
    assert.match(result.stdout + result.stderr, /BAATRA_PUBLIC_URL is malformed/, value);
    assert.ok(!(result.stdout + result.stderr).includes('secret'), 'the value is not printed');
  }
});

test('the token reads exactly the form fields, the reason and the image', async (t) => {
  const s = await start(t);
  const withImage = await s.rejected({ bytes: PNG, type: 'image/png' });
  const without = await s.rejected(undefined, corrected);
  for (const [{ token }, fields, hasImage] of [[withImage, form, true], [without, corrected, false]] as const) {
    const response = await s.read(token);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { ...typed(fields), rejectionReason: REASON, hasImage });
  }
  const image = await s.image(withImage.token);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('cache-control'), 'no-store');
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
  const missing = await s.image(without.token);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
});

test('every call without a valid link is refused and changes nothing', async (t) => {
  const s = await start(t);
  const used = await s.rejected();
  assert.equal((await s.send(used.token)).status, 200);
  const target = await s.rejected({ bytes: PNG, type: 'image/png' });
  const pending = await s.register();
  await s.deliver();
  const before = s.dump();
  const attempts: Record<string, string | undefined> = {
    'no token': undefined, 'an empty header': '', 'an empty token': 'Bearer ', 'a made-up token': 'Bearer ' + 'A'.repeat(43),
    'the rejected listing id': 'Bearer ' + target.id, 'a pending listing id': 'Bearer ' + pending,
    'a used token': 'Bearer ' + used.token, 'an admin code': 'Bearer ' + ADMIN, 'a token without its scheme': target.token,
  };
  for (const [label, authorization] of Object.entries(attempts)) {
    await assertForbidden(await s.call('GET', '', authorization), 'GET with ' + label);
    await assertForbidden(await s.call('GET', '/image', authorization), 'GET image with ' + label);
    await assertForbidden(await s.call('POST', '', authorization, multipart(corrected)), 'POST with ' + label);
    // Refused before the upload is read: otherwise this one would answer 413.
    const huge = { bytes: Buffer.alloc(2 * 1024 * 1024 + 1), type: 'image/png' };
    await assertForbidden(await s.call('POST', '', authorization, multipart(corrected, huge)), 'large POST with ' + label);
  }
  assert.deepEqual(s.dump(), before);
});

test('a valid resubmit puts the same listing back in the queue and confirms once', async (t) => {
  const s = await start(t);
  const { id, token } = await s.rejected();
  const other = await s.rejected();
  const otherRow = () => s.rows('listings').find(row => row.id === other.id);
  const otherBefore = otherRow();
  s.setClock(at(30));
  const newer = await s.register();
  s.setClock(at(60));
  const response = await s.send(token);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { id, status: 'pending' });

  const queue = await s.queue();
  assert.deepEqual(queue.map(item => item.id), [id, newer], 'it keeps its place by original submission time');
  assert.equal(queue[0]?.createdAt, T0.toISOString());
  const detail = await (await s.admin('listings/' + id)).json() as Row;
  for (const [key, value] of Object.entries(typed(corrected))) assert.equal(detail[key], value, key);
  assert.equal(detail.rejectionReason, null);
  const row = s.rows('listings').find(candidate => candidate.id === id);
  assert.deepEqual([row?.rejection_reason, row?.reviewed_by, row?.reviewed_at, row?.updated_at], [null, null, null, at(60).toISOString()]);
  assert.deepEqual(otherRow(), otherBefore, 'another rejected listing is untouched');
  assert.equal((await s.read(other.token)).status, 200, 'and so is its link');

  await s.deliver();
  assert.deepEqual(s.messages('submitted', id).map(message => ({ ...message })), [
    { recipient: form.submitterPhone, body: `קיבלנו את הרישום של "${form.name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.` },
    { recipient: corrected.submitterPhone, body: `קיבלנו את הרישום של "${corrected.name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.` },
  ]);

  const found = async () => (await (await fetch(s.origin + '/api/search?city=jerusalem')).json() as { results: Row[] })
    .results.some(result => result.id === id);
  assert.equal(await found(), false);
  assert.equal((await fetch(s.origin + '/api/listings/' + id)).status, 404);
  assert.equal((await s.admin(`listings/${id}/approve`, {})).status, 200);
  assert.equal(await found(), true);
  assert.equal((await fetch(s.origin + '/api/listings/' + id)).status, 200);
});

test('a link works once, also for two resubmits together, and a new rejection has a new link', async (t) => {
  const s = await start(t);
  const { id, token } = await s.rejected();
  const answers = await Promise.all([s.send(token), s.send(token)]);
  assert.deepEqual(answers.map(answer => answer.status).sort(), [200, 403]);
  await assertForbidden(answers.find(answer => answer.status === 403)!, 'the losing resubmit');
  await s.deliver();
  assert.equal(s.messages('submitted', id).length, 2, 'the registration and one resubmit');

  const refusedAll = async (label: string) => {
    await assertForbidden(await s.read(token), label);
    await assertForbidden(await s.image(token), label);
    await assertForbidden(await s.send(token), label);
  };
  await refusedAll('used');
  await s.reject(id, 'עדיין חסר');
  await s.deliver();
  const next = s.tokenOf(id);
  assert.notEqual(next, token);
  await refusedAll('used, after a new rejection');
  assert.equal((await (await s.read(next)).json() as Row).rejectionReason, 'עדיין חסר');
  assert.equal((await s.send(next)).status, 200);
});

test('a token used between the guard and the write is refused without a change', async (t) => {
  const loader = src + 'moderation/registry.js';
  const { Registry } = await import(loader) as { Registry: { open(file: string): {
    create(input: object, image: null, now: Date): string; reject(id: string, reason: string, admin: string, now: Date): string;
    resubmitToken(id: string): string | undefined; resubmit(token: string, input: object, image: null, now: Date): string | undefined;
    get(id: string): Row | undefined; due(now: Date, limit: number): unknown[]; close(): void;
  } } };
  const registry = Registry.open(':memory:');
  t.after(() => registry.close());
  const id = registry.create(typed(form), null, T0);
  registry.reject(id, REASON, 'reviewer', T0);
  const token = registry.resubmitToken(id)!;
  assert.equal(registry.resubmit(token, typed(corrected), null, T0), id);
  const intents = registry.due(T0, 50).length;
  assert.equal(registry.resubmit(token, typed(form), null, T0), undefined);
  assert.equal(registry.get(id)?.name, corrected.name);
  assert.equal(registry.due(T0, 50).length, intents);
});

test('wrong input is refused as in registration, and the listing and link stay as they were', async (t) => {
  const s = await start(t);
  const { token } = await s.rejected({ bytes: PNG, type: 'image/png' });
  const before = s.dump();
  const nameless = Object.fromEntries(Object.entries(corrected).filter(([key]) => key !== 'name'));
  const cases: [string, Record<string, string>, Upload | undefined, number, object][] = [
    ['a missing field', nameless, undefined, 400, { error: 'invalid_registration', fields: { name: 'required' } }],
    ['invalid fields', { ...corrected, phone: 'abc', closes: '08:00' }, undefined, 400,
      { error: 'invalid_registration', fields: { phone: 'invalid', closes: 'invalid' } }],
    ['an unknown city', { ...corrected, city: 'atlantis' }, undefined, 400, { error: 'invalid_registration', fields: { city: 'invalid' } }],
    ['a large image', corrected, { bytes: Buffer.alloc(2 * 1024 * 1024 + 1), type: 'image/png' }, 413, { error: 'image_too_large' }],
    ['a fake image', corrected, { bytes: Buffer.from('<svg/>'), type: 'image/png' }, 415, { error: 'unsupported_image' }],
  ];
  for (const [label, fields, image, status, body] of cases) {
    const registration = await fetch(s.origin + '/api/listings', { method: 'POST', body: multipart(fields, image) });
    const response = await s.send(token, fields, image);
    assert.equal(response.status, status, label);
    assert.equal(response.headers.get('cache-control'), 'no-store', label);
    const answer = await response.json();
    assert.deepEqual(answer, body, label);
    assert.equal(registration.status, status, label + ' in registration');
    assert.deepEqual(await registration.json(), answer, label + ' in registration');
  }
  const json = await fetch(s.origin + '/api/resubmit', {
    method: 'POST', body: JSON.stringify(corrected), headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
  });
  assert.equal(json.status, 400, 'a JSON body');
  assert.deepEqual(s.dump(), before);
  assert.equal((await s.send(token)).status, 200, 'the link still works');
});

test('without a file the stored image stays, and a new one replaces it', async (t) => {
  const s = await start(t);
  const { id, token } = await s.rejected({ bytes: PNG, type: 'image/png' });
  const images = () => s.rows('listing_images').map(row => [row.listing_id, row.content_type, Buffer.from(row.bytes as Uint8Array)]);
  assert.equal((await s.send(token)).status, 200);
  assert.deepEqual(images(), [[id, 'image/png', PNG]]);
  await s.reject(id);
  await s.deliver();
  assert.equal((await s.send(s.tokenOf(id), corrected, { bytes: JPEG, type: 'image/jpeg' })).status, 200);
  assert.deepEqual(images(), [[id, 'image/jpeg', JPEG]]);

  const bare = await s.rejected();
  assert.equal((await s.send(bare.token, corrected, { bytes: PNG, type: 'image/png' })).status, 200);
  assert.equal(images().filter(([listing]) => listing === bare.id).length, 1, 'a first image is stored too');
});

// The schema as it was before this feature, copied so that later edits of the migrations cannot change this test.
const OLD_SCHEMA = `
  CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
  INSERT INTO schema_migrations VALUES (1, '2026-06-01T00:00:00.000Z');
  CREATE TABLE listings (
    id TEXT PRIMARY KEY, business_name TEXT NOT NULL, category TEXT NOT NULL, city TEXT NOT NULL, neighborhood TEXT NOT NULL,
    phone TEXT NOT NULL, hours_open TEXT NOT NULL, hours_close TEXT NOT NULL,
    erev_shabbat_offset_minutes INTEGER NOT NULL DEFAULT 60,
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT, submitter_phone TEXT NOT NULL, reviewed_by TEXT, reviewed_at TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE INDEX listings_status_created_at ON listings (status, created_at);
  CREATE TABLE listing_images (
    listing_id TEXT PRIMARY KEY REFERENCES listings (id),
    content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')), bytes BLOB NOT NULL
  );
  CREATE TABLE notification_outbox (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('submitted', 'approved', 'rejected')),
    listing_id TEXT NOT NULL REFERENCES listings (id), recipient TEXT NOT NULL, payload TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')), attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL, last_error TEXT, created_at TEXT NOT NULL, sent_at TEXT
  );
  CREATE TABLE captured_notifications (
    id TEXT PRIMARY KEY, outbox_id TEXT NOT NULL UNIQUE REFERENCES notification_outbox (id),
    channel TEXT NOT NULL CHECK (channel = 'local-capture'), recipient TEXT NOT NULL, body TEXT NOT NULL, captured_at TEXT NOT NULL
  );`;

test('a database from before this change keeps its rows and gains an empty table', async (t) => {
  const dbFile = join(tempDir(t), 'old.sqlite');
  const old = new DatabaseSync(dbFile);
  old.exec(OLD_SCHEMA);
  const time = T0.toISOString();
  for (const [id, status, reason] of [['reg-1', 'pending', null], ['reg-2', 'approved', null], ['reg-3', 'rejected', REASON]] as const) {
    const reviewer = status === 'pending' ? null : 'reviewer';
    old.prepare(`INSERT INTO listings VALUES (?, 'עסק ותיק', 'food', 'bnei-brak', 'מרכז', '+972501234567', '08:00', '20:00', 60,
      ?, ?, '+972501234568', ?, ?, ?, ?)`).run(id, status, reason, reviewer, reviewer && time, time, time);
  }
  old.prepare("INSERT INTO listing_images VALUES ('reg-3', 'image/png', ?)").run(PNG);
  old.prepare("INSERT INTO notification_outbox VALUES ('out-1', 'rejected', 'reg-3', '+972501234568', ?, 'pending', 0, ?, NULL, ?, NULL)")
    .run(JSON.stringify({ name: 'עסק ותיק', reason: REASON }), time, time);
  const tables = ['listings', 'listing_images', 'notification_outbox', 'captured_notifications'];
  const before = tables.map(table => old.prepare(`SELECT * FROM ${table} ORDER BY 1`).all());
  old.close();

  const s = await start(t, dbFile);
  assert.deepEqual(tables.map(s.rows), before);
  assert.deepEqual(s.rows('resubmit_tokens'), []);
  assert.deepEqual(s.rows('schema_migrations').map(row => row.version), [1, 2]);

  const opened = s.dump();
  const again = await start(t, dbFile);
  assert.deepEqual(again.dump(), opened, 'opening it again changes nothing');

  await s.deliver();
  assert.deepEqual(s.messages('rejected', 'reg-3').map(message => message.body), [`הרישום של "עסק ותיק" לא אושר. סיבה: ${REASON}`]);
});
