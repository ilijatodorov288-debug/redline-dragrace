/*
 * The dyno cell: your car strapped to the rollers, and a live power and torque graph.
 * Scene is drawn in a 520 x 232 space; the graph uses the canvas's own pixels.
 */
(function (G) {
  'use strict';
  const { RENDER, PHYS, AUDIO } = G;
  const { linear, radial } = RENDER;
  const W = 520, H = 232, FLOOR = 190, TAU = Math.PI * 2;

  const dpr = () => Math.min(3, (window.devicePixelRatio || 1) * ((G.UI && G.UI.scale) || 1));

  function sized(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, k = dpr();
    if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); }
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    return { c, w, h, k };
  }

  function room(c) {
    c.fillStyle = linear(c, 0, 0, 0, FLOOR, [[0, '#161a26'], [1, '#2a3040']]);
    c.fillRect(-240, -60, W + 480, FLOOR + 60);
    // Acoustic foam panels.
    for (let x = -208; x < W + 220; x += 52) {
      for (let y = 30; y < FLOOR - 30; y += 34) {
        c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(x + 3, y + 3, 46, 29);
        c.fillStyle = 'rgba(255,255,255,.035)';
        for (let i = 0; i < 5; i++) c.fillRect(x + 6 + i * 9, y + 5, 3, 25);
      }
    }
    c.fillStyle = '#b3121d'; c.fillRect(-240, 24, W + 480, 4);
    c.font = '800 13px "Saira Condensed", sans-serif';
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillText('DYNO CELL 01', 10, 13);
    c.fillStyle = '#e8f1ff';
    c.save(); c.shadowColor = '#9fc4ff'; c.shadowBlur = 14;
    for (const x of [140, 310]) c.fillRect(x, 4, 110, 4);
    c.restore();
    // Floor.
    c.fillStyle = linear(c, 0, FLOOR, 0, H, [[0, '#3a3f4b'], [0.25, '#23262f'], [1, '#101218']]);
    c.fillRect(-240, FLOOR, W + 480, H - FLOOR + 40);
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(-240, FLOOR, W + 480, 1);
  }

  function hazard(c, x, y, w, h) {
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = '#e8b400'; c.fillRect(x, y, w, h);
    c.fillStyle = '#15161a';
    for (let i = x - h; i < x + w + h; i += 12) { c.beginPath(); c.moveTo(i, y + h); c.lineTo(i + h, y); c.lineTo(i + h + 6, y); c.lineTo(i + 6, y + h); c.fill(); }
    c.restore();
  }

  function roller(c, x, y, r, angle) {
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    c.fillStyle = radial(c, x - r * 0.35, y - r * 0.4, 1, r * 1.4, [[0, '#e6ebf4'], [0.45, '#8d95a5'], [1, '#2b2f38']]);
    c.fill();
    c.strokeStyle = '#0a0b0f'; c.lineWidth = 1.4; c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const a = angle + (i * TAU) / 14;
      c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke();
    }
    c.beginPath(); c.arc(x, y, r * 0.22, 0, TAU); c.fillStyle = '#1a1d25'; c.fill();
  }

  function fan(c, x, y, r, angle) {
    c.fillStyle = '#14161d';
    c.fillRect(x - 5, y + r - 4, 10, FLOOR - y - r + 6);
    c.fillRect(x - r * 0.8, FLOOR - 3, r * 1.6, 7);
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = '#0c0e14'; c.fill();
    c.save(); c.translate(x, y); c.rotate(angle);
    for (let i = 0; i < 6; i++) {
      c.rotate(TAU / 6);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.55, -r * 0.45, r * 0.86, -r * 0.1); c.quadraticCurveTo(r * 0.5, r * 0.12, 0, 0);
      c.fillStyle = 'rgba(150,162,190,.8)'; c.fill();
    }
    c.restore();
    c.strokeStyle = '#7d8596'; c.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(x, y, (r * i) / 4, 0, TAU); c.stroke(); }
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); }
    c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.lineWidth = 3.5; c.strokeStyle = '#d8a600'; c.stroke();
    c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fillStyle = '#1a1d25'; c.fill();
  }

  function strap(c, x0, y0, x1, y1) {
    c.lineCap = 'round';
    c.strokeStyle = '#5c0a12'; c.lineWidth = 4.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = '#e0262e'; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    c.fillStyle = '#c3cad6'; c.fillRect(mx - 4, my - 3.5, 8, 7);
    for (const [x, y] of [[x0, y0], [x1, y1]]) { c.beginPath(); c.arc(x, y, 3, 0, TAU); c.strokeStyle = '#c3cad6'; c.lineWidth = 1.8; c.stroke(); }
  }

  function create(sceneCv, graphCv, opts) {
    const build = opts.build;
    const geo = G.GEO[build.carId];
    const spec = PHYS.makeSpec(build);
    const run = new PHYS.DynoPull(spec);
    const shape = RENDER.shape(geo);
    const look = RENDER.lookOf(build);
    let gas = 0, nos = false, raf = 0, last = performance.now(), t = 0, roll = 0, drum = 0, fanA = 0, flameT = 0, hue = 'classic', quiet = 0;
    let sound = null, dead = false, blownTold = false;
    const ghost = () => run.previous || opts.previous || null;
    if (opts.blown) { run.blown = true; run.rpm = 0; blownTold = true; }

    function drawScene(dt) {
      const { c, w, h } = sized(sceneCv);
      if (!w || !h) return;
      const k = Math.min(w / W, h / H);
      c.save();
      c.translate((w - W * k) / 2, h - H * k);
      c.scale(k, k);
      room(c);

      const s = Math.min(392 / geo.L, 148 / (geo.H + 24));
      const x = 236 - (geo.L * s) / 2;
      const ground = FLOOR + 3;
      const spinSpeed = run.blown ? 0 : run.pulling ? (run.rpm / spec.revLimit) * 46 : gas ? 4 : Math.max(0, roll);
      roll = spinSpeed;
      const wheels = [];
      if (spec.drive !== 'FWD') wheels.push(x + shape.rear * s);
      if (spec.drive !== 'RWD') wheels.push(x + shape.front * s);
      const driving = spec.drive;
      const rw = geo.r * s, rr = 13;
      drum = (drum + spinSpeed * dt * 1.7) % TAU;
      const ry = ground - rw + Math.sqrt((rw + rr) * (rw + rr) - rw * rw * 0.45);
      for (const wx of wheels) {
        c.fillStyle = '#05060a';
        c.fillRect(wx - rw - 12, FLOOR, rw * 2 + 24, ry + rr + 4 - FLOOR);
        hazard(c, wx - rw - 19, FLOOR - 1, 7, 6); hazard(c, wx + rw + 12, FLOOR - 1, 7, 6);
        roller(c, wx - rw * 0.67, ry, rr, drum);
        roller(c, wx + rw * 0.67, ry, rr, drum);
      }
      hazard(c, 4, H - 9, W - 8, 5);

      fan(c, 478, FLOOR - 58, 36, fanA);
      // Where this car breathes out: the tail, its side, or stacks on the bonnet.
      const [out] = RENDER.exhaust(build, { x, ground, s });
      const tipX = out.x, tipY = out.y;
      // Extraction hose from the wall to the tail pipe.
      if (out.x - x < 60 * s) {
        const hose = new Path2D(`M -40 58 C 20 70 -20 ${tipY} ${tipX - 7} ${tipY + 1}`);
        c.strokeStyle = '#0b0c11'; c.lineWidth = 15; c.lineCap = 'butt'; c.stroke(hose);
        c.strokeStyle = '#3a3e49'; c.lineWidth = 12; c.stroke(hose);
        c.strokeStyle = '#1b1d25'; c.lineWidth = 12; c.setLineDash([2.5, 5]); c.stroke(hose); c.setLineDash([]);
      }

      // Squat and shake under load.
      const load = run.pulling ? 1 : 0;
      const shake = run.pulling ? 0.9 + run.rpm / spec.revLimit : gas ? 0.6 : run.rpm > 100 ? 0.15 : 0;
      const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
      strap(c, x + 46 * s, ground - (geo.sill + 12) * s, Math.max(8, x - 16), FLOOR + 9);
      const pose = { x: x + jx, ground: ground + jy, s, spin: drum * 2.2, speed: spinSpeed, pitch: (driving === 'FWD' ? -1 : 1) * load * 0.006, parked: driving === 'AWD' ? null : driving === 'FWD' ? 'rear' : 'front' };
      RENDER.drawCar(c, build, pose);
      strap(c, x + (geo.L - 34) * s, ground - (geo.sill + 6) * s, Math.min(W - 70, x + geo.L * s + 8), FLOOR + 12);
      // Coasting wheels are chocked.
      for (const wx of [x + shape.rear * s, x + shape.front * s]) {
        if (wheels.some((q) => Math.abs(q - wx) < 1)) continue;
        c.beginPath(); c.moveTo(wx + rw * 0.55, ground + 3); c.lineTo(wx + rw * 1.25, ground + 3); c.lineTo(wx + rw * 0.95, ground - 9); c.closePath();
        c.fillStyle = '#e8b400'; c.fill(); c.strokeStyle = '#111'; c.lineWidth = 1; c.stroke();
      }

      // Unburnt fuel lighting off in the pipe.
      const loud = look.exhaust;
      if (run.limiter && loud >= 1 && Math.random() < 0.35) { flameT = 0.07; hue = G.FX.pick(spec.pop.hue); }
      if (run.nosOn && Math.random() < 0.2) flameT = 0.06;
      if (flameT > 0) {
        flameT -= dt;
        const size = run.nosOn ? 1 : spec.pop.size;
        if (size) RENDER.exhaust(build, pose).forEach((m, i) => G.FX.flame(c, m.x, m.y, m.angle, (44 + loud * 16) * size, (6 + loud * 2) * size, run.nosOn, hue, m.r, !i));
      }
      // Smoke from a dead engine.
      if (run.blown) {
        const nose = x + (geo.L - 70) * s, top = ground - geo.hood[1] * s;
        G.FX.plume(c, nose, top, t, 170, 62, 28);
        G.FX.plume(c, nose - 30, ground - 20, t + 2.4, 90, 46, 14);
      }
      c.restore();
    }

    function drawGraph() {
      const { c, w, h } = sized(graphCv);
      if (!w || !h) return;
      const previous = ghost();
      // The scale comes from the build, so curves do not rescale mid-pull.
      const max = Math.max(spec.hp, spec.tq, run.peakHp, run.peakTq, previous ? Math.max(previous.peakHp, previous.peakTq) : 0) * 1.14;
      const lo = run.start, hi = spec.revLimit;
      const px = (r) => 30 + ((r - lo) / (hi - lo)) * (w - 40), py = (v) => h - 16 - (v / max) * (h - 30);
      c.fillStyle = linear(c, 0, 0, 0, h, [[0, '#0f131f'], [1, '#080a10']]);
      c.fillRect(0, 0, w, h);
      c.lineWidth = 1;
      c.font = '600 9px "Saira Condensed", sans-serif';
      c.textBaseline = 'middle';
      const step = max > 900 ? 400 : max > 450 ? 200 : max > 220 ? 100 : 50;
      for (let v = 0; v < max; v += step) {
        c.strokeStyle = 'rgba(255,255,255,.08)';
        c.beginPath(); c.moveTo(30, py(v)); c.lineTo(w - 8, py(v)); c.stroke();
        c.fillStyle = '#6f7892'; c.textAlign = 'right'; c.fillText(String(v), 26, py(v));
      }
      c.textAlign = 'center';
      for (let r = Math.ceil(lo / 1000) * 1000; r <= hi; r += 1000) {
        c.strokeStyle = 'rgba(255,255,255,.05)';
        c.beginPath(); c.moveTo(px(r), 12); c.lineTo(px(r), h - 16); c.stroke();
        c.fillStyle = '#6f7892'; c.fillText(r / 1000 + 'k', px(r), h - 7);
      }
      const trace = (pts, index, color, width, dash) => {
        if (pts.length < 2) return;
        c.beginPath();
        pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](px(p[0]), py(p[index])));
        c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]);
      };
      if (previous) { trace(previous.points, 1, 'rgba(255,70,90,.38)', 1.4, [4, 3]); trace(previous.points, 2, 'rgba(255,190,60,.34)', 1.4, [4, 3]); }
      for (const [index, color, fill] of [[2, '#ffb020', 'rgba(255,176,32,.12)'], [1, '#ff2e45', 'rgba(255,46,69,.18)']]) {
        if (run.points.length > 1) {
          c.beginPath();
          c.moveTo(px(run.points[0][0]), py(0));
          run.points.forEach((p) => c.lineTo(px(p[0]), py(p[index])));
          c.lineTo(px(run.points[run.points.length - 1][0]), py(0));
          c.fillStyle = fill; c.fill();
          trace(run.points, index, color, 2.4);
        }
      }
      if (run.points.length) {
        const mark = (r, v, color) => { c.beginPath(); c.arc(px(r), py(v), 3.4, 0, TAU); c.fillStyle = color; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke(); };
        mark(run.peakTqRpm, run.peakTq, '#ffb020');
        mark(run.peakHpRpm, run.peakHp, '#ff2e45');
        const head = run.points[run.points.length - 1];
        if (run.pulling && !run.done) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(px(head[0]), 8); c.lineTo(px(head[0]), h - 16); c.stroke(); }
      } else {
        c.fillStyle = run.blown ? '#ff5a68' : '#8d97b3'; c.font = '700 12px "Saira Condensed", sans-serif'; c.textAlign = 'center';
        c.fillText(run.blown ? 'ENGINE BLOWN' : 'HOLD THE GAS TO START A PULL', w / 2 + 10, h / 2);
      }
      c.textAlign = 'left'; c.font = '800 10px "Saira Condensed", sans-serif';
      c.fillStyle = '#ff2e45'; c.fillText('HP', 34, 8);
      c.fillStyle = '#ffb020'; c.fillText('NM', 52, 8);
      if (previous) { c.fillStyle = '#8d97b3'; c.fillText('- - LAST RUN', 72, 8); }
    }

    function loop(now) {
      raf = 0;
      if (dead || !sceneCv.isConnected) { api.destroy(); return; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      t += dt;
      const finished = run.step(dt, { gas, nos });
      fanA += dt * (run.pulling ? 24 : 7);

      if (sound) {
        sound.update(run.rpm, run.blown ? 0 : gas, run.boost, { limiter: run.limiter, nos: run.nosOn, gain: run.blown ? 0 : 1, temp: run.temp });
        quiet = !gas && run.rpm <= PHYS.IDLE + 10 ? quiet + dt : 0;
        if (quiet > 2.5 || run.blown) { sound.stop(); sound = null; quiet = 0; }
      }
      drawScene(dt);
      drawGraph();
      if (opts.onData) opts.onData(run);
      if (finished && opts.onDone) opts.onDone({ hp: Math.round(run.peakHp), tq: Math.round(run.peakTq) });
      if (run.blown && !blownTold) { blownTold = true; AUDIO.sfx.boom(); if (opts.onBlow) opts.onBlow(); }
      if (!dead) raf = requestAnimationFrame(loop);
    }

    const api = {
      run,
      spec,
      press(on) {
        gas = on && !run.blown ? 1 : 0;
        if (gas && !sound) {
          sound = AUDIO.createEngine(spec.eng, spec.sound);
          quiet = 0;
        }
      },
      nitrous(on) { nos = !!on; },
      // The run to compare against next time.
      last: () => (run.points.length > 20 ? { points: run.points.slice(), peakHp: run.peakHp, peakTq: run.peakTq } : ghost()),
      destroy() {
        if (dead) return;
        dead = true;
        cancelAnimationFrame(raf);
        if (sound) sound.stop();
        sound = null;
      },
    };
    raf = requestAnimationFrame(loop);
    return api;
  }

  G.DYNO = { create };
})(window.G);
