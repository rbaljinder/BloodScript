// An app that is built and served, with its first page open in something that does as a browser does.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

/** `stock` is what a new shop has, in Blood. */
export async function browse(name, files, stock) {
  const app = work(name);
  for (const file of ['main.blood', 'package.blood', 'package.lock', 'app.config.bs'])
    cpSync(join(ROOT, 'examples/basket', file), join(app, file));
  const main = readFileSync(join(app, 'main.blood'), 'utf8');
  const first = main.replace(/let names = [^]*?\n}\n/, `${stock}\n}\n`).replace(/shop\.model\.bikes\([^)]*\)/, 'shop.model.bikes("")');
  writeFileSync(join(app, 'main.blood'), first);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), text);
  }
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const port = 14000 + (process.pid % 2000);
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), DATABASE: 'live.db' } });
  try {
    return await open(app, site, server);
  } catch (error) {
    server.kill();
    throw error;
  }
}

async function open(app, site, server) {
  let said = '';
  for (const x of [server.stdout, server.stderr]) x.on('data', (d) => (said += d));
  for (let i = 0; !said.includes('http:'); i++) {
    assert.ok(i < 100, said);
    await new Promise((go) => setTimeout(go, 100));
  }
  const source = await (await fetch(`${site}/`)).text();

  const { Window } = await import('happy-dom');
  const page = new Window({ url: `${site}/` });
  for (const x of ['document', 'location', 'history', 'DOMParser', 'CustomEvent', 'MutationObserver']) globalThis[x] = page[x];
  globalThis.addEventListener = page.addEventListener.bind(page);
  // Nothing here is laid out, so a test says itself what somebody has scrolled to.
  const watched = new Set();
  let tell;
  globalThis.IntersectionObserver = class {
    constructor(done) {
      tell = done;
    }
    observe(x) {
      watched.add(x);
    }
    unobserve(x) {
      watched.delete(x);
    }
  };
  const seen = [];
  const net = { down: false, wait: 0 };
  const real = globalThis.fetch;
  globalThis.fetch = async (to, options) => {
    seen.push(`${options?.method === 'POST' ? 'POST ' : ''}${to}`);
    if (net.wait) await new Promise((go) => setTimeout(go, net.wait));
    if (net.down) throw new TypeError('Failed to fetch');
    return real(new URL(to, site), options);
  };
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

  // The components that are in JavaScript are files that import each other, as they are here then.
  const scripts = /src="(\/_js\/[^"]+)"/.exec(source)?.[1];
  const brought = [];
  for (const left = [scripts].filter(Boolean); left.length;) {
    const at = left.pop();
    if (brought.includes(at)) continue;
    brought.push(at);
    const got = await real(site + at);
    assert.equal(got.status, 200, at);
    const text = await got.text();
    const to = join(app, at.replace(/js$/, 'mjs'));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, text.replace(/(["']\.[^"']*\.)js(["'])/g, '$1mjs$2'));
    for (const [, x] of text.matchAll(/["'](\.\.?\/[^"']+\.js)["']/g)) left.push(new URL(x, site + at).pathname);
  }
  if (scripts) await import(join(app, scripts.replace(/js$/, 'mjs')));

  const settled = async (what) => {
    for (let i = 0; ; i++) {
      if (what()) return;
      assert.ok(i < 200, `${what} never was so: ${document.body.textContent}`);
      await new Promise((go) => setTimeout(go, 20));
    }
  };
  await settled(() => [...document.querySelectorAll('[data-live]')].every((x) => x.hasAttribute('data-ready')));
  return {
    site,
    page,
    source,
    brought,
    seen,
    net,
    settled,
    click: (x) => x.dispatchEvent(new page.MouseEvent('click', { bubbles: true, cancelable: true })),
    type(x, value, what = 'input') {
      x.value = value;
      x.dispatchEvent(new page.Event(what, { bubbles: true }));
    },
    scroll: () => tell([...watched].filter((x) => x.isConnected).map((target) => ({ target, isIntersecting: true }))),
    async close() {
      server.kill();
      await page.happyDOM.close();
    },
  };
}
