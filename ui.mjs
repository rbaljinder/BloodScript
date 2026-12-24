/**
 * Builds a `.ui.bs` app: a window of its own, or a canvas on a page.
 *
 *   node ui.mjs today.ui.bs                  the window, in dist/ui/today
 *   node ui.mjs today.ui.bs --canvas         the page, in dist/ui/today-canvas: any web server serves it
 *   node ui.mjs today.ui.bs --run            the window, opened
 *
 * `BLOOD_SOURCE` is a checkout of Blood. Its `ui` is built beside the app: on Linux it does not compile from outside yet.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
// What an app draws with. Blood's `ui` has parts for a phone and the like beside these.
const PACKAGES = ['verify', 'abi', 'ui', 'ui/tokens', 'ui/authority', 'ui/doc', 'ui/handoff', 'ui/render_plan', 'ui/web', 'ui/app'];

const [file, ...flags] = process.argv.slice(2);
const stop = (why) => {
  console.error(why);
  process.exit(2);
};
if (!file?.endsWith('.ui.bs')) stop('which app: node ui.mjs today.ui.bs [--canvas | --run]');
const source = process.env.BLOOD_SOURCE;
if (!source || !existsSync(join(source, 'pkg/ui'))) stop('BLOOD_SOURCE is not a checkout of Blood: git clone --branch v0.0.19 https://github.com/anomalyco/blood');

const canvas = flags.includes('--canvas');
const name = basename(file, '.ui.bs');
const work = join(ROOT, '.build/ui', canvas ? `${name}-canvas` : name);
const out = join(ROOT, 'dist/ui', canvas ? `${name}-canvas` : name);
const app = join(work, 'app');

mkdirSync(join(work, 'pkg'), { recursive: true });
for (const one of ['verify', 'abi', 'ui']) if (!existsSync(join(work, 'pkg', one))) cpSync(join(source, 'pkg', one), join(work, 'pkg', one), { recursive: true });
const members = ['app', ...PACKAGES.map((x) => `pkg/${x}`)];
writeFileSync(join(work, 'workspace.blood'), `Workspace { members: [${members.map((m) => `"${m}"`).join(', ')}] }\n`);

// All that stands beside the app comes along: it may import from there.
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
for (const x of readdirSync(dirname(resolve(file)))) if (x === basename(file) || /\.(rules|model)\.bs$/.test(x)) copyFileSync(join(dirname(resolve(file)), x), join(app, x));
const deps = 'deps: [Dep { name: "ui", allow_ffi: true }, Dep { name: "ui.app", allow_ffi: true }, Dep { name: "ui.tokens" }]';
writeFileSync(
  join(app, 'package.blood'),
  `/// ${name}, drawn by Blood.\nPackage {\n    name: "${name}"\n    ${canvas ? 'ffi: Ffi { symbols: ["bs_*"] }' : 'entry: "app.main"'}\n    ${deps}\n}\n`,
);
if (!canvas) writeFileSync(join(app, 'main.blood'), `namespace app\npub fn main() -> u8 { provide { ui.WindowHost } { ${name}.ui.run() } }\n`);

const run = (program, args, cwd, env = {}) => {
  const { status } = spawnSync(program, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ...env } });
  if (status !== 0) process.exit(status ?? 1);
};
run(join(ROOT, '.build/bs'), ['gen'], app);
mkdirSync(out, { recursive: true });
if (canvas) {
  copyFileSync(join(ROOT, 'runtime/ui/canvas.blood'), join(app, 'gen/bs_canvas.blood'));
  writeFileSync(join(app, 'canvas.blood'), readFileSync(join(ROOT, 'runtime/ui/exports.blood'), 'utf8').replaceAll('NAME.ui', `${name}.ui`));
  run('blood', ['build', name, '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', 'z', '-o', join(out, 'app.wasm')], work, {
    BLOOD_WASM_LD: process.env.BLOOD_WASM_LD ?? join(ROOT, 'runtime/ui/wasm-ld.sh'),
  });
  copyFileSync(join(ROOT, 'runtime/ui/canvas.js'), join(out, 'canvas.js'));
  const title = /^app "((?:[^"\\{]|\\.)*)"/m.exec(readFileSync(file, 'utf8'))?.[1] ?? name;
  writeFileSync(
    join(out, 'index.html'),
    `<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>${title.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</title>\n<canvas tabindex="0" style="position:fixed;inset:0;width:100%;height:100%;outline:0;touch-action:none"></canvas>\n<script type="module" src="canvas.js"></script>\n</html>\n`,
  );
} else run('blood', ['build', 'app.main', '-o', join(out, name)], work);
console.log(out);
if (flags.includes('--run')) execFileSync(join(out, name), { stdio: 'inherit' });
