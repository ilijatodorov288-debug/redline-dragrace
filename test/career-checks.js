/* Shop, drag to fit, crates, class ladders, cups and the run past the line, on an upright touch phone.
 * node test/career-checks.js [folder for screenshots] */
const { chromium } = require('playwright');
const serve = require('./serve');
const dragger = require('./drag');
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const SHOTS = process.argv[2];

const car = (uid, carId, engineId, extra) => Object.assign({ uid, build: { carId, engineId, parts: {}, tune: {} }, owned: {}, engines: [], engineParts: {}, looks: [], blown: false, dyno: {} }, extra);
const SAVE = (extra) => Object.assign({
  v: 2, ts: 1, tut: 'done', mia: true, cash: 100000, xp: 0, crateXp: 0, crates: { street: 1, pro: 0, legend: 0 }, cup: null, trophies: [],
  cars: [car('a1', 'civic', 'b16b'), car('a2', 'mustang', 'coyote')], current: 'a1', beaten: [], pinks: [], volume: 0, scene: 'strip', best: {},
}, extra);

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.page');
  const { touch, centre, glide, dragOnto } = await dragger(page);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
  const tap = async (sel) => { await page.locator(sel).first().tap(); await page.waitForTimeout(60); };
  const nav = (id) => tap(`.rail [data-act=nav][data-id=${id}]`);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('redline-save-v1')));
  const mine = async () => (await saved()).cars.find((c) => c.uid === 'a1');
  const seed = async (save) => {
    await page.evaluate((s) => localStorage.setItem('redline-save-v1', JSON.stringify(s)), save);
    await page.reload();
    await page.waitForSelector('.page');
    await page.waitForTimeout(250);
  };

  // ---------- shop ----------
  await seed(SAVE());
  await nav('shop');
  await tap('[data-act=shopdept][data-id=exhaust]');
  await tap('[data-act=shopsel][data-id=exhaust]');
  await tap('.mini [data-act=buy][data-id=exhaust][data-n="1"]');
  let c = await mine();
  ok((c.owned.exhaust || []).includes(1) && !c.build.parts.exhaust, 'buying a part puts it on the shelf without fitting it');
  ok((await saved()).cash < 100000, 'and charges for it');
  await tap('.mini [data-act=gofit][data-id=exhaust]');
  ok(await page.locator('.p-build .cat.on[data-id=exhaust]').count() === 1, '"Fit it" opens that slot in the workshop');

  // ---------- drag to fit ----------
  await page.waitForTimeout(300);
  const card = '.pc[data-drag="exhaust:1"]';
  const from = await centre(card);
  await touch('touchStart', from);
  await glide(from, { x: from.x, y: from.y + 60 });
  ok(await page.locator('.ghost').count() === 1, 'pulling a part off the list picks it up');
  await touch('touchEnd');
  await page.waitForTimeout(100);
  ok(!(await mine()).build.parts.exhaust && await page.locator('.ghost').count() === 0, 'letting go off the engine fits nothing');
  ok((await page.textContent('#toast')).includes('glowing spot'), 'and says where to drop it');

  ok(await dragOnto(card, '#engine-cv', () => shot('drag-exhaust')), 'the engine shows a spot for the part');
  ok((await mine()).build.parts.exhaust === 1, 'dropping it there fits it');
  ok(await page.locator('.menu, .modal').count() === 0, 'a drag does not also count as a tap');
  await page.waitForTimeout(400);
  await shot('fitting');
  await page.waitForTimeout(2600);

  // On a list too long for the screen, a swipe along it scrolls, even when it starts on a part.
  // The lists fit on this phone, so one is squeezed to try it.
  await tap('[data-act=tab][data-id=induction]');
  await nav('shop');
  await tap('[data-act=shopdept][data-id=boost]');
  await tap('[data-act=shopsel][data-id=induction]');
  await tap('.mini [data-act=shoplevel][data-n="2"]');
  await tap('.mini [data-act=buy][data-id=induction][data-n="2"]');
  await nav('build');
  await tap('[data-act=tab][data-id=induction]');
  const kit = '.pc[data-drag="induction:2"]';
  const top = () => page.evaluate(() => document.querySelector('.cards').scrollTop);
  await page.evaluate(() => { document.querySelector('.cards').style.maxHeight = '170px'; });
  const before = await top(), grip = await centre(kit);
  await touch('touchStart', grip);
  await glide(grip, { x: grip.x + 90, y: grip.y });
  await touch('touchEnd');
  await page.waitForTimeout(150);
  ok((await top()) - before > 40 && !(await mine()).build.parts.induction, 'a swipe on a part scrolls the list (' + Math.round((await top()) - before) + 'px)');
  await page.evaluate(() => { const list = document.querySelector('.cards'); list.scrollTop = 0; list.style.maxHeight = ''; });

  // Where nothing needs scrolling, a part comes off the list whichever way it is pulled.
  const along = await centre(kit);
  await touch('touchStart', along);
  await glide(along, { x: along.x + 60, y: along.y });
  ok(await page.locator('.ghost').count() === 1, 'on a list that fits, a pull up or down picks the part up too');
  await touch('touchEnd');
  await page.waitForTimeout(100);

  await tap(kit);
  await page.waitForTimeout(200);
  ok(await page.locator('.dialog.mini h3').count() === 1, 'tapping a part opens its menu');
  ok(!(await mine()).build.parts.induction, 'and fits nothing by itself');
  await shot('menu-upright');
  await tap('.dialog.mini [data-act=closemenu]');

  ok(await dragOnto(kit, '#engine-cv', () => shot('drag-turbo')), 'the turbo kit has a spot on the engine');
  ok((await mine()).build.parts.induction === 2, 'and dragging it there bolts it on');
  await page.waitForTimeout(2800);

  // Engine swap.
  await nav('shop');
  await tap('[data-act=shopcat][data-id=engines]');
  await tap('[data-act=shopsel][data-id=k20a]');
  await tap('.mini [data-act=buyengine][data-id=k20a]');
  await tap('.mini [data-act=gofit][data-id=swap]');
  ok((await mine()).engines.includes('k20a') && (await mine()).build.engineId === 'b16b', 'a bought engine waits to be fitted');
  await page.waitForTimeout(250);
  ok(await dragOnto('.pc[data-drag="swap:k20a"]', '#engine-cv', () => shot('drag-engine')), 'an engine can be dragged into the bay');
  ok((await mine()).build.engineId === 'k20a', 'and is swapped in');
  await page.waitForTimeout(3000);

  // Chassis parts go on the car.
  await nav('shop');
  await tap('[data-act=shopdept][data-id=tires]');
  await tap('.mini [data-act=buy][data-id=tires]');
  const tyre = (await mine()).owned.tires[0];
  await tap('.mini [data-act=gofit][data-id=tires]');
  await page.waitForTimeout(250);
  ok(await dragOnto(`.pc[data-drag="tires:${tyre}"]`, 'canvas.chassis', () => shot('drag-tires')), 'tyres are dragged onto the car');
  ok((await mine()).build.parts.tires === tyre, 'and fitted');

  // ---------- crates ----------
  await seed(SAVE({ crates: { street: 2, pro: 1, legend: 0 } }));
  await tap('.cratebtn');
  const count = async () => Object.values((await saved()).crates).reduce((a, b) => a + b, 0);
  await tap('[data-act=opencrate][data-id=street]');
  ok(await count() === 2, 'opening a crate uses it up');
  await page.waitForSelector('#prize.on', { timeout: 6000 });
  await page.waitForTimeout(400);
  await shot('crate-prize');
  ok((await page.textContent('#prize h2')).length > 1, 'the prize is named (' + (await page.textContent('#prize h2')) + ')');
  await tap('#prize [data-act=opencrate]');
  await page.waitForSelector('#prize.on', { timeout: 6000 });
  ok(await count() === 1, '"Open another" opens the next one');
  await tap('#prize [data-act=closecrate]');
  ok(await page.locator('.opening').count() === 0, 'and the shelf comes back');

  // ---------- the run past the line ----------
  const launched = () => page.waitForFunction(() => G.RACE.active && !!G.RACE.state);
  // Stage on both pedals, go on green, and stay on the gas to the line.
  async function drive(rig, onGreen) {
    await launched();
    if (rig) await page.evaluate(rig);
    await page.keyboard.down('ArrowDown');
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => G.RACE.state.phase === 'run', null, { timeout: 20000 });
    await page.keyboard.up('ArrowDown');
    if (onGreen) await page.evaluate(onGreen);
    await page.waitForFunction(() => G.RACE.state.me.time !== null, null, { timeout: 45000 });
  }
  const finishUp = async () => {
    await page.keyboard.up('ArrowUp');
    await tap('#btn-done');
    await page.waitForSelector('.p-result', { timeout: 8000 });
    await page.waitForTimeout(400);
  };

  await seed(SAVE());
  await nav('race');
  ok(await page.locator('.rung').count() === 6, 'the drag ladder has six steps');
  ok(await page.locator('[data-act=ladder]').count() === 1, 'only the first step is open at the start');
  await shot('ladder');
  await tap('[data-act=cls][data-id=B]');
  ok(await page.locator('[data-act=ladder]').count() === 0 && (await page.textContent('.rival.need')).includes('B cars only'), 'a D car cannot enter the B ladder');
  await tap('.rival.need [data-act=pick]');
  ok((await saved()).current === 'a2' && await page.locator('[data-act=ladder]').count() === 1, 'switching to the B car in the garage opens it');
  await tap('[data-act=cls][data-id=D]');
  await tap('.rival.need [data-act=pick]');

  const pi = await page.evaluate(() => G.PHYS.performanceIndex(G.PHYS.makeSpec(G.PHYS.newBuild('civic'))));
  ok(pi < 280, 'stock Civic is D class (' + pi + ')');
  await tap('[data-act=ladder][data-id=r1]');
  await drive();
  await page.waitForTimeout(500);
  ok(await page.locator('#slip:not([hidden])').count() === 1, 'the time slip shows at the line');
  const speedAtLine = await page.evaluate(() => G.RACE.state.me.v.v);
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => G.RACE.active && G.RACE.state.phase === 'run'), 'the car keeps driving after the line');
  ok(await page.evaluate((v) => G.RACE.state.me.v.v > v, speedAtLine), 'and keeps gaining speed on the gas');
  await page.waitForFunction(() => !!G.RACE.state.marks[804], null, { timeout: 40000 });
  await page.waitForTimeout(300);
  await shot('slip');
  const slip = await page.textContent('#slip');
  ok(/Reaction/.test(slip) && /0–100/.test(slip) && /1\/4 mile/.test(slip) && /Top speed/.test(slip), 'the slip lists reaction, 0–100, the quarter and top speed');
  ok(!slip.includes('keep going') || (await page.textContent('#slip [data-k="804"]')) !== '…', 'the half mile fills in when you drive that far');
  const won = await page.evaluate(() => G.RACE.state.won);
  await finishUp();
  await shot('result');
  let s = await saved();
  ok(won && s.beaten.includes('r1'), 'beating step one is recorded');
  ok(s.xp > 0 && s.best[402] > 10 && s.best[804] > s.best[402] && s.sprint.kmh > 0 && s.top > 100, `XP and bests are kept (xp ${s.xp}, ET ${s.best[402] && s.best[402].toFixed(2)}, 0-100 ${s.sprint.kmh.toFixed(2)}, top ${Math.round(s.top)})`);
  ok((await page.textContent('.sheet')).includes('XP'), 'the result shows the XP won');
  await tap('.sheet [data-id=garage]');
  await nav('race');
  ok(await page.locator('[data-act=ladder]').count() === 2, 'the next step is open');

  // Every race gives XP, even a lost one, and crates come from it.
  await seed(SAVE({ xp: 0, crateXp: 90, crates: { street: 0, pro: 0, legend: 0 } }));
  await nav('race');
  await tap('[data-act=ladder][data-id=r1]');
  // Put the rival over the line at once, so this one is lost.
  await drive(null, () => { G.RACE.state.them.v.x = G.RACE.state.meters + 1; });
  ok((await page.textContent('#race-msg')).includes('YOU LOSE'), 'a lost race is called at the line');
  await finishUp();
  s = await saved();
  ok(s.xp === 25 && s.crates.street === 1 && !s.beaten.length, `a lost race still gives XP, and XP gives crates (xp ${s.xp}, crates ${s.crates.street})`);
  ok(await page.locator('.got u').count() > 0 && await page.locator('.sheet [data-id=crates]').count() === 1, 'the result offers to open it');

  // ---------- cups ----------
  await seed(SAVE({ crates: { street: 0, pro: 0, legend: 0 } }));
  await nav('race');
  await tap('[data-act=kind][data-id=cup]');
  await shot('cup');
  await tap('[data-act=entercup]');
  s = await saved();
  ok(s.cup && s.cup.cls === 'D' && s.cup.round === 0 && s.cash === 99000, 'entering the D cup charges the fee and starts at race one');
  ok(await page.locator('.bracket .bk').count() === 20, 'the bracket opens with twenty drivers, ten races');
  const stages = ['Round of 20', 'Round of 10', 'Last six', 'Semi-final', 'Final'];
  for (let i = 0; i < 5; i++) {
    const next = await page.textContent('.bk-next h3');
    const marked = await page.textContent('.bk.foe');
    ok(next.startsWith(stages[i]) && marked.startsWith(next.split(' · ')[1]), `${stages[i]} is next, and its driver is marked (${next})`);
    if (i === 2) await shot('bracket');
    await tap('[data-act=cuprace]');
    await drive(() => { G.RACE.state.them.delay = 999; });
    await finishUp();
    if (i < 4) {
      ok((await page.textContent('.verdict')) === `${i + 1} of 5 beaten`, `race ${i + 1} won`);
      await tap('[data-act=cupnext]');
    }
  }
  await shot('champion');
  s = await saved();
  ok((await page.textContent('.verdict')) === 'Champion!' && !s.cup && s.trophies.includes('D') && s.crates.legend === 1 && s.cash >= 99000 + 6000, 'winning all five pays the purse, a trophy and a legend crate');

  await tap('[data-act=cupnext]');
  await tap('[data-act=entercup]');
  await tap('[data-act=cuprace]');
  await launched();
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => G.RACE.state.phase === 'count', null, { timeout: 15000 });
  await page.keyboard.up('ArrowDown');
  await page.waitForSelector('.p-result', { timeout: 12000 });
  await page.keyboard.up('ArrowUp');
  s = await saved();
  ok((await page.textContent('.verdict')) === 'Red Light' && !s.cup, 'a red light knocks you out of the cup');

  await tap('[data-act=cupnext]');
  await tap('[data-act=entercup]');
  await tap('[data-act=cupquit]');
  ok(!!(await saved()).cup, 'dropping out asks twice');
  await tap('[data-act=cupquit]');
  ok(!(await saved()).cup, 'and then drops out');

  // Losing the final gives the entry back.
  await seed(SAVE({ cup: { cls: 'D', uid: 'a1', round: 4, bracket: true } }));
  await nav('race');
  await tap('[data-act=kind][data-id=cup]');
  await tap('[data-act=cuprace]');
  await drive(null, () => { G.RACE.state.them.v.x = G.RACE.state.meters + 1; });
  await finishUp();
  s = await saved();
  ok(!s.cup && s.cash === 101000 && !s.trophies.includes('D'), `losing the final refunds the entry (cash ${s.cash})`);

  // A cup saved before the bracket carries on from the first race, with no second fee.
  for (const old of [{ rounds: [['me', 'd4', 'd5', 'd6', 'r1', 'd2', 'r2', 'r3']] }, { round: 6 }]) {
    await seed(SAVE({ cup: Object.assign({ cls: 'D', uid: 'a1' }, old) }));
    await nav('race');
    await tap('[data-act=kind][data-id=cup]');
    ok((await page.textContent('.bk-next h3')).startsWith('Round of 20'), `a cup entry from an older save starts the bracket (${Object.keys(old)[0]})`);
  }

  // ---------- highway race past the line ----------
  await seed(SAVE({ current: 'a2' }));
  await nav('race');
  await tap('[data-act=kind][data-id=highway]');
  await tap('[data-act=challenge][data-id=r1]');
  await launched();
  await page.evaluate(() => { G.RACE.state.them.delay = 999; G.RACE.state.road.traffic.length = 0; G.RACE.state.road.nextSpawn = 1e9; G.RACE.state.road.nextCop = 1e9; G.RACE.state.road.nextTuner = 1e9; });
  await page.waitForFunction(() => G.RACE.state.phase === 'run', null, { timeout: 20000 });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => G.RACE.state.me.time !== null, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await shot('highway-slip');
  ok(await page.locator('#slip:not([hidden])').count() === 1 && await page.evaluate(() => G.RACE.state.phase === 'run'), 'a highway race also rolls on past the line');
  await finishUp();

  // ---------- pink slips ----------
  const two = SAVE({ cars: [car('a1', 'civic', 'b16b'), car('a2', 'mustang', 'coyote')], crates: { street: 0, pro: 0, legend: 0 } });
  await seed(two);
  await nav('race');
  await tap('[data-act=kind][data-id=pinks]');
  await tap('[data-act=bet][data-id=r1]');
  await tap('[data-act=pinks][data-id=r1]');
  await drive(null, () => { G.RACE.state.them.delay = 999; });
  await finishUp();
  s = await saved();
  ok(s.cars.length === 3 && s.cars.some((c) => c.build.carId === 'miata') && s.pinks.includes('r1') && s.xp > 0, 'winning pink slips adds their car (cars ' + s.cars.length + ')');

  await seed(two);
  await nav('race');
  await tap('[data-act=kind][data-id=pinks]');
  await tap('[data-act=bet][data-id=r1]');
  await tap('[data-act=pinks][data-id=r1]');
  await launched();
  await tap('#btn-quit');
  await tap('#btn-quit');
  await page.waitForTimeout(600);
  s = await saved();
  ok(s.cars.length === 1 && s.current === 'a2', 'quitting a pink slip race loses the car (cars ' + s.cars.length + ')');

  // ---------- endless ----------
  await seed(SAVE({ crates: { street: 0, pro: 0, legend: 0 } }));
  await nav('race');
  await tap('[data-act=kind][data-id=cruise]');
  await tap('[data-act=cruise]');
  await launched();
  await page.evaluate(() => { const road = G.RACE.state.road; road.traffic.length = 0; road.nextSpawn = road.nextCop = road.nextTuner = 1e9; });
  await page.waitForFunction(() => G.RACE.state.phase === 'run', null, { timeout: 20000 });
  // One car at 72 km/h, put where you will reach it in under a second, at 150 km/h.
  const meet = (lane) => page.evaluate((offset) => {
    const R = G.RACE.state, speed = 150 / 3.6;
    R.me.v.rolling(speed);
    const lane = R.me.lane + offset, len = 4.6;
    R.road.traffic.push({ x: R.me.v.x + (speed - 20) * 0.8 + len, lane, y: lane, len, speed: 20, cruise: 20, spin: 0, blink: 0, passed: false,
      build: { carId: 'sedan', paint: '#b8bfcc', parts: {}, caliper: '#3c414c' } });
  }, lane);
  const passed = () => page.waitForFunction(() => G.RACE.state.road.traffic.every((c) => c.passed), null, { timeout: 20000 });
  await meet(1);
  await passed();
  ok(await page.evaluate(() => G.RACE.state.cuts === 0 && G.RACE.state.bonus === 0), 'passing a car from the next lane pays nothing');
  await meet(0);
  await page.evaluate(() => { G.RACE.state.me.lane -= 1; });
  await passed();
  ok(await page.evaluate(() => G.RACE.state.cuts === 1 && G.RACE.state.bonus === G.CAREER.cutPay(G.RACE.state.save.traffic, 1, false)), 'swerving out from behind a car late is a cut-up, paid by the traffic setting');
  await page.evaluate(() => { G.RACE.state.road.traffic.length = 0; });
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(6000);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await page.waitForSelector('#btn-end', { state: 'visible', timeout: 30000 });
  await page.waitForTimeout(6000);
  await page.keyboard.up('ArrowDown');
  ok(await page.evaluate(() => G.RACE.state.phase === 'run'), 'a stopped car stays on the highway until End run');
  await tap('#btn-end');
  await page.waitForSelector('.p-result', { timeout: 30000 });
  s = await saved();
  ok(s.xp > 0 && s.cash === 100000 + 40, `an endless run pays what was cut up and nothing for distance (xp ${s.xp}, +$${s.cash - 100000})`);
  await shot('endless-result');

  // ---------- money code and new game ----------
  await seed(SAVE({ unlimited: true }));
  await nav('shop');
  await tap('[data-act=shopdept][data-id=exhaust]');
  await tap('[data-act=shopsel][data-id=exhaust]');
  await tap('.mini [data-act=buy][data-id=exhaust][data-n="1"]');
  await nav('race');
  await tap('[data-act=kind][data-id=cup]');
  await tap('[data-act=entercup]');
  s = await saved();
  ok(s.cash === 999999999 && s.cup && s.cars[0].owned.exhaust.includes(1), 'with the money code, shop parts and cup entry cost nothing');

  // ---------- old saves ----------
  await seed({ ts: 5, cash: 777, current: 'z1', beaten: ['r1'], cars: [car('z1', 'sti', 'ej257')] });
  s = await page.evaluate(() => { const b = document.querySelector('.cratebtn b'); return +b.textContent; });
  ok(s === 3, 'a save from before crates gets three to open');

  ok(!errors.length, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
