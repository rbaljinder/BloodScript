/**
 * What the blood bank answers to each who asks, and the pictures of it and of the other apps that Rakt serves.
 * Each is running already, with the accounts that `app.mjs --serve` makes:
 *
 *   APP_PASSWORD=… node site/bank.mjs bloodbank=http://127.0.0.1:4871 deals=http://127.0.0.1:4872 …
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const at = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')));
const password = process.env.APP_PASSWORD;
const sign = async (url, who) => {
  const r = await fetch(`${url}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `${who}@example.com`, password }),
  });
  return r.headers.getSetCookie()[0].split(';')[0];
};

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const PICTURES = [
  ['bloodbank', 'nurse', '/', 'bank-fridge', 1000, 600],
  ['bloodbank', 'doctor', '/bags/3', 'bank-bag', 1000, 430],
  ['deals', 'manager', '/', 'deals', 1280, 800],
  ['carlot', 'seller', '/cars/1', 'carlot', 1280, 800],
  ['helpdesk', 'lead', '/tickets', 'helpdesk', 1280, 800],
];
for (const [app, who, path, name, width, height] of PICTURES) {
  if (!at[app]) continue;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark' });
  const [key, value] = (await sign(at[app], who)).split(/=(.*)/s);
  await context.addCookies([{ name: key, value, url: at[app] }]);
  const page = await context.newPage();
  await page.goto(at[app] + path);
  await page.waitForTimeout(2500);
  writeFileSync(join(HERE, 'public', `${name}.png`), await page.screenshot());
  await context.close();
}
await browser.close();

if (at.bloodbank) {
  const url = at.bloodbank;
  const VISITS = [
    ['Nurse', 'Takes it, tests it, puts it away. Using it is not a nurse’s to do'],
    ['Doctor', 'May use what is safe, and never learns whose it was'],
    ['Nobody', 'Somebody off the street, with no account'],
  ];
  const visits = [];
  for (const [who, about] of VISITS) {
    const cookie = who === 'Nobody' ? '' : await sign(url, who.toLowerCase());
    const answers = [];
    for (const [method, path, body] of [
      ['GET', '/api/v1/bags/3'],
      ['GET', '/api/v1/bags/11'],
      ['PATCH', '/api/v1/bags/3', { taken_on: '2026-11-26' }],
      ['POST', '/api/v1/bags/3/use', { patient: 'Ward 4' }],
      ['POST', '/api/v1/bags/3/use', { patient: 'Ward 4' }],
    ]) {
      // Asked twice only where it was done once.
      if (answers.length === 4 && answers[3][3] !== '200') break;
      const r = await fetch(url + path, {
        method,
        headers: { cookie, ...(body && { 'content-type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
      answers.push([method, path, body ? JSON.stringify(body) : '', String(r.status), (await r.text()).trim()]);
    }
    visits.push({ who, about, answers });
  }
  writeFileSync(join(HERE, 'bank.json'), `${JSON.stringify(visits, null, 2)}\n`);
}
