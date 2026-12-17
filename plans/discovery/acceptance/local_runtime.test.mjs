import assert from 'node:assert/strict';

// Starting the build binds loopback, serves the page and its API on one origin,
// exposes no credentials or raw JSON data file, and produces no external requests.
export async function localRuntime({origin,page,chooseCity,ready}) {
  assert.equal(new URL(origin).hostname,'127.0.0.1');
  const requests = [];
  page.on('request',request => requests.push(request.url()));
  const shell = await page.goto(origin);
  assert.equal(shell.status(),200);
  const html = await shell.text();
  assert.doesNotMatch(html,/atlas-bakery|DIRECTORY_FILE|SUPABASE_SERVICE_ROLE/);
  assert.equal(await page.locator('html').getAttribute('lang'),'he');
  assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
  const api = await page.request.get(origin+'/api/cities');
  assert.equal(api.status(),200);
  assert.ok(Array.isArray((await api.json()).cities));
  for (const path of ['/server/data/directory.json','/data/directory.json','/directory.json']) {
    const result = await page.request.get(origin+path);
    if (result.status() === 500) throw new Error('HTTP 500 probing '+path);
    assert.doesNotMatch(await result.text(),/atlas-pending|fridayOffsetMinutes/);
  }
  await chooseCity(page,'bnei-brak');
  await ready(page.getByText('מאפיית Atlas',{exact:true}));
  assert.ok(requests.every(url => new URL(url).origin === origin),requests.join(', '));
}
