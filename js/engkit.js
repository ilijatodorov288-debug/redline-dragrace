/*
 * Drawing kit for the 2D engine: metal, hoses, wiring and every bolt-on. Design space is 640 x 360.
 */
(function (G) {
  'use strict';
  const { RENDER } = G;
  const { linear, radial, tone } = RENDER;
  const W = 640, H = 360, TAU = Math.PI * 2, RAD = Math.PI / 180;

  // A hex colour mixed toward white (t > 0) or black (t < 0), still as hex so it can be shaded again.
  const shade = (hex, t) => '#' + [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0');
  }).join('');

  // ---------- primitives ----------
  function rr(c, x, y, w, h, r) {
    const q = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + q, y);
    c.arcTo(x + w, y, x + w, y + h, q);
    c.arcTo(x + w, y + h, x, y + h, q);
    c.arcTo(x, y + h, x, y, q);
    c.arcTo(x, y, x + w, y, q);
    c.closePath();
  }
  const paint = (c, style, edge, width) => { c.fillStyle = style; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = width || 1; c.stroke(); } };
  const dot = (c, x, y, r, style, edge) => { c.beginPath(); c.arc(x, y, r, 0, TAU); paint(c, style, edge); };
  // Brushed or cast metal across a box; `across` lights it like a horizontal cylinder.
  const metal = (c, x, y, w, h, base, across) => linear(c, x, y, across ? x + w : x, across ? y : y + h,
    [[0, tone(base, 0.42)], [0.18, tone(base, 0.12)], [0.5, base], [0.8, tone(base, -0.34)], [1, tone(base, -0.12)]]);
  const round = (c, x, y, w, h, base, across) => linear(c, x, y, across ? x + w : x, across ? y : y + h,
    [[0, tone(base, -0.45)], [0.28, tone(base, 0.45)], [0.45, base], [1, tone(base, -0.55)]]);
  const block = (c, x, y, w, h, r, base, across) => { rr(c, x, y, w, h, r); paint(c, metal(c, x, y, w, h, base, across), 'rgba(0,0,0,.7)'); };
  const bolt = (c, x, y, r) => { dot(c, x, y, r || 2.4, '#22252c'); dot(c, x - 0.5, y - 0.5, (r || 2.4) * 0.55, '#c3cad6'); };
  const label = (c, text, x, y, size, color, align) => {
    c.font = `800 ${size || 9}px "Saira Condensed", sans-serif`;
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color || '#e8edf6';
    c.fillText(text, x, y);
  };

  // ---------- hoses, pipes and wires ----------
  // Length of an M/L/C/Q path, so a hose can be drawn part way while it is being plugged in.
  const lengths = new Map();
  function pathLength(d) {
    if (lengths.has(d)) return lengths.get(d);
    const t = d.match(/[MLCQ]|-?\d*\.?\d+(?:e-?\d+)?/g);
    let i = 0, cmd = '', x = 0, y = 0, len = 0;
    const num = () => +t[i++];
    while (i < t.length) {
      if (/[MLCQ]/.test(t[i])) cmd = t[i++];
      if (cmd === 'M') { x = num(); y = num(); continue; }
      const pts = [[x, y]];
      for (let k = 0; k < (cmd === 'C' ? 3 : cmd === 'Q' ? 2 : 1); k++) pts.push([num(), num()]);
      let px = x, py = y;
      for (let s = 1; s <= 12; s++) {
        let q = pts;
        while (q.length > 1) q = q.slice(1).map((p, j) => [q[j][0] + (p[0] - q[j][0]) * (s / 12), q[j][1] + (p[1] - q[j][1]) * (s / 12)]);
        len += Math.hypot(q[0][0] - px, q[0][1] - py);
        [px, py] = q[0];
      }
      [x, y] = pts[pts.length - 1];
    }
    if (lengths.size > 600) lengths.clear();
    lengths.set(d, len);
    return len;
  }

  // A round pipe along a path: outline, body, shade and highlight. `t` below 1 draws only the first part.
  function tube(c, d, w, color, t) {
    const partial = t !== undefined && t < 1;
    if (partial && t <= 0) return;
    const p = new Path2D(d);
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (partial) c.setLineDash([pathLength(d) * t, 1e5]);
    c.strokeStyle = 'rgba(0,0,0,.72)'; c.lineWidth = w + 2.2; c.stroke(p);
    c.strokeStyle = color; c.lineWidth = w; c.stroke(p);
    c.translate(w * 0.14, w * 0.17);
    c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = w * 0.42; c.stroke(p);
    c.translate(-w * 0.28, -w * 0.35);
    c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = w * 0.2; c.stroke(p);
    c.restore();
  }

  // Braided line: a pipe with a weave over it.
  function braid(c, d, w, color, t) {
    tube(c, d, w, color, t);
    if (t !== undefined && t < 1) return;
    c.save();
    c.setLineDash([1.1, 2.3]);
    c.lineWidth = w * 0.62;
    c.strokeStyle = 'rgba(12,16,28,.42)';
    c.stroke(new Path2D(d));
    c.restore();
  }

  // Corrugated wiring loom.
  function loom(c, d, t) {
    tube(c, d, 4.6, '#17181d', t);
    if (t !== undefined && t < 1) return;
    c.save();
    c.setLineDash([1.2, 2.6]);
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(150,160,185,.28)';
    c.stroke(new Path2D(d));
    c.restore();
  }

  // A thin lead: ignition wire or vacuum line.
  function wire(c, d, color, t, w) {
    const partial = t !== undefined && t < 1;
    if (partial && t <= 0) return;
    const p = new Path2D(d);
    c.save();
    c.lineCap = 'round';
    if (partial) c.setLineDash([pathLength(d) * t, 1e5]);
    c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = (w || 2.4) + 1.6; c.stroke(p);
    c.strokeStyle = color; c.lineWidth = w || 2.4; c.stroke(p);
    c.restore();
  }

  // A worm clamp across a hose running at `deg`.
  function clampBand(c, x, y, deg, w) {
    c.save();
    c.translate(x, y);
    c.rotate(deg * RAD);
    c.fillStyle = '#d7dde8';
    c.fillRect(-1.8, -w / 2 - 1.4, 3.6, w + 2.8);
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.fillRect(-0.5, -w / 2 - 1.4, 1, w + 2.8);
    bolt(c, 0, -w / 2 - 1, 1.5);
    c.restore();
  }

  // A silicone coupler with two worm clamps.
  function coupler(c, x, y, w, h, color) {
    block(c, x, y, w, h, 3, color || '#2250c8');
    c.fillStyle = '#cfd6e2';
    if (w > h) { c.fillRect(x + 2, y - 0.5, 2.4, h + 1); c.fillRect(x + w - 4.4, y - 0.5, 2.4, h + 1); }
    else { c.fillRect(x - 0.5, y + 2, w + 1, 2.4); c.fillRect(x - 0.5, y + h - 4.4, w + 1, 2.4); }
  }

  // Anodised hose end.
  function fitting(c, x, y, color, r) {
    const q = r || 4;
    c.beginPath();
    for (let i = 0; i < 6; i++) c[i ? 'lineTo' : 'moveTo'](x + Math.cos((i * TAU) / 6) * q, y + Math.sin((i * TAU) / 6) * q);
    c.closePath();
    paint(c, color || '#2f7bff', 'rgba(0,0,0,.7)');
    dot(c, x, y, q * 0.4, '#d9e2f2');
  }

  // Spinning toothed wheel.
  // 0 while teeth and holes can still be followed, 1 once they are only a blur.
  let spinBlur = 0;
  const setSpinBlur = (k) => { spinBlur = k; };

  function gear(c, x, y, r, teeth, angle, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth, q = i % 2 ? r : r - 2.6;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
    paint(c, radial(c, -r * 0.3, -r * 0.3, 1, r * 1.3, [[0, tone(color, 0.5)], [0.6, color], [1, tone(color, -0.5)]]), 'rgba(0,0,0,.7)');
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * (1 - spinBlur * 0.55);
    for (let i = 0; i < 5; i++) dot(c, Math.cos((i * TAU) / 5) * r * 0.52, Math.sin((i * TAU) / 5) * r * 0.52, r * 0.14, '#111318');
    if (spinBlur > 0) {
      c.globalAlpha = alpha * spinBlur * 0.9;
      c.beginPath(); c.arc(0, 0, r - 0.6, 0, TAU); c.arc(0, 0, r - 3.4, 0, TAU, true);
      paint(c, tone(color, -0.18));
      c.globalAlpha = alpha * spinBlur * 0.45;
      c.lineWidth = Math.max(1.2, r * 0.14); c.lineCap = 'round';
      for (const [rad, from, ink] of [[0.62, 0, '#ffffff'], [0.45, 2.4, '#000000'], [0.62, 3.6, '#000000']]) {
        c.beginPath(); c.arc(0, 0, r * rad, from, from + 1.5); c.strokeStyle = ink; c.stroke();
      }
    }
    c.globalAlpha = alpha;
    dot(c, 0, 0, r * 0.24, '#2a2d35');
    bolt(c, 0, 0, r * 0.14);
    c.restore();
  }

  // ---------- cooling ----------
  const fanSpots = (x, y, w, h) => {
    const r = Math.min(w / 2 - 4, (h - 36) / 4);
    return { r, at: [[x + w / 2, y + h / 2 - r - 3], [x + w / 2, y + h / 2 + r + 3]] };
  };
  function radiator(c, x, y, w, h, level) {
    const lv = level || 0;
    // Bigger cores are wider; each step gets its own tanks.
    const grow = [0, 0, 6, 10][lv], l = x - grow / 2, q = w + grow;
    const tank = ['#3a3e47', '#c3cad6', '#dbe1ec', '#b81a24'][lv];
    c.fillStyle = '#141822';
    c.fillRect(l + 3, y + 12, q - 6, h - 24);
    c.fillStyle = lv >= 2 ? 'rgba(140,190,255,.3)' : 'rgba(180,200,235,.17)';
    for (let j = y + 16; j < y + h - 14; j += lv ? 2.6 : 3.1) c.fillRect(l + 3, j, q - 6, 1);
    block(c, l, y + 10, 4, h - 20, 1, lv ? '#aab1bd' : '#565c68', true);
    block(c, l + q - 4, y + 10, 4, h - 20, 1, lv ? '#aab1bd' : '#565c68', true);
    block(c, l - 1, y, q + 2, 14, 5, tank);
    block(c, l - 1, y + h - 14, q + 2, 14, 5, tank);
    if (lv >= 2) { c.fillStyle = lv === 3 ? '#fff' : '#2f7bff'; c.fillRect(l + 2, y + 5.5, q - 4, 3); c.fillRect(l + 2, y + h - 8.5, q - 4, 3); }
    const f = fanSpots(x, y, w, h);
    for (const [fx, fy] of f.at) dot(c, fx, fy, f.r, 'rgba(7,9,13,.9)', lv === 3 ? '#e0262e' : '#565e70');
    block(c, x + w * 0.6, y - 6, 11, 8, 2, '#2a2d35', true);
  }
  function fans(c, x, y, w, h, angle) {
    const f = fanSpots(x, y, w, h);
    for (const [fx, fy] of f.at) {
      c.save();
      c.translate(fx, fy);
      c.rotate(angle);
      for (let i = 0; i < 7; i++) {
        c.rotate(TAU / 7);
        c.beginPath();
        c.moveTo(2, -3);
        c.quadraticCurveTo(f.r * 0.55, -f.r * 0.62, f.r - 2.5, -f.r * 0.2);
        c.quadraticCurveTo(f.r * 0.6, -f.r * 0.02, 3, 3);
        c.fillStyle = '#414a5c';
        c.fill();
      }
      dot(c, 0, 0, f.r * 0.25, '#1b1e26', '#8d95a5');
      c.restore();
      c.strokeStyle = 'rgba(190,200,225,.2)';
      c.lineWidth = 0.8;
      for (const k of [0.55, 0.8, 1]) { c.beginPath(); c.arc(fx, fy, f.r * k, 0, TAU); c.stroke(); }
    }
  }
  // Coolant overflow bottle.
  function reservoir(c, x, y) {
    rr(c, x, y + 8, 28, 46, 7); paint(c, 'rgba(200,220,255,.13)', 'rgba(220,232,255,.55)', 1.3);
    rr(c, x + 2, y + 26, 24, 26, 5); paint(c, linear(c, x, 0, x + 28, 0, [[0, '#1749a8'], [0.35, '#3c86ff'], [1, '#123a86']]));
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.fillRect(x + 3, y + 23, 8, 1); c.fillRect(x + 3, y + 45, 8, 1);
    label(c, 'MAX', x + 19, y + 23, 6, '#dbe6ff'); label(c, 'MIN', x + 19, y + 45, 6, '#dbe6ff');
    block(c, x + 8, y, 12, 9, 2, '#23262e', true);
    dot(c, x + 14, y + 3, 2, '#f2c200');
  }

  // ---------- bolt-ons ----------
  function ecu(c, x, y, level) {
    const body = ['#5b616c', '#5b616c', '#5b616c', '#17181d'][level];
    block(c, x, y, 82, 46, 6, body);
    for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + 6 + i * 4.4, y + 6, 1.8, 22); }
    block(c, x + 52, y + 8, 24, 16, 2, '#20222a');
    for (let i = 0; i < 5; i++) { c.fillStyle = '#c9a13b'; c.fillRect(x + 54.5 + i * 4.2, y + 12, 1.8, 8); }
    if (level === 0) label(c, 'ECU', x + 24, y + 37, 9);
    if (level === 1) {
      rr(c, x + 6, y + 31, 40, 11, 2); paint(c, '#f2c200');
      label(c, 'FLASHED', x + 26, y + 37, 8, '#15161a');
    }
    if (level === 2) {
      block(c, x + 30, y + 26, 46, 24, 4, '#b81a24');
      label(c, 'PIGGYBACK', x + 53, y + 38, 8);
      tube(c, `M ${x + 26} ${y + 28} C ${x + 18} ${y + 46} ${x + 24} ${y + 40} ${x + 30} ${y + 40}`, 3, '#20222a');
      label(c, 'ECU', x + 16, y + 37, 8);
    }
    if (level === 3) {
      rr(c, x + 6, y + 6, 42, 24, 3); paint(c, '#07180f', '#3a3f4a');
      label(c, 'STANDALONE', x + 27, y + 37, 8.5, '#ff5a1f');
      label(c, 'AFR 11.8', x + 27, y + 14, 7.5, '#2ee6a0'); label(c, 'MAP OK', x + 27, y + 23, 7.5, '#2ee6a0');
      ['#2ee6a0', '#2ee6a0', '#ffc53d'].forEach((col, i) => dot(c, x + 56 + i * 8, y + 35, 2.2, col));
    }
    block(c, x + 80, y + 14, 8, 18, 2, '#23262e', true);
  }

  // A blue nitrous bottle with its brass valve and gauge.
  function bottle(c, x, y, w, h) {
    rr(c, x, y + 14, w, h - 14, w * 0.46); paint(c, round(c, x, y, w, h, '#1b5fd0', true), 'rgba(0,0,0,.7)');
    block(c, x + w * 0.28, y + 6, w * 0.44, 11, 2, '#c9a13b', true);
    dot(c, x + w / 2, y + 3, 4.4, '#d8262e', '#111');
    dot(c, x + w * 0.9, y + 12, 5.4, '#eef2f9', '#2a2d35');
    c.strokeStyle = '#d8262e'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x + w * 0.9, y + 12); c.lineTo(x + w * 0.9 + 3, y + 9.5); c.stroke();
    const top = y + h * 0.4, tall = h * 0.34;
    rr(c, x + 1.5, top, w - 3, tall, 2); paint(c, '#eef2f9');
    c.fillStyle = '#d8262e'; c.fillRect(x + 1.5, top, w - 3, 2.6); c.fillRect(x + 1.5, top + tall - 2.6, w - 3, 2.6);
    c.save();
    c.translate(x + w / 2, top + tall / 2);
    c.rotate(-Math.PI / 2);
    label(c, 'N2O', 0, 0, Math.min(12, w * 0.52), '#1746a8');
    c.restore();
    c.fillStyle = '#23262e'; c.fillRect(x - 2, y + h * 0.3, w + 4, 4); c.fillRect(x - 2, y + h * 0.84, w + 4, 4);
  }
  // Nitrous solenoid and nozzle where the line meets the intake.
  function solenoid(c, x, y) {
    block(c, x - 6, y - 9, 12, 12, 2, '#2f6fe0');
    dot(c, x, y - 9, 3, '#d8262e', '#111');
    fitting(c, x, y + 5, '#c9a13b', 3.4);
  }

  function intercooler(c, x, y, w, h, level) {
    const th = h * [0.6, 0.74, 0.87, 1][level];
    const top = y + (h - th) / 2;
    block(c, x + 9, top, w - 18, th, 2, ['#565c68', '#6f7787', '#2f63b8', '#2f7bff'][level]);
    c.fillStyle = 'rgba(0,0,0,.45)';
    for (let i = x + 13; i < x + w - 12; i += 3.4) c.fillRect(i, top + 2, 1.5, th - 4);
    c.fillStyle = 'rgba(255,255,255,.16)';
    for (let j = top + 6; j < top + th - 3; j += 7) c.fillRect(x + 10, j, w - 20, 1);
    const tank = level >= 3 ? '#d5dbe6' : level >= 1 ? '#aab1bd' : '#3a3e47';
    block(c, x, top - 2, 11, th + 4, 4, tank, true);
    block(c, x + w - 11, top - 2, 11, th + 4, 4, tank, true);
    if (level >= 1) label(c, ['', 'FMIC', 'FMIC PRO', 'RACE CORE'][level], x + w / 2, top + th / 2, 9.5, '#fff');
  }

  // Drawn rightward from x, centred on y + 18.
  function airFilter(c, x, y, level) {
    if (level === 0) {
      block(c, x - 8, y - 2, 62, 40, 8, '#1d1f25');
      c.fillStyle = 'rgba(255,255,255,.08)';
      for (let i = 0; i < 4; i++) c.fillRect(x - 2, y + 5 + i * 8, 50, 2);
      label(c, 'AIRBOX', x + 23, y + 18, 8, '#8d95a8');
      return;
    }
    const color = ['', '#3a3e47', '#d8262e', '#2250c8'][level];
    const len = level === 3 ? 60 : level === 2 ? 52 : 42, r = level === 3 ? 22 : level === 2 ? 19 : 16;
    c.beginPath();
    c.moveTo(x, y + 18 - r * 0.68); c.lineTo(x + len - 8, y + 18 - r); c.lineTo(x + len - 8, y + 18 + r); c.lineTo(x, y + 18 + r * 0.68); c.closePath();
    paint(c, metal(c, x, y + 18 - r, len, r * 2, color), 'rgba(0,0,0,.7)');
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.2;
    for (let i = x + 5; i < x + len - 10; i += 4.5) { c.beginPath(); c.moveTo(i, y + 18 - r * 0.8); c.lineTo(i, y + 18 + r * 0.8); c.stroke(); }
    block(c, x + len - 9, y + 18 - r - 2, 10, r * 2 + 4, 3, level === 3 ? '#d5dbe6' : '#2a2d35', true);
    coupler(c, x - 11, y + 8, 12, 20);
  }

  // ---------- turbochargers and blowers ----------
  function snail(c, r) {
    c.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU, q = r * (0.8 + 0.24 * (i / 48));
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
    }
    c.lineTo(r * 1.55, 0); c.lineTo(r * 1.55, -r * 0.42); c.lineTo(r * 0.7, -r * 0.45);
    c.closePath();
  }
  // Where the pipes leave each housing: compressor upward, turbine downward.
  const compOut = (x, y, r) => [x - 0.21 * r, y - 1.5 * r];
  const turbOut = (x, y, r) => [x + 0.21 * r, y + 1.5 * r];
  function housing(c, x, y, r, spin, skin, throat) {
    c.save();
    c.translate(x, y);
    c.rotate(spin);
    snail(c, r);
    c.restore();
    paint(c, radial(c, x - r * 0.35, y - r * 0.4, r * 0.1, r * 1.7, [[0, tone(skin, 0.65)], [0.45, skin], [1, tone(skin, -0.55)]]), 'rgba(0,0,0,.75)');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; bolt(c, x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74, Math.max(1.5, r * 0.08)); }
    dot(c, x, y, r * 0.6, '#0b0c10');
    c.beginPath(); c.arc(x, y, r * 0.6, 0, TAU); c.strokeStyle = throat; c.lineWidth = r * 0.1; c.stroke();
  }
  function compressor(c, x, y, r, level) {
    const skin = ['#8b93a3', '#b4bccb', '#cbd2de', '#e2e7f0'][level];
    const [ox, oy] = compOut(x, y, r);
    block(c, ox - r * 0.27, oy - 3, r * 0.54, 8, 2, skin);
    housing(c, x, y, r, -Math.PI / 2, skin, tone(skin, 0.4));
    if (level === 3) { c.beginPath(); c.arc(x, y, r * 0.71, 0, TAU); c.strokeStyle = '#2f7bff'; c.lineWidth = 2.2; c.stroke(); }
  }
  function turbine(c, x, y, r) {
    const [ox, oy] = turbOut(x, y, r);
    block(c, ox - r * 0.3, oy - 5, r * 0.6, 8, 2, '#7a5344');
    housing(c, x, y, r, Math.PI / 2, '#85584a', '#a8775f');
  }
  function turboWheel(c, x, y, r, angle, hot) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const q = r * 0.53;
    for (let i = 0; i < 11; i++) {
      c.rotate(TAU / 11);
      c.beginPath(); c.moveTo(0, -q * 0.18); c.quadraticCurveTo(q * 0.55, -q * 0.55, q, -q * 0.1); c.quadraticCurveTo(q * 0.5, -q * 0.2, 0, q * 0.12);
      paint(c, linear(c, 0, -q * 0.5, q, 0, hot ? [[0, '#3a2a24'], [1, '#a3796a']] : [[0, '#8d95a5'], [1, '#f2f5fb']]));
    }
    dot(c, 0, 0, q * 0.27, hot ? '#6e5048' : '#c3cad6', '#222');
    c.restore();
  }
  // Centre housing that carries the shaft between the two wheels.
  function chra(c, x, y0, y1) {
    block(c, x - 8, y0, 16, y1 - y0, 3, '#6e747f', true);
    for (let y = y0 + 6; y < y1 - 4; y += 5) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - 8, y, 16, 1.4); }
  }
  // Roots or twin-screw blower with its snout pulley on the left. `dark` is the one it came with.
  function blower(c, x, y, w, h, dark, type) {
    const skin = dark ? '#3b3f49' : '#c3cad6';
    if (type === 'screw') {
      rr(c, x, y + h * 0.04, w, h * 0.96, h * 0.34); paint(c, metal(c, x, y, w, h, skin), 'rgba(0,0,0,.75)');
      // The two meshing rotors, seen through the cutaway.
      for (const [row, twist] of [[0.44, 1], [0.7, -1]]) {
        const top = y + h * row, tall = h * 0.24;
        rr(c, x + 9, top, w - 18, tall, tall / 2); paint(c, '#15161c');
        c.save(); c.clip();
        c.strokeStyle = '#c9d0dc'; c.lineWidth = 2.6;
        for (let i = x; i < x + w + 12; i += 9) { c.beginPath(); c.moveTo(i, top); c.lineTo(i + 9 * twist, top + tall); c.stroke(); }
        c.restore();
      }
      label(c, 'TWIN SCREW', x + w / 2, y + h * 0.23, Math.min(10, w / 11), dark ? '#fff' : '#15161a');
    } else {
      rr(c, x, y + h * 0.18, w, h * 0.82, 7); paint(c, metal(c, x, y, w, h, skin), 'rgba(0,0,0,.75)');
      c.fillStyle = 'rgba(0,0,0,.3)';
      for (let i = x + 14; i < x + w - 10; i += 9) c.fillRect(i, y + h * 0.3, 3, h * 0.58);
      rr(c, x + w * 0.1, y, w * 0.8, h * 0.3, 6); paint(c, metal(c, x, y, w, h * 0.3, '#b3121d'), 'rgba(0,0,0,.75)');
      label(c, 'SUPERCHARGED', x + w / 2, y + h * 0.16, Math.min(10, w / 12));
    }
    block(c, x - 14, y + h * 0.36, 16, h * 0.4, 3, '#8d95a5', true);
  }

  // The can that works a turbo's built-in wastegate, with its push rod.
  function actuator(c, x, y, r) {
    tube(c, `M ${x} ${y} L ${x + r * 1.5} ${y + r * 2.6}`, 2.2, '#c3cad6');
    dot(c, x, y, r, metal(c, x - r, y - r, r * 2, r * 2, '#aab1bd'), '#111');
    dot(c, x, y, r * 0.42, '#d2a738', '#111');
  }
  // External wastegate: a diaphragm cap over its valve body. `big` is the 60 mm one.
  function wastegate(c, x, y, big) {
    const r = big ? 12 : 9;
    block(c, x - r * 0.6, y - 2, r * 1.2, r * 1.2, 2, '#85584a', true);
    block(c, x - r, y - r - 1, r * 2, r, r * 0.45, big ? '#23262e' : '#c3cad6');
    block(c, x - r * 0.45, y - r - 6, r * 0.9, 6, 2, big ? '#e0b445' : '#d8262e');
    label(c, big ? '60' : '44', x, y - r / 2 - 0.5, 8, big ? '#fff' : '#15161a');
  }
  // Blow-off valve around (x, y). type: 0 recirculating, 1 to atmosphere, 2 blanked off.
  function bov(c, x, y, type) {
    if (type === 2) {
      block(c, x - 9, y + 2, 18, 8, 2, '#2a2d35');
      bolt(c, x - 5, y + 6, 1.8); bolt(c, x + 5, y + 6, 1.8);
      return;
    }
    if (type === 0) tube(c, `M ${x - 5} ${y - 1} C ${x - 18} ${y - 2} ${x - 22} ${y + 6} ${x - 22} ${y + 18}`, 5, '#20222a');
    else {
      c.beginPath(); c.moveTo(x + 6, y - 6); c.lineTo(x + 19, y - 10); c.lineTo(x + 19, y + 6); c.lineTo(x + 6, y + 2); c.closePath();
      paint(c, metal(c, x + 6, y - 10, 13, 16, '#dfe4ee'), '#111');
      c.beginPath(); c.ellipse(x + 19, y - 2, 2.6, 8, 0, 0, TAU); paint(c, '#0b0c10', '#eef2f9', 1.2);
    }
    dot(c, x, y - 2, 9.5, metal(c, x - 10, y - 12, 20, 20, type ? '#2f6fe0' : '#3a3e47'), '#0b0c10');
    dot(c, x, y - 2, 3.6, type ? '#dbe6ff' : '#8d95a5', '#111');
  }
  // Oil cooler core and its two fittings; a dry sump adds its own tank.
  function oilCooler(c, x, y, level) {
    const w = level === 1 ? 44 : 56, h = level === 1 ? 18 : 28;
    block(c, x, y, w, h, 3, ['', '#565c68', '#2f63b8', '#2f63b8'][level]);
    c.fillStyle = 'rgba(0,0,0,.45)';
    for (let i = x + 9; i < x + w - 8; i += 3.2) c.fillRect(i, y + 2, 1.4, h - 4);
    block(c, x - 2, y - 1, 8, h + 2, 3, '#aab1bd', true);
    block(c, x + w - 6, y - 1, 8, h + 2, 3, '#aab1bd', true);
    fitting(c, x + w + 2, y + 5, '#d8262e', 3); fitting(c, x + w + 2, y + h - 5, '#2f7bff', 3);
    label(c, 'OIL', x + w / 2, y + h / 2 + 0.5, 10, '#fff');
    if (level === 3) {
      block(c, x + w + 8, y - 18, 22, h + 22, 9, '#c3cad6', true);
      dot(c, x + w + 19, y - 19, 4, '#d8262e', '#111');
      label(c, 'DRY', x + w + 19, y - 3, 8, '#15161a'); label(c, 'SUMP', x + w + 19, y + 6, 8, '#15161a');
    }
  }
  // Water or water-methanol tank for the injection kit.
  function waterTank(c, x, y, level) {
    rr(c, x, y + 7, 28, 40, 6); paint(c, 'rgba(200,225,255,.16)', 'rgba(220,235,255,.65)', 1.2);
    rr(c, x + 2, y + 18, 24, 27, 4); paint(c, level === 2 ? '#c2378f' : '#2a86d9');
    block(c, x + 8, y, 12, 9, 2, '#23262e', true);
    label(c, level === 2 ? 'W/M' : 'H2O', x + 14, y + 31, 10, '#fff');
  }
  // Capacitor-discharge ignition box.
  function cdi(c, x, y) {
    block(c, x, y, 54, 22, 4, '#c4101c');
    c.fillStyle = 'rgba(0,0,0,.3)';
    for (let i = 0; i < 5; i++) c.fillRect(x + 6 + i * 4, y + 3, 1.6, 16);
    label(c, 'CDI', x + 40, y + 11.5, 10, '#fff');
  }
  // A head stud with its washer and nut, standing on the joint at (x, y).
  function stud(c, x, y) {
    c.fillStyle = '#c3cad6'; c.fillRect(x - 1.6, y - 14, 3.2, 14);
    block(c, x - 5.5, y - 3, 11, 3, 1, '#c3cad6');
    block(c, x - 4, y - 10, 8, 7, 1.5, '#e0b445');
  }

  // ---------- exhaust ----------
  // `level` is the exhaust; `mf` the muffler: 0 stock, 1 sport, 2 deleted (a straight pipe).
  // Radius of the tail pipe on the end of the muffler, where its flames start.
  const bore = (level, mf) => [5, 6.5, 8, 9.5][level] + (mf === 2 ? 2 : 0);
  function muffler(c, x, y, w, level, mf) {
    const h = [20, 22, 25, 27][level];
    const color = ['#5a544c', '#7d8491', '#c3cad6', '#a59ab8'][level];
    if (mf === 2) {
      tube(c, `M ${x} ${y} L ${x + w - 16} ${y}`, h * 0.5, color);
      clampBand(c, x + 9, y, 0, h * 0.55); clampBand(c, x + (w - 18) * 0.62, y, 0, h * 0.55);
    } else {
      block(c, x, y - h / 2, w - 18, h, h / 2, color);
      for (let i = 1; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + i * ((w - 18) / 4), y - h / 2 + 1, 1.5, h - 2); }
      if (mf === 1) {
        block(c, x + (w - 18) * 0.3, y - h / 2 + 2, (w - 18) * 0.4, h - 4, 3, '#b81a24');
        label(c, 'SPORT', x + (w - 18) / 2, y + 0.5, 9, '#fff');
      }
    }
    const tr = bore(level, mf);
    block(c, x + w - 20, y - tr, 19, tr * 2, 2, level === 3 ? '#8a7ad0' : level === 0 ? '#6b665e' : '#c3cad6');
    if (level === 3) { c.fillStyle = linear(c, x + w - 18, 0, x + w - 1, 0, [[0, 'rgba(230,180,80,0)'], [0.45, 'rgba(190,90,200,.6)'], [1, 'rgba(60,120,255,.85)']]); c.fillRect(x + w - 18, y - tr, 17, tr * 2); }
    c.beginPath(); c.ellipse(x + w - 1, y, 3, tr, 0, 0, TAU); paint(c, '#08090c', level === 3 ? '#4f8cff' : '#dfe4ee', 1.4);
  }
  // Catalytic converter (stock and street) or a polished resonator.
  function cat(c, x, y, w, level) {
    block(c, x, y - 11, w, 22, 9, level >= 2 ? '#c3cad6' : '#8a9099');
    c.fillStyle = 'rgba(0,0,0,.28)';
    for (let i = x + 7; i < x + w - 6; i += 5) c.fillRect(i, y - 10, 1.6, 20);
    clampBand(c, x, y, 0, 14);
    clampBand(c, x + w, y, 0, 14);
  }
  const headerSkin = (c, level, x0, y0, x1, y1) => (level < 3
    ? ['#5a4438', '#7b818c', '#b9c0cc'][level]
    : linear(c, x0, y0, x1, y1, [[0, '#d9b36a'], [0.25, '#b0663f'], [0.5, '#7a4fa8'], [0.72, '#3d67c8'], [1, '#aab4c6']]));

  // ---------- fuel, spark, oil ----------
  function fuelPump(c, x, y, level) {
    const color = ['#5b616c', '#2f6fe0', '#b81a24', '#d2a738'][level];
    block(c, x, y + 8, 22, 34, 7, color, true);
    block(c, x + 4, y + 2, 14, 8, 2, '#23262e', true);
    fitting(c, x + 11, y, '#c3cad6', 3.6);
    label(c, 'FUEL', x + 11, y + 21, 7, level === 3 ? '#15161a' : '#fff');
    label(c, ['', '550', '1000', '2200'][level], x + 11, y + 31, 7, level === 3 ? '#15161a' : '#fff');
  }
  function distributor(c, x, y) {
    block(c, x - 8, y - 2, 16, 12, 3, '#8d95a5', true);
    rr(c, x - 12, y - 15, 24, 15, 7); paint(c, metal(c, x - 12, y - 15, 24, 15, '#2a2d35'), '#000');
    for (let i = -1; i <= 1; i++) block(c, x + i * 7 - 2.5, y - 20, 5, 7, 1.5, '#1d1f25', true);
  }
  // Coil-on-plug.
  function coil(c, x, y) {
    block(c, x - 5.5, y, 11, 9, 2, '#1b1d24');
    block(c, x - 3, y - 4, 6, 5, 1, '#9aa2b0', true);
  }
  function plugBoot(c, x, y) {
    rr(c, x - 3.4, y - 9, 6.8, 11, 2.6); paint(c, '#15161b', '#000');
    c.fillStyle = '#9aa2b0'; c.fillRect(x - 3.4, y - 1, 6.8, 1.8);
  }
  // The sump, cut open: a frame around the window the oil is seen through.
  const sumpWindow = (x0, x1, y, h) => [x0 + 14, y + 5, x1 - x0 - 28, h - 10];

  function oilPan(c, x0, x1, y, h) {
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineTo(x1 - 9, y + h - 5);
    c.quadraticCurveTo(x1 - 11, y + h, x1 - 18, y + h); c.lineTo(x0 + 18, y + h);
    c.quadraticCurveTo(x0 + 11, y + h, x0 + 9, y + h - 5); c.closePath();
    paint(c, metal(c, x0, y, x1 - x0, h, '#3c414c'), 'rgba(0,0,0,.75)', 1.3);
    const [wx, wy, ww, wh] = sumpWindow(x0, x1, y, h);
    rr(c, wx - 2, wy - 2, ww + 4, wh + 4, 8); paint(c, '#c3cad6', 'rgba(0,0,0,.7)');
    rr(c, wx, wy, ww, wh, 6); paint(c, '#0a0b0f');
    for (let x = x0 + 8; x <= x1 - 8; x += (x1 - x0 - 16) / 6) bolt(c, x, y + 2.6, 1.6);
    dot(c, x1 - 9, y + h * 0.62, 2.8, '#c9a13b', '#111');
  }

  const RESTING = { tilt: 0, vel: 0, phase: 0, churn: 0, level: 1 };
  const frac = (v) => v - Math.floor(v);

  /*
   * The oil itself. `o` comes from the engine view: tilt (-1..1) and vel are the slosh, churn (0..1) is
   * how hard the crank is whipping it, phase runs the ripples, level drops to nearly nothing once blown.
   */
  function oil(c, x0, x1, y, h, o) {
    o = o || RESTING;
    const [wx, wy, ww, wh] = sumpWindow(x0, x1, y, h);
    const t = o.phase, churn = o.churn, stir = Math.min(1.6, Math.abs(o.vel));
    // The pump lifts oil into the engine, so the level falls as the revs climb.
    const rest = wy + wh * (1 - (0.66 - 0.17 * churn) * o.level);
    const surface = (px) => {
      const u = (px - wx) / ww;
      const s = rest + o.tilt * (u - 0.5) * wh * 0.85 +
        Math.sin(u * ww * 0.055 + t) * (0.7 + churn * 2.3 + stir * 1.4) +
        Math.sin(u * ww * 0.13 - t * 1.7) * (0.35 + churn * 1.4) +
        Math.sin(u * 7 - t * 0.7) * stir * 2.2;
      return Math.max(wy + 1.5, Math.min(wy + wh - 1.5, s));
    };
    const wave = () => { for (let px = wx; px < wx + ww; px += 5) c.lineTo(px, surface(px)); c.lineTo(wx + ww, surface(wx + ww)); };
    c.save();
    rr(c, wx, wy, ww, wh, 6); c.clip();
    // Pick-up pipe and its strainer, seen through the oil.
    c.strokeStyle = '#5b616c'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(wx + ww * 0.3, wy - 2); c.lineTo(wx + ww * 0.3, wy + wh - 6); c.lineTo(wx + ww * 0.37, wy + wh - 5); c.stroke();
    rr(c, wx + ww * 0.355, wy + wh - 8, 18, 6, 2); paint(c, '#8d95a5', '#111');
    c.beginPath(); c.moveTo(wx, wy + wh); wave(); c.lineTo(wx + ww, wy + wh); c.closePath();
    c.fillStyle = linear(c, 0, rest - 5, 0, wy + wh, [[0, 'rgba(255,196,62,.93)'], [0.3, 'rgba(208,136,14,.93)'], [1, 'rgba(96,54,4,.95)']]);
    c.fill();
    c.beginPath(); wave();
    c.strokeStyle = 'rgba(255,236,176,.9)'; c.lineWidth = 1.3; c.stroke();
    // Air whipped into it rises back out.
    const bubbles = Math.round(3 + churn * 22);
    c.strokeStyle = 'rgba(255,240,196,.62)'; c.lineWidth = 0.8;
    for (let i = 0; i < bubbles; i++) {
      const bx = wx + frac(i * 0.618 + t * 0.011 * (1 + (i % 3))) * ww;
      const top = surface(bx) + 2, deep = wy + wh - 2 - top;
      if (deep <= 2) continue;
      const by = top + (1 - frac(i * 0.371 + t * (0.05 + (i % 4) * 0.014))) * deep;
      c.beginPath(); c.arc(bx, by, 0.7 + (i % 3) * 0.45, 0, TAU); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(wx + 8, wy + 2, ww - 16, 1.4);
    c.restore();
    // The crank throws droplets up out of it, and they fall back.
    const throwing = Math.max(churn, stir * 0.5) * o.level;
    if (throwing > 0.08) {
      c.fillStyle = `rgba(232,164,30,${Math.min(0.92, 0.3 + throwing)})`;
      for (let i = 0; i < Math.round(throwing * 22); i++) {
        const run = t * 0.21 + i * 0.381, p = frac(run);
        const u = frac(i * 0.7548 + Math.floor(run) * 0.317);
        const bx = wx + 6 + u * (ww - 12) + (frac(i * 0.29) - 0.5) * 26 * p;
        const rise = (9 + throwing * 34 * (0.35 + frac(i * 0.53))) * 4 * p * (1 - p);
        const r = 0.9 + frac(i * 0.83) * 1.7;
        c.beginPath(); c.ellipse(bx, surface(bx) - rise, r * 0.8, r * (1 + Math.abs(0.5 - p)), 0, 0, TAU); c.fill();
      }
    }
    // A thin skin of oil still draining down the inside of the pan.
    c.strokeStyle = `rgba(214,146,24,${0.25 + 0.3 * churn})`; c.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const dx = wx + 5 + (i / 3) * (ww - 10);
      c.beginPath(); c.moveTo(dx, wy); c.lineTo(dx, wy + frac(t * 0.07 + i * 0.3) * Math.max(0, surface(dx) - wy)); c.stroke();
    }
  }

  // ---------- individual throttle bodies ----------
  // Velocity stack: bell mouth on top at (x, top), neck running down.
  function trumpet(c, x, top, w, h, color) {
    c.beginPath();
    c.moveTo(x - w, top);
    c.quadraticCurveTo(x - w * 0.46, top + 3, x - w * 0.46, top + h);
    c.lineTo(x + w * 0.46, top + h);
    c.quadraticCurveTo(x + w * 0.46, top + 3, x + w, top);
    c.closePath();
    paint(c, metal(c, x - w, top, w * 2, h, color, true), '#0b0c10');
    c.beginPath(); c.ellipse(x, top, w, w * 0.3, 0, 0, TAU); paint(c, '#0b0c10', tone(color, 0.6), 1.3);
  }
  // Butterfly plate in a throttle bore; it swings open with the pedal.
  function butterfly(c, x, y, r, open) {
    dot(c, x, y, r, '#0d0f14', '#c3cad6');
    c.save();
    c.translate(x, y);
    c.rotate(open * 1.4 - 0.1);
    c.fillStyle = '#d2a738';
    c.fillRect(-r + 0.8, -1.3, 2 * r - 1.6, 2.6);
    c.restore();
    bolt(c, x, y, 1.4);
  }
  function throttleBody(c, x, y, r, open, level) {
    const lv = level || 0, q = r + lv * 1.1;
    block(c, x - q - 4, y - q - 3, 2 * q + 8, 2 * q + 6, 4, ['#aab1bd', '#c9d0dc', '#dfe4ee', '#23262e'][lv]);
    butterfly(c, x, y, q, open);
    if (lv) { c.beginPath(); c.arc(x, y, q + 1.2, 0, TAU); c.strokeStyle = ['', '#8ecbff', '#2f7bff', '#e0262e'][lv]; c.lineWidth = 2; c.stroke(); }
  }

  // Gearbox with its shifter, output shaft and, on AWD cars, a transfer case. Drawn around crank height y.
  function gearbox(c, x, y, w, level, awd, speeds) {
    const skin = ['#656b76', '#656b76', '#2b2e36', '#8a6d1f'][level];
    tube(c, `M ${x + w - 4} ${y} L 640 ${y}`, 9, '#8d95a5');
    c.beginPath();
    c.moveTo(x, y - 40); c.lineTo(x + w * 0.3, y - 40); c.lineTo(x + w, y - 22); c.lineTo(x + w, y + 24); c.lineTo(x + w * 0.3, y + 32); c.lineTo(x, y + 36);
    c.closePath();
    paint(c, metal(c, x, y - 40, w, 76, skin), 'rgba(0,0,0,.75)');
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 2;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + (w * i) / 4, y - 36 + i * 3); c.lineTo(x + (w * i) / 4, y + 28 - i); c.stroke(); }
    [[5, -34], [5, 30], [w - 6, -16], [w - 6, 18]].forEach(([dx, dy]) => bolt(c, x + dx, y + dy));
    const stick = level === 0 ? 24 : 15;
    tube(c, `M ${x + w * 0.55} ${y - 31} L ${x + w * 0.6} ${y - 31 - stick}`, 3.4, '#c3cad6');
    dot(c, x + w * 0.6, y - 33 - stick, 5.4, level === 3 ? '#d8262e' : '#17181d', '#8d95a5');
    const tag = speeds ? speeds + '-SPEED' + ['', ' SHORT', ' DOG', ' SEQ'][level] : ['GEARBOX', 'SHORT SHIFT', 'DOG BOX', 'SEQUENTIAL'][level];
    rr(c, x + w * 0.12, y - 7, w * 0.76, 14, 2); paint(c, level === 3 ? '#f2c200' : level === 2 ? '#b81a24' : 'rgba(0,0,0,.45)');
    label(c, tag, x + w / 2, y + 0.5, 8.5, level === 3 ? '#15161a' : '#fff');
    if (awd) {
      block(c, x + w * 0.2, y + 30, w * 0.55, 18, 4, '#4c525e');
      label(c, 'AWD', x + w * 0.47, y + 39, 9);
    }
  }

  // A raised name plate.
  function plate(c, text, x, y, size) {
    c.font = `italic 800 ${size || 12}px "Saira Condensed", sans-serif`;
    const w = c.measureText(text).width + 24, h = (size || 12) + 9;
    rr(c, x - w / 2, y - h / 2, w, h, h / 2);
    paint(c, linear(c, 0, y - h / 2, 0, y + h / 2, [[0, '#f0c54a'], [0.55, '#c99a1c'], [1, '#8a6608']]), '#3a2c05', 1.2);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#2a1f02';
    c.fillText(text, x, y + 0.5);
  }

  const FLY = ['#3f434d', '#6e747f', '#9aa2b0', '#cdd4e0'];
  const PLATE = ['#3a3d45', '#8a5a34', '#b81a24', '#c9a13b'];

  // ---------- the moving heart of the engine ----------
  const PISTON = [
    { body: '#c9c2ae', crown: '#d8d1bd' },
    { body: '#aeb5c1', crown: '#c3cad6', coat: '#3a3d45' },
    { body: '#c3cad6', crown: '#2f6fe0' },
    { body: '#dbe1ec', crown: '#d2a738', coat: '#17181d' },
  ];
  // Drawn upright around its pin at (0, 0); the crown is toward -y.
  function piston(c, w, level, scale) {
    const p = PISTON[level], s = scale || 1;
    const top = -20 * s, bottom = 16 * s;
    c.beginPath();
    c.moveTo(-w / 2, top + 3); c.quadraticCurveTo(-w / 2, top, -w / 2 + 3, top);
    c.lineTo(w / 2 - 3, top); c.quadraticCurveTo(w / 2, top, w / 2, top + 3);
    c.lineTo(w / 2, bottom); c.lineTo(w * 0.24, bottom); c.quadraticCurveTo(0, bottom - 9 * s, -w * 0.24, bottom); c.lineTo(-w / 2, bottom);
    c.closePath();
    paint(c, round(c, -w / 2, top, w, bottom - top, p.body, true), 'rgba(0,0,0,.75)');
    c.fillStyle = round(c, -w / 2, top, w, 4, p.crown, true);
    c.fillRect(-w / 2 + 0.5, top + 0.5, w - 1, 5 * s);
    c.fillStyle = 'rgba(0,0,0,.72)';
    for (let i = 0; i < (level >= 2 ? 3 : 2); i++) c.fillRect(-w / 2 + 0.5, top + (7 + i * 3.6) * s, w - 1, 1.3);
    if (p.coat) { c.fillStyle = p.coat; c.fillRect(-w / 2 + 2, 6 * s, w * 0.2, 9 * s); c.fillRect(w / 2 - 2 - w * 0.2, 6 * s, w * 0.2, 9 * s); }
    dot(c, 0, 0, 5.2 * s, '#3a3e47', '#dfe4ee');
    dot(c, 0, 0, 2.4 * s, '#14161b');
  }

  const ROD = [{ w: 7, c: '#737a86' }, { w: 8.5, c: '#969da9' }, { w: 11, c: '#bcc3cf' }, { w: 11, c: '#a692ba' }];
  function rod(c, x0, y0, x1, y1, level) {
    const r = ROD[level], len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    c.save();
    c.translate(x0, y0);
    c.rotate(a);
    const w = r.w;
    c.beginPath();
    c.moveTo(3, -w * 0.45); c.lineTo(len - 6, -w * 0.72); c.lineTo(len - 6, w * 0.72); c.lineTo(3, w * 0.45);
    c.closePath();
    paint(c, round(c, 0, -w * 0.7, len, w * 1.4, r.c), 'rgba(0,0,0,.7)');
    if (level >= 2) { c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(10, -w * 0.15, len - 23, w * 0.3); }
    dot(c, 0, 0, 6.8, metal(c, -7, -7, 14, 14, r.c), 'rgba(0,0,0,.7)');
    dot(c, len, 0, 11.5, metal(c, len - 11, -11, 22, 22, r.c), 'rgba(0,0,0,.7)');
    dot(c, len, 0, 6.6, '#24272e', '#8d95a5');
    const bolts = level === 3 ? '#e0b445' : '#2a2d35';
    dot(c, len - 2, -9, 2.3, bolts, '#111'); dot(c, len - 2, 9, 2.3, bolts, '#111');
    c.restore();
  }

  const SPRING = ['#9aa0aa', '#f2c200', '#2f7bff', '#e0262e'];
  // A valve hanging along +y from a head: seat at y = 0, stem going up to -len, opened by `lift`.
  function valve(c, lift, len, width, level) {
    c.fillStyle = metal(c, -1.8, -len, 3.6, len, '#aab1bd', true);
    c.fillRect(-1.6, -len + lift, 3.2, len);
    c.beginPath(); c.moveTo(-1.8, lift - 1); c.lineTo(-width / 2, lift + 3); c.lineTo(width / 2, lift + 3); c.lineTo(1.8, lift - 1); c.closePath();
    paint(c, '#c3cad6', 'rgba(0,0,0,.7)');
    const top = -len + 3 + lift, bottom = -7;
    const coil = (dx, color, lw) => {
      c.strokeStyle = color; c.lineWidth = lw; c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo']((i % 2 ? 5.2 : -5.2) + dx, top + ((bottom - top) * i) / 8);
      c.stroke();
    };
    if (level === 3) coil(0.8, '#7d0c14', 2.6);
    coil(0, SPRING[level], 2);
    rr(c, -6.5, -len + lift - 0.5, 13, 3.6, 1); paint(c, level === 3 ? '#e0b445' : '#8d95a5', '#111');
    rr(c, -5.5, -len + lift - 5, 11, 4.6, 1.5); paint(c, '#5b616c', '#111');
  }

  const LOBE = ['#8d939e', '#b9c0cc', '#9a6fd0', '#e0b445'];
  function lobe(c, x, y, angle, base, lift, level) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.arc(0, 0, base, 0.95, TAU - 0.95);
    c.quadraticCurveTo(base + lift * 1.15, -base * 0.34, base + lift, 0);
    c.quadraticCurveTo(base + lift * 1.15, base * 0.34, Math.cos(0.95) * base, Math.sin(0.95) * base);
    c.closePath();
    paint(c, metal(c, -base, -base, base * 2, base * 2, LOBE[level]), 'rgba(0,0,0,.7)');
    dot(c, 0, 0, base * 0.36, '#2a2d35', '#c3cad6');
    c.restore();
  }

  // Lift of each valve at a point (0..720 deg) in the four-stroke cycle; 360 is the spark.
  const inletLift = (phi) => (phi < 190 ? Math.sin((Math.PI * phi) / 190) : 0);
  const exhaustLift = (phi) => (phi > 530 ? Math.sin((Math.PI * (phi - 530)) / 190) : 0);

  // Repeatable scatter, so a flame keeps its shape from frame to frame instead of flickering at random.
  const hash = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  const between = (phi, a, b) => Math.max(0, Math.min(1, (phi - a) / (b - a)));

  // A torn-edged ball of burning gas centred on (x, y).
  function fireball(c, x, y, rx, ry, seed, roll, stops) {
    c.beginPath();
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU, n = i % 22;
      const rough = 0.84 + 0.2 * hash(seed + n) + 0.12 * Math.sin(a * 5 + roll);
      c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rx * rough, y + Math.sin(a) * ry * rough);
    }
    c.closePath();
    // The path is already laid down, so stretching now shapes only the gradient.
    c.save();
    c.translate(x, y);
    c.scale(1, ry / Math.max(1, rx));
    c.fillStyle = radial(c, 0, 0, 0, Math.max(1, rx) * 1.15, stops);
    c.fill();
    c.restore();
  }

  /*
   * Gas in the cylinder, in a box whose top is the head face; phi (0..720) is where the cylinder is in
   * its cycle: fresh mixture in, squeeze, spark at 360, the burn pushing the piston down, then exhaust out.
   */
  function chamber(c, x, y, w, h, phi) {
    if (h <= 0.5) return;
    const left = x - w / 2;
    c.save();
    c.beginPath(); c.rect(left, y, w, h); c.clip();
    if (phi < 190) {
      // Intake: cool mixture and a spray of fuel tumbling in past the open valve.
      c.fillStyle = linear(c, 0, y, 0, y + h, [[0, 'rgba(96,186,255,.34)'], [1, 'rgba(60,130,230,.10)']]);
      c.fillRect(left, y, w, h);
      const t = phi / 190;
      c.fillStyle = 'rgba(196,232,255,.85)';
      for (let i = 0; i < 16; i++) {
        const p = frac(t * 2.4 + hash(i));
        const swirl = Math.sin(p * 5.5 + i) * w * 0.3 * p;
        c.globalAlpha = 0.7 * (1 - p * 0.6);
        c.beginPath(); c.ellipse(left + w * 0.24 + swirl + hash(i + 40) * w * 0.22, y + p * h, 0.9 + hash(i + 7) * 0.8, 1.2 + (1 - p) * 2.2, -0.35, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    } else if (phi < 352) {
      // Compression: the same charge squeezed, getting warm.
      const k = between(phi, 190, 352);
      c.fillStyle = `rgba(${Math.round(70 + 160 * k)},${Math.round(150 - 40 * k)},${Math.round(255 - 90 * k)},${0.13 + 0.4 * k * k})`;
      c.fillRect(left, y, w, h);
      c.fillStyle = `rgba(220,235,255,${0.5 * (1 - k)})`;
      for (let i = 0; i < 12; i++) {
        c.beginPath(); c.arc(left + frac(hash(i) + k * 0.8 * (i % 2 ? 1 : -1) + 1) * w, y + frac(hash(i + 9) + k * 0.4) * h, 0.8, 0, TAU); c.fill();
      }
    } else if (phi < 530) {
      // Power: the flame front races out from the plug, fills the bore, then cools as the piston falls.
      const grow = between(phi, 354, 392), cool = between(phi, 392, 524), seed = Math.floor(x);
      const roll = phi * 0.11;
      const red = (a) => `rgba(${Math.round(150 - 90 * cool)},${Math.round(34 - 14 * cool)},8,${a})`;
      // Hot gas behind everything, turning to soot.
      c.fillStyle = `rgba(${Math.round(210 - 140 * cool)},${Math.round(84 - 50 * cool)},${Math.round(30 - 8 * cool)},${0.25 + 0.55 * grow - 0.42 * cool})`;
      c.fillRect(left, y, w, h);
      const rx = 3 + grow * w * 0.72, ry = 3 + grow * Math.max(w * 0.5, h * 0.95);
      c.globalCompositeOperation = 'lighter';
      fireball(c, x, y + 2 + cool * h * 0.34, rx * (1 + cool * 0.1), ry, seed, roll, [
        [0, `rgba(255,${Math.round(250 - 120 * cool)},${Math.round(225 - 210 * cool)},${1 - cool * 0.55})`],
        [0.34, `rgba(255,${Math.round(196 - 110 * cool)},${Math.round(72 - 60 * cool)},${0.95 - cool * 0.55})`],
        [0.68, `rgba(255,${Math.round(108 - 70 * cool)},16,${0.8 - cool * 0.6})`],
        [1, red(0)]]);
      // Curls of flame rolling around inside it.
      for (let i = 0; i < 5; i++) {
        const a = hash(seed + i * 3) * TAU + roll * (i % 2 ? 0.6 : -0.5);
        const d = (0.25 + 0.5 * hash(seed + i * 7)) * grow;
        const fx = x + Math.cos(a) * w * 0.44 * d, fy = y + h * (0.18 + d * 0.62) + Math.sin(a) * h * 0.16;
        const r = 2 + grow * (4 + 7 * hash(i + seed * 2)) * (1 - cool * 0.3);
        c.fillStyle = radial(c, fx, fy, 0, r, [[0, `rgba(255,${Math.round(214 - 130 * cool)},${Math.round(120 - 100 * cool)},${0.75 * (1 - cool)})`], [1, 'rgba(255,70,0,0)']]);
        c.fillRect(fx - r, fy - r, r * 2, r * 2);
      }
      c.globalCompositeOperation = 'source-over';
      // Dark smoke folding into it late in the stroke.
      if (cool > 0.25) {
        for (let i = 0; i < 6; i++) {
          const fx = left + frac(hash(seed + i) + cool * 0.3 * (i % 2 ? 1 : -1) + 1) * w, fy = y + hash(seed + i + 11) * h, r = 4 + 9 * cool;
          c.fillStyle = radial(c, fx, fy, 0, r, [[0, `rgba(30,20,20,${0.55 * (cool - 0.25)})`], [1, 'rgba(30,20,20,0)']]);
          c.fillRect(fx - r, fy - r, r * 2, r * 2);
        }
      }
      // Liner walls lit by the fire.
      const lit = (1 - cool) * grow;
      c.fillStyle = `rgba(255,190,90,${0.8 * lit})`;
      c.fillRect(left, y, 1.6, h); c.fillRect(left + w - 1.6, y, 1.6, h);
    } else {
      // Exhaust: spent gas driven up and out past the other valve.
      const k = between(phi, 530, 720);
      c.fillStyle = `rgba(120,104,96,${0.34 * (1 - k * 0.6)})`;
      c.fillRect(left, y, w, h);
      for (let i = 0; i < 8; i++) {
        const p = frac(k * 1.8 + hash(i + 5));
        const fx = left + w * (0.55 + 0.35 * hash(i + 21)) - (1 - p) * w * 0.3 * hash(i), fy = y + (1 - p) * h, r = 3 + 6 * hash(i + 2);
        c.fillStyle = radial(c, fx, fy, 0, r, [[0, `rgba(176,162,150,${0.42 * (1 - k)})`], [1, 'rgba(176,162,150,0)']]);
        c.fillRect(fx - r, fy - r, r * 2, r * 2);
      }
    }
    c.restore();
    // The bang itself: a flash that lights the metal around the bore.
    if (phi >= 356 && phi < 408) {
      const k = 1 - between(phi, 362, 408), r = w * 1.15;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = radial(c, x, y + 4, 0, r, [[0, `rgba(255,206,120,${0.55 * k})`], [0.45, `rgba(255,120,30,${0.25 * k})`], [1, 'rgba(255,80,0,0)']]);
      c.fillRect(x - r, y + 4 - r, r * 2, r * 2);
      c.restore();
    }
  }

  // A rotor face's burn, spreading from the plug side. k runs 0 (spark) to 1 (burnt out).
  function blaze(c, x, y, r, k, seed) {
    const grow = Math.min(1, k / 0.3), cool = Math.max(0, (k - 0.3) / 0.7), size = 4 + grow * r;
    c.save();
    c.globalCompositeOperation = 'lighter';
    fireball(c, x - cool * r * 0.35, y, size * 0.72, size, seed, k * 14, [
      [0, `rgba(255,${Math.round(248 - 110 * cool)},${Math.round(220 - 205 * cool)},${1 - cool * 0.7})`],
      [0.36, `rgba(255,${Math.round(190 - 100 * cool)},${Math.round(70 - 58 * cool)},${0.92 - cool * 0.7})`],
      [0.7, `rgba(255,${Math.round(100 - 66 * cool)},14,${0.75 - cool * 0.65})`],
      [1, 'rgba(120,20,0,0)']]);
    c.restore();
  }

  // The spark jumping at the plug tip (x, y), from just before top dead centre.
  function spark(c, x, y, phi) {
    if (phi < 346 || phi >= 374) return;
    const k = 1 - between(phi, 360, 374);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = radial(c, x, y + 2, 0, 11, [[0, `rgba(235,246,255,${k})`], [0.35, `rgba(120,188,255,${0.8 * k})`], [1, 'rgba(60,120,255,0)']]);
    c.fillRect(x - 11, y - 9, 22, 22);
    c.strokeStyle = `rgba(214,236,255,${k})`; c.lineWidth = 1.1; c.lineJoin = 'miter';
    for (let b = 0; b < 3; b++) {
      const seed = Math.floor(phi / 4) * 7 + b * 13;
      c.beginPath(); c.moveTo(x, y);
      let px = x, py = y;
      for (let i = 1; i <= 3; i++) {
        px = x + (b - 1) * i * 2.6 + (hash(seed + i) - 0.5) * 5; py = y + i * 2.4 + (hash(seed + i + 3) - 0.5) * 2.4;
        c.lineTo(px, py);
      }
      c.stroke();
    }
    c.restore();
  }

  G.ENGKIT = {
    W, H, TAU, RAD, FLY, PLATE, LOBE, shade, rr, paint, dot, metal, round, block, bolt, label,
    pathLength, tube, braid, loom, wire, clampBand, coupler, fitting, gear,
    radiator, fans, reservoir, ecu, bottle, solenoid, intercooler, airFilter,
    snail, compressor, turbine, turboWheel, chra, blower, compOut, turbOut,
    actuator, wastegate, bov, oilCooler, waterTank, cdi, stud,
    bore, muffler, cat, headerSkin, fuelPump, distributor, coil, plugBoot, oilPan, trumpet, butterfly, throttleBody,
    gearbox, plate, piston, rod, valve, lobe, inletLift, exhaustLift, chamber, spark, blaze, oil, setSpinBlur,
  };
})(window.G);
