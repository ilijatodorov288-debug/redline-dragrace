/* Engine room and manual box rules, without a browser. node test/bench-sim.js */
const G = require('../js/physics.js');
const { PHYS, DATA } = G;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const DT = 1 / 120;
const bench = (carId, parts, tune, engineId) => {
  const b = PHYS.newBuild(carId);
  Object.assign(b.parts, parts || {});
  Object.assign(b.tune, tune || {});
  if (engineId) b.engineId = engineId;
  return new PHYS.Bench(PHYS.makeSpec(b));
};
// Run for `secs` with a fixed input, collecting events.
const run = (x, secs, input) => {
  const events = [];
  for (let i = 0; i < secs / DT; i++) { const e = x.step(DT, input); if (e) events.push(e); }
  return events;
};

// Cranking, then a settled idle.
let x = bench('silvia');
ok(x.start(), 'starts, in neutral');
ok(run(x, 0.4, {}).length === 0 && x.rpm > 150 && x.rpm < 320, 'cranks before it catches (' + Math.round(x.rpm) + ' rpm)');
ok(run(x, 2.5, {}).includes('started') && Math.abs(x.rpm - x.spec.idle) < 5, 'settles at idle ' + Math.round(x.rpm));
run(x, 0.15, { gas: 1 });
run(x, 0.05, {});
ok(x.rpm > x.spec.idle + 120 && x.rpm < x.spec.idle + 900, 'a tap is only a blip: ' + Math.round(x.rpm) + ' rpm');
run(x, 1.5, {});
run(x, 1, { gas: 1 });
ok(x.rpm > 3000 && x.rpm < x.spec.revLimit - 500, 'a second of throttle is still climbing: ' + Math.round(x.rpm) + ' rpm');
run(x, 2, { gas: 1 });
ok(x.rpm <= x.spec.revLimit && x.rpm > x.spec.revLimit - 400, 'holds on the limiter ' + Math.round(x.rpm));
run(x, 0.5, {});
ok(x.rpm < x.spec.revLimit - 2000, 'revs fall when the throttle shuts: ' + Math.round(x.rpm));

// Heavy V10 against a light rotary.
const climb = (id) => { const y = bench('viper', {}, {}, id); y.start(); run(y, 2.5, {}); run(y, 0.5, { gas: 1 }); return y.rpm - y.spec.idle; };
ok(climb('13b') > climb('v10') * 1.4, 'a rotary spins up faster than the Viper V10');

// The car in a race. Manual: no clutch, no drive; dumping it with no revs stalls.
const car = (carId, parts) => { const b = PHYS.newBuild(carId); Object.assign(b.parts, parts || {}); const v = new PHYS.Vehicle(PHYS.makeSpec(b)); v.gear = 0; return v; };
const drive = (v, secs, input) => { for (let i = 0; i < secs / DT; i++) v.step(DT, input); };
let v = car('civic');
v.select(1);
drive(v, 0.6, { manual: true });
ok(v.stalled, 'letting the clutch out at idle stalls it');
drive(v, 1, { manual: true, clutch: true });
ok(!v.stalled, 'holding the clutch starts it again');
drive(v, 1.2, { manual: true, clutch: true, gas: 1 });
ok(v.rpm > 3500 && v.v === 0, 'free revs on the clutch without moving (' + Math.round(v.rpm) + ' rpm)');
drive(v, 3, { manual: true, gas: 1 });
ok(!v.stalled && v.v > 8, 'pulls away with revs (' + (v.v * 3.6).toFixed(0) + ' km/h)');

// Money shift: down into first at speed.
drive(v, 6, { manual: true, gas: 1 });
drive(v, 0.3, { manual: true, clutch: true });
v.select(3);
drive(v, 6, { manual: true, gas: 1 });
v.select(1);
v.step(DT, { manual: true });
ok(v.overRev || v.blown, 'a money shift over-revs (' + Math.round(v.rpm) + ' rpm, stress ' + v.stress.toFixed(2) + ')');

// Paddles refuse that same downshift.
v = car('civic');
ok(v.shift(1, true) && v.gear === 1, 'paddle up from neutral gives first');
for (let i = 0; i < 16 / DT; i++) { v.step(DT, { gas: 1 }); if (v.shiftT <= 0 && !v.slipping && v.rpm >= PHYS.shiftPoint(v.spec, v.gear)) v.shift(1); }
ok(v.gear >= 3 && v.v > 30, 'paddles climb the gears (gear ' + v.gear + ', ' + (v.v * 3.6).toFixed(0) + ' km/h)');
const g = v.gear;
while (v.gear > 1) { v.shiftT = 0; if (!v.shift(-1, true)) break; }
ok(v.gear > 1 && v.gear <= g, 'downshifts stop before the engine would buzz (gear ' + v.gear + ')');
drive(v, 20, { brake: true });
ok(!v.stalled && v.v === 0, 'paddle box stops without stalling');

// Staged on the line, two-step holds the launch rpm until you let go.
v = car('silvia', { ecu: 1 });
v.gear = 1;
drive(v, 1.2, { gas: 1, held: true });
ok(Math.abs(v.rpm - v.spec.tune.launch) < 20 && v.v === 0, 'two-step holds ' + Math.round(v.rpm) + ' rpm (set ' + v.spec.tune.launch + ')');
drive(v, 1, { gas: 1 });
ok(v.v > 3, 'letting go launches (' + (v.v * 3.6).toFixed(0) + ' km/h after a second)');

// Anti-lag keeps boost and heat with the throttle shut.
const lag = (als) => {
  const y = bench('evo', { ecu: 2, turbo: 2 }, { als });
  y.start(); run(y, 2.5, {}); run(y, 2.2, { gas: 1 }); run(y, 0.5, {});
  return { boost: y.car.boost, egt: y.egt };
};
const off = lag(false), on = lag(true);
ok(on.boost > off.boost + 0.2 && on.egt > off.egt + 150, `anti-lag holds ${on.boost.toFixed(2)} bar vs ${off.boost.toFixed(2)}, EGT ${on.egt.toFixed(0)} vs ${off.egt.toFixed(0)}`);

// Warm-up and fan.
x = bench('silvia');
x.start(); run(x, 60, {});
ok(x.coolant > 75 && x.coolant < 96 && x.oil > 70, `warms up: coolant ${x.coolant.toFixed(0)}, oil ${x.oil.toFixed(0)}`);

// Pops on lift, anti-lag bangs off throttle, nothing when both are off.
const bangs = (opts) => {
  const c = new PHYS.Crackle();
  let n = 0;
  for (let i = 0; i < 0.5 / DT; i++) c.step(DT, { gas: 1, rpm: 6000, loud: 0 });
  for (let i = 0; i < 1.5 / DT; i++) if (c.step(DT, Object.assign({ gas: 0, rpm: 5000, loud: 0 }, opts))) n++;
  return n;
};
ok(bangs({}) === 0 && bangs({ pops: 1 }) === 2 && bangs({ pops: 2 }) === 4, 'pops on lift: ' + [bangs({}), bangs({ pops: 1 }), bangs({ pops: 2 })].join(' / '));
const tuned = (amt, from) => bangs({ pops: 2, pop: { amt, from: from || 3000 } });
ok(tuned(0) === 0 && tuned(1) === 2 && tuned(5) === 8 && tuned(3, 5500) === 0, 'the pop tune sets how many and from what revs: ' + [tuned(0), tuned(1), tuned(5), tuned(3, 5500)].join(' / '));
ok(bangs({ als: true }) >= 2 && bangs({ als: true }) <= 5, 'anti-lag bangs for a moment, then stops: ' + bangs({ als: true }));

// Tapping the throttle again and again doesn't fire a burst every time.
const tapping = new PHYS.Crackle();
let shots = 0;
for (let i = 0; i < 4 / DT; i++) if (tapping.step(DT, { gas: (i * DT) % 0.5 < 0.25 ? 1 : 0, rpm: 6000, loud: 0, pops: 2 })) shots++;
ok(shots <= 8, 'eight quick lifts set off only ' + shots + ' shots');

// Heat: flat out in gear for a minute and a half. Stock cars shrug it off; a big build needs the cooling to match.
const flatOut = (carId, parts, tune) => {
  const y = bench(carId, parts, tune);
  y.start(); run(y, 2.5, {});
  y.car.shift(1, true);
  let peak = 0, at = null;
  for (let i = 0; i < 90 / DT; i++) {
    y.step(DT, { gas: 1 });
    if (y.car.shiftT <= 0 && !y.car.slipping && y.car.rpm >= PHYS.shiftPoint(y.spec, y.car.gear)) y.car.shift(1);
    peak = Math.max(peak, y.car.temp);
    if (at === null && y.car.temp > PHYS.COOKING) at = i * DT;
    if (y.car.blown) return { peak, at, blown: i * DT };
  }
  return { peak, at, blown: null };
};
const warm = DATA.CARS.filter((c) => flatOut(c.id).peak > PHYS.HOT);
ok(!warm.length, 'no stock car runs hot flat out' + (warm.length ? ': ' + warm.map((c) => c.id).join(' ') : ''));
const big = { induction: 2, turbo: 3, ecu: 3, fuel: 3, pistons: 3, rods: 3, ignition: 2, fueltype: 1, wastegate: 1 };
const bare = flatOut('silvia', big, { boost: 1.6 });
ok(bare.at !== null && bare.at < 40 && bare.blown !== null, `1.6 bar on a stock radiator overheats at ${bare.at && bare.at.toFixed(0)}s and dies at ${bare.blown && bare.blown.toFixed(0)}s`);
const cooled = flatOut('silvia', Object.assign({ radiator: 3, oilcooler: 3, intercooler: 3, waterinj: 2 }, big), { boost: 1.6 });
ok(cooled.blown === null && cooled.peak < PHYS.COOKING, `the same build with proper cooling peaks at ${cooled.peak.toFixed(0)} °C and survives`);

// Turbo size: more power on top, later boost. Compound makes the most boost. No valve, no problem: it only changes the noise.
const spec = (parts) => { const b = PHYS.newBuild('supra'); b.parts = parts; return PHYS.makeSpec(b); };
const built = { induction: 2, ecu: 3, fuel: 3, ignition: 2, fueltype: 2, pistons: 3, rods: 3 };
const small = spec(Object.assign({ turbo: 1 }, built)), huge = spec(Object.assign({ turbo: 6 }, built));
ok(huge.hp > small.hp + 30 && huge.spool > small.spool + 2000, `100 mm: ${huge.hp} hp from ${huge.spool} rpm; 50 mm: ${small.hp} hp from ${small.spool} rpm`);
ok(spec(Object.assign({}, built, { induction: 4 })).boostMax > spec(Object.assign({}, built, { induction: 3 })).boostMax, 'a compound set holds more boost than twins');
ok(spec({ cams: 3 }).lope > spec({ crank: 3 }).lope && spec({ crank: 3 }).lope > 0, 'race cams lope hardest, a forged crank adds a little');
