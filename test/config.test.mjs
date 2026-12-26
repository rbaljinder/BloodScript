/** `.config.bs`: what an app is told from outside, what is said when it is not, and who else has it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT, work } from './fixtures.mjs';

const bs = join(ROOT, '.build/bs');
const SHOP = `config {
  port: int = 8080
  bank_url: url = "http://localhost:9000/v1/"
  bank_key: secret
  from: text
  proxy: url?
  log: "quiet" | "loud" = "loud"
  admins: [text] = ["ada", "bo"]
  sizes: [int] = [50, 100]
  opens: date = date("2026-05-01")
  closes: date?
  slow: number = -0.5
  signups: bool = true
}

for staging { from = "try@shop.example" }

for production {
  bank_url = "https://bank.example/v1"
  from = "shop@shop.example"
  log = "quiet"
  opens = date(2026, 5, 2)
}
`;

/** What is said of `text` as `name`, beside whatever else there is. */
const check = (name, text, beside = {}) => {
  const at = work('config');
  for (const [file, has] of Object.entries({ [name]: text, ...beside })) writeFileSync(join(at, file), has);
  const { status, stdout, stderr } = spawnSync(bs, ['check', join(at, name)], { encoding: 'utf8' });
  return { status, said: stdout + stderr };
};

test('what is wrong is said by what to write', () => {
  const wrong = [
    ['config { key: secret = "k" }', 'a secret is not written in a file'],
    ['config { key: secret } for production { key = "k" }', 'leave `key: secret`, and set KEY where the app runs'],
    ['config { port: int = "80" }', 'expected int here, and this is text'],
    ['config { at: url = "localhost:80" }', 'a `url` starts with `https://`'],
    ['config { log: "quiet" | "loud" = "lod" }', 'loud'],
    ['config { port: int = 80 } for production { prot = 1 }', 'the `config` has no `prot`; did you mean port?'],
    ['config { port: int } for production { port = 1 port = 2 }', '`port` is already said for `production`'],
    ['config { port: int port: int }', '`port` is already here'],
    ['config { port: int } for a { port = 1 } for a { port = 2 }', 'there is already a `for a`'],
    ['config { port: int } for dev { port = 1 }', 'what stands in `config` is what it all is in `dev`'],
    ['config { port: int = 80 + 1 }', 'stands here written out'],
    ['config { bankKey: secret }', 'a setting is in small letters'],
    ['config { env: text }', '`env` is there already'],
    ['config { on: time }', 'a setting is a `text`, a `url`'],
    ['config { on: date = "2026-12-23" }', 'a day that is written out is `date("2026-12-23")`'],
    ['config { on: date = date("2026-02-30") }', '2026-02-30'],
    ['config { a: int } config { b: int }', 'there is one `config`'],
    ['config { port: int = 80 } for prodution { port = 1 }', 'nothing is run as `prodution`; did you mean production?'],
    ['for production { }', 'say what the app is told from outside'],
    ['env { port: int }', 'what is another in one place stands in `for production { … }`'],
  ];
  for (const [text, why] of wrong) {
    const { status, said } = check('shop.config.bs', text);
    assert.equal(status, 1, text);
    assert.ok(said.includes(why), `${text}\n${said}`);
  }
});

test('others have it as a value, and none of them a secret but where it lets us in', () => {
  const beside = { 'shop.config.bs': SHOP };
  const bank = (at) =>
    `import "shop.config.bs"\nsource bank ${at}\nresource cards { read card(id: int) -> text? from bank.get "/cards/{id}" }\n`;
  const page = (top, body = 'text config.from') => `import "shop.config.bs"\n${top}\napp "A" { ${body} }\n`;
  const right = [
    ['cards.resource.bs', bank('at config.bank_url key config.bank_key')],
    ['cards.resource.bs', bank('at config.bank_url')],
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/from" -> config.from  get "/at" require config.proxy -> config.proxy }\n'],
    [
      'a.flow.bs',
      'import "shop.config.bs"\nflow tell from topic "paid" as id: int -> to http "{config.bank_url}/hook" with id\nflow keep from topic "paid" as id: int -> to files config.from with id -> if config.log == "loud" { log "kept {id}" }\n',
    ],
    // A setting that is a day is one, and a range up to it is a list, in a route as anywhere.
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/days" { let all = today()..=config.opens }  -> all  get "/n" -> 1..3 }\n'],
    ['a.ui.bs', page('source shop at "{config.bank_url}/v1" { read many() -> int from get "/n" }\nload n = many()')],
    ['a.ui.bs', page('source shop at config.bank_url key config.bank_key { read many() -> int from get "/n" }\nload n = many()')],
    ['a.ui.bs', page('', 'if config.env == "production" { text config.from } else { text config.log }')],
  ];
  for (const [name, text] of right) {
    const { status, said } = check(name, text, beside);
    assert.equal(status, 0, `${text}\n${said}`);
  }
  const wrong = [
    ['cards.resource.bs', bank('at config.bank_url key config.from'), 'a key is a `secret`'],
    ['cards.resource.bs', bank('at config.bank_urk'), 'did you mean bank_url?'],
    ['cards.resource.bs', bank('at config.port'), 'an address is a `url`'],
    ['cards.resource.bs', bank('at config.proxy'), '`config.proxy` may be missing'],
    ['cards.resource.bs', bank('at bank_url'), 'or is a setting of the app: `config.bank_url`'],
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/key" -> config.bank_key }\n', 'secret'],
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/all" -> config }\n', 'secret'],
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/key" -> "{config.bank_key}" }\n', 'secret'],
    ['a.route.bs', 'import "shop.config.bs"\napi "/v1" { get "/env" require config.env == "prod" -> config.from }\n', 'production'],
    ['a.flow.bs', 'import "shop.config.bs"\nflow tell from topic "paid" as id: int -> log config.bank_key\n', 'secret'],
    ['a.flow.bs', 'import "shop.config.bs"\nflow tell from topic "paid" as id: int -> to queue "x" with config.bank_key\n', 'secret'],
    ['a.ui.bs', page('', 'text config.bank_key'), 'secret'],
    ['a.ui.bs', page('', 'button "x" { config.port = 1 }'), 'config'],
  ];
  for (const [name, text, why] of wrong) {
    const { status, said } = check(name, text, beside);
    assert.equal(status, 1, text);
    assert.ok(said.includes(why), `${text}\n${said}`);
  }
});

test('an app is told, or does not start', () => {
  const at = work('told');
  writeFileSync(join(at, 'shop.config.bs'), SHOP);
  writeFileSync(join(at, 'package.blood'), 'Package {\n    name: "told"\n    entry: "told.main"\n}\n');
  writeFileSync(
    join(at, 'main.blood'),
    `namespace told
pub fn main() -> u8 {
    provide { std.sys.Host } {
        try {
            let c = shop.config.load()?
            provide { shop.config.With(c) } { std.sys.Stdio.eprintln("\${std.json.encode(shop.config.config())}") }
            0
        } catch { bs.outside.Unset { say } => {
            std.sys.Stdio.eprintln(say)
            1
        } }
    }
}
`,
  );
  const built = spawnSync(bs, ['build', '--dev', '-o', 'gen/app'], { cwd: at, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const run = (env = {}) => {
    const { status, stderr } = spawnSync('./gen/app', { cwd: at, encoding: 'utf8', env });
    return status === 0
      ? JSON.parse(stderr)
      : stderr
          .trim()
          .split('\n')
          .map((x) => x.trim());
  };
  // All that is missing is said at once.
  assert.deepEqual(run(), [
    'this cannot start as `dev`:',
    'BANK_KEY is not set: `bank_key` is a secret, and has no value in shop.config.bs',
    'FROM is not set: `from` is a text, and has no value in shop.config.bs',
  ]);
  // So is all that cannot be read, and what a secret had in it is not.
  assert.deepEqual(
    run({
      APP_ENV: 'staging',
      PORT: 'http',
      LOG: 'lod',
      SIGNUPS: 'perhaps',
      PROXY: 'proxy:80',
      SLOW: 'very',
      OPENS: '2026-02-30',
      SIZES: '1, two',
      BANK_KEY: 'k-1',
    }),
    [
      'this cannot start as `staging`:',
      'PORT is `http`, and `port` is an int',
      // What stands on the desk of whoever writes it is not there anywhere else.
      '`bank_url` is http://localhost:9000/v1/, which is this very machine: say what it is `for staging` in shop.config.bs, or set BANK_URL',
      'PROXY is `proxy:80`, and `proxy` is a url, which starts with `https://` or `http://`',
      'LOG is `lod`, and `log` is one of `quiet`, `loud`',
      'SIZES is `1, two`, and `sizes` is a list of ints, with commas between them',
      'OPENS is `2026-02-30`, and `opens` is a day, as `2026-12-23`',
      'SLOW is `very`, and `slow` is a number',
      'SIGNUPS is `perhaps`, and `signups` is a bool, `true` or `false`',
    ],
  );
  assert.equal(
    run({ BANK_KEY: 'k', FROM: 'x', PROXY: 'postgres://shop:hush@db/shop' })[1],
    'PROXY does not start with `https://` or `http://`, and `proxy` is a url. One with a password in it is a `secret`',
  );
  assert.deepEqual(
    run({ APP_ENV: 'prod', BANK_KEY: 'k', FROM: 'x' })[1],
    'APP_ENV is `prod`, and shop.config.bs has `dev`, `staging`, `production`',
  );
  assert.deepEqual(run({ APP_ENV: 'production', BANK_KEY: 'k-1', PORT: '9000', ADMINS: 'cy, di', SIZES: '7, 9', CLOSES: '2026-10-31' }), {
    env: 'production',
    port: 9000,
    bank_url: 'https://bank.example/v1',
    bank_key: 'k-1',
    from: 'shop@shop.example',
    proxy: null,
    log: 'quiet',
    admins: ['cy', 'di'],
    sizes: [7, 9],
    opens: '2026-05-02',
    closes: '2026-10-31',
    slow: -0.5,
    signups: true,
  });
  // At a desk there may be a file of them, and what the environment has goes before it.
  writeFileSync(join(at, '.env'), '# mine\nexport BANK_KEY="k 2"\nFROM = me@home\nPORT=1\nSIGNUPS=no\n');
  const desk = run({ PORT: '2' });
  assert.deepEqual(
    [desk.bank_key, desk.from, desk.port, desk.signups, desk.bank_url],
    ['k 2', 'me@home', 2, false, 'http://localhost:9000/v1'],
  );
  assert.equal(run({ APP_ENV: 'production' })[1].slice(0, 19), 'BANK_KEY is not set');
  rmSync(join(at, '.env'));
  mkdirSync(join(at, 'out'));
  const wrote = spawnSync(bs, ['config', 'shop.config.bs', 'out'], { cwd: at, encoding: 'utf8' });
  assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr);
  assert.deepEqual(readdirSync(join(at, 'out')), ['.env.example'], 'and nothing that an app would read as its own');
  const example = readFileSync(join(at, 'out/.env.example'), 'utf8');
  assert.ok(
    example.includes('# APP_ENV=staging | production\n# PORT=8080\n') &&
      example.includes('\nBANK_KEY=\nFROM=\n# PROXY=\n# LOG=loud\n# ADMINS=ada,bo\n# SIZES=50,100\n'),
    example,
  );
});
