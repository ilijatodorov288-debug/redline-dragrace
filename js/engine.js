/*
 * The live engine view: paints a layout from englayouts.js, runs it, and plays the fitting of a new part.
 * Design space is 640 x 360. Under-lying moving parts, then one cached still layer, then the moving parts.
 */
(function (G) {
  'use strict';
  const { RENDER, ENGKIT: K, ENGLAYOUTS } = G;
  const { canvas, linear, radial } = RENDER;
  const { W, H, TAU, rr, paint, label } = K;

  // Seconds: the part drops in, its hoses and wires run to it, then the name card fades.
  const DROP = 0.45, PLUG = 0.55, END = 2.4;
  const rank = (p) => (p.under ? 0 : p.move ? 2 : 1);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function makeModel(build) {
    const model = ENGLAYOUTS.model(build);
    model.parts.sort((a, b) => rank(a) - rank(b));
    const nitrous = model.parts.find((p) => p.id === 'nitrous' && p.ends);
    model.nozzle = nitrous ? nitrous.ends[0] : null;
    for (const g of model.hot) if (g.d) g.path = new Path2D(g.d);
    // One combined path per zone and width, so overlapping pipes do not stack their glow.
    const halos = new Map();
    for (const g of model.hot) {
      if (!g.path || g.frame) continue;
      const key = g.zone + ':' + Math.round(g.w);
      if (!halos.has(key)) halos.set(key, { zone: g.zone, w: g.w, path: new Path2D() });
      halos.get(key).path.addPath(g.path);
    }
    model.halos = [...halos.values()];
    return model;
  }

  // ---------- damage ----------
  function wreck(c, model, t) {
    const [x, y] = model.hole;
    // Hole punched through the casting with a rod hanging out of it.
    c.beginPath();
    const jag = [26, 14, 30, 16, 34, 18, 28, 12, 31, 17, 24, 15];
    jag.forEach((r, i) => { const a = (i / jag.length) * TAU; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); });
    c.closePath();
    paint(c, radial(c, x, y, 2, 34, [[0, '#000'], [0.7, '#120c0a'], [1, '#4a2014']]), '#d5dbe6', 1.6);
    K.rod(c, x - 4, y - 8, x + 30, y + 26, 0);
    c.save(); c.translate(x + 44, y + 40); c.rotate(0.9); K.piston(c, 30, 0, 0.6); c.restore();
    // Oil.
    c.fillStyle = 'rgba(26,16,6,.92)';
    c.beginPath(); c.ellipse(x + 8, 354, 74, 7, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(150,100,30,.4)';
    c.beginPath(); c.ellipse(x - 12, 352, 30, 2.6, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(40,24,8,.95)'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y + 20); c.quadraticCurveTo(x - 5, y + 60, x - 2, 352); c.stroke();
    // Smoke: out of the hole and off the head, then filling the room.
    const [sx, sy] = model.smoke;
    G.FX.plume(c, sx, sy, t, 250, 78, 30);
    G.FX.plume(c, x, y, t + 3.1, 190, 54, 18);
    c.fillStyle = 'rgba(92,90,98,.16)';
    c.fillRect(-W, -H, W * 3, H * 3);
    c.save();
    c.translate(W / 2, 176); c.rotate(-0.14);
    rr(c, -110, -30, 220, 60, 8); c.strokeStyle = '#ff2e45'; c.lineWidth = 4; c.fillStyle = 'rgba(20,4,8,.82)'; c.fill(); c.stroke();
    label(c, 'ENGINE BLOWN', 0, 1, 34, '#ff2e45');
    c.restore();
  }

  function backdrop(c) {
    // Runs well past the design space, so a canvas of any shape is covered.
    c.fillStyle = linear(c, 0, 0, 0, H, [[0, '#161c2c'], [1, '#090b11']]);
    c.fillRect(-W, -H, W * 3, H * 3);
    c.strokeStyle = 'rgba(120,160,255,.055)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = -W; x <= W * 2; x += 24) { c.moveTo(x + 0.5, -H); c.lineTo(x + 0.5, H * 2); }
    for (let y = -H; y <= H * 2; y += 24) { c.moveTo(-W, y + 0.5); c.lineTo(W * 2, y + 0.5); }
    c.stroke();
  }

  // How red the whole engine has gone, 0 to 1, from the coolant temperature.
  const redness = (temp) => clamp01((temp - 101) / 30);

  // Coolant boiling out of the top tank.
  function steam(c, t, k) {
    for (let i = 0; i < 10; i++) {
      const p = (t * 0.9 + i / 10) % 1;
      const x = 76 + Math.sin(i * 4.7 + t) * (4 + p * 16), y = 92 - p * 84, r = 3 + p * 17;
      c.fillStyle = radial(c, x, y, 0, r, [[0, `rgba(235,240,250,${0.6 * (1 - p) * k})`], [1, 'rgba(220,228,240,0)']]);
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  /*
   * How hot each stretch of the exhaust runs against the gas passing through it, and how fast (seconds)
   * it heats and cools. Thin runners react quickly; a cast turbine housing holds its heat.
   */
  const ZONES = {
    port: { gain: 1.02, up: 0.7, down: 2.2 },
    header: { gain: 0.98, up: 1.3, down: 3.4 },
    turbo: { gain: 1, up: 2, down: 5 },
    down: { gain: 0.86, up: 2, down: 4 },
    pipe: { gain: 0.72, up: 3, down: 4 },
  };
  // Steel by temperature: barely a dull red, then cherry, then a hot orange-red. It only pales right at the top. [°C, r, g, b, how solid]
  const GLOW = [[540, 66, 6, 6, 0], [630, 98, 9, 7, 0.44], [720, 142, 15, 8, 0.66], [810, 190, 24, 9, 0.78], [900, 228, 40, 10, 0.85], [990, 248, 60, 14, 0.89], [1090, 255, 84, 22, 0.92], [1200, 255, 112, 40, 0.94], [1300, 255, 146, 72, 0.95]];
  function incandescent(t) {
    if (t <= GLOW[0][0]) return null;
    let i = 1;
    while (i < GLOW.length - 1 && t > GLOW[i][0]) i++;
    const a = GLOW[i - 1], b = GLOW[i], k = Math.min(1, (t - a[0]) / (b[0] - a[0]));
    const mix = (n) => a[n] + (b[n] - a[n]) * k;
    return { rgb: `${mix(1) | 0},${mix(2) | 0},${mix(3) | 0}`, a: mix(4) };
  }

  function blob(c, x, y, rx, ry, rot, hue) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = `rgba(${hue.rgb},${hue.a * 0.85})`; c.fill();
    c.globalCompositeOperation = 'lighter';
    const r = Math.max(rx, ry) * 2.2;
    c.fillStyle = radial(c, x, y, 0, r, [[0, `rgba(${hue.rgb},${hue.a * 0.2})`], [1, `rgba(${hue.rgb},0)`]]);
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // The downpipe and tail run behind the gearbox, so their glow is painted before it is.
  const BEHIND = { down: true, pipe: true };

  // Run `fn` for every hot pipe, in that pipe's own frame.
  function eachPipe(c, model, behind, fn) {
    for (const g of model.hot) {
      if (!g.path || g.live || !!BEHIND[g.zone] !== behind) continue;
      c.save();
      if (g.frame) { c.translate(g.frame[0], g.frame[1]); c.rotate((g.frame[2] * Math.PI) / 180); }
      fn(g);
      c.restore();
    }
  }

  // Stainless keeps the colours of its hottest run: blue-violet at the ports, bronze further along.
  const TINT = { port: '86,78,196', header: '176,112,34', turbo: '122,70,52' };
  function heatTint(c, model, peaks, temps, behind) {
    eachPipe(c, model, behind, (g) => {
      const k = TINT[g.zone] ? clamp01((peaks[g.zone] - 560) / 360) * clamp01((820 - temps[g.zone]) / 200) : 0;
      if (!k) return;
      c.strokeStyle = `rgba(${TINT[g.zone]},${0.34 * k})`; c.lineWidth = g.w * 0.94; c.stroke(g.path);
      c.setLineDash([3, 14]); c.strokeStyle = `rgba(150,70,180,${0.22 * k})`; c.stroke(g.path); c.setLineDash([]);
    });
  }

  // Heat rising off the hottest castings.
  function shimmer(c, x, y, r, t, k) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255,190,150,${0.075 * k})`; c.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const rise = (t * 0.8 + i / 3) % 1;
      c.beginPath();
      for (let j = 0; j <= 7; j++) {
        const px = x + (i - 1) * r * 0.5 + Math.sin(j * 1.3 + t * 7 + i) * 2.6, py = y - r - rise * 26 - j * 3.4;
        c[j ? 'lineTo' : 'moveTo'](px, py);
      }
      c.stroke();
    }
    c.restore();
  }

  // The metal takes the colour of its own temperature, uneven like real scale, and lights what is near it.
  function glow(c, model, temps, behind, clock) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    eachPipe(c, model, behind, (g) => {
      const t = temps[g.zone], hue = incandescent(t);
      if (!hue) return;
      const stroke = (color, width) => { c.strokeStyle = color; c.lineWidth = width; c.stroke(g.path); };
      // The edges run cooler than the face, so it still reads as a round tube.
      stroke(`rgba(${(incandescent(t - 130) || hue).rgb},${hue.a * 0.92})`, g.w);
      stroke(`rgba(${hue.rgb},${hue.a * 0.78})`, g.w * 0.66);
      // Weld rings and patches of scale stay darker.
      c.lineCap = 'butt';
      c.setLineDash([1.6, 19]); stroke(`rgba(34,0,0,${0.55 * hue.a})`, g.w * 0.96);
      c.setLineDash([7, 11, 3, 17]); stroke(`rgba(40,0,0,${0.17 * hue.a})`, g.w * 0.72);
      c.setLineDash([]);
      c.lineCap = 'round';
      // What light still glances off the top of the tube.
      c.translate(0, -g.w * 0.22); stroke(`rgba(255,206,180,${0.2 * hue.a})`, g.w * 0.13);
    });
    for (const g of model.hot) {
      const t = temps[g.zone], hue = incandescent(t);
      if (!hue || g.live || g.path || !!BEHIND[g.zone] !== behind) continue;
      if (g.oval) { blob(c, ...g.oval, hue); continue; }
      const [x, y, r] = g.snail;
      c.save(); c.translate(x, y); c.rotate(Math.PI / 2); K.snail(c, r); c.restore();
      c.moveTo(x + r * 0.6, y); c.arc(x, y, r * 0.6, 0, TAU);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = radial(c, x, y, r * 0.55, r * 1.3, [[0, `rgba(${incandescent(t + 45).rgb},${hue.a * 0.92})`], [1, `rgba(${(incandescent(t - 120) || hue).rgb},${hue.a * 0.82})`]]);
      c.fill('evenodd');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = radial(c, x, y, r * 0.5, r * 2.3, [[0, `rgba(${hue.rgb},${hue.a * 0.2})`], [1, `rgba(${hue.rgb},0)`]]);
      c.fillRect(x - r * 2.3, y - r * 2.3, r * 4.6, r * 4.6);
      if (hue.a > 0.75) shimmer(c, x, y, r, clock, (hue.a - 0.75) * 5);
    }
    c.globalCompositeOperation = 'lighter';
    for (const h of model.halos) {
      const hue = incandescent(temps[h.zone]);
      if (!hue || hue.a < 0.3 || !!BEHIND[h.zone] !== behind) continue;
      c.strokeStyle = `rgba(${hue.rgb},${hue.a * 0.085})`; c.lineWidth = h.w + 4 + 5 * hue.a; c.stroke(h.path);
      c.strokeStyle = `rgba(${hue.rgb},${hue.a * 0.035})`; c.lineWidth = h.w + 18; c.stroke(h.path);
    }
    c.restore();
  }
  // Valve faces move, so they are lit after the valve train is drawn.
  function glowValves(c, model, temps, state) {
    const hue = incandescent(temps.port);
    if (!hue) return;
    c.save();
    for (const g of model.hot) {
      if (!g.live) continue;
      const [x, y, rx, ry, deg] = g.live(state);
      blob(c, x, y, rx, ry, (deg * Math.PI) / 180, hue);
    }
    c.restore();
  }

  // Frost cloud from the nitrous solenoid.
  function frost(c, x, y, t, k) {
    c.save();
    for (let i = 0; i < 9; i++) {
      const p = (t * 2.6 + i / 9) % 1;
      const px = x + Math.sin(i * 5.1) * 16 * p, py = y - 46 * p, r = 4 + 14 * p;
      c.fillStyle = radial(c, px, py, 0, r, [[0, `rgba(220,240,255,${0.7 * (1 - p) * k})`], [1, 'rgba(200,225,255,0)']]);
      c.fillRect(px - r, py - r, r * 2, r * 2);
    }
    c.restore();
  }

  // ---------- where a part being dragged belongs ----------
  // A box grown enough to see and to hit with a thumb.
  const roomy = ([x, y, w, h]) => {
    const wide = Math.max(w + 16, 76), tall = Math.max(h + 14, 56);
    return [x + w / 2 - wide / 2, y + h / 2 - tall / 2, wide, tall];
  };
  // Slot ids that are drawn under another name.
  const DRAWN_AS = { induction: ['turbo', 'blower'], awd: ['gearbox'], gearset: ['gearbox'], fueltype: ['fueltype', 'fuel'] };

  function boxesFor(model, id) {
    const ids = DRAWN_AS[id] || [id];
    const own = model.parts.filter((p) => p.box && ids.includes(p.id));
    return (own.length ? own : model.parts.filter((p) => p.box && ids.includes(p.also))).map((p) => p.box);
  }

  function paintAim(c, aim, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 7), line = aim.hot ? '#2ee6a0' : '#ffc53d';
    c.save();
    for (const [x, y, w, h] of aim.boxes) {
      rr(c, x, y, w, h, 10);
      c.fillStyle = aim.hot ? 'rgba(46,230,160,.24)' : `rgba(255,197,61,${0.07 + pulse * 0.13})`;
      c.fill();
      c.setLineDash([9, 6]);
      c.lineDashOffset = -t * 34;
      c.strokeStyle = line;
      c.lineWidth = aim.hot ? 3.5 : 2.4;
      c.stroke();
    }
    c.setLineDash([]);
    const [x, y, w] = aim.boxes[0];
    const cx = Math.max(62, Math.min(W - 62, x + w / 2)), cy = y > 30 ? y - 13 : y + 14;
    rr(c, cx - 56, cy - 10, 112, 20, 10); paint(c, 'rgba(8,10,18,.92)', line, 1.4);
    label(c, aim.hot ? 'LET GO' : 'DROP IT HERE', cx, cy + 1, 13, line);
    c.restore();
  }

  // ---------- the live view ----------
  function create() {
    let el = null, ctx = null, model = null, signature = '', layer = null, front = null, sizeKey = '';
    let scale = 1, ox = 0, oy = 0, raf = 0, last = 0, floor = null;
    const state = { angle: 40, slow: 40, step: 0, blur: 0, spool: 0, running: true, throttle: 0, fan: 0, oil: { tilt: 0, vel: 0, phase: 0, churn: 0, level: 1 } };
    let lastRpm = 900, rpm = 900, boost = 0, fx = {}, blown = false, anim = null, clock = 0, clear = false, aim = null;
    const sparks = [];
    const temps = { port: 20, header: 20, turbo: 20, down: 20, pipe: 20 };
    const peaks = Object.assign({}, temps);

    function soak(dt) {
      const gas = state.running ? (fx.egt || 320) + (fx.nos ? 110 : 0) : 20;
      for (const zone in ZONES) {
        const z = ZONES[zone], target = 20 + (gas - 20) * z.gain;
        temps[zone] += (target - temps[zone]) * (1 - Math.exp(-dt / (target > temps[zone] ? z.up : z.down)));
        peaks[zone] = Math.max(peaks[zone], temps[zone]);
      }
    }

    // Revving throws the oil to one side; it swings back and settles.
    function slosh(dt) {
      const o = state.oil, jerk = dt > 0 ? (rpm - lastRpm) / dt : 0;
      lastRpm = rpm;
      o.vel += (Math.max(-1, Math.min(1, jerk / 6000)) * 34 - o.tilt * 38 - o.vel * 3) * dt;
      o.tilt = Math.max(-1, Math.min(1, o.tilt + o.vel * dt));
      const churn = state.running ? clamp01((rpm - 1100) / 6200) : 0;
      o.churn += (churn - o.churn) * (1 - Math.exp(-dt * (churn > o.churn ? 7 : 2.2)));
      o.phase += dt * (state.running ? 3.5 + rpm / 650 : 1.4);
      o.level = blown ? 0.18 : 1;
    }

    function fit() {
      const w = el.clientWidth, h = el.clientHeight;
      const dpr = Math.min(3, (window.devicePixelRatio || 1) * ((G.UI && G.UI.scale) || 1));
      const key = w + 'x' + h + '@' + dpr;
      if (key === sizeKey && el.width) return true;
      if (!w || !h) return false;
      sizeKey = key;
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      const k = Math.min(w / W, h / H);
      scale = k * dpr; ox = ((w - W * k) / 2) * dpr; oy = ((h - H * k) / 2) * dpr;
      layer = null; floor = null;
      return true;
    }

    const place = (c) => c.setTransform(scale, 0, 0, scale, ox, oy);

    // The still parts share two bitmaps: up to the exhaust, and everything that sits in front of it.
    function bake() {
      const split = model.parts.reduce((k, p, i) => (p.id === 'exhaust' ? i : k), -1);
      const sheet = (from, to) => {
        const bitmap = canvas(el.width, el.height);
        const c = bitmap.getContext('2d');
        place(c);
        for (let i = from; i < to; i++) {
          const part = model.parts[i];
          if (rank(part) !== 1) continue;
          c.save(); part.draw(c, state); c.restore();
        }
        return bitmap;
      };
      layer = sheet(0, split + 1);
      front = sheet(split + 1, model.parts.length);
    }

    function spray(x, y, w, h, count, speed) {
      for (let i = 0; i < count; i++) sparks.push({ x: x + Math.random() * w, y: y + Math.random() * h, vx: (Math.random() - 0.5) * speed, vy: -30 - Math.random() * speed * 0.7, life: 0.3 + Math.random() * 0.4 });
    }

    const concerns = (part) => anim.id === '*' || part.id === anim.id || part.also === anim.id;

    function paintFitting(c, dt) {
      anim.t += dt;
      const k = clamp01(anim.t / DROP), back = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
      const lift = (1 - back) * -52, plug = clamp01((anim.t - DROP) / PLUG);
      for (const part of model.parts) {
        const mine = concerns(part);
        if (mine && part.link && plug <= 0) continue;
        c.save();
        if (mine && !part.link && k < 1) c.translate(0, lift);
        if (mine && anim.id !== '*' && anim.t < DROP + PLUG + 0.3) { c.shadowColor = '#ffc53d'; c.shadowBlur = 9 * scale; }
        part.draw(c, state, mine && part.link ? plug : undefined);
        c.restore();
      }
      // Sparks as the part seats, then again as each connection is clamped.
      if (k >= 1 && !anim.seated) {
        anim.seated = true;
        const hit = anim.id === '*' ? { box: [150, 70, 340, 220] } : model.parts.find((p) => p.id === anim.id && p.box);
        if (hit) spray(hit.box[0], hit.box[1] + hit.box[3] * 0.6, hit.box[2], hit.box[3] * 0.3, 30, 220);
      }
      if (plug >= 1 && !anim.clamped) {
        anim.clamped = true;
        model.parts.filter((p) => p.ends && (anim.id === '*' || concerns(p))).forEach((p) => p.ends.forEach(([x, y]) => spray(x - 2, y - 2, 4, 4, 9, 150)));
      }
      if (anim.t > END) anim = null;
    }

    function paintCard(c) {
      const a = Math.min(1, (anim.t - 0.3) * 5, (END - anim.t) * 4);
      if (a <= 0) return;
      c.globalAlpha = a;
      c.font = '800 15px "Saira Condensed", sans-serif';
      const tw = Math.max(c.measureText(anim.title).width, 90) + 28;
      rr(c, W / 2 - tw / 2, 138, tw, 46, 8); paint(c, 'rgba(10,12,20,.93)', '#ffc53d', 1.4);
      label(c, anim.title, W / 2, 153, 15, '#fff');
      label(c, anim.note || 'FITTED', W / 2, 171, 13, '#ffc53d');
      c.globalAlpha = 1;
    }

    // The backdrop as its own picture, so it can be slid in behind a tinted engine.
    function behind() {
      if (!floor) {
        floor = canvas(el.width, el.height);
        const c = floor.getContext('2d');
        place(c);
        backdrop(c);
      }
      return floor;
    }

    function paintFrame(dt) {
      const c = ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      const red = redness(fx.temp || 0);
      if (!clear && !red) c.drawImage(behind(), 0, 0);
      place(c);
      K.setSpinBlur(state.blur);
      // Race cams and a heavy crank rock the engine on its mounts at idle.
      const idling = state.running && !(fx.throttle > 0) && rpm < 2200 ? (fx.lope || 0) * 1.4 * Math.abs(Math.sin(clock * 14.5) * Math.sin(clock * 3.1 + 1)) : 0;
      const shake = idling + (state.running && rpm > 1500 ? Math.min(1.6, rpm / 6000) * (1 + (fx.knock || 0)) : 0);
      if (shake) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      if (anim) paintFitting(c, dt);
      else {
        if (!layer) bake();
        let laid = false;
        const stamp = (bitmap) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bitmap, 0, 0); c.restore(); };
        const lay = () => {
          laid = true;
          stamp(layer);
          heatTint(c, model, peaks, temps, true);
          glow(c, model, temps, true, clock);
          stamp(front);
          heatTint(c, model, peaks, temps, false);
          glow(c, model, temps, false, clock);
        };
        for (const part of model.parts) {
          const r = rank(part);
          if (r === 1) continue;
          if (r === 2 && !laid) lay();
          c.save(); part.draw(c, state); c.restore();
        }
        if (!laid) lay();
        glowValves(c, model, temps, state);
      }
      if (red) {
        // Everything drawn so far is engine, so tinting it leaves the background alone.
        const pulse = fx.temp > 115 ? 0.82 + 0.18 * Math.sin(clock * 9) : 1;
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = `rgba(255,28,20,${0.62 * red * pulse})`;
        c.fillRect(0, 0, el.width, el.height);
        c.globalCompositeOperation = 'destination-over';
        if (!clear) c.drawImage(behind(), 0, 0);
        c.restore();
        if (fx.temp > 112) steam(c, clock, clamp01((fx.temp - 112) / 10));
        if (fx.temp > 115 && Math.floor(clock * 3) % 2) label(c, 'OVERHEATING', W / 2, 16, 20, '#ff5a44');
      }
      const size = fx.nos || fx.size === undefined ? 1 : fx.size;
      if (state.running && fx.flame > 0 && size)
        for (const [x, y, dir, bore] of model.tips) G.FX.flame(c, x, y, dir < 0 ? Math.PI : 0, (34 + 76 * fx.flame) * size, (6 + 10 * fx.flame) * size, fx.nos, fx.hue, bore);
      if (model.nozzle && (fx.purge || fx.nos)) frost(c, model.nozzle[0], model.nozzle[1] - 8, clock, fx.purge ? 1 : 0.5);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 520 * dt;
        c.strokeStyle = `rgba(255,${180 + (s.life * 140) | 0},90,${Math.min(1, s.life * 2.4)})`;
        c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.028, s.y - s.vy * 0.028); c.stroke();
      }
      K.setSpinBlur(0);
      if (anim && anim.title && anim.t > 0.3) paintCard(c);
      if (blown) wreck(c, model, clock);
      else if (aim) paintAim(c, aim, clock);
    }

    function step(now) {
      raf = 0;
      if (!el || !el.isConnected) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      clock += dt;
      state.running = !blown && rpm > 0;
      // Slow motion at a fixed ratio, so the crank turns in exact proportion to the revs:
      // 1000 rpm is one turn a second on screen.
      const turns = state.running ? rpm / 1000 : 0;
      state.step = turns * 360 * dt;
      state.angle = (state.angle + state.step) % 720000;
      // Belt teeth are followed by eye, so they stop speeding up before they start to strobe.
      state.slow = (state.slow + Math.min(turns, 1.2) * 360 * dt) % 720000;
      state.blur = clamp01((turns - 1.8) / 2.6);
      if (state.running) {
        state.spool += dt * (2 + boost * 1.3);
        state.fan += dt * 11;
      }
      state.throttle += ((state.running ? fx.throttle || 0 : 0) - state.throttle) * Math.min(1, dt * 16);
      soak(dt);
      slosh(dt);
      if (fit()) paintFrame(dt);
      raf = requestAnimationFrame(step);
    }

    return {
      attach(canvasEl, transparent) {
        el = canvasEl; ctx = el.getContext('2d'); sizeKey = ''; layer = null; clear = !!transparent;
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
      },
      detach() { cancelAnimationFrame(raf); raf = 0; el = null; anim = null; aim = null; fx = {}; sparks.length = 0; for (const zone in temps) temps[zone] = peaks[zone] = 20; },
      set(build, isBlown) {
        const sig = JSON.stringify([build.carId, build.engineId, build.parts]);
        blown = !!isBlown;
        if (sig !== signature || !model) { signature = sig; model = makeModel(build); layer = null; }
      },
      // rpm 0 is a stopped engine. `extra`: { throttle, egt (°C), flame, hue, size, nos, purge, knock, temp (°C), lope }.
      run(nextRpm, nextBoost, extra) { rpm = nextRpm; boost = nextBoost || 0; fx = extra || {}; },
      install(id, title, note) { anim = { id, t: 0, title, note }; sparks.length = 0; },
      settle() { anim = null; },
      // Show where `id` goes while it is dragged, on the engine as it would be with it fitted. No id clears it.
      target(id, nextBuild) {
        aim = null;
        if (!id || !model) return;
        let boxes = [];
        if (id !== '*') {
          boxes = boxesFor(makeModel(nextBuild), id);
          if (!boxes.length) boxes = boxesFor(model, id);
        }
        // A swapped engine, or a part with nothing to see, goes on the engine as a whole.
        if (!boxes.length) boxes = [[150, 60, 340, 230]];
        aim = { boxes: boxes.map(roomy), hot: false };
      },
      // Whether a point (the canvas's CSS pixels) is on the target. Lights it up when it is.
      over(px, py) {
        if (!aim || !el) return false;
        const dpr = el.width / el.clientWidth;
        const x = (px * dpr - ox) / scale, y = (py * dpr - oy) / scale;
        aim.hot = aim.boxes.some(([bx, by, bw, bh]) => x >= bx - 14 && x <= bx + bw + 14 && y >= by - 14 && y <= by + bh + 14);
        return aim.hot;
      },
      // Which part is under a tap, in the canvas's own CSS pixels.
      hit(px, py) {
        if (!model || !el) return null;
        const dpr = el.width / el.clientWidth;
        const x = (px * dpr - ox) / scale, y = (py * dpr - oy) / scale;
        for (let i = model.parts.length - 1; i >= 0; i--) {
          const p = model.parts[i];
          if (p.id && p.box && x >= p.box[0] && x <= p.box[0] + p.box[2] && y >= p.box[1] && y <= p.box[1] + p.box[3]) return p.id;
        }
        return null;
      },
      get animating() { return !!anim; },
    };
  }

  // One still frame, for props. `bare` keeps only the long block and what is bolted to it.
  const BARE = ['block', 'crank', 'rods', 'pistons', 'head', 'gasket', 'valves', 'cams', 'manifold', 'blower', 'throttle', 'fuel', 'flywheel'];
  function still(ctx, x, y, w, h, build, bare) {
    const model = makeModel(build);
    // The bare engine fills only the middle of the drawing.
    const view = bare ? [130, 0, 400, 326] : [0, 0, W, H];
    const k = Math.min(w / view[2], h / view[3]);
    const state = { angle: 40, slow: 40, step: 0, blur: 0, spool: 0, running: false, throttle: 0, fan: 0 };
    ctx.save();
    ctx.translate(x + (w - view[2] * k) / 2 - view[0] * k, y + (h - view[3] * k) / 2 - view[1] * k);
    ctx.scale(k, k);
    for (const part of model.parts) {
      if (bare && !BARE.includes(part.id)) continue;
      ctx.save(); part.draw(ctx, state); ctx.restore();
    }
    ctx.restore();
  }

  G.ENGINEVIEW = { create, still, incandescent, CODE: ENGLAYOUTS.CODE };
})(window.G);
