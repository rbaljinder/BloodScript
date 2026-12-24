/**
 * A rule that can never answer is refused, and no other is: held to every value there is, for every set of a certain size.
 * A table is held to the same, and to having a row for whatever comes.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';
import { random } from './random.mjs';

const bs = compiler();
const run = (args, cwd) => new Promise((go) => execFile(bs, args, { cwd }, (_, out, err) => go(out + err)));

/** Each as it is written, and as it is in JavaScript. */
const ASKED = ['n < 2', '2 <= n', 'n > 2', 'n >= 3', 'n == 2', '5 != n', 'b', '!b', 't == "x"', 't != "y"'];
const PAIRS = ASKED.flatMap((a) => ASKED.flatMap((b) => [`${a} && ${b}`, `${a} || ${b}`, `!(${a} && ${b})`]));
const FACTS = [];
for (let n = -2; n < 9; n++) for (const b of [true, false]) for (const t of ['x', 'y', 'z']) FACTS.push([n, b, t]);

test('a rule is refused if nothing there is could reach it, and only then', async () => {
  const dir = work('rules');
  const tests = [...ASKED, ...PAIRS].map((said) => {
    // eslint-disable-next-line no-new-func
    const holds = new Function('n', 'b', 't', `return ${said}`);
    return { said, holds: FACTS.map((f) => holds(...f)) };
  });
  const sets = [];
  for (const a of tests) for (const b of tests.slice(0, ASKED.length)) sets.push([a, b], [b, a]);
  let next = 0;
  let dead = 0;
  const bad = [];
  const go = async (k) => {
    while (next < sets.length) {
      const [a, b] = sets[next++];
      const never = (x) => !x.holds.some(Boolean);
      const whole = b.holds.every((is, i) => is || a.holds[i]);
      const line = never(a) ? 2 : never(b) || !b.holds.some((is, i) => is && !a.holds[i]) ? 3 : whole ? 4 : 0;
      if (line) dead++;
      writeFileSync(
        join(dir, `r${k}.rules.bs`),
        `rules r(n: int, b: bool, t: text) -> int {\n  when ${a.said} then 1\n  when ${b.said} then 2\n  otherwise 3\n}\n`,
      );
      const said = await run(['check', `r${k}.rules.bs`], dir);
      const at = Number(/:(\d+):\d+: this (?:rule is never reached|never holds|is never reached)/.exec(said)?.[1] ?? (said ? -1 : 0));
      if (at !== line) bad.push([a.said, b.said, line, said]);
      // Without its last line it is right when the rules hold for everything, and of the others every fifth is tried.
      if (!whole && next % 5) continue;
      if (line === 2 || line === 3) continue;
      writeFileSync(
        join(dir, `r${k}.rules.bs`),
        `rules r(n: int, b: bool, t: text) -> int {\n  when ${a.said} then 1\n  when ${b.said} then 2\n}\n`,
      );
      const bare = await run(['check', `r${k}.rules.bs`], dir);
      if (whole ? bare : !/^\S+:1:7: `r` has no answer when /.test(bare)) bad.push([a.said, b.said, 'without', bare]);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, (_, k) => go(k)));
  console.log(
    `${sets.length} sets of rules, ${dead} with one that is never reached, each held to ${FACTS.length} facts: ${bad.length} wrong`,
  );
  assert.deepEqual(bad.slice(0, 5), []);
  assert.ok(dead > 100);
});

/** Cells of a table of `n: int, b: bool, t: text, o: int?`, each as it is written, and as it is in JavaScript. */
const ANY = ['_', () => true];
const CELLS = [
  [
    ANY,
    ['< 2', (x) => x < 2],
    ['>= 2', (x) => x >= 2],
    ['1..4', (x) => x >= 1 && x < 4],
    ['0, 2, 5', (x) => [0, 2, 5].includes(x)],
    ['!= 3', (x) => x !== 3],
  ],
  [ANY, ANY, ['true', (x) => x], ['false', (x) => !x]],
  [ANY, ANY, ['"x"', (x) => x === 'x'], ['"x", "y"', (x) => x !== 'z'], ['!= "x"', (x) => x !== 'x']],
  [ANY, ANY, ['!', (x) => x === null], ['> 1', (x) => x !== null && x > 1], ['<= 1', (x) => x !== null && x <= 1]],
];
const GIVEN = [];
for (let n = -1; n < 7; n++)
  for (const b of [true, false]) for (const t of ['x', 'y', 'z']) for (const o of [null, 0, 1, 2, 3]) GIVEN.push([n, b, t, o]);
const HEADS = ['n', 'b', 't', 'o'];
const REST = { said: '| _ | _ | _ | _ |', holds: () => true };
const row = (r) => {
  // Few cells ask anything, so that what one row leaves another may have.
  const cells = CELLS.map((all) => (r.chance(2) ? ANY : r.pick(all)));
  return { said: `| ${cells.map((c) => c[0]).join(' | ')} |`, holds: (x) => cells.every((c, i) => c[1](x[i])) };
};
const written = (name, rows, all) =>
  `rules ${name}(n: int, b: bool, t: text, o: int?) -> ${all ? '[int] all' : 'int'} {\n${rows
    .map((x, i) => `  ${x.said} ${i + 1}\n`)
    .join('')}}\n`;
/** The row nothing there is could reach, from 1, and the cases that none has. */
const wrong = (rows, all) => {
  const met = rows.map(() => false);
  const left = GIVEN.filter((x) => {
    const hold = rows.map((y, i) => (y.holds(x) ? i : -1)).filter((i) => i >= 0);
    for (const i of all ? hold : hold.slice(0, 1)) met[i] = true;
    return hold.length === 0;
  });
  return { dead: met.indexOf(false) + 1, left: all ? [] : left };
};
/** Whether a case is the one that is told of, by what is told of it. */
const fits = (when) => (x) =>
  when.split(' and ').every((part) => {
    const [, name, what] = /^`(\w)` is (.*)$/.exec(part);
    const v = x[HEADS.indexOf(name)];
    if (what === 'missing' || what === 'there') return (v === null) === (what === 'missing');
    if (/^(not|none of) /.test(what)) return !what.includes(`"${v}"`);
    return JSON.stringify(v) === what;
  });

test('a table is refused for a row that nothing reaches, or a case with no row, and only then', async () => {
  const dir = work('tables');
  const r = random(7);
  const bad = [];
  const seen = { dead: 0, gap: 0, fine: 0 };
  let left = 4000;
  const go = async (k) => {
    while (left-- > 0) {
      const all = r.chance(8);
      const rows = Array.from({ length: 1 + r.upTo(4) }, () => row(r));
      if (r.chance(3)) rows.push(REST);
      const is = wrong(rows, all);
      const source = written('fee', rows, all);
      writeFileSync(join(dir, `t${k}.rules.bs`), source);
      const said = await run(['check', `t${k}.rules.bs`], dir);
      if (is.dead) {
        seen.dead++;
        const at = Number(/:(\d+):3: this row (?:is never reached|never holds)/.exec(said)?.[1] ?? 0);
        if (at !== is.dead + 1) bad.push([source, is.dead, said]);
      } else if (is.left.length) {
        seen.gap++;
        // The case it tells of is one that no row has, whatever it leaves unsaid.
        const when = /`fee` has no answer when (.*): add a row for that/.exec(said)?.[1];
        const cases = when ? GIVEN.filter(fits(when)) : [];
        if (!cases.length || !cases.every((x) => is.left.includes(x))) bad.push([source, 'a gap', said]);
      } else {
        seen.fine++;
        if (said) bad.push([source, 'nothing', said]);
      }
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, (_, k) => go(k)));
  console.log(
    `${seen.dead} tables with a row that is never reached, ${seen.gap} without one for some case, ${seen.fine} right: ${bad.length} wrong`,
  );
  assert.deepEqual(bad.slice(0, 3), []);
  assert.ok(seen.dead > 200 && seen.gap > 200 && seen.fine > 200);
});

test('a table answers as its rows say, in Blood', async () => {
  const dir = work('tables');
  const r = random(11);
  const tables = [];
  while (tables.length < 40) {
    const all = tables.length % 5 === 4;
    const rows = Array.from({ length: 2 + r.upTo(4) }, () => row(r));
    if (r.chance(3)) rows.push(REST);
    const is = wrong(rows, all);
    if (!is.dead && !is.left.length) tables.push({ rows, all });
  }
  writeFileSync(join(dir, 'some.rules.bs'), tables.map((x, i) => written(`t${i}`, x.rows, x.all)).join('\n'));
  const lines = tables.map((x, i) => {
    const why = `some.rules.t${i}_why(n, b, t, o)`;
    return `    out.push("$\{some.rules.t${i}(n, b, t, o)} $\{${x.all ? `[w.rule for w in ${why}]` : `${why}.rule`}};")`;
  });
  writeFileSync(
    join(dir, 'all.bs'),
    `import "some.rules.bs"
fn line(n: i64, b: bool, t: str, o: Option<i64>) -> str {
    let out = ""
${lines.join('\n')}
    out
}
let some: Vec<Option<i64>> = [.None, .Some(0), .Some(1), .Some(2), .Some(3)]
for n in -1i64..7i64 { for b in [true, false] { for t in ["x", "y", "z"] { for o in some { say(line(n, b, t, o)) } } } }
`,
  );
  const said = (await run(['all.bs'], dir)).trim().split('\n');
  const want = GIVEN.map((x) =>
    tables
      .map(({ rows, all }) => {
        const hold = rows.map((y, i) => (y.holds(x) ? i + 1 : 0)).filter(Boolean);
        const is = all ? `[${hold.join(', ')}]` : hold[0];
        return `${is} ${is};`;
      })
      .join(''),
  );
  assert.deepEqual(said, want);
});

test('what was decided on the way is told, and asked once', async () => {
  const dir = work('tables');
  writeFileSync(
    join(dir, 'risk.rules.bs'),
    `type Debt { owed: int  since: day }
rules risk(total: int, debt: Debt?, today: day) -> text {
  | total    | debt?.owed | today               |
  | _        | > 10000    | _                   | "high" because "too much is owed already"
  | >= 50000 | _          | < day("2026-12-24") | "odd"
  | >= 50000 | _          | _                   | "high"
  | _        | _          | _                   | "low"
}
rules notes(how: text) -> [text] all {
  | "high"        | "ask twice"
  | "high", "odd" | "ring them" because "it is a risk of {how}"
}
`,
  );
  writeFileSync(
    join(dir, 'approve.rules.bs'),
    `import "risk.rules.bs"
rules approve(total: int, debt: Debt?, today: day) -> text {
  when total == 0 then "nothing"
  let risk = risk(total, debt, today)
  when risk == "low" then "yes"
  let told = notes(risk)
  otherwise "{len(told)}: {join(notes("odd"), ", ")}" because "a risk of {risk}"
}
fn owes(cents: int) -> Debt = Debt { owed = cents  since = day("2026-12-01") }
rules last(total: int, today: day) -> text {
  when total < 0 then "less than nothing"
  otherwise "{approve(total, owes(20000), today)}!"
}
`,
  );
  writeFileSync(
    join(dir, 'a.bs'),
    `import "approve.rules.bs"
let on = bs.time.Day { n: 20810 }
say(std.json.encode(approve.rules.approve_why(0, .None, on)))
say(std.json.encode(approve.rules.approve_why(1, .None, on)))
say(std.json.encode(approve.rules.approve_why(60000, .None, on)))
say(std.json.encode(approve.rules.last_why(7, on)))
say(approve.rules.last(7, on))
`,
  );
  const said = (await run(['a.bs'], dir)).trim().split('\n');
  assert.deepEqual(said, [
    '{"answer":"nothing","rule":1,"because":"","path":[]}',
    '{"answer":"yes","rule":2,"because":"","path":["risk: rule 4"]}',
    '{"answer":"1: ring them","rule":3,"because":"a risk of odd","path":["risk: rule 2","notes: it is a risk of odd","notes: it is a risk of odd"]}',
    '{"answer":"2: ring them!","rule":2,"because":"","path":["risk: too much is owed already","notes: rule 1","notes: it is a risk of high","notes: it is a risk of odd","approve: a risk of high"]}',
    '2: ring them!',
  ]);
  // What imports it has a table as it has any function.
  const uses = {
    'one.page.bs': 'component One(n: int) { p { = join(notes("odd"), ", ") } }',
    'late.flow.bs': 'flow late from queue "late" as n: int -> given approve(n, owes(n), day(now())) == "yes" -> log "{len(notes("odd"))}"',
    'web.route.bs': 'api "/v1" { get "/why/{n}" (n: int, on: day) -> approve_why(n, owes(n), on) }',
  };
  for (const [name, source] of Object.entries(uses)) {
    writeFileSync(join(dir, name), `import "risk.rules.bs"\nimport "approve.rules.bs"\n${source}\n`);
    assert.match(await run(['blood', name], dir), /(risk\.rules\.notes|approve\.rules\.approve_why)\(/);
  }
});

test('two values are held to each other, whichever stands first', async () => {
  const dir = work('rules-two');
  const ops = ['<', '<=', '>', '>=', '==', '!='];
  const asked = ops.flatMap((op) => [`n ${op} m`, `m ${op} n`]);
  const facts = [
    [1, 2],
    [2, 2],
    [3, 2],
  ];
  // eslint-disable-next-line no-new-func
  const holds = (said) => facts.map((f) => new Function('n', 'm', `return ${said}`)(...f));
  const sets = asked.flatMap((a) =>
    asked.flatMap((b) => [
      [a, b, false],
      [a, b, true],
    ]),
  );
  let next = 0;
  const bad = [];
  const go = async (k) => {
    while (next < sets.length) {
      const [a, b, bare] = sets[next++];
      const [x, y] = [holds(a), holds(b)];
      const whole = facts.every((_, i) => x[i] || y[i]);
      const want = facts.some((_, i) => y[i] && !x[i])
        ? bare
          ? whole
            ? ''
            : 'may have no answer'
          : whole
            ? 'this is never reached'
            : ''
        : 'this rule is never reached';
      writeFileSync(
        join(dir, `t${k}.rules.bs`),
        `rules r(n: int, m: int) -> int {\n  when ${a} then 1\n  when ${b} then 2\n${bare ? '' : '  otherwise 3\n'}}\n`,
      );
      const said = await run(['check', `t${k}.rules.bs`], dir);
      if (want ? !said.includes(want) : said) bad.push([a, b, bare, want, said]);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, (_, k) => go(k)));
  assert.deepEqual(bad.slice(0, 3), []);
});

test('what a rule asked to be missing is there for those after it', async () => {
  const dir = work('rules-there');
  writeFileSync(
    join(dir, 'late.rules.bs'),
    `rules late(due: day?, today: day, most: int?) -> text {
  when !due then "no day"
  when due > today then "not yet, {days(today, due)}"
  let by = days(due, today)
  when !most || by <= most then "{by} late"
  otherwise "too late by {by - most}"
}
rules kind(due: "day" | "week", note: text?) -> text {
  when due == "day" && note then "{note}!"
  when !note then "no note"
  otherwise note
}
`,
  );
  writeFileSync(
    join(dir, 'a.bs'),
    `import "late.rules.bs"
fn d(s: str) -> bs.time.Day { bs.time.parse_day(s) ?? bs.time.Day { n: 0 } }
let on = d("2026-12-24")
say(late.rules.late(.None, on, .None))
say(late.rules.late(.Some(d("2026-12-30")), on, .None))
say(late.rules.late(.Some(d("2026-12-20")), on, .None))
say(late.rules.late(.Some(d("2026-12-20")), on, .Some(1)))
say(late.rules.late_why(.Some(d("2026-12-20")), on, .Some(1)).answer)
say(late.rules.kind("day", .Some("ring")))
say(late.rules.kind("week", .Some("ring")))
say(late.rules.kind("week", .None))
`,
  );
  assert.deepEqual((await run(['a.bs'], dir)).trim().split('\n'), [
    'no day',
    'not yet, 6',
    '4 late',
    'too late by 3',
    'too late by 3',
    'ring!',
    'ring',
    'no note',
  ]);
});

test('rules that are added up count every line that holds, with each reason', async () => {
  const dir = work('sums');
  writeFileSync(
    join(dir, 'fee.rules.bs'),
    `rules base(kilos: number) -> int { | > 40 | 5000 because "A large one."
  | _ | 4000 }
rules fee(kilos: number, saturday: bool, extra: int?) -> int sum {
  always base(kilos) because "The visit."
  let heavy = kilos > 40
  when heavy then 1500 because "Over forty kilos."
  when saturday && !heavy then 1000 because "On a Saturday."
  when saturday then 1
  when extra then extra because "{extra} more."
}
rules kept(n: int, least: int) -> int sum {
  always n * 10 because "Ten each."
  never under least because "At least {least}."
  never over 90
}
rules share(n: int) -> number sum {
  | 1..=3 | 0.5 because "Few."
  | >= 3  | 0.25
  | _     | n / 2 because "Always."
}
rules owed(n: int) -> text { when fee(n, true, none) > 6000 then "much" otherwise "little" }
`,
  );
  writeFileSync(
    join(dir, 'a.bs'),
    `import "fee.rules.bs"
for x in [fee.rules.fee_why(41.0, true, .Some(7)), fee.rules.fee_why(2.0, true, .None), fee.rules.fee_why(2.0, false, .None)] { say(std.json.encode(x)) }
say("$\{fee.rules.fee(41.0, true, .Some(7))} $\{fee.rules.share(1)} $\{fee.rules.share(3)} $\{fee.rules.share(4)} $\{fee.rules.owed(50)}")
say(std.json.encode(fee.rules.share_why(3)))
say(std.json.encode(fee.rules.owed_why(50)))
say("$\{fee.rules.kept(1, 30)} $\{fee.rules.kept(4, 30)} $\{fee.rules.kept(12, 30)} $\{fee.rules.kept_why(1, 30).because} $\{fee.rules.kept_why(12, 30).because}")
`,
  );
  assert.deepEqual((await run(['a.bs'], dir)).trim().split('\n'), [
    '{"answer":6508,"rule":4,"because":"The visit. Over forty kilos. 7 more.","path":["base: A large one."]}',
    '{"answer":5001,"rule":3,"because":"The visit. On a Saturday.","path":["base: rule 2"]}',
    '{"answer":4000,"rule":1,"because":"The visit.","path":["base: rule 2"]}',
    '6508 1.0 2.25 2.25 much',
    '{"answer":2.25,"rule":3,"because":"Few. Always.","path":[]}',
    '{"answer":"much","rule":1,"because":"","path":[]}',
    '30 40 90 Ten each. At least 30. Ten each.',
  ]);
});

test('what cannot be known is let be', async () => {
  const dir = work('rules');
  const said = async (body) => {
    writeFileSync(join(dir, 'a.rules.bs'), body);
    return (await run(['check', 'a.rules.bs'], dir)).split('\n')[0];
  };
  const HEAD = 'type Crate { a: int  b: number  note: text? }\n';
  // Two values held to each other, functions, and what may be missing.
  assert.equal(
    await said(
      `${HEAD}rules r(x: Crate, y: int) -> int {\n  when x.a > y then 1\n  when x.a < y then 2\n  when has("a", "b") then 3\n  when has("a", "c") then 4\n  otherwise 5\n}\n`,
    ),
    '',
  );
  assert.equal(
    await said(
      `${HEAD}rules r(x: Crate) -> text {\n  when x.b > 1.5 then "a"\n  when x.b > 1.4 then "b"\n  when x.note then x.note\n  otherwise "c"\n}\n`,
    ),
    '',
  );
  assert.match(
    await said(`${HEAD}rules r(x: Crate) -> int {\n  when x.b > 1.4 then 1\n  when x.b > 1.5 then 2\n  otherwise 3\n}\n`),
    /^a\.rules\.bs:4:8: this rule is never reached/,
  );
  assert.match(
    await said(
      `${HEAD}rules r(x: Crate) -> int {\n  when has("a", "b") then 1\n  when has("a", "b") && x.a > 1 then 2\n  otherwise 3\n}\n`,
    ),
    /^a\.rules\.bs:4:8: this rule is never reached/,
  );
  // With `all` each rule is on its own.
  assert.equal(await said('rules r(n: int) -> [int] all {\n  when n > 1 then 1\n  when n > 1 then 2\n}\n'), '');
  assert.match(await said('rules r(n: int) -> [int] all {\n  when n > 1 && n < 2 then 1\n}\n'), /^a\.rules\.bs:2:8: this never holds/);
});
