/** One app's routes in several files: what is wrong between two of them is said as it is within one. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const MODEL = 'table Person { name: text }\nquery person(who: int) -> Person? { from Person  where id == $who }\n';
const WHO = `import "shop.model.bs"
import "in.page.bs"
auth me = person { login "/in" }
page "/in" "In" public -> In
`;
const says = (files, at = 'app.route.bs') => {
  const dir = work('parts');
  for (const [name, text] of Object.entries({
    'shop.model.bs': MODEL,
    'in.page.bs': 'component In { p { "in" } }\n',
    'auth.route.bs': WHO,
    ...files,
  })) {
    writeFileSync(join(dir, name), text);
  }
  const { stderr } = spawnSync(bs, ['check', join(dir, at)], { encoding: 'utf8' });
  return stderr.split('\n')[0].replaceAll(`${dir}/`, '');
};
const open = (at) => `post "${at}" public { not_found }\n`;
const bare = (at) => `post "${at}" { not_found }\n`;
const told = 'flow told from topic "t" as it: int -> log "c"\nflow kept from queue "q" as it: int -> log "c"\n';

test('files import each other’s routes, and one reached twice is there once', () => {
  assert.equal(
    says({
      'app.route.bs': `import "a.route.bs"\nimport "b.route.bs"\nimport "auth.route.bs"\n${open('/')}`,
      'a.route.bs': `import "auth.route.bs"\npost "/a" auth { reply me.name }\n`,
      'b.route.bs': `import "auth.route.bs"\nimport "c.flow.bs"\n${open('/b')}`,
      'c.flow.bs': told,
    }),
    '',
  );
});

test('an address or a queue is taken once, whatever file it is in', () => {
  assert.match(
    says({ 'app.route.bs': `import "a.route.bs"\n${bare('/x')}`, 'a.route.bs': bare('/x') }),
    /^app\.route\.bs:2:1: `a\.route\.\w+` takes from post "\/x" already/,
  );
  assert.match(
    says(
      {
        'app.flow.bs': 'import "a.flow.bs"\nflow here from queue "x" as it: int -> log "1"\n',
        'a.flow.bs': 'flow there from queue "x" as it: int -> log "2"\n',
      },
      'app.flow.bs',
    ),
    /^app\.flow\.bs:2:1: `a\.flow\.there` takes from queue "x" already.*send to a `topic`/,
  );
  assert.equal(
    says(
      {
        'app.flow.bs': 'import "a.flow.bs"\nflow here from topic "x" as it: int -> log "1"\n',
        'a.flow.bs': 'flow there from topic "x" as it: int -> log "2"\n',
      },
      'app.flow.bs',
    ),
    '',
  );
  assert.match(
    says({
      'app.route.bs': 'import "a.route.bs"\nimport "b.route.bs"\n',
      'a.route.bs': bare('/x'),
      'b.route.bs': bare('/x'),
    }),
    /^app\.route\.bs:2:9: `b\.route\.\w+` and `a\.route\.\w+` both take from post "\/x"/,
  );
});

test('where people sign in, every file says who may use its routes', () => {
  const app = (more) => `import "a.route.bs"\nimport "auth.route.bs"\n${more}`;
  const want =
    /people sign in to this app, by `auth\.route\.me`, and `a\.route\.post_a` does not say who may use it: have `a\.route` import the file with the session$/;
  assert.match(says({ 'app.route.bs': app(open('/')), 'a.route.bs': bare('/a') }), want);
  // However far down it is, and when the file that has them all has no route of its own.
  assert.match(
    says({ 'app.route.bs': app(''), 'a.route.bs': 'import "b.route.bs"\n', 'b.route.bs': bare('/a') }),
    /`b\.route\.post_a` does not say/,
  );
  // The same when it is the first file that forgot, and only what it imports knows of the session.
  assert.match(
    says({ 'app.route.bs': `import "a.route.bs"\n${bare('/')}`, 'a.route.bs': 'import "auth.route.bs"\n' }),
    /^app\.route\.bs:2:1: .*`app\.route\.post_root` does not say/,
  );
  // One that imports it is held to it as ever.
  assert.match(
    says({ 'a.route.bs': `import "auth.route.bs"\n${bare('/a')}` }, 'a.route.bs'),
    /^a\.route\.bs:2:1: nothing says who this is for/,
  );
  // What no one asks for over the web has nobody to ask.
  assert.equal(says({ 'app.route.bs': `import "a.flow.bs"\nimport "auth.route.bs"\n${open('/')}`, 'a.flow.bs': told }), '');
});

test('an app has one session', () => {
  const other = WHO.replace('auth me', 'auth you').replaceAll('/in', '/there');
  assert.match(
    says({ 'app.route.bs': 'import "auth.route.bs"\nimport "b.route.bs"\n', 'b.route.bs': other }),
    /there is one `auth` in an app/,
  );
  assert.match(
    says({
      'app.route.bs': `import "auth.route.bs"\n${other.replace('import "shop.model.bs"\n', 'import "shop.model.bs"\n')}`,
    }),
    /^app\.route\.bs:4:1: there is one `auth` in an app, and `auth\.route` has it/,
  );
});
