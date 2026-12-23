/** The workshop's API as it would be by hand in Node, over the same database file: the same queries, session and answers,
 * and a process for each core. */
import cluster from 'node:cluster';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { availableParallelism } from 'node:os';
import { DatabaseSync } from 'node:sqlite';

if (cluster.isPrimary) {
  let left = availableParallelism();
  cluster.on('listening', () => --left || console.error('http:'));
  for (let i = left; i > 0; i--) cluster.fork();
} else serve();

function serve() {
  const db = new DatabaseSync(process.env.DATABASE);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
  const session = db.prepare('SELECT "who" FROM "bs_session" WHERE "key" = ? AND "due" > ?');
  const person = db.prepare('SELECT * FROM "person" WHERE "id" = ? LIMIT 1');
  const part = db.prepare('SELECT * FROM "part" WHERE "sku" = ? LIMIT 1');
  const jobs = db.prepare(`SELECT * FROM "job" WHERE "state" <> 'done' AND "state" <> 'declined' ORDER BY "urgent" DESC LIMIT 200`);
  const stock = db.prepare('UPDATE "part" SET "left" = "left" + ?, "coming" = 0 WHERE "sku" = ?');
  const many = (table, column, keys) =>
    db.prepare(`SELECT * FROM "${table}" WHERE "${column}" IN (${keys.map(() => '?').join(', ')})`).all(...keys);
  const by = (rows) => new Map(rows.map((r) => [r.id, r]));

  const shownPart = (p) => ({ ...p, coming: !!p.coming });
  const board = () => {
    const all = jobs.all();
    const bikes = by(
      many(
        'bike',
        'id',
        all.map((j) => j.bike_id),
      ),
    );
    const customers = by(
      many(
        'customer',
        'id',
        [...bikes.values()].map((b) => b.customer_id),
      ),
    );
    const lines = many(
      'line',
      'job_id',
      all.map((j) => j.id),
    );
    const parts = by(
      lines.length
        ? many(
            'part',
            'id',
            lines.map((l) => l.part_id),
          )
        : [],
    );
    return all.map((j) => {
      const bike = bikes.get(j.bike_id);
      const { id, name, phone } = customers.get(bike.customer_id);
      return {
        id: j.id,
        fault: j.fault,
        urgent: !!j.urgent,
        state: j.state,
        labour: j.labour,
        taken_off: j.taken_off,
        paid: !!j.paid,
        bike: { what: bike.what, customer: { id, name, phone } },
        lines: lines
          .filter((l) => l.job_id === j.id)
          .map((l) => ({
            id: l.id,
            count: l.count,
            cost: l.cost,
            part: { sku: parts.get(l.part_id).sku, name: parts.get(l.part_id).name },
          })),
      };
    });
  };

  const send = (res, status, value) => {
    const text = value === undefined ? '' : JSON.stringify(value);
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store' });
    res.end(text);
  };
  createServer((req, res) => {
    const token = /(?:^|; )session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
    const found = token && session.get(createHash('sha256').update(token).digest('hex'), Date.now());
    const me = found && person.get(found.who);
    if (!me) return send(res, 401);
    if (req.method === 'GET' && req.url === '/api/jobs') return send(res, 200, board());
    const sku = /^\/api\/parts\/([^/?]+)$/.exec(req.url)?.[1];
    if (!sku) return send(res, 404);
    if (req.method === 'GET') {
      const p = part.get(sku);
      return p ? send(res, 200, shownPart(p)) : send(res, 404);
    }
    if (!me.lead) return send(res, 403);
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => send(res, 200, Number(stock.run(JSON.parse(body).more, sku).changes)));
  }).listen(Number(process.env.PORT), '127.0.0.1');
}
