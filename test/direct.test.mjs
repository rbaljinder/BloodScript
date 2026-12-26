/** A `blood` that compiles `.bs` files itself, from `direct/build.sh`: the same app, with nothing generated. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { ROOT, work } from './fixtures.mjs';

const blood = process.env.BS_DIRECT;

// Each part has a folder of its own, so they run side by side.
const options = { skip: !blood && 'BS_DIRECT names no such blood', concurrency: 2 };

describe('blood compiles .bs files itself', options, () => {
  const run = (cwd, program, args) =>
    new Promise((done) => {
      execFile(program, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 }, (error, stdout, stderr) =>
        done({ status: error ? (error.code ?? 1) : 0, stdout, all: stdout + stderr }),
      );
    });

  /** What a page is drawn with. */
  const draws = (app) => {
    cpSync(join(ROOT, 'runtime/page/page.blood'), join(app, 'bs_page.blood'));
    cpSync(join(ROOT, 'runtime/text/text.blood'), join(app, 'bs_text.blood'));
  };

  test('a page and the rules it imports, and what is wrong with them', async () => {
    const app = work('direct');
    const put = (name, text) => writeFileSync(join(app, name), text);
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
    draws(app);
    for (const name of ['carrier.rules.bs', 'label.page.bs']) cpSync(join(ROOT, 'examples', name), join(app, name));
    const program = async () => {
      const { status, all } = await run(app, blood, ['build', '--dev', '-o', 'ship']);
      assert.equal(status, 0, all);
      return (await run(app, join(app, 'ship'), [])).all;
    };
    assert.match(await program(), /<p class="label">Order 7 by courier<\/p>/);
    assert.ok(!existsSync(join(app, 'gen')));

    // The page stands as it was, and what it imports has changed.
    const rules = readFileSync(join(app, 'carrier.rules.bs'), 'utf8');
    put('carrier.rules.bs', rules.replace('50000 -> "courier"', '70000 -> "courier"'));
    assert.match(await program(), /Order 7 by freight/);

    put('carrier.rules.bs', rules.replace('order.country == "IN"', 'order.contry == "IN"'));
    assert.match((await run(app, blood, ['check'])).all, /carrier\.rules\.bs:6:14: Order has no `contry`; did you mean country\?/);

    put(
      'carrier.rules.bs',
      `use worth(order: Order) -> text from "ship.worth"\n${rules.replace('"IN" -> "post"', '"IN" -> worth(order)')}`,
    );
    assert.match((await run(app, blood, ['check'])).all, /expected `str`, found `i64`.* at carrier\.rules\.bs:7:/);
  });

  test('a model, to the same answers', async () => {
    const app = work('direct-model');
    const from = join(ROOT, 'test/apps/model');
    for (const name of ['package.blood', 'package.lock', 'main.blood', 'shop.model.bs']) cpSync(join(from, name), join(app, name));
    cpSync(join(ROOT, 'runtime/data/data.blood'), join(app, 'bs_data.blood'));
    draws(app);
    const { status, all } = await run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.equal((await run(app, join(app, 'app'), [])).stdout, readFileSync(join(from, 'expected.txt'), 'utf8'));
  });

  test('a whole app: pages, rules, a model and routes that import each other', async () => {
    const app = work('direct-orders');
    const from = join(ROOT, 'examples/orders');
    for (const name of [
      'package.blood',
      'package.lock',
      'main.blood',
      'shop.model.bs',
      'carrier.rules.bs',
      'site.page.bs',
      'orders.route.bs',
      'background.flow.bs',
    ])
      cpSync(join(from, name), join(app, name));
    draws(app);
    for (const part of ['data', 'photo', 'route', 'web'])
      cpSync(join(ROOT, `runtime/${part}/${part}.blood`), join(app, `bs_${part}.blood`));
    const { status, all } = await run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.ok(!existsSync(join(app, 'gen')));
    mkdirSync(join(app, 'inbox'));
    const file = join(app, 'inbox/one.json');
    writeFileSync(file, JSON.stringify({ name: 'Ada', email: 'a@x', country: 'IN', total: 900, lines: [{ sku: 'tea', count: 2 }] }));
    utimesSync(file, 1e9, 1e9);
    assert.match((await run(app, join(app, 'app'), ['--once'])).all, /order 1 from files, by post/);
    assert.equal(readdirSync(join(app, 'outbox/post')).length, 1);

    const routes = readFileSync(join(app, 'background.flow.bs'), 'utf8');
    writeFileSync(join(app, 'background.flow.bs'), routes.replace('let by = carrier(', 'let by = carier('));
    assert.match(
      (await run(app, blood, ['check'])).all,
      /background\.flow\.bs:\d+:\d+: there is no function `carier`; did you mean carrier\?/,
    );
  });

  test('an app with a language of its own', async () => {
    const app = work('direct-desk');
    const from = join(ROOT, 'examples/desk');
    for (const name of readdirSync(from)) if (/\w\.(bs|blood|lock)$/.test(name)) cpSync(join(from, name), join(app, name));
    draws(app);
    for (const part of ['data', 'photo', 'route', 'web'])
      cpSync(join(ROOT, `runtime/${part}/${part}.blood`), join(app, `bs_${part}.blood`));
    const { status, all } = await run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.ok(!existsSync(join(app, 'gen')));

    // The forms stand as they were, and what their language says has changed.
    const put = (name, was, is) => writeFileSync(join(app, name), readFileSync(join(from, name), 'utf8').replace(was, is));
    put('form.lang.bs', 'h2 {', 'h22 {');
    assert.match(
      (await run(app, blood, ['check'])).all,
      /there is no element `h22`; did you mean h2\? \(page written by .*form\.lang\.bs:30\)/,
    );
    put('form.lang.bs', '', '');
    put('contact.form.bs', 'order: int', 'order: itn');
    assert.match((await run(app, blood, ['check'])).all, /contact\.form\.bs:4:16: there is no type `itn`/);
  });

  test('an app with a language that a package brings, and all that is wrong with a file', async () => {
    const at = work('direct-shared');
    cpSync(join(ROOT, 'test/apps/shared'), at, { recursive: true, filter: (from) => !/\/(gen|\.blood)$/.test(from) });
    const app = join(at, 'app');
    cpSync(join(ROOT, 'runtime/text/text.blood'), join(app, 'bs_text.blood'));
    const { status, all } = await run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.match((await run(app, join(app, 'app'), [])).all, /Thank you, Ada: 120 cents\.\nThank you, Grace Hopper: …/);

    writeFileSync(
      join(app, 'two.rules.bs'),
      'rules fee(sum: int) -> int {\n  when sume > 100 -> 0\n  else -> 1\n}\n\nrules tip(cents: int) -> int {\n  else -> censt\n}\n',
    );
    const said = (await run(app, blood, ['check'])).all;
    assert.match(said, /two\.rules\.bs:2:8: there is no `sume` here; did you mean sum\?/);
    assert.match(said, /two\.rules\.bs:7:11: there is no `censt` here; did you mean cents\?/);
  });
});
