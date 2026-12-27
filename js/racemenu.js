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

  // Shown in place of the test card when the car in use is not of the class on screen.
  function needClass(o, cls) {
    const { save, car, mine } = o;
    const others = save.cars.filter((c) => c !== car && !c.blown && classOfBuild(c.build) === cls).slice(0, 2);
    const from = PHYS.CLASS_FROM[PHYS.CLASSES.indexOf(cls)];
    const quicker = PHYS.CLASSES.indexOf(mine) > PHYS.CLASSES.indexOf(cls);
    const fix = others.length
      ? others.map((c) => btn('pick', 'Use ' + model(c), 'primary', c.uid)).join('')
      : `<p>${quicker ? 'Yours is too quick. Take parts off, or buy a slower car.' : `Tune yours to ${from}+ rating, or buy a ${cls} car.`}</p>
         <div class="row">${quicker ? btn('nav', 'Workshop', '', 'build') : btn('nav', 'Shop', 'primary', 'shop')}${btn('nav', 'Dealer', '', 'dealer')}</div>`;
    return `<div class="rival practice need"><h3>${cls} cars only</h3><p>Your ${model(car)} is <b class="pi-${mine}">${mine} class</b></p>${fix}</div>`;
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

  function bracket(o) {
    const { save, view, car, mine } = o, cup = save.cup;
    const now = CAREER.cupRound(cup);
    const slot = (id, round) => {
      if (!id) return '<span class="tbd">?</span>';
      const out = cup.rounds[round + 1] && !cup.rounds[round + 1].includes(id);
      return `<span class="${id === 'me' ? 'me' : ''} ${out ? 'gone' : ''}">${id === 'me' ? 'You' : DATA.RIVAL[id].name}</span>`;
    };
    const rounds = CAREER.ROUNDS.map((name, r) => {
      const field = cup.rounds[r];
      const pairs = Array.from({ length: 4 >> r }, (_, i) => {
        const a = field && field[i * 2], b = field && field[i * 2 + 1];
        return `<div class="pair ${r === now && (a === 'me' || b === 'me') ? 'mine' : ''}">${slot(a, r)}${slot(b, r)}</div>`;
      }).join('');
      return `<div class="round"><h4>${name}</h4><div>${pairs}</div></div>`;
    }).join('');
    const entered = save.cars.find((c) => c.uid === cup.uid);
    const action = car.uid !== cup.uid ? btn('pick', 'Use your ' + model(entered), 'primary', cup.uid)
      : car.blown ? '<p class="alert">Repair your engine first.</p>'
      : mine !== cup.cls ? `<p class="alert">Your car is ${mine} class now. This cup is ${cup.cls} only.</p>`
      : btn('cuprace', 'Race', 'primary big');
    const foe = driverCard(DATA.RIVAL[CAREER.cupFoe(cup)], { cls: 'foe', tag: CAREER.ROUNDS[now], action });
    return `<div class="cupwrap"><div class="panel bracket">${rounds}<div class="round final"><h4>${cup.cls} Cup</h4><div>${trophy}<b>${money(CAREER.CUPS[cup.cls].prize)}</b></div></div></div>${foe}</div>
      <div class="cupfoot"><span>Lose once and you're out. Reach the final and your entry comes back.</span>${btn('cupquit', view.confirm === 'cupquit' ? 'Tap again to drop out' : 'Drop out', 'danger')}</div>`;
  }

  function cup(o, cls) {
    const { save, car, mine } = o;
    if (save.cup && save.cup.cls === cls) return bracket(o);
    const { fee, prize } = CAREER.CUPS[cls];
    const action = save.cup ? `<p class="alert">You are still in the ${save.cup.cls} cup.</p>${btn('cls', `Back to the ${save.cup.cls} cup`, 'primary', save.cup.cls)}`
      : car.blown ? '<p class="alert">Repair your engine first.</p>'
      : mine !== cls ? '' : btn('entercup', 'Enter ' + money(fee), 'primary big ' + (save.cash < fee ? 'poor' : ''), cls);
    const side = !save.cup && !car.blown && mine !== cls ? needClass(o, cls) : '';
    return `<div class="cupwrap"><div class="panel cupcard pi-${cls}">${trophy}<div>
        <h2>${cls} Class Cup</h2><p>8 drivers, 3 knockout rounds over the quarter mile. ${cls} cars only, and they leave the line quicker than usual.</p>
        <div class="purse"><span>Winner takes</span><b>${money(prize)}</b><em>+ Legend crate + trophy</em></div>
        ${save.trophies.includes(cls) ? '<p class="won">✓ You have won this cup</p>' : ''}${action}</div></div>${side}</div>`;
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
        stake: pinks ? (taken ? 'Yours' : 'Their car') : money(CAREER.purse(r, beaten, 'highway', view.meters)),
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
    const flow = road ? `<div class="flow"><small>Traffic</small>${seg('traffic', [['off', 'Off'], ['light', 'Light'], ['normal', 'Normal'], ['busy', 'Busy']], save.traffic)}</div>` : '';
    const head = `<div class="row between">${seg('kind', KINDS, kind)}${dists.length ? seg('meters', dists, view.meters, true) : ''}</div>
      <div class="pickers ${classed ? 'two' : ''}">${classed ? classTabs(o, cls) : ''}<div class="locs">${o.locations}</div>${flow}</div>`;
    if (car.blown && kind !== 'cup') return head + `<div class="empty"><h2>Engine is blown</h2><div class="row">${o.repair}</div></div>`;
    if (kind === 'drag') return head + ladder(o, cls);
    if (kind === 'cup') return head + cup(o, cls) + (car.blown ? `<div class="row">${o.repair}</div>` : '');
    if (kind === 'cruise') {
      return head + `<div class="panel cruise"><div><h2>Highway Run</h2><p>Cash for distance and close passes. Refuel at the stations. Over ${save.units === 'mph' ? '93 mph' : '150 km/h'} the police chase you. Knocks slow you down; a crash at ${save.units === 'mph' ? '155 mph' : '250 km/h'} or more ends the run.</p></div>
        <div class="record"><small>Best run</small><b>${(save.cruiseBest / 1000).toFixed(2)} km</b></div>${btn('cruise', 'Drive', 'primary big')}</div>`;
    }
    return head + rivals(o) + (kind === 'pinks' && view.bet ? betSheet(car, DATA.RIVAL[view.bet]) : '');
  }

  G.RACEMENU = { markup };
})(window.G);
