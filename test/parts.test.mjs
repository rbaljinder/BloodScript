/** One app's routes in several files: what is wrong between two of them is said as it is within one. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const MODEL = 'table Person { name: text }\nquery person(who: int) -> Person? { from Person  where id == who }\n';
const WHO = `import "shop.model.bs"
session me from person to "/in"
route sign_in { from get "/in"  for anyone  missing }
`;
const says = (files, at = 'app.route.bs') => {
  const dir = work('parts');
  for (const [name, text] of Object.entries({ 'shop.model.bs': MODEL, 'who.route.bs': WHO, ...files })) {
    writeFileSync(join(dir, name), text);
  }
  const { stderr } = spawnSync(bs, ['check', join(dir, at)], { encoding: 'utf8' });
  return stderr.split('\n')[0].replaceAll(`${dir}/`, '');
};
const open = (name, from) => `route ${name} { from ${from}  for anyone  missing }\n`;
const bare = (name, from) => `route ${name} { from ${from}  missing }\n`;

test('files import each other’s routes, and one reached twice is there once', () => {
  assert.equal(
    says({
      'app.route.bs': `import "a.route.bs"\nimport "b.route.bs"\nimport "who.route.bs"\n${open('home', 'get "/"')}`,
      'a.route.bs': `import "who.route.bs"\nroute mine { from get "/a"  for me  reply me.name }\n`,
      'b.route.bs': `import "who.route.bs"\nimport "c.route.bs"\n${open('b', 'get "/b"')}`,
      'c.route.bs': 'route told { from topic "t" as it: int  log "c" }\nroute kept { from queue "q" as it: int  log "c" }\n',
    }),
    '',
  );
});

test('an address or a queue is one route’s, whatever file it is in', () => {
  const both = (a, b) =>
    says({ 'app.route.bs': `import "a.route.bs"\nroute here { from ${a} }\n`, 'a.route.bs': `route there { from ${b} }\n` });
  assert.equal(
    both('get "/x"  missing', 'get "/x"  missing'),
    'app.route.bs:2:1: `a.route.there` takes from get "/x" already, and a message goes to one route',
  );
  assert.match(
    both('queue "x" as it: int  log "1"', 'queue "x" as it: int  log "2"'),
    /^app\.route\.bs:2:1: `a\.route\.there` takes from queue "x" already.*send to a `topic`/,
  );
  assert.equal(both('topic "x" as it: int  log "1"', 'topic "x" as it: int  log "2"'), '');
  assert.equal(both('get "/x"  missing', 'post "/x"  missing'), '');
  assert.equal(
    says({
      'app.route.bs': 'import "a.route.bs"\nimport "b.route.bs"\n',
      'a.route.bs': bare('one', 'get "/x"'),
      'b.route.bs': bare('two', 'get "/x"'),
    }),
    'app.route.bs:2:9: `b.route.two` and `a.route.one` both take from get "/x", and a message goes to one route',
  );
});

test('where people sign in, every file says who may use its routes', () => {
  const app = (more) => `import "a.route.bs"\nimport "who.route.bs"\n${more}`;
  const want =
    /people sign in to this app, by `who\.route\.me`, and `a\.route\.secrets` does not say who may use it: have `a\.route` import the file with the session$/;
  assert.match(says({ 'app.route.bs': app(open('home', 'get "/"')), 'a.route.bs': bare('secrets', 'get "/a"') }), want);
  // However far down it is, and when the file that has them all has no route of its own.
  assert.match(
    says({ 'app.route.bs': app(''), 'a.route.bs': 'import "b.route.bs"\n', 'b.route.bs': bare('secrets', 'get "/a"') }),
    /`b\.route\.secrets` does not say/,
  );
  // The same when it is the first file that forgot, and only what it imports knows of the session.
  assert.match(
    says({ 'app.route.bs': `import "a.route.bs"\n${bare('home', 'get "/"')}`, 'a.route.bs': 'import "who.route.bs"\n' }),
    /^app\.route\.bs:2:1: .*`app\.route\.home` does not say/,
  );
  // One that imports it is held to it as ever.
  assert.match(
    says({ 'a.route.bs': `import "who.route.bs"\n${bare('secrets', 'get "/a"')}` }, 'a.route.bs'),
    /^a\.route\.bs:2:1: nothing says who may use `secrets`/,
  );
  // What no one asks for over the web has nobody to ask.
  assert.equal(
    says({ 'app.route.bs': app(open('home', 'get "/"')), 'a.route.bs': 'route told { from topic "t" as it: int  log "c" }\n' }),
    '',
  );
});

test('an app has one session', () => {
  const other = WHO.replace('session me', 'session you').replaceAll('/in', '/there');
  assert.match(
    says({ 'app.route.bs': 'import "who.route.bs"\nimport "b.route.bs"\n', 'b.route.bs': other.replace('sign_in', 'other') }),
    /there is one `session` in an app/,
  );
  assert.match(
    says({
      'app.route.bs': `import "who.route.bs"\n${other.replace('import "shop.model.bs"\n', 'import "shop.model.bs"\n').replace('sign_in', 'other')}`,
    }),
    /^app\.route\.bs:3:1: there is one `session` in an app, and `who\.route` has it/,
  );
});
