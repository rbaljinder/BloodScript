/** Languages of one's own: what one writes, and where a mistake in one, or in a file of one, is placed. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const desk = join(ROOT, 'examples/desk');
const run = (cwd, ...args) => {
  const { status, stdout, stderr } = spawnSync(bs, args, { cwd, encoding: 'utf8' });
  return { status, stdout, stderr };
};
const copy = (name) => {
  const dir = work(name);
  for (const file of readdirSync(desk)) if (file.endsWith('.bs')) cpSync(join(desk, file), join(dir, file));
  return dir;
};
/** The first line said of `check` once `from` is `to` in `file`. */
const wrong = (file, from, to, check = 'contact.form.bs') => {
  const dir = copy('own');
  const was = readFileSync(join(dir, file), 'utf8');
  assert.ok(was.includes(from), from);
  writeFileSync(join(dir, file), was.replace(from, to));
  return run(dir, 'check', check).stderr.split('\n')[0];
};

test('a mistake in a file is placed in it', () => {
  for (const [from, to, says] of [
    ['field order', 'feild order', '4:3: `feild` is not a word here; did you mean field? (field, note)'],
    ['order: int', 'order: itn', '4:16: there is no type `itn`; did you mean int?'],
    ['field order', 'field name', '4:9: `name` is already a field of ContactSent'],
    ['field order', 'field id', '4:9: `id` is already a field of Contact'],
    ['"We answer within a day."', 'wen(1)', '2:8: there is no function `wen`; did you mean len?'],
  ])
    assert.equal(wrong('contact.form.bs', from, to), `contact.form.bs:${says}`, to);
});

test('a mistake in the language is placed in the language', () => {
  for (const [from, to, says] of [
    ['= $says', '= $say', 'form.lang.bs:54:28: there is no slot `say` here; did you mean says?'],
    ['write field', 'write feild', 'form.lang.bs:44:7: there is no word `feild`; did you mean field?'],
    [
      'as model',
      'as modl',
      'form.lang.bs:14:15: a language writes one of html rules model flow resource web config style ui app blood, not `modl`',
    ],
    [
      'write note as html { p { = $says } }',
      '',
      'form.lang.bs:31:7: `note` may be in this block, and nothing says what it writes: add `write note as html { … }`',
    ],
    // What only shows once it is written is said of the file, with the line of the language that wrote it.
    ['h2 {', 'h22 {', 'contact.form.bs:1:1: there is no element `h22`; did you mean h2? (html written by form.lang.bs:30)'],
    ['sort id desc', 'sort idd desc', 'contact.form.bs:1:1: there is no `idd` here; did you mean id? (model written by form.lang.bs:20)'],
  ])
    assert.equal(wrong('form.lang.bs', from, to), says, to);
});

const DOOR = `language door
start top
top door = name:name title:text body:{line}
line guest = who:text "is" age:int "and" "sleeps" "in" coffin:text [wood:"oak" | "pine"] [since:date]
unique guest.coffin: "a coffin sleeps one"
write door as html { component $Name { h1 { = $title } $body } }
write guest as html { p { "$who, $age, $coffin" $if wood { " $wood" } $if since { " since $since" } } }
`;

test('a value is held to the type of its slot, and no two are the same where one has to be', () => {
  const dir = work('own-held');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  put('door.lang.bs', DOOR);
  put('ages.rules.bs', 'rules old(n: int) -> int {\n  else -> n * 100\n}\n');
  const said = (...lines) => {
    put('t.door.bs', `import "ages.rules.bs"\nfn half(n: int) -> number = n / 2\ndoor tonight "Waiting" {\n${lines.join('\n')}\n}\n`);
    return run(dir, 'check', 't.door.bs')
      .stderr.split('\n')
      .filter((x) => x.startsWith('t.door.bs:'))
      .map((x) => x.slice('t.door.bs:'.length));
  };
  const nigel = 'guest "Nigel" is 611 and sleeps in "No. 9"';
  // What it imports, a sum, and what may be left out.
  assert.deepEqual(said(nigel, 'guest "Mo" is old(4) + 7 and sleeps in "No. 4" "oak" date("1890-10-01")'), []);
  for (const [line, says] of [
    ['guest "Mo" is "very" and sleeps in "No. 4"', '5:16: expected int for `age`, and this is text'],
    ['guest "Mo" is half(4) and sleeps in "No. 4"', '5:15: expected int for `age`, and this is number'],
    ['guest "Mo" is it.age and sleeps in "No. 4"', '5:15: there is no `it` here'],
    ['guest "Mo" is 5 and sleeps in "No. 4" "oka"', '5:40: "oka" is none of "oak" | "pine"; did you mean oak?'],
    ['guest "Mo" is 5 and sleeps in "No. 4" oak', '5:39: a text goes in quotes: "oak"'],
    ['guest "Mo" is 5 and sleeps in "No. 9"', '5:32: line 4 has this coffin already: a coffin sleeps one'],
    [
      'guest 5 is 5 and sleeps in "No. 4"',
      '5:7: expected a text here, and there is `5`: it goes `guest "…" is age and sleeps in "…" [wood] [since]`',
    ],
  ])
    assert.deepEqual(said(nigel, line), [says], line);
  // One has nothing to do with another, so all are said.
  assert.deepEqual(
    said(
      nigel,
      'guest "A" is "a" and sleeps in "No. 1"',
      'guest "B" is 5 and sleeps in "No. 9"',
      'guest "C" is 5 and sleeps in "No. 3" "elm"',
    ).map((x) => x.split(':')[0]),
    ['5', '6', '7'],
  );
});

test('a slot that says more than it can, and what is said to be unique and is nowhere', () => {
  const dir = work('own-slots');
  for (const [from, to, says] of [
    ['age:int', 'age:expr:int', '4:36: a slot is `name:KIND` and no more: one held to a type has that as its kind, `age:int`'],
    ['age:int', 'age:expr<int>', '4:36: a slot is `name:KIND` and no more: one held to a type has that as its kind, `age:int`'],
    ['age:int', 'age:itn', /^4:32: a slot holds a name, .*; did you mean int\?$/],
    [' | "pine"', '', /^4:74: with one text there is nothing to choose/],
    ['"pine"', '"oak"', '4:82: "oak" is one of these already'],
    ['unique guest.coffin', 'unique guest.cofin', '5:14: `guest` has no name or value `cofin`; did you mean coffin?'],
    ['unique guest.coffin', 'unique gest.coffin', '5:8: there is no word `gest`; did you mean guest?'],
    ['unique guest.coffin', 'unique guest coffin', '5:1: what no two may have the same is told as `unique WORD.SLOT: "why"`'],
  ]) {
    writeFileSync(join(dir, 'door.lang.bs'), DOOR.replace(from, to));
    const got = run(dir, 'check', 'door.lang.bs').stderr.split('\n')[0].slice('door.lang.bs:'.length);
    if (says instanceof RegExp) assert.match(got, says, to);
    else assert.equal(got, says, to);
  }
});

test('what a file of one gives is typed where it is imported', () => {
  assert.equal(
    wrong('desk.route.bs', '(name, order,', '(name, ordr,', 'desk.route.bs'),
    'desk.route.bs:15:46: there is no `ordr` here; did you mean order?',
  );
  assert.equal(
    wrong('desk.route.bs', '(name, order,', '(name, name,', 'desk.route.bs'),
    'desk.route.bs:15:46: expected int here, and this is text',
  );
});

test('a file whose language is nowhere, and one in a folder below it', () => {
  const dir = work('own-where');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  put('a.htm.bs', '');
  assert.match(
    run(dir, 'check', 'a.htm.bs').stderr,
    /there is no htm\.lang\.bs beside it or above to say what `htm` is; did you mean html\?/,
  );
  put('package.blood', '');
  mkdirSync(join(dir, 'deep/er'), { recursive: true });
  cpSync(join(desk, 'form.lang.bs'), join(dir, 'form.lang.bs'));
  cpSync(join(desk, 'callback.form.bs'), join(dir, 'deep/er/callback.form.bs'));
  assert.deepEqual(run(dir, 'check', 'deep/er/callback.form.bs'), { status: 0, stdout: '', stderr: '' });
  put('empty.lang.bs', 'language empty\nstart top\ntop a =\n');
  assert.match(run(dir, 'check', 'empty.lang.bs').stderr, /nothing here says what the words write/);
});

test('a source may have types, functions and imports beside its own words', () => {
  const dir = work('own-more');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  put('tax.rules.bs', 'rules tax(sum: int) -> int {\n  when sum > 100 -> sum - 100\n  else -> 0\n}\n');
  put(
    'price.lang.bs',
    `language price
start top
top price = name:name of:type "=" is:expr
write price as rules { fn $name(it: $of) -> int = $is  fn \${name}_twice(it: $of) -> int = $is * 2 }
write price as html { component $Name(it: $of) { p { "$name: {$name(it)}" } } }
`,
  );
  put(
    'shop.price.bs',
    'import "tax.rules.bs"\ntype Basket { sum: int }\nfn with_tax(b: Basket) -> int = b.sum + tax(b.sum)\nprice total Basket = with_tax(it) + 1\n',
  );
  const text = run(dir, 'expand', 'shop.price.bs').stdout;
  assert.match(text, /^\/\/ rules\n/);
  assert.match(text, /fn total_twice\(it: Basket\) -> int = \(with_tax\(it\) \+ 1\) \* 2/);
  const { stdout, stderr } = run(dir, 'blood', 'shop.price.bs');
  assert.equal(stderr, '');
  assert.equal(stdout.match(/^namespace /gm).length, 1);
  assert.equal(stdout.match(/pub struct Basket /g).length, 1);
  assert.match(stdout, /tax\.rules\.tax\(/);
});

test('a page of one has its React twin', () => {
  const dir = copy('own-react');
  const { status, stderr } = run(dir, 'html', 'contact.form.bs', 'out');
  assert.equal(status, 0, stderr);
  assert.match(readFileSync(join(dir, 'out/contact.js'), 'utf8'), /function ContactForm/);
  assert.match(readFileSync(join(dir, 'out/contact.d.ts'), 'utf8'), /ContactListProps/);
});

test('a language may write Blood, which Blood types on the lines of the source', () => {
  const dir = work('own-blood');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  const lang = `language price
start top

// What something costs, step by step.
top price = name:name of:type "=" is:expr [named says:expr] body:{step}
step over = limit:expr adds:expr
step note = says:expr

write price as blood {
  /// Every $name: a comment goes nowhere, { or not.
  pub fn $name(it: $of) -> i64 {
    let sum: i64 = $is
    $body
    sum
  }

  $if says { pub const \${name}_named: str = $says }

  pub struct \${Name}Line {
    pub sum: i64
    pub said: str
  }

  pub fn \${name}_line(it: $of) -> \${Name}Line {
    let sum = $name(it)
    let mark: u8 = if sum
      > 100 { '{' } else { '"' }
    let half = std.text.join([
      "$$sum"
      "half is \${is}"
    ], ", ")
    match mark {
      '{' => \${Name}Line {
        sum
        said: "$name: $$half \\"{\\""
      }
      _ => \${Name}Line { sum, said: half }
    }
  }
}
write over as blood { if sum > $limit { sum += $adds } }
write note as blood {
  let _ = $says
}
`;
  const source = `import "tax.rules.bs"
type Basket { sum: int  name: text }
fn twice(n: int) -> int = n * 2

price total Basket = it.sum + tax(it.sum) named "a \\"$5\\"" {
  over 100 twice(len(it.name))

  note "{it.name} at {it.sum / 4}, {it.sum > 5 ? "dear" : "cheap"}"
}
`;
  put('tax.rules.bs', 'rules tax(sum: int) -> int {\n  when sum > 100 -> sum - 100\n  else -> 0\n}\n');
  put('price.lang.bs', lang);
  put('shop.price.bs', source);
  put('package.blood', 'Package { name: "shoptill", entry: "shoptill.main" }\n');
  // What a template wrote is Blood, so a file that imports the source reaches it as it reaches any Blood.
  put(
    'till.rules.bs',
    'import "shop.price.bs"\nuse total(it: Basket) -> int from "shop.price.total"\nrules size(b: Basket) -> text {\n  when total(b) > 100 -> "big"\n  else -> "small"\n}\n',
  );
  put(
    'main.blood',
    `namespace shoptill
pub fn main() -> u8 {
    provide { std.sys.Host } {
        for b in [shop.price.Basket { sum: 120, name: "naïve" }, shop.price.Basket { sum: 50, name: "tea" }] {
            let line = shop.price.total_line(b)
            std.sys.Stdio.eprintln("$\{line.sum} $\{line.said} $\{shop.price.total_named} $\{till.rules.size(b)}")
        }
    }
    0
}
`.replaceAll('$\\', '$'),
  );
  const built = run(dir, 'build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.equal(
    spawnSync(join(dir, 'gen/app'), { encoding: 'utf8' }).stderr,
    '150 total: 150, half is 140 "{" a "$5" big\n50 50, half is 50 a "$5" small\n',
  );

  const said = (text, words = lang) => {
    put('shop.price.bs', text);
    put('price.lang.bs', words);
    const { stdout, stderr } = run(dir, 'check');
    return stdout + stderr;
  };
  // What the engine knows is said with its column, before Blood is asked.
  assert.match(said(source.replace('twice(len', 'twise(len')), /^shop\.price\.bs:6:12: there is no function `twise`; did you mean twice\?/);
  assert.match(
    said(source.replace('total Basket', 'total Baskit')),
    /^shop\.price\.bs:5:\d+: there is no type `Baskit`; did you mean Basket\?/,
  );
  assert.match(said(source.replace('n * 2', '"{n}"')), /^shop\.price\.bs:3:\d+: expected int here, and this is text/);
  // What only Blood knows is said at the line it was written for.
  assert.match(said(source.replace('over 100 ', 'over it.name ')), /shop\.price\.bs:6\b/);
  assert.match(said(source.replace('len(it.name)', 'len(it.nane)')), /shop\.price\.bs:6\b/);
  assert.match(said(source, lang.replace('sum += $adds', 'summ += $adds')), /shop\.price\.bs:6\b/);
  assert.match(said(source, lang.replace('"half is', '"""half is')), /^price\.lang\.bs:\d+:\d+: a text over several lines/);

  put('price.lang.bs', lang);
  put('shop.price.bs', source);
  const shown = run(dir, 'expand', 'shop.price.bs');
  assert.match(shown.stdout, /^\/\/ blood\n/);
  assert.match(shown.stdout, /if sum > 100i64 { sum \+= twice\(bs\.text\.count\(it\.name\)\) }/);
});
