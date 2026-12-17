import assert from 'node:assert/strict';
import {snapshot} from './fixture.mjs';

async function request(origin, path, expected = 200) {
  const response = await fetch(origin + path, {signal: AbortSignal.timeout(5000)});
  if (response.status === 500) throw new Error('Directory route returned HTTP 500');
  assert.equal(response.status, expected, path);
  assert.match(response.headers.get('cache-control') ?? '', /\bno-store\b/i, path);
  return response.json();
}

// City is required. Supplied category, keyword and Open Now filters intersect.
export async function filteredSearch({withApp}) {
  await withApp({now:() => new Date('2026-06-10T09:00:00Z')}, async origin => {
    const search = (query, status) => request(origin, '/api/search?' + query, status);
    const {results} = await search('city=bnei-brak&category=food&q=%20aTlAs%20&openNow=true');
    assert.deepEqual(results, [{
      id:'atlas-bakery', name:'מאפיית Atlas', category:'food', neighborhood:'מרכז',
      cityName:'בני ברק', phone:'+15550100101', illustration:'food', status:'open',
      hours:{opens:'08:00', closes:'22:00', fridayClosingAvailable:null},
    }]);
    assert.deepEqual((await search('city=jerusalem&category=food&q=Atlas')).results.map(x => x.id),
      ['atlas-jerusalem']);
    assert.deepEqual(await search('city=bnei-brak&category=fashion&q=Atlas'), {results:[]});
    assert.deepEqual((await search('city=bnei-brak&openNow=false')).results.map(x => x.id),
      ['atlas-bakery','button-studio','noon-deli']);
    assert.deepEqual((await search('city=bnei-brak&q='+encodeURIComponent('מזרח'))).results.map(x => x.id),
      ['noon-deli']);
    for (const query of [
      '', 'city=', 'city=unknown', 'city=%FF', 'city=bnei-brak&city=bnei-brak',
      ...['category=', 'category=unknown', 'category=food&category=fashion', 'q=',
        'q=%20', 'q=%00', 'q=%GG', 'q='+ 'a'.repeat(101), 'q=a&q=b',
        'openNow=', 'openNow=yes', 'openNow=true&openNow=false', 'unexpected=true',
      ].map(filter => 'city=bnei-brak&'+filter),
    ]) {
      assert.deepEqual(await search(query, 400), {error:'invalid_search'}, query);
    }
  });
}

// Server time is resolved once per request in Asia/Jerusalem.
export async function israelHours({withApp}) {
  const {GeoLocation,Zmanim} = await import('@hebcal/core');
  let instant;
  let calls = 0;
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    await withApp({now:() => {calls++; return instant;}}, async origin => {
      async function get(city, id, date) {
        instant = new Date(date);
        const before = calls;
        const {results} = await request(origin, '/api/search?city='+city);
        assert.equal(calls-before, 1, 'clock reads per search request');
        const listing = results.find(row => row.id === id);
        assert.ok(listing, id);
        return listing;
      }
      for (const [month,day] of [[6,12],[1,9]]) {
        for (const [id,offset,city] of [
          ['atlas-bakery',60,snapshot().cities[0]],
          ['button-studio',40,snapshot().cities[0]],
          ['atlas-jerusalem',90,snapshot().cities[1]],
        ]) {
          const location = new GeoLocation(city.name,city.latitude,city.longitude,0,'Asia/Jerusalem');
          const sunset = new Zmanim(location,new Date(Date.UTC(2026,month-1,day,12))).sunset();
          const cutoff = sunset.getTime()-offset*60_000;
          assert.equal((await get(city.id,id,cutoff-1000)).status,'open',id);
          const listing = await get(city.id,id,cutoff);
          assert.equal(listing.status,'closed',id);
          assert.equal(listing.hours.fridayClosingAvailable,true,id);
        }
      }
      for (const [date,status] of [
        ['2026-06-12T09:59:59Z','open'], ['2026-06-12T10:00:00Z','closed'],
        ['2026-06-12T04:59:59Z','closed'], ['2026-06-12T05:00:00Z','open'],
      ]) assert.equal((await get('bnei-brak','noon-deli',date)).status,status,date);
      const localFriday = await get('bnei-brak','atlas-bakery','2026-06-11T22:30:00Z');
      assert.equal(localFriday.hours.fridayClosingAvailable,true);
      assert.equal(localFriday.status,'closed');
    });
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
  for (const sunset of [() => new Date(NaN), () => {throw new Error('test sunset failure');}]) {
    await withApp({now:() => new Date('2026-06-12T09:00:00Z'),sunset}, async origin => {
      const path = '/api/search?city=bnei-brak&category=food&q=Atlas';
      const {results} = await request(origin,path);
      assert.equal(results.length,1);
      assert.equal(results[0].status,'unavailable');
      assert.deepEqual(results[0].hours,{opens:'08:00',closes:'22:00',fridayClosingAvailable:false});
      assert.deepEqual(await request(origin,path+'&openNow=true'),{results:[]});
    });
  }
}

// Replace an isolated fixture with a valid file adding a city and approved listing.
export async function cityDataReload({origin,replace,page,chooseCity,ready}) {
  const expected = ({id,name}) => ({id,name});
  assert.deepEqual(await request(origin,'/api/cities'),{cities:snapshot().cities.map(expected)});
  await page.goto(origin);
  await ready(page.locator('select option[value="bnei-brak"]'));
  await replace(snapshot(true));
  assert.deepEqual(await request(origin,'/api/cities'),{cities:snapshot(true).cities.map(expected)});
  const path = '/api/search?city=modiin';
  const {results} = await request(origin,path);
  assert.deepEqual(results.map(x => x.id),['modiin-bakery']);
  await page.reload();
  await chooseCity(page,'modiin');
  await ready(page.getByText('מאפיית מודיעין',{exact:true}));
  const invalid = snapshot(true);
  invalid.cities[2].latitude = 91;
  for (const content of [invalid,'{"cities":']) {
    await replace(content);
    for (const route of ['/api/cities',path]) {
      assert.deepEqual(await request(origin,route,503),{error:'directory_unavailable'});
    }
  }
}
