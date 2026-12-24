import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

type Kind = 'submitted' | 'approved' | 'rejected';
type Intent = { id: string; kind: Kind; recipient: string; payload: { name: string; reason?: string } };
type NewListing = Record<string, string | number>;
type Registry = {
  close(): void;
  create(input: NewListing, image: null, now: Date): string;
  reject(id: string, reason: string, adminId: string, now: Date): string;
  due(now: Date, limit: number): Intent[];
  capture(outboxId: string, recipient: string, body: string, now: Date): void;
};
type Options = {
  directoryFile: string;
  now?: () => Date;
  dbFile?: string;
  admins?: string;
  notifyOutage?: () => boolean;
  dispatchIntervalMs?: number;
  publicUrl?: string;
};
type Dispatcher = { runDue(): Promise<void> };
type App = { listen(port: number, host: string): Promise<unknown>; close(): Promise<void> };
type Modules = {
  Registry: { open(file: string): Registry };
  NotificationDispatcher: new (registry: Registry, options: Options) => Dispatcher;
  messageFor(kind: Kind, payload: { name: string; reason?: string }): string;
  createDirectoryApp(options: Options): Promise<App>;
};
type OutboxRow = { id: string; status: string; attempts: number; last_error: string | null; next_attempt_at: string };

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');

async function load(): Promise<Modules> {
  for (const file of ['notifications/dispatcher.js', 'notifications/messages.js', 'moderation/registry.js', 'directory-app.js']) {
    assert.ok(existsSync(src + file), 'module exists');
  }
  const specifier = (file: string) => src + file;
  const dispatcher = await import(specifier('notifications/dispatcher.js')) as Pick<Modules, 'NotificationDispatcher'>;
  const messages = await import(specifier('notifications/messages.js')) as Pick<Modules, 'messageFor'>;
  const registry = await import(specifier('moderation/registry.js')) as Pick<Modules, 'Registry'>;
  const app = await import(specifier('directory-app.js')) as Pick<Modules, 'createDirectoryApp'>;
  return { ...dispatcher, ...messages, ...registry, ...app };
}

const LISTING: NewListing = {
  name: 'דוכן הסודות',
  category: 'food',
  city: 'jerusalem',
  neighborhood: 'מרכז',
  phone: '+97221234567',
  submitterPhone: '+972501234567',
  opens: '08:00',
  closes: '22:00',
  fridayOffsetMinutes: 60,
};
const REASON = 'התמונה לא ברורה';
const ADMIN_TOKEN = 'admin-token-0123456789abcdef';
const T0 = new Date('2026-12-18T06:00:00.000Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

async function setup(t: TestContext, extra: Partial<Options> = {}) {
  const modules = await load();
  const dir = mkdtempSync(join(tmpdir(), 'notifications-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'registry.sqlite');
  const registry = modules.Registry.open(file);
  t.after(() => registry.close());
  const reader = new DatabaseSync(file, { readOnly: true });
  t.after(() => reader.close());
  let clock = T0;
  let down = false;
  const options: Options = {
    directoryFile: fixture,
    admins: ADMIN_TOKEN,
    now: () => clock,
    notifyOutage: () => down,
    dispatchIntervalMs: 0,
    publicUrl: 'https://baatra.example',
    ...extra,
  };
  return {
    modules,
    registry,
    dispatcher: new modules.NotificationDispatcher(registry, options),
    setClock: (date: Date) => { clock = date; },
    setDown: (value: boolean) => { down = value; },
    outbox: () => reader.prepare('SELECT * FROM notification_outbox ORDER BY id').all() as OutboxRow[],
    captured: () =>
      reader.prepare('SELECT outbox_id, channel, recipient, body, captured_at FROM captured_notifications').all() as
        { outbox_id: string; channel: string; recipient: string; body: string; captured_at: string }[],
  };
}

test('dispatcher captures a submitted intent within 60 seconds on the injected clock', async (t) => {
  const s = await setup(t);
  s.registry.create(LISTING, null, T0);
  s.setClock(at(10));
  await s.dispatcher.runDue();
  const [row] = s.outbox();
  assert.equal(row?.status, 'sent');
  const [captured] = s.captured();
  assert.equal(captured?.channel, 'local-capture');
  assert.equal(captured?.recipient, LISTING.submitterPhone);
  assert.equal(captured?.body, `קיבלנו את הרישום של "${LISTING.name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`);
  assert.ok(Date.parse(captured?.captured_at ?? '') - T0.getTime() <= 60_000);
});

test('dispatcher retries after an outage with backoff and captures exactly once', async (t) => {
  const s = await setup(t);
  s.registry.create(LISTING, null, T0);
  s.setDown(true);
  await s.dispatcher.runDue();
  let [row] = s.outbox();
  assert.equal(row?.status, 'pending');
  assert.equal(row?.attempts, 1);
  assert.equal(row?.last_error, 'provider unavailable');
  assert.equal(row?.next_attempt_at, at(30).toISOString());

  s.setDown(false);
  s.setClock(at(29));
  await s.dispatcher.runDue();
  assert.equal(s.captured().length, 0);
  assert.equal(s.outbox()[0]?.attempts, 1);

  s.setClock(at(30));
  await s.dispatcher.runDue();
  await s.dispatcher.runDue();
  [row] = s.outbox();
  assert.equal(row?.status, 'sent');
  assert.equal(s.captured().length, 1);
});

test('dispatcher marks an intent failed after ten attempts', async (t) => {
  const s = await setup(t);
  s.registry.create(LISTING, null, T0);
  s.setDown(true);
  const delays = [30, 60, 120, 240, 480, 900, 900, 900, 900];
  let now = T0;
  for (let attempt = 1; attempt <= 10; attempt++) {
    s.setClock(now);
    await s.dispatcher.runDue();
    const [row] = s.outbox();
    assert.equal(row?.attempts, attempt);
    if (attempt < 10) {
      assert.equal(row?.status, 'pending');
      now = new Date(now.getTime() + (delays[attempt - 1] ?? 0) * 1000);
      assert.equal(row?.next_attempt_at, now.toISOString());
    } else {
      assert.equal(row?.status, 'failed');
    }
  }
  s.setDown(false);
  s.setClock(at(24 * 3600));
  await s.dispatcher.runDue();
  assert.equal(s.outbox()[0]?.attempts, 10);
  assert.equal(s.outbox()[0]?.status, 'failed');
  assert.equal(s.captured().length, 0);
});

test('dispatcher logs one line per failed attempt without phone, body, reason or token', async (t) => {
  const s = await setup(t);
  const id = s.registry.create(LISTING, null, T0);
  await s.dispatcher.runDue();
  s.registry.reject(id, REASON, 'admin-1', T0);
  const [intent] = s.registry.due(T0, 10);
  assert.equal(intent?.kind, 'rejected');
  const body = s.modules.messageFor('rejected', { name: String(LISTING.name), reason: REASON });

  const warn = t.mock.method(console, 'warn', () => undefined);
  s.setDown(true);
  let now = T0;
  const lines: string[] = [];
  for (let attempt = 1; attempt <= 10; attempt++) {
    s.setClock(now);
    const before = warn.mock.callCount();
    await s.dispatcher.runDue();
    assert.equal(warn.mock.callCount() - before, 1);
    lines.push(String(warn.mock.calls[before]?.arguments.join(' ')));
    now = at((now.getTime() - T0.getTime()) / 1000 + 900);
    if (attempt === 2) assert.equal(warn.mock.callCount(), 2);
  }
  lines.forEach((line, index) => {
    const outcome = index === 9 ? 'failed' : 'retry';
    assert.equal(
      line,
      `local-capture delivery failed id=${intent?.id} kind=rejected attempt=${index + 1} outcome=${outcome}: provider unavailable`,
    );
    for (const secret of [String(LISTING.submitterPhone), String(LISTING.phone), body, String(LISTING.name), REASON, ADMIN_TOKEN]) {
      assert.ok(!line.includes(secret), 'line holds no secret');
    }
  });
});

test('dispatcher does not read the clock while nothing is undelivered', async (t) => {
  let reads = 0;
  const s = await setup(t, { now: () => { reads++; return T0; } });
  await s.dispatcher.runDue();
  assert.equal(reads, 0);
  s.registry.create(LISTING, null, T0);
  await s.dispatcher.runDue();
  const afterFirst = reads;
  assert.ok(afterFirst >= 1);
  await s.dispatcher.runDue();
  assert.equal(reads, afterFirst);
});

test('dispatcher timer starts with the app and stops on close', async (t) => {
  const { Registry, createDirectoryApp } = await load();
  const dir = mkdtempSync(join(tmpdir(), 'notifications-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const options: Options = { directoryFile: fixture, dbFile, now: () => at(10), dispatchIntervalMs: 50 };

  const seed = Registry.open(dbFile);
  seed.create(LISTING, null, T0);
  seed.close();

  const app = await createDirectoryApp(options);
  await app.listen(0, '127.0.0.1');
  const reader = new DatabaseSync(dbFile, { readOnly: true });
  t.after(() => reader.close());
  const captured = () => (reader.prepare('SELECT count(*) AS n FROM captured_notifications').get() as { n: number }).n;
  for (let waited = 0; captured() === 0 && waited < 3000; waited += 25) {
    await new Promise((done) => setTimeout(done, 25));
  }
  assert.equal(captured(), 1);
  await app.close();

  const reopened = Registry.open(dbFile);
  t.after(() => reopened.close());
  reopened.create(LISTING, null, T0);
  await new Promise((done) => setTimeout(done, 150));
  const pending = reader.prepare("SELECT count(*) AS n FROM notification_outbox WHERE status = 'pending'").get() as { n: number };
  assert.equal(pending.n, 1);
  assert.equal(captured(), 1);
});

test('a resend after a crash leaves one captured row', async (t) => {
  const s = await setup(t);
  s.registry.create(LISTING, null, T0);
  const [intent] = s.registry.due(T0, 10);
  assert.ok(intent);
  s.registry.capture(intent.id, intent.recipient, 'earlier copy', T0);
  await s.dispatcher.runDue();
  assert.equal(s.outbox()[0]?.status, 'sent');
  assert.equal(s.outbox()[0]?.attempts, 0);
  assert.equal(s.captured().length, 1);
});

test('messages carry the reason verbatim and no link', async () => {
  const { messageFor } = await load();
  const name = 'פלאפל "הכיכר"';
  const reason = 'חסר <b>כתובת</b> & טלפון {reason}';
  assert.equal(messageFor('submitted', { name }), `קיבלנו את הרישום של "${name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`);
  assert.equal(messageFor('approved', { name }), `הרישום של "${name}" אושר והעסק מופיע עכשיו בבאתרא.`);
  const rejected = messageFor('rejected', { name, reason });
  assert.equal(rejected, `הרישום של "${name}" לא אושר. סיבה: ${reason}`);
  for (const text of [messageFor('submitted', { name }), messageFor('approved', { name }), rejected]) {
    assert.doesNotMatch(text, /https?:|www\./i);
  }
});
