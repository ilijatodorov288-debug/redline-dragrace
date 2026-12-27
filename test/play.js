/* Full playthrough on a simulated landscape phone. node test/play.js <screenshot dir> */
const { chromium } = require('playwright');
const serve = require('./serve');
const out = process.argv[2];

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.page');
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const click = (sel) => page.click(sel);
  const nav = (id) => click(`.rail [data-act=nav][data-id=${id}]`);
  const wait = (ms) => page.waitForTimeout(ms);

  await wait(400); await shot('01-dealer');
  await click('[data-act=buycar][data-id=silvia]');
  await wait(400); await shot('02-garage');
  await click('[data-act=rev]'); await wait(2100); await shot('03-rev');
  await click('[data-act=settings]'); await wait(300); await shot('04-settings');
  await click('.dialog .btn.primary');
  await nav('build'); await wait(400); await shot('05-upgrade');
  await click('[data-act=tab][data-id=intake]');
  await click('[data-act=part][data-id=intake][data-n="1"]');
  await click('[data-act=tab][data-id=swap]'); await wait(400); await shot('06-swap');
  await nav('tune'); await click('[data-act=tune][data-id=boost][data-n="0.05"]'); await wait(400); await shot('07-tune');
  await nav('paint'); await wait(400); await shot('08-style');
  await click('[data-act=look][data-id=paint][data-n="1"]'); await wait(200);
  await click('[data-act=buylook]');
  await click('[data-act=styletab][data-id=wheels]'); await wait(300);
  await click('[data-act=look][data-id=wheel][data-n="5"]'); await wait(300); await shot('09-wheels-try');
  await click('[data-act=buylook]');
  await click('[data-act=styletab][data-id=vinyl]');
  await click('[data-act=look][data-id=decal][data-n="2"]'); await click('[data-act=buylook]');
  await click('[data-act=styletab][data-id=lights]');
  await click('[data-act=look][data-id=glow][data-n="1"]'); await click('[data-act=buylook]');
  await wait(400); await shot('10-style-done');
  await nav('race'); await wait(500); await shot('11-race');
  await click('[data-act=challenge][data-id=r1]');
  await page.keyboard.down('ArrowDown');
  await wait(300);
  await page.keyboard.down('ArrowUp');
  await wait(600);
  await shot('12-staged');
  await wait(1700);
  await page.keyboard.up('ArrowDown');
  await wait(900); await shot('13-launch');
  await wait(2600); await shot('14-drag');
  await page.waitForSelector('.verdict', { timeout: 40000 });
  await wait(600); await shot('15-result');
  console.log((await page.textContent('.sheet')).replace(/\s+/g, ' '));

  const toRace = async () => { await click('.sheet [data-act=nav]'); await nav('race'); };
  await toRace();
  for (const [i, loc] of ['alpine', 'sunset', 'city'].entries()) {
    await click('[data-act=kind][data-id=highway]');
    await click(`[data-act=loc][data-id=${loc}]`);
    await click('[data-act=challenge][data-id=r1]');
    await wait(2000);
    await page.keyboard.down('ArrowUp');
    await wait(1800 + i * 700);
    await shot(`16-highway-${loc}`);
    await page.keyboard.up('ArrowUp');
    await click('#btn-quit');
    await page.waitForSelector('.p-race');
  }
  await click('[data-act=kind][data-id=cruise]');
  await wait(300); await shot('17-cruise-menu');
  await click('[data-act=cruise]');
  await wait(2000);
  await page.keyboard.down('ArrowUp');
  await wait(4000);
  await shot('18-cruise');

  // Upright phone: the stage turns a quarter.
  await page.keyboard.up('ArrowUp');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForSelector('.page');
  await wait(400); await shot('19-portrait');
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
