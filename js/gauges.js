/* One-piece instrument cluster: tach ring, redline, shift lights, speed, gear, boost and nitrous. */
(function (G) {
  'use strict';
  const { canvas, linear, radial } = G.RENDER;
  const TAU = Math.PI * 2;
  const rad = (d) => (d * Math.PI) / 180;
  const A0 = 135, SWEEP = 270;
  const R = 70;
  const PAD = 26;
  const faces = new Map();

  function ringArc(c, r, a0, a1, width, style, cap) {
    c.beginPath();
    c.arc(0, 0, r, rad(a0), rad(a1));
    c.lineWidth = width;
    c.lineCap = cap || 'butt';
    c.strokeStyle = style;
    c.stroke();
  }

  function face(max, red, res) {
    const key = [max, red, res].join();
    if (faces.has(key)) return faces.get(key);
    const size = (R + PAD) * 2;
    const cv = canvas(size * res, size * res);
    const c = cv.getContext('2d');
    c.setTransform(res, 0, 0, res, (size / 2) * res, (size / 2) * res);

    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = 18 * res;
    c.shadowOffsetY = 5 * res;
    c.beginPath(); c.arc(0, 0, R + 5, 0, TAU);
    c.fillStyle = '#0a0c12'; c.fill();
    c.shadowColor = 'transparent';

    ringArc(c, R + 3.2, 0, 360, 4, linear(c, -R, -R, R, R, [[0, '#e8ecf6'], [0.3, '#4a5062'], [0.55, '#aab1c4'], [0.8, '#2a2f3e'], [1, '#7b8298']]));
    c.beginPath(); c.arc(0, 0, R + 1, 0, TAU);
    c.fillStyle = radial(c, 0, -20, 0, R + 10, [[0, '#1d2233'], [0.65, '#0d101a'], [1, '#07090f']]);
    c.fill();

    const at = (rpm) => A0 + (SWEEP * rpm) / max;
    ringArc(c, R - 6, A0, A0 + SWEEP, 7, 'rgba(255,255,255,.07)');
    ringArc(c, R - 6, at(red), A0 + SWEEP, 7, 'rgba(255,40,60,.5)');
    ringArc(c, R - 1.5, at(red), A0 + SWEEP, 2, '#ff2e45');

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let v = 0; v <= max; v += 500) {
      const a = rad(at(v)), major = v % 1000 === 0;
      c.beginPath();
      c.moveTo(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2));
      c.lineTo(Math.cos(a) * (R - (major ? 11 : 7)), Math.sin(a) * (R - (major ? 11 : 7)));
      c.lineWidth = major ? 1.8 : 0.9;
      c.strokeStyle = v >= red ? '#ff6b7a' : 'rgba(235,240,255,.85)';
      c.stroke();
      if (major && (max <= 10000 || v % 2000 === 0)) {
        c.fillStyle = v >= red ? '#ff6b7a' : '#c4cbe0';
        c.font = '700 10px "Saira Condensed", sans-serif';
        c.fillText(String(v / 1000), Math.cos(a) * (R - 18), Math.sin(a) * (R - 18));
      }
    }
    const out = { cv, size };
    faces.set(key, out);
    return out;
  }

  /*
   * d: rpm, max, red, speed, unit, gear, boost (0..1 or null), bar, temp (°C, optional), nos (0..1 or null), lights (0..1), flash, damage (0..1 or null), time
   */
  function draw(ctx, cx, cy, d) {
    const res = Math.abs(ctx.getTransform().a) || 1;
    const f = face(d.max, d.red, res);
    ctx.save();
    ctx.drawImage(f.cv, cx - f.size / 2, cy - f.size / 2, f.size, f.size);
    ctx.translate(cx, cy);

    const frac = Math.max(0, Math.min(1, d.rpm / d.max));
    const end = A0 + SWEEP * frac;
    const hot = d.rpm >= d.red;
    ctx.globalAlpha = 0.25;
    ringArc(ctx, R - 6, A0, end, 13, hot ? '#ff2e45' : '#37c8ff');
    ctx.globalAlpha = 1;
    ringArc(ctx, R - 6, A0, end, 7, hot ? '#ff2e45' : linear(ctx, -R, R, R, -R, [[0, '#1f7bff'], [0.55, '#4fe3ff'], [1, '#ffffff']]));

    const a = rad(end);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (R - 28), Math.sin(a) * (R - 28));
    ctx.lineTo(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1));
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,46,69,.35)'; ctx.stroke();
    ctx.lineWidth = 2.6; ctx.strokeStyle = '#ff2e45'; ctx.stroke();

    // Boost fills up the left inner arc, nitrous drains down the right one.
    const inner = (from, to, fillFrom, fillTo, color, label, lx) => {
      ringArc(ctx, R - 31, from, to, 3.5, 'rgba(255,255,255,.09)', 'round');
      if (fillTo - fillFrom > 0.5) ringArc(ctx, R - 31, fillFrom, fillTo, 3.5, color, 'round');
      ctx.fillStyle = color;
      ctx.font = '700 7.5px "Saira Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, lx, -23);
    };
    const level = (v) => Math.max(0, Math.min(1, v));
    if (d.boost !== null) inner(148, 212, 148, 148 + 64 * level(d.boost), '#4fe3ff', d.bar.toFixed(1) + ' BAR', -15);
    if (d.nos !== null) inner(-32, 32, 32 - 64 * level(d.nos), 32, '#b57bff', 'NOS', 15);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.transform(1, 0, -0.12, 1, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.font = '800 40px "Saira Condensed", sans-serif';
    ctx.fillText(String(Math.round(d.speed)), 1, 11);
    ctx.restore();
    ctx.fillStyle = '#8b94ae';
    ctx.font = '700 8.5px "Saira", sans-serif';
    ctx.fillText(d.unit, 0, 22);

    ctx.fillStyle = hot ? '#ff2e45' : '#161b2a';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-15, 34, 30, 30, 7);
    else ctx.rect(-15, 34, 30, 30);
    ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.stroke();
    ctx.fillStyle = hot ? '#fff' : '#ffc53d';
    ctx.font = '800 25px "Saira Condensed", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(d.gear), 0, 50);

    // Shift lights over the top of the ring.
    ringArc(ctx, R + 16, 234, 306, 13, 'rgba(7,9,16,.72)', 'round');
    for (let i = 0; i < 11; i++) {
      const la = rad(234 + i * 7.2);
      const x = Math.cos(la) * (R + 16), y = Math.sin(la) * (R + 16);
      const colour = i < 4 ? '#2ee67a' : i < 8 ? '#ffc53d' : '#ff2e45';
      const on = d.flash ? Math.floor(d.time * 16) % 2 === 0 : i < d.lights * 11;
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, TAU);
      ctx.fillStyle = on ? (d.flash ? '#4f8cff' : colour) : 'rgba(255,255,255,.14)';
      ctx.fill();
      if (on) {
        ctx.globalAlpha = 0.28;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Engine temperature above the readouts, joined by the damage figure once the engine is wearing.
    const hurt = d.damage !== null && d.damage > 0.02;
    const notes = [];
    if (hurt) notes.push('ENGINE ' + Math.round(Math.min(1, d.damage) * 100) + '%');
    if (d.temp !== undefined) notes.push(Math.round(d.temp) + '°C');
    if (notes.length) {
      const blink = Math.floor(d.time * 6) % 2;
      ctx.fillStyle = hurt ? (blink ? '#ff2e45' : '#ffc53d') : d.temp > 108 ? (blink ? '#ff2e45' : '#fff') : d.temp > 98 ? '#ffc53d' : '#8b94ae';
      ctx.font = '800 9px "Saira Condensed", sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(notes.join(' · '), 0, -33);
    }
    ctx.restore();
  }

  G.GAUGES = { draw, R, clear: () => faces.clear() };
})(window.G = window.G || {});
