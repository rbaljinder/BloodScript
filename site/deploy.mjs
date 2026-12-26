// Puts site/www on Cloudflare Pages as one request, with the files inside a small Worker that serves them:
//   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node site/deploy.mjs
// `wrangler pages deploy` is the usual way (.github/workflows/site.yml). It sends the files with a second pass of its own, which does not
// get through where a proxy puts the token on every request; this has only the token. All of it together is 3 MB at most, compressed, so a film is
// passed on from this repository, as it is in the commit that is checked out: that is pushed first.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WWW = join(HERE, 'www');
const files = readdirSync(WWW, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name))
  .map((path) => ({ name: relative(WWW, path), body: readFileSync(path) }));
const films = files.filter((f) => f.name.endsWith('.mp4'));
for (const f of films) files.splice(files.indexOf(f), 1);
// `wrangler` reads this file itself, a line for each: from, to, and with what.
const [lines] = files.splice(
  files.findIndex((f) => f.name === '_redirects'),
  1,
);
const moved = lines.body
  .toString()
  .trim()
  .split('\n')
  .map((x) => x.split(' ').slice(0, 2));
const at = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim();
const far = films.map((f) => [
  f.name,
  {
    url: `https://raw.githubusercontent.com/rbaljinder/BloodScript/${at}/site/www/${f.name}`,
    tag: createHash('sha256').update(f.body).digest('hex').slice(0, 8),
  },
]);
for (const [i, [name, { url }]] of far.entries()) {
  const there = await fetch(url);
  if (there.ok && films[i].body.equals(Buffer.from(await there.arrayBuffer()))) continue;
  console.error(`${name} is not at ${url} as it is here: push this commit first.`);
  process.exit(1);
}
const tags = Object.fromEntries(files.map((f) => [f.name, createHash('sha256').update(f.body).digest('hex').slice(0, 20)]));

const code = `${files.map((_, i) => `import f${i} from './f${i}.bin';`).join('\n')}
${readFileSync(join(HERE, 'serve.mjs'), 'utf8')}
const answer = serve(new Map([${files.map((f, i) => `[${JSON.stringify(f.name)}, f${i}]`).join(', ')}]), ${JSON.stringify(tags)}, new Map(${JSON.stringify(far)}), new Map(${JSON.stringify(moved)}));
export default { fetch: (request) => answer(request) };
`;
const worker = new FormData();
worker.set('metadata', JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-06-01', bindings: [] }));
worker.set('worker.js', new File([code], 'worker.js', { type: 'application/javascript+module' }));
files.forEach((f, i) => worker.set(`./f${i}.bin`, new File([f.body], `./f${i}.bin`, { type: 'application/octet-stream' })));
const packed = new Response(worker);

const form = new FormData();
form.set('manifest', '{}');
form.set('branch', 'main');
form.set('_worker.bundle', new Blob([await packed.arrayBuffer()], { type: packed.headers.get('content-type') }), '_worker.bundle');
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) {
  console.error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed.');
  process.exit(1);
}
const answer = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/bloodscript/deployments`, {
  method: 'POST',
  headers: { authorization: `Bearer ${token}` },
  body: form,
});
const said = await answer.json();
if (!said.success) {
  console.error(said.errors);
  process.exit(1);
}
console.log(`${files.length} files and ${films.length} from the repository at ${said.result.url}`);
