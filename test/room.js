/* The engine room, the tuning switches and the clutch box on a phone. node test/room.js [screenshot dir] */
const { chromium } = require('playwright');
const serve = require('./serve');
const out = process.argv[2];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const car = (uid, carId, engineId, parts, tune) => ({
  uid, blown: false, owned: {}, engines: [engineId], engineParts: {}, looks: [], dyno: {},
  build: { carId, engineId, parts: parts || {}, tune: tune || {}, paint: '#c8102e', rim: '', finish: 'gloss', wing: -1, glow: '' },
});
const SAVE = {
  v: 2, ts: 5, tut: 'done', cash: 60000, xp: 0, current: 'a', beaten: [], pinks: [], units: 'kmh', box: 'auto', volume: 0.8, scene: 'strip', best: {}, cruiseBest: 0,
  cars: [car('a', 'silvia', 'sr20', { ecu: 2, turbo: 2, fuel: 3, pistons: 3, rods: 3, exhaust: 2, nitrous: 2 }, { pops: 2, als: true }), car('b', 'viper', 's85', {}, {})],
};

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: out ? 2 : 1, hasTouch: true });
  await page.addInitScript((save) => { if (!localStorage.getItem('redline-save-v1')) localStorage.setItem('redline-save-v1', JSON.stringify(save)); }, SAVE);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.page');
  const shot = (n) => (out ? page.screenshot({ path: `${out}/${n}.png` }) : null);
  const wait = (ms) => page.waitForTimeout(ms);
  const nav = (id) => page.click(`.rail [data-act=nav][data-id=${id}]`);
  const text = (sel) => page.textContent(sel);
  const num = async (sel) => parseFloat(await text(sel));
  const hold = async (key, ms) => { await page.keyboard.down(key); await wait(ms); };
  // Touch-style press on a pedal or button.
  const press = async (sel) => { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); };
  const tapAt = async (sel, fx, fy) => { const b = await page.locator(sel).boundingBox(); await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); };

  // ---------- engine room ----------
  await nav('bench');
  await wait(1800);
  await shot('r01-room-idle');
  ok(await num('.c-reads #b-health') === 100 && (await page.getAttribute('#b-tach', 'data-gear')) === 'N', 'engine room opens in neutral with the engine healthy');
  await hold('ArrowUp', 1500); // revs climb at a real engine's pace
  const revving = await num('#b-hp');
  await shot('r02-rev');
  ok(revving > 100, 'the engine starts by itself and throttle makes power (' + revving + ' hp)');
  await page.keyboard.up('ArrowUp');
  await wait(600);
  await shot('r03-lift');
  await page.keyboard.press('x');
  await hold('ArrowUp', 2500);
  const speed = await num('#b-spd');
  ok((await page.getAttribute('#b-tach', 'data-gear')) === '1' && speed > 20, 'shift up takes first and drives (' + speed + ' km/h)');
  await page.keyboard.up('ArrowUp');
  await hold('ArrowDown', 3500);
  await page.keyboard.up('ArrowDown');
  ok(await num('#b-spd') === 0, 'brake stops it');
  await page.keyboard.press('z');
  await wait(200);
  ok((await page.getAttribute('#b-tach', 'data-gear')) === 'N', 'shift down goes back to neutral');

  // The other engine.
  await nav('garage');
  await page.click('[data-act=cars]');
  await page.click('.thumb[data-id=b]');
  await nav('bench');
  await wait(1500);
  await hold('ArrowUp', 500);
  const tq = await num('#b-tq');
  await shot('r04-v10');
  await page.keyboard.up('ArrowUp');
  ok(tq > 100, 'the V10 runs too (' + tq + ' Nm)');

  // ---------- tuning switches ----------
  await nav('tune');
  await page.click('[data-act=tunetab][data-id=launch]');
  await wait(300);
  await shot('r11-tune-locked');
  ok(await page.locator('.tune.flag em').count() === 2, 'locked options say what they need');
  ok((await text('.tune.flag:nth-child(3) em')).trim() === 'Needs a turbo', 'anti-lag asks for a turbo on an engine without one');
  await nav('garage');
  await page.click('[data-act=cars]');
  await page.click('.thumb[data-id=a]');
  await nav('tune');
  await page.click('[data-act=tunetab][data-id=launch]');
  await page.click('[data-act=flag][data-id=als][data-n="0"]');
  await page.click('[data-act=tunetab][data-id=pops]');
  await page.click('[data-act=flag][data-id=pops][data-n="1"]');
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('redline-save-v1')));
  ok(saved.cars[0].build.tune.pops === 1 && saved.cars[0].build.tune.als === false, 'switches save with the car');
  await press('#rev-hold');
  await wait(900);
  await shot('r12-tune-rev');
  await page.mouse.up();
  await wait(200);
  await shot('r13-tune-pops');

  // ---------- race with the clutch ----------
  await nav('race');
  await page.click('[data-act=practice]');
  await wait(300);
  while ((await text('#btn-box')).trim() !== 'Clutch') await page.click('#btn-box', { force: true });
  ok((await text('#btn-box')).trim() === 'Clutch' && await page.locator('#race-lever').isVisible(), 'race switches to the clutch box');
  await hold('c', 150);
  await page.keyboard.press('x');
  await hold('ArrowUp', 700);
  await shot('r14-race-staged');
  await wait(1600);
  await page.keyboard.up('c');
  await wait(900);
  await shot('r15-race-launch');
  const state = () => page.evaluate(() => { const r = G.RACE.state; return r && { v: r.me.v.v, gear: r.me.v.gear, foul: r.foul, stalled: r.me.v.stalled }; });
  let s = await state();
  ok(s && !s.foul && !s.stalled && s.v > 3, 'clutch launch goes (' + JSON.stringify(s) + ')');
  for (let g = 2; g <= 4; g++) {
    await wait(1700);
    await page.keyboard.up('ArrowUp');
    await hold('c', 60);
    await page.keyboard.press('x');
    await wait(60);
    await page.keyboard.up('c');
    await page.keyboard.down('ArrowUp');
  }
  await shot('r16-race-4th');
  s = await state();
  ok(s && s.gear === 4, 'changes up through the gears (' + (s && s.gear) + ')');
  // Over the line the car rolls on; the slip's button ends the run.
  await page.waitForFunction(() => G.RACE.state.me.time !== null, null, { timeout: 45000 });
  await page.keyboard.up('ArrowUp');
  await page.click('#btn-done', { force: true });
  await page.waitForSelector('.p-result', { timeout: 8000 });

  // Upright phone: lever dragging still follows the finger.
  await page.click('.sheet [data-id=garage]');
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  await nav('race');
  await page.click('[data-act=kind][data-id=drag]');
  await page.click('[data-act=practice]');
  await wait(300);
  while ((await text('#btn-box')).trim() !== 'Clutch') await page.click('#btn-box', { force: true });
  await hold('c', 100);
  const up = await page.locator('#race-lever svg').boundingBox();
  // Turned a quarter: the gate's x runs down the screen, its y runs right to left.
  const turned = (x, y) => [up.x + up.width - (up.width * y) / 96, up.y + (up.height * x) / 128];
  await page.mouse.move(...turned(64, 48));
  await page.mouse.down();
  for (const [x, y] of [[40, 48], [22, 48], [22, 34], [22, 20]]) { await page.mouse.move(...turned(x, y), { steps: 3 }); }
  await page.mouse.up();
  await page.keyboard.up('c');
  ok((await text('#race-lever .stick text')) === '1', 'lever works with the phone upright');
  await shot('r22-portrait');

  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
