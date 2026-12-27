/*
 * The parts shop: tap something in the room to open its department, tap a part for its card. Buying
 * puts a part on your shelf; it goes on the car when you drag it onto the engine.
 */
(function (G) {
  'use strict';
  const { DATA, PHYS, CAREER, CATALOG, KIT, SHOPSCENE } = G;
  const { choices, nextBuild, chips } = CATALOG;
  const { money } = KIT;
  // What each thing in the room sells. `style` ones open the Style screen on that tab instead.
  const DEPTS = {
    boost: { tag: 'Turbo', name: 'Turbo & boost', ids: ['induction', 'turbo', 'blower', 'wastegate', 'bov', 'intercooler'] },
    intake: { tag: 'Intake', name: 'Intake', ids: ['intake', 'throttle', 'manifold'] },
    engine: { tag: 'Engine', name: 'Engine internals', ids: ['pistons', 'rods', 'crank', 'block', 'head', 'cams', 'valves', 'gasket'] },
    exhaust: { tag: 'Exhaust', name: 'Exhaust', ids: ['headers', 'exhaust', 'muffler'] },
    nitrous: { tag: 'Nitrous', name: 'Nitrous', ids: ['nitrous'] },
    cooling: { tag: 'Cooling', name: 'Cooling', ids: ['radiator', 'oilcooler', 'waterinj'] },
    ecu: { tag: 'ECU', name: 'Electronics', ids: ['ecu', 'ignition'] },
    fuel: { tag: 'Fuel', name: 'Fuel system', ids: ['fueltype', 'fuel'] },
    drive: { tag: 'Gearbox', name: 'Drivetrain', ids: ['gearset', 'gearbox', 'clutch', 'flywheel', 'awd'] },
    susp: { tag: 'Suspension', name: 'Suspension', ids: ['susp'] },
    weight: { tag: 'Seats', name: 'Seats & weight', ids: ['weight'] },
    tires: { tag: 'Tires', name: 'Tires', ids: ['tires'] },
    swap: { tag: 'Engine swaps', act: 'shopcat', arg: 'engines' },
    rims: { tag: 'Rims', act: 'shopstyle', arg: 'wheels' },
    body: { tag: 'Body kits', act: 'shopstyle', arg: 'kits' },
    paint: { tag: 'Paint', act: 'shopstyle', arg: 'paint' },
    chat: { tag: '', act: 'chat', arg: '', name: 'Talk to Dee' },
  };
  const deptOf = (partId) => Object.keys(DEPTS).find((k) => (DEPTS[k].ids || []).includes(partId)) || null;
  const SHORT = {
    induction: 'Turbo kits', turbo: 'Turbo size', blower: 'Blower', wastegate: 'Wastegate', bov: 'Blow-off', intercooler: 'Intercooler', intake: 'Intake', throttle: 'Throttle', manifold: 'Manifold', nitrous: 'Nitrous',
    head: 'Head', cams: 'Cams', valves: 'Valves', gasket: 'Gasket', pistons: 'Pistons', rods: 'Rods', crank: 'Crank', block: 'Block', ignition: 'Ignition', ecu: 'ECU',
    fueltype: 'Race fuel', fuel: 'Fuel system', waterinj: 'Water inj', radiator: 'Radiator', oilcooler: 'Oil cooler', headers: 'Headers', exhaust: 'Exhaust', muffler: 'Muffler',
    gearset: 'Gearbox', gearbox: 'Shifter', clutch: 'Clutch', flywheel: 'Flywheel', awd: 'AWD kit', susp: 'Suspension', weight: 'Weight', tires: 'Tires',
  };
  const NEEDS = { turbo: 'Needs a turbo kit', wastegate: 'Needs a turbo kit', blower: 'Needs a supercharger', bov: 'Needs boost', intercooler: 'Needs boost', awd: 'Already AWD' };

  const engineCost = (e, car) => CAREER.engineCost(e, car.build.carId);
  const cost = (part, n, car) => CAREER.partPrice(part, n, car.build.carId);
  const hasEngine = (car, id) => car.engines.includes(id) || id === DATA.CAR[car.build.carId].engine;
  const hasPart = (car, id, n) => !n || (car.owned[id] || []).includes(n);

  // The levels that can be bought for this car, in order.
  const forSale = (part, car) => choices(part, car).filter((c) => c.n);
  // The turbo-kit shelf is about turbos, not the naturally aspirated conversion.
  const featured = (part, c) => part.id !== 'induction' || c.n > 1;
  // What a shelf offers next: levels not owned yet, the featured ones first.
  const unowned = (part, car) => {
    const left = forSale(part, car).filter((c) => !hasPart(car, part.id, c.n));
    const first = left.filter((c) => featured(part, c));
    return first.length ? first : left;
  };
  // The level a part opens on.
  const firstNew = (part, car) => (unowned(part, car)[0] || forSale(part, car).slice(-1)[0]).n;

  const priceTag = (text, kind) => `<i class="tag2 ${kind || ''}">${text}</i>`;

  // One thing on a shelf.
  function stock(id, o) {
    const { car, cash } = o;
    const part = DATA.partFor(DATA.PART[id], car.build.engineId);
    const fits = CAREER.applies(part, car.build);
    const left = unowned(part, car);
    const shown = forSale(part, car).find((c) => c.n === firstNew(part, car));
    const price = left.length ? Math.min(...left.map((c) => cost(part, c.n, car))) : 0;
    const tag = !fits ? priceTag('Locked', 'lock') : left.length ? priceTag(money(price), cash >= price ? '' : 'poor') : priceTag('Owned', 'own');
    const name = part.name === DATA.PART[id].name ? SHORT[id] : part.name;
    return `<button class="stock ${fits ? '' : 'off'}" data-act="shopsel" data-id="${id}" aria-label="${part.name}"><canvas data-icon="${id}:${shown.icon}"></canvas><b>${name}</b>${tag}</button>`;
  }

  function engineStock(e, o) {
    const { car, cash } = o;
    const price = engineCost(e, car);
    const tag = car.build.engineId === e.id ? priceTag('In your car', 'own') : hasEngine(car, e.id) ? priceTag('Owned', 'own') : priceTag(money(price), cash >= price ? '' : 'poor');
    // A long name drops the maker on the shelf; the card has it in full.
    const name = e.name.length > 18 ? e.name.slice(e.name.indexOf(' ') + 1) : e.name;
    return `<button class="stock engine" data-act="shopsel" data-id="${e.id}" aria-label="${e.name}"><canvas data-engine="${e.id}"></canvas><b>${name}</b>${tag}</button>`;
  }

  // Before and after, for the numbers that matter.
  function compare(spec, next, quarter, car, build) {
    const row = (name, a, b, better) => `<span>${name}</span><b class="${a === b ? '' : better ? 'up' : 'down'}">${a === b ? a : a + ' → ' + b}</b>`;
    const was = quarter(car.build), is = quarter(build);
    const et = (q) => (q.blown ? 'BLOWS' : q.time.toFixed(2) + 's');
    return `<div class="compare">${row('Power', spec.hp, next.hp, next.hp > spec.hp)}${row('Torque', spec.tq, next.tq, next.tq > spec.tq)}${row('1/4 mile', et(was), et(is), !is.blown && is.time < was.time)}${row('Rating', PHYS.classOf(PHYS.performanceIndex(spec)) + ' ' + PHYS.performanceIndex(spec), PHYS.classOf(PHYS.performanceIndex(next)) + ' ' + PHYS.performanceIndex(next), PHYS.performanceIndex(next) > PHYS.performanceIndex(spec))}</div>`;
  }

  // The mini menu of one part at one level. `actions` is the row of buttons under it.
  function partMenu(o, part, n, actions) {
    const { car, spec, quarter } = o;
    const list = choices(part, car);
    const c = list.find((x) => x.n === n) || list[0];
    const cur = car.build.parts[part.id] || 0;
    const build = nextBuild(car.build, part.id, c.n);
    const next = c.n === cur ? spec : PHYS.makeSpec(build);
    const levels = list.length > 2 || list[0].n !== 0 ? `<div class="levels">${list.map((x) => `<button class="${x.n === c.n ? 'on' : ''} ${hasPart(car, part.id, x.n) ? 'have' : ''}" data-act="${o.levelAct}" data-id="${part.id}" data-n="${x.n}">${part.id === 'turbo' && x.n ? DATA.TURBO_MM[x.n] : x.name}</button>`).join('')}</div>` : '';
    return `<div class="mini-head"><canvas data-icon="${part.id}:${c.icon}"></canvas><div><h3>${c.name}</h3><small>${part.name}${c.n === cur ? ' · fitted' : hasPart(car, part.id, c.n) ? ' · owned' : ''}</small></div></div>
      ${levels}
      <p>${c.desc}${part.note ? ' <em>' + part.note + '</em>' : ''}</p>
      <div class="chips">${CAREER.applies(part, car.build) ? chips(part.id, spec, next, c.n === cur) : ''}</div>
      ${CAREER.applies(part, car.build) ? compare(spec, next, quarter, car, build) : `<p class="alert">${NEEDS[part.id]} first.</p>`}
      <div class="mini-actions">${actions(part, c)}</div>`;
  }

  function engineMenu(o, e, actions) {
    const { car, spec, quarter } = o;
    const build = Object.assign({}, car.build, { engineId: e.id, parts: Object.assign({}, car.build.parts), tune: {} });
    for (const p of DATA.PARTS) if (DATA.INTERNAL.includes(p.group) || ['induction', 'turbo', 'blower'].includes(p.id)) build.parts[p.id] = 0;
    const next = car.build.engineId === e.id ? spec : PHYS.makeSpec(build);
    return `<div class="mini-head big"><canvas data-engine="${e.id}"></canvas></div>
      <h3>${e.name}</h3>
      <p>${e.hp} HP · ${e.tq} Nm · ${e.redline.toLocaleString('en-US')} rpm · holds ${e.strength} HP</p>
      ${compare(spec, next, quarter, car, car.build.engineId === e.id ? car.build : build)}
      <div class="mini-actions">${actions(e)}</div>`;
  }

  // The card that comes up off the shelf, with the buy button.
  function card(o) {
    const { car, sel, cash } = o;
    if (!sel.part) return '';
    let menu, kind;
    if (sel.cat === 'engines') {
      const engine = DATA.ENGINE[sel.part];
      if (!engine) return '';
      kind = 'motor';
      menu = engineMenu(o, engine, (e) => {
        if (car.build.engineId === e.id) return '<span class="have">✓ In your car</span>';
        if (hasEngine(car, e.id)) return `<button class="btn good big" data-act="gofit" data-id="swap">Owned · Fit it ›</button>`;
        return `<button class="btn primary big ${cash >= engineCost(e, car) ? '' : 'poor'}" data-act="buyengine" data-id="${e.id}">Buy ${money(engineCost(e, car))}</button>`;
      });
    } else {
      if (!DATA.PART[sel.part]) return '';
      const part = DATA.partFor(DATA.PART[sel.part], car.build.engineId);
      if (sel.level === null || sel.level === undefined) sel.level = firstNew(part, car);
      kind = 'part';
      menu = partMenu(Object.assign({ levelAct: 'shoplevel' }, o), part, sel.level, (p, c) => {
        const cur = car.build.parts[p.id] || 0;
        if (c.n === cur) return '<span class="have">✓ On your car</span>';
        if (hasPart(car, p.id, c.n)) return `<button class="btn good big" data-act="gofit" data-id="${p.id}">Owned · Fit it ›</button>`;
        if (!CAREER.applies(p, car.build)) return '';
        return `<button class="btn primary big ${cash >= cost(p, c.n, car) ? '' : 'poor'}" data-act="buy" data-id="${p.id}" data-n="${c.n}">Buy ${money(cost(p, c.n, car))}</button>`;
      });
    }
    return `<div class="buywrap" data-act="shopclose"><div class="panel mini buycard ${kind}" data-act="noop">${menu}<button class="x" data-act="shopclose" aria-label="Close">✕</button></div></div>`;
  }

  // The parts of the department that was tapped.
  function deptPanel(o) {
    const d = DEPTS[o.sel.dept];
    if (!d || !d.ids || d.ids.length < 2) return '';
    return `<div class="buywrap deptwrap" data-act="deptclose"><div class="panel mini deptcard" data-act="noop">
      <h3>${d.name}</h3>
      <div class="deptgrid ${d.ids.length > 6 ? 'many' : ''}">${d.ids.map((id) => stock(id, o)).join('')}</div>
      <button class="x" data-act="deptclose" aria-label="Close">✕</button></div></div>`;
  }

  // The buttons over the drawing of the room, each with its name hanging under it.
  function hotspots(at, wide) {
    const pc = (v, of) => ((v / of) * 100).toFixed(2) + '%';
    return Object.entries(at.spots).map(([id, [x, y, w, h]]) => {
      const d = DEPTS[id], act = d.ids ? 'shopdept' : d.act;
      return `<button class="hot ${id}" data-act="${act}" data-id="${d.ids ? id : d.arg}" style="left:${pc(x, wide)};top:${pc(y, SHOPSCENE.H)};width:${pc(w, wide)};height:${pc(h, SHOPSCENE.H)}" aria-label="${d.name || d.tag}">${d.tag ? `<span>${d.tag}</span>` : ''}</button>`;
    }).join('');
  }

  /*
   * o: { car, spec, cash, width, sel: {cat, dept, part, level, say}, quarter(build) }
   * cat is 'engines' for the engine wall, anything else for the shop floor.
   */
  function markup(o) {
    const { sel } = o;
    if (sel.cat === 'engines') {
      const list = DATA.ENGINES.slice().sort((a, b) => a.price - b.price);
      return `<div class="store wall">
        <canvas class="room" data-room="wall"></canvas>
        <button class="btn back" data-act="shopcat" data-id="floor">‹ Shop floor</button>
        <div class="enginewall">${list.map((e) => engineStock(e, o)).join('')}</div>
        ${card(o)}</div>`;
    }
    const wide = Math.round(o.width / 2), at = SHOPSCENE.layout(wide);
    return `<div class="store">
      <canvas class="room" data-room="floor"></canvas>
      ${hotspots(at, wide)}
      <p class="say" style="left:${((at.say.x / wide) * 100).toFixed(2)}%;top:${((at.say.y / SHOPSCENE.H) * 100).toFixed(2)}%">${sel.say || 'Tap what you need.'}</p>
      ${deptPanel(o)}${card(o)}</div>`;
  }

  G.SHOP = { markup, partMenu, engineMenu, engineCost, hasEngine, hasPart, firstNew, deptOf, DEPTS };
})(window.G);
