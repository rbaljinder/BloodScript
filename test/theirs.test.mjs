/**
 * What is somebody's stays theirs, in every resource there can be of a certain size.
 *
 * A resource served with `who=me.id` holds each to their own. Here is every resource that has a list or none, one or none, and one
 * more call of any kind, with every choice of what each takes, in either order. Whatever is not refused is written out as routes,
 * and each of those has to give `me.id` to what it calls, or to have asked for the one, as mine, by the same id.
 *
 * It is of the routes. That a function which takes `who` keeps to it is the app's own to see to; that it takes it and does nothing
 * with it is refused.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const PARAMS = [[], ['id'], ['which'], ['who'], ['id', 'which'], ['id', 'who'], ['which', 'who'], ['id', 'which', 'who']];

/** A function of the model for each kind of call and each choice of what it takes. */
const named = (kind, of) => `${kind}_${of.join('_') || 'none'}`;
const given = (of, by = '') => of.map((x) => `${by}${x}`).join(', ');
const typed = (of, by = '') => of.map((x) => `${by}${x}: int`).join(', ');
const holds = (of) => of.map((x) => `owner == $a_${x}`).join(' && ') || 'owner == 0';
const model = () => {
  const out = ['table Person { email: text  secret: secret }', 'table Kept { owner: int  place: text }', 'type Short { place: text }'];
  out.push(
    'query person(who: int) -> Person? { from Person  where id == $who }',
    'query by_email(address: text) -> Person? { from Person  where email == $address }',
  );
  for (const of of PARAMS) {
    out.push(`query ${named('m_list', of)}(${typed(of, 'a_')}) -> [Short] { from Kept  where ${holds(of)} }`);
    out.push(`query ${named('m_one', of)}(${typed(of, 'a_')}) -> Kept? { from Kept  where ${holds(of)} }`);
    out.push(`query ${named('m_sum', of)}(${typed(of, 'a_')}) -> int { from Kept  where ${holds(of)}  count() }`);
    out.push(
      `change ${named('m_add', of)}(${typed(of, 'a_')}) -> int { add Kept { owner = ${of.map((x) => `a_${x}`).join(' + ') || 0}  place = "" } }`,
    );
    out.push(`change ${named('m_set', of)}(${typed(of, 'a_')}) { update Kept { place = "x" } where ${holds(of)} }`);
  }
  return `${out.join('\n')}\n`;
};

const call = (word, from, gives, name, of) =>
  `  ${word} ${name}(${typed(of)})${gives ? ` -> ${gives}` : ''} from ${named(from, of)}(${given(of)})`;
const LISTS = [null, [], ['who']];
const ONES = [null, ['id'], ['id', 'who'], ['which'], ['which', 'who']];
const MORE = [
  ['read', 'm_sum', 'int'],
  ['read', 'm_one', 'Kept?'],
  ['read', 'm_list', '[Short]'],
  ['add', 'm_add', 'int'],
  ['change', 'm_set', ''],
  ['remove', 'm_set', ''],
  ['do', 'm_set', ''],
  ['do', 'm_add', 'int'],
];

/** What is wrong with the routes that were written, or nothing. */
function open(shown) {
  const routes = shown.split(/(?=^\s*route served_)/m).filter((x) => /^\s*route served_/.test(x));
  if (routes.length === 0) return 'nothing is served';
  for (const r of routes) {
    const text = r.replace(/\s+/g, ' ');
    if (!/ for me /.test(text)) return `not for me: ${text}`;
    const calls = [...text.matchAll(/\b(?:require|do|reply) (?:([a-z_]+)\(([^()]*(?:\([^()]*\))?[^()]*)\))/g)].map((m) => [
      m[0].split(' ')[0],
      m[1],
      m[2],
    ]);
    const asked = calls.find((c) => c[0] === 'require' && /\bme\.id\b/.test(c[2]));
    const key = asked?.[2].split(', ')[0];
    for (const [word, name, args] of calls) {
      if (/\bme\.id\b/.test(args)) continue;
      if (asked && word !== 'require' && args.split(', ').includes(key)) continue;
      return `${name}(${args}) is asked for anybody: ${text}`;
    }
  }
  return '';
}

test('no route of a resource that is served to its owner tells or changes what is somebody else’s', async () => {
  const dir = work('theirs');
  writeFileSync(join(dir, 'shop.model.bs'), model());
  const all = [];
  for (const list of LISTS)
    for (const one of ONES)
      for (const [word, from, gives] of MORE)
        for (const of of PARAMS)
          for (const last of [true, false]) {
            const lines = [];
            if (list) lines.push(call('read', 'm_list', '[Short]', 'all', list));
            if (one) lines.push(call('read', 'm_one', 'Kept?', 'one', one));
            const more = call(word, from, gives, 'more', of);
            all.push(`import "shop.model.bs"\nresource kept of Kept {\n${(last ? [...lines, more] : [more, ...lines]).join('\n')}\n}\n`);
          }
  // One that is open is told of, so that none being told of says something.
  assert.match(open('route served_a { from get "/a" (id: int) for me reply m_one(id) }'), /for anybody/);
  assert.match(
    open('route served_a { from post "/a/{id: int}" (which: int) for me require one(id, me.id) do more(which) reply one(id, me.id) }'),
    /for anybody/,
  );
  assert.match(open('route served_a { from get "/a" for anyone reply all(me.id) }'), /not for me/);
  const run = (args) => new Promise((go) => execFile(bs, args, { cwd: dir }, (_, out, err) => go([out, err])));
  const bad = [];
  let served = 0;
  const refused = new Map();
  let next = 0;
  const work_ = async () => {
    while (next < all.length) {
      const n = next++;
      writeFileSync(join(dir, `k${n}.resource.bs`), all[n]);
      writeFileSync(
        join(dir, `w${n}.route.bs`),
        `import "shop.model.bs"\nimport "k${n}.resource.bs"\nsignin me from person find by_email at "/in" out "/out" then "/"\napi "/v" for me { serve kept at "/kept" who=me.id }\n`,
      );
      const wrong = (await run(['check', `w${n}.route.bs`])).join('').split('\n')[0];
      if (wrong) {
        const why = wrong
          .replace(/^\S+ /, '')
          .replace(/`[^`]*`/g, '…')
          .replace(/(get|post|patch|delete) "[^"]*"/, '… ');
        refused.set(why, (refused.get(why) ?? 0) + 1);
        continue;
      }
      served++;
      const [shown] = await run(['expand', `w${n}.route.bs`]);
      const is = open(shown);
      if (is) bad.push(`${is}\n${all[n]}`);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, work_));
  console.log(`${all.length} resources: ${served} served, ${bad.length} of them open, and the rest refused:`);
  for (const [why, n] of refused) console.log(`${String(n).padStart(6)}  ${why}`);
  assert.deepEqual(bad.slice(0, 3), []);
  assert.ok(served > 100);
});
