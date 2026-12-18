import assert from 'node:assert/strict';
import {valid, PHONE, withApp, http, mustRegister, approve, reject, searchCity} from './lib.mjs';
import {makePng} from './images.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const NAME = 'מאפיית סודית ' + 'פרטית';
const WHATSAPP_DIGITS = ['501230002', '0501230002'];
const publicRoutes = (id, city = 'bnei-brak') => [
  '/api/cities', '/api/search?city=' + city, '/api/search?city=' + city + '&category=food&q=' + encodeURIComponent('סודית'),
  '/api/search?city=' + city + '&openNow=true', '/api/listings/' + id, '/api/listings/' + id + '/image',
];

async function assertPrivate(app, id, label) {
  for (const path of publicRoutes(id)) {
    const response = await http(app.origin, path);
    assert.ok(!response.text.includes(NAME) || path === '/api/cities', label + ': ' + path + ' must not show the name');
    assert.ok(!response.text.includes(PHONE), label + ': ' + path + ' must not show the phone');
    for (const digits of WHATSAPP_DIGITS) assert.ok(!response.text.includes(digits), label + ': ' + path + ' must not show the WhatsApp phone');
  }
  const results = await searchCity(app.origin, '&category=food&q=' + encodeURIComponent('סודית'));
  assert.deepEqual(results, [], label + ': search by city, category and name returns nothing');
  assert.ok(!(await searchCity(app.origin)).some(row => row.id === id || row.name === NAME), label + ': city search');
  for (const path of ['/api/listings/' + id, '/api/listings/' + id + '/image']) {
    const response = await http(app.origin, path);
    assert.equal(response.status, 404, label + ': ' + path);
    assert.deepEqual(response.json(), {error: 'not_found'}, label + ': ' + path);
  }
}

// Requirement: pending-stays-private While a registered listing is pending or rejected, /api/search for its city, category and name returns neither it nor its phone, GET /api/listings/:id and GET /api/listings/:id/image answer 404 {error:"not_found"}, and no public response contains the WhatsApp phone.
test('pending-stays-private', 'a pending listing is absent from search, detail and image, and its phones are in no public response', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME}, {bytes: makePng(), type: 'image/png', filename: 'a.png'});
    await assertPrivate(app, id, 'pending');
  });
});

// pending-stays-private: another test of the Requirement line of pending-stays-private in spec.md, as quoted above
test('pending-stays-private', 'a rejected listing stays out of search, detail and image', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME}, {bytes: makePng(), type: 'image/png', filename: 'a.png'});
    assert.equal((await reject(app.origin, id, 'חסרים פרטים')).status, 200, 'rejecting works');
    await assertPrivate(app, id, 'rejected');
  });
});

// pending-stays-private: another test of the Requirement line of pending-stays-private in spec.md, as quoted above
// Edge case: Pending or rejected id, or unknown id, on detail or image | identical 404 `not_found`
test('pending-stays-private', 'unknown, malformed and fixture ids answer the same 404 not_found on the registry reads', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME});
    const pending = await http(app.origin, '/api/listings/' + id);
    assert.equal(pending.status, 404);
    for (const other of ['reg-0000000000000000', 'reg-XYZ', 'no-such-listing', 'REG-' + id.slice(4)]) {
      for (const path of ['/api/listings/' + other, '/api/listings/' + other + '/image']) {
        const response = await http(app.origin, path);
        assert.equal(response.status, 404, path);
        assert.equal(response.text, pending.text, path + ' is identical to the pending 404');
      }
    }
    for (const path of ['/api/listings/atlas-bakery/image']) {
      assert.equal((await http(app.origin, path)).status, 404, 'a fixture listing has no image');
    }
    const admin = await app.admin('/api/admin/listings/atlas-bakery');
    assert.equal(admin.status, 404, 'the admin registry read does not answer for a fixture id');
  });
});

// pending-stays-private: another test of the Requirement line of pending-stays-private in spec.md, as quoted above
test('pending-stays-private', 'once approved the listing shows publicly but the WhatsApp phone still appears in no public response', async () => {
  await withApp(async app => {
    const id = await mustRegister(app.origin, {...valid, name: NAME}, {bytes: makePng(), type: 'image/png', filename: 'a.png'});
    assert.equal((await approve(app.origin, id)).status, 200);
    const found = await searchCity(app.origin, '&q=' + encodeURIComponent('סודית'));
    assert.deepEqual(found.map(row => row.id), [id], 'approved listing is found');
    for (const path of publicRoutes(id)) {
      const response = await http(app.origin, path);
      for (const digits of WHATSAPP_DIGITS) assert.ok(!response.text.includes(digits), path + ' shows the WhatsApp phone');
    }
    assert.ok((await http(app.origin, '/api/listings/' + id)).text.includes(PHONE), 'the business phone is public');
  });
});
