/*
 * Pictures of the parts for the upgrade cards, drawn with the same kit as the engine.
 * Every picture is laid out in a 100 x 76 box.
 */
(function (G) {
  'use strict';
  const { DATA, RENDER, ENGKIT: K } = G;
  const { linear, radial } = RENDER;
  const { TAU, rr, paint, dot, metal, round, block, bolt, label, tube, gear } = K;

  const METAL = ['#8a909c', '#aab1bd', '#c3cad6', '#dbe1ec'];
  const STEEL = ['#535864', '#737a87', '#9aa2b0', '#d3dae6'];
  const HOT = ['#2c2f38', '#f2c200', '#2f7bff', '#e0262e'];
  const FUELS = [['#5b616c', '93'], ['#e0262e', '110'], ['#2ee6a0', 'E85'], ['#f2c200', 'M1']];

  // Run `fn` with the drawing moved and scaled.
  const at = (c, x, y, k, fn) => { c.save(); c.translate(x, y); c.scale(k, k); fn(); c.restore(); };
  const none = (c) => {
    c.setLineDash([4, 5]);
    rr(c, 24, 16, 52, 44, 9); c.strokeStyle = 'rgba(200,212,240,.35)'; c.lineWidth = 1.6; c.stroke();
    c.setLineDash([]);
    label(c, 'NONE', 50, 39, 14, 'rgba(200,212,240,.55)');
  };

  function wheel(c, x, y, r, finish) {
    K.compressor(c, x, y, r, finish);
    K.turboWheel(c, x, y, r, 0.5, false);
  }
  // A whole turbocharger: the compressor in front, its turbine peeking out behind.
  function charger(c, x, y, r) {
    K.turbine(c, x + r * 0.95, y + r * 0.35, r * 0.82);
    wheel(c, x, y, r, 2);
  }

  const PICTURES = {
    induction(c, type) {
      if (type === 'na') {
        for (const x of [24, 50, 76]) K.trumpet(c, x, 16, 12, 34, '#d5dbe6');
        block(c, 8, 48, 84, 14, 5, '#5b616c');
        for (const x of [16, 37, 63, 84]) bolt(c, x, 55, 2.2);
      } else if (type === 'single') charger(c, 36, 44, 24);
      else if (type === 'twin') { charger(c, 20, 46, 16); charger(c, 62, 46, 16); } else if (type === 'compound') {
        tube(c, 'M 66 14 C 50 6 34 18 30 36', 7, '#c9d0dc');
        charger(c, 26, 50, 13);
        charger(c, 64, 42, 22);
      } else {
        K.blower(c, 24, 12, 66, 52, false, 'roots');
        gear(c, 13, 41, 12, 16, 0.2, '#c9d0dc');
      }
    },
    turbo(c, mm) {
      const r = 14 + ((mm - 50) / 50) * 17;
      wheel(c, 46, 47, r, mm >= 90 ? 3 : mm >= 70 ? 2 : 1);
      label(c, mm + 'mm', 84, 68, 13, '#8ecbff');
    },
    blower(c, type) {
      if (type === 'cent') {
        c.strokeStyle = '#101116'; c.lineWidth = 6;
        c.beginPath(); c.moveTo(20, 46); c.lineTo(55, 30); c.moveTo(20, 66); c.lineTo(55, 52); c.stroke();
        wheel(c, 58, 42, 24, 2);
        gear(c, 20, 56, 11, 14, 0, '#c9d0dc');
        return;
      }
      K.blower(c, 24, 12, 66, 52, false, type);
      gear(c, 13, 41, 12, 16, 0.2, '#c9d0dc');
    },
    wastegate(c, lv) {
      if (lv === 0) { at(c, 36, 28, 1, () => K.actuator(c, 0, 0, 15)); return; }
      const big = lv === 2;
      tube(c, 'M 14 72 L 44 56', 12, '#7b818c');
      if (big) tube(c, 'M 50 58 C 72 60 80 62 86 76', 10, '#c3cad6');
      at(c, 44, 46, 2.1, () => K.wastegate(c, 0, 0, big));
    },
    bov(c, type) {
      tube(c, 'M 6 62 L 94 62', 13, '#aab1bd');
      if (type === 2) { at(c, 50, 36, 2, () => K.bov(c, 0, 0, 2)); return; }
      tube(c, 'M 46 60 L 46 42', 11, '#aab1bd');
      at(c, 46, 34, 2.1, () => K.bov(c, 0, 0, type));
      if (type === 1) {
        c.strokeStyle = 'rgba(220,235,255,.65)'; c.lineWidth = 1.8;
        for (const [y, x] of [[20, 96], [30, 99], [40, 94]]) { c.beginPath(); c.moveTo(89, 30); c.quadraticCurveTo(94, y, x, y); c.stroke(); }
      }
    },
    intercooler: (c, lv) => K.intercooler(c, 6, 18, 88, 42, lv),
    intake: (c, lv) => K.airFilter(c, lv ? 24 : 27, 20, lv),
    throttle: (c, lv) => K.throttleBody(c, 50, 38, 19, 0.45, lv),
    manifold(c, lv) {
      const skin = ['#3a3e48', '#8d95a5', '#c9d0dc', '#c9d0dc'][lv];
      for (let i = 0; i < 4; i++) tube(c, `M ${22 + i * 19} 34 C ${22 + i * 19} 52 ${14 + i * 20} 52 ${14 + i * 20} 70`, 8 + lv * 0.8, skin);
      if (lv === 3) { for (let i = 0; i < 4; i++) K.trumpet(c, 22 + i * 19, 8, 9, 28, '#d5dbe6'); return; }
      rr(c, 12, 14, 76, 24 + lv, 11); paint(c, metal(c, 12, 14, 76, 24, skin), 'rgba(0,0,0,.75)');
    },
    head(c, lv) {
      block(c, 8, 28, 84, 40, 6, lv ? '#8d95a3' : '#6f7683');
      for (let i = 0; i < 4; i++) {
        c.beginPath(); c.ellipse(20 + i * 20, 50, 5 + lv, 9 + lv, 0, 0, TAU);
        paint(c, '#10141d', lv >= 2 ? '#9fd4ff' : lv ? '#c3cad6' : '', 1.6);
      }
      rr(c, 11, 10, 78, 20, 8); paint(c, metal(c, 11, 10, 78, 20, ['#2b2d33', '#aab1bd', '#2457c5', '#17181d'][lv]), 'rgba(0,0,0,.75)');
      if (lv === 3) {
        c.save(); rr(c, 11, 10, 78, 20, 8); c.clip();
        c.fillStyle = 'rgba(255,255,255,.14)';
        for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) c.fillRect(11 + i * 5, 10 + j * 5, 5, 5);
        c.restore();
      }
      for (const x of [20, 40, 60, 80]) bolt(c, x, 20, 2.4);
    },
    cams(c, lv) {
      c.fillStyle = round(c, 0, 32, 10, 12, K.LOBE[lv]); c.fillRect(6, 33, 88, 11);
      [[20, -1.9], [40, 0.5], [60, 2.6], [80, -0.8]].forEach(([x, a]) => K.lobe(c, x, 38, a, 10, 7 + lv * 4, lv));
      block(c, 2, 31, 6, 15, 2, '#8d95a5'); block(c, 92, 31, 6, 15, 2, '#8d95a5');
    },
    valves(c, lv) {
      for (const x of [34, 66]) at(c, x, 66, 1.15, () => K.valve(c, x > 50 ? 5 : 0, 48, 22, lv));
    },
    gasket(c, lv) {
      rr(c, 6, 26, 88, 32, 7); paint(c, lv ? metal(c, 6, 26, 88, 32, '#c3cad6') : '#2c2f38', 'rgba(0,0,0,.8)', 1.4);
      if (lv) { c.strokeStyle = 'rgba(40,50,70,.6)'; c.lineWidth = 1; rr(c, 9, 29, 82, 26, 5); c.stroke(); }
      for (let i = 0; i < 4; i++) dot(c, 19 + i * 21, 42, 8.5, '#0b0c10', lv ? '#565c68' : '#6b7282');
      for (let i = 0; i < 5; i++) { dot(c, 9 + i * 20.5, 31, 1.8, '#0b0c10'); dot(c, 9 + i * 20.5, 53, 1.8, '#0b0c10'); }
      if (lv === 2) for (const x of [19, 50, 81]) K.stud(c, x, 28);
    },
    pistons(c, lv) { at(c, 50, 40, 1, () => K.piston(c, 46, lv, 1.75)); },
    rods(c, lv) { at(c, 50, 38, 1.15, () => K.rod(c, -23, -20, 17, 15, lv)); },
    crank(c, lv) {
      const color = STEEL[lv];
      c.fillStyle = round(c, 0, 32, 10, 12, color); c.fillRect(4, 33, 92, 11);
      [[20, 1], [44, -1], [68, -1], [88, 1]].forEach(([x, up], i) => {
        if (i === 3) return;
        const y = 38 - up * 15;
        for (const dx of [-7, 3]) { rr(c, x + dx - 2, Math.min(y, 38) - 8, 8, Math.abs(y - 38) + 24, 3); paint(c, metal(c, x + dx - 2, 20, 8, 40, color, true), 'rgba(0,0,0,.7)'); }
        block(c, x - 6, y - 6, 16, 12, 4, color);
        if (lv) dot(c, x + 6, 38 + up * 8, 2.2, '#111318');
      });
      block(c, 86, 24, 9, 28, 3, color);
    },
    block(c, lv) {
      block(c, 8, 16, 84, lv === 2 ? 52 : 46, 6, lv === 2 ? '#495879' : '#666c78');
      for (let i = 0; i < 4; i++) {
        dot(c, 20 + i * 20, 34, lv === 1 ? 9.5 : 7.5, '#0b0c10', lv === 1 ? '#d8262e' : '#aab1bd');
        bolt(c, 20 + i * 20, 54, 2.2);
      }
      if (lv === 2) label(c, 'STROKER', 50, 62, 11, '#fff');
      if (lv === 1) label(c, 'BORED', 50, 55, 11, '#ffb4ba');
    },
    fueltype(c, lv) {
      const [color, tag] = FUELS[lv];
      block(c, 28, 12, 44, 58, 9, color);
      block(c, 34, 6, 14, 9, 2, '#23262e');
      tube(c, 'M 56 10 L 68 10 L 68 20', 4, '#23262e');
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(28, 26, 44, 2); c.fillRect(28, 56, 44, 2);
      label(c, tag, 50, 42, 19, lv === 1 || !lv ? '#fff' : '#15161a');
    },
    fuel(c, lv) {
      at(c, 16, 10, 1.3, () => K.fuelPump(c, 0, 2, lv));
      const inj = ['#3a3d45', '#3f8cff', '#e0262e', '#f2c200'][lv];
      for (const x of [62, 80]) {
        block(c, x - 3, 14, 6, 10, 1.5, '#8d95a5', true);
        block(c, x - 6 - lv * 0.5, 23, 12 + lv, 30, 4, inj, true);
        block(c, x - 3.5, 52, 7, 12, 2, '#c3cad6', true);
      }
    },
    ignition(c, lv) {
      if (lv === 2) at(c, 8, 10, 1.55, () => K.cdi(c, 0, 0));
      const body = ['#1b1d24', '#f2c200', '#e0262e'][lv];
      for (const x of [22, 41, 60, 79]) {
        const top = lv === 2 ? 50 : 24;
        block(c, x - 7, top, 14, lv === 2 ? 14 : 26, 3, body);
        block(c, x - 4, top - 6, 8, 7, 2, '#9aa2b0', true);
        if (lv !== 2) block(c, x - 3.5, top + 25, 7, 16, 3, '#15161b');
      }
    },
    ecu: (c, lv) => at(c, 3, 11, 1.06, () => K.ecu(c, 0, 0, lv)),
    nitrous(c, lv) {
      if (!lv) { none(c); return; }
      const sizes = [null, [[40, 14, 18, 58]], [[34, 2, 28, 72]], [[22, 4, 24, 70], [54, 4, 24, 70]]][lv];
      sizes.forEach(([x, y, w, h]) => K.bottle(c, x, y, w, h));
    },
    waterinj(c, lv) {
      if (!lv) { none(c); return; }
      at(c, 30, 6, 1.42, () => K.waterTank(c, 0, 0, lv));
    },
    radiator(c, lv) {
      K.radiator(c, 30, 8, 40, 66, lv);
      K.fans(c, 30, 8, 40, 66, 0.4);
    },
    oilcooler(c, lv) {
      if (!lv) { none(c); return; }
      const [x, y, k] = [null, [20, 24, 1.3], [14, 18, 1.25], [7, 32, 1]][lv];
      at(c, x, y, k, () => K.oilCooler(c, 0, 0, lv));
    },
    headers(c, lv) {
      const skin = K.headerSkin(c, lv, 10, 10, 90, 66);
      if (lv === 0) {
        for (let i = 0; i < 4; i++) tube(c, `M ${18 + i * 17} 16 L ${24 + i * 17} 38`, 12, skin);
        tube(c, 'M 24 40 L 76 40 C 90 40 88 54 88 70', 16, skin);
      } else {
        for (let i = 0; i < 4; i++) tube(c, `M ${14 + i * 19} 14 C ${14 + i * 19} ${34 + lv * 4} 58 ${40 - lv * 2} 66 ${56}`, 7 + lv * 0.6, skin);
        tube(c, 'M 66 56 C 70 62 74 68 90 68', 14, skin);
      }
      block(c, 6, 8, lv === 0 ? 66 : 74, 10, 3, '#aab1bd');
    },
    exhaust(c, lv) {
      tube(c, 'M 4 22 C 4 38 6 40 18 40', 8 + lv * 1.5, ['#5a544c', '#7d8491', '#c3cad6', '#a59ab8'][lv]);
      at(c, 0, 0, 1, () => K.muffler(c, 14, 40, 82, lv, 0));
    },
    muffler(c, lv) {
      tube(c, 'M 3 40 L 16 40', 9, '#7d8491');
      K.muffler(c, 12, 40, 84, 1, lv);
    },
    gearbox(c, lv) { at(c, 2, 4, 0.92, () => K.gearbox(c, 6, 46, 82, lv, false)); },
    // The box cut open: one pair of cogs a gear, and the count on a badge.
    gearset(c, lv) {
      if (!lv) { at(c, 2, 4, 0.92, () => K.gearbox(c, 6, 46, 82, 0, false)); return; }
      const n = DATA.GEARSETS[lv].count;
      rr(c, 4, 10, 92, 54, 14); paint(c, metal(c, 4, 10, 92, 54, ['', '#7a232b', '#25486f', '#6b5716'][lv]), '#0b0c10');
      rr(c, 10, 17, 80, 40, 8); paint(c, '#0e1016', 'rgba(255,255,255,.22)');
      tube(c, 'M 6 29 L 94 29', 4, '#8d95a5'); tube(c, 'M 6 45 L 94 45', 4, '#8d95a5');
      const step = 72 / n;
      for (let i = 0; i < n; i++) {
        const x = 14 + step * (i + 0.5), big = 11 - (i / (n - 1)) * 6;
        for (const [y, half] of [[29, big], [45, 16 - big]]) {
          rr(c, x - step * 0.36, y - half, step * 0.72, half * 2, 1.6);
          paint(c, metal(c, x - step * 0.36, y - half, step * 0.72, half * 2, '#c3cad6', true), '#0b0c10');
        }
      }
      dot(c, 82, 60, 14, ['', '#e0262e', '#2f7bff', '#f2c200'][lv], '#0b0c10');
      label(c, String(n), 82, 61, 19, lv === 3 ? '#15161a' : '#fff');
    },
    clutch(c, lv) {
      const color = K.PLATE[lv];
      if (lv === 3) dot(c, 58, 40, 30, metal(c, 28, 10, 60, 60, color), '#0b0c10');
      const x = lv === 3 ? 44 : 50;
      dot(c, x, 38, 31, metal(c, x - 31, 7, 62, 62, color), '#0b0c10');
      dot(c, x, 38, 23, '#23262e', '#8d95a5');
      for (let i = 0; i < 12 + lv * 2; i++) {
        const a = (i / (12 + lv * 2)) * TAU;
        tube(c, `M ${x + Math.cos(a) * 8} ${38 + Math.sin(a) * 8} L ${x + Math.cos(a) * 21} ${38 + Math.sin(a) * 21}`, 2.6, '#aab1bd');
      }
      dot(c, x, 38, 8, '#0b0c10', '#aab1bd');
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; bolt(c, x + Math.cos(a) * 27, 38 + Math.sin(a) * 27, 2.4); }
    },
    flywheel(c, lv) {
      gear(c, 50, 38, 34, 52, 0, K.FLY[lv]);
      const holes = [0, 6, 10, 14][lv];
      for (let i = 0; i < holes; i++) dot(c, 50 + Math.cos((i * TAU) / holes) * 25, 38 + Math.sin((i * TAU) / holes) * 25, [0, 6, 5, 4.4][lv], '#0f1116', '#8d95a5');
    },
    awd(c, lv) {
      const lit = '#2ee6a0', off = '#4c525e';
      tube(c, 'M 24 38 L 76 38', 6, lv ? lit : off);
      tube(c, 'M 76 16 L 76 60', 6, lit);
      tube(c, 'M 24 16 L 24 60', 6, lv ? lit : off);
      for (const x of [24, 76]) {
        for (const y of [14, 62]) { rr(c, x - 13, y - 9, 26, 18, 6); paint(c, '#15161b', x === 76 || lv ? lit : '#6b7282', 2); }
        dot(c, x, 38, 8, x === 76 || lv ? lit : off, '#0b0c10');
      }
    },
    tires(c, lv) {
      // The race and drag tyres are shown as they look on the car.
      const real = lv >= 2 && G.ART.get(lv === 3 ? 'tyre-drag' : 'tyre-race');
      if (real) {
        c.drawImage(real, 13, 1, 74, 74);
        // A line of light on both edges, so black rubber shows on a dark card.
        c.strokeStyle = 'rgba(190,202,228,.75)'; c.lineWidth = 1.5;
        for (const r of [36.6, lv === 3 ? 18.2 : 24.6]) { c.beginPath(); c.arc(50, 38, r, 0, TAU); c.stroke(); }
        return;
      }
      dot(c, 50, 38, 35, '#15161a', '#3a3f4a');
      c.save(); c.translate(50, 38);
      const grooves = [30, 18, 8, 0][lv];
      c.strokeStyle = '#4b515e'; c.lineWidth = 1.6;
      for (let i = 0; i < grooves; i++) { const a = (i / grooves) * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 29, Math.sin(a) * 29); c.lineTo(Math.cos(a + 0.13) * 35, Math.sin(a + 0.13) * 35); c.stroke(); }
      if (lv === 3) { c.lineWidth = 1.4; for (const r of [27, 31]) { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, q = r + Math.sin(i * 2.4) * 1.4; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } c.stroke(); } }
      dot(c, 0, 0, 21, metal(c, -21, -21, 42, 42, '#c3cad6'), '#111');
      for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); c.beginPath(); c.moveTo(-3, -4); c.lineTo(-6, -18); c.lineTo(6, -18); c.lineTo(3, -4); c.closePath(); paint(c, '#23262e'); }
      dot(c, 0, 0, 5, '#8d95a5', '#111');
      c.restore();
      if (lv) label(c, ['', 'SPORT', 'RACE', 'DRAG'][lv], 50, 68, 10, ['', '#8ecbff', '#ffc53d', '#ff6b7c'][lv]);
    },
    weight(c, lv) {
      block(c, 14, 14, 72, 48, 10, ['#5b616c', '#7d8594', '#aab1bd', '#1d1f25'][lv]);
      if (lv === 3) {
        c.save(); rr(c, 14, 14, 72, 48, 10); c.clip();
        c.fillStyle = 'rgba(255,255,255,.13)';
        for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) c.fillRect(14 + i * 6, 14 + j * 6, 6, 6);
        c.restore();
      }
      const holes = [0, 3, 8, 0][lv];
      for (let i = 0; i < holes; i++) dot(c, holes === 3 ? 30 + i * 20 : 26 + (i % 4) * 16, holes === 3 ? 38 : 28 + Math.floor(i / 4) * 20, 6, '#0d0f15', '#4b515e');
      label(c, ['FULL', '-SEATS', 'STRIPPED', 'CARBON'][lv], 50, 70, 10, '#aab3c9');
    },
    susp(c, lv) {
      const color = HOT[lv] === '#2c2f38' ? '#5b616c' : HOT[lv];
      block(c, 45, 6, 10, 26, 3, '#c3cad6', true);
      block(c, 41, 30, 18, 38, 4, lv >= 2 ? '#c9a13b' : '#3a3f4a', true);
      c.strokeStyle = color; c.lineWidth = 5 + lv * 0.4; c.lineJoin = 'round';
      c.beginPath();
      const turns = 7 + lv;
      for (let i = 0; i <= turns; i++) c[i ? 'lineTo' : 'moveTo'](i % 2 ? 70 : 30, 14 + (i * (48 - lv * 3)) / turns);
      c.stroke();
      block(c, 30, 4, 40, 8, 3, '#8d95a5'); block(c, 32, 64, 36, 9, 3, '#8d95a5');
    },
    pops(c, n) {
      tube(c, 'M 0 40 L 34 40', 14, '#aab1bd');
      block(c, 30, 30, 18, 20, 4, '#c3cad6');
      c.beginPath(); c.ellipse(48, 40, 4, 10, 0, 0, TAU); paint(c, '#08090c', '#dfe4ee', 1.6);
      if (!n) return;
      const len = n === 1 ? 26 : 48, h = n === 1 ? 9 : 15;
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = linear(c, 50, 0, 50 + len, 0, [[0, 'rgba(255,248,220,.95)'], [0.3, 'rgba(255,170,40,.9)'], [0.7, 'rgba(255,60,10,.55)'], [1, 'rgba(120,20,0,0)']]);
      c.beginPath(); c.moveTo(50, 33); c.quadraticCurveTo(50 + len * 0.5, 40 - h * 1.7, 50 + len, 38); c.quadraticCurveTo(50 + len * 0.5, 40 + h * 1.6, 50, 47); c.fill();
      c.restore();
    },
  };

  // A rotary has other insides.
  const housing = (c, x, y, r, e, grow) => {
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const t = (i / 72) * TAU;
      c[i ? 'lineTo' : 'moveTo'](x + e * Math.cos(3 * t) + (r + grow) * Math.cos(t), y + e * Math.sin(3 * t) + (r + grow) * Math.sin(t));
    }
    c.closePath();
  };
  const port = (c, x, y, rx, ry, tilt, fill, edge) => { c.beginPath(); c.ellipse(x, y, rx, ry, tilt, 0, TAU); paint(c, fill, edge, 2); };
  const ROTARY = {
    pistons(c, lv) {
      const tips = [0, 1, 2].map((k) => { const a = (k * TAU) / 3 - Math.PI / 2; return [50 + 37 * Math.cos(a), 42 + 37 * Math.sin(a)]; });
      c.beginPath();
      c.moveTo(tips[0][0], tips[0][1]);
      for (let i = 0; i < 3; i++) {
        const p = tips[i], q = tips[(i + 1) % 3], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        c.quadraticCurveTo(mx + (mx - 50) * 0.55, my + (my - 42) * 0.55, q[0], q[1]);
      }
      paint(c, radial(c, 40, 32, 3, 46, [[0, '#f4f7fd'], [0.55, METAL[lv]], [1, '#4b515e']]), 'rgba(0,0,0,.8)', 1.6);
      gear(c, 50, 42, 14, 20, 0, STEEL[lv]);
      if (lv >= 2) for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3 + Math.PI / 2; rr(c, 50 + 18 * Math.cos(a) - 4, 42 + 18 * Math.sin(a) - 4, 8, 8, 3); paint(c, 'rgba(0,0,0,.4)'); }
    },
    rods(c, lv) {
      gear(c, 50, 38, 32, 30, 0, ['#565c68', '#8d95a5', '#aab1bd', '#c9a13b'][lv]);
      dot(c, 50, 38, 16, '#0d0f14', '#c3cad6');
      for (let i = 0; i < 16 + lv * 2; i++) { const a = (i / (16 + lv * 2)) * TAU; dot(c, 50 + Math.cos(a) * 14, 38 + Math.sin(a) * 14, 1.8, '#c3cad6'); }
    },
    block(c, lv) {
      housing(c, 50, 38, 29, 4.5, 6); paint(c, metal(c, 12, 4, 76, 68, ['#666c78', '#747b88', '#495879'][lv]), '#0b0c10', 1.6);
      housing(c, 50, 38, 29, 4.5, 0); paint(c, '#0d0f14', lv === 1 ? '#d8262e' : '#aab1bd', 2 + lv * 0.5);
      for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU + 0.4; bolt(c, 50 + 4.5 * Math.cos(3 * t) + 32.5 * Math.cos(t), 38 + 4.5 * Math.sin(3 * t) + 32.5 * Math.sin(t), 2); }
    },
    head(c, lv) {
      block(c, 18, 8, 64, 60, 12, '#747b88');
      port(c, 50, 38, 10 + lv * 3, 15 + lv * 3.4, 0.5, '#10233f', '#3f8cff');
    },
    cams(c, lv) {
      block(c, 18, 8, 64, 60, 12, '#747b88');
      port(c, 50, 38, 10 + lv * 3, 15 + lv * 3.4, -0.5, '#3a1710', ['#ff7a40', '#ffb020', '#ffd86a', '#fff0b0'][lv]);
      if (lv === 3) dot(c, 50, 38, 7, '#0b0c10', '#c9d0dc');
    },
    valves(c, lv) {
      const color = ['#3a3d45', '#aab1bd', '#4a86ff', '#f2efe4'][lv];
      for (const y of [18, 38, 58]) { rr(c, 14, y - 5 - lv * 0.5, 72, 10 + lv, 4); paint(c, metal(c, 14, y - 6, 72, 12, color), '#0b0c10', 1.2); }
    },
    gasket(c, lv) {
      housing(c, 50, 38, 29, 4.5, 3); c.strokeStyle = lv ? '#b58cff' : '#3a3f4a'; c.lineWidth = lv ? 6 : 4; c.stroke();
      housing(c, 50, 38, 29, 4.5, -5); c.stroke();
      if (lv === 2) for (let i = 0; i < 4; i++) { const t = (i / 4) * TAU + 0.8; dot(c, 50 + 4.5 * Math.cos(3 * t) + 28 * Math.cos(t), 38 + 4.5 * Math.sin(3 * t) + 28 * Math.sin(t), 5, '#e0b445', '#111'); }
    },
    crank(c, lv) {
      const color = STEEL[lv];
      c.fillStyle = round(c, 0, 32, 10, 12, color); c.fillRect(4, 32, 92, 12);
      dot(c, 33, 30, 19, metal(c, 14, 11, 38, 38, color), '#0b0c10');
      dot(c, 68, 46, 19, metal(c, 49, 27, 38, 38, color), '#0b0c10');
      bolt(c, 33, 30, 4); bolt(c, 68, 46, 4);
      if (lv) { dot(c, 25, 38, 3, '#111318'); dot(c, 76, 38, 3, '#111318'); }
    },
  };

  // `what` is a type name, a turbo size in mm, or a level number.
  function draw(c, w, h, id, what, engineId) {
    const layout = DATA.ENGINE[engineId].layout;
    const rotary = layout === 'R2' || layout === 'R3';
    const paintIt = (rotary && ROTARY[id]) || PICTURES[id];
    if (!paintIt) return;
    const k = Math.min(w / 100, h / 76);
    c.save();
    c.translate((w - 100 * k) / 2, (h - 76 * k) / 2);
    c.scale(k, k);
    paintIt(c, Number.isNaN(Number(what)) ? what : Number(what));
    c.restore();
  }

  G.ICONS = { draw };
})(window.G);
