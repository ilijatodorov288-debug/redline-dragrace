/*
 * The rim paint screen: the fitted wheel drawn large, its five parts, and a colour picker that repaints
 * wheel and car while the finger is still moving. What is tried here is a draft; Save puts it on the car.
 */
(function (G) {
  'use strict';
  const { RIMS } = G;
  const PARTS = RIMS.PARTS.concat([['caliper', 'Brake caliper']]);
  const SWATCHES = [
    '#f8f8f8', '#d0d4dc', '#565c68', '#2a2c33', '#14151a', '#c9a13b', '#c87840', '#e0a89a', '#f2c200', '#ff5a1f',
    '#e0262e', '#d8202c', '#e850a0', '#7a1fa0', '#14307a', '#2f7bff', '#14b8c8', '#2ee67a', '#9ad014', '#e8ecf4',
  ];
  const PRICE = 400; // one paint job, before the car's price factor

  // h in degrees, s and v from 0 to 1.
  function hsvHex([h, s, v]) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  function hexHsv(hex) {
    const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const v = Math.max(r, g, b), d = v - Math.min(r, g, b);
    const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, v ? d / v : 0, v];
  }

  // wheel is the rim design being painted, -1 for the one the car came with. '' is a part's own colour.
  function draft(build) {
    const wheel = build.wheel >= 0 ? build.wheel : -1;
    return { wheel, paint: Object.assign({}, build.rimPaint && build.rimPaint[wheel]), caliper: build.caliper || '', clearBase: false, part: 'spoke', hsv: {} };
  }
  const colourOf = (d, part) => (part === 'caliper' ? d.caliper : d.paint[part] || '');
  function put(d, part, hex) {
    if (part === 'caliper') d.caliper = hex;
    else if (hex) d.paint[part] = hex;
    else delete d.paint[part];
  }
  // A swatch, or '' to give the part back its own colour.
  function choose(d, hex) {
    put(d, d.part, hex);
    delete d.hsv[d.part];
  }
  // Every part back to original, including a single rim colour an older save may carry.
  function reset(d) {
    d.paint = {};
    d.caliper = '';
    d.hsv = {};
    d.clearBase = true;
  }

  // The build as it would be with the draft on it.
  function dressed(build, d) {
    const rimPaint = Object.assign({}, build.rimPaint);
    if (Object.keys(d.paint).length) rimPaint[d.wheel] = Object.assign({}, d.paint);
    else delete rimPaint[d.wheel];
    return Object.assign({}, build, { rimPaint: Object.keys(rimPaint).length ? rimPaint : undefined, caliper: d.caliper }, d.clearBase ? { rim: '' } : null);
  }

  const savedColour = (build, d, part) => (part === 'caliper' ? build.caliper : ((build.rimPaint || {})[d.wheel] || {})[part]) || '';
  const changed = (car, d) => PARTS.some(([part]) => colourOf(d, part) !== savedColour(car.build, d, part)) || (d.clearBase && !!car.build.rim);
  // Free when nothing new goes on: originals, what is already there, and colours the car has unlocked.
  function price(car, d) {
    const fresh = PARTS.some(([part]) => {
      const hex = colourOf(d, part);
      return hex && hex !== savedColour(car.build, d, part) && !car.looks.includes((part === 'caliper' ? 'caliper:' : 'rim:') + hex);
    });
    return fresh ? G.CAREER.lookPrice(PRICE, car.build.carId) : 0;
  }
  function keep(car, d) {
    // A colour paid for once goes back on for free.
    for (const [part] of PARTS) {
      const hex = colourOf(d, part), owned = (part === 'caliper' ? 'caliper:' : 'rim:') + hex;
      if (hex && !car.looks.includes(owned)) car.looks.push(owned);
    }
    const next = dressed(car.build, d);
    car.build.rimPaint = next.rimPaint;
    car.build.caliper = next.caliper;
    car.build.rim = next.rim;
  }

  // o: { name, wallet }
  function html(d, o) {
    return `<div class="rimedit">
      <header>
        <button class="btn" id="re-back" data-act="rimclose">‹ Back</button>
        <h1>Paint rim<small>${o.name}</small></h1>
        <div class="cash">${o.wallet}</div>
        <button class="btn" data-act="rimreset">Reset all</button>
        <button class="btn primary" id="re-save" data-act="rimsave">Save</button>
      </header>
      <div class="re-show"><canvas id="re-wheel"></canvas><canvas id="re-car"></canvas></div>
      <div class="re-parts">${PARTS.map(([id, n]) => `<button data-act="rimpart" data-id="${id}" class="${d.part === id ? 'on' : ''}"><i></i><span>${n}<small></small></span></button>`).join('')}</div>
      <div class="re-pick">
        <div class="re-sv" id="re-sv"><b></b></div>
        <div class="re-hue" id="re-hue"><b></b></div>
        <div class="re-swatches">${SWATCHES.map((c) => `<button data-act="rimcolor" data-id="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <button class="btn" data-act="rimoriginal">Original colour</button>
      </div>
    </div>`;
  }

  // Follows a finger over an element, in shares of its width and height, on a stage that may be turned.
  function follow(el, move) {
    const at = (e) => {
      const p = G.DRAGFIT.local(el, e.clientX, e.clientY);
      move(Math.min(1, Math.max(0, p.x / el.clientWidth)), Math.min(1, Math.max(0, p.y / el.clientHeight)));
    };
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); at(e); e.preventDefault(); });
    el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) at(e); });
  }

  // o: { car, zoom, money }. Returns the clean-up.
  function mount(root, d, o) {
    const sv = root.querySelector('#re-sv'), hue = root.querySelector('#re-hue');
    const wheel = root.querySelector('#re-wheel'), side = root.querySelector('#re-car');
    const save = root.querySelector('#re-save'), back = root.querySelector('#re-back');
    let frame = 0;

    const hsv = () => d.hsv[d.part] || (colourOf(d, d.part) ? hexHsv(colourOf(d, d.part)) : [0, 0.8, 0.9]);

    function draw() {
      frame = 0;
      const build = dressed(o.car.build, d);
      const w = wheel.clientWidth, h = wheel.clientHeight, k = Math.min(3, (window.devicePixelRatio || 1) * o.zoom);
      wheel.width = Math.round(w * k);
      wheel.height = Math.round(h * k);
      const ctx = wheel.getContext('2d');
      ctx.setTransform(k, 0, 0, k, 0, 0);
      G.RENDER.wheelIcon(ctx, w / 2, h / 2, Math.min(w, h) / 2 - 2, build, true);
      G.RENDER.preview(side, build, { zoom: o.zoom });

      root.querySelectorAll('.re-parts button').forEach((b) => {
        const hex = colourOf(d, b.dataset.id), dot = b.querySelector('i');
        dot.className = hex ? '' : 'original';
        dot.style.background = hex;
        b.querySelector('small').textContent = hex ? hex.toUpperCase() : 'Original';
      });
      const now = colourOf(d, d.part), [deg, s, v] = hsv();
      root.querySelectorAll('.re-swatches button').forEach((b) => b.classList.toggle('on', b.dataset.id === now));
      sv.style.setProperty('--hue', `hsl(${deg}, 100%, 50%)`);
      sv.firstElementChild.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%;background:${now || 'transparent'}`;
      hue.firstElementChild.style.cssText = `left:${(deg / 360) * 100}%;background:hsl(${deg}, 100%, 50%)`;
      sv.classList.toggle('idle', !now);
      const cost = price(o.car, d);
      save.textContent = cost ? 'Save · ' + o.money(cost) : 'Save';
      save.disabled = !changed(o.car, d);
      back.textContent = save.disabled ? '‹ Back' : 'Cancel';
    }
    const queue = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const pick = (value) => {
      d.hsv[d.part] = value;
      put(d, d.part, hsvHex(value));
      queue();
    };
    follow(sv, (x, y) => pick([hsv()[0], x, 1 - y]));
    // Sliding the hue on a white or black part would change nothing, so give it some colour to show.
    follow(hue, (x) => { const [, s, v] = hsv(); pick([Math.min(359.9, x * 360), s < 0.15 ? 0.85 : s, v < 0.2 ? 0.85 : v]); });
    draw();
    return () => cancelAnimationFrame(frame);
  }

  G.RIMEDIT = { draft, choose, reset, price, changed, keep, html, mount };
})(window.G = window.G || {});
