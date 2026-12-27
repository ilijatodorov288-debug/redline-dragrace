/* Pedals, paddles and the H-pattern gear lever, shared by the race screen and the engine room. */
(function (G) {
  'use strict';

  // One hidden but rendered SVG holds the gradients, so every pedal can point at them.
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="alu" x1="0" y1="0" x2="1" y2=".8"><stop offset="0" stop-color="#f7f9fc"/><stop offset=".22" stop-color="#99a2b2"/><stop offset=".46" stop-color="#e6ebf3"/><stop offset=".7" stop-color="#838c9d"/><stop offset="1" stop-color="#bcc3cf"/></linearGradient>
    <linearGradient id="rub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#444955"/><stop offset=".3" stop-color="#1b1d23"/><stop offset="1" stop-color="#050506"/></linearGradient>
    <linearGradient id="pad" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#525a6e"/><stop offset=".45" stop-color="#232836"/><stop offset="1" stop-color="#0d0f16"/></linearGradient>
    <radialGradient id="knob" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#c3cad8"/><stop offset=".75" stop-color="#5b6272"/><stop offset="1" stop-color="#1d212b"/></radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="1" y2=".7"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".3"/><stop offset=".48" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
    <pattern id="carbon" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#101217"/><path d="M0 0h3v3H0zM3 3h3v3H3z" fill="#2b303b"/><path d="M0 0h3v1.2H0zM3 3h3v1.2H3z" fill="#444b5a"/><path d="M3 0h1.2v3H3zM0 3h1.2v3H0z" fill="#232731"/></pattern>
  </defs></svg>`;

  const grips = (rects) => `<g fill="url(#rub)" stroke="#fff" stroke-opacity=".32" stroke-width=".8">${rects.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`).join('')}</g>`;
  const screws = (list, r) => `<g fill="#4b515f" stroke="#fff" stroke-opacity=".5">${list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
  const plate = (view, stem, face, rim) => `<svg viewBox="${view}"><path d="${stem}" fill="#161922"/><path d="${face}" fill="url(#alu)" stroke="#20242e" stroke-width="2"/><path d="${rim}" fill="none" stroke="#fff" stroke-opacity=".55"/>`;

  const PEDAL = {
    brake: plate('0 0 108 86', 'M42 76h24l4 10H38z', 'M11 3h86q9 0 9 9l-4 60q-1 9-11 9H17q-10 0-11-9L2 12q0-9 9-9z', 'M12 7h84q6 0 6 6l-4 58q-.5 6-8 6H18q-7.5 0-8-6L6 13q0-6 6-6z')
      + grips([[17, 15, 74, 12], [18, 36, 72, 12], [19, 57, 70, 12]]) + screws([[11, 12], [97, 12], [14, 71], [94, 71]], 2.8) + '</svg>',
    clutch: plate('0 0 74 96', 'M25 86h24l4 10H21z', 'M11 3h52q9 0 9 9l-4 70q-1 9-11 9H17q-10 0-11-9L2 12q0-9 9-9z', 'M12 7h50q6 0 6 6l-4 68q-.5 6-8 6H18q-7.5 0-8-6L6 13q0-6 6-6z')
      + grips([[16, 16, 42, 10], [16.5, 33, 41, 10], [17, 50, 40, 10], [17.5, 67, 39, 10]]) + screws([[11, 12], [63, 12], [15, 81], [59, 81]], 2.6) + '</svg>',
    gas: plate('0 0 78 146', 'M28 134h22l4 12H24z', 'M19 3h40q10 0 11 10l6 115q0 10-10 10H12Q2 138 2 128L8 13q1-10 11-10z', 'M19 7h40q6.5 0 7 7l6 113q0 7-7 7H13q-7 0-7-7l6-113q.5-7 7-7z')
      + grips([17, 36, 55, 74, 93, 112].reduce((all, y, i) => all.concat([[18 - i, y, 18 + i, 10], [42, y, 18 + i, 10]]), [])) + screws([[18, 10], [60, 10], [11, 129], [67, 129]], 2.4) + '</svg>',
  };

  // A tall column-mounted blade: carbon weave, a brushed lip on the outside and the arm it pivots on,
  // with a disc saying which way it shifts.
  const BLADE = 'M49 3C31 9 11 34 5 66C1 96 12 121 33 129C42 132 48 125 44 118C34 105 29 88 30 68C31 45 40 27 52 15C58 9 56 1 49 3Z';
  const sign = (up) => {
    const x = up ? 38 : 18;
    return `<circle cx="${x}" cy="66" r="12.5" fill="#c4122c" stroke="#fff" stroke-opacity=".8" stroke-width="1.4"/><path d="M${x - 6.5} 66h13${up ? `M${x} 59.5v13` : ''}" fill="none" stroke="#fff" stroke-width="3.8" stroke-linecap="round"/>`;
  };
  const paddle = (up) => `<svg viewBox="0 0 56 132"><g${up ? ' transform="translate(56 0) scale(-1 1)"' : ''}>
    <path d="M24 55L56 60V74L26 81Z" fill="url(#alu)" stroke="#171a22" stroke-width="1.2"/><circle cx="48" cy="67" r="2.6" fill="#4b515f" stroke="#fff" stroke-opacity=".5"/>
    <path d="${BLADE}" fill="url(#carbon)" stroke="#05060a" stroke-width="1.6"/><path d="${BLADE}" fill="url(#gloss)"/>
    <path d="M49 3C31 9 11 34 5 66C1 96 12 121 33 129" fill="none" stroke="url(#alu)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M51 17C41 29 33 47 32 69C31 87 35 103 44 116" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1"/></g>${sign(up)}</svg>`;
  // Left of the dial shifts down, right of it shifts up, as in the car.
  const PADDLE = { down: paddle(false), up: paddle(true) };

  // ---------- gear lever ----------
  const W = 128, H = 96, TOP = 20, MID = 48, BOTTOM = 76;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /*
   * shifter(el, gears, pick, reverse): an H gate inside `el`. pick(gear) asks for a gear (0 is neutral,
   * -1 reverse) and returns false to refuse it. set(gear) moves the knob to where the box really is.
   */
  function shifter(el, forward, pick, reverse) {
    // Reverse takes the next place in the gate after top gear.
    const gears = forward + (reverse ? 1 : 0), back = reverse ? gears : 0;
    const columns = Math.ceil(gears / 2);
    const name = (g) => (g && g === back ? 'R' : g);
    const colX = Array.from({ length: columns }, (_, i) => 22 + (i * (W - 44)) / Math.max(1, columns - 1));
    const slot = (g) => (g ? [colX[(g - 1) >> 1], g % 2 ? TOP : BOTTOM] : [colX[(columns - 1) >> 1], MID]);
    const gate = `M${colX[0]} ${MID}H${colX[columns - 1]}` + colX.map((x, i) => `M${x} ${TOP}V${i * 2 + 2 <= gears ? BOTTOM : MID}`).join('');
    const names = Array.from({ length: gears }, (_, i) => {
      const [x, y] = slot(i + 1);
      return `<text x="${x}" y="${y === TOP ? 10.5 : 93}">${name(i + 1)}</text>`;
    }).join('');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
      <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="14" fill="url(#pad)" stroke="#aab3c4" stroke-opacity=".55" stroke-width="1.5"/>
      <path d="${gate}" fill="none" stroke="#05060a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${gate}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/>
      <g font-family="'Saira Condensed', sans-serif" font-size="10" font-weight="800" fill="#c4cbe0" text-anchor="middle">${names}</g>
      <g class="stick"><circle r="15" cy="2" fill="#000" opacity=".45"/><circle r="14" fill="url(#knob)" stroke="#0a0c12" stroke-width="1.5"/><circle r="9" fill="#12141c" stroke="#ff4a5c" stroke-width="1.5"/><text y="4" font-family="'Saira Condensed', sans-serif" font-size="12" font-weight="800" fill="#fff" text-anchor="middle">N</text></g>
    </svg>`;
    const stick = el.querySelector('.stick'), letter = stick.querySelector('text');

    let gear = 0, x = slot(0)[0], y = MID, pointer = null, from = null, moved = false, refused = false;

    const paint = () => {
      stick.setAttribute('transform', `translate(${x} ${y})`);
      letter.textContent = name(gear) || 'N';
    };
    const rest = () => { [x, y] = gear ? slot(gear) : [x, MID]; paint(); };

    // Screen point to gate coordinates; the stage is turned a quarter when the phone is upright.
    function local(e) {
      const r = el.getBoundingClientRect(), turned = G.UI && G.UI.rotated;
      const scale = (turned ? r.height : r.width) / el.clientWidth;
      const px = (turned ? e.clientY - r.top : e.clientX - r.left) / scale;
      const py = (turned ? r.right - e.clientX : e.clientY - r.top) / scale;
      return [(px * W) / el.clientWidth, (py * H) / el.clientHeight];
    }

    function request(g) {
      if (g === gear) return true;
      if (pick(g && g === back ? -1 : g) === false) {
        el.classList.add('grind');
        setTimeout(() => el.classList.remove('grind'), 260);
        return false;
      }
      gear = g;
      return true;
    }

    // The knob can only travel along the gate.
    function drag(tx, ty) {
      if (refused) {
        if (Math.abs(ty - MID) > 10) return;
        refused = false;
      }
      if (Math.abs(y - MID) < 3) {
        x = clamp(tx, colX[0], colX[columns - 1]);
        y = MID;
        const col = colX.findIndex((c) => Math.abs(c - x) < 11);
        const exists = col >= 0 && col * 2 + (ty < MID ? 1 : 2) <= gears;
        if (exists && Math.abs(ty - MID) > 9) { x = colX[col]; y = clamp(ty, TOP, BOTTOM); }
      } else {
        const next = clamp(ty, TOP, BOTTOM);
        y = (next - MID) * (y - MID) <= 0 ? MID : next;
      }
      const col = colX.findIndex((c) => Math.abs(c - x) < 1);
      if (Math.abs(y - MID) < 3) request(0);
      else if (col >= 0 && (y < TOP + 9 || y > BOTTOM - 9)) {
        if (!request(col * 2 + (y < MID ? 1 : 2))) { refused = true; y = MID; }
      }
      paint();
    }

    el.addEventListener('pointerdown', (e) => {
      if (pointer !== null) return;
      e.preventDefault();
      pointer = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
      from = local(e);
      moved = false;
      refused = false;
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointer) return;
      const [tx, ty] = local(e);
      if (!moved && Math.hypot(tx - from[0], ty - from[1]) < 6) return;
      moved = true;
      drag(tx, ty);
    });
    const release = (e) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      if (!moved && e.type === 'pointerup') {
        // A tap picks the nearest slot, or neutral along the middle.
        const [tx, ty] = from;
        const col = colX.reduce((best, c, i) => (Math.abs(c - tx) < Math.abs(colX[best] - tx) ? i : best), 0);
        const g = Math.abs(ty - MID) < 12 ? 0 : col * 2 + (ty < MID ? 1 : 2);
        if (g <= gears) request(g);
        if (!g) x = clamp(tx, colX[0], colX[columns - 1]);
      }
      rest();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, release);
    paint();

    return {
      set(box) {
        const g = box < 0 ? back : box;
        if (pointer !== null || g === gear) return;
        gear = g;
        rest();
      },
    };
  }

  G.CONTROLS = { DEFS, PEDAL, PADDLE, shifter };
})(window.G = window.G || {});
