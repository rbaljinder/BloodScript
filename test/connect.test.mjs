/**
 * Routes to and from what is not ours: a real Kafka, what speaks as SQS does, and a server over HTTP.
 * `BS_TEST_KAFKA` (host:port), `BS_TEST_KAFKA_HOME` (its tools) and `BS_TEST_SQS` (an address) say where, and
 * `BS_TEST_KAFKA_SECURE` how to reach the same Kafka encrypted and with a password, as `name=value;…` of librdkafka.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compiler } from '../bs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const at = join(root, 'test/apps/connect');
const { BS_TEST_KAFKA: kafka, BS_TEST_KAFKA_HOME: tools, BS_TEST_KAFKA_SECURE: secure, BS_TEST_SQS: sqs } = process.env;
const skip = kafka && tools && sqs ? false : 'set BS_TEST_KAFKA, BS_TEST_KAFKA_HOME and BS_TEST_SQS to run this';
const run = `r${process.pid}`;
mkdirSync(join(root, 'dist'), { recursive: true });

const env = {
  ...process.env,
  KAFKA_SETTINGS: `bootstrap.servers=${kafka}`,
  AWS_ENDPOINT_URL_SQS: sqs,
  AWS_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE',
  AWS_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
};
delete env.AWS_SESSION_TOKEN;
/** Without waiting on this thread, which is also the server that is sent to. */
const exec = (cmd, args, options, input) =>
  new Promise((done) => {
    const p = spawn(cmd, args, options);
    let [stdout, stderr] = ['', ''];
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('close', (status) => done({ status, stdout, stderr }));
    p.stdin.end(input ?? '');
  });
const tool = async (name, args, input) => {
  const r = await exec(join(tools, 'bin', `${name}.sh`), ['--bootstrap-server', kafka, ...args], { env: process.env }, input);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
};
const app = (cwd, more = {}) => exec(join(at, 'gen/app'), ['once'], { cwd, env: { ...env, ...more } });
const home = () => mkdtempSync(join(root, 'dist/connect-'));
const order = (code) => JSON.stringify({ code: `${run}-${code}`, amount: 5, hook });
const produce = (lines, ...args) =>
  tool(
    'kafka-console-producer',
    ['--topic', 'orders-in', '--property', 'parse.key=true', '--property', 'parse.headers=true', ...args],
    lines.map((l) => `${l}\n`).join(''),
  );

/**
 * What Kafka's own client reads from a topic, once `enough` of it is there. Not until it has been quiet for so long: on a busy
 * machine it takes longer than that to begin, and had read nothing.
 */
const consume = (topic, properties, enough) =>
  new Promise((done, failed) => {
    const p = spawn(
      join(tools, 'bin/kafka-console-consumer.sh'),
      ['--bootstrap-server', kafka, '--topic', topic, '--from-beginning', ...properties.flatMap((x) => ['--property', `${x}=true`])],
      { env: process.env },
    );
    let [stdout, stderr] = ['', ''];
    p.stdout.setEncoding('utf8');
    const late = setTimeout(() => p.kill(), 60_000);
    p.stdout.on('data', (d) => {
      stdout += d;
      if (enough(stdout)) p.kill();
    });
    p.stderr.on('data', (d) => (stderr += d));
    p.on('close', () => {
      clearTimeout(late);
      if (enough(stdout)) done(stdout);
      else failed(new Error(`not there after a minute, in:\n${stdout}${stderr}`));
    });
  });

/** Has Kafka delete what a topic holds. */
const empty = async (...topics) => {
  const file = join(home(), 'delete.json');
  const partitions = topics.flatMap((topic) => [0, 1, 2].map((partition) => ({ topic, partition, offset: -1 })));
  writeFileSync(file, JSON.stringify({ version: 1, partitions }));
  await tool('kafka-delete-records', ['--offset-json-file', file]);
};

let hook;
let server;
let status = 200;
const got = [];
before(async () => {
  if (skip) return;
  const built = spawnSync(compiler(), ['build', '--dev', '-o', 'gen/app'], { cwd: at, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  server = createServer((req, res) => {
    let body = '';
    req
      .on('data', (d) => (body += d))
      .on('end', () => {
        got.push({ id: req.headers['idempotency-key'], of: req.headers['x-correlation-id'], body: JSON.parse(body) });
        res.statusCode = status;
        res.end();
      });
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  hook = `http://127.0.0.1:${server.address().port}/hook`;
  await Promise.all(
    ['orders-in', 'orders-out'].map((t) => tool('kafka-topics', ['--create', '--if-not-exists', '--topic', t, '--partitions', '3'])),
  );
  // What a run that was cut short left behind is not this one's to handle.
  await empty('orders-in', 'orders-out');
  await fetch(`${sqs}/?Action=CreateQueue&QueueName=jobs`);
});
after(() => server?.close());

/** What the app says, but for what other runs left in the topics. */
const mine = (text) =>
  text
    .split('\n')
    .filter((l) => l.includes(run))
    .sort();

test('in from Kafka, out to Kafka, SQS and HTTP, each once', { skip }, async () => {
  const cwd = home();
  await produce([`source:cli,correlation-id:${run}-c\tkey-é\t${order('a')}`]);
  const first = await app(cwd);
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(mine(first.stderr), [`arrives ${run}-c: ${run}-a from cli`]);
  const second = await app(cwd);
  assert.deepEqual(mine(second.stderr), [`again ${run}-c: again ${run}-a ${run}-a wires`, `job ${run}-c: job ${run}-a wires`]);
  assert.deepEqual(mine((await app(cwd)).stderr), [], 'nothing is read twice');
  const sent = got.filter((g) => g.of === `${run}-c`);
  assert.equal(sent.length, 1);
  assert.match(sent[0].id, /^kafka:wires\.flow\.arrives:orders-in:\d:\d+\.3$/);
  // Kafka's own client reads what was written, with its key and headers.
  const line = new RegExp(`bs-message-id:[^\\t]*,correlation-id:${run}-c,source:wires\\t${run}-a\\t\\{"code":"${run}-a","amount":5,`);
  await consume('orders-out', ['print.key', 'print.headers'], (seen) => line.test(seen));
});

test('a key goes to the partition Kafka’s own client sends it to', { skip }, async () => {
  const cwd = home();
  const codes = ['x', 'yy', 'zzz', 'four', 'é5'];
  await produce(codes.map((c) => `source:p\t${c}\t${order(c)}`));
  await app(cwd);
  // The same keys, by Kafka's client into the topic the app wrote them to.
  await tool(
    'kafka-console-producer',
    ['--topic', 'orders-out', '--property', 'parse.key=true'],
    codes.map((c) => `${run}-${c}\t{"java":1}\n`).join(''),
  );
  const parts = (seen, c) =>
    seen
      .split('\n')
      .slice(0, -1)
      .filter((l) => l.split('\t')[1] === `${run}-${c}`)
      .map((l) => l.split('\t')[0]);
  const seen = await consume('orders-out', ['print.key', 'print.partition'], (all) => codes.every((c) => parts(all, c).length >= 2));
  for (const c of codes) assert.equal(new Set(parts(seen, c)).size, 1, `${c}: ${parts(seen, c)}`);
});

test('what was rolled back in Kafka is not read, and what follows it is', { skip }, async () => {
  const cwd = home();
  writeFileSync(
    join(cwd, 'Tx.java'),
    `import org.apache.kafka.clients.producer.*;
     public class Tx { public static void main(String[] a) throws Exception {
       var p = new java.util.Properties(); p.put("bootstrap.servers", a[0]); p.put("transactional.id", a[1]);
       p.put("key.serializer", "org.apache.kafka.common.serialization.StringSerializer"); p.put("value.serializer", "org.apache.kafka.common.serialization.StringSerializer");
       try (var k = new KafkaProducer<String, String>(p)) { k.initTransactions();
         for (int i = 2; i < a.length; i++) { k.beginTransaction();
           // Larger than one reading, so the next one starts in the middle of it.
           for (int n = 0; n < (a[i].equals("large") ? 4 : 1); n++) k.send(new ProducerRecord<>("orders-in", 0, "k", a[i].equals("large") ? "x".repeat(600000) : a[i])).get();
           if (i % 2 == 0) k.commitTransaction(); else k.abortTransaction(); } } } }`,
  );
  const r = await exec(
    'java',
    ['-cp', join(tools, 'libs/*'), 'Tx.java', kafka, run, order('kept'), order('undone'), order('after'), 'large', order('last')],
    { cwd, env: process.env },
  );
  assert.equal(r.status, 0, r.stderr);
  const said = await app(cwd);
  assert.deepEqual(
    mine(said.stderr)
      .filter((l) => /kept|undone|after|last/.test(l))
      .map((l) => l.replace(/.*: /, ''))
      .sort(),
    ['after', 'kept', 'last'].map((c) => `${run}-${c} from nowhere`),
  );
  assert.doesNotMatch(said.stderr, /wires\.flow\.arrives .*this is no Order/);
  await produce([`source:x\tk\t${order('later')}`]);
  assert.match((await app(cwd)).stderr, new RegExp(`${run}-later from x`));
});

test('one that cannot be reached holds up no other, and is caught up with', { skip }, async () => {
  const cwd = home();
  await app(cwd);
  const body = JSON.stringify({ code: `${run}-alone`, round: 1 });
  await fetch(`${sqs}/000000000000/jobs?Action=SendMessage&MessageBody=${encodeURIComponent(body)}`);
  await produce([`source:x\tk\t${order('waits')}`]);
  const away = await app(cwd, { KAFKA_SETTINGS: 'bootstrap.servers=127.0.0.1:1' });
  assert.equal(away.status, 0, away.stderr);
  assert.match(away.stderr, /arrives: 127\.0\.0\.1:1 does not answer/);
  assert.match(away.stderr, new RegExp(`job ${run}-alone none`));
  assert.match((await app(cwd)).stderr, new RegExp(`${run}-waits from x`));
});

test('a server that fails is asked again under the same key, one that refuses is not', { skip }, async () => {
  const cwd = home();
  await app(cwd);
  const ask = async (code, answer) => {
    status = answer;
    await produce([`correlation-id:${run}-${code}\tk\t${order(code)}`]);
    const r = await app(cwd);
    status = 200;
    await new Promise((go) => setTimeout(go, 2300));
    await app(cwd);
    return { said: r.stderr, sent: got.filter((g) => g.of === `${run}-${code}`).map((g) => g.id) };
  };
  const down = await ask('down', 503);
  assert.match(down.said, /answered 503/);
  assert.equal(down.sent.length, 2);
  assert.equal(new Set(down.sent).size, 1);
  const no = await ask('no', 422);
  assert.match(no.said, /answered 422/);
  assert.equal(no.sent.length, 1);
});

test('records Kafka has deleted are said to be gone, and reading goes on', { skip }, async () => {
  const cwd = home();
  await app(cwd);
  await produce([`source:x\tk\t${order('lost')}`]);
  await empty('orders-in');
  const said = [];
  for (let i = 0; i < 4; i++) said.push((await app(cwd)).stderr);
  assert.match(said.join(''), /no longer keeps what came after \d+: reading on from \d+/);
  await produce([`source:x\tk\t${order('goes on')}`]);
  assert.match((await app(cwd)).stderr, new RegExp(`${run}-goes on from x`));
});

test('compressed records are read, by each way of compressing', { skip }, async () => {
  const cwd = home();
  await app(cwd);
  const ways = ['gzip', 'snappy', 'lz4', 'zstd'];
  for (const way of ways) await produce([`source:x\tk\t${order(way)}`], '--compression-codec', way);
  assert.deepEqual(
    mine((await app(cwd)).stderr)
      .filter((l) => l.includes('arrives '))
      .map((l) => l.replace(/.*: /, ''))
      .sort(),
    ways.map((way) => `${run}-${way} from x`).sort(),
  );
});

test('encrypted and with a password', { skip: skip || (!secure && 'set BS_TEST_KAFKA_SECURE to run this') }, async () => {
  const cwd = home();
  const safely = (settings = secure) => app(cwd, { KAFKA_SETTINGS: settings });
  await safely();
  await produce([`source:x\tk\t${order('safe')}`]);
  assert.match((await safely()).stderr, new RegExp(`${run}-safe from x`));
  assert.match((await safely()).stderr, new RegExp(`again ${run}-safe`));
  // A wrong password, and a broker nobody vouches for, are said to be that.
  assert.match(
    (await safely(secure.replace(/sasl\.password=[^;]*/, 'sasl.password=wrong'))).stderr,
    /arrives: .* does not answer: .*[Aa]uthentication/,
  );
  assert.match((await safely(secure.replace(/;ssl\.ca\.location=[^;]*/, ''))).stderr, /arrives: .* does not answer: .*certificate/);
  assert.match((await safely(`${secure};no.such=1`)).stderr, /arrives: No such configuration property: "no\.such"/);
});

test('more than one reading holds, in order, and none lost or twice', { skip }, async () => {
  const cwd = home();
  await app(cwd);
  const codes = Array.from({ length: 1200 }, (_, i) => `many${String(i).padStart(4, '0')}`);
  await produce(codes.map((c) => `source:x\tsame\t${order(c).replace('"amount":5', '"amount":0')}`));
  const said = [];
  for (let i = 0; i < 6 && !said.join('').includes('many1199 from'); i++) said.push((await app(cwd)).stderr);
  const seen = said
    .join('')
    .split('\n')
    .map((l) => /^arrives .*: \S+-(many\d+) from x/.exec(l)?.[1])
    .filter(Boolean);
  assert.deepEqual(seen, codes);
});

test('requests to SQS are signed as AWS asks', { skip }, () => {
  const sign = (session, seconds) => {
    const r = spawnSync(join(at, 'gen/app'), ['sign', String(seconds)], {
      env: { ...env, ...(session ? { AWS_SESSION_TOKEN: session } : {}) },
      encoding: 'utf8',
    });
    return r.stderr.trim().split('\n');
  };
  for (const session of ['', 'a-token']) {
    const sha = (s) => createHash('sha256').update(s).digest('hex');
    const mac = (k, s) => createHmac('sha256', k).update(s).digest();
    const heads = {
      'content-type': 'application/x-amz-json-1.0',
      host: 'sqs.eu-west-1.amazonaws.com',
      'x-amz-date': '20150830T123600Z',
      ...(session ? { 'x-amz-security-token': session } : {}),
      'x-amz-target': 'AmazonSQS.SendMessage',
    };
    const names = Object.keys(heads).join(';');
    const asked = ['POST', '/', '', ...Object.entries(heads).map(([k, v]) => `${k}:${v}`), '', names, sha('{"a":"é"}')].join('\n');
    const scope = '20150830/eu-west-1/sqs/aws4_request';
    const key = ['eu-west-1', 'sqs', 'aws4_request'].reduce(mac, mac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, '20150830'));
    const want = mac(key, ['AWS4-HMAC-SHA256', '20150830T123600Z', scope, sha(asked)].join('\n')).toString('hex');
    assert.equal(sign(session, 0)[1], `AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/${scope}, SignedHeaders=${names}, Signature=${want}`);
  }
  for (const when of [
    '2015-08-30T12:36:00Z',
    '2024-02-29T23:59:59Z',
    '2024-12-31T00:00:00Z',
    '2000-03-01T01:02:03Z',
    '2100-02-28T12:00:00Z',
  ]) {
    assert.equal(sign('', Date.parse(when) / 1000)[0], when.replace(/[-:]/g, ''));
  }
});
