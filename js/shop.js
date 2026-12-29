/*
 * The parts shop: tap something in the room to open its department, tap a part for its card. Buying
 * puts a part on your shelf; it goes on the car when you drag it onto the engine. Tap Mia, who runs
 * the place, and she explains what every part is for.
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
    mia: { tag: 'Ask Mia', act: 'mia', arg: '', name: 'Ask Mia about the parts' },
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

  // ---------- Mia's parts guide ----------
  // What each part is for, in a line.
  const WHAT = {
    intake: 'Lets the engine breathe. Cheap, easy power.',
    throttle: 'A bigger door for air: sharper pedal, a bit more power.',
    manifold: 'Shares the air between the cylinders. More power.',
    headers: 'Pull the burnt gas out faster: more power.',
    exhaust: 'Bigger pipes: more power and a louder note.',
    muffler: 'Changes the sound. Delete it for loud pops.',
    induction: 'How air gets in. A turbo or supercharger forces in more.',
    turbo: 'Small wakes up early. Big makes more, but later.',
    blower: 'A belt-driven pump: boost from low revs, no waiting.',
    wastegate: 'Holds the boost where you set it. Bigger holds more.',
    bov: 'Lets trapped boost out when you lift. Pssh!',
    intercooler: 'Cools the boost: more power, less knock.',
    fueltype: 'Better fuel resists knock. E85 and methanol need a tuned ECU.',
    fuel: 'Pump and injectors. They cap how much power you can feed.',
    ecu: 'The brain. More boost, launch control, pops and anti-lag.',
    ignition: 'A stronger spark, so big boost cannot blow it out.',
    pistons: 'Take the bang. Stronger ones survive more power.',
    rods: 'Join pistons to crank. Upgrade them with the pistons.',
    crank: 'Turns up-and-down into spin. Stronger, and revs freer.',
    block: 'The engine itself. Bigger bore or stroke, more torque.',
    head: 'Moves air in and out better: more power.',
    cams: 'Hold the valves open longer: top-end power, lumpy idle.',
    valves: 'Lets the engine rev higher without breaking.',
    gasket: 'Keeps the head sealed. Matters once you run boost.',
    radiator: 'The main thing that stops it cooking.',
    oilcooler: 'Takes heat out of the oil.',
    waterinj: 'A mist into the intake: cooler, less knock.',
    nitrous: 'A bottle of instant power while you hold N2O.',
    gearset: 'How many gears: 4 for drags, 7 or 8 to stay on the power.',
    gearbox: 'How fast each gear change goes.',
    clutch: 'Holds the torque so it does not slip.',
    flywheel: 'A lighter one lets the engine rev quicker.',
    awd: 'Drives all four wheels: big launches, more weight.',
    susp: 'More grip off the line, and the car sits lower.',
    weight: 'Less weight: quicker everywhere, no power needed.',
    tires: 'Grip. Less wheelspin and better launches.',
  };
  // A rotary's parts go by their own names, and do their own jobs.
  const ROTARY_WHAT = {
    pistons: 'The rotary\u2019s pistons. Stronger ones take more.',
    rods: 'Keep the rotors in step. Upgrade both.',
    crank: 'The rotary\u2019s crank: turns the rotors into spin.',
    block: 'Wider or stroked housings make more torque.',
    head: 'Bigger ports breathe in better: more power.',
    cams: 'Bigger ports: top-end power and that brap idle.',
    valves: 'Seal each rotor tip, and let it rev higher.',
    gasket: 'Keep the coolant in. Matters once you run boost.',
  };
  const GUIDE = [
    { tab: 'Hi', say: 'Hey, I\u2019m Mia, and this is my shop. Tap Next and I\u2019ll tell you what every part is for, quick. Tap any part to see it.', steps: ['Buy a part from me.', 'Drag it onto the engine in the Workshop.', 'See what it made on the Dyno.'] },
    { tab: 'Intake', say: 'Start here: let the engine breathe.', ids: DEPTS.intake.ids },
    { tab: 'Exhaust', say: 'What goes in has to get out.', ids: DEPTS.exhaust.ids },
    { tab: 'Turbo', say: 'Boost is the big power. It wants fuel and cooling with it.', ids: DEPTS.boost.ids },
    { tab: 'Fuel', say: 'More air needs more fuel, or it knocks itself to bits.', ids: DEPTS.fuel.ids },
    { tab: 'ECU', say: 'The electronics run the show.', ids: DEPTS.ecu.ids },
    { tab: 'Engine', say: 'The insides. Strong ones stop it blowing up.', ids: DEPTS.engine.ids },
    { tab: 'Cooling', say: 'Heat kills engines. Keep yours cool.', ids: DEPTS.cooling.ids },
    { tab: 'Nitrous', say: 'For when you want it all, right now.', ids: DEPTS.nitrous.ids },
    { tab: 'Gearbox', say: 'This gets the power to the wheels.', ids: DEPTS.drive.ids },
    { tab: 'Grip', say: 'Power is nothing if the tires just spin.', ids: [...DEPTS.tires.ids, ...DEPTS.susp.ids, ...DEPTS.weight.ids] },
    { tab: 'Swaps', say: 'Want a whole different engine? I keep them in the crate by the counter. Rims, body kits and paint are for looks only.', engines: true },
  ];

  // One part in the guide: its picture, its name and what it is for. Tapping it brings up its card.
  function lesson(id, o) {
    const part = DATA.partFor(DATA.PART[id], o.car.build.engineId), rotary = part !== DATA.PART[id];
    const shown = forSale(part, o.car).find((c) => c.n === firstNew(part, o.car));
    return `<button class="lesson" data-act="miapart" data-id="${id}"><canvas data-icon="${id}:${shown.icon}"></canvas><span><b>${rotary && part.name !== DATA.PART[id].name ? part.name : SHORT[id]}</b><small>${(rotary && ROTARY_WHAT[id]) || WHAT[id]}</small></span></button>`;
  }

  function guide(o) {
    const at = Math.max(0, Math.min(GUIDE.length - 1, o.sel.guide)), page = GUIDE[at], last = at === GUIDE.length - 1;
    const ids = page.ids || [];
    return `<div class="buywrap" data-act="miaclose"><div class="miacard" data-act="noop">
      <div class="miaface"><canvas data-mia></canvas><b>Mia</b></div>
      <div class="miabody">
        <h3>Mia\u2019s parts guide<em>${at + 1}/${GUIDE.length}</em></h3>
        <nav>${GUIDE.map((p, i) => `<button class="${i === at ? 'on' : ''}" data-act="miapage" data-id="${i}">${p.tab}</button>`).join('')}</nav>
        <p>${page.say}</p>${page.steps ? `<ol>${page.steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
        <div class="lessons ${ids.length < 4 ? 'one' : ''}">${ids.map((id) => lesson(id, o)).join('')}${page.engines ? '<button class="tbtn" data-act="shopcat" data-id="engines">See the engines</button>' : ''}</div>
        <div class="trow">${at ? `<button class="tbtn light" data-act="miapage" data-id="${at - 1}">\u2039 Back</button>` : '<span></span>'}<button class="tbtn" data-act="${last ? 'miaclose' : 'miapage'}" data-id="${at + 1}">${last ? 'Done' : 'Next \u203a'}</button></div>
      </div>
      <button class="tx" data-act="miaclose" aria-label="Close">\u2715</button>
    </div></div>`;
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
   * o: { car, spec, cash, width, sel: {cat, dept, part, level, say, guide}, quarter(build) }
   * cat is 'engines' for the engine wall, anything else for the shop floor. guide is the page Mia's
   * parts guide is open at, if it is open.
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
      <p class="say" style="left:${((at.say.x / wide) * 100).toFixed(2)}%;top:${((at.say.y / SHOPSCENE.H) * 100).toFixed(2)}%">${sel.say || 'Tap what you need, or ask me.'}</p>
      ${deptPanel(o)}${card(o)}${Number.isInteger(sel.guide) ? guide(o) : ''}</div>`;
  }

  G.SHOP = { markup, partMenu, engineMenu, engineCost, hasEngine, hasPart, firstNew, deptOf, DEPTS, GUIDE, WHAT };
})(window.G);
