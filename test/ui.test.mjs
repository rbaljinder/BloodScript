/** `.ui.bs`: what is wrong with one is said, and two apps are built for a canvas and used, with no browser. */
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { promisify } from 'node:util';
import { ROOT, work } from './fixtures.mjs';

const bs = join(ROOT, '.build/bs');
const [TICK, MOVE, DOWN, UP, KEY] = [1, 3, 4, 5, 7];
const [ENTER, ESCAPE] = [13, 27];

const said = (body, before = '') => {
  const at = work('ui');
  writeFileSync(join(at, 'x.ui.bs'), `state { n: int = 0  on: bool = false  words: [text] = []  rows: [R] = [] }\ntype R { id: int }\n${before}app "A" {\n${body}\n}\n`);
  return spawnSync(bs, ['check', join(at, 'x.ui.bs')], { encoding: 'utf8' });
};

test('what is wrong is said by what to write', () => {
  const wrong = [
    ['div { }', '`div` is not a word here: what stands under each other is a `col`, and beside each other a `row`'],
    ['checkbox "On" on', 'write `check "Done" done`'],
    ['button "+" { n++ }', 'write out what it becomes: `n = n + 1`'],
    ['button "+" { n += 1 }', 'write out what it becomes: `n = n + 1`'],
    ['button "x" { go() }', 'is called with `do`: `do go(…)`'],
    ['button "x" { m = 1 }', 'there is no `m` in the `state`; did you mean n?'],
    ['button "x" { n = "a" }', 'text'],
    ['button "x" onclick=1 { n = 1 }', '`button` takes no `onclick`'],
    ['check "x" n', 'a `check` is on or not, and this is int'],
    ['field "x" n', 'what is typed is a text, and this is int'],
    ['slider "x" n', 'say how far it goes: `slider … most=10`'],
    ['choose on', '`choose` shows all there are of a few texts'],
    ['text "a" color="grey"', 'there is no color `grey`: one is page, panel'],
    ['Foo a=1', 'there is no view `Foo`'],
    ['Row', 'Row needs `title`: text'],
    ['Row title="a" { text "b" }', 'Row draws no `slot`, so it takes no block'],
    ['col { dialog "x" on { } }', 'a `dialog` stands in the `app` itself'],
    ['let n = 1', '`n` is already here'],
    ['each r in rows { button "x" { delete rows where id == r.id  n = r.id } }', '`r` may be gone by now'],
    ['each r in rows { button "x" { if on { rows = [] }  r.id = 2 } }', '`r` may be gone by now'],
  ];
  for (const [body, why] of wrong) {
    const { status, stdout, stderr } = said(body, 'view Row(title: text) { text title }\n');
    assert.equal(status, 1, body);
    assert.ok((stdout + stderr).includes(why), `${body}\n${stdout}${stderr}`);
  }
});

/** An app on a canvas, as the page around it sees it. Every letter is half as wide as it is high. */
const open = async (dir, [width, height]) => {
  const { instance } = await WebAssembly.instantiate(readFileSync(join(dir, 'app.wasm')), {});
  const app = instance.exports;
  app.__wasm_call_ctors?.();
  const room = app.blood_alloc(1 << 20, 16) >>> 0;
  new Float32Array(app.memory.buffer, room, 7 * 96).fill(0.5);
  const it = app.bs_open(width, height, room, 7 * 96);
  let now = 0;
  const step = (kind = TICK, mods = 0, a = 0, b = 0) => app.bs_step(it, BigInt((now += 20) * 1e6), kind, mods, Math.round(a), Math.round(b));
  /** Every text that is drawn, and where. */
  const texts = () => {
    const d = new Float32Array(app.memory.buffer, room, app.bs_painting(it, room, 1 << 18)).slice();
    const text = new Uint8Array(app.memory.buffer, room, app.bs_said(it, room, 1 << 20)).slice();
    const all = [];
    for (let i = 0; i < d.length; i += 28) {
      if (d[i] !== 1) continue;
      const [from, n] = [d[i + 21], d[i + 22]];
      all.push({ says: new TextDecoder().decode(text.subarray(from, from + n)), x: d[i + 2] + d[i + 4] / 2, y: d[i + 3] + d[i + 5] / 2 });
    }
    return all;
  };
  const says = () => texts().map((t) => t.says);
  const press = (what, which = 0) => {
    const t = texts().filter((x) => x.says === what)[which];
    assert.ok(t, `there is no "${what}" to press: ${says().join(' | ')}`);
    for (const kind of [MOVE, DOWN, UP]) step(kind, 0, t.x * 16, t.y * 16);
  };
  const type = (text) => { for (const c of text) step(KEY, 0, c.codePointAt(0)); };
  step();
  return { says, press, type, key: (code) => step(KEY, 0, code), wait: (ms) => { now += ms; step(); }, step };
};

const source = process.env.BLOOD_SOURCE;
describe('on a canvas', { skip: !source && 'BLOOD_SOURCE names no checkout of Blood', concurrency: 3 }, () => {
  const built = async (file) => (await promisify(execFile)('node', ['ui.mjs', file, '--canvas'], { cwd: ROOT, encoding: 'utf8' })).stdout.trim();

  test('a list, what is typed, what is shown of it, and a view that remembers', async () => {
    const app = await open(await built('examples/ui/today.ui.bs'), [420, 560]);
    assert.ok(app.says().includes('Nothing here. Go outside.'));
    app.press('New task');
    app.type('Milk');
    app.key(ENTER);
    app.type('Bread');
    app.press('Add');
    assert.deepEqual(app.says().filter((x) => ['Milk', 'Bread', 'New task'].includes(x)), ['New task', 'Milk', 'Bread']);
    app.press('Milk');
    app.press('Done');
    assert.ok(app.says().includes('Milk') && !app.says().includes('Bread'));
    app.press('All');
    // The second row asks, and the first does not: each has a memory of its own.
    app.press('Remove', 1);
    assert.deepEqual(app.says().filter((x) => x === 'Remove' || x === 'Really?'), ['Remove', 'Really?']);
    app.wait(3100);
    assert.deepEqual(app.says().filter((x) => x === 'Remove' || x === 'Really?'), ['Remove', 'Remove']);
    app.press('Remove', 1);
    app.press('Really?');
    assert.ok(app.says().includes('Milk') && !app.says().includes('Bread'));
  });

  test('views in views, a list that is changed, and a dialog', async () => {
    const app = await open(await built('examples/ui/shop.ui.bs'), [760, 560]);
    app.press('Take');
    app.press('Take', 1);
    app.press('Take');
    assert.ok(app.says().includes('2 in the basket'));
    app.press('More');
    assert.ok(app.says().includes('steel') && app.says().filter((x) => x === 'More').length === 2);
    app.press('Take', 2); // Sold out.
    assert.ok(app.says().includes('2 in the basket'));
    app.press('Basket');
    assert.ok(app.says().includes('2 at 640') && app.says().includes('3170'));
    app.press('−');
    assert.ok(app.says().includes('1 at 640') && app.says().includes('2530'));
    app.press('Remove', 1);
    assert.ok(app.says().includes('640') && !app.says().includes('Swift GT'));
    app.press('Pay');
    assert.ok(app.says().includes('Who is it for?'));
    app.key(ESCAPE);
    assert.ok(!app.says().includes('Who is it for?'));
    app.press('Pay');
    app.press('Pay 640'); // Nobody has said who.
    assert.ok(app.says().includes('Who is it for?'));
    app.press('Your name');
    app.type('Asha');
    app.press('Pay 640');
    assert.ok(app.says().includes('Heron 3') && !app.says().includes('Who is it for?') && !app.says().some((x) => x.endsWith('in the basket')));
  });

  test('a block that is handed on through three views, with what stands around each', async () => {
    const at = work('ui');
    mkdirSync(at, { recursive: true });
    writeFileSync(
      join(at, 'deep.ui.bs'),
      `type One { id: int  word: text }
state { n: int = 1  all: [One] = [One { id = 1  word = "p" }, One { id = 2  word = "q" }] }
app "Deep" {
  each one in all by one.id { button one.word { after 1s { one.word = "{one.word}!"  after 1s { delete all where id == one.id } } } }
  let word = "in {n}"
  Outer title="a" { row { card { text word  Outer title=word { row { text "{word} and {n}"  button "more" { n = n + 1 } } } } } }
}
view Outer(title: text) {
  state { open: bool = false }
  Inner { row { text title  if open { slot }  button "open {title}" { open = !open } } }
}
view Inner { col { row { slot } } }
`,
    );
    const app = await open(await built(join(at, 'deep.ui.bs')), [600, 400]);
    assert.deepEqual(app.says(), ['p', 'q', 'a', 'open a']);
    // What is done later is about the same one, though another went from before it.
    app.press('p');
    app.wait(600);
    app.press('q');
    app.wait(500);
    assert.deepEqual(app.says().slice(0, 2), ['p!', 'q']);
    app.wait(600);
    app.wait(500);
    assert.deepEqual(app.says().slice(0, 2), ['q!', 'a']);
    app.wait(1000);
    assert.equal(app.says()[0], 'a');
    app.press('open a');
    app.press('open in 1');
    app.press('more');
    assert.deepEqual(app.says(), ['a', 'in 2', 'in 2', 'in 2 and 2', 'more', 'open in 2', 'open a']);
  });
});
