/**
 * A rule that can never answer is refused, and no other is: held to every value there is, for every set of a certain size.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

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
      const line = never(a) ? 2 : never(b) || !b.holds.some((is, i) => is && !a.holds[i]) ? 3 : 0;
      if (line) dead++;
      writeFileSync(
        join(dir, `r${k}.rules.bs`),
        `rules r(n: int, b: bool, t: text) -> int {\n  when ${a.said} then 1\n  when ${b.said} then 2\n  otherwise 3\n}\n`,
      );
      const said = await run(['check', `r${k}.rules.bs`], dir);
      const at = Number(/:(\d+):\d+: this (?:rule is never reached|never holds)/.exec(said)?.[1] ?? (said ? -1 : 0));
      if (at !== line) bad.push([a.said, b.said, line, said]);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, (_, k) => go(k)));
  console.log(
    `${sets.length} sets of rules, ${dead} with one that is never reached, each held to ${FACTS.length} facts: ${bad.length} wrong`,
  );
  assert.deepEqual(bad.slice(0, 5), []);
  assert.ok(dead > 100);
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
      `${HEAD}rules r(x: Crate, y: int) -> int {\n  when x.a > y then 1\n  when x.a <= y then 2\n  when has("a", "b") then 3\n  when has("a", "c") then 4\n  otherwise 5\n}\n`,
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
