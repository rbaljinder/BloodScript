/** Data that somebody else keeps, read and written as if it were ours: over a real database, and a bank that is slow and fails. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { Agent, createServer, request } from 'node:http';
import { connect } from 'node:net';
import { basename, join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const pg = process.env.BS_TEST_PG;

/** Whoever has the cards. `seen` is all that was asked of them, `slow` how long they take, and `most` how many they had at once. */
const bank = async () => {
  const seen = [];
  const taken = new Map();
  const state = { slow: 0, down: 0, refuse: 0, now: 0, most: 0 };
  const cards = [
    { id: 'c/1', owner: 'Ada & co', limit: 5000, colour: 'red' },
    { id: 'c2', owner: 'Bo', limit: null },
    { id: 'c3', owner: 'Bo' },
  ];
  const server = createServer(async (asked, answer) => {
    let body = '';
    for await (const d of asked) body += d;
    const url = new URL(asked.url, 'http://x');
    seen.push({ by: asked.method, at: asked.url, key: asked.headers['idempotency-key'], body: body && JSON.parse(body) });
    const say = (status, what) => {
      answer.statusCode = status;
      answer.end(what === undefined ? '' : JSON.stringify(what));
    };
    state.now += 1;
    state.most = Math.max(state.most, state.now);
    if (state.slow) await new Promise((go) => setTimeout(go, state.slow));
    state.now -= 1;
    if (state.down > 0) {
      state.down -= 1;
      return say(503);
    }
    if (asked.method === 'POST' && state.refuse > 0) {
      state.refuse -= 1;
      return say(503);
    }
    if (asked.url.startsWith('/rates')) return asked.headers['x-api-key'] === 'r1' ? say(200, 1.25) : say(401);
    if (asked.headers.authorization !== 'Bearer b1') return say(401);
    const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
    const card = cards.find((c) => c.id === id);
    if (asked.method === 'POST') {
      const key = asked.headers['idempotency-key'];
      if (!taken.has(key)) taken.set(key, { id: `t${taken.size + 1}`, ...JSON.parse(body) });
      return say(201, taken.get(key));
    }
    if (asked.method === 'DELETE') return card ? say(204) : say(410);
    if (id === 'odd') return say(200, { id: 7 });
    if (id) return card ? say(200, card) : say(404);
    const above = Number(url.searchParams.get('above') ?? -1);
    return say(
      200,
      cards.filter((c) => c.owner === url.searchParams.get('owner') && (c.limit ?? 0) > above),
    );
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  return { seen, taken, state, server, port: server.address().port };
};

/** One request by the connections of `agent`, or by one of its own: its status, headers and body, and how long it took. */
const one = (port, agent, method, path, body) =>
  new Promise((go, no) => {
    const from = performance.now();
    const headers = { 'content-type': 'application/json' };
    const asked = request({ host: '127.0.0.1', port, agent, method, path: `/api${path}`, headers }, async (answer) => {
      let text = '';
      for await (const d of answer) text += d;
      go({ status: answer.statusCode, headers: answer.headers, text, took: performance.now() - from, reused: asked.reusedSocket });
    });
    asked.on('error', no);
    asked.end(body && JSON.stringify(body));
  });

/** What asks the bank waits for it, and nothing else does, whichever connection it comes by. */
async function meanwhile(port, there) {
  const kept = new Agent({ keepAlive: true, maxSockets: 20 });
  const note = (agent, i) => (i % 2 ? one(port, agent, 'POST', '/notes', { body: `note ${i}` }) : one(port, agent, 'GET', '/notes'));
  const twenty = [...Array(20).keys()];
  try {
    for (let round = 0; round < 3; round++) {
      there.state.slow = 0;
      await Promise.all(twenty.map((i) => note(kept, i)));
      there.state.slow = 1500;
      const far = [0, 1, 2, 3, 4, 5].map((i) =>
        i % 2 ? one(port, false, 'POST', '/sales', { card_id: 'c2', cents: 100 }) : one(port, false, 'GET', '/cards/c2'),
      );
      await new Promise((go) => setTimeout(go, 200));
      const others = await Promise.all([...twenty.map((i) => note(kept, i)), ...twenty.map((i) => note(false, i))]);
      assert.deepEqual([...new Set(others.map((x) => x.status))].sort(), [200, 201]);
      assert.equal(others.filter((x) => x.reused).length, 20);
      const late = others.filter((x) => x.took > 800).map((x) => Math.round(x.took));
      assert.deepEqual(late, [], `round ${round}: ${late.length} of 40 waited for the bank`);
      for (const x of await Promise.all(far)) {
        assert.ok(x.status === 200 || x.status === 201, `${x.status} ${x.text}`);
        assert.ok(x.took > 1400 && x.took < 2600, `asking the bank took ${x.took} ms`);
      }
    }

    // On one connection what is asked is answered in that order, the slow first.
    there.state.slow = 400;
    const said = await new Promise((go, no) => {
      const line = connect(port, '127.0.0.1');
      let text = '';
      line.on('error', no);
      line.on('data', (d) => (text += d));
      line.on('close', () => go(text));
      const get = (path, more = '') => `GET /api${path} HTTP/1.1\r\nhost: x\r\n${more}\r\n`;
      line.write(get('/cards/c2') + get('/notes') + get('/cards/c3') + get('/rate/EUR', 'connection: close\r\n'));
    });
    assert.equal(said.split('HTTP/1.1 200').length, 5, said);
    const order = [/"id":"c2"/, /\r\n\r\n\d+HTTP/, /"id":"c3"/, /\r\n\r\n1\.25$/].map((x) => said.search(x));
    assert.ok(
      order.every((x, i) => x > (order[i - 1] ?? 0)),
      `${order} in ${said}`,
    );

    // 32 are asked for at once and 128 wait their turn. Whoever comes then is told to come back, and nobody else waits for any of them.
    // (What is still to be paid for the sales above is asked for by the worker, beside these.)
    there.state.slow = 1000;
    there.state.most = there.state.now;
    const many = [...Array(200)].map(() => one(port, false, 'GET', '/cards/c2'));
    await new Promise((go) => setTimeout(go, 500));
    const others = await Promise.all(twenty.map((i) => note(i % 3 ? kept : false, i)));
    assert.ok(
      others.every((x) => x.took < 800),
      `${others.map((x) => Math.round(x.took))}`,
    );
    const all = await Promise.all(many);
    const [had, not] = [200, 503].map((s) => all.filter((x) => x.status === s));
    assert.equal(had.length + not.length, 200);
    assert.ok(had.length >= 160 && not.length > 0, `${had.length} answered, ${not.length} told to come back`);
    assert.ok(not.every((x) => x.headers['retry-after'] === '1'));
    assert.ok(there.state.most <= 33, `${there.state.most} asked for at once`);
  } finally {
    there.state.slow = 0;
    kept.destroy();
  }
}

test('what somebody else keeps is read and changed as if it were ours', async (t) => {
  const there = await bank();
  t.after(() => there.server.close());
  const app = work('bank');
  cpSync(join(ROOT, 'test/apps/bank'), app, { recursive: true, filter: (f) => !/^(gen|\.blood)$/.test(basename(f)) });
  const file = join(app, 'bank.resource.bs');
  const at = `http://127.0.0.1:${there.port}`;
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace('https://bank.example/v1', `${at}/v1`).replace('https://rates.example', `${at}/rates`),
  );
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);

  for (const kind of ['SQLite', 'Postgres']) {
    const skip = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';
    await t.test(kind, { skip }, async () => {
      const cwd = work('bank-run');
      let db = join(cwd, 'app.db');
      if (kind === 'Postgres') {
        const name = `bs_bank_${process.pid}`;
        assert.equal(spawnSync('psql', [pg, '-qc', `create database ${name}`], { encoding: 'utf8' }).stderr, '');
        const url = new URL(pg);
        url.pathname = name;
        db = url.href;
      }
      const port = 20000 + (process.pid % 2000) + (kind === 'SQLite' ? 0 : 1);
      const { RATES_KEY: _, ...rest } = process.env;
      const env = { ...rest, PORT: String(port), DATABASE: db, BANK_KEY: 'b1', RATES_KEY: 'r1' };
      const server = spawn(join(app, 'gen/app'), { cwd, env });
      let said = '';
      server.stderr.on('data', (d) => (said += d));
      const until = async (what) => {
        for (let i = 0; !(await what()); i++) {
          assert.ok(i < 200, said);
          await new Promise((go) => setTimeout(go, 50));
        }
      };
      const ask = async (method, path, body) => {
        const answer = await fetch(`http://127.0.0.1:${port}/api${path}`, {
          method,
          body: body && JSON.stringify(body),
          headers: { 'content-type': 'application/json' },
        });
        const text = await answer.text();
        return [answer.status, text && JSON.parse(text)];
      };
      there.seen.length = 0;
      there.taken.clear();
      try {
        await until(() => said.includes('http:'));

        // One, none, many, and what is not in the path after a `?`. What they say more than we asked for is left.
        assert.deepEqual(await ask('GET', `/card?id=${encodeURIComponent('c/1')}`), [200, { id: 'c/1', owner: 'Ada & co', limit: 5000 }]);
        assert.equal(there.seen.at(-1).at, '/v1/cards/c%2F1');
        assert.deepEqual(await ask('GET', '/cards/c3'), [200, { id: 'c3', owner: 'Bo', limit: null }]);
        assert.equal((await ask('GET', '/cards/none'))[0], 404);
        assert.equal((await ask('GET', `/cards?owner=${encodeURIComponent('Ada & co')}&above=10`))[1].length, 1);
        assert.equal(there.seen.at(-1).at, '/v1/cards?owner=Ada%20%26%20co&above=10');
        assert.equal((await ask('GET', '/cards?owner=Bo'))[1].length, 2);
        assert.equal(there.seen.at(-1).at, '/v1/cards?owner=Bo');
        // A name that is a way elsewhere is nobody's: `/cards/` would be all of them, and `/cards/..` what is above.
        const before = there.seen.length;
        for (const [odd, status] of [
          ['', 400],
          ['.', 404],
          ['..', 404],
        ])
          assert.equal((await ask('GET', `/card?id=${odd}`))[0], status, odd);
        assert.equal(there.seen.length, before);
        assert.deepEqual(await ask('GET', '/rate/EUR'), [200, 1.25]);

        // What is not as it was said to be, and whoever is away, is a fault here that says who.
        assert.equal((await ask('GET', '/cards/odd'))[0], 500);
        assert.match(said, /bank answered with no Card, at byte \d+/);
        there.state.down = 1;
        assert.equal((await ask('GET', '/cards/c2'))[0], 500);
        assert.match(said, /bank answered 503/);

        // A request that changes something may read there too, and nobody else waits while it does.
        assert.deepEqual((await ask('POST', '/sales', { card_id: 'none', cents: 5 }))[1].errors, {
          card_id: ['The bank knows no such card.'],
        });
        assert.deepEqual((await ask('POST', '/sales', { card_id: 'c/1', cents: 5001 }))[1].errors, {
          cents: ['That is more than the card has.'],
        });
        there.state.slow = 1500;
        const from = Date.now();
        const sale = ask('POST', '/sales', { card_id: 'c/1', cents: 1200 }).then((x) => [x, Date.now() - from]);
        await new Promise((go) => setTimeout(go, 300));
        const note = await ask('POST', '/notes', { body: 'meanwhile' });
        const took = Date.now() - from;
        there.state.slow = 0;
        assert.equal(note[0], 201);
        assert.ok(took < 1200, `a note waited ${took} ms for the bank`);
        const [[status, id], whole] = await sale;
        assert.deepEqual([status, id], [201, 1]);
        assert.ok(whole >= 1400, `${whole}`);

        // What came after the money was taken failed once, and all of it was done again but for taking the money.
        await until(async () => (await ask('GET', '/sales'))[1][0].paid === 't1');
        assert.match(said, /the first time it does not work/);
        const charges = there.seen.filter((x) => x.by === 'POST');
        assert.deepEqual(
          charges.map((x) => [x.at, x.body]),
          [['/v1/cards/c%2F1/charges', { cents: 1200, note: 'sale 1' }]],
        );
        assert.match(charges[0].key, /^[0-9a-f]{32}$/);

        // Two sales alike are two. The bank is away for the first try of each, and has the same key with the second.
        there.state.refuse = 2;
        const two = [
          await ask('POST', '/sales', { card_id: 'c2', cents: 100 }),
          await ask('POST', '/sales', { card_id: 'c2', cents: 100 }),
        ];
        assert.deepEqual(
          two.map((x) => x[1]),
          [2, 3],
        );
        await until(async () => (await ask('GET', '/sales'))[1].every((x) => x.paid));
        assert.equal(there.taken.size, 3);
        const keys = there.seen.filter((x) => x.by === 'POST').map((x) => x.key);
        assert.deepEqual([keys.length, new Set(keys).size], [5, 3]);

        // What the bank refuses for good is given up at once.
        await ask('POST', '/drop', { id: 'none' });
        await until(() => /bank answered 410/.test(said));
        await ask('POST', '/drop', { id: 'c3' });
        await until(() => there.seen.some((x) => x.by === 'DELETE' && x.at === '/v1/cards/c3'));
        assert.equal(there.seen.filter((x) => x.by === 'DELETE').length, 2);

        await meanwhile(port, there);
      } finally {
        await new Promise((go) => server.once('exit', go).kill('SIGKILL'));
        // The bank still answers what was asked just before, and must not count it as the next app's.
        while (there.state.now > 0) await new Promise((go) => setTimeout(go, 20));
      }
    });
  }
});

test('and what cannot be is refused where it is written', () => {
  const dir = work('resource');
  const wrong = (name, text) => {
    writeFileSync(join(dir, name), text);
    return spawnSync(compiler(), ['check', name], { cwd: dir, encoding: 'utf8' }).stderr.split('\n')[0];
  };
  const one = (call, head = 'at "https://a.example"') =>
    wrong('a.resource.bs', `type T { id: text }\nsource s ${head}\nresource a {\n  ${call}\n}\n`);
  assert.equal(one('read t(id: text) -> T? from s.get "/t/{id}"'), '');
  for (const [said, says] of [
    [one('read t() -> T from s.post "/t"'), /^a\.resource\.bs:4:22: a `read` is `from get`/],
    [one('do t() -> T from s.get "/t"'), /a `do` is not `from get`/],
    [one('do t() from s.pots "/t"'), /not `pots`; did you mean post\?/],
    [one('read t(id: text) -> T from s.get "/t/{idd}"'), /^a\.resource\.bs:4:41: `t` takes no `idd`; did you mean id\?/],
    [one('read t(ids: [text]) -> T from s.get "/t"'), /`ids` goes after a `\?`, where there is room for a text/],
    [one('read t(ids: [text]) -> T from s.get "/t/{ids}"'), /a path has a text or an int in it/],
    [one('read t() -> T from s.get "t"'), /a path starts with `\/`/],
    [one('read t() -> T from s.get "/t"', 'at "a.example"'), /^a\.resource\.bs:2:14: an address starts with/],
    [
      one('read t() -> T from s.get "/t"', 'at "https://a.example" key "sk-live-1"'),
      /a key is a `secret` of a `\.config\.bs`.*never written here/,
    ],
  ])
    assert.match(said, says);

  writeFileSync(
    join(dir, 'b.resource.bs'),
    'source s at "https://b.example"\nresource b {\n  read who(id: int) -> text? from s.get "/{id}"\n  do pay(sum: int) from s.post "/pay"\n}\n',
  );
  const over = 'import "b.resource.bs"\n';
  assert.match(
    wrong('w.route.bs', `${over}post "/x" (n: int) { do pay(n)  redirect "/" }`),
    /^w\.route\.bs:2:25: `pay` changes what is somebody else's.*send to a `queue`/,
  );
  assert.match(
    wrong('w.route.bs', `${over}api "/x" { get "/y" -> do pay(1) }`),
    /`pay` changes what is somebody else's|a `get` changes nothing/,
  );
  assert.match(wrong('p.page.bs', `${over}component A { b { who(1) ?? "" } }`), /^p\.page\.bs:2:\d+:/);
  assert.match(wrong('m.model.bs', `${over}table T { a: text }\nquery q() -> [T] { from T  where a == who(1) }`), /`who` reaches outside/);
});
