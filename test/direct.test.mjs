/** A `blood` that compiles `.bs` files itself, from `direct/build.sh`: the same app, with nothing generated. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT, work } from './fixtures.mjs';

const blood = process.env.BS_DIRECT;

test('blood compiles .bs files itself', { skip: !blood && 'BS_DIRECT names no such blood' }, async (t) => {
  const run = (cwd, program, args) => {
    const { status, stdout, stderr } = spawnSync(program, args, { cwd, encoding: 'utf8' });
    return { status, stdout, all: stdout + stderr };
  };

  await t.test('a page and the rules it imports, and what is wrong with them', () => {
    const app = work('direct');
    const put = (name, text) => writeFileSync(join(app, name), text);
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
    cpSync(join(ROOT, 'runtime/page.blood'), join(app, 'bs_page.blood'));
    for (const name of ['carrier.rules.bs', 'label.page.bs']) cpSync(join(ROOT, 'examples', name), join(app, name));
    const program = () => {
      const { status, all } = run(app, blood, ['build', '--dev', '-o', 'ship']);
      assert.equal(status, 0, all);
      return run(app, join(app, 'ship'), []).all;
    };
    assert.match(program(), /<p class="label">Order 7 by courier<\/p>/);
    assert.ok(!existsSync(join(app, 'gen')));

    // The page stands as it was, and what it imports has changed.
    const rules = readFileSync(join(app, 'carrier.rules.bs'), 'utf8');
    put('carrier.rules.bs', rules.replace('50000 then "courier"', '70000 then "courier"'));
    assert.match(program(), /Order 7 by freight/);

    put('carrier.rules.bs', rules.replace('order.country == "IN"', 'order.contry == "IN"'));
    assert.match(run(app, blood, ['check']).all, /carrier\.rules\.bs:6:14: Order has no `contry`; did you mean country\?/);

    put(
      'carrier.rules.bs',
      `use worth(order: Order) -> text from "ship.worth"\n${rules.replace('"IN" then "post"', '"IN" then worth(order)')}`,
    );
    assert.match(run(app, blood, ['check']).all, /expected `str`, found `i64`.* at carrier\.rules\.bs:7:/);
  });

  await t.test('a model, to the same answers', () => {
    const app = work('direct-model');
    const from = join(ROOT, 'test/apps/model');
    for (const name of ['package.blood', 'package.lock', 'main.blood', 'shop.model.bs']) cpSync(join(from, name), join(app, name));
    cpSync(join(ROOT, 'runtime/data/data.blood'), join(app, 'bs_data.blood'));
    const { status, all } = run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.equal(run(app, join(app, 'app'), []).stdout, readFileSync(join(from, 'expected.txt'), 'utf8'));
  });

  await t.test('a whole app: pages, rules, a model and routes that import each other', () => {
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
    ])
      cpSync(join(from, name), join(app, name));
    cpSync(join(ROOT, 'runtime/page.blood'), join(app, 'bs_page.blood'));
    for (const part of ['data', 'route', 'web']) cpSync(join(ROOT, `runtime/${part}/${part}.blood`), join(app, `bs_${part}.blood`));
    const { status, all } = run(app, blood, ['build', '--dev', '-o', 'app']);
    assert.equal(status, 0, all);
    assert.ok(!existsSync(join(app, 'gen')));
    mkdirSync(join(app, 'inbox'));
    const file = join(app, 'inbox/one.json');
    writeFileSync(file, JSON.stringify({ name: 'Ada', email: 'a@x', country: 'IN', total: 900, lines: [{ sku: 'tea', count: 2 }] }));
    utimesSync(file, 1e9, 1e9);
    assert.match(run(app, join(app, 'app'), ['--once']).all, /order 1 from folder, by post/);
    assert.equal(readdirSync(join(app, 'outbox/post')).length, 1);

    const routes = readFileSync(join(app, 'orders.route.bs'), 'utf8');
    writeFileSync(join(app, 'orders.route.bs'), routes.replace('let by = carrier(', 'let by = carier('));
    assert.match(run(app, blood, ['check']).all, /orders\.route\.bs:\d+:\d+: there is no function `carier`; did you mean carrier\?/);
  });
});
