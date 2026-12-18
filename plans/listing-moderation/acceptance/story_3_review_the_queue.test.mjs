import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  TOKEN, OTHER_TOKEN, root, valid, PHONE, WHATSAPP, sha256, sleep, withApp, http, mustRegister, register,
  signIn, ready, newPage, open, rowButton, queue,
} from './lib.mjs';
import {makeJpeg, makePng, isJpeg} from './images.mjs';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});
const png = {bytes: makePng(), type: 'image/png', filename: 'a.png'};
const jpg = {bytes: makeJpeg(), type: 'image/jpeg', filename: 'a.jpg'};

// ---------- admin-auth-gate ----------

const adminCalls = id => [
  ['GET', '/api/admin/review'], ['GET', '/api/admin/listings/' + id], ['GET', '/api/admin/listings/' + id + '/image'],
  ['POST', '/api/admin/listings/' + id + '/approve'], ['POST', '/api/admin/listings/' + id + '/reject', {reason: 'לא מתאים'}],
];
const call = (app, [method, path, body], authorization) => http(app.origin, path, {
  method, headers: {...(authorization ? {authorization} : {}), ...(body ? {'content-type': 'application/json'} : {})},
  body: body ? JSON.stringify(body) : undefined,
});

// Requirement: admin-auth-gate Every /api/admin/ route answers 401 without an Authorization header and 403 with a bearer token that is not on the configured admin list, returns no listing data in either case, authenticates nobody when no admin is configured, succeeds for a listed token, and the admin token never appears in a response body or server output.
// Edge case: No `Authorization` header on an admin route | 401 `unauthorized` with `WWW-Authenticate: Bearer`. Unknown or malformed bearer token | 403 `forbidden`
test('admin-auth-gate', 'every admin route answers 401 without credentials and 403 for a token that is not listed, with no listing data', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'עסק לבדיקת גישה'}, png);
    for (const entry of adminCalls(id)) {
      const label = entry[0] + ' ' + entry[1];
      const none = await call(app, entry);
      assert.equal(none.status, 401, label + ' without a header');
      assert.deepEqual(none.json(), {error: 'unauthorized'}, label);
      assert.match(none.headers.get('www-authenticate') ?? '', /^Bearer/i, label + ' WWW-Authenticate');
      assert.ok(!none.text.includes('עסק לבדיקת גישה'), label + ' leaks no listing data');
      for (const header of ['Bearer ' + OTHER_TOKEN, 'Bearer ' + sha256(TOKEN), 'Bearer ' + 'x'.repeat(4000)]) {
        const denied = await call(app, entry, header);
        assert.equal(denied.status, 403, label + ' with ' + header.slice(0, 20));
        assert.deepEqual(denied.json(), {error: 'forbidden'}, label);
        assert.ok(!denied.text.includes('עסק לבדיקת גישה'), label + ' leaks no listing data');
      }
    }
    assert.equal((await app.admin('/api/admin/listings/' + id)).json().status, 'pending', 'denied calls changed nothing');
  });
});

// admin-auth-gate: another test of the Requirement line of admin-auth-gate in spec.md, as quoted above
test('admin-auth-gate', 'a listed token succeeds on every admin route', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'עסק לבדיקת גישה'}, png);
    assert.equal((await app.admin('/api/admin/review')).status, 200);
    assert.equal((await app.admin('/api/admin/listings/' + id)).status, 200);
    assert.equal((await app.admin('/api/admin/listings/' + id + '/image')).status, 200);
    assert.equal((await app.admin('/api/admin/listings/' + id + '/approve', {method: 'POST'})).status, 200);
  });
});

// admin-auth-gate: another test of the Requirement line of admin-auth-gate in spec.md, as quoted above
// Edge case: `BAATRA_ADMINS` unset | every admin route denies; no default credential
test('admin-auth-gate', 'with no admin configured every admin route denies, even a token and its digest', async () => {
  for (const admins of [undefined]) {
    await withApp({options: {admins}}, async app => {
      const id = await mustRegister(app.origin, {...valid, name: 'עסק ללא מנהלים'});
      for (const entry of adminCalls(id)) {
        for (const header of [undefined, 'Bearer ' + TOKEN, 'Bearer ' + sha256(TOKEN), 'Bearer ', 'Bearer reviewer']) {
          const response = await call(app, entry, header);
          assert.ok([401, 403].includes(response.status), entry[1] + ' with ' + header + ' answered ' + response.status);
          assert.ok(!response.text.includes('עסק ללא מנהלים'));
        }
      }
      const detail = await call(app, ['GET', '/api/admin/listings/' + id], 'Bearer ' + TOKEN);
      assert.notEqual(detail.status, 200);
    });
  }
});

// admin-auth-gate: another test of the Requirement line of admin-auth-gate in spec.md, as quoted above
test('admin-auth-gate', 'the admin token never appears in a response body or in server output', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'עסק לבדיקת גישה'}, png);
    const bodies = [];
    for (const entry of adminCalls(id)) {
      for (const header of [undefined, 'Bearer ' + OTHER_TOKEN, 'Bearer ' + TOKEN]) bodies.push((await call(app, entry, header)).text);
    }
    bodies.push((await app.admin('/api/admin/review')).text, (await app.admin('/api/admin/listings/' + id)).text);
    for (const body of bodies) {
      assert.ok(!body.includes(TOKEN), 'token in a response body');
      assert.ok(!body.includes(OTHER_TOKEN), 'token in a response body');
    }
    assert.ok(!app.output.text.includes(TOKEN) && !app.output.text.includes(OTHER_TOKEN), 'token in server output');
  });
});

// admin-auth-gate: another test of the Requirement line of admin-auth-gate in spec.md, as quoted above
// Edge case: `BAATRA_ADMINS` malformed | the server process exits with code 1 before listening (Nest ends the process on a provider error) and its output never prints a secret
test('admin-auth-gate', 'a malformed BAATRA_ADMINS stops the server with exit code 1 before it listens and prints no secret', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lm-acceptance-'));
  try {
    await writeFile(join(dir, 'directory.json'), JSON.stringify(snapshot()));
    for (const admins of ['SECRETLEAK-no-colon-here', 'reviewer:SECRETLEAK-not-hex', 'reviewer:' + sha256('x') + ',SECRETLEAK']) {
      const child = spawn(process.execPath, [join(root, 'server/dist/server/src/main.js')], {
        cwd: dir, stdio: ['ignore', 'pipe', 'pipe'],
        env: {...process.env, PORT: '0', DIRECTORY_FILE: join(dir, 'directory.json'), DIRECTORY_DB_FILE: join(dir, 'db.sqlite'), BAATRA_ADMINS: admins},
      });
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk; });
      const exited = new Promise(resolve => child.once('exit', code => resolve(code)));
      const listensAt = /http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0|\[::\]):\d+/;
      let watching = true;
      const watcher = (async () => { while (watching && !listensAt.test(output)) await sleep(30); return 'listening'; })();
      const code = await Promise.race([exited, watcher, sleep(10000).then(() => 'still running')]);
      watching = false;
      const listening = listensAt.test(output);
      if (code === 'still running' || code === 'listening') { child.kill('SIGKILL'); await exited; }
      assert.equal(listening, false, 'the server must not listen with a malformed BAATRA_ADMINS (' + admins.slice(0, 20) + ')');
      assert.equal(code, 1, 'exit code for BAATRA_ADMINS=' + admins.slice(0, 20));
      assert.ok(!output.includes('SECRETLEAK'), 'output prints the secret');
    }
  } finally { await rm(dir, {recursive: true, force: true}); }
});

// ---------- admin-queue-detail ----------

const REGISTERED = [
  // [name, created, label, hasImage, image]  inserted out of order on purpose
  ['עסק קיץ א', '2026-07-01T06:00:00Z', '09:00', true, png],
  ['עסק לילה ב', '2026-06-30T21:05:00Z', '00:05', false, null],
  ['עסק חורף ג', '2026-01-15T06:00:00Z', '08:00', true, jpg],
];

// Requirement: admin-queue-detail GET /api/admin/review lists pending listings oldest first by submission time under a fixed clock with name, category, city name, submitted time and image presence, and in Chromium each /admin/review queue row shows the business name, the Hebrew category label (for example `אוכל` for `food`), the city name, the submission time and `יש תמונה` when it has an image, where the submission time is shown as 24-hour `HH:mm` in the Asia/Jerusalem time zone computed from `createdAt` with hours 00 to 23 (so a listing created at 06:00Z in summer shows `09:00`, one created at 06:00Z in winter shows `08:00` and one created at 21:05Z in summer shows `00:05`, never `24:05`), GET /api/admin/listings/:id returns every submitted field and the image bytes, and approved or rejected listings leave the queue.
test('admin-queue-detail', 'GET /api/admin/review lists pending listings oldest first with name, category, city name, submitted time and image presence', async () => {
  await withApp(async app => {
    const ids = {};
    for (const [name, created, , , image] of REGISTERED) {
      app.clock.set(created);
      ids[name] = await mustRegister(app.origin, {...valid, name, category: name.includes('לילה') ? 'fashion' : 'food'}, image);
    }
    const items = await queue(app.origin);
    assert.deepEqual(items.map(item => item.name), ['עסק חורף ג', 'עסק לילה ב', 'עסק קיץ א'], 'oldest first');
    for (const item of items) {
      const [name, created, , hasImage] = REGISTERED.find(([n]) => n === item.name);
      assert.equal(item.id, ids[name]);
      assert.equal(item.category, name.includes('לילה') ? 'fashion' : 'food');
      assert.equal(item.cityName, 'בני ברק');
      assert.equal(new Date(item.createdAt).getTime(), new Date(created).getTime(), 'createdAt');
      assert.equal(item.hasImage, hasImage);
      assert.equal(typeof item.createdAt, 'string');
      assert.ok(!('submitterPhone' in item) && !('image' in item), 'the queue item carries no image bytes or private phone');
    }
  });
});

// admin-queue-detail: another test of the Requirement line of admin-queue-detail in spec.md, as quoted above
test('admin-queue-detail', 'in Chromium each queue row shows name, Hebrew category, city, 24-hour Jerusalem time and the image marker', async ctx => {
  await withApp(async app => {
    for (const [name, created, , , image] of REGISTERED) {
      app.clock.set(created);
      await mustRegister(app.origin, {...valid, name, category: name.includes('לילה') ? 'fashion' : 'food'}, image);
    }
    const {page, context} = await newPage(ctx.browser, {width: 320, timezoneId: 'America/Los_Angeles'});
    try {
      await signIn(page, app.origin);
      await ready(page.getByRole('heading', {name: 'ממתינים לאישור'}), 'queue heading');
      const order = [];
      for (const [name, , label, hasImage] of REGISTERED) {
        const row = await ready(rowButton(page, name), 'row ' + name);
        const text = (await row.textContent()).replace(/\s+/g, ' ');
        assert.ok(text.startsWith(name), 'row starts with the name: ' + text);
        assert.ok(text.includes(name.includes('לילה') ? 'אופנה' : 'אוכל'), 'category label: ' + text);
        assert.ok(text.includes('בני ברק'), 'city: ' + text);
        assert.ok(text.includes(label), 'submission time ' + label + ': ' + text);
        assert.ok(!text.includes('24:'), 'never 24:xx: ' + text);
        assert.equal(text.includes('יש תמונה'), hasImage, 'image marker: ' + text);
      }
      const names = await page.getByRole('button').filter({hasText: 'עסק '}).allTextContents();
      for (const [name] of REGISTERED) order.push(names.findIndex(text => text.includes(name)));
      assert.deepEqual(order, [2, 1, 0], 'rows are oldest first');
      assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
    } finally { await context.close(); }
  });
});

// admin-queue-detail: another test of the Requirement line of admin-queue-detail in spec.md, as quoted above
test('admin-queue-detail', 'GET /api/admin/listings/:id returns every submitted field and the image bytes, and decided listings leave the queue', async () => {
  await withApp(async app => {
    const keep = await mustRegister(app.origin, {...valid, name: 'נשאר בתור', neighborhood: 'צפון', fridayOffsetMinutes: 90, opens: '07:30', closes: '20:15', category: 'education'}, jpg);
    const gone = await mustRegister(app.origin, {...valid, name: 'עוזב את התור'});
    const rejected = await mustRegister(app.origin, {...valid, name: 'נדחה מהתור'});
    const response = await app.admin('/api/admin/listings/' + keep);
    assert.equal(response.status, 200);
    const listing = response.json();
    assert.deepEqual({
      id: listing.id, name: listing.name, category: listing.category, city: listing.city, cityName: listing.cityName,
      neighborhood: listing.neighborhood, phone: listing.phone, submitterPhone: listing.submitterPhone,
      opens: listing.opens, closes: listing.closes, fridayOffsetMinutes: listing.fridayOffsetMinutes,
      status: listing.status, rejectionReason: listing.rejectionReason, hasImage: listing.hasImage,
    }, {
      id: keep, name: 'נשאר בתור', category: 'education', city: 'bnei-brak', cityName: 'בני ברק', neighborhood: 'צפון',
      phone: PHONE, submitterPhone: WHATSAPP, opens: '07:30', closes: '20:15', fridayOffsetMinutes: 90,
      status: 'pending', rejectionReason: null, hasImage: true,
    });
    assert.ok(listing.createdAt && listing.updatedAt && typeof listing.imageUrl === 'string', 'createdAt, updatedAt and imageUrl are present');
    const image = await app.admin('/api/admin/listings/' + keep + '/image');
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.ok(isJpeg(image.buf) && image.buf.includes(jpg.bytes.subarray(-40)), 'the image bytes come back');
    assert.equal((await app.admin('/api/admin/listings/' + gone + '/approve', {method: 'POST'})).status, 200);
    assert.equal((await app.admin('/api/admin/listings/' + rejected + '/reject', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({reason: 'לא ברור'})})).status, 200);
    assert.deepEqual((await queue(app.origin)).map(item => item.id), [keep], 'approved and rejected listings left the queue');
    assert.equal((await app.admin('/api/admin/listings/' + gone)).json().status, 'approved', 'detail answers for any status');
    assert.equal((await app.admin('/api/admin/listings/' + rejected)).json().status, 'rejected');
    assert.equal((await app.admin('/api/admin/listings/reg-0000000000000000')).status, 404);
  });
});

// ---------- admin-queue-scale ----------

// Requirement: admin-queue-scale With 200 pending synthetic listings that have images, the admin queue API answers in under 3 seconds, measured from sending the request to receiving the full body, and the /admin/review page shows all 200 rows in Chromium in under 3 seconds, measured from the click on `כניסה` (the sign-in that starts the queue request) until the 200th row button is visible.
async function seed(app, count) {
  const names = [];
  const todo = Array.from({length: count}, (_, index) => index);
  for (let start = 0; start < todo.length; start += 20) {
    await Promise.all(todo.slice(start, start + 20).map(async index => {
      const name = 'עסק סקייל ' + String(index + 1).padStart(3, '0');
      names[index] = name;
      const response = await register(app.origin, {...valid, name}, png);
      assert.equal(response.status, 201, 'seeding listing ' + (index + 1) + ': ' + response.text.slice(0, 100));
    }));
  }
  return names;
}

// admin-queue-scale: another test of the Requirement line of admin-queue-scale in spec.md, as quoted above
test('admin-queue-scale', 'with 200 pending listings with images the admin queue API answers in under 3 seconds', async () => {
  await withApp(async app => {
    await seed(app, 200);
    const started = performance.now();
    const response = await app.admin('/api/admin/review');
    const took = performance.now() - started;
    assert.equal(response.status, 200);
    assert.equal(response.json().items.length, 200);
    assert.ok(response.json().items.every(item => item.hasImage === true));
    assert.ok(took < 3000, 'the queue API took ' + Math.round(took) + ' ms');
  });
});

// admin-queue-scale: another test of the Requirement line of admin-queue-scale in spec.md, as quoted above
test('admin-queue-scale', 'the /admin/review page shows all 200 rows in Chromium within 3 seconds of the sign-in click', async ctx => {
  await withApp(async app => {
    for (let index = 0; index < 200; index++) {
      app.clock.advance(1000);
      const response = await register(app.origin, {...valid, name: 'עסק סקייל ' + String(index + 1).padStart(3, '0')}, png);
      assert.equal(response.status, 201, 'seeding: ' + response.text.slice(0, 100));
    }
    const {page, context} = await newPage(ctx.browser, {width: 320});
    try {
      await open(page, app.origin, '/admin/review');
      await (await ready(page.getByLabel('קוד גישה'), 'access code field')).fill(TOKEN);
      const button = await ready(page.getByRole('button', {name: 'כניסה'}), 'sign-in button');
      const started = performance.now();
      await button.click();
      const last = rowButton(page, 'עסק סקייל 200');
      const deadline = Date.now() + 8000;
      while (!(await last.count() && await last.first().isVisible()) && Date.now() < deadline) await sleep(15);
      const took = performance.now() - started;
      assert.ok(await last.count() && await last.first().isVisible(), 'the 200th row never became visible');
      assert.ok(took < 3000, 'the 200th row appeared after ' + Math.round(took) + ' ms');
      assert.equal(await page.getByRole('button').filter({hasText: 'עסק סקייל'}).count(), 200, 'all 200 rows');
    } finally { await context.close(); }
  });
});
