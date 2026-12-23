/** Apps: Blood projects with `.bs` files in them, built by `bs` and run. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const run = (cwd, program, args, env = {}) => {
  const { status, stdout, stderr } = spawnSync(program, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  return { status, stdout, stderr, all: stdout + stderr };
};

test('a model answers the same from SQLite and Postgres', async (t) => {
  const app = join(ROOT, 'test/apps/model');
  const built = run(app, bs, ['build', '--dev', '-o', 'gen/app']);
  assert.equal(built.status, 0, built.all);
  const program = join(app, 'gen/app');
  const wants = readFileSync(join(app, 'expected.txt'), 'utf8');

  await t.test('SQLite', () => assert.equal(run(app, program, []).stdout, wants));
  // A server this may make a database of its own in, as `postgres://user@host:port/postgres`.
  const server = process.env.BS_TEST_PG;
  await t.test('Postgres', { skip: !server && 'BS_TEST_PG names no server' }, () => {
    const name = `bs_test_${process.pid}`;
    const sql = (said) => assert.equal(run(app, 'psql', [server, '-qc', said]).stderr, '');
    sql(`create database ${name}`);
    try {
      const url = new URL(server);
      url.pathname = name;
      assert.equal(run(app, program, [], { DATABASE_URL: url.href }).stdout, wants);
    } finally {
      sql(`drop database ${name}`);
    }
  });

  await t.test('an older database is brought up, or said to need a person', () => {
    const grown = (sql) => run(app, program, [sql]).stdout.trim();
    const customer = 'CREATE TABLE "customer" ("id" INTEGER PRIMARY KEY, "name" TEXT NOT NULL';
    assert.equal(
      grown(`${customer}, "email" TEXT NOT NULL); INSERT INTO "customer" VALUES (1, 'a', 'b')`),
      'grown: [{"id":1,"name":"a","email":"b"}]',
    );
    assert.match(grown(`${customer})`), /^unfit: customer\.email is new, and the rows already there need something in it/);
    assert.match(grown(`${customer.replace('"name" TEXT', '"name" INTEGER')})`), /^unfit: customer\.name is integer in the database/);
  });
});

test('an app in small', async (t) => {
  const app = work('app');
  const put = (name, text) => writeFileSync(join(app, name), text);
  mkdirSync(join(app, 'parts'));
  put('package.blood', 'Package { name: "ship", entry: "ship.main" }\n');
  put(
    'main.blood',
    `namespace ship
pub fn worth(order: carrier.Order) -> i64 { order.total }
pub fn main() -> u8 {
    let o = carrier.Order { id: 7, country: "SG", total: 60000, fragile: true }
    provide { std.sys.Host } { std.sys.Stdio.eprintln(label.LabelProps { order: o }.html().to_str() ?? "") }
    0
}
`,
  );
  cpSync(join(ROOT, 'examples/carrier.rules.bs'), join(app, 'parts/carrier.rules.bs'));
  put('label.page.bs', readFileSync(join(ROOT, 'examples/label.page.bs'), 'utf8').replace('carrier.rules.bs', 'parts/carrier.rules.bs'));

  await t.test('is built from `.blood` and `.bs` files together, and run', () => {
    const { status, all } = run(join(app, 'parts'), bs, ['run']);
    assert.equal(status, 0, all);
    assert.match(all, /<p class="label">Order 7 by courier<\/p><ul><li>customs form<\/li><li>insurance<\/li><\/ul>/);
  });

  await t.test('writes again only what changed', () => {
    const times = () => ['label.page', 'carrier.rules'].map((n) => statSync(join(app, `gen/${n}.blood`)).mtimeMs);
    const before = times();
    const file = join(app, 'parts/carrier.rules.bs');
    writeFileSync(file, readFileSync(file, 'utf8').replace('50000 then "courier"', '70000 then "courier"'));
    assert.match(run(app, bs, ['run']).all, /Order 7 by freight/);
    const after = times();
    assert.equal(after[0], before[0]);
    assert.notEqual(after[1], before[1]);
  });

  await t.test('says every file that is wrong, and where', () => {
    put('a.rules.bs', 'rules a(n: int) -> text first { otherwise 1 }\n');
    put('b.rules.bs', 'rules b(n: int) -> text first { otherwise m }\n');
    const { status, all } = run(app, bs, ['check']);
    assert.equal(status, 1);
    assert.match(all, /a\.rules\.bs:1:43: expected text here, and this is int/);
    assert.match(all, /b\.rules\.bs:1:43: there is no `m` here/);
    put('a.rules.bs', 'rules a(n: int) -> text first { otherwise "x" }\n');
    put('b.rules.bs', '');
  });

  await t.test("puts Blood's own complaint on the line that was written", () => {
    put(
      'b.rules.bs',
      '\nuse worth(order: int) -> text from "ship.worth"\n\nrules b(n: int) -> text first {\n  when n > 1 then worth(n)\n  otherwise ""\n}\n',
    );
    const { status, all } = run(app, bs, ['check']);
    assert.equal(status, 1);
    assert.match(all, /b\.rules\.bs:5 .*\n --> b\.rules\.bs:5\n {2}\|\n5 \| {3}when n > 1 then worth\(n\)/);
    assert.doesNotMatch(all, /gen\//);
  });

  await t.test('leaves nothing behind of a file that is gone', () => {
    assert.ok(existsSync(join(app, 'gen/b.rules.blood')));
    spawnSync('rm', [join(app, 'b.rules.bs')]);
    assert.equal(run(app, bs, ['check']).status, 0);
    assert.ok(!existsSync(join(app, 'gen/b.rules.blood')));
  });
});
