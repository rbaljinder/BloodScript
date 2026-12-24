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
      'type Parcel { country: text  total: int }\n\nrules carrier(p: Parcel) -> text {\n  when p.contry == "NO" then "post"\n  otherwise "dhl"\n}\n\nrules fee(sum: int) -> int {\n  when sume > 100 then 0\n  otherwise 1\n}\n\nrules tip(cents: int) -> int {\n  otherwise "ten"\n}\n',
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
      'table Car {\n  make: text\n  price: intt\n}\n\nquery cars(brand: text) -> [Car] { from Car  where make == brnd }\nquery count_of() -> int { from Car  count }\nchange sell(which: int) -> bool { delete Car where id == wich }\n',
    ),
    [
      '3: there is no type `intt`; did you mean int?',
      '6: there is no `brnd` here; did you mean brand?',
      '8: there is no `wich` here; did you mean which?',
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
      'after.flow.bs',
      'type Order { code: text  total: int }\n\nflow big from topic "sold" as it: Order\n  -> given it.totl > 100\n  -> to queue "big" with it\n\nflow small from topic "sold" as order: Order\n  -> given ordr.total < 10\n  -> to queue "small" with order\n',
    ),
    ['4: Order has no `totl`; did you mean total?', '8: there is no `ordr` here; did you mean order?'],
  );
  assert.deepEqual(
    said(
      dir,
      'one.route.bs',
      'type Ask { name: text  size: int }\n\napi "/api" {\n  get "/hello/{name}" (name: text) -> "Hi {nmae}"\n  get "/size/{size}" (size: int) -> size + szie\n}\n',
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
  put('fee.rules.bs', 'rules fee(sum: int) -> int {\n  when sume > 100 then 0\n  otherwise 1\n}\n');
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

query dear(over: int) -> [Car] { from Car  where prize > over }
change sell(id: int, at: time) { update Car { sould = at } where Car.id == id }
query top() -> int { from Car  max price }
query slow(at: time) -> [Car] { from Car  where minutes(sold, at) > 5 }
`,
    ),
    [
      '3: there is no `prize` here; did you mean price?',
      '4: Car has no column `sould`; did you mean sold?',
      '5: this answers with int?, as there may be no row, and not int',
      '6: expected time here, and this is time?: say what stands in with `??`',
    ],
  );
  writeFileSync(join(dir, 'fee.rules.bs'), 'rules fee(n: int) -> int { when n > 3 then 0 because "Many."  otherwise 1 because "Few." }\n');
  assert.deepEqual(said(dir, 'pay.route.bs', 'api "" { get "/{n}" (n: int) { reply fee_why(n).because } }\n'), [
    '1: there is no function `fee_why` here, and fee.rules.bs has it: `import "fee.rules.bs"`',
  ]);
});

/** One mistake somewhere in a source: a name misspelt, a mark or a line left out. */
function* mistakes(src) {
  const code = src.replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
  for (const m of code.matchAll(/[A-Za-z_]\w*/g)) yield `${src.slice(0, m.index)}${m[0]}q${src.slice(m.index + m[0].length)}`;
  for (const m of code.matchAll(/[{}()[\]:=",.]/g)) yield src.slice(0, m.index) + src.slice(m.index + 1);
  let at = 0;
  for (const line of src.split('\n')) {
    if (line.trim()) yield src.slice(0, at) + src.slice(at + line.length + 1);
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
