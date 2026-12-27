/*
 * Manny's tour: a step at a time, from buying a first car to finishing a first race, and a
 * question box for afterwards. It only watches the game and points; nothing is locked while it runs.
 */
(function (G) {
  'use strict';
  const { PEOPLE, DRAGFIT } = G;

  const owned = (car) => (car ? Object.values(car.owned).reduce((n, list) => n + list.length, 0) + car.engines.length : 0);
  // An old hand can have this part maxed out already: then there is nothing to buy or fit.
  const maxed = (c) => !!c.root.querySelector('.buycard .mini-actions .have');
  const fitted = (car) => (car ? Object.values(car.build.parts).reduce((n, v) => n + (v || 0), 0) + car.build.engineId : '');
  const railName = { garage: 'Garage', dealer: 'Dealer', shop: 'Shop', bench: 'Engine', build: 'Workshop', tune: 'Tuning', dyno: 'Dyno', paint: 'Style', race: 'Race' };

  // A stop on the tour: go to a screen, hear what it is for.
  const visit = (screen, text) => ({ id: screen, screen, text, pose: 'point', next: 'Next' });

  /*
   * screen: where the step happens (the rail button is pointed at until you are there).
   * target: what to light up there. avoid: what else the box should not cover.
   * done(ctx, mem): the step finishes itself. next: a button that finishes it.
   * small: a strip along the top, for screens with no room to spare.
   */
  const STEPS = [
    { id: 'hello', text: "Yo, I'm Manny, your mechanic. I'll walk you through the whole place and get you to your first race.", pose: 'wave', next: "Let's go", modal: true },
    { id: 'car', screen: 'dealer', target: '[data-act=buycar]', avoid: ['.strip', '.buy'], text: 'First you need wheels. Pick a car from the row at the bottom, then hit Buy. The Miata is a cheap, honest start.', pose: 'point', done: (c) => c.save.cars.length > 0 },
    { id: 'garage', screen: 'garage', target: '.rail', avoid: ['.actions', '.stats'], text: 'This is your garage. Tap things in the room, or use these buttons on the left, to get around.', pose: 'wave', next: 'Next' },
    { id: 'toshop', screen: 'shop', text: "Let's get you a part.", pose: 'point', done: (c) => c.view.screen === 'shop' },
    { id: 'pick', screen: 'shop', target: ['[data-act=shopsel][data-id=intake]', '[data-act=shopdept][data-id=intake]'], small: true, text: 'The part store. Dee runs the counter. Tap things in the room to shop: start with the blue air filter, the Intake.', done: (c) => !!c.view.shop.part },
    { id: 'buy', screen: 'shop', target: '.buycard [data-act=buy]', small: true, text: 'This shows what the part changes: power, quarter mile and class. Tap Buy.', enter: (c, mem) => { mem.owned = owned(c.car); }, done: (c, mem) => owned(c.car) > mem.owned || !!c.root.querySelector('.buycard [data-act=gofit]') || maxed(c), next: 'Skip' },
    { id: 'fit', screen: 'shop', target: '.buycard [data-act=gofit]', small: true, text: "It's on your shelf now. Parts only work once they're bolted on. Tap Fit it.", done: (c) => c.view.screen === 'build' || maxed(c), next: 'Skip' },
    { id: 'drag', screen: 'build', target: '.pc[data-drag]', avoid: ['.cards'], text: 'Now drag a part off the list, onto the engine, and drop it on the glowing spot.', pose: 'point', enter: (c, mem) => { mem.fitted = fitted(c.car); c.hooks.list('intake'); }, done: (c, mem) => fitted(c.car) !== mem.fitted, next: 'Skip' },
    { id: 'stress', screen: 'build', target: '.p-build .readout', avoid: ['.cards'], text: 'Numbers update right away. Watch Engine Stress and Heat: push past what it can take and it blows, and a rebuild costs as much as the car.', pose: 'think', next: 'Next' },
    Object.assign(visit('bench', 'The engine room. Hold the gas and watch it work: pistons, turbo and oil all move with the revs.'), { avoid: ['.deck'] }),
    visit('tune', 'Tuning: gear ratios, boost, fuel and timing. Small changes win races. Big ones blow engines.'),
    visit('dyno', 'The dyno. Hold the gas on the rollers to read live horsepower. A new record pays you cash.'),
    visit('paint', 'Style: paint, wheels, body kits, underglow. Make it yours.'),
    { id: 'race', screen: 'race', small: true, text: 'Race. Your car has a class, D up to X, and you only race your own class. Climb each ladder to its boss. Cups, highway and pink slips are here too.', next: 'Next' },
    { id: 'run', screen: 'race', target: ['.rival.next [data-act=ladder]', '.rivals [data-act=ladder]', '[data-act=practice]'], avoid: ['.seg'], small: true, text: 'Your first race! Same class as you, nothing to lose, and the winner gets paid. Tap Race.', done: (c) => c.racing, enter: (c) => c.hooks.drag() },
    { id: 'drive', race: true, text: '', done: (c) => !c.racing },
    { id: 'after', text: "That's your first race! Win or lose, every race pays XP, XP fills crates, and crates drop parts, engines, even cars. Win races for money, then buy bigger parts.", pose: 'thumbs', next: 'Next', modal: true },
    { id: 'bye', text: 'That\u2019s the tour. Tap the ? button any time to ask me something. Go build something fast.', pose: 'wrench', next: 'Done', modal: true },
  ];

  const FAQ = [
    ['How do I make money?', 'Win drag races, run the highway (you are paid by distance), set dyno records, open crates and level up. You can sell a car from the gear menu in the garage.'],
    ['What do D, C, B, A, S, X mean?', 'Classes. Your car gets a rating from its power, weight and grip: D is under 280, C from 280, B from 350, A from 430, S from 520, X from 640. Ladders and cups only let in cars of their class.'],
    ['How do I launch?', 'Hold the Brake to stage, hold the Gas to rev, and let go of the Brake on green. Go early and it is a red light.'],
    ['Why did my engine blow?', 'Too much power for its insides (Engine Stress) or too much heat. Forged pistons and rods hold more. A radiator, oil cooler and intercooler keep it cool.'],
    ['Turbo or supercharger?', 'A supercharger pushes from low revs with no wait. Turbos make more up top, but bigger ones take longer to spool. Both want more fuel.'],
    ['Which gearbox?', 'The 4-speed drag box shifts hard and fast for the quarter mile, but runs out on long roads. The 7 and 8-speed keep a big engine in its power.'],
    ['What are crates?', 'Every race gives XP. Each 100 XP is a Street crate, each level a Pro crate, and winning a cup gets you a Legend crate.'],
    ['What are pink slips?', 'You bet your car against theirs. Win and it is yours. Lose, red-light, blow up or quit and yours is gone.'],
    ['What about the cops?', 'Pass one too fast on the highway, or stay over 200, and they chase. Pull away to lose them. If they catch you, you pay.'],
    ['How do I stop and reverse?', 'On the highway, brake to a full stop, then tap Reverse, or the \u2212 paddle below 1st. With the Clutch box, hold the clutch first. The bottom lane is the emergency lane, and End run finishes when you like.'],
  ];

  let hooks = null, box = null, man = null, spot = null, dim = null, root = null;
  let step = -1, mem = {}, shown = '', talkUntil = 0, pose = 'rest', raf = 0, timer = 0, asking = false;

  const ctx = () => Object.assign({ hooks, root: document.getElementById('screen') }, hooks.state());

  function build(stage) {
    root = document.createElement('div');
    root.id = 'tutor';
    root.hidden = true;
    root.innerHTML = '<div class="tdim" hidden></div><div class="tspot" hidden></div><canvas class="tman"></canvas><div class="tbox"></div>';
    stage.append(root);
    [dim, spot, man, box] = root.children;
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-t]');
      if (!el) return;
      e.stopPropagation();
      hooks.sound();
      const act = el.dataset.t;
      if (act === 'next') advance();
      else if (act === 'skip') stop(true);
      else if (act === 'tour') { asking = false; start(); }
      else if (act === 'close') { asking = false; hide(); if (step >= 0) resume(); else cancelAnimationFrame(raf); }
      else if (act === 'q') { showQuestions(+el.dataset.i); }
    });
  }

  function mount(stage, h) { hooks = h; build(stage); }

  function animate() {
    cancelAnimationFrame(raf);
    let last = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 40 || root.hidden || man.hidden) return;
      last = now;
      const small = root.classList.contains('small');
      const w = man.clientWidth, h = man.clientHeight, k = Math.min(3, (window.devicePixelRatio || 1) * hooks.scale());
      if (man.width !== Math.round(w * k)) { man.width = Math.round(w * k); man.height = Math.round(h * k); }
      const c = man.getContext('2d');
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, w, h);
      const t = now / 1000;
      // The strip only has room for his head and shoulders.
      if (small) PEOPLE.draw(c, w / 2 - 60 * 0.62, -1, 0.62, { who: 'manny', pose: 'rest', t, talking: now < talkUntil, legs: false });
      else PEOPLE.draw(c, w / 2 - 60 * 0.66, h - 220 * 0.66, 0.66, { who: 'manny', pose, t, talking: now < talkUntil });
    };
    raf = requestAnimationFrame(frame);
  }

  function hide() {
    root.hidden = true;
    shown = '';
  }

  function start() {
    asking = false;
    step = 0;
    mem = {};
    shown = '';
    enter();
    resume();
  }
  function resume() {
    clearInterval(timer);
    timer = setInterval(sync, 200);
    animate();
    sync();
  }
  function stop(done) {
    step = -1;
    clearInterval(timer);
    cancelAnimationFrame(raf);
    hide();
    if (done) hooks.finish();
  }
  function enter() {
    mem = {};
    const s = STEPS[step];
    if (s.enter) s.enter(ctx(), mem);
  }
  function advance() {
    step++;
    shown = '';
    if (step >= STEPS.length) { stop(true); return; }
    enter();
    sync();
  }

  // Where an element is, in the stage's own pixels.
  function rectOf(el) {
    const stage = document.getElementById('stage'), r = el.getBoundingClientRect();
    const a = DRAGFIT.local(stage, r.left, r.top), b = DRAGFIT.local(stage, r.right, r.bottom);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

  // Puts Manny and his box in the corner that covers least of what matters.
  function dock(rects) {
    const W = hooks.width(), bw = 270, bh = box.offsetHeight || 110;
    const corners = [
      { man: [66, 230], box: [152, 386 - bh - 34] },
      { man: [W - 90, 230], box: [W - 94 - bw, 386 - bh - 34] },
      { man: [W - 90, 2], box: [W - 94 - bw, 10] },
      { man: [66, 2], box: [152, 10] },
    ];
    const cost = (k) => rects.reduce((n, [r, weight]) => n + weight * (overlap(r, { x: k.man[0], y: k.man[1], w: 84, h: 160 }) + overlap(r, { x: k.box[0], y: k.box[1], w: bw, h: bh })), 0);
    let best = corners[0];
    for (const k of corners) if (cost(k) < cost(best)) best = k;
    man.style.left = best.man[0] + 'px'; man.style.top = best.man[1] + 'px';
    box.style.left = best.box[0] + 'px'; box.style.top = best.box[1] + 'px';
    // The tail points across to him.
    box.classList.toggle('right', best.man[0] > best.box[0]);
  }

  function paintBox(s, text, next, extra) {
    const key = [s.id, text, next, extra].join('|');
    if (key === shown) return;
    shown = key;
    box.innerHTML = `<h5>Manny<em>${step + 1}/${STEPS.length}</em></h5><p>${text}</p>
      <div class="trow"><button class="tlink" data-t="skip">Skip tour</button>${next ? `<button class="tbtn" data-t="next">${next}</button>` : ''}</div>`;
    talkUntil = performance.now() + Math.min(3200, 500 + text.length * 22);
  }

  // What to say while the race is on.
  function raceHint(c) {
    const r = c.race;
    if (!r) return '';
    const clutch = r.box === 'clutch';
    if (r.phase === 'stage') return clutch ? 'Hold the CLUTCH pedal and put it in 1st.' : 'Hold the BRAKE (left pedal) to line up.';
    if (r.phase === 'count') return clutch ? 'Rev it, then let the clutch out on GREEN.' : 'Keep BRAKE held, rev with GAS. Let go of the BRAKE on GREEN.';
    if (r.phase === 'run') return r.box === 'auto' ? 'Foot down! It shifts itself on AUTO (button top right).' : 'Tap the + paddle when the lights flash. − shifts down.';
    return 'Good run.';
  }

  function sync() {
    if (step < 0 || asking || !hooks) return;
    let c = ctx(), s = STEPS[step], guard = 0;
    while (s && s.done && s.done(c, mem) && guard++ < STEPS.length) {
      step++;
      shown = '';
      if (step >= STEPS.length) { stop(true); return; }
      enter();
      c = ctx();
      s = STEPS[step];
    }
    if (!s) return;
    // Nothing shows while a part is being dragged or dropped in.
    if (c.root.querySelector('.split.lifting, .split.fitting')) { root.hidden = true; return; }
    if (c.racing && !s.race) { root.hidden = true; return; }
    root.hidden = false;

    const W = hooks.width();
    if (s.race) {
      root.className = 'small race';
      dim.hidden = spot.hidden = true;
      // Top left, under the quit button: the gauge, paddles and pedals own the bottom of the screen.
      man.hidden = false;
      man.style.left = '10px'; man.style.top = '50px';
      box.style.left = '66px'; box.style.top = '52px';
      box.style.bottom = '';
      box.style.width = '210px';
      box.classList.remove('right');
      // The time slip covers that corner once the run is timed, and it has its own Results button.
      root.hidden = !!c.race && c.race.me.time !== null;
      paintBox(s, raceHint(c), '', '');
      return;
    }
    box.style.bottom = '';

    let text = s.text, next = s.next || '', target = null, small = !!s.small;
    pose = s.pose || 'rest';
    // Somewhere else: point at the way there.
    const away = s.screen && c.view.screen !== s.screen;
    if (away) {
      text = (s.id === 'toshop' ? s.text + ' ' : '') + `Tap <b>${railName[s.screen]}</b> on the left.`;
      next = '';
      target = c.root.querySelector(`.rail [data-id=${s.screen}]`);
      if (!target) { text = 'Head back to the garage first.'; target = c.root.querySelector('[data-act=nav]'); }
      small = false;
    } else if (s.id === 'toshop') {
      text = s.text;
    } else if (s.target) {
      for (const sel of [].concat(s.target)) { target = c.root.querySelector(sel); if (target) break; }
      // The thing it points at is gone (closed, sold out): offer a way on.
      if (!target && !next) next = 'Skip';
    }
    root.className = small ? 'small' : '';
    dim.hidden = !s.modal;
    man.hidden = false;
    paintBox(s, text, next, away);

    if (target) {
      const r = rectOf(target);
      spot.hidden = false;
      spot.style.left = r.x - 4 + 'px'; spot.style.top = r.y - 4 + 'px';
      spot.style.width = r.w + 8 + 'px'; spot.style.height = r.h + 8 + 'px';
    } else spot.hidden = true;

    if (small) {
      // A strip across the top, or along the bottom if what it points at is up there.
      const low = target && rectOf(target).y < 90;
      man.style.left = '70px'; man.style.top = low ? '320px' : '2px';
      box.style.left = '124px'; box.style.top = low ? '326px' : '5px';
      box.style.width = W - 132 + 'px';
      box.classList.remove('right');
    } else {
      box.style.width = '';
      if (s.modal) {
        man.style.left = W / 2 - 190 + 'px'; man.style.top = '110px';
        box.style.left = W / 2 - 98 + 'px'; box.style.top = '132px';
        box.classList.remove('right');
      } else {
        const rects = [];
        if (target) rects.push([rectOf(target), 4]);
        for (const sel of s.avoid || []) c.root.querySelectorAll(sel).forEach((el) => rects.push([rectOf(el), 1]));
        dock(rects);
      }
    }
  }

  // ---------- the question box ----------
  function showQuestions(i) {
    asking = true;
    root.hidden = false;
    root.className = 'ask';
    dim.hidden = false;
    spot.hidden = true;
    man.hidden = false;
    const W = hooks.width();
    box.style.bottom = '';
    pose = i === undefined ? 'think' : 'point';
    man.style.left = '40px'; man.style.top = '200px';
    box.style.left = '132px'; box.style.top = '14px'; box.style.width = W - 160 + 'px';
    box.classList.remove('right');
    const list = FAQ.map(([q], k) => `<button class="tq ${k === i ? 'on' : ''}" data-t="q" data-i="${k}">${q}</button>`).join('');
    const answer = i === undefined ? 'What do you want to know? Tap a question.' : FAQ[i][1];
    box.innerHTML = `<h5>Ask Manny<button class="tx" data-t="close" aria-label="Close">✕</button></h5><div class="tqs">${list}</div><p>${answer}</p>
      <div class="trow"><button class="tlink" data-t="tour">Replay the tour</button><button class="tbtn" data-t="close">Got it</button></div>`;
    talkUntil = performance.now() + Math.min(3200, 500 + answer.length * 18);
    shown = '';
    animate();
  }
  function ask() {
    if (!hooks) return;
    showQuestions();
  }

  G.TUTOR = { mount, start, stop, sync, ask, STEPS, FAQ, get active() { return step >= 0; }, get step() { return step < 0 ? null : STEPS[step].id; } };
})(window.G);
