/** The example app as it is: pages, an API, files, queues and topics over one SQLite file. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compiler } from '../bs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'examples/orders');
const port = 18000 + (process.pid % 2000);
const site = `http://127.0.0.1:${port}`;
mkdirSync(join(root, 'dist'), { recursive: true });
const cwd = mkdtempSync(join(root, 'dist/orders-'));
let server;
let said = '';

/** Asks until it is so: what a worker does is done a moment later. */
const until = async (what, ask) => {
  for (let i = 0; i < 100; i++) {
    const got = await ask();
    if (got) return got;
    await new Promise((go) => setTimeout(go, 100));
  }
  assert.fail(`${what} did not happen:\n${said}`);
};
const page = async (path) => (await fetch(site + path)).text();
/** What the files of a folder hold, once there is one: the folder is there a moment before its first file. */
const file = (dir) => {
  if (!existsSync(join(cwd, dir))) return;
  const names = readdirSync(join(cwd, dir)).filter((f) => !f.startsWith('.'));
  if (names.length) return names.map((f) => readFileSync(join(cwd, dir, f), 'utf8'));
};

before(async () => {
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  cpSync(join(app, 'public'), join(cwd, 'public'), { recursive: true });
  mkdirSync(join(cwd, 'inbox'));
  server = spawn(join(app, 'gen/app'), { cwd, env: { ...process.env, PORT: String(port) } });
  server.stderr.on('data', (d) => (said += d));
  await until('starting', () => said.includes(site));
});
after(() => server?.kill('SIGKILL'));

const ada = { name: 'Ada <b>', email: 'ada@example.com', country: 'IN', total: 12550, lines: [{ sku: 'tea', count: 2 }] };

test('an order by the API is placed by the rules, and shown', async () => {
  const r = await fetch(`${site}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-correlation-id': 'from-me' },
    body: JSON.stringify(ada),
  });
  assert.equal(r.status, 202);
  assert.equal(await r.json(), 'from-me');
  assert.equal(r.headers.get('x-correlation-id'), 'from-me');
  await until('the order', async () => (await page('/')).includes('1 orders'));
  assert.match(said, /incoming from-me: order 1 from the api, by post/);
  assert.match(await page('/orders/1'), /<p>For Ada &lt;b&gt;, to IN, by post\.<\/p><ul><li>2 × tea<\/li><\/ul>/);
  assert.deepEqual(await until('the file', () => file('outbox/post')), ['1']);
});

test('an order by a file is the same order, and a bad file is set aside', async () => {
  writeFileSync(join(cwd, 'part'), JSON.stringify({ ...ada, total: 250000 }));
  renameSync(join(cwd, 'part'), join(cwd, 'inbox/a.json'));
  writeFileSync(join(cwd, 'inbox/b.json'), '{"name":1}');
  assert.deepEqual(await until('the file', () => file('outbox/courier')), ['2']);
  assert.match(said, /order 2 from files, by courier/);
  await until('the refusal', () => /inbox .*b\.json.*this is no Incoming/.test(said));
  assert.deepEqual(readdirSync(join(cwd, 'inbox')), ['.done']);
});

test('a payment is told to each route that reads of it', async () => {
  const pay = () => fetch(`${site}/orders/1/pay`, { method: 'POST', redirect: 'manual' });
  const r = await pay();
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/orders/1');
  await pay();
  assert.match(await page('/orders/1'), /<p class="paid">Paid<\/p>/);
  await until('the thanks', () => said.includes('thank whoever ordered 1'));
  assert.deepEqual(await until('the receipt', () => file('receipts')), ['"Order 1 is paid"']);
});

test('what cannot be asked is refused', async () => {
  const code = async (path, init) => (await fetch(site + path, init)).status;
  assert.equal(await code('/orders/99'), 404);
  assert.equal(await code('/orders/none'), 400);
  assert.equal(await code('/nowhere'), 404);
  assert.equal(await code('/api/orders', { method: 'POST', body: '{', headers: { 'content-type': 'application/json' } }), 400);
  // Whoever sends an order is told all that is wrong with it, by the names it has them by.
  const refused = async (body) => {
    const r = await fetch(`${site}/api/orders`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(r.status, 422);
    return Object.entries((await r.json()).errors).map(([name, says]) => [name, ...says]);
  };
  assert.deepEqual(
    (await refused({ name: 'x', total: 'much' })).map(([name, why]) => `${name}: ${why}`),
    ['email: This is needed.', 'country: This is needed.', 'total: This is a whole number.', 'lines: This is needed.'],
  );
  assert.deepEqual(await refused({ ...ada, email: 'ada', lines: [] }), [
    ['email', 'This is no e-mail address.'],
    ['lines', 'An order has a line at least.'],
  ]);
  assert.equal(await code('/orders/2/pay', { method: 'POST', headers: { origin: 'https://elsewhere.example' } }), 403);
  assert.equal(await code('/assets/site.css'), 200);
  assert.equal(await code('/assets/..%2forders.db'), 400);
  assert.equal(await code('/assets/%2e%2e/orders.db'), 404);
});
