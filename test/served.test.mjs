/** Resources with three places behind them, the app's own tables, a bank and an old database, served in a line each. */
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const pg = process.env.BS_TEST_PG;
const APP = join(ROOT, 'test/apps/clients');
const copy = (name) => {
  const app = work(name);
  cpSync(APP, app, { recursive: true, filter: (f) => !/^(gen|\.blood)$/.test(basename(f)) });
  return app;
};

/** Whoever has the cards. Customer 1 has one, and what was asked is in `seen`. */
const bank = async () => {
  const state = { limit: 5000, down: false };
  const seen = [];
  const server = createServer(async (asked, answer) => {
    let body = '';
    for await (const d of asked) body += d;
    seen.push(`${asked.method} ${asked.url}${body}`);
    const say = (status, what) => answer.writeHead(status).end(what === undefined ? '' : JSON.stringify(what));
    if (state.down) return say(503);
    if (asked.method === 'POST') state.limit = JSON.parse(body).limit;
    if (asked.url.startsWith('/v1/orders/')) return say(200, 1200);
    return asked.url.startsWith('/v1/customers/1/') ? say(200, { id: 'c1', limit: state.limit }) : say(404);
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  return { state, seen, server, port: server.address().port };
};

test('a resource is served in a line, whatever is behind it', async (t) => {
  const there = await bank();
  t.after(() => there.server.close());
  const app = copy('clients');
  const file = join(app, 'customers.resource.bs');
  writeFileSync(file, readFileSync(file, 'utf8').replace('https://bank.example', `http://127.0.0.1:${there.port}`));
  const built = spawnSync(bs, ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);

  for (const kind of ['SQLite', 'Postgres']) {
    const skip = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';
    await t.test(kind, { skip }, async () => {
      const cwd = work('clients-run');
      const old = new DatabaseSync(join(cwd, 'old.db'));
      old.exec(`CREATE TABLE invoice (id INTEGER PRIMARY KEY, customer INTEGER, cents INTEGER, paid INTEGER, note TEXT);
        INSERT INTO invoice VALUES (7, 1, 500, 1, 'a chair'), (8, 1, 250, 1, NULL), (9, 1, 90, 0, NULL), (10, 3, 1, 1, NULL)`);
      let db = join(cwd, 'app.db');
      if (kind === 'Postgres') {
        const name = `bs_clients_${process.pid}`;
        assert.equal(spawnSync('psql', [pg, '-qc', `create database ${name}`], { encoding: 'utf8' }).stderr, '');
        const url = new URL(pg);
        url.pathname = name;
        db = url.href;
      }
      Object.assign(there.state, { limit: 5000, down: false });
      const port = 22000 + (process.pid % 2000) + (kind === 'SQLite' ? 0 : 1);
      const server = spawn(join(app, 'gen/app'), {
        cwd,
        env: { ...process.env, PORT: `${port}`, DATABASE: db, OLD: 'old.db', BANK_KEY: 'b1' },
      });
      let said = '';
      server.stderr.on('data', (d) => (said += d));
      const until = async (what) => {
        for (let i = 0; !(await what()); i++) {
          assert.ok(i < 200, said);
          await new Promise((go) => setTimeout(go, 50));
        }
      };
      const at = `http://127.0.0.1:${port}`;
      const signed = async (email) => {
        const answer = await fetch(`${at}/sign-in`, {
          method: 'POST',
          redirect: 'manual',
          body: new URLSearchParams({ email, password: 'correct horse' }),
        });
        assert.equal(answer.status, 303);
        const cookie = answer.headers.getSetCookie()[0].split(';')[0];
        return async (method, path, body) => {
          const got = await fetch(at + path, {
            method,
            body: body && JSON.stringify(body),
            headers: { cookie, accept: 'application/json', 'content-type': 'application/json' },
          });
          const text = await got.text();
          return [got.status, text && JSON.parse(text)];
        };
      };
      try {
        await until(() => said.includes('http:'));
        const [ada, bo] = [await signed('Ada@x'), await signed('Bo@x')];
        const one = { id: 1, name: 'Ada', email: 'Ada@x' };

        // The app's own.
        assert.deepEqual(await ada('GET', '/v1/customers'), [200, [one, { id: 2, name: 'Bo', email: 'Bo@x' }]]);
        assert.equal((await ada('GET', '/v1/customers?like=Bo'))[1].length, 1);
        assert.deepEqual(await ada('GET', '/v1/customers/1'), [200, one]);
        assert.equal((await ada('GET', '/v1/customers/99'))[0], 404);
        assert.deepEqual(await ada('PATCH', '/v1/customers/2', { name: 'Beau' }), [200, { id: 2, name: 'Beau', email: 'Bo@x' }]);
        assert.equal((await ada('PATCH', '/v1/customers/99', { name: 'Nobody' }))[0], 404);
        assert.equal((await ada('PATCH', '/v1/customers/2', {}))[0], 422);
        assert.equal((await bo('GET', '/v1/customers'))[0], 403);

        // Another database's, which is read by the names of its columns.
        const past = [
          { id: 7, cents: 500, paid: true, note: 'a chair' },
          { id: 8, cents: 250, paid: true, note: null },
          { id: 9, cents: 90, paid: false, note: null },
        ];
        assert.deepEqual(await ada('GET', '/v1/customers/1/past'), [200, past]);
        assert.deepEqual(await ada('GET', '/v1/customers/1/spent'), [200, 750]);
        assert.deepEqual(await ada('GET', '/v1/customers/1/last'), [200, past[2]]);
        assert.deepEqual(await ada('GET', '/v1/customers/2/past'), [200, []]);
        assert.equal((await ada('GET', '/v1/customers/2/last'))[0], 404);
        // There is somebody 3 in the old books and nobody here, so nothing is told of them.
        assert.equal((await ada('GET', '/v1/customers/3/past'))[0], 404);

        // The bank's, asked once an hour, and again when what it says was changed. What is not there is not kept.
        there.seen.length = 0;
        for (let i = 0; i < 3; i++) assert.deepEqual(await ada('GET', '/v1/customers/1/card'), [200, { id: 'c1', limit: 5000 }]);
        for (let i = 0; i < 2; i++) assert.equal((await ada('GET', '/v1/customers/2/card'))[0], 404);
        assert.deepEqual(there.seen, ['GET /v1/customers/1/card', ...Array(2).fill('GET /v1/customers/2/card')]);

        // All three as one, and the bank is not missed while what it said is good.
        there.state.down = true;
        assert.deepEqual(await ada('GET', '/v1/customers/1/whole'), [200, { who: one, card: { id: 'c1', limit: 5000 }, past, spent: 750 }]);
        there.state.down = false;

        // The one written out stands in place of what is served.
        assert.equal((await ada('POST', '/v1/customers/1/raise', { limit: 0 }))[0], 422);
        assert.deepEqual(await ada('POST', '/v1/customers/1/raise', { limit: 9000 }), [202, 9000]);
        await until(() => /the bank gives 1 9000/.test(said));
        assert.deepEqual(await ada('GET', '/v1/customers/1/card'), [200, { id: 'c1', limit: 9000 }]);

        // Everybody has their own, and somebody else's is not there for anything.
        const made = { id: 1, place: 'Oslo', state: 'open' };
        assert.deepEqual(await bo('POST', '/v1/orders', { place: 'Oslo' }), [201, made]);
        assert.deepEqual(await bo('POST', '/v1/orders', { place: 'Rome', who: 1 }), [201, { id: 2, place: 'Rome', state: 'open' }]);
        assert.equal((await bo('GET', '/v1/orders?who=1'))[1].length, 2);
        assert.deepEqual(await ada('GET', '/v1/orders'), [200, []]);
        for (const [method, path, body] of [
          ['GET', ''],
          ['GET', '/charged'],
          ['PATCH', '', { place: 'Here' }],
          ['POST', '/send-off', {}],
          ['DELETE', ''],
        ])
          assert.equal((await ada(method, `/v1/orders/1${path}`, body))[0], 404, method + path);
        assert.deepEqual(await bo('GET', '/v1/orders/1'), [200, made]);
        assert.deepEqual(await bo('GET', '/v1/orders/1/charged'), [200, 1200]);
        assert.deepEqual(await bo('PATCH', '/v1/orders/1', { place: 'Bergen' }), [200, { ...made, place: 'Bergen' }]);
        assert.deepEqual(await bo('POST', '/v1/orders/1/send-off', {}), [200, { ...made, place: 'Bergen', state: 'sent' }]);
        assert.deepEqual(
          (await bo('GET', '/v1/orders?state=sent'))[1].map((x) => x.id),
          [1],
        );
        assert.deepEqual(await bo('DELETE', '/v1/orders/1'), [204, '']);
        assert.equal((await bo('GET', '/v1/orders/1'))[0], 404);

        // A column that is gone is told by its name.
        old.exec('ALTER TABLE invoice RENAME COLUMN note TO remark');
        assert.equal((await ada('GET', '/v1/customers/1/past'))[0], 500);
        assert.match(said, /old cannot answer SELECT id, cents, paid, note FROM invoice/);
      } finally {
        server.kill('SIGKILL');
        old.close();
      }
    });
  }
});

test('what a resource cannot be, and what cannot be served, is said where it is written', async () => {
  const run = (args, cwd) => new Promise((go) => execFile(bs, args, { cwd }, (_, out, err) => go(out + err)));
  const shop = readFileSync(join(APP, 'shop.model.bs'), 'utf8');
  const say = async (body, web, kind = 'route') => {
    const dir = work('served');
    writeFileSync(join(dir, 'shop.model.bs'), shop);
    writeFileSync(
      join(dir, 'a.resource.bs'),
      body.startsWith('import') ? body : `import "shop.model.bs"\nsource bank at "https://b.example"\nsource old\n${body}\n`,
    );
    if (web) writeFileSync(join(dir, `f.${kind}.bs`), `import "a.resource.bs"\n${web}\n`);
    return (await run(['check', web ? `f.${kind}.bs` : 'a.resource.bs'], dir)).split('\n')[0];
  };
  const read = (call) => `resource c of Customer {\n  read customer(id: int) -> Customer? from customer_by(id)\n  ${call}\n}`;
  const one = read('read all() -> [Customer] from search("")');
  const mine = (call) => `resource o of Kept {\n  read order(which: int, who: int) -> Kept? from order_of(which, who)\n  ${call}\n}`;
  const HELD = 'import "shop.model.bs"\nsignin me from person find by_email at "/in" out "/out" then "/"\napi "/v" for me { serve o at "/o" who=me.id }';
  const cases = [
    [say(read('read x(id: int) -> Kept? from customer_by(id)')), /^a\.resource\.bs:6:\d+: expected Kept\? here, and this is Customer\?/],
    [say(read('read x(id: int) from remove(id)')), /expected `->` here/],
    [say(read('read x(id: int) -> int from open(id, "x")')), /a `read` changes nothing, and this does: it is a `do`/],
    [say(read('do x(id: int) from customer_by(id)')), /`customer_by` changes nothing: this is a `read`/],
    [say(read('read x(id: int) -> int from 3')), /^a\.resource\.bs:6:8: `x` takes `id` and does nothing with it/],
    [say(read('read x(id: int) -> int from old "SELECT 1"')), /`x` takes `id` and does nothing with it/],
    [say(read('do x(id: int) -> int from 1')), /a `do` is one call of what changes something/],
    [
      say(read('delete a(id: int) from remove(id)\n  delete b(id: int) from remove(id)')),
      /a resource has one `delete`: another way to do it is a `do`/,
    ],
    [say(read('read x(id: int) -> int from get "/x/{id}"')), /`get` of whom\? Say it as `bank\.get "\/…"`/],
    [say(read('read x(id: int) -> int from bnk.get "/x/{id}"')), /there is no source `bnk`; did you mean bank\?/],
    [say(read('read x(id: int) -> int from bank "/x/{id}"')), /say how `bank` is asked: `bank\.get "\/…"`/],
    [say(read('read x(id: int) -> int from old.get "/x"')), /`old` is a database, which is asked in SQL/],
    [say(read('read x(id: int) -> int from old "DELETE FROM a"')), /`old` is another's database, which is only read/],
    [say(read('do x(id: int) from old "SELECT 1"')), /which is only read/],
    [say(read('read x(id: int) -> [int] from old "SELECT a FROM b WHERE c = ?"')), /written in its place, as "… WHERE id = \{id\}"/],
    [
      say(read('read x(id: int) -> [Person] from old "SELECT 1"')),
      /a column has a text, a number or a bool, and `Person\.secret` is secret/,
    ],
    [say(read('read x(id: int) -> int from old "SELECT {idd}"')), /there is no `idd` here; did you mean id\?/],
    [say(read('read x(id: int) -> Customer? from customer_by(id) keep 1h')), /`keep` is for what an API answers/],
    [say(read('read x(id: int) -> int from bank.get "/x" keep "soon"')), /how long is written with no quotes/],
    [say(read('read again(id: int) -> Customer? from again(id)')), /there is no function `again`/],
    [say(one, 'api "/v" { serve c at "/c" }'), /^$/],
    [say(one, 'api "/v" { serve d at "/c" }'), /^f\.route\.bs:2:18: there is no resource `d`; did you mean c\?/],
    [say(one, 'api "/v" { serve c at "c/" }'), /a resource is served under an address such as "\/customers"/],
    [say(one, 'api "/v" { serve c at "/c" whom=1 }'), /nothing `c` has takes a `whom`/],
    [say(one, 'api "/v" { serve c at "/c" id="1" }'), /^f\.route\.bs:2:\d+: expected int here, and this is text/],
    [
      say(read('do told(id: int) from bank.post "/x"'), 'api "/v" { serve c at "/c" }'),
      /^f\.route\.bs:2:18: `told` changes what is somebody else's.*send to a `queue`/,
    ],
    [
      say(read('do told(id: int) from bank.post "/x"'), 'api "/v" { serve c at "/c"  post "/c/{which}/told" (which: int) { reply 1 } }'),
      /^$/,
    ],
    [say(read('read person_(id: int) -> int from id')), /a name neither starts nor ends with `_`/],
    [
      say('resource c {\n  delete gone(id: int) from remove(id)\n}', 'api "/v" { serve c at "/c" }'),
      /has a `delete`, and nothing says which one/,
    ],
    [
      say(read('delete gone(what: int) from remove(what)'), 'api "/v" { serve c at "/c" }'),
      /`gone` is a `delete`, and does not take the `id`/,
    ],
    // What is held to whoever asks is held to them in all of it: a name that differs does not open the rest.
    [
      say(mine('read charged(id: int) -> int? from bank.get "/o/{id}"'), HELD),
      /^f\.route\.bs:4:\d+: `charged` takes no `who`, and is not about one, which is found by its `which`: it would tell anybody of what is somebody else's\. Have it take that, or write get "\/v\/o\/charged" out/,
    ],
    [say(mine('read charged(which: int) -> int? from bank.get "/o/{which}"'), HELD), /^$/],
    [say(mine('read states() -> int from 3'), HELD), /`states` takes no `who`/],
    [say(mine('read states() -> int from 3'), HELD.replace(' }', '  get "/o/states" -> states() }')), /^$/],
    // A function that is here already is one of a resource's by its name.
    [
      say(
        'resource c of Customer {\n  read search\n  read customer_by\n  change set_name\n  delete remove\n}',
        'api "/v" { serve c at "/c" }',
      ),
      /^$/,
    ],
    [say(read('read serch')), /^a\.resource\.bs:6:\d+: there is no function `serch` here to take as it is; did you mean search\?/],
    [say(read('read remove')), /a `read` changes nothing, and `remove` does: it is a `do`/],
    [say(read('delete customer_by')), /`customer_by` changes nothing: this is a `read`/],
    // What comes by two files is one.
    [say(one, 'import "shop.model.bs"\napi "/v" { get "/c" (id: int) -> customer_by(id) }'), /^$/],
    [
      say(read('read whole(id: int) -> Person? from person(id)'), 'api "/v" { serve c at "/c" }'),
      /`Person\.secret` is a secret, and would be sent with this/,
    ],
  ];
  for (const [i, [said, says]] of cases.entries()) assert.match(await said, says, `case ${i}`);

  // What a line stands for can be read.
  const shown = await run(['expand', 'front.route.bs'], APP);
  assert.match(
    shown,
    /from patch "\/v1\/orders\/\{id\}" \(id: int, place: text\) for me given order\(id, me\.id\) do move\(id, place\) reply order\(id, me\.id\)/,
  );
  assert.match(shown, /from post "\/v1\/orders" \(place: text\) for me reply order\(do begin\(me\.id, place\), me\.id\) status 201/);
  assert.equal(shown.match(/from post "\/v1\/customers\/\{id\}\/raise"/g).length, 1);
});
