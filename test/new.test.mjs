/** `bs new`: the first minute with BloodScript, as someone would have it. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compiler } from '../bs.mjs';

const bs = compiler();
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
mkdirSync(dist, { recursive: true });
const cwd = mkdtempSync(join(dist, 'new-'));
const say = (...args) => spawnSync(bs, args, { cwd, encoding: 'utf8' });

test('a name that will not do, and one that is taken', () => {
  for (const name of ['My-App', '../up', '9lives', 'a b']) {
    const r = say('new', name);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /an app's name is of small letters/);
    assert.ok(!existsSync(join(cwd, name)));
  }
  assert.equal(say('new', 'taken').status, 0);
  assert.match(say('new', 'taken').stderr, /already something called taken/);
});

test('a new app runs, and does what it says', async () => {
  assert.equal(say('new', 'jotter').stdout, 'cd jotter && bs run\n');
  const app = join(cwd, 'jotter');
  assert.match(readFileSync(join(app, 'package.blood'), 'utf8'), /name: "jotter"/);
  const built = spawnSync(bs, ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 16000 + (process.pid % 2000);
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port) } });
  try {
    let said = '';
    server.stderr.on('data', (d) => (said += d));
    const until = async (what) => {
      for (let i = 0; !what.test(said); i++) {
        assert.ok(i < 100, said);
        await new Promise((go) => setTimeout(go, 100));
      }
    };
    await until(/http:/);
    const post = (path, body) => fetch(site + path, { method: 'POST', body: new URLSearchParams(body) });
    const page = await (await post('/notes', { body: 'milk & <eggs>' })).text();
    assert.match(page, /<li class="open">milk &amp; &lt;eggs&gt;<form action="\/notes\/1\/done" method="post">/);
    await until(/note 1 was written/);
    assert.match(await (await post('/notes/1/done', {})).text(), /<li class="done">milk/);
    assert.equal((await post('/notes', {})).status, 422);
    const api = (body) =>
      fetch(`${site}/api/notes`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const made = await api({ body: 'bread' });
    assert.deepEqual([made.status, await made.json()], [201, 2]);
    const no = await api({ body: ' ' });
    assert.deepEqual([no.status, (await no.json()).errors], [422, { body: ['A note says something.'] }]);
    assert.deepEqual(
      (await (await fetch(`${site}/api/notes`)).json()).map((n) => n.body),
      ['bread', 'milk & <eggs>'],
    );
    const [, sheet] = /<link rel="stylesheet" href="(\/styles\/site-\w+\.css)">/.exec(page);
    assert.match(await (await fetch(site + sheet)).text(), /li\.done\{color:#767676;text-decoration:line-through\}/);
  } finally {
    server.kill('SIGKILL');
  }
});

test('packages that are not on this machine yet are fetched, once, and what goes wrong with that is said', () => {
  const dir = mkdtempSync(join(dist, 'fetch-'));
  spawnSync(bs, ['new', 'app'], { cwd: dir });
  // Stands in for Blood, which has the packages of these tests already: it wants them until it was asked to fetch.
  const blood = join(dir, 'blood');
  const asks = (fetch) => {
    writeFileSync(join(dir, 'asked'), '');
    writeFileSync(
      blood,
      `#!/bin/sh
echo "$*" >> ${dir}/asked
if [ "$1" = pkg ]; then ${fetch}; exit; fi
grep -q pkg ${dir}/asked || { echo "error: package.lock: http: missing; run blood pkg fetch" >&2; exit 1; }
echo "ok: check"
`,
      { mode: 0o755 },
    );
    const { status, stderr } = spawnSync(bs, ['check'], { cwd: join(dir, 'app'), encoding: 'utf8', env: { ...process.env, BLOOD: blood } });
    return { status, stderr, asked: readFileSync(join(dir, 'asked'), 'utf8').trim().split('\n') };
  };
  const good = asks('true');
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(good.asked, ['check', 'pkg fetch', 'check']);
  assert.match(good.stderr, /^Fetching the packages in package\.lock[^\n]*\nok: check\n$/);
  const bad = asks('echo "pkg: no network" >&2; false');
  assert.equal(bad.status, 1);
  assert.deepEqual(bad.asked, ['check', 'pkg fetch']);
  assert.match(bad.stderr, /pkg: no network/);
});
