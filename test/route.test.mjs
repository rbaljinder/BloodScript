// What a route promises, over a real database: a message is handled whole or not at all, what it sends goes
// with it, a failure is tried again and then given up, and a worker that dies loses nothing.
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { work } from './fixtures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pg = process.env.BS_TEST_PG;
/** One app, written as routes and as flows. */
const apps = Object.fromEntries(
  ['route', 'flow'].map((how) => {
    const at = work(`till-${how}`);
    cpSync(join(root, 'test/apps/route'), at, { recursive: true, filter: (f) => basename(f) !== 'gen' });
    if (how === 'flow') {
      rmSync(join(at, 'till_routes.route.bs'));
      cpSync(join(root, 'test/apps/flow/till_routes.flow.bs'), join(at, 'till_routes.flow.bs'));
      const main = join(at, 'main.blood');
      writeFileSync(main, readFileSync(main, 'utf8').replaceAll('till_routes.route.', 'till_routes.flow.'));
    }
    const built = spawnSync(join(root, '.build/bs'), ['build', '--dev', '-o', 'gen/app'], { cwd: at, encoding: 'utf8' });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    return [how, join(at, 'gen/app')];
  }),
);

const order = (code, amount, ...lines) => JSON.stringify({ code, amount, lines: lines.map(([sku, count]) => ({ sku, count })) });

for (const [how, kind] of ['sqlite', 'postgres'].flatMap((k) => [
  ['route', k],
  ['flow', k],
])) {
  const app = apps[how];
  const skip = kind === 'postgres' && !pg ? 'set BS_TEST_PG to a Postgres to run this' : false;
  let made = 0;
  /** A database of its own for one test, and the app over it. */
  const fresh = () => {
    const cwd = mkdtempSync(join(root, 'dist/route-'));
    let db = join(cwd, 'app.db');
    if (kind === 'postgres') {
      const name = `bs_${how}_${process.pid}_${made++}`;
      const r = spawnSync('psql', [pg, '-qc', `CREATE DATABASE ${name}`], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const url = new URL(pg);
      url.pathname = `/${name}`;
      db = url.href;
    }
    const run = (...words) => spawnSync(app, [db, ...words], { cwd, encoding: 'utf8', timeout: 60000 });
    const say = (...words) => {
      const r = run(...words);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      return r.stdout.trim().split('\n');
    };
    return { cwd, db, run, say };
  };

  test(`${how}, ${kind}: one order, and all that comes of it`, { skip }, () => {
    const { say } = fresh();
    assert.deepEqual(say('put', 'orders', 'k1', order('abc', 200, ['tea', 1], ['none', 0], ['gift', 1], ['nails', 50])), ['true']);
    assert.deepEqual(say('put', 'orders', 'k1', order('abc', 200)), ['false'], 'the same key is the same message');
    say('put', 'orders', 'k2', order('small', 5));
    say('put', 'orders', 'k3', order('nothing', 0, ['tea', 1]));
    say('once');
    const want = [
      'sale abc 203',
      'sale small 10',
      'first: abc 203 t-abc c-k1',
      'first: small 10 t-small c-k2',
      'second: abc',
      'split: many nails',
      'split: tea',
      'tick: tick',
      'done queue:orders 3',
      `done route:till_routes.${how}.first 2`,
      `done route:till_routes.${how}.second 2`,
      `done route:till_routes.${how}.tick 1`,
      'ready queue:late 2',
    ];
    assert.deepEqual(say('show'), want);
    say('once');
    assert.deepEqual(say('show'), want, 'nothing is handled twice, and an hour is an hour');
    say('wait');
    say('once');
    assert.deepEqual(
      say('show').filter((l) => l.startsWith('late')),
      ['late: abc', 'late: small'],
    );
  });

  test(`${how}, ${kind}: what fails leaves nothing, and is tried again`, { skip }, () => {
    const { say } = fresh();
    say('put', 'orders', 'k', order('flaky', 1, ['tea', 1]));
    say('once');
    assert.deepEqual(say('show'), ['tick: tick', `done route:till_routes.${how}.tick 1`, 'ready queue:orders 1'], 'no sale, no message');
    say('wait');
    say('once');
    const after = say('show');
    assert.equal(after[0], 'sale flaky 6');
    assert.ok(after.includes('first: flaky 6 t-flaky c-k'));
  });

  test(`${how}, ${kind}: what keeps failing is given up, once`, { skip }, () => {
    const { say, run } = fresh();
    say('put', 'orders', 'k', order('hopeless', 1));
    for (let i = 0; i < 5; i++) {
      const r = run('once');
      assert.equal(/it never works/.test(r.stderr), i < 3, `try ${i + 1}: ${r.stderr}`);
      say('wait');
    }
    const show = say('show');
    assert.deepEqual(
      show.filter((l) => /hopeless|failed/.test(l)),
      ['dead: hopeless c-k', 'orders: gave up on hopeless', 'failed queue:orders 1'],
    );
    assert.deepEqual(say('again'), ['1']);
    assert.ok(say('show').includes('ready queue:orders 1'));
  });

  test(`${how}, ${kind}: what can never work is not tried again`, { skip }, () => {
    const { say, run } = fresh();
    say('put', 'orders', 'a', order('refused', 1));
    say('put', 'orders', 'b', '{"code":7}');
    assert.match(run('once').stderr, /this is no Order, at byte/);
    const show = say('show');
    assert.ok(show.includes('failed queue:orders 2'), show.join('\n'));
    assert.ok(show.includes('orders: gave up on refused'));
  });

  test(`${how}, ${kind}: a worker that dies loses nothing and repeats nothing`, { skip }, () => {
    const { say, run, cwd } = fresh();
    say('put', 'orders', 'k', order('crash', 1, ['tea', 1]));
    writeFileSync(join(cwd, 'crash'), '');
    assert.notEqual(run('once').status, 0);
    assert.deepEqual(
      say('show').filter((l) => /sale|split|orders/.test(l)),
      ['ready queue:orders 1'],
    );
    spawnSync('rm', [join(cwd, 'crash')]);
    say('once');
    assert.ok(say('show').includes('ready queue:orders 1'), 'it is that worker’s for a while yet');
    say('wait');
    say('once');
    assert.deepEqual(
      say('show').filter((l) => /sale|split|orders/.test(l)),
      ['sale crash 6', 'split: tea', 'done queue:orders 1'],
    );
  });

  test(`${how}, ${kind}: workers side by side each take their own`, { skip }, async () => {
    const { db, cwd, say } = fresh();
    say('fill', '400');
    const all = await Promise.all([1, 2, 3, 4].map(() => promisify(execFile)(app, [db, 'once'], { cwd })));
    for (const r of all) assert.equal(r.stderr, '');
    const seen = say('show').filter((l) => l.startsWith('many'));
    assert.equal(seen.length, 400);
    assert.equal(new Set(seen).size, 400);
  });

  test(`${how}, ${kind}: of those that say the same, one is handled, until it is long ago`, { skip }, () => {
    const { say } = fresh();
    const note = (key, who, n) => say('put', 'notes', key, JSON.stringify({ who, n }));
    note('a', 'ada', 1);
    note('b', 'ada', 1);
    note('c', 'ada', 2);
    say('once');
    const seen = () => say('show').filter((l) => l.startsWith('once:'));
    assert.deepEqual(seen(), ['once: ada 1', 'once: ada 2']);
    note('d', 'ada', 1);
    say('once');
    assert.equal(seen().length, 2);
    say('wait');
    note('e', 'ada', 1);
    say('once');
    assert.deepEqual(seen(), ['once: ada 1', 'once: ada 1', 'once: ada 2']);
  });

  test(`${how}, ${kind}: messages wait for each other, three at a time or for so long`, { skip }, () => {
    const { say } = fresh();
    const note = (key, who, n) => say('put', 'batch', key, JSON.stringify({ who, n }));
    for (const n of [1, 2, 3, 4]) note(`a${n}`, 'ada', n);
    note('b1', 'bo', 1);
    say('once');
    const seen = () => say('show').filter((l) => l.startsWith('batch'));
    assert.deepEqual(seen(), ['batch: 3 of no header c-a1', 'batched: ada 1', 'batched: ada 2', 'batched: ada 3']);
    say('once');
    assert.equal(seen().length, 4, 'the fourth waits');
    say('wait');
    say('once');
    assert.deepEqual(
      seen().filter((l) => /1 of|ada 4|bo/.test(l)),
      ['batch: 1 of no header c-a4', 'batch: 1 of no header c-b1', 'batched: ada 4', 'batched: bo 1'],
    );
  });

  test(`${how}, ${kind}: side by side, each is handled once and none is left out`, { skip }, async () => {
    const { db, cwd, say } = fresh();
    say('notes', 'notes', '70');
    say('notes', 'batch', '147');
    const all = await Promise.all([1, 2, 3, 4].map(() => promisify(execFile)(app, [db, 'once'], { cwd })));
    for (const r of all) assert.equal(r.stderr, '');
    const show = say('show');
    assert.equal(show.filter((l) => l.startsWith('once:')).length, 7);
    const batched = show.filter((l) => l.startsWith('batched:'));
    assert.equal(batched.length, 147);
    assert.equal(new Set(batched).size, 147);
    assert.equal(show.filter((l) => l.startsWith('batch: 3 of')).length, 49);
  });
}
