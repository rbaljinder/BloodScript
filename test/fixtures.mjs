import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const listing = JSON.parse(readFileSync(join(ROOT, 'examples/listing.json'), 'utf8'));

/** A folder beside the repository's node_modules, where the React a page writes finds its runtime. */
export function work(name) {
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  return mkdtempSync(join(ROOT, 'dist', `${name}-`));
}

/**
 * `examples/store`, built and running in `app`, beside somebody who takes the money and is down for the first charge.
 * `ask` calls it as whoever signed in last; `charges` are the key and the body of each charge that came.
 */
export async function store(bs, app) {
  cpSync(join(ROOT, 'examples/store'), app, {
    recursive: true,
    filter: (from) => !/\/(gen|\.blood|receipts|reports|app\.db.*)$/.test(from),
  });
  const charges = [];
  const bank = createServer((asked, answer) => {
    let body = '';
    asked.on('data', (d) => (body += d));
    asked.on('end', () => {
      charges.push([asked.headers['idempotency-key'], JSON.parse(body)]);
      answer.statusCode = charges.length === 1 ? 500 : 200;
      answer.end();
    });
  });
  await new Promise((go) => bank.listen(0, '127.0.0.1', go));
  // What is not on this machine is, for once.
  const put = (name, was, is) => {
    const text = readFileSync(join(app, name), 'utf8');
    if (!text.includes(was)) throw new Error(`${name} no longer says ${was}`);
    writeFileSync(join(app, name), text.replace(was, is));
  };
  put('after.flow.bs', 'https://payments.example', `http://127.0.0.1:${bank.address().port}`);
  put('after.flow.bs', '"30s"', '"1s"');
  put('main.blood', 'ClientFetchConfig {}', 'ClientFetchConfig { allow_http: true, allow_private_ips: true }');
  const built = spawnSync(bs, ['build', '--dev', '-o', 'gen/app'], { cwd: app, encoding: 'utf8' });
  if (built.status !== 0) {
    bank.close();
    throw new Error(built.stdout + built.stderr);
  }
  const port = await new Promise((go) => {
    const free = createServer().listen(0, '127.0.0.1', () => {
      const { port: found } = free.address();
      free.close(() => go(found));
    });
  });
  const server = spawn(join(app, 'gen/app'), {
    cwd: app,
    env: { ...process.env, PORT: String(port), LEAD: 'ada@x', PASSWORD: 'correct horse' },
  });
  let said = '';
  server.stderr.on('data', (d) => (said += d));
  const until = async (what) => {
    for (let i = 0; !what(); i += 1) {
      if (i > 150) throw new Error(`waited too long: ${said}`);
      await new Promise((go) => setTimeout(go, 100));
    }
  };
  const close = () => {
    server.kill();
    bank.close();
  };
  let cookie = '';
  const ask = async (method, path, body, more) => {
    const headers = { accept: 'application/json', cookie, ...(body && { 'content-type': 'application/json' }), ...more };
    const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers,
      body: body && JSON.stringify(body),
      redirect: 'manual',
    });
    const set = answer.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await answer.text();
    return { status: answer.status, text, again: answer.headers.get('retry-after') };
  };
  try {
    await until(() => said.includes('http:'));
  } catch (e) {
    close();
    throw e;
  }
  return { ask, charges, until, close };
}
