/*
 * Bolt-on body parts and the ten themed kits. Parts are drawn in the car's own coordinates (cm, y up)
 * and find their place from its silhouette, wheel arches, glass and deck, so each one fits every car.
 */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2;
  const list = (rows) => rows.map(([name, price]) => ({ name, price }));
  const THEMES = [['Stock', 0], ['Sport', 900], ['GT Race', 2400], ['Time Attack', 2800], ['Drift', 1900], ['Rally', 2100], ['Muscle', 1700], ['VIP', 2200], ['JDM Aero', 1800], ['Drag', 1600], ['Cyber', 3200]];

  // Index 0 of each is the car as it left the factory.
  const NAMES = {
    front: list(THEMES),
    rear: list(THEMES),
    lip: list([['Off', 0], ['Black', 600], ['Carbon', 1100], ['Painted', 700], ['Red Edge', 800], ['Chin', 650], ['Long + Rods', 1400], ['Two Tier', 1200], ['Endplates', 1300], ['Accent', 750], ['LED', 1500]]),
    diffuser: list([['Off', 0], ['Four Fin', 900], ['Carbon Six', 1500], ['GT Long', 2600], ['Twin Plane', 1200], ['Rain Light', 1800], ['Painted', 1000], ['Red Fins', 1100], ['Tunnel', 1700], ['Double Deck', 2200], ['Chrome', 1300]]),
    hood: list([['Stock', 0], ['Vented', 700], ['Scoop', 900], ['Carbon', 1400], ['Cowl', 1100], ['Shaker', 2000], ['NACA Ducts', 1000], ['Extractor', 1600], ['Blower', 2400], ['Rally Scoop', 1300], ['Black-out', 900]]),
    roof: list([['Stock', 0], ['Carbon', 1600], ['Black', 600], ['Sunroof', 900], ['Scoop', 800], ['Vortex Fins', 500], ['Roof Spoiler', 900], ['Rack', 400], ['Cargo Box', 700], ['Light Bar', 850], ['Surfboard', 450]]),
    tips: list([['Stock', 0], ['Single', 300], ['Dual', 500], ['Quad', 900], ['Cannon', 700], ['Slash Cut', 550], ['Titanium', 1400], ['Square', 800], ['Center Dual', 900], ['Side Exit', 1200], ['Hood Stacks', 2000]]),
  };
  // Spoilers and rims carry on from the ones the renderer already had.
  const WINGS = [[6, 'Drag Wing', 1900], [7, 'Double GT', 4200], [8, 'Whale Tail', 1500], [9, 'Attack', 3800], [10, 'Touring', 2100], [11, 'Arch', 1700], [12, 'V-Wing', 2600]];
  const RIMS = [[14, 'Twin Blade', 1600], [15, 'Swirl', 2100], [16, 'Honeycomb', 1900], [17, 'Tri Spoke', 1700], [18, 'Split Y', 2300], [19, 'Concave', 2800], [20, 'Cross Lace', 2400], [21, 'Star', 1400], [22, 'Beadlock', 2000], [23, 'Monoblock', 3200]];

  // Everything a kit can change, as the factory left it.
  const STOCK = { front: 0, rear: 0, lip: 0, diffuser: 0, hood: 0, roof: 0, wing: -1, tips: 0, skirt: false, widebody: false, carbon: false, ride: 0, wheel: -1 };
  const kit = (name, look) => ({ name, look: Object.assign({}, STOCK, look) });
  const KITS = [
    kit('Street', { front: 1, rear: 1, lip: 1, diffuser: 1, hood: 1, wing: 4, tips: 2, skirt: true, ride: 1, wheel: 0 }),
    kit('GT Race', { front: 2, rear: 2, lip: 8, diffuser: 3, hood: 7, roof: 1, wing: 3, tips: 3, skirt: true, carbon: true, ride: 2, wheel: 23 }),
    kit('Time Attack', { front: 3, rear: 3, lip: 6, diffuser: 9, hood: 3, roof: 5, wing: 9, tips: 6, skirt: true, widebody: true, carbon: true, ride: 2, wheel: 10 }),
    kit('Drift', { front: 4, rear: 4, lip: 5, diffuser: 4, hood: 4, roof: 6, wing: 8, tips: 4, skirt: true, widebody: true, ride: 2, wheel: 4 }),
    kit('Rally', { front: 5, rear: 5, lip: 3, diffuser: 2, hood: 9, roof: 4, wing: 10, tips: 5, skirt: true, wheel: 2 }),
    kit('Muscle', { front: 6, rear: 6, lip: 5, diffuser: 6, hood: 5, roof: 2, wing: 4, tips: 7, ride: 1, wheel: 12 }),
    kit('VIP', { front: 7, rear: 7, lip: 3, diffuser: 10, roof: 3, wing: 1, tips: 7, skirt: true, ride: 3, wheel: 19 }),
    kit('JDM', { front: 8, rear: 8, lip: 7, diffuser: 7, hood: 6, roof: 6, wing: 12, tips: 8, skirt: true, ride: 2, wheel: 18 }),
    kit('Drag', { front: 9, rear: 9, diffuser: 5, hood: 8, wing: 6, tips: 10, ride: 1, wheel: 22 }),
    kit('Cyber', { front: 10, rear: 10, lip: 10, diffuser: 8, hood: 10, roof: 9, wing: 11, tips: 9, skirt: true, widebody: true, ride: 2, wheel: 16 }),
  ];

  // ---------- where things go ----------
  let probe = null;
  // The height of the top of the body at x, read from the silhouette once per car.
  function profile(geo, s) {
    if (geo.profile) return geo.profile;
    probe = probe || document.createElement('canvas').getContext('2d');
    const ys = [];
    for (let x = 0; x <= geo.L; x++) {
      const arch = Math.abs(x - s.front) < s.ar + 1 || Math.abs(x - s.rear) < s.ar + 1;
      let lo = arch ? geo.r + s.ar + 1 : geo.sill + 9, hi = geo.H + 14;
      if (!probe.isPointInPath(s.body, x, lo)) { ys.push(NaN); continue; }
      for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2; if (probe.isPointInPath(s.body, x, mid)) lo = mid; else hi = mid; }
      ys.push(lo);
    }
    // Columns that miss (the very ends) take the nearest one that hit.
    for (let x = 1; x < ys.length; x++) if (Number.isNaN(ys[x])) ys[x] = ys[x - 1];
    for (let x = ys.length - 2; x >= 0; x--) if (Number.isNaN(ys[x])) ys[x] = ys[x + 1];
    geo.profile = ys;
    return ys;
  }

  function anchors(geo, s) {
    if (geo.anchors) return geo.anchors;
    const ys = profile(geo, s);
    const top = (x) => ys[Math.max(0, Math.min(ys.length - 1, Math.round(x)))];
    // An open car has no roof to find: its profile says where roof and bonnet parts go instead.
    const over = geo.roofSpan ? ys.slice(geo.roofSpan[0], geo.roofSpan[1] + 1) : ys;
    const peak = Math.max(...over);
    const roof = geo.roofSpan || ys.map((y, x) => [x, y]).filter(([, y]) => y > peak - 7).map(([x]) => x);
    const glassX = geo.glass.join(' ').match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0);
    const wind = Math.max(...glassX);
    geo.anchors = {
      top, peak, roofA: roof[0], roofB: roof[roof.length - 1],
      // The bonnet runs from the foot of the screen to just short of the headlamps.
      hoodA: geo.hoodSpan ? geo.hoodSpan[0] : wind + 6, hoodB: geo.hoodSpan ? geo.hoodSpan[1] : Math.max(wind + 40, geo.L - 34),
    };
    return geo.anchors;
  }

  // The piece of the car a close-up of each kind of part should show: [x0, x1, y0, y1] in cm.
  function frame(geo, s, key, v) {
    const sill = geo.sill, a = anchors(geo, s), [dx, dy] = geo.deck;
    if (key === 'front') return [geo.L - 124, geo.L + 26, sill - 16, sill + 50];
    if (key === 'lip') return [geo.L - 98, geo.L + 32, sill - 20, sill + 30];
    if (key === 'rear') return [-24, 104, sill - 16, sill + 52];
    if (key === 'diffuser') return [-20, 84, sill - 20, sill + 28];
    if (key === 'tips') {
      if (v === 9) return [s.rear + s.ar - 14, s.rear + s.ar + 82, sill - 18, sill + 30];
      if (v === 10) { const x = a.hoodA + 14; return [x - 36, x + 46, a.top(x) - 14, a.top(x) + 36]; }
      return [-28, 58, sill - 12, sill + 30];
    }
    if (key === 'wing') return [dx - 56, dx + 96, dy - 34, dy + 60];
    if (key === 'hood') return [a.hoodA - 32, a.hoodB + 8, a.top(a.hoodA) - 30, a.top(a.hoodA) + 32];
    return [a.roofA - 36, a.roofB + 34, a.peak - 26, a.peak + 36];
  }

  // ---------- shared materials ----------
  // k: { ctx, geo, s, look, tone, linear, radial, weave, mesh, fill, stroke, P, dot }
  const poly = (k, pts, style, line) => {
    const c = k.ctx;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = style;
    c.fill();
    if (line !== false) { c.strokeStyle = line || 'rgba(0,0,0,.6)'; c.lineWidth = 0.9; c.stroke(); }
  };
  const solid = (k, d, style, line) => {
    const p = k.P(d);
    k.fill(k.ctx, p, style);
    if (line !== false) k.stroke(k.ctx, p, line || 'rgba(0,0,0,.6)', 0.9);
  };
  const painted = (k, y0, y1) => k.linear(k.ctx, 0, y1, 0, y0, [[0, k.tone(k.look.paint, 0.42)], [0.35, k.look.paint], [1, k.tone(k.look.paint, -0.55)]]);
  const black = (k, y0, y1) => k.linear(k.ctx, 0, y1, 0, y0, [[0, '#3a3e49'], [0.35, '#191a20'], [1, '#08090b']]);
  const chrome = (k, y0, y1) => k.linear(k.ctx, 0, y1, 0, y0, [[0, '#ffffff'], [0.38, '#8b93a4'], [0.62, '#eef2fa'], [1, '#4c525f']]);
  const bar = (k, x, y, w, h, style) => { k.ctx.fillStyle = style; k.ctx.fillRect(x, y, w, h); };
  const rod = (k, x0, y0, x1, y1, color, w) => {
    const c = k.ctx;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = color; c.lineWidth = w || 1.1; c.stroke();
  };
  const glow = (k, x0, y0, x1, y1, color) => {
    const c = k.ctx;
    c.save();
    c.shadowColor = color; c.shadowBlur = 8;
    rod(k, x0, y0, x1, y1, color, 1.8);
    c.restore();
    rod(k, x0, y0, x1, y1, '#ffffff', 0.5);
  };

  // Draws inside the car's outline, plus whatever hangs under it. `under` is the polygon below the body.
  function onBody(k, under, draw) {
    const { ctx, s } = k;
    ctx.save(); ctx.clip(s.body); draw(); ctx.restore();
    const low = new Path2D();
    under.forEach(([x, y], i) => (i ? low.lineTo(x, y) : low.moveTo(x, y)));
    low.closePath();
    ctx.save(); ctx.clip(low); draw(); ctx.restore();
  }
  // Paint for a bumper: it carries on from the flank above, then turns under into shadow.
  const bumperPaint = (k, y0, y1) => k.linear(k.ctx, 0, y1, 0, y0, [[0, k.tone(k.look.paint, 0.08)], [0.2, k.look.paint], [0.62, k.tone(k.look.paint, -0.2)], [1, k.tone(k.look.paint, -0.6)]]);
  // The gap where the cover meets the wing.
  const shutLine = (k, d) => {
    const c = k.ctx, p = k.P(d);
    c.save(); c.clip(k.s.body);
    k.stroke(c, p, 'rgba(0,0,0,.6)', 0.9);
    c.translate(0, -1); k.stroke(c, p, 'rgba(255,255,255,.26)', 0.6);
    c.restore();
  };

  // ---------- front bumpers ----------
  function front(k, n) {
    const { geo, s, ctx } = k, sill = geo.sill, nose = geo.L;
    const x0 = s.front + s.dx - 3, ax = s.front + s.ar + 1, ly = sill + 24;
    const [fx, fy] = s.fb;
    // The cover from the arch to the nose; `low` is how far its chin hangs below the sill.
    const cover = (low, style, sharp) => {
      const top = sharp
        ? `M ${ax - 4} ${sill + 8} L ${ax + 10} ${ly - 1} L ${nose + 14} ${ly + 2}`
        : `M ${ax - 5} ${sill + 6} C ${ax} ${ly - 3} ${ax + 10} ${ly} ${ax + 24} ${ly} C ${nose - 40} ${ly + 1} ${nose - 14} ${ly + 2} ${nose + 14} ${ly}`;
      const d = `${top} L ${nose + 4} ${fy + 3} L ${fx + 4} ${sill - low} L ${x0 + 2} ${sill - low + 2} L ${x0 + 6} ${sill + 6} Z`;
      onBody(k, [[x0 - 8, sill + 4], [nose + 16, sill + 4], [nose + 16, sill - 40], [x0 - 8, sill - 40]], () => solid(k, d, style || bumperPaint(k, sill - low, ly), 'rgba(0,0,0,.55)'));
      shutLine(k, top);
    };
    const mouth = (pts) => k.mesh(ctx, k.P('M ' + pts.map((p) => p.join(' ')).join(' L ') + ' Z'), geo);
    const canard = (x, y, len) => poly(k, [[x - len, y + 3], [x + 2, y - 3], [x, y - 6], [x - len, y + 1]], k.weave(ctx));

    if (n === 3) {
      cover(8);
      mouth([[x0 + 8, sill + 14], [nose - 10, sill + 16], [nose - 4, sill], [x0 + 12, sill - 3]]);
      poly(k, [[x0 - 4, sill - 7], [nose + 4, sill - 7], [nose + 20, sill - 9], [nose + 18, sill - 12], [x0 - 2, sill - 11]], k.weave(ctx));
      rod(k, nose - 4, sill + 14, nose + 12, sill - 8, '#cfd6e2');
      canard(nose - 1, sill + 27, 22); canard(nose + 1, sill + 19, 20);
    } else if (n === 4) {
      cover(6, null, true);
      mouth([[x0 + 16, sill + 16], [x0 + 26, sill + 17], [x0 + 18, sill - 1], [x0 + 10, sill - 1]]);
      mouth([[x0 + 32, sill + 12], [nose - 8, sill + 14], [nose - 6, sill], [x0 + 28, sill - 2]]);
      poly(k, [[x0, sill - 6], [nose - 4, sill - 8], [nose + 4, sill - 5], [nose - 2, sill - 3], [x0 + 2, sill - 3]], black(k, sill - 8, sill - 3));
    } else if (n === 5) {
      cover(7);
      mouth([[x0 + 12, sill + 8], [nose - 10, sill + 10], [nose - 8, sill - 1], [x0 + 16, sill - 3]]);
      for (const x of [nose - 30, nose - 16]) {
        k.dot(ctx, x, sill + 18, 5.6, '#14161c');
        k.dot(ctx, x, sill + 18, 4.3, k.radial(ctx, x - 1.4, sill + 19.4, 0, 5, [[0, '#ffffff'], [0.35, '#ffe58a'], [1, '#b98a10']]));
      }
      bar(k, nose - 6, sill + 4, 7, 3, '#e0262e');
      // Mud flap behind the front wheel.
      poly(k, [[s.front - s.ar - 9, sill + 5], [s.front - s.ar - 1, sill + 5], [s.front - s.ar - 1, sill - 14], [s.front - s.ar - 9, sill - 14]], '#d8202c');
    } else if (n === 6) {
      cover(6);
      mouth([[x0 + 14, sill + 17], [nose - 4, sill + 19], [nose - 3, sill + 3], [x0 + 18, sill + 1]]);
      for (const y of [sill + 7, sill + 13]) rod(k, x0 + 18, y, nose - 4, y + 1.6, '#8b93a4', 1.2);
      poly(k, [[ax - 2, sill + 26], [nose + 1, ly - 8], [nose + 2, ly - 14], [ax - 4, sill + 21]], chrome(k, sill + 21, ly - 8));
      poly(k, [[x0 + 14, sill - 6], [nose - 6, sill - 6], [nose - 10, sill - 11], [x0 + 20, sill - 10]], black(k, sill - 11, sill - 6));
    } else if (n === 7) {
      cover(11);
      for (let i = 0; i < 3; i++) mouth([[x0 + 16 + i * 13, sill + 8], [x0 + 26 + i * 13, sill + 9], [x0 + 24 + i * 13, sill - 2], [x0 + 16 + i * 13, sill - 3]]);
      rod(k, ax + 6, sill + 15, nose - 8, sill + 17, '#c3cad8', 1.1);
      rod(k, x0 + 6, sill - 8, nose - 8, sill - 6, '#aab3c4', 0.8);
    } else if (n === 8) {
      cover(7);
      mouth([[x0 + 24, sill + 16], [nose - 12, sill + 19], [nose - 4, sill + 10], [nose - 12, sill - 1], [x0 + 28, sill - 2], [x0 + 18, sill + 7]]);
      mouth([[x0 + 4, sill + 17], [x0 + 16, sill + 19], [x0 + 11, sill + 3], [x0 + 5, sill + 3]]);
      bar(k, nose - 3, sill + 16, 4, 4, '#ffb020');
    } else if (n === 9) {
      cover(9);
      rod(k, x0 + 10, sill + 4, nose - 6, sill + 8, 'rgba(0,0,0,.35)', 0.8);
      poly(k, [[x0 + 4, sill - 8], [nose - 4, sill - 9], [nose + 6, sill - 6], [nose - 2, sill - 12], [x0 + 8, sill - 12]], black(k, sill - 12, sill - 6));
      k.dot(ctx, nose - 9, sill + 12, 2.6, '#14161c');
    } else if (n === 10) {
      cover(6, null, true);
      poly(k, [[x0 + 8, sill + 7], [nose - 26, sill + 9], [nose - 14, sill + 17], [nose + 1, sill + 12], [nose - 6, sill - 4], [x0 + 6, sill - 5]], black(k, sill - 5, sill + 17));
      for (let i = 0; i < 3; i++) poly(k, [[x0 + 18 + i * 12, sill + 3], [x0 + 26 + i * 12, sill + 3], [x0 + 21 + i * 12, sill - 2], [x0 + 15 + i * 12, sill - 2]], '#05060a', false);
      glow(k, ax + 12, ly - 3, nose - 6, ly - 7, '#35e0ff');
    } else {
      // 1 and 2: the sport bumper, and the race one with its canards.
      const low = n === 2 ? 8 : 5;
      cover(low);
      mouth([[x0 + 10, sill + 11], [nose - 9, sill + 14], [nose - 6, sill + 1], [x0 + 14, sill - 1]]);
      if (n === 2) { canard(nose - 2, sill + 26, 17); canard(nose - 1, sill + 36 > ly ? ly : sill + 36, 13); }
    }
  }

  // ---------- rear bumpers ----------
  function rear(k, n) {
    const { geo, s, ctx } = k, sill = geo.sill;
    const x1 = s.rear - s.dx + 3, ax = s.rear - s.ar - 1, ly = sill + 24;
    const rx = s.rb[0];
    const cover = (low, style, sharp) => {
      const top = sharp
        ? `M ${ax + 4} ${sill + 8} L ${ax - 10} ${ly - 1} L -16 ${ly + 2}`
        : `M ${ax + 5} ${sill + 6} C ${ax} ${ly - 3} ${ax - 10} ${ly} ${ax - 24} ${ly} C 40 ${ly + 1} 14 ${ly + 2} -16 ${ly}`;
      const d = `${top} L -4 ${sill + 14} L ${rx} ${sill - low + 4} L ${x1 - 2} ${sill - low} L ${x1 - 6} ${sill + 6} Z`;
      onBody(k, [[-20, s.rb[1] + 2], [rx + 4, s.rb[1] + 2], [x1 + 8, sill + 4], [x1 + 8, sill - 40], [-20, sill - 40]], () => solid(k, d, style || bumperPaint(k, sill - low, ly), 'rgba(0,0,0,.55)'));
      shutLine(k, top);
    };
    const mouth = (pts) => k.mesh(ctx, k.P('M ' + pts.map((p) => p.join(' ')).join(' L ') + ' Z'), geo);
    const slat = (x, y) => poly(k, [[x, y], [x + 4, y + 1], [x + 1, y - 11], [x - 3, y - 12]], '#07080b');
    const reflector = () => bar(k, 4, sill + 12, 8, 3, '#ff2a34');

    if (n === 1) {
      cover(3);
      for (let i = 0; i < 3; i++) slat(ax - 8 - i * 8, sill + 20);
      poly(k, [[rx, sill + 5], [x1 - 6, sill + 4], [x1 - 3, sill - 2], [rx + 2, sill]], black(k, sill - 2, sill + 5));
    } else if (n === 2) {
      cover(4);
      mouth([[8, sill + 20], [ax - 10, sill + 22], [ax - 14, sill + 8], [12, sill + 6]]);
      bar(k, 1, sill + 20, 9, 3.4, '#e0262e');
    } else if (n === 3) {
      cover(4);
      mouth([[2, ly - 13], [ax - 10, ly - 11], [ax - 16, sill + 5], [8, sill + 4]]);
      for (let i = 0; i < 4; i++) poly(k, [[12 + i * 9, sill - 3], [14.4 + i * 9, sill - 3], [15.4 + i * 9, sill + 12], [13 + i * 9, sill + 12]], '#2a2d36', false);
      bar(k, 1, ly - 9, 8, 3, '#ff2a34');
    } else if (n === 4) {
      cover(3, null, true);
      for (let i = 0; i < 4; i++) slat(ax - 6 - i * 7, sill + 26);
      reflector();
    } else if (n === 5) {
      cover(5);
      reflector();
      bar(k, 1, sill + 8, 6, 5, '#e0262e');
      poly(k, [[x1 - 8, sill + 4], [x1, sill + 4], [x1, sill - 15], [x1 - 8, sill - 15]], '#d8202c');
    } else if (n === 6) {
      cover(3);
      poly(k, [[-6, sill + 22], [ax - 4, sill + 24], [ax - 6, sill + 17], [-5, sill + 15]], chrome(k, sill + 15, sill + 24));
      bar(k, -6, sill + 8, 5, 16, chrome(k, sill + 8, sill + 24));
      reflector();
    } else if (n === 7) {
      cover(9);
      rod(k, 6, sill + 17, ax - 6, sill + 19, '#c3cad8', 1.1);
      rod(k, rx + 4, sill - 5, x1 - 8, sill - 7, '#aab3c4', 0.8);
      bar(k, 6, sill + 8, 16, 3, '#ff2a34');
    } else if (n === 8) {
      cover(5);
      mouth([[ax - 8, sill + 24], [ax - 16, sill + 25], [ax - 20, sill + 6], [ax - 13, sill + 6]]);
      mouth([[ax - 22, sill + 22], [ax - 28, sill + 23], [ax - 31, sill + 8], [ax - 26, sill + 8]]);
      reflector();
    } else if (n === 9) {
      cover(3);
      // Parachute pack and the wheelie bar under it.
      rod(k, x1 - 4, sill - 2, -20, sill - 11, '#c9ced9', 2);
      rod(k, rx + 6, sill + 8, -14, sill - 8, '#c9ced9', 1.6);
      k.dot(ctx, -20, sill - 13, 4.5, '#101115'); k.dot(ctx, -20, sill - 13, 1.8, '#c9ced9');
      rod(k, 2, sill + 24, -10, sill + 24, '#8b93a4', 2.4);
      solid(k, `M -10 ${sill + 16} L -24 ${sill + 17} Q -30 ${sill + 24} -24 ${sill + 31} L -10 ${sill + 32} Z`, k.linear(ctx, 0, sill + 32, 0, sill + 16, [[0, '#ff5a64'], [1, '#8a0f18']]));
      for (const x of [-21, -15]) rod(k, x, sill + 16.5, x, sill + 31.5, '#14161c', 1.4);
    } else if (n === 10) {
      cover(3, null, true);
      poly(k, [[0, sill + 14], [ax - 18, sill + 16], [ax - 6, sill + 3], [rx + 2, sill]], black(k, sill, sill + 16));
      glow(k, -1, ly - 6, ax - 12, ly - 3, '#ff2a55');
      glow(k, rx + 8, sill + 6, ax - 20, sill + 8, '#35e0ff');
    }
  }

  // ---------- front lips ----------
  function lip(k, n) {
    const { geo, s, look, ctx } = k, sill = geo.sill, nose = geo.L;
    const x0 = s.front + s.dx - 4, drop = look.front ? 9 : 4;
    const y = sill - drop;
    // The usual blade: `out` is how far past the nose it reaches.
    const blade = (style, out, up, line) => poly(k, [[x0 - 1, y + 6 + (up || 0)], [nose - 2, y + 7 + (up || 0)], [nose + out, y + 3 + (up || 0)], [nose + out - 2, y + (up || 0)], [x0 + 2, y + 1 + (up || 0)]], style, line);
    const stay = (x) => rod(k, nose - 5, sill + 12, x, y + 5, '#aab3c4');

    if (n === 2) { blade(k.weave(ctx), 12); stay(nose + 5); }
    else if (n === 3) solid(k, `M ${x0} ${y + 6} L ${nose - 4} ${y + 8} Q ${nose + 10} ${y + 6} ${nose + 8} ${y + 1} Q ${nose - 2} ${y - 2} ${x0 + 6} ${y + 1} Z`, painted(k, y - 2, y + 8));
    else if (n === 4) { blade(black(k, y, y + 7), 11); rod(k, x0 + 3, y + 1.2, nose + 9, y + 1.2, '#ff2a38', 1.8); }
    else if (n === 5) poly(k, [[nose - 46, y + 6], [nose - 2, y + 8], [nose + 7, y + 2], [nose - 6, y - 4], [nose - 36, y + 1]], black(k, y - 4, y + 8));
    else if (n === 6) {
      blade(k.weave(ctx), 26, -1);
      for (const x of [nose + 8, nose + 20]) rod(k, nose - 3, sill + 16, x, y + 2, '#d9dee8');
    } else if (n === 7) { blade(black(k, y, y + 7), 9, 3); blade(k.weave(ctx), 17, -5); rod(k, nose + 1, y + 10, nose + 5, y - 3, '#8b93a4'); }
    else if (n === 8) {
      blade(black(k, y, y + 7), 13);
      poly(k, [[nose + 7, y - 2], [nose + 16, y - 2], [nose + 13, y + 14], [nose + 8, y + 14]], k.weave(ctx));
    } else if (n === 9) { blade(k.linear(ctx, 0, y + 7, 0, y, [[0, k.tone(look.decalColor, 0.35)], [1, k.tone(look.decalColor, -0.35)]]), 11); stay(nose + 4); }
    else if (n === 10) { blade(black(k, y, y + 7), 12); glow(k, x0 + 4, y + 2.4, nose + 9, y + 2.4, '#35e0ff'); }
    else { blade(black(k, y, y + 7), 11); stay(nose + 4); }
  }

  // ---------- diffusers ----------
  function diffuser(k, n) {
    const { geo, s, look, ctx } = k, sill = geo.sill;
    const x1 = s.rear - s.dx + 2, rx = s.rb[0];
    // Seen from the side: the outer plate that rises toward the tail, with the strakes peeking out under it.
    const tray = (style, out, deep) => {
      const d = deep || 4;
      poly(k, [[x1, sill - 3], [x1, sill + 3], [rx + 8, sill + 8], [-1 - (out || 0), sill + 6], [-1 - (out || 0), sill + 3], [rx + 8, sill]], style);
      poly(k, [[x1, sill - 3], [x1 - 6, sill - d], [rx + 16, sill - d + 1], [rx + 8, sill]], black(k, sill - d, sill + 1));
    };
    const fins = (count, gap, style, deep) => {
      const d = (deep || 6) * 0.62;
      for (let i = 0; i < count; i++) {
        const x = x1 - 9 - i * gap, t = (x1 - x) / Math.max(1, x1 - rx), base = sill - 3 + t * 3;
        poly(k, [[x, base], [x - 4.6, base + 0.6], [x - 6.4, base - d], [x - 3.4, base - d]], style, 'rgba(0,0,0,.7)');
      }
    };
    const dark = () => black(k, sill - 3, sill + 13);

    if (n === 2) { fins(5, 8, '#3f444f', 7); tray(k.weave(ctx)); }
    else if (n === 3) { fins(4, 12, k.weave(ctx), 11); tray(dark(), 10, 6); rod(k, -12, sill + 9, x1 - 4, sill - 1, 'rgba(255,255,255,.3)', 0.8); }
    else if (n === 4) {
      tray(dark());
      for (const y of [sill - 6, sill + 1]) poly(k, [[x1 - 6, y], [-9, y + 7], [-9, y + 10], [x1 - 6, y + 3]], k.weave(ctx));
      poly(k, [[-12, sill], [-6, sill], [-6, sill + 17], [-12, sill + 17]], '#14161c');
    } else if (n === 5) {
      fins(3, 11, '#3b3f49', 6);
      tray(dark());
      bar(k, -6, sill + 1, 9, 8, '#14161c');
      ctx.save(); ctx.shadowColor = '#ff2a38'; ctx.shadowBlur = 8; bar(k, -4.8, sill + 2.4, 6.6, 5.2, '#ff2a38'); ctx.restore();
      bar(k, -3.4, sill + 3.8, 3.6, 2.4, '#ffd0d0');
    } else if (n === 6) { fins(4, 10, '#14161c', 6); tray(painted(k, sill - 3, sill + 13)); }
    else if (n === 7) { fins(4, 10, '#e0262e', 9); tray(dark()); }
    else if (n === 8) {
      fins(2, 14, '#565c6a', 7);
      solid(k, `M ${x1} ${sill - 4} Q ${x1 - 20} ${sill + 3} -3 ${sill + 4} L ${rx} ${sill + 10} L ${x1} ${sill + 5} Z`, k.weave(ctx));
    } else if (n === 9) {
      fins(4, 10, '#3b3f49', 10);
      tray(dark());
      poly(k, [[x1 - 4, sill - 10], [-8, sill - 2], [-8, sill + 1], [x1 - 4, sill - 7]], k.weave(ctx));
    } else if (n === 10) { fins(4, 10, '#8b93a4', 6); tray(chrome(k, sill - 3, sill + 13)); }
    else { fins(4, 10, '#3b3f49', 6); tray(look.carbon ? k.weave(ctx) : dark()); }
  }

  // ---------- exhaust ----------
  // How far back the bodywork reaches at height y.
  function rearEdge(geo, s, y) {
    probe = probe || document.createElement('canvas').getContext('2d');
    for (let x = -8; x < 60; x++) if (probe.isPointInPath(s.body, x, y)) return x;
    return s.rb[0];
  }
  // Height of the underside of the rear overhang at x: it falls from the back corner to the sill.
  function underside(geo, s, x) {
    const [rx, ry] = s.rb, x1 = s.rear - s.dx;
    return ry + (geo.sill - ry) * Math.max(0, Math.min(1, (x - rx) / (x1 - rx)));
  }
  // Where the tail pipe ends: just proud of the bumper, at its lower edge. Worked out once per body.
  function tailAt(geo, s) {
    if (!geo.tailAt) {
      const y = Math.max(geo.sill + 6, underside(geo, s, s.rb[0] + 4) - 2.5);
      geo.tailAt = { x: rearEdge(geo, s, y) - 7, y };
    }
    return geo.tailAt;
  }

  // The tail tips of each style as [dx, dy, radius, length] from the tail point, in drawing order.
  // The flames come out of these same numbers, so they can't drift off the pipes.
  const STOCK_BORES = [[[0, 0, 3.5, 15]], [[0, 0, 4.5, 17]], [[5, -2.6, 3.4, 13], [0, 1, 4.1, 16]], [[-2, 0, 5.8, 21]]];
  const BORES = [
    null,
    [[0, 0, 5, 17]],
    [[3, -4.4, 4, 15], [0, 4, 4, 15]],
    [[5, 5, 3.5, 13], [5, -4, 3.5, 13], [-1, 3.4, 3.5, 13], [-1, -5.4, 3.5, 13]],
    [[-6, 0, 8.4, 24]],
    [[-0.5, 0, 5.4]],      // slash cut
    [[-4, 0, 6.4, 23]],
    [[3, 0, 4]],           // square
    [[-2, 0.6, 4.6, 19], [6, -0.6, 4.6, 12]],
  ];
  const stage = (level) => Math.max(0, Math.min(3, level | 0));

  // Every mouth a flame can leave from, rearmost first, in car coordinates: where it is, its radius
  // and the way it points.
  function openings(geo, s, tips, level) {
    const back = (x, y, r) => ({ x, y, r, dx: -1, dy: 0 });
    if (tips === 9) return [back(s.rear + s.ar + 9, geo.sill - 1, 4.4)];
    if (tips === 10) {
      const a = anchors(geo, s), n = Math.hypot(15, 1);
      return [0, 1, 2, 3].map((i) => {
        const px = a.hoodA + 14 + i * 9;
        return { x: px - 14, y: a.top(px) + 17, r: 3.2, dx: -15 / n, dy: 1 / n };
      });
    }
    if (geo.side && !tips) return [back(geo.side[0] - 4, geo.sill - 1, 5)];
    const t = tailAt(geo, s);
    return (tips ? BORES[tips] : STOCK_BORES[stage(level)]).map(([dx, dy, r]) => back(t.x + dx, t.y + dy, r)).sort((a, b) => a.x - b.x);
  }

  // A round tube along a path: dark rim, steel, and a line of light along the top.
  function tube(k, d, w, metal) {
    const c = k.ctx, p = k.P(d);
    c.lineCap = 'butt';
    c.lineJoin = 'round';
    k.stroke(c, p, '#0b0c10', w + 1.8);
    k.stroke(c, p, metal || '#626978', w);
    c.save();
    c.translate(0, w * 0.2);
    k.stroke(c, p, 'rgba(232,238,250,.6)', w * 0.26);
    c.restore();
  }
  const steel = (k, y, r) => k.linear(k.ctx, 0, y + r, 0, y - r, [[0, '#e2e7f1'], [0.3, '#949bab'], [0.68, '#4a505d'], [1, '#1c1e24']]);
  const burnt = (k, x, len) => k.linear(k.ctx, x, 0, x + len, 0, [[0, '#4a5cff'], [0.28, '#8d43cf'], [0.55, '#d59a45'], [1, '#9aa2b2']]);

  // A tip seen from the side: the pipe, then the dark mouth at its end.
  function tipTube(k, x, y, r, len, body, lip) {
    const c = k.ctx;
    poly(k, [[x, y - r], [x + len, y - r * 0.84], [x + len, y + r * 0.84], [x, y + r]], body || chrome(k, y - r, y + r));
    c.beginPath(); c.ellipse(x, y, r * 0.48, r, 0, 0, TAU);
    c.fillStyle = lip || '#e7ebf3'; c.fill();
    c.beginPath(); c.ellipse(x + 0.3, y, r * 0.32, r * 0.74, 0, 0, TAU);
    c.fillStyle = '#050608'; c.fill();
  }

  // Silencer and pipes under the tail. Drawn only where the body is not, so they tuck in behind it.
  function plumbing(k, n, level) {
    const { geo, s, ctx } = k;
    if (n === 9 || n === 10 || (geo.side && !n)) return;
    const lv = Math.max(0, Math.min(3, level | 0));
    const tail = tailAt(geo, s), end = s.rear - s.ar + 5;
    const x0 = tail.x + 21, x1 = Math.max(x0 + 18, Math.min(x0 + 32, end - 3));
    const r = [6.4, 5.6, 5.4, 3.4][lv];
    const y = underside(geo, s, (x0 + x1) / 2) - r * 0.62;
    ctx.save();
    const outside = new Path2D();
    outside.rect(-80, -60, geo.L + 160, geo.H + 180);
    outside.addPath(s.body);
    ctx.clip(outside, 'evenodd');
    // On toward the engine, out of sight behind the wheel.
    tube(k, `M ${x1 - 3} ${y} L ${Math.max(end, x1)} ${underside(geo, s, end) + 1}`, 5.4);
    // From the silencer up and back to the mouth.
    tube(k, `M ${x0 + 3} ${y} C ${x0 - 8} ${y} ${tail.x + 20} ${tail.y} ${tail.x + 9} ${tail.y}`, lv === 3 ? 7.4 : 5.6);
    if (lv < 3) {
      // Rubber hanger, then the can with its welded ends.
      rod(k, x0 + 7, y, x0 + 7, y + r + 8, '#15161c', 2.4);
      const d = `M ${x0 + r} ${y - r} L ${x1 - r} ${y - r} Q ${x1} ${y - r} ${x1} ${y} Q ${x1} ${y + r} ${x1 - r} ${y + r} L ${x0 + r} ${y + r} Q ${x0} ${y + r} ${x0} ${y} Q ${x0} ${y - r} ${x0 + r} ${y - r} Z`;
      solid(k, d, steel(k, y, r), '#0b0c10');
      for (const x of [x0 + r * 0.95, x1 - r * 0.95]) rod(k, x, y - r + 0.5, x, y + r - 0.5, 'rgba(0,0,0,.55)', 0.9);
    } else {
      // Straight through: one fat pipe with its flanges.
      tube(k, `M ${x0} ${y} L ${x1} ${y}`, 7.4, burnt(k, x0, x1 - x0));
      for (const x of [x0 + 3, x1 - 5]) rod(k, x, y - 4.6, x, y + 4.6, '#3a3e49', 2.6);
    }
    ctx.restore();
  }

  // The part you see leaving the car.
  function mouths(k, n, level) {
    const { geo, s, ctx } = k, sill = geo.sill;
    const lv = Math.max(0, Math.min(3, level | 0));
    if (n === 9) {
      const sx = s.rear + s.ar + 9;
      // Out from under the floor, along the sill behind a slotted shield.
      tube(k, `M ${sx + 56} ${sill + 3} C ${sx + 70} ${sill + 3} ${sx + 74} ${sill + 7} ${sx + 76} ${sill + 14}`, 6.6);
      poly(k, [[sx + 8, sill + 8], [sx + 62, sill + 9], [sx + 62, sill + 1], [sx + 8, sill]], chrome(k, sill, sill + 9));
      for (let i = 0; i < 5; i++) k.dot(ctx, sx + 16 + i * 9, sill + 4.6, 1.6, '#3b3f49');
      tipTube(k, sx, sill - 1, 4.4, 12);
      return;
    }
    if (n === 10) {
      const a = anchors(geo, s);
      for (let i = 3; i >= 0; i--) {
        const px = a.hoodA + 14 + i * 9, base = a.top(px) - 2;
        tube(k, `M ${px + 3} ${base} Q ${px + 1} ${base + 18} ${px - 14} ${base + 19}`, 6, chrome(k, base, base + 22));
        ctx.beginPath(); ctx.ellipse(px - 14, base + 19, 1.6, 3.2, 0, 0, TAU); ctx.fillStyle = '#07080b'; ctx.fill();
        // The collar where it comes through the bonnet.
        poly(k, [[px - 2.4, base + 3.4], [px + 7.4, base + 2.4], [px + 7.4, base - 0.6], [px - 2.4, base + 0.4]], '#c9ced9');
      }
      return;
    }
    if (geo.side && !n) { sidePipe(k, lv); return; }

    const tail = tailAt(geo, s), x = tail.x, y = tail.y;
    // The opening the pipe leaves through, cut into the bumper.
    const tall = [0, 6, 9.4, 10, 10.6, 7.6, 8, 7.4, 6];
    const half = n ? tall[n] : [4.8, 5.8, 8, 7.2][lv];
    ctx.save();
    ctx.clip(s.body);
    k.fill(ctx, k.P(`M ${x + 9} ${y - half} C ${x + 24} ${y - half} ${x + 24} ${y + half} ${x + 9} ${y + half} C ${x + 3} ${y + half} ${x + 3} ${y - half} ${x + 9} ${y - half} Z`), 'rgba(5,6,8,.92)');
    ctx.restore();

    if (n === 5) {
      poly(k, [[x - 6, y - 6], [x + 16, y - 5], [x + 16, y + 5], [x + 2, y + 6]], chrome(k, y - 6, y + 6));
      poly(k, [[x - 6, y - 6], [x + 2, y + 6], [x + 5, y + 5], [x - 2, y - 5.6]], '#07080b');
    } else if (n === 7) {
      poly(k, [[x - 2, y - 6], [x + 16, y - 5], [x + 16, y + 5.4], [x + 2, y + 6]], chrome(k, y - 6, y + 6));
      poly(k, [[x, y - 4], [x + 5, y - 3.8], [x + 7, y + 3.8], [x + 3, y + 4]], '#07080b');
    } else {
      (n ? BORES[n] : STOCK_BORES[lv]).forEach(([dx, dy, r, len], i) => {
        // Bright chrome on a factory tip would stand out from a picture's paintwork.
        const dim = k.dim && !n && !lv;
        const skin = dim ? '#2b2f38' : n === 6 || (!n && lv === 3) ? burnt(k, x + dx, len) : !n && lv === 2 && !i ? steel(k, y + dy, r) : undefined;
        tipTube(k, x + dx, y + dy, r, len, skin, dim ? '#7d8594' : undefined);
        if (n === 4) rod(k, x + 1, y + 7.8, x + 1, y - 7.8, '#5b6270', 2);
      });
    }
  }

  // A side-exit system along the sill, as the Viper left the factory.
  function sidePipe(k, level) {
    const { geo, ctx } = k, sill = geo.sill, [x0, x1] = geo.side, y = sill - 1;
    const metal = level >= 3 ? burnt(k, x0, x1 - x0) : steel(k, y, 4.4);
    // Down out of the front wing, then back along the sill.
    tube(k, `M ${x1 + 14} ${sill + 15} C ${x1 + 12} ${sill + 2} ${x1 + 6} ${y} ${x1 - 8} ${y}`, 8.4, level >= 3 ? metal : '#6d7482');
    tube(k, `M ${x1 - 6} ${y} L ${x0 + 6} ${y}`, 8.4, metal);
    // Heat shield with its slots.
    solid(k, `M ${x0 + 20} ${y - 5} L ${x1 - 10} ${y - 5} L ${x1 - 6} ${y + 5.4} L ${x0 + 24} ${y + 5.4} Z`, chrome(k, y - 5, y + 5.4));
    for (let x = x0 + 30; x < x1 - 18; x += 11) rod(k, x, y - 1.8, x + 5, y + 2.4, '#22242b', 2.2);
    tipTube(k, x0 - 4, y, 5, 14);
  }

  function tips(k, n, level) {
    const lv = level === undefined ? 1 : level;
    plumbing(k, n, lv);
    mouths(k, n, lv);
  }

  // ---------- hoods ----------
  function hood(k, n) {
    const { geo, s, look, ctx } = k, a = anchors(geo, s), y = a.top;
    const x0 = a.hoodA, x1 = a.hoodB, mid = (x0 + x1) / 2;
    // Points along the top of the bonnet, lifted by `up`.
    const along = (from, to, up) => {
      const out = [];
      for (let i = 0; i <= 10; i++) { const x = from + ((to - from) * i) / 10; out.push([x, y(x) + (typeof up === 'function' ? up(i / 10) : up)]); }
      return out;
    };
    const skin = (h) => (look.carbon ? k.weave(ctx) : painted(k, y(mid) - 6, y(mid) + h));

    if (n === 4) {
      const to = x0 + (x1 - x0) * 0.62;
      poly(k, along(x0, to, (t) => 12 * (1 - t * t) + 1).concat(along(x0, to, -5).reverse()), skin(12));
      poly(k, [[x0, y(x0) - 1], [x0 + 3, y(x0) - 1], [x0 + 3, y(x0) + 11], [x0, y(x0) + 12]], '#07080b');
    } else if (n === 5) {
      const x = mid - 6, base = Math.min(y(x - 20), y(x + 20)) - 2;
      poly(k, [[x - 24, base], [x + 24, base], [x + 22, base + 9], [x - 22, base + 10]], black(k, base, base + 10));
      solid(k, `M ${x - 22} ${base + 8} L ${x - 14} ${base + 24} Q ${x + 6} ${base + 28} ${x + 24} ${base + 23} L ${x + 22} ${base + 8} Z`, painted(k, base + 8, base + 28));
      poly(k, [[x + 17, base + 11], [x + 23, base + 11], [x + 23.6, base + 21], [x + 17, base + 22]], '#07080b');
      rod(k, x + 16.4, base + 10.6, x + 16.4, base + 22.4, '#eef2fa', 1.4);
    } else if (n === 6) {
      for (const at of [0.22, 0.58]) {
        const x = x0 + (x1 - x0) * at;
        poly(k, [[x, y(x) - 1], [x + 26, y(x + 26) + 0.5], [x + 26, y(x + 26) - 8]], '#07080b');
        rod(k, x, y(x) - 0.6, x + 26, y(x + 26) + 1.2, 'rgba(255,255,255,.55)', 0.8);
      }
    } else if (n === 7) {
      poly(k, along(x0 + 6, x1 - 12, (t) => 7 * Math.sin(Math.PI * t) + 1).concat(along(x0 + 6, x1 - 12, -5).reverse()), skin(8));
      for (let i = 0; i < 6; i++) {
        const t = 0.18 + i * 0.13, x = x0 + 6 + (x1 - x0 - 18) * t, top = y(x) + 7 * Math.sin(Math.PI * t);
        poly(k, [[x, top], [x + 6, top - 1], [x + 3, top - 6], [x - 3, top - 5]], '#07080b', false);
      }
    } else if (n === 8) {
      const x = mid - 4, base = y(x) - 2;
      poly(k, [[x - 24, base], [x + 24, base], [x + 22, base + 16], [x - 20, base + 16]], chrome(k, base, base + 16));
      for (let i = 0; i < 6; i++) bar(k, x - 18 + i * 7, base + 2, 2.4, 12, '#2a2d36');
      poly(k, [[x - 18, base + 16], [x + 18, base + 16], [x + 26, base + 27], [x - 12, base + 27]], k.linear(ctx, 0, base + 27, 0, base + 16, [[0, '#ff5a6a'], [1, '#8c0c1c']]));
      for (let i = 0; i < 3; i++) bar(k, x + 14 - i * 7, base + 19.5, 4, 4, '#0a0b0f');
      k.dot(ctx, x - 26, base + 7, 5, '#22242b'); k.dot(ctx, x - 26, base + 7, 2, '#c9ced9');
    } else if (n === 9) {
      const x = x0 + 24;
      solid(k, `M ${x - 30} ${y(x - 30) - 2} C ${x - 18} ${y(x - 18) + 12} ${x + 4} ${y(x) + 16} ${x + 30} ${y(x + 30) + 13} L ${x + 32} ${y(x + 32) - 3} Z`, skin(16));
      poly(k, [[x + 24, y(x + 24) + 10], [x + 31, y(x + 30) + 10], [x + 31.6, y(x + 30) + 1], [x + 24, y(x + 24) + 1]], '#07080b');
    } else if (n === 10) {
      poly(k, along(x0 + 4, x1, 0.2).concat(along(x0 + 4, x1, -6).reverse()), '#17181d', false);
      for (const x of [x0 + 14, x1 - 8]) { k.dot(ctx, x, y(x) - 2.6, 2, '#d9dee8'); k.dot(ctx, x, y(x) - 2.6, 0.8, '#22252c'); }
    }
  }

  // ---------- roofs ----------
  function roof(k, n) {
    const { geo, s, ctx } = k, a = anchors(geo, s), y = a.top;
    const from = a.roofA, to = a.roofB, w = to - from, mid = (from + to) / 2;
    const skin = (x0, x1, thick, style, line) => {
      const top = [], under = [];
      for (let i = 0; i <= 14; i++) { const x = x0 + ((x1 - x0) * i) / 14; top.push([x, y(x) + 0.4]); under.push([x, y(x) - thick]); }
      poly(k, top.concat(under.reverse()), style, line);
    };
    const rack = () => {
      const top = a.peak + 10;
      for (const x of [from + w * 0.14, from + w * 0.84]) poly(k, [[x - 3, y(x) - 1], [x + 3, y(x) - 1], [x + 1.6, top], [x - 1.6, top]], '#22242b');
      rod(k, from - 4, top, to + 4, top, '#c9ced9', 2.6);
      for (const x of [from + 6, mid, to - 6]) k.dot(ctx, x, top, 2.2, '#565c6a');
      return top;
    };

    if (n === 1) skin(from - 10, to + 6, 7, k.weave(ctx));
    else if (n === 2) { skin(from - 10, to + 6, 7, black(k, a.peak - 9, a.peak)); rod(k, from, y(from) - 1.6, to, y(to) - 1.6, 'rgba(255,255,255,.4)', 0.7); }
    else if (n === 3) {
      skin(from + w * 0.2, to - w * 0.14, 5.4, k.linear(ctx, from, 0, to, 0, [[0, '#1c2636'], [0.55, '#8fb4de'], [0.62, '#26344c'], [1, '#10161f']]), '#d9dee8');
    } else if (n === 4) {
      const x = to - w * 0.34;
      solid(k, `M ${x - 20} ${y(x - 20) - 2} C ${x - 10} ${y(x - 10) + 11} ${x + 6} ${y(x) + 13} ${x + 20} ${y(x + 20) + 11} L ${x + 22} ${y(x + 22) - 2} Z`, painted(k, a.peak - 4, a.peak + 13));
      poly(k, [[x + 15, y(x + 15) + 8.4], [x + 20.4, y(x + 20) + 8.4], [x + 21, y(x + 21) + 1.4], [x + 15, y(x + 15) + 1.4]], '#07080b');
    } else if (n === 5) {
      for (let i = 0; i < 4; i++) {
        const x = from + 2 + i * 13;
        poly(k, [[x - 4, y(x - 4) - 0.6], [x + 5, y(x + 5) - 0.6], [x - 3, y(x) + 5]], '#14161c', 'rgba(255,255,255,.3)');
      }
    } else if (n === 6) {
      const x = from + 8;
      solid(k, `M ${x + 16} ${y(x + 16)} L ${x - 24} ${y(x) + 6} L ${x - 30} ${y(x) + 5} L ${x - 8} ${y(x) - 6} L ${x + 8} ${y(x + 8) - 3} Z`, k.look.carbon ? k.weave(ctx) : painted(k, y(x) - 6, y(x) + 7));
      poly(k, [[x - 30, y(x) + 5], [x - 24, y(x) + 6], [x - 26, y(x) - 2], [x - 31, y(x) - 2]], '#14161c');
    } else if (n === 7) rack();
    else if (n === 8) {
      const top = rack();
      solid(k, `M ${from + 2} ${top + 2} L ${to - 12} ${top + 2} Q ${to + 12} ${top + 6} ${to + 2} ${top + 13} Q ${to - 8} ${top + 22} ${mid} ${top + 21} L ${from + 8} ${top + 19} Q ${from - 4} ${top + 16} ${from + 2} ${top + 2} Z`, black(k, top, top + 22));
      rod(k, from + 4, top + 10, to + 2, top + 11, 'rgba(255,255,255,.35)', 0.8);
      for (const x of [from + w * 0.2, from + w * 0.74]) bar(k, x, top + 2, 4, 8, '#e0262e');
    } else if (n === 9) {
      const x0 = to - 30, top = a.peak + 1;
      for (const x of [x0 + 5, x0 + 32]) poly(k, [[x, y(x) - 1], [x + 3, y(x + 3) - 1], [x + 3, top], [x, top]], '#14161c', false);
      poly(k, [[x0, top - 1], [x0 + 40, top - 4], [x0 + 40, top + 7], [x0, top + 8]], black(k, top - 4, top + 8));
      for (let i = 0; i < 5; i++) {
        const x = x0 + 5 + i * 7.6;
        k.dot(ctx, x, top + 2.4 - i * 0.5, 3.1, k.radial(ctx, x, top + 3 - i * 0.5, 0, 3.4, [[0, '#ffffff'], [0.6, '#cfe6ff'], [1, '#5b7390']]));
      }
      glow(k, x0 + 37, top + 2, x0 + 44, top + 1.4, '#dff0ff');
    } else if (n === 10) {
      const top = rack() + 3;
      solid(k, `M ${from - 34} ${top + 2} Q ${mid - 20} ${top + 11} ${to + 30} ${top + 5} Q ${to + 36} ${top + 3} ${to + 28} ${top} Q ${mid} ${top - 2} ${from - 34} ${top + 2} Z`, k.linear(ctx, from - 34, 0, to + 36, 0, [[0, '#ffd23f'], [0.3, '#ff7a1f'], [0.62, '#f4f6fa'], [1, '#20c5d8']]));
      poly(k, [[from - 26, top + 3], [from - 16, top + 4], [from - 24, top + 14], [from - 30, top + 13]], '#14161c');
    }
  }

  // ---------- spoilers ----------
  function wing(k, n) {
    const { geo, look, ctx } = k, [x, y] = geo.deck;
    const paint = painted(k, y, y + 46), blade = look.carbon ? k.weave(ctx) : paint;
    const strut = (px, h, lean) => poly(k, [[px, y - 2], [px + 6, y - 2], [px + 6 - lean, y + h], [px - lean, y + h]], black(k, y - 2, y + h));
    const d = (path, style) => solid(k, path, style);

    if (n === 6) {
      strut(x + 26, 50, 30); strut(x + 46, 48, 30);
      rod(k, x + 6, y + 40, x + 40, y + 10, '#8b93a4', 1.6);
      d(`M ${x - 46} ${y + 50} L ${x + 24} ${y + 53} L ${x + 24} ${y + 48} L ${x - 44} ${y + 45} Z`, k.weave(ctx));
      d(`M ${x - 52} ${y + 36} L ${x - 54} ${y + 62} L ${x - 40} ${y + 62} L ${x - 30} ${y + 42} Z`, paint);
    } else if (n === 7) {
      strut(x + 22, 46, 9); strut(x + 46, 44, 9);
      for (const [dy, len] of [[28, 56], [46, 68]]) d(`M ${x - 14} ${y + dy} C ${x + 6} ${y + dy + 10} ${x + 34} ${y + dy + 9} ${x - 14 + len} ${y + dy + 2} L ${x - 16 + len} ${y + dy - 1} C ${x + 26} ${y + dy + 2} ${x + 4} ${y + dy + 1} ${x - 14} ${y + dy} Z`, k.weave(ctx));
      d(`M ${x - 18} ${y + 20} L ${x - 20} ${y + 60} L ${x - 8} ${y + 60} L ${x - 2} ${y + 24} Z`, paint);
    } else if (n === 8) {
      d(`M ${x - 14} ${y + 16} C ${x - 14} ${y + 26} ${x + 2} ${y + 24} ${x + 20} ${y + 14} L ${x + 62} ${y - 1} L ${x + 2} ${y - 3} C ${x - 2} ${y + 8} ${x - 8} ${y + 11} ${x - 14} ${y + 16} Z`, paint);
      d(`M ${x - 14} ${y + 16} C ${x - 14} ${y + 26} ${x + 2} ${y + 24} ${x + 20} ${y + 14} C ${x + 4} ${y + 19} ${x - 6} ${y + 20} ${x - 14} ${y + 16} Z`, '#14161c');
    } else if (n === 9) {
      strut(x + 20, 36, 14); strut(x + 44, 34, 14);
      d(`M ${x - 30} ${y + 36} C ${x - 6} ${y + 49} ${x + 34} ${y + 47} ${x + 52} ${y + 37} L ${x + 48} ${y + 34} C ${x + 28} ${y + 38} ${x - 4} ${y + 37} ${x - 30} ${y + 36} Z`, k.weave(ctx));
      d(`M ${x - 36} ${y + 16} L ${x - 40} ${y + 52} L ${x - 22} ${y + 52} L ${x - 14} ${y + 30} L ${x - 18} ${y + 16} Z`, k.weave(ctx));
      rod(k, x - 37, y + 44, x - 20, y + 44, k.look.decalColor, 2.4);
    } else if (n === 10) {
      strut(x + 10, 30, 6); strut(x + 40, 28, 6);
      d(`M ${x - 12} ${y + 27} L ${x - 10} ${y + 37} C ${x + 16} ${y + 40} ${x + 40} ${y + 37} ${x + 50} ${y + 31} L ${x + 40} ${y + 27} Z`, blade);
      bar(k, x - 12, y + 29.5, 22, 4.4, '#ff2a38');
    } else if (n === 11) {
      d(`M ${x - 4} ${y - 2} C ${x - 14} ${y + 36} ${x + 8} ${y + 42} ${x + 30} ${y + 34} C ${x + 52} ${y + 26} ${x + 66} ${y + 12} ${x + 80} ${y - 2} L ${x + 68} ${y - 2} C ${x + 54} ${y + 12} ${x + 44} ${y + 20} ${x + 28} ${y + 25} C ${x + 8} ${y + 31} ${x - 2} ${y + 26} ${x + 8} ${y - 2} Z`, blade);
      glow(k, x - 3, y + 30, x + 22, y + 33, '#ff2a55');
    } else if (n === 12) {
      strut(x + 30, 22, 10);
      d(`M ${x + 20} ${y + 20} L ${x - 24} ${y + 44} L ${x - 26} ${y + 38} L ${x + 16} ${y + 14} Z`, k.weave(ctx));
      d(`M ${x + 14} ${y + 16} L ${x - 14} ${y + 14} L ${x - 16} ${y + 20} L ${x + 18} ${y + 23} Z`, blade);
      d(`M ${x - 30} ${y + 34} L ${x - 30} ${y + 50} L ${x - 20} ${y + 48} L ${x - 20} ${y + 36} Z`, paint);
    }
  }

  G.KITS = { NAMES, WINGS, RIMS, KITS, STOCK, anchors, frame, openings, front, rear, lip, diffuser, tips, plumbing, mouths, hood, roof, wing };
})(window.G = window.G || {});
