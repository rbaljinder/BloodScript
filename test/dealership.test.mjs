/** Forecourt: sixty cars and who asks about them, from the lot being filled to a car being sold, on pages, by calls and in the desk's window. */
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const run = promisify(execFile);
const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
  (x) => x && existsSync(join(x, 'rakt/package.blood')),
);
/** The first day from `n` days on that is a Sunday, or is none. */
const from = (n, sunday) => {
  const day = new Date(Date.now() + n * 864e5);
  return (day.getUTCDay() === 0) === sunday ? day.toISOString().slice(0, 10) : from(n + 1, sunday);
};

test('a lot is filled, asked about and sold from', async (t) => {
  const app = work('dealership');
  cpSync(join(ROOT, 'examples/forecourt'), app, { recursive: true, filter: (x) => !/\/(gen|\.blood|desk|forecourt\.db.*)$/.test(x) });
  // The window is an app of its own, and is built beside this one.
  const window = rakt && run('node', ['ui.mjs', 'examples/forecourt/desk/desk.ui.bs'], { cwd: ROOT });
  const built = await run(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app }).catch((e) => e);
  assert.ok(existsSync(join(app, 'gen/app')), built.stdout + built.stderr);

  const letters = [];
  const others = createServer((asked, answer) => {
    let body = '';
    asked.on('data', (d) => (body += d));
    asked.on('end', () => {
      if (asked.url.startsWith('/guide')) return answer.setHeader('content-type', 'application/json').end('{"low":18000,"high":25000}');
      assert.equal(asked.headers.authorization, 'Bearer k');
      letters.push(JSON.parse(body));
      answer.writeHead(204).end();
    });
  });
  await new Promise((go) => others.listen(0, '127.0.0.1', go));
  const port = await new Promise((go) => {
    const free = createServer().listen(0, '127.0.0.1', () => {
      const { port: found } = free.address();
      free.close(() => go(found));
    });
  });
  const outside = `http://127.0.0.1:${others.address().port}`;
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), {
    cwd: app,
    env: { ...process.env, PORT: String(port), SITE: site, MAIL_KEY: 'k', MAIL_URL: outside, GUIDE_URL: `${outside}/guide` },
  });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  t.after(async () => {
    others.close();
    if (server.exitCode === null) await new Promise((go) => server.once('exit', go).kill());
  });
  const until = async (what) => {
    for (let i = 0; !what(); i += 1) {
      assert.ok(i < 200 && server.exitCode === null, said);
      await new Promise((go) => setTimeout(go, 50));
    }
  };
  await until(() => said.includes('http:'));

  /** Somebody: `web` is what a browser sends, `api` what a program does. */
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
  // The opening stock goes in by the calls and forms that everybody has.
  const filled = (await run('node', ['fill.mjs', site], { cwd: app })).stdout;
  assert.match(filled, /60 cars, 8 questions/);
  const key = /key_\w+/.exec(filled)[0];
  const sign = async (name) => {
    const who = somebody();
    assert.equal((await who.web('POST', '/sign-in', { email: `${name}@forecourt.example`, password: 'correct horse' }))[0], 303);
    return who;
  };
  const [maya, luis, nora] = [await sign('maya'), await sign('luis'), somebody()];

  // What anybody sees: what was sold is gone, and what is asked for comes in the order that is asked for.
  const see = async (path) => (await nora.web('GET', path))[1];
  assert.match(await see('/'), /54 used cars/);
  const prices = (html) => [...html.matchAll(/<data value="(\d+)"/g)].map((x) => +x[1]);
  const cheapest = prices(await see('/cars?make=Honda&by=lowest'));
  assert.ok(cheapest.length > 2);
  assert.deepEqual(
    cheapest,
    cheapest.toSorted((a, b) => a - b),
  );
  assert.ok(prices(await see('/cars?upto=15000')).every((x) => x <= 15000));
  const [, { cars, total }] = await nora.api('GET', '/api/cars?by=newest&page=2');
  assert.deepEqual([total, cars.length > 0], [54, true]);
  assert.match(await see('/cars/FC-1003?down=2250&months=60'), /2020 Ford F-150 XLT.*\$410 a month/s);
  assert.equal((await nora.web('GET', '/cars/FC-9999'))[0], 404);

  // A drive is held to the hours, and an hour is one person's.
  const who = { name: 'Nora Lind', email: 'nora@x.test', phone: '' };
  const drive = (on, hour) => nora.web('POST', '/cars/FC-1003/drive', { ...who, on, hour });
  assert.match((await drive(from(2, true), 11))[1], /We are closed on Sundays\..*value="Nora Lind"/s);
  const due = from(2, false);
  assert.equal((await drive(due, 11))[0], 303);
  assert.match((await drive(due, 11))[1], /Somebody else drives it then\./);

  // An offer is answered at once, and one that is taken holds the car.
  const lot = async () => (await luis.api('GET', '/api/lot'))[1];
  const free = (await lot()).find((x) => x.state === 'listed' && x.stock === 'FC-1025');
  const offer = async (part) => {
    const [status, to] = await nora.web('POST', '/cars/FC-1025/offer', { ...who, offer: Math.round(free.price * part) });
    assert.equal(status, 303, to);
    return [to, await see(to)];
  };
  assert.match((await offer(0.5))[1], /We cannot go that low on this one\./);
  const [mine, answered] = await offer(1);
  assert.match(answered, /That is what we ask\. It is yours\./);
  assert.equal((await lot()).find((x) => x.id === free.id).state, 'reserved');
  assert.match((await nora.web('POST', '/cars/FC-1025/offer', { ...who, offer: 1 }))[1], /It is on hold, or sold\./);

  // Whoever keeps a car hears when it gets cheaper. What somebody asked is theirs only where they were signed in: an address proves nothing.
  assert.equal((await nora.web('POST', '/join', { ...who, password: 'correct horse' }))[0], 303);
  assert.doesNotMatch(await see('/saved'), /The price, /);
  assert.equal((await nora.web('POST', '/cars/FC-1002/keep'))[0], 303);
  assert.match(await see('/saved'), /RAV4/);
  assert.deepEqual((await luis.api('POST', '/api/lot/2/price', { price: 18000 }))[0], 204);
  assert.deepEqual((await luis.api('POST', '/api/lot/2/price', { price: 18000 }))[1].errors, {
    price: ['That is its price already, or it is sold.'],
  });
  await until(() => letters.some((x) => x.to === 'nora@x.test' && x.title === '2022 Toyota RAV4 XLE is $18,000 now'));

  // The desk is for who works there. One who buys closes it for whoever else asked, and the car leaves the lot.
  assert.equal((await somebody().api('GET', '/api/asks'))[0], 401);
  assert.equal((await nora.api('GET', '/api/asks'))[0], 403);
  assert.equal((await luis.api('POST', '/api/people', { email: 'nora@x.test', role: 'desk' }))[0], 403);
  const asks = async () => (await luis.api('GET', '/api/asks'))[1];
  const [low, high] = (await asks()).filter((x) => x.car.stock === 'FC-1025').toSorted((a, b) => a.offer - b.offer);
  const heat = (await luis.api('GET', `/api/asks/${high.id}/heat`))[1];
  assert.deepEqual([heat.answer, heat.because], [75, 'Asked. Made an offer. Is close to the price.']);
  assert.equal((await luis.api('POST', `/api/asks/${high.id}/answer`, { says: 'It is ready for you.' }))[0], 204);
  await until(() => letters.some((x) => x.say === `Luis Ortega has answered you: ${site}${mine}`));
  assert.equal((await luis.api('POST', `/api/asks/${high.id}/note`, { says: 'Pays cash.' }))[0], 204);
  assert.match(await see(mine), /It is ready for you\./);
  assert.doesNotMatch(await see(mine), /Pays cash/);
  assert.equal((await luis.api('POST', `/api/asks/${high.id}/move`, { stage: 'won' }))[0], 204);
  const after = await asks();
  assert.deepEqual(
    [high, low].map((x) => after.find((y) => y.id === x.id).stage),
    ['won', 'lost'],
  );
  assert.equal((await luis.api('GET', `/api/asks/${low.id}`))[1].reason, 'sold to another');
  assert.match(await see('/'), /53 used cars/);
  const figures = (await maya.api('GET', '/api/figures'))[1];
  assert.equal(figures.hands.find((x) => x.name === 'Luis Ortega').won, 1);
  assert.equal(figures.sold.at(-1).month, `${new Date().toISOString().slice(0, 7)}-01`);

  if (!rakt) return;
  // And the same in the window, with a key: a question is answered there, and a car gets another price.
  await window;
  const says = async (does) =>
    (
      await run(join(ROOT, 'dist/ui/desk-desk/desk'), ['--assets', join(resolve(rakt), 'assets'), '--say', '--do', does], {
        cwd: ROOT,
        env: { ...process.env, API_URL: `${site}/api`, API_KEY: key },
      })
    ).stdout;
  const [today, board, one] = await Promise.all([
    says('wait 600'),
    says('wait 600,press Asks,wait 400,press Priya Shah,key enter,wait 600,press Your answer,type It is.,wait 100,press Send,wait 800'),
    says('wait 600,press The lot,wait 400,press FC-1002,wait 700'),
  ]);
  assert.match(today, /Alex Morgan/);
  assert.match(board, /Priya Shah: 2020 Ford F-150/);
  assert.match(one, /Others go for \$18,000 to \$25,000/);
  assert.deepEqual((await luis.api('GET', '/api/asks/1'))[1].said.map((x) => [x.kind, x.says]).at(-1), ['reply', 'It is.']);
  assert.equal((await luis.api('GET', '/api/asks/1'))[1].stage, 'talking');
});
