// The flow language: what it refuses, that it reaches a broker, and that an app may have
// flows and routes together. What flows do is in `queues.test.mjs`.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const dir = work('flow');
const put = (name, text) => writeFileSync(join(dir, name), text);
const blood = (name, text) => {
  put(name, text);
  const r = spawnSync(bs, ['blood', name], { cwd: dir, encoding: 'utf8' });
  return r.status === 0 ? r.stdout : r.stderr.split('\n')[0];
};

put(
  'shop.model.bs',
  'table Person { name: text  password: secret }\nquery person(which: int) -> Person? { from Person where id == $which }\n',
);

const CASES = [
  [
    'flow a -> log "x"',
    '1:6: say where `a` starts, `from queue "a" as it: ItsType` or `every 1h`; or what it takes, when it is a step of others: `flow a(id: int) -> …`',
  ],
  [
    'flow a from quue "x" as it: int -> log "x"',
    '1:13: nothing arrives from `quue`; did you mean queue?: it is one of files queue topic kafka sqs',
  ],
  ['flow a from timer 1h as it: int -> log "x"', '1:13: what is done from time to time says how often: `flow a every 1h`'],
  [
    'flow a every mondy at 08:30 -> log "x"',
    '1:14: how often is `1h`, `day`, a day of the week or `month`, as in `every day at 7:00`; did you mean monday?',
  ],
  ['flow a every 1h at 8:30 -> log "x"', '1:20: a time of day goes with whole days: `every day at 7:00`'],
  ['flow a every day at 24:00 -> log "x"', '1:21: a time of day goes from 0:00 to 23:59'],
  ['flow a every "soon" -> log "x"', '1:15: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  ['flow a from queue "x" as it: int every 1h -> log "x"', '1:40: a flow starts from one thing: `from queue`, or `every` so often'],
  [
    'flow a from queue "x" as message: int -> log "x"',
    '1:26: `message` is what is known of the message itself: its `id`, `correlation` and `tries`',
  ],
  ['flow a from queue "x" as it: int retry 0 after 1s -> log "x"', '1:40: how often is a number, from 1'],
  ['flow a every 1h -> to queue "x"', '1:23: say what is sent: `to queue … with …`'],
  ['flow a every 1h -> batch 3 or 1h as all -> log "x"', '1:20: a timer brings nothing to make a batch of'],
  [
    'flow a from queue "x" as it: int -> log "x" -> batch 3 or 1h as all',
    "1:48: `batch` is a flow's first step: the rest is done with all of them",
  ],
  ['flow a from queue "x" as it: int -> to queue "y" with it -> once by it for 1h', '1:61: `once` comes before anything is done'],
  [
    'flow a from queue "x" as it: int -> if it > 0 { once by it for 1h }',
    '1:49: `once` is a step of the flow itself, not of one inside another',
  ],
  [
    'flow a from queue "x" as it: int -> require n = it > 3 -> log "x"',
    '1:49: with a name, `require` asks whether this is there, and a bool always is: `require …` with no name asks whether it holds',
  ],
  ['flow a from queue "x" as it: int -> each n in it { log "x" }', '1:47: `each` goes through a list, and this is int'],
  [
    'flow a from queue "x" as it: int -> to queue "y" with it after "later"',
    '1:65: how long is written with no quotes: 30s, 10m, 1h or 1d',
  ],
  [
    'flow a from queue "x" as it: int -> log "x"\nflow b from queue "x" as it: int -> log "x"',
    '2:1: `a` takes from queue "x" already, and a message goes to one flow: send to a `topic` for each to have it',
  ],
  ['flow a from queue "x" as it: int -> log "x"\nflow a every 1h -> log "x"', '2:6: there is already a flow `a`'],
  [
    'import "shop.model.bs" flow a from queue "x" as it: Person -> log "x"',
    '1:49: a secret does not come from outside, and `Person.password` is one: ask for a text, and keep `hash(…)` of it',
  ],
  [
    'import "shop.model.bs" flow a from queue "x" as id: int -> require who = person(id) -> to topic "y" with who',
    '1:106: `Person.password` is a secret, and would be sent with this: send a type that has the rest',
  ],
];

test('says what is wrong with a flow, where, and the way out', () => {
  for (const [source, want] of CASES) assert.equal(blood('a.flow.bs', source).replace(/^a\.flow\.bs:/, ''), want, source);
});

test('writes to and takes from a broker', () => {
  const flow = blood(
    'same.flow.bs',
    'flow a from kafka "in" as it: int -> require it > 0 -> to sqs "out" with it key="{it}" -> to kafka "out" after 1m\nflow b from sqs "in" as it: int retry 2 after 1m -> to http "https://example.com/{it}" with it\n',
  );
  assert.match(flow, /bs\.kafka\.take\("same\.flow\.a", "in"\)/);
  assert.match(flow, /"out:http" => bs\.http\.send\(message_\)\?/);
});

test('takes how often it runs for one thing, and how soon it tries again for another', () => {
  const said = blood('t.flow.bs', 'flow t every 1h retry 7 after 30s -> log "x"');
  assert.match(said, /bs\.route\.timer\("t\.flow\.t", 3600000, Option<i64>\.None\)/);
  assert.match(said, /"route:t\.flow\.t" => \(7, 30000\)/);
  // What is always there may be given a name too.
  assert.match(blood('t.flow.bs', 'flow t from queue "x" as it: int -> require n = it -> log "{n}"'), /let n = it\n/);
  // A month has no one length.
  assert.match(
    blood('t.flow.bs', 'flow t every month at 6:00 -> log "x"'),
    /bs\.route\.timer\("t\.flow\.t", 0, Option<i64>\.Some\(21600000\)\)/,
  );
});

test('is one app with the routes of a file that imports it, and not the other way about', () => {
  put('later.flow.bs', 'flow sent from topic "sent" as id: int -> log "{id}"\nflow q from queue "q" as id: int -> log "{id}"\n');
  assert.match(
    blood('front.route.bs', 'import "later.flow.bs" post "/a" { to topic "sent" with 1  not_found }'),
    /"route:later\.flow\.sent" => later\.flow\.sent_\(message_\)\?/,
  );
  put('front.route.bs', 'post "/a" { not_found }');
  assert.match(
    blood('back.flow.bs', 'import "front.route.bs" flow b every 1h -> log "x"'),
    /`front\.route\.post_a` takes from `post`, which no flow does: have `front\.route` import this file instead/,
  );
});

test('is an app of its own, with no model and no web', async () => {
  const app = work('flow-app');
  for (const name of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'test/apps/till', name), join(app, name));
  writeFileSync(
    join(app, 'post.flow.bs'),
    `type Letter { to: text  lines: [text] }
flow sort from files "in" as it: Letter
  -> require count(it.lines) > 0
  -> each line in it.lines { to queue "lines" with "{it.to}: {line}" }
  catch why -> to files "odd" with "{header("file") ?? ""}: {why}"

flow again from files "in2" as it: Letter -> log it.to catch -> to files "raw"
flow whatever from files "in3" as it: text -> to files "plain" with it

flow write from queue "lines" as line: text -> to files "out" with line
`,
  );
  writeFileSync(
    join(app, 'main.blood'),
    `namespace till_app
pub fn main() -> u8 {
    provide { std.sys.Host, std.tasks.PoolTasks } {
        try {
            provide { sql.sqlite.Open("post.db", sql.sqlite.OpenOptions {}) } { post.flow.run()? }
            0
        } catch { _ => 1 }
    }
}
`,
  );
  const built = spawnSync(bs, ['build', '--dev', '-o', 'app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.deepEqual(
    readdirSync(join(app, 'gen')).sort(),
    ['bs_data.blood', 'bs_route.blood', 'post.flow.blood'],
    'only what flows stand on',
  );
  mkdirSync(join(app, 'in'));
  writeFileSync(join(app, 'in/.a.json'), JSON.stringify({ to: 'ada', lines: ['one', 'two'] }));
  renameSync(join(app, 'in/.a.json'), join(app, 'in/a.json'));
  const running = spawn(join(app, 'app'), { cwd: app, stdio: 'inherit' });
  try {
    const out = () => (existsSync(join(app, 'out')) ? readdirSync(join(app, 'out')).filter((f) => !f.startsWith('.')) : []);
    for (let i = 0; i < 100 && out().length < 2; i++) await wait(100);
    assert.deepEqual(
      out()
        .map((f) => [f.split('.')[1], readFileSync(join(app, 'out', f), 'utf8')].join(' '))
        .sort(),
      ['txt ada: one', 'txt ada: two'],
      'a text is a file as it is',
    );
    // What is no letter goes where `catch` says, by a flow that says nothing of it and by one that sends it on.
    const odd = () =>
      ['odd', 'raw', 'plain'].flatMap((d) =>
        (existsSync(join(app, d)) ? readdirSync(join(app, d)) : [])
          .filter((f) => !f.startsWith('.'))
          .map((f) => `${d}: ${readFileSync(join(app, d, f), 'utf8')}`),
      );
    for (const at of ['in', 'in2', 'in3']) {
      mkdirSync(join(app, at), { recursive: true });
      writeFileSync(join(app, at, '.b.json'), '{"to":');
      renameSync(join(app, at, '.b.json'), join(app, at, 'b.json'));
    }
    for (let i = 0; i < 100 && odd().length < 3; i++) await wait(100);
    assert.deepEqual(odd(), ['odd: b.json: this is no Letter, at byte 6', 'raw: {"to":', 'plain: {"to":']);
    assert.ok(existsSync(join(app, 'in/.done/a.json')));
  } finally {
    running.kill();
  }
});
