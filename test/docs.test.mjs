/** `docs/`, a page for each language: its samples compile, what the compiler is said to say it says, and its links lead somewhere. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { DOCS, kept, read, samples } from '../docs/keep.mjs';
import { ROOT, work } from './fixtures.mjs';

test('each language has a page of its own', () => {
  const { stdout } = spawnSync(compiler(), ['language', 'none-such'], { encoding: 'utf8' });
  assert.equal(stdout, '');
  for (const kind of ['html', 'style', 'model', 'route', 'flow', 'rules', 'resource', 'config', 'ui', 'app']) {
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
    if (doc === 'design.md') for (const x of ['html', 'style']) cpSync(join(ROOT, `design/design.${x}.bs`), join(at, `design.${x}.bs`));
    const { status, stdout, stderr } = spawnSync(compiler(), ['check', ...files.map(([name]) => join(at, name))], { encoding: 'utf8' });
    assert.equal(status, 0, `${doc}\n${stdout}${stderr}`);
    count += files.length;
  }
  assert.ok(count > 20, `${count} samples`);
});

test('the app of "Start here" is one, made as it says', { timeout: 300000 }, async () => {
  const text = read('start.md');
  const at = work('start');
  const bs = (cwd, ...args) => {
    const { status, stdout, stderr } = spawnSync(compiler(), args, { cwd, encoding: 'utf8' });
    assert.equal(status, 0, stdout + stderr);
  };
  bs(at, 'new', 'notes');
  const app = join(at, 'notes');
  for (const [name, body] of samples(text)) writeFileSync(join(app, name), body);
  const [first, call, tests] = [...text.matchAll(/^```blood\n([\s\S]*?)^```$/gm)].map(([, x]) => x);
  writeFileSync(join(app, 'price_tests.blood'), tests);
  const [prepare, line] = call.split('\n');
  const main = readFileSync(join(app, 'main.blood'), 'utf8');
  assert.ok(main.includes(`${prepare}\n`) && !main.includes('first('));
  writeFileSync(join(app, 'main.blood'), `${main.replace(prepare, `${prepare}\n${line}`)}\n${first}`);
  bs(app, 'test');
  bs(app, 'build', '--dev', '-o', 'gen/app');
  const port = 21000 + (process.pid % 2000);
  const site = `http://127.0.0.1:${port}`;
  const server = spawn(join(app, 'gen/app'), { cwd: app, env: { ...process.env, PORT: String(port), FIRST_PASSWORD: 'something long' } });
  try {
    for (let i = 0; i < 100 && !(await fetch(site).catch(() => null)); i++) await new Promise((go) => setTimeout(go, 100));
    const post = (path, body, cookie = '') =>
      fetch(site + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(body), headers: { cookie } });
    assert.match(
      await (await post('/sign-in', { email: 'ada@example.com', password: 'x' })).text(),
      /That is not the address and password/,
    );
    const inside = await post('/sign-in', { email: 'Ada@Example.com', password: 'something long' });
    const cookie = inside.headers.get('set-cookie').split(';')[0];
    const get = async (path) => (await fetch(site + path, { headers: { cookie } })).text();
    assert.equal((await post('/new', { body: 'Buy ÄPPLE' }, cookie)).status, 303);
    assert.match(await get('/?like=ÄPPle'), /Buy ÄPPLE/);
    assert.match(await get('/notes/1'), /<textarea name="body">Buy ÄPPLE<\/textarea>/);
    assert.match(
      await (await post('/notes/1', { body: '' }, cookie)).text(),
      /<textarea name="body"><\/textarea>.*A note says something\./,
    );
    assert.equal((await post('/notes/1/done', {}, cookie)).status, 303);
    assert.match(await get('/'), /<li class="done">/);
  } finally {
    server.kill();
  }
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
