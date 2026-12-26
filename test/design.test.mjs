// `bs add design`: the components of a page and how they look, which are an app's own from then on.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { browse } from './browser.mjs';
import { ROOT, work } from './fixtures.mjs';

const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const FILES = ['design.html.bs', 'design.style.bs'];

test('it writes two files, and never over what is there', () => {
  const app = work('design-add');
  const add = (what, cwd = app) => spawnSync(compiler(), ['add', what], { cwd, encoding: 'utf8' });
  cpSync(join(ROOT, 'starter/package.blood'), join(app, 'package.blood'));
  assert.match(add('desing').stderr, /there is no `desing` to add; there is `design`/);
  const { status, stdout, stderr } = add('design');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /import "design\.html\.bs"/);
  for (const file of FILES) assert.equal(readFileSync(join(app, file), 'utf8'), read(`design/${file}`));
  const again = add('design');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /design\.html\.bs: it is there already, and is yours/);
});

test('the example has them as they are, uses every one, and the docs name every one', () => {
  for (const file of FILES) assert.equal(read(`examples/design/${file}`), read(`design/${file}`));
  const all = [...read('design/design.html.bs').matchAll(/^component (\w+)/gm)].map(([, name]) => name);
  assert.ok(all.length > 25, all.join(' '));
  const used = read('examples/design/shop.html.bs') + read('examples/design/parts.html.bs');
  const docs = read('docs/design.md').split('## What there is')[1];
  for (const name of all) {
    assert.match(used, new RegExp(`\\b${name}\\b`), name);
    assert.ok(docs.includes(`\`${name}\``), name);
  }
  const { status, stdout, stderr } = spawnSync(compiler(), ['check'], { cwd: join(ROOT, 'examples/design'), encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
  assert.doesNotMatch(stdout + stderr, /no page has|like none/);
});

const PAGES = {
  'shop.model.bs': `
    table Bike { name: text  paid: int = 0 }
    query bikes(search: text) -> [Bike] { from Bike where contains(name, $search) }
    change add_bike(name: text) -> int { add Bike { name } }
  `,
  'shop.html.bs': `
    import "shop.model.bs"
    import "design.html.bs"
    component Shop(bikes: [Bike]) {
      state { asking: bool = false  sure: int = 0  gone: int = 0 }
      Button kind="primary" { "Ask" } on click { asking = true }
      b { "{sure} {gone}" }
      Confirm title="Sure?" said="{count(bikes)} bikes" open=asking on sure { asking = false  sure = sure + 1 } on close { asking = false  gone = gone + 1 }
      ProgressBar label="So far" value=1
      Grid least="20rem" { "Wide" }
    }
  `,
  'front.route.bs': `
    import "shop.model.bs"
    import "shop.html.bs"
    style "design.style.bs"
    page "/" "Shop" -> Shop bikes=bikes("")
  `,
};

test('a dialog is open over a page that waits, and whoever reads it may close it', async () => {
  for (const file of FILES) PAGES[file] = read(`design/${file}`);
  const shop = await browse('design', PAGES, 'for name in ["Heron", "Swift"] { let _ = shop.model.add_bike(name)? }');
  try {
    const { page, source, click, settled } = shop;
    const one = (q) => document.querySelector(q);
    const ways = [];
    const { showModal } = page.HTMLDialogElement.prototype;
    page.HTMLDialogElement.prototype.showModal = function () {
      ways.push(this.textContent);
      return showModal.call(this);
    };
    assert.match(source, /<progress [^>]*value="1" max="100"/);
    assert.match(source, /style="--least:20rem"/);
    // It is not drawn while it is closed.
    assert.doesNotMatch(source, /2 bikes<\/p>/);

    click(one('.primary'));
    await settled(() => one('dialog').open);
    // With all that is in it, so that the focus has somewhere to go.
    assert.deepEqual(ways, ['Sure?2 bikesNoYes']);

    // What closes it here is no reader's doing, so nobody is told.
    click(one('dialog .danger'));
    await settled(() => !one('dialog').open);
    await new Promise((go) => setTimeout(go, 50));
    assert.equal(one('b').textContent, '1 0');

    // Escape is, and it may be opened again after.
    click(one('.primary'));
    await settled(() => one('dialog').open);
    one('dialog').close();
    await settled(() => one('b').textContent === '1 1');
    click(one('.primary'));
    await settled(() => one('dialog').open);
    assert.equal(ways.length, 3);
  } finally {
    await shop.close();
  }
});
