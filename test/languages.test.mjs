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
  ['rules a(n: int) -> text {\n  when n > 1 -> "x"\n}', '1:7: `a` has no answer when `n` is 0: end it with `else`'],
  [
    'rules a(n: int) -> text {\n  when n -> "x"\n  else -> "y"\n}',
    '2:8: a condition is a bool or a value that may be missing, and this is int, which is never missing here',
  ],
  ['rules a(n: int) -> text {\n  else -> "y"\n  when n > 1 -> "x"\n}', '3:3: nothing is reached after `else`'],
  ['rules a(n: int) -> text all {\n  when n > 1 -> "x"\n}', '1:7: `all` answers with a list: write `-> [text] all`'],
  ['rules a(n: int) -> [text] all {\n  else -> "x"\n}', '2:3: `all` answers with an empty list when nothing holds, so it takes no `else`'],
  [
    'rules a(n: int) -> text frist {\n  else -> "x"\n}',
    '1:25: expected `{` here, and there is `frist`: it goes `rules name(…) -> result [all] [sum] {…}`',
  ],
  ['rules a(n: int) -> int {\n  let n = 1\n  else -> n\n}', '2:7: `n` is already something here'],
  ['rules a(n: int) -> int {\n  else -> 1\n  let m = 1\n}', '3:3: nothing is reached after `else`'],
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
    'rules a(due: date) -> int {\n  | < date("2026-12-24") | 2\n  | > date("2026-12-24") | 3\n}',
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
  ['rules a(n: int) -> int {\n}', '1:7: `a` says nothing yet: `when … -> …` and `else -> …` last, or rows, `| > 100 | "IN" | 5`'],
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
    'table T { state: "new" | "done" = "new"  left: int }\nchange a(to: text) { update T { state = $to } where id == 1 }',
    '4:41: expected "new" | "done" here, and this may be any text: say what it is one of where it comes from, as `"new" | "done"` and not `text`',
  ],
  [
    'table T { state: "new" | "done" = "new"  left: int }\nchange a(done: bool) { update T { state = $done ? "done" : "nwe" } where id == 1 }',
    '4:61: "nwe" is none of "new" | "done"; did you mean new?',
  ],
  ['table T { state: "new" | "done" = "new"  left: int }\ntype A { x: T.stat }', '4:13: `T` has no `stat`; did you mean state?'],
  [
    'table T { state: "new" | "done" = "new"  left: int }\ntype A { x: B.y }\ntype B { y: A.x }',
    '4:13: `B.y` goes round: it is said to be what it is itself',
  ],
  // What is passed in may be called what a column is, where no one could take the one for the other.
  ['query a(id: int) -> [Order] { where id == $id  sort total desc }', ''],
  ['query a(id: int, total: int) -> [Order] { where $id == id && total >= $total }', ''],
  [
    'query a(id: int) -> [Order] { where Order.id == $id }',
    /what each Order has goes by its name alone here: `id`. What is passed in has a `\$`/,
  ],
  ['change a(id: int, total: int) { update Order { total = total - ($total + 1) * 2 } where id == $id }', ''],
  [
    'table L { back: date?  n: int }\nchange a(id: int) { update L { back = none } where id == $id && back != none }\nquery b() -> [L] { where back == none }',
    '',
  ],
  ['table L { back: date?  n: int }\nchange a(id: int, d: date) { update L { back = n > 1 ? none : $d } where id == $id }', ''],
  ['change a(id: int) { update Order { total = none } where id == $id }', /this is int, which is never missing/],
  // Which is which is said with a `$`, and one that is misspelt is told as itself.
  ['query a(total: int) -> [Order] { where total >= $total  sort $total }', ''],
  ['query a(total: int) -> [Order] { where $total >= $totle }', /there is no `\$totle` here; did you mean \$total\?/],
  ['query a(total: int?) -> [Order] { where total == $total if total }', /asks whether something was passed in: `if \$total`/],
  ['query a($total: int) -> [Order] { from Order }', /a name has no `\$`/],
  [
    'change a(id: int, cap: int) { update Order { total = 1 } where id == $id && total < cap }',
    /what stands around it, or is passed in, is `\$cap`/,
  ],
  // What was worked out of each row is asked of those a group counts.
  [
    'type S { of: text  many: int }\nquery a() -> [S] { from Customer  let bought = count(orders)  group of = name  let many = count(where bought > 0) }',
    '',
  ],
  // What is held to something is there from then on, and what is held to be another may still be missing.
  [
    'table L { back: date?  n: int }\ntype M { month: date  n: int }\nquery a(d: date) -> [M] { from L  where back >= $d  group month = month_start(back)  let n = count() }',
    '',
  ],
  [
    'table L { back: date?  n: int }\ntype M { month: date  n: int }\nquery a(d: date) -> [M] { from L  where back != $d  group month = month_start(back)  let n = count() }',
    /expected date here, and this is date\?/,
  ],
  ['query a() -> [Order] { from Order  sort total  where total > 1 }', /`where` stands before `sort`/],
  ['query a(id: int) -> [Order] { from Order  where customer.id == $id && id != $id }', ''],
  ['query a(n: int) -> [Order] { where id == $n && total > 1 }', ''],
  ['change a(id: int, note: text, total: int) -> bool { update Order { note = $note, total = $total } where id == $id }', ''],
  ['change a(name: text) -> int { add Customer { name = $name } }', ''],
  ['change a(id: int) { delete Order where id == $id }', ''],
  ['query a(id: int) -> [Order] { where id == $id }', ''],
  ['query a(id: int) -> [Order] { where id != $id }', ''],
  ['query a(id: int, total: int) -> [Order] { where id == $id && $total > $totl }', /there is no `\$totl` here; did you mean \$total\?/],
  ['query a(id: int) -> [Order] { where id > $id }', ''],
  ['query a(customer: int?) -> [Order] { where customer.id == $customer if $customer }', ''],
  ['query a(id: int) -> [Order] { where total == $id }', ''],
  ['query a(id: int) -> [Order] { where id == $id + 1 }', ''],
  ['query a(id: int) -> [Order] { where customer.id == $id }', ''],
  // Several to group by are told apart by a space, as all else on a line is, or by a comma.
  [
    'type S { day: text  who: text  n: int }\nquery a() -> [S] { from Order  group day = note ?? ""  who = customer.name  let n = count()  sort n desc }',
    '',
  ],
  ['type S { note: text?  total: int  n: int }\nquery a() -> [S] { from Order  group note, total  let n = count() }', ''],
  // What a `let` works out is there for the lines after it, in the answer or not.
  [
    'type S { id: int  half: number }\nquery a() -> [S] { from Order  let twice = total * 2  let half = twice / 4  where twice > 3  sort twice desc }',
    '',
  ],
  [
    'type S { id: int }\nquery a() -> [S] { from Order  let twice = total * 2 }',
    '4:44: S has no `twice`: add it there, or go by it in a line below',
  ],
  // One change in another.
  [
    'change b(id: int) -> bool { delete Order where id == $id else rollback }\nchange a(id: int) -> bool { do b(id) else rollback  let x = do b(id)  require !x }',
    '',
  ],
  [
    'change b(id: int) { delete Order where id == $id }\nchange a(id: int) -> bool { do b(id) else rollback }',
    '4:29: `b` does not say whether it changed anything, as `-> bool` would: `else rollback` has nothing to stop for',
  ],
  [
    'change b(id: int) { delete Order where id == $id }\nchange a(id: int) { b(id) }',
    '4:21: what is called for what it does is called with `do`: `do b(…)`, and what one answers that does nothing is asked for where it is used, or given a name, `let x = b(…)`',
  ],
  ['query a(n: int) -> [Order] { where id == id }', /this holds `id` to itself/],
  [
    'change a(id: int) { update Order { total = total } where id == $id }',
    /`total` becomes what it is already: nothing passed in here is called `total`/,
  ],
  [
    'query a(id: int) -> [Order] { where Customer.id == $id }',
    /the rows here are of Order: `Customer.id` is reached by the column that points there/,
  ],
  ['query a() -> Order { limit 1 }', '3:7: there may be no such row, so this answers with `Order?`'],
  ['query a() -> [Order] { where totl > 1 }', '3:30: there is no `totl` here; did you mean total?'],
  // One that points at nobody has nothing in any column there, and is left out.
  ['query a() -> [Order] { where payer.name == "x" }', ''],
  ['query a() -> [Order] { where payer?.name == "x" }', ''],
  ['query a() -> [Order] { where (payer?.name ?? "") == "x" }', ''],
  ['query a() -> int { count() }', '3:7: `a` does not say what it asks: add `from` and a table'],
  [
    'type S { id: int  size: int }\nquery a() -> [S] { from Order }',
    '4:7: S has `size`, and Order has nothing of that name: work it out with `let size = …`',
  ],
  ['type S { note: text }\nquery a() -> [S] { from Order }', '4:7: `note` is text? in Order, and S wants text'],
  ['change a() { add Order { total = 1 } }', '3:14: a new Order needs `customer`'],
  ['change a() { add Order { customer = 1  totl = 1 } }', '3:40: Order has no column `totl`; did you mean total?'],
  [
    'change a() { update Order { total = 1 } }',
    '3:41: expected `where` here, and there is `}`: it goes `update table {…} where test [else rollback]`',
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
const IN = `${HEAD}auth me = order { login "/in" }\nform "/in" "In" (id: int) public -> In { redirect "/" }\n`.replace(
  '\n',
  '\nimport "in.html.bs"\n',
);
const by = (body, from = 'post "/" (id: int) auth') => `${IN}${from} {\n  ${body}\n}`;
const api = (call) => `${HEAD}api "/a" {\n  ${call}\n}`;
// One where there is something with a secret in it, and one that knows a password.
const kept = (body, from) =>
  by(body, from).replace('auth me', 'type Kept { id: int  key: secret }\nuse kept(id: int) -> Kept from "x.kept"\nauth me');
const ROUTE = [
  [api('kue "/q" -> 1'), '3:3: there is no `kue`: it is one of get post put patch delete'],
  [api('put "/{id: int}" -> id'), ''],
  [api('delete "/{id: int}" -> do pay(id)'), ''],
  [api('delete "/{id: int}" -> do forget(id)'), ''],
  [api('delete "/{id: int}" -> do forget(id) status 200'), '3:47: this answers with nothing, which is always 204'],
  // Whatever changes something is said to be done, wherever its answer goes.
  [api('delete "/{id: int}" -> pay(id)'), '3:26: `pay` changes something: `do pay(…)`'],
  [api('delete "/{id: int}" -> forget(id)'), '3:26: `forget` changes something: `do forget(…)`'],
  [from('let n = pay(id)  redirect "/"'), '3:11: `pay` changes something: `do pay(…)`'],
  [from('if pay(id) { redirect "/x" }  redirect "/"'), '3:6: `pay` changes something: `do pay(…)`'],
  [from('do pay(pay(id) ? 1 : 2)  redirect "/"'), '3:10: `pay` changes something: `do pay(…)`'],
  [
    from('do pay(do pay(id) ? 1 : 2)  redirect "/"'),
    '3:6: `pay` may not be done, and nothing here asks whether it was: `check name: do pay(…) else "…"` says so where `name` was asked for, and `require do pay(…)` answers that there is no such thing. Where that is all the same, `let done = do pay(…)`',
  ],
  [from('let done = do pay(do pay(id) ? 1 : 2)  redirect "/"'), ''],
  [from('require do pay(id)  redirect "/"'), ''],
  [from('do order(id)  redirect "/"'), '3:6: `do` is for what changes something, and `order` changes nothing'],
  [from('let n = do order(id)  redirect "/"'), '3:14: `do` is for what changes something, and `order` changes nothing'],
  [from('do len("x")  redirect "/"'), '3:6: `do` is for what changes something, and `len` changes nothing'],
  [from('do id  redirect "/"'), '3:6: there is no function `id`'],
  [from('let x = do id + 1  redirect "/"'), '3:14: there is no function `id`'],
  [from('let x = do forget(id)  redirect "/"'), '3:11: `forget` answers with nothing, and a value is wanted here'],
  [api('get "/{id: int}" -> do pay(id)'), '3:26: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [
    api('get "/{id: int}" { let n = do pay(id)  reply n }'),
    '3:33: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [
    api('get "/{id: int}" { if do pay(id) { reply 1 }  not_found }'),
    '3:28: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [api('get "/{id}" (idd: int) -> 1'), ''],
  // Something a person says may be called a message.
  [api('get "/" (message: text) -> message'), ''],
  [api('get "/" (typed: text) -> typed'), ''],
  [from('check idd: id > 0 else "x"  reply 1'), '3:9: what is asked has no `idd`; did you mean id?'],
  [
    from('check id: id else "x"  reply 1'),
    '3:13: a condition is a bool or a value that may be missing, and this is int, which is never missing here',
  ],
  [from('check id: id > 0 else id  reply 1'), '3:25: expected text here, and this is int'],
  [from('do forget(id)  check id: id > 0 else "x"  reply 1'), ''],
  [from('check id: do pay(id) else "x"  reply 1'), ''],
  // What the rest needs, by a name or as it holds.
  [from('require found = order(id)  reply found.total'), ''],
  [from('require order(id)  reply 1'), ''],
  [from('require id > 0  reply 1'), ''],
  [from('require found = id  reply found'), ''],
  [
    from('require found = id > 0  reply 1'),
    '3:19: with a name, `require` asks whether this is there, and a bool always is: `require …` with no name asks whether it holds',
  ],
  [from('require id  reply 1'), '3:11: a condition is a bool or a value that may be missing, and this is int, which is never missing here'],
  [from('filter id > 0  reply 1'), '3:3: there is no `filter` here: write `require total > 0`: when it does not hold it is not found'],
  [
    from('let x = 1'),
    '2:1: this may end without an answer: a page shows one, `-> Orders orders=orders()`, or ends with `redirect` or `not_found`, and a call of an `api` that replies in one case does so in each, `reply total` or `created id`',
  ],
  [
    from('if id > 1 { reply 1 }'),
    '2:1: this may end without an answer: a page shows one, `-> Orders orders=orders()`, or ends with `redirect` or `not_found`, and a call of an `api` that replies in one case does so in each, `reply total` or `created id`',
  ],
  [from('each x in id { }  redirect "/"'), '3:13: `each` goes through a list, and this is int'],
  [from('to queue "z" with id after "soon"  redirect "/"'), '3:31: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [from('to kew "z" with id  redirect "/"'), '3:6: nothing is sent to `kew`: it is one of queue topic files http kafka sqs'],
  [from('to queue "z"  redirect "/"'), '3:6: say what is sent: `to queue … with …`'],
  // What is a flow's is not asked for over the web.
  [
    from('once by id for 7d  redirect "/"'),
    '3:3: there is no `once` here: that is for a flow: send it `to` a `queue`, and have a `flow` take it from there',
  ],
  [
    from('retry 3 after 1s  redirect "/"'),
    '3:3: there is no `retry` here: that is for a flow: send it `to` a `queue`, and have a `flow` take it from there',
  ],
  [
    by('redirect "/"', 'post "/" (id: int)'),
    '5:1: nothing says who this is for: `public`, `auth` for whoever has signed in, or `allow me.…` for those of them that something holds of',
  ],
  [by('reply me.totl'), '6:12: Order has no `totl`; did you mean total?'],
  [by('reply me.total', 'post "/" (id: int) public'), '6:9: `me` may be missing: read it inside `if`, or as `?.total`'],
  [by('reply 1', 'post "/" (id: int) allow idd > 0'), '5:26: there is no `idd` here; did you mean id?'],
  [by('reply 1', 'post "/" (id: int) allow me.total'), '5:26: `allow` takes what has to hold, and this is int'],
  [
    `${IN}page "/x" "X" auth { let id = 1 } -> In`,
    '5:20: a page has no block: what it needs stands on its line, `page "/year" "A year" auth let y = year(today()) -> Year y=y`, `redirect "/" if me != none` as well',
  ],
  [`${IN}api "/x" auth { get { login 1 } }`, '5:23: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [
    by('logout now  reply 1'),
    '6:10: `now` is not a word here (check, limit, let, require, allow, if, each, do, to, log, login, logout, reply, created, not_found, redirect)',
  ],
  [by('redirect "/"').replace('public', 'auth'), '4:27: whoever is not signed in is sent here, so it is `public`'],
  [by('redirect "/"').replace('login "/in"', 'login "/inn"'), '3:26: no page here is at "/inn", to sign in on'],
  [by('redirect "/"').replace('= order', '= all_orders'), '3:11: there is no query `all_orders`'],
  [by('redirect "/"').replace('= order', '= pay'), '3:11: `pay` has to answer who has an id, as `query pay(id: int) -> Person?`'],
  [
    from('login 1  redirect "/"'),
    '3:3: nothing says who signs in here: `auth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/" }`, once in an app',
  ],
  [
    from('redirect "/"', 'post "/" auth'),
    '2:10: nothing says who signs in here: `auth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/" }`, once in an app',
  ],
  [kept('reply kept(1)'), '8:9: `Kept.key` is a secret, and would be sent with this: send a type that has the rest'],
  [kept('reply kept(1).key'), '8:9: a secret is not for sending'],
  [kept('to queue "q" with kept(1)  reply 1'), '8:21: `Kept.key` is a secret, and would be sent with this: send a type that has the rest'],
  [kept('log "{kept(1).key}"  reply 1'), '8:9: a text holds a text or a number, and this is secret'],
  [kept('reply kept(1).key == hash("x")'), '8:9: only texts, numbers and bools are compared, and this is secret'],
  [kept('reply len(kept(1).key)'), '8:9: `len` is how many characters a text has, and this is secret'],
  [
    kept('reply 1', 'post "/x" (it: Kept) auth'),
    '7:1: a secret does not come from outside, and `Kept.key` is one: ask for a text, and keep `hash(…)` of it',
  ],
  [
    kept('reply matches("x", kept(1).key)'),
    '8:9: `matches` tells whether a password is right, so say first how often one may try: `limit 10 per 15m by email`',
  ],
  [kept('limit 3 per 1h by id  reply matches("x", kept(1).key)'), ''],
  [by('limit 3 per 1h by me.id on id  limit 1 per 1m by id else "Later."  reply 1'), ''],
  [from('limit 3 per 1h by id  reply 1'), ''],
  [from('limit 3 per 1h on id  reply 1'), ''],
  [
    from('limit 3 per 1h by ip on id  reply 1'),
    "3:21: where a request comes from is not known here, as in front of most apps it is a proxy's address: `by` what they say, such as an `email` or a `code`, or by nothing, which holds all of them together",
  ],
  [by('limit 3 per 1h by id on it  reply 1'), '6:27: what is asked has no `it`; did you mean id?'],
  [by('limit 3 per 1h by me on id  reply 1'), '6:21: one is known by a text or an int, and this is Order'],
  [by('limit 0 per 1h by id  reply 1'), '6:9: how often is a number, from 1'],
  [by('limit 3 per "soon" by id  reply 1'), '6:16: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [
    by('let x = 1  limit 3 per 1h by id  reply 1'),
    '6:14: `limit` is said first, before what it is about: only who may and `require` stand before it',
  ],
  [`${IN}api "/a" auth { get "/x" (id: int) { limit 3 per 1h by id  reply 1 } }`, ''],
  // A page may be elsewhere, needs what it is given, and has the one style of the app.
  [`${IN}page "/x" "X" (id: int) public require it = order(id) redirect "/" if it.total == 0 -> In`, ''],
  [`${IN}page "/x" "X" public let id = 1 redirect "/y" if me != none -> In`, ''],
  [
    `${IN}page "/x" "X" public require 1 + 1 -> In`,
    '5:30: a condition is a bool or a value that may be missing, and this is int, which is never missing here',
  ],
  [`${IN}page "/x" "X" public -> Inn`, '5:25: there is no page component `Inn`; did you mean In?'],
  [
    `${IN}form "/x" "X" (id: int) public -> Bare { redirect "/" }`,
    '5:35: when something is wrong `Bare` is shown again, with what was typed and what is wrong with it: have it take `values: fields, errors: fields`, and draw `values.id` and `errors.id`',
  ],
  [
    'get "/a" (photo: image) public -> photo.name',
    '1:1: there is no `get` here: data for other programs goes in an `api`: `api "/v1" { get "/orders" -> orders() }`',
  ],
  ['page "/a" "A" (photo: image) public -> In', '1:1: `photo` is a file, and a `get` brings none: ask for it with a `post` or a `form`'],
  ['post "/a" (photo: image) public { reply photo }', '1:41: `image` stays here, and is not for sending'],
  [
    'type T { a: file }\npost "/a" (photo: file) public { reply T { a = photo } }',
    '2:40: a file is not for sending: `do store(photo, "photos")` keeps it and says what it is called there, which can be sent',
  ],
  [
    'type T { a: file }\npost "/a" (t: T) public { reply 1 }',
    '2:1: a file is asked for by itself, `(photo: image)`, and is no part of a type that is',
  ],
  ['post "/a" (photo: file) public { reply photo.length }', '1:46: `file` has no `length`'],
  ['post "/a" (photo: file) public { reply do store(resize(photo, 80), "in") }', '1:56: expected image here, and this is file'],
  ['post "/a" (photo: image) public { reply store(photo, "in") }', '1:41: `store` changes something: `do store(…)`'],
  [
    'post "/a" (photo: image, to: text) public { reply do store(photo, "in/{to}") }',
    '1:67: the folder is written out, as `store(photo, "photos")`, with nothing in it but an id: `"photos/{it.id}"`',
  ],
  [
    'use seen(x: image) -> int from "a.seen"\npost "/a" (photo: file) public { reply seen(photo) }',
    '2:45: expected image here, and this is file',
  ],
  [
    'post "/a/{id: int}" (photo: file, more: [image]) public { each x in more { let n = do store(x, "in/{id}") } reply do store(photo, "in") }',
    '',
  ],
  [
    `${IN}form "/x" "X" (id: image) public -> Again { redirect "/" }`,
    '5:37: `Again` draws `values.id`, and that is a file, which has to be chosen again: `errors.id` says what is wrong with it',
  ],
  [`${IN}style "/a.css"\nstyle "/b.css"`, '5:1: every page of an app has the same `style`, and these files say two: /a.css and /b.css'],
];

test('routes', () => {
  writeFileSync(
    join(dir, 'ok.model.bs'),
    `${SHOP}change pay(which: int) -> bool { update Order { total = 0 } where id == $which }\nchange forget(which: int) { delete Order where id == $which }\nquery order(which: int) -> Order? { from Order  where id == $which }`,
  );
  writeFileSync(
    join(dir, 'in.html.bs'),
    'component In(values: fields, errors: fields) { p { = errors.id ?? "in" } }\ncomponent Again(values: fields, errors: fields) { p { = values.id ?? errors.id ?? "in" } }\ncomponent Bare { p { "in" } }\n',
  );
  assert.deepEqual(
    ROUTE.map(([source]) => say('bad.route.bs', source)),
    ROUTE.map(([, wants]) => wants),
  );
});
