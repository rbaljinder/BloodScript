/**
 * Puts the opening stock on the lot, and a few weeks of questions behind it: `node fill.mjs http://127.0.0.1:8080`.
 * The first who joins owns the place, so it is for an empty one. It says who can sign in, and the key for the desk.
 */
import { readFileSync } from 'node:fs';

const site = process.argv[2] ?? 'http://127.0.0.1:8080';
const { dealers, cars } = JSON.parse(readFileSync(new URL('stock.json', import.meta.url), 'utf8'));
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const open = (n) => (new Date(`${day(n)}T00:00Z`).getUTCDay() === 0 ? day(n + 1) : day(n));

const somebody = () => {
  let cookie = '';
  const ask = async (path, headers, body) => {
    const answer = await fetch(site + path, { method: 'POST', redirect: 'manual', headers: { cookie, ...headers }, body });
    cookie = answer.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const said = answer.headers.get('location') ?? (await answer.text());
    if (answer.status >= 400 || (headers.accept === 'text/html' && answer.status !== 303))
      throw new Error(`${path}: ${answer.status} ${said.slice(0, 300)}`);
    return said;
  };
  return {
    form: (path, fields = {}) => ask(path, { accept: 'text/html' }, new URLSearchParams(fields)),
    post: async (path, fields = {}) => {
      const said = await ask(`/api${path}`, { accept: 'application/json', 'content-type': 'application/json' }, JSON.stringify(fields));
      return said && JSON.parse(said);
    },
    key: async () =>
      JSON.parse(await ask('/keys', { accept: 'application/json', 'content-type': 'application/json' }, '{"name":"desk"}')).key,
  };
};
const password = 'correct horse';
const join = async (name) => {
  const who = somebody();
  const email = `${name.split(' ')[0].toLowerCase()}@forecourt.example`;
  await who.form('/join', { name, email, password });
  return [who, email];
};

const [owner, email] = await join('Maya Chen');
const [luis, his] = await join('Luis Ortega');
await owner.post('/people', { email: his, role: 'desk' });
for (const d of dealers) await owner.post('/dealers', d);
let sold = 0;
for (const { dealer, was, days, extras, state, ...car } of cars) {
  // One is sold each month, so that the figures have some months behind them.
  const left = state === 'sold' ? 27 * sold++ : 0;
  const id = await owner.post('/lot', { car: { featured: false, ...car }, dealer, was, listed: day(-days - left), extras });
  if (state !== 'listed') await owner.post(`/lot/${id}/state`, { state, on: day(-left) });
}

const buyer = somebody();
let asked = 0;
const ask = async (stock, how, name, fields) => {
  await buyer.form(`/cars/${stock}/${how}`, { name, email: `${name.split(' ')[0].toLowerCase()}@example.test`, phone: '', ...fields });
  return (asked += 1);
};
const priya = await ask('FC-1003', 'ask', 'Priya Shah', {
  topic: 'availability',
  body: 'Is it still here on Saturday? I would drive over from Salem.',
});
const tom = await ask('FC-1011', 'ask', 'Tom Hughes', { topic: 'trade-in', body: 'Would you take my 2015 Civic in part exchange?' });
await ask('FC-1024', 'ask', 'Alex Morgan', { topic: 'financing', body: 'What would it be a month with 3,000 down?' });
await ask('FC-1019', 'drive', 'Olivia Garcia', { on: open(2), hour: 11 });
await ask('FC-1014', 'drive', 'Marcus Reed', { on: open(3), hour: 15 });
const ethan = await ask('FC-1005', 'offer', 'Ethan Park', { offer: Math.round(cars[4].price * 0.93) });
await ask('FC-1010', 'offer', 'Grace Kim', { offer: cars[9].price });
const zoe = await ask('FC-1022', 'ask', 'Zoe Diaz', { topic: 'price', body: 'Is there any room on the price? I pay cash.' });
await luis.post(`/leads/${tom}/answer`, { body: 'We would. Bring it by for twenty minutes, and we will put a figure on it.' });
await luis.post(`/leads/${tom}/note`, { body: 'Clean in the photographs. The title is in his name.' });
await owner.post(`/leads/${zoe}/answer`, { body: 'A little, for cash. When can you come in?' });
await owner.post(`/leads/${zoe}/move`, { stage: 'won' });
await luis.post(`/leads/${ethan}/answer`, { body: 'Can you meet us half way?' });
await luis.post('/lot/2/price', { price: cars[1].price - 500 });

console.log(`${cars.length} cars, ${asked} questions; the first waits: ${site}/api/leads/${priya}
Sign in as ${email} or ${his}, with "${password}".
API_KEY=${await luis.key()}`);
