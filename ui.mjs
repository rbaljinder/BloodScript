/**
 * Builds a `.ui.bs` app with RaktUI: a window of its own, or a canvas on a page.
 *
 *   node ui.mjs today.ui.bs                       the window, in dist/ui/today
 *   node ui.mjs today.ui.bs --run                 the same, opened
 *   node ui.mjs today.ui.bs --picture shot.png    the same, drawn once into a file; --size WxH and --do as the app takes them
 *   node ui.mjs today.ui.bs --say                 what is on it, a line each, in the words a screen reader has; with --do as well
 *   node ui.mjs today.ui.bs --canvas              the page, in dist/ui/today-canvas: any web server serves it
 *
 * `RAKTUI` is a checkout of RaktUI, or it stands beside this repository: git clone https://github.com/rbaljinder/RaktUI
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from './bs.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const [file, ...flags] = process.argv.slice(2);
const stop = (why) => {
  console.error(why);
  process.exit(2);
};
if (!file?.endsWith('.ui.bs')) stop('which app: node ui.mjs today.ui.bs [--run | --picture FILE | --canvas]');
const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find((x) => x && existsSync(join(x, 'rakt/package.blood')));
if (!rakt) stop('RAKTUI is not a checkout of RaktUI: git clone https://github.com/rbaljinder/RaktUI');

const canvas = flags.includes('--canvas');
const name = basename(file, '.ui.bs');
const from = dirname(resolve(file));
const work = join(ROOT, '.build/ui', canvas ? `${name}-canvas` : name);
const out = join(ROOT, 'dist/ui', canvas ? `${name}-canvas` : name);
const app = join(work, 'app');

const run = (program, args, cwd, env = {}, stdout = 'ignore') => {
  const { status } = spawnSync(program, args, { cwd, stdio: ['ignore', stdout, 'inherit'], env: { ...process.env, ...env } });
  if (status !== 0) process.exit(status ?? 1);
};

// RaktUI's own packages stand beside the app, as Blood takes what is in the same workspace.
mkdirSync(work, { recursive: true });
for (const one of ['rakt', 'pkg', 'web/page']) if (!existsSync(join(work, one))) cpSync(join(rakt, one), join(work, one), { recursive: true });
writeFileSync(join(work, 'workspace.blood'), 'Workspace { members: ["app", "rakt", "web/page", "pkg/abi", "pkg/ui", "pkg/ui/**"] }\n');

/** The app as WebAssembly on a page of RaktUI's own, which draws it on a canvas. */
async function onPage() {
  writeFileSync(join(app, 'page.blood'), readFileSync(join(ROOT, 'runtime/ui/page.blood.in'), 'utf8').replace(/\bUI\./g, `${name}.ui.`));
  run(compiler(), ['gen'], app);
  mkdirSync(out, { recursive: true });
  run('python3', [join(rakt, 'web/build.py'), '--no-wasm', '--out', out], work, { PYTHONDONTWRITEBYTECODE: '1' });
  for (const x of readdirSync(out)) if (x.endsWith('.html')) rmSync(join(out, x));
  // The page's scripts are RaktUI's, but for the day, which a date picker begins at.
  const host = join(out, 'js/host.js');
  const was = readFileSync(host, 'utf8');
  const now = was.replace('const page = {', 'const page = {\n    page_day() { const d = new Date(); return BigInt(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) },');
  if (now === was) stop('web/js/host.js of RaktUI is not as it was: it has no `const page = {`');
  writeFileSync(host, now);
  const title = (readFileSync(join(app, 'gen', `${name}.ui.blood`), 'utf8').match(/pub const TITLE: str = "([^"\\]*)"/)?.[1] ?? name).replace(/[<&]/g, (c) => ({ '<': '&lt;', '&': '&amp;' })[c]);
  writeFileSync(join(out, 'index.html'), readFileSync(join(rakt, 'web/index.html'), 'utf8').replace(/<title>.*<\/title>/, `<title>${title}</title>`).replaceAll("'centre'", "'app'"));
  run('blood', ['build', 'app', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', 's', '-o', join(out, 'app.wasm')], work);
  console.log(out);
  process.exit(0);
}

// All that stands beside the app comes along: it may import from there.
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
for (const x of readdirSync(from)) if (x === basename(file) || /\.(rules|model)\.bs$/.test(x)) copyFileSync(join(from, x), join(app, x));
const caps = 'caps: [.Fs, .Env, .Stdio, .Clock]';
const page = canvas ? ', Dep { name: "rakt.page", caps: [.Fs, .Env, .Stdio], allow_ffi: true }' : '';
const deps = `deps: [Dep { name: "rakt", caps: [.Fs] }, Dep { name: "ui", allow_ffi: true }, Dep { name: "ui.tokens" }${page}]`;
const start = canvas ? 'ffi: Ffi { symbols: ["page_*"], common: Link { ld_flags: ["--allow-undefined"] } }' : 'entry: "app.main"';
writeFileSync(join(app, 'package.blood'), `/// ${name}, drawn by RaktUI.\nPackage {\n    name: "${name}"\n    ${start}\n    ${caps}\n    ${deps}\n}\n`);
if (canvas) await onPage();
writeFileSync(join(app, 'main.blood'), `namespace app\npub fn main() -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock } { provide { ui.WindowHost } { ${name}.ui.run() } }\n`);
run(compiler(), ['gen'], app);
mkdirSync(out, { recursive: true });
run('blood', ['build', 'app.main', '-o', join(out, name)], work);
console.log(out);
const at = (flag) => (flags.includes(flag) ? flags[flags.indexOf(flag) + 1] : undefined);
const said = ['--size', '--do'].flatMap((x) => (at(x) ? [x, at(x)] : []));
if (flags.includes('--say')) said.push('--say');
if (at('--picture')) said.push('--picture', resolve(at('--picture')));
if (at('--picture') || flags.includes('--say') || flags.includes('--run')) run(join(out, name), ['--assets', join(rakt, 'assets'), ...said], out, {}, 'inherit');
