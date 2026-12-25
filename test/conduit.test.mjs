/** Conduit: the RealWorld API's own tests, as they are published, and then what it does beyond them. */
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const free = () =>
  new Promise((go) => {
    const one = createServer().listen(0, '127.0.0.1', () => {
      const { port } = one.address();
      one.close(() => go(port));
    });
  });

/** Conduit, built once, and as many of it as are asked for, each with a database of its own. */
const at = work('conduit');
cpSync(join(ROOT, 'examples/conduit/api'), at, { recursive: true, filter: (from) => !/\/(gen|\.blood|conduit\.db.*)$/.test(from) });
// What is by the clock is soon, and who sends the letters is on this machine, for once.
for (const [name, was, is] of [
  ['background.flow.bs', 'every 1m', 'every 1s'],
  ['background.flow.bs', 'every monday at 7:00', 'every 2s'],
  ['main.blood', 'ClientFetchConfig {}', 'ClientFetchConfig { allow_http: true, allow_private_ips: true }'],
]) {
  const text = readFileSync(join(at, name), 'utf8');
  assert.ok(text.includes(was), `${name} no longer says ${was}`);
  writeFileSync(join(at, name), text.replace(was, is));
}
const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: at, encoding: 'utf8' });

const pg = process.env.BS_TEST_PG;
const psql = (what) => assert.equal(spawnSync('psql', [pg, '-qc', what], { encoding: 'utf8' }).stderr, '');

async function conduit(kind, name, more = {}) {
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = await free();
  const its = `bs_conduit_${name}_${process.pid}`;
  if (kind === 'Postgres') psql(`create database ${its}`);
  const database = kind === 'Postgres' ? Object.assign(new URL(pg), { pathname: its }).href : `${name}.db`;
  const env = {
    ...process.env,
    PORT: port,
    DATABASE: database,
    MAIL_KEY: 'post-1',
    STAFF_EMAIL: 'staff@x.example',
    STAFF_PASSWORD: 'look-after-it',
    ...more,
  };
  const server = spawn(join(at, 'gen/app'), { cwd: at, env });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  const until = async (what, why) => {
    for (let i = 0; i < 100; i += 1) {
      const x = await what();
      if (x) return x;
      await new Promise((go) => setTimeout(go, 100));
    }
    throw new Error(`waited too long for ${why}: ${said}`);
  };
  await until(() => said.includes('http:'), 'the server');
  const at_ = `http://127.0.0.1:${port}`;
  /** Whoever has this token, asking. */
  const as = (token) => async (method, path, body) => {
    const headers = { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) };
    const answer = await fetch(`${at_}/api${path}`, { method, headers, body: body && JSON.stringify(body) });
    const text = await answer.text();
    return [answer.status, text ? JSON.parse(text) : null];
  };
  const join_ = async (username) =>
    as((await as()('POST', '/users', { user: { username, email: `${username}@x.example`, password: 'correct horse' } }))[1].user.token);
  return {
    at: at_,
    as,
    join: join_,
    until,
    close: async () => {
      if (server.exitCode === null) await new Promise((go) => server.once('exit', go).kill());
      if (kind === 'Postgres') psql(`drop database ${its}`);
    },
  };
}

const hurl = process.env.HURL ?? (spawnSync('hurl', ['--version']).status === 0 ? 'hurl' : '');

for (const kind of ['SQLite', 'Postgres']) {
  const no = kind === 'Postgres' && !pg && 'BS_TEST_PG names no server';

  // `HURL` is where Hurl 8 or later is: https://hurl.dev
  test(`the RealWorld API's own tests, as they are, on ${kind}`, { skip: no || (!hurl && 'no hurl here: HURL=/where/it/is') }, async () => {
    const app = await conduit(kind, 'spec');
    try {
      const from = join(ROOT, 'examples/conduit/spec');
      const all = readdirSync(from).filter((f) => f.endsWith('.hurl'));
      assert.equal(all.length, 13);
      const ran = await new Promise((go) => {
        const one = spawn(hurl, [
          '--test',
          '--jobs',
          '1',
          '--variable',
          `host=${app.at}`,
          '--variable',
          `uid=${Date.now()}`,
          ...all.map((f) => join(from, f)),
        ]);
        let words = '';
        one.stderr.on('data', (d) => (words += d));
        one.stdout.on('data', (d) => (words += d));
        one.on('close', (code) => go([code, words]));
      });
      assert.equal(ran[0], 0, ran[1]);
      assert.match(ran[1], /Succeeded files: +13 \(100\.0%\)/);
    } finally {
      await app.close();
    }
  });

  test(`what whoever writes has beyond them, on ${kind}`, { skip: no }, async () => {
    const app = await conduit(kind, 'writing');
    try {
      const [ada, ben] = [await app.join('ada'), await app.join('ben')];
      assert.equal((await ben('POST', '/profiles/ada/follow'))[1].profile.following, true);

      // A draft is there for whoever wrote it, and for nobody else.
      const [made, draft] = await ada('POST', '/drafts', { title: "What a Mill's For", tagList: ['mills', ' mills ', '', 'water'] });
      assert.deepEqual([made, draft.slug, draft.tagList], [201, 'what-a-mills-for', ['mills', 'water']]);
      assert.deepEqual(await ben('GET', `/articles/${draft.slug}`), [404, { errors: { article: ['not found'] } }]);
      assert.equal((await app.as()('GET', '/articles'))[1].articlesCount, 0);
      assert.deepEqual(await ada('POST', `/articles/${draft.slug}/publish`), [422, { errors: { body: ["can't be blank"] } }]);
      const body = '# Why\n\nIt grinds,\nand it hums.\n\n- slowly\n\n```\nturn  the\n  wheel\n```';
      await ada('PUT', `/articles/${draft.slug}`, { article: { title: 'What mills are for', description: 'Grinding', body } });
      assert.deepEqual(await ben('POST', `/articles/what-mills-are-for/publish`), [404, { errors: { article: ['not found'] } }]);
      assert.equal((await ada('POST', '/articles/what-mills-are-for/publish'))[0], 200);
      assert.deepEqual(await ada('POST', '/articles/what-mills-are-for/publish'), [409, { errors: { article: ['is out already'] } }]);

      // Its first address still leads to it, and whoever follows is told.
      assert.equal((await ben('GET', `/articles/${draft.slug}`))[1].article.slug, 'what-mills-are-for');
      const told = await app.until(async () => (await ben('GET', '/notices'))[1].notices[0], 'the news of it');
      assert.deepEqual([told.kind, told.from.username, told.article.slug, told.seen], ['published', 'ada', 'what-mills-are-for', false]);
      await ben('POST', '/notices/seen');
      assert.equal((await ben('GET', '/notices'))[1].unseen, 0);

      // As it is read: in parts, with how long that takes.
      const [, read] = await app.as()('GET', '/articles/what-mills-are-for/read');
      assert.deepEqual(read.blocks, [
        { kind: 'heading', text: 'Why' },
        { kind: 'text', text: 'It grinds, and it hums.' },
        { kind: 'item', text: 'slowly' },
        { kind: 'code', text: 'turn  the\n  wheel' },
      ]);
      assert.deepEqual(read.stats, { minutes: 1, bookmarked: false, comments: 0 });

      // What was there before can be had back.
      const [, past] = await ada('GET', '/articles/what-mills-are-for/history');
      assert.deepEqual(
        past.map((x) => x.title),
        ["What a Mill's For"],
      );
      assert.equal((await ben('GET', '/articles/what-mills-are-for/history'))[0], 404);
      assert.equal((await ada('POST', `/articles/what-mills-are-for/history/${past[0].id}`))[1].title, "What a Mill's For");
      assert.equal((await ada('GET', '/articles/what-mills-are-for/history'))[1].length, 2);

      // One that is due later is a draft until then.
      assert.deepEqual(await ada('POST', '/drafts', { title: 'Soon', due: '2020-01-01T00:00Z' }), [
        422,
        { errors: { due: ['is in the past'] } },
      ]);
      const soon = new Date(Date.now() + 3600e3).toISOString();
      const [, due] = await ada('POST', '/drafts', { title: 'Soon', description: 'd', body: 'b', due: soon });
      assert.deepEqual(
        (await ada('GET', '/me/articles?state=due'))[1].map((x) => [x.slug, x.due]),
        [[due.slug, soon]],
      );

      await ben('POST', '/articles/what-mills-are-for/favorite');
      await ben('POST', '/articles/what-mills-are-for/bookmark');
      const [, stats] = await ada('GET', '/me/stats');
      assert.deepEqual([stats.followers, stats.months.map((x) => x.favorites)], [1, [1]]);
      assert.deepEqual(
        stats.articles.filter((x) => x.state === 'published').map((x) => [x.favorites, x.bookmarked]),
        [[1, 1]],
      );
      assert.deepEqual(
        (await ben('GET', '/bookmarks'))[1].map((x) => x.slug),
        ['what-mills-are-for'],
      );
      assert.deepEqual((await ada('GET', '/bookmarks'))[1], []);
      assert.equal((await ada('DELETE', '/articles/what-mills-are-for'))[0], 204);
      assert.deepEqual((await ben('GET', '/bookmarks'))[1], []);
    } finally {
      await app.close();
    }
  });

  test(`what whoever reads has beyond them, on ${kind}`, { skip: no }, async () => {
    const app = await conduit(kind, 'reading');
    try {
      const [ada, ben, cat, dan] = await Promise.all(['ada', 'ben', 'cat', 'dan'].map((x) => app.join(x)));
      const write = (who, title, tagList = []) =>
        who('POST', '/articles', { article: { title, description: `About ${title}`, body: `${title} at length`, tagList } });
      for (const [who, title, tags] of [
        [ada, 'Bees', ['farm']],
        [ada, 'Hives', ['farm', 'wood']],
        [ben, 'Boats', ['wood']],
      ])
        assert.equal((await write(who, title, tags))[0], 201);
      assert.deepEqual(
        (await cat('GET', '/articles?like=ABOUT%20b'))[1].articles.map((x) => x.slug),
        ['boats', 'bees'],
      );
      assert.deepEqual(
        (await cat('GET', '/articles/hives/read'))[1].similar.map((x) => x.slug),
        ['boats', 'bees'],
      );
      await cat('POST', '/articles/bees/favorite');
      assert.equal((await cat('GET', '/trending'))[1][0].slug, 'bees');

      // An answer to an answer stands beside it, and each is told once.
      const [, first] = await cat('POST', '/articles/bees/comments', { comment: { body: 'Do they sting?' } });
      const [, answer] = await ada('POST', `/articles/bees/comments/${first.comment.id}/replies`, { body: 'Seldom.' });
      assert.equal((await ben('POST', `/articles/bees/comments/${answer}/replies`, { body: 'Often.' }))[0], 201);
      const [, read] = await ben('GET', '/articles/bees/read');
      assert.deepEqual(
        read.threads.map((x) => [x.body, x.replies.map((y) => [y.author.username, y.body])]),
        [
          [
            'Do they sting?',
            [
              ['ada', 'Seldom.'],
              ['ben', 'Often.'],
            ],
          ],
        ],
      );
      const kinds = async (who) => (await who('GET', '/notices'))[1].notices.map((x) => `${x.kind} ${x.from.username}`).sort();
      await app.until(async () => (await kinds(cat)).length === 2, 'the answers');
      assert.deepEqual(
        [await kinds(cat), await kinds(ada)],
        [
          ['reply ada', 'reply ben'],
          ['comment ben', 'comment cat', 'favorite cat'],
        ],
      );

      // Three who say it should not be here take it away until somebody has looked.
      assert.equal((await ben('POST', '/articles/boats/reports', { why: 'Mine' }))[0], 409);
      for (const who of [ada, cat]) assert.equal((await who('POST', '/articles/boats/reports', { why: 'An advertisement' }))[0], 201);
      assert.deepEqual(await cat('POST', '/articles/boats/reports', { why: 'Still' }), [
        409,
        { errors: { article: ['is reported by you already'] } },
      ]);
      assert.equal((await ada('GET', '/articles/boats'))[0], 200);
      await dan('POST', '/articles/boats/reports', { why: 'The same' });
      await app.until(async () => (await ada('GET', '/articles/boats'))[0] === 404, 'it to be hidden');
      assert.equal((await dan('GET', '/desk'))[0], 403);
      const staff = app.as(
        (await app.as()('POST', '/users/login', { user: { email: 'staff@x.example', password: 'look-after-it' } }))[1].user.token,
      );
      const [, cases] = await staff('GET', '/desk');
      assert.deepEqual(
        cases.map((x) => [x.article.slug, x.by.username]),
        [
          ['boats', 'ada'],
          ['boats', 'cat'],
          ['boats', 'dan'],
        ],
      );
      assert.equal((await staff('POST', `/desk/${cases[0].id}`, { hide: false }))[0], 204);
      assert.deepEqual([(await staff('GET', '/desk'))[1], (await ada('GET', '/articles/boats'))[0]], [[], 200]);

      // Whoever is barred is out at once.
      assert.equal((await staff('POST', '/desk/people/dan', { blocked: true }))[0], 204);
      assert.deepEqual(await dan('GET', '/me'), [401, { errors: { token: ['is missing'] } }]);
      assert.equal((await staff('POST', '/desk/people/staff', { blocked: true }))[0], 409);

      // Other sites may ask, by a token, and other programs may read along.
      const asked = await fetch(`${app.at}/api/articles`, {
        method: 'OPTIONS',
        headers: { origin: 'https://reader.example', 'access-control-request-method': 'POST' },
      });
      assert.deepEqual(
        [
          asked.status,
          asked.headers.get('access-control-allow-origin'),
          /Authorization/.test(asked.headers.get('access-control-allow-headers')),
        ],
        [204, '*', true],
      );
      assert.equal(
        (await fetch(`${app.at}/api/tags`, { headers: { origin: 'https://reader.example' } })).headers.get('access-control-allow-origin'),
        '*',
      );
      const feed = await (await fetch(`${app.at}/feed.json?tag=farm`)).json();
      assert.deepEqual(
        [feed.version, feed.items.map((x) => x.url)],
        ['https://jsonfeed.org/version/1.1', ['http://localhost:8080/article/hives', 'http://localhost:8080/article/bees']],
      );

      // The page of an article, for whoever is sent a link.
      const page = await fetch(`${app.at}/article/bees`, { headers: { accept: 'text/html' } });
      assert.deepEqual([page.status, page.headers.get('access-control-allow-origin')], [200, null]);
      assert.match(await page.text(), /<h1>Bees<\/h1>/);
    } finally {
      await app.close();
    }
  });

  test(`what happens by itself, on ${kind}`, { skip: no }, async () => {
    const letters = [];
    const post = createServer((q, a) => {
      let body = '';
      q.on('data', (d) => (body += d)).on('end', () => {
        letters.push([q.headers.authorization, q.url, JSON.parse(body)]);
        a.writeHead(200).end();
      });
    });
    await new Promise((go) => post.listen(0, '127.0.0.1', go));
    post.unref();
    const app = await conduit(kind, 'clock', { MAIL_URL: `http://127.0.0.1:${post.address().port}` });
    try {
      const [ada, ben, cat] = await Promise.all(['ada', 'ben', 'cat'].map((x) => app.join(x)));
      for (const who of [ben, cat]) await who('POST', '/profiles/ada/follow');
      assert.equal((await cat('PUT', '/me/newsletter', { on: false }))[0], 204);
      const due = new Date(Date.now() + 1500).toISOString();
      assert.equal((await ada('POST', '/drafts', { title: 'By itself', description: 'd', body: 'b', due }))[0], 201);
      assert.equal((await ben('GET', '/articles/by-itself'))[0], 404);
      await app.until(async () => (await ben('GET', '/articles/by-itself'))[0] === 200, 'it to come out');
      await app.until(async () => (await ben('GET', '/notices'))[1].unseen === 1, 'the news of it');
      await app.until(() => letters.length > 0, 'the letter');
      // Ben has asked for one, Cat for none, and Ada follows nobody.
      assert.deepEqual(letters[0], [
        'Bearer post-1',
        '/letters',
        { to: 'ben@x.example', subject: 'What you follow, this week', lines: ['By itself'] },
      ]);
      assert.ok(letters.every((x) => x[2].to === 'ben@x.example'));
    } finally {
      await app.close();
      post.close();
    }
  });
}

const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
  (x) => x && existsSync(join(x, 'raktui/package.blood')),
);

test('its screens, over its API', { skip: !rakt && 'RAKTUI names no checkout of RaktUI' }, async () => {
  const run = promisify(execFile);
  const app = await conduit('SQLite', 'screens');
  try {
    const [, dir] = [
      await run('node', ['ui.mjs', 'examples/conduit/screens/conduit.ui.bs'], { cwd: ROOT }),
      join(ROOT, 'dist/ui/screens-conduit'),
    ];
    const env = { ...process.env, CONDUIT_URL: `${app.at}/api` };
    const says = async (does) =>
      (await run(join(dir, 'conduit'), ['--assets', join(dir, 'assets'), '--size', '1240x1600', '--say', '--do', does], { env })).stdout;
    const [ada] = [await app.join('ada'), await app.join('ben')];
    await ada('POST', '/articles', { article: { title: 'Bees', description: 'On a roof', body: '# Why\n\nThey hum.', tagList: ['farm'] } });
    const as = (who, password = 'correct horse') =>
      `wait 300,press You,press E-mail,type ${who}@x.example,press Password,type ${password},press Sign in,wait 700`;

    // Without signing in one may read, and nothing else.
    const read = await says('wait 500,press Read on,wait 500');
    assert.ok(read.includes('They hum.') && !read.includes('What do you think?'), read);
    assert.match(await says(as('ada', 'wrong one here')), /Nobody has that address and password together/);

    const said = await says(`${as('ben')},press Read on,wait 500,press What do you think?,type Do they sting?,press Say it,wait 700`);
    assert.ok(said.includes('Do they sting?') && said.includes('1 comments'), said);
    assert.equal((await ada('GET', '/articles/bees/read'))[1].threads[0].body, 'Do they sting?');

    // A draft, and out it goes.
    const wrote = await says(
      `${as('ben')},press Write,wait 500,press Title,type Boats,press What it is about,type A garage,press The article,type One hull.,press Tags,type wood\\, boats,press Save,wait 900`,
    );
    assert.ok(wrote.includes('Saved as a draft') && wrote.includes('Draft'), wrote);
    assert.equal((await app.as()('GET', '/articles?author=ben'))[1].articlesCount, 0);
    const [, { user }] = await app.as()('POST', '/users/login', { user: { email: 'ben@x.example', password: 'correct horse' } });
    assert.deepEqual((await app.as(user.token)('GET', '/articles/boats'))[1].article.tagList, ['wood', 'boats']);
  } finally {
    await app.close();
  }
});

test.after(() => rmSync(at, { recursive: true, force: true }));
