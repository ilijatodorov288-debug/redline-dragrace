/* Behaviour checks on an upright touch phone. node test/checks.js */
const { chromium } = require('playwright');
const serve = require('./serve');
const dragger = require('./drag');
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// A save written by the first version of the game.
const OLD_SAVE = {
  ts: 1000, cash: 777, current: 'cold1', beaten: ['r1'], units: 'mph', auto: true, volume: 0.6, best: { 402: 14.1 }, cruiseBest: 1234,
  cars: [{
    uid: 'cold1', owned: { turbo: [1] }, engines: [], engineParts: {}, blown: false,
    build: { carId: 'sti', engineId: 'ej257', parts: { turbo: 1 }, tune: {}, paint: '#1c50c8', rim: '#d0d4dc', wing: 3, stripe: true, glow: '#20d0ff' },
  }],
};

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    // Tap the audio output so loudness can be measured.
    const orig = AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor = function () {
      const node = orig.call(this), an = this.createAnalyser();
      node.connect(an); window.__an = window.__an || an; return node; // the first is the engine's; the second only limits gunshots
    };
    // Stand-in for the artifact save database.
    const store = JSON.parse(sessionStorage.getItem('fakedb') || '{}');
    window.claude = { use: async (n) => n === 'user' ? { id: async () => 'u1' } : n === 'db' ? { doc: (p) => ({
      get: async () => ({ exists: !!store[p], data: () => store[p] }),
      set: async (v) => { store[p] = v; sessionStorage.setItem('fakedb', JSON.stringify(store)); },
    }) } : null };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  // The pictures redraw the screen as they arrive, so wait for them before touching it.
  const load = async () => {
    await page.reload();
    await page.waitForSelector('.page');
    await page.evaluate(() => Promise.all([window.G.ART.load(), window.G.PHOTO.load(), window.G.PHOTO.loadKits(), window.G.BODY.loadAll()]));
    await page.waitForTimeout(250);
  };
  await page.goto(url);
  await page.waitForSelector('.page');
  ok(await page.locator('#tutor .tbox').isVisible(), 'a new player is met by the mechanic');
  await page.locator('#tutor [data-t=skip]').tap();
  ok(await page.locator('#tutor').isHidden(), 'and can skip the tour');
  ok((await page.textContent('.cash')).replace(/\D/g, '') === '15000', 'a new player starts with $15,000');
  // Enough for the Civic the rest of these checks are written around.
  await page.evaluate(() => localStorage.setItem('redline-save-v1', JSON.stringify({ v: 2, ts: 1, tut: 'done', cash: 60000, cars: [], current: null })));
  await load();
  const cdp = await ctx.newCDPSession(page);
  const tap = (sel) => page.locator(sel).first().tap();
  const nav = (id) => tap(`.rail [data-act=nav][data-id=${id}]`);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('redline-save-v1')));

  // The dealer strip runs along the game's x axis, which is the screen's y axis when upright.
  const swipe = async (from, to) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const stripPos = () => page.evaluate(() => document.querySelector('.strip').scrollLeft);
  const before = await stripPos();
  await swipe({ x: 45, y: 600 }, { x: 45, y: 250 });
  await page.waitForTimeout(400);
  const moved = (await stripPos()) - before;
  ok(moved > 80, 'swipe scrolls the car strip when upright (' + Math.round(moved) + 'px)');

  await tap('[data-act=view][data-id=civic]');
  await tap('[data-act=buycar][data-id=civic]');
  await tap('[data-act=rev]');
  let peak = 0;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(120);
    peak = Math.max(peak, await page.evaluate(() => { const d = new Float32Array(2048); __an.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); }));
  }
  ok(peak > 0.05 && peak <= 1.0, 'engine sound is audible (peak ' + peak.toFixed(2) + ')');

  await nav('paint');
  await tap('[data-act=lookslot][data-id=finish]');
  await tap('[data-act=look][data-id=finish][data-n="2"]');
  const cashBefore = (await saved()).cash;
  ok((await saved()).cars[0].build.finish === 'gloss', 'trying a look does not buy it');
  await tap('[data-act=buylook]');
  await tap('[data-act=look][data-id=finish][data-n="0"]');
  await tap('[data-act=look][data-id=finish][data-n="2"]');
  const s1 = await saved();
  const matte = await page.evaluate(() => G.CAREER.lookPrice(1200, 'civic'));
  ok(s1.cars[0].build.finish === 'matte' && cashBefore - s1.cash === matte, 'a bought look is charged once and can be switched back to');

  // Painting a rim part is paid for once, on saving, and stays on the car.
  await tap('[data-act=styletab][data-id=wheels]');
  await tap('[data-act=rimedit]');
  await tap('[data-act=rimpart][data-id=spoke]');
  await tap('[data-act=rimcolor][data-id="#d0d4dc"]');
  await page.waitForTimeout(100);
  const beforePaint = (await saved()).cash;
  ok(!(await saved()).cars[0].build.rimPaint, 'trying a rim colour does not save it');
  await tap('[data-act=rimsave]');
  const paintCost = await page.evaluate(() => G.CAREER.lookPrice(400, 'civic'));
  ok(beforePaint - (await saved()).cash === paintCost, 'saving a paint job charges for it');
  await load();
  ok((await saved()).cars[0].build.rimPaint[-1].spoke === '#d0d4dc', 'rim paint survives reload');
  await nav('paint');
  await tap('[data-act=styletab][data-id=wheels]');
  await tap('[data-act=rimedit]');
  await tap('[data-act=rimreset]');
  await page.waitForTimeout(100);
  const beforeReset = (await saved()).cash;
  await tap('[data-act=rimsave]');
  ok(!(await saved()).cars[0].build.rimPaint && (await saved()).cash === beforeReset, 'going back to original colours is free');
  await nav('garage');
  ok((await page.textContent('.plate h2')).includes('Hatch R'), 'garage survives reload');
  await page.evaluate(() => localStorage.clear());
  await load();
  await page.waitForTimeout(400);
  await nav('garage');
  ok((await page.textContent('#screen')).includes('Hatch R'), 'garage restores from cloud save');

  // Mia greets a first visit to her shop, explains the parts and sells them.
  await nav('shop');
  ok(await page.locator('.miacard').count() === 1, 'Mia introduces herself on the first visit to the shop');
  await tap('.miabody nav button[data-id="1"]');
  await tap('.lesson[data-id=intake]');
  ok(await page.locator('.buycard').count() === 1 && await page.locator('.miacard').count() === 0, 'a part in her guide opens its card');
  await tap('.buycard .x');
  await tap('.hot.mia');
  ok(await page.locator('.miacard').count() === 1, 'tapping Mia opens her guide again');
  await tap('.miacard > .tx');
  await nav('garage');
  await nav('shop');
  ok(await page.locator('.miacard').count() === 0 && (await saved()).mia === true, 'she only introduces herself once');
  await nav('garage');
  await tap('.dock [data-id=race]');
  ok(await page.locator('.page.p-race').count() === 1, 'the garage race button opens the race menu');

  // Every car owned stands in its own space, up to twelve.
  await nav('garage');
  await tap('.lotcar.on'); // taking a car writes the save
  const owned = (await saved()).cars;
  ok(await page.locator('.lotcar').count() === Math.min(12, owned.length), 'every car is parked');
  ok(new Set(owned.filter((c) => c.spot !== undefined).map((c) => c.spot)).size === Math.min(12, owned.length), 'no two cars share a space');

  // A touch position for a point given in a canvas's own pixels, upright or not.
  const touch = async (points) => cdp.send('Input.dispatchTouchEvent', { type: points.length ? 'touchStart' : 'touchEnd', touchPoints: points });
  const centre = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);

  // Tapping a part on the engine opens it in the list.
  await nav('build');
  await page.waitForTimeout(400);
  const ecu = await page.evaluate(() => {
    const cv = document.getElementById('engine-cv'), r = cv.getBoundingClientRect();
    const k = Math.min(cv.clientWidth / 640, cv.clientHeight / 360), S = r.height / cv.clientWidth;
    const lx = (cv.clientWidth - 640 * k) / 2 + 48 * k, ly = (cv.clientHeight - 360 * k) / 2 + 30 * k;
    return { x: r.right - ly * S, y: r.top + lx * S };
  });
  await page.touchscreen.tap(ecu.x, ecu.y);
  await page.waitForTimeout(250);
  ok(await page.locator('.cat.on[data-id=ecu]').count() === 1, 'tapping the ECU on the engine picks it in the parts list (upright phone)');

  // The dyno: hold the gas for a full pull. It takes the whole screen, so the wallet is read on the way in.
  await nav('garage');
  const wallet = +(await page.textContent('.cash')).replace(/\D/g, '');
  await nav('dyno');
  await page.waitForTimeout(500);
  const spec = await page.evaluate(() => { const sp = G.PHYS.makeSpec(G.PHYS.newBuild('civic')); return { hp: sp.hp, tq: sp.tq }; });
  spec.cash = wallet;
  const pedal = await centre('#dyno-gas');
  await touch([{ ...pedal, id: 3 }]);
  await page.waitForTimeout(3000);
  const mid = await page.evaluate(() => +document.getElementById('d-hp').textContent);
  let loud = 0;
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(100);
    loud = Math.max(loud, await page.evaluate(() => { const d = new Float32Array(2048); __an.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); }));
  }
  await page.waitForTimeout(3600);
  await touch([]);
  const pulled = (await saved()).cars[0];
  ok(mid > 20 && mid < spec.hp, 'dyno shows power climbing live (' + mid + ' hp part way)');
  const got = pulled.dyno.b16b || {};
  ok(Math.abs(got.hp - spec.hp) <= 3 && Math.abs(got.tq - spec.tq) <= spec.tq * 0.03, `dyno records the car's figures (${got.hp} hp / ${got.tq} Nm, spec ${spec.hp} / ${spec.tq})`);
  ok((await saved()).cash - spec.cash === got.hp * 2, 'the first pull pays');
  ok(loud > 0.05 && loud <= 1, 'engine is audible on the dyno (peak ' + loud.toFixed(2) + ')');
  const sound = await page.evaluate(() => ({ ...G.AUDIO.status(), recorded: G.AUDIO.status().ready('b16b'), ready: undefined }));
  ok(sound.failed === 0 && sound.recorded, `recorded engine sounds load and decode (${sound.loaded} loaded, ${sound.failed} failed)`);

  // Two thumbs at once.
  await nav('race');
  await tap('[data-act=practice]');
  const brake = { ...(await centre('#pedal-brake')), id: 1 }, gas = { ...(await centre('#pedal-gas')), id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [brake] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [brake, gas] });
  await page.waitForTimeout(700);
  const both = await page.evaluate(() => ({ ...G.RACE.input, rpm: G.RACE.state.me.v.rpm, v: G.RACE.state.me.v.v }));
  ok(both.gas && both.brake && both.rpm > 3000 && both.v === 0, 'brake + gas together revs without moving (rpm ' + Math.round(both.rpm) + ')');
  await page.waitForTimeout(2000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas] });
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({ v: G.RACE.state.me.v.v, foul: G.RACE.state.foul }));
  ok(after.v > 5 && !after.foul, 'releasing brake on green launches (' + after.v.toFixed(1) + ' m/s)');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tap('#btn-quit');
  await page.waitForSelector('.p-race');

  // Script cost of a busy frame: night highway with a rival and traffic.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__frames = [];
    window.requestAnimationFrame = (fn) => raf((t) => { const a = performance.now(); fn(t); window.__frames.push(performance.now() - a); });
  });
  await tap('[data-act=kind][data-id=highway]');
  await tap('[data-act=loc][data-id=city]');
  await tap('[data-act=challenge][data-id=r1]');
  await page.waitForTimeout(2000);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(4000);
  await page.keyboard.up('ArrowUp');
  const frames = await page.evaluate(() => window.__frames.slice(20).sort((a, b) => a - b));
  const median = frames[frames.length >> 1], p95 = frames[Math.floor(frames.length * 0.95)];
  ok(median < 12, `frame script time median ${median.toFixed(1)}ms, 95th ${p95.toFixed(1)}ms over ${frames.length} frames`);
  await tap('#btn-quit');
  await page.waitForSelector('.p-race');

  // Engine swap, huge turbo on stock internals, blow it, repair. The parts are already on the shelf.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('redline-save-v1'));
    s.cash = 500000; s.ts = Date.now() + 5000;
    s.cars[0].engines = ['k20a'];
    Object.assign(s.cars[0].owned, { induction: [2], turbo: [3], fuel: [3], ecu: [3] });
    localStorage.setItem('redline-save-v1', JSON.stringify(s));
  });
  await load();
  await nav('build');
  const { dragOnto } = await dragger(page);
  const drop = async (card) => { const hit = await dragOnto(card, '#engine-cv'); await page.waitForTimeout(3000); return hit; };
  await tap('[data-act=tab][data-id=swap]');
  ok(await drop('.pc[data-drag="swap:k20a"]'), 'an owned engine drags into the bay');
  const swapped = (await saved()).cars[0];
  ok(swapped.dyno.b16b && !swapped.dyno.k20a, 'a swapped engine needs its own pull and the old record is kept');
  const fit = async (id, n) => {
    // The list shows one group of parts at a time.
    if (!(await page.locator(`.cats [data-id=${id}]`).count())) await tap(`.groups [data-n=${await page.evaluate((i) => G.DATA.PART[i].group, id)}]`);
    await tap(`[data-act=tab][data-id=${id}]`); await page.waitForTimeout(250); await drop(`.pc[data-drag="${id}:${n}"]`);
  };
  await fit('induction', 2);
  await fit('turbo', 3);
  await fit('fuel', 3);
  await fit('ecu', 3);
  ok((await saved()).cars[0].build.parts.turbo === 3, 'a turbo size can be picked once the car has a turbo');
  ok((await page.textContent('.bay')).includes('will blow') || (await page.textContent('.bay')).includes('Will blow'), 'upgrade screen warns before blowing');
  await nav('race');
  await tap('[data-act=kind][data-id=drag]');
  await tap('[data-act=practice]');
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(2500);
  await page.keyboard.down('ArrowUp'); await page.keyboard.up('ArrowDown');
  await page.waitForSelector('.verdict', { timeout: 40000 });
  await page.keyboard.up('ArrowUp');
  ok((await page.textContent('.verdict')).includes('Engine Blown'), 'overboosted engine blows');
  await tap('.sheet [data-act=nav]');
  await nav('build');
  ok(await page.locator('.wreck').count() === 1 && await page.locator('.pc[data-drag]').count() === 0, 'nothing can be fitted or swapped while blown');
  await page.screenshot({ path: '/tmp/claude-0/s/788911175525/scratchpad/shots/blown-bay.png' });
  await nav('dyno');
  await page.waitForTimeout(600);
  ok(await page.locator('#dyno-gas').count() === 0, 'a blown engine cannot be run on the dyno');
  await page.screenshot({ path: '/tmp/claude-0/s/788911175525/scratchpad/shots/blown-dyno.png' });
  await nav('garage');
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/claude-0/s/788911175525/scratchpad/shots/blown-garage.png' });
  const wreck = await saved();
  await tap('[data-act=repair]');
  const fixed = await saved();
  const price = await page.evaluate((id) => G.DATA.CAR[id].price, wreck.cars[0].build.carId);
  ok(!fixed.cars[0].blown && wreck.cash - fixed.cash === price, 'repair costs what the car costs new ($' + (wreck.cash - fixed.cash) + ')');

  // The engine room is the two pedals. A hard-run build climbs in temperature.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('redline-save-v1'));
    s.cars[0].build.engineId = 'b16b';
    s.cars[0].build.parts = { induction: 2, turbo: 3, ecu: 3, fuel: 3, pistons: 3, rods: 3, cams: 3, ignition: 2, fueltype: 1 };
    s.cars[0].build.tune = { boost: 1.3 };
    s.ts = Date.now() + 9000;
    localStorage.setItem('redline-save-v1', JSON.stringify(s));
  });
  await load();
  await nav('bench');
  await page.waitForTimeout(1500);
  const deck = await page.evaluate(() => [...document.querySelectorAll('.p-bench .content button')].map((b) => b.id).join(' '));
  ok(deck === 'b-brake b-gas' && await page.locator('#b-tach, #b-up, #b-down').count() === 0, 'engine room controls are just the brake and the gas (' + deck + ')');
  const gauge = () => page.evaluate(() => ({ rpm: +document.getElementById('b-rpm').textContent, cool: +document.querySelector('#g-cool b').textContent, boost: document.querySelector('#g-boost b').textContent }));
  const cold = await gauge();
  ok(cold.rpm > 500, 'the engine starts by itself (' + cold.rpm + ' rpm)');
  const gp = await centre('#b-gas');
  await touch([{ ...gp, id: 7 }]);
  await page.waitForTimeout(16000);
  const hot = await gauge();
  await touch([]);
  ok(hot.cool > cold.cool + 30, `engine temperature climbs under throttle (${cold.cool} to ${hot.cool} °C)`);
  ok(+hot.boost > 0.8, 'boost reads in bar (' + hot.boost + ')');
  await page.screenshot({ path: '/tmp/claude-0/s/788911175525/scratchpad/shots/hot-room.png' });

  // A garage saved by the first version still loads.
  await page.evaluate((old) => { sessionStorage.clear(); localStorage.setItem('redline-save-v1', JSON.stringify(old)); }, OLD_SAVE);
  await load();
  // A garage from before the tour gets offered it once.
  await page.locator('#tutor [data-t=skip]').tap();
  await tap('[data-act=settings]');
  await tap('[data-act=units][data-id=mph]');
  const m = await saved();
  const car = m.cars[0];
  ok(car && car.build.carId === 'sti' && m.cash === 777 && m.units === 'mph' && m.beaten[0] === 'r1' && m.best['402'] === 14.1, 'old save keeps car, cash and progress');
  ok(car.build.decal === 1 && car.build.glow === '#20d0ff' && car.build.rim === '' && car.build.parts.turbo === 1 && car.build.parts.induction === 0, 'old save keeps looks and parts, factory rim colour returns');

  // Bodywork comes out of the kits. A save holding the drawn parts that have gone is paid back once.
  await page.evaluate(() => {
    const build = Object.assign(G.PHYS.newBuild('chiron'), { wing: 3, skirt: true, front: 2 });
    const car = { uid: 'c1', owned: {}, engines: [], engineParts: {}, looks: ['wing:3', 'skirt:true', 'front:2'], blown: false, dyno: {}, build };
    sessionStorage.clear();
    localStorage.setItem('redline-save-v1', JSON.stringify({ v: 2, art: 2, ts: Date.now() + 1e9, cash: 500000, tut: 'done', mia: true, current: 'c1', cars: [car] }));
  });
  await load();
  const cost = (n) => page.evaluate((n) => G.CAREER.lookPrice(n, 'chiron'), n);
  const paid = (await cost(2200)) + (await cost(700)) + (await cost(2400));
  await nav('paint');
  await tap('[data-act=styletab][data-id=parts]');
  await page.waitForTimeout(200);
  let now = await saved();
  await tap('[data-act=part][data-n="1"]');
  await tap('[data-act=buylook]');
  now = await saved();
  ok(now.cash === 500000 + paid - (await cost(Math.round(7500 * 0.18))), 'old drawn parts are paid back and a kit bumper is bought once (' + now.cash + ')');
  await tap('[data-act=material][data-n="2"]');
  ok((await saved()).cash === now.cash, 'trying carbon does not buy it');
  await tap('[data-act=buylook]');
  const carbon = await saved();
  ok(carbon.cash === now.cash - (await cost(1200)) && carbon.cars[0].build.body.front.m === 2 && carbon.cars[0].build.body.front.k === 1, 'the bumper is in carbon fibre');
  await tap('[data-act=material][data-n="0"]');
  await tap('[data-act=material][data-n="2"]');
  ok((await saved()).cash === carbon.cash, 'switching back to carbon already paid for is free');
  await tap('[data-act=styletab][data-id=kits]');
  await tap('[data-act=kit][data-id="2"]');
  await tap('[data-act=buylook]');
  const kitted = await saved();
  ok(kitted.cars[0].build.photoKit === 2 && kitted.cars[0].build.body.front.m === 2, 'a whole kit goes on over the chosen materials');
  await tap('[data-act=styletab][data-id=parts]');
  await tap('[data-act=part][data-n="1"]');
  const mixed = await saved();
  ok(mixed.cash === kitted.cash && mixed.cars[0].build.photoKit === 0 && mixed.cars[0].build.body.front.k === 1 && mixed.cars[0].build.body.spoiler.k === 2,
    'one part swaps back for free and the rest of the kit stays on');

  // Every car has four kits; most are cut-out parts, fetched when first worn.
  const worn = await page.evaluate(async () => {
    const bare = G.DATA.CARS.filter((c) => G.PHOTO.kits(c.id).length !== 4 || [1, 2, 3, 4].some((k) => !G.BODY.slotsFor(c.id).some((s) => G.BODY.has(c.id, s.id, k)))).map((c) => c.id);
    const seen = (id, set) => {
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      c.width = 700; c.height = 300;
      G.RENDER.drawCar(x, Object.assign(G.PHYS.newBuild(id), set), { x: 80, ground: 260, s: 1, spin: 0 });
      return x.getImageData(0, 0, 700, 300).data;
    };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 60) n++; return n; };
    const plain = [], same = [];
    for (const { id } of G.DATA.CARS) {
      const stock = seen(id, {});
      for (const k of [1, 2, 3, 4]) if (differ(stock, seen(id, { photoKit: k })) < 250) plain.push(id + k);
      if (differ(stock, seen(id, {}))) same.push(id);
    }
    return { bare, plain, same };
  });
  ok(!worn.bare.length, 'every car has four kits with parts (' + worn.bare + ')');
  ok(!worn.plain.length && !worn.same.length, 'every kit shows on its car (' + worn.plain + ' ' + worn.same + ')');

  // The kits were redrawn in another order: an older save keeps the ones that live on and is paid back for the rest.
  await page.evaluate(() => {
    const car = (uid, id, photoKit, body, looks) => ({ uid, owned: {}, engines: [], engineParts: {}, looks, blown: false, dyno: {}, build: Object.assign(G.PHYS.newBuild(id), { photoKit, body }) });
    sessionStorage.clear();
    localStorage.setItem('redline-save-v1', JSON.stringify({ v: 2, art: 3, ts: Date.now() + 2e9, cash: 1000, tut: 'done', mia: true, current: 'k1', cars: [
      car('k1', 'chiron', 6, {}, ['photoKit:6', 'photoKit:4', 'part:4.front', 'mat:front.2', 'mat:mirrors.2']),
      car('k2', 'aventador', 0, { spoiler: { k: 4, m: 2 }, front: { k: 1, m: 0 } }, ['part:4.spoiler', 'part:1.front', 'mat:spoiler.2']),
      car('k3', 'gt3', 4, {}, ['photoKit:4']),
    ] }));
  });
  await load();
  await nav('paint');
  await tap('[data-act=styletab][data-id=paint]');
  // Any purchase writes the save; reading the game's own copy needs one.
  await tap('[data-act=styletab][data-id=kits]');
  await tap('[data-act=kit][data-id="0"]');
  await tap('[data-act=kit][data-id="1"]');
  const old = await saved();
  const back = await page.evaluate(() => { const p = G.CAREER.lookPrice; return p(5000, 'chiron') + p(1200, 'chiron') + p(900, 'aventador'); });
  const [k1, k2, k3] = old.cars;
  ok(old.art === 4 && old.cash === 1000 + back, 'kits that have gone are paid back once (' + old.cash + ')');
  ok(k1.build.photoKit === 1 && k1.looks.join() === 'photoKit:1,mat:front.2', 'a Street kit stays bought and worn (' + k1.looks + ')');
  ok(k2.build.body.spoiler.k === 2 && k2.build.body.spoiler.m === 2 && !k2.build.body.front && k2.looks.join() === 'part:2.spoiler,mat:spoiler.2', 'a Race wing stays bought and worn (' + k2.looks + ')');
  ok(k3.build.photoKit === 2 && k3.looks.join() === 'photoKit:2', 'the RS Track keeps its Race kit (' + k3.looks + ')');
  await load();
  ok((await saved()).cash === old.cash, 'and only once');

  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
