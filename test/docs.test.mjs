/** `docs/`, a page for each language: its samples compile, what the compiler is said to say it says, and its links lead somewhere. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { DOCS, kept, read, samples } from '../docs/keep.mjs';
import { ROOT, work } from './fixtures.mjs';

test('each language has a page of its own', () => {
  const { stdout } = spawnSync(compiler(), ['language', 'none-such'], { encoding: 'utf8' });
  assert.equal(stdout, '');
  for (const kind of ['page', 'model', 'route', 'flow', 'rules', 'resource', 'config', 'ui', 'app']) {
    assert.ok(DOCS.includes(`${kind}.md`), kind);
    assert.match(read(`${kind}.md`), /^## Every word$/m, kind);
    assert.match(read('README.md'), new RegExp(`\\(${kind}\\.md\\)`));
  }
});

test('its samples compile, those of a page together', () => {
  const dir = work('docs');
  let count = 0;
  for (const doc of DOCS) {
    const files = samples(read(doc)).filter(([name]) => !name.startsWith('wrong.'));
    if (files.length === 0) continue;
    const at = join(dir, doc);
    mkdirSync(at);
    assert.equal(new Set(files.map(([name]) => name)).size, files.length, `${doc} has two files of one name`);
    for (const [name, body] of files) writeFileSync(join(at, name), body);
    const { status, stdout, stderr } = spawnSync(compiler(), ['check', ...files.map(([name]) => join(at, name))], { encoding: 'utf8' });
    assert.equal(status, 0, `${doc}\n${stdout}${stderr}`);
    count += files.length;
  }
  assert.ok(count > 20, `${count} samples`);
});

test('what the compiler says there is what it says: `node docs/keep.mjs` writes it', () => {
  for (const doc of DOCS) assert.equal(read(doc), kept(doc, read(doc)), doc);
});

test('links lead somewhere', () => {
  const anchors = (text) =>
    [...text.replaceAll(/^```[\s\S]*?^```$/gm, '').matchAll(/^#+ (.*)$/gm)].map(([, x]) =>
      x
        .toLowerCase()
        .replaceAll(/[^\p{L}\p{N}\s_-]/gu, '')
        .replaceAll(' ', '-'),
    );
  const all = [...DOCS.map((d) => `docs/${d}`), ...readdirSync(ROOT).filter((f) => f.endsWith('.md'))];
  for (const from of all) {
    const text = readFileSync(join(ROOT, from), 'utf8');
    for (const [, to] of text.replaceAll(/^```[\s\S]*?^```$/gm, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(to)) continue;
      const [path, anchor] = to.split('#');
      const file = path ? join(ROOT, from, '..', path) : join(ROOT, from);
      assert.ok(existsSync(file), `${from}: ${to}`);
      if (anchor) assert.ok(anchors(readFileSync(file, 'utf8')).includes(anchor), `${from}: ${to}`);
    }
  }
});
