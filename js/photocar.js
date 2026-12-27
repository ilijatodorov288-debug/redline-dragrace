/*
 * Cars drawn from a photo-real side view instead of the vector painter. The PNG is used as supplied and
 * cut into layers when it loads: the body with its wheel arches open, what shows behind the wheels, and
 * for each wheel what turns (spokes and hub) apart from what does not (tyre, brake, rim ring). A body kit
 * is a transparent overlay laid on that body, resprayed with it.
 */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // Everything here is measured on the picture, in its own pixels.
  const CARS = {
    aventador: {
      src: 'img/aventador.png',
      x0: 38, ground: 646.6, ppc: 4.389, // the tail tip, the road, and pixels per cm of the 4.78 m car
      paint: '#f55a06', // the factory colour, which shows the picture untouched
      base: [245, 78, 2], // the middle of its body orange, the reference for a respray
      wheels: {
        rear: {
          hub: [390, 475.2], rim: [383.6, 475.8], tyre: [384.4, 475.2, 171.8], ring: 130,
          bolts: -131, // degrees to the first of the five wheel bolts
          // Each spoke: the angle of its pair, which side, and how far its two edges sit off the template.
          spokes: [[48.55, -1, -1, 1.4], [48.55, 1, 0.8, -1.8], [117.8, -1, -0.4, 3.4], [117.8, 1, 1.6, -1.2], [192.75, -1, -2.2, 1.4], [192.75, 1, 2.2, 0.8], [266.2, -1, 0.4, 3.8], [266.2, 1, 0.7, -3.6], [335.45, -1, -2, 0.8], [335.45, 1, 1.6, -3.2]],
          // The inner edge of the wheel arch, where the paint starts.
          arch: [[542, 660], [542, 590], [549, 570], [554, 555], [559, 539], [564, 523], [567, 507], [570, 491], [567, 475], [563, 460], [559, 444], [554, 430], [550, 415], [544, 401], [538, 386], [531, 373], [523, 359], [513, 346], [502, 336], [489, 326], [476, 317], [461, 310], [447, 304], [431, 300], [416, 297], [400, 294], [384, 293], [368, 293], [352, 294], [336, 296], [320, 299], [304, 304], [288, 309], [274, 317], [260, 327], [251, 335], [238, 353], [229, 367], [222, 381], [215, 396], [210, 412], [205, 427], [201, 443], [201, 459], [200, 475], [201, 491], [203, 507], [206, 523], [215, 548], [224, 580], [232, 660]],
        },
        front: {
          hub: [1675, 480.2], rim: [1676.4, 480.4], tyre: [1673.7, 483.1, 163.2], ring: 127.5,
          bolts: -110,
          spokes: [[69.9, -1, -2.8, 2], [69.9, 1, 0.8, -3.2], [140.5, -1, -1.8, -2], [140.5, 1, 1.2, 0.2], [214, -1, -1.8, 2.2], [214, 1, 1, -1.4], [285.2, -1, -2.1, 1.4], [285.2, 1, -0.6, -0.6], [355.65, -1, 0.2, -0.2], [355.65, 1, 0.8, -1.2]],
          arch: [[1835, 660], [1835, 590], [1839, 570], [1844, 555], [1847, 546], [1851, 531], [1852, 514], [1852, 499], [1851, 483], [1850, 468], [1848, 452], [1844, 437], [1840, 423], [1835, 408], [1828, 394], [1820, 380], [1812, 367], [1801, 355], [1790, 344], [1778, 334], [1765, 325], [1751, 317], [1736, 311], [1721, 306], [1706, 302], [1690, 300], [1674, 299], [1658, 299], [1641, 300], [1626, 303], [1610, 308], [1595, 314], [1580, 321], [1567, 330], [1554, 340], [1542, 352], [1532, 364], [1524, 379], [1518, 393], [1513, 408], [1508, 423], [1505, 438], [1502, 453], [1500, 468], [1498, 483], [1497, 499], [1497, 514], [1499, 530], [1504, 545], [1512, 570], [1518, 590], [1518, 660]],
        },
      },
      // Where options go: carbon trim, the carbon bonnet, and the front intake an intercooler shows in.
      trim: [
        [[1326, 212], [1360, 201], [1420, 212], [1445, 233], [1428, 245], [1405, 262], [1395, 300], [1362, 309], [1352, 296], [1380, 262], [1345, 250], [1328, 232]],
        [[556, 574], [1490, 567], [1500, 587], [548, 590]],
      ],
      bonnet: [[1622, 252], [1712, 262], [1890, 311], [1886, 338], [1760, 298], [1640, 282]],
      intake: [[2040, 437], [2090, 447], [2064, 456], [2052, 492], [2076, 534], [2012, 537], [2004, 527]],
      bottle: [176, 94], // cm: a nitrous bottle seen through the rear quarter glass
      // Overlay n is img/<car>-kit<n>.png. u, v is where its corner sits on the picture, in picture pixels
      // (negative is behind the tail); `clear` is how far its lowest part stands off the road, in cm; `keep`
      // are discs [u, v, r] a respray must leave alone: the brass on the wheelie bar wheels.
      kits: [
        { name: 'Carbon Aero', price: 5000, u: 35, v: 442, clear: 5.8 },
        { name: 'Ducktail & Blades', price: 7500, u: 37, v: 165, clear: 7.7 },
        { name: 'Widebody GT', price: 15000, u: -14, v: 48, clear: 5.6 },
        { name: 'Time Attack', price: 18000, u: -60, v: 4, clear: 4.9 },
        { name: 'Carbon Widebody', price: 22000, u: 31, v: 213, clear: 4.5 },
        { name: 'Drag Pack', price: 12000, u: -307, v: 181, clear: 7.7, keep: [[-227, 555, 48], [-121, 500, 36]] },
      ],
    },
  };

  // A spoke's outer and inner edge, in degrees from the middle of its pair, by radius.
  const AT = [30, 40, 60, 75, 90, 110, 140];
  const OUTER = [31, 30.3, 30, 27, 24.6, 22.2, 21];
  const INNER = [13, 15.5, 17.8, 18, 18, 17.6, 17.4];
  const HUB = 45; // inside this everything turns
  // Where the factory wheel's parts are, in picture pixels: the cap and bolts from the hub, the lip from
  // the rim's centre. The lip takes in the black barrel edge and the pinstripe round it.
  const CAP = 17, BOLT = [24.5, 4.5], LIP = [121, 139];

  const layers = {};
  let loading = null, dressing = null;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  const trace = (ctx, points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  // Halving first keeps thin lines and spokes from breaking up when a picture is drawn small.
  function shrink(src, w, h) {
    let from = src;
    while (from.width >= w * 2 && from.height >= h * 2) {
      const half = canvas(from.width / 2, from.height / 2);
      half.getContext('2d').drawImage(from, 0, 0, half.width, half.height);
      from = half;
    }
    const out = canvas(w, h);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, out.width, out.height);
    return out;
  }

  // ---------- loading and cutting ----------
  const decode = (blob) => (window.createImageBitmap ? createImageBitmap(blob) : still(blob));
  const still = (blob) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('not a picture'));
    img.src = URL.createObjectURL(blob);
  });
  const picture = (src) => fetch(src)
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then((bytes) => decode(new Blob([bytes], { type: src.endsWith('.webp') ? 'image/webp' : 'image/png' })));
  const missed = (what) => (e) => console.warn('car picture not loaded:', what, e.message);

  // A car or a kit that fails to load is left out: the car then draws without it.
  function load() {
    loading = loading || Promise.all(Object.entries(CARS).map(([id, car]) => picture(car.src)
      .then((img) => { layers[id] = cut(car, img); })
      .catch(missed(id))));
    return loading;
  }

  // Kits come after the cars, so that nothing waits on parts most cars are not wearing.
  function loadKits() {
    dressing = dressing || load().then(() => Promise.all(Object.entries(CARS).flatMap(([id, car]) => (layers[id] ? car.kits || [] : [])
      .map((kit, i) => picture(`img/${id}-kit${i + 1}.png`)
        .then((overlay) => { layers[id].kits[i + 1] = overlay; })
        .catch(missed(`${id} kit ${i + 1}`))))));
    return dressing;
  }

  function cut(car, img) {
    // A pixel in from the paint, so its soft edge stays with the body.
    const openings = Object.values(car.wheels).map((w) => w.arch.map(([x, y]) => {
      const d = Math.hypot(x - w.tyre[0], y - w.tyre[1]) || 1;
      return [x - (x - w.tyre[0]) / d, y - (y - w.tyre[1]) / d];
    }));
    const body = canvas(img.width, img.height);
    const bx = body.getContext('2d');
    bx.drawImage(img, 0, 0);
    bx.globalCompositeOperation = 'destination-out';
    openings.forEach((p) => { trace(bx, p); bx.fill(); });

    // What shows through each arch once the wheel is lifted out. The tyre is taken out whole, and dark
    // goes in behind it down to just under the hub, so a lowered body shows its wheel well and never a
    // shadow of the tyre below the road.
    const wells = Object.values(car.wheels).map((w, i) => {
      const xs = openings[i].map((p) => p[0]), ys = openings[i].map((p) => p[1]);
      const u = Math.floor(Math.min(...xs)), v = Math.floor(Math.min(...ys));
      const c = canvas(Math.ceil(Math.max(...xs)) - u, Math.ceil(Math.max(...ys)) - v);
      const x = c.getContext('2d');
      x.translate(-u, -v);
      trace(x, openings[i]);
      x.clip();
      x.drawImage(img, 0, 0);
      const [tx, ty, r] = w.tyre;
      x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.arc(tx, ty, r + 3.5, 0, TAU); x.fill();
      x.globalCompositeOperation = 'destination-over';
      x.fillStyle = '#050506';
      x.fillRect(u, v, c.width, ty + 82 - v);
      return { c, u, v };
    });
    return { body, wells, wheels: { rear: cutWheel(img, car.wheels.rear), front: cutWheel(img, car.wheels.front) }, kits: {} };
  }

  const between = (x, xs, ys) => {
    let i = 1;
    while (i < xs.length - 1 && x > xs[i]) i++;
    return ys[i - 1] + (ys[i] - ys[i - 1]) * clamp((x - xs[i - 1]) / (xs[i] - xs[i - 1]), 0, 1);
  };

  function cutWheel(img, w) {
    const [tx, ty, tr] = w.tyre;
    const cx = Math.round(w.hub[0]), cy = Math.round(w.hub[1]);
    const half = Math.ceil(tr + Math.hypot(tx - cx, ty - cy)) + 4, size = half * 2;
    const ox = cx - half, oy = cy - half;
    const circle = (x, px, py, r) => { x.moveTo(px + 0.5 + r, py + 0.5); x.arc(px + 0.5, py + 0.5, r, 0, TAU); };
    const crop = (shape) => {
      const c = canvas(size, size);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(-ox, -oy);
      x.beginPath();
      shape(x);
      x.clip('evenodd');
      x.drawImage(img, 0, 0);
      return c;
    };
    const tyre = (x) => circle(x, tx, ty, tr + 2.5);
    const base = crop(tyre);
    const ring = crop((x) => { tyre(x); circle(x, w.rim[0], w.rim[1], w.ring); });

    // How much of each pixel belongs to the part that turns. The spokes' centre slides from the hub to
    // the rim's own centre on the way out: the picture sees the wheel very slightly from the side.
    const centre = (r0) => {
      const f = clamp((r0 - 30) / 100, 0, 1);
      return [w.hub[0] + (w.rim[0] - w.hub[0]) * f, w.hub[1] + (w.rim[1] - w.hub[1]) * f];
    };
    const cover = new Float32Array(size * size);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const u = ox + i, v = oy + j;
        const r0 = Math.hypot(u - w.hub[0], v - w.hub[1]);
        const out = clamp(w.ring + 7 - Math.hypot(u - w.rim[0], v - w.rim[1]), 0, 1);
        if (!out) continue;
        const [gx, gy] = centre(r0);
        const r = Math.hypot(u - gx, v - gy), th = Math.atan2(v - gy, u - gx) / RAD;
        let c = clamp(HUB + 0.5 - r0, 0, 1);
        if (r > 30) {
          for (const [pair, side, dOuter, dInner] of w.spokes) {
            const a = pair + side * between(r, AT, OUTER) + dOuter, b = pair + side * between(r, AT, INNER) + dInner;
            const off = Math.abs((((th - (a + b) / 2) % 360) + 540) % 360 - 180);
            c = Math.max(c, clamp((Math.abs(a - b) / 2 - off) * RAD * r + 1.6, 0, 1));
          }
        }
        cover[j * size + i] = c * out;
      }
    }

    const bx = base.getContext('2d');
    const still = bx.getImageData(0, 0, size, size);
    const src = new Uint8ClampedArray(still.data);
    const face = canvas(size, size);
    const turning = new ImageData(new Uint8ClampedArray(src), size, size);
    for (let p = 0; p < cover.length; p++) turning.data[p * 4 + 3] = src[p * 4 + 3] * cover[p];
    face.getContext('2d').putImageData(turning, 0, 0);

    // Behind a spoke there is brake disc, caliper or barrel. Each side of it is mirrored in along the
    // circle, which keeps the disc's drilling looking like drilling where a plain blend would streak it.
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const p = j * size + i;
        if (cover[p] <= 0.02) continue;
        const u = ox + i, v = oy + j;
        const r0 = Math.hypot(u - w.hub[0], v - w.hub[1]);
        if (r0 <= HUB) { still.data.set([12, 13, 16], p * 4); continue; }
        const [gx, gy] = centre(r0);
        const r = Math.hypot(u - gx, v - gy), th = Math.atan2(v - gy, u - gx);
        const sides = [-1, 1].map((dir) => {
          const at = (n) => {
            const t = th + (dir * n) / r;
            return (Math.round(gy + r * Math.sin(t)) - oy) * size + Math.round(gx + r * Math.cos(t)) - ox;
          };
          const clear = (q) => q >= 0 && q < cover.length && !cover[q];
          for (let n = 1; n < 70; n++) {
            if (!clear(at(n))) continue;
            const mirrored = [2 * n, n + 2, n].map(at).find(clear);
            return { q: mirrored, n };
          }
          return null;
        }).filter(Boolean);
        if (!sides.length) continue;
        const [a, b = sides[0]] = sides;
        const t = clamp((a.n / (a.n + b.n) - 0.35) / 0.3, 0, 1);
        for (let c = 0; c < 3; c++) still.data[p * 4 + c] = src[a.q * 4 + c] * (1 - t) + src[b.q * 4 + c] * t;
      }
    }
    bx.putImageData(still, 0, 0);
    return { base, face, ring, blur: smear(face), size, cx, cy };
  }

  // The turning part at speed: laid over itself through a few degrees.
  function smear(face) {
    const c = canvas(face.width, face.height);
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.globalAlpha = 0.14;
    for (let i = 0; i < 16; i++) { x.rotate(0.09); x.drawImage(face, -c.width / 2, -c.height / 2); }
    return c;
  }

  // ---------- respray ----------
  /*
   * Repaints the orange pixels of an ImageData. Each one is read as so much body colour plus so much
   * reflected white, and built again from the new colour with the same amounts, so every crease and
   * reflection in the picture survives. `paint` is a hex colour, an [r, g, b] or null to leave the colour
   * alone; `vinyl` is a second ImageData giving another colour where it is not clear.
   */
  function respray(image, base, paint, finish, vinyl) {
    const px = image.data, over = vinyl && vinyl.data;
    const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const solid = !paint ? null : Array.isArray(paint) ? paint : rgb(paint);
    let seed = 9;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const mn = Math.min(g, b);
      if (r < g || r < b || r < 18) continue;
      const hue = (60 * (g - b)) / (r - mn || 1);
      // Glints on orange paint run into yellow, so those count too.
      if (hue < -6 || hue > 66) continue;
      const orange = clamp(((r - mn) / r - 0.16) / 0.2, 0, 1) * clamp((66 - hue) / 10, 0, 1) * clamp((r - 18) / 25, 0, 1);
      const a = over ? over[i + 3] / 255 : 0;
      if (!orange || (!solid && !a)) continue;

      let R, Gn, B, amount = orange;
      if (solid) {
        [R, Gn, B] = solid;
        if (a) { R += (over[i] - R) * a; Gn += (over[i + 1] - Gn) * a; B += (over[i + 2] - B) * a; }
      } else {
        R = over[i]; Gn = over[i + 1]; B = over[i + 2];
        amount *= a;
      }
      let k = Math.max(0, r - b) / (base[0] - base[2]);
      // White light on the paint: what is left of the blue, and green above what orange alone would have.
      let w = Math.max(0, b - k * base[2]) + 0.55 * Math.max(0, g - (k * base[1] + (1 - k) * b));
      const light = (0.3 * R + 0.59 * Gn + 0.11 * B) / 255;
      let cr, cg, cb;
      if (finish === 'chrome') {
        const v = clamp(k + w / 110, 0, 1.6), m = 26 + v * v * 150;
        cr = m * (0.55 + R / 560); cg = m * (0.55 + Gn / 560); cb = m * (0.57 + B / 560);
      } else {
        if (finish === 'matte') { k = 0.8 + (k - 0.8) * 0.6; w *= 0.3; }
        let body = Math.pow(k, 1 - 0.45 * light);
        if (finish === 'metallic') {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          body *= 1 + (((seed >> 16) & 255) / 255 - 0.5) * 0.24;
          w = w * 1.15 + 5;
        }
        // Dark paint would swallow the shape: give the lit panels a sheen.
        const sheen = finish === 'matte' ? 0 : (1 - light) * 70 * Math.pow(Math.max(0, k - 0.55), 1.5);
        cr = R * body + sheen + w; cg = Gn * body + sheen + w; cb = B * body + sheen * 1.08 + w;
        if (finish === 'pearl') {
          const m = clamp(w / 90 + Math.max(0, k - 0.85) * 2.2, 0, 1) * 0.6;
          const to = light > 0.6 ? [110, 190, 255] : [190, 60, 255];
          cr += (to[0] - cr) * m; cg += (to[1] - cg) * m; cb += (to[2] - cb) * m;
        }
      }
      px[i] = r + (cr - r) * amount;
      px[i + 1] = g + (cg - g) * amount;
      px[i + 2] = b + (cb - b) * amount;
    }
  }

  // ---------- drawing ----------
  const ready = (geo) => !!(geo.photo && layers[geo.photo]);
  const toCm = (car, [u, v]) => [(u - car.x0) / car.ppc, (car.ground - v) / car.ppc];
  const outline = (car, points) => {
    const p = new Path2D();
    points.map((q) => toCm(car, q)).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  };

  const kits = (carId) => (CARS[carId] && CARS[carId].kits) || [];
  const fitted = (geo, look) => (look.photoKit ? kits(geo.photo)[look.photoKit - 1] : undefined);
  // How far a look's kit sticks out behind the tail, in cm.
  const overhang = (geo, look) => {
    const kit = fitted(geo, look);
    return kit ? Math.max(0, (CARS[geo.photo].x0 - kit.u) / CARS[geo.photo].ppc) : 0;
  };
  // How far the body drops, in cm. A low splitter limits it, or a kit car would sit through the road.
  const sag = (geo, look) => {
    const kit = fitted(geo, look);
    return Math.min(look.drop, 9) * (kit ? (kit.clear - 1) / 9 : 1);
  };

  // The body into the renderer's sprite: k canvas pixels per cm, the road `top` cm below its upper edge.
  function paintBody(ctx, geo, s, look, k, padX, top) {
    const car = CARS[geo.photo], L = layers[geo.photo], R = G.RENDER;
    // Where a picture whose corner is at u, v of the car's picture lands on the sprite, at its size.
    const place = (img, u, v) => {
      const w = Math.round((img.width * k) / car.ppc), h = Math.round((img.height * k) / car.ppc);
      return {
        src: w < img.width ? shrink(img, w, h) : img,
        x: Math.round((padX + (u - car.x0) / car.ppc) * k), y: Math.round((top + (v - car.ground) / car.ppc) * k), w, h,
      };
    };
    const draw = (c, p) => c.drawImage(p.src, p.x, p.y, p.w, p.h);
    const body = place(L.body, 0, 0);
    const kit = fitted(geo, look), over = kit && L.kits[look.photoKit];
    const layer = over && place(over, kit.u, kit.v);
    const car2canvas = (c) => c.setTransform(k, 0, 0, -k, padX * k, top * k);

    // Factory paint in gloss is the picture itself; another finish on it works from the picture's own orange.
    const own = look.paint.toLowerCase() === car.paint;
    const target = !own ? look.paint : look.finish === 'gloss' ? null : car.base;
    const carbonHood = look.carbon || look.hood === 3;
    if (!target && !look.decal && !carbonHood) {
      draw(ctx, body);
      if (layer) draw(ctx, layer);
    } else {
      const scratch = () => {
        const c = canvas(ctx.canvas.width, ctx.canvas.height);
        return c.getContext('2d', { willReadFrequently: true });
      };
      let vinyl = null;
      if (look.decal || carbonHood) {
        const v = scratch();
        car2canvas(v);
        R.steps.decal(v, geo, s, look);
        v.fillStyle = R.weave(v);
        if (look.carbon) car.trim.forEach((t) => v.fill(outline(car, t)));
        if (carbonHood) v.fill(outline(car, car.bonnet));
        vinyl = v.getImageData(0, 0, v.canvas.width, v.canvas.height);
      }
      const sprayed = (p) => {
        const work = scratch();
        draw(work, p);
        const image = work.getImageData(0, 0, work.canvas.width, work.canvas.height);
        respray(image, car.base, target, look.finish, vinyl);
        work.putImageData(image, 0, 0);
        ctx.drawImage(work.canvas, 0, 0);
      };
      sprayed(body);
      // The tail lamp has red in it that is not paint.
      ctx.save();
      car2canvas(ctx);
      ctx.clip(new Path2D(geo.tail));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      draw(ctx, body);
      ctx.restore();
      if (layer) {
        sprayed(layer);
        if (kit.keep) {
          ctx.save();
          ctx.beginPath();
          for (const [u, v, r] of kit.keep) {
            const x = (padX + (u - car.x0) / car.ppc) * k, y = (top + (v - car.ground) / car.ppc) * k;
            ctx.moveTo(x + (r / car.ppc) * k, y);
            ctx.arc(x, y, (r / car.ppc) * k, 0, TAU);
          }
          ctx.clip();
          draw(ctx, layer);
          ctx.restore();
        }
      }
    }

    ctx.save();
    car2canvas(ctx);
    ctx.globalCompositeOperation = 'source-atop';
    if (look.nitrous) {
      const [bx, by] = car.bottle;
      ctx.fillStyle = '#1b5fd0'; ctx.fillRect(bx, by, 17, 8);
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(bx + 1, by + 5.6, 15, 1.2);
      ctx.fillStyle = '#c9d2e0'; ctx.fillRect(bx + 17, by + 2.4, 4, 3.2);
    }
    if (look.tint) {
      ctx.fillStyle = `rgba(3,5,11,${[0, 0.45, 0.82][look.tint]})`;
      geo.glass.forEach((d) => ctx.fill(new Path2D(d)));
    }
    if (look.xenon) {
      const [lx, ly] = geo.lamp;
      ctx.clip(new Path2D(geo.head));
      ctx.fillStyle = R.radial(ctx, lx, ly, 0, 24, [[0, R.tone(look.xenon, 0.3, 0.9)], [1, R.tone(look.xenon, 0, 0.25)]]);
      ctx.fillRect(lx - 30, ly - 20, 60, 40);
    }
    ctx.restore();
  }

  function wells(ctx, geo, X, Y, sc) {
    const car = CARS[geo.photo];
    for (const { c, u, v } of layers[geo.photo].wells) {
      const [x, y] = toCm(car, [u, v]);
      ctx.drawImage(c, X(x), Y(y), (c.width / car.ppc) * sc, (c.height / car.ppc) * sc);
    }
  }

  // The wheels in the picture are the factory ones; any chosen wheel, colour or size is drawn by the renderer.
  const stockWheels = (geo, look) => look.factoryWheel && look.rim === geo.stockRim && look.rimSize === geo.stockSize;

  // Where an axle's tyre sits, in cm.
  function tyre(geo, axle) {
    const car = CARS[geo.photo], [u, v, r] = car.wheels[axle].tyre;
    const [x, y] = toCm(car, [u, v]);
    return { x, y, r: r / car.ppc };
  }

  // Which part each pixel of a factory wheel layer n pixels across is, four bytes a pixel in G.RIMS.PARTS
  // order. The layer that turns holds cap, bolts and spokes; of the two that stand still only the lip
  // can be painted.
  function factoryParts(w, L, turns, n) {
    const weights = new Uint8Array(n * n * 4), step = L.size / n, ox = L.cx - L.size / 2, oy = L.cy - L.size / 2;
    const soft = (v) => clamp(v / step + 0.5, 0, 1);
    const bolts = [0, 1, 2, 3, 4].map((i) => {
      const a = (w.bolts + i * 72) * RAD;
      return [w.hub[0] + BOLT[0] * Math.cos(a), w.hub[1] + BOLT[0] * Math.sin(a)];
    });
    for (let j = 0, p = 0; j < n; j++) {
      for (let i = 0; i < n; i++, p += 4) {
        const u = ox + (i + 0.5) * step - 0.5, v = oy + (j + 0.5) * step - 0.5, out = Math.hypot(u - w.rim[0], v - w.rim[1]);
        if (!turns) { weights[p + 1] = 255 * soft(out - LIP[0]) * soft(LIP[1] - out); continue; }
        const cap = soft(CAP - Math.hypot(u - w.hub[0], v - w.hub[1]));
        const bolt = Math.max(...bolts.map(([x, y]) => soft(BOLT[1] - Math.hypot(u - x, v - y)))) * (1 - cap);
        const lip = soft(out - LIP[0] - 3) * (1 - cap - bolt);
        weights[p] = 255 * Math.max(0, 1 - cap - bolt - lip);
        weights[p + 1] = 255 * lip;
        weights[p + 2] = 255 * bolt;
        weights[p + 3] = 255 * cap;
      }
    }
    return weights;
  }

  // A copy of a layer whose pixels can be read and written.
  function editable(layer) {
    const c = canvas(layer.width, layer.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(layer, 0, 0);
    return { c, x, image: x.getImageData(0, 0, c.width, c.height) };
  }

  // The factory wheel's layers [base, face, ring], at any one size, with its parts painted.
  function paintFactory(w, L, layers, paint) {
    if (!L.range) {
      L.range = G.RIMS.ranges(editable(L.face).image.data, factoryParts(w, L, true, L.size));
      L.range[1] = G.RIMS.ranges(editable(L.base).image.data, factoryParts(w, L, false, L.size))[1];
      L.weights = new Map();
    }
    const n = layers[0].width;
    if (!L.weights.has(n)) L.weights.set(n, [factoryParts(w, L, false, n), factoryParts(w, L, true, n)]);
    const [still, turning] = L.weights.get(n);
    return layers.map((layer, i) => {
      const { c, x, image } = editable(layer);
      G.RIMS.repaint(image.data, i === 1 ? turning : still, L.range, paint);
      x.putImageData(image, 0, 0);
      return c;
    });
  }

  // The picture's own wheel for one axle at k canvas pixels per cm, with where its hub sits and its size.
  // fresh: painted for this call alone and left out of the sprite store.
  function wheel(geo, axle, look, k, fresh) {
    const car = CARS[geo.photo], L = layers[geo.photo].wheels[axle], R = G.RENDER;
    const px = Math.max(8, Math.min(L.size, Math.round((L.size * k) / car.ppc)));
    const job = G.RIMS.key(look.rimPaint);
    const make = () => {
      const dyed = (layer) => {
        if (!look.caliperOwn) return layer;
        const { c, x, image } = editable(layer);
        respray(image, car.base, look.caliperOwn, 'gloss', null);
        x.putImageData(image, 0, 0);
        const keep = (shape) => {
          x.save();
          x.beginPath();
          shape();
          x.clip('evenodd');
          x.clearRect(0, 0, c.width, c.height);
          x.drawImage(layer, 0, 0);
          x.restore();
        };
        // The badge on the hub is gold and the pinstripe on the lip orange, but neither is caliper.
        const w = car.wheels[axle], n = c.width;
        keep(() => x.arc(n / 2, n / 2, 24, 0, TAU));
        keep(() => { x.rect(0, 0, n, n); x.arc(w.rim[0] - L.cx + n / 2, w.rim[1] - L.cy + n / 2, 119, 0, TAU); });
        return c;
      };
      // Painting after shrinking, so that a wheel the size of a thumbnail costs next to nothing.
      let [base, face, ring] = [dyed(L.base), dyed(L.face), L.ring].map((layer) => shrink(layer, px, px));
      if (job) [base, face, ring] = paintFactory(car.wheels[axle], L, [base, face, ring], look.rimPaint);
      return {
        base, face, rim: ring, blur: look.caliperOwn || job ? smear(face) : shrink(L.blur, px, px),
        shade: canvas(1, 1), size: px, px: px * px * 4,
      };
    };
    const set = fresh ? make() : R.remember(['pw', geo.photo, axle, look.caliperOwn, job, px].join(), make);
    const [x, y] = toCm(car, [L.cx, L.cy]);
    return { set, x, y, size: L.size / car.ppc };
  }

  const ppc = (geo) => CARS[geo.photo].ppc;
  const intake = (geo) => outline(CARS[geo.photo], CARS[geo.photo].intake);

  G.PHOTO = { load, loadKits, ready, paintBody, wells, wheel, stockWheels, tyre, ppc, intake, kits, overhang, sag, picture, shrink };
})(window.G = window.G || {});
