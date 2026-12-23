/** The help desk as it is: an app whose forms are in a language of its own. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

test('a form asks, keeps and shows, from what it says it asks', async () => {
  const app = work('desk');
  cpSync(join(ROOT, 'examples/desk'), app, { recursive: true, filter: (from) => !/\/(gen|\.blood)$/.test(from) });
  const blood = (...args) => {
    const { status, stdout, stderr } = spawnSync(compiler(), args, { cwd: app, encoding: 'utf8' });
    return { status, all: stdout + stderr };
  };
  const built = blood('build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.all);
  const port = 30000 + (process.pid % 10000);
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
    const asked = await (await fetch(site)).text();
    assert.match(asked, /<h2>Write to us<\/h2><p>We answer within a day\.<\/p><label>Your name<input required="" name="name"\/><\/label>/);
    assert.match(asked, /<input type="number" required="" name="order"\/>.*<input name="phone"\/>/);
    const post = (path, body) => fetch(site + path, { method: 'POST', body: new URLSearchParams(body) });
    const inbox = await (await post('/contact', { name: 'Ada <b>', order: '7', message: 'It broke' })).text();
    assert.match(inbox, /<th>Order number<\/th>.*<tr><td>Ada &lt;b&gt;<\/td><td>7<\/td><td>It broke<\/td><td><\/td><\/tr>/);
    await until(/message 1 is waiting/);
    assert.equal((await post('/contact', { name: 'Ada', order: 'seven', message: 'x' })).status, 400);
    assert.match(await (await fetch(`${site}/call`)).text(), /<h2>Ask for a call<\/h2><label>Phone<input/);
  } finally {
    server.kill('SIGKILL');
  }

  // What Blood itself finds is said of the form too, and a language is read whether or not a file is in it.
  const form = readFileSync(join(app, 'callback.form.bs'), 'utf8');
  const put = (text) => writeFileSync(join(app, 'callback.form.bs'), text);
  put(`use nowhere(n: int) -> text from "desk_app.nowhere"\n${form.replace('"Phone"', 'nowhere(1)')}`);
  assert.match(blood('check').all, /callback\.form\.bs:\d/);
  put(form);
  writeFileSync(join(app, 'spare.lang.bs'), 'language spare\nstart top\ntop a =\nwrite b as page { }\n');
  assert.match(blood('check').all, /spare\.lang\.bs:4:7: there is no word `b`/);
});
