/*
 * The career rules: class ladders, cups, XP, crates and what is in them.
 * No drawing and no DOM here, so it runs in Node too: require('./career.js').
 */
(function (G) {
  'use strict';
  const { DATA, PHYS } = G;
  const { CLASSES, classOf } = PHYS;
  const CRATE_XP = 100;
  const CRATE_TYPES = ['street', 'pro', 'legend'];
  // Entry fee and the winner's purse of each class cup.
  const CUPS = { D: { fee: 1000, prize: 6000 }, C: { fee: 2500, prize: 15000 }, B: { fee: 6000, prize: 38000 }, A: { fee: 15000, prize: 90000 }, S: { fee: 32000, prize: 200000 }, X: { fee: 80000, prize: 550000 } };
  // Races you have to win to take a cup.
  const CUP_SIZE = 5;

  // ---------- prices ----------
  const nice = (n) => { const step = n < 5000 ? 50 : n < 50000 ? 100 : n < 200000 ? 500 : 1000; return Math.round(n / step) * step; };
  // The dearer the car, the dearer everything that goes on it.
  const carFactor = (carId) => Math.min(9, Math.max(1, Math.pow(DATA.CAR[carId].price / 12000, 0.45)));
  const partPrice = (part, n, carId) => (part.prices[n] ? nice(part.prices[n] * 1.6 * carFactor(carId)) : 0);
  const engineCost = (engine, carId) => nice(engine.price * 1.8 + 2500 * carFactor(carId));
  const lookPrice = (price, carId) => (price ? nice(price * Math.sqrt(carFactor(carId))) : 0);

  const specOf = (car, parts) => {
    const b = PHYS.newBuild(car);
    b.parts = Object.assign({}, b.parts, parts);
    return PHYS.makeSpec(b);
  };
  const etMemo = new Map();
  // Quarter-mile time of a driver's build.
  function etOf(id) {
    if (!etMemo.has(id)) {
      const r = DATA.RIVAL[id];
      etMemo.set(id, PHYS.simulateDrag(specOf(r.car, r.parts), 402).time);
    }
    return etMemo.get(id);
  }

  // ---------- levels and crates ----------
  const levelOf = (xp) => 1 + Math.floor(Math.sqrt(xp / 120));
  const xpAt = (level) => (level - 1) * (level - 1) * 120;

  // Adds XP and hands out what it earns: a street crate per 100 XP, a pro crate and cash per level.
  function gainXp(save, xp) {
    const before = levelOf(save.xp);
    save.xp += xp;
    save.crateXp += xp;
    const street = Math.floor(save.crateXp / CRATE_XP);
    save.crateXp -= street * CRATE_XP;
    save.crates.street += street;
    const levels = levelOf(save.xp) - before;
    save.crates.pro += levels;
    let cash = 0;
    for (let l = before + 1; l <= before + levels; l++) cash += l * 600;
    return { street, pro: levels, levels, cash };
  }

  const crateCount = (save) => CRATE_TYPES.reduce((n, t) => n + save.crates[t], 0);

  // ---------- ladders ----------
  const ladderOf = (id) => {
    for (const cls of CLASSES) {
      const step = DATA.LADDERS[cls].findIndex((r) => r.id === id);
      if (step >= 0) return { cls, step };
    }
    return null;
  };
  const rungOpen = (save, cls, i) => i === 0 || save.beaten.includes(DATA.LADDERS[cls][i - 1].id) || save.beaten.includes(DATA.LADDERS[cls][i].id);
  const rungsCleared = (save, cls) => DATA.LADDERS[cls].filter((r) => save.beaten.includes(r.id)).length;
  // XP for winning a rung: more for a faster class and a higher step.
  const rungXp = (cls, step) => 45 + CLASSES.indexOf(cls) * 25 + step * 8;

  // ---------- cups ----------
  // A cup is a knockout of twenty, so ten races open it. Each side of the bracket holds ten drivers and
  // the sides meet in the final. You start top left.
  const YOU = 'you';
  // Which names in a column of one side make each name in the next: two for a race, one for a bye.
  const LINKS = [[[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]], [[0, 1], [2], [3, 4]], [[0, 1], [2]], [[0, 1]]];
  const newCup = (cls, uid) => ({ cls, uid, round: 0, bracket: true });
  // The drivers in your way, in the order you meet them.
  const cupPath = (cls) => DATA.CUP_FIELD[cls].slice(-CUP_SIZE);
  const cupFoe = (cup) => cupPath(cup.cls)[cup.round].id;

  // The opening races of both sides. Everyone else is mixed up the same way every time.
  function bracket(cls) {
    const path = cupPath(cls).map((d) => d.id);
    const rest = [...DATA.CUP_FIELD[cls].slice(0, -CUP_SIZE), ...DATA.LADDERS[cls], ...DATA.CUP_EXTRAS[cls]].map((d) => d.id);
    let seed = 7 + CLASSES.indexOf(cls);
    for (let i = rest.length - 1; i > 0; i--) {
      seed = (seed * 48271) % 2147483647;
      const k = seed % (i + 1);
      [rest[i], rest[k]] = [rest[k], rest[i]];
    }
    const any = () => rest.pop();
    return [
      [[YOU, path[0]], [path[1], any()], [path[2], any()], [path[3], any()], [any(), any()]],
      [[any(), any()], [any(), any()], [path[4], any()], [any(), any()], [any(), any()]],
    ];
  }

  // Quarter mile and the time to leave the line together: the lower of two wins the races you are not in.
  const slowness = (id) => etOf(id) + DATA.RIVAL[id].react;
  const winner = (a, b) => (a === YOU ? a : b === YOU ? b : slowness(a) <= slowness(b) ? a : b);

  // Every column of one side, from its ten drivers to its finalist.
  function columns(matches) {
    const cols = [matches.flat()];
    for (const links of LINKS) {
      const last = cols[cols.length - 1];
      cols.push(links.map((l) => l.map((i) => last[i]).reduce(winner)));
    }
    return cols;
  }

  // A saved cup is only kept if it still makes sense.
  function cleanCup(cup, cars) {
    if (!cup || !CUPS[cup.cls] || !cars.some((c) => c.uid === cup.uid)) return null;
    // An entry saved before this bracket was paid for, so it starts at the first race.
    const round = cup.bracket ? cup.round : 0;
    return Number.isInteger(round) && round >= 0 && round < CUP_SIZE ? { cls: cup.cls, uid: cup.uid, round, bracket: true } : null;
  }

  // After a cup race: the winner goes on to the next driver, anyone else is out. The cash is returned, not added.
  function cupResult(save, won) {
    const { cls, round } = save.cup, last = round === CUP_SIZE - 1;
    if (!won) {
      save.cup = null;
      return { state: 'out', cls, round, cash: last ? CUPS[cls].fee : 0 };
    }
    if (!last) {
      save.cup.round++;
      return { state: 'through', cls, round, cash: 0 };
    }
    save.cup = null;
    save.crates.legend++;
    if (!save.trophies.includes(cls)) save.trophies.push(cls);
    return { state: 'champion', cls, round, cash: CUPS[cls].prize };
  }

  // ---------- pay ----------
  const STRETCH = { drag: { 201: 0.7, 402: 1, 804: 1.4 }, highway: { 1600: 1, 3200: 1.5, 6400: 2.2 } };
  // Highway money by traffic setting: what one cut-up is worth, and what purses and wagers are multiplied by.
  const ROAD_PAY = { off: { cut: 0, share: 0 }, light: { cut: 40, share: 0.5 }, normal: { cut: 90, share: 1 }, busy: { cut: 160, share: 1.5 } };
  const roadPay = (traffic) => ROAD_PAY[traffic] || ROAD_PAY.light;
  // Cut-ups in a row are worth up to double, and one left to the last moment half as much again.
  const cutPay = (traffic, combo, late) => Math.round(roadPay(traffic).cut * (1 + Math.min(combo - 1, 10) / 10) * (late ? 1.5 : 1));
  // What winning pays: less the second time, more over a longer run, and on the highway by the traffic.
  const purse = (driver, beaten, kind, meters, traffic) => Math.round(driver.prize * 1.2 * (beaten ? 0.6 : 1)
    * (STRETCH[kind === 'highway' ? 'highway' : 'drag'][meters] || 1) * (kind === 'highway' ? roadPay(traffic).share : 1));

  // XP for one race. Every race run to an end earns something.
  function raceXp(r, cfg) {
    if (r.reason === 'quit') return 0;
    // Distance counts for nothing on an empty road.
    if (cfg.mode === 'cruise') return Math.max(10, Math.round((r.traffic === 'off' ? 0 : r.distance / 40) + r.cuts * 3 + r.escapes * 80 + r.duelsWon * 60));
    if (!r.win) return r.reason !== 'finish' ? 10 : cfg.rival ? 25 : 15;
    if (cfg.cup) return 70 + CLASSES.indexOf(cfg.cup.cls) * 25 + cfg.cup.round * 8 + (cfg.cup.round === CUP_SIZE - 1 ? 150 : 0);
    const at = DATA.RIVALS.findIndex((x) => x.id === cfg.rival.id);
    if (cfg.pinks) return 100 + at * 30;
    const rung = cfg.mode === 'drag' && ladderOf(cfg.rival.id);
    return rung ? rungXp(rung.cls, rung.step) : 60 + at * 25;
  }

  // ---------- parts ----------
  // Parts that only mean something with the right hardware on.
  function applies(part, build) {
    const kind = PHYS.induction(build).kind;
    if (part.id === 'awd') return DATA.CAR[build.carId].drive !== 'AWD';
    if (part.id === 'turbo' || part.id === 'wastegate') return kind === 'turbo';
    if (part.id === 'blower') return kind === 'sc';
    if (part.id === 'bov' || part.id === 'intercooler') return kind !== 'na';
    return true;
  }

  // ---------- what is in a crate ----------
  // [kind, weight] for each crate, then what each kind can be worth there.
  const TABLES = {
    street: { odds: [['cash', 45], ['part', 35], ['look', 20]], cash: [500, 2000], level: 1, look: 1200 },
    pro: { odds: [['cash', 25], ['part', 45], ['look', 18], ['engine', 12]], cash: [2500, 7000], level: 2, look: 5000, engine: 12000 },
    legend: { odds: [['cash', 25], ['part', 30], ['engine', 25], ['car', 14], ['look', 6]], cash: [15000, 40000], level: 3, look: 5000, engine: 250000, car: 95000 },
  };
  const RARITY = ['common', 'rare', 'epic', 'legendary'];
  const pickFrom = (list, rng) => list[Math.floor(rng() * list.length)];

  const PRIZES = {
    cash(save, table, car, o) {
      const [a, b] = table.cash;
      const amount = Math.round((a + (b - a) * o.rng() * o.rng()) / 100) * 100;
      if (!save.unlimited) save.cash += amount;
      return { kind: 'cash', amount, rarity: RARITY[amount >= 15000 ? 2 : amount >= 2500 ? 1 : 0], name: '$' + amount.toLocaleString('en-US'), sub: 'Cash' };
    },
    // A part for the car in use, waiting to be dragged onto it.
    part(save, table, car, o) {
      const list = [];
      for (const base of DATA.PARTS) {
        // Induction, blower and gearbox are kits with a type, not steps up: they stay in the shop.
        if (['induction', 'blower', 'gearset'].includes(base.id) || !applies(base, car.build)) continue;
        const part = DATA.partFor(base, car.build.engineId);
        const level = Math.min(table.level, part.levels.length - 1);
        const owned = car.owned[part.id] || [];
        if (level > 0 && !owned.includes(level) && (car.build.parts[part.id] || 0) < level) list.push({ part, level });
      }
      if (!list.length) return null;
      const { part, level } = pickFrom(list, o.rng);
      (car.owned[part.id] || (car.owned[part.id] = [])).push(level);
      const label = part.id === 'turbo' ? DATA.TURBO_MM[level] + ' mm turbo' : part.id === 'nitrous' ? part.levels[level] + ' nitrous' : part.levels[level] + ' ' + part.name;
      return { kind: 'part', id: part.id, level, rarity: RARITY[Math.min(2, level - 1)], name: label, sub: 'Part for your ' + DATA.CAR[car.build.carId].model };
    },
    look(save, table, car, o) {
      const list = [];
      for (const [key, look] of Object.entries(o.looks)) {
        if (key === 'decalColor') continue;
        for (const it of look.items) if (it.price > 0 && it.price <= table.look && !car.looks.includes(key + ':' + it.v) && !(key === 'paint' && it.v === DATA.CAR[car.build.carId].color)) list.push({ key, it, label: look.label });
      }
      if (!list.length) return null;
      const { key, it, label } = pickFrom(list, o.rng);
      car.looks.push(key + ':' + it.v);
      // A colour has no name of its own.
      const name = !it.name ? ({ paint: 'Paint', rim: 'Rim', caliper: 'Caliper', glow: 'Underglow', xenon: 'Headlight' }[key] || label) + ' colour'
        : it.name + ' ' + label.toLowerCase();
      return { kind: 'look', key, v: it.v, rarity: RARITY[it.price >= 2500 ? 1 : 0], name, sub: 'Style for your ' + DATA.CAR[car.build.carId].model };
    },
    engine(save, table, car, o) {
      const stock = DATA.CAR[car.build.carId].engine;
      const list = DATA.ENGINES.filter((e) => e.price <= table.engine && e.id !== stock && e.id !== car.build.engineId && !car.engines.includes(e.id));
      if (!list.length) return null;
      const e = pickFrom(list, o.rng);
      car.engines.push(e.id);
      return { kind: 'engine', id: e.id, rarity: RARITY[e.price >= 30000 ? 3 : 2], name: e.name, sub: 'Engine for your ' + DATA.CAR[car.build.carId].model };
    },
    car(save, table, car, o) {
      if (save.cars.length >= DATA.MAX_CARS) return null;
      const list = DATA.CARS.filter((c) => c.price <= table.car && !save.cars.some((x) => x.build.carId === c.id));
      if (!list.length) return null;
      const c = pickFrom(list, o.rng);
      const uid = 'w' + Date.now().toString(36);
      save.cars.push({ uid, build: PHYS.newBuild(c.id), owned: {}, engines: [], engineParts: {}, looks: [], blown: false, dyno: {}, dynoBefore: {} });
      return { kind: 'car', carId: c.id, uid, rarity: 'legendary', name: c.name, sub: 'A new car in your garage' };
    },
  };

  // Opens one crate for `car` (the one in use, or null) and banks the prize. o: { looks, rng }.
  function openCrate(save, type, car, o) {
    if (!(save.crates[type] > 0)) return null;
    const table = TABLES[type];
    const opts = Object.assign({ rng: Math.random }, o);
    save.crates[type]--;
    if (car) {
      const total = table.odds.reduce((n, [, w]) => n + w, 0);
      let roll = opts.rng() * total;
      const kind = table.odds.find(([, w]) => (roll -= w) < 0) || table.odds[0];
      const prize = PRIZES[kind[0]](save, table, car, opts);
      if (prize) return Object.assign(prize, { crate: type });
    }
    // Nothing of that kind left to give: money instead.
    return Object.assign(PRIZES.cash(save, table, car, opts), { crate: type });
  }

  G.CAREER = { CRATE_XP, CRATE_TYPES, CUPS, CUP_SIZE, TABLES, CLASSES, classOf, etOf, levelOf, xpAt, gainXp, crateCount, ladderOf, rungOpen, rungsCleared, rungXp, YOU, LINKS, newCup, cupPath, cupFoe, bracket, columns, cleanCup, cupResult, purse, roadPay, cutPay, raceXp, applies, openCrate, carFactor, partPrice, engineCost, lookPrice };
})(typeof module === 'object' ? require('./physics.js') : window.G);
if (typeof module === 'object') module.exports = require('./physics.js');
