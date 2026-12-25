/**
 * Builds a `.app.bs` app with Rakt: one program that has the tables, serves the app and keeps what is typed.
 *
 *   node app.mjs tick.app.bs                      the program, in dist/app/tick
 *   node app.mjs tick.app.bs --serve [--port N]   the same, with its examples in a new database, served to be tried
 *   node app.mjs tick.app.bs --check              only what is wrong with it, in seconds
 *   node app.mjs tick.app.bs --test               runs the tests beside it, `tick_tests.blood`
 *   node app.mjs tick.app.bs --release            slower to make, and faster
 *
 * `RAKT` is a checkout of Rakt, or it stands beside this repository: git clone https://github.com/rbaljinder/rakt
 * `RAKT_CLIENT` is a folder with the screens Rakt serves: `package/dist/client` of the npm package @mistriwork/mistri.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from './bs.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const [file, ...flags] = process.argv.slice(2);
const at = (flag) => (flags.includes(flag) ? flags[flags.indexOf(flag) + 1] : undefined);
const stop = (why) => {
  console.error(why);
  process.exit(2);
};
if (!file?.endsWith('.app.bs')) stop('which app: node app.mjs tick.app.bs [--serve | --test] [--release]');
const rakt = [process.env.RAKT, join(ROOT, '../rakt')].find((x) => x && existsSync(join(x, 'rakt/app.blood')));
if (!rakt) stop('RAKT is not a checkout of Rakt: git clone https://github.com/rbaljinder/rakt');

const name = basename(file, '.app.bs');
const from = dirname(resolve(file));
// All apps are made in one place, so what they have in common, which is Rakt itself, is compiled once.
const work = join(ROOT, '.build/app');
const app = join(work, name);
const out = join(ROOT, 'dist/app');

const run = (program, args, cwd) => {
  const { status } = spawnSync(program, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] });
  if (status !== 0) process.exit(status ?? 1);
};

mkdirSync(work, { recursive: true });
for (const one of ['rakt', 'picture']) {
  rmSync(join(work, one), { recursive: true, force: true });
  cpSync(join(rakt, one), join(work, one), { recursive: true, preserveTimestamps: true });
}
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
// The app is the file and all that it imports, itself or through another, and the Blood that stands beside it.
const files = [basename(file), ...readdirSync(from).filter((x) => x.endsWith('.blood') && x !== 'package.blood')];
for (const x of files) {
  if (relative(from, join(from, x)).startsWith('..')) stop(`${x} is outside of the folder of ${file}`);
  const text = readFileSync(join(from, x), 'utf8');
  if (x.endsWith('.bs'))
    for (const [, to] of text.matchAll(/^\s*import\s+"([^"]+)"/gm)) {
      const one = join(dirname(x), to);
      if (!files.includes(one)) files.push(one);
    }
  mkdirSync(dirname(join(app, x)), { recursive: true });
  writeFileSync(join(app, x), text);
}
writeFileSync(
  join(app, 'package.blood'),
  `/// ${name}, served by Rakt.\nPackage {\n    name: "${name}"\n    src: "."\n    entry: "${name}.app.main"\n    deps: [Dep { name: "rakt", caps: [.Clock, .Env, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio] }]\n}\n`,
);
writeFileSync(
  join(work, 'workspace.blood'),
  `Workspace {\n    members: ["${name}", "rakt", "picture"]\n    grants: [\n        Grant { via: ["sql.sqlite", "bsqlite"], caps: [.Clock, .Fs, .Stdio] }\n        Grant { via: ["http", "schedule"], caps: [.Clock] }\n    ]\n}\n`,
);
run(compiler(), ['gen'], app);
run('blood', ['pkg', 'lock'], work);
if (flags.includes('--test')) {
  run('blood', ['test', name], work);
  process.exit(0);
}
// What Rakt has to say of the app, in seconds: a build takes longer and does not ask.
run('blood', ['check', name], work);
if (flags.includes('--check')) process.exit(0);
mkdirSync(out, { recursive: true });
const made = join(out, name);
run('blood', ['build', ...(flags.includes('--release') ? ['--release'] : []), `${name}.app.main`, '-o', made], work);
console.log(made);
if (flags.includes('--serve')) {
  const client = process.env.RAKT_CLIENT;
  if (!client || !existsSync(join(client, 'index.html')))
    stop('RAKT_CLIENT is no folder with the screens: npm pack @mistriwork/mistri, unpack it, and say its package/dist/client');
  const kept = join(mkdtempSync(join(tmpdir(), `${name}-`)), `${name}.db`);
  run(made, ['init', kept, '--examples'], out);
  run(made, ['serve', kept, '--writable', '--client', client, '--port', at('--port') ?? '4800'], out);
}
