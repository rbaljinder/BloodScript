/** The help desk as it is: an app whose forms are in a language of its own. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  const port = 10000 + (process.pid % 2000);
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
    const post = (path, body, cookie = '') =>
      fetch(site + path, { method: 'POST', body: new URLSearchParams(body), headers: { cookie }, redirect: 'manual' });
    const get = (path, cookie = '') => fetch(site + path, { headers: { cookie, accept: 'text/html' }, redirect: 'manual' });
    const goes = (answer, to) => assert.deepEqual([answer.status, answer.headers.get('location')], [303, to]);
    goes(await post('/', { name: 'Ada <b>', order: '7', message: 'It broke' }), '/thanks');

    // What was sent is for who works here. The first to come leads, and nobody comes first twice.
    goes(await get('/inbox'), '/sign-in');
    assert.equal((await fetch(`${site}/inbox`)).status, 401);
    assert.equal((await post('/start', { email: 'a', name: 'a', password: 'short' })).status, 422);
    const kept = (answer) => answer.headers.get('set-cookie').split(';')[0];
    const first = await post('/start', { email: 'ada@x', name: 'Ada', password: 'correct horse' });
    goes(first, '/inbox');
    assert.match(first.headers.get('set-cookie'), /^session=[0-9a-f]{64}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/);
    assert.equal((await post('/start', { email: 'b', name: 'b', password: 'also first' })).status, 404);
    const ada = kept(first);
    const seen = await get('/inbox', ada);
    assert.equal(seen.headers.get('cache-control'), 'no-store');
    const inbox = await seen.text();
    assert.match(inbox, /<th>Order number<\/th>.*<tr><td>Ada &lt;b&gt;<\/td><td>7<\/td><td>It broke<\/td><td><\/td><\/tr>/);
    await until(/message 1 is waiting/);

    // What cannot be taken comes back as it was typed, with what is wrong beside it, and nothing is kept of it.
    const back = async (path, body) => {
      const answer = await post(path, body);
      assert.equal(answer.status, 422);
      return answer.text();
    };
    const unread = await back('/', { name: 'Bo "B"', order: 'seven', phone: '123' });
    assert.match(unread, /name="name" value="Bo &quot;B&quot;"\/><\/label>/);
    assert.match(unread, /name="order" value="seven"\/><strong class="error">This is a whole number\.<\/strong>/);
    assert.match(unread, /name="message" value=""\/><strong class="error">This is needed\.<\/strong>/);
    assert.match(unread, /name="phone" value="123"\/><\/label>/);
    // What can be read is held to its checks all the same, and an empty text is told in their words.
    assert.match(
      await back('/', { name: '', order: 'seven', message: 'x' }),
      /Say who you are\.<\/strong>.*value="seven"\/><strong class="error">This is a whole number\./,
    );
    const refused = await back('/', { name: '  ', order: '0', message: 'x' });
    assert.match(refused, /Say who you are\.<\/strong>.*value="0"\/><strong class="error">Order numbers start at 1\./);
    assert.match(await back('/call', { phone: '12' }), /value="12"\/><strong class="error">A number we can call/);
    assert.doesNotMatch(await (await get('/inbox', ada)).text(), /Bo|<td>0</);

    // Who may use what: somebody who leads, somebody who does not, and somebody who only says so.
    const bo = { email: 'bo@x', name: 'Bo', password: 'battery staple' };
    assert.equal((await post('/people', bo)).status, 401);
    goes(await post('/people', bo, ada), '/people');
    assert.match(await (await post('/people', bo, ada)).text(), /Somebody here has that address\./);
    const no = async (body) => (await post('/sign-in', body)).text();
    assert.equal(await no({ email: 'bo@x', password: 'x' }), (await no({ email: 'no@x', password: 'x' })).replace('no@x', 'bo@x'));
    const entered = kept(await post('/sign-in', bo));
    assert.equal((await get('/inbox', entered)).status, 200);
    assert.equal((await get('/people', entered)).status, 403);
    assert.equal((await post('/people', { ...bo, email: 'c' }, entered)).status, 403);
    for (const cookie of ['session=', "session=' OR 1=1 --", `${entered}0`]) goes(await get('/inbox', cookie), '/sign-in');
    const elsewhere = await fetch(`${site}/sign-out`, {
      method: 'POST',
      headers: { cookie: entered, origin: 'https://elsewhere.example' },
    });
    assert.equal(elsewhere.status, 403);
    const secure = await fetch(`${site}/sign-in`, {
      method: 'POST',
      body: new URLSearchParams(bo),
      headers: { 'x-forwarded-proto': 'https' },
      redirect: 'manual',
    });
    assert.match(secure.headers.get('set-cookie'), /^__Host-session=.*; Secure$/);
    assert.match((await post('/sign-out', {}, entered)).headers.get('set-cookie'), /^session=; .*Max-Age=0;/);
    goes(await get('/inbox', entered), '/sign-in');
    assert.equal((await get('/inbox', ada)).status, 200);

    // Whoever guesses is stopped after ten, though the eleventh be right, and it says the same of an address nobody has.
    // All at once is no way around it, nor are other capitals, and it holds up nobody else.
    const guess = async (email, password) => (await post('/sign-in', { email, password })).status;
    for (const who of ['bo@x', 'no@y']) {
      const guesses = await Promise.all(Array.from({ length: 14 }, (_, i) => guess(i % 2 ? who.toUpperCase() : ` ${who}`, 'x')));
      assert.deepEqual(guesses.sort(), [...Array(10).fill(422), ...Array(4).fill(429)], who);
    }
    const late = await post('/sign-in', bo);
    assert.equal(late.status, 429);
    assert.ok(Number(late.headers.get('retry-after')) > 800 && Number(late.headers.get('retry-after')) <= 900);
    assert.match(await late.text(), /value="bo@x"\/>.*<strong class="error">That is too many tries\./);
    assert.equal(late.headers.get('set-cookie'), null);
    // Who gets in starts from nothing, so ten wrong in a year are not held against them.
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 5; k++) assert.equal(await guess('ada@x', 'x'), 422);
      assert.equal(await guess('ada@x', 'correct horse'), 303);
    }
    // Once the time is over it is counted anew.
    const counts = new DatabaseSync(join(app, 'app.db'));
    counts.exec('pragma busy_timeout = 5000; update bs_try set due = 1');
    counts.close();
    assert.equal(await guess('bo@x', bo.password), 303);

    // What the database has of either is of no use to whoever reads it, and other programs know the password by it.
    const db = new DatabaseSync(join(app, 'app.db'), { readOnly: true });
    const all = db.prepare('select key from bs_session').all();
    assert.ok(all.length > 0 && all.every(({ key }) => !ada.includes(key)));
    const { secret } = db.prepare("select secret from person where email = 'ada@x'").get();
    db.close();
    const [, kind, , cost, salt, hash] = secret.split('$');
    assert.deepEqual([kind, cost], ['argon2id', 'm=19456,t=2,p=1']);
    const nonce = Buffer.from(salt, 'base64');
    const made = crypto.argon2Sync?.(kind, { message: 'correct horse', nonce, parallelism: 1, tagLength: 32, memory: 19456, passes: 2 });
    if (made) assert.equal(made.toString('base64').replace(/=+$/, ''), hash);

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
