/** A language that a package brings to every app which depends on it. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

function space() {
  const at = work('shared');
  cpSync(join(ROOT, 'test/apps/shared'), at, { recursive: true, filter: (from) => !/\/(gen|\.blood)$/.test(from) });
  const put = (name, text) => writeFileSync(join(at, name), text);
  const change = (name, was, is) => {
    const text = readFileSync(join(at, name), 'utf8');
    assert.ok(text.includes(was), `${name} no longer says ${was}`);
    put(name, text.replace(was, is));
  };
  const bs = (args, env = {}) => {
    const { status, stdout, stderr } = spawnSync(compiler(), args, {
      cwd: join(at, 'app'),
      encoding: 'utf8',
      env: { ...process.env, ...env },
    });
    return { status, stdout, said: stderr.trim(), first: stderr.split('\n')[0] };
  };
  return { at, put, change, bs };
}

test('an app writes in a language of a package it depends on, which calls that package', () => {
  const { at, bs, change, put } = space();
  const ran = bs(['run']);
  assert.equal(ran.stdout, 'Thank you, Ada: 120 cents.\nThank you, Grace Hopper: …\nWe are shut.\n', ran.said);
  assert.match(bs(['language', 'notice']).stdout, /^\/\/ What is told to people/);

  // A package may also be named by the folder it is in.
  change('app/package.blood', 'Dep { name: "notices" }', 'Dep { name: "notices", source: .Path { path: "../notices" } }');
  assert.deepEqual([bs(['check']).said, bs(['check']).status], ['ok: check', 0]);
  mkdirSync(join(at, 'pkg'));
  renameSync(join(at, 'notices'), join(at, 'pkg/notices'));
  for (const members of ['"app", "pkg/*"', '"app", "pkg/**"', '"**"']) {
    put('workspace.blood', `Workspace { members: [${members}] }\n`);
    for (const source of ['Dep { name: "notices", source: .Path { path: "../pkg/notices" } }', 'Dep { name: "notices" }']) {
      put('app/package.blood', `Package {\n    name: "app"\n    entry: "app.main"\n    deps: [${source}]\n}\n`);
      assert.equal(bs(['check']).said, 'ok: check', `${members} ${source}`);
    }
  }
  // One that is not depended on brings nothing.
  change('app/package.blood', 'deps: [Dep { name: "notices" }]', '');
  assert.equal(
    bs(['check', 'till.notice.bs']).first,
    'till.notice.bs: there is no notice.lang.bs beside it or above to say what `notice` is',
  );
});

test('what is wrong with one is placed in the package, and what is wrong with a file in the file', () => {
  const { bs, change, put } = space();
  change('app/till.notice.bs', '{cents} cents', '{sents} cents');
  assert.match(bs(['check']).first, /unbound_name: sents .* at app\/till\.notice\.bs:2$/);
  change('app/till.notice.bs', '{sents} cents', '{cents} cents');
  change('notices/notice.lang.bs', 'notices.cut($says', 'notices.cut($say');
  assert.equal(bs(['check']).first, 'notices/notice.lang.bs:9:57: there is no slot `say` here; did you mean says?');
  put('notices/tag.lang.bs', 'language tag\nstart top\ntop tag = name:name\nwrite tag as page { component $Name() { h22 { "$name" } } }\n');
  put('app/one.tag.bs', 'tag sale\n');
  assert.equal(
    bs(['check', 'one.tag.bs']).first,
    'one.tag.bs:1:1: there is no element `h22`; did you mean h2? (page written by notices/tag.lang.bs:4)',
  );
});

test("an app's own goes before a package's, a package's before those that come with a language, and two packages do not both", () => {
  const { at, bs, put, change } = space();
  const said = (word) =>
    `language notice\nstart top\ntop notice = name:name params:params "=" says:expr [most long:expr]\nwrite notice as blood { pub fn $name($params) -> str { let _ = $says  $if long { let _ = $long }  "${word}" } }\n`;
  put('app/notice.lang.bs', said('its own'));
  assert.match(bs(['blood', 'till.notice.bs']).stdout, /"its own"/);
  rmSync(join(at, 'app/notice.lang.bs'));

  assert.match(bs(['language', 'route']).stdout, /^\/\/ The web in a line each/);
  put(
    'notices/route.lang.bs',
    'language route\nstart top\ntop route = name:name\nwrite route as page { component $Name() { p { "web" } } }\n',
  );
  put('app/all.route.bs', 'route sale\n');
  assert.match(bs(['expand', 'all.route.bs']).stdout, /component Sale\(\)/);

  mkdirSync(join(at, 'signs'));
  put('signs/package.blood', 'Package { name: "signs" }\n');
  put('signs/signs.blood', 'namespace signs\n');
  put('signs/notice.lang.bs', said('signs'));
  change('workspace.blood', '"notices"', '"notices", "signs"');
  change('app/package.blood', 'Dep { name: "notices" }', 'Dep { name: "notices" }, Dep { name: "signs" }');
  assert.equal(
    bs(['check', 'till.notice.bs']).first,
    'till.notice.bs: `notices` and `signs` each have a notice.lang.bs: copy the one this is written in to beside package.blood, where it goes before both',
  );
  cpSync(join(at, 'signs/notice.lang.bs'), join(at, 'app/notice.lang.bs'));
  assert.match(bs(['blood', 'till.notice.bs']).stdout, /"signs"/);
});

test('one from a repository is the copy that package.lock names', () => {
  const { at, bs, change } = space();
  // A repository of its own, and an app that is in no workspace.
  const repo = join(at, 'repo');
  cpSync(join(at, 'notices'), repo, { recursive: true });
  rmSync(join(at, 'workspace.blood'));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo, stdio: 'ignore' });
  git('init', '-b', 'main');
  git('add', '.');
  git('commit', '-m', 'one');
  git('tag', 'v0.1.0');
  change(
    'app/package.blood',
    'Dep { name: "notices" }',
    `Dep { name: "notices", source: .Git { url: "file://${repo}", tag: "v0.1.0" }, caps: [] }`,
  );

  const cache = mkdtempSync(join(tmpdir(), 'bs-cache-'));
  const env = { XDG_CACHE_HOME: cache, BLOOD_PKG_ALLOW_LOCAL: '1' };
  const pkg = (verb) => {
    const { status, stdout, stderr } = spawnSync(process.env.BLOOD ?? 'blood', ['pkg', verb], {
      cwd: join(at, 'app'),
      encoding: 'utf8',
      env: { ...process.env, ...env },
    });
    assert.equal(status, 0, stdout + stderr);
  };
  const none = 'till.notice.bs: there is no notice.lang.bs beside it or above to say what `notice` is';
  const read = () => bs(['blood', 'till.notice.bs'], env);
  try {
    assert.equal(read().first, `${none}; \`notices\` may have it, and is not here yet: run \`blood pkg lock\``);
    pkg('lock');
    assert.match(read().stdout, /notices\.cut\(/, read().said);

    // Another tag is another copy once it is locked, and until then the one that was.
    change('repo/notice.lang.bs', 'notices.cut($says, $long)', 'notices.cut($says, $long + 1)');
    git('commit', '-am', 'two');
    git('tag', 'v0.2.0');
    assert.match(read().stdout, /26i64\)/);
    change('app/package.blood', 'v0.1.0', 'v0.2.0');
    pkg('lock');
    assert.match(read().stdout, /26i64 \+ 1\)/);

    // As on a machine that has only what was committed.
    execFileSync('chmod', ['-R', 'u+w', cache]);
    rmSync(join(cache, 'blood/pkgs'), { recursive: true });
    assert.equal(read().first, `${none}; \`notices\` may have it, and is not here yet: run \`blood pkg fetch\``);
    pkg('fetch');
    assert.match(read().stdout, /26i64 \+ 1\)/);
  } finally {
    execFileSync('chmod', ['-R', 'u+w', cache]);
    rmSync(cache, { recursive: true });
  }
});
