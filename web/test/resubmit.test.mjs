import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

// These tests need the built server and pages: `npm test` and `npm run test:web` build them first.
const appPath = new URL('../../server/dist/server/src/directory-app.js', import.meta.url);
const fixture = new URL('../../server/data/directory.json', import.meta.url);
const TOKEN = 'k7Qp2vXw9sLm4Zt8Rb3Yc6Nd1Hf5Jg0A';
const REASON = 'התמונה לא ברורה, אנא צלמו שוב: ' + 'ארוך'.repeat(40);
const title = 'תיקון ושליחה מחדש';
const invalidLink = 'הקישור אינו תקף. אולי כבר שלחתם תיקון, או שיש הודעה חדשה יותר עם קישור אחר.';
const success = 'העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const listing = {
  name: 'מאפיית דוגמה', category: 'education', city: 'jerusalem', neighborhood: 'גאולה', phone: '+972501230001',
  submitterPhone: '+972501230002', opens: '08:30', closes: '21:00', fridayOffsetMinutes: '90',
};
const labels = {
  name: 'שם העסק', category: 'קטגוריה', city: 'עיר', neighborhood: 'שכונה', phone: 'טלפון העסק',
  submitterPhone: 'טלפון לעדכונים בוואטסאפ', opens: 'שעת פתיחה', closes: 'שעת סגירה', fridayOffsetMinutes: 'סגירה בערב שבת',
};

/** The real server with the built pages, and a phone that is 320 px wide. */
async function start(t) {
  const { createDirectoryApp } = await import(appPath);
  const dir = await mkdtemp(join(tmpdir(), 'resubmit-web-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const directoryFile = join(dir, 'directory.json');
  await writeFile(directoryFile, await readFile(fixture));
  const app = await createDirectoryApp({
    directoryFile, dbFile, dispatchIntervalMs: 20, admins: 'reviewer:' + createHash('sha256').update(TOKEN).digest('hex'),
  });
  let browser;
  // The browser closes first: a connection that it opened and never used would keep the server from closing.
  t.after(async () => {
    await browser?.close();
    await app.close();
  });
  const received = [];
  app.getHttpServer().on('request', request => received.push([request.url, request.headers.referer].join(' ')));
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const page = await context.newPage();

  const messages = () => {
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try {
      return db.prepare('SELECT body FROM captured_notifications ORDER BY outbox_id').all().map(row => row.body);
    } finally {
      db.close();
    }
  };
  const admin = (path, body) => fetch(`${origin}/api/admin${path}`, {
    method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  }).then(response => response.json());
  /** Registers and rejects a listing, and gives the link from the captured message. */
  async function rejected(fields = {}, image = png) {
    const body = new FormData();
    for (const [key, value] of Object.entries({ ...listing, ...fields })) body.append(key, value);
    if (image) body.append('image', new Blob([image], { type: 'image/png' }), 'photo.png');
    const { id } = await (await fetch(`${origin}/api/listings`, { method: 'POST', body })).json();
    const before = messages().filter(message => message.includes('לא אושר')).length;
    await admin(`/listings/${id}/reject`, { reason: REASON });
    for (let tries = 0; tries < 200; tries += 1) {
      const link = messages().filter(message => message.includes('לא אושר'))[before]?.split('\n').at(-1).split(': ').at(-1);
      if (link) return { id, link };
      await new Promise(done => setTimeout(done, 25));
    }
    assert.fail('no rejection message was captured');
  }
  return { origin, page, received, admin, rejected, directoryFile };
}

const field = (page, name) => page.getByLabel(labels[name], { exact: true });
const submit = page => page.getByRole('button', { name: 'שליחה לבדיקה' }).click();
const formOf = page => page.getByRole('form', { name: title });

test('the link opens the filled form, takes a correction and then stops working', async (t) => {
  const { origin, page, received, admin, rejected } = await start(t);
  const { id, link } = await rejected();
  const code = link.split('#')[1];
  assert.match(link, new RegExp(`^${origin}/resubmit#[0-9a-f]{64}$`));

  await page.goto(link);
  await page.getByRole('heading', { name: title, level: 1 }).waitFor();
  await formOf(page).waitFor();
  const reason = page.getByRole('region', { name: 'סיבת הדחייה' });
  await reason.getByRole('heading', { name: 'סיבת הדחייה' }).waitFor();
  assert.ok((await reason.innerText()).includes(REASON));
  const place = async locator => (await locator.boundingBox()).y;
  assert.ok(await place(reason) < await place(formOf(page)), 'the reason stands above the form');
  for (const [name, value] of Object.entries(listing)) assert.equal(await field(page, name).inputValue(), value, name);
  assert.equal(await field(page, 'city').locator('option:checked').textContent(), 'ירושלים');
  const image = page.getByRole('img', { name: 'תמונת העסק' });
  await image.waitFor();
  assert.equal(await image.evaluate(async element => { await element.decode(); return element.naturalWidth; }), 1);

  const controls = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')].map(element => {
    const { width, height } = element.getBoundingClientRect();
    return { tag: element.outerHTML.slice(0, 80), width, height, name: element.labels?.[0]?.textContent || element.textContent };
  }));
  assert.equal(controls.length, 12);
  assert.deepEqual(controls.filter(control => control.width < 44 || control.height < 44 || !control.name.trim()), []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));

  await field(page, 'name').fill('מאפיית התיקון');
  await field(page, 'city').selectOption('bnei-brak');
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal(await page.locator('form').count(), 0);
  assert.equal(await page.getByText(REASON).count(), 0);
  const detail = await admin(`/listings/${id}`);
  assert.deepEqual([detail.status, detail.name, detail.city, detail.neighborhood, detail.hasImage], ['pending', 'מאפיית התיקון', 'bnei-brak', 'גאולה', true]);

  // Once in the same tab, where the browser loads nothing, and once as a new page.
  for (const open of [() => page.goto(link), () => page.reload()]) {
    await open();
    await page.getByRole('alert').filter({ hasText: invalidLink }).waitFor();
    assert.equal(await page.getByRole('alert').textContent(), invalidLink);
    assert.equal(await page.getByRole('status').textContent(), '');
    assert.equal(await page.locator('form').count(), 0);
  }
  assert.ok(received.some(line => line.startsWith('/resubmit ')) && received.some(line => line.startsWith('/api/resubmit/image ')));
  assert.deepEqual(received.filter(line => line.includes(code)), [], 'the code is in no address and no referrer');
});

test('the owner can remove the image, or replace it', async (t) => {
  const { page, admin, rejected } = await start(t);
  const removed = await rejected();
  await page.goto(removed.link);
  await page.getByRole('checkbox', { name: 'הסרת התמונה הנוכחית' }).check();
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal((await admin(`/listings/${removed.id}`)).hasImage, false);

  // The second link is opened in the same tab, so only the part after the # changes.
  const added = await rejected({ name: 'עסק שני' }, null);
  await page.goto(added.link);
  await formOf(page).waitFor();
  assert.equal(await field(page, 'name').inputValue(), 'עסק שני');
  assert.equal(await page.getByRole('status').textContent(), '');
  assert.equal(await page.getByRole('img').count(), 0);
  assert.equal(await page.getByRole('checkbox').count(), 0);
  const upload = page.getByLabel('תמונה (אופציונלי)', { exact: true });
  await upload.setInputFiles({ name: 'photo.gif', mimeType: 'image/gif', buffer: Buffer.alloc(10) });
  await submit(page);
  await page.getByRole('alert').filter({ hasText: 'אפשר להעלות רק תמונות JPEG או PNG' }).waitFor();
  await upload.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: png });
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal((await admin(`/listings/${added.id}`)).hasImage, true);
});

test('the city is filled in when the list of cities is slow, and is asked for when it is no longer there', async (t) => {
  const { page, admin, rejected, directoryFile } = await start(t);
  const { id, link } = await rejected();
  await page.route('**/api/cities', async route => {
    await page.waitForTimeout(500);
    await route.continue();
  });
  await page.goto(link);
  await formOf(page).waitFor();
  assert.equal(await field(page, 'city').inputValue(), 'jerusalem');
  await page.unroute('**/api/cities');

  const directory = JSON.parse(await readFile(directoryFile, 'utf8'));
  directory.cities = directory.cities.filter(city => city.id !== 'jerusalem');
  directory.listings = directory.listings.filter(entry => entry.city !== 'jerusalem');
  await writeFile(directoryFile + '.next', JSON.stringify(directory));
  await rename(directoryFile + '.next', directoryFile);
  await page.reload();
  await formOf(page).waitFor();
  assert.equal(await field(page, 'city').inputValue(), '');
  await submit(page);
  await page.getByRole('alert').filter({ hasText: 'יש למלא שדה זה' }).waitFor();
  await field(page, 'city').selectOption('bnei-brak');
  await submit(page);
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  assert.equal((await admin(`/listings/${id}`)).city, 'bnei-brak');
});

test('a link that does not work, or stops working, says so, and a failed request can be tried again', async (t) => {
  const { origin, page, admin, rejected } = await start(t);
  const alert = text => page.getByRole('alert').filter({ hasText: text }).waitFor();
  for (const hash of ['', '#', '#made-up', '#' + 'א'.repeat(64), '#' + '0'.repeat(64)]) {
    await page.goto('about:blank');
    await page.goto(`${origin}/resubmit${hash}`);
    await alert(invalidLink);
    assert.equal(await page.locator('form').count(), 0, hash);
  }

  const { id, link } = await rejected();
  await page.route('**/api/resubmit', route => route.abort());
  await page.goto(link);
  await alert('לא הצלחנו לטעון את הנתונים. נסו שוב');
  await page.unroute('**/api/resubmit');
  await page.getByRole('button', { name: 'ניסיון חוזר' }).click();
  await formOf(page).waitFor();

  await page.route('**/api/resubmit', route => route.abort());
  await field(page, 'name').fill('שם חדש');
  await submit(page);
  await alert('לא הצלחנו לשלוח את הרישום. נסו שוב');
  assert.equal(await field(page, 'name').inputValue(), 'שם חדש', 'the form keeps what was typed');
  await page.unroute('**/api/resubmit');

  // The owner has the same link open twice and uses it in the other tab first.
  const other = await page.context().newPage();
  await other.goto(link);
  await submit(other);
  await other.getByRole('status').filter({ hasText: success }).waitFor();
  await submit(page);
  await alert(invalidLink);
  assert.equal(await page.locator('form').count(), 0);
  assert.equal((await admin(`/listings/${id}`)).name, listing.name);
});

test('the page has no horizontal overflow at double text size and uses only logical properties', async (t) => {
  const { page, rejected } = await start(t);
  await page.goto((await rejected()).link);
  await page.getByRole('img', { name: 'תמונת העסק' }).waitFor();
  const { overflow, classes, physical } = await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
    const rules = list => [...list].flatMap(rule => rule.cssRules && !rule.selectorText ? rules(rule.cssRules) : [rule]);
    return {
      overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      classes: [...document.querySelectorAll('[class]')].flatMap(element => [...element.classList]),
      physical: [...document.styleSheets].flatMap(sheet => rules(sheet.cssRules)).filter(rule => rule.selectorText?.includes('lm-'))
        .map(rule => rule.cssText).filter(css => /(?:left|right)(?:-[\w-]+)?\s*:|:\s*(?:left|right)\b/.test(css)),
    };
  });
  assert.ok(overflow <= 320, String(overflow));
  assert.deepEqual(classes.filter(name => !name.startsWith('lm-')), []);
  assert.deepEqual(physical, []);
});
