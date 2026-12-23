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
    ['order: int', 'order: itn', '4:16: there is no type `itn`'],
    ['field order', 'field name', '4:9: `name` is already a field of ContactSent'],
    ['field order', 'field id', '4:9: `id` is already a field of Contact'],
    ['"We answer within a day."', 'wen(1)', '2:8: there is no function `wen`; did you mean len?'],
  ])
    assert.equal(wrong('contact.form.bs', from, to), `contact.form.bs:${says}`, to);
});

test('a mistake in the language is placed in the language', () => {
  for (const [from, to, says] of [
    ['= $says', '= $say', 'form.lang.bs:57:28: there is no slot `say` here; did you mean says?'],
    ['write field', 'write feild', 'form.lang.bs:47:7: there is no word `feild`; did you mean field?'],
    ['as model', 'as modl', 'form.lang.bs:14:15: a language writes one of rules page model route, not `modl`'],
    [
      'write note as page { p { = $says } }',
      '',
      'form.lang.bs:34:7: `note` may be in this block, and nothing says what it writes: add `write note as page { … }`',
    ],
    // What only shows once it is written is said of the file, with the line of the language that wrote it.
    ['h2 {', 'h22 {', 'contact.form.bs:1:1: there is no element `h22`; did you mean h2? (page written by form.lang.bs:33)'],
    ['sort id down', 'sort idd down', 'contact.form.bs:1:1: there is no `idd` here; did you mean id? (model written by form.lang.bs:20)'],
  ])
    assert.equal(wrong('form.lang.bs', from, to), says, to);
});

test('what a file of one gives is typed where it is imported', () => {
  assert.equal(
    wrong('desk.route.bs', 'it.order,', 'it.ordr,', 'desk.route.bs'),
    'desk.route.bs:26:37: ContactSent has no `ordr`; did you mean order?',
  );
  assert.equal(
    wrong('desk.route.bs', 'it.order,', 'it.name,', 'desk.route.bs'),
    'desk.route.bs:26:34: expected int here, and this is text',
  );
});

test('a file whose language is nowhere, and one in a folder below it', () => {
  const dir = work('own-where');
  const put = (name, text) => writeFileSync(join(dir, name), text);
  put('a.pag.bs', '');
  assert.match(
    run(dir, 'check', 'a.pag.bs').stderr,
    /there is no pag\.lang\.bs beside it or above to say what `pag` is; did you mean page\?/,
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
  put('tax.rules.bs', 'rules tax(sum: int) -> int first {\n  when sum > 100 then sum - 100\n  otherwise 0\n}\n');
  put(
    'price.lang.bs',
    `language price
start top
top price = name:name of:type "=" is:expr
write price as rules { fn $name(it: $of) -> int = $is  fn \${name}_twice(it: $of) -> int = $is * 2 }
write price as page { component $Name(it: $of) { p { "$name: {$name(it)}" } } }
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
  assert.match(stdout, /tax\.tax\(/);
});

test('a page of one has its React twin', () => {
  const dir = copy('own-react');
  const { status, stderr } = run(dir, 'page', 'contact.form.bs', 'out');
  assert.equal(status, 0, stderr);
  assert.match(readFileSync(join(dir, 'out/contact.js'), 'utf8'), /function ContactForm/);
  assert.match(readFileSync(join(dir, 'out/contact.d.ts'), 'utf8'), /ContactListProps/);
});
