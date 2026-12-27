/* Smoke, fire, sparks, flying parts and exhaust flames. */
(function (G) {
  'use strict';
  const { canvas, linear, radial } = G.RENDER;
  const TAU = Math.PI * 2;
  const MOST = 520; // particles alive at once: enough for a plume, light enough for a phone
  const TONES = { white: [228, 231, 238], grey: [122, 122, 132], black: [42, 39, 44] };
  const rand = (a, b) => a + Math.random() * (b - a);
  const sprites = new Map();

  // Smoke reads as smoke when it is lumpy: many soft blobs inside one circle, paler on top.
  function cloudSprite(tone, seed) {
    let s = seed;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const c = canvas(128, 128), x = c.getContext('2d');
    for (let i = 0; i < 30; i++) {
      const a = next() * TAU, d = Math.sqrt(next()) * 32, r = 13 + next() * 18;
      const px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d;
      const lift = Math.round((1 - py / 128) * 56 - 26);
      const rgb = TONES[tone].map((v) => Math.max(0, Math.min(255, v + lift))).join();
      x.fillStyle = radial(x, px, py, 0, r, [[0, `rgba(${rgb},.46)`], [0.62, `rgba(${rgb},.24)`], [1, `rgba(${rgb},0)`]]);
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    return c;
  }
  function cloudOf(tone, pick) {
    const variant = 1 + (pick === undefined ? Math.floor(Math.random() * 3) : pick % 3);
    const key = tone + variant;
    if (!sprites.has(key)) sprites.set(key, cloudSprite(tone, variant * 7919));
    return sprites.get(key);
  }
  function emberSprite() {
    if (!sprites.has('ember')) {
      const c = canvas(64, 64), x = c.getContext('2d');
      x.fillStyle = radial(x, 32, 32, 0, 32, [[0, 'rgba(255,250,214,1)'], [0.28, 'rgba(255,184,44,.9)'], [0.62, 'rgba(255,82,8,.45)'], [1, 'rgba(180,20,0,0)']]);
      x.fillRect(0, 0, 64, 64);
      sprites.set('ember', c);
    }
    return sprites.get('ember');
  }

  // One burst: as wide as the bore at the mouth, swelling, then torn to a point on the pipe's own line.
  function tongue(ctx, len, root, h, style) {
    const N = 9, top = [], bottom = [];
    for (let i = 1; i < N; i++) {
      const u = i / N;
      const swell = u < 0.46 ? root + (h - root) * Math.pow(u / 0.46, 1.25) : h * Math.pow(Math.cos(((u - 0.46) / 0.54) * (Math.PI / 2)), 0.8);
      // Steady at the mouth, ragged further out.
      const ragged = 0.45 * u;
      top.push([len * u, -swell * rand(1 - ragged, 1 + ragged)]);
      bottom.push([len * u, swell * rand(1 - ragged, 1 + ragged)]);
    }
    const points = [[0, -root], ...top, [len, rand(-0.1, 0.1) * h], ...bottom.reverse(), [0, root]];
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], [nx, ny] = points[i + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(points[points.length - 1][0], points[points.length - 1][1]);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  }

  /*
   * Flame colours. Each layer is [hot end, fading end] from the outside in; `halo` is the light it throws
   * and `root` the little cone right at the mouth of the pipe.
   */
  const HUES = {
    classic: { name: 'Classic', halo: '255,112,44', root: '95,150,255', layers: [['255,54,58', '150,10,110'], ['255,156,24', '255,58,0'], ['255,244,205', '255,180,50']] },
    blue: { name: 'Blue', halo: '60,130,255', root: '150,235,255', layers: [['44,72,255', '30,10,170'], ['36,172,255', '30,80,255'], ['228,251,255', '110,190,255']] },
    purple: { name: 'Purple', halo: '170,80,255', root: '120,140,255', layers: [['122,28,255', '70,0,150'], ['214,70,255', '140,20,220'], ['255,228,255', '225,130,255']] },
    green: { name: 'Green', halo: '60,255,120', root: '170,255,230', layers: [['8,190,66', '0,90,40'], ['66,255,112', '10,190,60'], ['236,255,224', '140,255,150']] },
    red: { name: 'Red', halo: '255,44,44', root: '255,120,200', layers: [['190,0,22', '100,0,10'], ['255,48,36', '200,0,0'], ['255,218,180', '255,84,56']] },
    pink: { name: 'Pink', halo: '255,64,190', root: '150,170,255', layers: [['232,0,142', '120,0,100'], ['255,82,198', '240,0,150'], ['255,230,250', '255,146,218']] },
    white: { name: 'White', halo: '200,222,255', root: '130,190,255', layers: [['140,172,232', '80,110,190'], ['222,234,255', '170,196,255'], ['255,255,255', '226,238,255']] },
  };
  const NOS = { halo: '80,120,255', root: '150,200,255', layers: [['130,70,255', '60,30,220'], ['40,165,255', '40,90,255'], ['235,252,255', '120,200,255']] };
  const RANDOM = ['classic', 'blue', 'purple', 'green', 'red', 'pink'];
  // 'rainbow' is a new colour every time something goes off.
  const pick = (hue) => (hue === 'rainbow' ? RANDOM[Math.floor(Math.random() * RANDOM.length)] : HUES[hue] ? hue : 'classic');

  /*
   * An exhaust flame leaving a pipe mouth at (x, y). `angle` is the way the pipe points, `len` how far it
   * reaches, `h` half its widest and `bore` the radius of the mouth, so it starts exactly inside the pipe.
   * A cone at the mouth, a white-hot core and coloured tongues round it; nitrous keeps its own blue and violet.
   * With several pipes, only one of them needs the `halo`.
   */
  function flame(ctx, x, y, angle, len, h, nos, hue, bore, halo) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'lighter';
    const look = nos ? NOS : HUES[hue] || HUES.classic;
    const root = Math.max(0.8, Math.min(h, (bore || h * 0.35) * 0.85));
    if (halo !== false) {
      // Kept long and low, so it reads as light off the jet and not a ball beside the car.
      ctx.save();
      ctx.scale(1, 0.4);
      ctx.fillStyle = radial(ctx, len * 0.4, 0, 0, len * 0.7, [[0, `rgba(${look.halo},.4)`], [1, `rgba(${look.halo},0)`]]);
      ctx.fillRect(-len * 0.3, -len * 0.7, len * 1.4, len * 1.4);
      ctx.restore();
    }
    [[1, 1, 0.82], [0.72, 0.6, 0.88], [0.4, 0.3, 0.92]].forEach(([long, wide, a], i) => {
      const [near, far] = look.layers[i], l = len * long * rand(0.78, 1.22);
      tongue(ctx, l, root * (1 - i * 0.14), Math.max(root, h * wide), linear(ctx, 0, 0, l, 0, [[0, `rgba(${near},${a})`], [0.42, `rgba(${near},${a})`], [1, `rgba(${far},0)`]]));
    });
    const cone = Math.min(len * 0.3, root * 7);
    tongue(ctx, cone, root * 0.8, root, linear(ctx, 0, 0, cone, 0, [[0, `rgba(${look.root},.95)`], [1, `rgba(${look.root},0)`]]));
    // White hot on the lip of the pipe.
    ctx.fillStyle = radial(ctx, root * 0.8, 0, 0, root, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(-root * 0.2, -root, root * 2, root * 2);
    // Embers shot straight on down the line.
    ctx.fillStyle = `rgba(${look.layers[2][1]},.85)`;
    for (let i = 0; !nos && i < 4; i++) ctx.fillRect(len * rand(0.85, 1.35), rand(-0.3, 0.3) * h, Math.max(2, len * rand(0.02, 0.06)), 1.1);
    // Shock diamonds in the nitrous jet.
    for (let i = 1; nos && i < 4; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(len * 0.13 * i, 0, h * 0.3, h * 0.2, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // A column of smoke that loops by itself, for the screens where the car stands still.
  function plume(ctx, x, y, t, rise, size, count) {
    const before = ctx.globalAlpha;
    for (let i = 0; i < count; i++) {
      const k = (t * (0.19 + (i % 5) * 0.021) + i * 0.618) % 1;
      const r = size * (0.22 + 0.78 * k);
      const px = x + Math.sin(i * 2.3 + t * 0.8) * (6 + k * size * 1.1), py = y - k * rise;
      ctx.globalAlpha = before * Math.min(1, k * 8) * Math.min(1, (1 - k) * 1.5) * 0.85;
      ctx.drawImage(cloudOf(i % 3 === 0 ? 'white' : i % 3 === 1 ? 'grey' : 'black', i), px - r, py - r, r * 2, r * 2);
    }
    ctx.globalAlpha = before;
  }

  // Light thrown on the road or a wall.
  function light(ctx, x, y, rx, ry, rgb, a) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = radial(ctx, 0, 0, 0, rx, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  /*
   * A particle system for one scene. `x` is in whatever unit toScreen() takes (metres on the road),
   * `y` in stage pixels; vx in x units per second, vy in pixels per second. Smoke slows from vx to
   * `wind`, which lets a cloud hang round a moving car instead of being left behind at once.
   */
  function create() {
    let list = [];
    const add = (p) => {
      p.max = p.life;
      list.push(p);
      if (list.length > MOST) list.splice(0, list.length - MOST);
    };
    return {
      get count() { return list.length; },

      // o: {tone, from, to (radius), life, vx, vy, wind, drag, alpha}
      smoke(x, y, o) {
        add({
          kind: 'smoke', x, y, vx: o.vx || 0, wind: o.wind || 0, vy: o.vy === undefined ? rand(-34, -8) : o.vy, drag: o.drag === undefined ? 2.4 : o.drag,
          life: o.life || 1, from: o.from || 6, to: o.to || 30, alpha: o.alpha === undefined ? 0.7 : o.alpha,
          sprite: cloudOf(o.tone || 'white'), rot: rand(0, TAU), turn: rand(-0.9, 0.9),
        });
      },
      sparks(x, y, n, speed) {
        const k = speed || 1;
        for (let i = 0; i < n; i++) add({ kind: 'spark', x, y, vx: rand(-6, 7) * k, vy: rand(-180, -10) * k, life: rand(0.25, 0.65) });
      },
      // Bits of engine: they fly, bounce on `floor` and skid to a stop.
      debris(x, y, n, floor, vx) {
        const colors = ['#1a1c22', '#3a3f4a', '#99a0ad', '#c9ced8', '#8a2a20'];
        for (let i = 0; i < n; i++) {
          add({ kind: 'chunk', x, y, vx: (vx || 0) + rand(-7, 7), vy: rand(-270, -60), floor: floor + rand(-4, 10), w: rand(2.5, 8), h: rand(2, 5), rot: rand(0, TAU), turn: rand(-14, 14), color: colors[i % colors.length], life: rand(1.6, 3.2) });
        }
      },
      fire(x, y, o) {
        add({ kind: 'fire', x: x + rand(-0.25, 0.25), y: y + rand(-4, 4), vx: o.vx || 0, vy: rand(-90, -20), from: o.size * 0.55, to: o.size * rand(0.9, 1.5), life: rand(0.16, 0.42) });
      },
      flash(x, y, r) { add({ kind: 'flash', x, y, vx: 0, vy: 0, to: r, life: 0.24 }); },

      step(dt) {
        list = list.filter((p) => (p.life -= dt) > 0);
        for (const p of list) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.kind === 'smoke') {
            p.vx = p.wind + (p.vx - p.wind) * Math.exp(-p.drag * dt);
            p.vy *= Math.exp(-0.7 * dt);
            p.rot += p.turn * dt;
          } else if (p.kind === 'spark') {
            p.vy += 480 * dt;
          } else if (p.kind === 'chunk') {
            p.vy += 560 * dt;
            p.rot += p.turn * dt;
            if (p.y > p.floor && p.vy > 0) {
              p.y = p.floor;
              p.vy = p.vy > 60 ? -p.vy * 0.38 : 0;
              p.vx *= 0.6;
              p.turn *= 0.6;
            }
          }
        }
      },

      draw(ctx, toScreen, W) {
        for (const p of list) {
          const x = toScreen(p.x), age = 1 - p.life / p.max;
          if (x < -200 || x > W + 200) continue;
          if (p.kind === 'smoke') {
            const r = p.from + (p.to - p.from) * (1 - (1 - age) * (1 - age));
            ctx.save();
            ctx.globalAlpha = p.alpha * Math.min(1, age * 9) * Math.min(1, (1 - age) * 1.7);
            ctx.translate(x, p.y);
            ctx.rotate(p.rot);
            ctx.drawImage(p.sprite, -r, -r, r * 2, r * 2);
            ctx.restore();
          } else if (p.kind === 'spark') {
            ctx.strokeStyle = `rgba(255,${170 + Math.floor((1 - age) * 80)},80,${1 - age * 0.7})`;
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.moveTo(x, p.y);
            ctx.lineTo(x - p.vx * 1.4, p.y - p.vy * 0.03);
            ctx.stroke();
          } else if (p.kind === 'chunk') {
            ctx.save();
            ctx.globalAlpha = Math.min(1, p.life * 2);
            ctx.translate(x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          } else {
            const r = p.kind === 'flash' ? p.to * (0.4 + age) : p.from + (p.to - p.from) * age;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 1 - age;
            ctx.drawImage(emberSprite(), x - r, p.y - r, r * 2, r * 2);
            ctx.restore();
          }
        }
      },
    };
  }

  G.FX = { create, flame, light, plume, cloudOf, HUES, pick };
})(window.G = window.G || {});
