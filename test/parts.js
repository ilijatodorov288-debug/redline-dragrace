/*
 * Exports the body parts as PNG layers for use in another game:
 *   NODE_PATH=$(npm root -g) node test/parts.js [carId]
 * Writes dist/RedlineParts/, dist/RedlineParts.zip and dist/BodyKits.jpg.
 */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const serve = require('./serve');

const CAR = process.argv[2] || 'supra';
const DIST = path.join(__dirname, '..', 'dist');
const OUT = path.join(DIST, 'RedlineParts');

// Runs in the page. Returns { files: [{ path, data }], info }.
function build(car) {
  const { GEO, KITS, RENDER, PHYS } = window.G;
  const k = 4, padX = 58;
  const geo = GEO[car], shape = RENDER.shape(geo), a = KITS.anchors(geo, shape);
  const top = geo.H + 66, W = Math.ceil((geo.L + padX * 2) * k), H = Math.ceil((top + 8) * k);
  const WHITE = '#eef1f6';
  const PAINTS = ['#d8202c', '#1c50c8', '#f2a400', '#2a2c33', '#14a06a', '#e8ecf2', '#7a1fa0', '#14b8c8', '#ff5a1f', '#9ad014'];
  const files = [];
  // Art with see-through background is PNG; the opaque browsing sheets are far smaller as JPEG.
  const save = (file, canvas) => files.push({ path: file, data: canvas.toDataURL(file.endsWith('.jpg') ? 'image/jpeg' : 'image/png', 0.9).split(',')[1] });
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const two = (n) => String(n).padStart(2, '0');

  // tips: 99 is no exhaust at all, so the base body carries nothing a tip layer would double.
  const buildOf = (over) => Object.assign(PHYS.newBuild(car), { paint: WHITE, wing: 0, tips: 99 }, over);
  const lookOf = (over) => RENDER.lookOf(buildOf(over));
  const layer = (paint) => {
    const c = make(W, H), ctx = c.getContext('2d');
    ctx.setTransform(k, 0, 0, -k, padX * k, top * k);
    paint(ctx);
    return c;
  };
  const kitOn = (ctx, over) => RENDER.steps.kit(ctx, geo, shape, lookOf(over));

  const DRAW = {
    'front-bumpers': (ctx, n) => KITS.front(kitOn(ctx, { front: n }), n),
    'rear-bumpers': (ctx, n) => KITS.rear(kitOn(ctx, { rear: n }), n),
    // Splitters are placed to sit under the new front bumpers.
    'front-lips': (ctx, n) => KITS.lip(kitOn(ctx, { lip: n, front: 1 }), n),
    diffusers: (ctx, n) => KITS.diffuser(kitOn(ctx, { diffuser: n }), n),
    exhausts: (ctx, n) => KITS.tips(kitOn(ctx, { tips: n }), n),
    roofs: (ctx, n) => KITS.roof(kitOn(ctx, { roof: n }), n),
    spoilers: (ctx, n) => RENDER.steps.wing(ctx, geo, lookOf({ wing: n }), n),
    'side-skirts': (ctx) => RENDER.steps.skirt(ctx, geo, shape, lookOf({ skirt: true })),
    hoods: (ctx, n) => {
      if (n > 3) KITS.hood(kitOn(ctx, { hood: n }), n);
      else if (n < 3) RENDER.steps.hood(ctx, geo, lookOf({ hood: n }));
      else {
        // The carbon bonnet: the panel's own skin in weave.
        const kit = kitOn(ctx, { hood: 3 });
        ctx.beginPath();
        for (let x = a.hoodA; x <= a.hoodB; x += 4) ctx.lineTo(x, a.top(x) + 0.4);
        for (let x = a.hoodB; x >= a.hoodA; x -= 4) ctx.lineTo(x, a.top(x) - 7);
        ctx.closePath();
        ctx.fillStyle = kit.weave(ctx);
        ctx.fill();
      }
    },
  };
  const wingNames = [['Lip', 400], ['Sport', 1100], ['GT Wing', 2200], ['Ducktail', 700], ['Swan Neck', 3500]].concat(KITS.WINGS.map((w) => [w[1], w[2]]));
  const named = (rows) => rows.slice(1).map((r, i) => ({ n: i + 1, name: r.name }));
  const GROUPS = {
    'front-bumpers': named(KITS.NAMES.front),
    'rear-bumpers': named(KITS.NAMES.rear),
    'front-lips': named(KITS.NAMES.lip),
    diffusers: named(KITS.NAMES.diffuser),
    exhausts: named(KITS.NAMES.tips),
    roofs: named(KITS.NAMES.roof),
    hoods: named(KITS.NAMES.hood),
    spoilers: wingNames.map(([name], i) => ({ n: i + 1, name })),
    'side-skirts': [{ n: 1, name: 'Skirts' }],
  };
  const groups = {};
  for (const [folder, items] of Object.entries(GROUPS)) {
    groups[folder] = items.map(({ n, name }) => {
      const file = `${folder}/${two(n)}-${slug(name)}.png`;
      save(file, layer((ctx) => DRAW[folder](ctx, n)));
      return { id: n, name, file };
    });
  }
  if (geo.wing && geo.wing !== 'none') save('spoilers/00-factory.png', layer((ctx) => RENDER.steps.wing(ctx, geo, lookOf({}), -1)));

  // The bare body, and the dark wheel wells that go behind the wheels.
  save('base/body.png', RENDER.steps.body(geo, lookOf({}), k).c);
  save('base/body-widebody.png', RENDER.steps.body(geo, lookOf({ widebody: true }), k).c);
  save('base/wheel-wells.png', layer((ctx) => {
    for (const ax of [shape.rear, shape.front]) {
      ctx.fillStyle = RENDER.radial(ctx, ax, geo.r, geo.r * 0.7, shape.ar + 1, [[0, '#010102'], [1, '#14161c']]);
      ctx.beginPath(); ctx.arc(ax, geo.r, shape.ar + 0.6, 0, Math.PI); ctx.fill();
    }
  }));

  // Every wheel, tyre and brake included.
  const size = Math.ceil((geo.r * 2 + 4) * k);
  const rimNames = ['Stock', 'Five Star', 'Six Spoke', 'Mesh', 'Split Five', 'Deep Dish', 'Aero', 'Ten Spoke', 'Drag', 'Seven', 'Y-Spoke', 'Fine Mesh', 'Turbofan', 'Muscle', 'Twin Six'];
  // Style 0 is Five Star; the stock wheel is whatever the car left the factory with.
  const rims = rimNames.slice(1).map((name, i) => ({ style: i, name })).concat(KITS.RIMS.map(([style, name]) => ({ style, name })));
  groups.rims = rims.map(({ style, name }, i) => {
    const c = make(size, size), ctx = c.getContext('2d');
    ctx.setTransform(k, 0, 0, k, 0, 0);
    RENDER.wheelIcon(ctx, size / 2 / k, size / 2 / k, geo.r, buildOf({ wheel: style }));
    const file = `rims/${two(i + 1)}-${slug(name)}.png`;
    save(file, c);
    return { id: style, name, file };
  });

  // The ten kits: one layer of all their parts, and a finished car to look at.
  const carShot = (over) => {
    const c = make(W, H), ctx = c.getContext('2d');
    ctx.setTransform(k, 0, 0, k, 0, 0);
    RENDER.drawCar(ctx, Object.assign(PHYS.newBuild(car), over), { x: padX, ground: top, s: 1, spin: 0.3, shadow: false });
    return c;
  };
  const kits = KITS.KITS.map((kit, i) => {
    const p = kit.look, name = `${two(i + 1)}-${slug(kit.name)}`;
    save(`kits/${name}-layer.png`, layer((ctx) => {
      if (p.rear) DRAW['rear-bumpers'](ctx, p.rear);
      if (p.diffuser) DRAW.diffusers(ctx, p.diffuser);
      if (p.tips) DRAW.exhausts(ctx, p.tips);
      if (p.skirt || p.widebody) DRAW['side-skirts'](ctx);
      if (p.front) DRAW['front-bumpers'](ctx, p.front);
      if (p.lip) DRAW['front-lips'](ctx, p.lip);
      if (p.hood) DRAW.hoods(ctx, p.hood);
      if (p.roof) DRAW.roofs(ctx, p.roof);
      if (p.wing > 0) DRAW.spoilers(ctx, p.wing);
    }));
    save(`kits/${name}-car.png`, carShot(Object.assign({ paint: PAINTS[i] }, p)));
    return { name: kit.name, layer: `kits/${name}-layer.png`, car: `kits/${name}-car.png`, widebody: p.widebody, parts: p };
  });

  // Labelled contact sheets for browsing.
  const sheet = (file, items, cols, cw, ch, frame, over) => {
    const c = make(cols * cw, Math.ceil(items.length / cols) * ch), ctx = c.getContext('2d');
    ctx.fillStyle = '#171a24';
    ctx.fillRect(0, 0, c.width, c.height);
    items.forEach((item, i) => {
      const b = Object.assign(PHYS.newBuild(car), over(item, i));
      const [x0, x1, y0, y1] = frame(b);
      const s = Math.min((cw - 8) / (x1 - x0), (ch - 40) / (y1 - y0));
      const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      ctx.fillStyle = '#242938';
      ctx.fillRect(x + 4, y + 4, cw - 8, ch - 8);
      ctx.save();
      ctx.beginPath(); ctx.rect(x + 4, y + 4, cw - 8, ch - 40); ctx.clip();
      RENDER.drawCar(ctx, b, { x: x + cw / 2 - ((x0 + x1) / 2) * s, ground: y + 4 + (ch - 40) / 2 + ((y0 + y1) / 2) * s, s, spin: 0.3 });
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = '800 22px "Saira Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${two(i + 1)}  ${item.name.toUpperCase()}`, x + cw / 2, y + ch - 14);
    });
    save(file, c);
  };
  const whole = () => [-56, geo.L + 40, -6, geo.H + 42];
  const KEY = { 'front-bumpers': 'front', 'rear-bumpers': 'rear', 'front-lips': 'lip', diffusers: 'diffuser', exhausts: 'tips', roofs: 'roof', hoods: 'hood', spoilers: 'wing' };
  for (const [folder, key] of Object.entries(KEY)) {
    sheet(`sheets/${folder}.jpg`, groups[folder], 3, 360, 240, (b) => KITS.frame(geo, shape, key, b[key]), (item) => Object.assign({ paint: '#d8202c' }, key === 'lip' ? { front: 1 } : {}, { [key]: item.id }));
  }
  sheet('sheets/rims.jpg', groups.rims, 4, 270, 270, () => [shape.front - geo.r - 3, shape.front + geo.r + 3, -3, geo.r * 2 + 3], (item) => ({ paint: '#d8202c', wheel: item.id, rimSize: 2 }));
  sheet('sheets/body-kits.jpg', KITS.KITS, 2, 560, 270, whole, (item, i) => Object.assign({ paint: PAINTS[i] }, item.look));

  const info = {
    car, canvas: [W, H], pixelsPerCm: k,
    wheels: { size, rear: [(padX + shape.rear) * k, (top - geo.r) * k], front: [(padX + shape.front) * k, (top - geo.r) * k] },
    drawOrder: ['base/wheel-wells', 'rims (rear and front)', 'base/body', 'rear-bumpers', 'diffusers', 'exhausts', 'side-skirts', 'front-bumpers', 'front-lips', 'hoods', 'roofs', 'spoilers'],
    groups, kits,
  };
  return { files, info };
}

const readme = (info) => `REDLINE BODY PARTS
==================

${info.groups['front-bumpers'].length} front bumpers, ${info.groups['rear-bumpers'].length} rear bumpers, ${info.groups['front-lips'].length} front lips, ${info.groups.spoilers.length} spoilers, ${info.groups.exhausts.length} exhausts,
${info.groups.rims.length} rims, ${info.groups.roofs.length} roofs, ${info.groups.diffusers.length} diffusers, ${info.groups.hoods.length} hoods, side skirts and ${info.kits.length} full body kits.
Look through the sheets/ folder first.

HOW THE LAYERS LINE UP
Every PNG except the rims is ${info.canvas[0]} x ${info.canvas[1]} px with a transparent background.
Draw them all at the same position and each part lands where it belongs.
The car faces right.

Draw from back to front:
${info.drawOrder.map((n, i) => `  ${i + 1}. ${n}`).join('\n')}

WHEELS
Rim images are ${info.wheels.size} x ${info.wheels.size} px. Put the CENTRE of one at
  rear  x=${Math.round(info.wheels.rear[0])}  y=${Math.round(info.wheels.rear[1])}
  front x=${Math.round(info.wheels.front[0])}  y=${Math.round(info.wheels.front[1])}
(measured from the top left of the body image). Rotate them as the car drives.

COLOUR
Painted parts and the body are white. In your game engine, set the sprite's tint
(multiply colour) to paint the car any colour you like.

NOTES
- Use base/body-widebody.png instead of base/body.png for the widebody kits.
- The front lips are positioned to sit under the new front bumpers.
- Parts are drawn to fit this one body. parts.json lists every file and what each kit uses.
`;

(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack || e.message));
    await page.goto(url);
    await page.waitForSelector('.page');
    await page.evaluate(() => document.fonts.load('800 22px "Saira Condensed"'));
    const { files, info } = await page.evaluate(build, CAR);
    if (errors.length) throw new Error(errors.join('\n'));
    fs.rmSync(OUT, { recursive: true, force: true });
    for (const f of files) {
      const to = path.join(OUT, f.path);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, Buffer.from(f.data, 'base64'));
    }
    fs.writeFileSync(path.join(OUT, 'parts.json'), JSON.stringify(info, null, 2));
    fs.writeFileSync(path.join(OUT, 'README.txt'), readme(info));
    fs.copyFileSync(path.join(OUT, 'sheets', 'body-kits.jpg'), path.join(DIST, 'BodyKits.jpg'));
    const zip = path.join(DIST, 'RedlineParts.zip');
    fs.rmSync(zip, { force: true });
    execFileSync('zip', ['-qr', zip, 'RedlineParts'], { cwd: DIST });
    console.log(files.length, 'images,', (fs.statSync(zip).size / 1e6).toFixed(2), 'MB,', Object.entries(info.groups).map(([g, v]) => `${g}:${v.length}`).join(' '));
  } finally {
    await browser.close();
    srv.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
