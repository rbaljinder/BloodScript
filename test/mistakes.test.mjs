/** More than one mistake at a time: every one that is there, and none that only follows from another. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const split = (text) => (text.trim() ? text.trim().split('\n\n') : []);

/** Where each mistake is and what it says, as `LINE: SAID`. */
function said(dir, name, text) {
  if (text) writeFileSync(join(dir, name), text);
  const { stderr } = spawnSync(compiler(), ['check', name], { cwd: dir, encoding: 'utf8' });
  return split(stderr).map((x) => {
    const [, line, what] = /^\S+?:(\d+):\d+: (.*)/.exec(x) ?? assert.fail(x);
    return `${line}: ${what}`;
  });
}

test('each language says all that is wrong with a file, in its order', () => {
  const dir = work('mistakes');
  const page = `type Car { make: text  price: int  note: text? }

component Card(car: Car, note: text?) {
  div class="card" {
    h2 { = car.mkae }
    p { "{car.price} {nope}" }
    if note { p { = note } }
  }
  a href=(3) { "go" }
}

component List(cars: [Car]) {
  ul { each car in cars by car.make { li { Card car=car nte="x" } } }
}
`;
  assert.deepEqual(said(dir, 'car.page.bs', page), [
    '5: Car has no `mkae`; did you mean make?',
    '6: there is no `nope` here; did you mean note?',
    '9: `href` takes a text, and this is int',
    '13: Card takes no `nte`; did you mean note?',
  ]);
  // What cannot be parsed, beside what can.
  assert.deepEqual(
    said(
      dir,
      'half.page.bs',
      'component A(a: text) {\n  p { = }\n}\n\ncomponent B(b: text) {\n  p { "{b}" }\n}\n\ncomponent C(c text) { p { = c } }\n',
    ),
    ['2: expected a value here, and there is `}`', '9: expected `:` here, and there is `text`'],
  );
  assert.deepEqual(said(dir, 'bare.page.bs', 'component A(a, b: text) { p { = b } }\n'), ['1: say what `a` is, as `a: int`']);

  assert.deepEqual(
    said(
      dir,
      'post.rules.bs',
      'type Parcel { country: text  total: int }\n\nrules carrier(p: Parcel) -> text {\n  when p.contry == "NO" -> "post"\n  else -> "dhl"\n}\n\nrules fee(sum: int) -> int {\n  when sume > 100 -> 0\n  else -> 1\n}\n\nrules tip(cents: int) -> int {\n  else -> "ten"\n}\n',
    ),
    [
      '4: Parcel has no `contry`; did you mean country?',
      '9: there is no `sume` here; did you mean sum?',
      '14: expected int here, and this is text',
    ],
  );
  assert.deepEqual(
    said(
      dir,
      'shop.model.bs',
      'table Car {\n  make: text\n  price: intt\n}\n\nquery cars(brand: text) -> [Car] { from Car  where make == brnd }\nquery count_of() -> int { from Car  count() }\nchange sell(which: int) -> bool { delete Car where id == wich }\n',
    ),
    [
      '3: there is no type `intt`; did you mean int?',
      '6: there is no `brnd` here; did you mean $brand?',
      '8: there is no `wich` here; did you mean $which?',
    ],
  );
  assert.deepEqual(
    said(
      dir,
      'api.route.bs',
      '// Two.\npost "/hello" (name: text) { reply "Hi {nmae}" }\n\npost "/ask" (name: text, size: int) {\n  check size: sze > 0 else "No."\n  reply name\n}\n',
    ),
    ['2: there is no `nmae` here; did you mean name?', '5: there is no `sze` here; did you mean size?'],
  );
  assert.deepEqual(
    said(
      dir,
      'background.flow.bs',
      'type Order { code: text  total: int }\n\nflow big from topic "sold" as it: Order\n  -> require it.totl > 100\n  -> to queue "big" with it\n\nflow small from topic "sold" as order: Order\n  -> require ordr.total < 10\n  -> to queue "small" with order\n',
    ),
    ['4: Order has no `totl`; did you mean total?', '8: there is no `ordr` here; did you mean order?'],
  );
  assert.deepEqual(
    said(
      dir,
      'one.route.bs',
      'type Ask { name: text  size: int }\n\napi "/api" {\n  get "/hello/{name}" -> "Hi {nmae}"\n  get "/size/{size: int}" -> size + szie\n}\n',
    ),
    ['4: there is no `nmae` here; did you mean name?', '5: there is no `szie` here; did you mean size?'],
  );
});

test("a language of one's own says all that is wrong with it, and with what is written in it", () => {
  const dir = work('mistakes-own');
  cpSync(join(ROOT, 'examples/desk/form.lang.bs'), join(dir, 'form.lang.bs'));
  const form =
    'form contact "Write to us" {\n  field name: txet "Your name"\n  field order: int "Order"\n  field message: textt "Message"\n}\n';
  assert.deepEqual(said(dir, 'contact.form.bs', form), [
    '2: there is no type `txet`; did you mean text?',
    '4: there is no type `textt`; did you mean text?',
  ]);
  const lang = readFileSync(join(dir, 'form.lang.bs'), 'utf8')
    .replace('{ = $labl', '{ = $label')
    .replace('says:expr', 'says:exrp')
    .replace('  label {\n    $label', '  label {\n    $labl');
  assert.deepEqual(said(dir, 'form.lang.bs', lang).length, 2);
  const small = (words) => `language week\nstart top\ntop week = name:name {day}\n${words}\n`;
  const view = 'component $Name { $each _ in days { p { "$word" } } }';
  writeFileSync(join(dir, 'week.lang.bs'), small(`day _ =\nwrite week as page { ${view} }`).replace(' {day}', ' days:{day}'));
  assert.deepEqual(said(dir, 'a.week.bs', 'week a { Monday Tuesday }'), [], 'a line may be any word and no more');
  assert.deepEqual(
    said(dir, 'week.lang.bs', small(`day _ =\nwrite week as page { import "x.page.bs"  ${view} }`).replace(' {day}', ' days:{day}')),
    ["5: a language's own writing imports nothing: the source that needs a file imports it"],
  );
});

test('an app says what is wrong with each of its files, and nothing of a file that only imports one', () => {
  const dir = work('mistakes-app');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  put('package.blood', 'Package { name: "app"\n entry: "app.main" }\n');
  put('main.blood', 'namespace app\n\npub fn main() -> u8 { 0 }\n');
  put(
    'car.page.bs',
    'type Car { make: text }\ncomponent Card(car: Car) { p { = car.mkae } }\ncomponent Two(car: Car) { p { = caar.make } }\n',
  );
  put('fee.rules.bs', 'rules fee(sum: int) -> int {\n  when sume > 100 -> 0\n  else -> 1\n}\n');
  put('list.page.bs', 'import "car.page.bs"\ncomponent List(cars: [Car]) { each car in cars { Card car=car } }\n');
  const { status, stderr } = spawnSync(compiler(), ['check'], { cwd: dir, encoding: 'utf8' });
  assert.equal(status, 1);
  assert.deepEqual(
    split(stderr)
      .map((x) => x.split('\n')[0])
      .sort(),
    [
      'car.page.bs:2:38: Car has no `mkae`; did you mean make?',
      'car.page.bs:3:33: there is no `caar` here; did you mean car?',
      'fee.rules.bs:2:8: there is no `sume` here; did you mean sum?',
    ],
  );
});

test('a mistake in one query, rule or component hides none in the next, and a rule of another file is told of', () => {
  const dir = work('mistakes-next');
  assert.deepEqual(
    said(
      dir,
      'car.model.bs',
      `table Car { make: text  price: int  sold: time? }

query dear(over: int) -> [Car] { from Car  where prize > $over }
change sell(id: int, at: time) { update Car { sould = $at } where id == $id }
query top() -> int { from Car  max(price) }
query slow(at: time) -> [Car] { from Car  where minutes(sold, $at) > 5 }
`,
    ),
    [
      '3: there is no `prize` here; did you mean price?',
      '4: Car has no column `sould`; did you mean sold?',
      '5: this answers with int?, as there may be no row, and not int',
      '6: expected time here, and this is time?: say what stands in with `??`',
    ],
  );
  writeFileSync(join(dir, 'fee.rules.bs'), 'rules fee(n: int) -> int { when n > 3 -> 0 because "Many."  else -> 1 because "Few." }\n');
  assert.deepEqual(said(dir, 'pay.route.bs', 'api { get "/{n: int}" { reply explain(fee(n)).reason } }\n'), [
    '1: there is no function `fee` here, and fee.rules.bs has it: `import "fee.rules.bs"`',
  ]);
});

test('a column that is left out is told of where a list needs it, and not again where it is read', () => {
  assert.deepEqual(
    said(
      work('mistakes-column'),
      'bill.model.bs',
      `table Client { name: text  bills: [Bill] }
table Bill { amount: number }
type Share { client_id: int  owed: number }

query owing() -> [Share] { from Bill  group client_id  let owed = sum(amount) }
`,
    ),
    ['1: Bill has no column that points at a Client'],
  );
});

test('a component that is misspelt is told of once, and not on each line of its block', () => {
  assert.equal(
    said(
      work('mistakes-block'),
      'code.ui.bs',
      `state { code: text = ""  step: text = "code" }

app "Code" { col {
  buttonq "Go on" primary {
    if len(code) == 6 {
      do enter_code(trim(code)) { step = "in" }
    } else {
      do enter_backup(trim(code)) { step = "in" }
    }
  }
} }
`,
    ).length,
    1,
  );
});

/** One mistake somewhere in a source: a name misspelt, a mark or a line left out. */
function* mistakes(src) {
  const code = src.replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
  for (const m of code.matchAll(/[A-Za-z_]\w*/g)) yield `${src.slice(0, m.index)}${m[0]}q${src.slice(m.index + m[0].length)}`;
  for (const m of code.matchAll(/[{}()[\]:=",.]/g)) yield src.slice(0, m.index) + src.slice(m.index + 1);
  let at = 0;
  for (const line of src.split('\n')) {
    // Of a line that has several columns, `said: date?  shift: int`, one is left out at a time: all of them are as many mistakes.
    const parts = /^ +\w+: (?:[^{}()]|\(\))* {2}\w+: (?:[^{}()]|\(\))*$/.test(line) ? [...line.matchAll(/\w+: .*?(?= {2}|$)/g)] : [];
    if (parts.length) for (const p of parts) yield src.slice(0, at + p.index) + src.slice(at + p.index + p[0].length);
    else if (line.trim()) yield src.slice(0, at) + src.slice(at + line.length + 1);
    at += line.length + 1;
  }
}

test('one mistake is said once', async () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (['gen', 'dist', 'public', 'node_modules'].includes(name) || name.startsWith('.')) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.\w+\.bs$/.test(name)) files.push(relative(ROOT, path));
    }
  };
  for (const from of ['examples', 'test/apps']) walk(join(ROOT, from));
  // One in so many, another each time a source changes; `EVERY=1` takes all, for some minutes.
  const every = Number(process.env.EVERY ?? 23);
  const jobs = files
    .flatMap((file) => [...mistakes(readFileSync(join(ROOT, file), 'utf8'))].map((text) => ({ file, text })))
    .filter((_, i) => i % every === 0);
  const twice = [];
  let one = 0;
  await Promise.all(
    [0, 1].map(async () => {
      const dir = work('mistakes-one');
      for (const from of ['examples', 'test/apps']) {
        mkdirSync(join(dir, from), { recursive: true });
        cpSync(join(ROOT, from), join(dir, from), {
          recursive: true,
          filter: (path) => !/\/(gen|public|node_modules|dist|\.blood)(\/|$)/.test(path),
        });
      }
      for (let job = jobs.pop(); job; job = jobs.pop()) {
        const was = readFileSync(join(dir, job.file));
        writeFileSync(join(dir, job.file), job.text);
        const err = await new Promise((done) => {
          let all = '';
          const run = spawn(compiler(), ['check', job.file], { cwd: dir });
          run.stderr.on('data', (d) => (all += d));
          run.on('close', (_, signal) => done(signal ? `${signal}\n\n` : all));
        });
        writeFileSync(join(dir, job.file), was);
        if (split(err).length > 1) twice.push(err);
        else if (err) one += 1;
      }
    }),
  );
  assert.deepEqual(twice, []);
  assert.ok(one > 200, `only ${one}`);
});

test('what goes with a row, and what an API is sent and answers', () => {
  const dir = work('mistakes-api');
  const model = (post, card, by = 'by.name') => `table Person { email: text unique  name: text  secret: secret  posts: [Post] }
table Post { by: Person cascade  title: text${post}  tags: [Tag] }
table Tag { post: Post cascade  name: text }
type Card { title: text  tags: [${card}]  by: Byline }
type Byline { name: text }
query posts(like: text?, limit: int = 20) -> [Card] {
  from Post
  where title == $like if $like
  let tags = tags.name
  let ${by} = upper(by.name)
  limit $limit
}
query person(id: int) -> Person? { from Person  where id == $id }
`;
  assert.deepEqual(said(dir, 'a.model.bs', model(' cascade', 'text')), [
    '2: `cascade` is for what points at a row, which goes when that one does: `article: Article cascade`',
  ]);
  assert.deepEqual(said(dir, 'a.model.bs', model('', 'int')), ['9: this is [text], and `tags` of Card is [int]']);
  assert.deepEqual(said(dir, 'a.model.bs', model('', 'text', 'by.loud')), [
    '10: Card has no `by.loud`: add it there, or go by it in a line below',
  ]);
  assert.deepEqual(said(dir, 'a.model.bs', model('', 'text')), []);

  const route = (calls) => `import "a.model.bs"
auth me = person { login "/in" }
page "/in" "In" public redirect "/"
page "/" "Front" public redirect "/in"
api "/api" cors auth else "is missing" {
  ${calls.join('\n  ')}
}
`;
  const right = 'get "/posts" (like: text?) public -> total(posts(like))';
  assert.deepEqual(
    said(
      dir,
      'a.route.bs',
      route(['get "/posts" (like: text?) public -> total(posts(like, 5, 6))', 'put "/a" (name: text?) in person { reply sent.nme }']),
    ),
    ['6: `posts` takes 2, and this gives 3', '7: this has no `nme`; did you mean name?'],
  );
  assert.deepEqual(said(dir, 'a.route.bs', route([right, 'put "/b" (name: text?) { check nobody: name else "no" }'])), [
    '7: what is asked has no `nobody`',
  ]);
  assert.deepEqual(said(dir, 'a.route.bs', route([right, 'put "/b" (name: text?) { check name: name else "no" status 200 }'])), [
    '7: what is not right has a status from 400 to 499, written out: `status 409`',
  ]);
  assert.deepEqual(
    said(
      dir,
      'a.route.bs',
      route([right, 'put "/b" (name: text?) in person { check nobody: name else "no" status 409  reply sent.name }']),
    ),
    [],
  );
  assert.match(said(dir, 'a.config.bs', 'config { home: text = "x" }\n')[0], /^1: `HOME` is set on most machines already/);
});
