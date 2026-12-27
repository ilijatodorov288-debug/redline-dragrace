(function (G) {
  'use strict';
  const { canvas, linear, radial } = G.RENDER;
  const TAU = Math.PI * 2;
  const TILE = 1200;
  const ROAD_TOP = 206;
  const LIST = [
    { id: 'strip', name: 'Drag Strip', night: true },
    { id: 'alpine', name: 'Alpine Pass', night: false },
    { id: 'sunset', name: 'Sunset Coast', night: false },
    { id: 'city', name: 'Neon City', night: true },
  ];

  function rng(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  function layer(w, h, res, paint) {
    const c = canvas(w * res, h * res);
    const x = c.getContext('2d');
    x.setTransform(res, 0, 0, res, 0, 0);
    paint(x);
    return c;
  }

  const poly = (x, pts, fill) => {
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
    x.fillStyle = fill;
    x.fill();
  };
  const circle = (x, cx, cy, r, fill) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = fill; x.fill(); };
  // Fades to the same hue at zero alpha, so the edge never turns grey.
  const glow = (x, cx, cy, r, rgb, a) => {
    x.fillStyle = radial(x, cx, cy, 0, r, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  };

  function sky(x, W, stops) {
    x.fillStyle = linear(x, 0, 0, 0, ROAD_TOP, stops);
    x.fillRect(0, 0, W, ROAD_TOP);
  }
  function stars(x, W, n, seed) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      x.globalAlpha = 0.25 + r() * 0.75;
      circle(x, r() * W, r() * 110, 0.4 + r() * 0.8, '#fff');
    }
    x.globalAlpha = 1;
  }
  function cloud(x, cx, cy, s, r) {
    x.save();
    x.beginPath(); x.rect(cx - 90 * s, cy - 60 * s, 180 * s, 68 * s); x.clip();
    x.beginPath();
    for (let i = 0; i < 7; i++) {
      const px = cx + (i - 3) * 14 * s, size = (8 + r() * 8 + (3 - Math.abs(i - 3)) * 4) * s;
      x.moveTo(px + size, cy);
      x.arc(px, cy - r() * 4 * s, size, 0, TAU);
    }
    x.fillStyle = linear(x, 0, cy - 24 * s, 0, cy + 9 * s, [[0, 'rgba(255,255,255,.96)'], [1, 'rgba(198,222,250,.82)']]);
    x.fill();
    x.restore();
  }

  // Jagged ridge that wraps across the tile.
  function ridge(x, baseY, amp, step, seed, fill, snow) {
    const r = rng(seed);
    const n = Math.round(TILE / step);
    const h = Array.from({ length: n }, (_, i) => baseY - amp * (i % 2 ? 0.25 + r() * 0.3 : 0.55 + r() * 0.45));
    const pts = [[0, 200]];
    for (let i = 0; i <= n; i++) pts.push([i * step, h[i % n]]);
    pts.push([TILE, 200]);
    poly(x, pts, fill);
    if (!snow) return;
    for (let i = 0; i < n; i += 2) {
      const px = i * step, py = h[i];
      const cap = (baseY - py) * 0.3;
      for (const off of i === 0 ? [0, TILE] : [0]) {
        const a = px + off;
        poly(x, [[a, py], [a + step * 0.34, py + cap * 0.8], [a + step * 0.17, py + cap * 0.55], [a + step * 0.06, py + cap], [a - step * 0.12, py + cap * 0.6], [a - step * 0.3, py + cap * 0.85]], snow);
      }
    }
  }

  function skyline(x, baseY, seed, body, windows, hMin, hMax, litness) {
    const r = rng(seed);
    for (let px = 0; px < TILE; ) {
      let w = 26 + r() * 46;
      if (TILE - px - w < 30) w = TILE - px;
      const h = hMin + r() * (hMax - hMin);
      x.fillStyle = body;
      x.fillRect(px, baseY - h, w - 3, h);
      if (r() < 0.3) x.fillRect(px + w / 2, baseY - h - 14, 1.5, 14);
      for (let wy = baseY - h + 5; wy < baseY - 6; wy += 6)
        for (let wx = px + 4; wx < px + w - 8; wx += 6)
          if (r() < litness) { x.fillStyle = windows[Math.floor(r() * windows.length)]; x.fillRect(wx, wy, 2.6, 2.4); }
      px += w;
    }
  }

  function pines(x, baseY, seed, color, hMin, hMax, gap) {
    const r = rng(seed);
    for (let px = 0; px < TILE; px += gap * (0.6 + r() * 0.8)) {
      const h = hMin + r() * (hMax - hMin), w = h * 0.34;
      for (const a of px < w ? [px, px + TILE] : [px]) {
        for (let t = 0; t < 4; t++) {
          const top = baseY - h + t * h * 0.2;
          poly(x, [[a - w * (0.35 + t * 0.22), top + h * 0.34], [a, top], [a + w * (0.35 + t * 0.22), top + h * 0.34]], color);
        }
        x.fillStyle = color;
        x.fillRect(a - 1, baseY - h * 0.1, 2, h * 0.1);
      }
    }
  }

  function palm(x, px, baseY, h, color) {
    x.strokeStyle = color;
    x.lineCap = 'round';
    x.lineWidth = 4;
    x.beginPath(); x.moveTo(px, baseY); x.quadraticCurveTo(px + 10, baseY - h * 0.5, px + 4, baseY - h); x.stroke();
    for (const [dx, dy] of [[-34, 6], [-26, -14], [-6, -22], [18, -17], [32, -2], [24, 14], [-20, 16]]) {
      x.lineWidth = 3;
      x.beginPath(); x.moveTo(px + 4, baseY - h); x.quadraticCurveTo(px + 4 + dx * 0.5, baseY - h + dy - 12, px + 4 + dx, baseY - h + dy); x.stroke();
    }
  }

  function guardrail(x, posts, rail, shine) {
    for (let px = 6; px < TILE; px += 40) { x.fillStyle = posts; x.fillRect(px, 16, 6, 20); }
    x.fillStyle = linear(x, 0, 14, 0, 29, [[0, shine], [0.35, rail], [0.55, shine], [1, posts]]);
    x.fillRect(0, 14, TILE, 14);
  }

  const BUILD = {
    strip: {
      sky(x, W) {
        sky(x, W, [[0, '#040616'], [0.45, '#141a45'], [0.75, '#46235c'], [0.92, '#b0405a'], [1, '#ff8a4a']]);
        stars(x, W, 90, 11);
      },
      far(x) { skyline(x, 184, 5, '#1b1335', ['#ffcf8a', '#ff8ab0'], 14, 46, 0.14); },
      mid(x) {
        const r = rng(23);
        const crowd = ['#e8404c', '#f4d35e', '#4ea8de', '#f4f4f4', '#7bd88f', '#c77dff', '#5a5f78', '#3a3f58'];
        for (let s = 0; s < 3; s++) {
          const px = s * 400 + 30;
          poly(x, [[px, 104], [px + 12, 52], [px + 328, 52], [px + 340, 104]], '#181b2c');
          for (let row = 0; row < 8; row++)
            for (let cx = px + 16; cx < px + 324; cx += 5.2) {
              x.fillStyle = crowd[Math.floor(r() * crowd.length)];
              x.globalAlpha = 0.45 + row * 0.06;
              x.fillRect(cx + r() * 2, 57 + row * 5.6 + r(), 3, 4);
            }
          x.globalAlpha = 1;
          poly(x, [[px - 6, 50], [px + 14, 36], [px + 326, 36], [px + 346, 50]], '#2a2f48');
          x.fillStyle = '#ff2e45'; x.fillRect(px + 14, 49, 312, 2.5);
          const tx = px + 370;
          x.fillStyle = '#3a4058'; x.fillRect(tx - 1.5, 14, 3, 92);
          x.fillStyle = '#20243a'; x.fillRect(tx - 14, 6, 28, 12);
          for (let i = 0; i < 4; i++) circle(x, tx - 10 + i * 6.6, 12, 2.3, '#fffbe8');
          glow(x, tx, 12, 34, '255,240,200', 0.55);
        }
      },
      barrier(x) {
        x.fillStyle = linear(x, 0, 6, 0, 36, [[0, '#d9dde8'], [0.2, '#8b92a6'], [1, '#3b4054']]);
        x.fillRect(0, 8, TILE, 28);
        for (let px = 0; px < TILE; px += 150) {
          x.fillStyle = (px / 150) % 2 ? '#c8152c' : '#111524';
          x.fillRect(px + 8, 14, 134, 16);
          x.fillStyle = '#fff';
          x.font = 'italic 800 14px "Saira Condensed", sans-serif';
          x.textAlign = 'center';
          x.fillText((px / 150) % 2 ? 'REDLINE' : 'QUARTER MILE', px + 75, 27);
        }
        x.fillStyle = '#aab0c2';
        for (let px = 0; px < TILE; px += 60) x.fillRect(px, 8, 1.5, 28);
      },
      road: ['#20222b', '#2b2d37', '#15161d'],
    },
    alpine: {
      sky(x, W) {
        sky(x, W, [[0, '#2467c7'], [0.55, '#6bb0ee'], [1, '#dcefff']]);
        glow(x, W * 0.78, 40, 130, '255,246,210', 0.75);
        circle(x, W * 0.78, 40, 15, '#fffbe6');
        const r = rng(3);
        for (let i = 0; i < 4; i++) cloud(x, (i + 0.2 + r() * 0.6) * (W / 4), 34 + r() * 40, 0.55 + r() * 0.45, r);
      },
      far(x) {
        ridge(x, 188, 150, 100, 19, '#8fa9cc', '#f4f8ff');
        ridge(x, 196, 96, 75, 8, '#5f7aa3', '#dfe8f8');
      },
      mid(x) {
        pines(x, 108, 31, '#2f5b4a', 26, 54, 13);
        pines(x, 116, 47, '#1d4034', 30, 66, 17);
        x.fillStyle = '#1d4034'; x.fillRect(0, 104, TILE, 30);
      },
      barrier(x) { guardrail(x, '#5b6272', '#aeb6c6', '#f2f5fb'); },
      road: ['#3b3e47', '#494c56', '#2b2d35'],
    },
    sunset: {
      sky(x, W) {
        sky(x, W, [[0, '#231a5c'], [0.38, '#8a2f7a'], [0.66, '#f0566a'], [0.86, '#ff9a4a'], [1, '#ffd27a']]);
        const sx = W * 0.64, sy = 138;
        glow(x, sx, sy, 150, '255,180,100', 0.6);
        circle(x, sx, sy, 44, linear(x, 0, sy - 44, 0, sy + 44, [[0, '#fff3b0'], [1, '#ff6a50']]));
        x.fillStyle = 'rgba(160,45,100,.55)';
        for (let i = 0; i < 6; i++) x.fillRect(sx - 46, sy + 4 + i * 7, 92, 1 + i * 0.55);
        x.fillStyle = linear(x, 0, 160, 0, ROAD_TOP, [[0, '#a8406e'], [1, '#2c1c55']]);
        x.fillRect(0, 164, W, ROAD_TOP - 164);
        const r = rng(9);
        for (let i = 0; i < 90; i++) {
          x.fillStyle = `rgba(255,${170 + Math.floor(r() * 60)},120,${0.2 + r() * 0.5})`;
          const spread = 30 + r() * 170;
          x.fillRect(sx - spread / 2 + (r() - 0.5) * 60, 166 + r() * 28, 6 + r() * 20, 1);
        }
      },
      far(x) { ridge(x, 172, 44, 150, 14, 'rgba(74,32,88,.92)'); },
      mid(x) {
        const r = rng(61);
        x.fillStyle = '#20102f'; x.fillRect(0, 108, TILE, 26);
        for (let px = 40; px < TILE - 40; px += 90 + r() * 150) palm(x, px, 114, 58 + r() * 44, '#20102f');
      },
      barrier(x) { guardrail(x, '#3b2440', '#8d5d7a', '#ffc9a8'); },
      road: ['#35283e', '#473450', '#1f1829'],
    },
    city: {
      sky(x, W) {
        sky(x, W, [[0, '#02030c'], [0.6, '#0f1440'], [1, '#33206a']]);
        stars(x, W, 60, 42);
        glow(x, W * 0.2, 46, 70, '190,210,255', 0.35);
        circle(x, W * 0.2, 46, 13, '#e8eeff');
      },
      far(x) { skyline(x, 190, 77, '#171a44', ['#8fd8ff', '#ffd98a', '#c9a0ff'], 50, 140, 0.22); },
      mid(x) {
        skyline(x, 134, 12, '#0b0d24', ['#ffcf6a', '#6ae4ff', '#ff6ad0'], 30, 96, 0.3);
        const r = rng(8);
        const signs = [['NITRO', '#ff3db0', '255,61,176'], ['24/7', '#38e8ff', '56,232,255'], ['BOOST', '#ffd23a', '255,210,58'], ['REDLINE', '#ff3348', '255,51,72'], ['DRIFT', '#6dff9a', '109,255,154']];
        x.font = 'italic 800 16px "Saira Condensed", sans-serif';
        x.textAlign = 'center';
        signs.forEach(([text, color, rgb], i) => {
          const px = 90 + i * 232 + r() * 50, py = 58 + r() * 36;
          glow(x, px, py - 5, 46, rgb, 0.33);
          x.strokeStyle = color; x.lineWidth = 1.5; x.strokeRect(px - 30, py - 18, 60, 24);
          x.fillStyle = color; x.fillText(text, px, py);
        });
      },
      barrier(x) {
        x.fillStyle = linear(x, 0, 8, 0, 36, [[0, '#2b3060'], [1, '#0d1028']]);
        x.fillRect(0, 10, TILE, 26);
        x.fillStyle = '#38e8ff'; x.fillRect(0, 10, TILE, 2);
        x.fillStyle = '#ff3db0'; x.fillRect(0, 30, TILE, 1.5);
        x.fillStyle = '#05060f';
        for (let px = 0; px < TILE; px += 50) x.fillRect(px, 12, 3, 18);
      },
      road: ['#141729', '#1e2238', '#0a0c18'],
    },
  };

  /* A scene pre-renders its layers for one stage width and pixel density. */
  function create(id, W, res) {
    const b = BUILD[id] || BUILD.alpine;
    const meta = LIST.find((l) => l.id === id) || LIST[1];
    const bg = layer(W, ROAD_TOP, res, (x) => b.sky(x, W));
    const far = layer(TILE, 200, res, b.far);
    const mid = layer(TILE, 134, res, b.mid);
    const bar = layer(TILE, 36, res, b.barrier);
    // Tall enough for the five-lane highway, whose road starts higher up the screen.
    const roadH = 270;
    const road = layer(TILE, roadH, res, (x) => {
      const [c1, c2, c3] = b.road;
      x.fillStyle = linear(x, 0, 0, 0, roadH, [[0, c1], [0.45, c2], [1, c3]]);
      x.fillRect(0, 0, TILE, roadH);
      const r = rng(101);
      for (let i = 0; i < 5200; i++) {
        x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.2)';
        x.fillRect(r() * TILE, r() * roadH, 1 + r() * 1.6, 1);
      }
      for (let i = 0; i < 40; i++) {
        x.fillStyle = 'rgba(0,0,0,.14)';
        x.fillRect(r() * (TILE - 180), 26 + r() * (roadH - 60), 40 + r() * 140, 2 + r() * 3);
      }
    });

    const tiles = (ctx, img, offset, y, h) => {
      for (let px = -(((offset % TILE) + TILE) % TILE); px < W; px += TILE) ctx.drawImage(img, px, y, TILE, h);
    };

    return {
      id: meta.id,
      night: meta.night,
      /*
       * cam = player position in screen px, lanes = list of y for dashed lines, top and bottom = the
       * road's edges. A higher road pushes the whole horizon up with it.
       */
      draw(ctx, cam, lanes, top = ROAD_TOP, bottom = 347, shoulder = false) {
        const lift = ROAD_TOP - top;
        ctx.drawImage(bg, 0, -lift, W, ROAD_TOP);
        tiles(ctx, far, cam * 0.012, -6 - lift, 200);
        tiles(ctx, mid, cam * 0.09, 70 - lift, 134);
        tiles(ctx, bar, cam * 0.62, top - 30, 36);
        tiles(ctx, road, cam, top, roadH);
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.fillRect(0, top + 7, W, 2);
        ctx.fillStyle = '#e8ebf2';
        for (const y of lanes)
          for (let px = -(((cam % 150) + 150) % 150); px < W; px += 150) ctx.fillRect(px, y, 66, 2.5);
        ctx.fillStyle = meta.id === 'strip' ? '#e8ebf2' : '#f4c430';
        ctx.fillRect(0, bottom, W, 3);
        if (shoulder) {
          // The emergency lane: rumble strip along the line, paler tarmac and its outer edge.
          ctx.fillStyle = 'rgba(255,255,255,.05)';
          ctx.fillRect(0, bottom + 3, W, 30);
          ctx.fillStyle = 'rgba(255,255,255,.3)';
          for (let px = -(((cam % 11) + 11) % 11); px < W; px += 11) ctx.fillRect(px, bottom + 4, 4, 4);
          ctx.fillStyle = 'rgba(255,255,255,.6)';
          ctx.fillRect(0, bottom + 33, W, 2);
        }
        // Kerb blocks streaking past in the foreground.
        for (let px = -((((cam * 1.15) % 56) + 56) % 56); px < W; px += 56) {
          ctx.fillStyle = '#c8152c'; ctx.fillRect(px, 372, 28, 7);
          ctx.fillStyle = '#e8ebf2'; ctx.fillRect(px + 28, 372, 28, 7);
        }
        ctx.fillStyle = linear(ctx, 0, 379, 0, 390, [[0, '#0b0c12'], [1, '#030408']]);
        ctx.fillRect(0, 379, W, 11);
        if (meta.night) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const tint = meta.id === 'city' ? '90,190,255' : '255,225,180';
          for (let px = -((((cam * 0.62) % 430) + 430) % 430); px < W + 200; px += 430) {
            ctx.save();
            ctx.translate(px, 262);
            ctx.scale(1, 0.3);
            ctx.fillStyle = radial(ctx, 0, 0, 0, 170, [[0, `rgba(${tint},.2)`], [1, `rgba(${tint},0)`]]);
            ctx.fillRect(-170, -170, 340, 340);
            ctx.restore();
          }
          ctx.restore();
        }
      },
    };
  }

  G.SCENE = { create, LIST, ROAD_TOP };
})(window.G = window.G || {});
