/* The engine room: the live engine and its gauges, with two pedals and two shift paddles. */
(function (G) {
  'use strict';
  const { DATA, PHYS, AUDIO, GAUGES, CONTROLS, ENGLAYOUTS } = G;
  const DT = 1 / 120;
  // The gearboxes a race can be driven with.
  const BOXES = ['auto', 'paddle', 'clutch'];
  const BOX_NAME = { auto: 'Auto', paddle: 'Paddles', clutch: 'Clutch' };
  const GAUGE_LIST = [['cool', 'Engine temp', '°C'], ['boost', 'Boost', 'bar'], ['oil', 'Oil temp', '°C'], ['egt', 'EGT', '°C'], ['afr', 'AFR', ''], ['oilp', 'Oil press', 'bar'], ['duty', 'Injectors', '%']];
  // The dial between the paddles: its box, where its centre sits and how far it is scaled down.
  const TACH = { w: 116, h: 122, y: 67.5, k: 0.72 };

  function summary(car, spec) {
    const cfg = ENGLAYOUTS.config(car.build);
    const air = cfg.sc ? 'Supercharged' : !cfg.tb ? 'Naturally aspirated'
      : cfg.compound ? 'Compound turbo' : ['', 'Turbo', 'Twin turbo', '', 'Quad turbo'][cfg.turbos];
    const fitted = DATA.PARTS.filter((p) => p.group !== 'chassis' && car.build.parts[p.id]).length;
    const rotary = cfg.kind === 'rotary';
    return {
      top: `${spec.hp} hp · ${air}${cfg.boosted ? ' ' + spec.tune.boost.toFixed(1) + ' bar' : ''}`,
      bottom: `${fitted ? fitted + (fitted > 1 ? ' upgrades' : ' upgrade') : 'Stock parts'} · ${spec.revLimit.toLocaleString('en-US')} rpm · ${cfg.itb ? cfg.n + ' throttle bodies' : cfg.n + (rotary ? ' rotors' : ' cylinders')}`,
    };
  }

  function markup({ car, spec, repair }) {
    const s = summary(car, spec);
    const read = (id, label) => `<div><b id="b-${id}">0</b><small id="b-${id}-l">${label}</small></div>`;
    const gauge = ([id, label, unit]) => `<div class="mg" id="g-${id}"><small>${label}${unit ? ' <em>' + unit + '</em>' : ''}</small><b>--</b><i><s></s></i></div>`;
    const pedal = (id, name, kind) => `<button class="pedal" id="${id}" aria-label="${name}">${CONTROLS.PEDAL[kind]}</button>`;
    const paddle = (id, name, kind) => `<button class="shift" id="${id}" aria-label="${name}">${CONTROLS.PADDLE[kind]}</button>`;
    return `<div class="bench-view"><canvas id="engine-cv"></canvas><div id="b-msg"></div>
        ${car.blown ? `<div class="bench-blown">${repair}</div>` : ''}</div>
      <aside class="cluster">
        <div class="c-head"><h3>${spec.eng.name}</h3><p class="sum">${s.top}</p><p>${s.bottom}</p></div>
        <div class="c-lamps"><i id="b-knock">Knock</i><i id="b-hot">Heat</i></div>
        <div class="c-reads">${read('hp', 'hp')}${read('tq', 'Nm')}${read('spd', 'km/h')}${read('health', 'health')}</div>
        <div class="c-gauges">${GAUGE_LIST.map(gauge).join('')}</div>
      </aside>
      <footer class="deck">
        ${pedal('b-brake', 'Brake', 'brake')}
        <div class="cockpit">${paddle('b-down', 'Shift down', 'down')}<canvas id="b-tach"></canvas>${paddle('b-up', 'Shift up', 'up')}</div>
        ${pedal('b-gas', 'Accelerate', 'gas')}
      </footer>`;
  }

  /*
   * o: {car, spec, bay, room: {sim}, units, onBlow()}
   * Returns {destroy()}. The simulation lives in `room`, so a redraw does not switch the engine off.
   */
  function open(root, o) {
    const { car, spec, bay, room } = o;
    const sim = room.sim;
    const el = (id) => root.querySelector('#' + id);
    const held = { gas: false, brake: false };
    const crackle = new PHYS.Crackle();
    const mph = o.units === 'mph';
    let raf = 0, last = performance.now(), acc = 0, frames = 0, sound = null, flame = 0, hue = 'classic', msgT = 0, clock = 0, heat = 0;

    const tach = el('b-tach');
    const ratio = Math.min(3, (window.devicePixelRatio || 1) * ((G.UI && G.UI.scale) || 1));
    tach.width = Math.round(TACH.w * ratio);
    tach.height = Math.round(TACH.h * ratio);
    const tctx = tach.getContext('2d');
    bay.set(car.build, car.blown);
    bay.attach(el('engine-cv'));

    const say = (text, tone, secs) => {
      const m = el('b-msg');
      m.textContent = text;
      m.className = tone || '';
      msgT = secs || 1.6;
    };

    // The engine starts by itself: on the way in, and again on the gas if it is not running.
    function fire() {
      if (!car.blown && sim.state === 'off' && sim.start()) AUDIO.sfx.crank();
    }

    function shift(dir) {
      if (car.blown || sim.state !== 'on') return;
      const from = sim.car.gear;
      if (sim.car.shift(dir, true)) AUDIO.sfx.shift();
      else if (dir < 0 && from > 1 && sim.car.shiftT <= 0) say('Too fast for that gear', 'warn', 1);
    }

    // ---------- controls ----------
    const press = (id, down, up) => {
      const node = el(id);
      let pointer = null;
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (pointer !== null) return;
        pointer = e.pointerId;
        AUDIO.unlock();
        try { node.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
        node.classList.add('down');
        down();
      });
      const release = (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        node.classList.remove('down');
        AUDIO.unlock();
        if (up) up();
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, release);
    };
    press('b-gas', () => { fire(); held.gas = true; }, () => { held.gas = false; });
    press('b-brake', () => { held.brake = true; }, () => { held.brake = false; });
    press('b-up', () => shift(1));
    press('b-down', () => shift(-1));

    const keys = { ArrowUp: 'gas', ArrowDown: 'brake' };
    const down = (e) => {
      if (keys[e.key]) { held[keys[e.key]] = true; e.preventDefault(); }
      if (e.repeat) return;
      AUDIO.unlock();
      if (e.key === 'ArrowUp') fire();
      if (e.key === 'x') shift(1);
      if (e.key === 'z') shift(-1);
    };
    const up = (e) => { if (keys[e.key]) held[keys[e.key]] = false; };
    const drop = () => { held.gas = held.brake = false; };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', drop);

    // Tapping the engine names the part under the finger.
    el('engine-cv').addEventListener('click', (e) => {
      const id = bay.hit(e.offsetX, e.offsetY);
      if (!id || !DATA.PART[id]) return;
      const part = DATA.partFor(DATA.PART[id], car.build.engineId);
      AUDIO.sfx.click();
      say(`${part.name}: ${part.levels[car.build.parts[id] || 0]}`, 'hint', 2);
    });

    // ---------- instruments ----------
    const texts = new Map();
    const write = (node, value) => { if (texts.get(node) !== value) { texts.set(node, value); node.textContent = value; } };
    const gaugeNodes = Object.fromEntries(GAUGE_LIST.map(([id]) => {
      const box = el('g-' + id);
      return [id, { box, value: box.querySelector('b'), bar: box.querySelector('s') }];
    }));
    const meter = (id, value, frac, tone) => {
      const g = gaugeNodes[id];
      write(g.value, value);
      g.bar.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
      g.box.classList.toggle('warn', tone === 1);
      g.box.classList.toggle('bad', tone === 2);
    };
    el('b-spd-l').textContent = mph ? 'mph' : 'km/h';

    const redline = Math.round((Math.min(spec.safeRedline, spec.revLimit) - 300) / 100) * 100;
    const top = Math.ceil((Math.max(spec.revLimit, spec.safeRedline) + 500) / 1000) * 1000;

    function drawTach() {
      const c = sim.car, k = (tach.width / TACH.w) * TACH.k;
      const gear = c.gear;
      const shiftAt = gear && gear < spec.gears.length ? PHYS.shiftPoint(spec, gear) : spec.revLimit - 200;
      tach.dataset.gear = gear || 'N';
      tctx.setTransform(k, 0, 0, k, 0, 0);
      tctx.clearRect(0, 0, TACH.w / TACH.k, TACH.h / TACH.k);
      GAUGES.draw(tctx, TACH.w / TACH.k / 2, TACH.y / TACH.k, {
        rpm: sim.rpm, max: top, red: redline, speed: Math.round(sim.rpm / 10) * 10, unit: 'RPM',
        gear: gear || 'N',
        boost: spec.induction === 'na' ? null : c.boost / Math.max(1, spec.tune.boost), bar: c.boost, temp: sim.coolant,
        nos: spec.nosHp ? c.nos / spec.nosTime : null,
        lights: Math.max(0, Math.min(1, (sim.rpm - (shiftAt - 2000)) / 1900)),
        flash: c.limiter || (gear > 0 && gear < spec.gears.length && sim.rpm >= shiftAt - 80),
        damage: c.stress > 0.02 ? c.stress / 1.5 : null, time: clock,
      });
    }

    function readouts() {
      const c = sim.car, on = sim.state === 'on';
      write(el('b-hp'), Math.round(sim.hp));
      write(el('b-tq'), Math.round(sim.torque));
      write(el('b-spd'), Math.round(c.v * (mph ? 2.237 : 3.6)));
      write(el('b-health'), Math.round((car.blown ? 0 : sim.health) * 100) + '%');
      el('b-health').className = car.blown || sim.health < 0.35 ? 'bad' : sim.health < 0.75 ? 'warn' : '';
      meter('cool', Math.round(sim.coolant), (sim.coolant - 40) / 90, sim.coolant > PHYS.HOT ? 2 : sim.coolant > PHYS.WARM + 10 ? 1 : 0);
      if (spec.induction === 'na') meter('boost', 'NA', 0);
      else meter('boost', c.boost.toFixed(2), c.boost / Math.max(0.1, spec.tune.boost));
      meter('oil', Math.round(sim.oil), (sim.oil - 30) / 110, sim.oil > 125 ? 2 : sim.oil > 112 ? 1 : 0);
      meter('egt', Math.round(sim.egt), sim.egt / 1100, sim.egt > 990 ? 2 : sim.egt > 900 ? 1 : 0);
      meter('afr', sim.afr === null ? '--' : sim.afr.toFixed(1), sim.afr === null ? 0 : (sim.afr - 10) / 5.5, sim.afr !== null && on && c.limiter === false && sim.throttle > 0.5 && sim.afr > 13.4 && spec.induction !== 'na' ? 2 : 0);
      meter('oilp', sim.oilBar.toFixed(1), sim.oilBar / 6.2, on && sim.oilBar < 1 ? 2 : 0);
      const duty = Math.min(1, sim.hp / spec.fuelCap);
      meter('duty', Math.round(duty * 100), duty, duty > 0.96 ? 2 : duty > 0.85 ? 1 : 0);
      el('b-knock').classList.toggle('on', sim.knock);
      el('b-hot').classList.toggle('on', sim.coolant > PHYS.HOT);
    }

    // Speak up once as the temperature climbs past each mark; it has to fall back a little before it repeats.
    function watchHeat() {
      const t = sim.coolant;
      const level = t > PHYS.COOKING ? 2 : t > PHYS.HOT ? 1 : 0;
      if (level > heat) {
        say(level === 2 ? 'Overheating! Let off the gas' : 'Engine running hot', level === 2 ? 'bad' : 'warn', 2.5);
        heat = level;
      } else if (level < heat && t < (heat === 2 ? PHYS.COOKING : PHYS.HOT) - 3) heat = level;
    }

    // ---------- the loop ----------
    function frame(now) {
      raf = 0;
      if (!root.isConnected || !el('b-tach')) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      clock += dt;
      acc += dt;
      let bang = 0;
      while (acc >= DT) {
        acc -= DT;
        const event = sim.step(DT, { gas: held.gas ? 1 : 0, brake: held.brake });
        if (event === 'blown') { say('Engine blown', 'bad', 4); AUDIO.sfx.boom(); o.onBlow(); }
        if (sim.state === 'on') {
          bang = Math.max(bang, crackle.step(DT, { gas: sim.throttle, rpm: sim.rpm, pops: spec.pops, als: spec.als, loud: spec.loud, pop: spec.pop }));
        }
      }

      const c = sim.car, on = sim.state === 'on';
      if (bang) { flame = bang === 2 ? 1 : 0.55; hue = G.FX.pick(spec.pop.hue); }
      else flame = Math.max(0, flame - dt * 7);

      if (on && !sound) sound = AUDIO.createEngine(spec.eng, spec.sound);
      if (!on && sound) { sound.stop(); sound = null; }
      if (sound) sound.update(sim.rpm, c.shiftT > 0 ? 0 : sim.throttle, c.boost, { limiter: c.limiter, speed: c.v, spin: c.spin > 500 && c.v > 0.1, bang, popGain: spec.pop.gain, als: spec.als, temp: sim.coolant, knock: sim.knock });

      bay.run(sim.rpm, c.boost, {
        throttle: sim.throttle, egt: sim.egt,
        flame: flame || (c.limiter ? 0.3 : 0), hue, size: spec.pop.size, knock: sim.knock ? 1 : 0, temp: sim.coolant, lope: spec.lope,
      });
      if (on) watchHeat();
      drawTach();
      if (frames++ % 4 === 0) readouts();
      if (msgT > 0 && (msgT -= dt) <= 0) el('b-msg').textContent = '';
      raf = requestAnimationFrame(frame);
    }

    if (!car.blown) {
      if (sim.state === 'off') say('Gas to rev · paddles to change gear', 'hint', 4);
      fire();
    }
    raf = requestAnimationFrame(frame);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        if (sound) sound.stop();
        sound = null;
        removeEventListener('keydown', down);
        removeEventListener('keyup', up);
        removeEventListener('blur', drop);
      },
    };
  }

  G.BENCH = { markup, open, BOXES, BOX_NAME };
})(window.G);
