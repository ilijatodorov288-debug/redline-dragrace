/*
 * The instrument cluster, built from the two supplied gauge pictures: a rev counter laid out for the car's
 * own rev range, a speedometer whose needle carries on round when it passes the end of its scale, shift
 * lights, boost and the engine lamp.
 */
(function (G) {
  'use strict';
  const { canvas, radial } = G.RENDER;
  const TAU = Math.PI * 2;
  const rad = (d) => (d * Math.PI) / 180;
  const clamp = (v) => Math.max(0, Math.min(1, v));

  // Everything below is measured in the pixels of the supplied pictures.
  const W = 1920, H = 819;
  // start/sweep place the scale round (x, y); the needle turns about its own pivot, a little lower.
  const DIALS = {
    tach: { x: 409, y: 405, pivot: [401, 425.5], start: 139.31, sweep: 261.1, label: 255, cap: 58,
      box: [[314, 600], [500, 600], [538, 736], [272, 736]], read: 405 },
    speed: { x: 1510, y: 406, pivot: [1516.5, 426], start: 141.24, sweep: 258, label: 247, cap: 51,
      box: [[1404, 600], [1626, 600], [1668, 736], [1362, 736]], read: 1516 },
  };
  const SCALES = { kmh: { top: 320, step: 40, split: 4 }, mph: { top: 200, step: 25, split: 5 } };
  // Where each moving part sits in the atlas: x, y, width, height.
  const PARTS = {
    0: [0, 0, 48, 58], 1: [50, 0, 27, 58], 2: [79, 0, 49, 59], 3: [130, 0, 48, 58], 4: [180, 0, 48, 58],
    5: [230, 0, 48, 58], 6: [280, 0, 47, 58], 7: [0, 61, 48, 62], 8: [329, 0, 47, 58], 9: [378, 0, 46, 56],
    M: [426, 0, 54, 50], P: [482, 0, 43, 50], R: [527, 0, 42, 50], H: [571, 0, 36, 47],
    rpm: [50, 61, 144, 104], kmh: [196, 61, 151, 52], lamp: [349, 61, 134, 94],
    'hub-basic': [485, 61, 88, 88], 'hub-color': [0, 167, 88, 88], needle: [90, 167, 257, 37],
  };
  // The height each glyph was cut at, where it is not the 58 of the dial figures.
  const CUT = { 7: 61, M: 50, P: 50, R: 50, H: 47 };
  const NEEDLE_AT = [30, -18.5]; // the needle picture's corner, from the pivot
  const CREAM = '#faf3d5', CYAN = '#27f0ff', DARK = 'rgba(0,0,0,.6)';

  // Colour along the two bands: share of the way (to the redline, or round the speed dial), then r, g, b.
  const REV_BAND = [[0, 1, 147, 148], [0.42, 6, 128, 138], [0.53, 11, 74, 36], [0.65, 44, 92, 16], [0.75, 154, 122, 4], [0.87, 179, 92, 2], [1, 138, 44, 2]];
  const SPEED_BAND = [[0, 2, 122, 121], [0.5, 1, 62, 49], [0.62, 29, 90, 20], [0.72, 154, 121, 3], [0.79, 207, 118, 2], [0.87, 242, 83, 1], [1, 229, 2, 9]];
  // Figures on the scale take the colour of their stretch: major and minor ticks.
  const TINTS = { teal: ['#12f8f8', '#22c8c6'], green: ['#aff9aa', '#7ed08a'], yellow: ['#fdf31c', '#d8cc45'], cream: ['#fceead', '#efd9a0'] };

  function blend(stops, f) {
    let i = 1;
    while (i < stops.length - 1 && f > stops[i][0]) i++;
    const a = stops[i - 1], b = stops[i], t = clamp((f - a[0]) / (b[0] - a[0]));
    return `rgb(${[1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)).join(',')})`;
  }

  const atlas = () => G.ART.get('dash-parts');
  const tints = new Map();
  // The atlas in one colour, for the figures and lettering.
  function sheet(colour) {
    let s = tints.get(colour);
    if (!s) {
      const a = atlas();
      s = canvas(a.width, a.height);
      const c = s.getContext('2d');
      c.drawImage(a, 0, 0);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = colour;
      c.fillRect(0, 0, s.width, s.height);
      tints.set(colour, s);
    }
    return s;
  }

  function part(c, img, name, x, y, w, h) {
    const [sx, sy, sw, sh] = PARTS[name];
    c.drawImage(img, sx, sy, sw, sh, x, y, w === undefined ? sw : w, h === undefined ? sh : h);
  }

  // Neither picture has an N, so it is drawn in the figures' slanted weight: 54 wide by 58 tall.
  const N_SHAPE = [[0, 56], [10, 2], [24, 2], [35, 36], [41, 2], [54, 2], [44, 56], [31, 56], [19, 21], [13, 56]];

  /* Writes figures and the letters cut from the pictures, centred on (x, y), with `cap` the figure height. */
  function write(c, text, x, y, cap, colour, shadow) {
    const k = cap / 58;
    const chars = [...text];
    const width = (ch) => (ch === '.' ? 20 : ch === 'N' ? 54 : (PARTS[ch][2] * 58) / (CUT[ch] || 58));
    const total = chars.reduce((sum, ch) => sum + width(ch) - 4, 4) * k;
    const paint = (dx, dy, tone) => {
      let at = x - total / 2 + dx;
      for (const ch of chars) {
        if (ch === '.' || ch === 'N') {
          const shape = ch === 'N' ? N_SHAPE : [[2, 44], [16, 44], [14, 56], [0, 56]];
          c.beginPath();
          shape.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](at + px * k, y + (py - 29) * k + dy));
          c.closePath();
          c.fillStyle = tone;
          c.fill();
        } else {
          const h = (PARTS[ch][3] * cap) / (CUT[ch] || 58);
          part(c, sheet(tone), ch, at, y - h / 2 + dy, width(ch) * k, h);
        }
        at += (width(ch) - 4) * k;
      }
    };
    if (shadow) paint(3 * k, 4 * k, DARK);
    paint(0, 0, colour);
  }

  const angle = (dial, f) => rad(dial.start + dial.sweep * f);

  function arc(c, dial, radius, from, to, width, style) {
    c.beginPath();
    c.arc(dial.x, dial.y, radius, angle(dial, from), angle(dial, to));
    c.lineWidth = width;
    c.strokeStyle = style;
    c.stroke();
  }

  // A band that changes colour along its length, laid down a degree or so at a time.
  function band(c, dial, to, colourAt) {
    const n = Math.ceil(to * dial.sweep);
    for (let i = 0; i < n; i++) arc(c, dial, 329, (to * i) / n, (to * (i + 1)) / n + 0.0008, 27, colourAt((to * (i + 0.5)) / n));
  }

  function tick(c, dial, f, r0, r1, width, colour) {
    const a = angle(dial, f), cos = Math.cos(a), sin = Math.sin(a);
    c.beginPath();
    c.moveTo(dial.x + cos * r0, dial.y + sin * r0);
    c.lineTo(dial.x + cos * r1, dial.y + sin * r1);
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.stroke();
  }

  function mark(c, dial, f, major, tone, colour) {
    if (colour && major) tick(c, dial, f, 297, 343, 16, 'rgba(0,0,0,.45)');
    const stroke = colour ? TINTS[tone][major ? 0 : 1] : CREAM;
    tick(c, dial, f, major ? 299 : 320, major ? 341 : 339, major ? 10 : 5, stroke);
  }

  function label(c, dial, f, text, cap, colour) {
    const a = angle(dial, f);
    write(c, text, dial.x + Math.cos(a) * dial.label, dial.y + Math.sin(a) * dial.label, cap, CREAM, colour);
  }

  function revScale(c, d, colour) {
    const dial = DIALS.tach, top = d.max, f = (v) => v / top;
    if (colour) band(c, dial, f(d.red), (x) => blend(REV_BAND, (x * top) / d.red));
    // The red zone, in blocks that break every 500 rpm.
    for (let v = d.red; v < top;) {
      const next = Math.min(top, (Math.floor(v / 500) + 1) * 500);
      arc(c, dial, colour ? 329 : 318.5, f(v), f(next) - 0.8 / dial.sweep, colour ? 27 : 33, '#f22015');
      v = next;
    }
    const minor = top > 9000 ? 500 : 250;
    for (let v = 0; v <= top; v += minor) {
      const share = v / d.red;
      mark(c, dial, f(v), v % 1000 === 0, share >= 1 ? 'cream' : share >= 0.66 ? 'yellow' : share >= 0.5 ? 'green' : 'teal', colour);
    }
    for (let v = 0; v <= top; v += 1000) label(c, dial, f(v), String(v / 1000), top > 9000 ? 50 : dial.cap, colour);
    part(c, sheet(CREAM), 'rpm', 336, 236);
  }

  function speedScale(c, d, colour) {
    const dial = DIALS.speed, scale = SCALES[d.mph ? 'mph' : 'kmh'], minor = scale.step / scale.split;
    if (colour) band(c, dial, 1, (f) => blend(SPEED_BAND, f));
    const count = Math.round(scale.top / minor);
    for (let i = 0; i <= count; i++) {
      const f = i / count;
      mark(c, dial, f, i % scale.split === 0, f >= 0.87 ? 'cream' : f >= 0.7 ? 'yellow' : f >= 0.55 ? 'green' : 'teal', colour);
    }
    for (let v = 0; v <= scale.top; v += scale.step) label(c, dial, v / scale.top, String(v), dial.cap, colour);
    if (d.mph) write(c, 'MPH', 1520, 287, 44, CREAM, colour);
    else part(c, sheet(CREAM), 'kmh', 1445, 261);
  }

  const faces = new Map();
  // Everything that only changes with the car, the units or the style, drawn once at the size it is shown.
  function face(d, px) {
    const key = [d.style, d.mph, d.max, d.red, px].join();
    let cv = faces.get(key);
    if (cv) return cv;
    const base = G.ART.get('dash-' + d.style);
    if (!base || !atlas()) return null;
    cv = canvas(px, Math.round((px * H) / W));
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.scale(cv.width / W, cv.height / H);
    c.drawImage(base, 0, 0, W, H);
    revScale(c, d, d.style === 'color');
    speedScale(c, d, d.style === 'color');
    // Another car, a turned phone: old faces are rebuilt if they are ever wanted again.
    if (faces.size >= 4) faces.clear();
    faces.set(key, cv);
    return cv;
  }

  function needle(c, dial, f) {
    const a = angle(dial, f);
    const x = dial.x + Math.cos(a) * 320 - dial.pivot[0], y = dial.y + Math.sin(a) * 320 - dial.pivot[1];
    c.save();
    c.translate(dial.pivot[0], dial.pivot[1]);
    c.rotate(Math.atan2(y, x));
    part(c, atlas(), 'needle', NEEDLE_AT[0], NEEDLE_AT[1]);
    c.restore();
  }

  // The readout box goes back on top, so a needle swinging past the end of its dial passes under it.
  function readout(c, cv, dial, text, style) {
    c.save();
    c.beginPath();
    dial.box.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
    c.closePath();
    c.clip();
    c.drawImage(cv, 0, 0, W, H);
    write(c, text, dial.read, 668, 80, style === 'color' ? CYAN : CREAM);
    c.restore();
  }

  const hub = (c, dial, style) => part(c, atlas(), 'hub-' + style, dial.pivot[0] - 44, dial.pivot[1] - 44);

  function shiftLights(c, d) {
    const lit = d.flash ? (Math.floor(d.time * 16) % 2 ? 0 : 7) : Math.round(d.lights * 7);
    for (let i = 0; i < 7; i++) {
      const x = 804 + i * 51.7, y = 270, on = i < lit;
      if (on) {
        c.fillStyle = radial(c, x, y, 12, 42, [[0, 'rgba(255,60,30,.6)'], [1, 'rgba(255,60,30,0)']]);
        c.fillRect(x - 42, y - 42, 84, 84);
      }
      c.beginPath();
      c.arc(x, y, 19, 0, TAU);
      c.fillStyle = on ? '#ff4a30' : '#340d0c';
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = on ? '#ff9a7a' : '#5c2420';
      c.stroke();
    }
  }

  // The lamp comes on for a hot or damaged engine, with the figure that lit it beside it.
  function lamp(c, d) {
    const hurt = d.damage !== null && d.damage > 0.02, hot = d.temp > 98;
    const urgent = (d.temp > 108 || d.damage > 0.6) && Math.floor(d.time * 6) % 2;
    c.globalAlpha = !(hurt || hot) ? 0.13 : urgent ? 0.4 : 1;
    part(c, atlas(), 'lamp', 890, 524);
    c.globalAlpha = 1;
    c.font = '800 48px "Saira Condensed", sans-serif';
    c.textBaseline = 'middle';
    if (hurt) {
      c.textAlign = 'right';
      c.fillStyle = '#ff5a68';
      c.fillText(Math.round(Math.min(1, d.damage) * 100) + '%', 880, 576);
    }
    if (hot) {
      c.textAlign = 'left';
      c.fillStyle = d.temp > 108 ? '#ff5a68' : '#ffc53d';
      c.fillText(Math.round(d.temp) + '°', 1036, 576);
    }
  }

  const sharp = (ctx) => {
    const m = ctx.getTransform();
    return Math.hypot(m.a, m.b) || 1;
  };

  /*
   * The whole cluster with its top left corner at (x, y), `width` across.
   * d: style ('color' | 'basic'), rpm, max, red, speed (in the units shown), mph, gear, lights (0..1),
   *    flash, damage (0..1 or null), temp (°C), time
   */
  function draw(ctx, x, y, width, d) {
    const cv = face(d, Math.round(width * sharp(ctx)));
    if (!cv) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / W, width / W);
    ctx.drawImage(cv, 0, 0, W, H);
    shiftLights(ctx, d);
    lamp(ctx, d);
    needle(ctx, DIALS.tach, d.rpm / d.max);
    needle(ctx, DIALS.speed, d.speed / SCALES[d.mph ? 'mph' : 'kmh'].top);
    readout(ctx, cv, DIALS.tach, String(d.gear), d.style);
    readout(ctx, cv, DIALS.speed, String(Math.round(d.speed)), d.style);
    hub(ctx, DIALS.tach, d.style);
    hub(ctx, DIALS.speed, d.style);
    ctx.restore();
  }

  /*
   * The rev counter on its own, `size` across and centred on (x, y), for the engine room and the garage.
   * d: style, rpm, max, red, gear
   */
  function tach(ctx, x, y, size, d) {
    const k = size / 800, dial = DIALS.tach;
    const cv = face(Object.assign({ mph: false }, d), Math.round(W * k * sharp(ctx)));
    if (!cv) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.translate(-dial.x, -dial.y);
    ctx.beginPath();
    ctx.arc(dial.x, dial.y, 401, 0, TAU);
    ctx.clip();
    ctx.drawImage(cv, 0, 0, W, H);
    needle(ctx, dial, d.rpm / d.max);
    readout(ctx, cv, dial, String(d.gear), d.style);
    hub(ctx, dial, d.style);
    ctx.restore();
  }

  // ---------- the two small dials: fuel and boost, each from its own picture ----------
  // Measured in the cut pictures, whose dials are 320 across. `pivot` is where the needle turns on the dial,
  // `root` the same point in the needle's own picture, `rest` the angle it was photographed at, and
  // `stops` pairs a reading with the angle of its mark (the boost figures are not evenly spaced).
  const SMALL = {
    fuel: { pivot: [160.6, 160.6], root: [15.7, 98.2], rest: 40.49, stops: [[0, -80], [1, 80]] },
    // `figure` is where the reading is written: under the hub, where the needle never goes.
    boost: { pivot: [160, 164.5], root: [0.5, 79.2], rest: 35.57, cap: 12.1, figure: { y: 216, size: 54 }, stops: [[0, -79.2], [1, -34.2], [1.5, 0], [2, 34], [3, 79.2]] },
  };

  function swing(stops, value) {
    let i = 1;
    while (i < stops.length - 1 && value > stops[i][0]) i++;
    const [a, from] = stops[i - 1], [b, to] = stops[i];
    return from + (to - from) * clamp((value - a) / (b - a));
  }

  // A dial `size` across, centred on (x, y), its needle on `value`: a tank from 0 to 1, or boost in bar.
  function small(ctx, name, x, y, size, value) {
    const d = SMALL[name], px = Math.round(size * sharp(ctx));
    const face = G.ART.fitted('dial-' + name, px, px), needle = G.ART.get('needle-' + name);
    if (!face || !needle || !atlas()) return;
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 320, size / 320);
    ctx.drawImage(face, 0, 0, 320, 320);
    if (d.figure) write(ctx, value.toFixed(1), d.pivot[0], d.figure.y, d.figure.size, CREAM, true);
    ctx.save();
    ctx.translate(d.pivot[0], d.pivot[1]);
    ctx.rotate(rad(swing(d.stops, value) - d.rest));
    ctx.drawImage(needle, -d.root[0], -d.root[1]);
    ctx.restore();
    // The centre cap is part of the dial picture: put it back over the needle.
    if (d.cap) {
      ctx.beginPath();
      ctx.arc(d.pivot[0], d.pivot[1], d.cap, 0, TAU);
      ctx.clip();
      ctx.drawImage(face, 0, 0, 320, 320);
    }
    ctx.restore();
  }

  G.GAUGES = { draw, tach, small, ratio: H / W };
})(window.G = window.G || {});
