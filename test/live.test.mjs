/** A component with a `state` goes on in the browser: what it is told, what it does there, and what is said of one that is wrong. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const FILES = {
  'shop.model.bs': `
    table Bike { name: text  cents: int  paid: int  supplier: text  code: secret? }
    query bikes(like: text) -> [Bike] { from Bike  where contains(lower(name), lower($like))  sort name }
    change add_bike(name: text) -> int { add Bike { name  cents = 100  paid = 40  supplier = "Gruber" } }
  `,
  'price.rules.bs': `
    rules off(count: int) -> int {
      when count > 2 -> 10
      else -> 0
    }
  `,
  'say.blood': 'namespace say\n\npub fn loud(s: str) -> str { std.text.ascii_upper_str(s) }\n',
  'parts.page.bs': `
    import "shop.model.bs"

    // Neither remembers anything: what is done in them is for whoever draws them.
    component Panel(title: text) { section { h2 { = title } slot } }
    component Press(says: text, press: action) { button class="press" { = says } on click { do press } }
    component Twice(says: text, both: action) { div { Press says="{says} one" press=both  Press says="{says} two" on press { do both } } }

    // This one does, and draws one element: that is its own.
    component Row(bike: Bike, want: action) {
      state { open: bool = false }
      li {
        b { = bike.name }
        button class="open" { = open ? "Less" : "More" } on click { open = !open }
        button class="want" { "Want" } on click { do want }
        if open { i { "€{bike.cents}" } }
      }
    }
  `,
  'shop.page.bs': `
    import "shop.model.bs"
    import "parts.page.bs"
    import "price.rules.bs"
    use loud(s: text) -> text from "say.loud"

    type Kind = "road" | "city"
    type Want { name: text  count: int }

    component Shop(bikes: [Bike], note: text) {
      state {
        search: text = ""
        wants: [Want]
        kind: Kind?
        about: text = ""
        many: int?
      }
      load bikes by search
      let all = sum(wants.count)

      // Two things side by side, so an element is put round them.
      header {
        input name="search" value=search
        select name="kind" value=kind { option value="" { "All" } option value="road" { "Road" } option value="fast" { "Fast" } }
        textarea name="about" value=about
        input name="many" type="number" value=many
        output { "{loud(kind ?? "all")} {about} {many ?? 0} {off(all)}" }
      }
      Panel title="Bikes" {
        ul {
          each b in bikes by b.id {
            Row bike=b on want {
              if count(wants where it.name == b.name) > 0 { update wants { count = count + 1 } where name == $b.name }
              else { add wants { name = b.name  count = 1 } }
            }
          } else { li class="none" { "None" } }
        }
        button class="clear" { "Clear" } on click { delete wants where true }
        Twice says="Add" on both { wants = [Want { name = "All", count = 5 }] }
      }
      each w in wants by w.name { p { "{w.name} {w.count}" } }
    }

    component Two(bikes: [Bike], search: text) { main { Shop bikes=bikes search=search note="not said"  Count  Count } }
    component Count { state { n: int = 0 } p class="count" { = n button { "+" } on click { n = n + 1 } } }
    component Still(name: text) { p { = name } }
  `,
  'front.route.bs': `
    import "shop.model.bs"
    import "shop.page.bs"
    page "/" "Bikes" (search: text = "") -> Two bikes=bikes(search) search=search
    page "/still" "Still" -> Still name="Tern"
  `,
};

let server;
let site;
let page;
let source;
const seen = [];

const settled = async (what) => {
  for (let i = 0; ; i++) {
    if (what()) return;
    assert.ok(i < 200, `${what} never was so: ${document.body.textContent}`);
    await new Promise((go) => setTimeout(go, 20));
  }
};
const one = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const click = (x) => x.dispatchEvent(new page.MouseEvent('click', { bubbles: true, cancelable: true }));
const type = (x, value, what = 'input') => {
  x.value = value;
  x.dispatchEvent(new page.Event(what, { bubbles: true }));
};

before(async () => {
  const app = work('live');
  for (const name of ['main.blood', 'package.blood', 'package.lock', 'app.config.bs'])
    cpSync(join(ROOT, 'examples/basket', name), join(app, name));
  const main = readFileSync(join(app, 'main.blood'), 'utf8');
  const stock = 'for name in ["Heron", "Swift", "Tern"] { let _ = shop.model.add_bike(name)? }';
  writeFileSync(join(app, 'main.blood'), main.replace(/let names = [^]*?\n}\n/, `${stock}\n}\n`));
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(app, name)), { recursive: true });
    writeFileSync(join(app, name), text);
  }
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 14000 + (process.pid % 2000);
  site = `http://127.0.0.1:${port}`;
  server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: 'live.db' } });
  let said = '';
  for (const x of [server.stdout, server.stderr]) x.on('data', (d) => (said += d));
  for (let i = 0; !said.includes('http:'); i++) {
    assert.ok(i < 100, said);
    await new Promise((go) => setTimeout(go, 100));
  }
  source = await (await fetch(`${site}/`)).text();

  const { Window } = await import('happy-dom');
  page = new Window({ url: `${site}/` });
  for (const name of ['document', 'location', 'history', 'DOMParser', 'CustomEvent']) globalThis[name] = page[name];
  const real = globalThis.fetch;
  globalThis.fetch = (to, options) => (seen.push(String(to)), real(to, options));
  // happy-dom's `closest` answers with a `select` that is not `===` the one everything else finds. A browser's is.
  const { closest } = page.Element.prototype;
  page.Element.prototype.closest = function (what) {
    const found = closest.call(this, what);
    return found?.nodeName === 'SELECT' ? document.querySelector(`select[name=${found.name}]`) : found;
  };
  document.write(source);
  const from = /src="(\/_live\/[^"]+)"/.exec(source)[1];
  const script = await real(site + from);
  assert.equal(script.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const file = join(app, 'live.mjs');
  writeFileSync(file, (await script.text()).replace('import.meta.url', JSON.stringify(site + from)));
  await import(file);
  await settled(() => all('[data-live]').every((x) => x.hasAttribute('data-ready')));
});
after(async () => {
  server?.kill();
  await page?.happyDOM.close();
});

test('what a component does not use never leaves the server', () => {
  assert.match(source, /"name":"Heron"/);
  for (const x of ['Gruber', 'not said', '"paid":40']) assert.ok(!source.includes(x), x);
});

test('a page whose components remember nothing is told nothing of a browser', async () => {
  assert.match(await (await fetch(`${site}/still`)).text(), /<body><p>Tern<\/p><\/body>/);
});

test('the program is the app’s own, and is had once', () => {
  assert.equal(source.match(/<script type="module"/g).length, 1);
  assert.equal(source.match(/<script type="application\/json">/g).length, 6);
  assert.equal(all('script').length, 0, 'and what came along is taken out of the page');
});

test('each component has what it remembers for itself', () => {
  const [a, b] = all('.count button');
  click(a);
  click(a);
  click(b);
  assert.deepEqual(
    all('.count').map((x) => x.textContent),
    ['2+', '1+'],
  );
});

test('a component in another does its own, and leaves an action to the one it is in, which redraws it as it was', () => {
  const row = all('li')[1];
  click(row.querySelector('.open'));
  assert.equal(row.textContent, 'SwiftLessWant€100');
  click(row.querySelector('.want'));
  click(row.querySelector('.want'));
  assert.equal(one('main > div > p').textContent, 'Swift 2');
  assert.equal(all('li')[1], row);
  assert.equal(row.textContent, 'SwiftLessWant€100');
});

test('what stands in the block of a component is still of whoever wrote it', () => {
  click(one('.clear'));
  assert.equal(one('main > div > p'), null);
});

test('an action goes through as many components as it is handed on by', () => {
  for (const button of all('.press')) {
    click(one('.clear'));
    click(button);
    assert.equal(one('main > div > p').textContent, 'All 5');
  }
  assert.match(one('output').textContent, /10$/, 'a rule is asked in the browser as well');
});

test('what is typed and chosen is remembered', () => {
  type(one('select'), 'road', 'change');
  type(one('select'), 'fast', 'change');
  assert.equal(one('output').textContent, 'ROAD  0 10');
  assert.equal(one('select').value, 'road');
  type(one('textarea'), 'a <b> & c');
  type(one('input[type=number]'), '7');
  assert.equal(one('output').textContent, 'ROAD a <b> & c 7 10');
  type(one('input[type=number]'), '');
  type(one('select'), '', 'change');
  assert.equal(one('output').textContent, 'ALL a <b> & c 0 10');
});

test('what is loaded is asked for at the address of the page, once somebody stops typing', async () => {
  seen.length = 0;
  const row = all('li')[1];
  for (const x of ['s', 'sw', 'swi']) type(one('input'), x);
  assert.equal(one('main > div').getAttribute('aria-busy'), 'true');
  await settled(() => all('li').length === 1);
  assert.deepEqual(seen, [`${site}/?search=swi`]);
  assert.equal(location.search, '?search=swi');
  assert.equal(one('main > div').hasAttribute('aria-busy'), false);
  assert.equal(one('li'), row);
  assert.equal(row.textContent, 'SwiftLessWant€100', 'and is open as it was');
  assert.equal(one('main > div > p').textContent, 'All 5');
  type(one('input'), 'nothing');
  await settled(() => one('.none'));
  type(one('input'), '');
  await settled(() => all('li').length === 3);
  assert.equal(location.search, '');
  assert.equal(all('li')[1].textContent, 'SwiftMoreWant', 'one that was gone begins anew');
  assert.match(await (await fetch(`${site}/?search=her`)).text(), /value="her"/);
});

const wrong = (files, name = 'a.page.bs') => {
  const dir = work('live-wrong');
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
  const { status, stderr, stdout } = spawnSync(compiler(), ['check', name], { cwd: dir, encoding: 'utf8' });
  return status === 0 ? '' : (stdout + stderr).split('\n')[0];
};

test('what is wrong is said where it is', () => {
  const said = {
    'component A { p { "x" } on click { } }': /nothing is remembered in `A`, so there is nothing to do here: give it a `state \{ … }`/,
    'component A { state { n: int } p { = n } }': /say what `n` begins as: `n: int = …`/,
    'component A { state { n: int = 0 } p { = n } on clik { n = 1 } }':
      /nothing is called `clik` that is done to an element; did you mean click/,
    'component A { state { n: int = 0 } p { = n } on click { m = 1 } }': /there is no `m` in the `state`/,
    'component A(m: int) { state { n: int = 0 } p { = n } on click { m = 1 } }': /`m` is not in the `state`, so it does not change/,
    'component A { state { n: int = 0 } p { = n } on click { do save } }':
      /`A` is given no action `save`: have it take one, `save: action`/,
    'component A { state { n: int = 0 } p { = n  slot } }': /`A` has a `state`, so it is drawn again by itself, and the block/,
    'component B(go: action) { p { "x" } on click { do go } } component A { state { n: int = 0 } B on gone { n = 1 } }':
      /`B` takes no action `gone`; did you mean go/,
    'component B(go: action) { p { "x" } on click { do go } } component A { state { n: int = 0 } p { = n B } }': /B needs `go`: action/,
    'component A(all: [text]) { state { n: text = "" } load al by n\n p { = n } }': /it takes no `al`; did you mean all/,
    'component A(all: [text]) { state { n: text = "" } load all by m\n p { = n } }': /there is no `m` in the `state`/,
    'component A(all: [text]) { state { n: [text] } load all by n\n p { = count(n) } }': /goes by a text, a number, a bool or a day/,
    'component A(all: [text]) { load all by n\n p { = count(all) } }': /goes by something in the `state`, and this component has none/,
  };
  for (const [source, why] of Object.entries(said)) assert.match(wrong({ 'a.page.bs': source }), why, source);
});

test('a page with something to do is for an app, not for a host that draws it', () => {
  const dir = work('live-page');
  writeFileSync(join(dir, 'a.page.bs'), 'component A { state { n: int = 0 } p { = n } }');
  const { status, stderr } = spawnSync(compiler(), ['page', 'a.page.bs', 'out'], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(status, 0);
  assert.match(stderr, /a\.page\.bs: this goes on in the browser as part of an app, which `bs build` makes/);
});

test('a secret is not drawn where the browser has it, and a page is asked for with what its component goes by', () => {
  const model = 'table Person { name: text  code: secret }\nquery people() -> [Person] { from Person }';
  const view = (body) =>
    `import "p.model.bs"\ncomponent A(all: [Person]) { state { q: text = "" } load all by q\n div { input value=q each p in all { ${body} } } }`;
  assert.match(wrong({ 'p.model.bs': model, 'a.page.bs': view('if p.code == "x" { b { "y" } }') }), /secret/);
  const route = (to) => `import "p.model.bs"\nimport "a.page.bs"\n${to}`;
  const files = { 'p.model.bs': model, 'a.page.bs': view('= p.name') };
  assert.match(
    wrong({ ...files, 'r.route.bs': route('page "/" "A" -> A all=people()') }, 'r.route.bs'),
    /asks for this page again with another `q`.*ask for it, `\(q: text\)`, and give it to the page, `q=q`/,
  );
  assert.match(
    wrong({ ...files, 'r.route.bs': route('page "/" "A" (q: text = "") -> A all=people()') }, 'r.route.bs'),
    /is drawn for the `q` that is asked for: give it that, `q=q`/,
  );
  assert.equal(wrong({ ...files, 'r.route.bs': route('page "/" "A" (q: text = "") -> A all=people() q=q') }, 'r.route.bs'), '');
});
