/** `.style.bs`: the CSS that comes out, what is said when something is wrong, and an app that has its style from one. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { samples } from '../docs/keep.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const at = work('style');
const put = (name, text) => writeFileSync(join(at, name), text);
const run = (cwd, ...args) => {
  const { status, stdout, stderr } = spawnSync(bs, args, { cwd, encoding: 'utf8' });
  return { status, said: stdout + stderr };
};

/** The CSS of a source, or what is wrong with it. */
const css = (text) => {
  put('it.style.bs', text);
  const { status, said } = run(at, 'blood', 'it.style.bs');
  assert.equal(status, 0, said);
  return JSON.parse(/^pub const CSS: str = (".*")$/m.exec(said)[1].replaceAll('\\$', '$'));
};
const wrong = (text) => {
  put('it.style.bs', text);
  const { status, said } = run(at, 'check', 'it.style.bs');
  assert.equal(status, 1, `nothing is wrong with ${text}`);
  return [...said.matchAll(/^it\.style\.bs:(\d+:\d+: .*)$/gm)].map(([, x]) => x);
};

test('what comes out is plain CSS, and small', () => {
  const same = [
    ['.a { color: red }', '.a{color:red}'],
    // Blocks in blocks, `&`, and lists of both.
    ['.a { b { color: red } }', '.a b{color:red}'],
    ['.a, .b { > li, &.on { gap: 0 } }', '.a>li,.b>li,.a.on,.b.on{gap:0}'],
    ['.a { .dark & { gap: 0 } }', '.dark .a{gap:0}'],
    ['a:hover, a::before { gap: 0 }', 'a:hover,a::before{gap:0}'],
    ['input[type="text"]:not(:checked, .b) + label { gap: 0 }', 'input[type="text"]:not(:checked,.b)+label{gap:0}'],
    ['li:nth-child(2n + 1) { gap: 0 }', 'li:nth-child(2n + 1){gap:0}'],
    ['x-card { gap: 0 }', 'x-card{gap:0}'],
    // What is said after a block goes after it, as the later counts.
    ['.a { gap: 0\n  b { gap: 0 }  color: red }', '.a{gap:0}.a b{gap:0}.a{color:red}'],
    ['.a { gap: 0 } .a { color: red }', '.a{gap:0;color:red}'],
    // Names, by those before them, in sums and in functions.
    [
      'theme { gap = 4px  line = gap solid red } .a { margin: calc(2 * gap) gap  border: line }',
      '.a{margin:calc(2 * 4px) 4px;border:4px solid red}',
    ],
    ['theme { face = "Inter", serif } .a { font: 1rem/1.5 face  --x: face }', '.a{font:1rem/1.5 "Inter",serif;--x:"Inter",serif}'],
    ['theme { gap = 4px } .a { content: "gap"  background: url(gap.png) }', '.a{content:"gap";background:url(gap.png)}'],
    // Values over several lines.
    ['.a {\n  grid-template-areas:\n    "a b"\n    "c d"\n  gap: 0\n}', '.a{grid-template-areas:"a b" "c d";gap:0}'],
    ['.a {\n  transition: color 0.2s,   // slow\n    gap 1s\n}', '.a{transition:color .2s,gap 1s}'],
    ['.a { width: calc(100% - 2px)  margin: -4px !important }', '.a{width:calc(100% - 2px);margin:-4px!important}'],
    ['.a { background: url(https://x.example/a.png) }  // no comment', '.a{background:url(https://x.example/a.png)}'],
    // Windows, and what CSS writes with an `@`.
    ['.a { on phone { gap: 0 }  on tablet { gap: 0 } }', '@media (width<40rem){.a{gap:0}}@media (40rem<=width<64rem){.a{gap:0}}'],
    ['on desk { .a { gap: 0 } .b { gap: 0 } }', '@media (width>=64rem){.a{gap:0}.b{gap:0}}'],
    [
      'theme { wide = 50rem } on below wide { .a { gap: 0 } } on above wide { .a { gap: 0 } } on print { .a { gap: 0 } }',
      '@media (width<50rem){.a{gap:0}}@media (width>=50rem){.a{gap:0}}@media print{.a{gap:0}}',
    ],
    ['@media (prefers-reduced-motion: reduce) { .a { gap: 0 } }', '@media (prefers-reduced-motion: reduce){.a{gap:0}}'],
    [
      '@keyframes up { from { opacity: 0 } 50%, to { opacity: 1 } } .a { animation: up 1s }',
      '@keyframes up{from{opacity:0}50%,to{opacity:1}}.a{animation:up 1s}',
    ],
    [
      '@font-face { font-family: "X"  src: url("/x.woff2") format("woff2") }',
      '@font-face{font-family:"X";src:url("/x.woff2") format("woff2")}',
    ],
    ['@layer base, look\n@layer look { .a { gap: 0 } }', '@layer base,look;@layer look{.a{gap:0}}'],
    ['.a { }', ''],
  ];
  for (const [from, to] of same) assert.equal(css(from), to, from);
});

test('what is wrong is said where it is, with what was meant', () => {
  const said = [
    ['.a { colr: red }', /^1:6: there is no property `colr`; did you mean color\?/],
    ['.a { backgroundColor: red }', /is written `background-color`/],
    ['.a { display: gird }', /`display` has no `gird`; did you mean grid\?/],
    ['theme { blood = #b3122a } .a { color: blod }', /`color` has no `blod`; did you mean blood\?/],
    ['theme { gap = 1px } .a { margin: calc(2 * gapp) }', /there is no `gapp` in the theme; did you mean gap\?/],
    ['theme { gap = 1px } .a { margin: -gap }', /`calc\(-1 \* gap\)`/],
    ['theme { gap = 1px } .a { color: gap }', /`color` takes no length, and `gap`, which is `1px`, is one/],
    ['theme { red = #f00 }', /`red` is a colour already/],
    ['theme { gap = 1px gap = 2px }', /`gap` is already in the theme/],
    ['theme { thin = 3px } .a { border: thin solid }', /`thin` is a word of `border` and a name in the theme/],
    ['theme { gap: 1px }', /a name in the `theme` is `gap = 12px`/],
    ['.a { gap = 1px }', /have a `:` between them/],
    ['.a { width: 12 }', /say of what, as `12px`: `width` takes a length/],
    ['.a { width: 12pz }', /nothing is measured in `pz`; did you mean px\?/],
    ['.a { color: #12345 }', /3, 4, 6 or 8 of 0 to 9/],
    ['.a { color: #12345g }', /3, 4, 6 or 8 of 0 to 9/],
    ['.a { color: rbg(1, 2, 3) }', /there is no `rbg\(…\)` in a value; did you mean rgb\?/],
    ['.a { transition: colr 1s }', /did you mean color\?/],
    ['.a { margin: 1px !importnt }', /after `!` comes `important`/],
    ['.a { gap: 1px\n  gap: 2px }', /^2:3: `gap` is said already, on line 1/],
    ['.a { animation: spn 1s } @keyframes spin { to { rotate: 1turn } }', /there is no `@keyframes spn` here .*did you mean spin\?/],
    ['bikes { gap: 0 }', /there is no element `bikes`: a class is written with a dot, `\.bikes`/],
    ['lable { gap: 0 }', /did you mean label\?/],
    ['.a { :hover { gap: 0 } }', /`&:hover` for this itself, `\*:hover`/],
    ['a:hovr { gap: 0 }', /there is no `:hovr`; did you mean hover\?/],
    ['a:before { gap: 0 }', /is written `::before`/],
    ['&.a { gap: 0 }', /there is none/],
    ['on fone { .a { gap: 0 } }', /did you mean phone\?/],
    ['on below { .a { gap: 0 } }', /`on below 50rem`/],
    ['@import "x.css"', /write `import "theme\.style\.bs"`/],
    ['@meda (width < 1px) { .a { gap: 0 } }', /did you mean @media\?/],
    ['color: red', /a property stands in a block/],
    // Marks that CSS has, and those that are too few.
    ['.a { gap: 0; }', /^1:12: nothing ends with a `;` here/],
    ['.a { gap: 0 /* x */ }', /a comment starts with `\/\/`/],
    ['.a { gap: 0  li { gap: 0 } }', /start this block on a line of its own/],
    ['.a { gap: 0', /this \{ has no closing \}/],
    ['.a { gap: 0 } }', /this \} closes nothing/],
    ['.a { content: "x }', /no closing quote/],
    ['.a { width: calc(1px }', /this \( is not closed/],
  ];
  for (const [text, message] of said) assert.match(wrong(text)[0] ?? '', message, text);
  // Each by itself, however many there are, and none that only follows from another.
  assert.deepEqual(
    wrong('theme { bad = #12  gap = 1px }\n.a { colr: red  color: bad\n  gap: gop\n  li { widht: 1px }\n}\n').map((x) => x.split(' ')[0]),
    ['1:15:', '2:6:', '3:8:', '4:8:'],
  );
});

test('a file has the names and the CSS of those it imports, once', () => {
  put('base.style.bs', 'theme { gap = 4px }\n@keyframes up { to { opacity: 1 } }\nbody { margin: 0 }\n');
  put('one.style.bs', 'import "base.style.bs"\n.one { gap: gap }\n');
  assert.equal(
    css('import "one.style.bs"\nimport "base.style.bs"\n.two { gap: gap  animation: up 1s }'),
    '@keyframes up{to{opacity:1}}body{margin:0}.one{gap:4px}.two{gap:4px;animation:up 1s}',
  );
  put('other.style.bs', 'theme { gap = 5px }\n');
  assert.match(
    wrong('import "base.style.bs"\nimport "other.style.bs"')[0],
    /`gap` of the theme is `4px` in one file that is imported here and `5px` in another/,
  );
});

/** What `bs check` says of an app with these in its page and its style. */
const app = (page, style, routes = 'style "look.style.bs"') => {
  put('look.style.bs', style);
  put('look.page.bs', page);
  put('front.route.bs', `import "look.page.bs"\n${routes}\npage "/" "Look" -> Look tone="good"\n`);
  return run(at, 'check', 'front.route.bs', 'look.page.bs', ...(routes.includes('.style.bs') ? ['look.style.bs'] : []));
};
const view = (cls) => `component Look(tone: text) { p class=${cls} { "x" } }\n`;

test('the classes of the pages are held to those of the style', () => {
  const style = '.bikes { gap: 0 }\n.sold { gap: 0 }\n';
  const near = app(view('"biks sold"'), style);
  assert.equal(near.status, 1);
  assert.match(near.said, /^look\.page\.bs:1:34: no style of this app has the class `biks`; did you mean bikes\?/);
  assert.match(app(view('"bikes {tone == "good" ? "sodl" : ""}"'), style).said, /the class `sodl`; did you mean sold\?/);
  assert.deepEqual(app(view('(tone == "good" ? "bikes" : "sold")'), style), { status: 0, said: '' });
  // Half a class is none, and one that is only known later may be any.
  assert.deepEqual(app(view('"bikes sol{tone}"'), style), { status: 0, said: '' });
  assert.deepEqual(app(view('"bikes {tone}"'), style), { status: 0, said: '' });
  // What may be right is told of, and is no mistake.
  const far = app(view('"bikes js-menu"'), style);
  assert.equal(far.status, 0);
  assert.match(far.said, /look\.page\.bs:1:40: no style of this app has the class `js-menu`, so it changes nothing here/);
  assert.match(far.said, /look\.style\.bs:2:1: nothing in this app has the class `sold`: if no script puts it on, it can go/);
  // With a sheet of its own nobody knows which there are.
  assert.deepEqual(app(view('"biks"'), style, 'style "/look.css"'), { status: 0, said: '' });
  assert.match(
    app(view('"bikes"'), style, 'style "look.css"').said,
    /a style is a file, `style "site\.style\.bs"`, or the address of a sheet/,
  );
  assert.match(app(view('"bikes"'), style, 'style "lok.style.bs"').said, /front\.route\.bs:2:8: there is no lok\.style\.bs/);
});

test('the app of its page of the docs is served with it, at an address that says what is in it', { timeout: 300000 }, async () => {
  const text = readFileSync(join(ROOT, 'docs/style.md'), 'utf8');
  const home = join(at, 'shop');
  mkdirSync(home);
  for (const file of ['package.blood', 'package.lock', 'app.config.bs']) cpSync(join(ROOT, 'starter', file), join(home, file));
  for (const [name, body] of samples(text)) if (/^(shop|front)\./.test(name)) writeFileSync(join(home, name), body);
  writeFileSync(
    join(home, 'main.blood'),
    readFileSync(join(ROOT, 'starter/main.blood'), 'utf8').replace(/^.*notes\.model\.prepare.*\n/m, ''),
  );
  const built = run(home, 'build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.said);
  const port = 23000 + (process.pid % 2000);
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(home, 'gen/app'), { cwd: home, env: { ...process.env, PORT: String(port) } });
  try {
    for (let i = 0; i < 100 && !(await fetch(site).catch(() => null)); i++) await new Promise((go) => setTimeout(go, 100));
    const page = await (await fetch(site)).text();
    assert.match(page, /<ul class="bikes"><li class="">Gazelle<\/li><li class="sold">Batavus<\/li><\/ul>/);
    const [, address] = /<link rel="stylesheet" href="([^"]*)">/.exec(page);
    assert.ok(text.includes(`\`${address}\``), address);
    const sheet = await fetch(site + address);
    assert.equal(sheet.headers.get('content-type'), 'text/css; charset=utf-8');
    assert.equal(sheet.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(await sheet.text(), /^```css\n([\s\S]*?)^```$/m.exec(text)[1].replaceAll('\n', ''));
    assert.equal((await fetch(`${site}/styles/shop-0000000000.css`)).status, 404);
  } finally {
    server.kill();
  }
});
