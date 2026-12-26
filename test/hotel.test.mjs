/** The hotel's server: a table, an API, and a flow that begins when somebody is let in. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

test('a guest arrives, is let in, and what follows is done once', async () => {
  const app = work('hotel');
  cpSync(join(ROOT, 'examples/hotel'), app, { recursive: true, filter: (from) => !/\/(gen|\.blood)$|\.db/.test(from) });
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 12000 + (process.pid % 2000);
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: 'hotel.db' } });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  server.stdout.on('data', (d) => (said += d));
  const until = async (what) => {
    for (let i = 0; !what.test(said); i++) {
      assert.ok(i < 100, said);
      await new Promise((go) => setTimeout(go, 100));
    }
  };
  try {
    await until(/http:/);
    const post = (to, body = {}) =>
      fetch(`http://127.0.0.1:${port}/guests${to}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const nigel = { name: 'Count Nigel', age: 611, coffin: 'No. 9' };
    assert.equal((await post('', nigel)).status, 201);
    assert.equal((await post('', { ...nigel, age: 'old' })).status, 422);
    for (let i = 0; i < 2; i++) assert.ok((await post('/1/let-in')).ok);
    await until(/Count Nigel is in\. Air coffin No\. 9\./);
    assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/guests`)).json(), [{ id: 1, ...nigel, stage: 'settling_in' }]);
    await new Promise((go) => setTimeout(go, 500));
    assert.equal(said.match(/Air coffin/g).length, 1, said);
  } finally {
    server.kill();
  }
});
