(function (G) {
  'use strict';
  const { Vehicle, shiftPoint, makeSpec, HOT, COOKING } = G.PHYS;
  const DT = 1 / 120;
  const $ = (id) => document.getElementById(id);
  // gas is how far the pedal is down, 0..1; the rest are held or not.
  const input = { gas: 0, brake: false, nos: false, clutch: false };
  // Lanes are numbered from the far side of the road to the near side. `scale` gives a little depth.
  const VIEW = {
    // Every location brings its own lanes (see scenery.js), and the strip its own car size.
    drag: { s: 0.56 },
    road: { s: 0.36 },
  };
  // The cluster sits in the middle, under the road, with a paddle on each side of it. Narrow phones get a
  // smaller one; the highway a smaller one still, so it stays under the nearest lane.
  const dashWidth = (W, drag) => Math.round(drag ? Math.max(294, Math.min(330, W * 0.42)) : Math.max(264, Math.min(280, W * 0.36)));
  // These carry the engine behind the seats, so that is where they smoke from.
  const REAR_ENGINE = ['z06', 'gt3', 'f458', 'aventador', 'chiron'];
  const rand = (a, b) => a + Math.random() * (b - a);
  // The distances a drag run is timed over, however far you choose to go.
  const MARKS = [[201, '1/8 mile'], [402, '1/4 mile'], [804, '1/2 mile'], [1609, '1 mile']];
  const ROLL_ON = 90; // seconds past the line before the run is closed for you
  let R = null;

  // ---------- controls ----------
  function bindControls() {
    const hold = (id, key) => {
      const el = $(id);
      const set = (v) => {
        // Where the revs were as the clutch went in decides how good the shift was.
        if (key === 'clutch' && v && !input.clutch && R) R.clutchRpm = R.me.v.rpm;
        input[key] = v;
        el.classList.toggle('down', v);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        G.AUDIO.unlock();
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
        set(true);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => set(false));
    };
    const { PEDAL, PADDLE, throttle } = G.CONTROLS;
    $('pedal-gas').innerHTML = PEDAL.gas;
    $('pedal-brake').innerHTML = PEDAL.brake;
    $('pedal-clutch').innerHTML = PEDAL.clutch;
    $('btn-up').innerHTML = PADDLE.up;
    $('btn-down').innerHTML = PADDLE.down;
    throttle($('pedal-gas'), (value) => { input.gas = value; });
    hold('pedal-brake', 'brake');
    hold('pedal-clutch', 'clutch');
    hold('btn-nos', 'nos');
    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); G.AUDIO.unlock(); fn(); });
    tap('btn-up', () => shift(1));
    tap('btn-down', () => shift(-1));
    tap('btn-lane-up', () => lane(-1));
    tap('btn-lane-down', () => lane(1));
    tap('btn-box', nextBox);
    tap('btn-quit', quit);
    tap('btn-race', callOut);
    tap('btn-pit', pitStop);
    tap('btn-rev', toggleReverse);
    tap('btn-end', () => { if (R && canEnd()) end('stopped'); });
    tap('btn-done', done);

    // Swipe up or down on the road to change lanes, or tap a filling station to pull in.
    let from = null;
    const scene = $('scene');
    scene.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
    scene.addEventListener('pointerup', (e) => {
      if (!from) return;
      // The stage is turned a quarter when the phone is upright.
      const d = G.UI.rotated ? from.x - e.clientX : e.clientY - from.y;
      if (Math.abs(d) > 24) lane(d > 0 ? 1 : -1);
      // offsetX and offsetY are along the canvas itself, however the stage is turned and scaled.
      else if (R && R.road) G.HIGHWAY.tap(R, (e.offsetX / scene.clientWidth) * R.W, (e.offsetY / scene.clientHeight) * 390);
      from = null;
    });

    const keys = { ArrowUp: 'gas', ArrowDown: 'brake', ' ': 'nos', c: 'clutch' };
    addEventListener('keydown', (e) => {
      if (!R) return;
      if (keys[e.key]) {
        if (e.key === 'c' && !input.clutch) R.clutchRpm = R.me.v.rpm;
        input[keys[e.key]] = keys[e.key] === 'gas' ? 1 : true;
        e.preventDefault();
      }
      if (e.repeat) return;
      if (e.key === 'x') shift(1);
      if (e.key === 'z') shift(-1);
      if (e.key === 'a') lane(-1);
      if (e.key === 's') lane(1);
      if (e.key === 'r') callOut();
      if (e.key === 'p') pitStop();
    });
    addEventListener('keyup', (e) => { if (keys[e.key]) input[keys[e.key]] = keys[e.key] === 'gas' ? 0 : false; });
    addEventListener('blur', release);
  }

  function release() {
    input.gas = 0;
    input.brake = input.nos = input.clutch = false;
    $('pedal-gas').classList.remove('down');
  }

  function syncBox() {
    const manual = R.box === 'clutch';
    $('race').classList.toggle('manual', manual);
    $('btn-box').textContent = G.BENCH.BOX_NAME[R.box];
    $('pedal-clutch').hidden = $('race-lever').hidden = !manual;
    for (const id of ['btn-up', 'btn-down']) {
      $(id).hidden = manual;
      $(id).classList.toggle('dim', R.box === 'auto');
    }
    R.pods = pods();
  }

  // Where the two small dials sit: hard up against the cluster, outside the paddles. Where a gap is too
  // tight for one (a gear lever on a narrow phone) it goes above the lever instead.
  function pods() {
    const { W, dash } = R;
    const manual = R.box === 'clutch', drag = R.mode === 'drag';
    const paddle = manual ? 0 : (drag ? 46 : 41) - 5, y = 388 - (dash * G.GAUGES.ratio) / 2;
    const above = { x: W - 142, y: 256, d: 64 };
    const size = (gap) => Math.min(84, gap - 4);
    const beside = (from, to, right) => {
      const d = size(to - from);
      return d >= 56 ? { x: right ? from + d / 2 + 2 : to - d / 2 - 2, y, d } : above;
    };
    // To the right: up to the gas pedal, or to the lever when there is one.
    const right = beside(W / 2 + dash / 2 + paddle, W - (manual ? 204 : 82), true);
    if (drag) return { boost: right, fuel: null };
    // To the left: from the brake, or from the two pedals of a manual.
    return { boost: beside(manual ? 152 : 108, W / 2 - dash / 2 - paddle, false), fuel: right };
  }

  function nextBox() {
    if (!R || R.phase === 'done') return;
    const boxes = G.BENCH.BOXES, v = R.me.v;
    R.box = R.save.box = boxes[(boxes.indexOf(R.box) + 1) % boxes.length];
    if (R.box === 'clutch') {
      // Staging with a lever starts from neutral.
      if (R.phase === 'stage') v.gear = 0;
    } else {
      v.gear = v.gear || (v.back ? -1 : 1);
      v.stalled = false;
      v.open = true;
    }
    G.AUDIO.sfx.click();
    syncBox();
    if (R.mode === 'drag' && (R.phase === 'stage' || R.phase === 'count')) { R.phase = 'stage'; R.lights = 0; stageHint(); }
  }

  const stageHint = () => message(R.box === 'clutch' ? 'CLUTCH IN · 1ST GEAR · REV · LET IT OUT ON GREEN' : 'HOLD BRAKE · REV WITH GAS · LET GO ON GREEN', 60, 'hint');

  // Close the run from the time slip.
  function done() {
    if (!R) return;
    if (R.phase !== 'done') end('finish');
    R.endT = 0;
  }

  // Leaving costs something during a pink-slip race, a cup or a police chase, so it takes a second tap.
  function quit() {
    if (!R) return;
    // Over the line the race is decided, so leaving costs nothing.
    if (R.me.time !== null) { done(); return; }
    const stake = R.cfg.pinks ? 'FORFEIT YOUR CAR' : R.cfg.cup ? 'DROP OUT OF THE CUP' : R.road && R.road.chase ? 'TAKE THE FINE' : '';
    if (stake && R.phase !== 'done' && !(R.armed > R.t)) {
      R.armed = R.t + 2.5;
      message('TAP ✕ AGAIN TO ' + stake, 2.4, 'bad');
      return;
    }
    finish(true);
  }

  // The lever only goes into gear with the clutch down.
  function pick(gear) {
    if (!R || R.phase === 'done') return false;
    const v = R.me.v, was = v.gear;
    if (gear && !input.clutch) {
      G.AUDIO.sfx.grind();
      message('CLUTCH FIRST', 0.9, 'warn');
      return false;
    }
    if (!v.select(gear)) {
      if (gear === v.gear) return true;
      G.AUDIO.sfx.grind();
      message('STOP FIRST', 0.9, 'warn');
      return false;
    }
    if (gear) G.AUDIO.sfx.shift();
    if (R.phase === 'run' && was > 0 && gear > was) grade(R.clutchRpm - shiftPoint(v.spec, was));
    return true;
  }

  function grade(diff) {
    if (Math.abs(diff) < 280) message('PERFECT SHIFT', 0.8, 'good');
    else message(diff < 0 ? 'EARLY' : 'LATE', 0.8, 'warn');
  }

  function shift(dir) {
    if (!R || R.phase === 'done') return;
    const v = R.me.v;
    if (R.box === 'clutch') { pick(Math.max(v.gear < 0 ? -1 : 0, v.gear + dir)); return; } // keyboard
    // On the highway reverse sits below first.
    if (R.road && (v.gear < 0 ? dir > 0 : dir < 0 && v.gear === 1)) {
      if (v.v <= 0.8) toggleReverse();
      return;
    }
    const rpm = v.rpm, best = shiftPoint(v.spec, v.gear), was = v.gear;
    if (!v.shift(dir)) return;
    G.AUDIO.sfx.shift();
    R.me.flame = 0.14;
    if (dir > 0 && was > 0 && R.phase === 'run' && R.box !== 'auto') grade(rpm - best);
  }

  // Into reverse, or back out of it. The box only takes it with the car stopped.
  function toggleReverse() {
    if (!R || !R.road || R.phase !== 'run' || R.road.pit) return;
    const v = R.me.v;
    if (R.box === 'clutch' && !input.clutch) { G.AUDIO.sfx.grind(); message('CLUTCH FIRST', 0.9, 'warn'); return; }
    if (!v.select(v.gear < 0 ? 1 : -1)) { message('STOP FIRST', 0.9, 'warn'); return; }
    G.AUDIO.sfx.shift();
    message(v.gear < 0 ? 'REVERSE' : 'DRIVE', 0.8, 'warn');
  }

  const parked = () => !!R.road && R.phase === 'run' && R.me.v.v < 0.8 && !R.me.v.blown && !R.road.pit && R.clock > 0.5;
  // An endless run is over when you say so.
  const canEnd = () => parked() && R.mode === 'cruise' && !R.road.chase;

  // A car only moves across while it is rolling, forwards or back.
  const STEER_FROM = 10 / 3.6; // m/s

  function lane(dir) {
    if (!R || R.mode === 'drag' || R.phase !== 'run' || (R.road && R.road.pit) || Math.abs(R.me.v.v) < STEER_FROM) return;
    const was = R.me.lane;
    // Highway lanes are numbered from the near side up, so "up the screen" counts upward.
    R.me.lane = Math.max(0, Math.min(R.view.lanes.length - 1, was - dir));
    if (R.me.lane === G.HIGHWAY.LANES && was !== R.me.lane) message('EMERGENCY LANE', 0.9, 'warn');
  }

  function callOut() {
    if (R && R.road) G.HIGHWAY.challenge(R);
  }

  function pitStop() {
    if (R && R.road) G.HIGHWAY.pit(R);
  }

  // A crash too big to drive away from: the car goes up like a blown engine does.
  function wreck() {
    R.wrecked = true;
    blowUp(R.me);
    end('wreck');
  }

  function message(text, secs, tone) {
    const el = $('race-msg');
    el.textContent = text;
    el.className = tone || '';
    void el.offsetWidth; // restart the pop animation
    el.classList.add('pop');
    R.msgT = secs || 1.2;
  }

  // ---------- setup ----------
  function racer(spec, build, lane) {
    const geo = G.GEO[build.carId];
    return { v: new Vehicle(spec), build, geo, len: geo.L / 100, lane, y: lane, lift: 0, time: null, hit: 0, spin: 0, pitch: 0, prevV: 0, flame: 0, prevGas: 0 };
  }

  function sizeCanvas() {
    const cv = $('scene');
    const res = Math.min(2.6, (window.devicePixelRatio || 1) * G.UI.scale);
    const W = G.UI.width;
    cv.width = Math.round(W * res);
    cv.height = Math.round(390 * res);
    return { res, W };
  }

  // A position between lanes, so lane changes glide.
  const between = (list, at) => {
    const i = Math.max(0, Math.min(list.length - 1, Math.floor(at)));
    const next = list[Math.min(i + 1, list.length - 1)];
    return list[i] + (next - list[i]) * Math.max(0, Math.min(1, at - i));
  };
  const laneY = (at) => between(R.view.lanes, at);
  const laneScale = (at) => between(R.view.scale, at);
  const screenX = (worldX) => R.nose + (worldX - R.me.v.x) * R.ppm;

  function start(cfg) {
    const mine = makeSpec(cfg.build);
    const rivalBuild = cfg.rival ? G.rivalBuild(cfg.rival) : null;
    const rspec = rivalBuild ? makeSpec(rivalBuild) : null;
    const { res, W } = sizeCanvas();
    const drag = cfg.mode === 'drag';
    const scene = G.SCENE.create(cfg.scene, W, res, drag ? 'drag' : 'road');
    const view = Object.assign({}, drag ? VIEW.drag : VIEW.road, scene.layout);
    const dash = dashWidth(W, drag);
    $('race').style.setProperty('--dash', dash + 'px');
    // Narrow phones get slightly smaller cars, so the whole car fits beside the cluster.
    const length = G.GEO[cfg.build.carId].L;
    const front = drag ? W / 2 - dash / 2 + 18 : W / 2 - 60; // as far right as the player's nose may stand
    view.s = Math.min(view.s, (drag ? front - 10 : W / 2 - 112) / length);
    R = {
      mode: cfg.mode, meters: cfg.meters, cfg, save: cfg.save, box: cfg.save.box, crackle: new G.PHYS.Crackle(), armed: 0, clutchRpm: 0,
      view, res, W, scene, dash, ppm: view.s * 100,
      base: view.s, zoom: 1, cam: 0, camX: 0, noseBase: 0,
      // Screen position of the player's nose.
      nose: Math.min(front, length * view.s + (drag ? 72 : 92)),
      phase: drag ? 'stage' : 'count', t: 0, count: 0, clock: 0, msgT: 0, shake: 0, flash: 0,
      reaction: null, foul: false, lights: 0, heat: 0, blownAt: 0, plume: 0, failing: false,
      me: racer(mine, cfg.build, drag ? 1 : 2),
      them: rspec ? racer(rspec, rivalBuild, drag ? 0 : 3) : null,
      road: null, fx: G.FX.create(), skids: [], oil: [], siren: null, offered: '', stop: '', wrecked: false,
      cuts: 0, combo: 0, bonus: 0, escapes: 0, duelsWon: 0, last: performance.now(), acc: 0,
      top: 0, sprint: null, sprintAt: cfg.save.units === 'mph' ? 96.56 : 100, marks: {}, won: false, cells: null,
      laneY, laneScale, screenX,
    };
    R.noseBase = R.nose;
    if (R.them) {
      R.them.delay = cfg.rival.react * (0.85 + Math.random() * 0.3);
      // A tournament driver never fluffs a shift.
      R.them.pro = !!cfg.rival.pro;
      R.them.jitter = R.them.pro ? 0 : (Math.random() - 0.5) * 300;
    }
    if (!drag) {
      G.HIGHWAY.setup(R, { message, end, wreck });
      R.me.v.rolling(cfg.mode === 'cruise' ? 25 : 22);
      if (R.them) R.them.v.rolling(22);
    } else if (cfg.save.box === 'clutch') R.me.v.gear = 0; // you pick first yourself
    R.me.prevV = R.me.v.v;
    if (R.them) R.them.prevV = R.them.v.v;
    R.sound = G.AUDIO.createEngine(mine.eng, mine.sound);
    // The rival is only an exhaust note: no turbo or gear noise to muddy yours.
    R.rsound = rspec ? G.AUDIO.createEngine(rspec.eng, Object.assign({}, rspec.sound, { kind: 'na', whine: false, lope: 0 })) : null;
    release();
    $('race').classList.toggle('lanes', !drag);
    $('btn-nos').hidden = !mine.nosHp;
    $('btn-race').hidden = true;
    $('btn-pit').hidden = true;
    $('stop-bar').hidden = true;
    R.bar = '';
    $('slip').hidden = true;
    $('race').classList.remove('slipped');
    $('race-lever').innerHTML = '<div></div>';
    R.lever = G.CONTROLS.shifter($('race-lever').firstChild, mine.gears.length, pick, !drag);
    syncBox();
    if (drag) stageHint();
    else message('SWIPE OR TAP ARROWS TO CHANGE LANE', 60, 'hint');
    requestAnimationFrame(frame);
  }

  // ---------- simulation ----------
  // A tournament driver presses the nitrous a second after leaving, everyone else when they get round to it.
  const rivalNos = (them, clock) => clock > (them.pro ? them.delay + 1 : 1.5);

  function rivalInput(them) {
    const v = them.v;
    // On the line a tournament driver holds the revs the car launches best from.
    const hold = them.pro && (v.rpm < v.spec.tune.launch ? 1 : 0.2);
    if (R.phase !== 'run') return { gas: hold || 0.5, held: R.mode === 'drag' };
    if (R.clock < them.delay) return { gas: hold || 0.6, held: R.mode === 'drag' };
    // Over the line, the rival lifts.
    if (them.time !== null) { if (R.mode === 'highway') G.HIGHWAY.dodge(R, them); return { gas: 0 }; }
    // The limiter holds revs just under its setting, so a late shift point has to stay below that or it never comes.
    const late = Math.min(shiftPoint(v.spec, v.gear) + them.jitter, v.spec.revLimit - 200);
    if (v.shiftT <= 0 && !v.slipping && v.rpm >= late) { v.shift(1); them.flame = 0.12; }
    if (R.mode === 'highway') G.HIGHWAY.dodge(R, them);
    return { gas: 1, nos: rivalNos(them, R.clock) };
  }

  function playerInput() {
    const v = R.me.v, road = R.road;
    // At the pumps the car drives itself; with a dry tank the pedal does nothing.
    if (road && road.pit) return { gas: road.pit.phase === 'out' ? 0.4 : 0 };
    if (road && road.dry) return { gas: 0, brake: input.brake };
    const gas = input.gas;
    if (R.box === 'clutch') return { gas: R.mode !== 'drag' && R.phase === 'count' ? 0.45 : gas, brake: input.brake, nos: input.nos, manual: true, clutch: input.clutch };
    if (R.mode === 'drag' && (R.phase === 'stage' || R.phase === 'count')) return { gas, held: true };
    if (R.mode === 'drag' && R.phase === 'run' && R.reaction === null) return { gas, held: true };
    if (R.phase === 'count') return { gas: 0.45 };
    if (R.box === 'auto' && v.gear > 0 && v.shiftT <= 0 && !v.slipping) {
      if (v.rpm >= shiftPoint(v.spec, v.gear) && gas) { if (v.shift(1)) { G.AUDIO.sfx.shift(); R.me.flame = 0.12; } }
      else if (v.gear > 1 && v.rpm < Math.max(2200, v.spec.tqRpm * 0.55)) v.shift(-1);
    }
    return { gas, brake: input.brake, nos: input.nos };
  }

  // Holding the car on the line: the brake, or with a clutch pedal, the clutch in first.
  const holding = () => (R.box === 'clutch' ? input.clutch || !R.me.v.gear : input.brake);

  function step() {
    const me = R.me, them = R.them;
    R.t += DT;
    if (R.phase === 'stage') {
      const ready = R.box === 'clutch' ? input.clutch && me.v.gear === 1 : input.brake;
      if (ready) { R.phase = 'count'; R.count = 0; message('STAGED', 1, 'warn'); }
    } else if (R.phase === 'count') {
      const before = Math.floor(R.count / 0.55);
      R.count += DT;
      const now = Math.floor(R.count / 0.55);
      if (R.mode === 'drag' && !holding()) {
        R.foul = true;
        G.AUDIO.sfx.foul();
        end('foul');
        return;
      }
      if (now !== before) {
        if (now <= 3) { R.lights = now; G.AUDIO.sfx.beep(); if (R.mode !== 'drag') message(String(4 - now), 0.6); }
        else { R.lights = 4; R.phase = 'run'; R.clock = 0; G.AUDIO.sfx.go(); message('GO!', 0.8, 'good'); }
      }
    } else if (R.phase === 'run') {
      R.clock += DT;
      const launched = R.box === 'clutch' ? !input.clutch && me.v.gear > 0 : !input.brake;
      if (R.mode === 'drag' && R.reaction === null && launched) R.reaction = R.clock;
      else if (R.mode !== 'drag') R.reaction = 0;
    }

    const wasBlown = me.v.blown, wasStalled = me.v.stalled;
    me.v.step(DT, playerInput());
    // The road starts where the run did: there is no backing up past it.
    if (me.v.x < 0) { me.v.x = 0; me.v.v = 0; }
    if (me.v.stalled && !wasStalled) { G.AUDIO.sfx.stall(); message('STALLED · HOLD THE CLUTCH', 2, 'bad'); }
    if (me.v.overRev) message('OVER-REV!', 0.8, 'bad');
    const heat = me.v.temp > COOKING ? 2 : me.v.temp > HOT ? 1 : 0;
    if (heat > R.heat) { R.heat = heat; message(heat === 2 ? 'OVERHEATING · LIFT OFF' : 'ENGINE RUNNING HOT', 2, heat === 2 ? 'bad' : 'warn'); }
    if (me.v.blown && !wasBlown) { G.AUDIO.sfx.boom(); blowUp(me); message('ENGINE BLOWN', 3.5, 'bad'); }
    else if (!R.failing && me.v.stress > 0.95) { R.failing = true; message('ENGINE FAILING · LIFT OFF', 2.2, 'bad'); }
    if (them) them.v.step(DT, rivalInput(them));

    if (R.road) {
      G.HIGHWAY.step(R, DT);
      if (R.phase === 'done') return;
    }
    if (R.phase !== 'run') return;
    if (R.meters) {
      if (them && them.time === null && them.v.x >= R.meters) them.time = R.clock;
      if (me.time === null && me.v.x >= R.meters) crossLine();
      timing();
      if (me.time !== null) {
        // Past the line the run lasts as long as you keep driving it.
        const since = R.clock - me.time;
        if ((since > 1.5 && me.v.v < 4 && !input.gas && !me.v.blown) || since > ROLL_ON) { end('finish'); return; }
      // Beaten is not the same as stopped: while you are still rolling you get to finish and see your times.
      } else if ((them && them.time !== null && R.clock - them.time > 6 && me.v.v < 3) || R.clock > 150) { end('dnf'); return; }
    } else {
      timing();
      if (R.road && R.road.dry && me.v.v < 3 && !R.road.pit) { end('empty'); return; }
    }
    if (me.v.blown && R.t - R.blownAt > 4.5) end('blown');
  }

  // Speeds and times for the slip, taken for as long as the car is being driven.
  function timing() {
    const v = R.me.v, kmh = v.v * 3.6;
    R.top = Math.max(R.top, kmh);
    if (R.mode !== 'drag' || R.reaction === null) return;
    const et = R.clock - R.reaction;
    if (R.sprint === null && kmh >= R.sprintAt) R.sprint = et;
    for (const [m] of MARKS) if (!R.marks[m] && v.x >= m) R.marks[m] = { et, kmh };
  }

  // The result is settled here; the car carries on.
  function crossLine() {
    const me = R.me, them = R.them;
    me.time = R.clock;
    me.trap = me.v.v * 3.6;
    R.won = !!them && (them.time === null || me.time < them.time);
    message(them ? (R.won ? 'YOU WIN' : 'YOU LOSE') : 'FINISH', 2.2, R.won || !them ? 'good' : 'bad');
    openSlip();
  }

  // ---------- the time slip ----------
  const speedShort = (kmh) => (R.save.units === 'mph' ? Math.round(kmh / 1.609) + ' mph' : Math.round(kmh) + ' km/h');

  function openSlip() {
    const rows = R.mode === 'drag'
      ? [['rt', 'Reaction'], ['sprint', R.save.units === 'mph' ? '0–60 mph' : '0–100 km/h'], ...MARKS, ['top', 'Top speed'], R.them ? ['margin', 'Margin'] : ['dist', 'Distance']]
      : [['time', 'Time'], ['top', 'Top speed'], ['dist', 'Distance'], ['margin', 'Margin']].filter(([k]) => R.them || k !== 'margin');
    $('slip-grid').innerHTML = rows.map(([key, label]) => `<div><small>${label}</small><b data-k="${key}">–</b><em data-s="${key}"></em></div>`).join('');
    R.cells = [...$('slip-grid').querySelectorAll('b')].map((b) => ({ key: b.dataset.k, b, em: b.nextElementSibling, text: '' }));
    $('slip').hidden = false;
    $('race').classList.add('slipped');
    fillSlip();
  }

  function slipValue(key) {
    const me = R.me, them = R.them;
    if (key === 'rt') return [R.reaction === null ? '–' : R.reaction.toFixed(3) + 's'];
    if (key === 'sprint') return [R.sprint === null ? '…' : R.sprint.toFixed(2) + 's'];
    if (key === 'top') return [speedShort(R.top)];
    if (key === 'time') return [me.time.toFixed(2) + 's'];
    if (key === 'dist') return [(me.v.x / 1000).toFixed(2) + ' km'];
    if (key === 'margin') {
      if (them.time === null) return ['…', 'rival still running'];
      const gap = them.time - me.time;
      return [(gap > 0 ? '+' : '−') + Math.abs(gap).toFixed(2) + 's', gap > 0 ? 'you won by' : 'you lost by'];
    }
    const mark = R.marks[key];
    return mark ? [mark.et.toFixed(2) + 's', 'at ' + speedShort(mark.kmh)] : ['…', 'keep going'];
  }

  // Only the cells that changed are written.
  function fillSlip() {
    for (const cell of R.cells) {
      const [value, sub] = slipValue(cell.key);
      const text = value + '|' + (sub || '');
      if (text === cell.text) continue;
      cell.text = text;
      cell.b.textContent = value;
      cell.em.textContent = sub || '';
    }
  }

  // Run the rival to the line so both times are known.
  function settleRival() {
    const t = R.them;
    if (!t || t.time !== null || !R.meters) return;
    let clock = R.clock;
    const ghost = new Vehicle(t.v.spec);
    Object.assign(ghost, t.v);
    while (ghost.x < R.meters && clock < 200) {
      if (ghost.shiftT <= 0 && !ghost.slipping && ghost.rpm >= shiftPoint(ghost.spec, ghost.gear)) ghost.shift(1);
      ghost.step(DT, { gas: clock < t.delay ? 0 : 1, held: clock < t.delay, nos: rivalNos(t, clock) });
      clock += DT;
    }
    t.time = clock;
  }

  function end(reason) {
    if (!R || R.phase === 'done') return;
    R.phase = 'done';
    const me = R.me, them = R.them, road = R.road;
    // Over the line, nothing that happens next changes the result.
    const finished = me.time !== null;
    if (finished && reason !== 'blown') reason = 'finish';
    R.endReason = reason;
    settleRival();
    // Walking away from a street race, however it happens, loses the stake.
    if (road && road.duel && road.duel.go) R.bonus -= road.tuner.wager;
    const chase = road && road.chase;
    const res = {
      mode: R.mode, meters: R.meters, rival: R.cfg.rival, reason: finished ? 'finish' : reason,
      top: R.top, sprint: R.sprint, marks: R.marks,
      time: me.time, reaction: R.reaction, trap: me.trap, rivalTime: them ? them.time : null,
      blown: me.v.blown, foul: R.foul, distance: me.v.x, bonus: R.bonus, cuts: R.cuts, traffic: R.save.traffic,
      escapes: R.escapes, duelsWon: R.duelsWon, fuel: road ? road.spent : 0,
      fine: chase && (reason === 'busted' || reason === 'quit') ? 800 * chase.level : 0,
    };
    res.win = finished && R.won;
    const text = { foul: 'RED LIGHT!', blown: 'ENGINE BLOWN', wreck: 'WRECKED', busted: 'BUSTED', empty: 'OUT OF FUEL' }[reason] || (res.win ? 'YOU WIN' : them ? 'YOU LOSE' : 'FINISH');
    // The verdict was already given at the line.
    if (!finished || reason === 'blown') message(text, 3, res.win || (!them && reason === 'finish') ? 'good' : 'bad');
    R.result = res;
    R.endT = reason === 'quit' ? 0 : reason === 'busted' || reason === 'blown' || reason === 'wreck' ? 2.6 : finished ? 0.35 : 1.6;
  }

  function finish(quit) {
    if (!R) return;
    if (quit && R.phase !== 'done') end('quit');
    R.endT = 0;
  }

  function teardown() {
    const r = R;
    R = null;
    for (const s of [r.sound, r.rsound, r.siren]) if (s) s.stop();
    document.querySelectorAll('#race .down').forEach((e) => e.classList.remove('down'));
    $('btn-race').hidden = true;
    $('btn-pit').hidden = true;
    $('stop-bar').hidden = true;
    $('slip').hidden = true;
    $('race').classList.remove('slipped');
    r.cfg.onFinish(r.result);
  }

  // ---------- the engine going wrong ----------
  // World position of the top of the engine bay.
  function engineAt(r) {
    const geo = r.geo, k = laneScale(r.y), rear = REAR_ENGINE.includes(r.build.carId);
    return { x: r.v.x - (geo.L * (rear ? 0.8 : 0.15) * k) / 100, y: laneY(r.y) - (rear ? geo.deck : geo.hood)[1] * R.view.s * k };
  }

  // The cloud leaves the car a few metres a second, so it stays in the picture and builds up.
  const billow = (at, speed, tone, size, life, alpha) => R.fx.smoke(at.x + rand(-0.35, 0.35), at.y + rand(-6, 6), {
    tone, from: rand(8, 15), to: size, life, alpha, vx: speed + rand(-6, 2), wind: Math.max(0, speed - rand(5, 17)), vy: rand(-135, -30), drag: 1.8,
  });

  function blowUp(r) {
    const at = engineAt(r), v = r.v.v;
    R.blownAt = R.t;
    R.shake = 1.4;
    R.flash = 1;
    R.fx.flash(at.x, at.y, 96);
    R.fx.sparks(at.x, at.y, 60, 1.4);
    R.fx.debris(at.x, at.y, 26, laneY(r.y), v * 0.6);
    for (let i = 0; i < 18; i++) R.fx.fire(at.x, at.y, { vx: v * 0.6, size: 22 });
    for (let i = 0; i < 46; i++) billow(at, v, i % 4 === 0 ? 'black' : i % 2 ? 'grey' : 'white', rand(52, 108), rand(1.8, 3.4), 0.9);
  }

  // Oil smoke and steam, pouring out for as long as the car is in view.
  function burning(r, dt) {
    const since = R.t - R.blownAt, at = engineAt(r);
    R.plume += dt * (since < 3.2 ? 46 : 28);
    for (; R.plume >= 1; R.plume--) {
      const roll = Math.random();
      billow(at, r.v.v, roll < 0.42 ? 'white' : roll < 0.74 ? 'grey' : 'black', rand(44, 100), rand(1.6, 3.2), 0.82);
      // Some of it spills out from underneath and rolls along the road behind.
      if (roll < 0.2) R.fx.smoke(at.x - rand(1, 3), laneY(r.y) - 4, { tone: 'grey', from: 10, to: rand(30, 58), life: rand(1.2, 2.2), alpha: 0.55, vx: r.v.v * 0.8, wind: r.v.v * 0.6, vy: rand(-14, 0) });
    }
    if (since < 2.8 && Math.random() < dt * 26) R.fx.fire(at.x, at.y, { vx: r.v.v * 0.9, size: 16 - since * 3 });
    if (Math.random() < dt * 5) R.fx.sparks(at.x, at.y + 14, 3, 0.7);
    const last = R.oil[R.oil.length - 1];
    if (r.v.v > 1 && (!last || at.x - last.x > 0.45)) {
      R.oil.push({ x: at.x, y: laneY(r.y) - 1.5, w: rand(0.3, 0.8) });
      if (R.oil.length > 80) R.oil.shift();
    }
  }

  // Steam when it boils and a thin smoke as the internals start to go: the warning before the bang.
  function ailing(r, dt) {
    const wear = r.v.stress / 1.5, over = r.v.temp - HOT;
    if (wear <= 0.2 && over <= 0) return;
    const at = engineAt(r), v = r.v.v;
    if (over > 0 && Math.random() < dt * Math.min(30, 3 + over * 1.8)) billow(at, v, 'white', 18 + over, rand(0.8, 1.5), 0.55);
    if (wear > 0.2 && Math.random() < dt * wear * 30) billow(at, v, wear > 0.65 ? 'black' : 'grey', 16 + wear * 44, rand(0.8, 1.8), 0.3 + wear * 0.45);
    if (wear > 0.65 && input.gas && Math.random() < dt * 1.5) {
      G.AUDIO.sfx.backfire();
      R.fx.sparks(at.x, at.y, 10, 0.8);
      R.shake = Math.max(R.shake, 0.2);
    }
  }

  // ---------- effects ----------
  // The rearmost mouth, as a distance along the road and a height on screen.
  const tailpipe = (r) => {
    const sc = R.view.s * laneScale(r.y);
    const [m] = G.RENDER.exhaust(r.build, { x: 0, ground: laneY(r.y) - (r.lift || 0), s: sc, pitch: r.pitch });
    return { x: r.v.x - (r.geo.L * sc - m.x) / R.ppm, y: m.y };
  };

  // A bang throws sparks, lights the road and kicks the camera.
  function backfire(r, size) {
    r.flame = Math.max(r.flame, size === 2 ? 0.18 : 0.1);
    r.hue = G.FX.pick(r.v.spec.pop.hue);
    const at = tailpipe(r);
    R.fx.sparks(at.x, at.y, size === 2 ? 9 : 3, -0.7);
    R.shake = Math.max(R.shake, size === 2 ? 0.16 : 0.07);
    if (size === 2) R.fx.smoke(at.x - 0.4, at.y, { tone: 'grey', from: 4, to: rand(14, 24), life: 0.7, alpha: 0.45, vx: r.v.v * 0.3, vy: -16 });
  }

  function animate(r, dt, isPlayer) {
    const v = r.v, y = laneY(r.y);
    r.spin += Math.min((v.v + v.spin / 260) / 0.32, 38) * dt;
    const accel = (v.v - r.prevV) / Math.max(dt, 1e-3);
    r.prevV = v.v;
    const target = Math.max(-0.014, Math.min(0.02, accel * 0.0021));
    r.pitch += (target - r.pitch) * Math.min(1, dt * 9);
    r.flame = Math.max(0, r.flame - dt);
    const gas = isPlayer ? input.gas : R.phase === 'run' ? 1 : 0;
    // The player's flames follow the pops; rivals just spit one on a lift.
    if (!isPlayer && r.prevGas && !gas && v.rpm > 4500 && (r.build.parts.exhaust || 0) >= 2) backfire(r, 2);
    r.prevGas = gas;

    const s = G.RENDER.shape(r.geo);
    const wheelX = v.x - ((r.geo.L - (v.spec.drive === 'FWD' ? s.front : s.rear)) * laneScale(r.y)) / 100;
    if (v.spin > 500 && v.v > 0.1 && R.phase === 'run') {
      if (Math.random() < dt * 55) R.fx.smoke(wheelX - 0.2, y - 6, { tone: 'white', from: 6, to: rand(26, 46), life: rand(0.8, 1.5), vx: v.v * 0.25, vy: rand(-30, -6), alpha: 0.72 });
      const last = R.skids[R.skids.length - 1];
      if (last && last.who === r && wheelX - last.x1 < 1.5) last.x1 = wheelX;
      else R.skids.push({ who: r, x0: wheelX, x1: wheelX, y });
      if (R.skids.length > 40) R.skids.shift();
    }
    if (v.blown || (isPlayer && R.wrecked)) burning(r, dt);
    else ailing(r, dt);
    // A car that has been knocked about smokes a little from the nose.
    if (isPlayer && R.road && R.road.damage > 0.45 && !v.blown && !R.wrecked && Math.random() < dt * R.road.damage * 14) billow(engineAt(r), v.v, 'grey', 14 + R.road.damage * 18, rand(0.6, 1.3), 0.4);
  }

  // `pose` is what the car was just drawn with. Every pipe fires at once.
  function flames(ctx, r, pose) {
    const nos = r.v.nosOn;
    const size = nos ? 1 : r.v.spec.pop.size;
    if ((!nos && r.flame <= 0) || !size) return;
    const mouths = G.RENDER.exhaust(r.build, pose);
    const big = nos || r.flame > 0.11, sc = pose.s;
    const len = sc * size * (nos ? 130 : big ? 165 : 95);
    const h = sc * size * (nos ? 13 : big ? 19 : 12) * (mouths.length > 1 ? 0.8 : 1);
    const hue = r.hue || G.FX.pick(r.v.spec.pop.hue);
    const alpha = ctx.globalAlpha;
    // Four jets laid over each other would burn out to white.
    ctx.globalAlpha = alpha * (mouths.length > 2 ? 0.65 : 1);
    mouths.forEach((m, i) => G.FX.flame(ctx, m.x, m.y, m.angle, len, h, nos, hue, m.r, i === 0));
    ctx.globalAlpha = alpha;
    G.FX.light(ctx, mouths[0].x - len * 0.35, pose.ground + 1, len * 0.9, 11, nos ? '80,120,255' : G.FX.HUES[hue].halo, big ? 0.55 : 0.35);
  }

  // Smoke hanging over everything once the engine has gone.
  function haze(ctx) {
    const { W, view } = R, k = Math.min(1, (R.t - R.blownAt) / 2);
    const cx = screenX(engineAt(R.me).x), cy = laneY(R.me.y) - 70;
    ctx.fillStyle = `rgba(70,68,76,${0.24 * k})`;
    ctx.fillRect(-20, -20, W + 40, 430);
    ctx.fillStyle = G.RENDER.radial(ctx, cx, cy, 20, 380, [[0, `rgba(150,148,156,${0.4 * k})`], [1, 'rgba(120,118,126,0)']]);
    ctx.fillRect(-20, -20, W + 40, 430);
    for (let i = 0; i < 16; i++) {
      const span = W + 360, x = span - ((R.t * (30 + (i % 4) * 22) + i * 191) % span) - 180;
      const r = 84 + ((i * 37) % 76), y = view.top - 80 + ((i * 71) % 260);
      ctx.globalAlpha = 0.4 * k;
      ctx.drawImage(G.FX.cloudOf(i % 3 ? 'grey' : 'white', i), x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- drawing ----------
  function draw(dt) {
    const cv = $('scene'), ctx = cv.getContext('2d');
    const { res, W, view, scene, me, them } = R;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.save();
    if (R.shake > 0) ctx.translate((Math.random() - 0.5) * 9 * R.shake, (Math.random() - 0.5) * 9 * R.shake);
    // On the highway the view pulls back as you speed up, so there is more road to react to.
    if (R.road) {
      const fast = Math.max(0, Math.min(1, (me.v.v - 18) / 42));
      R.zoom += (1 - 0.36 * fast - R.zoom) * Math.min(1, dt * 1.4);
      view.s = R.base * R.zoom;
      R.ppm = view.s * 100;
      // The car slides left as it shrinks, keeping as much road ahead as possible.
      // With the police on you the camera drops back, to show them coming.
      // In reverse the car crosses to the right, so you can see what is behind you.
      const room = me.v.gear < 0 ? W - 98 : Math.min(R.noseBase, me.len * R.ppm + 92) + (R.road.chase || R.endReason === 'busted' ? 120 : 0);
      R.nose += (room - R.nose) * Math.min(1, dt * 1.8);
    }
    // The scenery scrolls by distance covered, so a changing zoom never makes it jump.
    R.cam += (me.v.x - R.camX) * R.ppm;
    R.camX = me.v.x;
    scene.draw(ctx, R.cam, R);

    // Finish and start lines.
    if (R.meters && !scene.lines) {
      const sx = screenX(R.meters);
      if (sx > -20 && sx < W + 20)
        for (let y = view.top + 2, row = 0; y < view.bottom - 3; y += 8, row++)
          for (let k = 0; k < 2; k++) {
            ctx.fillStyle = (row + k) % 2 ? '#0c0d12' : '#f2f4fa';
            ctx.fillRect(sx + k * 8, y, 8, 8);
          }
    }
    if (R.mode === 'drag' && !scene.lines) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(screenX(0) + 2, view.top + 2, 3, view.bottom - view.top - 5); }

    ctx.fillStyle = 'rgba(0,0,0,.42)';
    for (const k of R.skids) {
      const a = screenX(k.x0) - 4, b = screenX(k.x1) + 4;
      if (b > 0 && a < W) ctx.fillRect(a, k.y - 3, b - a, 3.5);
    }
    ctx.fillStyle = 'rgba(4,3,6,.72)';
    for (const o of R.oil) {
      const x = screenX(o.x);
      if (x < -40 || x > W + 40) continue;
      ctx.beginPath(); ctx.ellipse(x, o.y, o.w * R.ppm * 0.6, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }

    const list = [];
    if (R.road) G.HIGHWAY.roadside(R, ctx);
    const addRacer = (r, isPlayer) => {
      r.y += (r.lane - r.y) * Math.min(1, dt * (isPlayer ? 11 : 8));
      // `lift` takes the car off the road and up onto a forecourt.
      const y = laneY(r.y) - (r.lift || 0), sc = view.s * laneScale(r.y);
      animate(r, dt, isPlayer);
      list.push({ y: y + (isPlayer ? 0.5 : 0), paint: () => {
        const x = screenX(r.v.x) - r.geo.L * sc;
        if (x > W + 40 || x + r.geo.L * sc < -40) return;
        const spin = r.v.spin > 500 ? r.spin * 1.7 : r.spin;
        if (R.road && !isPlayer) ctx.globalAlpha = G.HIGHWAY.veil(r, y, x, x + r.geo.L * sc, mine);
        const pose = r.pose = { x, ground: y, s: sc, spin, speed: Math.max(r.v.v, r.v.spin / 120), pitch: r.pitch, brake: isPlayer && input.brake, night: scene.night, driver: isPlayer };
        if (scene.reflect && !r.lift) G.RENDER.grounding(ctx, r.build, pose, scene);
        G.RENDER.drawCar(ctx, r.build, pose);
        flames(ctx, r, pose);
        ctx.globalAlpha = 1;
      } });
    };
    // Where your car is on screen, so nothing nearer can hide it.
    const mine = { y: laneY(me.y), left: screenX(me.v.x) - me.geo.L * view.s * laneScale(me.y), right: screenX(me.v.x) };
    if (them) addRacer(them, false);
    addRacer(me, true);
    if (R.road) list.push(...G.HIGHWAY.entries(R, ctx, scene.night, mine));
    list.sort((a, b) => a.y - b.y).forEach((o) => o.paint());
    if (R.road) { G.HIGHWAY.hose(R, ctx); G.HIGHWAY.tags(R, ctx); }

    R.fx.step(dt);
    R.fx.draw(ctx, screenX, W);

    // Speed streaks.
    const fast = Math.min(1, Math.max(0, (me.v.v - 38) / 45));
    if (fast > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.16 * fast})`;
      for (let i = 0; i < 16; i++) {
        const x = W - ((R.t * (1500 + i * 90) + i * 397) % (W + 300));
        ctx.fillRect(x, 70 + ((i * 83) % 300), 60 + fast * 90, 1.2);
      }
    }
    if (R.road) G.HIGHWAY.overlay(R, ctx);
    if (R.blownAt) haze(ctx);
    if (R.flash > 0) {
      ctx.fillStyle = `rgba(255,190,90,${R.flash * 0.6})`;
      ctx.fillRect(-20, -20, W + 40, 430);
    }
    ctx.restore();
    drawHud(ctx);
  }

  const pill = (ctx, x, y, w, h, r, fill, line) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fill();
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke(); }
  };

  function drawTree(ctx, cx) {
    const top = 56;
    pill(ctx, cx - 24, top, 48, 92, 10, 'rgba(8,10,18,.92)', 'rgba(255,255,255,.18)');
    const lamp = (x, y, on, color) => {
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = on ? color : 'rgba(255,255,255,.09)';
      ctx.shadowColor = color; ctx.shadowBlur = on ? 16 * R.res : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
    };
    for (const side of [-10, 10]) {
      for (let i = 0; i < 3; i++) lamp(cx + side, top + 15 + i * 19, R.lights > i && R.lights < 4, '#ffb020');
      lamp(cx + side, top + 76, R.lights === 4, '#2ee67a');
    }
  }

  function drawProgress(ctx, cx) {
    const x0 = cx - 170, span = 340;
    pill(ctx, x0 - 9, 9, span + 34, 14, 7, 'rgba(7,9,16,.72)', 'rgba(255,255,255,.14)');
    pill(ctx, x0, 14, span, 4, 2, 'rgba(255,255,255,.18)');
    pill(ctx, x0, 14, Math.max(2, span * Math.min(1, R.me.v.x / R.meters)), 4, 2, '#ff2e45');
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = (i + Math.floor(i / 2)) % 2 ? '#fff' : '#3a3f4e';
      ctx.fillRect(x0 + span + 7 + (i % 2) * 5, 9.5 + Math.floor(i / 2) * 4.3, 5, 4.3);
    }
    const mark = (x, color, r) => {
      ctx.beginPath(); ctx.arc(x0 + span * Math.min(1, x / R.meters), 16, r, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    };
    if (R.them) mark(R.them.v.x, '#ffb020', 4.5);
    mark(R.me.v.x, '#ff2e45', 5.5);
  }

  const dollars = (n) => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US');

  function drawHud(ctx) {
    const { W, me, them } = R;
    const v = me.v, s = v.spec;
    const mph = R.save.units === 'mph';
    const cx = W / 2;

    ctx.textBaseline = 'alphabetic';
    const timed = me.time === null; // the slip takes over once you are over the line
    if (R.meters && timed) drawProgress(ctx, cx);
    // Before the road's own readouts: the pump picture slides over the dials while it is up.
    const boost = R.pods.boost;
    G.GAUGES.small(ctx, 'boost', boost.x, boost.y, boost.d, v.boost);
    if (R.road) G.HIGHWAY.hud(R, ctx);

    ctx.textAlign = 'center';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.85)';
    ctx.shadowBlur = 6 * R.res;
    ctx.fillStyle = '#fff';
    ctx.font = '800 24px "Saira Condensed", sans-serif';
    if (R.mode === 'cruise') {
      const pay = Math.round(R.bonus);
      ctx.fillText((v.x / 1000).toFixed(2) + ' KM', cx - 58, 32);
      ctx.fillStyle = pay < 0 ? '#ff5a68' : '#2ee6a0';
      ctx.fillText(dollars(pay), cx + 58, 32);
    } else if (timed) ctx.fillText(R.clock.toFixed(2), cx, 47);
    ctx.restore();

    // Where the picture has its own starting lights, those are the ones that run the count.
    if (R.mode === 'drag' && !R.scene.tree && R.phase !== 'done' && R.clock < 1.4) drawTree(ctx, cx);

    if (them) {
      const gap = them.v.x - v.x;
      const ahead = screenX(them.v.x) - them.geo.L * R.view.s > W - 20, behind = screenX(them.v.x) < 10;
      if (ahead || behind) {
        const x = ahead ? W - 106 : R.mode === 'drag' ? 8 : 86;
        const y = R.mode === 'drag' ? 168 : 112;
        pill(ctx, x, y, 98, 22, 11, 'rgba(7,9,16,.82)', '#ffb020');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb020'; ctx.font = '700 13px "Saira Condensed", sans-serif';
        ctx.fillText((ahead ? 'RIVAL +' : 'RIVAL −') + Math.abs(gap).toFixed(0) + ' m', x + 49, y + 16);
      }
    }

    const sp = shiftPoint(s, Math.max(1, v.gear));
    const last = v.gear >= s.gears.length;
    const dash = R.dash;
    G.GAUGES.draw(ctx, cx - dash / 2, 388 - dash * G.GAUGES.ratio, dash, {
      style: R.save.dash, mph, rpm: v.rpm,
      max: Math.ceil((Math.max(s.revLimit, s.safeRedline) + 500) / 1000) * 1000,
      red: Math.round((Math.min(s.safeRedline, s.revLimit) - 300) / 100) * 100,
      speed: Math.abs(v.v) * (mph ? 2.237 : 3.6), gear: v.gear < 0 ? 'R' : v.gear || 'N', temp: v.temp,
      lights: last ? 0 : Math.max(0, Math.min(1, (v.rpm - (sp - 2000)) / 1900)),
      flash: (!last && v.gear > 0 && v.rpm >= sp - 80 && R.box !== 'auto') || v.limiter,
      damage: s.load > 1 || v.stress > 0.02 ? v.stress / 1.5 : null, time: R.t,
    });
    $('btn-nos').style.setProperty('--fill', (s.nosTime ? v.nos / s.nosTime : 0) * 360 + 'deg');
    $('btn-nos').classList.toggle('empty', v.nos <= 0);
  }

  // The siren follows the nearest police car; the call-out button follows the nearest racer.
  function highwayExtras() {
    const heard = R.endReason === 'busted' ? { level: 1, yelp: false } : R.phase === 'done' ? null : G.HIGHWAY.siren(R);
    if (heard && !R.siren) R.siren = G.AUDIO.createSiren();
    if (R.siren) R.siren.set(heard ? heard.level : 0, !!(heard && heard.yelp));
    const away = G.HIGHWAY.pitOffer(R);
    const stop = away === null ? '' : `PIT STOP · ${Math.round(away / 10) * 10} m`;
    if (stop !== R.stop) {
      R.stop = stop;
      $('btn-pit').textContent = stop;
      $('btn-pit').hidden = !stop;
    }
    // Stopped: back up, or call it a night.
    const still = parked();
    const bar = still ? (R.me.v.gear < 0 ? 'D' : 'R') + (canEnd() ? '+' : '') : '';
    if (bar !== R.bar) {
      R.bar = bar;
      $('stop-bar').hidden = !bar;
      $('btn-rev').textContent = bar[0] === 'D' ? 'DRIVE ›' : '‹ REVERSE';
      $('btn-end').hidden = !bar.endsWith('+');
    }
    const offer = G.HIGHWAY.offer(R);
    const label = offer ? `RACE ${offer.name} · $${offer.wager.toLocaleString('en-US')}` : '';
    if (label !== R.offered) {
      R.offered = label;
      $('btn-race').textContent = label;
      $('btn-race').hidden = !label;
    }
  }

  function frame(now) {
    if (!R) return;
    const dt = Math.min(0.05, Math.max(0, (now - R.last) / 1000));
    R.last = now;
    R.acc += dt;
    while (R.acc >= DT) {
      R.acc -= DT;
      if (R.phase !== 'done') step();
      else {
        R.me.v.step(DT, { gas: 0, brake: R.endReason !== 'finish', held: R.mode === 'drag' && R.foul });
        if (R.road) G.HIGHWAY.coast(R, DT);
        if (R.them) R.them.v.step(DT, { gas: 0 });
      }
    }
    if (R.msgT > 0 && (R.msgT -= dt) <= 0) $('race-msg').textContent = '';
    R.shake = Math.max(0, R.shake - dt);
    R.flash = Math.max(0, R.flash - dt * 2.6);
    const v = R.me.v, spec = v.spec;
    const gas = !v.blown && !v.stalled && R.phase !== 'done' ? input.gas : 0;
    const staged = R.mode === 'drag' && R.phase !== 'done' && R.reaction === null;
    const bang = v.blown || v.stalled ? 0 : R.crackle.step(dt, {
      gas, rpm: v.rpm, pops: spec.pops, als: spec.als, loud: spec.loud, pop: spec.pop,
      twoStep: staged && !!gas && spec.launchControl && v.rpm >= spec.tune.launch - 150,
    });
    if (bang) backfire(R.me, bang);
    if (R.sound) {
      // The throttle shuts for a moment on each shift, which is when a turbo car blows off.
      R.sound.update(v.rpm, v.shiftT > 0 || !gas ? 0 : v.pedal, v.boost, {
        spin: v.spin > 500 && v.v > 0.1, nos: v.nosOn, speed: v.v, gain: v.blown || v.stalled || (R.road && R.road.dry) ? 0 : 1, limiter: v.limiter, als: spec.als, bang, popGain: spec.pop.gain, temp: v.temp,
      });
    }
    R.lever.set(v.gear);
    if (R.rsound) {
      const d = Math.abs(R.them.v.x - R.me.v.x);
      R.rsound.update(R.them.v.rpm, R.phase === 'run' ? 1 : 0.3, 0, { gain: R.phase === 'done' ? 0 : 0.35 / (1 + d / 8) });
    }
    if (R.road) highwayExtras();
    if (R.cells && R.phase !== 'done') fillSlip();
    draw(dt);
    if (R.phase === 'done' && (R.endT -= dt) <= 0) { teardown(); return; }
    requestAnimationFrame(frame);
  }

  G.RACE = { start, bindControls, input, get active() { return !!R; }, get state() { return R; } };
})(window.G = window.G || {});
