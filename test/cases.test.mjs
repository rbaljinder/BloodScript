// `when`, `apply` and `also`, which are the same in every language: run in a function, a query of the database, a change, a page
// and a flow, and what each says when it is written wrong.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const at = (dir) => ({
  put: (name, text) => writeFileSync(join(dir, name), text),
  run: (...args) => spawnSync(bs, args, { cwd: dir, encoding: 'utf8' }),
});

const MODEL = `type State = "new" | "paid" | "sent"
table Job { state: State = "new"  note: text?  tries: int = 0  owner: text }
type Told { id: int  says: text  size: text  own: text }
query job(id: int) -> Job? { from Job  where id == $id }
query told() -> [Told] {
  from Job
  let says = when state { "new" -> "Just in"  "paid" -> "Paid"  "sent" -> "On its way" }
  let size = when tries {
    < 1 -> "none"
    1..3 -> "few"
    else -> "many"
  }
  let own = when note { none -> "-"  "x", "y" -> "short"  else -> upper(note) }
}
query of(who: text?) -> [Job] { from Job  where when $who { none -> state == "new"  else -> owner == $who } }
change add_job(note: text?, tries: int, owner: text) -> int { add Job { note  tries  owner } }
change step(id: int, state: State) {
  when state {
    "new" -> update Job { state = "paid" } where id == $id
    "paid" -> {
      update Job { state = "sent" } where id == $id
      update Job { tries = tries + 1 } where id == $id
    }
    "sent" -> delete Job where id == $id
  }
}
`;
const SAID = `import "jobs.model.bs"
type Line { state: State  owner: text  note: text?  kept: bool }
fn size(n: int) -> text = when n {
  < 0 -> "less"
  -1 -> "never"
  0 -> "none"
  1..=9 -> "a digit"
  >= 100 -> "many"
  else -> "some, {when n { 42 -> "of luck"  else -> "or so" }}"
}
fn who(name: text?, on: bool) -> text = when name { none -> "nobody"  else -> "{upper(name)} {when on { true -> "in"  false -> "out" }}" }
fn most(a: int, b: int) -> text = when { a > b -> "first"  a == b -> "both"  else -> "second" }
fn again(it: Job) -> Job = it.apply { tries = it.tries + 1  note = "again" }
fn line(it: Job) -> Line = Line { ...it  kept = true  owner = upper(it.owner) }
`;
const PAGE = `import "jobs.model.bs"
component Row(it: Job) {
  li class=(when it.state { "new" -> "a"  else -> "b" }) {
    when it.state {
      "new" -> "Just in"
      "paid", "sent" -> { b { "Done" }  i { "!" } }
    }
    when it.note { none -> i { "no note" }  else -> p { "{upper(it.note)}" } }
    when { it.tries > 3 -> b { "many" }  it.tries > 1 -> b { "some" } }
  }
}
`;
const FLOW = `import "jobs.model.bs"
flow next from queue "next" as it: Job
  -> when it.state { "new" -> do step(it.id, "new") -> log "one"  "paid", "sent" -> log "other" }
`;

test('the same `when` is a value, a CASE of the database, what is drawn and what is done', () => {
  const dir = work('cases');
  const { put, run } = at(dir);
  for (const f of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'starter', f), join(dir, f));
  put('jobs.model.bs', MODEL);
  put('said.rules.bs', SAID);
  put('row.html.bs', PAGE);
  put('next.flow.bs', FLOW);
  put(
    'main.blood',
    `namespace app

pub fn main() -> u8 {
    provide { std.sys.Host } {
        try {
            provide { sql.sqlite.Open("jobs.db", sql.sqlite.OpenOptions { trusted: true }) } { shown()? }
            0
        } catch { _ => 1 }
    }
}

fn say(x: str) needs { std.sys.Stdio } { std.sys.Stdio.eprintln(x) }

fn shown() needs { sql.Db, std.sys.Stdio } fails { sql.Error, bs.data.Unfit } {
    jobs.model.prepare()?
    let one = jobs.model.add_job(.None, 0, "Ada")?
    let two = jobs.model.add_job(.Some("y"), 2, "Bo")?
    let three = jobs.model.add_job(.Some("late"), 5, "Ada")?
    jobs.model.step(two, "new")?
    jobs.model.step(three, "paid")?
    for x in jobs.model.told()? { say("told \${x.says}/\${x.size}/\${x.own}") }
    say("of \${jobs.model.of(.None)?.len()} \${jobs.model.of(.Some("Ada"))?.len()}")
    for n in [-1i64, 0i64, 5i64, 9i64, 42i64, 50i64, 100i64] { say("size $n \${said.rules.size(n)}") }
    say("who \${said.rules.who(.None, true)}, \${said.rules.who(.Some("Ada"), false)}")
    say("most \${said.rules.most(2, 1)} \${said.rules.most(1, 1)} \${said.rules.most(1, 2)}")
    if jobs.model.job(three)? is .Some(x) {
        let y = said.rules.again(x)
        let z = said.rules.line(y)
        say("again \${x.tries} \${y.tries} \${y.owner} \${y.note ?? ""} \${z.owner} \${z.note ?? ""} \${z.kept}")
        say(row.html.RowProps { it: y }.html().to_str() ?? "")
    }
    if jobs.model.job(one)? is .Some(x) { say(row.html.RowProps { it: x }.html().to_str() ?? "") }
    jobs.model.step(one, "sent")?
    say("left \${jobs.model.told()?.len()}")
}
`,
  );
  const { status, stdout, stderr } = run('run');
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(
    stderr.split('\n').filter((x) => /^(told|of|size|who|most|again|left|<li)/.test(x)),
    [
      'told Just in/none/-',
      'told Paid/few/short',
      'told On its way/many/LATE',
      'of 1 2',
      'size -1 less',
      'size 0 none',
      'size 5 a digit',
      'size 9 a digit',
      'size 42 some, of luck',
      'size 50 some, or so',
      'size 100 many',
      'who nobody, ADA out',
      'most first both second',
      'again 6 7 Ada again ADA again true',
      '<li class="b"><b>Done</b><i>!</i><p>AGAIN</p><b>many</b></li>',
      '<li class="a">Just in<i>no note</i></li>',
      'left 2',
    ],
  );
});

test('a case that is left out is told of wherever it is, and one said wrong where it stands', () => {
  const { put, run } = at(work('cases-said'));
  const of = (name, text) => {
    put(name, text);
    return run('check', name).stderr.split('\n')[0];
  };
  const value = (what) => of('a.rules.bs', `type Kind = "a" | "b" | "c"\nfn f(k: Kind, n: int, m: Kind?, on: bool) -> int =\n  ${what}\n`);
  for (const [what, says] of [
    ['when k { "a", "b" -> 1  "c" -> 2 }', ''],
    ['when on { true -> 1  false -> 2 }', ''],
    ['when m { none -> 0  "a", "b" -> 1  "c" -> 2 }', ''],
    ['when k { "a" -> 1  "b" -> 2 }', '3:3: this `when` has no case for "c": say what it is then, or end with `else -> …`'],
    ['when m { "a", "b" -> 1  "c" -> 2 }', '3:3: this `when` has no case for none: say what it is then, or end with `else -> …`'],
    ['when on { true -> 1 }', '3:3: a `when` says what it is otherwise: end it with `else -> …`'],
    ['when n { 1 -> 1  2 -> 2 }', '3:3: this may be something else as well: end the `when` with `else -> …`'],
    ['when k { "a" -> 1  "d" -> 2  else -> 3 }', '3:23: "d" is none of "a" | "b" | "c"; did you mean a?'],
    ['when k { "a" -> 1  "a" -> 2  else -> 3 }', '3:23: there is a case for "a" already'],
    ['when n { else -> 2  1 -> 1 }', '3:23: `else` is the last of a `when`, as nothing after it is asked'],
    ['when n { 1 -> 1  _ -> 2 }', '3:20: whatever is left is `else -> …`'],
    ['when n { 1 => 1  else -> 2 }', '3:14: what a case comes to stands after `->`: `1 -> …`'],
    ['when n { 1 -> "x"  else -> 2 }', '3:30: this is int, and what it is set against is text'],
    [
      'when n { in 1..3 -> 1  else -> 2 }',
      '3:12: a case is only what it is for: `"paid", "sent" -> …`, `100..500 -> …`, `< 100 -> …` or `none -> …`',
    ],
    ['when count(1..n) { 1 -> 1  else -> 2 }', ''],
    ['match n { 1 -> 1  else -> 2 }', '3:3: a value for each of several cases is `when kind { "a", "b" -> …  else -> … }`'],
  ])
    assert.equal(value(what).replace('a.rules.bs:', ''), says, what);

  put('tally.model.bs', 'table Tally { many: int }\nchange count_up(by: int) -> int { add Tally { many = $by } }\n');
  assert.match(
    of('t.flow.bs', 'import "tally.model.bs"\nflow t from topic "t" as id: int -> log when count_up(id) { 1 -> "one"  else -> "more" }\n'),
    /`count_up` changes something/,
  );
  put('jobs.model.bs', MODEL);
  const short = (text) => text.replace(/"sent" -> .*|, "sent"/, '');
  assert.match(
    of('b.model.bs', short(MODEL.slice(0, MODEL.indexOf('type Told'))) + short(MODEL.slice(MODEL.indexOf('change step')))),
    /no case for "sent"/,
  );
  assert.match(of('b.html.bs', short(PAGE)), /^b\.html\.bs:4:5: this `when` has no case for "sent"/);
  assert.match(of('b.flow.bs', short(FLOW)), /^b\.flow\.bs:3:6: this `when` has no case for "sent"/);
  const call = (does) => of('b.route.bs', `import "jobs.model.bs"\napi "/v1" { post "/{id: int}" require it = job(id) {\n  ${does}\n} }\n`);
  assert.match(call('when it.state { "new" -> reply 1  "paid" -> reply 2 }'), /^b\.route\.bs:3:3: this `when` has no case for "sent"/);
  // With all of them, each of which answers, there is always an answer.
  assert.equal(call('when it.state { "new" -> reply 1  "paid" -> reply 2  "sent" -> not_found }'), '');
  assert.match(call('when it.state { "new" -> reply 1  "paid" -> reply 2  "sent" -> log "x" }'), /may end without an answer/);
  assert.match(call('when it.tries { 1 -> reply 1  2 -> reply 2 }'), /may end without an answer/);
  assert.match(
    call('switch it.tries { 1 -> reply 1 }'),
    /^b\.route\.bs:3:3: there is no `switch` here: for each of several cases it is `when kind/,
  );
});

test('`apply` and `...` take the rest from what is there, and `also` has what is answered', () => {
  const { put, run } = at(work('cases-rest'));
  const value = (type, what) => {
    put(
      'a.rules.bs',
      `type Card { title: text  n: int  note: text? }\ntype Line { title: text  kept: bool  n: text }\nfn f(it: Card, may: Card?, k: int) -> ${type} =\n  ${what}\n`,
    );
    return run('check', 'a.rules.bs').stderr.split('\n')[0].replace('a.rules.bs:', '');
  };
  assert.equal(value('Card', 'it.apply { n = 1  note = none }'), '');
  assert.match(value('Card', 'may.apply { n = 1 }'), /^4:3: this may be missing, .*`if may/);
  assert.match(value('Card', 'it.apply { m = 1 }'), /^4:14: Card has no `m`; did you mean n\?/);
  assert.match(value('Card', 'it.apply { n = "x" }'), /^4:19: expected int here, and this is text/);
  assert.match(value('Card', 'k.apply { n = 1 }'), /^4:3: the rest is taken from what has fields, and this is int/);
  assert.match(value('Card', 'it.copy(n = 1)'), /`it\.apply \{ n = 1 \}`/);
  assert.match(value('Line', 'Line { ...it  kept = true }'), /^4:3: the `n` of Line is text, and that of `it` is int/);
  assert.match(value('Line', 'Line { ...it  n = "x" }'), /^4:3: Line needs `kept`: bool, which `it` has not/);
  assert.match(value('Card', 'Card { n = 1  ...it }'), /^4:17: `\.\.\.` stands first/);

  put('jobs.model.bs', MODEL);
  put(
    'a.route.bs',
    `import "jobs.model.bs"
type Seen { id: int  state: State  note: text? }
api "/v1" {
  post "/jobs" (note: text?) { created do add_job(note, 0, "me") also { to topic "made" with it  log "{it}" } }
  post "/jobs/{id: int}" require it = job(id) { reply Seen { ...it  note = "!" } status 202 also as seen { log "{seen.id}" } }
}
`,
  );
  const { stdout, stderr } = run('blood', 'a.route.bs');
  assert.equal(stderr, '');
  assert.match(
    stdout,
    /let it = jobs\.model\.add_job\([^]*send\(mut out_, "topic", "made", std\.json\.encode\(it\)[^]*reply\(201i64, std\.json\.encode\(it\)\)/,
  );
  assert.match(stdout, /let seen = [^\n]*note: \.Some\("!"\)[^]*reply\(202i64, std\.json\.encode\(seen/);
});
