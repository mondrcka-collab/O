/* Presets: bikes, shock/fork sizes, spring defaults. Numbers marked "odhad" are estimates. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MTB_PRESETS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WHEELS = [
    { id: '29', label: '29″ (pl. 2,4–2,5″)', r: 380 },
    { id: '27.5', label: '27,5″ (pl. 2,4–2,5″)', r: 357 },
    { id: '26', label: '26″ (pl. 2,4″)', r: 335 },
  ];

  const SHOCK_SIZES = [
    [185, 50], [185, 55], [190, 45], [205, 57.5], [205, 60], [205, 65], [210, 50], [210, 55],
    [225, 70], [225, 75], [230, 57.5], [230, 60], [230, 62.5], [230, 65], [250, 70], [250, 75], [205, 65], [216, 63], [222, 70], [241, 76],
  ].filter((v, i, a) => a.findIndex(w => w[0] === v[0] && w[1] === v[1]) === i).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  // generic air-spring parameters (odhad) – calibrate against a measured sag
  function airShock(stroke, psi) {
    const d = 50, A = Math.PI * d * d / 4 / 100; // cm2
    return { type: 'air', psi: psi || 190, pistonD: d, vPos: Math.round(A * stroke * 1.8 / 10), vNeg: Math.round(A * stroke * 0.46 / 10), tokens: 0, tokenVol: 6, n: 1.0, calib: 1, rate: 450, preload: 2 };
  }
  function airFork(stanchion, travel, psi) {
    const d = stanchion - 7, A = Math.PI * d * d / 4 / 100;
    return { type: 'air', psi: psi || 85, pistonD: d, vPos: Math.round(A * (travel * 1.4) / 10), vNeg: Math.round(A * 40 / 10), tokens: 0, tokenVol: 10, n: 1.0, calib: 1, rate: 50, preload: 3 };
  }

  const FORKS = [
    { id: 'f36-29', label: '36 mm vidlica, 29″', stanchion: 36, a2cBase: 402, offset: 44 },
    { id: 'f38-29', label: '38 mm vidlica, 29″', stanchion: 38, a2cBase: 413, offset: 44 },
    { id: 'f35-29', label: '35 mm vidlica, 29″', stanchion: 35, a2cBase: 402, offset: 44 },
    { id: 'f36-275', label: '36 mm vidlica, 27,5″', stanchion: 36, a2cBase: 385, offset: 44 },
    { id: 'f38-275', label: '38 mm vidlica, 27,5″', stanchion: 38, a2cBase: 397, offset: 44 },
    { id: 'f34-29', label: '34 mm vidlica, 29″', stanchion: 34, a2cBase: 397, offset: 44 },
  ];

  const base = () => ({
    version: 1,
    wheels: { front: 380, rear: 380, frontId: '29', rearId: '29' },
    rider: { mass: 80, gear: 5, bikeMass: 16, rearPct: 62, com: 1100, unsprungRear: 4.5, unsprungFront: 3 },
    targets: { rear: 30, front: 20 },
    drivetrain: { ring: 32, cog: 51, cogsCompare: [10, 24], idler: { on: false, p: [-40, 120], teeth: 16 } },
  });

  const BIKES = [
    Object.assign(base(), {
      id: 'nicolai-g1-l',
      name: 'Nicolai G1 29 · L (odhad)',
      note: 'Geometria podľa verejných tabuliek G1 29 (2021): HA 62,5°, zdvih 175 mm. Polohy čapov a tlmič 230×65 sú odhad – presuň body podľa fotky svojho rámu.',
      frame: { reach: 512, stack: 632, ha: 62.5, ht: 160, sta: 78.5, st: 450, cs: 491.5, bbDrop: 30, refA2C: 583, refOffset: 44, refFront: 380, refRear: 380 },
      linkage: {
        type: 'fourbar', axleOn: 'cp', caliperOn: 'cp',
        points: { A: [-15, 63.6], B: [-416.7, 6.4], C: [-156, 293.7], D: [-13.6, 243.1] },
        shock1: { body: 'frame', p: [86.8, 91.3] }, shock2: { body: 'l2', p: [48.5, 318.1] },
        six: { on: false, E: [60, 200], F: [20, 230], G: [-90, 290], gBody: 'cp' },
      },
      shock: { label: 'Vzduchový tlmič', e2e: 230, stroke: 65, spring: airShock(65, 190) },
      fork: { label: 'Vidlica 38 mm', stanchion: 38, travel: 170, a2c: 583, offset: 44, spring: airFork(38, 170, 85) },
    }),
    Object.assign(base(), {
      id: 'tpl-horst',
      name: 'Šablóna · Horst link 160 mm',
      note: 'Všeobecný štvorčap s Horst čapom (napr. Specialized, Rocky Mountain, Orbea). Uprav body podľa svojho bicykla.',
      frame: { reach: 475, stack: 630, ha: 64, ht: 110, sta: 77, st: 430, cs: 440, bbDrop: 30, refA2C: 562, refOffset: 44, refFront: 380, refRear: 380 },
      linkage: {
        type: 'fourbar', axleOn: 'cp', caliperOn: 'cp',
        points: { A: [-15, 70.9], B: [-361.3, 12.7], C: [-150, 341.3], D: [-18.9, 265.9] },
        shock1: { body: 'frame', p: [87.1, 83.8] }, shock2: { body: 'l2', p: [49.8, 310.8] },
        six: { on: false, E: [60, 200], F: [20, 230], G: [-90, 290], gBody: 'cp' },
      },
      shock: { label: 'Vzduchový tlmič', e2e: 230, stroke: 60, spring: airShock(60, 200) },
      fork: { label: 'Vidlica 36 mm', stanchion: 36, travel: 160, a2c: 562, offset: 44, spring: airFork(36, 160, 80) },
    }),
    Object.assign(base(), {
      id: 'tpl-single',
      name: 'Šablóna · jednočap 150 mm',
      note: 'Klasický jednočap: os kolesa aj tlmič sú na jednej kyvnej vidlici.',
      frame: { reach: 470, stack: 625, ha: 64.5, ht: 110, sta: 77, st: 430, cs: 437, bbDrop: 32, refA2C: 562, refOffset: 44, refFront: 380, refRear: 380 },
      linkage: {
        type: 'single', axleOn: 'l1', caliperOn: 'l1',
        points: { A: [-13.2, 79.2], B: [-200, 120], C: [-120, 300], D: [-40, 290] },
        shock1: { body: 'frame', p: [35.9, 230.2] }, shock2: { body: 'l1', p: [-174, 223.1] },
        six: { on: false, E: [60, 200], F: [20, 230], G: [-90, 290], gBody: 'l1' },
      },
      shock: { label: 'Vzduchový tlmič', e2e: 210, stroke: 55, spring: airShock(55, 210) },
      fork: { label: 'Vidlica 36 mm', stanchion: 36, travel: 160, a2c: 562, offset: 44, spring: airFork(36, 160, 80) },
    }),
    Object.assign(base(), {
      id: 'tpl-vpp',
      name: 'Šablóna · virtuálny čap (DW/VPP štýl) 160 mm',
      note: 'Dva články a tuhá zadná stavba s osou na spojke (štýl VPP, DW-link, Maestro). Uprav dĺžky článkov podľa svojho bicykla.',
      frame: { reach: 480, stack: 630, ha: 64, ht: 110, sta: 77.5, st: 430, cs: 437, bbDrop: 28, refA2C: 562, refOffset: 44, refFront: 380, refRear: 380 },
      linkage: {
        type: 'fourbar', axleOn: 'cp', caliperOn: 'cp',
        points: { A: [25, 61.2], B: [-70, 17.3], C: [-120, 306], D: [-30, 243.6] },
        shock1: { body: 'frame', p: [127.4, 105.7] }, shock2: { body: 'l2', p: [12.4, 304.9] },
        six: { on: false, E: [60, 200], F: [20, 230], G: [-90, 290], gBody: 'cp' },
      },
      shock: { label: 'Vzduchový tlmič', e2e: 230, stroke: 65, spring: airShock(65, 180) },
      fork: { label: 'Vidlica 36 mm', stanchion: 36, travel: 160, a2c: 562, offset: 44, spring: airFork(36, 160, 80) },
    }),
  ];

  return { WHEELS, SHOCK_SIZES, FORKS, BIKES, airShock, airFork };
});
