/** `.app.bs`: what is wrong with one is said, and two apps that Rakt serves are asked what Rakt's own are, and used from a window. */
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { ROOT, work } from './fixtures.mjs';

const bs = join(ROOT, '.build/bs');
const run = promisify(execFile);

const TASK = `table Task {
  title: text  done: bool = false  due: date?  state: "new" | "old" = "new"  owner: Person?
  allow public to edit
  COLUMN
}
table Person { name: text }`;
const asked = (text) => {
  const at = work('app');
  writeFileSync(join(at, 'x.app.bs'), text);
  return spawnSync(bs, ['blood', join(at, 'x.app.bs')], { encoding: 'utf8' });
};
const said = (column, top = '') => asked(`app "A"\n${TASK.replace('COLUMN', column)}\nlist tasks of Task\n${top}\n`);

test('what is wrong is said by what to write', () => {
  const wrong = [
    ['x_id: int', '', 'write `x: TheTable`'],
    ['tags: [text]', '', 'what are many are rows of a table of their own'],
    ['late: bool? = true', '', 'what may be missing starts as missing'],
    ['boss: Person set_null', '', '`boss: Person? set_null`, or `cascade`'],
    ['size: int cascade', '', '`cascade` is of a column that points at a row'],
    ['filter open = !dome', '', 'there is no `dome` here; did you mean done?'],
    ['filter open = len(title) > 3', '', 'a condition is asked of the database'],
    ['allow admin to edit', '', 'nobody signs in here: `allow public to edit`'],
    ['allow public to edit if done', '', 'where nobody signs in, all of them may the same with every row'],
    ['allow public to exit', '', 'did you mean edit?'],
    ['action go', '', 'say what `go` does: `action go { done = true }`'],
    ['action go { dome = true }', '', 'Task has no column `dome`; did you mean done?'],
    ['action go { done = 3 }', '', 'expected bool here, and this is int'],
    ['action go from "new" to "odl"', '', 'no column of Task has `"odl"`; did you mean old?'],
    ['action go (n: int) { reply $m }', '', 'there is no `$m` here'],
    ['action go (n: int) { reply n }', '', '`n`'],
    ['action go (n: int) { check m: $n > 0 else "No." }', '', 'did you mean n?'],
    ['action go (n: int) { field n least=1 }', '', 'held to a `min` and a `max`'],
    ['action go { add Person { } }', '', 'say what `name` of the new Person is'],
    ['action go { }  action go { done = true }', '', 'say what `go` does'],
    ['', 'list tasks of Person', 'there is already a list `tasks`'],
    ['', 'list all of Task { show titel }', 'did you mean title?'],
    ['', 'list all of Task { tab open }', '`open` is no filter of Task'],
    ['', 'list all of Task { checklist title }', 'say which column is ticked'],
    ['', 'list all of Task open=window', 'how a row opens is `page`, `drawer`, `modal`'],
    ['', 'page Task { related Person }', 'no column of Person points at a Task'],
    ['', 'seed { add Task { title = 3 } }', 'expected text here, and this is int'],
    ['', 'dashboard d { }', 'a dashboard has something in it'],
    ['', 'dashboard d { metric open = cuont() of Task }', 'did you mean count?'],
    ['', 'dashboard d { metric open = sum() of Task }', '`sum` is of a column'],
    ['', 'dashboard d { metric open = count() of Task over due }', '`over` follows what period one looks at, and none is said'],
    ['', 'dashboard d { period: "last 30 days" = "last 3 days"  metric a = count() of Task }', 'did you mean last 30 days?'],
    ['', 'dashboard d { metric open = count() of Task limit=3 }', 'a `metric` has no `limit`'],
    ['', 'dashboard d { metric open = count() of Task width=haf }', 'did you mean half?'],
    ['', 'dashboard d { metric open = count() of Task to=taks }', 'there is no list and no dashboard `taks`; did you mean tasks?'],
    ['', 'dashboard d { bar_chart a = count() of Task by month(title) }', '`title` is no day and no time'],
    ['', 'dashboard d { bar_chart a = count() of Task by moth(due) }', 'did you mean month?'],
    ['', 'dashboard d { metric a = count() of Task  metric a = count() of Person }', 'there is already a `a` in this dashboard'],
    ['', 'dashboard d { layout "a b"  metric a = count() of Task }', 'has a place for `b`, and no section has that name'],
    ['', 'dashboard d { layout "a"  metric a = count() of Task  metric b = count() of Task }', '`b` has no place in the `layout`'],
    ['', 'dashboard d { list a of tasks tab=open }', 'the list `tasks` has no tab `open`'],
    ['', 'dashboard d { chart a = count() of Task }', 'write `bar_chart months'],
    ['', 'dashboard d { allow public to edit  metric a = count() of Task }', 'a dashboard is looked at'],
    ['', 'dashboard tasks { metric a = count() of Task }', 'there is already a list `tasks`'],
    ['', 'page Task { related Task same ownr }', 'did you mean owner?'],
    ['', 'model X { }', 'write `table Task { title: text }`'],
  ];
  for (const [column, top, why] of wrong) {
    const { status, stderr, stdout } = said(column, top);
    assert.equal(status, 1, `${column}${top} is let through`);
    assert.ok((stderr + stdout).includes(why), `${column}${top}: ${stderr}${stdout}`);
  }
});

test('and what is wrong with a job or a mail', () => {
  const app = `type Role = "admin" | "clock"
app "T" { auth { users Person by email } }
table Person { name: text  email: text  allow admin to edit }
table Team { label: text  allow admin to edit }
table Item {
  name: text  who: Person?  team: Team?  due: date?  done_on: date?
  state: "new" | "open" | "done" = "new"
  allow admin to edit
  allow clock to read
  action finish from "new" | "open" to "done"
  action rename (to: text) { name = $to }
}
list items of Item
`;
  const does = '{ name = "x" }';
  const wrong = [
    [`job a of Item as clock ${does}`, 'say what sets `a` off'],
    [`job a of Item on add ${does}`, 'say as whom `a` is run'],
    [`job a of Item on add as clok ${does}`, 'did you mean clock?'],
    [`job a of Item every dya at 8:00 as clock ${does}`, 'did you mean day?'],
    [`job a of Item every 7m as clock ${does}`, 'so often is what a day or an hour comes out even with'],
    [`job a of Item every day at 25:00 as clock ${does}`, 'from 0:00 to 23:59'],
    [`job a of Item every day at 8 as clock ${does}`, 'a time of day has its minutes'],
    [`job a of Item every hour at 8:00 as clock ${does}`, 'a time of day goes with whole days'],
    [`job a of Item at name as clock ${does}`, 'and `name` is text'],
    [`job a of Item at due - 3 as clock ${does}`, 'how long is a number and its measure'],
    [`job a of Item on added as clock ${does}`, 'did you mean add?'],
    [`job a of Item on change as clock ${does}`, '`on change of name`'],
    [`job a of Item on change of stat as clock ${does}`, 'did you mean state?'],
    [`job a of Item every day at 8:00 after 2h as clock ${does}`, '`after` is from when something was added or changed'],
    ['job a of Item on add as clock', 'say what `a` does'],
    ['job a of Item on add as clock do finsh', 'did you mean finish?'],
    ['job a of Item on add as clock do rename', 'there is nobody to answer'],
    ['job finish of Item on add as clock do finish', '`finish` is an action already'],
    ['job a of Item on add as clock { reply "x" }', 'nobody to `reply` to'],
    ['job a of Item on add as clock { add Team { label = "x" } }', 'say `allow clock to read` in it'],
    [`cron a of Item every day at 8:00 as clock ${does}`, 'write `job close of Deal'],
    ['mail m to due of Item on add "x"', 'it goes to whom a column names'],
    ['mail m to team of Item on add "x"', '`auth { users Team by email }`'],
    ['mail m to who of Item on add "{nam}"', 'did you mean name?'],
    ['mail m to who of Item on add "{len(name)}"', 'works nothing out'],
    ['mail m to who of Item on add "x"\nmail m to who of Item on add "x"', 'there is already a mail `m`'],
    ['notify m to who of Item on add "x"', 'write `mail yours to owner'],
  ];
  for (const [top, why] of wrong) {
    const { status, stderr, stdout } = asked(`${app}${top}\n`);
    assert.equal(status, 1, `${top} is let through`);
    assert.ok((stderr + stdout).includes(why), `${top}: ${stderr}${stdout}`);
  }
  const stamped = asked(app.replace('to "done"\n', 'to "done" { done_on = today() }\n'));
  assert.match(stamped.stderr + stamped.stdout, /`done_on` is written by itself when a Item becomes "done"/);
  assert.equal(asked(app).status, 0);
});

test('and what is wrong with an address of its own', () => {
  const app = (calls, base = '"/api/v1"') => `type Role = "boss" | "guest"
app "T" {}
table Car { name: text  year: int  state: "new" | "sold" = "new"  sum: number?
  allow boss to edit  allow guest to read
  action sell from "new" to "sold"
  action tell (whom: text) { reply "ok" } }
table Photo { car: Car  photo: file  allow boss to edit }
list cars of Car { tabs state }
list photos of Photo
api ${base} ${calls}
`;
  const wrong = [
    ['{ serve cars at "/cars" }', "an app's own addresses begin with their version", '"/cars"'],
    ['{ serve cras at "/cars" }', 'there is no `cras`; did you mean cars?'],
    ['{ get "cars" -> cars }', 'an address goes on from the `api` it stands in'],
    ['{ get "/cars/:id" -> cars }', 'what changes in an address is written `{id}`'],
    ['{ get "/cars" -> crs }', 'there is no list and no table `crs`; did you mean cars?'],
    ['{ get "/cars" -> add Car }', 'a `get` only reads: write `post … -> add Car`'],
    ['{ post "/cars" -> cars }', 'what only reads is a `get`'],
    ['{ post "/cars" -> sell(3) }', 'say what is done: `-> do sell(id)`'],
    ['{ get "/cars" (lik: text?) -> cars }', '`lik` is asked for and nothing is done with it'],
    ['{ get "/cars" (like: int?) -> cars(like) }', '`like` is text, and `like` is int'],
    ['{ get "/cars" -> cars("old") }', '`tab` is "new" | "sold", and this is "old"'],
    ['{ get "/car" -> Car }', '`Car` needs its `id`: write `"/{id: int}"` in the address and `Car(id)`'],
    ['{ get "/{id: int}" -> Car(idd) }', 'there is no `idd` here; did you mean id?'],
    ['{ get "/{id: text}" -> Car(id) }', '`id` is int, and `id` is text'],
    ['{ get "/{id: int}" -> Car(id) show nam }', 'nothing that is told of a Car; did you mean name?'],
    ['{ get "/x" (y: int) -> cars where yeer > $y }', 'there is no `yeer` here; did you mean year?'],
    ['{ get "/x" (a: int?, b: int?) -> cars where year > $a || year < $b }', '`a` and `b` stand apart, with `&&` between them'],
    ['{ delete "/{id: int}" -> delete Car(id) }', 'nobody may delete a Car'],
    ['{ post "/photos" -> add Photo }', 'a new Photo is made by sending its file'],
    ['{ post "/cars" (name: text) -> add Car }', '`Car` needs its `year`: ask for it, `(year: int)`'],
    ['{ get "/a" -> cars  get "/a" -> photos }', 'there is already a get of /api/v1/a'],
    ['allow guest { get "/a" allow boss -> cars }', 'only guest may come in'],
    ['allow gest { get "/a" -> cars }', 'did you mean guest?'],
    ['{ api "/x/{id: int}" { serve cars at "/cars" } }', 'what is served has an address without names in it'],
  ];
  for (const [calls, why, base] of wrong) {
    const { status, stderr, stdout } = asked(app(calls, base));
    assert.equal(status, 1, `${calls} is let through`);
    assert.ok((stderr + stdout).includes(why), `${calls}: ${stderr}${stdout}`);
  }
  const fine = asked(
    app(
      '{ serve cars at "/cars"  get "/cars/{id: int}" -> Car(id) show name  api "/boss" allow boss { patch "/{car: int}" (year: int) -> edit Car(car) } }',
    ),
  );
  assert.equal(fine.status, 0, fine.stderr);
  // What is written by hand stands for what would be served there.
  assert.equal(fine.stdout.split('method: "GET", path: "/api/v1/cars/{id}"').length, 2);
  assert.match(fine.stdout, /path: "\/api\/v1\/cars\/\{id\}\/tell", does: \.Say/);
  assert.match(fine.stdout, /path: "\/api\/v1\/boss\/\{car\}"[^\n]*allow: \["boss"\], renames: \[\("car", "id"\)\]/);
});

test('and what is wrong with a file', () => {
  const app = (car, mark, photo, top = '') => `type Role = "boss" | "guest"
app "T" {}
table Car { name: text  state: "new" | "on sale" = "new"  allow boss to edit
  ${car} }
table Photo { car: Car cascade  photo: file${mark}  note: text?  by: text? = me  allow boss to edit
  ${photo} }
list cars of Car
${top}
`;
  const shown = (x) => `seed { add Car as a { name = "A" }\n add Photo { car = a${x} } }`;
  const wrong = [
    [['', '', 'other: file'], 'a row holds one file, and `photo` is it'],
    [['', ' = "x"', ''], 'a file is sent by somebody'],
    [['', ' max="40 MB"', ''], '25 MB at the most'],
    [['', ' sise=x', ''], 'did you mean size?'],
    [['size: int max=3', '', ''], '`max=` is of a `file`'],
    [['', '', 'action put (photo: file) { note = "x" }'], 'a button asks for none'],
    [['', '', 'action put { photo = "x" }'], 'nothing here writes'],
    [['', '', '', 'job j of Car every day at 8:00 as guest { add Photo { car = it } }'], 'nothing adds one here'],
    [['on: date = me', '', ''], '`me` is text, and `on` is date'],
    [['x: text = file("a.png")', '', ''], 'a column starts from a plain value'],
    [['', '', '', shown('')], 'nothing adds one here'],
    [['', '', '', shown('  photo = "a.png"')], 'one that stands beside the app'],
    [['', '', '', shown('  photo = file("../a.png")')], 'stands beside the app'],
    [['', '', 'filter nice = car.nice'], 'Car has no `nice`; did you mean name?'],
    [['action sell from "new" to "on sale"', '', ''], 'write "on_sale"'],
    [['allow guest to delete', '', ''], 'nobody deletes a Car, as `Photo.car` points at it'],
  ];
  for (const [parts, why] of wrong) {
    const { status, stderr, stdout } = asked(app(...parts));
    assert.equal(status, 1, `${parts} is let through`);
    assert.ok((stderr + stdout).includes(why), `${parts}: ${stderr}${stdout}`);
  }
  assert.equal(asked(app('', ' max="4 MB"', '', shown('  photo = file("a.png")'))).status, 0);
});

test('a filter of a row that is pointed at holds for what points there', () => {
  const app = (test) => `app "T"
table Car { name: text  sold: bool = false  year: int  allow public to edit
  filter old = year < 2000  filter kept = old && !sold }
table Photo { car: Car  title: text  allow public to edit
  filter f = ${test} }
list cars of Car
`;
  const same = [
    ['car.old', '(car_id.year < 2000)'],
    ['car.kept', '((car_id.year < 2000) and car_id.sold = false)'],
    ['!car.kept', 'not ((car_id.year < 2000) and car_id.sold = false)'],
    ['car.old && title == "x"', '(car_id.year < 2000) and title = \\"x\\"'],
  ];
  for (const [written, query] of same) {
    const { stdout, stderr } = asked(app(written));
    assert.ok(stdout.includes(`.{ name: "f", query: "${query}" }`), `${written}: ${stderr}${stdout.match(/name: "f".*/)?.[0]}`);
  }
});

test('a window says what is wrong in the app it asks', () => {
  const at = work('app-asked');
  writeFileSync(join(at, 'x.app.bs'), 'app "T"\ntable Car { name: text  allow public to edit  filter f = nme == "x" }\nlist cars of Car\n');
  writeFileSync(
    join(at, 'y.ui.bs'),
    'source t at "http://127.0.0.1:1" of "x.app.bs" { read cars from list cars }\nload all = cars()\napp "T" { each c in all { text c.name } }\n',
  );
  const { status, stderr, stdout } = spawnSync(bs, ['blood', join(at, 'y.ui.bs')], { encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr + stdout, /x\.app\.bs:2:\d+: there is no `nme` here/);
});

test('a condition is asked in the words Rakt has for it', () => {
  const same = [
    ['done', 'done = true'],
    ['!done', 'done = false'],
    ['due == none', 'due is empty'],
    ['!due', 'due is empty'],
    ['due && !done', 'due is not empty and done = false'],
    ['owner == none || done', 'owner_id is empty or done = true'],
    ['owner != none', 'owner_id is not empty'],
    ['owner.name == "Ana"', 'owner_id.name = \\"Ana\\"'],
    ['due < today() - 7d', 'due < today - 7 days'],
    ['due >= today() && due < today() + 1d', 'due >= today and due < today + 1 day'],
    ['(done || due == today()) && state != "old"', '(done = true or due = today) and state != \\"old\\"'],
    ['!(done && state == "old")', 'not (done = true and state = \\"old\\")'],
    ['contains(title, "a\\"b")', 'title contains \\"a\\\\\\"b\\"'],
    ['state in ["new", "old"]', 'state in (\\"new\\", \\"old\\")'],
    ['today() > due', 'due < today'],
  ];
  for (const [written, query] of same) {
    const { stdout, stderr } = said(`filter f = ${written}`);
    assert.ok(stdout.includes(`.{ name: "f", query: "${query}" }`), `${written}: ${stderr}${stdout.match(/name: "f".*/)?.[0]}`);
  }
  // What is worked out of a row is a value and not a condition.
  assert.match(said('let late = due < today() && !done').stdout, /query: "due < today and not done"/);
});

const { RAKT: rakt, RAKT_CLIENT: client } = process.env;
const routed = rakt && existsSync(join(rakt, 'rakt/own_routes.blood'));
const missing = !rakt ? 'RAKT names no checkout of Rakt' : !client && 'RAKT_CLIENT names no folder of its screens';
test('who may make an account, and what is brought in for nothing', () => {
  const app = (looks, top = '') =>
    `type Role = "member" | "clock"\napp "A" { ${looks} }\ntable Item { name: text  done: bool = false\n allow member || clock to edit }\nlist items of Item\n${top}\n`;
  const job = 'job close of Item every day at 8:00 as clock { done = true }';
  const fine = asked(app('auth { sign_up as member  two_factor }', job));
  assert.equal(fine.status, 0, fine.stderr);
  assert.match(fine.stdout, /auth: \.\{ sign_up: "member", two_factor: true, roles: \[/);
  const wrong = [
    [app('auth { sign_up as admin }'), 'anybody may sign up, and would be an admin'],
    [app('auth { sign_up as membre }'), 'there is no role `membre`; did you mean member?'],
    [app('auth { sign_up as clock }', job), 'jobs are run as `clock`'],
    ['app "A" { auth { two_factor } }\ntable Item { name: text  allow public to edit }\nlist items of Item\n', 'nobody signs in here'],
    [app('mfa'), 'write `auth { two_factor }` in the `app`'],
    [app('sign_up as member'), 'how people sign in stands in the `app`: `auth {'],
  ];
  for (const [text, says] of wrong) {
    const { status, stderr } = asked(text);
    assert.equal(status, 1, text);
    assert.ok(stderr.includes(says), `${text}\n${stderr}`);
  }
  const at = work('app-brings');
  writeFileSync(join(at, 'x.route.bs'), 'api "/v1" {\n  get "/ping" public { reply "pong" }\n}\n');
  writeFileSync(join(at, 'x.rules.bs'), 'fn twice(n: int) -> int = n * 2\n');
  const plain = 'app "A"\ntable Item { n: int  allow public to edit  action grow { n = twice(n) } }\nlist items of Item\n';
  writeFileSync(join(at, 'x.app.bs'), `import "x.rules.bs"\n${plain}`);
  assert.equal(spawnSync(bs, ['blood', join(at, 'x.app.bs')]).status, 0);
  writeFileSync(join(at, 'x.app.bs'), `import "x.rules.bs"\nimport "x.route.bs"\n${plain}`);
  const { stderr } = spawnSync(bs, ['blood', join(at, 'x.app.bs')], { encoding: 'utf8' });
  assert.match(stderr, /x\.app\.bs:2:9: nothing here uses what `x\.route\.bs` has/);
});

let tries = 1000;
const port = () =>
  new Promise((done) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
/** One with roles, by `app.mjs`, which gives each of them an account. */
const PASSWORD = 'only-for-this-run';
/** One where people sign in, as `--serve` has it, once the last of its accounts is made. */
const attended = async (name, last, env = {}, at = `examples/${name}`) => {
  const no = await port();
  const child = spawn('node', ['app.mjs', join(at, `${name}.app.bs`), '--serve', '--port', `${no}`], {
    cwd: ROOT,
    env: { ...process.env, APP_PASSWORD: PASSWORD, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let told = '';
  await new Promise((done, fail) => {
    child.stdout.on('data', (x) => {
      told += x;
      if (told.includes(`sign in as ${last}@example.com`)) done();
    });
    child.stderr.on('data', (x) => (told += x));
    child.on('close', () => fail(new Error(told)));
  });
  return { url: `http://127.0.0.1:${no}`, told: () => told, stop: () => child.kill() };
};
const serve = async (name) => {
  const at = mkdtempSync(join(tmpdir(), `bs-${name}-`));
  const db = join(at, `${name}.db`);
  const made = join(ROOT, 'dist/app', name);
  await run(made, ['init', db, '--examples']);
  const no = await port();
  const child = spawn(made, ['serve', db, '--writable', '--client', client, '--port', `${no}`], { stdio: 'ignore' });
  const url = `http://127.0.0.1:${no}`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).catch(() => null)) break;
    await new Promise((done) => setTimeout(done, 50));
  }
  const post = async (path, body) => {
    const r = await fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: r.status, ...(await r.json()) };
  };
  return {
    url,
    post,
    stop: () => child.kill(),
    rows: async (q) => (await post('/api/run', { app: name, q, limit: 50, offset: 0 })).rows,
  };
};

describe('served by Rakt', { skip: missing, concurrency: false }, () => {
  const up = {};
  const made = {};
  let openDeals;
  before(async () => {
    // One after another: they are made in one place, which has Rakt compiled once.
    for (const name of ['tick', 'repairs']) {
      await run('node', ['app.mjs', `examples/${name}/${name}.app.bs`], {
        cwd: ROOT,
      });
      up[name] = await serve(name);
    }
    // Deals as Rakt's contract asks for it, where nobody signs in, and then as it is.
    const open = join(work('deals'), 'deals.app.bs');
    const text = readFileSync(join(ROOT, 'examples/deals/deals.app.bs'), 'utf8');
    writeFileSync(
      open,
      text
        .replace(/^type Role.*\n/m, '')
        .replace(/^ {2}allow seller.*\n/gm, '')
        .replace(/^ {2}allow manager.*$/gm, '  allow public to edit, delete'),
    );
    await run('node', ['app.mjs', open], { cwd: ROOT });
    openDeals = join(mkdtempSync(join(tmpdir(), 'bs-deals-')), 'deals');
    cpSync(join(ROOT, 'dist/app/deals'), openDeals);
    up.deals = await attended('deals', 'seller');
    // What the rest needs is made while those are asked, still one after another.
    let last = Promise.resolve();
    const then = (does) => (last = last.then(does));
    const make = (file) => then(() => run('node', ['app.mjs', `${file}.app.bs`], { cwd: ROOT }));
    made.newsroom = then(() => run('node', ['app.mjs', 'test/apps/newsroom/newsroom.app.bs', '--check'], { cwd: ROOT }));
    if (routed) made.bloodbank = then(() => run('node', ['app.mjs', 'examples/bloodbank/bloodbank.app.bs', '--check'], { cwd: ROOT }));
    made.mailing = make('test/apps/mailing/mailing');
    made.clinic = make('test/apps/clinic/clinic');
    made.helpdesk = then(async () => {
      up.helpdesk = await attended('helpdesk', 'clock', { NODE_ENV: 'test', MISTRI_AS_OF: '2026-12-28T10:00' });
    });
    made.depot = make('test/apps/depot/depot');
    made.carlot = then(async () => {
      if (routed) return void (up.carlot = await attended('carlot', 'buyer'));
      // The rest of it, for a Rakt without addresses of an app's own.
      const at = join(work('carlot'), 'carlot');
      cpSync(join(ROOT, 'examples/carlot'), at, { recursive: true });
      const file = join(at, 'carlot.app.bs');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/^api "[^]*?^}\n/m, ''));
      up.carlot = await attended('carlot', 'buyer', {}, at);
    });
    // Jot as each of the two contracts has it: with a second factor, and where people sign up.
    const jot = readFileSync(join(ROOT, 'test/apps/jot/jot.app.bs'), 'utf8');
    for (const [name, without] of [
      ['guarded', '    sign_up as writer\n'],
      ['welcome', '    two_factor\n'],
    ])
      made[name] = then(async () => {
        assert.ok(jot.includes(without));
        const file = join(work('jot'), 'jot.app.bs');
        writeFileSync(file, jot.replace(without, ''));
        await run('node', ['app.mjs', file], { cwd: ROOT });
        const kept = join(mkdtempSync(join(tmpdir(), `bs-${name}-`)), 'jot');
        cpSync(join(ROOT, 'dist/app/jot'), kept);
        return kept;
      });
    // Whoever waits for one is told why there is none.
    for (const x of Object.values(made)) x.catch(() => {});
  });
  after(() => Object.values(up).forEach((x) => x.stop()));

  test('one with roles, a board and rows that go with others is one Rakt finds nothing wrong with', async () => {
    await made.newsroom;
    // The one on the front of the site, which has addresses of its own.
    await made.bloodbank;
  });

  test("Tick answers all that Rakt's own does", async () => {
    const { stdout } = await run('node', [join(rakt, 'contract/contract.mjs'), 'check', join(ROOT, 'dist/app/tick'), client]);
    const [, held, of] = stdout.match(/writable: (\d+) of (\d+) answers hold; the rows left agree/);
    assert.equal(held, of);
    assert.doesNotMatch(stdout, /DIFFERS/);
  });

  test("Deals answers all that Rakt's own does, and only spells some of its conditions in full", async () => {
    const { stdout } = await run('node', [join(rakt, 'contract/contract.mjs'), 'check', openDeals, client, 'deals']).catch((e) => e);
    const [, held, of] = stdout.match(/writable: (\d+) of (\d+) answers hold; the rows left agree/);
    assert.ok(of - held <= 2 && of > 200, `${held} of ${of}`);
    // What the app is made of holds the conditions as they were written, `stage = won` or `stage = "won"`. All that is asked of it holds.
    for (const [, path] of stdout.matchAll(/DIFFERS (\S+)/g)) assert.match(path, /^\/api\/(schema|app)\?/);
  });

  test("Repairs does what Rakt's own does, and only spells a day as BloodScript does", async () => {
    const { stdout } = await run('node', [join(rakt, 'contract/commands.mjs'), 'check', join(ROOT, 'dist/app/repairs')]).catch((e) => e);
    const all = stdout.split('\n');
    const plain = (x) => x.replace(/^ +\w+ +/, '').replace(/\b2 Jan 2030\b/g, '2030-01-02');
    let seen = 0;
    all.forEach((line, i) => {
      if (!line.startsWith('DIFFERS')) return;
      seen++;
      assert.equal(plain(all[i + 2]), plain(all[i + 1]));
    });
    assert.ok(seen < 8 && /\d+ of \d+ answers hold/.test(stdout), stdout.slice(0, 2000));
  });

  test('an action is one transaction, and is refused by its own words', async () => {
    const { post, rows } = up.repairs;
    const id = { id: 1 };
    const now = async () =>
      (
        await post('/api/commands/prepare?app=repairs', {
          command: 'schedule',
          commandVersion: 1,
          key: id,
        })
      ).expectedVersion;
    const book = async (input) =>
      post('/api/commands/execute?app=repairs', {
        command: 'schedule',
        commandVersion: 1,
        key: id,
        expectedVersion: await now(),
        idempotencyKey: `the-test-of-it-${++tries}`,
        input,
      });
    const late = await book({ technician: 1, visit_on: '2020-01-01' });
    assert.match(JSON.stringify(late), /A visit is booked for today or a day still to come\..*visit_on/);
    assert.match(JSON.stringify(await book({ technician: 99, visit_on: '2100-01-02' })), /Choose a technician from the list/);
    assert.deepEqual(await rows('note show body'), []);
    assert.equal((await book({ technician: 1, visit_on: '2100-01-02' })).result.message, 'Booked Priya for 2 Jan 2100.');
    assert.deepEqual(await rows('note show body'), [{ body: 'Priya will come on 2 Jan 2100.' }]);
    assert.deepEqual(await rows('repair id = 1 show status, technician_id.name'), [{ status: 'scheduled', 'technician_id.name': 'Priya' }]);
  });

  const raktui = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
    (x) => x && existsSync(join(x, 'raktui/package.blood')),
  );
  // Both wait more than they work.
  describe('and side by side', { concurrency: true }, () => {
    describe('and by itself', { concurrency: true }, () => {
      test("the Clinic's jobs leave behind what those of Rakt's own do", async () => {
        await made.clinic;
        const { stdout } = await run('node', [join(rakt, 'contract/jobs.mjs'), 'check', join(ROOT, 'dist/app/clinic')]);
        assert.match(stdout, /5 of 5 days end as mistri's do/);
      });

      // Its last part, `burst`, says how quick a list is while a thousand changes are mailed, which says nothing beside other suites.
      for (const part of ['who', 'words', 'fails', 'killed', 'told', 'sealed'])
        test(`the Errands' mail does what that of Rakt's own does: ${part}`, async () => {
          await made.mailing;
          const { stdout } = await run('node', [join(rakt, 'contract/mail.mjs'), join(ROOT, 'dist/app/mailing'), client, '--part', part]);
          assert.match(stdout, /All \d+ hold/);
        });

      test('the Helpdesk says whose a ticket is, reminds of a late one once a day, and closes what was solved a week ago', async () => {
        await made.helpdesk;
        const { url, told, stop } = up.helpdesk;
        const [, db] = told().match(/its mail is kept and not sent: \S+ mail list (\S+)/);
        const at = async (time, ...words) => {
          const env = { ...process.env, NODE_ENV: 'test', MISTRI_AS_OF: time };
          const { stdout, stderr } = await run(join(ROOT, 'dist/app/helpdesk'), words, { env });
          return stdout + stderr;
        };
        const post = (path, body, cookie = '') =>
          fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
        const entered = await post('/api/auth/sign-in/email', { email: 'lead@example.com', password: PASSWORD });
        const cookie = entered.headers.getSetCookie()[0].split(';')[0];
        const set = async (id, values) =>
          (await post('/api/update', { app: 'helpdesk', table: 'ticket', key: { id }, values }, cookie)).json();
        assert.match(
          await at('2026-12-28T10:00', 'jobs', 'list', db),
          /nudge on a ticket, Monday to Friday at 08:00[^]*7 days after its solved_on[^]*4 hours after one is added/,
        );
        const sent = async (name) =>
          (await at('2026-12-29T09:00', 'mail', 'list', db)).match(new RegExp(`^\\d+ +${name} \\d+, to 2`, 'gm'))?.length ?? 0;
        assert.equal((await set(2, { agent_id: 2 })).affected, 1);
        assert.equal(await sent('yours'), 1);
        const nudge = (time) => at(time, 'jobs', 'run', db, 'nudge');
        await nudge('2026-12-28T10:01');
        assert.equal(await sent('overdue'), 1);
        // It is a change that is written of, and the same day again is none.
        await nudge('2026-12-28T10:30');
        assert.equal(await sent('overdue'), 1);
        await nudge('2026-12-29T08:01');
        assert.equal(await sent('overdue'), 2);
        assert.equal((await set(1, { state: 'solved' })).applied.solved_on, '2026-12-28');
        stop();
        const close = (time) => at(time, 'jobs', 'run', db, 'close_solved');
        assert.match(await close('2027-01-03T09:00'), /0 runs done/);
        assert.match(await close('2027-01-04T09:00'), /1 run done/);
      });
    });

    test("the Depot's files are sent, kept, seen and changed as those of Rakt's own are", async () => {
      await made.depot;
      const { stdout } = await run('node', [join(rakt, 'contract/file.mjs'), 'check', join(ROOT, 'dist/app/depot'), 'depot'], {
        maxBuffer: 1 << 26,
      });
      assert.match(stdout, /284 of 284 answers hold/);
    });

    test("Jot's second factors are asked for and kept as Rakt's own are", async () => {
      const { stdout } = await run('node', [join(rakt, 'contract/factor.mjs'), 'check', await made.guarded, client]);
      assert.match(stdout, /All 320 hold/);
    });

    describe('people sign up in Jot as they do in that of Rakt', { concurrency: true }, () => {
      for (const [parts, holds] of [
        ['contract,telling,held_up', 82],
        ['links,limits', 76],
        ['at_once,without', 62],
      ])
        test(parts, async () => {
          const { stdout } = await run('node', [join(rakt, 'contract/newcomer.mjs'), 'check', await made.welcome, client, '--part', parts]);
          assert.match(stdout, new RegExp(`All ${holds} hold`));
        });
    });

    test('a photo is seen by whom its car is, and sent by whom the car is of', async () => {
      await made.carlot;
      const { url } = up.carlot;
      const come = async (who) => {
        const r = await fetch(`${url}/api/auth/sign-in/email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: `${who}@example.com`, password: PASSWORD }),
        });
        const headers = { 'content-type': 'application/json', cookie: r.headers.getSetCookie()[0].split(';')[0] };
        return {
          see: (id) =>
            fetch(`${url}/api/file?app=car-lot&table=photo&key=${encodeURIComponent(`{"id":${id}}`)}&inline=1&w=960`, { headers }),
          send: (car, file) =>
            fetch(`${url}/api/file/upload`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ app: 'car-lot', table: 'photo', values: {}, file, parent: { table: 'car', key: { id: car } } }),
            }),
        };
      };
      const [seller, buyer] = [await come('seller'), await come('buyer')];
      const mini = readFileSync(join(ROOT, 'examples/carlot/photos/mini.webp'));
      const seen = await buyer.see(1);
      assert.equal(seen.headers.get('content-type'), 'image/webp');
      assert.deepEqual(Buffer.from(await seen.arrayBuffer()), mini);
      // The Ranger is a draft, which only its seller sees.
      assert.deepEqual([(await buyer.see(4)).status, (await seller.see(4)).status], [404, 200]);
      const photo = { name: 'side.webp', type: 'image/webp', data: mini.toString('base64') };
      assert.equal((await buyer.send(1, photo)).status, 403);
      const { applied } = await (await seller.send(1, photo)).json();
      assert.deepEqual([applied.photo_name, applied.sent_by], ['side.webp', 'seller@example.com']);
      const large = { ...photo, data: Buffer.alloc(4 * 1024 * 1024 + 1, 1).toString('base64') };
      assert.notEqual((await seller.send(1, large)).status, 200);
    });

    test(
      'another program has of the cars what its role may, and no more',
      { skip: !routed && 'this Rakt lets no app have addresses of its own' },
      async () => {
        await made.carlot;
        const { url } = up.carlot;
        const come = async (who) => {
          const r = await fetch(`${url}/api/auth/sign-in/email`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: `${who}@example.com`, password: PASSWORD }),
          });
          return r.headers.getSetCookie()[0].split(';')[0];
        };
        const ask = async (cookie, method, path, body, more = {}) => {
          const r = await fetch(`${url}/api/v1${path}`, {
            method,
            headers: { cookie, ...(body && { 'content-type': 'application/json' }), ...more },
            body: body && JSON.stringify(body),
          });
          const text = await r.text();
          return { status: r.status, all: r.headers.get('x-total-count'), allow: r.headers.get('allow'), said: text && JSON.parse(text) };
        };
        const [seller, buyer, manager] = [await come('seller'), await come('buyer'), await come('manager')];
        const status = async (...x) => (await ask(...x)).status;

        assert.deepEqual(
          [await status('', 'GET', '/cars'), await status('', 'GET', '/me'), await status('', 'GET', '/search')],
          [401, 401, 401],
        );
        assert.deepEqual((await ask(seller, 'GET', '/me')).said, { name: 'Seller', roles: ['seller'] });
        // As a program sends it that has no cookies.
        const token = seller.slice(seller.indexOf('=') + 1);
        assert.equal((await ask('', 'GET', '/me', undefined, { authorization: `Bearer ${token}` })).said.name, 'Seller');
        assert.equal(await status(seller, 'GET', '/me', undefined, { origin: 'https://elsewhere.example' }), 403);

        const two = await ask(seller, 'GET', '/cars?limit=2');
        assert.deepEqual([two.status, two.said.length, two.all], [200, 2, '4']);
        assert.deepEqual(
          (await ask(seller, 'GET', '/cars?tab=for_sale&like=mini')).said.map((x) => x.name),
          ['Mini Cooper'],
        );
        assert.deepEqual((await ask(seller, 'GET', '/cars?tab=sale&limit=x')).said, {
          errors: { tab: ['This is one of for_sale.'] },
        });
        // The Ranger is a draft, and who sells a car is hidden from buyers.
        assert.deepEqual([await status(buyer, 'GET', '/cars/4'), await status(seller, 'GET', '/cars/4')], [404, 200]);
        assert.deepEqual(
          [(await ask(buyer, 'GET', '/cars')).said.length, (await ask(buyer, 'GET', '/cars/1')).said.seller],
          [3, undefined],
        );

        const kia = { name: 'Kia "Rio" <<id>>', year: 2020, price: 9100 };
        assert.equal(await status(buyer, 'POST', '/cars', kia), 403);
        assert.deepEqual((await ask(seller, 'POST', '/cars', { name: 'Kia', year: 'x', colour: 1 })).said, {
          errors: { year: ['This is a whole number.'], price: ['This is needed.'], colour: ['This is not asked for here.'] },
        });
        const { status: made201, said: car } = await ask(seller, 'POST', '/cars', kia);
        assert.deepEqual([made201, car.name, car.state, car.seller], [201, kia.name, 'draft', 'seller@example.com']);
        assert.equal((await ask(seller, 'PATCH', `/cars/${car.id}`, { price: 9000 })).said.price, 9000);
        assert.equal((await ask(seller, 'POST', `/cars/${car.id}/offer`)).said.state, 'offered');
        assert.equal((await ask(seller, 'POST', `/cars/${car.id}/sell`)).said.state, 'sold');
        assert.ok((await status(buyer, 'PATCH', '/cars/1', { price: 1 })) >= 403);
        assert.equal(await status(seller, 'PATCH', '/cars/999', { price: 1 }), 403);
        assert.deepEqual([(await ask(seller, 'DELETE', '/cars/1')).allow, await status(seller, 'GET', '/none')], ['GET, PATCH', 404]);

        // The seller of the test before may have sent in another by now.
        const photos = (await ask(buyer, 'GET', '/cars/1/photos')).said;
        assert.ok(photos.some((x) => x.caption === 'From the front'));
        for (const x of photos) assert.deepEqual(Object.keys(x), ['photo', 'caption']);
        const names = async (query) => (await ask(buyer, 'GET', `/search${query}`)).said.map((x) => x.name);
        assert.deepEqual(await names('?max=32000&since=2022'), ['BMW 3 Series']);
        assert.deepEqual(await names('?max=32000'), ['BMW 3 Series', 'Mini Cooper']);
        assert.equal((await names('')).length, 3);
        assert.equal(await status(manager, 'GET', '/search'), 403);
      },
    );

    describe('and drawn by RaktUI', { skip: !raktui && 'RAKTUI names no checkout of RaktUI', concurrency: true }, () => {
      const window = async (name) => {
        const at = join(work('app-ui'), name);
        cpSync(join(ROOT, 'examples', name), at, { recursive: true });
        const file = join(at, `${name}.ui.bs`);
        writeFileSync(file, readFileSync(file, 'utf8').replace(/http:\/\/127\.0\.0\.1:\d+/, up[name].url));
        const { stdout } = await run('node', ['ui.mjs', file], {
          cwd: ROOT,
          env: { ...process.env, RAKTUI: raktui },
        });
        const made = join(stdout.trim().split('\n').at(-1), name);
        return async (does) => (await run(made, ['--assets', join(raktui, 'assets'), '--say', '--do', `wait 400,${does},wait 900`])).stdout;
      };

      test('Tick: a task is added, done, found again and thrown out', async () => {
        const use = await window('tick');
        assert.match(await use('wait 1'), /text 2 late[^]*text Plan the week\ntext 7 Sep/);
        assert.match(await use('press New task,type Buy milk,key enter'), /text Buy milk/);
        assert.deepEqual(await up.tick.rows('task name = "Buy milk" show completed, due_on'), [{ completed: 0, due_on: null }]);
        assert.doesNotMatch(await use('press Done #2'), /button Delete Buy milk/);
        assert.match(await use('press Done'), /text Buy milk\nbutton Reopen/);
        await use('press Done,wait 500,press Delete Buy milk');
        assert.deepEqual(await up.tick.rows('task name = "Buy milk" show id'), []);
      });

      test('Deals: one signs in, sees the figures, and may do what their role may', async () => {
        const use = await window('deals');
        const enter = (who, word) => `press Email,type ${who}@example.com,press Password,type ${word},key enter,wait 1200`;
        const wrong = await use(enter('seller', 'not-the-word'));
        assert.match(wrong, /Invalid email or password/);
        assert.doesNotMatch(wrong, /Pipeline/);
        const seen = await use(enter('seller', PASSWORD));
        assert.match(seen, /text Open\ntext £7300/);
        assert.match(seen, /text Harbour Roastery\ntext £6100/);
        assert.match(seen, /text Ana Reyes\ntext Harbour Coffee/);
        assert.match(await use(`${enter('seller', PASSWORD)},press The year`), /Begun: Deals 6\. With a contact: Deals 4\. Won: Deals 4/);
        const leave = 'press Deals #2,wait 600,press Delete,wait 300,press Delete it';
        const refused = await use(`${enter('seller', PASSWORD)},${leave}`);
        assert.match(refused, /Access to this resource is denied/);
        assert.doesNotMatch(refused, /Deleted/);
        assert.match(await use(`${enter('manager', PASSWORD)},${leave}`), /Deleted/);
        const gone = await use(`${enter('manager', PASSWORD)},press Sign out`);
        assert.ok(gone.includes('Password') && !gone.includes('Pipeline'), gone);
      });

      test('the car lot: each sees the photos that are theirs to see', async () => {
        await made.carlot;
        const use = await window('carlot');
        const as = (who) => use(`press Email,type ${who}@example.com,press Password,type ${PASSWORD},key enter,wait 2500`);
        // A picture has a name once it is there; what stands in for it has none.
        const [seller, buyer] = [await as('seller'), await as('buyer')];
        assert.match(seller, /group Ford Ranger[^]*group Mini Cooper/);
        assert.match(buyer, /group Mini Cooper/);
        assert.doesNotMatch(buyer, /Ford Ranger/);

        // Somebody new, from the window to their mail and back, who then has a code asked of them.
        const enter = `press Email,type nia@example.com,press Password,type ${PASSWORD}`;
        const asks = await use(`press Create an account,wait 200,press Name,type Nia,${enter},press Create it,wait 1500`);
        assert.match(asks, /We have written to nia@example\.com/);
        assert.match(await use(`${enter},press Sign in,wait 1000`), /Invalid email or password/);
        let token;
        for (let i = 0; i < 100 && !token; i++) {
          token = /mail to nia@example\.com:[^]*?new-account#(\S+)/.exec(up.carlot.told())?.[1];
          if (!token) await new Promise((ok) => setTimeout(ok, 100));
        }
        const { browser } = await import(join(rakt, 'contract/people.mjs'));
        const { totp } = await import(join(rakt, 'contract/totp.mjs'));
        const nia = browser(up.carlot.url);
        const inside = await nia.ask('/api/auth/sign-up/confirm', { token, password: PASSWORD });
        assert.equal(inside.body.user.role, 'buyer');
        assert.match(await use(`${enter},press Sign in,wait 2500`), /group Mini Cooper/);
        const on = await nia.ask('/api/auth/two-factor/enable', { password: PASSWORD });
        const secret = /secret=([A-Z2-7]+)/.exec(on.body.totpURI)[1];
        assert.equal((await nia.ask('/api/auth/two-factor/verify-totp', { code: totp(secret) })).status, 200);
        const code = (x) => use(`${enter},press Sign in,wait 1000,press Code,type ${x},press Go on,wait 2500`);
        const no = await code('not-a-code');
        assert.match(no, /Invalid backup code/);
        assert.doesNotMatch(no, /Mini Cooper/);
        assert.match(await code(on.body.backupCodes[0]), /group Mini Cooper/);
        assert.match(await code(on.body.backupCodes[0]), /Invalid backup code/);
      });

      test('Repairs: one is found, finished, and what Rakt refuses is said', async () => {
        const use = await window('repairs');
        const found = await use('press Look for one,type boil');
        assert.ok(found.includes('Boiler has no pressure') && !found.includes('Smoke alarm'), found);
        const finish = 'press Boiler has no pressure,wait 400,press What was done,type Bled it';
        assert.match(await use(`${finish},wait 200,press Finish`), /Fixed\./);
        assert.deepEqual(await up.repairs.rows('note body contains "Bled" show body, repair_id'), [
          { body: 'Bled it (30 min)', repair_id: 2 },
        ]);
        assert.match(await use('press What was said'), /text Boiler has no pressure[^]*text Bled it \(30 min\)/);
      });
    });
  });
});
