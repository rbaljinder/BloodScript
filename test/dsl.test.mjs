/** A language with Blood code of its own, from outside: a `bs` built with one more package has it as it has ours. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT, work } from './fixtures.mjs';

const run = (cwd, program, args, env = {}) => {
  const { status, stdout, stderr } = spawnSync(program, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  return { status, stdout, stderr };
};

/** It holds each step to the one before and works out the middle ones, which no template could. */
const SCALE = `/// \`scale size "small" { 10 "medium"  40 "large" }\`: what a number is called, from where to where.
namespace scale

pub fn language() -> bs.Dsl {
    bs.Dsl {
        name: "scale", words: WORDS, compile, kept: ["n"], runtime: [bs.Runtime { name: "scale", file: "HERE/scale_runtime.blood" }]
        types: [bs.Own { name: "weight", blood: "i64", stays: true }, bs.Own { name: "needle" }]
        forms: .Some(bs.Forms { say: "write a scale as a table", make: table })
    }
}

const WORDS: str = """
    top scale = name:name least:expr body:{step}
    step from = at:expr is:expr
    """

fn table(p: bs.code.Code, space: str, file: str, asked: bool) -> Vec<(str, str)> {
    let names: Vec<str> = [f.name.clone() for f in p.funcs if f.written]
    [("$space.txt", "$file \${if asked { "has" } else { "is behind it, with" }} \${std.text.join(names, ", ")}\\n")]
}

fn compile(move p: bs.code.Code, space: str, file: str) -> std.Result<bs.code.Made, bs.Problem> {
    try {
        p.functions()?
        for n in p.tree.top.clone() {
            if p.word(n) != "scale" { continue }
            let .Name(s) = p.slot(n, 0) else { continue }
            p.add_func(s, bs.code.Func { name: p.tree.text(s), params: [bs.code.Field { name: "n", ty: bs.code.INT }], result: bs.code.TEXT, written: true })?
        }
        p.bodies()?
        let out = p.opening(space, file)
        for n in p.tree.top.clone() {
            if p.word(n) != "scale" { continue }
            let .Name(s) = p.slot(n, 0) else { continue }
            let .Nodes { first, count } = p.slot(n, 2) else { continue }
            p.check(p.exp_slot(n, 1), [])?
            p.fits(p.exp_slot(n, 1), bs.code.TEXT)?
            let last: i64 = -1
            let steps: Vec<str> = []
            for i in 0..count {
                let step = p.tree.ids[first + i]
                let at = p.exp_slot(step, 0)
                p.check(at, [])?
                p.fits(at, bs.code.INT)?
                let from = std.num.parse_i64(p.tree.text(p.tree.exps[at].at)) ?? 0
                if from <= last { fail bs.code.wrong(p.tree.exps[at].at.a, "a scale goes up, and $last is before this") }
                last = from
                p.check(p.exp_slot(step, 1), [])?
                p.fits(p.exp_slot(step, 1), bs.code.TEXT)?
                steps.push("\${p.mark(p.tree.nodes[step].word.a)}    if bs.scale.reaches(n, $from) { said_ = \${p.value(p.exp_slot(step, 1), .Kept)} }\\n")
            }
            out.push("\\n\${p.mark(s.a)}pub fn \${bs.code.blood_name(p.tree.text(s))}(n: i64) -> str {\\n    let said_: str = \${p.value(p.exp_slot(n, 1), .Kept)}\\n\${std.text.join(steps, "")}    said_\\n}\\n")
        }
        bs.code.Made { code: p, blood: out }
    }
}
`;

test('a `bs` with a language more, beside ours', () => {
  const dir = work('dsl');
  for (const name of ['engine', 'languages', 'compiler', 'runtime', 'prelude'])
    cpSync(join(ROOT, name), join(dir, name), { recursive: true });
  const put = (name, text) => writeFileSync(join(dir, name), text);
  mkdirSync(join(dir, 'scale'));
  put('scale/scale.blood', SCALE.replace('HERE', join(dir)));
  put('scale_runtime.blood', 'namespace bs.scale\npub fn reaches(n: i64, from: i64) -> bool { n >= from }\n');
  put('scale/package.blood', 'Package { name: "scale", deps: [Dep { name: "bloodscript-engine" }], caps: [] }\n');
  mkdirSync(join(dir, 'mine'));
  put(
    'mine/main.blood',
    `namespace mine
pub fn main() -> u8 {
    let all = bs.languages()
    all.push(scale.language())
    provide { std.sys.Host } { bs.command(all) }
}
`,
  );
  put(
    'mine/package.blood',
    `Package {
    name: "mine"
    entry: "mine.main"
    deps: [Dep { name: "bloodscript", caps: [CAPS] }, Dep { name: "bloodscript-engine" }, Dep { name: "scale" }]
    caps: [CAPS]
}
`.replaceAll('CAPS', '.Fs, .Env, .Stdio, .Process, .Clock, .Net, .Tty, .Random'),
  );
  put(
    'workspace.blood',
    'Workspace { members: ["engine", "languages/bloodwork", "languages/config", "languages/resource", "languages/html", "languages/integration", "languages/orm", "languages/rakt", "languages/rules", "languages/style", "languages/ui", "compiler", "runtime/page", "runtime/text", "scale", "mine"] }\n',
  );
  const made = run(dir, process.env.BLOOD ?? 'blood', ['build', 'mine.main', '--dev', '-o', 'bs']);
  assert.equal(made.status, 0, made.stdout + made.stderr);

  const app = join(dir, 'app');
  mkdirSync(app);
  const file = (name, text) => writeFileSync(join(app, name), text);
  const bs = (...args) => run(app, join(dir, 'bs'), args, { BLOODSCRIPT_HOME: dir });
  const source = 'scale size "small" {\n  from 10 "medium"\n  from 40 "large"\n}\n';
  file('parcel.scale.bs', source);
  file(
    'parcels.rules.bs',
    'import "parcel.scale.bs"\nrules by(n: int) -> text {\n  when size(n) == "large" -> "freight"\n  else -> size(n)\n}\n',
  );
  file('package.blood', 'Package { name: "app", entry: "app.main" }\n');
  file(
    'main.blood',
    'namespace app\npub fn main() -> u8 { provide { std.sys.Host } { for n in [9i64, 10, 99] { std.sys.Stdio.eprintln(parcels.rules.by(n)) } }\n 0 }\n',
  );
  const built = bs('build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.equal(run(app, join(app, 'gen/app'), []).stderr, 'small\nmedium\nfreight\n');

  file('parcel.scale.bs', source.replace('40', '4'));
  assert.match(bs('check').stderr, /^parcel\.scale\.bs:3:8: a scale goes up, and 10 is before this/);
  file('parcel.scale.bs', source);

  // A type it adds: what has one hands it to what takes one, in any file, and only its own files may name it.
  const typed = (more) => `use weigh(of: int) -> weight from "app.weigh"\nuse heavy(w: weight) -> bool from "app.heavy"\n${more}${source}`;
  const rule = (test, more = '') =>
    `import "parcel.scale.bs"\n${more}rules by(n: int) -> text { when ${test} -> "freight" else -> size(n) }\n`;
  const main = 'namespace app\npub fn weigh(n: i64) -> i64 { n * 2 }\npub fn heavy(w: i64) -> bool { w > 50 }\n';
  file(
    'main.blood',
    `${main}pub fn main() -> u8 { provide { std.sys.Host } { for n in [9i64, 30] { std.sys.Stdio.eprintln(parcels.rules.by(n)) } }\n 0 }\n`,
  );
  file('parcel.scale.bs', typed(''));
  file('parcels.rules.bs', rule('heavy(weigh(n))'));
  const ran = bs('run');
  assert.equal(ran.stderr.replace(/^ok: built.*\n/m, ''), 'small\nfreight\n', ran.stdout);
  for (const [test, more, wants] of [
    ['heavy(n)', '', /takes weight|weight.*int|int.*weight/],
    ['len(weigh(n)) > 1', '', /weight/],
    ['true', 'use other(w: weight) -> bool from "app.heavy"\n', /there is no type `weight`/],
  ]) {
    file('parcels.rules.bs', rule(test, more));
    assert.match(bs('check').stderr, wants);
  }
  file('parcels.rules.bs', rule('n > 0'));
  // It said that this one stays in the app, and a route holds to that without knowing what it is.
  const route = (what) => `import "parcel.scale.bs"\npost "/" (of: int) {\n  reply ${what}\n}\n`;
  file('parcel.scale.bs', typed('type Kept { of: int  by: weight }\nuse kept(of: int) -> Kept from "app.kept"\n'));
  file('ask.route.bs', route('of'));
  assert.equal(bs('check', 'ask.route.bs').stderr, '');
  file('ask.route.bs', route('kept(of)'));
  assert.match(bs('check', 'ask.route.bs').stderr, /^ask\.route\.bs:3:9: `Kept\.by` is a secret, and would be sent with this/);
  rmSync(join(app, 'ask.route.bs'));
  // What is written as Blood is in no language here, and may name what any of them adds.
  file(
    'load.lang.bs',
    'language load\nstart top\ntop load = name:name of:type\nwrite load as blood { pub fn $name(it: $of) -> bool { true } }\n',
  );
  file('some.load.bs', 'load any weight\nload none needle\n');
  assert.match(bs('check', 'some.load.bs').stderr, /some\.load\.bs:2:11: `needle` is nothing in Blood/);
  file('some.load.bs', 'load any weight\nload key secret\n');
  assert.match(bs('blood', 'some.load.bs').stdout, /any\(it: i64\)[^]*key\(it: str\)/);
  rmSync(join(app, 'some.load.bs'));
  // One that Blood never sees stands by itself.
  file('parcel.scale.bs', typed('type Dial { at: needle }\n'));
  assert.match(bs('check').stderr, /`needle` stands by itself, never in a type/);
  file('parcel.scale.bs', typed('fn turn(to: needle) -> int = 1\n'));
  assert.match(bs('check').stderr, /a function takes no `needle`/);

  // What else it is written as, by its own name on the command line, and in the help.
  file('parcel.scale.bs', source);
  file('two.scale.bs', `import "parcel.scale.bs"\n${source.replace('size', 'width')}`);
  assert.equal(bs('scale', 'two.scale.bs', 'out').status, 0);
  assert.equal(readFileSync(join(app, 'out/two.txt'), 'utf8'), 'two.scale.bs has width\n');
  assert.equal(readFileSync(join(app, 'out/parcel.txt'), 'utf8'), 'parcel.scale.bs is behind it, with size\n');
  assert.match(bs('scale', 'parcels.rules.bs', 'out').stderr, /nothing in this is written in `scale`/);
  assert.match(
    bs().stderr,
    /bs page FILE\.page\.bs DIR .*\n *bs config FILE\.config\.bs DIR .*\n *bs scale FILE\.scale\.bs DIR +write a scale as a table\n/,
  );

  // It is one more that a template may write, and one more to be meant by a slip.
  file(
    'sizes.lang.bs',
    'language sizes\nstart top\ntop size = name:name at:expr\nwrite size as scale { scale $name "no" { from $at "yes" } }\n',
  );
  file('big.sizes.bs', 'size big 7\n');
  assert.match(bs('blood', 'big.sizes.bs').stdout, /bs\.scale\.reaches\(n, 7\)/);
  assert.match(bs('check', 'parcel.scal.bs').stderr, /parcel\.scal\.bs: /);
});

test('our own languages outside the compiler use only what the engine offers', () => {
  const blood = (dir) =>
    readdirSync(join(ROOT, dir))
      .filter((f) => f.endsWith('.blood'))
      .map((f) => readFileSync(join(ROOT, dir, f), 'utf8'));
  // Blood holds a package to what is `priv`, and not to what is merely not `pub`.
  const names = (text, how) => [...text.matchAll(new RegExp(`^${how}(?:fn|const|struct|enum) (?:\\w+\\.)*(\\w+)`, 'gm'))].map((m) => m[1]);
  const kept = blood('engine').flatMap((text) => names(text, ''));
  assert.ok(kept.length > 0);
  for (const dir of readdirSync(join(ROOT, 'languages'))) {
    const files = blood(`languages/${dir}`);
    // What another language offers it may use too, whatever the engine calls the like of its own.
    const over = [...readFileSync(join(ROOT, `languages/${dir}/package.blood`), 'utf8').matchAll(/bloodscript-(\w+)/g)]
      .map((m) => m[1])
      .filter((x) => x !== dir && existsSync(join(ROOT, 'languages', x)));
    const own = [
      ...files.flatMap((text) => names(text, '(?:pub |priv )?')),
      ...over.flatMap((x) => blood(`languages/${x}`)).flatMap((text) => names(text, 'pub ')),
    ];
    for (const name of kept.filter((x) => !own.includes(x)))
      for (const text of files) assert.doesNotMatch(text, new RegExp(`\\.${name}\\(`), `languages/${dir} uses ${name}`);
  }
});
