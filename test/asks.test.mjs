// What a component asks the server for, in a page that stays: `load`, `send`, and what of its state stands in the address.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { compiler } from '../bs.mjs';
import { browse } from './browser.mjs';
import { work } from './fixtures.mjs';

const MODEL = `
  table Bike { name: text  cents: int  left: int }
  query bikes(like: text) -> [Bike] { from Bike  where contains(name, $like)  sort name }
  query some(like: text, many: int) -> [Bike] { from Bike  where contains(name, $like)  sort name  limit $many }
  change add_bike(name: text) -> int { add Bike { name  cents = 100  left = 2 } }
  change sell(id: int, count: int) -> bool { update Bike { left = left - $count } where id == $id && left >= $count }
`;
const FILES = {
  'shop.model.bs': MODEL,
  'shop.html.bs': `
    import "shop.model.bs"
    type Tab = "all" | "told"
    type Told { what: text  sure: bool? }
    component Shop(bikes: [Bike]) {
      state {
        search: text = ""
        many: int = 2
        tab: Tab = "all" in address push
        fold: bool = false in address
        told: [Told]
      }
      load bikes by search, many keep 5m
      input name="search" value=search
      button class="fold" { = fold ? "true" : "false" } on click { fold = !fold }
      each t in ["all", "told"] by t { button class="tab" { = t } on click { tab = t == "all" ? "all" : "told" } }
      if loading { i { "loading" } }
      if failed { em { "failed" } }
      button class="load" { "Again" } on click { load bikes }
      if tab == "all" {
        each b in bikes by b.id {
          li {
            span { "{b.name} {b.left}" }
            each n in [1, 5] by n {
              button class="buy" disabled=sending { = n } on click {
                update bikes { left = left - $n } where id == $b.id
                send "/bikes/{b.id}/sell" { count = n }
                then { add told { what = "{n} {b.name}" }  update told { sure = true } where what == "{$n} {$b.name}" }
                catch why { add told { what = why } }
              }
            }
          }
        }
        if count(bikes) == many { u { "more" } on visible { many = many + 2 } }
      }
      b { "{count(told)} told" }
      each t in told { q class=(t.sure ?? false ? "sure" : "no") { = t.what } }
    }
  `,
  'front.route.bs': `
    import "shop.model.bs"
    import "shop.html.bs"
    page "/" "Bikes" (search: text = "", many: int = 2, tab: Tab = "all", fold: bool = false) -> Shop bikes=some(search, many) search=search many=many tab=tab fold=fold
    post "/bikes/{id: int}/sell" (count: int) {
      check count: do sell(id, count) else "Not that many."
      redirect "/"
    }
  `,
};

let shop;
const one = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const says = () => all('li span').map((x) => x.textContent);
const buy = (name, n) =>
  all('li')
    .find((x) => x.textContent.startsWith(name))
    .querySelectorAll('.buy')[n];
const here = () => location.pathname + location.search;
const rest = () => new Promise((go) => setTimeout(go, 200));

before(async () => {
  const names = '"Crane", "Heron", "Swift", "Tern", "Wren"';
  shop = await browse('asks', FILES, `for name in [${names}] { let _ = shop.model.add_bike(name)? }`);
});
after(() => shop?.close());

test('what is sent is shown at once, and then as the server has it', async () => {
  const { click, seen, net, settled, site } = shop;
  seen.length = 0;
  net.wait = 40;
  click(buy('Heron', 0));
  assert.deepEqual(says(), ['Crane 2', 'Heron 1'], 'at once');
  assert.ok(buy('Heron', 0).hasAttribute('disabled'), 'and says that it waits');
  await settled(() => one('q'));
  assert.equal(one('q').outerHTML, '<q class="sure">1 Heron</q>');
  await settled(() => seen.length === 2);
  assert.deepEqual(seen, ['POST /bikes/2/sell', `${site}/`]);
  await rest();
  assert.deepEqual(says(), ['Crane 2', 'Heron 1']);
  assert.ok(!buy('Heron', 0).hasAttribute('disabled'));
});

test('what the server refuses is as it was, and why is said', async () => {
  const { click, net, settled } = shop;
  click(buy('Crane', 1));
  assert.deepEqual(says(), ['Crane -3', 'Heron 1']);
  await settled(() => all('q').length === 2);
  assert.equal(all('q')[1].textContent, 'Not that many.');
  assert.deepEqual(says(), ['Crane 2', 'Heron 1']);
  assert.ok(one('em'), 'it failed');
  net.down = true;
  click(buy('Crane', 0));
  await settled(() => all('q').length === 3);
  assert.equal(all('q')[2].textContent, 'The server cannot be reached.');
  assert.deepEqual(says(), ['Crane 2', 'Heron 1']);
  net.down = false;
});

test('what is loaded says that it is, or that it did not come, and is asked for again', async () => {
  const { click, type, net, settled, seen } = shop;
  type(one('input'), 'T');
  assert.ok(one('i'));
  await settled(() => says().join() === 'Tern 2');
  assert.ok(!one('i') && !one('em'));
  net.down = true;
  type(one('input'), 'W');
  await settled(() => one('em'));
  assert.deepEqual(says(), ['Tern 2'], 'what was there stays');
  net.down = false;
  click(one('.load'));
  await settled(() => says().join() === 'Wren 2');
  assert.equal(here(), '/?search=W');
  // It was had a moment ago.
  seen.length = 0;
  type(one('input'), 'T');
  assert.deepEqual(says(), ['Tern 2']);
  assert.equal(here(), '/?search=T');
  await rest();
  assert.deepEqual(seen, []);
});

test('there is more once somebody has scrolled there, until there is none', async () => {
  const { type, settled, scroll } = shop;
  type(one('input'), '');
  await settled(() => says().length === 2);
  scroll();
  await settled(() => says().length === 4);
  scroll();
  await settled(() => says().length === 5);
  assert.ok(!one('u'));
  assert.equal(here(), '/?many=6');
});

test('what is in the address is there for whoever loads it, and on the way back', async () => {
  const { click, page, settled, seen, site } = shop;
  seen.length = 0;
  const before = history.length;
  click(one('.fold'));
  assert.equal(here(), '/?many=6&fold=true');
  assert.equal(history.length, before, 'without `push` it is the same entry');
  const was = history.state;
  click(all('.tab')[1]);
  assert.equal(here(), '/?many=6&fold=true&tab=told');
  assert.equal(history.length, before + 1);
  assert.equal(all('li').length, 0);
  assert.match(await (await fetch(`${site}${here()}`)).text(), /<button[^>]*class="fold"[^>]*>true/);
  seen.length = 0;
  // What a browser does on the way back.
  history.replaceState(was, '', '/?many=6&fold=true&tab=all');
  const back = new page.Event('popstate');
  Object.defineProperty(back, 'state', { value: was });
  page.dispatchEvent(back);
  await settled(() => all('li').length === 5);
  assert.equal(one('b').textContent, '3 told', 'the rest is as it was');
  assert.deepEqual(seen, [], 'and nothing had to be asked for');
});

const wrong = (body, route = '') => {
  const dir = work('asks-wrong');
  writeFileSync(join(dir, 'shop.model.bs'), MODEL);
  writeFileSync(join(dir, 'a.html.bs'), `import "shop.model.bs"\n${body}`);
  writeFileSync(join(dir, 'front.route.bs'), `import "shop.model.bs"\nimport "a.html.bs"\n${route}`);
  const { status, stdout, stderr } = spawnSync(compiler(), ['check', 'shop.model.bs', 'a.html.bs', 'front.route.bs'], {
    cwd: dir,
    encoding: 'utf8',
  });
  return status === 0 ? '' : (stdout + stderr).split('\n')[0];
};

test('what is wrong is said where it is', () => {
  const page =
    'page "/" "A" -> A bikes=bikes("")\npost "/bikes/{id: int}/sell" (count: int) { let done = do sell(id, count)  redirect "/" }';
  const on = (step) => `component A(bikes: [Bike]) { state { n: int = 0  s: text = "" } load bikes\n p { = n } on click { ${step} } }`;
  assert.equal(wrong(on('send "/bikes/{n}/sell" { count = n }'), page), '');
  const form = 'component A(bikes: [Bike]) { state { s: text = "" } form { input name="s" value=s } on submit { s = "" } }';
  assert.equal(wrong(form, page), '', 'a form that is seen to here is not sent to where the page is');
  const said = {
    [on('send "/bikes/{n}/sel" { count = n }')]: /a\.html\.bs:3:\d+: nothing answers at `\/bikes\/\{…\}\/sel`; did you mean/,
    [on('send "/" { count = n }')]: /nothing takes a `post` at `\/`, only a `get`/,
    [on('send "/bikes/{n}/sell" { cont = n }')]: /asks for no `cont`; did you mean count/,
    [on('send "/bikes/{n}/sell"')]: /asks for `count` too, and nothing here sends it/,
    [on('send "/bikes/{n}/sell" { count = s }')]: /asks for `count: int`, and this is text/,
    [on('send "/bikes/{n}/sell" { count = n count = n }')]: /`count` is sent already/,
    [on('send "bikes" { count = n }')]: /goes to a `post` of this app, by its address/,
    [on('load bike')]: /no `bike` is loaded in `A`; did you mean bikes/,
    'component A(bikes: [Bike]) { state { n: [int] in address } p { = count(n) } }':
      /an address can have a text, a number, a bool or a day, and `n` is \[int\]/,
    'component A(bikes: [Bike]) { state { n: int = 0 } load bikes keep 5m\n p { = n } }':
      /this goes by nothing: `load bikes by search keep 5m`/,
    'component A(bikes: [Bike]) { state { n: int = 0 } load bikes by n keep 5\n p { = n } }': /how long is written with no quotes/,
    'component A(bikes: [Bike]) { state { n: int = 0 in address } p { = n } }':
      /`A` has its `n` in the address of the page.*ask for it, `\(n: int\)`/,
    'component A(bikes: [Bike], go: action) { p { "x" } on click { send "/" } }': /`A` has no `state`, and what is sent/,
  };
  const off = Object.entries(said).flatMap(([body, why]) => (why.test(wrong(body, page)) ? [] : [[body, wrong(body, page)]]));
  assert.deepEqual(off, []);
});
