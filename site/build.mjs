// Builds bloodscript.dev into `www/`: every sample on it is a file of this repository, and every message on it is
// what the compiler said just now. `node site/build.mjs`, with `bs` built.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { store } from '../test/fixtures.mjs';
import { pages } from './docs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const BS = join(ROOT, '.build/bs');
const samples = join(HERE, 'samples');
rmSync(samples, { recursive: true, force: true });
mkdirSync(samples);
const put = (name, text) => writeFileSync(join(samples, name), text);
const read = (path) => readFileSync(path, 'utf8');

// The desk's form, drawn on the page by the desk's own language. Blood reads no links, so they are copied.
for (const name of ['form.lang.bs', 'contact.form.bs']) cpSync(join(ROOT, 'examples/desk', name), join(HERE, name));

const work = mkdtempSync(join(tmpdir(), 'bs-site-'));
try {
  const app = (name) => {
    const to = join(work, `${name}-${Math.random().toString(36).slice(2)}`);
    cpSync(join(ROOT, 'examples', name), to, { recursive: true, filter: (x) => !/\/(gen|\.blood)$/.test(x) });
    return to;
  };

  // The four files, and the same lines of the Blood they become.
  const orders = app('orders');
  execFileSync(BS, ['gen'], { cwd: orders });
  const PAIRS = [
    [
      'flow',
      'background.flow',
      11,
      20,
      'What arrives, a step for each arrow, and where it goes. An order that fails is tried again, then set aside.',
    ],
    [
      'model',
      'shop.model',
      25,
      39,
      'What the shop keeps, and what it asks of it. Each query is a function with a type, and each change is all or nothing.',
    ],
    [
      'html',
      'site.html',
      26,
      34,
      'What is drawn. Text is escaped, an element that is not there is a mistake, and so is a prop that is missing.',
    ],
    ['rules', 'carrier.rules', 1, 8, 'A decision, read from the top. A second function beside it says which rule decided, and why.'],
  ];
  put(
    'list',
    PAIRS.map(([name, file, from, to, about]) => {
      // Closing braces may stand on an earlier line, so the Blood can end sooner.
      const cut = (text) => `${Array.from({ length: to - from + 1 }, (_, i) => text.split('\n')[from - 1 + i] ?? '').join('\n')}\n`;
      put(`${name}.source`, cut(read(join(orders, `${file}.bs`))));
      put(`${name}.written`, cut(read(join(orders, `gen/${file}.blood`))));
      return [name, `${file}.bs`, from, about].join('\t');
    }).join('\n'),
  );

  // The front page: all of an app that Rakt serves but its rows, one of each language, and the app that is drawn on the page itself.
  const bank = read(join(ROOT, 'examples/bloodbank/bloodbank.app.bs'));
  const whole = bank.slice(0, bank.indexOf('\nseed {'));
  put('bank.app', `1\n${whole.trim()}\n`);
  put(
    'count',
    String(
      whole
        .trim()
        .split('\n')
        .filter((x) => x.trim()).length,
    ),
  );
  // What it answered, and the pictures of it, are of `bank.mjs`, which needs Rakt: this build does not.
  put(
    'visits',
    JSON.parse(read(join(HERE, 'bank.json')))
      .map(({ who, about, answers }) => [`\t${who}\t${about}`, ...answers.map((x) => x.join('\t'))].join('\n'))
      .join('\n'),
  );
  const hotel = read(join(ROOT, 'examples/ui/hotel.ui.bs'));
  const upTo = hotel.indexOf('  drawer "Guest"');
  if (upTo < 0) throw new Error('the hotel has no drawer for a guest');
  const drawer = hotel.slice(upTo, hotel.indexOf('\n}\n', upTo) + 1);
  put('door', `${hotel.slice(0, upTo).split('\n').length}\n${drawer.replaceAll(/^ {2}/gm, '')}`);
  put('rooms', String(hotel.split('\n').filter((x) => x.trim()).length));
  const TUBES = [
    [
      'model',
      'orders/shop.model.bs',
      'What you keep and what you ask of it. A query is a function with a type. A change happens whole or not at all.',
      'query ',
      '}',
    ],
    [
      'html',
      'basket/shop.html.bs',
      'HTML from a server that goes on in the browser: what it remembers, what a click does and how it looks, in one place. There is no JavaScript to write, though you may bring some.',
      'component Row',
      '}',
    ],
    [
      'style',
      'basket/shop.style.bs',
      'CSS, with names for what is said more than once. A misspelt colour is a mistake, and so is a class that is almost one of these.',
      'theme ',
      null,
    ],
    [
      'route',
      'conduit/api/articles.route.bs',
      'What programs ask. What goes for all of the calls about one article is said once, above them.',
      'api "/articles/{slug}"',
      '}',
    ],
    [
      'ui',
      'bikes/shop.ui.bs',
      'Screens drawn by RaktUI: a window of its own, or a canvas on a page. 112 components are words here.',
      'app ',
      '}',
    ],
    [
      'rules',
      'orders/carrier.rules.bs',
      'A decision, read from the top. A second function beside it says which line decided, and why.',
      'rules ',
      '}',
    ],
    [
      'flow',
      'orders/background.flow.bs',
      'What happens when something arrives, a step for each arrow. What fails is tried again, then set aside for somebody to see.',
      'flow ',
      '',
    ],
    [
      'resource',
      'store/orders.resource.bs',
      'What somebody else keeps, as if it were yours. Whoever reads a payment here cannot tell that a bank has it.',
      'source ',
      null,
    ],
    [
      'config',
      'store/store.config.bs',
      'What is another where the app runs. Without a secret it was not given, the app does not start.',
      'config',
      null,
    ],
  ];
  put(
    'tubes',
    TUBES.map(([name, path, about, start, end]) => {
      const file = path.split('/').at(-1);
      const known = path.startsWith('orders/') && PAIRS.find((x) => x[0] === name);
      if (known) {
        cpSync(join(samples, `${name}.source`), join(samples, `tube.${name}`));
        return [name, file, known[2], about, 'both'].join('\t');
      }
      const all = read(join(ROOT, 'examples', path)).split('\n');
      const from = all.findIndex((x) => x.startsWith(start));
      const to = end === null ? all.length - 1 : all.findIndex((x, i) => i > from && x === end);
      if (from < 0 || to < from) throw new Error(`${path} has no ${start}`);
      const most = Math.min(to, from + 33);
      put(`tube.${name}`, `${all.slice(from, most + 1).join('\n')}\n`);
      return [name, file, from + 1, about, 'one'].join('\t');
    }).join('\n'),
  );
  const size = (path) =>
    `${
      read(join(ROOT, 'examples', path))
        .trim()
        .split('\n').length
    } lines`;
  put(
    'patients',
    [
      [
        'Deals',
        'deals/deals.app.bs',
        'Who sells what to whom, with a dashboard that is 14 lines of it. Served by Rakt.',
        'deals.webp',
        'Deals: what is open, won and late, a bar for each month, and who is to be called',
      ],
      [
        'Car lot',
        'carlot/carlot.app.bs',
        'Cars and their photos. A buyer never learns who the seller is. Served by Rakt.',
        'carlot.webp',
        'One car of the lot: from draft to offered to sold, its year and price, and a photo of it',
      ],
      [
        'Helpdesk',
        'helpdesk/helpdesk.app.bs',
        'Tickets, and a nudge every weekday at eight to whoever has a late one. Served by Rakt.',
        'helpdesk.webp',
        'The helpdesk: tickets with who has them, their state and the day they are due',
      ],
      [
        'Forecourt',
        'forecourt',
        'A dealer’s site, its desk, holds that run out, and photos that forget where they were taken.',
        'forecourt-desk.webp',
        'The desk of a car dealer: a board from new to won and lost',
      ],
      [
        'Conduit',
        'conduit',
        'The app that frameworks are compared by, and then some more. It passes RealWorld’s own tests.',
        'conduit.png',
        'An article in Conduit about bees on a roof, with its comments',
      ],
      [
        'Spoke & Co',
        'bikes',
        'A bike shop in a window, over an API of its own.',
        'bikes.png',
        'Four bikes on cards with their prices, and a basket beside them',
      ],
    ]
      .map(([name, path, about, picture, shows]) =>
        [
          name,
          path.endsWith('.bs') ? path.split('/').at(-1) : `examples/${path}`,
          path.endsWith('.bs') ? size(path) : 'a few files',
          about,
          picture,
          shows,
        ].join('\t'),
      )
      .join('\n'),
  );

  // A decision table, the reason one was given, and what is said of it with a row that says nothing, and with a case left out.
  const judge = read(join(ROOT, 'examples/workshop/judge.rules.bs')).split('\n');
  const row = judge.findIndex((x, i) => x.startsWith('rules ') && judge[i + 1].trim().startsWith('|'));
  put('table', `${row + 1}\n${judge.slice(row, judge.indexOf('}', row) + 1).join('\n')}\n`);
  const why = app('workshop');
  const facts = [12000, 4000, 7];
  writeFileSync(join(why, 'why.bs'), `import "judge.rules.bs"\nsay(std.json.encode(judge.rules.discount_explain(${facts.join(', ')})))\n`);
  put('why', `explain(discount(${facts.join(', ')}))\t${execFileSync(BS, ['why.bs'], { cwd: why, encoding: 'utf8' }).trim()}`);

  // Mistakes, made on purpose. One that is no longer found stops the build.
  const SLIPS = [
    ['orders', 'shop.model.bs', '  country: text\n  total', '  land: text\n  total', 'Rename a column, and forget who uses it'],
    ['orders', 'site.html.bs', 'order.customer.name }', 'order.customer.nmae }', 'Misspell a field, two tables away, in a page'],
    ['workshop', 'shop.model.bs', 'state != "declined"', 'state != "refused"', 'Ask for a state that no job can be in'],
    ['desk', 'form.lang.bs', 'h2 { = $title }', 'h22 { = $title }', 'Get a word wrong in a language of your own'],
    [
      'workshop',
      'site.html.bs',
      '      "declined", "done" -> small { "Nothing is left to do here." }\n',
      '',
      'Forget what is shown once a repair is done',
    ],
  ];
  const REFUSED = [
    ['store', 'api.route.bs', 'api "/v1" auth {', 'api "/v1" {', 'Forget to say who may use it'],
    [
      'store',
      'api.route.bs',
      'allow staff -> orders_to_ship()',
      'allow staff -> do ship(1)',
      'Change something when all they did was look',
    ],
    [
      'store',
      'api.route.bs',
      'to queue "charge" with Charge { order = id  card  cents = due }',
      'do charge(id, card, due)',
      'Charge a card before the order is safely kept',
    ],
    [
      'store',
      'api.route.bs',
      'let found = product(sku)\n    let left = found?.left ?? 0',
      'let found = product(sku)\n    let left = found.left',
      'Trust that what they asked for is there',
    ],
  ];
  const slip =
    (sample) =>
    ([name, file, was, is, did], i) => {
      const at = app(name);
      const text = read(join(at, file));
      if (!text.includes(was)) throw new Error(`${file} no longer says ${was}`);
      writeFileSync(join(at, file), text.replace(was, is));
      const { status, stderr } = spawnSync(BS, ['check'], { cwd: at, encoding: 'utf8' });
      if (status !== 1 || !stderr.includes('^')) throw new Error(`nothing was said about “${did}”: ${stderr}`);
      put(`${sample}${i + 1}`, `${did}\n${stderr.split('\n\n')[0]}\n`);
    };
  const TABLE = [
    ['workshop', 'judge.rules.bs', '  | _       | _      | 0\n', '  | _       | < 4    | 0\n', 'Leave a case out'],
    [
      'workshop',
      'judge.rules.bs',
      '  | _       | _      | 0\n',
      '  | _       | _      | 0\n  | > 90000 | _      | 9000\n',
      'Add a row under one that answers everything',
    ],
  ];
  TABLE.forEach(slip('table'));
  SLIPS.forEach(slip('slip'));
  REFUSED.forEach(slip('refused'));
  // The front page has six of them.
  [SLIPS[1], REFUSED[0], SLIPS[0], REFUSED[2], SLIPS[4], SLIPS[2]].forEach(slip('front'));

  // The workshop's web and the store's payment, a piece at a time: from what a line starts with to the first that ends it.
  let lines = 0;
  const webs = {};
  for (const x of ['front', 'auth', 'bench', 'api', 'flows']) {
    webs[x] = read(join(ROOT, `examples/workshop/${x}.${x === 'flows' ? 'flow' : 'route'}.bs`)).split('\n');
    lines += webs[x].length - 1;
  }
  const shops = { api: 'api.route.bs', after: 'background.flow.bs', price: 'price.rules.bs', test: 'background_tests.blood' };
  for (const x of Object.keys(shops)) webs[x] = read(join(ROOT, 'examples/store', shops[x])).split('\n');
  const piece = (name, file, start, end) => {
    const web = webs[file];
    const a = web.findIndex((x) => x.startsWith(start));
    const b = web.findIndex((x, i) => i >= a && (end ? x.startsWith(end) : !web[i + 1]));
    if (a < 0 || b < a) throw new Error(`${file} has no ${start}`);
    put(name, `${a + 1}\n${web.slice(a, b + 1).join('\n')}\n`);
  };
  piece('form', 'front', 'form "/"', 'page "/thanks"');
  piece('quote', 'bench', 'post "/jobs/{id: int}/quote"', '}');
  piece('later', 'flows', 'flow send_quote');
  piece('pay', 'api', '  post "/orders/{id: int}/pay"', '  }');
  piece('sums', 'price', 'rules', '}');
  piece('collect', 'after', 'flow charge_card', '  catch');
  piece('receipt', 'after', 'flow receipt', '  -> do tell');
  piece('tested', 'test', 'test ', '}');
  put('bank', `1\n${read(join(ROOT, 'examples/store/orders.resource.bs'))}`);
  put('front', `1\n${webs.front.slice(0, webs.front.findIndex((x) => x.startsWith('files ')) + 1).join('\n')}\n`);
  put('lines', String(lines));

  // A line of either app for each thing Bloodwork has words for. One that no app has any more stops the build.
  const all = Object.values(webs)
    .flat()
    .concat(read(join(ROOT, 'examples/store/auth.route.bs')).split('\n'));
  const USES = [
    ['page "/bench"', 'A page, given what it draws'],
    ['form "/"', 'A page that asks, and keeps what was typed until it is right'],
    ['post "/jobs/{id: int}/done"', 'What a button does'],
    ['  get  "/products/{sku}"', 'Data for other programs, or a 404'],
    ['  serve orders', 'Everything an order has, in one line: a list, one of them, and its payment'],
    ['  post "/deliveries"', 'A whole body of JSON, checked by its type'],
    ['auth ', 'A session, and the page that asks for it'],
    ['api_keys ', 'Keys for programs, which act as whoever made them'],
    ['files ', 'Files as they are'],
  ];
  put(
    'uses',
    USES.map(([start, about]) => {
      const line = all.find((x) => x.startsWith(start));
      if (!line) throw new Error(`no app has a line that starts with ${start}`);
      return `${line.trim()}\t${about}`;
    }).join('\n'),
  );

  // A new app, as `bs new` makes it.
  execFileSync(BS, ['new', 'fresh'], { cwd: work, stdio: 'ignore' });
  put('started', `1\n${read(join(work, 'fresh/front.route.bs'))}`);

  // The store's API, and what it answers when it is asked, now.
  put('api', `1\n${read(join(ROOT, 'examples/store/api.route.bs'))}`);
  const shop = await store(BS, join(work, 'store'));
  try {
    const { ask } = shop;
    const answers = [];
    const show = async (method, path, body) => {
      const { status, text, again } = await ask(method, path, body);
      const short = text.trim() + (again ? ` (Retry-After: ${again})` : '');
      answers.push([method, path, body ? JSON.stringify(body) : '', status, short.replaceAll('\n', ' ')].join('\t'));
    };
    const quietly = async (path, body) => {
      const { status, text } = await ask('POST', path, body);
      if (status >= 400) throw new Error(`${path} answered ${status}: ${text}`);
    };
    await show('GET', '/v1/orders');
    await quietly('/sign-in', { email: 'ada@x', password: 'correct horse' });
    await quietly('/v1/products', { sku: 'lamp', name: 'Desk lamp', price: 4900 });
    await show('POST', '/v1/products', { sku: 'desk', name: 'Oak desk', price: 45000 });
    await show('POST', '/v1/deliveries', { crates: [{ sku: 'desk', count: 'ten' }] });
    await quietly('/v1/deliveries', {
      crates: [
        { sku: 'lamp', count: 10 },
        { sku: 'desk', count: 4 },
      ],
    });
    await show('GET', '/v1/products?like=lamp&under=5000');
    await quietly('/v1/orders', { ship_to: '12 Mill Lane, York' });
    await quietly('/v1/orders/1/lines', { sku: 'lamp', count: 2 });
    await show('POST', '/v1/orders/1/lines', { sku: 'desk', count: 9 });
    await quietly('/v1/orders/1/lines', { sku: 'desk', count: 1 });
    await show('POST', '/v1/orders/1/pay', { card: 'tok_1' });
    await show('GET', '/v1/orders/2');
    for (let i = 0; i < 4; i += 1) await ask('POST', '/v1/orders/1/pay', { card: 'tok_1' });
    await show('POST', '/v1/orders/1/pay', { card: 'tok_1' });
    const wants = '401 201 422 200 422 200 404 429';
    const got = answers.map((x) => x.split('\t')[3]).join(' ');
    if (got !== wants) throw new Error(`the store answered ${got} and not ${wants}`);
    put('answers', answers.join('\n'));

    // The payment, all the way: a bank that was away, was asked again and took the money once, and a letter.
    const { charges, until } = shop;
    const letters = join(work, 'store/receipts');
    await until(() => charges.length > 1 && existsSync(letters) && readdirSync(letters).length > 0);
    let kept;
    for (let i = 0; i < 50 && kept?.status !== 200; i += 1) kept = await ask('GET', '/v1/orders/1/payment');
    const [first, second] = charges;
    if (charges.length !== 2 || first[0] !== second[0]) throw new Error(`the bank was asked for ${JSON.stringify(charges)}`);
    const key = `Idempotency-Key: ${first[0].slice(0, 8)}…`;
    const paid = answers.find((x) => x.startsWith('POST\t/v1/orders/1/pay')).split('\t');
    put(
      'moments',
      [
        ['The shop', 'POST /v1/orders/1/pay', `${paid[3]}, and the order is ${JSON.parse(paid[4]).state}`],
        ['The bank', `POST /charges, ${key}`, '500: it is down'],
        ['The bank', `POST /charges, ${key}`, `200: it took ${(second[1].cents / 100).toFixed(2)}, once`],
        ['A letter', 'receipts/', read(join(letters, readdirSync(letters)[0])).trim()],
        ['The shop', 'GET /v1/orders/1/payment', `${kept.status} ${kept.text.trim()}`],
      ]
        .map((x) => x.join('\t'))
        .join('\n'),
    );
    const found = (start, nth = 0) => answers.filter((x) => x.startsWith(start))[nth].split('\t')[3];
    put(
      'findings',
      [
        ['Orders, asked for by nobody', found('GET\t/v1/orders\t'), '401'],
        ['Ten desks, written “ten”', found('POST\t/v1/deliveries'), '400'],
        ['Nine desks, of the four there are', found('POST\t/v1/orders/1/lines'), '422'],
        ['An order that is not theirs', found('GET\t/v1/orders/2'), '404'],
        ['The sixth try to pay', found('POST\t/v1/orders/1/pay', 1), '429'],
        ['Charges, with the bank down at first', String(new Set(charges.map((x) => x[0])).size), '1'],
      ]
        .map((x) => x.join('\t'))
        .join('\n'),
    );
  } finally {
    shop.close();
  }

  // The bike shop's screens, whose picture, `public/bikes.png`, is of its own `--picture` with the API running, and what the store says when a key is missing.
  const bikes = (name) => read(join(ROOT, 'examples/bikes', name)).split('\n');
  const cut = (name, sample, start, end) => {
    const all = bikes(name);
    const a = all.findIndex((x) => x.trim().startsWith(start));
    const b = all.findIndex((x, i) => i >= a && (end ? x === end : !all[i + 1]));
    if (a < 0 || b < a) throw new Error(`${name} has no ${start}`);
    const indent = all[a].search(/\S/);
    put(
      sample,
      `${a + 1}\n${all
        .slice(a, b + 1)
        .map((x) => x.slice(indent))
        .join('\n')}\n`,
    );
  };
  put('screen', `1\n${bikes('shop.ui.bs').join('\n')}`);
  cut('api.ui.bs', 'asked', 'source shop', '}');
  cut('basket.ui.bs', 'basket', 'button "Order', '        }');
  put('told', `1\n${read(join(ROOT, 'examples/store/store.config.bs'))}`);
  const { PAYMENTS_KEY: _, ...bare } = process.env;
  const untold = spawnSync(join(work, 'store/gen/app'), {
    cwd: join(work, 'store'),
    encoding: 'utf8',
    env: { ...bare, APP_ENV: 'production' },
  });
  if (untold.status !== 1 || !untold.stderr.includes('PAYMENTS_KEY'))
    throw new Error(`the store started without its key: ${untold.stderr}`);
  put('untold', untold.stderr);
  // The same screens, asking for an address that is not there and a field that a bike has not.
  const cycles = app('bikes');
  const swap = (name, a, b) => {
    const was = read(join(cycles, name));
    if (!was.includes(a)) throw new Error(`${name} has no ${a}`);
    writeFileSync(join(cycles, name), was.replace(a, b));
    const { stderr } = spawnSync(BS, ['check', 'shop.ui.bs'], { cwd: cycles, encoding: 'utf8' });
    writeFileSync(join(cycles, name), was);
    if (!stderr) throw new Error(`${name} is not held to the routes`);
    return stderr.trim();
  };
  put('unasked', `${swap('api.ui.bs', '"/orders"', '"/order"')}\n\n${swap('bike.ui.bs', 'bike.price', 'bike.cost')}\n`);

  // Conduit. Its picture, `public/conduit.png`, is of its own `--picture` too.
  const conduit = (name, sample, start, end) => {
    const all = read(join(ROOT, 'examples/conduit', name)).split('\n');
    const a = all.findIndex((x) => x.trim().startsWith(start));
    const b = all.findIndex((x, i) => i > a && x === end);
    if (a < 0 || b < a) throw new Error(`${name} has no ${start}`);
    const indent = all[a].search(/\S/);
    put(
      sample,
      `${a + 1}\n${all
        .slice(a, b + 1)
        .map((x) => x.slice(indent))
        .join('\n')}\n`,
    );
  };
  conduit('api/people.route.bs', 'login', 'post "/users/login"', '  }');
  // What all of it has in common, and the calls about one article, each without what is done in it.
  const shared = read(join(ROOT, 'examples/conduit/api/auth.route.bs'))
    .split('\n')
    .find((x) => x.startsWith('base '));
  const about = read(join(ROOT, 'examples/conduit/api/articles.route.bs')).split('\n');
  const one = about.findIndex((x) => x.startsWith('api "/articles/{slug}"'));
  if (!shared || one < 0) throw new Error('conduit has no calls about one article');
  const heads = [];
  for (let i = one; i <= about.indexOf('}', one); i += 1) {
    const [indent, word] = /^( *)(\S*)/.exec(about[i]).slice(1);
    if (!about[i]) continue;
    const long = /^(get|post|put|patch|delete)$/.test(word) && about[i].endsWith('{');
    heads.push(long ? `${about[i]} … }` : about[i]);
    if (long) i = about.indexOf(`${indent}}`, i);
  }
  put('nested', `1\n${[shared, '', ...heads].join('\n')}\n`);
  conduit('screens/people.ui.bs', 'cases', 'fn notice_text(', '}');
  conduit('api/articles.model.bs', 'published', 'query published(', '}');
  conduit('api/articles.model.bs', 'listed', 'query articles(', '}');

  // Spoke, all of it, in the order it is understood in. Its pictures are of the bench with the server of `test/spoke.test.mjs` behind it.
  const SPOKE = [
    [
      'kept',
      'What it keeps',
      'Tables, and a function for each thing that is asked or done. A change is all or nothing.',
      [['shop.model.bs', 'A query answers with a type of its own, and `...` takes over what another has.']],
    ],
    [
      'decided',
      'What it decides',
      'Rules are read from the top, and say why. The page, the API and other rules ask them as any function.',
      [['price.rules.bs', 'A table with a column for each question, the first line that holds, and a sum of all that do.']],
    ],
    [
      'pages',
      'What people see',
      'Each address says who may use it, what it asks and what it shows. A form that is not right comes back as it was typed.',
      [
        ['auth.route.bs', 'Who anybody is. Every other file of routes imports this one.'],
        ['front.route.bs', 'The pages and forms.'],
        ['shop.html.bs', 'Their HTML. A component takes what it draws, and has nothing else.'],
        ['shop.style.bs', 'What that looks like: CSS, with names for what is said more than once.'],
      ],
    ],
    [
      'calls',
      'What programs ask',
      'The bench asks these, with a key, and so may anybody’s program.',
      [['api.route.bs', 'What is said of `/jobs/{id}` holds for each call in it.']],
    ],
    [
      'alone',
      'What happens by itself',
      'A flow starts where something arrives, or by the clock, and takes a step for each arrow.',
      [
        ['background.flow.bs', 'Tried again when it fails, and set aside with the reason when it goes on failing.'],
        ['services.resource.bs', 'What others do for the shop, as functions with types.'],
        ['shop.config.bs', 'What is another where it runs. Without its `secret` the app does not start.'],
      ],
    ],
    [
      'own',
      'A language of its own',
      'Letters were all the same flow, so the shop made up a word for them. It is held to the same types as the rest.',
      [
        ['letter.lang.bs', 'What a `letter` looks like, and the flow it stands for.'],
        ['ready.letter.bs', 'One letter. Say `job.rider.nam` in it, and this line is where you hear of it.'],
      ],
    ],
    [
      'bench',
      'The bench',
      'A window of its own, or a canvas on a page, drawn by RaktUI. It asks the API above, and the routes there give it its types.',
      [
        ['bench/bench.ui.bs', 'A board whose cards are dragged, a table with a search and a chart, and a drawer for one bike.'],
        ['bench/bench.config.bs', 'Where the shop is, and the key it gave.'],
      ],
    ],
  ];
  const spokes = SPOKE.flatMap(([, , , files]) => files.map(([name]) => name));
  const there = ['', 'bench'].flatMap((x) =>
    readdirSync(join(ROOT, 'examples/spoke', x))
      .filter((y) => y.endsWith('.bs'))
      .map((y) => join(x, y)),
  );
  if (there.toSorted().join() !== spokes.toSorted().join()) throw new Error(`the page of Spoke has ${spokes}, and there is ${there}`);
  put(
    'spoke',
    SPOKE.flatMap(([id, title, about, files]) => [`${id}\t${title}\t${about}`, ...files.map((x) => `\t${x.join('\t')}`)]).join('\n'),
  );
  let long = 0;
  for (const name of spokes) {
    const text = read(join(ROOT, 'examples/spoke', name));
    long += text.trimEnd().split('\n').length;
    put(`spoke.${name.replace('/', '.')}.txt`, text);
  }
  put('spoke.lines', String(long));

  // What `bench/api.mjs` measured last, ours beside Node's.
  const took = JSON.parse(read(join(ROOT, 'bench/result.json')));
  // Rounded up, since it is what they waited at most.
  const within = (text) => ((n) => `${n < 10 ? Math.ceil(n * 10) / 10 : Math.ceil(n)} ms`)(parseFloat(text));
  const shown = (x) => (x ? [x['a second'].toLocaleString('en-US'), within(x['99 of 100'])] : ['', '']);
  const speeds = took.filter((x) => !/Node|bare/.test(x.what));
  put('speed', speeds.map((x) => [x.what, ...shown(x), ...shown(took.find((y) => y.what === `${x.what}, Node`))].join('\t')).join('\n'));

  // One line of a language somebody made up, at each step on its way to Blood, as `bs` has it there.
  {
    const words = join(work, 'words');
    cpSync(join(ROOT, 'examples/words'), words, { recursive: true });
    const bs = (...args) => execFileSync(BS, args, { cwd: words, encoding: 'utf8' });
    const its = (text, what) => {
      const all = text.split('\n');
      const at = all.findIndex((x) => x.includes(what));
      if (at < 0) throw new Error(`the hotel's language has no ${what}`);
      return [at + 1, all[at].trim()];
    };
    const [line, wrote] = its(read(join(words, 'tonight.door.bs')), 'Count Nigel');
    const [ruled, rule] = its(read(join(words, 'door.lang.bs')), 'line guest');
    const [said, says] = its(read(join(words, 'door.lang.bs')), 'write guest');
    const { at: _, ...node } = JSON.parse(bs('tree', 'door.lang.bs', 'tonight.door.bs'))[0].body[0];
    const known = bs('expand', 'tonight.door.bs').match(/item "Count Nigel".*/)[0];
    writeFileSync(join(words, 'late.door.bs'), read(join(words, 'tonight.door.bs')).replace('is 611', 'is "very old"'));
    const { stdout, stderr } = spawnSync(BS, ['check', 'late.door.bs'], { cwd: words, encoding: 'utf8' });
    const wrong = (stdout + stderr).split('\n')[0].replace('late.door', 'tonight.door');
    if (!/^tonight\.door\.bs:\d+:\d+: expected int for `age`, and this is text/.test(wrong))
      throw new Error(`an age that is nothing is ${wrong}`);
    rmSync(join(words, 'late.door.bs'));
    writeFileSync(join(words, 'package.blood'), 'Package { name: "hotel" entry: "app.main" }\n');
    // It writes the Blood, and then says that RaktUI is not here to draw with, which nothing below needs.
    spawnSync(BS, ['gen'], { cwd: words });
    const [stands, blood] = its(read(join(words, 'gen/tonight.door.blood')), 'Count Nigel');
    if (stands !== line) throw new Error(`line ${line} of the hotel's file is line ${stands} of its Blood`);
    put('how.wrote', `${line}\n${wrote}`);
    put('how.rule', `${ruled}\n${rule}`);
    put(
      'how.tree',
      `1\n${JSON.stringify(node, null, 1)
        .replace(/\{\s*"is": "value",\s*"value": ("[^"]*"|\d+)\s*\}/g, '$1')
        .replace(/\n\s*/g, ' ')}`,
    );
    put('how.says', `${said}\n${says}`);
    put('how.known', `1\n${known}`);
    put('how.wrong', wrong);
    put('how.written', `${stands}\n${blood.slice(blood.indexOf('raktui.Item'), blood.lastIndexOf('})') + 1)}`);
  }

  put('contact.form', read(join(ROOT, 'examples/desk/contact.form.bs')));
  put('form.lang', read(join(ROOT, 'examples/desk/form.lang.bs')));
  const patch = read(join(ROOT, 'direct/blood.patch')).split('\n');
  const from = patch.indexOf('+    if scripted {');
  put(
    'hook',
    `${patch
      .slice(from, from + 11)
      .map((x) => x.slice(5))
      .join('\n')}\n`,
  );

  // The sheet: its files, the paragraph on values, and its two tables.
  const [, first, last] = read(join(ROOT, 'CHEATSHEET.md')).match(/^([\s\S]*)\*\*Values\.\*\*([\s\S]*)$/);
  const files = [...first.matchAll(/```\n\/\/ (\S+) : (.*)\n([\s\S]*?)```/g)];
  if (files.length !== 11) throw new Error(`the sheet has ${files.length} files`);
  put('sheet.files', files.map(([, name, about]) => `${name}\t${about[0].toUpperCase()}${about.slice(1)}`).join('\n'));
  files.forEach(([, , , text], i) => put(`sheet${i}`, text));
  const [values, ...tables] = last.split(/\n\| \| \|\n\|---\|---\|\n/);
  const rows = (text) =>
    [...text.matchAll(/^\| (.*?) \| (.*) \|$/gm)]
      .map(([, of, is]) => `${of}\t${is}`.replaceAll('\\|', '|').replaceAll('` `', '`\u2003`'))
      .join('\n');
  put('sheet.values', values.replace(/\s+/g, ' ').trim());
  put('sheet.words', rows(tables[0]));
  put('sheet.wrong', rows(tables[1]));

  // The docs, in the order one would read them.
  const ORDER = [
    'README',
    'start',
    'html',
    'style',
    'design',
    'model',
    'route',
    'flow',
    'rules',
    'resource',
    'config',
    'ui',
    'app',
    'own',
    'values',
    'scripts',
  ];
  const docs = pages(ORDER.map((name) => [`${name}.md`, read(join(ROOT, 'docs', `${name}.md`))]));
  const more = readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md') && !ORDER.includes(f.slice(0, -3)));
  if (more.length > 0) throw new Error(`the site does not list ${more}`);
  for (const doc of docs) put(`docs.${doc.at || 'index'}`, JSON.stringify(doc));

  // The program is built, then told its own size.
  put('size', '0');
  execFileSync(BS, ['build', '--release', '-o', 'gen/site'], { cwd: HERE, stdio: ['ignore', 'inherit', 'inherit'] });
  put('size', `${(statSync(join(HERE, 'gen/site')).size / 1e6).toFixed(1)} MB`);
  const www = join(HERE, 'www');
  rmSync(www, { recursive: true, force: true });
  cpSync(join(HERE, 'public'), www, { recursive: true });
  for (const [page, file] of [
    ['home', 'index.html'],
    ['tour', 'tour.html'],
    ['bloodwork', 'bloodwork.html'],
    ['sheet', 'sheet.html'],
    ['spoke', 'spoke.html'],
  ])
    writeFileSync(join(www, file), execFileSync(join(HERE, 'gen/site'), [page], { cwd: HERE, encoding: 'utf8' }));
  mkdirSync(join(www, 'docs'));
  for (const name of docs.map((d) => d.at || 'index')) {
    const drawn = execFileSync(join(HERE, 'gen/site'), ['docs', name], { cwd: HERE, encoding: 'utf8' });
    // Cloudflare writes `[email protected]` over whatever looks like an address, a sample's `photos=@front.jpg` as well. Not over this.
    writeFileSync(join(www, 'docs', `${name}.html`), drawn.replaceAll(/@(?=\w)/g, '&#64;'));
  }

  // A browser keeps what it has for hours, whatever it is told here: Cloudflare says so on the way. So what is changed goes by another
  // name, and a new page never meets an old script. The hotel's files ask for each other, and have a folder of that name together.
  const tagOf = (...paths) => {
    const all = createHash('sha256');
    for (const path of paths) all.update(readFileSync(path));
    return all.digest('hex').slice(0, 8);
  };
  const live = readdirSync(join(www, 'live'), { recursive: true, withFileTypes: true })
    .filter((x) => x.isFile())
    .map((x) => join(x.parentPath, x.name))
    .toSorted();
  const folder = `live-${tagOf(...live)}`;
  renameSync(join(www, 'live'), join(www, folder));
  writeFileSync(
    join(www, 'site.js'),
    read(join(www, 'site.js')).replaceAll(/(?<=')(\.\/)?live\//g, (x) => x.replace('live', folder)),
  );
  for (const file of [...readdirSync(www), ...readdirSync(join(www, 'docs')).map((x) => `docs/${x}`)].filter((x) => x.endsWith('.html')))
    writeFileSync(
      join(www, file),
      read(join(www, file)).replaceAll(
        /(?<==")(https:\/\/bloodscript\.dev\/|\.\.\/)?([\w-]+\.(?:css|js|png|webp|svg|mp4))(?=")/g,
        (all, _, name) => (existsSync(join(www, name)) ? `${all}?v=${tagOf(join(www, name))}` : all),
      ),
    );
} finally {
  rmSync(work, { recursive: true, force: true });
}
