import assert from 'node:assert/strict';
import net from 'node:net';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  ADMINS, T0, PHONE, makeClock, startApp, searchCity, captured, outbox, until, signIn, ready, newPage,
  open, rowButton, fillRegistration, submitRegistration, chooseCity, queue,
} from './lib.mjs';
import {makePng} from './images.mjs';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]', '::ffff:127.0.0.1']);
const png = {bytes: makePng(), type: 'image/png', filename: 'a.png'};

function spyOnSockets() {
  const targets = [];
  const original = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function connect(...args) {
    let first = args[0];
    if (Array.isArray(first)) first = first[0];
    if (first && typeof first === 'object') {
      if (first.path === undefined) targets.push(String(first.host ?? 'localhost'));
    } else if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
      targets.push(typeof args[1] === 'string' ? args[1] : 'localhost');
    }
    return original.apply(this, args);
  };
  return {targets, stop: () => { net.Socket.prototype.connect = original; }};
}

// Requirement: journey-browser In Chromium against a real loopback server with a file database and a fixed clock, the owner registers two synthetic businesses at 320px, both are absent from search, the admin signs in at /admin/review, approves one so it appears in both result modes and rejects the other with a reason so it stays absent, the captured intents match, and every browser request and every server socket connection stays on loopback.
test('journey-browser', 'the owner registers two businesses, the admin approves one and rejects the other, searchers see only the approved one, and nothing leaves loopback', async ctx => {
  const dir = await mkdtemp(join(tmpdir(), 'lm-acceptance-'));
  const spy = spyOnSockets();
  const clock = makeClock(T0);
  let started;
  try {
    await writeFile(join(dir, 'directory.json'), JSON.stringify(snapshot()));
    const dbFile = join(dir, 'listings.sqlite');
    started = await startApp({directoryFile: join(dir, 'directory.json'), dbFile, admins: ADMINS, now: clock.now, dispatchIntervalMs: 20});
    const {origin, app} = started;
    const peers = [];
    app.getHttpServer().on('connection', socket => peers.push(socket.remoteAddress));
    assert.ok(LOOPBACK.has(app.getHttpServer().address().address), 'the server listens on loopback only');
    const first = {name: 'מאפיית מסע', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '050-123-0001', submitterPhone: '050-123-0002', opens: '08:00', closes: '22:00'};
    const second = {name: 'סטודיו מסע', category: 'fashion', city: 'bnei-brak', neighborhood: 'מערב', phone: '050-123-0003', submitterPhone: '050-123-0004', opens: '09:00', closes: '20:00'};
    const requested = [];
    const {page, context} = await newPage(ctx.browser, {width: 320, height: 800});
    page.on('request', request => requested.push(request.url()));
    try {
      for (const [fields, image] of [[first, png], [second, null]]) {
        await open(page, origin, '/register');
        await fillRegistration(page, fields, {image});
        await submitRegistration(page);
        await ready(page.getByText('העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.'), 'success message for ' + fields.name);
        clock.advance(60_000);
      }
      assert.deepEqual((await queue(origin)).map(item => item.name), [first.name, second.name], 'both are pending');
      for (const fields of [first, second]) {
        assert.ok(!(await searchCity(origin)).some(row => row.name === fields.name), fields.name + ' is absent from search');
      }
      await open(page, origin, '/');
      await chooseCity(page, 'bnei-brak');
      await ready(page.getByText('מאפיית Atlas', {exact: true}), 'fixture result');
      for (const fields of [first, second]) assert.equal(await page.getByText(fields.name, {exact: true}).count(), 0, fields.name + ' not shown to searchers');

      await signIn(page, origin);
      await (await ready(rowButton(page, first.name), 'queue row ' + first.name)).click();
      await ready(page.getByRole('img', {name: 'תמונת העסק'}), 'image in the detail');
      await (await ready(page.getByRole('button', {name: 'אישור'}), 'approve button')).click();
      await ready(page.getByText('הרישום אושר', {exact: true}), 'approved message');
      await (await ready(rowButton(page, second.name), 'queue row ' + second.name)).click();
      await (await ready(page.getByLabel('סיבת הדחייה'), 'reason field')).fill('חסרה כתובת מלאה');
      await (await ready(page.getByRole('button', {name: 'דחייה'}), 'reject button')).click();
      await ready(page.getByText('הרישום נדחה', {exact: true}), 'rejected message');
      assert.deepEqual(await queue(origin), [], 'the queue is empty');

      await open(page, origin, '/');
      await chooseCity(page, 'bnei-brak');
      await ready(page.getByText(first.name, {exact: true}), 'the approved business in visual mode');
      await ready(page.locator('a[href="tel:+972501230001"]'), 'tel link');
      assert.equal(await page.getByText(second.name, {exact: true}).count(), 0, 'the rejected business stays absent');
      await (await ready(page.getByRole('button', {name: 'תצוגה חסכונית'}), 'economic mode button')).click();
      await ready(page.getByRole('row').filter({hasText: first.name}), 'the approved business in economic mode');
      assert.equal(await page.getByText(second.name, {exact: true}).count(), 0, 'the rejected business stays absent in economic mode');
      assert.deepEqual((await searchCity(origin)).filter(row => row.name === second.name), []);

      await until(() => outbox(dbFile, "status = 'sent'").length === 4, 'all four intents captured');
      const bodies = captured(dbFile).map(row => [row.recipient, row.body]).sort();
      // The rejection carries one private link (skywrights/plans/resubmit-listing.md); its code is different each time.
      const code = bodies.map(([, body]) => body.match(/\/resubmit#([0-9a-f]{64})$/)?.[1]).find(Boolean);
      assert.deepEqual(bodies, [
        ['+972501230002', 'הרישום של "מאפיית מסע" אושר והעסק מופיע עכשיו בבאתרא.'],
        ['+972501230002', 'קיבלנו את הרישום של "מאפיית מסע". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.'],
        ['+972501230004', `הרישום של "סטודיו מסע" לא אושר. סיבה: חסרה כתובת מלאה\nלתיקון ושליחה מחדש: ${origin}/resubmit#${code}`],
        ['+972501230004', 'קיבלנו את הרישום של "סטודיו מסע". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.'],
      ].sort());
      assert.ok(!captured(dbFile).some(row => [PHONE, '+972501230003'].includes(row.recipient)), 'no intent for a business phone');

      const hosts = requested.filter(url => /^https?:|^wss?:/.test(url)).map(url => new URL(url).hostname);
      assert.ok(hosts.length > 0);
      assert.ok(hosts.every(host => LOOPBACK.has(host)), 'browser requests left loopback: ' + [...new Set(hosts)].join(', '));
      assert.ok(peers.length > 0 && peers.every(peer => LOOPBACK.has(peer)), 'server connections from: ' + [...new Set(peers)].join(', '));
      assert.ok(spy.targets.every(host => LOOPBACK.has(host)), 'sockets opened to: ' + [...new Set(spy.targets)].join(', '));
    } finally { await context.close(); }
  } finally {
    spy.stop();
    try { await started?.app.close(); } finally { await rm(dir, {recursive: true, force: true}); }
  }
});
