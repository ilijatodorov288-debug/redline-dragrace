/*
 * Where every piece of each engine layout sits and how it is plumbed. Design space is 640 x 360.
 * A part is { id, box, draw(ctx, state, t), move, link }: `link` parts are hoses, pipes and wires,
 * which are drawn part way (t < 1) while the thing they connect is being installed.
 */
(function (G) {
  'use strict';
  const { DATA, PHYS, RENDER, ENGKIT: K } = G;
  const { linear, radial, tone } = RENDER;
  const { TAU, RAD, shade, rr, paint, dot, metal, round, block, bolt, label, tube, braid, loom, wire } = K;

  const KIND = { I4: 'inline', I6: 'inline', V6: 'vee', V8F: 'vee', V8X: 'vee', V10: 'vee', V12: 'vee', W16: 'w', F4: 'boxer', F6: 'boxer', R2: 'rotary', R3: 'rotary' };
  const BANK = { V6: 30, V12: 30, V8F: 45, V8X: 45, V10: 45 };
  const CYL = { I4: 4, F4: 4, R2: 2, R3: 3, I6: 6, V6: 6, F6: 6, V8X: 8, V8F: 8, V10: 10, V12: 12, W16: 16 };
  const ORDER = { I4: [1, 3, 4, 2], I6: [1, 5, 3, 6, 2, 4], F4: [1, 3, 2, 4], F6: [1, 6, 2, 4, 3, 5], V6: [1, 2, 3, 4, 5, 6], V8X: [1, 8, 7, 2, 6, 5, 4, 3], V8F: [1, 5, 3, 7, 4, 8, 2, 6], V10: [1, 10, 9, 4, 3, 6, 5, 8, 7, 2], V12: [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], W16: [1, 14, 9, 4, 7, 12, 15, 6, 13, 8, 3, 16, 11, 2, 5, 10], R2: [1, 2], R3: [1, 2, 3] };
  const ORDER_OF = { s85: [1, 6, 5, 10, 2, 7, 3, 8, 4, 9] };
  const TWIN = { '2jz': 2, rb26: 2, vr38: 2 };
  const PUSHROD = { lt1: 1, lt4: 1, hellcat: 1, v10: 1 };
  // Engines that breathe through individual throttle bodies from the factory.
  const STACKS = { s85: 1, s54: 1 };
  // [runner, mouth ring] of individual throttle bodies at each manifold level.
  const STACK_SKIN = [['#aab1bd', ''], ['#dfe5ee', '#eef2f9'], ['#2f6fe0', '#2f6fe0'], ['#d2a738', '#d2a738']];
  const DISTRIBUTOR = { b16b: 1, b6ze: 1, '4age': 1 };
  const CODE = { b16b: 'B16B VTEC', b6ze: 'BP-ZE', '4age': '4A-GE', k20a: 'K20A VTEC', f22c: 'F22C', sr20: 'SR20DET', '4g63': '4G63', ej257: 'EJ257', '13b': '13B-REW', '20b': '20B-REW', '2jz': '2JZ-GTE', rb26: 'RB26DETT', s54: 'S54B32', vr38: 'VR38DETT', coyote: 'COYOTE 5.0', lt1: 'LT1 6.2', lt4: 'LT4 SC', hellcat: 'HELLCAT', f136: 'F136', ma175: '3.8 FLAT-SIX', s85: 'S85 V10', v10: 'V10 8.4', l539: 'L539 V12', w16: 'W16 8.0' };
  const LETTER = { '4age': '4A-GE TWIN CAM 16', b16b: 'B16B DOHC VTEC', b6ze: 'BP DOHC 16V', k20a: 'K20A DOHC i-VTEC', f22c: 'F22C DOHC VTEC', sr20: 'SR20DET TURBO', '4g63': '4G63 DOHC 16V', '2jz': '2JZ-GTE TWIN TURBO', rb26: 'RB26DETT 24V', s54: 'S54 STRAIGHT SIX' };
  const BANKLETTER = { s85: 'V10 5.0', v10: 'V10 8.4', ma175: 'FLAT SIX', ej257: 'BOXER', coyote: 'COYOTE', lt1: 'LT1 6.2', lt4: 'LT4 SC', hellcat: 'HEMI 6.2', f136: 'V8 4.5', vr38: 'VR38', l539: 'V12 6.5', w16: 'W16' };
  const COVER = { b16b: '#b3121d', k20a: '#b3121d', sr20: '#8f1620', rb26: '#8c141c', '4g63': '#2b2d33', '2jz': '#30333b', b6ze: '#8d95a2', '4age': '#c01520', f22c: '#3a3d45', ej257: '#2b2d33', s54: '#22242a', vr38: '#4a4f5a', coyote: '#23252c', lt1: '#9a1018', lt4: '#9a1018', hellcat: '#b3121d', f136: '#c40d18', ma175: '#737b88', s85: '#2b2e36', v10: '#b3121d', l539: '#22232a', w16: '#2c4a86' };

  const EXHAUST = ['#5a544c', '#7d8491', '#c3cad6', '#a59ab8'];
  const HOSE = '#2257d6';
  // The fuel line and its tag say what is in the tank.
  const FUEL_LINE = ['#8d95a5', '#e0262e', '#2ee6a0', '#f2c200'];
  const FUEL_TAG = ['93', '110', 'E85', 'M1'];
  const SPARK = ['', '#f2c200', '#e0262e'];

  function config(build) {
    const e = DATA.ENGINE[build.engineId];
    const L = (id) => (build.parts && build.parts[id]) || 0;
    const ind = PHYS.induction({ engineId: build.engineId, parts: build.parts || {} });
    const sc = ind.kind === 'sc', tb = ind.kind === 'turbo';
    const kind = KIND[e.layout];
    // Turbo radius step: 0 for factory turbos, then 1 to 6 for 50 to 100 mm.
    const size = tb ? DATA.TURBO_MM.indexOf(ind.mm) : 0;
    return {
      e, L, kind, sc, tb, boosted: sc || tb,
      turbos: ind.count, compound: ind.type === 'compound', size,
      // A turbo or blower that came with the car or the kit is cast grey; one picked by hand is polished.
      finish: L('turbo') ? [1, 1, 1, 2, 2, 3, 3][size] : 0,
      blower: ind.blower, kitBlower: !L('blower'), cent: ind.blower === 'cent',
      wastegate: ind.wastegate, bov: ind.bov,
      speeds: (DATA.GEARSETS[L('gearset')] || { count: 0 }).count,
      hose: ['#2c2f38', HOSE, HOSE, '#c4101c'][L('radiator')],
      cover: [COVER[e.id] || '#2b2d33', '#aab1bd', '#2457c5', '#17181d'][L('head')],
      n: CYL[e.layout],
      order: ORDER_OF[e.id] || ORDER[e.layout],
      itb: !sc && !tb && (L('manifold') === 3 || !!STACKS[e.id]),
      awd: DATA.CAR[build.carId].drive === 'AWD' || L('awd') > 0,
    };
  }

  // Parts are painted in the order they are added; `late` ones go on top of everything else.
  function builder() {
    const parts = [], tail = [];
    const into = (list) => (id, box, draw, opts) => list.push(Object.assign({ id, box, draw, move: false, link: false }, opts));
    return { add: into(parts), late: into(tail), done: () => parts.concat(tail) };
  }

  // 1-based number of the cylinder (or rotor) whose spark is happening at this crank angle.
  const firingCyl = (cfg, angle) => cfg.order[Math.floor((((angle % 720) + 720) % 720) / (720 / cfg.order.length))];

  // ---------- things every layout carries ----------
  // Radiator with its electric fans and overflow bottle, on the left.
  function cooling(add, cfg) {
    add(null, null, (c) => {
      K.reservoir(c, 104, 5);
      tube(c, 'M 116 58 C 112 76 82 68 78 88', 3.4, cfg.hose);
    });
    add('radiator', [44, 80, 62, 206], (c) => K.radiator(c, 50, 86, 50, 200, cfg.L('radiator')));
    add('radiator', null, (c, s) => K.fans(c, 50, 86, 50, 200, s.fan), { move: true });
  }

  // Oil cooler, water injection and ignition box, at spots that differ with the layout.
  function extras(add, late, cfg, oil, water) {
    const lo = cfg.L('oilcooler'), lw = cfg.L('waterinj');
    if (lo) {
      const [x, y, route, end] = oil;
      add('oilcooler', [x - 4, y - 20, 92, 52], (c) => K.oilCooler(c, x, y, lo));
      late('oilcooler', null, (c, s, t) => braid(c, route, 3.4, '#8d95a5', t), { link: true, ends: [end] });
    }
    if (lw) {
      const [x, y, route, end] = water;
      late('waterinj', [x - 2, y - 2, 32, 52], (c) => K.waterTank(c, x, y, lw));
      late('waterinj', null, (c, s, t) => {
        braid(c, route, 2.6, lw === 2 ? '#d455a8' : '#3a9bef', t);
        if (t === undefined || t >= 1) K.fitting(c, end[0], end[1], '#2f7bff', 3.4);
      }, { link: true, ends: [end] });
    }
    if (cfg.L('ignition') === 2) add('ignition', [6, 58, 54, 22], (c) => K.cdi(c, 6, 58));
  }

  // A centrifugal blower bolts to the front of the engine and is belted off the crank.
  function centrifugal(late, cfg, x, y, r, crank, to) {
    const L = cfg.L, grow = { also: 'turbo' };
    const fx = x - r - 62;
    late('intake', [fx - 8, y - 22, 66, 44], (c) => {
      tube(c, `M ${fx + 40} ${y} L ${x - r * 0.7} ${y}`, 13 + L('intake'), L('intake') >= 2 ? '#c9d0dc' : '#2a2d35');
      K.airFilter(c, fx, y - 18, L('intake'));
    });
    late('blower', null, (c, s) => {
      const [kx, ky] = crank, py = y + r + 11;
      const belt = new Path2D(`M ${x - 11} ${py} L ${kx - 14} ${ky} M ${x + 11} ${py} L ${kx + 14} ${ky - 6}`);
      c.strokeStyle = '#101116'; c.lineWidth = 6; c.stroke(belt);
      c.strokeStyle = '#4b505b'; c.lineWidth = 2; c.setLineDash([3, 5]); c.lineDashOffset = -s.slow * 0.5; c.stroke(belt); c.setLineDash([]);
      K.gear(c, x, py, 11, 14, s.angle * 2 * RAD, cfg.kitBlower ? '#8d95a5' : '#c9d0dc');
    }, Object.assign({ move: true }, grow));
    late('blower', [x - r - 6, y - r - 10, 2 * r + 14, 2 * r + 36], (c) => K.compressor(c, x, y, r, cfg.kitBlower ? 0 : 2), grow);
    late('blower', null, (c, s) => K.turboWheel(c, x, y, r, s.spool, false), Object.assign({ move: true }, grow));
    late('blower', null, (c, s, t) => {
      const [ox, oy] = K.compOut(x, y, r);
      tube(c, `M ${ox} ${oy} C ${ox} ${to[1] + 4} ${to[0] - 46} ${to[1]} ${to[0]} ${to[1]}`, 11, L('intercooler') >= 2 ? '#c9d0dc' : '#aab1bd', t);
      if (t === undefined || t >= 1) K.coupler(c, ox - 8, oy - 5, 16, 9);
    }, Object.assign({ link: true, ends: [to] }, grow));
  }

  // The blow-off valve on a charge pipe: a short stub from the pipe at (px, py) to the valve at (x, y).
  function blowOff(late, cfg, x, y, px, py) {
    late('bov', [x - 24, y - 14, 48, 34], (c) => {
      tube(c, `M ${px} ${py} L ${x} ${y}`, 7, '#aab1bd');
      K.bov(c, x, y, cfg.bov);
    }, { also: 'turbo' });
  }

  // Bottle(s) on the far left; the braided line runs to a solenoid on the intake.
  function nitrous(add, late, cfg, end, route) {
    const lv = cfg.L('nitrous');
    if (!lv) return;
    const spec = [null, [[14, 152, 24, 128]], [[9, 98, 34, 182]], [[3, 98, 22, 182], [26, 98, 22, 182]]][lv];
    const joinY = spec[0][1] - 26;
    add('nitrous', [2, 92, 46, 192], (c) => spec.forEach(([x, y, w, h]) => K.bottle(c, x, y, w, h)));
    late('nitrous', null, (c, s, t) => {
      spec.forEach(([x, y, w]) => braid(c, `M ${x + w / 2} ${y + 3} C ${x + w / 2} ${y - 14} 26 ${y - 14} 27 ${joinY}`, 3.8, '#2f7bff', t));
      braid(c, route(27, joinY), 4.4, '#2f7bff', t);
      K.fitting(c, 27, joinY, '#d8262e', 3.6);
    }, { link: true, ends: [end] });
    late('nitrous', [end[0] - 9, end[1] - 14, 18, 24], (c) => K.solenoid(c, end[0], end[1]));
  }

  // The computer and its loom, with a short lead dropping to each injector or coil.
  function computer(add, late, cfg, harness, leads) {
    add('ecu', [4, 6, 94, 52], (c) => K.ecu(c, 6, 8, cfg.L('ecu')));
    late('ecu', null, (c, s, t) => {
      loom(c, harness, t);
      if (t !== undefined && t < 1) return;
      leads.forEach(([x0, y0, x1, y1]) => wire(c, `M ${x0} ${y0} L ${x1} ${y1}`, '#454b58', 1, 2));
    }, { link: true, ends: leads.map((l) => [l[2], l[3]]) });
  }

  function pump(add, late, cfg, route, end) {
    const fuel = cfg.L('fueltype');
    add('fuel', [8, 306, 28, 46], (c) => K.fuelPump(c, 10, 308, cfg.L('fuel')));
    if (fuel) {
      add('fueltype', [4, 286, 40, 18], (c) => {
        rr(c, 5, 288, 36, 15, 4); paint(c, FUEL_LINE[fuel], '#111');
        label(c, FUEL_TAG[fuel], 23, 296, 11, fuel === 1 ? '#fff' : '#15161a');
      });
    }
    late('fuel', null, (c, s, t) => braid(c, route, 4.2, FUEL_LINE[fuel], t), { link: true, ends: [end], also: 'fueltype' });
  }

  // Lamps that light in the true firing order.
  function lamps(cfg, x, y, text) {
    return (c, s) => {
      const lit = s.running ? firingCyl(cfg, s.angle) : 0;
      label(c, text, x - 9, y + 0.5, 8.5, '#7f879d', 'right');
      for (let i = 0; i < cfg.n; i++) dot(c, x + i * 11.5, y, 4.2, lit === i + 1 ? '#ffb020' : '#1b1e27', lit === i + 1 ? '#fff2c0' : '#3a3f4c');
    };
  }

  // At speed the eye cannot follow a piston: faint copies of where it just was smear it.
  function smear(c, s, draw) {
    const blur = Math.max(0, Math.min(1, (s.step - 18) / 26));
    if (!blur) return;
    for (const [back, a] of [[0.72, 0.16], [0.38, 0.3]]) {
      c.save(); c.globalAlpha *= a * blur; draw(s.step * back); c.restore();
    }
  }

  const BOX_TAG = ['GEARBOX', 'SHORT SHIFT', 'DOG BOX', 'SEQUENTIAL'];
  const BOX_SKIN = ['#565c68', '#565c68', '#b81a24', '#c9a13b'];
  function gearboxTag(late, cfg, x, y) {
    late('gearbox', [x - 62, y, 124, 19], (c) => {
      const lv = cfg.L('gearbox');
      rr(c, x - 62, y, 124, 19, 5); paint(c, metal(c, x - 62, y, 124, 19, BOX_SKIN[lv]), '#111');
      label(c, (cfg.speeds ? cfg.speeds + '-SPEED ' : '') + (cfg.speeds && !lv ? 'BOX' : BOX_TAG[lv]) + (cfg.awd ? ' · AWD' : ''), x, y + 10, 10, lv === 3 ? '#15161a' : '#fff');
    });
  }

  // ---------- inline four and six, seen from the side ----------
  function inline(cfg) {
    const { n, L, e, order } = cfg;
    const { add, late, done } = builder();
    const p = n === 4 ? 66 : 48;
    const bw = n * p + 16, bx0 = n === 4 ? 162 : 154, bx1 = bx0 + bw;
    const bore = p * (L('block') === 1 ? 0.86 : 0.77);
    const deck = 134, cy = 268, throwR = L('block') === 2 ? 30 : 27, len = 84;
    const cx = (i) => bx0 + 8 + p * i + p / 2;
    const step = 720 / n;
    const phase = (s, i) => (((s.angle - order.indexOf(i + 1) * step + 360) % 720) + 720) % 720;
    const pinY = (phi) => {
      const a = phi * RAD;
      return cy - (throwR * Math.cos(a) + Math.sqrt(len * len - throwR * throwR * Math.sin(a) * Math.sin(a)));
    };
    const vx = (i, side) => cx(i) + side * bore * 0.25;
    const camLift = 5 + L('cams') * 2;
    const each = (fn) => { for (let i = 0; i < n; i++) fn(i); };
    const blockColor = ['#5c626e', '#666c78', '#495879'][L('block')];
    const cyls = Array.from({ length: n }, (_, i) => i);

    const tr = [20, 21, 24, 27, 30, 33, 36][cfg.size];
    const grow = Math.max(0, tr - 28);
    const compY = 108 - grow * 1.2, turbY = 166 + grow * 1.6;
    // [centre x, radius] of each turbo. A compound has a small one by the head and a big one behind it.
    const turbos = !cfg.tb ? [] : cfg.compound ? [[bx1 + 32, tr * 0.62], [bx1 + 86, tr]]
      : cfg.turbos === 2 ? [[bx1 + 36, tr * 0.8], [bx1 + 90, tr * 0.8]] : [[bx1 + 47, tr]];

    const exW = 9 + L('exhaust') * 1.8;
    const headerW = () => (L('headers') === 0 ? 13 : 10 + L('headers') * 0.7);
    const logPath = `M ${vx(0, 1) + 30} 119 L ${bx1 + 4} 119` + (cfg.tb ? '' : ` C ${bx1 + 20} 119 ${bx1 + 27} 132 ${bx1 + 27} 152 L ${bx1 + 27} 200`);
    const tail = `L ${bx1 + 27} 298 C ${bx1 + 27} 330 ${bx1 + 36} 337 ${bx1 + 50} 337 L 524 337`;
    let downPath = `M ${bx1 + 27} 196 ${tail}`;
    if (cfg.tb) {
      const [x, r] = turbos[cfg.compound ? 1 : 0];
      const [ox, oy] = K.turbOut(x, turbY, r);
      downPath = `M ${ox} ${oy - 4} C ${ox} ${oy + 30} ${bx1 + 27} 252 ${bx1 + 27} 290 ${tail}`;
    }

    cooling(add, cfg);
    nitrous(add, late, cfg, [bx0 + 14, 31], (x, y) => `M ${x} ${y} C ${x + 8} 64 62 74 104 70 C 138 66 126 36 ${bx0 + 14} 36`);
    computer(add, late, cfg, `M 94 31 C 118 32 106 66 136 66 C 150 66 150 58 ${bx0 + 12} 58 L ${bx1 - 28} 58`, cyls.map((i) => [cx(i) - 12, 58, vx(i, -1) - 6, 66]));
    const fx0 = Math.max(106, bx0 - 56);
    pump(add, late, cfg, `M 21 306 C 21 294 46 297 64 299 C 88 303 ${fx0} 298 ${fx0} 264 L ${fx0} 82 C ${fx0} 58 ${bx0 - 22} 46 ${bx0 + 14} 46`, [bx0 + 14, 46]);

    // Exhaust behind the flywheel and gearbox.
    add('exhaust', [bx1 + 30, 322, 640 - bx1 - 30, 32], (c) => {
      const color = EXHAUST[L('exhaust')];
      if (cfg.turbos === 2 && !cfg.compound) {
        const [x, r] = turbos[1];
        const [ox, oy] = K.turbOut(x, turbY, r);
        tube(c, `M ${ox} ${oy - 4} C ${ox} 262 ${bx1 + 44} 270 ${bx1 + 28} 292`, exW * 0.8, color);
      }
      tube(c, downPath, exW, color);
      K.cat(c, Math.min(bx1 + 36, 484), 337, 26, L('exhaust'));
      K.muffler(c, 516, 337, 96, L('exhaust'), L('muffler'));
    });
    add('muffler', [516, 320, 100, 34], () => {});

    extras(add, late, cfg,
      [46, 318, `M ${46 + 62} 325 C 138 326 ${bx0 - 8} 322 ${bx0 + 16} 310`, [bx0 + 16, 310]],
      [606, 134, `M 620 134 C 620 62 ${bx1 + 52} 46 ${bx1 + 2} 27`, [bx1 + 2, 27]]);

    add('block', [bx0, deck, bw, 164], (c) => {
      rr(c, bx0, deck, bw, 166, 6); paint(c, metal(c, bx0, deck, bw, 166, blockColor), 'rgba(0,0,0,.8)', 1.4);
      // Coolant jackets between the bores.
      const jw = Math.max(4, p - bore - 7);
      for (let i = 0; i <= n; i++) {
        const x = bx0 + 8 + p * i;
        rr(c, x - jw / 2, deck + 6, jw, 82, jw / 2);
        paint(c, linear(c, x - jw / 2, 0, x + jw / 2, 0, [[0, '#0f3a73'], [0.4, '#3a95f0'], [1, '#0f3a73']]), 'rgba(0,0,0,.6)');
      }
      each((i) => {
        const x = cx(i) - bore / 2;
        c.fillStyle = linear(c, x, 0, x + bore, 0, [[0, '#2b2f38'], [0.14, '#14161c'], [0.5, '#0b0c10'], [0.86, '#14161c'], [1, '#2b2f38']]);
        c.fillRect(x, deck, bore, 106);
        c.fillStyle = L('block') === 1 ? '#d8262e' : '#aab1bd';
        c.fillRect(x - 2.6, deck, 2.6, 106); c.fillRect(x + bore, deck, 2.6, 106);
      });
      rr(c, bx0 + 7, 234, bw - 14, 62, 16); paint(c, '#0d0f14', 'rgba(255,255,255,.12)');
      for (let i = 0; i < n + 1; i++) bolt(c, bx0 + 8 + p * i, deck + 94, 3);
      K.oilPan(c, bx0 + 6, bx1 - 6, 297, 46);
    });
    add('block', null, (c, s) => K.oil(c, bx0 + 6, bx1 - 6, 297, 46, s.oil), { move: true });

    add('crank', [bx0, 244, bw, 48], (c, s) => {
      const color = ['#535864', '#737a87', '#9aa2b0', '#d3dae6'][L('crank')];
      c.fillStyle = round(c, 0, cy - 8, 10, 16, color);
      c.fillRect(bx0 + 4, cy - 7.5, bw - 8, 15);
      each((i) => {
        const a = phase(s, i) * RAD, dy = -throwR * Math.cos(a), back = 25 * Math.cos(a);
        const y0 = cy + Math.min(dy - 9, back, -13), y1 = cy + Math.max(dy + 9, back, 13);
        const web = n === 4 ? 13 : 9;
        for (const x of [cx(i) - bore * 0.38, cx(i) + bore * 0.38 - web]) {
          rr(c, x, y0, web, y1 - y0, L('crank') === 3 ? 2 : 5);
          paint(c, metal(c, x, y0, web, y1 - y0, color, true), 'rgba(0,0,0,.7)');
          if (L('crank') >= 1) dot(c, x + web / 2, cy + back * 0.62, 2.3, '#111318');
        }
        c.fillStyle = round(c, 0, cy + dy - 6, 10, 12, color);
        c.fillRect(cx(i) - bore * 0.38 + web, cy + dy - 6, bore * 0.76 - web * 2, 12);
      });
    }, { move: true });

    add('rods', [bx0, 196, bw, 48], (c, s) => each((i) => {
      const phi = phase(s, i);
      K.rod(c, cx(i), pinY(phi), cx(i), cy - throwR * Math.cos(phi * RAD), L('rods'));
    }), { move: true });

    add('pistons', [bx0, 144, bw, 52], (c, s) => each((i) => {
      const phi = phase(s, i), y = pinY(phi);
      if (s.running) K.chamber(c, cx(i), deck, bore - 1, y - 20 - deck, phi);
      smear(c, s, (back) => { c.translate(cx(i), pinY(phi - back)); K.piston(c, bore - 1.5, L('pistons')); });
      c.save(); c.translate(cx(i), y); K.piston(c, bore - 1.5, L('pistons')); c.restore();
    }), { move: true });

    add('head', [bx0, 82, bw, 52], (c) => {
      block(c, bx0 - 2, 80, bw + 4, 54, 5, L('head') >= 1 ? '#8d95a3' : '#6f7683');
      each((i) => {
        const xi = vx(i, -1), xe = vx(i, 1);
        tube(c, `M ${xi - 11} 80 C ${xi - 11} 104 ${xi - 1} 112 ${xi} 132`, 10, L('head') >= 1 ? '#3b4252' : '#262a33');
        tube(c, `M ${xe} 132 C ${xe + 1} 116 ${xe + 6} 112 ${xe + 6} 101`, 9, L('head') >= 1 ? '#4a3a34' : '#2b2523');
        if (L('head') >= 2) {
          c.strokeStyle = 'rgba(200,220,255,.45)'; c.lineWidth = 0.8;
          for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(xi - 4, 112 + k * 4, 4, 2.4, 3.9); c.stroke(); }
        }
        rr(c, xi - 9, 86, 18, 42, 5); paint(c, '#12141a');
        rr(c, xe - 9, 86, 18, 42, 5); paint(c, '#12141a');
        c.fillStyle = '#e9ebf0'; c.fillRect(cx(i) - 2.6, 100, 5.2, 20);
        c.fillStyle = '#8d95a5'; c.fillRect(cx(i) - 4, 119, 8, 8); c.fillStyle = '#c3cad6'; c.fillRect(cx(i) - 2, 127, 4, 6);
        c.fillStyle = '#17181d'; c.fillRect(cx(i) - 3.6, 88, 7.2, 13);
      });
    });

    // Head gasket along the joint; the race one is clamped down by studs.
    add('gasket', [bx0, 120, bw, 18], (c) => {
      const lv = L('gasket');
      c.fillStyle = lv ? '#dfe4ee' : '#3a3f4a';
      c.fillRect(bx0 - 3, 133, bw + 6, lv ? 3.6 : 2.4);
      if (lv) { c.fillStyle = '#565c68'; c.fillRect(bx0 - 3, 134.4, bw + 6, 0.9); }
      if (lv === 2) for (let i = 0; i <= n; i++) K.stud(c, bx0 + 8 + p * i, 133);
    });

    // Header runners collect into one log. The valve train is drawn over it, as in a cutaway.
    const runner = (i) => {
      const x = vx(i, 1) + 6, lv = L('headers');
      return lv === 0 ? `M ${x} 103 Q ${x + 12} 103 ${x + 14} 119 L ${x + 24} 119`
        : lv === 3 ? `M ${x} 101 C ${x + 26} 92 ${x + 10} 121 ${x + 40} 120`
          : `M ${x} 102 C ${x + 16} 100 ${x + 12} 119 ${x + 30} 119`;
    };
    const runnerW = () => (L('headers') === 0 ? 10 : 7.5 + L('headers') * 0.4);
    add('headers', [bx0 + 14, 108, bw + 20, 22], (c) => {
      const lv = L('headers');
      const skin = K.headerSkin(c, lv, bx0, 112, bx1 + 30, 200);
      each((i) => tube(c, runner(i), runnerW(), skin));
      tube(c, logPath, headerW(), skin);
      each((i) => {
        const x = vx(i, 1) + 6;
        rr(c, x - 4.5, 94, 9, 16, 2); paint(c, metal(c, x - 4.5, 94, 9, 16, lv === 0 ? '#6a5548' : '#aab1bd', true), '#111');
        bolt(c, x, 97, 1.5); bolt(c, x, 107, 1.5);
      });
    });

    add('valves', [bx0, 100, bw, 34], (c, s) => each((i) => {
      const phi = phase(s, i);
      for (const [side, lift] of [[-1, K.inletLift(phi)], [1, K.exhaustLift(phi)]]) {
        c.save(); c.translate(vx(i, side), deck); K.valve(c, lift * camLift, 29, bore * 0.34, L('valves')); c.restore();
      }
      if (s.running) K.spark(c, cx(i), deck + 1, phi);
    }), { move: true });

    add('cams', [bx0, 82, bw, 20], (c, s) => {
      c.beginPath(); c.rect(bx0 - 4, 81, bw + 8, 40); c.clip();
      c.fillStyle = round(c, 0, 91, 10, 7, K.LOBE[L('cams')]);
      c.fillRect(bx0 + 2, 91, bw - 4, 6);
      each((i) => {
        const phi = phase(s, i);
        K.lobe(c, vx(i, -1), 94, (90 + (phi - 95) / 2) * RAD, 6.4, camLift, L('cams'));
        K.lobe(c, vx(i, 1), 94, (90 + (phi - 625) / 2) * RAD, 6.4, camLift, L('cams'));
      });
    }, { move: true });

    add('manifold', [bx0, 8, bw, 46], (c) => {
      const lv = L('manifold');
      const skin = ['#3a3e48', '#8d95a5', '#c9d0dc', '#c9d0dc'][lv];
      if (cfg.sc && !cfg.cent) {
        const runner = ['#5b616c', '#8d95a5', '#c9d0dc', '#e8ecf4'][lv];
        each((i) => tube(c, `M ${vx(i, -1) - 11} 46 L ${vx(i, -1) - 11} 82`, 11 + lv * 1.5, runner));
        if (lv) { rr(c, bx0 + 14 - lv * 2, 48, bw - 36 + lv * 4, 5 + lv, 3); paint(c, metal(c, 0, 48, 1, 5 + lv, runner), '#111'); }
        return;
      }
      if (cfg.itb) {
        const [runner, ring] = STACK_SKIN[lv];
        each((i) => {
          const x = vx(i, -1) - 11;
          tube(c, `M ${x} 38 L ${x} 82`, 12 + lv * 0.8, runner);
          K.trumpet(c, x, 12, 13 + lv * 0.6, 28, '#d5dbe6');
          if (ring) { c.fillStyle = ring; c.fillRect(x - 6.5, 27, 13, 3 + lv); }
          bolt(c, x, 68, 2.2);
        });
        return;
      }
      each((i) => tube(c, `M ${vx(i, -1) - 2} 32 C ${vx(i, -1) - 14} 44 ${vx(i, -1) - 11} 58 ${vx(i, -1) - 11} 82`, 10 + lv * 0.8, skin));
      rr(c, bx0 + 8, 12, bw - 32, 26 + lv, 11); paint(c, metal(c, bx0, 12, bw, 28, skin), 'rgba(0,0,0,.75)');
      if (lv === 0) for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(bx0 + 30, 18 + k * 6, bw - 80, 1.6); }
      label(c, ['INTAKE PLENUM', 'STREET PLENUM', 'SPORT PLENUM', 'BILLET PLENUM'][lv], bx0 + bw / 2 - 10, 25 + lv / 2, 9, lv >= 2 ? '#1b1e27' : '#cfd6e6');
    });

    if (cfg.sc && !cfg.cent) add('blower', [bx0 + 4, 2, bw - 30, 50], (c) => K.blower(c, bx0 + 18, 4, bw - 44, 46, cfg.kitBlower, cfg.blower), { also: 'turbo' });

    // Throttle plates and their linkage follow the pedal.
    add('throttle', cfg.itb ? [vx(0, -1) - 26, 36, vx(n - 1, -1) - vx(0, -1) + 30, 22] : [bx1 - 30, 10, 30, 30], (c, s) => {
      if (cfg.itb) {
        const x0 = vx(0, -1) - 11, x1 = vx(n - 1, -1) - 11;
        each((i) => K.butterfly(c, vx(i, -1) - 11, 52, 5.6, s.throttle));
        const drop = s.throttle * 4, link = ['#eef2f9', '#8ecbff', '#2f7bff', '#e0262e'][L('throttle')];
        tube(c, `M ${x0 - 12} ${44 + drop} L ${x1 + 4} ${44 + drop}`, 2.6, link);
        each((i) => wire(c, `M ${vx(i, -1) - 11} ${44 + drop} L ${vx(i, -1) - 11} 52`, link, 1, 1.6));
        dot(c, x0 - 12, 44 + drop, 3.2 + L('throttle') * 0.5, '#d2a738', '#111');
        return;
      }
      K.throttleBody(c, bx1 - 15, 25, 8.5, s.throttle, L('throttle'));
    }, { move: true });

    add('head', [bx0, 62, bw, 20], (c) => {
      K.rr(c, bx0 + 2, 62, bw - 4, 20, 8);
      paint(c, metal(c, bx0 + 2, 62, bw - 4, 20, cfg.cover), 'rgba(0,0,0,.75)');
      if (L('head') === 3) {
        c.save(); c.clip();
        c.fillStyle = 'rgba(255,255,255,.1)';
        for (let i = 0; i * 6 < bw; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) c.fillRect(bx0 + 2 + i * 6, 62 + j * 6, 6, 6);
        c.restore();
      }
      c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(bx0 + 10, 64, bw - 20, 1.2);
      label(c, LETTER[e.id] || CODE[e.id], bx0 + bw / 2, 74, 11.5, L('head') === 1 ? '#22252c' : '#fff');
      each((i) => bolt(c, cx(i) + p * 0.34, 66, 2));
      dot(c, bx0 + 16, 68, 6.5, metal(c, bx0 + 10, 62, 13, 13, '#17181d'), '#8d95a5');
    });

    add('fuel', [bx0 + 8, 40, bw - 30, 16], (c) => {
      const lv = L('fuel');
      const rail = ['#3f9268', '#2f6fe0', '#b81a24', '#d2a738'][lv], inj = ['#3a3d45', '#3f8cff', '#e0262e', '#f2c200'][lv];
      each((i) => {
        c.save(); c.translate(vx(i, -1) + 3, 46); c.rotate(0.55);
        block(c, -3 - lv * 0.4, 0, 6 + lv * 0.8, 12 + lv, 2, inj, true);
        c.fillStyle = '#17181d'; c.fillRect(-3, 3, 6, 2.4);
        c.restore();
      });
      tube(c, `M ${bx0 + 14} 46 L ${bx1 - 34} 46`, 5 + lv * 0.9, rail);
      K.fitting(c, bx0 + 14, 46, '#2f7bff', 4); K.fitting(c, bx1 - 34, 46, '#d8262e', 4);
    });

    // Ignition: a distributor with red leads on the older engines, a coil on every plug otherwise.
    add('ecu', null, (c, s, t) => {
      const lit = s.running ? firingCyl(cfg, s.angle) : 0;
      if (DISTRIBUTOR[e.id]) {
        each((i) => wire(c, `M ${cx(i)} 56 C ${cx(i)} 38 ${bx1 - 6} 42 ${bx1 + 14 + (i - (n - 1) / 2) * 4.4} 62`, lit === i + 1 ? '#ffb3bd' : ['#d7222f', '#2f7bff', '#f2c200'][L('ignition')], t, 2.8));
        K.distributor(c, bx1 + 14, 82);
        each((i) => K.plugBoot(c, cx(i), 63));
        return;
      }
      each((i) => {
        K.coil(c, cx(i), 55);
        if (lit === i + 1) dot(c, cx(i), 53, 5, radial(c, cx(i), 53, 0, 5, [[0, '#fff'], [0.5, '#8ecbff'], [1, 'rgba(80,160,255,0)']]));
      });
    }, { move: true, link: true });
    if (L('ignition')) add('ignition', [bx0 + 6, 46, bw - 12, 16], (c) => each((i) => block(c, cx(i) - 6, 48, 12, 8, 2, SPARK[L('ignition')], true)), { move: true });

    // Cooling hoses and the accessory drive on the front of the block.
    add(null, null, (c) => {
      block(c, bx0 - 10, 66, 12, 14, 3, '#aab1bd');
      tube(c, `M 86 90 C 86 64 112 58 ${bx0 - 6} 73`, 11, cfg.hose);
      tube(c, `M 96 272 C 126 276 ${bx0 - 60} 218 ${bx0 - 28} 200`, 11, cfg.hose);
      K.clampBand(c, 87, 80, -76, 11); K.clampBand(c, bx0 - 18, 70, 16, 11); K.clampBand(c, 108, 270, -12, 11);
      // Alternator and its belt.
      const ax = bx0 - 46;
      c.strokeStyle = '#101116'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(ax - 4, 279); c.lineTo(bx0 - 24, 250); c.moveTo(ax + 4, 298); c.lineTo(bx0 - 14, 286); c.stroke();
      dot(c, ax, 288, 12, metal(c, ax - 12, 276, 24, 24, '#aab1bd'), '#111');
      for (let k = 0; k < 8; k++) dot(c, ax + Math.cos((k * TAU) / 8) * 7.5, 288 + Math.sin((k * TAU) / 8) * 7.5, 1.6, '#15161b');
      bolt(c, ax, 288, 3.6);
    });

    add('cams', [bx0 - 50, 78, 46, 210], (c, s) => {
      const belt = new Path2D(`M ${bx0 - 4.5} 96 L ${bx0 + 1} ${cy} A 19 19 0 0 1 ${bx0 - 37} ${cy} L ${bx0 - 36} 198 L ${bx0 - 48} 148 L ${bx0 - 35.5} 96 A 15.5 15.5 0 0 1 ${bx0 - 4.5} 96 Z`);
      c.strokeStyle = '#2b2e37'; c.lineWidth = 7; c.stroke(belt);
      c.strokeStyle = '#6b7282'; c.lineWidth = 3; c.setLineDash([3, 5]); c.lineDashOffset = -s.slow * 0.35; c.stroke(belt); c.setLineDash([]);
      K.gear(c, bx0 - 20, 96, 16, 18, (s.angle / 2) * RAD, ['#8d95a5', '#d8262e', '#8a4fd0', '#e0b445'][L('cams')]);
      K.gear(c, bx0 - 24, 198, 12.5, 14, s.angle * RAD, '#c01520');
      K.gear(c, bx0 - 18, cy, 19, 22, s.angle * RAD, ['#c01520', '#8d95a5', '#aab1bd', '#e8edf6'][L('crank')]);
      dot(c, bx0 - 40, 148, 8, metal(c, bx0 - 48, 140, 16, 16, '#8d95a5'), '#111'); bolt(c, bx0 - 40, 148);
    }, { move: true });

    add('flywheel', [bx1 + 3, cy - 46, 13, 92], (c, s) => {
      const lv = L('flywheel'), h = [90, 88, 86, 84][lv], x = bx1 + 4;
      block(c, x, cy - h / 2, lv === 0 ? 13 : 11, h, 3, K.FLY[lv]);
      c.fillStyle = '#0f1116';
      const off = ((s.slow * 0.22) % 14 + 14) % 14;
      for (let y = cy - h / 2 + 5 + off; lv && y < cy + h / 2 - 8; y += 14) c.fillRect(x + 2.5, y, lv === 3 ? 6.5 : 5, lv === 1 ? 3 : lv === 2 ? 5 : 8);
      c.fillStyle = '#c3cad6';
      for (let y = cy - h / 2 + 2; y < cy + h / 2 - 3; y += 6) c.fillRect(x - 2, y + (off % 6) - 3, 2, 3);
    }, { move: true, under: true });
    add('clutch', [bx1 + 17, cy - 40, 23, 80], (c) => {
      const lv = L('clutch');
      block(c, bx1 + 17, cy - 33, lv === 3 ? 5 : 8, 66, 2, K.PLATE[lv]);
      if (lv === 3) block(c, bx1 + 23, cy - 33, 5, 66, 2, K.PLATE[lv]);
      block(c, bx1 + 29, cy - 38, 11, 76, 4, lv >= 2 ? '#b81a24' : '#565c68');
      for (let y = cy - 28; y <= cy + 28; y += 14) bolt(c, bx1 + 34.5, y, 2);
    });
    const gw = Math.min(110, 636 - bx1 - 61);
    add('gearbox', [bx1 + 40, cy - 66, gw + 14, 112], (c) => K.gearbox(c, bx1 + 41, cy, gw, L('gearbox'), cfg.awd, cfg.speeds));

    // ---- air path ----
    if (cfg.tb) {
      // The last turbo breathes the air: the only one, the outer twin, or the big one of a compound.
      const [lx, lr] = turbos[turbos.length - 1];
      const ix = Math.min(lx + lr * 1.25 + 14, 578);
      late('intake', [ix - 10, compY - 30, 70, 60], (c) => {
        const lv = L('intake');
        tube(c, `M ${cfg.compound ? lx : turbos[0][0]} ${compY} L ${ix - 6} ${compY}`, Math.min(20, lr * 0.8) + lv, lv >= 2 ? '#c9d0dc' : '#2a2d35');
        K.airFilter(c, ix, compY - 18, lv);
      });
    } else if (cfg.itb) {
      late('intake', [bx0 + 6, 2, bw - 24, 20], (c) => {
        const lv = L('intake');
        if (!lv) return;
        const color = ['', '#3a3e47', '#d8262e', '#2250c8'][lv];
        each((i) => {
          const x = vx(i, -1) - 11;
          c.beginPath(); c.ellipse(x, 13, 14, 9 + lv, 0, Math.PI, TAU); c.closePath();
          paint(c, metal(c, x - 14, 2, 28, 14, color), 'rgba(0,0,0,.7)');
          c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.8;
          for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(x + k * 5, 13); c.lineTo(x + k * 3, 6); c.stroke(); }
          block(c, x - 14, 11, 28, 4, 2, '#d5dbe6');
        });
      });
    } else if (!cfg.cent) {
      late('intake', [500, 6, 100, 48], (c) => {
        const lv = L('intake');
        const pipe = lv >= 2 ? '#c9d0dc' : '#2a2d35';
        const stop = cfg.sc ? bx1 - 28 : bx1 - 6;
        tube(c, `M 540 28 C 506 28 ${bx1 + 20} 25 ${stop} 25`, 14 + lv, pipe);
        K.airFilter(c, 536, 10, lv);
        K.coupler(c, stop - 2, 17, 12, 16);
      });
    }

    // The pipes from the log into the turbine side.
    const intoTurbo = () => `M ${bx1 + 2} 119 C ${bx1 + 22} 119 ${bx1 + 10} ${turbY} ${turbos[0][0] - turbos[0][1] * 0.7} ${turbY}`;
    const intoSecond = () => {
      const [x, r] = turbos[0], [bx, br] = turbos[1];
      if (!cfg.compound) return `M ${bx1 + 2} 119 C ${bx1 + 42} 112 ${bx - br * 1.6} 132 ${bx - br * 0.7} ${turbY - 6}`;
      // Exhaust drives the small turbo first, then carries on into the big one.
      const [ox, oy] = K.turbOut(x, turbY, r);
      return `M ${ox} ${oy - 4} C ${ox + 2} ${oy + 24} ${bx - br * 1.6} ${turbY + br} ${bx - br * 0.7} ${turbY}`;
    };

    if (cfg.tb) {
      const feeds = cfg.compound ? [turbos[0]] : turbos;
      late('turbo', null, (c, s, t) => {
        // Oil feed lines and the pipe from the header log into the turbine.
        turbos.forEach(([x]) => braid(c, `M ${bx1 - 2} 150 C ${bx1 + 12} 150 ${x - 26} ${turbY - 29} ${x - 7} ${turbY - 29}`, 3, '#8d95a5', t));
        const skin = K.headerSkin(c, L('headers'), bx1, 119, bx1 + 60, turbY);
        tube(c, intoTurbo(), headerW(), skin, t);
        if (turbos[1]) tube(c, intoSecond(), headerW() * 0.85, skin, t);
      }, { link: true, ends: turbos.map(([x, r]) => [x - r * 0.7, turbY]) });
      late('turbo', [bx1 + 12, compY - 42, turbos.length > 1 ? 118 : 76, turbY - compY + 76], (c) => turbos.forEach(([x, r]) => {
        K.chra(c, x, compY + r * 0.78, turbY - r * 0.78);
        K.turbine(c, x, turbY, r);
        K.compressor(c, x, compY, r, cfg.finish);
      }));
      late('turbo', null, (c, s) => turbos.forEach(([x, r]) => {
        K.turboWheel(c, x, compY, r, s.spool, false);
        K.turboWheel(c, x, turbY, r, s.spool, true);
      }), { move: true });
      if (cfg.compound) {
        // The big compressor blows into the small one.
        const [hx, hr] = turbos[0], [x, r] = turbos[1];
        const [ox, oy] = K.compOut(x, compY, r);
        const end = [hx + hr * 0.95, compY - hr * 0.45];
        late('turbo', null, (c, s, t) => {
          tube(c, `M ${ox} ${oy} C ${ox - 4} ${oy - 18} ${end[0] + 16} ${end[1] - 16} ${end[0]} ${end[1]}`, 9, '#c9d0dc', t);
          if (t === undefined || t >= 1) K.coupler(c, ox - 7, oy - 4, 14, 8);
        }, { link: true, ends: [end] });
        late('turbo', null, (c) => {
          K.plate(c, 'HP', hx, (compY + turbY) / 2, 9);
          K.plate(c, 'LP', x, (compY + turbY) / 2, 9);
        });
      }
      late('intercooler', null, (c, s, t) => {
        const pipe = L('intercooler') >= 2 ? '#c9d0dc' : '#aab1bd';
        feeds.forEach(([x, r]) => {
          const [ox, oy] = K.compOut(x, compY, r);
          tube(c, `M ${ox} ${oy} C ${ox} ${oy - 18} 592 74 592 46`, 11, pipe, t);
          if (t === undefined || t >= 1) K.coupler(c, ox - 8, oy - 5, 16, 9);
        });
        tube(c, `M 474 28 C 456 28 ${bx1 + 22} 25 ${bx1 - 6} 25`, 12, pipe, t);
        if (t === undefined || t >= 1) K.coupler(c, bx1 - 8, 17, 12, 16);
      }, { link: true, also: 'turbo', ends: [[592, 46], [bx1 - 4, 25]] });
      late('intercooler', [468, 4, 134, 48], (c) => K.intercooler(c, 468, 6, 132, 44, L('intercooler')));
      // Wastegate: the little can on each turbo, or a separate valve on the manifold.
      if (!cfg.wastegate) {
        late('wastegate', [bx1 + 2, compY, 30, 40], (c) => turbos.forEach(([x, r]) => K.actuator(c, x - r * 0.95, compY + r * 0.85, 5)), { also: 'turbo' });
      } else {
        late('wastegate', [bx1 - 4, 126, 30, 40], (c) => {
          const big = cfg.wastegate === 2;
          tube(c, `M ${bx1 + 3} 119 L ${bx1 + 10} 142`, big ? 10 : 8, '#7b818c');
          if (big) tube(c, `M ${bx1 + 10} 152 C ${bx1 + 10} 180 ${bx1 + 15} 190 ${bx1 + 15} 214`, 8, '#c3cad6');
          else tube(c, `M ${bx1 + 10} 152 L ${bx1 + 21} 174`, 6, '#7b818c');
          K.wastegate(c, bx1 + 10, 148, big);
        }, { also: 'turbo' });
      }
      blowOff(late, cfg, bx1 + 15, 13, bx1 + 15, 26);
    } else {
      if (L('intercooler')) late('intercooler', [468, 58, 122, 42], (c) => {
        tube(c, `M 576 44 C 596 50 596 76 580 78`, 10, '#aab1bd');
        tube(c, `M 476 78 C 458 76 ${bx1 + 10} 52 ${bx1 - 8} 32`, 10, '#aab1bd');
        K.intercooler(c, 470, 60, 118, 36, L('intercooler'));
      });
      if (cfg.cent) {
        centrifugal(late, cfg, bx0 - 34, 150, 22, [bx0 - 18, cy], [bx0 + 12, 27]);
        blowOff(late, cfg, bx0 - 8, 14, bx0 - 8, 30);
      } else if (cfg.sc) {
        late('turbo', [bx0, 2, bw, 50], (c, s) => {
          const px = bx0 + 4, py = 28;
          const belt = new Path2D(`M ${px - 11} ${py} L ${bx0 - 38} ${cy} M ${px + 11} ${py} L ${bx0 - 3} ${cy - 6}`);
          c.strokeStyle = '#101116'; c.lineWidth = 6; c.stroke(belt);
          c.strokeStyle = '#4b505b'; c.lineWidth = 2; c.setLineDash([3, 5]); c.lineDashOffset = -s.slow * 0.5; c.stroke(belt); c.setLineDash([]);
          K.gear(c, px, py, 12, 16, s.angle * 2 * RAD, cfg.kitBlower ? '#8d95a5' : '#c9d0dc');
        }, { move: true });
        blowOff(late, cfg, bx1 + 15, 13, bx1 + 15, 26);
      }
    }

    late(null, null, lamps(cfg, bx0 + 98, 345, 'FIRING ' + order.join('-')), { move: true });

    // What gets hot enough to glow, from the exhaust valves down to the muffler.
    const hot = [];
    each((i) => {
      const xe = vx(i, 1);
      hot.push({ zone: 'port', w: 9, d: `M ${xe} 132 C ${xe + 1} 116 ${xe + 6} 112 ${xe + 6} 101` });
      hot.push({ zone: 'header', w: runnerW(), d: runner(i) });
      hot.push({ zone: 'port', live: (s) => [xe, deck + K.exhaustLift(phase(s, i)) * camLift + 1.5, bore * 0.17, 2.6, 0] });
    });
    hot.push({ zone: 'header', w: headerW(), d: logPath });
    if (cfg.tb) {
      hot.push({ zone: 'turbo', w: headerW(), d: intoTurbo() });
      if (turbos[1]) hot.push({ zone: 'turbo', w: headerW() * 0.85, d: intoSecond() });
      if (cfg.wastegate) hot.push({ zone: 'turbo', w: cfg.wastegate === 2 ? 10 : 8, d: `M ${bx1 + 3} 119 L ${bx1 + 10} 142` });
      turbos.forEach(([x, r]) => hot.push({ zone: 'turbo', snail: [x, turbY, r] }));
    }
    hot.push({ zone: 'down', w: exW, d: downPath.replace(' L 524 337', '') });
    hot.push({ zone: 'pipe', w: exW, d: `M ${bx1 + 50} 337 L 524 337` });
    return {
      parts: done(),
      hole: [cx(1) + 6, 252], smoke: [cx(1), 220],
      tips: [[612, 337, 1, K.bore(L('exhaust'), L('muffler'))]],
      hot,
    };
  }

  // ---------- banks of cylinders, seen from the front (V, W and boxer) ----------
  function banked(cfg) {
    const { L, kind, e, n } = cfg;
    const { add, late, done } = builder();
    const boxer = kind === 'boxer', w16 = kind === 'w';
    const cx = 330, cy = boxer ? 214 : 262;
    const throwR = (boxer ? 22 : 24) + (L('block') === 2 ? 4 : 0), len = boxer ? 66 : 74;
    const bore = (w16 ? 42 : 56) * (L('block') === 1 ? 1.1 : 1);
    const deck = throwR + len + 22, headTop = deck + 38, coverTop = headTop + 20;
    const a = boxer ? 90 : w16 ? 45 : BANK[e.layout];
    const banks = w16 ? [{ b: -56, f: 0, back: true }, { b: 56, f: 360, back: true }, { b: -34, f: 0 }, { b: 34, f: 360 }]
      : [{ b: -a, f: 0 }, { b: a, f: 360 }];
    const push = !!PUSHROD[e.id];
    const camLift = 4 + L('cams') * 1.8;
    const phase = (s, bank) => (((s.angle - bank.b + bank.f + (boxer && bank.b > 0 ? 180 : 0)) % 720) + 720) % 720;
    const pinD = (s, bank) => {
      const t = phase(s, bank) * RAD;
      return throwR * Math.cos(t) + Math.sqrt(len * len - throwR * throwR * Math.sin(t) * Math.sin(t));
    };
    // Run `fn` in a bank's own frame: the crank is at (0,0) and the cylinder points up (-y).
    const inBank = (c, deg, fn) => { c.save(); c.translate(cx, cy); c.rotate(deg * RAD); fn(); c.restore(); };
    const at = (deg, d, across) => {
      const t = deg * RAD;
      return [cx + Math.sin(t) * d + Math.cos(t) * (across || 0), cy - Math.cos(t) * d + Math.sin(t) * (across || 0)];
    };
    const front = banks.filter((b) => !b.back);
    const heads = w16 ? [{ b: -45 }, { b: 45 }] : front;
    const headW = w16 ? 88 : bore + 18;
    const sides = [-1, 1];
    const side = (deg) => (deg < 0 ? -1 : 1);
    const blockColor = ['#5c626e', '#666c78', '#495879'][L('block')];
    const perBank = Math.round(n / 2);
    // How many cylinders show as receding copies behind the front one.
    const depth = w16 ? 2 : Math.min(4, perBank - 1);
    const valley = boxer ? cy - 96 : cy - coverTop + (a <= 30 ? -4 : 6);
    const flyR = boxer ? 78 : 84;

    // ---- turbos ----
    const low = 300;
    const tr = (w16 ? [16, 16, 17, 19, 21, 23, 25] : [19, 20, 23, 26, 28, 31, 34])[cfg.size];
    const compY = low - Math.max(46, tr * 1.75);
    // [turbine x, side, radius, stage]. A compound puts its small (HP) and big (LP) turbo on one side.
    const turbos = !cfg.tb ? [] : cfg.compound ? [[cx + 150, 1, tr * 0.62, 'hp'], [cx + 208, 1, tr, 'lp']]
      : cfg.turbos === 4 ? [[cx - 212, -1, tr], [cx - 168, -1, tr], [cx + 168, 1, tr], [cx + 212, 1, tr]]
        : cfg.turbos === 1 ? [[cx + 182, 1, tr]] : [[cx - 182, -1, tr], [cx + 182, 1, tr]];
    const turbosOn = (s) => turbos.filter((t) => t[1] === s);
    // The ones whose outlets go to the intercooler.
    const feeds = turbos.filter((t) => t[3] !== 'lp');

    const exW = 9 + L('exhaust') * 1.6;
    const headerW = L('headers') === 0 ? 9.5 : 6.4 + L('headers') * 0.5;
    // Where a bank's header pipes end.
    const collector = (s) => {
      if (!cfg.tb) return [cx + s * 150, 316];
      const mine = turbosOn(s);
      const t = mine.length ? (s < 0 ? mine[mine.length - 1] : mine[0]) : turbos[0];
      return [t[0] - (mine.length ? s : 1) * t[2] * 0.7, low];
    };
    const pipeFor = (s, k) => {
      const [px, py] = at(s * (boxer ? 90 : w16 ? 45 : a), deck + 6 + k * 13, s * (headW / 2 - 2));
      const [ex, ey] = collector(s);
      if (boxer) {
        const crossing = cfg.tb && !turbosOn(s).length;
        return { from: [px, py], d: crossing ? `M ${px} ${py} C ${px} 336 ${cx} 344 ${ex} ${ey}` : `M ${px} ${py} C ${px} ${py + 40 + k * 4} ${ex - s * 6} ${ey - 30} ${ex} ${ey}` };
      }
      const bulge = L('headers') === 0 ? 14 : 30 + k * 7;
      return { from: [px, py], d: `M ${px} ${py} C ${px + s * bulge} ${py + 16} ${ex + s * (bulge - 10)} ${ey - 44} ${ex} ${ey}` };
    };

    cooling(add, cfg);
    extras(add, late, cfg,
      [44, 296, `M 106 303 C 150 304 ${cx - 120} 330 ${cx - 52} ${cy + 46}`, [cx - 52, cy + 46]],
      [606, 96, `M 620 96 C 618 54 ${cx + 170} 34 ${cx + 128} 30`, [cx + 128, 30]]);
    nitrous(add, late, cfg, [cx - 58, valley - 6], (x, y) => `M ${x} ${y} C ${x + 8} 62 64 74 104 68 C 170 60 ${cx - 108} 40 ${cx - 58} ${valley - 2}`);
    computer(add, late, cfg, `M 94 31 C 132 31 146 62 ${cx - 112} 66 C ${cx - 84} 70 ${cx - 50} ${valley - 2} ${cx - 22} ${valley + 2}`,
      sides.map((s) => { const [x, y] = at(s * (boxer ? 90 : a), coverTop - 12, -s * 14); return [cx + s * 22, valley + 4, x, y]; }));
    pump(add, late, cfg, `M 21 306 C 21 292 42 296 70 298 C 120 302 112 252 112 200 L 112 96 C 112 70 ${cx - 70} 64 ${cx - 30} ${valley + 10}`, [cx - 30, valley + 10]);

    add('exhaust', [4, 320, 110, 36], (c) => {
      const color = EXHAUST[L('exhaust')];
      sides.forEach((s) => {
        if (cfg.tb) {
          turbosOn(s).forEach(([x, , r, stage]) => {
            if (stage === 'hp') return;
            const [ox, oy] = K.turbOut(x, low, r);
            tube(c, `M ${ox} ${oy - 5} C ${ox + s * 4} 346 ${cx + s * 202} 340 ${cx + s * 220} 339`, exW, color);
          });
          if (!turbosOn(s).length) return;
        }
        c.save();
        if (s < 0) { c.translate(cx * 2, 0); c.scale(-1, 1); }
        if (cfg.tb) K.muffler(c, cx + 208, 339, 80, L('exhaust'), L('muffler'));
        else {
          tube(c, `M ${cx + 150} 316 C ${cx + 154} 334 ${cx + 158} 338 ${cx + 170} 338`, exW, color);
          K.cat(c, cx + 162, 338, 24, L('exhaust'));
          K.muffler(c, cx + 188, 338, 96, L('exhaust'), L('muffler'));
        }
        c.restore();
      });
    });
    if (cfg.tb && turbosOn(1).length) add('exhaust', [530, 322, 108, 34], () => {});
    add('muffler', [530, 322, 108, 34], () => {});

    add('flywheel', [cx - flyR, cy + 36, flyR * 2, flyR - 30], (c, s) => {
      const lv = L('flywheel');
      c.save(); c.translate(cx, cy); c.rotate(s.angle * RAD);
      K.gear(c, 0, 0, flyR, 64, 0, K.FLY[lv]);
      const holes = [0, 6, 10, 14][lv];
      c.globalAlpha = 1 - s.blur;
      for (let i = 0; i < holes; i++) dot(c, Math.cos((i * TAU) / holes) * flyR * 0.76, Math.sin((i * TAU) / holes) * flyR * 0.76, [0, 9, 8, 7][lv], '#0f1116', '#8d95a5');
      c.restore();
    }, { move: true, under: true });
    add('clutch', [cx - 70, cy + 40, 140, 26], (c) => {
      const lv = L('clutch');
      c.strokeStyle = K.PLATE[lv]; c.lineWidth = lv === 3 ? 5 : 8;
      c.beginPath(); c.arc(cx, cy, flyR - 20, 0, TAU); c.stroke();
      if (lv === 3) { c.beginPath(); c.arc(cx, cy, flyR - 29, 0, TAU); c.stroke(); }
    });

    add('block', [cx - 90, cy - 90, 180, 130], (c) => {
      // The cylinders behind show as darker copies stepping back.
      for (let k = depth; k >= 1; k--) {
        const dim = shade(blockColor, -0.22 - k * 0.09);
        c.save(); c.translate(0, -k * 6);
        dot(c, cx, cy, throwR + 34, dim, 'rgba(0,0,0,.8)');
        heads.forEach((bank) => inBank(c, bank.b, () => { rr(c, -headW / 2 + 1, -headTop, headW - 2, headTop - 20, 8); paint(c, dim, 'rgba(0,0,0,.8)'); }));
        c.restore();
      }
      banks.forEach((bank) => inBank(c, bank.b, () => {
        rr(c, -bore / 2 - 12, -deck, bore + 24, deck - 20, 8);
        paint(c, metal(c, -bore / 2 - 12, -deck, bore + 24, deck, bank.back ? shade(blockColor, -0.3) : blockColor, true), 'rgba(0,0,0,.8)', 1.4);
      }));
      dot(c, cx, cy, throwR + 34, metal(c, cx - 60, cy - 60, 120, 120, blockColor), 'rgba(0,0,0,.8)');
      banks.forEach((bank) => inBank(c, bank.b, () => {
        // Coolant jacket, liner and bore.
        c.fillStyle = bank.back ? '#123c70' : '#2b7fd8';
        c.fillRect(-bore / 2 - 8, -deck + 4, 4, deck - 62); c.fillRect(bore / 2 + 4, -deck + 4, 4, deck - 62);
        c.fillStyle = linear(c, -bore / 2, 0, bore / 2, 0, [[0, '#2b2f38'], [0.14, '#14161c'], [0.5, '#0b0c10'], [0.86, '#14161c'], [1, '#2b2f38']]);
        c.fillRect(-bore / 2, -deck, bore, deck - 34);
        c.fillStyle = L('block') === 1 ? '#d8262e' : '#aab1bd';
        c.fillRect(-bore / 2 - 2.6, -deck, 2.6, deck - 44); c.fillRect(bore / 2, -deck, 2.6, deck - 44);
      }));
      dot(c, cx, cy, throwR + 25, '#0d0f14', 'rgba(255,255,255,.14)');
      for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU + 0.39; bolt(c, cx + Math.cos(t) * (throwR + 30), cy + Math.sin(t) * (throwR + 30), 3); }
      K.oilPan(c, cx - 70, cx + 70, cy + throwR + 10, 37);
    });
    add('block', null, (c, s) => K.oil(c, cx - 70, cx + 70, cy + throwR + 10, 37, s.oil), { move: true });

    add('crank', [cx - 34, cy - 34, 68, 68], (c, s) => {
      const color = ['#535864', '#737a87', '#9aa2b0', '#d3dae6'][L('crank')];
      c.save(); c.translate(cx, cy); c.rotate(s.angle * RAD);
      // Counterweight opposite the pin.
      c.beginPath(); c.arc(0, 0, throwR + 19, 0.42, Math.PI - 0.42); c.lineTo(-9, -4); c.lineTo(9, -4); c.closePath();
      paint(c, metal(c, -40, -40, 80, 80, color), 'rgba(0,0,0,.75)');
      if (L('crank') >= 1) for (const dx of [-13, 0, 13]) dot(c, dx, throwR + 7, 3, '#111318');
      rr(c, -10, -throwR - 9, 20, throwR + 18, 9); paint(c, metal(c, -10, -throwR, 20, throwR, color, true), 'rgba(0,0,0,.75)');
      dot(c, 0, 0, 12, round(c, -12, -12, 24, 24, color), '#111');
      dot(c, 0, -throwR, 7.5, '#e8edf6', '#333');
      c.restore();
      if (boxer) { c.save(); c.translate(cx, cy); c.rotate((s.angle + 180) * RAD); rr(c, -8, -throwR - 7, 16, throwR + 12, 7); paint(c, color, '#111'); dot(c, 0, -throwR, 6, '#e8edf6'); c.restore(); }
    }, { move: true });

    add('rods', [cx - 60, cy - 80, 120, 60], (c, s) => banks.forEach((bank) => {
      const [px, py] = at(bank.b, pinD(s, bank));
      const pinAngle = (s.angle + (boxer && bank.b > 0 ? 180 : 0)) * RAD;
      c.globalAlpha = bank.back ? 0.6 : 1;
      K.rod(c, px, py, cx + Math.sin(pinAngle) * throwR, cy - Math.cos(pinAngle) * throwR, L('rods'));
      c.globalAlpha = 1;
    }), { move: true });

    add('pistons', [cx - 110, cy - deck - 2, 220, 60], (c, s) => banks.forEach((bank) => {
      const d = pinD(s, bank);
      inBank(c, bank.b, () => {
        c.globalAlpha = bank.back ? 0.62 : 1;
        if (s.running) K.chamber(c, 0, -deck, bore - 1, deck - d - 20, phase(s, bank));
        smear(c, s, (back) => { c.translate(0, -pinD({ angle: s.angle - back }, bank)); K.piston(c, bore - 1.5, L('pistons')); });
        c.translate(0, -d);
        K.piston(c, bore - 1.5, L('pistons'));
      });
    }), { move: true });

    add('head', [cx - 150, cy - coverTop, 300, 70], (c) => heads.forEach((bank) => inBank(c, bank.b, () => {
      block(c, -headW / 2, -headTop, headW, 38, 6, L('head') >= 1 ? '#8d95a3' : '#6f7683');
      const ports = w16 ? [-23, 23] : [0];
      ports.forEach((mid) => {
        const inner = -side(bank.b) * bore * 0.25;
        const pw = w16 ? 0.62 : 1;
        tube(c, `M ${mid + inner * pw} ${-deck - 2} C ${mid + inner * pw} ${-deck - 20} ${mid + inner * 1.5} ${-deck - 18} ${mid + inner * 2.6} ${-deck - 24}`, 10 * pw, L('head') >= 1 ? '#3b4252' : '#262a33');
        tube(c, `M ${mid - inner * pw} ${-deck - 2} C ${mid - inner * pw} ${-deck - 20} ${mid - inner * 1.5} ${-deck - 16} ${mid - inner * 2.6} ${-deck - 20}`, 9 * pw, L('head') >= 1 ? '#4a3a34' : '#2b2523');
        c.fillStyle = '#e9ebf0'; c.fillRect(mid - 2.4, -deck - 22, 4.8, 15);
        c.fillStyle = '#8d95a5'; c.fillRect(mid - 4, -deck - 9, 8, 7);
      });
    })));

    // Head gaskets along both joints; the race ones are clamped down by studs.
    add('gasket', [cx - 120, cy - deck - 16, 240, 26], (c) => heads.forEach((bank) => inBank(c, bank.b, () => {
      const lv = L('gasket');
      c.fillStyle = lv ? '#dfe4ee' : '#3a3f4a';
      c.fillRect(-headW / 2 - 1, -deck - 1.6, headW + 2, lv ? 3.6 : 2.4);
      if (lv === 2) for (const x of [-headW / 2 + 5, headW / 2 - 5]) K.stud(c, x, -deck - 1);
    })));

    add('valves', [cx - 130, cy - headTop, 260, 40], (c, s) => front.forEach((bank) => {
      const phi = phase(s, bank);
      inBank(c, bank.b, () => {
        for (const [dir, lift] of [[-side(bank.b), K.inletLift(phi)], [side(bank.b), K.exhaustLift(phi)]]) {
          c.save(); c.translate(dir * bore * 0.25, -deck); K.valve(c, lift * camLift, 27, bore * 0.32, L('valves')); c.restore();
        }
        if (s.running) K.spark(c, 0, -deck + 1, phi);
      });
    }), { move: true });

    add('cams', [cx - 140, cy - coverTop - 4, 280, 44], (c, s) => {
      if (push) {
        // One cam low in the valley works every valve through pushrods and rockers.
        const camD = throwR + 34;
        front.forEach((bank) => {
          const phi = phase(s, bank);
          inBank(c, bank.b, () => {
            for (const [dir, lift] of [[-side(bank.b), K.inletLift(phi)], [side(bank.b), K.exhaustLift(phi)]]) {
              const x = dir * bore * 0.25, up = lift * camLift, rodX = -side(bank.b) * (bore / 2 + 8) + dir * 3;
              tube(c, `M ${rodX} ${-camD - 8 + up * 0.3} L ${rodX} ${-headTop - 2 - up * 0.6}`, 3.4, '#aab1bd');
              tube(c, `M ${rodX} ${-headTop - 3 - up * 0.6} L ${x} ${-deck - 33 + up}`, 4.6, K.LOBE[L('cams')]);
              dot(c, x, -deck - 33 + up, 3, '#c3cad6', '#111');
            }
          });
        });
        K.lobe(c, cx, cy - camD - 2, (s.angle / 2) * RAD, 8, camLift, L('cams'));
        K.lobe(c, cx, cy - camD - 2, (s.angle / 2 + 130) * RAD, 8, camLift * 0.8, L('cams'));
        return;
      }
      front.forEach((bank) => {
        const phi = phase(s, bank);
        inBank(c, bank.b, () => {
          c.beginPath(); c.rect(-headW / 2, -deck - 37, headW, 30); c.clip();
          K.lobe(c, -side(bank.b) * bore * 0.25, -deck - 36, (90 + (phi - 95) / 2) * RAD, 6, camLift, L('cams'));
          K.lobe(c, side(bank.b) * bore * 0.25, -deck - 36, (90 + (phi - 625) / 2) * RAD, 6, camLift, L('cams'));
        });
      });
    }, { move: true });

    // Cam covers, with the ones behind them stepping back.
    add('head', [cx - 190, cy - coverTop - 6, 380, 30], (c) => {
      for (let k = depth; k >= 1; k--) {
        c.save(); c.translate(0, -k * 6);
        heads.forEach((bank) => inBank(c, bank.b, () => { rr(c, -headW / 2 + 2, -coverTop, headW - 4, 19, 7); paint(c, shade(cfg.cover, -0.2 - k * 0.1), 'rgba(0,0,0,.85)'); }));
        c.restore();
      }
      heads.forEach((bank) => inBank(c, bank.b, () => {
        rr(c, -headW / 2 + 1, -coverTop, headW - 2, 21, 8);
        paint(c, metal(c, -headW / 2 + 1, -coverTop, headW - 2, 21, cfg.cover), 'rgba(0,0,0,.75)');
        c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-headW / 2 + 8, -coverTop + 2, headW - 16, 1.2);
        bolt(c, -headW / 2 + 7, -coverTop + 11); bolt(c, headW / 2 - 7, -coverTop + 11);
        c.save(); c.translate(0, -coverTop + 11.5);
        // Keep lettering the right way up on either bank.
        if (bank.b >= 90 || bank.b <= -90) c.rotate(-side(bank.b) * Math.PI);
        label(c, boxer && bank.b > 0 ? 'DOHC 16V' : BANKLETTER[e.id] || CODE[e.id], 0, 0, 10.5, L('head') === 1 ? '#22252c' : '#fff');
        c.restore();
      }));
    });

    add('headers', [cx - 190, cy - 110, 380, 110], (c) => {
      const lv = L('headers');
      sides.forEach((s) => {
        const [ex, ey] = collector(s);
        for (let k = 2; k >= 0; k--) {
          const pipe = pipeFor(s, k);
          tube(c, pipe.d, headerW, lv === 3 ? K.headerSkin(c, 3, pipe.from[0], pipe.from[1], ex, ey) : shade(['#5a4438', '#7b818c', '#b9c0cc'][lv], -k * 0.12));
          block(c, pipe.from[0] - 5, pipe.from[1] - 5, 10, 10, 2, lv === 0 ? '#6a5548' : '#aab1bd');
          bolt(c, pipe.from[0], pipe.from[1], 1.8);
        }
      });
    });

    add('manifold', [cx - 90, valley - 42, 180, 66], (c) => {
      const lv = L('manifold');
      const skin = ['#3a3e48', '#8d95a5', '#c9d0dc', '#c9d0dc'][lv];
      const port = sides.map((s) => (boxer ? at(s * 90, deck + 20, -s * (headW / 2 - 2)) : at(s * (w16 ? 45 : a), deck + 24, -s * (headW / 2 - 4))));
      if (cfg.sc && !cfg.cent) {
        const runner = ['#5b616c', '#8d95a5', '#c9d0dc', '#e8ecf4'][lv];
        port.forEach((pt, i) => tube(c, `M ${cx + sides[i] * 30} ${valley + 2} C ${cx + sides[i] * 46} ${valley + 8} ${pt[0] - sides[i] * 6} ${pt[1] - 12} ${pt[0]} ${pt[1]}`, 15 + lv * 1.5, runner));
        if (lv) { rr(c, cx - 62 - lv * 2, valley + 9, 124 + lv * 4, 6 + lv, 3); paint(c, metal(c, 0, valley + 9, 1, 6 + lv, runner), '#111'); }
        return;
      }
      if (cfg.itb) {
        const spread = perBank >= 6 ? 11 : 13, [runner, ring] = STACK_SKIN[lv];
        sides.forEach((s, i) => {
          for (let k = perBank - 1; k >= 0; k--) {
            const x = cx + s * (15 + k * spread), top = valley - 44 - k * 4;
            const px = port[i][0] - s * k * 2, py = port[i][1] - k * 4;
            tube(c, `M ${x} ${top + 18} C ${x} ${top + 42} ${px - s * 14} ${py - 22} ${px} ${py}`, 9 - k * 0.4 + lv * 0.5, shade(runner, -k * 0.1));
            K.trumpet(c, x, top, 11 - k * 0.5 + lv * 0.4, 22, shade('#d5dbe6', -k * 0.08));
            if (ring) { c.fillStyle = shade(ring, -k * 0.08); c.fillRect(x - 5, top + 12, 10, 2.5 + lv * 0.7); }
          }
        });
        return;
      }
      port.forEach((pt, i) => {
        for (let k = 2; k >= 0; k--) tube(c, `M ${cx + sides[i] * (10 + k * 9)} ${valley - 8} C ${cx + sides[i] * (44 + k * 8)} ${valley - 4} ${pt[0] - sides[i] * (8 - k * 4)} ${pt[1] - 22 + k * 5} ${pt[0]} ${pt[1] + k * 3}`, 8 + lv * 0.8, skin);
      });
      rr(c, cx - 56, valley - 28, 112, 28 + lv, 13); paint(c, metal(c, cx - 56, valley - 28, 112, 30, skin), 'rgba(0,0,0,.75)');
      label(c, ['INTAKE', 'STREET PLENUM', 'SPORT PLENUM', 'BILLET PLENUM'][lv], cx, valley - 13, 9.5, lv >= 2 ? '#1b1e27' : '#cfd6e6');
      block(c, cx - 8, valley - 34, 16, 8, 2, '#aab1bd', true);
    });

    const onTop = cfg.sc && !cfg.cent;
    if (onTop) add('blower', [cx - 68, valley - 42, 122, 54], (c) => K.blower(c, cx - 54, valley - 42, 108, 52, cfg.kitBlower, cfg.blower), { also: 'turbo' });

    // Throttle plates follow the pedal.
    const gate = onTop ? [cx + 60, valley - 22] : [cx, valley - 41];
    add('throttle', cfg.itb ? [cx - 60, valley - 34, 120, 22] : [gate[0] - 15, gate[1] - 15, 30, 30], (c, s) => {
      if (cfg.itb) {
        const spread = perBank >= 6 ? 11 : 13;
        sides.forEach((d) => {
          for (let k = perBank - 1; k >= 0; k--) K.butterfly(c, cx + d * (15 + k * spread), valley - 44 - k * 4 + 26, 4.6 - k * 0.2, s.throttle);
        });
        const drop = s.throttle * 3.5, link = ['#eef2f9', '#8ecbff', '#2f7bff', '#e0262e'][L('throttle')];
        const far = 15 + (perBank - 1) * spread, rise = (perBank - 1) * 4;
        sides.forEach((d) => tube(c, `M ${cx + d * 10} ${valley - 24 + drop} L ${cx + d * (far + 6)} ${valley - 24 - rise + drop}`, 2.4, link));
        tube(c, `M ${cx - 10} ${valley - 24 + drop} L ${cx + 10} ${valley - 24 + drop}`, 2.4, link);
        dot(c, cx, valley - 24 + drop, 3.6 + L('throttle') * 0.5, '#d2a738', '#111');
        return;
      }
      K.throttleBody(c, gate[0], gate[1], 8, s.throttle, L('throttle'));
    }, { move: true });

    add('fuel', [cx - 80, valley, 160, 24], (c) => {
      const lv = L('fuel');
      const rail = ['#3f9268', '#2f6fe0', '#b81a24', '#d2a738'][lv], inj = ['#3a3d45', '#3f8cff', '#e0262e', '#f2c200'][lv];
      sides.forEach((s) => {
        const [px, py] = boxer ? at(s * 90, deck + 14, -s * (headW / 2 + 6)) : at(s * (w16 ? 45 : a), deck + 28, -s * (headW / 2 + 2));
        c.save(); c.translate(px - s * 2, py); c.rotate(-s * 0.7);
        block(c, -3.5 - lv * 0.4, -8, 7 + lv * 0.8, 16 + lv, 2, inj, true);
        c.restore();
        tube(c, `M ${px - s * 8} ${py - 9} L ${cx + s * 8} ${valley + 10}`, 3.6 + lv * 0.8, rail);
      });
      K.fitting(c, cx, valley + 10, rail, 6 + lv);
    });

    // A coil on every plug, stepping back down each bank.
    add('ecu', null, (c, s) => {
      const lit = s.running ? firingCyl(cfg, s.angle) : 0;
      heads.forEach((bank) => {
        const mine = bank.b < 0 ? 1 : 0;
        for (let k = depth; k >= 0; k--) {
          const on = lit && lit % 2 === mine && Math.min(depth, Math.floor((lit - 1) / 2)) === k;
          c.save(); c.translate(0, -k * 6);
          inBank(c, bank.b, () => {
            K.coil(c, 0, -coverTop - 7);
            if (on) dot(c, 0, -coverTop - 9, 8, radial(c, 0, -coverTop - 9, 0, 8, [[0, '#fff'], [0.4, '#8ecbff'], [1, 'rgba(80,160,255,0)']]));
          });
          c.restore();
        }
      });
    }, { move: true });
    if (L('ignition')) {
      add('ignition', [cx - 130, cy - coverTop - 20, 260, 30], (c) => heads.forEach((bank) => {
        for (let k = depth; k >= 0; k--) {
          c.save(); c.translate(0, -k * 6);
          inBank(c, bank.b, () => block(c, -6, -coverTop - 13, 12, 7, 2, SPARK[L('ignition')], true));
          c.restore();
        }
      }), { move: true });
    }

    // Radiator hoses to the thermostat and the water pump.
    const pumpY = cy - (push ? 92 : 58);
    const outlet = boxer ? at(-90, deck + 16, headW / 2 + 4) : at(-a, coverTop - 8, -(headW / 2 + 3));
    const inlet = [cx - throwR - 30, cy + 24];
    add(null, null, (c) => {
      tube(c, `M 86 90 C 108 58 ${outlet[0] - 36} ${outlet[1] - 52} ${outlet[0]} ${outlet[1]}`, 11, cfg.hose);
      tube(c, `M 96 272 C 140 278 ${inlet[0] - 70} ${inlet[1] + 26} ${inlet[0]} ${inlet[1]}`, 10, cfg.hose);
      block(c, outlet[0] - 7, outlet[1] - 7, 14, 14, 3, '#aab1bd');
      block(c, inlet[0] - 4, inlet[1] - 8, 14, 16, 3, '#aab1bd');
      K.clampBand(c, 89, 80, -58, 11); K.clampBand(c, 106, 273, 4, 10);
    });
    add(null, null, (c, s) => K.gear(c, cx, pumpY, 11.5, 14, s.angle * RAD, '#c01520'), { move: true });

    // ---- air path ----
    if (cfg.tb) {
      // Each outer compressor draws through its own filter.
      late('intake', [cx + 208, compY - 26, 90, 52], (c) => {
        const lv = L('intake');
        sides.forEach((s) => {
          const mine = turbosOn(s);
          if (!mine.length) return;
          const [x, , r] = s < 0 ? mine[0] : mine[mine.length - 1];
          const rx = s < 0 ? cx * 2 - x : x, fx = Math.min(rx + r + 16, 578);
          c.save();
          if (s < 0) { c.translate(cx * 2, 0); c.scale(-1, 1); }
          tube(c, `M ${rx} ${compY} L ${fx - 4} ${compY}`, Math.min(18, r * 0.8) + lv, lv >= 2 ? '#c9d0dc' : '#2a2d35');
          if (lv || s > 0) K.airFilter(c, fx, compY - 18, lv);
          c.restore();
          if (!lv && s < 0) K.airFilter(c, x - r - 62, compY - 18, 0);
        });
      });
      late('turbo', null, (c, s, t) => turbos.forEach(([x, d]) => {
        braid(c, `M ${cx + d * 52} ${cy + 26} C ${cx + d * 100} ${cy + 46} ${x - d * 30} ${low - 30} ${x - d * 6} ${(compY + low) / 2}`, 3, '#8d95a5', t);
      }), { link: true, ends: turbos.map(([x]) => [x, (compY + low) / 2]) });
      late('turbo', [cx + 148, compY - 40, 70, low - compY + 76], (c) => turbos.forEach(([x, , r]) => {
        K.chra(c, x, compY + r * 0.78, low - r * 0.78);
        K.turbine(c, x, low, r);
        K.compressor(c, x, compY, r, cfg.finish);
      }));
      if (turbosOn(-1).length) late('turbo', [cx - 218, compY - 40, 70, low - compY + 76], () => {});
      late('turbo', null, (c, s) => turbos.forEach(([x, d, r]) => {
        K.turboWheel(c, x, compY, r, s.spool * d, false);
        K.turboWheel(c, x, low, r, s.spool * d, true);
      }), { move: true });
      if (cfg.compound) {
        // Exhaust drives the small turbo then the big one; the big compressor blows into the small one.
        const [hx, , hr] = turbos[0], [x, , r] = turbos[1];
        const [ox, oy] = K.compOut(x, compY, r);
        const [ex, ey] = K.turbOut(hx, low, hr);
        const end = [hx + hr * 0.95, compY - hr * 0.45];
        late('turbo', null, (c, s, t) => {
          tube(c, `M ${ex} ${ey - 4} C ${ex} ${ey + 16} ${x - r * 1.5} ${low + r} ${x - r * 0.7} ${low}`, headerW, '#7b818c', t);
          tube(c, `M ${ox} ${oy} C ${ox - 4} ${oy - 18} ${end[0] + 16} ${end[1] - 16} ${end[0]} ${end[1]}`, 9, '#c9d0dc', t);
          if (t === undefined || t >= 1) K.coupler(c, ox - 7, oy - 4, 14, 8);
        }, { link: true, ends: [end] });
        late('turbo', null, (c) => {
          K.plate(c, 'HP', hx, (compY + low) / 2, 9);
          K.plate(c, 'LP', x, (compY + low) / 2, 9);
        });
      }
      late('intercooler', null, (c, s, t) => {
        const pipe = L('intercooler') >= 2 ? '#c9d0dc' : '#aab1bd';
        sides.forEach((d) => {
          const outs = feeds.filter((f) => f[1] === d).map(([x, , r]) => K.compOut(x, compY, r)).sort((p, q) => d * (q[0] - p[0]));
          if (!outs.length) return;
          const [ox, oy] = outs[0];
          if (outs[1]) tube(c, `M ${outs[1][0]} ${outs[1][1]} C ${outs[1][0]} ${oy - 26} ${ox} ${oy - 6} ${ox} ${oy - 24}`, 8, pipe, t);
          tube(c, `M ${ox} ${oy} C ${ox + d * 30} ${oy - 76} ${cx + d * 170} 12 ${cx + d * 78} 22`, 11, pipe, t);
          if (t === undefined || t >= 1) outs.forEach(([x, y]) => K.coupler(c, x - 8, y - 5, 16, 9));
        });
        if (feeds.length === 1) tube(c, `M ${cx - 74} 30 C ${cx - 90} 56 ${cx - 40} 52 ${cx - 9} ${valley - 41}`, 11, pipe, t);
        else tube(c, `M ${cx} 36 L ${cx} ${valley - 48}`, 13, pipe, t);
      }, { link: true, also: 'turbo', ends: [[cx + 78, 22], [cx, valley - 41]] });
      late('intercooler', [cx - 80, 4, 160, 40], (c) => K.intercooler(c, cx - 78, 4, 156, 40, L('intercooler')));
      // Wastegates: the little can on each turbo, or a separate valve beside each turbine.
      const gated = turbos.filter((t, i) => (cfg.compound ? i === 0 : turbos.findIndex((u) => u[1] === t[1]) === i));
      late('wastegate', [gated[0][0] - tr - 26, low - 56, 40, 60], (c) => {
        if (!cfg.wastegate) { turbos.forEach(([x, d, r]) => K.actuator(c, x + d * r * 0.95, compY + r * 0.85, 5)); return; }
        const big = cfg.wastegate === 2;
        gated.forEach(([x, d, r]) => {
          const wx = x - d * (r + 13), wy = low - 26;
          tube(c, `M ${x - d * r * 0.7} ${low - 4} L ${wx} ${wy + 4}`, big ? 10 : 8, '#7b818c');
          if (big) tube(c, `M ${wx} ${wy + 6} C ${wx} ${wy + 30} ${wx - d * 6} ${wy + 34} ${wx - d * 6} ${wy + 54}`, 8, '#c3cad6');
          K.wastegate(c, wx, wy, big);
        });
      }, { also: 'turbo' });
      if (feeds.length === 1) blowOff(late, cfg, cx - 62, 56, cx - 56, 46);
      else blowOff(late, cfg, cx + 20, 56, cx, 56);
    } else {
      if (L('intercooler')) late('intercooler', [132, 4, 122, 42], (c) => {
        tube(c, `M 250 24 C 270 24 280 40 ${cx - 20} ${valley - 42}`, 10, '#aab1bd');
        K.intercooler(c, 136, 4, 118, 40, L('intercooler'));
      });
      if (!cfg.cent) late('intake', [cx + 140, 12, 100, 52], (c) => {
        const lv = L('intake');
        if (cfg.itb) {
          if (!lv) return;
          const color = ['', '#3a3e47', '#d8262e', '#2250c8'][lv], spread = perBank >= 6 ? 11 : 13;
          sides.forEach((s) => {
            for (let k = perBank - 1; k >= 0; k--) {
              const x = cx + s * (15 + k * spread), top = valley - 44 - k * 4;
              c.beginPath(); c.ellipse(x, top + 1, 11.5 - k * 0.5, 7 + lv, 0, Math.PI, TAU); c.closePath();
              paint(c, metal(c, x - 11, top - 9, 22, 12, color), 'rgba(0,0,0,.7)');
            }
          });
          return;
        }
        const pipe = lv >= 2 ? '#c9d0dc' : '#2a2d35';
        const end = cfg.sc ? `${cx + 50} ${valley - 20}` : `${cx + 12} ${valley - 41}`;
        tube(c, `M ${cx + 156} 36 C ${cx + 100} 36 ${cx + 78} ${valley - 40} ${end}`, 14 + lv, pipe);
        K.airFilter(c, cx + 156, 18, lv);
      });
      if (cfg.cent) {
        centrifugal(late, cfg, cx - 170, 128, 22, [cx, cy], [cx - 12, valley - 41]);
        blowOff(late, cfg, cx - 70, 24, cx - 62, valley - 40);
      } else if (cfg.sc) {
        // The blower drive runs straight down the front of the engine to the crank pulley.
        late('turbo', [cx - 18, valley - 18, 36, 40], (c, s) => {
          const py = valley - 4;
          const belt = new Path2D(`M ${cx - 12} ${py} A 12 12 0 0 1 ${cx + 12} ${py} L ${cx + 16} ${cy} A 16 16 0 0 1 ${cx - 16} ${cy} Z`);
          c.strokeStyle = '#2b2e37'; c.lineWidth = 6; c.stroke(belt);
          c.strokeStyle = '#6b7282'; c.lineWidth = 2; c.setLineDash([3, 5]); c.lineDashOffset = -s.slow * 0.5; c.stroke(belt); c.setLineDash([]);
          K.gear(c, cx, py, 12, 16, s.angle * 2 * RAD, cfg.kitBlower ? '#8d95a5' : '#c9d0dc');
          K.gear(c, cx, cy, 16, 20, s.angle * RAD, '#8d95a5');
        }, { move: true });
        blowOff(late, cfg, cx + 108, 18, cx + 108, 36);
      }
    }

    gearboxTag(late, cfg, cx, cy + throwR + 42);
    late(null, null, lamps(cfg, cx - (n - 1) * 5.75 + 12, 353, 'FIRING'), { move: true });

    const tips = [];
    sides.forEach((s) => { if (!cfg.tb || turbosOn(s).length) tips.push([cx + s * (cfg.tb ? 287 : 283), cfg.tb ? 339 : 338, s, K.bore(L('exhaust'), L('muffler'))]); });

    const hot = [];
    // Exhaust ports and valve faces, each in its own bank's frame.
    heads.forEach((bank) => (w16 ? [-23, 23] : [0]).forEach((mid) => {
      const inner = -side(bank.b) * bore * 0.25, pw = w16 ? 0.62 : 1;
      hot.push({ zone: 'port', w: 9 * pw, frame: [cx, cy, bank.b], d: `M ${mid - inner * pw} ${-deck - 2} C ${mid - inner * pw} ${-deck - 20} ${mid - inner * 1.5} ${-deck - 16} ${mid - inner * 2.6} ${-deck - 20}` });
    }));
    front.forEach((bank) => hot.push({ zone: 'port', live: (s) => {
      const t = bank.b * RAD, x = side(bank.b) * bore * 0.25, y = -deck + K.exhaustLift(phase(s, bank)) * camLift + 1.5;
      return [cx + x * Math.cos(t) - y * Math.sin(t), cy + x * Math.sin(t) + y * Math.cos(t), bore * 0.16, 2.6, bank.b];
    } }));
    sides.forEach((s) => { for (let k = 0; k < 3; k++) hot.push({ zone: 'header', w: headerW, d: pipeFor(s, k).d }); });
    if (cfg.tb) {
      turbos.forEach(([x, , r]) => hot.push({ zone: 'turbo', snail: [x, low, r] }));
      if (cfg.compound) {
        const [hx, , hr] = turbos[0], [x, , r] = turbos[1];
        const [ex, ey] = K.turbOut(hx, low, hr);
        hot.push({ zone: 'turbo', w: headerW, d: `M ${ex} ${ey - 4} C ${ex} ${ey + 16} ${x - r * 1.5} ${low + r} ${x - r * 0.7} ${low}` });
      }
      turbos.forEach(([x, d, r, stage]) => {
        if (stage === 'hp') return;
        const [ox, oy] = K.turbOut(x, low, r);
        hot.push({ zone: 'down', w: exW, d: `M ${ox} ${oy - 5} C ${ox + d * 4} 346 ${cx + d * 202} 340 ${cx + d * 220} 339` });
      });
    } else sides.forEach((s) => hot.push({ zone: 'down', w: exW, d: `M ${cx + s * 150} 316 C ${cx + s * 154} 334 ${cx + s * 158} 338 ${cx + s * 170} 338` }));
    return { parts: done(), hole: [cx - 26, cy + 4], smoke: [cx - 20, cy - 30], tips, hot };
  }

  // ---------- two or three rotors, each housing opened toward us ----------
  function rotary(cfg) {
    const { L, n, e } = cfg;
    const { add, late, done } = builder();
    const R = n === 3 ? 50 : 66, ecc = n === 3 ? 8 : 10.5, cy = 208;
    const xs = n === 3 ? [188, 308, 428] : [232, 388];
    const last = xs[n - 1], mid = (xs[0] + last) / 2;
    const tr = [20, 21, 23, 25, 27, 29, 31][cfg.size];
    const logY = cy + R + 36;
    const compY = 160, turbY = 220;
    // [centre x, radius] of each turbo, laid out as on the inline engine.
    const turbos = !cfg.tb ? [] : cfg.compound ? [[522, tr * 0.62], [582, tr]]
      : cfg.turbos === 2 ? [[528, tr * 0.82], [590, tr * 0.82]] : [[556, tr]];
    const trochoid = (c, x, grow) => {
      c.beginPath();
      for (let i = 0; i <= 96; i++) {
        const t = (i / 96) * TAU;
        const px = x + ecc * Math.cos(3 * t) + (R + grow) * Math.cos(t), py = cy + ecc * Math.sin(3 * t) + (R + grow) * Math.sin(t);
        c[i ? 'lineTo' : 'moveTo'](px, py);
      }
      c.closePath();
    };
    const turnOf = (s, i) => (((s.angle + (i * 360) / n) % 360) + 360) % 360;
    const rotorAt = (s, i) => {
      const theta = (s.angle + (i * 360) / n) * RAD;
      const x = xs[i] + ecc * Math.cos(theta), y = cy + ecc * Math.sin(theta);
      const tips = [0, 1, 2].map((k) => { const a = theta / 3 + (k * TAU) / 3; return [x + R * Math.cos(a), y + R * Math.sin(a)]; });
      return { x, y, theta, tips };
    };
    const inPort = (x) => [x - R * 0.62, cy - R * 0.45];
    const exPort = (x) => [x - R * 0.62, cy + R * 0.45];
    const exW = 9 + L('exhaust') * 1.8;
    const headerW = L('headers') === 0 ? 14 : 11 + L('headers');
    const logPath = cfg.tb ? `M ${xs[0] - R * 0.4} ${logY} L ${last + 10} ${logY} C ${turbos[0][0] - 60} ${logY} ${turbos[0][0] - 66} ${turbY} ${turbos[0][0] - turbos[0][1] * 0.75} ${turbY}`
      : `M ${xs[0] - R * 0.4} ${logY} L ${last + 40} ${logY} C 506 ${logY} 504 337 528 337`;
    let downPath = '';
    if (cfg.tb) { const [x, r] = turbos[cfg.compound ? 1 : 0]; const [ox, oy] = K.turbOut(x, turbY, r); downPath = `M ${ox} ${oy - 4} C ${ox} ${oy + 40} 504 337 528 337`; }

    cooling(add, cfg);
    extras(add, late, cfg,
      [44, 314, `M 106 320 C 140 322 ${xs[0] - R} 308 ${xs[0] - R * 0.6} ${cy + R + 14}`, [xs[0] - R * 0.6, cy + R + 14]],
      [606, 250, `M 620 250 C 626 90 ${last + 120} 40 ${last + 40} 66`, [last + 40, 66]]);
    nitrous(add, late, cfg, [xs[0] - 58, 82], (x, y) => `M ${x} ${y} C ${x + 8} 62 66 74 104 72 C 124 72 120 86 ${xs[0] - 58} 88`);
    computer(add, late, cfg, `M 94 31 C 118 32 118 56 150 56 L ${last + 14} 56`,
      xs.map((x) => [x + 14, 56, x + 14, cy - R - 12]));
    pump(add, late, cfg, `M 21 306 C 21 294 46 298 70 300 C 108 304 112 270 112 240 L 112 130 C 112 114 116 110 ${xs[0] - R * 0.62} 112`, [xs[0] - R * 0.62, 112]);

    // The bellhousing drops from behind the housings to the gearbox.
    add(null, null, (c) => {
      c.beginPath();
      c.moveTo(mid - 44, cy + R * 0.5); c.lineTo(mid + 44, cy + R * 0.5); c.lineTo(mid + 32, 328); c.lineTo(mid - 32, 328);
      c.closePath();
      paint(c, metal(c, mid - 44, cy, 88, 328 - cy, '#565c68'), '#111');
      for (const s of [-1, 1]) { bolt(c, mid + s * 30, 318, 2.4); bolt(c, mid + s * 34, 304, 2.4); }
    });

    add('exhaust', [500, 322, 120, 34], (c) => {
      const color = EXHAUST[L('exhaust')];
      if (cfg.tb && cfg.turbos === 2 && !cfg.compound) {
        const [x, r] = turbos[1];
        const [ox, oy] = K.turbOut(x, turbY, r);
        tube(c, `M ${ox} ${oy - 4} C ${ox} ${oy + 44} 540 ${oy + 30} 524 337`, exW * 0.8, color);
      }
      if (cfg.tb) tube(c, downPath, exW, color);
      K.muffler(c, 520, 337, 94, L('exhaust'), L('muffler'));
    });
    add('muffler', [520, 320, 98, 34], () => {});

    add('flywheel', [last + R - 6, cy - R, 28, R * 2], (c, s) => {
      const lv = L('flywheel'), r = R + 14;
      c.save(); c.translate(last + 18, cy); c.rotate(s.angle * RAD);
      K.gear(c, 0, 0, r, 60, 0, K.FLY[lv]);
      const holes = [0, 6, 10, 14][lv];
      c.globalAlpha = 1 - s.blur;
      for (let i = 0; i < holes; i++) dot(c, Math.cos((i * TAU) / holes) * r * 0.82, Math.sin((i * TAU) / holes) * r * 0.82, 5.5, '#0f1116', '#8d95a5');
      c.restore();
    }, { move: true, under: true });
    add('clutch', [last + R + 8, cy - 36, 22, 72], (c) => {
      const lv = L('clutch');
      c.strokeStyle = K.PLATE[lv]; c.lineWidth = lv === 3 ? 4 : 7;
      // Outside the flywheel, or the rotor housing hides it.
      c.beginPath(); c.arc(last + 18, cy, R + 20, -0.55, 0.55); c.stroke();
      if (lv === 3) { c.beginPath(); c.arc(last + 18, cy, R + 27, -0.55, 0.55); c.stroke(); }
    });

    const runner = (x) => {
      const [px, py] = exPort(x);
      return L('headers') === 3 ? `M ${px} ${py} C ${px - 26} ${py + 30} ${px + 4} ${logY} ${px + 40} ${logY}` : `M ${px} ${py} C ${px - 10} ${py + 30} ${px} ${logY} ${px + 26} ${logY}`;
    };
    add('headers', [xs[0] - R, cy + R + 8, last - xs[0] + R + 30, 40], (c) => {
      const lv = L('headers');
      const skin = K.headerSkin(c, lv, xs[0], logY, turbos.length ? turbos[0][0] : 556, turbY);
      xs.forEach((x) => tube(c, runner(x), headerW - 1, skin));
      tube(c, logPath, headerW, skin);
    });

    add('block', [xs[0] - R - 10, cy - R - 8, last - xs[0] + 2 * R + 20, 2 * R + 16], (c) => {
      const skin = ['#666c78', '#747b88', '#495879'][L('block')];
      rr(c, xs[0], cy - R * 0.6, last - xs[0], R * 1.2, 6); paint(c, metal(c, 0, cy - R * 0.6, 1, R * 1.2, skin), '#111');
      xs.forEach((x) => {
        // Side plates behind the housing give it depth.
        for (let k = 2; k >= 1; k--) { c.save(); c.translate(k * 4, -k * 4); trochoid(c, x, 13); paint(c, shade(skin, -0.22 * k), 'rgba(0,0,0,.8)'); c.restore(); }
        trochoid(c, x, 13); paint(c, metal(c, x - R - 20, cy - R - 10, 2 * R + 40, 2 * R + 20, skin), 'rgba(0,0,0,.8)', 1.6);
        c.save(); c.strokeStyle = '#2b7fd8'; c.lineWidth = 3.4; c.setLineDash([16, 9]); trochoid(c, x, 7.5); c.stroke(); c.restore();
        trochoid(c, x, 2.4); paint(c, L('block') === 1 ? '#d8262e' : '#aab1bd');
        trochoid(c, x, 0); paint(c, '#0d0f14');
        for (let i = 0; i < 10; i++) { const t = (i / 10) * TAU + 0.31; bolt(c, x + ecc * Math.cos(3 * t) + (R + 9) * Math.cos(t), cy + ecc * Math.sin(3 * t) + (R + 9) * Math.sin(t), 2.4); }
      });
      K.oilPan(c, xs[0] - R * 0.7, last + R * 0.7, cy + R + 4, 30);
    });
    add('block', null, (c, s) => K.oil(c, xs[0] - R * 0.7, last + R * 0.7, cy + R + 4, 30, s.oil), { move: true });

    // Coolant seals round each housing; the race ones are pinned with dowels.
    add('gasket', [xs[0] - R, cy - R - 12, last - xs[0] + 2 * R, 18], (c) => xs.forEach((x) => {
      const lv = L('gasket');
      c.save(); c.strokeStyle = lv ? '#b58cff' : '#3a3f4a'; c.lineWidth = lv ? 2 : 1.2; trochoid(c, x, 10.5); c.stroke(); c.restore();
      if (lv === 2) for (let i = 0; i < 4; i++) {
        const t = (i / 4) * TAU + 0.8;
        dot(c, x + ecc * Math.cos(3 * t) + (R + 10.5) * Math.cos(t), cy + ecc * Math.sin(3 * t) + (R + 10.5) * Math.sin(t), 4.2, '#e0b445', '#111');
      }
    }));

    // Intake ports grow with head work; the plugs sit across from them.
    add('head', [xs[0] - R, cy - R * 0.75, 30, R * 0.6], (c) => xs.forEach((x) => {
      const g = (1 + L('head') * 0.16) * (R / 70);
      const [px, py] = inPort(x);
      c.beginPath(); c.ellipse(px, py, 9 * g, 13 * g, 0.5, 0, TAU); paint(c, '#10233f', '#3f8cff', 1.6);
      for (const dy of [-15, 15]) { block(c, x + R - 14, cy + dy - 4, 22, 8, 2, '#e9ebf0'); dot(c, x + R - 14, cy + dy, 3, '#8d95a5'); }
    }));
    // Exhaust ports: a rotary's answer to camshafts.
    add('cams', [xs[0] - R, cy + R * 0.2, 30, R * 0.6], (c) => xs.forEach((x) => {
      const lv = L('cams'), g = (1 + lv * 0.17) * (R / 70);
      const [px, py] = exPort(x);
      c.beginPath(); c.ellipse(px, py, 9 * g, 13 * g, -0.5, 0, TAU); paint(c, '#3a1710', ['#ff7a40', '#ffb020', '#ffd86a', '#fff0b0'][lv], 1.6 + lv * 0.4);
      if (lv === 3) { c.beginPath(); c.arc(px, py, 4, 0, TAU); paint(c, '#0b0c10', '#c9d0dc', 2); }
    }));

    add('pistons', [xs[0] - R, cy - R, last - xs[0] + 2 * R, 2 * R], (c, s) => xs.forEach((x, i) => {
      const r = rotorAt(s, i), lv = L('pistons');
      // The charge burns on the spark-plug side as a face passes it.
      if (s.running) {
        const k = turnOf(s, i);
        // Fresh mixture on the intake side, squeezed toward the plugs.
        c.save(); trochoid(c, x, 0); c.clip();
        c.fillStyle = radial(c, x - R * 0.55, cy - R * 0.5, 2, R, [[0, 'rgba(90,180,255,.34)'], [1, 'rgba(60,130,230,0)']]);
        c.fillRect(x - R - 20, cy - R - 20, 2 * R + 40, 2 * R + 40);
        // A face sits squarely at the plugs half way round; the burning gas then travels on with it.
        const burn = (((k - 158) % 360) + 360) % 360;
        if (burn < 165) {
          const at = ((k - 180) / 3) * RAD;
          K.blaze(c, x + Math.cos(at) * R * 0.86, cy + Math.sin(at) * R * 0.86, R * 0.5, burn / 165, i * 17 + 3);
          if (burn < 34) for (const dy of [-15, 15]) K.spark(c, x + R - 8, cy + dy - 4, 348 + burn * 0.75);
        }
        c.restore();
      }
      const [a, b, d] = r.tips;
      const bulge = (p, q) => [(p[0] + q[0]) / 2 + ((p[0] + q[0]) / 2 - r.x) * 0.55, (p[1] + q[1]) / 2 + ((p[1] + q[1]) / 2 - r.y) * 0.55];
      c.beginPath();
      c.moveTo(a[0], a[1]);
      [[a, b], [b, d], [d, a]].forEach(([p, q]) => { const m = bulge(p, q); c.quadraticCurveTo(m[0], m[1], q[0], q[1]); });
      c.closePath();
      const skin = ['#8a909c', '#aab1bd', '#c3cad6', '#dbe1ec'][lv];
      paint(c, radial(c, r.x - R * 0.25, r.y - R * 0.3, 4, R * 1.15, [[0, tone(skin, 0.45)], [0.55, skin], [1, tone(skin, -0.5)]]), 'rgba(0,0,0,.8)', 1.4);
      c.save(); c.translate(r.x, r.y); c.rotate(r.theta / 3);
      K.gear(c, 0, 0, R * 0.42, 26, 0, ['#565c68', '#8d95a5', '#aab1bd', '#c9a13b'][L('rods')]);
      for (let k = 0; k < 3; k++) { c.rotate(TAU / 3); rr(c, -R * 0.12, -R * 0.55, R * 0.24, R * 0.12, 4); paint(c, 'rgba(0,0,0,.35)'); }
      c.restore();
    }), { move: true });

    add('valves', [xs[0] - R, cy - R, last - xs[0] + 2 * R, 24], (c, s) => xs.forEach((x, i) => {
      const lv = L('valves'), color = ['#3a3d45', '#aab1bd', '#4a86ff', '#f2efe4'][lv];
      const r = rotorAt(s, i);
      r.tips.forEach(([px, py]) => {
        const a = Math.atan2(py - r.y, px - r.x);
        c.save(); c.translate(px, py); c.rotate(a);
        rr(c, -7 - lv, -3 - lv * 0.5, 9 + lv * 1.5, 6 + lv, 2); paint(c, color, '#0b0c10', 1.2);
        c.restore();
      });
    }), { move: true });

    add('crank', [mid - 40, cy - 20, 80, 40], (c, s) => {
      const color = ['#535864', '#737a87', '#9aa2b0', '#d3dae6'][L('crank')];
      xs.forEach((x, i) => {
        const r = rotorAt(s, i);
        dot(c, r.x, r.y, R * 0.23, metal(c, r.x - 16, r.y - 16, 32, 32, color), '#111');
        dot(c, x, cy, R * 0.11, round(c, x - 8, cy - 8, 16, 16, color), '#111');
        bolt(c, x, cy, 3);
      });
    }, { move: true });

    // Radiator hoses.
    add(null, null, (c) => {
      tube(c, `M 86 90 C 98 64 ${xs[0] - R - 22} 132 ${xs[0] - R - 7} ${cy - 20}`, 11, cfg.hose);
      tube(c, `M 96 272 C 122 272 ${xs[0] - R - 30} ${cy + 36} ${xs[0] - R - 7} ${cy + 16}`, 11, cfg.hose);
      block(c, xs[0] - R - 12, cy - 28, 12, 16, 3, '#aab1bd');
      block(c, xs[0] - R - 12, cy + 8, 12, 16, 3, '#aab1bd');
      K.clampBand(c, 87, 80, -62, 11); K.clampBand(c, 108, 270, -10, 11);
    });

    add('manifold', [xs[0] - 50, 64, last - xs[0] + 70, 60], (c) => {
      const lv = L('manifold'), skin = ['#3a3e48', '#8d95a5', '#c9d0dc', '#c9d0dc'][lv];
      if (cfg.itb) {
        xs.forEach((x) => {
          const [px, py] = inPort(x);
          tube(c, `M ${px} 90 C ${px} 120 ${px - 8} ${py - 20} ${px} ${py}`, 13, '#aab1bd');
          K.trumpet(c, px, 64, 15, 28, '#d5dbe6');
        });
        return;
      }
      xs.forEach((x) => {
        const [px, py] = inPort(x);
        tube(c, `M ${px + 16} 84 C ${px - 12} 100 ${px - 8} ${py - 24} ${px} ${py}`, 13 + lv, skin);
      });
      rr(c, xs[0] - 46, 68, last - xs[0] + 46, 28 + lv, 13); paint(c, metal(c, 0, 68, 1, 30, skin), 'rgba(0,0,0,.75)');
      label(c, ['INTAKE MANIFOLD', 'STREET PLENUM', 'SPORT PLENUM', 'BILLET PLENUM'][lv], mid - 20, 82.5, 10, lv >= 2 ? '#1b1e27' : '#cfd6e6');
    });
    add('throttle', cfg.itb ? [inPort(xs[0])[0] - 16, 90, last - xs[0] + 26, 18] : [last - 2, 66, 32, 32], (c, s) => {
      if (cfg.itb) {
        xs.forEach((x) => K.butterfly(c, inPort(x)[0], 100, 6, s.throttle));
        const drop = s.throttle * 4;
        tube(c, `M ${inPort(xs[0])[0] - 12} ${96 + drop} L ${inPort(last)[0] + 6} ${96 + drop}`, 2.6, ['#eef2f9', '#8ecbff', '#2f7bff', '#e0262e'][L('throttle')]);
        return;
      }
      K.throttleBody(c, last + 14, 82, 9, s.throttle, L('throttle'));
    }, { move: true });

    add('fuel', [xs[0] - R, 104, last - xs[0] + R, 30], (c) => {
      const lv = L('fuel'), rail = ['#3f9268', '#2f6fe0', '#b81a24', '#d2a738'][lv], inj = ['#3a3d45', '#3f8cff', '#e0262e', '#f2c200'][lv];
      tube(c, `M ${xs[0] - R * 0.62} 112 L ${last - R * 0.62 + 20} 112`, 5 + lv, rail);
      xs.forEach((x) => { c.save(); c.translate(x - R * 0.62 + 12, 112); c.rotate(0.6); block(c, -4, 2, 8 + lv * 0.6, 17 + lv, 2, inj, true); c.restore(); });
      K.fitting(c, last - R * 0.62 + 20, 112, '#d8262e', 4.4);
    });

    // Coil packs on top, two leads to the leading and trailing plugs of each housing.
    add('ecu', null, (c, s, t) => xs.forEach((x, i) => {
      const hot = s.running && (((turnOf(s, i) - 168) % 360) + 360) % 360 < 360 / n;
      const top = cy - R - 12;
      [-15, 15].forEach((dy, k) => wire(c, `M ${x + 10 + k * 8} ${top + 8} C ${x + R - 6 + k * 14} ${top + 6} ${x + R + 26 - k * 6} ${cy + dy - 8} ${x + R + 8} ${cy + dy}`, hot ? '#ffd0d6' : '#d7222f', t, 2.6));
      block(c, x + 4, top - 2, 24, 12, 3, '#1b1d24');
      K.coil(c, x + 10, top - 6); K.coil(c, x + 22, top - 6);
      if (hot) dot(c, x + R + 6, cy - 15, 7, radial(c, x + R + 6, cy - 15, 0, 7, [[0, '#fff'], [0.5, '#8ecbff'], [1, 'rgba(80,160,255,0)']]));
    }), { move: true, link: true });
    if (L('ignition')) add('ignition', [xs[0], cy - R - 26, last - xs[0] + 30, 16], (c) => xs.forEach((x) => [10, 22].forEach((dx) => block(c, x + dx - 5, cy - R - 22, 10, 7, 2, SPARK[L('ignition')], true))), { move: true });

    // ---- air path ----
    if (cfg.tb) {
      const [lx, lr] = turbos[turbos.length - 1];
      const feeds = cfg.compound ? [turbos[0]] : turbos;
      late('intake', [lx + 24, compY - 26, 58, 52], (c) => {
        const lv = L('intake');
        tube(c, `M ${lx} ${compY} L ${lx + lr + 6} ${compY}`, Math.min(18, lr * 0.75) + lv, lv >= 2 ? '#c9d0dc' : '#2a2d35');
        K.airFilter(c, Math.min(lx + lr + 8, 580), compY - 18, lv);
      });
      late('turbo', null, (c, s, t) => turbos.forEach(([x]) => braid(c, `M ${last + 20} ${cy - R * 0.4} C ${x - 46} ${cy - R * 0.4} ${x - 30} ${(compY + turbY) / 2} ${x - 7} ${(compY + turbY) / 2}`, 3, '#8d95a5', t)), { link: true, ends: turbos.map(([x]) => [x, (compY + turbY) / 2]) });
      late('turbo', [turbos[0][0] - 36, compY - 42, turbos.length > 1 ? 120 : 72, turbY - compY + 78], (c) => turbos.forEach(([x, r]) => {
        K.chra(c, x, compY + r * 0.78, turbY - r * 0.78);
        K.turbine(c, x, turbY, r);
        K.compressor(c, x, compY, r, cfg.finish);
      }));
      late('turbo', null, (c, s) => turbos.forEach(([x, r]) => { K.turboWheel(c, x, compY, r, s.spool, false); K.turboWheel(c, x, turbY, r, s.spool, true); }), { move: true });
      if (cfg.compound) {
        const [hx, hr] = turbos[0], [x, r] = turbos[1];
        const [ox, oy] = K.compOut(x, compY, r);
        const [ex, ey] = K.turbOut(hx, turbY, hr);
        const end = [hx + hr * 0.95, compY - hr * 0.45];
        late('turbo', null, (c, s, t) => {
          tube(c, `M ${ex} ${ey - 4} C ${ex} ${ey + 16} ${x - r * 1.5} ${turbY + r} ${x - r * 0.7} ${turbY}`, headerW * 0.8, '#7b818c', t);
          tube(c, `M ${ox} ${oy} C ${ox - 4} ${oy - 18} ${end[0] + 16} ${end[1] - 16} ${end[0]} ${end[1]}`, 9, '#c9d0dc', t);
          if (t === undefined || t >= 1) K.coupler(c, ox - 7, oy - 4, 14, 8);
        }, { link: true, ends: [end] });
        late('turbo', null, (c) => {
          K.plate(c, 'HP', hx, (compY + turbY) / 2, 9);
          K.plate(c, 'LP', x, (compY + turbY) / 2, 9);
        });
      }
      late('intercooler', null, (c, s, t) => {
        const pipe = L('intercooler') >= 2 ? '#c9d0dc' : '#aab1bd';
        feeds.forEach(([x, r]) => {
          const [ox, oy] = K.compOut(x, compY, r);
          tube(c, `M ${ox} ${oy} C ${ox} ${oy - 60} ${mid + 190} 26 ${mid + 76} 24`, 11, pipe, t);
          if (t === undefined || t >= 1) K.coupler(c, ox - 8, oy - 5, 16, 9);
        });
        tube(c, `M ${mid + 40} 36 C ${mid + 50} 62 ${last + 66} 50 ${last + 24} 80`, 12, pipe, t);
      }, { link: true, also: 'turbo', ends: [[mid + 76, 24], [last + 24, 80]] });
      late('intercooler', [mid - 80, 4, 160, 42], (c) => K.intercooler(c, mid - 78, 6, 156, 42, L('intercooler')));
      const [wx, wr] = turbos[0];
      late('wastegate', [wx - wr - 30, turbY - 14, 36, 50], (c) => {
        if (!cfg.wastegate) { turbos.forEach(([x, r]) => K.actuator(c, x - r * 0.95, compY + r * 0.85, 5)); return; }
        const big = cfg.wastegate === 2, x = wx - wr - 16, y = turbY + 22;
        tube(c, `M ${x - 8} ${logY - 12} L ${x} ${y + 4}`, big ? 10 : 8, '#7b818c');
        if (big) tube(c, `M ${x + 6} ${y} C ${x + 22} ${y} ${x + 24} ${y + 20} ${x + 24} ${y + 44}`, 8, '#c3cad6');
        K.wastegate(c, x, y, big);
      }, { also: 'turbo' });
      blowOff(late, cfg, last + 58, 44, last + 50, 58);
    } else {
      if (L('intercooler')) late('intercooler', [mid - 80, 4, 160, 42], (c) => K.intercooler(c, mid - 78, 6, 156, 42, L('intercooler')));
      if (!cfg.sc) late('intake', [last + 60, 56, 90, 52], (c) => {
        const lv = L('intake');
        tube(c, `M ${last + 84} 82 L ${last + 22} 82`, 13 + lv, lv >= 2 ? '#c9d0dc' : '#2a2d35');
        K.airFilter(c, last + 84, 64, lv);
      });
      if (cfg.cent) {
        centrifugal(late, cfg, xs[0] - R - 4, 118, 22, [mid, cy], [xs[0] - 36, 84]);
        blowOff(late, cfg, xs[0] - 30, 52, xs[0] - 36, 80);
      } else if (cfg.sc) {
        late('intake', [mid + 68, 12, 84, 46], (c) => {
          const lv = L('intake');
          tube(c, `M ${mid + 90} 34 L ${mid + 64} 34`, 13 + lv, lv >= 2 ? '#c9d0dc' : '#2a2d35');
          K.airFilter(c, mid + 90, 16, lv);
        });
        late('blower', [mid - 72, 4, 144, 56], (c) => K.blower(c, mid - 56, 8, 124, 52, cfg.kitBlower, cfg.blower), { also: 'turbo' });
        late('turbo', null, (c, s) => K.gear(c, mid - 70, 40, 13, 18, s.angle * 2 * RAD, cfg.kitBlower ? '#8d95a5' : '#c9d0dc'), { move: true });
        blowOff(late, cfg, mid + 76, 14, mid + 76, 34);
      }
    }

    late(null, null, (c) => K.plate(c, e.id === '20b' ? '20B TRIPLE ROTOR' : '13B-REW TWIN ROTOR', mid + 68, 333, 11));
    gearboxTag(late, cfg, mid - 66, 324);
    late(null, null, (c, s) => {
      const x = mid - (n - 1) * 5.75 + 12, lit = s.running ? xs.findIndex((_, i) => (((turnOf(s, i) - 168) % 360) + 360) % 360 < 360 / n) : -1;
      label(c, 'FIRING', x - 9, 353.5, 8.5, '#7f879d', 'right');
      xs.forEach((_, i) => dot(c, x + i * 11.5, 353, 4.2, lit === i ? '#ffb020' : '#1b1e27', lit === i ? '#fff2c0' : '#3a3f4c'));
    }, { move: true });

    const hot = [];
    xs.forEach((x) => {
      const [px, py] = exPort(x), g = (1 + L('cams') * 0.17) * (R / 70);
      hot.push({ zone: 'port', oval: [px, py, 9 * g, 13 * g, -0.5] });
      hot.push({ zone: 'header', w: headerW - 1, d: runner(x) });
    });
    if (cfg.tb) {
      hot.push({ zone: 'header', w: headerW, d: logPath });
      if (cfg.compound) {
        const [hx, hr] = turbos[0], [x, r] = turbos[1];
        const [ex, ey] = K.turbOut(hx, turbY, hr);
        hot.push({ zone: 'turbo', w: headerW * 0.8, d: `M ${ex} ${ey - 4} C ${ex} ${ey + 16} ${x - r * 1.5} ${turbY + r} ${x - r * 0.7} ${turbY}` });
      }
      turbos.forEach(([x, r]) => hot.push({ zone: 'turbo', snail: [x, turbY, r] }));
      hot.push({ zone: 'down', w: exW, d: downPath });
    } else {
      hot.push({ zone: 'header', w: headerW, d: `M ${xs[0] - R * 0.4} ${logY} L ${last + 40} ${logY}` });
      hot.push({ zone: 'down', w: headerW, d: `M ${last + 40} ${logY} C 506 ${logY} 504 337 528 337` });
    }
    return { parts: done(), hole: [xs[0] - 16, cy + R * 0.55], smoke: [xs[0] - 10, cy], tips: [[614, 337, 1, K.bore(L('exhaust'), L('muffler'))]], hot };
  }

  function model(build) {
    const cfg = config(build);
    const layout = cfg.kind === 'inline' ? inline(cfg) : cfg.kind === 'rotary' ? rotary(cfg) : banked(cfg);
    return Object.assign(layout, { cfg });
  }

  G.ENGLAYOUTS = { config, model, CODE };
})(window.G);
