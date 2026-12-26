/** Uses the page as somebody would: `node check.cjs http://localhost:18300`. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const site = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const open = async (options = {}, before) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, ...options });
    page.on('pageerror', (e) => assert.fail(e));
    if (before) await before(page);
    await page.goto(site);
    return page;
  };
  const ready = (page) => page.waitForSelector('[data-ready]', { state: 'attached' });
  const text = (page, of) => page.locator(of).innerText();

  await Promise.all([
    (async () => {
      const page = await open();
      await ready(page);
      const find = page.locator('input[type=search]');
      await find.evaluate((x) => (window.kept = [x, document.querySelector('[data-key="3"]')]));
      await find.click();
      await page.keyboard.type('hron');
      assert.equal(await text(page, '.many'), '0 of 40');
      // In the middle of the word: the cursor stays where it was, and the field is the same one.
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.type('e');
      assert.deepEqual(await find.evaluate((x) => [x.value, x.selectionStart, document.activeElement === x, x === window.kept[0]]), ['heron', 2, true, true]);
      assert.equal(await text(page, '.many'), '4 of 40');
      await page.keyboard.press('Control+z');
      assert.equal(await find.inputValue(), await find.evaluate((x) => x.getAttribute('value')));
      await find.fill('SÄGE');
      assert.equal(await text(page, '.many'), '4 of 40');
      await find.fill('<b>&');
      assert.equal(await text(page, '.bikes'), 'No bike is called “<b>&”.');
      await find.fill('');
      assert.equal(await page.locator('.bikes li').count(), 40);
      console.log('typing, the cursor, the focus, capitals, and what is typed as it is');
    })(),
    (async () => {
      const page = await open();
      await ready(page);
      const add = (id) => page.locator(`[data-key="${id}"] button`, { hasText: 'Add' });
      await page.evaluate(() => scrollTo(0, 500));
      const at = await page.evaluate(() => scrollY);
      await add(3).evaluate((x) => x.focus({ preventScroll: true }));
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      assert.ok(await add(3).evaluate((x) => x === document.activeElement));
      assert.equal(await page.evaluate(() => scrollY), at);
      assert.equal(await text(page, 'aside b'), '2');
      assert.ok(await page.getByLabel('One more').isDisabled());
      await add(5).click();
      assert.equal(await page.locator('aside p').count(), 2);
      assert.deepEqual(await page.locator('aside input').evaluateAll((all) => all.map((x) => x.value)), ['3x2', '5x1']);
      await page.locator('aside p').first().getByLabel('One less').click();
      await page.locator('aside p').first().getByLabel('One less').click();
      assert.equal(await page.locator('aside p').count(), 1);
      await page.getByLabel('In stock').check();
      assert.equal(await text(page, '.many'), '33 of 40');
      const [sent] = await Promise.all([page.waitForRequest((r) => r.method() === 'POST'), page.getByText('Order').click()]);
      assert.equal(sent.postData(), 'bike=5x1');
      console.log('the basket, by mouse and by keyboard, and what is sent');
    })(),
    (async () => {
      let go;
      const held = new Promise((r) => (go = r));
      const page = await open({}, (p) => p.route('**/shop.wasm', async (r) => (await held, r.continue())));
      const find = page.locator('input[type=search]');
      await find.click();
      await page.keyboard.type('swift');
      await page.locator('[data-key="2"] button').click();
      assert.equal(await page.locator('.bikes li').count(), 40);
      go();
      await ready(page);
      assert.equal(await text(page, '.many'), '4 of 40');
      assert.equal(await text(page, 'aside b'), '1');
      console.log('what is done before the program is there is done once it is');
    })(),
    (async () => {
      const page = await open({ javaScriptEnabled: false });
      assert.equal(await page.locator('.bikes li').count(), 40);
      console.log('without JavaScript the page is there');
    })(),
    (async () => {
      const page = await open();
      await ready(page);
      await page.locator('input[type=search]').click();
      const cdp = await page.context().newCDPSession(page);
      for (const x of ['h', 'he', 'her']) await cdp.send('Input.imeSetComposition', { text: x, selectionStart: x.length, selectionEnd: x.length });
      await cdp.send('Input.insertText', { text: 'heron' });
      assert.equal(await page.locator('input[type=search]').inputValue(), 'heron');
      assert.equal(await text(page, '.many'), '4 of 40');
      console.log('a word that is composed, as in Japanese or with an accent');
    })(),
  ]);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
