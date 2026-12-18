import assert from 'node:assert/strict';
import {
  PHONE, valid, withApp, http, mustRegister, approve, search, searchCity, ready, newPage, open, chooseCity,
  sleep, NINE,
} from './lib.mjs';
import {makePng} from './images.mjs';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const png = {bytes: makePng(), type: 'image/png', filename: 'a.png'};
const hm = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
const DETAIL_KEYS = ['category', 'cityName', 'fridayOffsetMinutes', 'hours', 'id', 'imageUrl', 'name', 'neighborhood', 'phone', 'schedule', 'status'];
const FRIDAY = '2026-06-12T07:00:00Z';
const SUNSET = new Date('2026-06-12T16:30:00Z');
const own = {name: 'מאפיית פרטים', opens: '07:30', closes: '21:45', neighborhood: 'צפון'};

const detail = async (app, id) => (await http(app.origin, '/api/listings/' + id));

// Requirement: public-detail GET /api/listings/:id for an approved listing, registered or fixture, returns name, category, city name, neighborhood, phone, today's status and hours, the weekly schedule (exactly the days present in the listing's hours map, ordered 7, 1, 2, 3, 4, 5 and never Saturday: five entries for a fixture listing, whose hours cover days 1 to 5, and six for a registered listing), the per-business Erev Shabbat offset and an image URL (null when there is no image); on a fixed Friday the closing time equals sunset minus that offset; when sunset cannot be computed the static hours are still returned; /listing/:id renders it in Chromium without login.
test('public-detail', 'a fixture listing has its facts, five schedule days 1 to 5, its own offset, and no image', async () => {
  await withApp(async app => {
    const expected = {
      'atlas-bakery': ['מאפיית Atlas', 'food', 'בני ברק', 'מרכז', '+15550100101', 60],
      'button-studio': ['סטודיו כפתור', 'fashion', 'בני ברק', 'מערב', '+15550100102', 40],
      'atlas-jerusalem': ['מאפיית Atlas ירושלים', 'food', 'ירושלים', 'מרכז', '+15550100103', 90],
    };
    for (const [id, [name, category, cityName, neighborhood, phone, offset]] of Object.entries(expected)) {
      const response = await detail(app, id);
      assert.equal(response.status, 200, id);
      assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      const body = response.json();
      for (const key of DETAIL_KEYS) assert.ok(key in body, id + ' has ' + key);
      assert.deepEqual({name: body.name, category: body.category, cityName: body.cityName, neighborhood: body.neighborhood, phone: body.phone,
        fridayOffsetMinutes: body.fridayOffsetMinutes, imageUrl: body.imageUrl},
      {name, category, cityName, neighborhood, phone, fridayOffsetMinutes: offset, imageUrl: null}, id);
      assert.deepEqual(body.schedule, [1, 2, 3, 4, 5].map(day => ({day, opens: '08:00', closes: '22:00'})), id + ' schedule');
      const row = (await search(app.origin, 'city=' + (id === 'atlas-jerusalem' ? 'jerusalem' : 'bnei-brak'))).json().results.find(r => r.id === id);
      assert.deepEqual({status: body.status, hours: body.hours}, {status: row.status, hours: row.hours}, id + ' status and hours equal the search row');
    }
  });
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
test('public-detail', 'a registered approved listing has its facts, six schedule days ordered 7,1,2,3,4,5 and an image URL that serves the image', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, ...own, fridayOffsetMinutes: 90}, png);
    assert.equal((await detail(app, id)).status, 404, 'private before approval');
    assert.equal((await approve(app.origin, id)).status, 200);
    const response = await detail(app, id);
    assert.equal(response.status, 200);
    const body = response.json();
    for (const key of DETAIL_KEYS) assert.ok(key in body, 'has ' + key);
    assert.deepEqual({id: body.id, name: body.name, category: body.category, cityName: body.cityName, neighborhood: body.neighborhood,
      phone: body.phone, fridayOffsetMinutes: body.fridayOffsetMinutes},
    {id, name: own.name, category: 'food', cityName: 'בני ברק', neighborhood: 'צפון', phone: PHONE, fridayOffsetMinutes: 90});
    assert.deepEqual(body.schedule, [7, 1, 2, 3, 4, 5].map(day => ({day, opens: '07:30', closes: '21:45'})), 'schedule, never Saturday');
    assert.equal(typeof body.imageUrl, 'string');
    const image = await http(app.origin, new URL(body.imageUrl, app.origin).pathname);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    const row = (await searchCity(app.origin)).find(r => r.id === id);
    assert.deepEqual({status: body.status, hours: body.hours}, {status: row.status, hours: row.hours});
    assert.equal(body.status, 'open');
    assert.deepEqual(body.hours, {opens: '07:30', closes: '21:45', fridayClosingAvailable: null});
    const plain = await mustRegister(app.origin, {...valid, name: 'בלי תמונה'});
    await approve(app.origin, plain);
    assert.equal((await detail(app, plain)).json().imageUrl, null, 'null when there is no image');
  });
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
test('public-detail', 'on a fixed Friday the closing time is sunset minus the per-business offset, and status flips at that cutoff like search', async () => {
  await withApp({at: FRIDAY, options: {sunset: () => SUNSET}}, async app => {
    const ids = {};
    for (const offset of [40, 60, 90]) {
      ids[offset] = await mustRegister(app.origin, {...valid, ...own, name: 'סגירה ' + offset, fridayOffsetMinutes: offset});
      await approve(app.origin, ids[offset]);
    }
    for (const offset of [40, 60, 90]) {
      const body = (await detail(app, ids[offset])).json();
      assert.deepEqual(body.hours, {opens: '07:30', closes: hm.format(SUNSET.getTime() - offset * 60_000), fridayClosingAvailable: true}, 'offset ' + offset);
      assert.equal(body.status, 'open');
    }
    const studio = (await detail(app, 'button-studio')).json();
    assert.equal(studio.hours.closes, hm.format(SUNSET.getTime() - 40 * 60_000), 'a fixture listing uses its offset too');
    const cutoff = SUNSET.getTime() - 40 * 60_000;
    for (const [at, status] of [[cutoff - 1000, 'open'], [cutoff, 'closed']]) {
      app.clock.set(at);
      const body = (await detail(app, ids[40])).json();
      const row = (await searchCity(app.origin)).find(r => r.id === ids[40]);
      assert.equal(body.status, status, 'detail at ' + new Date(at).toISOString());
      assert.deepEqual({status: body.status, hours: body.hours}, {status: row.status, hours: row.hours}, 'detail equals search');
    }
  });
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
// Edge case: Friday sunset cannot be computed | detail shows static hours, no error
test('public-detail', 'when sunset cannot be computed the static hours are still returned', async () => {
  for (const sunset of [() => { throw new Error('sunset failure'); }, () => new Date(NaN)]) {
    await withApp({at: FRIDAY, options: {sunset}}, async app => {
      const id = await mustRegister(app.origin, {...valid, ...own});
      await approve(app.origin, id);
      const response = await detail(app, id);
      assert.equal(response.status, 200);
      const body = response.json();
      assert.equal(body.hours.opens, '07:30');
      assert.equal(body.hours.closes, '21:45');
      assert.equal(body.hours.fridayClosingAvailable, false);
      const row = (await searchCity(app.origin)).find(r => r.id === id);
      assert.deepEqual({status: body.status, hours: body.hours}, {status: row.status, hours: row.hours});
    });
  }
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
// Edge case: Registered city later removed from `directory.json` | listing is not searchable; detail answers 404. `directory.json` unreadable during registration or detail | 503 `directory_unavailable`
test('public-detail', 'a registered listing whose city is later removed answers 404, and an unreadable directory answers 503', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, ...own});
    await approve(app.origin, id);
    assert.equal((await detail(app, id)).status, 200);
    const reduced = snapshot();
    reduced.cities = reduced.cities.filter(city => city.id !== 'bnei-brak');
    reduced.listings = reduced.listings.filter(listing => listing.city !== 'bnei-brak');
    await app.replaceDirectory(reduced);
    const gone = await detail(app, id);
    assert.equal(gone.status, 404);
    assert.deepEqual(gone.json(), {error: 'not_found'});
    assert.ok(!(await search(app.origin, 'city=bnei-brak')).text.includes(id), 'not searchable');
    await app.replaceDirectory('{"cities":');
    const broken = await detail(app, id);
    assert.equal(broken.status, 503);
    assert.deepEqual(broken.json(), {error: 'directory_unavailable'});
  });
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
test('public-detail', '/listing/:id renders the listing in Chromium without login, in RTL, and shows a Hebrew not-found text otherwise', async ctx => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, ...own, fridayOffsetMinutes: 40}, png);
    const pending = await mustRegister(app.origin, {...valid, name: 'עדיין בבדיקה'});
    await approve(app.origin, id);
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/listing/' + id);
      await ready(page.getByRole('heading', {name: own.name}), 'heading with the business name');
      const call = await ready(page.getByRole('link', {name: 'חיוג'}), 'call link');
      assert.equal(await call.getAttribute('href'), 'tel:' + PHONE);
      await ready(page.locator('bdi[dir="ltr"]').filter({hasText: '07:30–21:45'}), 'hours as 07:30–21:45 in bdi dir=ltr');
      const table = await ready(page.getByRole('table', {name: 'שעות פעילות'}), 'table named שעות פעילות');
      assert.equal(await table.locator('tbody tr, tr').filter({hasText: '07:30'}).count() >= 6, true, 'six schedule rows');
      await ready(page.getByText('סגירה בערב שבת 40 דקות לפני השקיעה'), 'Erev Shabbat text');
      const image = await ready(page.getByRole('img', {name: 'תמונת העסק'}), 'business image');
      for (let tries = 0; tries < 50 && !(await image.evaluate(el => el.complete && el.naturalWidth > 0)); tries++) await sleep(60);
      assert.ok(await image.evaluate(el => el.complete && el.naturalWidth > 0), 'the image loaded');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#root')?.closest('[dir="rtl"]'))), 'page root is RTL');
      for (const missing of ['reg-0000000000000000', pending]) {
        await open(page, app.origin, '/listing/' + missing);
        await ready(page.getByText('העסק לא נמצא'), 'not found text for ' + missing);
      }
      await open(page, app.origin, '/listing/atlas-bakery');
      await ready(page.getByRole('heading', {name: 'מאפיית Atlas'}), 'a fixture listing renders too');
      assert.equal(await page.getByRole('img', {name: 'תמונת העסק'}).count(), 0, 'no image when there is none');
    } finally { await context.close(); }
  });
});

// public-detail: another test of the Requirement line of public-detail in spec.md, as quoted above
test('public-detail', 'opening /listing/:id directly serves the HTML shell while unknown /api paths keep the JSON 404', async () => {
  await withApp(async app => {
    for (const path of ['/listing/atlas-bakery', '/listing/reg-0000000000000000']) {
      const response = await http(app.origin, path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type') ?? '', /text\/html/);
      assert.match(response.text, /id="root"/);
    }
    const unknown = await http(app.origin, '/api/no-such-route');
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get('content-type') ?? '', /json/);
  });
});

// ---------- search-consistency ----------

// Requirement: search-consistency An approved registered listing appears in /api/search with exactly the existing nine result keys, the same id and phone as its detail, and as a card with a tel: link in the visual mode and a row in the economic mode in Chromium; existing fixture results and their order are unchanged.
test('search-consistency', 'an approved listing appears with exactly the nine result keys and the id and phone of its detail; fixture results and order are unchanged', async () => {
  await withApp(async app => {
    const before = await searchCity(app.origin);
    assert.deepEqual(before.map(r => r.id), ['atlas-bakery', 'button-studio', 'noon-deli']);
    const first = await mustRegister(app.origin, {...valid, name: 'ראשון לאישור'});
    const second = await mustRegister(app.origin, {...valid, name: 'שני לאישור', phone: '03-555-0102'});
    assert.deepEqual(await searchCity(app.origin), before, 'pending listings change nothing');
    app.clock.advance(60_000);
    await approve(app.origin, second);
    app.clock.advance(60_000);
    await approve(app.origin, first);
    const after = await searchCity(app.origin);
    assert.deepEqual(after.slice(0, before.length), before, 'fixture results and their order are unchanged');
    assert.deepEqual(after.slice(before.length).map(r => r.id), [second, first], 'registered rows follow, in approval order');
    for (const row of after.slice(before.length)) {
      assert.deepEqual(Object.keys(row).sort(), NAME_KEYS, 'exactly the nine keys');
      const body = (await detail(app, row.id)).json();
      assert.equal(row.id, body.id);
      assert.equal(row.phone, body.phone);
      assert.equal(row.name, body.name);
    }
    assert.deepEqual((await searchCity(app.origin, '&category=fashion')).map(r => r.id), ['button-studio']);
    assert.deepEqual((await searchCity(app.origin, '&category=food&q=' + encodeURIComponent('לאישור'))).map(r => r.id), [second, first]);
  });
});
const NAME_KEYS = [...NINE].sort();

// search-consistency: another test of the Requirement line of search-consistency in spec.md, as quoted above
// Edge case: Search is served while the dispatcher is idle | the injected clock is read exactly once per search
test('search-consistency', 'the injected clock is read exactly once per search, also with registered rows, and not at all while the dispatcher is idle', async () => {
  await withApp({options: {dispatchIntervalMs: 40}}, async app => {
    const started = app.clock.reads;
    await sleep(400);
    assert.equal(app.clock.reads - started, 0, 'an idle dispatcher must not read the clock');
    const before = app.clock.reads;
    await searchCity(app.origin);
    assert.equal(app.clock.reads - before, 1, 'one read for a search on the fixture');
  });
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'שעון'});
    await approve(app.origin, id);
    const before = app.clock.reads;
    assert.equal((await searchCity(app.origin, '&q=' + encodeURIComponent('שעון'))).length, 1);
    assert.equal(app.clock.reads - before, 1, 'one clock read for a search that returns a registered listing');
  });
});

// search-consistency: another test of the Requirement line of search-consistency in spec.md, as quoted above
test('search-consistency', 'in Chromium an approved registered listing is a card with a tel: link in visual mode and a row in economic mode, and fixture results stay', async ctx => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'כרטיס חדש'});
    await approve(app.origin, id);
    const {page, context} = await newPage(ctx.browser, {width: 900, height: 1000});
    try {
      await open(page, app.origin, '/');
      await chooseCity(page, 'bnei-brak');
      await ready(page.getByText('מאפיית Atlas', {exact: true}), 'fixture result');
      await ready(page.getByText('כרטיס חדש', {exact: true}), 'registered result');
      assert.equal(await page.locator('table').count(), 0, 'visual mode has no table');
      const link = page.locator('a[href="tel:' + PHONE + '"]');
      await ready(link, 'tel link');
      const card = page.locator('article,li').filter({has: link}).last();
      assert.ok((await card.innerText()).includes('כרטיס חדש'), 'the card holds the name');
      await (await ready(page.getByRole('button', {name: 'תצוגה חסכונית'}), 'economic mode button')).click();
      const row = await ready(page.getByRole('row').filter({hasText: 'כרטיס חדש'}), 'economic row');
      assert.ok(await row.locator('a[href="tel:' + PHONE + '"]').count() >= 1, 'the row has the tel link');
      await ready(page.getByRole('row').filter({hasText: 'מאפיית Atlas'}), 'fixture row');
    } finally { await context.close(); }
  });
});

