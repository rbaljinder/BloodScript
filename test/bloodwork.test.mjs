/** Bloodwork's own words: that they are here without a file, what they refuse, and how an app reaches by its own services. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const dir = work('bloodwork');
const put = (name, text) => writeFileSync(join(dir, name), text);
const bs = (...args) => spawnSync(compiler(), args, { cwd: dir, encoding: 'utf8' });
/** What a file becomes, or what is wrong with it. */
const blood = (name, text) => {
  put(name, text);
  const r = bs('blood', name);
  return r.status === 0 ? r.stdout : r.stderr.split('\n')[0];
};

const PEOPLE = `table Person { email: text unique  name: text  boss: bool = false  secret: secret }
query person(who: int) -> Person? { from Person  where id == $who }
query by_email(address: text) -> Person? { from Person  where email == $address }
change add_one(address: text) -> int { add Person { email = $address  name = ""  secret = "" } }
`;
const HEAD = 'import "people.model.bs"\nauth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/" }\n';

test('its words are there for any app, and an app may have others', () => {
  put('people.model.bs', PEOPLE.replace('  secret = ""', '').replace('secret: secret', 'secret: secret?'));
  const made = blood('front.route.bs', `${HEAD}api "/api" auth { get "/one" -> 1 }`);
  assert.match(made, /pub fn get_api_one_/);
  const words = bs('language', 'route').stdout;
  assert.match(words, /^top api = /m);
  // The nearest file with the words is what counts, to change them or to have more.
  put(
    'route.lang.bs',
    words
      .replace('top api =', 'top data =')
      .replace('nest api =', 'nest data =')
      .replace('write api as', 'write data as')
      .replaceAll('api.', 'data.'),
  );
  assert.match(
    blood('front.route.bs', `${HEAD}api "/api" auth { get "/one" -> 1 }`),
    /^front\.route\.bs:3:1: `api` is not a word here.*data/,
  );
  assert.equal(blood('front.route.bs', `${HEAD}data "/api" auth { get "/one" -> 1 }`), made);
  rmSync(join(dir, 'route.lang.bs'));
  assert.match(bs('language', 'wbe').stderr, /there is no language `wbe` here; there are .* resource config style ui app route /);
  assert.match(blood('a.wbe.bs', 'x'), /there is no wbe\.lang\.bs beside it or above to say what `wbe` is/);
});

test('an answer says what it is', () => {
  const made = blood(
    'say.route.bs',
    `import "people.model.bs"
api "/api" {
  post "/a" (n: int) { check n: n > 1 else "Too few."  created n }
  post "/b" (n: int) { reply n status 202 }
  post "/c" (n: int) -> n status 203
}`,
  );
  for (const code of [201, 202, 203]) assert.match(made, new RegExp(`bs\\.web\\.reply\\(${code}i64`));
  assert.match(made, /return bs\.web\.told\(ask_, bad_\)/);
});

test('keys are for whoever is signed in', () => {
  assert.match(blood('keys.route.bs', `${HEAD}api_keys "/keys" auth`), /bs\.web\.new_key\(me_v_\.id, name\)\?/);
  assert.match(blood('keys.route.bs', 'import "people.model.bs"\napi_keys "/keys" auth'), /^keys\.route\.bs:2:\d+: /);
  // What makes one changes something, so nobody gets one by being sent to an address.
  assert.match(
    blood('mint.route.bs', `${HEAD}api "/api" auth { get "/mint" -> do new_key(me.id, "x") }`),
    /^mint\.route\.bs:3:\d+: a `get` changes nothing/,
  );
});

test('a function that reaches by a service of the app says so, and all who have it do', () => {
  put('post.flow.bs', 'use tell(to: text) from "post.tell" needs "post.Mailer" fails\nflow a every 1h -> do tell("x")\n');
  put(
    'rate.route.bs',
    'use rate(of: text) -> number? from "bank.rate" needs "bank.Rates, post.Mailer"\napi "/rates" { get "/{of}" -> rate(of) }\n',
  );
  const all = blood('all.route.bs', 'import "post.flow.bs"\nimport "rate.route.bs"\napi "/api" { get "/one" -> 1 }\n');
  for (const line of all.split('\n').filter((x) => /^pub fn (run|once|get_api_one_)\(/.test(x)))
    assert.match(line, /post\.Mailer, bank\.Rates[ ,]/);
  // One that always answers is not asked whether it failed.
  assert.match(bs('blood', 'rate.route.bs').stdout, /bank\.rate\(of\)(?!\?)/);
  assert.match(bs('blood', 'post.flow.bs').stdout, /post\.tell\("x"\)\?/);
});

test('and what cannot be is refused where it is written', () => {
  const USE = 'use tell(to: text) -> bool from "post.tell" needs ';
  for (const [file, text, says] of [
    ['a.route.bs', `${USE}"post.mailer"\n`, /^a\.route\.bs:1:52: `post\.mailer` is not a service of Blood/],
    ['a.route.bs', `${USE}"Mailer"\n`, /`Mailer` is not a service of Blood/],
    ['a.route.bs', `${USE}post\n`, /^a\.route\.bs:1:51: a service is written as a text/],
    [
      'a.route.bs',
      `${USE}"post.Mailer"\nfn f() -> bool = tell("a")\npost "/x" { reply f() }`,
      /^a\.route\.bs:2:18: `tell` reaches outside/,
    ],
    ['a.flow.bs', `${USE}"post.Mailer"\nfn f() -> bool = tell("a")\n`, /^a\.flow\.bs:2:18: `tell` reaches outside, and only a flow calls/],
    [
      'a.page.bs',
      `${USE}"post.Mailer"\ncomponent A { if tell("x") { b { "y" } } }`,
      /^a\.page\.bs:2:13: `tell` reaches outside, and nothing here calls/,
    ],
    [
      'a.model.bs',
      `${USE}"post.Mailer"\ntable T { a: text }\nquery q() -> [T] { from T where tell(a) }`,
      /^a\.model\.bs:3:33: `tell` reaches outside/,
    ],
  ]) {
    assert.match(blood(file, text), says);
  }
});

test("a test of an app's own puts something else in a service's place", () => {
  const app = work('store-own');
  cpSync(join(ROOT, 'examples/store'), app, { recursive: true, filter: (f) => !/^(gen|\.blood|app\.db.*)$/.test(basename(f)) });
  const run = (...args) => spawnSync(compiler(), args, { cwd: app, encoding: 'utf8' });
  const tested = run('test');
  assert.equal(tested.status, 0, tested.stdout + tested.stderr);
  // And a `main` that provides none does not compile.
  const main = join(app, 'main.blood');
  const said = readFileSync(main, 'utf8');
  assert.ok(said.includes(', post.Folder("receipts") }'));
  writeFileSync(main, said.replace(', post.Folder("receipts") }', ' }'));
  const without = run('check');
  assert.notEqual(without.status, 0);
  assert.match(without.stdout + without.stderr, /post\.Mailer/);
});
