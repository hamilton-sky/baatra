import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDirectoryApp } from '../../server/dist/server/src/directory-app.js';

const ADMIN = 'resubmit-browser-admin-token-0123456789';
const success = 'העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.';
const badLink = 'הקישור אינו תקף או שכבר נעשה בו שימוש';
const loadFailure = 'לא הצלחנו לטעון את הרישום. נסו שוב';
const sendFailure = 'לא הצלחנו לשלוח את הרישום. נסו שוב';
const reason = 'חסרה כתובת מלאה\nהתמונה <b>לא</b> ברורה ' + 'א'.repeat(120);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAOklEQVR4AayNwQkAMAgDgyu5U53JztSd2ldE+tCPwiGEC5GjeisEzYVgy5FhLwQG/x8UfBsynGonHgAAAP//5AwARQAAAAZJREFUAwA2kh2Z6wrncQAAAABJRU5ErkJggg==', 'base64');
const sent = {
  name: 'סטודיו דוגמה', category: 'fashion', city: 'jerusalem', neighborhood: 'גאולה', phone: '+972501230001',
  submitterPhone: '+972501230002', opens: '08:30', closes: '21:15', fridayOffsetMinutes: '90',
};
const labels = {
  name: 'שם העסק', category: 'קטגוריה', city: 'עיר', neighborhood: 'שכונה', phone: 'טלפון העסק',
  submitterPhone: 'טלפון לעדכונים בוואטסאפ', opens: 'שעת פתיחה', closes: 'שעת סגירה', fridayOffsetMinutes: 'סגירה בערב שבת',
};

/** The built app with a real store, and a page at 320 px. */
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'resubmit-web-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const app = await createDirectoryApp({
    directoryFile: resolve('server/data/directory.json'), dbFile, dispatchIntervalMs: 20,
    admins: 'reviewer:' + createHash('sha256').update(ADMIN).digest('hex'),
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const admin = async (path, body) => (await fetch(origin + '/api/admin/' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { authorization: 'Bearer ' + ADMIN, 'content-type': 'application/json' },
  })).json();
  const reader = new DatabaseSync(dbFile, { readOnly: true });
  t.after(() => reader.close());

  /** Registers and rejects a listing, and returns its id and the token from the captured message. */
  async function rejected({ image = true, fields = sent } = {}) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    if (image) form.append('image', new Blob([png], { type: 'image/png' }), 'photo.png');
    const { id } = await (await fetch(origin + '/api/listings', { method: 'POST', body: form })).json();
    await admin(`listings/${id}/reject`, { reason });
    const message = reader.prepare(`SELECT c.body FROM captured_notifications c JOIN notification_outbox o ON o.id = c.outbox_id
      WHERE o.kind = 'rejected' AND o.listing_id = ?`);
    for (let waited = 0; waited < 5000; waited += 25) {
      const token = /\/resubmit#(\S{43})$/.exec(message.get(id)?.body ?? '')?.[1];
      if (token) return { id, token };
      await new Promise(done => setTimeout(done, 25));
    }
    return assert.fail('the rejection message with its link was not captured');
  }

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  const requests = [];
  page.on('request', request => requests.push(request));
  return { origin, admin, rejected, page, requests, open: token => page.goto(`${origin}/resubmit#${token}`) };
}

const formOf = page => page.locator('form');
const field = (page, name) => page.getByLabel(labels[name], { exact: true });
const submit = page => page.getByRole('button', { name: 'שליחה לבדיקה' }).click();

async function assertPhoneLayout(page) {
  const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    .filter(box => box.w < 44 || box.h < 44));
  assert.deepEqual(small, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'no sideways scroll');
}

test('the resubmit page shows the reason, the filled form and the image, and sends the correction', async (t) => {
  const { admin, rejected, page, requests, open } = await setup(t);
  const { id, token } = await rejected();
  await open(token);
  await formOf(page).waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  const shown = page.getByText(reason, { exact: true });
  assert.equal(await shown.textContent(), reason, 'the reason is shown as text, word for word');
  assert.ok(await shown.isVisible());
  const above = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    return box('.lm-reason').bottom <= box('form').top;
  });
  assert.ok(above, 'the reason is above the form');
  for (const [name, value] of Object.entries(sent)) assert.equal(await field(page, name).inputValue(), value, name);
  const image = page.getByRole('img', { name: 'התמונה הנוכחית' });
  await image.waitFor();
  await page.waitForFunction(() => document.querySelector('form img').naturalWidth === 8);
  await assertPhoneLayout(page);

  await field(page, 'neighborhood').fill('רוממה');
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal(await formOf(page).count(), 0, 'the form is hidden');
  assert.equal(await page.getByRole('alert').count(), 0);
  const listing = await admin('listings/' + id);
  assert.equal(listing.status, 'pending');
  assert.equal(listing.neighborhood, 'רוממה');
  assert.equal(listing.hasImage, true);

  await page.reload();
  await page.getByRole('alert').filter({ hasText: badLink }).waitFor();
  const addresses = requests.map(request => request.url().split('#')[0]);
  assert.ok(addresses.some(address => address.endsWith('/api/resubmit/image')));
  assert.deepEqual(addresses.filter(address => address.includes(token)), [], 'no request address contains the token');
});

test('a missing, wrong or used link shows the Hebrew message and no form', async (t) => {
  const { origin, rejected, page, open } = await setup(t);
  await page.goto(origin + '/resubmit');
  await page.getByRole('alert').filter({ hasText: badLink }).waitFor();
  assert.equal(await formOf(page).count(), 0);
  await assertPhoneLayout(page);

  // Only the part after the # changes here, so the page itself is not loaded again.
  const { token } = await rejected({ image: false });
  await open(token);
  await formOf(page).waitFor();
  assert.equal(await page.getByRole('img').count(), 0, 'a listing without an image shows none');
  await open('A'.repeat(43));
  await page.getByRole('alert').filter({ hasText: badLink }).waitFor();
  assert.equal(await formOf(page).count(), 0);

  await open(token);
  await formOf(page).waitFor();
  const body = new FormData();
  for (const [key, value] of Object.entries(sent)) body.append(key, value);
  assert.equal((await fetch(origin + '/api/resubmit', { method: 'POST', body, headers: { authorization: 'Bearer ' + token } })).status, 200);
  await submit(page);
  await page.getByRole('alert').filter({ hasText: badLink }).waitFor();
  assert.equal(await formOf(page).count(), 0, 'a link used elsewhere meanwhile');
});

test('a failed load can be retried, and a failed send keeps what was typed', async (t) => {
  const { rejected, page, open } = await setup(t);
  const { token } = await rejected();
  const unavailable = route => route.fulfill({ status: 503, json: { error: 'directory_unavailable' } });
  for (const path of ['**/api/resubmit', '**/api/cities']) {
    await page.route(path, unavailable);
    await open(token);
    await page.reload();
    await page.getByRole('alert').filter({ hasText: loadFailure }).waitFor();
    assert.equal(await formOf(page).count(), 0);
    await assertPhoneLayout(page);
    await page.unroute(path);
    await page.getByRole('button', { name: 'ניסיון חוזר' }).click();
    await formOf(page).waitFor();
  }

  await field(page, 'name').fill('שם מתוקן');
  await page.route('**/api/resubmit', unavailable);
  await submit(page);
  await page.getByRole('alert').filter({ hasText: sendFailure }).waitFor();
  assert.equal(await field(page, 'name').inputValue(), 'שם מתוקן');
  await page.unroute('**/api/resubmit');

  await page.route('**/api/resubmit', route => route.fulfill({
    status: 400, json: { error: 'invalid_registration', fields: { phone: 'invalid' } },
  }));
  await submit(page);
  await page.getByRole('alert').filter({ hasText: 'הערך אינו תקין' }).waitFor();
  assert.equal(await field(page, 'phone').getAttribute('aria-invalid'), 'true');
  assert.equal(await field(page, 'name').inputValue(), 'שם מתוקן');
  await page.unroute('**/api/resubmit');

  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
});

test('an image that cannot be shown says so and leaves the form usable', async (t) => {
  const { rejected, page, open } = await setup(t);
  const { token } = await rejected();
  await page.route('**/api/resubmit/image', route => route.abort());
  await open(token);
  await page.getByRole('alert').filter({ hasText: 'לא הצלחנו להציג את התמונה הנוכחית' }).waitFor();
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
});
