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
  const { stderr } = spawnSync(bs, ['check', file], { encoding: 'utf8' });
  return stderr.split('\n')[0].replace(`${file}:`, '');
};

const RULES = [
  ['rules a(n: int) -> text {\n  when n > 1 then "x"\n}', '1:7: `a` has no answer when no rule holds: end it with `otherwise`'],
  [
    'rules a(n: int) -> text {\n  when n then "x"\n  otherwise "y"\n}',
    '2:8: a condition is a bool or a value that may be missing, and this is int',
  ],
  ['rules a(n: int) -> text {\n  otherwise "y"\n  when n > 1 then "x"\n}', '3:3: nothing is reached after `otherwise`'],
  ['rules a(n: int) -> text all {\n  when n > 1 then "x"\n}', '1:7: `all` answers with a list: write `-> [text] all`'],
  [
    'rules a(n: int) -> [text] all {\n  otherwise "x"\n}',
    '2:3: `all` answers with an empty list when nothing holds, so it takes no `otherwise`',
  ],
  [
    'rules a(n: int) -> text frist {\n  otherwise "x"\n}',
    '1:25: expected `{` here, and there is `frist`: it goes `rules name(…) -> result [all] {…}`',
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
  // What is passed in may be called what a column is, where no one could take the one for the other.
  ['query a(id: int) -> [Order] { where Order.id == id  sort Order.total down }', ''],
  ['query a(id: int, total: int) -> [Order] { where id == Order.id && Order.total >= total }', ''],
  ['query a(id: int) -> [Order] { from Order  where Order.customer.id == id && Order.id != id }', ''],
  ['query a(n: int) -> [Order] { where Order.id == n && Order.total > 1 }', ''],
  ['change a(id: int, note: text, total: int) -> bool { update Order { note = note, total = total } where Order.id == id }', ''],
  ['change a(name: text) -> int { add Customer { name = name } }', ''],
  ['change a(id: int) { remove Order where Order.id == id }', ''],
  ['query a(id: int) -> [Order] { where id == id }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where id == 1 }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where total == id }', /`id` is a column of Order and what is passed in as well/],
  ['query a(id: int) -> [Order] { where Order.id == id + 1 }', /`id` is a column of Order and what is passed in as well/],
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
  ['query a() -> [Order] { where payer.name == "x" }', '3:30: `payer` may be missing: read it inside `if`, or as `?.name`'],
  [
    'query a() -> [Order] { where payer?.name == "x" }',
    '3:30: only texts, numbers and bools are compared, and this is text?: say what stands in with `??`',
  ],
  [
    'query a() -> [Order] { where (payer?.name ?? "") == "x" }',
    '3:31: in a query, what may be missing is read inside a condition: `row ? row.name : …`',
  ],
  [
    'query a(total: int) -> [Order] { where total == total }',
    '3:40: `total` is a column of Order and what is passed in as well: the column is `Order.total`, as in `Order.total == total`, or give what is passed in another name',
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
  [
    'fn b(n: int) -> int = n\nquery a() -> [Order] { where b(total) > 1 }',
    '4:30: `b` is worked out in Blood, and what it is given is in the database: ask for the rows, then use it',
  ],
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

const HEAD = 'import "ok.model.bs"\ntype Ask { id: int }\n';
const from = (body, by = 'queue "q" as it: Ask') => `${HEAD}route a {\n  from ${by}\n  ${body}\n}`;
const ASK = 'post "/" as it: Ask';
const IN = `${HEAD.replace('type', 'session me from order to "/in"\ntype')}route in { from get "/in"  for anyone  reply 1 }\n`;
const by = (body, from = ASK) => `${IN}route a {\n  from ${from}\n  ${body}\n}`;
// A route where there is something with a secret in it, and one that knows a password.
const kept = (body, from) =>
  by(body, from).replace('type Ask', 'type Kept { id: int  key: secret }\nuse kept(id: int) -> Kept from "x.kept"\ntype Ask');
const ROUTE = [
  ['route a { log "x" }', '1:7: a route starts with `from`'],
  [
    from('log "x"', 'kue "q" as it: Ask'),
    '4:8: nothing arrives from `kue`: it is one of get post put patch delete files queue topic timer kafka sqs',
  ],
  // What is asked by its own names.
  [from('reply id', 'put "/{id}" (id: int)'), ''],
  [from('reply pay(id)', 'delete "/{id}" (id: int)'), ''],
  [from('reply forget(id)', 'delete "/{id}" (id: int)'), ''],
  [from('reply forget(id) status 200', 'delete "/{id}" (id: int)'), '5:27: this answers with nothing, which is always 204'],
  [from('reply pay(id)', 'get "/{id}" (id: int)'), '5:9: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [from('reply 1', 'get "/{id}" (idd: int)'), '4:12: `id` is in the path, so what is asked has a field `id`'],
  [from('reply 1', 'get "/" (message: text)'), '3:1: `message` is already something here, so what is asked goes by another name'],
  [from('check idd: id > 0 else "x"  reply 1', 'post "/" (id: int)'), '5:9: what is asked has no `idd`; did you mean id?'],
  [from('wrong { reply id }  reply 1', 'post "/" (id: int)'), '5:17: there is no `id` here'],
  [
    from('log "x"', 'queue "q" (id: int)'),
    '4:3: `(…)` is for what a request asks: a message is one thing, as `from queue "q" as it: ItsType`',
  ],
  // What comes twice, and what waits for more.
  [from('once by it.id for 7d'), ''],
  [from('once by it for 7d'), '5:11: one is known by a text or an int, and this is Ask'],
  [from('do forget(1)  once by it.id for 7d'), '5:17: `once` comes before anything is done'],
  [from('once by 1 for 7d  reply 1', ASK), '5:3: `once` is for a message, which may come twice: a request is one of its own'],
  [from('gather by it.id until 5 or 1h as all  log "{len(all)}"'), ''],
  [from('gather until 5 or 1h as all  log "{it.id}"'), '5:38: there is no `it` here'],
  [from('log "x"  gather until 5 or 1h as all'), '5:12: `gather` comes right after `from`: the rest is done with all of them'],
  [from('gather until 5 or 1h as all  reply 1', ASK), '5:3: whoever asked is waiting, so a request is not gathered'],
  [from('gather until 5 or 1h as all', 'timer 1h'), '5:3: a timer brings nothing to gather'],
  [from('log "x"', 'queue "q"'), '4:3: say what arrives, as `from queue "q" as it: ItsType`'],
  [from('do pay(it.id)', 'get "/{id}" as it: Ask'), '5:3: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  // A change that answers is one too, wherever it is asked.
  [
    from('let n = pay(it.id)  reply n', 'get "/{id}" as it: Ask'),
    '5:11: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [
    from('choose { when pay(it.id) { reply 1 } otherwise { missing } }', 'get "/{id}" as it: Ask'),
    '5:17: a `get` changes nothing, as a browser may ask again or ahead: use `post`',
  ],
  [from('let x = 1', 'post "/" as it: Ask'), '3:1: `a` may end without an answer: end it with `answer`, `reply`, `go` or `missing`'],
  [
    from('choose { when it.id > 1 { reply 1 } }', 'get "/" as it: Ask'),
    '3:1: `a` may end without an answer: end it with `answer`, `reply`, `go` or `missing`',
  ],
  [from('reply 1', 'get "/{which}" as it: Ask'), '4:12: `which` is in the path, so what is asked has a field `which`'],
  [from('reply 1'), '5:3: nobody waits for an answer here: `reply` is for a request'],
  [from('do len("x")'), '5:6: `do` is for a change or a task; this has no effect'],
  [from('let x = forget(it.id)'), '5:11: `forget` answers with nothing: `do forget(…)`'],
  [from('each x in it.id { }'), '5:13: `each` goes through a list, and this is int'],
  [from('to queue "z" with it after "soon"'), '5:31: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [from('to kew "z" with it'), '5:6: nothing is sent to `kew`: it is one of queue topic files http kafka sqs'],
  [from('log "x"', 'timer 1h as it: Ask'), '4:20: a timer brings nothing with it'],
  [
    `${from('log "x"')}\nroute b { from queue "q" as it: Ask }`,
    '7:1: `a` takes from queue "q" already, and a message goes to one route: send to a `topic` for each to have it',
  ],
  [from('to queue "z" with Ask { ids = 1 }'), '5:27: Ask has no `ids`; did you mean id?'],
  [from('check id: it.id > 0 else "x"'), '5:3: nobody waits to be told what is wrong: `check` is for a request, and `filter` for the rest'],
  [from('wrong { }'), '5:3: nobody waits to be told what is wrong: `wrong` is for a request'],
  [from('check idd: it.id > 0 else "x"  reply 1', ASK), '5:9: Ask has no `idd`; did you mean id?'],
  [from('check id: it.id else "x"  reply 1', ASK), '5:13: a condition is a bool or a value that may be missing, and this is int'],
  [from('check id: it.id > 0 else it.id  reply 1', ASK), '5:28: expected text here, and this is int'],
  [from('do forget(it.id)  check id: it.id > 0 else "x"  reply 1', ASK), '5:21: a check comes before anything is done'],
  [from('wrong { }  reply 1', ASK), '5:3: `wrong` may end without an answer: end it with `answer`, `reply`, `go` or `missing`'],
  [from('wrong { reply 1 }  wrong { reply 1 }  reply 1', ASK), '5:22: a route has one `wrong`'],
  [from('wrong { do forget(1)  reply 1 }  reply 1', ASK), '5:11: what was sent is not right, so nothing is done with it'],
  [from('wrong { reply typed.idd }  reply 1', ASK), '5:23: Typed_a has no `idd`; did you mean id?'],
  [from('wrong { reply it.id }  reply 1', ASK), '5:17: there is no `it` here'],
  [from('wrong { reply 1 }  reply 1', 'post "/"'), '5:3: nothing is asked, so nothing can be wrong'],
  [by('reply 1'), '5:1: nothing says who may use `a`: anyone, me, or whoever something holds of, as `me.…`'],
  [by('let x = 1  for me  reply 1'), '5:1: nothing says who may use `a`: anyone, me, or whoever something holds of, as `me.…`'],
  [by('for me  reply me.totl'), '7:20: Order has no `totl`; did you mean total?'],
  [by('for anyone  reply me.total'), '7:21: `me` may be missing: read it inside `if`, or as `?.total`'],
  [by('for it.id > 0  reply 1'), '7:7: there is no `it` here'],
  [by('for me.total  reply 1'), '7:7: `for` takes `anyone`, `me`, or what has to hold, and this is int'],
  [by('for me  do forget(1)  for me.total > 1  reply 1'), '7:25: who may is asked before anything is done'],
  [by('for me  signin 1  reply 1', 'get "/x"'), '7:11: a `get` changes nothing, as a browser may ask again or ahead: use `post`'],
  [
    by('for me  signout now  reply 1'),
    '7:19: `now` is not a word here (from, retry, failed, for, signin, signout, check, wrong, limit, once, gather, filter, let, choose, each, do, log, to, answer, reply, missing, go)',
  ],
  [by('do forget(it.id)', 'queue "q" as it: Ask'), ''],
  [by('for me', 'queue "q" as it: Ask'), '7:3: nobody asks for this: `for` is for a request'],
  [by('for me  reply 1').replace('for anyone', 'for me'), '4:32: whoever is not signed in is sent here, so it is for `anyone`'],
  [by('for me  reply 1').replace('to "/in"', 'to "/inn"'), '2:27: no route here is `from get "/inn"`'],
  [by('for me  reply 1').replace('from order', 'from all_orders'), '2:17: there is no query `all_orders`'],
  [by('for me  reply 1').replace('from order', 'from pay'), '2:17: `pay` has to answer who has an id, as `query pay(id: int) -> Person?`'],
  [kept('for me  reply kept(1)'), '9:17: `Kept.key` is a secret, and would be sent with this: send a type that has the rest'],
  [kept('for me  reply kept(1).key'), '9:17: a secret is not for sending'],
  [
    kept('for me  to queue "q" with kept(1)  reply 1'),
    '9:29: `Kept.key` is a secret, and would be sent with this: send a type that has the rest',
  ],
  [kept('for me  log "{kept(1).key}"  reply 1'), '9:17: a text holds a text or a number, and this is secret'],
  [kept('for me  reply kept(1).key == secret("x")'), '9:17: only texts, numbers and bools are compared, and this is secret'],
  [kept('for me  reply len(kept(1).key)'), '9:17: `len` counts a list, or the characters of a text, and this is secret'],
  [
    kept('for me  reply 1', 'post "/x" as it: Kept'),
    '8:21: a secret does not come from outside, and `Kept.key` is one: ask for a text, and keep `secret(…)` of it',
  ],
  [
    kept('for me  reply matches("x", kept(1).key)'),
    '9:17: `matches` tells whether a password is right, so say first how often one may try: `limit 10 per 15m by it.email on password`',
  ],
  [kept('for me  limit 3 per 1h by it.id on id  reply matches("x", kept(1).key)'), ''],
  [by('for me  limit 3 per 1h on id  limit 1 per 1m by it.id on id else "Later."  reply 1'), ''],
  [from('limit 3 per 1h on id  reply 1', ASK), ''],
  [by('for me  limit 3 per 1h by it.id on it  reply 1'), '7:38: Ask has no `it`; did you mean id?'],
  [by('for me  limit 3 per 1h by me on id  reply 1'), '7:29: one is known by a text or an int, and this is Order'],
  [by('for me  limit 0 per 1h on id  reply 1'), '7:17: how often is a number, from 1'],
  [by('for me  limit 3 per "soon" on id  reply 1'), '7:24: how long is written with no quotes: 30s, 10m, 1h or 1d'],
  [by('for me  let x = 1  limit 3 per 1h on id  reply 1'), '7:22: `limit` comes before what it limits, right after `for`'],
  [by('limit 3 per 1h on id  for me  reply 1'), '5:1: nothing says who may use `a`: anyone, me, or whoever something holds of, as `me.…`'],
  [by('for me  limit 3 per 1h on id  reply 1', 'get "/x" as it: Ask'), '7:11: how often is counted, and a `get` changes nothing'],
  [from('for me  reply 1', ASK), '5:3: nothing says who is signed in: add `session me from person to "/sign-in"`'],
  [from('to queue "z" with Ask { }'), '5:21: Ask needs `id`: int'],
];

test('routes', () => {
  writeFileSync(
    join(dir, 'ok.model.bs'),
    `${SHOP}change pay(which: int) -> bool { update Order { total = 0 } where id == which }\nchange forget(which: int) { remove Order where id == which }\nquery order(which: int) -> Order? { from Order  where id == which }`,
  );
  assert.deepEqual(
    ROUTE.map(([source]) => say('bad.route.bs', source)),
    ROUTE.map(([, wants]) => wants),
  );
});
