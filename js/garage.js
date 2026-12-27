/*
 * The garage: a lit workshop with the current car in it. Fixtures in the room are the menu;
 * `spots(W)` says where they are so the UI can lay buttons over them.
 */
(function (G) {
  'use strict';
  const { RENDER } = G;
  const { canvas, linear, radial } = RENDER;
  const WALL = 228, TAU = Math.PI * 2;

  // Fixtures hang off the left edge, the middle or the right edge, so any phone width works.
  function spots(W) {
    const mid = W / 2;
    // On a narrow phone the dealer sign reaches under the neon, so the shop's label moves above it.
    const tight = W < 740;
    return {
      race: { x: 14, y: 76, w: 156, h: 66, label: 'Race', go: 'race' },
      shop: { x: mid - 78, y: tight ? 24 : 40, w: 120, h: 61, label: 'Parts shop', go: 'shop', top: tight },
      engine: { x: 34, y: 172, w: 128, h: 92, label: 'Engine room', go: 'bench', top: true },
      dealer: { x: Math.max(186, mid - 186), y: 74, w: 122, h: 78, label: 'Dealer', go: 'dealer' },
      style: { x: Math.min(W - 328, mid + 62), y: 80, w: 112, h: 90, label: 'Style', go: 'paint' },
      tune: { x: W - 206, y: 142, w: 98, h: 108, label: 'Tuning', go: 'tune', top: true },
      dyno: { x: W - 100, y: 66, w: 92, h: 162, label: 'Dyno', go: 'dyno' },
    };
  }

  let speckle = null;
  function grain(c, x, y, w, h, alpha) {
    if (!speckle) {
      speckle = canvas(128, 128);
      const s = speckle.getContext('2d');
      for (let i = 0; i < 1500; i++) {
        s.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.6)';
        s.fillRect(Math.random() * 128, Math.random() * 128, Math.random() * 2 + 0.4, Math.random() * 1.6 + 0.4);
      }
    }
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = c.createPattern(speckle, 'repeat');
    c.fillRect(x, y, w, h);
    c.restore();
  }

  const box = (c, x, y, w, h, style, edge) => {
    c.fillStyle = style; c.fillRect(x, y, w, h);
    if (edge) { c.strokeStyle = edge; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  };
  const shadowUnder = (c, x, y, rx, ry, a) => {
    c.save(); c.translate(x, y); c.scale(rx, ry);
    c.fillStyle = radial(c, 0, 0, 0, 1, [[0, `rgba(0,0,0,${a})`], [1, 'rgba(0,0,0,0)']]);
    c.fillRect(-1, -1, 2, 2); c.restore();
  };
  const text = (c, t, x, y, size, color, align) => {
    c.font = `800 ${size}px "Saira Condensed", sans-serif`;
    c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(t, x, y);
  };

  function walls(c, W, H, k) {
    // Block wall.
    box(c, 0, 0, W, WALL, linear(c, 0, 0, 0, WALL, [[0, '#14171f'], [0.35, '#343b4b'], [1, '#232834']]));
    c.strokeStyle = 'rgba(0,0,0,.34)'; c.lineWidth = 1.2;
    for (let row = 0, y = 46; y < WALL; row++, y += 20) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
      for (let x = (row % 2) * 24; x < W; x += 48) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 20); c.stroke(); }
    }
    grain(c, 0, 40, W, WALL - 40, 0.16);
    box(c, 0, WALL - 34, W, 34, 'rgba(10,12,18,.55)');
    box(c, 0, WALL - 35, W, 2, '#b3121d');

    // Steel truss and lamps.
    box(c, 0, 0, W, 26, '#0d0f15');
    c.strokeStyle = '#2b303d'; c.lineWidth = 3;
    c.beginPath();
    for (let x = -20; x < W + 40; x += 40) { c.moveTo(x, 26); c.lineTo(x + 20, 4); c.lineTo(x + 40, 26); }
    c.stroke();
    box(c, 0, 24, W, 4, '#3a4050'); box(c, 0, 2, W, 3, '#3a4050');
    for (const fx of [0.2, 0.5, 0.8]) {
      const x = W * fx;
      box(c, x - 46, 30, 92, 9, '#1a1d26', '#4a5162');
      c.save(); c.shadowColor = '#cfe2ff'; c.shadowBlur = 18 * k; box(c, x - 42, 37, 84, 3.4, '#f2f8ff'); c.restore();
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = linear(c, 0, 40, 0, WALL, [[0, 'rgba(170,200,255,.17)'], [1, 'rgba(170,200,255,0)']]);
      c.beginPath(); c.moveTo(x - 42, 40); c.lineTo(x + 42, 40); c.lineTo(x + 124, WALL); c.lineTo(x - 124, WALL); c.fill();
      c.restore();
    }
  }

  function floor(c, W, H) {
    box(c, 0, WALL, W, H - WALL, linear(c, 0, WALL, 0, H, [[0, '#3b414e'], [0.4, '#2a2f3a'], [1, '#13151c']]));
    grain(c, 0, WALL, W, H - WALL, 0.2);
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1;
    for (let i = -7; i <= 7; i++) { c.beginPath(); c.moveTo(W / 2 + i * 74, WALL); c.lineTo(W / 2 + i * 190, H); c.stroke(); }
    // Painted bay.
    c.strokeStyle = 'rgba(232,180,0,.75)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(W * 0.2, WALL + 16); c.lineTo(W * 0.72, WALL + 16); c.lineTo(W * 0.8, H - 14); c.lineTo(W * 0.11, H - 14); c.closePath(); c.stroke();
    // Gloss: the lamps reflected in sealed concrete.
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const fx of [0.2, 0.5, 0.8]) {
      c.save(); c.translate(W * fx, WALL + 42); c.scale(1, 0.22);
      c.fillStyle = radial(c, 0, 0, 0, 120, [[0, 'rgba(190,215,255,.2)'], [1, 'rgba(190,215,255,0)']]);
      c.fillRect(-130, -130, 260, 260); c.restore();
    }
    c.restore();
  }

  // Roll-up door, half open onto the street at night.
  function door(c, s, k) {
    const { x, w } = s, top = 56;
    box(c, x - 6, top - 6, w + 12, WALL - top + 6, '#171a22', '#4a5162');
    const open = 74;
    box(c, x, WALL - open, w, open, linear(c, 0, WALL - open, 0, WALL, [[0, '#0b1230'], [0.6, '#3a2a52'], [1, '#141018']]));
    for (let i = 0; i < 9; i++) {
      const bw = 12 + ((i * 7) % 9), bh = 14 + ((i * 23) % 34), bx = x + i * (w / 9);
      box(c, bx, WALL - 22 - bh, bw, bh + 4, '#0a0c16');
      for (let j = 0; j < bh - 6; j += 7) if ((i + j) % 3) box(c, bx + 3, WALL - 20 - bh + j, 2.4, 2.4, j % 2 ? '#ffd27a' : '#8fd4ff');
    }
    box(c, x, WALL - 22, w, 22, '#15161c');
    box(c, x, WALL - 11, w, 1.6, '#e8b400');
    for (let y = top; y < WALL - open; y += 11) {
      box(c, x, y, w, 10, linear(c, 0, y, 0, y + 10, [[0, '#8a93a6'], [0.35, '#59616f'], [1, '#30353f']]));
    }
    box(c, x, WALL - open - 3, w, 5, '#c3cad6');
    hazard(c, x, WALL - open + 2, w, 4);
    c.save(); c.shadowColor = '#2ee6a0'; c.shadowBlur = 10 * k; box(c, x + w - 14, top + 4, 7, 7, '#2ee6a0'); c.restore();
  }

  function hazard(c, x, y, w, h) {
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    box(c, x, y, w, h, '#e8b400');
    c.fillStyle = '#15161a';
    for (let i = x - h; i < x + w + h; i += 9) { c.beginPath(); c.moveTo(i, y + h); c.lineTo(i + h, y); c.lineTo(i + h + 4.5, y); c.lineTo(i + 4.5, y + h); c.fill(); }
    c.restore();
  }

  function neon(c, W, k) {
    const x = W / 2 - 18, y = 62;
    c.save();
    c.font = 'italic 800 31px "Saira Condensed", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = '#ff2e45'; c.shadowBlur = 20 * k;
    c.fillStyle = '#ffd9de'; c.fillText('REDLINE', x, y);
    c.fillText('REDLINE', x, y);
    c.shadowColor = '#37c8ff';
    box(c, x - 54, y + 17, 108, 2.4, '#d6f4ff');
    c.restore();
  }

  function pegboard(c, x, y) {
    box(c, x, y, 112, 70, '#4a3f33', '#201a14');
    c.fillStyle = 'rgba(0,0,0,.42)';
    for (let i = x + 6; i < x + 108; i += 8) for (let j = y + 6; j < y + 66; j += 8) c.fillRect(i, j, 1.6, 1.6);
    c.lineCap = 'round';
    const tool = (path, width, color) => {
      c.save(); c.translate(1.5, 2); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = width; c.stroke(path); c.restore();
      c.strokeStyle = color || '#c3cad6'; c.lineWidth = width; c.stroke(path);
    };
    for (let i = 0; i < 6; i++) {
      const wx = x + 11 + i * 9, len = 46 - i * 5;
      tool(new Path2D(`M ${wx} ${y + 12} L ${wx} ${y + 12 + len}`), 3);
      tool(new Path2D(`M ${wx - 3} ${y + 7} Q ${wx - 4} ${y + 13} ${wx} ${y + 13} Q ${wx + 4} ${y + 13} ${wx + 3} ${y + 7}`), 2.4);
    }
    tool(new Path2D(`M ${x + 76} ${y + 14} L ${x + 76} ${y + 52}`), 4.4, '#8a5a34');
    tool(new Path2D(`M ${x + 68} ${y + 13} L ${x + 86} ${y + 13}`), 8, '#8d95a5');
    tool(new Path2D(`M ${x + 96} ${y + 16} L ${x + 96} ${y + 40}`), 5, '#b3121d');
    tool(new Path2D(`M ${x + 96} ${y + 40} L ${x + 96} ${y + 56}`), 2.4);
  }

  // Wall screen showing the dealer's stock.
  function screen(c, s, k) {
    const { x, y, w, h } = s;
    box(c, x + w / 2 - 6, y - 8, 12, 9, '#0d0f15');
    box(c, x, y, w, h, '#07080c', '#5b6478');
    c.save(); c.shadowColor = '#2f7bff'; c.shadowBlur = 14 * k;
    box(c, x + 4, y + 4, w - 8, h - 8, linear(c, x, y, x + w, y + h, [[0, '#10275c'], [1, '#0a1430']]));
    c.restore();
    text(c, 'CARS FOR SALE', x + w / 2, y + 14, 11, '#fff');
    for (let i = 0; i < 3; i++) {
      const cx = x + 10 + i * ((w - 20) / 3), cw = (w - 20) / 3 - 4;
      box(c, cx, y + 23, cw, h - 34, 'rgba(255,255,255,.1)');
      const cy = y + 23 + (h - 34) * 0.56;
      c.fillStyle = ['#ff2e45', '#ffc53d', '#2ee6a0'][i];
      c.beginPath();
      c.moveTo(cx + 3, cy + 6); c.quadraticCurveTo(cx + 4, cy - 1, cx + cw * 0.3, cy - 2); c.quadraticCurveTo(cx + cw * 0.5, cy - 10, cx + cw * 0.72, cy - 2); c.quadraticCurveTo(cx + cw - 2, cy, cx + cw - 3, cy + 6);
      c.fill();
      for (const wx of [0.24, 0.76]) { c.beginPath(); c.arc(cx + cw * wx, cy + 6, 3.4, 0, TAU); c.fillStyle = '#05060a'; c.fill(); }
      box(c, cx + 5, y + h - 17, cw - 10, 2.4, '#2ee6a0');
    }
  }

  // Wheel rack and paint cans.
  function rack(c, s, build) {
    const { x, y, w, h } = s;
    for (const sx of [x + 4, x + w - 7]) box(c, sx, y, 3.4, WALL - y, '#8d95a5');
    for (const sy of [y + 40, y + 84]) box(c, x, sy, w, 4, linear(c, 0, sy, 0, sy + 4, [[0, '#c3cad6'], [1, '#4c525e']]));
    for (let i = 0; i < 3; i++) {
      const wx = x + 22 + i * ((w - 44) / 2);
      c.beginPath(); c.arc(wx, y + 22, 18, 0, TAU); c.fillStyle = '#0a0b0e'; c.fill();
      RENDER.wheelIcon(c, wx, y + 22, 17, Object.assign({}, build, { wheel: [0, 2, 9][i], rim: ['#d0d4dc', '#c9a13b', '#2a2c33'][i] }));
    }
    ['#e01010', '#1c50c8', '#f2c200', '#10a060', '#f4f4ee'].forEach((col, i) => {
      const px = x + 9 + i * ((w - 18) / 5);
      box(c, px, y + 62, 14, 22, linear(c, px, 0, px + 14, 0, [[0, '#4c525e'], [0.3, '#eef2f9'], [1, '#6b7280']]), '#111');
      box(c, px, y + 68, 14, 10, col);
      box(c, px + 2, y + 58, 10, 4, '#c3cad6');
    });
  }

  function toolChest(c, s, k) {
    const { x, w } = s, top = 176;
    shadowUnder(c, x + w / 2, 254, w * 0.7, 9, 0.7);
    box(c, x + 3, top, w - 6, 70, linear(c, x, 0, x + w, 0, [[0, '#8c0c18'], [0.3, '#e0262e'], [1, '#7a0a14']]), '#2c0307');
    for (let i = 0; i < 4; i++) {
      const dy = top + 6 + i * 15.5;
      box(c, x + 8, dy, w - 16, 13, 'rgba(0,0,0,.14)', 'rgba(0,0,0,.45)');
      box(c, x + 14, dy + 3, w - 28, 2.8, linear(c, 0, dy + 3, 0, dy + 6, [[0, '#fff'], [1, '#7d8596']]));
    }
    box(c, x, top - 6, w, 7, '#1b1d25', '#5b6478');
    for (const wx of [x + 14, x + w - 14]) { c.beginPath(); c.arc(wx, top + 75, 5.6, 0, TAU); c.fillStyle = '#0a0b0f'; c.fill(); c.beginPath(); c.arc(wx, top + 75, 2, 0, TAU); c.fillStyle = '#8d95a5'; c.fill(); }
    // Tuning laptop with a fuel map on it.
    box(c, x + 16, top - 40, w - 32, 33, '#1a1d25', '#5b6478');
    c.save(); c.shadowColor = '#2ee6a0'; c.shadowBlur = 8 * k; box(c, x + 19, top - 37, w - 38, 27, '#06140f'); c.restore();
    const cols = ['#1746a8', '#1b8f6a', '#2ee6a0', '#e8c000', '#ff7a1f', '#e0262e'];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) box(c, x + 21 + i * ((w - 43) / 9), top - 34 + j * 5.6, (w - 43) / 9 - 1.2, 4.4, cols[Math.min(5, Math.floor((i + (3 - j)) / 2))]);
    box(c, x + 10, top - 8, w - 20, 3, '#8d95a5');
  }

  // The door through to the dyno cell, with a window onto the rollers.
  function dynoDoor(c, s, k) {
    const { x, w } = s, top = 60;
    box(c, x - 4, top - 4, w + 8, WALL - top + 4, '#11131a', '#5b6478');
    box(c, x, top, w, WALL - top, linear(c, x, 0, x + w, 0, [[0, '#2a3040'], [0.5, '#3b4356'], [1, '#232834']]));
    box(c, x + 10, top + 32, w - 20, 56, '#05070d', '#8d95a5');
    c.save(); c.beginPath(); c.rect(x + 11, top + 33, w - 22, 54); c.clip();
    c.strokeStyle = '#ff2e45'; c.lineWidth = 1.6; c.shadowColor = '#ff2e45'; c.shadowBlur = 6 * k;
    c.beginPath(); c.moveTo(x + 13, top + 76); c.bezierCurveTo(x + 36, top + 74, x + 40, top + 42, x + w - 14, top + 44); c.stroke();
    c.strokeStyle = '#ffb020'; c.shadowColor = '#ffb020';
    c.beginPath(); c.moveTo(x + 13, top + 66); c.bezierCurveTo(x + 32, top + 46, x + 56, top + 48, x + w - 14, top + 64); c.stroke();
    c.restore();
    for (const rx of [x + 30, x + w - 30]) { c.beginPath(); c.arc(rx, top + 90, 8, Math.PI, 0); c.fillStyle = '#8d95a5'; c.fill(); }
    hazard(c, x, WALL - 16, w, 9);
    box(c, x + 8, top + 100, 8, 22, '#c3cad6', '#111');
    box(c, x + 16, top + 8, w - 32, 17, '#e8b400', '#111');
    text(c, 'DYNO CELL', x + w / 2, top + 17, 11.5, '#15161a');
    c.save(); c.shadowColor = '#ff2e45'; c.shadowBlur = 12 * k; c.beginPath(); c.arc(x + w / 2, top - 14, 5, 0, TAU); c.fillStyle = '#ff2e45'; c.fill(); c.restore();
  }

  // The current engine's twin on a stand.
  function engineStand(c, s, build) {
    const { x, w } = s;
    shadowUnder(c, x + w / 2, 268, w * 0.62, 10, 0.75);
    const red = linear(c, x, 0, x + w, 0, [[0, '#7a0a14'], [0.4, '#d8262e'], [1, '#7a0a14']]);
    box(c, x + w / 2 - 5, 232, 10, 30, red, '#2c0307');
    box(c, x + 14, 258, w - 28, 7, red, '#2c0307');
    box(c, x + 22, 232, w - 44, 6, red, '#2c0307');
    for (const wx of [x + 18, x + w - 18]) { c.beginPath(); c.arc(wx, 267, 5, 0, TAU); c.fillStyle = '#08090c'; c.fill(); }
    G.ENGINEVIEW.still(c, x + 2, 160, w - 4, 80, build, true);
  }

  function extinguisher(c, x) {
    box(c, x, 186, 15, 38, linear(c, x, 0, x + 15, 0, [[0, '#8c0c18'], [0.35, '#ff4a52'], [1, '#7a0a14']]), '#2c0307');
    box(c, x + 4, 179, 7, 8, '#1a1d25');
    box(c, x + 2, 196, 11, 9, '#eef2f9');
  }

  /* Everything behind the car. */
  function backdrop(c, W, H, k, build) {
    const at = spots(W);
    walls(c, W, H, k);
    door(c, at.race, k);
    neon(c, W, k);
    if (at.style.x - (at.dealer.x + at.dealer.w) > 118) pegboard(c, (at.dealer.x + at.dealer.w + at.style.x) / 2 - 56, 100);
    screen(c, at.dealer, k);
    floor(c, W, H);
    rack(c, at.style, build);
    dynoDoor(c, at.dyno, k);
    extinguisher(c, at.dyno.x - 24);
    toolChest(c, at.tune, k);
    engineStand(c, at.engine, build);
  }

  function draw(cv, build, o) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const k = o.dpr;
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    backdrop(c, w, h, k, build);

    const geo = G.GEO[build.carId];
    const s = Math.min(Math.min(440, w * 0.55) / (geo.L + 20), 118 / (geo.H + 8));
    const ground = h - 42;
    const place = { x: w * 0.49 - (geo.L * s) / 2, ground, s, spin: 0.3 };
    const off = canvas(cv.width, cv.height);
    const oc = off.getContext('2d');
    oc.setTransform(k, 0, 0, k, 0, 0);
    RENDER.drawCar(oc, build, Object.assign({ shadow: false }, place));
    c.save();
    c.globalAlpha = 0.22;
    c.translate(0, ground * 2 + 1);
    c.scale(1, -1);
    c.drawImage(off, 0, 0, w, h);
    c.restore();
    c.fillStyle = linear(c, 0, ground + 4, 0, h, [[0, 'rgba(24,27,35,0)'], [1, 'rgba(18,20,27,.92)']]);
    c.fillRect(0, ground + 4, w, h - ground);
    RENDER.drawCar(c, build, place);
    // Soft corners.
    c.fillStyle = radial(c, w / 2, h * 0.55, h * 0.5, w * 0.66, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.45)']]);
    c.fillRect(0, 0, w, h);
  }

  G.GARAGE = { draw, spots };
})(window.G);
