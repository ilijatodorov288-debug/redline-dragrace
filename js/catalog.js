/* What can be fitted and what it would change: shared by the shop and the workshop. */
(function (G) {
  'use strict';
  const { DATA, PHYS } = G;
  const TYPE_NAME = { na: 'Naturally aspirated', single: 'Single turbo', twin: 'Twin turbo', compound: 'Compound turbo', sc: 'Supercharger' };
  const BLOWER_NAME = { roots: 'Roots', screw: 'Twin-screw', cent: 'Centrifugal' };

  // ---------- small pieces every menu is made of ----------
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const speed = (kmh, units) => (units === 'mph' ? Math.round(kmh / 1.609) + ' mph' : Math.round(kmh) + ' km/h');
  const btn = (act, label, cls, id, n) => `<button class="btn ${cls || ''}" data-act="${act}"${id === undefined ? '' : ` data-id="${id}"`}${n === undefined ? '' : ` data-n="${n}"`}>${label}</button>`;
  const seg = (act, list, on, asNumber) => `<div class="seg">${list.map(([id, n]) => `<button class="${on === id ? 'on' : ''}" data-act="${act}" ${asNumber ? 'data-n' : 'data-id'}="${id}">${n}</button>`).join('')}</div>`;
  const badge = (spec) => { const pi = PHYS.performanceIndex(spec), cls = PHYS.classOf(pi); return `<span class="pi pi-${cls}"><b>${cls}</b>${pi}</span>`; };
  const classOfBuild = (build) => PHYS.classOf(PHYS.performanceIndex(PHYS.makeSpec(build)));
  const trophy = '<svg class="cup-icon" viewBox="0 0 24 24"><path d="M6 3h12v2h3v3a5 5 0 0 1-4.300 4.900A6 6 0 0 1 13 16.900V19h3v2H8v-2h3v-2.100a6 6 0 0 1-3.700-4A5 5 0 0 1 3 8V5h3zM5 7v1a3 3 0 0 0 1 2.200V7zm13 0v3.200A3 3 0 0 0 19 8V7z"/></svg>';

  // The options in a slot, as { n: level to fit, name, desc, tag, icon }.
  function choices(part, car) {
    const eng = DATA.ENGINE[car.build.engineId];
    if (part.id === 'induction') {
      const own = PHYS.factoryType(eng);
      return Object.keys(TYPE_NAME).map((type, i) => ({ n: type === own ? 0 : i + 1, name: TYPE_NAME[type], desc: part.desc[i + 1], icon: type, tag: type !== own ? '' : type === 'twin' && eng.turbos === 4 ? 'Factory quad' : 'Factory' }));
    }
    if (part.id === 'blower') {
      const own = eng.blower || 'roots';
      return DATA.BLOWERS.map((type, i) => ({ n: type === own ? 0 : i + 1, name: BLOWER_NAME[type], desc: part.desc[i + 1], icon: type, tag: type === own && eng.asp === 'sc' ? 'Factory' : '' }));
    }
    return part.levels.map((level, n) => {
      const c = { n, name: level, desc: part.desc[n], icon: n, tag: '' };
      if (part.id === 'turbo') {
        const kit = PHYS.induction(Object.assign({}, car.build, { parts: Object.assign({}, car.build.parts, { turbo: 0 }) }));
        c.icon = n ? DATA.TURBO_MM[n] : kit.mm || 50;
        if (!n) Object.assign(c, kit.mm ? { name: 'Kit ' + kit.mm + ' mm' } : { name: kit.count > 2 ? 'Factory quads' : kit.count > 1 ? 'Factory twins' : 'Factory turbo', tag: 'Factory' });
      }
      return c;
    });
  }

  // New plumbing starts from its own boost setting, and a new gearbox from its own ratios.
  function retuned(tune, id) {
    const out = Object.assign({}, tune);
    if (id === 'induction' || id === 'turbo' || id === 'blower') delete out.boost;
    if (id === 'gearset') delete out.gears;
    return out;
  }

  // The build as it would be with that level on.
  const nextBuild = (build, id, n) => Object.assign({}, build, {
    parts: Object.assign({}, build.parts, { [id]: n }),
    tune: retuned(build.tune, id),
  });

  // What the fitted part is called on the card that pops up over the engine.
  function label(part, n, car) {
    const id = part.id;
    if (id === 'induction' || id === 'blower' || id === 'turbo') {
      const c = choices(part, car).find((x) => x.n === n);
      return c.name + (id === 'turbo' ? ' turbo' : id === 'blower' ? ' blower' : '');
    }
    if (id === 'gearbox' || id === 'awd' || part.levels[n].endsWith(' Port')) return part.levels[n];
    if (id === 'nitrous') return n ? part.levels[n] + ' nitrous' : 'Nitrous removed';
    return part.levels[n] + ' ' + part.name;
  }

  // What fitting a choice would change, or what the fitted one is doing.
  function chips(id, spec, next, fitted) {
    const out = [];
    const chip = (text, tone) => out.push(`<u class="${tone || ''}">${text}</u>`);
    const diff = (a, b) => (a > b ? '+' : '−') + Math.abs(a - b);
    if (next.hp !== spec.hp) chip(diff(next.hp, spec.hp) + ' HP', next.hp > spec.hp ? 'up' : 'down');
    // Without these a part looks like it does nothing when the injectors or the turbo are already flat out.
    const wasted = next.rawHp > spec.rawHp + 1;
    if (next.fuelLimited && (wasted || ['induction', 'turbo', 'blower'].includes(id))) chip('needs more fuel', 'down');
    else if (next.choked && wasted && id !== 'turbo') chip('turbo maxed', 'down');
    if (id === 'wastegate' && next.ecuCapped) chip('ECU is the limit', 'down');
    if (['induction', 'blower', 'wastegate', 'ecu'].includes(id) && next.induction !== 'na') chip('max ' + next.boostMax.toFixed(1) + ' bar', 'boost');
    if (['induction', 'turbo'].includes(id) && next.induction === 'turbo') chip('on boost ' + next.spool.toLocaleString('en-US') + ' rpm');
    if (id === 'fuel' || id === 'fueltype') chip('fuel for ' + next.fuelCap + ' HP', next.fuelLimited ? 'down' : '');
    if (next.strength !== spec.strength || (fitted && ['pistons', 'rods'].includes(id))) chip('holds ' + next.strength + ' HP', next.strength < spec.strength ? 'down' : 'up');
    const heat = Math.round((next.heatRatio - spec.heatRatio) * 100);
    if (heat) chip('heat ' + (heat > 0 ? '+' : '−') + Math.abs(heat) + '%', heat > 0 ? 'down' : 'up');
    if (next.induction !== 'na' && spec.induction !== 'na' && Math.abs(next.knockLimit - spec.knockLimit) > 0.04 && id !== 'induction') chip(next.knockLimit > spec.knockLimit ? 'knock margin ↑' : 'knock margin ↓', next.knockLimit > spec.knockLimit ? 'up' : 'down');
    if (next.sparkOver > 0 && (!spec.sparkOver || id === 'ignition')) chip('spark blows out', 'down');
    if (next.safeRedline !== spec.safeRedline) chip('safe ' + next.safeRedline + ' rpm', next.safeRedline > spec.safeRedline ? 'up' : 'down');
    if (Math.abs(next.lope - spec.lope) > 0.01) chip(next.lope > spec.lope ? 'lumpier idle' : 'smoother idle', 'boost');
    if (next.kg !== spec.kg) chip(diff(next.kg, spec.kg) + ' kg', next.kg < spec.kg ? 'up' : '');
    if (id === 'tires' || id === 'susp') chip('grip ' + next.grip.toFixed(2));
    if (id === 'clutch') chip('holds ' + Math.round(next.clutchCap) + ' Nm');
    if (id === 'gearbox' || id === 'gearset') chip('shift ' + next.shiftTime.toFixed(2) + ' s');
    if (id === 'gearset') chip(next.gears.length + ' gears', 'boost');
    if (id === 'nitrous' && next.nosHp) chip(next.nosHp + ' HP shot', 'up');
    if ((id === 'flywheel' || id === 'throttle') && !fitted && next.revRate * next.response > spec.revRate * spec.response) chip('revs quicker', 'up');
    return out.slice(0, 4).join('');
  }

  G.KIT = { money, speed, btn, seg, badge, classOfBuild, trophy };
  G.CATALOG = { TYPE_NAME, BLOWER_NAME, choices, nextBuild, retuned, label, chips };
})(window.G);
