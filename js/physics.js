(function (G) {
  'use strict';
  const DATA = G.DATA;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const NM_HP = 7127;
  const IDLE = 900;
  const WHEEL_R = 0.32;

  const ATM = 1.013; // bar
  const WARM = 88, HOT = 108, COOKING = 115; // coolant, °C
  // Braking, m/s²: strong on every car, and stronger still on stickier tyres.
  const braking = (s) => 15 * clamp(s.mu, 0.9, 1.15);
  // Per turbo on petrol: the power its compressor can feed, and the rpm a 2 litre needs to get it on boost.
  const FLOW = { 50: 450, 62: 700, 70: 900, 80: 1150, 90: 1450, 100: 1800 };
  const SPOOL = [[30, 2300], [50, 3000], [62, 3600], [70, 4300], [80, 5100], [90, 5900], [100, 6800]];
  const KIT_MM = { single: 62, twin: 50, compound: 80 };

  const newBuild = (carId) => ({ carId, engineId: DATA.CAR[carId].engine, parts: {}, tune: {}, paint: DATA.CAR[carId].color, rim: '', finish: 'gloss', glow: '' });
  const lvl = (b, id) => b.parts[id] || 0;

  const factoryType = (eng) => (eng.asp === 'na' ? 'na' : eng.asp === 'sc' ? 'sc' : eng.turbos > 1 ? 'twin' : 'single');

  /*
   * What is bolted on to push air into the engine.
   * type: na | single | twin | compound | sc; kind: na | turbo | sc; mm is 0 for the factory turbos.
   */
  function induction(build) {
    const eng = DATA.ENGINE[build.engineId];
    const pick = lvl(build, 'induction');
    const type = pick ? DATA.INDUCTION[pick] : factoryType(eng);
    const out = { type, kind: 'na', factory: !pick && eng.asp !== 'na', mm: 0, count: 0, blower: '', wastegate: 0, bov: 0 };
    if (type === 'na') return out;
    out.bov = lvl(build, 'bov');
    if (type === 'sc') {
      const b = lvl(build, 'blower');
      out.kind = 'sc';
      out.blower = b ? DATA.BLOWERS[b - 1] : eng.blower || 'roots';
      return out;
    }
    const size = lvl(build, 'turbo');
    out.kind = 'turbo';
    out.count = type === 'single' ? 1 : type === 'twin' && out.factory && eng.turbos === 4 ? 4 : 2;
    out.mm = size ? DATA.TURBO_MM[size] : out.factory ? 0 : KIT_MM[type];
    out.wastegate = lvl(build, 'wastegate');
    return out;
  }

  function spoolAt(mm) {
    let i = 1;
    while (i < SPOOL.length - 1 && mm > SPOOL[i][0]) i++;
    const [a, ra] = SPOOL[i - 1], [b, rb] = SPOOL[i];
    return ra + ((rb - ra) * (mm - a)) / (b - a);
  }

  // The most boost the hardware and the ECU can hold, where it starts, and where the turbo comes alive.
  function boostSetup(build, eng) {
    const ind = induction(build);
    const ecu = lvl(build, 'ecu');
    const out = { ind, max: 0, def: 0, spool: 0, flow: Infinity };
    if (ind.kind === 'na') return out;
    const ecuCap = [1.0, 1.8, 2.8, 6][ecu];
    const pulley = eng.boost + 0.1 + ecu * 0.12;
    if (ind.kind === 'sc') {
      const factory = ind.factory && ind.blower === eng.blower;
      const top = { roots: 1.2, screw: 1.5, cent: 1.4 }[ind.blower] + ecu * 0.1;
      out.max = factory ? pulley : Math.max(Math.min(top, ecuCap), ind.factory ? pulley : 0);
      out.def = ind.factory ? eng.boost : Math.min(out.max, 0.8);
    } else if (ind.factory && !ind.mm) {
      out.max = eng.boost + 0.15 + ecu * 0.15 + (ind.wastegate ? 0.25 : 0);
      out.def = eng.boost;
      out.spool = Math.min(3200, eng.tqRpm);
      out.flow = eng.hp * 1.35;
    } else {
      const compound = ind.type === 'compound';
      const gate = compound ? [2.2, 3.8, 4.5][ind.wastegate] : [Math.max(1.4, eng.boost + 0.2), 2.6, 3.5][ind.wastegate];
      out.max = Math.max(ind.factory ? eng.boost : 0, Math.min(gate, ecuCap + (compound ? 0.6 : 0)));
      out.ecuCapped = ecuCap + (compound ? 0.6 : 0) < gate;
      // Where a sensible tuner would start it: what pump gas can stand, or a touch over the factory figure.
      out.def = Math.min(out.max, compound ? eng.boost + 1.2 : Math.max(clamp(out.max * 0.7, 0.6, eng.boost + 0.8), ind.factory ? eng.boost + 0.2 : 0));
      // Twins share the exhaust, so each sees half the engine; a compound set lights on its small turbo.
      const litres = compound ? eng.disp : eng.disp / ind.count;
      out.spool = Math.round((spoolAt(compound ? ind.mm * 0.65 : ind.mm) * Math.pow(2 / litres, 0.4)) / 50) * 50;
      out.flow = compound ? FLOW[ind.mm] * 1.25 : FLOW[ind.mm] * ind.count;
    }
    out.max = Math.round(out.max * 100) / 100;
    out.def = Math.round(out.def * 100) / 100;
    return out;
  }

  // The ratios in the box: the car's own, or a set spread evenly between a new first and top gear.
  function ratios(car, set) {
    const g = DATA.GEARSETS[set];
    if (!g) return car.gears.slice();
    const first = car.gears[0] * g.first, top = car.gears[car.gears.length - 1] * g.top;
    return Array.from({ length: g.count }, (_, i) => Math.round(first * Math.pow(top / first, i / (g.count - 1)) * 100) / 100);
  }

  // Flame colours that can be picked, and what each volume and flame-size step means.
  const POP_HUES = ['classic', 'blue', 'purple', 'green', 'red', 'pink', 'white', 'rainbow'];
  const POP_GAIN = [0, 0.45, 0.65, 0.85, 1.05, 1.3];
  const POP_SIZE = [0, 0.65, 1, 1.4];

  function limits(build) {
    const car = DATA.CAR[build.carId];
    const eng = DATA.ENGINE[build.engineId];
    const ecu = lvl(build, 'ecu');
    const b = boostSetup(build, eng);
    const safeRedline = eng.redline + [0, 200, 500, 800][lvl(build, 'cams')] + [0, 300, 700, 1200][lvl(build, 'valves')] + (lvl(build, 'oilcooler') === 3 ? 200 : 0);
    return {
      boost: [0, b.max],
      afr: [10.5, 14.5],
      timing: [-6, ecu >= 3 ? 10 : ecu >= 1 ? 6 : 3],
      revLimit: [5000, safeRedline + 600],
      launch: [2000, safeRedline],
      final: [2.2, 5.8],
      gear: [0.45, 5.2],
      pressure: [1.1, 2.9], // bar
      popAmt: [0, 5],
      popVol: [1, 5],
      popFrom: [2500, Math.max(3000, safeRedline - 1000)],
      popFlame: [0, 3],
      safeRedline,
      // What the fitted ECU can switch on. Anti-lag needs a turbo to keep spinning.
      can: { lc: ecu >= 1, pops: ecu >= 1, als: b.ind.kind === 'turbo' && ecu >= 2 },
      defaults: {
        boost: b.def, afr: b.ind.kind === 'na' ? 12.6 : 11.8, timing: 0, revLimit: safeRedline,
        launch: Math.round((eng.tqRpm * 0.9) / 100) * 100, final: car.final, gears: ratios(car, lvl(build, 'gearset')), pressure: 1.9,
        lc: true, pops: 0, als: false,
        popAmt: 3, popVol: 3, popFrom: 3000, popFlame: 2, popHue: 'classic',
      },
    };
  }

  function tuneOf(build) {
    const L = limits(build);
    const out = Object.assign({}, L.defaults);
    const t = build.tune || {};
    for (const k of ['boost', 'afr', 'timing', 'revLimit', 'launch', 'final', 'pressure', 'popAmt', 'popVol', 'popFrom', 'popFlame']) {
      if (Number.isFinite(t[k])) out[k] = clamp(t[k], L[k][0], L[k][1]);
    }
    if (Array.isArray(t.gears)) out.gears = out.gears.map((g, i) => (Number.isFinite(t.gears[i]) ? clamp(t.gears[i], L.gear[0], L.gear[1]) : g));
    out.lc = L.can.lc && t.lc !== false;
    out.pops = L.can.pops && (t.pops === 1 || t.pops === 2) ? t.pops : 0;
    out.als = L.can.als && t.als === true;
    if (POP_HUES.includes(t.popHue)) out.popHue = t.popHue;
    // These pick steps from a list, so they are always whole.
    for (const k of ['popAmt', 'popVol', 'popFlame']) out[k] = Math.round(out[k]);
    return out;
  }

  // Stock torque curve, factory boost already included.
  function baseTorque(eng, rpm) {
    const tqAtHp = (eng.hp * NM_HP) / eng.hpRpm;
    const peak = Math.max(eng.tq, tqAtHp);
    const low = eng.asp === 'turbo' ? 0.55 : eng.asp === 'sc' ? 0.85 : 0.72;
    if (rpm <= eng.tqRpm) return peak * lerp(low, 1, smooth(1200, eng.tqRpm, rpm));
    if (rpm <= eng.hpRpm) return lerp(peak, tqAtHp, (rpm - eng.tqRpm) / Math.max(1, eng.hpRpm - eng.tqRpm));
    return tqAtHp * lerp(1, 0.8, clamp((rpm - eng.hpRpm) / 1500, 0, 1.4));
  }

  function makeSpec(build) {
    const car = DATA.CAR[build.carId];
    const eng = DATA.ENGINE[build.engineId];
    const t = tuneOf(build);
    const L = limits(build);
    const bs = boostSetup(build, eng);
    const ind = bs.ind;
    const ecu = lvl(build, 'ecu');
    const rotary = eng.layout === 'R2' || eng.layout === 'R3';
    const cams = lvl(build, 'cams'), crank = lvl(build, 'crank');
    const ic = lvl(build, 'intercooler'), water = lvl(build, 'waterinj');
    // E85 and methanol only run properly on a tuned ECU.
    const fuelType = ecu ? lvl(build, 'fueltype') : Math.min(1, lvl(build, 'fueltype'));
    const bolt =
      1 + [0, 0.025, 0.045, 0.07][lvl(build, 'intake')] + [0, 0.02, 0.04, 0.065][lvl(build, 'manifold')] +
      [0, 0.025, 0.05, 0.08][lvl(build, 'headers')] + [0, 0.02, 0.04, 0.06][lvl(build, 'exhaust')] +
      [0, 0.04, 0.07, 0.1][ecu] + [0, 0.04, 0.09, 0.14][lvl(build, 'head')] + [0, 0.07, 0.15][lvl(build, 'block')] +
      [0, 0.012, 0.022, 0.032][lvl(build, 'throttle')] + [0, 0.008, 0.018][lvl(build, 'muffler')] +
      [0, 0.008, 0.015][lvl(build, 'ignition')] + [0, 0.02, ecu ? 0.05 : 0, ecu ? 0.08 : 0][lvl(build, 'fueltype')];
    const afrBest = ind.kind === 'na' ? 12.6 : 11.8;
    const afrF = 1 - 0.018 * (t.afr - afrBest) * (t.afr - afrBest);
    const timF = 1 + 0.008 * t.timing;

    // Boost against rpm: what the engine left the factory with, and what it makes now.
    const curve = (boost, type, spool) => (rpm) => {
      if (!boost) return 0;
      const r = clamp(rpm / eng.redline, 0, 1);
      if (type === 'factorysc') return boost * lerp(0.65, 1, r);
      if (type === 'roots') return boost * lerp(0.75, 1, r);
      if (type === 'screw') return boost * lerp(0.65, 1, r);
      if (type === 'cent') return boost * lerp(0.2, 1, Math.pow(r, 1.6));
      return boost * lerp(0.1, 1, smooth(spool - 1600, spool + 300, rpm));
    };
    const stockSpool = Math.min(3200, eng.tqRpm);
    const stockBoostAt = curve(eng.boost, eng.asp === 'sc' ? 'factorysc' : 'turbo', stockSpool);
    const scType = ind.factory && ind.blower === eng.blower ? 'factorysc' : ind.blower;
    const boostAt = curve(ind.kind === 'na' ? 0 : t.boost, ind.kind === 'sc' ? scType : 'turbo', bs.spool);

    // How much of each bar actually reaches the engine as oxygen.
    const changed = !ind.factory || ind.mm || Math.abs(t.boost - eng.boost) > 0.005 || ic;
    const eff = changed
      ? [0.68, 0.76, 0.84, 0.92][ic] + 0.08 - ({ roots: 0.06, screw: 0.02 }[ind.blower] || 0) + (ind.type === 'compound' ? 0.02 : 0)
      : 0.76;
    // A belt-driven blower takes power to turn.
    const drag = (type, boost) => ({ roots: 0.03 + 0.025 * boost, screw: 0.02 + 0.018 * boost, cent: 0.012 * boost }[type] || 0);
    const parasitic = ind.kind === 'sc' ? drag(ind.blower, t.boost) : 0;
    const beltF = (1 - parasitic) / (1 - (eng.asp === 'sc' ? drag(eng.blower, eng.boost) : 0));

    // Knock: more boost than the fuel and cooling can stand.
    // Two stages of compression with a cooler between them resist knock a little better.
    const knockLimit = ind.kind === 'na' ? 0 : eng.boost + [0.8, 1.9, 2.0, 2.9][fuelType] + [0, 0.1, 0.2, 0.35][ic] + (ind.type === 'compound' ? 0.4 : 0) +
      [0, 0.25, 0.45][water] + [0, 0, 0.25, 0.3][lvl(build, 'pistons')] - Math.max(0, t.timing) * 0.06;
    const knockOver = ind.kind === 'na' ? 0 : Math.max(0, t.boost - knockLimit);
    const sparkLimit = [Math.max(1.5, eng.boost + 0.5), Math.max(2.4, eng.boost + 1), 9][lvl(build, 'ignition')];
    const sparkOver = Math.max(0, t.boost - sparkLimit);
    const knockF = ecu >= 2 ? 1 - Math.min(0.12, knockOver * 0.08) : 1; // a good ECU pulls timing to save the engine

    // At the same boost a bigger turbo chokes the exhaust less, so it makes more up top.
    const breathe = ind.kind === 'turbo' && ind.mm ? clamp((ind.mm - KIT_MM[ind.type]) * 0.003, -0.05, 0.14) : 0;

    const rawTorque = (rpm) => {
      const turboF = 1 + breathe * smooth(bs.spool, eng.redline, rpm) * Math.min(1, boostAt(rpm));
      const camF = 1 + [0, 0.06, 0.12, 0.19][cams] * smooth(eng.tqRpm - 1000, eng.redline, rpm) - [0, 0.01, 0.04, 0.08][cams] * (1 - smooth(1500, eng.tqRpm, rpm));
      const boostF = (ATM + boostAt(rpm) * eff) / (ATM + stockBoostAt(rpm) * eff);
      const sparkF = sparkOver && rpm > eng.tqRpm * 0.8 ? 1 - Math.min(0.3, sparkOver * 0.35) : 1;
      return baseTorque(eng, rpm) * bolt * camF * boostF * turboF * beltF * afrF * timF * knockF * sparkF;
    };

    let rawHp = 0;
    for (let r = 2000; r <= t.revLimit; r += 100) rawHp = Math.max(rawHp, (rawTorque(r) * r) / NM_HP);
    const fuelCap = (eng.hp * [1.3, 1.75, 2.7, 4.2][lvl(build, 'fuel')]) / [1, 1, 1.35, 2][lvl(build, 'fueltype')];
    const flowCap = bs.flow * [1, 1, 1.07, 1.1][fuelType];
    const nosHp = [0, 50, 100, 200][lvl(build, 'nitrous')];
    // A compressor past its limit does not stop dead: the last bit of extra boost is worth little.
    const choke = (hp) => (hp > flowCap ? flowCap + (hp - flowCap) * 0.12 : hp);
    const torque = (rpm) => {
      const raw = rawTorque(rpm), r = Math.max(rpm, 1000);
      return Math.min((choke((raw * r) / NM_HP) * NM_HP) / r, (fuelCap * NM_HP) / r);
    };

    let hp = 0, hpRpm = 0, tq = 0, tqRpm = 0;
    for (let r = 1500; r <= t.revLimit; r += 50) {
      const v = torque(r), p = (v * r) / NM_HP;
      if (p > hp) { hp = p; hpRpm = r; }
      if (v > tq) { tq = v; tqRpm = r; }
    }

    const strength =
      eng.strength * [1, 1.35, 1.85, 2.9][Math.min(lvl(build, 'pistons'), lvl(build, 'rods'))] * (1 + 0.06 * crank) *
      (ind.kind === 'na' ? 1 : [1, 1.06, 1.14][lvl(build, 'gasket')]);
    // Fraction of safe load at full throttle; above 1 the engine is wearing out.
    const overRev = Math.max(0, t.revLimit - L.safeRedline) / 600;
    const lean = Math.max(0, t.afr - (afrBest + 0.6));
    const load = (hp / strength) * (1 + 0.035 * Math.max(0, t.timing) + 0.12 * lean) * (1 + knockOver * (ecu >= 2 ? 0.25 : 0.5)) + overRev * 0.35;

    // Heat made at full throttle against what the cooling can carry away. Over 1 it overheats if you stay on it.
    const extra = Math.max(0, t.boost - eng.boost);
    const charge = ind.kind === 'na' ? 0 : extra * 0.18 * [1, 0.85, 0.7, 0.55][ic] * ({ roots: 1.35, screw: 1.15, cent: 0.9 }[ind.blower] || (ind.type === 'compound' ? 1.25 : 1));
    const heat = Math.pow(Math.max(1, hp / eng.hp), 0.65) * (1 + charge) *
      (1 + [0, 0.02, 0.04, 0.07][cams] + [0, 0.01, 0.02, 0.03][lvl(build, 'pistons')] + Math.max(0, t.timing) * 0.012 + lean * 0.1 + overRev * 0.06) *
      (t.als ? 1.15 : 1) * (t.pops === 2 ? 1.04 : 1);
    const cooling = 1.2 + [0, 0.25, 0.5, 0.85][lvl(build, 'radiator')] + [0, 0.12, 0.24, 0.36][lvl(build, 'oilcooler')] +
      [0, 0.1, 0.18][water] + [0, 0, 0.1, 0.2][fuelType];
    const heatRatio = heat / cooling;

    // Race cams overlap the valves, which is what makes an idle lope; a lighter, heavier-hitting crank adds to it.
    const lope = clamp([0, 0.1, 0.55, 1][cams] + [0, 0.05, 0.15, 0.25][crank] + (rotary && cams >= 2 ? 0.25 : 0), 0, 1.25);

    const drive = lvl(build, 'awd') ? 'AWD' : car.drive;
    const kg = car.kg * [1, 0.95, 0.9, 0.83][lvl(build, 'weight')] + (lvl(build, 'awd') && car.drive !== 'AWD' ? 70 : 0) + (DATA.GEARSETS[lvl(build, 'gearset')] || { kg: 0 }).kg;
    const psi = t.pressure * 14.504;
    const mu = [1.06, 1.17, 1.3, 1.58][lvl(build, 'tires')] * (1 - Math.pow((psi - 24) / 50, 2));
    const susp = lvl(build, 'susp');
    const driveShare = drive === 'AWD' ? 1.08 : drive === 'RWD' ? 0.78 + susp * 0.02 : 0.6 + susp * 0.012;
    const clutchCap = lvl(build, 'clutch') ? [0, 800, 1300, 2800][lvl(build, 'clutch')] : Math.max(eng.tq, DATA.ENGINE[car.engine].tq) * 1.35;
    // A bigger wheel takes longer to get moving.
    const mm = ind.type === 'compound' ? ind.mm * 0.65 : ind.mm || 50;

    return {
      loud: lvl(build, 'exhaust') + (lvl(build, 'muffler') === 2 ? 1 : 0),
      car, eng, tune: t, build, torque, boostAt, spool: bs.spool, induction: ind.kind, setup: ind, boostMax: bs.max, ecuCapped: !!bs.ecuCapped,
      hp: Math.round(hp), hpRpm, tq: Math.round(tq), tqRpm, rawHp: Math.round(rawHp), fuelLimited: rawHp > fuelCap + 1,
      fuelCap: Math.round(fuelCap), flowCap, choked: rawHp > flowCap * 1.02, knockLimit, knockOver, sparkOver,
      strength: Math.round(strength), load, heat, cooling, heatRatio, lope, nosHp, nosTime: [0, 5, 6, 7][lvl(build, 'nitrous')],
      kg: Math.round(kg), drive, mu, grip: mu * driveShare * (1 + [0, 0.03, 0.06, 0.1][susp]),
      clutchCap: Math.max(clutchCap, 0), shiftTime: [0.34, 0.24, 0.15, 0.08][lvl(build, 'gearbox')] * (DATA.GEARSETS[lvl(build, 'gearset')] || { shift: 1 }).shift,
      revRate: [1, 1.2, 1.4, 1.65][lvl(build, 'flywheel')] * (1 + 0.07 * crank),
      idle: eng.idle + 60 * cams + Math.round(80 * lope),
      response: eng.response * [1, 1.03, 1.06, 1.1][lvl(build, 'throttle')] * (ind.kind === 'turbo' && !(ind.factory && !ind.mm) ? 0.92 : 1),
      lagRate: 4.6 * Math.pow(50 / mm, 1.1),
      // Share of boosted torque still there before the turbo has caught up.
      offBoost: ind.factory && !ind.mm ? 0.82 : clamp(0.86 - (mm - 50) * 0.004, 0.64, 0.86),
      // What the speakers need to know.
      sound: {
        exhaust: lvl(build, 'exhaust'), muffler: lvl(build, 'muffler'), kind: ind.kind, type: ind.type, mm, count: ind.count,
        blower: ind.blower, wastegate: ind.wastegate, bov: ind.bov, boost: t.boost, intake: lvl(build, 'intake'), lope, whine: lvl(build, 'gearbox') >= 2 || lvl(build, 'gearset') === 1,
      },
      revLimit: t.revLimit, safeRedline: L.safeRedline, gears: t.gears, final: t.final, cda: car.cda,
      launchControl: t.lc, pops: t.pops, als: t.als,
      // How the exhaust performs: how often, how loud (a volume factor), how long the flames and what colour.
      pop: { amt: t.popAmt, gain: POP_GAIN[t.popVol], from: t.popFrom, size: POP_SIZE[t.popFlame], hue: t.popHue },
    };
  }

  // Coolant moves toward a temperature set by how hard the engine works and how well it is cooled.
  function thermal(spec, temp, load, rev, dt) {
    const target = Math.min(135, 82 + load * (16 + Math.max(0, spec.heatRatio - 1) * 80) + rev * 6);
    return temp + (target - temp) * Math.min(1, dt * (target > temp ? 0.075 : 0.06));
  }
  // Damage per second from running this hot.
  const cooked = (temp) => Math.max(0, temp - COOKING) / 90;
  // The hunt of a lumpy idle, in rpm.
  const loping = (time) => 85 * Math.sin(time * 14.5) + 55 * Math.sin(time * 23 + 1.3);

  // A foot takes time to travel: that is what separates a blip from flooring it.
  const pedalTo = (pedal, gas, dt) => pedal + clamp(gas - pedal, -8 * dt, 2.6 * dt);

  // With nothing to turn but itself, an engine climbs hardest mid-range and falls back under its own friction.
  function freeRev(spec, rpm, pedal, cap, time, dt) {
    if (pedal < 0.02 && rpm < spec.idle + 250) {
      const hunt = spec.lope ? spec.lope * loping(time) : 0;
      return rpm + clamp(spec.idle + hunt - rpm, -4000 * dt, 4000 * dt);
    }
    const open = Math.pow(pedal, 1.4);
    const quick = Math.pow(spec.revRate * spec.response, 0.75);
    const x = clamp((rpm - spec.idle) / Math.max(1, cap - spec.idle), 0, 1);
    const target = spec.idle + open * (cap - spec.idle);
    const rate = target > rpm
      ? (1700 + 2500 * open) * (0.8 + 0.35 * Math.sin(Math.PI * x)) * quick
      : (900 + rpm * 0.5) * Math.sqrt(quick);
    return rpm + clamp(target - rpm, -rate * dt, rate * dt);
  }

  // Exhaust gas temperature: revs and load heat it, and fuel burning in the manifold far more.
  const exhaustTemp = (o) => 300 + o.rev * o.rev * 430 + o.load * (260 + o.boost * 87 + (o.afr - 12) * 18 - o.timing * 6) + (o.limiter ? 130 : 0) + (o.lit ? 460 : 0);

  // Gear -1 is reverse, geared like first.
  const gearRatio = (spec, gear) => spec.gears[gear < 0 ? 0 : gear - 1];
  const wheelRpm = (spec, v, gear) => (gear ? (v / (2 * Math.PI * WHEEL_R)) * 60 * gearRatio(spec, gear) * spec.final : 0);

  // RPM at which the next gear starts pulling harder than this one.
  function shiftPoint(spec, gear) {
    if (gear < 1 || gear >= spec.gears.length) return spec.revLimit;
    const memo = spec.shiftMemo || (spec.shiftMemo = []);
    if (!memo[gear]) memo[gear] = findShiftPoint(spec, gear);
    return memo[gear];
  }

  function findShiftPoint(spec, gear) {
    const step = spec.gears[gear] / spec.gears[gear - 1];
    for (let r = Math.max(3000, spec.tqRpm); r < spec.revLimit - 50; r += 50) {
      if (spec.torque(r * step) * step > spec.torque(r) * 1.01) return r;
    }
    return spec.revLimit - 120;
  }

  function performanceIndex(spec) {
    const pw = spec.hp / (spec.kg / 1000);
    return Math.round(100 + pw * 1.1 * (0.75 + 0.25 * spec.grip) + spec.nosHp * 0.25);
  }

  // Rating classes, slowest first. A car can only drag race and enter cups in its own.
  const CLASSES = ['D', 'C', 'B', 'A', 'S', 'X'];
  const CLASS_FROM = [0, 280, 350, 430, 520, 640];
  const classOf = (pi) => CLASSES[CLASS_FROM.filter((from) => pi >= from).length - 1];

  class Vehicle {
    constructor(spec) {
      this.spec = spec;
      this.x = 0; this.v = 0; this.gear = 1; this.rpm = spec.idle; this.boost = 0;
      this.shiftT = 0; this.nos = spec.nosTime; this.stress = 0; this.blown = false;
      this.spin = 0; this.slipping = true; this.clutchSlip = false; this.limiter = false; this.nosOn = false;
      this.open = false; this.stalled = false; this.restart = 0; this.overRev = false;
      this.temp = WARM; this.fan = false; this.time = 0; this.pedal = 0;
      this.back = false; // rolling backwards: `v` stays a speed and this gives its direction
    }

    // Put the box in a gear (-1 reverse, 0 neutral). The caller checks the clutch is down.
    select(gear) {
      if (gear < -1 || gear > this.spec.gears.length || gear === this.gear) return false;
      // It won't go from one direction to the other while the car is still rolling.
      if (gear && (gear < 0) !== this.back && this.v > 0.8) return false;
      if (gear) this.back = gear < 0;
      this.gear = gear;
      this.shiftT = 0;
      this.open = true; // the clutch has to take up again
      return true;
    }

    // Rolling with nothing driving the wheels.
    coast(dt, brake) {
      const s = this.spec;
      const drag = 0.5 * 1.2 * s.cda * this.v * this.v + (this.v > 0.1 ? 0.013 * s.kg * 9.81 : 0);
      this.v = Math.max(0, this.v - (drag / s.kg + (brake ? braking(s) : 0)) * dt);
      this.travel(dt);
      this.spin = Math.max(0, this.spin - 6000 * dt);
    }

    travel(dt) { this.x += (this.back ? -this.v : this.v) * dt; }

    // The clutch comes up: stall, spin the tyres, or over-rev, depending on how the revs match the road.
    engage(gas, manual) {
      const s = this.spec, wrpm = wheelRpm(s, this.v, this.gear);
      this.slipping = wrpm < this.rpm;
      if (manual) {
        // Too tall a gear to pull away in, or nothing keeping the engine turning.
        if (wrpm < 500 && (this.gear >= 4 || (!gas && this.rpm < 1700))) { this.stall(); return; }
        if (wrpm > s.safeRedline + 400) {
          this.overRev = true;
          this.stress += (wrpm - s.safeRedline) / 2500;
          if (this.stress > 1.5 || wrpm > s.safeRedline * 1.3) this.blown = true;
          this.rpm = wrpm;
          return;
        }
      }
      if (gas && this.gear <= 2 && this.v < 8 && this.rpm > wrpm + 2400) this.spin = (this.rpm - wrpm - 2400) * (this.gear === 1 ? 0.6 : 0.2);
    }

    stall() { this.stalled = true; this.restart = 0; }

    // Nothing connected to the wheels: the engine chases the throttle, up to `cap`.
    revFree(dt, gas, cap) {
      const s = this.spec;
      this.pedal = pedalTo(this.pedal, gas, dt);
      this.rpm = freeRev(s, this.rpm, this.pedal, cap, this.time, dt);
      this.limiter = gas > 0 && cap === s.revLimit && this.rpm > s.revLimit - 60;
      if (this.limiter) this.rpm = s.revLimit - 250;
      // A rev limit set past what the valvetrain can take wears it, load or no load.
      if (this.rpm > s.safeRedline + 100) {
        this.stress += (dt * (this.rpm - s.safeRedline)) / 1500;
        if (this.stress > 1.5) this.blown = true;
      }
      this.updateBoost(dt, s.als ? gas : this.pedal * 0.7);
    }

    rolling(v) {
      this.v = v;
      this.back = false;
      this.gear = 1;
      while (this.gear < this.spec.gears.length && wheelRpm(this.spec, v, this.gear) > this.spec.tqRpm) this.gear++;
      this.rpm = Math.max(this.spec.idle, wheelRpm(this.spec, v, this.gear));
      this.slipping = false;
    }

    // Paddle or lever shift. `neutral` allows going below first.
    shift(dir, neutral) {
      const s = this.spec;
      // From reverse the only way is up, and select() wants the car stopped.
      if (this.gear < 0) return dir > 0 && this.select(neutral ? 0 : 1);
      const next = clamp(this.gear + dir, neutral ? 0 : 1, s.gears.length);
      if (next === this.gear || this.shiftT > 0) return false;
      // The paddle box refuses a downshift that would buzz the engine.
      if (next && wheelRpm(s, this.v, next) > s.safeRedline + 400) return false;
      const fromNeutral = !this.gear;
      this.gear = next;
      this.shiftT = fromNeutral || !next ? 0 : s.shiftTime;
      return true;
    }

    // input: {gas: 0..1, brake: bool, nos: bool, held: bool (two-step, or staged on the line), manual: bool, clutch: bool}
    step(dt, input) {
      this.time += dt;
      this.drive(dt, input);
      const running = !this.blown && !this.stalled;
      const pulling = this.gear && !input.held && !(input.manual && input.clutch);
      this.heat(dt, running ? (input.gas || 0) * (pulling ? 1 : 0.3) : 0);
    }

    heat(dt, load) {
      const s = this.spec;
      this.temp = thermal(s, this.temp, load, Math.min(1, this.rpm / s.revLimit), dt);
      if (this.temp > 94) this.fan = true;
      else if (this.temp < 87) this.fan = false;
      // The fan only makes a difference when the engine is not working hard.
      if (this.fan && load < 0.3) this.temp -= dt * 0.5;
      if (this.temp > COOKING && !this.blown) {
        this.stress += dt * cooked(this.temp);
        if (this.stress > 1.5) this.blown = true;
      }
    }

    drive(dt, input) {
      const s = this.spec;
      const manual = !!input.manual;
      const gas = this.blown || this.stalled ? 0 : input.gas || 0;
      this.nosOn = false;
      this.limiter = false;
      this.clutchSlip = false;
      this.overRev = false;

      if (this.stalled && manual) {
        // Clutch down and hold a moment to fire it up again.
        this.restart = input.clutch ? this.restart + dt : 0;
        this.rpm = Math.max(0, this.rpm - 5000 * dt);
        if (this.restart > 0.6) { this.stalled = false; this.rpm = s.idle; }
        this.coast(dt, input.brake);
        return;
      }

      if (input.held) {
        this.revFree(dt, gas, s.launchControl ? s.tune.launch : s.revLimit);
        this.slipping = true;
        this.spin = 0;
        return;
      }

      if (!this.gear || (manual && input.clutch)) {
        this.revFree(dt, gas, manual && input.clutch && this.v < 1 && s.launchControl ? s.tune.launch : s.revLimit);
        this.open = true;
        this.slipping = true;
        this.coast(dt, input.brake);
        return;
      }
      if (this.open) {
        this.open = false;
        this.engage(gas, manual);
        if (this.stalled) return;
      }

      this.pedal = gas;
      const ratio = gearRatio(s, this.gear) * s.final;
      const wrpm = wheelRpm(s, this.v, this.gear);
      let force = 0;

      if (this.shiftT > 0) {
        this.shiftT -= dt;
        this.rpm += clamp(Math.max(s.idle, wrpm) - this.rpm, -14000 * dt, 14000 * dt);
      } else {
        if (this.slipping) {
          // Clutch is feeding in: engine speed bleeds toward the hook-up point.
          const hook = gas > 0 ? Math.min(s.tqRpm * 0.8, s.revLimit * 0.6) : s.idle;
          this.rpm += clamp(hook - this.rpm, -3200 * dt, (gas > 0 ? 6000 * s.revRate : 0) * dt);
          if (wrpm >= this.rpm) this.slipping = false;
        }
        if (!this.slipping) {
          this.rpm = Math.max(s.idle, wrpm + this.spin);
          if (wrpm < IDLE * 1.4) this.slipping = true;
        }
        if (this.rpm >= s.revLimit && gas > 0) {
          this.limiter = true;
          this.rpm = s.revLimit - Math.random() * 180;
        } else if (gas > 0) {
          let torque = s.torque(this.rpm) * gas;
          const spool = s.induction === 'turbo' ? lerp(s.offBoost, 1, Math.min(1, this.boost / Math.max(0.07, s.tune.boost))) : 1;
          torque *= spool;
          if (input.nos && this.nos > 0 && s.nosHp && this.rpm > 2500) {
            torque += (s.nosHp * NM_HP) / Math.max(this.rpm, 3000);
            this.nos = Math.max(0, this.nos - dt);
            this.nosOn = true;
          }
          if (torque > s.clutchCap) { this.clutchSlip = true; torque = s.clutchCap * 0.82; this.rpm = Math.min(s.revLimit, this.rpm + 2500 * dt); }
          force = (torque * ratio * 0.86) / WHEEL_R;
        } else {
          force = this.v > 1 ? -(this.rpm / s.revLimit) * ratio * 60 : 0;
        }
      }

      const grip = s.grip * s.kg * 9.81 * (1 + Math.min(this.v / 110, 0.35));
      if (force > grip) {
        const excess = force / grip - 1;
        force = grip * clamp(1 - excess * 0.18, 0.8, 1);
        this.spin = Math.min(s.revLimit - wrpm, this.spin + excess * 5000 * dt);
      } else {
        this.spin = Math.max(0, this.spin - 6000 * dt);
      }

      const drag = 0.5 * 1.2 * s.cda * this.v * this.v + (this.v > 0.1 ? 0.013 * s.kg * 9.81 : 0);
      const inertia = s.kg * (1.04 + 0.0018 * ratio * ratio / s.revRate);
      let a = (force - drag) / inertia;
      if (input.brake) a -= braking(s);
      this.v = Math.max(0, this.v + a * dt);
      this.travel(dt);
      this.updateBoost(dt, this.shiftT > 0 ? gas * 0.4 : gas);

      if (gas > 0.5 && s.load > 1 && this.rpm > s.tqRpm * 0.8) {
        this.stress += dt * (s.load - 1) * (this.nosOn ? 1.6 : 1);
        if (this.stress > 1.5) this.blown = true;
      } else if (this.nosOn && (s.hp + s.nosHp) > s.strength) {
        this.stress += dt * ((s.hp + s.nosHp) / s.strength - 1);
        if (this.stress > 1.5) this.blown = true;
      }

      // Rolling to a stop in gear with the clutch up stalls it.
      if (manual && gas <= 0 && wheelRpm(s, this.v, this.gear) < 520 && this.rpm <= s.idle + 80) this.stall();
    }

    updateBoost(dt, gas) {
      const s = this.spec;
      let target = gas > 0 ? s.boostAt(this.rpm) * gas : 0;
      // Anti-lag keeps the turbine lit while the throttle is shut.
      if (s.als && this.rpm > 3000) target = Math.max(target, s.boostAt(this.rpm) * 0.7);
      // With no blow-off valve the trapped air stalls the compressor, so it loses speed faster.
      const k = s.induction === 'sc' ? 20 : target > this.boost ? s.lagRate : s.als ? 1.5 : s.sound.bov === 2 ? 14 : 9;
      this.boost += (target - this.boost) * Math.min(1, k * dt);
    }
  }

  /*
   * The engine room: start it, rev it, row through the gears with the wheels on rollers.
   * Wraps a Vehicle and works out what the gauges read.
   */
  class Bench {
    constructor(spec) {
      this.spec = spec;
      this.car = new Vehicle(spec);
      this.car.gear = 0;
      this.state = 'off'; // 'off' | 'crank' | 'on'
      this.rpm = 0; this.t = 0; this.cranking = 0; this.throttle = 0;
      this.car.temp = 42; this.coolant = 42; this.oil = 38; this.egt = 24; this.fan = false;
      this.afr = null; this.oilBar = 0; this.knock = false;
    }

    start() {
      if (this.state !== 'off' || this.car.blown) return false;
      this.car.gear = 0;
      this.state = 'crank';
      this.cranking = 0.85;
      return true;
    }

    stop() {
      this.state = 'off';
      this.car.boost = 0;
    }

    // input: {gas, brake}. Returns '', 'started' or 'blown'.
    step(dt, input) {
      const s = this.spec, car = this.car;
      const gas = input.gas || 0;
      let event = '';
      this.t += dt;

      if (this.state === 'crank') {
        this.cranking -= dt;
        this.rpm = 240 + Math.sin(this.t * 38) * 55;
        car.coast(dt, input.brake);
        if (this.cranking <= 0) {
          this.state = 'on';
          car.rpm = s.idle + 900; // the flare as it catches
          event = 'started';
        }
      } else if (this.state === 'off') {
        this.rpm = Math.max(0, this.rpm - 2600 * dt);
        car.boost = Math.max(0, car.boost - 2 * dt);
        car.coast(dt, input.brake);
      } else {
        car.step(dt, { gas, brake: input.brake });
        this.rpm = car.rpm;
        if (car.blown) { this.stop(); event = 'blown'; }
      }
      this.throttle = this.state === 'on' ? car.pedal : 0;
      this.sense(dt);
      return event;
    }

    // Crank power and torque at this instant.
    get torque() {
      if (this.state !== 'on' || this.throttle <= 0 || this.car.limiter) return 0;
      const s = this.spec, want = s.boostAt(this.rpm);
      const lag = s.induction === 'turbo' && want > 0 ? lerp(s.offBoost, 1, Math.min(1, this.car.boost / want)) : 1;
      return s.torque(this.rpm) * this.throttle * lag + (this.car.nosOn ? (s.nosHp * NM_HP) / Math.max(this.rpm, 3000) : 0);
    }

    get hp() { return (this.torque * this.rpm) / NM_HP; }
    get health() { return Math.max(0, 1 - this.car.stress / 1.5); }

    sense(dt) {
      const s = this.spec, car = this.car, t = s.tune;
      const on = this.state === 'on', gas = this.throttle;
      const rev = this.rpm / s.revLimit;
      const load = !on ? 0 : car.gear && !car.open ? gas : gas * 0.35;
      // The car works out its own temperature while it runs; switched off it just cools.
      if (!on) car.temp += (24 - car.temp) * dt * 0.015;
      this.coolant = car.temp;
      this.fan = on && car.fan;
      const oilHeat = on ? this.coolant + 4 + load * 22 + rev * 14 - (s.cooling - 1.2) * 8 : 24;
      this.oil += (oilHeat - this.oil) * dt * (on ? 0.05 : 0.012);

      const lit = s.als && gas <= 0 && this.rpm > 3000;
      const cut = car.limiter || (gas <= 0 && this.rpm > s.idle + 900);
      this.afr = !on ? null : lit ? 10.4 : cut ? null : gas > 0.5 ? t.afr : 14.7;
      const egt = !on ? 24 : exhaustTemp({ rev, load, boost: car.boost, afr: this.afr || 12, timing: t.timing, limiter: car.limiter, lit });
      this.egt += (egt - this.egt) * dt * (egt > this.egt ? 1.6 : 0.6);
      this.oilBar = on ? Math.min(6.2, 1.1 + rev * 5.4) * (1 - Math.max(0, this.oil - 100) * 0.004) : this.state === 'crank' ? 0.6 : 0;
      const best = s.induction === 'na' ? 12.6 : 11.8;
      this.knock = on && gas > 0.5 && this.rpm > s.tqRpm * 0.7 &&
        Math.max(0, t.timing - 2) * 0.07 + Math.max(0, t.afr - best - 0.6) * 0.45 + Math.max(0, s.load - 0.97) * 2 + s.knockOver > 0.2;
    }
  }

  /*
   * Decides when the exhaust bangs, so the sound and the flame happen together.
   * input: {gas, rpm, pops (0 off, 1 street, 2 race), als, twoStep, loud (exhaust level), pop (spec.pop)}
   */
  class Crackle {
    constructor() { this.gas = 0; this.left = 0; this.wait = 0; this.size = 1; this.cool = 0; this.off = 0; }

    // What goes off on this step: 0 nothing, 1 a pop, 2 a bang.
    step(dt, input) {
      const lifted = this.gas > 0.5 && input.gas < 0.5;
      this.gas = input.gas;
      this.wait -= dt;
      this.cool -= dt;
      this.off = input.gas < 0.5 ? this.off + dt : 0; // seconds off the throttle
      const between = (a, b) => a + Math.random() * (b - a);
      const tune = input.pop || { amt: 3, from: 3000 };
      const amt = tune.amt, more = [0, 0.4, 0.65, 1, 1.45, 2][amt];
      const often = Math.min(1.6, Math.max(0.6, more));
      // Two-step fires for as long as it is held. Anti-lag only bangs for a moment after each lift.
      const lagging = input.als && input.gas < 0.5 && input.rpm > 3000 && this.off < 1.2;
      const held = input.twoStep ? (input.als ? 2 : 1) : lagging ? 2 : 0;
      if (held) {
        this.left = 0;
        if (this.wait > 0 || !amt) return 0;
        this.wait = (input.twoStep ? between(0.14, 0.24) : between(0.34, 0.6)) / Math.min(1.4, often);
        return amt < 3 ? 1 : held;
      }
      // One burst, then a few quiet seconds, so weaving through traffic isn't a firing range.
      if (lifted && this.cool <= 0) {
        const most = input.pops ? (input.pops === 2 ? 4 : 2) : input.loud >= 2 && input.rpm > 4200 ? 1 : 0;
        const burst = Math.round(most * more);
        if (burst && input.rpm > tune.from) {
          this.left = burst;
          this.size = input.pops === 2 ? 2 : 1;
          this.wait = 0.05;
          this.cool = 2.6 / often;
          return 0;
        }
      }
      if (!this.left) return 0;
      if (input.gas > 0.5 || input.rpm < 1800) { this.left = 0; return 0; }
      if (this.wait > 0) return 0;
      this.left--;
      this.wait = between(0.09, this.size === 2 ? 0.24 : 0.2);
      return Math.random() < (this.size === 2 ? [0, 0.1, 0.2, 0.3, 0.45, 0.6] : [0, 0.04, 0.08, 0.15, 0.25, 0.4])[amt] ? 2 : 1;
    }
  }

  /*
   * A chassis dyno: while the throttle is held the rollers let the revs climb at a steady rate,
   * so power and torque are measured at every rpm. Lifting ends the pull.
   */
  class DynoPull {
    constructor(spec) {
      this.spec = spec;
      this.start = 2000;
      this.rpm = IDLE; this.boost = 0; this.stress = 0; this.blown = false;
      this.hp = 0; this.tq = 0; this.peakHp = 0; this.peakTq = 0; this.peakHpRpm = 0; this.peakTqRpm = 0; this.tqMark = 0;
      this.points = []; this.pulling = false; this.done = false; this.limiter = false;
      this.nos = spec.nosTime; this.nosOn = false;
      this.previous = null; // the run before this one, for comparison
      this.temp = WARM; // heat soaks from one pull into the next
    }

    // input: {gas: 0..1, nos: bool}. Returns true on the step that completes a pull.
    step(dt, input) {
      const s = this.spec;
      const gas = this.blown ? 0 : input.gas;
      let finished = false;
      this.limiter = false;
      this.nosOn = false;

      if (gas <= 0) {
        this.pulling = false;
        this.rpm = Math.max(this.blown ? 0 : IDLE, this.rpm - 2600 * dt);
        this.hp = 0; this.tq = 0;
      } else {
        if (!this.pulling) {
          // A fresh press starts a new run from the bottom.
          if (this.rpm > this.start + 80) { this.rpm = Math.max(this.start, this.rpm - 5200 * dt); this.updateBoost(dt, 0); return false; }
          this.rpm += 5200 * dt;
          if (this.rpm >= this.start) {
            this.rpm = this.start;
            this.pulling = true; this.done = false;
            if (this.points.length > 20) this.previous = { points: this.points, peakHp: this.peakHp, peakTq: this.peakTq };
            this.points = []; this.peakHp = 0; this.peakTq = 0; this.tqMark = 0; this.stress = 0; this.nos = s.nosTime;
            this.temp = Math.min(this.temp, 100); // the shop fan gets it most of the way back
          }
        } else if (!this.done) {
          this.rpm += ((s.revLimit - this.start) / 6.5) * dt;
          if (this.rpm >= s.revLimit) { this.rpm = s.revLimit; this.done = true; finished = true; }
        } else {
          this.limiter = true;
          this.rpm = s.revLimit - Math.random() * 180;
        }
        if (this.pulling) {
          const want = s.boostAt(this.rpm) * gas;
          const lag = s.induction === 'turbo' && want > 0 ? lerp(Math.min(0.9, s.offBoost + 0.04), 1, Math.min(1, this.boost / want)) : 1;
          let torque = s.torque(this.rpm) * gas * lag;
          if (input.nos && this.nos > 0 && s.nosHp && this.rpm > 2500) {
            torque += (s.nosHp * NM_HP) / Math.max(this.rpm, 3000);
            this.nos = Math.max(0, this.nos - dt);
            this.nosOn = true;
          }
          this.tq = torque;
          this.hp = (torque * this.rpm) / NM_HP;
          if (!this.limiter) {
            // Peaks are read off the pull itself, not off the limiter bouncing after it.
            this.points.push([this.rpm, this.hp, this.tq]);
            if (this.hp > this.peakHp) { this.peakHp = this.hp; this.peakHpRpm = this.rpm; }
            // The rpm only moves for a real gain, so a flat torque plateau reports where it starts. The gain
            // is counted from the last move, or a slowly climbing curve would never move it at all.
            if (this.tq > this.tqMark * 1.002) { this.tqMark = this.tq; this.peakTqRpm = this.rpm; }
            this.peakTq = Math.max(this.peakTq, this.tq);
          }
          // Same rule as on the road: over the internals' rating, the engine is on borrowed time.
          const over = s.load > 1 && this.rpm > s.tqRpm * 0.8 ? s.load - 1
            : this.nosOn && s.hp + s.nosHp > s.strength ? (s.hp + s.nosHp) / s.strength - 1 : 0;
          if (over > 0) this.stress += dt * over * (this.nosOn ? 1.6 : 1);
          this.stress += dt * cooked(this.temp);
          if (this.stress > 1.5) { this.blown = true; this.pulling = false; finished = false; }
        }
      }
      this.temp = thermal(s, this.temp, this.pulling ? gas : 0, Math.min(1, this.rpm / s.revLimit), dt);
      this.updateBoost(dt, gas);
      return finished;
    }

    updateBoost(dt, gas) {
      const target = gas > 0 ? this.spec.boostAt(this.rpm) * gas : 0;
      const k = this.spec.induction === 'sc' ? 20 : target > this.boost ? this.spec.lagRate : 9;
      this.boost += (target - this.boost) * Math.min(1, k * dt);
    }
  }

  // Headless full-throttle pass, used for estimates and tests.
  function simulateDrag(spec, meters) {
    const v = new Vehicle(spec);
    v.rpm = spec.tune.launch;
    let t = 0, t100 = 0;
    const dt = 1 / 120;
    while (v.x < meters && t < 90 && !v.blown) {
      if (v.shiftT <= 0 && !v.slipping && v.rpm >= shiftPoint(spec, v.gear)) v.shift(1);
      v.step(dt, { gas: 1, nos: t > 1 });
      t += dt;
      if (!t100 && v.v >= 26.82) t100 = t;
    }
    return { time: t, trap: v.v * 3.6, to60: t100, blown: v.blown };
  }

  G.PHYS = { newBuild, limits, tuneOf, makeSpec, shiftPoint, performanceIndex, CLASSES, CLASS_FROM, classOf, wheelRpm, simulateDrag, Vehicle, Bench, Crackle, DynoPull, pedalTo, freeRev, exhaustTemp, boostSetup, induction, factoryType, thermal, IDLE, WARM, HOT, COOKING, clamp, lerp, NM_HP };
})(typeof module === 'object' ? require('./data.js') : (window.G = window.G || {}));
if (typeof module === 'object') module.exports = require('./data.js');
