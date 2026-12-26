/** Rows in groups, what is missing, codes nobody else has, and the names that say themselves: over either database. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const pg = process.env.BS_TEST_PG;
const bs = (cwd, ...args) => spawnSync(compiler(), args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });

async function billed(app, port, db) {
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: db } });
  let heard = '';
  server.stderr.on('data', (d) => (heard += d));
  const site = `http://127.0.0.1:${port}`;
  const ask = async (method, path, body) => {
    const answer = await fetch(`${site}/api${path}`, {
      method,
      body: body && JSON.stringify(body),
      headers: { accept: 'application/json', 'content-type': 'application/json' },
    });
    const text = await answer.text();
    assert.ok(answer.status < 500, `${method} ${path}: ${answer.status} ${text} ${heard}`);
    return text && JSON.parse(text);
  };
  const get = (path) => ask('GET', path);
  try {
    for (let i = 0; !heard.includes('http://'); i += 1) {
      assert.ok(i < 200 && server.exitCode === null, heard);
      await new Promise((go) => setTimeout(go, 50));
    }
    // One was there before there were codes: it has been given one, and each of the two another.
    const code = async (name) => (await get('/cheap?than=1000')).find((x) => x.name === name).code;
    const old = [await code('Old'), await code('Older')];
    for (const x of old) assert.match(x, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(old[0], old[1]);

    await ask('POST', '/clients', { name: 'Ada', rate: 40, vat: true });
    await ask('POST', '/clients', { name: 'Bo', rate: 90, vat: false });
    await ask('POST', '/clients', { name: 'Cy' });
    const ada = await code('Ada');
    assert.match(ada, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const bo = await code('Bo');
    assert.notEqual(ada, bo);
    assert.equal((await get(`/clients/${ada}`)).name, 'Ada');
    for (const [who, amount, sent, paid, hours] of [
      [ada, 100, '2025-01-06', '2025-01-31', 3],
      [ada, 50.5, '2025-01-07', '2025-01-02'],
      [bo, 20, '2025-02-02', '2025-02-28', 4],
      [bo, 70, '2025-02-01', '2024-12-31', 9],
      [bo, 30, '2025-02-03', undefined, 2],
      [bo, 25, '2025-02-08'],
      [ada, 45, '2025-02-09'],
    ])
      await ask('POST', '/bills', { code: who, amount, sent, paid, hours });
    // What the second check goes by is what the first found, and a wrong first is all that is said.
    assert.deepEqual((await ask('POST', '/bills', { code: 'none', amount: -1, sent: '2025-01-01' })).errors, {
      code: ['Nobody has this code.'],
    });
    assert.deepEqual((await ask('POST', '/bills', { code: ada, amount: -1, sent: '2025-01-01' })).errors, {
      amount: ['More than nothing.'],
    });

    assert.deepEqual(await get('/takings/2025'), [
      { month: '2025-01', total: 150.5, hours: 3, bills: 2, mean: 75.25, first: '2025-01-02', last: '2025-01-31' },
      { month: '2025-02', total: 20, hours: 4, bills: 1, mean: 20, first: '2025-02-28', last: '2025-02-28' },
    ]);
    assert.deepEqual(await get('/takings/2023'), []);
    const [adas, bos] = [await get(`/clients/${ada}`), await get(`/clients/${bo}`)].map((x) => x.id);
    assert.deepEqual(await get('/owing?least=0'), [
      { client_id: bos, name: 'Bo', owed: 55, worst: 2 },
      { client_id: adas, name: 'Ada', owed: 45, worst: null },
    ]);
    assert.deepEqual(
      (await get('/owing?least=50')).map((x) => x.name),
      ['Bo'],
    );
    // 2025-01-06 was a Monday, and the ninth of February a Sunday.
    assert.deepEqual(
      await get('/weekdays'),
      [
        { weekday: 6, size: 'big', bills: 1, open: 0, owed: 0, longest: 9 },
        { weekday: 6, size: 'small', bills: 1, open: 1, owed: 25, longest: null },
        { weekday: 7, size: 'small', bills: 2, open: 1, owed: 45, longest: 4 },
        { weekday: 1, size: 'big', bills: 1, open: 0, owed: 0, longest: 3 },
        { weekday: 1, size: 'small', bills: 1, open: 1, owed: 30, longest: null },
        { weekday: 2, size: 'big', bills: 1, open: 0, owed: 0, longest: null },
      ].sort((a, b) => b.bills - a.bills || a.weekday - b.weekday || (a.size < b.size ? -1 : 1)),
    );

    // What is missing adds nothing.
    assert.equal(await get('/worked'), 18);
    // Neither is it one of those an average is of, and of none there is no average.
    assert.deepEqual(await get('/pays'), [
      { name: 'Ada', took: 10, each: 195.5 / 3, worked: 3, all: 25 },
      { name: 'Bo', took: -3, each: 36.25, worked: 5, all: -6 },
    ]);
    assert.equal(await get('/average?least=50'), 220.5 / 3);
    assert.deepEqual((await get('/average?least=1000')).errors, { request: ['There is nothing here.'] });
    assert.deepEqual(
      (await get('/means')).filter((x) => x.name.length < 3 || x.name === 'Ada'),
      [
        { name: 'Ada', mean: 195.5 / 3, large: 3 },
        { name: 'Bo', mean: 36.25, large: 9 },
        { name: 'Cy', mean: null, large: null },
      ],
    );
    // What the row it points at has a list of: read once for all that point there.
    assert.deepEqual(await get('/beside?least=60'), [
      { amount: 100, client: { name: 'Ada', bills: [{ amount: 100 }, { amount: 50.5 }, { amount: 45 }] } },
      { amount: 70, client: { name: 'Bo', bills: [{ amount: 20 }, { amount: 70 }, { amount: 30 }, { amount: 25 }] } },
    ]);
    assert.deepEqual(
      (await get('/beside?least=0')).map((x) => x.client.bills.length),
      [3, 3, 4, 4, 4, 4, 3],
    );
    assert.deepEqual(await get('/some?than=50'), [
      { name: 'Ada', bills: 2, both: 301 },
      { name: 'Ada', bills: 1, both: 90 },
      { name: 'Bo', bills: 3, both: 150 },
      { name: 'Bo', bills: 1, both: 140 },
    ]);

    // What is missing adds nothing, is neither less nor more, and does not hold.
    assert.deepEqual(await get('/hours'), [
      { name: 'Ada', hours: 3, short: true, bills: 3 },
      { name: 'Bo', hours: 15, short: false, bills: 4 },
      { name: 'Cy', hours: 0, short: false, bills: 0 },
    ]);
    const names = (all) => all.map((x) => x.name).join(' ');
    assert.equal(names(await get('/taxed')), 'Ada');
    assert.equal(names(await get('/cheap?than=50')), 'Old Older Ada');
    assert.equal(names(await get('/dear?than=50')), 'Bo Cy');
    assert.deepEqual(
      (await get('/settled')).map((x) => x.paid),
      ['2025-01-31', '2025-01-02', '2025-02-28', '2024-12-31'],
    );

    assert.equal(await ask('POST', '/bills/1/move', { amount: 101 }), '');
    assert.equal((await get('/settled')).length, 3);
    assert.equal(await ask('POST', `/clients/${bos}/code`), '');
    assert.equal((await get('/cheap?than=1000')).find((x) => x.name === 'Bo').code === bo, false);

    // A day in an address is one a route reads, and in a text it is spelled for a reader.
    const drawn = (await (await fetch(`${site}/plan/2025-02-09`)).text()).replaceAll('<!-- -->', '');
    assert.match(drawn, /<ul class="stairs">/);
    assert.match(drawn, /<a href="\/plan\/2025-02-09\?lift=true">Ada owes 146, seen 9 Feb 2025, 7\/2\/2025<\/a>/);
    assert.match(await (await fetch(`${site}/plan/2025-02-09?lift=true`)).text(), /<ul class="lift">.*<li>up<\/li>/s);
  } finally {
    if (server.exitCode === null) await new Promise((go) => server.once('exit', go).kill());
  }
}

test('what comes in is added up, over either database', async (t) => {
  const app = work('bills');
  cpSync(join(ROOT, 'test/apps/bills'), app, { recursive: true, filter: (f) => !/^(gen|\.blood|app\.db.*)$/.test(basename(f)) });
  const port = 30000 + (process.pid % 10000);
  const built = bs(app, 'build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const before = (id) => `CREATE TABLE "client" ("id" ${id}, "name" TEXT NOT NULL UNIQUE, "rate" DOUBLE PRECISION, "vat" BOOLEAN);
    INSERT INTO "client" ("name", "rate") VALUES ('Old', 1), ('Older', 2)`;
  await t.test('SQLite', async () => {
    const lite = join(app, 'app.db');
    new DatabaseSync(lite).exec(before('INTEGER PRIMARY KEY'));
    await billed(app, port, lite);
  });
  await t.test('Postgres', { skip: !pg && 'BS_TEST_PG names no server' }, async () => {
    const name = `bs_bills_${process.pid}`;
    const sql = (at, q) => assert.equal(spawnSync('psql', [at, '-qAtc', q], { encoding: 'utf8' }).stderr, '');
    sql(pg, `create database ${name}`);
    const url = new URL(pg);
    url.pathname = name;
    sql(url.href, before('BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY'));
    await billed(app, port, url.href);
  });
});

const TABLES = `table Client { name: text  bills: [Bill] }
table Bill { client: Client  amount: number  paid: date? }
type Sum { month: text  total: number }
`;
const wrong = (dir, files, first) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const r = bs(dir, 'check', first);
  return (r.stderr + r.stdout).split('\n')[0];
};

test('what makes no sense of a group is said', () => {
  const dir = work('group');
  const query = (body, type = 'Sum') =>
    wrong(dir, { 'a.model.bs': `${TABLES}query q() -> [${type}] {\n  from Bill\n  where paid\n${body}\n}\n` }, 'a.model.bs');
  const month = '  group month = format(paid, "YYYY-MM")\n';
  assert.equal(query(`${month}  let total = sum(amount)`), '');
  assert.match(query(`${month}  let total = amount`), /`amount` is of each row, and a group has many: `sum\(amount\)`/);
  assert.match(
    query(month),
    /Sum has `total`, and a group is of many rows: group by it as well, `group total`, or work it out of them, as in `let total = sum\(…\)`/,
  );
  assert.match(query(`  let total = sum(amount)\n${month}`), /`let` is of each group, so it stands after `group`/);
  assert.match(
    query(`  group month = client\n  let total = sum(amount)`),
    /rows are grouped by a value, and this is a row: `group client_id`, or `group name = client.name`/,
  );
  assert.match(query('  let n = count()', 'Bill'), /`count\(…\)` is of a list, and of the rows in each group after `group`/);
  assert.match(
    query('  let total = avg(amount)'),
    /`avg` is of a list of numbers, .* or of the rows in each group after `group`, and this is number/,
  );
});

test('what no two rows have the same is said beside a column or by itself, on one line or several', () => {
  const dir = work('unique');
  for (const cols of [
    'name: text  at: time = now()  unique name',
    'name: text unique indexed',
    'name: text  at: time unique\n  unique name',
    'name: text unique  at: time  unique name, at',
  ])
    assert.equal(wrong(dir, { 'a.model.bs': `table Spot { ${cols} }\nquery spots() -> [Spot] { sort name }\n` }, 'a.model.bs'), '', cols);
});

test('a file that lacks an import is told which has it', () => {
  const dir = work('missing');
  const model = 'table Spot { name: text }\nquery spots() -> [Spot] { sort name }\n';
  const page = 'component Spots(all: [Spot]) { ul { each s in all { li { = s.name } } } }\n';
  const files = { 'package.blood': 'Package { name: "missing" }\n', 'data/spots.model.bs': model, 'site/spots.page.bs': page };
  assert.match(
    wrong(dir, files, 'site/spots.page.bs'),
    /^site\/spots\.page\.bs:1:18: there is no type `Spot` here, and \.\.\/data\/spots\.model\.bs has it: `import "\.\.\/data\/spots\.model\.bs"`$/,
  );
  const route = 'import "../data/spots.model.bs"\npage "/" "Spots" -> Spots all=spots()\n';
  assert.match(
    wrong(dir, { 'site/front.route.bs': route }, 'site/front.route.bs'),
    /there is no page component `Spots` here, and spots\.page\.bs has it: `import "spots\.page\.bs"`/,
  );
  assert.match(
    wrong(dir, { 'site/front.route.bs': 'page "/" "Spots" -> Nobody\n' }, 'site/front.route.bs'),
    /there is no page component `Nobody`$/,
  );
});

test('an element with a value on the line under it takes nothing from the line above', () => {
  const dir = work('under');
  writeFileSync(
    join(dir, 'a.page.bs'),
    'component Card(label: text) { b { = label } }\ncomponent A(t: text) {\n  Card label=t\n  button\n  = t\n}\n',
  );
  assert.equal(bs(dir, 'check', 'a.page.bs').stderr, '');
});
