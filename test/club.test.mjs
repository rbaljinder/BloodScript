/**
 * A chess club, as it was written by an agent that had never seen the languages and had the cheat sheet and five samples: every
 * file but `main.blood`, which is that of `bs new` with its names. Here people use it.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const listening = (server) => new Promise((go) => server.listen(0, '127.0.0.1', () => go(server.address().port)));
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test('a club that somebody wrote from the sheet alone', async () => {
  const app = work('club');
  cpSync(join(ROOT, 'test/apps/club'), app, { recursive: true, filter: (from) => !/\/(gen|\.blood)$/.test(from) });
  // Its screens are an app of their own.
  const all = readdirSync(app).filter((x) => x.endsWith('.bs'));
  const checked = spawnSync(compiler(), ['check', ...all], { cwd: app, encoding: 'utf8' });
  assert.equal(checked.stdout + checked.stderr, '');
  for (const x of all) if (x.endsWith('.ui.bs')) rmSync(join(app, x));
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8', maxBuffer: 1 << 28 });
  assert.equal(built.status, 0, built.stdout + built.stderr);

  // Where its letters go.
  const letters = [];
  const post = createServer((ask, answer) => {
    let body = '';
    ask.on('data', (d) => (body += d));
    ask.on('end', () => {
      letters.push([ask.headers.authorization, JSON.parse(body)]);
      answer.writeHead(200, { 'content-type': 'application/json' }).end('null');
    });
  });
  const at = await listening(post);
  const free = createServer();
  const port = await listening(free);
  await new Promise((go) => free.close(go));
  const server = spawn(join(app, 'gen/app'), {
    cwd: app,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE: 'club.db',
      FEDERATION_KEY: 'f',
      LETTERS: 'true',
      LETTERS_URL: `http://127.0.0.1:${at}`,
      LETTERS_KEY: 'l',
    },
  });
  let heard = '';
  server.stderr.on('data', (d) => (heard += d));
  const until = async (what) => {
    for (let i = 0; !(await what()); i += 1) {
      assert.ok(i < 200 && server.exitCode === null, heard);
      await new Promise((go) => setTimeout(go, 50));
    }
  };
  const somebody = () => {
    let cookie = '';
    return async (method, path, body) => {
      const api = path.startsWith('/api');
      const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        redirect: 'manual',
        headers: { cookie, accept: api ? 'application/json' : 'text/html', ...(api && body && { 'content-type': 'application/json' }) },
        body: body && (api ? JSON.stringify(body) : new URLSearchParams(body)),
      });
      cookie = answer.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      const text = await answer.text();
      const said = api
        ? text && JSON.parse(text)
        : text
            .replaceAll('<!-- -->', '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ');
      return [answer.status, answer.headers.get('location') ?? said];
    };
  };
  try {
    await until(() => heard.includes('http:'));
    const people = { Ada: somebody(), Bo: somebody(), Cy: somebody() };
    const { Ada, Bo } = people;
    assert.match(
      (await Ada('POST', '/welcome', { email: 'x', name: 'A', password: 'short', born: '' }))[1],
      /address will not do.*At least eight characters/,
    );
    for (const [name, ask] of Object.entries(people))
      assert.deepEqual(await ask('POST', '/welcome', { email: `${name}@x`, name, password: 'correct horse', born: '' }), [303, '/mine']);

    assert.deepEqual((await Ada('POST', '/api/seasons', { name: 'Spring', starts: day(1), ends: day(0) }))[1].errors, {
      ends: ['It ends before it starts.'],
    });
    const spring = { name: 'Spring', starts: day(0), ends: day(60) };
    assert.equal((await Bo('POST', '/api/seasons', spring))[0], 403);
    assert.deepEqual(await Ada('POST', '/api/seasons', spring), [201, 1]);
    for (const ask of Object.values(people)) assert.deepEqual(await ask('POST', '/seasons/1/join', { pool: 'C' }), [303, '/mine']);
    assert.match((await Bo('POST', '/seasons/1/join', { pool: 'C' }))[1], /You are in Spring already\./);

    // Each with each other, in rounds a week apart.
    assert.deepEqual(await Ada('POST', '/api/seasons/1/start', {}), [204, '']);
    assert.deepEqual((await Ada('POST', '/api/seasons/1/start', {}))[1].errors, { id: ['Spring is playing already.'] });
    const games = (await Ada('GET', '/api/seasons/1/games'))[1];
    assert.deepEqual(
      games.map((g) => [g.round, g.on]),
      [
        [1, day(0)],
        [2, day(7)],
        [3, day(14)],
      ],
    );
    assert.ok(games.every((g) => !('code' in g)));
    await until(() => letters.length === 3);
    assert.deepEqual([...new Set(letters.map((x) => x[0]))], ['Bearer l']);
    assert.deepEqual(letters.map((x) => x[1].to).sort(), ['Ada@x', 'Bo@x', 'Cy@x']);

    const db = new DatabaseSync(join(app, 'club.db'));
    db.exec('pragma busy_timeout = 5000');
    const page = (g) => `/games/${db.prepare('SELECT code FROM game WHERE id = ?').get(g.id).code}`;
    const [one, two] = games;
    const [white, black] = [one.white.who.name, one.black.who.name];
    const keep = (g, from_hour) => people[g.white.who.name]('POST', `${page(g)}/board`, { on: day(1), from_hour, board: 2, hours: 2 });
    assert.match((await keep(one, 9))[1], /From 10 to 22\./);
    assert.deepEqual(await keep(one, 18), [303, '/mine']);
    assert.match((await keep(two, 19))[1], /Board 2 is taken then\./);

    // How it went is for the two who play, and said once.
    const third = Object.keys(people).find((x) => x !== white && x !== black);
    assert.equal((await people[third]('GET', page(one)))[0], 404);
    assert.equal((await people[white]('POST', page(one), { result: 'white', moves: 41, say: 'Well played' }))[0], 303);
    assert.match((await people[black]('POST', page(one), { result: 'black', moves: 1, say: '' }))[1], /said how it went already/);
    // What is left empty is none.
    assert.equal((await people[black]('POST', page(one), { result: '', moves: '', say: 'Thank you' }))[0], 303);
    await until(async () => /10 points of rating: they were about as strong/.test((await people[black]('GET', page(one)))[1]));
    assert.match((await people[black]('GET', page(one)))[1], /white, 41 moves.*Well played.*Thank you/);

    assert.match((await somebody()('GET', '/'))[1], new RegExp(`Group C .* ${white} 1 1 0 0 1\\.0 .*${black} 1 0 0 1 0\\.0`));
    assert.match((await Ada('GET', `/year?of=${day(1).slice(0, 4)}`))[1], new RegExp(`0 of 1 41\\.0 ${white} \\(1\\)`));
    assert.equal((await Bo('GET', '/year'))[0], 403);
    assert.deepEqual((await Ada('GET', '/api/people?like=a'))[1], [
      { id: 1, name: 'Ada', rating: 1200 + { [white]: 10, [black]: -10, [third]: 0 }.Ada },
    ]);
  } finally {
    server.kill();
    post.close();
  }
});
