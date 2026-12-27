/*
 * The people in the game, drawn by code: Manny the mechanic, Dee at the parts counter and a shopper.
 * A person is laid out in a 120 x 220 box with the head at the top and the boots at the bottom.
 */
(function (G) {
  'use strict';
  const { RENDER, ENGKIT: K } = G;
  const { linear, radial } = RENDER;
  const { TAU, rr, paint, dot, tube, label } = K;

  const INK = '#101116';

  const LOOKS = {
    manny: {
      name: 'MANNY', skin: '#b9784f', hair: '#1d1511', beard: true, cap: '#c81f2d', capTrim: '#f4f1e6',
      suit: '#2f4f86', suitDark: '#213a66', stripe: '#f2c200', glove: '#24262c', gloveTrim: '#e0262e', legs: '#2a477a', boots: '#6a4526',
    },
    dee: {
      name: 'DEE', skin: '#d99a72', hair: '#3a1f14', ponytail: true, glasses: true, cap: null, capTrim: '#f4f1e6',
      suit: '#1b1d24', suitDark: '#101217', apron: '#c81f2d', glove: null, legs: '#2b2f3a', boots: '#33363f',
    },
    shopper: {
      name: '', skin: '#c98a62', hair: '#22160f', beard: true, cap: '#23252d', capTrim: '#f4f1e6', hoodie: true,
      suit: '#3a3f4d', suitDark: '#262a35', glove: null, legs: '#3c5074', boots: '#e8eaf0',
    },
  };

  // Where the elbows and hands are for each pose: [elbow x, elbow y, hand x, hand y].
  const POSES = {
    rest: { l: [22, 118, 24, 148], r: [98, 118, 96, 148] },
    wave: { l: [22, 118, 24, 148], r: [110, 90, 108, 56] },
    point: { l: [22, 118, 24, 148], r: [112, 100, 138, 82] },
    thumbs: { l: [22, 118, 24, 148], r: [106, 116, 100, 88] },
    wrench: { l: [20, 116, 30, 144], r: [106, 114, 108, 90] },
    counter: { l: [18, 120, 34, 136], r: [102, 120, 86, 136] },
    think: { l: [30, 122, 58, 128], r: [96, 112, 70, 78] },
  };

  const skinShade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');

  // A sleeve or bare arm: outlined, with soft cloth shading rather than the shine of a pipe.
  function limb(c, d, w, color) {
    const path = new Path2D(d);
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = w + 2.4; c.stroke(path);
    c.strokeStyle = color; c.lineWidth = w; c.stroke(path);
    c.translate(w * 0.16, w * 0.12);
    c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = w * 0.45; c.stroke(path);
    c.translate(-w * 0.34, -w * 0.28);
    c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = w * 0.26; c.stroke(path);
    c.restore();
  }

  function hand(c, x, y, look, thumb) {
    const color = look.glove || look.skin;
    dot(c, x, y, 7.6, radial(c, x - 2, y - 3, 1, 9, [[0, skinShade(color, 1.35)], [1, color]]), INK);
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1;
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x + i * 3.2, y + 2); c.lineTo(x + i * 3.2, y + 6.4); c.stroke(); }
    if (thumb) limb(c, `M ${x - 3} ${y - 4} L ${x - 4} ${y - 14}`, 4.6, color);
    if (look.glove && look.gloveTrim) { c.strokeStyle = look.gloveTrim; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, 7.6, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  }

  function arm(c, side, pose, look) {
    const sx = side < 0 ? 35 : 85, sy = 88;
    const [ex, ey, hx, hy] = pose;
    limb(c, `M ${sx} ${sy} L ${ex} ${ey}`, 15, look.suit);
    limb(c, `M ${ex} ${ey} L ${hx - (hx - ex) * 0.22} ${hy - (hy - ey) * 0.22}`, 12.5, look.apron ? look.skin : look.suit);
    // Cuff
    if (!look.apron) limb(c, `M ${hx - (hx - ex) * 0.3} ${hy - (hy - ey) * 0.3} L ${hx - (hx - ex) * 0.2} ${hy - (hy - ey) * 0.2}`, 13.6, look.suitDark);
  }

  function legs(c, look) {
    for (const [x, lean] of [[40, -1], [62, 1]]) {
      rr(c, x, 146, 18, 62, 6);
      paint(c, linear(c, x, 0, x + 18, 0, [[0, skinShade(look.legs, 1.18)], [1, skinShade(look.legs, 0.72)]]), INK, 1.4);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + 3, 176, 12, 2);
      // Boot
      rr(c, x - 3 + (lean > 0 ? 1 : -1), 204, 23, 14, 6);
      paint(c, linear(c, 0, 204, 0, 218, [[0, skinShade(look.boots, 1.25)], [1, skinShade(look.boots, 0.6)]]), INK, 1.4);
      c.fillStyle = INK; c.fillRect(x - 3 + (lean > 0 ? 1 : -1), 214.5, 23, 2.2);
    }
  }

  function torso(c, look) {
    c.beginPath();
    c.moveTo(33, 80);
    c.quadraticCurveTo(44, 73, 52, 74);
    c.lineTo(68, 74);
    c.quadraticCurveTo(78, 73, 87, 80);
    c.lineTo(91, 100);
    c.lineTo(82, 150);
    c.lineTo(38, 150);
    c.lineTo(29, 100);
    c.closePath();
    paint(c, linear(c, 30, 0, 92, 0, [[0, skinShade(look.suit, 1.22)], [0.55, look.suit], [1, skinShade(look.suit, 0.7)]]), INK, 1.6);
    if (look.apron) {
      // Shirt collar, then the shop apron over it.
      c.beginPath(); c.moveTo(52, 75); c.lineTo(60, 87); c.lineTo(68, 75); c.closePath(); paint(c, look.skin, INK, 1);
      c.beginPath();
      c.moveTo(43, 92); c.lineTo(77, 92); c.lineTo(84, 162); c.lineTo(36, 162); c.closePath();
      paint(c, linear(c, 36, 0, 84, 0, [[0, skinShade(look.apron, 1.15)], [1, skinShade(look.apron, 0.72)]]), INK, 1.5);
      tube(c, 'M 45 93 L 52 76', 3.4, look.apron);
      tube(c, 'M 75 93 L 68 76', 3.4, look.apron);
      rr(c, 47, 128, 26, 20, 3); paint(c, 'rgba(0,0,0,.18)', 'rgba(0,0,0,.45)', 1);
      tube(c, 'M 53 128 L 53 120', 2.6, '#f2c200');
      tube(c, 'M 66 128 L 69 119', 2.6, '#c3cad6');
    } else if (look.hoodie) {
      // The hood round the neck, drawstrings, a front pocket and the ribbed hem.
      c.beginPath(); c.moveTo(42, 77); c.quadraticCurveTo(60, 98, 78, 77); c.quadraticCurveTo(60, 86, 42, 77); c.closePath();
      paint(c, skinShade(look.suit, 0.78), INK, 1.3);
      tube(c, 'M 55 87 L 53 110', 1.7, '#e8eaf0'); tube(c, 'M 65 87 L 67 110', 1.7, '#e8eaf0');
      c.beginPath(); c.moveTo(45, 122); c.lineTo(75, 122); c.lineTo(83, 143); c.lineTo(37, 143); c.closePath();
      paint(c, 'rgba(0,0,0,.16)', 'rgba(0,0,0,.45)', 1.2);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(38, 144, 44, 5);
    } else {
      // Zip, chest pocket, hi-vis stripes and collar.
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(60, 82); c.lineTo(60, 146); c.stroke();
      dot(c, 60, 92, 2, '#c3cad6', INK);
      for (const y of [116, 122]) { c.fillStyle = y === 116 ? look.stripe : 'rgba(230,235,245,.85)'; c.fillRect(31.5 + (y - 100) * 0.16, y, 57 - (y - 100) * 0.32, 3.6); }
      rr(c, 65, 93, 14, 13, 2.5); paint(c, skinShade(look.suit, 0.82), 'rgba(0,0,0,.5)', 1);
      tube(c, 'M 69 93 L 69 87', 2.2, '#e0262e');
      tube(c, 'M 74 93 L 75 86', 2.2, '#c3cad6');
      c.beginPath(); c.moveTo(51, 74); c.lineTo(60, 84); c.lineTo(69, 74); c.lineTo(64, 72); c.lineTo(56, 72); c.closePath();
      paint(c, '#e8edf6', INK, 1);
    }
    if (!look.name) return;
    const nx = look.apron ? 49 : 40;
    rr(c, nx, 96, 20, 9.5, 2); paint(c, '#f4f1e6', INK, 0.9);
    label(c, look.name, nx + 10, 101, 7.4, '#15161a');
  }

  // Belt with the tools a mechanic carries.
  function belt(c) {
    rr(c, 36, 143, 48, 9, 2.5); paint(c, '#3b2a1c', INK, 1.4);
    rr(c, 55, 143.5, 10, 8, 1.6); paint(c, '#c8a44a', INK, 1);
    rr(c, 70, 149, 13, 20, 3); paint(c, '#4a3422', INK, 1.3);
    tube(c, 'M 74 151 L 74 138', 3.6, '#c3cad6');
    tube(c, 'M 80 151 L 82 139', 3, '#e0262e');
    rr(c, 38, 149, 12, 16, 3); paint(c, '#4a3422', INK, 1.3);
    tube(c, 'M 44 151 L 42 140', 3, '#f2c200');
  }

  function head(c, look, t, o) {
    const talking = !!o.talking;
    const blink = (t % 3.7) < 0.13;
    // Neck
    rr(c, 52, 60, 16, 18, 5); paint(c, skinShade(look.skin, 0.82), INK, 1.4);
    if (look.ponytail) {
      c.beginPath();
      c.moveTo(78, 30);
      c.bezierCurveTo(104, 32, 102, 70, 92, 84);
      c.bezierCurveTo(90, 68, 84, 54, 74, 46);
      c.closePath();
      paint(c, linear(c, 74, 30, 102, 80, [[0, skinShade(look.hair, 1.5)], [1, look.hair]]), INK, 1.4);
    }
    // Ears, then face
    for (const x of [38.5, 81.5]) { dot(c, x, 46, 5.2, look.skin, INK); dot(c, x, 46.5, 2, skinShade(look.skin, 0.75)); }
    c.beginPath();
    c.moveTo(39, 34);
    c.bezierCurveTo(39, 14, 81, 14, 81, 34);
    c.lineTo(80, 49);
    c.bezierCurveTo(78, 62, 68, 68, 60, 68);
    c.bezierCurveTo(52, 68, 42, 62, 40, 49);
    c.closePath();
    paint(c, radial(c, 50, 34, 4, 40, [[0, skinShade(look.skin, 1.14)], [1, skinShade(look.skin, 0.88)]]), INK, 1.6);
    if (look.beard) {
      c.beginPath();
      c.moveTo(41, 46);
      c.bezierCurveTo(43, 66, 52, 71, 60, 71);
      c.bezierCurveTo(68, 71, 77, 66, 79, 46);
      c.bezierCurveTo(74, 54, 68, 52, 60, 52);
      c.bezierCurveTo(52, 52, 46, 54, 41, 46);
      c.closePath();
      paint(c, linear(c, 0, 46, 0, 71, [[0, skinShade(look.hair, 1.6)], [1, look.hair]]), INK, 1.3);
    }
    // Eyes and brows
    for (const x of [51, 69]) {
      if (blink) { c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x - 4, 43); c.lineTo(x + 4, 43); c.stroke(); continue; }
      c.beginPath(); c.ellipse(x, 43, 4.3, 3.4, 0, 0, TAU); paint(c, '#fff', INK, 1);
      dot(c, x + (o.look || 0) * 1.6, 43.2, 2.1, '#241812');
      dot(c, x + (o.look || 0) * 1.6 - 0.7, 42.4, 0.7, '#fff');
    }
    c.strokeStyle = skinShade(look.hair, 1.2); c.lineWidth = 2.4; c.lineCap = 'round';
    const lift = o.happy ? -1.5 : 0;
    c.beginPath(); c.moveTo(45.5, 37.5 + lift); c.quadraticCurveTo(51, 34.5 + lift, 56, 37 + lift); c.stroke();
    c.beginPath(); c.moveTo(64, 37 + lift); c.quadraticCurveTo(69, 34.5 + lift, 74.5, 37.5 + lift); c.stroke();
    c.lineCap = 'butt';
    // Nose
    c.strokeStyle = skinShade(look.skin, 0.62); c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(60, 44); c.quadraticCurveTo(64, 52, 59, 52.5); c.stroke();
    // Mouth
    const open = talking ? 1.4 + Math.abs(Math.sin(t * 13)) * 3.4 : 0;
    if (open > 1.5) {
      c.beginPath(); c.ellipse(60, 59, 6.6, open, 0, 0, TAU); paint(c, '#4a1018', INK, 1.1);
      c.fillStyle = '#fff'; c.fillRect(55.5, 59 - open + 0.6, 9, Math.min(1.8, open * 0.5));
    } else {
      c.beginPath(); c.moveTo(52.5, 57.5); c.quadraticCurveTo(60, 64, 67.5, 57.5); c.closePath();
      paint(c, '#fff', look.beard ? '#3a1712' : INK, 1.3);
    }
    // Hair
    c.beginPath();
    c.moveTo(38, 42);
    c.bezierCurveTo(33, 8, 87, 8, 82, 42);
    c.bezierCurveTo(78, 30, 76, 26, 70, 24);
    c.bezierCurveTo(60, 30, 48, 27, 44, 24);
    c.bezierCurveTo(42, 28, 40, 34, 38, 42);
    c.closePath();
    paint(c, linear(c, 40, 12, 80, 40, [[0, skinShade(look.hair, 1.9)], [0.5, look.hair]]), INK, 1.4);
    if (look.glasses) {
      c.strokeStyle = INK; c.lineWidth = 1.8;
      for (const x of [51, 69]) { rr(c, x - 7.5, 37.5, 15, 11, 4); c.stroke(); c.fillStyle = 'rgba(170,215,255,.16)'; c.fill(); }
      c.beginPath(); c.moveTo(58.5, 42); c.quadraticCurveTo(60, 40.5, 61.5, 42); c.stroke();
    }
    if (look.cap) {
      c.beginPath();
      c.moveTo(36, 31);
      c.bezierCurveTo(36, 3, 84, 3, 84, 31);
      c.quadraticCurveTo(60, 23, 36, 31);
      c.closePath();
      paint(c, radial(c, 50, 14, 3, 34, [[0, skinShade(look.cap, 1.35)], [1, look.cap]]), INK, 1.6);
      // Peak
      c.beginPath(); c.moveTo(40, 28); c.quadraticCurveTo(74, 17, 99, 29); c.quadraticCurveTo(72, 27, 42, 34); c.closePath();
      paint(c, skinShade(look.cap, 0.68), INK, 1.5);
      dot(c, 60, 17.5, 6.6, look.capTrim, INK);
      label(c, 'R', 60, 18, 10, look.cap);
      // Safety glasses pushed up on the cap
      c.save();
      c.strokeStyle = INK; c.lineWidth = 1.4; c.fillStyle = 'rgba(140,210,255,.55)';
      for (const x of [44, 68]) { rr(c, x, 24.5, 13, 6.5, 3); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(57, 27); c.lineTo(68, 27); c.stroke();
      c.restore();
    }
  }

  function wrench(c, x, y, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    tube(c, 'M 0 14 L 0 -34', 7, '#b9c1ce');
    c.beginPath(); c.arc(0, -41, 10.5, -Math.PI * 0.32, Math.PI * 1.32);
    c.lineTo(-3.4, -41); c.lineTo(3.4, -41); c.closePath();
    paint(c, linear(c, -10, -50, 10, -32, [[0, '#eef2f8'], [1, '#8a93a3']]), INK, 1.4);
    dot(c, 0, 16, 7, linear(c, -7, 9, 7, 23, [[0, '#dfe5ee'], [1, '#868f9e']]), INK);
    dot(c, 0, 16, 2.8, INK);
    c.restore();
  }

  /*
   * Draws a person with the top-left of the 120 x 220 box at (x, y), scaled by `s`.
   * o: { who: 'manny' | 'dee', pose, t (seconds), talking, happy, look (-1..1), legs (false to stop at the waist) }
   */
  function draw(c, x, y, s, o) {
    const look = LOOKS[o.who] || LOOKS.manny;
    const t = o.t || 0;
    const name = o.pose && POSES[o.pose] ? o.pose : 'rest';
    const pose = POSES[name];
    const breathe = Math.sin(t * 2.1) * 0.9;
    const wag = name === 'wave' ? Math.sin(t * 7) * 6 : name === 'point' ? Math.sin(t * 4) * 1.6 : 0;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.lineJoin = 'round';
    if (o.legs !== false) legs(c, look);
    c.translate(0, breathe);
    arm(c, -1, pose.l, look);
    torso(c, look);
    if (!look.apron && !look.hoodie) belt(c);
    head(c, look, t, o);
    const r = pose.r.slice();
    r[2] += wag;
    arm(c, 1, r, look);
    if (name === 'wrench') wrench(c, r[2] + 1, r[3] - 2, 0.34 + Math.sin(t * 1.6) * 0.05);
    hand(c, pose.l[2], pose.l[3], look);
    hand(c, r[2], r[3], look, name === 'thumbs');
    c.restore();
  }

  G.PEOPLE = { draw, LOOKS, POSES };
})(window.G);
