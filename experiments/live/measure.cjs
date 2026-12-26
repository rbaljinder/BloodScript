/** The page against the same one in React and by hand: `node measure.cjs http://localhost:18300`, with `twins/` built into `gen/`. */
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { brotliCompressSync } = require('node:zlib');
const { chromium } = require('playwright');

const site = process.argv[2];
const file = (name) => readFileSync(join(__dirname, name));
const median = (all) => [...all].sort((a, b) => a - b)[all.length >> 1];

(async () => {
  const { draw } = require('./gen/react.server.cjs');
  const pages = new Map();
  const served = new Map([
    ['/assets/live.js', file('gen/live.min.js')],
    ['/assets/shop.wasm', file('public/shop.wasm')],
    ['/assets/site.css', file('public/site.css')],
    ['/react.js', file('gen/react.js')],
    ['/plain.js', file('gen/plain.js')],
  ]);
  for (const many of [40, 200, 1000]) {
    const live = await (await fetch(`${site}/?many=${many}`)).text();
    const data = /<script type="application\/json">(.*?)<\/script>/.exec(live)[1];
    const drawn = draw(JSON.parse(data).bikes);
    const twin = (js) =>
      live.replace(/<body>.*<\/body>/s, () => `<body><div id="root">${drawn}</div><script type="application/json">${data}</script><script type="module" src="${js}"></script></body>`);
    served.set(`/blood/${many}`, Buffer.from(live));
    served.set(`/react/${many}`, Buffer.from(twin('/react.js')));
    served.set(`/plain/${many}`, Buffer.from(twin('/plain.js')));
  }
  for (const [at, body] of served) served.set(at, brotliCompressSync(body));
  const type = (at) => (at.endsWith('.js') ? 'text/javascript' : at.endsWith('.wasm') ? 'application/wasm' : at.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8');
  const server = createServer((q, r) => {
    const body = served.get(q.url);
    r.writeHead(body ? 200 : 404, { 'content-type': type(q.url), 'content-encoding': body ? 'br' : 'identity', 'cache-control': 'no-store' });
    r.end(body);
  }).listen(0);
  const at = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();

  console.log('sent, compressed, in KB:');
  for (const [name, files] of [
    ['blood', ['/assets/live.js', '/assets/shop.wasm']],
    ['react', ['/react.js']],
    ['plain', ['/plain.js']],
  ]) {
    const kb = (x) => (served.get(x).length / 1000).toFixed(1);
    console.log(`  ${name}: program ${files.map(kb).join(' + ')}, page of 40 ${kb(`/${name}/40`)}, of 1000 ${kb(`/${name}/1000`)}`);
  }

  // One after another, so that none is measured while another works.
  const rows = [];
  for (const many of [40, 200, 1000]) {
    for (const name of ['blood', 'react', 'plain']) {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(`${at}/${name}/${many}`);
      await page.waitForSelector('[data-ready]', { state: 'attached' });
      const took = await page.evaluate(async () => {
        const find = document.querySelector('input[type=search]');
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const pause = () => new Promise((r) => setTimeout(r, 0));
        const time = async (what) => {
          const from = performance.now();
          what();
          await null;
          document.body.offsetHeight;
          const all = performance.now() - from;
          await pause();
          return all;
        };
        const typed = [];
        const added = [];
        for (let i = 0; i < 12; i += 1) {
          for (const x of ['s', 'sw', 'swi', 'sw', 's', '']) {
            typed.push(await time(() => (set.call(find, x), find.dispatchEvent(new Event('input', { bubbles: true })))));
          }
          const add = [...document.querySelectorAll('.bikes button:not(:disabled)')][i];
          added.push(await time(() => add.click()));
        }
        return { typed: typed.slice(12), added: added.slice(2) };
      });
      rows.push([many, name, median(took.typed), median(took.added)]);
      await page.close();
    }
  }
  console.log('\nms from a key or a click to the page laid out, on a machine four times slower than this one:');
  for (const [many, name, typed, added] of rows) console.log(`  ${String(many).padStart(4)} bikes  ${name}  key ${typed.toFixed(1)}  add ${added.toFixed(1)}`);

  console.log('\nms until it answers, on a slow phone network (1.6 Mbit/s, 150 ms there and back), four times slower:');
  for (const name of ['blood', 'react', 'plain']) {
    const all = [];
    for (let i = 0; i < 3; i += 1) {
      const page = await browser.newPage();
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(`${at}/${name}/40`, { waitUntil: 'commit' });
      await page.waitForSelector('[data-ready]', { state: 'attached' });
      all.push(
        await page.evaluate(() => [performance.now(), performance.getEntriesByType('paint').find((x) => x.name === 'first-contentful-paint').startTime]),
      );
      await page.close();
    }
    console.log(`  ${name}  seen ${median(all.map((x) => x[1])).toFixed(0)}  answers ${median(all.map((x) => x[0])).toFixed(0)}`);
  }
  await browser.close();
  server.close();
})();
