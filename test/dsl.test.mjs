/** A language with Blood code of its own, from outside: a `bs` built with one more package has it as it has ours. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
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
    bs.Dsl { name: "scale", words: WORDS, compile, kept: ["n"], runtime: [bs.Runtime { name: "scale", file: "HERE/scale_runtime.blood" }] }
}

const WORDS: str = """
    top scale = name:name least:expr body:{step}
    step from = at:expr is:expr
    """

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
  put('workspace.blood', 'Workspace { members: ["engine", "languages/rules", "compiler", "runtime", "runtime/text", "scale", "mine"] }\n');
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
    'import "parcel.scale.bs"\nrules by(n: int) -> text first {\n  when size(n) == "large" then "freight"\n  otherwise size(n)\n}\n',
  );
  file('package.blood', 'Package { name: "app", entry: "app.main" }\n');
  file(
    'main.blood',
    'namespace app\npub fn main() -> u8 { provide { std.sys.Host } { for n in [9i64, 10, 99] { std.sys.Stdio.eprintln(parcels.by(n)) } }\n 0 }\n',
  );
  const built = bs('build', '--dev', '-o', 'gen/app');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.equal(run(app, join(app, 'gen/app'), []).stderr, 'small\nmedium\nfreight\n');

  file('parcel.scale.bs', source.replace('40', '4'));
  assert.match(bs('check').stderr, /^parcel\.scale\.bs:3:8: a scale goes up, and 10 is before this/);
  file('parcel.scale.bs', source);

  // It is one more that a template may write, and one more to be meant by a slip.
  file(
    'sizes.lang.bs',
    'language sizes\nstart top\ntop size = name:name at:expr\nwrite size as scale { scale $name "no" { from $at "yes" } }\n',
  );
  file('big.sizes.bs', 'size big 7\n');
  assert.match(bs('blood', 'big.sizes.bs').stdout, /bs\.scale\.reaches\(n, 7\)/);
  assert.match(bs('check', 'parcel.scal.bs').stderr, /parcel\.scal\.bs: /);
});
