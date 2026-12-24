/** `CHEATSHEET.md` is an app: every sample in it is held to the others, built and run, so what somebody copies from it works. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

test('what the sheet says is an app that runs', async () => {
  const app = work('sheet');
  const sheet = readFileSync(join(ROOT, 'CHEATSHEET.md'), 'utf8');
  const files = [...sheet.matchAll(/```\n(\/\/ (\S+\.bs).*?)```/gs)].map(([, text, name]) => {
    writeFileSync(join(app, name), text);
    return name;
  });
  assert.equal(files.length, sheet.split('```').length >> 1);
  const bs = (...args) => {
    const r = spawnSync(compiler(), args, { cwd: app, encoding: 'utf8', maxBuffer: 1 << 28 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  };
  bs('check', ...files);
  // Its screens are an app of their own, which test/ui.test.mjs builds with RaktUI.
  for (const x of ['orders.ui.bs', 'counter.ui.bs']) rmSync(join(app, x));
  // What stands around it is the same for any app.
  for (const x of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'test/apps/bills', x), join(app, x));
  writeFileSync(
    join(app, 'main.blood'),
    readFileSync(join(ROOT, 'test/apps/bills/main.blood'), 'utf8')
      .replace('bills.model', 'bakery.model')
      // It asks others over HTTP, which this one does not.
      .replace('std.tasks.PoolTasks }', 'std.tasks.PoolTasks, http.DnsLookup, http.ClientFetch(http.ClientFetchConfig {}) }')
      .replace('std.tasks.Tasks, sql.Db }', 'std.tasks.Tasks, sql.Db, http.Client }'),
  );
  bs('build', '--dev', '-o', 'gen/app');

  const port = await new Promise((go) => {
    const free = createServer().listen(0, '127.0.0.1', () => {
      const { port: found } = free.address();
      free.close(() => go(found));
    });
  });
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: 'app.db' } });
  let heard = '';
  server.stderr.on('data', (d) => (heard += d));
  const until = async (what) => {
    for (let i = 0; !what(); i += 1) {
      assert.ok(i < 200 && server.exitCode === null, heard);
      await new Promise((go) => setTimeout(go, 50));
    }
  };
  let cookie = '';
  const site = `http://127.0.0.1:${port}`;
  const ask = async (method, path, body, json) => {
    const answer = await fetch(site + path, {
      method,
      redirect: 'manual',
      headers: { cookie, accept: json ? 'application/json' : 'text/html', ...(body && json && { 'content-type': 'application/json' }) },
      body: body && (json ? JSON.stringify(body) : new URLSearchParams(body)),
    });
    // Kept as a browser keeps it: not at all when it is to last no time.
    const set = answer.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0;/.test(set) ? '' : set.split(';')[0];
    const text = await answer.text();
    return [answer.status, json ? JSON.parse(text) : (answer.headers.get('location') ?? text.replaceAll('<!-- -->', ''))];
  };
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  try {
    await until(() => heard.includes('http:'));
    const db = new DatabaseSync(join(app, 'app.db'));
    // The app may be writing: this waits for it.
    db.exec('pragma busy_timeout = 5000');
    db.exec(`INSERT INTO "cake" ("name", "price", "kind", "left") VALUES ('Tart', 1250, 'sweet', 30), ('Quiche', 900, 'savoury', 4)`);
    assert.match((await ask('GET', '/?kind=savoury'))[1], /Cakes, only savoury.*Quiche<\/a> 9\.00 €/s);
    assert.match(
      (await ask('POST', '/join', { email: 'ada', name: 'Ada', password: 'correct horse' }))[1],
      /value="ada".*That address will not do/s,
    );
    assert.deepEqual(await ask('POST', '/join', { email: 'ada@x', name: 'Ada', password: 'correct horse' }), [303, '/mine']);

    assert.match((await ask('POST', '/order/1', { on: day(1), count: 6 }))[1], /We need 3 days for that\./);
    assert.match((await ask('POST', '/order/2', { on: day(2), count: 5 }))[1], /There are 4 left\./);
    // A rule tells its own reason, where the check says none.
    const sunday = [3, 4, 5, 6, 7, 8, 9].find((n) => new Date(day(n)).getUTCDay() === 0);
    assert.match((await ask('POST', '/order/1', { on: day(sunday), count: 6 }))[1], /We are closed on Sundays\./);
    assert.deepEqual(await ask('GET', '/cakes'), [303, '/']);
    assert.deepEqual(await ask('POST', '/order/1', { on: day(sunday === 3 ? 4 : 3), count: 6 }), [303, '/mine']);
    assert.match((await ask('GET', '/mine'))[1], /Hello Ada.*6 cakes for .*, new.*6 × Tart/s);
    // One of them is not to be had, so none is taken.
    const wants = (n) => ({
      on: day(0),
      wants: [
        { cake: 1, count: 2 },
        { cake: 2, count: n },
      ],
    });
    assert.deepEqual((await ask('POST', '/api/orders', wants(5), true))[1].errors, { wants: ['We have not got all of that.'] });
    assert.deepEqual(await ask('POST', '/api/orders', wants(1), true), [201, 2]);
    assert.deepEqual(
      (await ask('GET', '/api/cakes', undefined, true))[1].map((x) => x.left),
      [3, 22],
    );
    const off = (await ask('GET', '/api/off?total=20000', undefined, true))[1];
    assert.deepEqual([off.answer, off.because], [2000, 'a tenth off a large order']);

    assert.equal((await ask('POST', '/orders/2/pay'))[0], 403);
    db.exec(`UPDATE "person" SET "staff" = 1`);
    assert.deepEqual(await ask('POST', '/orders/2/pay'), [303, '/today']);
    // One change in another: of what cannot be had whole, nothing is kept, and what can is paid for at once.
    const rows = () => Object.values(db.prepare('SELECT count(*), sum("state" = \'paid\') FROM "order"').get());
    assert.equal((await ask('POST', '/api/desk/orders', wants(50), true))[0], 422);
    assert.deepEqual(rows(), [2, 1]);
    assert.deepEqual(await ask('POST', '/api/desk/orders', { on: day(0), wants: [{ cake: 1, count: 1 }] }, true), [200, true]);
    assert.deepEqual(rows(), [3, 2]);
    assert.match((await ask('GET', '/today'))[1], /3 cakes for .*, paid/s);
    const { code } = db.prepare('SELECT "code" FROM "order" WHERE "id" = 1').get();
    assert.match((await ask('GET', `/orders/${code}`))[1], /<title>Order 1<\/title>/);
    assert.equal((await ask('GET', '/orders/nobody'))[0], 404);
    await until(() => heard.includes('order 1') && heard.includes('order 2 is paid'));
  } finally {
    if (server.exitCode === null) await new Promise((go) => server.once('exit', go).kill());
  }
});
