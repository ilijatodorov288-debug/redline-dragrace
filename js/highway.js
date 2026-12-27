/*
 * The open highway around your car: five lanes of traffic, police pursuits and street racers.
 * Every road user covers [x - len, x] of its lane: x is the front bumper, in metres.
 * race.js owns the run; this module reads its state R and keeps its own in R.road.
 * The endless run also has a fuel tank, with stations along the verge to pull into.
 */
(function (G) {
  'use strict';
  const { PHYS, RENDER, AUDIO, FX } = G;
  const LANES = 5;
  const LIMIT = 150 / 3.6;          // over this the police come after you, m/s
  const RADAR_TIME = 2.2;           // seconds over it before a cruiser comes out without being passed
  const COOLDOWN = 20;              // seconds of peace once you have shaken them off
  const WRECK = 250 / 3.6;          // a crash at this speed or more ends the run
  const TAKE_STATION = 320;         // metres ahead at which a station can be pulled into
  const CHALLENGE = 24;             // metres within which a street racer can be called out
  const DUEL = 800;                 // metres
  const COP_TOP = [0, 58, 70, 82];  // a cruiser's top speed at each wanted level, m/s
  // Metres between one car and the next, and how many of the five lanes may be filled within `room` metres.
  const TRAFFIC = {
    off: { gap: [200, 200], room: 0, most: 0, swerve: 0 },
    light: { gap: [80, 140], room: 70, most: 1, swerve: 0.008 },
    normal: { gap: [42, 72], room: 36, most: 2, swerve: 0.02 },
    busy: { gap: [24, 42], room: 24, most: 2, swerve: 0.035 },
  };
  const traffic = (R) => TRAFFIC[R.save.traffic] || TRAFFIC.light;
  const CIVIL = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'hatch', 'hatch', 'van'];
  const CIVIL_PAINT = ['#b8bfcc', '#7d1f2e', '#2d5c92', '#e8e4d6', '#2f6b47', '#c8861c', '#30333d', '#f4f5f7', '#16181f', '#5d6b7a'];
  const COP_CAR = { carId: 'sedan', paint: '#0c0e14', parts: {}, wing: -1, caliper: '#3c414c', rim: '#23262e', wheel: 12 };
  const NAMES = ['KENJI', 'RICO', 'NOVA', 'DEX', 'YUKI', 'BLAZE', 'TITO', 'JETT', 'SASHA', 'LUNA'];
  const RIDES = ['civic', 'ae86', 'silvia', 's2000', 'evo', 'sti', 'rx7', 'supra', 'm3', 'r34', 'mustang', 'camaro', 'hellcat', 'z06', 'viper', 'gt3', 'r35', 'f458', 'aventador', 'chiron'];
  // Build sheets from street to all-out, so there is a racer to match any car.
  const BOLT = { intake: 3, headers: 3, exhaust: 3 };
  const TIERS = [
    {},
    { intake: 1, exhaust: 2, ecu: 1, tires: 1 },
    { intake: 2, headers: 2, exhaust: 2, ecu: 2, tires: 2, clutch: 1, radiator: 1 },
    Object.assign({ ecu: 2, tires: 2, clutch: 2, gearbox: 2, radiator: 2, fuel: 1, weight: 1 }, BOLT),
    Object.assign({ ecu: 3, tires: 3, clutch: 3, gearbox: 3, radiator: 3, oilcooler: 2, fuel: 3, pistons: 2, rods: 2, turbo: 3, wastegate: 1, intercooler: 2, ignition: 1, fueltype: 1, weight: 2, susp: 2 }, BOLT),
  ];

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const carLen = (carId) => G.GEO[carId].L / 100;
  const laneOf = (o) => Math.round(o.y);
  const touching = (a, b) => laneOf(a) === laneOf(b) && a.x > b.x - b.len + 0.3 && b.x > a.x - a.len + 0.3;

  const users = (R) => R.road.traffic.concat(R.road.cops, R.road.tuner ? [R.road.tuner] : []);

  // Is the stretch of a lane between `from` and `to` free of everyone but `skip`?
  function clear(R, lane, from, to, skip) {
    const inside = (x, len, y) => Math.round(y) === lane && x > from && x - len < to;
    if (users(R).some((o) => o !== skip && inside(o.x, o.len, o.y))) return false;
    return ![R.me, R.them].some((r) => r && r !== skip && inside(r.v.x, r.len, r.y));
  }

  function setup(R, api) {
    R.road = { api, traffic: [], cops: [], tuner: null, duel: null, chase: null, speeding: 0, cool: 0, damage: 0,
      fuel: 1, dry: false, low: false, station: 1900, pit: null, spent: 0, nextSpawn: 30, nextCop: 240, nextTuner: 130, behind: 2 };
    R.combo = 0; R.nearCount = 0; R.bonus = 0; R.escapes = 0; R.duelsWon = 0;
  }

  // ---------- traffic ----------
  // Your speed along the road: negative while you back up.
  const mySpeed = (R) => (R.me.v.back ? -R.me.v.v : R.me.v.v);

  // Metres from `o` to your tail, when it is coming up on you in your lane and has to do something about it.
  function inTheWay(R, o, speed) {
    const me = R.me, gap = me.v.x - me.len - o.x;
    if (gap < -1 || (Math.round(me.y) !== o.lane && me.lane !== o.lane)) return null;
    const mine = mySpeed(R), closing = speed - mine;
    if (closing <= 1 && !(gap < 3 && mine < 20)) return null;
    return gap < 4 + (Math.max(0, closing) ** 2) / 20 ? gap : null;
  }

  // Pulls `o` into a free lane beside it, if there is still time to get across.
  function swerveRound(R, o, speed, gap) {
    if (gap < Math.max(1, (speed - mySpeed(R)) * 0.45)) return false;
    const open = [o.lane - 1, o.lane + 1].filter((l) => l >= 0 && l < LANES && clear(R, l, o.x - o.len - 3, o.x + clamp(gap, 4, 25), o));
    if (!open.length) return false;
    o.lane = pick(open);
    o.blink = 1.6;
    return true;
  }

  function civil(x, lane, passed) {
    const carId = lane >= 3 && Math.random() < 0.3 ? 'van' : pick(CIVIL);
    // The far lanes are the fast ones.
    const speed = 31 - lane * 2.2 + rand(-1, 1);
    return { x, lane, y: lane, len: carLen(carId), speed, cruise: speed, spin: 0, blink: 0, passed,
      build: { carId, paint: pick(CIVIL_PAINT), parts: {}, wing: -1, caliper: '#3c414c' } };
  }

  // Traffic only turns up ahead as you cover ground, so while you dawdle some comes past from behind.
  function overtakers(R, dt) {
    const road = R.road, flow = traffic(R);
    if (!flow.most || mySpeed(R) > 16) return;
    road.behind -= dt;
    if (road.behind > 0) return;
    road.behind = rand(flow.gap[0], flow.gap[1]) / 18;
    const x = R.me.v.x - 36;
    // No thicker than the traffic setting allows.
    if (road.traffic.filter((c) => Math.abs(c.x - x) < flow.room).length >= flow.most) return;
    const free = [0, 1, 2, 3, 4].filter((l) => l !== R.me.lane && clear(R, l, x - 14, x + 14));
    if (free.length) road.traffic.push(civil(x, pick(free), true));
  }

  function spawnTraffic(R) {
    const road = R.road, lead = R.me.v.x, flow = traffic(R);
    while (road.nextSpawn < lead + 160) {
      const x = road.nextSpawn;
      // A race down the highway gets a thinner road than an endless run.
      road.nextSpawn += rand(flow.gap[0], flow.gap[1]) * (R.mode === 'cruise' ? 1 : 1.7);
      if (x < lead + 30 || (R.meters && R.me.time === null && x > R.meters - 30)) continue;
      // Never a wall: there is always a lane to dive into.
      const taken = new Set(road.traffic.filter((c) => Math.abs(c.x - x) < flow.room).map((c) => c.lane));
      if (taken.size >= flow.most) continue; // which is every time with traffic off
      road.traffic.push(civil(x, pick([0, 1, 2, 3, 4].filter((l) => !taken.has(l))), false));
    }
    const tail = Math.min(lead, R.them ? R.them.v.x : Infinity) - 40;
    road.traffic = road.traffic.filter((c) => c.x > tail && c.x < lead + 400);
  }

  function driveCivil(R, c, dt) {
    // Queue behind whatever is slower ahead instead of driving through it.
    for (const o of R.road.traffic) if (o !== c && o.lane === c.lane && o.x > c.x && o.x - o.len - c.x < 6) c.speed = Math.min(c.speed, o.speed);
    // You count too: drivers go round a slow or parked car, or stop behind it.
    const gap = inTheWay(R, c, c.speed);
    if (gap === null) c.speed += clamp(c.cruise - c.speed, -2 * dt, 4 * dt);
    else if (!swerveRound(R, c, c.speed, gap)) {
      const floor = Math.max(0, mySpeed(R));
      c.speed = gap < 1.5 ? Math.min(c.speed, floor) : Math.max(floor, c.speed - 16 * dt);
    }
    // Now and then somebody changes lane, well ahead of you and with a blinker on.
    if (c.x - R.me.v.x > 45 && Math.random() < dt * traffic(R).swerve) {
      const to = c.lane + (Math.random() < 0.5 ? -1 : 1);
      if (to >= 0 && to < LANES && clear(R, to, c.x - c.len - 7, c.x + 7, c)) { c.lane = to; c.blink = 2; }
    }
    c.y += (c.lane - c.y) * Math.min(1, dt * 1.7);
    c.blink = Math.max(0, c.blink - dt);
    c.x += c.speed * dt;
    c.spin += (c.speed / 0.32) * dt;
  }

  function nearPasses(R) {
    const me = R.me;
    for (const c of R.road.traffic) {
      if (c.passed || c.x >= me.v.x - me.len) continue;
      c.passed = true;
      // No pay for picking them off from the emergency lane.
      if (me.lane >= LANES || me.v.back || Math.abs(c.lane - me.lane) !== 1 || me.v.v - c.speed <= 8) continue;
      R.combo++; R.nearCount++;
      // Cars are few and far between, so each close one is worth more.
      const pay = 180 + Math.min(R.combo, 20) * 50;
      R.bonus += pay;
      R.road.api.message('NEAR PASS ×' + R.combo + '  +$' + pay, 0.9, 'warn');
      AUDIO.sfx.near();
    }
  }

  function crash(R, r, sparks, at = r.v.x - 0.3) {
    const y = R.laneY(r.y) - 18;
    AUDIO.sfx.crash();
    R.shake = 0.6;
    R.fx.sparks(at, y, sparks);
    R.fx.debris(at, y, Math.ceil(sparks / 4), R.laneY(r.y), r.v.v * 0.5);
  }

  // Backing into traffic, or being caught while backing up: you both stop where you touched.
  function backInto(R, r, c) {
    const behind = c.x < r.v.x - r.len / 2;
    const closing = Math.max(0, r.v.v + (behind ? c.speed : -c.speed));
    c.x = behind ? r.v.x - r.len - 0.3 : r.v.x + c.len + 0.3;
    c.speed = behind ? 0 : c.speed + 3;
    r.v.v = 0;
    crash(R, r, closing > 20 ? 30 : 12, behind ? r.v.x - r.len + 0.3 : r.v.x - 0.3);
    R.road.damage = Math.min(1, R.road.damage + closing / 140);
    R.combo = 0;
    R.road.api.message(closing > 20 ? 'HEAVY HIT!' : 'BUMP!', 0.9, closing > 20 ? 'bad' : 'warn');
  }

  // The car you hit is knocked into the next lane if there is room, or on ahead of you.
  function shove(R, r, c) {
    const speed = r.v.v;
    const sides = [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l < LANES && l !== Math.round(r.y) && clear(R, l, c.x - c.len - 2, c.x + 12, c));
    if (sides.length) {
      c.lane = pick(sides);
      c.y += (c.lane - c.y) * 0.55;
      c.blink = 1.6;
      r.v.v = Math.max(Math.min(speed, c.speed), speed * 0.76);
    } else {
      r.v.v = Math.min(speed, c.speed * 0.9);
      c.x = r.v.x + c.len + 0.5;
    }
    c.speed += 6;
  }

  // What your car, or the rival's, has run into.
  function collide(R, r, isPlayer, dt) {
    r.hit = Math.max(0, r.hit - dt);
    if (r.hit > 0 || (isPlayer && R.road.pit)) return;
    const me = { x: r.v.x, len: r.len, y: r.y };
    for (const c of R.road.traffic) {
      if (!touching(me, c)) continue;
      r.hit = 1.2;
      if (isPlayer && r.v.back) { backInto(R, r, c); return; }
      const speed = r.v.v, closing = Math.max(0, speed - c.speed);
      if (isPlayer && R.mode === 'cruise' && speed >= WRECK && closing >= 30) {
        crash(R, r, 70);
        c.x = r.v.x + c.len + 1;
        c.speed += 9;
        r.v.v *= 0.35;
        R.road.api.wreck();
        return;
      }
      shove(R, r, c);
      if (!isPlayer) return;
      const heavy = closing > 30;
      crash(R, r, heavy ? 34 : 18);
      R.shake = heavy ? 0.9 : 0.45;
      R.road.damage = Math.min(1, R.road.damage + closing / 140);
      R.combo = 0;
      R.road.api.message(heavy ? 'HEAVY HIT!' : 'BUMP!', 0.9, heavy ? 'bad' : 'warn');
      return;
    }
    // Police and street racers bump: hard on the paint, but the run goes on.
    const other = R.road.cops.concat(R.road.tuner ? [R.road.tuner] : []).find((o) => touching(me, o));
    if (!other) return;
    r.hit = 0.9;
    const front = other.x > r.v.x; // which of you was behind
    r.v.v = r.v.back ? 0 : Math.max(0, r.v.v + (front ? -5 : 1.5));
    other.v = Math.max(0, other.v + (front ? 2 : -6));
    if (other.car) other.car.v = other.v;
    if (!isPlayer) return;
    crash(R, r, 14);
    R.road.api.message(other.mode ? 'RAMMED!' : 'BUMP!', 0.7, 'warn');
  }

  // Steers the rival round whatever is in front of it.
  function dodge(R, r) {
    const nose = r.v.x, tail = nose - r.len;
    if (clear(R, r.lane, tail, nose + 8 + r.v.v * 0.7, r)) return;
    const open = [r.lane - 1, r.lane + 1].filter((l) => l >= 0 && l < LANES && clear(R, l, tail - 1, nose + 10 + r.v.v * 0.5, r));
    if (open.length) r.lane = open[0];
  }

  // ---------- police ----------
  const cop = (x, lane, v) => ({ x, lane, y: lane, v, len: carLen(COP_CAR.carId), build: COP_CAR, mode: 'patrol', spin: 0, stun: 0, think: 0, braking: false, phase: Math.random() });

  function spawnPatrol(R) {
    const road = R.road;
    if (road.chase || road.nextCop > R.me.v.x + 40) return;
    const x = R.me.v.x + rand(45, 75);
    const lane = [4, 3, 2, 1].find((l) => clear(R, l, x - 9, x + 9));
    if (lane === undefined) return; // no gap just there: try again next step
    road.nextCop = x + rand(500, 850);
    road.cops.push(cop(x, lane, 25));
  }

  function startChase(R, c) {
    c.mode = 'chase';
    c.v = Math.max(c.v, R.me.v.v * 0.75);
    R.road.chase = { level: 1, time: 0, bust: 0, lost: 0 };
    R.road.speeding = 0;
    R.road.api.message('POLICE! LOSE THEM', 1.8, 'bad');
  }

  function watch(R, dt) {
    const road = R.road, v = R.me.v;
    road.cool = Math.max(0, road.cool - dt);
    road.speeding = v.v > LIMIT && !road.cool ? road.speeding + dt : Math.max(0, road.speeding - dt * 2);
    if (road.chase || road.cool) return;
    // Past a patrol car over the line sets it off at once.
    const seen = road.cops.find((c) => c.x < v.x - 1 && v.x - c.x < 30);
    if (seen && v.v > LIMIT + 1) { startChase(R, seen); return; }
    if (road.speeding > RADAR_TIME && v.x > 250) {
      const c = cop(v.x - 30, Math.round(R.me.y), v.v * 0.9);
      road.cops.push(c);
      startChase(R, c);
    }
  }

  function driveCop(R, c, dt) {
    const road = R.road, me = R.me, v = me.v;
    const chasing = c.mode === 'chase' && !!road.chase;
    const gap = v.x - c.x; // metres its nose trails yours
    let want = 25;
    if (chasing) {
      // Close up from behind; once past you, brake check.
      want = gap > 1 ? v.v + Math.min(20, 3 + gap * 0.3) : Math.max(0, v.v - 4 + gap * 0.2);
      want = Math.min(COP_TOP[road.chase.level], want);
    }
    const blocker = (lane) => road.traffic.find((t) => laneOf(t) === lane && t.x - t.len < c.x + 3 + Math.max(0, c.v - t.speed) * 0.8 && t.x > c.x - c.len);
    const inWay = blocker(c.lane);
    c.think -= dt;
    if (c.stun > 0) { c.stun -= dt; want = Math.min(want, c.v); }
    else if (c.think <= 0) {
      c.think = chasing ? [0, 0.42, 0.32, 0.24][road.chase.level] : 0.5;
      const mine = Math.round(me.y);
      // Side by side, moving over would drive into you.
      const beside = gap < me.len + 0.5 && gap > -(c.len + 0.5);
      // A cruiser on your tail will follow you down the emergency lane.
      const top = chasing && mine === LANES ? LANES : LANES - 1;
      const options = [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l <= top && !(beside && l === mine));
      if (inWay) {
        const open = options.filter((l) => !blocker(l)).sort((a, b) => Math.abs(a - mine) - Math.abs(b - mine));
        if (open.length) c.lane = open[0];
      } else if (chasing && c.lane !== mine) {
        const next = c.lane + Math.sign(mine - c.lane);
        if (options.includes(next) && !blocker(next)) c.lane = next;
      }
    }
    if (!chasing) {
      if (inWay) want = Math.min(want, inWay.speed);
      if (c.lane >= LANES && !blocker(LANES - 1)) c.lane = LANES - 1;
      const gap = inTheWay(R, c, c.v);
      if (gap !== null && !swerveRound(R, c, c.v, gap)) want = Math.max(0, Math.min(want, mySpeed(R)));
    }
    const rate = want > c.v ? Math.max(2.5, 10 - c.v * 0.075) : 11;
    c.braking = c.v - want > 2;
    c.v += clamp(want - c.v, -rate * dt, rate * dt);
    c.y += (c.lane - c.y) * Math.min(1, dt * 7);
    c.x += c.v * dt;
    c.spin += (c.v / 0.32) * dt;

    // A cruiser that runs into traffic loses ground: that is your chance.
    for (const t of road.traffic) {
      if (!touching(c, t)) continue;
      if (c.stun <= 0) {
        c.stun = 1.6;
        c.v *= 0.5;
        t.speed += 5;
        t.x = c.x + t.len + 0.6;
        R.fx.sparks(c.x - 0.3, R.laneY(c.y) - 18, 16);
        if (Math.abs(gap) < 40) AUDIO.sfx.crash();
      } else {
        c.v = Math.min(c.v, t.speed);
        c.x = Math.min(c.x, t.x - t.len);
      }
    }
  }

  const chasers = (R) => R.road.cops.filter((c) => c.mode === 'chase');

  function pursue(R, dt) {
    const road = R.road, ch = road.chase, v = R.me.v;
    ch.time += dt;
    const level = ch.time > 40 ? 3 : ch.time > 18 ? 2 : 1;
    if (level > ch.level) {
      ch.level = level;
      road.api.message('WANTED ' + '★'.repeat(level), 1.6, 'bad');
      if (level === 2) {
        const c = cop(v.x - 50, Math.round(R.me.y), v.v);
        c.mode = 'chase';
        road.cops.push(c);
      }
    }
    const units = chasers(R);
    const near = Math.min(...units.map((c) => Math.abs(v.x - c.x)));
    // Caught: stopped or crawling with them on you, or boxed in beside one for too long.
    if (near < 13 && v.v < 17) ch.bust += dt * 0.6;
    else if (near < 8) ch.bust += dt * 0.11;
    else ch.bust = Math.max(0, ch.bust - dt * 0.2);
    if (ch.bust >= 1) { road.api.end('busted'); return; }
    // All of them far behind for long enough, and they give up.
    ch.lost = units.every((c) => v.x - c.x > 110) ? ch.lost + dt : 0;
    if (ch.lost < 2.5) return;
    const reward = 700 * ch.level;
    R.bonus += reward;
    R.escapes++;
    for (const c of units) c.mode = 'patrol';
    road.chase = null;
    road.cool = COOLDOWN;
    road.nextCop = v.x + 700;
    road.api.message('YOU LOST THEM  +$' + reward, 2, 'good');
    AUDIO.sfx.cash();
  }

  // ---------- street racers ----------
  // A tuned car within a few percent of yours, so the race is worth having.
  function streetBuild(spec) {
    const target = PHYS.performanceIndex(spec) * rand(0.93, 1.06);
    let best = null, gap = Infinity;
    for (let i = 0; i < 14; i++) {
      const b = PHYS.newBuild(pick(RIDES));
      b.parts = Object.assign({}, pick(TIERS));
      const d = Math.abs(PHYS.performanceIndex(PHYS.makeSpec(b)) - target);
      if (d < gap) { gap = d; best = b; }
    }
    // Each tuner runs one of the body kits, in their own colours.
    return Object.assign(best, pick(G.KITS.KITS).look, {
      paint: pick(['#ff5a1f', '#9ad014', '#14b8c8', '#e850a0', '#f2c200', '#7a1fa0', '#e01010', '#1c50c8', '#181820', '#f4f4ee']),
      finish: pick(['gloss', 'metallic', 'pearl', 'matte']),
      rim: pick(['#d0d4dc', '#2a2c33', '#c9a13b', '#e0262e', '#2f7bff', '#2ee67a']),
      decal: pick([0, 1, 2, 4, 5, 6, 7]), decalColor: pick(['#f4f6fa', '#101116', '#e0262e', '#ff8a1f', '#2ee67a', '#2f7bff']),
      glow: pick(['#20d0ff', '#ff30c0', '#40ff60', '#ff6020', '#9040ff']),
    });
  }

  function spawnTuner(R) {
    const road = R.road;
    if (road.tuner || road.chase || road.nextTuner > R.me.v.x + 40) return;
    const x = R.me.v.x + rand(28, 50);
    const lane = [1, 2, 3, 0].find((l) => clear(R, l, x - 9, x + 9));
    if (lane === undefined) return;
    road.nextTuner = x + rand(550, 900);
    const build = streetBuild(R.me.v.spec), spec = PHYS.makeSpec(build);
    const wager = Math.max(1000, Math.round((PHYS.performanceIndex(spec) * 7) / 500) * 500);
    road.tuner = { x, lane, y: lane, v: 27, len: carLen(build.carId), build, spec, wager, name: pick(NAMES), spin: 0, car: null, waited: 0, done: false };
  }

  // Cruising, or lining up for the start: the racer keeps pace with you to be called out.
  function cruiseTuner(R, t, dt) {
    const road = R.road, v = R.me.v;
    let want = 27;
    if (road.duel) want = clamp(v.v + (v.x - t.x) * 1.1, 0, 95);
    else if (!t.done && Math.abs(v.x - t.x) < 36) {
      want = clamp(v.v - 1.2, 20, 52);
      t.waited += dt;
      if (t.waited > 15) t.done = true;
    }
    const blocker = road.traffic.find((c) => laneOf(c) === t.lane && c.x - c.len < t.x + 5 + Math.max(0, t.v - c.speed) && c.x > t.x - t.len);
    if (blocker) {
      const open = [t.lane - 1, t.lane + 1].find((l) => l >= 0 && l < LANES && clear(R, l, t.x - t.len - 3, t.x + 9, t));
      if (open !== undefined) t.lane = open;
      else want = Math.min(want, blocker.speed);
    }
    const gap = road.duel ? null : inTheWay(R, t, t.v);
    const boxed = gap !== null && !swerveRound(R, t, t.v, gap);
    if (boxed) want = Math.max(0, Math.min(want, mySpeed(R)));
    t.v += clamp(want - t.v, -(road.duel || boxed ? 18 : 8) * dt, (road.duel ? 16 : 6) * dt);
    t.x += t.v * dt;
  }

  function raceTuner(R, t, dt) {
    const car = t.car;
    if (car.shiftT <= 0 && !car.slipping && car.rpm >= PHYS.shiftPoint(car.spec, car.gear)) car.shift(1);
    const ahead = !clear(R, t.lane, car.x - t.len, car.x + 6 + car.v * 0.55, t);
    if (ahead) {
      const open = [t.lane - 1, t.lane + 1].find((l) => l >= 0 && l < LANES && clear(R, l, car.x - t.len - 2, car.x + 8 + car.v * 0.4, t));
      if (open !== undefined) t.lane = open;
    }
    // It eases off when it is far in front, so the race stays a race.
    car.step(dt, { gas: car.x - R.me.v.x > 45 ? 0.72 : 1, nos: R.road.duel.time > 2 });
    t.x = car.x;
    t.v = car.v;
    for (const c of R.road.traffic) {
      if (!touching(t, c)) continue;
      car.v = t.v = Math.min(car.v, c.speed * 0.8);
      c.speed += 4;
      c.x = car.x + c.len + 0.5;
    }
  }

  function driveTuner(R, dt) {
    const t = R.road.tuner;
    if (t.car) raceTuner(R, t, dt);
    else cruiseTuner(R, t, dt);
    t.y += (t.lane - t.y) * Math.min(1, dt * 7);
    t.spin += (t.v / 0.32) * dt;
  }

  // The racer on offer right now, or null.
  function offer(R) {
    const road = R.road, t = road && road.tuner;
    if (!t || t.done || road.duel || road.chase || road.pit || R.phase !== 'run' || R.me.v.blown || R.me.v.back) return null;
    return Math.abs(t.x - R.me.v.x) < CHALLENGE ? t : null;
  }

  function challenge(R) {
    const t = offer(R);
    if (!t) return;
    const mine = Math.round(R.me.y);
    const beside = [mine - 1, mine + 1].find((l) => l >= 0 && l < LANES && clear(R, l, R.me.v.x - 8, R.me.v.x + 8, t));
    t.lane = beside === undefined ? (mine ? mine - 1 : 1) : beside;
    R.road.duel = { time: 0, beat: -1, go: false, start: 0, finish: 0 };
  }

  function runDuel(R, dt) {
    const road = R.road, duel = road.duel, t = road.tuner, v = R.me.v;
    duel.time += dt;
    if (!duel.go) {
      const beat = Math.floor(duel.time / 0.6);
      if (beat !== duel.beat && beat < 3) {
        AUDIO.sfx.beep();
        road.api.message(String(3 - beat), 0.6);
      }
      duel.beat = beat;
      if (beat < 3) return;
      duel.go = true;
      duel.time = 0;
      duel.start = v.x;
      duel.finish = v.x + DUEL;
      t.car = new PHYS.Vehicle(t.spec);
      t.car.x = t.x;
      t.car.rolling(Math.max(15, v.v));
      AUDIO.sfx.go();
      road.api.message('GO!', 0.8, 'good');
      return;
    }
    const mine = v.x >= duel.finish, theirs = t.x >= duel.finish;
    if (!mine && !theirs && duel.time < 45) return;
    const won = mine && (!theirs || v.x >= t.x);
    R.bonus += won ? t.wager : -t.wager;
    if (won) R.duelsWon++;
    road.api.message(won ? `YOU BEAT ${t.name}  +$${t.wager.toLocaleString('en-US')}` : `${t.name} TAKES IT  −$${t.wager.toLocaleString('en-US')}`, 2.4, won ? 'good' : 'bad');
    if (won) AUDIO.sfx.cash();
    else AUDIO.sfx.foul();
    road.duel = null;
    t.car = null;
    t.done = true;
  }

  // ---------- fuel ----------
  const tankPrice = (spec) => Math.round((80 + spec.hp * 0.2) / 10) * 10;
  const nextStation = (R) => { R.road.station += rand(2600, 3400); };

  function burn(R, dt) {
    const road = R.road, v = R.me.v, s = v.spec;
    if (road.pit) return;
    // Dry, the car rolls to a halt: far enough to make a station that is close, and no further.
    if (road.dry) { v.v = Math.max(0, v.v - 2.4 * dt); return; }
    // Thirstier the harder it is worked and the more power it makes.
    const work = Math.max(0, v.pedal || 0) * Math.min(1, v.rpm / s.revLimit);
    road.fuel = Math.max(0, road.fuel - dt * (0.0012 + 0.0065 * work * (0.6 + Math.min(1, s.hp / 800)) + (v.nosOn ? 0.004 : 0)));
    if (!road.low && road.fuel < 0.25) {
      road.low = true;
      road.api.message('LOW FUEL · STATION ' + Math.max(0.1, (road.station - v.x) / 1000).toFixed(1) + ' km', 2.6, 'warn');
    }
    if (road.fuel <= 0) { road.dry = true; road.api.message('OUT OF FUEL', 2.6, 'bad'); }
  }

  // Metres to a station you can pull into right now, or null.
  function pitOffer(R) {
    const road = R.road;
    if (!road || R.mode !== 'cruise' || R.phase !== 'run' || road.pit || road.chase || road.duel || R.me.v.blown) return null;
    const away = road.station - R.me.v.x;
    return away > 12 && away < TAKE_STATION && road.fuel < 0.92 ? away : null;
  }

  function pit(R) {
    if (pitOffer(R) === null) return false;
    const v = R.me.v;
    if (v.back) { v.v = 0; v.back = false; v.gear = 1; }
    R.road.pit = { phase: 'in', cost: 0 };
    R.me.v.stalled = false;
    R.me.lane = 0;
    R.road.api.message('PULLING IN', 1.2, 'warn');
    return true;
  }

  // The car drives itself up to the pumps, fills, and rejoins.
  function pitStep(R, dt) {
    const road = R.road, p = road.pit, me = R.me, v = me.v, stop = road.station + 1.2;
    me.lane = 0;
    if (p.phase === 'in') {
      const left = stop - v.x;
      // From a standstill it pulls away first, then brakes for the pumps.
      v.v = Math.min(Math.max(3, Math.sqrt(Math.max(0, 2 * 15 * left))), Math.max(v.v, Math.min(12, v.v + 8 * dt)));
      me.lift = 30 * clamp(1 - (left - 6) / 45, 0, 1);
      if (left <= 0.15) { v.v = 0; v.x = stop; p.phase = 'fill'; }
    } else if (p.phase === 'fill') {
      v.v = 0;
      const add = Math.min(1 - road.fuel, dt * 0.55);
      road.fuel += add;
      p.cost += add * tankPrice(v.spec);
      if (road.fuel >= 0.999) {
        const paid = Math.round(p.cost);
        R.bonus -= paid;
        road.spent += paid;
        road.fuel = 1;
        road.dry = road.low = false;
        p.phase = 'out';
        p.speed = 0;
        AUDIO.sfx.cash();
        road.api.message('FULL TANK  −$' + paid, 1.4, 'good');
      }
    } else {
      p.speed = Math.min(27, p.speed + 13 * dt);
      v.v = p.speed;
      me.lift = 30 * clamp(1 - (v.x - road.station - 6) / 30, 0, 1);
      if (p.speed >= 22 && me.lift <= 0.5) {
        me.lift = 0;
        me.hit = 1.5;
        v.rolling(v.v);
        road.pit = null;
        nextStation(R);
      }
    }
  }

  // ---------- one step ----------
  function step(R, dt) {
    const road = R.road;
    spawnTraffic(R);
    if (R.phase === 'run' && !road.pit) overtakers(R, dt);
    if (R.mode === 'cruise' && R.phase === 'run') {
      if (road.pit) pitStep(R, dt);
      else {
        spawnPatrol(R);
        spawnTuner(R);
        watch(R, dt);
        burn(R, dt);
        if (R.me.v.x > road.station + 30) nextStation(R);
      }
    }
    for (const c of road.traffic) driveCivil(R, c, dt);
    for (const c of road.cops) driveCop(R, c, dt);
    if (road.tuner) driveTuner(R, dt);
    if (road.duel && R.phase === 'run') runDuel(R, dt);
    if (road.chase && R.phase === 'run') pursue(R, dt);
    if (R.phase !== 'run') return;
    if (R.mode === 'cruise') nearPasses(R);
    collide(R, R.me, true, dt);
    if (R.them && R.phase === 'run') collide(R, R.them, false, dt);
    road.cops = road.cops.filter((c) => c.mode === 'chase' || c.x > R.me.v.x - 60);
    if (road.tuner && !road.duel && road.tuner.x < R.me.v.x - 70) road.tuner = null;
  }

  // After the run is over the road keeps rolling; an arresting car pulls up behind you.
  function coast(R, dt) {
    const road = R.road, me = R.me;
    for (const c of road.traffic) { c.x += c.speed * dt; c.spin += (c.speed / 0.32) * dt; }
    for (const c of road.cops) {
      if (R.endReason === 'busted' && c.mode === 'chase') {
        const to = me.v.x - me.len - 1.2;
        c.v = clamp(me.v.v + (to - c.x) * 1.6, 0, COP_TOP[3]);
        c.y += (Math.round(me.y) - c.y) * Math.min(1, dt * 4);
      }
      c.x += c.v * dt;
      c.spin += (c.v / 0.32) * dt;
    }
    const t = road.tuner;
    if (t) { t.x += t.v * dt; t.spin += (t.v / 0.32) * dt; }
  }

  // ---------- drawing ----------
  function shapePath(ctx, X, Y, points, style) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  }

  // Black and white livery and a light bar over the plain sedan.
  function paintCop(ctx, c, x, y, s, night, t) {
    RENDER.drawCar(ctx, c.build, { x, ground: y, s, spin: c.spin, speed: c.v, night, brake: c.braking });
    const X = (cm) => x + cm * s, Y = (cm) => y - cm * s;
    shapePath(ctx, X, Y, [[138, 28], [322, 28], [332, 64], [308, 101], [120, 108], [124, 56]], RENDER.linear(ctx, 0, Y(108), 0, Y(28), [[0, '#ffffff'], [0.45, '#e2e6ef'], [1, '#8a92a5']]));
    ctx.strokeStyle = 'rgba(20,24,36,.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(200), Y(30)); ctx.lineTo(X(203), Y(105)); ctx.stroke();
    ctx.fillStyle = '#12235c';
    ctx.font = `800 ${Math.max(8, Math.round(31 * s))}px "Saira Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICE', X(236), Y(66));
    ctx.textBaseline = 'alphabetic';

    const lit = c.mode === 'chase' ? (Math.floor(t * 9 + c.phase * 7) % 4 < 2 ? 1 : 2) : 0;
    shapePath(ctx, X, Y, [[156, 142], [232, 140], [228, 156], [160, 158]], '#171a22');
    shapePath(ctx, X, Y, [[160, 145], [192, 144], [192, 156], [163, 157]], lit === 1 ? '#ff6670' : '#7a1820');
    shapePath(ctx, X, Y, [[196, 144], [228, 143], [225, 155], [196, 156]], lit === 2 ? '#7ab4ff' : '#17316e');
    if (lit) FX.light(ctx, X(lit === 1 ? 176 : 212), Y(152), 140 * s, 110 * s, lit === 1 ? '255,40,62' : '60,132,255', 0.85);
    shapePath(ctx, X, Y, [[456, 28], [470, 30], [470, 78], [458, 80]], '#14161c');
  }

  // A car in a nearer lane turns see-through while it covers yours. `mine` is {y, left, right} on screen.
  function veil(o, y, left, right, mine) {
    const covers = y > mine.y + 4 && left < mine.right - 10 && right > mine.left + 10;
    o.see = (o.see === undefined ? 1 : o.see);
    o.see += ((covers ? 0.4 : 1) - o.see) * 0.22;
    return o.see;
  }

  // Everyone else on the road as {y, paint}, so race.js can draw the far lanes first.
  function entries(R, ctx, night, mine) {
    const out = [];
    for (const o of users(R)) {
      const geo = G.GEO[o.build.carId], s = R.view.s * R.laneScale(o.y);
      // Anchored on the end you would hit, so the picture and the collision agree.
      const x = o.x > R.me.v.x ? R.screenX(o.x - o.len) : R.screenX(o.x) - geo.L * s;
      if (x > R.W + 60 || x + geo.L * s < -60) continue;
      const y = R.laneY(o.y);
      const see = veil(o, y, x, x + geo.L * s, mine);
      out.push({ y, paint: () => {
        ctx.globalAlpha = see;
        if (o.mode) { paintCop(ctx, o, x, y, s, night, R.t); ctx.globalAlpha = 1; return; }
        RENDER.drawCar(ctx, o.build, { x, ground: y, s, spin: o.spin, speed: o.speed === undefined ? o.v : o.speed, night });
        if (o.blink > 0 && Math.floor(o.blink * 5) % 2) {
          FX.light(ctx, x + 4, y - 62 * s, 16, 16, '255,160,20', 0.95);
          FX.light(ctx, x + geo.L * s - 4, y - 62 * s, 16, 16, '255,160,20', 0.95);
        }
        if (o.car && o.car.nosOn)
          RENDER.exhaust(o.build, { x, ground: y, s }).forEach((m, i) => FX.flame(ctx, m.x, m.y, m.angle, 130 * s, 10 * s, true, null, m.r, !i));
        ctx.globalAlpha = 1;
      } });
    }
    return out;
  }

  const panel = (ctx, x, y, w, h, fill, line) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, h / 2);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1.2; ctx.stroke(); }
  };

  // Name and stake over the street racer, drawn after the cars so nothing covers it.
  function tags(R, ctx) {
    const t = R.road.tuner;
    if (!t || t.done) return;
    const geo = G.GEO[t.build.carId], s = R.view.s * R.laneScale(t.y);
    const left = t.x > R.me.v.x ? R.screenX(t.x - t.len) : R.screenX(t.x) - geo.L * s;
    const cx = left + (geo.L * s) / 2, top = R.laneY(t.y) - geo.H * s - 22;
    if (cx < -20 || cx > R.W + 20) return;
    const text = `${t.name}  $${t.wager.toLocaleString('en-US')}`;
    ctx.font = '800 12px "Saira Condensed", sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 18;
    panel(ctx, cx - w / 2, top, w, 17, 'rgba(8,10,18,.9)', '#ff30c0');
    ctx.fillStyle = '#fff';
    ctx.fillText(text, cx, top + 12.5);
  }

  function hazard(R, ctx, at, y, near) {
    ctx.globalAlpha = (1 - near / 48) * (Math.floor(R.t * 8) % 2 ? 1 : 0.55);
    ctx.fillStyle = '#ffb020';
    ctx.beginPath(); ctx.moveTo(at - 11, y + 9); ctx.lineTo(at, y - 10); ctx.lineTo(at + 11, y + 9); ctx.fill();
    ctx.fillStyle = '#14161c';
    ctx.fillRect(at - 1.2, y - 4, 2.4, 7);
    ctx.fillRect(at - 1.2, y + 4.6, 2.4, 2.4);
    ctx.globalAlpha = 1;
  }

  // Traffic you cannot see yet, marked in its lane: ahead on the right, and behind on the left while
  // you are slow or backing up. The pedals and lane arrows cover parts of both edges.
  function warnings(R, ctx) {
    const { W, me } = R;
    const slow = mySpeed(R) < 15;
    for (let lane = 0; lane < LANES; lane++) {
      const y = R.laneY(lane) - 18;
      const right = y > 205 ? W - 112 : W - 22, left = y > 160 ? 88 : 22;
      const front = me.v.x + (right - R.nose) / R.ppm, back = me.v.x + (left - R.nose) / R.ppm;
      let ahead = Infinity, behind = Infinity;
      for (const o of users(R)) {
        if (laneOf(o) !== lane) continue;
        const tail = o.x - o.len;
        if (tail > front && tail < front + 40) ahead = Math.min(ahead, tail - front);
        const speed = o.speed === undefined ? o.v : o.speed;
        if (slow && o.x < back && o.x > back - 40 && speed > mySpeed(R) + 2) behind = Math.min(behind, back - o.x);
      }
      if (ahead !== Infinity) hazard(R, ctx, right, y, ahead);
      if (behind !== Infinity) hazard(R, ctx, left, y, behind);
    }
  }

  // A filling station on the verge: canopy, two pumps, the till and the price board.
  function roadside(R, ctx) {
    const road = R.road;
    if (R.mode !== 'cruise') return;
    const at = R.screenX(road.station), m = R.ppm, top = R.view.top;
    if (at < -14 * m || at > R.W + 16 * m) return;
    const X = (metres) => at + metres * m, base = top + 6;
    const box = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const text = (str, x, y, size, color) => {
      ctx.fillStyle = color;
      ctx.font = `800 ${size}px "Saira Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(str, x, y);
    };
    // Forecourt, with the slip road painted on it.
    box(X(-13), top - 14, 23 * m, 36, '#565a66');
    box(X(-13), top - 14, 23 * m, 2, '#c9cdd8');
    for (let i = -12; i < 9; i += 2) box(X(i), top + 17, m, 2, '#e8c55a');
    // The till.
    box(X(-12.6), base - 60, 5 * m, 60, '#d7d9e0');
    box(X(-12.9), base - 70, 5.6 * m, 12, '#b01f24');
    text('SHOP', X(-10.1), base - 60.5, 10, '#fff');
    for (const wx of [-12.1, -10.5]) { box(X(wx), base - 46, 1.3 * m, 26, '#1c2636'); box(X(wx) + 3, base - 43, 4, 20, 'rgba(190,220,255,.28)'); }
    box(X(-8.8), base - 40, m, 40, '#3a3d46');
    // Canopy on its posts.
    for (const px of [-6.6, 5.6]) box(X(px), base - 82, 7, 82, '#c9cdd8');
    box(X(-7.6), base - 100, 15 * m, 20, '#c81f2d');
    box(X(-7.6), base - 83, 15 * m, 4, '#f4f1e6');
    text('REDLINE FUEL', X(0), base - 85, 15, '#fff');
    for (let i = -6; i <= 4; i += 3.3) box(X(i), base - 79, 0.9 * m, 3, '#fff6c8');
    if (R.scene.night) for (let i = -5.6; i <= 4.4; i += 3.3) FX.light(ctx, X(i), base - 48, 56, 40, '255,236,170', 0.32);
    // Pumps.
    for (const px of [-3.4, 0.6]) {
      box(X(px) - 2, base - 3, 30, 5, '#8b909c');
      box(X(px), base - 46, 26, 44, '#d8202c');
      box(X(px), base - 46, 26, 6, '#8a141c');
      box(X(px) + 4, base - 36, 18, 11, '#0d2b22');
      text(road.pit && road.pit.phase === 'fill' ? (road.fuel * 100).toFixed(0) : '0', X(px) + 13, base - 27, 10, '#2ee6a0');
      box(X(px) + 6, base - 20, 14, 3, '#f4f1e6');
      ctx.strokeStyle = '#15161b'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(X(px) + 26, base - 30); ctx.quadraticCurveTo(X(px) + 40, base - 4, X(px) + 28, base - 12); ctx.stroke();
    }
    // Price board at the far end.
    box(X(8.6), base - 66, 4, 66, '#8b909c');
    box(X(8.6) - 24, base - 104, 52, 44, '#14161c');
    box(X(8.6) - 22, base - 102, 48, 14, '#c81f2d');
    text('FUEL', X(8.6) + 2, base - 91, 12, '#fff');
    text('$' + tankPrice(R.me.v.spec), X(8.6) + 2, base - 69, 17, '#ffd23f');
  }

  function fuelGauge(R, ctx) {
    const road = R.road, v = R.me.v, f = road.fuel;
    const color = f > 0.5 ? '#2ee6a0' : f > 0.25 ? '#ffc53d' : '#ff3348';
    const blink = f < 0.25 && Math.floor(R.t * 3) % 2 === 0;
    panel(ctx, 52, 8, 158, 34, 'rgba(8,10,18,.84)', f < 0.25 ? '#ff3348' : 'rgba(255,255,255,.18)');
    // A pump.
    ctx.fillStyle = blink ? '#ff3348' : '#f4f6fa';
    ctx.fillRect(63, 16, 10, 18); ctx.fillRect(61, 33, 14, 3);
    ctx.fillRect(75, 20, 2, 11); ctx.fillRect(73, 20, 3, 2);
    ctx.fillStyle = '#14161c'; ctx.fillRect(65, 18.5, 6, 5);
    panel(ctx, 84, 15, 114, 8, 'rgba(255,255,255,.14)');
    if (f > 0.01) panel(ctx, 84, 15, Math.max(8, 114 * f), 8, color);
    ctx.textAlign = 'left';
    ctx.font = '700 11px "Saira Condensed", sans-serif';
    ctx.fillStyle = '#c9cede';
    const away = road.station - v.x;
    ctx.fillText(road.pit ? (road.pit.phase === 'fill' ? 'FILLING UP' : 'PIT STOP')
      : away > 0 ? 'STATION ' + (away < 1000 ? Math.round(away / 10) * 10 + ' m' : (away / 1000).toFixed(1) + ' km') : 'FUEL', 84, 35.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.fillText(Math.round(f * 100) + '%', 198, 35.5);
    ctx.textAlign = 'center';
  }

  function limitSign(ctx, x, y, over, mph) {
    ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f8fc'; ctx.fill();
    ctx.lineWidth = 3.4; ctx.strokeStyle = over ? '#ff1f38' : '#c8152c'; ctx.stroke();
    ctx.fillStyle = '#14161c';
    ctx.font = '800 12px "Saira Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mph ? '93' : '150', x, y + 4.4);
  }

  function hud(R, ctx) {
    const road = R.road, v = R.me.v, cx = R.W / 2;
    warnings(R, ctx);
    if (R.mode !== 'cruise') return;
    fuelGauge(R, ctx);
    limitSign(ctx, cx + 148, 24, v.v > LIMIT, R.save.units === 'mph');
    ctx.textAlign = 'center';
    // The radar's patience, running out.
    if (!road.chase && road.speeding > 0.15) {
      ctx.font = '800 11px "Saira Condensed", sans-serif';
      ctx.fillStyle = Math.floor(R.t * 5) % 2 ? '#ff3348' : '#ffffff';
      ctx.fillText('SPEEDING', cx + 148, 50);
      panel(ctx, cx + 124, 54, 48, 5, 'rgba(255,255,255,.2)');
      panel(ctx, cx + 124, 54, Math.max(5, 48 * Math.min(1, road.speeding / RADAR_TIME)), 5, '#ff3348');
    }
    let row = 46;
    if (road.chase) {
      const beat = Math.floor(R.t * 6) % 2;
      ctx.font = '800 17px "Saira Condensed", sans-serif';
      ctx.fillStyle = beat ? '#ff3348' : '#3d8bff';
      ctx.fillText('WANTED ' + '★'.repeat(road.chase.level) + '☆'.repeat(3 - road.chase.level), cx, row + 8);
      panel(ctx, cx - 62, row + 14, 124, 6, 'rgba(255,255,255,.16)');
      if (road.chase.bust > 0.02) panel(ctx, cx - 62, row + 14, 124 * Math.min(1, road.chase.bust), 6, '#ff3348');
      row += 28;
      // A cruiser behind the edge of the screen still shows how close it is.
      const gap = Math.min(...chasers(R).map((c) => v.x - c.x));
      if (gap > R.nose / R.ppm) {
        panel(ctx, 78, 108, 104, 22, 'rgba(8,10,18,.9)', beat ? '#ff3348' : '#3d8bff');
        ctx.fillStyle = '#fff';
        ctx.font = '800 12px "Saira Condensed", sans-serif';
        ctx.fillText('◀ POLICE ' + Math.round(gap) + ' m', 130, 123);
      }
    }
    const duel = road.duel;
    if (duel && duel.go) {
      const at = (x) => cx - 120 + 240 * clamp((x - duel.start) / (duel.finish - duel.start), 0, 1);
      panel(ctx, cx - 128, row, 256, 12, 'rgba(8,10,18,.8)', 'rgba(255,255,255,.18)');
      panel(ctx, cx - 120, row + 4.5, 240, 3, 'rgba(255,255,255,.25)');
      for (const [x, color, r] of [[road.tuner.x, '#ff30c0', 4.5], [v.x, '#ff2e45', 5.5]]) {
        ctx.beginPath(); ctx.arc(at(x), row + 6, r, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#fff'; ctx.stroke();
      }
      ctx.fillStyle = '#ff9fe2';
      ctx.font = '800 11px "Saira Condensed", sans-serif';
      ctx.fillText(`VS ${road.tuner.name} · ${Math.max(0, Math.round(duel.finish - v.x))} m`, cx, row + 26);
    }
  }

  // Red and blue light washing in from the side the police are on.
  function overlay(R, ctx) {
    const road = R.road;
    if (!road.chase) return;
    const beat = Math.floor(R.t * 6) % 2, rgb = beat ? '255,30,60' : '40,110,255';
    for (const c of chasers(R)) {
      const gap = R.me.v.x - c.x, strength = 1 - Math.abs(gap) / 45;
      if (strength <= 0) continue;
      const x = gap >= 0 ? 0 : R.W;
      ctx.fillStyle = RENDER.linear(ctx, x, 0, x + (gap >= 0 ? 170 : -170), 0, [[0, `rgba(${rgb},${0.42 * strength})`], [1, `rgba(${rgb},0)`]]);
      ctx.fillRect(x - 170, 0, 340, 390);
    }
  }

  // How loud the siren is, and whether it has switched to the quick yelp.
  function siren(R) {
    if (!R.road || !R.road.chase) return null;
    const near = Math.min(...chasers(R).map((c) => Math.abs(R.me.v.x - c.x)));
    return { level: 1 / (1 + near / 34), yelp: near < 15 };
  }

  G.HIGHWAY = { setup, step, coast, dodge, offer, challenge, pit, pitOffer, roadside, entries, veil, tags, hud, overlay, siren, LANES, LIMIT };
})(window.G = window.G || {});
