/*
 * The dyno bay: your car on rollers that slide to its wheelbase, with live power, torque, revs and boost.
 * The room is a picture, and everything in it is placed in the picture's own pixels.
 */
(function (G) {
  'use strict';
  const { RENDER, PHYS, AUDIO } = G;
  const { linear } = RENDER;
  const TAU = Math.PI * 2;

  const ROOM = {
    w: 1672, h: 941,
    ground: 690,                // where the tyres touch, cradled between the rollers
    middle: 842,                // each car's wheelbase is centred here
    scale: 2.2,                 // picture px per cm of car
    cradle: { left: 386, top: 666, mid: 553 }, // where the cut-out sat, and midway between its rollers
    rollers: [-36.3, 36.2], hub: 717, disc: 25.5,
    parked: [553, 1131],        // where the cradles stand before they slide to the car
    rings: [[317, 727], [1352, 727]], // the deck's tie-down rings
    funnel: [222, 566],         // mouth of the extraction hose
    fan: [1437, 564, 40, 98],   // centre and half sizes of the cooling fan's grille
    bottom: 800, tall: 625,     // the lowest row kept in view, and the least height that still shows deck and sign
  };
  const SLIDE = 1.1, SLIDE_AFTER = 0.3; // seconds the cradles take to reach the car, and wait before starting

  const dpr = () => Math.min(3, (window.devicePixelRatio || 1) * ((G.UI && G.UI.scale) || 1));
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
  const font = (size, weight) => `${weight || 800} ${size}px "Saira Condensed", sans-serif`;

  function sized(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, k = dpr();
    if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); }
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    return { c, w, h, k };
  }

  // Picture pixels to canvas: fill the canvas, but never crop so far that the deck or the sign is lost.
  function view(w, h) {
    const k = Math.min(Math.max(w / ROOM.w, h / ROOM.h), h / ROOM.tall);
    const top = clamp(ROOM.bottom - h / k, 0, Math.max(0, ROOM.h - h / k));
    return { k, x: (w - ROOM.w * k) / 2, y: -top * k };
  }

  // A run's curve cut down to a size worth keeping: [rpm, hp, Nm] rows.
  function thin(points) {
    const most = 48, step = Math.max(1, (points.length - 1) / (most - 1)), out = [];
    for (let i = 0; i < points.length - 1; i += step) out.push(points[Math.round(i)].map(Math.round));
    if (points.length) out.push(points[points.length - 1].map(Math.round));
    return out;
  }
  const runOf = (run) => ({ hp: Math.round(run.peakHp), tq: Math.round(run.peakTq), points: thin(run.points) });

  // What a full pull of this build would draw, without putting it on the rollers.
  function pullOf(build) {
    const run = new PHYS.DynoPull(PHYS.makeSpec(build));
    for (let i = 0; i < 900 && !run.done && !run.blown; i++) run.step(1 / 60, { gas: 1 });
    return runOf(run);
  }

  // Height of a curve at `rpm`, or null where it does not reach.
  function at(points, rpm, index) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (rpm >= a[0] && rpm <= b[0]) return a[index] + ((b[index] - a[index]) * (rpm - a[0])) / Math.max(1, b[0] - a[0]);
    }
    return null;
  }

  function strap(c, x0, y0, x1, y1) {
    c.lineCap = 'round';
    for (const [width, color] of [[9, '#14161d'], [6, '#c9a400']]) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    const mx = x0 + (x1 - x0) * 0.6, my = y0 + (y1 - y0) * 0.6;
    c.fillStyle = '#c3cad6'; c.fillRect(mx - 8, my - 7, 16, 14);
    c.fillStyle = '#2a2f3d'; c.fillRect(mx - 5, my - 2, 10, 4);
    for (const [x, y] of [[x0, y0], [x1, y1]]) { c.beginPath(); c.arc(x, y, 6, 0, TAU); c.strokeStyle = '#c3cad6'; c.lineWidth = 3; c.stroke(); }
  }

  /*
   * sceneCv: the bay. graphCv: the curves on the wall TV.
   * opts: {build, blown, previous, reference, onData, onDone, onBlow}
   */
  function create(sceneCv, graphCv, opts) {
    const build = opts.build;
    const geo = G.GEO[build.carId];
    const spec = PHYS.makeSpec(build);
    const run = new PHYS.DynoPull(spec);
    const shape = RENDER.shape(geo);
    const look = RENDER.lookOf(build);
    const maxBoost = Math.max(...[0.4, 0.6, 0.8, 1].map((f) => spec.boostAt(spec.revLimit * f)));
    let reference = opts.reference || null; // {hp, tq, points, name}
    let gas = 0, revving = false, nos = false, pedal = 0, started = false, quiet = 0, sound = null, dead = false, blownTold = false;
    let raf = 0, last = performance.now(), t = 0, roll = 0, wheelA = 0, rollerA = 0, fanA = 0, pitch = 0, wasRpm = PHYS.IDLE;
    let flameT = 0, flameBig = false, hue = 'classic', blownFor = 0, lightest = 1;
    let puffs = [];
    const crackle = new PHYS.Crackle();
    if (opts.blown) { run.blown = true; blownTold = true; blownFor = 9; }
    run.rpm = 0;

    const axleX = (axle) => (G.PHOTO.ready(geo) ? G.PHOTO.tyre(geo, axle).x : shape[axle]);
    const carX = () => ROOM.middle - ((axleX('rear') + axleX('front')) / 2) * ROOM.scale;
    // Where the two cradles are now: sliding from where the picture has them to under the axles.
    const cradles = () => {
      const k = ease(clamp((t - SLIDE_AFTER) / SLIDE, 0, 1)), x = carX();
      return ['rear', 'front'].map((axle, i) => ROOM.parked[i] + (x + axleX(axle) * ROOM.scale - ROOM.parked[i]) * k);
    };
    const driven = (i) => spec.drive === 'AWD' || (spec.drive === 'FWD' ? i === 1 : i === 0);
    const wheelbase = () => Math.round((axleX('front') - axleX('rear')) / 0.5) * 5; // mm
    const engineOn = () => started && !run.blown;
    // Manifold pressure, bar: boost above zero, and the vacuum behind a closed throttle below it.
    const manifold = () => (run.boost > 0.03 ? run.boost : engineOn() ? -0.65 * (1 - (gas || pedal)) : 0);

    function start() {
      if (run.blown) return;
      if (!started) { started = true; run.rpm = spec.idle; hue = G.FX.pick(spec.pop.hue); }
      if (!sound) sound = AUDIO.createEngine(spec.eng, spec.sound);
      quiet = 0;
    }

    // The engine for one step: in gear on the rollers, or out of gear on its own flywheel.
    function drive(dt) {
      let finished = false;
      if (gas && !run.blown) {
        pedal = gas;
        const fresh = !run.pulling;
        finished = run.step(dt, { gas, nos });
        // Only a pull held flat from start to finish gives the engine's figures.
        if (run.pulling) lightest = fresh ? gas : Math.min(lightest, gas);
      } else {
        pedal = PHYS.pedalTo(pedal, revving && !run.blown ? 1 : 0, dt);
        run.pulling = false; run.limiter = false; run.nosOn = false; run.hp = 0; run.tq = 0;
        if (!engineOn()) run.rpm = Math.max(0, run.rpm - 2600 * dt);
        else {
          run.rpm = PHYS.freeRev(spec, run.rpm, pedal, spec.revLimit, t, dt);
          if (revving && run.rpm > spec.revLimit - 60) { run.rpm = spec.revLimit - 260; run.limiter = true; }
        }
        run.updateBoost(dt, pedal * 0.8);
        run.temp = PHYS.thermal(spec, run.temp, pedal * 0.35, run.rpm / spec.revLimit, dt);
      }
      return finished;
    }

    // Exhaust smoke, drawn off into the extraction hose.
    function exhaustSmoke(dt, mouths) {
      if (engineOn()) {
        const load = gas || pedal;
        const tone = load > 0.8 && spec.tune.afr < 11.8 ? 'black' : run.temp < 80 || run.nosOn ? 'white' : 'grey';
        let due = (5 + 20 * load + (run.limiter ? 10 : 0)) * dt;
        while (due > 0 && puffs.length < 90) {
          if (due < 1 && Math.random() > due) break;
          due -= 1;
          const m = mouths[Math.floor(Math.random() * mouths.length)], v = rand(60, 120) + 230 * load;
          puffs.push({ x: m.x, y: m.y, vx: Math.cos(m.angle) * v, vy: Math.sin(m.angle) * v + rand(-18, 8), age: 0, life: rand(0.8, 1.5), tone, i: puffs.length, size: rand(0.8, 1.3) });
        }
      }
      const [fx, fy] = ROOM.funnel;
      puffs = puffs.filter((p) => {
        p.age += dt / p.life;
        p.vx += (fx - p.x) * 2.2 * dt;
        p.vy += (fy - p.y) * 5 * dt - 26 * dt;
        const slow = Math.exp(-1.7 * dt);
        p.vx *= slow; p.vy *= slow;
        p.x += p.vx * dt; p.y += p.vy * dt;
        return p.age < 1 && !(Math.hypot(p.x - fx, p.y - fy) < 30 && p.age > 0.2);
      });
    }

    function drawPuffs(c) {
      for (const p of puffs) {
        const r = (7 + 34 * p.age) * p.size;
        c.globalAlpha = (p.tone === 'black' ? 0.55 : 0.42) * (1 - p.age);
        c.drawImage(G.FX.cloudOf(p.tone, p.i), p.x - r, p.y - r, r * 2, r * 2);
      }
      c.globalAlpha = 1;
    }

    function drawCradles(c) {
      const art = G.ART.get('dyno-roll');
      if (!art) return;
      const { left, top, mid } = ROOM.cradle, r = ROOM.disc, fast = clamp((roll - 8) / 26, 0, 1);
      cradles().forEach((cx, i) => {
        const x0 = cx - (mid - left);
        c.drawImage(art, x0, top);
        for (const dx of ROOM.rollers) {
          const x = cx + dx, y = ROOM.hub, angle = driven(i) ? rollerA : 0;
          // The disc's own brushed face, turned with the roller.
          c.save();
          c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
          c.translate(x, y); c.rotate(angle);
          c.drawImage(art, mid - left + dx - r, y - top - r, r * 2, r * 2, -r, -r, r * 2, r * 2);
          c.restore();
          for (let n = 0; n < 3; n++) {
            const a = angle + (n * TAU) / 3, bx = x + Math.cos(a) * 15, by = y + Math.sin(a) * 15;
            c.beginPath(); c.arc(bx, by, 3.6, 0, TAU); c.fillStyle = '#2a2d3a'; c.fill();
            c.beginPath(); c.arc(bx - 0.8, by - 0.8, 1.4, 0, TAU); c.fillStyle = '#e8ecf6'; c.fill();
          }
          if (driven(i) && fast > 0) {
            c.beginPath(); c.arc(x, y, 15, 0, TAU);
            c.strokeStyle = `rgba(60,64,82,${0.5 * fast})`; c.lineWidth = 7; c.stroke();
          }
          // The knurled face running round.
          c.strokeStyle = 'rgba(16,18,28,.55)'; c.lineWidth = 3;
          for (let n = 0; n < 5; n++) {
            const a = -2.55 + ((n * 0.4 + angle) % 2);
            c.beginPath(); c.moveTo(x + Math.cos(a) * 36, y + Math.sin(a) * 36); c.lineTo(x + Math.cos(a) * 42, y + Math.sin(a) * 42); c.stroke();
          }
        }
      });
    }

    // The roller spacing, measured along the deck.
    function drawSpacing(c) {
      const [a, b] = cradles(), x0 = a + 128, x1 = b - 128, mid = (x0 + x1) / 2, y = 746;
      const text = `${wheelbase()} mm`;
      c.font = font(30, 800); c.textAlign = 'center'; c.textBaseline = 'middle';
      const half = c.measureText(text).width / 2 + 14;
      if (x1 - x0 < half * 2 + 20) return;
      c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 3;
      for (const [from, to, way] of [[mid - half, x0, -1], [mid + half, x1, 1]]) {
        c.beginPath(); c.moveTo(from, y); c.lineTo(to, y); c.stroke();
        c.beginPath(); c.moveTo(to, y); c.lineTo(to - way * 14, y - 7); c.lineTo(to - way * 14, y + 7); c.closePath(); c.fill();
      }
      c.fillStyle = '#10131f';
      c.beginPath();
      c.moveTo(mid - half + 14, y - 19); c.arcTo(mid + half, y - 19, mid + half, y + 19, 14); c.arcTo(mid + half, y + 19, mid - half, y + 19, 14);
      c.arcTo(mid - half, y + 19, mid - half, y - 19, 14); c.arcTo(mid - half, y - 19, mid + half, y - 19, 14); c.fill();
      c.fillStyle = '#fff';
      c.fillText(text, mid, y + 2);
    }

    function drawFan(c) {
      const [x, y, rx, ry] = ROOM.fan;
      c.save();
      c.translate(x, y);
      c.scale(rx, ry);
      c.fillStyle = 'rgba(190,200,230,.16)';
      for (let i = 0; i < 4; i++) {
        const a = fanA + (i * TAU) / 4;
        c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.92, a, a + 0.6); c.closePath(); c.fill();
      }
      c.restore();
    }

    function drawScene(dt) {
      const { c, w, h } = sized(sceneCv);
      if (!w || !h) return;
      const v = view(w, h);
      c.fillStyle = '#15161f';
      c.fillRect(0, 0, w, h);
      c.save();
      c.translate(v.x, v.y);
      c.scale(v.k, v.k);
      const k = v.k * dpr();
      const room = G.ART.fitted('dyno-room', Math.round(ROOM.w * k), Math.round(ROOM.h * k));
      if (room) c.drawImage(room, 0, 0, ROOM.w, ROOM.h);
      drawFan(c);
      drawCradles(c);
      drawSpacing(c);

      const S = ROOM.scale, x = carX(), ground = ROOM.ground;
      // Engine vibration moves the body; the tyres stay planted on the rollers.
      const lope = spec.lope || 0;
      const shake = engineOn() ? 0.7 + (run.rpm < spec.idle + 500 ? lope * 3 : 0) + (run.rpm / spec.revLimit) * 2.4 + (run.pulling ? 1.3 : 0) : 0;
      const pose = {
        x, ground, s: S, spin: wheelA, speed: roll, pitch, driver: true,
        parked: spec.drive === 'AWD' ? null : spec.drive === 'FWD' ? 'rear' : 'front',
        shake: shake ? [rand(-shake, shake) * 0.6, rand(-shake, shake)] : null,
      };
      // Tie-down straps, behind the body and hooked to the deck.
      const under = ground - (geo.sill + 9) * S;
      strap(c, x + 30 * S, under, ...ROOM.rings[0]);
      strap(c, x + (geo.L - 30) * S, under, ...ROOM.rings[1]);
      RENDER.drawCar(c, build, pose);

      const mouths = RENDER.exhaust(build, pose);
      exhaustSmoke(dt, mouths);
      // Unburnt fuel lighting off in the pipe.
      if (flameT > 0) {
        flameT -= dt;
        const size = run.nosOn ? 1 : spec.pop.size;
        if (size) {
          const len = S * size * (flameBig || run.nosOn ? 112 : 68), half = S * size * (flameBig || run.nosOn ? 15 : 9) * (mouths.length > 1 ? 0.8 : 1);
          mouths.forEach((m, i) => G.FX.flame(c, m.x, m.y, m.angle, len, half, run.nosOn, hue, m.r, !i));
          G.FX.light(c, mouths[0].x - len * 0.35, ground + 2, len * 0.9, 24, run.nosOn ? '80,120,255' : G.FX.HUES[hue].halo, flameBig ? 0.55 : 0.35);
        }
      }
      drawPuffs(c);
      if (run.blown) {
        blownFor += dt;
        const nose = x + (geo.L - 70) * S, hood = ground - geo.hood[1] * S;
        G.FX.plume(c, nose, hood, t, 460, 170, 28);
        G.FX.plume(c, nose - 90, ground - 60, t + 2.4, 260, 120, 14);
        // Then it fills the bay.
        for (let i = 0; i < 16; i++) {
          const r = 150 + (i % 4) * 45, px = ((i * 397 + t * (14 + (i % 3) * 9)) % 1900) - 100, py = 250 + ((i * 211) % 380) + Math.sin(t * 0.6 + i) * 26;
          c.globalAlpha = 0.34 * clamp((blownFor - i * 0.18) / 3, 0, 1);
          c.drawImage(G.FX.cloudOf(i % 3 ? 'grey' : 'white', i), px - r, py - r, r * 2, r * 2);
        }
        c.globalAlpha = 1;
      }
      c.restore();
    }

    // The rollers setting up, and a blown engine, take the TV over.
    function notice(c, w, h) {
      const setting = t < SLIDE_AFTER + SLIDE + 1.4 && !run.pulling;
      if (!run.blown && !setting) return false;
      const say = (text, size, color, y) => { c.font = font(size); c.fillStyle = color; c.fillText(text, w / 2, y); };
      c.fillStyle = '#0a0d16';
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (run.blown) say('ENGINE BLOWN', 26, '#ff5a68', h / 2);
      else {
        const done = t >= SLIDE_AFTER + SLIDE;
        say(done ? 'ROLLERS SET' : 'MOVING ROLLERS', 14, done ? '#2ee6a0' : '#ffc53d', h / 2 - 24);
        say(`${wheelbase()} mm`, 28, '#fff', h / 2 + 2);
        say(`WHEELBASE · ${spec.drive}`, 11, '#8d97b3', h / 2 + 26);
      }
      return true;
    }

    function drawGraph() {
      const { c, w, h } = sized(graphCv);
      if (!w || !h || notice(c, w, h)) return;
      // Until this visit has a pull of its own, the last one stays up.
      const shown = run.points.length > 1 ? { points: run.points, hp: run.peakHp, tq: run.peakTq, hpRpm: run.peakHpRpm, tqRpm: run.peakTqRpm } : opts.previous;
      // The scale comes from the build, so curves do not rescale mid-pull.
      const max = Math.max(spec.hp, spec.tq, run.peakHp, run.peakTq, reference ? Math.max(reference.hp, reference.tq) : 0, shown ? Math.max(shown.hp, shown.tq) : 0) * 1.12;
      const lo = run.start, hi = spec.revLimit, top = 20;
      const px = (r) => 30 + ((r - lo) / (hi - lo)) * (w - 40), py = (v) => h - 15 - (v / max) * (h - 15 - top);
      c.fillStyle = linear(c, 0, 0, 0, h, [[0, '#0f131f'], [1, '#080a10']]);
      c.fillRect(0, 0, w, h);
      c.lineWidth = 1;
      c.font = font(9, 600);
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
        c.beginPath(); c.moveTo(px(r), top); c.lineTo(px(r), h - 15); c.stroke();
        c.fillStyle = '#6f7892'; c.fillText(r / 1000 + 'k', px(r), h - 7);
      }
      const trace = (pts, index, color, width, dash) => {
        if (pts.length < 2) return;
        c.beginPath();
        pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](px(p[0]), py(p[index])));
        c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]);
      };
      if (shown && reference) {
        // Power gained over the reference, filled in green.
        c.fillStyle = 'rgba(46,230,160,.3)';
        for (let i = 1; i < shown.points.length; i++) {
          const a = shown.points[i - 1], b = shown.points[i];
          const ra = at(reference.points, a[0], 1), rb = at(reference.points, b[0], 1);
          if (ra === null || rb === null || (a[1] <= ra + 1 && b[1] <= rb + 1)) continue;
          c.beginPath(); c.moveTo(px(a[0]), py(a[1])); c.lineTo(px(b[0]), py(b[1])); c.lineTo(px(b[0]), py(Math.min(rb, b[1]))); c.lineTo(px(a[0]), py(Math.min(ra, a[1]))); c.fill();
        }
      }
      if (reference) { trace(reference.points, 1, 'rgba(255,120,135,.75)', 1.5, [4, 3]); trace(reference.points, 2, 'rgba(255,205,110,.7)', 1.5, [4, 3]); }
      if (shown) {
        for (const [index, color] of [[2, '#ffb020'], [1, '#ff2e45']]) trace(shown.points, index, color, 2.4);
        const mark = (r, v, color) => { c.beginPath(); c.arc(px(r), py(v), 3.4, 0, TAU); c.fillStyle = color; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke(); };
        if (shown.hpRpm) { mark(shown.tqRpm, shown.tq, '#ffb020'); mark(shown.hpRpm, shown.hp, '#ff2e45'); }
      }
      if (run.pulling && !run.done && run.points.length) {
        const head = run.points[run.points.length - 1];
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px(head[0]), top); c.lineTo(px(head[0]), h - 15); c.stroke();
      }
      if (!shown) {
        c.fillStyle = '#8d97b3'; c.font = font(12, 700); c.textAlign = 'center';
        c.fillText('HOLD THE GAS TO START A PULL', w / 2 + 10, (h + top) / 2);
      }

      // Before and after, in figures.
      c.textAlign = 'left'; c.font = font(10);
      let tx = 7;
      const write = (text, color) => { c.fillStyle = color; c.fillText(text, tx, 10); tx += c.measureText(text).width + 6; };
      const whole = run.points.length > 1 ? run.done : !!shown;
      // The pull just saved as "before" has nothing to show against itself yet.
      const itself = reference && shown && reference.name === 'BEFORE' && Math.round(reference.hp) === Math.round(shown.hp) && Math.round(reference.tq) === Math.round(shown.tq);
      if (itself && whole) {
        write('HP', '#ff2e45');
        write('NM', '#ffb020');
        write(w > 470 ? 'SAVED AS "BEFORE" · TUNE IT AND PULL AGAIN' : 'SAVED AS "BEFORE"', '#2ee6a0');
      } else if (reference && shown && whole) {
        const gain = (now, was) => (Math.round(now) >= Math.round(was) ? '+' : '−') + Math.abs(Math.round(now) - Math.round(was));
        const color = (now, was) => (Math.round(now) > Math.round(was) ? '#2ee6a0' : Math.round(now) < Math.round(was) ? '#ff5a68' : '#aab2c8');
        const wide = w > 470;
        write(wide ? `${reference.name} ${Math.round(reference.hp)} → ${Math.round(shown.hp)} HP` : 'HP', '#ff6b79');
        write(gain(shown.hp, reference.hp), color(shown.hp, reference.hp));
        write(wide ? `${Math.round(reference.tq)} → ${Math.round(shown.tq)} NM` : 'NM', '#ffc04d');
        write(gain(shown.tq, reference.tq), color(shown.tq, reference.tq));
      } else {
        write('HP', '#ff2e45');
        write('NM', '#ffb020');
        if (reference) write(`- - ${reference.name}`, '#8d97b3');
      }
    }

    function loop(now) {
      raf = 0;
      if (dead || !sceneCv.isConnected) { api.destroy(); return; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      t += dt;
      const finished = drive(dt);

      // Wheels and rollers: driven while in gear, then running down under their own weight.
      if (run.blown) roll = 0;
      else if (run.pulling) roll += ((run.rpm / spec.revLimit) * 46 - roll) * Math.min(1, dt * 5);
      else if (gas) roll += (8 - roll) * Math.min(1, dt * 3);
      else roll = Math.max(0, roll - 11 * dt);
      wheelA = (wheelA + Math.min(roll, 34) * dt) % TAU;
      rollerA = (rollerA + Math.min(roll, 26) * 1.6 * dt) % TAU;
      fanA = (fanA + dt * (engineOn() ? 17 : 2.5)) % TAU;

      // The body squats under load and rocks as the engine is blipped.
      const load = run.pulling ? (spec.drive === 'FWD' ? -0.006 : 0.006) : 0;
      const kick = clamp(((run.rpm - wasRpm) / Math.max(dt, 1e-3)) * 5e-7, -0.006, 0.006);
      const rock = engineOn() && run.rpm < spec.idle + 500 ? Math.sin(t * 11) * 0.0022 * (spec.lope || 0) : 0;
      wasRpm = run.rpm;
      pitch += (load + (run.pulling ? 0 : kick) + rock - pitch) * Math.min(1, dt * 9);

      const bang = engineOn() ? crackle.step(dt, { gas: gas || revving ? 1 : 0, rpm: run.rpm, pops: spec.pops, als: spec.als, loud: spec.loud, pop: spec.pop }) : 0;
      if (bang) { flameT = bang === 2 ? 0.16 : 0.09; flameBig = bang === 2; hue = G.FX.pick(spec.pop.hue); }
      if (run.limiter && spec.loud >= 1 && Math.random() < 0.3) { flameT = 0.07; flameBig = false; hue = G.FX.pick(spec.pop.hue); }
      if (run.nosOn && Math.random() < 0.25) flameT = 0.06;

      if (sound) {
        sound.update(run.rpm, run.blown ? 0 : gas || pedal, run.boost, { limiter: run.limiter, nos: run.nosOn, gain: run.blown ? 0 : 1, temp: run.temp, bang, popGain: spec.pop.gain, als: spec.als });
        quiet = !gas && !revving && run.rpm <= spec.idle + 200 && !crackle.left ? quiet + dt : 0;
        if (quiet > 2.5 || run.blown) { sound.stop(); sound = null; quiet = 0; started = false; }
      }
      drawScene(dt);
      drawGraph();
      if (opts.onData) opts.onData(run, manifold(), lightest > 0.95);
      if (finished && opts.onDone) opts.onDone(runOf(run), lightest > 0.95);
      if (run.blown && !blownTold) { blownTold = true; started = false; AUDIO.sfx.boom(); if (opts.onBlow) opts.onBlow(); }
      if (!dead) raf = requestAnimationFrame(loop);
    }

    const api = {
      run,
      spec,
      // Gas, 0 to 1: in gear on the rollers, making a pull.
      press(value) { gas = run.blown ? 0 : Number(value); if (gas) start(); },
      // Rev: out of gear.
      rev(on) { revving = !!on && !run.blown; if (revving) start(); },
      nitrous(on) { nos = !!on; },
      compareWith(record) { reference = record; },
      // The last whole curve, to show next time the bay is opened.
      last: () => (run.points.length > 20 ? Object.assign(runOf(run), { hpRpm: run.peakHpRpm, tqRpm: run.peakTqRpm }) : opts.previous || null),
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

  G.DYNO = { create, pullOf };
})(window.G);
