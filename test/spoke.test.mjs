/** Spoke, which has a file in every language: a bike from booked to collected, the letters it brings, and the bench's window. */
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const run = promisify(execFile);
const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
  (x) => x && existsSync(join(x, 'raktui/package.blood')),
);
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
/** The first day from `n` days on that is a Sunday, or is none. */
const from = (n, sunday) => {
  while ((new Date(day(n)).getUTCDay() === 0) !== sunday) n += 1;
  return day(n);
};

test('a bike from booked to collected', async (t) => {
  const app = work('spoke');
  cpSync(join(ROOT, 'examples/spoke'), app, { recursive: true, filter: (x) => !/\/(gen|\.blood|bench|app\.db.*)$/.test(x) });
  // The window is an app of its own, and is built beside this one.
  const window = rakt && run('node', ['ui.mjs', 'examples/spoke/bench/bench.ui.bs'], { cwd: ROOT });
  const built = await run(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app }).catch((e) => e);
  assert.ok(existsSync(join(app, 'gen/app')), built.stdout + built.stderr);

  const letters = [];
  const post = createServer((asked, answer) => {
    let body = '';
    asked.on('data', (d) => (body += d));
    asked.on('end', () => {
      assert.equal(asked.headers.authorization, 'Bearer k');
      letters.push(JSON.parse(body));
      answer.writeHead(204).end();
    });
  });
  await new Promise((go) => post.listen(0, '127.0.0.1', go));
  const port = await new Promise((go) => {
    const free = createServer().listen(0, '127.0.0.1', () => {
      const { port: found } = free.address();
      free.close(() => go(found));
    });
  });
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), {
    cwd: app,
    env: { ...process.env, PORT: String(port), SITE: site, MAIL_KEY: 'k', MAIL_URL: `http://127.0.0.1:${post.address().port}` },
  });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  t.after(async () => {
    post.close();
    if (server.exitCode === null) await new Promise((go) => server.once('exit', go).kill());
  });
  const until = async (what) => {
    for (let i = 0; !what(); i += 1) {
      assert.ok(i < 200 && server.exitCode === null, said);
      await new Promise((go) => setTimeout(go, 50));
    }
  };
  await until(() => said.includes('http:'));

  /** Somebody at the shop: `web` is what a browser sends, `api` what a program does. */
  const somebody = () => {
    let cookie = '';
    const ask = async (method, path, headers, body) => {
      const answer = await fetch(site + path, { method, redirect: 'manual', headers: { cookie, ...headers }, body });
      cookie = answer.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return [answer.status, answer.headers.get('location') ?? (await answer.text()).replaceAll('<!-- -->', '')];
    };
    return {
      web: (method, path, fields) => ask(method, path, { accept: 'text/html' }, fields && new URLSearchParams(fields)),
      api: async (method, path, fields) => {
        const headers = { accept: 'application/json', ...(fields && { 'content-type': 'application/json' }) };
        const [status, text] = await ask(method, path, headers, fields && JSON.stringify(fields));
        return [status, text && JSON.parse(text)];
      },
    };
  };
  const join_ = async (who, name) => {
    assert.deepEqual(await who.web('POST', '/join', { email: `${name}@x`, name, password: 'correct horse' }), [303, '/mine']);
    return who;
  };
  const [owner, ada] = [await join_(somebody(), 'Rosa'), await join_(somebody(), 'Ada')];

  // A day that will not do comes back with why, by the rules.
  const book = (bike, due, kind = 'city') => ada.web('POST', '/book', { bike, kind, due });
  assert.match((await book('Red Gazelle', from(2, true)))[1], /value="Red Gazelle".*We are closed on Sundays\./s);
  assert.match((await book('Red Gazelle', day(1), 'electric'))[1], /We need 2 days for that\./);
  const due = from(3, false);
  for (const bike of ['Red Gazelle', 'Brompton']) assert.deepEqual(await book(bike, due), [303, '/mine']);
  assert.match((await ada.web('GET', '/mine'))[1], /Ada, 2 with us.*Red Gazelle.*Waiting for a stand.*Brompton/s);

  // The bench is for who works there, and whoever joined first says who that is.
  assert.equal((await ada.api('GET', '/api/jobs'))[0], 403);
  assert.equal((await ada.api('POST', '/api/people', { email: 'Ada@x', role: 'owner' }))[0], 403);
  const mo = await join_(somebody(), 'Mo');
  assert.equal((await owner.api('POST', '/api/people', { email: 'Mo@x', role: 'mechanic' }))[0], 204);
  assert.deepEqual((await owner.api('POST', '/api/people', { email: 'No@x', role: 'mechanic' }))[1].errors, {
    email: ['Nobody has joined with that address.'],
  });
  for (const [name, price, count] of [
    ['Chain', 2400, 5],
    ['Brake pads', 900, 2],
    ['Chain', 2500, 1],
  ])
    assert.equal((await mo.api('POST', '/api/parts', { name, price, count }))[0], 204);
  const parts = async () => (await mo.api('GET', '/api/parts'))[1].map((x) => [x.name, x.price, x.left]);
  assert.deepEqual(await parts(), [
    ['Brake pads', 900, 2],
    ['Chain', 2500, 6],
  ]);

  assert.deepEqual(await mo.api('POST', '/api/jobs/1/move', { to: 'on the stand' }), [204, '']);
  assert.deepEqual((await mo.api('POST', '/api/jobs/1/move', { to: 'on the stand' }))[1].errors, { to: ['It is on the stand already.'] });
  // One part too few, and none is taken.
  const finish = (count) =>
    mo.api('POST', '/api/jobs/1/finish', {
      wants: [
        { part: 1, count: 1 },
        { part: 2, count },
      ],
    });
  assert.deepEqual((await finish(3))[1].errors, { wants: ['There are too few parts left for that.'] });
  assert.deepEqual((await parts())[1], ['Chain', 2500, 6]);
  const [status, done] = await finish(2);
  assert.deepEqual([status, done.state, done.cost, done.used.length], [200, 'ready', 4300, 2]);
  const page = (await somebody().web('GET', `/jobs/${done.code}`))[1];
  assert.match(page, /<title>Red Gazelle<\/title>.*1 × Chain, 25\.00 €.*2 × Brake pads, 9\.00 €.*Parts, and 25\.00 € for the work\./s);

  // Two of them by a flow, and one by what the language of our own wrote.
  await until(() => letters.length === 3);
  assert.deepEqual(letters.map((x) => x.title).toSorted(), ['Your Brompton', 'Your Red Gazelle', 'Your bike is ready']);
  assert.ok(letters.every((x) => x.to === 'Ada@x'));
  assert.equal(
    letters.find((x) => x.title === 'Your bike is ready').say,
    'Hello Ada,\nYour Red Gazelle is ready. Come and get it before six.',
  );
  assert.match(
    letters.find((x) => x.title === 'Your Red Gazelle').say,
    new RegExp(`We expect it on \\w+ \\d+ \\w+\\. ${site}/jobs/${done.code}`),
  );

  assert.deepEqual(await mo.web('POST', '/jobs/1/collect'), [303, '/']);
  assert.match((await ada.web('GET', '/mine'))[1], /Ada, 1 with us/);
  assert.match((await owner.web('GET', `/year?of=${due.slice(0, 4)}`))[1], /<td>2<\/td><td>1<\/td>/);

  if (!rakt) return;
  // The bench, with a key: what is on the board, what a bike had, and what is taken for the next.
  await window;
  const [, { key }] = await mo.api('POST', '/keys', { name: 'bench' });
  const says = async (does) =>
    (
      await run(join(ROOT, 'dist/ui/bench-bench/bench'), ['--assets', join(ROOT, 'dist/ui/bench-bench/assets'), '--say', '--do', does], {
        cwd: ROOT,
        env: { ...process.env, API_URL: `${site}/api`, API_KEY: key },
      })
    ).stdout;
  const shelf = await says('wait 500,press Parts,wait 300');
  assert.match(shelf, /Brake pads/);
  assert.match(shelf, /Chain/);
  // A card that can be dragged is opened by Enter. What is chosen in the drawer is taken off the shelf, and the letter goes out.
  const board = await says(
    'wait 500,press Brompton,key enter,wait 300,press Part,wait 200,press Chain (5 left),wait 200,press Ready,wait 800',
  );
  assert.match(board, /Ready Brompton/);
  assert.equal((await mo.api('GET', '/api/jobs/2'))[1].state, 'ready');
  assert.deepEqual((await parts())[1], ['Chain', 2500, 4]);
  await until(() => letters.length === 4);
});
