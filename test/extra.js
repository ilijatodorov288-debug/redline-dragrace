/* Screenshots of the credits, chassis and swap tabs, and the body-kit options. node test/extra.js <dir> */
const { chromium } = require('playwright');
const serve = require('./serve');
const out = process.argv[2];

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  await page.goto(url);
  await page.waitForSelector('.page');
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const click = (sel) => page.click(sel);
  const nav = (id) => click(`.rail [data-act=nav][data-id=${id}]`);
  await page.evaluate(() => localStorage.setItem('redline-save-v1', JSON.stringify({ ts: Date.now(), cash: 9000000, cars: [], beaten: [] })));
  await page.reload(); await page.waitForSelector('.page');
  await click('[data-act=view][data-id=evo]');
  await click('[data-act=buycar]');
  await click('[data-act=settings]');
  await click('[data-act=credits]'); await wait(300); await shot('e1-credits');
  await click('.dialog .btn.primary');
  await nav('build');
  await click('[data-act=tab][data-id=tires]'); await wait(400); await shot('e2-chassis');
  await click('[data-act=tab][data-id=swap]'); await wait(300); await click('[data-act=swap][data-id=hellcat]'); await wait(2600); await shot('e3-swap');
  await nav('paint');
  await click('[data-act=styletab][data-id=aero]'); await wait(300);
  for (const [key, n] of [['widebody', 1], ['front', 2], ['hood', 1], ['wing', 3]]) {
    await click(`[data-act=look][data-id=${key}][data-n="${n}"]`);
    await wait(150);
    await click('[data-act=buylook]');
  }
  await wait(500); await shot('e4-aero');
  await click('[data-act=styletab][data-id=wheels]'); await wait(300);
  await click('[data-act=look][data-id=wheel][data-n="10"]'); await wait(400); await shot('e5-wheels');
  await click('[data-act=buylook]');
  await nav('garage'); await wait(900); await shot('e6-garage-kit');
  await page.reload(); await page.waitForSelector('.page'); await wait(300);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('redline-save-v1')).cars[0].build);
  console.log('kept after reload:', kept.widebody, kept.front, kept.hood, kept.wheel);
  console.log('errors:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
