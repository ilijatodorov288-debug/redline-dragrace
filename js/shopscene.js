/*
 * The parts shop, drawn at the screen's own resolution: slat wall under strip lights, the glass doors
 * with your car parked outside, you on the mat, Mia at the counter, the parts hanging on the wall and the
 * display stand.
 * The things you can tap are page buttons laid over the drawing, at the positions layout() gives.
 * Everything is measured in units of two page pixels, on a room 172 units high and as wide as the screen.
 */
(function (G) {
  'use strict';
  const { RENDER, HERO, ENGKIT: K, ICONS } = G;
  const { linear, radial, tone } = RENDER;
  const { TAU, rr, paint, dot, tube } = K;

  const H = 172;
  const FLOOR = 112;
  const FACE = '"Saira Condensed", "Arial Narrow", sans-serif';

  // ---------- brushes ----------
  // Screen pixels per unit, for shadow sizes, which ignore the transform.
  const unit = (c) => Math.abs(c.getTransform().a) || 1;
  const box = (c, x, y, w, h, r, style, edge, width) => { rr(c, x, y, w, h, r); paint(c, style, edge, width); };
  const across = (c, x, w, stops) => linear(c, x, 0, x + w, 0, stops);
  const down = (c, y, h, stops) => linear(c, 0, y, 0, y + h, stops);
  const chrome = (c, x, w) => across(c, x, w, [[0, '#5f636f'], [0.3, '#f4f6fa'], [0.55, '#a7acb8'], [1, '#4a4d58']]);
  const poly = (c, pts, style, edge, width) => {
    c.beginPath();
    pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
    c.closePath();
    paint(c, style, edge, width);
  };
  const stroke = (c, pts, color, width) => {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath();
    pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
    c.stroke();
  };
  // A soft patch of light or shade.
  const glow = (c, x, y, rx, ry, rgb, a) => {
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    c.fillStyle = radial(c, 0, 0, 0, rx, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
    c.fillRect(-rx, -rx, rx * 2, rx * 2);
    c.restore();
  };
  const write = (c, text, x, y, size, color) => {
    c.font = `italic 800 ${size}px ${FACE}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(text, x, y);
  };
  // The same numbers every time, so grain and scuffs don't crawl between repaints.
  const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = (c, x, y, k, fn) => { c.save(); c.translate(x, y); c.scale(k, k); fn(); c.restore(); };
  // The same, shrinking about a point.
  const about = (c, x, y, k, fn) => at(c, x, y, k, () => { c.translate(-x, -y); fn(); });

  /*
   * Draws objects on a spare sheet and lays it over `c`, so they all throw a soft shadow on what is behind.
   * A full-screen blur is slow on a phone, so things that don't overlap go on the same sheet.
   */
  function cast(c, sheet, items, blur, dy) {
    const s = sheet.getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, sheet.width, sheet.height);
    s.setTransform(c.getTransform());
    for (const item of items) { s.save(); item(s); s.restore(); }
    const k = unit(c);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.shadowColor = 'rgba(12,12,22,.5)';
    c.shadowBlur = blur * k;
    c.shadowOffsetX = 1.2 * k;
    c.shadowOffsetY = dy * k;
    c.drawImage(sheet, 0, 0);
    c.restore();
  }

  // ---------- the room ----------
  function slats(c, w, bottom, lamps) {
    c.fillStyle = down(c, 0, bottom, [[0, '#d6d8df'], [0.6, '#bfc1c9'], [1, '#9c9ea9']]);
    c.fillRect(0, 0, w, bottom);
    const rnd = seeded(11);
    for (let i = 0; i < (w * bottom) / 9; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(35,38,52,.08)';
      c.fillRect(rnd() * w, rnd() * bottom, 0.7, 0.3);
    }
    for (let y = 12; y < bottom - 5; y += 7) {
      // A groove: the shadowed lip, the dark slot and the aluminium insert catching the light.
      c.fillStyle = 'rgba(40,42,54,.4)'; c.fillRect(0, y, w, 0.7);
      c.fillStyle = '#5f626e'; c.fillRect(0, y + 0.7, w, 0.7);
      c.fillStyle = '#f0f2f7'; c.fillRect(0, y + 1.4, w, 0.55);
      c.fillStyle = 'rgba(255,255,255,.26)'; c.fillRect(0, y + 1.95, w, 0.7);
    }
    for (let x = 60; x < w; x += 96) {
      c.fillStyle = 'rgba(42,44,56,.3)'; c.fillRect(x, 0, 0.6, bottom);
      c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(x + 0.6, 0, 0.5, bottom);
    }
    for (const x of lamps) glow(c, x, 6, 76, 86, '255,247,224', 0.46);
    // The corners fall away into shade.
    glow(c, 0, bottom, 96, 76, '16,16,28', 0.3);
    glow(c, w, bottom, 96, 76, '16,16,28', 0.24);
    c.fillStyle = down(c, bottom - 20, 20, [[0, 'rgba(14,14,24,0)'], [1, 'rgba(14,14,24,.3)']]);
    c.fillRect(0, bottom - 20, w, 20);
  }

  function ceiling(c, w, lamps) {
    c.fillStyle = down(c, 0, 6.4, [[0, '#0e0f14'], [1, '#2b2e37']]);
    c.fillRect(0, 0, w, 6.4);
    c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(0, 6.4, w, 0.5);
    for (const x of lamps) {
      box(c, x - 21, 2.4, 42, 3.8, 1.2, down(c, 2.4, 3.8, [[0, '#777c8a'], [1, '#3a3d47']]), '#0a0a0e', 0.5);
      c.save();
      c.shadowColor = 'rgba(255,246,218,1)';
      c.shadowBlur = 9 * unit(c);
      box(c, x - 19, 4.4, 38, 1.7, 0.85, '#fffdf4');
      c.restore();
    }
  }

  // Polished tiles running back to the wall.
  function tiles(c, w, lamps) {
    const vx = w / 2, vy = 46, rows = [FLOOR, 117.6, 124.4, 132.8, 143.4, 156.6, 173];
    const slide = (x0, y) => vx + ((x0 - vx) * (y - vy)) / (FLOOR - vy);
    const tile = 18, n = Math.ceil(vx / tile) + 2;
    c.fillStyle = '#85878f';
    c.fillRect(0, FLOOR, w, H - FLOOR);
    for (let r = 0; r + 1 < rows.length; r++) {
      const a = rows[r], b = rows[r + 1];
      for (let i = -n; i < n; i++) {
        const x0 = vx + i * tile, x1 = x0 + tile;
        poly(c, [[slide(x0, a), a], [slide(x1, a), a], [slide(x1, b), b], [slide(x0, b), b]],
          down(c, a, b - a, (i + r) & 1 ? [[0, '#6a6c75'], [1, '#54565f']] : [[0, '#b6b8c0'], [1, '#9c9ea7']]), 'rgba(22,22,30,.34)', 0.35);
      }
    }
    const rnd = seeded(29);
    for (let i = 0; i < w * 1.4; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(10,10,18,.14)';
      c.fillRect(rnd() * w, FLOOR + rnd() * (H - FLOOR), 0.4 + rnd() * 1.4, 0.32);
    }
    // Each strip light lies stretched in the polish.
    for (const x of lamps) { glow(c, x, FLOOR + 15, 18, 36, '255,250,236', 0.36); glow(c, x, FLOOR + 42, 40, 16, '255,250,236', 0.14); }
    c.fillStyle = down(c, FLOOR, 13, [[0, 'rgba(8,8,14,.52)'], [1, 'rgba(8,8,14,0)']]);
    c.fillRect(0, FLOOR, w, 13);
    box(c, -2, FLOOR - 4, w + 4, 4.6, 0.7, down(c, FLOOR - 4, 4.6, [[0, '#9598a3'], [0.16, '#5d606b'], [1, '#2a2c34']]), '#1a1b22', 0.4);
  }

  // ---------- the street outside ----------
  function street(c, x, y, w, h) {
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    const ground = y + h * 0.56;
    c.fillStyle = down(c, y, h * 0.56, [[0, '#5894da'], [1, '#d6eaf9']]);
    c.fillRect(x, y, w, h * 0.56);
    const rnd = seeded(Math.round(w * 7 + h));
    for (let i = 0; i < w / 14; i++) glow(c, x + rnd() * w, y + 2 + rnd() * h * 0.2, 7 + rnd() * 6, 2.4 + rnd() * 2, '255,255,255', 0.92);
    for (let bx = x - 2; bx < x + w; ) {
      const bw = 6 + rnd() * 9, bh = h * (0.1 + rnd() * 0.2);
      c.fillStyle = ['#8b9fbb', '#9db0c9', '#7c8eaa'][Math.floor(rnd() * 3)];
      c.fillRect(bx, ground - bh, bw, bh);
      c.fillStyle = 'rgba(232,242,255,.62)';
      for (let wy = ground - bh + 1.2; wy < ground - 1.6; wy += 2.2) for (let wx = bx + 1; wx < bx + bw - 1.2; wx += 2.2) c.fillRect(wx, wy, 0.9, 1);
      bx += bw + 0.6;
    }
    for (let tx = x + 4; tx < x + w; tx += 13 + rnd() * 9) {
      const r = 2.6 + rnd() * 2;
      c.fillStyle = '#5a3f28'; c.fillRect(tx - 0.5, ground - r, 1, r + 1);
      dot(c, tx, ground - r - 1, r, radial(c, tx - r * 0.4, ground - r * 1.7, 0.5, r * 1.6, [[0, '#82c76c'], [1, '#2c662f']]));
    }
    // Pavement, kerb and road.
    c.fillStyle = down(c, ground, h * 0.09, [[0, '#c9cbd2'], [1, '#aeb0b8']]); c.fillRect(x, ground, w, h * 0.09);
    c.fillStyle = '#ecedf2'; c.fillRect(x, ground + h * 0.09, w, 0.7);
    c.fillStyle = '#656874'; c.fillRect(x, ground + h * 0.09 + 0.7, w, 0.9);
    c.fillStyle = down(c, ground + h * 0.11, h * 0.33, [[0, '#4d515d'], [1, '#333641']]); c.fillRect(x, ground + h * 0.09 + 1.6, w, h);
    c.fillStyle = 'rgba(236,238,244,.85)';
    for (let lx = x + 2; lx < x + w; lx += 11) c.fillRect(lx, y + h * 0.91, 5.5, 0.8);
    c.restore();
  }

  // Slanting reflections that say "glass".
  function glaze(c, x, y, w, h) {
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = 'rgba(160,200,245,.08)'; c.fillRect(x, y, w, h);
    for (const [from, wide, a] of [[0.1, 0.2, 0.15], [0.38, 0.06, 0.12], [0.72, 0.12, 0.09]])
      poly(c, [[x + w * from + h * 0.34, y], [x + w * (from + wide) + h * 0.34, y], [x + w * (from + wide), y + h], [x + w * from, y + h]], `rgba(255,255,255,${a})`);
    c.restore();
  }

  function door(c, p, build) {
    const { x, y, w } = p, h = FLOOR - y, mid = x + w / 2;
    box(c, x - 4, y - 4, w + 8, h + 4, 1, across(c, x - 4, w + 8, [[0, '#656976'], [0.08, '#d8dbe2'], [0.2, '#8b8f9b'], [0.8, '#8b8f9b'], [0.92, '#c9ccd5'], [1, '#545763']]), '#22242c', 0.6);
    street(c, x, y, w, h - 1);
    if (build) {
      c.save();
      c.beginPath(); c.rect(x, y, w, h); c.clip();
      const geo = G.GEO[build.carId];
      RENDER.drawCar(c, build, { x: x + 3, ground: y + h * 0.84, s: (w - 6) / geo.L, spin: 0.3 });
      c.restore();
    }
    glaze(c, x, y, w, h);
    // Two leaves: stiles, kick plates and pull bars.
    const rail = (rx, ry, rw, rh) => box(c, rx, ry, rw, rh, 0.4, across(c, rx, Math.max(rw, 4), [[0, '#3c3f4a'], [0.35, '#adb1bd'], [0.6, '#6d707c'], [1, '#2f313b']]), '#1d1e26', 0.35);
    rail(x - 0.5, y, 2.4, h);
    rail(mid - 1.8, y, 3.6, h);
    rail(x + w - 1.9, y, 2.4, h);
    rail(x, y - 0.5, w, 2.6);
    box(c, x, y + h - 9, w, 9, 0.5, down(c, y + h - 9, 9, [[0, '#bfc3ce'], [0.25, '#7d818d'], [1, '#474a55']]), '#22242c', 0.4);
    for (const bx of [x + 4, mid + 3.6]) for (const by of [y + h - 7, y + h - 2.6]) for (const off of [0, w / 2 - 9]) dot(c, bx + off, by, 0.55, '#dfe2e9');
    for (const hx of [mid - 6.2, mid + 4.2]) {
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(hx + 2.4, y + 40, 1, 18);
      for (const hy of [y + 40, y + 55]) box(c, hx - 0.3, hy, 2.6, 1.8, 0.5, '#4a4d58');
      box(c, hx, y + 38, 2, 21, 1, chrome(c, hx, 2));
    }
    box(c, x + 4.6, y + 6, 17.4, 8.6, 1.4, '#12131a', '#3a3d48', 0.5);
    c.save();
    c.shadowColor = '#ff2e45'; c.shadowBlur = 4 * unit(c);
    write(c, 'OPEN', x + 13.3, y + 10.6, 6.6, '#ff6a78');
    c.restore();
    write(c, '24/7', x + w * 0.76, y + 10.4, 6, 'rgba(255,255,255,.9)');
  }

  // A wrench, open jaw at one end and ring at the other, lying flat and `w` long.
  function spanner(c, x, y, w, color) {
    c.strokeStyle = color;
    c.lineCap = 'round';
    stroke(c, [[x - w * 0.34, y], [x + w * 0.34, y]], color, w * 0.09);
    c.lineWidth = w * 0.075;
    c.beginPath(); c.arc(x - w * 0.42, y, w * 0.08, Math.PI * 1.25, Math.PI * 2.75); c.stroke();
    c.beginPath(); c.arc(x + w * 0.42, y, w * 0.075, 0, TAU); c.stroke();
  }

  function sign(c, cx, y, words, wide, size) {
    c.font = `italic 800 ${size}px ${FACE}`;
    const w = Math.max(wide, c.measureText(words).width + 18), x = cx - w / 2, h = 20;
    for (const rx of [x + 9, x + w - 10.4]) { c.fillStyle = chrome(c, rx, 1.4); c.fillRect(rx, 0, 1.4, y + 2); }
    box(c, x, y, w, h, 3.2, down(c, y, h, [[0, '#d63740'], [0.5, '#9e1b22'], [1, '#5c0d12']]), '#2a0508', 1.2);
    rr(c, x + 1.7, y + 1.7, w - 3.4, h - 3.4, 2); c.strokeStyle = chrome(c, x, w); c.lineWidth = 0.8; c.stroke();
    box(c, x + 3, y + 2.6, w - 6, h * 0.34, 1.6, 'rgba(255,255,255,.13)');
    c.save();
    c.shadowColor = 'rgba(255,170,165,.95)'; c.shadowBlur = 4.5 * unit(c);
    write(c, words, cx, y + 7.6, size, '#fff8f6');
    spanner(c, cx, y + 15.2, 30, '#f8dada');
    c.restore();
    for (const sx of [x + 4.4, x + w - 4.4]) for (const sy of [y + 4.4, y + h - 4.4]) { dot(c, sx, sy, 0.9, '#dfe2e9'); dot(c, sx, sy, 0.35, '#5d606c'); }
  }

  function windowFrame(c, { x, y, w, h }) {
    box(c, x - 3.5, y - 3.5, w + 7, h + 7, 1.2, down(c, y - 3.5, h + 7, [[0, '#dadde4'], [0.12, '#8b8f9b'], [0.9, '#6d707c'], [1, '#484b56']]), '#22242c', 0.6);
    street(c, x, y, w, h);
  }
  // Drawn over whatever is going past.
  function panes(c, { x, y, w, h }) {
    glaze(c, x, y, w, h);
    box(c, x + w / 2 - 0.9, y, 1.8, h, 0.2, chrome(c, x + w / 2 - 0.9, 1.8));
    box(c, x - 5.5, y + h + 3, w + 11, 3.2, 0.8, down(c, y + h + 3, 3.2, [[0, '#f4f5f9'], [1, '#8a8d99']]), '#3a3c46', 0.4);
  }

  const PASSING = [['supra', '#d8202c'], ['r34', '#2f7bff'], ['civic', '#f2c200'], ['mustang', '#e8eaf0'], ['rx7', '#22a35a'], ['evo', '#8b3fd6']];
  function passing(c, win, t) {
    const lap = 6.5, n = Math.floor(t / lap), k = (t - n * lap) / 2.4;
    if (k > 1) return;
    const [carId, color] = PASSING[n % PASSING.length];
    const geo = G.GEO[carId], s = 34 / geo.L;
    c.save();
    c.beginPath(); c.rect(win.x, win.y, win.w, win.h); c.clip();
    RENDER.drawCar(c, { carId, paint: color, parts: {} }, { x: win.x - 36 + (win.w + 40) * k, ground: win.y + win.h * 0.84, s, spin: t * 24, speed: 30 });
    c.restore();
  }

  // ---------- behind the counter ----------
  function ecuShelf(c) {
    tube(c, 'M 10 28 C 5 39 15 40 12 47', 1.5, '#23252d');
    tube(c, 'M 18 28 C 23 35 18 40 25 43', 1.5, '#23252d');
    at(c, 4.6, 16, 0.29, () => K.ecu(c, 0, 0, 1));
    box(c, 3, 29, 30, 2.4, 0.5, down(c, 29, 2.4, [[0, '#eceef3'], [1, '#71757f']]), '#3a3c46', 0.35);
  }
  function chart(c, x, y) {
    box(c, x, y, 16, 20, 0.8, '#f6f7fa', '#2b2d36', 1);
    for (let i = 1; i < 5; i++) stroke(c, [[x + 2, y + 2 + i * 2.7], [x + 14, y + 2 + i * 2.7]], 'rgba(80,90,120,.25)', 0.25);
    for (const [color, k] of [['#2f7bff', 1], ['#e0262e', 0.68]]) {
      c.strokeStyle = color; c.lineWidth = 0.7;
      c.beginPath(); c.moveTo(x + 2.2, y + 14); c.bezierCurveTo(x + 5, y + 14 - 8 * k, x + 9, y + 15 - 14 * k, x + 13.8, y + 13.6 - 8 * k); c.stroke();
    }
    write(c, 'DYNO DAY', x + 8, y + 17.2, 3.2, '#15161c');
  }
  // A purple anodised tow hook.
  function towHook(c, x, y) {
    const violet = (top, tall) => down(c, top, tall, [[0, '#d6b0ff'], [0.4, '#8a3fd6'], [1, '#44177a']]);
    box(c, x, y + 2.8, 11, 3.4, 1, violet(y + 2.8, 3.4), '#2a0f4d', 0.35);
    for (let i = 0; i < 6; i++) stroke(c, [[x + 1 + i * 0.9, y + 3], [x + 1.6 + i * 0.9, y + 6]], 'rgba(0,0,0,.4)', 0.3);
    c.beginPath(); c.arc(x + 15, y + 4.5, 5.6, 0, TAU); c.arc(x + 15, y + 4.5, 2.8, 0, TAU, true);
    paint(c, violet(y - 1, 11), '#2a0f4d', 0.35);
    box(c, x + 8.4, y + 1.8, 2.6, 5.4, 0.6, violet(y + 1.8, 5.4), '#2a0f4d', 0.35);
  }

  // ---------- the counter ----------
  function carton(c, x, y, w, h, color, text) {
    box(c, x, y, w, h, 0.5, down(c, y, h, [[0, tone(color, 0.28)], [1, tone(color, -0.3)]]), tone(color, -0.65), 0.35);
    c.fillStyle = 'rgba(255,255,255,.24)'; c.fillRect(x + 0.4, y + 0.4, w - 0.8, 0.9);
    box(c, x + 1.4, y + h * 0.3, w - 2.8, h * 0.46, 0.3, '#f4f1e6');
    write(c, text, x + w / 2, y + h * 0.55, h * 0.36, '#15161c');
  }
  // A radiator lying on the shelf.
  function core(c, x, y, w, h) {
    box(c, x, y, w, h, 0.8, '#1b1d24', '#07080a', 0.4);
    c.fillStyle = 'rgba(196,204,220,.55)';
    for (let i = x + 4; i < x + w - 4; i += 1.3) c.fillRect(i, y + 0.8, 0.45, h - 1.6);
    c.fillStyle = 'rgba(0,0,0,.45)';
    for (let j = y + 2.4; j < y + h - 1; j += 2.2) c.fillRect(x + 3.6, j, w - 7.2, 0.5);
    for (const tx of [x, x + w - 3.6]) box(c, tx, y - 0.4, 3.6, h + 0.8, 1, chrome(c, tx, 3.6), '#3a3c46', 0.35);
    dot(c, x + 1.8, y - 0.8, 1.2, '#c9a13b', '#5a4510');
  }
  function jug(c, x, y) {
    box(c, x, y + 1.4, 7, 8.8, 1.4, across(c, x, 7, [[0, '#8d0f18'], [0.35, '#f24a55'], [1, '#76090f']]), '#3d0509', 0.35);
    box(c, x + 1, y, 2.6, 2, 0.5, '#e8eaf0', '#3a3c46', 0.3);
    box(c, x + 0.8, y + 4.4, 5.4, 3.8, 0.3, '#f4f1e6');
    write(c, '5W30', x + 3.5, y + 6.4, 2.4, '#15161c');
  }

  function counter(c) {
    glow(c, 40, 133, 64, 7, '6,6,12', 0.6);
    // The return, running back toward the wall.
    poly(c, [[74, 102], [99, 87], [99, 112], [74, 132]], across(c, 74, 25, [[0, '#272934'], [1, '#121319']]), '#0b0c10', 0.5);
    poly(c, [[70, 96.4], [92, 83.6], [101, 86.8], [75.6, 102.8]], linear(c, 70, 102, 98, 84, [[0, '#f6f7fa'], [1, '#c1c4ce']]), '#5d606c', 0.45);
    poly(c, [[75.6, 102.8], [101, 86.8], [101, 88.8], [75.6, 105.2]], '#8f93a0');
    box(c, -4, 101, 79.8, 32, 1.2, down(c, 101, 32, [[0, '#373a47'], [1, '#13141a']]), '#0b0c10', 0.6);
    box(c, -4, 103, 79.8, 1.5, 0, across(c, 0, 76, [[0, '#8d101b'], [0.5, '#ff4755'], [1, '#8d101b']]));
    for (const y of [106.4, 119]) {
      box(c, 3, y, 68, 11, 1, '#090a0e', '#313440', 0.5);
      c.fillStyle = down(c, y, 6, [[0, 'rgba(0,0,0,.8)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(3.4, y + 0.4, 67.2, 6);
      box(c, 2.4, y + 10.4, 69.2, 1.8, 0.4, down(c, y + 10.4, 1.8, [[0, '#d8dbe2'], [1, '#575a66']]));
    }
    carton(c, 5.4, 108.2, 14, 8.4, '#2f5fb8', 'PADS');
    carton(c, 21, 110, 11.4, 6.6, '#e8b414', 'PLUGS');
    at(c, 34.4, 108, 0.36, () => K.intercooler(c, 0, 0, 92, 24, 2));
    core(c, 9, 121.2, 35, 8.4);
    jug(c, 49, 119.4);
    jug(c, 57.4, 119.4);
    carton(c, 65, 122.6, 5.4, 7, '#3a3d48', 'NGK');
    box(c, -4, 130.4, 79.8, 2.8, 0.4, '#0a0b0f');
    // Worktop.
    box(c, -4, 96, 76.6, 4.4, 1, down(c, 96, 4.4, [[0, '#ffffff'], [0.35, '#e2e4ea'], [1, '#989ba7']]), '#5d606c', 0.45);
    c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(-4, 100.4, 78.4, 1.4);
    // Card reader.
    box(c, 59.4, 89.2, 10.2, 7.6, 1.2, down(c, 89.2, 7.6, [[0, '#4d505c'], [1, '#191b22']]), '#0b0c10', 0.4);
    box(c, 61, 90.4, 7, 2.8, 0.4, '#2ee6a0');
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) dot(c, 62.2 + i * 2.3, 94.4 + j * 1.5, 0.5, '#a3a6b2');
    // The till on the return.
    c.beginPath(); c.ellipse(85, 88.6, 6.4, 2, 0, 0, TAU); paint(c, '#23252d', '#0b0c10', 0.4);
    box(c, 83.6, 79, 2.8, 9.6, 0.8, chrome(c, 83.6, 2.8), '#23252d', 0.35);
    poly(c, [[74.4, 64.6], [94.6, 56.4], [95.9, 76.8], [76.2, 85.8]], '#14151c', '#4d505c', 0.6);
  }

  // What is on the till's screen, leaning the way the screen does.
  function till(c, t) {
    c.save();
    c.translate(76.2, 66);
    c.transform(1, -0.41, 0.09, 1, 0, 0);
    box(c, 0, 0, 17.4, 17.4, 0.6, down(c, 0, 17.4, [[0, '#155676'], [1, '#0b293f']]));
    box(c, 0, 0, 17.4, 3.2, 0.6, '#d8262e');
    write(c, 'REDLINE', 8.6, 1.8, 2.7, '#fff');
    for (let i = 0; i < 4; i++) {
      c.fillStyle = 'rgba(186,236,250,.82)'; c.fillRect(1.4, 4.8 + i * 2.3, 6 + ((i * 5) % 4), 0.8);
      c.fillStyle = '#7dffc4'; c.fillRect(12.6, 4.8 + i * 2.3, 3.2, 0.8);
    }
    box(c, 1.4, 13.8, 14.6, 2.6, 0.6, Math.floor(t * 1.6) % 2 ? '#2ee6a0' : '#1fae78');
    poly(c, [[0, 0], [8, 0], [2.6, 17.4], [0, 17.4]], 'rgba(255,255,255,.08)');
    c.restore();
  }

  // ---------- on the floor ----------
  function mat(c, x, w) {
    const bottom = H - 4;
    poly(c, [[x, FLOOR], [x + w, FLOOR], [x + w + 14, bottom], [x - 14, bottom]], down(c, FLOOR, bottom - FLOOR, [[0, '#131419'], [1, '#262830']]), '#07070b', 0.8);
    for (let y = FLOOR + 3, gap = 2.6; y < bottom - 3; y += gap, gap *= 1.09) {
      const k = (y - FLOOR) / (bottom - FLOOR);
      box(c, x + 2.6 - 14 * k, y, w - 5.2 + 28 * k, gap * 0.44, 0.5, '#383b46');
      c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x + 3 - 14 * k, y, w - 6 + 28 * k, 0.3);
    }
  }

  function wood(c, x, y, w, h, base, seed) {
    box(c, x, y, w, h, 0.6, down(c, y, h, [[0, tone(base, 0.18)], [1, tone(base, -0.14)]]), tone(base, -0.62), 0.45);
    const rnd = seeded(seed);
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.lineWidth = 0.25;
    for (let i = 0; i < h * 1.2; i++) {
      const gy = y + rnd() * h;
      c.strokeStyle = rnd() < 0.55 ? 'rgba(72,40,14,.36)' : 'rgba(255,232,194,.24)';
      c.beginPath(); c.moveTo(x, gy); c.bezierCurveTo(x + w * 0.3, gy + (rnd() - 0.5) * 2, x + w * 0.7, gy + (rnd() - 0.5) * 2, x + w, gy + (rnd() - 0.5) * 1.2); c.stroke();
    }
    c.restore();
  }

  // The crate of engine parts.
  function crate(c, x, y) {
    glow(c, x + 28, y + 32, 40, 5, '6,6,12', 0.7);
    poly(c, [[x, y + 4], [x + 6, y - 0.6], [x + 54, y - 0.6], [x + 48, y + 4]], '#4a3218', '#2a1b0b', 0.45);
    // Sticking out of it: a belt on its pulley, the intake runners and a cam cover.
    c.beginPath(); c.ellipse(x + 39, y, 9, 8, 0.2, 0, TAU); c.strokeStyle = '#111218'; c.lineWidth = 2.4; c.stroke();
    dot(c, x + 39, y, 3.4, chrome(c, x + 35.6, 6.8), '#23252d');
    dot(c, x + 39, y, 1, '#23252d');
    for (let i = 0; i < 3; i++) tube(c, `M ${x + 27 + i * 5} ${y + 7} C ${x + 27 + i * 5} ${y - 9} ${x + 40 + i * 2.4} ${y - 10} ${x + 46 + i * 1.6} ${y - 2}`, 3.6, '#c3cad6');
    const red = down(c, y - 10, 13, [[0, '#ff6f78'], [0.4, '#cf1f2c'], [1, '#76090f']]);
    poly(c, [[x + 3, y + 4], [x + 4.6, y - 4], [x + 8, y - 6], [x + 27, y - 10.4], [x + 31, y - 7], [x + 32, y - 1]], red, '#3d0509', 0.5);
    for (let i = 0; i < 2; i++) stroke(c, [[x + 7, y - 2.4 + i * 3], [x + 29, y - 7.2 + i * 3]], 'rgba(255,255,255,.32)', 0.7);
    for (const [bx, by] of [[6.4, -3.6], [28.6, -8.6], [30, -3], [8.6, 1.4]]) dot(c, x + bx, y + by, 0.9, '#d9dce3', '#3d0509');
    dot(c, x + 16, y - 7.2, 2.4, radial(c, x + 15.4, y - 8, 0.4, 3, [[0, '#4d505c'], [1, '#101116']]), '#07080b');
    for (let i = 0; i < 3; i++) wood(c, x, y + 4 + i * 9.4, 48, 9.2, '#c18f54', 41 + i);
    poly(c, [[x + 48, y + 4], [x + 54, y - 0.6], [x + 54, y + 27], [x + 48, y + 32.2]], across(c, x + 48, 6, [[0, '#94693a'], [1, '#6e4b24']]), '#33220f', 0.45);
    for (const bx of [x + 1.6, x + 41.6]) {
      wood(c, bx, y + 4, 4.8, 28.2, '#a87a43', 53);
      for (const ny of [y + 6.6, y + 29.4]) dot(c, bx + 2.4, ny, 0.85, '#8b8f9b', '#23252d');
    }
    write(c, 'ENGINES', x + 24.2, y + 11.4, 8, 'rgba(112,18,18,.88)');
    write(c, 'HANDLE WITH BOOST', x + 24.2, y + 19.4, 3.4, 'rgba(45,25,8,.8)');
  }

  function jerryCan(c, x, y) {
    glow(c, x + 9, y + 23.6, 15, 3.4, '6,6,12', 0.65);
    box(c, x + 11, y - 1, 4.4, 6, 0.9, chrome(c, x + 11, 4.4), '#2a2d35', 0.35);
    box(c, x + 10.4, y - 2.2, 5.6, 2.6, 0.8, down(c, y - 2.2, 2.6, [[0, '#4d505c'], [1, '#101116']]));
    for (const yy of [y + 0.2, y + 2]) stroke(c, [[x + 2.4, yy + 2], [x + 4, yy], [x + 9.4, yy]], '#9c121d', 1.2);
    poly(c, [[x, y + 6.4], [x + 3.4, y + 3.4], [x + 17, y + 3.4], [x + 17, y + 22.6], [x + 16, y + 23.4], [x + 1, y + 23.4], [x, y + 22.6]],
      across(c, x, 17, [[0, '#7c0c15'], [0.22, '#f24a55'], [0.52, '#cc1f2c'], [1, '#67090f']]), '#3d0509', 0.5);
    c.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [[2.6, 7.4, 14.4, 20.6], [14.4, 7.4, 2.6, 20.6]]) {
      stroke(c, [[x + x0 + 0.5, y + y0 + 0.7], [x + x1 + 0.5, y + y1 + 0.7]], 'rgba(0,0,0,.34)', 2);
      stroke(c, [[x + x0, y + y0], [x + x1, y + y1]], 'rgba(255,150,155,.5)', 1.1);
    }
    box(c, x + 3.4, y + 11, 10.2, 5.6, 0.7, '#f4f1e6', '#7c0c15', 0.3);
    write(c, 'FUEL', x + 8.6, y + 13.9, 4.6, '#b3101d');
  }

  // ---------- hanging on the wall ----------
  function clutch(c, x, y) {
    // The pressure plate behind, the paddle disc in front of it.
    dot(c, x - 2.6, y - 2, 12.6, radial(c, x - 7, y - 7, 1, 22, [[0, '#eceff5'], [0.5, '#8d93a2'], [1, '#3b3f4a']]), '#23252d');
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; dot(c, x - 2.6 + Math.cos(a) * 11, y - 2 + Math.sin(a) * 11, 0.85, '#23252d'); }
    const cx = x + 1, cy = y + 1;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      c.beginPath();
      c.arc(cx, cy, 11.6, a + 0.1, a + TAU / 6 - 0.1);
      c.arc(cx, cy, 7.2, a + TAU / 6 - 0.16, a + 0.16, true);
      c.closePath();
      paint(c, radial(c, cx - 4, cy - 4, 1, 18, [[0, '#f4ba78'], [0.6, '#a9662c'], [1, '#57300e']]), '#2c1d10', 0.4);
      for (const r of [0.3, 0.72]) { const b = a + (TAU / 6) * r; dot(c, cx + Math.cos(b) * 9.4, cy + Math.sin(b) * 9.4, 0.6, '#3a2410'); }
    }
    dot(c, cx, cy, 7.4, radial(c, cx - 3, cy - 3, 1, 11, [[0, '#f4f6fa'], [0.55, '#a7acba'], [1, '#474b57']]), '#23252d');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5;
      c.save();
      c.translate(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5);
      c.rotate(a + Math.PI / 2);
      box(c, -1.7, -1, 3.4, 2, 0.9, i % 2 ? '#2f7bff' : '#e0262e', '#23252d', 0.35);
      c.restore();
    }
    dot(c, cx, cy, 3, chrome(c, cx - 3, 6), '#15161c');
    dot(c, cx, cy, 1.5, '#15161c');
  }

  // Headers over a muffler: both ends of an exhaust.
  function pipes(c, x) {
    at(c, x - 13, 7.4, 1, () => ICONS.draw(c, 28, 19, 'headers', 3, '2jz'));
    tube(c, `M ${x - 17} 25.6 C ${x - 17} 30 ${x - 14} 30 ${x - 10} 30`, 2.8, '#aab1bd');
    at(c, x - 11.4, 30, 0.29, () => K.muffler(c, 0, 0, 96, 3, 0));
  }

  // A coilover leaning on its hooks: the spring goes round behind and in front of the body.
  function coilover(c, x, y) {
    c.save();
    c.translate(x, y);
    c.rotate(0.66);
    const top = -12.6, turns = 7, pitch = 2.75;
    const coil = (i, from, to, color) => {
      c.strokeStyle = color; c.lineWidth = 2.1; c.lineCap = 'round';
      c.beginPath(); c.ellipse(0, top + i * pitch, 5.8, 2.3, 0.13, from, to); c.stroke();
    };
    for (let i = 0; i <= turns; i++) coil(i, Math.PI, TAU, '#0d6650');
    box(c, -1.6, -17, 3.2, 15, 0.8, chrome(c, -1.6, 3.2), '#23252d', 0.3);
    box(c, -3.3, -3, 6.6, 19, 1.6, across(c, -3.3, 6.6, [[0, '#0c0d11'], [0.3, '#525664'], [0.6, '#24262f'], [1, '#0a0b0f']]), '#050508', 0.35);
    for (const yy of [8.4, 11]) box(c, -4.6, yy, 9.2, 2, 0.7, across(c, -4.6, 9.2, [[0, '#8a6a16'], [0.35, '#ffe08a'], [1, '#7a5a10']]), '#4a3808', 0.3);
    for (let i = 0; i <= turns; i++) coil(i, 0, Math.PI, i % 2 ? '#27b08b' : '#45d9ae');
    box(c, -6.4, -15.6, 12.8, 2.6, 1, chrome(c, -6.4, 12.8), '#23252d', 0.35);
    for (const ey of [-19, 18.6]) { c.beginPath(); c.arc(0, ey, 3.1, 0, TAU); c.arc(0, ey, 1.3, 0, TAU, true); paint(c, chrome(c, -3.1, 6.2), '#15161c', 0.35); }
    c.restore();
  }

  // Tyres standing in their rack: the race and drag tyres once their pictures are in, plain ones till then.
  function rack(c, x, y) {
    const red = (rx, rw) => across(c, rx, rw, [[0, '#7c0c15'], [0.35, '#f24a55'], [1, '#7c0c15']]);
    for (const px of [x, x + 33]) box(c, px, y, 2.4, 29, 0.8, red(px, 2.4), '#3d0509', 0.35);
    box(c, x, y + 1.2, 35.4, 2, 0.8, down(c, y + 1.2, 2, [[0, '#f24a55'], [1, '#7c0c15']]));
    const race = G.ART.get('tyre-race'), drag = G.ART.get('tyre-drag'), real = race && drag;
    if (real) [race, drag].forEach((img, i) => c.drawImage(img, x + 1.4 + i * 13.4, y + 4.2, 19.2, 19.2));
    for (let i = 0; i < 3 && !real; i++) {
      const tx = x + 3 + i * 10.1;
      box(c, tx, y + 3.4, 9.4, 21, 3.4, across(c, tx, 9.4, [[0, '#08090b'], [0.3, '#3d4049'], [0.6, '#23252c'], [1, '#060709']]), '#030304', 0.45);
      for (const gx of [3.1, 6.3]) stroke(c, [[tx + gx, y + 4.4], [tx + gx, y + 23.4]], '#050607', 0.75);
      for (let gy = y + 5.6; gy < y + 22; gy += 2.3) {
        stroke(c, [[tx + 0.5, gy], [tx + 2.7, gy + 1.2]], '#050607', 0.6);
        stroke(c, [[tx + 8.9, gy], [tx + 6.7, gy + 1.2]], '#050607', 0.6);
        stroke(c, [[tx + 3.6, gy + 0.8], [tx + 5.8, gy + 0.2]], '#050607', 0.45);
      }
    }
    box(c, x, y + 23, 35.4, 3.2, 0.8, down(c, y + 23, 3.2, [[0, '#f24a55'], [0.3, '#c22730'], [1, '#67090f']]), '#3d0509', 0.35);
  }

  // A clock that keeps real time.
  function clock(c, x, y, r) {
    dot(c, x, y, r + 1.4, chrome(c, x - r - 1.4, 2 * r + 2.8), '#2a2d35');
    dot(c, x, y, r, radial(c, x - 2, y - 2, 1, r * 1.5, [[0, '#ffffff'], [1, '#d5d8df']]));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stroke(c, [[x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9]], '#23252d', i % 3 ? 0.3 : 0.6); }
    const now = new Date(), hand = (turn, len, width, color) => { const a = turn * TAU - Math.PI / 2; stroke(c, [[x, y], [x + Math.cos(a) * r * len, y + Math.sin(a) * r * len]], color, width); };
    c.lineCap = 'round';
    hand((now.getHours() % 12) / 12 + now.getMinutes() / 720, 0.48, 1, '#15161c');
    hand(now.getMinutes() / 60, 0.72, 0.7, '#15161c');
    dot(c, x, y, 0.9, '#d8262e');
  }

  function neon(c, x, y) {
    box(c, x, y, 44, 16, 2, down(c, y, 16, [[0, '#181a22'], [1, '#0d0e13']]), '#3a3d48', 0.6);
    c.save();
    c.shadowBlur = 5 * unit(c);
    c.shadowColor = '#22d3ff'; write(c, 'SPEED', x + 22, y + 5.6, 8, '#c6f4ff');
    c.shadowColor = '#ff3b9d'; write(c, 'SHOP', x + 22, y + 12, 6.4, '#ffd0e8');
    c.restore();
  }

  // ---------- the stand ----------
  function sprayCan(c, x, y, color) {
    box(c, x + 3.5, y - 1.8, 2.2, 2.2, 0.5, color, '#23252d', 0.25);
    box(c, x + 2.4, y - 0.2, 4.4, 2.8, 0.8, chrome(c, x + 2.4, 4.4), '#3a3c46', 0.3);
    box(c, x, y + 2.2, 9.2, 14.6, 1.6, across(c, x, 9.2, [[0, '#8a8e99'], [0.3, '#ffffff'], [0.7, '#c9ccd5'], [1, '#6f727e']]), '#3a3c46', 0.35);
    box(c, x + 0.2, y + 6, 8.8, 7.8, 0.4, across(c, x, 9.2, [[0, tone(color, -0.38)], [0.3, tone(color, 0.35)], [1, tone(color, -0.5)]]));
    box(c, x + 1.4, y + 8.6, 6.4, 2.6, 0.3, 'rgba(255,255,255,.9)');
    write(c, 'PAINT', x + 4.6, y + 10, 2.4, '#15161c');
  }

  function pegboard(c, x, y, w, h) {
    box(c, x, y, w, h, 1, down(c, y, h, [[0, '#bfc2cc'], [1, '#dcdee5']]), '#72767f', 0.7);
    c.fillStyle = down(c, y, 6, [[0, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(x + 0.4, y + 0.4, w - 0.8, 6);
    for (let yy = y + 3; yy < y + h - 1; yy += 4)
      for (let xx = x + 3; xx < x + w - 1; xx += 4) {
        dot(c, xx, yy, 0.62, '#585b67');
        c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(xx - 0.45, yy + 0.6, 0.9, 0.35);
      }
  }

  function gauge(c, x, y, r, needle) {
    dot(c, x, y, r + 1.4, radial(c, x - r * 0.5, y - r * 0.6, 0.5, r * 2.2, [[0, '#ffffff'], [0.45, '#b9bdc8'], [1, '#4c505b']]), '#2a2d35');
    dot(c, x, y, r, radial(c, x - 2, y - 2, 1, r * 1.4, [[0, '#2c2f39'], [1, '#0e0f15']]));
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.75 + (i / 10) * 1.5);
      stroke(c, [[x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9]], i > 7 ? '#ff4755' : '#e8eaf0', i % 5 ? 0.3 : 0.6);
    }
    write(c, 'BAR', x, y + r * 0.48, r * 0.42, '#b4bbce');
    const a = Math.PI * (0.75 + needle * 1.5);
    c.lineCap = 'round';
    stroke(c, [[x - Math.cos(a) * r * 0.2, y - Math.sin(a) * r * 0.2], [x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72]], '#ff6a1f', 0.8);
    dot(c, x, y, r * 0.15, '#dfe2e9', '#2a2d35');
    c.beginPath(); c.ellipse(x - r * 0.2, y - r * 0.44, r * 0.56, r * 0.28, -0.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,.15)'; c.fill();
  }

  // A carbon front lip.
  function splitter(c, x, y) {
    c.beginPath();
    c.moveTo(x, y); c.lineTo(x + 8, y - 2.4);
    c.quadraticCurveTo(x + 10, y + 2.6, x + 16, y + 2.8); c.lineTo(x + 48, y + 2.8);
    c.quadraticCurveTo(x + 54, y + 2.6, x + 56, y - 2.4); c.lineTo(x + 64, y);
    c.quadraticCurveTo(x + 63, y + 7.6, x + 54, y + 8.4); c.lineTo(x + 10, y + 8.4);
    c.quadraticCurveTo(x + 1, y + 7.6, x, y);
    c.closePath();
    paint(c, down(c, y - 2, 11, [[0, '#414551'], [1, '#0f1015']]), '#050508', 0.5);
    c.save();
    c.clip();
    c.fillStyle = 'rgba(255,255,255,.1)';
    for (let i = 0; i < 46; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) c.fillRect(x + i * 1.4, y - 2.8 + j * 1.4, 1.4, 1.4);
    c.restore();
    stroke(c, [[x + 16, y + 3.3], [x + 48, y + 3.3]], 'rgba(255,255,255,.4)', 0.4);
    stroke(c, [[x + 9, y + 8.6], [x + 55, y + 8.6]], '#e0262e', 1);
    for (const bx of [x + 6, x + 58]) dot(c, bx, y + 3, 1, '#d9dce3', '#23252d');
  }

  // A bucket seat on its rails.
  function bucket(c, x, y) {
    c.beginPath();
    c.moveTo(x + 7, y);
    c.quadraticCurveTo(x + 12.5, y - 2.6, x + 18, y);
    c.bezierCurveTo(x + 20, y + 4, x + 19.5, y + 8, x + 24, y + 12);
    c.bezierCurveTo(x + 27, y + 18, x + 22, y + 26, x + 22.5, y + 34);
    c.bezierCurveTo(x + 27, y + 40, x + 28, y + 50, x + 24, y + 55);
    c.lineTo(x + 1, y + 55);
    c.bezierCurveTo(x - 3, y + 50, x - 2, y + 40, x + 2.5, y + 34);
    c.bezierCurveTo(x + 3, y + 26, x - 2, y + 18, x + 1, y + 12);
    c.bezierCurveTo(x + 5.5, y + 8, x + 5, y + 4, x + 7, y);
    c.closePath();
    paint(c, across(c, x, 26, [[0, '#0b0c10'], [0.28, '#424653'], [0.55, '#23262f'], [1, '#090a0e']]), '#050508', 0.6);
    c.beginPath();
    c.moveTo(x + 7.6, y + 3); c.lineTo(x + 17.4, y + 3);
    c.bezierCurveTo(x + 18, y + 14, x + 19, y + 30, x + 18.4, y + 42); c.lineTo(x + 6.6, y + 42);
    c.bezierCurveTo(x + 6, y + 30, x + 7, y + 14, x + 7.6, y + 3);
    c.closePath();
    paint(c, down(c, y, 44, [[0, '#343743'], [1, '#1a1c23']]), 'rgba(0,0,0,.65)', 0.5);
    for (let yy = y + 24; yy < y + 41; yy += 3.2) {
      c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(x + 7, yy, 11, 0.6);
      c.fillStyle = 'rgba(255,255,255,.09)'; c.fillRect(x + 7, yy + 0.6, 11, 0.5);
    }
    for (const sx of [x + 7.4, x + 14]) {
      box(c, sx, y + 9, 4, 6, 1.8, '#050508', '#8d93a2', 0.55);
      box(c, sx + 0.8, y + 13.4, 2.4, 29, 0.4, across(c, sx + 0.8, 2.4, [[0, '#8d101b'], [0.4, '#ff4755'], [1, '#8d101b']]));
      box(c, sx + 0.2, y + 29, 3.6, 3.6, 0.7, chrome(c, sx + 0.2, 3.6), '#23252d', 0.35);
    }
    box(c, x + 1.6, y + 42, 22, 8, 3.2, down(c, y + 42, 8, [[0, '#424653'], [1, '#13151b']]), '#050508', 0.5);
    c.setLineDash([1, 0.8]);
    rr(c, x + 3, y + 43.4, 19.2, 5.2, 2.4); c.strokeStyle = '#ff4755'; c.lineWidth = 0.4; c.stroke();
    c.setLineDash([]);
    write(c, 'RACE', x + 12.5, y + 6, 3.6, '#eef0f5');
    for (const rx of [x + 4, x + 18]) box(c, rx, y + 55, 3, 6, 0.5, chrome(c, rx, 3), '#23252d', 0.35);
    box(c, x + 1, y + 60, 23.4, 2.4, 0.6, down(c, y + 60, 2.4, [[0, '#4d505c'], [1, '#191b22']]), '#0b0c10', 0.35);
  }

  function cabinet(c, x) {
    glow(c, x + 52, 153, 70, 7, '6,6,12', 0.6);
    box(c, x, 77, 76, 67, 1.5, across(c, x, 76, [[0, '#f2f3f7'], [0.05, '#e3e5eb'], [1, '#c2c5cf']]), '#3a3c46', 0.6);
    pegboard(c, x + 6, 81, 66, 46);
    box(c, x + 2, 129.6, 72, 1.6, 0.4, down(c, 129.6, 1.6, [[0, '#8b8f9b'], [1, '#c9ccd5']]));
    box(c, x - 3, 74, 108, 4.4, 1, down(c, 74, 4.4, [[0, '#ffffff'], [0.4, '#e2e4ea'], [1, '#8d909c']]), '#4a4d58', 0.45);
    c.fillStyle = down(c, 78.4, 3.4, [[0, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(x, 78.4, 105, 3.4);
    poly(c, [[x - 4, 143], [x + 105, 143], [x + 108, 149], [x - 8, 149]], down(c, 143, 6, [[0, '#f4f5f9'], [1, '#c6c9d2']]), '#777b86', 0.5);
    box(c, x - 8, 149, 116, 4.4, 0.8, down(c, 149, 4.4, [[0, '#989ba7'], [1, '#484b56']]), '#23252d', 0.5);
  }

  // What hangs and lies on the stand.
  function wares(x) {
    const hooks = (c) => {
      for (const [hx, hy] of [[19, 85], [53, 85], [19, 107], [53, 107]]) {
        stroke(c, [[x + hx, hy - 3], [x + hx, hy]], '#8b8f9b', 0.8);
        dot(c, x + hx, hy - 3, 0.9, '#dfe2e9', '#5d606c');
      }
    };
    return [
      hooks,
      (c) => {
        K.turbine(c, x + 26.4, 93.2, 6.2);
        K.compressor(c, x + 18.8, 90.8, 7.9, 2);
        K.turboWheel(c, x + 18.8, 90.8, 7.9, 0.5, false);
      },
      (c) => at(c, x + 44.4, 82.8, 0.4, () => K.airFilter(c, 0, 0, 2)),
      (c) => { for (const [dx, level] of [[13, 2], [27, 1]]) at(c, x + dx, 112.4, 0.24, () => { K.rod(c, 0, 0, 0, 58, level); K.piston(c, 46, level, 1.1); }); },
      (c) => gauge(c, x + 53, 116.4, 8.2, 0.62),
      (c) => splitter(c, x + 7, 131.6),
    ];
  }

  /*
   * Where everything goes for a drawing `w` wide. Each spot is [x, y, width, height]; its name tag
   * hangs from the bottom edge.
   */
  function layout(w) {
    // On the narrowest screens the door and its sign give up room to the two columns of parts.
    const extra = Math.max(0, w - 318), narrow = extra < 30;
    const dx = Math.round(96 + extra * 0.42), dw = narrow ? 50 : 54;
    const standX = w - 108;
    const rx0 = dx + dw + 6, rx1 = standX - 4, cx1 = Math.round(rx0 + (rx1 - rx0) * 0.27), cx2 = Math.round(rx0 + (rx1 - rx0) * 0.78);
    const door = { x: dx, y: 34, w: dw };
    const win = { x: w - 70, y: 10, w: 62, h: 33 };
    const tyres = { x: Math.round((rx0 + rx1) / 2 - 17), y: 87 };
    return {
      door, win, tyres, standX, cx1, cx2,
      sign: { x: dx + dw / 2 - (narrow ? 5 : 0), wide: narrow ? 66 : 74, size: narrow ? 11.5 : 12.5 },
      squeeze: narrow ? 0.9 : 1,
      lamps: [44, Math.round((cx1 + cx2) / 2), standX + 30],
      say: { x: 24, y: 31 },
      spots: {
        ecu: [4, 11, 26, 24], nitrous: [2, 44, 19, 42], mia: [24, 48, 43, 49],
        cooling: [4, 117, 46, 17], fuel: [77, 116, 24, 34], swap: [0, 138, 54, 34],
        drive: [cx1 - 13, 12, 26, 29], exhaust: [cx2 - 14, 12, 30, 29],
        rims: [cx1 - 13, 46, 26, 34], susp: [cx2 - 14, 46, 29, 34],
        tires: [tyres.x - 1, tyres.y - 2, 37, 34],
        paint: [standX + 62, 54, 40, 24],
        boost: [standX + 7, 80, 27, 25], intake: [standX + 38, 80, 30, 25],
        engine: [standX + 7, 107, 27, 23], body: [standX + 5, 130, 68, 17],
        weight: [standX + 75, 80, 30, 66],
      },
    };
  }

  // Everything behind Mia that never moves.
  function backdrop(c, w, build, sheet) {
    const p = layout(w), sx = p.standX;
    slats(c, w, FLOOR, p.lamps);
    ceiling(c, w, p.lamps);
    // Fixed to the wall.
    const wallThings = [
      (g) => windowFrame(g, p.win),
      (g) => door(g, p.door, build),
      (g) => sign(g, p.sign.x, 8.4, 'PART STORE', p.sign.wide, p.sign.size),
      ecuShelf,
      (g) => chart(g, 34, 10.6),
      (g) => towHook(g, 52, 16),
      (g) => at(g, 4.6, 43.4, 0.6, () => K.bottle(g, 0, 0, 22, 70)),
      (g) => about(g, p.cx1, 25, p.squeeze, () => clutch(g, p.cx1, 25)),
      (g) => about(g, p.cx2, 22, p.squeeze, () => pipes(g, p.cx2)),
      (g) => RENDER.wheelIcon(g, p.cx1, 62.6, 13.4, { carId: 'supra', wheel: 4, rim: '#d69a48', parts: {} }),
      (g) => about(g, p.cx2 + 1, 60.6, 0.9, () => coilover(g, p.cx2 + 1, 60.6)),
      (g) => neon(g, sx + 6, 52.6),
    ];
    // Room for a clock only when the wall has it.
    if (p.win.x - 4 - (p.cx2 + 17) > 22) wallThings.push((g) => clock(g, (p.win.x - 4 + p.cx2 + 17) / 2, 25, 8.6));
    cast(c, sheet, wallThings, 3.4, 2.6);
    tiles(c, w, p.lamps);
    mat(c, p.door.x, p.door.w);
    cast(c, sheet, [(g) => rack(g, p.tyres.x, p.tyres.y - 1)], 3.4, 2.6);
    cabinet(c, sx);
    cast(c, sheet, [
      ...wares(sx),
      (g) => bucket(g, sx + 77, 84),
      ...['#1c55c8', '#1fa98b', '#c81f2d'].map((color, i) => (g) => sprayCan(g, sx + 64.5 + i * 12, 57.4, color)),
    ], 2.8, 2.2);
  }

  // The counter and what stands about it, which Mia is behind.
  function foreground(c, sheet) {
    counter(c);
    cast(c, sheet, [(g) => crate(g, 2, 140), (g) => jerryCan(g, 79.6, 120.6)], 3.6, 2);
  }

  // Where Mia's picture stands, in units. Its lower edge is behind the worktop.
  const MIA = { x: 45, top: 52, tall: 48 };

  // She breathes, nods along while she talks and hops at a sale.
  function mia(c, o) {
    const source = G.ART.get('mia');
    if (!source) return;
    const m = c.getTransform();
    const h = Math.round(MIA.tall * m.d), w = Math.round((h * source.width) / source.height);
    const breath = (1 - Math.cos(o.t * 1.65)) / 2;
    const dip = (o.talking ? Math.abs(Math.sin(o.t * 9)) * 0.6 : 0) - (o.happy ? Math.abs(Math.sin(o.t * 7)) * 1.5 : 0);
    const tall = Math.round(h * (1 + breath * 0.012));
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(G.ART.fitted('mia', w, h), Math.round(m.a * MIA.x + m.e - w / 2), Math.round(m.d * (MIA.top + MIA.tall + dip) + m.f) - tall, w, tall);
    c.restore();
  }

  // Backs a canvas with real screen pixels and leaves its context drawing in units.
  function fit(canvas, tall) {
    const k = Math.min(3, (window.devicePixelRatio || 1) * ((G.UI && G.UI.scale) || 1));
    const cw = Math.max(2, canvas.clientWidth), ch = Math.max(2, canvas.clientHeight);
    const w = Math.round(cw / 2), h = tall || Math.round(ch / 2);
    canvas.width = Math.round(cw * k);
    canvas.height = Math.round(ch * k);
    const c = canvas.getContext('2d');
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    return { c, w, h };
  }

  // The two still layers are kept for as long as the screen and the car outside stay the same.
  let kept = null;
  function layers(c, w, build) {
    const { width, height } = c.canvas;
    const key = [width, height, w, !!G.ART.get('tyre-drag'), build && JSON.stringify([build.carId, RENDER.lookOf(build)])].join();
    const fonts = !document.fonts || document.fonts.status === 'loaded';
    if (kept && kept.key === key && (kept.fonts || !fonts)) return kept;
    const sheet = RENDER.canvas(width, height);
    const make = (fn) => {
      const cv = RENDER.canvas(width, height), g = cv.getContext('2d');
      g.setTransform(c.getTransform());
      fn(g);
      return cv;
    };
    kept = { key, fonts, back: make((g) => backdrop(g, w, build, sheet)), front: make((g) => foreground(g, sheet)) };
    sheet.width = sheet.height = 0;
    return kept;
  }

  /*
   * Runs the shop floor on a canvas as wide as the element. `state()` says what Mia is doing.
   * Returns a stop.
   */
  function play(canvas, build, state) {
    let raf = 0, last = 0;
    const { c, w } = fit(canvas, H), p = layout(w);
    const whole = (image) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(image, 0, 0); c.restore(); };
    const start = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 66) return;
      last = now;
      const o = Object.assign({ t: (now - start) / 1000 }, state());
      // The signs are lettered in the game's own face: if it arrives late the layers are painted again.
      const still = layers(c, w, build);
      whole(still.back);
      passing(c, p.win, o.t);
      panes(c, p.win);
      glow(c, p.door.x + 25, 152, 21, 4.8, '6,6,12', 0.6);
      // As tall as Mia: their heads are level.
      HERO.draw(c, p.door.x + 25, 154, 104, o.t);
      mia(c, o);
      whole(still.front);
      till(c, o.t);
    };
    frame(start);
    return () => cancelAnimationFrame(raf);
  }

  // The engine wall: the same slats and floor, with its own sign.
  function wall(canvas) {
    const { c, w, h } = fit(canvas);
    const lamps = [w * 0.17, w * 0.83];
    slats(c, w, h - 7, lamps);
    ceiling(c, w, lamps);
    box(c, -2, h - 7, w + 4, 8, 0, down(c, h - 7, 7, [[0, '#8a8d98'], [0.2, '#5a5d68'], [1, '#32343d']]), '#1a1b22', 0.4);
    sign(c, w / 2, 1.6, 'ENGINE WALL', 92, 12.5);
  }

  G.SHOPSCENE = { H, layout, play, wall };
})(window.G);
