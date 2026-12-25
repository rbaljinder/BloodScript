// What several have in common, said once: an `api` in an `api`, a `base` others extend, fields and columns that are taken from
// elsewhere, a query that goes on from another, and a flow that is a step of others. `conduit` runs them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const dir = work('composed');
const MODEL = `columns Stamps { made: time = now()  changed: time? }
table Person { name: text  email: text unique  staff: bool = false  secret: secret }
table Shop { ...Stamps  owner: Person  name: text  open: bool = true }
type Short { id: int  name: text }
type Whole { ...Short  owner: text }
query person(id: int) -> Person? { from Person  where id == $id }
query by_email(email: text) -> Person? { from Person  where email == $email }
query open(like: text?) -> [Short] {
  from Shop
  where open
  where contains(name, $like) if $like
  sort made desc
}
query latest() -> [Short] { from open()  limit 5 }
query like_it(part: text) -> int { from open($part)  count() }
query theirs(who: int) -> [Whole] { from open()  where owner.id == $who  let owner = owner.name  sort name }
query shop(id: int, who: int) -> Whole? { from Shop  where id == $id && owner.id == $who  let owner = owner.name }
change shut(id: int) -> bool { update Shop { open = false  changed = now() } where id == $id && open }
`;
const FLOW = `import "a.model.bs"
flow tell(who: int, say: text)
  -> require it = person(who)
  -> to files "letters/{it.email}" with say
`;
const WHO = `import "a.model.bs"
auth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/v1/shops" }
base ours = "/v1" cors auth
`;
const ROUTE = `import "a.model.bs"
import "who.route.bs"
import "tell.flow.bs"
api "/shops" extends ours {
  get "" -> theirs(me.id)
  api "/{id: int}" require shop = shop(id, me.id) {
    get "" -> shop
    api "/desk" allow staff {
      post "/shut" { check id: do shut(shop.id) else "It is shut."  do tell(me.id, "Shut.") }
    }
  }
}
`;
const FILES = { 'a.model.bs': MODEL, 'tell.flow.bs': FLOW, 'who.route.bs': WHO, 'a.route.bs': ROUTE };
const put = (files) => {
  for (const [name, text] of Object.entries({ ...FILES, ...files })) writeFileSync(join(dir, name), text);
};
const run = (...args) => spawnSync(bs, args, { cwd: dir, encoding: 'utf8' });
/** The first line of what is said of a file. */
const said = (file, text) => {
  put({ [file]: text });
  return run('check', file).stderr.split('\n')[0];
};

test('an api in an api has the address, the people and the needs of what it stands in', () => {
  put({});
  const all = run('check', ...Object.keys(FILES));
  assert.equal(all.status, 0, all.stderr);
  const shown = run('expand', 'a.route.bs').stdout.replace(/\s+/g, ' ');
  for (const x of [
    'from get "/v1/shops" auth reply theirs(me.id)',
    'from get "/v1/shops/{id: int}" auth require shop = shop(id, me.id) reply shop',
    'from post "/v1/shops/{id: int}/desk/shut" auth require shop = shop(id, me.id) allow staff check id: do shut(shop.id)',
    'cors "/v1/shops/{id: int}/desk"',
  ])
    assert.ok(shown.includes(x), `${x}\n${shown}`);
});

test('who may is asked in turn, about `me` first, and `public` ends what stands around it', () => {
  put({
    'a.route.bs': `import "a.model.bs"
import "who.route.bs"
api "/shops/{id: int}" extends ours require shop = shop(id, me.id) {
  get "" allow shop: me.name == shop.owner else "Not yours." allow staff -> shop
}
api "/open" extends ours allow staff { get "" public -> 1  get "/x" -> 2 }
`,
  });
  const { stdout, stderr } = run('blood', 'a.route.bs');
  assert.equal(stderr, '');
  const of = (name) => stdout.slice(stdout.indexOf(`fn ${name}`), stdout.indexOf('\n}\n', stdout.indexOf(`fn ${name}`)));
  // Nothing is looked for before it is known that whoever asks may at all.
  const one = of('get_v1_shops_by_id');
  assert.match(one, /unknown\(ask_[^]*staff[^]*refused\(ask_\)[^]*shop\([^]*refused\(ask_, "shop", "Not yours\."/);
  assert.doesNotMatch(of('get_v1_open_('), /refused|unknown/);
  assert.match(of('get_v1_open_x_('), /unknown[^]*refused\(ask_\)/);
});

test('a name by itself after `allow` is who one is, and never what was sent under it', () => {
  put({
    'h.model.bs': `type Role = "baker" | "driver" | "open"
table Hand { name: text  email: text unique  staff: bool = false  open: bool = false  role: Role = "baker"  secret: secret }
query hand(id: int) -> Hand? { from Hand  where id == $id }
query hand_by(email: text) -> Hand? { from Hand  where email == $email }
`,
  });
  const line = (needs) => {
    const text = `import "h.model.bs"\nauth me = hand { login "/in" find hand_by }\napi "/v" auth {\n  get "/a/{id: int}" (staff: bool?, mine: bool = false) ${needs} -> 1\n}\n`;
    const wrong = said('h.route.bs', text);
    return wrong || /if !\((.*)\) \{ return bs\.web\.refused/.exec(run('blood', 'h.route.bs').stdout)[1];
  };
  assert.equal(line('allow staff'), 'me_v_.staff');
  assert.equal(line('allow baker || !driver'), '((me_v_.role == "baker") || !((me_v_.role == "driver")))');
  assert.equal(line('allow staff || id == me.id'), '(me_v_.staff || (id == me_v_.id))');
  assert.match(line('allow mine'), /^h\.route\.bs:4:\d+: nobody is `mine` \(a name by itself is who may: staff, open, baker, driver\)/);
  assert.match(line('allow bakr'), /nobody is `bakr`; did you mean baker\?/);
  assert.match(line('allow open'), /`open` is a column of `me` and one of its roles: say which, `me\.open` or `me\.role == "open"`/);
  assert.match(line('allow baker, driver'), /one or the other of two is `a \|\| b`/);
  assert.match(line('allow me'), /whoever has signed in is `auth`/);
});

test('and what does not go together is refused where it stands', () => {
  for (const [from, to, says] of [
    ['extends ours', 'extends our', /^a\.route\.bs:4:\d+: there is no `base our`.*did you mean ours\?/],
    ['api "/desk"', 'api "desk"', /^a\.route\.bs:8:\d+: this goes after the `at` around it, so it starts as that does, with `\/`/],
    ['theirs(me.id)', 'theirs(me.idd)', /^a\.route\.bs:5:\d+: Person has no `idd`; did you mean id\?/],
    ['shop(id, me.id)', 'shop(idd, me.id)', /^a\.route\.bs:6:\d+: there is no `idd` here; did you mean id\?/],
    ['"/desk" allow staff', '"/{id: int}" allow staff', /^a\.route\.bs:8:\d+: `id` stands in this address already/],
    ['get "" -> shop\n', 'get "" -> shop\n    get "" -> shop\n', /^a\.route\.bs:8:\d+: /],
  ]) {
    assert.ok(ROUTE.includes(from), from);
    assert.match(said('a.route.bs', ROUTE.replace(from, to)), says, to);
  }
});

test('fields and columns are taken from elsewhere, and a query goes on from another as one question', () => {
  put({});
  const { stdout, stderr, status } = run('blood', 'a.model.bs');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /pub struct Whole \{[^}]*id: i64[^}]*name: str[^}]*owner: str/);
  assert.match(stdout, /bs\.data\.Table \{ name: "shop", cols: .*"made".*"changed".*"owner_id"/);
  const of = (name) => stdout.slice(stdout.indexOf(`pub fn ${name}(`), stdout.indexOf('\n}\n', stdout.indexOf(`pub fn ${name}(`)));
  // What is not passed on is not asked, and an order said here stands in place of the one there.
  assert.doesNotMatch(of('latest'), /instr|LIKE|strpos/i);
  assert.match(of('latest'), /ORDER BY .*made.* DESC.*LIMIT/s);
  assert.match(of('theirs'), /ORDER BY .*name/s);
  assert.doesNotMatch(of('theirs'), /made/);
  assert.match(of('like_it'), /count\(\*\)/i);
  assert.doesNotMatch(of('like_it'), /ORDER BY/);
  for (const [from, to, says] of [
    ['time = now()', 'time = nowq()', /^a\.model\.bs:1:31: there is no function `nowq`; did you mean now\?/],
    ['{ ...Stamps ', '{ ...Stamp ', /there are no `columns Stamp`.*did you mean Stamps\?/],
    ['{ ...Short ', '{ ...Shorts ', /there is no `Shorts`; did you mean Short\?/],
    ['type Short { id', 'type Short { ...Whole  id', /has itself in it, by way of/],
    ['from open()  limit 5', 'from opem()  limit 5', /there is no query `opem`; did you mean open\?/],
    ['from open()  limit 5', 'from latest()  limit 5', /`latest` is asked of itself/],
    ['from open()  where owner', 'from latest()  where owner', /`latest` has a `limit`, so there is no asking its rows for more/],
    ['from open($part)', 'from open($part, 1)', /`open` takes 1, and this gives 2/],
    ['from open($part)', 'from open()', /`like_it` takes `part` and never asks for it/],
  ]) {
    assert.ok(MODEL.includes(from), from);
    assert.match(said('a.model.bs', MODEL.replace(from, to)), says, to);
  }
});

test('a row is made of all that a record brings, and a type has the columns that tables share', () => {
  const lines = (made, type = 'type Told { ...Common }') => `columns Common { name: text  price: int  seen: time? }
table Shop { name: text unique }
table Car { ...Common  shop: Shop  sold: bool = false  made: time = now() }
${type}
change put(car: Told, shop: int) -> int { ${made} }
`;
  const blood = (text) => {
    assert.equal(said('m.model.bs', text), '');
    return run('blood', 'm.model.bs').stdout;
  };
  const whole = blood(lines('add Car { ...$car  shop = $shop }'));
  assert.match(whole, /pub struct Told \{[^}]*name: str[^}]*price: i64[^}]*seen: Option</);
  assert.match(whole, /INSERT INTO \\"car\\" \(\\"name\\", \\"price\\", \\"seen\\", \\"shop_id\\"/);
  // What stands beside it is put in its place.
  const own = blood(lines('add Car { ...$car  shop = $shop  price = $car.price * 2 }'));
  assert.equal(own.match(/INSERT INTO \\"car\\"[^)]*/)[0].match(/price/g).length, 1);
  const change = lines('add Car { ...$car  shop = $shop }').replace(
    /change.*/,
    'change set(id: int, car: Told) -> bool { update Car { ...$car } where id == $id }',
  );
  assert.match(blood(change), /UPDATE \\"car\\" SET \\"name\\" = [^]*\\"price\\" = [^]*\\"seen\\" = /);
  for (const [text, says] of [
    [lines('add Car { ...$cars  shop = $shop }'), /cars/],
    [lines('add Car { ...$shop  shop = $shop }'), /./],
    [lines('add Car { ...$car  shop = $shop }', 'type Told { name: text }'), /price/],
    [lines('add Car { ...$car  shop = $shop }', 'type Told { ...Shop }'), /Shop/],
  ]) {
    const wrong = said('m.model.bs', text);
    assert.match(wrong, says, text);
    if (process.env.SAY) console.log(wrong);
  }
});

test('a query that goes on from another asks whatever that asks, also when only if it is given', () => {
  const text = `type Find { make: text?  most: int? }
table Car { make: text  price: int }
type Card { id: int  make: text }
query found(f: Find) -> [Card] {
  from Car
  where make == $f.make if $f.make
  where price <= $f.most if $f.most
}
query ranked(f: Find, by: "new" | "old") -> [Card] { from found($f)  sort when $by { "new" -> -id  "old" -> id } }
query count_of(f: Find) -> int { from found($f)  count() }
`;
  assert.equal(said('n.model.bs', text), '');
  const { stdout } = run('blood', 'n.model.bs');
  for (const name of ['found', 'ranked', 'count_of']) {
    const one = stdout.slice(stdout.indexOf(`pub fn ${name}(`), stdout.indexOf('\n}\n', stdout.indexOf(`pub fn ${name}(`)));
    assert.match(one, /make[^]*price/, name);
  }
});

test('a flow that takes something is a step of others, and starts nowhere', () => {
  for (const [text, says] of [
    [`${FLOW}flow paid from topic "paid" as id: int -> do tell(id, "Paid.")\n`, /^$/],
    [`${FLOW}flow paid from topic "paid" as id: int -> do tell(id)\n`, /`tell` takes `say`|takes 2/],
    [`${FLOW}flow paid from topic "paid" as id: int -> tell(id, "Paid.")\n`, /`do tell\(…\)`/],
    [FLOW.replace('say: text)', 'say: text) from queue "x" as n: int'), /is a step of other flows, which say where it starts/],
    [`${FLOW}  catch -> log "no"\n`, /is a step of other flows, which say where it starts/],
    [`${FLOW}flow lost -> log "x"\n`, /say where `lost` starts.*or what it takes/],
  ])
    assert.match(said('tell.flow.bs', text), says, text);
});

test('what is passed in is asked for, as `$name`', () => {
  const of = (text) => said('b.model.bs', `table A { of: int  n: int }\n${text}\n`);
  assert.equal(of('query q(of: int) -> [A] { from A  where of == $of }'), '');
  assert.match(
    of('query q(id: int) -> [A] { from A  where of == id }'),
    /^b\.model\.bs:2:7: `q` takes `id` and never asks for it: what is passed in is `\$id`, and `id` alone is a column/,
  );
  assert.match(of('change c(n: int) { delete A where of == n }'), /`c` takes `n` and never asks for it/);
  assert.equal(of('change c(n: int) { add A { of = 1  n } }'), '');
});
