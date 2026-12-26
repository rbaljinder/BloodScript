/** What people write from other languages, and what each is told: one table, for every language here. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const dir = work('hints');
/** All that is said of a source, a line for each mistake. */
const said = (kind, source) => {
  const file = `one.${kind}.bs`;
  writeFileSync(join(dir, file), source);
  const { status, stderr } = spawnSync(bs, ['check', file], { cwd: dir, encoding: 'utf8' });
  // What is only not written yet is no mistake.
  if (status === 0) return [];
  return stderr
    .split('\n')
    .filter((l) => l.startsWith(file))
    .map((l) => l.slice(file.length + 1));
};

const BOOK = 'table Book { title: text, price: int, sold: bool, note: text? }\n';
const asked = (steps) => `${BOOK}query q(cost: int) -> [Book] { ${steps} }`;
const done = (acts) => `${BOOK}change q(cost: int) -> bool { ${acts} }`;
const rule = (line) => `rules r(n: int, b: bool) -> int {\n  ${line}\n  else -> 1\n}`;
const drawn = (nodes) => `component A(xs: [text], b: bool) { ${nodes} }`;

const FN = 'write `fn`: `fn twice(n: int) -> int = n * 2`';
const EQUALS = '`=` gives a name its value: two are compared with `==`';
const SAME = 'two are the same with `==`, and are not with `!=`';
const COMMENT = 'a comment starts with `//`';
const MISSING = 'what is missing is `none`, and `!x` asks whether `x` is';
const WHEN = 'write `when total > 100 -> 5`, and `else -> 0` last';
const no = (word, instead) => `there is no \`${word}\` here: ${instead}`;

const CASES = [
  // Both, either, not, and the same.
  ['model', asked('where price > cost and sold'), '2:51', no('and', 'write `&&`')],
  ['rules', rule('when n > 1 and b -> 2'), '2:14', no('and', 'write `&&`')],
  ['page', drawn('if b and b { p }'), '1:41', no('and', 'write `&&`')],
  ['flow', 'flow a from queue "x" as n: int -> require n > 1 and n < 3 -> log "x"', '1:50', no('and', 'write `&&`')],
  ['rules', rule('when n > 1 & b -> 2'), '2:14', 'both of two hold with `&&`'],
  ['model', asked('where price > cost OR sold'), '2:51', no('OR', 'write `||`')],
  ['model', asked('where not sold'), '2:38', no('not', 'write `!x`')],
  ['rules', rule('when not (b) -> 2'), '2:8', no('not', 'write `!x`')],
  ['rules', rule('when not(b) -> 2'), '2:8', 'there is no function `not`: write `!x`'],
  ['model', asked('where price = cost'), '2:44', EQUALS],
  ['rules', rule('when n = 1 -> 2'), '2:10', EQUALS],
  ['page', drawn('if b = true { p }'), '1:41', EQUALS],
  ['flow', 'flow a from queue "x" as n: int -> require n = 1 -> log "x"', '1:46', EQUALS],
  ['model', asked('where price === cost'), '2:44', SAME],
  ['rules', rule('when n !== 1 -> 2'), '2:10', SAME],
  ['model', asked('where price <> cost'), '2:44', 'two are not the same with `!=`'],
  ['rules', rule('when b is true -> 2'), '2:10', no('is', 'write `==`, or `!x` to ask whether `x` is missing')],
  // What is not there.
  ['model', asked('where note == null'), '2:46', no('null', MISSING)],
  ['rules', 'fn r(n: int) -> int? = nil', '1:24', no('nil', MISSING)],
  ['page', drawn('if none { p }'), '1:39', '`none` is never there, so this never holds: `!x` asks whether `x` is missing'],
  ['rules', 'fn r(n: int) -> int? = undefined', '1:24', no('undefined', MISSING)],
  ['rules', 'fn r(n: int) -> bool = True', '1:24', no('True', 'write `true`')],
  // SQL's own.
  ['model', asked('sort price down'), '2:43', no('down', '`sort title desc` puts the greatest first')],
  ['model', asked('sort price asc'), '2:43', no('asc', '`sort title` puts the least first')],
  ['model', asked('order by price'), '2:32', no('order', 'write `sort title`, or `sort title desc` for the greatest first')],
  ['model', asked('take 5'), '2:32', no('take', 'write `limit 5`; a query that answers with `Book?` gives the first')],
  ['model', asked('select title'), '2:32', /^there is no `select` here: what is read is the fields of what the query answers with/],
  ['model', asked('where title like "x"'), '2:44', no('like', 'write `where contains(title, $part)`')],
  ['model', done('remove Book where price == cost'), '2:31', no('remove', 'write `delete Book where id == $id`')],
  ['model', done('insert Book { title = "x" }'), '2:31', no('insert', 'write `add Book { title  sold = false }`')],
  ['model', done('update Book set price = 1 where sold'), '2:43', no('set', 'write `update Book { title  sold = true } where id == $id`')],
  // Types.
  ['model', 'table A { x: string }', '1:14', 'there is no type `string`: it is `text` here'],
  ['rules', 'fn r(n: str) -> int = 1', '1:9', 'there is no type `str`: it is `text` here'],
  ['page', 'component A(n: String) { p }', '1:16', 'there is no type `String`: it is `text` here'],
  ['model', 'table A { x: float }', '1:14', 'there is no type `float`: it is `number` here'],
  ['model', 'table A { x: Decimal? }', '1:14', 'there is no type `Decimal`: it is `number` here'],
  ['rules', 'fn r(n: double) -> int = 1', '1:9', 'there is no type `double`: it is `number` here'],
  ['rules', 'fn r(n: Integer) -> int = 1', '1:9', 'there is no type `Integer`: it is `int` here'],
  ['rules', 'fn r(n: long) -> int = 1', '1:9', 'there is no type `long`: it is `int` here'],
  ['model', 'table A { x: boolean }', '1:14', 'there is no type `boolean`: it is `bool` here'],
  ['model', 'table A { x: int[] }', '1:17', 'a list is written `[int]`'],
  ['model', 'table A { x: money }', '1:14', /^there is no type `money`: there are text, int, number, bool/],
  // Other words for what there is.
  ['rules', rule('if n > 1 then 2'), '2:3', no('if', WHEN)],
  ['rules', rule('when n > 1 -> 2\n  elif n > 0 -> 3'), '3:3', no('elif', 'write `when` again, and `else` last')],
  ['page', drawn('if b { p } elif b { p }'), '1:47', 'there is no element `elif`: write `else if`'],
  ['page', drawn('for x in xs { p }'), '1:36', 'there is no element `for`: write `each one in all { … }`'],
  ['rules', 'fn r(n: int) -> int = return n', '1:23', /^there is no `return` here: nothing is returned by a word/],
  ['rules', 'function r(n: int) -> int = n', '1:1', no('function', FN)],
  ['page', 'def r(n: int) -> int = n', '1:1', no('def', FN)],
  ['flow', 'var x = 1', '1:1', no('var', 'write `let`, inside a block, or for the whole file a `fn`: `fn rate() -> int = 2`')],
  ['rules', 'const x = 1', '1:1', no('const', 'what has a name is a `fn`, `fn twice(n: int) -> int = n * 2`, or in `rules` a `let`')],
  ['page', 'const x = 1', '1:1', no('const', 'write `let`, inside a block, or for the whole file a `fn`: `fn rate() -> int = 2`')],
  ['rules', 'struct A { n: int }', '1:1', no('struct', 'write `type`: `type Size { width: int }`')],
  ['rules', 'include "a.rules.bs"', '1:1', no('include', 'write `import "shop.model.bs"`')],
  // Tables.
  ['rules', 'rules r(n: int) -> int {\n  | - | 2\n}', '2:5', 'a cell for anything is `_`'],
  ['rules', 'rules r(n: int) -> int {\n  | | 2\n}', '2:5', 'a cell for anything is `_`'],
  ['rules', 'rules r(c: text) -> int {\n  | "IN" or "FR" | 2\n  | _ | 3\n}', '2:5', /^one of several is written `"IN", "FR"`/],
  ['rules', 'rules r(n: int) -> int {\n  | > 1 | 2\n  else -> 3\n}', '3:3', 'for all the rest a table has a row too: `| _ | …`'],
  ['rules', 'decision r(n: int) -> int {\n}', '1:1', /^there is no `decision` here: a decision table is `rules` with rows in it/],
  ['rules', rule('when n > 1 | b -> 2'), '2:14', 'either of two holds with `||`'],
  [
    'page',
    'type T { late: int }\ncomponent A(t: T) { p { t.late > 0 ? "a" : "b" } }',
    '2:20',
    'what is worked out is drawn with a `=` before it: `= t.late > …`',
  ],
  ['page', 'component A(n: int) { p { (n > 0 ? "a" : "b") } }', '1:27', 'what is worked out is drawn with a `=` before it: `= (…`'],
  ['page', 'component A(n: bool) { p { !n ? "a" : "b" } }', '1:28', 'what is worked out is drawn with a `=` before it: `= !…`'],
  [
    'model',
    'table A { on: date }\nquery a() -> [A] { from A  where on > date(2024, month(on), 31) }',
    '2:39',
    'in a query, a day of what a column has is one there always is: `date(year(made), month(made), 1)`, with a day written out, from 1 to 28',
  ],
  [
    'rules',
    'type Way = "up" | "down"\nfn a(n: int) -> Way? = n > 1 ? "upp" : none',
    '2:33',
    '"upp" is none of "up" | "down"; did you mean up?',
  ],
  ['page', 'component A { <b>"x"</b> }', '1:15', 'an element is its name and a block: `li { = plan.name }`'],
  ['page', 'component A(values: fields?) { p }', '1:21', '`fields` is never missing: each text in it may be, so write `fields`'],
  ['model', 'table A { x: int = uuid() }', '1:20', 'expected int here, and this is text'],
  [
    'rules',
    'fn code() -> text = uuid()',
    '1:21',
    '`uuid()` answers something else each time, and is for a change, a column, a route or a flow: make it there, and pass it in',
  ],
  ['rules', 'fn code() -> text = random()', '1:21', 'there is no function `random`: write `uuid()`, a code that nobody else has'],
  // What was let through once, and is not what was meant.
  [
    'rules',
    'rules r(n: int) -> int {\n  | 1-5 | 1\n  | _ | 3\n}',
    '2:5',
    'this takes 5 from 1: from 1 up to 5, and not 5 itself, is `1..5`',
  ],
  [
    'rules',
    'fn r(a: "x" | "y", c: "p" | "q") -> bool = a == c',
    '1:44',
    'these are never the same: one is "x" | "y", and the other "p" | "q"',
  ],
  [
    'rules',
    'rules r(n: int) -> int {\n  when n > 5 -> 1\n  when n <= 5 -> 3\n  else -> 7\n}',
    '4:3',
    'this is never reached: one of the rules above it holds for everything',
  ],
  [
    'rules',
    'rules r(n: int) -> int {\n  when n > 5 -> 1\n  when n < 5 -> 3\n}',
    '1:7',
    '`r` has no answer when `n` is 5: end it with `else`',
  ],
  ['page', 'component A { img scr="/a.png" }', '1:19', '`img` has no `scr`; did you mean src?'],
  ['page', 'component A { p width=3 { "x" } }', '1:17', /^`p` takes no `width`: that is of canvas, col, /],
  [
    'page',
    'component A { div style.backgroud-color="red" { "x" } }',
    '1:14',
    '`style` has no `backgroud-color`; did you mean background-color?',
  ],
  ['page', 'component A { a href="/" { b { a href="/x" { "x" } } } }', '1:32', 'a browser draws no `a` inside a `a`'],
  [
    'page',
    'component A { p { ul { li { "x" } } } }',
    '1:19',
    'a `p` ends where a `ul` begins, so a browser draws it after: have it in a `div`',
  ],
  ['page', 'component A { div { td { "x" } } }', '1:21', '`td` stands in a `tr`, and this is in a `div`'],
  ['model', 'table A { n: int }\nquery q() -> [A] { from A  limit 5  limit 6 }', '2:37', 'there is a `limit` already'],
  [
    'model',
    'table A { n: int }\nquery q() -> [A] { from A  limit 5  where n > 1 }',
    '2:37',
    '`where` stands before `limit` and `skip`, which cut off what is left when all else is done',
  ],
  [
    'model',
    'table A { n: int }\nquery q() -> int { from A  count()  where n > 1 }',
    '2:37',
    '`where` stands before what is told of its rows: `from Order  where paid  count()`',
  ],
  ['model', 'table A { n: int }\nquery q() -> [A] { from A  limit -1 }', '2:34', '`limit` is a number of rows, which is never less than 0'],
  ['model', 'table A { n: int }\ntable B { n: int }\nquery q() -> [B] { from A from B }', '3:27', /^a query is of one table/],
  ['route', 'api { get "/x/:id" (id: int) -> id }', '1:12', 'what changes in an address is written `{id}`, as in "/orders/{id: int}"'],
  ['route', 'api "/x" { get "" (n: int) -> n }', '1:16', '`""` says nothing here and is left out: `get …`'],
  ['route', 'api { post "/n" (n: int) { reply n status 999 } }', '1:43', 'an answer has a status from 200 to 599'],
  [
    'route',
    'fn low(n: int) -> bool = n < 3\npost "/n" (n: int) { check n: low(n)  redirect "/" }',
    '2:31',
    /^say what is told when this does not hold/,
  ],
  [
    'model',
    'table A { s: "new" | "old" }\nquery q() -> [A] { from A  where s in ["nwe"] }',
    '2:41',
    '"nwe" is none of "new" | "old"; did you mean new?',
  ],
  ['rules', 'fn a(s: "new" | "old") -> bool = s in ["old", "gone"]', '1:48', '"gone" is none of "new" | "old"'],
  ['page', 'component A(s: "new" | "old") { if s in ["gone"] { p { "x" } } }', '1:43', '"gone" is none of "new" | "old"'],
  [
    'rules',
    'rules r(n: int, m: int) -> int {\n  when n > m -> 1\n  when m < n -> 2\n  else -> 3\n}',
    '3:8',
    'this rule is never reached: whatever it holds for, one above it has answered',
  ],
  [
    'rules',
    'rules r(n: int, m: int) -> int {\n  when n > m -> 1\n  when m > n -> 2\n}',
    '1:7',
    '`r` may have no answer: end it with `else`',
  ],
  // What was said of the wrong thing.
  ['page', 'component A(title: text) { h1 { title } }', '1:33', '`title` is a value: write `= title` to draw it'],
  ['route', 'post "/a" (n: int) { return n }', '1:22', 'there is no `return` here: write `reply total`'],
  [
    'model',
    'table A { n: int }\nquery q() -> [A] { from A  include n }',
    '2:28',
    /^there is no `include` here: what a row points at comes with the answer/,
  ],
  ['model', 'table A { n: text | null }', '1:19', 'what may be missing has a `?`: `text?`'],
  ['model', 'table A { n: int\nquery q() -> [A] { from A }', '2:1', 'a `}` is missing before this: the `{` on line 1 is not closed'],
  ['page', 'component A { p { "x" }\ncomponent B { p { "x" } }', '2:1', 'a `}` is missing before this: the `{` on line 1 is not closed'],
  [
    'flow',
    'flow f every day at 7:30 -> tell(3)',
    '1:29',
    'what is called for what it does is called with `do`: `do tell(…)`, and what one answers that does nothing is asked for where it is used, or given a name, `let x = tell(…)`',
  ],
  [
    'flow',
    'flow f every day at 7:30 in "Europe/London" -> log "x"',
    '1:26',
    'nothing here goes by the clock of a place: days and times are in UTC',
  ],
  [
    'route',
    'post "/a" (n: int) { limit 3 in 1h by n  redirect "/" }',
    '1:30',
    'expected `per` here, and there is `in`: it goes `limit times per span [by whose] [on field] [else say]`',
  ],
  // Functions.
  ['rules', 'fn r(s: text) -> int = s.length', '1:26', 'text has no fields: how many there are is `count(s)`'],
  ['rules', 'fn r(s: text) -> text = s.trim()', '1:27', 'a function stands before what it is given: `trim(…)`'],
  [
    'rules',
    'fn r(s: text) -> bool = includes(s, "x")',
    '1:25',
    'there is no function `includes`: write `contains(whole, part)` of a text, and `one in list` of a list',
  ],
  [
    'rules',
    'fn r(n: int) -> int = percent(n, 10)',
    '1:23',
    'there is no function `percent`: write `round(n)`, as in `round(sum * 10 / 100)`',
  ],
  [
    'rules',
    'fn r(at: time, n: int) -> time = at + minutes(n)',
    '1:39',
    '`minutes(from, to)` is how long it is from one time to another, and how long is a number of them: `at + n * 1m`',
  ],
  ['rules', 'fn r(n: int) -> text = n * 1m', '1:24', 'how long is added to a day or a time: `at + minutes * 1m`'],
  [
    'route',
    'post "/a" (n: int) { throttle 3 per 1h by n on n  redirect "/" }',
    '1:22',
    no('throttle', 'write `limit 10 per 15m by email`'),
  ],
  ['route', 'serve "public" at "/a"', '1:1', no('serve', 'write `files "public" at "/assets"`')],
  [
    'rules',
    'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = f()',
    '2:23',
    '`f` takes 3, and this gives 0: there is no `a`',
  ],
  ['rules', 'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = f(n, d=1)', '2:28', '`f` takes no `d`; did you mean a?'],
  ['rules', 'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = f(n, a=1)', '2:28', '`a` is given twice'],
  [
    'rules',
    'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = f(a=n, 2)',
    '2:30',
    'what is given with no name comes first, in the order `f` takes it',
  ],
  [
    'rules',
    'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = f(n, null, 2)',
    '2:28',
    'there is no `null` here: what is missing is `none`, and `!x` asks whether `x` is',
  ],
  [
    'rules',
    'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = sum(n)',
    '2:27',
    '`sum` adds up a list of numbers, or a field of each in a list, `sum(lines.cost)`, and this is int',
  ],
  [
    'rules',
    'fn f(a: int, b: text?, c: int?) -> int = a\nfn r(n: int) -> int = len(x=n)',
    '2:27',
    'a value is given by name to a function: `f(x = …)`',
  ],
  [
    'model',
    'table A { b: text }\ntype C { a: A }',
    '2:13',
    '`A` is a table, which no type holds: hold what is wanted of it, as in `type ARow { id: int }`',
  ],
  ['flow', 'flow a daily -> log "x"', '1:8', /every day at 7:00/],
  // Marks.
  ['model', asked("where title == 'x'"), '2:47', 'a text stands in "double quotes"'],
  ['model', asked('where price == cost; limit 5'), '2:51', 'nothing ends with a `;` here: leave it out'],
  ['rules', '# a\nfn r(n: int) -> int = n', '1:1', COMMENT],
  ['rules', '/* a */', '1:1', `${COMMENT} and ends with its line`],
  ['flow', 'flow a from queue "x" as n: int => log "x"', '1:33', 'an arrow is written `->`'],
  ['model', done('add Book { title: "x" }'), '2:47', 'what `title` is given stands after a `=`: `title = …`'],
  ['model', 'table A { x = int }', '1:13', 'what `x` is stands after a `:`: `x: text`'],
  [
    'page',
    drawn('ul { li, li }'),
    '1:38',
    'what stands in { } is told apart by itself: there is no `,` between, and one or the other of two is `a || b`',
  ],
  [
    'model',
    asked('where sold, limit 5'),
    '2:42',
    'what stands in { } is told apart by itself: there is no `,` between, and one or the other of two is `a || b`',
  ],
  ['model', asked('where sold  sort title, price'), '2:54', /between, and a second one has its word again, `sort …  sort …`, and/],
  // Flows and routes.
  ['flow', 'flow a from queue "x" as n: int -> filter n > 1 -> log "x"', '1:36', /^there is no `filter` here: write `require total > 0`/],
  // What may not be done is asked whether it was.
  [
    'model',
    'table P { n: int }\nchange pay(id: int) -> bool { update P { n = 1 } where id == $id }\nchange two(id: int) -> bool { do pay(id)  add P { n = 2 } }',
    '3:34',
    /^`pay` may not be done, and nothing here asks whether it was: `do pay/,
  ],
  [
    'model',
    'table P { s: "sure" | "waiting" }\nchange a(id: int, free: bool) -> bool { let next = free ? "sure" : "wating"  update P { s = $next } where id == $id }',
    '2:93',
    'this may be "wating", which is none of "sure" | "waiting"; did you mean waiting?',
  ],
  [
    'rules',
    'fn a(n: int, all: [int]) -> bool = contains(all, n)',
    '1:36',
    'whether something is in a list is `one in list`: `contains` is of a text',
  ],
  ['rules', 'fn a(n: int?) -> bool = n', '1:25', 'expected bool here, and this is int?: whether it is there is `n != none`'],
  [
    'flow',
    'flow a from queue "x" as n: int -> let m = n + 1 -> log "{m}" catch why -> log "{why} {m}"',
    '1:88',
    /^`m` is of a step that may be what failed: a `catch` knows what the flow began with/,
  ],
  [
    'ui',
    'state { a: text = "" }\napp "A" { form { text_field "A" a  button "B" { a = "" }  button "C" { a = "c" } } }',
    '2:11',
    /^say what Enter does in here/,
  ],
  ['flow', 'flow a from queue "x" as n: int -> queue "b"', '1:36', no('queue', 'what goes somewhere goes `to` it: `to queue "stock"`')],
  ['route', 'post "/a" { go "/" }', '1:13', no('go', 'write `redirect "/orders"`')],
  ['route', 'post "/a" (n: int) { validate n > 1  redirect "/" }', '1:22', /^there is no `validate` here: write `check name: /],
  ['route', 'get "/a" -> 1', '1:1', /^there is no `get` here: data for other programs goes in an `api`/],
  // What is left out is shown by how the word goes.
  [
    'page',
    drawn('each { p }'),
    '1:36',
    'expected a name here, and there is `{`: it goes `each item [, index] in list [where test] [by key] {…} [else {…}]`',
  ],
  [
    'page',
    drawn('each x of xs { p }'),
    '1:38',
    'expected `in` here, and there is `of`: it goes `each item [, index] in list [where test] [by key] {…} [else {…}]`',
  ],
  ['page', 'component { p }', '1:6', 'there is no `component` here: write `component Card(title: text) { … }`'],
  ['page', 'component { p }', '1:16', 'expected a name here, and there is `{`: it goes `component name [(…)] {…}`'],
  ['rules', rule('when n > 1 then 2'), '2:14', 'expected `->` here, and there is `then`: it goes `when test -> answer [because why]`'],
  ['rules', 'fn r(n: int) -> int { n }', '1:21', 'expected `=` here, and there is `{`: it goes `fn name(…) -> result = value`'],
  // Whose a name is that is taken.
  ['rules', 'fn a() -> int = 1\nfn a() -> int = 2', '2:4', 'there is already a function `a`, on line 1'],
  ['rules', 'fn main() -> int = 1', '1:4', 'there is already a function `main`: a program starts with it'],
  ['rules', 'enum Role { a }', '1:1', 'there is no `enum` here: a few texts with a name are a `type`: `type Role = "owner" | "guest"`'],
  [
    'rules',
    'type Role',
    '1:6',
    '`Role` has nothing yet: its fields, `type Role { id: int }`, or the texts it is one of, `type Role = "new" | "paid"`',
  ],
  [
    'rules',
    'type Role = int',
    '1:6',
    'after `type Role =` come the texts it is one of, `type Role = "new" | "paid"`. What has fields is `type Role { id: int }`',
  ],
  ['rules', 'type Role { n: int } = "a" | "b"', '1:6', 'a type has fields or is one of a few texts, and `Role` is said to be both'],
  ['rules', 'type A = "a" | "b"\ntype A = "a" | "c"', '2:6', 'there is already a type `A`, on line 1'],
  ['model', 'type Role = "a" | "b"\ntable P { role: Role = "c" }', '2:25', '"c" is none of "a" | "b"; did you mean a?'],
  ['model', 'type Role = "a" | "b"\ntable P { role: Rol }', '2:17', 'there is no type `Rol`; did you mean Role?'],
  [
    'model',
    asked('where cost < cost').replace('price: int', 'cost: int'),
    '2:7',
    '`q` takes `cost` and never asks for it: what is passed in is `$cost`, and `cost` alone is a column',
  ],
  [
    'model',
    'table P { c: int }\nquery q(c: text) -> [P] { from P  where c == c }',
    '2:46',
    'this holds `c` to itself: what is passed in, or stands around it, is `$c`',
  ],
  [
    'model',
    'table W { name: text  ps: [P] }\ntable P { w: W }\ntype M { id: int  n: int }\nquery q() -> [M] { from P  let mine = id  let n = count(w.ps where id < mine) }',
    '4:68',
    '`mine` is of the row that is asked for, and a `where` in here knows only what each P has, and what is passed in: ask for these in a query of their own that takes it, `where … $mine`',
  ],
  [
    'model',
    'table P { c: int? }\nchange f(id: int, n: int) -> bool { update P { c = c - $n } where id == $id }',
    '2:52',
    'expected a number here, and this is int?: say what stands in with `??`',
  ],
  [
    'rules',
    'fn a(n: int, m: int) -> bool = n in m',
    '1:37',
    '`in` looks in a list, `state in [a, b]`, or between two, `n in 1..=5`, and this is int',
  ],
  [
    'page',
    'type P { id: int }\ncomponent A(all: [P], it: P) { each p in all where it.id > 1 { p { = p.id } } }',
    '2:47',
    '`it` is something else here already, so each goes by its name: `p.…`',
  ],
  [
    'page',
    'type P { id: int }\ncomponent A(all: [P]) { each p in all where it.di > 1 { p { = p.id } } }',
    '2:43',
    'P has no `di`; did you mean id?',
  ],
  ['rules', 'fn a(n: int) -> [int] = n where it > 2', '1:25', '`where` is asked of a list, and this is int'],
  [
    'ui',
    'state { on: bool = true }\napp "A" { button "x" { toast "Done" good  on = false } }',
    '2:43',
    '`on = …` is a step of its own, and here it is read as something `toast` is given: put it on the next line, or before the `toast`',
  ],
  // What is passed in, a `let` and each of a list have their `$` in a new row as in one that is changed.
  [
    'model',
    'table P { c: int }\nchange f(n: int) { add P { c = n } }',
    '2:32',
    '`n` alone would be of the row, and what stands around it, or is passed in, is `$n`',
  ],
  [
    'model',
    'table P { c: text }\nchange f(all: [text]) { each x in all { add P { c = "{x}!" } } }',
    '2:55',
    '`x` alone would be of the row, and what stands around it, or is passed in, is `$x`',
  ],
  [
    'model',
    'table P { c: int }\nchange f(c: int) -> bool { add P as it { c }  reply it }',
    '2:47',
    'this change does not answer with an id: write `-> int` after what it is given, or `-> int?` when it may stop',
  ],
  [
    'model',
    'table P { c: int }\nchange f(c: int) -> int { add P as it { c }  reply it  add P { c } }',
    '2:56',
    "`f` adds more than one row, so say last which one's id it answers with: `add … as it { … }`, and `reply it`",
  ],
  ['rules', 'fn a(n: int) -> int = n }', '1:25', 'there is one `}` too many: nothing is open here for it to close'],
  ['page', 'component A(at: text) { h1 { at.x } }', '1:30', 'there is no element `at.x`: a value is drawn with `= at.x`'],
  // What is passed in under the name of a column, and used by nothing.
  [
    'model',
    'table C { km: int }\nchange drove(id: int, km: int) -> bool { update C { km = km + km } where id == $id }',
    '2:8',
    '`drove` takes `km` and never asks for it: what is passed in is `$km`, and `km` alone is a column',
  ],
  [
    'model',
    'table C { km: int  name: text }\nquery q(km: int, name: text) -> [C] { from C  where km > 3 && name == $name }',
    '2:7',
    '`q` takes `km` and never asks for it: what is passed in is `$km`, and `km` alone is a column',
  ],
  ['rules', 'fn a() -> [int] = [1 2]', '1:22', 'a `,` stands between two of a list, `[a, b]`, or each has a line of its own'],
  [
    'rules',
    'rules a(n: int) -> int { when n > 1 -> 1\n  min 3 }',
    '2:3',
    '`min` is for rules that are added up, `rules price(…) -> int sum { … }`: where the first that holds answers, a rule above the others says it',
  ],
  [
    'rules',
    'rules a(n: int) -> int sum { min 3\n  always n }',
    '1:30',
    '`min` is held to what all the rules come to, so it stands after them',
  ],
  [
    'rules',
    'rules a(n: int) -> int sum { always n\n  never because "x" }',
    '2:3',
    'there is no `never` here: write `min 3000` or `max 9000`, after the rules that are added up',
  ],
  [
    'model',
    'table P { c: int }\nquery q(c: text) -> [P] { from P  where c == $c }',
    '2:46',
    'this is text, and what it is set against is int',
  ],
  [
    'rules',
    'fn f(a: [text]) -> int = max(a) ?? 1',
    '1:30',
    '`max` is of two values, `max(a, b)`, or of a list of numbers, days or times, `max(jobs.cost)`, and this is [text]',
  ],
  ['rules', 'fn f(a: [int]) -> int = max(a)', '1:25', 'expected int here, and this is int?: say what stands in with `??`'],
  ['rules', 'type A { n: int }\ntype A { n: int }', '2:6', 'there is already a type `A`, on line 1'],
  ['rules', 'fn a(n: text) -> int = count(1..n)', '1:33', 'expected int here, and this is text'],
  [
    'rules',
    'fn a(n: int) -> int = count(range(1, n))',
    '1:29',
    'there is no function `range`: write `1..=n`, for 1 up to `n` and with it, as in `each i in 1..=n { … }`: `1..n` ends before `n`',
  ],
  [
    'rules',
    'type V { on: int }\nfn d(vs: [V]) -> int = count(vs where it.on == it.on)',
    '2:48',
    'this holds `it.on` to itself, which always is the same',
  ],
  [
    'flow',
    'flow a every 1h\n  -> if 1 > 2\n  -> log "x"',
    '2:6',
    'an `if` has what is done then in a block, `if … { … }`: to go on only when something holds, write `-> require …`',
  ],
  [
    'rules',
    'rules a(n: int) -> int {\n  always 5\n}',
    '2:3',
    '`always` is for rules that are added up, `rules price(…) -> int sum { … }`: what is left when no rule holds is `else`',
  ],
  [
    'rules',
    'rules a(n: int) -> int sum {\n  when n > 1 -> 5\n  else -> 3\n}',
    '3:3',
    'rules that are added up come to 0 when none holds, so they take no `else`: what counts whatever is asked is `always 500 because "…"`',
  ],
  ['rules', 'rules a(n: int) -> text sum { when n > 1 -> "a" }', '1:7', '`sum` adds up numbers, and these answer with text'],
  ['rules', 'type Option { n: int }', '1:6', '`Option` is what Blood calls one of its own: this goes by another name'],
  ['rules', 'fn a(true: int) -> int = 1', '1:6', '`true` is a value, and names nothing else'],
];

test('and what is right is let be', () => {
  for (const [kind, source] of [
    // Where there is no row a `$` does no harm, of a `let` as of what is passed in.
    [
      'model',
      'table P { c: int  d: int = 0 }\nchange f(c: int, all: [int]) -> bool { let n = $c + 1  require $n > 2  add P as it { c = $n }  if $it > n { update P { d = $it } where id == $it }  each x in $all where $x > 1 { add P { c = $x } } }',
    ],
    // Some of a list are a list, and each is `it` in an `each` as well, where nothing else is called that.
    ['rules', 'type P { n: int }\nfn a(all: [P]) -> [P] = all where it.n in 1..=3\nfn b(all: [P]) -> int = sum((all where it.n > 1).n)'],
    [
      'page',
      'type P { id: int  n: int  due: date? }\ncomponent A(all: [P], m: int) { let few = all where it.n > m  B few=few  B few=all where it.n < m  each p in few where it.due by p.id { p { = days(p.due, date("2024-01-01")) } } }\ncomponent B(few: [P]) { p { = count(few) } }',
    ],
    ['page', 'type P { id: int }\ncomponent A(all: [P], it: P) { each p in all where p.id > it.id { p { = p.id } } }'],
    [
      'model',
      'table P { n: int  ks: [K] }\ntable K { p: P  m: int }\ntype O { id: int  n: int  ks: [Km] }\ntype Km { m: int }\nquery ps() -> [O] { from P  let ks = (ks where m > 2)  where n > 1 }\nchange c(m: int) { let some = ps() where it.n > m  each p in some where it.n < 9 { update P { n = $p.n + 1 } where id == $p.id } }',
    ],
    [
      'ui',
      'state { all: [int] = [1, 2]  few: [int] = [] }\napp "A" { let big = all where it > 1  text "{count(big)}"  button "x" { few = all where it > 1 } }',
    ],
    [
      'flow',
      'type P { id: int }\nflow a from queue "x" as all: [P] -> let big = all where it.id > 1 -> each p in big where it.id < 9 { log "{p.id}" }',
    ],
    // Between two, wherever a condition stands; and what an `if` or a `require` found is there with its `$` as well.
    ['rules', 'fn a(n: int, d: date) -> bool = n in 1..=5 && n + 1 !in n..n * 2 && d in d..d + 7d'],
    ['page', 'component A(n: int) { if n in 1..=n + 2 { "x" } }'],
    ['model', 'table P { n: int  on: date }\nquery a(n: int, d: date) -> [P] { from P  where n in $n..=9 && on !in $d..$d + 7d }'],
    [
      'model',
      'table K { what: text }\ntable P { k: K? }\ntype O { id: int  k: K2? }\ntype K2 { id: int  what: text }\nquery o(id: int) -> O? { from P  where id == $id }\nchange a(id: int) -> bool { require it = o(id)  if it.k { update K { what = $it.k.what } where id == $it.k.id } }\nchange b(id: int) -> bool { require it = o(id)  require $it.k  add P { k = $it.k.id }  if it.k.id > 1 { delete K where id == $it.k.id } }',
    ],
    // A list of anything, one named further out, and one of the few that a `let` chose between.
    ['rules', 'fn a(from: date, to: date) -> int = count(from..=to where weekday(it) != 7)'],
    [
      'page',
      'type K { id: int  name: text }\ncomponent A(kinds: [K], out: [K]) { each k in kinds where count(out where it.name == k.name) == 0 by k.id { p { = k.name } } }',
    ],
    [
      'model',
      'table P { s: "asked" | "sure" | "waiting" }\nchange a(id: int, free: bool) -> bool { let next = free ? "sure" : "waiting"  update P { s = $next } where id == $id }',
    ],
    [
      'model',
      'table K { name: text }\ntable T { kind: K }\nquery t(id: int) -> T? { from T  where id == $id }\nfn a(x: T?) -> int? = x?.kind.id',
    ],
    ['model', 'table P { c: int? }\nchange f(id: int, n: int) -> bool { update P { c = c - $n } where id == $id && c >= $n }'],
    ['rules', 'fn a() -> [int] = [\n1\n2\n]'],
  ])
    assert.deepEqual(said(kind, source), [], source);
});

test('a word from elsewhere is told once, with what is written here', () => {
  for (const [kind, source, at, want] of CASES) {
    const [first, ...more] = said(kind, source);
    const what = `${kind}: ${source}\n  says ${first}`;
    assert.ok(first?.startsWith(`${at}: `), `${what}\n  not at ${at}`);
    const say = first.slice(at.length + 2);
    if (want instanceof RegExp) assert.match(say, want, what);
    else assert.equal(say, want, what);
    assert.deepEqual(more, [], what);
  }
});

test('a name that comes with another file is said to be of it', () => {
  writeFileSync(join(dir, 'clock.rules.bs'), 'type Shift { n: int }\nfn due_day() -> int = 1\n');
  writeFileSync(join(dir, 'late.rules.bs'), 'fn due_day() -> int = 2\n');
  assert.deepEqual(said('rules', 'import "clock.rules.bs"\nfn due_day() -> int = 3'), [
    '2:4: there is already a function `due_day`, which is of `clock.rules`',
  ]);
  assert.deepEqual(said('rules', 'import "clock.rules.bs"\ntype Shift { n: int }'), [
    '2:6: there is already a type `Shift`, which is of `clock.rules`',
  ]);
  assert.deepEqual(said('rules', 'import "clock.rules.bs"\nimport "late.rules.bs"'), [
    '2:9: there is already a function `due_day`, which is of `clock.rules`, and late.rules has one too',
  ]);
  // The same function of Blood may be told of in each file that calls it.
  writeFileSync(join(dir, 'when.rules.bs'), 'use later(n: int) -> int from "clock.later"\nfn soon() -> int = later(1)\n');
  assert.deepEqual(said('rules', 'import "when.rules.bs"\nuse later(n: int) -> int from "clock.later"\nfn late() -> int = later(2)'), []);
  assert.deepEqual(said('rules', 'import "when.rules.bs"\nuse later(n: text) -> int from "clock.later"'), [
    '2:5: there is already a function `later`, which is of `clock`',
  ]);
});

test("a language of one's own has its own words from elsewhere, and nothing of ours is shown", () => {
  mkdirSync(join(dir, 'own'), { recursive: true });
  const put = (name, text) => writeFileSync(join(dir, 'own', name), text);
  const check = (name) => spawnSync(bs, ['check', name], { cwd: join(dir, 'own'), encoding: 'utf8' }).stderr.split('\n')[0];
  const lang = (more = '') => `language list
start top
top list = name:name body:{item}
item one = says:expr
${more}
write list as page { component $Name { ul { $body } } }
write one as page { li { = $says } }
`;
  put('list.lang.bs', lang('instead item, entry: "write `one \\"milk\\"`"'));
  put('buy.list.bs', 'list buy {\n  item "milk"\n}\n');
  assert.equal(check('buy.list.bs'), 'buy.list.bs:2:3: there is no `item` here: write `one "milk"`');
  // One that the language says is told before what goes for all.
  put('list.lang.bs', lang('instead for: "there is one of each"'));
  put('buy.list.bs', 'list buy {\n  for "milk"\n}\n');
  assert.equal(check('buy.list.bs'), 'buy.list.bs:2:3: there is no `for` here: there is one of each');
  put('list.lang.bs', lang('once list: "put it all in that one"'));
  put('buy.list.bs', 'list buy {\n  one "milk"\n}\nlist more {\n  one "tea"\n}\n');
  assert.equal(check('buy.list.bs'), 'buy.list.bs:4:1: there is one `list`, and line 1 has it: put it all in that one');
  put('list.lang.bs', lang('instead item "x"'));
  assert.match(
    check('list.lang.bs'),
    /^list\.lang\.bs:5:\d+: words from elsewhere are told as `instead desc, asc: "what is written here"`/,
  );
});
