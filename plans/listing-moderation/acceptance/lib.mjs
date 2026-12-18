// Shared helpers of the listing-moderation acceptance tests. Everything goes through the public seams:
// createDirectoryApp(options), HTTP, Chromium and the three database tables the spec allows reading.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const TOKEN = 'lm-acceptance-admin-token-0123456789abcdefghijkl';
export const OTHER_TOKEN = 'lm-acceptance-not-an-admin-token-zyxwvutsrqponm';
export const ADMINS = 'reviewer:' + createHash('sha256').update(TOKEN).digest('hex');
export const T0 = '2026-06-10T09:00:00Z';
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export const valid = {
  name: 'מאפיית דוגמה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז',
  phone: '050-123-0001', submitterPhone: '(050) 123-0002', opens: '08:00', closes: '22:00',
};
export const PHONE = '+972501230001';
export const WHATSAPP = '+972501230002';

// ---------- the clock and the captured server output ----------

export function makeClock(iso) {
  let time = new Date(iso).getTime();
  const clock = {
    reads: 0,
    now: () => { clock.reads++; return new Date(time); },
    set: value => { time = new Date(value).getTime(); },
    advance: ms => { time += ms; },
    get iso() { return new Date(time).toISOString(); },
  };
  return clock;
}

export function captureOutput() {
  const lines = [];
  const original = {out: process.stdout.write, err: process.stderr.write};
  let partial = {out: '', err: ''};
  const take = key => chunk => {
    partial[key] += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    const parts = partial[key].split('\n');
    partial[key] = parts.pop();
    for (const line of parts) if (line.trim()) lines.push(line);
    return true;
  };
  process.stdout.write = take('out');
  process.stderr.write = take('err');
  return {
    lines,
    get text() { return lines.join('\n') + '\n' + partial.out + partial.err; },
    stop() {
      process.stdout.write = original.out;
      process.stderr.write = original.err;
    },
  };
}

// ---------- HTTP ----------

export async function http(origin, path, {method = 'GET', headers = {}, body, token} = {}) {
  const response = await fetch(origin + path, {
    method, body, signal: AbortSignal.timeout(20000),
    headers: {...(token ? {authorization: 'Bearer ' + token} : {}), ...headers},
  });
  const buf = Buffer.from(await response.arrayBuffer());
  if (response.status === 500) throw new Error(method + ' ' + path + ' returned HTTP 500: ' + buf.toString('utf8').slice(0, 300));
  const text = buf.toString('utf8');
  return {
    status: response.status, headers: response.headers, buf, text,
    json() {
      try { return JSON.parse(text); } catch { assert.fail(method + ' ' + path + ' did not answer JSON (status ' + response.status + '): ' + text.slice(0, 120)); }
    },
  };
}

export function formData(fields, image) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) data.append(key, String(value));
  for (const file of [image].flat()) {
    if (!file) continue;
    data.append(file.field ?? 'image', new Blob([file.bytes], {type: file.type ?? 'image/jpeg'}), file.filename ?? 'photo.jpg');
  }
  return data;
}

export const register = (origin, fields = valid, image = null) =>
  http(origin, '/api/listings', {method: 'POST', body: formData(fields, image)});

export async function mustRegister(origin, fields = valid, image = null) {
  const response = await register(origin, fields, image);
  assert.equal(response.status, 201, 'POST /api/listings registers a valid listing: ' + response.text.slice(0, 200));
  const body = response.json();
  assert.equal(body.status, 'pending');
  assert.match(body.id, /^reg-[0-9a-f]{16}$/);
  return body.id;
}

export const admin = (origin, token = TOKEN) => (path, options = {}) => http(origin, path, {token, ...options});
export const decide = (origin, id, action, body, token = TOKEN) => http(origin, '/api/admin/listings/' + id + '/' + action, {
  method: 'POST', token,
  headers: body === undefined ? {} : {'content-type': 'application/json'},
  body: body === undefined ? undefined : JSON.stringify(body),
});
export const approve = (origin, id) => decide(origin, id, 'approve');
export const reject = (origin, id, reason) => decide(origin, id, 'reject', {reason});
export const search = (origin, query) => http(origin, '/api/search?' + query);
export const searchCity = async (origin, extra = '') => (await search(origin, 'city=bnei-brak' + extra)).json().results;
export async function queue(origin) {
  const response = await admin(origin)('/api/admin/review');
  assert.equal(response.status, 200, 'GET /api/admin/review as an admin: ' + response.text.slice(0, 120));
  return response.json().items;
}

export const NINE = ['category', 'cityName', 'hours', 'id', 'illustration', 'name', 'neighborhood', 'phone', 'status'];

// ---------- the database file (read only, the three tables the spec names) ----------

export function rows(dbFile, sql, ...params) {
  assert.ok(dbFile && existsSync(dbFile), 'the SQLite file named by dbFile / DIRECTORY_DB_FILE exists');
  let db;
  try {
    db = new DatabaseSync(dbFile, {readOnly: true});
    return db.prepare(sql).all(...params);
  } catch (error) {
    assert.fail('reading the database: ' + error.message);
  } finally {
    db?.close();
  }
}
export const outbox = (dbFile, where = '1=1', ...params) =>
  rows(dbFile, 'SELECT * FROM notification_outbox WHERE ' + where + ' ORDER BY id', ...params);
export const captured = dbFile => rows(dbFile, 'SELECT * FROM captured_notifications ORDER BY id');
export const migrations = dbFile => rows(dbFile, 'SELECT version FROM schema_migrations ORDER BY version');

export async function until(check, what, ms = 8000) {
  const deadline = Date.now() + ms;
  let last;
  do {
    try { last = await check(); if (last) return last; } catch (error) { if (!(error instanceof assert.AssertionError)) throw error; }
    await sleep(25);
  } while (Date.now() < deadline);
  assert.fail('Timed out waiting for ' + what);
}

// ---------- starting the app ----------

export async function startApp(options) {
  const {createDirectoryApp} = await import(pathToFileURL(join(root, 'server/dist/server/src/directory-app.js')).href);
  const app = await createDirectoryApp(options);
  await app.listen(0, '127.0.0.1');
  const origin = 'http://127.0.0.1:' + app.getHttpServer().address().port;
  return {app, origin};
}

/** Runs `test(ctx)` against a fresh in-process app, file database and fixed clock, then cleans up. */
export async function withApp(settings, test) {
  const {at = T0, options = {}, db = true} = typeof settings === 'function' ? {} : settings;
  test = typeof settings === 'function' ? settings : test;
  const dir = await mkdtemp(join(tmpdir(), 'lm-acceptance-'));
  const directoryFile = join(dir, 'directory.json');
  const dbFile = db ? join(dir, 'listings.sqlite') : undefined;
  const clock = makeClock(at);
  const output = captureOutput();
  let started;
  try {
    const replaceDirectory = async value => {
      await writeFile(directoryFile + '.next', typeof value === 'string' ? value : JSON.stringify(value));
      await rename(directoryFile + '.next', directoryFile);
    };
    await replaceDirectory(snapshot());
    started = await startApp({directoryFile, dbFile, admins: ADMINS, now: clock.now, dispatchIntervalMs: 0, ...options});
    const ctx = {...started, dir, dbFile, directoryFile, clock, output, replaceDirectory,
      admin: admin(started.origin), api: (path, o) => http(started.origin, path, o)};
    return await test(ctx);
  } finally {
    try { await started?.app.close(); } finally {
      output.stop();
      await rm(dir, {recursive: true, force: true});
    }
  }
}

export const lines = ctx => ctx.output.lines.filter(line => /delivery failed/.test(line));

// ---------- the browser ----------

export async function ready(locator, label = String(locator), ms = 6000) {
  const deadline = Date.now() + ms;
  do {
    const first = locator.first();
    if (await first.count() && await first.isVisible()) return first;
    await sleep(40);
  } while (Date.now() < deadline);
  assert.fail('Expected a visible element: ' + label);
}

export async function newPage(browser, {width = 320, height = 800, timezoneId} = {}) {
  const context = await browser.newContext({viewport: {width, height}, locale: 'he-IL', ...(timezoneId ? {timezoneId} : {})});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  return {page, context};
}

/** Opens a page and asserts the server answered the HTML shell (a 404 JSON page is a product failure, not a harness one). */
export async function open(page, origin, path) {
  const response = await page.goto(origin + path);
  assert.equal(response?.status(), 200, 'GET ' + path + ' answers the HTML shell');
  assert.match(response.headers()['content-type'] ?? '', /text\/html/, 'GET ' + path + ' is HTML');
  return response;
}

export async function fillRegistration(page, fields, {offset, image} = {}) {
  const field = async (label, action) => { const control = await ready(page.getByLabel(label, {exact: true}), 'field ' + label); return action(control); };
  await field('שם העסק', c => c.fill(fields.name));
  await field('קטגוריה', c => c.selectOption(fields.category));
  await field('עיר', c => c.selectOption(fields.city));
  await field('שכונה', c => c.fill(fields.neighborhood));
  await field('טלפון העסק', c => c.fill(fields.phone));
  await field('טלפון לעדכונים בוואטסאפ', c => c.fill(fields.submitterPhone));
  await field('שעת פתיחה', c => c.fill(fields.opens));
  await field('שעת סגירה', c => c.fill(fields.closes));
  if (offset) await field('סגירה בערב שבת', c => c.selectOption({label: offset + ' דקות לפני השקיעה'}));
  if (image) {
    const input = page.getByLabel('תמונה (אופציונלי)', {exact: true});
    assert.equal(await input.count(), 1, 'the optional image field is attached');
    await input.setInputFiles({name: image.filename ?? 'photo.jpg', mimeType: image.type, buffer: image.bytes});
  }
}

export async function submitRegistration(page) {
  await (await ready(page.getByRole('button', {name: 'שליחה לבדיקה'}), 'submit button')).click();
}

export async function signIn(page, origin, token = TOKEN) {
  await open(page, origin, '/admin/review');
  await (await ready(page.getByLabel('קוד גישה'), 'access code field')).fill(token);
  await (await ready(page.getByRole('button', {name: 'כניסה'}), 'sign-in button')).click();
}

export const rowButton = (page, name) => page.getByRole('button').filter({hasText: name});

export async function chooseCity(page, id = 'bnei-brak') {
  const deadline = Date.now() + 6000;
  while (!(await page.locator('select option[value="' + id + '"]').count()) && Date.now() < deadline) await sleep(40);
  assert.ok(await page.locator('select option[value="' + id + '"]').count(), 'the city select offers ' + id);
  await page.locator('select').selectOption(id);
}

export const sha256 = text => createHash('sha256').update(text).digest('hex');

// ---------- a spawned server (node server/dist/server/src/main.js) ----------

export async function spawnServer(env, cwd) {
  const {spawn} = await import('node:child_process');
  const child = spawn(process.execPath, [join(root, 'server/dist/server/src/main.js')], {
    cwd, stdio: ['ignore', 'pipe', 'pipe'], env: Object.fromEntries(
      Object.entries({...process.env, PORT: '0', ...env}).filter(([, value]) => value !== undefined)),
  });
  const server = {child, stdout: '', stderr: '', get output() { return server.stdout + server.stderr; }};
  child.stdout.on('data', chunk => { server.stdout += chunk; });
  child.stderr.on('data', chunk => { server.stderr += chunk; });
  const exited = new Promise(resolve => child.once('exit', code => resolve(code)));
  server.exited = exited;
  server.stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    const result = await Promise.race([exited, sleep(5000).then(() => 'timeout')]);
    if (result === 'timeout') { child.kill('SIGKILL'); await exited; }
  };
  try {
    const deadline = Date.now() + 15000;
    let match;
    while (!(match = server.output.match(/http:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0|\[::\]|\[::1\]):[1-9]\d*/)) && Date.now() < deadline) {
      if (child.exitCode !== null) assert.fail('the server exited with code ' + child.exitCode + ': ' + server.output.slice(0, 300));
      await sleep(40);
    }
    assert.ok(match, 'the server printed its URL: ' + server.output.slice(0, 300));
    server.origin = match[0].replace(/0\.0\.0\.0|\[::\]|\[::1\]/, '127.0.0.1');
    return server;
  } catch (error) {
    await server.stop();
    throw error;
  }
}
