(function (G) {
  'use strict';
  const { DATA, PHYS, AUDIO, RACE, RENDER, SCENE, GAUGES, ENGINEVIEW, DYNO, GARAGE, CREDITS, BENCH, CONTROLS, ICONS } = G;
  const { CAREER, CATALOG, KIT, SHOP, DRAGFIT, CRATES, RACEMENU, RESULTS, SHOPSCENE, TUTOR, RIMS, RIMEDIT, PARTSMENU } = G;
  const { money, btn, seg, badge, classOfBuild } = KIT;
  const { TYPE_NAME, BLOWER_NAME, choices, nextBuild, label, chips } = CATALOG;
  const { canvas, linear, radial } = RENDER;
  const $ = (id) => document.getElementById(id);
  const KEY = 'redline-save-v1';
  const START_CASH = 15000;
  // The money code. With it on, nothing costs anything and the wallet reads as endless.
  const CODE = 'iko', ENDLESS = 999999999;
  const wallet = () => (save.unlimited ? '$\u221e' : money(save.cash));
  // A drag strip is no highway: with it picked, highway runs take the city.
  const sceneFor = (kind) => ((kind === 'highway' || kind === 'cruise') && save.scene === 'strip' ? 'city' : save.scene);
  const UI = (G.UI = { width: 844, scale: 1, rotated: false });

  // ---------- catalogue of looks ----------
  const PAINTS = ['#e01010', '#ff5a1f', '#f2c200', '#9ad014', '#10a060', '#14b8c8', '#1c50c8', '#14307a', '#7a1fa0', '#e850a0', '#7d1022', '#f4f4ee', '#aeb5c2', '#5b626e', '#181820', '#b8935a', '#f55a06', '#0f8cfb'];
  const RIM_COLORS = ['', '#d0d4dc', '#f8f8f8', '#2a2c33', '#565c68', '#c9a13b', '#c87840', '#e0262e', '#2f7bff', '#2ee67a'];
  const CALIPERS = ['#d8202c', '#f2c200', '#2f7bff', '#2ee67a', '#ff5a1f', '#14151a', '#e8ecf4'];
  const DECAL_COLORS = ['#f4f6fa', '#101116', '#e0262e', '#ff8a1f', '#f2c200', '#2ee67a', '#2f7bff', '#e850a0'];
  const GLOWS = ['', '#20d0ff', '#ff30c0', '#40ff60', '#ff6020', '#9040ff', '#ff2030', '#f4f8ff'];
  const XENONS = ['', '#bfe0ff', '#ffd84a', '#c89bff', '#6dffd0'];
  const item = (v, name, price) => ({ v, name, price });
  const colors = (list, price) => ({ color: true, items: list.map((c) => item(c, c ? '' : 'Stock', c ? price : 0)) });
  const names = (list) => ({ items: list.map((x) => item(...x)) });
  // The newest set of photographed rims is offered first. A rim's number is its place in RIMS.LIST.
  const photoRims = RIMS.LIST.map(([name, cost], i) => [RIMS.FIRST + i, name, cost]);
  const PHOTO_RIMS = photoRims.slice(20).concat(photoRims.slice(0, 20));

  const LOOKS = {
    paint: Object.assign({ label: 'Color' }, colors(PAINTS, 500)),
    finish: Object.assign({ label: 'Finish' }, names([['gloss', 'Gloss', 0], ['metallic', 'Metallic', 800], ['matte', 'Matte', 1200], ['pearl', 'Pearl', 2000], ['chrome', 'Chrome', 5000]])),
    wheel: Object.assign({ label: 'Wheels', wheels: true }, names([[-1, 'Stock', 0], ...PHOTO_RIMS, [0, 'Five Star', 900], [1, 'Six Spoke', 900], [2, 'Mesh', 1400], [3, 'Split Five', 1500], [4, 'Deep Dish', 1800], [5, 'Aero', 1200], [6, 'Ten Spoke', 1600], [7, 'Drag', 2500], [8, 'Seven', 1300], [9, 'Y-Spoke', 2200], [10, 'Fine Mesh', 2600], [11, 'Turbofan', 2000], [12, 'Muscle', 1100], [13, 'Twin Six', 1700], [14, 'Twin Blade', 1600], [15, 'Swirl', 2100], [16, 'Honeycomb', 1900], [17, 'Tri Spoke', 1700], [18, 'Split Y', 2300], [19, 'Concave', 2800], [20, 'Cross Lace', 2400], [21, 'Star', 1400], [22, 'Beadlock', 2000], [23, 'Monoblock', 3200]])),
    rim: Object.assign({ label: 'Rim color' }, colors(RIM_COLORS, 300)),
    rimSize: Object.assign({ label: 'Rim size' }, names([[-1, 'Stock', 0], [0, '17 in', 400], [1, '18 in', 600], [2, '19 in', 900]])),
    caliper: Object.assign({ label: 'Calipers' }, colors(CALIPERS, 200)),
    decal: Object.assign({ label: 'Vinyl' }, names([[0, 'None', 0], [1, 'Stripes', 250], [2, 'Swoosh', 500], [3, 'Two Tone', 600], [4, 'Flames', 700], [5, 'Number', 400], [6, 'Checker', 600], [7, 'Slash', 500]])),
    decalColor: Object.assign({ label: 'Vinyl color' }, colors(DECAL_COLORS, 0)),
    glow: Object.assign({ label: 'Underglow' }, colors(GLOWS, 800)),
    xenon: Object.assign({ label: 'Headlights' }, colors(XENONS, 400)),
    tint: Object.assign({ label: 'Window tint' }, names([[0, 'Clear', 0], [1, 'Smoke', 300], [2, 'Limo', 500]])),
    ride: Object.assign({ label: 'Ride height' }, names([[0, 'Stock', 0], [1, 'Lowered', 500], [2, 'Slammed', 900], [3, 'Dumped', 1400]])),
  };
  // The order photo kits are offered in, the same for every car that has them.
  const KIT_ORDER = ['Street', 'Race', 'Rally', 'Widebody', 'Drag'];
  const STYLE_TABS = [
    ['paint', 'Paint', ['paint', 'finish']],
    ['kits', 'Kits', []],
    ['parts', 'Parts', []],
    ['wheels', 'Wheels', ['wheel', 'rimSize']],
    ['vinyl', 'Vinyls', ['decal', 'decalColor']],
    ['lights', 'Lights', ['glow', 'xenon', 'tint']],
    ['stance', 'Stance', ['ride']],
  ];

  const icon = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}${extra || ''}</svg>`;
  const ICON = {
    garage: icon('<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-7h10v7M7 17h10"/>'),
    dealer: icon('<path d="M3 16v-3l2.5-5h10l3.500 4.500 2 1v2.500"/><circle cx="7.500" cy="16.500" r="2"/><circle cx="16.500" cy="16.500" r="2"/><path d="M9.500 16.500h5"/>'),
    build: icon('<path d="M14.500 6.500a4 4 0 0 0-5.200 5.200L3.500 17.500a2 2 0 0 0 3 3l5.800-5.800a4 4 0 0 0 5.200-5.200l-2.600 2.600-2.900-.7-.7-2.900z"/>'),
    tune: icon('<path d="M5 3v6M5 13v8M12 3v11M12 18v3M19 3v3M19 10v11"/><circle cx="5" cy="11" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="19" cy="8" r="2"/>'),
    paint: icon('<path d="M12 3a9 9 0 1 0 0 18c1.500 0 2-1 2-2s-.8-1.800.2-2.800S17 16 18.500 15.500 21 13.500 21 12c0-5-4-9-9-9z"/><circle cx="7.500" cy="11" r="1"/><circle cx="11" cy="7.500" r="1"/><circle cx="15.500" cy="8.500" r="1"/>'),
    race: icon('<path d="M5 21V4M5 5c5-3 8 3 14 0v9c-6 3-9-3-14 0"/><path d="M9.500 4.500v9M14.500 6.500v9M5 9.500c5-3 8 3 14 0"/>'),
    gear: icon('<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-2.900 1.200V21a2 2 0 1 1-4 0v-.2a1.700 1.700 0 0 0-2.900-1.200l-.1.1a2 2 0 1 1-2.800-2.8l.1-.1a1.700 1.700 0 0 0-1.200-2.900H3a2 2 0 1 1 0-4h.2a1.700 1.700 0 0 0 1.200-2.900l-.1-.1a2 2 0 1 1 2.800-2.8l.1.1a1.700 1.700 0 0 0 2.900-1.2V3a2 2 0 1 1 4 0v.2a1.700 1.700 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.800 2.8l-.1.1a1.700 1.700 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4h-.2a1.700 1.700 0 0 0-1.400 1z"/>'),
    dyno: icon('<path d="M3 20h18M3 20V4"/><path d="M5 17c3-1 4-9 8-10s4 3 7 2"/>'),
    bench: icon('<path d="M7 8h8l3 3h1V9h2v10h-2v-2h-1l-2 3H9l-3-3H4v2H2V10h2v3h2V9z"/><path d="M8 5h7M11.500 5v3"/>'),
    power: icon('<path d="M12 3v9"/><path d="M6.300 7a8 8 0 1 0 11.400 0"/>'),
    eye: icon('<path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.800"/>'),
    sound: icon('<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>'),
    shop: icon('<path d="M4 8h16l-1.300 12H5.300z"/><path d="M8.500 10V7a3.500 3.500 0 0 1 7 0v3"/>'),
    crate: icon('<path d="M3 9h18v11H3zM4.500 4.500h15L21 9H3zM12 9v11M9.500 13h5"/>'),
  };
  const NAV = [['garage', 'Garage'], ['dealer', 'Dealer'], ['shop', 'Shop'], ['bench', 'Engine'], ['build', 'Workshop'], ['tune', 'Tuning'], ['dyno', 'Dyno'], ['paint', 'Style'], ['race', 'Race']];

  // ---------- state ----------
  const fresh = () => ({ v: 2, ts: 0, cash: START_CASH, xp: 0, crateXp: 0, crates: { street: 1, pro: 0, legend: 0 }, cup: null, trophies: [], cars: [], current: null, beaten: [], pinks: [], units: 'kmh', box: 'auto', volume: 0.8, scene: 'strip', traffic: 'light', dash: 'color', best: {}, top: 0, sprint: { kmh: 0, mph: 0 }, cruiseBest: 0, tut: 0, mia: false, art: 4 });
  let save = fresh();
  let view = { screen: 'garage', tab: 'induction', peek: false, styleTab: 'paint', meters: 402, kind: 'drag', cls: null, shop: { cat: 'floor', part: null, level: null }, menu: null, crate: null, result: null, confirm: null, settings: false, credits: false, cars: false, dealer: null, tuneTab: 'engine', compare: 'before', look: {}, part: 'front', swapPage: 0, trial: null, last: null };
  let cloudDoc = null, cloudReady = false, writing = false, dirty = false, idleSound = null;

  // ---------- persistence ----------
  const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
  const HEX = /^#[0-9a-f]{6}$/i;

  // Version 2 moved pressures to bar and split "forced induction" into induction, turbo size and wastegate.
  function upgradeCar(c) {
    if (!c || !c.build || !DATA.ENGINE[c.build.engineId]) return c;
    const eng = DATA.ENGINE[c.build.engineId];
    const parts = Object.assign({}, c.build.parts), tune = Object.assign({}, c.build.tune);
    const owned = Object.assign({}, c.owned);
    const give = (id, level) => {
      if (!level) return;
      owned[id] = (owned[id] || []).includes(level) ? owned[id] : (owned[id] || []).concat(level);
    };
    // What an old "turbo" level is made of now.
    const kit = (level) => {
      if (level === 4) return { induction: eng.asp === 'sc' ? 0 : 5 };
      return { induction: eng.asp === 'turbo' ? 0 : 2, turbo: [0, 1, 2, 4][level] || 0, wastegate: level - 1 };
    };
    for (const level of owned.turbo || []) for (const [id, n] of Object.entries(kit(level))) give(id, n);
    delete owned.turbo;
    const old = parts.turbo | 0;
    delete parts.turbo;
    if (old) {
      Object.assign(parts, kit(old));
      // Big old turbos ran on stock electronics and pump gas; the new rules need the hardware to match.
      const extra = old === 2 ? { ecu: 2, fueltype: 1 } : old === 3 ? { ecu: 3, fueltype: 1, ignition: 2 } : {};
      for (const [id, n] of Object.entries(extra)) if ((parts[id] | 0) < n) { parts[id] = n; give(id, n); }
    }
    for (const k of ['boost', 'pressure']) if (Number.isFinite(tune[k])) tune[k] = Math.round((tune[k] / 14.504) * 100) / 100;
    return Object.assign({}, c, { owned, build: Object.assign({}, c.build, { parts, tune }) });
  }

  // The drawn body parts have left the game: what was paid for one goes back into the wallet.
  const BUMPERS = [0, 900, 2400, 2800, 1900, 2100, 1700, 2200, 1800, 1600, 3200];
  const GONE = {
    front: BUMPERS, rear: BUMPERS,
    lip: [0, 600, 1100, 700, 800, 650, 1400, 1200, 1300, 750, 1500],
    diffuser: [0, 900, 1500, 2600, 1200, 1800, 1000, 1100, 1700, 2200, 1300],
    hood: [0, 700, 900, 1400, 1100, 2000, 1000, 1600, 2400, 1300, 900],
    roof: [0, 1600, 600, 900, 800, 500, 900, 400, 700, 850, 450],
    tips: [0, 300, 500, 900, 700, 550, 1400, 800, 900, 1200, 2000],
    wing: [0, 400, 1100, 2200, 700, 3500, 1900, 4200, 1500, 3800, 2100, 1700, 2600],
    skirt: { true: 700 }, widebody: { true: 4500 }, carbon: { true: 1800 },
  };
  function refund(c) {
    const carId = c && c.build && c.build.carId;
    if (!DATA.CAR[carId] || !Array.isArray(c.looks)) return 0;
    return c.looks.reduce((sum, entry) => {
      const [key, v] = String(entry).split(':');
      // The first saves wrote the lip and diffuser as on or off.
      const price = GONE[key] && GONE[key][v === 'true' && Array.isArray(GONE[key]) ? 1 : v];
      return sum + CAREER.lookPrice(price || 0, carId);
    }, 0);
  }

  // The kits were drawn anew with art 4, in another order. One that lives on keeps its owner under its new
  // number; what was paid for a kit, part or material that has gone goes back into the wallet.
  const KITS_BEFORE = {
    aventador: ['OEM+', 'Street', 'JDM', 'Race', 'Widebody', 'Drag'],
    chiron: ['JDM', 'Race', 'Widebody', 'OEM+', 'Drag', 'Street'],
    f458: ['JDM', 'Race', 'Widebody', 'Drag', 'Street'],
    gt3: ['OEM+', 'Street', 'JDM', 'Race', 'Widebody', 'Drag'],
  };
  const KIT_PRICE = { 'OEM+': 5000, Street: 7500, JDM: 15000, Race: 18000, Widebody: 22000, Drag: 12000 };
  function renumberKits(c) {
    const build = c && c.build, before = build && KITS_BEFORE[build.carId];
    if (!before || !Array.isArray(c.looks)) return { car: c, back: 0 };
    const carId = build.carId, price = (n) => CAREER.lookPrice(Math.round(n), carId);
    const renumber = (k) => G.PHOTO.kits(carId).findIndex((kit) => kit.name === before[k - 1]) + 1;
    const slots = G.BODY.slotsFor(carId).map((s) => s.id);
    let back = 0;
    const looks = c.looks.flatMap((entry) => {
      const [key, v] = String(entry).split(':');
      if (key === 'photoKit' && before[v - 1]) {
        if (renumber(v)) return ['photoKit:' + renumber(v)];
        back += price(KIT_PRICE[before[v - 1]]);
        return [];
      }
      if (key === 'part') {
        const [k, id] = String(v).split('.'), slot = G.BODY.SLOTS.find((s) => s.id === id);
        if (!slot || !before[k - 1]) return [];
        if (renumber(k) && G.BODY.has(carId, id, renumber(k))) return [`part:${renumber(k)}.${id}`];
        // Parts bought first came off the price of their whole kit, which is paid back in full or kept.
        if (!c.looks.includes('photoKit:' + k)) back += price(KIT_PRICE[before[k - 1]] * slot.share);
        return [];
      }
      if (key === 'mat') {
        const [id, m] = String(v).split('.');
        if (slots.includes(id)) return [entry];
        if (G.BODY.MATERIALS[m]) back += price(G.BODY.MATERIALS[m].price);
        return [];
      }
      return [entry];
    });
    const body = Object.fromEntries(Object.entries(build.body || {}).map(([id, at]) => [id, at && { k: renumber(at.k), m: at.m }]));
    return { car: Object.assign({}, c, { looks, build: Object.assign({}, build, { photoKit: renumber(build.photoKit), body }) }), back };
  }

  function cleanCar(c) {
    if (!c || !DATA.CAR[c.build && c.build.carId] || !DATA.ENGINE[c.build.engineId]) return null;
    const src = c.build;
    const b = PHYS.newBuild(src.carId);
    b.engineId = src.engineId;
    for (const p of DATA.PARTS) b.parts[p.id] = num(src.parts && src.parts[p.id], 0, p.levels.length - 1, 0) | 0;
    b.tune = Object.assign({}, src.tune);
    for (const k of ['paint', 'rim', 'glow', 'xenon', 'caliper', 'decalColor']) if (HEX.test(src[k])) b[k] = src[k];
    // Older saves stored the default silver rim on every car, hiding the factory wheel colour.
    if (src.finish === undefined && b.rim === '#d0d4dc') b.rim = '';
    b.finish = LOOKS.finish.items.some((i) => i.v === src.finish) ? src.finish : 'gloss';
    b.wheel = num(src.wheel, -1, RIMS.FIRST + RIMS.LIST.length - 1, -1) | 0;
    // Part colours, kept for each rim design that has been painted.
    for (const [id, from] of Object.entries(src.rimPaint || {})) {
      const job = Object.fromEntries(RIMS.PARTS.map(([part]) => [part, from && from[part]]).filter(([, hex]) => HEX.test(hex)));
      if (+id >= -1 && +id < RIMS.FIRST + RIMS.LIST.length && Object.keys(job).length) b.rimPaint = Object.assign(b.rimPaint || {}, { [+id]: job });
    }
    b.rimSize = num(src.rimSize, -1, 2, -1) | 0;
    b.photoKit = num(src.photoKit, 0, G.PHOTO.kits(src.carId).length, 0) | 0;
    b.body = G.BODY.clean(src.carId, src.body);
    b.tint = num(src.tint, 0, 2, 0) | 0;
    b.ride = num(src.ride, 0, 3, 0) | 0;
    b.decal = num(src.decal, 0, 7, src.stripe ? 1 : 0) | 0;
    return {
      uid: String(c.uid).replace(/[^a-z0-9]/gi, ''), build: b, owned: Object.assign({}, c.owned), blown: !!c.blown,
      spot: Number.isInteger(c.spot) && c.spot >= 0 && c.spot < DATA.MAX_CARS ? c.spot : undefined,
      // One best pull per engine, so swapping back and forth cannot earn the same figure twice.
      dyno: Object.fromEntries(Object.entries(c.dyno || {}).filter(([id, r]) => DATA.ENGINE[id] && r && Number.isFinite(r.hp) && Number.isFinite(r.tq))
        .map(([id, r]) => [id, { hp: num(r.hp, 0, 9999, 0), tq: num(r.tq, 0, 9999, 0) }])),
      // The curve of the pull each engine is compared with: [rpm, hp, Nm] rows.
      dynoBefore: Object.fromEntries(Object.entries(c.dynoBefore || {}).filter(([id, r]) => DATA.ENGINE[id] && r && Array.isArray(r.points))
        .map(([id, r]) => [id, { hp: num(r.hp, 0, 9999, 0), tq: num(r.tq, 0, 9999, 0), points: r.points.filter((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)).slice(0, 80) }])),
      engines: (Array.isArray(c.engines) ? c.engines : []).filter((e) => DATA.ENGINE[e]),
      engineParts: Object.assign({}, c.engineParts),
      looks: (Array.isArray(c.looks) ? c.looks : src.stripe ? ['decal:1'] : []).filter((x) => typeof x === 'string' && !GONE[x.split(':')[0]]),
    };
  }

  function sanitize(s) {
    if (!s || typeof s !== 'object') return null;
    const out = fresh();
    out.ts = num(s.ts, 0, 1e15, 0);
    out.cash = num(s.cash, 0, 1e12, START_CASH);
    if (s.unlimited === true) { out.unlimited = true; out.cash = ENDLESS; }
    out.xp = num(s.xp, 0, 1e9, 0);
    const moved = (Array.isArray(s.cars) ? s.cars : []).map((c) => (s.art >= 4 ? { car: c, back: 0 } : renumberKits(c)));
    const cars = moved.map((m) => m.car);
    if (!out.unlimited) out.cash += moved.reduce((sum, m) => sum + m.back, 0);
    out.cars = (s.v >= 2 ? cars : cars.map(upgradeCar)).map(cleanCar).filter(Boolean);
    if (!out.unlimited) out.cash += cars.reduce((sum, c) => sum + refund(c), 0);
    // A car's factory colour changes when it gets a new picture: one still wearing the old one takes it.
    const repictured = (carId, was) => out.cars.forEach((c) => { if (c.build.carId === carId && c.build.paint === was) c.build.paint = DATA.CAR[carId].color; });
    if (!s.art) repictured('aventador', '#9ad014');
    if (!(s.art >= 2)) repictured('chiron', '#14307a');
    out.current = out.cars.some((c) => c.uid === s.current) ? s.current : out.cars[0] ? out.cars[0].uid : null;
    out.beaten = (Array.isArray(s.beaten) ? s.beaten : []).filter((id) => DATA.RIVAL[id]);
    out.units = s.units === 'mph' ? 'mph' : 'kmh';
    out.dash = s.dash === 'basic' ? 'basic' : 'color';
    // Saves from before the clutch box only knew automatic or manual paddles.
    out.box = BENCH.BOXES.includes(s.box) ? s.box : s.auto === false ? 'paddle' : 'auto';
    out.pinks = (Array.isArray(s.pinks) ? s.pinks : []).filter((id) => DATA.RIVAL[id]);
    out.volume = num(s.volume, 0, 1, 0.8);
    out.scene = SCENE.LIST.some((l) => l.id === s.scene) ? s.scene : 'strip';
    out.traffic = ['off', 'light', 'normal', 'busy'].includes(s.traffic) ? s.traffic : 'light';
    for (const m of [201, 402, 804, 1609]) if (Number.isFinite(s.best && s.best[m])) out.best[m] = s.best[m];
    out.top = num(s.top, 0, 2000, 0);
    for (const u of ['kmh', 'mph']) out.sprint[u] = num(s.sprint && s.sprint[u], 0, 1000, 0);
    out.cruiseBest = num(s.cruiseBest, 0, 1e9, 0);
    out.tut = s.tut === 'done' ? 'done' : 0;
    out.mia = s.mia === true;
    // A save from before crates arrives with a few to open.
    const crates = s.crates || { street: 2, pro: 1 };
    for (const t of CAREER.CRATE_TYPES) out.crates[t] = Math.floor(num(crates[t], 0, 999, 0));
    out.crateXp = Math.floor(num(s.crateXp, 0, CAREER.CRATE_XP - 1, 0));
    out.trophies = (Array.isArray(s.trophies) ? s.trophies : []).filter((c) => CAREER.CUPS[c]);
    out.cup = CAREER.cleanCup(s.cup, out.cars);
    return out;
  }

  function readLocal() {
    try { return sanitize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; }
  }

  function persist() {
    save.ts = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { console.warn('local save failed', e); }
    pushCloud();
  }

  async function pushCloud() {
    if (!cloudReady) return;
    if (writing) { dirty = true; return; }
    writing = true;
    try {
      do {
        dirty = false;
        await cloudDoc.set({ json: JSON.stringify(save) });
      } while (dirty);
    } catch (e) {
      console.warn('cloud save failed', e);
      toast('Cloud save failed, kept on this phone');
    } finally {
      writing = false;
    }
  }

  async function connectCloud() {
    if (!window.claude || !window.claude.use) return;
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id();
      if (!id) return;
      cloudDoc = db.doc('data/users/' + id + '/save');
      const snap = await cloudDoc.get();
      cloudReady = true;
      const remote = snap.exists ? sanitize(JSON.parse(snap.data().json)) : null;
      if (remote && remote.ts > save.ts && !RACE.active) {
        save = remote;
        AUDIO.setVolume(save.volume);
        if (save.cars.length && view.screen === 'dealer') view.screen = 'garage';
        if (save.tut === 'done') TUTOR.stop(false);
        render();
      } else if (save.ts) pushCloud();
    } catch (e) {
      console.warn('cloud save unavailable', e);
    }
  }

  // ---------- helpers ----------
  const current = () => save.cars.find((c) => c.uid === save.current) || null;
  const repairCost = (car) => DATA.CAR[car.build.carId].price;
  const carValue = (car) => {
    let value = DATA.CAR[car.build.carId].price;
    for (const p of DATA.PARTS) for (const i of car.owned[p.id] || []) value += CAREER.partPrice(p, i, car.build.carId) * 0.5;
    // A dead engine takes most of the value with it.
    return Math.round(value * (car.blown ? 0.3 : 0.65));
  };
  const repairBtn = (car, cls) => btn('repair', 'Repair ' + money(repairCost(car)), 'warn ' + (cls || '') + (save.cash < repairCost(car) ? ' poor' : ''));
  const record = (car) => car.dyno[car.build.engineId] || null;
  const scrapBtn = (car) => btn('sell', view.confirm === 'sell' ? 'Tap again' : 'Scrap ' + money(carValue(car)), 'danger');
  const cheapest = Math.min(...DATA.CARS.map((c) => c.price));
  // Losing must never leave the player with neither a car nor the money for one.
  const canBet = () => save.cars.length > 1 || save.cash >= cheapest;
  // Says so when every parking space is taken.
  const garageFull = () => {
    if (save.cars.length < DATA.MAX_CARS) return false;
    toast('All ' + DATA.MAX_CARS + ' spaces are taken: sell a car first');
    return true;
  };
  const unlocked = (i) => i === 0 || save.beaten.includes(DATA.RIVALS[i - 1].id) || save.beaten.includes(DATA.RIVALS[i].id);

  // How each driver's car looks. The 13 rivals keep their own; ladder drivers get one from their name.
  G.rivalBuild = (r) => {
    let i = DATA.RIVALS.findIndex((x) => x.id === r.id);
    const listed = i >= 0;
    if (!listed) i = Array.from(r.id).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 100003, 7);
    const b = PHYS.newBuild(r.car);
    b.parts = Object.assign({}, r.parts);
    b.paint = ['#20222c', '#c02030', '#f0f0f0', '#10a060', '#e8a000', '#5030c0', '#1c50c8', '#14b8c8'][i % (listed ? 6 : 8)];
    b.rim = ['#2a2c33', '#c9a13b', '#d0d4dc'][i % 3];
    b.decal = [0, 1, 0, 2, 0, 4, 0, 1, 7, 3, 5, 0, 0][i % 13];
    b.wheel = [-1, -1, 0, 4, 1, 3, 2, 5, 7, 6, -1, -1, -1][i % 13];
    b.tint = (listed ? i > 2 : i % 2) ? 1 : 0;
    b.glow = (listed ? i > 4 : i % 4 === 0) ? GLOWS[1 + (i % 6)] : '';
    // Past the first two rivals they sit lower, and those in a car with body kits wear one.
    if (listed ? i > 1 : i % 3 === 0) {
      b.ride = 1 + (i % 2);
      if (G.PHOTO.kits(r.car).length) b.photoKit = 1 + (i % G.PHOTO.kits(r.car).length);
    }
    return b;
  };

  let toastTimer = 0;
  function wonCar(rival) {
    const build = G.rivalBuild(rival);
    const owned = Object.fromEntries(Object.entries(build.parts).filter(([, level]) => level).map(([id, level]) => [id, [level]]));
    // Whatever the car arrives wearing is yours too.
    const fitted = [['ride', 0], ['wheel', -1], ['photoKit', 0]].filter(([k, stock]) => build[k] !== undefined && build[k] !== stock).map(([k]) => k);
    const looks = ['paint', 'rim', 'decal', ...fitted].map((k) => k + ':' + build[k]);
    return cleanCar({ uid: 'p' + Date.now().toString(36), build, owned, looks, engines: [], engineParts: {}, blown: false, dyno: {}, dynoBefore: {} });
  }

  function toast(text) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1900);
  }

  function pay(cost) {
    if (save.cash < cost) { toast('Not enough cash. You need ' + money(cost)); AUDIO.sfx.foul(); return false; }
    if (!save.unlimited) save.cash -= cost;
    if (cost) AUDIO.sfx.cash();
    return true;
  }

  const quarterMemo = new Map();
  function quarter(build) {
    const key = JSON.stringify([build.carId, build.engineId, build.parts, build.tune]);
    if (!quarterMemo.has(key)) {
      if (quarterMemo.size > 80) quarterMemo.clear();
      quarterMemo.set(key, PHYS.simulateDrag(PHYS.makeSpec(build), 402));
    }
    return quarterMemo.get(key);
  }

  const pct = (v) => Math.round(Math.max(0.04, Math.min(1, v)) * 100);

  // A row that shows whole cards only, a page at a time: swipe it or use the arrows.
  const arrow = (dir, label) => `<button class="pg ${dir < 0 ? 'prev' : 'next'}" data-act="page" data-n="${dir}" aria-label="${label}">${dir < 0 ? '‹' : '›'}</button>`;
  const FOCUS = { dealer: '.card.on', slots: '.on' };
  const pages = (key, kind, cls, inner) => `<div class="pages ${kind}">${arrow(-1, 'Back')}<div class="${cls} scroll snap" data-key="${key}" data-focus="${FOCUS[kind] || (kind.startsWith('looks') ? '.tile.on' : '.rival.next')}">${inner}</div>${arrow(1, 'More')}</div>`;
  const perPage = (row) => +getComputedStyle(row).getPropertyValue('--n') || 1;
  function markPages(el) {
    const row = el.querySelector('.snap'), max = row.scrollWidth - row.clientWidth;
    el.classList.toggle('fits', max < 4);
    el.classList.toggle('at-start', row.scrollLeft < 4);
    el.classList.toggle('at-end', row.scrollLeft > max - 4);
  }
  const loadTone = (load) => (load > 1 ? ['Will blow', 'bad'] : load > 0.86 ? ['On the edge', 'warn'] : ['Safe', 'good']);
  const heatTone = (r) => (r > 1.3 ? ['Too hot', 'bad'] : r > 1.1 ? ['Runs hot', 'warn'] : r > 0.98 ? ['Warm', 'warn'] : ['Cool', 'good']);
  const loadMeter = (spec) => {
    const tone = loadTone(spec.load);
    return `<div class="load ${tone[1]}"><span>Engine stress</span><em>${tone[0]}</em><i><b style="width:${pct(spec.load / 1.25)}%"></b></i></div>`;
  };
  const heatMeter = (spec) => {
    const tone = heatTone(spec.heatRatio);
    return `<div class="load ${tone[1]}"><span>Heat ${Math.round(spec.heatRatio * 100)}%</span><em>${tone[0]}</em><i><b style="width:${pct(spec.heatRatio / 1.6)}%"></b></i></div>`;
  };
  // The same two, small, under the engine on the tuning screen.
  const vital = (label, share, tone, full) => `<div class="vital ${tone[1]}"><span>${label}</span><b>${Math.round(share * 100)}%</b><em>${tone[0]}</em><i><u style="width:${pct(share / full)}%"></u></i></div>`;
  const vitals = (spec) => vital('Stress', spec.load, loadTone(spec.load), 1.25) + vital('Heat', spec.heatRatio, heatTone(spec.heatRatio), 1.6);
  // The most urgent thing wrong with a build.
  function warnings(car, spec) {
    const list = [];
    if (spec.load > 1) list.push(`${spec.hp} HP on internals rated ${spec.strength} HP. It will blow. Repair would cost ${money(repairCost(car))}.`);
    if (spec.heatRatio > 1.1) list.push('Makes more heat than it can shed. Add a radiator, oil cooler or intercooler.');
    if (spec.knockOver > 0.02) list.push(`Knocking above ${spec.knockLimit.toFixed(1)} bar. Better fuel, a bigger intercooler or less boost.`);
    if (spec.sparkOver > 0) list.push('Spark blows out at this boost. Upgrade the ignition.');
    if (spec.fuelLimited) list.push('Fuel system is maxed. Upgrade it to use the rest of your power.');
    if (spec.choked) list.push('The turbo is out of breath. A bigger one would make more.');
    return list.slice(0, 2).map((t) => `<p class="alert">${t}</p>`).join('');
  }

  // ---------- the workshop ----------
  const POPS = [['Off', 'Clean overrun.'], ['Street', 'A few pops when you lift.'], ['Race', 'Long, loud bangs and flames. A bit more heat.']];

  // The left list: every slot that can be changed on this car, under its heading.
  function slots(car, spec) {
    const out = [];
    for (const [group, title] of DATA.GROUPS) {
      const items = DATA.PARTS.filter((p) => p.group === group && CAREER.applies(p, car.build)).map((base) => {
        const part = DATA.partFor(base, car.build.engineId);
        const cur = car.build.parts[part.id] || 0;
        const item = { id: part.id, name: part.name, value: part.levels[cur], stock: !cur, dots: [cur, part.levels.length - 1] };
        if (part.id === 'induction') Object.assign(item, { value: TYPE_NAME[spec.setup.type], dots: null });
        if (part.id === 'turbo') item.value = spec.setup.mm ? spec.setup.mm + ' mm' : 'Factory';
        if (part.id === 'blower') Object.assign(item, { value: BLOWER_NAME[spec.setup.blower], dots: null });
        return item;
      });
      if (group === 'exhaust') items.push({ id: 'pops', name: 'Pops & bangs', value: POPS[spec.pops][0], stock: !spec.pops, dots: [spec.pops, 2] });
      out.push({ title, group, items });
    }
    out.push({ title: 'Engine', group: 'engine', items: [{ id: 'swap', name: 'Engine swap', value: spec.eng.name.split(' ').slice(1, 3).join(' '), stock: car.build.engineId === DATA.CAR[car.build.carId].engine, dots: null }] });
    return out;
  }
  const GROUP_TAB = { 'Bottom end': 'Bottom', 'Fuel & spark': 'Fuel', 'Exhaust & sound': 'Exhaust', Drivetrain: 'Drive', Engine: 'Swap' };
  const SWAPS = 4; // engines to a page
  // Names that would not fit the narrow list.
  const SHORT_NAME = { manifold: 'Manifold', waterinj: 'Water inj.', awd: 'AWD', weight: 'Weight', rods: 'Rods' };

  // A part on the shelf is dragged onto the engine; one you don't own is bought in the shop. A tap opens its menu.
  function partCards(part, car, spec) {
    const cur = car.build.parts[part.id] || 0;
    return choices(part, car).map((c) => {
      const fitted = c.n === cur;
      const next = fitted ? spec : PHYS.makeSpec(nextBuild(car.build, part.id, c.n));
      const have = SHOP.hasPart(car, part.id, c.n);
      const state = fitted ? '<em class="in">✓ Fitted</em>' : have ? '<em class="own">Drag ›</em>' : `<em class="poor">${money(CAREER.partPrice(part, c.n, car.build.carId))}<i>In shop</i></em>`;
      const drag = !fitted && have ? ` data-drag="${part.id}:${c.n}" data-name="${c.name}"` : '';
      return `<div class="pc ${fitted ? 'on' : ''} ${have ? '' : 'unowned'}" data-act="menu" data-id="${part.id}" data-n="${c.n}"${drag}>
        <canvas data-icon="${part.id}:${c.icon}"></canvas>
        <span><b>${c.name}${c.tag ? `<s>${c.tag}</s>` : ''}</b><small>${c.desc}</small><span class="chips">${chips(part.id, spec, next, fitted)}</span></span>${state}</div>`;
    }).join('');
  }

  function popsCards(car, spec) {
    const locked = !PHYS.limits(car.build).can.pops;
    return POPS.map(([name, desc], n) => `<button class="pc ${spec.pops === n ? 'on' : ''}" data-act="flag" data-id="pops" data-n="${n}" ${locked && n ? 'disabled' : ''}>
        <canvas data-icon="pops:${n}"></canvas><span><b>${name}</b><small>${desc}</small></span>${spec.pops === n ? '<em class="in">✓ Fitted</em>' : locked ? '<em class="poor">Needs ECU</em>' : '<em class="own">Set</em>'}</button>`).join('');
  }

  // Engines you own come first, ready to be dragged in.
  function swapCards(car) {
    const rank = (e) => (car.build.engineId === e.id ? 0 : SHOP.hasEngine(car, e.id) ? 1 : 2);
    return DATA.ENGINES.slice().sort((a, b) => rank(a) - rank(b) || a.price - b.price).map((e) => {
      const on = car.build.engineId === e.id, have = SHOP.hasEngine(car, e.id);
      const state = on ? '<em class="in">✓ Fitted</em>' : have ? '<em class="own">Drag ›</em>' : `<em class="poor">${money(SHOP.engineCost(e, car))}<i>In shop</i></em>`;
      const drag = !on && have ? ` data-drag="swap:${e.id}" data-name="${e.name}"` : '';
      return `<div class="pc ${on ? 'on' : ''} ${have ? '' : 'unowned'}" data-act="menu" data-id="swap" data-n="${e.id}"${drag}>
        <canvas data-engine="${e.id}"></canvas><span><b>${e.name}</b><small>${e.hp} HP · ${e.tq} Nm · ${e.redline} rpm</small></span>${state}</div>`;
    });
  }

  // The mini menu a tap on a card opens.
  function partSheet(car, spec) {
    const { id, n } = view.menu;
    const o = { car, spec, quarter, levelAct: 'menulevel' };
    let body;
    if (id === 'swap') {
      const e = DATA.ENGINE[n];
      body = SHOP.engineMenu(o, e, () => `${car.build.engineId === e.id ? '<span class="have">✓ In your car</span>' : SHOP.hasEngine(car, e.id) ? '<span class="have">Drag it onto the engine</span>' : btn('toshop', 'Buy in the shop ›', 'primary', 'engines', e.id)}
        <button class="btn icon" data-act="hear" data-id="${e.id}" aria-label="Hear">${ICON.sound}</button>${btn('closemenu', 'Close')}`);
    } else {
      const part = DATA.partFor(DATA.PART[id], car.build.engineId);
      body = SHOP.partMenu(o, part, +n, (p, c) => {
        const state = c.n === (car.build.parts[p.id] || 0) ? '<span class="have">✓ On your car</span>'
          : SHOP.hasPart(car, p.id, c.n) ? `<span class="have">Drag it onto the ${p.group === 'chassis' ? 'car' : 'engine'}</span>` : btn('toshop', 'Buy in the shop ›', 'primary', p.id, c.n);
        return state + btn('closemenu', 'Close');
      });
    }
    return `<div class="modal" data-act="closemenu"><div class="panel dialog mini scroll" data-key="menu" data-act="noop">${body}</div></div>`;
  }

  const ownsLook = (car, key, it) => it.price === 0 || car.looks.includes(key + ':' + it.v) || (key === 'paint' && it.v === DATA.CAR[car.build.carId].color);

  // The car's kits by number, in the order they are offered.
  const kitOrder = (carId) => G.PHOTO.kits(carId).map((kit, i) => i + 1)
    .sort((a, b) => KIT_ORDER.indexOf(G.PHOTO.kits(carId)[a - 1].name) - KIT_ORDER.indexOf(G.PHOTO.kits(carId)[b - 1].name));

  function trialBuild(car) {
    const t = view.screen === 'paint' && view.trial;
    if (!t) return car.build;
    const build = Object.assign({}, car.build);
    if (t.want) PARTSMENU.apply(build, t.want);
    else if (t.kit !== undefined) PARTSMENU.setKit(build, t.kit);
    else build[t.key] = LOOKS[t.key].items[t.i].v;
    return build;
  }
  // Name and price of what is being tried on.
  function trialOffer(car) {
    const t = view.trial;
    if (t.want) return [PARTSMENU.title(car.build.carId, t.want), PARTSMENU.total(PARTSMENU.bill(car, t.want))];
    if (t.kit !== undefined) return [G.PHOTO.kits(car.build.carId)[t.kit - 1].name + ' kit', PARTSMENU.kitCost(car, t.kit)];
    const it = LOOKS[t.key].items[t.i];
    return [it.name || LOOKS[t.key].label, CAREER.lookPrice(it.price, car.build.carId)];
  }

  function kitCards(car, shown) {
    const carId = car.build.carId;
    const tile = (k, name, cost) => {
      const on = k ? shown.photoKit === k : !shown.photoKit && !Object.keys(shown.body || {}).length;
      return `<button class="tile part ${on ? 'on' : ''}" data-act="kit" data-id="${k}"><canvas data-kit="${k}"></canvas><span>${name}</span>${cost ? `<em>${money(cost)}</em>` : '<em class="have">Owned</em>'}</button>`;
    };
    const cards = [tile(0, 'Factory', 0)].concat(kitOrder(carId).map((k) => tile(k, G.PHOTO.kits(carId)[k - 1].name, PARTSMENU.kitCost(car, k))));
    return pages('kits', 'looks kits', 'lookrow', cards.join(''));
  }

  function lookTiles(car, shown, key) {
    const look = LOOKS[key];
    const value = shown[key] === undefined ? look.items[0].v : shown[key];
    const tiles = look.items.map((it, i) => {
      const on = value === it.v || (look.color && !it.v && !value);
      const have = ownsLook(car, key, it);
      const tag = have ? '' : `<em>${money(CAREER.lookPrice(it.price, car.build.carId))}</em>`;
      const attr = `data-act="look" data-id="${key}" data-n="${i}"`;
      if (look.color) return `<button class="swatch ${on ? 'on' : ''}" ${attr} style="--c:${it.v || 'transparent'}" title="${it.name}">${it.v ? '' : '<b>⊘</b>'}${have ? '' : '<s></s>'}</button>`;
      if (!look.wheels) return `<button class="tile ${on ? 'on' : ''}" ${attr}><span>${it.name}</span>${tag}</button>`;
      return `<button class="tile part ${on ? 'on' : ''}" ${attr}><canvas data-wheel="${it.v}"></canvas><span>${it.name}</span>${tag}</button>`;
    }).join('');
    if (look.wheels) return pages('look-' + key, 'looks wheels', 'lookrow', tiles);
    return `<div class="tiles ${look.items.length > 8 ? 'many' : ''}">${tiles}</div>`;
  }

  // Pictures are painted a few per frame, so opening a long row does not stall the screen.
  let shots = [], shooting = 0;
  function shoot() {
    const until = performance.now() + 10;
    do { const job = shots.shift(); if (job) job(); } while (shots.length && performance.now() < until);
    shooting = shots.length ? requestAnimationFrame(shoot) : 0;
  }
  function later(job) {
    shots.push(job);
    if (!shooting) shooting = requestAnimationFrame(shoot);
  }

  // A picture at a modest resolution: a row of sharp full-size cars would cost too much memory.
  function shot(cv, build, frame) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!cv.isConnected || !w || !h) return;
    const res = Math.min(1.6, dpr());
    cv.width = Math.round(w * res);
    cv.height = Math.round(h * res);
    const c = cv.getContext('2d');
    c.setTransform(res, 0, 0, res, 0, 0);
    const geo = G.GEO[build.carId];
    const back = Math.max(30, G.PHOTO.overhang(geo, RENDER.lookOf(build)) + 6);
    const [x0, x1, y0, y1] = frame || [-back, geo.L + 30, -4, geo.H + 36];
    // A close-up may lose a little off the top and bottom so that its part reads at this size.
    const s = Math.min(w / (x1 - x0), ((frame ? 1.35 : 1) * h) / (y1 - y0));
    // A close-up fills its tile with car, not with the air past the nose or behind the tail.
    const half = w / s / 2;
    const mid = frame ? Math.max(Math.min(-10, x0) + half, Math.min(Math.max(geo.L + 10, x1) - half, (x0 + x1) / 2)) : (x0 + x1) / 2;
    RENDER.drawCar(c, build, { x: w / 2 - mid * s, ground: h / 2 + ((y0 + y1) / 2) * s, s, spin: 0.3, shadow: !frame });
  }

  // ---------- screens ----------
  const creditsSheet = () => `<div class="modal" data-act="closesettings"><div class="panel dialog credits" data-act="noop">
      <h3>Sound credits</h3>
      <p>Engine, blow-off, backfire and tyre recordings, openly licensed. Trimmed, looped and pitch-shifted here; CC BY-SA files stay CC BY-SA.</p>
      <div class="scroll" data-key="credits">${CREDITS.map(([what, who, licence, url]) => `<div><b>${what}</b><span>${who} · ${licence}</span><i>${url.replace(/^https?:\/\//, '')}</i></div>`).join('')}</div>
      ${btn('closesettings', 'Done', 'primary')}
    </div></div>`;
  const needCar = () => '<div class="empty"><h2>Your garage is empty</h2><p>Buy a car to get started.</p>' + btn('nav', 'Go to dealer', 'primary big', 'dealer') + '</div>';

  function settingsSheet(car) {
    return `<div class="modal" data-act="closesettings"><div class="panel dialog settings" data-act="noop">
      <h3>Settings</h3>
      <div class="row between"><span>Speed units</span>${seg('units', [['kmh', 'KM/H'], ['mph', 'MPH']], save.units)}</div>
      <div class="row between"><span>Speedometer</span>${seg('dash', [['color', 'Colorful'], ['basic', 'Basic']], save.dash)}</div>
      <div class="row between"><span>Gearbox</span>${seg('box', BENCH.BOXES.map((b) => [b, BENCH.BOX_NAME[b]]), save.box)}</div>
      <div class="row between"><span>Sound</span>${seg('volume', [[0, 'Off'], [0.4, 'Low'], [0.8, 'High'], [1, 'Max']], save.volume, true)}</div>
      <div class="row between"><span>Code</span>${save.unlimited ? '<span>Unlimited money on</span>'
        : `<div class="code"><input id="code-in" type="text" maxlength="12" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Enter code">${btn('code', 'Apply')}</div>`}</div>
      <div class="row between">${btn('sell', view.confirm === 'sell' ? 'Tap again to sell' : 'Sell this car ' + money(carValue(car)))}${btn('reset', view.confirm === 'reset' ? 'Tap again to wipe all' : 'New game', 'danger')}</div>
      <div class="row between">${btn('credits', 'Sound credits')}${btn('tutorial', 'Tutorial')}${btn('closesettings', 'Done', 'primary')}</div>
    </div></div>`;
  }

  function tryBody(want) {
    const car = current();
    AUDIO.sfx.click();
    if (PARTSMENU.total(PARTSMENU.bill(car, want))) { view.trial = { want }; return; }
    view.trial = null;
    PARTSMENU.apply(car.build, want);
    persist();
  }

  const screens = {
    garage() {
      const car = current();
      if (!car) return needCar();
      const spec = PHYS.makeSpec(car.build), q = quarter(car.build);
      GARAGE.park(save.cars, car);
      // The lot fills the page, with a button lying over each car.
      const lot = GARAGE.layout(UI.width - 64, 390, save.cars);
      const at = (r) => `left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px`;
      const bays = lot.map((p) => `<button class="lotcar ${p.car === car ? 'on' : ''}" data-act="pick" data-id="${p.car.uid}" style="${at(p)}" aria-label="${DATA.CAR[p.car.build.carId].model}"></button>`).join('');
      const thumb = (c) => `<button class="thumb ${c.uid === car.uid ? 'on' : ''} ${c.blown ? 'dead' : ''}" data-act="pick" data-id="${c.uid}"><canvas data-car="own:${c.uid}"></canvas><span>${DATA.CAR[c.build.carId].model}${c.spot === undefined ? ' · stored' : ''}</span></button>`;
      const full = save.cars.length >= DATA.MAX_CARS, stored = save.cars.length - lot.length;
      const mine = () => `<div class="modal" data-act="closecars"><div class="panel dialog mycars" data-act="noop">
          <div class="row between"><h3>My cars · ${lot.length} of ${DATA.MAX_CARS} spaces${stored ? ' · ' + stored + ' stored' : ''}</h3>${btn('closecars', 'Close')}</div>
          <div class="cargrid scroll" data-key="mine">${save.cars.map(thumb).join('')}${full ? '' : '<button class="thumb add" data-act="nav" data-id="dealer">+<span>Buy a car</span></button>'}</div></div></div>`;
      return `<canvas class="studio" id="garage-cv"></canvas>${bays}
        <div class="panel dock">
          <div class="plate">${badge(spec)}<h2 class="${spec.car.model.length > 13 ? 'long' : ''}">${spec.car.model}</h2><p class="${car.blown ? 'bad' : ''}">${car.blown ? 'Engine blown' : `${spec.eng.name} · ${spec.drive}${record(car) ? ' · Dyno ' + record(car).hp + ' hp' : ''}`}</p></div>
          ${car.blown ? `<div class="actions">${repairBtn(car, 'big')}</div>` : `<div class="stats"><div><b>${spec.hp}</b><small>hp</small></div><div><b>${spec.tq}</b><small>Nm</small></div><div><b>${spec.kg}</b><small>kg</small></div><div><b class="${q.blown ? 'bad' : ''}">${q.blown ? 'BLOWS' : q.time.toFixed(2)}</b><small>1/4 mile</small></div></div>`}
          <div class="actions">
            <button class="btn icon" data-act="settings" aria-label="Settings">${ICON.gear}</button>
            <button class="btn icon count" data-act="cars" aria-label="All my cars"><b>${lot.length}/${DATA.MAX_CARS}</b><small>${stored ? '+' + stored + ' stored' : 'cars'}</small></button>
            ${car.blown ? scrapBtn(car) : `<button class="btn icon" data-act="rev" aria-label="Start engine">${ICON.power}</button>` + btn('nav', 'Race', 'primary big', 'race')}
          </div>
        </div>
        <canvas id="revgauge" hidden></canvas>
        ${view.credits ? creditsSheet() : view.settings ? settingsSheet(car) : view.cars ? mine() : ''}`;
    },

    dealer() {
      const list = DATA.CARS.slice().sort((a, b) => a.price - b.price);
      // A new player starts on a car they can afford.
      if (!DATA.CAR[view.dealer]) view.dealer = save.cars.length ? 'silvia' : 'miata';
      const c = DATA.CAR[view.dealer];
      AUDIO.preload([c.engine]); // so the speaker button plays the recording on the first tap
      const spec = PHYS.makeSpec(PHYS.newBuild(c.id));
      const have = save.cars.some((x) => x.build.carId === c.id);
      const full = save.cars.length >= DATA.MAX_CARS;
      const cards = list.map((x) => `<button class="card ${x.id === c.id ? 'on' : ''}" data-act="view" data-id="${x.id}">
          <canvas data-car="new:${x.id}"></canvas><span>${x.model}</span></button>`).join('');
      return `<canvas class="studio" data-studio="dealer"></canvas>
        <div class="plate">${badge(spec)}<h2>${c.model}</h2><p>${spec.hp} hp${have ? ' · In your garage' : save.cars.length ? '' : ' · Pick your first car'}</p></div>
        <div class="deal">
          <button class="btn icon" data-act="hear" data-id="${c.engine}" aria-label="Hear the engine">${ICON.sound}</button>
          <button class="btn primary big ${save.cash >= c.price && !full ? '' : 'poor'}" data-act="buycar" data-id="${c.id}">${full ? 'Garage full' : 'Buy ' + money(c.price)}</button>
        </div>
        ${pages('dealer', 'dealer', 'strip', cards)}`;
    },

    bench() {
      const car = current();
      if (!car) return needCar();
      return BENCH.markup({ car, spec: PHYS.makeSpec(car.build), repair: `<b>Engine blown</b>${repairBtn(car, 'big')}${scrapBtn(car)}` });
    },

    build() {
      const car = current();
      if (!car) return needCar();
      const spec = PHYS.makeSpec(car.build), q = quarter(car.build);
      const groups = slots(car, spec);
      const all = groups.flatMap((g) => g.items);
      if (!all.some((i) => i.id === view.tab)) view.tab = 'induction';
      const group = groups.find((g) => g.items.some((i) => i.id === view.tab));
      const tabs = groups.map((g) => `<button class="${g === group ? 'on' : ''}" data-act="tab" data-id="${g.items[0].id}" data-n="${g.group}">${GROUP_TAB[g.title] || g.title}</button>`).join('');
      const cats = group.items.map((i) => `<button class="cat ${view.tab === i.id ? 'on' : ''}" data-act="tab" data-id="${i.id}"><b>${SHORT_NAME[i.id] || i.name}</b><em class="${i.stock ? '' : 'mod'}">${i.value}</em>${i.dots ? `<i>${Array.from({ length: i.dots[1] }, (_, k) => `<s class="${k < i.dots[0] ? 'lit' : ''}"></s>`).join('')}</i>` : ''}</button>`).join('');
      let title, hint, body, tool = '', dense = false;
      if (car.blown) {
        title = 'Engine blown'; hint = '';
        body = `<div class="wreck"><p>Nothing can be fitted to a dead engine. A rebuild costs what the car cost new.</p>${repairBtn(car, 'big')}${scrapBtn(car)}</div>`;
      } else if (view.tab === 'swap') {
        const list = swapCards(car), last = Math.ceil(list.length / SWAPS) - 1;
        view.swapPage = Math.max(0, Math.min(last, view.swapPage));
        title = 'Engine swap'; hint = 'Drag an engine you own onto the bay.'; body = list.slice(view.swapPage * SWAPS, (view.swapPage + 1) * SWAPS).join('');
        tool = `<span class="turn">${btn('swappage', '‹', '', '', -1)}<i>${view.swapPage + 1}/${last + 1}</i>${btn('swappage', '›', '', '', 1)}</span>`;
      } else if (view.tab === 'pops') {
        title = 'Pops & bangs map'; hint = 'What the exhaust does when you lift.'; body = popsCards(car, spec);
        tool = btn('poptune', 'Sound & colour ›', 'more');
      } else {
        const part = DATA.partFor(DATA.PART[view.tab], car.build.engineId);
        title = part.name; hint = `Drag onto ${part.group === 'chassis' ? 'the car' : 'the engine'}. Tap for details.`; body = partCards(part, car, spec);
        tool = btn('toshop', 'Shop ›', 'more', part.id);
        dense = choices(part, car).length > 4;
      }
      const chassis = !car.blown && DATA.PART[view.tab] && DATA.PART[view.tab].group === 'chassis';
      const picture = chassis ? `<canvas class="chassis" data-car="own:${car.uid}"></canvas>` : '<canvas id="engine-cv"></canvas>';
      return `<div class="groups">${tabs}</div><div class="split ${view.peek ? 'peek' : ''}">
        <nav class="cats scroll" data-key="cats">${cats}</nav>
        <div class="cards scroll ${dense ? 'dense' : ''}" data-key="cards-${view.tab}"><div class="sec"><h3>${title}</h3>${tool}<p>${hint}</p></div>${body}</div>
        <div class="bay">${picture}
          <div class="readout"><div class="figures"><div><b>${spec.hp}</b><small>hp</small></div><div><b>${spec.tq}</b><small>Nm</small></div><div><b>${spec.induction === 'na' ? '–' : spec.tune.boost.toFixed(1)}</b><small>bar</small></div><div><b>${q.blown ? '!' : q.time.toFixed(2)}</b><small>1/4 mile</small></div></div>
            <div class="meters2">${car.blown ? '<div class="load bad"><span>Engine stress</span><em>Blown</em><i><b style="width:100%"></b></i></div>' : loadMeter(spec) + heatMeter(spec)}</div></div>${car.blown ? '' : warnings(car, spec)}</div>
      </div>${view.menu && !car.blown ? partSheet(car, spec) : ''}`;
    },

    shop() {
      const car = current();
      if (!car) return needCar();
      return SHOP.markup({ car, spec: PHYS.makeSpec(car.build), cash: save.cash, width: UI.width - 64, sel: view.shop, quarter });
    },

    crates() {
      return CRATES.markup({ save, opening: view.crate });
    },

    tune() {
      const car = current();
      if (!car) return needCar();
      const spec = PHYS.makeSpec(car.build);
      const L = PHYS.limits(car.build), t = spec.tune;
      const row = (label, key, value, shown, step, range) =>
        `<div class="tune"><span>${label}</span><button data-act="tune" data-id="${key}" data-n="${-step}">−</button><div class="val"><b>${shown}</b><i><s style="width:${pct((value - range[0]) / (range[1] - range[0]))}%"></s></i></div><button data-act="tune" data-id="${key}" data-n="${step}">+</button></div>`;
      const flag = (label, key, options, value, locked) => `<div class="tune flag"><span>${label}</span>${locked ? `<em>${locked}</em>`
        : `<div class="seg">${options.map((n, v) => `<button class="${value === v ? 'on' : ''}" data-act="flag" data-id="${key}" data-n="${v}">${n}</button>`).join('')}</div>`}</div>`;
      const turbo = spec.induction === 'turbo';
      let rows = '';
      if (view.tuneTab === 'launch') {
        rows = flag('Launch control', 'lc', ['Off', 'On'], t.lc ? 1 : 0, L.can.lc ? '' : 'Needs an ECU reflash')
          + flag('Anti-lag', 'als', ['Off', 'On'], t.als ? 1 : 0, L.can.als ? '' : turbo ? 'Needs a piggyback ECU' : 'Needs a turbo');
        if (spec.launchControl) rows += row('Launch RPM', 'launch', t.launch, t.launch, 200, L.launch);
      } else if (view.tuneTab === 'pops') {
        const level = (label, key, names) => row(label, key, t[key], names[t[key]], 1, L[key]);
        const hues = Object.keys(G.FX.HUES).concat('rainbow').map((id) => {
          const h = G.FX.HUES[id];
          return `<button class="hue ${t.popHue === id ? 'on' : ''} ${h ? '' : 'rainbow'}" ${h ? `style="--c:rgb(${h.layers[1][0]})"` : ''} data-act="hue" data-id="${id}" aria-label="${h ? h.name : 'Rainbow'} flames"></button>`;
        }).join('');
        rows = flag('Exhaust map', 'pops', ['Off', 'Street', 'Race'], t.pops, L.can.pops ? '' : 'Needs an ECU reflash')
          + `<div class="hues" role="group" aria-label="Flame colour">${hues}</div>`
          + level('How many', 'popAmt', ['None', 'Rare', 'Few', 'Normal', 'Lots', 'Max'])
          + level('Volume', 'popVol', ['', 'Quiet', 'Soft', 'Normal', 'Loud', 'Max'])
          + level('Flame size', 'popFlame', ['No flames', 'Small', 'Normal', 'Huge'])
          + row('From RPM', 'popFrom', t.popFrom, t.popFrom, 250, L.popFrom);
      } else if (view.tuneTab === 'drive') {
        // Up to eight gears: two to a line.
        const gears = t.gears.map((g, i) => `<div class="tune gear"><span>${i + 1}</span><button data-act="tune" data-id="gear${i}" data-n="-0.05">−</button><b>${g.toFixed(2)}</b><button data-act="tune" data-id="gear${i}" data-n="0.05">+</button></div>`).join('');
        rows = row('Tire pressure', 'pressure', t.pressure, t.pressure.toFixed(2) + ' bar', 0.05, L.pressure)
          + row('Final drive', 'final', t.final, t.final.toFixed(2), 0.1, L.final) + `<div class="gears">${gears}</div>`;
      } else {
        if (L.boost[1]) rows += row('Boost', 'boost', t.boost, t.boost.toFixed(2) + ' bar', 0.05, L.boost);
        rows += row('Air / Fuel', 'afr', t.afr, t.afr.toFixed(1), 0.2, L.afr);
        rows += row('Ignition timing', 'timing', t.timing, (t.timing > 0 ? '+' : '') + t.timing + '°', 1, L.timing);
        rows += row('Rev limit', 'revLimit', t.revLimit, t.revLimit, 100, L.revLimit);
      }
      // The pops tab also shows the back of the car, so the colour and size of the flames can be seen.
      const popping = view.tuneTab === 'pops';
      const quiet = popping && !t.pops && spec.loud < 2;
      const back = popping ? `<canvas id="popcar"></canvas><p class="hint">${quiet ? 'Silent for now: pick a Street or Race map, or fit a louder exhaust.' : 'Hold to rev, then let go.'}</p>` : '';
      return `<div class="split"><div class="list scroll" data-key="tune-${view.tuneTab}">${seg('tunetab', [['engine', 'Engine'], ['launch', 'Launch'], ['drive', 'Gearing'], ['pops', 'Pops']], view.tuneTab)}${rows}${btn('tunereset', 'Reset to stock tune')}</div>
        <div class="dynobox"><div class="bay"><canvas id="engine-cv"></canvas><div class="vitals">${vitals(spec)}${car.blown ? '' : '<button id="rev-hold" class="hold">Hold to rev</button>'}</div></div>
          ${back}</div></div>`;
    },

    // The bay fills the screen: the graph is on the wall TV, the engine's temperature and strain beside the sign.
    dyno() {
      const car = current();
      if (!car) return needCar();
      const spec = PHYS.makeSpec(car.build);
      const best = record(car);
      const compare = [['before', 'Before'], ['stock', 'Stock']].map(([id, name]) => `<button class="${view.compare === id ? 'on' : ''}" data-act="dynocmp" data-id="${id}">${name}</button>`).join('');
      const meter = (id, label) => `<div class="meter" id="${id}-box"><small>${label}</small><b id="${id}"></b><i><u id="${id}-bar"></u></i></div>`;
      const controls = car.blown
        ? `<div class="fix">${repairBtn(car, 'big')}${scrapBtn(car)}</div>`
        : `<button id="dyno-rev" class="hold puck">Rev</button>${spec.nosHp ? '<button id="dyno-nos" class="hold puck nos">N2O</button>' : ''}<button id="dyno-gas" class="pedal gas" aria-label="Gas">${CONTROLS.PEDAL.gas}</button>`;
      return `<canvas id="dyno-scene"></canvas>
        <div class="dwall">${meter('d-temp', 'Engine heat')}${meter('d-stress', 'Engine stress')}<div class="rec"><small>Record</small><b id="d-record">${best ? best.hp + ' hp' : 'none yet'}</b></div></div>
        <div class="tv">
          <div class="tvhead">
            <span class="tv-hp"><b id="d-hp">0</b><em>HP</em></span><span class="tv-tq"><b id="d-tq">0</b><em>NM</em></span>
            <span class="live"><span><b id="d-rpm">0</b> rpm</span><span><b id="d-boost">0.00</b> bar</span><span><b id="d-whp">0</b> wheel hp</span></span>
          </div>
          <canvas id="dyno-graph"></canvas>
          <div class="tvfoot"><small id="d-peak"></small><div class="cmp">${compare}<button data-act="dynopin" id="d-pin" disabled>Set before</button></div></div>
        </div>
        ${controls}`;
    },

    paint() {
      const car = current();
      if (!car) return needCar();
      if (view.rimEdit) {
        const id = view.rimEdit.wheel, name = id < 0 ? 'Factory wheel' : LOOKS.wheel.items.find((it) => it.v === id).name;
        return RIMEDIT.html(view.rimEdit, { name, wallet: wallet() });
      }
      // Only a car with cut-out parts has the Parts tab.
      const tabs = STYLE_TABS.filter((t) => t[0] !== 'parts' || G.BODY.supports(car.build.carId));
      const tab = tabs.find((t) => t[0] === view.styleTab) || tabs[0];
      const shown = trialBuild(car);
      const slot = tab[2].includes(view.look[tab[0]]) ? view.look[tab[0]] : tab[2][0];
      const paintRim = tab[0] === 'wheels' ? '<button class="paintrim" data-act="rimedit">Paint rim</button>' : '';
      const slots = tab[2].length > 1 ? `<div class="chips-row">${tab[2].map((key) => `<button class="${key === slot ? 'on' : ''}" data-act="lookslot" data-id="${key}">${LOOKS[key].label}</button>`).join('')}${paintRim}</div>` : '';
      const groups = tab[0] === 'parts'
        ? PARTSMENU.markup({ car, shown, chosen: view.part, kits: kitOrder(car.build.carId), pages, money })
        : `${slots}<div class="options">${tab[0] === 'kits' ? kitCards(car, shown) : lookTiles(car, shown, slot)}</div>`;
      let buy = '';
      if (view.trial) {
        const [name, price] = trialOffer(car);
        buy = `<div class="buybar"><span>${name} <b>${money(price)}</b></span>${btn('buylook', 'Buy', 'primary')}${btn('untry', '✕')}</div>`;
      }
      return `<canvas class="studio style ${tab[0]}" data-studio="style"></canvas>${buy}
        ${seg('styletab', tabs.map(([id, n]) => [id, n]), tab[0])}
        ${groups}`;
    },

    race() {
      const car = current();
      if (!car) return needCar();
      // The highway kinds have no use for the drag strip.
      const road = view.kind === 'highway' || view.kind === 'cruise';
      const locations = SCENE.LIST.filter((l) => !road || l.id !== 'strip')
        .map((l) => `<button class="loc ${sceneFor(view.kind) === l.id ? 'on' : ''}" data-act="loc" data-id="${l.id}"><canvas data-loc="${l.id}"></canvas><span>${l.name}</span></button>`).join('');
      return RACEMENU.markup({ save, view, car, locations, pages, unlocked, canBet: canBet() && save.cars.length < DATA.MAX_CARS, repair: repairBtn(car, 'big') + scrapBtn(car) });
    },

    result() {
      return RESULTS.markup(view.result, save);
    },
  };

  // ---------- canvas art ----------
  const dpr = () => Math.min(3, (window.devicePixelRatio || 1) * UI.scale);

  // The middle of an element and its width, in the stage's own pixels.
  function place(el) {
    const b = el.getBoundingClientRect(), mid = DRAGFIT.local($('stage'), b.left + b.width / 2, b.top + b.height / 2);
    return { x: mid.x, y: mid.y, w: (UI.rotated ? b.height : b.width) / UI.scale };
  }

  // The shop: the pixel-art room, and the part that just came off a shelf.
  let stopTill = null;
  function paintShop(root) {
    const room = root.querySelector('canvas.room');
    if (!room) return;
    if (room.dataset.room === 'wall') SHOPSCENE.wall(room);
    else stopTill = SHOPSCENE.play(room, current().build, () => {
      const since = performance.now() - (view.cheer || -1e9), spoke = performance.now() - (view.spoke || -1e9);
      const happy = since < 2600;
      return { talking: spoke < 1100, happy };
    });
    // Her portrait beside the parts guide.
    const face = root.querySelector('canvas[data-mia]'), portrait = G.ART.get('mia');
    if (face && portrait) {
      const { c, w, h } = sized(face);
      const tall = Math.min(h, (w * portrait.height) / portrait.width), wide = (tall * portrait.width) / portrait.height;
      c.imageSmoothingQuality = 'high';
      c.drawImage(portrait, (w - wide) / 2, h - tall, wide, tall);
    }
    const art = root.querySelector('.buycard .mini-head canvas');
    if (art && view.fly) {
      const to = place(art), from = view.fly;
      art.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w})` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.85,.25,1.08)' });
    }
    view.fly = null;
  }

  function sized(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, k = dpr();
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    return { c, w, h, k };
  }

  // The dealership picture, measured in its own pixels: where tyres rest on the turntable, and its front edge.
  const SHOWROOM = { w: 1672, h: 941, wheels: 594, edge: 650 };

  // Fills the screen with the dealership and stands the car on the turntable.
  function showroom(cv, build) {
    const { c, w, h, k } = sized(cv);
    const img = G.ART.get('dealer');
    if (!w || !h || !img) return;
    const z = Math.max(w / SHOWROOM.w, h / SHOWROOM.h);
    // Cut off the ceiling before the floor, so the whole turntable stays above the row of cars.
    const left = (w - SHOWROOM.w * z) / 2, top = Math.max(h - SHOWROOM.h * z, Math.min(0, h - 94 - SHOWROOM.edge * z));
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, left, top, SHOWROOM.w * z, SHOWROOM.h * z);

    const geo = G.GEO[build.carId];
    const s = Math.min((SHOWROOM.w * z * 0.48) / geo.L, 1.15);
    const ground = top + SHOWROOM.wheels * z;
    const place = { x: w / 2 - (geo.L * s) / 2, ground, s, spin: 0.3 };
    const off = canvas(cv.width, cv.height);
    const oc = off.getContext('2d');
    oc.setTransform(k, 0, 0, k, 0, 0);
    RENDER.drawCar(oc, build, Object.assign({ shadow: false }, place));
    // A contact shadow, then a faint reflection in the polished deck.
    c.save();
    c.translate(w / 2, ground);
    c.scale(1, 0.085);
    c.fillStyle = radial(c, 0, 0, geo.L * s * 0.2, geo.L * s * 0.56, [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]);
    c.fillRect(-geo.L * s, -geo.L * s, geo.L * s * 2, geo.L * s * 2);
    c.restore();
    c.save();
    c.beginPath();
    c.rect(0, ground, w, 34 * z);
    c.clip();
    c.globalAlpha = 0.16;
    c.translate(0, ground * 2);
    c.scale(1, -1);
    c.drawImage(off, 0, 0, w, h);
    c.restore();
    c.drawImage(off, 0, 0, w, h);
  }

  // A lit showroom with a polished floor.
  function studio(cv, build, o) {
    const { c, w, h, k } = sized(cv);
    if (!w || !h) return;
    const geo = G.GEO[build.carId];
    const cx = w * o.cx, ground = h - o.lift;
    const s = Math.min((w * o.wide) / (geo.L + 30), (ground - o.top) / (geo.H + 26), 1.3);
    const horizon = ground - Math.min(34, ground * 0.2);

    c.fillStyle = linear(c, 0, 0, 0, horizon, [[0, '#080a11'], [1, '#1d2336']]);
    c.fillRect(0, 0, w, horizon);
    for (let i = 0; i < 8; i++) {
      const x = ((i + 0.5) * w) / 8;
      c.fillStyle = linear(c, x - 22, 0, x + 22, 0, [[0, 'rgba(130,160,235,0)'], [0.5, 'rgba(130,160,235,.085)'], [1, 'rgba(130,160,235,0)']]);
      c.fillRect(x - 22, 0, 44, horizon);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(x + w / 16, 0, 1.5, horizon);
    }
    c.save();
    c.shadowColor = '#9fc4ff';
    c.shadowBlur = 16 * k;
    c.fillStyle = '#e8f1ff';
    for (const [x, len] of [[0.06, 0.2], [0.4, 0.26], [0.8, 0.14]]) c.fillRect(w * x, 7, w * len, 3);
    c.shadowColor = '#ff2e45';
    c.fillStyle = '#ff2e45';
    c.fillRect(0, horizon - 1.5, w, 1.6);
    c.restore();

    c.fillStyle = linear(c, 0, horizon, 0, h, [[0, '#2a3044'], [0.3, '#141824'], [1, '#07080d']]);
    c.fillRect(0, horizon, w, h - horizon);
    c.strokeStyle = 'rgba(255,255,255,.045)';
    c.lineWidth = 1;
    for (let i = -9; i <= 9; i++) { c.beginPath(); c.moveTo(cx + i * 52, horizon); c.lineTo(cx + i * 190, h); c.stroke(); }
    c.save();
    c.translate(cx, ground);
    c.scale(1, 0.2);
    c.fillStyle = radial(c, 0, 0, 0, geo.L * s * 0.85, [[0, 'rgba(190,210,255,.28)'], [1, 'rgba(190,210,255,0)']]);
    c.fillRect(-w, -w, w * 2, w * 2);
    c.restore();

    const place = { x: cx - (geo.L * s) / 2, ground, s, spin: 0.3 };
    const off = canvas(cv.width, cv.height);
    const oc = off.getContext('2d');
    oc.setTransform(k, 0, 0, k, 0, 0);
    RENDER.drawCar(oc, build, Object.assign({ shadow: false }, place));
    c.save();
    c.globalAlpha = 0.24;
    c.translate(0, ground * 2 + 1);
    c.scale(1, -1);
    c.drawImage(off, 0, 0, w, h);
    c.restore();
    c.fillStyle = linear(c, 0, ground, 0, ground + Math.max(20, geo.H * s * 0.5), [[0, 'rgba(10,11,18,0)'], [1, 'rgba(10,11,18,.96)']]);
    c.fillRect(0, ground + 1, w, h - ground);
    RENDER.drawCar(c, build, place);
  }

  // What each location's thumbnail shows: its picture, how far along it to look, and which rows.
  const THUMB = {
    strip: ['strip-start', 0.34, 30, 580], alpine: ['alpine-far', 0.54], sunset: ['sunset-far', 0.69], city: ['city-far', 0.72],
  };

  // The engine room keeps its engine running across redraws, until the screen is left.
  let room = null, benchUi = null;
  function closeBench() {
    if (!benchUi) return;
    benchUi.destroy();
    benchUi = null;
    bay.run(PHYS.IDLE, 0);
  }
  function openBench(car) {
    const key = car.uid + JSON.stringify([car.build.engineId, car.build.parts, car.build.tune, car.blown]);
    if (!room || room.key !== key) room = { key, sim: new PHYS.Bench(PHYS.makeSpec(car.build)) };
    benchUi = BENCH.open($('screen'), {
      car, spec: room.sim.spec, bay, room,
      onBlow() {
        car.blown = true;
        persist();
        toast('Engine blown. Repair is ' + money(repairCost(car)));
        setTimeout(() => { if (view.screen === 'bench' && current() === car) render(); }, 2600);
      },
    });
  }

  function buildFor(ref) {
    const [kind, id] = ref.split(':');
    if (kind === 'own') return save.cars.find((c) => c.uid === id).build;
    return kind === 'rival' ? G.rivalBuild(DATA.RIVAL[id]) : PHYS.newBuild(id);
  }

  // ---------- live pictures: the engine bay and the dyno ----------
  const bay = ENGINEVIEW.create();
  let dynoRig = null;
  const dynoRuns = new Map();

  function closeDyno() {
    if (!dynoRig) return;
    const last = dynoRig.api.last();
    if (last) dynoRuns.set(dynoRig.key, last);
    dynoRig.api.destroy();
    dynoRig = null;
  }

  // What the curves on the dyno are measured against: the pull saved as "before", or this car untouched.
  function compareRun(car) {
    if (view.compare === 'stock') {
      const stock = Object.assign(PHYS.newBuild(car.build.carId), { engineId: car.build.engineId });
      return Object.assign(DYNO.pullOf(stock), { name: 'STOCK' });
    }
    const saved = car.dynoBefore[car.build.engineId];
    return saved ? Object.assign({}, saved, { name: 'BEFORE' }) : null;
  }

  function saveBefore(car, run) {
    car.dynoBefore[car.build.engineId] = { hp: run.hp, tq: run.tq, points: run.points };
    persist();
    if (dynoRig) dynoRig.api.compareWith(compareRun(car));
  }

  function openDyno(car) {
    const key = car.uid + ':' + car.build.engineId;
    const el = {};
    for (const id of ['d-hp', 'd-tq', 'd-rpm', 'd-boost', 'd-whp', 'd-peak', 'd-temp', 'd-temp-bar', 'd-temp-box', 'd-stress', 'd-stress-bar', 'd-stress-box', 'd-pin']) el[id] = $(id);
    // The DOM is only touched when a figure changes.
    const show = (id, text) => { if (el[id].textContent !== text) el[id].textContent = text; };
    const meter = (id, share, text, hot) => {
      show(id, text);
      el[id + '-bar'].style.width = Math.round(PHYS.clamp(share, 0, 1) * 100) + '%';
      el[id + '-box'].classList.toggle('bad', hot);
    };
    const whole = (rpm) => (Math.round(rpm / 100) * 100).toLocaleString('en-US');
    const api = DYNO.create($('dyno-scene'), $('dyno-graph'), {
      build: car.build, previous: dynoRuns.get(key), blown: car.blown, reference: compareRun(car),
      onData(run, manifold, full) {
        // Live figures while it pulls, the peaks once it is over.
        const hp = run.pulling ? run.hp : run.peakHp, tq = run.pulling ? run.tq : run.peakTq;
        show('d-hp', String(Math.round(hp)));
        show('d-tq', String(Math.round(tq)));
        show('d-whp', String(Math.round(hp * 0.86)));
        show('d-rpm', (Math.round(run.rpm / 10) * 10).toLocaleString('en-US'));
        show('d-boost', manifold.toFixed(2));
        show('d-peak', run.peakHp ? `Peak ${Math.round(run.peakHp)} hp @ ${whole(run.peakHpRpm)} · ${Math.round(run.peakTq)} Nm @ ${whole(run.peakTqRpm)}` : '');
        const stress = car.blown ? 1 : Math.min(1, run.stress / 1.5);
        meter('d-temp', (run.temp - 60) / (PHYS.COOKING + 10 - 60), Math.round(run.temp) + '°C', run.temp > PHYS.HOT);
        meter('d-stress', stress, Math.round(stress * 100) + '%', stress > 0.3);
        el['d-pin'].disabled = !(run.done && full && run.points.length > 20);
      },
      onDone(result, full) {
        if (!full) { toast('Part-throttle pull. Floor it to set a figure.'); return; }
        // The first pull of an engine is the one later tunes are compared with.
        if (!car.dynoBefore[car.build.engineId]) saveBefore(car, result);
        // Beating the car's own record pays.
        const best = record(car);
        if (best && result.hp <= best.hp) return;
        const reward = best ? Math.round((result.hp - best.hp) * 15) : result.hp * 2;
        car.dyno[car.build.engineId] = { hp: result.hp, tq: result.tq };
        $('d-record').textContent = `${result.hp} hp`;
        const got = CAREER.gainXp(save, 10);
        if (!save.unlimited) save.cash += reward + got.cash;
        AUDIO.sfx.cash();
        toast(`${best ? 'New record' : 'First pull'}: ${result.hp} hp. +${money(reward)}`);
        persist();
        const cash = document.querySelector('.cash');
        if (cash) cash.textContent = wallet();
      },
      onBlow() {
        car.blown = true;
        persist();
        toast('Engine blown. Repair is ' + money(repairCost(car)));
        setTimeout(() => { if (view.screen === 'dyno' && current() === car) render(); }, 2600);
      },
    });
    dynoRig = { key, api, car };
  }

  // Hold-to-rev on the engine bay screens.
  const revver = { gas: 0, pedal: 0, egt: 300, rpm: PHYS.IDLE, boost: 0, flame: 0, hue: 'classic', raf: 0, last: 0, quiet: 0, sound: null, spec: null, crackle: null };

  // The back of the car on the pops tab. `flame` runs 0 to 1; false means the canvas is gone.
  function drawPopCar(flame, spec, hue) {
    const cv = $('popcar'), car = current();
    if (!cv || !car) return false;
    const k = dpr(), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const c = cv.getContext('2d'), build = car.build, geo = G.GEO[build.carId];
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = linear(c, 0, 0, 0, H, [[0, '#0d101b'], [0.82, '#171c2b'], [0.83, '#252b3d'], [1, '#0d0f17']]);
    c.fillRect(0, 0, W, H);
    const [first] = G.EXHAUST.openings(geo, RENDER.shape(geo), (build.parts || {}).exhaust);
    const s = (H - 8) / 128, ground = H - 6, pose = { x: W * 0.54 - first.x * s, ground, s, spin: 0 };
    RENDER.drawCar(c, build, pose);
    const size = spec.pop.size;
    if (flame > 0.05 && size) {
      const mouths = RENDER.exhaust(build, pose);
      mouths.forEach((m, i) => G.FX.flame(c, m.x, m.y, m.angle, (70 + 100 * flame) * s * size, (9 + 11 * flame) * s * size, false, hue, m.r, !i));
      G.FX.light(c, mouths[0].x - 40 * s, ground, 130 * s * size, 14, G.FX.HUES[hue].halo, 0.6 * flame);
    }
    return true;
  }

  // Three flashes after a change, to show what was picked.
  let popRaf = 0;
  function popDemo() {
    cancelAnimationFrame(popRaf);
    const car = current();
    if (!car || !$('popcar')) return;
    const spec = PHYS.makeSpec(car.build), t0 = performance.now();
    const shots = spec.pop.amt ? [[0, 110], [190, 280], [380, 540]] : [];
    let hue = G.FX.pick(spec.pop.hue), which = -1;
    const tick = (now) => {
      const t = now - t0, n = shots.findIndex(([a, b]) => t >= a && t < b);
      if (n >= 0 && n !== which) { which = n; hue = G.FX.pick(spec.pop.hue); }
      if (!revver.raf && drawPopCar(n >= 0 ? (n === 2 ? 1 : 0.6) : 0, spec, hue) && t < 620) popRaf = requestAnimationFrame(tick);
    };
    popRaf = requestAnimationFrame(tick);
  }
  function revStop() {
    cancelAnimationFrame(revver.raf);
    cancelAnimationFrame(popRaf);
    if (revver.sound) revver.sound.stop();
    Object.assign(revver, { gas: 0, pedal: 0, egt: 300, rpm: PHYS.IDLE, boost: 0, flame: 0, raf: 0, sound: null });
    bay.run(PHYS.IDLE, 0);
  }
  function revLoop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - revver.last) / 1000));
    revver.last = now;
    const s = revver.spec, gas = revver.gas;
    let limiter = false;
    revver.pedal = PHYS.pedalTo(revver.pedal, gas, dt);
    revver.rpm = PHYS.freeRev(s, revver.rpm, revver.pedal, s.revLimit, now / 1000, dt);
    if (gas && revver.rpm > s.revLimit - 60) { revver.rpm = s.revLimit - 260; limiter = true; }
    let want = s.boostAt(revver.rpm) * 0.8 * revver.pedal;
    if (s.als && revver.rpm > 3000) want = Math.max(want, s.boostAt(revver.rpm) * 0.7);
    revver.boost += (want - revver.boost) * Math.min(1, (want > revver.boost ? 3 : s.als ? 1.5 : 10) * dt);
    const bang = revver.crackle.step(dt, { gas, rpm: revver.rpm, pops: s.pops, als: s.als, loud: s.loud, pop: s.pop });
    revver.flame = bang ? (bang === 2 ? 1 : 0.55) : Math.max(0, revver.flame - dt * 7);
    if (bang) revver.hue = G.FX.pick(s.pop.hue);
    const egt = PHYS.exhaustTemp({ rev: revver.rpm / s.revLimit, load: revver.pedal * 0.35, boost: revver.boost, afr: s.tune.afr, timing: s.tune.timing, limiter, lit: s.als && !gas && revver.rpm > 3000 });
    revver.egt += (egt - revver.egt) * Math.min(1, dt * (egt > revver.egt ? 1.6 : 0.6));
    const flame = revver.flame || (limiter ? 0.3 : 0);
    bay.run(revver.rpm, revver.boost, { throttle: revver.pedal, flame, hue: revver.hue, size: s.pop.size, egt: revver.egt });
    drawPopCar(flame, s, revver.hue);
    if (revver.sound) revver.sound.update(revver.rpm, revver.pedal, revver.boost, { limiter, bang, popGain: s.pop.gain, als: s.als });
    revver.quiet = !gas && revver.rpm <= s.idle + 200 && !revver.crackle.left ? revver.quiet + dt : 0;
    if (revver.quiet > 2.2) revStop();
    else revver.raf = requestAnimationFrame(revLoop);
  }
  function revPress(on) {
    const car = current();
    if (!car || car.blown) return;
    revver.gas = on ? 1 : 0;
    if (!on) return;
    const spec = (revver.spec = PHYS.makeSpec(car.build));
    cancelAnimationFrame(popRaf);
    if (!revver.raf) { revver.crackle = new PHYS.Crackle(); revver.rpm = spec.idle; revver.hue = G.FX.pick(spec.pop.hue); }
    if (!revver.sound) revver.sound = AUDIO.createEngine(spec.eng, spec.sound);
    if (!revver.raf) { revver.last = performance.now(); revver.raf = requestAnimationFrame(revLoop); }
  }

  function paintCanvases(root) {
    const car = current();
    shots = [];
    const gc = $('garage-cv');
    if (gc) GARAGE.show(gc, { dpr: dpr(), cars: save.cars, selected: car });
    const ec = $('engine-cv');
    // The engine room attaches the view itself.
    if (!ec) bay.detach();
    else if (view.screen !== 'bench') { bay.set(car.build, car.blown); bay.attach(ec); }
    if ($('dyno-scene')) openDyno(car);
    // The gas pedal answers to how far down it the finger is.
    if ($('dyno-gas')) CONTROLS.throttle($('dyno-gas'), (v) => { AUDIO.unlock(); if (dynoRig) dynoRig.api.press(v); });
    root.querySelectorAll('canvas[data-studio]').forEach((cv) => {
      const kind = cv.dataset.studio;
      if (kind === 'dealer') showroom(cv, PHYS.newBuild(view.dealer));
      // The Parts tab keeps its materials down the left, so the car stands a little right of the middle.
      else if (kind === 'style') studio(cv, trialBuild(current()), cv.classList.contains('parts') ? { cx: 0.56, wide: 0.66, lift: 24, top: 8 } : { cx: 0.5, wide: 0.62, lift: 30, top: 14 });
      else studio(cv, view.result.pinkBuild || current().build, { cx: 0.29, wide: 0.5, lift: 74, top: 110 });
    });
    root.querySelectorAll('canvas[data-car]').forEach((cv) => RENDER.preview(cv, buildFor(cv.dataset.car), { zoom: UI.scale }));
    root.querySelectorAll('canvas[data-icon]').forEach((cv) => {
      const { c, w, h } = sized(cv);
      const [id, what] = cv.dataset.icon.split(':');
      ICONS.draw(c, w, h, id, what, car.build.engineId);
    });
    root.querySelectorAll('canvas[data-wheel]').forEach((cv) => {
      const { c, w, h } = sized(cv);
      const car = current().build, style = +cv.dataset.wheel;
      RENDER.wheelIcon(c, w / 2, h / 2, Math.min(w, h) / 2 - 1, Object.assign({}, car, { wheel: style }));
    });
    root.querySelectorAll('canvas[data-kit]').forEach((cv) => later(() => {
      const build = Object.assign({}, car.build);
      PARTSMENU.setKit(build, +cv.dataset.kit);
      shot(cv, build, null);
    }));
    root.querySelectorAll('canvas[data-bodypart]').forEach((cv) => later(() => {
      const [slot, k] = cv.dataset.bodypart.split(':');
      const build = Object.assign({}, car.build);
      PARTSMENU.apply(build, { slot, k: +k });
      shot(cv, build, G.PHOTO.frame(G.GEO[build.carId], slot, +k));
    }));
    root.querySelectorAll('canvas[data-engine]').forEach((cv) => {
      const { c, w, h } = sized(cv);
      ENGINEVIEW.still(c, 0, 0, w, h, Object.assign(PHYS.newBuild(car.build.carId), { engineId: cv.dataset.engine }), true);
    });
    root.querySelectorAll('canvas[data-crate]').forEach((cv) => CRATES.still(cv, cv.dataset.crate));
    if ($('crate-cv') && view.crate) showCrate($('crate-cv'));
    root.querySelectorAll('canvas[data-loc]').forEach((cv) => {
      const { c, w, h } = sized(cv);
      const [name, along, top = 0, bottom] = THUMB[cv.dataset.loc], img = G.ART.get(name);
      if (!img) return;
      const tall = (bottom || img.height) - top;
      const across = Math.min(img.width, (tall * w) / h);
      const from = Math.max(0, Math.min(img.width - across, img.width * along - across / 2));
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, from, top, across, tall, 0, 0, w, h);
    });
    if ($('popcar') && !revver.raf) drawPopCar(0, PHYS.makeSpec(car.build), 'classic');
  }

  let stopRim = null; // the rim paint screen's clean-up

  // ---------- crates ----------
  let stopCrate = null;
  function showCrate(cv) {
    const opening = view.crate, prize = opening.prize;
    stopCrate = CRATES.play(cv, {
      type: prize.crate, rarity: prize.rarity, opened: opening.revealed,
      art: CRATES.art(prize, current(), save.cars),
      onBurst: () => { AUDIO.sfx.backfire(); AUDIO.sfx.near(); },
      onReveal: () => {
        opening.revealed = true;
        const card = $('prize');
        if (card) card.classList.add('on');
        AUDIO.sfx.cash();
      },
    });
  }

  // ---------- rendering ----------
  function render() {
    closeDyno();
    closeBench();
    if (stopCrate) stopCrate();
    stopCrate = null;
    if (stopTill) stopTill();
    stopTill = null;
    if (stopRim) stopRim();
    stopRim = null;
    const root = $('screen');
    const painting = view.screen === 'paint' && !!view.rimEdit && !!current();
    const scroll = {};
    root.querySelectorAll('.scroll').forEach((e) => { scroll[e.dataset.key] = [e.scrollLeft, e.scrollTop]; });
    const sig = [view.screen, view.styleTab, view.kind, view.cls].join();
    if (current()) AUDIO.preload([current().build.engineId]);
    const changed = root.dataset.view !== sig;
    root.dataset.view = sig;
    const result = view.screen === 'result';
    const level = CAREER.levelOf(save.xp);
    const waiting = CAREER.crateCount(save);
    const crateBtn = `<button class="helpbtn" data-act="help" aria-label="Ask Manny">?</button><button class="cratebtn ${waiting ? 'ready' : ''}" data-act="nav" data-id="crates" aria-label="Crates">${ICON.crate}<b>${waiting}</b></button>`;
    const rail = result || painting ? '' : `<nav class="rail"><div class="logo">R<i></i></div>${NAV.map(([id, n]) => `<button class="${view.screen === id ? 'on' : ''}" data-act="nav" data-id="${id}">${ICON[id]}<span>${n}</span></button>`).join('')}</nav>`;
    // The engine room uses the whole height.
    let top = result || painting || view.screen === 'bench' || view.screen === 'dyno' ? '' : `<header class="top"><h1>${view.screen === 'crates' ? 'Crates' : NAV.find((n) => n[0] === view.screen)[1]}</h1>
      <div class="xp"><span>LVL ${level}</span><i><b style="width:${pct((save.xp - CAREER.xpAt(level)) / (CAREER.xpAt(level + 1) - CAREER.xpAt(level)))}%"></b></i></div>
      ${crateBtn}<div class="cash">${wallet()}</div></header>`;
    // The showroom picture says where you are, so only the money and Manny sit on top of it.
    if (view.screen === 'dealer') top = `<header class="top"><button class="helpbtn" data-act="help" aria-label="Ask Manny">?</button><div class="cash">${wallet()}</div></header>`;
    if (view.screen === 'build' && current()) {
      const spec = PHYS.makeSpec(current().build);
      top = `<header class="top build"><h1>Workshop<small>${spec.eng.name}</small></h1><span class="tag good">${spec.hp} HP now</span><span class="tag">Safe ${spec.safeRedline.toLocaleString('en-US')} rpm</span>
        <button class="btn peek ${view.peek ? 'primary' : ''}" data-act="peek">${ICON.eye} ${view.peek ? 'Parts' : 'Peek'}</button>${crateBtn}<div class="cash">${wallet()}</div></header>`;
    }
    root.innerHTML = `${rail}<main class="page p-${view.screen} ${painting ? 'p-rim' : ''} ${changed ? 'enter' : ''}">${top}<section class="content">${screens[view.screen]()}</section></main>`;
    if (painting) stopRim = RIMEDIT.mount(root, view.rimEdit, { car: current(), zoom: UI.scale, money });

    root.querySelectorAll('.scroll').forEach((e) => {
      const kept = scroll[e.dataset.key];
      if (kept) { [e.scrollLeft, e.scrollTop] = kept; return; }
      const focus = e.dataset.focus && e.querySelector(e.dataset.focus);
      // Open on the page that holds it. Before the first win the practice card stays in view.
      if (!focus || !(save.beaten.length || view.screen === 'dealer' || view.screen === 'paint')) return;
      const cards = Array.from(e.children), n = perPage(e);
      const first = cards[Math.max(0, Math.min(cards.length - n, Math.floor(cards.indexOf(focus) / n) * n))];
      e.scrollLeft = first.offsetLeft - cards[0].offsetLeft;
    });
    root.querySelectorAll('.pages').forEach(markPages);
    paintCanvases(root);
    paintShop(root);
    if (view.screen === 'bench' && current()) openBench(current());
    // Keep the chosen slot in sight in the list.
    const cat = root.querySelector('.cat.on');
    if (cat) {
      const list = cat.parentElement;
      if (cat.offsetTop < list.scrollTop + 16 || cat.offsetTop + cat.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = cat.offsetTop - list.clientHeight / 2;
    }
    if (view.screen === 'build') showOff();
    TUTOR.sync();
  }

  // While a part is being fitted the panels get out of the way, so the engine fills the screen.
  let showTimer = 0;
  function showOff() {
    clearTimeout(showTimer);
    const split = document.querySelector('.p-build .split');
    if (!split) return;
    split.classList.toggle('fitting', bay.animating);
    if (bay.animating) showTimer = setTimeout(showOff, 120);
  }

  // ---------- sound previews ----------
  let revTimer = 0;
  function stopRev() {
    revStop();
    cancelAnimationFrame(revTimer);
    if (idleSound) idleSound.stop();
    idleSound = null;
    const g = $('revgauge');
    if (g) g.hidden = true;
  }
  // A couple of blips to hear an engine, with whatever is bolted to it.
  function revEngine(spec) {
    stopRev();
    const e = spec.eng, forced = spec.induction, peak = spec.tune.boost;
    idleSound = AUDIO.createEngine(e, spec.sound);
    if (!idleSound) { toast('Sound is not available here'); return; }
    const t0 = performance.now(), crackle = new PHYS.Crackle(), top = spec.safeRedline;
    let rpm = spec.idle, pedal = 0, boost = 0, last = t0;
    const tick = (now) => {
      const t = (now - t0) / 1000, dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const gas = (t > 0.8 && t < 1.45) || (t > 2.3 && t < 4.1) ? 1 : 0;
      pedal = PHYS.pedalTo(pedal, gas, dt);
      rpm = Math.min(spec.revLimit - 120, PHYS.freeRev(spec, rpm, pedal, spec.revLimit, t, dt));
      boost = forced !== 'na' && gas && rpm > 2500 ? Math.min(peak, boost + peak * 1.2 * dt) : Math.max(0, boost - 4 * dt);
      idleSound.update(rpm, pedal, boost, { als: spec.als, popGain: spec.pop.gain, bang: crackle.step(dt, { gas, rpm, pops: spec.pops, als: spec.als, loud: spec.loud, pop: spec.pop }) });
      const g = $('revgauge');
      if (g) {
        g.hidden = false;
        const k = dpr() * 0.8;
        if (g.width !== Math.round(200 * k)) { g.width = g.height = Math.round(200 * k); }
        const c = g.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        c.clearRect(0, 0, 200, 200);
        GAUGES.tach(c, 100, 100, 196, { style: save.dash, rpm, max: Math.ceil((top + 500) / 1000) * 1000, red: Math.round((top - 300) / 100) * 100, gear: 'N' });
      }
      if (t < 6) revTimer = requestAnimationFrame(tick);
      else stopRev();
    };
    revTimer = requestAnimationFrame(tick);
  }
  // A stock car carrying the given engine, to hear it on its own.
  const engineSpec = (engineId) => PHYS.makeSpec(Object.assign(PHYS.newBuild('civic'), { engineId }));

  // ---------- racing ----------
  function launch(cfg) {
    const car = current();
    if (!car || car.blown) return;
    stopRev();
    closeDyno();
    bay.detach();
    view.last = cfg;
    view.bet = null;
    room = null;
    $('screen').hidden = true;
    $('race').hidden = false;
    RACE.start(Object.assign({ build: car.build, save, scene: sceneFor(cfg.mode), onFinish: (r) => settle(r, cfg, car) }, cfg));
  }

  // Personal bests from a finished drag run.
  function records(r) {
    for (const [m, mark] of Object.entries(r.marks)) if (!save.best[m] || mark.et < save.best[m]) save.best[m] = mark.et;
    save.top = Math.max(save.top, r.top);
    if (r.sprint !== null && (!save.sprint[save.units] || r.sprint < save.sprint[save.units])) save.sprint[save.units] = r.sprint;
  }

  function settle(r, cfg, car) {
    $('race').hidden = true;
    $('screen').hidden = false;
    let cash = 0, bossCrate = 0, cup = null;
    const quit = r.reason === 'quit';
    if (r.blown) car.blown = true;
    if (cfg.pinks) {
      if (r.win) {
        const prize = wonCar(cfg.rival);
        save.cars.push(prize);
        save.pinks.push(cfg.rival.id);
        if (!save.beaten.includes(cfg.rival.id)) save.beaten.push(cfg.rival.id);
        r.pink = DATA.CAR[prize.build.carId].model;
        r.pinkBuild = prize.build;
      } else {
        save.cars = save.cars.filter((c) => c !== car);
        save.current = save.cars[0] ? save.cars[0].uid : null;
        if (save.cup && save.cup.uid === car.uid) save.cup = null;
        r.pink = DATA.CAR[car.build.carId].model;
        r.pinkBuild = car.build;
      }
    } else if (cfg.cup) {
      cup = CAREER.cupResult(save, r.win);
      cash = cup.cash;
    } else if (cfg.mode === 'cruise') {
      // Busted: the run's takings are seized. Lost street races can leave a run in the red.
      cash = r.reason === 'busted' ? 0 : Math.round(r.bonus);
      save.cruiseBest = Math.max(save.cruiseBest, r.distance);
    } else if (r.win) {
      cash = cfg.prize;
      if (!save.beaten.includes(cfg.rival.id)) {
        save.beaten.push(cfg.rival.id);
        // The first win over a class boss is worth a crate of its own.
        const rung = cfg.mode === 'drag' && CAREER.ladderOf(cfg.rival.id);
        if (rung && rung.step === DATA.LADDERS[rung.cls].length - 1) bossCrate = 1;
      }
    } else if (r.reason === 'finish') cash = cfg.rival ? 0 : 150;
    if (cfg.mode === 'drag' && r.reason === 'finish') records(r);
    cash = Math.max(cash - (r.fine || 0), -save.cash);
    const xp = CAREER.raceXp(r, cfg);
    const got = CAREER.gainXp(save, xp);
    save.crates.pro += bossCrate;
    save.cash = save.unlimited ? ENDLESS : save.cash + cash + got.cash;
    Object.assign(r, { cash, xp, bonusCash: got.cash, cup, crates: { street: got.street, pro: got.pro + bossCrate, legend: cup && cup.state === 'champion' ? 1 : 0 } });
    if (cash > 0) AUDIO.sfx.cash();
    view.result = r;
    // Walking away before the line has nothing to report.
    const walked = quit && cfg.mode !== 'cruise' && !cfg.pinks;
    view.screen = walked ? 'race' : 'result';
    persist();
    render();
    if (walked && cup) toast('You are out of the cup');
  }

  // Mia introduces herself the first time you walk into her shop, unless Manny has the floor.
  function greet() {
    if (save.mia || TUTOR.active || !current()) return;
    view.shop.guide = 0;
    save.mia = true;
    persist();
  }

  // ---------- actions ----------
  const actions = {
    noop() {},
    help: () => { TUTOR.ask(); },
    tutorial: () => { view.settings = false; view.screen = 'garage'; TUTOR.start(); },
    nav: (id) => { stopRev(); if (id !== 'bench') room = null; view.screen = id; view.bet = null; view.trial = null; view.cars = false; view.settings = false; view.credits = false; view.peek = false; view.menu = null; view.crate = null; view.cls = null; view.rimEdit = null; if (id === 'shop') { view.shop = { cat: 'floor', dept: null, part: null, level: null }; view.spoke = performance.now(); greet(); } },
    tab: (id) => { view.tab = id; view.peek = false; },
    // The workshop's mini menu.
    menu: (id, n) => { view.menu = { id, n }; AUDIO.sfx.click(); },
    menulevel: (id, n) => { view.menu = { id, n }; AUDIO.sfx.click(); },
    closemenu: () => { stopRev(); view.menu = null; },
    toshop: (id, n) => {
      stopRev();
      const engines = id === 'engines' || id === 'swap';
      view.shop = engines ? { cat: 'engines', part: n || null, level: null } : { cat: 'floor', dept: SHOP.deptOf(id), part: id, level: n === undefined ? null : +n };
      view.screen = 'shop'; view.menu = null;
    },
    // The shop.
    shopcat: (id) => { view.shop = { cat: id === 'engines' ? 'engines' : 'floor', dept: null, part: null, level: null, say: id === 'engines' ? 'Big swaps. Big money.' : null }; AUDIO.sfx.click(); },
    // Something in the room: a department with one thing in it goes straight to that thing.
    shopdept: (id) => {
      const d = SHOP.DEPTS[id];
      view.shop.dept = id; view.shop.level = null;
      view.shop.part = d.ids.length === 1 ? d.ids[0] : null;
      view.fly = null; view.shop.say = d.name + ', coming up.'; view.spoke = performance.now();
      AUDIO.sfx.click();
    },
    deptclose: () => { view.shop.dept = null; view.shop.part = null; view.shop.level = null; },
    // Paint, rims and body kits are picked on the car itself.
    shopstyle: (id) => { view.screen = 'paint'; view.styleTab = id; view.menu = null; AUDIO.sfx.click(); },
    shopsel: (id) => {
      // Remember where it sat, so it can come off the shelf to the card.
      const art = document.querySelector(`.stock[data-id="${id}"] canvas`);
      view.fly = art ? place(art) : null;
      view.shop.part = id; view.shop.level = null; view.shop.say = 'Good eye.'; view.spoke = performance.now();
      AUDIO.sfx.click();
    },
    shopclose: () => { view.shop.part = null; view.shop.level = null; },
    // Mia's parts guide.
    mia: () => { view.shop.guide = 0; view.spoke = performance.now(); AUDIO.sfx.click(); },
    miapage: (page) => { view.shop.guide = +page; view.spoke = performance.now(); AUDIO.sfx.click(); },
    miaclose: () => { view.shop.guide = null; },
    miapart: (id) => { view.shop.guide = null; actions.shopsel(id); },
    shoplevel: (id, n) => { view.shop.level = +n; AUDIO.sfx.click(); },
    buy: (id, n) => {
      const car = current(), i = +n, p = DATA.partFor(DATA.PART[id], car.build.engineId);
      if (SHOP.hasPart(car, id, i) || !CAREER.applies(p, car.build) || !pay(CAREER.partPrice(p, i, car.build.carId))) return;
      (car.owned[id] || (car.owned[id] = [])).push(i);
      view.shop.level = i;
      view.shop.say = 'Sold! Go bolt it on in the Workshop.'; view.spoke = performance.now();
      view.cheer = performance.now();
      persist();
      toast('Bought. Fit it in the Workshop');
    },
    buyengine: (id) => {
      const car = current();
      if (SHOP.hasEngine(car, id) || !pay(SHOP.engineCost(DATA.ENGINE[id], car))) return;
      car.engines.push(id);
      view.shop.say = 'That one is a monster.'; view.spoke = performance.now();
      view.cheer = performance.now();
      persist();
      toast('Bought. Fit it in the Workshop');
    },
    gofit: (id) => { view.screen = 'build'; view.tab = id; view.peek = false; view.menu = null; },
    // Crates.
    opencrate: (type) => {
      const prize = CAREER.openCrate(save, type, current(), { looks: LOOKS });
      if (!prize) return;
      view.screen = 'crates';
      view.crate = { prize, revealed: false };
      AUDIO.sfx.wrench();
      persist();
    },
    closecrate: () => { view.crate = null; },
    usecrate: () => {
      const p = view.crate.prize;
      view.crate = null;
      if (p.kind === 'car') { save.current = p.uid; view.screen = 'garage'; persist(); }
      else if (p.kind === 'look') {
        view.screen = 'paint';
        // Wheel colours go on in the paint screen; open it with the prize already tried on.
        if (p.key === 'rim' || p.key === 'caliper') {
          view.styleTab = 'wheels';
          view.rimEdit = RIMEDIT.draft(current().build);
          view.rimEdit.part = p.key === 'rim' ? 'spoke' : 'caliper';
          RIMEDIT.choose(view.rimEdit, p.v);
        }
      }
      else { view.screen = 'build'; view.tab = p.kind === 'engine' ? 'swap' : p.id; view.peek = false; }
    },
    // Class ladders and cups.
    cls: (id) => { view.cls = id; AUDIO.sfx.click(); },
    ladder: (id) => {
      const rung = CAREER.ladderOf(id), car = current();
      if (!CAREER.rungOpen(save, rung.cls, rung.step) || classOfBuild(car.build) !== rung.cls) return;
      const rival = DATA.RIVAL[id];
      view.cls = rung.cls;
      launch({ mode: 'drag', meters: view.meters, rival, prize: CAREER.purse(rival, save.beaten.includes(id), 'drag', view.meters) });
    },
    entercup: (cls) => {
      const car = current();
      if (save.cup || car.blown || classOfBuild(car.build) !== cls || !pay(CAREER.CUPS[cls].fee)) return;
      save.cup = CAREER.newCup(cls, car.uid);
      persist();
    },
    cuprace: () => {
      const car = current(), cup = save.cup;
      if (!cup || car.uid !== cup.uid || car.blown || classOfBuild(car.build) !== cup.cls) return;
      view.cls = cup.cls;
      launch({ mode: 'drag', meters: 402, rival: DATA.RIVAL[CAREER.cupFoe(cup)], prize: 0, cup: { cls: cup.cls, round: cup.round } });
    },
    cupquit: () => {
      if (view.confirm !== 'cupquit') { view.confirm = 'cupquit'; return; }
      view.confirm = null;
      save.cup = null;
      persist();
    },
    cupnext: () => { view.screen = 'race'; view.kind = 'cup'; view.cls = view.result.cup.cls; },
    peek: () => { view.peek = !view.peek; },
    styletab: (id) => { view.styleTab = id; view.trial = null; },
    // The rim paint screen.
    rimedit: () => { view.trial = null; view.rimEdit = RIMEDIT.draft(current().build); AUDIO.sfx.click(); },
    rimclose: () => { view.rimEdit = null; AUDIO.sfx.click(); },
    rimpart: (id) => { view.rimEdit.part = id; AUDIO.sfx.click(); },
    rimcolor: (hex) => { RIMEDIT.choose(view.rimEdit, hex); AUDIO.sfx.click(); },
    rimoriginal: () => { RIMEDIT.choose(view.rimEdit, ''); AUDIO.sfx.click(); },
    rimreset: () => { RIMEDIT.reset(view.rimEdit); AUDIO.sfx.click(); },
    rimsave: () => {
      const car = current(), d = view.rimEdit;
      if (!RIMEDIT.changed(car, d) || !pay(RIMEDIT.price(car, d))) return;
      RIMEDIT.keep(car, d);
      view.rimEdit = null;
      persist();
      toast('Rim colours saved');
    },
    lookslot: (id) => { view.look[view.styleTab] = id; view.trial = null; AUDIO.sfx.click(); },
    kind: (id) => { view.kind = id; view.bet = null; view.cls = null; },
    box: (id) => { save.box = id; persist(); },
    flag: (key, n) => { current().build.tune[key] = key === 'pops' ? +n : !!+n; AUDIO.sfx.click(); persist(); if (key === 'pops') setTimeout(popDemo); },
    hue: (id) => { current().build.tune.popHue = id; AUDIO.sfx.click(); persist(); setTimeout(popDemo); },
    poptune: () => { view.screen = 'tune'; view.tuneTab = 'pops'; AUDIO.sfx.click(); },
    bet: (id) => {
      if (current().blown) return;
      // The winnings need somewhere to park.
      if (garageFull()) return;
      if (!canBet()) { toast('Own a second car or keep ' + money(cheapest) + ' spare first'); return; }
      view.bet = id;
      AUDIO.sfx.click();
    },
    unbet: () => { view.bet = null; },
    pinks: (id) => {
      const rival = DATA.RIVAL[id];
      if (garageFull() || !canBet() || save.pinks.includes(id) || !unlocked(DATA.RIVALS.indexOf(rival))) return;
      launch({ mode: 'drag', meters: view.meters, rival, prize: 0, pinks: true });
    },
    meters: (_, n) => { view.meters = +n; },
    loc: (id) => { save.scene = id; AUDIO.sfx.click(); persist(); },
    traffic: (id) => { save.traffic = id; AUDIO.sfx.click(); persist(); },
    view: (id) => { stopRev(); view.dealer = id; AUDIO.sfx.click(); },
    pick: (id) => {
      stopRev();
      view.cars = false;
      const car = save.cars.find((c) => c.uid === id), was = current();
      // A car fetched from storage takes the space of the one you were in.
      if (car && was && car.spot === undefined && was.spot !== undefined) { car.spot = was.spot; delete was.spot; }
      save.current = id;
      persist();
    },
    cars: () => { view.cars = true; AUDIO.sfx.click(); },
    closecars: () => { view.cars = false; },
    settings: () => { stopRev(); view.settings = true; },
    closesettings: () => { view.settings = false; view.credits = false; },
    credits: () => { view.credits = true; },
    units: (id) => { save.units = id; persist(); },
    dash: (id) => { save.dash = id; persist(); },
    code: () => {
      if ($('code-in').value.trim().toLowerCase() !== CODE) { toast('Wrong code'); AUDIO.sfx.foul(); return; }
      save.unlimited = true;
      save.cash = ENDLESS;
      AUDIO.sfx.cash();
      persist();
      toast('Unlimited money');
    },
    volume: (_, n) => { save.volume = +n; AUDIO.setVolume(save.volume); AUDIO.sfx.click(); persist(); },
    rev: () => revEngine(PHYS.makeSpec(current().build)),
    hear: (id) => revEngine(engineSpec(id)),
    buycar: (id) => {
      if (garageFull() || !pay(DATA.CAR[id].price)) return;
      const uid = 'c' + Date.now().toString(36);
      save.cars.push({ uid, build: PHYS.newBuild(id), owned: {}, engines: [], engineParts: {}, looks: [], blown: false, dyno: {}, dynoBefore: {} });
      save.current = uid;
      view.screen = 'garage';
      persist();
      toast(DATA.CAR[id].name + ' is yours');
    },
    sell: () => {
      if (view.confirm !== 'sell') { view.confirm = 'sell'; return; }
      const car = current();
      save.cash += carValue(car);
      save.cars = save.cars.filter((c) => c !== car);
      save.current = save.cars[0] ? save.cars[0].uid : null;
      // The cup was entered with this car.
      if (save.cup && save.cup.uid === car.uid) save.cup = null;
      if (!save.cars.length) save.cash = Math.max(save.cash, DATA.CAR.miata.price);
      view.confirm = null;
      view.settings = false;
      if (!save.cars.length) view.screen = 'dealer';
      AUDIO.sfx.cash();
      persist();
    },
    reset: () => {
      if (view.confirm !== 'reset') { view.confirm = 'reset'; return; }
      save = Object.assign(fresh(), { units: save.units, dash: save.dash, volume: save.volume });
      view.cls = null; view.crate = null; view.menu = null;
      view.confirm = null;
      view.settings = false;
      view.screen = 'dealer';
      setTimeout(TUTOR.start);
      persist();
    },
    repair: () => { const c = current(); if (c.blown && pay(repairCost(c))) { c.blown = false; persist(); toast('Engine rebuilt'); } },
    tune: (key, n) => {
      const car = current(), t = PHYS.tuneOf(car.build), L = PHYS.limits(car.build), d = +n;
      const fix = (v, [a, b]) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100;
      if (key.startsWith('gear')) {
        const i = +key.slice(4);
        t.gears[i] = fix(t.gears[i] + d, L.gear);
        car.build.tune.gears = t.gears;
      } else car.build.tune[key] = fix(t[key] + d, L[key]);
      AUDIO.sfx.click();
      persist();
      if (key.startsWith('pop')) setTimeout(popDemo);
    },
    tunereset: () => { current().build.tune = {}; persist(); },
    tunetab: (id) => { view.tuneTab = id; AUDIO.sfx.click(); },
    // The dyno's own buttons change the graph in place: redrawing the screen would take the car off the rollers.
    dynocmp: (id) => {
      view.compare = id;
      for (const b of document.querySelectorAll('[data-act=dynocmp]')) b.classList.toggle('on', b.dataset.id === id);
      if (dynoRig) dynoRig.api.compareWith(compareRun(dynoRig.car));
      AUDIO.sfx.click();
    },
    dynopin: () => {
      if (!dynoRig) return;
      view.compare = 'before';
      for (const b of document.querySelectorAll('[data-act=dynocmp]')) b.classList.toggle('on', b.dataset.id === 'before');
      saveBefore(dynoRig.car, dynoRig.api.last());
      AUDIO.sfx.click();
      toast('This pull is your "before" now. Tune it and pull again.');
    },
    swappage: (id, n) => { view.swapPage += +n; AUDIO.sfx.click(); },
    look: (key, n) => {
      const car = current(), it = LOOKS[key].items[+n];
      AUDIO.sfx.click();
      if (ownsLook(car, key, it)) {
        view.trial = null;
        car.build[key] = it.v;
        persist();
      } else view.trial = { key, i: +n };
    },
    kit: (id) => {
      const car = current(), k = +id;
      AUDIO.sfx.click();
      if (PARTSMENU.kitCost(car, k)) { view.trial = { kit: k }; return; }
      view.trial = null;
      PARTSMENU.setKit(car.build, k);
      persist();
    },
    partslot: (id) => { view.part = id; view.trial = null; AUDIO.sfx.click(); },
    part: (id, n) => tryBody({ slot: view.part === 'all' ? 'front' : view.part, k: +n }),
    material: (id, n) => tryBody({ slot: view.part, m: +n }),
    buylook: () => {
      const car = current(), t = view.trial;
      if (!pay(trialOffer(car)[1])) return;
      if (t.want) {
        const lines = PARTSMENU.bill(car, t.want);
        PARTSMENU.apply(car.build, t.want);
        car.looks.push(...lines.map(([key]) => key));
      } else if (t.kit !== undefined) {
        car.looks.push('photoKit:' + t.kit);
        PARTSMENU.setKit(car.build, t.kit);
      } else {
        const it = LOOKS[t.key].items[t.i];
        car.looks.push(t.key + ':' + it.v);
        car.build[t.key] = it.v;
      }
      view.trial = null;
      persist();
    },
    untry: () => { view.trial = null; },
    practice: () => launch({ mode: 'drag', meters: view.meters, rival: null }),
    cruise: () => launch({ mode: 'cruise', meters: 0, rival: null }),
    challenge: (id) => {
      const rival = DATA.RIVAL[id];
      if (!unlocked(DATA.RIVALS.indexOf(rival))) { toast('Beat the rival before this one first'); return; }
      launch({ mode: view.kind, meters: view.meters, rival, prize: CAREER.purse(rival, save.beaten.includes(id), view.kind, view.meters, save.traffic) });
    },
    again: () => {
      const c = view.last;
      view.screen = 'race';
      if (current().blown) return;
      launch(c.rival ? Object.assign({}, c, { prize: CAREER.purse(c.rival, save.beaten.includes(c.rival.id), c.mode, c.meters, save.traffic) }) : c);
    },
  };

  // ---------- fitting a part dragged onto the car ----------
  function fitPart(id, n) {
    const car = current(), p = DATA.partFor(DATA.PART[id], car.build.engineId), was = car.build.parts[id] || 0;
    if (car.blown || n === was || !SHOP.hasPart(car, id, n)) return;
    const before = PHYS.makeSpec(car.build);
    car.build.parts[id] = n;
    car.build.tune = CATALOG.retuned(car.build.tune, id);
    persist();
    const name = label(p, n, car);
    if (p.group === 'chassis') { AUDIO.sfx.wrench(); toast(name + ' fitted'); render(); return; }
    render();
    // The new part drops into the engine on screen.
    const after = PHYS.makeSpec(car.build), dhp = after.hp - before.hp;
    const note = dhp ? (dhp > 0 ? '+' : '') + dhp + ' hp' : after.strength !== before.strength ? 'Now holds ' + after.strength + ' hp'
      : after.revLimit !== before.revLimit ? after.revLimit + ' rpm' : Math.round(after.heatRatio * 100) !== Math.round(before.heatRatio * 100) ? 'Heat ' + Math.round(after.heatRatio * 100) + '%' : 'Fitted';
    // Induction changes rebuild the whole top of the engine; so does the drop-in.
    bay.install({ induction: 'turbo', gearset: 'gearbox' }[id] || id, name.toUpperCase(), note);
    AUDIO.sfx.wrench();
    showOff();
  }

  function fitEngine(id) {
    const car = current(), b = car.build;
    // A dead engine cannot be swapped out for free: rebuild or scrap first.
    if (car.blown || b.engineId === id || !SHOP.hasEngine(car, id)) return;
    // Internals belong to the block they were fitted to.
    const internals = DATA.PARTS.filter((p) => DATA.INTERNAL.includes(p.group)).map((p) => p.id);
    car.engineParts[b.engineId] = Object.fromEntries(internals.map((k) => [k, { level: b.parts[k] || 0, owned: car.owned[k] || [] }]));
    const next = car.engineParts[id] || {};
    for (const k of internals) {
      b.parts[k] = next[k] ? next[k].level : 0;
      car.owned[k] = next[k] ? next[k].owned.slice() : [];
    }
    b.engineId = id;
    b.tune = {};
    persist();
    render();
    bay.install('*', DATA.ENGINE[id].name.toUpperCase(), 'Swapped in');
    AUDIO.sfx.wrench();
    showOff();
    revEngine(PHYS.makeSpec(b));
  }

  // What the drag handler needs to know about the card being pulled.
  const dragging = {
    begin(card) {
      const car = current();
      if (!car || car.blown || view.screen !== 'build' || view.menu) return null;
      const [id, what] = card.dataset.drag.split(':');
      stopRev();
      bay.settle();
      // Tyres, suspension and the like go on the car, which is pictured instead of the engine.
      const chassis = DATA.PART[id] && DATA.PART[id].group === 'chassis' ? $('screen').querySelector('canvas.chassis') : null;
      if (chassis) chassis.classList.add('aim');
      else bay.target(id === 'swap' ? '*' : id, id === 'swap' ? null : nextBuild(car.build, id, +what));
      // The engine grows to fill the screen, so there is plenty of it to aim at.
      const split = chassis ? null : card.closest('.split');
      if (split) split.classList.add('lifting');
      AUDIO.unlock();
      return { id, what, chassis, split };
    },
    move(info, x, y) {
      const el = info.chassis || $('engine-cv');
      const p = DRAGFIT.local(el, x, y);
      if (!info.chassis) return bay.over(p.x, p.y);
      const on = p.x >= 0 && p.x <= el.clientWidth && p.y >= 0 && p.y <= el.clientHeight;
      el.classList.toggle('hot', on);
      return on;
    },
    end(info, over) {
      bay.target(null);
      if (info.split) info.split.classList.remove('lifting');
      if (info.chassis) info.chassis.classList.remove('aim', 'hot');
      if (!over) { toast('Drop it on the glowing spot'); return; }
      if (info.id === 'swap') fitEngine(info.what);
      else fitPart(info.id, +info.what);
    },
  };

  function fit() {
    const w = innerWidth, h = innerHeight, portrait = h > w;
    const long = portrait ? h : w, short = portrait ? w : h;
    UI.width = Math.round(Math.max(700, Math.min(980, (390 * long) / short)));
    UI.scale = Math.min(long / UI.width, short / 390);
    UI.rotated = portrait;
    const stage = $('stage');
    stage.style.width = UI.width + 'px';
    stage.classList.toggle('narrow', UI.width < 780);
    stage.style.transform = `translate(-50%,-50%) ${portrait ? 'rotate(90deg) ' : ''}scale(${UI.scale})`;
  }

  async function boot(hot) {
    save = readLocal() || fresh();
    if (hot && hot.screen && screens[hot.screen] && hot.screen !== 'result') view = Object.assign(view, { screen: hot.screen, tab: hot.tab, kind: hot.kind });
    if (!current()) view.screen = 'dealer';
    if (!save.cars.length) view.screen = 'dealer';
    AUDIO.setVolume(save.volume);
    fit();
    $('stage').insertAdjacentHTML('afterbegin', CONTROLS.DEFS);
    let resizing = 0;
    addEventListener('resize', () => {
      fit();
      clearTimeout(resizing);
      // Redrawing under an open keyboard would throw away the box being typed in.
      resizing = setTimeout(() => { if (!RACE.active && !drags.busy && !(document.activeElement && document.activeElement.tagName === 'INPUT')) render(); }, 150);
    });
    const drags = DRAGFIT.bind($('screen'), $('stage'), dragging);
    RACE.bindControls();
    const holds = { 'rev-hold': revPress, 'dyno-rev': (on) => dynoRig && dynoRig.api.rev(on), 'dyno-nos': (on) => dynoRig && dynoRig.api.nitrous(on) };
    const held = new Map();
    const release = (e) => {
      const el = held.get(e.pointerId);
      if (!el) return;
      held.delete(e.pointerId);
      el.classList.remove('down');
      holds[el.id](false);
      AUDIO.unlock();
    };
    $('screen').addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.hold');
      if (!el || !holds[el.id]) return;
      e.preventDefault();
      AUDIO.unlock();
      held.set(e.pointerId, el);
      el.classList.add('down');
      holds[el.id](true);
    });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    $('screen').addEventListener('click', (e) => {
      // Tapping a part on the engine opens it in the list.
      if (e.target.id === 'engine-cv' && view.screen === 'build') {
        // A tap during the fitting animation just brings the panels back.
        if (bay.animating) { bay.settle(); return; }
        const id = bay.hit(e.offsetX, e.offsetY);
        const part = id && DATA.PART[id];
        if (part && current() && CAREER.applies(part, current().build)) { view.tab = id; view.peek = false; AUDIO.sfx.click(); render(); }
        return;
      }
      const el = e.target.closest('[data-act]');
      if (!el) return;
      AUDIO.unlock();
      const act = el.dataset.act;
      if (act === 'noop') return;
      if (act === 'page') {
        const row = el.parentElement.querySelector('.snap');
        AUDIO.sfx.click();
        row.scrollBy({ left: +el.dataset.n * (row.clientWidth + parseFloat(getComputedStyle(row).columnGap || 0)), behavior: 'smooth' });
        return;
      }
      if (act !== 'sell' && act !== 'reset' && act !== 'cupquit') view.confirm = null;
      actions[act](el.dataset.id, el.dataset.n);
      clearTimeout(showTimer);
      // Starting a rev or a race must not redraw the screen under it.
      if (!RACE.active && act !== 'rev' && act !== 'hear' && act !== 'dynocmp' && act !== 'dynopin') render();
    });
    $('screen').addEventListener('scroll', (e) => {
      const el = e.target.closest && e.target.closest('.pages');
      if (el) markPages(el);
    }, true);
    $('screen').addEventListener('keydown', (e) => {
      if (e.target.id !== 'code-in' || e.key !== 'Enter') return;
      actions.code();
      render();
    });
    // Canvas text needs the fonts before the first paint, and the photographed cars their pictures.
    const fonts = ['600 16px "Saira Condensed"', '700 16px "Saira Condensed"', '800 16px "Saira Condensed"', '500 12px "Saira"', '700 12px "Saira"'];
    const picture = G.PHOTO.load();
    await Promise.race([Promise.all([...fonts.map((f) => document.fonts.load(f)), picture]).catch((e) => console.warn('fonts unavailable', e)), new Promise((res) => setTimeout(res, 2500))]);
    // On a slow phone the picture lands after the first paint: repaint what was drawn without it.
    const repaint = () => { RENDER.clear(); GARAGE.clear(); if (!RACE.active && !drags.busy) render(); };
    if (!Object.values(G.GEO).filter((geo) => geo.photo).every(G.PHOTO.ready)) picture.then(repaint);
    G.PHOTO.loadKits().then(repaint);
    // The parts a car wears arrive a moment after it is first drawn.
    let landing = 0;
    G.BODY.arrived = () => { clearTimeout(landing); landing = setTimeout(() => { GARAGE.clear(); if (!RACE.active && !drags.busy) render(); }, 60); };
    RIMS.load().then(repaint);
    // Scenery, station, pump and character.
    G.ART.load().then(repaint);
    TUTOR.mount($('stage'), {
      state: () => ({ save, view, car: current(), racing: RACE.active, race: RACE.state }),
      // A save nobody has played yet is not written: it would look newer than the one in the cloud.
      finish: () => { if (save.tut !== 'done') { save.tut = 'done'; if (save.ts) persist(); } },
      sound: () => { AUDIO.unlock(); AUDIO.sfx.click(); },
      // The Workshop opens on the part the lesson is about.
      list: (id) => { if (view.tab !== id) { view.tab = id; if (view.screen === 'build') setTimeout(render); } },
      // The first run is a drag run.
      drag: () => { if (view.kind !== 'drag' || view.cls) { view.kind = 'drag'; view.cls = null; setTimeout(render); } },
      width: () => UI.width,
      scale: () => UI.scale,
    });
    render();
    if (save.tut !== 'done') TUTOR.start();
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ screen: view.screen, tab: view.tab, kind: view.kind }));
    connectCloud();
  }

  const hotApi = window.claude && window.claude.hot;
  if (hotApi && hotApi.ready) hotApi.ready(boot);
  else boot((hotApi && hotApi.data) || null);
})(window.G);
