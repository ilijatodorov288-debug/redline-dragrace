/*
 * Car renderer. Body paint is lit per pixel: each side profile is turned into a relief (flank curve,
 * rounded edges, fender swell, creases), and that surface reflects a studio sky and floor. Glass, lamps,
 * trim, wheels and aero parts are drawn over it.
 */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2;
  const { EXHAUST } = G;
  const cache = new Map();
  const BUDGET = 9e6; // pixels of sprites kept; iOS kills pages that hoard canvases.
  let cached = 0;

  function remember(key, make) {
    let e = cache.get(key);
    if (e) { cache.delete(key); cache.set(key, e); return e; }
    e = make();
    cache.set(key, e);
    cached += e.px;
    while (cached > BUDGET && cache.size > 1) {
      const [old, v] = cache.entries().next().value;
      cache.delete(old);
      cached -= v.px;
    }
    return e;
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  // t > 0 mixes toward white, t < 0 toward black.
  function tone(hex, t, a) {
    const [r, g, b] = rgb(hex).map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
    return `rgba(${r},${g},${b},${a === undefined ? 1 : a})`;
  }
  const luma = (hex) => { const [r, g, b] = rgb(hex); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const linear = (ctx, x0, y0, x1, y1, stops) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, c]) => g.addColorStop(clamp(at, 0, 1), c));
    return g;
  };
  const radial = (ctx, x, y, r0, r1, stops) => {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([at, c]) => g.addColorStop(at, c));
    return g;
  };
  const dot = (ctx, x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); };
  const stroke = (ctx, path, color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path); };
  const fill = (ctx, path, style) => { ctx.fillStyle = style; ctx.fill(path); };
  const P = (d) => new Path2D(d);

  function shape(geo) {
    if (geo.shape) return geo.shape;
    const nums = geo.top.match(/-?\d+(\.\d+)?/g).map(Number);
    const rb = [nums[0], nums[1]], fb = [nums[nums.length - 2], nums[nums.length - 1]];
    const front = geo.L - geo.fo, rear = front - geo.wb, ar = geo.r + 4.5;
    const dy = geo.sill - geo.r;
    const dx = Math.sqrt(Math.max(0, ar * ar - dy * dy));
    const arch = (ax) => `L ${ax + dx} ${geo.sill} A ${ar} ${ar} 0 ${dy < 0 ? 1 : 0} 1 ${ax - dx} ${geo.sill}`;
    const d = `${geo.top} ${arch(front)} ${arch(rear)} Z`;
    geo.shape = { d, body: P(d), rb, fb, front, rear, ar, dx, dy };
    return geo.shape;
  }

  // ---------- lighting tables ----------
  // Cross-section of a flank: [height from sill (0) to shoulder (1), bulge in cm].
  const FLANK = [[0, 0.6], [0.08, 4.8], [0.17, 6.3], [0.3, 6.5], [0.5, 7.9], [0.7, 9.5], [0.81, 10.4], [0.91, 9.2], [1, 6.2]];
  const FLANK_LUT = (() => {
    const lut = new Float32Array(257);
    for (let i = 0; i <= 256; i++) {
      const t = i / 256;
      let j = 0;
      while (j < FLANK.length - 2 && t > FLANK[j + 1][0]) j++;
      const p0 = FLANK[Math.max(0, j - 1)], p1 = FLANK[j], p2 = FLANK[j + 1], p3 = FLANK[Math.min(FLANK.length - 1, j + 2)];
      const u = (t - p1[0]) / (p2[0] - p1[0]);
      const m1 = ((p2[1] - p0[1]) / Math.max(0.001, p2[0] - p0[0])) * (p2[0] - p1[0]);
      const m2 = ((p3[1] - p1[1]) / Math.max(0.001, p3[0] - p1[0])) * (p2[0] - p1[0]);
      const u2 = u * u, u3 = u2 * u;
      lut[i] = (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
    }
    return lut;
  })();

  // What the paint mirrors, by the height of the reflected ray: floor below, horizon, softboxes above.
  const ENV = (() => {
    const lut = new Float32Array(1024);
    const bump = (t, at, w) => Math.exp(-((t - at) * (t - at)) / (w * w));
    for (let i = 0; i < 1024; i++) {
      const t = (i / 1023) * 2 - 1;
      const sky = 0.53 + 0.18 * t + 0.4 * bump(t, 0.34, 0.07) + 0.3 * bump(t, 0.76, 0.12) + 0.34 * bump(t, 0.03, 0.03);
      const floor = 0.07 + 0.06 * bump(t, -0.26, 0.11) + 0.17 * smooth(0.45, 1, -t);
      lut[i] = floor + (sky - floor) * smooth(-0.028, 0.022, t);
    }
    return lut;
  })();

  // ---------- per-pixel paint ----------
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[row + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / d;
        sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / d;
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

  // Flat colours only: paint, two-tone areas, carbon and vinyls. The lighting comes afterwards.
  function paintAlbedo(ctx, geo, s, look) {
    const L = geo.L, H = geo.H;
    ctx.fillStyle = look.paint;
    ctx.fillRect(-40, 0, L + 80, H + 40);
    if (geo.zone) fill(ctx, P(geo.zone), tone(look.paint, -0.68));
    if (geo.twoTone && !look.decal) { ctx.fillStyle = '#101115'; ctx.fillRect(-40, 0, L + 80, geo.twoTone); }
    paintDecal(ctx, geo, s, look);
    if (geo.roof) fill(ctx, P(geo.roof), geo.roofColor);
  }

  // Raised lines and arches, as brightness on black.
  function paintRelief(ctx, geo, s, look) {
    ctx.fillStyle = '#000';
    ctx.fillRect(-40, 0, geo.L + 80, geo.H + 60);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    (geo.creases || []).forEach((d, i) => stroke(ctx, P(d), `rgba(255,255,255,${i ? 0.24 : 0.48})`, i ? 1.5 : 2.2));
    (geo.doors || []).forEach((d) => stroke(ctx, P(d), '#000', 1.2));
  }

  let weaveTile = null;
  function weave(ctx) {
    if (!weaveTile) {
      weaveTile = canvas(8, 8);
      const c = weaveTile.getContext('2d');
      c.fillStyle = '#141519'; c.fillRect(0, 0, 8, 8);
      c.fillStyle = '#34373f'; c.fillRect(0, 0, 4, 4); c.fillRect(4, 4, 4, 4);
      c.fillStyle = '#4a4e58'; c.fillRect(1, 1, 2, 2); c.fillRect(5, 5, 2, 2);
    }
    const p = ctx.createPattern(weaveTile, 'repeat');
    p.setTransform(new DOMMatrix().scale(0.35));
    return p;
  }

  function shadeBody(geo, s, look, k, padX, top, W, H) {
    const layer = (paint) => {
      const c = canvas(W, H);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.setTransform(k, 0, 0, -k, padX * k, top * k);
      paint(x);
      return x.getImageData(0, 0, W, H).data;
    };
    const mask = layer((c) => fill(c, s.body, '#fff'));
    const albedo = layer((c) => paintAlbedo(c, geo, s, look));
    const lines = layer((c) => paintRelief(c, geo, s, look));
    const N = W * H;
    const A = new Float32Array(N), ridgeSrc = new Float32Array(N);
    for (let i = 0; i < N; i++) { A[i] = mask[i * 4 + 3] / 255; ridgeSrc[i] = lines[i * 4] / 255; }
    const er = Math.max(1, Math.round(2.8 * k)), cr = Math.max(1, Math.round(0.9 * k));
    const soft = boxBlur(boxBlur(A, W, H, er), W, H, er);
    const ridge = boxBlur(boxBlur(ridgeSrc, W, H, cr), W, H, cr);

    // The shoulder follows the bonnet and boot where they dip below the window line.
    const rawSh = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let y = 0;
      while (y < H && A[y * W + x] < 0.5) y++;
      rawSh[x] = y === H ? geo.belt : Math.max(geo.sill + 24, Math.min(geo.belt, top - y / k - 1));
    }
    const sr = Math.max(1, Math.round(9 * k));
    const shoulder = new Float32Array(W);
    for (let x = 0, sum = 0, n = 0, lo = 0, hi = 0; x < W; x++) {
      while (hi < Math.min(W, x + sr + 1)) { sum += rawSh[hi++]; n++; }
      while (lo < x - sr) { sum -= rawSh[lo++]; n--; }
      shoulder[x] = sum / n;
    }

    const relief = new Float32Array(N);
    const rows = [];
    for (let y = 0; y < H; y++) {
      const yc = top - (y + 0.5) / k;
      let used = false;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (soft[i] <= 0) continue;
        used = true;
        const xc = (x + 0.5) / k - padX;
        const sh = shoulder[x];
        const t = (yc - geo.sill) / (sh - geo.sill);
        const u = yc - sh;
        // Interpolated: stepping through the table shows as pinstripes in the reflections.
        const ft = clamp(t, 0, 0.99999) * 256, fi = ft | 0;
        let h = t >= 1 ? FLANK_LUT[256] - u * 0.07 - u * u * 0.0055 : FLANK_LUT[fi] + (FLANK_LUT[fi + 1] - FLANK_LUT[fi]) * (ft - fi);
        const e = clamp((soft[i] - 0.5) * 2, 0, 1);
        h += 4.3 * Math.sqrt(e * (2 - e));
        for (let a = 0; a < 2; a++) {
          const dx = xc - (a ? s.front : s.rear), dy = yc - geo.r;
          if (dy < -8 || dx > s.ar + 18 || dx < -s.ar - 18) continue;
          const off = Math.sqrt(dx * dx + dy * dy) - s.ar - 3.5;
          h += 1.15 * Math.exp(-(off * off) / 26);
        }
        relief[i] = h + ridge[i] * 1.7;
      }
      if (used) rows.push(y);
    }

    const out = new ImageData(W, H);
    const px = out.data;
    const step = Math.max(1, Math.round(k * 0.7)), inv = k / (2 * step);
    const finish = look.finish;
    const lx = -0.28, ly = 0.72, lz = 0.63;
    const hx = -0.15, hy = 0.41, hz = 0.9;
    const bright = luma(look.paint);
    const pearl = bright > 0.6 ? [110, 190, 255] : [190, 60, 255];
    const pale = smooth(0.55, 0.9, bright);
    let seed = 9;

    for (const y of rows) {
      const yc = top - (y + 0.5) / k;
      const low = 0.74 + 0.26 * smooth(geo.sill, geo.sill + 30, yc);
      for (let x = 0; x < W; x++) {
        const i = y * W + x, j = i * 4;
        if (!mask[j + 3]) continue;
        const left = i - Math.min(step, x), right = i + Math.min(step, W - 1 - x);
        const up = i - Math.min(step, y) * W, down = i + Math.min(step, H - 1 - y) * W;
        let nx = -(relief[right] - relief[left]) * inv, ny = -(relief[up] - relief[down]) * inv;
        // A neighbour outside the car has no surface: do not treat it as a cliff.
        if (soft[left] <= 0 || soft[right] <= 0) nx = 0;
        if (soft[up] <= 0 || soft[down] <= 0) ny = 0;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= len; ny /= len;
        const nz = 1 / len;
        const rx = 2 * nz * nx, ry = 2 * nz * ny;
        const env = ENV[((ry + 1) * 511.5) | 0] * (1 - 0.3 * Math.abs(rx));
        const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
        let spec = Math.max(0, nx * hx + ny * hy + nz * hz);
        spec *= spec; spec *= spec; spec *= spec; spec *= spec; spec *= spec; // ^32
        const xc = (x + 0.5) / k - padX;
        let ao = low;
        for (let a = 0; a < 2; a++) {
          const dx = xc - (a ? s.front : s.rear), dy = yc - geo.r;
          const off = Math.sqrt(dx * dx + dy * dy) - s.ar;
          if (off < 2.6) ao *= 0.5 + 0.5 * clamp(off / 2.6, 0, 1);
        }

        let r = albedo[j], g = albedo[j + 1], b = albedo[j + 2];
        if (finish === 'chrome') {
          const m = 30 + env * env * 255;
          r = m * (0.55 + r / 560); g = m * (0.55 + g / 560); b = m * (0.56 + b / 560);
          r += spec * 90; g += spec * 90; b += spec * 90;
        } else if (finish === 'matte') {
          const d = (0.56 + 0.5 * ndl) * ao;
          const sheen = env * 14 + 8;
          r = r * d + sheen; g = g * d + sheen; b = b * d + sheen + 2;
        } else {
          if (finish === 'metallic') {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            const flake = 1 + (((seed >> 16) & 255) / 255 - 0.5) * 0.22;
            r *= flake; g *= flake; b *= flake;
          } else if (finish === 'pearl') {
            const m = clamp(0.45 - ry * 1.1 + 0.25 * Math.sin(xc / 70 + yc / 30), 0, 1) * 0.55;
            r += (pearl[0] - r) * m; g += (pearl[1] - g) * m; b += (pearl[2] - b) * m;
          }
          const edge = 1 - nz;
          const mirror = (finish === 'gloss' ? 0.17 : 0.24) + 0.9 * edge * edge;
          const d = (0.5 - 0.14 * pale + (0.6 + 0.1 * pale) * ndl) * ao * (1 - mirror * 0.3);
          // Coloured paint tints a metallic reflection; a clear coat does not.
          const tintMix = finish === 'gloss' ? 0 : 0.6;
          const e = env * mirror * 255 * (0.55 + 0.45 * ao);
          const s1 = spec * (finish === 'metallic' ? 64 : 88);
          r = r * d + e * (1 - tintMix + (tintMix * r) / 180) + s1;
          g = g * d + e * (1 - tintMix + (tintMix * g) / 180) + s1;
          b = b * d + e * 1.04 * (1 - tintMix + (tintMix * b) / 180) + s1;
        }
        if (ny < -0.12 && yc < geo.sill + 34) { const warm = -ny * 26; r += warm; g += warm * 0.7; b += warm * 0.45; }
        // Soft shoulder instead of a hard clip, so white paint keeps its shape.
        px[j] = r > 214 ? 214 + (r - 214) * 0.42 : r;
        px[j + 1] = g > 214 ? 214 + (g - 214) * 0.42 : g;
        px[j + 2] = b > 214 ? 214 + (b - 214) * 0.42 : b;
        px[j + 3] = mask[j + 3];
      }
    }
    return out;
  }

  // ---------- vector layers ----------
  function paintDecal(ctx, geo, s, look) {
    const { decal, decalColor: c } = look;
    if (!decal) return;
    const L = geo.L, sill = geo.sill, mid = sill + (geo.belt - sill) * 0.45;
    ctx.fillStyle = c;
    const path = (d) => ctx.fill(P(d));
    if (decal === 1) {
      ctx.fillRect(-10, mid - 8, L + 20, 7);
      ctx.fillRect(-10, mid - 13, L + 20, 2.5);
    } else if (decal === 2) {
      path(`M ${L * 0.02} ${mid + 24} C ${L * 0.3} ${mid - 14} ${L * 0.55} ${sill + 4} ${L} ${sill + 14} L ${L} ${sill + 2} C ${L * 0.55} ${sill - 8} ${L * 0.28} ${mid - 28} ${L * 0.02} ${mid + 8} Z`);
      path(`M ${L * 0.08} ${mid + 30} C ${L * 0.3} ${mid} ${L * 0.5} ${mid - 8} ${L * 0.74} ${sill + 16} C ${L * 0.5} ${mid - 2} ${L * 0.3} ${mid + 8} ${L * 0.08} ${mid + 34} Z`);
    } else if (decal === 3) {
      ctx.fillRect(-10, 0, L + 20, mid + 4);
    } else if (decal === 4) {
      const x = L - geo.fo - 30, y = mid + 4;
      for (const [dy, len, h] of [[14, 190, 12], [0, 240, 14], [-15, 150, 11]]) {
        path(`M ${x + 40} ${y + dy + h} C ${x - len * 0.2} ${y + dy + h * 1.5} ${x - len * 0.4} ${y + dy - h * 0.2} ${x - len} ${y + dy + 2} C ${x - len * 0.5} ${y + dy - h * 0.2} ${x - len * 0.3} ${y + dy - h * 1.3} ${x + 40} ${y + dy - h} Z`);
      }
    } else if (decal === 5) {
      const cx = (s.front + s.rear) / 2 + 4, cy = mid + 4;
      dot(ctx, cx, cy, 24, c);
      dot(ctx, cx, cy, 20, luma(c) > 0.5 ? '#14161c' : '#ffffff');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(look.mirrored ? -1 : 1, -1);
      ctx.fillStyle = c;
      ctx.font = '800 29px "Saira Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('27', 0, 1.5);
      ctx.restore();
    } else if (decal === 6) {
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 8; j++)
          if ((i + j) % 2 === 0) { ctx.globalAlpha = Math.max(0, 1 - i / 15); ctx.fillRect(i * 9, sill + j * 9, 9, 9); }
      ctx.globalAlpha = 1;
    } else if (decal === 7) {
      for (const [x, w] of [[s.rear + 52, 22], [s.rear + 82, 10], [s.rear + 100, 4]])
        path(`M ${x} ${sill} L ${x + w} ${sill} L ${x + w + 58} ${geo.H + 10} L ${x + 58} ${geo.H + 10} Z`);
    }
  }

  const windowXs = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0);

  // ---------- the player at the wheel ----------
  // The side view picture of the character: its head from hair to chin, the head's middle, and how far
  // down the chest it is taken. All in picture pixels.
  const SITTER = { chin: 186, middle: 125, chest: 430 };

  // The character's head and shoulders, in car cm with y up. (x, top): the crown of the head; head: its height.
  function paintDriver(ctx, x, top, head, k) {
    const source = G.ART.get('hero-side');
    if (!source) return;
    const scale = head / SITTER.chin; // cm per picture pixel
    // In quarter-octave steps: the highway camera zooms smoothly, and a new copy for every size along
    // the way would push everything else out of the picture cache.
    const tall = 2 ** (Math.ceil(Math.log2(source.height * scale * k) * 4) / 4);
    const picture = G.ART.fitted('hero-side', Math.max(1, Math.round((tall * source.width) / source.height)), Math.max(1, Math.round(tall)));
    const part = picture.width / source.width;
    ctx.save();
    ctx.translate(x - SITTER.middle * scale, top);
    ctx.scale(scale, -scale);
    ctx.drawImage(picture, 0, 0, picture.width, SITTER.chest * part, 0, 0, source.width, SITTER.chest);
    ctx.restore();
  }

  // The top of the glass above x, so that a head fits under the roof.
  function roofAt(glass, geo, x) {
    const probe = canvas(1, 1).getContext('2d');
    for (let y = geo.H + 6; y > geo.belt; y -= 0.5) if (probe.isPointInPath(glass, x, y)) return y;
    return geo.belt + 26;
  }

  function paintGlass(ctx, geo, look, k) {
    const bottom = geo.belt - 8;
    const all = new Path2D();
    geo.glass.forEach((d) => all.addPath(P(d)));
    stroke(ctx, all, '#07080b', 5);
    fill(ctx, all, linear(ctx, 0, geo.H, 0, bottom, [[0, '#8aa3c4'], [0.22, '#4b607e'], [0.48, '#1c2636'], [0.62, '#2b3a52'], [0.66, '#0c111b'], [1, '#141d2c']]));
    ctx.save();
    ctx.clip(all);
    const widest = geo.glass.map(windowXs).reduce((a, b) => (Math.max(...b) > Math.max(...a) ? b : a));
    const lo = Math.min(...widest), hi = Math.max(...widest);
    let seatX = lo * 0.6 + hi * 0.4, crown = 0;
    if (look.driver) {
      // Sit where the whole head shows: ahead of any pillar across the window, or a little further
      // back if the roof is higher there.
      const pillar = (geo.pillars || []).flatMap(windowXs);
      const clear = pillar.length ? Math.max(...pillar) + 13 : lo + 18;
      if (pillar.some((x) => Math.abs(x - seatX - 2) < 14)) seatX = clear;
      crown = roofAt(all, geo, seatX + 2) - 1;
      for (let x = seatX - 2; x >= Math.max(clear, seatX - 24) && crown - geo.belt < 24; x -= 2) {
        const up = roofAt(all, geo, x + 2) - 1;
        if (up > crown + 0.5) { seatX = x; crown = up; }
      }
    }
    // Cabin: seat, driver and wheel, dim behind the glass.
    ctx.fillStyle = 'rgba(5,6,9,.86)';
    fill(ctx, P(`M ${seatX - 24} ${bottom} L ${seatX - 26} ${geo.belt + 17} C ${seatX - 26} ${geo.belt + 24} ${seatX - 15} ${geo.belt + 25} ${seatX - 13} ${geo.belt + 18} L ${seatX - 8} ${bottom} Z`), 'rgba(5,6,9,.9)');
    if (!look.driver) {
      fill(ctx, P(`M ${seatX - 14} ${bottom} C ${seatX - 12} ${geo.belt + 12} ${seatX - 5} ${geo.belt + 14} ${seatX + 3} ${geo.belt + 12} C ${seatX + 11} ${geo.belt + 6} ${seatX + 12} ${geo.belt} ${seatX + 14} ${bottom} Z`), 'rgba(9,10,14,.9)');
      dot(ctx, seatX + 1, geo.belt + 18, 8.6, 'rgba(8,9,13,.92)');
      dot(ctx, seatX + 3, geo.belt + 20, 6, tone(look.paint, -0.4, 0.5));
    }
    ctx.strokeStyle = 'rgba(5,6,9,.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(seatX + 31, geo.belt + 3, 5, 12, -0.35, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(seatX + 14, geo.belt + 2); ctx.lineTo(seatX + 30, geo.belt + 8); ctx.stroke();
    if (look.nitrous) { ctx.fillStyle = '#1b5fd0'; ctx.fillRect(seatX - 52, geo.belt, 20, 9); ctx.fillStyle = '#c9d2e0'; ctx.fillRect(seatX - 32, geo.belt + 3, 4, 3); }
    if (look.tint) { ctx.fillStyle = `rgba(3,5,11,${[0, 0.45, 0.82][look.tint]})`; ctx.fillRect(-20, 0, geo.L + 40, geo.H + 30); }
    if (look.driver) {
      // Head as large as life: under a low roof the chin drops behind the door. Tinted glass darkens it
      // less than the rest of the cabin, so you can still see it is you.
      const x = seatX + 2;
      paintDriver(ctx, x, crown, Math.max(22, Math.min(25, crown - geo.belt - 1)), k);
      if (look.tint) { ctx.fillStyle = `rgba(3,5,11,${[0, 0.16, 0.34][look.tint]})`; ctx.fillRect(x - 24, geo.belt - 8, 48, geo.H); }
    }
    // Sky caught in the glass: two soft slants.
    for (const [x, w, a] of [[seatX - 40, 20, 0.14], [seatX - 14, 6, 0.09], [seatX + 52, 34, 0.1]]) {
      ctx.fillStyle = linear(ctx, x, bottom, x + w + 34, geo.H, [[0, 'rgba(215,232,255,0)'], [0.55, `rgba(215,232,255,${a})`], [1, `rgba(215,232,255,${a * 1.6})`]]);
      ctx.beginPath();
      ctx.moveTo(x, bottom); ctx.lineTo(x + w, bottom); ctx.lineTo(x + w + 34, geo.H + 10); ctx.lineTo(x + 34, geo.H + 10);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(0, -1);
    stroke(ctx, all, 'rgba(255,255,255,.2)', 0.6);
    ctx.restore();
    (geo.pillars || []).forEach((d) => stroke(ctx, P(d), '#07080b', 5.5));
    // Window-line trim.
    ctx.save();
    ctx.beginPath(); ctx.rect(-10, 0, geo.L + 20, geo.belt + 1); ctx.clip();
    stroke(ctx, all, geo.chromeLine ? '#c9d2df' : '#1a1d25', 1.6);
    ctx.restore();
  }

  function mesh(ctx, path, geo) {
    stroke(ctx, path, 'rgba(0,0,0,.28)', 4.5);
    fill(ctx, path, '#050608');
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = 'rgba(160,172,196,.17)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    for (let x = -geo.H; x < geo.L + geo.H; x += 4) {
      ctx.moveTo(x, 0); ctx.lineTo(x + geo.H, geo.H);
      ctx.moveTo(x, geo.H); ctx.lineTo(x + geo.H, 0);
    }
    ctx.stroke();
    // Depth: the shadow of the surround falls across the top of the opening.
    for (const [dy, w, a] of [[-2.5, 6, 0.8], [-6, 7, 0.45], [-10, 8, 0.25]]) {
      ctx.save(); ctx.translate(-1.5, dy); stroke(ctx, path, `rgba(0,0,0,${a})`, w); ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(0, -0.9);
    stroke(ctx, path, 'rgba(255,255,255,.34)', 0.8);
    ctx.restore();
  }

  function headlamp(ctx, geo, look) {
    const path = P(geo.head);
    const [x, y] = geo.lamp;
    if (geo.headKind === 'amber') {
      fill(ctx, path, linear(ctx, 0, y + 8, 0, y - 8, [[0, '#ffe2a0'], [0.4, '#f09a20'], [1, '#8a3c00']]));
      ctx.save(); ctx.clip(path);
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 0.7;
      for (let i = x - 24; i < x + 16; i += 3) { ctx.beginPath(); ctx.moveTo(i, y - 12); ctx.lineTo(i + 3, y + 12); ctx.stroke(); }
      ctx.restore();
    } else {
      fill(ctx, path, linear(ctx, x - 24, y + 9, x + 12, y - 9, [[0, '#0d1018'], [0.35, '#3a4356'], [0.55, '#c3d0e4'], [0.7, '#57627a'], [1, '#141925']]));
      ctx.save(); ctx.clip(path);
      const lens = (cx, cy, r) => {
        dot(ctx, cx, cy, r + 1.1, '#cfd8e8');
        dot(ctx, cx, cy, r, radial(ctx, cx - r * 0.3, cy + r * 0.3, 0, r * 1.2, [[0, '#ffffff'], [0.25, look.xenon || '#bcd6f4'], [0.7, '#33415c'], [1, '#0a0d14']]));
        dot(ctx, cx - r * 0.35, cy + r * 0.4, r * 0.2, '#fff');
      };
      lens(x, y, 3.3);
      lens(x - 9.5, y - 2.4, 2.3);
      ctx.strokeStyle = look.xenon || '#eef6ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - 20, y - 4); ctx.quadraticCurveTo(x - 4, y - 8, x + 12, y - 5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.32)';
      ctx.fill(P(`M ${x - 26} ${y + 5} Q ${x - 6} ${y + 10} ${x + 16} ${y + 3} L ${x + 16} ${y + 6} Q ${x - 6} ${y + 14} ${x - 26} ${y + 8} Z`));
      ctx.restore();
    }
    stroke(ctx, path, '#090b10', 1.3);
  }

  function taillamp(ctx, geo) {
    const path = P(geo.tail);
    const [x, y] = geo.rear;
    fill(ctx, path, linear(ctx, 0, y + 18, 0, y - 16, [[0, '#ff5a5e'], [0.3, '#d8101c'], [0.55, '#8c0612'], [0.8, '#b80c18'], [1, '#4a0308']]));
    ctx.save(); ctx.clip(path);
    ctx.strokeStyle = 'rgba(255,170,160,.38)'; ctx.lineWidth = 0.8;
    for (let yy = y - 18; yy < y + 20; yy += 2.6) { ctx.beginPath(); ctx.moveTo(x - 30, yy); ctx.lineTo(x + 40, yy); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.fill(P(`M ${x - 30} ${y + 6} Q ${x} ${y + 14} ${x + 40} ${y + 6} L ${x + 40} ${y + 10} Q ${x} ${y + 19} ${x - 30} ${y + 10} Z`));
    ctx.restore();
    stroke(ctx, path, '#12040a', 1.3);
  }

  function lampRings(ctx, geo, look) {
    (geo.rings || []).forEach(([x, y, r]) => {
      const front = x > geo.L / 2;
      dot(ctx, x, y, r, '#0b0a10');
      if (front) dot(ctx, x, y, r * 0.82, radial(ctx, x - r * 0.3, y + r * 0.3, 0, r, [[0, '#ffffff'], [0.4, look.xenon || '#bcd6f4'], [1, '#2c3850']]));
      else {
        dot(ctx, x, y, r * 0.86, radial(ctx, x, y, 0, r, [[0, '#ffd0c4'], [0.22, '#ff3430'], [0.55, '#a5060f'], [0.78, '#ff2a30'], [1, '#6a0208']]));
        ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, TAU); ctx.strokeStyle = 'rgba(30,0,6,.7)'; ctx.lineWidth = r * 0.09; ctx.stroke();
      }
      dot(ctx, x - r * 0.3, y + r * 0.34, r * 0.17, 'rgba(255,255,255,.85)');
    });
  }

  // The unpainted bottom edges of the bumpers: a chin at the front, a valance with its fins at the back.
  function paintValance(ctx, geo, s, look) {
    const { sill } = geo, nose = geo.L;
    const [rx, ry] = s.rb;
    const plastic = (top) => linear(ctx, 0, top, 0, sill - 3, [[0, '#2b2e36'], [0.35, '#15161b'], [1, '#08090b']]);
    const edge = (d) => stroke(ctx, P(d), 'rgba(255,255,255,.24)', 0.75);
    ctx.save();
    ctx.clip(s.body);
    const x0 = s.front + s.dx - 2;
    const lipLine = `M ${x0 + 3} ${sill + 6} C ${x0 + 22} ${sill + 8} ${nose - 24} ${sill + 8.5} ${nose + 8} ${sill + 11}`;
    fill(ctx, P(`${lipLine} L ${nose + 8} ${sill - 12} L ${x0} ${sill - 12} Z`), plastic(sill + 11));
    edge(lipLine);
    const x1 = s.rear - s.dx + 1, tall = 12;
    const topLine = `M -12 ${ry + tall} L ${rx + 10} ${ry + tall - 1.5} C ${rx + 26} ${ry + tall - 4} ${x1 - 14} ${sill + 9} ${x1} ${sill + 8}`;
    fill(ctx, P(`${topLine} L ${x1} ${sill - 12} L -12 ${sill - 12} Z`), plastic(ry + tall));
    edge(topLine);
    ctx.restore();
  }

  function paintSoftTop(ctx, geo, s) {
    const top = P(geo.roof);
    ctx.save();
    ctx.clip(s.body);
    ctx.clip(top);
    fill(ctx, top, linear(ctx, 0, geo.H, 0, geo.belt, [[0, '#3a3b42'], [0.22, '#232429'], [1, '#121317']]));
    // Weave of the fabric, and the stitched bows underneath it.
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let x = 0; x < geo.L; x += 2.4) { ctx.moveTo(x, geo.belt - 4); ctx.lineTo(x + 18, geo.H + 8); }
    ctx.stroke();
    ctx.save(); ctx.translate(1, -3.2); stroke(ctx, P(geo.top), 'rgba(0,0,0,.5)', 1); ctx.restore();
    ctx.restore();
  }

  function paintDetails(ctx, geo, s, look) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paintValance(ctx, geo, s, look);
    const gapShine = (path, dark, light) => {
      stroke(ctx, path, dark, 0.85);
      ctx.save(); ctx.translate(1.05, -0.2); stroke(ctx, path, light, 0.55); ctx.restore();
    };
    ctx.save();
    ctx.clip(s.body);
    (geo.doors || []).forEach((d) => gapShine(P(d), 'rgba(0,0,0,.68)', 'rgba(255,255,255,.22)'));
    if (!geo.noBumperLines) {
      const y = geo.r + s.ar * 0.62;
      gapShine(P(`M ${s.front + s.ar * 0.82} ${y} L ${geo.lamp[0] - 14} ${geo.lamp[1] - 9}`), 'rgba(0,0,0,.5)', 'rgba(255,255,255,.2)');
      gapShine(P(`M ${s.rear - s.ar * 0.82} ${y} L ${geo.rear[0] + 14} ${geo.rear[1] - 13}`), 'rgba(0,0,0,.5)', 'rgba(255,255,255,.2)');
    }
    // Bonnet and boot shut lines, just inside the top edge.
    const [hx, hy] = geo.hood, [dx] = geo.deck;
    ctx.save();
    ctx.translate(0, -5.5);
    ctx.beginPath(); ctx.rect(hx - 44, hy - 30, geo.L - hx + 30, 90); ctx.rect(dx, hy - 30, 46, 120); ctx.clip();
    gapShine(P(geo.top), 'rgba(0,0,0,.4)', 'rgba(255,255,255,.18)');
    ctx.restore();
    (geo.seams || []).forEach((d) => gapShine(P(d), 'rgba(0,0,0,.55)', 'rgba(255,255,255,.18)'));
    // Arch lips.
    for (const ax of [s.rear, s.front]) {
      ctx.beginPath(); ctx.arc(ax, geo.r, s.ar + 0.7, -0.45, Math.PI + 0.45);
      ctx.strokeStyle = 'rgba(0,0,0,.72)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(ax, geo.r, s.ar + 1.9, 0.3, Math.PI - 0.3);
      ctx.strokeStyle = 'rgba(255,255,255,.24)'; ctx.lineWidth = 0.7; ctx.stroke();
    }
    ctx.restore();

    (geo.trim || []).forEach((d) => { stroke(ctx, P(d), '#15161b', 4.6); ctx.save(); ctx.translate(0, 1.4); stroke(ctx, P(d), 'rgba(255,255,255,.2)', 0.7); ctx.restore(); });
    (geo.chrome || []).forEach((d) => {
      const p = P(d);
      stroke(ctx, p, '#1a1d24', 9);
      stroke(ctx, p, linear(ctx, 130, 120, 260, 20, [[0, '#ffffff'], [0.4, '#8d96a8'], [0.65, '#f4f7ff'], [1, '#6b7388']]), 5.5);
    });
    (geo.vents || []).forEach((d) => mesh(ctx, P(d), geo));
    // Openings in the bumpers run right out to the silhouette, so they belong to it.
    if (geo.intake) {
      ctx.save();
      ctx.clip(s.body);
      geo.intake.forEach((d) => mesh(ctx, P(d), geo));
      ctx.restore();
    }
    if (geo.scoop) {
      const p = P(geo.scoop);
      fill(ctx, p, linear(ctx, 0, geo.hood[1] + 18, 0, geo.hood[1], [[0, tone(look.paint, 0.55)], [0.4, look.paint], [1, tone(look.paint, -0.35)]]));
      stroke(ctx, p, 'rgba(0,0,0,.55)', 0.9);
      if (geo.mouth) fill(ctx, P(geo.mouth), '#050608');
    }
    headlamp(ctx, geo, look);
    taillamp(ctx, geo);
    lampRings(ctx, geo, look);
    // Indicator on the front wing.
    ctx.save();
    ctx.clip(s.body);
    ctx.beginPath(); ctx.ellipse(s.front + s.ar * 0.66, geo.r + s.ar * 0.86, 3.4, 1.5, -0.6, 0, TAU);
    ctx.fillStyle = '#d8841c'; ctx.fill();
    ctx.restore();

    // Handles, filler flap and badge.
    for (const h of [geo.handle, geo.handle2]) {
      if (!h) continue;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(h[0] + 8, h[1] - 0.6, 9.4, 3.4, 0, 0, TAU); ctx.fill();
      fill(ctx, P(`M ${h[0] + 1} ${h[1] - 0.4} Q ${h[0] + 8} ${h[1] + 3.4} ${h[0] + 15} ${h[1] + 0.2} Q ${h[0] + 8} ${h[1] + 1} ${h[0] + 1} ${h[1] - 0.4} Z`), geo.chromeLine ? '#dfe6f2' : tone(look.paint, 0.45));
    }
    ctx.beginPath();
    ctx.arc(s.rear - 6, s.ar + geo.r + 9, 6, 0, TAU);
    ctx.strokeStyle = 'rgba(0,0,0,.38)'; ctx.lineWidth = 0.7; ctx.stroke();
    if (geo.badge) {
      const [text, x, y] = geo.badge;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(look.mirrored ? -1 : 1, -1);
      ctx.font = 'italic 800 8.5px "Saira Condensed", sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(text, 0.6, 0.6);
      ctx.fillStyle = luma(look.paint) > 0.6 ? '#2a2d36' : '#e8edf6';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }

  function paintMirror(ctx, geo, look) {
    const [x, y] = geo.mirror;
    fill(ctx, P(`M ${x - 4} ${y - 6} L ${x + 7} ${y - 6} L ${x + 3} ${y + 2} L ${x - 3} ${y + 2} Z`), '#0c0d12');
    const cap = P(`M ${x - 11} ${y} C ${x - 12} ${y + 10} ${x + 4} ${y + 12.5} ${x + 10} ${y + 5} L ${x + 9} ${y - 2} L ${x - 7} ${y - 2} Z`);
    fill(ctx, cap, linear(ctx, 0, y + 11, 0, y - 2, [[0, tone(look.paint, 0.75)], [0.3, tone(look.paint, 0.12)], [0.62, look.paint], [1, tone(look.paint, -0.55)]]));
    stroke(ctx, cap, 'rgba(0,0,0,.6)', 0.9);
    fill(ctx, P(`M ${x - 11} ${y} L ${x - 9} ${y + 6} L ${x - 7.5} ${y - 1} Z`), 'rgba(190,215,255,.7)');
  }

  // Sills, intercooler and exhaust. `photo` marks a body that is a picture: it has its stock parts
  // already, so only what has been added is painted.
  function paintLower(ctx, geo, s, look, photo) {
    const { sill } = geo;
    const x0 = s.rear + s.dx - 1, x1 = s.front - s.dx + 1;
    if (!photo) {
      const rocker = linear(ctx, 0, sill + 6, 0, sill, [[0, tone(look.paint, -0.42)], [0.35, tone(look.paint, -0.62)], [1, tone(look.paint, -0.82)]]);
      fill(ctx, P(`M ${x0} ${sill + 5.5} L ${x1} ${sill + 5.5} L ${x1 - 3} ${sill} L ${x0 + 3} ${sill} Z`), rocker);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x0, sill + 5.3, x1 - x0, 0.7);
    }

    const fx0 = s.front + s.dx - 3, nose = geo.L;
    if (look.intercooler) {
      const w = nose - 10 - fx0;
      ctx.save();
      // On a picture it sits in the car's own intake.
      if (photo) ctx.clip(G.PHOTO.intake(geo));
      else { ctx.fillStyle = '#07080b'; ctx.fillRect(fx0 + 5, sill + 3, w - 8, 14); }
      ctx.fillStyle = linear(ctx, 0, sill + 17, 0, sill + 4, [[0, '#eef2f9'], [1, '#6f7888']]);
      for (let x = fx0 + 7; x < nose - 3; x += 2.6) if (photo || x < fx0 + w - 5) ctx.fillRect(x, sill + 4.5, 1.1, photo ? 30 : 11);
      ctx.restore();
    }

    // A kit that is a whole picture, and a cut-out exhaust, have their pipes drawn in them already.
    if (photo && G.PHOTO.mouths(geo, look)) return;
    const pipes = { ctx, geo, s, linear, fill, stroke, P, dim: photo };
    if (!photo) EXHAUST.plumbing(pipes, look.exhaust);
    ctx.save();
    // A picture's body hides its pipes and silencer, and its factory tips just peek out behind the bumper.
    if (photo && !look.exhaust) {
      const outside = new Path2D();
      outside.rect(-80, -60, geo.L + 160, geo.H + 180);
      outside.addPath(s.body);
      ctx.clip(outside, 'evenodd');
    }
    EXHAUST.mouths(pipes, look.exhaust);
    ctx.restore();
  }

  // A roots or twin-screw blower standing through the bonnet.
  function paintBlower(ctx, geo) {
    const [x, y] = geo.hood;
    fill(ctx, P(`M ${x - 24} ${y - 2} L ${x - 20} ${y + 14} L ${x + 22} ${y + 14} L ${x + 24} ${y - 2} Z`), linear(ctx, 0, y + 14, 0, y - 2, [[0, '#f4f7fc'], [0.5, '#9aa2b2'], [1, '#4c525e']]));
    fill(ctx, P(`M ${x - 18} ${y + 14} L ${x - 14} ${y + 24} L ${x + 24} ${y + 24} L ${x + 18} ${y + 14} Z`), linear(ctx, 0, y + 24, 0, y + 14, [[0, '#f0475a'], [1, '#8c0c1c']]));
    ctx.fillStyle = '#0a0b0f';
    for (let i = 0; i < 3; i++) ctx.fillRect(x + 13 - i * 7, y + 17, 4, 4);
    ctx.fillStyle = '#2a2d36';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 18 + i * 7, y, 2.4, 12);
  }

  // The spoiler the car left the factory with.
  function paintWing(ctx, geo, look) {
    const [x, y] = geo.deck, kind = geo.wing;
    if (!kind || kind === 'none') return;
    const body = linear(ctx, 0, y + 46, 0, y, [[0, tone(look.paint, 0.6)], [0.3, tone(look.paint, 0.08)], [0.55, look.paint], [1, tone(look.paint, -0.5)]]);
    const blade = body;
    const draw = (d, style) => { const p = P(d); fill(ctx, p, style); stroke(ctx, p, 'rgba(0,0,0,.65)', 1); };
    const post = (px, h, lean) => draw(`M ${px} ${y - 2} L ${px + 6} ${y - 2} L ${px + 6 - lean} ${y + h} L ${px - lean} ${y + h} Z`, linear(ctx, px - 6, 0, px + 6, 0, [[0, '#3a3e49'], [1, '#101116']]));
    if (kind === 'lip') draw(`M ${x - 4} ${y - 1} L ${x - 7} ${y + 8} L ${x + 2} ${y + 7} L ${x + 32} ${y + 1} Z`, blade);
    else if (kind === 'duck') draw(`M ${x - 3} ${y - 2} L ${x - 9} ${y + 14} L ${x - 2} ${y + 14} C ${x + 10} ${y + 8} ${x + 26} ${y + 3} ${x + 44} ${y + 2} Z`, blade);
    else if (kind === 'roof') draw(`M ${x - 12} ${y + 3} L ${x - 8} ${y + 11} C ${x + 8} ${y + 15} ${x + 26} ${y + 16} ${x + 48} ${y + 14} L ${x + 30} ${y + 8} L ${x + 8} ${y + 2} Z`, blade);
    else if (kind === 'sport') { post(x + 8, 17, 3); post(x + 34, 15, 3); draw(`M ${x - 7} ${y + 14} L ${x - 8} ${y + 22} C ${x + 14} ${y + 24} ${x + 36} ${y + 21} ${x + 52} ${y + 16} L ${x + 36} ${y + 14} Z`, blade); }
    else if (kind === 'evo') { post(x + 16, 28, 9); post(x + 36, 26, 9); draw(`M ${x - 12} ${y + 26} L ${x - 8} ${y + 35} L ${x + 40} ${y + 34} L ${x + 44} ${y + 28} Z`, blade); draw(`M ${x - 14} ${y + 20} L ${x - 14} ${y + 38} L ${x - 6} ${y + 38} L ${x} ${y + 22} Z`, blade); }
    else if (kind === 'r34') { post(x + 18, 20, 5); post(x + 44, 18, 5); draw(`M ${x - 8} ${y + 17} L ${x - 6} ${y + 25} L ${x + 56} ${y + 21} L ${x + 56} ${y + 17} Z`, blade); draw(`M ${x - 10} ${y + 10} L ${x - 10} ${y + 29} L ${x - 2} ${y + 27} L ${x + 4} ${y + 12} Z`, blade); }
    else if (kind === 'r35') { post(x + 14, 14, 4); post(x + 40, 12, 4); draw(`M ${x - 3} ${y + 11} L ${x - 4} ${y + 19} C ${x + 18} ${y + 20} ${x + 40} ${y + 17} ${x + 58} ${y + 12} L ${x + 38} ${y + 10} Z`, blade); }
    else if (kind === 'hoop') draw(`M ${x - 1} ${y - 2} C ${x - 9} ${y + 28} ${x + 2} ${y + 34} ${x + 30} ${y + 31} C ${x + 56} ${y + 28} ${x + 68} ${y + 18} ${x + 76} ${y + 6} L ${x + 63} ${y + 5} C ${x + 56} ${y + 15} ${x + 46} ${y + 22} ${x + 30} ${y + 23} C ${x + 14} ${y + 24} ${x + 10} ${y + 18} ${x + 15} ${y + 1} Z`, body);
    else if (kind === 'rx') { post(x + 14, 14, 3); draw(`M ${x - 4} ${y + 8} L ${x - 2} ${y + 18} C ${x + 14} ${y + 22} ${x + 36} ${y + 18} ${x + 50} ${y + 8} L ${x + 40} ${y + 6} C ${x + 30} ${y + 13} ${x + 14} ${y + 15} ${x + 2} ${y + 9} Z`, blade); }
    else if (kind === 'swan') {
      draw(`M ${x + 34} ${y + 4} L ${x + 44} ${y + 4} C ${x + 38} ${y + 28} ${x + 36} ${y + 50} ${x + 14} ${y + 46} L ${x + 14} ${y + 41} C ${x + 28} ${y + 42} ${x + 30} ${y + 26} ${x + 34} ${y + 4} Z`, '#15161c');
      draw(`M ${x - 24} ${y + 40} C ${x - 4} ${y + 48} ${x + 28} ${y + 46} ${x + 38} ${y + 39} L ${x + 36} ${y + 36} C ${x + 18} ${y + 39} ${x - 6} ${y + 40} ${x - 24} ${y + 40} Z`, weave(ctx));
      draw(`M ${x - 28} ${y + 28} L ${x - 30} ${y + 50} L ${x - 18} ${y + 49} L ${x - 14} ${y + 32} Z`, body);
    }
  }

  function makeBody(geo, look, k) {
    const s = shape(geo);
    // A drag kit reaches well past the tail, so its sprite starts further back.
    const padX = Math.max(58, Math.ceil(G.PHOTO.overhang(geo, look)) + 6), top = geo.H + 66;
    const W = Math.ceil((geo.L + padX * 2) * k), H = Math.ceil((top + 8) * k);
    const c = canvas(W, H);
    const photo = G.PHOTO.ready(geo);
    const ctx = c.getContext('2d');
    if (photo) {
      G.PHOTO.paintBody(ctx, geo, s, look, k, padX, top);
      ctx.setTransform(k, 0, 0, -k, padX * k, top * k);
      // The driver shows above the door of an open car, or through the side window of a closed one.
      const seat = look.driver && G.PHOTO.seat(geo, look);
      if (seat) {
        const view = new Path2D();
        seat.clip.forEach(([x, y], i) => (i ? view.lineTo(x, y) : view.moveTo(x, y)));
        view.closePath();
        ctx.save();
        ctx.clip(view);
        paintDriver(ctx, seat.x, seat.top, seat.head, k);
        if (seat.glazed) { ctx.fillStyle = `rgba(6,10,20,${[0.3, 0.55, 0.84][look.tint]})`; ctx.fill(view); }
        ctx.restore();
      }
    } else {
      ctx.putImageData(shadeBody(geo, s, look, k, padX, top, W, H), 0, 0);
      ctx.setTransform(k, 0, 0, -k, padX * k, top * k);
      if (geo.roof) paintSoftTop(ctx, geo, s);
      paintGlass(ctx, geo, look, k);
      paintDetails(ctx, geo, s, look);
      // The outline goes on the bare shell: pipes and bonnet gear bolt on over it.
      stroke(ctx, s.body, 'rgba(4,5,9,.5)', 0.8);
    }
    paintLower(ctx, geo, s, look, photo);
    if (look.charger) paintBlower(ctx, geo);
    if (!photo) paintMirror(ctx, geo, look);
    paintWing(ctx, geo, look);
    return { c, padX, top, px: W * H };
  }

  // ---------- wheels ----------
  const RIM_RATIO = [0.65, 0.72, 0.79];
  const PLAIN = 6; // the drawn design that stands in for a photographed rim still on its way

  // colours may give the screws and the centre cap colours of their own.
  function spokes(ctx, style, R, color, colours) {
    const metal = radial(ctx, 0, 0, R * 0.12, R, [[0, tone(color, -0.3)], [0.35, color], [0.72, tone(color, 0.34)], [1, tone(color, -0.1)]]);
    const hub = R * 0.25, lip = R * 0.93;
    const n = (count, fn) => { for (let i = 0; i < count; i++) { ctx.save(); ctx.rotate((i * TAU) / count); fn(); ctx.restore(); } };
    // A spoke along +x with a dark undercut on one edge and a lit bevel on the other.
    const solid = (path) => {
      fill(ctx, path, metal);
      ctx.save();
      ctx.clip(path);
      ctx.translate(0, R * 0.045);
      stroke(ctx, path, 'rgba(255,255,255,.55)', R * 0.035);
      ctx.translate(0, -R * 0.09);
      stroke(ctx, path, 'rgba(0,0,0,.5)', R * 0.06);
      ctx.restore();
      stroke(ctx, path, 'rgba(0,0,0,.55)', R * 0.016);
    };
    const taper = (w0, w1, r1) => P(`M ${hub * 0.6} ${-w0} L ${r1} ${-w1} L ${r1} ${w1} L ${hub * 0.6} ${w0} Z`);
    const disc = (holes) => {
      dot(ctx, 0, 0, lip, metal);
      holes();
    };
    const hole = (x, y, rx, ry, rot) => {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
      ctx.fillStyle = '#07080b'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = R * 0.02; ctx.stroke();
    };
    if (style === 0) n(5, () => solid(P(`M ${hub * 0.5} ${-R * 0.19} C ${R * 0.5} ${-R * 0.09} ${R * 0.7} ${-R * 0.1} ${lip} ${-R * 0.17} L ${lip} ${R * 0.17} C ${R * 0.7} ${R * 0.1} ${R * 0.5} ${R * 0.09} ${hub * 0.5} ${R * 0.19} Z`)));
    else if (style === 1) n(6, () => solid(taper(R * 0.12, R * 0.085, lip)));
    else if (style === 2) {
      ctx.lineCap = 'round';
      n(10, () => {
        for (const d of [-0.44, 0.44]) {
          ctx.beginPath(); ctx.moveTo(hub * 0.8, 0); ctx.lineTo(Math.cos(d) * lip, Math.sin(d) * lip);
          ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = R * 0.085; ctx.stroke();
          ctx.strokeStyle = metal; ctx.lineWidth = R * 0.055; ctx.stroke();
        }
      });
    } else if (style === 3) n(5, () => { for (const a of [-0.2, 0.2]) { ctx.save(); ctx.rotate(a); solid(taper(R * 0.055, R * 0.062, lip)); ctx.restore(); } });
    else if (style === 4) n(5, () => solid(taper(R * 0.12, R * 0.17, R * 0.68)));
    else if (style === 5) disc(() => { n(10, () => hole(R * 0.64, 0, R * 0.2, R * 0.06, 0.5)); });
    else if (style === 6) n(10, () => solid(taper(R * 0.062, R * 0.048, lip)));
    else if (style === 7) disc(() => { n(8, () => hole(R * 0.6, 0, R * 0.14, R * 0.14, 0)); });
    else if (style === 8) n(7, () => solid(P(`M ${hub * 0.6} ${-R * 0.1} C ${R * 0.55} ${-R * 0.25} ${R * 0.85} ${-R * 0.23} ${lip} ${-R * 0.14} L ${lip} ${R * 0.14} C ${R * 0.85} ${R * 0.23} ${R * 0.55} ${R * 0.25} ${hub * 0.6} ${R * 0.1} Z`)));
    else if (style === 9) n(7, () => solid(P(`M ${hub * 0.6} ${-R * 0.075} L ${R * 0.55} ${-R * 0.055} L ${lip} ${-R * 0.27} L ${lip} ${-R * 0.17} L ${R * 0.66} 0 L ${lip} ${R * 0.17} L ${lip} ${R * 0.27} L ${R * 0.55} ${R * 0.055} L ${hub * 0.6} ${R * 0.075} Z`)));
    else if (style === 10) n(18, () => solid(taper(R * 0.028, R * 0.03, lip)));
    else if (style === 11) disc(() => { n(12, () => { ctx.save(); ctx.translate(R * 0.63, 0); ctx.rotate(0.75); hole(0, 0, R * 0.19, R * 0.045, 0); ctx.restore(); }); });
    else if (style === 13) n(6, () => { for (const a of [-0.14, 0.14]) { ctx.save(); ctx.rotate(a); solid(taper(R * 0.042, R * 0.05, lip)); ctx.restore(); } });
    else if (style === 12) n(5, () => solid(P(`M ${hub * 0.4} ${-R * 0.23} L ${lip} ${-R * 0.26} L ${lip} ${-R * 0.06} L ${R * 0.5} 0 L ${lip} ${R * 0.06} L ${lip} ${R * 0.26} L ${hub * 0.4} ${R * 0.23} Z`)));
    else if (style === 14) n(5, () => { for (const a of [-0.13, 0.13]) { ctx.save(); ctx.rotate(a); solid(P(`M ${hub * 0.6} ${-R * 0.06} Q ${R * 0.6} ${-R * 0.12} ${lip} ${-R * 0.045} L ${lip} ${R * 0.045} Q ${R * 0.6} ${-R * 0.02} ${hub * 0.6} ${R * 0.06} Z`)); ctx.restore(); } });
    else if (style === 15) n(9, () => solid(P(`M ${hub * 0.7} ${-R * 0.08} C ${R * 0.5} ${-R * 0.2} ${R * 0.75} ${-R * 0.05} ${lip * 0.96} ${R * 0.2} L ${lip * 0.9} ${R * 0.3} C ${R * 0.68} ${R * 0.1} ${R * 0.45} 0 ${hub * 0.7} ${R * 0.07} Z`)));
    else if (style === 16) disc(() => {
      const h = R * 0.115;
      for (let row = -5; row <= 5; row++) {
        for (let col = -5; col <= 5; col++) {
          const x = (col + (row & 1) / 2) * h * 1.86, y = row * h * 1.62, d = Math.hypot(x, y);
          if (d < R * 0.37 || d > R * 0.8) continue;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + TAU / 12; ctx.lineTo(x + Math.cos(a) * h * 0.82, y + Math.sin(a) * h * 0.82); }
          ctx.closePath();
          ctx.fillStyle = '#07080b'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = R * 0.016; ctx.stroke();
        }
      }
    });
    else if (style === 17) n(3, () => { solid(P(`M ${hub * 0.4} ${-R * 0.25} C ${R * 0.5} ${-R * 0.14} ${R * 0.7} ${-R * 0.2} ${lip} ${-R * 0.38} L ${lip} ${R * 0.38} C ${R * 0.7} ${R * 0.2} ${R * 0.5} ${R * 0.14} ${hub * 0.4} ${R * 0.25} Z`)); hole(R * 0.64, 0, R * 0.16, R * 0.045, 0); });
    else if (style === 18) n(5, () => solid(P(`M ${hub * 0.6} ${-R * 0.13} L ${R * 0.42} ${-R * 0.09} L ${lip} ${-R * 0.36} L ${lip} ${-R * 0.25} L ${R * 0.47} 0 L ${lip} ${R * 0.25} L ${lip} ${R * 0.36} L ${R * 0.42} ${R * 0.09} L ${hub * 0.6} ${R * 0.13} Z`)));
    else if (style === 19) {
      n(5, () => { for (const k of [-1, 1]) solid(P(`M ${hub * 0.6} ${k * R * 0.02} L ${lip} ${k * R * 0.05} L ${lip} ${k * R * 0.19} L ${hub * 0.6} ${k * R * 0.09} Z`)); });
      // Spokes that dive toward the hub: shade them darker the nearer the centre.
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      dot(ctx, 0, 0, lip, radial(ctx, 0, 0, hub, R * 0.82, [[0, 'rgba(0,0,0,.72)'], [1, 'rgba(0,0,0,0)']]));
      ctx.restore();
    } else if (style === 20) {
      ctx.lineCap = 'round';
      n(12, () => {
        for (const d of [-0.82, 0.82]) {
          ctx.beginPath(); ctx.moveTo(hub * 0.95, 0); ctx.lineTo(Math.cos(d) * lip, Math.sin(d) * lip);
          ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = R * 0.062; ctx.stroke();
          ctx.strokeStyle = metal; ctx.lineWidth = R * 0.038; ctx.stroke();
        }
      });
    } else if (style === 21) n(5, () => { solid(P(`M 0 ${-R * 0.34} L ${lip} 0 L 0 ${R * 0.34} Z`)); ctx.beginPath(); ctx.moveTo(hub, 0); ctx.lineTo(lip * 0.94, 0); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = R * 0.022; ctx.stroke(); });
    else if (style === 22) disc(() => {
      n(5, () => hole(R * 0.52, 0, R * 0.16, R * 0.11, 0));
      ctx.beginPath(); ctx.arc(0, 0, R * 0.75, 0, TAU); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = R * 0.03; ctx.stroke();
      n(18, () => { dot(ctx, R * 0.845, 0, R * 0.052, '#14161c'); dot(ctx, R * 0.838, -R * 0.008, R * 0.028, '#dfe4ee'); });
    });
    else if (style === 23) disc(() => {
      n(5, () => {
        const p = P(`M ${R * 0.34} 0 C ${R * 0.5} ${-R * 0.05} ${R * 0.64} ${-R * 0.33} ${R * 0.79} ${-R * 0.23} Q ${R * 0.89} 0 ${R * 0.79} ${R * 0.23} C ${R * 0.64} ${R * 0.33} ${R * 0.5} ${R * 0.05} ${R * 0.34} 0 Z`);
        fill(ctx, p, '#07080b');
        stroke(ctx, p, 'rgba(255,255,255,.4)', R * 0.024);
      });
    });
    // Hub: cap, lug nuts, centre badge.
    dot(ctx, 0, 0, hub * 1.14, radial(ctx, 0, 0, 0, hub * 1.14, [[0, tone(color, 0.2)], [0.75, color], [1, tone(color, -0.45)]]));
    const { screw, cap } = colours;
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 + 0.3, x = Math.cos(a) * hub * 0.74, y = Math.sin(a) * hub * 0.74;
      // Painted nuts are drawn fatter, so that the colour can be seen.
      dot(ctx, x, y, R * (screw ? 0.062 : 0.05), screw ? tone(screw, -0.55) : '#1a1d24');
      dot(ctx, x, y, R * (screw ? 0.045 : 0.028), screw || '#d9dee8');
    }
    dot(ctx, 0, 0, hub * (cap ? 0.5 : 0.4), cap ? radial(ctx, -hub * 0.2, -hub * 0.2, 0, hub * 0.7, [[0, tone(cap, 0.45)], [0.55, cap], [1, tone(cap, -0.5)]]) : '#14161c');
    dot(ctx, 0, 0, hub * 0.26, cap ? tone(cap, -0.3) : radial(ctx, 0, 0, 0, hub * 0.26, [[0, '#ff6a72'], [1, '#8c0c1c']]));
  }

  // The outer lip's width as a share of the rim. A painted one is wider, so that its colour reads.
  const lipWidth = (style, colours) => (style === 4 ? 0.27 : colours.lip ? 0.125 : 0.09);

  // A two-piece rim's ring of screws, put just inside the lip of a drawn rim whose screws have a colour.
  function boltRing(ctx, R, at, color, screw) {
    ctx.beginPath();
    ctx.arc(0, 0, R * at, 0, TAU);
    ctx.lineWidth = R * 0.11;
    ctx.strokeStyle = tone(color, -0.18);
    ctx.stroke();
    for (let i = 0; i < 20; i++) {
      const a = (i * TAU) / 20, x = Math.cos(a) * R * at, y = Math.sin(a) * R * at;
      dot(ctx, x, y, R * 0.045, tone(screw, -0.55));
      dot(ctx, x, y, R * 0.032, screw);
      dot(ctx, x - R * 0.01, y - R * 0.01, R * 0.011, 'rgba(255,255,255,.75)');
    }
  }

  // still: for a picture that will not turn, the smear used at speed is left out.
  function makeWheel(r, look, k, still) {
    const size = Math.ceil((r * 2 + 4) * k);
    const R = r * RIM_RATIO[look.rimSize];
    const colours = look.rimPaint || {};
    const photographed = look.wheel >= G.RIMS.FIRST;
    const photo = photographed ? G.RIMS.sprite(look.wheel - G.RIMS.FIRST, look.rimPaint) : null;
    const style = photographed ? PLAIN : look.wheel;
    const color = colours.spoke || look.rim;
    const layer = (paint) => {
      const c = canvas(size, size);
      const ctx = c.getContext('2d');
      ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
      paint(ctx);
      return c;
    };
    const ring = (ctx, radius, width, style) => { ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke(); };

    const base = layer((ctx) => {
      dot(ctx, 0, 0, r, '#050506');
      dot(ctx, 0, 0, r - 0.5, radial(ctx, 0, 0, R, r, [[0, '#0c0d10'], [0.16, '#1c1e23'], [0.55, '#2b2e35'], [0.82, '#1b1d22'], [1, '#08090b']]));
      // Light from the upper left over the sidewall, and the tread shoulder.
      ring(ctx, (r + R) / 2, (r - R) * 0.9, linear(ctx, -r, -r, r, r, [[0, 'rgba(255,255,255,.13)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.4)']]));
      ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = r * 0.018;
      for (let i = 0; i < 64; i++) {
        const a = (i * TAU) / 64;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 0.3), Math.sin(a) * (r - 0.3)); ctx.lineTo(Math.cos(a + 0.03) * (r - 2), Math.sin(a + 0.03) * (r - 2)); ctx.stroke();
      }
      ring(ctx, r - 2.3, 0.45, 'rgba(255,255,255,.12)');
      ring(ctx, R + (r - R) * 0.3, 0.5, 'rgba(255,255,255,.1)');
      if (r * k > 60 && !look.plain) {
        ctx.fillStyle = 'rgba(225,230,240,.42)';
        ctx.font = `800 ${(r - R) * 0.34}px "Saira Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const [text, centre] of [['REDLINE', -Math.PI / 2], ['R-SPEC', Math.PI / 2]]) {
          const radius = R + (r - R) * 0.55, pitch = ((r - R) * 0.3) / radius;
          [...text].forEach((ch, i) => {
            const a = centre + (i - (text.length - 1) / 2) * pitch * (centre < 0 ? 1 : -1);
            ctx.save();
            ctx.translate(Math.cos(a) * radius, Math.sin(a) * radius);
            ctx.rotate(a + (centre < 0 ? Math.PI / 2 : -Math.PI / 2));
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          });
        }
      }
      // Barrel, then the brake behind the spokes.
      dot(ctx, 0, 0, R, radial(ctx, R * 0.12, R * 0.18, R * 0.2, R * 1.1, [[0, '#1c1f27'], [0.75, '#090a0e'], [1, '#2a2e38']]));
      dot(ctx, 0, 0, R * 0.81, radial(ctx, -R * 0.35, -R * 0.35, 0, R * 1.3, [[0, '#e4e8ef'], [0.35, '#969daa'], [0.7, '#5b616d'], [1, '#2e323a']]));
      for (let i = 0; i < 5; i++) ring(ctx, R * (0.46 + i * 0.075), 0.35, 'rgba(0,0,0,.2)');
      for (let i = 0; i < 24; i++) {
        const a = (i * TAU) / 24, rr = R * (i % 2 ? 0.7 : 0.58);
        dot(ctx, Math.cos(a) * rr, Math.sin(a) * rr, R * 0.028, '#22252c');
      }
      dot(ctx, 0, 0, R * 0.42, radial(ctx, -R * 0.15, -R * 0.15, 0, R * 0.55, [[0, '#6a707d'], [1, '#22252d']]));
      // Caliper.
      const a0 = Math.PI * 0.76, a1 = Math.PI * 1.3;
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, 0, R * 0.69, a0, a1);
      ctx.lineWidth = R * 0.27; ctx.strokeStyle = tone(look.caliper, -0.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R * 0.71, a0 + 0.03, a1 - 0.03);
      ctx.lineWidth = R * 0.18; ctx.strokeStyle = linear(ctx, -R, -R * 0.6, -R * 0.3, R * 0.7, [[0, tone(look.caliper, 0.45)], [0.45, look.caliper], [1, tone(look.caliper, -0.3)]]); ctx.stroke();
      for (const a of [a0 + 0.22, (a0 + a1) / 2, a1 - 0.22]) dot(ctx, Math.cos(a) * R * 0.71, Math.sin(a) * R * 0.71, R * 0.04, tone(look.caliper, -0.55));
    });

    const face = layer((ctx) => {
      if (photo) {
        // The photograph is the whole rim: face, screws, lip and cap.
        const d = R * 2.08, px = Math.round(d * k);
        ctx.drawImage(G.PHOTO.shrink(photo, px, px), -d / 2, -d / 2, d, d);
        return;
      }
      spokes(ctx, style, R * (style === 4 ? 0.98 : 1), color, colours);
      if (colours.screw) boltRing(ctx, R, 0.95 - lipWidth(style, colours), color, colours.screw);
    });
    // The spokes' shadow on the brake gives the wheel its depth.
    const shade = canvas(size, size);
    const sx = shade.getContext('2d');
    sx.drawImage(face, 0, 0);
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = 'rgba(0,0,0,.55)';
    sx.fillRect(0, 0, size, size);

    const rim = layer((ctx) => {
      if (photo) {
        // Only the tyre's bead, and a glint that stays put while the wheel turns under it.
        ring(ctx, R * 1.04 + 0.4, 0.9, '#060608');
        ctx.beginPath(); ctx.arc(0, 0, R * 0.98, Math.PI * 1.08, Math.PI * 1.42);
        ctx.lineWidth = R * 0.07; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.stroke();
        return;
      }
      const deep = style === 4;
      const width = R * lipWidth(style, colours);
      const lip = colours.lip || look.rim;
      ring(ctx, R - width / 2, width, linear(ctx, -R, -R, R, R, deep
        ? (colours.lip
          ? [[0, tone(lip, 0.85)], [0.3, tone(lip, -0.25)], [0.5, tone(lip, 0.6)], [0.72, tone(lip, -0.45)], [1, tone(lip, 0.35)]]
          : [[0, '#ffffff'], [0.3, '#8d96a6'], [0.5, '#f4f6fb'], [0.72, '#5b6270'], [1, '#c3cad6']])
        : [[0, tone(lip, 0.75)], [0.5, lip], [1, tone(lip, -0.5)]]));
      ring(ctx, R - width, R * 0.028, 'rgba(0,0,0,.6)');
      ring(ctx, R + 0.6, 1.3, linear(ctx, -R, -R, R, R, [[0, '#f4f7fd'], [0.45, '#6a7180'], [1, '#2c3039']]));
      ring(ctx, R + 1.6, 0.8, '#060608');
      ctx.beginPath(); ctx.arc(0, 0, R - width / 2, Math.PI * 1.08, Math.PI * 1.42);
      ctx.lineWidth = width * 0.5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    });

    const blur = canvas(still ? 1 : size, still ? 1 : size);
    if (!still) {
      const bx = blur.getContext('2d');
      bx.translate(size / 2, size / 2);
      bx.globalAlpha = 0.14;
      for (let i = 0; i < 16; i++) { bx.rotate(0.09); bx.drawImage(face, -size / 2, -size / 2); }
    }
    return { base, face, shade, rim, blur, size, px: size * size * 5 };
  }

  // ---------- public ----------
  function lookOf(build) {
    const p = build.parts || {};
    const geo = G.GEO[build.carId];
    return {
      paint: build.paint, finish: build.finish || 'gloss', tint: build.tint || 0, decal: build.decal || 0, decalColor: build.decalColor || '#f4f6fa',
      photoKit: build.photoKit || 0,
      // Single body parts and their materials, for the cars that have them.
      body: build.body || null,
      // The race and drag tyres have pictures of their own; the two road tyres look like any tyre.
      tyre: p.tires >= 3 ? 'drag' : p.tires === 2 ? 'race' : '',
      // The cars that are pictures wear no lettering on their wheels, whichever rim is fitted.
      plain: !!geo.photo,
      factoryWheel: !(build.wheel >= 0), wheel: build.wheel >= 0 ? build.wheel : geo.stockWheel || 0,
      // Colours are kept per rim design, -1 being the one the car came with.
      rimPaint: (build.rimPaint && build.rimPaint[build.wheel >= 0 ? build.wheel : -1]) || null, rim: build.rim || geo.stockRim || '#d0d4dc', rimSize: build.rimSize >= 0 ? build.rimSize : geo.stockSize === undefined ? 1 : geo.stockSize,
      caliper: build.caliper || geo.caliper || '#d8202c', caliperOwn: build.caliper || '', xenon: build.xenon || '', glow: build.glow || '',
      // A fitted roots or twin-screw blower sticks out; a centrifugal one hides under the bonnet.
      charger: p.induction === 5 && p.blower !== 3, exhaust: p.exhaust || 0, intercooler: p.intercooler || 0, nitrous: p.nitrous || 0,
      drop: (p.susp || 0) * 1.3 + (build.ride || 0) * 2.2,
    };
  }

  const bodyKey = (id, l, k) => ['b', id, l.driver || '', l.mirrored ? 'm' : '', l.paint, l.finish, l.tint, l.decal, l.decalColor, l.xenon, l.charger, l.exhaust, l.intercooler > 0, l.nitrous > 0, l.photoKit, G.BODY.key(l.body), G.BODY.ready(id), k].join();
  const wheelFor = (r, look, k) => remember(['w', r, look.wheel, look.rim, look.rimSize, look.caliper, look.plain, G.RIMS.key(look.rimPaint), G.RIMS.ready(), k].join(), () => makeWheel(r, look, k));

  function drawWheel(ctx, wheel, x, y, w, spin, blur) {
    ctx.save();
    const alpha = ctx.globalAlpha; // a car can be drawn see-through
    ctx.translate(x, y);
    ctx.drawImage(wheel.base, -w / 2, -w / 2, w, w);
    ctx.save();
    ctx.translate(w * 0.014, w * 0.022);
    ctx.rotate(spin);
    ctx.globalAlpha = alpha * (1 - blur * 0.7);
    ctx.drawImage(wheel.shade, -w / 2, -w / 2, w, w);
    ctx.restore();
    ctx.save();
    ctx.rotate(spin);
    ctx.globalAlpha = alpha * (1 - blur * 0.78);
    ctx.drawImage(wheel.face, -w / 2, -w / 2, w, w);
    if (blur > 0.02) { ctx.globalAlpha = alpha * blur; ctx.drawImage(wheel.blur, -w / 2, -w / 2, w, w); }
    ctx.restore();
    ctx.drawImage(wheel.rim, -w / 2, -w / 2, w, w);
    ctx.restore();
  }

  // The tyre pictures: outer radius as a share of the picture's width, and the hole as a share of that.
  const TYRES = { race: { outer: 0.4983, hole: 0.657 }, drag: { outer: 0.4977, hole: 0.483 } };

  // A wheel wearing whatever tyre is fitted: a race or drag tyre goes over it, the wheel shrunk until its
  // rim sits in the hole. r is the tyre's radius on screen, rim the share of it the wheel's own rim takes.
  function shod(ctx, set, x, y, w, r, rim, tyre, spin, blur) {
    const img = tyre ? G.ART.get('tyre-' + tyre) : null;
    if (!img) { drawWheel(ctx, set, x, y, w, spin, blur); return; }
    const { outer, hole } = TYRES[tyre], d = r / outer;
    drawWheel(ctx, set, x, y, w * Math.min(1, hole / rim), spin, blur);
    ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
  }

  /*
   * o: x = screen position of the rear bumper, ground = road line, s = logical px per cm,
   *    spin = wheel angle, speed (m/s), pitch (rad, + lifts the nose), brake, night, shadow
   */
  // How far a lowered car sits down, and the point its body tips about.
  const stance = (geo, s, look, o) => ({ drop: G.PHOTO.sag(geo, look) * o.s, px: o.x + ((s.front + s.rear) / 2) * o.s, py: o.ground - geo.r * o.s });

  // Where the mouths of the exhaust are on screen for a car drawn with these same options,
  // lowered and tipped with its body.
  function exhaust(build, o) {
    const geo = G.GEO[build.carId], look = lookOf(build), s = shape(geo);
    const { drop, px, py } = stance(geo, s, look, o);
    const c = Math.cos(-(o.pitch || 0)), n = Math.sin(-(o.pitch || 0));
    return (G.PHOTO.mouths(geo, look) || EXHAUST.openings(geo, s, look.exhaust)).map((m) => {
      const x = o.x + m.x * o.s - px, y = o.ground - m.y * o.s - py;
      return { x: px + x * c - y * n, y: py + drop + x * n + y * c, r: m.r * o.s, angle: Math.atan2(m.dx * n - m.dy * c, m.dx * c + m.dy * n) };
    });
  }

  // The fuel filler: on the rear quarter, above and just behind the back wheel. In cm, as the car is drawn.
  function fillerAt(build) {
    const geo = G.GEO[build.carId], s = shape(geo);
    return { x: s.rear - geo.r * 0.2, y: geo.r * 2 + 12 };
  }
  // The same on screen, for a car drawn with these options.
  function filler(build, o) {
    const geo = G.GEO[build.carId], look = lookOf(build), s = shape(geo), at = fillerAt(build);
    const { drop, px, py } = stance(geo, s, look, o);
    const c = Math.cos(-(o.pitch || 0)), n = Math.sin(-(o.pitch || 0));
    const x = o.x + at.x * o.s - px, y = o.ground - at.y * o.s - py;
    return { x: px + x * c - y * n, y: py + drop + x * n + y * c };
  }

  function drawCar(ctx, build, o) {
    const geo = G.GEO[build.carId];
    const look = lookOf(build);
    // o.driver seats the player in it; until the picture is in, the plain silhouette stands in.
    if (o.driver && G.ART.get('hero-side')) look.driver = 'player';
    // The caller has flipped the canvas, so lettering is flipped back to read the right way round.
    if (o.mirrored) look.mirrored = true;
    const s = shape(geo);
    const res = Math.abs(ctx.getTransform().a) || 1;
    const k = Math.round(o.s * res * 100) / 100;
    // Lighting is costed per pixel, so very large cars are shaded a little coarser and scaled up.
    // A picture only costs its size, so it stays sharp up to its own resolution.
    const photo = G.PHOTO.ready(geo);
    const bk = Math.min(k, photo ? G.PHOTO.ppc(geo, look) : 2.5);
    const body = remember(bodyKey(build.carId, look, bk), () => makeBody(geo, look, bk));
    const sc = o.s, x = o.x, g = o.ground;
    const X = (cm) => x + cm * sc, Y = (cm) => g - cm * sc;

    const oval = (cx, cy, rx, ry, stops) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      ctx.fillStyle = radial(ctx, 0, 0, 0, 1, stops);
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    if (o.shadow !== false) {
      oval(X(geo.L / 2), g, (geo.L / 2 + 24) * sc, 12 * sc, [[0, 'rgba(0,0,0,.72)'], [0.72, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']]);
      for (const ax of [s.rear, s.front]) oval(X(ax), g, geo.r * 1.05 * sc, 4.5 * sc, [[0, 'rgba(0,0,0,.85)'], [1, 'rgba(0,0,0,0)']]);
    }
    if (look.glow) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      oval(X(geo.L / 2), g - 2 * sc, geo.L * 0.52 * sc, 20 * sc, [[0, tone(look.glow, 0, 0.75)], [0.55, tone(look.glow, 0, 0.32)], [1, tone(look.glow, 0, 0)]]);
      ctx.restore();
    }

    const { drop, px, py } = stance(geo, s, look, o);
    const pivot = [px, py];
    // o.shake [x, y] rattles the body on its springs and leaves the wheels where they are.
    const [sx, sy] = o.shake || [0, 0];
    const tilt = () => { ctx.translate(pivot[0] + sx, pivot[1] + drop + sy); ctx.rotate(-(o.pitch || 0)); ctx.translate(-pivot[0], -pivot[1]); };

    // Wheel wells travel with the body.
    ctx.save();
    tilt();
    if (photo) G.PHOTO.wells(ctx, geo, look, X, Y, sc);
    else {
      for (const ax of [s.rear, s.front]) {
        ctx.fillStyle = radial(ctx, X(ax), Y(geo.r), geo.r * sc * 0.7, (s.ar + 1) * sc, [[0, '#010102'], [1, '#14161c']]);
        ctx.beginPath(); ctx.arc(X(ax), Y(geo.r), (s.ar + 0.6) * sc, Math.PI, 0); ctx.fill();
      }
    }
    ctx.restore();

    const blur = clamp(((o.speed || 0) - 7) / 18, 0, 1);
    // o.parked names a wheel that is standing still: the undriven one on a dyno.
    for (const axle of ['rear', 'front']) {
      const still = o.parked === axle;
      const turn = still ? 0 : (o.spin || 0) % TAU, haze = still ? 0 : blur;
      if (!photo) {
        const wheel = wheelFor(geo.r, look, k);
        shod(ctx, wheel, X(s[axle]), Y(geo.r), wheel.size / res, geo.r * sc, RIM_RATIO[look.rimSize], look.tyre, turn, haze);
      } else if (G.PHOTO.stockWheels(geo, look)) {
        const own = G.PHOTO.wheel(geo, axle, look, k);
        shod(ctx, own.set, X(own.x), Y(own.y), own.size * sc, G.PHOTO.tyre(geo, axle, look).r * sc, own.rim, look.tyre, turn, haze);
      } else {
        const at = G.PHOTO.tyre(geo, axle, look), wheel = wheelFor(at.r, look, k);
        shod(ctx, wheel, X(at.x), Y(at.y), wheel.size / res, at.r * sc, RIM_RATIO[look.rimSize], look.tyre, turn, haze);
      }
    }

    ctx.save();
    tilt();
    ctx.drawImage(body.c, X(-body.padX), Y(body.top), (body.c.width / bk) * sc, (body.c.height / bk) * sc);
    ctx.globalCompositeOperation = 'lighter';
    const flare = (cx, cy, r, color) => { ctx.fillStyle = radial(ctx, cx, cy, 0, r, [[0, color], [1, 'rgba(0,0,0,0)']]); ctx.fillRect(cx - r, cy - r, r * 2, r * 2); };
    const lit = G.PHOTO.lamps(geo, look);
    if (o.brake) flare(X(lit.rear[0]), Y(lit.rear[1]), 36 * sc, 'rgba(255,20,30,.95)');
    if (o.night) {
      const hx = X(lit.lamp[0]), hy = Y(lit.lamp[1]), tint = look.xenon || '#fff1cf';
      ctx.fillStyle = linear(ctx, hx, 0, hx + 420 * sc, 0, [[0, tone(tint, 0, 0.3)], [1, tone(tint, 0, 0)]]);
      ctx.beginPath(); ctx.moveTo(hx, hy - 3 * sc); ctx.lineTo(hx + 420 * sc, hy - 36 * sc); ctx.lineTo(hx + 420 * sc, g + 6 * sc); ctx.lineTo(hx, hy + 6 * sc); ctx.fill();
      flare(hx, hy, 24 * sc, tone(tint, 0, 0.9));
      flare(X(lit.rear[0]), Y(lit.rear[1]), 20 * sc, 'rgba(255,30,40,.6)');
    }
    ctx.restore();
  }

  // ---------- what the road gives back ----------
  const MIRROR_S = 0.36; // canvas px per cm the upside-down copy is drawn at: the highway's own scale
  const SQUASH = 0.55; // a road seen from the side shows little depth

  // The car upside down and fading, and the same shape in black for its shadow, kept for next time.
  function mirrorOf(build, res) {
    const geo = G.GEO[build.carId], look = lookOf(build);
    const key = ['m', bodyKey(build.carId, look, res), look.wheel, look.rim, look.rimSize, G.RIMS.key(look.rimPaint), G.RIMS.ready(), G.PHOTO.ready(geo), look.tyre].join();
    return remember(key, () => {
      const pad = 70; // cm, for kits that reach past the car
      const c = canvas((geo.L + pad * 2) * MIRROR_S * res, geo.H * MIRROR_S * SQUASH * res);
      const x = c.getContext('2d');
      x.setTransform(res, 0, 0, -res * SQUASH, 0, 0);
      drawCar(x, build, { x: pad * MIRROR_S, ground: 0, s: MIRROR_S, shadow: false });
      const dark = canvas(c.width, c.height), d = dark.getContext('2d');
      d.drawImage(c, 0, 0);
      d.globalCompositeOperation = 'source-in';
      d.fillStyle = '#000';
      d.fillRect(0, 0, c.width, c.height);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = linear(x, 0, 0, 0, c.height, [[0, '#000'], [1, 'rgba(0,0,0,0)']]);
      x.fillRect(0, 0, c.width, c.height);
      return { c, dark, res, pad, px: c.width * c.height * 2 };
    });
  }

  /*
   * Goes under a car on a wet road, before the car itself. o: {x, ground, s} as for drawCar.
   * road: {reflect: 0..1, cast: {skew, len, alpha} or null}
   */
  function grounding(ctx, build, o, road) {
    const m = mirrorOf(build, Math.abs(ctx.getTransform().a) || 1);
    const k = o.s / MIRROR_S / m.res;
    const x = o.x - m.pad * o.s, w = m.c.width * k, h = m.c.height * k;
    const alpha = ctx.globalAlpha; // a car can be drawn see-through
    if (road.cast) {
      // The sun's shadow, leaning away from it.
      ctx.save();
      ctx.globalAlpha = alpha * road.cast.alpha;
      ctx.translate(x, o.ground);
      ctx.transform(1, 0, road.cast.skew, 1, 0, 0);
      ctx.drawImage(m.dark, 0, 0, w, (h * road.cast.len) / SQUASH);
      ctx.restore();
    }
    ctx.globalAlpha = alpha * road.reflect;
    ctx.drawImage(m.c, x, o.ground + 1, w, h);
    ctx.globalAlpha = alpha;
  }

  /* Fit a car into a canvas element, sized in CSS pixels, at device resolution. */
  function preview(el, build, opts) {
    const o = opts || {};
    const w = el.clientWidth || el.width, h = el.clientHeight || el.height;
    if (!w || !h) return;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * (o.zoom || 1));
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const geo = G.GEO[build.carId];
    // Room for whatever a kit hangs out past the margin behind the tail, or past the nose.
    const look = lookOf(build);
    const over = Math.max(0, G.PHOTO.overhang(geo, look) - 22), beyond = Math.max(0, G.PHOTO.nose(geo, look) - 14);
    const s = Math.min(w / (geo.L + 44 + over + beyond), h / (geo.H + 46));
    drawCar(ctx, build, { x: (w - (geo.L - over + beyond) * s) / 2, ground: h - 9 * s, s, spin: 0.3 });
  }

  // One stationary wheel for the menus. fresh: painted for this call alone, for a picker that changes
  // colour many times a second and would otherwise crowd everything else out of the sprite store.
  function wheelIcon(ctx, x, y, r, build, fresh) {
    const res = Math.abs(ctx.getTransform().a) || 1;
    const geo = G.GEO[build.carId], look = lookOf(build);
    let set, size, rim = RIM_RATIO[look.rimSize];
    if (G.PHOTO.ready(geo) && G.PHOTO.stockWheels(geo, look)) {
      const per = r / G.PHOTO.tyre(geo, 'rear', look).r; // logical px per cm for a tyre of radius r
      const own = G.PHOTO.wheel(geo, 'rear', look, per * res, fresh);
      set = own.set;
      size = own.size * per;
      rim = own.rim;
    } else {
      set = fresh ? makeWheel(r, look, res, true) : wheelFor(r, look, res);
      size = set.size / res;
    }
    shod(ctx, set, x, y, size, r, rim, look.tyre, 0.3, 0);
    // iOS is slow to free canvases, and a dragged colour picker makes a new set every frame.
    if (fresh) for (const layer of [set.base, set.face, set.shade, set.rim, set.blur]) layer.width = 0;
  }

  G.RENDER = { drawCar, grounding, exhaust, filler, fillerAt, preview, wheelIcon, lookOf, shape, tone, canvas, linear, radial, remember, decal: paintDecal, clear: () => { cache.clear(); cached = 0; } };
})(window.G = window.G || {});
