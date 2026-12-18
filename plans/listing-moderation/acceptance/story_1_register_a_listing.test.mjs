import assert from 'node:assert/strict';
import {
  PHONE, WHATSAPP, valid, withApp, http, register, mustRegister, queue, outbox, fillRegistration,
  submitRegistration, ready, newPage, open, until,
} from './lib.mjs';
import {
  makeJpeg, makePng, MAX_IMAGE_BYTES, GIF, WEBP, EXECUTABLE, TEXT, metadataLeft, isJpeg, isPng,
} from './images.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const imageOf = (bytes, type = 'image/jpeg', filename = 'photo.jpg') => ({bytes, type, filename});
const countOutbox = ctx => outbox(ctx.dbFile).length;

// ---------- reg-form-mobile-rtl ----------

const LABELS = ['שם העסק', 'קטגוריה', 'עיר', 'שכונה', 'טלפון העסק', 'טלפון לעדכונים בוואטסאפ',
  'שעת פתיחה', 'שעת סגירה', 'סגירה בערב שבת', 'תמונה (אופציונלי)'];

// Requirement: reg-form-mobile-rtl At 320px width GET /register renders a Hebrew form with dir="rtl" on the html element and on the form, labelled fields for business name, category, city, neighborhood, business phone, WhatsApp phone, opening time, closing time, Erev Shabbat offset and an optional image, a submit button, every interactive element at least 44 by 44 CSS px, a computed base font of at least 16px, no horizontal page overflow even when the root font size is doubled, and no physical left or right property in any stylesheet rule whose selector contains the lm- class prefix.
test('reg-form-mobile-rtl', 'GET /register at 320px renders the RTL Hebrew form with labelled fields and a submit button', async ctx => {
  await withApp(async app => {
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/register');
      await ready(page.getByRole('form', {name: 'רישום עסק'}), 'form named רישום עסק');
      await ready(page.getByRole('heading', {name: 'רישום עסק'}), 'heading רישום עסק');
      assert.equal(await page.locator('html').getAttribute('dir'), 'rtl', 'html dir="rtl"');
      assert.equal(await page.locator('form').first().getAttribute('dir'), 'rtl', 'form dir="rtl"');
      for (const label of LABELS.slice(0, -1)) await ready(page.getByLabel(label, {exact: true}), 'labelled field ' + label);
      assert.equal(await page.getByLabel(LABELS.at(-1), {exact: true}).count(), 1, 'labelled optional image field');
      await ready(page.getByRole('button', {name: 'שליחה לבדיקה'}), 'submit button');
      const city = page.getByLabel('עיר', {exact: true});
      await until(async () => (await city.locator('option').count()) === 3, 'the city options from /api/cities');
      assert.deepEqual(await city.locator('option').allTextContents(), ['בחירת עיר', 'בני ברק', 'ירושלים']);
      const category = page.getByLabel('קטגוריה', {exact: true});
      assert.deepEqual(await category.locator('option').allTextContents(), ['אוכל', 'אופנה', 'מקצוע', 'בית', 'חינוך']);
      assert.deepEqual(await category.locator('option').evaluateAll(o => o.map(x => x.value)),
        ['food', 'fashion', 'professionals', 'home-services', 'education']);
      const offset = page.getByLabel('סגירה בערב שבת', {exact: true});
      assert.deepEqual(await offset.locator('option').allTextContents(),
        ['40 דקות לפני השקיעה', '60 דקות לפני השקיעה', '90 דקות לפני השקיעה']);
      assert.equal(await offset.locator('option:checked').textContent(), '60 דקות לפני השקיעה');
    } finally { await context.close(); }
  });
});

// reg-form-mobile-rtl: another test of the Requirement line of reg-form-mobile-rtl in spec.md, as quoted above
test('reg-form-mobile-rtl', 'every interactive element is at least 44x44, the base font is at least 16px and nothing overflows sideways, also with a doubled root font size', async ctx => {
  await withApp(async app => {
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/register');
      await ready(page.getByRole('form', {name: 'רישום עסק'}), 'form named רישום עסק');
      const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=hidden]), select, textarea, button, a[href], [role=button]')]
        .filter(el => { const box = el.getBoundingClientRect(); return (box.width > 2 || box.height > 2) && getComputedStyle(el).visibility !== 'hidden'; })
        .map(el => ({tag: el.tagName + (el.type ? ':' + el.type : ''), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height}))
        .filter(box => box.w < 44 || box.h < 44));
      assert.deepEqual(small, [], 'interactive elements smaller than 44x44');
      const count = await page.locator('input:not([type=hidden]), select, textarea, button').count();
      assert.ok(count >= 11, 'the form has its controls (' + count + ')');
      assert.ok(await page.locator('body').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16), 'base font >= 16px');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'no horizontal overflow at 320px');
      const doubled = await page.evaluate(() => {
        const root = document.documentElement;
        root.style.fontSize = parseFloat(getComputedStyle(root).fontSize) * 2 + 'px';
        return {scroll: root.scrollWidth, client: root.clientWidth, body: document.body.scrollWidth};
      });
      assert.ok(doubled.scroll <= 320 && doubled.body <= 320, 'no horizontal overflow with the root font size doubled: ' + JSON.stringify(doubled));
    } finally { await context.close(); }
  });
});

// reg-form-mobile-rtl: another test of the Requirement line of reg-form-mobile-rtl in spec.md, as quoted above
test('reg-form-mobile-rtl', 'no stylesheet rule whose selector contains lm- uses a physical left or right property', async ctx => {
  await withApp(async app => {
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/register');
      await ready(page.getByRole('form', {name: 'רישום עסק'}), 'form named רישום עסק');
      const physical = /(?:^|[;{\s])(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left[\w-]*|border-right[\w-]*|border-(?:top|bottom)-(?:left|right)-radius|scroll-margin-(?:left|right)|scroll-padding-(?:left|right)|overflow-(?:left|right))\s*:|(?:text-align|float|clear)\s*:\s*(?:left|right)\b/i;
      const found = await page.evaluate(source => {
        const regex = new RegExp(source, 'i');
        const bad = [];
        const visit = rules => {
          for (const rule of rules) {
            if (rule.cssRules && !rule.selectorText) visit(rule.cssRules);
            else if (rule.selectorText?.includes('lm-')) {
              if (regex.test(rule.cssText)) bad.push(rule.cssText);
              if (rule.cssRules) visit(rule.cssRules);
            }
          }
        };
        for (const sheet of document.styleSheets) { try { visit(sheet.cssRules); } catch { /* cross-origin sheet */ } }
        return bad;
      }, physical.source);
      assert.deepEqual(found, [], 'rules with lm- selectors and physical properties');
      assert.ok(await page.locator('[class*="lm-"]').count() > 0, 'the page uses lm- classes');
    } finally { await context.close(); }
  });
});

// ---------- reg-creates-pending ----------

// Requirement: reg-creates-pending Submitting a valid Hebrew form in Chromium shows the Hebrew success message, POST /api/listings answers 201 with {id,status:"pending"}, and GET /api/admin/listings/:id for the returned id answers status pending with the submitted name, category, city, neighborhood, opens, closes and fridayOffsetMinutes (60 when not chosen) and with phone and submitterPhone normalized to E.164.
test('reg-creates-pending', 'submitting the Hebrew form in Chromium shows the success message and stores a pending listing', async ctx => {
  await withApp(async app => {
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/register');
      await fillRegistration(page, valid);
      const posted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/listings' && r.request().method() === 'POST', {timeout: 8000});
      posted.catch(() => {});
      await submitRegistration(page);
      const response = await posted.catch(() => assert.fail('the form never sent POST /api/listings'));
      assert.equal(response.status(), 201);
      const body = await response.json();
      assert.deepEqual(Object.keys(body).sort(), ['id', 'status']);
      assert.equal(body.status, 'pending');
      await ready(page.getByText('העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.'), 'success message');
      const detail = await app.admin('/api/admin/listings/' + body.id);
      assert.equal(detail.status, 200);
      const listing = detail.json();
      assert.equal(listing.status, 'pending');
      assert.deepEqual({
        name: listing.name, category: listing.category, city: listing.city, neighborhood: listing.neighborhood,
        opens: listing.opens, closes: listing.closes, fridayOffsetMinutes: listing.fridayOffsetMinutes,
        phone: listing.phone, submitterPhone: listing.submitterPhone,
      }, {
        name: valid.name, category: 'food', city: 'bnei-brak', neighborhood: valid.neighborhood,
        opens: '08:00', closes: '22:00', fridayOffsetMinutes: 60, phone: PHONE, submitterPhone: WHATSAPP,
      });
    } finally { await context.close(); }
  });
});

// reg-creates-pending: another test of the Requirement line of reg-creates-pending in spec.md, as quoted above
test('reg-creates-pending', 'a chosen Erev Shabbat offset of 40 or 90 is stored, and 60 is the default', async () => {
  await withApp(async app => {
    for (const [offset, expected] of [[40, 40], [90, 90], [60, 60], [undefined, 60]]) {
      const id = await mustRegister(app.origin, {...valid, name: 'עסק ' + offset, fridayOffsetMinutes: offset});
      assert.equal((await app.admin('/api/admin/listings/' + id)).json().fridayOffsetMinutes, expected, String(offset));
    }
  });
});

// reg-creates-pending: another test of the Requirement line of reg-creates-pending in spec.md, as quoted above
test('reg-creates-pending', 'phones are normalized to E.164 at the documented boundaries', async () => {
  await withApp(async app => {
    const cases = [
      ['0501234567', '+972501234567'], ['021234567', '+97221234567'], ['+1234567', '+1234567'],
      ['+123456789012345', '+123456789012345'], ['050 123-4567', '+972501234567'], ['(02) 123-4567', '+97221234567'],
    ];
    for (const [input, expected] of cases) {
      const id = await mustRegister(app.origin, {...valid, phone: input, submitterPhone: input});
      const listing = (await app.admin('/api/admin/listings/' + id)).json();
      assert.equal(listing.phone, expected, 'phone ' + input);
      assert.equal(listing.submitterPhone, expected, 'submitterPhone ' + input);
    }
  });
});

// reg-creates-pending: another test of the Requirement line of reg-creates-pending in spec.md, as quoted above
// Edge case: `directory.json` unreadable during registration or detail | 503 `directory_unavailable`, as search does today
test('reg-creates-pending', 'a registration while directory.json is unreadable answers 503 directory_unavailable and stores nothing', async () => {
  await withApp(async app => {
    await mustRegister(app.origin);
    const before = countOutbox(app);
    await app.replaceDirectory('{"cities":');
    const response = await register(app.origin);
    assert.equal(response.status, 503);
    assert.deepEqual(response.json(), {error: 'directory_unavailable'});
    assert.equal(countOutbox(app), before);
  });
});

// ---------- reg-server-validation ----------

const badFields = [
  ['name', {name: ''}], ['name', {name: undefined}], ['name', {name: 'א'.repeat(101)}], ['name', {name: 'עסק\u0007רע'}],
  ['category', {category: 'unknown'}], ['category', {category: undefined}],
  ['city', {city: 'nowhere'}], ['city', {city: undefined}],
  ['neighborhood', {neighborhood: ''}], ['neighborhood', {neighborhood: 'ש'.repeat(61)}], ['neighborhood', {neighborhood: undefined}],
  ['phone', {phone: undefined}], ['phone', {phone: 'abc'}], ['phone', {phone: '02123456'}], ['phone', {phone: '05012345678'}],
  ['phone', {phone: '+123456'}], ['phone', {phone: '+1234567890123456'}], ['phone', {phone: '1234567'}], ['phone', {phone: '050-123-000a'}],
  ['submitterPhone', {submitterPhone: undefined}], ['submitterPhone', {submitterPhone: 'not a phone'}], ['submitterPhone', {submitterPhone: '+123456'}],
  ['opens', {opens: undefined}], ['opens', {opens: '25:00'}],
  ['closes', {closes: undefined}], ['closes', {closes: '12:60'}],
  ['fridayOffsetMinutes', {fridayOffsetMinutes: 50}], ['fridayOffsetMinutes', {fridayOffsetMinutes: 'soon'}],
];

// Requirement: reg-server-validation POST /api/listings with a missing or invalid name, category, city, neighborhood, phone, WhatsApp phone, hours (opening not before closing) or offset answers 400 {error:"invalid_registration",fields} naming each bad field, leaves the admin queue and the notification_outbox row count unchanged (nothing stored, no notification queued), even when the client form is bypassed.
// Edge case: Form bypassed, fields missing or invalid | 400 `invalid_registration` with `fields`, nothing stored, no intent. City not in the current `/api/cities` | 400 `invalid_registration` with `fields.city`
test('reg-server-validation', 'every missing or invalid field answers 400 invalid_registration naming that field, and nothing is stored', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק קיים'});
    const queueBefore = (await queue(app.origin)).length;
    const outboxBefore = countOutbox(app);
    for (const [field, change] of badFields) {
      const response = await register(app.origin, {...valid, ...change});
      const label = field + ' ' + JSON.stringify(change);
      assert.equal(response.status, 400, label);
      const body = response.json();
      assert.equal(body.error, 'invalid_registration', label);
      assert.ok(['required', 'invalid'].includes(body.fields?.[field]), label + ' is named in fields: ' + response.text);
      const allowed = ['opens', 'closes'].includes(field) ? ['opens', 'closes'] : [field];
      assert.ok(Object.keys(body.fields).every(key => allowed.includes(key)), label + ' names only the bad field: ' + response.text);
    }
    assert.equal((await queue(app.origin)).length, queueBefore, 'queue unchanged');
    assert.equal(countOutbox(app), outboxBefore, 'notification_outbox unchanged');
  });
});

// reg-server-validation: another test of the Requirement line of reg-server-validation in spec.md, as quoted above
test('reg-server-validation', 'opening time not before closing time is rejected naming the hours', async () => {
  await withApp(async app => {
    for (const hours of [{opens: '22:00', closes: '08:00'}, {opens: '09:00', closes: '09:00'}]) {
      const response = await register(app.origin, {...valid, ...hours});
      assert.equal(response.status, 400, JSON.stringify(hours));
      const body = response.json();
      assert.equal(body.error, 'invalid_registration');
      assert.ok(body.fields.opens || body.fields.closes, 'opens or closes is named: ' + response.text);
    }
    assert.equal((await queue(app.origin)).length, 0);
    assert.equal(countOutbox(app), 0);
  });
});

// reg-server-validation: another test of the Requirement line of reg-server-validation in spec.md, as quoted above
test('reg-server-validation', 'several bad fields are all named in one answer', async () => {
  await withApp(async app => {
    const response = await register(app.origin, {...valid, name: '', city: 'nowhere', phone: 'abc', fridayOffsetMinutes: 7});
    assert.equal(response.status, 400);
    const body = response.json();
    assert.equal(body.error, 'invalid_registration');
    assert.deepEqual(Object.keys(body.fields).sort(), ['city', 'fridayOffsetMinutes', 'name', 'phone']);
    assert.equal(countOutbox(app), 0);
  });
});

// ---------- reg-image-validation ----------

const outcome = async (app, image, fields = valid) => {
  const queueBefore = (await queue(app.origin)).length;
  const outboxBefore = countOutbox(app);
  const response = await register(app.origin, fields, image);
  return {response, unchanged: async () => {
    assert.equal((await queue(app.origin)).length, queueBefore, 'queue unchanged');
    assert.equal(countOutbox(app), outboxBefore, 'notification_outbox unchanged');
  }};
};

// Requirement: reg-image-validation The image is optional; JPEG and PNG files up to 2 MiB are accepted; GIF, WebP, executable or text bytes sent under an image name or content type, and bytes whose signature disagrees with the declared type, answer 415 {error:"unsupported_image"}; 2 MiB plus one byte answers 413 {error:"image_too_large"}; every rejection leaves the admin queue and the notification_outbox row count unchanged and the browser form shows the Hebrew image error.
test('reg-image-validation', 'the image is optional; JPEG and PNG up to exactly 2 MiB are accepted and served back with their sniffed type', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'בלי תמונה'});
    const cases = [
      ['jpeg', imageOf(makeJpeg()), 'image/jpeg', isJpeg], ['png', imageOf(makePng(), 'image/png', 'photo.png'), 'image/png', isPng],
      ['jpeg 2 MiB', imageOf(makeJpeg({size: MAX_IMAGE_BYTES})), 'image/jpeg', isJpeg],
      ['png 2 MiB', imageOf(makePng({size: MAX_IMAGE_BYTES}), 'image/png', 'photo.png'), 'image/png', isPng],
    ];
    for (const [label, image, type, decodes] of cases) {
      const id = await mustRegister(app.origin, {...valid, name: 'עם ' + label}, image);
      const stored = await app.admin('/api/admin/listings/' + id + '/image');
      assert.equal(stored.status, 200, label);
      assert.equal(stored.headers.get('content-type'), type, label);
      assert.ok(decodes(stored.buf), label + ' is still a whole image');
    }
  });
});

// reg-image-validation: another test of the Requirement line of reg-image-validation in spec.md, as quoted above
// Edge case: Image is GIF, WebP, `.exe`, or bytes disagree with declared type | 415 `unsupported_image`, nothing stored
test('reg-image-validation', 'GIF, WebP, executable and text bytes answer 415 unsupported_image and store nothing', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק קיים'});
    const cases = [
      ['gif as image/gif', imageOf(GIF, 'image/gif', 'photo.gif')], ['gif as image/jpeg', imageOf(GIF, 'image/jpeg', 'photo.jpg')],
      ['webp as image/webp', imageOf(WEBP, 'image/webp', 'photo.webp')], ['webp as image/png', imageOf(WEBP, 'image/png', 'photo.png')],
      ['executable named .exe', imageOf(EXECUTABLE, 'application/octet-stream', 'run.exe')],
      ['executable as image/png', imageOf(EXECUTABLE, 'image/png', 'photo.png')],
      ['text as image/jpeg', imageOf(TEXT, 'image/jpeg', 'photo.jpg')], ['text as text/plain', imageOf(TEXT, 'text/plain', 'notes.txt')],
      ['png bytes declared image/jpeg', imageOf(makePng(), 'image/jpeg', 'photo.jpg')],
      ['jpeg bytes declared image/png', imageOf(makeJpeg(), 'image/png', 'photo.png')],
    ];
    for (const [label, image] of cases) {
      const {response, unchanged} = await outcome(app, image);
      assert.equal(response.status, 415, label);
      assert.deepEqual(response.json(), {error: 'unsupported_image'}, label);
      await unchanged();
    }
  });
});

// reg-image-validation: another test of the Requirement line of reg-image-validation in spec.md, as quoted above
// Edge case: Image is 2 MiB plus one byte | 413 `image_too_large`, nothing stored
test('reg-image-validation', 'an image of 2 MiB plus one byte answers 413 image_too_large and stores nothing', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק קיים'});
    for (const [label, image] of [
      ['jpeg', imageOf(makeJpeg({size: MAX_IMAGE_BYTES + 1}))],
      ['png', imageOf(makePng({size: MAX_IMAGE_BYTES + 1}), 'image/png', 'photo.png')],
    ]) {
      assert.equal(image.bytes.length, 2097153);
      const {response, unchanged} = await outcome(app, image);
      assert.equal(response.status, 413, label);
      assert.deepEqual(response.json(), {error: 'image_too_large'}, label);
      await unchanged();
    }
  });
});

// reg-image-validation: another test of the Requirement line of reg-image-validation in spec.md, as quoted above
test('reg-image-validation', 'the browser form shows the Hebrew image error for a wrong type and for a file that is too large', async ctx => {
  await withApp(async app => {
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/register');
      for (const [image, message] of [
        [imageOf(GIF, 'image/gif', 'photo.gif'), 'אפשר להעלות רק תמונות JPEG או PNG'],
        [imageOf(makeJpeg({size: MAX_IMAGE_BYTES + 1})), 'התמונה גדולה מדי. הגודל המרבי הוא 2MB'],
      ]) {
        await page.reload();
        await fillRegistration(page, valid, {image});
        await submitRegistration(page);
        await ready(page.getByText(message, {exact: true}), 'image error ' + message);
      }
      assert.equal((await queue(app.origin)).length, 0, 'nothing was stored');
      assert.equal(countOutbox(app), 0);
    } finally { await context.close(); }
  });
});

// ---------- reg-image-privacy ----------

// Requirement: reg-image-privacy The JPEG or PNG returned by GET /api/admin/listings/:id/image (the stored copy) and, once the listing is approved, by GET /api/listings/:id/image carries no EXIF, XMP, comment or text metadata (a synthetic JPEG with GPS EXIF comes back without it), is served with the sniffed Content-Type and X-Content-Type-Options nosniff, and an image is retrievable without admin credentials only after its listing is approved.
// Edge case: JPEG carries GPS EXIF | stored and served without any metadata
test('reg-image-privacy', 'the stored copy of a JPEG with GPS EXIF, XMP and a comment comes back without any of it, with the sniffed type and nosniff', async () => {
  await withApp(async app => {
    const original = makeJpeg({metadata: true});
    assert.ok(metadataLeft(original).length > 0, 'the fixture really carries metadata');
    const id = await mustRegister(app.origin, valid, imageOf(original));
    const stored = await app.admin('/api/admin/listings/' + id + '/image');
    assert.equal(stored.status, 200);
    assert.equal(stored.headers.get('content-type'), 'image/jpeg');
    assert.equal(stored.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(metadataLeft(stored.buf), []);
    assert.ok(isJpeg(stored.buf), 'still a whole JPEG');
  });
});

// reg-image-privacy: another test of the Requirement line of reg-image-privacy in spec.md, as quoted above
test('reg-image-privacy', 'the stored copy of a PNG with text chunks and eXIf comes back without them', async () => {
  await withApp(async app => {
    const original = makePng({metadata: true});
    assert.ok(metadataLeft(original).length > 0);
    const id = await mustRegister(app.origin, valid, imageOf(original, 'image/png', 'photo.png'));
    const stored = await app.admin('/api/admin/listings/' + id + '/image');
    assert.equal(stored.status, 200);
    assert.equal(stored.headers.get('content-type'), 'image/png');
    assert.equal(stored.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(metadataLeft(stored.buf), []);
    assert.ok(isPng(stored.buf), 'still a whole PNG');
  });
});

// reg-image-privacy: another test of the Requirement line of reg-image-privacy in spec.md, as quoted above
test('reg-image-privacy', 'the public image is unavailable without credentials until approval, then served clean with nosniff', async () => {
  await withApp(async app => {
    const jpegId = await mustRegister(app.origin, {...valid, name: 'עם ג׳פג'}, imageOf(makeJpeg({metadata: true})));
    const pngId = await mustRegister(app.origin, {...valid, name: 'עם פנג'}, imageOf(makePng({metadata: true}), 'image/png', 'photo.png'));
    for (const id of [jpegId, pngId]) {
      const hidden = await http(app.origin, '/api/listings/' + id + '/image');
      assert.equal(hidden.status, 404, 'pending image is private');
      assert.deepEqual(hidden.json(), {error: 'not_found'});
    }
    for (const [id, type] of [[jpegId, 'image/jpeg'], [pngId, 'image/png']]) {
      assert.equal((await app.admin('/api/admin/listings/' + id + '/approve', {method: 'POST'})).status, 200);
      const shown = await http(app.origin, '/api/listings/' + id + '/image');
      assert.equal(shown.status, 200, 'approved image is public');
      assert.equal(shown.headers.get('content-type'), type);
      assert.equal(shown.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(metadataLeft(shown.buf), []);
    }
  });
});

