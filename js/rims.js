/*
 * Rims painted part by part, and the photographed ones. Those come as one picture with a tile
 * each, and a second picture saying which pixels are outer lip (red), screws (green) and centre cap
 * (blue); whatever is left of a rim is spokes. Painting a part keeps how light or dark each pixel was
 * against the rest of that part, so its creases, reflections and shadows stay.
 */
(function (G) {
  'use strict';
  const TILE = 284, COLS = 5;
  const FIRST = 24; // build.wheel from here up is a photographed rim
  const PARTS = [['spoke', 'Spokes'], ['lip', 'Outer lip'], ['screw', 'Screws'], ['cap', 'Center cap']];
  // In the picture's order, left to right and top to bottom.
  const LIST = [
    ['Chrome Spider', 4200], ['White Rocket', 2600], ['Black Gold', 3800], ['Red Ten', 3200], ['Bronze Six', 3400],
    ['Snow Mesh', 3600], ['Midnight Twin', 3100], ['Tri Silver', 2900], ['Night Turbine', 4000], ['Tangerine', 3300],
    ['Rose Lace', 4600], ['Brushed Dish', 2800], ['Black Five', 3000], ['Diamond', 4400], ['Purple Twist', 3700],
    ['Gold Vortex', 5200], ['White Seven', 2700], ['Gunmetal Knot', 3900], ['Five Hole', 3000], ['Thirteen', 4800],
    ['Wave Three', 3500], ['Chrome Star', 3300], ['Copper Rays', 3800], ['Red Fang', 4100], ['Gear Dish', 3900],
    ['Ice Lattice', 4300], ['Gold Lock', 4700], ['Blade Eight', 3600], ['Red Lock', 4200], ['Rally White', 2500],
    ['Violet Edge', 3700], ['Block Cross', 3400], ['Split Arrow', 3200], ['Blue Halo', 4000], ['Silver Web', 4500],
    ['Champagne V', 3500], ['Black Lock', 4100], ['Cobalt Hook', 4400], ['Bronze Hex', 4600], ['Carbon Aero', 5600],
    ['Silver Fan', 3800],
  ];

  let sheets = null, loading = null;
  const cut = new Map(); // tile number -> its pixels, part weights and tone ranges

  function load() {
    loading = loading || Promise.all(['img/rims.webp', 'img/rims-mask.png'].map(G.PHOTO.picture))
      .then(([art, mask]) => { sheets = { art, mask }; })
      .catch((e) => console.warn('rim pictures not loaded:', e.message));
    return loading;
  }
  const ready = () => !!sheets;

  // One rim's square out of a sheet, on a canvas of its own.
  function crop(sheet, i) {
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(sheet, (i % COLS) * TILE, Math.floor(i / COLS) * TILE, TILE, TILE, 0, 0, TILE, TILE);
    return { c, x };
  }

  const tone = (d, p) => (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;

  /*
   * weights holds four bytes a pixel, in PARTS order, saying how much of the pixel is in each part.
   * The answer is each part's dark end, middle and bright end.
   */
  function ranges(data, weights) {
    return PARTS.map((_, k) => {
      const bins = new Uint32Array(256);
      let n = 0;
      for (let p = 0; p < data.length; p += 4) if (weights[p + k] > 127 && data[p + 3] > 127) { bins[tone(data, p)]++; n++; }
      const at = (q) => { let v = 0, seen = bins[0]; while (seen < n * q && v < 255) seen += bins[++v]; return v / 255; };
      return n ? { lo: at(0.02), mid: at(0.5), hi: at(0.98) } : { lo: 0, mid: 0.5, hi: 1 };
    });
  }

  // What each shade of a part becomes in a new colour: its middle tone turns into the colour itself,
  // brighter pixels run up towards white and darker ones down towards black.
  function shades(range, hex) {
    const n = parseInt(hex.slice(1), 16), colour = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const out = new Uint8ClampedArray(256 * 3);
    // A floor on the spread keeps the grain of a flat black part from being blown up into noise.
    const up = Math.max(range.hi - range.mid, 0.18), down = Math.max(range.mid - range.lo, 0.18);
    for (let v = 0; v < 256; v++) {
      const d = v / 255 - range.mid;
      const lift = d > 0 ? Math.pow(Math.min(1, d / up), 1.4) * 0.9 : 0;
      const drop = d < 0 ? Math.min(1, -d / down) * 0.85 : 0;
      for (let c = 0; c < 3; c++) out[v * 3 + c] = d > 0 ? colour[c] + (255 - colour[c]) * lift : colour[c] * (1 - drop);
    }
    return out;
  }

  // Paints the chosen parts of some RGBA pixels in place. paint: { spoke: '#rrggbb', ... }.
  function repaint(data, weights, range, paint) {
    const jobs = [];
    PARTS.forEach(([part], k) => { if (paint[part]) jobs.push([k, shades(range[k], paint[part])]); });
    if (!jobs.length) return;
    for (let p = 0; p < data.length; p += 4) {
      if (!data[p + 3]) continue;
      const v = tone(data, p) * 3, r = data[p], g = data[p + 1], b = data[p + 2];
      let dr = 0, dg = 0, db = 0;
      for (const [k, table] of jobs) {
        const w = weights[p + k] / 255;
        if (!w) continue;
        dr += w * (table[v] - r);
        dg += w * (table[v + 1] - g);
        db += w * (table[v + 2] - b);
      }
      data[p] = r + dr;
      data[p + 1] = g + dg;
      data[p + 2] = b + db;
    }
  }

  function tile(i) {
    let t = cut.get(i);
    if (t) return t;
    const art = crop(sheets.art, i).x.getImageData(0, 0, TILE, TILE).data;
    const mask = crop(sheets.mask, i).x.getImageData(0, 0, TILE, TILE).data;
    const weights = new Uint8Array(art.length);
    for (let p = 0; p < art.length; p += 4) {
      const lip = mask[p], screw = mask[p + 1], cap = mask[p + 2];
      weights[p] = Math.max(0, 255 - lip - screw - cap);
      weights[p + 1] = lip;
      weights[p + 2] = screw;
      weights[p + 3] = cap;
    }
    t = { art, weights, range: ranges(art, weights) };
    cut.set(i, t);
    return t;
  }

  // A short name for a paint job, for keying sprites. Nothing painted is ''.
  const key = (paint) => (paint && PARTS.some(([part]) => paint[part]) ? PARTS.map(([part]) => paint[part] || '').join('/') : '');

  // Photographed rim i on a canvas, painted as asked, or null until the pictures are in.
  function sprite(i, paint) {
    if (!sheets) return null;
    const job = key(paint);
    return G.RENDER.remember(['rim', i, job].join(), () => {
      const { c, x } = crop(sheets.art, i);
      if (job) {
        const t = tile(i), image = new ImageData(new Uint8ClampedArray(t.art), TILE, TILE);
        repaint(image.data, t.weights, t.range, paint);
        x.putImageData(image, 0, 0);
      }
      return { c, px: TILE * TILE };
    }).c;
  }

  G.RIMS = { FIRST, PARTS, LIST, load, ready, sprite, ranges, repaint, key };
})(window.G = window.G || {});
