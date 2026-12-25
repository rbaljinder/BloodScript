/**
 * Builds a `.app.bs` app with Rakt: one program that has the tables, serves the app and keeps what is typed.
 *
 *   node app.mjs tick.app.bs                      the program, in dist/app/tick
 *   node app.mjs tick.app.bs --serve [--port N]   the same, with its examples in a new database, served to be tried,
 *                                                 and with an account for each role there is
 *   node app.mjs tick.app.bs --check              only what is wrong with it, in seconds
 *   node app.mjs tick.app.bs --test               runs the tests beside it, `tick_tests.blood`
 *   node app.mjs tick.app.bs --release            slower to make, and faster
 *
 * `RAKT` is a checkout of Rakt, or it stands beside this repository: git clone https://github.com/rbaljinder/rakt
 * `RAKT_CLIENT` is a folder with the screens Rakt serves: `package/dist/client` of the npm package @mistriwork/mistri.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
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
  const { status } = spawnSync(program, args, {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (status !== 0) process.exit(status ?? 1);
};

mkdirSync(work, { recursive: true });
for (const one of ['rakt', 'picture']) {
  rmSync(join(work, one), { recursive: true, force: true });
  cpSync(join(rakt, one), join(work, one), {
    recursive: true,
    preserveTimestamps: true,
  });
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
/** A server on this machine alone that takes mail and says what is in it. It gives back its port. */
function shown() {
  const server = createServer((socket) => {
    let had = '';
    let mail;
    socket.setEncoding('latin1').on('error', () => {});
    socket.write('220 here\r\n');
    socket.on('data', (more) => {
      had += more;
      for (let end; (end = had.indexOf('\r\n')) >= 0;) {
        const line = had.slice(0, end);
        had = had.slice(end + 2);
        if (mail && line !== '.') mail.push(line);
        else if (mail) {
          const [head, body] = mail.join('\n').split(/\n\n([^]*)/);
          const to = head.match(/^To: (.*)$/im)?.[1];
          console.log(
            `\nmail to ${to}:\n${Buffer.from(body, 'base64').toString('utf8').replaceAll('\r', '').trimEnd().replace(/^/gm, '  ')}\n`,
          );
          mail = undefined;
          socket.write('250 taken\r\n');
        } else if (/^DATA$/i.test(line)) {
          mail = [];
          socket.write('354 go on\r\n');
        } else if (/^QUIT$/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)));
}

run(compiler(), ['gen'], app);
// The files its examples have stand beside it, and in the program from here on: there is nothing in Blood that puts one there.
const generated = join(app, 'gen', `${name}.app.blood`);
writeFileSync(
  generated,
  readFileSync(generated, 'utf8').replace(/"@file:([^"]+)"/g, (_, path) => {
    const at = join(from, path);
    if (!existsSync(at)) stop(`${file} has an example with ${path}, and there is no such file beside it`);
    return `"${readFileSync(at).toString('base64')}"`;
  }),
);
if (/\broutes: \[\.\{ answer/.test(readFileSync(generated, 'utf8')) && !existsSync(join(rakt, 'rakt/own_routes.blood')))
  stop(`${file} has an \`api\`, and the Rakt in ${rakt} is from before an app could have addresses of its own: take a newer one`);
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
  const port = at('--port') ?? '4800';
  const text = readFileSync(join(app, 'gen', `${name}.app.blood`), 'utf8');
  const serve = ['serve', kept, '--writable', '--client', client, '--port', port];
  // What it mails goes where one says, `--mail smtp://… --mail-from … --public-url …`, and else is kept to be looked at.
  // Whoever signs up is sent a link, so where that may be done there is somewhere to send it: here, where it is shown.
  const joins = /\bsign_up: "/.test(text);
  if (joins || /\bmail: \[/.test(text)) {
    for (const x of ['--mail', '--mail-from', '--public-url']) if (at(x)) serve.push(x, at(x));
    if (joins && !at('--mail')) {
      serve.push('--mail', `smtp://127.0.0.1:${await shown()}`, '--mail-from', 'app@example.com');
      if (!at('--public-url')) serve.push('--public-url', `http://127.0.0.1:${port}`);
      console.log('its mail is not sent: each one is shown here, with the link of whoever signs up');
    } else if (!at('--mail')) {
      serve.push('--mail', 'keep');
      console.log(`its mail is kept and not sent: ${made} mail list ${kept}`);
    }
  }
  // What second factors are sealed with. One of its own does for a database that is new each time.
  if (/\btwo_factor: true/.test(text)) process.env.RAKT_SEAL_KEY ??= randomBytes(32).toString('hex');
  const roles = text.match(/roles: \[.*?resources:/s)?.[0].matchAll(/\{ name: "([^"]+)", grants/g);
  if (!roles) run(made, serve, out);
  else {
    // Whoever tries it can come in as each of those there may be. The password is of this one database, and of this once.
    const password = process.env.APP_PASSWORD ?? randomBytes(9).toString('base64url');
    const first = spawnSync(made, ['account', 'admin', kept, '--email', 'admin@example.com', '--name', 'Admin'], {
      input: `${password}\n`,
      stdio: ['pipe', 'ignore', 'inherit'],
    });
    if (first.status !== 0) process.exit(1);
    const child = spawn(made, serve, {
      cwd: out,
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill());
    child.on('close', (code) => process.exit(code ?? 0));
    const url = `http://127.0.0.1:${port}`;
    const post = (path, body, cookie = '') =>
      fetch(url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(body),
      });
    let entered;
    for (let i = 0; i < 100 && !entered; i++) {
      entered = await post('/api/auth/sign-in/email', {
        email: 'admin@example.com',
        password,
      }).catch(() => undefined);
      if (!entered) await new Promise((done) => setTimeout(done, 50));
    }
    const cookie = entered.headers.getSetCookie()[0].split(';')[0];
    // As Rakt makes it of what the app is called.
    const id = text
      .match(/pub fn app\(\) -> rakt\.App \{\s*\.\{\s*name: "([^"]*)"/)[1]
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '-');
    for (const [, role] of roles) {
      const made = await post(
        `/api/accounts?app=${id}`,
        {
          app: id,
          operation: 'create',
          name: role[0].toUpperCase() + role.slice(1),
          email: `${role}@example.com`,
          password,
          roles: [role],
        },
        cookie,
      );
      console.log(made.ok ? `sign in as ${role}@example.com, password ${password}` : `no account for ${role}: ${await made.text()}`);
    }
  }
}
