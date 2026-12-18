import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const pagePath = fileURLToPath(new URL('../src/pages/Register.tsx', import.meta.url));
const cities = { cities: [{ id: 'bnei-brak', name: 'בני ברק' }, { id: 'jerusalem', name: 'ירושלים' }] };
const required = 'יש למלא שדה זה';
const invalid = 'הערך אינו תקין';
const success = 'העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.';
const failure = 'לא הצלחנו לשלוח את הרישום. נסו שוב';
const typeMessage = 'אפשר להעלות רק תמונות JPEG או PNG';
const sizeMessage = 'התמונה גדולה מדי. הגודל המרבי הוא 2MB';
const values = {
  'שם העסק': 'מאפיית דוגמה', 'שכונה': 'מרכז', 'טלפון העסק': '050-123-0001',
  'טלפון לעדכונים בוואטסאפ': '0501230002', 'שעת פתיחה': '08:00', 'שעת סגירה': '22:00',
};

async function openRegister(t, { post } = {}) {
  assert.ok(existsSync(pagePath), 'module exists');
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-register-', import.meta.url)));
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
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  const requests = [];
  page.on('request', request => requests.push(request));
  const posts = [];
  await page.route('**/api/cities', route => route.fulfill({ json: cities }));
  await page.route('**/api/listings', route => {
    posts.push(route.request());
    return post ? route.fulfill(post) : route.fulfill({ status: 201, json: { id: 'abc', status: 'pending' } });
  });
  await page.goto(origin + 'register');
  await page.getByRole('form', { name: 'רישום עסק' }).waitFor();
  await page.getByRole('combobox', { name: 'עיר', exact: true }).locator('option').nth(2).waitFor({ state: 'attached' });
  return { origin, page, requests, posts };
}

async function fill(page, overrides = {}) {
  for (const [label, value] of Object.entries({ ...values, ...overrides })) {
    if (value !== null) await page.getByLabel(label, { exact: true }).fill(value);
  }
  await page.getByLabel('עיר', { exact: true }).selectOption('bnei-brak');
}

const submit = page => page.getByRole('button', { name: 'שליחה לבדיקה' }).click();
const upload = (page, name, mimeType, size) => page.getByLabel('תמונה (אופציונלי)', { exact: true })
  .setInputFiles({ name, mimeType, buffer: Buffer.alloc(size, 1) });

test('register form is Hebrew RTL, labelled, 44px and 16px at 320px', async (t) => {
  const { page } = await openRegister(t);
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('form').first().getAttribute('dir'), 'rtl');
  await page.getByRole('heading', { name: 'רישום עסק' }).waitFor();
  for (const label of ['שם העסק', 'קטגוריה', 'עיר', 'שכונה', 'טלפון העסק', 'טלפון לעדכונים בוואטסאפ',
    'שעת פתיחה', 'שעת סגירה', 'סגירה בערב שבת', 'תמונה (אופציונלי)']) {
    assert.equal(await page.getByLabel(label, { exact: true }).count(), 1, label);
  }
  assert.deepEqual(await page.getByLabel('עיר', { exact: true }).locator('option').allTextContents(), ['בחירת עיר', 'בני ברק', 'ירושלים']);
  assert.deepEqual(await page.getByLabel('קטגוריה', { exact: true }).locator('option').allTextContents(), ['אוכל', 'אופנה', 'מקצוע', 'בית', 'חינוך']);
  const offset = page.getByLabel('סגירה בערב שבת', { exact: true });
  assert.deepEqual(await offset.locator('option').allTextContents(),
    ['40 דקות לפני השקיעה', '60 דקות לפני השקיעה', '90 דקות לפני השקיעה']);
  assert.equal(await offset.locator('option:checked').textContent(), '60 דקות לפני השקיעה');
  assert.equal(await page.getByLabel('תמונה (אופציונלי)', { exact: true }).getAttribute('accept'), 'image/jpeg,image/png');
  const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    .filter(box => box.w < 44 || box.h < 44));
  assert.deepEqual(small, []);
  assert.ok(await page.locator('body').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));
  const focus = page.getByLabel('שם העסק', { exact: true });
  await focus.focus();
  assert.equal(await focus.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
});

test('register form has no horizontal overflow when the root font size doubles', async (t) => {
  const { page } = await openRegister(t);
  const doubled = await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
    return { scroll: document.documentElement.scrollWidth, body: document.body.scrollWidth };
  });
  assert.ok(doubled.scroll <= 320 && doubled.body <= 320, JSON.stringify(doubled));
});

test('register form uses only logical properties in lm- rules', async (t) => {
  const { page } = await openRegister(t);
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

test('register form shows inline Hebrew errors and the server field errors', async (t) => {
  const { page, posts } = await openRegister(t, {
    post: { status: 400, json: { error: 'invalid_registration', fields: { name: 'invalid', neighborhood: 'required' } } },
  });
  await submit(page);
  const alerts = page.getByRole('alert').filter({ hasText: required });
  assert.equal(await alerts.count(), 7);
  const name = page.getByLabel('שם העסק', { exact: true });
  assert.equal(await name.getAttribute('aria-invalid'), 'true');
  const describedBy = await name.getAttribute('aria-describedby');
  assert.equal(await page.locator('#' + describedBy).textContent(), required);
  assert.equal(posts.length, 0, 'nothing is sent while the form is invalid');

  await fill(page, { 'טלפון העסק': 'abc' });
  await submit(page);
  assert.equal(await page.getByRole('alert').count(), 1);
  assert.equal(await page.getByRole('alert').textContent(), invalid);
  assert.equal(await page.getByLabel('טלפון העסק', { exact: true }).getAttribute('aria-invalid'), 'true');
  assert.equal(posts.length, 0);

  await fill(page);
  await submit(page);
  await page.getByRole('alert').filter({ hasText: invalid }).waitFor();
  assert.equal(posts.length, 1);
  assert.equal(await page.getByLabel('שם העסק', { exact: true }).getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#' + await page.getByLabel('שכונה', { exact: true }).getAttribute('aria-describedby')).textContent(), required);
  assert.equal(await page.getByRole('alert').count(), 2);
});

test('register form shows the Hebrew image type and size errors', async (t) => {
  const { page, posts } = await openRegister(t);
  await fill(page);
  await upload(page, 'photo.gif', 'image/gif', 100);
  await submit(page);
  await page.getByRole('alert').filter({ hasText: typeMessage }).waitFor();
  const image = page.getByLabel('תמונה (אופציונלי)', { exact: true });
  assert.equal(await image.getAttribute('aria-invalid'), 'true');
  await upload(page, 'big.jpg', 'image/jpeg', 2 * 1024 * 1024 + 1);
  await submit(page);
  await page.getByRole('alert').filter({ hasText: sizeMessage }).waitFor();
  assert.equal(await page.getByRole('alert').count(), 1);
  assert.equal(posts.length, 0, 'a bad image is never uploaded');
});

test('register form submits multipart and shows the Hebrew success message', async (t) => {
  const { origin, page, requests, posts } = await openRegister(t);
  await fill(page);
  await page.getByLabel('סגירה בערב שבת', { exact: true }).selectOption({ label: '90 דקות לפני השקיעה' });
  await upload(page, 'photo.png', 'image/png', 2 * 1024 * 1024);
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal(posts.length, 1);
  const post = posts[0];
  assert.equal(post.method(), 'POST');
  assert.match(post.headers()['content-type'], /^multipart\/form-data; boundary=/);
  const body = post.postDataBuffer().toString('latin1');
  for (const field of ['name', 'category', 'city', 'neighborhood', 'phone', 'submitterPhone', 'opens', 'closes', 'fridayOffsetMinutes']) {
    assert.ok(body.includes(`name="${field}"`), field);
  }
  assert.ok(body.includes('name="image"; filename="photo.png"'));
  assert.ok(body.includes('\r\n\r\n90\r\n'), 'the chosen offset is sent');
  assert.equal(await page.getByLabel('שם העסק', { exact: true }).inputValue(), '');
  assert.equal(await page.getByLabel('סגירה בערב שבת', { exact: true }).inputValue(), '60');
  assert.equal(await page.getByRole('alert').count(), 0);
  const foreign = requests.filter(request => !request.url().startsWith(origin) && !request.url().startsWith('data:'));
  assert.deepEqual(foreign.map(request => request.url()), []);

  await fill(page);
  await page.unroute('**/api/listings');
  await page.route('**/api/listings', route => route.abort());
  await submit(page);
  await page.getByRole('alert').filter({ hasText: failure }).waitFor();
  assert.equal(await page.getByRole('status').filter({ hasText: success }).count(), 0, 'success clears on a new submission');
  assert.equal(await page.getByLabel('שם העסק', { exact: true }).inputValue(), values['שם העסק'], 'the form keeps its values on failure');
});
