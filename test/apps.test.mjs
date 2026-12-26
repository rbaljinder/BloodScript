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
      'grown: [{"id":1,"name":"a","email":"b","grade":"new"}]',
    );
    assert.match(grown(`${customer})`), /^unfit: customer\.email is new, and the rows already there need something in it/);
    assert.match(grown(`${customer.replace('"name" TEXT', '"name" INTEGER')})`), /^unfit: customer\.name is integer in the database/);
  });
});

test('a change asks, decides and stops, the same in SQLite and Postgres', async (t) => {
  const app = join(ROOT, 'test/apps/rooms');
  const built = run(app, bs, ['build', '--dev', '-o', 'gen/app']);
  assert.equal(built.status, 0, built.all);
  const wants = `again: 0 0
all: attic cellar den hall
under: attic cellar den
floors: cellar hall
both: attic
small: attic
book: true false false true true
month: 2 1 0
ends: [{"first":"2024-02-01","last":"2024-02-29","said":"Sat Saturday, 10 Feb (February) 2024 / 10.02."},{"first":"2024-02-01","last":"2024-02-29","said":"Sat Saturday, 10 Feb (February) 2024 / 10.02."},{"first":"2024-03-01","last":"2024-03-31","said":"Sun Sunday, 31 Mar (March) 2024 / 31.03."}]
spelled: 29 Feb 2024T09:05:05, Thursday
some: 2 3 0 0
soon: 2 0
settle: true false false true false
cost: 45 sure 2 0
plan: [{"name":"hall","next":[],"every":[{"day":"2024-02-10","who":"Bo"}]},{"name":"attic","next":[{"day":"2024-03-31","who":"Bo"}],"every":[{"day":"2024-02-10","who":"Ada"},{"day":"2024-03-31","who":"Bo"}]}]
about: [{"says":"sure","name":"attic"}] 0
tidy: false true false
move: false false true 2 true 1
hand: true false false
keys: 1 [{"code":"A1","room":{"id":1,"name":"attic","floor":3,"price":40},"guest":"Eve","booking":{"who":"Eve","room":{"id":1,"name":"attic","floor":3,"price":40}}}] 0 1
busy: [{"name":"attic","days":3,"takings":125,"bookings":[{"day":"2024-04-01","who":"Ada"},{"day":"2024-03-31","who":"Bo"},{"day":"2024-05-01","who":"Eve"}]}]
asked: 2
rename: true false loft
`;
  await t.test('SQLite', () => assert.equal(run(app, join(app, 'gen/app'), []).stdout, wants));
  const server = process.env.BS_TEST_PG;
  await t.test('Postgres', { skip: !server && 'BS_TEST_PG names no server' }, () => {
    const name = `bs_rooms_${process.pid}`;
    assert.equal(run(app, 'psql', [server, '-qc', `create database ${name}`]).stderr, '');
    try {
      const url = new URL(server);
      url.pathname = name;
      assert.equal(run(app, join(app, 'gen/app'), [], { DATABASE_URL: url.href }).stdout, wants);
    } finally {
      run(app, 'psql', [server, '-qc', `drop database ${name}`]);
    }
  });
});

test('a database an older model left is brought to this one, and nothing is lost unasked', async (t) => {
  const app = join(ROOT, 'test/apps/grow');
  const built = run(app, bs, ['build', '--dev', '-o', 'gen/app']);
  assert.equal(built.status, 0, built.all);
  const program = join(app, 'gen/app');
  const customer = (more = '') =>
    `CREATE TABLE "customer" (ID, "first" TEXT NOT NULL, "last" TEXT NOT NULL, "email" TEXT NOT NULL, "manager_id" BIGINT REFERENCES "customer"("id"), "nick" TEXT, "years" BIGINT, "note" TEXT NOT NULL${more});
     INSERT INTO "customer" ("first", "last", "email", "manager_id", "nick", "years", "note") VALUES ('Ada', 'L', 'ada@x', NULL, 'a', 36, 'n1'), ('Bo', 'M', 'bo@x', 1, NULL, 20, 'n2');`;
  const visit = `CREATE TABLE "visit" (ID, "who_id" BIGINT NOT NULL REFERENCES "customer"("id"), "at" TEXT NOT NULL, "minutes" BIGINT NOT NULL);
     INSERT INTO "visit" ("who_id", "at", "minutes") VALUES (2, 'noon', 90);`;
  const older = `${customer()} ${visit}
    CREATE UNIQUE INDEX "customer_email_one" ON "customer" ("email"); CREATE UNIQUE INDEX "customer_nick_one" ON "customer" ("nick");
    CREATE INDEX "visit_who_id_by" ON "visit" ("who_id"); CREATE TABLE "fax" (ID, "number" TEXT);`;
  const unfit = [
    [`${older} CREATE TABLE "person" (ID, "full" TEXT NOT NULL)`, /^the tables customer and person are both there/],
    [
      `${customer(', "mail" TEXT')} ${visit}`,
      /^person\.mail and person\.email are both there, and the model says one was the other: say `drop email`/,
    ],
    [
      `${older} UPDATE "customer" SET "years" = NULL WHERE "id" = 1`,
      /^person\.years is always there in the model, and 1 of the rows have nothing in it/,
    ],
    [
      `${older} DROP INDEX "customer_email_one"; UPDATE "customer" SET "email" = 'x'`,
      /^person\.mail is unique in the model, and there are rows with the same in it/,
    ],
    [
      `${older} INSERT INTO "visit" ("who_id", "at", "minutes") VALUES (2, 'noon', 5)`,
      /^who_id and at are unique together in visit, says the model/,
    ],
    [
      customer(', "plan" TEXT NOT NULL').split('INSERT')[0],
      /^person\.plan is not in the model, and no row can be added without it: say `drop plan`/,
    ],
    [older.replace('"years" BIGINT', '"years" TEXT'), /^person\.years is text in the database, and the model says/],
    [
      `${older} CREATE TABLE "sent" (ID, "fax_id" BIGINT REFERENCES "fax"("id")); INSERT INTO "fax" ("number") VALUES ('5'); INSERT INTO "sent" ("fax_id") VALUES (1)`,
      /^the database would not do this: DROP TABLE "fax"/,
    ],
  ];
  const server = process.env.BS_TEST_PG;
  let made = 0;
  for (const kind of ['SQLite', 'Postgres']) {
    const skip = kind === 'Postgres' && !server && 'BS_TEST_PG names no server';
    const id = kind === 'SQLite' ? '"id" INTEGER PRIMARY KEY' : '"id" BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY';
    /** What the app says of a database this left, and what is in it after. */
    const grown = (source) => {
      const said = source.replaceAll('(ID', `(${id}`);
      if (kind === 'SQLite') return run(app, program, [said]).stdout.trim().split('\n');
      const name = `bs_grow_${process.pid}_${(made += 1)}`;
      const sql = (db, ...args) => run(app, 'psql', [db, '-qAt', ...args]);
      assert.equal(sql(server, '-c', `create database ${name}`).stderr, '');
      try {
        const url = new URL(server);
        url.pathname = name;
        return run(app, program, [said], { DATABASE_URL: url.href }).stdout.trim().split('\n');
      } finally {
        sql(server, '-c', `drop database ${name}`);
      }
    };
    await t.test(kind, { skip }, () => {
      const said = grown(older);
      const does = said.filter((x) => x.startsWith('would: ')).map((x) => x.slice(7));
      assert.equal(does[0], 'ALTER TABLE "customer" RENAME TO "person"');
      assert.deepEqual(does.slice(-5), [
        'ALTER TABLE "person" DROP COLUMN "first"',
        'ALTER TABLE "person" DROP COLUMN "last"',
        'ALTER TABLE "person" DROP COLUMN "nick"',
        'ALTER TABLE "visit" DROP COLUMN "minutes"',
        'DROP TABLE "fax"',
      ]);
      assert.deepEqual(said.slice(does.length), [
        'left: 0',
        'people: [{"id":1,"full":"Ada L","mail":"ada@x","boss_id":null,"years":36,"note":"n1"},{"id":2,"full":"Bo M","mail":"bo@x","boss_id":1,"years":20,"note":"n2"}]',
        'visits: [{"id":1,"who_id":2,"at":"noon","long":1.5}]',
        'under: 1',
        'added: true 36 20 18 18',
        'twice: -1',
        'gone: 1 0',
      ]);
      assert.ok(grown('').includes('added: true 18 18'), 'a new database');
      for (const [source, wants] of unfit) {
        const last = grown(source).at(-1);
        assert.match(last.replace(/^unfit: (0|2) /, ''), wants, source);
        // One statement that cannot be done takes the others back with it.
        if (source.includes('sent')) assert.match(last, /^unfit: 2 /);
      }
      // What was made to stay is to go with what it points at, from now on.
      const stays = grown(
        `${older} CREATE TABLE "errand" (ID, "who_id" BIGINT NOT NULL REFERENCES "customer"("id"), "says" TEXT NOT NULL)`,
      );
      if (kind === 'SQLite') {
        assert.match(
          stays.at(-1),
          /^unfit: 2 errand\.who_id goes with what it points at in the model, and stays in the database, which SQLite cannot change/,
        );
        return;
      }
      assert.deepEqual(
        [stays.at(-1), stays.some((x) => x.includes('ON DELETE CASCADE')), stays.includes('left: 0')],
        ['gone: 1 0', true, true],
      );
      // Two that start together: one does it, and the other waits and finds it done.
      // Many times over, as what goes wrong depends on who is where when.
      const both = `${JSON.stringify(program)} "$1" & ${JSON.stringify(program)} "" & wait`;
      const wrong = [];
      for (let i = 0; i < 25; i++) {
        const name = `bs_grow_${process.pid}_both${i}`;
        assert.equal(run(app, 'psql', [server, '-qc', `create database ${name}`]).stderr, '');
        const url = new URL(server);
        url.pathname = name;
        run(app, 'psql', [url.href, '-qc', older.replaceAll('(ID', `(${id}`)]);
        const { stdout } = run(app, 'sh', ['-c', both, 'sh', ''], { DATABASE_URL: url.href });
        run(app, 'psql', [server, '-qc', `drop database ${name}`]);
        if (stdout.match(/^left: 0$/gm)?.length !== 2) wrong.push(stdout.match(/^unfit.*$/m)?.[0] ?? stdout);
      }
      assert.deepEqual(wrong, []);
    });
  }
});

test('an app in small', async (t) => {
  const app = work('app');
  const put = (name, text) => writeFileSync(join(app, name), text);
  mkdirSync(join(app, 'parts'));
  put('package.blood', 'Package { name: "ship", entry: "ship.main" }\n');
  put(
    'main.blood',
    `namespace ship
pub fn worth(order: carrier.rules.Order) -> i64 { order.total }
pub fn main() -> u8 {
    let o = carrier.rules.Order { id: 7, country: "SG", total: 60000, fragile: true }
    provide { std.sys.Host } { std.sys.Stdio.eprintln(label.page.LabelProps { order: o }.html().to_str() ?? "") }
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
    writeFileSync(file, readFileSync(file, 'utf8').replace('50000 -> "courier"', '70000 -> "courier"'));
    assert.match(run(app, bs, ['run']).all, /Order 7 by freight/);
    const after = times();
    assert.equal(after[0], before[0]);
    assert.notEqual(after[1], before[1]);
  });

  await t.test('says every file that is wrong, and where', () => {
    put('a.rules.bs', 'rules a(n: int) -> text { else -> 1 }\n');
    put('b.rules.bs', 'rules b(n: int) -> text { else -> m }\n');
    const { status, all } = run(app, bs, ['check']);
    assert.equal(status, 1);
    assert.match(all, /a\.rules\.bs:1:35: expected text here, and this is int/);
    assert.match(all, /b\.rules\.bs:1:35: there is no `m` here/);
    put('a.rules.bs', 'rules a(n: int) -> text { else -> "x" }\n');
    put('b.rules.bs', '');
  });

  await t.test("puts Blood's own complaint on the line that was written", () => {
    put(
      'b.rules.bs',
      '\nuse worth(order: int) -> text from "ship.worth"\n\nrules b(n: int) -> text {\n  when n > 1 -> worth(n)\n  else -> ""\n}\n',
    );
    const { status, all } = run(app, bs, ['check']);
    assert.equal(status, 1);
    assert.match(all, /b\.rules\.bs:5 .*\n --> b\.rules\.bs:5\n {2}\|\n5 \| {3}when n > 1 -> worth\(n\)/);
    assert.doesNotMatch(all, /gen\//);
  });

  await t.test('takes the types and functions of the Blood beside it, which need nothing for that', () => {
    put(
      'stock.blood',
      `namespace stock
pub struct Size { width: i64, name: str }
pub struct Crate { sku: str, size: Size, tags: Vec<str>, weight: f64 }
pub fn widest(all: Vec<Crate>) -> Option<Crate> {
    let best: Option<Crate> = .None
    for x in all { if !(best is .Some(b) && b.size.width >= x.size.width) { best = .Some(x.clone()) } }
    best
}
`,
    );
    // Only what is read of a type is told: not its weight.
    const page = (width) => `type Size from "stock.Size" { ${width}  name: text }
type Crate from "stock.Crate" { sku: text  size: Size  tags: [text] }
use widest(all: [Crate]) -> Crate? from "stock.widest"
component Widest(big: Crate?) { if big { b { "{big.sku} {big.size.width}" } } }
component Crates(all: [Crate]) { Widest big=widest(all)  ul { each c in all by c.sku { li { = c.size.name } } } }
`;
    put('crates.page.bs', page('width: int'));
    const main = readFileSync(join(app, 'main.blood'), 'utf8');
    const crate = (sku, width) =>
      `stock.Crate { sku: "${sku}", size: stock.Size { width: ${width}, name: "${sku} size" }, tags: [], weight: 1.5 }`;
    put(
      'main.blood',
      main.replace('label.page.LabelProps { order: o }', `crates.page.CratesProps { r#all: [${crate('a', 2)}, ${crate('b', 9)}] }`),
    );
    const { status, all } = run(app, bs, ['run']);
    assert.equal(status, 0, all);
    assert.match(all, /<b>b 9<\/b><ul><li>a size<\/li><li>b size<\/li><\/ul>/);
    // What is told of one is held to what it is.
    for (const [width, wants] of [
      ['width: text', /crates\.page\.bs:4\b/],
      ['widht: int', /no `widht` field on stock\.Size/],
    ]) {
      put('crates.page.bs', page(width).replace('size.width', width.startsWith('widht') ? 'size.widht' : 'size.width'));
      const wrong = run(app, bs, ['check']);
      assert.equal(wrong.status, 1);
      assert.match(wrong.all, wants);
    }
    put('crates.page.bs', '');
    put('main.blood', main);
  });

  await t.test('leaves nothing behind of a file that is gone', () => {
    assert.ok(existsSync(join(app, 'gen/b.rules.blood')));
    spawnSync('rm', [join(app, 'b.rules.bs')]);
    assert.equal(run(app, bs, ['check']).status, 0);
    assert.ok(!existsSync(join(app, 'gen/b.rules.blood')));
  });
});
