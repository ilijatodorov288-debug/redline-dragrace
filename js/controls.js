/* Pedals, paddles and the H-pattern gear lever, shared by the race screen and the engine room. */
(function (G) {
  'use strict';

  // One hidden but rendered SVG holds the gradients the gear lever points at.
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="pad" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#525a6e"/><stop offset=".45" stop-color="#232836"/><stop offset="1" stop-color="#0d0f16"/></linearGradient>
    <radialGradient id="knob" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#c3cad8"/><stop offset=".75" stop-color="#5b6272"/><stop offset="1" stop-color="#1d212b"/></radialGradient>
  </defs></svg>`;

  // Pedals and paddles are the supplied pictures; the gas also carries a meter for how far it is pressed.
  const art = (name) => `<i class="art art-${name}"></i>`;
  const PEDAL = { brake: art('brake'), clutch: art('clutch'), gas: art('gas') + '<b class="feed"><s></s></b><em></em>' };
  // Left of the cluster shifts down, right of it shifts up, as in the car.
  const PADDLE = { down: art('minus'), up: art('plus') };

  // How much of the gas pedal, from the top, means flat out.
  const FULL = 0.52;

  /*
   * A throttle you can ride. Pressing the pedal gives gas, and where the finger is on it says how much: the
   * upper half is flat out, and sliding down from there eases off to a crawl. set(0..1) on every change.
   */
  function throttle(el, set) {
    let finger = null;
    const press = (value) => {
      el.classList.toggle('down', value > 0);
      el.style.setProperty('--gas', value.toFixed(2));
      el.querySelector('em').textContent = value > 0 ? Math.round(value * 100) + '%' : '';
      set(value);
    };
    const read = (e) => {
      const box = el.getBoundingClientRect();
      // The stage is turned a quarter when the phone is upright, so "down the pedal" is then leftwards.
      const at = G.UI && G.UI.rotated ? (box.right - e.clientX) / box.width : (e.clientY - box.top) / box.height;
      press(at <= FULL ? 1 : Math.max(0.1, 1 - (0.9 * (at - FULL)) / (0.97 - FULL)));
    };
    const release = (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      press(0);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      finger = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
      read(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === finger) read(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, release);
  }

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

  G.CONTROLS = { DEFS, PEDAL, PADDLE, shifter, throttle };
})(window.G = window.G || {});
