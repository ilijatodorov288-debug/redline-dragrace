/*
 * Body parts cut from the kit pictures, and what they can be made of. A car's `body` says for each slot
 * which kit the part comes from (`k`, 0 being the factory car's own) and its material (`m`). While a whole
 * kit is worn (`photoKit`) every slot shows that kit's part, and only the materials differ.
 */
(function (G) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // In the order they are offered. `share` is the part's price as a share of its kit's.
  const SLOTS = [
    ['front', 'Front bumper', 0.18], ['rear', 'Rear bumper', 0.18], ['skirts', 'Side skirts', 0.1], ['hood', 'Hood', 0.1],
    ['spoiler', 'Spoiler', 0.14], ['fenders', 'Fenders', 0.16], ['diffuser', 'Diffuser', 0.08], ['splitter', 'Front splitter', 0.06],
    ['exhaust', 'Exhaust tips', 0.06], ['mirrors', 'Mirrors', 0], ['headlights', 'Headlights', 0], ['taillights', 'Taillights', 0],
  ].map(([id, name, share]) => ({ id, name, share }));
  // A material's number is what a save holds.
  const MATERIALS = [['Standard', 0], ['Painted', 400], ['Carbon fibre', 1200], ['Forged carbon', 1800], ['Matte black', 600], ['Chrome', 900]]
    .map(([name, price]) => ({ name, price }));
  const PAINTED = 1, CARBON = 2, FORGED = 3, MATTE = 4;

  // Back to front, as the cut-outs overlap. A car whose cut-outs overlap differently lists its own order.
  const ORDER = ['mirrors', 'headlights', 'taillights', 'fenders', 'hood', 'rear', 'diffuser', 'front', 'splitter', 'skirts', 'exhaust', 'spoiler'];
  // How much car one weave picture covers, in cm: drawn large enough to read on a phone.
  const WEAVE_CM = { [CARBON]: 26, [FORGED]: 40 };

  // car -> slot -> kit -> { part: [...], under: [...] }: the part's own cut-outs, and the mends that go down
  // first, over what it took off the car.
  const index = {};
  for (const [car, table] of Object.entries(G.BODY_DATA)) {
    index[car] = {};
    for (const [slot, kit, under, x, y, w, h, u, v, aw, ah] of table.parts) {
      const kits = (index[car][slot] = index[car][slot] || {});
      const rows = (kits[kit] = kits[kit] || { part: [], under: [] });
      (under ? rows.under : rows.part).push({ x, y, w, h, u, v, aw, ah });
    }
  }
  const rowsOf = (car, slot, kit, under) => {
    const rows = index[car] && index[car][slot] && index[car][slot][kit];
    return rows ? rows[under ? 'under' : 'part'] : [];
  };

  const supports = (car) => !!index[car];
  const has = (car, slot, kit) => rowsOf(car, slot, kit).length > 0;
  // The kits that bring a part for a slot, and whether a material has anything to go on with the factory's.
  const kitsFor = (car, slot) => Object.keys((index[car] && index[car][slot]) || {}).map(Number).filter((k) => k && has(car, slot, k));
  const hasStock = (car, slot) => has(car, slot, 0);
  const slotsFor = (car) => SLOTS.filter((s) => kitsFor(car, s.id).length || hasStock(car, s.id));

  const pick = (look, slot) => (look.body && look.body[slot]) || null;
  const material = (look, slot) => (pick(look, slot) && pick(look, slot).m) || 0;
  // The kit whose part a slot shows, 0 for the factory's.
  function shown(car, slot, look) {
    const want = look.photoKit || (pick(look, slot) && pick(look, slot).k) || 0;
    return want && has(car, slot, want) ? want : 0;
  }
  // A short name for everything that changes the picture, for the sprite store.
  const key = (body) => (body ? SLOTS.map(({ id }) => (body[id] ? `${body[id].k || 0}.${body[id].m || 0}` : '')).join('/') : '');

  // Only what a save may hold: known slots, parts the car has, known materials.
  function clean(car, body) {
    const out = {};
    if (!supports(car) || !body || typeof body !== 'object') return out;
    for (const { id } of SLOTS) {
      const got = body[id];
      if (!got || typeof got !== 'object') continue;
      const k = has(car, id, got.k) ? got.k : 0;
      const m = Number.isInteger(got.m) && MATERIALS[got.m] ? got.m : 0;
      if (k || m) out[id] = { k, m };
    }
    return out;
  }

  // ---------- pictures ----------
  const sheets = {}, weaves = {};
  let loading = null;
  const fetchAll = () => Promise.all([
    ...Object.keys(index).map((car) => Promise.all([G.PHOTO.picture(`img/${car}-parts.webp`), G.PHOTO.picture(`img/${car}-parts-mask.png`)])
      .then(([colour, mask]) => { sheets[car] = { colour, mask }; })),
    ...[[CARBON, 'carbon'], [FORGED, 'forged']].map(([m, name]) => G.PHOTO.picture(`img/weave-${name}.png`).then((img) => { weaves[m] = img; })),
  ]).catch((e) => console.warn('body parts not loaded:', e.message));
  const load = () => (loading = loading || fetchAll());
  const ready = (car) => !!sheets[car] && !!weaves[CARBON] && !!weaves[FORGED];

  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const readable = (c) => c.getContext('2d', { willReadFrequently: true });

  // One cut-out from the atlas, taken once and kept.
  const taken = new WeakMap();
  function piece(sheet, row, which) {
    let kept = taken.get(row);
    if (!kept) taken.set(row, (kept = {}));
    if (!kept[which]) {
      kept[which] = canvas(row.aw, row.ah);
      kept[which].getContext('2d').drawImage(sheet[which], row.u, row.v, row.aw, row.ah, 0, 0, row.aw, row.ah);
    }
    return kept[which];
  }

  // Where a row lands on the sprite. `car` holds the measurements of the picture, `lift` raises the part.
  function spot(row, car, { k, padX, top }, lift) {
    return {
      x: Math.round((padX + (row.x - car.x0) / car.ppc) * k), y: Math.round((top + (row.y - lift - car.ground) / car.ppc) * k),
      w: Math.max(1, Math.round((row.w / car.ppc) * k)), h: Math.max(1, Math.round((row.h / car.ppc) * k)),
    };
  }

  const tiles = new Map();
  function weave(m, k) {
    const size = Math.max(6, Math.round(WEAVE_CM[m] * k)), id = m + ':' + size;
    if (!tiles.has(id)) tiles.set(id, { size, px: readable(G.PHOTO.shrink(weaves[m], size, size)).getImageData(0, 0, size, size).data });
    return tiles.get(id);
  }

  // ---------- materials ----------
  /*
   * Remakes the pixels of `ctx` inside `box` in material m, as far as the weight picture says. What was
   * there gives the shading, so creases and highlights carry over. `at` is the box's place on the sprite,
   * which keeps the weave of neighbouring parts in step. `cover`, for a white car, says in its red channel
   * where the paint is: a material takes that paint away, or with PAINTED adds to it.
   */
  function surface(ctx, box, weight, m, k, base, at, cover) {
    const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y);
    const w = Math.min(ctx.canvas.width, box.x + box.w) - x0, h = Math.min(ctx.canvas.height, box.y + box.h) - y0;
    if (w <= 0 || h <= 0) return;
    const mask = readable(canvas(w, h));
    mask.imageSmoothingQuality = 'high';
    mask.drawImage(weight, box.x - x0, box.y - y0, box.w, box.h);
    const weights = mask.getImageData(0, 0, w, h).data;
    const image = ctx.getImageData(x0, y0, w, h), px = image.data;
    const painted = cover && cover.getImageData(x0, y0, w, h);
    const light = (i) => (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;

    // The part's usual brightness is what "neither lit nor shaded" means for it.
    const tally = new Uint32Array(256);
    let count = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (weights[i] < 128 || px[i + 3] < 128) continue;
      tally[light(i)]++;
      count++;
    }
    let mid = 0;
    for (let below = 0; mid < 255 && below + tally[mid] <= count / 2; mid++) below += tally[mid];
    const usual = Math.max(14, mid);

    const cloth = m === CARBON || m === FORGED ? weave(m, k) : null;
    const gain = m === CARBON ? 1.5 : 1.9;
    for (let j = 0, i = 0; j < h; j++) {
      const down = (j + y0 - box.y) / box.h;
      for (let n = 0; n < w; n++, i += 4) {
        const t = weights[i] / 255;
        if (!t || !px[i + 3]) continue;
        if (painted) painted.data[i] += ((m === PAINTED ? 255 : 0) - painted.data[i]) * t;
        const lum = light(i), rel = lum / usual;
        let r, g, b;
        if (m === PAINTED) {
          // Factory colour, shaded as the part was: the respray that follows turns it into the chosen paint.
          const f = Math.min(1.12, 0.25 + 0.75 * rel), glint = Math.max(0, lum - Math.max(usual * 1.7, 110)) * 0.7;
          r = base[0] * f + glint; g = base[1] * f + glint; b = base[2] * f + glint;
        } else if (cloth) {
          const s = cloth.size, thread = cloth.px[(((j + y0 + at.y) % s) * s + ((n + x0 + at.x) % s)) * 4];
          const v = thread * gain * clamp(0.62 + 0.38 * rel, 0.6, 1.7) + Math.max(0, lum - Math.max(usual * 1.6, 90)) * 0.5 + 7;
          r = v * 0.97; g = v; b = v * 1.05;
        } else if (m === MATTE) {
          const v = 15 + 22 * Math.min(2, rel) + Math.max(0, rel - 1.6) * 16;
          r = v; g = v; b = v * 1.05;
        } else {
          // Chrome mirrors a bright sky above, a dark horizon and the warmer road below it.
          const low = clamp((down - 0.42) / 0.2, 0, 1), ground = low * low * (3 - 2 * low);
          const room = (1.28 - down * 0.75) * (1 - ground) + (0.4 + Math.max(0, down - 0.6) * 1.3) * ground;
          const v = (20 + 118 * Math.pow(Math.min(1.7, rel), 1.3)) * room + Math.max(0, rel - 1.25) * 165;
          r = v * (0.95 + 0.11 * ground); g = v * 0.99; b = v * (1.07 - 0.13 * ground);
        }
        px[i] += (r - px[i]) * t;
        px[i + 1] += (g - px[i + 1]) * t;
        px[i + 2] += (b - px[i + 2]) * t;
      }
    }
    ctx.putImageData(image, x0, y0);
    if (painted) cover.putImageData(painted, x0, y0);
  }

  // Where the paint is on a loose part, as a picture the shape of the part. The mask atlas holds it in green.
  function paintOf(sheet, row, layer) {
    const x = readable(canvas(layer.width, layer.height));
    x.drawImage(G.PHOTO.shrink(piece(sheet, row, 'mask'), layer.width, layer.height), 0, 0);
    const image = x.getImageData(0, 0, layer.width, layer.height), px = image.data;
    const shape = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height).data;
    for (let i = 0; i < px.length; i += 4) {
      px[i] = px[i + 2] = px[i + 1];
      px[i + 3] = shape[i + 3];
    }
    x.putImageData(image, 0, 0);
    return x;
  }

  // ---------- fitting ----------
  // Takes the factory's part off the car, where a kit's part may not lie over all of it. The outlines are on
  // the factory picture.
  function wipe(ctx, outlines, car, { k, padX, top }) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    // one at a time: filled together, two that overlap can cancel each other
    for (const outline of outlines) {
      ctx.beginPath();
      outline.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo']((padX + (u - car.x0) / car.ppc) * k, (top + (v - car.ground) / car.ppc) * k));
      ctx.fill();
    }
    ctx.restore();
  }

  /*
   * Lays the chosen parts, in their materials, over the car's picture on `ctx`. `car` holds the picture's
   * measurements and `V` its layers; `overlay` draws a whole kit that comes as a transparent layer.
   * Returns the cut-outs a respray must put back: bare steel, not paint.
   */
  function fit(ctx, { carId, car, look, frame, overlay, cover }) {
    const sheet = sheets[carId], steel = [];
    if (!sheet || !ready(carId)) {
      if (overlay) overlay();
      return steel;
    }
    const wear = (slot, kit, m) => {
      for (const row of rowsOf(carId, slot, kit)) {
        const at = spot(row, car, frame, 0);
        surface(ctx, at, piece(sheet, row, 'mask'), m, frame.k, car.base, { x: 0, y: 0 }, cover);
      }
    };
    const table = G.BODY_DATA[carId], order = table.order || ORDER;
    const own = order.filter((slot) => material(look, slot) && !shown(carId, slot, look));
    // The factory car's own parts first, so that a kit part laid over one covers it.
    for (const slot of own) wear(slot, 0, material(look, slot));
    if (overlay) {
      overlay();
      for (const slot of order) if (material(look, slot) && shown(carId, slot, look)) wear(slot, look.photoKit, material(look, slot));
      return steel;
    }

    // One cut-out, at the size it takes on the sprite, in its material.
    const lay = (row, lift, m) => {
      const at = spot(row, car, frame, lift);
      const layer = canvas(at.w, at.h), x = readable(layer);
      x.imageSmoothingQuality = 'high';
      x.drawImage(G.PHOTO.shrink(piece(sheet, row, 'colour'), at.w, at.h), 0, 0);
      const paint = cover && paintOf(sheet, row, layer);
      if (m) surface(x, { x: 0, y: 0, w: layer.width, h: layer.height }, piece(sheet, row, 'mask'), m, frame.k, car.base, at, paint);
      ctx.drawImage(layer, at.x, at.y);
      if (paint) cover.drawImage(paint.canvas, at.x, at.y);
      return { layer, x: at.x, y: at.y };
    };
    const worn = order.map((slot) => ({ slot, kit: shown(carId, slot, look) })).filter((part) => part.kit);
    // Everything a part takes off the car comes off, and is mended, before any part goes on: no mend may
    // end up over another part.
    for (const { slot, kit } of worn) {
      const gone = table.wipe && table.wipe[slot] && table.wipe[slot][kit];
      if (gone) for (const c of cover ? [ctx, cover] : [ctx]) wipe(c, gone, car, frame);
    }
    for (const { slot, kit } of worn) for (const row of rowsOf(carId, slot, kit, true)) lay(row, 0, 0);
    for (const { slot, kit } of worn) {
      const host = G.BODY_HOST[slot], m = material(look, slot);
      const lift = host && shown(carId, host, look) !== kit ? (table.lift[slot] && table.lift[slot][kit]) || 0 : 0;
      for (const row of rowsOf(carId, slot, kit)) {
        const laid = lay(row, lift, m);
        if (slot === 'exhaust' && m !== PAINTED) steel.push(laid);
      }
    }
    return steel;
  }

  // How far the parts on the car reach behind the tail and past the nose, and how far the lowest of them
  // stands off the road, all in cm. null when the car wears none.
  function reach(carId, car, look, length) {
    let back = 0, front = 0, clear = Infinity, any = false;
    for (const slot of ORDER) {
      const kit = shown(carId, slot, look);
      for (const r of kit ? rowsOf(carId, slot, kit) : []) {
        any = true;
        back = Math.max(back, (car.x0 - r.x) / car.ppc);
        front = Math.max(front, (r.x + r.w - car.x0) / car.ppc - length);
        clear = Math.min(clear, (car.ground - r.y - r.h) / car.ppc);
      }
    }
    return any ? { back, front, clear } : null;
  }

  // The stretch of car that shows a kit's part (0: the factory's), as [x0, x1, y0, y1] in cm.
  function frame(carId, car, slot, kit) {
    const own = has(carId, slot, kit) ? kit : Object.keys(index[carId][slot]).find((k) => has(carId, slot, k));
    let rows = rowsOf(carId, slot, own);
    const left = () => Math.min(...rows.map((r) => r.x)), right = () => Math.max(...rows.map((r) => r.x + r.w));
    // A part in two places, as arches are, gets a close-up of the bigger piece.
    if ((right() - left()) / car.ppc > 250) rows = [rows.reduce((a, b) => (a.w * a.h > b.w * b.h ? a : b))];
    const top = Math.min(...rows.map((r) => r.y)), bottom = Math.max(...rows.map((r) => r.y + r.h));
    // One that runs the length of the car shows its front end.
    const from = (right() - left()) / car.ppc > 250 ? right() - 150 * car.ppc : left();
    const x = ((from + right()) / 2 - car.x0) / car.ppc, y = (car.ground - (top + bottom) / 2) / car.ppc;
    // Never so close that the part has no car around it.
    const w = Math.max(96, (right() - from) / car.ppc + 14), h = Math.max(46, (bottom - top) / car.ppc + 10);
    return [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  }

  // The ends of a cut-out exhaust's pipes, [u, v, r] on the factory picture, or null.
  function pipes(carId, look) {
    // `tips` names the slots whose cut-outs have pipes in them, the one drawn last first.
    const table = G.BODY_DATA[carId], kit = (table.tips || ['exhaust']).map((slot) => shown(carId, slot, look)).find(Boolean);
    return kit ? table.mouths[kit] || null : null;
  }

  G.BODY = { SLOTS, MATERIALS, supports, has, hasStock, kitsFor, slotsFor, shown, material, key, clean, load, ready, fit, reach, frame, pipes };
})(window.G = window.G || {});
