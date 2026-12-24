import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const pagePath = fileURLToPath(new URL('../src/pages/Admin.tsx', import.meta.url));
const TOKEN = 'k7Qp2vXw9sLm4Zt8Rb3Yc6Nd1Hf5Jg0A';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const unauthorized = 'יש להזין קוד גישה';
const forbidden = 'אין הרשאה';

const item = (id, name, createdAt, extra = {}) => ({
  id, name, category: 'food', cityName: 'בני ברק', createdAt, hasImage: false, ...extra,
});
const detailOf = queueItem => ({
  ...queueItem, city: 'bnei-brak', neighborhood: 'מרכז העיר', phone: '+972501230001', submitterPhone: '+972501230002',
  opens: '08:00', closes: '22:00', fridayOffsetMinutes: 90, status: 'pending', rejectionReason: null,
  updatedAt: queueItem.createdAt, imageUrl: queueItem.hasImage ? `/api/admin/listings/${queueItem.id}/image` : null,
});

/** A stand in for the admin routes: 401 without a bearer header, 403 for a wrong token, 401 for the token "expired". */
function adminApi(page, queue, { conflict = [] } = {}) {
  const state = { queue: [...queue], calls: [], reviews: 0 };
  return page.route('**/api/admin/**', route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const header = request.headers().authorization;
    state.calls.push({ method: request.method(), pathname, header, body: request.postData() });
    if (!header) return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
    if (header === 'Bearer expired') return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
    if (header !== `Bearer ${TOKEN}`) return route.fulfill({ status: 403, json: { error: 'forbidden' } });
    if (pathname === '/api/admin/review') {
      state.reviews += 1;
      return route.fulfill({ json: { items: state.queue } });
    }
    const match = /^\/api\/admin\/listings\/([^/]+)(?:\/(image|approve|reject))?$/.exec(pathname);
    const found = match && state.queue.find(row => row.id === match[1]);
    if (!found) return route.fulfill({ status: 404, json: { error: 'not_found' } });
    if (match[2] === 'image') return route.fulfill({ contentType: 'image/png', body: png });
    if (!match[2]) return route.fulfill({ json: detailOf(found) });
    state.queue = state.queue.filter(row => row !== found);
    if (conflict.includes(found.id)) return route.fulfill({ status: 409, json: { error: 'not_pending' } });
    return route.fulfill({ json: { id: found.id, status: match[2] === 'approve' ? 'approved' : 'rejected' } });
  }).then(() => state);
}

async function openAdmin(t, { queue = [], timezoneId, viewport = { width: 320, height: 800 }, ...options } = {}) {
  assert.ok(existsSync(pagePath), 'module exists');
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-admin-', import.meta.url)));
  let vite;
  t.after(async () => {
    try {
      await vite?.close();
    } finally {
      await rm(cacheDir, { recursive: true, force: true });
    }
  });
  vite = await createServer({
    cacheDir,
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  await vite.listen();
  const origin = vite.resolvedUrls.local[0];
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport, timezoneId });
  const page = await context.newPage();
  const requests = [];
  const logs = [];
  page.on('request', request => requests.push(request));
  page.on('console', message => logs.push(message.text()));
  page.on('pageerror', error => logs.push(error.message));
  const api = await adminApi(page, queue, options);
  await page.goto(origin + 'admin/review');
  await page.getByLabel('קוד גישה', { exact: true }).waitFor();
  return { origin, page, api, requests, logs };
}

const signIn = async (page, token = TOKEN) => {
  await page.getByLabel('קוד גישה', { exact: true }).fill(token);
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
};
const rowsOf = page => page.getByRole('listitem').getByRole('button');
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('admin page asks for the access code and shows the Hebrew 401 and 403 messages without data', async (t) => {
  const { page, api } = await openAdmin(t, { queue: [item('a1', 'מאפיית דוגמה', '2026-07-01T06:00:00.000Z')] });
  assert.equal(await page.getByLabel('קוד גישה', { exact: true }).getAttribute('type'), 'password');
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: unauthorized }).waitFor();

  await signIn(page, 'expired');
  await page.getByRole('alert').filter({ hasText: unauthorized }).waitFor();
  assert.ok(api.calls.some(call => call.header === 'Bearer expired'));

  await signIn(page, 'not-an-admin');
  await page.getByRole('alert').filter({ hasText: forbidden }).waitFor();
  assert.equal(await page.getByRole('alert').filter({ hasText: unauthorized }).count(), 0);
  assert.equal(await page.getByRole('heading', { name: 'ממתינים לאישור' }).count(), 0);
  assert.equal(await page.getByText('מאפיית דוגמה').count(), 0);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0, 'a refused token is removed');
});

test('admin page lists the queue and opens a listing with every field and the image', async (t) => {
  const queue = [
    item('s1', 'מאפיית קיץ', '2026-07-01T06:00:00.000Z', { hasImage: true }),
    item('w1', 'מאפיית חורף', '2026-01-15T06:00:00.000Z', { category: 'fashion' }),
    item('m1', 'מאפיית לילה', '2026-07-01T21:05:00.000Z', { category: 'education' }),
  ];
  const expected = [
    { id: 's1', label: 'אוכל', time: '09:00', image: true }, { id: 'w1', label: 'אופנה', time: '08:00', image: false },
    { id: 'm1', label: 'חינוך', time: '00:05', image: false },
  ];
  const { page, api } = await openAdmin(t, { queue, timezoneId: 'America/New_York' });
  await signIn(page);
  await page.getByRole('heading', { name: 'ממתינים לאישור' }).waitFor();
  const rows = rowsOf(page);
  await rows.nth(2).waitFor();
  assert.equal(await rows.count(), 3);
  for (const [index, row] of queue.entries()) {
    const { label, time, image } = expected[index];
    const text = (await rows.nth(index).textContent()).replace(/\s+/g, ' ');
    assert.ok(text.startsWith(row.name), text);
    assert.ok(!text.includes('24:'), text);
    const named = page.getByRole('button', { name: new RegExp([row.name, label, 'בני ברק', time].map(escape).join('.*')) });
    assert.equal(await named.count(), 1, `${row.name}: ${text}`);
    assert.equal(await named.getByText('יש תמונה').count(), image ? 1 : 0, text);
  }
  assert.deepEqual((await rows.allTextContents()).map(text => queue.findIndex(row => text.includes(row.name))), [0, 1, 2]);

  await rows.nth(0).click();
  const image = page.getByRole('img', { name: 'תמונת העסק' });
  await image.waitFor();
  assert.match(await image.getAttribute('src'), /^blob:/);
  assert.equal(await image.getAttribute('loading'), 'lazy');
  const detail = page.getByRole('region', { name: 'פרטי הרישום' });
  for (const value of ['מאפיית קיץ', 'אוכל', 'בני ברק', 'מרכז העיר', '+972501230001', '+972501230002', '08:00', '22:00', '90 דקות לפני השקיעה']) {
    assert.ok(await detail.getByText(value).count() > 0, value);
  }
  await page.getByRole('button', { name: 'אישור', exact: true }).waitFor();
  await page.getByRole('button', { name: 'דחייה', exact: true }).waitFor();
  await page.getByLabel('סיבת הדחייה', { exact: true }).waitFor();
  const imageCall = api.calls.find(call => call.pathname === '/api/admin/listings/s1/image');
  assert.equal(imageCall.header, `Bearer ${TOKEN}`, 'the image is fetched with the bearer header');
  assert.equal(await page.evaluate(() => sessionStorage.length), 1);
  assert.equal(await page.evaluate(() => Object.values(sessionStorage)[0]), TOKEN);
});

test('admin page approves and rejects and removes the row from the queue', async (t) => {
  const queue = [
    item('a1', 'עסק אחד', '2026-07-01T06:00:00.000Z'), item('b2', 'עסק שני', '2026-07-01T07:00:00.000Z'),
    item('c3', 'עסק שלישי', '2026-07-01T08:00:00.000Z'),
  ];
  const { page, api } = await openAdmin(t, { queue, conflict: ['c3'] });
  await signIn(page);
  const rows = rowsOf(page);
  await rows.nth(2).waitFor();

  await rows.filter({ hasText: 'עסק אחד' }).click();
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'הרישום אושר' }).waitFor();
  assert.equal(await rows.filter({ hasText: 'עסק אחד' }).count(), 0);
  assert.deepEqual(api.calls.filter(call => call.method === 'POST').map(call => call.pathname), ['/api/admin/listings/a1/approve']);

  await rows.filter({ hasText: 'עסק שני' }).click();
  await page.getByLabel('סיבת הדחייה', { exact: true }).fill('  חסרים פרטי קשר  ');
  await page.getByRole('button', { name: 'דחייה', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'הרישום נדחה' }).waitFor();
  assert.equal(await rows.filter({ hasText: 'עסק שני' }).count(), 0);
  const reject = api.calls.find(call => call.pathname === '/api/admin/listings/b2/reject');
  assert.equal(reject.method, 'POST');
  assert.deepEqual(JSON.parse(reject.body), { reason: 'חסרים פרטי קשר' });

  const reviews = api.reviews;
  await rows.filter({ hasText: 'עסק שלישי' }).click();
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'כבר טופל' }).waitFor();
  await page.getByText('אין רישומים ממתינים', { exact: true }).waitFor();
  assert.ok(api.reviews > reviews, 'a 409 reloads the queue');
  assert.equal(await rows.count(), 0);
});

test('admin page blocks an empty rejection reason in Hebrew', async (t) => {
  const { page, api } = await openAdmin(t, { queue: [item('a1', 'עסק אחד', '2026-07-01T06:00:00.000Z')] });
  await signIn(page);
  await rowsOf(page).first().click();
  const reason = page.getByLabel('סיבת הדחייה', { exact: true });
  const reject = page.getByRole('button', { name: 'דחייה', exact: true });
  await reject.click();
  await page.getByText('יש להזין סיבת דחייה', { exact: true }).waitFor();
  assert.equal(await reason.getAttribute('aria-invalid'), 'true');
  await reason.fill('   ');
  await reject.click();
  await page.getByText('יש להזין סיבת דחייה', { exact: true }).waitFor();
  await page.waitForTimeout(200);
  assert.deepEqual(api.calls.filter(call => call.method === 'POST'), [], 'nothing is sent');
  assert.equal(await rowsOf(page).count(), 1);
});

test('admin page keeps the token out of the DOM and sends it only as a bearer header to same origin api paths', async (t) => {
  const { origin, page, api, requests, logs } = await openAdmin(t, { queue: [item('a1', 'עסק אחד', '2026-07-01T06:00:00.000Z', { hasImage: true })] });
  await signIn(page);
  await rowsOf(page).first().click();
  await page.getByRole('img', { name: 'תמונת העסק' }).waitFor();
  const dom = await page.evaluate(() => ({
    html: document.documentElement.outerHTML,
    values: [...document.querySelectorAll('input, textarea')].map(el => el.value),
    url: location.href,
    cookie: document.cookie,
    local: JSON.stringify({ ...localStorage }),
  }));
  assert.ok(!dom.html.includes(TOKEN));
  assert.deepEqual(dom.values.filter(value => value.includes(TOKEN)), []);
  assert.ok(!dom.url.includes(TOKEN));
  assert.equal(dom.cookie, '');
  assert.equal(dom.local, '{}');
  assert.deepEqual(logs.filter(line => line.includes(TOKEN)), []);
  const carrying = requests.filter(request => request.headers().authorization?.includes(TOKEN));
  assert.ok(carrying.length >= 3, 'queue, detail and image requests carry the token');
  for (const request of carrying) {
    const url = new URL(request.url());
    assert.equal(url.origin + '/', origin);
    assert.ok(url.pathname.startsWith('/api/admin/'), url.pathname);
  }
  assert.deepEqual(requests.filter(request => request.url().includes(TOKEN) || request.postData()?.includes(TOKEN)).map(request => request.url()), []);
  assert.equal(api.calls.every(call => call.header === `Bearer ${TOKEN}`), true);
  const foreign = requests.filter(request => !request.url().startsWith(origin) && !/^(?:data|blob):/.test(request.url()));
  assert.deepEqual(foreign.map(request => request.url()), []);
});

test('admin page renders 200 queue rows in under 3 seconds', async (t) => {
  const queue = Array.from({ length: 200 }, (_, index) => item(`id${index}`, `עסק ${String(index + 1).padStart(3, '0')}`,
    new Date(Date.UTC(2026, 6, 1, 6, index)).toISOString(), { hasImage: true }));
  const { page } = await openAdmin(t, { queue });
  await page.getByLabel('קוד גישה', { exact: true }).fill(TOKEN);
  const button = page.getByRole('button', { name: 'כניסה', exact: true });
  const started = Date.now();
  await button.click();
  await page.getByRole('button', { name: 'עסק 200' }).waitFor();
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 3000, `${elapsed} ms`);
  assert.equal(await rowsOf(page).count(), 200);
});

test('admin page is RTL at 320px with 44px controls and logical properties only', async (t) => {
  const { page } = await openAdmin(t, { queue: [
    item('a1', 'מאפיית דוגמה', '2026-07-01T06:00:00.000Z', { hasImage: true }), item('b2', 'עסק שני', '2026-07-01T07:00:00.000Z'),
  ] });
  const measure = async () => {
    const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
      .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
      .filter(box => box.w < 44 || box.h < 44));
    assert.deepEqual(small, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));
  };
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await measure();
  const code = page.getByLabel('קוד גישה', { exact: true });
  await code.focus();
  assert.equal(await code.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  await signIn(page);
  await rowsOf(page).first().click();
  await page.getByRole('img', { name: 'תמונת העסק' }).waitFor();
  assert.equal(await page.locator('main').getAttribute('dir'), 'rtl');
  await measure();
  assert.ok(await page.locator('body').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
  const classes = await page.evaluate(() => [...document.querySelectorAll('[class]')].flatMap(el => [...el.classList]));
  assert.deepEqual(classes.filter(name => !name.startsWith('lm-')), []);
  const doubled = await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
    return { scroll: document.documentElement.scrollWidth, body: document.body.scrollWidth };
  });
  assert.ok(doubled.scroll <= 320 && doubled.body <= 320, JSON.stringify(doubled));

  const physical = /(?:^|[;{\s])(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left[\w-]*|border-right[\w-]*|border-(?:top|bottom)-(?:left|right)-radius)\s*:|(?:text-align|float|clear)\s*:\s*(?:left|right)\b/i;
  const found = await page.evaluate(source => {
    const regex = new RegExp(source, 'i');
    const bad = [];
    let count = 0;
    const visit = rules => {
      for (const rule of rules) {
        if (rule.cssRules && !rule.selectorText) visit(rule.cssRules);
        else if (rule.selectorText?.includes('lm-')) {
          count += 1;
          if (regex.test(rule.cssText)) bad.push(rule.cssText);
        }
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    return { bad, count };
  }, physical.source);
  assert.ok(found.count > 0, 'lm- rules exist');
  assert.deepEqual(found.bad, []);
});

// This one runs against the real server with the built page, because the server compares the versions.
test('admin page cannot approve a listing that the owner resubmitted after the admin opened it', async (t) => {
  const { createDirectoryApp } = await import(new URL('../../server/dist/server/src/directory-app.js', import.meta.url));
  const dir = await mkdtemp(join(tmpdir(), 'admin-version-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const app = await createDirectoryApp({
    directoryFile: fileURLToPath(new URL('../../server/data/directory.json', import.meta.url)), dbFile, dispatchIntervalMs: 0,
    admins: 'reviewer:' + createHash('sha256').update(TOKEN).digest('hex'),
  });
  let browser;
  // The browser closes first: a connection that it opened and never used would keep the server from closing.
  t.after(async () => {
    await browser?.close();
    await app.close();
  });
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const send = (path, body, bearer) => fetch(origin + path, {
    method: 'POST', body, headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) },
  });
  const form = name => {
    const body = new FormData();
    const fields = { name, category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '0501230001', submitterPhone: '0501230002', opens: '08:00', closes: '22:00' };
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    return body;
  };
  const { id } = await (await send('/api/listings', form('עסק ישן'))).json();

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  await page.goto(origin + '/admin/review');
  await signIn(page);
  await rowsOf(page).filter({ hasText: 'עסק ישן' }).click();
  await page.getByRole('region', { name: 'פרטי הרישום' }).getByText('עסק ישן').waitFor();

  assert.equal((await send(`/api/admin/listings/${id}/reject`, JSON.stringify({ reason: 'חסרים פרטים' }), TOKEN)).status, 200);
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const { token } = db.prepare('SELECT token FROM resubmit_links WHERE listing_id = ?').get(id);
  db.close();
  assert.equal((await send('/api/resubmit', form('עסק מתוקן'), token)).status, 200);

  const answered = page.waitForResponse(`**/api/admin/listings/${id}/approve`);
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  assert.equal((await answered).status(), 409);
  await page.getByRole('alert').filter({ hasText: /^הרישום כבר טופל\. רשימת הממתינים עודכנה$/ }).waitFor();
  await rowsOf(page).filter({ hasText: 'עסק מתוקן' }).waitFor();
  const detail = await (await fetch(`${origin}/api/admin/listings/${id}`, { headers: { authorization: `Bearer ${TOKEN}` } })).json();
  assert.equal(detail.status, 'pending');

  await rowsOf(page).filter({ hasText: 'עסק מתוקן' }).click();
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'הרישום אושר' }).waitFor();
});
