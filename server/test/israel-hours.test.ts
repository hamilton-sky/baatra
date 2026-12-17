import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { GeoLocation, Zmanim } from '@hebcal/core';
import type { SearchResponse } from '../../shared/discovery.js';
import { createDirectoryApp } from '../src/directory-app.js';
import type { DirectoryOptions } from '../src/directory.service.js';

const directoryFile = resolve('server/data/directory.json');

async function listen(t: TestContext, options: DirectoryOptions) {
  const app = await createDirectoryApp(options);
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  return async (query: string) => {
    const response = await fetch(origin + '/api/search?' + query);
    assert.equal(response.status, 200);
    return (await response.json() as SearchResponse).results;
  };
}

test('Israel hours use the civil weekday, seasonal sunset and one clock reading per request', async (t) => {
  const previous = process.env.TZ;
  process.env.TZ = 'Pacific/Kiritimati';
  t.after(() => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  });

  let instant: Date;
  let clockReads = 0;
  const search = await listen(t, { directoryFile, now: () => { clockReads++; return instant; } });
  async function get(city: string, id: string, time: string | number) {
    instant = new Date(time);
    const before = clockReads;
    const rows = await search('city=' + city);
    assert.equal(clockReads - before, 1);
    const listing = rows.find(row => row.id === id);
    assert.ok(listing);
    return listing;
  }

  const bneiBrak = new GeoLocation('Bnei Brak', 32.083, 34.834, 0, 'Asia/Jerusalem');
  const jerusalem = new GeoLocation('Jerusalem', 31.778, 35.235, 0, 'Asia/Jerusalem');
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit',
  });

  for (const date of ['2026-06-12', '2026-01-09']) {
    for (const [city, id, location, offset] of [
      ['bnei-brak', 'button-studio', bneiBrak, 40],
      ['bnei-brak', 'atlas-bakery', bneiBrak, 60],
      ['jerusalem', 'atlas-jerusalem', jerusalem, 90],
    ] as const) {
      // 02:00Z is still the requested Gregorian date in the test host timezone.
      const sunset = new Zmanim(location, new Date(date + 'T02:00:00Z'), false).sunset();
      const cutoff = sunset.getTime() - offset * 60_000;
      assert.equal((await get(city, id, cutoff - 1000)).status, 'open', id);
      const closed = await get(city, id, cutoff);
      assert.equal(closed.status, 'closed', id);
      assert.deepEqual(closed.hours, { opens: '08:00', closes: clock.format(cutoff), fridayClosingAvailable: true });
    }
  }

  for (const [time, status] of [
    ['2026-06-12T04:59:59Z', 'closed'], ['2026-06-12T05:00:00Z', 'open'],
    ['2026-06-12T09:59:59Z', 'open'], ['2026-06-12T10:00:00Z', 'closed'],
  ]) {
    const deli = await get('bnei-brak', 'noon-deli', time);
    assert.equal(deli.status, status, time);
    assert.deepEqual(deli.hours, { opens: '08:00', closes: '13:00', fridayClosingAvailable: true });
  }

  const friday = await get('bnei-brak', 'atlas-bakery', '2026-06-11T22:30:00Z');
  const sunset = new Zmanim(bneiBrak, new Date('2026-06-12T02:00:00Z'), false).sunset();
  assert.equal(friday.status, 'closed');
  assert.equal(friday.hours.closes, clock.format(sunset.getTime() - 60 * 60_000));
  assert.equal(friday.hours.fridayClosingAvailable, true);

  const holiday = await get('bnei-brak', 'atlas-bakery', '2026-04-02T09:00:00Z');
  assert.equal(holiday.status, 'open');
  assert.deepEqual(holiday.hours, { opens: '08:00', closes: '22:00', fridayClosingAvailable: null });
  const weekend = await get('bnei-brak', 'atlas-bakery', '2026-06-13T09:00:00Z');
  assert.equal(weekend.status, 'closed');
  assert.deepEqual(weekend.hours, { opens: null, closes: null, fridayClosingAvailable: null });

  instant = new Date('2026-06-12T10:00:00Z');
  assert.deepEqual((await search('city=bnei-brak&category=food&openNow=true')).map(row => row.id), ['atlas-bakery']);
  assert.deepEqual(await search('city=bnei-brak&q=' + 'a'.repeat(100)), []);
});

test('failed sunset calculation preserves the scheduled hours and excludes unavailable Open Now matches', async (t) => {
  for (const sunset of [
    () => new Date(NaN),
    () => { throw new Error('test sunset calculation failure'); },
  ]) {
    const search = await listen(t, { directoryFile, now: () => new Date('2026-06-12T09:00:00Z'), sunset });
    const query = 'city=bnei-brak&category=food&q=Atlas';
    const [listing] = await search(query + '&openNow=false');
    assert.equal(listing.status, 'unavailable');
    assert.deepEqual(listing.hours, { opens: '08:00', closes: '22:00', fridayClosingAvailable: false });
    assert.deepEqual(await search(query + '&openNow=true'), []);
  }
});

test('search reads the current snapshot and reports controlled failures', async (t) => {
  const temp = await mkdtemp(resolve('server/dist/search-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const file = resolve(temp, 'snapshot.json');
  const app = await createDirectoryApp({ directoryFile: file });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const search = () => fetch(origin + '/api/search?city=modiin');

  const city = { id: 'modiin', name: 'מודיעין', latitude: 31.898, longitude: 35.010 };
  await writeFile(file, JSON.stringify({ cities: [], listings: [] }));
  assert.equal((await search()).status, 400);
  await writeFile(file, JSON.stringify({ cities: [city], listings: [{
    id: 'modiin-bakery', name: 'מאפיית מודיעין', city: city.id, category: 'food',
    neighborhood: 'מרכז', phone: '+15550100107', approval: 'approved', illustration: 'food', hours: {},
  }] }));
  const reloaded = await search();
  assert.equal(reloaded.status, 200);
  assert.equal((await reloaded.json()).results[0].id, 'modiin-bakery');

  for (const broken of ['{', JSON.stringify({ cities: [{ ...city, latitude: 91 }], listings: [] })]) {
    await writeFile(file, broken);
    const response = await search();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'directory_unavailable' });
  }
});
