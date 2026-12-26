/**
 * Builds a `.ui.bs` app with RaktUI: a window of its own, or a canvas on a page.
 *
 *   node ui.mjs today.ui.bs                       the window, in dist/ui/FOLDER-today
 *   node ui.mjs today.ui.bs --run                 the same, opened
 *   node ui.mjs today.ui.bs --picture shot.png    the same, drawn once into a file; --size WxH and --do as the app takes them
 *   node ui.mjs today.ui.bs --say                 what is on it, a line each, in the words a screen reader has; with --do as well
 *   node ui.mjs today.ui.bs --canvas              the page, in dist/ui/FOLDER-today-canvas: any web server serves it
 *
 * `RAKTUI` is a checkout of RaktUI, or it stands beside this repository: git clone https://github.com/rbaljinder/RaktUI
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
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
if (!file?.endsWith('.ui.bs')) stop('which app: node ui.mjs today.ui.bs [--run | --picture FILE | --canvas]');
const rakt = [process.env.RAKTUI, join(ROOT, '../RaktUI'), join(ROOT, '../raktui')].find(
  (x) => x && existsSync(join(x, 'raktui/package.blood')),
);
if (!rakt) stop('RAKTUI is not a checkout of RaktUI: git clone https://github.com/rbaljinder/RaktUI');

/**
 * The Blood that RaktUI is written for, which its checkout names. A newer one takes no workspace of an older but by this name, and `blood`
 * fetches that one by itself the first time.
 */
const RAKTS = /toolchain: "([\d.]+)"/.exec(readFileSync(join(rakt, 'workspace.blood'), 'utf8'))?.[1];
if (!RAKTS) stop('the RaktUI at RAKTUI names no Blood in its workspace.blood');
// The compiler is ours, and built with ours: before the other is named.
compiler();
process.env.BLOOD_TOOLCHAIN = RAKTS;

const canvas = flags.includes('--canvas');
const name = basename(file, '.ui.bs');
const from = dirname(resolve(file));
// Two apps may each have a `shop.ui.bs`.
const place = `${basename(from)}-${name}${canvas ? '-canvas' : ''}`;
const work = join(ROOT, '.build/ui', place);
const out = join(ROOT, 'dist/ui', place);
const app = join(work, 'app');

const run = (program, args, cwd, env = {}, stdout = 'ignore') => {
  const { status } = spawnSync(program, args, { cwd, stdio: ['ignore', stdout, 'inherit'], env: { ...process.env, ...env } });
  if (status !== 0) process.exit(status ?? 1);
};

// RaktUI's own packages stand beside the app, as Blood takes what is in the same workspace. They are taken anew each time:
// whoever has a newer checkout is built with that one.
mkdirSync(work, { recursive: true });
for (const one of ['raktui', 'pkg', 'web/page']) {
  rmSync(join(work, one), { recursive: true, force: true });
  cpSync(join(rakt, one), join(work, one), { recursive: true, preserveTimestamps: true });
}
/** The tables of `looks/bloodscript.blood` beside RaktUI's own, made anew when either has changed. */
function withOurLook() {
  const to = join(ROOT, '.build/raktui');
  const ours = readFileSync(join(ROOT, 'looks/bloodscript.blood'), 'utf8');
  const newest = (at) =>
    Math.max(
      ...readdirSync(at, { withFileTypes: true }).map((x) =>
        x.isDirectory() ? newest(join(at, x.name)) : statSync(join(at, x.name)).mtimeMs,
      ),
    );
  const stamp = [rakt, ...['raktui', 'pkg', 'looks', 'web', 'tools'].map((x) => newest(join(rakt, x))), ours].join('\n');
  const mark = join(to, 'stamp');
  if (existsSync(mark) && readFileSync(mark, 'utf8') === stamp) return to;
  rmSync(to, { recursive: true, force: true });
  for (const one of ['raktui', 'pkg', 'looks', 'web', 'tools', 'assets']) cpSync(join(rakt, one), join(to, one), { recursive: true });
  for (const x of readdirSync(join(to, 'looks'))) if (x.endsWith('_tests.blood')) rmSync(join(to, 'looks', x));
  writeFileSync(join(to, 'looks/bloodscript.blood'), ours);
  writeFileSync(
    join(to, 'looks/main.blood'),
    'namespace looks\npub fn main() -> u8 needs { std.sys.Fs } { try {\n raktui.bake(looks.Bloodscript {}, "assets")?\n 0u8\n} catch { _ => 1u8 } }\n',
  );
  writeFileSync(
    join(to, 'workspace.blood'),
    `Workspace { toolchain: "${RAKTS}", members: ["raktui", "looks", "pkg/abi", "pkg/ui", "pkg/ui/**"] }\n`,
  );
  run('blood', ['run', 'looks.main'], to);
  // It has no day: an app that asks for it by day has it as it is.
  cpSync(join(to, 'assets/themes/bloodscript-dark'), join(to, 'assets/themes/bloodscript-light'), { recursive: true, force: true });
  writeFileSync(mark, stamp);
  return to;
}

/** What the page calls of the app. One that asks an API has a worker beside it, which does the asking. */
function exported() {
  const page = readFileSync(join(ROOT, 'runtime/ui/page.blood.in'), 'utf8');
  const where = JSON.stringify(at('--env') ?? 'dev');
  if (!asks) return page.replace('WHERE', where);
  const live = page
    .replace('WHERE', where)
    .replaceAll('raktui.page.Page<UI.State, UI.Msg>', 'raktui.page.LivePage<UI.State, UI.Msg, bs.far.Ask, str>')
    .replace(
      'raktui.page.Page.open(UI.TITLE, width, height, move t, move app)',
      'raktui.page.LivePage.open(UI.TITLE, width, height, move t, move app, UI.Msg.Nothing_)',
    )
    .replace('raktui.page.Fetched } { p.turn() }', 'raktui.page.Fetched, raktui.page.Hands } { p.turn() }')
    .replace(/\bp\.(?=asks|dress|refont|emoji|win\b)/g, 'p.page.');
  return live + readFileSync(join(ROOT, 'runtime/ui/worker.blood.in'), 'utf8');
}

/** The app as WebAssembly on a page of RaktUI's own, which draws it on a canvas. */
async function onPage() {
  writeFileSync(join(app, 'page.blood'), exported().replace(/\bUI\./g, `${name}.ui.`));
  generated();
  mkdirSync(out, { recursive: true });
  run('python3', [join(dressed, 'web/build.py'), '--no-wasm', '--out', out], work, { PYTHONDONTWRITEBYTECODE: '1' });
  for (const x of readdirSync(out)) if (x.endsWith('.html')) rmSync(join(out, x));
  // The page's scripts are RaktUI's, but for the day, which a date picker begins at.
  const host = join(out, 'js/host.js');
  const was = readFileSync(host, 'utf8');
  const now = was.replace(
    'const page = {',
    'const page = {\n    page_day() { const d = new Date(); return BigInt(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) },',
  );
  if (now === was) stop('web/js/host.js of RaktUI is not as it was: it has no `const page = {`');
  writeFileSync(host, now);
  const title = (
    readFileSync(join(app, 'gen', `${name}.ui.blood`), 'utf8').match(/pub const TITLE: str = "([^"\\]*)"/)?.[1] ?? name
  ).replace(/[<&]/g, (c) => ({ '<': '&lt;', '&': '&amp;' })[c]);
  writeFileSync(
    join(out, 'index.html'),
    readFileSync(join(dressed, 'web/index.html'), 'utf8')
      .replace(/<title>.*<\/title>/, `<title>${title}</title>`)
      .replaceAll("'centre'", "'app'")
      .replace(/work: name === 'records' \? ('[^']+') : null/, asks ? 'work: $1' : 'work: null'),
  );
  run('blood', ['build', 'app', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', 's', '-o', join(out, 'app.wasm')], work);
  console.log(out);
  process.exit(0);
}

/** Writes the Blood of the app. A screen may import a rule of the server, which may be about its tables: what those are comes along, and what asks a database stays behind. */
function generated() {
  run(compiler(), ['gen'], app);
  const models = files.filter((x) => x.endsWith('.model.bs')).map((x) => join(app, 'gen', x.replace(/\.bs$/, '.blood')));
  for (const x of models) {
    const all = readFileSync(x, 'utf8');
    writeFileSync(
      x,
      [all.match(/^namespace .*$/m)[0], ...(all.match(/(?:@derive\([^)]*\) )?pub struct \w+ \{[^{}]*\}/g) ?? [])].join('\n') + '\n',
    );
  }
  if (models.length) rmSync(join(app, 'gen/bs_data.blood'), { force: true });
}

/** A file in a language of somebody's own is read with what says its words: the nearest one, beside it or above, up to the app's own. */
function language(x) {
  const words = `${basename(x, '.bs').split('.').pop()}.lang.bs`;
  for (let at = dirname(join(from, x)); ; at = dirname(at)) {
    if (existsSync(join(at, words))) {
      const inside = relative(from, at);
      copyFileSync(join(at, words), join(app, inside.startsWith('..') ? '' : inside, words));
      return;
    }
    if (existsSync(join(at, 'package.blood')) || at === dirname(at)) return;
  }
}

rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
// The app is the file and all that it imports, itself or through another.
const files = [basename(file)];
let asks = false;
let pictures = false;
for (const x of files) {
  if (relative(from, join(from, x)).startsWith('..'))
    stop(`${x} is outside of the folder of ${file}: what an app imports stands beside it or below`);
  const text = readFileSync(join(from, x), 'utf8');
  asks ||= x.endsWith('.ui.bs') && /^\s*source\s+\w+\s+at\b/m.test(text);
  // One that shows a photo an API has unpacks it, with Blood's own package for that.
  pictures ||= x.endsWith('.ui.bs') && /\bpicture\b/.test(text);
  for (const [, to] of text.matchAll(/^\s*import\s+"([^"]+)"/gm)) {
    const one = join(dirname(x), to);
    if (!files.includes(one)) files.push(one);
  }
  mkdirSync(dirname(join(app, x)), { recursive: true });
  language(x);
  // The routes that answer an API are read where they are: they are of its app, and no part of this one.
  writeFileSync(
    join(app, x),
    x.endsWith('.ui.bs')
      ? text.replace(/^(\s*source\s+\w+\s+at\s.*?\sof\s+)"([^"]+)"/gm, (_, says, to) => `${says}"${resolve(from, dirname(x), to)}"`)
      : text,
  );
}
// RaktUI with BloodScript's own look among its looks, for an app that wears it. A checkout of RaktUI is never written to.
const dressed = files.some((x) => x.endsWith('.ui.bs') && /\bbloodscript\b/.test(readFileSync(join(from, x), 'utf8')))
  ? withOurLook()
  : rakt;
const net = '.Clock, .Fs, .Net, .Process, .Random, .Scheduler';
const caps = asks ? `caps: [${net}, .Env, .Stdio]` : 'caps: [.Fs, .Env, .Stdio, .Clock]';
const far = asks
  ? `, Dep { name: "raktui.live", caps: [.Fs, .Scheduler] }, Dep { name: "http", source: .Blood, caps: [${net}] }${pictures ? ', Dep { name: "image", source: .Blood }' : ''}`
  : '';
const page = canvas
  ? `${asks ? `, Dep { name: "raktui.page.http", caps: [${net}], allow_ffi: true }` : ''}, Dep { name: "raktui.page", caps: [.Fs, .Env, .Stdio], allow_ffi: true }`
  : '';
const deps = `deps: [Dep { name: "raktui", caps: [.Fs] }, Dep { name: "ui", allow_ffi: true }, Dep { name: "ui.tokens" }${far}${page}]`;
const start = canvas
  ? `ffi: Ffi { symbols: ["page_*"${asks ? ', "work_*"' : ''}], common: Link { ld_flags: ["--allow-undefined"] } }`
  : 'entry: "app.main"';
writeFileSync(
  join(app, 'package.blood'),
  `/// ${name}, drawn by RaktUI.\nPackage {\n    name: "${name}"\n    ${start}\n    ${caps}\n    ${deps}\n}\n`,
);
// What Blood's HTTP stands on is let to do what it does, as in RaktUI's own workspace.
const grants =
  ', grants: [Grant { via: ["http", "schedule"], caps: [.Clock] }, Grant { via: ["http", "tls"], caps: [.Fs] }, Grant { via: ["http", "tls.io"], caps: [.Fs, .Net] }]';
writeFileSync(
  join(work, 'workspace.blood'),
  `Workspace { toolchain: "${RAKTS}", members: ["app", "raktui", "web/page", ${asks ? '"raktui/live", "web/page/http", ' : ''}"pkg/abi", "pkg/ui", "pkg/ui/**"]${asks ? grants : ''} }\n`,
);
rmSync(join(work, 'package.lock'), { force: true });
// HTTP comes from Blood's repository, at the version RaktUI is tried with.
if (asks) {
  copyFileSync(join(rakt, 'package.lock'), join(work, 'package.lock'));
  run('blood', ['pkg', 'lock'], work);
}
// A page is not told anything once it is made, so all of its settings are in their file, and none is a secret.
if (canvas) {
  run(compiler(), ['gen'], app);
  const where = at('--env') ?? 'dev';
  for (const x of files.filter((x) => x.endsWith('.config.bs'))) {
    const all = [
      .../LACKS: str = "([^"]*)"/
        .exec(readFileSync(join(app, 'gen', `${basename(x, '.bs')}.blood`), 'utf8'))[1]
        .matchAll(/(\w+)=([^;]*);/g),
    ];
    const one = all.find((y) => y[1] === where);
    if (!one) stop(`${x} has ${all.map((y) => y[1]).join(', ')}, and no \`${where}\``);
    if (one[2])
      stop(
        `a page has what ${x} has for \`${where}\` and is told no more, and nothing there says what this is: ${one[2].split(' ').join(', ')}. A secret has no place on a page at all`,
      );
  }
  await onPage();
}
const needs = asks
  ? 'std.sys.Clock, std.sys.Dns, std.sys.Env, std.sys.Fs, std.sys.Net, std.sys.Poll, std.sys.Process, std.sys.Random, std.sys.Stdio, std.sys.TlsRoots'
  : 'std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock';
// An API on this machine or in this house is asked over plain HTTP.
const given = `provide { std.tasks.PoolTasks, ui.WindowHost, http.DnsLookup } { provide { http.ClientFetch(http.ClientFetchConfig { allow_http: true, allow_private_ips: true }) } { ${name}.ui.run() } }`;
writeFileSync(
  join(app, 'main.blood'),
  `namespace app\npub fn main() -> u8 needs { ${needs} } { ${asks ? given : `provide { ui.WindowHost } { ${name}.ui.run() }`} }\n`,
);
generated();
mkdirSync(out, { recursive: true });
run('blood', ['build', 'app.main', '-o', join(out, name)], work);
// Where the program finds the looks and the letters: `./today --assets assets`.
rmSync(join(out, 'assets'), { force: true });
symlinkSync(join(dressed, 'assets'), join(out, 'assets'));
console.log(out);
const said = ['--size', '--do'].flatMap((x) => (at(x) ? [x, at(x)] : []));
if (flags.includes('--say')) said.push('--say');
if (at('--picture')) said.push('--picture', resolve(at('--picture')));
if (at('--env')) process.env.APP_ENV = at('--env');
if (at('--picture') || flags.includes('--say') || flags.includes('--run'))
  run(join(out, name), ['--assets', join(dressed, 'assets'), ...said], out, {}, 'inherit');
