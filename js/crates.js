/* Crates: what each looks like, and the opening of one. */
(function (G) {
  'use strict';
  const { DATA, PHYS, RENDER, ICONS, ENGINEVIEW, CAREER, CATALOG, KIT } = G;
  const { canvas, linear, radial } = RENDER;
  const { btn } = KIT;
  const TAU = Math.PI * 2;
  const KINDS = {
    street: { name: 'Street crate', from: 'Every 100 XP', color: '#37c8ff', body: ['#2f6d96', '#10304a'], trim: '#bfe7ff' },
    pro: { name: 'Pro crate', from: 'Every level up', color: '#b57bff', body: ['#5a3296', '#22104a'], trim: '#e3d0ff' },
    legend: { name: 'Legend crate', from: 'Win a cup', color: '#ffc53d', body: ['#9a7014', '#3c2a04'], trim: '#ffedb0' },
  };
  const RARITY = { common: ['Common', '#aab6d2'], rare: ['Rare', '#37c8ff'], epic: ['Epic', '#b57bff'], legendary: ['Legendary', '#ffc53d'] };
  // Seconds of rattling before the lid comes off.
  const SHAKE = 1;

  const rounded = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };

  // A crate `s` wide, standing on y and centred on x. `lid` 0 is shut, 1 is blown off.
  function draw(c, x, y, s, type, lid) {
    const k = KINDS[type], h = s * 0.62, top = y - h;
    c.save();
    c.fillStyle = radial(c, x, y, 0, s * 0.75, [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]);
    c.fillRect(x - s, y - s * 0.12, s * 2, s * 0.24);
    // Body.
    rounded(c, x - s / 2, top, s, h, s * 0.05);
    c.fillStyle = linear(c, 0, top, 0, y, [[0, k.body[0]], [1, k.body[1]]]); c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = s * 0.012;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x - s / 2, top + (h * i) / 4); c.lineTo(x + s / 2, top + (h * i) / 4); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.09)';
    for (let i = -3; i < 8; i += 2) { c.beginPath(); c.moveTo(x - s / 2 + i * s * 0.13, y); c.lineTo(x - s / 2 + i * s * 0.13 + h, top); c.lineTo(x - s / 2 + (i + 1) * s * 0.13 + h, top); c.lineTo(x - s / 2 + (i + 1) * s * 0.13, y); c.fill(); }
    c.restore();
    // Steel corners and straps.
    const steel = linear(c, x - s / 2, 0, x + s / 2, 0, [[0, '#5b6478'], [0.3, '#e6ebf5'], [0.55, '#8d95a5'], [0.8, '#dfe5ee'], [1, '#4c525e']]);
    for (const sx of [x - s * 0.5, x + s * 0.42]) { c.fillStyle = steel; c.fillRect(sx, top, s * 0.08, h); for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(sx + s * 0.04, top + h * (0.12 + j * 0.25), s * 0.012, 0, TAU); c.fillStyle = '#2a2f3c'; c.fill(); } }
    rounded(c, x - s / 2, top, s, h, s * 0.05); c.strokeStyle = k.trim; c.lineWidth = s * 0.012; c.stroke();
    // Light from inside as it opens.
    if (lid > 0) {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = radial(c, x, top, 0, s * 0.75, [[0, `rgba(255,255,235,${0.85 * Math.min(1, lid * 3)})`], [0.35, k.color + '88'], [1, k.color + '00']]);
      c.fillRect(x - s, top - s * 0.8, s * 2, s * 1.3);
      c.globalCompositeOperation = 'source-over';
    }
    // Lid, flying off.
    c.save();
    c.translate(x + lid * s * 0.38, top - s * 0.07 - lid * s * 0.62);
    c.rotate(lid * 0.75);
    c.globalAlpha = lid > 0.75 ? Math.max(0, 1 - (lid - 0.75) * 4) : 1;
    rounded(c, -s * 0.54, -s * 0.075, s * 1.08, s * 0.15, s * 0.04);
    c.fillStyle = linear(c, 0, -s * 0.075, 0, s * 0.075, [[0, k.body[0]], [1, k.body[1]]]); c.fill();
    c.strokeStyle = k.trim; c.lineWidth = s * 0.012; c.stroke();
    for (const sx of [-s * 0.5, s * 0.42]) { c.fillStyle = steel; c.fillRect(sx, -s * 0.075, s * 0.08, s * 0.15); }
    c.restore();
    // Latch and badge.
    if (lid < 0.05) {
      rounded(c, x - s * 0.075, top - s * 0.025, s * 0.15, s * 0.15, s * 0.025); c.fillStyle = steel; c.fill();
      c.beginPath(); c.arc(x, top + s * 0.05, s * 0.025, 0, TAU); c.fillStyle = '#14161c'; c.fill();
    }
    c.font = `800 ${s * 0.11}px "Saira Condensed", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = s * 0.03;
    c.fillStyle = k.trim;
    c.fillText(type.toUpperCase(), x, top + h * 0.68);
    c.restore();
  }

  /*
   * Rattle, burst, and the prize rises out. o: { type, rarity, art(ctx, w, h), onBurst(), onReveal(), opened }.
   * `opened` shows a crate already open, without the show. Returns a function that stops it.
   */
  function play(cv, o) {
    const w = cv.clientWidth, h = cv.clientHeight;
    const k = Math.min(3, (window.devicePixelRatio || 1) * G.UI.scale);
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const c = cv.getContext('2d');
    const color = RARITY[o.rarity][1];
    const art = canvas(Math.round(230 * k), Math.round(150 * k));
    const ac = art.getContext('2d');
    ac.setTransform(k, 0, 0, k, 0, 0);
    o.art(ac, 230, 150);
    const cx = w * 0.3, floor = h - 34, size = 176;
    const sparks = [];
    let t0 = 0, raf = 0, burst = !!o.opened, shown = !!o.opened, last = 0;

    function frame(now) {
      if (!cv.isConnected) return;
      if (!t0) t0 = last = now;
      const t = (now - t0) / 1000 + (o.opened ? 9 : 0), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, w, h);
      const open = Math.max(0, Math.min(1, (t - SHAKE) / 0.55));
      if (t > SHAKE && !burst) {
        burst = true;
        for (let i = 0; i < 70; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 120 + Math.random() * 380;
          sparks.push({ x: cx + (Math.random() - 0.5) * size * 0.7, y: floor - size * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 1.1, hue: Math.random() < 0.35 ? '#ffffff' : color });
        }
        o.onBurst();
      }
      // Turning rays behind the prize.
      if (burst) {
        const glow = Math.min(1, (t - SHAKE) * 2);
        c.save();
        c.translate(cx, floor - size * 0.95);
        c.rotate(t * 0.35);
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 14; i++) {
          c.rotate(TAU / 14);
          c.beginPath(); c.moveTo(0, 0); c.lineTo(260, -22); c.lineTo(260, 22);
          c.fillStyle = radial(c, 0, 0, 10, 250, [[0, color + '55'], [1, color + '00']]);
          c.globalAlpha = glow * (i % 2 ? 0.9 : 0.45);
          c.fill();
        }
        c.restore();
      }
      const rattle = t < SHAKE ? (t / SHAKE) ** 2 : 0;
      c.save();
      c.translate(cx + Math.sin(t * 61) * 7 * rattle, floor - Math.abs(Math.sin(t * 23)) * 9 * rattle);
      c.rotate(Math.sin(t * 37) * 0.07 * rattle);
      draw(c, 0, 0, size, o.type, open);
      c.restore();
      if (burst) {
        // The prize comes up out of the box and hangs there.
        const up = Math.min(1, (t - SHAKE - 0.12) / 0.6);
        if (up > 0) {
          const back = 1 + 2.4 * Math.pow(up - 1, 3) + 1.4 * Math.pow(up - 1, 2);
          const s = 0.35 + 0.65 * back, bob = Math.sin(t * 2.4) * 3;
          const py = floor - size * 0.45 - back * size * 0.55 + bob;
          c.save();
          c.shadowColor = color; c.shadowBlur = 26 * k;
          c.globalAlpha = Math.min(1, up * 2.5);
          c.drawImage(art, cx - 115 * s, py - 75 * s, 230 * s, 150 * s);
          c.restore();
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        c.strokeStyle = p.hue; c.globalAlpha = Math.min(1, p.life * 1.6); c.lineWidth = 2;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); c.stroke();
      }
      c.globalAlpha = 1;
      // The flash of the lid letting go.
      if (burst && t - SHAKE < 0.3) { c.fillStyle = `rgba(255,255,255,${(1 - (t - SHAKE) / 0.3) * 0.55})`; c.fillRect(0, 0, w, h); }
      if (!shown && t > SHAKE + 0.7) { shown = true; o.onReveal(); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }

  // The picture of a prize. car: the car it went to; garage: all cars, for a car that was won.
  function art(prize, car, garage) {
    return (c, w, h) => {
      if (prize.kind === 'cash') {
        for (let i = 4; i >= 0; i--) {
          const x = w / 2 - 74 + i * 5, y = h / 2 - 30 - i * 7;
          rounded(c, x, y, 140, 68, 9);
          c.fillStyle = linear(c, x, y, x + 140, y + 68, [[0, '#43e59b'], [0.55, '#178a55'], [1, '#0b4d30']]); c.fill();
          c.strokeStyle = '#b9ffd9'; c.lineWidth = 1.6; c.stroke();
        }
        c.font = '800 30px "Saira Condensed", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#fff'; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 8;
        c.fillText(prize.name, w / 2 - 4, h / 2 + 5);
      } else if (prize.kind === 'part') {
        const part = DATA.partFor(DATA.PART[prize.id], car.build.engineId);
        const what = CATALOG.choices(part, car).find((x) => x.n === prize.level).icon;
        ICONS.draw(c, w, h, prize.id, String(what), car.build.engineId);
      } else if (prize.kind === 'engine') {
        ENGINEVIEW.still(c, 0, 0, w, h, Object.assign(PHYS.newBuild(car.build.carId), { engineId: prize.id }), true);
      } else {
        const build = prize.kind === 'car' ? garage.find((x) => x.uid === prize.uid).build : Object.assign({}, car.build, { [prize.key]: prize.v });
        const geo = G.GEO[build.carId], s = Math.min(w / (geo.L + 20), h / (geo.H + 30));
        RENDER.drawCar(c, build, { x: (w - geo.L * s) / 2, ground: h - 18, s, spin: 0.3 });
      }
    };
  }

  // The shelf, and over it the crate being opened. o: { save, opening: { prize, revealed } or null }
  function markup(o) {
    const { save, opening } = o;
    const shelf = CAREER.CRATE_TYPES.map((t) => `<div class="panel crate-card ${t} ${save.crates[t] ? '' : 'none'}" style="--k:${KINDS[t].color}">
        <canvas data-crate="${t}"></canvas><h3>${KINDS[t].name}</h3><small>${KINDS[t].from}</small><b>×${save.crates[t]}</b>${btn('opencrate', 'Open', save.crates[t] ? 'primary' : 'poor', t)}</div>`).join('');
    const level = CAREER.levelOf(save.xp);
    const foot = `<p class="hint">Every race gives XP. Next street crate in ${CAREER.CRATE_XP - save.crateXp} XP, next pro crate in ${CAREER.xpAt(level + 1) - save.xp} XP.</p>`;
    let over = '';
    if (opening) {
      const p = opening.prize, [rarity, color] = RARITY[p.rarity];
      const use = { part: 'Fit it', engine: 'Fit it', look: 'Style it', car: 'See it' }[p.kind] || '';
      over = `<div class="opening"><canvas id="crate-cv"></canvas>
        <div class="panel prize-card ${opening.revealed ? 'on' : ''}" id="prize" style="--r:${color}"><em>${rarity}</em><h2>${p.name}</h2><p>${p.sub}</p>
          ${p.kind === 'part' || p.kind === 'engine' ? `<p>It is on your shelf. Drag it onto the ${p.kind === 'part' && DATA.PART[p.id].group === 'chassis' ? 'car' : 'engine'} to fit it.</p>` : ''}
          <div class="row">${use ? btn('usecrate', use, 'primary') : ''}${save.crates[p.crate] ? btn('opencrate', 'Open another', use ? '' : 'primary', p.crate) : ''}${btn('closecrate', 'Done')}</div></div></div>`;
    }
    return `<div class="shelf">${shelf}</div>${foot}${over}`;
  }

  // A still picture for the shelf.
  function still(cv, type) {
    const w = cv.clientWidth, h = cv.clientHeight;
    const k = Math.min(3, (window.devicePixelRatio || 1) * G.UI.scale);
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    draw(c, w / 2, h - 8, Math.min(w * 0.8, (h - 16) / 0.78), type, 0);
  }

  G.CRATES = { draw, play, still, art, markup };
})(window.G);
