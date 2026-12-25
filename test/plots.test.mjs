/** What was natural to write and is now taken as it was meant, over a real database and over HTTP. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const app = join(ROOT, 'test/apps/plots');
const pg = process.env.BS_TEST_PG;

test('some of a list, a day that may be missing, one of a few or none, and a form of one button', async (t) => {
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  for (const kind of ['SQLite', 'Postgres']) {
    const skip = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';
    await t.test(kind, { skip }, async () => {
      const psql = (said) => assert.equal(spawnSync('psql', [pg, '-qc', said], { encoding: 'utf8' }).stderr, '');
      const name = `bs_plots_${process.pid}`;
      let db = join(work('plots'), `${process.pid}.db`);
      if (kind === 'Postgres') {
        psql(`create database ${name}`);
        const url = new URL(pg);
        url.pathname = name;
        db = url.href;
      }
      const port = 16000 + (process.pid % 2000) + (kind === 'SQLite' ? 0 : 2000);
      const site = `http://127.0.0.1:${port}`;
      const server = spawn(join(app, 'gen/app'), { env: { ...process.env, PORT: String(port), DATABASE: db } });
      let heard = '';
      server.stderr.on('data', (d) => (heard += d));
      const json = async (path, body) => {
        const answer = await fetch(`${site}/api${path}`, {
          method: body ? 'POST' : 'GET',
          body: body && JSON.stringify(body),
          headers: { accept: 'application/json', 'content-type': 'application/json' },
        });
        const text = await answer.text();
        assert.ok(answer.status < 300, `${path}: ${answer.status} ${text} ${heard}`);
        return text ? JSON.parse(text) : null;
      };
      const send = async (path, fields) => {
        const answer = await fetch(`${site}${path}`, { method: 'POST', body: new URLSearchParams(fields), redirect: 'manual' });
        return { status: answer.status, text: await answer.text() };
      };
      try {
        for (let i = 0; !heard.includes('http:'); i++) {
          assert.ok(i < 100 && server.exitCode === null, heard);
          await new Promise((go) => setTimeout(go, 100));
        }
        for (const x of ['East', 'North', 'West']) await json('/plots', { name: x });
        for (const [plot, who, since, until, fine] of [
          [1, 'Ann', '2019-05-20', '2022-05-01', true],
          [1, 'Bo', '2022-06-01', '2024-02-29', false],
          [1, 'Cy', '2024-03-01', undefined, true],
          [2, 'Di', '2018-01-31', undefined, false],
        ])
          await json('/leases', { plot, who, since, until, fine });

        const east = { name: 'East', held: 1, last: '2024-02-29', first: '2022-05-01' };
        const north = { name: 'North', held: 1, last: null, first: null };
        assert.deepEqual(await json('/plots'), [east, north, { name: 'West', held: 0, last: null, first: null }]);
        // One that goes by a `let` that goes by another has both.
        assert.deepEqual(await json('/taken'), [east, north]);
        assert.deepEqual(await json('/named?like=t'), [
          { name: 'East', now: [{ who: 'Cy', since: '2024-03-01' }] },
          { name: 'North', now: [] },
          { name: 'West', now: [] },
        ]);
        // The 1st of May is still in it, and the 1st of June of that year is held to June.
        const there = async (year) => (await json(`/there/${year}`)).map((x) => x.who);
        assert.deepEqual(await there(2022), ['Ann', 'Bo', 'Cy', 'Di']);
        assert.deepEqual(await there(2023), ['Bo', 'Cy', 'Di']);
        assert.deepEqual(await there(2024), ['Cy', 'Di']);

        // One that says no has said something: `== none` is of who has not, and `!paid` of both.
        for (const [id, paid] of [
          [1, true],
          [2, false],
          [3, false],
        ])
          assert.equal(await json(`/leases/${id}/paid`, { paid }), null);
        for (const where of ['/asked', '/asked/here']) assert.deepEqual(await json(where), { unsaid: 1, said: 3, no: 2, not: 3, yes: 1 });

        const steps = (state) => json(`/steps?state=${state}`);
        assert.deepEqual(await steps('planned'), { next: 'boarding', first: 'boarding', left: 10, day: null, many: 19 });
        assert.deepEqual(await steps('boarding'), { next: 'away', first: null, left: null, day: '2024-02-29', many: 6 });
        assert.deepEqual(await steps('away'), { next: null, first: null, left: null, day: '2024-03-01', many: 2 });

        for (const want of [303, 303]) assert.equal((await send('/come/1', {})).status, want, heard);
        const full = await send('/come/1', {});
        assert.equal(full.status, 422);
        assert.match(full.text, /2 times<\/p>.*<strong>Twice is enough\.<\/strong>/s);

        const silent = await send('/say/1', { wrong: '' });
        assert.equal(silent.status, 422);
        assert.match(silent.text, /<strong>Say what is wrong\.<\/strong>/);
        assert.equal((await send('/say/1', { wrong: 'a fence' })).status, 303);
        assert.match(await (await fetch(`${site}/say/1`)).text(), /<p>a fence<\/p>/);
      } finally {
        server.kill('SIGKILL');
        await new Promise((go) => (server.exitCode === null && server.signalCode === null ? server.on('exit', go) : go()));
        if (kind === 'Postgres') psql(`drop database ${name} with (force)`);
      }
    });
  }
});
