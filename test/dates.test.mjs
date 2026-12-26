/** `day` and `time`: the calendar under them, what is refused, and a library that keeps both in a real database. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const pg = process.env.BS_TEST_PG;
const dir = work('dates');
const bs = (cwd, ...args) => spawnSync(compiler(), args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
/** What a file becomes, or what is wrong with it. */
const blood = (name, text) => {
  writeFileSync(join(dir, name), text);
  const r = bs(dir, 'blood', name);
  return r.status === 0 ? r.stdout : r.stderr.split('\n')[0];
};

const DAY = 86400000;
/** The library is shut then, says one of its rules, and nobody pays: which holds on those days here as well. */
const shut = (on) => on >= '2026-12-24' && on <= '2027-01-01';
const iso = (ms) => new Date(ms).toISOString();
const say = (locale) => (ms) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...locale })
    .formatToParts(new Date(ms))
    .filter((x) => x.type !== 'literal')
    .map((x) => x.value)
    .join(' ');
const long = say({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

test('the calendar is the one JavaScript has', () => {
  // Every day of three hundred years, and every 97th there is: all months, leap years and centuries.
  writeFileSync(
    join(dir, 'days.bs'),
    `fn line(n: i64) -> str {
    let d = bs.time.Day { n }
    let back = bs.time.parse_day(bs.time.iso(d)) ?? bs.time.Day { n: 0 }
    let t = bs.time.Time { ms: n * 86400000 + (n * 7919).abs() % 86400000 }
    let again = bs.time.parse_time(bs.time.iso(t)) ?? bs.time.Time { ms: 0 }
    "\${bs.time.iso(d)} \${bs.time.format(d, "dddd D MMMM YYYY")} \${bs.time.iso(bs.time.moved(d, 2678400000))} \${bs.time.iso(t)} \${back == d && again == t && bs.time.day(t) == d}"
}
let out = ""
for n in -25567i64..84007 { out.push(line(n)); out.push("\\n") }
let n: i64 = -719162
while n <= 2932896 { out.push(line(n)); out.push("\\n"); n += 97 }
say(out)
`,
  );
  const ran = bs(dir, 'days.bs');
  assert.equal(ran.status, 0, ran.stderr);
  const lines = ran.stdout.trim().split('\n');
  const all = [];
  for (let n = -25567; n < 84007; n += 1) all.push(n);
  for (let n = -719162; n <= 2932896; n += 97) all.push(n);
  assert.equal(lines.length, all.length);
  const last = 2932896;
  const spelled = (ms) => {
    const [weekday, day, month] = long(ms).split(' ');
    return `${weekday} ${day} ${month} ${iso(ms).slice(0, 4)}`;
  };
  all.forEach((n, i) => {
    const d = n * DAY;
    const t = d + ((Math.abs(n) * 7919) % DAY);
    const want = `${iso(d).slice(0, 10)} ${spelled(d)} ${iso(Math.min(n + 31, last) * DAY).slice(0, 10)} ${iso(t)} true`;
    if (lines[i] !== want) assert.equal(lines[i], want);
  });
  assert.ok(all.length > 140000);
});

/** What is said of a function whose body is this, in a file of rules. */
const said = (body, params = 'd: date, t: time, m: date?, n: int, s: text', gives = 'bool') =>
  blood('one.rules.bs', `fn f(${params}) -> ${gives} = ${body}\n`).replace(/^one\.rules\.bs:1:\d+: /, '');

test('what makes no sense of a day or a time is refused where it is written', () => {
  const span = /^a day or a time is moved by how long, which stands after it: `today\(\) \+ 7d`, `now\(\) - 30m`$/;
  for (const [body, want] of [
    ['d + 1h < d', 'this is date, and what it is set against is time: the day it is on is `date(…)`'],
    ['d - 36h < d', 'this is date, and what it is set against is time: the day it is on is `date(…)`'],
    ['d + 1 < d', span],
    ['d * 2 < d', span],
    ['5 + 7d < 6', span],
    ['7d + d < d', span],
    ['d + d < d', span],
    ['d - d < 5', 'how long it is from one to another is `days(from, to)`'],
    ['t - t < 5', 'how long it is from one to another is `minutes(from, to)`, or `hours` or `seconds`; of two days it is `days(from, to)`'],
    ['minutes(d, t) < 5', '`minutes` goes from one time to another, and this is a day: how many days lie between two is `days(from, to)`'],
    ['m + 7d < d', 'this may be missing, and is date?: say what stands in with `??`'],
    ['m < d', 'this may be missing, and is date?: ask first, `m && m < …`, or say what stands in with `??`'],
    ['t < d', 'this is date, and what it is set against is time: the day it is on is `date(…)`'],
    ['t == d', 'this is date, and what it is set against is time: the day it is on is `date(…)`'],
    ['d == "2026-12-23"', 'this is text, and what it is set against is date: a day that is written out is `date("2026-12-23")`'],
    ['d < 5', 'this is int, and what it is set against is date'],
    ['date("2026-02-29") == d', 'there is no day `2026-02-29`: one is written as 2026-12-23'],
    ['date("0000-01-01") == d', 'there is no day `0000-01-01`: one is written as 2026-12-23'],
    ['date(s) == d', '`date` is the day a time is on, or one that is written out, `date("2026-12-23")`, and this is text'],
    ['date(d) == d', 'this is a day already'],
    ['days(m, d) == 1', 'expected date here, and this is date?: say what stands in with `??`'],
    ['format(d, s) == s', 'how a day is spelled is written out, as in "D MMMM YYYY"'],
    ['format(d, "HH:mm") == s', 'a day has no `HH`: that is a part of a time'],
    [
      'format(t, "dd.MM.yyyy") == s',
      '`dd` is no part of a day or a time: there are YYYY, MMMM, MMM, MM, M, DD, D, dddd, ddd, HH, H, mm, ss',
    ],
    ['format(n, "D") == s', '`format` spells a day or a time, and this is int'],
    ['format(m, "D") == s', '`format` spells a day or a time, and this is date?: say what stands in with `??`'],
    ['now(1) == t', '`now` takes nothing, and this gives 1'],
    [
      'today() > d',
      '`today()` is not asked in here, which is to answer the same for the same: have it passed in, `today: date`, by the route or the flow that uses this',
    ],
    [
      'now() > t',
      '`now()` is not asked in here, which is to answer the same for the same: have it passed in, `now: time`, by the route or the flow that uses this',
    ],
  ])
    if (want instanceof RegExp) assert.match(said(body), want, body);
    else assert.equal(said(body), want, body);
  assert.match(
    blood('two.rules.bs', 'fn now() -> int = 1\n'),
    /pub fn now\(\) -> i64/,
    'a name of its own goes before what every file has',
  );
  assert.match(blood('two.page.bs', 'component A { = today() }\n'), /`today\(\)` is not asked in here/);
  assert.match(
    blood('two.page.bs', 'component A(due: date) { a href="/on/{due}" { "x" } }\n'),
    /said_\.push\(bs\.time\.iso\(due\)\)/,
    'in an address it is spelled for the route that reads it',
  );
  assert.match(
    blood('two.model.bs', 'table A { due: date }\nquery a() -> [B] { from A  let due = "{due}" }\ntype B { due: text }\n'),
    /in a query a date says how it is spelled: `format\(due, "YYYY-MM-DD"\)`/,
  );
  assert.match(blood('two.model.bs', 'table A { due: date = "soon" }\n'), /expected date here, and this is text/);
  for (const [name, ours] of [
    ['day', 'date'],
    ['datetime', 'time'],
    ['timestamp', 'time'],
    ['instant', 'time'],
  ])
    assert.match(blood('two.rules.bs', `type A { at: ${name} }\n`), new RegExp(`there is no type \`${name}\`: it is \`${ours}\` here$`));
});

test('a column, a field and a param may go by the names of what is asked of them', () => {
  assert.match(
    blood(
      'names.rules.bs',
      'type A { day: date  time: time  now: int }\nrules late(day: date, today: date, a: A) -> int { when today > day -> days(day, today)  else -> a.now }\n',
    ),
    /bs\.time\.days\(day, today\)/,
  );
  assert.match(
    blood(
      'names.model.bs',
      'table A { day: date  time: time }\nquery on(which: date) -> [A] { where day == $which && date(time) == day }\n',
    ),
    /pub fn on\(which: bs\.time\.Day\)/,
  );
});

test('a rule is reached as far as is known, and days are not', () => {
  assert.match(
    blood(
      'reach.rules.bs',
      'rules r(due: date, today: date) -> int {\n when today > due -> 1\n when today > due + 7d -> 2\n when today > date("2026-01-01") -> 3\n else -> 0\n}\n',
    ),
    /pub fn r\(/,
  );
  assert.match(
    blood('reach.rules.bs', 'rules r(due: date, today: date) -> int {\n when today > due -> 1\n when today > due -> 2\n else -> 0\n}\n'),
    /^reach\.rules\.bs:3:7: this rule is never reached/,
  );
  assert.match(
    blood(
      'reach.rules.bs',
      'rules r(due: date, today: date) -> int {\n when days(due, today) > 1 -> 1\n when days(due, today) > 5 -> 2\n else -> 0\n}\n',
    ),
    /pub fn r\(/,
  );
});

test('a change that does another asks for what that one asks', () => {
  writeFileSync(
    join(dir, 'made.model.bs'),
    'table Made { code: text = uuid()  due: date = today() + 7d  n: int }\nchange make(n: int) -> int { add Made { n } }\nchange drop_all() { delete Made where n > 0 }\n',
  );
  const text = blood(
    'both.model.bs',
    `import "made.model.bs"
table Both { made: Made }
change twice(n: int) -> int { let made = do make(n)  add Both { made } }
change thrice(n: int) -> bool { do twice(n)  do drop_all() }
change none() -> bool { do drop_all() }
`,
  );
  const needs = (name) => new RegExp(`pub fn ${name}\\(.*?needs \\{ (.*?) \\}`).exec(text)[1];
  assert.equal(needs('twice'), 'sql.Db, std.sys.Clock, std.sys.Random');
  assert.equal(needs('thrice'), 'sql.Db, std.sys.Clock, std.sys.Random');
  assert.equal(needs('none'), 'sql.Db');
});

test('a language of ones own writes them too', () => {
  writeFileSync(
    join(dir, 'term.lang.bs'),
    'language term\nstart top\ntop term = name:name start:expr\n\nwrite term as blood {\n  pub fn $name() -> str { bs.text.said($start) }\n  pub fn ${name}_ends() -> bs.time.Day { $start }\n}\n',
  );
  const made = blood('spring.term.bs', 'term spring date("2026-03-01")\nterm summer date("2026-03-01") + 7d\n');
  assert.match(made, /bs\.text\.said\(bs\.time\.Day \{ n: 20513i64 \}\)/);
  assert.match(made, /bs\.time\.moved\(bs\.time\.Day \{ n: 20513i64 \}, 604800000i64\)/);
  assert.match(blood('spring.term.bs', 'term spring date("2026-02-30")\n'), /there is no day `2026-02-30`/);
});

/** All that a library answers, over one database. What says what day it is now is held to that here, and left out of what is given back. */
async function library(app, port, db) {
  const got = [];
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: db, TZ: 'Asia/Tokyo' } });
  let heard = '';
  server.stderr.on('data', (d) => (heard += d));
  const until = async (what) => {
    for (let i = 0; !(await what()); i += 1) {
      assert.ok(i < 200, heard);
      await new Promise((go) => setTimeout(go, 50));
    }
  };
  const site = `http://127.0.0.1:${port}`;
  const ask = async (method, path, body) => {
    const answer = await fetch(`${site}/api${path}`, {
      method,
      body: body && JSON.stringify(body),
      headers: { accept: 'application/json', 'content-type': 'application/json' },
    });
    const text = await answer.text();
    return [answer.status, text && (/^[[{"\dtfn]/.test(text) ? JSON.parse(text) : text)];
  };
  const keep = async (...args) => {
    const x = await ask(...args);
    got.push([args, x]);
    return x;
  };
  const close = () => new Promise((go) => server.once('exit', go).kill());
  try {
    await until(() => heard.includes('http:'));
    assert.match(heard, /the day after 28 Feb 2026 is 2026-03-01, in 2026/);
    const today = iso(Date.now()).slice(0, 10);
    const later = (n) => iso(Date.parse(today) + n * DAY).slice(0, 10);
    assert.deepEqual(await ask('GET', '/today'), [200, today]);

    // What a row starts from is what the clock says when it is added.
    assert.deepEqual(await ask('POST', '/books', { name: 'Emma' }), [201, 1]);
    const [, first] = await ask('POST', '/loans', { book: 1, who: 'Ada' });
    assert.equal(first.due, later(21));
    assert.equal(first.long, 21);
    assert.equal(first.book.added, today);
    assert.ok(Math.abs(Date.now() - Date.parse(first.out)) < 5000, first.out);
    assert.match(first.out, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.deepEqual(await ask('GET', '/recent'), [200, 1]);

    // A leap day and the ends of months, put away, worked with and read again.
    const [status, bo] = await keep('POST', '/loans/since', { book: 1, who: 'Bo', out: '2024-02-15T23:30:00.250Z', until: '2024-02-29' });
    assert.equal(status, 201);
    assert.deepEqual(
      { out: bo.out, due: bo.due, back: bo.back, warn: bo.warn, until: bo.until, on: bo.on, long: bo.long },
      {
        out: '2024-02-15T23:30:00.250Z',
        due: '2024-02-29',
        back: null,
        warn: '2024-02-26',
        until: '2024-02-17T11:30:00.250Z',
        on: '2024-02-15',
        long: 14,
      },
    );
    // An hour that is said with a zone is the same instant. With none it is UTC.
    assert.equal(
      (await keep('POST', '/loans/since', { book: 1, who: 'Cy', out: '2024-02-16T08:30:00.250+09:00', until: '2024-03-31' }))[1].out,
      '2024-02-15T23:30:00.250Z',
    );
    assert.equal(
      (await keep('POST', '/loans/since', { book: 1, who: 'Di', out: '1969-12-31T23:59', until: '1970-01-01' }))[1].until,
      '1970-01-02T11:59:00.000Z',
    );
    assert.deepEqual(await keep('POST', '/loans/2/renew', { most: '2024-03-06' }), [
      404,
      { errors: { request: ['There is nothing here.'] } },
    ]);
    assert.deepEqual(await keep('POST', '/loans/2/renew', { most: '2024-03-07' }), [204, '']);
    assert.equal((await keep('GET', '/loans/2'))[1].due, '2024-03-07');

    const who = ([, rows]) => rows.map((x) => x.who).join(' ');
    assert.equal(who(await keep('GET', '/late/2024-03-31')), 'Di Bo');
    assert.equal(who(await keep('GET', '/late/2024-04-01')), 'Di Bo Cy');
    assert.equal(who(await ask('GET', '/loans')), 'Ada Bo Cy Di');
    assert.equal(who(await keep('GET', '/loans?on=2024-02-15')), 'Bo Cy');
    assert.equal(who(await keep('GET', '/loans?on=2024-02-16')), '');
    assert.equal(who(await ask('GET', `/loans?since=${encodeURIComponent('2024-02-15T23:30:00.251Z')}`)), 'Ada');
    assert.equal(who(await keep('GET', '/short?most=20')), 'Di');
    assert.equal(who(await ask('GET', '/short?most=21')), 'Di Ada Bo');
    // Whole ones that went by, worked out by either database and here alike.
    const [, gone] = await ask('GET', `/gone?until=${encodeURIComponent('2024-02-16T00:30:00.249Z')}`);
    assert.deepEqual(
      gone.find((x) => x.id === 2),
      { id: 2, h: 0, m: 59, s: 3599, back: -59 },
    );
    assert.deepEqual(await ask('GET', '/last'), [200, (await ask('GET', '/loans'))[1][0].out]);
    assert.deepEqual(
      [await ask('GET', '/due?after=2024-03-01'), (await ask('GET', '/due?after=2999-01-01'))[0]],
      [[200, '2024-03-07'], 404],
    );

    assert.equal((await keep('POST', '/loans/2/back', { at: '2024-03-01T10:00:00Z' }))[1].back, '2024-03-01T10:00:00.000Z');
    assert.equal(who(await keep('GET', '/late/2024-04-01')), 'Di Cy');

    // What cannot be read is said, of a path, a query and a body alike.
    const day = 'a day, as 2026-12-23';
    assert.deepEqual(await keep('GET', '/late/soon'), [400, { errors: { request: [`\`at\` is ${day}`] } }]);
    assert.deepEqual(await keep('GET', '/late/2024-02-30'), [400, { errors: { request: [`\`at\` is ${day}`] } }]);
    assert.deepEqual(await keep('GET', '/loans?on=2023-02-29'), [400, { errors: { request: [`\`on\` is ${day}`] } }]);
    assert.deepEqual(await keep('GET', '/loans?since=2024-01-01'), [
      400,
      { errors: { request: ['`since` is a time, as 2026-12-23T16:48Z'] } },
    ]);
    const [bad, why] = await keep('POST', '/loans', { book: 1, who: 'Ed', until: 20240301 });
    assert.equal(bad, 422);
    assert.deepEqual(why, { errors: { until: ['This is a day, as 2026-12-23.'] } });
    assert.equal((await keep('POST', '/remind', { loan: 1 }))[0], 422);

    // A message has them as they were, to the millisecond.
    const from = Date.now();
    assert.equal((await ask('POST', '/remind', { loan: 2, due: '2024-02-29' }))[0], 202);
    await until(async () => (await ask('GET', '/notes'))[1].length === 1);
    const [note] = (await ask('GET', '/notes'))[1];
    assert.equal(note.due, '2024-02-29');
    assert.ok(Date.parse(note.sent) >= from && note.sent <= note.seen, JSON.stringify(note));
    await until(() => heard.includes(`loan 2 is due on 29 Feb 2024, said at ${note.sent.slice(11, 19)}`));

    // A resource: in a path, after a `?`, in a body and in what is answered; and in a database that is only read.
    assert.equal(who(await keep('GET', '/past/overdue?at=2024-04-01')), 'Di Cy');
    assert.equal(who(await keep('GET', '/past/since?from=2024-02-15T23:30:00.250Z&on=2024-02-15')), 'Bo Cy');
    assert.equal(who(await keep('GET', '/past/before?at=2024-03-31')), 'Bo Di');
    assert.deepEqual(await keep('GET', '/past/first'), [200, '1970-01-01']);
    assert.deepEqual(await keep('POST', '/past/lend', { book: 1, who: 'Fay', at: '2024-12-20T09:00Z' }), [202, '2025-01-03']);
    await until(() => heard.includes('lent until 3 Jan 2025'));
    assert.equal((await keep('GET', '/loans?on=2024-12-20'))[1][0].due, '2025-01-03');

    // A form: what `<input type="date">` sends is a day, and what is wrong is told beside it with what was typed.
    const post = (body) =>
      fetch(`${site}/lend`, { method: 'POST', body: new URLSearchParams(body), headers: { accept: 'text/html' }, redirect: 'manual' });
    const blank = await (await fetch(`${site}/lend`)).text();
    assert.ok(blank.includes(`<input type="date" min="${today}" name="until" value="${later(21)}"/>`), blank);
    const none = await post({ who: 'Gus', until: '', since: '' });
    assert.equal(none.status, 422);
    assert.match(await none.text(), /<p class="error">This is needed\.<\/p>/);
    const odd = await (await post({ who: 'Gus', until: '2026-02-30', since: '' })).text();
    assert.match(odd, /name="until" value="2026-02-30"\/><p class="error">This is a day, as 2026-12-23\.<\/p>/);
    const old = await (await post({ who: 'Gus', until: '2024-01-01', since: '' })).text();
    assert.match(old, new RegExp(`<p class="error">A day after ${Number(today.slice(8))} [A-Z][a-z]+ ${today.slice(0, 4)}\\.</p>`));
    assert.equal((await post({ who: 'Gus', until: later(1), since: '2024-05-31T10:15' })).status, 303);
    const [, [gus]] = await ask('GET', '/loans?on=2024-05-31');
    assert.deepEqual([gus.who, gus.out, gus.due], ['Gus', '2024-05-31T10:15:00.000Z', later(1)]);

    // The page: spelled for a reader where it is drawn, for the browser in an attribute, and by React just as here.
    const page = await (await fetch(site)).text();
    const at = /<time dateTime="([^"]+)">/.exec(page)[1];
    const [, loans] = await ask('GET', '/loans');
    const { Desk, connect } = await import(pathToFileURL(join(app, 'react/desk.js')).href);
    // The rules are Blood, which the browser asks the page's own module for. Here they are said again.
    connect({ call: (_, { a0, a1 }) => (a1 <= a0 || shut(a1) ? 0 : Date.parse(a1) - Date.parse(a0) > 30 * DAY ? 1500 : 'not here') });
    const drawn = renderToStaticMarkup(createElement(Desk, { loans, today, now: at }));
    assert.ok(page.replaceAll('<!-- -->', '').includes(drawn), `${page}\n${drawn}`);
    assert.match(
      page.replaceAll('<!-- -->', ''),
      new RegExp(
        `<li class="late">Cy, since 15 Feb 2024, 23:30, due Sunday 31 March 2024, costs ${shut(iso(Date.now()).slice(0, 10)) ? 0 : 1500}</li>`,
      ),
    );
    assert.match(
      page.replaceAll('<!-- -->', ''),
      /<li class="late">Bo, since 15 Feb 2024, 23:30, due Thursday 7 March 2024, back 1 Mar 2024, 10:00<\/li>/,
    );
    return got;
  } finally {
    await close();
  }
}

test('a library lends by the day, over either database', async (t) => {
  const app = work('library');
  cpSync(join(ROOT, 'test/apps/library'), app, { recursive: true, filter: (f) => !/^(gen|\.blood|app\.db.*)$/.test(basename(f)) });
  const port = 30000 + (process.pid % 10000);
  const file = join(app, 'past.resource.bs');
  writeFileSync(file, readFileSync(file, 'utf8').replace(':8080', `:${port}`));
  const built = bs(app, 'build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.equal(bs(app, 'page', 'desk.page.bs', 'react').status, 0);

  // An app from before there were days: its rows are given what a new one would start from.
  const lite = join(app, 'app.db');
  const before = `CREATE TABLE "book" ("id" INTEGER PRIMARY KEY, "title" TEXT NOT NULL)`;
  let answers;
  await t.test('SQLite', async () => {
    new DatabaseSync(lite).exec(before);
    answers = await library(app, port, lite);
    const kept = new DatabaseSync(lite).prepare('SELECT "out", "due" FROM "loan" WHERE "id" = 2').get();
    // Texts that sort as what they say does.
    assert.deepEqual({ ...kept }, { out: '2024-02-15T23:30:00.250Z', due: '2024-03-07' });
  });
  await t.test('Postgres', { skip: !pg && 'BS_TEST_PG names no server' }, async () => {
    const name = `bs_library_${process.pid}`;
    const sql = (at, q) => {
      const r = spawnSync('psql', [at, '-qAtc', q], { encoding: 'utf8' });
      assert.equal(r.stderr, '');
      return r.stdout.trim();
    };
    sql(pg, `create database ${name}`);
    const url = new URL(pg);
    url.pathname = name;
    sql(url.href, before.replace('INTEGER', 'BIGINT GENERATED BY DEFAULT AS IDENTITY'));
    // Whatever zone the server is in, and whichever way it is asked to spell a time.
    sql(pg, `alter database ${name} set timezone to 'America/St_Johns'`);
    assert.deepEqual(await library(app, port, url.href), answers);
    assert.equal(
      sql(
        url.href,
        `select data_type from information_schema.columns where table_name = 'loan' and column_name in ('due', 'out') order by column_name`,
      ),
      'date\ntimestamp with time zone',
    );
  });
});
