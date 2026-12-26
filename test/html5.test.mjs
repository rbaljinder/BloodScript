/** Pages have all of HTML: each element and attribute there is, a whole document, and what may stand in a script. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { build, compiler } from '../bs.mjs';
import { loadPage } from '../host.mjs';
import { ROOT, work } from './fixtures.mjs';

const ALL = JSON.parse(readFileSync(join(ROOT, 'test/html5.json'), 'utf8'));
const dir = work('html5');
const check = (source) => {
  const file = join(dir, 'all.page.bs');
  writeFileSync(file, source);
  const { status, stdout, stderr } = spawnSync(compiler(), ['check', file], { encoding: 'utf8' });
  return status === 0 ? '' : `${stdout}${stderr}`.replaceAll(`${file}:`, '');
};

const FLAGS = new Set(
  'allowfullscreen alpha async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected shadowrootclonable shadowrootdelegatesfocus shadowrootserializable'.split(
    ' ',
  ),
);
const NUMBERS = new Set([
  'colspan',
  'cols',
  'rows',
  'rowspan',
  'size',
  'span',
  'start',
  'tabindex',
  'maxlength',
  'minlength',
  'width',
  'height',
]);
/** What an attribute is given: `ismap` alone is a text in React, and so here. */
const given = (name) => (name === 'ismap' ? ' ismap=""' : FLAGS.has(name) ? ` ${name}` : NUMBERS.has(name) ? ` ${name}=1` : ` ${name}="x"`);

const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const HOLDS = {
  title: '"x"',
  script: '"x"',
  style: '"x"',
  option: '"x"',
  textarea: '"x"',
  html: 'head { title { "x" } } body { p { "x" } }',
};
/** What an element stands in, the outermost first. */
const IN = {
  head: 'html',
  body: 'html',
  title: 'html head',
  base: 'html head',
  caption: 'table',
  colgroup: 'table',
  col: 'table colgroup',
  thead: 'table',
  tbody: 'table',
  tfoot: 'table',
  tr: 'table tbody',
  td: 'table tbody tr',
  th: 'table tbody tr',
  option: 'select',
  optgroup: 'select',
  selectedcontent: 'select button',
  slot: 'template',
};
const element = (tag, attributes = '', round = IN[tag]) => {
  const own = `${tag}${attributes}${VOID.has(tag) ? '' : ` { ${HOLDS[tag] ?? (round === 'svg' || round === 'math' ? '' : '"x"')} }`}`;
  return (round?.split(' ') ?? []).reduceRight((inner, outer) => `${outer} { ${inner} }`, own);
};

test('each element there is, and each attribute of it', () => {
  const lines = [];
  for (const tag of ALL.html.filter((x) => x !== 'svg' && x !== 'math')) {
    lines.push(element(tag));
    for (const name of [...ALL.any, ...(ALL.of[tag] ?? [])]) if (name !== 'style') lines.push(element(tag, given(name)));
  }
  for (const tag of ALL.svg) lines.push(tag === 'svg' ? 'svg' : element(tag, ' id="x"', 'svg'));
  for (const tag of ALL.math) lines.push(tag === 'math' ? 'math' : element(tag, ' mathcolor="red"', 'math'));
  assert.ok(lines.length > 3500);
  // A `ul` and all else that ends a paragraph would be refused in one, so each stands in a component of its own.
  assert.equal(check(lines.map((x, i) => `component V${i} { ${x} }`).join('\n')), '');
});

const PAGE = `
component Site(title: text, about: text?, data: text) {
  html lang="en" {
    head {
      meta charset="utf-8"
      title { = title }
      if about { meta name="description" content=about }
      style { """
        body { margin: 0 }
          a > b { color: red }
      """ }
      script type="application/ld+json" { = data }
      script { """
        if (1 < 2 && "a") document.title += '{x}\\n';
      """ }
    }
    body onload="go('a')" { slot }
  }
}
component Home(one: text, many: [text], at: int) {
  Site title="{one} & co" data="\\{\\"a\\": \\"</script><b>\\"}" {
    img src="/a.png" alt=""
    select multiple value=many { option { "a" } option value="b" { "B" } option { = one } }
    price-tag amount=at hot=true cold=false class="x" { "x" }
    template shadowrootmode="open" { slot name="top" slot }
    svg { title { "T" } style { """a > b {}""" } }
    math { mo stretchy=false { "(" } }
    object data="/a.pdf" type="application/pdf"
    div hidden="until-found" { "f" }
  }
}
component Part(one: text) { pre { = one } p { "x" } }
`;

test('a whole page, from its doctype to the end', async () => {
  const source = join(dir, 'whole.page.bs');
  writeFileSync(source, PAGE);
  build(source, { out: dir });
  const page = await loadPage(readFileSync(join(dir, 'whole.wasm')), JSON.parse(readFileSync(join(dir, 'whole.json'), 'utf8')));
  assert.equal(
    page.draw('Home', { one: '<i>', many: ['a', '<i>'], at: 0 }),
    [
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>&lt;i&gt; &amp; co</title>',
      '<style>body { margin: 0 }\n  a > b { color: red }</style>',
      '<script type="application/ld+json">{"a": "\\u003c/script>\\u003cb>"}</script>',
      `<script>if (1 < 2 && "a") document.title += '{x}\\n';</script>`,
      '<link rel="preload" as="image" href="/a.png"/></head><body onload="go(&#x27;a&#x27;)">',
      '<img src="/a.png" alt=""/>',
      '<select multiple=""><option selected="">a</option><option value="b">B</option><option selected="">&lt;i&gt;</option></select>',
      '<price-tag amount="0" hot="" class="x">x</price-tag>',
      '<template shadowrootmode="open"><slot name="top"></slot><slot></slot></template>',
      '<svg><title>T</title><style>a &gt; b {}</style></svg><math><mo stretchy="false">(</mo></math>',
      '<object data="/a.pdf" type="application/pdf"></object><div hidden="until-found">f</div></body></html>',
    ].join(''),
  );
  // React has its own ways with a head and with scripts, so a browser is not given these to draw again; the rest it is.
  const twin = await import(join(dir, 'whole.js'));
  assert.throws(() => twin.Home({}), /Home is drawn by the server alone/);
  assert.equal(twin.Part({ one: 'x' }).props.children.length, 2);
});

test('nothing said by somebody else is run, and what stands nowhere is told', () => {
  const said = (body) => check(`type V { t: text }\ncomponent A(t: text, go: action, title: text) {\n${body}\n}`).split('\n')[0];
  for (const [body, want] of [
    [
      'script { = t }',
      '3:12: a `script` is written out, so that nobody\'s text is ever run: give it a value in a `data-…`, or in a `script type="application/json"`',
    ],
    ['script { "a = {t}" }', '3:10: a `script` is written out'],
    ['script type="module" { = t }', '3:26: a `script` is written out'],
    ['script type=t { = t }', '3:19: a `script` is written out'],
    ['script type="application/json" { = t }', ''],
    ['script { "a = \'</script>\'" }', "3:11: a browser takes `</script` for the page's own, even in a `script`: write `<\\/script`"],
    ['script { p { "x" } }', '3:1: a `script` holds one text: `script { """ … """ }`'],
    ['script src=t defer', ''],
    ['style { "p \\{ color: {t} }" }', '3:9: a `style` is written out: give it a value on the element, as `style.--accent=color`'],
    [
      'p onclick=t',
      "3:11: what `onclick` does is written out, so that nobody's text is ever run: a value goes in a `data-…`, which it can read",
    ],
    ['p onclick="a({t})"', '3:11: what `onclick` does is written out'],
    ['p onclick=go', '3:11: `onclick` takes a script that is written out, and an action goes to `onClick`'],
    ['p onclik="a()"', '3:3: nothing that happens in a browser is `onclik`; did you mean onclick?'],
    ['p hidden="yes"', '3:11: `hidden` takes a bool, and this is text'],
    ['title', '3:1: `title` is a value: write `= title` to draw it'],
    ['div { title { = t } }', "3:7: a page's `title` stands in its `head`, and this is in a `div`"],
    ['html { head { p { "x" } } }', '3:15: a `head` holds title, meta, link, style, script, base, noscript, template, and no `p`'],
    ['div { html { } }', '3:7: an `html` is the whole page, so it stands in nothing, and this is in a `div`'],
    ['price-tag Amount=1', '3:11: write this attribute `amount`: a browser has none with a capital'],
    ['price-Tag', '3:1: an element of your own is written small, with a dash in it, such as `price-tag`'],
    ['mi mathcolr="x"', '3:4: `mi` has no `mathcolr`'],
    ['option { = t "x" }', '3:1: an `option` has a `value`, which is what is sent, or one text in it, which is sent then'],
    ['select value=[t] { option { "a" } }', '3:14: `value` takes a text or a number'],
    ['p { """a', '3:5: this text has no closing """'],
    // What a component draws is held to where it is drawn, and its block to what is round it there.
    ['p { D }\n}\ncomponent D { if true { dialog { "x" } }', '3:5: `D` draws `dialog`: a `p` ends where a `dialog` begins'],
    [
      'L { a href="/" { "x" } }\n}\ncomponent L { div { a href="/" { slot } }',
      '3:5: a browser draws no `a` inside a `a`, and what stands here is drawn in the `a` of `L`',
    ],
    ['ul { R { "x" } }\n}\ncomponent R { tr { td { slot } }', '3:6: `R` draws `tr`: `tr` stands in a `table`, and this is in a `ul`'],
    ['T { R { p { "x" } } }\n}\ncomponent T { table { slot } }\ncomponent R { tr { td { slot } }', ''],
    ['U { p { U { "x" } } }\n}\ncomponent U { if true { b { slot } } else { i { slot } }', ''],
    ['p { O }\n}\ncomponent O { span { P } }\ncomponent P { O  ul', '3:5: `O` draws `span > ul`: a `p` ends where a `ul` begins'],
  ]) {
    const got = said(body);
    assert.ok(want ? got.startsWith(want) : got === '', `${body}\n  says ${got}\n  not  ${want}`);
  }
});

test('a page of an app that is a whole one has the title and the style sheet of its address', async () => {
  assert.equal(spawnSync(compiler(), ['new', 'app'], { cwd: dir }).status, 0);
  const app = join(dir, 'app');
  const say = (name, text) => writeFileSync(join(app, name), text);
  say(
    'site.page.bs',
    `component Site(own: text?) {
  html lang="nl" { head { meta name="robots" content="none"  if own { title { = own } } } body { slot } }
}
component One { Site { p { "one" } } }
component Two { Site own="Mine" { p { "two" } } }
component Three { p { "three" } }
`,
  );
  say(
    'front.route.bs',
    `import "site.page.bs"
import "background.flow.bs"
style "/site.css"
page "/one" "A & B" -> One
page "/two" "Not this" -> Two
page "/three" "Three" -> Three
`,
  );
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 18000 + (process.pid % 2000);
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port) } });
  try {
    await new Promise((go) => server.stderr.on('data', (d) => String(d).includes('http:') && go()));
    const get = async (path) => (await fetch(`http://127.0.0.1:${port}${path}`)).text();
    const page = (title, body) =>
      `<!DOCTYPE html><html lang="nl"><head><meta name="robots" content="none"/>${title}<link rel="stylesheet" href="/site.css"></head><body>${body}</body></html>`;
    // An own title comes before what the address adds.
    assert.equal(await get('/one'), page('<title>A &amp; B</title>', '<p>one</p>'));
    assert.equal(await get('/two'), page('<title>Mine</title>', '<p>two</p>'));
    assert.match(await get('/three'), /^<!doctype html><html lang="en">.*<title>Three<\/title>.*<body><p>three<\/p><\/body>/);
  } finally {
    server.kill('SIGKILL');
  }
});
