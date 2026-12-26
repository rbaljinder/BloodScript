/** What is wrong with an app's files together, each of them right by itself. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { work } from './fixtures.mjs';

const bs = compiler();
const dir = work('whole');
const files = {
  'front.route.bs': `import "site.page.bs"
import "background.flow.bs"
external "/blog"
files "public" at "/assets"
page "/" "Home" (kind: text?) -> Home kind=kind
page "/jobs/{id: int}" "Job" -> Job id=id
form "/ask" "Ask" (name: text, phone: text, note: text?) -> Ask {
  to queue "asked" with Asked { name = name  phone = phone }
  redirect "/jobs/7"
}
post "/jobs/{id: int}/done" {
  to topic "done" with id
  redirect "/"
}
`,
  'site.page.bs': `component Home(kind: text?) {
  a href="/?kind=big" { = kind ?? "big" }
  a href="/jobs/{len(kind ?? "")}" { "One" }
  a href="/blog/new" { "Elsewhere" }
  a href="/assets/a.css" { "A file" }
  a href="https://example.com/x" { "Another's" }
}
component Entry(name: text, label: text) { label { = label  input name=name } }
component Act(to: text, says: text) { form method="post" action=to { button { = says } } }
component Job(id: int) { Act to="/jobs/{id}/done" says="Done" }
component Ask(values: fields, errors: fields) {
  form method="post" action="/ask" {
    Entry name="name" label="Name"
    Entry name="phone" label="Phone"
    textarea name="note"
    button { "Send" }
  }
}
component Told(why: fields) { strong { = why.begin } }
`,
  'background.flow.bs': `type Asked { name: text  phone: text }
flow asked from queue "asked" as it: Asked -> log it.name
flow done from topic "done" as id: int -> log "{id}"
`,
};

/** What is said when `from` is written `to` in one of the files: each first line. */
const said = (file, from, to) => {
  for (const [name, text] of Object.entries(files)) {
    const now = name === file ? text.replace(from, to) : text;
    if (name === file) assert.notEqual(now, text, from);
    writeFileSync(join(dir, name), now);
  }
  const { status, stderr } = spawnSync(bs, ['check', ...Object.keys(files)], { cwd: dir, encoding: 'utf8' });
  const lines = stderr.split('\n').filter((l) => /^\S+\.bs:/.test(l));
  assert.equal(status, lines.length ? 1 : 0, stderr);
  return lines;
};

test('two routes of one address are one too many, whatever each calls what is given in it', () => {
  assert.deepEqual(said('front.route.bs', 'form "/ask"', 'page "/jobs/{job: int}" "Job" -> Job id=job\nform "/ask"'), [
    'front.route.bs:7:6: `get /jobs/{job}` is answered already, as `/jobs/{id}`: an address has one answer',
  ]);
});

test('a form that sends a file has one, and says that it sends what is in it', () => {
  const asks = ['phone: text, note', 'phone: image, note'];
  const { 'front.route.bs': front, 'site.page.bs': page } = files;
  const sends = (route, view) => {
    Object.assign(files, {
      'front.route.bs': front.replace('phone = phone', 'phone = name').replace(...route),
      'site.page.bs': page.replace('Entry name="phone" label="Phone"', view),
    });
    try {
      return said();
    } finally {
      Object.assign(files, { 'front.route.bs': front, 'site.page.bs': page });
    }
  };
  const file = 'input type="file" name="phone"';
  assert.deepEqual(sends(asks, file), [
    'site.page.bs:12:30: this sends the name of a file and not what is in it: `form method="post" enctype="multipart/form-data"`',
  ]);
  assert.deepEqual(sends(asks, 'input name="phone"'), [
    'site.page.bs:14:17: `/ask` asks for a file by the name `phone`: `input type="file" name="phone"`',
  ]);
  assert.deepEqual(sends(['', ''], file), [
    'site.page.bs:14:29: `phone` is a file here, and `/ask` asks for `phone: text`: ask for `phone: image`, or `phone: file` for what is no picture',
  ]);
});

test('an address with a hole in it is of the route that has one there, whichever stands first', () => {
  const { 'front.route.bs': front, 'site.page.bs': page } = files;
  const jobs = 'form "/jobs/{id: int}/late" "Late" (days: int) -> Late id=id { redirect "/ask" }';
  const fresh = 'form "/jobs/new/late" "New" (name: text) -> New { redirect "/ask" }';
  const views = `component Late(id: int, values: fields, errors: fields) { form method="post" action="/jobs/{id}/late" { input name="days" } }
component New(values: fields, errors: fields) { form method="post" action="/jobs/new/late" { input name="name" } }`;
  try {
    for (const both of [
      [jobs, fresh],
      [fresh, jobs],
    ]) {
      Object.assign(files, { 'front.route.bs': `${front}\n${both.join('\n')}\n`, 'site.page.bs': `${page}\n${views}\n` });
      assert.deepEqual(said(), []);
    }
  } finally {
    Object.assign(files, { 'front.route.bs': front, 'site.page.bs': page });
  }
});

test('files that go together have nothing said of them', () => assert.deepEqual(said(), []));

for (const [file, from, to, ...want] of [
  ['site.page.bs', '/jobs/{len', '/job/{len', 'site.page.bs:3:10: nothing answers at `/job/{…}`; did you mean /jobs/{id}?'],
  ['site.page.bs', '/blog/new', '/blag/new', 'site.page.bs:4:11: nothing answers at `/blag/new`'],
  ['site.page.bs', '?kind', '?knd', 'site.page.bs:2:11: `/` asks for no `knd`; did you mean kind?'],
  // Written where the component is used, and wrong there.
  ['site.page.bs', '{id}/done', '{id}/dne', 'site.page.bs:10:28: nothing answers at `/jobs/{…}/dne`; did you mean /jobs/{id}/done?'],
  ['site.page.bs', 'name="phone"', 'name="fone"', 'site.page.bs:14:17: `/ask` asks for no `fone`; did you mean phone?'],
  ['site.page.bs', /\n.*name="phone".*/, '', 'site.page.bs:12:30: `/ask` asks for `phone` too, and nothing here sends it'],
  ['site.page.bs', 'action="/ask"', 'action="/jobs/7"', 'site.page.bs:12:30: nothing takes a `post` at `/jobs/7`, only a `get`'],
  // What a page draws of what was typed is asked for by whoever shows it, by whatever name it is handed on.
  [
    'site.page.bs',
    '    textarea name="note"',
    '    textarea name="note" { = values.nte }',
    'front.route.bs:7:61: `Ask` draws `values.nte`, and that is not asked here; did you mean note?',
  ],
  [
    'site.page.bs',
    '    textarea name="note"',
    '    Told why=errors  textarea name="note"',
    'site.page.bs:19:41: nothing asks for `begin` where `Ask` is shown, so there is never a `why.begin`',
  ],
  // A button may send the form to an address of its own.
  [
    'site.page.bs',
    'button { "Send" }',
    'button { "Send" }  button formaction="/askk" { "Ask twice" }',
    'site.page.bs:16:43: nothing answers at `/askk`; did you mean /ask?',
  ],
  // What is written out is held to what is asked for, and to what it may be.
  ['site.page.bs', '/jobs/{len(kind ?? "")}', '/jobs/seven', 'site.page.bs:3:11: `id` of `/jobs/{id}` is int, and this is `seven`'],
  [
    'site.page.bs',
    'form method="post" action="/ask"',
    'form',
    'site.page.bs:12:3: this sends what is typed in the address, as a `get`, and what is asked for here takes a `post`: `form method="post"`',
  ],
  [
    'front.route.bs',
    'redirect "/jobs/7"',
    'redirect "/jbs/7"',
    'front.route.bs:9:13: nothing answers at `/jbs/7`; did you mean /jobs/{id}?',
  ],
  [
    'background.flow.bs',
    'topic "done"',
    'queue "done"',
    'background.flow.bs:3:23: "done" is a topic, in front.route, and this reads a queue: `from topic "done"`',
  ],
  [
    'background.flow.bs',
    'topic "done"',
    'topic "dome"',
    'front.route.bs:12:13: nothing reads the topic "done"; did you mean dome?',
    'background.flow.bs:3:23: nothing is sent to the topic "dome"; did you mean done?',
  ],
  [
    'front.route.bs',
    'queue "asked"',
    'queue "aksed"',
    'front.route.bs:8:13: nothing takes what is put in the queue "aksed"; did you mean asked?',
    'background.flow.bs:2:24: nothing is sent to the queue "asked"; did you mean aksed?',
  ],
  [
    'background.flow.bs',
    'as id: int',
    'as id: text',
    'front.route.bs:12:13: the flow that reads "done", in background.flow, takes text, and this is int',
  ],
]) {
  test(`${from} written ${to || 'not at all'}`, () => assert.deepEqual(said(file, from, to), want));
}

test('Blood that is not written yet is told, with how it begins, and is no mistake', () => {
  const at = work('whole');
  const put = (name, text) => writeFileSync(join(at, name), text);
  const check = () => {
    const { status, stderr } = spawnSync(bs, ['check', join(at, 'a.flow.bs')], { encoding: 'utf8' });
    assert.equal(status, 0);
    return stderr.trim();
  };
  put(
    'a.flow.bs',
    'use mail(to: text, say: text) from "post.mail" fails\nuse rate(of: text) -> number from "money.rate"\nflow a every day at 7:00 -> do mail("x", "{rate("a")}")\n',
  );
  const said = check();
  assert.ok(
    said.includes('namespace post\n  pub fn mail(to: str, say: str) fails { bs.route.Failed } { … }') &&
      said.includes('namespace money\n  pub fn rate(of: str) -> f64 { … }'),
    said,
  );
  put('post.blood', 'namespace post\n');
  put('money.blood', '/// Ours.\nnamespace money\n');
  assert.equal(check(), '');
});
