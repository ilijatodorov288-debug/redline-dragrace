/*
 * Sound. Engines are real recordings (sounds/, credited in sounds/CREDITS.txt): an idle or two, then a
 * steady loop every few hundred rpm cut out of real rev sweeps, pitched the last few percent to the live
 * rpm, with the engine's firing notes generated faintly underneath. A small synth voice covers the moment
 * before the files have arrived, or if they never do.
 */
(function (G) {
  'use strict';
  const BASE = 'sounds/';
  const IDLE = 900;

  // The rpm each recorded loop was held at, so playback rate = live rpm / this.
  const LOOP_RPM = {
    i4s_idle: 877, i4_idle: 1489, i4t_idle: 1463, f4t_idle: 722, f4_idle: 833, i6_idle: 757, i6big_idle: 1419,
    v6_idle: 651, v8x57_idle: 805, v8x57_rev: 1444, v8x62_idle: 635, v8xbb_rev: 2265, v8xcam_idle: 1036,
    v8f_idle: 1087, v8f_rev: 1657, v10b_idle: 1231, v12_idle: 722, r2_idle: 877, f6_mid: 4038, f6_hi: 5193,
  };
  // Loops cut from rev sweeps, grouped by the cylinder count of the car that was recorded (the rotary
  // counts as a four): [rpm it was held at, samples in one loop at 44.1 kHz].
  const BANKS = {
    4: {
      r_i4_1: [2419, 43760], r_i4_2: [3036, 43575], r_i4_3: [3706, 44268], r_i4_4: [4414, 44363], r_i4_5: [5384, 44235],
      r_i4_6: [6376, 43990], r_i4_7: [7220, 39582], r_rot_1: [2360, 22420], r_rot_2: [3403, 20215], r_rot_3: [4988, 57294],
      r_rot_4: [6750, 19600], r_rot_5: [7528, 26714],
    },
    6: {
      r_i6_1: [2594, 22440], r_i6_2: [3273, 48510], r_i6_3: [3564, 44550], r_i6_4: [4388, 34974], r_i6_5: [5108, 21756],
      r_i6_6: [6000, 17640], r_i6_7: [7210, 17616], r_i6_8: [7994, 19860],
    },
    8: {
      r_v8_1: [2390, 26568], r_v8_2: [2943, 35960], r_v8_3: [3647, 34824], r_v8_4: [4230, 26271], r_v8_5: [5204, 17289],
      r_v8_6: [6111, 31176], r_v8_7: [6909, 30640], r_sc_1: [5973, 39870], r_sc_2: [6632, 39900],
    },
    12: {
      r_v12_1: [2164, 19560], r_v12_2: [2922, 18110], r_v12_3: [3756, 19726], r_v12_4: [4099, 52931], r_v12_5: [4946, 14980],
      r_v12_6: [6241, 13568], r_v12_7: [7899, 35510], r_v12_8: [8387, 35336],
    },
  };
  const PAD = 0.1; // each of those files repeats this much of its loop at both ends, so the seam cannot open
  const CUTS = {};
  for (const cyl of Object.keys(BANKS)) {
    for (const [name, [rpm, samples]] of Object.entries(BANKS[cyl])) CUTS[name] = { rpm, cyl: +cyl, len: samples / 44100 };
  }

  // Loops that voice each engine.
  const run = (prefix, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `r_${prefix}_${from + i}`);
  const NA4 = ['i4s_idle', 'i4_idle', ...run('i4', 1, 7)], TURBO4 = ['i4s_idle', 'i4t_idle', ...run('i4', 1, 7)];
  const SIX = ['i6_idle', 'i6big_idle', ...run('i6', 1, 8)], ROTARY = ['r2_idle', ...run('rot', 1, 5)];
  const V12 = ['v12_idle', ...run('v12', 1, 8)];
  const VOICE = {
    b6ze: NA4, '4age': NA4, b16b: NA4, k20a: NA4, f22c: NA4, sr20: TURBO4, '4g63': TURBO4,
    ej257: ['f4t_idle', 'f4_idle', ...run('i4', 1, 7)], '13b': ROTARY, '20b': ROTARY,
    '2jz': SIX, rb26: SIX, s54: SIX, vr38: ['v6_idle', 'i6big_idle', ...run('i6', 1, 8)],
    coyote: ['v8x57_idle', 'v8x57_rev', ...run('v8', 1, 7)], lt1: ['v8x62_idle', 'v8x57_rev', ...run('v8', 1, 7)],
    lt4: ['v8x62_idle', 'v8x57_rev', ...run('v8', 1, 5), ...run('sc', 1, 2)],
    hellcat: ['v8xcam_idle', 'v8xbb_rev', ...run('v8', 2, 5), ...run('sc', 1, 2)],
    f136: ['v8f_idle', 'v8f_rev', ...run('v12', 1, 6)],
    ma175: ['v6_idle', 'i6big_idle', 'r_i6_1', 'f6_mid', 'f6_hi', ...run('i6', 6, 8)],
    s85: ['v10b_idle', ...run('v12', 1, 7)], v10: ['v10b_idle', ...run('v8', 1, 7)], l539: V12, w16: V12,
  };
  // Some engines have no openly licensed sweep and borrow a relative's. A borrowed loop is re-pitched to
  // fire as often as this engine would. The triple rotor and the W16 instead keep the donor's rpm (AS),
  // nudged up and down: matching their firing rate would stretch the loops by half as much again.
  const AS = { '20b': 4, w16: 12 };
  const PITCH = { w16: 0.84, '20b': 1.14 };
  const POPS = ['gun_pop1', 'gun_pop2', 'gun_pop3', 'gun_pop4'], BANGS = ['gun_bang1', 'gun_bang2', 'gun_bang3', 'gun_bang4'];
  const ONE_SHOTS = ['bov1', 'bov2', 'bov3', 'bov4', ...POPS, ...BANGS, 'n2o1', 'n2o4', 'crank', 'tyre_squeal'];

  let ctx = null, master = null, shots = null, noiseBuf = null;
  let volume = 0.8;
  const bytes = new Map(), buffers = new Map(), decoding = new Set(), wanted = new Set();
  let failed = 0;

  // ---------- loading ----------
  function fetchBytes(name) {
    if (!bytes.has(name)) {
      bytes.set(name, fetch(BASE + name + '.mp3')
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .catch((e) => { console.warn('sound not loaded:', name, e.message); bytes.delete(name); failed++; return null; }));
    }
    return bytes.get(name);
  }

  // Trim the encoder's silent padding, then fold the tail over the head so the loop has no seam.
  function makeLoop(buf, skip, fade) {
    const src = buf.getChannelData(0), sr = buf.sampleRate;
    let a = Math.floor(skip * sr), b = src.length;
    const limit = Math.floor(sr * 0.08);
    for (let i = 0; i < limit && a < b && Math.abs(src[a]) < 0.004; i++) a++;
    for (let i = 0; i < limit && b > a && Math.abs(src[b - 1]) < 0.004; i++) b--;
    const n = Math.min(Math.floor(fade * sr), Math.floor((b - a) / 4));
    const out = ctx.createBuffer(1, b - a - n, sr);
    const d = out.getChannelData(0);
    d.set(src.subarray(a, b - n));
    for (let i = 0; i < n; i++) {
      const t = (i / n) * (Math.PI / 2);
      d[i] = d[i] * Math.sin(t) + src[b - n + i] * Math.cos(t);
    }
    return out;
  }

  // MP3 pads the front with silence, which would put a shot behind its flame.
  function fromOnset(buf) {
    const src = buf.getChannelData(0);
    let a = 0;
    while (a < src.length - 1 && Math.abs(src[a]) < 0.03) a++;
    const out = ctx.createBuffer(1, src.length - a, buf.sampleRate);
    out.getChannelData(0).set(src.subarray(a));
    return out;
  }

  function decode(name) {
    if (!ctx || buffers.has(name) || decoding.has(name)) return;
    decoding.add(name);
    fetchBytes(name)
      .then((ab) => ab && new Promise((res, rej) => ctx.decodeAudioData(ab.slice(0), res, rej)))
      .then((buf) => {
        if (!buf) return;
        if (name in CUTS) buffers.set(name, buf); // already cut to go round cleanly
        else if (name in LOOP_RPM) buffers.set(name, makeLoop(buf, 0, 0.045));
        else if (name === 'tyre_squeal') buffers.set(name, makeLoop(buf, 0.25, 0.5));
        else if (name === 'n2o4') buffers.set(name, makeLoop(buf, 0.08, 0.2));
        else if (name.startsWith('gun_')) buffers.set(name, fromOnset(buf));
        else buffers.set(name, buf);
      })
      .catch((e) => { console.warn('sound not decoded:', name, e && e.message); failed++; })
      .finally(() => decoding.delete(name));
  }

  const get = (name) => buffers.get(name) || (decode(name), null);

  function want(names) {
    for (const n of names) {
      wanted.add(n);
      if (ctx) decode(n);
      else fetchBytes(n);
    }
  }
  // Download the voices for these engines, plus the shared effects.
  const preload = (engineIds) => want(engineIds.flatMap((id) => VOICE[id] || []).concat(ONE_SHOTS));
  const ready = (engineId) => (VOICE[engineId] || []).every((n) => buffers.has(n));

  // ---------- context ----------
  // Call from a touch or click: iOS only starts audio inside a user gesture.
  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.connect(ctx.destination);
        master = ctx.createGain();
        master.gain.value = volume;
        master.connect(comp);
        // Gunshot pops skip that compressor, which would flatten the crack, and only meet a fast limiter.
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
        limit.connect(ctx.destination);
        shots = ctx.createGain();
        shots.gain.value = volume;
        shots.connect(limit);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        wanted.forEach(decode);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) {
      console.warn('audio unavailable', e);
      ctx = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });

  function setVolume(v) {
    volume = v;
    if (!master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.value = shots.gain.value = v;
  }

  // ---------- nodes ----------
  const gainNode = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; };
  const filter = (type, freq, q, dest) => {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(dest);
    return f;
  };
  const loop = (buffer, dest, offset) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer; s.loop = true;
    s.connect(dest);
    s.start(0, offset || 0);
    return s;
  };
  const to = (param, v, k) => param.setTargetAtTime(v, ctx.currentTime, k || 0.025);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  function play(name, vol, rate, delay, dest) {
    const buf = ctx && get(name);
    if (!buf) return;
    const s = ctx.createBufferSource(), g = gainNode(vol, dest || master);
    s.buffer = buf;
    s.playbackRate.value = rate || 1;
    s.connect(g);
    s.onended = () => g.disconnect();
    s.start(ctx.currentTime + (delay || 0));
  }

  // ---------- firing notes ----------
  const CYLINDERS = { I4: 4, F4: 4, R2: 4, R3: 6, I6: 6, V6: 6, F6: 6, V8X: 8, V8F: 8, V10: 10, V12: 12, W16: 16 };
  // How strong each multiple of the two-turn cycle is, per layout. The firing note is the one equal to
  // the cylinder count; the ones around it are what make a cross-plane V8 burble and a boxer rumble.
  const ORDERS = {
    I4: { 2: 0.22, 4: 1, 6: 0.1, 8: 0.6, 10: 0.08, 12: 0.32, 16: 0.18 },
    F4: { 1: 0.35, 2: 0.6, 3: 0.3, 4: 1, 6: 0.25, 8: 0.5, 12: 0.2 },
    R2: { 2: 0.2, 4: 1, 8: 0.75, 12: 0.55, 16: 0.4, 20: 0.28, 24: 0.18 },
    R3: { 3: 0.2, 6: 1, 12: 0.7, 18: 0.45, 24: 0.3, 30: 0.18 },
    I6: { 3: 0.35, 6: 1, 12: 0.6, 18: 0.35, 24: 0.18 },
    V6: { 3: 0.5, 6: 1, 9: 0.3, 12: 0.45, 18: 0.2 },
    F6: { 3: 0.45, 6: 1, 9: 0.35, 12: 0.55, 15: 0.2, 18: 0.3 },
    V8X: { 1: 0.2, 2: 0.45, 3: 0.35, 4: 0.65, 5: 0.35, 6: 0.25, 8: 1, 12: 0.3, 16: 0.25 },
    V8F: { 4: 0.5, 8: 1, 12: 0.2, 16: 0.55, 24: 0.3 },
    V10: { 5: 0.55, 10: 1, 15: 0.25, 20: 0.5, 30: 0.22 },
    V12: { 6: 0.45, 12: 1, 18: 0.2, 24: 0.55, 36: 0.3 },
    W16: { 4: 0.3, 8: 0.6, 16: 1, 24: 0.25, 32: 0.3 },
  };
  const waves = new Map();
  function orderWave(layout) {
    if (!waves.has(layout)) {
      const table = ORDERS[layout] || ORDERS.I4;
      const size = Math.max(...Object.keys(table).map(Number)) + 1;
      const re = new Float32Array(size), im = new Float32Array(size);
      for (const k in table) {
        // Scattered phases stop the peaks stacking into a buzz.
        const phase = k * 2.399;
        re[k] = table[k] * Math.cos(phase);
        im[k] = table[k] * Math.sin(phase);
      }
      waves.set(layout, ctx.createPeriodicWave(re, im));
    }
    return waves.get(layout);
  }
  // A lopsided soft clip: the bite of a hard-working exhaust.
  const GRIT = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(2.4 * ((i / 1023) * 2 - 1) + 0.3) - Math.tanh(0.3));

  // The notes and the rasp that follow the crank exactly. Feeds `body` (exhaust) and `air` (hiss).
  function firing(engine, body, air) {
    const note = ctx.createOscillator();
    note.setPeriodicWave(orderWave(engine.layout));
    const vol = gainNode(0, body);
    const tone = filter('lowpass', 800, 0.7, vol);
    const dc = filter('highpass', 28, 0.7, tone); // the clip leaves a DC offset behind
    const clip = ctx.createWaveShaper();
    clip.curve = GRIT;
    clip.connect(dc);
    const push = gainNode(0.5, clip);
    note.connect(push);

    // Rasp: hiss from the pipe, opened and shut by every firing.
    const rasp = gainNode(0, air);
    const pulse = gainNode(0.5, rasp);
    const band = filter('bandpass', 2300, 0.8, pulse);
    const noise = loop(noiseBuf, band, Math.random());
    const beat = ctx.createOscillator(), depth = ctx.createGain();
    depth.gain.value = 0.5;
    beat.connect(depth);
    depth.connect(pulse.gain);
    note.start();
    beat.start();

    return {
      set(rpm, gas, level) {
        const load = gas > 0.5, high = Math.max(0, Math.min(1, (rpm - 1200) / 5500));
        to(note.frequency, rpm / 120, 0.02);
        to(beat.frequency, ((rpm / 60) * (CYLINDERS[engine.layout] || 4)) / 2, 0.02);
        to(push.gain, load ? 0.55 + high * 0.8 : 0.3, 0.05);
        to(tone.frequency, load ? 500 + rpm * 0.42 : 260 + rpm * 0.14, 0.05);
        to(vol.gain, level * (load ? 0.05 + high * 0.1 : 0.025 + high * 0.025), 0.045);
        to(rasp.gain, level * (load ? 0.008 + high * high * 0.065 : 0), 0.06);
      },
      stop() {
        to(vol.gain, 0, 0.05);
        to(rasp.gain, 0, 0.05);
        setTimeout(() => { for (const x of [note, beat, noise]) x.stop(); vol.disconnect(); rasp.disconnect(); }, 320);
      },
    };
  }

  // ---------- recorded engine ----------
  function sampled(engine, opts, dest) {
    const exhaust = opts.exhaust || 0, muffler = opts.muffler || 0;
    const out = gainNode(0, dest);
    const lp = filter('lowpass', 2000, 0.6, out);
    const bass = filter('lowshelf', 190, 0.7, lp);
    bass.gain.value = 1 + exhaust * 1.6 + muffler * 0.8; // decibels
    const bus = gainNode(1, bass);
    const cyl = AS[engine.id] || CYLINDERS[engine.layout] || 4;
    const tune = PITCH[engine.id] || 1;
    const start = ctx.currentTime + 0.01;
    const voices = VOICE[engine.id].map((name) => {
      const g = gainNode(0, bus);
      const buffer = buffers.get(name), cut = CUTS[name];
      const rpm = cut ? (cut.rpm * cut.cyl) / cyl : LOOP_RPM[name];
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true;
      src.playbackRate.value = (IDLE * tune) / rpm;
      src.connect(g);
      if (cut) {
        // These start together on an engine cycle and keep the same ratio of speeds, so neighbouring
        // loops stay in step and a crossfade between them adds up instead of phasing.
        src.loopStart = PAD; src.loopEnd = PAD + cut.len;
        src.start(start, PAD);
      } else src.start(0, Math.random() * buffer.duration);
      return { rpm, g, src, low: cut ? 0.05 : 0.3, high: cut ? 8 : 3 };
    }).sort((a, b) => a.rpm - b.rpm);
    const orders = firing(engine, bass, out);

    return {
      set(rpm, gas, level) {
        let i = 0;
        while (i < voices.length - 2 && rpm > voices[i + 1].rpm) i++;
        const a = voices[i], b = voices[i + 1];
        // Cross over in the middle of the gap, on a log scale, at equal power. The blend is kept short:
        // two recordings of the same note partly cancel each other while both are up.
        const t = Math.max(0, Math.min(1, (Math.log(rpm / a.rpm) / Math.log(b.rpm / a.rpm) - 0.34) / 0.32));
        voices.forEach((v) => {
          const gain = v === a ? Math.cos((t * Math.PI) / 2) : v === b ? Math.sin((t * Math.PI) / 2) : 0;
          to(v.g.gain, gain, 0.035);
          to(v.src.playbackRate, Math.max(v.low, Math.min(v.high, (rpm / v.rpm) * tune)), 0.02);
        });
        // Less muffler lets more of the top end through, and more noise all round.
        to(lp.frequency, gas > 0.5 ? 5200 + rpm * 1.3 + exhaust * 900 + muffler * 800 : 900 + rpm * 0.45 + exhaust * 250 + muffler * 450, 0.05);
        to(out.gain, level * (gas > 0.5 ? 2.1 : 1.35) * (1 + exhaust * 0.05 + muffler * 0.07), 0.045);
        orders.set(rpm, gas, 0.45); // `out` already carries the level
      },
      stop() {
        to(out.gain, 0, 0.05);
        orders.stop();
        setTimeout(() => { voices.forEach((v) => v.src.stop()); out.disconnect(); }, 320);
      },
    };
  }

  // ---------- synth fallback ----------
  const even = (n) => Array.from({ length: n }, (_, i) => i / n);

  function synth(engine, dest) {
    const n = CYLINDERS[engine.layout];
    const sr = ctx.sampleRate, len = Math.round((sr * 120) / 2400);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    even(n).forEach((pos, i) => {
      const start = Math.round(pos * len);
      for (let k = 0; k < sr * 0.04; k++) {
        const t = k / sr;
        d[(start + k) % len] += Math.sin(2 * Math.PI * 130 * t) * Math.exp(-t / 0.009) * (i % 2 ? 0.45 : 0.6) * Math.min(1, k / 30);
      }
    });
    const out = gainNode(0, dest);
    const lp = filter('lowpass', 1500, 0.8, out);
    const src = loop(buf, lp);
    return {
      set(rpm, gas, level) {
        to(src.playbackRate, Math.max(0.3, rpm / 2400));
        to(lp.frequency, 500 + rpm * 0.35 + gas * 2600);
        to(out.gain, level * (gas > 0.5 ? 0.45 : 0.25), 0.04);
      },
      stop() {
        to(out.gain, 0, 0.05);
        setTimeout(() => { src.stop(); out.disconnect(); }, 320);
      },
    };
  }

  // ---------- blow-off ----------
  // What the intake does with the trapped boost when the throttle shuts. `size` is 1 for a street turbo.
  function dump(valve, bar, size, gain) {
    const hard = Math.min(1, bar / 1.6);
    if (valve === 1) {
      // Vented to air: a recording of the psssh, with extra hiss on top.
      play(pick(['bov1', 'bov2', 'bov3', 'bov4']), (0.55 + hard * 0.45) * gain, Math.max(0.7, 1.2 - hard * 0.25 - (size - 1) * 0.3));
      burst('bandpass', 4200 / size, 1100 / size, 0.28 + hard * 0.3, (0.25 + hard * 0.35) * gain);
    } else if (valve === 2) {
      // Nowhere to go, so the compressor stalls over and over: stu-tu-tu-tu.
      const count = 4 + Math.round(hard * 5);
      let at = 0;
      for (let i = 0; i < count; i++) {
        const fade = 1 - i / (count + 1);
        burst('bandpass', (2100 - i * 90) / size, (900 - i * 40) / size, 0.045, (0.6 + hard * 0.8) * fade * gain, at);
        tone((520 - i * 22) / size, 0.035, 'triangle', 0.15 * fade * gain, at);
        at += (0.052 + i * 0.006) * size;
      }
    } else {
      // Recirculated back into the intake: a soft cough of air.
      burst('lowpass', 2600 / size, 350, 0.22, (0.16 + hard * 0.2) * gain);
      play(pick(['bov1', 'bov2']), (0.1 + hard * 0.16) * gain, 0.8);
    }
  }

  const crack = (name, vol, rate, delay) => play(name, vol, rate, delay, shots);

  // The engine drops away for an instant so the shot stands clear of it.
  function duck(loud) {
    const t = ctx.currentTime, g = master.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(volume * (1 - 0.55 * Math.min(1, loud)), t);
    g.linearRampToValueAtTime(volume, t + 0.22);
  }

  // Recorded gunshots: a pop is a pistol crack, a bang a rifle or shotgun with its tail and a thump under it.
  function bang(size, loud) {
    if (size !== 2) {
      crack(pick(POPS), (0.44 + Math.random() * 0.18) * loud, 0.92 + Math.random() * 0.22);
      return;
    }
    crack(pick(BANGS), (0.7 + Math.random() * 0.2) * loud, 0.86 + Math.random() * 0.16);
    thump(130, 38, 0.2, 0.55 * loud, 0, shots);
    duck(loud);
    if (Math.random() < 0.1) crack(pick(POPS), 0.4 * loud, 0.9 + Math.random() * 0.2, 0.07 + Math.random() * 0.06);
  }

  // A two-tone wail that turns into a fast yelp up close.
  function createSiren() {
    if (!ctx) return null;
    const out = gainNode(0, master);
    const lp = filter('lowpass', 2500, 0.8, out);
    const low = gainNode(0.35, lp);
    const make = (type, freq, dest) => {
      const x = ctx.createOscillator();
      x.type = type; x.frequency.value = freq; x.connect(dest); x.start();
      return x;
    };
    const first = make('sawtooth', 960, lp), second = make('square', 966, low);
    const depth = ctx.createGain();
    depth.gain.value = 370;
    depth.connect(first.frequency);
    depth.connect(second.frequency);
    const sweep = make('triangle', 0.35, depth);
    let dead = false;
    return {
      set(level, yelp) {
        if (dead) return;
        to(sweep.frequency, yelp ? 3.3 : 0.35, 0.05);
        to(out.gain, level * 0.12, 0.12);
      },
      stop() {
        if (dead) return;
        dead = true;
        to(out.gain, 0, 0.05);
        setTimeout(() => { for (const x of [first, second, sweep]) x.stop(); out.disconnect(); }, 320);
      },
    };
  }

  // ---------- the engine a screen or race talks to ----------
  /*
   * opts is spec.sound: what is bolted on. update(rpm, gas, boost in bar, {gain, spin, nos, speed, limiter, als, bang, temp, knock})
   * `bang` is 1 for a pop, 2 for a bang: physics decides when they happen. `popGain` is how loud the tune makes them.
   */
  function createEngine(engine, opts) {
    if (!ctx || !engine || !VOICE[engine.id]) return null;
    const o = opts || {};
    preload([engine.id]);
    let recorded = ready(engine.id);
    // Everything from the exhaust runs through here, so a lumpy cam can chop it.
    const chop = gainNode(1, master);
    let voice = recorded ? sampled(engine, o, chop) : synth(engine, chop);

    const extras = {};
    const extra = (name, make) => extras[name] || (extras[name] = make());
    const noiseLayer = (type, freq, q) => {
      const g = gainNode(0, master), f = filter(type, freq, q, g);
      return { g, f, src: loop(noiseBuf, f) };
    };
    const sampleLayer = (name) => {
      const buf = get(name);
      if (!buf) return null;
      const g = gainNode(0, master);
      return { g, src: loop(buf, g, Math.random() * buf.duration) };
    };
    const layer = (name, on, vol) => {
      if (!extras[name]) {
        if (!on) return null;
        const made = sampleLayer(name);
        if (!made) return null;
        extras[name] = made;
      }
      to(extras[name].g.gain, on ? vol : 0, 0.05);
      return extras[name];
    };
    // Oscillators sharing one filter and volume: turbo whistle, blower and gear whine.
    const whine = (types, q) => () => {
      const g = gainNode(0, master);
      const f = filter('bandpass', 2500, q, g);
      const oscs = types.map((type) => {
        const x = ctx.createOscillator();
        x.type = type; x.connect(f); x.start();
        return x;
      });
      return { g, f, oscs, src: { stop: () => oscs.forEach((x) => x.stop()) } };
    };
    // An external wastegate: exhaust noise shaken by its own valve.
    const chatter = () => {
      const g = gainNode(0, master);
      const shake = gainNode(0.55, g);
      const f = filter('bandpass', 1150, 0.9, shake);
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.type = 'sawtooth'; lfo.frequency.value = 43; depth.gain.value = 0.55;
      lfo.connect(depth); depth.connect(shake.gain); lfo.start();
      const noise = loop(noiseBuf, f);
      return { g, src: { stop: () => { lfo.stop(); noise.stop(); } } };
    };

    // Turbine shaft speed, 0 to 1. Big wheels take longer to wind up and to run down.
    const size = o.mm ? o.mm / 62 : 1;
    let shaft = 0, last = ctx.currentTime, prevGas = 0, prevBoost = 0, prevNos = false, dead = false, nextTick = 0, nextBeep = 0;

    function turbo(rpm, gas, boost, gain, als, dt) {
      const spinning = als && gas < 0.5 && rpm > 3000 ? 0.75 : gas * Math.min(1, rpm / 6500) * 0.35;
      const target = Math.min(1, spinning + (boost / Math.max(0.6, o.boost || 1)) * 0.65);
      shaft += (target - shaft) * Math.min(1, (dt * (target > shaft ? 5 : 1.7)) / size);
      const w = extra('whistle', whine(['sine', 'sine'], 1.2));
      const f = (2900 / Math.pow(size, 0.9)) * (0.4 + 0.95 * shaft);
      // Two turbos beat against each other; a compound set whistles at two pitches.
      const second = o.type === 'compound' ? 1.62 : o.count > 1 ? 1.018 : 2.01;
      to(w.oscs[0].frequency, f, 0.06); to(w.oscs[1].frequency, f * second, 0.06); to(w.f.frequency, f * 1.2, 0.06);
      to(w.g.gain, shaft * shaft * 0.05 * (0.6 + size * 0.4) * gain, 0.08);
      const air = extra('air', () => noiseLayer('bandpass', 1800, 1.6));
      to(air.f.frequency, f * 0.62, 0.08);
      to(air.g.gain, shaft * shaft * 0.09 * size * gain, 0.08);

      if (o.wastegate) {
        const open = gas > 0.5 && o.boost > 0.2 && boost > o.boost * 0.93;
        const g = open ? extra('gate', chatter) : extras.gate;
        if (g) to(g.g.gain, open ? (o.wastegate === 2 ? 0.2 : 0.13) * gain : 0, open ? 0.03 : 0.06);
      }
      // Anti-lag keeps the throttle plate effectively open, so there is nothing to blow off.
      if (!als && prevGas > 0.5 && gas < 0.5 && prevBoost > 0.25 && gain > 0.05) dump(o.bov || 0, prevBoost, Math.sqrt(size), gain);
    }

    function blower(rpm, gas, gain) {
      const kind = o.blower || 'roots';
      const w = extra('whine', whine(kind === 'cent' ? ['sine', 'sine'] : ['sawtooth', 'sine'], kind === 'roots' ? 0.9 : 1.8));
      // Lobes or blades passing per turn of the crank.
      const f = (rpm / 60) * { roots: 9, screw: 14, cent: 23 }[kind];
      to(w.oscs[0].frequency, f); to(w.oscs[1].frequency, f * (kind === 'roots' ? 1.5 : 2)); to(w.f.frequency, f * 1.3);
      const loud = kind === 'cent' ? Math.pow(Math.min(1, rpm / 7500), 2) * (0.006 + gas * 0.04)
        : (0.009 + gas * (kind === 'screw' ? 0.036 : 0.03)) * (0.5 + Math.min(1, rpm / 6000) * 0.5);
      to(w.g.gain, loud * gain);
    }

    return {
      get recorded() { return recorded; },
      update(rpm, gas, boost, x) {
        if (dead) return;
        const e = x || {};
        const gain = e.gain === undefined ? 1 : e.gain;
        const now = ctx.currentTime, dt = Math.min(0.1, Math.max(0, now - last));
        last = now;
        if (!recorded && ready(engine.id)) { voice.stop(); voice = sampled(engine, o, chop); recorded = true; }
        // A rev limiter chops the note; a released pedal does not.
        const stutter = e.limiter && Math.random() < 0.45 ? 0.45 : 1;
        let note = Math.max(500, rpm), lump = 0;
        if (o.lope && gas < 0.2 && note < 2200) {
          lump = Math.sin(now * 33) * 0.6 + Math.sin(now * 49 + 1.3) * 0.4;
          note *= 1 + o.lope * 0.035 * lump;
        }
        to(chop.gain, Math.max(0.3, 1 + (o.lope || 0) * 0.6 * lump), 0.012);
        voice.set(note, gas, gain * stutter * (0.62 + Math.min(1, rpm / 8000) * 0.38));

        const wind = extra('wind', () => noiseLayer('lowpass', 520, 0.5));
        to(wind.g.gain, Math.min(0.2, ((e.speed || 0) / 90) * 0.2) * gain, 0.1);
        const tyre = layer('tyre_squeal', !!e.spin, 0.5 * gain);
        if (tyre && e.spin) to(tyre.src.playbackRate, 0.94 + Math.random() * 0.14, 0.12);
        layer('n2o4', !!e.nos, 0.55 * gain);
        if (e.nos && !prevNos) play('n2o1', 0.6 * gain);

        if (o.kind === 'turbo') turbo(rpm, gas, boost, gain, e.als, dt);
        else if (o.kind === 'sc') blower(rpm, gas, gain);
        // A free-breathing intake growls when the throttle opens.
        if (o.intake >= 2) {
          const roar = extra('roar', () => noiseLayer('bandpass', 500, 2.2));
          to(roar.f.frequency, 260 + rpm * 0.09);
          to(roar.g.gain, gas * 0.05 * (o.intake - 1) * gain, 0.05);
        }
        // Straight-cut gears sing with the revs.
        if (o.whine) {
          const w = extra('gears', whine(['triangle', 'sine'], 2));
          const f = Math.min(5200, (rpm / 60) * 27);
          to(w.oscs[0].frequency, f); to(w.oscs[1].frequency, f * 0.5); to(w.f.frequency, f);
          to(w.g.gain, ((e.speed || 0) > 1 ? 0.008 + gas * 0.016 : 0.003) * gain, 0.05);
        }
        if (e.knock && gain > 0.05 && now > nextTick) {
          burst('bandpass', 5600, 3900, 0.02, 0.4 * gain);
          nextTick = now + 0.05 + Math.random() * 0.09;
        }
        const boiling = (e.temp || 0) - 110;
        if (boiling > 0 || extras.steam) {
          const steam = extra('steam', () => noiseLayer('highpass', 3200, 0.7));
          to(steam.g.gain, Math.max(0, Math.min(0.09, boiling * 0.008)) * gain, 0.2);
        }
        if ((e.temp || 0) > 115 && gain > 0.05 && now > nextBeep) {
          tone(880, 0.11, 'square', 0.07); tone(660, 0.14, 'square', 0.07, 0.15);
          nextBeep = now + 1.2;
        }
        if (e.bang && gain > 0.05) bang(e.bang, (1 + (o.exhaust || 0) * 0.08 + (o.muffler || 0) * 0.1) * gain * (e.popGain === undefined ? 0.85 : e.popGain));
        prevGas = gas; prevBoost = boost; prevNos = !!e.nos;
      },
      stop() {
        if (dead) return;
        dead = true;
        voice.stop();
        Object.values(extras).forEach((n) => to(n.g.gain, 0, 0.04));
        setTimeout(() => { Object.values(extras).forEach((n) => { n.src.stop(); n.g.disconnect(); }); chop.disconnect(); }, 340);
      },
    };
  }

  // ---------- effects ----------
  function burst(type, f0, f1, dur, vol, delay) {
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = 1.4;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random(), dur + 0.05);
  }

  // A low note falling fast: the weight under a bang.
  function thump(f0, f1, dur, vol, delay, dest) {
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function tone(freq, dur, type, vol, delay) {
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  const sfx = {
    shift: () => { burst('lowpass', 900, 120, 0.09, 0.5); tone(90, 0.07, 'triangle', 0.25); },
    // Teeth clashing: the lever was forced without the clutch.
    grind: () => { for (let i = 0; i < 9; i++) burst('bandpass', 1900 + (i % 3) * 500, 1100, 0.035, 0.4, i * 0.022); tone(120, 0.2, 'sawtooth', 0.12); },
    stall: () => { tone(70, 0.3, 'sawtooth', 0.22); burst('lowpass', 500, 60, 0.35, 0.5); },
    backfire: () => crack(pick(POPS), 0.45),
    crank: () => play('crank', 0.8),
    beep: () => tone(520, 0.14, 'square', 0.1),
    go: () => tone(1040, 0.4, 'square', 0.14),
    foul: () => tone(160, 0.5, 'sawtooth', 0.2),
    crash: () => { burst('lowpass', 3000, 80, 0.6, 0.9); burst('bandpass', 4000, 1500, 0.3, 0.4, 0.05); },
    // The engine letting go: the blast, parts rattling down the road, then steam hissing out.
    boom: () => {
      burst('lowpass', 2400, 40, 1.5, 1.3);
      thump(95, 26, 0.9, 1);
      tone(55, 0.8, 'sawtooth', 0.4);
      crack('gun_bang4', 1.3, 0.55); crack('gun_bang1', 1.1, 0.7, 0.1); crack('gun_bang3', 0.8, 0.8, 0.34);
      for (let i = 0; i < 14; i++) burst('bandpass', 1400 + Math.random() * 3800, 900, 0.035, 0.5 - i * 0.025, 0.1 + i * 0.06 + Math.random() * 0.05);
      burst('highpass', 5200, 2600, 3.2, 0.24, 0.25);
    },
    cash: () => { tone(880, 0.09, 'square', 0.08); tone(1320, 0.16, 'square', 0.08, 0.08); },
    click: () => tone(660, 0.04, 'square', 0.05),
    // A fuel nozzle going in or coming out, and fuel gurgling down the hose.
    nozzle: () => { tone(190, 0.06, 'square', 0.14); burst('bandpass', 2600, 1500, 0.05, 0.3, 0.02); },
    glug: () => burst('bandpass', 420 + Math.random() * 320, 950, 0.16, 0.13),
    near: () => burst('bandpass', 700, 2400, 0.18, 0.3),
    // Fitting a part: a few turns of a ratchet and a seat.
    wrench: () => {
      for (let i = 0; i < 6; i++) burst('bandpass', 3800, 2600, 0.028, 0.34, i * 0.047);
      tone(1760, 0.14, 'triangle', 0.12, 0.3); tone(210, 0.09, 'triangle', 0.3, 0.3);
    },
  };

  G.AUDIO = {
    unlock, setVolume, preload, createEngine, createSiren, sfx, VOICE,
    status: () => ({ loaded: buffers.size, failed, ready }),
  };
})(window.G = window.G || {});
