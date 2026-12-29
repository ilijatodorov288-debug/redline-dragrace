/* The screen after a race: the numbers, what was won and what comes next. */
(function (G) {
  'use strict';
  const { DATA, CAREER, KIT } = G;
  const { money, speed, btn, trophy } = KIT;
  const MARKS = [[201, '1/8 mile'], [402, '1/4 mile'], [804, '1/2 mile'], [1609, '1 mile']];
  const time = (v) => (v === null || v === undefined ? 'DNF' : v.toFixed(3) + 's');
  const pct = (v) => Math.round(Math.max(0.02, Math.min(1, v)) * 100);

  // [label, value] pairs for the run just made.
  function figures(r, save) {
    const u = save.units, out = [];
    if (r.mode === 'cruise') {
      out.push(['Distance', (r.distance / 1000).toFixed(2) + ' km'], ['Top speed', speed(r.top, u)], ['Cut-ups', r.cuts]);
      if (r.fuel) out.push(['Fuel bought', '−' + money(r.fuel)]);
      if (r.duelsWon) out.push(['Street races won', r.duelsWon]);
      if (r.escapes) out.push(['Police escapes', r.escapes]);
      if (r.reason === 'busted') out.push(['Run cash', 'Seized']);
      if (r.fine) out.push(['Police fine', '−' + money(r.fine)]);
      return out;
    }
    if (r.mode === 'drag') {
      out.push(['Reaction', r.reaction === null || r.foul ? '–' : r.reaction.toFixed(3) + 's']);
      out.push([u === 'mph' ? '0–60 mph' : '0–100 km/h', r.sprint === null ? '–' : r.sprint.toFixed(2) + 's']);
      for (const [m, name] of MARKS) {
        const mark = r.marks[m];
        // The race distance always has its row; longer ones only if you drove that far.
        if (mark || m === r.meters) out.push([name, mark ? `${mark.et.toFixed(2)}s <i>${speed(mark.kmh, u)}</i>` : 'DNF']);
      }
    } else {
      out.push(['Your time', time(r.time)], ['Trap speed', r.time === null ? '–' : speed(r.trap, u)]);
    }
    out.push(['Top speed', speed(r.top, u)]);
    if (r.rival) out.push([r.rival.name, time(r.rivalTime)]);
    return out;
  }

  function title(r) {
    if (r.mode === 'cruise') return { blown: 'Engine Blown', busted: 'Busted', wreck: 'Wrecked', empty: 'Out of Fuel' }[r.reason] || 'Run Over';
    if (r.cup && r.cup.state === 'champion') return 'Champion!';
    if (r.pink) return r.win ? 'Car Won' : 'Car Lost';
    if (r.foul) return 'Red Light';
    if (r.cup) return r.cup.state === 'through' ? `${r.cup.round + 1} of ${CAREER.CUP_SIZE} beaten` : 'Knocked Out';
    if (r.blown && !r.win) return 'Engine Blown';
    return r.rival ? (r.win ? 'You Win' : 'You Lose') : 'Run Complete';
  }

  function markup(r, save) {
    const level = CAREER.levelOf(save.xp);
    const good = r.win || (!r.rival && !r.foul && !r.blown && !['busted', 'wreck', 'empty'].includes(r.reason));
    const stats = figures(r, save);
    const won = r.pink ? `<b>${r.win ? '+' : '−'} ${r.pink}</b>` : `<b>${r.cash < 0 ? '−' : '+'}${money(Math.abs(r.cash))}</b>`;
    const got = CAREER.CRATE_TYPES.filter((t) => r.crates[t]).map((t) => `<u class="${t}">+${r.crates[t]} ${t} crate${r.crates[t] > 1 ? 's' : ''}</u>`).join('');
    const next = r.pink ? ''
      : r.cup ? (r.cup.state === 'through' ? btn('cupnext', 'Next race', 'primary big') : btn('cupnext', 'Cups', 'big'))
      : btn('again', 'Race again', 'primary big');
    return `<canvas class="studio result" data-studio="result"></canvas>
      <h1 class="verdict ${good ? 'good' : 'bad'}">${title(r)}</h1>
      ${r.cup && r.cup.state === 'champion' ? `<div class="champ pi-${r.cup.cls}">${trophy}<b>${r.cup.cls} Cup</b></div>` : ''}
      <div class="panel sheet">
        <div class="figs ${stats.length > 8 ? 'tight' : ''}">${stats.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
        <div class="winnings ${(r.pink ? !r.win : r.cash < 0) ? 'lost' : ''}">${won}<span>+${r.xp} XP</span></div>
        <div class="xp"><span>LVL ${level}</span><i><b style="width:${pct((save.xp - CAREER.xpAt(level)) / (CAREER.xpAt(level + 1) - CAREER.xpAt(level)))}%"></b></i></div>
        <div class="xp crate"><span>Crate</span><i><b style="width:${pct(save.crateXp / CAREER.CRATE_XP)}%"></b></i><span>${save.crateXp}/${CAREER.CRATE_XP}</span></div>
        ${got || r.bonusCash ? `<div class="got">${got}${r.bonusCash ? `<u class="level">Level up +${money(r.bonusCash)}</u>` : ''}</div>` : ''}
        ${r.foul ? '<p class="hint">Keep the brake held until the lights turn green.</p>' : ''}
        ${r.blown ? '<p class="alert">Stronger pistons and rods, or less boost, will stop this.</p>' : ''}
        ${r.reason === 'empty' ? '<p class="hint">Tap PIT STOP when a station comes up, before the tank runs dry.</p>' : ''}
        <div class="row between">${btn('nav', 'Garage', r.pink ? 'primary big' : '', 'garage')}${got ? btn('nav', 'Open crate', 'warn', 'crates') : ''}${next}</div>
      </div>`;
  }

  G.RESULTS = { markup };
})(window.G);
