/*
 * Where the races happen, all drawn from the supplied pictures: three highways, which repeat for ever,
 * and the drag strip, which runs from its start picture to its finish picture.
 */
(function (G) {
  'use strict';
  const { canvas, linear, radial } = G.RENDER;
  const TAU = Math.PI * 2;
  const LIST = [
    { id: 'strip', name: 'Drag Strip', night: true },
    { id: 'alpine', name: 'Alpine Pass', night: false },
    { id: 'sunset', name: 'Sunset Coast', night: false },
    { id: 'city', name: 'Neon City', night: true },
  ];

  /*
   * The highway pictures: a far band that drifts past slowly, and everything from the guardrail down,
   * which goes by at road speed. The numbers are rows of the original pictures.
   * edge: top of the emergency lane, solid and yellow: the two road lines, dashes: between the lanes.
   */
  const PICTURES = {
    alpine: { rail: 262, edge: 309, solid: 365, dashes: [446, 523, 601.5, 681], yellow: 764, reflect: 0.26, cast: { skew: 0.35, len: 0.3, alpha: 0.28 } },
    sunset: { rail: 276, edge: 321, solid: 382, dashes: [457, 532, 607, 684], yellow: 763.5, reflect: 0.3, cast: { skew: -0.9, len: 0.42, alpha: 0.34 } },
    city: { rail: 249, edge: 296, solid: 360, dashes: [437.5, 513, 594, 673], yellow: 759, reflect: 0.4, cast: null },
  };
  // Where the two road lines land on the 390-high screen, on the highway and in a drag race.
  const SPAN = { road: [122, 277], drag: [162, 342] };
  const FAR_SPEED = 0.07;

  // Where the lanes of a picture fall on screen.
  function layoutFor(p, view) {
    const [top, bottom] = SPAN[view];
    const k = (bottom - top) / (p.yellow - p.solid);
    const at = (row) => top + (row - p.solid) * k;
    const lines = [p.solid, ...p.dashes, p.yellow].map(at);
    // Tyres sit a fifth of a lane above the lower line of their lane.
    const ground = lines.slice(1).map((y, i) => y - (y - lines[i]) * 0.2);
    const out = { top, bottom, k, offset: at(0), rail: at(p.rail), edge: at(p.edge) };
    if (view === 'drag') return Object.assign(out, { lanes: [ground[1], ground[3]], scale: [1, 1] });
    // 0 is the nearest driving lane, 4 the farthest and 5 the emergency lane beyond it, so that
    // neighbouring numbers stay neighbouring lanes.
    const shoulder = top - (p.solid - p.edge) * k * 0.2;
    return Object.assign(out, { lanes: [...ground.reverse(), shoulder], scale: [1.04, 1.01, 0.98, 0.95, 0.92, 0.89] });
  }

  // The two bands of a highway picture at the screen's own resolution, made once for each size.
  const bands = new Map();
  function bandsFor(id, p, place, res) {
    const key = [id, res, place.top].join();
    let made = bands.get(key);
    if (made) return made;
    const far = G.ART.get(id + '-far'), road = G.ART.get(id + '-road');
    if (!far || !road) return null;
    const px = place.k * res; // screen pixels per picture pixel
    const w = Math.round(road.width * px), h = Math.round(road.height * px);
    const railY = Math.round((place.offset + p.rail * place.k) * res) / res;
    const ground = canvas(w, Math.max(h, Math.round((390 - railY) * res)));
    const x = ground.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(G.PHOTO.shrink(road, w, h), 0, 0);
    // The screen goes on below the picture: a clean strip of its asphalt, mirrored to and fro, fading out.
    const from = p.dashes[3] + 8 - p.rail, rows = p.yellow - 8 - (p.dashes[3] + 8), step = Math.round(rows * px);
    for (let y = h, flip = true; y < ground.height; y += step, flip = !flip) {
      x.save();
      x.translate(0, flip ? y + step : y);
      x.scale(1, flip ? -1 : 1);
      x.drawImage(road, 0, from, road.width, rows, 0, 0, w, step);
      x.restore();
    }
    x.fillStyle = linear(x, 0, h - 4, 0, ground.height, [[0, 'rgba(3,4,9,0)'], [1, 'rgba(3,4,9,.84)']]);
    x.fillRect(0, h - 4, w, ground.height - h + 4);
    // Both bands belong to this map. A copy borrowed from the picture cache would be emptied once other
    // pictures pushed it out, and the sky would stop being repainted.
    made = { far: G.PHOTO.shrink(far, Math.round(far.width * px), Math.round(far.height * px)), ground, railY };
    if (bands.size > 3) bands.delete(bands.keys().next().value);
    bands.set(key, made);
    return made;
  }

  const blank = (ctx, W) => { ctx.fillStyle = '#0d101a'; ctx.fillRect(0, 0, W, 390); };

  function highwayScene(meta, W, res, view) {
    const p = PICTURES[meta.id], place = layoutFor(p, view);
    return {
      id: meta.id,
      night: meta.night,
      layout: place,
      reflect: p.reflect,
      cast: p.cast,
      /* cam = distance covered, in screen px. */
      draw(ctx, cam) {
        const made = bandsFor(meta.id, p, place, res);
        if (!made) return blank(ctx, W);
        const tile = (img, scroll, y) => {
          // Whole screen pixels, so neighbouring copies meet without a hairline.
          const first = -Math.round((((scroll * res) % img.width) + img.width) % img.width);
          for (let x = first; x < W * res; x += img.width) ctx.drawImage(img, x / res, y, img.width / res, img.height / res);
        };
        tile(made.far, cam * FAR_SPEED, made.railY - made.far.height / res);
        tile(made.ground, cam, made.railY);
      },
    };
  }

  /*
   * The drag strip. Along it, positions are columns of the start picture ("strip columns"); rows are
   * picture rows. From the start: the start picture, the repeating grandstand, the finish picture, the
   * run-off, and grandstand again for as long as you keep driving. The barrier repeats on its own beat.
   */
  const STRIP = {
    k: 0.47,                    // screen px per picture px
    top: -52,                   // screen y of the pictures' first row
    ground: '#1e1d1e',          // below the last row of the pictures
    line: 739,                  // the start line
    lanes: [612, 692],          // the rows the tyres stand on, far lane and near
    first: 1895,                // columns of the start picture used before the middle
    mid: 805,
    // pole: the light pole behind which the middle gives way to the finish picture.
    finish: { width: 2068, line: 1300, pole: 147, arrows: 950 },
    out: 110,
    back: [890, 1895],          // the piece of the start picture that leads the grandstand in again
    barrier: { row: 496, from: 1662, width: 699, after: 772 },
    lamps: { columns: [713, 755.5], rows: [277.5, 315, 345.5, 375, 404], radius: [5, 10.5, 10.5, 10.5, 10.5] },
  };
  const AMBER = '255,176,32', LAMP_COLOURS = [AMBER, AMBER, AMBER, '46,230,122', '255,51,72'];

  function stripScene(meta, W, res) {
    const S = STRIP, k = S.k;
    const at = (row) => S.top + row * k;
    const place = { top: at(578), bottom: at(793), lanes: S.lanes.map(at), scale: [0.96, 1], s: 0.48 };

    // Draws the columns [from, from + width) of a picture with its first at strip column `col`.
    function piece(ctx, name, col, x0, from, width) {
      const img = G.ART.get(name);
      if (!img) return;
      const left = x0 + col * k, w = width * k;
      if (left > W || left + w < 0) return;
      // Half a screen pixel of overlap hides the hairline between neighbours.
      ctx.drawImage(img, from, 0, width, img.height, left, S.top, w + 0.5 / res, img.height * k);
    }

    // Copies of a picture side by side from strip column `col`, `count` of them, each `wide` columns.
    function repeat(ctx, name, col, x0, wide, count, y = S.top) {
      const img = G.ART.get(name);
      if (!img) return;
      const first = Math.max(0, Math.floor((-x0 / k - col) / wide));
      for (let i = first; i < count && x0 + (col + i * wide) * k < W; i++)
        ctx.drawImage(img, x0 + (col + i * wide) * k, y, wide * k + 0.5 / res, img.height * k);
    }

    function lamps(ctx, x0, R) {
      // The count comes down the tree; green replaces the ambers, a jumped start shows red.
      const lit = (row) => (R.foul ? row === 4 : R.lights === 4 ? row === 3 : row < R.lights);
      S.lamps.columns.forEach((column) => {
        const x = x0 + column * k;
        if (x < -20 || x > W + 20) return;
        S.lamps.rows.forEach((row, i) => {
          const y = at(row), r = S.lamps.radius[i] * k;
          if (!lit(i)) {
            ctx.fillStyle = 'rgba(16,11,20,.8)';
            ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
            return;
          }
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = radial(ctx, x, y, 0, r * 3.4, [[0, `rgba(${LAMP_COLOURS[i]},.75)`], [0.3, `rgba(${LAMP_COLOURS[i]},.35)`], [1, `rgba(${LAMP_COLOURS[i]},0)`]]);
          ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, TAU); ctx.fill();
          ctx.restore();
        });
      });
    }

    return {
      id: meta.id,
      night: meta.night,
      layout: place,
      reflect: 0.3,
      cast: null,
      // The pictures bring their own start line, finish line and starting lights.
      lines: true,
      tree: true,
      /* R: the race, for where the start line is on screen, the distance and the lights. */
      draw(ctx, cam, R) {
        blank(ctx, W);
        const start = G.ART.get('strip-start');
        if (!start) return;
        const bottom = Math.floor(S.top + start.height * k) - 1;
        ctx.fillStyle = S.ground;
        ctx.fillRect(0, bottom, W, 390 - bottom);
        const x0 = R.nose - S.line * k - cam; // screen x of strip column 0
        // Where the finish piece goes, so that its line is exactly the race distance from the start.
        const finishAt = R.meters ? S.line + (R.meters * R.ppm) / k - S.finish.line : Infinity;
        const runoff = finishAt + S.finish.width + S.out; // the start picture comes back here
        const onward = runoff + S.back[1] - S.back[0];

        piece(ctx, 'strip-start', 0, x0, 0, S.first);
        // The grandstand repeats up to the finish picture's light pole, stretched very slightly to end on it.
        const pole = finishAt + S.finish.pole;
        const count = Number.isFinite(pole) ? Math.max(1, Math.round((pole - S.first) / S.mid)) : 1e9;
        const wide = Number.isFinite(pole) ? (pole - S.first) / count : S.mid;
        // One more than fits: it lies under the finish picture while that fades in.
        repeat(ctx, 'strip-mid', S.first, x0, wide, Number.isFinite(pole) ? count + 1 : count);
        if (Number.isFinite(finishAt)) {
          piece(ctx, 'strip-finish', finishAt, x0, 0, S.finish.width);
          piece(ctx, 'strip-out', finishAt + S.finish.width, x0, 0, S.out);
          piece(ctx, 'strip-start', runoff, x0, S.back[0], S.back[1] - S.back[0]);
          repeat(ctx, 'strip-mid', onward, x0, S.mid, 1e9);
        }

        // The barrier over the repeats, cut in only where one block ends and the next begins.
        const b = S.barrier, y = at(b.row);
        const end = finishAt + S.finish.arrows;
        const runs = Number.isFinite(end) ? Math.max(1, Math.round((end - b.from) / b.width)) : 1e9;
        repeat(ctx, 'strip-barrier', b.from, x0, Number.isFinite(end) ? (end - b.from) / runs : b.width, runs, y);
        if (Number.isFinite(finishAt)) repeat(ctx, 'strip-barrier', runoff + b.after, x0, b.width, 1e9, y);
        lamps(ctx, x0, R);
      },
    };
  }

  /* A scene for one stage width and pixel density. view: 'drag' or 'road'. */
  function create(id, W, res, view = 'road') {
    const meta = LIST.find((l) => l.id === id) || LIST[1];
    if (meta.id !== 'strip') return highwayScene(meta, W, res, view);
    // The strip is only for drag runs: a highway asked for there gets the city.
    return view === 'drag' ? stripScene(meta, W, res) : highwayScene(LIST[3], W, res, view);
  }

  G.SCENE = { create, LIST };
})(window.G);
