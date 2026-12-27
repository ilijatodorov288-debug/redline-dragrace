const G = require('../js/physics.js');
const { DATA, PHYS } = G;
console.log('STOCK 1/4 mile');
for (const c of DATA.CARS) {
  const s = PHYS.makeSpec(PHYS.newBuild(c.id));
  const r = PHYS.simulateDrag(s, 402);
  console.log(c.name.padEnd(34), String(s.hp).padStart(5) + 'hp', r.time.toFixed(2) + 's', r.trap.toFixed(0) + 'kmh', '0-60', r.to60.toFixed(1), 'load', s.load.toFixed(2), r.blown ? 'BLOWN' : '', 'PI', PHYS.performanceIndex(s));
}
console.log('RIVALS');
for (const rv of DATA.RIVALS) {
  const b = PHYS.newBuild(rv.car); b.parts = rv.parts;
  const s = PHYS.makeSpec(b); const r = PHYS.simulateDrag(s, 402);
  console.log(rv.name.padEnd(16), s.hp + 'hp', r.time.toFixed(2), 'load', s.load.toFixed(2), r.blown ? 'BLOWN' : '', s.fuelLimited ? 'FUELCAP' : '');
}
