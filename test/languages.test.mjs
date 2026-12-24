/** What the compiler says of rules and models that are wrong. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const dir = work('languages');
const say = (name, source) => {
  const file = join(dir, name);
  writeFileSync(file, source);
  const { status, stderr } = spawnSync(bs, ['check', file], { encoding: 'utf8' });
  // What is only not written yet is no mistake.
  return status === 0 ? '' : stderr.split('\n')[0].replace(`${file}:`, '');
};

const RULES = [
  ['rules a(n: int) -> text {\n  when n > 1 then "x"\n}', '1:7: `a` has no answer when `n` is 0: end it with `otherwise`'],
  [
    'rules a(n: int) -> text {\n  when n then "x"\n  otherwise "y"\n}',
    '2:8: a condition is a bool or a value that may be missing, and this is int, which is never missing here',
  ],
  ['rules a(n: int) -> text {\n  otherwise "y"\n  when n > 1 then "x"\n}', '3:3: nothing is reached after `otherwise`'],
  ['rules a(n: int) -> text all {\n  when n > 1 then "x"\n}', '1:7: `all` answers with a list: write `-> [text] all`'],
  [
    'rules a(n: int) -> [text] all {\n  otherwise "x"\n}',
    '2:3: `all` answers with an empty list when nothing holds, so it takes no `otherwise`',
  ],
  [
    'rules a(n: int) -> text frist {\n  otherwise "x"\n}',
    '1:25: expected `{` here, and there is `frist`: it goes `rules name(…) -> result [all] [sum] {…}`',
  ],
  ['rules a(n: int) -> int {\n  let n = 1\n  otherwise n\n}', '2:7: `n` is already something here'],
  ['rules a(n: int) -> int {\n  otherwise 1\n  let m = 1\n}', '3:3: nothing is reached after `otherwise`'],
  ['rules a(n: int, c: text) -> int {\n  | < 5 | _ | 1\n  | _ | "IN" | 2\n  | _ | _ | 3\n}', ''],
  [
    'rules a(n: int, c: text) -> int {\n  | < 5 | _ | 1\n  | 1..3 | "IN" | 2\n  | _ | _ | 3\n}',
    '3:3: this row is never reached: whatever it holds for, one above it has answered',
  ],
  ['rules a(n: int) -> int {\n  | 3..3 | 2\n  | _ | 3\n}', '2:3: this row never holds, whatever is asked'],
  [
    'rules a(n: int, c: text) -> int {\n  | < 5 | _ | 1\n  | _ | "IN", "FR" | 2\n}',
    '1:7: `a` has no answer when `n` is 5 and `c` is none of "IN", "FR": add a row for that, or `| _ | _ | …` last',
  ],
  [
    'rules a(due: day) -> int {\n  | < day("2026-12-24") | 2\n  | > day("2026-12-24") | 3\n}',
    '1:7: `a` has no answer when `due` is 2026-12-24: add a row for that, or `| _ | …` last',
  ],
  [
    'rules a(note: text?) -> int {\n  | "x" | 2\n  | != "x" | 3\n}',
    '1:7: `a` has no answer when `note` is missing: add a row for that, or `| _ | …` last',
  ],
  ['rules a(n: int, most: int) -> int {\n  | < most | _ | 2\n  | >= most | _ | 3\n}', ''],
  [
    'rules a(n: int, most: int) -> int {\n  | < most | _ | 2\n  | > most | _ | 3\n}',
    '1:7: `a` may have no answer: say what it is for all the rest, `| _ | _ | …` last',
  ],
  [
    'rules a(c: text) -> int {\n  | len(c) |\n  | > 0 | 2\n}',
    '1:7: `a` may have no answer when `len(c)` is 0: say what it is for all the rest, `| _ | …` last',
  ],
  ['rules a(n: int) -> int {\n}', '1:7: `a` says nothing yet: `when … then …` and `otherwise …` last, or rows, `| > 100 | "IN" | 5`'],
  ['rules a(n: int, c: text) -> int {\n  | _ | 1\n}', '2:3: this row has 1 cell, and `a` looks at 2: n, c'],
  [
    'rules a(n: int) -> int {\n  | 1 | 2 |\n  | _ | 3\n}',
    '2:3: this row has no answer: it goes `| … | … | answer`, with no `|` after that',
  ],
  ['rules a(n: int) -> int {\n  | "x" | 2\n  | _ | 3\n}', '2:6: this is text, and what it is set against is int'],
  ['rules a(n: int) -> int {\n  | ! | 2\n  | _ | 3\n}', '2:5: `!` is a cell for what is missing, and `n` never is'],
  ['rules a(n: int) -> int {\n  | n | n |\n  | _ | _ | 3\n}', '2:9: `n` has a column already'],
  [
    'type P { n: int }\nrules a(p: P) -> int {\n  | 1 | 2\n  | _ | 3\n}',
    '3:5: a cell is held to a text, a number, a bool, a day or a time, and `p` is P: have a first row that says what of it is looked at, as `| p.n |`',
  ],
  ['import "nowhere.rules.bs"', '1:9: there is no nowhere.rules.bs'],
  ['import "bad.rules.bs"', '1:9: bad.rules.bs imports this file, itself or through another'],
];

test('rules', () => {
  for (const [source, wants] of RULES) assert.equal(say('bad.rules.bs', source), wants, source);
});

const SHOP = `table Customer { name: text  orders: [Order] by customer }
table Order { customer: Customer  payer: Customer?  total: int = 0  note: text? }
`;
const MODEL = [
  ['table T { state: "new" | "new" }', '3:27: "new" is already one of them'],
  ['table T { state: "new" | done }', '3:26: expected another text, as in `"new" | "paid"`, and there is `done`'],
  ['table T { state: "new" | "old" = "odd" }', '3:35: "odd" is none of "new" | "old"; did you mean old?'],
  [
    'table T { state: "new" | "done" = "new"  left: int }\nquery a() -> [T] { from T  where state == "dne" }',
    '4:44: "dne" is none of "new" | "done"; did you mean done?',
  ],
  [
    'table T { state: "new" | "done" = "new"  left: int }\nchange a(to: text) { update T { state = to } where id == 1 }',
    '4:41: expected "new" | "done" here, and this may be any text: say what it is one of where it comes from, as `"new" | "done"` and not `text`',
  ],
  [
    'table T { state: "new" | "done" = "new"  left: int }\nchange a(done: bool) { update T { state = done ? "done" : "nwe" } where id == 1 }',
    '4:60: "nwe" is none of "new" | "done"; did you mean new?',
  ],
  ['table T { state: "new" | "done" = "new"  left: int }\ntype A { x: T.stat }', '4:13: `T` has no `stat`; did you mean state?'],
  [
    'table T { state: "new" | "done" = "new"  left: int }\ntype A { x: B.y }\ntype B { y: A.x }',
    '4:13: `B.y` goes round: it is said to be what it is itself',
  ],
  // What is passed in may be called what a column is, where no one could take the one for the other.
  ['query a(id: int) -> [Order] { where Order.id == id  sort Order.total down }', ''],
  ['query a(id: int, total: int) -> [Order] { where id == Order.id && Order.total >= total }', ''],
  ['change a(id: int, total: int) { update Order { total = Order.total - (total + 1) * 2 } where Order.id == id }', ''],
  ['table L { back: day?  n: int }\nchange a(id: int) { update L { back = none } where L.id == id && back != none }\nquery b() -> [L] { where back == none }', ''],
  ['table L { back: day?  n: int }\nchange a(id: int, d: day) { update L { back = L.n > 1 ? none : d } where L.id == id }', ''],
  ['change a(id: int) { update Order { total = none } where Order.id == id }', /this is int, which is never missing/],
  // Which is which is said with a `$`, and one that is misspelt is told as itself.
  ['query a(total: int) -> [Order] { where total >= $total  sort total }', ''],
  ['query a(total: int) -> [Order] { where total >= $totle }', /there is no `\$totle` here; did you mean \$total\?/],
  ['query a(total: int) -> [Order] { where Order.total >= total  sort total }', /say `\$total` for what is passed in, and `total` is the column/],
  ['query a(total: int?) -> [Order] { where total == $total if total }', /asks whether something was passed in: `if \$total`/],
  ['query a($total: int) -> [Order] { from Order }', /a name has no `\$`/],
  ['change a(id: int, total: int) { update Order { total = total } where id == $id && total < $total }', /what is passed in is `\$total`/],
  // What was worked out of each row is asked of those a group counts.
  ['type S { of: text  many: int }\nquery a() -> [S] { from Customer  let bought = count(orders)  group of = name  let many = count(where bought > 0) }', ''],
  // What is held to something is there from then on, and what is held to be another may still be missing.
  ['table L { back: day?  n: int }\ntype M { month: day  n: int }\nquery a(d: day) -> [M] { from L  where back >= d  group month = month_start(back)  let n = count() }', ''],
  ['table L { back: day?  n: int }\ntype M { month: day  n: int }\nquery a(d: day) -> [M] { from L  where back != d  group month = month_start(back)  let n = count() }', /expected day here, and this is day\?/],
  ['query a() -> [Order] { from Order  sort total  where total > 1 }', /`where` stands before `sort`/],
  ['query a(id: int) -> [Order] { from Order  where Order.customer.id == id && Order.id != id }', ''],
  ['query a(n: int) -> [Order] { where Order.id == n && Order.total > 1 }', ''],
  ['change a(id: int, note: text, total: int) -> bool { update Order { note = note, total = total } where Order.id == id }', ''],
  ['change a(name: text) -> int { add Customer { name = name } }', ''],
  ['change a(id: int) { delete Order where Order.id == id }', ''],
  ['query a(id: int) -> [Order] { where id == $id }', ''],
  ['query a(id: int) -> [Order] { where id != $id }', ''],
  ['query a(id: int, total: int) -> [Order] { where id == $id && total > $totl }', /there is no `\$totl` here; did you mean \$total\?/],
  ['query a(id: int) -> [Order] { where id > id }', /`id` is a column of Order and what is passed in as well/],
  ['query a(customer: int?) -> [Order] { where customer.id == customer if customer }', ''],
  ['query a(customer: int) -> [Order] { where !customer }', /`customer` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where id == 1 }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where total == id }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where Order.id == id + 1 }', ''],
  ['query a(id: int) -> [Order] { where customer.id == id }', ''],
  // Several to group by are told apart by a space, as all else on a line is, or by a comma.
  [
    'type S { day: text  who: text  n: int }\nquery a() -> [S] { from Order  group day = note ?? ""  who = customer.name  let n = count()  sort n down }',
    '',
  ],
  ['type S { note: text?  total: int  n: int }\nquery a() -> [S] { from Order  group note, total  let n = count() }', ''],
  // What a `let` works out is there for the lines after it, in the answer or not.
  [
    'type S { id: int  half: number }\nquery a() -> [S] { from Order  let twice = total * 2  let half = twice / 4  where twice > 3  sort twice down }',
    '',
  ],
  [
    'type S { id: int }\nquery a() -> [S] { from Order  let twice = total * 2 }',
    '4:44: S has no `twice`: add it there, or go by it in a line below',
  ],
  // One change in another.
  [
    'change b(id: int) -> bool { delete Order where Order.id == id else stop }\nchange a(id: int) -> bool { do b(id) else stop  let x = do b(id)  if x { stop } }',
    '',
  ],
  [
    'change b(id: int) { delete Order where Order.id == id }\nchange a(id: int) -> bool { do b(id) else stop }',
    '4:29: `b` does not say whether it changed anything, as `-> bool` would: `else stop` has nothing to stop for',
  ],
  [
    'change b(id: int) { delete Order where Order.id == id }\nchange a(id: int) { b(id) }',
    '4:21: what is called for what it does is called with `do`: `do b(…)`, and what one answers that does nothing has a name, `let x = b(…)`, or is held to in a test',
  ],
  ['query a(id: int) -> [Order] { where total == id + 1 }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where Order.total > 1  sort id }', /`id` is a column of Order and what is passed in as well/],
  ['query a(n: int) -> [Order] { where Order.id == Order.id }', /this holds `id` to itself/],
  ['query a(n: int) -> [Order] { where id == id }', /this holds `id` to itself/],
  [
    'change a(total: int) { update Order { total = total + 1 } where Order.id == 1 }',
    /`total` is a column of Order and what is passed in as well/,
  ],
  [
    'change a(id: int) { update Order { total = total } where Order.id == id }',
    /`total` becomes what it is already: nothing passed in here is called `total`/,
  ],
  [
    'query a(id: int) -> [Order] { where Customer.id == id }',
    /the rows here are of Order: `Customer.id` is reached by the column that points there/,
  ],
  ['query a() -> Order { limit 1 }', '3:7: there may be no such row, so this answers with `Order?`'],
  ['query a() -> [Order] { where totl > 1 }', '3:30: there is no `totl` here; did you mean total?'],
  // One that points at nobody has nothing in any column there, and is left out.
  ['query a() -> [Order] { where payer.name == "x" }', ''],
  ['query a() -> [Order] { where payer?.name == "x" }', ''],
  ['query a() -> [Order] { where (payer?.name ?? "") == "x" }', ''],
  [
    'query a(total: int) -> [Order] { where total < total }',
    '3:40: `total` is a column of Order and what is passed in as well: say `$total` for what is passed in, and `total` is the column',
  ],
  ['query a() -> int { count }', '3:7: `a` does not say what it asks: add `from` and a table'],
  [
    'type S { id: int  size: int }\nquery a() -> [S] { from Order }',
    '4:7: S has `size`, and Order has nothing of that name: work it out with `let size = …`',
  ],
  ['type S { note: text }\nquery a() -> [S] { from Order }', '4:7: `note` is text? in Order, and S wants text'],
  ['change a() { add Order { total = 1 } }', '3:14: a new Order needs `customer`'],
  ['change a() { add Order { customer = 1  totl = 1 } }', '3:40: Order has no column `totl`; did you mean total?'],
  [
    'change a() { update Order { total = 1 } }',
    '3:41: expected `where` here, and there is `}`: it goes `update table {…} where test [else stop]`',
  ],
  ['fn b(n: int) -> int = n\nquery a() -> [Order] { where b(total) > 1 }', ''],
  ['table A { b: B }\ntable B { a: A }', '3:7: A and B point at each other, so neither can be made first'],
  ['query prepare() -> [Order] { limit 1 }', '3:7: `prepare` is what brings a database up to the model'],
];

test('models', () => {
  for (const [source, wants] of MODEL) {
    const is = say('bad.model.bs', SHOP + source);
    if (wants instanceof RegExp) assert.match(is, wants, source);
    else assert.equal(is, wants, source);
  }
  assert.match(say('bad.model.bs', 'table A { bs: [B] }\ntable B { x: int }'), /B has no column that points at a A/);
  assert.match(
    say('bad.model.bs', 'table A { bs: [B] }\ntable B { x: A  y: A }'),
    /B points at a A in 2 columns, so say which: `bs: \[B\] by …`/,
  );
});

const HEAD = 'import "ok.model.bs"\n';
// What is done with a request that asks for an id, and the same where people sign in.
const from = (body, by = 'post "/" (id: int)') => `${HEAD}${by} {\n  ${body}\n}`;
const IN = `${HEAD}signin me from order at "/in"\nform "/in" "In" (id: int) for anyone -> In { go "/" }\n`.replace(
  '\n',
  '\nimport "in.page.bs"\n',
);
const by = (body, from = 'post "/" (id: int) for me') => `${IN}${from} {\n  ${body}\n}`;
const api = (call) => `${HEAD}api "/a" {\n  ${call}\n}`;
// One where there is something with a secret in it, and one that knows a password.
const kept = (body, from) =>
  by(body, from).replace('signin me', 'type Kept { id: int  key: secret }\nuse kept(id: int) -> Kept from "x.kept"\nsignin me');
const ROUTE = [
  [api('kue "/q" -> 1'), '3:3: there is no `kue`: it is one of get post put patch delete'],
  [api('put "/{id}" (id: int) -> id'), ''],
  [api('delete "/{id}" (id: int) -> do pay(id)'), ''],
  [api('delete "/{id}" (id: int) -> do forget(id)'), ''],
  [api('delete "/{id}" (id: int) -> do forget(id) status 200'), '3:52: this answers with nothing, which is always 204'],
  // Whatever changes something is said to be done, wherever its answer goes.
  [api('delete "/{id}" (id: int) -> pay(id)'), '3:31: `pay` changes something: `do pay(…)`'],
  [api('delete "/{id}" (id: int) -> forget(id)'), '3:31: `forget` changes something: `do forget(…)`'],
  [from('let n = pay(id)  go "/"'), '3:11: `pay` changes something: `do pay(…)`'],
  [from('if pay(id) { go "/x" }  go "/"'), '3:6: `pay` changes something: `do pay(…)`'],
  [from('do pay(pay(id) ? 1 : 2)  go "/"'), '3:10: `pay` changes something: `do pay(…)`'],
  [from('do pay(do pay(id) ? 1 : 2)  go "/"'), ''],
  [from('do order(id)  go "/"'), '3:6: `do` is for what changes something, and `order` changes nothing'],
  [from('let n = do order(id)  go "/"'), '3:14: `do` is for what changes something, and `order` changes nothing'],
  [from('do len("x")  go "/"'), '3:6: `do` is for what changes something, and `len` changes nothing'],
  [from('do id  go "/"'), '3:6: there is no function `id`'],
  [from('let x = do id + 1  go "/"'), '3:14: there is no function `id`'],
  [from('let x = do forget(id)  go "/"'), '3:11: `forget` answers with nothing, and a value is wanted here'],
  [api('get "/{id}" (id: int) -> do pay(id)'), '3:31: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [
    api('get "/{id}" (id: int) { let n = do pay(id)  reply n }'),
    '3:38: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [
    api('get "/{id}" (id: int) { if do pay(id) { reply 1 }  missing }'),
    '3:33: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [api('get "/{id}" (idd: int) -> 1'), '3:3: `id` is in the address, so say what it is: `(id: int)`'],
  // Something a person says may be called a message.
  [api('get "/" (message: text) -> message'), ''],
  [api('get "/" (typed: text) -> 1'), '3:3: `typed` is already something here, so what is asked goes by another name'],
  [from('check idd: id > 0 else "x"  reply 1'), '3:9: what is asked has no `idd`; did you mean id?'],
  [from('check id: id else "x"  reply 1'), '3:13: a condition is a bool or a value that may be missing, and this is int, which is never missing here'],
  [from('check id: id > 0 else id  reply 1'), '3:25: expected text here, and this is int'],
  [from('do forget(id)  check id: id > 0 else "x"  reply 1'), ''],
  [from('check id: do pay(id) else "x"  reply 1'), ''],
  // What the rest needs, by a name or as it holds.
  [from('given found = order(id)  reply found.total'), ''],
  [from('given order(id)  reply 1'), ''],
  [from('given id > 0  reply 1'), ''],
  [from('given found = id  reply found'), ''],
  [
    from('given found = id > 0  reply 1'),
    '3:17: with a name, `given` asks whether this is there, and a bool always is: `given …` with no name asks whether it holds',
  ],
  [from('given id  reply 1'), '3:9: a condition is a bool or a value that may be missing, and this is int, which is never missing here'],
  [from('filter id > 0  reply 1'), '3:3: there is no `filter` here: write `given total > 0`: when it does not hold it is not found'],
  [
    from('let x = 1'),
    '2:1: this may end without an answer: a page shows one, `-> Orders orders=orders()`, or ends with `go` or `missing`, and a call of an `api` ends with `reply total` or `created id`',
  ],
  [
    from('if id > 1 { reply 1 }'),
    '2:1: this may end without an answer: a page shows one, `-> Orders orders=orders()`, or ends with `go` or `missing`, and a call of an `api` ends with `reply total` or `created id`',
  ],
  [from('each x in id { }  go "/"'), '3:13: `each` goes through a list, and this is int'],
  [from('to queue "z" with id after "soon"  go "/"'), '3:31: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [from('to kew "z" with id  go "/"'), '3:6: nothing is sent to `kew`: it is one of queue topic files http kafka sqs'],
  [from('to queue "z"  go "/"'), '3:6: say what is sent: `to queue … with …`'],
  // What is a flow's is not asked for over the web.
  [
    from('once by id for 7d  go "/"'),
    '3:3: there is no `once` here: that is for a flow: send it `to` a `queue`, and have a `flow` take it from there',
  ],
  [
    from('retry 3 after 1s  go "/"'),
    '3:3: there is no `retry` here: that is for a flow: send it `to` a `queue`, and have a `flow` take it from there',
  ],
  [
    by('go "/"', 'post "/" (id: int)'),
    '5:1: nothing says who this is for: `for anyone`, `for me`, or `for` whoever something holds of, as `for me.…`',
  ],
  [by('reply me.totl'), '6:12: Order has no `totl`; did you mean total?'],
  [by('reply me.total', 'post "/" (id: int) for anyone'), '6:9: `me` may be missing: read it inside `if`, or as `?.total`'],
  [by('reply 1', 'post "/" (id: int) for id > 0'), '5:24: there is no `id` here'],
  [by('reply 1', 'post "/" (id: int) for me.total'), '5:24: `for` takes `anyone`, `me`, or what has to hold, and this is int'],
  [`${IN}page "/x" "X" for me { signin 1 } -> In`, '5:24: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [
    by('signout now  reply 1'),
    '6:11: `now` is not a word here (check, allow, let, given, if, choose, each, do, to, log, signin, signout, reply, created, missing, go)',
  ],
  [by('go "/"').replace('for anyone', 'for me'), '4:31: whoever is not signed in is sent here, so it is for `anyone`'],
  [by('go "/"').replace('at "/in"', 'at "/inn"'), '3:26: no page here is at "/inn", to sign in on'],
  [by('go "/"').replace('from order', 'from all_orders'), '3:16: there is no query `all_orders`'],
  [by('go "/"').replace('from order', 'from pay'), '3:16: `pay` has to answer who has an id, as `query pay(id: int) -> Person?`'],
  [
    from('signin 1  go "/"'),
    '3:3: nothing says who signs in here: `signin me from person find by_email at "/sign-in" out "/sign-out" then "/"`, once in an app',
  ],
  [
    from('go "/"', 'post "/" for me'),
    '2:1: nothing says who signs in here: `signin me from person find by_email at "/sign-in" out "/sign-out" then "/"`, once in an app',
  ],
  [kept('reply kept(1)'), '8:9: `Kept.key` is a secret, and would be sent with this: send a type that has the rest'],
  [kept('reply kept(1).key'), '8:9: a secret is not for sending'],
  [kept('to queue "q" with kept(1)  reply 1'), '8:21: `Kept.key` is a secret, and would be sent with this: send a type that has the rest'],
  [kept('log "{kept(1).key}"  reply 1'), '8:9: a text holds a text or a number, and this is secret'],
  [kept('reply kept(1).key == secret("x")'), '8:9: only texts, numbers and bools are compared, and this is secret'],
  [kept('reply len(kept(1).key)'), '8:9: `len` counts a list, or the characters of a text, and this is secret'],
  [
    kept('reply 1', 'post "/x" (it: Kept) for me'),
    '7:1: a secret does not come from outside, and `Kept.key` is one: ask for a text, and keep `secret(…)` of it',
  ],
  [
    kept('reply matches("x", kept(1).key)'),
    '8:9: `matches` tells whether a password is right, so say first how often one may try: `allow 10 per 15m by email on password`',
  ],
  [kept('allow 3 per 1h by id on id  reply matches("x", kept(1).key)'), ''],
  [by('allow 3 per 1h by me.id on id  allow 1 per 1m by id on id else "Later."  reply 1'), ''],
  [from('allow 3 per 1h by id on id  reply 1'), ''],
  [from('allow 3 per 1h on id  reply 1'), ''],
  [from('allow 3 per 1h by ip on id  reply 1'), "3:21: where a request comes from is not known here, as in front of most apps it is a proxy's address: `by` what they say, such as an `email` or a `code`, or by nothing, which holds all of them together"],
  [by('allow 3 per 1h by id on it  reply 1'), '6:27: what is asked has no `it`; did you mean id?'],
  [by('allow 3 per 1h by me on id  reply 1'), '6:21: one is known by a text or an int, and this is Order'],
  [by('allow 0 per 1h by id on id  reply 1'), '6:9: how often is a number, from 1'],
  [by('allow 3 per "soon" by id on id  reply 1'), '6:16: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [
    by('let x = 1  allow 3 per 1h by id on id  reply 1'),
    '6:14: `allow` is said first, before what it is about: only `for` and `given` stand before it',
  ],
  [`${IN}api "/a" for me { get "/x" (id: int) { allow 3 per 1h by id on id  reply 1 } }`, ''],
  // A page may be elsewhere, needs what it is given, and has the one style of the app.
  [`${IN}page "/x" "X" (id: int) for anyone given it = order(id) { if it.total == 0 { go "/" } } -> In`, ''],
  [`${IN}page "/x" "X" for anyone given 1 + 1 -> In`, '5:32: a condition is a bool or a value that may be missing, and this is int, which is never missing here'],
  [`${IN}page "/x" "X" for anyone -> Inn`, '5:29: there is no component `Inn`; did you mean In?'],
  [
    `${IN}form "/x" "X" (id: int) for anyone -> Bare { go "/" }`,
    '5:39: when something is wrong `Bare` is shown again, with what was typed and what is wrong with it: have it take `typed: fields, wrong: fields`, and draw `typed.id` and `wrong.id`',
  ],
  [`${IN}style "/a.css"\nstyle "/b.css"`, '5:1: every page of an app has the same `style`, and these files say two: /a.css and /b.css'],
];

test('routes', () => {
  writeFileSync(
    join(dir, 'ok.model.bs'),
    `${SHOP}change pay(which: int) -> bool { update Order { total = 0 } where id == which }\nchange forget(which: int) { delete Order where id == which }\nquery order(which: int) -> Order? { from Order  where id == which }`,
  );
  writeFileSync(
    join(dir, 'in.page.bs'),
    'component In(typed: fields, wrong: fields) { p { = wrong.id ?? "in" } }\ncomponent Bare() { p { "in" } }\n',
  );
  assert.deepEqual(
    ROUTE.map(([source]) => say('bad.route.bs', source)),
    ROUTE.map(([, wants]) => wants),
  );
});
