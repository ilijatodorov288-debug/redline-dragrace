/*
 * The garage: the Redline lot by the beach. Every car you own stands on it: eight in the bays outside,
 * two up on the workshop lifts and two parked under them. The sea rolls, the palms and planters move
 * in the wind and gulls fly over.
 *
 * Positions are in pixels of the picture (1672 x 941). `layout` turns them into screen positions, so
 * that the UI can lay buttons over the cars.
 */
(function (G) {
  'use strict';
  const { RENDER } = G;
  const { canvas, linear, radial } = RENDER;
  const TAU = Math.PI * 2;

  const PIC = { w: 1672, h: 941 };
  // Rows that stay on screen on the widest phones: the sign down to the front row of cars.
  const KEEP = { top: 135, bottom: 908 };
  const REF = 460; // cm: a car this long is drawn at the length its space gives

  // Middle of the painted line along the drive, on row y: the noses stop just short of it.
  const DRIVE = { 1: (y) => 682 - 0.5654 * (y - 510), '-1': (y) => 988 + 0.5654 * (y - 510) };
  // The four bays on each side, front first: where the tyres stand and how long a car is drawn there.
  const BAYS = [[896, 500], [766, 450], [656, 405], [563, 362]];
  // The two workshop lifts.
  const LIFTS = [{ x: 660, face: 1 }, { x: 1117, face: -1 }];
  const FLOOR = 456, RAISED = 394, INDOOR = 190;

  // In the order they fill: front bays first, where a car shows best, then up on the lifts, then under them.
  const SPOTS = [
    ...BAYS.flatMap(([ground, long]) => [{ ground, long, face: 1 }, { ground, long, face: -1 }]),
    ...LIFTS.map((l, i) => ({ ground: RAISED, long: INDOOR, face: l.face, x: l.x, lift: i })),
    ...LIFTS.map((l, i) => ({ ground: FLOOR, long: INDOOR, face: l.face, x: l.x, under: i })),
  ];
  const MAX = SPOTS.length;
  const UP = BAYS.length * 2; // the first lift's place in that order

  // The palm crowns cut from the picture: their place in the atlas, where they were, and what they sway about.
  const CROWNS = [
    { from: [0, 0, 413, 264], at: [0, 0], pivot: [137, 75], swing: 0.04, beat: 1, phase: 0 },
    { from: [417, 0, 178, 136], at: [81, 148], pivot: [167, 232], swing: 0.075, beat: 1.35, phase: 1.7 },
    { from: [599, 0, 281, 292], at: [1391, 0], pivot: [1610, 113], swing: 0.042, beat: 0.9, phase: 3.1 },
    { from: [884, 0, 162, 139], at: [1468, 176], pivot: [1563, 261], swing: 0.08, beat: 1.5, phase: 4.4 },
  ];
  // The two stretches of sea and the two planters: where each starts in its atlas and where it belongs.
  const SEA = [{ from: 0, at: [0, 367], size: [270, 62] }, { from: 274, at: [1288, 367], size: [365, 70] }];
  const BUSHES = [
    { from: 0, at: [0, 427], size: [353, 204], foot: (x) => 485 + (346 - x) / 1.87 },
    { from: 357, at: [1280, 425], size: [392, 205], foot: (x) => 485 + (x - 1310) / 1.95 },
  ];

  // Gulls crossing the sky. y is counted down from the top of what is on screen; way: 1 flies right.
  const CROSSING = [
    { x: 1290, y: 58, span: 54, speed: 46, way: -1, phase: 0 },
    { x: 1355, y: 34, span: 42, speed: 44, way: -1, phase: 2.1 },
    { x: 1250, y: 96, span: 34, speed: 41, way: -1, phase: 4.2 },
    { x: 260, y: 150, span: 62, speed: 62, way: 1, phase: 1.2 },
    { x: 700, y: 46, span: 28, speed: 30, way: 1, phase: 3.3 },
  ];
  // And some wheeling over the beach on each side of the building: centre, reach and turns per second.
  const WHEELING = [
    { x: 190, y: 120, rx: 150, ry: 42, turn: 0.085, span: 40, phase: 0.4 },
    { x: 150, y: 150, rx: 100, ry: 30, turn: -0.11, span: 28, phase: 2.6 },
    { x: 1490, y: 140, rx: 140, ry: 38, turn: -0.075, span: 44, phase: 1.9 },
    { x: 1540, y: 100, rx: 90, ry: 26, turn: 0.12, span: 24, phase: 5 },
  ];

  // How the picture covers a w x h area: scaled to fill it, keeping the sign and the front row in sight.
  function view(w, h) {
    const k = Math.min(Math.max(w / PIC.w, h / PIC.h), h / (KEEP.bottom - KEEP.top));
    const x = (w - PIC.w * k) / 2, y = Math.max(h - PIC.h * k, -KEEP.top * k);
    return { k, x, y, from: Math.max(0, -x / k), to: Math.min(PIC.w, (w - x) / k) };
  }

  // Gives every car without a space of its own the first free one. Any past twelve wait in storage.
  function park(cars, current) {
    const taken = new Set();
    for (const car of cars) {
      if (car.spot >= 0 && car.spot < MAX && !taken.has(car.spot)) taken.add(car.spot);
      else delete car.spot;
    }
    let next = 0;
    for (const car of cars) {
      if (car.spot !== undefined) continue;
      while (taken.has(next)) next++;
      if (next >= MAX) break;
      car.spot = next;
      taken.add(next);
    }
    // The car you are in is never the one in storage.
    if (current && current.spot === undefined) {
      const out = cars.filter((c) => c.spot !== undefined).pop();
      current.spot = out.spot;
      delete out.spot;
    }
    // A car left under an empty lift goes up on it.
    LIFTS.forEach((lift, i) => {
      const under = cars.find((c) => c.spot === UP + LIFTS.length + i);
      if (under && !cars.some((c) => c.spot === UP + i)) under.spot = UP + i;
    });
  }

  // Where a car stands, in the picture: its left end, the ground, its scale (px per cm) and length.
  function stand(car, v) {
    const spot = SPOTS[car.spot], geo = G.GEO[car.build.carId];
    const s = spot.long / REF, long = geo.L * s;
    let x = spot.x ? spot.x - long / 2 : DRIVE[spot.face](spot.ground) + (spot.face > 0 ? -long - 14 : 14);
    // On a narrow phone the sides of the picture are off screen: nose in a little further.
    x = Math.max(v.from + 6, Math.min(v.to - 6 - long, x));
    return { car, x, ground: spot.ground, s, long, tall: geo.H * s, face: spot.face, lift: spot.lift, under: spot.under };
  }

  const parked = (cars, v) => cars.filter((c) => c.spot !== undefined).map((c) => stand(c, v)).sort((a, b) => a.ground - b.ground);

  /* Screen rectangles of the parked cars, back ones first, for the buttons over them. */
  function layout(w, h, cars) {
    const v = view(w, h);
    return parked(cars, v).map((p) => ({ car: p.car, x: v.x + p.x * v.k, y: v.y + (p.ground - p.tall) * v.k, w: p.long * v.k, h: (p.tall + 6) * v.k }));
  }

  // Draws in picture pixels on a canvas `dpr` device pixels to the screen pixel.
  const frameFor = (c, v, dpr) => c.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);

  // A picture narrower than the screen carries on to each side as its own reflection.
  function sides(c, v, paint) {
    paint();
    if (v.x <= 0.5) return;
    for (const edge of [0, PIC.w]) {
      c.save();
      c.translate(2 * edge, 0);
      c.scale(-1, 1);
      paint();
      c.restore();
    }
  }

  // ---------- the lifts ----------
  const RED = '#e2121d', DARK = '#93070f', INK = '#17090b', YELLOW = '#ffcf14';
  const POST = 46; // each post stands this far from the middle of its lift
  const HEAD = 322; // the tops of the posts, clear of a raised car's roof

  function block(c, x, y, w, h, fill) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    c.lineWidth = 1.4;
    c.strokeStyle = INK;
    c.strokeRect(x, y, w, h);
  }

  // The two posts of a lift and the bar across their tops, behind whatever is on it.
  function posts(c, lift) {
    block(c, lift.x - POST, HEAD + 4, POST * 2, 5, DARK);
    for (const side of [-1, 1]) {
      const x = lift.x + side * POST;
      c.fillStyle = 'rgba(226,18,29,.22)';
      c.fillRect(x - 6, FLOOR, 12, 14);
      block(c, x - 12, FLOOR - 4, 24, 5, DARK);
      block(c, x - 7, HEAD, 14, FLOOR - 4 - HEAD, linear(c, x - 7, 0, x + 7, 0, [[0, DARK], [0.35, RED], [0.75, '#ff3a44'], [1, DARK]]));
      c.fillStyle = '#fff';
      c.fillRect(x - 1.5, HEAD + 9, 3, 6);
    }
  }

  // The carriages and their arms: resting on the floor, or up under a car's sills at row y.
  function arms(c, lift, y) {
    for (const side of [-1, 1]) {
      const x = lift.x + side * POST, end = x - side * 28;
      block(c, x - 8, y - 4, 16, 15, DARK);
      block(c, Math.min(x, end), y + 2, 28, 6, YELLOW);
      block(c, end - 7, y - 1, 14, 5, '#1d1f25');
    }
  }

  // ---------- the cars ----------
  const tagSize = (p) => Math.max(11, p.tall * 0.24);

  // glow: the ground row the picked car's ring lies on, if there is floor to see it on.
  function parkedCar(c, p, selected, glow) {
    const mid = p.x + p.long / 2;
    if (selected && glow) {
      c.save();
      c.translate(mid, glow);
      c.scale(p.long * 0.66, p.long * 0.14);
      c.fillStyle = radial(c, 0, 0, 0, 1, [[0, 'rgba(255,214,64,.95)'], [0.62, 'rgba(255,60,60,.6)'], [1, 'rgba(255,40,60,0)']]);
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.save();
    if (p.face < 0) { c.translate(2 * mid, 0); c.scale(-1, 1); }
    RENDER.drawCar(c, p.car.build, { x: p.x, ground: p.ground, s: p.s, spin: 0.3, driver: selected, mirrored: p.face < 0 });
    c.restore();
    if (!p.car.blown) return;
    const size = tagSize(p), y = p.ground - p.tall - size;
    c.fillStyle = '#c8102e';
    c.fillRect(mid - size * 2, y - size * 0.75, size * 4, size * 1.4);
    c.fillStyle = '#fff';
    c.font = `800 ${size}px "Saira Condensed", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('BLOWN', mid, y);
  }

  function allCars(c, spots, selected) {
    LIFTS.forEach((lift, i) => {
      const up = spots.find((p) => p.lift === i);
      if (!up) { arms(c, lift, FLOOR - 9); return; }
      const open = !spots.some((p) => p.under === i);
      if (open) {
        c.fillStyle = 'rgba(0,0,0,.3)';
        c.beginPath(); c.ellipse(lift.x, FLOOR - 2, up.long * 0.46, 7, 0, 0, TAU); c.fill();
      }
      parkedCar(c, up, up.car === selected, open && FLOOR - 2);
      arms(c, lift, up.ground - 12); // the pads meet the sills, so the wheels hang just below
    });
    for (const p of spots) if (p.lift === undefined) parkedCar(c, p, p.car === selected, p.ground);
  }

  // ---------- still layers ----------
  // Each is drawn afresh only when something about it changes.
  const kept = {};
  function layer(name, key, w, h, v, dpr, paint) {
    const old = kept[name];
    if (old && old.key === key) return old.cv;
    if (old) old.cv.width = old.cv.height = 0; // hands the memory back at once on a phone
    const cv = canvas(Math.round(w * dpr), Math.round(h * dpr));
    const c = cv.getContext('2d');
    paint(c, cv, () => frameFor(c, v, dpr));
    kept[name] = { key, cv };
    return cv;
  }

  function backdrop(w, h, v, dpr) {
    const lot = G.ART.get('lot');
    return layer('back', [w, h, dpr, !!lot].join(), w, h, v, dpr, (c, cv, frame) => {
      c.fillStyle = linear(c, 0, 0, 0, cv.height, [[0, '#1390f0'], [0.45, '#8fd4f8'], [0.5, '#3a3d46'], [1, '#2a2d34']]);
      c.fillRect(0, 0, cv.width, cv.height);
      frame();
      c.imageSmoothingQuality = 'high';
      if (lot) sides(c, v, () => c.drawImage(lot, 0, 0, PIC.w, PIC.h));
      LIFTS.forEach((lift) => posts(c, lift));
    });
  }

  function carsLayer(w, h, v, o) {
    const key = JSON.stringify([w, h, o.dpr, !!G.ART.get('hero-side'), o.selected && o.selected.uid, o.cars.map((c) => [c.spot, c.blown, c.build])]);
    return layer('cars', key, w, h, v, o.dpr, (c, cv, frame) => {
      frame();
      c.imageSmoothingQuality = 'high';
      allCars(c, parked(o.cars, v), o.selected);
    });
  }

  // ---------- what moves ----------
  // A steady breeze off the sea, with gusts that cross the lot.
  const gust = (t, x) => 0.65 + 0.35 * Math.sin(t * 0.7 - x / 420) * Math.sin(t * 0.23 + 1.3);

  // Each stretch of sea is built up on its own canvas, then cut to the shape of the water.
  let swells = null;
  function roll(atlas, t) {
    swells = swells || SEA.map((s) => canvas(...s.size));
    SEA.forEach((s, part) => {
      const [w, h] = s.size, g = swells[part].getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      // Each band of water slides on its own, further the nearer the shore.
      for (let y = 0; y < h; y += 3) {
        const slide = Math.sin(t * 1.7 - y * 0.42) * (1 + (y / h) * 4);
        g.drawImage(atlas, s.from, y, w, 3, slide, y, w, 3);
      }
      // Broken lines of surf rolling in to the beach.
      g.fillStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        const age = t * 0.14 + k / 3, run = age % 1, y = h * (0.28 + 0.68 * run), fade = Math.sin(Math.PI * run);
        for (let x = 0; x < w; x += 5) {
          const foam = Math.sin(x * 0.061 + k * 2.3) + Math.sin(x * 0.027 + Math.floor(age) * 1.7 - k) - 0.3;
          if (foam <= 0) continue;
          g.globalAlpha = fade * Math.min(1, foam);
          g.beginPath();
          g.ellipse(x, y + Math.sin(x * 0.05 + k * 2 + t * 1.4) * (1 + run * 2.2), 4.5, 0.7 + run * 1.3, 0, 0, TAU);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      // Sun on the water.
      for (let i = 0; i < 18; i++) {
        const spark = Math.max(0, Math.sin(t * 2.6 + i * 2.4)) ** 8;
        const x = (i * 97 + 31) % w, y = 4 + ((i * 53) % Math.round(h * 0.5));
        g.fillRect(x - 3.5 * spark, y - 0.6, 7 * spark, 1.2);
        g.fillRect(x - 0.6, y - 2.5 * spark, 1.2, 5 * spark);
      }
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(atlas, s.from, 0, w, h, 0, 0, w, h);
    });
  }

  const sea = (c) => SEA.forEach((s, part) => c.drawImage(swells[part], ...s.at));

  /*
   * The planters lean from their roots. Each row of each column is taken from a little to one side,
   * more the higher it is, so the plants bend without coming apart.
   */
  const PAD = 14; // room for a leaf to lean out past the planter's own edge
  let beds = null;
  function plant(atlas) {
    const src = canvas(atlas.width, atlas.height);
    const g = src.getContext('2d', { willReadFrequently: true });
    g.drawImage(atlas, 0, 0);
    return BUSHES.map((b) => {
      const [w, h] = b.size, cv = canvas(w + PAD * 2, h);
      const feet = Array.from({ length: w + PAD * 2 }, (_, i) => b.foot(b.at[0] + i - PAD) - b.at[1]);
      return { b, cv, feet, from: g.getImageData(b.from, 0, w, h).data, to: cv.getContext('2d').createImageData(w + PAD * 2, h) };
    });
  }

  function bend(atlas, t) {
    beds = beds || plant(atlas);
    for (const { b, cv, feet, from, to } of beds) {
      const [w, h] = b.size, wide = cv.width, out = to.data;
      for (let i = 0; i < wide; i++) {
        const x = b.at[0] + i - PAD;
        const lean = 0.055 * gust(t, x) * (0.65 * Math.sin(t * 2.3 + x * 0.019) + 0.35 * Math.sin(t * 4.1 + x * 0.045));
        for (let y = 0; y < h; y++) {
          const sx = i - PAD - lean * Math.max(0, feet[i] - y), left = Math.floor(sx), part = sx - left;
          const o = (y * wide + i) * 4;
          const a = left >= 0 && left < w ? (y * w + left) * 4 : -1;
          const n = left + 1 >= 0 && left + 1 < w ? (y * w + left + 1) * 4 : -1;
          const wa = a < 0 ? 0 : (from[a + 3] / 255) * (1 - part), wn = n < 0 ? 0 : (from[n + 3] / 255) * part;
          const alpha = wa + wn;
          out[o + 3] = alpha * 255;
          if (!alpha) continue;
          for (let k = 0; k < 3; k++) out[o + k] = ((a < 0 ? 0 : from[a + k] * wa) + (n < 0 ? 0 : from[n + k] * wn)) / alpha;
        }
      }
      cv.getContext('2d').putImageData(to, 0, 0);
    }
  }

  const bushes = (c) => beds.forEach(({ b, cv }) => c.drawImage(cv, b.at[0] - PAD, b.at[1]));

  function palms(c, atlas, t) {
    for (const p of CROWNS) {
      const wind = gust(t, p.pivot[0]);
      const turn = p.swing * wind * (0.72 * Math.sin(t * 1.9 * p.beat + p.phase) + 0.28 * Math.sin(t * 4.6 * p.beat + p.phase * 2));
      const [px, py] = p.pivot, [sx, sy, sw, sh] = p.from;
      c.save();
      c.translate(px, py);
      c.rotate(turn);
      // The leaves spread and close as they go, and the whole crown leans with the gust.
      c.transform(1 + 0.018 * wind * Math.sin(t * 3.1 * p.beat + p.phase), 0, -0.045 * wind, 1, 0, 0);
      c.drawImage(atlas, sx, sy, sw, sh, p.at[0] - px, p.at[1] - py, sw, sh);
      c.restore();
    }
  }

  // A white gull in flight. flap: wings down (-1) to wings up (1). way: the side its head is on.
  function gull(c, x, y, span, flap, way) {
    c.save();
    c.translate(x, y);
    c.scale((way * span) / 40, span / 40);
    const wrist = -4 - flap * 5, tip = -1.5 - flap * 8.5;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.lineWidth = 0.9;
    c.strokeStyle = '#1b3f66';
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(side * 1, -1.6);
      c.quadraticCurveTo(side * 5, wrist - 1.2, side * 10, wrist);
      c.quadraticCurveTo(side * 16, wrist + 0.4, side * 22, tip);
      c.quadraticCurveTo(side * 15, wrist + 3.2, side * 10, wrist + 3.3);
      c.quadraticCurveTo(side * 5.5, wrist + 3.4, side * 1, 2.4);
      c.closePath();
      c.fillStyle = '#fdfeff';
      c.fill();
      c.stroke();
      // Black tips.
      c.beginPath();
      c.moveTo(side * 16, wrist + 0.9);
      c.quadraticCurveTo(side * 19, wrist + 0.9, side * 22, tip);
      c.quadraticCurveTo(side * 18.5, wrist + 2.4, side * 15.5, wrist + 2.9);
      c.closePath();
      c.fillStyle = '#2b3443';
      c.fill();
    }
    // Tail, body, head and beak.
    c.fillStyle = '#fdfeff';
    c.beginPath(); c.moveTo(-2.2, 1); c.lineTo(-7.5, 2.6); c.lineTo(-6.6, 4); c.lineTo(-1.8, 3); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0, 1.2, 3.8, 2.5, -0.12, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.arc(3.6, -0.6, 2, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(5.3, -1.1); c.lineTo(8.6, 0); c.lineTo(5.2, 0.5); c.closePath(); c.fillStyle = '#ffa41b'; c.fill();
    c.fillStyle = '#10141f'; c.beginPath(); c.arc(4.3, -1, 0.55, 0, TAU); c.fill();
    c.restore();
  }

  // A few strong beats, then a glide with the wings held a little raised.
  function wings(g, t) {
    const beat = Math.max(0, Math.min(1, Math.sin(t * 0.8 + g.phase) * 2 + 0.6));
    return beat * Math.sin(t * (10 - g.span / 14) + g.phase) + (1 - beat) * 0.2;
  }

  function gulls(c, t, top) {
    const span = PIC.w + 160;
    for (const g of CROSSING) {
      const x = ((((g.x + g.way * g.speed * t + 80) % span) + span) % span) - 80;
      const y = top + g.y + Math.sin(t * 0.55 + g.phase) * 16 + Math.sin(t * 1.7 + g.phase) * 4;
      gull(c, x, y, g.span, wings(g, t), g.way);
    }
    for (const g of WHEELING) {
      const a = t * g.turn * TAU + g.phase;
      // Bigger on the near side of the circle, smaller on the far one.
      const size = g.span * (1 + 0.22 * Math.sin(a));
      gull(c, g.x + g.rx * Math.cos(a), top + g.y + g.ry * Math.sin(a), size, wings(g, t), -Math.sin(a) * g.turn > 0 ? 1 : -1);
    }
  }

  // A bobbing arrow on the roof of the car you are in, above the tag if the engine has blown.
  function marker(c, p, t) {
    const size = Math.max(12, p.long * 0.045);
    const roof = p.ground - p.tall - (p.car.blown ? tagSize(p) * 2 : 0);
    const x = p.x + p.long / 2, y = roof - size * 0.2 + Math.sin(t * 4) * size * 0.2;
    c.beginPath();
    c.moveTo(x - size, y - size); c.lineTo(x + size, y - size); c.lineTo(x, y + size * 0.3);
    c.closePath();
    c.fillStyle = '#ff2e45';
    c.strokeStyle = '#fff';
    c.lineWidth = size * 0.22;
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
  }

  let raf = 0;
  /*
   * Draws the garage on `cv` and keeps it alive until the canvas leaves the page.
   * o: { dpr, cars (already parked), selected }.
   */
  function show(cv, o) {
    cancelAnimationFrame(raf);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    cv.width = Math.round(w * o.dpr); cv.height = Math.round(h * o.dpr);
    const c = cv.getContext('2d'), v = view(w, h);
    const back = backdrop(w, h, v, o.dpr), cars = carsLayer(w, h, v, o);
    const chosen = o.selected && o.selected.spot !== undefined ? stand(o.selected, v) : null;
    const top = -v.y / v.k;
    const draw = (t) => {
      const water = G.ART.get('sea'), plants = G.ART.get('bushes'), crowns = G.ART.get('palms');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(back, 0, 0);
      frameFor(c, v, o.dpr);
      if (water) { roll(water, t); sides(c, v, () => sea(c)); }
      if (plants) { bend(plants, t); sides(c, v, () => bushes(c)); }
      // The cars stand in front of the planters.
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(cars, 0, 0);
      frameFor(c, v, o.dpr);
      if (crowns) sides(c, v, () => palms(c, crowns, t));
      gulls(c, t, top);
      if (chosen) marker(c, chosen, t);
    };
    let last = performance.now();
    const frame = (now) => {
      if (!cv.isConnected) return;
      raf = requestAnimationFrame(frame);
      // Thirty a second is smooth enough and easy on the battery. Nothing is painted under a race.
      if (now - last < 30 || cv.closest('[hidden]')) return;
      last = now;
      draw(now / 1000);
    };
    draw(last / 1000);
    raf = requestAnimationFrame(frame);
  }

  G.GARAGE = { show, layout, park, MAX, clear: () => { for (const name of Object.keys(kept)) delete kept[name]; } };
})(window.G);
