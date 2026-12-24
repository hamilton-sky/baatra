import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const TOKEN = 'admin-token-0123456789abcdef';
const ADMINS = `reviewer-1:${createHash('sha256').update(TOKEN).digest('hex')}`;
const MAX = 2 * 1024 * 1024;
const T0 = new Date('2026-06-10T09:00:00Z');
const REASON = 'התמונה לא ברורה.\nאנא צלמו שוב!';

const form = {
  name: 'מאפיית הבדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '+972501230001',
  submitterPhone: '+972501230002', opens: '08:00', closes: '20:00', fridayOffsetMinutes: '90',
};
const corrected = {
  name: 'מאפיית התיקון', category: 'fashion', city: 'jerusalem', neighborhood: 'גאולה', phone: '050-123-0003',
  submitterPhone: '050-123-0004', opens: '09:00', closes: '21:30', fridayOffsetMinutes: '40',
};
const stored = {
  name: 'מאפיית התיקון', category: 'fashion', city: 'jerusalem', neighborhood: 'גאולה', phone: '+972501230003',
  submitterPhone: '+972501230004', opens: '09:00', closes: '21:30', fridayOffsetMinutes: 40,
};
const submitted = (name: string) => `קיבלנו את הרישום של "${name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`;

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(0xdb, Buffer.alloc(65, 1)),
  segment(0xc0, Buffer.from([8, 0, 8, 0, 8, 1, 1, 0x11, 0])),
  segment(0xc4, Buffer.concat([Buffer.alloc(17), Buffer.from([0])])),
  segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  Buffer.from([0x12, 0x34, 0x56, 0xff, 0xd9]),
]);

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])),
  chunk('IDAT', Buffer.from([0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1])),
  chunk('IEND', Buffer.alloc(0)),
]);

type Fields = Record<string, string>;
type Image = { bytes: Buffer; type: string };
type Row = Record<string, unknown>;

function multipart(fields: Fields, image?: Image): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  if (image) body.append('image', new Blob([new Uint8Array(image.bytes)], { type: image.type }), 'photo');
  return body;
}

/** The requests of an owner and an admin against a server, and what its database file holds. */
function client(origin: string, dbFile: string) {
  const read = (sql: string, ...values: string[]) => {
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try {
      return db.prepare(sql).all(...values).map(row => ({ ...row })) as Row[];
    } finally {
      db.close();
    }
  };
  const admin = (path: string, body?: object) => fetch(`${origin}/api/admin${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${TOKEN}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
  });
  const messages = () => read('SELECT recipient, body FROM captured_notifications ORDER BY outbox_id') as
    { recipient: string; body: string }[];
  return {
    read, admin, messages,
    async register(fields: Fields = form, image?: Image): Promise<string> {
      const response = await fetch(`${origin}/api/listings`, { method: 'POST', body: multipart(fields, image) });
      assert.equal(response.status, 201);
      return ((await response.json()) as { id: string }).id;
    },
    async reject(id: string, reason = REASON): Promise<void> {
      assert.equal((await admin(`/listings/${id}/reject`, { reason })).status, 200);
    },
    queue: async () => ((await (await admin('/review')).json()) as { items: { id: string }[] }).items.map(({ id }) => id),
    detail: async (id: string) => (await (await admin(`/listings/${id}`)).json()) as Row & { updatedAt: string },
    /** The code at the end of the newest captured rejection. */
    code(): string {
      const body = messages().filter(message => message.body.includes('לא אושר')).at(-1)?.body ?? '';
      const found = /\/resubmit#([0-9a-f]{64})$/.exec(body)?.[1];
      assert.ok(found, 'the message ends with a private link: ' + body);
      return found;
    },
    get: (path: string, authorization?: string) =>
      fetch(`${origin}/api/resubmit${path}`, { headers: authorization === undefined ? {} : { Authorization: authorization } }),
    send: (authorization: string | undefined, body: BodyInit = multipart(corrected), headers: Fields = {}) =>
      fetch(`${origin}/api/resubmit`, {
        method: 'POST', body, headers: { ...headers, ...(authorization === undefined ? {} : { Authorization: authorization }) },
      }),
  };
}

async function start(t: TestContext, { publicUrl }: { publicUrl?: string } = {}) {
  const { createDirectoryApp } = await import(src + 'directory-app.js');
  const { NotificationDispatcher } = await import(src + 'notifications/dispatcher.js');
  const dir = mkdtempSync(join(tmpdir(), 'resubmit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  let clock = T0;
  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile, dispatchIntervalMs: 0, now: () => clock, admins: ADMINS, publicUrl,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin: string = await app.getUrl();
  return {
    ...client(origin, dbFile),
    origin,
    wait: (seconds: number) => { clock = new Date(clock.getTime() + seconds * 1000); },
    deliver: (): Promise<void> => app.get(NotificationDispatcher).runDue(),
  };
}

type App = Awaited<ReturnType<typeof start>>;

/** A registered and rejected listing, with the code from its message. */
async function rejected(app: App, image?: Image) {
  const id = await app.register(form, image);
  await app.reject(id);
  await app.deliver();
  const code = app.code();
  return { id, code, bearer: `Bearer ${code}` };
}

const tables = ['listings', 'listing_images', 'resubmit_links', 'notification_outbox', 'captured_notifications'];
const everything = (app: App) => tables.map(table => app.read(`SELECT * FROM ${table}`));

async function until(check: () => boolean, what: string): Promise<void> {
  for (let waited = 0; !check(); waited += 50) {
    assert.ok(waited < 10_000, 'timed out waiting for ' + what);
    await new Promise(done => setTimeout(done, 50));
  }
}

/** Runs the real entry point, as `npm start` does. */
function main(t: TestContext, env: Record<string, string>) {
  const inherited = { ...process.env };
  delete inherited.BAATRA_PUBLIC_URL;
  const child = spawn(process.execPath, [src + 'main.js'], {
    env: { ...inherited, PORT: '0', BAATRA_ADMINS: ADMINS, ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = { stdout: '', stderr: '' };
  child.stdout.on('data', data => { output.stdout += data; });
  child.stderr.on('data', data => { output.stderr += data; });
  const exited = new Promise<number | null>(done => child.once('close', done));
  t.after(async () => {
    child.kill();
    await exited;
  });
  return { output, exited };
}

test('npm start puts BAATRA_PUBLIC_URL in the link, or else the address it prints', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'resubmit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, env] of [['own', {}], ['public', { BAATRA_PUBLIC_URL: 'https://baatra.example' }]] as const) {
    const dbFile = join(dir, name);
    const { output } = main(t, { DIRECTORY_DB_FILE: dbFile, ...env });
    await until(() => /^http:.*\n/m.test(output.stdout), 'the address, ' + output.stderr);
    const printed = output.stdout.trim().split('\n').at(-1)!;
    const app = client(printed, dbFile);
    await app.reject(await app.register());
    await until(() => app.messages().length === 2, 'both messages');
    const address = name === 'own' ? printed : 'https://baatra.example';
    assert.deepEqual(app.messages()[1], {
      recipient: form.submitterPhone,
      body: `הרישום של "${form.name}" לא אושר. סיבה: ${REASON}\nלתיקון ושליחה מחדש: ${address}/resubmit#${app.code()}`,
    });
  }
});

test('a public address that cannot start a link stops the server and names the setting', async (t) => {
  for (const value of ['baatra', 'ftp://baatra.example', 'https://baatra.example/app', 'https://baatra.example/?a', 'https://a:b@baatra.example']) {
    const { output, exited } = main(t, { BAATRA_PUBLIC_URL: value });
    const started = until(() => output.stdout !== '', 'the server to stop').then(() => 'started', () => 'no exit');
    assert.equal(await Promise.race([exited, started]), 1, value);
    assert.match(output.stderr, /BAATRA_PUBLIC_URL must be/, value);
    assert.equal(output.stdout, '', value);
  }
});

test('each rejection gets its own code, which the stored intent does not hold', async (t) => {
  const app = await start(t, { publicUrl: 'https://baatra.example/' });
  const { id, code, bearer } = await rejected(app);
  assert.ok(app.messages().at(-1)?.body.endsWith(`\nלתיקון ושליחה מחדש: https://baatra.example/resubmit#${code}`));
  assert.equal((await app.send(bearer)).status, 200);
  await app.reject(id, 'עוד סיבה');
  await app.deliver();
  assert.notEqual(app.code(), code);
  assert.equal((await app.get('', `Bearer ${app.code()}`)).status, 200);
  assert.equal((await app.get('', bearer)).status, 403);
  const payloads = app.read("SELECT payload FROM notification_outbox WHERE kind = 'rejected' ORDER BY id").map(row => JSON.parse(String(row.payload)));
  assert.deepEqual(payloads, [{ name: form.name, reason: REASON }, { name: corrected.name, reason: 'עוד סיבה' }]);
});

test('the code opens the form fields, the reason and the image, and nothing else', async (t) => {
  const app = await start(t);
  const { bearer } = await rejected(app, { bytes: png, type: 'image/png' });
  const response = await app.get('', bearer);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { ...form, fridayOffsetMinutes: 90, rejectionReason: REASON, hasImage: true });

  const image = await app.get('/image', bearer);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('cache-control'), 'no-store');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);

  const without = await rejected(app);
  assert.equal(((await (await app.get('', without.bearer)).json()) as Row).hasImage, false);
  const missing = await app.get('/image', without.bearer);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'not_found' });
});

test('a corrected form puts the same listing back at its place in the queue and confirms it', async (t) => {
  const app = await start(t);
  const { id, bearer } = await rejected(app);
  app.wait(60);
  const later = await app.register({ ...form, name: 'עסק מאוחר' });
  await app.deliver();
  const before = app.messages().length;
  app.wait(60);

  const response = await app.send(bearer);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'pending' });

  assert.deepEqual(await app.queue(), [id, later]);
  const detail = await app.detail(id);
  assert.deepEqual(Object.fromEntries(Object.keys(stored).map(key => [key, detail[key]])), stored);
  assert.equal(detail.status, 'pending');
  assert.equal(detail.createdAt, T0.toISOString());
  assert.equal(app.read('SELECT id FROM listings').length, 2);

  const searchIds = async () => ((await (await fetch(`${app.origin}/api/search?city=jerusalem`)).json()) as { results: { id: string }[] })
    .results.map(result => result.id);
  assert.ok(!(await searchIds()).includes(id));
  assert.equal((await fetch(`${app.origin}/api/listings/${id}`)).status, 404);

  await app.deliver();
  assert.deepEqual(app.messages().slice(before), [{ recipient: stored.submitterPhone, body: submitted(stored.name) }]);

  assert.equal((await app.admin(`/listings/${id}/approve`, {})).status, 200);
  assert.ok((await searchIds()).includes(id));
  assert.equal((await app.detail(id)).rejectionReason, null);
});

test('the image is replaced, kept or removed as the owner chose', async (t) => {
  const app = await start(t);
  const oldImage = { bytes: png, type: 'image/png' };
  const newImage = { bytes: jpeg, type: 'image/jpeg' };
  const cases: [string, Fields, Image | undefined, Image | undefined][] = [
    ['replaced', {}, newImage, newImage],
    ['kept', {}, undefined, oldImage],
    ['removed', { removeImage: 'true' }, undefined, undefined],
    ['replaced and removed', { removeImage: 'true' }, newImage, newImage],
  ];
  for (const [name, extra, sent, expected] of cases) {
    const { id, bearer } = await rejected(app, oldImage);
    assert.equal((await app.send(bearer, multipart({ ...corrected, ...extra }, sent))).status, 200, name);
    const rows = app.read('SELECT content_type, bytes FROM listing_images WHERE listing_id = ?', id)
      .map(row => ({ bytes: Buffer.from(row.bytes as Uint8Array), type: row.content_type }));
    assert.deepEqual(rows, expected ? [expected] : [], name);
  }
});

test('without a code that works, every request gets the same 403 and changes nothing', async (t) => {
  const app = await start(t);
  const used = await rejected(app, { bytes: png, type: 'image/png' });
  assert.equal((await app.send(used.bearer)).status, 200);
  const open = await rejected(app, { bytes: png, type: 'image/png' });
  await app.deliver();
  const before = everything(app);

  const wrong = [
    undefined, '', 'Bearer', open.code, `Basic ${open.code}`, `Bearer ${randomBytes(32).toString('hex')}`,
    `Bearer ${open.id}`, `Bearer ${used.id}`, `Bearer ${open.code.slice(0, -1)}`, `Bearer ${open.code}0`,
    `Bearer ${TOKEN}`, used.bearer,
  ];
  for (const authorization of wrong) {
    const responses = [
      await app.get('', authorization), await app.get('/image', authorization), await app.send(authorization),
      await app.send(authorization, '{', { 'Content-Type': 'application/json' }),
      await app.send(authorization, multipart(corrected, { bytes: Buffer.alloc(MAX + 1), type: 'image/jpeg' })),
    ];
    for (const [index, response] of responses.entries()) {
      assert.equal(response.status, 403, `${authorization} ${index}`);
      assert.equal(response.headers.get('cache-control'), 'no-store', `${authorization} ${index}`);
      assert.equal(await response.text(), '{"error":"invalid_link"}', `${authorization} ${index}`);
    }
  }
  await app.deliver();
  assert.deepEqual(everything(app), before);
  assert.equal((await app.get('', open.bearer)).status, 200);
});

test('a code that is sent twice at the same moment works once', async (t) => {
  const app = await start(t);
  const { id, bearer } = await rejected(app);
  const before = app.messages().length;
  const responses = await Promise.all([app.send(bearer), app.send(bearer)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 403]);
  await app.deliver();
  assert.equal(app.messages().length, before + 1);

  // The other order: the code is used while the server still reads an upload that it has already let in.
  await app.reject(id);
  await app.deliver();
  const again = `Bearer ${app.code()}`;
  const upload = new Response(multipart({ ...corrected, name: 'איטי' }));
  const bytes = Buffer.from(await upload.arrayBuffer());
  const slow = httpRequest(`${app.origin}/api/resubmit`, {
    method: 'POST',
    headers: { Authorization: again, 'Content-Type': upload.headers.get('content-type')!, 'Content-Length': bytes.length, Expect: '100-continue' },
  });
  const answer = new Promise<{ status?: number; body: string }>((done, fail) => {
    slow.once('error', fail);
    slow.once('response', response => {
      let body = '';
      response.on('data', data => { body += data; });
      response.once('end', () => done({ status: response.statusCode, body }));
    });
  });
  const letIn = new Promise(done => slow.once('continue', done));
  slow.flushHeaders();
  await letIn;
  slow.write(bytes.subarray(0, 100));
  assert.equal((await app.send(again)).status, 200);
  slow.end(bytes.subarray(100));
  assert.deepEqual(await answer, { status: 403, body: '{"error":"invalid_link"}' });
  assert.equal((await app.detail(id)).name, corrected.name);
});

test('a wrong form gets the answers of a registration, and the link still works', async (t) => {
  const app = await start(t);
  const { id, bearer } = await rejected(app, { bytes: png, type: 'image/png' });
  const before = everything(app);
  const cases: [string, BodyInit, number, object][] = [
    ['fields', multipart({ ...corrected, name: ' ', phone: '12', opens: '22:00', city: 'atlantis' }), 400,
      { error: 'invalid_registration', fields: { name: 'required', phone: 'invalid', closes: 'invalid', city: 'invalid' } }],
    ['city', multipart({ ...corrected, city: 'atlantis' }), 400, { error: 'invalid_registration', fields: { city: 'invalid' } }],
    ['no form', JSON.stringify(corrected), 400, { error: 'invalid_registration', fields: {} }],
    ['gif', multipart(corrected, { bytes: Buffer.from('GIF89a\x01\0\x01\0\0\0\0;', 'latin1'), type: 'image/gif' }), 415, { error: 'unsupported_image' }],
    ['size', multipart(corrected, { bytes: Buffer.alloc(MAX + 1), type: 'image/jpeg' }), 413, { error: 'image_too_large' }],
  ];
  for (const [name, body, status, expected] of cases) {
    const response = await app.send(bearer, body);
    assert.equal(response.status, status, name);
    assert.equal(response.headers.get('cache-control'), 'no-store', name);
    assert.deepEqual(await response.json(), expected, name);
    const registration = await fetch(`${app.origin}/api/listings`, { method: 'POST', body });
    assert.equal(registration.status, status, name);
    assert.deepEqual(await registration.json(), expected, name);
    await app.deliver();
    assert.deepEqual(everything(app), before, name);
  }
  assert.equal((await app.detail(id)).status, 'rejected');
  assert.equal((await app.send(bearer)).status, 200);
});

test('an admin cannot approve a version that the owner has replaced since', async (t) => {
  const app = await start(t);
  // The clock stands still here, so all of this happens in the same millisecond.
  const { id, bearer } = await rejected(app);
  assert.equal((await app.send(bearer)).status, 200);
  const seen = (await app.detail(id)).updatedAt;
  await app.reject(id);
  await app.deliver();
  assert.equal((await app.send(`Bearer ${app.code()}`)).status, 200);

  for (const version of [seen, null, 5]) {
    const stale = await app.admin(`/listings/${id}/approve`, { updatedAt: version });
    assert.equal(stale.status, 409, String(version));
    assert.deepEqual(await stale.json(), { error: 'not_pending' }, String(version));
  }
  assert.deepEqual(await app.queue(), [id]);
  const current = (await app.detail(id)).updatedAt;
  assert.equal((await app.admin(`/listings/${id}/approve`, { updatedAt: current })).status, 200);
});

// The schema of a file from before the private links, as commit b40ab65 wrote it.
const OLD_FILE = `
  CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
  CREATE TABLE listings (
    id TEXT PRIMARY KEY, business_name TEXT NOT NULL, category TEXT NOT NULL, city TEXT NOT NULL,
    neighborhood TEXT NOT NULL, phone TEXT NOT NULL, hours_open TEXT NOT NULL, hours_close TEXT NOT NULL,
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
    channel TEXT NOT NULL CHECK (channel = 'local-capture'), recipient TEXT NOT NULL, body TEXT NOT NULL,
    captured_at TEXT NOT NULL
  );
  INSERT INTO schema_migrations VALUES (1, '2026-06-01T00:00:00.000Z');
  INSERT INTO listings VALUES
    ('reg-1', 'ממתין', 'food', 'bnei-brak', 'מרכז', '+972501230001', '08:00', '20:00', 60, 'pending', NULL, '+972501230002', NULL, NULL, '2026-06-01T01:00:00.000Z', '2026-06-01T01:00:00.000Z'),
    ('reg-2', 'מאושר', 'food', 'bnei-brak', 'מרכז', '+972501230001', '08:00', '20:00', 40, 'approved', NULL, '+972501230002', 'a', '2026-06-01T03:00:00.000Z', '2026-06-01T02:00:00.000Z', '2026-06-01T03:00:00.000Z'),
    ('reg-3', 'נדחה', 'food', 'bnei-brak', 'מרכז', '+972501230001', '08:00', '20:00', 90, 'rejected', 'סיבה', '+972501230002', 'a', '2026-06-01T05:00:00.000Z', '2026-06-01T04:00:00.000Z', '2026-06-01T05:00:00.000Z');
  INSERT INTO listing_images VALUES ('reg-3', 'image/png', x'89504e47');
  INSERT INTO notification_outbox VALUES
    ('out-1', 'rejected', 'reg-3', '+972501230002', '{"name":"נדחה","reason":"סיבה"}', 'pending', 0, '2026-06-01T05:00:00.000Z', NULL, '2026-06-01T05:00:00.000Z', NULL);
`;

test('a database file from before the private links opens unchanged, with one new empty table', async (t) => {
  const { Registry } = await import(src + 'moderation/registry.js');
  const { NotificationDispatcher } = await import(src + 'notifications/dispatcher.js');
  const dir = mkdtempSync(join(tmpdir(), 'resubmit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'old.sqlite');
  assert.ok(!existsSync(file));
  const inFile = <T>(use: (db: DatabaseSync) => T): T => {
    const db = new DatabaseSync(file);
    try {
      return use(db);
    } finally {
      db.close();
    }
  };
  inFile(db => db.exec(OLD_FILE));
  const names = ['listings', 'listing_images', 'notification_outbox', 'captured_notifications', 'schema_migrations'];
  const dump = () => inFile(db => Object.fromEntries(names.map(name => [name, db.prepare(`SELECT * FROM ${name} ORDER BY 1`).all()])));
  const before = dump();

  Registry.open(file).close();
  const opened = dump();
  assert.deepEqual({ ...opened, schema_migrations: opened.schema_migrations?.slice(0, 1) }, before);
  assert.deepEqual(opened.schema_migrations?.map(row => row.version), [1, 2, 3]);
  assert.equal(inFile(db => db.prepare('SELECT count(*) AS n FROM resubmit_links').get())?.n, 0);
  Registry.open(file).close();
  assert.deepEqual(dump(), opened);

  // The rejection that was still waiting goes out as it would have before: without a link.
  const registry = Registry.open(file);
  t.after(() => registry.close());
  await new NotificationDispatcher(registry, { directoryFile: fixture, dispatchIntervalMs: 0 }).runDue();
  assert.deepEqual(dump().captured_notifications?.map(row => row.body), ['הרישום של "נדחה" לא אושר. סיבה: סיבה']);
});
