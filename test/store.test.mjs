/** The store as it is: an API alone, used by staff, by two customers, and by many at once. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, store, work } from './fixtures.mjs';

test('an order goes from open to shipped', async () => {
  const app = work('store');
  const { ask, charges, until, close } = await store(compiler(), app);
  const call = async (method, path, body) => {
    const { status, text } = await ask(method, `/v1${path}`, body);
    return [status, status === 200 ? JSON.parse(text) : text];
  };
  const signIn = (email) => ask('POST', '/sign-in', { email, password: 'correct horse' });
  const notes = () =>
    existsSync(join(app, 'receipts')) ? readdirSync(join(app, 'receipts')).map((f) => readFileSync(join(app, 'receipts', f), 'utf8')) : [];
  try {
    // The catalogue is for anyone, and nothing else is.
    assert.deepEqual(await call('GET', '/products'), [200, []]);
    assert.equal((await call('GET', '/orders'))[0], 401);
    assert.equal((await call('POST', '/deliveries', { crates: [] }))[0], 401);

    assert.equal((await signIn('ada@x')).status, 303);
    assert.deepEqual(await call('POST', '/products', { sku: 'lamp', name: 'Desk lamp', price: 4900 }), [200, 1]);
    assert.deepEqual(await call('POST', '/products', { sku: 'desk', name: 'Oak desk', price: 45000 }), [200, 2]);
    assert.deepEqual(await call('POST', '/products', { sku: 'desk', name: 'Again', price: 0 }), [
      400,
      'sku: There is a product with that number.\nprice: A price is in cents, from 1.',
    ]);
    // One body with many in it, or nothing of it.
    assert.deepEqual(
      await call('POST', '/deliveries', {
        crates: [
          { sku: 'lamp', count: 5 },
          { sku: 'desk', count: 'ten' },
        ],
      }),
      [400, '`crates` is not of the shape this takes'],
    );
    assert.equal((await call('GET', '/products/lamp'))[1].left, 0);
    assert.equal(
      (
        await call('POST', '/deliveries', {
          crates: [
            { sku: 'lamp', count: 5 },
            { sku: 'desk', count: 4 },
          ],
        })
      )[0],
      204,
    );
    assert.deepEqual(await call('GET', '/products?like=lamp&under=5000'), [
      200,
      [{ sku: 'lamp', name: 'Desk lamp', price: 4900, left: 5 }],
    ]);
    assert.deepEqual(await call('GET', '/products?under=100'), [200, []]);
    assert.deepEqual(await call('GET', '/products?page=2'), [200, []]);

    assert.deepEqual(await call('POST', '/orders', { ship_to: 'x' }), [400, 'ship_to: Where does it go?']);
    assert.equal((await call('POST', '/orders', { ship_to: '12 Mill Lane, York' }))[1].id, 1);
    assert.deepEqual(await call('POST', '/orders/1/pay', { card: 'tok_1' }), [400, 'id: There is nothing to pay.']);
    await call('POST', '/orders/1/lines', { sku: 'lamp', count: 2 });
    assert.match((await call('POST', '/orders/1/lines', { sku: 'sofa', count: 1 }))[1], /^sku: There is no such product\./);
    assert.deepEqual(await call('POST', '/orders/1/lines', { sku: 'desk', count: 9 }), [400, 'count: There are 4 left.']);
    const full = await call('POST', '/orders/1/lines', { sku: 'desk', count: 1 });
    assert.deepEqual(full[1].lines[1], { count: 1, cost: 45000, product: { sku: 'desk', name: 'Oak desk' } });

    // Many who want the last three, and the same order paid by several at once.
    const got = await Promise.all(Array.from({ length: 12 }, () => call('POST', '/orders/1/lines', { sku: 'desk', count: 1 })));
    assert.equal(got.filter((x) => x[0] === 200).length, 3);
    assert.equal((await call('GET', '/products/desk'))[1].left, 0);
    const paid = await Promise.all(Array.from({ length: 4 }, () => call('POST', '/orders/1/pay', { card: 'tok_1' })));
    assert.deepEqual(paid.map((x) => x[0]).sort(), [200, 400, 400, 400]);
    // Four desks and two lamps, and a tenth off.
    const due = ((4 * 45000 + 2 * 4900) * 9) / 10;
    assert.deepEqual(await call('GET', '/orders?state=paid'), [200, [{ id: 1, state: 'paid', total: due }]]);
    assert.match((await call('POST', '/orders/1/lines', { sku: 'lamp', count: 1 }))[1], /^id: This order is paid\./);
    const late = await ask('POST', '/v1/orders/1/pay', { card: 'tok_1' });
    assert.deepEqual([late.status, late.again], [429, '3600']);

    // Who takes the money was down. The charge comes again, the same one, and no second.
    await until(() => charges.length === 2);
    assert.deepEqual(charges[1], charges[0]);
    assert.deepEqual(charges[0][1], { order: 1, card: 'tok_1', cents: due });
    assert.deepEqual(
      (await call('GET', '/waiting'))[1].map((x) => x.id),
      [1],
    );
    assert.deepEqual(await call('POST', '/orders/1/ship'), [200, []]);
    await until(() => notes().length === 2);
    assert.deepEqual(notes().sort(), ['"Order 1 is on its way."', '"Order 1 is paid."']);
    assert.equal(charges.length, 2);

    // Somebody else, whose orders are their own.
    const eve = { email: 'eve@x', name: 'Eve', password: 'correct horse' };
    assert.deepEqual(await call('POST', '/people', { ...eve, password: 'short' }), [400, 'password: At least eight characters.']);
    assert.deepEqual(await call('POST', '/people', eve), [200, 2]);
    assert.equal((await call('POST', '/people', eve))[0], 400);
    assert.equal((await signIn('eve@x')).status, 303);
    assert.equal((await call('GET', '/orders/1'))[0], 404);
    assert.equal((await call('POST', '/orders/1/lines', { sku: 'lamp', count: 1 }))[0], 404);
    assert.deepEqual(await call('GET', '/orders'), [200, []]);
    assert.equal((await call('GET', '/waiting'))[0], 403);
  } finally {
    close();
  }
});

test('its words are the words of the workshop', () => {
  const words = (name) => readFileSync(join(ROOT, 'examples', name, 'web.lang.bs'), 'utf8');
  assert.equal(words('store'), words('workshop'));
});
