/*
 * The exhaust of a car: silencer and pipes under the tail, the tips that show, and where flames leave them.
 * Drawn in the car's own coordinates (cm, y up) and placed from its silhouette, so it fits every car.
 */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2;

  // ---------- materials ----------
  // k: { ctx, geo, s, linear, fill, stroke, P, dim }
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
    k.stroke(k.ctx, p, line || 'rgba(0,0,0,.6)', 0.9);
  };
  const chrome = (k, y0, y1) => k.linear(k.ctx, 0, y1, 0, y0, [[0, '#ffffff'], [0.38, '#8b93a4'], [0.62, '#eef2fa'], [1, '#4c525f']]);
  const rod = (k, x0, y0, x1, y1, color, w) => {
    const c = k.ctx;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = color; c.lineWidth = w || 1.1; c.stroke();
  };
  const steel = (k, y, r) => k.linear(k.ctx, 0, y + r, 0, y - r, [[0, '#e2e7f1'], [0.3, '#949bab'], [0.68, '#4a505d'], [1, '#1c1e24']]);
  const burnt = (k, x, len) => k.linear(k.ctx, x, 0, x + len, 0, [[0, '#4a5cff'], [0.28, '#8d43cf'], [0.55, '#d59a45'], [1, '#9aa2b2']]);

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

  // A tip seen from the side: the pipe, then the dark mouth at its end.
  function tipTube(k, x, y, r, len, body, lip) {
    const c = k.ctx;
    poly(k, [[x, y - r], [x + len, y - r * 0.84], [x + len, y + r * 0.84], [x, y + r]], body || chrome(k, y - r, y + r));
    c.beginPath(); c.ellipse(x, y, r * 0.48, r, 0, 0, TAU);
    c.fillStyle = lip || '#e7ebf3'; c.fill();
    c.beginPath(); c.ellipse(x + 0.3, y, r * 0.32, r * 0.74, 0, 0, TAU);
    c.fillStyle = '#050608'; c.fill();
  }

  // ---------- where it goes ----------
  let probe = null;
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

  // The tail tips at each exhaust level as [dx, dy, radius, length] from the tail point, in drawing order.
  // The flames come out of these same numbers, so they can't drift off the pipes.
  const BORES = [[[0, 0, 3.5, 15]], [[0, 0, 4.5, 17]], [[5, -2.6, 3.4, 13], [0, 1, 4.1, 16]], [[-2, 0, 5.8, 21]]];
  const stage = (level) => Math.max(0, Math.min(3, level | 0));

  // Every mouth a flame can leave from, rearmost first, in car coordinates: where it is, its radius
  // and the way it points.
  function openings(geo, s, level) {
    const back = (x, y, r) => ({ x, y, r, dx: -1, dy: 0 });
    if (geo.side) return [back(geo.side[0] - 4, geo.sill - 1, 5)];
    const t = tailAt(geo, s);
    return BORES[stage(level)].map(([dx, dy, r]) => back(t.x + dx, t.y + dy, r)).sort((a, b) => a.x - b.x);
  }

  // ---------- drawing ----------
  // Silencer and pipes under the tail. Drawn only where the body is not, so they tuck in behind it.
  function plumbing(k, level) {
    const { geo, s, ctx } = k;
    if (geo.side) return;
    const lv = stage(level);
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

  // A side-exit system along the sill, as the Viper left the factory.
  function sidePipe(k, level) {
    const { geo } = k, sill = geo.sill, [x0, x1] = geo.side, y = sill - 1;
    const metal = level >= 3 ? burnt(k, x0, x1 - x0) : steel(k, y, 4.4);
    // Down out of the front wing, then back along the sill.
    tube(k, `M ${x1 + 14} ${sill + 15} C ${x1 + 12} ${sill + 2} ${x1 + 6} ${y} ${x1 - 8} ${y}`, 8.4, level >= 3 ? metal : '#6d7482');
    tube(k, `M ${x1 - 6} ${y} L ${x0 + 6} ${y}`, 8.4, metal);
    // Heat shield with its slots.
    solid(k, `M ${x0 + 20} ${y - 5} L ${x1 - 10} ${y - 5} L ${x1 - 6} ${y + 5.4} L ${x0 + 24} ${y + 5.4} Z`, chrome(k, y - 5, y + 5.4));
    for (let x = x0 + 30; x < x1 - 18; x += 11) rod(k, x, y - 1.8, x + 5, y + 2.4, '#22242b', 2.2);
    tipTube(k, x0 - 4, y, 5, 14);
  }

  // The part you see leaving the car.
  function mouths(k, level) {
    const { geo, s, ctx } = k;
    const lv = stage(level);
    if (geo.side) { sidePipe(k, lv); return; }
    const tail = tailAt(geo, s), x = tail.x, y = tail.y;
    // The opening the pipe leaves through, cut into the bumper.
    const half = [4.8, 5.8, 8, 7.2][lv];
    ctx.save();
    ctx.clip(s.body);
    k.fill(ctx, k.P(`M ${x + 9} ${y - half} C ${x + 24} ${y - half} ${x + 24} ${y + half} ${x + 9} ${y + half} C ${x + 3} ${y + half} ${x + 3} ${y - half} ${x + 9} ${y - half} Z`), 'rgba(5,6,8,.92)');
    ctx.restore();
    BORES[lv].forEach(([dx, dy, r, len], i) => {
      // Bright chrome on a factory tip would stand out from a picture's paintwork.
      const dim = k.dim && !lv;
      const skin = dim ? '#2b2f38' : lv === 3 ? burnt(k, x + dx, len) : lv === 2 && !i ? steel(k, y + dy, r) : undefined;
      tipTube(k, x + dx, y + dy, r, len, skin, dim ? '#7d8594' : undefined);
    });
  }

  G.EXHAUST = { openings, plumbing, mouths };
})(window.G = window.G || {});
