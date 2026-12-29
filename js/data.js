(function (G) {
  'use strict';

  // hp = peak horsepower, tq = peak torque (Nm), boost in bar, strength = hp the stock internals survive.
  const E = (id, name, layout, hp, hpRpm, tq, tqRpm, redline, asp, boost, strength, price) =>
    ({ id, name, layout, hp, hpRpm, tq, tqRpm, redline, asp, boost, strength, price });

  const ENGINES = [
    E('b16b', 'Honda B16B 1.6', 'I4', 182, 8200, 160, 7500, 8600, 'na', 0, 260, 3500),
    E('b6ze', 'Mazda BP 1.8', 'I4', 131, 6500, 155, 5000, 7200, 'na', 0, 220, 1800),
    E('4age', 'Toyota 4A-GE 1.6', 'I4', 128, 6600, 149, 5200, 7600, 'na', 0, 220, 2200),
    E('k20a', 'Honda K20A 2.0', 'I4', 217, 8000, 206, 7000, 8400, 'na', 0, 340, 5500),
    E('f22c', 'Honda F22C 2.2', 'I4', 237, 7800, 220, 6800, 8200, 'na', 0, 330, 7000),
    E('sr20', 'Nissan SR20DET 2.0T', 'I4', 247, 6400, 275, 4800, 7600, 'turbo', 0.7, 380, 6500),
    E('4g63', 'Mitsubishi 4G63 2.0T', 'I4', 286, 6500, 392, 3500, 7600, 'turbo', 1.3, 450, 8000),
    E('ej257', 'Subaru EJ257 2.5T', 'F4', 300, 6000, 407, 4000, 6700, 'turbo', 1.0, 400, 7500),
    E('13b', 'Mazda 13B-REW Rotary', 'R2', 276, 6500, 314, 5000, 8500, 'turbo', 0.75, 380, 9000),
    E('20b', 'Mazda 20B-REW Triple Rotor', 'R3', 300, 6500, 403, 3500, 8000, 'turbo', 0.7, 480, 18000),
    E('2jz', 'Toyota 2JZ-GTE 3.0TT', 'I6', 320, 5600, 440, 4000, 7200, 'turbo', 0.8, 700, 13000),
    E('rb26', 'Nissan RB26DETT 2.6TT', 'I6', 276, 6800, 392, 4400, 8200, 'turbo', 0.7, 600, 12500),
    E('s54', 'BMW S54 3.2', 'I6', 333, 7900, 365, 4900, 8000, 'na', 0, 470, 11000),
    E('vr38', 'Nissan VR38DETT 3.8TT', 'V6', 565, 6800, 633, 3600, 7100, 'turbo', 1.0, 800, 24000),
    E('coyote', 'Ford Coyote 5.0 V8', 'V8X', 460, 7000, 569, 4600, 7500, 'na', 0, 680, 10000),
    E('lt1', 'Chevrolet LT1 6.2 V8', 'V8X', 455, 6000, 617, 4400, 6600, 'na', 0, 660, 9500),
    E('lt4', 'Chevrolet LT4 6.2 SC V8', 'V8X', 650, 6400, 881, 3600, 6600, 'sc', 0.65, 850, 19000),
    E('hellcat', 'Dodge Hellcat 6.2 SC V8', 'V8X', 717, 6000, 889, 4800, 6200, 'sc', 0.8, 950, 21000),
    E('f136', 'Ferrari F136 4.5 V8', 'V8F', 562, 9000, 540, 6000, 9000, 'na', 0, 700, 32000),
    E('ma175', 'Porsche 3.8 Flat-Six', 'F6', 475, 8250, 440, 6250, 9000, 'na', 0, 620, 28000),
    E('s85', 'BMW S85 5.0 V10', 'V10', 500, 7750, 520, 6100, 8250, 'na', 0, 660, 18000),
    E('v10', 'Dodge Viper 8.4 V10', 'V10', 645, 6200, 814, 5000, 6400, 'na', 0, 880, 30000),
    E('l539', 'Lamborghini L539 6.5 V12', 'V12', 691, 8250, 690, 5500, 8500, 'na', 0, 900, 48000),
    E('w16', 'Bugatti 8.0 W16 Quad-Turbo', 'W16', 1479, 6700, 1600, 3200, 7000, 'turbo', 1.8, 1900, 250000),
  ];

  // Idle speed, and how fast each engine picks up revs out of gear (1 is an ordinary four).
  const IDLE = { b16b: 900, b6ze: 850, '4age': 900, k20a: 850, f22c: 900, sr20: 850, '4g63': 850, ej257: 800, '13b': 950, '20b': 950, '2jz': 700, rb26: 850, s54: 880, vr38: 750, coyote: 720, lt1: 650, lt4: 650, hellcat: 700, f136: 900, ma175: 880, s85: 920, v10: 750, l539: 850, w16: 700 };
  const REV = { b16b: 1.15, b6ze: 0.95, '4age': 1.1, k20a: 1.1, f22c: 1.2, sr20: 0.95, '4g63': 0.95, ej257: 0.95, '13b': 1.3, '20b': 1.25, '2jz': 0.9, rb26: 1, s54: 1.15, vr38: 0.95, coyote: 0.95, lt1: 0.85, lt4: 0.85, hellcat: 0.8, f136: 1.35, ma175: 1.2, s85: 1.35, v10: 0.78, l539: 1.25, w16: 0.8 };
  // Displacement in litres (a rotary breathes like a piston engine of twice its chamber size), factory turbo count and blower.
  const DISP = { b16b: 1.6, b6ze: 1.8, '4age': 1.6, k20a: 2, f22c: 2.2, sr20: 2, '4g63': 2, ej257: 2.5, '13b': 2.6, '20b': 3.9, '2jz': 3, rb26: 2.6, s54: 3.2, vr38: 3.8, coyote: 5, lt1: 6.2, lt4: 6.2, hellcat: 6.2, f136: 4.5, ma175: 3.8, s85: 5, v10: 8.4, l539: 6.5, w16: 8 };
  const TURBO_COUNT = { sr20: 1, '4g63': 1, ej257: 1, '13b': 2, '20b': 2, '2jz': 2, rb26: 2, vr38: 2, w16: 4 };
  const BLOWER = { lt4: 'roots', hellcat: 'screw' };
  for (const e of ENGINES) {
    e.idle = IDLE[e.id]; e.response = REV[e.id];
    e.disp = DISP[e.id]; e.turbos = TURBO_COUNT[e.id] || 0; e.blower = BLOWER[e.id] || '';
  }

  // body: n=nose height, h=hood height at windshield, c=cowl x, rf=roof front x, rr=roof rear x,
  // ry=roof y, d=deck x, dy=deck y, t=tail y. Sprite is 100x36 facing right, ground at y=33.
  const C = (id, make, model, price, engine, kg, drive, cda, gears, final, color, body) =>
    ({ id, name: make + ' ' + model, make, model, price, engine, kg, drive, cda, gears, final, color, body });
  const B = (rear, front, n, h, c, rf, rr, ry, d, dy, t, wr, wing) =>
    ({ rear, front, n, h, c, rf, rr, ry, d, dy, t, wr, wing: wing || 0 });

  const G5 = [3.14, 1.89, 1.33, 1.0, 0.81];
  const G6 = [3.63, 2.12, 1.52, 1.15, 0.95, 0.79];
  const GV8 = [3.66, 2.43, 1.69, 1.32, 1.0, 0.65];
  const GSUPER = [3.90, 2.44, 1.81, 1.46, 1.19, 0.97, 0.84];

  const CARS = [
    C('miata', 'Mazda', 'MX-5 Miata', 9000, 'b6ze', 1000, 'RWD', 0.66, G5, 4.3, '#d8323c', B(21, 77, 23, 20, 61, 52, 40, 12, 24, 19, 21, 7)),
    C('ae86', 'Toyota', 'AE86 Trueno', 14000, '4age', 970, 'RWD', 0.68, G5, 4.3, '#e8e8e8', B(21, 77, 23, 20, 62, 50, 31, 10, 13, 18, 20, 7)),
    C('civic', 'Honda', 'Civic Type R EK9', 19000, 'b16b', 1070, 'FWD', 0.63, [3.23, 2.11, 1.46, 1.11, 0.85], 4.4, '#f4f4ee', B(22, 77, 23, 19, 64, 50, 26, 9, 14, 17, 20, 7, 2)),
    C('silvia', 'Nissan', 'Silvia S15 Spec-R', 32000, 'sr20', 1240, 'RWD', 0.65, G6, 3.7, '#eef0f4', B(21, 78, 24, 20, 62, 49, 37, 11, 20, 18, 20, 7, 1)),
    C('s2000', 'Honda', 'S2000', 42000, 'f22c', 1270, 'RWD', 0.66, G6, 4.1, '#f2c200', B(20, 79, 23, 19, 56, 48, 38, 12, 22, 18, 20, 7)),
    C('evo', 'Mitsubishi', 'Lancer Evolution IX', 65000, '4g63', 1410, 'AWD', 0.72, [2.93, 1.95, 1.41, 1.03, 0.72, 0.61], 4.5, '#c8ccd4', B(21, 78, 22, 19, 64, 52, 33, 9, 19, 17, 18, 7, 3)),
    C('sti', 'Subaru', 'Impreza WRX STI', 68000, 'ej257', 1480, 'AWD', 0.73, G6, 3.9, '#1c50c8', B(21, 78, 22, 19, 63, 51, 33, 9, 19, 17, 18, 7, 3)),
    C('rx7', 'Mazda', 'RX-7 FD3S', 75000, '13b', 1270, 'RWD', 0.60, G5, 4.1, '#f0b418', B(21, 78, 26, 21, 60, 47, 35, 12, 17, 19, 21, 7, 2)),
    C('supra', 'Toyota', 'Supra MK4', 120000, '2jz', 1560, 'RWD', 0.63, [3.83, 2.36, 1.69, 1.31, 1.0, 0.79], 3.13, '#e86a10', B(21, 78, 24, 20, 61, 49, 36, 11, 18, 18, 20, 7, 3)),
    C('m3', 'BMW', 'M3 E46', 95000, 's54', 1570, 'RWD', 0.66, [4.23, 2.53, 1.67, 1.23, 1.0, 0.83], 3.62, '#2a6fb0', B(21, 79, 22, 19, 64, 52, 33, 10, 18, 18, 20, 7)),
    C('r34', 'Nissan', 'Skyline GT-R R34', 170000, 'rb26', 1560, 'AWD', 0.70, [3.83, 2.36, 1.69, 1.31, 1.0, 0.79], 3.55, '#1840b0', B(21, 78, 22, 19, 63, 51, 32, 9, 18, 17, 19, 7, 3)),
    C('mustang', 'Ford', 'Mustang GT', 85000, 'coyote', 1700, 'RWD', 0.74, GV8, 3.55, '#1e46c0', B(21, 79, 21, 18, 61, 48, 34, 10, 16, 17, 18, 8, 1)),
    C('camaro', 'Chevrolet', 'Camaro SS', 90000, 'lt1', 1670, 'RWD', 0.72, GV8, 3.45, '#181820', B(21, 79, 21, 18, 59, 47, 34, 12, 18, 17, 18, 8, 1)),
    C('hellcat', 'Dodge', 'Challenger SRT Hellcat', 190000, 'hellcat', 2020, 'RWD', 0.80, [4.71, 3.14, 2.10, 1.67, 1.29, 1.0], 2.62, '#7a1fa0', B(21, 79, 19, 17, 63, 51, 33, 10, 19, 16, 17, 8, 1)),
    C('z06', 'Chevrolet', 'Corvette Z06 C7', 240000, 'lt4', 1600, 'RWD', 0.70, [2.66, 1.78, 1.30, 1.0, 0.74, 0.60], 3.42, '#d01818', B(21, 80, 25, 20, 55, 43, 33, 13, 16, 18, 19, 8, 2)),
    C('viper', 'Dodge', 'Viper GTS', 290000, 'v10', 1520, 'RWD', 0.74, [2.26, 1.58, 1.19, 0.94, 0.77, 0.63], 3.55, '#1438a8', B(21, 80, 25, 19, 52, 41, 32, 13, 15, 18, 19, 8, 2)),
    C('gt3', 'Porsche', '911 GT3', 520000, 'ma175', 1430, 'RWD', 0.66, [3.75, 2.38, 1.72, 1.34, 1.11, 0.96, 0.84], 3.97, '#e8e030', B(21, 78, 25, 21, 61, 50, 37, 11, 14, 19, 21, 8, 3)),
    C('r35', 'Nissan', 'GT-R R35', 420000, 'vr38', 1750, 'AWD', 0.66, [4.06, 2.30, 1.59, 1.25, 1.0, 0.80], 3.70, '#8a9098', B(21, 79, 22, 18, 62, 49, 32, 10, 16, 16, 18, 8, 2)),
    C('f458', 'Ferrari', '458 Italia', 850000, 'f136', 1480, 'RWD', 0.68, [3.08, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], 5.14, '#e01010', B(21, 79, 27, 21, 64, 49, 39, 13, 14, 18, 20, 8)),
    C('aventador', 'Lamborghini', 'Aventador LP700', 1600000, 'l539', 1690, 'AWD', 0.69, GSUPER, 3.20, '#f55a06', B(21, 79, 28, 23, 68, 49, 37, 14, 12, 18, 19, 8, 1)),
    C('chiron', 'Bugatti', 'Chiron', 5500000, 'w16', 1995, 'AWD', 0.74, [3.20, 2.20, 1.65, 1.30, 1.05, 0.86, 0.71], 3.10, '#0f8cfb', B(21, 79, 24, 20, 64, 52, 37, 11, 17, 17, 18, 8)),
  ];

  // Each part: levels[0] is stock. price and desc are for that level.
  const P = (id, group, name, levels, prices, note, desc) => ({ id, group, name, levels, prices, note, desc });
  const ST = ['Stock', 'Street', 'Sport', 'Race'];
  const GROUPS = [['induction', 'Induction'], ['top', 'Top end'], ['bottom', 'Bottom end'], ['fuel', 'Fuel & spark'],
    ['cooling', 'Cooling'], ['exhaust', 'Exhaust & sound'], ['drive', 'Drivetrain'], ['chassis', 'Chassis']];
  // Level 0 of induction, blower and turbo means "whatever the engine or the kit came with".
  const INDUCTION = ['', 'na', 'single', 'twin', 'compound', 'sc'];
  const BLOWERS = ['roots', 'screw', 'cent'];
  const TURBO_MM = [0, 50, 62, 70, 80, 90, 100];
  // The gearboxes that replace the factory one: how many gears, first and top against the factory's,
  // how much of the shifter's time each change takes, and what it weighs.
  const GEARSETS = [null, { count: 4, first: 0.86, top: 1.2, shift: 0.5, kg: -25 }, { count: 7, first: 1.02, top: 0.93, shift: 0.72, kg: 10 }, { count: 8, first: 1.06, top: 0.87, shift: 0.62, kg: 16 }];
  const PARTS = [
    P('induction', 'induction', 'Induction', ['Factory', 'Naturally aspirated', 'Single turbo', 'Twin turbo', 'Compound turbo', 'Supercharger'], [0, 900, 4200, 7500, 12500, 7800],
      'How the engine gets its air.',
      ['As it left the factory.', 'No boost. Instant throttle and the least heat.', 'One turbo. Strong top end, some lag.', 'Two turbos share the exhaust, so they spool sooner.', 'A big turbo feeds a small one. Huge boost, huge heat.', 'Belt-driven blower. Boost with no lag, and that whine.']),
    P('turbo', 'induction', 'Turbo size', ['Kit turbo', '50 mm', '62 mm', '70 mm', '80 mm', '90 mm', '100 mm'], [0, 1500, 2600, 4200, 6500, 9500, 14000],
      'Compressor size. Bigger makes more power and spools later.',
      ['Came with the car or the kit.', 'Small. Lights early, runs out early.', 'Street size. Good all round.', 'Sport size. A bit of lag, hard pull.', 'Big. Needs revs and fuel.', 'Very big. Drag strip manners.', 'Enormous. Nothing, then everything.']),
    P('blower', 'induction', 'Supercharger type', ['Factory', 'Roots', 'Twin-screw', 'Centrifugal'], [0, 1800, 4200, 3200],
      'What kind of blower the belt turns.',
      ['The one the engine came with.', 'Full boost from idle. Hot, loud and simple.', 'Boost from idle and runs cooler than Roots.', 'Builds with revs. Coolest, most top end.']),
    P('wastegate', 'induction', 'Wastegate', ['Internal', 'External 44 mm', 'External 60 mm'], [0, 900, 1800],
      'Holds boost at the number you set.',
      ['Built into the turbo. Limits how much boost you can hold.', 'Holds high boost. Dumps with a chatter.', 'Flows enough for silly boost. Very loud.']),
    P('bov', 'induction', 'Blow-off valve', ['Recirculating', 'Atmospheric', 'No valve'], [0, 350, 100],
      'Where the trapped boost goes when you lift.',
      ['Quiet. The air goes back into the intake.', 'The loud psssh on every lift.', 'Compressor surge: stu-tu-tu. Slower to come back.']),
    P('intercooler', 'induction', 'Intercooler', ST, [0, 500, 1200, 2800], 'Cools the charge: more power, less knock and heat.',
      ['Factory core.', 'Bigger bar-and-plate core.', 'Thick front mount.', 'Huge front mount with cast tanks.']),
    P('intake', 'induction', 'Air intake', ST, [0, 300, 800, 2000], 'Power.',
      ['Factory airbox.', 'Cold-air intake.', 'Big ram-air pipe.', 'Race intake.']),
    P('throttle', 'induction', 'Throttle body', ['Stock', '70 mm', '80 mm', '90 mm race'], [0, 250, 550, 900], 'Sharper response and a little power.',
      ['Factory.', 'Wider blade.', 'Big bore.', 'Huge race body.']),
    P('manifold', 'induction', 'Intake manifold', ST, [0, 450, 1100, 2600], 'Power.',
      ['Factory runners.', 'Port matched.', 'Long polished runners.', 'Sheet-metal plenum, or individual throttles.']),

    P('head', 'top', 'Cylinder head', ['Stock', 'Ported', 'CNC ported', 'Race head'], [0, 1100, 2800, 6200], 'Lets the engine breathe.',
      ['Factory casting.', 'Hand-ported runners.', 'CNC-cut ports and chambers.', 'Big valves, full race head.']),
    P('cams', 'top', 'Camshafts', ['Stock', 'Stage 1', 'Stage 2', 'Stage 3'], [0, 800, 2000, 4200], 'Top-end power and revs. Race cams give the lumpy idle.',
      ['Smooth idle.', 'Mild. A slight lope.', 'Lumpy idle, strong top end.', 'Race grind. Very lumpy.']),
    P('valves', 'top', 'Valvetrain', ST, [0, 500, 1300, 3000], 'Raises the safe rev limit.',
      ['Factory springs.', 'Stiffer springs.', 'Dual springs and light retainers.', 'Titanium valvetrain.']),
    P('gasket', 'top', 'Head gasket', ['Stock', 'Multi-layer steel', 'MLS + head studs'], [0, 450, 1400], 'Keeps the head on under boost.',
      ['Fine for factory boost.', 'Layered steel. Holds more.', 'Studs clamp the head down hard.']),

    P('pistons', 'bottom', 'Pistons', ['Stock', 'Hypereutectic', 'Forged', 'Billet'], [0, 900, 2600, 6500], 'Strength. The weaker of pistons and rods sets the limit.',
      ['Cast.', 'Harder cast alloy.', 'Forged, lower compression. Likes boost.', 'Machined from solid.']),
    P('rods', 'bottom', 'Connecting rods', ['Stock', 'Shot-peened', 'Forged H-beam', 'Titanium'], [0, 800, 2400, 6000], 'Strength. The weaker of pistons and rods sets the limit.',
      ['Factory rods.', 'Stress relieved.', 'Forged H-beams.', 'Light and very strong.']),
    P('crank', 'bottom', 'Crankshaft', ['Stock', 'Balanced', 'Forged', 'Billet'], [0, 700, 2000, 5200], 'Extra strength, quicker revs and a lumpier idle.',
      ['Factory crank.', 'Balanced. Revs freer.', 'Forged. Adds some lope.', 'Billet. Strongest, noticeable lope.']),
    P('block', 'bottom', 'Block', ['Stock', 'Bored', 'Stroker'], [0, 2200, 5800], 'More displacement, more torque.',
      ['Factory bore.', 'Bigger bores.', 'Longer stroke, big torque.']),

    P('fueltype', 'fuel', 'Fuel', ['Pump 93', 'Race 110', 'E85', 'Methanol'], [0, 400, 900, 1800], 'Better fuel holds off knock.',
      ['Pump gas. First to knock.', 'Race gas. Holds more boost.', 'Cool and knock-proof. Needs 35% more fuel and a tuned ECU.', 'Coldest of all. Needs twice the fuel and a tuned ECU.']),
    P('fuel', 'fuel', 'Fuel system', ['Stock', 'Pump + 550 cc', '1000 cc', '2200 cc'], [0, 700, 1900, 4600], 'Caps how much power you can feed.',
      ['Factory pump and injectors.', 'Bigger pump, 550 cc injectors.', '1000 cc injectors.', 'Twin pumps, 2200 cc injectors.']),
    P('ignition', 'fuel', 'Ignition', ['Stock coils', 'Race coils', 'CDI box'], [0, 350, 1100], 'Lights the mixture under big boost.',
      ['Spark blows out past about 1.5 bar.', 'Good to about 2.4 bar.', 'Lights anything.']),
    P('ecu', 'fuel', 'ECU', ['Stock', 'Reflash', 'Piggyback', 'Standalone'], [0, 600, 1500, 3800], 'Power, and permission to run more boost.',
      ['Holds up to 1.0 bar.', 'Up to 1.8 bar. Launch control and pops.', 'Up to 2.8 bar. Anti-lag.', 'Any boost, full control.']),
    P('nitrous', 'fuel', 'Nitrous', ['None', '50 shot', '100 shot', '200 shot'], [0, 900, 2000, 4500], 'Hold NOS in a race.',
      ['No bottle.', 'One bottle, small jet.', 'One bottle, more jet.', 'Two bottles. Mind the pistons.']),
    P('waterinj', 'fuel', 'Water injection', ['None', 'Water', 'Water-methanol'], [0, 500, 900], 'Sprays a mist to cool the charge.',
      ['None.', 'Less heat and knock.', 'Much less heat and knock.']),

    P('radiator', 'cooling', 'Radiator', ['Stock', 'Aluminium', 'Dual-pass', 'Motorsport'], [0, 450, 1200, 2800], 'The main thing keeping it from cooking.',
      ['Factory core.', 'All-aluminium core.', 'Thicker dual-pass core.', 'Huge core with twin fans.']),
    P('oilcooler', 'cooling', 'Oil cooler', ['Stock', 'Oil cooler', 'Race cooler', 'Dry sump'], [0, 600, 1500, 3400], 'Takes heat out of the oil.',
      ['None.', 'Sandwich plate and a small core.', 'Big core and a baffled pan.', 'Separate tank and pump. Runs coolest.']),

    P('headers', 'exhaust', 'Headers', ST, [0, 500, 1300, 2900], 'Power.',
      ['Cast manifold.', 'Short tubes.', 'Equal-length tubes.', 'Race headers.']),
    P('exhaust', 'exhaust', 'Exhaust', ST, [0, 400, 1000, 2400], 'Power and a louder note.',
      ['Factory pipes.', 'Cat-back.', 'Large bore.', 'Titanium race exhaust.']),
    P('muffler', 'exhaust', 'Muffler', ['Stock', 'Sport', 'Muffler delete'], [0, 250, 300], 'Volume.',
      ['Quiet.', 'Deeper.', 'Straight pipe. Loud pops.']),

    P('gearset', 'drive', 'Gearbox', ['Factory', '4-speed drag', '7-speed', '8-speed'], [0, 4500, 7000, 9500], 'How many gears, and how far apart.',
      ['The gears it came with.', 'Drag box: four hard, fast shifts and less wheelspin. Runs out of top speed on long roads.', 'Seven close ratios and quicker shifts. Stays on the power.', 'Eight close ratios and the quickest shifts. Always in the sweet spot.']),
    P('gearbox', 'drive', 'Shifter', ['Stock', 'Short shifter', 'Dog box', 'Sequential'], [0, 600, 3200, 8500], 'Faster shifts.',
      ['Factory box.', 'Quicker throw.', 'Straight-cut gears. They whine.', 'Flat shifts. Whines too.']),
    P('clutch', 'drive', 'Clutch', ['Stock', 'Stage 1', 'Stage 2', 'Twin plate'], [0, 450, 1200, 3200], 'Too much torque slips a weak clutch.',
      ['Factory.', 'Stronger pressure plate.', 'Holds big torque.', 'Holds nearly anything.']),
    P('flywheel', 'drive', 'Flywheel', ST, [0, 300, 800, 1600], 'Revs quicker.',
      ['Heavy.', 'Lighter.', 'Chromoly.', 'Ultralight aluminium.']),
    P('awd', 'drive', 'AWD conversion', ['Factory', 'AWD kit'], [0, 9000], 'Power to all four wheels. Adds 70 kg.',
      ['As built.', 'Transfer case and front differential.']),

    P('tires', 'chassis', 'Tires', ['Street', 'Sport', 'Race', 'Drag'], [0, 800, 2200, 4800], 'Grip.',
      ['All season.', 'Sticky street.', 'Track rubber.', 'Soft sidewalls for launches.']),
    P('weight', 'chassis', 'Weight reduction', ST, [0, 1000, 3200, 8000], 'Lighter car.',
      ['Full interior.', 'Rear seats out.', 'Stripped.', 'Carbon panels.']),
    P('susp', 'chassis', 'Suspension', ST, [0, 700, 1600, 3500], 'Launch grip, sits lower.',
      ['Factory ride.', 'Springs.', 'Coilovers.', 'Race coilovers.']),
  ];
  const INTERNAL = ['top', 'bottom']; // these stay with the engine when it is swapped out

  // A rotary has no pistons, rods, cams or valves: the same upgrades go by their real names.
  const R = (name, levels, note, desc) => Object.assign({ name, levels }, note && { note }, desc && { desc });
  const ROTARY = {
    pistons: R('Rotors', ['Stock', 'Balanced', 'Forged', 'Billet'], 'Strength. The weaker of rotors and gears sets the limit.', ['Factory rotors.', 'Weight matched.', 'Forged, lower compression. Likes boost.', 'Machined from solid.']),
    rods: R('Stationary Gears', ['Stock', 'Hardened', 'Race', 'Billet'], 'Strength. The weaker of rotors and gears sets the limit.', ['Factory gears.', 'Heat treated.', 'Race spec.', 'Machined from solid.']),
    crank: R('Eccentric Shaft', ['Stock', 'Balanced', 'Forged', 'Billet']),
    block: R('Rotor Housings', ['Stock', 'Wide', 'Stroked'], '', ['Factory housings.', 'Wider rotors.', 'Longer eccentric throw.']),
    head: R('Intake Ports', ['Stock', 'Street Port', 'Extend Port', 'Bridge Port'], '', ['Factory ports.', 'Cleaned up and opened out.', 'Opens earlier.', 'The full race cut.']),
    cams: R('Exhaust Ports', ['Stock', 'Polished', 'Enlarged', 'Peripheral'], 'Top-end power and revs. Big ports give the brap.'),
    valves: R('Apex Seals', ['Stock', 'Steel', 'Carbon', 'Ceramic'], '', ['Factory seals.', 'Tough, and they hold boost.', 'Light and kind to the housings.', 'The best there is.']),
    gasket: R('Coolant Seals', ['Stock', 'Viton', 'Viton + dowels'], 'Keeps the housings sealed under boost.', ['Fine for factory boost.', 'Better rubber.', 'Pinned housings.']),
  };
  const partFor = (part, engineId) => (ENGINES.some((e) => e.id === engineId && (e.layout === 'R2' || e.layout === 'R3')) && ROTARY[part.id] ? Object.assign({}, part, ROTARY[part.id]) : part);

  // Rival builds are part levels applied to a stock car.
  const bolt = (n) => Object.assign({ intake: n, headers: n, exhaust: n, ecu: n, tires: n, clutch: n, gearbox: n }, n > 1 && { radiator: 2, oilcooler: 1 });
  const full = (turbo) => Object.assign(bolt(3), { pistons: 3, rods: 3, crank: 3, fuel: 3, turbo, wastegate: 1, ignition: 2, fueltype: 1, gasket: 2, radiator: 3, oilcooler: 3, intercooler: 3, head: 3, cams: 2, weight: 2, susp: 3 });
  const RIVALS = [
    { id: 'r1', name: 'Rookie Ray', car: 'miata', parts: {}, react: 0.55, prize: 900 },
    { id: 'r2', name: 'Delivery Dan', car: 'ae86', parts: bolt(1), react: 0.45, prize: 1400 },
    { id: 'r3', name: 'VTEC Vic', car: 'civic', parts: bolt(2), react: 0.38, prize: 2200 },
    { id: 'r4', name: 'Sideways Sam', car: 'silvia', parts: bolt(2), react: 0.34, prize: 3200 },
    { id: 'r5', name: 'Rally Rosa', car: 'evo', parts: bolt(2), react: 0.3, prize: 4800 },
    { id: 'r6', name: 'Midnight Aki', car: 'r34', parts: Object.assign(bolt(3), { fuel: 2, pistons: 1, rods: 1 }), react: 0.27, prize: 6500 },
    { id: 'r7', name: 'Rotary Ken', car: 'rx7', parts: Object.assign(bolt(3), { fuel: 1 }), react: 0.25, prize: 9000 },
    { id: 'r8', name: 'Boost Bella', car: 'supra', parts: Object.assign(bolt(3), { turbo: 2, fuel: 2, pistons: 2, rods: 2, intercooler: 2 }), react: 0.22, prize: 13000 },
    { id: 'r9', name: 'Muscle Marco', car: 'mustang', parts: Object.assign(bolt(3), { nitrous: 2, fuel: 1 }), react: 0.2, prize: 19000 },
    { id: 'r10', name: 'Godzilla Goro', car: 'r35', parts: Object.assign(bolt(3), { fuel: 2, pistons: 2, rods: 2, intercooler: 2, weight: 1 }), react: 0.18, prize: 27000 },
    { id: 'r11', name: 'Demon Dre', car: 'hellcat', parts: Object.assign(bolt(3), { fuel: 2, weight: 2, nitrous: 2, pistons: 2, rods: 2 }), react: 0.16, prize: 42000 },
    { id: 'r12', name: 'Il Toro', car: 'aventador', parts: Object.assign(bolt(3), { fuel: 2, weight: 3, nitrous: 3, pistons: 2, rods: 2, head: 2, susp: 3 }), react: 0.14, prize: 70000 },
    { id: 'r13', name: 'The King', car: 'chiron', parts: full(2), react: 0.12, prize: 250000 },
  ];

  /*
   * Drag racing is by rating class. Each class has a ladder, easiest first, whose last driver is the
   * class champion. The rivals above keep their places.
   */
  const D = (id, name, car, parts, react, prize) => ({ id, name, car, parts, react, prize });
  const rival = (id) => RIVALS.find((r) => r.id === id);
  const tuned = (n, extra) => Object.assign(bolt(n), extra);
  const quick = (extra) => tuned(3, Object.assign({ fuel: 2, head: 2, cams: 2, weight: 3, susp: 3, nitrous: 2, pistons: 2, rods: 2 }, extra));
  const maxed = tuned(3, { fuel: 2, head: 3, cams: 3, valves: 2, manifold: 3, weight: 3, susp: 3, nitrous: 3, pistons: 3, rods: 3, ignition: 1, fueltype: 2, intercooler: 3, radiator: 3, oilcooler: 3 });
  const LADDERS = {
    D: [rival('r1'), D('d2', 'Grandma Gigi', 'civic', {}, 0.55, 1000), rival('r2'), D('d4', 'Miata Mia', 'miata', tuned(1, { weight: 2 }), 0.42, 1600),
      D('d5', 'Pizza Pete', 'ae86', bolt(2), 0.38, 1900), D('d6', 'Tofu Tommy', 'ae86', tuned(1, { weight: 2 }), 0.3, 2600)],
    C: [rival('r3'), D('c2', 'Silvia Sid', 'silvia', {}, 0.38, 2500), D('c3', 'Boxer Ben', 'sti', {}, 0.34, 2900), D('c4', 'Brap Brandon', 'rx7', {}, 0.32, 3300),
      D('c5', 'Supra Sal', 'supra', {}, 0.3, 3700), D('c6', 'Nitro Nina', 'ae86', tuned(3, { fuel: 1, nitrous: 1, weight: 1 }), 0.24, 5000)],
    B: [rival('r4'), rival('r5'), rival('r6'), D('b4', 'Bimmer Bo', 'm3', bolt(3), 0.25, 6500), D('b5', 'Jay Two-Zed', 'supra', bolt(3), 0.23, 7500),
      D('b6', 'Pocket Rocket Pia', 'miata', quick(), 0.19, 10000)],
    A: [rival('r7'), D('a2', 'Camaro Cam', 'camaro', bolt(2), 0.24, 11000), rival('r8'), D('a4', 'Turbo Tara', 'evo', tuned(3, { fuel: 1, nitrous: 1, weight: 1 }), 0.21, 15000),
      D('a5', 'Stang Steve', 'mustang', bolt(3), 0.19, 17000), D('a6', 'Boost Junkie', 'r34', quick(), 0.16, 24000)],
    S: [D('s1', 'Vette Val', 'z06', {}, 0.22, 21000), D('s2', 'Viper Vince', 'viper', {}, 0.21, 24000), D('s3', 'Lambo Luca', 'aventador', {}, 0.19, 28000),
      rival('r9'), D('s5', 'Skyline Sora', 'r34', maxed, 0.16, 36000), D('s6', 'Rotor Rex', 'rx7', maxed, 0.13, 50000)],
    X: [rival('r10'), rival('r11'), D('x3', 'Big Block Bruno', 'camaro', full(4), 0.16, 55000), rival('r12'),
      D('x5', 'Venom Vera', 'viper', Object.assign(full(4), { nitrous: 2, weight: 3 }), 0.13, 90000), rival('r13')],
  };
  /*
   * The tournament: the same ten drivers turn up in every class, each quicker than the last. The five
   * quickest are the ones you have to get past. Their cars are tuned close to the best each class allows,
   * so a mild build will not get through.
   */
  const TOUR = ['Lowrider Leo', 'Tuner Tess', 'Kanjo Koji', 'Dynamite Dom', 'Nitro Nadia', 'Apex Amir', 'Boost Bruna', 'Ghost Gordan', 'Iron Ivana', 'Zero Zoran'];
  // Seconds they take to leave the line.
  const TOUR_REACT = [0.24, 0.22, 0.2, 0.18, 0.165, 0.15, 0.135, 0.12, 0.1, 0.085];
  const TOUR_CARS = {
    D: [
      ['ae86', { intake: 3, manifold: 3, head: 3 }],
      ['civic', { intake: 2, valves: 2, crank: 3, ignition: 1, oilcooler: 3, gearset: 3, gearbox: 3, manifold: 1 }],
      ['miata', { induction: 5, blower: 3, cams: 3, valves: 3, crank: 1, fueltype: 1 }],
      ['ae86', { intake: 3, manifold: 3, head: 3, valves: 3, crank: 3, ignition: 1, oilcooler: 3, gearbox: 3 }],
      ['miata', { induction: 5, blower: 3, valves: 3, crank: 3, fueltype: 1, ignition: 2, oilcooler: 3, gearbox: 3 }],
      ['miata', { induction: 5, blower: 3, cams: 3, valves: 3, crank: 3, fueltype: 1, ignition: 2, oilcooler: 3, gearbox: 3, clutch: 1 }],
      ['ae86', { intake: 3, manifold: 3, head: 3, valves: 3, crank: 3, ignition: 1, oilcooler: 3, gearbox: 3, flywheel: 3, gearset: 3 }],
      ['ae86', { intake: 3, manifold: 3, head: 3, crank: 3, ignition: 1, oilcooler: 3, gearbox: 3, flywheel: 3, gearset: 3, cams: 3 }],
      ['miata', { induction: 5, blower: 3, cams: 3, valves: 3, crank: 3, fueltype: 1, ignition: 2, oilcooler: 3, gearbox: 3, clutch: 1, flywheel: 3 }],
      ['miata', { induction: 2, blower: 3, cams: 3, valves: 3, crank: 1, fueltype: 1, ignition: 2, oilcooler: 3, gearbox: 3, clutch: 1, flywheel: 3 }],
    ],
    C: [
      ['civic', { induction: 5, blower: 3, cams: 3, valves: 3, crank: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, tires: 1, weight: 1 }],
      ['s2000', { intake: 3, manifold: 3, head: 2, valves: 2, crank: 3, fueltype: 1, ignition: 2, oilcooler: 3, gearset: 2, gearbox: 3, flywheel: 3 }],
      ['miata', { induction: 2, blower: 3, crank: 3, ignition: 2, oilcooler: 3, gearset: 1, clutch: 1, flywheel: 3, weight: 3, nitrous: 1, gearbox: 1 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 1, awd: 1, turbo: 5, intake: 1 }],
      ['miata', { induction: 3, blower: 3, crank: 3, ignition: 2, oilcooler: 3, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2, headers: 1 }],
      ['ae86', { induction: 2, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2 }],
      ['ae86', { induction: 2, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2, awd: 1, cams: 1 }],
      ['miata', { induction: 4, blower: 3, crank: 3, ignition: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2, awd: 1, susp: 1, turbo: 5 }],
      ['miata', { induction: 4, blower: 3, crank: 3, ignition: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2, awd: 1, susp: 1, turbo: 1, intercooler: 1 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, nitrous: 2, awd: 1, susp: 1, turbo: 1, intercooler: 3, intake: 1 }],
    ],
    B: [
      ['miata', { induction: 2, blower: 3, crank: 3, ignition: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, fuel: 1, ecu: 3, nitrous: 1, headers: 3, awd: 1, tires: 1, turbo: 1 }],
      ['sti', { induction: 4, turbo: 5, intercooler: 3, intake: 3, manifold: 2, cams: 3, valves: 3, crank: 3, block: 2, nitrous: 2, oilcooler: 3, gearset: 2, gearbox: 3, flywheel: 2 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 2, fuel: 1, nitrous: 2, awd: 1 }],
      ['civic', { tires: 3, clutch: 3, gearbox: 3, weight: 2, induction: 4, crank: 3, nitrous: 2, gearset: 1, flywheel: 3, awd: 1, intercooler: 3, intake: 3, manifold: 3 }],
      ['silvia', { induction: 4, cams: 3, valves: 3, crank: 3, block: 2, nitrous: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, awd: 1, tires: 2, turbo: 1, intercooler: 3, intake: 3, manifold: 3 }],
      ['supra', { ecu: 1, tires: 2, clutch: 1, gearbox: 3, induction: 4, cams: 3, crank: 3, nitrous: 2, gearset: 1, flywheel: 3, susp: 1, turbo: 1, ignition: 1 }],
      ['s2000', { intake: 3, exhaust: 3, tires: 3, clutch: 2, gearbox: 3, induction: 4, turbo: 1, crank: 3, nitrous: 2, headers: 3, gearset: 1, flywheel: 3, intercooler: 3, manifold: 3, head: 3, cams: 1, block: 1, weight: 1 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, fuel: 1, nitrous: 2, awd: 1, susp: 1, intercooler: 2 }],
      ['silvia', { induction: 4, crank: 3, block: 2, nitrous: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, awd: 1, tires: 2, turbo: 1, intercooler: 3, intake: 3, manifold: 3, head: 3, fueltype: 1, ignition: 2, ecu: 1 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, fuel: 1, nitrous: 2, awd: 1, susp: 1, intercooler: 3, intake: 3, manifold: 2 }],
    ],
    A: [
      ['silvia', { induction: 4, turbo: 5, cams: 3, valves: 3, crank: 3, block: 2, fuel: 1, oilcooler: 3, gearset: 2, gearbox: 3, clutch: 1, flywheel: 3, awd: 1, tires: 1, weight: 1, susp: 1 }],
      ['s2000', { intake: 2, exhaust: 2, ecu: 3, tires: 2, clutch: 2, gearbox: 1, induction: 4, turbo: 1, crank: 3, fuel: 1, ignition: 2, nitrous: 3, oilcooler: 3, headers: 2, gearset: 1 }],
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 2, fuel: 2, ignition: 2, ecu: 3, nitrous: 2, awd: 1, susp: 2 }],
      ['evo', { intake: 3, exhaust: 2, ecu: 3, tires: 2, clutch: 1, gearbox: 3, induction: 4, turbo: 1, intercooler: 3, manifold: 3, head: 1, crank: 3, block: 1, fuel: 1, nitrous: 2, oilcooler: 3, gearset: 2 }],
      ['sti', { intake: 3, tires: 3, clutch: 2, gearbox: 3, induction: 4, intercooler: 3, manifold: 3, head: 1, cams: 2, crank: 3, block: 1, nitrous: 2, oilcooler: 3, gearset: 1, flywheel: 3, weight: 1 }],
      ['m3', { induction: 2, blower: 3, valves: 3, crank: 3, block: 2, oilcooler: 3, gearset: 2, gearbox: 3, flywheel: 3, tires: 2, weight: 3, susp: 2, turbo: 4, intercooler: 1, cams: 1, nitrous: 2, clutch: 1, awd: 1 }],
      ['mustang', { induction: 4, turbo: 6, cams: 3, valves: 3, crank: 3, nitrous: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 2, flywheel: 3, awd: 1, susp: 1 }],
      ['rx7', { induction: 4, cams: 2, valves: 2, crank: 3, block: 2, nitrous: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, awd: 1, tires: 2, weight: 2, susp: 2, turbo: 1, intercooler: 3, intake: 3, manifold: 1 }],
      ['r34', { intake: 2, exhaust: 2, ecu: 2, tires: 2, clutch: 2, gearbox: 3, induction: 4, turbo: 1, crank: 3, fuel: 1, ignition: 1, nitrous: 2, gearset: 1, flywheel: 3 }],
      ['r34', { intake: 2, exhaust: 2, ecu: 2, tires: 2, clutch: 2, gearbox: 3, induction: 4, crank: 3, fuel: 1, ignition: 1, nitrous: 2, gearset: 1, flywheel: 3, susp: 3, intercooler: 1 }],
    ],
    S: [
      ['ae86', { induction: 4, blower: 3, crank: 3, fueltype: 1, gearbox: 3, clutch: 1, flywheel: 3, weight: 3, fuel: 2, ignition: 2, ecu: 3, nitrous: 3, awd: 1, tires: 3, intake: 1, valves: 2, gearset: 2 }],
      ['s2000', { induction: 3, blower: 3, valves: 2, crank: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, tires: 1, weight: 3, susp: 1, intercooler: 3, fuel: 1, ignition: 2, ecu: 3, nitrous: 3, headers: 3, exhaust: 2, awd: 1 }],
      ['r34', { intake: 2, exhaust: 2, ecu: 2, tires: 3, clutch: 2, gearbox: 3, induction: 4, turbo: 1, crank: 3, fuel: 1, ignition: 1, nitrous: 3, gearset: 1, flywheel: 3, weight: 2 }],
      ['rx7', { intake: 3, ecu: 3, tires: 3, clutch: 1, gearbox: 3, induction: 4, crank: 3, fuel: 1, ignition: 2, nitrous: 3, oilcooler: 3, gearset: 1, flywheel: 3, awd: 1, intercooler: 3, manifold: 3, head: 3 }],
      ['civic', { induction: 4, blower: 3, crank: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, tires: 2, weight: 3, susp: 3, intercooler: 3, fuel: 1, ignition: 2, ecu: 2, nitrous: 3, awd: 1, intake: 3, manifold: 3, head: 3, headers: 3 }],
      ['supra', { tires: 3, clutch: 3, gearbox: 3, weight: 2, induction: 4, turbo: 5, intercooler: 3, crank: 3, fuel: 1, ignition: 2, ecu: 2, nitrous: 3, gearset: 1, flywheel: 3, susp: 2 }],
      ['s2000', { induction: 4, blower: 3, valves: 2, crank: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, tires: 2, weight: 3, susp: 3, fuel: 1, ignition: 2, ecu: 3, nitrous: 3, headers: 3, exhaust: 2, awd: 1, intercooler: 1 }],
      ['rx7', { intake: 3, ecu: 3, tires: 3, clutch: 2, gearbox: 3, induction: 4, crank: 3, fuel: 1, ignition: 2, nitrous: 3, oilcooler: 3, gearset: 1, flywheel: 3, awd: 1, intercooler: 3, manifold: 3, head: 3, block: 2, fueltype: 1, headers: 2, exhaust: 2 }],
      ['civic', { induction: 4, blower: 3, crank: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 1, flywheel: 3, tires: 3, weight: 3, susp: 3, intercooler: 3, fuel: 1, ignition: 2, ecu: 2, nitrous: 3, awd: 1, intake: 3, manifold: 3, head: 3, headers: 3, turbo: 1, block: 2, fueltype: 1, exhaust: 2 }],
      ['rx7', { intake: 3, ecu: 3, tires: 3, clutch: 2, gearbox: 3, induction: 4, crank: 3, fuel: 1, ignition: 2, nitrous: 3, oilcooler: 3, gearset: 1, flywheel: 3, awd: 1, intercooler: 3, manifold: 3, head: 3, block: 2, fueltype: 1, headers: 3, exhaust: 2, susp: 2 }],
    ],
    X: [
      ['viper', { induction: 5, turbo: 6, cams: 3, valves: 3, crank: 3, oilcooler: 3, headers: 1, gearbox: 3, flywheel: 3, awd: 1, weight: 3, susp: 3, fuel: 1, gearset: 2, clutch: 2, tires: 2 }],
      ['supra', { induction: 4, turbo: 6, intercooler: 3, cams: 3, valves: 3, crank: 3, block: 1, fuel: 2, ecu: 2, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 2, flywheel: 3, awd: 1, weight: 3, susp: 3, ignition: 1, tires: 3, intake: 3, manifold: 3, head: 1, nitrous: 3, headers: 1 }],
      ['z06', { turbo: 6, intake: 3, manifold: 3, head: 2, cams: 3, valves: 3, crank: 3, block: 2, fueltype: 1, fuel: 1, ignition: 2, ecu: 3, nitrous: 2, oilcooler: 3, headers: 3, exhaust: 2, gearset: 2, gearbox: 3, clutch: 3, flywheel: 3, awd: 1, tires: 3, weight: 3, susp: 3 }],
      ['chiron', { turbo: 2, manifold: 1, head: 3, cams: 2, valves: 3, crank: 3, nitrous: 3, oilcooler: 3, gearset: 1, gearbox: 3, flywheel: 3, tires: 3, weight: 2, intake: 2 }],
      ['aventador', { induction: 5, turbo: 6, cams: 1, valves: 3, crank: 3, nitrous: 3, oilcooler: 3, gearset: 1, gearbox: 3, clutch: 2, flywheel: 3, tires: 3, weight: 3, susp: 3, fuel: 1, ignition: 2, ecu: 3 }],
      ['z06', { turbo: 6, manifold: 3, head: 2, cams: 3, valves: 3, crank: 3, block: 2, fueltype: 1, fuel: 1, ignition: 2, ecu: 3, nitrous: 3, oilcooler: 3, exhaust: 2, gearbox: 3, clutch: 3, flywheel: 3, awd: 1, tires: 3, weight: 3, susp: 3, gearset: 1 }],
      ['viper', { intake: 2, exhaust: 2, tires: 3, clutch: 3, gearbox: 3, intercooler: 3, cams: 3, valves: 3, crank: 3, fuel: 1, nitrous: 3, oilcooler: 3, flywheel: 3, awd: 1, weight: 3, susp: 3, induction: 4, blower: 3, gearset: 1, turbo: 6 }],
      ['chiron', { turbo: 2, manifold: 1, head: 3, cams: 3, valves: 3, crank: 3, nitrous: 3, oilcooler: 3, gearset: 1, gearbox: 3, flywheel: 3, tires: 3, weight: 3, susp: 3, intake: 1 }],
      ['chiron', { turbo: 4, manifold: 1, head: 3, cams: 3, valves: 3, crank: 3, nitrous: 3, oilcooler: 3, gearset: 1, gearbox: 3, flywheel: 3, tires: 3, weight: 3, susp: 3, intake: 1 }],
      ['chiron', { turbo: 1, manifold: 1, cams: 3, valves: 3, crank: 3, nitrous: 3, oilcooler: 3, gearset: 1, gearbox: 3, flywheel: 3, tires: 3, weight: 3, susp: 3, head: 1 }],
    ],
  };
  const CUP_FIELD = Object.fromEntries(Object.entries(TOUR_CARS).map(([cls, cars]) =>
    [cls, cars.map(([car, parts], i) => Object.assign(D('t' + cls + (i + 1), TOUR[i], car, parts, TOUR_REACT[i], 0), { pro: true }))]));
  // Three more to make the bracket up to twenty, in the mildest of the tour's cars and slow off the line.
  const CUP_EXTRAS = Object.fromEntries(Object.entries(TOUR_CARS).map(([cls, cars]) =>
    [cls, ['Gearhead Gus', 'Shifty Shay', 'Clutch Clara'].map((name, i) => D('e' + cls + (i + 1), name, cars[i][0], cars[i][1], 0.34 - i * 0.02, 0))]));
  const DRIVERS = Object.values(LADDERS).concat(Object.values(CUP_FIELD), Object.values(CUP_EXTRAS)).flat();

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  // One for each parking space at the garage.
  const MAX_CARS = 12;
  G.DATA = { MAX_CARS, ENGINES, CARS, PARTS, GROUPS, INTERNAL, INDUCTION, BLOWERS, TURBO_MM, GEARSETS, RIVALS, LADDERS, CUP_FIELD, CUP_EXTRAS, ENGINE: byId(ENGINES), CAR: byId(CARS), PART: byId(PARTS), RIVAL: byId(RIVALS.concat(DRIVERS)), partFor };
})(typeof module === 'object' ? (module.exports = {}) : (window.G = window.G || {}));
