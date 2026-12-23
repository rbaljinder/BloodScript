/** What newcomers wrote in their first hour, served over both databases: `test/apps/tickets`. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const app = join(ROOT, 'test/apps/tickets');
const pg = process.env.BS_TEST_PG;

test('tickets', async (t) => {
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  for (const [kind, port] of [['SQLite', 26000], ['Postgres', 28000]]) {
    const skip = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';
    await t.test(kind, { skip }, async () => {
      const psql = (...args) => assert.equal(spawnSync('psql', [pg, '-qc', ...args], { encoding: 'utf8' }).stderr, '');
      const name = `bs_tickets_${process.pid}`;
      let db = join(work('tickets'), `${process.pid}.db`);
      if (kind === 'Postgres') {
        psql(`create database ${name}`);
        db = Object.assign(new URL(pg), { pathname: name }).href;
      }
      const at = `http://127.0.0.1:${port + (process.pid % 2000)}`;
      let one;
      let words;
      const until = async (what) => {
        for (let i = 0; !(await what()); i++) {
          assert.ok(i < 200, words);
          await new Promise((go) => setTimeout(go, 100));
        }
      };
      const start = async () => {
        words = '';
        one = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: at.split(':')[2], DATABASE: db } });
        one.stderr.on('data', (d) => (words += d));
        await until(() => words.includes('http:'));
      };
      const stop = () => new Promise((go) => one.once('exit', go).kill());
      const alter = (what) => {
        if (kind === 'Postgres') return assert.equal(spawnSync('psql', [db, '-qc', what], { encoding: 'utf8' }).stderr, '');
        const file = new DatabaseSync(db, { timeout: 5000 });
        file.exec(what);
        file.close();
      };
      try {
        await start();
        let cookie = '';
        const ask = async (method, path, body, headers = {}) => {
          const form = body instanceof URLSearchParams;
          const r = await fetch(at + path, {
            method,
            redirect: 'manual',
            headers: { cookie, ...(body && !form && { 'content-type': 'application/json' }), ...headers },
            body: form ? body : body && JSON.stringify(body),
          });
          const text = await r.text();
          return { status: r.status, text, json: text.startsWith('{') || text.startsWith('[') || /^"|^\d/.test(text) ? JSON.parse(text) : null, headers: r.headers };
        };
        const get = async (path) => {
          const r = await ask('GET', path);
          assert.equal(r.status, 200, `${path}: ${r.status} ${r.text} ${words}`);
          return r.json;
        };
        for (const [who, staff] of [['ada', true], ['bo', false]]) {
          assert.equal((await ask('POST', '/hire', { name: who, email: `${who}@x`, password: 'pw', staff })).status, 200, words);
        }

        // Keys are for staff, as that line says of whom they are for.
        const enter = async (who) => {
          const r = await ask('POST', '/in', new URLSearchParams({ email: `${who}@x`, password: 'pw' }));
          assert.equal(r.status, 303, r.text);
          cookie = r.headers.get('set-cookie').split(';')[0];
        };
        await enter('bo');
        assert.equal((await ask('POST', '/keys', { name: 'till' })).status, 403);
        await enter('ada');
        const key = (await ask('POST', '/keys', { name: 'till' })).json.key;
        cookie = '';
        assert.equal((await ask('GET', '/keys', null, { authorization: `Bearer ${key}` })).json[0].name, 'till');
        await enter('ada');

        const plan = async (title, starts, minutes, left, tone) =>
          (await ask('POST', '/v1/events', { title, starts, minutes, left, about: null, tone })).json;
        const jazz = await plan('Jazz', '2026-12-23T19:30:00Z', 90, 3, 'calm');
        const rock = await plan('Rock', '2026-12-23T19:00:00Z', 45, 9, 'loud');
        const talk = await plan('Talk', '2026-12-23T18:00:00Z', 200, 100, null);
        const titles = async (path) => (await get(path)).map((e) => e.title);

        // As long after it starts as its own row says, and one more thing when that is asked.
        assert.deepEqual(await titles('/v1/events?at=2026-12-23T20:00:00Z'), ['Talk', 'Jazz']);
        assert.deepEqual(await titles('/v1/events?at=2026-12-23T19:45:00Z&tone=calm'), ['Jazz']);
        assert.deepEqual(await titles('/v1/events?at=2026-12-23T19:44:59Z&tone=loud'), ['Rock']);
        assert.deepEqual(await titles('/v1/events?at=2026-12-23T21:20:00Z'), []);

        // Held to what may be missing: that both are missing is the same, and that one is, is not.
        assert.deepEqual(await titles('/v1/toned?tone=calm'), ['Jazz']);
        assert.deepEqual(await titles('/v1/toned'), ['Talk']);
        assert.deepEqual(await titles('/v1/other?tone=calm'), ['Talk']);
        assert.deepEqual(await titles('/v1/other'), ['Jazz']);
        assert.deepEqual(await titles('/v1/thirds?most=3'), ['Jazz', 'Rock']);
        assert.deepEqual(await titles('/v1/thirds?most=33'), ['Talk']);

        const price = async (query) => {
          const { answer, because } = await get(`/v1/price?${query}`);
          return [answer, because];
        };
        const day = 'starts=2026-12-23T19:30:00Z';
        assert.deepEqual(await price(`cents=1050&${day}&at=2026-12-16T19:30:00Z`), [893, 'a week ahead']);
        assert.deepEqual(await price(`cents=1050&${day}&at=2026-12-16T19:30:01Z`), [1050, '']);
        assert.deepEqual(await price(`cents=1050&${day}&at=2026-12-20T19:30:00Z&max=500`), [500, 'no more than was said']);

        // A page with a form about what its address names.
        cookie = '';
        const page = await ask('GET', `/events/${jazz}`);
        assert.equal(page.status, 200, page.text);
        assert.match(page.text, /<title>Jazz<\/title>/);
        assert.match(page.text, /Jazz, until 21:00/);
        assert.equal((await ask('GET', '/events/99')).status, 404);
        assert.equal((await ask('GET', '/events/x')).status, 400);
        const buy = (id, body) => ask('POST', `/events/${id}`, new URLSearchParams(body));
        const taken = async (id) => /(\d+) left, (\d+) taken/.exec((await ask('GET', `/events/${id}`)).text).slice(1).map(Number);

        let r = await buy(jazz, { name: ' ', code: '<b>', many: '2' });
        assert.equal(r.status, 422);
        assert.match(r.text, /Jazz, until 21:00/);
        assert.match(r.text, /<b>Who is it\?<\/b>/);
        assert.match(r.text, /<textarea name="code">&lt;b&gt;<\/textarea>/);
        assert.match(r.text, /<option value="1">one<\/option><option value="2" selected="">two<\/option>/);
        // A number that is none, for a thing that is there.
        r = await buy(jazz, { name: 'cy', code: 'abc', many: 'two' });
        assert.equal(r.status, 422);
        assert.match(r.text, /Jazz, until 21:00/);
        assert.equal((await buy(99, { name: 'cy', code: 'abc', many: '1' })).status, 404);

        // What was done before a check that fails is undone, and what it says is told.
        r = await buy(jazz, { name: 'cy', code: 'ab', many: '2' });
        assert.deepEqual([r.status, /<b>A longer one\.<\/b>/.test(r.text)], [422, true]);
        assert.deepEqual(await taken(jazz), [3, 0]);
        r = await buy(jazz, { name: 'cy', code: 'abc', many: '4' });
        assert.deepEqual([r.status, /<b>There are not so many left\.<\/b>/.test(r.text)], [422, true]);
        assert.deepEqual(await taken(jazz), [3, 0]);
        r = await buy(jazz, { name: 'cy', code: 'abc', many: '2' });
        assert.deepEqual([r.status, r.headers.get('location')], [303, `/events/${jazz}`]);
        assert.deepEqual(await taken(jazz), [1, 1]);
        const both = await Promise.all([0, 1].map(() => buy(jazz, { name: 'di', code: 'def', many: '1' })));
        assert.deepEqual(both.map((x) => x.status).sort(), [303, 422], 'the last one is sold once');
        assert.deepEqual(await taken(jazz), [0, 2]);
        assert.deepEqual([rock, talk].length, 2);

        // What the rows that point at each come to, and the first of them.
        await enter('ada');
        const sold = [{ title: 'Jazz', sold: 3, most: 90, cost: 3 }, { title: 'Rock', sold: 0, most: 45, cost: 0 }, { title: 'Talk', sold: 0, most: 200, cost: 0 }];
        assert.deepEqual(await get('/v1/sold'), sold);
        assert.deepEqual(await get('/v1/best'), { ...sold[0], most: 0 });

        // What is for midnight is not done because the app was put up at noon. It is once the next has come, and not again
        // when what was done long ago is forgotten.
        const nights = () => get('/v1/nights');
        assert.equal(await nights(), 0);
        alter(`update bs_message set key = 'timer:night.flow.nightly:0' where key like 'timer:%'`);
        await until(async () => (await nights()) === 1);
        await until(async () => (alter(`update bs_message set made = 0 where state = 'done' and key like 'timer:%'`), true));
        await stop();
        await start();
        await new Promise((go) => setTimeout(go, 2500));
        assert.equal(await nights(), 1);
        assert.equal(words.includes('nightly'), false, words);

        // A change that is a check.
        const admit = async (code) => {
          const x = await ask('POST', '/v1/admit', { code });
          return [x.status, x.json.wrong ?? x.json];
        };
        assert.deepEqual(await admit('ab'), [422, { code: 'That is no code.' }]);
        assert.deepEqual(await admit('abc'), [200, 'in']);
        assert.deepEqual(await admit('abc'), [422, { code: 'Used already.' }]);
      } finally {
        await stop();
        if (kind === 'Postgres') psql(`drop database ${name}`);
      }
    });
  }
});
