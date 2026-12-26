// Components that are written in JavaScript, among those that are not: `use component Chart(…) from "chart.js"`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { compiler } from '../bs.mjs';
import { browse } from './browser.mjs';
import { ROOT, work } from './fixtures.mjs';

const MODEL = `
  table Bike { name: text  cents: int  left: int }
  query bikes(like: text) -> [Bike] { from Bike  where contains(name, $like)  sort name }
  change add_bike(name: text) -> int { add Bike { name  cents = 100  left = 2 } }
  change sell(id: int) { update Bike { left = left - 1 } where id == $id }
`;
const CHART = `
  import { bar } from './lib/bars.js';
  export function Chart(element, { bikes, title }, does) {
    let drawn = 0;
    const draw = (all, of) => {
      drawn += 1;
      element.replaceChildren(...all.map((x) => bar(x, () => does.pick(x.name, x.left))));
      element.title = of + ' ' + drawn;
    };
    draw(bikes, title);
    element.classList.add('charted');
    return { update: (props) => draw(props.bikes, props.title), remove: () => globalThis.gone.push(title) };
  }
`;
const FILES = {
  'shop.model.bs': MODEL,
  'pages/chart.js': CHART,
  'pages/lib/bars.js': `
    export const look = new URL('./bars.css', import.meta.url);
    export const bar = (x, pick) => Object.assign(document.createElement('s'), { textContent: x.name + ' ' + x.left, onclick: pick });
  `,
  'pages/lib/bars.css': `s { height: 2px }`,
  'pages/plain.js': `
    export const Plain = async (element, props, does) => {
      if (props.said === 'broken') throw new Error('It is broken.');
      element.textContent = props.said + (props.day ?? '');
      globalThis.wrong = () => does.told(1);
    };
  `,
  'pages/shop.html.bs': `
    import "../shop.model.bs"
    // Of what a bike has, the chart is given this.
    type Bar { name: text  left: int }
    use component Chart(bikes: [Bar], title: text, pick: action(name: text, left: int)) from "chart.js"
    use component Plain(said: text, day: date?, told: action(why: text)?) from "./plain.js"

    // One that remembers nothing, and one that does, hand on what comes with their action.
    component Row(bike: Bike, pick: action(id: int)) { button class="row" { = bike.name } on click { do pick(bike.id) } }
    component Fold(bike: Bike, pick: action(id: int, open: bool)) {
      state { open: bool = false }
      button class="fold" { = open ? "open" : "shut" } on click { open = !open  do pick(bike.id, open) }
    }
    component Shop(bikes: [Bike]) {
      state { chosen: text = ""  shown: bool = true  title: text = "Sold"  said: text = "one" }
      load bikes
      button class="before" { "Before" } on click { title = "Left" }
      if shown {
        Chart bikes=bikes title=title { p { "The chart is on its way." } button { "Not yet" } on click { chosen = "never" } } on pick(bike, n) { chosen = "{bike}: {n}" }
      }
      Plain said=said
      button class="after" { "After" } on click { shown = !shown }
      button class="say" { "Say" } on click { said = "two" }
      each b in bikes by b.id {
        Row bike=b on pick(which) { chosen = "row {which}" }
        Fold bike=b on pick(which, is) { chosen = "{which} {is ? "open" : "shut"}" }
        button class="sell" { "Sell" } on click { send "/bikes/{b.id}/sell" }
      }
      b { = chosen }
    }
  `,
  'front.route.bs': `
    import "shop.model.bs"
    import "pages/shop.html.bs"
    page "/" "Bikes" -> Shop bikes=bikes("")
    page "/still" "Bikes" -> Plain said="</script><b>\\"" day=today()
    post "/bikes/{id: int}/sell" { do sell(id)  redirect "/" }
  `,
};

let shop;
const one = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const bars = () => all('.charted s').map((x) => x.textContent);

before(async () => {
  globalThis.gone = [];
  shop = await browse('scripts', FILES, `    for name in ["Fold", "Gravel"] { shop.model.add_bike(name)? }`);
  await shop.settled(() => one('.charted') && one('[data-use$=Plain][data-ready]'));
});
after(() => shop?.close());

test('the page has what stands there until the script is, and what that is given', async () => {
  assert.match(shop.source, /<div data-use="shop\.Chart" data-does="pick:name=text,left=int" data-with="[^"]*Gravel[^"]*">/);
  assert.match(shop.source, /The chart is on its way\./);
  assert.doesNotMatch(shop.source, /100/);
  assert.deepEqual(shop.brought.map((x) => x.replace(/^\/_js\/[0-9a-f]{16}\//, '')).toSorted(), [
    'in/pages/chart.js',
    'in/pages/lib/bars.js',
    'in/pages/plain.js',
    'js.js',
  ]);
  assert.equal(shop.source.match(/src="\/_js\//g).length, 1);
  const look = await fetch(shop.site + shop.brought.find((x) => x.endsWith('bars.js')).replace(/js$/, 'css'));
  assert.equal(look.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.equal(await look.text(), 's { height: 2px }');
});

test('it draws in its element, is told what it is given then, and is left alone otherwise', async () => {
  assert.deepEqual(bars(), ['Fold 2', 'Gravel 2']);
  assert.equal(one('.charted').title, 'Sold 1');
  const [bar] = all('.charted s');
  bar.click();
  await shop.settled(() => one('b').textContent === 'Fold: 2');
  assert.equal(one('.charted s'), bar);
  shop.click(one('.before'));
  await shop.settled(() => one('.charted').title === 'Left 2');
  shop.click(all('.sell')[1]);
  await shop.settled(() => bars()[1] === 'Gravel 1');
});

test('one that has no `update` begins anew, and one that goes is told', async () => {
  assert.equal(one('[data-use$=Plain]').textContent, 'one');
  shop.click(one('.say'));
  await shop.settled(() => one('[data-use$=Plain]').textContent === 'two');
  shop.click(one('.after'));
  await shop.settled(() => !one('.charted') && globalThis.gone.length);
  assert.deepEqual(globalThis.gone, ['Sold']);
  shop.click(one('.after'));
  await shop.settled(() => one('.charted')?.title === 'Left 1');
  assert.doesNotMatch(document.body.textContent, /on its way/);
});

test('what comes with an action is what it says', async () => {
  assert.throws(() => globalThis.wrong(), /Plain: does\.told is given 1, and `why` is text/);
  shop.click(all('.row')[1]);
  await shop.settled(() => one('b').textContent === 'row 2');
  shop.click(all('.fold')[0]);
  await shop.settled(() => one('b').textContent === '1 open');
  shop.click(all('.row')[0]);
  await shop.settled(() => one('b').textContent === 'row 1');
  assert.equal(all('.fold')[0].textContent, 'open');
});

test('a page that remembers nothing has one as well, and nothing else', async () => {
  const page = await (await fetch(`${shop.site}/still`)).text();
  assert.match(
    page,
    /data-with="\{&quot;said&quot;:&quot;&lt;\/script&gt;&lt;b&gt;\\&quot;&quot;,&quot;day&quot;:&quot;\d{4}-\d\d-\d\d&quot;\}"/,
  );
  assert.match(page, /src="\/_js\//);
  assert.doesNotMatch(page, /\/_live\//);
  assert.equal((await fetch(`${shop.site}/_js/0000000000000000/js.js`)).status, 404);
});

test('what is wrong with one is said where it is', () => {
  const app = work('scripts-wrong');
  writeFileSync(join(app, 'package.blood'), 'Package {\n    name: "wrong"\n    src: "."\n    entry: "main"\n}\n');
  const said = (html, files = {}) => {
    const has = {
      'shop.model.bs': MODEL,
      'chart.js': CHART.replace("import { bar } from './lib/bars.js';", ''),
      ...files,
      'shop.html.bs': html,
    };
    for (const [file, text] of Object.entries(has)) {
      mkdirSync(dirname(join(app, file)), { recursive: true });
      writeFileSync(join(app, file), text);
    }
    const done = spawnSync(compiler(), ['check'], { cwd: app, encoding: 'utf8' });
    return `${done.stdout}${done.stderr}`;
  };
  const USE = 'use component Chart(title: text, pick: action(id: int)) from "chart.js"\n';
  const SHOP = (x) => `${USE}component Shop { state { n: int = 0 } ${x} }`;
  assert.match(said(USE.replace('chart.js', 'chat.js')), /shop\.html\.bs:1:\d+: there is no file chat\.js/);
  assert.match(said(USE.replaceAll('Chart', 'Graph')), /1:\d+: chart\.js exports no `Graph`/);
  assert.match(
    said(USE.replace('chart.js', 'https://cdn.example/x/chart.js')),
    /part of it: keep the file beside this one, and say `from "chart\.js"`/,
  );
  assert.match(said(USE.replace('chart.js', 'chart')), /the path of a file of JavaScript/);
  assert.match(
    said(USE, { 'chart.js': "import d3 from 'd3';\nexport function Chart() {}" }),
    /chart\.js: this imports "d3", which is a package.*`npm install d3`, then `npx esbuild d3 --bundle/,
  );
  assert.match(said(USE, { 'chart.js': "import './gone.js';\nexport class Chart {}" }), /chart\.js: there is no file gone\.js/);
  assert.match(said(SHOP('Chart title=n on pick(id) { n = id }')), /expected text here, and this is int/);
  assert.match(said(SHOP('Chart title="x" on pick { n = 1 }')), /^((?!shop\.html\.bs:).)*$/s);
  assert.match(
    said(SHOP('Chart title="x" on pick(a, b) { n = a }')),
    /with `pick` of `Chart` comes one thing, each to be given a name here: `on pick\(id\)`/,
  );
  assert.match(said(SHOP('Chart title="x" on pick(n) { n = 1 }')), /`n` is already here/);
  assert.match(said(SHOP('button { "x" } on click(e) { n = 1 }')), /nothing comes with `on click`/);
  assert.match(
    said(`component Row(pick: action(id: int)) { button { "x" } on click { do pick } }`),
    /with `pick` comes id: int: `do pick\(…\)`/,
  );
  assert.match(said(`component Row(pick: action) { button { "x" } on click { do pick(1) } }`), /`pick` takes nothing/);
  assert.match(said(`component Row(pick: text(id: int)) { p { "x" } }`), /nothing comes with a `text`/);
  assert.match(said(SHOP('p { Chart title="x" on pick(id) { n = id } }')), /`Chart` draws `div`/);
  // What the docs show is right, and so is the example.
  const docs = readFileSync(join(ROOT, 'docs/html.md'), 'utf8');
  const [, page] = /```\n(\/\/ left\.html\.bs\n[^]*?)```/.exec(docs);
  const [, chart] = /```js\n(\/\/ chart\.js\n[^]*?)```/.exec(docs);
  assert.doesNotMatch(said(page, { 'chart.js': chart }), /html\.bs:|there is no|exports no/);
  const example = work('scripts-example');
  cpSync(join(ROOT, 'examples/chart'), example, { recursive: true, filter: (x) => !/\/gen$|app\.db/.test(x) });
  const done = spawnSync(compiler(), ['check'], { cwd: example, encoding: 'utf8' });
  assert.equal(done.status, 0, done.stdout + done.stderr);
});
