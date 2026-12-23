/**
 * How many requests a second the workshop's API answers, and how long one waits: signed in, over a real database file.
 * Beside it, the least a Blood server can do, and the same API by hand in Node over the same file. Every answer is
 * checked before anything is timed. The server and `wrk`, which asks, have cores of their own, half each. `PARTS` is how
 * many parts there are, and `SAVE=1` keeps the numbers in `result.json`, for the site.
 *
 *     node bench/api.mjs [seconds] [connections]
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { compiler } from '../bs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const seconds = process.argv[2] ?? '4';
const connections = process.argv[3] ?? '64';
const parts = Number(process.env.PARTS ?? 10_000);
const only = process.env.ONLY ?? '';
const cores = cpus().length;
const half = Math.max(1, Math.floor(cores / 2));
const SERVER = process.env.SERVER_CORES ?? `0-${half - 1}`;
const ASKER = `${half}-${cores - 1}`;

const dir = mkdtempSync(join(tmpdir(), 'bs-api-'));
const blood = process.env.BLOOD ?? 'blood';
const quiet = { stdio: ['ignore', 'ignore', 'inherit'] };
const app = join(dir, 'app');
cpSync(join(HERE, '../examples/workshop'), app, { recursive: true, filter: (from) => !/\/(gen|\.blood|app\.db.*)$/.test(from) });
cpSync(join(HERE, 'bare'), join(dir, 'bare'), { recursive: true, filter: (from) => !/\/(gen|\.blood)$/.test(from) });
execFileSync(compiler(), ['build', '--release', '-o', 'gen/app'], { cwd: app, ...quiet });
execFileSync(blood, ['build', '--release', '-o', 'bare'], { cwd: join(dir, 'bare'), ...quiet });

const DATABASE = join(app, 'app.db');
const running = [];
let port = 21000 + (process.pid % 9000);
const start = async (cmd, args, env = {}) => {
  const at = `http://127.0.0.1:${++port}`;
  const one = spawn('taskset', ['-c', SERVER, cmd, ...args], { cwd: app, env: { ...process.env, PORT: String(port), DATABASE, ...env } });
  running.push(one);
  let said = '';
  one.stderr.on('data', (d) => (said += d));
  for (let i = 0; !said.includes('http:'); i++) {
    if (i > 100) throw new Error(`${cmd}: ${said}`);
    await new Promise((go) => setTimeout(go, 100));
  }
  await new Promise((go) => setTimeout(go, 200));
  return { at, stop: () => new Promise((go) => (one.on('exit', go), one.kill())) };
};
let cookie = '';
const ask = async (at, method, path, body) => {
  const json = typeof body === 'string';
  const got = await fetch(at + path, {
    method,
    body,
    redirect: 'manual',
    headers: { cookie, ...(json && { 'content-type': 'application/json' }) },
  });
  return { status: got.status, set: got.headers.get('set-cookie'), text: await got.text() };
};

const patch = join(dir, 'patch.lua');
writeFileSync(patch, 'wrk.method = "PATCH"\nwrk.body = "{\\"more\\":1}"\nwrk.headers["Content-Type"] = "application/json"\n');
const rows = [];
const time = (what, at, path, script) => {
  if (only && !what.includes(only)) return;
  const args = ['-c', ASKER, 'wrk', '-t', '2', '-c', connections, '-d', `${seconds}s`, '--latency', '-H', `Cookie: ${cookie}`];
  const said = execFileSync('taskset', [...args, ...(script ? ['-s', script] : []), at + path], { encoding: 'utf8' });
  assert.doesNotMatch(said, /Non-2xx|Socket errors/, `${what}: ${said}`);
  const pick = (re) => re.exec(said)?.[1] ?? '?';
  const row = {
    what,
    'a second': Math.round(Number(pick(/Requests\/sec:\s+([\d.]+)/))),
    median: pick(/50%\s+(\S+)/),
    '99 of 100': pick(/99%\s+(\S+)/),
  };
  rows.push(row);
};

try {
  const bs = await start(join(app, 'gen/app'), [], { LEAD: 'ada@x', PASSWORD: 'correct horse' });
  cookie = (await ask(bs.at, 'POST', '/sign-in', new URLSearchParams({ email: 'ada@x', password: 'correct horse' }))).set.split(';')[0];
  for (let i = 1; i <= 100; i++)
    await ask(bs.at, 'POST', '/api/parts', JSON.stringify({ sku: `sku${i}`, name: `Part ${i}`, price: 100 * i }));
  for (let i = 1; i <= 100; i++) await ask(bs.at, 'PATCH', `/api/parts/sku${i}`, '{"more":1000}');
  for (let i = 1; i <= 20; i++) {
    await ask(
      bs.at,
      'POST',
      '/',
      new URLSearchParams({
        name: `N ${i}`,
        phone: `55501${100 + i}`,
        bike: `Bike ${i}`,
        fault: i % 3 ? 'bell is quiet' : 'front brake rubs',
      }),
    );
    await ask(bs.at, 'POST', `/jobs/${i}/parts`, new URLSearchParams({ sku: `sku${i}`, count: '2' }));
  }
  // As many parts as a shop of some size has.
  const db = new DatabaseSync(DATABASE);
  db.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE');
  const put = db.prepare('INSERT INTO "part" ("sku", "name", "price", "left", "least", "coming") VALUES (?, ?, ?, 10, 2, 0)');
  for (let i = 101; i <= parts; i++) put.run(`sku${i}`, `Part ${i}`, i);
  db.exec('COMMIT');
  db.close();
  const node = await start(process.execPath, ['--no-warnings', join(HERE, 'node.mjs')]);
  for (const path of ['/api/parts/sku7', '/api/jobs']) {
    const [a, b] = [await ask(bs.at, 'GET', path), await ask(node.at, 'GET', path)];
    assert.equal(a.status, 200);
    assert.deepEqual(JSON.parse(a.text), JSON.parse(b.text), path);
  }
  for (const one of [bs, node]) assert.equal((await ask(one.at, 'PATCH', '/api/parts/sku9', '{"more":1}')).text, 'true');
  assert.equal(JSON.parse((await ask(bs.at, 'GET', '/api/jobs')).text).length, 20);

  const bare = await start(join(dir, 'bare/bare'), []);
  time('A fixed text, from a bare Blood server', bare.at, '/api/parts/sku7');
  await bare.stop();
  time('One part', bs.at, '/api/parts/sku7');
  time('One part, Node', node.at, '/api/parts/sku7');
  time('Twenty jobs, from five tables', bs.at, '/api/jobs');
  time('Twenty jobs, from five tables, Node', node.at, '/api/jobs');
  time('A change to the stock', bs.at, '/api/parts/sku9', patch);
  time('A change to the stock, Node', node.at, '/api/parts/sku9', patch);
  time('Twenty jobs, as a page', bs.at, '/bench');
  console.table(rows);
  if (process.env.SAVE) writeFileSync(join(HERE, 'result.json'), `${JSON.stringify(rows, null, 2)}\n`);
} finally {
  for (const x of running) x.kill();
  if (process.env.KEEP) console.log(dir);
  else rmSync(dir, { recursive: true, force: true });
}
