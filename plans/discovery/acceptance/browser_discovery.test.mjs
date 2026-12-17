import assert from 'node:assert/strict';

const api = request => new URL(request.url()).pathname.startsWith('/api/');
const keyword = page => page.getByRole('textbox');
const option = page => page.getByText('פתוח עכשיו',{exact:true});
const compact = page => page.getByRole('button',{name:'תצוגה חסכונית'});
const bakery = page => page.getByText('מאפיית Atlas',{exact:true});
const calls = page => page.getByRole('link',{name:'חיוג'});
const category = (page,name) => page.getByText(name,{exact:true}).first();

async function go({origin,page,chooseCity}) {
  await page.goto(origin);
  await chooseCity(page,'bnei-brak');
}

// The city selector precedes the category and keyword controls, offers no implicit first-city selection, and restores only a valid choice on same-session reload.
export async function cityFirst(ctx) {
  const {page,origin,chooseCity,ready} = ctx;
  const requests = [];
  page.on('request',request => {if (api(request)) requests.push(new URL(request.url()).pathname);});
  await page.goto(origin);
  await ready(page.locator('select option[value="bnei-brak"]'));
  assert.equal(await page.locator('select').inputValue(),'');
  assert.deepEqual(requests,['/api/cities']);
  const selector = await page.locator('select').elementHandle();
  for (const control of [keyword(page),category(page,'אוכל')]) {
    assert.ok(await control.evaluate((el,select) =>
      Boolean(select.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),selector));
  }
  const icons = [];
  for (const name of ['אוכל','אופנה','מקצוע','בית','חינוך']) {
    const label = category(page,name);
    await ready(label);
    icons.push(await label.evaluate(el => {
      const control = el.closest('button,label') ?? el;
      const graphic = control.querySelector('svg,img,[aria-hidden="true"]');
      return graphic?.getAttribute('src') ?? graphic?.innerHTML.trim() ?? null;
    }));
  }
  assert.ok(icons.every(Boolean),'every category has an icon');
  assert.equal(new Set(icons).size,5);
  await chooseCity(page,'bnei-brak');
  await ready(bakery(page));
  await page.reload();
  await ready(bakery(page));
  assert.equal(await page.locator('select').inputValue(),'bnei-brak');
  const stale = ctx.snapshot();
  stale.cities.shift();
  stale.listings = stale.listings.filter(row => row.city !== 'bnei-brak');
  await ctx.replace(stale);
  await page.reload();
  await ready(page.locator('select option[value="jerusalem"]'));
  assert.equal(await page.locator('select').inputValue(),'');
  await ready(page.getByText('בחרו עיר כדי להתחיל בחיפוש',{exact:true}));
}

// Visual is the default, with responsive masonry cards of varying heights, original local storefront illustrations, isolated mixed text, neighborhood, hours, open status and a real tel: link containing a synthetic number.
export async function visualResults(ctx) {
  const {page,ready,origin} = ctx;
  await page.setViewportSize({width:900,height:1000});
  await go(ctx);
  await ready(bakery(page));
  assert.equal(await page.locator('table').count(),0);
  const link = page.locator('a[href="tel:+15550100101"]');
  await ready(link);
  const card = page.locator('article,li').filter({has:link}).last();
  await ready(card.getByText('מרכז',{exact:false}).first());
  await ready(card.getByText(/פתוח|סגור|לא זמין/).first());
  const text = await card.innerText();
  assert.match(text,/\d\d:\d\d|סגור/);
  const isolated = await bakery(page).evaluate(el => {
    for (let parent = el; parent && parent !== document.body; parent = parent.parentElement) {
      if (parent.matches('bdi,[dir="auto"]') || getComputedStyle(parent).unicodeBidi === 'isolate') return true;
    }
    return false;
  });
  assert.ok(isolated,'mixed name is isolated');
  const images = await page.locator('main img').evaluateAll(els =>
    els.map(el => ({src:el.currentSrc, width:el.naturalWidth})));
  assert.ok(images.length > 0 && images.every(img => img.src.startsWith(origin+'/') && img.width > 0));
  const geometry = await calls(page).evaluateAll(links => links.map(link => {
    const box = link.closest('article,li').getBoundingClientRect();
    return {x:Math.round(box.x),y:Math.round(box.y),height:Math.round(box.height)};
  }));
  assert.equal(new Set(geometry.map(box => box.x)).size,2);
  assert.ok(geometry[0].x > geometry[1].x,'first row begins on the right');
  assert.ok(new Set(geometry.map(box => box.height)).size > 1);
  assert.ok(new Set(geometry.map(box => box.y)).size > 1);
  const hrefs = await calls(page).evaluateAll(links => links.map(link => link.getAttribute('href')));
  await calls(page).first().focus();
  let next = 1;
  for (let tabs=0; tabs<30 && next<hrefs.length; tabs++) {
    await page.keyboard.press('Tab');
    const focused = await page.locator(':focus').getAttribute('href');
    if (focused?.startsWith('tel:')) assert.equal(focused,hrefs[next++]);
  }
  assert.equal(next,hrefs.length);
}

// Switching modes keeps city, category, keyword and Open Now, without making a search request.
export async function economicResults(ctx) {
  const {page,ready} = ctx;
  const search = [];
  const images = [];
  page.on('request',request => {
    if (new URL(request.url()).pathname === '/api/search') search.push(new URL(request.url()));
    if (request.resourceType() === 'image') images.push(request.url());
  });
  await go(ctx);
  await ready(bakery(page));
  await category(page,'אוכל').click();
  await keyword(page).fill('Atlas');
  await ready(bakery(page));
  await option(page).click();
    // The real system clock can legitimately leave Open Now empty.
  await settled(page);
  const before = search.length;
  await compact(page).click();
  await settled(page);
  assert.equal(search.length,before);
  assert.equal(await keyword(page).inputValue(),'Atlas');
  assert.equal(await page.locator('select').inputValue(),'bnei-brak');
  const beforeImages = images.length;
  await option(page).click();
  await settled(page);
  await ready(bakery(page));
  assert.equal(images.length,beforeImages);
  assert.equal(search.at(-1).searchParams.get('category'),'food');
  assert.equal(search.at(-1).searchParams.get('q'),'Atlas');
  assert.equal(search.at(-1).searchParams.get('city'),'bnei-brak');
  assert.equal(search.filter(url => url.searchParams.get('openNow')==='true').length,1);
  await page.setViewportSize({width:320,height:800});
  const table = page.getByRole('table');
  const headers = table.locator('th');
  assert.deepEqual(await headers.allTextContents(),['עסק','קטגוריה','מצב','מיקום','פעולה']);
  assert.deepEqual(await headers.evaluateAll(els => els.map(el => el.scope)),Array(5).fill('col'));
  assert.equal(await table.evaluate(el => getComputedStyle(el).direction),'rtl');
  assert.ok(await table.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.left >= 8 && box.right <= 312 && document.documentElement.scrollWidth <= 320;
  }));
  assert.ok((await calls(page).first().boundingBox()).height >= 44);
  assert.ok(await table.locator('td').first().evaluate(el => getComputedStyle(el).whiteSpace !== 'nowrap'));
}

async function settled(page) {
  await page.waitForLoadState('networkidle',{timeout:5000});
}

const searchGlob = '**/api/search?*';
const payload = name => ({results:[{
  id:'atlas-bakery',name,category:'food',neighborhood:'מרכז',cityName:'בני ברק',
  phone:'+15550100101',illustration:'food',status:'open',
  hours:{opens:'08:00',closes:'22:00',fridayClosingAvailable:null},
}]});

// Loading, empty and failure have distinct native Hebrew messages in a persistent live region.
export async function resilientSearch(ctx) {
  const {page,ready} = ctx;
  let release;
  const held = new Promise(resolve => {release=resolve;});
  const queries = [];
  await page.route(searchGlob, async route => {
    const url = new URL(route.request().url());
    queries.push(url.search);
    switch (url.searchParams.get('q')) {
      case 'old': await held; return route.fulfill({json:payload('תוצאה קודמת')}).catch(()=>{});
      case 'new': return route.fulfill({json:payload('תוצאה חדשה')});
      case 'bad': return route.fulfill({body:'{',contentType:'application/json'});
      case 'shape': return route.fulfill({json:{results:23}});
      default: return route.fulfill({json:{results:[]}});
    }
  });
  const live = page.locator('[aria-live], [role="status"]').filter({
    hasText:/מחפשים עסקים|לא נמצאו עסקים|לא הצלחנו לטעון/,
  }).first();
  try {
    await go(ctx);
    await ready(live.getByText('לא נמצאו עסקים מתאימים',{exact:true}).or(live.filter({hasText:'לא נמצאו עסקים מתאימים'})).first());
    const handle = await live.elementHandle();
    await keyword(page).fill('old');
    await ready(live.filter({hasText:'מחפשים עסקים'}));
    await keyword(page).fill('new');
    await ready(page.getByText('תוצאה חדשה',{exact:true}));
    release();
    await settled(page);
    assert.equal(await page.getByText('תוצאה קודמת',{exact:true}).count(),0);
    for (const q of ['bad','shape']) {
      await keyword(page).fill(q);
      await ready(live.filter({hasText:'לא הצלחנו לטעון את התוצאות'}));
      assert.ok(await live.evaluate((el,original) => el===original,handle));
      const retry = page.getByRole('button',{name:'ניסיון חוזר'});
      const expectedQuery = queries.at(-1);
      const repeated = page.waitForRequest(req => new URL(req.url()).pathname === '/api/search' &&
        new URL(req.url()).search === expectedQuery,{timeout:5000});
      await retry.click();
      await repeated;
      assert.equal(await keyword(page).inputValue(),q);
    }
    for (const control of [page.locator('select'),keyword(page),page.getByRole('button',{name:'ניסיון חוזר'})]) {
      const bounds = await control.boundingBox();
      assert.ok(bounds && bounds.height>=44 && bounds.width>=44);
      await control.focus();
      assert.equal(await control.evaluate(el=>el.matches(':focus')),true);
      await page.keyboard.press('Tab');
      assert.equal(await control.evaluate(el=>el.matches(':focus')),false);
    }
    assert.ok(await page.locator('body').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
  } finally { release(); }
}

// On the locked synthetic fixture, each settled search sends one API request without dependent API requests.
export async function localPerformance({page,origin,chooseCity,ready}) {
  const requests = [];
  page.on('request',req => {if (api(req)) requests.push(req);});
  await page.goto(origin);
  await ready(page.locator('select option[value="bnei-brak"]'));
  const count = requests.length;
  const response = page.waitForResponse(res => new URL(res.url()).pathname==='/api/search',{timeout:5000});
  const start = performance.now();
  await chooseCity(page,'bnei-brak');
  await ready(bakery(page));
  const visible = performance.now()-start;
  const result = await response;
  if (result.status()===500) throw new Error('Directory route returned HTTP 500');
  await result.finished();
  const milliseconds = result.request().timing().responseEnd;
  await settled(page);
  console.log('Chromium search durations (ms)',{response:milliseconds,visible});
  assert.equal(requests.length-count,1);
  assert.ok(milliseconds>=0 && milliseconds<1000);
  assert.ok(visible<2000);
}
