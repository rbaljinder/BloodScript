/**
 * Builds a `.ui.bs` app with RaktUI: a window of its own, or a canvas on a page.
 *
 *   node ui.mjs today.ui.bs                       the window, in dist/ui/today
 *   node ui.mjs today.ui.bs --run                 the same, opened
 *   node ui.mjs today.ui.bs --picture shot.png    the same, drawn once into a file; --size WxH and --do as the app takes them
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
for (const one of ['rakt', 'pkg']) if (!existsSync(join(work, one))) cpSync(join(rakt, one), join(work, one), { recursive: true });
writeFileSync(join(work, 'workspace.blood'), 'Workspace { members: ["app", "rakt", "pkg/abi", "pkg/ui", "pkg/ui/**"] }\n');

// All that stands beside the app comes along: it may import from there.
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
for (const x of readdirSync(from)) if (x === basename(file) || /\.(rules|model)\.bs$/.test(x)) copyFileSync(join(from, x), join(app, x));
const caps = 'caps: [.Fs, .Env, .Stdio, .Clock]';
const deps = 'deps: [Dep { name: "rakt", caps: [.Fs] }, Dep { name: "ui", allow_ffi: true }, Dep { name: "ui.tokens" }]';
writeFileSync(join(app, 'package.blood'), `/// ${name}, drawn by RaktUI.\nPackage {\n    name: "${name}"\n    entry: "app.main"\n    ${caps}\n    ${deps}\n}\n`);
writeFileSync(join(app, 'main.blood'), `namespace app\npub fn main() -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock } { provide { ui.WindowHost } { ${name}.ui.run() } }\n`);
run(compiler(), ['gen'], app);
mkdirSync(out, { recursive: true });
run('blood', ['build', 'app.main', '-o', join(out, name)], work);
console.log(out);
const at = (flag) => (flags.includes(flag) ? flags[flags.indexOf(flag) + 1] : undefined);
const said = ['--size', '--do'].flatMap((x) => (at(x) ? [x, at(x)] : []));
if (at('--picture')) said.push('--picture', resolve(at('--picture')));
if (at('--picture') || flags.includes('--run')) run(join(out, name), ['--assets', join(rakt, 'assets'), ...said], out, {}, 'inherit');
