/** The workshop as it is: a whole app whose web is in a language of its own, used by a customer, by staff and by a program. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { files, ROOT, work } from './fixtures.mjs';

test('a repair goes from booked to billed', async () => {
  const app = work('workshop');
  cpSync(join(ROOT, 'examples/workshop'), app, { recursive: true, filter: (from) => !/\/(gen|\.blood|app\.db.*)$/.test(from) });
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 24000 + (process.pid % 2000);
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), {
    cwd: app,
    env: { ...process.env, PORT: String(port), LEAD: 'ada@x', PASSWORD: 'correct horse' },
  });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  const until = async (what) => {
    for (let i = 0; !what(); i++) {
      assert.ok(i < 150, said);
      await new Promise((go) => setTimeout(go, 100));
    }
  };
  const texts = () => {
    const at = join(app, 'texts/555010123');
    return files(at).map((f) => readFileSync(join(at, f), 'utf8'));
  };
  let cookie = '';
  const ask = async (method, path, body, headers = {}) => {
    const answer = await fetch(site + path, { method, body, headers: { cookie, accept: 'text/html', ...headers }, redirect: 'manual' });
    return { status: answer.status, to: answer.headers.get('location'), set: answer.headers.get('set-cookie'), text: await answer.text() };
  };
  const post = (path, fields) => ask('POST', path, new URLSearchParams(fields));
  const api = async (method, path, body) => {
    const got = await ask(method, `/api${path}`, body && JSON.stringify(body), {
      accept: 'application/json',
      'content-type': 'application/json',
    });
    return [got.status, got.text ? JSON.parse(got.text) : got.text];
  };
  try {
    await until(() => /http:/.test(said));

    // A customer books. What is not right comes back as it was typed.
    const booking = { name: 'Bo', phone: '555010123', bike: 'Brompton', fault: 'front brake rubs' };
    const short = await post('/', { ...booking, phone: '12' });
    assert.equal(short.status, 422);
    assert.match(short.text, /value="Brompton".*|We need a number we can text\./);
    assert.equal((await post('/', booking)).to, '/thanks');
    await until(() => texts().length === 1);
    assert.match(texts()[0], /We have your Brompton\./);

    // Nobody else sees the bench, by page or by program.
    assert.equal((await ask('GET', '/bench')).to, '/sign-in');
    assert.equal((await api('GET', '/jobs'))[0], 401);
    assert.equal((await post('/sign-in', { email: 'ada@x', password: 'wrong' })).status, 422);
    const signed = await post('/sign-in', { email: 'ada@x', password: 'correct horse' });
    assert.equal(signed.to, '/bench');
    cookie = signed.set.split(';')[0];
    assert.match((await ask('GET', '/bench')).text, /<li class="urgent"><a href="\/jobs\/1">Brompton<\/a>/);

    // A program adds a part and reads it back: made, refused, missing, and done with nothing to say.
    assert.deepEqual(await api('POST', '/parts', { sku: 'pad', name: 'Brake pad', price: 1250 }), [201, 1]);
    const [status, why] = await api('POST', '/parts', { sku: 'pad', name: 'Again', price: 0 });
    assert.deepEqual([status, why.errors], [422, { sku: ['There is a part with that number.'], price: ['A price is in cents, from 1.'] }]);
    assert.deepEqual(await api('PATCH', '/parts/pad', { more: 5 }), [204, '']);
    assert.equal((await api('GET', '/parts/pad'))[1].left, 5);
    assert.deepEqual(await api('PATCH', '/parts/nothing', { more: 5 }), [404, { errors: { request: ['There is nothing here.'] } }]);
    assert.equal((await api('GET', '/parts/nothing'))[0], 404);
    assert.equal((await api('GET', '/jobs/9'))[0], 404);
    assert.deepEqual(await api('GET', '/jobs/x'), [400, { errors: { request: ['`id` is a whole number'] } }]);
    assert.equal(
      (await ask('PATCH', '/api/parts/pad', '{"more":1}', { origin: 'https://elsewhere.example', 'content-type': 'application/json' }))
        .status,
      403,
    );

    // Two pads, a price, and a customer who agrees.
    assert.equal((await post('/jobs/1/parts', { sku: 'pad', count: '2' })).to, '/jobs/1');
    assert.match((await ask('GET', '/jobs/1')).text, /2 × Brake pad: 25\.00/);
    const none = await post('/jobs/1/parts', { sku: 'pad', count: '9' });
    assert.deepEqual([none.status, /There are 3 left\./.test(none.text)], [422, true]);
    assert.deepEqual(await api('GET', '/parts/worn'), [200, [{ name: 'Brake pad', used: 2, sold: 2500 }]]);
    assert.equal((await post('/jobs/1/quote', { labour: '3005' })).to, '/bench');
    await until(() => texts().length === 2);
    assert.ok(
      texts().some((t) => t.includes('comes to 55.05.')),
      texts().join('\n'),
    );
    const late = await post('/jobs/1/parts', { sku: 'pad', count: '1' });
    assert.equal(late.status, 422);
    assert.match(late.text, /The price of this is out already\./);
    await post('/jobs/1/done');
    assert.equal((await api('GET', '/jobs/1'))[1].state, 'quoted', 'nothing is done before they agree');
    await post('/jobs/1/answer', { says: 'agreed' });
    await post('/jobs/1/done');
    await until(() => texts().length === 3 && files(join(app, 'invoices')).length === 1);
    const bill = JSON.parse(readFileSync(join(app, 'invoices', files(join(app, 'invoices'))[0]), 'utf8'));
    assert.deepEqual([bill.state, bill.labour, bill.lines[0].cost, bill.bike.customer.name], ['done', 3005, 2500, 'Bo']);
    assert.deepEqual((await api('GET', '/jobs'))[1], []);
    assert.equal((await api('GET', '/jobs?only=done'))[1].length, 1);

    // The bank tells of one payment twice, in two files, and of one for no job.
    const drop = (folder, name, what) => {
      mkdirSync(join(app, folder), { recursive: true });
      writeFileSync(join(app, 'a.tmp'), JSON.stringify(what));
      renameSync(join(app, 'a.tmp'), join(app, folder, name));
    };
    const odd = () => files(join(app, 'look-at-these'));
    drop('payments', '1.json', { reference: 'x1', job: 1 });
    drop('payments', '2.json', { job: 1, reference: 'x1' });
    drop('payments', '3.json', { reference: 'x2', job: 99 });
    await until(() => odd().length > 0);
    assert.deepEqual(JSON.parse(readFileSync(join(app, 'look-at-these', odd()[0]), 'utf8')), { reference: 'x2', job: 99 });
    assert.equal((await api('GET', '/jobs/1'))[1].paid, true);

    // A delivery is a file too.
    drop('deliveries', 'box.json', [{ sku: 'pad', count: 7 }]);
    let left = 0;
    for (let i = 0; left !== 10 && i < 60; i++) {
      left = (await api('GET', '/parts/pad'))[1].left;
      await new Promise((go) => setTimeout(go, 100));
    }
    assert.equal(left, 10);

    // Requests are worked on side by side, over connections of their own, and of many changes at once none is lost.
    const many = await Promise.all(Array.from({ length: 120 }, () => api('PATCH', '/parts/pad', { more: 1 })));
    assert.deepEqual([...new Set(many.map((x) => x[0]))], [204]);
    assert.equal((await api('GET', '/parts/pad'))[1].left, 130);

    // What shares its port shares it with itself only: another copy of the app is told it cannot have it.
    const other = spawnSync(join(app, 'gen/app'), {
      cwd: app,
      env: { ...process.env, PORT: String(port), DATABASE: 'other.db' },
      encoding: 'utf8',
      timeout: 20_000,
    });
    assert.equal(other.status, 1, other.stderr);
    assert.match(other.stderr, /port \d+ cannot be listened on/);

    // Only who leads takes others on, and changes the stock.
    assert.equal((await post('/people', { email: 'eve@x', name: 'Eve', password: 'longer than' })).to, '/people');
    const eve = await post('/sign-in', { email: 'eve@x', password: 'longer than' });
    cookie = eve.set.split(';')[0];
    assert.equal((await ask('GET', '/people')).status, 403);
    assert.equal((await api('PATCH', '/parts/pad', { more: 1 }))[0], 403);
    assert.equal((await api('GET', '/parts'))[0], 200);

    // A bike that came in without a job, and from then on the two are not numbered alike: what is told is told of the job.
    const db = new DatabaseSync(join(app, 'app.db'));
    db.exec("pragma busy_timeout=5000; insert into bike (customer_id, model) select customer_id, 'Spare' from bike limit 1");
    db.close();
    const before = texts().length;
    assert.equal((await post('/', { ...booking, bike: 'Gazelle' })).to, '/thanks');
    await until(() => texts().length > before);
    assert.ok(texts().some((x) => /We have your Gazelle\./.test(x)));
  } finally {
    server.kill();
  }
});
