/** `.ui.bs`: what is wrong with one is said, every block of RaktUI's is there, and three apps are built and used. */
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { promisify } from 'node:util';
import { ROOT, work } from './fixtures.mjs';

const bs = join(ROOT, '.build/bs');

const said = (body, top = '') => {
  const at = work('ui');
  writeFileSync(
    join(at, 'x.ui.bs'),
    `state { n: int = 0  on: bool = false  words: [text] = []  rows: [R] = [] }\ntype R { id: int }\ncomponent Row(title: text) { text title }\n${top}\napp "A" {\n${body}\n}\n`,
  );
  return spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
};

test('what is wrong is said by what to write', () => {
  const wrong = [
    ['div { }', '`div` is not a word here: what stands under each other is a `col`, and beside each other a `row`'],
    ['modal "x" on { }', 'write `dialog "Sure?" asking { … }`'],
    ['button "+" { n++ }', 'write out what it becomes: `n = n + 1`'],
    ['button "x" { m = 1 }', 'there is no `m` in the `state`; did you mean n?'],
    ['button "x" { n = "a" }', 'expected int here, and this is text'],
    ['button "x" onclick=1 { n = 1 }', '`button` takes no `onclick`: it takes variant, size'],
    ['check_field "x" n', 'a `check_field` is on or not, and this is int'],
    ['slider "x" words', 'a `slider` is about a number, and this is [text]'],
    ['segmented_control "x" on', 'say what there is to choose: `{ item "Paid" = "paid" … }`'],
    ['badge "a" tone=grey', 'there is no tone `grey`: one is neutral, info, good, warning, critical, accent'],
    ['badge "a" grey', '`grey` is nothing that `badge` takes: it takes neutral, info, good, warning, critical, accent, pill'],
    ['button "x" { toast "a" waring }', '`waring` is nothing that `toast` takes; did you mean warning?'],
    ['Foo a=1', 'there is no component `Foo`'],
    ['Button "x"', "there is no component `Button`: RaktUI's is `button`"],
    ['Row', 'Row needs `title`: text'],
    ['Row title="a" { text "b" }', 'Row draws no `slot`, so it takes no block'],
    ['col { dialog "x" on { } }', 'a `dialog` stands in the `app` itself or in a `page` of it'],
    ['page a "A" { } require on else { text "b" }', 'what all the pages wait for is said once, before the first of them'],
    ['require on else { text "b" }', '`require` is what pages wait for, and there are none'],
    ['page a "A" { require on else { text "b" } }', 'a `require` stands in the `app` itself, before its pages'],
    ['page a "A" { } text "b"', 'an app with pages has all that is drawn in one of them'],
    ['let n = 1', '`n` is already here'],
    ['each r in rows { button "x" { delete rows where id == $r.id  n = r.id } }', '`r` may be gone by now'],
    ['each r in rows { button "x" { if on { rows = [] }  r.id = 2 } }', '`r` may be gone by now'],
    ['form { input "x" name }', 'say what Enter does in here'],
    ['form { button "a" primary { n = 1 }  button "b" primary { n = 2 } }', 'this form has two `primary` buttons'],
    ['button "x" { stop  n = 1 }', 'this is never done'],
    ['select "x" n { each r in rows { item "{r.id}" value=r.id } }', 'stands after its `=`: `item "{r.id}" = r.id`'],
    ['facts { item "Left" count(rows) }', 'what it is goes after a `=`: `item … = count(…)`'],
    ['facts { item "Left" n }', 'what is read stands first, and what it is after a `=`: `item "Left" = n`'],
    ['badge "x" tone=good', '`good` says by itself what it is: write it alone, with no `tone=`'],
    ['badge "x" tone=(n > 1 ? "good" : critical)', '`good` is a word of RaktUI, and has no quotes'],
    ['button "x" icon="check" { n = 1 }', '`check` is a word of RaktUI, and has no quotes'],
    ['input "x" name clearable=true', '`clearable` is there or not, so it stands by itself, with no `=true`'],
    ['button "x" { if !on { stop }  n = 1 }', 'what has to hold to go on is required: `require on`'],
    ['table "x" each r in rows by r.id { column "Id" }', 'say what stands in this column, `column "Ref" = r.ref`, or draw it in a block'],
    [
      'table "x" each r in rows by r.id { column "Id" sortable { text "a" } }',
      '`sortable` is of what the column says, which stands after a `=`',
    ],
    ['table "x" each r in rows by r.id { column "Id" = r.id } else { text "None" }', 'a table with no rows says so in one `empty_state'],
    ['text format(now(), "HH:mm")', 'knows the day, `today()`, and not the time'],
    ['stat "Sold" 6', 'write `stat_card "Sold" 66`'],
    ['timeline "x" { }', 'write `activity_feed'],
    ['date_input "x" n', 'write `date_picker "Day" when`'],
    ['image "x"', 'write `picture "The front" car.photo height=200`'],
    ['picture "x" "a.png" height=90', 'what is drawn is a `picture` that a `source` answers with, `photo: picture`, and this is text'],
  ];
  for (const [body, why] of wrong) {
    const { status, stdout, stderr } = said(body);
    assert.equal(status, 1, body);
    assert.ok((stdout + stderr).includes(why), `${body}\n${stdout}${stderr}`);
  }
});

test('what is wrong with what an API is asked', () => {
  const api =
    'source shop at "/v1" { read find(like: text) -> [R] from get "/rows"  read one(id: int) -> R from get "/rows/{id}"  do buy(id: int) from post "/orders" }';
  const wrong = [
    [`${api} load rs = buy(1)`, '', '`buy` changes something'],
    [`${api} load rs = n`, '', 'what is loaded is what a source answers'],
    [`${api} load rs = find("a")`, 'loaded rows { }', '`loaded` is about what a `load` asks for, and `rows` is none'],
    [api, 'button "x" { do find("a") }', '`find` is a `read`: it is asked for by a `load`'],
    [api, 'button "x" { do buy(1) as got { n = 1 } }', '`buy` answers with nothing'],
    [api, 'button "x" { do buy("a") }', 'expected int here, and this is text'],
    [api, 'button "x" { fetch("/x") }', '`source shop at'],
  ];
  for (const [top, body, why] of wrong) {
    const { status, stdout, stderr } = said(body, top);
    assert.equal(status, 1, `${top} ${body}`);
    assert.ok((stdout + stderr).includes(why), `${top} ${body}\n${stdout}${stderr}`);
  }
});

test('a name may be missing until a step has stopped for the lack of it, and an icon and a tone go by either name', () => {
  const at = work('ui');
  const app = (step) => {
    writeFileSync(
      join(at, 'x.ui.bs'),
      `state { name: text?  code: text = ""  on: date = today()  soon: date? = today() + 7d }
action save(n: int) {
  ${step}
  toast "Saved {name}" good
  code = ""
  on = today()
}
app "A" {
  form { text_field "Code" code  button "Save" primary icon=plus { do save(1) }  button "Drop" critical { code = "" } }
  tabs "T" { tab "One" { text "1" }  part "Two" { text "2" } }
}
`,
    );
    const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
    return stdout + stderr;
  };
  assert.equal(app('require name'), '');
  assert.match(app('if !name { code = "?" }'), /x\.ui\.bs:4:17: a text holds a text or a number, and this is text\?/);
});

test('what a function takes may go by any name, also one that the Blood of a screen has', () => {
  const at = join(work('ui'), 'named.ui.bs');
  writeFileSync(at, 'fn tone(s: text, c: int) -> text = c > 0 ? s : "none"\napp "A" { text tone("x", 1) }\n');
  const { stdout, stderr } = spawnSync(bs, ['blood', at], { encoding: 'utf8' });
  assert.equal(stderr, '');
  assert.match(stdout, /fn tone\(s_v_: str, c_v_: i64\) -> str \{[^}]*c_v_ > 0[^]*?s_v_/);
});

test('a mistake in a query is said once, and not of the screen that asks for what it answers as well', () => {
  const at = work('ui-once');
  const put = (name, text) => writeFileSync(join(at, name), text);
  put('package.blood', 'Package { name: "api"  entry: "app.main" }\n');
  put(
    'shop.model.bs',
    'table Bike { name: text }\ntype Shown { id: int  long: int }\nquery bikes() -> [Shown] { from Bike  let long = mane == "x" ? 1 : 2 }\nchange add_one(name: text) -> int { add Bike { name } }\n',
  );
  put(
    'api.route.bs',
    'import "shop.model.bs"\napi "/v1" public {\n  get "/bikes" -> bikes()\n  post "/bikes" (name: text) -> do add_one(name)\n}\n',
  );
  put(
    'a.ui.bs',
    'source shop at "http://localhost/v1" of "api.route.bs" { read find from get "/bikes" }\nload all = find()\napp "A" { loaded all { each b in all by b.id { text "{b.long}" } } }\n',
  );
  const { stderr } = spawnSync(bs, ['check', 'shop.model.bs', 'api.route.bs', 'a.ui.bs'], { cwd: at, encoding: 'utf8' });
  assert.deepEqual(stderr.match(/^\S+\.bs:.*$/gm), ['shop.model.bs:3:50: there is no `mane` here; did you mean name?']);
});

test('what an API of ours takes and answers is said by its routes', () => {
  const at = work('ui');
  mkdirSync(join(at, 'api'), { recursive: true });
  const put = (name, text) => writeFileSync(join(at, name), text);
  put('api/package.blood', 'Package { name: "api"  entry: "app.main" }\n');
  put(
    'api/shop.model.bs',
    'type Kind = "city" | "race"\ntable Bike { name: text  kind: Kind = "city"  till: date? }\nquery bikes(like: text) -> [Bike] { from Bike  where contains(name, $like) }\nquery bike(id: int) -> Bike? { from Bike  where id == $id }\nchange drop_it(id: int) -> bool { delete Bike where id == $id }\n',
  );
  put(
    'api/api.route.bs',
    'import "shop.model.bs"\napi "/v1" public {\n  get "/bikes" (like: text = "") -> bikes(like)\n  get "/bikes/{id: int}" -> bike(id)\n  post "/bikes/{id: int}/drop" { check id: do drop_it(id) else "Gone."  reply bikes("") }\n}\n',
  );
  const app = (calls, body = '', url = 'http://localhost/v1') => {
    put(
      'a.ui.bs',
      `source shop at "${url}" of "api/api.route.bs" { ${calls} }\nload all = find("x")\napp "A" { loaded all { each b in all by b.id { text b.name  badge b.kind  ${body} } } }\n`,
    );
    const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'a.ui.bs')], { encoding: 'utf8' });
    return stdout + stderr;
  };
  const find = 'read find from get "/bikes"';
  assert.equal(app(`${find}  do drop from post "/bikes/{id}/drop"`, 'if b.till { text "{b.till}" }  button "x" { do drop(b.id) }'), '');
  // A name may be asked by itself: what is loaded goes by the name of what asks for it.
  assert.match(app(find, 'text b.price'), /Bike has no `price`/);
  assert.match(app('read find from get "/bicycles"'), /answers no `get "\/bicycles"` under `\/v1`/);
  assert.match(app('read find from get "/bikes"', '', 'http://localhost/v2'), /under `\/v2`: it has \/v1\/bikes/);
  assert.match(app(`${find}  do drop from put "/bikes/{id}/drop"`), /to `post`, not to `put`/);
  assert.match(app('read find(like: text) -> [Bike] from get "/bikes"'), /says what this is asked and what it answers/);
  // What a server has stays in its lane, and has no handle: a card that could be dragged is not pressed.
  const board = (moved) => {
    put(
      'c.ui.bs',
      `source shop at "http://localhost/v1" of "api/api.route.bs" { ${find}  do drop from post "/bikes/{id}/drop" }\nstate { on: int? }\nload all = find("x")\napp "A" { board "B" each b in all by b.id lane b.kind { card b.name  open { on = b.id } ${moved} } }\n`,
    );
    const { status, stdout, stderr } = spawnSync(bs, ['blood', join(at, 'c.ui.bs')], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    return stdout.match(/BoardSpec \{[^}]*\}/)[0];
  };
  assert.match(board(''), /pressable: true/);
  assert.match(board(''), /read_only: true/);
  assert.doesNotMatch(board('moved { do drop(b.id) }'), /read_only/);
  // A type that the routes answer with is the one it is where it is written.
  put(
    'api/lend.rules.bs',
    'type Size = "s" | "m"\nrules lend(days: int) -> bool {\n  when days > 9 -> false because "That is long."\n  else -> true\n}\nfn long(d: int) -> bool = d > 9\n',
  );
  put('api/lend.route.bs', 'import "lend.rules.bs"\napi "/v1" public { get "/lend" (days: int, size: Size) -> explain(lend(days)) }\n');
  put(
    'b.ui.bs',
    'import "api/lend.rules.bs"\nsource shop at "http://localhost/v1" of "api/lend.route.bs" { read may from get "/lend" }\nstate { size: Size = "s" }\nload one = may(3, size)\napp "A" { loaded one { text one.reason  if long(3) { text one.result ? "yes" : "no" } } }\n',
  );
  const two = () => spawnSync(bs, ['check', join(at, 'b.ui.bs')], { encoding: 'utf8' });
  assert.equal(two().stdout + two().stderr, '');
  put('api/lend.rules.bs', readFileSync(join(at, 'api/lend.rules.bs'), 'utf8').replace('"m"', '"m" | "l"'));
  assert.equal(two().stdout + two().stderr, '');
  put(
    'b.ui.bs',
    readFileSync(join(at, 'b.ui.bs'), 'utf8').replace(
      'import "api/lend.rules.bs"',
      'type LendExplanation { result: int }\nfn long(d: int) -> bool = d > 9',
    ),
  );
  assert.match(two().stdout + two().stderr, /there is already a type `LendExplanation`/);
  // So is one whose few texts have no name of their own.
  put('api/more.model.bs', 'table Extra { name: text  charged: "night" | "once" = "once" }\nquery extras() -> [Extra] { from Extra }\n');
  put('api/more.rules.bs', 'import "more.model.bs"\nfn costs(charged: Extra.charged) -> int = charged == "night" ? 2 : 1\n');
  put('api/more.route.bs', 'import "more.model.bs"\napi "/v1" public { get "/extras" -> extras() }\n');
  put(
    'b.ui.bs',
    'import "api/more.rules.bs"\nsource shop at "http://localhost/v1" of "api/more.route.bs" { read extras from get "/extras" }\nload all = extras()\napp "A" { each e in all by e.id { text "{e.name} {costs(e.charged)}" } }\n',
  );
  assert.equal(two().stdout + two().stderr, '');
  put('api/api.route.bs', 'import "shop.model.bs"\napi "/v1" public { get "/bikes" (like: int) -> bikes("{lik}") }\n');
  // What is wrong with the routes is said of them.
  assert.match(app(find), /api\.route\.bs:2:\d+: there is no `lik` here/);
});

test('an app is as many files as it likes', () => {
  const at = work('ui');
  const put = (name, text) => writeFileSync(join(at, name), text);
  put('a.ui.bs', 'import "b.ui.bs"\nstate { n: int = 0 }\napp "A" { Count by=2  text "{m}" }\n');
  put('b.ui.bs', 'import "c.ui.bs"\nstate { m: int = 0 }\ncomponent Count(by: int) { button "+" { m = m + twice(by) } }\n');
  put('c.ui.bs', 'fn twice(n: int) -> int = n * 2\n');
  const check = () => spawnSync(bs, ['check', join(at, 'a.ui.bs')], { encoding: 'utf8' });
  assert.equal(check().status, 0, check().stdout + check().stderr);
  put('b.ui.bs', 'import "c.ui.bs"\nstate { n: int = 0 }\ncomponent Count(by: int) { button "+" { n = n + twice(by) } }\n');
  assert.match(check().stdout + check().stderr, /a\.ui\.bs:1:9: .*b\.ui\.bs does not go with this file: `n` is already here/);
});

test('what a language of its own writes as a screen is a part of the app that imports it', () => {
  const at = work('own-words');
  const put = (name, text) => writeFileSync(join(at, name), text);
  put('package.blood', 'Package { name: "t" entry: "app.main" }\n');
  put(
    'pair.lang.bs',
    'language pair\nstart top\ntop pair = name:name title:expr\n' +
      'write pair as model { table $Name { note: text } query ${name}_all() -> [$Name] { from $Name } }\n' +
      'write pair as ui { component ${Name}Head(n: int) { heading $title  text "{n}" } }\n',
  );
  put('cats.pair.bs', 'type Mood { say: text }\npair cat "Cats"\n');
  put('part.ui.bs', 'import "cats.pair.bs"\ncomponent Half { CatHead n=2 }\n');
  const app = (body) => {
    put('x.ui.bs', `import "part.ui.bs"\nimport "cats.pair.bs"\nstate { cats: [Cat] = []  moods: [Mood] = [] }\n${body}\n`);
    const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
    return stdout + stderr;
  };
  assert.match(app('app "A" { CatHed n=3 }'), /x\.ui\.bs:4:11: there is no component `CatHed`; did you mean CatHead\?/);
  assert.match(
    app('component CatHead { text "x" }\napp "A" { CatHead }'),
    /cats\.pair\.bs does not go with this file: there is already a component `CatHead`/,
  );
  assert.equal(app('app "A" { Half  CatHead n=3  each c in cats by c.id { text c.note }  each m in moods by m.say { text m.say } }'), '');
  spawnSync(bs, ['gen'], { cwd: at, encoding: 'utf8' });
  const drawn = readFileSync(join(at, 'gen/x.ui.blood'), 'utf8').split('pub fn draw_')[1].split('pub fn on_')[0];
  assert.match(drawn, /Half\(mut v.*[\s\S]*CatHead\(mut v[^)]*3i64/);
});

test('every block is in the gallery', () => {
  const words = [...readFileSync(join(ROOT, 'languages/ui/blocks.blood'), 'utf8').matchAll(/^ {4}block (\w+) /gm)].map((x) => x[1]);
  const gallery = readFileSync(join(ROOT, 'examples/ui/gallery.ui.bs'), 'utf8');
  assert.ok(words.length > 100);
  assert.deepEqual(
    words.filter((x) => !new RegExp(`\\b${x}\\b`).test(gallery)),
    [],
  );
  const { status, stdout, stderr } = spawnSync(bs, ['check', join(ROOT, 'examples/ui/gallery.ui.bs')], { encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
});

test('the name of a few texts is all of them', () => {
  const at = work('ui');
  const say = (name, text) => {
    writeFileSync(join(at, name), text);
    const { stdout, stderr } = spawnSync(bs, ['blood', join(at, name)], { encoding: 'utf8' });
    return stdout + stderr;
  };
  const kind = 'type Kind = "sweet" | "savoury"\n';
  assert.match(
    say(
      'a.ui.bs',
      `${kind}state { kind: Kind = "sweet" }\napp "A" { select "Kind" kind { each k in Kind { item "One {k}" = k } }  row { each k in Kind by k { badge k } } }`,
    ),
    /for k in \["sweet", "savoury"\]/,
  );
  assert.match(
    say('b.html.bs', `${kind}component P(now: Kind?) { each k in Kind { a href="/?kind={k}" { = k } }  p { "{count(Kind)}" } }`),
    /for k in \["sweet", "savoury"\]/,
  );
});

test('a bare name in a where', () => {
  const of = (rest) => {
    const at = work('ui');
    writeFileSync(
      join(at, 'x.ui.bs'),
      `type Kind = "a" | "b"\ntype Tour { id: int  crowd: int }\ntype Row { id: int  free: bool  kind: Kind  tour: Tour }\nstate { rows: [Row] = []  kind: Kind = "a"  tour: Tour?  whom: int? }\napp "A" { ${rest} }\n`,
    );
    const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
    return (stdout + stderr).split('\n')[0].replace(/^.*?: /, '');
  };
  const each = (where) => of(`each r in rows where ${where} by r.id { text "x" }`);
  // What each has goes by the name each goes by, and all else is what stands around it.
  for (const x of ['!whom || r.tour.crowd == whom', 'r.kind == "a"', 'r.free && r.kind == "a"', 'r.kind == kind'])
    assert.equal(each(x), '', x);
  assert.match(each('free && r.kind == "a"'), /each goes by a name here, so what it has is `r.free`/);
  assert.match(each('kind == "a"'), /this is the same for every one of them, as nothing in it is of `r`/);
  assert.match(each('whom == 1'), /this is the same for every one of them, as nothing in it is of `r`/);
  // Asked again where it is there already.
  assert.equal(of('if tour { if tour && kind == "a" { text "x" } }'), '');
  assert.match(of('if tour { if !tour { text "x" } }'), /`tour` is there, as was asked further out, so `!tour` never holds here/);
  // What there is to choose, and then what is done once it is.
  assert.equal(of('select "Kind" kind { item "A" = "a"\n if kind == "a" { item "B" = "b" }\n whom = 1 }'), '');
  assert.match(
    of('select "Kind" kind { whom = 1\n item "A" = "a" }'),
    /what there is to choose stands first, and what is done once it is chosen after it/,
  );
  // The smaller words are `description` wherever there are any.
  assert.equal(
    of('stat_card "Sold" 66 description="of 100"\n person "Ada" description="Baker"\n item_list { item "Heron" description="City" }'),
    '',
  );
  assert.match(of('stat_card "Sold" 66 descripton="of 100"'), /`stat_card` takes no `descripton`; did you mean description\?/);
  assert.match(of('text_area "Kind" kind { whom = 1 }'), /./);
  // Where there are none, whatever is written is drawn, and what it reads by one `?.` is there after `if`.
  assert.equal(of('item_list { each r in rows { item r.kind } else { text "None yet." } }'), '');
  assert.equal(of('text "{first(rows)?.tour.crowd ?? 0}"\n if tour?.crowd { text "{tour.crowd}" }'), '');
});

test('a table goes through any list that the state leads to', () => {
  const at = work('ui-tables');
  const said = (body, more = '') => {
    writeFileSync(
      join(at, 'x.ui.bs'),
      `type Part { id: int  name: text  left: int }
type Job { id: int  bike: text  parts: [Part] }
state { jobs: [Job] = []  opened: Job?  few: int = 0  name: text = "" }
app "A" { ${body} }
${more}`,
    );
    const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
    return (stdout + stderr).split('\n')[0].replace(/^\S+x\.ui\.bs:/, '');
  };
  const parts = 'table "Parts" each p in opened.parts where it.left > few by p.id { column "Name" = p.name  open { name = p.name } }';
  assert.equal(said(`if opened { ${parts} }`), '');
  assert.equal(said('drawer "Job" opened { Parts }', `component Parts { if opened { ${parts} } }`), '');
  assert.equal(
    said('let some = jobs where it.id > few  let more = some where it.id < 9  table "J" each j in more by j.id { column "B" = j.bike }'),
    '',
  );
  assert.equal(
    said('table "J" each j in (jobs where it.id > 1) by j.id { column "B" = j.bike editable }'),
    '4:64: what can be edited is in a list of the `state`, and `j` is of one that is worked out, or part of something else',
  );
  // It is drawn in one place, and what is pressed in it is found again from the state alone.
  assert.match(
    said('each j in jobs by j.id { table "P" each p in j.parts by p.id { column "N" = p.name } }'),
    /^4:36: a `table` remembers .* stands in one place/,
  );
  assert.match(
    said('each j in jobs by j.id { P }', `component P { table "J" each j in jobs by j.id { column "B" = j.bike } }`),
    /^5:15: a `table` remembers/,
  );
  // So is what a component is handed, where that is drawn once.
  const rows = 'component P(all: [Job]) { table "J" each j in all by j.id { column "B" = j.bike } }';
  assert.equal(said('P all=jobs', rows), '');
  assert.match(said('P all=jobs  P all=jobs', rows), /^5:27: a `table` remembers .* and `P` is drawn in more/);
  assert.match(
    said('let some = jobs where it.id > 1  board "J" each j in some by j.id lane j.bike { card j.bike }'),
    /a `board` is about a list in the `state`, or a `load`/,
  );
});

test('what is wrong in several files of one screen is told of each', () => {
  const at = work('ui-two-wrong');
  writeFileSync(join(at, 'part.ui.bs'), 'state { n: int = 0 }\ncomponent Part { text "{m}" }\ncomponent Other { text "{n}" }\n');
  writeFileSync(join(at, 'whole.ui.bs'), 'import "part.ui.bs"\napp "A" {\n  Part\n  Other\n  stat_card "Sold" 6 colour="red"\n}\n');
  const { stderr, stdout } = spawnSync(bs, ['check', 'whole.ui.bs', 'part.ui.bs'], { cwd: at, encoding: 'utf8' });
  const told = (stdout + stderr).split('\n').filter((x) => /^\S+\.bs:/.test(x));
  assert.equal(told.length, 2, told.join('\n'));
  assert.match(told.join('\n'), /part\.ui\.bs:2:25: there is no `m` here/);
  assert.match(told.join('\n'), /whole\.ui\.bs:5:\d+: `stat_card` takes no `colour`/);
  // The routes a screen asks may have a mistake of their own, and the screen is held to what is right in them.
  writeFileSync(join(at, 'desk.config.bs'), 'config { url: url = "http://localhost:1/api" }\n');
  writeFileSync(join(at, 'desk.route.bs'), 'api "/api" public {\n  get "/n" -> 1\n  get "/m" -> nn\n}\n');
  writeFileSync(
    join(at, 'desk.ui.bs'),
    'import "desk.config.bs"\nsource desk at config.url of "desk.route.bs" { read n from get "/n" }\nload n = n()\napp "A" { stat_card "Sold" 6 colour="red" }\n',
  );
  const both = spawnSync(bs, ['check', 'desk.ui.bs', 'desk.route.bs'], { cwd: at, encoding: 'utf8' });
  assert.match(both.stderr, /desk\.route\.bs:3:15: there is no `nn` here/);
  assert.match(both.stderr, /desk\.ui\.bs:4:\d+: `stat_card` takes no `colour`/);
});

test('every component as the cheat sheet writes it', () => {
  const sheet = readFileSync(join(ROOT, 'CHEATSHEET.md'), 'utf8');
  const rows = [...sheet.slice(sheet.indexOf('| holds others')).matchAll(/^\| ([\w ,]+) \| (.*) \|$/gm)].map((x) => [
    x[1],
    [...x[2].matchAll(/`([^`]+)`/g)].map((y) => y[1]),
  ]);
  const of = (name) => rows.find((x) => x[0] === name)[1];
  const filled = (x) =>
    x.replaceAll('{ … }', '{ }').replaceAll('"…"', '"-"').replaceAll('= …', '= 1').replaceAll('(…)', '(1)').replace('if x', 'if on');
  const whole = (x) => /^\w+ /.test(x);
  const drawn = [
    'holds others',
    'typed',
    'a day, a time',
    'yes or no',
    'one of a few texts',
    'one of a list',
    'marks',
    'figures',
    'lists',
    'a board',
    'a table',
    'charts',
    'does something',
  ]
    .flatMap(of)
    .filter((x) => whole(x) && !/^(moved|component) /.test(x));
  const over = of('over the rest').filter((x) => whole(x) && !x.startsWith('toast'));
  const steps = of('what is done');
  assert.ok(drawn.length > 40 && steps.length > 12, `${drawn.length} ${steps.length}`);
  const at = work('ui');
  writeFileSync(
    join(at, 'x.ui.bs'),
    `type Size = "s" | "l"
type Row { id: int  name: text  sold: number  aim: number  said: text  done: bool  late: bool }
type Part { id: int  name: text  left: int  by: text }
type Open { ...Row  parts: [Part] }
type Job { id: int  name: text  note: text  state: "new" | "done"  parts: [Part] }
state {
  jobs: [Job] = []
  name: text = ""  words: text = ""  secret: text = ""  price: text = ""  clock: text = ""  draft: text = ""
  n: number = 1  step: int = 1  stars: number?  when: date?  who: int?  on: bool = false  size: Size = "s"
  staff: [Row] = []  months: [Row] = []  sums: [Row] = []  todos: [Row] = []
  asking: bool = false  current: Open?  leaving: Row?  part: int?
}
source shop at "/v1" { read find() -> [Row] from get "/a"  do order(id: int) -> int from post "/a" }
load cakes = find()
action save(id: int) { n = 2 }
app "A" { page orders "Orders" {
${drawn.map((x) => (x.startsWith('table') ? `if current { ${filled(x)} }` : filled(x)) + (/^(grid|card|scroll|form_columns) /.test(x) ? ' { }' : '')).join('\n')}
${over.map(filled).join('\n')}
${steps
  .map((x) =>
    x.startsWith('it.')
      ? `each it in todos by it.id { button "x" { ${x} } }`
      : `button "x" { ${filled(x).replace('add todos { said = draft }', 'add todos { said = draft  name = ""  sold = 1  aim = 1  done = false  late = false }')} }`,
  )
  .join('\n')
  .replace('do save(it.id)', 'do save(1)')}
} }
`,
  );
  const { stdout, stderr } = spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
  assert.equal(stdout + stderr, '');
  const icons = readFileSync(join(ROOT, 'languages/ui/blocks.blood'), 'utf8')
    .match(/^ {4}icons (.*)$/m)[1]
    .split(' ');
  assert.deepEqual(
    of('icons').filter((x) => !icons.includes(x)),
    [],
  );
});

const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
  (x) => x && existsSync(join(x, 'raktui/package.blood')),
);
const run = promisify(execFile);
describe('drawn by RaktUI', { skip: !rakt && 'RAKTUI names no checkout of RaktUI', concurrency: 2 }, () => {
  const ui = async (file, ...how) =>
    (await run('node', ['ui.mjs', file, ...how], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })).stdout.trim();
  /** The app, and what is on its screen after what is done, less what only says a control's name again. */
  const app = async (file) => {
    const at = await ui(file);
    const name = file.split('/').pop().replace('.ui.bs', '');
    const does = async (steps, ...more) =>
      (
        await run(join(at, name), ['--assets', join(at, 'assets'), '--say', '--do', steps, ...more], {
          cwd: at,
          encoding: 'utf8',
        })
      ).stdout
        .trim()
        .split('\n');
    return async (steps, ...more) =>
      (await does(steps, ...more))
        .map((x) => x.replace(/^(button|text field|text|group|heading|dialog|switch|list item) /, ''))
        .filter((x, i, all) => x !== all[i - 1]);
  };

  test('the words are those of this RaktUI', async () => {
    const { stdout } = await run('node', ['languages/ui/blocks.mjs', rakt, '--check'], { cwd: ROOT, encoding: 'utf8' });
    assert.match(stdout, /1\d\d blocks/);
  });

  test('a list, what is typed, what is shown of it, and a component that remembers', async () => {
    const says = await app('examples/ui/today.ui.bs');
    const only = (all, ...these) => all.filter((x) => these.includes(x));
    const two = 'press New task,type Milk,key enter,type Bread,press Add';
    const [none, both, done, asks, thought, gone] = await Promise.all([
      says('press Add'),
      says(two),
      says(`${two},press Milk,press Done`),
      says(`${two},press Remove #2`),
      says(`${two},press Remove #2,wait 3100`),
      says(`${two},press Remove #2,press Really?`),
    ]);
    assert.ok(none.includes('Nothing here') && none.includes('Go outside.'));
    assert.deepEqual(only(both, 'Milk', 'Bread', 'Remove', 'Nothing here'), ['Milk', 'Remove', 'Bread', 'Remove']);
    assert.deepEqual(only(done, 'Milk', 'Bread'), ['Milk']);
    // The second row asks, and the first does not: each has a memory of its own.
    assert.deepEqual(only(asks, 'Remove', 'Really?'), ['Remove', 'Really?']);
    assert.deepEqual(only(thought, 'Remove', 'Really?'), ['Remove', 'Remove']);
    assert.deepEqual(only(gone, 'Milk', 'Bread'), ['Milk']);
  });

  test('a table of what is worked out, and of what something else has', async () => {
    const says = await app('test/apps/pick/parts.ui.bs');
    const [first, pick, other, bulk] = await Promise.all([
      says('wait 50'),
      says('press Pump,wait 200'),
      says('press Red,wait 200'),
      says('press Select row 1,wait 200,press Take,wait 200'),
    ]);
    const has = (all, ...these) => these.filter((x) => all.includes(x));
    assert.deepEqual(has(first, 'Red', 'Blue', 'Pump', 'Lamp', 'Chain', 'Chosen none'), ['Red', 'Pump', 'Chosen none']);
    assert.ok(pick.includes('Chosen Pump'), pick.join('\n'));
    assert.deepEqual(has(other, 'Pump', 'Chain', 'Bell'), ['Chain', 'Bell']);
    assert.ok(bulk.includes('Chosen Pump'), bulk.join('\n'));
  });

  test('what is done once a control has changed, and what a bare name is of', async () => {
    const says = await app('test/apps/pick/pick.ui.bs');
    const [first, road, mode, asks, yes, chosen, sent, noted] = await Promise.all([
      says('wait 50'),
      says('press Road'),
      says('press Mode,wait 200,key down,key enter,wait 200'),
      says('press Road,press Ask'),
      says('press Road,press Ask,press Yes'),
      says('press Which,wait 200,type Bl,wait 200,key down,key enter,wait 200'),
      says('press Which,wait 200,type Bl,wait 200,key down,key enter,wait 200,key enter,wait 200'),
      says('press Notes\\, if any,type é b,wait 50'),
    ]);
    assert.ok(noted.includes('Noted é b'), noted.join('\n'));
    // In a form Enter chooses from an open list, and sends the form once that is closed.
    assert.ok(chosen.includes('Which = Blue') && !chosen.some((x) => x.startsWith('Sent')), chosen.join('\n'));
    assert.ok(sent.includes('Sent 2'), sent.join('\n'));
    // Nothing is done before it changes, and opening a list changes nothing.
    assert.ok(
      first.includes('Changed 0') &&
        first.includes('Insured') &&
        first.includes('Road Blue') &&
        first.includes('Same Red') &&
        !first.includes('Both'),
    );
    assert.ok(road.includes('Changed 1') && road.includes('Same Blue') && !road.includes('Same Red'));
    assert.ok(mode.includes('Changed 10') && mode.includes('Both') && mode.includes('Chosen'));
    // The question, and under it what is said with it.
    assert.ok(asks.includes('Start it?') && asks.includes('All of them get a letter.') && asks.includes('Yes') && !asks.includes('Delete'));
    assert.ok(yes.includes('Changed 0') && !yes.includes('Start it?'));
  });

  test('what is done once a card is in another lane', async () => {
    const says = await app('test/apps/pick/lanes.ui.bs');
    const [one, two] = await Promise.all([
      says('press Move  Paint,wait 50,key space,wait 50,key right,wait 50,key space,wait 200'),
      says('wait 50'),
    ]);
    assert.ok(one.includes('Told Paint is doing'), one.join('\n'));
    assert.ok(two.includes('Told nothing'));
  });

  test('the screens of the club, with several loads of one API and none there to answer', async () => {
    process.env.CLUB_KEY = 'none';
    process.env.CLUB_URL = 'http://127.0.0.1:9/api';
    const says = await app('test/apps/club/evening.ui.bs');
    const all = await says('wait 300');
    assert.ok(all.includes('Season') && all.includes('Start the season') && all.includes('To play'), all.join('\n'));
  });

  test('components in components, a list that is changed, and a dialog', async () => {
    const says = await app('examples/ui/shop.ui.bs');
    const took = 'press Take #1,press Take #2,press Take #1';
    const [more, out, basket, less, asks, paid, nameless] = await Promise.all([
      says(`${took},press More #1`),
      says('press Take #3'),
      says(`${took},press Basket`),
      says(`${took},press Basket,press One less #1,press Remove #2`),
      says(`${took},press Basket,press Pay`),
      says(`${took},press Basket,press Pay,press Your name,type Asha,press Pay £3170`),
      says(`${took},press Basket,press Pay,press Pay £3170`),
    ]);
    assert.ok(more.includes('2 in the basket') && more.includes('steel') && more.filter((x) => x === 'More').length === 2);
    assert.ok(!out.some((x) => x.endsWith('in the basket')), 'what is sold out is not taken');
    assert.ok(basket.includes('2 at £640') && basket.includes('£3170'));
    assert.ok(less.includes('1 at £640') && less.includes('£640') && !less.includes('1 at £1890'));
    assert.ok(asks.includes('Who is it for?') && nameless.includes('Who is it for?'));
    assert.ok(
      paid.includes('Thank you, Asha') &&
        paid.includes('Heron 3') &&
        !paid.includes('Who is it for?') &&
        !paid.some((x) => x.endsWith('in the basket')),
    );
  });

  test('every block there is, and a hotel in the look of its own', async () => {
    const [gallery, hotel] = await Promise.all([app('examples/ui/gallery.ui.bs'), app('examples/ui/hotel.ui.bs')]);
    const [held, before, after, dark] = await Promise.all([
      gallery('press Holding'),
      hotel('wait 100'),
      hotel('press Count Nigel,wait 400,press Do come in,wait 400'),
      hotel('press Coffins,wait 200,press Draw the curtains,wait 400'),
    ]);
    assert.ok(held.includes('How long does it take?'));
    assert.ok(before.includes('Count Nigel') && !before.includes('Count Nigel is in'));
    assert.ok(after.includes('Count Nigel is in') && !after.includes('611 years old'));
    assert.ok(dark.includes('Dark again') && !dark.includes('There is a gap in the curtains of No. 9'));
  });

  test('a screen in a language that an app made up, with its words above the folder as well as in it', async () => {
    const beside = join(ROOT, 'examples/words');
    const apart = mkdtempSync(join(tmpdir(), 'bs-words-'));
    try {
      mkdirSync(join(apart, 'screens'));
      cpSync(join(beside, 'door.lang.bs'), join(apart, 'door.lang.bs'));
      for (const x of ['hotel.ui.bs', 'tonight.door.bs']) cpSync(join(beside, x), join(apart, 'screens', x));
      for (const at of [beside, join(apart, 'screens')]) {
        const seen = await (await app(join(at, 'hotel.ui.bs')))('wait 100');
        for (const x of ['Waiting to be invited in', 'Count Nigel', '611 years old', 'No. 9']) assert.ok(seen.includes(x), `${x} at ${at}`);
      }
      const door = join(apart, 'screens/tonight.door.bs');
      writeFileSync(door, readFileSync(door, 'utf8').replace('is 407', 'are 407'));
      const { stdout, stderr } = spawnSync(bs, ['check', door], { encoding: 'utf8' });
      assert.match(stdout + stderr, /:3:25: expected `is` here, and there is `are`: it goes `guest "…" is age and sleeps in "…"`/);
    } finally {
      rmSync(apart, { recursive: true, force: true });
    }
  });

  test('pages, a table, a form that is sent, and a look that is changed', async () => {
    const at = work('ui');
    const picture = join(at, 'look.png');
    writeFileSync(
      join(at, 'look.ui.bs'),
      `type Look = "lumen" | "mono"
state { look: Look = "lumen"  night: bool = false }
theme look=look teal dark=night
app "Looks" { col { segmented_control "Look" look  switch_row "Dark" night  text "{look}" } }
`,
    );
    const [says, looks] = await Promise.all([app('examples/ui/workshop.ui.bs'), app(join(at, 'look.ui.bs'))]);
    const [found, opened, ready, ordered, booked, dark] = await Promise.all([
      says('press Jobs,press Search jobs,type HERON'),
      says('press Jobs,press J-121'),
      says('press Jobs,press J-119,wait 400,press Ready to collect,wait 400'),
      says('press Stock,wait 200,press Order ten,wait 400'),
      says('press Book in,press Bike,type Kestrel,press Whose it is,type Asha,press Book in #2'),
      looks('press Dark,press Mono', '--picture', picture),
    ]);
    assert.ok(found.includes('2 shown') && found.includes('Amina Yusuf') && !found.includes('Devon Park'));
    assert.ok(opened.includes('Over by £90') && opened.some((x) => x.startsWith('Ring Tomas Lind')));
    assert.ok(ready.includes('Marked ready') && !ready.includes('Reference'), 'done from the drawer, which is gone then');
    assert.ok(ordered.includes('24 in stock') && ordered.includes('Only 3'), 'the one that was pressed, and no other');
    assert.ok(booked.includes('Asha is on the board.') && booked.some((x) => x.includes('Kestrel')));
    assert.ok(dark.includes('mono') && readFileSync(picture).length > 5000);
  });

  test('an app of several files and the API it asks', async () => {
    const at = work('bikes');
    cpSync(join(ROOT, 'examples/bikes'), at, { recursive: true, filter: (from) => !/\/(gen|\.blood|app\.db.*)$/.test(from) });
    const [says] = await Promise.all([app(join(at, 'shop.ui.bs')), run(bs, ['build', '--dev', '-o', 'gen/app'], { cwd: join(at, 'api') })]);
    // What stands between them, which knows what was asked, and refuses when it is told to.
    const asked = [];
    const free = createServer().listen(0, '127.0.0.1');
    await once(free, 'listening');
    const { port } = free.address();
    free.close();
    const between = createServer((q, a) => {
      let body = '';
      q.on('data', (d) => (body += d)).on('end', async () => {
        asked.push(`${q.method} ${q.url}${body && ` ${body}`}`);
        if (body.includes('Nobody'))
          return a.writeHead(422, { 'content-type': 'application/json' }).end('{"errors":{"id":["The last Roadster is gone."]}}');
        const got = await fetch(`http://127.0.0.1:${port}${q.url}`, {
          method: q.method,
          headers: { 'content-type': 'application/json' },
          body: body || undefined,
        });
        a.writeHead(got.status, { 'content-type': 'application/json' }).end(await got.text());
      });
    }).listen(0, '127.0.0.1');
    await once(between, 'listening');
    const api = spawn('./gen/app', { cwd: join(at, 'api'), env: { ...process.env, PORT: String(port), DATABASE: 'app.db' } });
    try {
      await Promise.race([once(api.stderr, 'data'), once(api, 'exit').then(() => assert.fail('the API ended'))]);
      process.env.SHOP_URL = `http://127.0.0.1:${between.address().port}/v1`;
      const take = (name) => `press Put in the basket #3,press Your name,type ${name},press Order Roadster,wait 100`;
      const [found, none, refused] = await Promise.all([
        says('press Search bikes,type tern,wait 500'),
        says('press Search bikes,type zz,wait 500'),
        says(take('Nobody')),
      ]);
      assert.ok(found.includes('Tern') && !found.includes('Roadster') && none.includes('No such bike'), found.join('\n'));
      assert.ok(
        refused.includes('Not ordered') && refused.includes('The last Roadster is gone.') && refused.includes('1 chosen'),
        refused.join('\n'),
      );
      asked.length = 0;
      const bought = await says(take('Amina'));
      assert.ok(
        bought.includes('Roadster is yours') && bought.includes('0 chosen') && bought.filter((x) => x === 'None left').length === 2,
        bought.join('\n'),
      );
      // What is on the screen is asked for again after a change.
      assert.deepEqual(asked, ['GET /v1/bikes?like=', 'POST /v1/orders {"id":3,"name":"Amina"}', 'GET /v1/bikes?like=']);
      process.env.SHOP_URL = 'http://127.0.0.1:1/v1';
      const down = await says('wait 50');
      assert.ok(down.includes('shop does not answer.') && down.includes('Try again') && down.includes('Nothing yet.'), down.join('\n'));
    } finally {
      delete process.env.SHOP_URL;
      api.kill();
      between.close();
    }
  });

  test('each is asked by the name it goes by, what is given hides the state, and a list with nothing in it needs no brackets', async () => {
    const at = work('ui');
    writeFileSync(
      join(at, 'w.ui.bs'),
      `type P { id: int  name: text  state: text  due: date? }
state { why: text = "one"  all: [P] = []  n: int = 0  asking: bool = false  only: text = "free" }
action fill {
  add all { id = 1  name = "Ann"  state = "free"  due = none }
  add all { id = 2  name = "Bo"   state = "let"   due = today() }
  add all { id = 3  name = "Cy"   state = "free"  due = date("2026-12-24") }
}
action bump(n: int) { why = "bumped {n}" }
action yes { asking = false  do bump(3) }
app "W" {
  button "Fill" { do fill }
  button "Ask" { asking = true }
  text "why {why} n {n}"
  Row all=[P { id = 9  name = "Zed"  state = "free" }]
  each p in all where p.state == "free" by p.id { text "free {p.name}" }
  each p in all where p.state == only && p.due != none by p.id { text "due {p.name} {p.due}" }
  dialog "Really" asking { form { input "Say" why } } footer { button "Yes" primary { do yes } }
}
component Row(all: [P]) { each a in all by a.id { text "row {a.name}" } }
`,
    );
    const says = await app(join(at, 'w.ui.bs'));
    const all = await says('press Fill,press Ask,press Say,key enter,wait 300');
    for (const x of ['why bumped 3 n 0', 'row Zed', 'free Ann', 'free Cy', 'due Cy 24 Dec 2026'])
      assert.ok(all.includes(x), `${x} is not in\n${all.join('\n')}`);
    assert.ok(!all.includes('row Ann') && !all.includes('free Bo'), all.join('\n'));
  });

  test('a choice that is emptied, a cell with nothing in it, and what a component was given to do beside the rest', async () => {
    const at = work('ui');
    writeFileSync(join(at, 'back.ui.bs'), 'component Back { button "Back" { go all } }\n');
    // By itself it knows no pages, and is held to those of whoever has the app.
    assert.equal(spawnSync(bs, ['check', join(at, 'back.ui.bs')], { encoding: 'utf8' }).status, 0);
    writeFileSync(
      join(at, 'z.ui.bs'),
      `import "back.ui.bs"
type Kind = "sweet" | "sour"
type Way = "up" | "down"
type P { id: int  name: text  due: date?  left: int? }
state {
  all: [P] = [P { id = 1  name = "Ann"  due = date("2026-12-24")  left = none }, P { id = 2  name = "Bo"  due = none  left = 3 }, P { id = 3  name = "Cy"  due = none  left = 44 }]
  kind: Kind? = "sour"  way: Way?  who: int?  on: bool = false  n: int = 0  said: text = ""
}
app "Z" {
  page all "All" {
    select "Kind" kind placeholder="Any" clearable
    row { switch_row "Loud" on { said = on ? "loud" : "quiet" }  segmented_control "Way" way clearable  each i in 1..n + 2 where i != 2 by i { text "row {i} {way ?? "-"}" } }
    select "Who" who { each p in all { item p.name = p.id } }
    text "kind {kind ?? "none"} n {n} {said} who {who ?? 0} of {join(all.name, "/")}"
    table "People" each p in all where p.id < 9 && p.name != "Cy" by p.id { column "Name" = p.name  column "Due" = p.due sortable  column "Left" = p.left sortable }
    Two kept=do more(2)
  }
  page other "Other" { Back }
}
action more(by: int) { n = n + by }
component Two(kept: action) { button "Both" { said = "both"  do kept } }
`,
    );
    const says = await app(join(at, 'z.ui.bs'));
    const all = await says(
      'press Both,wait 200,press Up,wait 200,press Down,wait 200,press Down,wait 200,press Loud,wait 200,press Kind,wait 200,press Clear,wait 200,press Who,wait 200,press Ann,wait 200',
    );
    assert.ok(!all.includes('44'), all.join('\n'));
    for (const x of ['kind none n 2 loud who 1 of Ann/Bo/Cy', '24 Dec 2026', '3', 'row 1 -', 'row 3 -'])
      assert.ok(all.includes(x), `${x} is not in\n${all.join('\n')}`);
    // What is chosen stands second, and one the other way round is told so.
    const turned = readFileSync(join(at, 'z.ui.bs'), 'utf8').replace('item p.name = p.id', 'item p.id = p.name');
    writeFileSync(join(at, 'turned.ui.bs'), turned);
    assert.match(
      spawnSync(bs, ['check', join(at, 'turned.ui.bs')], { encoding: 'utf8' }).stderr,
      /what is read stands first, and what is chosen by it after the `=`: `item p\.name = p\.id`/,
    );
    writeFileSync(join(at, 'back.ui.bs'), 'component Back { button "Back" { go al } }\n');
    assert.match(spawnSync(bs, ['check', join(at, 'z.ui.bs')], { encoding: 'utf8' }).stderr, /there is no page `al`; did you mean all\?/);
  });

  test('a table about what its component keeps for itself', async () => {
    const at = work('ui');
    mkdirSync(at, { recursive: true });
    const put = (more = '', begins = '0') =>
      writeFileSync(
        join(at, 'own.ui.bs'),
        `type P { id: int  name: text  left: int?  kind: "new" | "old" }
state { all: [P] = [P { id = 1  name = "Ann"  left = none  kind = "new" }, P { id = 2  name = "Bo"  left = 3  kind = "old" }, P { id = 3  name = "Cy"  left = 44  kind = "old" }] }
app "Z" { col { Stock  ${more} } }
component Stock {
  state { looking: text = ""  which: int?  least: int = ${begins} }
  input "Search" looking
  text "looking {looking} {which ?? 0} of {sum(all.left)}"
  button "More" { least = least + 1 }
  table "People" each p in all where contains(lower(p.name), lower(looking)) && (p.left ?? 0) >= least by p.id {
    column "Name" = p.name { button "See {p.name}" { which = p.id  looking = "" } }
    column "Left" = p.left
  }
}
`,
      );
    put('Stock');
    assert.match(
      spawnSync(bs, ['check', join(at, 'own.ui.bs')], { encoding: 'utf8' }).stderr,
      /own\.ui\.bs:5:3: a `table` or a `board` stands in one place/,
    );
    put();
    const says = await app(join(at, 'own.ui.bs'));
    const all = await says('press Search,type b,wait 200');
    assert.ok(all.includes('looking b 0 of 47') && all.includes('See Bo') && !all.includes('See Cy'), all.join('\n'));
    const seen = await says('press Search,type c,wait 200,press See Cy,wait 200,press More,wait 200');
    assert.ok(seen.includes('looking  3 of 47') && seen.includes('See Bo') && !seen.includes('See Ann'), seen.join('\n'));
  });

  test('a table about what its component is handed, from one component to the next', async () => {
    const at = work('ui');
    mkdirSync(at, { recursive: true });
    const put = (draws, least = '4') =>
      writeFileSync(
        join(at, 'handed.ui.bs'),
        `type Box { id: int  who: text  kilos: int }
type Trip { id: int  code: text  boxes: [Box] }
state {
  trips: [Trip] = [Trip { id = 1  code = "A1"  boxes = [Box { id = 1  who = "Ann"  kilos = 4 }, Box { id = 2  who = "Bo"  kilos = 9 }] }, Trip { id = 2  code = "B2"  boxes = [Box { id = 3  who = "Cy"  kilos = 7 }] }]
  opened: Trip?  picked: text = "-"
}
app "Z" {
  row { each t in trips by t.id { button "Open {t.code}" { opened = t } } }
  text "picked {picked}"
  ${draws}
}
component Deck(trip: Trip, least: int) { text "Trip {trip.code}"  Boxes trip=trip over=least + 1 }
component Boxes(trip: Trip, over: int) {
  table "Boxes" each b in trip.boxes where b.kilos > over by b.id {
    column "Who" { button "Pick {b.who}" { picked = b.who } }
    column "Kilos" = b.kilos sortable
  } else { empty_state "Nothing heavy" }
}
component Unused(trip: Trip) { table "Boxes" each b in trip.boxes by b.id { column "Who" = b.who } }
`.replace('least + 1', `least + ${least}`),
      );
    const wrong = () => spawnSync(bs, ['check', join(at, 'handed.ui.bs')], { encoding: 'utf8' }).stderr;
    put('each t in trips by t.id { Deck trip=t least=1 }');
    assert.match(
      wrong(),
      /handed\.ui\.bs:14:3: a `table` remembers what is done in it, so it stands in one place, and an `each` would draw it for each/,
    );
    put('if opened { Deck trip=opened least=1  Deck trip=opened least=2 }');
    assert.match(wrong(), /handed\.ui\.bs:14:3: a `table` remembers how it was sorted .* is drawn in more/);
    put('if opened { let heavy = 1  Deck trip=opened least=heavy }');
    const says = await app(join(at, 'handed.ui.bs'));
    const one = await says('press Open A1,wait 200,press Pick Bo,wait 200');
    assert.ok(one.includes('Trip A1') && one.includes('picked Bo') && !one.includes('Pick Ann'), one.join('\n'));
    const two = await says('press Open A1,wait 200,press Open B2,wait 200');
    assert.ok(two.includes('Trip B2') && two.includes('Pick Cy') && !two.includes('Pick Bo'), two.join('\n'));
  });

  test("the cheat sheet's screens", async () => {
    const at = work('ui');
    const sheet = readFileSync(join(ROOT, 'CHEATSHEET.md'), 'utf8');
    writeFileSync(join(at, 'orders.ui.bs'), /```\n(\/\/ orders\.ui\.bs.*?)```/s.exec(sheet)[1]);
    const says = await app(join(at, 'orders.ui.bs'));
    const all = await says('press New order,press Who for,type Asha,press Take it,press Asha');
    assert.ok(
      all.includes('Taken') && all.includes('Order') && all.includes('By') && all.filter((x) => x === 'Asha').length > 1,
      all.join('\n'),
    );
  });

  test('a block that is handed on through three components, with what stands around each', async () => {
    const at = work('ui');
    mkdirSync(at, { recursive: true });
    writeFileSync(
      join(at, 'deep.ui.bs'),
      `type One { id: int  word: text }
state { n: int = 1  all: [One] = [One { id = 1  word = "p" }, One { id = 2  word = "q" }] }
app "Deep" {
  each one in all by one.id { button one.word ghost { after 1s { one.word = "{one.word}!"  after 1s { delete all where id == $one.id } } } }
  let word = "in {n}"
  Outer title="a" { row { card { text word  Outer title=word { row { text "{word} and {n}"  button "more" { n = n + 1 } } } } } }
}
component Outer(title: text) {
  state { open: bool = false }
  Inner { row { text title  if open { slot }  button "open {title}" { open = !open } } }
}
component Inner { col { row { slot } } }
`,
    );
    const says = await app(join(at, 'deep.ui.bs'));
    // What is done later is about the same one, though another went from before it.
    const pressed = 'press p,wait 600,press q,wait 500';
    const [first, one, two, none, deep] = await Promise.all([
      says('wait 50'),
      says(pressed),
      says(`${pressed},wait 1100`),
      says(`${pressed},wait 2100`),
      says('press open a,press open in 1,press more'),
    ]);
    assert.deepEqual(first, ['p', 'q', 'a', 'open a']);
    assert.deepEqual(one.slice(0, 2), ['p!', 'q']);
    assert.deepEqual(two.slice(0, 2), ['q!', 'a']);
    assert.equal(none[0], 'a');
    assert.deepEqual(deep.slice(2), ['a', 'in 2', 'in 2 and 2', 'more', 'open in 2', 'open a']);
  });

  test('the same app on a page', async () => {
    const at = await ui('examples/ui/today.ui.bs', '--canvas');
    const has = WebAssembly.Module.exports(new WebAssembly.Module(readFileSync(join(at, 'app.wasm')))).map((x) => x.name);
    for (const x of ['page_open', 'page_turn', 'page_dress', 'page_finger']) assert.ok(has.includes(x), x);
    assert.match(readFileSync(join(at, 'index.html'), 'utf8'), /<title>Today<\/title>/);
    assert.match(readFileSync(join(at, 'js/host.js'), 'utf8'), /page_day\(\)/);
  });
});
