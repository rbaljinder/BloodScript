/**
 * The page is the same page: what Blood draws is, byte for byte, what `react-dom/server` draws from the
 * React component written beside it. Over random pages and props, so the cases are not only ones
 * someone thought of. `BS_SEED` and `BS_PAGES` widen the search.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { build, compiler } from '../bs.mjs';
import { loadPage } from '../host.mjs';
import { page, props, random } from './random.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const seed = Number(process.env.BS_SEED ?? 23);
const PAGES = Number(process.env.BS_PAGES ?? 80);

/** Writes the page without what the compiler refuses in it, `t != t` or `!x` where `x` is there: chance says that now and then. */
const written = (source) => {
  const without = new Set();
  const why = [];
  for (;;) {
    const text = page(seed, PAGES, without);
    writeFileSync(source, text);
    const { stdout, stderr } = spawnSync(compiler(), ['check', source], { encoding: 'utf8' });
    const wrong = [...`${stdout}${stderr}`.matchAll(/random\.page\.bs:(\d+):\d+: (.*)/g)];
    if (wrong.length === 0) return why;
    const before = without.size;
    for (const [, line, say] of wrong) {
      const views = text
        .split('\n', Number(line))
        .join('\n')
        .match(/^component C\d+\(/gm);
      without.add(Number(/\d+/.exec(views.at(-1))[0]));
      why.push(`${views.at(-1).slice(10, -1)}: ${say}`);
    }
    assert.ok(without.size > before, why.join('\n'));
  }
};

test('random pages draw what React draws', async () => {
  // Beside the repository's node_modules, where the React written here finds its runtime.
  mkdirSync(join(HERE, '..', 'dist'), { recursive: true });
  const work = mkdtempSync(join(HERE, '..', 'dist', 'parity-'));
  const source = join(work, 'random.page.bs');
  const left = written(source);
  // The pages every run draws are all right; of others a few are not.
  assert.ok(left.length <= (process.env.BS_SEED ? PAGES / 5 : 0), left.join('\n'));
  if (left.length > 0) console.log(`  left out: ${left.join('\n  ')}`);
  build(source, { out: work });
  const drawn = await loadPage(readFileSync(join(work, 'random.wasm')), JSON.parse(readFileSync(join(work, 'random.json'), 'utf8')));
  const react = await import(join(work, 'random.js'));
  const quiet = console.error;
  console.error = () => {};
  const r = random(seed + 7);
  let compared = 0;
  let characters = 0;
  try {
    for (const name of ['Picture', ...Array.from({ length: PAGES }, (_, i) => `C${i}`)]) {
      for (let k = 0; k < 40; k += 1) {
        const given = props(r);
        const want = renderToString(createElement(react[name], given));
        const got = drawn.draw(name, given);
        assert.equal(got, want, `${name} of ${source} with ${JSON.stringify(given)}`);
        compared += 1;
        characters += want.length;
      }
    }
  } finally {
    console.error = quiet;
  }
  console.log(`  ${compared} drawings, ${characters} characters, the same`);
});
