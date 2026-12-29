/*
 * The Style screen's Parts tab: single parts out of the body kits and what they are made of, with what
 * each costs and what is already paid for.
 */
(function (G) {
  'use strict';
  const { BODY, CAREER } = G;

  const kitPrice = (carId, k) => G.PHOTO.kits(carId)[k - 1].price;
  const share = (slot) => BODY.SLOTS.find((s) => s.id === slot).share;
  const partCost = (carId, k, slot) => CAREER.lookPrice(Math.round(kitPrice(carId, k) * share(slot)), carId);
  const materialCost = (carId, m) => CAREER.lookPrice(BODY.MATERIALS[m].price, carId);

  const owns = (car, key) => car.looks.includes(key);
  const ownsPart = (car, slot, k) => !k || owns(car, `part:${k}.${slot}`) || owns(car, `photoKit:${k}`);
  const ownsMaterial = (car, slot, m) => !m || owns(car, `mat:${slot}.${m}`);

  // What is left to pay on a whole kit: parts of it bought one by one come off the price.
  function kitCost(car, k) {
    if (!k || owns(car, `photoKit:${k}`)) return 0;
    const carId = car.build.carId;
    const paid = BODY.SLOTS.reduce((sum, { id }) => sum + (owns(car, `part:${k}.${id}`) ? partCost(carId, k, id) : 0), 0);
    return Math.max(0, CAREER.lookPrice(kitPrice(carId, k), carId) - paid);
  }

  // What the car shows slot by slot: a whole kit counts as every one of its parts.
  const worn = (build) => Object.fromEntries(BODY.SLOTS.map(({ id }) => {
    const at = (build.body && build.body[id]) || {};
    return [id, { k: BODY.shown(build.carId, id, build), m: at.m || 0 }];
  }));

  // A whole kit goes on over the materials already chosen; 0 takes the car back to how it left the factory.
  function setKit(build, k) {
    const body = {};
    for (const [slot, at] of Object.entries(build.body || {})) if (k && at.m) body[slot] = { k: 0, m: at.m };
    build.body = body;
    build.photoKit = k;
  }
  // Changing one part takes a whole kit apart into its parts first, so the rest of it stays on.
  function setPart(build, slot, k) {
    const body = worn(build);
    body[slot].k = k;
    build.body = BODY.clean(build.carId, body);
    build.photoKit = 0;
  }
  // The slots a material has something to go on: a part from a kit, or a piece of the factory car.
  const paintable = (build) => BODY.slotsFor(build.carId).map((s) => s.id)
    .filter((slot) => BODY.hasStock(build.carId, slot) || BODY.shown(build.carId, slot, build));
  // A material goes on whatever the slot shows, so a whole kit stays whole.
  function setMaterial(build, slot, m) {
    const body = Object.assign({}, build.body);
    for (const id of slot === 'all' ? paintable(build) : [slot]) body[id] = { k: (body[id] && body[id].k) || 0, m };
    build.body = BODY.clean(build.carId, body);
  }

  // A change is { slot, k } for a part or { slot, m } for a material; slot 'all' is every paintable one.
  const apply = (build, want) => (want.m === undefined ? setPart(build, want.slot, want.k) : setMaterial(build, want.slot, want.m));
  // What the change still has to pay for, as [ownership key, price].
  function bill(car, want) {
    const carId = car.build.carId;
    if (want.m === undefined) return ownsPart(car, want.slot, want.k) ? [] : [[`part:${want.k}.${want.slot}`, partCost(carId, want.k, want.slot)]];
    return (want.slot === 'all' ? paintable(car.build) : [want.slot])
      .filter((slot) => !ownsMaterial(car, slot, want.m))
      .map((slot) => [`mat:${slot}.${want.m}`, materialCost(carId, want.m)]);
  }
  const total = (lines) => lines.reduce((sum, [, price]) => sum + price, 0);
  function title(carId, want) {
    const slot = want.slot === 'all' ? 'All parts' : BODY.SLOTS.find((s) => s.id === want.slot).name;
    if (want.m !== undefined) return `${slot} in ${BODY.MATERIALS[want.m].name.toLowerCase()}`;
    return `${G.PHOTO.kits(carId)[want.k - 1].name} ${slot.toLowerCase()}`;
  }

  /*
   * car: the car in use; shown: the build on screen, a trial included; chosen: the slot picked, or 'all';
   * kits: the car's kit numbers in the order they are offered; pages and money come from the screen.
   */
  function markup({ car, shown, chosen, kits, pages, money }) {
    const carId = car.build.carId;
    const slots = BODY.slotsFor(carId);
    const slot = chosen === 'all' ? null : slots.find((s) => s.id === chosen) || slots[0];
    const id = slot ? slot.id : 'all';
    const chips = [['all', 'All parts'], ...slots.map((s) => [s.id, s.name])]
      .map(([v, name]) => `<button class="${v === id ? 'on' : ''}" data-act="partslot" data-id="${v}">${name}</button>`).join('');

    const offered = slot ? kits.filter((k) => BODY.has(carId, id, k)) : [];
    const on = slot && BODY.shown(carId, id, shown);
    const tile = (k) => {
      const price = ownsPart(car, id, k) ? 0 : partCost(carId, k, id);
      const tag = price ? `<em>${money(price)}</em>` : '<em class="have">Owned</em>';
      return `<button class="tile part ${on === k ? 'on' : ''}" data-act="part" data-n="${k}"><canvas data-bodypart="${id}:${k}"></canvas><span>${k ? G.PHOTO.kits(carId)[k - 1].name : 'Factory'}</span>${tag}</button>`;
    };
    const tiles = offered.length ? pages('parts-' + id, 'looks parts', 'lookrow', [0, ...offered].map(tile).join(''))
      : `<p class="partnote">${slot ? 'No kit changes this one: choose what it is made of.' : 'Pick a material for every part at once, or a part above to change its shape.'}</p>`;

    const covered = slot ? [id] : paintable(shown);
    const bare = slot && !on && !BODY.hasStock(carId, id);
    const cloth = BODY.MATERIALS.map((mat, m) => {
      const price = total(bill(car, { slot: id, m }));
      const fitted = covered.length > 0 && covered.every((s) => ((shown.body && shown.body[s]) || {}).m === m || (!m && !(shown.body && shown.body[s])));
      return `<button class="mat ${fitted ? 'on' : ''}" data-act="material" data-n="${m}" ${bare ? 'disabled' : ''}><i class="m${m}" style="--c:${shown.paint}"></i><span>${mat.name}</span>${price ? `<em>${money(price)}</em>` : ''}</button>`;
    }).join('');

    return `${pages('partslots', 'slots', 'chips-row', chips)}<div class="options">${tiles}</div><div class="mats">${cloth}</div>`;
  }

  G.PARTSMENU = { markup, apply, bill, total, title, kitCost, setKit, worn };
})(window.G = window.G || {});
