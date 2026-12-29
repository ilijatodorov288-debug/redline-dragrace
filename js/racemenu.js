/* The race menu: class ladders, cups, highway runs and pink slips. */
(function (G) {
  'use strict';
  const { DATA, PHYS, CAREER, KIT } = G;
  const { money, btn, seg, badge, classOfBuild, trophy } = KIT;
  const KINDS = [['drag', 'Drag'], ['cup', 'Tournament'], ['highway', 'Highway'], ['cruise', 'Endless'], ['pinks', 'Pinks']];
  const STRIP = [[201, '1/8 mi'], [402, '1/4 mi'], [804, '1/2 mi']];
  const DISTS = { drag: STRIP, pinks: STRIP, highway: [[1600, '1.6 km'], [3200, '3.2 km'], [6400, '6.4 km']] };

  const model = (car) => DATA.CAR[car.build.carId].model;
  const driverCard = (d, o) => {
    const s = PHYS.makeSpec(G.rivalBuild(d));
    return `<div class="rival ${o.cls || ''}">${o.tag ? `<s>${o.tag}</s>` : ''}<h3>${d.name}</h3><canvas data-car="rival:${d.id}"></canvas>
      <p>${s.car.model}<br>${s.hp} hp</p><div class="row between">${badge(s)}<span class="prize">${o.stake || ''}</span></div>${o.action}</div>`;
  };

  // How to get a car of `cls` under you: swap to one you own, or what to do to this one.
  function classFix(o, cls) {
    const { save, car, mine } = o;
    const others = save.cars.filter((c) => c !== car && !c.blown && classOfBuild(c.build) === cls).slice(0, 2);
    if (others.length) return { note: '', buttons: others.map((c) => btn('pick', 'Use ' + model(c), 'primary', c.uid)).join('') };
    const from = PHYS.CLASS_FROM[PHYS.CLASSES.indexOf(cls)];
    const quicker = PHYS.CLASSES.indexOf(mine) > PHYS.CLASSES.indexOf(cls);
    return {
      note: quicker ? 'Yours is too quick. Take parts off, or buy a slower car.' : `Tune yours to ${from}+ rating, or buy ${'ASX'.includes(cls) ? 'an' : 'a'} ${cls} car.`,
      buttons: (quicker ? btn('nav', 'Workshop', '', 'build') : btn('nav', 'Shop', 'primary', 'shop')) + btn('nav', 'Dealer', '', 'dealer'),
    };
  }

  // Shown in place of the test card when the car in use is not of the class on screen.
  function needClass(o, cls) {
    const { note, buttons } = classFix(o, cls);
    const fix = note ? `<p>${note}</p><div class="row">${buttons}</div>` : buttons;
    return `<div class="rival practice need"><h3>${cls} cars only</h3><p>Your ${model(o.car)} is <b class="pi-${o.mine}">${o.mine} class</b></p>${fix}</div>`;
  }

  function testCard(o) {
    const { save, view, car } = o;
    const et = save.best[view.meters], sprint = save.sprint[save.units];
    return `<div class="rival practice"><h3>Test &amp; Tune</h3><canvas data-car="own:${car.uid}"></canvas>
      <p>Best ET <b>${et ? et.toFixed(3) + 's' : '–'}</b><br>Best ${save.units === 'mph' ? '0–60' : '0–100'} <b>${sprint ? sprint.toFixed(2) + 's' : '–'}</b><br>Top speed <b>${save.top ? KIT.speed(save.top, save.units) : '–'}</b></p>${btn('practice', 'Run', 'primary')}</div>`;
  }

  function ladder(o, cls) {
    const { save, view, mine } = o;
    const fits = mine === cls;
    const rungs = DATA.LADDERS[cls].map((d, i) => {
      const open = CAREER.rungOpen(save, cls, i), beaten = save.beaten.includes(d.id), boss = i === DATA.LADDERS[cls].length - 1;
      const action = !open ? btn('noop', 'Locked', 'poor') : !fits ? btn('noop', cls + ' car only', 'poor') : btn('ladder', beaten ? 'Rematch' : 'Race', 'primary', d.id);
      return driverCard(d, {
        cls: ['rung', open ? '' : 'locked', beaten ? 'beaten' : '', boss ? 'boss' : '', open && !beaten ? 'next' : ''].join(' '),
        tag: boss ? 'Class boss' : 'Step ' + (i + 1),
        stake: money(CAREER.purse(d, beaten, 'drag', view.meters)),
        action,
      });
    }).join('');
    return o.pages('ladder-' + cls, 'ladder', 'rivals', (fits ? testCard(o) : needClass(o, cls)) + rungs);
  }

  // Quarter-mile time of the car in use, to hold up against the tournament's drivers.
  const myTime = (car) => PHYS.simulateDrag(PHYS.makeSpec(car.build), 402).time;

  // ---------- the cup ----------
  // Column widths in the bracket, left to right: five a side and the trophy's in the middle.
  const WIDTHS = [1.5, 1.05, 1.05, 1.05, 1.05, 1.2, 1.05, 1.05, 1.05, 1.05, 1.5];
  const EDGES = WIDTHS.reduce((list, w) => list.concat(list[list.length - 1] + w), [0]).map((x, _, all) => (x * 100) / all[all.length - 1]);
  // How far down each name's line is, as a percentage. The opening ten stand in five pairs; every later
  // name is level with the middle of the ones it comes from.
  const ROWS = CAREER.LINKS.reduce((cols, links) => cols.concat([links.map((l) => l.reduce((sum, i) => sum + cols[cols.length - 1][i], 0) / l.length)]),
    [Array.from({ length: 10 }, (_, i) => ((i + 0.62 + Math.floor(i / 2) * 0.3) * 100) / 11.3)]);

  // The bracket, filled in as far as the races you have won. round -1 is before you have entered.
  function tree(cls, round) {
    const known = Math.max(round, 0);
    const lines = [], won = [], names = [];
    CAREER.bracket(cls).map(CAREER.columns).forEach((cols, side) => {
      const x = (pct) => (side ? 100 - pct : pct);
      cols.forEach((col, k) => col.forEach((id, i) => {
        const y = ROWS[k][i], from = x(EDGES[k]), to = x(EDGES[k + 1]);
        lines.push(`M${from} ${y}H${to}`);
        if (k > known) return;
        const you = id === CAREER.YOU;
        if (you) won.push(`M${from} ${y}H${to}` + (k < known ? `V${ROWS[k + 1][0]}` : ''));
        // Next up: the other name in your race, or the far side's finalist.
        const foe = round >= 0 && k === round && (round < 4 ? !side && i === 1 : side === 1);
        const out = k < known && !cols[k + 1].includes(id);
        const d = DATA.RIVAL[id];
        const name = you ? 'You' : d.name;
        const car = k ? '' : `<small>${you ? 'Your car' : DATA.CAR[d.car].model}</small>`;
        names.push(`<div class="bk ${side ? 'r' : ''} ${you ? 'me' : foe ? 'foe' : out ? 'out' : ''}" style="left:${Math.min(from, to)}%;width:${Math.abs(to - from)}%;top:${y}%">${name}${car}</div>`);
      }));
      CAREER.LINKS.forEach((links, k) => links.forEach((l) => {
        if (l.length > 1) lines.push(`M${x(EDGES[k + 1])} ${ROWS[k][l[0]]}V${ROWS[k][l[1]]}`);
      }));
    });
    lines.push(`M${EDGES[5]} ${ROWS[4][0]}H${EDGES[6]}`);
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${lines.join('')}"/><path class="won" d="${won.join('')}"/></svg>${names.join('')}`;
  }

  // Above the final: the cup. Below it: the race you are up to, or how to get in.
  function cup(o, cls) {
    const { save, view, car, mine } = o;
    const running = save.cup && save.cup.cls === cls ? save.cup : null;
    const { fee, prize } = CAREER.CUPS[cls];
    const repair = car.blown ? `<p class="alert">Repair your engine first.</p><div class="row">${o.repair}</div>` : '';
    let card;
    if (running) {
      const d = DATA.RIVAL[CAREER.cupFoe(running)];
      const entered = save.cars.find((c) => c.uid === running.uid);
      const stage = ['Round of 20', 'Round of 10', 'Last six', 'Semi-final', 'Final'][running.round];
      const action = car.uid !== running.uid ? btn('pick', 'Use your ' + model(entered), 'primary', running.uid)
        : car.blown ? repair
        : mine !== cls ? `<p class="alert">Your car is ${mine} class now. This cup is ${cls} only.</p>`
        : btn('cuprace', 'Race', 'primary big');
      const times = car.uid === running.uid && !car.blown ? ` · you <b>${myTime(car).toFixed(2)}s</b>` : '';
      card = `<canvas data-car="rival:${d.id}"></canvas><h3>${stage} · ${d.name}</h3><p>${DATA.CAR[d.car].model} · ${CAREER.etOf(d.id).toFixed(2)}s${times}</p>
        ${action}${btn('cupquit', view.confirm === 'cupquit' ? 'Tap again to drop out' : 'Drop out', 'danger')}`;
    } else if (save.cup) {
      card = `<p class="alert">You are still in the ${save.cup.cls} cup.</p>${btn('cls', `Back to the ${save.cup.cls} cup`, 'primary', save.cup.cls)}`;
    } else if (car.blown) card = repair;
    else if (mine !== cls) {
      const { note, buttons } = classFix(o, cls);
      card = `<h3>${cls} cars only</h3>${note ? `<p>${note}</p>` : ''}<div class="row">${buttons}</div>`;
    } else {
      const path = CAREER.cupPath(cls);
      card = `<p>Knockout. Five wins takes the cup.</p>
        <p>They run ${CAREER.etOf(path[0].id).toFixed(2)}s to ${CAREER.etOf(path[4].id).toFixed(2)}s · you <b>${myTime(car).toFixed(2)}s</b></p>
        ${btn('entercup', 'Enter ' + money(fee), 'primary big ' + (save.cash < fee ? 'poor' : ''), cls)}`;
    }
    const mid = `left:${EDGES[4]}%;width:${EDGES[7] - EDGES[4]}%`;
    return `<div class="bracket pi-${cls}">${tree(cls, running ? running.round : -1)}
      <div class="bk-cup" style="${mid}">${trophy}<b>${cls} Cup</b><em>${money(prize)} + Legend crate</em>${save.trophies.includes(cls) ? '<span>✓ Won</span>' : ''}</div>
      <div class="bk-next" style="${mid}">${card}</div></div>`;
  }

  const classTabs = (o, cls) => `<div class="classes">${PHYS.CLASSES.map((c) => `<button class="pi-${c} ${c === cls ? 'on' : ''} ${c === o.mine ? 'mine' : ''}" data-act="cls" data-id="${c}"><b>${c}</b><small>${o.save.trophies.includes(c) ? trophy : o.view.kind === 'cup' ? 'Cup' : CAREER.rungsCleared(o.save, c) + '/' + DATA.LADDERS[c].length}</small></button>`).join('')}</div>`;

  // The 13 rivals of the highway and of pink slips, beaten in order.
  function rivals(o) {
    const { save, view, car } = o, pinks = view.kind === 'pinks';
    const practice = pinks ? `<div class="rival practice"><h3>Winner takes all</h3><canvas data-car="own:${car.uid}"></canvas><p>Your car against theirs on the strip. Lose, red-light, blow up or quit and it's gone.</p></div>` : '';
    const next = DATA.RIVALS.findIndex((r) => !save.beaten.includes(r.id));
    const cards = DATA.RIVALS.map((r, i) => {
      const open = o.unlocked(i), beaten = save.beaten.includes(r.id);
      const taken = pinks && save.pinks.includes(r.id);
      const action = !open ? btn('noop', 'Locked', 'poor')
        : !pinks ? btn('challenge', beaten ? 'Rematch' : 'Race', 'primary', r.id)
        : taken ? btn('noop', 'Won', 'good') : btn('bet', 'Bet my car', o.canBet ? 'warn' : 'poor', r.id);
      return driverCard(r, {
        cls: [open ? '' : 'locked', beaten ? 'beaten' : '', i === next ? 'next' : ''].join(' '),
        stake: pinks ? (taken ? 'Yours' : 'Their car') : money(CAREER.purse(r, beaten, 'highway', view.meters, save.traffic)),
        action,
      });
    }).join('');
    return o.pages('rivals-' + view.kind, 'grid', 'rivals', practice + cards);
  }

  const betSheet = (car, rival) => `<div class="modal" data-act="unbet"><div class="panel dialog bet" data-act="noop">
      <h3>Race for pink slips?</h3>
      <div class="versus"><div><canvas data-car="own:${car.uid}"></canvas><b>${model(car)}</b><small>yours</small></div>
        <span>VS</span><div><canvas data-car="rival:${rival.id}"></canvas><b>${DATA.CAR[rival.car].model}</b><small>${rival.name}</small></div></div>
      <p>The winner keeps both cars. A red light, a blown engine or quitting counts as a loss.</p>
      <div class="row between">${btn('unbet', 'Back out')}${btn('pinks', 'Race for it', 'primary big', rival.id)}</div>
    </div></div>`;

  /*
   * o: { save, view, car, repair (buttons for a dead engine), locations (buttons), unlocked(i), canBet }
   * view.kind, view.cls and view.meters are settled here.
   */
  function markup(o) {
    const { save, view, car } = o;
    const kind = view.kind, classed = kind === 'drag' || kind === 'cup';
    o.mine = classOfBuild(car.build);
    const cls = view.cls || (kind === 'cup' && save.cup ? save.cup.cls : o.mine);
    const dists = DISTS[kind] || [];
    if (dists.length && !dists.some((d) => d[0] === view.meters)) view.meters = dists[kind === 'highway' ? 0 : 1][0];
    const road = kind === 'highway' || kind === 'cruise';
    const flow = road ? `<div class="flow"><small>Traffic</small>${seg('traffic', [['off', 'Off'], ['light', 'Light $'], ['normal', 'Normal $$'], ['busy', 'Busy $$$']], save.traffic)}</div>` : '';
    // The bracket wants the height: the cup has its classes beside the kinds and races where Drag was set.
    const bracket = kind === 'cup';
    const running = bracket && save.cup && save.cup.cls === cls;
    const head = `<div class="row between">${seg('kind', KINDS, kind)}${dists.length ? seg('meters', dists, view.meters, true) : ''}${bracket && !running ? classTabs(o, cls) : ''}</div>`
      + (bracket ? '' : `<div class="pickers ${classed ? 'two' : ''}">${classed ? classTabs(o, cls) : ''}<div class="locs">${o.locations}</div>${flow}</div>`);
    if (car.blown && kind !== 'cup') return head + `<div class="empty"><h2>Engine is blown</h2><div class="row">${o.repair}</div></div>`;
    if (kind === 'drag') return head + ladder(o, cls);
    if (kind === 'cup') return head + cup(o, cls);
    if (kind === 'cruise') {
      return head + `<div class="panel cruise"><div><h2>Highway Run</h2><p>Only cut-ups pay: swerve out from behind a car at the last moment and get past it at ${save.units === 'mph' ? '62 mph' : '100 km/h'} or more. Busier traffic pays more, an empty road pays nothing. Refuel at the stations. Over ${save.units === 'mph' ? '93 mph' : '150 km/h'} the police chase you; a crash at ${save.units === 'mph' ? '155 mph' : '250 km/h'} or more ends the run.</p></div>
        <div class="record"><small>Best run</small><b>${(save.cruiseBest / 1000).toFixed(2)} km</b></div>${btn('cruise', 'Drive', 'primary big')}</div>`;
    }
    return head + rivals(o) + (kind === 'pinks' && view.bet ? betSheet(car, DATA.RIVAL[view.bet]) : '');
  }

  G.RACEMENU = { markup };
})(window.G);
