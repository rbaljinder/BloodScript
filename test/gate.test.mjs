/** How often one may ask, over a real database, by two processes at once. */
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const app = join(ROOT, 'test/apps/gate');
const pg = process.env.BS_TEST_PG;

test('one who guesses is stopped, whichever process they ask', async (t) => {
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  for (const kind of ['SQLite', 'Postgres']) {
    const skip = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';
    await t.test(kind, { skip }, async () => {
      const psql = (...args) => assert.equal(spawnSync('psql', [pg, '-qc', ...args], { encoding: 'utf8' }).stderr, '');
      const name = `bs_gate_${process.pid}`;
      let db = join(work('gate'), `${process.pid}.db`);
      if (kind === 'Postgres') {
        psql(`create database ${name}`);
        const url = new URL(pg);
        url.pathname = name;
        db = url.href;
      }
      const port = 12000 + (process.pid % 2000) + (kind === 'SQLite' ? 0 : 2000);
      const running = [];
      let words = '';
      try {
        for (const own of [port, port + 1]) {
          const one = spawn(join(app, 'gen/app'), { env: { ...process.env, PORT: String(own), DATABASE: db } });
          running.push(one);
          let said = '';
          one.stderr.on('data', (d) => ((said += d), (words += d)));
          for (let i = 0; !said.includes('http:'); i++) {
            assert.ok(i < 100, said);
            await new Promise((go) => setTimeout(go, 100));
          }
        }
        let turn = 0;
        const ask = async (path, body, cookie = '') => {
          const answer = await fetch(`http://127.0.0.1:${port + (turn++ % 2)}${path}`, {
            method: 'POST',
            body: JSON.stringify(body),
            headers: { 'content-type': 'application/json', cookie },
          });
          return { status: answer.status, text: await answer.text(), headers: answer.headers };
        };
        const ada = await ask('/hire', { email: 'ada@x', password: 'right' });
        assert.deepEqual(JSON.parse(ada.text), [{ id: 1, email: 'ada@x' }]);
        const cookie = ada.headers.get('set-cookie').split(';')[0];

        const guesses = await Promise.all(Array.from({ length: 9 }, () => ask('/sign-in', { email: 'ada@x', password: 'wrong' })));
        assert.deepEqual(guesses.map((g) => g.status).sort(), [422, 422, 422, 429, 429, 429, 429, 429, 429], words);
        const late = await ask('/sign-in', { email: 'ada@x', password: 'right' });
        assert.equal(late.status, 429);
        assert.deepEqual(JSON.parse(late.text), { errors: { email: ['Too many tries. Wait a while, and try again.'] } });
        assert.ok(Number(late.headers.get('retry-after')) > 3500);

        const peek = (id) => fetch(`http://127.0.0.1:${port + (turn++ % 2)}/peek/${id}`).then((x) => x.status);
        assert.deepEqual((await Promise.all([1, 1, 1, 1, 2].map(peek))).sort(), [200, 200, 200, 429, 429], words);

        // Who was already in still is, and is counted by who they are.
        const change = (old) => ask('/change', { old, new: 'x' }, cookie);
        assert.equal((await change('right')).text, '"changed"');
        assert.equal((await change('wrong')).status, 404);
        const more = await change('right');
        assert.deepEqual([more.status, JSON.parse(more.text)], [429, { errors: { old: ['Later.'] } }]);

        // `allow me.nick` lets in whoever has one.
        assert.deepEqual([(await ask('/nicked', {}, cookie)).status, (await ask('/nicked', {})).status], [403, 401]);
        assert.equal((await ask('/nick', { nick: 'Al' }, cookie)).status, 204);
        assert.equal((await ask('/nicked', {}, cookie)).text, '2');

        // A password that takes long is worked out with nothing held, so a change that comes after it is not kept waiting.
        await ask('/hire', { email: 'slow@x', password: 'right' });
        const costs = '$argon2id$v=19$m=65536,t=8,p=1$c29tZXNhbHQ$c29tZXNhbHRzb21lc2FsdHNvbWVzYWx0MTIzNDU2Nzg';
        if (kind === 'Postgres') execFileSync('psql', [db, '-qc', `update person set secret = '${costs}' where email = 'slow@x'`]);
        else new DatabaseSync(db).prepare('update person set secret = ? where email = ?').run(costs, 'slow@x');
        const order = [];
        const first = ask('/sign-in', { email: 'slow@x', password: 'right' }).then((x) => order.push(['sign-in', x.status]));
        await new Promise((go) => setTimeout(go, 100));
        await ask('/note', { says: 'hi' }).then((x) => order.push(['note', x.status]));
        await first;
        assert.deepEqual(order, [
          ['note', 200],
          ['sign-in', 422],
        ]);

        // What a change asked still holds when it writes: of many who want a room for nights that overlap, one has it.
        for (const room of [1, 2, 3]) {
          const night = (i) => ask('/stay', { room, arrives: `2030-01-0${1 + (i % 5)}`, nights: 6 });
          const had = (await Promise.all(Array.from({ length: 24 }, (_, i) => night(i)))).map((x) => x.status).sort();
          assert.deepEqual(had, [200, ...Array(23).fill(422)], `${words} ${had}`);
        }

        // All of them together, and only for as long as was said.
        const notes = async (many) =>
          (await Promise.all(Array.from({ length: many }, () => ask('/note', { says: 'hi' })))).map((n) => n.status);
        const said = await notes(60);
        assert.ok(said.includes(429) && said.filter((s) => s === 200).length >= 20, String(said));
        await new Promise((go) => setTimeout(go, 1100));
        assert.deepEqual(await notes(3), [200, 200, 200]);
      } finally {
        for (const one of running) one.kill('SIGKILL');
        if (kind === 'Postgres') psql(`drop database ${name} with (force)`);
      }
    });
  }
});
