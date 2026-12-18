import assert from 'node:assert/strict';
import {
  valid, withApp, http, mustRegister, approve, reject, decide, searchCity, queue, outbox, signIn, ready, newPage,
  rowButton, sleep,
} from './lib.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const NAME = 'מאפיית אישור';
const keyword = encodeURIComponent('אישור');
const intents = (app, id) => outbox(app.dbFile, 'listing_id = ?', id).map(row => row.kind);

// Requirement: admin-approve-live An admin approving a pending listing gets 200 {id,status:"approved"}, the very next /api/search for its city, category, keyword and openNow filters returns it, it leaves the queue, a second approval answers 409 {error:"not_pending"}, and approval without credentials answers 401.
test('admin-approve-live', 'approving answers 200, and the very next search with city, category, keyword and openNow returns the listing', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    assert.deepEqual(await searchCity(app.origin, '&category=food&q=' + keyword + '&openNow=true'), [], 'private before approval');
    const response = await approve(app.origin, id);
    assert.equal(response.status, 200);
    assert.deepEqual(response.json(), {id, status: 'approved'});
    const results = await searchCity(app.origin, '&category=food&q=' + keyword + '&openNow=true');
    assert.deepEqual(results.map(row => row.id), [id], 'the very next search finds it');
    assert.equal(results[0].name, NAME);
    assert.equal(results[0].status, 'open');
    assert.deepEqual((await queue(app.origin)).map(item => item.id), [], 'it left the queue');
    assert.equal((await app.admin('/api/admin/listings/' + id)).json().status, 'approved');
  });
});

// admin-approve-live: another test of the Requirement line of admin-approve-live in spec.md, as quoted above
// Edge case: Approve or reject a listing that is not pending | 409 `not_pending`, nothing changes, no second intent
test('admin-approve-live', 'a second approval answers 409 not_pending and queues no second intent; an unknown id answers 404', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    assert.equal((await approve(app.origin, id)).status, 200);
    const again = await approve(app.origin, id);
    assert.equal(again.status, 409);
    assert.deepEqual(again.json(), {error: 'not_pending'});
    assert.deepEqual(intents(app, id), ['submitted', 'approved'], 'nothing changed, no second intent');
    const missing = await approve(app.origin, 'reg-0000000000000000');
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.json(), {error: 'not_found'});
  });
});

// admin-approve-live: another test of the Requirement line of admin-approve-live in spec.md, as quoted above
test('admin-approve-live', 'approval without credentials answers 401 and the listing stays pending and private', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    const response = await http(app.origin, '/api/admin/listings/' + id + '/approve', {method: 'POST'});
    assert.equal(response.status, 401);
    assert.deepEqual(response.json(), {error: 'unauthorized'});
    assert.equal((await app.admin('/api/admin/listings/' + id)).json().status, 'pending');
    assert.deepEqual(await searchCity(app.origin, '&q=' + keyword), []);
    assert.deepEqual(intents(app, id), ['submitted']);
  });
});

// admin-approve-live: another test of the Requirement line of admin-approve-live in spec.md, as quoted above
// Edge case: Two admins act on one listing at once | one wins; the other gets 409 (write transaction)
test('admin-approve-live', 'two admins approving at once: one wins with 200 and the other gets 409, with one approved intent', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    const answers = await Promise.all([approve(app.origin, id), approve(app.origin, id), approve(app.origin, id)]);
    assert.deepEqual(answers.map(a => a.status).sort(), [200, 409, 409]);
    assert.deepEqual(intents(app, id), ['submitted', 'approved']);
  });
});

// Requirement: admin-reject-reason Rejecting with no reason or only whitespace answers 400 {error:"reason_required"} and leaves the listing pending; rejecting with a reason answers 200 {id,status:"rejected"}, GET /api/admin/listings/:id then returns the saved reason as rejectionReason, the listing leaves the queue and keeps it out of search and detail; the admin page blocks an empty reason with the Hebrew message.
// Edge case: Reject with empty or whitespace reason | 400 `reason_required`, listing stays pending
test('admin-reject-reason', 'rejecting without a reason, with an empty or whitespace reason answers 400 reason_required and leaves the listing pending', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    for (const body of [undefined, {}, {reason: ''}, {reason: '   '}, {reason: ' \t\n '}]) {
      const response = await decide(app.origin, id, 'reject', body);
      assert.equal(response.status, 400, JSON.stringify(body));
      assert.deepEqual(response.json(), {error: 'reason_required'}, JSON.stringify(body));
    }
    assert.equal((await app.admin('/api/admin/listings/' + id)).json().status, 'pending');
    assert.deepEqual((await queue(app.origin)).map(item => item.id), [id]);
    assert.deepEqual(intents(app, id), ['submitted'], 'no rejected intent');
  });
});

// admin-reject-reason: another test of the Requirement line of admin-reject-reason in spec.md, as quoted above
test('admin-reject-reason', 'rejecting with a reason answers 200, saves the reason, removes it from the queue, search and detail', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    const response = await reject(app.origin, id, 'התמונה אינה ברורה');
    assert.equal(response.status, 200);
    assert.deepEqual(response.json(), {id, status: 'rejected'});
    const listing = (await app.admin('/api/admin/listings/' + id)).json();
    assert.equal(listing.status, 'rejected');
    assert.equal(listing.rejectionReason, 'התמונה אינה ברורה');
    assert.deepEqual(await queue(app.origin), []);
    assert.deepEqual(await searchCity(app.origin, '&q=' + keyword), []);
    const detail = await http(app.origin, '/api/listings/' + id);
    assert.equal(detail.status, 404);
    assert.deepEqual(detail.json(), {error: 'not_found'});
  });
});

// admin-reject-reason: another test of the Requirement line of admin-reject-reason in spec.md, as quoted above
// Edge case: Approve or reject a listing that is not pending | 409 `not_pending`, nothing changes, no second intent
test('admin-reject-reason', 'a listing that is not pending cannot be rejected or approved again: 409 not_pending and no second intent', async () => {
  await withApp(async app => {
    const rejected = await mustRegister(app.origin, {...valid, name: 'נדחה'});
    const approved = await mustRegister(app.origin, {...valid, name: 'אושר'});
    assert.equal((await reject(app.origin, rejected, 'סיבה')).status, 200);
    assert.equal((await approve(app.origin, approved)).status, 200);
    for (const [id, response] of [
      [rejected, await reject(app.origin, rejected, 'סיבה אחרת')], [rejected, await approve(app.origin, rejected)],
      [approved, await reject(app.origin, approved, 'סיבה')], [approved, await approve(app.origin, approved)],
    ]) {
      assert.equal(response.status, 409);
      assert.deepEqual(response.json(), {error: 'not_pending'});
      assert.ok(intents(app, id).length <= 2);
    }
    assert.deepEqual(intents(app, rejected), ['submitted', 'rejected']);
    assert.deepEqual(intents(app, approved), ['submitted', 'approved']);
    assert.equal((await app.admin('/api/admin/listings/' + rejected)).json().rejectionReason, 'סיבה', 'the first reason is kept');
    assert.deepEqual(await searchCity(app.origin, '&q=' + encodeURIComponent('נדחה')), []);
  });
});

// admin-reject-reason: another test of the Requirement line of admin-reject-reason in spec.md, as quoted above
test('admin-reject-reason', 'the admin page blocks an empty reason with the Hebrew message and sends nothing', async ctx => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    const {page, context} = await newPage(ctx.browser, {width: 320});
    const posts = [];
    page.on('request', request => { if (request.method() === 'POST') posts.push(new URL(request.url()).pathname); });
    try {
      await signIn(page, app.origin);
      await (await ready(rowButton(page, NAME), 'queue row')).click();
      await ready(page.getByRole('button', {name: 'דחייה'}), 'reject button');
      await ready(page.getByLabel('סיבת הדחייה'), 'reason textarea');
      await page.getByRole('button', {name: 'דחייה'}).click();
      await ready(page.getByText('יש להזין סיבת דחייה', {exact: true}), 'empty reason message');
      await page.getByLabel('סיבת הדחייה').fill('   ');
      await page.getByRole('button', {name: 'דחייה'}).click();
      await ready(page.getByText('יש להזין סיבת דחייה', {exact: true}), 'whitespace reason message');
      await sleep(300);
      assert.deepEqual(posts.filter(path => path.endsWith('/reject')), [], 'no reject request was sent');
      assert.equal((await app.admin('/api/admin/listings/' + id)).json().status, 'pending');
      await page.getByLabel('סיבת הדחייה').fill('חסרים פרטי קשר');
      await page.getByRole('button', {name: 'דחייה'}).click();
      await ready(page.getByText('הרישום נדחה', {exact: true}), 'rejected message');
      assert.equal((await app.admin('/api/admin/listings/' + id)).json().rejectionReason, 'חסרים פרטי קשר');
    } finally { await context.close(); }
  });
});

