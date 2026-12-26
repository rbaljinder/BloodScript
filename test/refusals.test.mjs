/** What the compiler says about a page that is wrong: where, what, and the way out. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const file = join(work('refusals'), 'page.html.bs');
// A secret is a model's word, and a page has one only from there.
writeFileSync(join(dirname(file), 'kept.model.bs'), 'table Kept { key: secret }\n');
const say = (source) => {
  writeFileSync(file, source);
  const { stderr } = spawnSync(bs, ['check', file], { encoding: 'utf8' });
  return stderr.split('\n')[0].replace(`${file}:`, '');
};
const body = (nodes, takes = 't: text, m: text?, n: int, xs: [text], v: V, go: action?, k: Kept') =>
  say(`import "kept.model.bs" type V { id: int  note: text? }\ncomponent C(${takes}) {\n${nodes}\n}`);

const CASES = [
  ['p { t }', '3:5: `t` is a value: write `= t` to draw it'],
  ['= k.key', '3:3: a page draws a text or a number, and this is secret'],
  ['= title', '3:3: there is no `title` here'],
  ['= v.nite', '3:5: V has no `nite`; did you mean note?'],
  ['= "{m}"', '3:5: a text holds a text or a number, and this is text?: say what stands in with `??`'],
  ['= v', '3:3: a page draws a text or a number, and this is V'],
  ['if t { }', '3:4: a condition is a bool or a value that may be missing, and this is text, which is never missing here'],
  ['if m { = "{m}" }', ''],
  ['if v.note { = "{v.note}" }', ''],
  ['if v.note { } else { = "{v.note}" }', '3:26: a text holds a text or a number, and this is text?: say what stands in with `??`'],
  ['if v.note { each v in xs { = v.note } }', '3:32: text has no fields'],
  ['each x in t { }', '3:11: `each` goes through a list, and this is text'],
  ['p tabIndex=1', '3:3: write this attribute `tabindex`, as HTML does'],
  ['p htmlFor=t', '3:3: write this attribute `for`, as HTML does'],
  ['p tabindex=1', ''],
  ['td colspn=2', '3:4: `td` has no `colspn`; did you mean colspan?'],
  ['p style="color: red"', '3:3: a style is written a property at a time: `style.background-color=…`'],
  ['p style.backgroundColor=t', '3:3: write this property as CSS does, such as `style.background-color`'],
  ['p style.width=n', '3:15: `style.width` takes a text, and this is int'],
  ['p title.x=t', '3:3: `title.x` is not an attribute: only `style` has properties'],
  ['p onClick="go()"', '3:12: `onClick` takes an action, and this is text'],
  ['p onclick=go', '3:11: `onclick` takes a script that is written out, and an action goes to `onClick`'],
  ['p hidden="yes"', '3:11: `hidden` takes a bool, and this is text'],
  ['p dangerouslySetInnerHTML=t', "3:3: `dangerouslySetInnerHTML` is React's own and has no meaning in a page"],
  ['button "Save"  h1 { "x" }', '3:8: what a `button` has in it stands in { }: `button { "…" }`'],
  ['input value=t "x"', ''],
  ['p\n"x"', ''],
  ['br { "x" }', '3:1: `br` holds nothing'],
  ['script { = t }', "3:12: a `script` is written out, so that nobody's text is ever run"],
  ['= v?.title', '3:6: V has no `title`'],
  ['textarea { p }', '3:1: a `textarea` holds one text: `textarea { = about }`, or as its `value`'],
  ['textarea value=t { = t }', '3:1: what a `textarea` holds is said twice'],
  ['option { p }', '3:1: an `option` has a `value`, which is what is sent'],
  ['= len(n)', '3:3: `len` is how many characters a text has, and this is int'],
  ['D', '3:1: there is no page component `D`; did you mean C?'],
  ['C t=t', '3:1: C needs `n`: int'],
  ['eahc x in xs { }', '3:1: there is no element `eahc`; did you mean each?'],
  ['= fixd(n, 1)', '3:3: there is no function `fixd`; did you mean fixed?'],
  ['= t + "x"', '3:3: texts are put together in one: "{a} {b}"'],
];

for (const [nodes, want] of CASES) {
  test(nodes, () => assert.ok(body(nodes).startsWith(want) && (want !== '' || body(nodes) === ''), `said: ${body(nodes)}`));
}

test("a type is its language's own", () => {
  assert.equal(
    say('component C(k: secret) { p { "x" } }'),
    '1:16: there is no type `secret`: there are text, int, number, bool, date, time, and those a file or its imports have',
  );
  assert.equal(
    say('component C(k: secrt) { p { "x" } }'),
    '1:16: there is no type `secrt`: there are text, int, number, bool, date, time, and those a file or its imports have',
  );
});

test('a type that holds itself, and a Blood name that is not one', () => {
  assert.match(say('type A { b: B? }\ntype B { a: A }'), /^1:6: `A` holds itself; put the inner one in a list/);
  assert.match(say('use f(a: int) -> int from "x; evil()"'), /^1:28: `x; evil\(\)` is not the name of something in Blood/);
});

test('a model that says what it was', () => {
  const model = join(work('refusals'), 'shop.model.bs');
  const table = (columns, more = '') => {
    writeFileSync(model, `table T {\n${columns}\n}\n${more}`);
    const { stderr } = spawnSync(bs, ['check', model], { encoding: 'utf8' });
    return stderr.split('\n')[0].replace(`${model}:`, '');
  };
  for (const [columns, says, more] of [
    ['a: text renamed_from b', ''],
    ['a: text unique renamed_from b\nc: int from n * 2\ndrop n: int', ''],
    ['a: text renamed_from b\nb: text', '2:1: there is a column `b` here still'],
    ['a: text renamed_from b from "x"', '2:1: `a` is what `b` was, or worked out from the rest: not both'],
    ['a: int from b', '2:13: there is no `b` here'],
    ['a: int from a', '2:13: there is no `a` here'],
    ['a: int from b\ndrop b: text', '2:13: expected int here, and this is text'],
    ['a: int from b\ndrop b: int?', '2:13: expected int here, and this is int?'],
    ['a: int from b ?? 0\ndrop b: int?', ''],
    ['a: secret\ndrop b: secret?', ''],
    ['a: secret = "x"', '2:14: expected secret here, and this is text'],
    ['a: text\ndrop a: text', '3:6: `a` is a column here still'],
    ['a: text\ndrop b: text\ndrop b: text', '4:6: `b` is dropped twice'],
    ['a: text', '5:6: there is a table `T` here still', '\ndrop T'],
    ['a: text', '5:22: there is a table `T` here still', '\ntable U renamed_from T { a: text }'],
    ['of: U? renamed_from u', '', '\ntable U { a: text }'],
    ['of: U\nb: text from of.a', '3:14: a column is worked out from its own row', '\ntable U { a: text }'],
    ['us: [U] renamed_from vs', '2:1: `us` is rows', '\ntable U { t: T }'],
    ['id: int renamed_from key', '2:1: '],
  ]) {
    const got = table(columns, more);
    if (says) assert.ok(got.startsWith(says), `${columns}${more ?? ''}\n  says ${got}\n  not  ${says}`);
    else assert.equal(got, '', columns);
  }
});
