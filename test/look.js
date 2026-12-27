/* Screenshots of the garage, engine bay, tuning and dyno. node test/look.js <dir> [width height carId] */
const { chromium } = require('playwright');
const serve = require('./serve');
const [out, W = '844', H = '390', carId = 'supra'] = process.argv.slice(2);

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.page');
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const click = (sel) => page.click(sel);
  const nav = (id) => click(`.rail [data-act=nav][data-id=${id}]`);

  await page.evaluate(() => localStorage.setItem('redline-save-v1', JSON.stringify({ ts: Date.now(), cash: 9000000, cars: [], beaten: [] })));
  await page.reload(); await page.waitForSelector('.page');
  await click(`[data-act=view][data-id=${carId}]`);
  await click('[data-act=buycar]');
  await wait(1200); await shot('g1-garage');
  await nav('build'); await wait(700); await shot('g2-bay');
  await click('[data-act=tab][data-id=turbo]');
  await click('[data-act=part][data-id=turbo][data-n="4"]');
  await wait(330); await shot('g3-fitting');
  await wait(500); await shot('g4-callout');
  await wait(1500); await shot('g5-fitted');
  await nav('tune'); await wait(600);
  const rev = await page.locator('#rev-hold').boundingBox();
  await page.mouse.move(rev.x + rev.width / 2, rev.y + rev.height / 2);
  await page.mouse.down(); await wait(900); await shot('g6-tune-rev'); await page.mouse.up();
  await nav('dyno'); await wait(900); await shot('g7-dyno-idle');
  const gas = await page.locator('#dyno-gas').boundingBox();
  await page.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2);
  await page.mouse.down(); await wait(3500); await shot('g8-dyno-pull');
  await wait(4200); await shot('g9-dyno-done'); await page.mouse.up();
  await wait(900);
  console.log('hp', await page.textContent('#d-peak'));
  await nav('garage'); await wait(900); await shot('g10-garage-after');
  console.log('errors:', errors.length ? errors.slice(0, 12) : 'none');
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
