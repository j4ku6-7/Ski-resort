'use strict';
// Lift types, pylon styles, cable geometry (towers, clearance, sag), 3D models and per-lift settings.

// Pylon styles: cost multiplier and how much taller than the lift's standard height they may go.
const PYLONS = {
  mgd: { name: 'Modern MGD tube', cost: 1.15, hMult: 1.15, desc: 'Conical galvanised tube with a box crossarm, catwalks along the sheave trains, a caged ladder and a maintenance gantry, like on modern 8-person gondolas.' },
  tube: { name: 'Classic tube', tbar: 'Tube T-pylon (T-Stütze)', cost: 1, hMult: 1, desc: 'Slim single tube. Cheapest, standard height.' },
  lattice: { name: 'Lattice truss', cost: 1.5, hMult: 1.6, desc: 'Classic four-legged truss. Expensive, can be built much taller.' },
  funitel: { name: 'Funitel: tube mast on splayed feet', cost: 1.4, hMult: 1.3, desc: 'After Palisades Tahoe: a round mast on four splayed struts under a wide truss beam with a railed deck; the sheave trains hang below the beam, each outside its pair of ropes, with a catwalk.' },
  funitelJasna: { name: 'Funitel: tube mast, flared head', cost: 1.35, hMult: 1.25, desc: 'After Jasná: a plain round mast with a ladder, flaring into a wedge head under a box beam; on it a deep truss with a big inverted V in each half, railings and red end markers. The sheave trains hang close under the beam on short box posts, with railed catwalks.' },
  funitelLattice: { name: 'Funitel: lattice tower', cost: 1.6, hMult: 1.6, desc: 'After Val Thorens: a white four-legged lattice tower, wide at the foot and narrow at the top, with a railed platform part way up, under a truss beam with a deck; the sheave trains hang below it with catwalks. Can be built very tall.' },
  funitelQuad: { name: 'Funitel: four-tube tower', cost: 1.5, hMult: 1.45, desc: 'After Val Thorens: four round tubes, one at each corner, spread wide at the foot and running parallel up the top part, cross-braced low down and tied up the shaft, under a deep truss beam with the sheave trains hanging below it.' },
  funitelBox: { name: 'Funitel: box-leg A tower', cost: 1.5, hMult: 1.4, desc: 'After Val Thorens: two box legs leaning together across the line, cross-braced low down and joined by a panel and a head box, under a deep truss beam; the sheave trains hang below it in cage frames.' },
  portal: { name: 'Portal frame', tbar: 'Portal pylon (Portalstütze)', cost: 1.3, hMult: 1.25, desc: 'Two legs and a cross beam, straddling wide ropes.' },
  latticePortal: { name: 'Lattice portal', tbar: 'Lattice portal (Fachwerk-Portalstütze)', cost: 1.7, hMult: 1.6, desc: 'Two four-legged lattice towers joined by a box-truss girder, straddling the ropes. Expensive, can be built very tall.' },
  tbarLean: { name: 'Leaning T-pylon (Schräge T-Stütze)', cost: 1.1, hMult: 1, desc: 'A galvanised mast leaning in from beside the return rope, with a ladder, a crossarm for the sheaves, a lifting frame on top and floodlights.' },
  tbarSlimPortal: { name: 'Light lattice portal', cost: 1.4, hMult: 1.3, desc: 'Two light lattice legs leaning together under a flat lattice beam.' },
  tbarArch: { name: 'Arched lattice portal', cost: 1.5, hMult: 1.3, desc: 'Lattice legs that curve over into the beam, with a grated platform by the sheaves.' },
  tbarSlimMast: { name: 'Lattice T-pylon (Fachwerk-T-Stütze)', cost: 1.2, hMult: 1.6, desc: 'A narrow lattice mast between the ropes under a braced crossarm.' },
  tbarTwin: { name: 'Lattice mast for two ropes a side', cost: 1, hMult: 1.6, desc: 'After Hohstock (Belalp): a tapering lattice mast with crossed bracing under one I-beam. At each end a frame like a goalpost holds the two ropes\u2019 wheels from outside, so the bars pass between them; two baskets to work from hang beside the mast.' },
  // the way up of a split T-bar, one rope each (SPLIT_PYLONS)
  splitMast: { name: 'Leaning lattice mast', cost: 1, hMult: 1.6, desc: 'After La Ruvine: a lattice mast leaning in from beside the track, with one short arm out over the riders\u2019 rope.' },
  splitArch: { name: 'Arched lattice portal, one rope', cost: 1.5, hMult: 1.6, desc: 'Lattice legs either side of the track that curve over into a beam, with the riders\u2019 rope in the middle. The empty rope passes outside it.' },
  splitOld: { name: 'Old steel mast, one arm', cost: 1.1, hMult: 1.6, desc: 'A green steel mast outside the track with a braced arm over the riders\u2019 rope, a long row of small wheels and a railed platform behind.' },
  twin: { name: 'Twin-leg compression pylon', cost: 2.2, hMult: 1.1, perPylon: true, desc: 'Two box legs one behind the other along the line, under one long platform head with long sheave trains, wide walkways and a gantry over the ropes at each end: for big bends.' },
  pomaStd: { name: 'Poma pylon', cost: 1, hMult: 1, desc: 'A round mast with a ladder between the ropes. On each rope a bracket carries two big spoked wheels on a rocker: the lower one carries the rope, the upper one presses it down. The return rope runs higher than the uphill rope. Platforms and rope catchers at the head.' },
  pomaDip: { name: 'Terrain pylon (uphill rope only)', cost: 0.7, hMult: 1, perPylon: true, desc: 'A shorter pylon that only holds the uphill rope down where the slope changes, so it follows the ground and the poles needn\'t reach so far. The return rope spans straight over it.' },
  pomaDual: { name: 'Dual Poma pylon', cost: 1, hMult: 1, desc: 'After a photo: one round mast with a ladder, stepping in two thirds of the way up, under a long box beam on two Y struts. Over each uphill rope (either side of the mast) two big wheels on a rocker; over each return rope at the beam ends one big wheel carrying it.' },
  y: { name: 'Y-pylon (two heads, one base)', cost: 1.8, hMult: 1, perPylon: true, desc: 'One trunk that parts into two arms along the line, each with its own head and wheels: for big bends.' },
};

// Real-world-ish specs. speed in m/s, interval = seconds between carriers, seats per carrier.
// cold: how much skiers suffer on long rides (open chairs 1, bubble 0.3, cabins 0).
// ropes: extra rope offsets around each side (twin-rope funitel, tricable 3S).
const TWIN = 0.3;                              // a two-rope T-bar's ropes: how far each is from the middle of its pair
const LIFT_TYPES = {
  carpet: {
    name: 'Magic carpet', windMax: 999, icon: '▭', kind: 'belt', model: null, pylons: [],
    speed: 0.9, interval: 2.2, seats: 1, maxLen: 220, maxGrade: 0.25,
    baseCost: 15000, perM: 150, towerCost: 0, opBase: 400, opPerM: 2, cold: 0.5,
    gauge: 0, towerGap: 0, towerH: 0, sag: 0, comfort: 1, station: 0x6d7a88, color: 0x2a2d31,
    desc: 'A conveyor belt for the beginner area. Short and gentle only.',
  },
  tbar: {
    name: 'T-bar', windMax: 75, icon: '⊤', kind: 'surface', model: 'tbar', pylons: ['tube', 'portal', 'latticePortal', 'tbarLean', 'tbarSlimPortal', 'tbarArch', 'tbarSlimMast'], bends: true, maxBend: 35, bendCost: 14000,
    maxSpan: 150, maxTowerH: 18,
    speed: 3, interval: 4.5, seats: 2, maxLen: 3000, maxGrade: 0.6,
    baseCost: 30000, perM: 45, towerCost: 3000, opBase: 1200, opPerM: 0.8, cold: 1.2,
    gauge: 4.5, towerGap: 100, towerH: 16, minTowerH: 16, stationH: 11, maxClear: 22, sag: 0.008, comfort: -1, beginnerPenalty: 5, station: 0x7c8794, color: 0x9aa3ad,
    desc: 'A cheap surface lift that drags skiers uphill. Beginners hate it, and slopes are limited to 60%. Its line can bend round curve pylons, up to 35° at each.',
  },
  // after the Hohstock at Belalp (Küpfer, 1983): each side has two ropes, TWIN either side of its middle, and each clamp holds both.
  // Beside a T-bar: bends both ways and more sharply, runs in more wind, costs 60% more
  tbar2: {
    name: 'Two-rope T-bar', windMax: 90, icon: '⊤⊤', kind: 'surface', model: 'tbar', twin: true, ropes: [-TWIN, TWIN], pylons: ['tbarTwin'], bends: true, maxBend: 45, bendCost: 22400,
    maxSpan: 150, maxTowerH: 18,
    speed: 3, interval: 4.5, seats: 2, maxLen: 3000, maxGrade: 0.6,
    baseCost: 48000, perM: 72, towerCost: 4800, opBase: 1920, opPerM: 1.28, cold: 1.2,
    gauge: 4.5, towerGap: 100, towerH: 16, minTowerH: 16, stationH: 11, topH: 18, maxClear: 22, sag: 0.008, comfort: -1, beginnerPenalty: 5, station: 0x7c8794, color: 0x9aa3ad,
    desc: 'A T-bar on two ropes a side, each bar clamped to both. It can bend left and right on the same line, up to 45° at each curve pylon, and runs in stronger wind than a T-bar, but costs 60% more.',
  },
  poma: {
    name: 'Poma (button lift)', windMax: 70, icon: '⊥', kind: 'surface', model: 'poma', pylons: ['pomaStd', 'pomaDip'], bends: true, maxBend: 45, bendCost: 9000,
    maxSpan: 140, maxTowerH: 16,
    speed: 3, interval: 3.5, seats: 1, maxLen: 3000, maxGrade: 0.55,
    baseCost: 24000, perM: 38, towerCost: 2500, opBase: 1000, opPerM: 0.7, cold: 1.2,
    gauge: 3.2, towerGap: 90, towerH: 12, maxClear: 16, sag: 0.008, comfort: -1, beginnerPenalty: 3, station: 0x8a7f6c, color: 0xc0392b,
    desc: 'One skier at a time sits on a platter on a telescopic pole. Cheap and a bit easier for beginners than a T-bar, slopes up to 55%. Its line can bend round curve pylons, up to 45° at each.',
  },  poma2: {
    name: 'Dual Poma (twin button lift)', windMax: 70, icon: '⊥⊥', kind: 'surface', model: 'poma', pylons: ['pomaDual', 'pomaDip'], dual: true,
    maxSpan: 140, maxTowerH: 16,
    speed: 3, interval: 3.5, seats: 2, maxLen: 3000, maxGrade: 0.55,
    baseCost: 42000, perM: 62, towerCost: 4200, opBase: 1700, opPerM: 1.1, cold: 1.2,
    gauge: 3.2, ropes: [0, 4.0], returnRise: 0, towerGap: 90, towerH: 12, maxClear: 16, sag: 0.008, comfort: -1, beginnerPenalty: 3, station: 0x8a7f6c, color: 0xc0392b,
    desc: 'Two Poma lines side by side on shared pylons: one platter on each, twice the capacity of a single Poma for less than twice the price. The uphill tracks run either side of the masts.',
  },

  chair1: {
    name: 'Single chair', windMax: 50, icon: '⑁', kind: 'aerial', model: 'chair1', station3d: 'fixed', pylons: ['tube', 'y', 'lattice'],
    maxSpan: 300, maxTowerH: 40,
    speed: 2, interval: 7, seats: 1, maxLen: 1800,
    baseCost: 28000, perM: 32, towerCost: 4500, opBase: 1000, opPerM: 0.7, cold: 1,
    gauge: 3.9, towerGap: 95, towerH: 17, hang: 3.7, maxClear: 45, sag: 0.02, comfort: 0, station: 0x5f8f86, color: 0x2f8079,
    desc: 'The oldest kind of chairlift: one skier to a chair, hung from one side. Very cheap, slow and quiet.',
  },
  chair2: {
    name: 'Double chair', windMax: 55, icon: '⑂', kind: 'aerial', model: 'chair2', station3d: 'fixed', pylons: ['tube', 'y', 'lattice'],
    maxSpan: 300, maxTowerH: 40,
    speed: 2.3, interval: 5.5, seats: 2, maxLen: 2200,
    baseCost: 40000, perM: 45, towerCost: 6000, opBase: 1500, opPerM: 1.0, cold: 1,
    gauge: 4.6, towerGap: 95, towerH: 17, hang: 3.7, maxClear: 45, sag: 0.02, comfort: 0, station: 0x8a96a3, color: 0x9aa3ad,
    desc: 'Fixed-grip double chair. Cheap but slow; long rides get cold.',
  },
  chair3: {
    name: 'Triple chair', windMax: 55, icon: '⑄', kind: 'aerial', model: 'chair3', station3d: 'fixed', pylons: ['tube', 'y', 'lattice'],
    maxSpan: 300, maxTowerH: 40,
    speed: 2.3, interval: 6, seats: 3, maxLen: 2500,
    baseCost: 60000, perM: 55, towerCost: 7000, opBase: 1900, opPerM: 1.2, cold: 1,
    gauge: 5.5, towerGap: 95, towerH: 17, hang: 3.7, maxClear: 45, sag: 0.02, comfort: 0, station: 0x8a96a3, color: 0xc78f2c,
    desc: 'Fixed-grip triple chair: more riders than a double for a little more money.',
  },
  chair4f: {
    name: 'Fixed-grip quad', windMax: 60, icon: '⑅', kind: 'aerial', model: 'chair4f', station3d: 'fixed', pylons: ['tube', 'y', 'twin', 'lattice'],
    maxSpan: 300, maxTowerH: 40,
    speed: 2.3, interval: 6, seats: 4, maxLen: 2500,
    baseCost: 80000, perM: 62, towerCost: 8000, opBase: 2300, opPerM: 1.4, cold: 1,
    gauge: 6.5, towerGap: 100, towerH: 17, hang: 3.7, maxClear: 45, sag: 0.02, comfort: 0, station: 0x8a96a3, color: 0x3d6fb6,
    desc: 'Four to a chair with the grips fixed to the rope: as many riders as a detachable quad for much less money, at under half the speed.',
  },
  chair4: {
    name: 'Detachable quad', windMax: 60, icon: '⑃', kind: 'aerial', model: 'chair4', pylons: ['mgd', 'y', 'twin', 'tube', 'lattice'],
    maxSpan: 350, maxTowerH: 45,
    speed: 5, interval: 6, seats: 4, maxLen: 3000,
    baseCost: 120000, perM: 70, towerCost: 9000, opBase: 3000, opPerM: 1.6, cold: 1,
    gauge: 6.5, towerGap: 120, towerH: 18, hang: 3.7, maxClear: 50, sag: 0.02, comfort: 1, station: 0x4f6d8f, color: 0x3d6fb6,
    desc: 'High-speed chairs that slow down in the stations. The workhorse lift.',
  },
  chair6: {
    name: '6-seat bubble chair', windMax: 70, icon: '⑆', kind: 'aerial', model: 'chair6', bubble: true, pylons: ['mgd', 'y', 'twin', 'tube', 'lattice'],
    maxSpan: 350, maxTowerH: 45,
    speed: 5, interval: 5.4, seats: 6, maxLen: 3200,
    baseCost: 200000, perM: 90, towerCost: 12000, opBase: 4500, opPerM: 2, cold: 0.3,
    gauge: 8.5, towerGap: 125, towerH: 19, hang: 3.7, maxClear: 55, sag: 0.02, comfort: 2, station: 0x2f6bb3, color: 0x2b2f35,
    desc: 'High capacity, with weather bubbles and heated seats.',
  },
  chair8: {
    name: '8-seat bubble chair', windMax: 75, icon: '⑇', kind: 'aerial', model: 'chair8', bubble: true, pylons: ['mgd', 'y', 'twin', 'tube', 'lattice'],
    maxSpan: 350, maxTowerH: 45,
    speed: 5, interval: 7, seats: 8, maxLen: 3200,
    baseCost: 280000, perM: 115, towerCost: 14000, opBase: 6000, opPerM: 2.6, cold: 0.3,
    gauge: 10.2, towerGap: 125, towerH: 19, hang: 3.7, maxClear: 55, sag: 0.02, comfort: 3, station: 0x22262c, color: 0x2b2f35,
    desc: 'The widest chairlift: eight abreast under a weather bubble.',
  },
  gondola6: {
    name: '6-person gondola', windMax: 70, icon: '▢', kind: 'aerial', model: 'cabin6', enclosed: true, pylons: ['mgd', 'y', 'twin', 'tube', 'lattice', 'portal'],
    maxSpan: 500, maxTowerH: 60,
    speed: 5, interval: 9, seats: 6, maxLen: 5000,
    baseCost: 190000, perM: 100, towerCost: 12000, opBase: 4500, opPerM: 2, cold: 0,
    gauge: 5.5, towerGap: 200, towerH: 20, hang: 4.2, maxClear: 85, sag: 0.025, comfort: 2, station: 0x3c8d5a, color: 0x2e9e5b,
    desc: 'Compact enclosed cabins. A cheaper gondola for medium-length lifts.',
  },
  gondola: {
    name: '8-person gondola', windMax: 75, icon: '▣', kind: 'aerial', model: 'gondola', enclosed: true, pylons: ['mgd', 'y', 'twin', 'tube', 'lattice', 'portal'],
    maxSpan: 600, maxTowerH: 65,
    speed: 6, interval: 10, seats: 8, maxLen: 6000,
    baseCost: 250000, perM: 120, towerCost: 15000, opBase: 6000, opPerM: 2.5, cold: 0,
    gauge: 6, towerGap: 220, towerH: 22, hang: 4.45, maxClear: 90, sag: 0.025, comfort: 3, station: 0xb83a32, color: 0xc0392b,
    desc: 'Enclosed cabins for long lifts from the valley. Warm and comfortable.',
  },
  gondola10: {
    name: '10-person gondola', windMax: 80, icon: '▤', kind: 'aerial', model: 'cabin10', enclosed: true, pylons: ['mgd', 'y', 'twin', 'tube', 'lattice', 'portal'],
    maxSpan: 650, maxTowerH: 70,
    speed: 6, interval: 10, seats: 10, maxLen: 6500,
    baseCost: 330000, perM: 140, towerCost: 18000, opBase: 7000, opPerM: 2.8, cold: 0,
    gauge: 6.8, towerGap: 230, towerH: 24, hang: 4.7, maxClear: 95, sag: 0.025, comfort: 4, station: 0x24476b, color: 0xf0f0f0,
    desc: 'Big panoramic cabins with lots of glass. High capacity on long lines.',
  },
  funitel: {
    name: 'Funitel', windMax: 110, icon: '⧈', kind: 'aerial', model: 'funitel', enclosed: true, big: true, ropes: [-3.1, 3.1], pylons: ['funitelJasna', 'funitel', 'funitelQuad', 'funitelLattice', 'funitelBox'],
    maxSpan: 900, maxTowerH: 80,
    speed: 7, interval: 18, seats: 24, maxLen: 4500,
    baseCost: 900000, perM: 260, towerCost: 60000, opBase: 12000, opPerM: 4, cold: 0,
    gauge: 9, towerGap: 380, towerH: 30, stationH: 13.5, hang: 4.0, maxClear: 120, sag: 0.02, comfort: 5, station: 0x5b2d82, color: 0xffc81e,
    desc: 'Each cabin hangs between its two ropes, its arms reaching out to grip both: very stable in wind, fast, and 24 people per cabin.',
  },
  // A two-rope (2S) gondola, after the Nebelhornbahn (Leitner, 2021) and the Kreuzeckbahn (Doppelmayr, 2002): each cabin's
  // carriage rolls on one track rope with the haul rope under it. Stations and grips work as a 3S's.
  gondola2s: {
    name: '2S gondola', windMax: 95, icon: '∥', kind: 'aerial', model: 'cabin2s', enclosed: true, big: true, pylons: ['lattice', 'portal'],
    ropes: [0, 0], ropeY: [0, -1.3], haulRope: 1, saddles: true,
    maxSpan: 1500, maxTowerH: 100,
    speed: 7, interval: 27, seats: 15, maxLen: 6000,
    baseCost: 800000, perM: 230, towerCost: 120000, opBase: 10000, opPerM: 3.5, cold: 0,
    gauge: 8, towerGap: 600, towerH: 36, stationH: 22, hang: 5.9, maxClear: Infinity, sag: 0.02, comfort: 4, station: 0x5a636e, color: 0xf2c316,
    desc: 'One track rope per direction carries the cabins and a haul rope pulls them: long spans and steady in wind, 15 people per cabin.',
  },
  gondola3s: {
    name: '3S tricable gondola', windMax: 120, icon: '⫴', kind: 'aerial', model: 'cabin3s', enclosed: true, big: true, pylons: ['lattice', 'y', 'portal'],
    // per track: two track ropes the carriage rolls on, the haul rope centred between them and lower,
    // clamped by the grip. On the pylons the track ropes lie in saddles, the haul rope runs on sheaves.
    ropes: [-1.2, 0, 1.2], ropeY: [0, -1.3, 0], haulRope: 1, saddles: true,
    maxSpan: 3000, maxTowerH: 150,
    speed: 7.5, interval: 24, seats: 32, maxLen: 8000,
    baseCost: 1500000, perM: 320, towerCost: 220000, opBase: 15000, opPerM: 4.5, cold: 0,
    gauge: 11, towerGap: 1200, towerH: 48, hang: 5.9, maxClear: Infinity, sag: 0.012, comfort: 6, station: 0x1f2f3f, color: 0xd8202a,
    desc: 'Two track ropes per direction carry the cabins, a haul rope pulls them: kilometre-long spans with only a few huge pylons, 32 people per cabin.',
  },
  tram: {
    name: 'Aerial tramway', windMax: 90, icon: '⛫', kind: 'tram', model: 'tram', enclosed: true, ropes: [-1, 0, 1], ropeY: [0, -2, 0], haulRope: 1, saddles: true, pylons: ['lattice', 'portal'],
    maxSpan: 3000, maxTowerH: 120,
    speed: 10, seats: 80, dwell: 90, maxLen: 5000,
    baseCost: 600000, perM: 250, towerCost: 90000, opBase: 9000, opPerM: 3, cold: 0,
    gauge: 10, towerGap: 1400, towerH: 36, hang: 7.7, maxClear: Infinity, sag: 0.035, comfort: 5, station: 0x9a2f2f, color: 0xb3221d,
    cabinHW: 2.1, floorDepth: 8.1, capHint: 400,
    desc: 'Two big cabins shuttle back and forth, each riding on two track ropes and pulled by a haul rope, with spans over cliffs and very few towers. Low capacity, but the views are spectacular.',
  },
  // After the Titlis Rotair: a tramway whose round cabins turn right round once on every trip (as the cabins of 2014 do;
  // the first ones, of 1992, turned only their floor). Stations, ropes and sizes are the tramway's.
  tramRound: {
    name: 'Rotating cable car', windMax: 90, icon: '◎', kind: 'tram', model: 'tram', rotates: true, enclosed: true, ropes: [-1, 0, 1], ropeY: [0, -2, 0], haulRope: 1, saddles: true, pylons: ['lattice', 'portal'],
    maxSpan: 3000, maxTowerH: 120,
    speed: 10, seats: 80, dwell: 90, maxLen: 5000,
    baseCost: 900000, perM: 260, towerCost: 90000, opBase: 11000, opPerM: 3.2, cold: 0,
    gauge: 10, towerGap: 1400, towerH: 36, hang: 7.7, maxClear: Infinity, sag: 0.035, comfort: 7, station: 0x1f4f9a, color: 0x1f5fb4,
    cabinHW: 2.1, floorDepth: 8.1, capHint: 400,
    desc: 'Like the Titlis Rotair: two big round cabins that turn right round once on the way, so everyone sees the whole view.',
  },
  // A group jig-back (Gruppenpendelbahn), after the Ankogelbahn: on each track a group of 2 or 3 small
  // cabins close together, clamped to the haul rope, shuttling back and forth like a tramway. Bicable
  // (2S): one track rope per track, the haul rope just below it. `seats` is per cabin here.
  tramGroup: {
    name: 'Group tramway', windMax: 80, icon: '⧉', kind: 'tram', model: 'tramGroup', enclosed: true, group: [2, 3], groupGap: 9.5,
    ropes: [0, 0], ropeY: [0, -1.3], haulRope: 1, saddles: true, pylons: ['lattice', 'portal'],
    maxSpan: 2000, maxTowerH: 90,
    speed: 10, seats: 28, dwell: 70, maxLen: 4000,
    baseCost: 380000, perM: 170, towerCost: 55000, opBase: 6000, opPerM: 2.2, cabinCost: 60000, cold: 0,
    gauge: 6, towerGap: 900, towerH: 28, stationH: 26, hang: 5.9, maxClear: Infinity, sag: 0.03, comfort: 4, station: 0x2d5f8a, color: 0x1f6fb2,
    cabinHW: 1.15, floorDepth: 5.95, capHint: 800,
    desc: 'Like the Ankogelbahn: on each track a group of 2 or 3 smaller cabins (28 people each) runs close together and shuttles back and forth like a tramway, riding on one track rope with the haul rope under it. Cheaper than a big tramway, twice its capacity, and still with long spans over cliffs.',
  },
  // A single cabin on one track, after the tramway up Lomnický štít (Von Roll, 1989): up, a stop, and back down. A bar of its
  // hanger passes on either side of the ropes, so no pylon could hold them: the whole line is one free span.
  // The haul rope is a loop: both its strands run between the track ropes.
  tramSingle: {
    name: 'Single-cabin tramway', windMax: 70, icon: '▣', kind: 'tram', model: 'tramL', enclosed: true, single: true,
    ropes: [-1, -0.25, 0.25, 1], ropeY: [0, -2, -2, 0], haulRope: 1, saddles: true, pylons: [],
    maxSpan: 3000, maxTowerH: 40,
    speed: 8, seats: 15, dwell: 90, maxLen: 3000,
    baseCost: 320000, perM: 170, towerCost: 0, opBase: 5000, opPerM: 2, cold: 0,
    gauge: 0, towerGap: 3000, towerH: 24, stationH: 24, hang: 6.4, maxClear: Infinity, sag: 0.035, comfort: 5, station: 0x9a2f2f, color: 0xb3221d,
    cabinHW: 1.1, floorDepth: 6.05, capHint: 90,
    desc: 'Like the one up Lomnický štít: one small cabin for 15 goes up, waits and comes back down. No pylons at all, so it needs a line where the cabin can cross in one free span: over a valley or up to a steep peak. Very few people per hour, but cheap for a summit.',
  },
};
const LIFT_ALIASES = { chair: 'chair4' };   // saves from before the lift overhaul
const PYLON_ALIASES = { tbar: { lattice: 'tbarSlimMast' } };   // pylon styles a lift type no longer offers, in old saves
const POMA_RISE = 3;                         // a Poma's return rope runs this much higher on its pylons
// a Poma pylon's wheels: radius, half the spacing along the rope, and how far each one deflects it
const POMA_WHEEL = { R: 0.85, d: 1.15, e: 0.3, row: 1.9, most: 4 };      // (row: from one to the next of several on the same side; most: that many)
const POMA_POLE = 1.7;                       // from a platter's clamp to the bottom of its spring housing (before the CS scale)
const TWIN_BOX = 1.8;                          // how far a two-rope T-bar's spring box hangs under the ropes (m, life size)
const TWIN_POLE = 3.75;                        // its rigid pole, and a T-bar's:
const TBAR_POLE = 2.8;                         // a T-bar's rigid pole above its crossbar, below the cable
const POMA_PERCH = 9.7;                      // from the clamp to the platter while nobody pulls on it
const POMA_STATION_H = 11;                   // rope height at a Poma station: the reeled-in platters just clear the snow
// the drive station with a magazine (Lifts._pomaDrive), in metres up the line from its node: the rear mast and, at the front end of
// the beam, the wheel over the uphill rope; the radius of its two upright wheels; how much the beam falls to the front, by type
const POMA_DRIVE = { back: 1.9, front: 12.9, R: 1.7, fall: { tatra: 1.8, steep: 4, dual: 4 }, big: { tatra: 1.8, steep: 1.3 }, back_wheel: { tatra: 1.6, steep: 1.9 } };
const POMA_RELAX = 35;                       // near a station the rope may come down to it
const TBAR_BACK = { kupfer: 6, doppel: 6, mast: 6, beam: 7.4, diesel: 6, frame: 17 };       // T-bar stations with their own sheave trains: how far behind these the bullwheel stands (m)
const CS = 2.5;                             // carriers drawn 2.5x real size so they read at map scale
const MAX_BEND = 4.5;                       // max rope deflection per sheave, degrees (inspection rule)
const SPAN_PER_WHEEL = 40;
// A jig-back's cabins weigh on their ropes: a full cabin at u along a free span sags it a further LOAD_SAG
// of the span's own sag (times 4u(1-u)), the haul rope (clamped to the carriage) with it. On the pylons
// the haul rope's spring-mounted sheaves give: up to SHEAVE_PRESS m under a carriage rolling over them,
// and at the ends of the train SHEAVE_KINK times the extra angle the rope leaves at towards a loaded span.
// Carriers swing along the line like pendulums from their grips (or a funitel's / tramway's joint) when
// their horizontal speed changes: where the rope changes slope over a pylon, and as a tramway's cabins
// brake and start. SWING_ZETA: damping; SWING_EXAG: drawn bigger than life, like the carriers.
const SWING_ZETA = 0.1, SWING_EXAG = 1.6, SWING_MAX = 0.35;
const EMPTY_ROPE = 0.4, TENSION_RISE = 1.4;   // an empty rope's weight per metre against a loaded one's; the tension peak a rope must stay on its wheels at
const LOAD_SAG = 0.4, SHEAVE_PRESS = 0.3, SHEAVE_KINK = 6;   // (exaggerated like the carriers, which are drawn CS times real size)                  // each sheave carries at most this much of the spans either side (m): the rope and carriers hanging there
const WHEEL_R = 0.3 * CS, WHEEL_SP = WHEEL_R * 2.2;
const SPLIT_PYLONS = ['splitMast', 'splitArch', 'splitOld'];      // the pylon styles for a split lift's way up; the first is the default
// a Poma's floating bullwheel: its frame over the rope, the small pulley (r) in front of the wheel's rim, the one on the mast's head (R), over and behind the head
// (hoop, drop: how far outside the rim and under it its guide hoop hangs)
const PULL = { up: 0.7, front: 1.6, r: 0.42, R: 0.75, over: 0.95, back: 0.2, hoop: 1.7, drop: 4 }, BLOCK_LIFT = 0.5;      // BLOCK_LIFT: how far a full rope lifts the concrete block, m
const PORTAL_WHEEL = 0.32;      // the small rollers of a T-bar's box portal
// A lift type can draw its carriers at another scale (none does now: all are CS times real size).
const CAR_SCALE = {};
const carScale = (model) => CAR_SCALE[model] || CS;
const mod = (x, m) => ((x % m) + m) % m;
// A funitel cabin hangs between its two ropes. Drawn at CS times real size the pair is spread to match:
// the real 3.2 m gauge (±1.6 m around a 1.3x-scale cabin) times CS / 1.3, about ±3.1 m.
const T_FUNI_RX = 3.1;
// the upright wheels that lead a funitel's ropes down in its stations: their radius, how far beside the line's ropes, and how far under them, they stand
const FUNI_WHEEL = { R: 4.5, out: 0.7, dip: 0.5 };
// the trains of four rollers that bend a chairlift's or gondola's rope down in its stations: their radius, how far apart, and over what length (±) they bend it
const PORTAL_AT = 24;       // a split lift's two portals: this far from the end stations (units)
const ROLLERS = { r: 0.5, gap: 1.15, half: 1.725 };
// how many spokes (or other marks) each kind of turning wheel shows, see Lifts.spinGeo
const SPOKES = { yellow8: 8, sheave: 3, groove: 3, grooveS: 3, spoked: 6, bull: 6, bully: 6, flat: 12, black: 12, yellow: 12, eight: 8, disc: 8, bowl: 8, dish: 8, tyre: 4, wide: 12, stud: 16 };
// a bend's flat wheels, how far past them its upright ones are, and how high over the rope their arms are
const POMA_BEND = { R: 1.5, guide: 1.65, arm: 0.9 };
// The curve pylons a bent Poma line can have (l.opt.bend, one kind for the whole line), all after photos; the first is the
// default. key: what they're made of or painted with; draw: with the tools of Lifts.bendPylon.
const BENDS = {
  // (rope: what a style changes about how one rope goes round; half: it goes straight that far each way from the middle first, so it has two wheels)
  twin: { name: 'Two tall masts, three wheels', key: 'galv', desc: 'After a modern platter lift: two thick masts with ladders, tied at the top. One rope turns on a wheel at each mast head, the other on one wheel hung low between them, with railed platforms and a stair.',
    rope: (ret) => (ret ? { half: 3.2 } : {}),
    draw(B) {
      const { far, near, arm } = B, two = far.half ? far : near, one = far.half ? near : far, H = two.half, flat = Math.abs(far.y - near.y) < 0.1;
      const top = Math.max(far.y, near.y) + arm + (flat ? 2.6 : 1.4), u = two.w + 0.6 * Math.sign(two.w - two.x0);      // (the masts stand past the pair's hubs, clear of the hangers)
      // a mast by each of the pair of wheels, their heads tied; one leans
      const y0 = B.foot(u, -H - 1.6, 2.4), base = [u, y0 - 0.1, -H - 1.6], head = [u, top + 0.2, -H], along = (t) => base.map((v, j) => v + (head[j] - v) * t);
      B.rod(base, head, 0.56, undefined, 0.34); B.climb(along(0.16), along(0.84), -0.75);
      const y1 = B.mast(u, H, [[top + 0.2, 0.42]], 2.4); B.ladder(u, H, 0.42, y1 + 2.9, top - 2.8, 1);
      B.bar([u, top, -H], [u, top, H], 0.4, 0.46); B.slab([u, top + 0.27, 0.8 - H], [u, top + 0.27, H - 0.8], 0.7, 0.06, 'grate');
      for (const z of [-H, H]) {
        B.bar([u, top, z], [two.w, top, z], 0.34, 0.4); B.bar([two.w, two.y + arm, z], [two.w, top, z], 0.34, 0.34);
        B.wheel(two, { z, kind: 'eight' }); B.deck(Math.min(u, two.w) - 0.7, Math.max(u, two.w) + 0.7, z - 0.8, z + 0.8, top + 0.3, 'abcd');
      }
      // the other wheel hangs low in the middle, from a boom off the tie, under a deck between the ropes
      const yd = one.y + arm + (flat ? 0.55 : 0.8), side = u < 0 ? -1 : 1;
      B.bar([u, top, 0], [one.w, top, 0], 0.36, 0.42); B.bar([one.w, one.y + arm, 0], [one.w, top, 0], 0.32, 0.32); B.wheel(one, { kind: 'eight' });
      B.deck(Math.max(-2.4, two.x0 < 0 ? two.x0 + 1.7 : -2.4), Math.min(2.4, two.x0 > 0 ? two.x0 - 1.7 : 2.4), -1.35, 1.35, yd, 'abcd'); B.bar([0, yd, 0], [0, top, 0], 0.3, 0.3);      // (the pair's hangers pass beside it)
      const [mu, my, mz] = along((yd - base[1]) / (head[1] - base[1]));
      if (flat || two === near) for (const [z, a] of [[-1.2, [mu, my, mz]], [1.2, [u, yd, H]]]) B.bar(a, [side * Math.min(2, Math.abs(u)), yd - 0.15, z], 0.3, 0.36);   // (never under the pair's rope)
      B.slab([1, yd, 1.35], [1, top + 0.25, 0.3], 0.7, 0.06, 'grate');                             // the stair up
      for (const x of [0.66, 1.34]) B.tube([x, yd + 1, 1.35], [x, top + 1.2, 0.3], 0.035);
    } },
  swan: { name: 'Bent mast, two wheels (Tatrapoma)', key: 'galv', desc: 'After a Slovak platter lift: a thick mast that bends over the wheels, a shorter bent one behind, platforms with a ladder between them and orange crash mats.',
    draw(B) {
      const { far, near, arm } = B, flat = Math.abs(far.y - near.y) < 0.1, top = Math.max(far.y, near.y) + arm + (flat ? 3 : 1.3), up = far.ret ? near : far;
      const uM = far.w + far.R + 1.2, yK = top - 3.6, knee = [uM - 0.25, yK, 0], y0 = B.foot(uM, 0, 2.6);
      B.rod([uM, y0 - 0.1, 0], knee, 0.62, undefined, 0.52); B.rod(knee, [far.w + 0.1, top, 0], 0.52, undefined, 0.38); B.ring(knee[0], yK, 0, 0.6, 0.3);
      B.climb([uM, y0 + 2.8, 0], knee, -0.85); B.climb(knee, [far.w + 0.4, top + 0.5, 0], -0.75);
      B.box(1.45, 2.6, 1.45, uM, y0 + 1.35, 0, 'orange');
      B.bar([far.w + 0.4, top, 0], [near.w - 0.3, top, 0], 0.4, 0.5);                              // the head, out over both wheels
      for (const r of [far, near]) { B.box(0.34, top - r.y - arm, 0.34, r.w, (top + r.y + arm) / 2, 0); B.wheel(r, { kind: 'eight' }); }
      B.deck(near.w - 1.1, far.w + 0.9, -0.8, 0.8, top + 0.3, 'abcd');
      const um = (near.x0 + far.x0) / 2 + 0.6, yp = up.y + arm + (flat ? 0.55 : 0.8), y2 = B.foot(um + 1.2, 2.8, 2), k2 = [um + 1.2, yp - 1.9, 2.8];
      B.rod([um + 1.2, y2 - 0.1, 2.8], k2, 0.44, undefined, 0.38); B.rod(k2, [um, yp - 0.2, 1.1], 0.38, undefined, 0.28); B.ring(k2[0], k2[1], 2.8, 0.45, 0.24);
      B.box(1.1, 2.6, 1.1, um + 1.2, y2 + 1.35, 2.8, 'orange');
      B.deck(um - 2, um + 1.8, -0.4, 1.7, yp, 'abcd'); B.bar([um - 1, yp, 0.5], [um - 1, top, 0.3], 0.18);
      B.climb([um, yp, 1.65], [um, top + 1.2, 0.85], 0.01);
    } },
  diablerets: { name: 'Slim mast, a wheel each side (Les Diablerets)', key: 'galv', desc: 'After the Vieille Case platter lift at Les Diablerets (1996-2016), which turned three times: one slim mast between the ropes, a braced bracket with a walkway out to each rope\'s wheel, at two heights, and its warning sign.',
    draw(B) {
      const { far, near, arm } = B, r = 0.3, um = Math.max(near.x0 + 2 * near.R + 0.6, 0.8), top = Math.max(far.y, near.y) + arm + 1.9;
      const y0 = B.mast(um, 0, [[top, r]], 1.6);
      B.ladder(um, 0, r, y0 + 2.9, top - 0.4); B.plate(um, y0 + 3.4, -(r + 0.07));
      B.box(0.1, 0.4, 0.1, um, top + 0.2, 0); B.box(0.62, 0.42, 0.08, um, top + 0.6, 0, 'pad');    // its number
      for (const w of [far, near]) {
        const y = w.y + arm, s = Math.sign(w.w - um), end = w.w + s * 0.2, knee = end - s * 0.5;
        for (const z of [-0.32, 0.32]) {                                                           // the braced bracket out to the wheel's hub
          B.bar([um, y, z], [end, y, z], 0.22, 0.12); B.bar([um, y + 1.15, z], [knee, y + 1.15, z], 0.16, 0.1);
          B.bar([um, y, z], [knee, y + 1.15, z], 0.09); B.bar([knee, y + 1.15, z], [end, y, z], 0.1);
        }
        for (const dy of [0, 1.15]) B.ring(um, y + dy, 0, r + 0.14, 0.16);                        // its clamps round the mast
        B.box(Math.abs(end - um) - 0.3, 0.06, 0.8, (um + end) / 2 + s * 0.15, y - 0.2, 0, 'grate');
        B.rail(um + s * 0.7, -0.4, knee, -0.4, y - 0.18, 1); B.wheel(w, { kind: 'eight' });
      }
    } },
  tube: { name: 'Single mast, tube arm', key: 'galv', desc: 'After a photo: one thick galvanised mast with a ladder. A tube arm on a brace carries one big flat wheel far out, a short bracket the other close to the mast. Railed platforms.',
    draw(B) {
      const { far, near } = B, u = 0.4, yA = far.y + B.arm, yN = near.y + B.arm, yJ = Math.min(near.y - 0.6, yA - 3.2), top = Math.max(yA + 2.4, yN + 1);
      const y0 = B.mast(u, 0, [[yJ, 0.46], [top, 0.36]], 2.6);
      B.pad(u, 0, 0.46); B.ladder(u, 0, 0.46, y0 + 2.9, top - 0.1);
      B.rod([u, yA, 0], [far.w + 0.25, yA, 0], 0.3);                                               // the arm, on two channels
      for (const du of [0.95, 1.07]) B.rod([u + du, yA, 0], [u + du + 0.08, yA, 0], 0.44);
      for (const z of [-0.2, 0.2]) B.bar([u + 0.3, yJ + 0.2, z], [u + 1.8, yA - 0.15, z], 0.3, 0.1);
      B.rod([2.35, yA + 0.2, 0], [2.35, yA + 3.4, 0], 0.11); for (const y of [0.45, 0.8]) B.ring(2.35, yA + y, 0, 0.17);   // the hoist post
      for (const x of [u - 0.75, u + 0.9, 2.5]) B.bar([x, yA - 0.32, x > u + 0.5 ? 0 : -0.3], [x, yA - 0.32, -1.5], 0.14, 0.12);
      B.deck(u - 1, 2.7, -1.5, -0.42, yA - 0.2, 'acd');
      B.deck(u + 0.5, u + 1.7, -0.65, 0.65, yJ - 1.3, 'abd'); B.bar([u + 0.4, yJ - 2.3, 0], [u + 1.6, yJ - 1.4, 0], 0.14);
      B.rod([u, yN - 0.45, 0], [u, yN + 0.45, 0], 0.58); B.bar([u, yN, 0], [near.w - 0.25, yN, 0], 0.4, 0.5);      // the near wheel's bracket
      B.wheel(far); B.wheel(near);
      const G = [0.45, 1.25, 2.1].map((a) => [Math.PI + a - 0.75, B.R + 0.34]);                    // the bent flat bar round the far wheel's outside
      for (let k = 0; k < 2; k++) B.flat(far, G[k], G[k + 1]);
      for (const [a, rho] of G) B.stay(far, a, rho, 0.05, 0.12);
      const p = B.guide(far), g = B.guide(near);
      for (const z of [-0.25, 0.25]) B.tube([p[0], p[1], z], [p[0], yA - 0.1, z], 0.04, 'dark');
      B.bar([u - 0.3, g[1], 0], [g[0], g[1], 0], 0.12);
    } },
  lattice: { name: 'Poma mast, lattice arm (Val Cenis)', key: 'dusk', desc: 'After the Fema and Mont-Cenis lifts at Val Cenis: a painted mast, slimmer above a collar, a triangular lattice arm to the far wheel, and over the wheels a curved guide with rollers that keeps the rope in.',
    draw(B) {
      const { far, near } = B, u = 0.4, yA = far.y + B.arm, yN = near.y + B.arm, yJ = Math.min(far.y, near.y) - 2.9, top = Math.max(yA + 2.7, yN + 1.6), tip = far.w - 0.6;
      const y0 = B.mast(u, 0, [[yJ, 0.5], [top, 0.36]], 2.6);
      B.rod([u, yJ - 0.1, 0], [u, yJ + 0.4, 0], 0.76, undefined, 0.4);
      B.pad(u, 0, 0.5); B.ladder(u, 0, 0.5, y0 + 2.9, top - 0.3);
      const chord = (x) => top - 0.3 + ((yA + 0.35 - top + 0.3) * (x - u)) / (tip - u), low = (x) => yA - 3.1 + (3.0 * (x - u - 0.3)) / 2;
      for (const z of [-0.32, 0.32]) {
        B.bar([u, yA, z], [far.w + 0.3, yA, z], 0.34, 0.14);                                       // the arm's double beam
        B.bar([u + 0.62, low(u + 0.62), z * 0.8], [u + 0.62, chord(u + 0.62), z * 0.8], 0.12);
        B.bar([u + 0.3, low(u + 0.3), z * 0.8], [u + 2.3, low(u + 2.3), z * 0.8], 0.2, 0.14);
        B.box(1.2, 0.62, 0.05, tip, yA + 0.05, z * 1.25);
      }
      B.bar([u, top - 0.3, 0], [tip, yA + 0.35, 0], 0.28, 0.3);
      for (const [a, b] of [[[u + 0.65, yA], [2.3, chord(2.3)]], [[2.35, yA], [2.35, chord(2.35)]], [[2.4, chord(2.4)], [3.5, yA]], [[u + 0.65, yA], [1.7, low(1.7)]], [[1.7, low(1.7)], [2.3, yA]]]) B.bar([...a, 0], [...b, 0], 0.13);
      for (const z of [-0.3, 0.3]) B.bar([u - 0.2, yN + 1.4, z], [near.w - 0.1, yN + 0.1, z * 0.8], 0.09, 0.3);
      B.bar([u, yN, 0], [near.w - 0.2, yN, 0], 0.3, 0.42);
      B.wheel(far); B.wheel(near); B.crescent(near, 1.15); B.crescent(far, 0.75);
    } },
  prop: { name: 'Mast with a prop (Valmeinier)', key: 'slate', desc: 'After the Combe lift at Valmeinier: a dark mast held by a slanted tube against the ropes\' pull, the near wheel on a heavy truss bracket, orange crash mats round both feet.',
    draw(B) {
      const { far, near } = B, u = 0.4, yA = far.y + B.arm, top = Math.max(yA + 2.5, near.y + 2.6), k = far.ret ? 1 : -1, f = u + k * 6, yP = 6;       // the prop stays under the platters
      const y0 = B.mast(u, 0, [[top, 0.42]], 2.6);
      for (const y of [yP + 0.3, near.y - 3.3, near.y - 0.4, yA + 1.8]) B.box(1.1, 0.14, 1.0, u, y, 0);                       // clamps round the mast
      B.box(1.2, 0.12, 0.8, u, top, 0); for (const x of [-0.4, 0.4]) B.rod([u + x, top, 0], [u + x, top + 0.5, 0], 0.07, 'exit');
      B.ladder(u, 0, 0.42, y0 + 2.9, top - 0.2, 1);
      for (const z of [-1, 1]) {
        const at = (x, y0, y1) => [x, y0 + ((y1 - y0) * (x - u)) / (far.w - u), z * (0.36 - (0.2 * (x - u)) / (far.w - u))];         // the light triangular arm to the far wheel
        B.bar(at(u, yA + 2, 0), at(far.w, 0, yA + 0.12), 0.2, 0.14); B.bar(at(u, yA, 0), at(far.w, 0, yA), 0.2, 0.14);
        for (const x of [1.9, 3.3]) B.bar(at(x, yA, yA), at(x, yA + 2, yA + 0.12), 0.11);
        B.bar(at(u + 0.3, yA, yA), at(1.9, yA + 2, yA + 0.12), 0.11);
        const L = (t) => [u - 0.3 + (near.w - u + 0.2) * t, near.y - 3.2 + 2.25 * t, z * 0.27];                                       // the near wheel's truss
        B.bar(L(0), L(1), 0.15, 0.12);
        for (const t of [0.3, 0.62]) B.bar(L(t), [L(t)[0], near.y - 0.8, z * 0.27], 0.11); B.bar(L(0.3), [L(0.62)[0], near.y - 0.8, z * 0.27], 0.1);
      }
      B.bar([u, near.y - 0.72, 0], [near.w - 0.3, near.y - 0.72, 0], 0.46, 0.62);
      B.wheel(far); B.wheel(near, { down: 0.6 });
      B.arc(near, -1.9, 1.9, B.R + 0.36, 0.4); for (const a of [-1.9, -0.6, 0.6, 1.9]) B.stay(near, a, B.R + 0.36, 0.4, 0.07);
      const yG = B.foot(f, 0, 1.7), P = (t) => [u + k * 0.35 + (f - u - k * 0.35) * t, yP + (yG - yP) * t, 0];
      B.box(0.8, 0.7, 0.7, u + k * 0.45, yP, 0); B.rod(P(0), P(1), 0.27);
      B.bar(P(0.64), P(0.98), 0.32, 1.5, 'orange');
      for (const x of [-0.66, 0.66]) B.box(0.3, 2.9, 1.5, u + x, y0 + 1.4, 0, 'orange'); B.box(1.2, 2.9, 0.3, u, y0 + 1.4, 0.62, 'orange');
      B.plate(u, y0 + 1.6, -0.5);
    } },
  double: { name: 'Two posts, wheel in a cage (Valmeinier)', key: 'slate', desc: 'After the outward bend of the Combe lift at Valmeinier: a short thick post with a tapered box arm carries the far wheel in its round cage, the tall mast behind it the near one.',
    draw(B) {
      const { far, near } = B, u = 0.4, zS = -0.6, zT = 0.8, yA = far.y + B.arm, yN = near.y + B.arm, top = Math.max(yA + 1.6, yN + 2.4);
      const y0 = B.mast(u, zT, [[top, 0.4]], 2), yS = B.mast(u, zS, [[yA + 0.5, 0.46]], 2);
      B.ladder(u, zS, 0.46, yS + 2.9, yA + 1.4); B.ladder(u, zT, 0.4, y0 + 2.9, top - 0.2, 1);
      for (const y of [4.5, Math.min(yA, yN) - 1.6]) B.box(0.5, 0.3, 1.4, u, y, 0.1);
      B.rod([u - 0.2, yA, zS], [far.w + 0.35, yA, 0], 0.6, undefined, 0.3, 4);                      // the tapered box arm
      for (const [a, b] of [[1.1, 1.9], [2.4, 3.2]]) B.rail(a, -0.62, b, -0.55, yA + 0.2, 1.2);
      B.wheel(far);
      B.arc(far, 0, 2 * Math.PI, B.R + 0.32, 0.38); B.arc(far, 1.7, 2 * Math.PI - 1.7, B.R + 0.32, -0.38);
      for (const a of [1.7, 2.4, Math.PI, 3.9, 2 * Math.PI - 1.7]) B.link(far, a, B.R + 0.32, 0.38, -0.38);
      for (const a of [0.5, 2.4, 3.9, 5.8]) B.stay(far, a, B.R + 0.3, 0.4, 0.09);
      for (const y of [0.05, 1.1]) B.bar([u, yN + y, zT], [near.w - 0.1, yN + y * 0.7, 0], 0.18, 0.16);   // the near wheel's truss arm, a hook-shaped frame over its rope
      B.bar([u - 0.4, yN + 0.1, 0.62], [near.w + 0.7, yN + 0.85, 0.2], 0.1); B.bar([near.w + 0.7, yN, 0.25], [near.w + 0.7, yN + 0.85, 0.25], 0.1);
      B.wheel(near);
      const hook = [[near.w, yN], [near.w, yN + 1.5], [near.x + 0.3, yN + 1.5], [near.x - 1, yN + 0.35], [near.x - 0.2, yN + 0.3]];
      for (let k = 0; k < 4; k++) B.bar([...hook[k], 0], [...hook[k + 1], 0], k > 2 ? 0.08 : 0.2);
      B.rail(near.w + 0.9, -0.3, near.w + 0.1, -0.45, yN + 0.1, 1.2);
      for (const y of [0.3, 1.6]) B.bar([u, top - y, zT], [-2.3, top - 0.75, 0.5], 0.15);            // the light bracket at the top
      B.plate(u + 0.8, 5.4, zT - 0.45); B.plate(u, yS + 1.9, zS - 0.52, false); B.box(0.3, 2.3, 0.3, u - 0.55, yS + 1.3, zS - 0.2, 'marker');
    } },
  gate: { name: 'Two-mast gate (Montagner)', key: 'galv', desc: 'After a Montagner lift: two galvanised masts with ladders under a box beam, a sloping gangway up to it, each rope\'s spoked wheel on its own mast, bent guide rods beside them.',
    draw(B) {
      const { far, near } = B, u = 0.4, v = far.w + B.R + 0.75, yA = far.y + B.arm, yN = near.y + B.arm, top = Math.max(yA, yN) + 1.6;
      for (const x of [u, v]) { const y0 = B.mast(x, 0, [[top, 0.34]], 2.2); B.pad(x, 0, 0.34); B.ladder(x, 0, 0.34, y0 + 2.9, top + 0.8); }
      B.rod([u, top - 2.8, 0], [u, top - 0.4, 0], 0.46); for (const y of [2.8, 1.6, 0.4]) B.ring(u, top - y, 0, 0.54, 0.14);
      B.bar([u - 0.5, top + 0.2, 0], [v + 0.45, top + 0.2, 0], 0.42, 0.5);
      for (const [x, w, y] of [[u, near.w, yN], [v, far.w, yA]]) {                                  // a bracket of two channels to each wheel
        for (const z of [-0.26, 0.26]) B.bar([x, y, z], [w + Math.sign(w - x) * 0.3, y, z], 0.34, 0.12);
        B.ring(x, y, 0, 0.5, 0.6); B.rail(x + Math.sign(w - x) * 0.7, -0.35, w, -0.35, y + 0.15, 1.2);
      }
      const a = [u + 0.3, top - 2.7], b = [4.8, top + 0.1], at = (t, h) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h * (1 - 0.5 * t)];     // the gangway up to the beam
      for (const z of [-0.45, 0.45]) {
        B.bar([...at(0, 0), z], [...at(1, 0), z], 0.12); B.bar([...at(0, 0.8), z], [...at(0.94, 0.8), z], 0.1);
        for (let t = 0; t < 0.95; t += 0.18) B.bar([...at(t, 0), z], [...at(t, 0.8), z], 0.07);
      }
      B.bar([...at(0.05, 0.05), 0], [...at(1, 0.05), 0], 0.05, 0.85, 'grate');
      for (const y of [top - 0.35, Math.max(top - 1.7, yN + 0.75)]) for (const z of [-0.3, 0.3]) { B.bar([u, y, z], [-2.4, y - 0.05, z * 0.4], 0.12); B.bar([u, y - 0.75, z], [-2.2, y - 0.1, z * 0.4], 0.1); }
      B.wheel(far); B.wheel(near);
      for (const r of [far, near]) { B.arc(r, -1.7, 1.7, B.R + 0.3, 0.34, 0.05, 'dark'); for (const t of [-1.7, 0, 1.7]) B.stay(r, t, B.R + 0.3, 0.34, 0.07); }
      const g = B.guide(near); B.bar([u - 0.3, g[1], 0], [g[0], g[1], 0], 0.1);
      const p = B.guide(far), yh = yA + 0.2; B.tube([p[0], p[1], 0], [p[0], yh + 0.9, 0], 0.045, 'dark'); B.bar([p[0], yh + 0.85, 0], [far.w, yA + 0.1, 0], 0.1);
    } },
  trestle: { name: 'White trestle (Doppelmayr)', key: 'shell', desc: 'After the bend of a Doppelmayr T-bar lift: white columns on raking legs, thick slanting beams between them, and big disc wheels with holes under white railings.',
    draw(B) {
      const { far, near } = B, u = 0.5, v = far.w + B.R + 0.6, yA = far.y + B.arm, yN = near.y + B.arm, tU = Math.max(yN + 0.7, yA + 2.7), tV = yA + 0.7;
      for (const [x, t, z] of [[u, tU, 3.6], [v, tV, 3.2]]) {
        const y0 = B.mast(x, 0, [[t, 0.32]], 2.2); B.pad(x, 0, 0.32); B.ladder(x, 0, 0.32, y0 + 2.9, t);
        const yl = B.foot(x, z, 1.4); B.rod([x, yl - 0.1, z], [x, t * 0.72, 0.1], 0.22);            // its raking leg
      }
      B.rod([u, tU - 0.35, 0], [v, tV - 0.35, 0], 0.3); B.rod([u, tU - 1.9, 0], [v, yA - 0.35, 0], 0.18);
      if (far.ret) { B.rod([u, 4.4, 0], [v, 4, 0], 0.27); B.rod([v, 3.4, 0], [u + 0.6, B.floor(u + 0.6, 0) + 0.4, 0], 0.18); }     // (no riders under the return rope, only platters passing above)
      for (const [x, r, y] of [[u, near, yN], [v, far, yA]]) {
        B.bar([x, y, 0], [r.w + Math.sign(r.w - x) * 0.3, y, 0], 0.36, 0.42); B.wheel(r, { kind: 'disc' });
        B.deck(r.w - 0.8, r.w + 0.8, -0.95, 0.95, y + 0.25); for (const z of [-0.9, 0.9]) B.rail(r.w - 0.75, z, r.w + 0.75, z, y + 0.28, 1.3);
        B.arc(r, -1.2, 1.2, B.R + 0.3, 0.34); for (const t of [-1.2, 0, 1.2]) B.stay(r, t, B.R + 0.3, 0.34, 0.07);
      }
    } },
};
// The arm from a T-bar's clamp on the rope down to its spring box, bent close, out on the side away from the loop
const TBAR_ARM = [[0, 0], [-0.08, 0.025], [-0.17, -0.03], [-0.2, -0.25], [-0.216, -0.48], [-0.06, -0.6], [0, -0.64]];
const BEND_PIN = 0.4;    // how far in from the rope a pinned wheel's solid rim stops: its pins reach the rest of the way
// The curve pylons of a bent T-bar. With ordinary clamps the bars of one rope would meet the other rope's wheel or the
// pylon on anything that turns both ropes side by side, so the default is a whirl: the riders' rope goes round one low wheel (radius up), the return rope
// crosses over it, goes round a wheel at the top, comes back down to a second one and leaves (radius R, z m either side of
// the middle along the line, high and mid above the ropes' height). Two masts, mast m
// across to the riders' side, hold the wheels; post: a point of one of them (k: the one up or down the line, y its height)
const BAR_BENDS = {
  whirl: { name: 'Whirl bend (Zwirbelkurve)', key: 'galv', desc: 'The riders\u2019 rope turns on one low wheel. The return rope crosses over it, climbs to a wheel at the top, comes back down to a second one and leaves above the riders, so no bar meets a wheel or the other rope. All three wheels lie flat: chunky guide wheels beside them bend the ropes to the slope. Two bent masts carry them, wide at the foot and narrowing: the tall one to the top wheel, the other to a walkway by the lower one.',
    up: 4.5, R: 4.5, z: 12, high: 15, mid: 8.5, mast: -10, spread: 9.5, over: 1,      // (spread: the masts' feet, m up and down the line; wide enough that the riders' wheel passes between them when it stands on their side)
    top(T) { return T.towerH + this.high + this.over; },
    free(e) { return e > 0 ? Math.max(49, 15 + 2.2 * this.high) : Math.max(34, 15 + 2.2 * this.mid); },      // no pylon nearer: the return rope needs room to come down
    tip(T, k) { return k < 0 ? this.top(T) : T.towerH + this.mid + this.over + 1.5; },      // the downhill mast carries the top wheel, the uphill one stops by the lower
    // a bent mast: its foot stands well out from the track, it rises nearly upright to a knee two thirds of the way up and there leans in to the wheels
    post(T, k, y) {
      const tip = this.tip(T, k), at = Math.min(y, tip), knee = 0.65 * tip, x = this.mast;
      return [at < knee ? x - 3.6 + (0.2 * at) / knee : x - 3.4 + (3 * (at - knee)) / (tip - knee), at, k * (this.spread - (2.5 * at) / this.top(T))];
    },
    draw(B) {
      const { far, near, m, T } = B, up = far.ret ? near : far, post = (k, y) => { const p = this.post(T, k, y); return [B.i * p[0], p[1], p[2]]; };
      for (const k of [-1, 1]) {
        const tip = this.tip(T, k), x0 = post(k, 0)[0], y0 = B.foot(x0, k * this.spread, 3.6), yk = Math.max(y0 + 6, 0.65 * tip), foot = [x0, y0 - 0.1, k * this.spread];
        B.rod(foot, post(k, yk), 1.4, undefined, 1.05); B.rod(post(k, yk - 0.4), post(k, tip), 1.06, undefined, 0.6);      // wide at the foot, narrowing
        const knee = post(k, yk), u = 5 / (yk - foot[1]);
        B.rod(foot, foot.map((v, j) => v + (knee[j] - v) * u), 1.66, 'orange', 1.6);                                      // padding round the foot, on the mast's own axis
        const side = (y, r) => { const p = post(k, y); return [p[0] - B.i * (r + 0.25), p[1], p[2]]; };                        // the ladder, on the side away from the wheels
        B.climb(side(y0 + 5, 1.4), side(yk, 1.05), 0); B.climb(side(yk, 1.05), side(tip - 0.3, 0.6), 0);
      }
      // the walkway between the two at the lower wheel's height, and a platform on top of the tall one
      const low = this.tip(T, 1), a = post(-1, low), b = post(1, low), top = this.top(T), c = post(-1, top), out = (p, d) => p[0] - B.i * d;
      B.bar(a, b, 0.5, 0.6); B.deck(Math.min(out(b, 1.6), out(b, 0.2)), Math.max(out(b, 1.6), out(b, 0.2)), a[2] + 0.6, b[2] - 0.6, low + 0.35, 'abcd');
      B.deck(c[0] - 1.4, c[0] + 1.4, c[2] - 1.6, c[2] + 1.6, top + 0.35, 'abcd');
      B.wheel(up, { kind: 'eight', up: 0.9, bar: false, thick: 1.8 });
      const n = Math.hypot(1, m), hub = [up.w, up.y + 0.9 / n, (-0.9 * m) / n];      // the wheel's arms lie in a plane over it, tilted like it, clear of its rim
      for (const k of [-1, 1]) B.bar(post(k, up.y + 0.9 + m * k * (this.spread - 1.2)), hub, 0.32, 0.4);
      // a lower platform over the riders' wheel, out from the masts
      const y1 = up.y + 1.7, m1 = post(-1, y1)[0] + B.i * 1.2, m2 = up.w - B.i * 1.6;
      B.deck(Math.min(m1, m2), Math.max(m1, m2), -2.6, 2.6, y1, 'abcd');
      for (const k of [-1, 1]) { B.bar(post(k, y1 - 0.2), [m1, y1 - 0.2, k * 2.4], 0.3, 0.36); B.bar(post(k, y1 + 2.6), [(m1 + m2) / 2, y1, k * 2.4], 0.2, 0.2); }      // carried from both masts, tied from above: the clamps pass under it
      // and the frame joining the top and middle wheels: two chords over their hubs, level until past the top wheel's rim, braced
      const r = up === far ? near : far, z1 = -this.z + r.R + 1, hubAt = (z, h, dy) => [r.w, r.y + h + m * z + 0.9 + dy, z];
      const chord = [[-this.z, this.high], [(z1 - this.z) / 2, this.high], [z1, this.high], ...[1, 2, 3, 4].map((k) => [z1 + ((this.z - z1) * k) / 4, this.high + ((this.mid - this.high) * k) / 4])];
      for (const dy of [0, 1.5]) for (const [a, b] of [[0, 2], [2, 6]]) B.bar(hubAt(...chord[a], dy), hubAt(...chord[b], dy), 0.28, 0.34);
      for (const [z, h] of chord) B.bar(hubAt(z, h, 0), hubAt(z, h, 1.5), 0.2, 0.2);
      // the stairway: from the top wheel down to the middle one, swinging out away from the masts, on uprights off the frame
      const at = (t, du = 0, dy = 0) => { const z = z1 + (this.z - z1) * t, p = hubAt(z, this.high + (this.mid - this.high) * t, dy); return [p[0] + B.i * 2 * t + du, p[1] + 0.2, p[2]]; };
      for (const du of [-1.1, 1.1]) {
        B.bar(at(0, du), at(1, du), 0.2, 0.55); B.tube(at(0, du, 1.3), at(1, du, 1.3), 0.06); B.tube(at(0, du, 2.5), at(1, du, 2.5), 0.08);
        for (let k = 0; k <= 6; k++) B.tube(at(k / 6, du), at(k / 6, du, 2.5), 0.08);
      }
      for (let t = 0.03; t < 1; t += 0.065) { const p = at(t); B.box(2.2, 0.1, 0.62, p[0], p[1] + 0.1, p[2], 'grate'); }
      for (const t of [0.35, 0.7, 1]) { const p = hubAt(z1 + (this.z - z1) * t, this.high + (this.mid - this.high) * t, 0); B.bar(p, at(t, -B.i * 1.1), 0.24, 0.24); }
      // the beam: up out of the tall mast and over to the top wheel, curving
      const top0 = hubAt(-this.z, this.high, 0), A = post(-1, top - 5), D = [top0[0], top0[1] - 0.9 + 2.2, top0[2]], C = [A[0], D[1] + 1.4, A[2]];
      const curve = (t) => A.map((v, j) => (1 - t) * (1 - t) * v + 2 * t * (1 - t) * C[j] + t * t * D[j]);
      for (let k = 0; k < 10; k++) B.bar(curve(k / 10), curve((k + 1.06) / 10), 1.1, 1.3 - 0.04 * k);
      B.rod([D[0], D[1] - 0.3, D[2]], [D[0], top0[1] - 0.7, D[2]], 0.55);
    } },
  // two flat wheels side by side turn both ropes the same way, so the inner rope's arms are on its wheel's side: that wheel carries the rope
  // on pins round its rim (pins), which lift as a hanger comes by; the bars have a cap over the clamp to push them up
  bowPortal: { name: 'Baco curve (Bachmann)', key: 'slate', desc: 'A galvanised portal on slanted legs with a big flat wheel for each rope and a curved white board fence beside the track. The outer rope\u2019s wheel is plain. The inner one carries its rope on pins round its rim, which lift as a hanger comes past and drop back, so the line can turn either way.',
    up: 4.5, R: 4.5, pins: true, either: true,      // (big: the two wheels nearly meet, as on the photo)
    draw(B) {
      const { far, near } = B, y = near.y + 1.45, uL = near.w - near.R - 1.7, uR = far.w + far.R + 0.6;
      for (const z of [-1.2, 1.2]) {                                                               // the deck: two channels, grating between them, railings with a gap for the ladder
        B.slab([uL - 0.4, y - 0.3, z], [uR + 0.4, y - 0.3, z], 0.75, 0.75);
        for (const [a, b] of [[uL + 0.2, uL + 4.6], [uL + 5.2, uR - 0.2]]) B.rail(a, z * 1.08, b, z * 1.08, y + 0.3, 1.3);
      }
      B.slab([uL, y + 0.2, 0], [uR, y + 0.2, 0], 2.3, 0.06, 'grate'); for (let u = uL + 1.5; u < uR; u += 2.4) B.slab([u, y, -1.2], [u, y, 1.2], 0.14, 0.4);
      for (const [u, out] of [[uL, -3.2], [uR, 3.2]]) {
        const ties = [], legs = [];
        for (const k of [-1, 1]) {
          const f = u === uL ? u - (k < 0 ? 1.6 : 6.5) : u + out, z = k * 2.8, y0 = B.foot(f, z, 1.8), a = [f, y0 - 0.1, z], b = [u, y - 0.1, k * 1.1];
          const at = (t, du = 0) => [a[0] + (b[0] - a[0]) * t + du, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          B.bar(a, b, 0.6, 0.75); ties.push(at(0.36)); legs.push(at); if (u === uL && k < 0) B.climb(at(0.2, -0.45), at(1.03, -0.45), 0);
          if (u === uL && k < 0) B.bar(at(0.02), at(0.18), 1.1, 1.1, 'orange');                       // the pad round a leg
        }
        B.bar(...ties, 0.3, 0.36); B.box(0.5, 0.5, 2.9, u, y + 0.1, 0);
        if (u !== uR) continue;                                     // the inner side's thick slanted brace, a lighter one under it, crossbars to the legs
        const g = [u + 8.5, B.foot(u + 8.5, 0, 2.2) - 0.1, 0], h = [u, y - 0.2, 0], on = (t) => g.map((v, j) => v + (h[j] - v) * t), mid = (t) => legs[0](t).map((v, j) => (v + legs[1](t)[j]) / 2);
        B.bar(g, h, 0.65, 0.75); B.bar([g[0] - 1.6, B.floor(g[0] - 1.6, 0) - 0.1, 0], mid(0.72), 0.24, 0.28);
        for (const t of [0.3, 0.52, 0.72]) { const m = mid(t), s = (m[1] - g[1]) / (h[1] - g[1]); B.bar(legs[0](t), legs[1](t), 0.28, 0.32); B.bar(m, on(s), 0.28, 0.32); }
      }
      B.wheel(near, { kind: 'wide', up: 1.3, bar: false }); B.wheel(far, { kind: 'wide', up: 1.3, bar: false, pins: true });      // (far: the inner rope's)
      B.plate(uL - 0.9, B.floor(uL - 0.9, -4.4) + 3.2, -4.1);
      B.fence();
    } },
  // the split lift's: only the riders' rope turns here, round one wheel. The return rope goes its own way, straight between the
  // stations (not built yet, so not offered in the game). Drawn after a photo from the TKE2 Ruvine
  split: { name: 'Split bend', key: 'galv', desc: 'The riders\u2019 rope turns on one big wheel inside the bend, held by a leaning lattice mast outside it; the empty rope goes straight from the top station to the bottom one.',
    up: 3.6, R: 3.6, split: true,
    draw(B) {
      const { far, near } = B, r = far.ret ? near : far, R = r.R, o = Math.sign(r.x0 - r.w);      // o: outward, from the wheel past the rope
      const yb = r.y + 1.45, x = (d) => r.w + o * d, head = x(R + 2.8), foot = x(R + 7.4), y0 = B.foot(foot, 0, 4) - 0.1;
      B.wheel(r, { kind: 'yellow8', up: 1.3, bar: false, thick: 1.8 });
      const ring = (k) => { const a = (k / 30) * 2 * Math.PI, z = Math.sin(a) * (R - 0.7); return [r.w + Math.cos(a) * (R - 0.7), r.y + B.m * z - 1.1, z]; };
      for (let k = 0; k < 30; k++) B.tube(ring(k), ring(k + 1), 0.13, 'edge');                      // the round guard under it
      for (const k of [3, 11, 18, 26]) B.tube(ring(k), [r.w, r.y - 1.1, 0], 0.07);
      B.tube([r.w, r.y - 1.1, 0], [r.w, r.y - 0.2, 0], 0.2);
      // four legs, tapering and leaning in over the track, with crossed braces on every face
      const at = (t, du, dz) => [foot + (head - foot) * t + du * (1.9 - 1.1 * t), y0 + (yb - 1.8 - y0) * t, dz * (1.9 - 1.1 * t)];
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], n = 5;
      corners.forEach(([du, dz], k) => {
        const [eu, ez] = corners[(k + 1) % 4];
        B.bar(at(0, du, dz), at(1, du, dz), 0.32, 0.32);
        for (let j = 0; j < n; j++) { const a = j / n, b = (j + 1) / n; B.bar(at(a, du, dz), at(b, eu, ez), 0.16, 0.16); B.bar(at(a, eu, ez), at(b, du, dz), 0.16, 0.16); B.bar(at(b, du, dz), at(b, eu, ez), 0.18, 0.18); }
      });
      B.bar(at(0.02, 0, 0), at(0.24, 0, 0), 2.7, 2.7, 'orange');                          // padding inside the legs
      B.climb(at(0.28, o * 1.3, 0), at(1, o * 1.3, 0), 0);
      // the head: a deep box beam from beyond the wheel's hub, over the rope, curving down into the mast
      const u0 = x(R - 0.2), u1 = head + o * 0.45, curve = [[r.w - o * R, yb], ...Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI / 2; return [u0 + (u1 - u0) * Math.sin(a), yb - 2.2 * (1 - Math.cos(a))]; })];
      curve.slice(1).forEach((q, k) => { const p = curve[k], e = k ? 0.3 : 0, L = Math.hypot(q[0] - p[0], q[1] - p[1]); B.bar([p[0], p[1], 0], [q[0] + ((q[0] - p[0]) * e) / L, q[1] + ((q[1] - p[1]) * e) / L, 0], 1.3, 1.1); });
      const hoop = [r.w - o * (R - 0.3), x(R + 0.2)];
      for (const h of [1.5, 2.4]) B.tube([hoop[0], yb + h, 0], [hoop[1], yb + h, 0], 0.07); for (const u of [...hoop, r.w + (o * R) / 2]) B.tube([u, yb + 0.6, 0], [u, yb + 2.4, 0], 0.06);
      // the walkway: a grating in two parts hung beside the mast, sloping down the line, clear of the riders' poles
      for (const [z0, z1, h0, h1] of [[1.1, 2.4, 0.7, 2.1], [2.6, 3.9, 2.4, 3.8]]) {
        const u = x(R + 2.2), p = [u, yb - h0, -z0], q = [u, yb - h1, -z1];
        B.slab(p, q, 1.3, 0.07, 'grate');
        for (const du of [-0.68, 0.68]) B.bar([u + du, p[1], p[2]], [u + du, q[1], q[2]], 0.14, 0.14);
        for (let t = 0; t <= 1.01; t += 0.2) { const y = p[1] + (q[1] - p[1]) * t + 0.08, z = p[2] + (q[2] - p[2]) * t; B.tube([u - 0.68, y, z], [u + 0.68, y, z], 0.05); }
        for (const v of [p, q]) B.tube(v, [head, yb - 0.5, -0.4], 0.05);
      }
      B.box(0.75, 0.45, 0.06, foot + (head - foot) * 0.85, y0 + (yb - y0) * 0.75, -0.95, 'shell');      // its number
    } },
  // no wheels: each rope bends gently over its own row of small ones, so the ordinary clamps get past, but only so far round
  rows: { name: 'Tilted rollers (banana curve)', key: 'galv', desc: 'Two slanted masts outside the turn and one long leaning one inside it hold a triangular frame. Under it the outer rope is turned by two separate banks of eight small wheels and the inner one by a row of ten; there are no wheels for the slope. They hold both ropes from below, and the pylon leans with the slope. For gentle bends only (in this game up to 15\u00b0), left or right with the cables as they are.',
    up: 24, R: 24, rows: { bank: 6.9, gap: 0.9, inner: 9 }, maxBend: 15, either: true,      // (rows: m along the line each curve takes, as long as its wheels; the outer rope has two, gap m either side of the middle)
    draw(B) {
      const { far, near, i, T, m } = B, y = near.y + 1.45, uL = near.x0 - 2.4, uR = far.x0 + 2.4;
      const { bank: len, gap, inner } = BAR_BENDS.rows.rows, Z = gap + len / 2;                      // Z: the outer banks' middles, m from the bend
      const W = 1.7, side = (u) => W + ((Z - W) * (uR - u)) / (uR - uL);               // the frame's half width at u: wide outside the turn, narrow inside
      const Y = (z) => y + m * z;                                          // the head lies in the ropes' slope
      for (const k of [-1, 1]) B.bar([uL, Y(k * Z), k * Z], [uR, Y(k * W), k * W], 0.4, 0.5, 'slate');      // two cross-beams over the ropes
      B.bar([uL, Y(-Z), -Z], [uL, Y(Z), Z], 0.3, 0.34, 'slate'); B.bar([uR, Y(-W), -W], [uR, Y(W), W], 0.3, 0.34, 'slate');
      const row = (n, mid) => Array.from({ length: n }, (_, k) => mid + 0.86 * (k - (n - 1) / 2));
      // the outer rope is turned by two banks of eight wheels, apart, the inner one by a row of ten
      for (const [r, off, lean, banks] of [[near, 0.3, 0.766, [row(8, -Z), row(8, Z)]], [far, -0.3, 0.34, [row(10, 0)]]]) for (const wheels of banks) {      // (off: their axles come from between the ropes, the bars' C-shaped arms pass outside them)
        const at = B.row(r.ret, wheels, lean).map((c) => [i * c[0] + off, c[1], c[2]]);
        at.forEach((p, k) => { B.tube([p[0] - off, p[1], p[2]], p, 0.06, 'steel'); if (k) B.bar(at[k - 1], p, 0.16, 0.22); });
        for (const p of [at[1], at[at.length - 2]]) {                                  // straight up, and along the frame's plane to its beam
          const w = side(p[0]), z = Math.max(-w, Math.min(w, p[2]));
          B.bar(p, [p[0], Y(p[2]), p[2]], 0.18, 0.18); if (z !== p[2]) B.bar([p[0], Y(p[2]), p[2]], [p[0], Y(z), z], 0.18, 0.18);
        }
        const [a, b] = [at[0], at[at.length - 1]];                                     // a grating beside each, to work from
        for (const f of [0.26, 0.74]) {                                                // long flat platforms beside the rollers, lying along them
          const on = (g) => [a[0] + (b[0] - a[0]) * g + 6.4 * off, a[1] + (b[1] - a[1]) * g + 0.2, a[2] + (b[2] - a[2]) * g], p = on(f - 0.22), q = on(f + 0.22);
          B.slab(p, q, 1.7, 0.07, 'grate');
          for (const dx of [-0.85, 0.85]) B.bar([p[0] + dx, p[1], p[2]], [q[0] + dx, q[1], q[2]], 0.12, 0.12, 'slate');      // its frame
          for (const c of [p, q]) {
            B.bar([c[0] - 0.85, c[1], c[2]], [c[0] + 0.85, c[1], c[2]], 0.12, 0.12, 'slate');
            B.tube([c[0] - 6.4 * off, c[1], c[2]], c, 0.06, 'steel');                                  // carried from the rollers' side
          }
        }
      }
      // the masts stand square to the slope, their feet m * height up the line from their heads
      const stand = (u, top, w) => { const z = top[2] + m * (top[1] - B.floor(u, top[2])), y0 = B.foot(u, z, w); return [u, y0 - 0.1, z]; };
      for (const k of [-1, 1]) {                                        // the two masts stand outside the turn, under the wide corners
        const top = [uL, Y(k * Z) + 0.2, k * Z], foot = stand(uL - 2.4, [uL, top[1], k * (Z + 0.5)], 1.8);
        B.rod(foot, top, 0.55, undefined, 0.4);
        const up = (t) => foot.map((a, n) => a + (top[n] - a) * t); if (k < 0) B.climb(up(0).map((a, n) => a - (n ? 0 : 0.7)), up(1.1).map((a, n) => a - (n ? 0 : 0.55)), -0.2);      // one ladder, on the left mast
        if (k < 0) { const at = up(2.7 / (top[1] - foot[1])); B.plate(uL - 2.9, at[1], at[2] - 0.8); }
      }
      B.rod(stand(uR + 5.5, [uR, y + 0.2, 0], 2.2), [uR, y + 0.2, 0], 0.65, undefined, 0.42);   // and the long leaning one inside, under the narrow end
    } },
};
// A two-rope T-bar's only one, after photos of the Hohstock. Its pair of ropes turns on edge (TWIN_ROLL), each rope on its own
// row of small wheels on the inside of the turn, so the bars hang on the outside and pass whichever way the line bends
const TWIN_ROLL = (80 * Math.PI) / 180;
const TWIN_BENDS = {
  twin: { name: 'Two-rope curve portal', key: 'galv', desc: 'A portal on two lattice legs, steadied by two struts outside the turn. Under its double beam each pair of ropes runs round a curved bank of small wheels, one rope above the other, with a walkway beside it. The bars hang on the outside of the wheels, so the line can turn left or right, up to 45°.',
    up: 14, R: 14, rows: { inner: 13.2 }, either: true,      // (inner: m along the line each bank takes)
    draw(B) {
      const { far, near, m, T } = B, uL = near.x0 - 4.8, uR = far.x0 + 5.2, yb = near.y + 2.7 + 1.1 * Math.abs(m), zs = [-1.1, 1.1];
      for (const z of zs) {                                                 // the double beam: two I sections, stiffened
        B.slab([uL - 1, yb + 0.5, z], [uR + 1, yb + 0.5, z], 0.12, 1);
        for (const y of [yb, yb + 1]) B.slab([uL - 1, y, z], [uR + 1, y, z], 0.55, 0.12);
        for (let u = uL + 1.5; u < uR; u += 2.9) B.box(0.1, 0.9, 0.5, u, yb + 0.5, z);
      }
      for (let u = uL + 0.4; u < uR; u += 4.1) B.slab([u, yb + 0.5, -1.1], [u, yb + 0.5, 1.1], 0.3, 0.6);
      B.tube([uL + 3.5, yb + 2.7, 1.1], [uR - 3.5, yb + 2.7, 1.1], 0.06); for (let k = 0; k < 4; k++) { const u = uL + 3.5 + ((uR - uL - 7) * k) / 3; B.tube([u, yb + 1, 1.1], [u, yb + 2.7, 1.1], 0.06); }      // a handrail
      // the legs: four angles each, crossed bracing on every face, splayed a little outside the turn and more inside it
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [u, out] of [[uL, -0.05], [uR, 0.2]]) {
        const uf = u + out * (yb - B.floor(u, 0)), y0 = B.foot(uf, 0, 4) - 0.1, half = (t) => 1.6 - 0.75 * t, k = Math.max(3, Math.round((yb - y0) / 2.6));
        const at = (t, du, dz) => [uf + (u - uf) * t + du * half(t), y0 + (yb - y0) * t, dz * half(t)];
        corners.forEach(([du, dz], c) => {
          const [eu, ez] = corners[(c + 1) % 4];
          B.bar(at(0, du, dz), at(1, du, dz), 0.26);
          for (let j = 0; j < k; j++) { const a = j / k, b = (j + 1) / k; B.bar(at(a, du, dz), at(b, eu, ez), 0.13); B.bar(at(a, eu, ez), at(b, du, dz), 0.13); }
          B.bar(at(1, du, dz), at(1, eu, ez), 0.3);
        });
      }
      for (const z of [-0.6, 0.6]) { const u = uL - 0.6 * (yb - B.floor(uL, 0)), y = B.foot(u, z, 1.3); B.rod([u, y - 0.1, z], [uL - 0.5, yb, z], 0.2); }      // the two struts
    },
    // the wheels beyond the middle of the turn (e: 1 up the line, -1 down it), with the ropes of the section there. Their beam can
    // tip in the middle, so the ropes also take up the change of slope over them
    bank(B, e) {
      const { near, far, m } = B, yb = near.y + 2.7 + 1.1 * Math.abs(m), at = [0, 1, 2, 3, 4].map((k) => e * 1.28 * (k + 0.5)), end = 6.6;
      for (const r of [near, far]) {
        const up = B.rise(r.ret), rows = [-1, 1].map((k) => B.row(r.ret, at, Math.sin(TWIN_ROLL), k * TWIN, up).map(([x, y, z]) => [B.i * x, y, z]));
        const on = (d, du, dy) => { const c = Math.min(d, end), z = e * d; return [r.x0 + (c * c) / (2 * r.R) + (d - c) * B.h + du, r.y + m * z + up * (c * c + 2 * c * (d - c)) + dy, z]; };      // d m from the middle, beside the rope (du: m further inside the turn)
        const [hi, lo] = rows[0][0][1] > rows[1][0][1] ? rows : [rows[1], rows[0]], over = (v, dy) => [v[0], v[1] + dy, v[2]];
        hi.forEach((v, k) => B.tube(over(lo[k], -0.12), over(v, 0.3), 0.08, 'dark'));                         // the axles, and the plates that hold them two and two
        for (let k = 0; k < 4; k += 2) { const mid = hi[k].map((v, n) => (v + hi[k + 1][n]) / 2); B.bar(over(hi[k], 0.3), over(hi[k + 1], 0.3), 0.16, 0.3, 'dark'); B.bar(over(mid, 0.35), on(Math.abs(mid[2]), 1.35, 0.75), 0.22, 0.3); }
        B.bar(on(0, 1.35, 0.8), on(6.3, 1.35, 0.8), 0.45, 0.6);                                               // the beam, one half of it
        if (e > 0) B.box(0.5, yb - r.y - 0.6, 2.6, r.x0 + 1.35, (yb + r.y + 0.8) / 2, 0);                     // hung from the double beam on a broad plate
        const cap = on(6.5, 1.35, 1.05), plate = on(6.5, 0.75, 0.2);                                         // the bracket at its end: an arm over the ropes and a plate down behind the last wheel
        B.bar(cap, on(6.5, 0.1, 1.05), 0.3, 0.2); B.box(0.5, 1.7, 0.1, ...plate);
        if (e > 0) for (const s of [-0.6, 0.6]) { const u = r.x0 + 1.9, y = r.y + 0.9; B.tube([u, y, s], [u, yb, s], 0.05); if (s > 0) for (let v = y + 0.3; v < yb; v += 0.55) B.tube([u, v, -s], [u, v, s], 0.05); }      // a ladder on the plate
        // the rail that keeps the loaded bars off the wheels: under the lower ones, drawn in at the end
        const rail = (d) => on(d, 0.02 + 0.5 * Math.max(0, d - 6.3) ** 2, -TWIN - 0.55);
        if (!r.ret) for (let d = 0; d < 7.4; d += 0.5) B.tube(rail(d), rail(d + 0.5), 0.07);
        if (!r.ret) for (const d of [1.7, 6]) { B.tube(rail(d), on(d, 1, -TWIN - 0.55), 0.06); B.tube(on(d, 1, -TWIN - 0.55), on(d, 1.35, 0.6), 0.07); }
        const walk = (d) => [on(6.2, 2.5, 0)[0], ...on(d, 0, 0.3).slice(1)];                                   // the walkway beside the beam, straight, with a railing
        for (const d of [0, 3.1]) {
          const p = walk(d), q = walk(d + 3.1), by = (v, du, dy = 0) => [v[0] + du, v[1] + dy, v[2]];
          B.slab(p, q, 1.1, 0.07, 'grate'); for (const du of [-0.55, 0.55]) B.bar(by(p, du), by(q, du), 0.12, 0.2);
          for (const h of [0.85, 1.7]) B.tube(by(p, 0.55, h), by(q, 0.55, h), 0.06); B.tube(by(q, 0.55), by(q, 0.55, 1.7), 0.06); if (!d && e > 0) B.tube(by(p, 0.55), by(p, 0.55, 1.7), 0.06);
        }
        for (const d of [0.1, 4.2]) B.bar(on(d, 1.35, 0.6), walk(d).map((v, n) => v + [0.5, -0.1, 0][n]), 0.2, 0.24);
      }
    } },
};
// grading can even a drag lift's track out while its average slope is below this part of what the lift may climb
const EVEN = 0.97;
const AUTO_LEAN = 20;                      // the most an automatic pylon leans (degrees)
const MAX_LEAN = 30, MAX_LINK_GAP = 45, MAX_LINKED = 4, Y_SPLAY = 22;
const SHEAVE_MODES = { auto: 'Automatic', support: 'Bottom (support)', hold: 'Top (hold-down)', both: 'Top and bottom' };
const SADDLE_MODES = { auto: 'Automatic (hold-down near the stations)', support: 'Saddles only', both: 'Saddles + haul rope hold-down' };
const LIFT_COLORS = [0xc0392b, 0xe67e22, 0xffc81e, 0x2e9e5b, 0x3d6fb6, 0x5b2d82, 0xf0f0f0, 0x9aa3ad, 0x2b2f35];

// Collects transformed geometry per material and merges it, so a whole lift is a handful of meshes.
// A frame or a wheel seen in a mirror: a lift whose cables are swapped (see Lifts.sides)
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
const smooth = (t) => t * t * (3 - 2 * t);
const yawFrame = (rotY, swap) => { const M = new THREE.Matrix4().makeRotationY(rotY); return swap ? M.multiply(MIRROR) : M; };

class Parts {
  constructor() { this.by = {}; }
  add(key, geo, matrix) {
    if (matrix) geo.applyMatrix4(matrix);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (matrix && matrix.determinant() < 0) {             // mirrored: its faces must wind the other way to stay outside
      for (const { array: a, itemSize: n, count } of Object.values(g.attributes)) for (let i = 0; i + 2 < count; i += 3) for (let k = 0; k < n; k++) {
        const p = (i + 1) * n + k, q = p + n, t = a[p]; a[p] = a[q]; a[q] = t;
      }
    }
    (this.by[key] || (this.by[key] = [])).push(g);
    if (geo.index) geo.dispose();
  }
  build(group, mat) {
    for (const key in this.by) {
      const list = this.by[key];
      const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(list);
      for (const g of list) g.dispose();
      const m = new THREE.Mesh(merged, mat(key));
      if (m.material.transparent) m.renderOrder = 4;        // over the people inside (3) and the runs (2)
      m.castShadow = !m.material.transparent; m.receiveShadow = true;
      group.add(m);
    }
  }
}

// rope sag ratio stored on the profile (set from the lift type in profile())
function T_sag(P) { return P.sag || 0; }
// A rope's sag grows with the square of the span (a parabola): `sag` is the ratio for a full-length
// span (150 m and up); a short span, e.g. from a station to its first pylon, hangs almost straight.
const SAG_REF = 150;
function sagOf(sag, span) { return sag * Math.min(1, Math.abs(span) / (SAG_REF * Lifts._m)); }

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

const Lifts = {
  speed(l) { return l.T.speed * l.opt.speed; },
  tripTime(l) { return this.rideTime(l) + l.T.dwell; },       // a jig-back's trip one way and the stop after it
  interval(l) {
    // jig-back: the two cabins shuttle in turn, so one leaves the valley every one-way trip plus a dwell; a single one every other trip
    if (l.T.kind === 'tram') return this.tripTime(l) * (l.T.single ? 2 : 1);
    // the carriers sit at a fixed spacing on the rope, so a slower rope sends them out less often
    return l.T.interval / (l.opt.density * l.opt.speed);
  },
  // A Poma is detachable: the platters wait in the bottom station's magazine and one is launched onto
  // the rope only when a rider takes it. After the top they come back on the return rope. The fleet is
  // enough for a steady stream at full stock (the "carriers" slider), but a rush can empty the magazine.
  pomaFleet(l) {
    const secs = Net.whole(l), v = this.speed(l);
    const trip = secs.reduce((a, x) => a + (x.upPath ? x.upPath.length + x.downPath.length : 2 * x.len), 0) / v;
    return Math.max(6, Math.round((trip / this.interval(l)) * l.T.seats * (0.35 + 0.45 * l.opt.density)) + 4);
  },
  // the platters' loop round a whole (possibly bent) line: up to the top, back down to the magazine
  pomaLoop(l) {
    const secs = Net.whole(l);
    const turn = (4 + Math.PI * (l.T.dual ? l.T.ropes[1] / 2 : l.T.gauge)) * this.scale(l.T);            // out to a bullwheel, half round it and back
    return { secs, turn, up: secs.reduce((a, x) => a + x.upPath.length, 0), down: secs.reduce((a, x) => a + x.downPath.length, 0) };
  },
  // the platters coming back down section l (from the top of the line): {d along l.downPath, line}. d below 0:
  // still going round the top bullwheel; past the path's end: round the bottom one, into the magazine
  pomaReturning(l) {
    const head = Net.head(l), out = [], loop = this.pomaLoop(head), secs = loop.secs;
    let launch = head.launch || [];
    if (this.fixedPlatters(l)) {
      const sp = this.speed(head) * this.interval(head), n = Math.ceil((loop.up + loop.down + 2 * loop.turn) / sp);
      launch = [];
      for (let k = 0; k < n; k++) for (let j = 0; j < l.T.seats; j++) launch.push(head.dist - (head.dist % sp) - k * sp);
    }
    let from = 0;                                      // down-rope distance from the top of the line to the top of l
    for (let k = secs.length - 1; k >= 0 && secs[k] !== l; k--) from += secs[k].downPath.length;
    const D = l.downPath.length + (l === head ? loop.turn : 0), d1 = l === secs[secs.length - 1] ? -loop.turn : 0, two = l.T.seats > 1;
    launch.forEach((d0, k) => {
      const q = head.dist - d0 - loop.up - loop.turn - from;
      if (q >= d1 && q < D) out.push({ d: q, line: two ? k % 2 : 0 });
    });
    return out;
  },
  // a group tramway's cabins per group (2 or 3, set per lift); 1 for everything else
  cabins(l) { const g = l.T.group; return g ? (g.includes(l.opt.cabins) ? l.opt.cabins : g[0]) : 1; },
  // what a group tramway's cabins beyond the standard group cost (one group on each track)
  cabinsCost(l) { const T = l.T; return T.group ? (this.cabins(l) - T.group[0]) * 2 * T.cabinCost : 0; },
  // people per carrier: per group of cabins on a group tramway
  seats(l) { return l.T.seats * this.cabins(l); },
  // open and not stopped by the wind
  running(l) { return !!(l.opt.open && !l.windHold && !l.shut); },
  capacity(l) { return this.running(l) ? (this.seats(l) / this.interval(l)) * 3600 : 0; },
  rideTime(l) { return (l.upPath ? l.upPath.length : l.len) / this.speed(l); },
  // A drag lift may have a halfway exit: a point beside its track (l.exit, a node like any other) where riders can let go. Where along the
  // lift (s) and on which side (off) follows from where it lies. After the Austrian drag lift guidelines (6.3) the place to get off is as
  // long as 3 s of riding, and 13 s more pass before the next pylon's wheels, so that the pole has reeled in. rise, fall: how steeply the ground may lead away.
  EXIT: { out: 10, clear: 60, rise: 0.2, fall: 0.7, cost: 9000 },
  exitAt(l, n = l.exit) { const x = n.x - l.a.x, z = n.z - l.a.z; return { s: x * l.dir.ux + z * l.dir.uz, off: x * l.dir.px + z * l.dir.pz }; },
  // the nearest place to s that an exit fits in; null: there is none
  exitSpot(l, s) {
    const P = l.profileP, v = l.T.speed; let best = null;
    for (let k = 1; k < P.prof.length; k++) {
      const u = this.scale(l.T), lo = Math.max(P.prof[k - 1].s + 4 * v, P.bendA ? (P.bendA.bar ? 20 * u : 0) : this.EXIT.clear * u), hi = Math.min(P.prof[k].s - 14.5 * v, P.hl - (P.bendB ? (P.bendB.bar ? 20 * u : 0) : u * this.EXIT.clear)), at = clamp(s, lo, hi);
      if (lo <= hi && (best == null || Math.abs(at - s) < Math.abs(best - s))) best = at;
    }
    return best;
  },
  // where its riders can get off, with the seconds to get there
  ends(l) { const t = this.rideTime(l); return l.exit ? [[l.b, t], [l.exit, (t * l.exitD) / l.upPath.length]] : [[l.b, t]]; },
  waitTime(l) { return this.running(l) ? Math.ceil(l.queue.length / this.seats(l)) * this.interval(l) : Infinity; },
  dailyCost(l) {
    const T = l.T, base = T.bends && this.partnerBelow(l) ? 0 : T.opBase;   // a bent Poma is one lift: one crew
    const full = (base + T.opPerM * l.len + ((l.towers || 0) + (l.retTowers || 0)) * T.towerCost * 0.002) * (T.group ? 1 + 0.12 * (this.cabins(l) - T.group[0]) : 1);   // a third cabin per group costs a bit more to run
    if (!l.opt.open) return full * 0.25;
    return full * (0.6 + 0.4 * l.opt.speed) * (T.kind === 'tram' ? 1 : 0.7 + 0.3 * l.opt.density);
  },
  defaultOpt() { return { speed: 1, density: 1, open: true }; },

  // The real-life types a lift can be built as (l.opt.station, one per line), by lift family; the first is
  // the default. They change the looks (stations, cabins, spring boxes); what else differs is noted.
  STYLES: {
    carpet: { open: 'Open belt beside a fence', bare: 'Open belt, no fence', tunnel: 'Covered belt (glazed tunnel)' },
    poma: { tatra: 'Tatrapoma H', steep: 'Older Tatrapoma H (steep beam, timber rails)', modern: 'Modern fixed platters (no magazine)' },
    tbar: { doppel: 'Doppelmayr mushroom drive (Pilzantrieb)', lattice: 'Shaft-drive mast station', tatra: 'Simple tube-frame station', mast: 'Concrete mast station',
      beam: 'Shaft-drive station (1970s)', diesel: 'Diesel station', frame: 'Doppelmayr platform-drive station', legs: 'Four-leg frame station' },
    twin: { kupfer: 'Küpfer station' },
    station: { hood: 'Modern canopy', building: 'Station building', wedge: 'Glass wedge', classic: 'Classic hall',
      dline: 'Doppelmayr D-Line', unig: 'Doppelmayr UNI-G', leitner: 'Leitner / Poma', tatra: 'Tatrapoma (Jasná)' },
    cabin3s: { austria: 'Austrian glacier 3S (Stubai, Kitzbühel)', zermatt: 'Zermatt 3S (Matterhorn glacier)' },
    cabin2s: { nebelhorn: 'Nebelhorn 2S (Leitner cabins)', kreuzeck: 'Kreuzeckbahn 2S (round cabins)' },
    tram: { classic: 'Classic tramway', austria: 'Large Austrian tramway', zermatt: 'Klein Matterhorn tramway' },
  },
  stylesOf(T) {
    const S = this.STYLES;
    if (T.kind === 'belt') return S.carpet;
    if (T.twin) return S.twin;
    if (T.model === 'poma' || T.model === 'tbar' || T.model === 'tram') return S[T.model];
    if (T.kind !== 'aerial' || T.station3d === 'fixed') return {};
    if (T.model === 'cabin2s') return { ...S.cabin2s, ...S.station };
    return T.model === 'cabin3s' ? { ...S.station, ...S.cabin3s } : S.station;
  },
  stationStyle(l) {
    const T = l.T, of = this.stylesOf(T);
    if (Object.hasOwn(of, l.opt.station || '')) return l.opt.station;
    if (T.model === 'tbar' && this.isSplit(l)) return 'legs';                  // (the station of the lift in the photos)
    if (T.kind !== 'aerial') return Object.keys(of)[0] || 'classic';
    return T.station3d === 'fixed' ? 'classic' : T.model === 'funitel' ? 'building' : T.model === 'cabin2s' ? 'nebelhorn' : T.enclosed ? 'hood' : 'classic';
  },
  setStyle(l, style) {
    for (const x of Net.lineOf(l)) { x.opt.station = style; Net.rebuildLift(x); }   // one look for the whole line
  },
  // the station cover that goes with a style, and the carrier model
  coverOf(l) { const s = this.stationStyle(l); return { austria: 'building', zermatt: 'solar', nebelhorn: 'classic', kreuzeck: 'classic' }[s] || s; },
  carModel(l) {
    const m = l.T.model;
    if (l.T.rotates) return 'tramR';                  // its hanger; the round cabin ('tramRCabin') turns under it
    return m === 'cabin3s' || m === 'cabin2s' || m === 'tram' ? m + ({ austria: 'A', zermatt: 'Z', kreuzeck: 'K' }[this.stationStyle(l)] || '')
      : l.T.twin ? 'tbar2' : m === 'tbar' ? (['lattice', 'beam', 'diesel'].includes(this.stationStyle(l)) ? 'tbarO' : m) + ((l.profileP.bendA || l.profileP.bendB)?.bar.pins ? 'B' : '') : m;
  },
  // platters that stay on the rope all the way round, instead of coming out of a magazine
  fixedPlatters(l) { return l.T.model === 'poma' && this.stationStyle(l) === 'modern'; },

  // per-lift look
  pylonsOf(l) { return this.isSplit(l) && Net.lineOf(l).length > 1 ? SPLIT_PYLONS : l.T.pylons || []; },
  pylonType(l, t = null) {
    const ok = this.pylonsOf(l);
    if (t && t.type && ok.includes(t.type)) return t.type;
    const whole = ok.filter((k) => !PYLONS[k].perPylon);           // styles a whole lift can use
    return whole.includes(l.opt.pylon) ? l.opt.pylon : whole[0] || 'tube';
  },
  colorOf(l) {
    const hex = l.opt.color != null ? l.opt.color : l.T.color;
    if (!l._color || l._colorHex !== hex) { l._color = new THREE.Color(hex); l._colorHex = hex; }
    return l._color;
  },
  pylonName(T, type) { return (T.model === 'tbar' && PYLONS[type].tbar) || PYLONS[type].name; },
  maxPylonH(T, type) { return Math.round(T.maxTowerH * this._m * (PYLONS[type] || PYLONS.tube).hMult); },

  // Pylon price grows with height (taller = more steel and a bigger foundation) and depends on style.
  towerPrice(T, h, type = (T.pylons && T.pylons[0]) || 'tube') {
    return T.towerCost * (0.4 + 0.6 * h / T.towerH) * (PYLONS[type] || PYLONS.tube).cost;
  },
  wheelPrice(T) { return T.towerCost * 0.025; },
  wedgePrice(T) { return 3000 + 0.8 * T.towerCost; },            // of an avalanche wedge before a pylon
  // how high it is (m) before a pylon whose rope is h m over its foot: a seventh of that, enough for the snow on the ground, a dense flow and some to spare. Beside a drag lift's mast riders pass: always the small one
  wedgeH(T, h) { return T.kind === 'surface' ? 3.4 : clamp(h / 7, 3.4, 7); },
  footAt(p) { return p.src ? p.src.s : p.foot != null ? p.foot : p.s; },
  // which of these pylons have a wedge: each wedge (m along the line) stands at the pylon nearest to it, also after the pylons were placed anew
  wedged(wedges, pylons) {
    const at = new Set((wedges || []).map((w) => pylons.reduce((a, p) => (Math.abs(this.footAt(p) - w) < Math.abs(a - w) ? this.footAt(p) : a), Infinity)));
    return pylons.filter((p) => at.has(this.footAt(p)));
  },
  // explicit wheel counts are paid on top of the pylon (automatic sheaves are included in its price)
  towersValue(T, towers, defType) {
    return towers.reduce((v, t) => v + this.towerPrice(T, t.h, t.type || defType) * (1 + Math.abs(t.lean || 0) / 90) +
      (t.link ? T.towerCost * 0.2 : 0) + (t.wedge ? this.wedgePrice(T) : 0) +
      (t.wheels ? t.wheels * this.wheelPrice(T) * (t.mode === 'both' ? 2 : 1) : t.mode === 'both' ? 4 * this.wheelPrice(T) : 0), 0);
  },

  // The rope runs on level through a mid-station's hall, as far as a sheave pylon at its mouth, and only there starts to
  // climb or fall: the length of that at a line's bottom and top end (0 at an end station).
  wingOf(T) { return this.detachable(T) || (T.kind === 'tram' && !T.single) ? (this.junctionReach(T).out + 4) * this.scale(T) : 0; },
  wings(l) { const w = this.wingOf(l.T); return [this.below(l) ? w : 0, this.above(l) ? w : 0]; },
  // The height a lift's station stands on, at its end 'a' or 'b': its ground, or for a mid-station a level above it.
  level(l, end) {
    if (this.scale(l.T) !== 1) return this.inUnits(l.T, (k) => this.level(l, end) * k, [l.a, l.b]);
    const n = l[end], low = end === 'a' ? this.below(l) : l, up = end === 'a' ? l : this.above(l);
    return n.y + (low && up ? this.raise(l.T, n, [up.b, low.a]) : l.T.single && end === 'b' ? this.summitRise(l.T, l.a, l.a.y, n, n.y) : 0);
  },
  // How far above its own ground a single-cabin tramway's top station stands (m), at most 40: as high as its one free span
  // needs to pass over the ridge below the summit. (The maps round off sharp peaks: Lomnický štít itself is 48 m too low.)
  summitRise(T, a, ya, b, yb) {
    const P = this.profile(T, a, ya, b, yb); let r = 0;
    for (let s = P.hl / 2; s < P.hl - P.dock; s += 5 * this._m) r = Math.max(r, ((2 * this._m + this.hangOf(T) + this.loadSag(T, P.hl, s / P.hl) + P.ground(s) - P.cableY(...P.prof, s)) * P.hl) / s);
    return Math.min(40 * this._m, Math.ceil(r));
  },
  // A mid-station at n, with sections towards `ends`, is long and level: on a slope it stands so high that the hill stays
  // under its platform all along it, and under the carriers where they leave it. How far above its own ground (m).
  raise(T, n, ends) {
    if (this.scale(T) !== 1) return this.inUnits(T, (k) => this.raise(T, n, ends) * k, [n, ...ends]);
    const w = this.wingOf(T); let r = 0;
    if (w) for (const to of ends) {
      const L = Math.hypot(to.x - n.x, to.z - n.z) || 1, ux = (to.x - n.x) / L, uz = (to.z - n.z) / L;
      const m = this._m;
      for (let d = 0; d <= w + (T.saddles ? 25 : 10) * m; d += 5 * m) for (const x of [-1, 0, 1]) {
        const o = x * (d > w ? T.gauge + 2 : this.junctionReach(T).hw - 3);
        r = Math.max(r, Terrain.height(n.x + ux * d - uz * o, n.z + uz * d + ux * o) - Terrain.height(n.x, n.z) - this.deckY(T) + (d > w ? (2 - (T.saddles ? ((d - w) / m) ** 2 / 66 : 0)) * m : 0.6));   // (a 3S rope climbs away slowly)
      }
    }
    return r;
  },
  // where along a lift the player can put pylons (m from its bottom end)
  pylonRange(l) { const [a, b] = this.wings(l), k = this.scale(l.T); return [a ? a + 15 * k : 12 * k, l.profileP.hl - (b ? b + 15 * k : 12 * k)]; },

  // ---------- real scale ----------
  // The sizes in this file are in "units", 2.5 to the metre, as lifts were first drawn. A converted type is worked out in
  // a world magnified to units (the nodes and the ground are moved there for the length of a call) and drawn scaled back
  // down, so none of its drawn sizes change. Outside, everything is in metres. A drag lift's pylon heights are part of its
  // model and stay in units; an aerial lift's are real, and so are the rope's sag and clearances: inside a magnified
  // world those are multiplied by _m (units per metre).
  // real: metres per unit. maxSpan and towerGap are in metres.
  real: typeof SKI_REAL === 'number' ? SKI_REAL : 0.4,
  converted: new Set(['belt', 'tbar', 'poma', 'chair1', 'chair2', 'chair3', 'chair4f', 'chair4', 'chair6', 'chair8', 'cabin6', 'gondola', 'cabin10', 'funitel', 'cabin2s', 'cabin3s', 'tram', 'tramGroup', 'tramL']),   // the models drawn at real size
  _k: 0,                                               // set while the world is in units
  _m: 1,
  scale(T) { return !this._k && this.converted.has(T.model || T.kind) ? this.real : 1; },          // 1 while the world is in units
  hScale(T) { return T.kind === 'surface' ? this.scale(T) : 1; },                        // metres per unit of a pylon's height
  gauge(T) { return (T.gauge || 0) * this.scale(T); },
  inUnits(T, fn, more = []) {                          // more: nodes not yet in the network
    const k = this.scale(T);
    if (k === 1 || this._k) return fn(this._k || 1);
    const nodes = [...new Set([...Net.nodes, ...more])].map((n) => [n, n.x, n.y, n.z]), h = Terrain.height, slope = Terrain.slope, { maxSpan, towerGap } = T;
    const height = (x, z) => h.call(Terrain, x * k, z * k) / k;
    for (const [n] of nodes) { n.x /= k; n.y /= k; n.z /= k; }
    Terrain.height = height;
    Terrain.slope = (x, z) => { Terrain.height = h; const r = slope.call(Terrain, x * k, z * k); Terrain.height = height; return r; };
    T.maxSpan = maxSpan / k; T.towerGap = towerGap / k; this._k = k; this._m = T.kind === 'surface' ? 1 : 1 / k;
    try { return fn(k); } finally {
      for (const [n, x, y, z] of nodes) { n.x = x; n.y = y; n.z = z; }
      Object.assign(Terrain, { height: h, slope }); Object.assign(T, { maxSpan, towerGap }); this._k = 0; this._m = 1;
    }
  },
  // a point in units (the nodes are moved there as they are)
  unitPoint(p, k) { return Net.nodes.includes(p) ? p : { ...p, x: p.x / k, z: p.z / k, ...(p.y != null ? { y: p.y / k } : {}) }; },
  metres(pts, k) { return pts.map((p) => ({ ...p, x: p.x * k, z: p.z * k, ...(p.y != null ? { y: p.y * k } : {}) })); },
  // a rope profile worked out in units, as the rest of the game reads it; a: the line's bottom end in metres
  unitPylons(custom, k, orig, T) { const hk = T.kind === 'surface' ? 1 : k; return custom && custom.map((t) => { const c = { ...t, s: t.s / k, h: t.h / hk }; orig.set(c, t); return c; }); },
  view(U, a, k, T, orig = new Map()) {
    // (a pylon's src is the player's own entry, as the editor knows it, not the copy the units were worked out from)
    const hk = T.kind === 'surface' ? 1 : k, at = (p) => ({ ...p, s: p.s * k, y: p.y * k, ...(p.h != null ? { h: p.h * hk } : {}), ...(p.foot != null ? { foot: p.foot * k } : {}), ...(p.src ? { src: orig.get(p.src) || p.src } : {}) }), back = (p) => ({ ...p, s: p.s / k, y: p.y / k });
    const train = (t) => ({ ...t, s: t.s * k, y: t.y * k, s0: t.s0 * k, s1: t.s1 * k, Lt: t.Lt * k, sp: t.sp * k, load: t.load * k, r: t.r * k, heads: t.heads && t.heads.map((s) => s * k), slopeAt: (s) => t.slopeAt(s / k), wheelS: t.wheelS.map((s) => s * k), yAt: (s) => t.yAt(s / k) * k });
    const { ux, uz } = U;
    return { ...U, unit: U, T, ...(U.dprof ? { dprof: U.dprof.map(at) } : {}), ...(U.drive ? { drive: { s: U.drive.s * k, y: U.drive.y * k, top: U.drive.top * k } } : {}), hl: U.hl * k, ...(U.dock != null ? { dock: U.dock * k } : {}), prof: U.prof.map(at), ground: (s) => Terrain.height(a.x + ux * s, a.z + uz * s),
             cableY: U.cableY && ((p, q, s) => { const was = this._m; this._m = hk === 1 && T.kind === 'surface' ? 1 : 1 / k; const y = U.cableY(back(p), back(q), s / k) * k; this._m = was; return y; }), trains: U.trains && U.trains.map(train) };
  },
  entryView(e, k) { return { ...e, u: k, x: e.x * k, z: e.z * k, y: e.y * k, straight: e.straight * k, ...(e.run != null ? { run: e.run * k } : {}), ...(e.d0 != null ? { d0: e.d0 * k } : {}) }; },
  // Interior pylons of the automatic layout, as editable {s, h} (s = metres along the line, h = height).
  autoTowers(T, a, ya, b, yb, wing) {
    const P = this.profile(T, a, ya, b, yb, null, wing);
    return P.prof.slice(1, -1).filter((p) => !p.mouth).map((p) => Object.assign({ s: p.foot != null ? p.foot : p.s, h: p.h != null ? p.h : Math.round((p.y - P.ground(p.s)) / this.hScale(T)) }, p.lean ? { lean: p.lean } : {}, p.link ? { link: true } : {}, p.dip ? { type: 'pomaDip' } : {}));
  },

  // Cable profile along the lift line: towers wherever the rope would touch the snow, or (for chairs)
  // float too high above it. `custom`: null = automatic pylons, or an explicit [{s, h}] list.
  // `wing`: how far from its bottom and its top end the line proper starts, see wings().
  profile(T, a, ya, b, yb, custom = null, wing = null, sides = null) {
    if (this.scale(T) !== 1 && !this._k) {
      // (which side the riders go up on is read off the nodes as they stand, before they move)
      if (!sides) { const l = T.bends && a.lifts && a.lifts.find((x) => x.a === a && x.b === b && x.T === T); sides = l ? this.sidesOf(l) : {}; }
      const orig = new Map(), U = this.inUnits(T, (k) => this.profile(T, this.unitPoint(a, k), ya / k, this.unitPoint(b, k), yb / k, this.unitPylons(custom, k, orig, T), wing && wing.map((w) => w / k), sides));
      return this.view(U, a, this.scale(T), T, orig);
    }
    if (T.model === 'poma') return this.pomaProfile(T, a, ya, b, yb, custom);
    if (T.single) custom = [];                       // one free span, never a pylon
    const hl = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / hl, uz = (b.z - a.z) / hl;
    const ground = (s) => Terrain.height(a.x + ux * s, a.z + uz * s);
    const H = T.towerH * this._m;
    if (!sides) { const l = T.bends && a.lifts && a.lifts.find((x) => x.a === a && x.b === b && x.T === T); sides = l ? this.sidesOf(l) : {}; }
    const { swap = false, mixed = false } = sides;           // px, pz point to the side the riders go up on
    const out = { swap, mixed, hl, ux, uz, px: swap ? uz : -uz, pz: swap ? -ux : ux, ground, prof: [], towers: 0, sag: T.sag, drop: this.ropeDrop(T), saddles: !!T.saddles, haulStation: T.kind === 'tram', haul: T.saddles ? -this.ropeDY(T, T.haulRope) : 0, dock: this.tramDock(T) || (T.kind === 'tram' ? 16 : T.saddles ? 14 : 0), ropeStep: T.kind === 'tram' ? 5 : 15 };
    if (T.kind === 'belt') { out.prof = [{ s: 0, y: ya }, { s: hl, y: yb }]; return out; }
    if (T.bends) { if (a.lifts && this.bendAt(a)) out.bendA = this.bendOf(a); if (b.lifts && this.bendAt(b)) out.bendB = this.bendOf(b); }
    const SH = this.stationH(T), prof = [{ s: 0, y: ya + SH }, { s: hl, y: yb + ((!out.bendB && T.topH) || SH) }];   // the rope at the stations (topH: the top one's, where it stands higher)
    const wa = Math.min((wing && wing[0]) || 0, hl / 3), wb = Math.min((wing && wing[1]) || 0, hl / 3);
    if (wa) prof.push({ s: wa, y: ya + SH, h: ya + SH - ground(wa), mouth: 'a' });          // the mouth of the mid-station at this end
    if (wb) prof.push({ s: hl - wb, y: yb + SH, h: yb + SH - ground(hl - wb), mouth: 'b' });
    const pylons = () => prof.length - 2 - (wa ? 1 : 0) - (wb ? 1 : 0);
    const fit = () => {                              // the mouths' wheels start where the hall ends, with the rope level there
      let tr = this.trains(T, out);
      for (let it = 0; it < 5 && (wa || wb); it++) {
        for (const t of tr) {
          const p = out.prof[t.i]; if (!p.mouth) continue;
          if (p.s < hl / 2) { p.y += ya + SH - t.yAt(t.s0); p.s += wa - 3 - t.s0; } else { p.y += yb + SH - t.yAt(t.s1); p.s += hl - wb + 3 - t.s1; }
          p.h = p.y - ground(p.s);
        }
        tr = this.trains(T, out);
      }
      return tr;
    };
    const trainsOf = () => {                         // a 3S climbs out of a mid-station round a wide curve, unless its cabins would touch the hill there
      const tr = fit(), low = (h) => h.st === 'hit' && ((wa && h.s < wa + 150 * this._m) || (wb && h.s > hl - wb - 150 * this._m));
      if (!T.saddles || !(wa || wb) || !this.inspect(T, out, a).samples.some(low)) return tr;
      out.tight = true;
      return fit();
    };
    const approach = T.stationH ? 45 : 0;            // where the rope comes down into a low station
    // surface lifts: the rope stays above the riders' heads (they're drawn at map scale too)
    const minClear = T.kind === 'surface' ? 9.5 : this.hangOf(T) + 3 * this._m;
    const flat = T.single ? out.dock : 0;            // one free span between the level tracks in its two stations, as ropeLine draws it
    const cy = (p, q, s) => {
      const span = q.s - p.s - 2 * flat, u = flat ? clamp((s - p.s - flat) / span, 0, 1) : (s - p.s) / span;
      return p.y + (q.y - p.y) * u - 4 * sagOf(T.sag, span) * span * u * (1 - u);
    };
    out.cableY = cy;
    if (custom) {
      const free = (s, half = 0) => s - half > (out.bendA ? out.bendA.bar?.free?.(1) || 16 : wa && wa + 14) && s + half < hl - (out.bendB ? out.bendB.bar?.free?.(-1) || 16 : wb && wb + 14);   // clear of the mid-stations' and curve pylons' own wheels
      for (const t of custom) {
        if (!free(t.s)) continue;
        if ((t.type === 'y' || t.type === 'twin') && (T.pylons || []).includes(t.type)) {
          const twin = t.type === 'twin', sp2 = (twin ? clamp(t.spread || 22, 12, 40) : clamp(t.spread || 16, 8, 30)) / 2, y = ground(t.s) + t.h;
          // a Y can lean: both heads shift along the line by h * tan(lean), keeping their spread
          const lean = twin ? 0 : clamp(t.lean || 0, -MAX_LEAN * 1.5, MAX_LEAN * 1.5), shift = t.h * Math.tan(lean * Math.PI / 180);
          const sa = clamp(t.s + shift - sp2, 1, hl - 1), sb = clamp(t.s + shift + sp2, 1, hl - 1);
          if ((wa || wb) && !free(t.s + shift, sp2)) continue;
          prof.push({ s: sa, foot: twin ? sa : t.s, y, type: t.type, ypair: 'a', link: true, wheels: t.wheels, mode: t.mode, src: t, lean });
          prof.push({ s: sb, foot: twin ? sb : t.s, y, type: t.type, ypair: 'b', link: !!t.link, src: t });
          continue;
        }
        const lean = clamp(t.lean || 0, -MAX_LEAN * 1.5, MAX_LEAN * 1.5), head = clamp(t.s + t.h * Math.tan(lean * Math.PI / 180), 1, hl - 1);
        if ((wa || wb || out.bendA || out.bendB) && !free(head)) continue;
        prof.push({ s: head, foot: t.s, y: ground(t.s) + t.h, lean, type: t.type, wheels: t.wheels, mode: t.mode, link: !!t.link, src: t });
      }
      prof.sort((p, q) => p.s - q.s);
      Object.assign(out, { prof, towers: pylons(), custom: true });
      out.trains = trainsOf(); out.rtrains = this.whirlTrains(T, out, a);
      return out;
    }
    const line = wa || wb ? { ...out, hl: hl - wa - wb, ground: (s) => ground(s + wa), mouths: true } : out;
    for (const q of this.placePylons(T, line, prof[0].y, prof[1].y, minClear, approach, (s) => Terrain.slope(a.x + ux * (s + wa), a.z + uz * (s + wa)))) prof.push({ ...q, s: +(q.s + wa).toFixed(1) });
    prof.sort((p, q) => p.s - q.s);
    out.prof = prof;
    const mouth = (k) => !!prof[k].mouth;
    // bend relief: where one pylon would turn the rope more than its wheels allow, add close
    // neighbours and link their sheaves into one battery (up to 4 pylons) to share the bend
    for (let iter = 0; iter < 12 && T.kind !== 'surface'; iter++) {
      const worst = this.trains(T, out).reduce((w, t) => (!mouth(t.i) && (!w || t.perWheel > w.perWheel) ? t : w), null);
      if (!worst || worst.perWheel <= MAX_BEND) break;
      const members = worst.j - worst.i + 1;
      if (members >= MAX_LINKED) break;
      let added = 0;
      for (const sNew of members === 1 ? [worst.s - 30, worst.s + 30] : [worst.s0 - 28, worst.s1 + 28]) {
        if (members + added >= MAX_LINKED) break;
        if (sNew < wa + 15 || sNew > hl - wb - 15 || prof.some((q) => Math.abs(q.s - sNew) < 18)) continue;
        prof.push({ s: sNew, y: ground(sNew) + H, h: H }); added++;
      }
      prof.sort((p, q) => p.s - q.s);
      // link every pylon within the grown span
      const lo = worst.s0 - 34, hi = worst.s1 + 34, idx = [];
      for (let k = 1; k < prof.length - 1; k++) if (!mouth(k) && prof[k].s >= lo && prof[k].s <= hi) idx.push(k);
      for (let q = 0; q < idx.length - 1 && q < MAX_LINKED - 1; q++) if (prof[idx[q + 1]].s - prof[idx[q]].s <= MAX_LINK_GAP * this._m) prof[idx[q]].link = true;
      if (!added && idx.length <= members) break;
    }
    // A train that would reach past the next pylon (a long one for a big turn, e.g. by a station in a
    // hollow) is joined with that pylon's into one linked battery, so they share one smooth row of wheels
    for (let iter = 0; iter < 8 && T.kind !== 'surface'; iter++) {
      const tr = this.trains(T, out);
      const over = tr.find((t) => t.i === t.j && !mouth(t.i) && ((t.i > 1 && !mouth(t.i - 1) && t.s0 < prof[t.i - 1].s + 2) || (t.i < prof.length - 2 && !mouth(t.i + 1) && t.s1 > prof[t.i + 1].s - 2)));
      if (!over) break;
      const k = over.i, nb = over.s0 < prof[k - 1].s + 2 && k > 1 && !mouth(k - 1) ? k - 1 : k + 1, lo = Math.min(k, nb);
      if (prof[lo + 1].s - prof[lo].s > MAX_LINK_GAP * this._m || prof[lo].link) break;
      prof[lo].link = true;
    }
    out.towers = pylons();
    out.trains = trainsOf(); out.rtrains = this.whirlTrains(T, out, a);
    this.tiltPylons(T, out, wa, wb);
    return out;
  },

  // Automatic pylons lean along the rope's combined pull, so it presses along the mast instead of bending it.
  // The head stays where the rope needs it; the foot moves, and the height with it. The low guides at the
  // stations and linked pylons stay upright.
  tiltPylons(T, P, wa = 0, wb = 0) {
    const most = T.saddles ? 12 : AUTO_LEAN;
    for (const t of P.trains) {
      const p = P.prof[t.i];
      if (t.linked || p.mouth || (T.kind === 'aerial' && !T.saddles && (p.s < wa + 60 || p.s > P.hl - wb - 60))) continue;
      const pull = Math.round(clamp(this.alignedLean(t), -most, most));
      for (let lean = pull; Math.abs(lean) > 2; lean -= Math.sign(lean) * 3) {      // less where the foot would end up on bad ground
        const k = Math.tan((lean * Math.PI) / 180);
        let lo = 0, hi = this.maxPylonH(T, T.pylons[0]);                          // the height h whose foot, h * k back from the head, is h below the rope
        const gap = (h) => p.y - h - P.ground(p.s - h * k);
        if (gap(lo) < 0 || gap(hi) > 0) continue;
        for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (gap(m) > 0) lo = m; else hi = m; }
        const h = Math.round(lo * 10) / 10, foot = p.s - h * k;
        if (Math.abs(gap(h)) > 0.3 || foot < 15 || foot > P.hl - 15 || h > 1.4 * (p.y - P.ground(p.s)) + 2) continue;
        Object.assign(p, { lean, foot: +foot.toFixed(1), h });
        break;
      }
    }
  },

  // The rope's force on a pylon, in metres of loaded line (rope and carriers) hanging on it: + it pushes
  // down on the wheels, - it pulls up. The tension (tn, in the same unit) turning from slope mIn to mOut,
  // plus the weight of half of each span beside it. Returned for the loaded rope, and for the empty one with
  // the tension up by TENSION_RISE, which is when it lifts off most easily.
  ropeForce(tn, mIn, mOut, La, Lb) {
    const pull = tn * (mIn - mOut), weight = (La + Lb) / 2;
    return [pull + weight, pull * (pull < 0 ? TENSION_RISE : 1) + EMPTY_ROPE * weight];
  },
  // The same for a built train of wheels, in tonnes: { full, bare }. A metre of loaded line weighs its rope and
  // its share of the carriers, taken as 150 kg per seat with the guest in it.
  trainForce(T, P, t) {
    const p = P.prof, a = p[t.i - 1], f = p[t.i], l = p[t.j], b = p[t.j + 1], La = f.s - a.s, Lb = b.s - l.s;
    const kg = 8 + (T.interval ? (T.seats * 150) / (T.speed * T.interval) : 40), tn = this.ropeTension(T) + f.y - Math.min(p[0].y, p[p.length - 1].y);
    const [full, bare] = this.ropeForce(tn, (f.y - a.y) / La, (b.y - l.y) / Lb, La, Lb);
    return { full: (full * kg) / 1000, bare: (bare * kg) / 1000 };
  },
  // the tension that gives a 150 m span its sag: f = w L^2 / (8 H)
  ropeTension(T) { return (SAG_REF * this._m) / (8 * T.sag); },

  // Automatic pylons, from the forces on them: the set of places and heights along the line where every
  // pylon is clearly pushed down (support wheels) or clearly pulled up (hold-down wheels) by the rope, loaded
  // or empty, with the load spread evenly and the carriers clear of the snow.
  // Shortest path over (place, height): each step adds one span and settles the pylon it starts from. Costs
  // are in pylons of the usual height and load; breaking an inspection rule costs far more than any pylon,
  // so on ground where nothing passes it still returns the least bad line. As in real line planning the rope
  // comes into the stations as level as the ground allows, and foundations keep off very steep ground.
  placePylons(T, P, y0, y1, minClear, approach, slopeOf) {
    const { hl, ground } = P, surface = T.kind === 'surface', poma = !!P.poma, mu = this._m, H = T.towerH * mu, hang = surface ? 0 : this.hangOf(T);
    const hMax = Math.floor(Math.min((T.maxClear - 0.5) * mu, T.maxTowerH * mu * Math.min(...T.pylons.filter((k) => !PYLONS[k].perPylon).map((k) => PYLONS[k].hMult))));
    const hMin = Math.min(hMax, Math.max(Math.ceil(minClear + (surface ? 0.5 : mu)), (T.minTowerH || 0) * mu)),      // (T-bar pylons are tall ones, as in the photos)
      exits = T.kind === 'aerial' && !T.saddles && hl > 260;
    const heights = []; for (let h = hMin, k = 0; h <= hMax; h += surface ? 1 : (3 + 2 * k++) * mu) heights.push(h);
    if (!heights.includes(hMax)) heights.push(hMax);
    const r0 = P.relax ? P.relax[0] : T.kind === 'aerial' ? 15 : 0, r1 = hl - (P.relax ? P.relax[1] : T.kind === 'aerial' ? 15 : 0);
    const touch = (surface ? 8 : hang + mu) + (surface ? 0.4 : 0.8 * mu), step = 5 * mu, tn0 = this.ropeTension(T), yLow = Math.min(y0, y1), lw = LOAD_SAG * this.loadW(T);
    // the ground, sampled once every 5 m
    const G = new Float64Array(Math.ceil(hl / step) + 2); for (let k = 0; k < G.length; k++) G[k] = ground(Math.min(hl, k * step));
    const long = (L) => { const over = L / T.towerGap - 1.3; return (over > 0 ? over * over * 0.4 : 0) + (L > T.maxSpan ? 1000 + L - T.maxSpan : 0); };
    // a span from (sa, ya) to (sb, yb) over the ground: too near the snow, or too high above it
    const clear = (sa, ya, sb, yb, limit) => {
      const L = sb - sa, sag = 4 * sagOf(T.sag, L) * L, m = (yb - ya) / L, by = Math.max(1, Math.floor(L / (300 * mu)));
      let low = 0, high = 0, soft = 0;
      for (let k = Math.ceil(Math.max(sa + 0.1, r0) / step), e = Math.min(sb - 0.1, r1); k * step <= e; k += by) {
        const x = k * step, u = (x - sa) / L, bow = sag * u * (1 - u), up = ya + m * (x - sa) - bow - G[k], free = up - lw * bow;
        const want = x < approach || x > hl - approach ? hang + 1.5 * mu : minClear;
        if (free < want) { if (want - free > soft) soft = want - free; if (touch - free > low) low = touch - free; }
        else { const over = up - (T.maxClear - 0.5) * mu - this.tallSpan(P, u, !sa, sb === hl); if (over > high) high = over; }
        if (low > 0 && 400 + 50 * low > limit) return Infinity;
      }
      return soft * 0.3 + (low > 0 ? 400 + 50 * low : 0) + (high > 0 ? 400 + 20 * high : 0);
    };
    // a pylon of height h with its rope at y, between a span (slope mi, length La) and the next (mo, Lb)
    const pylon = (h, y, mi, La, mo, Lb) => {
      const [full, bare] = this.ropeForce(tn0 + y - yLow, mi, mo, La, Lb);
      const deg = (Math.atan(mi + 4 * sagOf(T.sag, La)) - Math.atan(mo - 4 * sagOf(T.sag, Lb))) * 57.3, least = 0.06 * (La + Lb);
      const push = bare >= least && deg > 0, held = !T.saddles && full <= -least && deg < 0;
      const load = Math.max(Math.abs(full), Math.abs(bare)) / T.towerGap, a = Math.abs(deg);
      let c = 0.4 + ((0.5 * h) / H) * (0.6 + 0.4 * load) + 0.08 * load * load + (a > 55 && !surface ? 100 + 5 * (a - 55) : 0);
      if (held) c += poma ? 0 : 0.5;                                       // heavier foundations against the pull
      else if (!push) {                                                    // neither: the rope can lift off its wheels
        const off = Math.min(Math.abs(least - bare), T.saddles ? Infinity : Math.abs(full + least)) / T.towerGap;
        c += (poma ? 0.2 : T.saddles && deg < 0 ? 300 : surface ? 2 : 6) + off * 4;
      }
      return c;
    };
    // the low exit pylons 24 and 46 m from a station, on the straight line from it to the first line pylon
    // (or lower, to leave the station level)
    const entry = (m, ok) => Math.max(0, Math.abs(m) - ok) * 8;          // the rope's slope at a station's mouth
    const EH = Math.ceil(Math.max(this.stationH(T), hang + 5.5 * mu)), exitAt = (far, h) => {
      const g1 = ground(far ? hl - 24 : 24), y2 = ground(far ? hl - 46 : 46) + h, st = far ? y1 : y0, top = Math.max(EH, hMax);
      const line = clamp(Math.ceil(st + ((y2 - st) * 24) / 46 - g1), EH, top), flat = clamp(Math.ceil(st - g1), EH, top);
      let best = null;
      for (const h1 of new Set([line, flat, Math.round((line + flat) / 2)])) {
        const ya = g1 + h1, a = (ya - st) / 24, b = (y2 - ya) / 22;
        const c = entry(a, 0.1) + (far ? clear(hl - 46, y2, hl - 24, ya, Infinity) + clear(hl - 24, ya, hl, y1, Infinity) + pylon(h1, ya, -b, 22, -a, 24)
          : clear(0, y0, 24, ya, Infinity) + clear(24, ya, 46, y2, Infinity) + pylon(h1, ya, a, 24, b, 22));
        if (!best || c < best.c) best = { h1, c, m: far ? -b : b };
      }
      return best;
    };
    const s0 = exits ? 46 : 0, s1 = hl - s0, free = s1 - s0, gap = surface ? 25 : 40 * mu, edge = surface ? 15 : exits ? 30 : T.saddles && (T.kind === 'aerial' || P.mouths) ? 80 : 40;   // (a 3S has its own rope pier at the station, and a tramway one at a mid-station)
    const n = Math.max(1, Math.round(free / Math.max(surface ? 6 : 10 * mu, free / 90))), nodes = [];
    for (let k = 0; k <= n; k++) {
      const s = k === 0 ? s0 : k === n ? (exits ? +s1.toFixed(1) : s1) : Math.round(s0 + (free * k) / n), end = k === 0 || k === n;
      if (!end && (s - s0 < (P.bendA && !poma ? (P.bendA.bar?.free?.(1) || 22) : edge) || s1 - s < (P.bendB && !poma ? (P.bendB.bar?.free?.(-1) || 22) : edge))) continue;
      const hs = !end ? heights : exits ? [EH, ...heights.filter((h) => h > EH)] : [null], g = ground(s);
      nodes.push(hs.map((h) => ({ s, h, y: h == null ? (k ? y1 : y0) : g + h, best: Infinity, from: null, m: 0, L: 0, ex: end && h != null ? exitAt(k === n, h) : null, site: end ? 0 : Math.max(0, slopeOf(s) - 0.8) * 2 })));
    }
    const N = nodes.length - 1, least = [0];                             // least[i]: the cheapest way to reach place i
    for (const a of nodes[0]) { a.best = a.ex ? a.ex.c : 0; if (a.ex) { a.m = a.ex.m; a.L = 22; } }
    least[0] = Math.min(...nodes[0].map((a) => a.best));
    for (let j = 1; j <= N; j++) {
      for (const b of nodes[j]) {
        const own = (b.ex ? b.ex.c : 0) + b.site;
        for (let i = j - 1; i >= 0; i--) {
          const L = b.s - nodes[i][0].s, base = own + long(L);
          if (i > 0 && j < N && L < gap) continue;
          if (L > T.maxSpan && b.best < Infinity) break;
          if (least[i] + base >= b.best) continue;
          for (const a of nodes[i]) {
            let c = a.best + base;
            if (c >= b.best) continue;
            const m = (b.y - a.y) / L;
            if (a.h != null) c += pylon(a.h, a.y, a.m, a.L, m, L);
            if (b.ex) c += pylon(b.h, b.y, m, L, b.ex.m, 22);
            if (T.saddles && a.h == null) c += entry(m, 0.35);
            if (T.saddles && b.h == null) c += entry(m, 0.35);
            if (c >= b.best) continue;
            c += clear(a.s, a.y, b.s, b.y, b.best - c);
            if (c < b.best) { b.best = c; b.from = a; b.m = m; b.L = L; }
          }
        }
      }
      least[j] = Math.min(...nodes[j].map((b) => b.best));
    }
    const out = [];
    let e = nodes[N].reduce((x, q) => (q.best < x.best ? q : x)), next = e.ex ? { m: e.ex.m, L: 22 } : null;
    if (e.ex) out.push({ s: +(hl - 24).toFixed(1), h: e.ex.h1 });
    for (; e; e = e.from) {
      // a Poma's rope pulling up: a terrain pylon, which only holds the uphill rope down
      const up = poma && e.h != null && this.ropeForce(tn0, e.m, next.m, e.L, next.L)[0] < 0;
      if (e.h != null) out.push({ s: e.s, h: e.h, ...(up ? { dip: true, type: 'pomaDip' } : {}) });
      if (!e.from && e.ex) out.push({ s: 24, h: e.ex.h1 });
      next = e;
    }
    for (const q of out) q.y = ground(q.s) + q.h;
    return out;
  },

  // Poma rope profile, from how they're built. The uphill rope (prof) runs over standard pylons, each
  // with two wheels per rope (one carries it, one presses it down from above), and over terrain pylons
  // (dip) that only hold the uphill rope down where the slope changes, so it follows the ground and the
  // poles needn't reach so far. The return rope (dprof) runs POMA_RISE higher on the standard pylons and
  // spans straight over the terrain pylons. No sheave trains: each pylon draws its own wheels.
  pomaProfile(T, a, ya, b, yb, custom) {
    const hl = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / hl, uz = (b.z - a.z) / hl;
    const ground = (s) => Terrain.height(a.x + ux * s, a.z + uz * s), H = T.towerH, minClear = 9.5;
    const cy = (p, q, s) => { const span = q.s - p.s, u = (s - p.s) / span; return p.y + (q.y - p.y) * u - 4 * sagOf(T.sag, span) * span * u * (1 - u); };
    // a station end brings the rope down low; a curve pylon (a bent line) keeps it at pylon height
    const isBend = (n) => !!(n && n.lifts && this.bendAt(n)), bA = isBend(a), bB = isBend(b);
    const relax = [bA ? 0 : POMA_RELAX, bB ? 0 : POMA_RELAX];
    const out = { bendA: bA ? this.bendOf(a) : null, bendB: bB ? this.bendOf(b) : null, hl, ux, uz, px: -uz, pz: ux, ground, prof: [], towers: 0, sag: T.sag, drop: 0, saddles: false, trains: [], poma: true, cableY: cy, relax, dual: !!T.dual };
    const rise = T.returnRise != null ? T.returnRise : POMA_RISE;
    const prof = [{ s: 0, y: ya + (bA ? H : POMA_STATION_H) }, { s: hl, y: yb + (bB ? H : POMA_STATION_H) }];
    if (custom) {
      for (const t of custom) if (t.s > 0 && t.s < hl) prof.push({ s: t.s, foot: t.s, y: ground(t.s) + t.h, type: t.type, dip: t.type === 'pomaDip', src: t });
      out.custom = true;
    } else {
      prof.push(...this.placePylons(T, out, prof[0].y, prof[1].y, minClear, 0, (s) => Terrain.slope(a.x + ux * s, a.z + uz * s)));
    }
    prof.sort((p, q) => p.s - q.s);
    out.prof = prof; out.towers = prof.length - 2;
    const std = prof.filter((p) => !p.dip);
    out.dprof = std.map((p, k) => ({ s: p.s, src: p.src, y: p.y + ((k || bA) && (k < std.length - 1 || bB) ? rise : 0) }));
    // the rope's slope at each pylon: its wheels are set along it; and how much it turns there (+: it presses down)
    for (const list of [out.prof, out.dprof]) for (let k = 1; k < list.length - 1; k++) {
      const [o, p, q] = list.slice(k - 1, k + 2); p.th = Math.atan2(q.y - o.y, q.s - o.s); p.turn = Math.atan2(p.y - cy(o, p, p.s - 4), 4) - Math.atan2(cy(p, q, p.s + 4) - p.y, 4);
    }
    return out;
  },
  // Where a Poma pylon's wheels are, in the line's (s, y) plane, for a rope point p (with its slope th):
  // a standard pylon has a lower wheel the rope runs over, then an upper one it runs under (an S, each
  // deflecting it by e); a terrain pylon has one wheel above the rope, holding it down.
  // mode 'support' (a dual Poma's return rope): one wheel under the rope, carrying it.
  // The pylon's own settings (p.src) can put several in a row there, and choose the side of the rope.
  pomaWheels(p, side) {
    const { R, d, e, row } = POMA_WHEEL, th = p.th || 0, c = Math.cos(th), sn = Math.sin(th), { mode, n } = this.pomaSet(p, side), PI = Math.PI;
    // a wheel t metres along the rope and v beside it, which the rope touches from a0 to a1; in a row it only just turns on those in between
    const at = (t, v, a0, a1) => ({ s: p.s + t * c - v * sn, y: p.y + t * sn + v * c, a0: th + a0, a1: th + a1 }), k = [...Array(n).keys()], last = n - 1;
    if (mode === 'both') return [...k.map((i) => at(-d - (last - i) * row, e - R, PI * (i ? 0.51 : 0.64), PI * (i < last ? 0.49 : 0.4))), ...k.map((i) => at(d + i * row, R - e, PI * (i ? -0.51 : -0.6), PI * (i < last ? -0.49 : -0.36)))];
    const up = mode === 'hold' ? 1 : -1, bend = last ? (p.turn || 0) / (last * row) : 0;             // several share the bend: they stand on a curve
    return k.map((i) => { const t = (i - last / 2) * row, a = -bend * t - (up * PI) / 2; return at(t - up * R * Math.sin(-bend * t), up * R * Math.cos(bend * t) - (bend * t * t) / 2, i ? a - up * PI * 0.01 : -up * PI * 0.64, i < last ? a + up * PI * 0.01 : -up * PI * 0.36); });
  },
  // how many wheels a Poma pylon has in a row, and where: under the rope (support), over it (hold), or first under and then over it (both)
  pomaSet(p, side) {
    const o = p.src || {};
    return { n: clamp(o.wheels || 1, 1, POMA_WHEEL.most), mode: side || (SHEAVE_MODES[o.mode] && o.mode !== 'auto' ? o.mode : p.dip ? 'hold' : 'both') };
  },
  // In a drive station with a magazine the bullwheel hangs higher than the line's rope would meet it (P.drive.top), and each rope
  // passes an upright wheel that turns it into the line's slope: the uphill rope at the front end of the beam, the return rope
  // beside the rear mast. That wheel: its middle, where the rope touches it, on which side of the rope it is (1 above; where the
  // line first dips, the return rope needs carrying: a small wheel under it, which the platters' arms reach round).
  pomaMouth(P, ret) {
    const { back } = POMA_DRIVE, D = P.drive, prof = ret ? P.dprof : P.prof, r = POMA_WHEEL.R;
    const w = prof.length > 2 && this.pomaWheels(prof[1], ret && P.dual ? 'support' : undefined)[0];
    const q = w ? { s: w.s + Math.cos(w.a0) * r, y: w.y + Math.sin(w.a0) * r } : prof[1], [s, y] = ret ? [back, D.top] : [D.s, D.y], L = q.s - s;
    const out = Math.atan((q.y - y) / L - 4 * sagOf(P.sag, L)), side = out > Math.atan((y - D.top) / s) ? 1 : -1, R = !ret && D.big || (side > 0 ? POMA_DRIVE.R : r);      // (big: the front wheel of the two Tatrapomas, each its own size)
    const c = { s: s - side * R * Math.sin(out), y: y + side * R * Math.cos(out) };
    const into = Math.atan2(c.y - D.top, c.s) - side * Math.asin(R / Math.hypot(c.s, c.y - D.top));
    return { ...c, R, side, a0: into - (side * Math.PI) / 2, a1: out - (side * Math.PI) / 2 };
  },
  // a Poma rope at lateral offset off: sagging spans between the pylons, wrapping round their wheels
  pomaRopeLine(P, a, off, ret) {
    const pts = [], { ux, uz, px, pz } = P, prof = ret ? P.dprof : P.prof, R = POMA_WHEEL.R;
    const at = (s, y) => pts.push({ x: a.x + ux * s + px * off, y, z: a.z + uz * s + pz * off });
    const span = (s0, y0, s1, y1) => {
      const L = Math.max(0.01, s1 - s0), n = Math.max(1, Math.ceil(L / 15));
      for (let k = 1; k <= n; k++) { const u = k / n; at(s0 + L * u, y0 + (y1 - y0) * u - 4 * sagOf(P.sag, L) * L * u * (1 - u)); }
    };
    const mode = ret && P.dual ? 'support' : undefined, wheels = prof.slice(1, -1).flatMap((p) => this.pomaWheels(p, mode));
    const A = P.bendA && off ? this.bendRope(P, a, off, ret, 1) : null, B = P.bendB && off ? this.bendRope(P, a, off, ret, -1) : null;      // it goes on round a bend
    if (A && A.w) wheels.unshift(A.w);
    if (B && B.w) wheels.push(B.w);
    let s0 = 0, y0 = prof[0].y;
    if (A) { pts.push(...A.pts); s0 = A.s; y0 = A.y; } else {
      if (P.drive) { wheels.unshift(this.pomaMouth(P, ret)); y0 = P.drive.top; }
      at(s0, y0);
    }
    for (const w of wheels) {
      const n = 5, r = w.R || R;
      for (let k = 0; k <= n; k++) {
        const t = w.a0 + ((w.a1 - w.a0) * k) / n, s = w.s + Math.cos(t) * r, y = w.y + Math.sin(t) * r;
        if (k === 0) span(s0, y0, s, y); else at(s, y);
        s0 = s; y0 = y;
      }
    }
    const end = B || prof[prof.length - 1];
    span(s0, y0, end.s, end.y);
    if (B) pts.push(...B.pts.slice(0, -1).reverse());
    return pts;
  },
  // height of a Poma's return rope at s
  pomaReturnY(P, s) {
    const d = P.dprof;
    for (let k = 0; k < d.length - 1; k++) if (s <= d[k + 1].s) return P.cableY(d[k], d[k + 1], Math.max(d[k].s, s));
    return d[d.length - 1].y;
  },

  // Sheave trains. A single pylon gets a parabolic train centred on its head, turning the rope from the
  // incoming angle a1 to the outgoing a2. Linked pylons (up to 4) share one long battery: the rope follows
  // a smooth curve through their heads, so a big bend is spread over all their wheels.
  trains(T, P) {
    // twice: the second pass lets each linked train aim at the trains that are actually beside it
    const first = this.trainsPass(T, P, null);
    return first.some((t) => t.linked) ? this.trainsPass(T, P, first) : first;
  },
  trainsPass(T, P, prior) {
    const out = [], pr = P.prof;
    if (T.kind === 'belt') return out;
    const surface = T.kind === 'surface', r = surface ? 0.6 : WHEEL_R, sp = surface ? 1.5 : WHEEL_SP;
    let i = 1;
    while (i < pr.length - 1) {
      let j = i;
      while (!surface && j < pr.length - 2 && pr[j].link && j - i < MAX_LINKED - 1) j++;
      const first = pr[i], last = pr[j], prev = pr[i - 1], next = pr[j + 1];
      let a1 = Math.atan2(first.y - P.cableY(prev, first, first.s - 4), 4), a2 = Math.atan2(P.cableY(last, next, last.s + 4) - last.y, 4);
      let bend = a1 - a2, deg = Math.abs(bend) * 180 / Math.PI, press = bend >= 0;
      let mode = first.mode && first.mode !== 'auto' ? first.mode : press ? 'support' : 'hold';
      // 3S: the carriage rolls on top of the track ropes, so they only ever lie in saddles. The haul rope
      // can also get hold-down rollers ('both'): by default on the pylons near the stations' exits.
      const mode3s = () => (first.mode === 'both' || first.mode === 'support' ? first.mode : first.s < 300 * this._m || first.s > P.hl - 300 * this._m ? 'both' : 'support');
      if (T.saddles) mode = mode3s();
      let yAt, slopeAt, s0, s1, wheelS = [], n, perWheel;
      if (i === j && !first.tangent) {        // (beside a whirl the span is too short for this: fitted like linked pylons)
        // enough wheels for the turn (at most MAX_BEND each) and for the load: half of each span either side
        const load = (next.s - prev.s) / 2, scoop = T.saddles && first.mouth && !press && !P.tight;       // (a 3S's long carriage climbs out of a station round a wide curve)
        const autoN = Math.max(2, 2 * Math.ceil(Math.max(1, deg / (scoop ? 1 : T.saddles ? 2.5 : MAX_BEND), surface ? 0 : load / (SPAN_PER_WHEEL * this._m)) / 2));
        n = Math.max(2, Math.min(scoop ? 24 : 16, first.wheels || autoN));
        const Lt = (n - 1) * sp, c = first.s, y = first.y, tilt = (a1 + a2) / 2;
        yAt = (s) => y + Math.tan(tilt) * (s - c) - (Lt > 0 ? (bend / (2 * Lt)) * (s - c) * (s - c) : 0);
        slopeAt = (s) => Math.tan(tilt) - (Lt > 0 ? (bend / Lt) * (s - c) : 0);
        s0 = c - Lt / 2; s1 = c + Lt / 2;
        for (let w = 0; w < n; w++) wheelS.push(s0 + w * sp);
        perWheel = deg / n;
      } else {
        // The linked group acts as one long train: a single even curve through the members' heads
        // (at their mean height). It reaches out past the outer pylons, as each pylon's own train
        // would, as far as the bend needs, and its ends are tangent to the spans running onto and off
        // it, so the whole deflection is shared by its wheels with no kink where the rope arrives.
        const sA = first.s, sB = Math.max(last.s, sA + 1), c = (sA + sB) / 2;
        let yC = 0; for (let m = i; m <= j; m++) yC += pr[m].y; yC /= j - i + 1;
        const before = out.length && out[out.length - 1].j === i - 1 ? out[out.length - 1] : null;
        const from = before ? { s: before.s1, y: before.yAt(before.s1) } : prev;   // where the incoming span starts
        a1 = Math.atan2(first.y - P.cableY(from, first, first.s - 4), 4);
        const after = prior && prior.find((t) => t.i === j + 1);
        const to = after ? { s: after.s0, y: after.yAt(after.s0) } : next;            // where the outgoing span ends
        a2 = Math.atan2(P.cableY(last, to, last.s + 4) - last.y, 4);
        // Solve for the curve y(s) = Y0 + m0 (s - s0) + (m1 - m0) / (2 L) (s - s0)^2: through the heads'
        // mean height at the centre, tangent at s0 to the sagging span coming in and at s1 to the one
        // going out. Three linear equations in Y0, m0, m1.
        const sag = P.sag || 0;
        const fit = (ext) => {
          s0 = sA - ext; s1 = sB + ext;
          const L = s1 - s0, Din = s0 - from.s, Dout = to.s - s1;
          const M = [[1, 3 * L / 8, L / 8], [1, -Din, 0], [-1, -L / 2, -(L / 2 + Dout)]];
          const v = [yC, from.y - 4 * sagOf(sag, s0 - from.s) * Din, 4 * sagOf(sag, to.s - s1) * Dout - to.y];
          const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
          const D = det(M), col = (k) => M.map((row, r) => row.map((x, c2) => (c2 === k ? v[r] : x)));
          return { L, Y0: det(col(0)) / D, m0: det(col(1)) / D, m1: det(col(2)) / D };
        };
        // reach out past the outer pylons as far as the bend needs, but stay clear of the neighbours
        const room = Math.max(sp, Math.min(sA - from.s, to.s - sB) - 6);
        // A Y-pylon's two heads each have wheels of their own, as many before as behind them (own: how many, at most what fits between the heads), unless a station
        // stands too near or the bend needs more
        const D = sB - sA, pair = j === i + 1 && first.type === 'y' && last.src === first.src, fits = 2 * Math.max(1, Math.floor(D / (2 * sp)));
        const own = first.wheels ? clamp(2 * Math.round(first.wheels / 4), 2, fits) : fits, step = own === fits ? D / own : sp;
        const front = Math.min(sA - from.s - (i > 1 ? 6 : 19), to.s - sB - (j < pr.length - 2 ? 6 : 19)), least = pair ? Math.min(((own - 1) * step) / 2, Math.max(2 * sp, front)) : 2 * sp;
        let f = fit(Math.min(2 * sp, room));
        for (let it = 0; it < 2; it++) {
          const dg = Math.abs(Math.atan(f.m0) - Math.atan(f.m1)) * 180 / Math.PI;
          const need = (Math.ceil(dg / (MAX_BEND * 0.8)) - 1) * sp;          // keeps every wheel well inside the limit
          f = fit(Math.min(room, pair && first.wheels ? least : clamp((need - D) / 2, least, Math.max(least, 7 * sp))));
        }
        a1 = Math.atan(f.m0); a2 = Math.atan(f.m1);
        bend = a1 - a2; deg = Math.abs(bend) * 180 / Math.PI; press = bend >= 0;
        if (!(first.mode && first.mode !== 'auto')) mode = press ? 'support' : 'hold';
        if (T.saddles) mode = mode3s();
        const Lt = f.L, k = (f.m1 - f.m0) / Lt, S0 = s0, m = f.m0, Y0 = f.Y0;
        yAt = (s) => Y0 + m * (s - S0) + (k / 2) * (s - S0) * (s - S0);
        slopeAt = (s) => m + k * (s - S0);
        if (pair && Math.abs(Lt - D - (own - 1) * step) < 0.01) {
          n = 2 * own; for (const c of [sA, sB]) for (let w = 0; w < own; w++) wheelS.push(c + (w - (own - 1) / 2) * step);
        } else {
          let nMax = Math.floor(Lt / sp) + 1; if (pair) nMax = Math.max(4, nMax - (nMax % 4));
          n = Math.max(2, Math.min(nMax, first.wheels || nMax));
          for (let w = 0; w < n; w++) wheelS.push(s0 + (Lt * w) / (n - 1));
        }
        for (let m = i; m <= j; m++) pr[m].y = yAt(pr[m].s);
        perWheel = deg / n;
      }
      out.push({ i, j, s0, s1, Lt: s1 - s0, s: (s0 + s1) / 2, y: yAt((s0 + s1) / 2), yAt, slopeAt, wheelS, a1, a2, bend, deg,
                 perWheel, press, mode, n, r, sp, auto: !first.wheels, linked: j > i, load: (next.s - prev.s) / 2, heads: first.type === 'twin' && first.ypair ? null : pr.slice(i, j + 1).map((p) => p.s) });      // (a twin-leg pylon's wheels all stand on its one platform)
      i = j + 1;
    }
    return out;
  },

  // the train that carries interior profile point i
  // how far below the track the lowest rope runs (the 3S haul rope), and one rope's height offset
  ropeDrop(T) { return Math.max(0, ...(T.ropeY || [0]).map((v) => -v)); },
  ropeDY(T, k) { return T.ropeY ? T.ropeY[k] || 0 : 0; },
  isSaddle(T, k) { return !!T.saddles && !this.ropeDY(T, k); },         // a track rope: the haul rope runs lower
  trainFor(P, i) {
    if (!P.poma) return (P.trains || []).find((t) => i >= t.i && i <= t.j);
    const p = P.prof[i], { n, mode } = this.pomaSet(p), deg = (Math.abs(p.turn) * 180) / Math.PI, sp = POMA_WHEEL.row * (P.T ? this.scale(P.T) : 1);      // (a Poma's pylons draw their own wheels: see pomaWheels)
    return { i, j: i, n, mode, deg, perWheel: deg / n, press: p.turn >= 0, sp, wheelS: Array.from({ length: n }, (_, k) => p.s + (k - (n - 1) / 2) * sp), yAt: (s) => p.y + Math.tan(p.th) * (s - p.s) };
  },

  // Lean that lines a pylon up with the combined pull of its two ropes (degrees).
  alignedLean(t) {
    const vx = Math.cos(t.a2) - Math.cos(t.a1), vy = Math.sin(t.a2) - Math.sin(t.a1);
    if (Math.abs(vy) < 1e-4) return 0;
    return clamp(Math.atan(vx / vy) * 180 / Math.PI, -MAX_LEAN, MAX_LEAN);
  },

  // A Poma's stations are tall: over the span to the next pylon the rope may hang that much higher than elsewhere, up to 4 m at
  // the station. u: how far along the span; first, last: whether it starts and ends at the line's ends.
  tallSpan(P, u, first, last) { return P.relax ? 4 * ((first && P.relax[0] ? 1 - u : 0) + (last && P.relax[1] ? u : 0)) : 0; },

  // Safety inspection of a rope profile. Returns issues (strings) and coloured rope samples.
  inspect(T, P, a) {
    if (this.scale(T) !== 1 && !this._k) {
      const k = this.scale(T), out = this.inUnits(T, () => this.inspect(T, P.unit, this.unitPoint(a, k))), dam = Avalanche.clash(T, P, a);
      return { issues: dam ? [...out.issues, dam] : out.issues, samples: this.metres(out.samples.map((x) => ({ ...x, s: x.s * k })), k) };
    }
    const issues = [], samples = [];
    if (T.kind === 'belt' || !P.cableY) return { issues, samples };
    const hang = T.kind === 'surface' ? 0 : this.hangOf(T);
    let hitRuns = 0, inHit = false, high = 0, longest = 0;
    for (let i = 0; i < P.prof.length - 1; i++) {
      const p = P.prof[i], q = P.prof[i + 1];
      longest = Math.max(longest, q.s - p.s);
      for (let s = p.s; s <= q.s; s += 5 * this._m) {
        const y = P.cableY(p, q, s), g = P.ground(s), clear = y - hang - g - this.loadSag(T, q.s - p.s, (s - p.s) / Math.max(1, q.s - p.s));
        let st;
        if (P.relax && (s < P.relax[0] || s > P.hl - P.relax[1])) st = 'ok';           // coming down into a Poma station
        else if (T.kind === 'aerial' && (s < 15 || s > P.hl - 15)) st = 'ok';            // inside the station's mouth and its forecourt
        else if (T.kind === 'surface') st = clear < 8 ? 'hit' : clear > T.maxClear + this.tallSpan(P, (s - p.s) / (q.s - p.s), !i, i === P.prof.length - 2) ? 'high' : 'ok';
        else st = clear < this._m ? 'hit' : clear < 3 * this._m ? 'low' : y - g > T.maxClear * this._m ? 'high' : 'ok';
        if (st === 'hit' && !inHit) hitRuns++;
        inHit = st === 'hit';
        if (st === 'high') high = Math.max(high, y - g);
        samples.push({ s, x: a.x + P.ux * s, y, z: a.z + P.uz * s, st });
      }
    }
    if (hitRuns) issues.push(T.kind === 'surface' ? `The rope runs too low over the riders in ${hitRuns} place${hitRuns > 1 ? 's' : ''}` :
      `Carriers would hit the snow in ${hitRuns} place${hitRuns > 1 ? 's' : ''}`);
    if (high) issues.push(T.kind === 'surface' ? 'The rope is too high, so the hangers can\'t reach the skiers' :
      `${T.enclosed ? 'Cabins hang' : 'Chairs hang'} ${Math.round(high / this._m)} m above the ground (max ${T.maxClear} m), too high to evacuate`);
    const m = this._k || 1;
    if (longest > T.maxSpan) issues.push(`A span of ${Math.round(longest * m)} m is too long (max ${Math.round(T.maxSpan * m)} m)`);
    if (P.custom && P.trains && T.kind !== 'surface') {
      for (let i = 1; i < P.prof.length - 1; i++) {
        const q = P.prof[i];
        if (Math.abs(q.lean || 0) > MAX_LEAN) issues.push(`P${i - (P.prof[1].mouth === 'a' ? 1 : 0)}: leans ${Math.abs(q.lean).toFixed(0)}° (max ${MAX_LEAN}°)`);
        if (q.link && i < P.prof.length - 2 && P.prof[i + 1].s - q.s > MAX_LINK_GAP * this._m) issues.push(`P${i - (P.prof[1].mouth === 'a' ? 1 : 0)} and P${i + 1 - (P.prof[1].mouth === 'a' ? 1 : 0)} are ${Math.round((P.prof[i + 1].s - q.s) * (this._k || 1))} m apart, too far to link their sheaves (max ${MAX_LINK_GAP} m)`);
      }
      const no = (i) => i - (P.prof[1].mouth === 'a' ? 1 : 0);                // the station's own pylons have no number
      P.trains.forEach((t) => {
        if (P.prof[t.i].mouth) return;
        if (t.j - t.i === MAX_LINKED - 1 && P.prof[t.j].link && t.j < P.prof.length - 2) issues.push(`At most ${MAX_LINKED} pylons can share one sheave train`);
        const name = t.linked ? `P${no(t.i)}–P${no(t.j)}` : `P${no(t.i)}`;
        if (t.perWheel > MAX_BEND) issues.push(`${name}: the rope bends ${t.perWheel.toFixed(1)}° per wheel (max ${MAX_BEND}°). Add wheels.`);
        if (!T.saddles && t.i === t.j && t.load / t.n > SPAN_PER_WHEEL * this._m * 1.25) issues.push(`${name}: each wheel carries ${Math.round(t.load / t.n / this._m)} m of rope and carriers (max ${SPAN_PER_WHEEL}). Add wheels (${2 * Math.ceil(t.load / (SPAN_PER_WHEEL * this._m) / 2)}).`);
        if (T.saddles ? !t.press && t.deg > 0.3 : t.mode === 'support' && !t.press && t.deg > 0.3) issues.push(T.saddles
          ? `${name}: the track ropes lift off the saddles. A 3S carriage rolls on top of them, so only the haul rope can be held down. Make this pylon taller.`
          : `${name}: the rope lifts off the support wheels. Use top or top-and-bottom wheels.`);
        if (t.mode === 'hold' && t.press && t.deg > 0.3) issues.push(`${name}: the rope presses down but only has top wheels. Use bottom or both.`);
      });
    }
    const dam = !this._k && Avalanche.clash(T, P, a); if (dam) issues.push(dam);    // (a pylon moved into one, or a rope too low over it)
    return { issues, samples };
  },

  // sampled rope polyline at lateral offset `off` (metres, + = uphill side)
  // ret: a Poma's return rope, which has its own profile
  // how far the track runs on level from each end before its first span (a group tramway's docks)
  dockEnds(P) {
    const tr = P.trains || [], t0 = tr[0], t1 = tr[tr.length - 1], end = P.prof[P.prof.length - 1];
    // a 3S rope rests on its pier in front of the station, so it can only bend down there: where the line
    // climbs away from the station it runs straight in
    const lies = (e, q) => P.haulStation || q.y < e.y;
    const a = lies(P.prof[0], P.prof[1]) ? P.dock || 0 : 0, b = lies(end, P.prof[P.prof.length - 2]) ? P.dock || 0 : 0;
    const mid = (p, e) => P.haulStation && p.mouth === e;      // a tramway's mid-station: level as far as its mouth
    return { dA: mid(P.prof[1], 'a') ? t0.s0 - 1 : Math.max(0, Math.min(a, (t0 ? t0.s0 : P.hl / 2) - 10)),
             dB: mid(P.prof[P.prof.length - 2], 'b') ? P.hl - t1.s1 - 1 : Math.max(0, Math.min(b, P.hl - (t1 ? t1.s1 : P.hl / 2) - 10)) };
  },
  // the rope's free spans [A, B] (s along the line): between the station docks and the sheave trains
  ropeSpans(P) {
    const { dA, dB } = this.dockEnds(P), out = [];
    let A = dA;
    for (const t of P.trains || []) { out.push([A, t.s0]); A = t.s1; }
    out.push([A, P.hl - dB]);
    return out;
  },
  // How heavily a jig-back's carrier loads its ropes, against a big tramway cabin (1): a group tramway's
  // group of n cabins by its seats. 0 for other lifts.
  loadW(T, n = T.group ? Math.max(...T.group) : 1) { return T.kind !== 'tram' ? 0 : (n * T.seats) / 80; },
  // the extra sag under a full cabin at u along a span (for clearances)
  loadSag(T, span, u) {
    const w = this.loadW(T);
    return w && span > 0 ? LOAD_SAG * w * 4 * sagOf(T.sag, span) * span * u * (1 - u) : 0;
  },
  // A jig-back's cabins on its tracks this frame: loads[side] (0: the up track, 1: the down track) of
  // { s, w, half }: where along the line, its share of the load, half its carriage's length. Each load in
  // a free span sags it by D at the load, in a straight line to the span's ends (a weight on a taut rope).
  setTramLoads(l, loads) {
    const spans = l.ropeSpans || [], P = l.profileP.unit || l.profileP;
    const was = this._m; this._m = was / this.scale(l.T);     // (the loads' places are in units)
    for (const side of loads) for (const q of side) {
      q.span = spans.find(([A, B]) => q.s > A && q.s < B) || null;
      q.train = q.span ? null : (P.trains || []).find((t) => q.s > t.s0 - 4 && q.s < t.s1 + 4) || null;
      if (q.span) { const [A, B] = q.span, span = B - A; q.D = LOAD_SAG * q.w * 4 * sagOf(l.T.sag, span) * (q.s - A) * (B - q.s) / span; }
    }
    l._loads = loads;
    this.updateRopes(l);
    this._m = was;
  },
  // how far the ropes of track `side` hang below their unloaded line at s
  deflect(l, side, s) {
    const L = l._loads && l._loads[side];
    if (!L) return 0;
    let d = 0;
    for (const q of L) {
      if (!q.span) continue;
      const [A, B] = q.span;
      if (s > A && s < B) d += q.D * (s < q.s ? (s - A) / (q.s - A) : (B - s) / (B - q.s));
    }
    return d;
  },
  // how far the haul rope's sprung sheaves on a pylon are pushed down at s: by a carriage rolling over
  // them, and at the train's ends by the rope pulling down towards a loaded span beside it. The rope
  // itself (rope = true) only follows the pull: under a carriage it is held up by the carriage's clamps.
  sheaveDip(l, side, s, rope = false) {
    const L = l._loads && l._loads[side];
    if (!L) return 0;
    let d = 0;
    for (const q of L) {
      if (q.train) { const x = Math.abs(s - q.s) / q.half; if (x < 1 && !rope) d += SHEAVE_PRESS * Math.min(1, q.w * 3) * (0.5 + 0.5 * Math.cos(Math.PI * x)); continue; }
      if (!q.span) continue;
      const [A, B] = q.span;
      if (s <= A && s > A - 12) d += SHEAVE_KINK * (q.D / (q.s - A)) * (1 - (A - s) / 12);
      if (s >= B && s < B + 12) d += SHEAVE_KINK * (q.D / (B - q.s)) * (1 - (s - B) / 12);
    }
    return d;
  },
  // The big tramway's haul rope between its supports (each span's ends, the V riders holding it up under
  // the track ropes, the cabin's clamps): free stretches [a, b], with how far the supports at their ends
  // are moved from the rope's unloaded line
  haulSegments(l, side) {
    const out = [], loads = (l._loads && l._loads[side]) || [], riders = (l._haul && l._haul.riders[side]) || [];
    const offAt = (s) => -this.deflect(l, side, s) - this.sheaveDip(l, side, s, true);
    for (const [A, B] of l.ropeSpans || []) {
      const anchors = [];
      for (const s of riders) if (s > A && s < B) anchors.push([s, s]);
      for (const q of loads) if (q.span && q.span[0] === A) anchors.push([Math.max(A, q.s - q.half), Math.min(B, q.s + q.half)]);
      anchors.sort((p, q) => p[0] - q[0]);
      let a = A;
      for (const [x0, x1] of anchors) { if (x0 > a + 0.5) out.push({ a, b: x0, offA: offAt(a), offB: offAt(x0) }); a = Math.max(a, x1); }
      if (B > a + 0.5) out.push({ a, b: B, offA: offAt(a), offB: offAt(B) });
    }
    return out;
  },
  // move a jig-back's ropes to their loaded line (the haul rope also down onto its pressed sheaves). The
  // big tramway's haul rope hangs in its own curve between its supports: deeper while it stands slack
  // in a station stop, nearly straight while the drive pulls (l._haul.extra: its extra sag ratio).
  updateRopes(l) {
    const slack = l._haul, segs = slack ? [0, 1].map((side) => this.haulSegments(l, side)) : null;
    for (const r of l.dynRopes || []) {
      const pts = r.pts;
      if (r.haul && segs) {
        const S = segs[r.side], e = l._haul.extra;
        let k = 0;
        for (let i = 0; i < pts.length; i++) {
          const s = r.s[i];
          while (k < S.length && S[k].b <= s) k++;
          const g = k < S.length && S[k].a < s ? S[k] : null;
          let off;
          if (g) { const L = g.b - g.a, u = (s - g.a) / L; off = g.offA + (g.offB - g.offA) * u - 4 * e * Math.min(L, 200 * this._m) * u * (1 - u); }
          else off = -this.deflect(l, r.side, s) - this.sheaveDip(l, r.side, s, true);
          pts[i].y = r.base[i].y + off;
        }
      } else for (let i = 0; i < pts.length; i++) {
        const b = r.base[i];
        pts[i].y = b.y - this.deflect(l, r.side, r.s[i]) - (r.haul ? this.sheaveDip(l, r.side, r.s[i], true) : 0);
      }
      this.ropeTubeSet(r.geo, pts);
      const la = r.line.geometry.attributes.position;
      for (let i = 0; i < pts.length; i++) la.setY(i, pts[i].y);
      la.needsUpdate = true;
      r.line.geometry.computeBoundingSphere();
    }
  },

  // A rope as a tube through every point of its polyline (a TubeGeometry samples a path evenly by
  // length, so it cut the corners where the points crowd together, e.g. over the wheels of a train).
  ropeTube(pts, r, radial = 6) {
    const n = pts.length, idx = [];
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * radial * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * radial * 3), 3));
    g.setIndex(idx);
    g.userData.rope = { r, radial };
    this.ropeTubeSet(g, pts);
    return g;
  },
  ropeTubeSet(g, pts) {
    const { r, radial } = g.userData.rope, pos = g.attributes.position.array, nor = g.attributes.normal.array, n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(n - 1, i + 1)], p = pts[i];
      let tx = p1.x - p0.x, ty = p1.y - p0.y, tz = p1.z - p0.z;
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let sx = -tz, sz = tx;                                       // across the rope, level
      const sl = Math.hypot(sx, sz);
      if (sl < 1e-6) { sx = 1; sz = 0; } else { sx /= sl; sz /= sl; }
      const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty;   // (side x tangent): the rope's "up"
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), o = (i * radial + j) * 3;
        const nx = sx * c + ux * sn, ny = uy * sn, nz = sz * c + uz * sn;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
        pos[o] = p.x + r * nx; pos[o + 1] = p.y + r * ny; pos[o + 2] = p.z + r * nz;
      }
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    g.computeBoundingSphere();
  },

  ropeLine(P, a, sgn, gauge, ret = false) {
    if (P.unit && !this._k) {                          // a profile as the rest of the game has it, of a type drawn in units
      const k = this.scale(P.T);
      return this.metres(this.inUnits(P.T, () => this.ropeLine(P.unit, this.unitPoint(a, k), sgn, gauge, ret)), k);
    }
    if (P.poma) return this.pomaRopeLine(P, a, sgn * gauge, ret);
    const pts = [], { ux, uz, px, pz } = P, prof = ret && P.dprof ? P.dprof : P.prof, off = sgn * gauge;
    const at = (s, y) => pts.push({ x: a.x + ux * s + px * off, y, z: a.z + uz * s + pz * off });
    if (P.trains && (P.trains.length || P.dock || P.bendA || P.bendB) && P.cableY) {
      // station -> [train contact points] -> ... -> station; spans sag between the trains
      // a group tramway's track runs on level through each station's dock first (not past a pylon)
      const { dA, dB } = this.dockEnds(P);
      const A = P.bendA && off ? this.bendRope(P, a, off, off < 0, 1) : null, B = P.bendB && off ? this.bendRope(P, a, off, off < 0, -1) : null;      // it goes on round a bend
      const sup = [A ? { s: A.s, y: A.y, Lt: 0 } : { s: 0, y: prof[0].y, Lt: 0, dock: dA }, ...(A && A.t ? [A.t] : []), ...((off < 0 && P.rtrains) || P.trains), ...(B && B.t ? [B.t] : []), B ? { s: B.s, y: B.y, Lt: 0 } : { s: P.hl, y: prof[prof.length - 1].y, Lt: 0, dock: -dB }];
      const exitOf = (t) => (t.Lt ? { s: t.s1, y: t.yAt(t.s1) } : { s: t.s + Math.max(0, t.dock || 0), y: t.y });
      const entryOf = (t) => (t.Lt ? { s: t.s0, y: t.yAt(t.s0) } : { s: t.s + Math.min(0, t.dock || 0), y: t.y });
      if (A) pts.push(...A.pts.slice(0, -1));
      at(sup[0].s, sup[0].y);
      if (sup[0].dock) at(sup[0].dock, sup[0].y);
      for (let k = 0; k < sup.length - 1; k++) {
        const A = exitOf(sup[k]), B = entryOf(sup[k + 1]), span = Math.max(1, B.s - A.s), n = Math.max(1, Math.ceil(span / (P.ropeStep || 15)));
        const sag = (!k && prof[1].mouth === 'a') || (k === sup.length - 2 && prof[prof.length - 2].mouth === 'b') ? 0 : T_sag(P);       // on the station's rails
        for (let j = 1; j <= n; j++) {
          const u = j / n;
          at(A.s + span * u, A.y + (B.y - A.y) * u - 4 * sagOf(sag, span) * span * u * (1 - u));
        }
        const t = sup[k + 1];
        if (t.Lt) for (let w = 1; w < t.n; w++) at(t.wheelS[w], t.yAt(t.wheelS[w]));
      }
      const last = sup[sup.length - 1];
      if (last.dock) at(last.s, last.y);
      if (B) pts.push(...B.pts.slice(0, -1).reverse());
      if (P.T && P.T.saddles) {
        if (sup[0].dock) this._roundRope(P, a, pts, sup[0].dock);
        if (last.dock) this._roundRope(P, a, pts, last.s + last.dock);
      }
      return pts;
    }
    for (let i = 0; i < prof.length - 1; i++) {
      const p = prof[i], q = prof[i + 1], n = Math.max(1, Math.ceil((q.s - p.s) / 15));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const s = p.s + ((q.s - p.s) * k) / n;
        const y = P.cableY ? P.cableY(p, q, s) : p.y + ((q.y - p.y) * k) / n;
        pts.push({ x: a.x + ux * s + px * off, y, z: a.z + uz * s + pz * off });
      }
    }
    return pts;
  },

  // swaps the corner of a rope line at sx (along the line) for a curve
  _roundRope(P, a, pts, sx) {
    const s = (p) => (p.x - a.x) * P.ux + (p.z - a.z) * P.uz, R = Math.min(10, sx * 0.9, (P.hl - sx) * 0.9);
    const i = pts.findIndex((p) => s(p) >= sx - R), j = pts.findIndex((p) => s(p) > sx + R);
    if (R <= 0 || i < 1 || j < 0) return;
    const at = (v) => { const k = pts.findIndex((p) => s(p) >= v), p = pts[k - 1], q = pts[k], u = (v - s(p)) / Math.max(0.01, s(q) - s(p)); return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, z: p.z + (q.z - p.z) * u }; };
    const A = at(sx - R), C = at(sx), B = at(sx + R), mix = (t, key) => A[key] * (1 - t) * (1 - t) + 2 * C[key] * t * (1 - t) + B[key] * t * t;
    pts.splice(i, j - i, ...Array.from({ length: 9 }, (_, k) => ({ x: mix(k / 8, 'x'), y: mix(k / 8, 'y'), z: mix(k / 8, 'z') })));
  },

  // Ground-level path for surface lifts and belts: riders are dragged along the snow.
  groundLine(P, a, sgn, gauge) {
    const { hl, ux, uz, px, pz } = P, A = P.bendA && this.bendRope(P, a, gauge * sgn, false, 1), B = P.bendB && this.bendRope(P, a, gauge * sgn, false, -1);   // round a bend under the rope
    const s0 = A ? A.s : 0, s1 = B ? B.s : hl, n = Math.max(1, Math.ceil((s1 - s0) / 8)), pts = A ? A.pts.slice(0, -1) : [];
    for (let k = 0; k <= n; k++) { const s = s0 + ((s1 - s0) * k) / n; pts.push({ x: a.x + ux * s + px * gauge * sgn, z: a.z + uz * s + pz * gauge * sgn }); }
    if (B) pts.push(...B.pts.slice(0, -1).reverse());
    return pts.map(({ x, z }) => ({ x, y: Terrain.height(x, z), z }));
  },

  // ---------- the riders' track ----------
  // A drag lift pulls its riders up a prepared track under the uphill rope. It has to be graded: level
  // side to side (or riders slide off it) and free of bumps and steps (or the pull jerks them off).
  TRACK: { step: 5, cross: 0.15, bump: 0.15, half: 2.5 },
  trackOffsets(T) { return T.kind !== 'surface' ? [] : T.dual ? [T.gauge, -T.gauge] : [T.gauge]; },
  // samples along each track: {x, y, z, s, bad} with bad 0 = fine, 1 = leans sideways, 2 = bump or step
  trackCheck(T, P, a) {
    const k0 = this.scale(T), { step, cross, bump } = this.TRACK, half = this.TRACK.half * k0, out = { tracks: [], lean: 0, bumps: 0, worstLean: 0, worstBump: 0 };
    if (!P.hl) return out;
    const n = Math.max(2, Math.ceil(P.hl / step)), ds = P.hl / n;
    for (const off of this.trackOffsets(T).map((o) => o * k0)) {
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const s = k * ds, x = a.x + P.ux * s + P.px * off, z = a.z + P.uz * s + P.pz * off;
        const lean = Math.abs(Terrain.height(x + P.px * half, z + P.pz * half) - Terrain.height(x - P.px * half, z - P.pz * half)) / (2 * half);
        pts.push({ x, y: Terrain.height(x, z), z, s, lean, bad: 0 });
      }
      for (const [q, p] of [[P.bendA, pts[0]], [P.bendB, pts[n]]]) if (q) Object.assign(p, this.metres([this.bendMid(q, off / k0)], k0)[0], { dir: q.b });          // the two sections' tracks meet in the middle of a bend
      const w = Math.max(1, Math.round(10 / ds));                    // grade over 10 m, compared with the next 10 m
      for (let k = 0; k <= n; k++) {
        const p = pts[k];
        if (p.lean > cross && Math.min(p.s, P.hl - p.s) > 6) { p.bad = 1; out.worstLean = Math.max(out.worstLean, p.lean); }     // (at its ends riders get on, off or turn)
        if (k >= w && k + w <= n) {
          const g1 = (p.y - pts[k - w].y) / (w * ds), g2 = (pts[k + w].y - p.y) / (w * ds), d = Math.abs(g2 - g1);
          if (d > bump) { p.bad = 2; out.worstBump = Math.max(out.worstBump, d); }
        }
      }
      for (const p of pts) { if (p.bad === 1) out.lean += ds; else if (p.bad === 2) out.bumps += ds; }
      out.tracks.push(pts);
    }
    return out;
  },
  trackIssues(l, tc) {
    if (l.oldTrack || !tc.tracks.length) return [];
    const k = tc.tracks.length, lean = Math.round(tc.lean / k), bumps = Math.round(tc.bumps / k);
    if (lean < 5 && bumps < 5) return [];
    const what = [];
    if (lean >= 5) what.push(`${lean} m of it leans sideways (up to ${Math.round(tc.worstLean * 100)}%, max ${Math.round(this.TRACK.cross * 100)}%)`);
    if (bumps >= 5) what.push(`${bumps} m has bumps or steps (the slope changes by up to ${Math.round(tc.worstBump * 100)}% in 10 m, max ${Math.round(this.TRACK.bump * 100)}%)`);
    return [`The riders' track isn't graded: ${what.join(' and ')}. Grade it from the lift panel, or with the Terraform tool (Ramp, Smooth).`];
  },
  // the track drawn on the snow: packed grey-blue where it's fine, orange where it leans, red at bumps
  trackMesh(tc) {
    const g = new THREE.Group(), cols = [new THREE.Color(0x7f93ad), new THREE.Color(0xff8a1a), new THREE.Color(0xe0393e)];
    for (const track of tc.tracks) {
      const pts = [];
      for (const p of track) {                             // a point every metre or so, or the snow covers it
        const q = pts[pts.length - 1];
        for (let i = 1; q && i < 4; i++) pts.push({ x: q.x + ((p.x - q.x) * i) / 4, z: q.z + ((p.z - q.z) * i) / 4, bad: q.bad || p.bad });
        pts.push(p);
      }
      const n = pts.length, across = 3, w = 2.2, pos = new Float32Array(n * across * 3), col = new Float32Array(n * across * 3), idx = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = pts[i].dir;
        let dx = d ? d.x : b.x - a.x, dz = d ? d.z : b.z - a.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const c = cols[pts[i].bad];
        for (let c2 = 0; c2 < across; c2++) {
          const o = (c2 / (across - 1) - 0.5) * w, x = pts[i].x - dz * o, z = pts[i].z + dx * o, k = (i * across + c2) * 3;
          pos[k] = x; pos[k + 1] = Terrain.facet(x, z, Terrain.H).y + 0.12; pos[k + 2] = z;
          col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
        }
      }
      for (let i = 0; i < n - 1; i++) for (let c2 = 0; c2 < across - 1; c2++) {
        const a = i * across + c2, b = a + 1, d = a + across, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
      m.renderOrder = 2; m.userData.track = true;
      g.add(m);
    }
    return g;
  },
  // Earthworks that grade the track: a strip along it, just wide enough for the riders and the pylons beside them, to a
  // smoothed copy of its own profile, level side to side, with rounded banks. Station ends keep their height. secs: the line's sections from the bottom up, graded
  // as one strip: with a strip each, the second would spoil the first where they meet at a bend.
  trackGradeOps(secs) {
    const T = secs[0].T, off = T.dual ? 0 : this.gauge(T);
    if (T.kind !== 'surface' || secs.some((l) => !l.profileP)) return [];
    const pts = [];
    for (const { a, profileP: P } of secs) {
      const m = Math.max(2, Math.ceil(P.hl / 5)), last = pts[pts.length - 1];
      for (let k = 0; k <= m; k++) {
        const s = (k * P.hl) / m, x = a.x + P.ux * s + P.px * off, z = a.z + P.uz * s + P.pz * off;
        if (k || !last) pts.push({ x, z }); else { last.x = (last.x + x) / 2; last.z = (last.z + z) / 2; }     // (either side of a bend the track starts a little to the side)
      }
    }
    const n = pts.length - 1, hl = secs.reduce((s, l) => s + l.profileP.hl, 0), ds = hl / n;
    let ys = pts.map((p) => Terrain.height(p.x, p.z));
    const r = Math.max(1, Math.round(12 / ds));
    const bumpy = (v) => { const w = Math.max(1, Math.round(10 / ds)); let m = 0; for (let k = w; k + w <= n; k++) m = Math.max(m, Math.abs((v[k + w] - v[k]) - (v[k] - v[k - w])) / (w * ds)); return m; };
    // spread a pitch that is too steep over the gentler parts: halfway between the highest line under the
    // ground and the lowest one over it that nowhere climb more than g a step
    const rise = Math.abs(ys[n] - ys[0]) / hl, g = Math.max(T.maxGrade * 0.92, rise * 1.01) * ds;
    if (rise < T.maxGrade * EVEN) {
      const lo = ys.slice(), hi = ys.slice(), y0 = ys[0], y1 = ys[n];
      for (let k = 1; k <= n; k++) { lo[k] = Math.min(lo[k], lo[k - 1] + g); hi[k] = Math.max(hi[k], hi[k - 1] - g); }
      for (let k = n - 1; k >= 0; k--) { lo[k] = Math.min(lo[k], lo[k + 1] + g); hi[k] = Math.max(hi[k], hi[k + 1] - g); }
      ys = lo.map((y, k) => clamp((y + hi[k]) / 2, Math.max(y0 - g * k, y1 - g * (n - k)), Math.min(y0 + g * k, y1 + g * (n - k))));
    }
    for (let it = 0; it < 400 && bumpy(ys) > this.TRACK.bump * 0.6; it++) {
      ys = ys.map((_, k) => { const q = Math.min(r, k, n - k); let sum = 0; for (let j = -q; j <= q; j++) sum += ys[k + j]; return sum / (2 * q + 1); });
    }
    return [{ pts: pts.map((p, k) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +ys[k].toFixed(2), c: 0, b: 1.2 })), half: (T.gauge + this.TRACK.half) * this.scale(T), margin: 60, round: 8 }];
  },

  // Surface lifts and carpets can be built on any slope, but fail inspection where it's too steep for them.
  gradeIssues(T, P) {
    if (!T.maxGrade || !P.hl) return [];
    const g = this.maxGroundGrade(P);
    if (g <= T.maxGrade) return [];
    return [`Too steep: ${Math.round(g * 100)}% in places (max ${Math.round(T.maxGrade * 100)}%).` +
      (T.bends ? ' Bend the line across the slope (a traverse) to make it gentler' : ' Move it to gentler ground') +
      (T.kind === 'surface' && Math.abs(P.ground(P.hl) - P.ground(0)) < T.maxGrade * EVEN * P.hl ? ', or grade the track to an even slope.' : '.')];
  },
  maxGroundGrade(P) {
    let g = 0;
    for (let s = 0; s + 20 <= P.hl; s += 10) g = Math.max(g, Math.abs(P.ground(s + 20) - P.ground(s)) / 20);
    return g;
  },

  // ---------- 3D ----------
  initAssets() {
    if (this.M) return;
    const lam = (c, kind = 'plain', o = {}) => Looks.surf(c, kind, o), metal = (c, o = {}) => lam(c, 'galv', { metal: 0.55, env: 0.85, ...o });
    this.M = {
      steel: metal(0x8b929a), sage: metal(0x86997a), mint: lam(0xa6bd92, 'plain', { rough: 0.9 }), crimson: metal(0xb5261e), blue: lam(0x1f5fbf, 'plain', { rough: 0.5 }), olive: metal(0x55644f), oxide: lam(0x55262a, 'plain', { rough: 0.7, metal: 0.25 }), weathered: metal(0x565d64), dark: lam(0x2b2f35, 'plain', { rough: 0.5, metal: 0.3 }), rubber: lam(0x1a1c20, 'plain', { rough: 0.85 }), concrete: lam(0xaaa59c, 'concrete'), roof: lam(0x3d434b, 'ribbed', { snow: 0.86, metal: 0.3 }),
      wood: lam(0x8f6238, 'wood'), darkwood: lam(0x4a3322, 'wood'), wall: lam(0xdcd8cf, 'ribbed', { rough: 0.7 }), edge: lam(0xe2b32a, 'plain', { rough: 0.5 }), marker: lam(0xb82e27), stone: lam(0x8e8a83, 'stone', { snow: 0.5 }), frame: metal(0xc4c9ce),
      hood: lam(0x33477f, 'plain', { transparent: true, opacity: 0.86, side: THREE.DoubleSide, rough: 0.08, metal: 0.3, env: 1.2 }), belt: lam(0x2a2d31, 'plain', { rough: 0.8 }), galv: metal(0xb3bac0), grate: metal(0x6f767d, { snow: 0.25 }), rust: metal(0x6e4a32, { metal: 0.2 }),
      glass: lam(0x8fb4cc, 'plain', { transparent: true, opacity: 0.32, depthWrite: false, rough: 0.04, metal: 0.3, env: 1.4 }),
      glassy: lam(0x6d93ad, 'plain', { transparent: true, opacity: 0.55, rough: 0.05, metal: 0.3, env: 1.4 }),
      tint: lam(0x1a2230, 'plain', { transparent: true, opacity: 0.84, rough: 0.06, metal: 0.35, env: 1.5 }), solar: lam(0x0d1220, 'solar', { rough: 0.25, metal: 0.3, env: 0.9 }), timber: lam(0xc8995c, 'wood'), bronze: lam(0x4b3a33, 'ribbed', { metal: 0.3 }), shell: lam(0xdfe1e1, 'plain', { rough: 0.4, metal: 0.1 }), clad: lam(0x8b939a, 'ribbed', { metal: 0.35 }), block: lam(0xc4c7c6, 'concrete'), slab: lam(0xaaa59c, 'concrete', { snow: 0.8 }), smooth: lam(0xb4b1aa, 'plain', { rough: 0.9 }), worn: lam(0x86827a, 'plain', { rough: 0.95 }),
      cable: new THREE.LineBasicMaterial({ color: 0x15171a }),
      ropeMesh: metal(0x3a3e44, { rough: 0.6 }), trackRope: metal(0x6b5e52, { rough: 0.6 }), haulRope: metal(0x7d838b),
      exitSign: this.exitSigns(), pad: lam(0x1f5fbf, 'plain', { rough: 0.8 }), platter: lam(0xc0392b), bank: lam(0xe6ebf0, 'plain', { rough: 0.95, side: THREE.DoubleSide }),
      sage: lam(0x7d9e7a, 'plain', { rough: 0.5, metal: 0.2 }), moss: lam(0x26402f, 'plain', { rough: 0.55, metal: 0.2 }), lime: lam(0x3c9632, 'plain', { rough: 0.45, metal: 0.2 }), tank: lam(0x0f5c3a, 'plain', { rough: 0.35, metal: 0.2 }),
      dusk: lam(0x75878f, 'plain', { rough: 0.5, metal: 0.15 }), slate: lam(0x424c52, 'plain', { rough: 0.5, metal: 0.15 }), orange: lam(0xd8531d, 'plain', { rough: 0.85 }), exit: lam(0x1d8a54, 'plain', { rough: 0.6 }),
      station: {},
    };
    for (const k in LIFT_TYPES) this.M.station[k] = lam(LIFT_TYPES[k].station, 'plain', { rough: 0.45, metal: 0.15 });
    this.shared = new Set([...Object.values(this.M).filter((m) => m && m.isMaterial), ...Object.values(this.M.station)]);
  },

  // carrier models hang from the grip at y = 0, travel along +z. White parts take the lift's colour (see makeCarrierMeshes).
  carrierGeometry(model, far = 0) {                   // far: see coarse()
    const parts = [], C = new THREE.Color();
    const part = (geo, color, x, y, z) => {
      geo.translate(x, y, z);
      if (far && !(geo = coarse(geo, far))) return;
      const g = geo.index ? geo.toNonIndexed() : geo;
      const n = g.attributes.position.count, col = new Float32Array(n * 3), fin = new Float32Array(n * 2);
      const f = FINISH[color === GLASS ? 'glass' : color === METAL ? 'metal' : color === DARK ? 'dark' : 'paint'];
      C.set(color);
      for (let i = 0; i < n; i++) { col[3 * i] = C.r; col[3 * i + 1] = C.g; col[3 * i + 2] = C.b; fin[2 * i] = f[0]; fin[2 * i + 1] = f[1]; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('fin', new THREE.BufferAttribute(fin, 2));
      parts.push(g);
    };
    const box = (w, h, d, x, y, z, c) => part(new THREE.BoxGeometry(w, h, d), c, x, y, z);
    const seg3 = (p1, p2, r, c) => {                   // a round bar from p1 to p2
      const d = new THREE.Vector3(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      part(g, c, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
    };
    const PAINT = 0xffffff, GLASS = 0x42586a, DARK = 0x2b2f35, METAL = 0x8a9099;
    const rollers = (x, zs, r, c) => {                 // wheels on a rope at x (y = 0), two to a bogie, two bogies to a balancer and so on; returns the top
      const wheel = (rr, wide, z, col) => part(new THREE.CylinderGeometry(rr, rr, wide, 14).rotateZ(Math.PI / 2), col, x, r, z);
      for (const z of zs) { wheel(r, 0.09, z, DARK); wheel(r * 0.4, 0.14, z, METAL); }
      let at = zs, y = r;
      while (at.length > 1) {
        const up = y + r * 0.95, next = [];
        for (let i = 0; i < at.length; i += 2) {
          const a = at[i], b = i + 1 < at.length ? at[i + 1] : a;
          for (const z of [a, b]) seg3([x, y, z], [x, up, z], r * 0.2, c);
          box(r * 0.5, r * 0.4, b - a + r * 0.6, x, up, (a + b) / 2, c);
          next.push((a + b) / 2);
        }
        at = next; y = up;
      }
      return y;
    };
    const hang3s = (pts, r = 0.085, z = 0) =>          // one curved tube: down past the pylon and back in to the roof
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z))), 28, r, 7, false), DARK, 0, 0, 0);
    const GALV = 0xa9b1b9;                              // galvanised steel, bright as in daylight
    const gooseneck = (cap) => {                           // a T-bar's clamp and the bent arm that carries its spring box past sheaves and wheels: out to -x, away from the big wheels' middles
      box(0.044, 0.05, 0.16, 0, 0.008, 0, DARK);
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(TBAR_ARM.map(([x, y]) => new THREE.Vector3(x, y, 0))), 14, 0.024, 6, false), GALV, 0, 0, 0);
      if (cap) { const g = new THREE.CylinderGeometry(0.05, 0.05, 0.26, 10, 1, false, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); part(g, GALV, 0, 0.032, 0); }      // lifts a pinned wheel's pins
    };
    // a 3S cabin's arm: one light box beam in an S, out past the pylon's saddles and back in to a wide foot on the roof
    const arm3s = (top, c = GALV, angular) => {
      if (angular) {                                    // flat steel sections, bent sharply, after the photos
        const STEEL = 0x767e86, pts = [[-0.65, 0.2], [-1.0, -0.35], [-1.0, -2.0], [-0.45, top + 0.5], [0, top + 0.14]];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], g = new THREE.BoxGeometry(0.22, Math.hypot(x1 - x0, y1 - y0) + 0.14, 0.34);
          g.rotateZ(Math.atan2(x0 - x1, y1 - y0)); part(g, STEEL, (x0 + x1) / 2, (y0 + y1) / 2, 0);
        }
      } else {
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.65, 0.2], [-0.84, 0.03], [-0.93, -0.5], [-0.93, -1.75], [-0.74, -2.35], [-0.2, top + 0.42], [0, top + 0.2], [0, top]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 34, 0.15, 4, false).toNonIndexed();
      g.computeVertexNormals(); part(g, c, 0, 0, 0);
      }
      box(0.34, 0.16, 0.34, -0.66, 0.2, 0, DARK);                                              // the pivot
      box(0.7, 0.12, 1.5, 0, top + 0.06, 0, c); for (const z of [-0.7, 0.7]) box(1.5, 0.1, 0.16, 0, top + 0.05, z, c);
    };
    // a big tramway's hanger, after photos (Dachstein, Klein Matterhorn): a straight lattice mast beside the track ropes, narrow
    // under the carriage, wide on the roof, with a neck bent over to the pivot. zT / zB: half its width at top and foot
    const mast = (top, zT, zB, c, r, n = 6, open = false, x0 = -1.38) => {      // open: a plain ladder, rungs and no bracing
      const w = 0.13, yT = -0.55, xp = x0 + 0.41, at = (u) => [yT + (top - yT) * u, zT + (zB - zT) * u];
      for (const sx of [-w, w]) for (const sz of [-1, 1]) seg3([x0 + sx, yT, sz * zT], [x0 + sx, top, sz * zB], r * 1.5, c);
      for (let k = 0; k <= n; k++) {
        const [y, z] = at(k / n);
        for (const sz of [-1, 1]) box(2 * w, r * 1.6, r * 1.6, x0, y, sz * z, c);
        for (const sx of [-w, w]) {
          box(r * 1.6, r * 1.8, 2 * z, x0 + sx, y, 0, c);
          if (k < n && !open) { const [y2, z2] = at((k + 1) / n), f = k % 2 ? 1 : -1; seg3([x0 + sx, y, f * z], [x0 + sx, y2, -f * z2], r * 0.8, c); }
        }
      }
      for (const sz of [-1, 1]) { seg3([xp, 0.3, sz * zT], [x0 + 0.02, 0.05, sz * zT], r * 2, c); seg3([x0 + 0.02, 0.05, sz * zT], [x0, yT, sz * zT], r * 2, c); }
      for (const z of [-zB, zB]) box(2.9, 0.16, 0.2, -0.1, top + 0.02, z, c);                 // its feet run across the roof
      for (const x of [x0, 1.2]) box(0.2, 0.14, 2 * zB, x, top + 0.02, 0, c);
    };
    // a detachable grip, after Doppelmayr's drawing (EP 0 355 084 A1, fig. 2), from the rope outwards: the jaw, hooked over the
    // rope from above so that it drops away when the jaw opens; the wheels that run on a station's rail; the body with its two
    // springs, and on it the plate the tyres roll on; the lever with the roller that opens the jaw. A fixed grip: jaw and body.
    const grip = (det) => {
      const wheel = (r, x, y, z) => part(new THREE.CylinderGeometry(r, r, 0.045, 10).rotateZ(Math.PI / 2), DARK, x, y, z);
      box(0.1, 0.03, 0.34, -0.01, 0.07, 0, METAL); box(0.04, 0.12, 0.34, -0.085, 0.025, 0, METAL); box(0.2, 0.13, 0.24, -0.26, 0.03, 0, DARK);
      if (!det) return;
      box(0.13, 0.03, 0.5, -0.2, 0.115, 0, METAL); box(0.03, 0.05, 0.56, -0.172, 0, 0, METAL);
      for (const z of [-0.17, 0.17]) { part(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), 0xb03a2c, -0.3, 0.02, z); wheel(0.055, -0.135, -0.02, z * 1.35); }
      seg3([-0.35, 0.06, 0], [-0.36, 0.16, 0], 0.022, METAL); wheel(0.04, -0.36, 0.16, 0);
    };
    // a cushion: a box with rounded edges
    const rrBox = (w, h, d, r, x, y, z, c, tilt = 0) => {
      const q = Math.min(r, Math.min(w, h) / 2 - 0.001), S = new THREE.Shape(), a = w / 2, b = h / 2;
      S.moveTo(-a + q, -b); S.lineTo(a - q, -b); S.quadraticCurveTo(a, -b, a, -b + q); S.lineTo(a, b - q); S.quadraticCurveTo(a, b, a - q, b); S.lineTo(-a + q, b); S.quadraticCurveTo(-a, b, -a, b - q); S.lineTo(-a, -b + q); S.quadraticCurveTo(-a, -b, -a + q, -b);
      const g = new THREE.ExtrudeGeometry(S, { depth: Math.max(0.01, d - 0.04), bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 3 }); g.translate(0, 0, -(d - 0.04) / 2); if (tilt) g.rotateX(tilt); part(g, c, x, y, z);
    };
    // A cabin's body: a rounded rectangle in plan, lofted through heights, so the walls curve in towards roof
    // and floor. o: w, h, d (outside), top (roof edge), r (corner radius), lo/hi (window band, share of the
    // height), foot/head (how much narrower the floor and the roof are), sides/ends (window posts, share of
    // the half length), door (half width of the double doors in the sides; 0: none), low/post/roof/belt (colours).
    const body = (o) => {
      const { w, h, d, top, r = 0.3, lo = 0.4, hi = 0.88, foot = 0.86, head = 0.86, sides = [], ends = [], door = 0.4, low = PAINT, post = PAINT, roofC = 0xd3d8dd, belt = null, waist = 0.34, glaze = GLASS } = o;
      const hw = w / 2, hd = d / 2, G = 0.035, plan = [];                          // plan: [x, z, what the strip from here to the next point is]
      // one side from corner to corner: strips of glass between posts, a dark rubber seal along each edge
      const side = (half, posts, isSide) => {
        const cut = [], a0 = -(half - r), a1 = half - r, pw = 0.05, marks = [];
        for (const p of posts) marks.push([p * half, pw, 'post']);
        if (isSide && door) marks.push([-door, 0.03, 'post'], [0, 0.018, 'seam'], [door, 0.03, 'post']);
        marks.sort((p, q) => p[0] - q[0]);
        let at = a0; cut.push([at, 'post']); at += 0.03;
        for (const [m, half2, what] of marks.concat([[a1 - 0.03, 0, 'end']])) {
          const b = m - half2;
          if (b - at > 4 * G) { cut.push([at, 'seal'], [at + G, 'win'], [b - G, 'seal']); }
          if (what === 'end') { cut.push([b, 'post']); break; }
          cut.push([b, what]); at = m + half2;
        }
        return cut;
      };
      const arc = (cx, cz, a) => { for (let k = 0; k < 5; k++) { const t = a + (k / 5) * (Math.PI / 2); plan.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r, 'corner', k]); } };
      for (const [u, t] of side(hd, sides, true)) plan.push([hw, u, t]); arc(hw - r, hd - r, 0);
      for (const [u, t] of side(hw, ends, false)) plan.push([-u, hd, t, 'end']); arc(-hw + r, hd - r, Math.PI / 2);
      for (const [u, t] of side(hd, sides, true)) plan.push([-hw, -u, t]); arc(-hw + r, -hd + r, Math.PI);
      for (const [u, t] of side(hw, ends, false)) plan.push([u, -hd, t, 'end']); arc(hw - r, -hd + r, Math.PI * 1.5);
      const bulge = (u) => (u < waist ? foot + (1 - foot) * Math.sin(((u / waist) * Math.PI) / 2) : 1 - (1 - head) * (1 - Math.cos((((u - waist) / (1 - waist)) * Math.PI) / 2)));
      const g = G / h, sill = Math.min(waist * 0.7, lo - 0.09), rows = [[0, 'low'], [sill * 0.5, 'low'], [sill, 'low'], [lo - 0.07, belt ? 'belt' : 'low'], [lo - g, 'seal'], [lo, 'win'], [lo + (hi - lo) * 0.33, 'win'], [lo + (hi - lo) * 0.66, 'win'], [hi, 'seal'], [hi + g, 'head'], [0.955, 'edge'], [0.985, 'edge'], [1, 'edge']];
      const ring = rows.map(([u], k) => { const s = bulge(u) * [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.97, 0.9][k], y = top - h + u * h; return plan.map(([x, z]) => [x * s, y, z * (1 + (s - 1) * 0.6)]); });
      const buckets = new Map(), n = plan.length, all = [];
      const paint = (row, strip, q) => (row === 'win' || row === 'seal' ? (strip === 'win' ? (row === 'win' ? glaze : DARK) : strip === 'seal' || strip === 'seam' ? DARK : strip === 'corner' && o.wrap ? (q === 2 ? PAINT : row === 'win' ? glaze : DARK) : post)
        : row === 'edge' ? roofC : strip === 'seam' ? DARK : row === 'belt' ? belt : row === 'low' ? low : post);
      const ids = [];
      for (const rr0 of ring) for (const p of rr0) all.push(...p);
      for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < n; k++) {
        const [, , strip, q] = plan[k], c = paint(rows[i][1], strip, q), a = i * n + k, b = i * n + ((k + 1) % n); ids.push(a, a + n, b, b, a + n, b + n);
        if (!buckets.has(c)) buckets.set(c, []); buckets.get(c).push(ids.length - 6);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); geo.setIndex(ids); geo.computeVertexNormals();
      const P = geo.attributes.position, N = geo.attributes.normal;
      for (const [c, list] of buckets) {                                          // one piece per colour, keeping the smooth normals of the whole
        const pos = [], nor = []; for (const at of list) for (let q = 0; q < 6; q++) { const v = ids[at + q]; pos.push(P.getX(v), P.getY(v), P.getZ(v)); nor.push(N.getX(v), N.getY(v), N.getZ(v)); }
        const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); part(m, c, 0, 0, 0);
      }
      const cap = (rg, up, c) => { const pos = []; let y = rg[0][1] + (up ? 0.05 : 0); for (let k = 0; k < n; k++) { const a = rg[k], b = rg[(k + 1) % n], m = [0, y, 0]; pos.push(...(up ? [...m, ...b, ...a] : [...m, ...a, ...b])); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.computeVertexNormals(); m.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); part(m, c, 0, 0, 0); };
      cap(ring[ring.length - 1], true, roofC); cap(ring[0], false, 0x3a3f46);
    };
    // skis standing in the racks on a cabin's doors, either side of where they meet
    const skiRacks = (w, h, top, zs) => {
      const y0 = top - h * 0.86, cols = [0xc23b2e, 0x2d62b0, 0xe0b52e, 0x2f8a57, 0xdedede, 0x33363c]; let k = 0;
      for (const x of [-1, 1]) for (const z of zs) {
        for (const y of [y0 + 0.08, y0 + 0.45]) { box(0.1, 0.035, 0.3, x * (w / 2 + 0.05), y, z, METAL); }
        box(0.1, 0.03, 0.3, x * (w / 2 + 0.05), y0, z, METAL);
        for (const u of [-0.09, 0, 0.09]) if ((k++ * 7) % 5 < 3) for (const s of [-0.014, 0.014]) box(0.035, 1.5, 0.022, x * (w / 2 + 0.055), y0 + 0.77, z + u + s, cols[(k * 5) % 6]);
      }
    };
    const shell = (w, h, d, top) => {
      body({ w, h, d, top, r: 0.3, lo: 0.34, hi: 0.91, sides: [], ends: w > 2 ? [0] : [], door: d * 0.25, belt: 0x2c3a4e, foot: 0.84, head: 0.84 });
      skiRacks(w * 0.98, h, top, [-d * 0.13, d * 0.13]);
      box(w * 0.7, 0.05, d * 0.62, 0, top + 0.05, 0, 0xb8bec4);                             // roof hatch and its rails
      for (const x of [-w * 0.3, w * 0.3]) box(0.05, 0.06, d * 0.72, x, top + 0.08, 0, METAL);
      box(w * 0.55, 0.1, d * 0.6, 0, top - h - 0.05, 0, 0x3a3f46);                            // underbody
      for (const z of [-1, 1]) box(w * 0.5, 0.06, 0.06, 0, top - h + 0.1, z * d * 0.46, 0x3a3f46);   // bumpers
    };
    // the hanger: one bent tube down the outer side of the wheels (-x on both tracks; the pylons hold the
    // wheels from the inner side), back in over the middle of the carrier
    const hangTube = (len) => {
      const hang = new THREE.CatmullRomCurve3([[-0.24, 0], [-0.31, -0.16], [-0.36, -0.42], [-0.36, -len * 0.55], [-0.22, -len * 0.82], [0, -len]]
        .map(([x, y]) => new THREE.Vector3(x, y, 0)));
      part(new THREE.TubeGeometry(hang, 22, 0.055, 7, false), METAL, 0, 0, 0);
    };
    const cabin = (w, h, d, hanger) => {
      grip(true);
      hangTube(hanger);
      for (const x of [-0.3, 0.3]) box(0.07, 0.07, d * 0.62, x, -hanger - 0.01, 0, METAL);  // frame on the roof
      for (const z of [-0.26, 0, 0.26]) box(0.67, 0.06, 0.07, 0, -hanger, z * d, METAL);
      shell(w, h, d, -hanger - 0.12);
    };
    // a barrel-shaped cabin under a hanger hooked like a C, after the Leitner photos
    const egg = (w, h, d, hanger) => {
      grip(true);
      const hook = new THREE.CatmullRomCurve3([[-0.24, 0], [-0.62, -0.1], [-0.92, -0.55], [-0.9, -1.15], [-0.55, -hanger + 0.8], [-0.18, -hanger + 0.55], [0, -hanger + 0.45]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      part(new THREE.TubeGeometry(hook, 26, 0.075, 8, false), METAL, 0, 0, 0);
      const top = -hanger - 0.1, yc = top - h / 2, a = w / 2, b = d / 2;
      const band = (pts, c) => part(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, (y * h) / 2)), 24).scale(a, 1, b), c, 0, yc, 0);
      seg3([0, -hanger + 0.5, 0], [0, top, 0], 0.13, METAL); box(0.34, 0.1, 0.34, 0, -hanger + 0.45, 0, DARK);   // the neck, upright on the roof
      const glass = [[0.98, -0.58], [1, -0.22], [1.02, 0.15], [0.97, 0.48], [0.84, 0.76]];
      band([[0.01, -1], [0.66, -0.98], [0.9, -0.86], [0.98, -0.58]], PAINT);
      band(glass, GLASS);
      band([[0.84, 0.76], [0.66, 0.9], [0.35, 0.98], [0.01, 1]], PAINT);
      for (let k = 0; k < 8; k++) {
        const t = ((k + 0.5) / 8) * 2 * Math.PI, c = new THREE.CatmullRomCurve3(glass.map(([r, y]) => new THREE.Vector3((r + 0.012) * Math.sin(t) * a, yc + (y * h) / 2, (r + 0.012) * Math.cos(t) * b)));
        part(new THREE.TubeGeometry(c, 8, 0.035, 5, false), DARK, 0, 0, 0);
      }
      for (const [r, y] of [[0.985, -0.58], [0.84, 0.76], [0.91, -0.85]]) part(new THREE.TorusGeometry(r, 0.03, 6, 28).rotateX(Math.PI / 2).scale(a, 1, b), DARK, 0, yc + (y * h) / 2, 0);
      box(w * 0.4, 0.08, d * 0.4, 0, top + 0.01, 0, DARK);                                     // the roof mount
      skiRacks(w * 0.98, h, top, [-d * 0.13, d * 0.13]);
    };
    if (model.startsWith('chair')) {
      // After photos: the hanger ends in a joint on the bail, one bent tube that arches over the riders' heads, comes
      // down either side and runs forward under the seat as the frame. Cushions one by one, a restraining bar with
      // footrests that swings down from the bail. The old single and double have a slatted seat and a slimmer frame,
      // and the single's bail comes down on one side only. Grips that never let go (up to 'chair4f') are plain.
      const seats = parseInt(model.slice(5), 10), w = seats * 0.62 + 0.2, hw = w / 2, slats = seats <= 2, fixed = seats <= 3 || model === 'chair4f', wide = seats >= 6, R = slats ? 0.03 : 0.042, zb = -0.3, yt = -1.98, ys = -3.22;
      const bend = (pts, r, c, n = 24) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), n, r, 5, false), c, 0, 0, 0);
      const yj = wide ? yt + 0.28 : -2;
      grip(!fixed); hangTube(-yj + 0.02); box(0.16, 0.2, 0.24, 0, yj, -0.08, DARK);                                    // joint with its damper
      seg3([0, yj, -0.05], [0, wide ? yj : yt, zb], 0.05, PAINT);
      if (wide) {                                 // a bubble chair's wide yoke: a flat triangle out to rubber mounts on the bail's shoulders
        const a = hw - 0.5, tri = new THREE.Shape([[-a, yt], [-a, yt + 0.12], [-0.14, yt + 0.4], [0.14, yt + 0.4], [a, yt + 0.12], [a, yt], [0, yt + 0.14]].map((p) => new THREE.Vector2(...p)));
        part(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), DARK, 0, 0, zb - 0.06);
        for (const s of [-1, 1]) box(0.2, 0.22, 0.22, s * a, yt + 0.03, zb, DARK);
      }
      const half = (s) => [[0, yt, zb], [s * Math.max(0.05, hw - 0.42), yt, zb], [s * (hw - 0.12), yt - 0.09, zb], [s * hw, yt - 0.38, zb], [s * hw, ys + 0.32, zb - 0.02], [s * hw, ys + 0.02, zb + 0.08], [s * hw, ys - 0.06, 0.1], [s * hw, ys - 0.05, 0.36]];
      const sides = seats === 1 ? [-1] : [-1, 1];
      for (const s of sides) {
        bend(half(s), R, PAINT);
        bend([[s * hw, ys + 0.42, zb], [s * hw, ys + 0.36, 0.05], [s * hw, ys + 0.3, 0.3], [s * hw, ys + 0.02, 0.36]], R * 0.75, PAINT, 16);   // armrest
      }
      for (const z of [-0.2, 0.3]) seg3([-hw, ys - 0.06, z], [hw, ys - 0.06, z], R * 0.8, PAINT);
      seg3([-hw, ys + 0.62, zb - 0.05], [hw, ys + 0.62, zb - 0.05], R * 0.7, PAINT);
      const SEAT = seats === 6 ? 0x8e1f1c : 0x25282d;
      for (let k = 0; k < seats; k++) {
        const x = (k - (seats - 1) / 2) * 0.62;
        if (slats) { for (const z of [-0.18, -0.04, 0.1, 0.24]) box(0.6, 0.035, 0.11, x, ys, z, 0x6d4a2c); for (const y of [0.24, 0.4, 0.56]) box(0.6, 0.1, 0.035, x, ys + y, zb + 0.01, 0x6d4a2c); continue; }
        rrBox(0.57, 0.1, 0.52, 0.05, x, ys + 0.02, 0.06, SEAT); rrBox(0.57, 0.62, 0.09, 0.05, x, ys + 0.4, zb + 0.03, SEAT, -0.12);
        if (seats === 4) box(0.36, 0.16, 0.02, x, ys + 0.62, zb - 0.05, 0x3a3f46);
      }
      if (!slats) { box(w - 0.1, 0.5, 0.03, 0, ys + 0.4, zb - 0.06, 0x3a3f46); box(w - 0.1, 0.04, 0.5, 0, ys - 0.05, 0.05, 0x3a3f46); }        // shells behind and under the cushions
      // the bar, down, with a footrest for each pair
      const yb = ys + 0.42, zf = 0.52, yf = -3.66;
      for (const s of sides) bend([[s * (hw - 0.02), yt - 0.55, zb], [s * (hw - 0.03), yb + 0.35, 0.05], [s * (hw - 0.06), yb + 0.04, 0.42], [s * (hw - 0.2), yb, zf]], R * 0.65, METAL, 18);
      seg3([-hw + 0.18, yb, zf], [hw - 0.18, yb, zf], R * 0.75, DARK);
      const rests = Math.ceil(seats / 2), gap = (seats * 0.62) / rests, reach = Math.min(0.42, gap / 2 - 0.03);
      for (let k = 0; k < rests; k++) {
        const x = (k - (rests - 1) / 2) * gap;
        seg3([x, yb, zf], [x, yf + 0.03, 0.64], R * 0.6, METAL); seg3([x - reach, yf, 0.64], [x + reach, yf, 0.64], 0.028, METAL);
        for (const u of [0.12 - reach, reach - 0.12]) box(0.2, 0.03, 0.12, x + u, yf + 0.01, 0.64, DARK);
      }
    } else if (model === 'cabin6') egg(1.8, 2.1, 1.75, 2.1);
    else if (model === 'gondola') egg(2.05, 2.2, 1.95, 2.15);
    else if (model === 'cabin10') cabin(2.2, 2.25, 2.05, 2.3);
    else if (model === 'funitelCar') {
      // A funitel's two carriages, after Jasná: on each rope (x = ±rx, y = 0) a bar along it with a grip at
      // each end (four grips in all), and under the bar's middle, close to the rope, the joint the cabin's
      // arm hangs from. Drawn apart from the cabin: the bars lie along the ropes' slope, turning on the
      // joints (on the line across them through the origin, near enough), while the cabin hangs plumb.
      const S = carScale('funitel'), rx = T_FUNI_RX / S, CAR = 0xc2c8cd, zg = 0.85;
      for (const sx of [-1, 1]) {
        const x = sx * rx, xj = sx * (rx - 0.2);
        for (const z of [-zg, zg]) {
          box(0.1, 0.03, 0.5, x - sx * 0.01, 0.07, z, METAL); box(0.04, 0.12, 0.5, x - sx * 0.085, 0.025, z, METAL);   // the jaw, hooked over the rope from the inner side
          box(0.14, 0.2, 0.5, x - sx * 0.17, -0.03, z, DARK);
        }
        // all of it beside the rope, so it passes the pylons' wheels, which carry the rope from below
        box(0.16, 0.14, 2 * zg + 0.3, x - sx * 0.2, -0.2, 0, CAR);                            // the bar along the rope
        box(0.12, 0.1, 0.5, x - sx * 0.2, -0.08, -zg - 0.2, METAL);                          // its end caps
        box(0.12, 0.1, 0.5, x - sx * 0.2, -0.08, zg + 0.2, METAL);
        part(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10).rotateZ(Math.PI / 2), METAL, xj, -0.3, 0);   // the joint
        box(0.16, 0.04, 2 * zg, x - sx * 0.28, 0.11, 0, METAL); for (const z of [-0.5, 0.5]) box(0.1, 0.32, 0.12, x - sx * 0.23, -0.06, z, CAR);   // what a station's tyres roll on
      }
    } else if (model === 'funitel') {
      // the funitel cabin, hanging plumb from its two carriages' joints (funitelCar): wide, low and mostly glass,
      // close under the ropes on a short thick arm each side that parts into a front and a back foot
      const S = carScale('funitel'), rx = T_FUNI_RX / S, w = 2.7, h = 2.05, d = 3.0, roof = -1.05, CAR = 0xc2c8cd;
      for (const sx of [-1, 1]) {
        const xj = sx * (rx - 0.2), xa = sx * (w / 2 - 0.5), yk = roof + 0.3;
        seg3([xj, -0.3, 0], [xa, yk, 0], 0.16, CAR);                                          // down and in from the joint
        for (const z of [-0.75, 0.75]) {
          seg3([xa, yk, 0], [xa, roof + 0.02, z], 0.13, CAR);                                // the two feet
          box(0.45, 0.12, 0.4, xa, roof + 0.02, z, CAR);
        }
      }
      body({ w, h, d, top: roof - 0.08, r: 1, wrap: true, post: 0x1e2126, roofC: PAINT, lo: 0.22, hi: 0.93, sides: [], ends: [0], door: 0.5, belt: 0x2c3a4e, foot: 0.72, head: 0.76 });
      box(w * 0.55, 0.1, d * 0.6, 0, roof - h - 0.13, 0, 0x3a3f46);                          // underbody
      for (const z of [-0.9, 0, 0.9]) box(0.12, 0.12, 0.12, 0, roof - h - 0.24, z, DARK);    // the little feet under the floor
    }
    else if (model === 'cabin2s' || model === 'cabin2sK') {
      // hangs plumb from its carriage's pivot (cabin2sCar), one hanger curving out round the haul rope to the roof
      const top = -3.22, h = 2.4;
      const hang = new THREE.CatmullRomCurve3([[-0.4, 0], [-0.62, -0.28], [-0.72, -1.9], [-0.55, -2.65], [-0.2, -2.9], [0, -3.02], [0, top]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      part(new THREE.TubeGeometry(hang, 24, 0.075, 7, false), GALV, 0, 0, 0);
      box(0.5, 0.12, 0.9, 0, top + 0.05, 0, DARK);                                     // the roof mount
      const tube = (pts, r, c, closed = false) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed), pts.length * 5, r, 6, closed), c, 0, 0, 0);
      if (model === 'cabin2s') {
        // after the Nebelhornbahn: dark glass all round, black below, and a frame in the lift's colour round each end that bulges out half way up
        const w = 2.2, d = 2.7, bot = top - h, y = (f) => bot + f * h, x = w / 2;
        body({ w, h, d, top, r: 0.16, lo: 0.3, hi: 0.9, sides: [], ends: [0], door: 0.6, low: 0x1c1e22, post: 0x1c1e22, roofC: 0x3a4048, belt: 0x0c0d0f, waist: 0.32, foot: 0.92, head: 0.92 });
        for (const z of [-d / 2, d / 2]) {
          tube([[-x + 0.25, y(0.98), z], [x - 0.25, y(0.98), z], [x, y(0.86), z], [x + 0.07, y(0.5), z], [x, y(0.14), z], [x - 0.25, y(0.02), z], [-x + 0.25, y(0.02), z], [-x, y(0.14), z], [-x - 0.07, y(0.5), z], [-x, y(0.86), z]], 0.075, PAINT, true);
          box(1.5, 0.09, 0.05, 0, y(0.33), z + Math.sign(z) * 0.03, 0x0c0d0f);          // the grab rail
        }
      } else {
        // after the Kreuzeckbahn: a silver egg with big windows between slim posts
        const SILVER = 0xc9ced4, yc = top - h / 2, wide = 0.95, long = 1.08;
        const band = (pts, c) => part(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32).scale(wide, 1, long), c, 0, yc, 0);
        const glass = [[1.27, -0.35], [1.27, 0.05], [1.19, 0.5], [1.04, 0.8]];
        band([[0.01, -1.2], [0.75, -1.18], [1.05, -1.05], [1.21, -0.72], [1.27, -0.35]], SILVER);
        band(glass, GLASS);
        band([[1.04, 0.8], [0.8, 1.05], [0.45, 1.17], [0.01, 1.2]], SILVER);
        for (let k = 0; k < 8; k++) {
          const a = ((k + 0.5) / 8) * 2 * Math.PI;
          tube(glass.map(([r, y]) => [(r + 0.01) * Math.sin(a) * wide, yc + y, (r + 0.01) * Math.cos(a) * long]), 0.04, SILVER);
        }
        for (const [r, y, t, c] of [[1.27, -0.35, 0.035, METAL], [1.04, 0.8, 0.03, METAL], [1.17, -0.8, 0.035, 0x1d4e9e], [0.8, -1.17, 0.045, DARK]])
          part(new THREE.TorusGeometry(r, t, 6, 32).rotateX(Math.PI / 2).scale(wide, 1, long), c, 0, yc + y, 0);
        for (const s of [-1, 1]) box(0.05, 0.11, 0.9, s * (1.27 * wide + 0.02), yc - 0.45, 0, 0x15171b);   // the door handles
      }
    } else if (model === 'cabin3s') {
      // hangs plumb from its carriage (cabin3sCar), the hanger on the outer side (-x) so it passes outside
      // the pylon's saddles and crossarm
      arm3s(-3.18);
      // panoramic cabin: rounded ends, glazing almost floor to roof between painted corner pillars
      body({ w: 2.75, h: 2.35, d: 3.6, top: -3.22, r: 0.55, lo: 0.3, hi: 0.86, sides: [-0.62, 0.62], ends: [0], door: 0.6, belt: 0x2c3a4e, foot: 0.86, head: 0.84, roofC: 0x2c3a4e });
      box(1.9, 0.08, 2.5, 0, -3.13, 0, 0x3a4350); for (const x of [-0.8, 0.8]) box(0.06, 0.1, 2.6, x, -3.08, 0, METAL);
      box(2.0, 0.12, 2.8, 0, -5.62, 0, 0x3a3f46);
    } else if (model === 'cabin3sA' || model === 'cabin3sZ') {
      // After photos of the Eisgrat (A) and Matterhorn glacier (Z) cabins: black glass all round, the two ends framed in
      // the lift's colour (A: a broad frame; Z: a slim one, and a rail in that colour along the floor)
      const w = 2.75, h = 2.35, d = 3.6, top = -3.22, bot = top - h, Z = model === 'cabin3sZ', INK = 0x15171b;
      arm3s(top + 0.04, GALV, true);
      const r = 0.4;
      body({ w, h, d, top, r, lo: Z ? 0.2 : 0.16, hi: 0.9, sides: [], ends: [], door: 0, low: INK, post: INK, waist: 0.4, foot: 0.95, head: 0.95, roofC: 0x2a2e34 });
      const hw = w / 2, x1 = hw - 0.07, y0 = bot + 0.12, y1 = top - 0.1, R = 0.45;          // the frame: round the end, lying on the walls
      for (const sz of [-1, 1]) {
        const on = (x, y) => { const u = Math.max(0, Math.abs(x) - (hw - r)); return new THREE.Vector3(x, y, sz * (d / 2 - r + Math.sqrt(Math.max(0, r * r - u * u)) - 0.02)); };
        const at = [];
        for (const [cx, cy, a] of [[x1 - R, y1 - R, 0], [R - x1, y1 - R, 1], [R - x1, y0 + R, 2], [x1 - R, y0 + R, 3]]) {
          for (let k = 0; k <= 6; k++) { const t = (a + k / 6) * (Math.PI / 2); at.push(on(cx + R * Math.cos(t), cy + R * Math.sin(t))); }
          if (a % 2 === 0) for (const f of [0.25, 0.5, 0.75]) at.push(on((x1 - R) * (1 - 2 * f) * (a ? -1 : 1), a ? y0 : y1));
        }
        part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at, true), 90, Z ? 0.075 : 0.12, 8, true), PAINT, 0, 0, 0);
      }
      box(w * 0.7, 0.12, d * 0.7, 0, bot - 0.04, 0, 0x3a3f46);
    } else if (model === 'tramA' || model === 'tramZ') {
      // Other tramway cabins, floor at the same height. A: large Austrian cabin, glass almost from floor to
      // roof. Z: Klein Matterhorn: long, rounded ends, a window band between painted panels.
      const A = model === 'tramA', w = 3.8, d = A ? 6.6 : 7.2, bot = -8.05, h = A ? 3.2 : 2.9, top = bot + h;
      mast(top, A ? 0.3 : 0.36, A ? 0.95 : 1.3, GALV, A ? 0.075 : 0.05, A ? 5 : 7);
      const n = A ? 4 : 5, sides = []; for (let k = 1; k < n * 2; k++) { const u = -1 + k / n; if (Math.abs(u * d) / 2 > 0.95) sides.push(u); }
      body({ w, h, d, top, r: A ? 0.28 : 0.75, lo: A ? 0.16 : 0.42, hi: 0.88, sides, ends: [-0.4, 0, 0.4], door: 0.85, post: DARK, belt: A ? null : 0xe8e8e4, waist: A ? 0.12 : 0.34, foot: A ? 0.92 : 0.86, head: 0.93, roofC: METAL });
      box(w * 0.8, 0.14, d * 0.84, 0, bot - 0.06, 0, 0x2b2f35);
      for (const sx of [-1, 1]) { box(0.05, 0.05, d * 0.8, sx * w * 0.42, top + 0.38, 0, METAL); for (const z of [-0.4, 0, 0.4]) box(0.05, 0.38, 0.05, sx * w * 0.42, top + 0.19, z * d, METAL); }
    } else if (model === 'tramR') {
      // the rotating car's hanger: the arm comes down beside the saddles to a frame across the cabin's roof, and a
      // short drum in the middle of it carries the turning cabin
      mast(-4.5, 0.26, 0.34, GALV, 0.09, 5);
      part(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 16), DARK, 0, -4.56, 0);
    } else if (model === 'tramRCabin') {
      // round, after the Titlis Rotair: a domed roof and a band in the lift's colour, a tall ring of windows, a white
      // skirt with the name on two sides, and a shallow dish underneath painted with rings
      const R = 2.05, bot = -8.05, WHITE = 0xeef0f2, ring = (r, y, t, c) => part(new THREE.TorusGeometry(r, t, 6, 40).rotateX(Math.PI / 2), c, 0, y, 0);
      const drum = (r, y0, y1, c) => part(new THREE.CylinderGeometry(r, r, y1 - y0, 40, 1, true), c, 0, (y0 + y1) / 2, 0);
      const bowl = (pts, c) => part(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40), c, 0, 0, 0);
      bowl([[0.01, bot - 0.42], [1.2, bot - 0.35], [R - 0.12, bot - 0.05], [R, bot + 0.1]], WHITE);
      for (const [r, y] of [[0.45, -0.405], [0.95, -0.372], [1.5, -0.23]]) ring(r, bot + y, 0.045, 0x5b9bd5);
      drum(R, bot + 0.1, bot + 1.05, WHITE); drum(R - 0.05, bot + 1.05, bot + 2.8, GLASS); drum(R + 0.02, bot + 2.8, bot + 3.15, PAINT);
      bowl([[R + 0.02, bot + 3.15], [R * 0.82, bot + 3.34], [R * 0.45, bot + 3.43], [0.01, bot + 3.45]], PAINT);
      for (const y of [bot + 1.05, bot + 2.8]) ring(R, y, 0.04, METAL);
      for (let k = 0; k < 16; k++) {                      // mullions; the doors, on both sides, have the wider posts
        const a = ((k + 0.5) / 16) * 2 * Math.PI, door = Math.abs(Math.sin(a)) > 0.97;
        const post = new THREE.BoxGeometry(door ? 0.11 : 0.055, 1.75, 0.05).rotateY(a);
        part(post, door ? METAL : PAINT, R * Math.sin(a), bot + 1.93, R * Math.cos(a));
      }
      if (!far) {
        // the letters: strokes on a grid 6 high, laid round the skirt
        const G = { T: ['06 46', '26 20'], I: ['06 00'], L: ['06 00 30'], S: ['36 06 03 33 30 00'], R: ['00 06 36 33 03', '13 30'], O: ['00 06 36 30 00'], A: ['00 05 16 26 35 30', '02 32'] };
        const W = { T: 4, I: 0.6, L: 3, S: 3, R: 3, O: 3, A: 3 }, tris = {};
        const write = (text, a0, y0, sx, sy, t, c) => {              // a0: the angle the text starts at
          let u = 0;
          const at = (x, y) => { const a = a0 + (u * sx + x) / R; return [(R + 0.015) * Math.sin(a), y0 + y, (R + 0.015) * Math.cos(a)]; };
          for (const ch of text) {
            for (const line of G[ch]) {
              const pts = line.split(' ').map((q) => [+q[0] * sx, +q[1] * sy]);
              for (let k = 0; k + 1 < pts.length; k++) {
                const [[ax, ay], [bx, by]] = [pts[k], pts[k + 1]], len = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / len) * t, ny = ((bx - ax) / len) * t, ex = ((bx - ax) / len) * t, ey = ((by - ay) / len) * t;
                for (let j = 0; j < 4; j++) {                        // in short pieces, to follow the curve
                  const f = (q) => [ax - ex + (bx - ax + 2 * ex) * q, ay - ey + (by - ay + 2 * ey) * q], [px, py] = f(j / 4), [qx, qy] = f((j + 1) / 4);
                  const v = [at(px - nx, py - ny), at(qx - nx, qy - ny), at(qx + nx, qy + ny), at(px + nx, py + ny)];
                  (tris[c] || (tris[c] = [])).push(v[0], v[1], v[2], v[0], v[2], v[3]);
                }
              }
            }
            u += W[ch] + 1.2;
          }
        };
        const span = (text, sx) => [...text].reduce((n, ch) => n + (W[ch] + 1.2) * sx, -1.2 * sx);
        const small = span('ROTAIR', 0.052), big = span('TITLIS', 0.11), gap = 0.14;
        for (const side of [0, Math.PI]) {
          const a0 = side - (small + gap + big) / 2 / R;
          write('ROTAIR', a0, bot + 0.36, 0.052, 0.045, 0.022, 0x1d4e9e);
          write('TITLIS', a0 + (small + gap) / R, bot + 0.3, 0.11, 0.095, 0.042, 0xd32027);
        }
        for (const [c, list] of Object.entries(tris)) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(list.length * 2), 2)); g.computeVertexNormals(); part(g, +c, 0, 0, 0);
        }
      }
    } else if (model === 'tramL') {
      // Lomnický štít (Von Roll, cabin by Gangloff, 1989), after close-ups: a small, angular cabin for 15, its ends folded out at the
      // waist, on two flat bars that flare onto the roof, one either side of the ropes.
      const top = -3.2, bot = top - 2.8, wy = bot + 0.4 * (top - bot), hz = 1.34, WHITE = 0xe8e8e4;
      const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
      const flat = (tris, c) => {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length * 2), 2)); g.computeVertexNormals(); part(g, c, 0, 0, 0);
      };
      // a sheet, corners anticlockwise from the bottom left; wins: [u0, v0, u1, v1, just a dark strip?] in shares of it. Returns points on it
      const sheet = ([a, b, c, d], wins = []) => {
        const [A, B, D] = [a, b, d].map((p) => new THREE.Vector3(...p)), n = B.clone().sub(A).cross(D.clone().sub(A)).normalize().toArray(), eu = 0.04 / A.distanceTo(B), ev = 0.04 / A.distanceTo(D);
        const at = (u, v, off) => mix(mix(a, b, u), mix(d, c, u), v).map((x, i) => x + n[i] * off);
        const quad = (u0, v0, u1, v1, off, col) => { const q = [at(u0, v0, off), at(u1, v0, off), at(u1, v1, off), at(u0, v1, off)]; flat([q[0], q[1], q[2], q[0], q[2], q[3]], col); };
        flat([a, b, c, a, c, d], PAINT);
        for (const [u0, v0, u1, v1, strip] of wins) { quad(u0, v0, u1, v1, 0.012, DARK); if (!strip) quad(u0 + eu, v0 + ev, u1 - eu, v1 - ev, 0.024, GLASS); }
        return at;
      };
      // half widths of the side and of the end face, and how far out the end face stands, at the floor, the waist and the roof
      const L = [[bot, 0.97, 0.82, 1.67], [wy, 0.94, 0.7, 1.87], [top, 0.89, 0.76, 1.61]];
      for (const s of [1, -1]) {                                    // s: this half turned round
        const p = (x, y, z) => [s * x, y, s * z], S = (k, z) => p(L[k][1], L[k][0], z), E = (k, q) => p(q * L[k][2], L[k][0], L[k][3]);
        const door = sheet([S(0, hz), S(0, -hz), S(2, -hz), S(2, hz)], [[0.05, 0.5, 0.485, 0.93], [0.515, 0.5, 0.95, 0.93], [0.496, 0, 0.504, 0.93, 1], [0, 0, 0.012, 1, 1], [0.988, 0, 1, 1, 1], [0, 0, 1, 0.018, 1]]);
        for (const k of [0, 1]) {
          sheet([E(k, -1), E(k, 1), E(k + 1, 1), E(k + 1, -1)], k ? [[0.1, 0.05, 0.9, 0.9]] : []);
          sheet([E(k, 1), S(k, hz), S(k + 1, hz), E(k + 1, 1)], k ? [[0.14, 0.05, 0.86, 0.92]] : []);
          const m = (q) => [q[0], q[1], -q[2]]; sheet([S(k, hz), E(k, 1), E(k + 1, 1), S(k + 1, hz)].map(m), k ? [[0.14, 0.05, 0.86, 0.92]] : []);
        }
        // its name and height on the doors: strokes on a grid (baseline 2), a digit pair per point
        if (!far) {
          const F = { L: '090232', o: '0232360602', m: '02064642 2622', n: '02063632', i: '0206 0809', c: '36060232', k: '0209 3604 0432', 'ý': '0622 3610 1829', 'š': '360604343202 091829', t: '181222 0626', 'í': '0206 0819', 2: '093936060232', 6: '390902323606', 3: '09393202 3616', 4: '090535 2722', '.': '0203' }, tris = [];
          for (const [text, u, v, sx, sy, rise] of [['Lomnický štít', 0.1, 0.17, 0.039, 0.05, 0.12], ['2634', 0.2, 0.01, 0.062, 0.045, 0], ['m n. m.', 0.62, 0.025, 0.03, 0.03, 0]]) {
            let x0 = 0;
            for (const ch of text) {
              const lines = (F[ch] || '00').split(' ').map((q) => q.match(/../g).map((c) => [(+c[0] + x0) * sx, +c[1] * sy]));
              if (F[ch]) for (const q of lines) for (let k = 0; k + 1 < q.length; k++) {
                const [[ax, ay], [bx, by]] = [q[k], q[k + 1]], len = Math.hypot(bx - ax, by - ay), tx = ((bx - ax) / len) * 0.026, ty = ((by - ay) / len) * 0.026;
                const c = [[ax - tx + ty, ay - ty - tx], [bx + tx + ty, by + ty - tx], [bx + tx - ty, by + ty + tx], [ax - tx - ty, ay - ty + tx]].map(([x, y]) => door(u + x / (2 * hz), v + (y + x * rise) / (top - bot), 0.03));
                tris.push(c[0], c[1], c[2], c[0], c[2], c[3]);
              }
              x0 += (F[ch] ? Math.max(...F[ch].split(' ').flatMap((q) => q.match(/../g).map((c) => +c[0]))) : 0.6) + 1.7;
            }
          }
          flat(tris, WHITE);
        }
      }
      for (const [y, side, end, out] of [L[0], L[2]]) {                                          // floor and roof
        const rim = [1, -1].flatMap((q) => [[q * side, y, q * hz], [q * end, y, q * out], [-q * end, y, q * out], [-q * side, y, q * hz]]);
        flat(rim.flatMap((a, i) => { const b = rim[(i + 1) % 8]; return y === top ? [[0, y, 0], b, a] : [[0, y, 0], a, b]; }), PAINT);
      }
      box(1.5, 0.05, 2.3, 0, top + 0.03, 0, 0x6f767d);                                         // walkway on the roof
      box(1.86, 0.1, 3.1, 0, bot - 0.02, 0, DARK);                                              // the floor, and the frame under it
      for (const x of [-0.62, 0.62]) { seg3([x, bot - 0.3, -1.25], [x, bot - 0.3, 1.25], 0.035, PAINT); for (const z of [-1, 1]) seg3([x, bot - 0.3, z * 1.25], [x, bot, z * 1.5], 0.035, PAINT); }
      for (const z of [-0.8, 0, 0.8]) box(1.7, 0.12, 0.12, 0, bot - 0.12, z, PAINT);
      box(0.66, 0.6, 1, 0.12, top + 0.35, -0.12, 0x9aa0a3);          // equipment box
      const bar = new THREE.Shape(), prof = [[0.15, 0.5], [0.15, top + 0.95], [0.18, top + 0.62], [0.27, top + 0.36], [0.45, top + 0.17], [0.74, top + 0.06], [0.74, top]];
      [...prof, ...prof.slice().reverse().map(([z, y]) => [-z, y])].forEach(([z, y], i) => (i ? bar.lineTo(z, y) : bar.moveTo(z, y)));
      for (const sx of [-1, 1]) {
        const g = new THREE.ExtrudeGeometry(bar, { depth: 0.16, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-0.08, -0.5, 0); g.rotateZ(-sx * 0.047); part(g, GALV, sx * 1.05, 0.5, 0);
        const knob = new THREE.CylinderGeometry(0.17, 0.17, 0.2, 12); knob.rotateZ(Math.PI / 2); part(knob, GALV, sx * 1.05, 0.46, 0);
      }
      seg3([-1.05, 0.44, 0], [1.05, 0.44, 0], 0.085, 0x50565e);                                // the axle through the carriage
      for (const x of [-1.27, -0.97]) seg3([x + 0.12, top + 0.02, -0.27], [x, 0.2, -0.27], 0.016, GALV);   // the ladder up one bar
      for (let y = top + 0.23; y < 0.2; y += 0.27) box(0.3, 0.02, 0.02, -1.12 + (0.1 * (0.2 - y)) / -top, y, -0.27, GALV);
      const hood = new THREE.Shape(); [[1.58, top + 0.06], [1.63, top + 0.36], [1.55, top + 0.57], [1.36, top + 0.69], [1.02, top + 0.74], [0.5, top + 0.72], [0.45, top + 0.02], [1.5, top + 0.02]].forEach(([z, y], i) => (i ? hood.lineTo(-z, y) : hood.moveTo(-z, y)));
      const g = new THREE.ExtrudeGeometry(hood, { depth: 1.66, bevelEnabled: false }); g.rotateY(Math.PI / 2); part(g, 0xc6c5ba, -0.83, 0, 0);   // sheds ice off the uphill windscreen
      for (const x of [-0.82, 0.82]) { seg3([x, top, -0.12], [x, top + 0.74, -0.12], 0.025, GALV); seg3([x, top + 0.74, -0.12], [x, top + 0.8, -1.35], 0.025, GALV); seg3([x, top + 0.8, -1.35], [x, top, -1.05], 0.03, GALV); }
    } else if (model === 'cabin3sCar') {
      // 8-wheel carriage rolling on top of the two track ropes (at x = ±1.2 m, y = 0) and tilting with them,
      // the grip reaching down between them to the haul rope (1.3 m lower)
      const tx = 1.2 / CS, hy = -1.3 / CS, CAR = 0x50565e;
      let top = 0;
      for (const x of [-tx, tx]) top = rollers(x, [-1.15, -0.75, 0.75, 1.15], 0.17, CAR);
      for (const z of [-0.2, 0.2]) box(tx * 2 + 0.1, 0.09, 0.12, 0, top, z, CAR);               // two cross members
      // grip arm between the track ropes, beside the haul rope (so it passes under hold-down rollers), its jaws clamping
      // the rope from the outer side: in a station it leaves them sideways, towards the bullwheel (EP 1 227 022, fig. 5)
      box(0.08, top - hy, 0.5, -0.15, (top + hy) / 2, 0, DARK);
      box(0.17, 0.04, 0.7, -0.07, hy + 0.02, 0, DARK);
      box(0.12, 0.2, 0.4, -tx - 0.15, 0.22, 0, CAR);                                           // hanger pivot, outside the ropes
    } else if (model === 'tramCar' || model === 'tramLCar') {
      // A big jig-back's carriage (drawn separately: it tilts with the track ropes, while the cabin hangs
      // plumb from the pivot at the origin). Track ropes at x = ±tx (y = 0), the haul rope tx lower in
      // the middle. Two long side frames rolling on the track ropes on rows of rollers, cross beams,
      // clamps reaching down to the haul rope at both ends.
      const tx = 1 / CS, hd = 2 / CS, CAR = 0x50565e, L = model === 'tramLCar', n = L ? 8 : 12, span = L ? 2.3 : 3.1;      // L: Lomnický štít's, held by its axle
      let top = 0;
      for (const x of [-tx, tx]) top = rollers(x, Array.from({ length: n }, (_, k) => -span + (2 * span * k) / (n - 1)), 0.2, CAR);
      for (const z of [-0.5, 0.5]) box(tx * 2 + 0.2, 0.12, 0.18, 0, top, z, CAR);                // two cross beams
      seg3([-tx, top, 0], [-tx - 0.16, 0.32, 0], 0.09, CAR);
      for (const z of [-span - 0.15, span + 0.15]) {                                 // haul rope clamps, beside the rope
        box(0.08, 0.42 + hd, 0.3, 0.15, (0.42 - hd) / 2, z, DARK);
        box(0.17, 0.04, 0.42, 0.07, -hd + 0.02, z, DARK);
        seg3([0.15, 0.4, z], [tx, 0.4, z * 0.93], 0.05, CAR); seg3([0.15, 0.4, z], [-tx, 0.4, z * 0.93], 0.05, CAR);
      }
      if (L) box(1.3, 0.42, 0.95, 0, top + 0.25, 0, 0xc3c4be);                              // its electrics
      else box(0.16, 0.26, 1.5, -tx - 0.16, 0.32, 0, CAR);                           // hanger pivot, outside the ropes
    } else if (model === 'tram') {
      // A big jig-back cabin, after real ones, hanging from its carriage's pivot (tramCar). Cabin: wider at the top (the walls lean in to the floor), a deep
      // window band with mullions, sliding doors in the long sides, a railed roof platform, a dark skirt.
      const CAR = 0x50565e;
      const LOW = 1.8, first = parts.length, roof = -3.75, hw = 2.15, hd = 3.75, tt = 0.88;                           // roof level, half sizes at the top, taper
      box(1.4, 0.14, 4.0, 0, roof + 0.05, 0, METAL);                                  // its foot on the roof
      // wider at the top, the walls leaning in to the floor
      body({ w: hw * 2, h: 2.4, d: hd * 2, top: roof, r: 0.4, lo: 0.2, hi: 0.92, sides: [-0.62, 0.62], ends: [0], door: 0.8, waist: 0.98, foot: 0.86, head: 0.97, roofC: METAL });
      box(hw * 1.6, 0.22, hd * 1.7, 0, -6.22, 0, 0x2b2f35);                          // floor skirt
      // roof platform with a railing, a box of equipment
      box(hw * 1.7, 0.08, hd * 1.7, 0, roof + 0.02, 0, 0x6f767d);
      for (const sx of [-1, 1]) { box(0.05, 0.05, hd * 1.7, sx * hw * 0.85, roof + 0.4, 0, METAL); for (const z of [-hd * 0.8, 0, hd * 0.8]) box(0.05, 0.4, 0.05, sx * hw * 0.85, roof + 0.2, z, METAL); }
      for (const sz of [-1, 1]) box(hw * 1.7, 0.05, 0.05, 0, roof + 0.4, sz * hd * 0.85, METAL);
      box(1.2, 0.45, 0.8, 0.9, roof + 0.25, -2.4, CAR);
      for (let k = first; k < parts.length; k++) parts[k].translate(0, -LOW, 0);     // a long hanger: the roof passes under the pylons' heads on steep lines too
      mast(roof - LOW, 0.25, 1.65, 0x6f767d, 0.12, 4, true, -0.98);
    } else if (model === 'tramRider') {
      // A tramway's rope rider: rollers on both track ropes (x = ±tx, y = 0) and a V hanging from them
      // that cradles the haul rope (tx lower, in the middle) on a little sheave
      const tx = 1 / CS, hy = -2 / CS, CAR = 0x50565e;
      for (const x of [-tx, tx]) {
        for (const z of [-0.16, 0.16]) { const w = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8); w.rotateZ(Math.PI / 2); part(w, DARK, x, 0.07, z); }
        box(0.05, 0.12, 0.5, x + Math.sign(x) * 0.06, 0.08, 0, CAR);                          // roller cheek, outside the rope
        seg3([x + Math.sign(x) * 0.06, 0.02, 0], [0.05 * Math.sign(x), hy - 0.06, 0], 0.035, PAINT);   // the V's arm
      }
      box(tx * 1.2, 0.04, 0.05, 0, hy * 0.45, 0, CAR);                                          // its tie
      const sh = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10); sh.rotateZ(Math.PI / 2); part(sh, DARK, 0, hy - 0.07, 0);   // the sheave
      box(0.16, 0.06, 0.2, 0, hy - 0.15, 0, CAR);
    } else if (model === 'tramGroupCar' || model === 'cabin2sCar') {
      // a group tramway's carriage (2S): four rollers in a row on the one track rope (y = 0), side plates
      // either side of it under a top beam, and at each end a clamp reaching down on the outer side (-x)
      // to the haul rope below. The hanger's pivot sits beside the rope at rope height, on the axis the
      // carriage tilts about, so the plumb cabin stays attached.
      const hy = -1.3 / CS, CAR = 0x50565e;
      for (const z of [-0.75, -0.25, 0.25, 0.75]) { const w = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10); w.rotateZ(Math.PI / 2); part(w, DARK, 0, 0.11, z); }
      for (const x of [-0.09, 0.09]) box(0.04, 0.26, 1.9, x, 0.2, 0, CAR);                 // side plates
      box(0.3, 0.1, 2.1, 0, 0.37, 0, CAR);                                                  // top beam
      for (const z of [-1.0, 1.0]) {                                                        // haul rope clamps
        box(0.07, 0.42 - hy, 0.18, -0.2, (0.42 + hy) / 2, z, DARK);
        box(0.2, 0.04, 0.3, -0.12, hy + 0.02, z, DARK);
      }
      seg3([-0.12, 0.36, -0.35], [-0.4, 0.05, 0], 0.035, CAR);                              // pivot bracket
      seg3([-0.12, 0.36, 0.35], [-0.4, 0.05, 0], 0.035, CAR);
      box(0.12, 0.18, 0.22, -0.4, 0, 0, DARK);                                              // the pivot
    } else if (model === 'tramGroup') {
      // a group tramway's cabin (one of the 2 or 3 in a group), hanging plumb from its carriage's pivot
      // (tramGroupCar): a hanger curving out round the haul rope and back in to the roof; a boxy cabin
      // with deep windows, sliding doors in the long sides and a dark skirt
      const w = 2.2, h = 2.25, d = 2.7, top = -3.22, bot = top - h;
      const hang = new THREE.CatmullRomCurve3([[-0.4, 0], [-0.6, -0.3], [-0.68, -2.45], [-0.5, -2.95], [-0.15, -3.16], [0, -3.2]]
        .map(([x, y]) => new THREE.Vector3(x, y, 0)));
      part(new THREE.TubeGeometry(hang, 20, 0.07, 7, false), DARK, 0, 0, 0);
      for (const z of [-0.5, 0.5]) seg3([-0.15, -3.16, 0], [0, top + 0.05, z * 1.6], 0.045, DARK);   // spreader to the roof
      box(0.5, 0.1, 1.7, 0, top + 0.06, 0, DARK);                                            // roof mount
      body({ w, h, d, top: top + 0.04, r: 0.24, lo: 0.36, hi: 0.88, sides: [], ends: [0], door: 0.5, belt: 0x2c3a4e, waist: 0.3, foot: 0.92, head: 0.94 });
      box(w * 0.8, 0.12, d * 0.8, 0, bot - 0.08, 0, 0x3a3f46);
    } else if (model === 'poma') {
      // after photos: a small clamp on the rope, an arm that bows out beside it (+x) far enough down to pass the
      // pylons' wheels, and a slim black tube (the spring housing the rod reels out of). Its bottom is at
      // -POMA_POLE (the game hangs the rod there).
      const seg = (p1, p2, r, c) => {
        const d = new THREE.Vector3(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length();
        const g = new THREE.CylinderGeometry(r, r, L, 6);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        part(g, c, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
      };
      box(0.06, 0.06, 0.2, 0, -0.01, 0, DARK);                                  // clamp
      const hook = [[0, -0.03, 0], [0.1, -0.06, 0], [0.16, -0.15, 0], [0.16, -0.68, 0], [0.1, -0.8, 0], [0, -0.86, 0]];
      for (let k = 0; k + 1 < hook.length; k++) seg(hook[k], hook[k + 1], 0.018, METAL);
      const L = POMA_POLE - 0.86; part(new THREE.CylinderGeometry(0.042, 0.042, L, 8), DARK, 0, -0.86 - L / 2, 0);   // spring housing
      for (const y of [-0.87, -POMA_POLE + 0.02]) part(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 8), DARK, 0, y, 0);
    } else if (model === 'tbar' || model === 'tbarB') {
      // surface lifts come in three pieces: the spring box clamped to the rope (this), a rod that the
      // game stretches down to the rider (surfRod) and the T or platter at its end (tbarEnd / pomaEnd)
      gooseneck(model === 'tbarB');
      const drum = new THREE.CylinderGeometry(0.2, 0.2, 0.17, 18); drum.rotateZ(Math.PI / 2); part(drum, GALV, 0, -0.78, 0);   // round spring box
      const rim = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12); rim.rotateZ(Math.PI / 2); part(rim, 0xd8d58a, 0, -0.78, 0);   // its yellow face
      box(0.07, 0.12, 0.1, 0, -0.96, 0, DARK);                  // rope outlet
    } else if (model === 'tbar2') {                                                  // a two-rope T-bar's: a straight arm from the hinge under its clamp
      const arm = new THREE.CylinderGeometry(0.024, 0.024, TWIN_BOX - 0.52, 8); part(arm, GALV, 0, -(TWIN_BOX - 0.28) / 2, 0);
      const drum = new THREE.CylinderGeometry(0.17, 0.17, 0.15, 18); drum.rotateZ(Math.PI / 2); part(drum, GALV, 0, 0.24 - TWIN_BOX, 0);
      box(0.13, 0.3, 0.2, 0, 0.17 - TWIN_BOX, 0, GALV); const side = new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12); side.rotateZ(Math.PI / 2); part(side, GALV, -0.15, 0.24 - TWIN_BOX, 0);
      box(0.07, 0.1, 0.1, 0, 0.04 - TWIN_BOX, 0, DARK);
    } else if (model === 'tbar2Clamp') {                                             // and that clamp: a plate from the hinge (0) up to a jaw on each rope
      const w = TWIN / CS, S = new THREE.Shape([[-w, w + 0.025], [w, w + 0.025], [w, w - 0.02], [0.03, -0.03], [-0.03, -0.03], [-w, w - 0.02]].map((p) => new THREE.Vector2(...p)));
      const plate = new THREE.ExtrudeGeometry(S, { depth: 0.05, bevelEnabled: false }); plate.translate(0, 0, -0.025); part(plate, GALV, 0, 0, 0);
      for (const x of [-w, w]) box(0.06, 0.06, 0.18, x, w, 0, DARK);
    } else if (model === 'tbarO' || model === 'tbarOB') {                             // old T-bars: a square box
      gooseneck(model === 'tbarOB');
      box(0.19, 0.42, 0.24, 0, -0.79, 0, METAL);
      box(0.2, 0.05, 0.26, 0, -0.6, 0, PAINT);
    } else if (model === 'surfRod' || model === 'surfRodO' || model === 'pomaRod') {        // (a T-bar: surfRod its cable, surfRodO its orange pole)
      const r = model === 'surfRod' ? 0.012 : 0.024; part(new THREE.CylinderGeometry(r, r, 1, 6), { surfRod: METAL, pomaRod: 0xd2d6d8 }[model] || 0xe0661c, 0, -0.5, 0);   // unit length, scaled in y
    } else if (model === 'tbarEnd') {
      const tips = [[-0.57, 0.08], [-0.48, 0.01], [-0.25, -0.02], [0, -0.01], [0.25, -0.02], [0.48, 0.01], [0.57, 0.08]].map(([x, y]) => new THREE.Vector3(x, y, 0));
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tips), 24, 0.038, 8, false), DARK, 0, 0, 0);   // the T: black, its tips turned up
      for (const p of [tips[0], tips[6]]) part(new THREE.SphereGeometry(0.038, 8, 6), DARK, p.x, p.y, 0);
      box(0.08, 0.14, 0.08, 0, 0.05, 0, DARK);
    } else if (model === 'pomaEnd') {
      const disc = new THREE.CylinderGeometry(0.13, 0.13, 0.045, 18); disc.rotateX(Math.PI / 2);   // the platter
      part(disc, PAINT, 0, -0.1, 0);
      const boss = new THREE.CylinderGeometry(0.045, 0.045, 0.07, 10); boss.rotateX(Math.PI / 2); part(boss, DARK, 0, -0.1, 0);
      part(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 5), METAL, 0, -0.03, 0);
    }
    if (!parts.length) return null;
    const geo = THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
    const S = carScale(model);
    geo.scale(S, S, S);
    return geo;
  },

  bubbleGeometry(seats = 6) {
    // a clear shell swung down over the riders: an arc from behind their heads to their knees, rounded in at both ends
    const hw = (seats * 0.62 + 0.36) / 2, U = 14, V = 14, pos = [], idx = [];
    for (let i = 0; i <= U; i++) for (let k = 0; k <= V; k++) {
      const u = -1 + (2 * i) / U, r = 1 - 0.34 * Math.pow(Math.abs(u), 5), a = -0.45 + (k / V) * 2.35;          // 0: straight up, on towards the front
      pos.push(u * hw, -2.98 + Math.cos(a) * 0.98 * r, -0.05 + Math.sin(a) * 0.95 * r);
    }
    for (let i = 0; i < U; i++) for (let k = 0; k < V; k++) { const a = i * (V + 1) + k, b = a + V + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.scale(CS, CS, CS);
    return g;
  },

  makeCarrierMeshes(scene) {
    this.initAssets();
    const mat = Looks.tinted();                         // the lift's colour goes on the white parts only: steel, rubber and glass keep theirs
    const meshes = {};
    for (const m of ['chair1', 'chair2', 'chair3', 'chair4f', 'chair4', 'chair6', 'chair8', 'cabin6', 'gondola', 'cabin10', 'funitel', 'funitelCar', 'cabin3s', 'cabin3sCar', 'cabin3sA', 'cabin3sZ', 'cabin2s', 'cabin2sK', 'cabin2sCar', 'tramA', 'tramZ', 'tramR', 'tramRCabin', 'tramL', 'tramLCar', 'tbarO', 'tbarB', 'tbarOB', 'tbar2', 'tbar2Clamp', 'tram', 'tramCar', 'tramGroup', 'tramGroupCar', 'tramRider', 'tbar', 'pomaRod', 'poma', 'surfRod', 'surfRodO', 'tbarEnd', 'pomaEnd']) {
      const make = (geo) => {
        const im = new THREE.InstancedMesh(geo, mat, m === 'tramRider' ? 2000 : m.startsWith('tram') ? 256 : 5000);
        im.setColorAt(0, new THREE.Color(1, 1, 1));
        im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; scene.add(im);
        return im;
      };
      const far = this.carrierGeometry(m, 0.28);
      meshes[m] = make(this.carrierGeometry(m)); if (far) meshes[m].far = make(far);
    }
    const shell = Looks.surf(0xd98a3a, 'plain', { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, rough: 0.05, metal: 0.2, env: 1.3 });
    for (const n of [6, 8]) {
      const bub = new THREE.InstancedMesh(this.bubbleGeometry(n), n === 6 ? Looks.surf(0xf26a00, 'plain', { transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide, rough: 0.12, metal: 0.05 }) : shell, 5000);
      bub.count = 0; bub.frustumCulled = false; bub.renderOrder = 4; scene.add(bub); meshes[`chair${n}Bub`] = bub;
    }
    return meshes;
  },

  // ---- geometry helpers, all in a local frame F (x = across the line, y = up, z = uphill) ----
  _box(parts, key, F, w, h, d, x, y, z, rotX = 0, rotZ = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotX) g.rotateX(rotX);
    if (rotZ) g.rotateZ(rotZ);
    g.translate(x, y, z);
    parts.add(key, g, F);
  },
  _cyl(parts, key, F, rt, rb, h, x, y, z, seg = 10) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + h / 2, z); parts.add(key, g, F);
  },
  _tube(parts, key, F, p1, p2, r) {            // round tube from p1 to p2
    const d = _v.set(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length();
    if (L < 0.01) return;
    const g = new THREE.CylinderGeometry(r, r, L, 8, 1, true);
    _q.setFromUnitVectors(_up, d.normalize());
    g.applyMatrix4(_m4.compose(new THREE.Vector3((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2), _q, new THREE.Vector3(1, 1, 1)));
    parts.add(key, g, F);
  },
  // a strut of a rocking bogie: drawn instanced, its matrix (frame F, the beam's own placement) kept to tip it
  _bogieStrut(b, F, p1, p2, r, dark) {
    const d = _v.set(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length();
    if (L < 0.01) return;
    _q.setFromUnitVectors(_up, d.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2), _q, new THREE.Vector3(r, L, r)).premultiply(F);
    if (dark) this._bogieDark.add(this._bogieStruts.length);
    b.struts.push(this._bogieStruts.length);
    this._bogieStruts.push(m);
  },
  // angle steel from p1 to p2: two flat flanges w wide from the line, one towards u and one towards v
  _angle(parts, key, F, p1, p2, w, u, v) {
    const y = new THREE.Vector3(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = y.length();
    if (L < 0.01) return;
    y.normalize();
    const x = new THREE.Vector3(u[0], u[1], u[2]); x.addScaledVector(y, -x.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y), s = z.x * v[0] + z.y * v[1] + z.z * v[2] < 0 ? -1 : 1, t = Math.max(0.06, w * 0.18);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
    for (const [wx, wz] of [[w, t], [t, w]]) {
      const g = new THREE.BoxGeometry(wx, L, wz);
      g.translate(wx / 2, 0, (s * wz) / 2);
      g.applyMatrix4(m);
      parts.add(key, g, F);
    }
  },
  // a lacing angle: ends trimmed to sit on the legs, set a flange's thickness inside their faces
  _lace(parts, key, F, p1, p2, w, into) {
    const d = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]], L = Math.hypot(...d) || 1;
    const e = Math.min(0.25 / (Math.hypot(d[0], d[2]) / L || 1), L * 0.2);      // trimmed by 0.25 sideways
    const q = (p, k) => p.map((v, i) => v + (d[i] / L) * k * e + into[i] * 0.08);
    this._angle(parts, key, F, q(p1, 1), q(p2, -1), w, [0, -1, 0], into);
  },
  _strut(parts, key, F, p1, p2, r) {           // square beam from p1 to p2
    const d = _v.set(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length();
    if (L < 0.01) return;
    const g = new THREE.BoxGeometry(r, L, r);
    _q.setFromUnitVectors(_up, d.normalize());
    g.applyMatrix4(_m4.compose(new THREE.Vector3((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2), _q, new THREE.Vector3(1, 1, 1)));
    parts.add(key, g, F);
  },
  // the lift attendant's hut, 5 m square: boarded, on a stone footing, windows on every side, a snowy saddle roof, a stove pipe
  _operatorHut(parts, F, x, z, steep, k = 1) {
    const h = 2.5 * k, at = [[0, 0], [h, h], [-h, -h], [h, -h], [-h, h]].map(([a, b]) => this._floor(F, x + a, z + b) + 0.3), up = Math.max(0, ...at);
    const P = { add: (k, g, M) => parts.add('house:' + k, g, M) }, H = F.clone().multiply(new THREE.Matrix4().makeTranslation(x, up, z)).multiply(new THREE.Matrix4().makeScale(k, k, k)), low = (Math.min(0, ...at) - up - 4) / k;
    Looks.box(P, 'stone', H, 5.4, 0.5 - low, 5.4, 0, (0.5 + low) / 2, 0); Looks.box(P, 'wood', H, 5, 4.2, 5, 0, 2.6, 0);
    for (const x0 of [-2.5, 2.5]) for (const z0 of [-2.5, 2.5]) Looks.box(P, 'dark', H, 0.35, 4.2, 0.35, x0, 2.6, z0);
    for (const d of [0, 1, 2, 3]) if (d !== 1) Looks.window(P, H, d, 2.5, 0, 3, 2.6, 1.7); else { Looks.window(P, H, d, 2.5, -1.1, 3, 1.3, 1.5); Looks.box(P, 'dark', H, 0.16, 3.2, 1.5, 2.55, 2.1, -1.2); }
    Looks.gable(P, H, 5, 5, 4.7, steep ? 1.05 : 0.5, steep ? { over: 0.8, snow: 0, chimney: false, roof: 'tile' } : { over: 0.8, snow: 0.35, chimney: false });
    Looks.bar(P, 'steel', H, [1.2, 5, 1], [1.2, 7.6, 1], 0.16, 8); Looks.bar(P, 'steel', H, [1.2, 7.6, 1], [1.2, 7.75, 1], 0.32, 8);
  },
  // Tatrapoma H drive station, after photos: two tall masts of battened channels in the plane of a double beam that falls to the
  // front. The bullwheel hangs under the beam's rear end, past the rear mast, with the gearbox and a big upright motor on top and a
  // small jib crane to lift them. Between the masts the platters hang from a rail beside the uphill rope (the magazine; drawn by
  // Game.render, as many as aren't out on the line), black guide tubes behind the bullwheel lead them back in. A railed walkway
  // over the rail, an upright wheel at each rope's way out (pomaMouth), control boxes, signs, an operator's hut.
  // 'steep': an older one, whose beam falls more, with a raking leg at the front, the motor lying on its side, timber rails and a
  // cabin with a sloping roof. Frame F: x across, y up from the node (at y0), z up the line. lines: [bullwheel centre x, its radius, the uphill rope's x].
  _pomaDrive(parts, F, lines, T, P, y0) {
    const top = P.drive.top - y0, zF = P.drive.s, zA = POMA_DRIVE.back, zB = zF - 2, zC = -2;       // front wheel, rear and front mast, bullwheel
    const rope = (z) => top + ((P.drive.y - y0 - top) * z) / zF, beam = (z) => rope(z) + 1.35;
    const bar = (key, p, q, wx, wz = wx) => this._bar(parts, key, F, p, q, wx, wz), tube = (key, p, q, r) => this._tube(parts, key, F, p, q, r);
    const box = (key, w, h, d, x, y, z) => this._box(parts, key, F, w, h, d, x, y, z), cyl = (key, r0, r1, h, x, y, z, n) => this._cyl(parts, key, F, r1, r0, h, x, y, z, n);
    const bent = (key, pts, r) => parts.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), pts.length * 4, r, 6), F);
    const stock = [], steep = this._pomaStyle === 'steep';
    for (const [cx, r, xu] of lines) {
      const i = Math.sign(cx - xu), xc = xu + i * 2.1, xm = xu + i * 1.45, xd = 2 * cx - xu, X = (d) => xc + i * d;      // i: to the middle of the rope's loop; the masts, the magazine, the return rope
      // the masts, with a long double brace from the front one's foot up to the rear one
      const foot = [zA, zB].map((z, k) => {
        const y = this._footing(parts, F, 2, 2.2, xc, z, 0.2) - 0.1, h = beam(z) + (k ? 0.7 : 1.1);
        for (const dz of [-0.42, 0.42]) box('galv', 0.8, h - y, 0.3, xc, (h + y) / 2, z + dz);
        for (let v = y + 0.9; v < h - 0.3; v += 1.45) for (const dx of [-0.36, 0.36]) box('galv', 0.08, 0.7, 0.56, xc + dx, v, z);
        return y;
      });
      const up = (k) => foot[0] + (beam(zA) - foot[0]) * k;
      for (const d of [-0.05, 0.5]) { bar('galv', [X(d), foot[1] + 0.5, zB - 0.6], [X(d), up(0.66), zA + 0.5], 0.16, 0.36); bar('galv', [X(d), up(0.3), zA + 0.5], [X(d), foot[1] + up(0.3) - foot[0], zB - 0.5], 0.14, 0.24); }
      if (steep) bar('galv', [xc, this._floor(F, xc, zB + 3) + 0.2, zB + 3], [xc, foot[1] + (beam(zB) - foot[1]) * 0.66, zB + 0.5], 0.8, 0.3);
      // the beam, braced out to the front wheel
      for (const dx of [-0.48, 0.48]) {
        bar('galv', [xc + dx, beam(-2.9), -2.9], [xc + dx, beam(zF + 0.7), zF + 0.7], 0.16, 0.62);
        bar('galv', [xc + dx * 0.6, beam(zB) - 3.4, zB + 0.5], [xc + dx * 0.6, beam(zF) - 0.3, zF + 0.3], 0.12, 0.2);
      }
      for (const z of [-2.8, 4.4, 7.4, zF + 0.6]) box('galv', 0.9, 0.5, 0.14, xc, beam(z), z);
      // the bullwheel, its gearbox and motor on a base across the beam's end
      const yb = beam(zC) + 0.3;
      this._spin('flat', F, [cx, top, zC], r, 'y', 1);
      cyl('dark', 0.34, 0.34, yb - top + 0.35, cx, top - 0.35, zC, 12);
      for (const z of [-2.9, -1.1]) bar('galv', [X(-0.4), yb - 0.1, z], [cx + i * 1.1, yb - 0.1, z], 0.5, 0.24);
      box('steel', 1.9, 1, 2.1, cx, yb + 0.55, zC); box('dark', 1.2, 0.5, 1.3, cx, yb + 1.2, zC + 0.2);
      const ym = yb + 1.35, zm = zC + 0.35;
      if (steep) for (const [key, r, x, w] of [['shell', 0.78, -0.1, 2], ['dark', 0.7, 1.05, 0.3], ['shell', 0.86, 1.4, 0.45]]) { const g = new THREE.CylinderGeometry(r, r, w, 20); g.rotateZ(Math.PI / 2); g.translate(cx + i * x, ym + 0.75, zm); parts.add(key, g, F); }
      else {
        cyl('dusk', 1, 1, 0.2, cx, ym, zm, 20); cyl('shell', 0.84, 0.84, 1.6, cx, ym + 0.2, zm, 20); cyl('dark', 0.78, 0.78, 0.2, cx, ym + 1.8, zm, 20); cyl('shell', 1, 1, 0.5, cx, ym + 2, zm, 20); cyl('shell', 1, 0.6, 0.16, cx, ym + 2.5, zm, 20);
        box('dusk', 0.5, 0.7, 0.8, cx + i * 0.95, ym + 1.1, zm);
      }
      // the jib crane on the rear mast
      const hj = beam(zA) + 1.1, tip = [cx, hj + 4.1, zC - 0.6];
      tube('galv', [xc, hj - 0.2, zA], [xc, hj + 3.7, zA], 0.24);
      for (const dx of [-0.16, 0.16]) tube('galv', [xc + dx, hj + 3.4, zA], [tip[0] + dx, tip[1], tip[2]], 0.09);
      tube('galv', [xc, hj + 1.5, zA], tip, 0.09);
      const jib = (k, y) => [xc + (cx - xc) * k, hj + y + (4.1 - y) * k, zA + (tip[2] - zA) * k];
      for (const [k, q] of [[0.3, 0.3], [0.3, 0.6], [0.6, 0.6]]) tube('galv', jib(k, 1.5), jib(q, 3.4), 0.06);
      // the upright wheels: over the uphill rope at the beam's front end, over the return rope on an arm from the rear mast
      const up1 = this.pomaMouth(P, false), dn = this.pomaMouth(P, true), y1 = up1.y - y0, y2 = dn.y - y0, yA = top + POMA_DRIVE.R, xr = xd + i * 0.75;
      this._spin('flat', F, [xu, y1, up1.s], up1.R, 'x', -up1.side); if (dn.side < 0) this._spin('flat', F, [xd, y2, dn.s], dn.R, 'x', dn.side);      // (from below: a small one carries it)
      const rb = POMA_DRIVE.back_wheel[steep ? 'steep' : 'tatra'], yB = y2 - dn.side * dn.R + rb;                         // the big one, on top of the rope
      this._spin('flat', F, [xd, yB, dn.s], rb, 'x', 1);
      this._strut(parts, 'galv', F, [xc, beam(zA), zA], [xc, yB + 0.4, zA], 0.55); this._strut(parts, 'galv', F, [xc, yB, zA], [xd - i * 0.3, yB, dn.s], 0.4);
      this._strut(parts, 'galv', F, [xc, beam(zA), zA], [xd - i * 0.9, yB, dn.s], 0.22); this._strut(parts, 'dark', F, [xd - i * 0.4, yB, dn.s], [xd + i * 0.2, yB, dn.s], 0.3);
      bar('dark', [X(-0.4), y1, up1.s], [xu - i * 0.2, y1, up1.s], 0.26);
      if (dn.side < 0) { bar('dark', [xd, yB, dn.s], [xd + 0.5, yB, dn.s], 0.2); bar('galv', [xd + 0.5, yB, dn.s], [xd + 0.5, y2 - 0.12, dn.s], 0.2); bar('dark', [xd + 0.5, y2, dn.s], [xd, y2, dn.s], 0.16); }      // the small one, hung from the side the platters' arms don't pass
      // the rail the platters slide down, hung from the beam, and what lets them go at its end
      bar('dark', [xm, rope(0.7) + 0.1, 0.7], [xm, rope(zF - 0.4) + 0.1, zF - 0.4], 0.3, 0.3);
      for (const z of [3.4, 6.4, 9.4].filter((z) => z < zB)) for (const d of [-0.5, 0.5]) bar('galv', [X(-0.5), beam(z) - 0.2, z], [xm, rope(z) + 0.2, z + d], 0.1, 0.16);
      box('dark', 0.9, 0.8, 1.3, xc, beam(zB - 1.7) + 0.65, zB - 1.7); box('steel', 0.7, 1.1, 0.6, xc, beam(zB - 3) + 0.8, zB - 3);
      for (let z = zB - 0.85; z > zA + 0.9; z -= 0.26) {
        const v = new THREE.Vector3(xm, rope(z), z).applyMatrix4(F);
        stock.push({ x: v.x, y: v.y, z: v.z, k: stock.length, low: Math.max(v.y - POMA_PERCH + 0.15 * Math.sin(stock.length * 2.4), Terrain.height(v.x, v.z) + 1) });
      }
      // the walkway over it, with a double handrail, and a ladder up the front mast
      const xw = X(-1.18), xo = X(-1.74), deck = (z) => beam(z) - 0.33, z0 = 0.3, z1 = zB + 0.8, n = Math.round((z1 - z0) / 2.2);
      this._plank(parts, 'grate', F, [xw, deck(z0), z0], [xw, deck(z1), z1], 1.2, 0.1);
      for (const h of [1.25, 2.5]) { tube('galv', [xo, deck(z0) + h, z0], [xo, deck(z1) + h, z1], 0.06); tube('galv', [xo, deck(z1) + h, z1], [X(-0.6), deck(z1) + h, z1], 0.06); }
      for (let k = 0; k <= n; k++) { const z = z0 + ((z1 - z0) * k) / n; tube('galv', [xo, deck(z) - 0.1, z], [xo, deck(z) + 2.5, z], 0.06); bar('galv', [X(-0.5), deck(z) - 0.1, z], [xo, deck(z) - 0.1, z], 0.1); }
      for (const dz of [-0.42, 0.42]) tube('galv', [X(0.72), foot[1] + 0.4, zB + dz], [X(0.72), beam(zB) + 1.6, zB + dz], 0.05);
      for (let y = foot[1] + 1; y < beam(zB) + 0.4; y += 0.75) tube('galv', [X(0.72), y, zB - 0.42], [X(0.72), y, zB + 0.42], 0.04);
      // the guide tubes round the back of the bullwheel, on chains from a bent pipe: from a rod under the return rope's wheel to the
      // magazine, two of them on along it; and one that sweeps the platters in from the inside
      const back = zC - r - 1.7, mast = X(-0.4);
      bent('galv', [[cx, yb + 0.1, zC - 0.9], [cx, yb + 1.1, back + 2], [cx, yb + 1.5, back + 0.75], [cx, yb + 1.25, back + 0.15], [cx, yb + 0.5, back], [cx, top - 3, back], [cx, top - 6.9, back]], 0.15);
      tube('galv', [xr, yA, dn.s], [xr, top - 8.3, dn.s], 0.06);
      for (const [dy, R, end] of [[2.8, r + 0.5, zA], [4.7, r + 0.75, 6.2], [7.9, r + 1, zB - 0.5]].slice(0, steep ? 2 : 3)) {
        const h = (z) => top - dy - 0.04 * (z - back), round = Array.from({ length: 9 }, (_, k) => [cx + i * R * Math.cos((k * Math.PI) / 8), zC - R * Math.sin((k * Math.PI) / 8)]);
        const path = [[xr, dn.s], [cx + i * (R + 0.1), -0.4], ...round, [xu - i * 0.15, -0.9], [xu + i * 0.6, 0.5], [xm - i * 0.55, zA]];
        if (end > zA + 1) path.push([xm - i * 0.55, (zA + end) / 2], [xm - i * 0.55, end]);
        bent('dark', path.map(([x, z]) => [x, h(z), z]), 0.09);
        bar('galv', [mast, h(zA), zA], [xm - i * 0.55, h(zA), zA], 0.09);
        tube('dark', [cx, h(back) + 1.1, back], [cx, h(zC - R), zC - R], 0.05); tube('dark', [cx, h(back) + 1.1, back], [cx, h(back) + 0.4, back + 0.06], 0.05);
      }
      bent('dark', [[xc, beam(0.7) - 0.5, 0.7], [xc + i * 0.1, top - 3.4, 0.6], [xc + i * 0.3, top - 4.8, -0.4], [xc - i * 0.3, top - 5.6, -1.9], [xc - i * 0.9, top - 6.6, -2.2], [xc - i * 0.7, top - 7.9, -1], [mast, top - 8.8, 1.2]], 0.09);
      // control boxes on the rear mast, and signs for the riders behind it
      for (const [y, h] of [[3, 2], [5.6, 1.7]]) box('shell', 0.7, h, 1.5, X(0.8), foot[0] + y, zA);
      for (let k = 0; k < (T.dual ? 1 : 2); k++) this._pomaSign(parts, F, X(0.1 + 1.85 * k), zA - 1.2, k);
    }
    const n = stock.length / lines.length;                       // both magazines of a dual Poma fill up from the front together
    this._stock.push(...stock.sort((p, q) => (p.k % n) - (q.k % n)));
    const hx = -(T.gauge + (T.dual ? T.ropes[1] + 6.3 : 7.2));
    if (!steep) return this._operatorHut(parts, F, -(T.gauge + (T.dual ? T.ropes[1] + 5.4 : 5.8)), zB - 4, true, 1.15);
    this._shed(parts, F, hx + 0.8, zA - 10);
    for (const h of [0.9, 1.9]) for (let k = 0; k < 3; k++) {        // timber rails that lead the riders in
      const at = (k) => [hx + 4.4, this._floor(F, hx + 4.4, 1.5 - k * 2.5) + 0.3, 1.5 - k * 2.5], [a, b] = [at(k), at(k + 1)];
      if (h < 1) for (const q of k ? [b] : [a, b]) this._box(parts, 'timber', F, 0.26, 3.2, 0.26, q[0], q[1] + 0.7, q[2]);
      this._bar(parts, 'timber', F, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.16, 0.22);
    }
  },
  // the older stations' cabin: a wide shed of light boards down to the ground, one sloping roof, windows to the lift
  _shed(parts, F, x, z) {
    const w = 3.8, d = 6.2, at = [[-w, -d], [-w, d], [w, -d], [w, d]].map(([a, b]) => this._floor(F, x + a, z + b)), up = Math.max(0, ...at);
    const P = { add: (k, g, M) => parts.add('house:' + k, g, M) }, H = F.clone().multiply(new THREE.Matrix4().makeTranslation(x, up, z)), low = Math.min(0, ...at) - up - 1;
    const S = new THREE.Shape([[-w, low], [w, low], [w, 4.9], [-w, 8.8]].map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(S, { depth: 2 * d, bevelEnabled: false }); g.translate(0, 0, -d);
    parts.add('timber', g, H);
    const a = Math.atan(-3.9 / (2 * w)), roof = (key, t, y, over) => { const g = new THREE.BoxGeometry((2 * w + over) / Math.cos(a), t, 2 * d + over); g.rotateZ(a); g.translate(0, 6.85 + y, 0); parts.add(key, g, H); };
    roof('slate', 0.3, 0.1, 2.6);
    for (const [dir, dist, at] of [[0, d, 0], [2, d, 0], [1, w, -3], [1, w, 0]]) Looks.window(P, H, dir, dist, at, 3, 1.7, 1.6);
    Looks.box(P, 'dark', H, 0.16, 3.4, 1.5, w + 0.05, 1.9, 3.4);
  },
  // a yellow and blue sign for the riders (how to take the platter), facing down the line
  _pomaSign(parts, F, x, z, k) {
    const y = this._floor(F, x, z) + 0.3, box = (key, w, h, dx, dy, dz = -0.07) => this._box(parts, key, F, w, h, 0.05, x + dx, y + 2.1 + dy, z + dz);
    for (const dx of [-0.7, 0.7]) this._box(parts, 'galv', F, 0.12, 3.6, 0.12, x + dx, y + 1.4, z + 0.08);
    box('pad', 1.78, 2.4, 0, 0, 0); box('edge', 1.62, 1.8, 0, 0.22, -0.03); box('edge', 1.2, 0.16, 0, -0.93, -0.03);
    const m = k ? 0.1 : -0.1, at = (key, a, b, w) => this._bar(parts, key, F, [x + a[0], y + 2.1 + a[1], z - 0.07], [x + b[0], y + 2.1 + b[1], z - 0.07], w, 0.05);
    this._tube(parts, 'pad', F, [x + m, y + 3.02, z - 0.1], [x + m, y + 3.02, z - 0.04], 0.15);      // a skier, two poles and a red arrow
    at('pad', [m, 0.76], [m, 0.12], 0.4);
    for (const d of [-1, 1]) { at('pad', [m + d * 0.17, 0.72], [m + d * 0.4, 0.24], 0.13); at('pad', [m + d * 0.11, 0.14], [m + d * 0.13, -0.55], 0.16); at('pad', [m + d * 0.4, 0.26], [m + d * 0.52, -0.5], 0.04); }
    const r = k ? -0.62 : 0.62; at('marker', [r, 0.75], [r, 0.35], 0.1); at('marker', [r - 0.12, 0.42], [r, 0.25], 0.09); at('marker', [r + 0.12, 0.42], [r, 0.25], 0.09);
  },
  // The place to get off halfway: a strip of snow beside the track, nearly level, an orange net across its upper end, the blue sign to let
  // go beside that, and one further down that announces it.
  _exitSpot(parts, F, l) {
    const T = l.T, { s, off } = this.exitAt(l), i = -Math.sign(off), xt = T.dual ? i * T.gauge : -T.gauge, x0 = xt + i * 2.4, x1 = -off + i * 2, z0 = s - 10, z1 = s + 8;
    const G = (x, z) => this._floor(F, x, z) + 0.3, xm = (x0 + x1) / 2, m = (G(xm, z1) - G(xm, z0)) / (z1 - z0), y0 = G(xm, s + 3) + 0.2;
    const top = (x, z) => Math.max(G(x, z) + 0.15, y0 + (z - s - 3) * m * 0.3 - Math.abs(x - x0) * 0.04), N = 9, xs = Array.from({ length: N + 1 }, (_, k) => x0 + ((x1 - x0) * k) / N);       // (close enough for no ground to show through)
    const bank = (x, z, y, dx, dz) => { const w = 0.6 + (y - G(x, z)) * 2; return [x + dx * w, G(x + dx * w, z + dz * w) - 0.4, z + dz * w]; };       // the foot of its slope
    const row = (z) => [bank(xs[0], z, top(xs[0], z), -i, 0), ...xs.map((x) => [x, top(x, z), z]), bank(x1, z, top(x1, z), i, 0)], rows = [], W = N + 3;
    for (let z = z0; z <= z1; z += 1.5) rows.push(row(z));
    rows.unshift(rows[0].map(([x, y, z]) => bank(x, z, y, 0, -1))); rows.push(rows[rows.length - 1].map(([x, y, z]) => bank(x, z, y, 0, 1)));
    const idx = [], geo = new THREE.BufferGeometry();
    for (let k = W; k < rows.length * W; k += W) for (let b = k - W + 1; b < k; b++) { const a = b - 1, c = b + W, d = a + W; idx.push(...(i > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rows.length * W * 2), 2)); geo.setIndex(idx); geo.computeVertexNormals();
    parts.add('bank', geo, F);
    for (let k = 0; k <= N; k += 3) this._box(parts, 'marker', F, 0.22, 3.4, 0.22, xs[k], top(xs[k], z1) + 1.5, z1);
    for (const h of [0.9, 1.7, 2.5]) this._bar(parts, 'orange', F, [x0, top(x0, z1) + h, z1], [x1, top(x1, z1) + h, z1], 0.06, 0.5);
    this._box(parts, 'marker', F, 0.22, 3.4, 0.22, x1, top(x1, z0) + 1.5, z0);
    // the signs face the riders coming up: to them -x is on the right
    for (const [far, x, z] of [[0, x0 + i * 1.8, z1 + 0.8], [1, xt + i * 4.4, z0 - 22]]) {
      const y = Math.max(G(x, z), far ? -Infinity : top(x, z1)), w = 3.4, u = (far + (i > 0 ? 2 : 0)) / 4, face = new THREE.PlaneGeometry(w, w), uv = face.attributes.uv;
      for (const dx of [-1.1, 1.1]) this._box(parts, 'galv', F, 0.16, 5.6, 0.16, x + dx, y + 2.4, z + 0.12);
      this._box(parts, 'galv', F, w, w, 0.08, x, y + 3.9, z);
      for (let k = 0; k < uv.count; k++) uv.setX(k, u + uv.getX(k) / 4);
      face.rotateY(Math.PI); face.translate(x, y + 3.9, z - 0.06); parts.add('exitSign', face, F);
    }
  },
  // what is on them: let go here / the exit is coming, each with its arrow to the right and to the left
  exitSigns() {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 256;
    g.textAlign = 'center'; g.lineCap = g.lineJoin = 'round';
    for (let k = 0; k < 4; k++) {
      const X = k * 256, d = k < 2 ? 1 : -1, line = (w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach(([x, y], j) => (j ? g.lineTo(X + 128 + d * x, y) : g.moveTo(X + 128 + d * x, y))); g.stroke(); };
      g.fillStyle = '#f4f6f8'; g.fillRect(X, 0, 256, 256); g.fillStyle = '#1b58b5'; g.fillRect(X + 9, 9, 238, 238); g.fillStyle = g.strokeStyle = '#ffffff';
      if (k % 2) {
        g.font = 'bold 46px sans-serif'; g.fillText('AUSSTIEG', X + 128, 72, 220); g.font = 'bold 62px sans-serif'; g.fillText('EXIT', X + 128, 138);
        line(20, [-74, 194], [74, 194]); line(20, [36, 162], [74, 194], [36, 226]);
      } else {                                         // a skier turning off the track, the platter going on up without them
        g.beginPath(); g.arc(X + 128 - d * 34, 62, 17, 0, 7); g.fill();
        line(26, [-34, 96], [-28, 138]); line(13, [-30, 100], [6, 118]); line(15, [-28, 140], [-8, 168], [-22, 200]); line(9, [-62, 206], [40, 206]);
        line(7, [-112, 22], [-78, 104]); line(12, [-94, 110], [-62, 98]);
        line(18, [22, 72], [96, 72]); line(18, [66, 42], [98, 72], [66, 102]);
        g.font = 'bold 34px sans-serif'; g.fillText('EXIT', X + 190, 168);
      }
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    return Looks.surf(0xffffff, 'plain', { map: t, rough: 0.5 });
  },
  // A modern drive for platters that stay on the rope: one round column, a closed housing on it, a guide wheel over each rope
  _pomaColumn(parts, F, o, lines, H, T, rope) {
    const zc = o * 2, z = zc - o * 7;
    const post = (x, z, top, w, f) => { const y = this._footing(parts, F, f, f, x, z, 0.15); this._box(parts, 'galv', F, w, top - y + 0.1, w, x, (top + y - 0.1) / 2, z); };
    for (const [cx, r, xu] of lines) {
      post(cx, zc, H - 0.45, 0.6, 1.6);
      this._spin('flat', F, [cx, H, zc], r, 'y', 1);
      this._strut(parts, 'dark', F, [cx, H - 0.45, zc], [cx, H + 0.4, zc], 0.3);
      const k = Math.min(1, r / 3.2);                                            // the drive under the wheel, in two parts
      this._box(parts, 'crimson', F, 1.55 * k, 1.5, 1.55 * k, cx, H - 1.1, zc); this._box(parts, 'crimson', F, 0.96 * k, 1.95, 0.96 * k, cx, H - 2.83, zc); this._box(parts, 'crimson', F, 0.3, 0.55, 0.5, cx - 0.6 * k, H - 2.9, zc);
      for (const dy of [-0.22, 0.22]) { const rim = new THREE.TorusGeometry(r, 0.16, 8, 40); rim.rotateX(Math.PI / 2); rim.translate(cx, H + dy, zc); parts.add('crimson', rim, F); }
      this._strut(parts, 'dark', F, [cx, H + 0.3, zc], [cx, H + 1.6, zc], 0.4); this._strut(parts, 'dark', F, [cx - r - 1.3, H + 1.6, zc], [cx + r + 1.3, H + 1.6, zc], 0.7);      // the beam it turns under
      const G = r + 1.3, top = H + 2.6, low = H - 3.1, C = [[cx - G, zc - G], [cx + G, zc - G], [cx + G, zc + G], [cx - G, zc + G]];      // the guard frame
      C.forEach(([gx, gz], i) => {
        const [nx, nz] = C[(i + 1) % 4];
        this._strut(parts, 'slate', F, [gx, low, gz], [gx, top + 0.8, gz], 0.24);      // (hung: it doesn't reach the ground)
        for (const y of [top, low]) if (i % 2) this._strut(parts, 'slate', F, [gx, y, gz], [nx, y, nz], 0.18);
      });
      this._strut(parts, 'blue', F, [cx - G, low, zc + o * G], [cx + G, low, zc + o * G], 0.2);      // on the side away from the line: the platters don't come there
      for (const e of [-G, G]) this._strut(parts, 'slate', F, [cx + e, top, zc], [cx + e * 0.85, H + 1.6, zc], 0.3);
      for (const e of [-G, G]) this._strut(parts, 'slate', F, [cx + e, top, zc - G], [cx + e, top, zc + G], 0.3);
      for (const [x, ret] of [[xu, false], [2 * cx - xu, true]]) {
        const out = Math.sign(x - cx) || 1, y = rope(ret, -o * z) + 0.85, xp = x + out * 1.5;
        post(xp, z, y + 0.45, 0.35, 1);
        this._strut(parts, 'galv', F, [xp, y + 0.3, z], [x + out * 0.4, y + 0.3, z], 0.24);
        this._strut(parts, 'galv', F, [x + out * 0.4, y + 0.3, z], [x + out * 0.4, y, z], 0.16);
        this._strut(parts, 'dark', F, [x + out * 0.4, y, z], [x, y, z], 0.12);
        this._spokedWheel(parts, F, [x, y, z], 0.85, 'x', undefined, ret ? 1 : -1);
      }
    }
    this._operatorHut(parts, F, -(T.gauge + (T.dual ? T.ropes[1] + 5.5 : 6.4)), zc - o * 5);
  },
  // Poma top (return) stations, after photos and the maker's drawing: the bullwheel floats in the air, well in front of a mast,
  // held only by a cable that carries on in line with the rope (rise: how steeply, m per m) and a concrete block that pulls it.
  // Older types: per line an A-tower, a round leg and an inclined ladder leg on a concrete base.
  _pomaReturn(parts, F, o, lines, H, rise) {
    if (this._pomaStyle === 'tatra') return this._tatraReturn(parts, F, o, lines, H, rise);
    for (const [cx, r] of lines) {
      const zT = o * (r + 10.5), y0 = this._footing(parts, F, 3, 6.4, cx, zT + o * 2.2, 0.2) - 0.1;
      const hT = this._pullFrom(H, r, rise, zT * o, this._floor(F, cx, zT + o * 4.6) + 8.5);
      this._tube(parts, 'galv', F, [cx + 0.5, y0, zT], [cx + 0.2, hT, zT], 0.4);                      // round leg
      for (let k = 1; k <= 4; k++) { const y = (hT * k) / 5; this._tube(parts, 'galv', F, [cx + 0.5 - 0.3 * (y / hT), y - 0.07, zT], [cx + 0.5 - 0.3 * (y / hT), y + 0.07, zT], 0.45); }
      const L0 = [cx - 0.8, y0, zT + o * 4.6], L1 = [cx - 0.75, hT, zT + o * 0.4];                    // ladder leg
      for (const dx of [-0.25, 0.25]) this._strut(parts, 'galv', F, [L0[0] + dx, L0[1], L0[2]], [L1[0] + dx, L1[1], L1[2]], 0.11);
      for (let y = y0 + 0.6; y < hT - 0.3; y += 0.42) {
        const u = (y - y0) / (hT - y0);
        this._box(parts, 'galv', F, 0.5, 0.05, 0.05, L0[0] + (L1[0] - L0[0]) * u, y, L0[2] + (L1[2] - L0[2]) * u);
      }
      this._strut(parts, 'galv', F, [cx + 0.2, hT, zT], [L1[0], hT, L1[2]], 0.2);
      this._floatingWheel(parts, F, o, cx, H, r, rise, hT, zT, y0 + 2.6, [2, 2.6, 0.9]);
    }
  },
  // the middle of a floating wheel's small pulley: [height, distance from the node]
  _pullAt(H, r, rise) { const n = Math.hypot(1, rise), u = (r + PULL.front) / n; return [H + rise * (2 + u) + PULL.up, 2 + u]; },
  // how high the head of a mast at z stands for its cable to run on from a wheel of radius r at the rope's rise (at least `low`, clear of a hill behind)
  _pullFrom(H, r, rise, z, low) { const [y, zs] = this._pullAt(H, r, rise); return Math.max(low, y + rise * (z + PULL.back - zs) - (PULL.R - PULL.r) * Math.hypot(1, rise) - PULL.over); },
  // A return bullwheel free to move along the line, lying in the plane of its ropes, in a light frame with a small pulley behind it
  // and a black hoop under it that keeps the poles from swinging out as they go round. One cable runs from the mast's head (yT, zT)
  // round that pulley, back over the pulley on the head and straight down to a concrete block (w, h, d; its middle at yW).
  _floatingWheel(parts, F, o, cx, H, r, rise, yT, zT, yW, [w, h, d]) {
    const Q = PULL, n = Math.hypot(1, rise), zc = o * 2, yc = H + 2 * rise, [y, zs0] = this._pullAt(H, r, rise), zs = o * zs0, yp = yT + Q.over, zp = zT + o * Q.back;
    const on = (x, u, v) => [cx + x, yc + (rise * u) / n + v, zc + (o * u) / n], bar = (k, a, b, t) => this._strut(parts, k, F, a, b, t);      // x across, u up along the wheel's plane, v above it
    this._spin('flat', F.clone().multiply(new THREE.Matrix4().makeTranslation(cx, yc, zc)).multiply(new THREE.Matrix4().makeRotationX(-o * Math.atan(rise))), [0, 0, 0], r, 'y', 1);
    bar('dark', on(0, 0, -0.3), on(0, 0, Q.up), 0.24);
    for (const x of [-0.14, 0.14]) bar('galv', on(x, -0.9 * r, Q.up), on(x, r + Q.front + 0.15, Q.up), 0.12);                      // the frame's two bars, the pulley between them
    const out = r + Q.hoop, arc = Array.from({ length: 19 }, (_, k) => { const t = (k / 18) * Math.PI; return on(out * Math.cos(t), out * Math.sin(t), -Q.drop * (0.75 + 0.25 * Math.sin(t))); });
    bar('galv', on(-out, 0, Q.up), on(out, 0, Q.up), 0.14);                                                                        // the crossbar the hoop hangs from
    for (const k of [-1, 1]) { bar('galv', on(k * out, 0, Q.up), on(k * out, 0, -0.75 * Q.drop), 0.12); bar('galv', on(k * out, 0, Q.up), on(0, r, Q.up), 0.1); }
    for (let k = 1; k < arc.length; k++) this._tube(parts, 'rubber', F, arc[k - 1], arc[k], 0.11);
    this._spokedWheel(parts, F, [cx, y, zs], Q.r - 0.04, 'x', 0.05);
    this._spokedWheel(parts, F, [cx, yp, zp], Q.R - 0.04, 'x');
    for (const [v, z, k] of [[y, zs, 0.25], [yp, zp, 0.45]]) this._tube(parts, 'dark', F, [cx - k, v, z], [cx + k, v, z], 0.07);
    for (const dx of [-0.38, 0.38]) bar('galv', [cx + dx, yT - 0.4, zT], [cx + dx, yp + 0.1, zp], 0.14);                         // the cheeks that carry the head's axle
    // the cable over both pulleys (t: the way round one, 0 on top of it, towards the wheel), and back to the head under them
    const D = o * (zp - zs), t = Math.atan2(yp - y, D) + Math.asin((Q.R - Q.r) / Math.hypot(D, yp - y));
    const rim = (v, z, R, a) => [cx, v + R * Math.cos(a), z - o * R * Math.sin(a)], path = [[cx, yT - 0.15, zT - o * 0.45]];
    const t0 = Math.atan2(yT - 0.15 - y + Q.r, D - 0.45 - Q.back);
    for (let k = 0; k <= 12; k++) path.push(rim(y, zs, Q.r, Math.PI + t0 + ((t - Math.PI - t0) * k) / 12));
    for (let k = 0; k <= 12; k++) path.push(rim(yp, zp, Q.R, t + ((-Math.PI / 2 - t) * k) / 12));
    for (let k = 1; k < path.length; k++) this._tube(parts, 'dark', F, path[k - 1], path[k], 0.05);
    const B = new Parts(), C = new Parts(), zW = zp + o * Q.R, top = new THREE.Vector3(cx, yp, zW).applyMatrix4(F).y;
    this._box(B, 'concrete', F, w, h, d, cx, yW, zW);
    this._tube(C, 'dark', F, [cx, yp, zW], [cx, yW + h / 2, zW], 0.05);
    if (this._blocks) this._blocks.push({ B, C, top, len: yp - yW - h / 2 });
  },
  // The blocks and the cables they hang on are meshes of their own (l.blocks): they rise a little with the riders on the rope
  _buildBlocks(l, g, mat) {
    l.blocks = this._blocks.map(({ B, C, top, len }) => { const block = new THREE.Group(), cable = new THREE.Group(); B.build(block, mat); C.build(cable, mat); g.add(block, cable); return { block, cable, top, len }; });
    this._blocks = null; l.blockUp = 0;
  },
  moveBlocks(l) {
    if (!l.blocks || !l.blocks.length || l.planned) return;
    const secs = Net.whole(l), full = secs.reduce((n, x) => n + x.upPath.length, 0) / (this.speed(l) * this.interval(l)) * l.T.seats, on = secs.reduce((n, x) => n + x.carriers.reduce((m, c) => m + c.riders.filter(Boolean).length, 0), 0);
    l.blockUp += (Math.min(1, on / Math.max(1, full)) - l.blockUp) * 0.03;
    const up = (BLOCK_LIFT * l.blockUp) / this.scale(l.T);
    for (const { block, cable, top, len } of l.blocks) { block.position.y = up; cable.scale.y = (len - up) / len; cable.position.y = top * (1 - cable.scale.y); }
  },
  // Tatrapoma H: one tube mast leaning back from the pull with a ladder up its front, the block between two guide rails behind it.
  _tatraReturn(parts, F, o, lines, H, rise) {
    for (const [cx, r] of lines) {
      const zF = o * (r + 8), zT = zF + o * 3.3, y0 = this._footing(parts, F, 2, 2, cx, zF, 0.25);
      const hT = this._pullFrom(H, r, rise, zT * o, this._floor(F, cx, zT + o * 1.6) + 6.5);
      const at = (u) => [cx, y0 - 0.1 + (hT - y0) * u, zF + (zT - zF) * u];
      this._tube(parts, 'galv', F, at(0), at(1), 0.42);
      for (let k = 1; k < 5; k++) this._tube(parts, 'galv', F, at(k / 5 - 0.006), at(k / 5 + 0.006), 0.48);
      for (let u = 0.1; u < 0.93; u += 0.45 / (hT - y0)) { const q = at(u); this._box(parts, 'galv', F, 0.5, 0.05, 0.06, cx, q[1], q[2] - o * 0.55); }   // rungs
      const zW = zT + o * (PULL.back + PULL.R), yb = this._footing(parts, F, 2.6, 1.6, cx, zW, 0.2), yW = yb + 2;
      this._floatingWheel(parts, F, o, cx, H, r, rise, hT, zT, yW, [1.9, 1.9, 1.1]);
      for (const sx of [-1, 1]) {
        this._strut(parts, 'galv', F, [cx + sx * 1.05, yb - 0.1, zW], [cx + sx * 1.05, hT, zW], 0.16);
        this._strut(parts, 'galv', F, [cx + sx * 1.05, hT - 0.1, zW], [cx + sx * 0.3, hT - 0.1, zT], 0.16);
      }
    }
  },
  // Poma boarding (bottom) or arrival (top) area on the uphill tracks `ups` (local x): a mat lying on the
  // snow where the riders start or get off, and at the bottom an open start gate over each track.
  _pomaBoarding(parts, F, o, drive, ups, len) {
    const z0 = drive ? 0.5 * o : -o, z1 = z0 - o * len;
    for (const x of ups) {
      this._mat(parts, drive ? 'rubber' : 'grate', F, 2.4, x, z0, z1);
      if (!drive) continue;
      const zg = z1 - o * 0.5, b = x < 0 ? 1.5 : -1.5;         // the gate where the mat ends: two posts, its bar swung open along the track
      for (const sx of [-1, 1]) { const y = this._floor(F, x + sx * 1.5, zg) + 0.3; this._box(parts, 'dark', F, 0.15, 1.8, 0.15, x + sx * 1.5, y + 0.6, zg); }
      const yb = this._floor(F, x + b, zg) + 1.65;
      for (let k = 0; k < 6; k++) this._box(parts, k % 2 ? 'dark' : 'edge', F, 0.14, 0.14, 0.47, x + b, yb, zg - o * (0.23 + k * 0.47));
    }
  },
  // a mat w wide from z0 to z1 at x, lying on the ground
  _mat(parts, key, F, w, x, z0, z1) {
    const L = Math.abs(z1 - z0), n = Math.ceil(L / 1.5), g = new THREE.PlaneGeometry(w, L, 2, n).rotateX(-Math.PI / 2).translate(x, 0, (z0 + z1) / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, this._floor(F, P.getX(i), P.getZ(i)) + 0.45);
    g.computeVertexNormals(); parts.add(key, g, F);
  },
  _bullwheel(parts, F, R, x, y, z, key = 'bull') {
    if (this._loopWheels) this._loopWheels.push({ F, R, x, y, z });     // the rope will wrap round it
    if (this._pair && key === 'bull' && this._spin(key, F, [x, y - TWIN, z], R, 'y', 1)) y += TWIN;      // (one wheel over the other, a rope each)
    if (this._spin(key, F, [x, y, z], R, 'y', 1)) { if (key !== 'bowl' && key !== 'dish') this._cyl(parts, 'steel', F, 0.9, 0.9, 1.4, x, y - 0.7, z, 12); return; }
    const rim = new THREE.TorusGeometry(R, 0.45, 6, 40); rim.rotateX(Math.PI / 2); rim.translate(x, y, z); parts.add('rubber', rim, F);
    this._cyl(parts, 'steel', F, 0.9, 0.9, 1.4, x, y - 0.7, z, 12);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      this._strut(parts, 'steel', F, [x - Math.cos(a) * R, y, z - Math.sin(a) * R], [x + Math.cos(a) * R, y, z + Math.sin(a) * R], 0.35);
    }
  },
  // Sheave battery of one train in the line frame FL (x across, y absolute height, z = metres along
  // the line): wheels on the rope curve, paired into bogies, bogies hung from a continuous balancer.
  // Platform head of a twin-leg pylon: main beams under both sheave trains following their curve,
  // cross beams, and a trapezoidal gantry over the ropes at each end.
  _twinHead(parts, FL, l, t, reach) {
    const T = l.T, beamDrop = t.mode === 'hold' ? -(2 * t.r + 1.6) : 2 * t.r + 1.2;
    const yB = (s) => t.yAt(s) - beamDrop, s0 = t.s0 - 1.5, s1 = t.s1 + 1.5, n = Math.max(2, Math.ceil((s1 - s0) / 3));
    // under the ropes the platform stays between the two tracks, so the hangers pass outside it
    const xb = T.gauge - 0.8, xo = t.mode === 'hold' ? reach + 1.6 : xb;
    for (let k = 0; k < n; k++) {
      const a = s0 + ((s1 - s0) * k) / n, b = s0 + ((s1 - s0) * (k + 1)) / n;
      for (const x of new Set([-xb, xb, -xo, xo])) this._strut(parts, 'galv', FL, [x, yB(a), a], [x, yB(b), b], Math.abs(x) > reach ? 0.45 : 1.0);
      if (k % 2 === 0) this._strut(parts, 'galv', FL, [-xo, yB(a), a], [xo, yB(a), a], 0.55);       // cross beams
      this._strut(parts, 'galv', FL, [-xb, yB(a), a], [xb, yB(b), b], 0.25);      // plan bracing
    }
    this._strut(parts, 'galv', FL, [-xo, yB(s1), s1], [xo, yB(s1), s1], 0.55);
    // gantries over the ropes at both ends
    for (const sg of [s0 + 1.2, s1 - 1.2]) {
      const yb = yB(sg), clear = t.mode === 'hold' ? yb + 1 : t.yAt(sg) + (t.mode === 'both' ? 2 * t.r : 0) + 1.6;
      const xt = Math.max(1.8, reach * 0.55), yt = Math.max(clear + 1.5, yb + 4.5);
      for (const sx of [-1, 1]) {
        this._strut(parts, 'galv', FL, [sx * xo, yb, sg], [sx * (xo - 0.4), clear, sg], 0.5);          // posts
        this._strut(parts, 'galv', FL, [sx * (xo - 0.4), clear, sg], [sx * xt, yt, sg], 0.5);         // inclined sides
        this._strut(parts, 'galv', FL, [sx * xo, yb, sg], [0, yt, sg], 0.2);                          // diagonals
      }
      this._strut(parts, 'galv', FL, [-xt - 0.6, yt, sg], [xt + 0.6, yt, sg], 0.55);                   // top beam
      for (const sx of [-1, 1]) this._box(parts, 'galv', FL, 0.6, 0.6, 0.6, sx * (xt + 0.6), yt, sg);
    }
  },

  // flat plank from p1 to p2 (direction in the y-z plane), `w` wide across the line, `th` thick
  // a box section from p1 to p2 in any direction, wx by wz across (kept facing the frame's x and z when it leans)
  _bar(parts, key, F, p1, p2, wx, wz) {
    const d = new THREE.Vector3(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]), L = d.length();
    if (L < 0.01) return;
    const g = new THREE.BoxGeometry(wx, L, wz);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    parts.add(key, g, F);
  },
  _plank(parts, key, F, p1, p2, w, th) {
    const dy = p2[1] - p1[1], dzz = p2[2] - p1[2], L = Math.hypot(dy, dzz);
    if (L < 0.01) return;
    const g = new THREE.BoxGeometry(w, th, L);
    g.rotateX(-Math.atan2(dy, dzz));
    g.translate(p1[0], (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
    parts.add(key, g, F);
  },

  // walkway beside a sheave train: follows the train's curve just below the wheels, outside the bogies
  _walkway(parts, FL, l, t) {
    const T = l.T, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs));
    // walkways run on the inner side of the trains
    const mgd = this.pylonType(l, l.profileP.prof[t.i]) === 'mgd', hr = mgd ? 1.3 : 1.1, x = Math.max(1.6, T.gauge - ext - (mgd ? 1.15 : 2.2)), drop = T.saddles ? 1.9 : (t.mode === 'hold' ? 1.6 : (mgd && t.mode !== 'both' ? t.r + 0.5 : 2 * t.r + 0.55));      // mgd: decks beside the wheels
    const rail = -1;                                                               // railing on the side away from the wheels
    const yAt = (s) => t.yAt(s) - drop;
    t.walk = { x, yAt };
    const sets = this._sets(t), W = t.wheelS, mid = (k) => (sets[k] && sets[k + 1] ? (W[sets[k].b] + W[sets[k + 1].a]) / 2 : Infinity);      // one for each head's wheels
    for (const sgn of [1, -1]) sets.forEach((q, i) => {
      const over = mgd ? 0.4 : 2, s0 = Math.max(W[q.a] - over, i ? mid(i - 1) + 0.3 : -Infinity), s1 = Math.min(W[q.b] + over, mid(i) - 0.3), n = Math.max(2, Math.ceil((s1 - s0) / 2.5)), X = sgn * x;
      let prev = null, prevPost = null;
      for (let k = 0; k <= n; k++) {
        const s = s0 + ((s1 - s0) * k) / n, y = yAt(s), pt = [X, y, s];
        if (prev) this._plank(parts, mgd ? 'dusk' : 'grate', FL, prev, pt, mgd ? 0.8 : 1.4, mgd ? 0.1 : 0.14);
        const rx = X + sgn * rail * (mgd ? 0.43 : 0.68), post = [rx, y + hr, s];
        this._strut(parts, mgd ? 'dusk' : 'galv', FL, [rx, y, s], post, 0.09);                                    // railing post
        if (prevPost) {
          this._strut(parts, mgd ? 'dusk' : 'galv', FL, prevPost, post, 0.1);                                      // handrail
          this._strut(parts, mgd ? 'dusk' : 'galv', FL, [prevPost[0], prevPost[1] - hr / 2, prevPost[2]], [post[0], post[1] - hr / 2, post[2]], 0.06);  // knee rail
        }
        prev = pt; prevPost = post;
      }
    });
  },

  // The wheels of a train by the pylon head that carries them, from wheel a to wheel b: linked pylons have a balancer each, for the pairs nearest to it
  _sets(t) {
    const W = t.wheelS, sets = (t.heads || [t.s]).map((s) => ({ s, a: Infinity, b: -1 }));
    for (let w = 0; w < W.length; w += 2) {
      const e = Math.min(w + 1, W.length - 1), m = (W[w] + W[e]) / 2, q = sets.reduce((p, x) => (Math.abs(x.s - m) < Math.abs(p.s - m) - 1e-6 ? x : p));
      q.a = Math.min(q.a, w); q.b = Math.max(q.b, e);
    }
    return sets.filter((q) => q.b >= 0);
  },
  // the balancer beam (its bogies' pivots) that the head at s carries
  _balOf(t, set, s) {
    const B = t.bal[set], q = B.length > 1 && this._sets(t).find((x) => Math.abs(x.s - s) < 0.01);
    return q ? B.slice(q.a >> 1, (q.b >> 1) + 1) : B;
  },
  _battery(parts, FL, l, t, sides) {
    const T = l.T, surface = T.kind === 'surface', own = this._sets(t), of = (w) => own.findIndex((q) => w >= q.a && w <= q.b);
    if (T.saddles) { this._saddles3s(parts, FL, T, t); return; }
    const sets = t.mode === 'both' ? ['support', 'hold'] : [t.mode];
    t.bal = {};
    const type = T.model === 'tbar' && this._drawnStyle(l, l.profileP, t), slim = type === 'tbarSlimMast' || type === 'tube' || (T.model === 'tbar' && this.isSplit(l) && type !== 'splitArch'), steel = type === 'tbarSlimMast' ? 'weathered' : 'steel';
    const mgdW = this.pylonType(l, l.profileP.prof[t.i]) === 'mgd', rw = mgdW || type === 'tube' ? t.r * 0.65 : t.r;       // the radius drawn
    for (const set of sets) {
      const few = type === 'tbarLean' && t.auto && !t.linked, W = few ? [t.s - 0.75, t.s + 0.75] : t.wheelS;
      const dir = set === 'hold' ? 1 : -1, centres = W.map((s) => {
        const th = Math.atan(t.slopeAt(s));
        return [s - Math.sin(th) * rw * dir, t.yAt(s) + Math.cos(th) * rw * dir];
      });
      // each pair's pin sits off the middle of its two wheels, square to the rope there (not straight
      // down: on a steep train that would skew the post)
      const off = dir * ((mgdW || type === 'tbarLean' || type === 'tbarSlimPortal') && t.mode !== 'both' ? 0 : slim ? 0.55 : rw + 0.6), bal = [], mids = [];
      const pin = (mz, my, ms) => { const th = Math.atan(t.slopeAt(ms)); return [mz - Math.sin(th) * off, my + Math.cos(th) * off]; };
      for (let w = 0; w + 1 < centres.length; w += 2) {
        const mz = (centres[w][0] + centres[w + 1][0]) / 2, my = (centres[w][1] + centres[w + 1][1]) / 2;
        mids.push([mz, my]); bal.push(pin(mz, my, (W[w] + W[w + 1]) / 2));
      }
      if (!bal.length) { mids.push([centres[0][0], centres[0][1]]); bal.push(pin(centres[0][0], centres[0][1], t.wheelS[0])); }
      t.bal[set] = bal;
      // both ropes run over sheaves, surface lifts too (the return rope needs holding up as well)
      for (const sgn of sides || (t.side ? [t.side] : [1, -1])) (T.ropes || [0]).forEach((o, k) => {
        // the train's frame is beside its rope, clear of the hangers (see _frameSide)
        const x = sgn * (T.gauge + o), bx = x + sgn * this._frameSide(T, o) * 0.55, dy = this.ropeDY(T, k);
        if (this.isSaddle(T, k)) { if (set === 'support') this._saddle(parts, FL, t, x); return; }
        if (dy) {                                          // the 3S haul rope: its own sheaves, lower down
          const c2 = centres.map(([cz, cy]) => [cz, cy + dy]), b2 = bal.map(([z, y]) => [z, y + dy]), m2 = mids.map(([z, y]) => [z, y + dy]);
          for (const [cz, cy] of c2) {
            const g = new THREE.CylinderGeometry(t.r * 0.8, t.r * 0.8, 0.3, 14); g.rotateZ(Math.PI / 2); g.translate(x, cy + t.r * 0.2 * (dir < 0 ? 1 : -1), cz); parts.add('rubber', g, FL);
          }
          for (let w = 0; w + 1 < c2.length; w += 2) this._strut(parts, 'steel', FL, [bx, c2[w][1], c2[w][0]], [bx, c2[w + 1][1], c2[w + 1][0]], 0.35);
          b2.forEach(([z, y], q) => this._strut(parts, 'steel', FL, [bx, m2[q][1], m2[q][0]], [bx, y, z], 0.3));
          for (let q = 0; q + 1 < b2.length; q++) this._strut(parts, 'steel', FL, [bx, b2[q][1], b2[q][0]], [bx, b2[q + 1][1], b2[q + 1][0]], 0.45);
          return;
        }
        if (type === 'portal' || type === 'splitOld') {      // a box portal's battery: twice as many, smaller
          const long = type === 'splitOld' ? 1.4 : 0, s0 = t.wheelS[0] - long, s1 = t.wheelS[t.wheelS.length - 1] + long, n = 2 * t.wheelS.length + (long && 4), rs = PORTAL_WHEEL, spin = (x < 0 ? 1 : -1) * (set === 'hold' ? -1 : 1);
          const at = Array.from({ length: n }, (_, k) => { const s = s0 + ((s1 - s0) * k) / (n - 1), th = Math.atan(t.slopeAt(s)); return [s - Math.sin(th) * rs * dir, t.yAt(s) + Math.cos(th) * rs * dir]; });
          at.forEach(([cz, cy], k) => {
            if (k) this._strut(parts, 'dark', FL, [bx, at[k - 1][1], at[k - 1][0]], [bx, cy, cz], 0.3);
            if (this._spin('groove', FL, [x, cy, cz], rs, 'x', spin)) return;
            const g = new THREE.CylinderGeometry(rs, rs, 0.3, 12); g.rotateZ(Math.PI / 2); g.translate(x, cy, cz); parts.add('rubber', g, FL);
          });
          const [a, b] = [at[1], at[Math.max(1, n - 2)]], th = Math.atan2(b[1] - a[1], b[0] - a[0]);      // the train's beam and its two stems, square to it
          const [A, B] = [a, b].map(([cz, cy]) => [bx, cy + Math.cos(th) * 1.1, cz - Math.sin(th) * 1.1]);
          [a, b].forEach(([cz, cy], k) => this._strut(parts, 'sage', FL, [bx, cy, cz], [A, B][k], 0.22));
          this._strut(parts, 'sage', FL, A, B, 0.3);
          const up = (q, k) => [bx, q[1] + Math.cos(th) * k, q[2] - Math.sin(th) * k], along = (q, k) => [bx, q[1] + Math.sin(th) * k, q[2] + Math.cos(th) * k];
          [A, B].forEach((q, k) => {
            const foot = [a, b][k], d = k ? -1 : 1;
            this._strut(parts, 'olive', FL, up(q, -0.2), up(q, 0.2), 0.42);
            this._strut(parts, 'dark', FL, [bx - 0.28, foot[1], foot[0]], [bx + 0.28, foot[1], foot[0]], 0.2);
            this._strut(parts, 'sage', FL, along(q, d * 0.8), up([bx, foot[1], foot[0]], 0.25), 0.12);
            this._strut(parts, 'olive', FL, along(q, -d * 0.15), along(q, -d * 0.6), 0.36);
          });
          return;
        }
        if (surface) for (const [cz, cy] of centres) {     // open spoked sheaves, as on button lifts
          if (this._spin(t.face || 'groove', FL, [x, cy, cz], t.r - 0.03, 'x', (x < 0 ? 1 : -1) * (set === 'hold' ? -1 : 1), T.twin ? 0.22 : undefined)) continue;      // (two ropes': slim, the bars' arms pass between them)
          const rim = new THREE.TorusGeometry(t.r - 0.07, 0.08, 6, 24); rim.rotateY(Math.PI / 2); rim.translate(x, cy, cz); parts.add('rubber', rim, FL);
          const tread = new THREE.TorusGeometry(t.r - 0.2, 0.05, 4, 24); tread.rotateY(Math.PI / 2); tread.translate(x, cy, cz); parts.add(steel, tread, FL);
          const hub = new THREE.CylinderGeometry(0.14, 0.14, 0.4, 8); hub.rotateZ(Math.PI / 2); hub.translate(x, cy, cz); parts.add('dark', hub, FL);
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            this._strut(parts, steel, FL, [x, cy, cz], [x, cy + Math.sin(a) * (t.r - 0.2), cz + Math.cos(a) * (t.r - 0.2)], 0.05);
          }
        }
        const turn = (x < 0 ? 1 : -1) * (set === 'hold' ? -1 : 1);       // the uphill rope (x < 0) runs along +z
        const thin = mgdW ? 0.5 : 1;                                               // (its wheels show past slimmer frames)
        // On chairlifts and gondolas each pair of wheels is a bogie rocking on its pin in the balancer: a
        // grip rolling over one wheel loads it more than its partner, so the bogie tips (Lifts.rockTrains)
        const rock = !surface && this._bogies, bogies = [];
        // and each head's wheels, with their balancer beam, rock on the hanger under the crossarm: the end a
        // grip is on goes down. (A twin-leg pylon's stand on its platform, a funitel's hang from a girder:
        // those stay put, only their bogies rock.)
        const trs = rock && t.heads && T.model !== 'funitel' ? own.map((q) => {
          const [pz, py] = this._balAt(bal.slice(q.a >> 1, (q.b >> 1) + 1), q.s), s0 = t.wheelS[q.a], s1 = t.wheelS[q.b];
          return { side: x < 0 ? 0 : 1, c: (s0 + s1) / 2, half: Math.max(1, (s1 - s0) / 2), pz, py, phi: 0, W: new THREE.Matrix4(), struts: [] };
        }) : [];
        if (rock) this._trains.push(...trs);
        if (rock) for (let w = 0; w + 1 < centres.length; w += 2) {
          const b = { side: x < 0 ? 0 : 1, x, sa: t.wheelS[w], sb: t.wheelS[w + 1], pz: bal[w >> 1][0], py: bal[w >> 1][1], train: trs[of(w)] || null,
                      ca: centres[w], cb: centres[w + 1], theta: 0, dA: 0, dB: 0, W: new THREE.Matrix4(), Wc: new THREE.Matrix4(), struts: [] };
          bogies.push(b); this._bogies.push(b);
        }
        centres.forEach(([cz, cy], w) => {
          if (surface) return;
          this._spinBogie = rock ? bogies[w >> 1] || null : null;
          if (this._spin('sheave', FL, [x, cy, cz], rw, 'x', turn)) return;
          const g = new THREE.CylinderGeometry(rw, rw, 0.36, 16); g.rotateZ(Math.PI / 2); g.translate(x, cy, cz); parts.add('rubber', g, FL);
          const hub = new THREE.CylinderGeometry(rw * 0.35, rw * 0.35, 0.46, 8); hub.rotateZ(Math.PI / 2); hub.translate(x, cy, cz); parts.add('steel', hub, FL);
        });
        this._spinBogie = null;
        for (let w = 0; w + 1 < centres.length; w += 2) {                                       // the bogie's side plate
          const p1 = [bx, centres[w][1], centres[w][0]], p2 = [bx, centres[w + 1][1], centres[w + 1][0]];
          if (rock) this._bogieStrut(bogies[w >> 1], FL, p1, p2, 0.45 * thin, mgdW); else this._strut(parts, mgdW ? 'dusk' : steel, FL, p1, p2, surface ? 0.16 : 0.45 * thin);
        }
        bal.forEach(([z, y], q) => {                                                            // and its post to the pin
          const p1 = [bx, mids[q][1], mids[q][0]], p2 = [bx, y, z];
          if (rock && bogies[q]) this._bogieStrut(bogies[q], FL, p1, p2, 0.35 * thin, mgdW); else this._strut(parts, mgdW ? 'dusk' : steel, FL, p1, p2, surface ? 0.14 : 0.35 * thin);
        });
        for (let q = 0; q + 1 < bal.length; q++) {                                             // each head's balancer beam
          const p1 = [bx, bal[q][1], bal[q][0]], p2 = [bx, bal[q + 1][1], bal[q + 1][0]], k = of(2 * q); if (of(2 * q + 2) !== k) continue;
          if (trs[k]) this._bogieStrut(trs[k], FL, p1, p2, 0.55 * thin, mgdW); else this._strut(parts, mgdW ? 'dusk' : steel, FL, p1, p2, surface ? 0.2 : 0.55 * thin);
        }
      });
    }
  },

  // 3S pylon head, after a photo of one: on each track the two track ropes rest on top of tall box
  // girders that follow the bend; between them, lower down, the haul rope runs over a line of sheaves,
  // each on a white cross bracket tying the girders together, with a yellow spring unit.
  _saddles3s(parts, FL, T, t) {
    const s0 = t.s0 - 3, s1 = t.s1 + 3, n = Math.max(4, Math.ceil((s1 - s0) / 1.5)), drop = -this.ropeDY(T, T.haulRope);
    const nose = T.ropes.some((r) => r) ? 0.12 : 0;             // (a 2S's haul rope is too close under the track rope for that)
    // past the outer sheaves the girders' noses curve down: a loaded rope leaves the pylon steeper than an empty one
    const at = (k) => { const s = s0 + ((s1 - s0) * k) / n, d = Math.max(0, t.s0 - s, s - t.s1); return [s, t.yAt(s) - nose * d * d]; };
    const half = Math.max(...T.ropes.map(Math.abs)), rw = 0.42;           // track ropes at ±half, sheave radius
    t.bal = { support: [[(t.s0 + t.s1) / 2, t.yAt((t.s0 + t.s1) / 2) - 1.55]] };   // where the pylon's posts meet the girders
    t.bal.hold = t.bal.support;
    const holdDown = t.mode === 'both';
    if (half === 0) {
      // 2S (one track rope, the haul rope under it): the rope lies on a grooved shoe held from the inner
      // side by a deep web, so the carriages' clamps and hangers pass on the outer side; the haul rope
      // runs on sheaves on brackets reaching out from the web's foot.
      for (const sgn of [1, -1]) {
        const xc = sgn * T.gauge, xin = xc - sgn * 0.55;
        for (let k = 0; k < n; k++) {
          const [sa, ya] = at(k), [sb, yb] = at(k + 1);
          this._plank(parts, 'frame', FL, [xc, ya - 0.2, sa], [xc, yb - 0.2, sb], 0.42, 0.14);                  // grooved shoe
          this._plank(parts, 'galv', FL, [(xc + xin) / 2, ya - 0.33, sa], [(xc + xin) / 2, yb - 0.33, sb], 0.6, 0.14);   // its arm to the web
          this._plank(parts, 'galv', FL, [xin, ya - 1.25, sa], [xin, yb - 1.25, sb], 0.24, 1.9);                // web
          this._plank(parts, 'galv', FL, [xin + sgn * 0.3, ya - 2.25, sa], [xin + sgn * 0.3, yb - 2.25, sb], 0.9, 0.12);   // bottom flange
        }
        for (let k = 1; k < n; k++) {
          const [sk, yk] = at(k), yh = yk - drop;
          this._spinTag = { side: xc > 0 ? 1 : 0, s: sk };            // (the line frame's +x is the down track)
          if (!this._spin('sheave', FL, [xc, yh - rw, sk], rw, 'x', xc < 0 ? 1 : -1)) {
            const g = new THREE.CylinderGeometry(rw, rw, 0.26, 16); g.rotateZ(Math.PI / 2); g.translate(xc, yh - rw, sk); parts.add('rubber', g, FL);
            const hub = new THREE.CylinderGeometry(rw * 0.4, rw * 0.4, 0.4, 8); hub.rotateZ(Math.PI / 2); hub.translate(xc, yh - rw, sk); parts.add('steel', hub, FL);
          }
          this._strut(parts, 'steel', FL, [xin, yh - rw, sk], [xc, yh - rw, sk], 0.12);                          // axle from the web
          this._box(parts, 'edge', FL, 0.22, 0.3, 0.26, xin - sgn * 0.2, yh - rw, sk);                          // yellow spring unit
          if (holdDown && k % 2 === 0) {                                                                      // roller on the haul rope from above
            const yr = yh + rw * 0.8 + 0.05;
            if (!this._spin('sheave', FL, [xc, yr, sk], rw * 0.7, 'x', xc < 0 ? -1 : 1)) { const r2 = new THREE.CylinderGeometry(rw * 0.7, rw * 0.7, 0.24, 16); r2.rotateZ(Math.PI / 2); r2.translate(xc, yr, sk); parts.add('rubber', r2, FL); }
            this._strut(parts, 'steel', FL, [xin, yr, sk], [xc, yr, sk], 0.1);
          }
          this._spinTag = null;
        }
      }
      return;
    }
    for (const sgn of [1, -1]) {
      const xc = sgn * T.gauge;
      for (const sx of [-1, 1]) {
        const x = xc + sx * half;
        for (let k = 0; k < n; k++) {
          const [sa, ya] = at(k), [sb, yb] = at(k + 1);
          this._plank(parts, 'frame', FL, [x, ya - 0.22, sa], [x, yb - 0.22, sb], 0.42, 0.14);              // grooved top the rope lies in
          this._plank(parts, 'galv', FL, [x + sx * 0.08, ya - 0.9, sa], [x + sx * 0.08, yb - 0.9, sb], 0.3, 1.25);   // box girder
          this._plank(parts, 'galv', FL, [x + sx * 0.2, ya - 1.5, sa], [x + sx * 0.2, yb - 1.5, sb], 0.7, 0.12);     // bottom flange
        }
      }
      // cross brackets with the haul rope sheaves, every 1.5 m or so
      for (let k = 1; k < n; k++) {
        const [sk, yk] = at(k), yh = yk - drop;
        this._spinTag = T.kind === 'tram' ? { side: xc > 0 ? 1 : 0, s: sk } : null;   // a jig-back's sheaves give under its cabins
        const yt = yh - 2 * rw - 0.25, out = Math.sign(xc) * (T.kind === 'tram' ? 1 : -1);                  // a U bracket under the sheave: the grips pass over it (a tramway's on the inner side, a 3S's on the outer)
        this._strut(parts, 'frame', FL, [xc - half * 0.6, yt, sk], [xc + half * 0.6, yt, sk], 0.22);
        for (const sx of [-1, 1]) this._strut(parts, 'frame', FL, [xc + sx * half * 0.6, yt, sk], [xc + sx * half, yk - 1.45, sk], 0.18);
        if (!this._spin('sheave', FL, [xc, yh - rw, sk], rw, 'x', xc < 0 ? 1 : -1)) {
          const g = new THREE.CylinderGeometry(rw, rw, 0.26, 16); g.rotateZ(Math.PI / 2); g.translate(xc, yh - rw, sk); parts.add('rubber', g, FL);
          const hub = new THREE.CylinderGeometry(rw * 0.4, rw * 0.4, 0.4, 8); hub.rotateZ(Math.PI / 2); hub.translate(xc, yh - rw, sk); parts.add('steel', hub, FL);
        }
        this._strut(parts, 'steel', FL, [xc + out * 0.25, yh - rw, sk], [xc + out * 0.25, yt, sk], 0.14);               // sheave fork
        this._box(parts, 'edge', FL, 0.22, 0.3, 0.26, xc + out * 0.42, yh - rw - 0.25, sk);                             // yellow spring unit
        if (holdDown && k % 2 === 0) {
          // hold-down roller pressing on the haul rope from above, on a fork from the side the grips don't
          // reach down on; they pass under it
          const yr = yh + 0.15 + rw * 0.8, fx = xc + out * 0.38;
          if (!this._spin('sheave', FL, [xc, yr, sk], rw * 0.8, 'x', xc < 0 ? -1 : 1)) { const r2 = new THREE.CylinderGeometry(rw * 0.8, rw * 0.8, 0.24, 16); r2.rotateZ(Math.PI / 2); r2.translate(xc, yr, sk); parts.add('rubber', r2, FL); }
          this._strut(parts, 'steel', FL, [fx, yr, sk], [xc + out * 0.1, yr, sk], 0.12);                          // axle, ending in the roller
          this._strut(parts, 'frame', FL, [fx, yr + 0.1, sk], [fx, yt, sk], 0.18);                         // fork from the bracket
          this._box(parts, 'edge', FL, 0.2, 0.28, 0.24, fx + out * 0.18, yr + 0.3, sk);                          // spring unit
        }
      }
    }
    this._spinTag = null;
  },

  // How far a wheel train's frame stands beside rope k (o: its offset in a pair), outwards positive. Outside a
  // pair of ropes; inside a single aerial rope or a T-bar's, whose hangers pass on the outer side.
  _frameSide(T, o) { return o ? Math.sign(o) : (T.kind === 'aerial' && !T.saddles) || T.model === 'tbar' ? -1 : 1; },

  // the point on a train's balancer beam (the chain of bogie pivots) at line position s
  _balAt(bal, s) {
    if (bal.length === 1 || s <= bal[0][0]) return bal[0];
    for (let k = 0; k + 1 < bal.length; k++) {
      const [z0, y0] = bal[k], [z1, y1] = bal[k + 1];
      if (s <= z1) { const u = (s - z0) / Math.max(1e-6, z1 - z0); return [s, y0 + (y1 - y0) * u]; }
    }
    return bal[bal.length - 1];
  },

  // a concrete footing square to frame M, so under a leaning pylon it leans with it: w x d, centred at
  // (x, z), its top `up` above the ground there (or at `top`), and its bottom below the ground under
  // every corner, so it never floats on a slope. Returns its top (in M's y).
  _footing(parts, M, w, d, x, z, up, top) {
    const fl = (a, b) => this._floor(M, a, b) + 0.3, cs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cs.push(fl(x + (sx * w) / 2, z + (sz * d) / 2));
    if (top == null) top = fl(x, z) + up;
    top = up < 0 ? Math.max(...cs) - 0.1 : Math.max(top, Math.max(...cs) + 0.4);     // shows above the ground all round; up < 0: mostly under the snow
    const lo = Math.min(top - 1.2, Math.min(...cs) - 0.6);
    this._box(parts, 'concrete', M, w, top - lo, d, x, (top + lo) / 2, z);
    if (this._feet) this._feet.push([M, x, z, w, d]);
    return top;
  },
  // An avalanche wedge before each foot of a pylon ([its frame, x, z, how wide, how deep]), after the "wreath" of Hofer and others (ISSW 2018, P02.5):
  // two concrete walls meet in a corner that points uphill, steel plates on their outer faces. They stand higher than dense snow flows and split it.
  // high: how high over the snow, see wedgeH.
  _wedges(parts, feet, high) {
    const big = high / 3.4;
    const round = [];                                               // the circles to shield: feet close together share one
    for (const [M, x, z, w, d] of feet) {
      const c = new THREE.Vector3(x, 0, z).applyMatrix4(M), r = Math.hypot(w, d) / 2, o = round.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < q.r + r + 3 * big);
      if (!o) { round.push({ x: c.x, z: c.z, r }); continue; }
      const D = Math.hypot(o.x - c.x, o.z - c.z), R = Math.max(o.r, r, (D + o.r + r) / 2), k = D ? (R - o.r) / D : 0;
      o.x += (c.x - o.x) * k; o.z += (c.z - o.z) * k; o.r = R;
    }
    for (const { x, z, r } of round) {
      const h = (a, b) => Terrain.height(x + a, z + b), up = Math.atan2(h(8, 0) - h(-8, 0), h(0, 8) - h(0, -8)), ra = r + 0.4 * big, za = ra * Math.SQRT2, L = 1.5 * ra + 2.5 * (big - 1);
      const F = new THREE.Matrix4().makeRotationY(up).setPosition(x, h(0, 0), z), fl = this._floor(F, 0, za), top = Math.max(fl + high, 4.3);        // its +z points uphill
      for (const k of [1, -1]) {
        const W = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, za)).multiply(new THREE.Matrix4().makeRotationY((k * 3 * Math.PI) / 4)), low = Math.min(this._floor(W, 0, 0), this._floor(W, 0, L)) - 0.8, n = Math.max(2, Math.round(L / 1.6)), t = 0.5 * big;
        this._box(parts, 'concrete', W, t, top - low, L, k * (t / 2 + 0.02), (top + low) / 2, L / 2);
        this._box(parts, 'concrete', W, t + 0.3, 0.25 * big, L + 0.3, k * (t / 2 - 0.05), top + 0.1, L / 2);
        for (let j = 0; j < n; j++) for (let y = top - 0.15; y > low + 0.8; y -= 1.3) { const a = Math.min(1.24, y - low - 0.6); this._box(parts, 'galv', W, 0.1, a, L / n - 0.06, -k * 0.04, y - a / 2, ((j + 0.5) * L) / n); }
        for (const z of L > 5 ? [0.4 * L, 0.85 * L] : [0.62 * L]) { const x = k * (r * 0.8 + 0.6 * big); this._strut(parts, 'concrete', W, [k * 0.8 * t, top - 1.4 * big, z], [x, this._floor(W, x, z) - 0.3, z], t); }           // buttresses behind each
      }
      const N = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, za)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4)), low = fl - 0.8, w = 0.24 + 0.1 * big;
      this._box(parts, 'steel', N, w, top + 0.1 - low, w, 0, (top + 0.1 + low) / 2, 0);                                    // the nose
    }
  },

  // Where a Y-pylon parts, as a share of the way from its foot (L) to the middle between its heads (D apart): so low that its arms spread by Y_SPLAY each way
  yFork(L, D) { return clamp(1 - D / 2 / Math.tan((Y_SPLAY * Math.PI) / 180) / L, Math.max(0.2, Math.min(0.5, 4.5 / L)), 0.75); },
  // The middle of its crossarm at head q. Its heads stand square to the rope, which rises by th there (a 3S's stay upright under their saddles)
  _yHead(T, P, t, q) {
    const th = T.saddles ? 0 : Math.atan(t.slopeAt(q.s)), k = this._armY(P, P.prof.indexOf(q), t) - q.y;
    return { th, s: q.s - Math.sin(th) * k, y: q.y + Math.cos(th) * k };
  },
  // crossarm height (absolute) for profile point i
  _armY(P, i, t, l) {
    const p = P.prof[i];
    if (P.saddles) return p.y - P.haul - 1.35 - 0.9 * Math.abs(t.slopeAt(p.s));                 // 3S: just under the saddle girders and haul rope sheaves
    if (t.mode === 'hold') return l && this.pylonType(l, p) === 'mgd' ? p.y + 0.1 : p.y + 2 * t.r + 1.6;      // (mgd: the arm level with its wheels, the tube ends in it)
    return p.y - 2 * t.r - (t.mode === 'both' ? 1.6 : 1.2) - (P.drop || 0);
  },

  // pylons {s, h} of profile P with one more at each s of `at`, clear of its neighbours
  _withPylons(T, P, at) {
    const kept = P.prof.slice(1, -1).filter((q) => !q.mouth && at.every((s) => Math.abs(q.s - s) > 30));
    return [...kept.map((q) => ({ s: q.s, h: q.y - P.ground(q.s) })), ...at.map((s) => ({ s, h: T.towerH * this._m }))];
  },
  // A split lift's way down (in units): one straight rope from the top station's wheel to the bottom one's, whatever the
  // way up does, with its own pylons and ground. pts and pylons: the stretch of it that goes with section l.
  _wayDown(l, P) {
    const T = l.T, line = Net.lineOf(l), first = line[0], last = line[line.length - 1], g = T.gauge;
    const way = (x) => { const dx = x.b.x - x.a.x, dz = x.b.z - x.a.z, L = Math.hypot(dx, dz) || 1; return { x: dx / L, z: dz / L, px: (P.swap ? dz : -dz) / L, pz: (P.swap ? -dx : dx) / L }; };
    const u = way(first), v = way(last);                  // (p: towards the riders' side)
    const a = { x: first.a.x - u.px * g, z: first.a.z - u.pz * g }, b = { x: last.b.x - v.px * g, z: last.b.z - v.pz * g };
    const ya = this.level(first, 'a'), yb = this.level(last, 'b'), sides = { swap: P.swap };
    let R = this.profile(T, a, ya, b, yb, null, null, sides);
    const proj = (p) => clamp((p.x - a.x) * R.ux + (p.z - a.z) * R.uz, 0, R.hl);
    if (R.hl > 4 * PORTAL_AT) {
      const at = [proj({ x: last.b.x - v.x * PORTAL_AT, z: last.b.z - v.z * PORTAL_AT })];
      const own = (first.opt.ret || []).map((v) => v / (this._k || 1)).filter((v) => at.every((s) => Math.abs(v - s) > 12) && v > PORTAL_AT && v < at[0]);      // (the player's)
      R = this.profile(T, a, ya, b, yb, this._withPylons(T, R, [...at, ...own]), null, sides);
      R.portals = at;
    }
    const s0 = l === first ? 0 : proj(l.a), s1 = l === last ? R.hl : proj(l.b);
    const rope = this.ropeLine(R, a, 1, 0), pts = [], so = (p) => (p.x - a.x) * R.ux + (p.z - a.z) * R.uz;
    for (let k = 0; k < rope.length; k++) {
      const p = rope[k], s = so(p), q = rope[k - 1], r = q ? so(q) : s;
      for (const cut of [s0, s1]) if (q && r < cut && s > cut) { const f = (cut - r) / (s - r); pts.push({ x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f, z: q.z + (p.z - q.z) * f }); }
      if (s >= s0 - 0.01 && s <= s1 + 0.01) pts.push(p);
    }
    // a bend's wheel stands inside the turn, where the way down passes: it has to have room
    for (const [q, n] of [[P.bendA, l.a], [P.bendB, l.b]]) {
      if (!q) continue;
      const m = this.bendMid(q, g), off = Math.abs((m.x - a.x) * R.uz - (m.z - a.z) * R.ux);
      if (off < 2 * q.bar.R + 2) P.clash = true;
    }
    for (const p of pts) {
      const s = so(p);
      if (s > PORTAL_AT && s < R.hl - PORTAL_AT && p.y - Terrain.height(p.x, p.z) < 5.4) P.low = true;     // (an empty bar hangs 5.3 under it)
    }
    const pylons = R.prof.map((q, i) => ({ i, s: q.s, h: q.y - R.ground(q.s), y: q.y })).filter((q) => q.i > 0 && q.i < R.prof.length - 1 && q.s >= s0 && q.s < s1);
    return { R, a, s0, s1, pts, pylons, rotY: Math.atan2(R.ux, R.uz) };
  },
  // the way down's wheels and masts in section l; near a station, where the two ropes are close, one portal takes both
  _drawDown(parts, l, P, down) {
    l.retMasts = []; l.retPads = '';                      // which return pylons stand beside a piste and have pads
    const T = l.T, { R, a, s0, s1, rotY } = down, g = T.gauge;
    const origin = { x: a.x + R.px * g, z: a.z + R.pz * g };             // (the return rope is at x = +g in its frame, as ever)
    const FL = yawFrame(rotY, R.swap).premultiply(new THREE.Matrix4().makeTranslation(origin.x, 0, origin.z));
    for (const t of R.trains) { const s = R.prof[t.i].s; if (s >= s0 && (s < s1 || s1 === R.hl)) this._battery(parts, FL, l, t, [1]); }
    for (const q of down.pylons) {
      const t = this.trainFor(R, q.i), gy = R.ground(q.s), bal = this._balAt(this._balOf(t, t.mode === 'both' ? 'support' : t.mode, q.s), q.s);
      const F = yawFrame(rotY, R.swap).premultiply(new THREE.Matrix4().makeTranslation(origin.x + R.ux * q.s, gy, origin.z + R.uz * q.s));
      let top = q.h + 0.6;
      if (t.bal.hold) top = Math.max(top, Math.max(...t.bal.hold.map((w) => w[1])) - gy + 0.4);
      const portal = (R.portals || []).some((s) => Math.abs(s - q.s) < 1) && this._splitPortal(parts, l, P, F, down, q, top, [bal[1] - gy, bal[0] - q.s]);
      const k = this._k || 1, at = { x: (a.x + R.ux * q.s) * k, z: (a.z + R.uz * q.s) * k };     // (pistes stay in metres)
      const pads = this.besidePiste(at);
      if (!portal) { l.retMasts.push(at); l.retPads += +pads; }
      if (!portal) this._oneArmMast(parts, F, { foot: g - 2.6, head: g - 2.6, w0: 1.25, w1: 0.65, top: bal[1] - gy, rope: g, dz: 0, pads });
    }
  },
  // in the portal near the top, which is drawn with the way down
  _inPortal(l, P, p) { return !l.customTowers && !this.above(l) && P.hl > 4 * PORTAL_AT && Math.abs(p.s - (P.hl - PORTAL_AT)) < 1; },
  // The style train t and its pylon are drawn in. On a split lift only the riders' rope has a choice: the way down's trains, a
  // bend's and the portal's look as on a tube pylon.
  _drawnStyle(l, P, t) {
    const p = P.prof[t.i], k = this.pylonType(l, p);
    return SPLIT_PYLONS.includes(k) && (k === 'splitMast' || !P.trains.includes(t) || this._inPortal(l, P, p)) ? 'tube' : k;
  },
  // the split lift's mast on the way up: leaning from between the two lines towards the riders' track (its head over dz)
  _uphillMast(parts, l, P, p, F, top, dz, bal) {
    const g = l.T.gauge;
    if (this._inPortal(l, P, p)) {
      (P.portalTop = P.portalTop || []).push({ s: p.s, y: top + P.ground(p.foot != null ? p.foot : p.s) });
      return;
    }
    const gy = P.ground(p.foot != null ? p.foot : p.s);
    this._oneArmMast(parts, F, { foot: -g + 7.4, head: -g + 4.2, w0: 1.7, w1: 0.6, top: bal[1] - gy, rope: -g, dz, uphill: true, peak: 3.5 });
  },
  // Four lattice legs on a small low base, one short arm out over one rope, a triangular frame on top (after photos).
  // uphill: a lamp under the arm and padding between the legs; else a little railing on the head.
  besidePiste({ x, z }) { return Net.runs.some((r) => !r.planned && r.dense.some((p) => Math.hypot(p.x - x, p.z - z) < r.width / 2 + 8)); },
  _oneArmMast(parts, F, { foot, head, w0, w1, top, rope, dz, uphill, pads = uphill, peak = 2.8 }) {
    const y0 = this._footing(parts, F, 2 * w0 + 0.6, 2 * w0 + 0.6, foot, 0, 0.15) - 0.1, n = Math.max(3, Math.round((top - y0) / 3)), out = Math.sign(rope - head);
    const at = (c, t) => { const w = w0 + (w1 - w0) * t; return [foot + (head - foot) * t + c[0] * w, y0 + (top - y0) * t, c[1] * w + dz * t]; };
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    C.forEach((c, k) => {
      const e = C[(k + 1) % 4], into = [-(c[0] + e[0]) / 2, 0, -(c[1] + e[1]) / 2];
      this._angle(parts, 'galv', F, at(c, 0), at(c, 1), 0.36, [-c[0], 0, 0], [0, 0, -c[1]]);
      for (let j = 0; j < n; j++) { this._lace(parts, 'galv', F, at(j % 2 ? e : c, j / n), at(j % 2 ? c : e, (j + 1) / n), 0.22, into); this._lace(parts, 'galv', F, at(c, (j + 1) / n), at(e, (j + 1) / n), 0.22, into); }
    });
    const end = rope - out * 0.55;                                       // where the rollers' cheek plate is
    this._bar(parts, 'galv', F, [head - out * w1, top, dz], [end, top, dz], 0.55, 0.55);
    this._strut(parts, 'galv', F, [end, top, dz], [end + out * peak * 0.2, top + peak, dz], 0.28);              // the triangle: its peak over the arm's end
    this._strut(parts, 'galv', F, [end + out * peak * 0.2, top + peak, dz], [head - out * w1, top + 0.2, dz], 0.24);
    if (uphill) {
      this._workPlatform(parts, F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, dz)), (head + rope) / 2, top - 1.3, top - 0.2, 1.4);
      this._strut(parts, 'galv', F, at([out, 0], 1 - 2 / (top - y0)), [head + (end - head) * 0.36, top - 0.2, dz], 0.22);      // (short of the platform)
    }
    if (pads) { const q = at([0, 0], 2 / (top - y0)); this._box(parts, 'orange', F, 1.6 * w0, 3.8, 1.6 * w0, q[0], q[1] + 0.2, q[2]); }
    if (!uphill) {
      const r = w1 + 0.25, ring = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, z]) => [head + x, top + 0.95, dz + z]);
      ring.forEach((c, k) => { this._tube(parts, 'galv', F, c, ring[(k + 1) % 4], 0.06); this._tube(parts, 'galv', F, c, [c[0], top, c[2]], 0.06); });
    }
  },
  // The portal near a station: a leg outside each rope and a beam over both, the trains of both hanging from it. The frame F
  // is the way down's (its rope at x = +g); top: the beam over that rope. False: no pylon of the way up stands there.
  _splitPortal(parts, l, P, F, down, q, top, bal) {
    const g = l.T.gauge, at = q.s < down.R.hl / 2 ? PORTAL_AT : P.hl - PORTAL_AT, up = (P.portalTop || []).find((t) => Math.abs(t.s - at) < 1);
    if (!up) return false;
    const U = new THREE.Vector3(l.a.x + P.ux * at + P.px * g, up.y, l.a.z + P.uz * at + P.pz * g).applyMatrix4(F.clone().invert());
    const out = Math.sign(U.x - g) || -1, h = Math.max(U.y, top) + 1.15, A = [U.x + out * 4.2, h, U.z], B = [g - out * 4.2, h, 0];
    const on = (u, y) => [A[0] + (B[0] - A[0]) * u, y, A[2] + (B[2] - A[2]) * u], strut = (a, b, r, k = 'galv') => this._strut(parts, k, F, a, b, r);
    for (const [x, y, z, o] of [[...A, out], [...B, -out]]) {
      const fx = x + o * 1.1, y0 = this._footing(parts, F, 1.3, 1.3, fx, z, 0.15) - 0.1, leg = (t) => [fx + (x - fx) * t, y0 + (y + 4.9 - y0) * t, z];
      strut(leg(0), leg(1), 0.95);
      strut(leg(0), leg((o === out ? 3.8 : 2.8) / (y + 4.9 - y0)), 1.25, 'orange');
      if (o === out) {                                                                 // the ladder, up the outer face of one leg
        const rung = (t, dz) => { const c = leg(t); return [c[0] + o * (1.05 + dz), c[1], c[2] + 0.3]; };
        for (const dz of [-0.4, 0.4]) strut(rung(0.01, dz), rung(1, dz), 0.1);
        for (const t of [0.3, 0.6, 0.9]) strut(leg(t), rung(t, 0.4), 0.12);
        for (let t = 0.03; t < 1; t += 0.8 / (y + 4.9 - y0)) strut(rung(t, -0.4), rung(t, 0.4), 0.07);
      }
    }
    this._bar(parts, 'galv', F, on(-0.05, h), on(1.05, h), 0.8, 0.9); this._bar(parts, 'galv', F, on(0, h + 4.6), on(1, h + 4.6), 0.6, 0.9);
    this._plank(parts, 'grate', F, [(A[0] + B[0]) / 2, h + 0.5, -0.9], [(A[0] + B[0]) / 2, h + 0.5, 0.9], Math.abs(B[0] - A[0]), 0.08);       // the walkway
    for (let k = 0; k <= 16; k++) strut(on(k / 16, h + 0.4), on(k / 16, h + 2.6), 0.09);
    for (const v of [1.6, 2.6]) strut(on(0, h + v), on(1, h + v), 0.14);                                                    // the handrail
    for (const [x, y, z] of [[U.x - out * 0.55, U.y, U.z], [g - 0.55, bal[0], bal[1]]]) if (h - y > 0.2) strut([x, h, z], [x, y, z], 0.3, 'steel');   // the trains hang close under it
    for (const u of [0.37, 0.63]) {                                                              // long grated platforms, slanting down the line
      const x = on(u, h)[0], p0 = [x, h - 1.1, -1.2], p1 = [x, h - 3.6, 3.4];
      this._plank(parts, 'grate', F, p0, p1, 1.1, 0.08);
      for (const e of [-0.55, 0.55]) strut([x + e, p0[1], p0[2]], [x + e, p1[1], p1[2]], 0.16);
      strut(p0, [x, h, 0], 0.18); strut(p1, [x, h, 0], 0.14);
    }
    return true;
  },
  pylon(parts, l, P, i, rotY, FL) {
    if (P.poma) return this.pomaLinePylon(parts, l, P, i, rotY);
    const T = l.T, p = P.prof[i], a = l.a, t = this.trainFor(P, i), rt = P.rtrains && P.rtrains[P.trains.indexOf(t)];      // (rt: the return rope's own, beside a whirl)
    const foot = p.foot != null ? p.foot : p.s, gy = P.ground(foot);
    const x = a.x + P.ux * foot, z = a.z + P.uz * foot;
    const style = this._drawnStyle(l, P, t), surface = T.kind === 'surface';
    const ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs)), reach = T.gauge + ext + 1.2;
    const armAbs = this._armY(P, i, t, l), H = armAbs - gy, dz = p.s - foot, C = p.type === 'y' && p.ypair ? this._yHead(T, P, t, p) : { th: 0, s: p.s, y: armAbs };      // C: the crossarm's middle
    // foot frame; a leaning pylon is rotated rigidly about its foot (not sheared), so it keeps its
    // shape: its axis has length HL and tilts by atan(dz / H), which puts its top right under the head
    const F = yawFrame(rotY, P.swap).premultiply(new THREE.Matrix4().makeTranslation(x, gy, z));
    // Portals carry their beam over the ropes (the carriers' hangers and the T-bar rods pass under it),
    // and every sheave train hangs from it on the outer side of its rope. 3S saddles still sit on a beam.
    const funi = style.startsWith('funitel');
    const overhead = (style === 'portal' || style === 'latticePortal' || funi || surface) && !T.saddles && !p.ypair;
    const split = surface && this.isSplit(l) && Net.lineOf(l).length > 1;
    const close = T.model === 'tbar';                 // a T-bar's: its crossarm or beam sits right over the sheaves
    let topAbs = p.y + (close ? 0.6 : surface ? 1.8 : 2.8);
    // a portal hangs each train straight from its beam, so the beam clears the train's highest rocker; a
    // funitel tower hangs it from a girder that follows the train, so its beam only clears the girder here
    if (overhead && !funi) for (const tr of [t, rt]) if (tr && tr.bal.hold) topAbs = Math.max(topAbs, Math.max(...tr.bal.hold.map((q) => q[1])) + (close ? 0.4 : 1.0));
    // a T-bar's beam clears the rope as it really runs over the sheaves (higher than the pylon's mark where the train curves it)
    if (close) for (const tr of [t, rt]) if (tr) topAbs = Math.max(topAbs, ...[-0.7, 0, 0.7].map((d) => tr.yAt(p.s + d) + 0.9));      // (a girder has depth along the rope)
    if (funi) topAbs = Math.max(p.y + 2.8, ...[-1, 0, 1].map((d) => t.yAt(p.s + d) + this._funiGirderUp(t) / Math.cos(Math.atan(t.slopeAt(p.s + d))) + 1.4 + 1.4 * Math.abs(dz) / Math.max(1, H)));
    // T-bar, after the photos: the slim mast's arm ends in the wheels themselves; the box portal's rollers hang from a lower
    // beam under the top one (hy: where their brackets start); the lattice portal's on short hangers
    let hy = null;
    if (close) {
      const rope = t.yAt(p.s), wheels = (t.mode === 'both' ? [-1, 1] : [t.mode === 'hold' ? 1 : -1]).reduce((a, d) => a + d, 0) * t.r;     // (the wheels' middles: under the rope, over it, or one of each)
      if (style === 'tube') topAbs = hy = rope + (wheels / t.r) * 0.65 * t.r;      // (the arm level with its small wheels)
      else if (style === 'tbarSlimMast') topAbs = hy = rope + (wheels / t.r) * (1.5 * t.r + 0.3);       // (the arm covers the wheels and what carries them)
      else if (style === 'portal') { hy = rope + (wheels / t.r) * PORTAL_WHEEL; topAbs = Math.max(topAbs, hy + 2.2); }
      else if (style === 'tbarLean') topAbs = Math.max(topAbs, rope + (t.mode === 'support' ? 0.9 : 2.2));
      else if (style === 'tbarTwin') topAbs = t.mode === 'support' ? rope + 0.75 : Math.max(topAbs, rope + 2.2);
      else if (style === 'splitOld') topAbs = rope + (t.mode === 'support' ? 1.4 : 2);      // (the arm runs over the rope, its wheels hang from it)
      else if (['latticePortal', 'tbarSlimPortal', 'tbarArch', 'splitArch'].includes(style)) topAbs = Math.max(topAbs, rope + (t.mode === 'support' ? 1.4 : 2.2));
    }
    // what has to end up over the rope is the part the trains hang from: the head, or the beam above the rope
    const aim = Math.max(1, overhead ? topAbs - gy : H), tilt = dz / aim, HL = H * Math.hypot(1, tilt);
    const FS = F.clone().multiply(new THREE.Matrix4().makeRotationX(Math.atan(tilt)));
    // hangers from the arm to the balancer of each set, on every rope
    for (const [tr, sides] of rt ? [[t, [-1]], [rt, [1]]] : [[t, split ? [-1] : [1, -1]]]) for (const set of tr.mode === 'both' ? ['support', 'hold'] : [tr.mode]) {
      // hung at the middle of its balancer beam, right under the head, so the bogies sit evenly either side
      const bal = this._balAt(this._balOf(tr, set, p.s), set === 'hold' && tr.mode === 'both' ? 2 * p.s - C.s : C.s);
      for (const sgn of sides) for (const [k, o] of (T.ropes || [0]).entries()) {
        if (split && style === 'tube') continue;                             // (its rollers sit on the arm's end)
        const out = sgn * this._frameSide(T, o), bx = sgn * (T.gauge + o) + out * 0.55, dy = this.ropeDY(T, k);
        if (this.isSaddle(T, k)) {                       // saddle girder on posts from the crossarm
          const x = sgn * (T.gauge + o);
          for (const ds of [-2.5, 0, 2.5]) this._strut(parts, 'galv', FL, [x, armAbs, p.s + ds], [x, tr.yAt(p.s + ds) - 1.55, p.s + ds], 0.6);
          continue;
        }
        if (T.saddles) continue;                         // the haul rope sheaves hang between the girders
        if (overhead) {                                  // down from the portal beam, beside the rope
          if (!funi && !(close && style === 'portal')) this._strut(parts, ['latticePortal', 'tbarSlimPortal', 'tbarArch', 'splitArch'].includes(style) && close ? 'dark' : style === 'splitOld' ? 'olive' : style === 'tbarSlimMast' && close ? 'weathered' : 'steel', FL, [bx, hy ?? topAbs, p.s], [bx, style === 'tbarTwin' && set === 'support' ? Math.max(bal[1], tr.yAt(p.s) - 0.9) : bal[1], bal[0]], style === 'latticePortal' && close ? 0.34 : surface ? 0.22 : 0.5);
          continue;                                      // (a funitel tower hangs each train from a girder)
        }
        if (set === 'hold' && tr.mode === 'both') {                    // top set of a "both" train: yoke over the rope
          this._strut(parts, 'steel', FL, [bx, C.y, C.s], [bx + out, C.y, C.s], 0.6);
          this._strut(parts, 'steel', FL, [bx + out, C.y, C.s], [bx + out, bal[1], bal[0]], 0.5);
          this._strut(parts, 'steel', FL, [bx + out, bal[1], bal[0]], [bx, bal[1], bal[0]], 0.5);
        } else if (style !== 'mgd' || tr.mode === 'both') this._strut(parts, style === 'mgd' ? 'dusk' : 'steel', FL, [bx, C.y, C.s], [bx, bal[1], bal[0]], style === 'mgd' ? 0.3 : 0.6);
      }
    }
    if (split && style === 'tube') {
      const set = t.mode === 'both' ? 'support' : t.mode;
      return this._uphillMast(parts, l, P, p, F, topAbs - gy, dz, this._balAt(this._balOf(t, set, p.s), C.s));
    }
    const ropeTop = p.y - gy;                                       // rope height above this pylon's foot
    // MGD-style head on frame M at local height Hh: box crossarm, cap, and the trapezoidal frame that
    // stands on the crossarm ends and arches over the sheave trains (for lifting the rope off the wheels)
    // Head (after the reference photo of a modern gondola pylon): crossarm out to the sheave trains,
    // and above it a lifting gantry: a top beam whose ends sit right over the ropes, carried by struts
    // that flare outwards from the crossarm, two thin posts and knee brackets under the beam ends.
    const head = (M, Hh, key = 'galv', plain = false) => {
      const xr = T.gauge + ext, yA = Hh + 0.8;                                                 // rope x, crossarm top
      const xa = xr + (this._frameSide(T, ext) < 0 ? -0.2 : 0.4);                              // it ends at the wheel frames
      const xn = T.saddles || this._frameSide(T, ext) < 0 ? Math.max(1.4, xr - this.carrierExtent(T).hw - 0.5) : xa;   // slimmer from where the carriers pass under it
      const mgd = style === 'mgd';
      const rw = t.r * 0.65, yM = t.mode === 'both' ? Hh + 0.55 : Hh + (ropeTop - H) + (t.mode === 'hold' ? rw : -rw) + 0.14;       // mgd: top of the arm, level with the wheels
      if (mgd) {                             // one arm, flat on top, 0.9 deep at the mast and 0.65 at its ends
        const S = new THREE.Shape([[-xa, -0.08], [-0.6, -0.6], [0.6, -0.6], [xa, -0.08], [xa, 0], [-xa, 0]].map(([x, y]) => new THREE.Vector2(x, yM + y)));
        const G = new THREE.ExtrudeGeometry(S, { depth: 1.15, bevelEnabled: false }); G.translate(0, 0, -0.575); parts.add(key, G, M);    // wider than the tube
        const rt = 0.0185 * (H + 3.6);
        if (yM - 0.45 > Hh + 0.4) this._cyl(parts, key, M, rt, rt, yM - 0.85 - Hh, 0, Hh + 0.4, 0, 20);        // the tube up to the arm
      } else {
        this._box(parts, key, M, xn * 2, 1.2, 1.3, 0, Hh + 0.2, 0);                            // crossarm
        if (xa > xn) this._box(parts, key, M, xa * 2, 0.7, 0.8, 0, Hh + 0.45, 0);
      }
      if (plain) {
        const rp = Hh + (ropeTop - H), yP = (t.mode === 'hold' ? Hh + 1.5 : (t.mode === 'both' ? rp + 2 * t.r : rp)) + 2.0;
        for (const sx of [-1, 1]) {
          this._strut(parts, key, M, [sx * xr, yA, 0], [sx * xr, Math.max(yA + 1.4, yP), 0], 0.22);
          this._box(parts, key, M, 0.5, 0.25, 0.4, sx * xr, Math.max(yA + 1.4, yP), 0);
        }
        this._box(parts, 'accent', M, 0.4, 0.35, 0.4, 0, yA + 0.2, 0);
        return;
      }
      if (!mgd) this._cyl(parts, key, M, 1.1, 1.1, 2.2, 0, Hh - 0.9, 0, 16);                   // head cap on the tube
      const ropeUp = Hh + (ropeTop - H);                                                       // rope height in this frame
      if (T.saddles) {
        // 3S: the carriages roll over the saddles, so nothing may stand above the track ropes. Railed
        // walkways on the crossarm and a short mast in the middle, between the two tracks, for the light.
        for (const sx of [-1, 1]) {
          for (const x of [xr * 0.2, xr * 0.5, xr * 0.78]) this._strut(parts, key, M, [sx * x, yA, -0.6], [sx * x, yA + 1.2, -0.6], 0.08);
          this._strut(parts, key, M, [sx * xr * 0.2, yA + 1.2, -0.6], [sx * xr * 0.78, yA + 1.2, -0.6], 0.08);
        }
        const yM = Math.max(yA + 4, ropeUp + 3);
        for (const sx of [-1, 1]) this._strut(parts, key, M, [sx * 1.2, yA, 0], [sx * 0.3, yM, 0], 0.35);
        this._box(parts, key, M, 1.2, 0.3, 0.6, 0, yM, 0);
        this._box(parts, 'accent', M, 0.6, 0.45, 0.6, 0, yM + 0.4, 0);                                   // obstruction light
        return;
      }
      const clear = t.mode === 'hold' ? Hh + 1.5 : (t.mode === 'both' ? ropeUp + 2 * t.r : ropeUp) + 2.4;
      const yT = mgd ? Math.max(Hh + 3.1, ropeUp + 2.4) : Math.max(yA + xr * 0.75, clear), xT = mgd ? xr - 0.3 : xr + 0.7;
      if (mgd) {                             // one level beam on a leaning post at each end, railings on the arm
        this._box(parts, key, M, xT * 2, 0.3, 0.3, 0, yT, 0);
        for (const sx of [-1, 1]) {
          this._strut(parts, key, M, [sx * (xr - 2.2), yM, 0], [sx * (xr - 1.0), yT - 0.15, 0], 0.45);
          const posts = [0.6, 1.6, 2.6, 3.6, xr - 1.2];
          for (const x of posts) this._strut(parts, key, M, [sx * x, yM, -0.3], [sx * x, yM + 1.4, -0.3], 0.07);
          for (const x of [1.6, 2.6]) this._strut(parts, key, M, [sx * x, yM + 1.4, -0.3], [sx * x, yM + 2.1, -0.3], 0.07);
          this._strut(parts, key, M, [sx * 1.6, yM + 2.1, -0.3], [sx * 2.6, yM + 2.1, -0.3], 0.07);
          this._strut(parts, key, M, [sx * (xr - 2.85), yT, 0], [sx * (xr - 3.05), yM, 0], 0.16);
          this._strut(parts, key, M, [sx * (xr - 2.85), yT, 0], [sx * (xr - 1.75), yM, 0], 0.16);       // down to the arm and no further
          for (const h of [0.75, 1.4]) this._strut(parts, key, M, [sx * posts[0], yM + h, -0.3], [sx * posts[posts.length - 1], yM + h, -0.3], 0.07);
        }
        // the catwalks beside the wheels hang from the arm and are tied together by two rods under it
        const wx = Math.max(1.6, T.gauge - ext - 1.15), yW = ropeUp - (t.mode === 'hold' ? 1.6 : (t.mode === 'both' ? 2 * t.r + 0.55 : t.r + 0.5)) - 0.1;
        for (const sx of [-1, 1]) this._strut(parts, key, M, [sx * wx, yW, 0], [sx * wx, yM - 0.15, 0], 0.12);      // up into the arm
        if (yW < yM - 0.6) for (const z of [-0.4, 0.4]) this._strut(parts, key, M, [-wx, yW, z], [wx, yW, z], 0.09);
        if (yW < yM - 0.6) for (const sx of [-1, 1]) this._box(parts, key, M, 0.12, 0.12, 0.92, sx * wx, yW, 0);
      } else {
      this._box(parts, key, M, xT * 2, 0.75, 0.75, 0, yT, 0);                                  // top beam over the ropes
      for (const sx of [-1, 1]) {
        this._strut(parts, key, M, [sx * xr * 0.6, yA, 0], [sx * (xr - 0.15), yT - 0.38, 0], 0.55);   // flaring strut
        this._strut(parts, key, M, [sx * (xr - 1.6), yT - 0.38, 0], [sx * (xr - 0.15), yT - 1.9, 0], 0.32);   // knee brace
        this._strut(parts, key, M, [sx * xr * 0.3, yA, 0], [sx * xr * 0.3, yT - 0.38, 0], 0.28); // thin post
        this._box(parts, key, M, 0.5, 0.9, 0.7, sx * (xT - 0.3), yT - 0.8, 0);                   // hoist bracket at the beam end
        // railing hoops on the crossarm
        for (const x of [xr * 0.38, xr * 0.85]) this._strut(parts, key, M, [sx * x, yA, -0.5], [sx * x, yA + 1.2, -0.5], 0.08);
        this._strut(parts, key, M, [sx * xr * 0.38, yA + 1.2, -0.5], [sx * xr * 0.85, yA + 1.2, -0.5], 0.08);
      }
      }
      // ladder carries on from the tube up to the top beam
      const lw = mgd ? 0.2 : 0.35, lz = mgd ? 0.15 : 0.75;
      const y0L = mgd ? yM : yA;
      for (const lx of [-lw, lw]) this._box(parts, key, M, 0.08, yT - y0L, 0.08, lx, (y0L + yT) / 2, lz);
      for (let y = y0L + 0.4; y < yT; y += 0.9) this._box(parts, key, M, lw * 2, 0.06, 0.06, 0, y, lz);
      if (!mgd) this._box(parts, 'accent', M, 0.6, 0.45, 0.6, 0, yT + 0.6, 0);                                     // obstruction light
    };
    const ladder = (M, rb, y0, y1) => {
      const lz = rb + 0.45;
      for (const lx of [-0.35, 0.35]) this._box(parts, 'galv', M, 0.08, y1 - y0, 0.08, lx, (y0 + y1) / 2, lz);
      for (let y = y0 + 0.3; y < y1; y += 0.9) this._box(parts, 'galv', M, 0.7, 0.06, 0.06, 0, y, lz);
      for (let y = y0 + 2.5; y < y1; y += 1.8) {
        const ring = new THREE.TorusGeometry(0.75, 0.05, 4, 12, Math.PI); ring.rotateX(Math.PI / 2); ring.translate(0, y, lz);
        parts.add('galv', ring, M);
      }
    };
    // a tube mast is bolted together from sections: a pair of flanges at each joint; and the pylon's number on a plate
    const joints = (M, key, r0, r1, y0, y1) => {
      const n = Math.ceil((y1 - y0) / 11), rAt = (y) => r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      for (let k = 1; k < n; k++) { const y = y0 + ((y1 - y0) * k) / n, r = rAt(y) + 0.2; this._cyl(parts, key, M, r, r, 0.16, 0, y - 0.18, 0, 20); this._cyl(parts, key, M, r, r, 0.16, 0, y + 0.02, 0, 20); }
      if (y1 - y0 > 7) { const y = y0 + 4.6, r = rAt(y); this._box(parts, 'edge', M, 1.1, 0.8, 0.08, 0, y, -r - 0.1); this._box(parts, 'dark', M, 0.16, 0.5, 0.05, 0, y, -r - 0.16); }
    };
    if (p.ypair && p.type === 'twin') {
      // Twin-leg compression pylon: a tapered box leg under each head, flared into the platform,
      // on a lattice anchor frame; the platform + gantries are drawn once per train (twinHead)
      const top = H + 0.2, w0 = 1.25, w1 = 1.75;
      const leg = new THREE.CylinderGeometry(w1, w0, top - 1.2, 4); leg.rotateY(Math.PI / 4); leg.translate(0, 1.2 + (top - 1.2) / 2, 0);
      parts.add('galv', leg, F);
      const cap = new THREE.CylinderGeometry(2.9, w1, 2.4, 4); cap.rotateY(Math.PI / 4); cap.translate(0, top - 1.2, 0); parts.add('galv', cap, F);   // flare into the head
      for (const sx of [-1, 1]) this._box(parts, 'dark', F, 0.06, top - 3, 0.06, sx * 0.62, top / 2, 1.0);                       // panel seams
      this._box(parts, 'dark', F, 0.06, top - 3, 0.06, 0, top / 2, 1.24);
      // anchor frame at the base
      this._box(parts, 'concrete', F, 5.5, 1.2, 5.5, 0, -0.2, 0);
      this._box(parts, 'rust', F, 3.6, 0.5, 3.6, 0, 0.6, 0);
      for (const [gx, gz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this._strut(parts, 'rust', F, [gx * 1.7, 0.8, gz * 1.7], [gx * 0.9, 3.4, gz * 0.9], 0.25);
        this._strut(parts, 'rust', F, [gx * 1.7 + gz * 1.2, 0.8, gz * 1.7 + gx * 1.2], [gx * 0.9, 2.6, gz * 0.9], 0.18);
        this._strut(parts, 'rust', F, [gx * 1.7 - gz * 1.2, 0.8, gz * 1.7 - gx * 1.2], [gx * 0.9, 2.6, gz * 0.9], 0.18);
      }
      if (p.ypair === 'a') this._twinHead(parts, FL, l, t, reach);
    } else if (p.ypair) {
      // Y-pylon, after Poma's at Yeosu and Leitner's: the top piece of the trunk parts into two arms along the line, almost as thick as the trunk, bolted on
      // with flanges, each with a ladder and a standard head of its own that stands square to the rope. The trunk points at the middle between the heads.
      const O = this._yHead(T, P, t, P.prof.find((q) => q !== p && q.src === p.src)), zc = (C.s + O.s) / 2 - foot, yc = (C.y + O.y) / 2 - gy, L = Math.hypot(zc, yc), tip = Math.atan2(zc, yc);
      const f = L * this.yFork(L, Math.hypot(C.s - O.s, C.y - O.y)), kz = (zc * f) / L, ky = (yc * f) / L, to = (q) => Math.atan2(q.s - foot - kz, q.y - gy - ky), room = T.gauge - this.carrierExtent(T).hw - 0.4, r0 = Math.min(1.15, room), r1 = r0 - 0.25;      // room: beside the cabins
      const FT = F.clone().multiply(new THREE.Matrix4().makeRotationX(tip)), La = Math.hypot(C.s - foot - kz, C.y - gy - ky), e = r0 / Math.sin(Math.max(0.2, Math.abs(to(C) - to(O)) / 2));      // e: how far up the arms come apart
      if (p.ypair === 'a') {
        const rb = 1.35 + L * 0.012, y0 = this._footing(parts, FT, Math.min(5.4, 2 * room), 5.4, 0, 0, 0, 1.0);    // foundation, square to the trunk
        this._cyl(parts, 'galv', FT, rb + 0.5, rb + 0.5, 0.5, 0, y0 - 0.1, 0, 20);
        this._cyl(parts, 'galv', FT, 1.3, rb, f - y0 - 0.4, 0, y0 + 0.4, 0, 20);
        joints(FT, 'galv', rb, 1.3, y0 + 0.4, f);
        ladder(FT, rb, 1.5, f);
        const w = (a, d) => new THREE.Vector2(Math.sin(a) * d, f + Math.cos(a) * d), g = new THREE.ExtrudeGeometry(new THREE.Shape([w(0, 0), w(to(O) - tip, e + 1), w(to(C) - tip, e + 1)]), { depth: 0.2, bevelEnabled: false });
        g.translate(0, 0, -0.1); g.rotateY(-Math.PI / 2); parts.add('galv', g, FT);                 // the web in the fork
      }
      const FB = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, ky, kz)).multiply(new THREE.Matrix4().makeRotationX(to(C)));
      this._cyl(parts, 'galv', FB, r1, r0, La + 0.9, 0, -0.4, 0, 18);
      for (const y of [e + 1, e + 1.2]) this._cyl(parts, 'galv', FB, r0 + 0.2, r0 + 0.2, 0.16, 0, y, 0, 20);
      joints(FB, 'galv', r0, r1, e + 1.4, La - 1);
      ladder(FB, r0, p.ypair === 'a' ? e + 1.6 : 0.3, La - 1.2);
      head(F.clone().multiply(new THREE.Matrix4().makeTranslation(0, C.y - gy, C.s - foot)).multiply(new THREE.Matrix4().makeRotationX(-C.th)).multiply(new THREE.Matrix4().makeTranslation(0, -H, 0)), H);
    } else if (style === 'mgd') {
      const rb = 0.040 * (H + 3.6), rt = 0.0185 * (H + 3.6), yk = 0.66 * (H + 3.6);
      const y0 = this._footing(parts, FS, 3.0, 3.0, 0, 0, 0, 0.6);                             // foundation, square to the tube
      this._cyl(parts, 'galv', FS, rb + 0.25, rb + 0.25, 1.0, 0, y0 - 0.1, 0, 20);               // flange plate
      this._cyl(parts, 'galv', FS, rt, rb, yk - y0 - 0.4, 0, y0 + 0.4, 0, 20);                  // conical tube
      this._cyl(parts, 'galv', FS, rt, rt, HL + 0.5 - yk, 0, yk, 0, 20);                         // straight tube above it
      joints(FS, 'galv', rb, rt, y0 + 0.4, yk);
      head(FS, HL, 'dusk');                                                                    // (darker up there, as on the photo)
      const lz = (y) => (y < yk ? rb + ((rt - rb) * (y - y0 - 0.4)) / (yk - y0 - 0.4) : rt) + 0.2;          // the ladder lies on the tube
      for (const [a, b] of [[1.5, yk], [yk, HL - 1.5]]) for (const x of [-0.3, 0.3]) this._strut(parts, 'galv', FS, [x, a, lz(a)], [x, b, lz(b)], 0.08);
      for (let y = 1.8, n = 0; y < HL - 1.5; y += 0.9, n++) {
        this._box(parts, 'galv', FS, 0.6, 0.06, 0.06, 0, y, lz(y));
        if (n % 3 === 0) this._box(parts, 'galv', FS, 0.08, 0.08, 0.3, 0, y, lz(y) - 0.12);
      }
    } else if ((style === 'lattice' && !T.saddles) || style === 'tube') {
      this._footing(parts, FS, surface ? 2 : 5, surface ? 2 : 5, 0, 0, surface ? -1 : 0, surface ? undefined : 1.0);
    }
    if (p.ypair || style === 'mgd' || (style === 'lattice' && !surface)) {
      // brackets from the crossarm ends out to the walkways beside the sheave trains
      for (const sgn of surface ? [-1] : [1, -1]) {
        const w = t.walk;
        if (!w) continue;
        const wy = w.yAt(C.s), wx = sgn * w.x;
        if (style !== 'mgd') this._strut(parts, 'galv', FL, [wx, C.y + 0.1, C.s], [wx, wy - 0.1, C.s], 0.3);      // (mgd: hung by the head) hanger from the crossarm (from inside its end: the cabins pass under it)
        if (style !== 'mgd') this._strut(parts, 'galv', FL, [sgn * (w.x * 0.45), C.y - 0.4, C.s], [wx, wy - 0.1, C.s], 0.2);
      }
    }
    if (p.ypair || style === 'mgd') {
      // drawn above
    } else if (style === 'lattice' && T.saddles) {
      this._lattice3s(parts, T, F, FS, HL, ropeTop - H, Math.abs(t.slopeAt(p.s)));
    } else if (style === 'lattice') {
      const ce = this.carrierExtent(T), room = T.gauge - ce.hw - 0.7;      // a tall tower stays slim enough for the carriers beside it
      const wt = 1.3, wide = Math.max(2.4, HL * 0.13), wb = surface ? wide : clamp(wt + ((room - wt) * HL) / (ce.depth + 3), wt, wide), segs = Math.max(2, Math.ceil(HL / 7)), r0 = 0.45;
      const g0 = {}; for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) g0[sx + ',' + sz] = Math.min(0, this._floor(FS, sx * wb, sz * wb));
      const corner = (u, sx, sz) => { const w = wb + (wt - wb) * u, b = g0[sx + ',' + sz]; return [sx * w, b + (HL - b) * u, sz * w]; };
      if (this._feet) this._feet = [[FS, 0, 0, 2 * wb + 0.7, 2 * wb + 0.7]];      // (a wedge shields all four legs)
      const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (const [sx, sz] of C) this._strut(parts, 'steel', FS, corner(0, sx, sz), corner(1, sx, sz), r0 * 1.5);
      for (let k = 0; k < segs; k++) {
        const u0 = k / segs, u1 = (k + 1) / segs;
        for (let c = 0; c < 4; c++) {
          const [ax, az] = C[c], [bx, bz] = C[(c + 1) % 4];
          this._strut(parts, 'steel', FS, corner(u1, ax, az), corner(u1, bx, bz), r0);
          this._strut(parts, 'steel', FS, corner(u0, ax, az), corner(u1, bx, bz), r0 * 0.8);
          this._strut(parts, 'steel', FS, corner(u0, bx, bz), corner(u1, ax, az), r0 * 0.8);
        }
      }
      if (surface) {                                                // on up between the ropes to a crossarm over them
        const yC = ((topAbs - gy) * HL) / Math.max(1, H) + 0.3;
        for (const [sx, sz] of C) this._strut(parts, 'steel', FS, [sx * wt, HL, sz * wt], [sx * 0.7, yC, sz * 0.7], r0);
        this._box(parts, 'steel', FS, reach * 2, 0.6, 1.4, 0, yC, 0);
      }
      else head(FS, HL, 'steel');
    } else if (funi) {
      this._funitelTower(parts, style, l, P, p, t, F, FS, FL, ((topAbs - gy) * HL) / Math.max(1, H), topAbs, HL, ladder);
    } else if (style === 'portal' || style === 'latticePortal') {
      // the legs stand outside the carriers (which hang centred under each track), and a tie between
      // them only goes in below the carriers' bottoms. On a T-bar the legs stand outside the riders
      // being dragged along the snow, and there's no tie: the skiers pass at ground level.
      const ce = this.carrierExtent(T);
      // (3S and tramways hang on the outer side of the beam: there the legs stand between the tracks)
      const lx = T.saddles ? T.gauge - ce.hw - 1.4 : T.model === 'tbar' ? T.gauge + (style === 'portal' ? 2.6 : 3.8) : T.gauge + Math.max(ext, ce.hw) + 1.5;
      // beam bottom in the pylon frame: over the ropes, or (3S) under the saddles at the crossarm
      const yB = overhead ? ((topAbs - gy) * HL) / Math.max(1, H) : HL - 0.8;
      const tieY = surface ? 0 : Math.min(yB * 0.55, ropeTop - ce.depth - Math.max(4, this.carrierLead(T)));
      const k = surface ? 0.4 : 1;                                    // T-bar portals are much lighter
      if (style === 'portal') {
        const pk = T.model === 'tbar' ? 'sage' : 'steel';
        const tb = T.model === 'tbar', splay = T.saddles ? 0 : yB * (tb ? 0.11 : 0.07), bh = T.saddles ? 0.8 : tb ? 1.1 : 1.8 * k, xb = T.saddles ? T.gauge + ext + 0.35 : lx + 1.2 * k;
        for (const sx of [-1, 1]) {
          const fl = this._floor(FS, sx * (lx + splay), 0);
          if (!tb) this._strut(parts, pk, FS, [sx * (lx + splay), fl, 0], [sx * lx, yB + bh, 0], 1.6 * k);
          this._footing(parts, FS, tb ? 1.3 : 3.5 * k + 0.6, tb ? 1.3 : 3.5 * k + 0.6, sx * (lx + splay), 0, tb ? -1 : 0.9);
          if (!tb) this._strut(parts, pk, FS, [sx * lx, yB - 2.4 * k - 0.6, 0], [sx * Math.max(0, lx - 2.4 * k - 0.6), yB, 0], 0.55 * k);   // knee brace
        }
        if (!tb) this._box(parts, pk, FS, xb * 2, bh, 2 * k, 0, yB + bh / 2, 0);
        else {                                             // photo 5: legs and beam welded on a mitre, the seam across each corner
          const w = 1.25, wf = 0.75, top = yB + bh, plate = (pts, fl) => {      // (wf: a leg's width at its foot)
            const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(...q))), { depth: w, bevelEnabled: false });
            g.translate(0, 0, -w / 2);
            const v = g.attributes.position;
            if (fl != null) for (let j = 0; j < v.count; j++) v.setZ(j, v.getZ(j) * (wf + (w - wf) * clamp((v.getY(j) - fl) / (top - fl), 0, 1)) / w);
            parts.add(pk, g, FS);
          };
          const [L, R] = [-1, 1].map((sx) => {
            const fl = this._floor(FS, sx * (lx + splay), 0), lean = splay / Math.max(1, top - fl);
            const hw = (y) => (wf + (w - wf) * (y - fl) / (top - fl)) / 2, o = [sx * (lx + w / 2), top], i = [sx * (lx + lean * bh - hw(yB)), yB];
            plate([o, i, [sx * (lx + splay - wf / 2), fl], [sx * (lx + splay + wf / 2), fl]], fl);
            for (const z of [-w / 2 - 0.02, w / 2 + 0.02]) this._strut(parts, 'dark', FS, [...o, z], [...i, z], 0.09);
            return { o, i };
          });
          plate([L.o, R.o, R.i, L.i]);
        }
        if (tieY > 3) this._box(parts, pk, FS, lx * 2, 0.8, 0.9, 0, tieY, 0);
        if (tb) {                                                           // photo 5
          const bar = (a, b, r, key = pk) => this._strut(parts, key, FS, a, b, r), low = ((hy - gy) * HL) / Math.max(1, H), end = T.gauge - 0.45;
          for (const x of [-0.45, 0.45]) bar([x, yB + bh, 0], [x, yB + bh + 2.4, 0], 0.22);      // the small lifting frame on top
          bar([-0.6, yB + bh + 2.4, 0], [0.6, yB + bh + 2.4, 0], 0.22);
          const mid = T.gauge - 1.0, angle = (a, b, w, u, v, M = FS) => this._angle(parts, pk, M, a, b, w, u, v), FSi = FS.clone().invert();
          const toFS = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(FL).applyMatrix4(FSi).toArray();      // the trains stand in the line's frame
          // under a train at s along the line, d below its wheel centres (square to the rope), in the line's frame
          const under = (tr, q, d) => {
            const th = Math.atan(tr.slopeAt(q)), r = (tr.mode === 'hold' ? 1 : -1) * PORTAL_WHEEL;
            return [tr.yAt(q) + Math.cos(th) * (r - d), q - Math.sin(th) * (r - d)];
          };
          let way = 0;                                                                                    // the walkways' height at the middle frame
          for (const x of [-3.05, 3.05]) {                                                                // a service walkway inside each wheel train
            const tr = rt && x > 0 ? rt : t, a = tr.wheelS[0] - 0.6, b = tr.wheelS[tr.wheelS.length - 1] + 0.6, N = 8;
            for (let j = 0; j < N; j++) {
              const [y0, z0] = under(tr, a + ((b - a) * j) / N, 0.5), [y1, z1] = under(tr, a + ((b - a) * (j + 1)) / N, 0.5), dy = y1 - y0;
              if (Math.abs(dy) < 0.3 * (z1 - z0)) this._plank(parts, 'grate', FL, [x, y0, z0], [x, y1, z1], 0.9, 0.12);
              else for (let k = 0, n = Math.ceil(Math.abs(dy) / 0.3); k < n; k++)                         // too steep to walk: stairs
                this._box(parts, 'grate', FL, 0.9, 0.1, (z1 - z0) / n, x, y0 + (dy * (k + 0.5)) / n, z0 + ((z1 - z0) * (k + 0.5)) / n);
              for (const e of [-0.45, 0.45]) angle([x + e, y0, z0], [x + e, y1, z1], 0.2, [0, -1, 0], [-Math.sign(e), 0, 0], FL);
            }
            const [y, z] = under(tr, p.s, 0.5), bx = Math.sign(x) * (T.gauge - 0.55);
            way += toFS(x, y, z)[1] / 2;
            // the wheel train's own hanging beam: square to the train's beam, meeting the top beam over the middle
            const n = 2 * tr.wheelS.length, s0 = tr.wheelS[0], s1 = tr.wheelS[tr.wheelS.length - 1], on = (k) => under(tr, s0 + ((s1 - s0) * k) / (n - 1), 0);
            const [ay, az] = on(1), [by, bz] = on(Math.max(1, n - 2)), th = Math.atan2(by - ay, bz - az);
            const hang = (k) => {
              const my = (ay + by) / 2 + Math.cos(th) * 1.1 + Math.sin(th) * k, mz = (az + bz) / 2 - Math.sin(th) * 1.1 + Math.cos(th) * k;
              const foot = toFS(bx, my, mz), up = toFS(bx, my + Math.cos(th), mz - Math.sin(th)), e = (yB - foot[1]) / (up[1] - foot[1]);
              return [foot, foot.map((v, j) => v + (up[j] - v) * e)];
            };
            const h0 = hang(0)[1][2], h1 = hang(1)[1][2];
            const [foot, head] = hang(Math.abs(h0 - h1) < 1e-6 ? 0 : h0 / (h0 - h1));
            bar(foot, head, 0.45);
            this._box(parts, pk, FS, 0.9, 0.14, 1, bx, yB - 0.07, 0);
          }
          for (const dz of [-0.6, 0.6]) {
            const [L, R] = [-1, 1].map((x) => { const tr = rt && x > 0 ? rt : t, [y, z] = under(tr, p.s + dz, 0.5); return toFS(mid * x, y, z); }), in_ = [0, 0, -Math.sign(dz)];
            angle(L, R, 0.28, [0, -1, 0], in_);
            for (const [x, e] of [[-1, L], [1, R]]) angle([2.6 * x, yB, dz], e, 0.22, [-x, 0, 0], in_);      // the profiles they hang on
          }
          for (const x of [-2.3, 2.3]) {
            bar([x, way, 0], [x, yB, 0], 0.6, 'olive');                                                   // the middle frame, under the top beam
            for (const u of [0.3, 0.9]) this._box(parts, 'olive', FS, 0.85, 0.18, 0.85, x, way + (yB - way) * u, 0);
            angle([x * 0.95, yB, 0], [x * 0.12, way, 0], 0.35, [0, 1, 0], [0, 0, 1]);                     // V braces
          }
          const lo = this._floor(FS, lx + splay, 0), at = (h) => lx + splay - (splay * (h - lo)) / Math.max(1, yB + bh - lo);      // a ladder up the back of one leg
          const back = (h) => (0.75 + 0.5 * clamp((h - lo) / Math.max(1, yB + bh - lo), 0, 1)) / 2 + 0.14, rail = (h, x) => [at(h) - 0.2 + x, h, back(h)];
          for (const x of [-0.3, 0.3]) bar(rail(lo + 0.5, x), rail(yB - 0.4, x), 0.1);
          for (let h = lo + 0.9; h < yB - 0.6; h += 0.7) bar(rail(h, -0.3), rail(h, 0.3), 0.08);
        }
      } else this._latticePortal(parts, F, FS, yB, lx, tieY, k);
    } else if (/^(tbar|split)/.test(style)) {
      this._tbarPylon(parts, style, T, FS, ((topAbs - gy) * HL) / Math.max(1, H), (ropeTop * HL) / Math.max(1, H), ladder);
    } else {
      const tb = T.model === 'tbar', rb = tb ? 0.4 : surface ? 0.55 : 0.6, rt = tb ? 0.32 : surface ? 0.4 : 0.5;          // (aerial: one slim pipe from foot to head)
      const yC = overhead ? ((topAbs - gy) * HL) / Math.max(1, H) + (tb ? 0 : 0.2) : HL;
      this._cyl(parts, 'steel', FS, rt, rb, yC + 0.4, 0, -0.4, 0, 18);
      joints(FS, 'steel', rb, rt, 0, yC - 1.5);
      if (tb) {                                                     // the arm ends in the wheel frames; platforms under it, a frame over it
        const e = T.gauge - 0.45, top = yC + 2.7, f = (a, b, r) => this._strut(parts, 'weathered', FS, [a[0], a[1], 0], [b[0], b[1], 0], r);
        this._box(parts, 'steel', FS, 2 * e, 0.32, 0.4, 0, yC, 0);
        if (t.mode !== 'both') for (const sx of [-1, 1]) this._strut(parts, 'dark', FS, [sx * e, yC, 0], [sx * T.gauge, yC, 0], 0.18);      // the axle out to the wheels
        for (const sx of [-1, 1]) this._workPlatform(parts, FS, sx * 2.4, yC - 0.72, yC, 1.1, 'slate', -0.6);     // their high edge against the arm, undersides to the drag track
        f([3.9, top], [-3.2, top], 0.28); f([2.4, yC + 0.15], [3.9, top], 0.3); f([-2.3, yC + 0.15], [-3.2, top], 0.18);
        const lo = this._floor(FS, 0, 0) + 0.8, face = (y) => -(rb + ((rt - rb) * (y - lo)) / Math.max(1, yC - lo) + 0.07);
        for (const x of [-0.22, 0.22]) this._strut(parts, 'galv', FS, [x, lo, face(lo)], [x, yC - 0.3, face(yC)], 0.08);
        for (let y = lo + 0.5; y < yC - 0.4; y += 0.7) this._strut(parts, 'galv', FS, [-0.22, y, face(y)], [0.22, y, face(y)], 0.07);
      } else if (surface) {                                         // crossarm over both ropes, knee braces under it
        this._box(parts, 'steel', FS, reach * 2, 0.45, 0.45, 0, yC, 0);
        for (const sx of [-1, 1]) this._strut(parts, 'steel', FS, [0, yC - 1.6, 0], [sx * reach * 0.55, yC - 0.2, 0], 0.18);
      }
      else head(FS, HL, 'steel', true);                             // the crossarm alone, with a hoist post at each end
      if (!surface) for (let y = 2; y < HL - 2; y += 1.4) this._box(parts, 'dark', FS, 0.6, 0.08, 0.08, 0, y, rb + 0.25);
    }
  },

  // Funitel towers, after photos. All carry a wide beam over the four ropes (yB = its bottom in the
  // pylon frame FS) from which the sheave trains hang (the hangers are drawn in pylon()), each outside
  // its pair of ropes, with a catwalk; the mast (or legs) differ:
  //  funitel        Palisades Tahoe: round mast on four splayed struts, box-truss beam with a deck
  //  funitelJasna   Jasná: plain round mast flaring into a wedge head, box beam with a V-truss on top,
  //                 the trains close under the beam
  //  funitelLattice Val Thorens: white four-legged lattice tower tapering upward, platform part way up
  //  funitelBox     Val Thorens: two box legs leaning together across the line, X-braced low down
  _funitelTower(parts, style, l, P, p, t, F, FS, FL, yB, topAbs, HL, ladder) {
    const T = l.T, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs)), xr = T.gauge + ext + 1.6, zf = 1.2;
    const K = style === 'funitelLattice' ? 'frame' : 'galv';
    const strut = (a, b, r, key = K, M = FS) => this._strut(parts, key, M, a, b, r);
    // ---- the mast ----
    if (style === 'funitel') {
      const rb = 1.9 + HL * 0.015, rt = 1.45;                                              // a thick mast, as in the photo
      this._footing(parts, FS, 8, 8, 0, 0, 0, 0.8);
      this._cyl(parts, 'galv', FS, rt, rb, yB + 0.4, 0, -0.4, 0, 18);
      ladder(FS, rb, 1.5, yB - 0.3);
      const hf = Math.min(14, yB * 0.24);
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        strut([sx * 4.6, this._floor(FS, sx * 4.6, sz * 4.6) + 0.3, sz * 4.6], [sx * rb * 0.62, hf, sz * rb * 0.62], 0.34);
        this._footing(parts, FS, 1.6, 1.6, sx * 4.6, sz * 4.6, 0.5);
      }
      for (const [ax, az, bx, bz] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) strut([ax * 3.4, hf * 0.3, az * 3.4], [bx * 3.4, hf * 0.3, bz * 3.4], 0.14);
      this._cyl(parts, 'galv', FS, rt + 0.5, rt + 0.2, 1.4, 0, yB - 1.4, 0, 18);
    } else if (style === 'funitelJasna') {
      // after the Jasná photo: the mast is about a tenth of the beam's length across, and its top flares
      // into a wedge about 4 m wide and 5 m tall that carries the middle of the beam
      const r = 1.35 + HL * 0.006, yH = yB - 5;
      this._footing(parts, FS, 4.5, 4.5, 0, 0, 0, 0.8);
      this._cyl(parts, 'galv', FS, r + 0.35, r + 0.35, 0.5, 0, 0.8, 0, 18);                // base flange
      this._cyl(parts, 'galv', FS, r, r, yH - 1, 0, 1, 0, 18);
      for (let y = 9; y < yH - 2; y += 12) this._cyl(parts, 'galv', FS, r + 0.1, r + 0.1, 0.3, 0, y, 0, 18);   // flange joints
      ladder(FS, r, 1.5, yB - 0.2);
      const wt = r * 1.65, wedge = new THREE.CylinderGeometry(wt * Math.SQRT2, r * Math.SQRT2, yB - yH, 4, 1);
      wedge.rotateY(Math.PI / 4); wedge.scale(1, 1, 0.6); wedge.translate(0, (yH + yB) / 2, 0);
      parts.add('galv', wedge, FS);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._bar(parts, 'dark', FS, [sx * r * 0.97, yH + 0.05, sz * r * 0.6], [sx * wt * 0.99, yB - 0.05, sz * wt * 0.6], 0.07, 0.07);   // edges
    } else if (style === 'funitelLattice') {
      const wb = Math.max(3, HL * 0.17), wt = 1.4, segs = Math.max(3, Math.ceil(yB / 6)), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const gb = {}; for (const [sx, sz] of C) gb[sx + ',' + sz] = this._floor(FS, sx * wb, sz * wb * 0.8);
      const corner = (u, sx, sz) => { const w = wb + (wt - wb) * Math.pow(u, 0.8), b = gb[sx + ',' + sz]; return [sx * w, b + (yB - b) * u, sz * w * 0.8]; };
      for (const [sx, sz] of C) { this._footing(parts, FS, 1.6, 1.6, sx * wb, sz * wb * 0.8, 0.6); strut(corner(0, sx, sz), corner(1, sx, sz), 0.32); }
      for (let k = 0; k < segs; k++) {
        const u0 = k / segs, u1 = (k + 1) / segs;
        for (let c = 0; c < 4; c++) {
          const [ax, az] = C[c], [bx, bz] = C[(c + 1) % 4];
          strut(corner(u1, ax, az), corner(u1, bx, bz), 0.14);
          strut(corner(u0, ax, az), corner(u1, bx, bz), 0.11);
          strut(corner(u0, bx, bz), corner(u1, ax, az), 0.11);
        }
      }
      // railed platform part way up, and a ladder up one face
      const uP = 0.62, yP = yB * uP, wP = wb + (wt - wb) * Math.pow(uP, 0.8) + 0.9;
      this._box(parts, 'grate', FS, wP * 2, 0.14, wP * 1.6, 0, yP, 0);
      for (const [ax, az, bx, bz] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) strut([ax * wP, yP + 1.1, az * wP * 0.8], [bx * wP, yP + 1.1, bz * wP * 0.8], 0.05);
      for (const lx of [-0.3, 0.3]) strut([lx, 0.5, -wb * 0.8 - 0.4], [lx, yB, -wt * 0.8 - 0.4], 0.05);
      for (let k = 1; k < segs * 4; k++) { const u = k / (segs * 4), z = -(wb + (wt - wb) * u) * 0.8 - 0.4; strut([-0.3, yB * u, z], [0.3, yB * u, z], 0.04); }
    } else if (style === 'funitelQuad') {
      // four round tubes, one at each corner: spread at the foot, parallel from the knee up to the beam
      const ax = 2.0, az = 1.5, r = 0.75;                                    // thick tubes, set a little wider apart
      const yK = Math.max(yB * 0.35, yB - 10), sp = Math.max(2.6, yK * 0.16);   // the straight top part is 10 m whatever the height; the rest splays
      const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const foot = (sx, sz) => [sx * (ax + sp), this._floor(FS, sx * (ax + sp), sz * (az + sp * 0.75)) + 0.3, sz * (az + sp * 0.75)], knee = (sx, sz) => [sx * ax, yK, sz * az], head = (sx, sz) => [sx * ax, yB, sz * az];
      const lerp = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
      for (const [sx, sz] of C) {
        const f = foot(sx, sz);
        this._footing(parts, FS, 2.6, 2.6, f[0], f[2], 0.6);
        this._tube(parts, 'galv', FS, f, knee(sx, sz), r);
        this._tube(parts, 'galv', FS, knee(sx, sz), head(sx, sz), r * 0.92);
        this._cyl(parts, 'galv', FS, r + 0.12, r + 0.12, 0.35, sx * ax, yK - 0.17, sz * az, 14);           // splice collar at the knee
      }
      // the splayed part: an X on every face at two levels, rings of ties between them
      for (let c = 0; c < 4; c++) {
        const [ax1, az1] = C[c], [ax2, az2] = C[(c + 1) % 4];
        for (const [u0, u1] of [[0.08, 0.52], [0.52, 1]]) {
          const a0 = lerp(foot(ax1, az1), knee(ax1, az1), u0), a1 = lerp(foot(ax1, az1), knee(ax1, az1), u1);
          const b0 = lerp(foot(ax2, az2), knee(ax2, az2), u0), b1 = lerp(foot(ax2, az2), knee(ax2, az2), u1);
          this._tube(parts, 'galv', FS, a0, b1, 0.13); this._tube(parts, 'galv', FS, b0, a1, 0.13);
          this._tube(parts, 'galv', FS, a1, b1, 0.16);
        }
        // up the shaft: ties every ~7 m, a diagonal in each bay
        const n = Math.max(2, Math.round((yB - yK) / 7));
        for (let k = 1; k <= n; k++) {
          const y0 = yK + ((yB - yK) * (k - 1)) / n, y1 = yK + ((yB - yK) * k) / n;
          this._tube(parts, 'galv', FS, [ax1 * ax, y1, az1 * az], [ax2 * ax, y1, az2 * az], 0.13);
          this._tube(parts, 'galv', FS, [ax1 * ax, y0, az1 * az], [ax2 * ax, y1, az2 * az], 0.1);
        }
      }
      // a ladder up the inside and a cabled box on one face
      for (const lx of [-0.3, 0.3]) this._box(parts, 'galv', FS, 0.07, yB - 1, 0.07, lx, yB / 2, az - 0.2);
      for (let y = 1; y < yB; y += 0.9) this._box(parts, 'galv', FS, 0.6, 0.05, 0.05, 0, y, az - 0.2);
      this._box(parts, 'galv', FS, 1.6, 2.4, 0.8, 0, yK + 3, -az);
    } else {                                                                                   // funitelBox
      const xb = 3.4 + yB * 0.07, xt = 1.1, yJ = yB * 0.55;
      for (const sx of [-1, 1]) {
        const fl = this._floor(FS, sx * xb, 0);
        this._footing(parts, FS, 2.4, 3, sx * xb, 0, 0.8);
        this._bar(parts, 'galv', FS, [sx * xb, fl, 0], [sx * xt, yB, 0], 1.1, 1.6);           // box leg
        for (const sz of [-0.82, 0.82]) this._bar(parts, 'dark', FS, [sx * xb, 0.5, sz], [sx * xt, yB - 0.5, sz], 0.08, 0.06);   // edge seams
      }
      const lx = (u) => xb + (xt - xb) * u;
      for (let k = 0; k < 3; k++) {                                                          // X-bracing low down
        const u0 = (k * 0.18) + 0.04, u1 = u0 + 0.18;
        strut([-lx(u0), yB * u0, 0], [lx(u1), yB * u1, 0], 0.16); strut([lx(u0), yB * u0, 0], [-lx(u1), yB * u1, 0], 0.16);
        strut([-lx(u1), yB * u1, 0], [lx(u1), yB * u1, 0], 0.12);
      }
      this._box(parts, 'galv', FS, lx(yJ / yB) * 2 - 1.2, 0.5, 1.0, 0, yJ, 0);                // tie
      this._box(parts, 'galv', FS, 1.6, yB - yJ - 2.5, 0.9, 0, (yB + yJ) / 2 - 1.2, 0);       // centre panel
      this._box(parts, 'grate', FS, lx(yJ / yB) * 2, 0.12, 2.6, 0, yJ + 0.3, 0);               // service platform
      this._box(parts, 'galv', FS, xt * 2 + 1.8, 2.4, 2.0, 0, yB - 1.2, 0);                   // head box
    }
    // ---- the beam ----
    if (style === 'funitelJasna') {
      // after the photo: a box beam with the deck on it; above it, front and back, a truss about a sixth
      // as deep as the beam is long: posts at the ends, a double post over the mast, and in each half one
      // big inverted V of flat plates whose apex is a little nearer the middle. Railings run along the
      // deck inside the truss, and red markers sit on the top chord's ends.
      const D = Math.max(4, xr * 0.32), bh = 1.0, yd = yB + bh;
      this._box(parts, 'galv', FS, xr * 2 + 0.6, bh, zf * 2 + 0.4, 0, yB + bh / 2, 0);                 // box beam
      this._box(parts, 'galv', FS, xr * 2 + 0.6, 0.12, zf * 2 + 0.6, 0, yB + 0.06, 0);                  // its lower flange
      this._box(parts, 'grate', FS, xr * 2 + 0.4, 0.08, zf * 2 + 0.3, 0, yd + 0.04, 0);                  // deck
      const plate = (a, b) => this._bar(parts, 'galv', FS, a, b, 0.5, 0.22);
      for (const z of [-zf, zf]) {
        this._bar(parts, 'galv', FS, [-xr - 0.3, yd + D, z], [xr + 0.3, yd + D, z], 0.42, 0.42);       // top chord
        for (const x of [-xr, -0.45, 0.45, xr]) this._bar(parts, 'galv', FS, [x, yd, z], [x, yd + D, z], 0.42, 0.32);   // posts
        for (const sx of [-1, 1]) {
          const apex = [sx * xr * 0.42, yd + D - 0.2, z];
          plate([sx * xr * 0.9, yd, z], apex); plate([sx * 0.9, yd, z], apex);
        }
        for (const h of [0.55, 1.1]) this._strut(parts, 'galv', FS, [-xr, yd + h, z * 0.8], [xr, yd + h, z * 0.8], 0.06);   // railings
      }
      for (const x of [-xr, -xr * 0.42, 0, xr * 0.42, xr]) this._strut(parts, 'galv', FS, [x, yd + D, -zf], [x, yd + D, zf], 0.3);   // ties over the deck
      for (const sx of [-1, 1]) this._box(parts, 'marker', FS, 0.8, 0.55, 0.6, sx * (xr - 0.5), yd + D - 0.45, -zf);   // red markers
      this._box(parts, 'dark', FS, 0.7, 0.6, 0.7, 0, yd + D + 0.5, 0);                                  // camera / light box
      this._strut(parts, 'galv', FS, [0, yd + D, 0], [0, yd + D + 0.3, 0], 0.15);
    } else {
      const D = style === 'funitelBox' ? 3.2 : 2.6;
      for (const y of [yB, yB + D]) for (const z of [-zf, zf]) strut([-xr, y, z], [xr, y, z], 0.62);   // chords
      const nb = Math.max(6, 2 * Math.round(xr / 3.2));
      for (let k = 0; k <= nb; k++) {
        const x = -xr + (2 * xr * k) / nb, x2 = -xr + (2 * xr * (k + 1)) / nb;
        for (const z of [-zf, zf]) {
          strut([x, yB, z], [x, yB + D, z], 0.42);
          if (k < nb) strut(k % 2 ? [x, yB, z] : [x, yB + D, z], k % 2 ? [x2, yB + D, z] : [x2, yB, z], 0.38);
        }
        strut([x, yB, -zf], [x, yB, zf], 0.32);
        strut([x, yB + D, -zf], [x, yB + D, zf], 0.28);
      }
      if (style === 'funitel') for (const sx of [-1, 1]) strut([0, yB - 1.2, 0], [sx * xr * 0.35, yB, 0], 0.3);
      this._box(parts, 'grate', FS, xr * 2 + 0.4, 0.14, zf * 2 + 1.0, 0, yB + D + 0.1, 0);
      for (const z of [-(zf + 0.45), zf + 0.45]) {
        strut([-xr, yB + D + 1.2, z], [xr, yB + D + 1.2, z], 0.06);
        for (let k = 0; k <= nb; k += 2) { const x = -xr + (2 * xr * k) / nb; strut([x, yB + D, z], [x, yB + D + 1.2, z], 0.05); }
      }
      this._box(parts, 'accent', FS, 0.6, 0.45, 0.6, 0, yB + D + 0.5, 0);
    }
    // ---- each sheave train, after the Jasná photo: a girder just above it on the outer side of the rope,
    // following its curve, hung from the beam on two short box posts (long trains get braces out to their
    // ends), with a post down to every rocker. Under the wheels a railed maintenance platform hangs from
    // the girder on its railing posts, from just outside the rope outward. ----
    const up = this._funiGirderUp(t);
    const S0 = t.s0 - 0.8, S1 = t.s1 + 0.8, n = Math.max(2, Math.ceil((S1 - S0) / 2)), at = (k) => S0 + ((S1 - S0) * k) / n;
    // the platform runs under the wheels (below the rockers where the wheels carry the rope from below)
    // everything on the train is laid out square to it: N(s, h) is h off the rope at s along its normal
    // (on a steep train a vertical offset would skew the frame); Gv: the girder's height straight above s
    const down = t.mode === 'support' ? 2 * t.r + 1.3 : 1.0;
    const N = (s, h) => { const th = Math.atan(t.slopeAt(s)); return [s - Math.sin(th) * h, t.yAt(s) + Math.cos(th) * h]; };
    const Gv = (s) => t.yAt(s) + up / Math.cos(Math.atan(t.slopeAt(s)));
    const P3 = (x, s, h) => { const [z, y] = N(s, h); return [x, y, z]; };
    // Linked pylons share one train: the girder and its rocker posts are drawn once (by the train's first
    // pylon); each pylon hangs it from its own beam, braces out to the train's end on its own side, and
    // has its own walkway, which stops half way to the next pylon on the train.
    const i = P.prof.indexOf(p), first = i === t.i, last = i === t.j;
    const lo = first ? -Infinity : (P.prof[i - 1].s + p.s) / 2 + 0.4, hi = last ? Infinity : (P.prof[i + 1].s + p.s) / 2 - 0.4;
    // the walkway is a compact platform under the beam (as in the photo), however long the train
    const W0 = Math.max(S0, p.s - 5, lo), W1 = Math.min(S1, p.s + 5, hi), nw = Math.max(2, Math.ceil((W1 - W0) / 1.5)), atw = (k) => W0 + ((W1 - W0) * k) / nw;
    for (const sgn of [1, -1]) for (const o of T.ropes || [0]) {
      const side = sgn * (o ? Math.sign(o) : 1), x = sgn * (T.gauge + o), bx = x + side * 0.55;
      const xi = x + side * 0.4, xo = bx + side * 1.6, xm = (xi + xo) / 2;   // from just outside the rope (the cabin's arms pass inside) out under the frame
      if (first) for (let k = 0; k < n; k++) { const a = at(k), b = at(k + 1); this._strut(parts, K, FL, P3(bx, a, up), P3(bx, b, up), 0.45); }   // girder
      for (let k = 0; k < nw; k++) {
        const a = atw(k), b = atw(k + 1);
        this._plank(parts, 'grate', FL, P3(xm, a, -down), P3(xm, b, -down), xo - xi, 0.12);               // walkway
        this._strut(parts, K, FL, P3(xo, a, 1.1 - down), P3(xo, b, 1.1 - down), 0.08);                   // its railing
        this._strut(parts, K, FL, P3(xo, a, -down), P3(xo, b, -down), 0.16);                             // and edge beam
      }
      // a post up from every rocker's pin to the girder, square to the train
      if (first) for (const set of Object.keys(t.bal)) for (const [bz, by] of t.bal[set]) {
        const th = Math.atan(t.slopeAt(bz)), h = (Gv(bz) - by) * Math.cos(th);   // the vertical gap between parallel lines, measured square to them
        this._strut(parts, K, FL, [bx, by, bz], [bx, by + Math.cos(th) * h, bz - Math.sin(th) * h], 0.28);
      }
      for (const z of [W0, (W0 + W1) / 2, W1]) {                                                    // railing posts up to the girder
        this._strut(parts, K, FL, P3(xo, z, -down), P3(xo, z, up), 0.12);
        this._strut(parts, K, FL, P3(xo, z, up), P3(bx, z, up), 0.2);
      }
      for (const z of [W0, W1]) this._strut(parts, K, FL, P3(xi, z, 1.1 - down), P3(xo, z, 1.1 - down), 0.08);   // end rails
      const zm = p.s, yb = (d) => topAbs - (d * (p.s - (p.foot != null ? p.foot : p.s))) / (topAbs - P.ground(p.foot != null ? p.foot : p.s)) + 0.15;   // the beam's underside, tilted with a leaning mast
      for (const dz of [-0.9, 0.9]) this._bar(parts, K, FL, [bx, yb(dz), zm + dz], [bx, Gv(zm + dz), zm + dz], 0.6, 0.6);   // two box posts (the pylon's: straight down)
      // braces out to the train's ends: from the first pylon to the near end, from the last to the far end
      for (const [z, mine] of [[S0 + 1, first], [S1 - 1, last]]) if (mine && Math.abs(z - zm) > 4) this._strut(parts, K, FL, [bx, yb(Math.sign(z - zm) * 1.1), zm + Math.sign(z - zm) * 1.1], [bx, Gv(z), z], 0.3);
    }
  },
  // how far above the rope a funitel train's girder runs: over the hold-down wheels, or just over the rope
  _funiGirderUp(t) { return t.mode !== 'support' ? 2 * t.r + 1.9 : 1.4; },

  // Height of the ground under local point (x, z) of frame M, in M's own y (feet that spread out on a
  // slope reach down, or stop, at the ground there instead of the pylon's centre height)
  _floor(M, x, z) {
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(M);
    return Terrain.height(v.x, v.z) - v.y - 0.3;
  },

  // ---------- how people get into a station ----------
  // Where the queue for section l stands (top: at its far end, to ride down), in that station's own frame. Metres d along the
  // queue count from [x, z] towards [dx, dz]: the front row waits at d0, the pass gates stand at `gate`. y: the floor there,
  // with a snow ramp (chairs), planks (a fixed chair) or a stair leading down from it to the ground, `run` metres long.
  QUEUE: { row: 3.2, col: 2.1, flat: 3 },             // people are drawn 2.5x; flat: the landing before a ramp or stair goes down
  entry(l, top = false) {
    const T = l.T, g = T.gauge, o = top ? 1 : -1, n = top ? l.b : l.a, { ux, uz } = l.dir, base = this.level(l, top ? 'b' : 'a'), Q = this.QUEUE;
    const ground = (x, z) => Terrain.height(n.x + ux * z + uz * x, n.z + uz * z - ux * x) - base;
    const hw = g + Math.max(0, ...(T.ropes || [0]).map(Math.abs)) + 7, other = top ? this.above(l) : this.below(l), chairs = T.kind === 'aerial' && !T.enclosed;
    let cols = T.enclosed ? Math.min(5, T.seats >> 1) : T.seats, x = 0, z = 0, dx = 0, dz = o, y = 0, pre = 0;
    while (T.seats % cols) cols--;
    const fps = T.kind === 'belt' || T.kind === 'surface' ? [] : Net.footprints(Net.lineOf(l)), built = (x, z) => Net.within(fps, n.x + ux * z + uz * x, n.z + uz * z - ux * x, 2);
    // of a station's two sides, x from its middle: `first`, unless the other has more room in front, or ground nearer the floor
    const side = (first, x, z, lean) => { const bad = (s) => 20 * [6, 14, 22].filter((d) => built(s * (x + d), z)).length + Math.abs(ground(s * (x + 4), z)); return bad(-first) + lean < bad(first) ? -first : first; };
    if (T.kind === 'belt') { z = -3.4; pre = 1; }
    else if (T.kind === 'surface') { x = T.model === 'tbar' ? (l.profileP.swap ? g : -g) : T.dual ? 0 : -5.5; z = -1.2; pre = 2; if (T.model === 'tbar') x += Math.sign(x) * ({ legs: 3, kupfer: 5 }[this.stationStyle(l)] || 0); }          // beside the wheel, in line with the mat (or clear of the spread legs, or of the hut behind)
    else if (other) {                                      // a mid-station: into the side of its own wing, out of the other one's way
      const bend = other.dir.ux * uz - other.dir.uz * ux;
      z = -o * 12; dx = side(bend * o < -0.05 ? 1 : -1, hw, z, 15); dz = 0; x = dx * (T.kind === 'tram' ? g + 14.6 : hw + 0.4);
      if (T.kind !== 'tram' && T.model !== 'cabin3s' && !['building', 'wedge'].includes(this.coverOf(l))) y = this.deckY(T);
    } else if (T.kind === 'tram') { x = T.single && !top ? -5.2 : 0; z = o * (T.single ? (top ? 26.2 : 30) : 49.2); }
    else {
      const fixed = T.station3d === 'fixed', cover = fixed ? 'classic' : this.coverOf(l), wB = fixed ? 0 : this.hallL(T) - 8 + Math.max(0, g - 2);
      dx = -1; dz = 0;
      if (fixed) { x = -g - 2.7; z = -o * 4; y = this.deckY(T); }
      else if (cover === 'building') { z = o * (wB - 10); dx = side(1, hw, z, 1.5); x = dx * (hw + 3.2); }     // its door
      else if (cover === 'wedge' || T.model === 'cabin3s') { x = -hw - 4; z = o * (wB - (cover === 'wedge' ? 7.5 : 7)); }                                               // the foot of the stair
      else { z = o * (chairs ? Math.max(this.turnAt(T), cols * Q.col / 2 + 14.2) : 24); if (!chairs) dx = side(-1, hw, z, 15); x = dx * (hw - (cover === 'classic' ? 0.7 : 0)); y = this.deckY(T); }     // (chairs are boarded on one side only)
    }
    // down to the ground, stopping short of the neighbours
    const e = { x, z, dx, dz, cols, y, pre, run: 0, slope: 0, kind: y && chairs ? (T.station3d === 'fixed' ? 'wood' : 'snow') : 'stair' }, half = cols * Q.col / 2 + 0.6;
    if (T.kind !== 'belt' && T.kind !== 'surface' && ground(x + dx * Q.flat, z + dz * Q.flat) < y - 0.5) {
      const stair = e.kind === 'stair'; let free = 6;
      while (free < 27 && ![-half, 0, half].some((q) => built(x + dx * (free + 1) - dz * q, z + dz * (free + 1) + dx * q))) free++;
      for (e.slope = stair ? 0.55 / 0.9 : 0.3; ; e.slope += 0.05) {
        for (e.run = Q.flat; e.run < free && y - e.slope * (e.run - Q.flat) > ground(x + dx * e.run, z + dz * e.run); ) e.run += stair ? 0.9 : 0.5;
        if (e.run < free || e.slope > 0.7) break;
      }
      if (e.run >= free) e.run = 0;                          // too high up for that: they go in at the foot of the wall
    }
    if (e.run && y && dx) e.gap = { s: dx, z0: z - half - 0.3, z1: z + half + 0.3 };      // the opening in the hall's side
    e.gate = pre ? (pre - 0.5) * Q.row : 0.9; e.d0 = pre ? 0 : 2.4;
    e.straight = Math.max(e.run + 1, e.gate + 2.8 * Q.row); e.rows = Math.ceil((e.straight - e.d0) / Q.row);      // the rows that stand in files
    return e;
  },
  // how far apart the people in a queue stand: along it, and side by side
  queueSize(T) { const k = this.scale(T); return { row: this.QUEUE.row * k, col: this.QUEUE.col * k }; },
  way(l, top = false) {
    const w = l._way || (l._way = [null, null]), i = top ? 1 : 0;
    if (w[i]) return w[i];
    if (this.scale(l.T) !== 1 && !this._k) return (w[i] = this.inUnits(l.T, (k) => this.entryView(this.entry(l, top), k)));
    return (w[i] = this.entry(l, top));
  },       // kept until the network changes
  // how many stand abreast in row r: in files up to the gates, then a crowd that gets wider
  abreast(e, r) { return e.cols + clamp(Math.floor((r - e.rows) / 2), 0, 5); },
  // height of the way in at d metres (on open ground: -Infinity)
  entryY(e, d) {
    const u = e.u || 1, flat = this.QUEUE.flat * u;       // (u: metres per unit of a way in that is in metres)
    return !e.run || d > e.run ? -Infinity : e.kind === 'stair' ? e.y - 0.55 * u * Math.max(0, Math.ceil((d - flat) / (0.9 * u))) : e.y - e.slope * Math.max(0, d - flat);
  },
  // the ramp or stair itself, the pass gates, and the nets (rails) beside the first rows. gates: false at a chairlift's top, where people only leave
  _entry(parts, F, l, e, gates = true) {
    const Q = this.QUEUE, { cols, run } = e, half = cols * Q.col / 2 + 0.6, rail = e.kind === 'stair' ? 'galv' : 'wood', old = e.kind === 'wood' || ['lattice', 'steep', 'beam', 'diesel'].includes(this.stationStyle(l));
    const at = (d, q, y) => [e.x + e.dx * d - e.dz * q, y, e.z + e.dz * d + e.dx * q], ground = (d, q) => { const [x, , z] = at(d, q); return this._floor(F, x, z) + 0.3; };
    const top = (d, q) => Math.max(this.entryY(e, d), ground(d, q));
    const box = (key, d0, d1, y0, y1, q0, q1) => { const [x, y, z] = at((d0 + d1) / 2, (q0 + q1) / 2, (y0 + y1) / 2), a = Math.abs(d1 - d0), b = Math.abs(q1 - q0); this._box(parts, key, F, e.dx ? a : b, y1 - y0, e.dx ? b : a, x, y, z); };
    if (run && e.kind === 'stair') {
      const gy = Math.min(ground(run, 0), ground(run, half), ground(run, -half)), low = Math.min(gy, ground(Q.flat, 0)) - 1.5;
      if (e.y) { box('concrete', -1.6, Q.flat, e.y - 0.8, e.y, -half, half); for (const q of [-1, 1]) box('concrete', Q.flat - 1.2, Q.flat, low, e.y - 0.8, q * (half - 1.4), q * (half - 0.2)); } else box('concrete', -1.6, Q.flat, low, 0, -half, half);
      for (let d = Q.flat, y = e.y; d < run; d += 0.9) { y -= 0.55; box('concrete', d, d + 0.9, y < e.y - 3.5 || !e.y ? low : y - 1.2, y, -half, half); }
    } else if (run && e.kind === 'wood') {
      box('wood', -0.3, Q.flat, e.y - 0.3, e.y, -half, half);
      this._plank(parts, 'wood', F, at(Q.flat, 0, e.y - 0.15), at(run, 0, this.entryY(e, run) - 0.15), 2 * half, 0.3);
      for (let d = Q.flat; d < run - 1; d += 4) for (const q of [-1, 1]) this._strut(parts, 'frame', F, at(d, q * (half - 0.3), ground(d, q * half) - 0.5), at(d, q * (half - 0.3), this.entryY(e, d) - 0.3), 0.3);
    } else if (run) {                                      // piled-up snow, its banks sloping down to the ground
      const P = [], rows = [], quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let d = -1.6; ; d = Math.min(run + 1.5, d < Q.flat ? Math.min(Q.flat, d + 2.3) : d + 2)) {
        const h = Math.max(this.entryY(e, Math.min(d, run)), Math.min(ground(d, 0), e.y)) + 0.05;
        rows.push([-1, 1].map((s) => { const g1 = ground(d, s * half), w = Math.max(0.2, (h - g1) * 0.8); return [at(d, s * (half + w), ground(d, s * (half + w)) - 0.4), at(d, s * half, h)]; }));
        if (d >= run + 1.5) break;
      }
      const s = e.dx + e.dz;                               // (which way round the triangles face)
      for (let k = 0; k + 1 < rows.length; k++) { const [[a, b], [d, c]] = rows[k], [[A, B], [D, C]] = rows[k + 1]; for (const [p, q, r, u] of [[a, b, B, A], [b, c, C, B], [c, d, D, C]]) quad(p, q, r, u); }
      const [[a, b], [d, c]] = rows[0]; quad(d, c, b, a);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); geo.computeVertexNormals();
      parts.add('bank', geo, F);
    }
    // nets or rails: down both sides of the ramp or stair, and along the first rows on the snow
    const key = run && e.kind === 'stair' ? 'galv' : old ? 'wood' : 'orange', post = key === 'orange' ? 'marker' : key;
    const line = []; for (let d = run ? Q.flat : e.gate + 0.6; d < (gates ? e.straight + 1 : run); d += 3) line.push(d);
    for (const s of l.T.kind === 'belt' && this.stationStyle(l) === 'bare' ? [] : [-1, 1]) {      // (the carpet with no fence has none at its queue either)
      const p = line.map((d) => { const q = s * ((this.abreast(e, Math.round((d - e.d0) / Q.row)) * Q.col) / 2 + (d < run ? 0.4 : 0.9)); return [d, q, top(d, q)]; });
      p.forEach(([d, q, y], k) => {
        this._strut(parts, post, F, at(d, q, y - 0.4), at(d, q, y + 2.5), key === 'wood' ? 0.26 : 0.15);
        if (k) for (const [h, w] of key === 'orange' ? [[0.7, 0.16], [1.3, 0.16], [1.9, 0.16], [2.4, 0.2]] : [[1.2, 0.14], [2.3, 0.2]]) this._strut(parts, key, F, at(p[k - 1][0], p[k - 1][1], p[k - 1][2] + h), at(d, q, y + h), w);
      });
    }
    if (!gates) return;
    // a pass gate either side of every file: a grey post on a leaning leg, its reader facing the queue with a green light
    for (let k = 0; k <= cols; k++) {
      const q = (k - cols / 2) * Q.col, y = top(e.gate, q);
      box('frame', e.gate - 0.3, e.gate + 0.3, y - 0.3, y + 2.3, q - 0.17, q + 0.17); this._strut(parts, 'frame', F, at(e.gate - 0.9, q, y - 0.2), at(e.gate, q, y + 1.7), 0.26);
      box('dark', e.gate - 0.1, e.gate + 0.62, y + 1.7, y + 2.65, q - 0.24, q + 0.24); box('exit', e.gate + 0.62, e.gate + 0.68, y + 2.15, y + 2.45, q - 0.15, q + 0.15);
      if (k) this._strut(parts, 'edge', F, at(e.gate - 0.25, q - 0.2, y + 1.5), at(e.gate - 1, q - 0.45, y + 1.5), 0.12);    // its bar, swung open
    }
  },

  // ---------- wheels that turn ----------
  // While a lift is built (this._spins set), a wheel the rope runs over is collected instead of merged
  // into the static parts: one instance of a shared wheel mesh (key: 'sheave', 'spoked' or 'bull'), turned
  // every frame by the rope's travel over its radius. sign: which way it turns as the rope moves forward
  // (+1 for a wheel under a rope running along +z, or a flat bullwheel). Returns false when not collecting.
  _spin(key, F, c, R, axis, sign, thick = R) {
    if (!this._spins) return false;
    const base = new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]);
    if (axis === 'y') base.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));   // the wheel's axle (x) stands up
    base.premultiply(F).multiply(new THREE.Matrix4().makeScale(thick, R, R));
    if (base.determinant() < 0) base.multiply(MIRROR);        // an instanced wheel can't be drawn inside out; it still turns the mirrored way
    this._spins.push({ key, base, R, sign, tag: this._spinTag || null, bogie: this._spinBogie || null });   // tag: a sprung haul rope sheave {side, s}; bogie: the rocking pair it's on
    return true;
  },
  // a drive tyre at p (world), s m along way w, rolling the carriers along in direction yaw
  _tyre(p, yaw, R, w, s) {
    if (!this._spins) return;
    const base = new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeScale(R, R, R));
    this._spins.push({ key: 'tyre', base, R, sign: -1, tag: null, bogie: null, way: w, end: Math.min(s, w.S - s), of: s < w.S / 2 ? w.from : w.to });
  },
  // unit wheels (radius 1, axle along x) with vertex colours: a rubber rim, bright spokes so it shows turning, a hub
  spinGeo(key) {
    this._spinGeo = this._spinGeo || {};
    if (this._spinGeo[key]) return this._spinGeo[key];
    const parts = [], C = new THREE.Color();
    const add = (geo, color) => {
      const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, col = new Float32Array(n * 3);
      C.set(color); for (let i = 0; i < n; i++) { col[3 * i] = C.r; col[3 * i + 1] = C.g; col[3 * i + 2] = C.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); parts.push(g);
    };
    if (key === 'tyre') {                                            // a rubber tyre on a steel hub, its axle running in to the belt pulleys beside it
      const cyl = (r0, r1, h, x, c, seg = 14, open = false) => { const q = new THREE.CylinderGeometry(r0, r1, h, seg, 1, open); q.rotateZ(-Math.PI / 2); q.translate(x, 0, 0); add(q, c); };
      cyl(1, 1, 0.4, 0, 0x17181b, 16, true); cyl(0.74, 1, 0.12, 0.26, 0x24262a, 16, true); cyl(1, 0.74, 0.12, -0.26, 0x24262a, 16, true);
      cyl(0.76, 0.76, 0.44, 0, 0x8d949c, 12); cyl(0.3, 0.3, 0.6, 0, 0x5b626a, 8); cyl(0.12, 0.12, 1.5, 0.75, 0x7b828b, 6); cyl(0.55, 0.55, 0.3, 1.22, 0x1f2125, 12);
      for (let k = 0; k < 2; k++) { const b = new THREE.BoxGeometry(0.5, 1.3, 0.16); b.rotateX((k * Math.PI) / 2); add(b, 0xc9ced3); }     // shows it turning
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    if (key === 'pin') {                                              // a pin of a pinned wheel: out from its hinge on the rim, under the rope
      const bar = new THREE.BoxGeometry(BEND_PIN + 0.05, 0.04, 0.05); bar.translate((BEND_PIN + 0.05) / 2, 0, 0); add(bar, 0xd5dade);
      const hinge = new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8); hinge.rotateX(Math.PI / 2); add(hinge, 0x4d545b);
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    if (key === 'wide' || key === 'stud') {                           // a T-bar bend's big flat wheels, thin at the rim for the bars' arms to pass below: twelve flat spokes on a plate, or round ones and a ring of studs
      const ring = (r0, r1, x0, x1, c) => { const q = new THREE.LatheGeometry([[r1, x0], [r1, x1], [r0, x1], [r0, x0], [r1, x0]].map(([x, y]) => new THREE.Vector2(x, y)), 64).toNonIndexed(); q.computeVertexNormals(); q.rotateZ(-Math.PI / 2); add(q, c); };      // (x: along the axle, up)
      const light = 0xc3c9ce, n = key === 'wide' ? 12 : 16;
      ring(0.95, 0.985, -0.022, 0.022, 0x2a2d31); ring(0.925, 0.99, -0.028, -0.022, light); ring(0.925, 1.02, 0.022, 0.03, light); ring(0.9, 0.925, -0.02, 0.03, light);
      if (key === 'stud') { ring(1.0, 1.075, 0.045, 0.053, 0xdfe3e5); for (let k = 0; k < 48; k++) { const b = new THREE.CylinderGeometry(0.018, 0.018, 0.02, 7); b.rotateZ(Math.PI / 2); b.translate(-0.035, 0, 0.955); b.rotateX((k * Math.PI) / 24); add(b, 0xe8ebec); } }
      for (let k = 0; k < n; k++) { const b = key === 'wide' ? new THREE.BoxGeometry(0.014, 0.72, 0.09) : new THREE.CylinderGeometry(0.017, 0.017, 0.8, 7); b.translate(0, key === 'wide' ? 0.56 : 0.5, 0); b.rotateX((k * 2 * Math.PI) / n); add(b, light); }
      for (const [r, L, c] of key === 'wide' ? [[0.3, 0.02, light], [0.09, 0.07, 0x8d959c]] : [[0.13, 0.05, 0x8d959c], [0.07, 0.08, 0x4d545b]]) { const b = new THREE.CylinderGeometry(r, r, L, 24); b.rotateZ(Math.PI / 2); add(b, c); }
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    if (key === 'flat' || key === 'black' || key === 'disc' || key === 'eight' || key === 'yellow' || key === 'red' || key === 'yellow8') {        // a bend's flat wheel: a grooved rim between two flanges, twelve flat spokes (eight broad ones, or a white plate with holes), a hub
      const white = { disc: 0xe8eaeb, black: 0x353a40, eight: 0xe3e7ea, red: 0xc02a1e, yellow: 0xe8c21a, yellow8: 0xe8c21a }[key] || 0xc3c9ce, h = 0.05;
      const ring = (r0, r1, hh, c) => { const q = new THREE.LatheGeometry([[r1, -hh], [r1, hh], [r0, hh], [r0, -hh], [r1, -hh]].map(([x, y]) => new THREE.Vector2(x, y)), 48).toNonIndexed(); q.computeVertexNormals(); q.rotateZ(-Math.PI / 2); return [q, c]; };
      add(...ring(0.94, key === 'eight' ? 0.986 : 1, h, 0x2a2d31));
      for (const x of [-1, 1]) { const [q, c] = ring(0.9, 1.04, 0.014, white); q.translate(x * (h + 0.014), 0, 0); add(q, c); }
      if (key === 'disc') {
        const S = new THREE.Shape(); S.absarc(0, 0, 0.95, 0, Math.PI * 2);
        for (let k = 0; k < 8; k++) { const o = new THREE.Path(); o.absarc(0.62 * Math.cos((k * Math.PI) / 4), 0.62 * Math.sin((k * Math.PI) / 4), 0.14, 0, Math.PI * 2, true); S.holes.push(o); }
        const q = new THREE.ExtrudeGeometry(S, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }); q.translate(0, 0, -0.025); q.rotateY(Math.PI / 2); add(q, white);
      } else {
        add(...ring(0.8, 0.84, 0.04, white));
        const n = key === 'eight' || key === 'yellow8' ? 8 : 12;
        for (let k = 0; k < n; k++) { const b = new THREE.BoxGeometry(0.05, 0.8, n === 8 ? 0.15 : 0.075); b.translate(0, 0.52, 0); b.rotateX((k * 2 * Math.PI) / n); add(b, white); }
      }
      for (const [r, L] of [[0.25, 0.08], [0.15, 0.24]]) { const b = new THREE.CylinderGeometry(r, r, L, 16); b.rotateZ(Math.PI / 2); add(b, key === 'black' ? 0x4d545b : 0x8d959c); }
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    if (key === 'groove' || key === 'grooveS') {                                           // a drag lift's sheave: a thick rubber rim, grooved for the rope and its clamps
      const rim = new THREE.LatheGeometry([[0.72, -0.32], [1.12, -0.32], [1.12, -0.22], [1, -0.09], [1, 0.09], [1.12, 0.22], [1.12, 0.32], [0.72, 0.32], [0.72, -0.32]].map(([r, x]) => new THREE.Vector2(r, x)), 28).toNonIndexed();
      rim.computeVertexNormals(); rim.rotateZ(-Math.PI / 2); add(rim, 0x1a1c20);
      if (key === 'grooveS') for (const x of [-0.33, 0.33]) { const ring = new THREE.RingGeometry(0.72, 1, 24); ring.rotateY((Math.sign(x) * Math.PI) / 2); ring.translate(x, 0, 0); add(ring, 0xa9a89f); }      // (worn pale at the sides)
      const web = new THREE.CylinderGeometry(0.74, 0.74, 0.2, 20); web.rotateZ(Math.PI / 2); add(web, 0x2b2f35);
      for (let k = 0; k < 3; k++) { const b = new THREE.BoxGeometry(0.46, 0.7, 0.15); b.translate(0, 0.37, 0); b.rotateX((k * 2 * Math.PI) / 3); add(b, 0xb8bec6); }
      const hub = new THREE.CylinderGeometry(0.26, 0.26, 0.6, 10); hub.rotateZ(Math.PI / 2); add(hub, 0x7b828b);
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    if (key === 'bowl' || key === 'dish') {                                     // a two-rope T-bar's: one orange wheel with two grooves (TWIN apart from its middle), closed below. bowl: the drive's, deep; dish: the top one's, flat
      const q = TWIN / LIFT_TYPES.tbar2.gauge, deep = key === 'bowl' ? [[0.97, -0.17], [0.6, -0.34], [0.15, -0.45]] : [[0.97, -0.17], [0.5, -0.17], [0.16, -0.2]], turn = (pts, c, n = 48) => { const L = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), n).toNonIndexed(); L.computeVertexNormals(); L.rotateZ(-Math.PI / 2); add(L, c); };
      turn([[0.001, deep[2][1]], deep[2], deep[1], deep[0], [1, -0.14], [1.02, -q - 0.03]], 0xb53a18); turn([[1.02, q + 0.03], [1.02, 0.14], [0.97, 0.16], [0.001, 0.16]], 0xd9531f); turn([[1.02, 0.03 - q], [1.02, q - 0.03]], 0xd9531f);
      for (const s of [-1, 1]) turn([[1.02, s * q - 0.03], [0.985, s * q], [1.02, s * q + 0.03]], 0x17181b);       // the grooves' rubber
      for (let k = 0; k < 8; k++) for (let j = 0; j < 2; j++) {                                                     // the ribs under it, a little proud
        const [[r0, h0], [r1, h1]] = [deep[j], deep[j + 1]], L = Math.hypot(r0 - r1, h0 - h1), b = new THREE.BoxGeometry(0.1, L, 0.09);
        b.rotateZ(Math.atan2(-(h0 - h1), r0 - r1)); b.translate((h0 + h1) / 2, (r0 + r1) / 2, 0); b.rotateX((k * Math.PI) / 4); add(b, 0xe8642a);
      }
      turn([[0.001, deep[2][1] - 0.04], [0.12, deep[2][1] - 0.04], [0.12, deep[2][1]]], 0x8b929a, 20);
      const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
      return (this._spinGeo[key] = g);
    }
    const yellow = key === 'bully'; if (yellow) key = 'bull';
    const [rimR, rimT, spokes, spokeW, hubR, hubL] = { sheave: [0.8, 0.2, 3, 0.16, 0.28, 0.42], spoked: [1, 0.1, 6, 0.07, 0.17, 0.45], bull: [1, 0.05, 6, 0.035, 0.1, 0.25] }[key];
    const rim = new THREE.TorusGeometry(rimR, rimT, 6, key === 'bull' ? 40 : 24); rim.rotateY(Math.PI / 2); add(rim, yellow ? 0xe8b416 : 0x1a1c20);
    if (yellow) { const liner = new THREE.CylinderGeometry(1.052, 1.052, 0.035, 40, 1, true); liner.rotateZ(Math.PI / 2); add(liner, 0x1a1c20); }       // the rope's rubber liner
    if (key === 'sheave') { const web = new THREE.CylinderGeometry(rimR, rimR, 0.12, 20); web.rotateZ(Math.PI / 2); add(web, 0x2b2f35); }
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2, b = new THREE.BoxGeometry(key === 'sheave' ? 0.2 : spokeW, rimR * 0.95, spokeW);
      b.translate(0, rimR * 0.475, 0); b.rotateX(a); add(b, yellow ? 0xe8b416 : 0xb8bec6);
    }
    const hub = new THREE.CylinderGeometry(hubR, hubR, hubL, 10); hub.rotateZ(Math.PI / 2); add(hub, 0x7b828b);
    const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
    this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(g);
    return (this._spinGeo[yellow ? 'bully' : key] = g);
  },
  // The machinery along a way through a station, after photos of real ones: tyres on a beam over the carriers' grips,
  // the rail the grips roll on, and where there is room a railed gallery for the mechanics above. Round the turn some
  // makers use a chain with pushing dogs in a ring instead of tyres.
  chained(l) { return l.T.model === 'cabin6' || ['leitner', 'tatra', 'wedge', 'zermatt', 'austria'].includes(this.stationStyle(l)); },
  beamKey(style) { return ['dline', 'unig', 'hood', 'building'].includes(style) ? 'pad' : 'galv'; },
  _works(parts, l, w) {
    const T = l.T, I = this._I || (this._I = new THREE.Matrix4()), g = T.gauge, S = w.S, q = {}, turn = w.zf == null, style = this.stationStyle(l), funi = T.model === 'funitel';
    const c = turn ? this.turnAt(T) : 0, chain = turn && this.chained(l) && !funi, open = ['classic', 'building', 'wedge'].includes(style);
    const R = 0.62, yc = (T.saddles ? 0.88 : 0.34) + R, rows = funi ? [2.4, -2.4] : [T.saddles ? 0 : -0.5], i0 = rows[0];        // the tyres roll on the grips' (or the carriages') top plates
    const beam = funi ? 'marker' : this.beamKey(style);
    const P = (s, i, y) => { this.wayAt(w, clamp(s, 0, S), q); return [q.x + Math.cos(q.yaw) * i, q.y + y, q.z - Math.sin(q.yaw) * i]; };   // i: towards the middle of the station
    const marks = (a, b) => { const m = [a]; for (let s = a; s < b - 0.01;) { const bend = turn ? s > c - 0.1 && s < S - c - 0.1 : Math.abs(s - S / 2) < 14; s = Math.min(b, bend ? s + (turn ? (Math.PI * g) / 26 : 1.6) : turn && s < c ? Math.min(c, s + 5) : s + 5); m.push(s); } return m; };
    const rail = (key, a, b, i, y, wd, h) => { const m = marks(a, b); for (let k = 0; k + 1 < m.length; k++) this._rail(parts, key, I, P(m[k], i, y), P(m[k + 1], i, y), wd, h); };
    const s0 = funi ? 3.4 : 1.2;                                     // (a funitel's long carriages have to come level first)
    for (const [a, b] of chain ? [[s0, c - 0.4], [S - c + 0.4, S - s0]] : [[s0, S - s0]]) {
      const n = Math.max(1, Math.round((b - a) / 1.42));
      for (const i of rows) {
        for (let k = 0; k <= n; k++) { const s = a + ((b - a) * k) / n; const p = P(s, i, yc); this._tyre(p, q.yaw, R, w, s); }
        rail(beam, a - 0.4, b + 0.4, i + 0.5, yc - 0.12, 0.16, 0.5);
      }
    }
    // what the grips roll on: a rail beside them, both track rails for a 3S carriage; a funitel cabin's floor runs on two rails in the deck
    if (T.saddles) for (const i of T.ropes.filter((_, k) => k !== T.haulRope)) rail('galv', turn ? 3 : 0, turn ? S - 3 : S, i, -0.24, 0.3, 0.42);
    else if (!funi) rail('galv', 2.6, S - 2.6, -0.34, -0.32, 0.16, 0.16);
    if (funi && turn) for (const i of [-1.7, 1.7]) rail('dark', 3, S - 3, i, this.carBox(T.model).y0 - 0.2, 0.22, 0.14);
    const bar = (key, s, pts, wd) => { for (let k = 1; k < pts.length; k++) this._rail(parts, key, I, P(s, ...pts[k - 1]), P(s, ...pts[k]), wd, wd); };
    let last = -9;
    for (const s of T.saddles ? [] : marks(1.5, S - 1.5)) {          // what carries them
      if (s - last < 4.4) continue;
      if (funi) bar('steel', s, [[2.9, yc], [2.9, yc + 1], [-1.9, yc + 1], [-1.9, yc]], 0.24);
      else {                                                         // the grips' rail on arms from the girder: under the rope at first, over it once it is low enough
        const e = s < S / 2, r = this.ropeDown(T, turn ? 0 : e ? w.zf : w.zt), d = e ? s : S - s, y = this.ropePart(r, d) * this.wheelDY(T), low = y > -1 ? y - 0.5 : -0.48;
        if (Math.abs(d - r.a) < 2.5) continue;
        bar('dark', s, [[-0.34, -0.4], [-0.34, low], [1.5, low], [1.5, yc], [0, yc]], 0.15);
      }
      last = s;
    }
    if (!T.saddles && !funi) for (const a of [0.4, S - 4.6]) {       // the red cam over the grips' levers, which opens them (and lets them close)
      this._rail(parts, 'marker', I, P(a, i0 - 0.4, 0.63), P(a + 4.2, i0 - 0.4, 0.63), 0.15, 0.24);
      for (const s of [a + 0.8, a + 3.4]) bar('dark', s, [[i0 - 0.4, 0.7], [i0 - 0.4, yc + R + 0.16], [i0 + 0.5, yc + R + 0.16], [i0 + 0.5, yc]], 0.12);
    }
    if (open && turn) {                                              // the gallery over the beams, on its inner side
      const y = yc + R + 0.28, m = marks(1, S - 1);
      rail('grate', 1, S - 1, 1.75, y, 1.3, 0.1); rail('galv', 1, S - 1, 2.35, y + 1.1, 0.09, 0.09); rail('galv', 1, S - 1, 2.35, y + 0.6, 0.06, 0.06);
      for (const s of m) this._strut(parts, 'galv', I, P(s, 2.35, y), P(s, 2.35, y + 1.1), 0.09);
    }
    if (chain) {                                                     // the ring: an outer guide, and the chain running round it and back across the bullwheel
      rail('dark', c - 0.6, S - c + 0.6, i0 - 0.42, yc + 0.35, 0.12, 0.5); rail('galv', c - 0.6, S - c + 0.6, i0 + 0.95, yc + 0.1, 0.2, 0.7);
      const loop = [], i = i0 + 0.3, y = yc + 0.1;
      for (let k = 0; k <= 40; k++) { const [x, h, z] = P(c + ((S - 2 * c) * k) / 40, i, y); loop.push({ x, y: h, z }); }
      loop.push({ ...loop[0] });
      if (this._chains) this._chains.push({ path: new Path(loop), way: w });
    }
  },
  // a straight piece of beam from p1 to p2, wd wide and h high, upright
  _rail(parts, key, F, p1, p2, wd, h) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2], hz = Math.hypot(dx, dz), L = Math.hypot(hz, dy);
    if (L < 0.01) return;
    const b = hz < 0.01 ? new THREE.BoxGeometry(wd, L, h) : new THREE.BoxGeometry(wd, h, L + wd * 0.35);
    if (hz >= 0.01) { b.rotateX(-Math.atan2(dy, hz)); b.rotateY(Math.atan2(dx, dz)); }
    b.translate((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
    parts.add(key, b, F);
  },
  _buildChains(l, g) {
    const chains = this._chains || []; this._chains = null; l.chains = null;
    if (!chains.length) return;
    const geo = (dog) => {
      const list = [[0.09, 0.2, 0.44, -0.09, 0, 0], [0.09, 0.2, 0.44, 0.09, 0, 0], [0.24, 0.11, 0.11, 0, 0, 0.2]];
      if (dog) list.push([0.5, 0.16, 0.16, -0.3, -0.05, 0], [0.16, 0.62, 0.2, -0.3, -0.36, 0]);
      return THREE.BufferGeometryUtils.mergeBufferGeometries(list.map(([w, h, d, x, y, z]) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; }));
    };
    this.sharedGeo = this.sharedGeo || new Set();
    if (!this._links) { this._links = [geo(false), geo(true)]; for (const x of this._links) this.sharedGeo.add(x); }
    l.chains = chains.map(({ path, way }) => {
      const n = Math.max(6, Math.round(path.length / 0.5 / 6) * 6), mesh = [n - n / 6, n / 6].map((c, k) => { const im = new THREE.InstancedMesh(this._links[k], this.M.dark, c); im.frustumCulled = false; g.add(im); return im; });
      return { path, way, n, mesh };
    });
  },
  // the rocking bogies' struts become one instanced mesh on the lift (l.bogieMesh), tipped by rockTrains
  _buildBogies(l, g, FL) {
    const bogies = this._bogies, struts = this._bogieStruts;
    l.rockers = this._trains && this._trains.length ? this._trains : null;
    this._bogies = null; this._bogieStruts = null; this._trains = null;
    l.bogies = bogies && bogies.length ? bogies : null; l.bogieMesh = null;
    if (!l.bogies) return;
    l.FL = FL.clone(); l.FLi = FL.clone().invert();
    if (!this._unitBox) { this._unitBox = new THREE.BoxGeometry(1, 1, 1); this.sharedGeo = this.sharedGeo || new Set(); this.sharedGeo.add(this._unitBox); }
    const dark = this._bogieDark, none = new THREE.Matrix4().makeScale(0, 0, 0);
    const mesh = (mat, mine) => {                       // one strut per place in both meshes, so that they share their numbering
      const im = new THREE.InstancedMesh(this._unitBox, mat, struts.length);
      struts.forEach((m, i) => im.setMatrixAt(i, mine(i) ? m : none));
      im.frustumCulled = false;
      g.add(im);
      return im;
    };
    l.bogieMesh = mesh(this.M.steel, (i) => !dark.has(i)); l.bogieDark = dark.size ? mesh(this.M.dusk, (i) => dark.has(i)) : null;
    l.bogieDarkSet = dark; l.bogieStruts = struts;
  },
  // Tip each bogie by where the grips are (grips[side]: s along the line of every carrier on that rope;
  // side 0 the up rope): a grip over one wheel pushes it down and lifts its partner, one half way
  // between them leaves the pair level. The rope over the train and the carriers on it follow.
  rockTrains(l, grips) {
    if (!l.bogies) return;
    const D = Math.min(0.07, 0.03 + 0.002 * l.T.seats), Dt = Math.min(0.12, 0.045 + 0.004 * l.T.seats), changed = [false, false];   // heavier carriers tip them further
    const m = this._rmx || (this._rmx = new THREE.Matrix4()), R = this._rrx || (this._rrx = new THREE.Matrix4());
    const turn = (W, pz, py, a) => W.makeTranslation(0, py, pz).multiply(R.makeRotationX(a)).multiply(m.makeTranslation(0, -py, -pz)).premultiply(l.FL).multiply(l.FLi);
    // a point (z, y) in the line frame turned by a about (pz, py)
    const rot = (z, y, pz, py, a) => { const c = Math.cos(a), sn = Math.sin(a); return [pz + (z - pz) * c + (y - py) * sn, py + (y - py) * c - (z - pz) * sn]; };
    // the whole train first: the end a grip is on goes down, by Dt at most (the grip's weight against the
    // rope's pull on the other wheels), easing in as the grip comes onto the train and out as it leaves
    for (const tr of l.rockers || []) {
      const G = grips[tr.side];
      let f = 0;
      for (let i = 0; i < G.length; i++) {
        const x = (G[i] - tr.c) / tr.half, ax = Math.abs(x);
        if (ax < 1.4) f += clamp(x, -1, 1) * (ax < 1 ? 1 : (1.4 - ax) / 0.4);
      }
      const phi = (clamp(f, -1, 1) * Dt) / tr.half;
      tr.moved = Math.abs(phi - tr.phi) > 1e-6;
      if (!tr.moved) continue;
      tr.phi = phi; changed[tr.side] = true;
      turn(tr.W, tr.pz, tr.py, phi);
      for (const i of tr.struts) { m.multiplyMatrices(tr.W, l.bogieStruts[i]); (l.bogieDarkSet.has(i) ? l.bogieDark : l.bogieMesh).setMatrixAt(i, m); }
      l.bogieMesh.instanceMatrix.needsUpdate = true; if (l.bogieDark) l.bogieDark.instanceMatrix.needsUpdate = true;
    }
    // then each pair of wheels in it, on its own pin
    for (const b of l.bogies) {
      const G = grips[b.side], mid = (b.sa + b.sb) / 2, half = (b.sb - b.sa) / 2 || 1, tr = b.train;
      let f = 0;
      for (let i = 0; i < G.length; i++) { const x = (G[i] - mid) / half; if (x > -2 && x < 2) f -= Math.sin((Math.PI * x) / 2); }
      const th = (-2 * clamp(f, -1, 1) * D) / Math.hypot(b.cb[0] - b.ca[0], b.cb[1] - b.ca[1]);    // the first wheel (lower s) goes down by D at most (its lever: half the pair, along the rope)
      if (Math.abs(th - b.theta) < 1e-6 && !(tr && tr.moved)) continue;
      b.theta = th; changed[b.side] = true;
      // how far each wheel moves up: turned on its pin, then with the train about its hanger
      const lift = (p) => {
        let q = rot(p[0], p[1], b.pz, b.py, th);
        if (tr) q = rot(q[0], q[1], tr.pz, tr.py, tr.phi);
        return q[1] - p[1];
      };
      b.dA = lift(b.ca); b.dB = lift(b.cb);
      turn(b.W, b.pz, b.py, th);
      if (tr) b.Wc.multiplyMatrices(tr.W, b.W); else b.Wc.copy(b.W);
      for (const i of b.struts) { m.multiplyMatrices(b.Wc, l.bogieStruts[i]); (l.bogieDarkSet.has(i) ? l.bogieDark : l.bogieMesh).setMatrixAt(i, m); }
      l.bogieMesh.instanceMatrix.needsUpdate = true; if (l.bogieDark) l.bogieDark.instanceMatrix.needsUpdate = true;
    }
    for (const r of l.rockRopes || []) {
      if (!changed[r.side]) continue;
      for (const c of r.contacts) r.pts[c.i].y = r.base[c.i].y + (c.end ? c.b.dB : c.b.dA);
      this.ropeTubeSet(r.geo, r.pts);
      const la = r.line.geometry.attributes.position;
      for (const c of r.contacts) la.setY(c.i, r.pts[c.i].y);
      la.needsUpdate = true;
    }
  },
  // how far the rope on side `side` is lifted at s by the tipped bogies under it (negative: pushed down)
  ropeDip(l, side, s) {
    const C = l.dipLine && l.dipLine[side];
    if (!C || !C.length) return 0;
    let lo = 0, hi = C.length;
    while (lo < hi) { const k = (lo + hi) >> 1; if (C[k].s < s) lo = k + 1; else hi = k; }
    if (lo === 0 || lo === C.length) return 0;
    const A = C[lo - 1], B = C[lo];
    if (B.s - A.s > 3) return 0;                                  // between two trains
    const u = (s - A.s) / (B.s - A.s), dA = A.end ? A.b.dB : A.b.dA, dB = B.end ? B.b.dB : B.b.dA;
    return dA + (dB - dA) * u;
  },
  // the pendulum's real length (m, the carriers' hang) and its angular frequency
  swingW(T) { return Math.sqrt(9.81 / Math.max(1.5, T.hang || 3)); },
  // Where along each path (0 up, 1 down) a carrier's horizontal speed changes: kicks { d, k }, k the change
  // in the horizontal part of the rope's direction there (its speed changes by v k)
  buildKicks(l) {
    l.kicks = [l.upPath, l.downPath].map((path) => {
      const pts = path.pts, cum = path.cum, out = [];
      const hz = (i) => { const a = pts[i], b = pts[i + 1], L = cum[i + 1] - cum[i] || 1; return Math.hypot(b.x - a.x, b.z - a.z) / L; };
      for (let i = 1; i < pts.length - 1; i++) {
        if (cum[i + 1] - cum[i] < 1e-3 || cum[i] - cum[i - 1] < 1e-3) continue;
        const k = hz(i) - hz(i - 1);
        if (Math.abs(k) > 2e-5) out.push({ d: cum[i], k });
      }
      return out;
    });
  },
  // a carrier's swing at d along path `side`, running at v: the sum of the damped swings each kick behind
  // it started (a speed step dv sets it swinging at dv / (L w)). Positive: its bottom trails behind.
  swingAt(l, side, d, v) {
    const K = l.kicks && l.kicks[side];
    if (!K || !K.length || v <= 0) return 0;
    const w = this.swingW(l.T), L = Math.max(1.5, l.T.hang || 3), A = (SWING_EXAG * v) / (L * w), cut = 5 / (SWING_ZETA * w);
    let lo = 0, hi = K.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (K[m].d <= d) lo = m + 1; else hi = m; }
    let th = 0;
    for (let i = lo - 1; i >= 0; i--) {
      const t = (d - K[i].d) / v;
      if (t > cut) break;
      th += A * K[i].k * Math.sin(w * t) * Math.exp(-SWING_ZETA * w * t);
    }
    return clamp(th, -SWING_MAX, SWING_MAX);
  },
  // the collected wheels become instanced meshes on the lift (l.spin), turned by Game.render
  _buildSpins(l, g) {
    const spins = this._spins || []; this._spins = null;
    l.spin = null;
    if (!spins.length) return;
    if (!this.M.spin) { this.M.spin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3, envMapIntensity: 0.7 }); this.shared.add(this.M.spin); }
    const byKey = {};
    for (const sp of spins) (byKey[sp.key] = byKey[sp.key] || []).push(sp);
    l.spin = [];
    for (const [key, items] of Object.entries(byKey)) {
      const im = new THREE.InstancedMesh(this.spinGeo(key), this.M.spin, items.length);
      items.forEach((it, i) => im.setMatrixAt(i, it.base));
      im.frustumCulled = false;
      g.add(im); l.spin.push({ key, mesh: im, items });
    }
    this.liftPins([], l);
  },
  // The pinned wheel's pins lie out from its solid rim under the rope and turn with it; each tips up while a clamp
  // of one of the hangers drawn (the instances of `heads`) is by it
  liftPins(heads, only) {
    for (const l of only ? [only] : Net.lifts) for (const { key, mesh, items } of l.spin || []) {
      if (key !== 'pin') continue;
      const k = this.scale(l.T), M = new THREE.Matrix4(), P = new THREE.Matrix4(), tip = new THREE.Vector3(), c = new THREE.Vector3(), near = [];
      for (const h of heads) for (let i = 0; i < h.count; i++) { h.getMatrixAt(i, M); near.push(c.setFromMatrixPosition(M).clone().divideScalar(k)); }
      items.forEach((it, i) => {
        M.copy(it.base).multiply(P.makeRotationY(it.phi + it.sign * (it.wheel.th || 0)));
        tip.set(it.r0 + BEND_PIN, 0, 0).applyMatrix4(M);
        let d = 36; for (const p of near) d = Math.min(d, p.distanceToSquared(tip));
        M.multiply(P.makeTranslation(it.r0, -0.1, 0)).multiply(P.makeRotationZ(1.3 * clamp((1.9 - Math.sqrt(d)) / 0.8, 0, 1)));
        if (it.base.determinant() < 0) M.multiply(MIRROR);
        mesh.setMatrixAt(i, M);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  },
  // turn them: pos = how far the rope has moved. A wheel that turns by nearly the gap between two spokes from one picture to
  // the next seems to stand still or run backwards (at 1x a curve pylon's big wheel went two gaps), so none goes further than `max`.
  turnWheels(l, pos) {
    if (!l.spin) return;
    const k0 = this.scale(l.T), below = k0 !== 1 && this.below(l);
    pos /= k0;
    // the chains and tyres were built from ways in units: their timetable is that of the same way in metres
    const real = (w) => (k0 === 1 ? w : this.ways(l).list.concat(below ? this.ways(below).list : []).find((x) => x.from === w.from && x.to === w.to && x.top === w.top && x.up === w.up) || w);
    const R = this._rx || (this._rx = new THREE.Matrix4()), M = this._mx || (this._mx = new THREE.Matrix4());
    const e = this.eye, near = !e || Math.min(Math.hypot(e.x - l.a.x, e.y - l.a.y, e.z - l.a.z), Math.hypot(e.x - l.b.x, e.y - l.b.y, e.z - l.b.z)) < 900;   // the stations' tyres and chains are only seen close up
    for (const c of l.chains || []) {
      for (const m of c.mesh) m.visible = near;
      if (!near) continue;
      const p = this.pace(real(c.way)), step = c.path.length / c.n, off = mod(pos * (p.vs / p.v), c.path.length), n = [0, 0], A = this._ca || (this._ca = {});
      for (let k = 0; k < c.n; k++) {
        c.path.at(mod(off + k * step, c.path.length), A);
        const d = k % 6 ? 0 : 1; M.makeRotationY(Math.atan2(A.dx, A.dz)).setPosition(A.x, A.y, A.z); c.mesh[d].setMatrixAt(n[d]++, M);
      }
      for (const m of c.mesh) m.instanceMatrix.needsUpdate = true;
    }
    for (const sp of l.spin) {
      if (sp.key === 'pin') continue;                                                        // (liftPins)
      if (sp.key === 'tyre') { sp.mesh.visible = near; if (!near) continue; }
      let n = 0, w = null, p = null;
      const max = (0.3 * 2 * Math.PI) / SPOKES[sp.key];
      for (const it of sp.items) {
        if (it.R < 1) {                                                                       // a sheave is less than a pixel from 500 m
          let o = it.base.elements; if (it.bogie) o = M.multiplyMatrices(it.bogie.Wc, it.base).elements;
          if (e && (o[12] * k0 - e.x) ** 2 + (o[13] * k0 - e.y) ** 2 + (o[14] * k0 - e.z) ** 2 > 250000) continue;      // (they stand in the lift's own units)
        }
        let turn = pos;
        if (it.way) {                                                                         // a tyre turns just as fast as the carriers go where it is
          if (it.way !== w) p = this.pace(real((w = it.way)));
          turn = ((it.of.dist / k0) * Math.sqrt(Math.max(p.vs * p.vs, p.v * p.v - 2 * p.a * it.end * k0))) / p.v;
        }
        const at = turn / it.R; it.th = (it.th || 0) + clamp(at - (it.at == null ? at : it.at), -max, max); it.at = at;
        R.makeRotationX(it.sign * it.th); M.multiplyMatrices(it.base, R);
        if (it.tag && l._loads) M.elements[13] -= this.sheaveDip(l, it.tag.side, it.tag.s);   // a sprung sheave gives under the load
        if (it.bogie) M.premultiply(it.bogie.Wc);                                             // tipped with its bogie (and train)
        sp.mesh.setMatrixAt(n++, M);
      }
      sp.mesh.count = n; sp.mesh.instanceMatrix.needsUpdate = n > 0;
    }
  },

  // A spoked wheel at c (frame F): axis 'x' turns in the line's vertical plane, 'y' lies flat.
  _spokedWheel(parts, F, c, R, axis, rimT = Math.max(0.06, R * 0.1), sign = null) {
    if (sign != null && this._spin('spoked', F, c, R, axis, sign)) return;
    const [x, y, z] = c, rim = new THREE.TorusGeometry(R, rimT, 6, Math.max(28, Math.round(R * 14)));
    if (axis === 'x') rim.rotateY(Math.PI / 2); else rim.rotateX(Math.PI / 2);
    rim.translate(x, y, z); parts.add('rubber', rim, F);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, u = Math.cos(a) * R * 0.93, v = Math.sin(a) * R * 0.93;
      this._strut(parts, 'steel', F, c, axis === 'x' ? [x, y + v, z + u] : [x + u, y, z + v], Math.max(0.05, R * 0.07));
    }
    const hub = new THREE.CylinderGeometry(R * 0.17, R * 0.17, Math.max(0.3, R * 0.45), 10);
    if (axis === 'x') hub.rotateZ(Math.PI / 2);
    hub.translate(x, y, z); parts.add('dark', hub, F);
  },

  // Poma line pylon, after photos and how they work, in frame F at the foot (x across: the uphill rope
  // at -g, the return rope at +g; a dual Poma's uphill ropes at ±g, its return ropes outside; z along
  // the line). Standard: a bracket out to every rope, the return ropes POMA_RISE higher. Terrain pylon
  // (dip): shorter, brackets to the uphill ropes only (the return rope spans past it).
  pomaLinePylon(parts, l, P, i, rotY) {
    const T = l.T, p = P.prof[i], g = T.gauge, s = p.s;
    const x = l.a.x + P.ux * s, z = l.a.z + P.uz * s, gy = P.ground(s);
    const F = new THREE.Matrix4().makeRotationY(rotY).premultiply(new THREE.Matrix4().makeTranslation(x, gy, z));
    const dp = P.dprof.find((q) => Math.abs(q.s - s) < 0.01), yU = p.y - gy, yD = dp ? dp.y - gy : this.pomaReturnY(P, s) - gy;
    const ups = T.dual ? [-g, g] : [-g], rets = T.dual ? [-(g + T.ropes[1]), g + T.ropes[1]] : [g], R2 = POMA_WHEEL.R * 2;
    this._pomaMast(parts, F, (p.dip ? yU : Math.max(yU, yD)) + R2 + 1.6, p.dip);
    // the wheels in this pylon's frame: z along the line from the foot, y up from the ground
    const local = (q, mode) => this.pomaWheels(q, mode).map((w) => ({ z: w.s - s, y: w.y - gy }));
    const d = dp || { s, y: yD + gy }, k = Math.tan(p.th || 0), kd = Math.tan(d.th || 0);          // (the ropes' slopes)
    if (T.dual) return this._pomaDualPylon(parts, F, ups, rets, yU, yD, local(p), p.dip ? null : local(d, 'support'), k, kd);
    for (const rx of ups) this._pomaBracket(parts, F, rx, yU, local(p), true, 1, k);
    if (!p.dip) for (const rx of rets) this._pomaBracket(parts, F, rx, yD, local(d), !T.dual, -1, kd);   // a dual's outer brackets reach over the inner ones
  },
  // Dual Poma pylon, after a photo, in frame F (x across, y up from the foot, z along the line): a round
  // mast, thick at the bottom and stepping in two thirds of the way up, with a ladder, a conduit and a
  // box; on top a long box beam on two Y struts. Over each uphill rope (ups, either side of the mast) a
  // post down from the beam to a rocker with two big wheels (wU); over each return rope at the beam
  // ends (rets) a post to one big wheel carrying it (wD). A terrain pylon (wD null): a short beam over
  // the uphill ropes only, one hold-down wheel each.
  _pomaDualPylon(parts, F, ups, rets, yU, yD, wU, wD, kU, kD) {
    const R = POMA_WHEEL.R, all = (wD ? [...wU, ...wD] : wU).filter((w) => Math.abs(w.z) < 1.5);           // (the beam only has to clear the middle ones)
    const yB = Math.max(...all.map((w) => w.y)) + R + 1.0, xr = Math.max(...(wD ? rets : ups).map(Math.abs)) + 0.9;
    const rb = 0.42, rt = 0.3, y1 = yB * 0.62, y2 = yB * 0.7;
    this._box(parts, 'concrete', F, 2.2, 1.6, 2.2, 0, -0.65, 0);
    this._cyl(parts, 'galv', F, rb, rb + 0.05, y1 + 0.4, 0, -0.4, 0, 16);                     // thick lower part
    this._cyl(parts, 'galv', F, rt, rb, y2 - y1, 0, y1, 0, 16);                               // conical step
    this._cyl(parts, 'galv', F, rt, rt, yB - y2, 0, y2, 0, 16);
    this._box(parts, 'galv', F, xr * 2, 0.55, 0.45, 0, yB + 0.27, 0);                         // the beam
    for (const sx of [-1, 1]) this._strut(parts, 'galv', F, [sx * rt, yB - 3.0, 0], [sx * 2.7, yB, 0], 0.3);   // the Y
    // ladder up one side, a conduit up the other, a box
    for (const dz of [-0.22, 0.22]) this._box(parts, 'galv', F, 0.06, yB - 1.2, 0.06, -(rb + 0.3), yB / 2 + 0.4, dz);
    for (let y = 1.2; y < yB - 0.3; y += 0.4) this._box(parts, 'galv', F, 0.05, 0.05, 0.5, -(rb + 0.3), y, 0);
    this._tube(parts, 'galv', F, [rb + 0.12, 0.3, 0.1], [rt + 0.12, yB - 0.4, 0.1], 0.07);
    this._box(parts, 'galv', F, 0.3, 0.9, 0.5, rb + 0.2, y1 * 0.8, -0.2);
    this._box(parts, 'edge', F, 0.7, 0.85, 0.06, 0, yB - 1.6, -(rt + 0.05));                 // number plate
    this._cyl(parts, 'pad', F, rb + 0.3, rb + 0.3, 2.4, 0, 0, 0, 16);
    const hang = (rx, wheels, ry, dir, k) => {               // post from the beam beside the rope down to its wheel(s)
      const px = rx - dir * 0.5;                          // the side the platters' arms don't pass
      const mid = wheels.reduce((m, w) => ({ y: m.y + w.y / wheels.length, z: m.z + w.z / wheels.length }), { y: 0, z: 0 });
      this._box(parts, 'galv', F, 0.28, yB - mid.y, 0.28, px, (yB + mid.y) / 2, mid.z);
      this._pomaRockers(parts, F, px, wheels, 0.16);
      for (const w of wheels) {
        this._spokedWheel(parts, F, [rx, w.y, w.z], R, 'x', undefined, dir * (w.y > ry ? -1 : 1));
        this._strut(parts, 'dark', F, [rx, w.y, w.z], [px, w.y, w.z], 0.12);
      }
      // guard frame beside the wheels
      const z0 = Math.min(...wheels.map((w) => w.z)) - R - 0.35, z1 = Math.max(...wheels.map((w) => w.z)) + R + 0.35;
      const long = wheels.length > 2 ? k : 0, up = (z) => long * (z - mid.z), yl = Math.min(...wheels.map((w) => w.y - up(w.z))) - R - 0.35;      // (along a row of them it follows the rope)
      for (const zz of [z0, z1]) this._tube(parts, 'galv', F, [px, yl + up(zz), zz], [px, mid.y + 0.3 + up(zz), zz], 0.05);
      this._tube(parts, 'galv', F, [px, yl + up(z0), z0], [px, yl + up(z1), z1], 0.05);
    };
    for (const rx of ups) hang(rx, wU, yU, 1, kU);        // both uphill lines run along +z
    if (wD) for (const rx of rets) hang(rx, wD, yD, -1, kD);
  },
  // at x beside a rope: two wheels on each rocker, and from one rocker to the next a balancer beam
  _pomaRockers(parts, F, x, wheels, w) {
    const at = (q) => [x, q.y, q.z], pins = [];
    for (let i = 0; i < wheels.length; i += 2) { const a = wheels[i], b = wheels[i + 1]; if (b) this._strut(parts, 'galv', F, at(a), at(b), w); pins.push(b ? { y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } : a); }
    for (let i = 1; i < pins.length; i++) this._strut(parts, 'galv', F, at(pins[i - 1]), at(pins[i]), w * 1.4);
  },
  // round galvanised mast with bands, a cap, a yellow number plate, a ladder and blue padding at the bottom
  _pomaMast(parts, F, top, short) {
    const slim = this._pomaStyle === 'tatra' ? 0.7 : 1, rb = (short ? 0.32 : 0.4) * slim, rt = (short ? 0.26 : 0.32) * slim, r = (y) => rb + (rt - rb) * (y / top);
    this._box(parts, 'concrete', F, 2, 1.6, 2, 0, -0.65, 0);
    this._cyl(parts, 'galv', F, rt, rb, top + 0.4, 0, -0.4, 0, 16);
    for (let y = 3; y < top - 1; y += 2.6) this._cyl(parts, 'galv', F, r(y) + 0.04, r(y) + 0.04, 0.12, 0, y, 0, 16);
    this._cyl(parts, 'galv', F, rt * 0.7, rt + 0.03, 0.22, 0, top, 0, 16);
    this._box(parts, 'edge', F, 0.7, 0.85, 0.06, 0, top - 0.9, -(rt + 0.05));
    this._cyl(parts, 'pad', F, rb + 0.3, rb + 0.3, 2.4, 0, 0, 0, 16);
    const lz = r(top / 2) + 0.3;
    for (const dx of [-0.22, 0.22]) this._box(parts, 'galv', F, 0.06, top - 2.6, 0.06, dx, (top + 2.6) / 2 - 0.3, lz);
    for (let y = 2.8; y < top - 0.4; y += 0.38) this._box(parts, 'galv', F, 0.44, 0.05, 0.05, 0, y, lz);
  },
  // Bracket from the mast out to the rope at (rx, ry), like the sketch: a top beam, a diagonal under it
  // and a vertical, then a post down outboard of the rope to the wheels (`wheels`, from pomaWheels, in
  // this frame): on a standard pylon two big spoked wheels on a rocker along the rope, the rope over the
  // lower and under the upper; on a terrain pylon one wheel holding it down. Hooked rope catchers
  // before and after, and (platform) a grated platform with a railing.
  _pomaBracket(parts, F, rx, ry, wheels, platform, dir = 1, k = 0) {
    const sx = Math.sign(rx) || 1, R = POMA_WHEEL.R, px = rx + sx * 0.55;
    const yT = Math.max(...wheels.filter((w) => Math.abs(w.z) < 1.5).map((w) => w.y)) + R + 0.7, tip = rx + sx * 0.8;
    this._strut(parts, 'galv', F, [sx * 0.25, yT, 0], [tip, yT, 0], 0.24);
    this._strut(parts, 'galv', F, [sx * 0.25, yT - 2.4, 0], [tip, yT - 0.1, 0], 0.17);
    this._strut(parts, 'galv', F, [rx * 0.45, yT, 0], [rx * 0.45, yT - 2.4 + (2.3 * 0.45 * Math.abs(rx)) / Math.abs(tip), 0], 0.1);
    const mid = wheels.reduce((m, w) => ({ y: m.y + w.y / wheels.length, z: m.z + w.z / wheels.length }), { y: 0, z: 0 });
    this._strut(parts, 'galv', F, [px, yT, 0], [px, mid.y, mid.z], 0.15);                           // post down to the wheels
    this._pomaRockers(parts, F, px, wheels, 0.14);
    for (const w of wheels) {
      this._spokedWheel(parts, F, [rx, w.y, w.z], R, 'x', undefined, dir * (w.y > ry ? -1 : 1));
      this._strut(parts, 'dark', F, [rx, w.y, w.z], [px, w.y, w.z], 0.12);                          // axle
    }
    const zc = wheels.length > 1 ? (wheels[wheels.length - 1].z - wheels[0].z) / 2 + R + 0.5 : R + 0.9;
    for (const zz of [mid.z - zc, mid.z + zc]) {                                                   // rope catchers
      const y = ry + k * zz, xo = rx + sx * 0.35, pts = [[xo, y + 0.25], [xo, y - 0.65], [rx + sx * 0.14, y - 0.65]];   // open on the side the arms pass
      for (let i = 0; i < 2; i++) this._tube(parts, 'galv', F, [pts[i][0], pts[i][1], zz], [pts[i + 1][0], pts[i + 1][1], zz], 0.05);
      this._strut(parts, 'galv', F, [px, y + 0.25, zz], [rx + sx * 0.35, y + 0.25, zz], 0.06);
      this._strut(parts, 'galv', F, [px, y + 0.25, zz], [px, ry + k * mid.z + 0.25, mid.z], 0.06);
    }
    if (!platform) return;
    const xa = sx * 0.55, xb = rx - sx * 0.7, yp = ry - R - 1.1, w = Math.abs(xb - xa);
    if (w < 0.6) return;
    this._box(parts, 'grate', F, w, 0.08, 1.7, (xa + xb) / 2, yp, 0);
    for (const xx of [xa, xb]) for (const zz of [-0.85, 0.85]) this._strut(parts, 'galv', F, [xx, yp, zz], [xx, yp + 1.05, zz], 0.06);
    for (const zz of [-0.85, 0.85]) this._strut(parts, 'galv', F, [xa, yp + 1.05, zz], [xb, yp + 1.05, zz], 0.06);
    this._strut(parts, 'galv', F, [xb, yp + 1.05, -0.85], [xb, yp + 1.05, 0.85], 0.06);
    this._strut(parts, 'galv', F, [xb, yp, 0], [xb, yT, 0], 0.1);
  },

  // ---- Curve pylons, where a bent Poma line turns without a station ----
  // Each rope runs round a big flat wheel on the inside of the turn, tilted with the slope, so that it touches both
  // sections' ropes. This is the bend at node n, in a frame F at its foot: x across (the uphill rope on -x), y up, z along
  // the middle of the two directions (b). in: the side of x the turn's inside is on; s, c: sine and cosine of half the turn;
  // m: the wheels' slope along z; up, ret: for each rope where the two sections' ropes would cross (x), its wheel (w), its height.
  bendOf(n) {
    const up = this.bendAt(n), low = up && this.partnerBelow(up);
    if (!low) return null;
    const dir = (p, q) => { const L = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: (q.x - p.x) / L, z: (q.z - p.z) / L, m: (q.y - p.y) / L }; };
    const d1 = dir(low.a, n), d2 = dir(n, up.b), L = Math.hypot(d1.x + d2.x, d1.z + d2.z), b = { x: (d1.x + d2.x) / L, z: (d1.z + d2.z) / L };
    const { swap } = this.sidesOf(up), sn = d2.x * b.z - d2.z * b.x, side = (sn < 0) !== swap ? -1 : 1, c = L / 2, s = Math.max(0.002, Math.abs(sn)), g = up.T.gauge / c, bar = up.T.model === 'tbar' ? this.bendsOf(up.T)[this.bendStyle(up)] : null;
    // x: where the straight ropes would meet, x0: the rope itself in the middle of the turn, w: the middle of its wheel
    // The whirl's wheels lie flat, the far (lower-section) one of the upper two a little higher: the down rope passes over
    // the other one on its way to it, and the bars hanging from it must clear that wheel. Higher where the slope above is steep
    let wheels = bar;
    if (bar?.mid) {
      const at = (d) => Terrain.height(n.x + d2.x * d, n.z + d2.z * d), mid = Math.max(bar.mid, 4.5 + 12 * Math.max(...[25, 50, 80].map((d) => (at(d) - at(0)) / d)));
      wheels = { ...bar, mid, high: mid + bar.high - bar.mid };
    }
    // the small-wheel pylon leans with the ground beside it (75 units = 30 m each way), so the ropes bend no more than they must
    const lean = bar?.rows && (Terrain.height(n.x + d2.x * 75, n.z + d2.z * 75) - Terrain.height(n.x - d1.x * 75, n.z - d1.z * 75)) / 150;
    const rope = (x, y, ret) => {
      const near = x * side < 0, { R, half = 0 } = bar ? (bar.rows ? (near && bar.rows.bank ? { R: bar.rows.bank / Math.asin(s), half: bar.rows.gap } : { R: bar.rows.inner / (2 * Math.asin(s)) }) : { R: ret ? bar.R : bar.up }) : { ...POMA_BEND, ...BENDS[this.bendStyle(up)].rope?.(ret) }, x0 = x + side * ((s / c) * (half + R * s) - R * (1 - c));
      if (bar?.z && ret) { const w = (up.T.gauge - R) / c - side * bar.z * (s / c); return { x, x0: w - R, w, y: up.T.towerH + y, R, near }; }       // the whirl's two wheels
      return { x, x0, w: x0 + side * R, y: up.T.towerH + y, R, half, near };
    };
    return { F: yawFrame(Math.atan2(b.x, b.z), swap).setPosition(n.x, n.y, n.z), b, swap, in: side, s, c, R: POMA_BEND.R, m: bar?.mid ? 0 : bar?.rows ? lean : (d1.m + d2.m) / 2, bar: wheels,
      up: rope(-g, 0, false), ret: rope(g, bar ? 0 : POMA_RISE, true) };
  },
  // How the rope at lateral offset off leaves the bend at one end of its section (e = 1: the section above the bend, -1: the
  // one below): pts, round the big wheel from its middle to where the rope leaves it (at s, y), then over or under a small
  // upright wheel (w, as from pomaWheels) that takes up the change of slope. The far rope, on the inside of the turn, has that
  // one above the bend and the near rope below it, as in the photos; the other two are only there where the slope changes a lot.
  bendRope(P, a, off, ret, e) {
    if (!P.poma) return this._barRope(P, a, off, e);
    const q = e > 0 ? P.bendA : P.bendB, r = ret ? q.ret : q.up, { R, c, s } = q, h = Math.asin(s), v = new THREE.Vector3(), pts = [];
    const at = (x, z) => { v.set(x, r.y + q.m * z, e * z).applyMatrix4(q.F); return { x: v.x, y: v.y + (e - 1) * q.m * z, z: v.z }; };
    if (r.half) pts.push(at(r.x0, 0));
    for (let k = 0; k <= 4; k++) pts.push(at(r.w - q.in * R * Math.cos((h * k) / 4), r.half + R * Math.sin((h * k) / 4)));
    const sOf = (p) => (p.x - a.x) * P.ux + (p.z - a.z) * P.uz, T = pts[pts.length - 1], G = at(r.w - q.in * (R * c - s * POMA_BEND.guide), r.half + R * s + c * POMA_BEND.guide), sG = sOf(G);
    const list = ret ? P.dprof : P.prof, next = e > 0 ? list[1] : list[list.length - 2], span = Math.abs(next.s - sG) || 1;
    const mi = q.m * c, mo = (next.y - G.y) / (next.s - sG || 1) - e * 4 * sagOf(P.sag, span), hold = e * (mi - mo) < 0;
    const far = r.x * q.in > 0, guide = span > 3 && ((far ? e > 0 : e < 0) || Math.abs(mi - mo) > 0.08);
    const on = (slope) => Math.atan(slope) + (hold ? -Math.PI / 2 : Math.PI / 2);                 // where on that wheel's rim a rope of that slope touches it
    return { pts, s: sOf(T), y: T.y, hold, yG: G.y, w: guide ? Object.assign(this.pomaWheels({ s: sG, y: G.y, th: Math.atan((mi + mo) / 2) }, hold ? 'hold' : 'support')[0],
      { a0: on(e > 0 ? mi : mo), a1: on(e > 0 ? mo : mi) }) : null };
  },
  // Where a T-bar's rope runs at a bend, from the middle to where it leaves. The riders' one goes round its wheel. The return
  // one starts half way along the straight between its two wheels, eased from one height to the other, and goes round the
  // wheel on this section's side: the top one for the section above the bend, the lower one for the one below
  // (up: how the small wheels also curve it up or down, a two-rope T-bar's)
  _barPath(q, off, e, up = 0) {
    const r = off < 0 ? q.ret : q.up, { R } = r, h = Math.asin(q.s), S = q.bar, v = new THREE.Vector3();
    const world = (x, y, z) => { v.set(x, y, z).applyMatrix4(q.F); return { x: v.x, y: v.y, z: v.z }; }, steps = (A, k) => Array.from({ length: k + 1 }, (_, i) => (A * i) / k);
    if (off > 0 || !S.z) return [...(r.half ? [world(r.x0, r.y, 0)] : []), ...steps(h, Math.max(4, Math.ceil((R * h) / 0.4))).map((f) => { const z = e * ((r.half || 0) + R * Math.sin(f)); return world(r.x0 + q.in * R * (1 - Math.cos(f)), r.y + q.m * z + up * z * z, z); })];
    return [
      ...steps(S.z, 24).map((d) => { const v = d / S.z, ease = v < 0.6 ? v / 0.8 : 1 - (1 - v) ** 2 / 0.64;      // (straight between, over its rollers, then flat into the wheel)
        return world(r.x0, r.y + (S.high + S.mid) / 2 + ((e * (S.high - S.mid)) / 2) * ease - q.m * e * d, -e * d); }),
      ...steps(Math.PI - q.in * h, 52).slice(1).map((f) => { const z = -e * (S.z + R * Math.sin(f)); return world(r.w - R * Math.cos(f), r.y + (e > 0 ? S.high : S.mid) + q.m * z, z); }),
    ];
  },
  // Where the return rope leaves a whirl far above the riders' one, the pylons need their own sheaves for it: trains shaped
  // for a line that ends where the sheaves behind its wheel let it go
  whirlTrains(T, P, a) {
    if (!P.bendA?.bar?.z && !P.bendB?.bar?.z) return null;
    let rtrains = null;
    for (let k = 0; k < 3; k++) {                        // (the wheel's rope aims at the first of those sheaves, which are shaped for where it lets go: again until they agree)
      const prof = P.prof.slice(), Q = { ...P, rtrains };
      for (const [q, i, e] of [[P.bendA, 0, 1], [P.bendB, prof.length - 1, -1]]) if (q?.bar) {
        const w = this._barRope(Q, a, -T.gauge, e), s = w.t ? (e > 0 ? w.t.s1 : w.t.s0) : w.s;
        prof[i] = { ...prof[i], s, y: w.t ? w.t.yAt(s) : w.y };
        const k = i + e;
        if (k > 0 && k < prof.length - 1) prof[k] = { ...prof[k], tangent: true };
      }
      rtrains = this.trains(T, { ...P, prof });
    }
    return rtrains;
  },
  // The same as bendRope for a T-bar. Behind a wheel a train of upright sheaves (t, like those of trains()) takes up the change of slope
  _barRope(P, a, off, e) {
    const q = e > 0 ? P.bendA : P.bendB, r = off < 0 ? q.ret : q.up, list = P.prof, next = e > 0 ? list[1] : list[list.length - 2], tr = (off < 0 && P.rtrains) || P.trains || [], near = e > 0 ? tr[0] : tr[tr.length - 1];
    const pts = this._barPath(q, off, e), T0 = pts[pts.length - 1], sT = (T0.x - a.x) * P.ux + (T0.z - a.z) * P.uz, yT = T0.y, mi = q.m * q.c, out = { pts, s: sT, y: yT, m: mi, t: null };
    const aim = near ? (e > 0 ? near.s0 : near.s1) : next.s, aimY = near ? near.yAt(aim) : next.y;                  // where the rope goes on to: the next pylon's first sheave
    const leave = (s, y) => { const span = e * Math.max(4, e * (aim - s)); return (aimY - y) / span - e * 4 * sagOf(P.sag, span); };      // the slope a rope hung from there to it starts with
    if (q.bar.bank) {                                  // its banks take it from the curve's slope to the one it goes on with
      const c = r.R * q.s; let up = 0;
      for (let i = 0; i < 6; i++) up = (leave(sT, yT + up * c * c) / q.c - q.m) / (2 * e * c);      // (q.c: leave() counts along the section, the curve along its middle)
      return { ...out, pts: this._barPath(q, off, e, up), y: yT + up * c * c, rise: up };
    }
    if (q.bar.rows) return out;                        // only curving wheels here: none for the slope
    // The guide wheels stand just past the wheel, after a short flat lead (but the down rope below the bend stays level past
    // the other wheel where it would rise into it)
    let s0 = sT + (q.bar.z ? 2 * e : e);
    if (off < 0 && q.bar.z) {
      const slope = leave(sT, yT), past = q.bar.z + q.bar.R + 1;
      if (e > 0 ? slope < 0 : slope < -0.05) s0 = e > 0 ? Math.max(s0, past) : Math.min(s0, P.hl - past);
    }
    // a train of them from s0 (height y0, slope mi) that turns the rope to the slope it goes on with, at least `min`; 4 degrees a wheel
    const train = (s0, y0, mi) => {
      const room = e * ((near ? (e > 0 ? near.s0 : near.s1) : next.s) - s0) - 4;
      let N = 0, L = 0, mo = mi;
      for (let i = 0; i < 6; i++) {
        N = Math.min(clamp(2 * Math.ceil((Math.abs(Math.atan(mi) - Math.atan(mo)) * 57.3) / (q.bar.split ? 12 : 8)), 4, 14), 2 * Math.floor((room / 1.5 + 1) / 2)); if (N < 2) return null;
        L = (N - 1) * 1.5; mo = leave(s0 + e * L, y0 + e * ((mi + mo) / 2) * L);
      }
      const lo = Math.min(s0, s0 + e * L), far = (s) => e * (s - s0);
      return { n: N, r: q.bar.split ? 0.45 : 0.6, Lt: L, s: lo + L / 2, s0: lo, s1: lo + L, wheelS: Array.from({ length: N }, (_, i) => lo + i * 1.5), mode: e * (mi - mo) < (off > 0 ? 0 : -0.06) ? 'hold' : 'support', wheel: q.bar.z || q.bar.split ? 'sheave' : 'disc', side: off > 0 ? -1 : 1,      // (the return rope is light: only a real pull upwards needs wheels over it)
        yAt: (s) => y0 + e * (mi * far(s) + ((mo - mi) * far(s) ** 2) / (2 * L)), slopeAt: (s) => mi + ((mo - mi) * far(s)) / L };
    };
    out.t = train(s0, yT + mi * (s0 - sT), mi);
    return out;
  },
  // One side's ropes of a two-rope T-bar (sgn: 1 uphill, -1 return). j = 1, -1: the rope to the right or the left of the pair's
  // middle, seen uphill; 0: where its clamps run. Side by side over the line's wheels, the pair turns on edge before a curve
  // pylon; the clamps hang from a hinge TWIN under the ropes there, and so outside them in the curve. roll: how far it is turned
  twinLine(P, a, sgn, j, gauge = LIFT_TYPES.tbar2.gauge) {
    const off = sgn * gauge, line = this.ropeLine(P, a, sgn, gauge), sOf = (p) => (p.x - a.x) * P.ux + (p.z - a.z) * P.uz, tr = P.trains;
    const ends = [[P.bendA, 1, tr[0]?.s0 ?? P.hl / 2], [P.bendB, -1, tr[tr.length - 1]?.s1 ?? P.hl / 2]].filter((x) => x[0]).map(([q, e, next]) => {
      const { s } = this.bendRope(P, a, off, off < 0, e), L = clamp(e * (next - s) - 0.5, 2, 12);
      return { s, e, L, at: (v) => -q.in * TWIN_ROLL * (1 - smooth(clamp((e * (v - s)) / L, 0, 1))) };
    });
    const pts = line.flatMap((p, i) => {                    // (closer together where it turns)
      const o = line[i + 1], s = sOf(p), n = o && ends.some(({ s: s0, e, L }) => e * (sOf(o) - s0) > -1 && e * (s - s0) < L + 15) ? Math.ceil(Math.hypot(o.x - p.x, o.z - p.z)) || 1 : 1;
      return Array.from({ length: n }, (_, k) => (k ? { x: p.x + ((o.x - p.x) * k) / n, y: p.y + ((o.y - p.y) * k) / n, z: p.z + ((o.z - p.z) * k) / n } : p));
    });
    return pts.map((p, i) => {
      const q = (!i && P.bendA) || (i === pts.length - 1 && P.bendB), A = pts[Math.max(0, i - 1)], B = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(B.x - A.x, B.z - A.z) || 1;
      const hx = q ? q.b.x : (B.x - A.x) / L, hz = q ? q.b.z : (B.z - A.z) / L, roll = ends.reduce((r, e) => r + e.at(sOf(p)), 0), c = Math.cos(roll), s = Math.sin(roll);
      const side = TWIN * (j ? j * c : -s);                                  // (to the right, which is -hz, hx)
      return { x: p.x - hz * side, y: p.y + TWIN * (j ? -j * s : 1 - c), z: p.z + hx * side, roll };
    });
  },
  // the middle of the turn, where the two sections of a rope meet (off: its lateral offset)
  bendMid(q, off) { const p = new THREE.Vector3((off > 0 ? q.up : q.ret).x0, 0, 0).applyMatrix4(q.F); return { x: p.x, z: p.z }; },
  ONE_WAY: 'A T-bar with normal clamps can bend only one way. To bend both ways, choose “Baco curve (Bachmann)” (or, up to 15°, “Tilted rollers (banana curve)”) under Curve pylon first',
  swapNote: (swap) => `The cables swap: skiers will ride up on the ${swap ? 'left' : 'right'}, so the whole track may need grading again`,
  // Which way each bend of the line through these points turns: 1 to the right, -1 to the left
  bendWays(pts) {
    const out = [];
    for (let i = 1; i + 1 < pts.length; i++) {
      const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]], x = q.x - p.x, z = q.z - p.z, u = r.x - q.x, v = r.z - q.z;
      const sine = (x * v - z * u) / (Math.hypot(x, z) * Math.hypot(u, v) || 1);
      if (Math.abs(sine) > 0.02) out.push(Math.sign(sine));
    }
    return out;
  },
  // A T-bar with normal clamps can bend only one way. Where it bends right its cables are swapped: the riders go up on
  // the left, and the whole line is the mirror image of a left-bending one. The pinned wheel of the Baco curve
  // lets it bend both ways. ways: as bendWays gives them
  sides(T, ways, style) {
    if (T.model !== 'tbar' || (this.bendsOf(T)[style] || Object.values(this.bendsOf(T))[0]).either) return { swap: false, mixed: false };
    const right = ways.includes(1), left = ways.includes(-1);
    return { swap: right && !left, mixed: right && left };
  },
  // Sections that are only planned don't move a running lift's cables: what is built decides, until they are built too
  sidesOf(l) {
    if (l.T.model !== 'tbar' || !l.line) return { swap: false, mixed: false };
    const line = Net.lineOf(l), built = line.filter((x) => !x.planned), secs = built.length ? built : line;
    return this.sides(l.T, this.bendWays([secs[0].a, ...secs.map((x) => x.b)]), this.bendStyle(l));
  },
  bendsOf(T) { return T.twin ? TWIN_BENDS : T.model === 'tbar' ? BAR_BENDS : BENDS; },
  isSplit(l) { return l.T.model === 'tbar' && !!this.bendsOf(l.T)[this.bendStyle(l)].split; },
  // how far one curve pylon of a style may turn the line, and the sharpest turn of the line through these points (degrees)
  maxBend(T, style) { return (T.model === 'tbar' && this.bendsOf(T)[style]?.maxBend) || T.maxBend; },
  sharpest(pts) {
    let most = 0;
    for (let i = 1; i + 1 < pts.length; i++) {
      const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]], x = q.x - p.x, z = q.z - p.z, u = r.x - q.x, v = r.z - q.z;
      most = Math.max(most, Math.abs(Math.atan2(x * v - z * u, x * u + z * v)) * 180 / Math.PI);
    }
    return most;
  },
  bendStyle(l) { const B = this.bendsOf(l.T); return Object.hasOwn(B, l.opt.bend || '') ? l.opt.bend : Object.keys(B)[0]; },
  // a split lift's way down has its own strip through the trees
  clearDown(l) { if (l.retLine) Terrain.clearTrees(l.retLine, (l.T.gauge + 4) * this.scale(l.T)); },
  // false: not enough money for the way down the style needs
  setBend(l, style) {
    const line = Net.lineOf(l), was = line[0].opt.bend, money = Game.money;
    const set = (k) => { for (const x of line) x.opt.bend = k; for (const x of line) Net.rebuildLift(x); };
    set(style);                                              // (rebuilding pays for a way down, see Net.settleDown)
    if (Game.money < Math.min(0, money)) { set(was); return false; }
    return true;
  },
  // The small upright wheel of section l's rope sgn (1 uphill, -1 return) at its end e, in a guard frame, held from outside the
  // rope (the poles' arms pass on the other side) by a beam from the crossbar over the big wheel.
  bendGuide(parts, l, P, a, sgn, e, rotY) {
    if (l.T.twin) { if (sgn > 0) this.bendPylon(parts, l, e > 0 ? l.a : l.b, e); return; }
    if (!P.poma) { if (sgn > 0) (P.bendA || P.bendB).bar.z ? this._barGuide(parts, l, P, a, e, rotY) : this._pairGuide(parts, l, P, a, e, rotY); return; }                  // (both ropes at once)
    const T = l.T, off = sgn * T.gauge, { w, hold, yG } = this.bendRope(P, a, off, sgn < 0, e), q = e > 0 ? P.bendA : P.bendB, r = sgn > 0 ? q.up : q.ret;
    if (!w) return;
    const key = BENDS[this.bendStyle(l)].key, R = POMA_WHEEL.R, px = -sgn * 0.8, yT = hold ? w.y : yG + POMA_BEND.arm, v = new THREE.Vector3(), I = new THREE.Matrix4();
    const G = new THREE.Matrix4().makeRotationY(rotY).setPosition(a.x + P.ux * w.s + P.px * off, 0, a.z + P.uz * w.s + P.pz * off), to = (M, x, y, z) => v.set(x, y, z).applyMatrix4(M).toArray();
    this._bar(parts, key, I, to(q.F, r.x - sgn * 0.5, r.y + q.m * e * r.half + POMA_BEND.arm, e * r.half), to(G, px, yT, 0), 0.2, 0.16);
    this._bar(parts, key, G, [px, yT + 0.1, 0], [px, w.y - 0.15, 0], 0.14, 0.2);
    this._spokedWheel(parts, G, [0, w.y, 0], R, 'x', undefined, hold ? -sgn : sgn);
    this._strut(parts, 'dark', G, [0, w.y, 0], [px, w.y, 0], 0.14);
    const y0 = w.y - (hold ? 0.3 : R + 0.3), y1 = w.y + (hold ? R + 0.3 : 0.3), yo = hold ? y1 : y0, yi = hold ? y0 : y1;
    for (const z of [-1, 1]) { this._tube(parts, key, G, [px, yi, z * (R + 0.35)], [px, yo, z * R * 0.6], 0.045); this._tube(parts, key, G, [px, yi, z * (R + 0.35)], [px, w.y, 0], 0.045); }
    this._tube(parts, key, G, [px, yo, -R * 0.6], [px, yo, R * 0.6], 0.045);
  },
  // The same for two big wheels side by side: a train of upright sheaves on each rope behind them, under a beam that two arms
  // hold from the pylon's deck
  _pairGuide(parts, l, P, a, e, rotY) {
    const q = e > 0 ? P.bendA : P.bendB, F = q.F, g = l.T.gauge, back = F.clone().invert(), trains = [];
    const FL = yawFrame(rotY, P.swap).setPosition(a.x, 0, a.z), inF = (x, y, s) => new THREE.Vector3(x, y, s).applyMatrix4(FL).applyMatrix4(back).toArray();       // from the section's frame to the bend's
    for (const off of this.isSplit(l) ? [g] : [g, -g]) {
      const { t } = this.bendRope(P, a, off, off < 0, e);
      if (!t) continue;
      this._battery(parts, FL, l, t);
      trains.push({ t, x: t.side * g, o: -t.side, bal: this._balAt(t.bal[t.mode], t.s), c: inF(t.side * g, t.yAt(t.s) + 2.6, t.s) });                   // o: which way the middle of the loop is
    }
    if (trains.length === 1) {                                        // a split bend: the riders' rope's alone, held from the pylon's head
      const [{ t, x, o, bal }] = trains, top = inF(x + o * 0.55, t.yAt(t.s), t.s);
      top[1] = q.up.y + 1.6;                                           // level with the head's beam
      this._bar(parts, 'galv', F, top, inF(x + o * 0.55, bal[1], bal[0]), 0.36, 0.36);
      this._bar(parts, 'galv', F, top, [top[0], q.up.y + 1.6, e * 0.2], 0.24, 0.24);
    }
    if (trains.length < 2) return;
    const [A, B] = trains.map((k) => k.c), y = Math.max(A[1], B[1]), on = (d) => { const L = Math.hypot(B[0] - A[0], B[2] - A[2]), f = d / L; return [A[0] + (B[0] - A[0]) * f, y, A[2] + (B[2] - A[2]) * f]; }, L = Math.hypot(B[0] - A[0], B[2] - A[2]);
    this._bar(parts, 'slate', F, on(-0.6), on(L + 0.6), 1.1, 1);                    // short and heavy, as on the photo
    for (const d of [L / 2 - 2.3, L / 2 + 2.3]) { const p = on(d); this._bar(parts, 'galv', F, [p[0], y - 0.1, p[2]], [p[0], q.up.y + 1.45, e * 1.2], 0.4, 0.4); }
    trains.forEach(({ t, x, o, bal }) => {
      const top = inF(x + o * 0.55, y, t.s), hung = inF(x + o * 0.55, bal[1], bal[0]); top[1] = y; this._bar(parts, 'galv', F, top, hung, 0.36, 0.36);
    });
  },
  // The same for a T-bar, one end of the whirl: the return rope's wheel on this side on its arm from a mast, with two sheaves on
  // the straight between the wheels where it turns down from the top one (under it) or out onto the lower one (over it: they hold
  // it down). Both ropes' trains of sheaves behind their wheels: the riders' one held from below, under the return rope's bars,
  // the return one's from beside its own wheel's hub
  _barGuide(parts, l, P, a, e, rotY) {
    const q = e > 0 ? P.bendA : P.bendB, F = q.F, T = l.T, g = T.gauge, S = q.bar, r = q.ret, back = F.clone().invert();
    const FL = yawFrame(rotY, P.swap).setPosition(a.x, 0, a.z), inF = (x, y, s) => new THREE.Vector3(x, y, s).applyMatrix4(FL).applyMatrix4(back).toArray();       // from the section's frame to the bend's
    const bar = (a, b, h, d = h) => this._bar(parts, 'galv', F, a, b, h, d);
    const k = -e, cz = k * S.z, y = r.y + (e > 0 ? S.high : S.mid) + q.m * cz, n = Math.hypot(1, q.m), shaft = (h) => [r.w, y + h / n, cz - (h * q.m) / n], hub = shaft(S.over), from = S.post(T, k, hub[1]);
    this._bendWheel(parts, F, S.key, 'eight', [r.w, y, cz], q.m, r.R, 1, S.over, 0, 1.8);     // (the return rope goes the same way round it whichever way the line turns)
    if (k > 0) bar(from, hub, 0.3, 0.36);      // (slim: the down rope's bars pass over it; the top wheel hangs from the tall mast's beam instead)
    // the three wheels' middles, and the ropes: round the wheels, and at this end on over their guide wheels
    const both = [g, -g].map((off) => ({ off, t: this.bendRope(P, a, off, off < 0, e).t })), inBend = (v) => new THREE.Vector3(v.x, v.y, v.z).applyMatrix4(back);
    const ropes = [g, -g].flatMap((off) => [1, -1].flatMap((s) => {
      const pts = this._barPath(q, off, s).map(inBend), end = pts[pts.length - 1], d = end.clone().sub(pts[pts.length - 2]).setLength(1);
      return s === e ? pts : [...pts, ...Array.from({ length: 25 }, (_, i) => end.clone().addScaledVector(d, i + 1))];      // (the other end's go on over this one)
    }));
    for (const { off, t } of both) if (t) {
      const from = inBend(this._barPath(q, off, e).pop()), [near, far] = e > 0 ? [t.s0, t.s1] : [t.s1, t.s0], to = new THREE.Vector3(...inF(t.side * g, t.yAt(near), near));
      for (let i = 1; i < 30; i++) ropes.push(from.clone().lerp(to, i / 30));
      for (let s = near; e * (s - far) < 20; s += e * 0.5) ropes.push(new THREE.Vector3(...inF(t.side * g, e * (s - far) > 0 ? t.yAt(far) + (s - far) * t.slopeAt(far) : t.yAt(s), s)));
    }
    const wheels = [[q.up.w, q.up.y, 0], [r.w, r.y + S.high - q.m * S.z, -S.z], [r.w, r.y + S.mid + q.m * S.z, S.z]];
    // whether a straight bar from a to b would pass through a wheel, or through the bars hanging under a rope
    const through = (a, b) => Array.from({ length: 81 }, (_, i) => a.map((v, j) => v + ((b[j] - v) * i) / 80))
      .some((p) => wheels.some(([x, h, z]) => Math.abs(p[1] - h) < 0.4 && Math.hypot(p[0] - x, p[2] - z) < r.R + 0.3)
        || ropes.some((w) => p[1] < w.y + 0.2 && p[1] > w.y - 5.5 && Math.hypot(p[0] - w.x, p[2] - w.z) < 1.6));
    // the shortest way from the point at height h over `held` to one of `ends` that nothing is in, as low as there is one
    const strut = (held, low, ends) => {
      for (let h = low; h <= S.top(T); h += 0.5) {
        const up = [held[0], h, held[2]], far = (c) => Math.hypot(c[0] - up[0], c[1] - up[1], c[2] - up[2]);
        const to = ends(h).sort((a, b) => far(a) - far(b)).find((c) => !through(up, c));
        if (to) return [up, to];
      }
      return [[held[0], low, held[2]], ends(low)[0]];
    };
    for (const { off, t } of both) {
      if (!t) continue;
      this._battery(parts, FL, l, t);
      const [bs, by] = this._balAt(t.bal[t.mode], t.s), x = t.side * (g + this._frameSide(T, 0) * 0.55);             // beside the rope, on the frames' side
      const held = inF(x, by, bs), low = Math.max(held[1], inF(0, t.yAt(t.s), t.s)[1] + 0.5);                        // and up over it: the bars' arms are on the other side
      const [up, to] = strut(held, low, (h) => [S.post(T, e, h), S.post(T, k, h), ...(off < 0 ? [shaft(S.over)] : [])]);
      bar(held, up, 0.3); bar(up, to, 0.24);
    }
    const { pts } = this.bendRope(P, a, -g, true, e), ups = [19, 16, 13].map((i) => {      // the path's points where it curves
      const p = new THREE.Vector3(pts[i].x, pts[i].y, pts[i].z).applyMatrix4(back), c = [p.x, p.y - e * 0.6, p.z];
      this._spin('groove', F.clone().multiply(new THREE.Matrix4().makeTranslation(...c)), [0, 0, 0], 0.57, 'x', e);      // (as big as the sheave trains')
      const up = [c[0] + 0.45, p.y + 0.6, c[2]];                               // (the arms here are on -x)
      bar(c, [up[0], c[1], c[2]], 0.14); bar([up[0], c[1], c[2]], up, 0.14); return up;
    });
    bar(ups[0], ups[1], 0.18); bar(ups[1], ups[2], 0.18);
    const [up, to] = strut(ups[1], ups[1][1], (h) => [S.post(T, k, h), S.post(T, e, h), shaft(S.over)]);
    bar(ups[1], up, 0.24); bar(up, to, 0.24);
  },
  // The pylon itself, in the style chosen for the line. The styles draw it with the tools collected here, in u, y, z: u is
  // metres across from the middle towards the inside of the turn. far: the rope on that side, whose wheel stands beyond it,
  // so its arm reaches over the rope; near: the other one, whose wheel is between it and the mast.
  // a curve pylon's flat wheel at `at` in the bend's frame F, its plane rising tilt a metre along the line, on a shaft
  _bendWheel(parts, F, key, kind, at, tilt, R, dir, up, down = 0, thick, pins) {
    const W = F.clone().multiply(new THREE.Matrix4().makeTranslation(...at)).multiply(new THREE.Matrix4().makeRotationX(-Math.atan(tilt)));
    const spun = this._spin(kind, W, [0, 0.04, 0], (pins ? R - BEND_PIN : R) - 0.07, 'y', dir, thick);     // (its lower flange is low, for the poles' arms)
    if (spun && pins) {
      const wheel = this._spins[this._spins.length - 1]; wheel.R = R - 0.07;                               // it turns with the rope its pins carry
      for (let k = 0; k < 96; k++) this._spins.push({ key: 'pin', base: W, wheel, sign: dir, phi: (k / 48) * Math.PI, r0: R - BEND_PIN });
    }
    const g = new THREE.CylinderGeometry(0.15, 0.15, up + down, 12); g.translate(0, (up - down) / 2, 0); parts.add('steel', g, W);
    const h = new THREE.CylinderGeometry(0.3, 0.36, 0.4, 14); h.translate(0, 0.36, 0); parts.add(key, h, W);
    return W;
  },
  // half: only the wheels on one side of the turn, where they go with that section's ropes (see TWIN_BENDS)
  bendPylon(parts, l, n, half) {
    if (n.vis) n.vis.visible = false;                      // no node disc under a curve pylon
    const q = this.bendOf(n), { F, R, m } = q, i = q.in, h = Math.asin(q.s), S = q.bar || this.bendsOf(l.T)[this.bendStyle(l)], key = S.key, P = (p) => [i * p[0], p[1], p[2]], arm = POMA_BEND.arm;
    const side = (r) => ({ ...r, x: i * r.x, x0: i * r.x0, w: i * r.w, ret: r === q.ret });
    const add = (g, k, M = F) => parts.add(k, g, M);
    const B = {
      R, arm, m, h, i, T: l.T, far: side(i > 0 ? q.ret : q.up), near: side(i > 0 ? q.up : q.ret),
      floor: (u, z) => this._floor(F, i * u, z),
      foot: (u, z, w = 2.4) => this._footing(parts, F, w, w, i * u, z, 0.15),
      tube: (a, b, r, k = key) => this._tube(parts, k, F, P(a), P(b), r),
      bar: (a, b, h, d = h, k = key) => this._bar(parts, k, F, P(a), P(b), h, d),
      box: (w, h, d, u, y, z, k = key) => this._box(parts, k, F, w, h, d, i * u, y, z),
      rod: (a, b, r, k = key, r1 = r, seg = 18) => {                                               // a closed round (seg 4: square) bar, r at a and r1 at b
        const p = new THREE.Vector3(...P(a)), d = new THREE.Vector3(...P(b)).sub(p), g = new THREE.CylinderGeometry(r1, r, d.length(), seg);
        if (seg === 4) g.rotateY(Math.PI / 4);
        g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, d.normalize())); g.translate(p.x, p.y, p.z); add(g, k);
      },
      ring: (u, y, z, r, h = 0.1) => B.rod([u, y - h / 2, z], [u, y + h / 2, z], r),
      // a round mast from y0 up through [height, radius] steps, flanged where it steps, with bands, on its footing
      mast: (u, z, steps, w) => {
        let y = B.foot(u, z, w) - 0.1; const y0 = y;
        steps.forEach(([y1, r], k) => {
          B.rod([u, y, z], [u, y1, z], r);
          if (k + 1 < steps.length) for (const dy of [-0.06, 0.06]) B.ring(u, y1 + dy, z, r + 0.16, 0.08); else B.ring(u, y1, z, r + 0.05, 0.12);
          for (let yb = y + 2.4; yb < y1 - 0.8; yb += 2.4) B.ring(u, yb, z, r + 0.05, 0.1);
          y = y1;
        });
        return y0;
      },
      // a ladder on the mast's downhill (d = -1) or uphill side, r from its middle
      ladder: (u, z, r, y0, y1, d = -1) => {
        const zl = z + d * (r + 0.34);
        for (const du of [-0.22, 0.22]) B.box(0.06, y1 - y0, 0.08, u + du, (y0 + y1) / 2, zl);
        for (let y = y0 + 0.2; y < y1; y += 0.38) B.box(0.44, 0.05, 0.05, u, y, zl);
        for (let y = y0 + 0.6; y < y1; y += 2.4) for (const du of [-0.22, 0.22]) B.box(0.05, 0.05, 0.4 + r * 0.4, u + du, y, z + d * (r * 0.8 + 0.17));
      },
      // a grated deck with railings on the sides named: a, b: along its z0, z1 edge, c, d: across its u0, u1 end
      deck: (u0, u1, z0, z1, y, rails = '') => {
        B.box(u1 - u0, 0.07, z1 - z0, (u0 + u1) / 2, y, (z0 + z1) / 2, 'grate');
        for (const z of [z0 + 0.06, z1 - 0.06]) B.bar([u0, y - 0.1, z], [u1, y - 0.1, z], 0.16, 0.1);
        const E = { a: [u0, z0, u1, z0], b: [u0, z1, u1, z1], c: [u0, z0, u0, z1], d: [u1, z0, u1, z1] };
        for (const k of rails) B.rail(...E[k], y);
      },
      rail: (u0, z0, u1, z1, y, h = 1.1) => {                                                      // a railing, or a service hoop
        const n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, z1 - z0) / 1.5));
        for (let k = 0; k <= n; k++) B.tube([u0 + ((u1 - u0) * k) / n, y, z0 + ((z1 - z0) * k) / n], [u0 + ((u1 - u0) * k) / n, y + h, z0 + ((z1 - z0) * k) / n], 0.035);
        for (const f of [0.5, 1]) B.tube([u0, y + h * f, z0], [u1, y + h * f, z1], 0.035);
      },
      pad: (u, z, r) => { const y = B.floor(u, z); B.rod([u, y - 0.4, z], [u, y + 2.5, z], r + 0.3, 'pad'); },
      plate: (u, y, z, warn = true) => {                                                           // a sign facing the riders coming up
        B.box(0.8, 0.95, 0.05, u, y, z, warn ? 'shell' : 'exit');
        if (!warn) return B.box(0.5, 0.35, 0.03, u, y + 0.05, z - 0.03, 'shell');
        for (const [r, k, dz] of [[0.36, 'dark', 0.03], [0.27, 'edge', 0.045]]) { const g = new THREE.CylinderGeometry(r, r, 0.02, 3); g.rotateX(-Math.PI / 2); g.translate(i * u, y - 0.02, z - dz); add(g, k); }
      },
      // the wheel of rope r in its slope's plane, its shaft up to (and, down: also down from) the arm, and the crossbar over the rope
      // that the small upright wheels hang from
      wheel: (r, { kind = 'flat', down = 0, up = arm, bar = true, z = 0, thick, pins } = {}) => {
        const y = r.y + m * z;
        r.W = this._bendWheel(parts, F, key, kind, [i * r.w, y, z], m, r.R, r.ret ? -i : i, up, down, thick, pins);
        if (bar) B.bar([r.w, y + arm, z], [r.x + Math.sign(r.x) * 0.55, y + arm, z], 0.22, 0.22);
        return r;
      },
      // a row of small wheels for the riders' rope (ret: the return one), each against it from the inside of the turn, tilted
      // to hold it up; returns their middles, in the bend's frame. off: for one of a pair of ropes on edge, that much along the
      // wheels' axle from the pair's middle, its wheels a little over it
      row: (ret, at, lean, off = 0, up = 0) => {
        const r = ret ? q.ret : q.up, V = (x, y, z) => new THREE.Vector3(x, y, z);
        return at.map((a) => {                                              // a: m along the rope's curve from its middle
          const half = r.half || 0, k = Math.sign(a), f = Math.max(0, Math.abs(a) - half) / r.R;
          const z = f ? k * (half + r.R * Math.sin(f)) : a, x = r.x0 + q.in * r.R * (1 - Math.cos(f)), p = V(x, r.y + m * z + up * z * z, z);
          const t = V(q.in * k * Math.sin(f), m + 2 * up * z, Math.cos(f)).normalize(), d = V(q.in * lean, (off ? 1 : -1) * Math.sqrt(1 - lean * lean), 0);      // under the rope and inside it: they hold it up
          d.addScaledVector(t, -d.dot(t)).normalize();
          const axle = t.clone().cross(d), R = off ? 0.36 : 0.42, c = p.clone().addScaledVector(d, R + 0.05).addScaledVector(axle, off);
          const W = F.clone().multiply(new THREE.Matrix4().makeBasis(axle, d, axle.clone().cross(d)).setPosition(c));
          const X = V(0, 0, 0).setFromMatrixColumn(W, 0).normalize(); if (W.determinant() < 0) X.negate();      // the way it turns with its rope
          const turn = X.cross(p.clone().applyMatrix4(F).sub(c.clone().applyMatrix4(F))).dot(t.clone().transformDirection(F)) * (ret ? -1 : 1);
          if (!this._spin(off ? 'grooveS' : 'groove', W, [0, 0, 0], R, 'x', Math.sign(turn) || 1)) { const g = new THREE.TorusGeometry(0.36, 0.07, 6, 18); g.rotateY(Math.PI / 2); add(g, 'rubber', W); }
          return c.toArray();
        });
      },
      // --- for the T-bars' ---
      // a box from a to b, w across (level) and t thick
      slab: (a, b, w, t, k = key) => {
        const p = P(a), d = P(b).map((v, j) => v - p[j]), L = Math.hypot(...d), g = new THREE.BoxGeometry(w, t, L);
        g.rotateX(-Math.atan2(d[1], Math.hypot(d[0], d[2]))); g.rotateY(Math.atan2(d[0], d[2])); g.translate(...p.map((v, j) => v + d[j] / 2)); add(g, k);
      },
      // a ladder that leans with a leg, from a to b: on its face, the rungs along the line, or dz m beside it, the rungs across
      climb: (a, b, dz, k = key) => {
        const L = Math.hypot(...b.map((v, j) => v - a[j])), at = (t, w) => a.map((v, j) => v + (b[j] - v) * t + (j === (dz ? 0 : 2) ? w : 0) + (j === 2 ? dz : 0));
        for (const w of [-0.24, 0.24]) B.bar(at(0, w), at(1, w), 0.07, 0.07, k); for (let t = 0.2; t < L; t += 0.4) B.tube(at(t / L, -0.24), at(t / L, 0.24), 0.03, k);
      },
      // the white board fence beside the riders' track on the inside of the turn, a smooth curve from 9 m below the bend to 9 m above it
      fence: () => {
        const r = B.far.ret ? B.near : B.far, at = (z) => { const u = r.x + Math.tan(h) * (4.5 + (z * z) / 18) + 3.1; return [u, B.floor(u, z) + 0.3, z]; }, up = (p, y) => [p[0], p[1] + y, p[2]];
        for (let z = -9; z < 9; z += 1.5) { const a = at(z), b = at(z + 1.5); B.slab(up(a, 1.2), up(b, 1.2), 0.1, 2.6, 'shell'); B.slab(up(a, 0.25), up(b, 0.25), 0.2, 0.5, 'pad'); B.box(0.12, 2.4, 0.12, a[0] + 0.12, a[1] + 1.1, z, 'steel'); }
      },
      // a point at angle a (0: towards the rope, growing uphill), rho from the wheel's middle and y above its plane
      on: (r, a, rho, y) => [-i * Math.cos(a) * rho, y, Math.sin(a) * rho],
      // an arc of round bar over wheel r, held from its hub
      arc: (r, a0, a1, rho, y, rad = 0.05, k = key) => {
        const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.22));
        for (let j = 0; j < n; j++) this._tube(parts, k, r.W, B.on(r, a0 + ((a1 - a0) * j) / n, rho, y), B.on(r, a0 + ((a1 - a0) * (j + 1)) / n, rho, y), rad);
      },
      flat: (r, p, q) => this._bar(parts, key, r.W, B.on(r, ...p, 0.05), B.on(r, ...q, 0.05), 0.1, 0.24),
      link: (r, a, rho, y0, y1) => this._tube(parts, key, r.W, B.on(r, a, rho, y0), B.on(r, a, rho, y1), 0.045),
      stay: (r, a, rho, y, w = 0.1) => this._bar(parts, key, r.W, [0, arm * 0.72, 0], B.on(r, a, rho, y), w, w),
      // a curved guide over the rope: two rails with rollers between them, on stays from the hub
      crescent: (r, a) => {
        for (const rho of [R - 0.12, R + 0.34]) B.arc(r, -a, a, rho, 0.46, 0.06);
        const n = Math.round(a / 0.16); for (let j = -n; j <= n; j++) this._tube(parts, j % 2 ? 'dark' : 'marker', r.W, B.on(r, (a * j) / n, R - 0.1, 0.4), B.on(r, (a * j) / n, R + 0.32, 0.4), 0.085);
        for (const t of [-a, 0, a]) B.stay(r, t, R + 0.3, 0.52);
      },
      // the bent rod that keeps the poles' arms in: along the rope, on the mast's side of them, flaring out at both ends
      guide: (r) => {
        const out = -Math.sign(r.x) * 1.05, z0 = R * q.s, pts = [];          // (clear of the arms at the sharpest bend)
        for (let z = -2.8; z <= 2.81; z += 0.4) {
          const u = Math.abs(z) < z0 ? r.w - Math.sqrt(R * R - z * z) : r.w - R * q.c + ((Math.abs(z) - z0) * q.s) / q.c, f = Math.max(0, Math.abs(z) - 2) ** 2;
          pts.push([u + out * (1 + 0.9 * f), r.y + m * z - 1.15 - 0.6 * f, z]);
        }
        for (let k = 0; k + 1 < pts.length; k++) B.tube(pts[k], pts[k + 1], 0.055, 'dark');
        return pts[7];
      },
    };
    if (half) { const Q = l.profileP; B.rise = (ret) => this.bendRope(Q, l.a, (ret ? -1 : 1) * l.T.gauge, ret, half).rise; S.bank(B, half); } else S.draw(B);
  },
  bendAt(n) { return n.lifts.find((x) => x.a === n && x.T.bends && this.partnerBelow(x)) || null; },

  // How far a carrier reaches ahead of its grip along the line (metres, as drawn): it hangs level, so on a
  // steep line its leading end is that much nearer to whatever it is coming up to.
  carrierLead(T) { return { cabin3s: 4.7, cabin2s: 3.7, funitel: 4.2, tram: 9.7, tramGroup: 3.7, tramL: 5 }[T.model] || 2.2; },

  // Half width and depth below the rope of a lift's carriers (metres, as drawn), for clearances.
  carrierExtent(T) {
    const m = T.model || '';
    if (T.kind === 'surface') return { hw: (m === 'poma' ? 1.7 : 3.2) * this.scale(T), depth: 0 };   // riders on the snow, as drawn
    const w = m.startsWith('chair') ? parseInt(m.slice(5), 10) * 0.62 + 0.2
      : { cabin6: 1.7, gondola: 1.9, cabin10: 2.2, funitel: 3.6, cabin3s: 2.75, cabin2s: 2.45, tram: 4.2, tramGroup: 2.3, tramL: 2.3 }[m] || 1.2;
    return { hw: (w / 2) * carScale(m) * this.scale(T), depth: this.hangOf(T) };
  },
  // Detachable carriers spend the night in the bottom station, are launched one by one in the morning
  // and taken off again at closing.
  detachable(T) { return T.kind === 'aerial' && T.station3d !== 'fixed'; },

  // ---- Carriers inside the stations ----
  // A detachable lift's carriers let go of the rope in a station: a row of tyres, each turning a little slower than the
  // one before, brakes them to a crawl. At an end station they go round to the other track, at a mid-station straight on
  // to the next section, and tyres bring them back up to rope speed. Fixed grips and T-bars stay on the rope, round the
  // bullwheel at full speed.

  // a carrier's size as drawn, from its middle: hw across, hd along, y0 / y1 its lowest and highest point
  carBox(model) {
    this._carBox = this._carBox || {};
    if (this._carBox[model]) return this._carBox[model];
    const b = new THREE.Box3();
    for (const g of [this.carrierGeometry(model), ...(model === 'chair6' || model === 'chair8' ? [this.bubbleGeometry(parseInt(model.slice(5), 10))] : ['funitel', 'cabin3s', 'cabin2s'].includes(model) ? [this.carrierGeometry(model + 'Car')] : [])]) { g.computeBoundingBox(); b.union(g.boundingBox); g.dispose(); }
    return (this._carBox[model] = { hw: Math.max(-b.min.x, b.max.x), hd: Math.max(-b.min.z, b.max.z), y0: b.min.y, y1: b.max.y });
  },
  hallL(T) { return T.big ? 62 : T.enclosed ? 50 : 42; },     // a terminal's length
  // how far behind the end of the line the carriers' half circle has its centre: the widest one still clears the back wall
  turnAt(T) { const b = this.carBox(T.model); return this.hallL(T) - 9 - Math.hypot(T.gauge + b.hw, b.hd); },

  upLen(l) { return l.upPath.length; },                           // (a T-bar's bars keep pace with the riders on the snow)
  // where the last carrier to pass the start of the uphill / downhill track is now (m past it). They all start at the bottom of a bent line
  phase(l, down) {
    const h = Net.head(l);
    return mod(h.dist - (h.nextD || 0) - this.ways(l).at[down ? 1 : 0], this.speed(l) * this.interval(l));
  },
  // how far from the middle of a mid-station lift l's grips let go of the rope, and take it again
  letGo(l) { const z = (this.junctionReach(l.T).out - 4) * this.scale(l.T); return l.upPath ? Math.min(z, l.upPath.length / 3, l.downPath.length / 3) : z; },
  // l's way through its stations: `up` / `down` = the part [from, to] of each track the carriers run at rope speed on,
  // `list` = the ways this lift draws (its end stations, and the mid-station above it), each a path with the lift the
  // carriers come from and the one they leave on
  ways(l) {
    const w0 = l._ways;
    if (w0 && w0.v === Net.version && w0.up0 === l.upPath && (!w0.above || w0.aUp === w0.above.upPath) && (!w0.sp || w0.sp === this.speed(l) * this.interval(l)) && (!w0.secs || w0.secs.every(([x, p]) => x.upPath === p))) return w0;
    const T = l.T, det = this.detachable(T), Lr = this.upLen(l), Ld = l.downPath.length, above = this.above(l), below = this.below(l), ready = above && above.upPath;
    const W = (l._ways = { v: Net.version, up0: l.upPath, above, below, aUp: above && above.upPath, up: [0, Lr], down: [0, Ld], list: [], top: null, bot: null, at: [0, 0], k: 1 });
    if (!(det || l.loops) || T.kind === 'tram' || T.model === 'poma') return W;
    const cut = (m) => this.letGo(m), box = this.carBox(T.model);
    const u = this.scale(T), g = T.gauge * u, hw = box.hw * u, hd = box.hd * u, inner = Math.max(u, g - hw), bendGap = 2 * g * Math.atan(hd / inner) * 1.08;      // carriers on the half circle must not touch on its inside
    const turn = (top) => {
      let pts, fixed = !det, brake = 1;
      if (fixed) { pts = l.loops[top ? 'top' : 'bot']; if (!pts) return null; }
      else {
        const A = top ? l.upPath.pts[l.upPath.pts.length - 1] : l.downPath.pts[l.downPath.pts.length - 1], B = (top ? l.downPath : l.upPath).pts[0], e = top ? 1 : -1, c = this.turnAt(T) * u;
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, rx = (A.x - B.x) / 2, rz = (A.z - B.z) / 2, R = Math.hypot(rx, rz), ex = e * l.dir.ux, ez = e * l.dir.uz;
        pts = [A]; brake = c - u;
        for (let k = 0; k <= 48; k++) { const f = (k / 48) * Math.PI, s = c + R * Math.sin(f); pts.push({ x: mx + rx * Math.cos(f) + ex * s, y: A.y + (B.y - A.y) * (k / 48), z: mz + rz * Math.cos(f) + ez * s }); }
        pts.push(B);
      }
      const path = new Path(pts);
      return { from: l, to: l, top, path, S: path.length, fixed, brake, gap: Math.max(2 * hd + 0.8 * u, bendGap) };
    };
    // through a mid-station: the end of one track, a curve across the bend, the start of the next
    const thru = (from, pf, to, pt) => {
      const zf = cut(from), zt = cut(to), a = from.dir, b = to.dir, bend = Math.acos(clamp(a.ux * b.ux + a.uz * b.uz, -1, 1)), c = Math.min(zf - 2 * u, zt - 2 * u, g * Math.tan(bend / 2) + 8 * u);
      const L = pf.length, pts = [], tmp = {}, at = (path, d) => { path.at(d, tmp); pts.push({ x: tmp.x, y: tmp.y, z: tmp.z }); };
      for (let d = L - zf; d < L - c - 0.5 * u; d += 2 * u) at(pf, d);
      const A = pf.at(L - c, {}), B = pt.at(c, {}), M = pf.at(L, {}), N = pt.at(0, {}), P = { x: (M.x + N.x) / 2, y: (M.y + N.y) / 2, z: (M.z + N.z) / 2 };
      const den = A.dx * B.dz - A.dz * B.dx;                       // the corner: where the two tracks' lines meet
      if (Math.abs(den) > 1e-3) { const u = ((B.x - A.x) * B.dz - (B.z - A.z) * B.dx) / den; P.x = A.x + A.dx * u; P.z = A.z + A.dz * u; }
      for (let k = 0; k <= 20; k++) { const u = k / 20, i = (1 - u) * (1 - u), j = 2 * u * (1 - u), n = u * u; pts.push({ x: A.x * i + P.x * j + B.x * n, y: A.y * i + P.y * j + B.y * n, z: A.z * i + P.z * j + B.z * n }); }
      for (let d = c + 2 * u; d < zt; d += 2 * u) at(pt, d);
      at(pt, zt);
      const path = new Path(pts);
      return { from, to, zf, zt, path, S: path.length, fixed: false, brake: path.length * 0.4, gap: 2 * hd + 0.8 * u };
    };
    if (above && det) { if (ready) {
      const z = cut(l);
      W.up[1] = Lr - z; W.down[0] = z;
      W.list.push({ ...thru(l, l.upPath, above, above.upPath), up: true }, { ...thru(above, above.downPath, l, l.downPath), up: false });
    } } else if (!above) { W.top = turn(true); if (W.top) W.list.push(W.top); }
    if (below && det) { const z = cut(l); W.up[0] = z; W.down[1] = Ld - z; }
    else if (!below) { W.bot = turn(false); if (W.bot) W.list.push(W.bot); }
    if (!det) {                                                    // on the rope all the way: spread the carriers evenly round the loop, on a bent line through all its sections
      const secs = Net.whole(l), i = secs.indexOf(l), S = (x, e) => (x.loops && x.loops[e] && x.loops[e].length > 1 ? new Path(x.loops[e]).length : 0), sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
      if (secs.every((x) => x.upPath && x.downPath)) {
        const sp = this.speed(l) * this.interval(l), top = sum(secs, (x) => x.upPath.length) + S(secs[secs.length - 1], 'top'), rest = S(secs[0], 'bot'), down = sum(secs, (x) => x.downPath.length);
        W.k = down / Math.max(1, Math.max(1, Math.round((top + down + rest) / sp)) * sp - top - rest); W.sp = sp; W.secs = secs.map((x) => [x, x.upPath]);
        W.at = [sum(secs.slice(0, i), (x) => x.upPath.length), top + sum(secs.slice(i + 1), (x) => x.downPath.length) / W.k];       // how far round the loop its uphill and its downhill track start
      }
    }
    return W;
  },
  // a way's timetable: how slow the carriers crawl (vs) so that each comes out just when its place on the rope passes
  pace(w) {
    const f = w.from, v = this.speed(f), I = this.interval(f), p0 = w.p;
    if (w.fixed) return p0 && p0.v === v ? p0 : (w.p = { T: w.S / v, H: w.S / v / 2, v, vs: v, a: 1, td: 0, da: 0 });
    const due = mod(this.sinceIn(w) - this.sinceOut(w), I);
    if (p0 && p0.v === v && p0.I === I) {
      const off = Math.abs(p0.due - due), both = w.to === f || (this.running(f) && this.running(w.to));
      if (!both || Math.min(off, I - off) < 0.01) return p0;       // (one section stopped: its carriers wait, nothing to match)
    }
    const slow = Math.min(0.8 * v, Math.max(0.9 * this._m, w.gap / I)), a = Math.max(this._m, (v * v - slow * slow) / (2 * w.brake));
    const time = (vs) => 2 * ((v - vs) / a + (w.S / 2 - (v * v - vs * vs) / (2 * a)) / vs);
    let t = time(slow); t -= mod(t - due, I); if (t < (w.S / v) * 1.05) t += I;
    else if (t < time(0.5 * v) && time(Math.max(0.35 * this._m, w.gap / I)) >= t + I) t += I;      // (in a short station)
    let lo = 0.02, hi = v;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (time(m) > t) lo = m; else hi = m; }
    return (w.p = { T: t, H: t / 2, v, I, due, vs: hi, a, td: (v - hi) / a, da: (v * v - hi * hi) / (2 * a) });
  },
  // seconds since a carrier last came in / went out
  sinceIn(w) {
    const l = w.from, v = this.speed(l), sp = v * this.interval(l);
    if (w.zf != null) return mod(this.phase(l, !w.up) - ((w.up ? l.upPath : l.downPath).length - w.zf), sp) / v;
    return mod(this.phase(l, !w.top) - (w.top ? this.upLen(l) : l.downPath.length / this.ways(l).k), sp) / v;
  },
  sinceOut(w) {
    const l = w.to, v = this.speed(l), sp = v * this.interval(l);
    return (w.zf != null ? mod(this.phase(l, !w.up) - w.zt, sp) : this.phase(l, w.top)) / v;
  },
  // l's loop in metres of rope, the time in its end stations counted at rope speed: where the downhill track starts, its end, the whole
  loop(l) {
    const W = this.ways(l), v = this.speed(l), down = this.upLen(l) + (W.top ? this.pace(W.top).T * v : 0), end = down + l.downPath.length;
    return { down, end, total: end + (W.bot ? this.pace(W.bot).T * v : 0) };
  },
  // riders get on and off where the bend in an end station starts, so many metres of rope (at the crawl's time) before the
  // carrier is on the rope at the bottom / after it left it at the top
  aboard(l, top) {
    const w = this.detachable(l.T) && this.ways(l)[top ? 'top' : 'bot'];
    if (!w) return 0;
    const p = this.pace(w); return p.v * (p.td + (w.brake + 1.5 * this.scale(l.T) - p.da) / p.vs);
  },
  // is there a carrier at this place of the loop? (in the morning they come out one by one, from where people get on; in
  // the evening they are taken off there; l.full: they are all out)
  onLoop(l, pos) {
    if (!this.detachable(l.T) || l.fill == null || (l.full && l.drain == null)) return true;
    const p = mod(pos + this.aboard(l), this.loop(l).total);
    return p <= l.fill && (l.drain == null || p >= l.drain);
  },
  // metres along a way t seconds after coming in (or before going out)
  crawl(p, t) { return t < p.td ? p.v * t - (p.a * t * t) / 2 : p.da + p.vs * (t - p.td); },
  // calls put(metres along the way) for each carrier in it: the first half counted from the rope they came on, the second from the one they leave on
  inside(w, put) {
    const p = this.pace(w), f = w.from, o = w.to, vf = this.speed(f), vo = this.speed(o), If = this.interval(f), Io = this.interval(o), Lf = this.loop(f), Lo = o === f ? Lf : this.loop(o);
    const at = w.zf != null ? (w.up ? f.upPath.length : Lf.end) - w.zf : w.top ? this.upLen(f) : Lf.end, out = w.zf != null ? (w.up ? 0 : Lo.down) + w.zt : w.top ? Lo.down : 0;
    for (let t = this.sinceIn(w); t < p.H; t += If) if (this.onLoop(f, at + t * vf)) put(this.crawl(p, t));
    for (let u = Io - this.sinceOut(w); u <= p.H; u += Io) if (this.onLoop(o, out - u * vo)) put(w.S - this.crawl(p, u));
  },
  // a point of a way with the direction of travel smoothed over the carrier's length
  wayAt(w, s, out) {
    const a = this._wa || (this._wa = {}), b = this._wb || (this._wb = {});
    const u = this.scale(w.from.T);
    w.path.at(Math.max(0, s - u), a); w.path.at(Math.min(w.S, s + u), b); w.path.at(s, out);
    out.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return out;
  },
  // how far a lift's carriers reach below the rope, as drawn (metres)
  hangOf(T) { return (T.hang || 1) * carScale(T.model) * this.scale(T); },
  // In a detachable lift's station the haul rope leaves the open grips, after technical drawings and photos:
  // - chairs and gondolas (Doppelmayr, EP 0 355 084 A1, fig. 1): over rollers behind the mouth, down under the carriers'
  //   rail, under more rollers and level to the bullwheel, which lies 0.85 m lower and is narrower than the track;
  // - 3S (EP 1 227 022): sideways, level, under the inner rail; only rollers standing upright lead it;
  // - funitels (EP 0 399 919; Verbier, Val Thorens): both ropes of a track over big upright wheels beside the cabins and
  //   straight down, to the machines in the basement.
  wheelR(T) { return this.detachable(T) ? T.gauge - 1 : T.gauge; },
  wheelDY(T) { return !this.detachable(T) ? 0 : T.saddles ? this.ropeDY(T, T.haulRope) : -2.1; },
  // how far behind the place where the grips let go the rope is bent down (a) and level again (b), and reaches the bullwheel's middle
  // (len). mid: at a mid-station, letGo's distance: there the two sections' bullwheels stand back to back
  ropeDown(T, mid = 0) {
    const R = this.wheelR(T), len = mid ? mid - R - 1.2 : this.turnAt(T);
    return { len, a: T.model === 'funitel' ? FUNI_WHEEL.R + 1 : Math.max(0.1 * len, ROLLERS.half + 0.2), b: Math.min(0.77 * len, len - 0.7 * R) };
  },
  // how much of its way down and in the rope (q: its ropeDown) has done w metres in, 0 to 1
  ropePart(q, w) {
    const h = ROLLERS.half, bend = (t) => (t <= -h ? 0 : t >= h ? t : (t + h) ** 2 / (4 * h));
    return (bend(w - q.a) - bend(w - q.b)) / (q.b - q.a);
  },
  // those wheels, in station frame F (o: which way is in)
  _haulWheel(parts, F, T, o, style, mid = 0) {
    const H = this.stationH(T), g = T.gauge, dy = this.wheelDY(T), q = this.ropeDown(T, mid), z = (w) => o * (w - mid);
    if (T.model !== 'funitel') this._bullwheel(parts, F, this.wheelR(T), 0, H + dy, z(q.len), 'bully');
    for (const sx of [-1, 1]) {
      const fwd = sx < 0 ? 1 : -1, arm = (key, a, b, r) => this._strut(parts, key, F, [sx * a[0], H + a[1], z(a[2])], [sx * b[0], H + b[1], z(b[2])], r);
      if (T.model === 'funitel') for (const k of [-1, 1]) {
        const { R, out, dip } = FUNI_WHEEL, x = g + k * (T.ropes[1] + out), y = -dip - 0.15 - R, fy = this.deckY(T) - H;
        this._spin('bully', F, [sx * x, H + y, z(q.a)], R, 'x', fwd);
        this._box(parts, 'pad', F, 1.1, 2.6, 2 * R + 1.2, sx * x, H + fy + 1.3, z(q.a + 0.2));          // the lower part runs in a housing, on the pit the rope goes down
        for (const i of [-0.5, 0.5]) for (const w of [-1.7, 1.7]) arm('pad', [x + i, fy + 2.5, q.a + w], [x + i * 0.8, y, q.a], 0.26);
        arm('dark', [x - 0.6, y, q.a], [x + 0.6, y, q.a], 0.5);
      } else if (T.saddles) for (const w of [-0.9, 0, 0.9]) {
        this._spin('sheave', F, [sx * (g - 0.55), H + dy, z(q.a + w)], 0.4, 'y', -fwd * sx); arm('steel', [g - 0.55, dy - 0.9, q.a + w], [g - 0.55, dy - 0.2, q.a + w], 0.14);
      } else {
        // the station's girder, and fixed to it four rollers under the rope and four on top of it, in pairs on a balancer
        this._rail(parts, this.beamKey(style), F, [sx * (g - 1.55), H - 0.75, z(0.5)], [sx * (g - 1.55), H - 0.75, z(q.b + 2.6)], 0.2, 0.6);
        for (const [at, side] of [[q.a, 1], [q.b, -1]]) {
          const c = [-1.5, -0.5, 0.5, 1.5].map((k) => { const w = at + k * ROLLERS.gap, u = this.ropePart(q, w); return [g - u, dy * u - side * (ROLLERS.r + 0.1), w]; });
          const beside = (p, r, by) => p.map((v, k) => (v + r[k]) / 2 - (k ? 0 : by)), m = [beside(c[0], c[1], 0.52), beside(c[2], c[3], 0.52)];
          for (const p of c) { this._spin('sheave', F, [sx * p[0], H + p[1], z(p[2])], ROLLERS.r, 'x', fwd * side); arm('dark', p, beside(p, p, 0.4), 0.14); }
          for (const k of [0, 2]) arm('steel', beside(c[k], c[k], 0.36), beside(c[k + 1], c[k + 1], 0.36), 0.26);
          arm('galv', ...m, 0.32); arm('galv', beside(...m, 0), [g - 1.55, -0.75, at], 0.32);
        }
      }
    }
  },
  // the rope's height at the stations (lower than on the line where the carriers are drawn near real size)
  stationH(T) {
    if (T.stationH) return T.stationH;
    // the carriers shrank from 3.5x to CS: the rope comes in that much lower, so decks stay where they were
    if (T.kind === 'aerial') return T.towerH - (3.5 - CS) * (T.hang || 1);
    if (T.kind === 'tram') return T.towerH - (3.5 - CS) * 6.7;
    return T.towerH;
  },

  // Lattice portal: at each end a four-legged lattice tower tapering upwards, standing outside the
  // carriers; across the top a box-truss girder that carries the sheave trains; knee braces in the
  // corners; and a lattice tie lower down where the carriers clear it. lx: leg axis, tieY: tie height.
  // HL: height of the girder's bottom (over the ropes); k: size factor (T-bar portals are much lighter).
  // The T-bar's own pylon styles, after photos. Y: how high the sheaves' hangers end, the underside of what carries them;
  // rope: how high the ropes run.
  // The riders are pulled up the track under the rope on -x, so a mast that stands out to a side does so beside the return rope.
  _tbarPylon(parts, style, T, FS, Y, rope, ladder) {
    const g = T.gauge, tube = (a, b, r, k = 'galv') => this._tube(parts, k, FS, a, b, r), box = (w, h, d, x, y, z, k = 'galv') => this._box(parts, k, FS, w, h, d, x, y, z);
    // a flat lattice girder between two chords with the same number of corners: the chords, rungs and zigzags
    const truss = (a, b, r = 0.18, step = 2.4, cross = 0, above = step) => {      // above: panel length past the first segment; cross: so many first segments lace the far face the other way      // cross: so many first segments get both diagonals
      for (let i = 0; i + 1 < a.length; i++) {
        const n = Math.max(1, Math.round(Math.hypot(a[i + 1][0] - a[i][0], a[i + 1][1] - a[i][1]) / (i ? above : step)));
        const at = (c, k) => c[i].map((v, j) => v + ((c[i + 1][j] - v) * k) / n);
        const along = a[i + 1].map((v, j) => v - a[i][j]), over = b[i].map((v, j) => v - a[i][j]), into = [0, 0, a[i][2] > 0 ? -1 : 1];
        const bar = (p, q, w, u) => this._angle(parts, style === 'tbarSlimPortal' ? 'weathered' : 'steel', FS, p, q, w * 2.4, u, into);
        bar(a[i], a[i + 1], r, over); bar(b[i], b[i + 1], r, over.map((v) => -v));
        const lace = (p, q) => { const d = Math.min((style === 'tbarSlimPortal' ? 0.3 : 0.14) / Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), 0.2); bar(p.map((v, j) => v + (q[j] - v) * d), q.map((v, j) => v + (p[j] - v) * d), r * (cross ? 0.7 : 0.55), along); };
        const flip = i < cross && a[i][2] > 0 ? 1 : 0;
        for (let k = 0; k < n; k++) { lace(at(a, k), at(b, k)); lace((k + flip) % 2 ? at(b, k) : at(a, k), (k + flip) % 2 ? at(a, k + 1) : at(b, k + 1)); }
        lace(a[i + 1], b[i + 1]);
      }
    };
    if (style === 'tbarLean') {
      // it leans only as far as keeps it clear of the hanging bars, down to 5.5 m under the rope: less the shorter it is from
      // its own ground, which is higher out there on a side slope
      const low = Math.max(this._floor(FS, 0, 0), this._floor(FS, g + 0.5, 0)) + 0.9;
      const hx = -1.5, xf = clamp(hx + ((g - 2.3 - hx) * (Y - low)) / (Y - rope + 5.5), 0, Math.min(g + 0.4, hx + 0.25 * (Y - low + 0.9)));    // (the head off the middle: one arm longer than the other)
      const y0 = this._footing(parts, FS, 1.4, 1.4, xf, 0, -1), h = Math.max(1, Y - y0);
      const on = (u, dx = 0, dz = 0) => [xf + (hx - xf) * u + dx, y0 + h * u, dz];
      this._strut(parts, 'galv', FS, on(-0.01), on(1), 0.9);                                            // a square box mast, as on the photo
      for (const dx of [-0.27, 0.27]) tube(on(0.03, dx, -0.52), on(0.99, dx, -0.52), 0.07);
      for (let y = 0.6; y < h - 0.3; y += 0.7) tube(on(y / h, -0.27, -0.52), on(y / h, 0.27, -0.52), 0.06);
      const e = g + 1.4;
      box(2 * e, 0.45, 0.5, 0, Y + 0.22, 0);                                                            // crossarm
      for (const s of [-1, 1]) {
        tube([s * (e - 1.6), Y + 0.4, 0], [s * (e - 0.9), Y + 2.15, 0], 0.14);                          // the frame over it
      }
      box(2 * e - 1.2, 0.28, 0.3, 0, Y + 2.15, 0);
      const low2 = on(1 - 1.15 / h), web = new THREE.Shape([[hx - 2.3, Y], [hx + 2.3, Y], [low2[0], low2[1]]].map(([x, y]) => new THREE.Vector2(x, y)));
      const plate = new THREE.ExtrudeGeometry(web, { depth: 0.6, bevelEnabled: false }); plate.translate(0, 0, -0.3); parts.add('galv', plate, FS);    // the gusset to the mast
      tube([hx, Y + 0.4, 0], [hx, Y + 2.8, 0], 0.16); tube([0.3, Y + 0.4, 0], [0.3, Y + 2.6, 0], 0.09);
      for (const [a, b] of [[[-0.5, Y + 3.4], [-0.5, Y + 2.6]], [[-0.5, Y + 2.6], [1.1, Y + 2.6]], [[1.1, Y + 2.6], [1.1, Y + 3.4]]]) tube([...a, 0], [...b, 0], 0.09);
      tube([-2.8, Y - 2.4, 0], [3.4, Y - 2.4, 0], 0.11);                                                  // floodlights
      for (const x of [-2.2, 1.1, 2.8]) {
        tube([x, Y - 2.4, 0], [x, Y, 0], 0.07);
        this._plank(parts, 'galv', FS, [x, Y - 2.55, -0.75], [x, Y - 1.95, -0.2], 1.25, 0.28);                      // tilted down the track
        this._plank(parts, 'shell', FS, [x, Y - 2.68, -0.68], [x, Y - 2.08, -0.13], 1.05, 0.04);
      }
    } else if (style === 'tbarTwin') {
      // measured on the photo against its 1.15 m wide bar: beam 4.4 m long and 0.4 deep, the mast 0.45 m wide under it and 1.6 at the foot
      const e = g + 1, top = Y + 1, hy = Math.max(1, Y - this._floor(FS, 0, 0)), half = (y) => 0.55 + 0.055 * (Y - y), y0 = this._footing(parts, FS, 2 * half(Y - hy) + 1, 2 * half(Y - hy) + 1, 0, 0, 0.1) - 0.1;
      for (const y of [Y + 0.06, top - 0.06]) box(2 * e, 0.12, 0.6, 0, y, 0); box(2 * e, 0.9, 0.12, 0, Y + 0.5, 0);      // an I-beam
      for (const x of [-e + 0.05, -g, -3.1, -1.2, 1.2, 3.1, g, e - 0.05]) box(0.1, 0.8, 0.55, x, Y + 0.5, 0);
      const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], n = Math.max(3, Math.round((Y - y0) / 2)), at = (u, k) => { const y = y0 + (Y - y0) * u; return [C[k % 4][0] * half(y), y, C[k % 4][1] * half(y)]; };
      for (let k = 0; k < 4; k++) {
        this._angle(parts, 'galv', FS, at(0, k), at(1, k), 0.3, [-C[k][0], 0, 0], [0, 0, -C[k][1]]);
        const into = [-(C[k][0] + C[(k + 1) % 4][0]) / 2, 0, -(C[k][1] + C[(k + 1) % 4][1]) / 2];
        for (let j = 0; j < n; j++) { this._lace(parts, 'galv', FS, at(j / n, k), at((j + 1) / n, k + 1), 0.16, into); this._lace(parts, 'galv', FS, at(j / n, k + 1), at((j + 1) / n, k), 0.16, into); }
      }
      for (const s of [-1, 1]) {
        for (const d of [-0.72, 0.72]) tube([s * g + d, Y, 0.34], [s * g + d, top + 1.5, 0.34], 0.1);                 // the goalpost over the ropes, to lift them by
        tube([s * g - 0.72, top + 1.5, 0.34], [s * g + 0.72, top + 1.5, 0.34], 0.1);
        const x = s * 2.4;                                                                                                  // a basket beside the mast
        box(1.7, 0.08, 1.3, x, Y - 2.1, 0, 'grate');
        for (const z of [-0.65, 0.65]) { tube([x - 0.85, Y - 2.1, z], [x + 0.85, Y - 2.1, z], 0.07); tube([x - 0.85, Y - 1.5, z], [x + 0.85, Y - 1.5, z], 0.06); for (const d of [-0.85, 0.85]) tube([x + d, Y - 2.1, z], [x + d * 0.5, Y, z * 0.4], 0.07); }
      }
      box(6.4, 0.22, 0.22, 0, Y - 1.5, -0.75);
      box(0.5, 0.5, 0.05, 0, y0 + 0.62 * (Y - y0), -half(y0 + 0.62 * (Y - y0)) - 0.1, 'edge');                              // its number
    } else if (style === 'tbarSlimPortal') {
      const X = g + 3.6;                                                                                // far outside the riders and the bars
      for (const s of [-1, 1]) {
        const y0 = this._footing(parts, FS, 1.9, 1.0, s * (X + 1.65), 0, -1);
        truss([[s * (X + 2.15), y0, 0], [s * (X + 0.55), Y + 1.6, 0]], [[s * (X + 1.05), y0, 0], [s * (X - 1.05), Y, 0]]);
      }
      truss([[-X + 1.05, Y, 0], [X - 1.05, Y, 0]], [[-X - 0.55, Y + 1.6, 0], [X + 0.55, Y + 1.6, 0]]);
      for (const s of [-1, 1]) {                                                     // corner braces, red pads round the feet
        const y1 = this._floor(FS, s * (X + 1.65), 0), inner = (h) => X - 1.05 + (2.1 * (Y - h)) / Math.max(1, Y - y1);      // the leg's inner chord
        const A = [s * (X - 3.25), Y + 0.2, 0], B = [s * (inner(Y - 2.35) + 0.1), Y - 2.45, 0];
        this._angle(parts, 'weathered', FS, A, B, 0.3, [0, -1, 0], [0, 0, 1]);
        this._angle(parts, 'weathered', FS, [s * (X - 1.05), Y, 0], [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0], 0.22, [0, -1, 0], [0, 0, 1]);
        const lo = this._floor(FS, s * (X + 1.65), 0), at = (h) => [s * (X + 1.6 - (1.85 * h) / Math.max(1, Y - lo)), lo + h, 0];
        this._strut(parts, 'orange', FS, at(0.1), at(0.19 * (Y + 1.6)), 1.5);      // as tall as on the photo
      }
    } else if (style === 'tbarArch' || style === 'splitArch') {
      // proportions measured on the photo of the one-rope arch, as shares of the height H to the top chord; X: the legs' inner face at the
      // foot, xi at the knee. Round two ropes: 6 m wide inside at the top and 7.5 at the feet, as on photos of real two-rope portals
      // (splitArch: the riders' rope alone, in its middle; as wide as the photo's, and clear of the empty bars outside it)
      const one = style === 'splitArch', H = Y + 1.4, X = one ? clamp(0.26 * H, 3.2, 4.6) : g + 4.9, cx = one ? -g : 0, W = [0.66, 0.55, 0.35, 0.28, 0.28], xi = one ? X - 0.12 : g + 3, xo = xi + 1.1, yl = 0.772 * H;      // W: half depth along the line at each point
      for (const s of [-1, 1]) {
        const y0 = this._footing(parts, FS, 1.7, 1.7, cx + s * (X + 0.66), 0, -1);
        const out = [[s * (X + 1.33), y0], [s * xo, yl], [s * 0.917 * xo, 0.973 * H], [s * 0.5 * xo, 0.99 * H], [0, H]];
        const inn = [[s * X, y0], [s * xi, yl], [s * 0.833 * xi, 0.879 * H], [s * 0.45 * xi, Y - 0.1], [0, Y]];
        const face = (c, z) => c.map(([x, y], i) => [cx + x, y, z * W[i]]);
        for (const z of [-1, 1]) truss(face(out, z), face(inn, z), 0.055, 2.4, 1, 3.6);   // two faces, tied across to each other
        for (const c of [out, inn]) for (let i = 0; i < c.length; i++) {
          const u = [c === out ? -s : s, 0, 0];                                                            // the flange lies inside the truss
          this._angle(parts, 'steel', FS, face(c, -1)[i], face(c, 1)[i], 0.09, [0, 1, 0], u);
          if (i > 1) this._angle(parts, 'steel', FS, face(c, i % 2 ? -1 : 1)[i - 1], face(c, i % 2 ? 1 : -1)[i], 0.08, [0, 1, 0], u);
        }
        // the two side faces of the leg: crossbars at the levels of the front and rear ones, and one diagonal a panel
        const n = Math.round(Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]) / 2.4);
        for (const c of [out, inn]) {
          const u = [c === out ? -s : s, 0, 0], at = (z, k) => face(c, z)[0].map((v, j) => v + ((face(c, z)[1][j] - v) * k) / n);
          for (let k = 0; k < n; k++) {
            if (k) this._angle(parts, 'steel', FS, at(-1, k), at(1, k), 0.09, [0, 1, 0], u);
            const z = (k + (c === inn)) % 2 ? 1 : -1;
            this._angle(parts, 'steel', FS, at(z, k), at(-z, k + 1), 0.08, [0, 1, 0], u);
          }
        }
      }
      const [p0, p1] = one ? [cx + 0.9, cx + 2.5] : [-2.4, -0.8], tie = one ? cx + X : p1;                     // the platform's sides; alone, it is tied to the leg beside it
      for (const z of [-0.8, -0.4, 0, 0.4, 0.8]) tube([p0, Y - 1.3, z], [p1, Y - 1.3, z], 0.06);        // platform by the sheaves: open grating
      for (const x of [p0, (p0 + p1) / 2, p1]) tube([x, Y - 1.3, -0.8], [x, Y - 1.3, 0.8], 0.08);
      for (const z of [-0.8, 0.8]) tube([p0, Y - 0.9, z], [p1, Y - 0.9, z], 0.05);                   // its basket rail
      for (const x of [p0, p1]) for (const y of [Y - 0.9, Y - 0.45]) tube([x, y, -0.8], [x, y, 0.8], 0.05);
      for (const x of [p0, p1]) for (const z of [-0.8, 0.8]) tube([x, Y - 1.3, z], [x, Y, z], 0.06);
      for (const z of [-0.8, 0.8]) tube([p0, Y - 0.45, z], [p1, Y - 0.45, z], 0.06);
      if (one) this._strut(parts, 'steel', FS, [p0, Y - 1.42, 0], [tie, Y - 1.42, 0], 0.18);
    } else if (style === 'splitOld') {
      // measured on the photo against its 1.1 m wide T-bar: the mast 5.6 from the rope, on the side away from the empty one
      const x = -g - 5.6, w = 0.95, top = Y + 3.6, y0 = this._footing(parts, FS, 2.4, 2.4, x, 0, 0.1) - 0.1, bar = (a, b, wx, wz = wx, k = 'olive') => this._bar(parts, k, FS, a, b, wx, wz);
      for (const z of [-0.42, 0.42]) box(w, top - y0, 0.12, x, (top + y0) / 2, z, 'olive');             // a rolled H section, its web across the line
      box(0.14, top - y0, 0.8, x, (top + y0) / 2, 0, 'olive');
      box(0.8, 0.5, 0.05, x, top - 0.5, -0.51, 'edge');                                                  // the number plate
      this._strut(parts, 'orange', FS, [x, y0 + 0.1, 0], [x, y0 + 0.1 + Math.min(5, 0.35 * (Y - y0)), 0], 1.35);
      const end = -g + 0.95;
      for (const z of [-0.5, 0.5]) bar([x - 1, Y + 0.3, z], [end, Y + 0.3, z], 0.55, 0.16);              // the arm: two channels past the mast, closed at the end
      box(0.16, 0.55, 1.1, end, Y + 0.3, 0, 'olive');
      for (const u of [0.35, 0.7]) box(0.16, 0.4, 1, x + (end - x) * u, Y + 0.3, 0, 'olive');
      bar([x + 0.4, Y - 3, 0], [x + 3.1, Y + 0.1, 0], 0.3, 0.5);                                         // the brace under it, short of the hangers
      for (const z of [-0.5, 0.5]) bar([x + 0.75, Y + 0.3, z], [x + 0.75, Y - 3.1, z], 0.2, 0.16);
      const d0 = x - 3, d1 = x + 0.7, yd = Y - 3.1;                                                       // the platform behind the mast, level with the brace's foot
      this._box(parts, 'grate', FS, d1 - d0, 0.08, 1.2, (d0 + d1) / 2, yd + 0.12, 0);
      for (const z of [-0.6, 0.6]) bar([d0, yd, z], [d1, yd, z], 0.24, 0.16);
      for (const z of [-0.6, 0.6]) tube([d0, yd, z], [d0, yd + 3.2, z], 0.08, 'olive');
      for (const y of [yd + 1.6, yd + 3.2]) tube([d0, y, -0.6], [d0, y, 0.6], 0.08, 'olive');
      for (const z of [-0.3, 0.3]) tube([x - 0.95, y0, z], [x - 0.95, yd, z], 0.07, 'olive');            // the ladder up to it
      for (let y = y0 + 0.5; y < yd; y += 0.75) tube([x - 0.95, y, -0.3], [x - 0.95, y, 0.3], 0.05, 'olive');
      for (const u of [0.3, 0.7]) tube([x - 0.95, y0 + (yd - y0) * u, 0], [x - 0.4, y0 + (yd - y0) * u, 0], 0.06, 'olive');
    } else {                                                                              // the slim lattice mast, photo 11
      const tube = (a, b, r) => this._tube(parts, 'weathered', FS, a, b, r), box = (w, h, d, x, y, z, k = 'weathered') => this._box(parts, k, FS, w, h, d, x, y, z);
      const y0 = this._footing(parts, FS, 3.8, 3.8, 0, 0, -1), joint = Y - 0.7, segs = Math.max(3, Math.round((joint - y0) / 3)), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const half = (u) => 1.7 - 0.9 * u, c = (u, k) => [C[k % 4][0] * half(u), y0 + (joint - y0) * u, C[k % 4][1] * half(u)];
      const angle = (p, q, w, u, v) => this._angle(parts, 'weathered', FS, p, q, w, u, v);
      for (let k = 0; k < 4; k++) angle(c(0, k), c(1, k), 0.34, [-C[k][0], 0, 0], [0, 0, -C[k][1]]);
      for (let j = 0; j < segs; j++) for (let k = 0; k < 4; k++) {
        const u0 = j / segs, u1 = (j + 1) / segs, f = (j + (k >> 1)) % 2;                   // (opposite faces' diagonals in line)
        const into = [-(C[k][0] + C[(k + 1) % 4][0]) / 2, 0, -(C[k][1] + C[(k + 1) % 4][1]) / 2];
        const lace = (p, q) => this._lace(parts, 'weathered', FS, p, q, 0.2, into);
        lace(c(u1, k), c(u1, k + 1)); lace(f ? c(u0, k) : c(u0, k + 1), f ? c(u1, k + 1) : c(u1, k));
      }
      const a = g - 0.45, top = Y + 2.7;                                                    // a: the arm ends in the wheel frames
      box(1.7, 0.6, 1.4, 0, Y - 0.6, 0);                                                   // the heavy joint on the mast
      box(2 * a, 0.7, 0.55, 0, Y, 0);
      for (const s of [-1, 1]) {
        for (const u of [0.18, 0.42, 0.68, 0.84, 0.99]) box(0.1, 0.86, 0.72, s * u * a, Y, 0);      // stiffeners
        for (const u of [0.55, 0.8]) box(0.5, 0.22, 0.6, s * u * a, Y - 0.5, 0);                     // brackets under it
      }
      box(0.9, 0.45, 0.06, 0, Y - 1.25, -0.95, 'frame');                                              // the number plate
       angle([-0.925 * a, top + 0.18, -0.18], [0.925 * a, top + 0.18, -0.18], 0.38, [0, -1, 0], [0, 0, 1]);
      for (const s of [-1, 1]) {
        angle([s * 0.75 * a, top, 0], [s * 0.45 * a, Y + 0.3, 0], 0.3, [-s, 0, 0], [0, 0, 1]);      // the braces between the two beams
        angle([s * 0.03 * a, top, 0], [s * 0.34 * a, Y + 0.3, 0], 0.25, [s, 0, 0], [0, 0, 1]);
        const x = s * 0.66 * a, w = 0.6;                                                    // a railed platform on the arm
        box(2 * w, 0.1, 1.3, x, Y + 0.5, 0, 'grate');
        for (const dx of [-w, w]) for (const z of [-0.65, 0.65]) tube([x + dx, Y + 0.5, z], [x + dx, Y + 1.5, z], 0.06);
        for (const z of [-0.65, 0.65]) tube([x - w, Y + 1.5, z], [x + w, Y + 1.5, z], 0.06);
      }
    }
  },

  // a small grated work platform hung tilted under a crossarm (at height arm)
  _workPlatform(parts, M, x, y, arm, k = 1, key = 'grate', a = 0.6) {
    const w = 0.9 * k, d = 1.3 * k, z = (d / 2) * Math.cos(a), dy = (d / 2) * Math.sin(a), bar = (p, q, r) => this._strut(parts, key === 'grate' ? 'galv' : key, M, p, q, r);
    this._plank(parts, key, M, [x, y - dy, -z], [x, y + dy, z], w, 0.05);
    for (const s of [-w / 2, w / 2]) bar([x + s, y - dy, -z], [x + s, y + dy, z], 0.1);
    for (const e of [-1, 1]) bar([x - w / 2, y + e * dy, e * z], [x + w / 2, y + e * dy, e * z], 0.1);
    for (const s of [-w / 2, w / 2]) bar([x + s, y + dy, z], [x + s, arm, 0], 0.08);
    bar([x, y - dy, -z], [x, arm, 0], 0.08);
  },

  _liftFrame(parts, M, y, x) {
    for (const sx of [-1, 1]) this._strut(parts, 'galv', M, [sx * x, y, 0], [sx * x * 0.55, y + 1.5, 0], 0.14);
    this._strut(parts, 'galv', M, [-x * 0.55, y + 1.5, 0], [x * 0.55, y + 1.5, 0], 0.14);
  },

  _latticePortal(parts, F, FS, HL, lx, tieY, k = 1) {
    const K = k < 1 ? 'slate' : 'steel', C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const tb = k < 1, gd = tb ? 1.7 : 2.2 * k, Ht = HL + gd;                  // girder depth, tower tops
    const wb = tb ? 0.95 : Math.max(1.8 * k, Ht * 0.08 * k), wt = tb ? 0.65 : 1.0 * k, zb = Math.max(2.2 * k, Ht * 0.1 * k), zt = tb ? 0.65 : 1.2 * k, splay = Ht * (tb ? 0.17 : 0.04);      // (a T-bar's legs spread well out to the ground)
    const segs = Math.max(2, Math.round(Ht / (tb ? 4.2 : 5 * k)));
    const r = (x) => x * (tb ? 0.7 : k);                          // member radius
    const bar = (p, q, rad, u, v) => (tb ? this._angle(parts, K, FS, p, q, Math.max(0.18, rad * 1.6), u, v) : this._tube(parts, K, FS, p, q, rad));
    const UP = [0, 1, 0], DOWN = [0, -1, 0];
    for (const sx of [-1, 1]) {
      const cx = (u) => sx * (lx + splay * (1 - u));
      const base = {}; for (const [a, b] of C) base[a + ',' + b] = this._floor(FS, cx(0) + a * wb, b * zb);
      const at = (u, a, b) => { const g = base[a + ',' + b]; return [cx(u) + a * (wb + (wt - wb) * u), g + (Ht - g) * u, b * (zb + (zt - zb) * u)]; };
      for (const [a, b] of C) {
        bar(at(0, a, b), at(1, a, b), r(0.32), [-a, 0, 0], [0, 0, -b]);
        this._footing(parts, FS, k < 1 ? 0.7 : 1.8 * k + 0.4, k < 1 ? 0.7 : 1.8 * k + 0.4, at(0, a, b)[0], at(0, a, b)[2], k < 1 ? -1 : 0.7);
      }
      for (let j = 0; j < segs; j++) {
        const u0 = j / segs, u1 = (j + 1) / segs;
        for (let c = 0; c < 4; c++) {
          const [a0, b0] = C[c], [a1, b1] = C[(c + 1) % 4];
          const into = a0 === a1 ? [-a0, 0, 0] : [0, 0, -b0];
          const lace = (p, q, rad) => (tb ? this._lace(parts, K, FS, p, q, 0.18, into) : this._tube(parts, K, FS, p, q, rad));
          lace(at(u1, a0, b0), at(u1, a1, b1), r(0.14));
          const f = (j + (tb ? c >> 1 : 0)) % 2;
          lace(f ? at(u0, a0, b0) : at(u0, a1, b1), f ? at(u1, a1, b1) : at(u1, a0, b0), r(0.12));
        }
      }
    }
    // girder between the tower tops, over the ropes: chords on both faces, verticals, alternating diagonals
    const X = lx + wt, yb = HL, yt = Ht, gz = zt, step = tb ? 3 : 2.4 * k;
    for (const y of [yb, yt]) for (const z of [-gz, gz]) bar([-X, y, z], [X, y, z], r(0.24), y === yb ? UP : DOWN, [0, 0, -z]);
    const n = Math.max(6, Math.round((2 * X) / step));
    for (let j = 0; j <= n; j++) {
      const x = -X + (2 * X * j) / n, x2 = -X + (2 * X * (j + 1)) / n;
      for (const z of [-gz, gz]) {
        bar([x, yb, z], [x, yt, z], r(0.12), [1, 0, 0], [0, 0, -z]);
        if (j < n) bar([x, j % 2 ? yb : yt, z], [x2, j % 2 ? yt : yb, z], r(0.1), DOWN, [0, 0, -z]);
      }
      for (const y of [yb, yt]) bar([x, y, -gz], [x, y, gz], r(0.1), [1, 0, 0], y === yb ? UP : DOWN);
    }
    for (const sx of [-1, 1]) for (const z of [-gz, gz]) {        // knee braces from the towers to the girder
      const y0 = yb - 1.6 * k - 0.4, u = y0 / Ht, foot = tb ? lx + splay * (1 - u) - (wb + (wt - wb) * u) : lx - wt;
      bar([sx * foot, y0, z], [sx * (lx - wt - 1.3 * k - 0.4), yb, z], r(0.18), DOWN, [0, 0, -z]);
    }
    if (tb) for (const s of [-1, 1]) {                            // the two dark units hung between the rollers
      this._box(parts, 'dark', FS, 0.45, 0.8, 0.45, s * 2.4, HL - 0.4, 0);
      this._box(parts, 'dark', FS, 1.4, 2.1, 1.1, s * 2.4, HL - 1.8, 0);
      this._box(parts, 'weathered', FS, 1.5, 0.14, 1.2, s * 2.4, HL - 1.2, 0);
    }
    if (tieY > 3) {                                               // lattice tie between the towers
      const u = tieY / Ht, xi = lx + splay * (1 - u) - (wb + (wt - wb) * u), z = zb + (zt - zb) * u;
      for (const y of [tieY - 0.6, tieY + 0.6]) for (const s of [-z, z]) bar([-xi, y, s], [xi, y, s], 0.16, y < tieY ? UP : DOWN, [0, 0, -s]);
      const m = Math.max(4, Math.round((2 * xi) / 2));
      for (let j = 0; j < m; j++) {
        const x0 = -xi + (2 * xi * j) / m, x1 = -xi + (2 * xi * (j + 1)) / m;
        for (const s of [-z, z]) bar([x0, j % 2 ? tieY - 0.6 : tieY + 0.6, s], [x1, j % 2 ? tieY + 0.6 : tieY - 0.6, s], 0.08, DOWN, [0, 0, -s]);
      }
    }
    this._box(parts, 'accent', FS, 0.6 * Math.max(k, 0.6), 0.45 * Math.max(k, 0.6), 0.6 * Math.max(k, 0.6), 0, yt + 0.3, 0);   // obstruction light
  },

  // 3S lattice pylon, after a photo of one: four splayed legs of galvanised tube tapering to a neck,
  // X-braced with rings; a deep box-truss head across both tracks under the saddles; and on the inner
  // side of each track a lattice frame up past the ropes, with a railed platform, the two joined over
  // the middle by a beam braced down to the head. Nothing stands over the ropes: the carriages roll there.
  // FS: pylon frame (y = 0 at the foot, HL = top of the head), ropeUp: rope height above the head top.
  _lattice3s(parts, T, F, FS, HL, ropeUp, slope = 0) {
    const K = 'galv', half = Math.max(...T.ropes.map(Math.abs));
    const hd = 1.9, yN = HL - hd;                                          // head depth, neck height
    // the legs stay clear of the cabins between the tracks as far down as those reach
    const side = T.gauge - this.carrierExtent(T).hw - 0.8, nx = Math.min(2.4, side * 0.55), nz = 2.2;
    const deep = this.hangOf(T) + this.carrierLead(T) * 0.6;
    const bx = Math.min(Math.max(4.5, HL * 0.2), nx + (side - nx) * Math.max(1, yN / deep)), bz = Math.max(3.8, HL * 0.15);
    // each leg runs from its own footing, wherever the ground is there; the rings start level above the highest one
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], y0 = C.map(([sx, sz]) => this._footing(parts, FS, 2.6, 2.6, sx * bx, sz * bz, 0.8) - 0.1), yR = Math.max(0, ...y0);
    const legAt = (y, c) => { const u = (y - y0[c]) / (yN - y0[c]); return [C[c][0] * (bx + (nx - bx) * u), y, C[c][1] * (bz + (nz - bz) * u)]; };
    for (let c = 0; c < 4; c++) this._tube(parts, K, FS, legAt(y0[c], c), legAt(yN, c), 0.42);
    const segs = Math.max(2, Math.round((yN - yR) / 8)), level = (k, c) => legAt(k ? yR + ((yN - yR) * k) / segs : y0[c], c);
    for (let k = 0; k < segs; k++) for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4;
      this._tube(parts, K, FS, level(k + 1, c), level(k + 1, d), 0.2);                 // ring
      this._tube(parts, K, FS, level(k, c), level(k + 1, d), 0.16);                    // X bracing
      this._tube(parts, K, FS, level(k, d), level(k + 1, c), 0.16);
    }
    // head: a box truss from one track's outer girder to the other's
    // ends just past the outer saddle posts: the cabins' hangers swing round outside them
    const X = T.gauge + half + 0.35, zd = 0.9, yT = HL;
    // deep between the tracks, thin where the cabins pass under it
    const yB = (x) => yT - hd + (hd - 0.7) * clamp((Math.abs(x) - side * 0.6) / (side * 0.4 + 0.6), 0, 1);
    for (const z of [-zd, zd]) this._tube(parts, K, FS, [-X, yT, z], [X, yT, z], 0.25);   // top chords
    const nb = Math.max(4, Math.round((2 * X) / 2.6));
    for (let k = 0; k <= nb; k++) {
      const x = -X + (2 * X * k) / nb, x2 = -X + (2 * X * (k + 1)) / nb;
      for (const z of [-zd, zd]) {
        this._tube(parts, K, FS, [x, yB(x), z], [x, yT, z], 0.15);
        if (k < nb) this._tube(parts, K, FS, [x, yB(x), z], [x2, yB(x2), z], 0.22);        // bottom chord                         // verticals
        if (k < nb) this._tube(parts, K, FS, [x, k % 2 ? yB(x) : yT, z], [x2, k % 2 ? yT : yB(x2), z], 0.13);   // diagonals
      }
      for (const y of [yB(x), yT]) this._tube(parts, K, FS, [x, y, -zd], [x, y, zd], 0.14);    // cross members
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1])                                    // knee braces from the neck out under the head
      this._tube(parts, K, FS, [sx * nx, yN - 4, sz * nz], [sx * side * 0.9, yB(side * 0.9), sz * zd], 0.22);
    // lifting gantry over the ropes (like the gondola heads, but in lattice as on the photos): a lattice
    // post on the inner side of each track, up well clear of the carriages, carrying a box-truss top
    // beam that reaches out over both tracks, with knee braces under its overhangs, hoist brackets at
    // its ends right over the ropes, a railed deck on top and the obstruction light.
    const xi = T.gauge - half - 3.6, fw = 0.8, fz = 2.1, yF = yT + ropeUp + 6.5 + slope * 6,   // higher on a steep line, where a carriage's leading end comes up under it
      bd = 1.6, yb = yF - bd;
    const XT = T.gauge + half + 0.9;                                                       // top beam reaches past the outer ropes
    for (const sx of [-1, 1]) {
      const cx = sx * xi;
      for (const ox of [-fw, fw]) for (const oz of [-fz, fz]) this._tube(parts, K, FS, [cx + ox, yT, oz], [cx + ox, yb, oz], 0.2);
      for (let y = yT, k = 0; y < yb - 0.5; y += 2.4, k++) {
        const y2 = Math.min(yb, y + 2.4);
        for (const oz of [-fz, fz]) this._tube(parts, K, FS, [cx - fw, k % 2 ? y : y2, oz], [cx + fw, k % 2 ? y2 : y, oz], 0.1);
        for (const ox of [-fw, fw]) this._tube(parts, K, FS, [cx + ox, y2, -fz], [cx + ox, y2, fz], 0.1);
        for (const ox of [-fw, fw]) this._tube(parts, K, FS, [cx + ox, k % 2 ? y : y2, -fz], [cx + ox, k % 2 ? y2 : y, fz], 0.08);
      }
      this._tube(parts, K, FS, [cx - sx * fw, yb - 1, 0], [sx * 1.2, yT, 0], 0.18);           // brace down to the head centre
      // knee braces from the post out under the overhang (above the carriages, which roll on the ropes)
      for (const oz of [-fz, fz]) {
        this._tube(parts, K, FS, [cx + sx * fw, yb - 3.2, oz], [sx * (T.gauge + half), yb, oz], 0.16);
        this._tube(parts, K, FS, [cx + sx * fw, yb - 3.2, oz], [sx * (T.gauge - half), yb, oz], 0.1);
      }
      // hoist brackets at the beam ends, right over the two track ropes of this track
      for (const ox of [-half, half]) this._box(parts, 'steel', FS, 0.5, 0.8, fz * 2 + 0.4, sx * (T.gauge + ox), yb - 0.45, 0);
    }
    // box-truss top beam: four chords, verticals and alternating diagonals on both faces and on top
    for (const y of [yb, yF]) for (const oz of [-fz, fz]) this._tube(parts, K, FS, [-XT, y, oz], [XT, y, oz], 0.24);
    const nt = Math.max(6, Math.round((2 * XT) / 2.4));
    for (let k = 0; k <= nt; k++) {
      const x = -XT + (2 * XT * k) / nt, x2 = -XT + (2 * XT * (k + 1)) / nt;
      for (const oz of [-fz, fz]) {
        this._tube(parts, K, FS, [x, yb, oz], [x, yF, oz], 0.12);
        if (k < nt) this._tube(parts, K, FS, [x, k % 2 ? yb : yF, oz], [x2, k % 2 ? yF : yb, oz], 0.1);
      }
      for (const y of [yb, yF]) this._tube(parts, K, FS, [x, y, -fz], [x, y, fz], 0.1);
      if (k < nt) this._tube(parts, K, FS, [x, yb, k % 2 ? -fz : fz], [x2, yb, k % 2 ? fz : -fz], 0.08);
    }
    // deck on top with railings along both sides and across the ends
    this._box(parts, 'grate', FS, XT * 2, 0.15, fz * 2 + 0.6, 0, yF + 0.1, 0);
    const rz = fz + 0.3;
    for (const oz of [-rz, rz]) {
      this._tube(parts, K, FS, [-XT, yF + 1.2, oz], [XT, yF + 1.2, oz], 0.05);
      for (let k = 0; k <= nt; k += 2) { const x = -XT + (2 * XT * k) / nt; this._tube(parts, K, FS, [x, yF, oz], [x, yF + 1.2, oz], 0.05); }
    }
    for (const sx of [-1, 1]) this._tube(parts, K, FS, [sx * XT, yF + 1.2, -rz], [sx * XT, yF + 1.2, rz], 0.05);
    this._tube(parts, K, FS, [0, yF, 0], [0, yF + 4, 0], 0.08);                                    // antenna mast
    this._box(parts, 'accent', FS, 0.6, 0.45, 0.6, 0, yF + 0.5, 0);                               // obstruction light
  },

  station(parts, l, node, s, drive, rotY, P) {
    const T = l.T, a = l.a, x = a.x + P.ux * s, z = a.z + P.uz * s;
    const F = new THREE.Matrix4().makeRotationY(rotY).premultiply(new THREE.Matrix4().makeTranslation(x, this.level(l, drive ? 'a' : 'b'), z));
    const o = drive ? -1 : 1, H = (!drive && T.topH) || this.stationH(T), g = T.gauge, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs));
    const accent = 'accent';
    this._dy = T.model === 'poma' ? null : this._ropeOff(P, a, !drive);
    if (T.model === 'poma') {
      // after photos. Each line: [bullwheel centre x, its radius, the uphill rope's x]. On a dual Poma
      // each line's bullwheel takes its inner (uphill) and outer (return) rope. The rope is low here.
      const r2 = T.dual ? T.ropes[1] / 2 : 0, Hs = POMA_STATION_H;
      const lines = T.dual ? [[-(g + r2), r2, -g], [g + r2, r2, g]] : [[0, g, -g]];
      if (node.vis) node.vis.visible = false;                // an open station: no node disc on the snow
      const drawn = [false, true].map((ret) => this.pomaRopeLine(P, a, 0, ret).map((p) => [(p.x - a.x) * P.ux + (p.z - a.z) * P.uz, p.y - node.y]));
      const rope = (ret, d) => {
        const L = drawn[+ret], k = Math.max(1, L.findIndex((q) => q[0] >= d)), [s0, y0] = L[k - 1], [s1, y1] = L[k];
        return y0 + ((y1 - y0) * (d - s0)) / Math.max(0.01, s1 - s0);
      };
      const mag = drive && P.drive;
      // the top wheel floats, so it lies in the plane of its ropes as they come up to it (m per m)
      const tilt = drive ? 0 : clamp([false, true].reduce((t, ret) => t + (rope(ret, P.hl) - rope(ret, P.hl - 4)) / 8, 0), 0, 0.6);
      if (!drive) l.topTilt = tilt;
      if (mag) this._pomaDrive(parts, F, lines, T, P, node.y); else if (drive) this._pomaColumn(parts, F, o, lines, Hs, T, rope); else this._pomaReturn(parts, F, o, lines, Hs, tilt);
      if (this._loopWheels) for (const [cx, r] of lines) this._loopWheels.push({ F, R: r, x: cx, y: mag ? mag.top - node.y : Hs + 2 * tilt, z: o * 2, tilt });
      this._pomaBoarding(parts, F, o, drive, lines.map((q) => q[2]), mag ? 12.5 : 10);
      if (drive) this._entry(parts, F, l, this.way(l));
      return;
    }
    if (T.kind === 'surface') {
      if (node.vis) node.vis.visible = false;                // an open station, like the Poma's
      this._tbarStation(parts, P.swap ? F.clone().multiply(MIRROR) : F, o, H, g, drive, this.stationStyle(l), l);
      if (drive) this._entry(parts, F, l, this.way(l));
      return;
    }
    const way = this.way(l, !drive);
    this._entry(parts, F, l, way, drive || !!T.enclosed);
    if (T.kind === 'tram') return this.tramStation(this._recolored(parts, this.stationStyle(l), T), F, T, o, drive, this.stationStyle(l));
    if (T.station3d === 'fixed') {
      // fixed-grip: open bullwheel on a column, small canopy, wooden loading deck, operator hut
      this._floorSlab(parts, 'concrete', F, T, o, -g - 5, g + 5, -0.6, 0.6, -6, 10);
      this._cyl(parts, 'steel', F, 1.4, 1.8, H + 1, 0, -0.5, o * 3, 12);
      this._bullwheel(parts, F, g, 0, H, o * 3);
      this._box(parts, 'roof', F, g * 2 + 7, 0.6, 12, 0, H + 3.2, o * 3, 0.0);
      this._box(parts, accent, F, g * 2 + 7.4, 0.9, 12.4, 0, H + 2.6, o * 3);
      for (const sx of [-1, 1]) this._strut(parts, 'steel', F, [sx * (g + 2.5), 0, o * 3], [sx * (g + 2.5), H + 3, o * 3], 0.6);
      this._deckOn(parts, F, T, o, g + 2.7, -14, -0.8, 0.6, way.gap);                     // loading deck at the chairs' footrests
      this._operatorHut(parts, F, g + 9, -o * 4);
      if (drive) {                                       // motor, gearbox and brake on a railed deck over the wheel
        this._box(parts, 'grate', F, 5, 0.2, 6.4, 0, H + 0.75, o * 3);
        this._box(parts, 'accent', F, 1.8, 1.5, 1.8, 0, H + 1.6, o * 3); this._tube(parts, 'dark', F, [0, H + 1.6, o * 3.9], [0, H + 1.6, o * 5.9], 0.7);
        this._tube(parts, 'galv', F, [0, H + 1.6, o * 0.9], [0, H + 1.6, o * 2.1], 0.35); this._tube(parts, 'galv', F, [0, H + 1.6, o * 1.3], [0, H + 1.6, o * 1.5], 0.8);
      }
      return;
    }
    // detachable / gondola terminal: concrete plinth, columns, glass walls, gabled roof, bullwheel inside
    const big = T.big;
    const W = (g + ext) * 2 + 12, L = this.hallL(T), zc = o * (L / 2 - 8), c = this.turnAt(T);
    const style = this.coverOf(l);
    if (T.saddles) this._mouthPier(parts, F, T, o, this._dy);
    if (style !== 'classic') {
      this._shell(this._recolored(parts, this.stationStyle(l), T), F, T, style, o, -8, L - 8, { front: true, back: false, gap: way.gap, door: way.dx });
      this._haulWheel(parts, F, T, o, style);
      this._core(parts, F, T, o, c, drive, ['building', 'wedge'].includes(style) ? this.deckY(T) - 0.8 : null);
      return;
    }
    this._hall(parts, F, T, W, L, zc, o, way.gap);
    this._haulWheel(parts, F, T, o, 'classic');
    this._core(parts, F, T, o, c, drive, 1.2);
    this._deckOn(parts, F, T, o, Math.max(W / 2 - 1.2, g + this.carBox(T.model).hw + 0.5), -6, L - 10, 1.2, way.gap);                                              // boarding deck at the carriers' floor
    if (drive) {
      this._box(parts, 'wall', F, W * 0.7, 8, 12, 0, 4, zc + o * (L / 2 + 6));                                 // machine house
      this._box(parts, 'accent', F, W * 0.7 + 0.6, 1, 12.6, 0, 8.2, zc + o * (L / 2 + 6));
      this._box(parts, 'roof', F, W * 0.7 + 1, 0.6, 13, 0, 8.9, zc + o * (L / 2 + 6));
      this._box(parts, 'dark', F, 2.4, 2.4, 0.3, W * 0.2, 3.5, zc + o * (L / 2 + 12.2));                       // window
    }
  },

  // What stands in the middle of a detachable lift's station: the bullwheel's pedestal with the red gearbox and the motor
  // (or, at the return end, the tensioning cylinder), and columns with crossbeams carrying the tyre beams (base: the
  // floor they stand on; null: the cover's own girder and columns do that). 3S cabins turn round a concrete disc.
  _core(parts, F, T, o, c, drive, base, cols = c > 28 ? [1.5, c * 0.36, Math.min(c * 0.72, c - this.wheelR(T) - 1.6)] : [1.5, c * 0.55]) {
    const H = this.stationH(T), g = T.gauge, y = H + this.wheelDY(T), funi = T.model === 'funitel', box = (key, w, h, d, x, y0, z) => this._box(parts, key, F, w, h, d, x, y0, o * z);
    if (T.saddles) {
      const r = g - 2.3, by = base == null ? this.deckY(T) : base;
      this._cyl(parts, 'concrete', F, r, r, 0.9, 0, y - 2.6, o * c, 40); this._cyl(parts, 'concrete', F, r - 0.6, r - 2.6, 0.9, 0, y - 3.5, o * c, 40);
      this._box(parts, 'concrete', F, 4.4, y - 3.4 - by, 4.4, 0, (y - 3.4 + by) / 2, o * c);
    } else if (base != null && !funi) this._box(parts, 'frame', F, 1.7, y - 2.4 - base, 1.7, 0, (y - 2.4 + base) / 2, o * c);
    const yg = y - (T.saddles ? 0.9 : 1.6);
    if (funi);                                                       // (its machines are in the basement)
    else if (drive) {
      this._cyl(parts, 'marker', F, 0.95, 1.1, 1.5, 0, yg - 0.75, o * c, 18); this._cyl(parts, 'marker', F, 1.25, 1.25, 0.22, 0, yg + 0.4, o * c, 18);
      this._tube(parts, 'marker', F, [0, yg, o * (c - 0.8)], [0, yg, o * (c - 1.9)], 0.62);
      this._tube(parts, 'frame', F, [0, yg, o * (c - 1.9)], [0, yg, o * (c - 4.5)], 0.85); this._tube(parts, 'dark', F, [0, yg, o * (c - 4.5)], [0, yg, o * (c - 4.75)], 0.9);
      box('dark', 0.7, 0.45, 0.9, 0, yg + 0.95, c - 3.2);
      box('pad', 1.3, 0.35, 4.6, 0, yg - 1.05, c - 2.8);                                             // their blue bed
    } else {
      this._tube(parts, 'galv', F, [0, yg, o * (c - 0.9)], [0, yg, o * (c - 3.4)], 0.22); this._tube(parts, 'marker', F, [0, yg, o * (c - 3.4)], [0, yg, o * (c - 6.6)], 0.42);
      for (const sx of [-1, 1]) box('galv', 0.3, 0.4, 7.4, sx * 0.95, yg - 0.5, c - 3.2);            // the carriage's rails
    }
    if (base == null) return;
    const yb = H + (T.saddles ? 2.5 : funi ? 1.95 : 1.62), reach = g - 0.3;
    for (const w of cols) {
      this._cyl(parts, 'steel', F, 0.55, 0.62, yb - base, 0, base, o * w, 16); this._cyl(parts, 'steel', F, 1.05, 1.05, 0.15, 0, base, o * w, 16);
      box('steel', 2 * reach, 0.42, 0.5, 0, yb + 0.05, w); box('steel', 2 * reach, 0.1, 0.9, 0, yb + 0.28, w);
      for (const sx of [-1, 1]) this._strut(parts, 'steel', F, [sx * 0.4, yb - 1.9, o * w], [sx * (reach * 0.45), yb - 0.1, o * w], 0.28);
    }
  },
  // a boarding deck in an open hall: at the carriers' floor on posts, leaving a slot for cabins; steps up to it, a railing round it
  _deckOn(parts, F, T, o, hw, w0, w1, floor, gap, bends = this.turnAt(T)) {
    const y = this.deckY(T), g = T.gauge, half = T.enclosed ? this.carBox(T.model).hw + 0.35 : 0;
    this._floorSlab(parts, 'wood', F, T, o, -hw, hw, y - 0.35, y, w0 + 2, w1);
    for (const sx of [-1, 1]) {
      for (let w = w0 + 3; w <= w1; w += 5) { const y0 = Math.min(floor, this._floor(F, sx * (hw - 0.18), o * w)); this._strut(parts, 'frame', F, [sx * (hw - 0.18), y0, o * w], [sx * (hw - 0.18), y - 0.35, o * w], 0.35 + Math.max(0, -y0 - 4) * 0.03); }
      this._deckRail(parts, F, sx * (hw - 0.15), y, o * (w0 + 3), o * w1, gap);
      if (half) for (const i of [-half, half]) this._strut(parts, 'edge', F, [sx * g + i, y + 0.02, o * (w0 + 3)], [sx * g + i, y + 0.02, o * bends], 0.1);
    }
  },

  // a railing along a deck's side, open where people come in
  _deckRail(parts, F, x, y, z0, z1, gap) {
    if (z0 > z1) [z0, z1] = [z1, z0];
    for (const [a, b] of gap && gap.s * x > 0 ? [[z0, gap.z0], [gap.z1, z1]] : [[z0, z1]]) {
      const n = Math.ceil((b - a) / 4.5); if (b - a < 1) continue;
      for (let k = 0; k <= n; k++) { const z = a + ((b - a) * k) / n; this._strut(parts, 'galv', F, [x, y, z], [x, y + 1.1, z], 0.1); }
      for (const h of [0.55, 1.1]) this._strut(parts, 'galv', F, [x, y + h, a], [x, y + h, b], 0.1);
    }
  },

  // the parts list with a tramway or 3S style's own materials
  _recolored(parts, style, T) {
    const m = T.model === 'cabin3s' ? { austria: { stone: 'concrete' } }[style] : { austria: { accent: 'galv' }, zermatt: { roof: 'slab', accent: 'concrete' } }[style];
    return m ? { add: (key, g, F) => parts.add(m[key] || key, g, F) } : parts;
  },

  // T-bar stations (doppel is drawn with the ones after photos, below). lattice: the bullwheel in an open lattice
  // tower with the motor on a deck under it, a wooden hut. tatra: a plain tube frame straddling the wheel.
  _tbarStation(parts, F, o, H, g, drive, style, l) {
    const zc = o * (['lattice', 'tatra', 'legs'].includes(style) ? 6 : 2), tube = (a, b, r = 0.45, k = 'galv') => this._tube(parts, k, F, a, b, r), back = TBAR_BACK[style];
    if (style === 'kupfer') this._kupferStation(parts, F, o, H, g, drive, l, back);
    else if (back) this._tbarFrame(parts, F, o, H, g, drive, style, l, back); else this._bullwheel(parts, F, g, 0, H, zc, style === 'legs' ? 'yellow' : undefined);
    const sd = l.profileP && l.profileP.swap ? -1 : 1, COL = { x: 2.1, z: 0.2, r: 0.62 };       // legs: the empty rope's side, where its column and hut stand
    if (back) ; else if (style === 'legs') {          // after photos: a green frame on four spread legs under the wheel
      // four plates with an arch cut out of each, meeting in the legs, under a wide top plate. Bars hang down to H - 5.3 and come within
      // 3.1 of the axle: the legs stay inside that up there and curve out below it
      const yT = H - 2.4, yA = yT - 1.1, yS = yA - 1.5;      // (the arch's top, and where it starts)
      const half = (y, w) => { const t = Math.pow((yT - y) / H, 1.7); return w ? 1.55 + 1.55 * t : 1.95 + 1.75 * t; };
      const y0 = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => { const y = this._floor(F, a * 3.2, zc + b * 2.6); return this._footing(parts, F, 1.2, 1.2, a * (half(y, 0) - 0.3), zc + b * (half(y, 1) - 0.3), 0.2); }))) - 0.1;      // (each block under its leg, on a slope too)
      const ys = [...Array.from({ length: 12 }, (_, i) => y0 + (yS - y0) * i / 12), ...Array.from({ length: 11 }, (_, i) => yS + (yA - yS) * Math.sin(i * Math.PI / 20)), yT], N = ys.length - 1, P = [];
      const quad = (a, b, c, d, n) => { const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), f = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0; P.push(...(f ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat()); };
      for (const w of [0, 1]) for (const f of [-1, 1]) for (const e of [-1, 1]) {      // w: the plate's own direction, across or along; f: which of the two; e: its left or right leg
        const open = (y) => y > yA - 1e-6 ? 0 : (half(y, w) - 0.55) * (y < yS ? 1 : Math.sqrt(1 - ((y - yS) / (yA - yS)) ** 2));
        const pt = (y, u, d) => { const v = f * (half(y, 1 - w) - d); return w ? [v, y, zc + e * u] : [e * u, y, zc + v]; }, out = w ? [f, 0, 0] : [0, 0, f], side = w ? [0, 0, -e] : [-e, 0, 0];
        for (let i = 0; i < N; i++) {
          const [a, b] = [ys[i], ys[i + 1]], A = open(a), B = open(b), oa = half(a, w), ob = half(b, w);
          quad(pt(a, A, 0), pt(a, oa, 0), pt(b, ob, 0), pt(b, B, 0), out); quad(pt(a, A, 0.35), pt(a, oa, 0.35), pt(b, ob, 0.35), pt(b, B, 0.35), out.map((v) => -v));
          if (A) quad(pt(a, A, 0), pt(a, A, 0.35), pt(b, B, 0.35), pt(b, B, 0), side.map((v, j) => v - (j === 1 ? 0.5 : 0)));
        }
      }
      const legs = new THREE.BufferGeometry(); legs.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); legs.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); legs.computeVertexNormals(); parts.add('sage', legs, F);
      this._box(parts, 'sage', F, 4.5, 0.4, 3.6, 0, yT, zc); this._box(parts, 'sage', F, 3.4, 1.7, 2.6, 0, yT + 1, zc);      // the plate and the gearbox housing
      this._cyl(parts, 'sage', F, 0.55, 0.7, H - yT - 1.8, 0, yT + 1.8, zc, 14);
      const yb = H * 0.2, xb = half(yb, 0) - 0.3, zb = half(yb, 1) - 0.2;
      for (const sz of [-1, 1]) this._box(parts, 'sage', F, 2 * xb, 0.6, 0.3, 0, yb, zc + sz * zb);                       // a beam between the legs, front and back
      if (drive) {                                                    // on two bearers: the rounded grey housing, the blue motor beside it
        for (const x of [-1.4, -0.25, 1]) this._box(parts, 'sage', F, 0.35, 0.35, 2 * zb, sd * x, yb + 0.1, zc);
        const r = 0.6, w = 1.03, h = 2.25, S = new THREE.Shape(); S.moveTo(-w, 0); S.lineTo(w, 0); S.lineTo(w, h - r); S.quadraticCurveTo(w, h, w - r, h); S.lineTo(r - w, h); S.quadraticCurveTo(-w, h, -w, h - r);
        const G = new THREE.ExtrudeGeometry(S, { depth: 1.6, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 6 }); G.translate(-sd * 0.7, yb + 0.4, zc - 0.8); parts.add('frame', G, F);
        const m = (x0, x1, q, k) => this._tube(parts, k, F, [sd * x0, yb + 1.2, zc], [sd * x1, yb + 1.2, zc], q);
        m(0.4, 0.7, 0.25, 'galv'); m(0.65, 1.65, 0.55, 'blue'); m(1.65, 1.8, 0.4, 'blue'); for (const x of [0.72, 0.98, 1.24, 1.5]) m(x, x + 0.1, 0.62, 'blue');
        this._box(parts, 'blue', F, 0.8, 0.5, 0.9, sd * 1.15, yb + 0.5, zc);
      }
      { const z = o * COL.z, y = this._footing(parts, F, 2, 2, COL.x * sd, z, 0.2) - 0.1; this._cyl(parts, 'sage', F, COL.r, COL.r, H + 0.3 - y, COL.x * sd, y, z, 20); }      // beside the stand, inside the ropes: the column that carries the rollers
      const ring = (k) => { const a = (k / 36) * 2 * Math.PI; return [Math.cos(a) * (g - 0.5), H - 0.95, zc + Math.sin(a) * (g - 0.5)]; };
      for (let k = 0; k < 36; k++) tube(ring(k), ring(k + 1), 0.13, 'edge');                  // the guard ring under the wheel
      for (let k = 0; k < 36; k += 6) tube(ring(k), [Math.cos((k / 18) * Math.PI) * 1.7, H - 0.95, zc + Math.sin((k / 18) * Math.PI) * 1.35], 0.08, 'edge');
    } else if (style === 'lattice') {
      // a solid mast under the rollers: upright on the shaft side, sloping towards the line, on a flared foot; a heavy head
      // from it back to the wheel's axle
      const y = this._footing(parts, F, 3.6, 5.2, 0, o * 1.2, 0.3), top = H - 0.9;
      const block = (y0, y1, hx, z0, z1) => {                              // hx, z0 (line side), z1 (shaft side): at [foot, top]
        const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const j = p.getY(i) > 0 ? 1 : 0, far = p.getZ(i) * o > 0;
          p.setXYZ(i, Math.sign(p.getX(i)) * hx[j], j ? y1 : y0, o * (far ? z1[j] : z0[j]));
        }
        g.computeVertexNormals(); parts.add('galv', g, F);
      };
      block(y, y + 0.7, [1.4, 1.3], [-1.25, -1.05], [2.95, 2.85]); block(y + 0.7, y + 2, [1.3, 0.92], [-1.05, -0.15], [2.85, 2.55]); block(y + 2, top, [0.92, 0.7], [-0.15, 0.9], [2.55, 2.55]);
      this._box(parts, 'steel', F, 2.1, 0.7, zc * o - 0.2, 0, top + 0.25, o * (zc * o + 1) / 2); this._cyl(parts, 'steel', F, 0.45, 0.45, 0.9, 0, H - 0.45, zc, 14);
      if (drive) {
        const yd = y + 1.8, zs = o * 3.5, x = g + 8.5, w = 8, gy = [-1, 1].flatMap((a) => [-1, 1].map((b) => this._floor(F, x + a * w / 2, o * 9.5 + b * 7.5))), low = Math.min(...gy) - 0.6, f = Math.max(...gy) + 0.3, roof = Math.max(H + 0.1, f + 6.5), g0 = this._floor(F, x - w / 2, o * 13);
        this._strut(parts, 'dark', F, [0, yd, zs], [0, top, zs], 0.55);                                                                                // the upright shaft
        this._box(parts, 'dark', F, 1.4, 1.3, 1.5, 0, yd, zs); this._box(parts, 'dark', F, 1.3, 1, 1.5, 0, top - 0.3, zs);                              // its gearboxes
        const ex = x - w / 2, ez = o * 9, on = (t) => [ex * t, yd, zs + (ez - zs) * t];
        this._strut(parts, 'rust', F, on(0), on(1.07), 0.55);                                                                                             // and the shaft from the house
        for (const t of [0.15, 0.55]) this._strut(parts, 'slate', F, on(t), on(t + 0.07), 1.1);
        this._strut(parts, 'slate', F, [on(0.58)[0], f - 0.6, on(0.58)[2]], [on(0.58)[0], yd - 0.4, on(0.58)[2]], 0.5);                                 // a bearing post
        this._box(parts, 'mint', F, w, roof - low, 15, x, (roof + low) / 2, o * 9.5);
        this._box(parts, 'roof', F, w + 2.4, 0.3, 17.4, x, roof + 0.7, o * 9.5, 0, 0.12);                                                                  // its one roof slope, hanging well over
        for (let k = -4; k <= 4; k++) this._box(parts, 'darkwood', F, 1.3, 0.3, 0.35, x - w / 2 - 0.5, roof, o * 9.5 + k * 1.95);                             // rafter ends
        const face = x - w / 2 - 0.06;                                                                                                                  // towards the mast: the big doors, a shutter
        this._box(parts, 'darkwood', F, 0.12, 6.6, 5, face, g0 + 3.3, o * 13); this._box(parts, 'shell', F, 0.05, 6.6, 0.25, face - 0.08, g0 + 3.3, o * 13);
        this._box(parts, 'sage', F, 0.1, 3.2, 3, face, g0 + 3.8, o * 5.5);
      }
    } else if (style === 'tatra') {
      const x = g + 2.1, yT = H + 2;
      for (const sz of [-1, 1]) {
        for (const sx of [-1, 1]) { const y = this._footing(parts, F, 1.2, 1.2, sx * x, zc + sz * 1.6, 0.2); tube([sx * x, y - 0.1, zc + sz * 1.6], [sx * x, yT, zc + sz * 1.6]); }
        tube([-x, yT, zc + sz * 1.6], [x, yT, zc + sz * 1.6]);
      }
      for (const sx of [-1, 1]) tube([sx * x, yT, zc - 1.6], [sx * x, yT, zc + 1.6]);
      this._box(parts, 'galv', F, 1.2, 0.3, 3.4, 0, yT, zc);
      this._strut(parts, 'dark', F, [0, yT, zc], [0, H, zc], 0.4);
      if (drive) this._box(parts, 'accent', F, 1.4, 1.1, 2.2, 0, yT + 0.7, zc);
    }
    if (['lattice', 'tatra', 'legs'].includes(style)) {                 // rollers where the ropes leave the wheel
      const K = { legs: 'sage' }[style] || 'galv', bx = g + this._frameSide(l.T, 0) * 0.55, yb = H + 2.7, z = o * -0.2;
      const dy = this._dy, under = dy(-6) < (drive ? -0.5 : 0), yAt = (q) => H + dy(o * q);
      const t = { mode: under ? 'support' : 'hold', r: style !== 'tatra' ? 0.38 : 0.62, wheelS: (style !== 'tatra' ? [-1.5, -0.7, 0.1, 0.9] : [-0.9, 0.5]).map((d) => o * d).sort((a, b) => a - b), yAt, slopeAt: (q) => (yAt(q + 0.3) - yAt(q - 0.3)) / 0.6 };
      this._battery(parts, F, l, t);
      if (style === 'lattice' && !under) for (const s of [-1, 1]) for (const q of t.wheelS) this._tube(parts, 'marker', F, [s * g - 0.28 * s, yAt(q) + t.r, q], [s * g + 0.28 * s, yAt(q) + t.r, q], t.r * 0.4);
      const yp = this._balAt(t.bal[t.mode], 0)[1], yr = style === 'lattice' ? yp + 0.45 : yb, bar = (a, b, w) => this._bar(parts, K, F, a, b, w, w);
      if (style === 'legs') { const e = g - 0.75, ya = H - 0.1; bar([-e, ya, z], [e, ya, z], 0.7); for (const s of [-1, 1]) { bar([s * (e - 0.15), ya, z], [s * (e - 0.15), yp, z], 0.3); bar([s * (e - 0.3), yp, z], [s * bx, yp, z], 0.3); } }      // one arm off the column at the height of the ropes, the wheels at its ends
      else { for (const s of [-1, 1]) bar([s * bx, yp, z], [s * bx, yr, z], 0.3); bar([-bx - 0.3, yr, z], [bx + 0.3, yr, z], 0.45); }
      if (style === 'lattice') bar([0, H - 0.9, o * 0.9], [0, yr, z], 0.7);                       // straight off the mast's head
      else if (style === 'tatra') for (const sx of [-1, 1]) bar([sx * (g + 2.1), H + 2, zc - o * 1.6], [sx * bx, yb, z], 0.35);
    }
    this._mat(parts, drive ? 'rubber' : 'grate', F, 4.2, -g, drive ? 0 : -o, (drive ? 0 : -o) - o * 10);     // where the riders start or get off
    if (!drive || style === 'kupfer' || style === 'beam' || style === 'frame' || style === 'lattice') return;      // (those have their own hut)
    const legs = style === 'legs', k = style === 'doppel' ? 1.7 : 1, hx = legs ? sd * (g + 4.4) : -g - 9 - (k - 1) * 4, hz = legs ? zc : style === 'doppel' ? -o * 2 : -4, y = this._footing(parts, F, 5.4 * k, 4.8 * k, hx, hz, 0.25);
    const wall = legs ? 'darkwood' : ['doppel', 'lattice', 'diesel'].includes(style) ? 'wood' : 'wall';
    if (legs) {                                                    // the split lift's: as tall as the empty bars passing beside it allow, one roof sloping away from the station
      const S = new THREE.Shape([[-2.5, -0.1], [2.5, -0.1], [2.5, 3.6], [-2.5, 4.5]].map((q) => new THREE.Vector2(...q))), G = new THREE.ExtrudeGeometry(S, { depth: 4.4, bevelEnabled: false });
      if (sd < 0) G.rotateY(Math.PI).translate(0, 0, 4.4);
      G.translate(hx, y, hz - 2.2); parts.add(wall, G, F);
      this._box(parts, 'glass', F, 0.06, 1.2, 1.6, hx - sd * 2.53, y + 2.6, hz);
      return void this._box(parts, 'roof', F, 5.9, 0.25, 5.4, hx, y + 4.18, hz, 0, -sd * Math.atan(0.18));
    }
    const up = style === 'doppel' ? 3 : 0;
    if (up) this._box(parts, 'darkwood', F, 5 * k, up, 4.4 * k, hx, y + up / 2, hz);
    this._box(parts, wall, F, 5 * k, 3 * k, 4.4 * k, hx, y + up + 1.45 * k, hz);
    this._box(parts, 'glass', F, 0.06, 1.1 * k, 2.8 * k, hx + (legs ? -2.53 : 2.53 * k), y + up + 1.8 * k, hz);
    if (style === 'mast') this._box(parts, 'accent', F, 5.6, 0.45, 5, hx, y + 3.15, hz);
    else {
      for (const sx of [-1, 1]) this._box(parts, style === 'doppel' ? 'slate' : 'roof', F, 3.2 * k, 0.2 * k, 5.4 * k, hx + sx * 1.35 * k, y + up + 3.6 * k, hz, 0, -sx * 0.5);
      const yw = y + up + 2.93 * k, G = new THREE.ExtrudeGeometry(new THREE.Shape([[-2.5 * k, yw], [2.5 * k, yw], [0, yw + 1.27 * k]].map((q) => new THREE.Vector2(...q))), { depth: 4.4 * k, bevelEnabled: false });      // the gables
      G.translate(hx, 0, hz - 2.2 * k); parts.add(wall, G, F);
    }
  },

  // Four more T-bar stations, each after a photo. The bullwheel stands c m back from the node, where the rope starts to climb:
  // there the station's own sheave trains hold it. mast: a galvanised head on one tapered concrete column, a red drive frame
  // over the wheel, a ring that keeps the hangers off. beam: two box beams, a ringed wheel over its gear housing, turned by a
  // shaft from the hut. diesel: a sheet-metal engine house on a deck over the wheel, two leaning legs, a lattice column, the
  // tank. frame: a deck on two round columns with motor and gears, ladder-like trestles, the attendant's cabin on a post.
  // A two-rope T-bar's stations, after photos of the Hohstock's (Küpfer, 1983), sizes from cameras fitted to them: one orange wheel
  // with two grooves hangs under a steel frame, and a rail outside the bars' way guides them round it. Bottom: the frame is two long
  // beams from a portal to a column with a hut, the motor in a box on top. Top: it reaches out from one thick concrete column; the
  // operator's cabin hangs from that under the middle of the wheel, inside the circle the bars go round. d: m back from the node
  _kupferStation(parts, F, o, H, g, drive, l, c) {
    const K = 'steel', P = (x, y, d) => [x, y, o * d], bar = (a, b, wx, wz = wx, k = K) => this._bar(parts, k, F, P(...a), P(...b), wx, wz), tube = (a, b, r = 0.1, k = K) => this._tube(parts, k, F, P(...a), P(...b), r);
    const box = (k, w, h, L, x, y, d, tilt = 0) => this._box(parts, k, F, w, h, L, x, y, o * d, o * tilt), floor = (x, d) => this._floor(F, x, o * d), foot = (w, L, x, d, up = 0.3) => this._footing(parts, F, w, L, x, o * d, up) - 0.1;
    const dy = this._dy, yAt = (z) => H + dy(o * z), px = 11.3, pd = -7, xb = 2.6, xw = 4.6;
    const yB = H + (drive ? Math.max(1.2, dy(pd) - 0.7) : 1.2), yT = yB + 1.5, yP = Math.max(yB + 0.6, H + dy(pd) + 0.9);      // the long beams, under and over, and the portal's crossbeam: the ropes climb away under it
    const beam = (x, d0, d1) => { box(K, 0.16, 1.5, d1 - d0, x, yB + 0.75, (d0 + d1) / 2); for (const y of [yB + 0.07, yT - 0.07]) box(K, 0.9, 0.14, d1 - d0, x, y, (d0 + d1) / 2); };
    const rail = (a, b, y, n) => { for (let k = 0; k <= n; k++) { const q = a.map((v, j) => v + ((b[j] - v) * k) / n); tube([q[0], y, q[1]], [q[0], y + 2.4, q[1]], 0.09); } for (const h of [1.25, 2.4]) tube([a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.08); };
    const snow = (w, L, h, x, y, d, tilt = 0) => { const r = 0.5, S = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h - r * 0.6], [w / 2 - r, h], [r - w / 2, h], [-w / 2, h - r * 0.6]].map((q) => new THREE.Vector2(...q))), G = new THREE.ExtrudeGeometry(S, { depth: L, bevelEnabled: false }); G.translate(0, 0, -L / 2); G.rotateX(o * tilt); G.translate(x, y, o * d); parts.add('bank', G, F); };

    this._bullwheel(parts, F, g, 0, H, o * c, drive ? 'bowl' : 'dish');
    this._cyl(parts, 'dark', F, 0.5, 0.5, yB - H - 0.3, 0, H + 0.5, o * c, 16); box(K, 2 * xb, 0.7, 1.6, 0, yB + 0.35, c);       // its shaft, held between the beams
    // small wheels where the ropes reach it, hung from the beams outside both ropes
    const mode = dy(-6) < (drive ? -0.5 : 0) ? 'support' : 'hold', t = { mode, face: 'grooveS', r: 0.5, wheelS: [-1.65, -0.55, 0.55, 1.65], yAt, slopeAt: (z) => (yAt(z + 0.3) - yAt(z - 0.3)) / 0.6 };
    this._battery({ add: (k, G, M) => parts.add(k === 'steel' ? K : k, G, M) }, F, l, t);
    const yp = this._balAt(t.bal[mode], 0)[1];
    box(K, 2 * g + 2.4, 0.5, 0.6, 0, yB + 0.25, 0); for (const s of [-1, 1]) for (const e of [-0.85, 0.85]) bar([s * (g + e), yB + 0.1, 0], [s * (g + e), yp, 0], 0.22, 0.4);
    // the guide rail: alongside the bars' arms and round behind the wheel, its ends turned out
    const gr = g + 0.72, gy = H - 2.6, way = [[gr + 1.5, gy, -2.6], [gr + 0.5, gy, -1.2], [gr, gy, 0.6], [gr, gy, 3]];
    for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI; way.push([gr * Math.cos(a), gy, c + gr * Math.sin(a)]); }
    way.push(...way.slice(0, 4).reverse().map(([x, y, d]) => [-x, y, d]));
    const G = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way.map((q) => new THREE.Vector3(...P(...q)))), 110, 0.16, 6, false); parts.add(K, G, F);
    for (const s of [-1, 1]) {                                                                  // it hangs from the beams, past the ropes
      const a = 0.9, x = gr * Math.cos(a), d = c + gr * Math.sin(a);
      tube([s * (gr + 0.45), yB + 0.2, 1.6], [s * (gr + 0.1), gy, 1.6], 0.14); bar([s * xb, yB + 0.3, 1.6], [s * (gr + 0.6), yB + 0.3, 1.6], 0.4);
      bar([s * (x + 0.5), yB + 0.2, d + 0.5], [s * x, gy, d + 0.1], 0.24); bar([s * xb, yB + 0.3, d + 0.5], [s * (x + 0.6), yB + 0.3, d + 0.5], 0.4);
    }
    if (drive) {
      const cd = 16.8, ht = 20.6, hb = 28.6, hw = 5.2;
      for (const s of [-1, 1]) { const y = foot(1.6, 1.6, s * px, pd, 0.1); for (const e of [-0.36, 0.36]) bar([s * px, y, pd + e], [s * px, yP + 0.1, pd + e], 0.75, 0.13); bar([s * px, y, pd], [s * px, yP + 0.1, pd], 0.13, 0.7); bar([s * xb, yB, pd + 0.5], [s * xb, yP + 1, pd + 0.5], 0.9, 0.2); }      // the slim posts
      box(K, 2 * px + 1, 1.4, 0.9, 0, yP + 0.7, pd);                                            // the portal's crossbeam
      for (const s of [-1, 1]) beam(s * xb, pd + 0.4, cd + 1.6);
      { const y = foot(4, 3, 0, cd + 0.9); box('worn', 3, yB - y, 2, 0, (yB + y) / 2, cd + 0.9); box(K, 2 * xb + 1, 0.5, 2, 0, yB - 0.1, cd + 0.9); }                                                                 // the thick column
      // the walkway on the riders' side, railings, the motor's box
      box('grate', 2.4, 0.1, cd - pd + 1, -xw, yT + 0.1, (cd + pd + 1) / 2); for (const d of [-3, 2, 7, 12, 17]) bar([-xb, yT - 0.15, d], [-xw - 1.2, yT - 0.15, d], 0.25);
      rail([-xw - 1.15, pd + 0.6], [-xw - 1.15, cd + 1.4], yT, 9); rail([xb + 0.35, pd + 3], [xb + 0.35, cd + 1.4], yT, 7); rail([-8.6, pd], [7, pd], yP + 1.4, 5);
      box('wall', 4.4, 2.7, 5, 0, yT + 1.35, 11); snow(4.5, 5.1, 0.5, 0, yT + 2.7, 11); for (const x of [-2.1, 2.1]) box(K, 0.3, 0.3, 7, x, yT + 0.1, 11);
      // the hut round the tension weight, its one roof slope falling away from the line, and the weight's cable wheels on it
      const lo = Math.min(...[-hw, hw].flatMap((x) => [ht, hb].map((d) => floor(x, d)))) - 0.5, y0 = Math.max(yB - 0.9, Math.max(...[-hw, hw].flatMap((x) => [ht, hb].map((d) => floor(x, d)))) + 6), drop = 1.5, tilt = Math.atan(drop / (hb - ht));
      this._prism(parts, 'darkwood', F, o, -hw, hw, [[ht, lo], [hb, lo], [hb, y0 - drop], [ht, y0]]);
      for (const x of [-hw, hw]) for (const [d, h] of [[ht, y0], [hb, y0 - drop]]) box('wood', 0.5, h - lo, 0.5, x, (h + lo) / 2, d);
      box('darkwood', 2 * hw + 1.6, 0.35, hb - ht + 1.8, 0, y0 - drop / 2 + 0.2, (ht + hb) / 2, tilt); snow(2 * hw + 1.5, hb - ht + 1.7, 1.1, 0, y0 - drop / 2 + 0.36, (ht + hb) / 2, tilt);
      { const y = y0 - drop - 2.2; box('shell', 4.6, 1.4, 0.1, 0, y, hb + 0.3); box('dark', 4.8, 1.6, 0.06, 0, y, hb + 0.27); ['marker', 'edge', 'blue', 'shell'].forEach((k, n) => box(k, 0.8, 0.8, 0.08, n * 1.15 - 1.7, y - 1.7, hb + 0.3)); }      // the board with the times, and the signs under it
      for (const s of [-1, 1]) {
        const x = s * 1.7, d = ht + 3.4, y = y0 + 2.5, ring = (k, r, t) => { const G = new THREE.TorusGeometry(r, t, 6, 32); G.rotateY(Math.PI / 2); G.translate(x, y, o * d); parts.add(k, G, F); };
        ring(K, 1.95, 0.16); ring('dark', 2.1, 0.1); bar([x - 0.45, y, d], [x + 0.45, y, d], 0.5);
        for (let k = 0; k < 3; k++) { const u = 1.9 * Math.cos((k * Math.PI) / 3), v = 1.9 * Math.sin((k * Math.PI) / 3); bar([x, y - v, d - u], [x, y + v, d + u], 0.2, 0.26); }
        for (const e of [-0.5, 0.5]) for (const q of [-1.3, 1.3]) bar([x + e, y - 3.4, d + q], [x + e, y, d], 0.2);
      }
      return;
    }
    // the top: a wall of concrete behind the wheel, its head under the frame, rubber where a swinging bar could touch it
    const d0 = c + 7.3, d1 = d0 + 5.6, dm = (d0 + d1) / 2, gd = floor(0, dm), fy = H - 12.4 + clamp(gd - H + 13.6, 0, 2.6), y = foot(3.6, 5.7, 0, dm, 0.6);      // (fy: the cabin's platform, higher where the hill rises steeply behind it)
    box('worn', 2.5, yB - y, 5.6, 0, (yB + y) / 2, dm); box('worn', 5.2, 2.6, 5.6, 0, yB - 1.3, dm); box('rubber', 2, 7.2, 0.12, 0, H - 6.6, d0 - 0.06);
    for (const s of [-1, 1]) beam(s * xb, -2.8, d1);
    for (const d of [-2.4, 1.6, c + 3.2]) {                                                     // the hoops over it, which carry the rail's hangers
      for (const s of [-1, 1]) { bar([s * xb, yT, d], [s * xb, yT + 1.5, d], 0.3); tube([s * (gr + 0.45), yB + 0.2, d], [s * (gr + 0.45), yT + 1.5, d], 0.14); }
      bar([-gr - 0.8, yT + 1.5, d], [gr + 0.8, yT + 1.5, d], 0.4, 0.5);
    }
    for (const s of [-1, 1]) tube([s * (gr + 0.45), yB + 0.2, -2.4], [s * (gr + 1.35), gy, -2.4], 0.14);
    box('grate', 2.4, 0.1, d1 + 1.4, -xw, yT + 0.1, (d1 - 1.4) / 2 + 0.7); for (const d of [0, 5, 10, 15]) bar([-xb, yT - 0.15, d], [-xw - 1.2, yT - 0.15, d], 0.25);
    box('grate', 2 * xb, 0.1, 5, 0, yT + 0.1, d1 - 2.6);
    rail([-xw - 1.15, 0.2], [-xw - 1.15, d1], yT, 6); rail([-xw - 1.15, d1], [xb + 0.4, d1], yT, 3); rail([xb + 0.4, 9.6], [xb + 0.4, d1], yT, 3);
    // the cabin on its platform, held out from the column lower than any bar hangs
    const cw = 4.3, cl = 4.2, cd = c - 1.2, ch = 6.4;      // (far enough forward for a bar to swing behind it until the rail stops it)
    const ys = Math.min(fy - 1, Math.max(fy - 3.6, y + 0.3, floor(-1, d0) + 0.9, floor(1, d0) + 0.9));      // (its struts meet the column over its foot and the snow)
    for (const x of [-1.7, 1.7]) { bar([x * 0.7, fy - 0.35, d0 + 0.3], [x, fy - 0.35, c - 6.2], 0.35, 0.5); bar([x * 0.6, ys, d0 + 0.3], [x, fy - 0.6, c - 2], 0.3); box(K, 0.7, 0.9, 0.12, x * 0.6, ys, d0 - 0.05); }
    bar([-1.7, fy - 0.35, c - 5], [1.2, fy - 0.35, d0], 0.22); bar([1.7, fy - 0.35, c - 5], [-1.2, fy - 0.35, d0], 0.22); for (const d of [c - 4, c - 2, c, c + 2]) box(K, 4.8, 0.3, 0.3, 0, fy - 0.1, d); box('grate', 4.6, 0.08, d0 - c + 4.1, 0, fy + 0.06, (d0 + c - 4.1) / 2);
    box('shell', cw, ch, cl, 0, fy + 0.1 + ch / 2, cd); box('frame', cw + 0.2, 0.3, cl + 0.2, 0, fy + ch + 0.05, cd); snow(cw + 0.1, cl + 0.1, 0.9, 0, fy + ch + 0.2, cd);
    const win = fy + 3.5, dz = cd - cl / 2; box('frame', 2.7, 3.7, 0.1, 0, win, dz - 0.03); box('tint', 2.2, 1.5, 0.1, 0, win + 0.8, dz - 0.07); box('tint', 2.2, 1.5, 0.1, 0, win - 0.85, dz - 0.07);
    for (const s of [-1, 1]) box('tint', 0.1, 1.9, 2, s * cw / 2, win + 0.3, cd);
    // the ladder, its feet well into the snow
    { const a = [0.9, fy - 0.1, c - 3.7], b = [0.9, 0, c - 5.2]; b[1] = Math.min(floor(0.35, b[2]), floor(1.45, b[2])) - 1.2; for (const e of [-0.55, 0.55]) tube([a[0] + e, a[1], a[2]], [b[0] + e, b[1], b[2]], 0.09); const n = Math.max(1, Math.floor((a[1] - b[1]) / 0.75)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, q = a.map((v, j) => v + (b[j] - v) * u); tube([q[0] - 0.55, q[1], q[2]], [q[0] + 0.55, q[1], q[2]], 0.07); } }
    // the concrete slab beside the column, tilted like the hillside, half of it a grating
    { const A = 0.52, L = 6.4, x = -3.8, low = (d) => Math.max(floor(x - 2.6, d), floor(x + 2.6, d)) + 0.9, up = L / 2 * Math.sin(A), ym = Math.max(fy - 0.4, low(dm - 2.8) + up, low(dm + 2.8) - up), at = (k, w, h, l, x, e) => box(k, w, h, l, x, ym + e * Math.sin(A), dm + e * Math.cos(A), -A);
      at('worn', 5.3, 0.9, L, x, 0); at('dark', 2.6, 0.96, L - 1, -2.7, 0); for (const e of [-1.35, 0, 1.35]) at(K, 2.6, 1.04, 0.22, -2.7, e); for (const q of [-4, -1.4]) at(K, 0.18, 1.04, L - 0.9, q, 0); for (const e of [0.45 - L / 2, L / 2 - 0.45]) at(K, 2.8, 1.04, 0.18, -2.7, e); }
  },

  _tbarFrame(parts, F, o, H, g, drive, style, l, c) {
    const K = { doppel: 'lime', mast: 'galv', beam: 'slate' }[style] || 'moss', P = (x, y, d) => [x, y, o * d];              // d: metres back from the node
    const bar = (k, a, b, wx, wz = wx) => this._bar(parts, k, F, P(...a), P(...b), wx, wz), tube = (k, a, b, r) => this._tube(parts, k, F, P(...a), P(...b), r);
    const box = (k, w, h, L, x, y, d) => this._box(parts, k, F, w, h, L, x, y, o * d), cyl = (k, rt, rb, h, x, y, d) => this._cyl(parts, k, F, rt, rb, h, x, y, o * d, 20);
    const foot = (w, L, x, d) => this._footing(parts, F, w, L, x, o * d, 0.3) - 0.1, curve = (k, pts, r, closed) => parts.add(k, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...P(...q))), closed), 80, r, 6, closed), F);
    this._bullwheel(parts, F, g, 0, H, o * c, { doppel: 'yellow', mast: 'red' }[style] || 'black');
    // the trains: over the rope where it turns up, under it where it comes over the top
    const dy = this._dy, under = dy(-6) < (drive ? -0.5 : 0), n = style === 'mast' || style === 'frame' ? 6 : under ? 4 : style === 'diesel' ? 6 : 4, yAt = (z) => H + dy(o * z), yb = H + 2.7, bx = g + this._frameSide(l.T, 0) * 0.55;
    const t = { mode: under ? 'support' : 'hold', face: style === 'frame' ? 'disc' : '', r: { frame: 0.45, mast: 0.45 }[style] || 0.62, wheelS: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * ({ mast: 0.95, frame: 1.3 }[style] || 1.4) - (style === 'frame' ? o * 0.6 : 0)), yAt, slopeAt: (z) => (yAt(z + 0.3) - yAt(z - 0.3)) / 0.6 };
    this._battery({ add: (k, G, M) => parts.add(k !== 'steel' ? k : style === 'frame' ? 'marker' : K, G, M) }, F, l, t);
    const yp = this._balAt(t.bal[t.mode], 0)[1];
    if (style === 'frame') for (const s of [-1, 1]) for (const z of t.wheelS) { const y = yAt(z) + (t.mode === 'hold' ? t.r : -t.r);
      if (t.mode === 'hold') this._tube(parts, 'marker', F, [s * g - 0.3 * s, y, z], [s * g + 0.3 * s, y, z], t.r * 0.3); }
    if (style !== 'frame') for (const s of [-1, 1]) bar(K, [s * bx, yp, 0], [s * bx, yb, 0], 0.4, 0.9);
    if (style === 'mast') for (const s of [-1, 1]) {                        // a thick beam along each train's rocker, hung on two posts
      const B = t.bal[t.mode], x = s * bx, rod = (a, b, wx, wz) => this._bar(parts, K, F, a, b, wx, wz);
      for (let q = 0; q + 1 < B.length; q++) rod([x, B[q][1], B[q][0]], [x, B[q + 1][1], B[q + 1][0]], 0.4, 0.8);
      for (const [z, y] of [B[0], B[B.length - 1]]) { rod([x, y, z], [x, yb, z * 0.6], 0.4, 0.6); rod([x, yb, z * 0.6], [0, yb, z * 0.6], 0.45, 0.55); }
      // the heavy frame the wheels sit in: a side along their axles, a cover over them, closed ends (all beside or beyond them,
      // away from the side the hangers' arms pass on)
      const dir = t.mode === 'hold' ? 1 : -1, W = t.wheelS, C = [W[0] - t.r - 0.15, ...W, W[W.length - 1] + t.r + 0.15].map((z) => [z, yAt(z)]);
      const over = dir > 0 ? (s * g + x) / 2 : x, wide = dir > 0 ? Math.abs(x - s * g) + 0.6 : 0.3, lid = dir * (2 * t.r + 0.2);
      for (let q = 0; q + 1 < C.length; q++) {
        const [a, ya] = C[q], [b, yc] = C[q + 1];
        rod([x, ya + dir * t.r, a], [x, yc + dir * t.r, b], 0.3, 0.75);
        rod([over, ya + lid, a], [over, yc + lid, b], wide, 0.28);
      }
      for (const [z, y] of [C[0], C[C.length - 1]]) rod([x, y + dir * t.r, z], [x, y + lid, z], 0.4, 0.3);
      if (dir > 0) for (let q = 0; q + 1 < C.length; q++) rod([s * (g + 0.36), C[q][1] + 1.5 * t.r, C[q][0]], [s * (g + 0.36), C[q + 1][1] + 1.5 * t.r, C[q + 1][0]], 0.1, t.r);
      const e = o * W[0] < o * W[W.length - 1] ? W[0] : W[W.length - 1], hub = yAt(e) + dir * t.r;
      if (dir > 0) this._tube(parts, 'marker', F, [s * g - 0.3 * s, hub, e], [s * g + 0.46 * s, hub, e], t.r * 0.72);
    }
    if (style === 'doppel') {                               // a Pilzantrieb, after a photo from Bad Kleinkirchheim: the wheel on its column, an arm out to the sheaves
      const y = foot(2.4, 2.4, 0, c), top = H - 1.3, neck = H * 0.4;
      if (drive) {
        box(K, 1.8, top - 0.6 - y, 1.9, 0, (top - 0.6 + y) / 2, c); box(K, 2.8, 4, 2.8, 1, top - 2.6, c);      // a stout column, the drive's big cabinet on one side of it
        box('shell', 2.6, 1.1, 2.8, 0, top - 0.05, c);                                                                  // its gearbox, under the wheel
        box('slate', 0.06, 1.8, 1.8, 2.43, top - 2.6, c);                                                               // louvres
      } else box(K, 1.8, top - y, 1.9, 0, (top + y) / 2, c);
      bar(K, [0, H - 2.6, c], [0, H - 1.5, 0.4], 0.7, 1.1);                                  // the arm stays under the wheel, then rises between the ropes
      bar(K, [0, H - 1.5, 0.4], [0, yb, 0.4], 0.6, 0.6); box(K, 2 * bx + 1, 0.6, 0.8, 0, yb, 0.2);
    } else if (style === 'mast') {
      const y = foot(3.4, 3.4, 0, 4), h = H - 2.6 - y, col = new THREE.CylinderGeometry(1.5, 1.85, h, 4).toNonIndexed(); col.computeVertexNormals(); col.rotateY(Math.PI / 4); col.translate(0, y + h / 2, o * 4); parts.add('concrete', col, F);
      this._prism(parts, K, F, o, -1.1, 1.1, [[8, H - 1.6], [-1.6, H - 1.6], [-1.6, H - 2], [0.8, H - 2.8], [6, H - 2.8], [8, H - 2.3]]);
      cyl(K, 0.75, 1, 1.1, 0, H - 1.7, c);
      const S = new THREE.Shape([[-1.5, H - 1.7], [1.5, H - 1.7], [1.2, yb - 0.4], [-1.2, yb - 0.4]].map((q) => new THREE.Vector2(...q))), hole = new THREE.Path(); hole.absellipse(0, H + 0.2, 0.6, 1.3, 0, Math.PI * 2, true); S.holes.push(hole);
      const G = new THREE.ExtrudeGeometry(S, { depth: 0.7, bevelEnabled: false }); G.translate(0, 0, -0.35); parts.add(K, G, F);
      box(K, 2 * g + 3.6, 1, 1.1, 0, yb, 0);
      for (const s of [-1, 1]) {                             // hoops to climb over the beam
        const x = s * (g - 1.6); curve(K, [[x, H - 1, -0.9], [x, yb, -0.9], [x, yb + 1.1, -0.8], [x, yb + 1.6, 0], [x, yb + 1.1, 0.8], [x, yb, 0.9], [x, H - 1, 0.9]], 0.1, false);
        for (let k = 0; k < 4; k++) bar(K, [x, H - 0.8 + k * 0.75, -0.9], [x, H - 0.8 + k * 0.75, 0.9], 0.12);
        bar(K, [s * 1.1, H - 1.9, 0], [x, H - 1, 0.9], 0.2);
        for (const d of [-1, 3, c + 1]) tube('dark', [s, H - 2, d], [s * 2.9, H - 2, d], 0.09);
      }
      const ring = []; for (const [d0, e] of [[c, 2.9], [-1.4, -1.6]]) for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI; ring.push([Math.sign(e) * 2.9 * Math.cos(a), H - 2, d0 + e * Math.sin(a)]); }
      curve('dark', ring, 0.12, true);
      const R = drive ? 'marker' : K;                         // the drive's frame over the wheel; at the top a plain one
      for (const x of [-1.1, 1.1]) { bar(R, [x, H + 1, 0.4], [x, H + 1, c + g + 0.4], 0.35, 0.5); bar(K, [x, H + 1, 0.5], [x, yb, 0.3], 0.3); }
      for (const d of [2, c, c + g + 0.2]) bar(R, [-1.2, H + 1, d], [1.2, H + 1, d], 0.4);
      if (drive) { for (const x of [-3, 3]) bar(R, [x, H + 1.1, c - 3], [x, H + 1.1, c + 3], 0.45, 0.3); for (const d of [-3, 0, 3]) bar(R, [-3, H + 1.1, c + d], [3, H + 1.1, c + d], 0.45, 0.3); box('slate', 1.5, 1.3, 2.5, 0, H + 1.95, 3.2); tube('dark', [0, H + 1.9, 4], [0, H + 1.9, c], 0.3); box('frame', 1.9, 0.2, 2.9, 0, H + 2.7, 3.3); box(R, 1.2, 3, 0.9, 0, H - 5.6, 5.55); }
    } else if (style === 'beam') {
      const y = foot(4, 3.2, 0, c);
      for (const x of [-0.75, 0.75]) { box(K, 1.2, H - 3 - y, 1.7, x, (H - 3 + y) / 2, c); }
      bar(K, [0, H - 2.6, c], [0, H - 2.3, 0.4], 0.6, 0.9); bar(K, [0, H - 2.3, 0.4], [0, yb, 0.4], 0.5, 0.5);      // an arm under the wheel, a post up to the sheaves' beam
      bar(K, [0, H - 6.5, c], [0, H - 2.35, 0.6], 0.3);                                                              // braced from the column
      cyl(K, 2.35, 2.35, 0.25, 0, H - 3.1, c); cyl(K, 2.05, 2.05, 1.5, 0, H - 2.9, c); cyl(K, 1.1, 1.7, 0.9, 0, H - 1.4, c);
      for (const [R, h] of [[g + 0.5, 0.55], [g + 0.35, 1.05]]) { const r = new THREE.TorusGeometry(R, 0.1, 6, 48); r.rotateX(Math.PI / 2); r.translate(0, H + h, o * c); parts.add('dark', r, F); }
      for (let k = 0; k < 12; k++) { const a = (k / 6) * Math.PI, u = Math.cos(a), v = Math.sin(a); bar('dark', [u * 0.4, H + 1.05, c + v * 0.4], [u * (g + 0.35), H + 1.05, c + v * (g + 0.35)], 0.1); bar('dark', [u * (g + 0.35), H + 1.05, c + v * (g + 0.35)], [u * (g + 0.5), H + 0.55, c + v * (g + 0.5)], 0.1); }
      cyl('dark', 0.5, 0.5, 1, 0, H + 0.3, c); box(K, 2 * bx + 1.2, 0.8, 0.9, 0, yb, 0);
      if (drive) {
        box(K, 2.8, 2, 2.6, 0, y + 1.6, c); tube(K, [1.4, y + 1.5, c], [g + 3.1, y + 1.5, c], 0.4); tube('dark', [1.6, y + 1.5, c], [1.95, y + 1.5, c], 0.7);
        const x = g + 6.6, h = H - 2.8, f = foot(7.4, 8.4, x, c) + 0.3;                  // the hut: its roof comes up to the wheel
        box('darkwood', 7, h - f, 8, x, (h + f) / 2, c);
        for (const e of [-1, 1]) this._box(parts, 'roof', F, 4.6, 0.25, 8.8, x + e * 1.95, h + 1.15, o * c, 0, -e * 0.55);
        const gS = new THREE.Shape([[-3.5, 0], [3.5, 0], [3.5, 0.05], [0, 2.2], [-3.5, 0.05]].map((q) => new THREE.Vector2(...q))), gG = new THREE.ExtrudeGeometry(gS, { depth: 7.9, bevelEnabled: false }); gG.translate(x, h, o * c - 3.95); parts.add('darkwood', gG, F);      // the gables under it
        for (const d of [-2, 2]) box('glass', 0.1, 1.6, 1.8, x - 3.52, f + 3.6, c + d);
      }
    } else if (style === 'diesel') {
      const top = H + 4.6, xl = g + 2.3, d1 = 17;
      for (const s of [-1, 1]) {
        const y = foot(2, 2, s * (xl + 3), 0.8), a = [s * (xl + 3), y, 0.8], b = [s * xl, yb + 0.4, 0.8], off = (q, e) => [q[0], q[1], q[2] + e];
        bar(K, a, b, 0.2, 1.1); for (const e of [-0.5, 0.5]) bar(K, off(a, e), off(b, e), 0.85, 0.16);                      // a leaning I-beam
        const qd = s < 0 ? 5 : 11.5, q = [s * (g + 7), this._floor(F, s * (g + 7), o * qd) - 0.2, qd], u = (k) => b.map((v, i) => v + (q[i] - v) * k); tube(K, b, q, 0.12); tube(K, u(0.5), u(0.57), 0.24);     // and its tie rod
        bar(K, [s * bx, yb, 4.2], [s * bx, yb, 0], 0.5, 0.7); bar(K, [s * bx, yb, 0], [s * bx, yb + Math.max(0, dy(-4.2)), -4.2], 0.5, 0.7);
        bar(K, [s * 3.7, H + 1, 0.6], [s * 3.7, H + 1, d1], 0.3, 0.6); bar(K, [s * 3.7, H + 1, 0.8], [s * 3.7, yb, 0.8], 0.35);
        for (let d = 3.4; d < d1 + 0.1; d += 2.9) bar(K, [s * 3.8, H + 1.3, d], [s * 3.8, H + 4.2, d], 0.14);
        for (const h of [2.8, 4.2]) { bar(K, [s * 3.8, H + h, 3.4], [s * 3.8, H + h, d1], 0.14); if (s > 0) bar(K, [-3.8, H + h, d1], [3.8, H + h, d1], 0.14); }
        const C = 13.6; for (const e of [-0.9, 0.9]) { const y0 = this._floor(F, s * 0.9, o * (C + e)) - 0.4; bar(K, [s * 0.9, y0, C + e], [s * 0.9, H + 1, C + e], 0.3); }      // the lattice column at the back
        for (let y1 = this._floor(F, 0, o * C) + 0.6, k = 0; y1 < H - 1.4; y1 += 2.2, k++) { const e = k % 2 ? 0.9 : -0.9; bar(K, [s * 0.9, y1, C + e], [s * 0.9, y1 + 2.2, C - e], 0.14); bar(K, [s * e, y1, C + s * 0.9], [-s * e, y1 + 2.2, C + s * 0.9], 0.14); }
      }
      box(K, 2 * xl + 1, 1, 0.9, 0, yb, 0.8); box('wood', 7.4, 0.2, d1 - 3, 0, H + 1.2, (d1 + 3) / 2); cyl(K, 1.1, 1.1, 0.7, 0, H + 0.4, c); foot(3, 3, 0, 13.6);
      if (drive) {
        const L = 12.6, d0 = 3.4, y0 = H + 1.3, h = top - y0;
        box(K, 5.6, h, L, 0, y0 + h / 2, d0 + L / 2); box(K, 6, 0.18, L + 0.4, 0, top, d0 + L / 2);
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {                                       // three doors on each side, three flaps over each
          const dk = d0 + (k + 0.5) * (L / 3), open = s > 0 && k === 2, x = s * 2.84;
          box(open ? 'dark' : K, 0.16, h - 2, L / 3 - 0.3, x, y0 + (h - 2) / 2 + 0.2, dk);
          if (open) for (const e of [-0.8, 0, 0.8]) tube('slate', [x, y0 + 0.6, dk + e], [x, y0 + 2, dk + e], 0.32);        // the engine
          for (const e of [-1, 0, 1]) { box(K, 0.24, 1, 0.92, x, top - 0.85, dk + e * 1.05); box('dark', 0.3, 0.08, 0.4, x, top - 1.2, dk + e * 1.05); }
          for (const e of [-0.5, 0.5]) box('dark', 0.2, h - 0.2, 0.08, x, y0 + h / 2, dk + e * (L / 3));
        }
        box(K, 1.1, 1.3, 1.1, 0, top + 0.65, 10); this._box(parts, 'dark', F, 1.4, 0.15, 1.5, 0, top + 1.4, o * 10.1, o * 0.16);         // the air shaft and its cap
        const X = 4.5, yt = Math.min(H - 8.6, Math.max(this._floor(F, X, o * 9.6), this._floor(F, X, o * 15.4)) + 0.9), tank = new THREE.CylinderGeometry(2.2, 2.2, 6.6, 28); tank.rotateX(Math.PI / 2); tank.translate(X, yt + 2.2, o * 12.5); parts.add('tank', tank, F);
        for (const e of [-1, 1]) {
          const cap = new THREE.SphereGeometry(2.2, 24, 12); cap.scale(1, 1, 0.36); cap.translate(X, yt + 2.2, o * (12.5 + e * 3.3)); parts.add('tank', cap, F);
          const w = foot(1, 1, X, 12.5 + e * 2.3); box('wood', 4, yt + 0.5 - w, 0.7, X, (yt + 0.5 + w) / 2, 12.5 + e * 2.3);
        }
        cyl('tank', 0.6, 0.6, 0.5, X, yt + 4.3, 13.5); tube('dark', [X, yt + 4.8, 13.5], [1.2, H + 1, 13.6], 0.1);
        const s = this._floor(F, -g - 6, o * 5.5) + 0.3; box('wood', 0.2, 6, 0.2, -g - 6, s + 3, 5.5); box('wall', 0.14, 1.9, 2, -g - 5.85, s + 5, 5.5); box('pad', 0.18, 0.5, 2, -g - 5.85, s + 5.7, 5.5);      // the notice at the hut
      }
    } else {
      const yd = H - 3.2, X = g + 2.6, yt = H + 1.8, front = 11;          // front: where the drive is
      for (const d of [c + 0.5, front]) { const y = foot(3, 3, 0, d); cyl(K, 0.82, 0.82, yd - y, 0, y, d); }
      const d0 = front - 4.3, d1 = c + 2.4; box(K, 5, 0.45, d1 - d0, 0, yd, (d0 + d1) / 2); box(K, 3, 2, 4.2, 0, yd + 1.2, c); cyl(K, 0.8, 0.8, 0.9, 0, yd + 2.1, c);
      cyl(K, 0.6, 0.6, 1, 0, H - 0.5, c);                                              // the wheel is carried from below: nothing over it
      for (const s of [-1, 1]) {
        const y = foot(1.6, 4.4, s * X, 0); bar(K, [s * bx, yp, 0], [s * bx, H + 0.9, 0], 0.3); bar(K, [s * bx, H + 0.9, 0], [s * X, H + 0.9, 0], 0.4);      // a trestle: two legs and the boxes between them; the sheaves hang from over the rope
        const leg = (e, u) => [s * X, y + (yt - y) * u, e * (1.55 - 1.1 * u)]; for (const e of [-1, 1]) bar(K, leg(e, 0), leg(e, 1), 0.4, 0.42);
        for (let k = 1; k < 9; k++) bar(K, leg(-1, k / 9), leg(1, k / 9), 0.3, 0.42);
        for (let d = d0; d < d1 + 0.1; d += (d1 - d0) / 7) bar(K, [s * 2.4, yd, d], [s * 2.4, yd + 2.6, d], 0.14);      // the railing round the deck
        for (const h of [1.4, 2.6]) { bar(K, [s * 2.4, yd + h, d0], [s * 2.4, yd + h, d1], 0.12); if (s > 0) { bar(K, [-2.4, yd + h, d1], [2.4, yd + h, d1], 0.12); bar(K, [-2.4, yd + h, d0], [-0.9, yd + h, d0], 0.12); } }
        const f = this._floor(F, 0, o * d0) + 0.3; bar(K, [s * 0.75, f, d0 - 0.2], [s * 0.75, yd + 2.6, d0 - 0.2], 0.16); if (s > 0) for (let y1 = f + 0.8; y1 < yd; y1 += 0.9) bar(K, [-0.75, y1, d0 - 0.2], [0.75, y1, d0 - 0.2], 0.12);     // the ladder up
      }
      bar(K, [-X, yt, 0], [X, yt, 0], 0.55, 0.7);                                   // the two trestles joined, a frame standing on each
      for (const s of [-1, 1]) {
        for (const e of [-0.45, 0.45]) bar(K, [s * X, yt, e], [s * X, yt + 3, e * 0.4], 0.3);
        bar(K, [s * X, yt + 3, -0.4], [s * X, yt + 3, 0.4], 0.35); bar(K, [s * X, yt + 3, 0], [s * X, yt + 4, 0], 0.4); bar(K, [s * X, yt + 2, 0], [s * (X - 1.6), yt, 0], 0.22);
      }
      box('frame', 2.4, 2.2, 1.1, 0, yd + 1.45, d0 + 0.8); box('slate', 2.1, 1.9, 0.06, 0, yd + 1.45, d0 + 0.22);      // the electrical box, between the ropes
      for (const x of [-0.7, 0.7]) bar(K, [x, yd - 1, 5.9], [x, H + 3.4, 5.9], 0.18);      // the tall ladder by the cabin
      for (let y1 = yd - 0.4; y1 < H + 3.4; y1 += 0.8) bar(K, [-0.7, y1, 5.9], [0.7, y1, 5.9], 0.12);
      if (drive) {
        for (const [r, a, b] of [[0.75, 1.9, 3.7], [0.82, 2.2, 2.4], [0.82, 2.7, 2.9], [0.82, 3.2, 3.4], [0.5, 1.6, 1.9]]) { const m = new THREE.CylinderGeometry(r, r, b - a, 18); m.rotateX(Math.PI / 2); m.translate(0, yd + 1.35, o * (front + (a + b) / 2 - 1.2)); parts.add('pad', m, F); }   // the blue motor
        box('dark', 1.4, 0.5, 2, 0, yd + 0.5, front + 1.6); tube('dark', [0, yd + 1.35, front + 2.4], [0, yd + 1.35, c - 2], 0.28);
        const hd = 3.9, ft = foot(1.6, 1.6, 0, hd), y = yd - 0.6;                        // the cabin, between the trestles and the deck
        cyl(K, 0.5, 0.5, y - ft, 0, ft, hd);
        box(K, 3.8, 0.3, 3.6, 0, y, hd); box(K, 3.6, 3.2, 3.4, 0, y + 1.75, hd); box('glass', 3.66, 1.1, 2.6, 0, y + 2.4, hd); box(K, 4, 0.35, 3.8, 0, y + 3.5, hd);
      }
    }
  },

  // The pier where the ropes of a 3S come onto the level run into a station: two track ropes a side on
  // short shoes, the haul rope over a sheave. off: _ropeOff at that end.
  _mouthPier(parts, F, T, o, off) {
    if (off(-20) > 0.05) return;                       // climbing away: the ropes run straight in
    let w = -4;
    while (w > -40 && Math.abs(off(w - 0.5)) < 0.05) w -= 0.5;
    const H = this.stationH(T), g = T.gauge, half = Math.max(...T.ropes.map(Math.abs)), z = o * w, yA = H + this.ropeDY(T, T.haulRope) - 1.35;
    const y0 = this._footing(parts, F, 4.4, 4.4, 0, z, 0.4);
    this._box(parts, 'frame', F, 1.8, yA - y0 + 0.2, 1.8, 0, (yA + y0) / 2, z);
    this._box(parts, 'frame', F, 2 * (g + half + 0.3), 0.6, 1, 0, yA, z);
    for (const sx of [-1, 1]) {
      const xc = sx * g, yh = H + this.ropeDY(T, T.haulRope) - 1.0;
      for (const r of [-half, half]) {
        this._strut(parts, 'frame', F, [xc + r, yA, z], [xc + r, H - 0.5, z], 0.35);
        this._strut(parts, 'dark', F, [xc + r, H - 0.35, z + o * 3], [xc + r, H - 0.35, z], 0.32);
        this._strut(parts, 'dark', F, [xc + r, H - 0.35, z], [xc + r, H - 0.35 + off(w - 3), z - o * 3], 0.32);
      }
      const c = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 16); c.rotateZ(Math.PI / 2); c.translate(xc, yh, z); parts.add('rubber', c, F);
      this._strut(parts, 'steel', F, [xc + sx * 0.25, yA, z], [xc + sx * 0.25, yh, z], 0.14);
    }
  },

  // How far the ropes at an end of a line are above (+) or below (-) the station's rope height, w metres outward
  // from the node (w < 0: out on the line). The stations open up as far as the carriers need on a steep line.
  _ropeOff(P, a, top) {
    const y0 = P.prof[top ? P.prof.length - 1 : 0].y, L = this.ropeLine(P, a, 1, 0).map((p) => [(p.x - a.x) * P.ux + (p.z - a.z) * P.uz, p.y - y0]);
    return (w) => {
      if (w >= 0) return 0;
      const s = top ? P.hl + w : -w, k = clamp(L.findIndex((q) => q[0] >= s), 1, L.length - 1), [s0, a0] = L[k - 1], [s1, a1] = L[k];
      return a0 + ((a1 - a0) * (s - s0)) / Math.max(0.01, s1 - s0);
    };
  },

  // Height of the boarding deck: where the carriers' floor hangs at the station (they are drawn
  // CS times real size, so it is well above the ground; the deck is raised to meet them).
  deckY(T) {
    this._deck = this._deck || {};
    if (this._deck[T.model] == null) this._deck[T.model] = Math.max(1.5, this.stationH(T) + this.carBox(T.model).y0 - 0.25);
    return this._deck[T.model];
  },
  // a straight prism: quad profile [[w, y] x 4] (w = outward distance) extruded across x0..x1
  _prism(parts, key, F, o, x0, x1, prof) {
    const sh = new THREE.Shape(prof.map(([w, y]) => new THREE.Vector2(-o * w, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(x0, 0, 0);
    parts.add(key, g, F);
  },

  // The makers' station covers, after photos (D-Line: Dossau, UNI-G: Záhradky, Leitner: Gifthittli, Tatrapoma: Luková,
  // solar: Matterhorn Glacier Ride). sec: half of the cross-section from the rim up to the ridge, [x (of the half
  // width), y (m above the rim), what the strip up to this point is made of]; nose: how long the ends
  // taper, tip: how much is left at the very end (closed off there), rake: metres an end leans out per
  // metre of height, back: the same for a terminal's far end, rim: the band round the bottom, hoop: the frame
  // round each end [material, width, depth], ends: other materials on the end faces, col: the columns.
  COVERS: {
    dline: { colW: 0.85, sec: [[0.3, -2.9], [0.62, -2.55, 'galv'], [0.88, -1.6, 'galv'], [0.99, -0.45, 'galv'], [1, 0, 'dark'], [1, 0.6, 'dark'], [1.01, 3.4, 'tint'], [0.98, 6, 'tint'], [0.9, 7.1, 'tint'], [0.78, 7.5, 'dark'], [0, 7.7, 'dark']], nose: 0, tip: 1, rake: 0, rim: 'galv', mullions: 'dark', hoop: ['dark', 1, 0.9], ends: { accent: 'dark' }, col: 'slate', keel: 0.36 },
    unig: { sec: [[0.9, -1.8], [1, -0.8, 'shell'], [1.02, 0, 'shell'], [1.02, 1, 'shell'], [1.02, 1.4, 'accent'], [1, 3, 'tint'], [0.98, 4.6, 'tint'], [0.88, 5.5, 'shell'], [0.62, 6.1, 'shell'], [0.3, 6.35, 'shell'], [0, 6.4, 'shell']], nose: 2, tip: 0.94, rake: 0.35, back: { nose: 5, tip: 0.66, rake: -0.35 }, rim: 'shell', mullions: 'dark', hoop: ['shell', 0.9, 0.9], ends: { accent: 'shell' }, col: 'frame' },
    leitner: { sec: [[0.86, -1.4], [0.96, -0.6, 'dark'], [1, 0, 'accent'], [1.01, 0.6, 'accent'], [0.98, 2, 'tint'], [0.9, 3.4, 'tint'], [0.76, 4.6, 'solar'], [0.56, 5.5, 'solar'], [0.3, 6.1, 'solar'], [0, 6.3, 'solar']], nose: 1.5, tip: 0.97, rake: 0, back: { nose: 4, tip: 0.86, rake: -0.3 }, rim: 'accent', mullions: 'dark', hoop: ['accent', 0.8, 0.5], ends: { solar: 'tint', accent: 'tint' }, col: 'dark' },
    tatra: { sec: [[0.82, -1.7], [1, -0.3, 'shell'], [1.04, 0.8, 'shell'], [0.96, 3, 'bronze'], [0.72, 3.4, 'bronze'], [0.66, 4.5, 'glassy'], [0.5, 5.5, 'glassy'], [0.26, 6.2, 'glassy'], [0, 6.4, 'glassy']], nose: 5, tip: 0.6, rake: 0, chamfer: true, rim: 'shell', mullions: 'galv', ends: { bronze: 'accent' }, col: 'concrete' },
  },
  _cover(parts, F, o, c, hA, hB, hw, base, joint, far) {
    const eA = joint === 'front' ? { nose: 0 } : c, eB = joint === 'back' ? { nose: 0 } : far && c.back ? c.back : c, nA = eA.nose, nB = eB.nose, tris = {};
    const full = [...c.sec, ...c.sec.slice(0, -1).reverse().map(([x, y], k) => [-x, y, c.sec[c.sec.length - 1 - k][2]])];
    const share = (e, u) => e.tip + (1 - e.tip) * (c.chamfer ? u : Math.sqrt(Math.max(0, 1 - (1 - u) ** 2)));
    const vert = (w, [x, y]) => {
      const a = nA > 0 && w < hA + nA, b = !a && nB > 0 && w > hB - nB, u = a ? (w - hA) / nA : b ? (hB - w) / nB : 1, e = a ? eA : eB;
      const s = u < 1 ? share(e, u) : 1, lean = u < 1 ? e.rake * Math.max(0, y) * (1 - u) * (a ? -1 : 1) : 0;
      let X = hw * x * (c.hall && y <= 0 ? 1 : Math.sqrt(s));
      if (c.keep && y < 1 && x) X = Math.sign(x) * Math.max(Math.abs(X), Math.min(c.keep, hw * Math.abs(x)));      // the skirt stays clear of the grips
      return [X, base + (y > 0 ? y * s : y), o * (w + lean)];
    };
    const quad = (key, a, b, d, e) => (tris[key] || (tris[key] = [])).push(...a, ...b, ...d, ...a, ...d, ...e, ...a, ...d, ...b, ...a, ...e, ...d);   // both faces
    const ws = [hA], nk = c.chamfer ? 1 : 8;
    for (let k = 1; k <= nk; k++) if (nA) ws.push(hA + (nA * k) / nk);
    for (let k = 0; k < nk; k++) if (nB) ws.push(hB - nB + (nB * k) / nk);
    ws.push(hB);
    for (let k = 0; k + 1 < ws.length; k++) for (let q = 1; q < full.length; q++)
      quad(full[q][2], vert(ws[k], full[q - 1]), vert(ws[k + 1], full[q - 1]), vert(ws[k + 1], full[q]), vert(ws[k], full[q]));
    // the dish under the deck: between the two tracks, so the ropes and carriers pass either side; it shows from the open ends
    if (c.keel) {
      const low = c.sec.filter((q) => q[1] < 0.1).map(([x, y]) => [x * c.keel, y]), dish = [...low, ...low.map(([x, y]) => [-x, y]).reverse()];
      for (let q = 1; q < dish.length; q++) for (let k = 0; k + 1 < ws.length; k++)
        quad('galv', vert(ws[k], dish[q - 1]), vert(ws[k + 1], dish[q - 1]), vert(ws[k + 1], dish[q]), vert(ws[k], dish[q]));
      for (const w of [hA, hB]) for (let q = 1; q < low.length; q++) { const [xa, ya] = low[q - 1], [xb, yb] = low[q]; quad('galv', vert(w, [xa, ya]), vert(w, [-xa, ya]), vert(w, [-xb, yb]), vert(w, [xb, yb])); }
    }
    // the end faces above the ropes and carriages (a hall's: only its far end, down to the deck), framed
    const cap = c.hall ? 0 : c.sec.findIndex((q) => q[1] >= 0), loop = full.filter((q) => q[1] >= c.sec[cap][1]), yTop = c.sec[c.sec.length - 1][1], y0 = c.sec[cap][1];
    for (const [w, open, dir] of [[hA, joint !== 'front' && !c.hall, -1], [hB, joint !== 'back' && (far || !c.hall), 1]]) if (open) {
      for (let q = cap + 1; q < c.sec.length; q++) {
        const [xa, ya] = c.sec[q - 1], [xb, yb, key] = c.sec[q];
        if (yb > ya) quad((c.ends && c.ends[key]) || key, vert(w, [xa, ya]), vert(w, [-xa, ya]), vert(w, [-xb, yb]), vert(w, [xb, yb]));
      }
      if (!c.hoop) continue;
      const [key, t, d] = c.hoop, ym = (y0 + yTop) / 2, off = (p, by) => [p[0], p[1], p[2] + o * dir * by];
      const outer = loop.map(([x, y]) => vert(w, [x * 1.02, ym + (y - ym) * 1.03])), inner = loop.map(([x, y]) => vert(w, [Math.sign(x) * Math.max(0, Math.abs(x) - t / hw), ym + (y - ym) * (1 - (2 * t) / (yTop - y0))]));
      for (let q = 0; q < loop.length; q++) {
        const r = (q + 1) % loop.length;
        quad(key, off(outer[q], d), off(outer[r], d), off(inner[r], d), off(inner[q], d));
        quad(key, off(outer[q], -0.4), off(outer[r], -0.4), off(outer[r], d), off(outer[q], d));
        quad(key, inner[q], inner[r], off(inner[r], d), off(inner[q], d));
      }
      for (let k = 1; k < 5; k++) { const x = -0.8 + (1.6 * k) / 5, yT = ym + (yTop - ym) * 0.7; this._strut(parts, 'dark', F, off(vert(w, [x, y0 + t]), 0.1), off(vert(w, [x, yT]), 0.1), 0.16); }   // the end window's mullions
    }
    for (const key in tris) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris[key], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((tris[key].length / 3) * 2), 2)); g.computeVertexNormals(); parts.add(key, g, F); }
    for (const sx of [-1, 1]) for (let k = 0; k + 1 < ws.length; k++) {
      const p = (w) => vert(w, [sx * c.sec[0][0], c.sec[0][1]]);
      this._strut(parts, c.rim, F, p(ws[k]), p(ws[k + 1]), 0.35);
    }
    if (c.hall) for (const w of [joint !== 'front' && hA, joint !== 'back' && !far && hB]) if (w !== false) for (let q = 1; q < full.length; q++) this._strut(parts, 'dark', F, vert(w, full[q - 1]), vert(w, full[q]), 0.6);   // the open end's edge
    for (let w = hA + nA + 0.5; w <= hB - nB; w += c.pitch || 2.4) for (let q = 1; q < full.length; q++)
      if (['glassy', 'tint'].includes(full[q][2])) this._strut(parts, c.mullions, F, vert(w, full[q - 1]), vert(w, full[q]), 0.18);
  },

  // Matterhorn Glacier Ride's halls: a folded black shell of solar panels over a glazed strip at the deck, timber inside,
  // the end towards the line open under an overhanging roof. Its section is in metres from the rope.
  _solarHall(T, hw, fy) {
    const d = fy - this.stationH(T);
    return { hall: true, lined: 3, sec: [[hw + 0.4, d - 1.2], [hw + 0.9, d + 0.6, 'dark'], [hw + 2.4, d + 9, 'glassy'], [hw + 2.7, d + 10, 'dark'], [hw - 3, 7.5, 'solar'], [hw * 0.4, 11, 'solar'], [0, 11.6, 'solar']],
      nose: 9, tip: 0.8, rake: 0.5, back: { nose: 5, tip: 0.7, rake: -0.2 }, chamfer: true, rim: 'dark', mullions: 'timber', pitch: 3, col: 'concrete' };
  },
  // Modern station shells around the rail between outward distances wA..wB (z = o * w).
  // opts.front / opts.back: that end is where the line enters (left open).
  _shell(parts, F, T, style, o, wA, wB, opts = {}) {
    const H = this.stationH(T), g = T.gauge, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs));
    if (!opts.back) wB = Math.max(wB, wB - 4 + g + 2);            // the terminal's bullwheel stays inside
    const hw = g + ext + 7 + (opts.extraW || 0), fy = this.deckY(T), len = wB - wA;
    const box = (key, x0, x1, y0, y1, w0, w1, rx = 0) =>
      this._box(parts, key, F, Math.abs(x1 - x0), y1 - y0, Math.abs(w1 - w0), (x0 + x1) / 2, (y0 + y1) / 2, o * (w0 + w1) / 2, rx);
    // how far the ground drops under the building, for foundations and piers
    let low = -3;
    const pv = new THREE.Vector3(), node = new THREE.Vector3().setFromMatrixPosition(F);
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      pv.set(-hw + (2 * hw * i) / 4, 0, o * (wA + (len * j) / 4)).applyMatrix4(F);
      low = Math.min(low, Terrain.height(pv.x, pv.z) - node.y - 2);
    }
    // boarding deck at the carriers' floor: around the cabins' path, with railings
    const xi = g - 3.6, xo = g + 3.6, d0 = wA + 4, d1 = wB - 6;
    // up to dl the lanes are open, as wide as the carriers, which still come in at a slant there
    const dl = opts.joint === 'front' ? d0 : wA + 12, lane = Math.max(3.6, this.carBox(T.model).hw + 0.5);
    box('concrete', lane - g, g - lane, fy - 0.8, fy, d0, dl); box('concrete', -xi, xi, fy - 0.8, fy, dl, d1);
    for (const sx of [-1, 1]) {
      box('concrete', sx * xi, sx * xo, fy - 0.8, fy - 0.02, dl, d1);
      box('concrete', sx * (g + lane), sx * hw, fy - 0.8, fy, d0, dl); box('concrete', sx * xo, sx * hw, fy - 0.8, fy, dl, d1);
      box('edge', sx * (g + lane), sx * (g + lane + 0.5), fy, fy + 0.06, d0, dl); box('edge', sx * xo, sx * (xo + 0.5), fy, fy + 0.06, dl, d1);
      box('edge', sx * (g - lane - 0.5), sx * (g - lane), fy, fy + 0.06, d0, dl); box('edge', sx * (xi - 0.5), sx * xi, fy, fy + 0.06, dl, d1);
      this._deckRail(parts, F, sx * (hw - 0.3), fy, o * d0, o * d1, opts.gap);
    }

    const cover = this.COVERS[style] || (style === 'solar' && this._solarHall(T, hw, fy)), bx = Math.max(xo + 0.9, g + this.carBox(T.model).hw + 0.6) + (T.model === 'funitel' ? 1.2 : 0);      // (bx: the operator's booth, clear of wide chairs)
    if (style === 'hood' || cover) {
      // piers under the deck, a stair up to it, the main girder on central columns
      for (const sx of [-1, 1]) for (const w of [d0 + 2, (d0 + d1) / 2, d1 - 2]) box('concrete', sx * Math.max(hw - 2.5, g + lane), sx * (hw - 0.8), low, fy - 0.8, w - 0.9, w + 0.9);
      if (T.model === 'cabin3s' && !opts.joint) this._strut(parts, 'galv', F, [-(hw + 3.3), 1.1, o * d1], [-(hw + 3.3), fy + 1.1, o * (d1 - this._stair(box, -(hw + 0.2), -(hw + 3.4), low, fy, d1, -1))], 0.12);
      const c = opts.back ? opts.wheel : this.turnAt(T), gy0 = H + (T.model === 'funitel' ? 3.1 : T.saddles ? 2.3 : 1.6), gy1 = gy0 + 3;
      for (const w of [opts.joint === 'front' ? wB - 8 : wA + 8, c]) box((cover && cover.col) || 'frame', -((cover && cover.colW) || 1.3), (cover && cover.colW) || 1.3, low, w === c && T.model !== 'funitel' ? H + this.wheelDY(T) - 2.4 : gy0, w - 1.3, w + 1.3);
      if (T.model !== 'funitel') box('frame', -(g - 1), g - 1, gy0, gy1 + 0.6, c - 6, Math.min(c + 6, wB - 4));          // bullwheel housing
      for (const sx of [-1, 1]) for (let w = opts.back ? wA + 5 : 2; w < (opts.back ? wB - 4 : Math.min(wB, c) - 1); w += 5) this._strut(parts, 'steel', F, [sx * (g - 3.2), gy0 + 0.2, o * w], [sx * (g - (T.model === 'funitel' ? 2.9 : T.saddles ? 0.5 : 0)), H + (T.saddles ? 1.5 : 1), o * w], 0.24);   // it carries the tyre beams
      // the hood: half a stretched capsule over the rail, glass with a red outline and roof rib
      const base = H + 2.2, hh = 6.5 + (T.enclosed ? 0.5 : 0), hwH = g + ext + 4.8 + (opts.extraW || 0) * 0.6;
      // at an angle station the two wings' hoods are cut square where they meet (a mitred joint)
      const mit = opts.bend != null ? hwH * Math.tan(opts.bend / 2) + 1 : 0;
      let wh = wA - 1;
      if (opts.joint !== 'front' && this._dy) while (wh < -1 && this._dy(wh - 1) > 0.6) wh += 0.5;
      const hA = opts.joint === 'front' ? -mit : wh, hB = opts.joint === 'back' ? mit : wB + 1;
      const nA = opts.joint === 'front' ? 0 : 8, nB = opts.joint === 'back' ? 0 : 8, bA = hA + nA, bB = hB - nB;
      box('frame', -(g - 3), g - 3, gy0, gy1, Math.max(wA + 3, hA + (opts.joint === 'front' ? 0 : 2)), wB - 4);          // the main girder, inside the cover
      const sAt = (w) => (w < bA ? Math.sqrt(Math.max(0, 1 - ((bA - w) / nA) ** 2)) : w > bB ? Math.sqrt(Math.max(0, 1 - ((w - bB) / nB) ** 2)) : 1);
      if (cover) {
        if (cover.hall) {                                                          // its shell, and a timber lining inside it
          for (const [c2, by] of [[cover, 0], [{ ...cover, sec: cover.sec.map(([x, y, key]) => [x, y, key === 'solar' ? 'timber' : key]).slice(cover.lined) }, 0.5]]) this._cover(parts, F, o, c2, hA + by, hB - by, 1 - by / hw, H - by, opts.joint, !opts.back);
          for (const sx of [-1, 1]) for (let w = hA + 6; w < hB; w += 6) for (let q = 2; q < cover.sec.length; q++) { const [xa, ya] = cover.sec[q - 1], [xb, yb] = cover.sec[q]; this._strut(parts, 'timber', F, [sx * (xa - 0.7), H + ya - 0.7, o * w], [sx * Math.max(0, xb - 0.7), H + yb - 0.7, o * w], 0.5); }   // glulam frames
        } else
        this._cover(parts, F, o, { ...cover, keep: g + ext + 2 }, hA, hB, hwH, base + (T.saddles ? 0.8 : 0), opts.joint, !opts.back);
        for (const sx of [-1, 1]) for (const w of [bA + 4, (bA + bB) / 2, bB - 4]) this._strut(parts, 'steel', F, [sx * (g - 3), gy1, o * w], [sx * (hwH - 1), base + 0.3, o * w], 0.45);
        if (opts.joint === 'front') return;
        box('glassy', bx, bx + 2.5, fy, fy + 3.2, d0 + 6, d0 + 10.5);              // operator's booth on the deck
        box('roof', bx - 0.2, bx + 2.7, fy + 3.2, fy + 3.6, d0 + 5.7, d0 + 10.8); box('concrete', bx, bx + 2.5, fy - 0.8, fy, d0 + 6, d0 + 10.5);
        return;
      }
      const NW = 48, NV = 12, P = [], I = [];
      const vert = (w, v) => { const s = sAt(w), k = Math.pow(s, 0.7); return [hwH * s * Math.cos(v), base + hh * k * Math.sin(v), o * w]; };
      for (let a = 0; a <= NW; a++) for (let b = 0; b <= NV; b++) {
        P.push(...vert(hA + ((hB - hA) * a) / NW, (Math.PI * b) / NV));
        if (a < NW && b < NV) { const q = a * (NV + 1) + b, r = q + NV + 1; I.push(q, r, r + 1, q, r + 1, q + 1); }
      }
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); hg.setIndex(I); hg.computeVertexNormals();   // (shared points: a smooth curve)
      parts.add('hood', hg, F);
      const outline = [], rib = [];
      for (let a = 0; a <= NW; a++) { const w = hA + ((hB - hA) * a) / NW; outline.push(new THREE.Vector3(...vert(w, 0))); rib.push(new THREE.Vector3(...vert(w, Math.PI / 2))); }
      for (let a = NW; a >= 0; a--) { const w = hA + ((hB - hA) * a) / NW; outline.push(new THREE.Vector3(...vert(w, Math.PI))); }
      parts.add('accent', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 160, 0.5, 6, true), F);
      parts.add('accent', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib), 80, 0.35, 6, false), F);
      // name band under the hood's edge, and hangers from the girder up to the hood
      for (const sx of [-1, 1]) {
        box('accent', sx * (hwH - 0.6), sx * (hwH - 0.1), base - 2.2, base - 0.2, bA + 2, bB - 2);
        box('dark', sx * (hwH - 0.7), sx * (hwH - 0.5), base - 1.8, base - 0.6, bA + 3, bA + 16);
        for (const w of [bA + 4, (bA + bB) / 2, bB - 4]) this._strut(parts, 'steel', F, [sx * (g - 3), gy1, o * w], [sx * (hwH - 0.8), base - 0.2, o * w], 0.45);
      }
      // operator's booth on the deck
      if (opts.joint === 'front') return;
      box('glassy', bx, bx + 2.5, fy, fy + 3.2, d0 + 6, d0 + 10.5);
      box('roof', bx - 0.2, bx + 2.7, fy + 3.2, fy + 3.6, d0 + 5.7, d0 + 10.8); box('concrete', bx, bx + 2.5, fy - 0.8, fy, d0 + 6, d0 + 10.5);
      return;
    }

    if (style === 'wedge') return this._wedgeShell(parts, F, T, o, wA, wB, opts, { H, g, hw, fy, low, box, d0, d1 });

    // 'building', after the Jasná funitel station: a stone ground floor (windows, a door under a canopy)
    // up to the deck; above it the hall, its lower part one long window band with mullions and its upper
    // part clad in the lift's colour in panels; the end where the line leaves leans out over it, and a
    // dark flat roof with a coloured fascia. Along one side a railed gallery at deck level, and at the
    // back a darker control block standing above the roof with its antennas.
    const top = Math.max(H + 7, fy + 12) + (T.saddles && this._dy ? clamp(this._dy(-11), 0, 8) : 0), lean = 5;   // over a carriage on a steep rope
    const bw0 = opts.joint === 'front' ? wA : wA + (opts.front ? 4 : 1), bw1 = opts.joint === 'back' ? wB : wB - (opts.back ? 4 : 3);
    const leanF = opts.joint === 'front' ? 0 : lean + 2, leanB = opts.joint === 'back' ? 0 : (opts.back ? lean : 0) + 2;
    this._floorSlab(parts, 'stone', F, T, o, -(hw - 1), hw - 1, low, fy - 0.8, bw0 + 1, bw1 - 1);
    const band = fy + (top - fy) * 0.55;                                       // top of the window band
    const along = (w0, w1, y0, y1, w) => y0 + (y1 - y0) * ((w - w0) / (w1 - w0));   // a leaning end's edge
    for (const sx of [-1, 1]) {
      for (let w = bw0 + 4; w < bw1 - 4; w += 4) box('glassy', sx * (hw - 1.1), sx * (hw - 0.8), 1.2, Math.max(2, fy - 3), w, w + 2.2);   // ground-floor windows
      // the hall's side wall: a trapezoid (the ends lean outward), cladding over the window band
      this._prism(parts, 'accent', F, o, sx > 0 ? hw - 0.6 : -hw, sx > 0 ? hw : -hw + 0.6,
        [[bw0 - leanF * ((band - fy + 1) / (top - fy + 1)), band], [bw1 + leanB * ((band - fy + 1) / (top - fy + 1)), band], [bw1 + leanB, top], [bw0 - leanF, top]]);
      box('glass', sx * (hw - 0.4), sx * hw, fy + 0.4, band, bw0 + 1, bw1 - 1);                                  // the window band
      for (let w = bw0 + 1; w <= bw1 - 1; w += 2.6) box('dark', sx * (hw - 0.05), sx * (hw + 0.3), fy + 0.4, band, w - 0.12, w + 0.12);   // mullions
      for (const y of [fy + 0.4, (fy + band) / 2, band]) box('dark', sx * (hw - 0.05), sx * (hw + 0.3), y - 0.12, y + 0.12, bw0 + 1, bw1 - 1);   // transoms
      for (let y = band + 1.6; y < top - 0.5; y += 1.6) box('dark', sx * hw, sx * (hw + 0.08), y - 0.04, y + 0.04, bw0 + 1, bw1 - 1);   // cladding panel joints
      for (let w = bw0 + 3; w < bw1 - 1; w += 3.2) box('dark', sx * hw, sx * (hw + 0.08), band, top - 0.2, w - 0.04, w + 0.04);
      // leaning corner posts at the line end
      if (opts.joint !== 'front') this._bar(parts, 'accent', F, [sx * (hw - 0.3), fy - 1, o * bw0], [sx * (hw - 0.3), top, o * (bw0 - leanF)], 0.7, 0.9);
    }
    // the end where the line leaves: a leaning wall, glazed up to the band and clad above, with a cutout per track
    if (opts.joint !== 'front') this._frontWall(parts, F, T, o, bw0, bw0 - leanF, fy - 1, top, hw - 0.6, ['glass', 'accent', band]);
    if (opts.back && opts.joint !== 'back') this._frontWall(parts, F, T, o, bw1 - 0.5, bw1 + leanB - 0.5, fy - 1, top, hw - 0.6, ['glass', 'accent', band]);   // a mid-station's far end
    box('roof', -hw - 0.6, hw + 0.6, top, top + 0.9, bw0 - leanF - 0.6, bw1 + leanB + 0.6);
    box('accent', -hw - 0.7, hw + 0.7, top - 0.5, top, bw0 - leanF - 0.7, bw1 + leanB + 0.7);
    box('frame', -hw + 0.7, hw - 0.7, top - 0.7, top - 0.5, bw0 - leanF + 0.8, bw1 + leanB - 0.8);         // the ceiling, and the walls' lining
    for (const sx of [-1, 1]) box('frame', sx * (hw - 0.7), sx * (hw - 0.6), band, top - 0.5, bw0 + 0.5, bw1 - 0.5);
    // the back: a closed wall leaning a little, clad like the sides
    if (!opts.back) this._prism(parts, 'accent', F, o, -hw, hw, [[bw1, fy - 1], [bw1 + 0.7, fy - 1], [bw1 + 2.7, top], [bw1 + 2, top]]);
    if (opts.joint) return;                                                    // a mid-station wing: no gallery or tower
    // gallery along one side at deck level, on brackets, railed
    const gx = hw + 0.2, gw = 1.8;
    box('grate', gx, gx + gw, fy - 1.0, fy - 0.8, bw0 + 2, bw1 - 2);
    for (let w = bw0 + 2; w <= bw1 - 2; w += 4) {
      this._strut(parts, 'galv', F, [gx + gw, fy - 0.8, o * w], [gx + gw, fy + 0.3, o * w], 0.08);
      this._strut(parts, 'galv', F, [gx, fy - 3, o * w], [gx + gw, fy - 0.95, o * w], 0.12);
    }
    this._strut(parts, 'galv', F, [gx + gw, fy + 0.3, o * (bw0 + 2)], [gx + gw, fy + 0.3, o * (bw1 - 2)], 0.08);
    // control block at the back, darker, above the roof, with a window band and antennas
    const cx = -hw * 0.4, cw2 = hw * 0.55, cb0 = bw1 - 11, cb1 = bw1 - 1;
    box('roof', cx - cw2, cx + cw2, top + 0.9, top + 5.5, cb0, cb1);
    box('glass', cx - cw2 - 0.05, cx + cw2 + 0.05, top + 2.3, top + 4.3, cb0 + 0.6, cb1 - 0.6);
    box('dark', cx - cw2 - 0.4, cx + cw2 + 0.4, top + 5.5, top + 5.9, cb0 - 0.4, cb1 + 0.4);
    for (const dx of [-cw2 * 0.5, cw2 * 0.4]) this._strut(parts, 'galv', F, [cx + dx, top + 5.9, o * (cb0 + 3)], [cx + dx, top + 10.5, o * (cb0 + 3)], 0.14);
    // entrance: a canopy over a door in the stone floor
    const ds = opts.door || 1;
    box('dark', ds * (hw - 1), ds * (hw - 0.5), 0, 6, bw1 - 11, bw1 - 3);
    box('roof', ds * (hw - 0.5), ds * (hw + 3), 6.4, 6.8, bw1 - 12, bw1 - 2);
  },

  // The wall across the end where the line leaves (shell coordinates: z = o * w), from wB at y0 leaning
  // out to wT at y1, with a framed cutout over each track that the carriers pass through: as wide as
  // the carriers (a funitel's: its pair of ropes) with room to spare, from the deck up past the rope and
  // the grips. key: the wall's material, or [below, above, y] to split it at height y.
  _frontWall(parts, F, T, o, wB, wT, y0, y1, hw, key) {
    const g = T.gauge, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs)), ce = this.carrierExtent(T);
    const ow = Math.max(ce.hw + 1.2, ext + 1.2), off = this._dy ? this._dy(Math.min(wB, wT) - 3) : 0, sill = Math.max(y0, this.deckY(T) - 1);
    const oy0 = sill + Math.min(0, off), oy1 = Math.min(y1 - 0.8, this.stationH(T) + 0.9 * CS + Math.max(0, off));
    const wAt = (y) => wB + (wT - wB) * ((y - y0) / (y1 - y0)), t = 0.5;
    const [kLow, kHigh, ySplit] = Array.isArray(key) ? key : [key, key, y1];
    const panel = (x0, x1, ya, yb) => {
      if (x1 - x0 < 0.05 || yb - ya < 0.05) return;
      const cut = Math.min(Math.max(ySplit, ya), yb);
      for (const [k, a, b] of [[kLow, ya, cut], [kHigh, cut, yb]]) if (b - a > 0.05)
        this._prism(parts, k, F, o, x0, x1, [[wAt(a), a], [wAt(a) + t, a], [wAt(b) + t, b], [wAt(b), b]]);
    };
    const xs = [-hw, -g - ow, -g + ow, g - ow, g + ow, hw];
    panel(xs[0], xs[1], y0, y1); panel(xs[2], xs[3], y0, y1); panel(xs[4], xs[5], y0, y1);   // beside and between the tracks
    for (const sx of [-1, 1]) {
      const a = sx * g - ow, b = sx * g + ow;
      panel(a, b, oy1, y1); if (oy0 > y0) panel(a, b, y0, oy0);                                           // over and under the cutout
      // the cutout's frame: jambs, a lintel and a sill, leaning with the wall
      const P = (x, y) => [x, y, o * (wAt(y) - 0.1)];
      this._bar(parts, 'dark', F, P(a, oy0), P(a, oy1), 0.35, 0.35);
      this._bar(parts, 'dark', F, P(b, oy0), P(b, oy1), 0.35, 0.35);
      this._bar(parts, 'dark', F, P(a - 0.2, oy1), P(b + 0.2, oy1), 0.45, 0.45);
      this._bar(parts, 'dark', F, P(a - 0.2, oy0), P(b + 0.2, oy0), 0.3, 0.3);
    }
  },

  // 'wedge', after a modern gondola station: a concrete podium (garage doors, stone panels) up to the
  // deck, the hall above all glass with mullions under one big roof plane that rises towards the line
  // and overhangs it; the glass end leans out over the line too. Low at the back.
  _wedgeShell(parts, F, T, o, wA, wB, opts, c) {
    const { H, g, hw, fy, low, box } = c;
    const bw0 = opts.joint === 'front' ? wA : wA + (opts.front ? 4 : 1), bw1 = opts.joint === 'back' ? wB : wB - (opts.back ? 4 : 3);
    const hiF = opts.joint === 'front' ? 0 : 1;                                // a mid-station's second wing stays low at the joint
    const topF = Math.max(H + 10, fy + 19) * (hiF ? 1 : 0.7), topB = Math.max(H + 3, fy + 7);
    const leanF = opts.joint === 'front' ? 0 : 6;
    const roofAt = (w) => topF + (topB - topF) * ((w - (bw0 - leanF)) / (bw1 - (bw0 - leanF)));
    // podium
    this._floorSlab(parts, 'concrete', F, T, o, -(hw - 1), hw - 1, low, fy - 0.8, bw0 + 1, bw1 - 1);
    for (const sx of [-1, 1]) for (let w = bw0 + 5, k = 0; w < bw1 - 5; w += 5, k++) {
      box(k % 3 === 2 ? 'stone' : 'dark', sx * (hw - 1.1), sx * (hw - 0.8), 0.3, Math.min(fy - 1.5, 3.8), w, w + 3.8);   // garage doors / stone panels
    }
    // glass side walls under the sloping roof, the line end leaning out
    for (const sx of [-1, 1]) {
      this._prism(parts, 'glass', F, o, sx > 0 ? hw - 0.3 : -hw, sx > 0 ? hw : -hw + 0.3,
        [[bw0, fy - 0.8], [bw1, fy - 0.8], [bw1, roofAt(bw1)], [bw0 - leanF, roofAt(bw0 - leanF)]]);
      for (let w = bw0; w <= bw1; w += 3) {                                     // mullions up to the roof
        const w2 = w === bw0 ? bw0 - leanF : w;
        this._bar(parts, 'dark', F, [sx * hw, fy - 0.8, o * w], [sx * hw, roofAt(w2) - 0.2, o * w2], 0.22, 0.22);
      }
      for (const f of [0.33, 0.66]) {                                            // transoms
        const yA = fy + (roofAt(bw0) - fy) * f, yB = fy + (roofAt(bw1) - fy) * f;
        this._bar(parts, 'dark', F, [sx * hw, yA, o * bw0], [sx * hw, yB, o * bw1], 0.18, 0.18);
      }
      this._bar(parts, 'concrete', F, [sx * (hw - 0.4), fy - 0.8, o * bw0], [sx * (hw - 0.4), roofAt(bw0 - leanF), o * (bw0 - leanF)], 0.8, 1.0);   // leaning edge fin
    }
    // the roof plane: a thick slab rising towards the line, overhanging the open end
    const r0 = bw0 - leanF - 4, r1 = bw1 + 1.5;
    this._prism(parts, 'roof', F, o, -hw - 1.2, hw + 1.2, [[r0, roofAt(r0)], [r1, roofAt(r1)], [r1, roofAt(r1) + 1.1], [r0, roofAt(r0) + 1.1]]);
    this._prism(parts, 'accent', F, o, -hw - 1.25, hw + 1.25, [[r0 - 0.1, roofAt(r0) - 0.1], [r0 + 0.6, roofAt(r0 + 0.6) - 0.1], [r0 + 0.6, roofAt(r0 + 0.6) + 1.2], [r0 - 0.1, roofAt(r0) + 1.2]]);
    // the glass end leaning out over the line, with a cutout per track
    if (opts.joint !== 'front') this._frontWall(parts, F, T, o, bw0, bw0 - leanF, fy - 0.8, roofAt(bw0 - leanF), hw - 0.3, 'glass');
    if (opts.back && opts.joint !== 'back') this._frontWall(parts, F, T, o, bw1 - 0.5, bw1 - 0.5, fy - 0.8, roofAt(bw1), hw - 0.3, 'glass');   // a mid-station's far end
    // the back wall: concrete, closed
    if (!opts.back) box('concrete', -hw, hw, fy - 0.8, roofAt(bw1), bw1 - 0.6, bw1);
    if (opts.joint) return;
    // a stair up to the deck outside, and a small terrace at the back
    this._stair(box, -(hw + 0.2), -(hw + 3.2), low, fy, bw1 - 4, -1);
  },

  // A concrete stair from the ground up to a deck at height y, between x0 and x1: solid at its foot, a flight on columns
  // higher up. Its foot is at w0 and it climbs along the station, outward (dir 1) or inward (-1). Returns its length.
  _stair(box, x0, x1, low, y, w0, dir) {
    const n = Math.max(1, Math.ceil(y / 0.55)), at = (k) => w0 + 0.9 * (dir > 0 ? k : -k - 1), xm = (x0 + x1) / 2;
    for (let k = 0; k < n; k++) {
      const top = (y / n) * (k + 1), solid = top < 3.5;
      box('concrete', x0, x1, solid ? low : top - 1.2, top, at(k), at(k) + 0.9);
      if (!solid && (k % 7 === 0 || k === n - 1)) box('concrete', xm - 0.5, xm + 0.5, low, top - 1, at(k), at(k) + 0.9);
    }
    return 0.9 * n;
  },

  // A floor slab from x0 to x1 and w0 to w1 (outward) with its top at y, stepping down under the tracks where
  // carriers come up over its edge. bottom: its underside.
  _floorSlab(parts, key, F, T, o, x0, x1, bottom, y, w0, w1) {
    const g = T.gauge, hw = this.carrierExtent(T).hw + 0.6, low = this.stationH(T) - this.hangOf(T) - 0.7, off = this._dy, lead = this.carrierLead(T);
    const put = (a, b, top, u0, u1) => { if (b > a && u1 > u0 && top > bottom) this._box(parts, key, F, b - a, top - bottom, u1 - u0, (a + b) / 2, (top + bottom) / 2, o * (u0 + u1) / 2); };
    let we = w0;                                                 // from here on the whole slab is at full height
    while (off && we < Math.min(lead, w1) && low + off(we - lead) < y) we += 1;
    we = Math.min(we, w1);
    put(x0, x1, y, we, w1);
    for (const [a, b] of [[x0, -g - hw], [-g + hw, g - hw], [g + hw, x1]]) put(a, b, y, w0, we);
    for (const sx of g ? [-1, 1] : [1]) for (let u = w0; u < we; u += 1) put(Math.max(x0, sx * g - hw), Math.min(x1, sx * g + hw), Math.min(y, low + off(u - lead)), u, Math.min(we, u + 1));
  },

  // station hall: plinth, columns, glass side walls (+ an end wall at `endWall` = ±1), fascia, gabled roof
  // ---- aerial tramway stations, after real jig-back stations ----
  // A concrete podium holds the ticket hall; the cabin hall sits on top, with an island platform
  // between the two tracks at cabin-floor height (the cabins dock in pits beside it). The track ropes
  // run in over saddles hung from the roof trusses at the open portal, then over a curved saddle down to
  // counterweights in pits (valley) or around anchor bollards (mountain). The haul rope turns on a big horizontal
  // wheel: the tensioned return wheel in the valley, the drive wheel with motor and gearbox on top.
  // Local frame: z = o * w, where w is the distance outward from the line (w < 0 is towards the line).
  tramFloor(T) { return this.stationH(T) - T.floorDepth * CS; },   // cabin floor above the station node
  tramCabinW(T) { return (T.cabinHW || 2.1) * CS + 0.4; },                  // half width of a cabin's pit
  // How far (m along the rope) a group tramway's cabins sit apart (centre to centre)
  groupSpan(T, n) { return T.group ? (n - 1) * T.groupGap : 0; },
  // A group tramway's group docks out on the line side of the node, so at a mid-station each section
  // has its own berth in its own wing. The track rope runs on level this far out from every station
  // (the dock, long enough for the biggest group) before its span begins; the group stops centred on it.
  tramDock(T) { return T.group ? this.groupSpan(T, Math.max(...T.group)) + 8.5 : 0; },
  // At a mid-station each section has a berth of its own in its own wing. Its cabins stop this far from the node (their
  // inner end), clear of the other wing however the line turns there.
  tramInner(T) { return T.gauge + this.tramCabinW(T) + 1.5; },
  tramHalf(T) { return this.groupSpan(T, T.group ? Math.max(...T.group) : 1) / 2 + this.carBox(T.model).hd; },     // half the length of a cabin, or of the biggest group
  tramBerth(T, mid) { return (mid ? this.tramInner(T) + this.tramHalf(T) : this.tramDock(T) / 2) * this.scale(T); },            // the middle of the cabins where they stop, out from the node
  // The machinery between the berth and the node, each this far out from the node: the end of the pit, the sheave where the
  // haul rope goes down through it, and the curved saddle (radius R) where the track ropes go down to their anchor.
  tramMid(low, up) {
    const T = up.T, t = Math.tan(this.bendAngle(low, up) * Math.PI / 360), inner = this.tramInner(T);
    const joint = t * (T.gauge + Math.max(...T.ropes.map(Math.abs)) + 0.6), R = Math.min(3.5, (inner - joint) * 0.4), pit = inner - R;
    return { pit, R, haul: inner - 0.4 * R, track: (joint + pit + R) / 2, rope: inner - 0.4 * R + 1.2, past: this.junctionReach(T).hw * t + 1 };
  },
  // One bay of a tramway hall's wall, after photos of the real ones: glass between steel columns (classic), ribbed sheet metal
  // (austria: Dachstein), bare concrete (zermatt: Trockener Steg), granite with white windows (lomnica: Skalnaté pleso,
  // for the single-cabin tramway). put(key, t0, t1, y0, y1, u0, u1): a box, t out from the wall's face, u along it.
  _tramBay(put, style, k, y0, y1, u0, u1) {
    const c = (u0 + u1) / 2, key = { austria: 'clad', zermatt: 'smooth', lomnica: 'stone' }[style];
    if (!key) { put('glass', -0.4, 0, y0, y1 - 0.4, u0, u1); return; }
    put(key, -0.6, 0, y0, y1 - 0.2, u0, u1);
    if (style === 'lomnica') {
      for (let y = y0 + 1.6; y + 4.5 < y1; y += 5.5) { put('shell', -0.86, 0.1, y - 0.3, y + 3.1, c - 1.8, c + 1.8); for (const u of [c - 0.8, c + 0.8]) put('tint', -0.9, 0.14, y, y + 2.8, u - 0.7, u + 0.7); }
    } else if (style === 'austria') { put('dark', -0.66, 0.06, y0 + 1.8, y0 + 5, u0 + 0.5, u1 - 0.5); put('tint', -0.7, 0.1, y0 + 2, y0 + 4.8, u0 + 0.7, u1 - 0.7); }
    else if (k % 3 === 1) put('tint', -0.66, 0.05, y0 + 2.4, y0 + 4, u0 + 0.6, u1 - 0.6);
  },
  // the lowest ground under a building (x0..x1 across, w0..w1 outward), and a bit: how far down its foundation reaches
  _lowGround(F, o, x0, x1, w0, w1) {
    const v = new THREE.Vector3(), y = v.setFromMatrixPosition(F).y; let low = -8;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      v.set(x0 + ((x1 - x0) * i) / 4, 0, o * (w0 + ((w1 - w0) * j) / 4)).applyMatrix4(F);
      low = Math.min(low, Terrain.height(v.x, v.z) - y - 3);
    }
    return low;
  },
  // The stations of the single-cabin tramway, after photos of Skalnaté pleso (valley) and Lomnický štít: one narrow berth
  // lined with boards, a platform on either side. The track ropes lie on deep blue beams reaching out over it from a
  // trestle behind the cabin (nothing can hold them beside it: a bar of its hanger passes there), the haul rope between them.
  _singleStation(parts, F, T, o, valley) {
    const H = this.stationH(T), fy = this.tramFloor(T), cw = this.tramCabinW(T), W0 = -13, BAY = 8, W1 = 26, top = H + (valley ? 8.6 : 10.8), yo = top - 3.4;   // higher on top: a carriage comes up over the edge there
    const box = (key, x0, x1, y0, y1, w0, w1) => this._box(parts, key, F, Math.abs(x1 - x0), y1 - y0, Math.abs(w1 - w0), (x0 + x1) / 2, (y0 + y1) / 2, o * (w0 + w1) / 2);
    const tube = (a, b, r, key = 'galv') => this._tube(parts, key, F, [a[0], a[1], o * a[2]], [b[0], b[1], o * b[2]], r);
    const xa = valley ? -8.2 : -5.4, xb = valley ? 4.8 : 5.4;      // the berth: in the valley the platform on one side is the broad one
    const X0 = valley ? -25 : -17, X1 = valley ? 22 : 17, low = this._lowGround(F, o, X0, X1, W0, W1);
    // the berth: its floor, platforms, walls, boards and roof
    this._floorSlab(parts, 'stone', F, T, o, xa - 2.7, xb + 2.7, low, fy - 4, W0, W1);
    box('concrete', xa, xb, fy - 4, fy, BAY, W1 - 3); box('concrete', xa, -cw, fy - 4, fy, W0, BAY); box('concrete', cw, xb, fy - 4, fy, W0, BAY);
    for (const [x0, x1, i0, i1] of [[xa - 2.7, xa - 0.3, xa - 0.3, xa], [xb + 0.3, xb + 2.7, xb, xb + 0.3]]) { box('stone', x0, x1, fy - 4, top, W0, W1); box('timber', i0, i1, fy, yo, W0 + 2.6, W1 - 3); }
    box('timber', xa, xb, yo - 0.3, yo, W0 + 2.6, W1 - 3); box('timber', xa, xb, fy, yo, W1 - 3.3, W1 - 3); box('stone', xa, xb, fy - 4, top, W1 - 3, W1);
    box('dark', -3.4, -0.4, fy, fy + 5.2, W1 - 3.45, W1 - 3.3);                                         // the door to it, at the back
    if (valley) for (const [x0, x1] of [[xa - 2.7, xa], [xb, xb + 2.7]]) box('block', x0, x1, low, top, W0 - 1.5, W0 + 1);   // the portal of pale blocks
    box(valley ? 'block' : 'stone', xa - 2.7, xb + 2.7, yo, top, W0 - (valley ? 1.5 : 0), W0 + 2.6);
    if (valley) box('roof', xa - 3, xb + 3, top, top + 0.7, W0 - 1.8, W1 + 0.3);
    // railings, open where the cabin's doors stop; at the mouth, bent tubes that guide the cabin in
    const rail = (x0, w0, x1, w1) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, w1 - w0) / 3)), at = (k, y) => [x0 + ((x1 - x0) * k) / n, fy + y, w0 + ((w1 - w0) * k) / n];
      for (const y of [1.3, 2.6]) tube(at(0, y), at(n, y), 0.09); for (let k = 0; k <= n; k++) tube(at(k, 0), at(k, 2.6), 0.09);
    };
    for (const sx of [-1, 1]) {
      const x = sx * (cw + 0.2);
      rail(x, W0 + 0.4, x, -3.6); rail(x, 3.6, x, BAY + 0.2); rail(x, W0 + 0.4, sx < 0 ? xa : xb, W0 + 0.4);
      for (const y of valley ? [2.9] : [1.6, 4.4]) {
        const horn = [[0, y, -7], [0.1, y, W0], [1.2, y + 1, W0 - 2.2], [3, y + 2, W0 - 3.6], [4.8, y + 2.5, W0 - 4.4]].map(([u, v, w]) => new THREE.Vector3(x + sx * u, fy + v, o * w));
        parts.add('shell', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(horn, false, 'centripetal'), 24, 0.26, 8, false), F);
        for (const e of [horn[0], horn[4]]) { const cap = new THREE.SphereGeometry(0.26, 8, 6); cap.translate(e.x, e.y, e.z); parts.add('shell', cap, F); }
        tube([x + sx * 4.6, fy + y + 2.4, W0 - 4.3], [x + sx * 2.6, fy - 1.2, W0], 0.2, 'shell');
      }
    }
    rail(-cw - 0.2, BAY + 0.2, cw + 0.2, BAY + 0.2);
    // track ropes on the blue beams, over the trestle and through the back wall; the haul rope, turned aside to the wheel
    for (const x of [-2, 2]) {
      box('house:pisteBlue', x - 0.25, x + 0.25, H - 1.7, H - 0.3, -11, 12);
      tube([x, H - 0.21, 0], [x, H - 0.21, W1 - 3], 0.2, 'dark');
      for (const w of [9, 11.6]) tube([x * 1.25, fy, w], [x, H - 1.7, w], 0.24);
      for (let k = 0; k < 3; k++) { const y = (j) => fy + ((H - 1.7 - fy) * j) / 3, u = (j) => x * (1.25 - j / 12); tube([u(k), y(k), k % 2 ? 11.6 : 9], [u(k + 1), y(k + 1), k % 2 ? 9 : 11.6], 0.13); }
    }
    for (const w of [9, 11.6]) for (let k = 0; k < 3; k++) {
      const y = (j) => fy + ((H - 2.4 - fy) * j) / 3, u = (j) => 2 * (1.25 - j / 12);
      tube([-u(k), y(k), w], [u(k + 1), y(k + 1), w], 0.13); tube([u(k), y(k), w], [-u(k + 1), y(k + 1), w], 0.13); tube([-u(k + 1), y(k + 1), w], [u(k + 1), y(k + 1), w], 0.16);
    }
    for (const x of [-1, 1]) this._cyl(parts, 'dark', F, 0.7, 0.7, 0.3, x * (T.ropes[2] + 0.75), H - 2.15, o * 11.4, 14);
    this._bullwheel(parts, F, 4.2, 0, H - 2, o * 17.6, 'bully');
    box('galv', -0.9, 0.9, fy, H - 2.8, 16.7, 18.5);
    if (!valley) {
      // the summit: two granite blocks either side of the berth, standing on the rock, under a dark metal crown with a gable
      // in the middle; behind it the observatory's dome and its masts
      for (const sx of [-1, 1]) {
        box('stone', sx * 8, sx * 17, low, yo, W0, W1); box('stone', sx * 5.4, sx * 8.1, low, fy - 4, W0, W1);
        this._prism(parts, 'stone', F, o, sx < 0 ? -17 : 5.4, sx < 0 ? -5.4 : 17, [[W0 + 0.2, fy], [W0 + 0.2, low], [W0 - 5, low]]);           // the foot of the walls slopes out
        for (const y of [fy + 1, fy + 8]) { box('shell', sx * 16.9, sx * 17.12, y, y + 3.2, 4, 7.6); box('tint', sx * 16.9, sx * 17.18, y + 0.2, y + 3, 4.2, 7.4); }
      }
      box('bronze', -17.8, 17.8, yo, top + 1.6, W0 - 1.2, W1 + 0.4); box('roof', -18, 18, top + 1.6, top + 2.1, W0 - 1.4, W1 + 0.6);
      const sh = new THREE.Shape([[-4.6, 0], [4.6, 0], [0, 4.8]].map(([x, y]) => new THREE.Vector2(x, y))), peak = new THREE.ExtrudeGeometry(sh, { depth: 10, bevelEnabled: false });
      peak.translate(0, top + 1.6, Math.min(o * (W0 - 1.2), o * (W0 + 8.8))); parts.add('bronze', peak, F);
      this._cyl(parts, 'shell', F, 3.6, 3.6, 2.4, 10, top + 2, o * 16, 20);
      const dome = new THREE.SphereGeometry(3.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.translate(10, top + 4.4, o * 16); parts.add('shell', dome, F);
      for (const [x, w, h] of [[-12, 18, 15], [-8, 22, 10]]) { tube([x, top + 2, w], [x, top + 2 + h, w], 0.22); for (const k of [0.55, 0.8]) tube([x - 1.2, top + 2 + h * k, w], [x + 1.2, top + 2 + h * k, w], 0.09); }
      return;
    }
    // the valley: a long granite house on one side, a low wing on the other, the observatory's dark tower and a red roof behind
    const bays = (x0, x1, w0, w1, y1, faces) => {
      const y0 = Math.max(1, low), run = (put, u0, u1) => { const n = Math.max(1, Math.round((u1 - u0) / 6)), b = (u1 - u0) / n; for (let k = 0; k < n; k++) this._tramBay(put, 'lomnica', k, y0, y1, u0 + k * b, u0 + (k + 1) * b); };
      box('stone', x0, x1, low, y0, w0, w1);
      if (faces.includes('f')) run((key, a, b, q0, q1, u0, u1) => box(key, u0, u1, q0, q1, w0 - b, w0 - a), x0, x1);
      if (faces.includes('b')) run((key, a, b, q0, q1, u0, u1) => box(key, u0, u1, q0, q1, w1 + a, w1 + b), x0, x1);
      for (const [f, x, s] of [['l', x0, -1], ['r', x1, 1]]) if (faces.includes(f)) run((key, a, b, q0, q1, u0, u1) => box(key, x + s * a, x + s * b, q0, q1, u0, u1), w0, w1);
    };
    bays(X0, xa - 2.7, -8, W1, 18.4, 'fbl');
    this._prism(parts, 'stone', F, o, X0, xa - 2.7, [[-8, 18.2], [W1, 18.2], [(W1 - 8) / 2, 24]]);
    this._prism(parts, 'roof', F, o, X0 - 1, xa - 2.7, [[-9.6, 17.6], [-8, 17.6], [(W1 - 8) / 2, 24], [W1, 17.6], [W1 + 1.6, 17.6], [(W1 - 8) / 2, 25]]);
    bays(xb + 2.7, X1, -5, 12, 12.6, 'fr'); box('roof', xb + 2.7, X1 + 0.6, 12.4, 13.1, -5.6, 12);
    const tx = xb + 3.4, y = top;
    box('bronze', tx, tx + 13, low, y + 17, 12, W1 - 1); box('block', tx - 0.3, tx + 13.3, y + 17, y + 17.8, 11.7, W1 - 0.7);
    for (let k = 0; k < 8; k++) for (const u of [2, 9]) {
      const q = y + 13.8 - k * 4.2;
      box('shell', tx + u - 0.2, tx + u + 2.2, q - 0.2, q + 2, 11.86, W1 - 0.86); box('tint', tx + u, tx + u + 2, q, q + 1.8, 11.8, W1 - 0.8);
      box('shell', tx + 0.2, tx + 13.14, q - 0.2, q + 2, 12.8 + u * 0.9, 15.2 + u * 0.9); box('tint', tx + 0.2, tx + 13.2, q, q + 1.8, 13 + u * 0.9, 15 + u * 0.9);
    }
    const dome = new THREE.SphereGeometry(4.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.translate(tx + 6.5, y + 17.8, o * 18.5); parts.add('galv', dome, F);
    this._prism(parts, 'marker', F, o, xa - 3.2, xb + 3.2, [[9, y + 0.6], [W1 + 0.5, y + 0.6], [W1 - 3.5, y + 5.4], [13, y + 5.4]]);
    box('dark', xa + 1, xa + 5, 0, 5, W1, W1 + 0.3); box('marker', xa - 1, xa + 7, 5.4, 5.9, W1, W1 + 3.5);           // the entrance, at the back
  },
  // mid: one wing of a mid-station (see tramMid), open at the back, where the other wing meets it
  tramStation(parts, F, T, o, valley, style, mid = null) {
    if (T.single) return this._singleStation(parts, F, T, o, valley);
    const H = this.stationH(T), g = T.gauge, fy = this.tramFloor(T), hw = g + (!mid && style && style !== 'classic' ? 9 : 14), cw = this.tramCabinW(T), D = mid ? this.junctionReach(T).out - 3 : this.tramDock(T), ext = Math.max(0, D + 3 - 14);
    const plain = (key) => (style === 'zermatt' && key === 'concrete' ? 'smooth' : key);      // (no blotches)
    const box = (key, x0, x1, y0, y1, w0, w1) =>
      this._box(parts, plain(key), F, Math.abs(x1 - x0), y1 - y0, Math.abs(w1 - w0), (x0 + x1) / 2, (y0 + y1) / 2, o * (w0 + w1) / 2);
    const W0 = -14 - ext, W1 = mid ? mid.past : 43, BAY = mid ? -mid.pit : 14, R0 = -17 - ext, R1 = W1 + 1.5;      // a group tramway's dock lengthens the front
    const [rh, drop] = mid ? [9, 0] : style === 'zermatt' ? [19, 14] : style === 'austria' ? [15, 6] : [9, 6], shut = style && style !== 'classic';
    const roofAt = (w) => H + rh - drop * (w - R0) / (R1 - R0);   // roof rises towards the line, like the rope
    // podium: foundation + ground floor, then the upper floor behind the cabin bays. On a slope the
    // foundation becomes a concrete substructure reaching down to the lowest ground under the building.
    const low = this._lowGround(F, o, -hw, hw, W0, W1);
    this._floorSlab(parts, plain('concrete'), F, T, o, -hw, hw, low, fy - 4, W0, W1);
    box('concrete', -hw, hw, fy - 4, fy, BAY, W1);
    if (style === 'zermatt') {                                                  // the balcony inside, over the back platform
      box('concrete', -hw, hw, fy + 7.4, fy + 8, W1 - 8, W1 - 1.2);
      for (const y of [fy + 9.2, fy + 10.4]) box('steel', -hw, hw, y, y + 0.15, W1 - 8, W1 - 7.8);
      for (let x = -hw + 0.6; x < hw; x += (2 * hw - 1.2) / 8) box('steel', x - 0.1, x + 0.1, fy + 8, fy + 10.4, W1 - 8, W1 - 7.8);
      for (const x of [-hw * 0.5, hw * 0.5]) box('steel', x - 0.3, x + 0.3, fy, fy + 7.4, W1 - 7.8, W1 - 7.2);
      for (const sx of [-1, 1]) {                                               // and on along both side walls, out to the portal
        box('concrete', sx * (hw - 2.4), sx * (hw - 0.4), fy + 7.4, fy + 8, W0 + 2, W1 - 8);
        box('steel', sx * (hw - 2.4), sx * (hw - 2.25), fy + 10.3, fy + 10.45, W0 + 2, W1 - 8);
        for (let w = W0 + 2; w < W1 - 8; w += 2.4) box('steel', sx * (hw - 2.4), sx * (hw - 2.2), fy + 8, fy + 10.4, w, w + 0.2);
      }
    }
    // island platform between the tracks and the side platforms, yellow edges along the cabin pits
    const xi = g - cw, xo = g + cw;
    box('concrete', -xi, xi, fy - 4, fy, W0, BAY);
    for (const sx of [-1, 1]) {
      box('concrete', sx * xo, sx * hw, fy - 4, fy, W0, BAY);
      box('edge', sx * (xi - 0.6), sx * xi, fy, fy + 0.08, W0, BAY);
      box('edge', sx * xo, sx * (xo + 0.6), fy, fy + 0.08, W0, BAY);
      box('edge', sx * xi, sx * xo, fy, fy + 0.08, BAY, BAY + 0.6);
      box('glass', sx * hw, sx * (hw + 0.4), 1.5, fy - 6, mid ? W0 + 4 : 0, mid ? W1 : W1 - 3);           // ticket hall windows
    }
    if (!mid) {
      box('glass', -hw + 4, hw - 4, 1.5, fy - 6, W1, W1 + 0.4);
      box('dark', -5, 5, 0, 5, W1, W1 + 0.5);                                   // entrance doors
      box('accent', -9, 9, Math.max(5.2, fy - 5.6), Math.max(5.9, fy - 4.9), W1, W1 + 6);   // entrance canopy
      box('glassy', -xi + 0.4, xi - 0.4, fy, fy + 3.4, 8, 13);                  // operator's cabin on the island
      box('roof', -xi + 0.2, xi - 0.2, fy + 3.4, fy + 3.8, 7.8, 13.2);
    }
    // cabin hall: glass curtain walls with mullions, concrete back wall, open portal towards the line
    for (const sx of [-1, 1]) {
      for (let w = -5 - ext; w < W1; w += 6) {
        const w2 = Math.min(W1, w + 6);
        this._tramBay((key, a, b, y0, y1, u0, u1) => box(key, sx * (hw + a), sx * (hw + b), y0, y1, u0, u1), style, Math.round((w + 5 + ext) / 6), fy, roofAt(shut ? w : w2), w, w2);
        if (shut) box('steel', sx * (hw - 1.6), sx * (hw - 0.8), fy, roofAt(w) - 0.6, w - 0.35, w + 0.35); else box('steel', sx * (hw - 0.8), sx * (hw + 0.2), fy, roofAt(w), w - 0.35, w + 0.35);
      }
      const foot = Math.min(low, ...[R0 + 0.5, W0].map((w) => this._floor(F, sx * hw, o * w) - 2));   // down to the ground on a slope
      box('concrete', sx * (hw - 2.2), sx * hw, foot, roofAt(R0 + 1), R0 + 0.5, W0 + 2);   // portal pillars
      if (shut) this._tramBay((key, a, b, y0, y1, u0, u1) => box(key, sx * (hw + a), sx * (hw + b), y0, y1, u0, u1), style, 0, fy, roofAt(W0 + 2), W0 + 2, -5 - ext);
      if (style === 'austria') {                                                // Dachstein's white control rooms beside the portal, on brackets
        box('shell', sx * hw, sx * (hw + 4.5), fy + 1, fy + 8, R0 + 0.8, R0 + 7.5); box('tint', sx * (hw + 0.8), sx * (hw + 3.7), fy + 4, fy + 6.4, R0 + 0.7, R0 + 7.6); box('tint', sx * (hw + 0.8), sx * (hw + 4.56), fy + 4, fy + 6.4, R0 + 2, R0 + 6.3);
        for (const w of [R0 + 2, R0 + 6.3]) this._strut(parts, 'dark', F, [sx * (hw + 4), fy + 1, o * w], [sx * hw, fy - 3.4, o * w], 0.4);
      }
    }
    if (!mid) box('concrete', -hw, hw, fy, fy + 2, W1 - 1.2, W1);          // back wall: glazed above a parapet
    if (mid) { /* the other wing */ } else if (shut) { const n = Math.round((2 * hw) / 6), b = (2 * hw) / n; for (let k = 0; k < n; k++) this._tramBay((key, a, c, y0, y1, u0, u1) => box(key, u0, u1, y0, y1, W1 + a, W1 + c), style, k, fy, roofAt(W1), -hw + k * b, -hw + (k + 1) * b); }
    else {
      box('glass', -hw + 1, hw - 1, fy + 2, roofAt(W1) - 0.4, W1 - 0.8, W1 - 0.4);
      for (let x = -hw + 6; x < hw - 2; x += 6) box('steel', x - 0.35, x + 0.35, fy + 2, roofAt(W1), W1 - 1, W1 - 0.2);
    }
    const len = R1 - R0, rise = roofAt(R0) - roofAt(R1), th = Math.atan2(rise, len), slant = Math.hypot(len, rise);
    const ym = (roofAt(R0) + roofAt(R1)) / 2, zm = o * (R0 + R1) / 2;
    this._box(parts, 'roof', F, 2 * hw + 3, 1.2, slant, 0, ym + 0.6, zm, o * th);
    this._box(parts, 'accent', F, 2 * hw + 3.6, 1.4, slant + 0.6, 0, ym - 0.4, zm, o * th);
    box('concrete', -hw, hw, roofAt(R0) - 4.2, roofAt(R0) - 0.4, R0 + 0.5, R0 + 3.5);   // portal lintel
    if (shut) this._box(parts, style === 'zermatt' ? 'smooth' : 'clad', F, 2 * hw - 1.4, 0.2, slant - 4, 0, ym - 1.25, zm, o * th);   // the ceiling
    box('accent', -hw * 0.55, hw * 0.55, roofAt(R0) - 3.6, roofAt(R0) - 1.2, R0 + 0.1, R0 + 0.5);   // name board
    // track ropes: in over the saddles, then down to their tension weights or anchors
    const trusses = [-12, -4, 4]; for (let w = -20; w > W0 + 1; w -= 8) trusses.push(w);
    for (const w of trusses) box('steel', -hw, hw, roofAt(w) - 2.4, roofAt(w) - 1.1, w - 0.5, w + 0.5);
    const ends = [];
    const track = (T.ropes || [0]).filter((_, k) => this.isSaddle(T, k));   // the haul rope goes round the bullwheels instead
    const wi = mid ? -mid.track : 7, yR = H - 0.18;                          // where the track ropes' level part ends
    for (const sx of [-1, 1]) for (const ro of track) {
      const x = sx * g + ro, p = (w, y) => [x, y, o * w];
      // a group tramway's track lies on a slim shoe the length of the dock (as far as the rope is level),
      // leaving room for the haul rope just below
      const sr = D ? 0.4 : 0.8, sy = H - 0.25 - sr / 2;
      let wf = -11 - (D ? D - 10 : 0);
      const lift = (w) => (this._dy ? this._dy(w) : 0);
      while (wf < -4 && Math.abs(lift(wf - 5)) > 0.05) wf += 0.5;
      this._strut(parts, 'dark', F, p(wf, sy), p(wi, sy), sr);                 // saddle shoe under the rope
      const w0 = -19 - (D ? D - 10 : 0);                                       // ... and on out, curving down with the rope
      if (this._dy) for (let w = wf; w > w0; w -= 1.5) this._strut(parts, 'dark', F, p(w, sy + lift(w)), p(w - 1.5, sy + lift(w - 1.5)), sr);
      wf = w0;
      if (!valley && !mid) this._strut(parts, 'dark', F, p(7, sy), p(12, H - 4.5), sr);
      // hung from the roof on the inner side, where no hanger passes; a pair's outer shoe is held from the
      // inner one by a bracket under the haul rope
      const xh = sx * (g - Math.abs(ro) - 1.3), yb = H - 3.4;
      if (ro * sx <= 0) for (const w of trusses) {
        if (w < wf || w > wi) continue;
        this._strut(parts, 'steel', F, [xh, roofAt(w) - 2.4, o * w], [xh, track.length > 1 ? yb : sy + lift(w), o * w], 0.45);
        this._strut(parts, 'steel', F, [xh, sy + lift(w), o * w], [x, sy + lift(w), o * w], 0.35);
        if (ro) {
          this._strut(parts, 'steel', F, [xh, yb, o * w], [sx * g - ro, yb, o * w], 0.45);
          this._strut(parts, 'steel', F, [sx * g - ro, yb, o * w], [sx * g - ro, sy, o * w], 0.4);
        }
      }
      this._strut(parts, 'dark', F, p(mid ? -mid.rope : 0, yR), p(wi, yR), 0.35);       // the rope itself
      if (!valley && !mid) this._strut(parts, 'dark', F, p(7, H - 0.18), p(12, H - 4.5), 0.35);
      ends.push({ x, sx, ro });
    }
    // track rope e, level as far as w, goes round a curved saddle of radius R there and straight down to height y
    const down = (e, w, R, y) => {
      const at = (r, k) => [e.x, yR - R + r * Math.cos((k * Math.PI) / 16), o * (w + r * Math.sin((k * Math.PI) / 16))];
      this._strut(parts, 'dark', F, [e.x, yR, o * wi], [e.x, yR, o * w], 0.35);
      for (let k = 0; k < 8; k++) {
        this._strut(parts, 'dark', F, at(R, k), at(R, k + 1), 0.35);                                // the rope
        this._strut(parts, 'galv', F, at(R - 0.45, k), at(R - 0.45, k + 1), 0.6);                   // the saddle under it
      }
      for (const k of [0, 4, 8]) this._strut(parts, 'galv', F, [e.x, yR - R, o * w], at(R - 0.6, k), 0.3);   // its spokes
      this._strut(parts, 'dark', F, [e.x, yR - R, o * (w + R)], [e.x, y, o * (w + R)], 0.35);
    };
    if (mid) {
      const { R } = mid, wD = wi + R, r = 1.2, wc = -mid.rope, yh = H + this.ropeDY(T, T.haulRope), hx = 3.4;
      for (const e of ends) down(e, wi, R, fy);
      for (const sx of [-1, 1]) {
        const at = (dx, y, w) => [sx * g + dx, y, o * w];
        // the track ropes' anchor block, and the frame that carries their saddles
        box('concrete', sx * g - 2.9, sx * g + 2.9, fy, fy + 1.3, wD - R * 0.35, wD + R * 0.35);
        for (const dx of [-hx, hx]) this._strut(parts, 'galv', F, at(dx, fy, wi), at(dx, yR - R, wi), 0.6);
        this._strut(parts, 'galv', F, at(-hx, yR - R, wi), at(hx, yR - R, wi), 0.7);
        // the haul rope goes round a sheave and down through the end of the pit, to the drive under the platform
        const arc = (k) => at(0, yh - r + r * Math.cos((k * Math.PI) / 6), wc + r * Math.sin((k * Math.PI) / 6));
        for (let k = 0; k < 3; k++) this._strut(parts, 'galv', F, arc(k), arc(k + 1), 0.3);
        this._strut(parts, 'galv', F, arc(3), at(0, fy - 4, wc + r), 0.3);
        this._spin('sheave', F, at(0, yh - r, wc), r - 0.12, 'x', sx * o);
        for (const dx of [-0.8, 0.8]) { this._strut(parts, 'galv', F, at(dx, fy, BAY + 0.5), at(dx, yh - r, BAY + 0.5), 0.35); this._strut(parts, 'galv', F, at(dx, yh - r, BAY + 0.5), at(dx, yh - r, wc), 0.35); }
        this._strut(parts, 'galv', F, at(-0.8, yh - r, wc), at(0.8, yh - r, wc), 0.25);
      }
    } else if (valley) {
      // haul rope return wheel on its tension carriage
      this._bullwheel(parts, F, g, 0, H - 2, o * 20);
      box('steel', -1.6, 1.6, fy, H - 2.7, 18.4, 21.6);
      box('dark', -4.5, 4.5, H - 3.6, H - 2.9, 13, 27);
      // the track ropes run on level over the haul rope's wheel, round a big curved saddle and straight down
      // to their counterweight, which hangs in a steel guide frame over its pit in the floor
      const R = 3.5, wS = 31, wD = wS + R;
      for (const sx of [-1, 1]) {
        const x = sx * g, mine = ends.filter((e) => e.sx === sx), hx = 3.4, wy = fy + (H - fy) * 0.12, wt = wy + (H - fy) * 0.3;
        for (const e of mine) down(e, wS, R, wt);
        // the guide frame, with beams carrying the saddles
        for (const cx of [-hx, hx]) {
          for (const w of [wS - 0.6, wD + 3]) this._strut(parts, 'galv', F, [x + cx, fy, o * w], [x + cx, yR - R, o * w], 0.6);
          this._strut(parts, 'galv', F, [x + cx, yR - R, o * (wS - 0.9)], [x + cx, yR - R, o * (wD + 3.3)], 0.6);
          this._strut(parts, 'galv', F, [x + cx, fy, o * (wS - 0.6)], [x + cx, yR - R, o * (wD + 3)], 0.25);
        }
        this._strut(parts, 'galv', F, [x - hx, yR - R, o * wS], [x + hx, yR - R, o * wS], 0.7);
        this._strut(parts, 'galv', F, [x - hx, yR - R, o * (wD + 3)], [x + hx, yR - R, o * (wD + 3)], 0.5);
        box('concrete', x - 2.9, x + 2.9, wy, wt, wD - 2.4, wD + 2.4);                                 // the counterweight
        box('dark', x - 3, x + 3, fy, fy + 0.06, wD - 2.6, wD + 2.6);                                  // its pit
        for (const cx of [-1, 1]) box('edge', x + cx * 3, x + cx * 3.3, fy, fy + 0.3, wD - 2.9, wD + 2.9);
        for (const w of [wD - 2.9, wD + 2.6]) box('edge', x - 3, x + 3, fy, fy + 0.3, w, w + 0.3);
      }
    } else {
      // drive: bullwheel on its shaft, motor and gearbox below; track ropes wrap round anchor bollards
      this._bullwheel(parts, F, g, 0, H - 2, o * 20);
      box('steel', -1.8, 1.8, fy, H - 2.7, 18.2, 21.8);
      box('dark', -5, 5, fy, fy + 4.5, 26, 34);
      box('accent', -5.3, 5.3, fy + 4.5, fy + 5.1, 26, 34);
      box('dark', -1, 1, fy + 4.5, H - 2.7, 20.5, 22);
      for (const sx of [-1, 1]) {
        const bx = sx * (g + 3), bw = 36;
        this._cyl(parts, 'concrete', F, 3.2, 3.6, 6, bx, fy, o * bw, 16);
        for (let k = 0; k < 3; k++) {
          const t = new THREE.TorusGeometry(3.35, 0.35, 5, 20); t.rotateX(Math.PI / 2); t.translate(bx, fy + 1.6 + k * 1.4, o * bw); parts.add('dark', t, F);
        }
        for (const e of ends.filter((e) => e.sx === sx)) this._strut(parts, 'dark', F, [e.x, H - 4.5, o * 12], [bx + e.ro * 0.8, fy + 5.6, o * (bw - 3)], 0.35);
      }
    }
  },

  _hall(parts, F, T, W, L, zc, endWall = 0, gap = null) {
    const H = this.stationH(T), big = T.big;
    const floor = 1.2, eave = H + 5 + (T.saddles && endWall && this._dy ? clamp(this._dy(-11), 0, 8) : 0), pitch = big ? 0.22 : 0.3, half = W / 2 + 1.5;
    const oh = endWall || 1, wc = zc * oh;
    this._floorSlab(parts, 'concrete', F, T, oh, -W / 2 - 1, W / 2 + 1, -1, floor, wc - L / 2 - 1, wc + L / 2 + 1);
    for (const sx of [-1, 1]) for (const zz of [-L / 2, 0, L / 2]) this._box(parts, 'steel', F, 1, eave - floor, 1, sx * W / 2, floor + (eave - floor) / 2, zc + zz);
    for (const sx of [-1, 1]) for (const [a, b] of gap && gap.s === sx ? [[zc - L / 2 + 0.5, gap.z0], [gap.z1, zc + L / 2 - 0.5]] : [[zc - L / 2 + 0.5, zc + L / 2 - 0.5]])
      if (b > a) this._box(parts, 'glass', F, 0.3, eave - floor - 2.5, b - a, sx * W / 2, floor + (eave - floor - 2.5) / 2 + 0.3, (a + b) / 2);
    if (endWall) this._box(parts, 'glass', F, W - 1, eave - floor - 2.5, 0.3, 0, floor + (eave - floor - 2.5) / 2 + 0.3, zc + endWall * L / 2);
    if (endWall && T.kind === 'aerial') {                                     // the line end: glazed, a cutout per track
      const wf = (zc - endWall * L / 2) * endWall;                               // its outward distance (z = o * w)
      this._frontWall(parts, F, T, endWall, wf, wf, floor, eave - 0.3, W / 2 - 0.5, 'glass');
    }
    for (const sx of [-1, 1]) this._box(parts, 'accent', F, 0.6, 1.6, L + 2, sx * (W / 2 + 0.2), eave - 0.6, zc);
    for (const sx of [-1, 1]) this._box(parts, 'roof', F, half + 0.5, 0.7, L + 3, sx * half / 2 * Math.cos(pitch), eave + 0.3 + half / 2 * Math.sin(pitch), zc, 0, -sx * pitch);
    this._box(parts, 'accent', F, 1.2, 1, L + 3.4, 0, eave + 0.6 + half * Math.sin(pitch), zc);
  },

  // Ground footprint of a station (an oriented rectangle in x/z) for overlap checks. `bottom`: the
  // drive station, whose building extends behind the line; top stations extend ahead of it.
  stationFootprint(T, at, ux, uz, bottom) {
    const k = this._k ? 1 : this.scale(T);
    if (k !== 1) {
      this._k = 1;                                     // (its sizes in units, about the point, then brought to metres)
      const f = this.stationFootprint(T, at, ux, uz, bottom);
      this._k = 0;
      return { ...f, cx: at.x + (f.cx - at.x) * k, cz: at.z + (f.cz - at.z) * k, hl: f.hl * k, hw: f.hw * k };
    }
    const g = T.gauge, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs)), o = bottom ? -1 : 1;
    let back = 8, ahead = 8, hw = 8;                          // extent behind / ahead (along o) and half width
    if (T.kind === 'belt') { back = 3; ahead = 12; hw = 12; }
    else if (T.kind === 'surface') { back = 6; ahead = T.model === 'tbar' ? 17 : T.model === 'poma' && !bottom ? 20 : 14; hw = g + (T.dual ? T.ropes[1] + 13 : 15); if (T.twin) { ahead = bottom ? 30 : 20; hw = 13; } }      // (a two-rope T-bar's hut stands behind, not beside)
    else if (T.single) { back = 7; ahead = 27; hw = 25; }
    else if (T.kind === 'tram') { back = 7 + Math.max(0, this.tramDock(T) - 11); ahead = 44; hw = g + 14; }
    else if (T.station3d === 'fixed') { back = 10; ahead = 9; hw = g + 12; }
    else { const L = this.hallL(T); back = 9; ahead = L - 8 + (bottom ? 13 : 0); hw = (g + ext) + 7; }
    const mid = o * (ahead - back) / 2;                       // centre offset along the line
    return { cx: at.x + ux * mid, cz: at.z + uz * mid, ux, uz, hl: (ahead + back) / 2, hw };
  },
  lodgeFootprint(n) { const k = this.real / (this._k || 1); return { cx: n.x, cz: n.z, ux: 1, uz: 0, hl: 24 * k, hw: 16 * k }; },
  // separating-axis test for two oriented rectangles (with a little breathing room)
  overlaps(A, B, gap = 3) {
    for (const [ax, az] of [[A.ux, A.uz], [-A.uz, A.ux], [B.ux, B.uz], [-B.uz, B.ux]]) {
      const r = (F) => Math.abs(F.ux * ax + F.uz * az) * F.hl + Math.abs(-F.uz * ax + F.ux * az) * F.hw;
      const d = Math.abs((B.cx - A.cx) * ax + (B.cz - A.cz) * az);
      if (d > r(A) + r(B) + gap) return false;
    }
    return true;
  },

  // detachable chairs, gondolas and 3S get one hall with both bullwheels; a tramway line is split
  // into two tramways, each with its own pair of shuttling cabins, and skiers change cabins there
  canHaveStations(T) { return (T.kind === 'aerial' && T.station3d !== 'fixed') || (T.kind === 'tram' && !T.single); },

  // the sections of one lift line meeting at a node: lower (ends here) and upper (starts here)
  partnerBelow(l) { return l.line ? Net.lifts.find((x) => x !== l && x.line === l.line && x.b === l.a) : null; },
  partnerAbove(l) { return l.line ? Net.lifts.find((x) => x !== l && x.line === l.line && x.a === l.b) : null; },
  // The same as they stand: a finished lift ends in a station of its own while the next section is only a plan.
  below(l) { const x = this.partnerBelow(l); return x && x.planned && !l.planned && !l.T.bends ? null : x; },
  above(l) { const x = this.partnerAbove(l); return x && x.planned && !l.planned && !l.T.bends ? null : x; },
  // a parts list that keeps only what lies on one side of the upright plane through `node` with normal n (side 1: behind it)
  _cutAt(parts, node, n, side) {
    return { add: (key, geo, F) => {
      if (F) geo.applyMatrix4(F);
      const src = geo.index ? geo.toNonIndexed() : geo, P = src.attributes.position, N = P.count, d = (i) => side * ((P.getX(i) - node.x) * n.x + (P.getZ(i) - node.z) * n.z);
      const D = Float32Array.from({ length: N }, (_, i) => d(i));
      if (D.every((x) => x >= 0)) return;
      if (D.every((x) => x <= 0)) return parts.add(key, src);
      const at = Object.entries(src.attributes), out = at.map(() => []);
      const put = (i, j, u) => at.forEach(([, a], q) => { for (let c = 0; c < a.itemSize; c++) { const x = a.array[i * a.itemSize + c]; out[q].push(x + (a.array[j * a.itemSize + c] - x) * u); } });
      for (let t = 0; t < N; t += 3) {
        const poly = [];                              // the triangle's part behind the plane, as [from, to, how far between them]
        for (let k = 0; k < 3; k++) {
          const i = t + k, j = t + (k + 1) % 3;
          if (D[i] <= 0) poly.push([i, i, 0]);
          if ((D[i] < 0 && D[j] > 0) || (D[i] > 0 && D[j] < 0)) poly.push([i, j, D[i] / (D[i] - D[j])]);
        }
        for (let k = 1; k + 1 < poly.length; k++) for (const q of [poly[0], poly[k], poly[k + 1]]) put(...q);
      }
      const g = new THREE.BufferGeometry(); at.forEach(([name, a], q) => g.setAttribute(name, new THREE.Float32BufferAttribute(out[q], a.itemSize)));
      if (out[0].length) parts.add(key, g);
    } };
  },
  bendAngle(low, up) {
    const d = clamp(low.dir.ux * up.dir.ux + low.dir.uz * up.dir.uz, -1, 1);
    return Math.acos(d) * 180 / Math.PI;
  },

  // Mid-station (straight) or angle station (the line turns): one hall along the bisector of the two
  // sections, the lower section's bullwheel just past the node, the upper section's just before it.
  // How far an angle/mid-station wing reaches along its own line: `out` from the node towards its
  // section (the entrance), `past` beyond the node, far enough to hold that section's bullwheel.
  junctionReach(T) {
    const g = T.gauge;
    if (T.kind === 'tram') return { out: Math.round(this.tramInner(T) + 2 * this.tramHalf(T) + 4), past: 16, hw: g + 14 };
    const ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs)), big = T.big;
    return { out: big ? 34 : 28, past: 10 + g + 5, hw: g + ext + 7 };
  },
  // footprint of one wing: `lower` = the wing of the section that ends here
  junctionFootprint(T, at, ux, uz, lower) {
    if (T.model === 'tbar') {                            // its curve pylon's masts stand out on the riders' side
      const q = at.lifts && this.bendAt(at) && this.bendOf(at), pair = q && !q.bar.z, o = !q ? 0 : pair ? 4 * q.in : q.swap ? 2 : -2;
      const k = this._k ? 1 : this.scale(T);
      if (T.twin) { const o = q ? -3 * q.in * k : 0; return { cx: at.x + (q ? q.b.z * o : 0), cz: at.z - (q ? q.b.x * o : 0), ux, uz, hl: 11 * k, hw: (q ? 19 : 22) * k }; }      // (its struts stand outside the turn)
      return { cx: at.x + (q ? q.b.z * o * k : 0), cz: at.z - (q ? q.b.x * o * k : 0), ux, uz, hl: 11 * k, hw: (pair ? 16.5 : 13.5) * k };
    }
    if (T.bends) return { cx: at.x, cz: at.z, ux, uz, hl: 6.8, hw: T.gauge + 6.2 };     // a curve pylon, not a station: room for the widest type
    const R = this.junctionReach(T), back = lower ? R.out : R.past, ahead = lower ? R.past : R.out, mid = (ahead - back) / 2;
    return { cx: at.x + ux * mid, cz: at.z + uz * mid, ux, uz, hl: (ahead + back) / 2, hw: R.hw };
  },

  // Angle / mid-station: two wings, each lined up with its own section, overlapping at the node where
  // the line turns. Each wing runs from its entrance past the node to its section's bullwheel: the
  // lower section's on a tensioning carriage, the upper section's with motor and gearbox.
  junction(parts, up, low, node) {
    const T = up.T, H = this.stationH(T), g = T.gauge, ext = Math.max(0, ...(T.ropes || [0]).map(Math.abs));
    const u1 = low.dir, u2 = up.dir, y = this.level(up, 'a');
    const at = (rot) => new THREE.Matrix4().makeRotationY(rot).premultiply(new THREE.Matrix4().makeTranslation(node.x, y, node.z));
    const F1 = at(Math.atan2(u1.ux, u1.uz)), F2 = at(Math.atan2(u2.ux, u2.uz));
    const R = this.junctionReach(T), way = this.way(up);
    this._entry(parts, F2, up, way);
    // wing of the lower section: z from -out (its entrance) to +past; upper wing: -past to +out
    const wings = [{ F: F1, z0: -R.out, z1: R.past, entry: -1 }, { F: F2, z0: -R.past, z1: R.out, entry: 1 }];
    // each wing is cut off at the plane through the node square to the bend's bisector, where the other meets it
    const n = new THREE.Vector3(u1.ux + u2.ux, 0, u1.uz + u2.uz).normalize(), cut = [this._cutAt(parts, node, n, 1), this._cutAt(parts, node, n, -1)];
    this._dy = null;
    if (T.kind === 'tram') {
      // each wing is a tramway station of its own up to the joint; between the berths, the operator's cabin on the island
      const style = this.stationStyle(up), mid = this.tramMid(low, up), fy = this.tramFloor(T), x = g - this.tramCabinW(T);
      wings.forEach((w, k) => this.tramStation(this._recolored(cut[k], style, T), w.F, T, k ? -1 : 1, false, style, mid));
      this._box(parts, 'glassy', F1, 2 * x - 0.8, 3.4, 5, 0, fy + 1.7, 0); this._box(parts, 'roof', F1, 2 * x - 0.4, 0.4, 5.4, 0, fy + 3.6, 0);
      return;
    }
    const style = this.coverOf(up), bend = this.bendAngle(low, up) * Math.PI / 180, zj = -this.wheelR(T) - 1.2;        // each section's rope turns back short of the node
    if (style !== 'classic') {
      this._shell(cut[0], F1, T, style, 1, -R.out, R.past, { front: true, back: true, joint: 'back', bend, wheel: zj });
      this._shell(cut[1], F2, T, style, 1, -R.past, R.out, { front: true, back: true, joint: 'front', bend, wheel: -zj, gap: way.gap });
    } else {
      const W = (g + ext) * 2 + 14;
      wings.forEach((w, k) => {
        this._hall(cut[k], w.F, T, W, w.z1 - w.z0, (w.z0 + w.z1) / 2, 0, k ? way.gap : null);
        this._deckOn(cut[k], w.F, T, k ? -1 : 1, Math.max(W / 2 - 1.2, g + this.carBox(T.model).hw + 0.5), -R.out, R.past, 1.2, k ? way.gap : null, R.past);
      });
      this._box(parts, 'wall', F1, 10, 7, 8, W / 2 + 6, 3.5, -R.out * 0.4);                         // control room
      this._footing(parts, F1, 10, 8, W / 2 + 6, -R.out * 0.4, 0, 0);
      this._box(parts, 'accent', F1, 10.6, 0.8, 8.6, W / 2 + 6, 7.2, -R.out * 0.4);
    }
    // the equipment, in each wing's own frame
    this._haulWheel(parts, F1, T, 1, style, this.letGo(low)); this._haulWheel(parts, F2, T, -1, style, this.letGo(up));     // (each section's rope is drawn with it)
    const base = ['building', 'wedge'].includes(style) ? this.deckY(T) - 0.8 : style === 'classic' ? 1.2 : null, cols = [4 - R.out, Math.min(-R.out * 0.6, zj - this.wheelR(T) - 1.6)];
    this._core(parts, F1, T, 1, zj, false, base, cols); this._core(parts, F2, T, -1, zj, true, base, cols);
  },

  build(l) {
    const k = this.scale(l.T);
    if (k === 1) return this._build(l);
    const { customTowers, wedges, len } = l, orig = new Map();
    // the other sections of a bent line: their tracks are read too, for the carriers' way through the mid-stations
    const beside = [this.below(l), this.above(l)].filter((x) => x && x.upPath).map((x) => [x, { upPath: x.upPath, downPath: x.downPath, loops: x.loops }]);
    this.inUnits(l.T, () => {
      Object.assign(l, { customTowers: this.unitPylons(customTowers, k, orig, l.T), wedges: wedges && wedges.map((s) => s / k), len: len / k });
      for (const [x, was] of beside) {
        const loops = was.loops && Object.fromEntries(Object.entries(was.loops).map(([end, pts]) => [end, this.metres(pts, 1 / k)]));
        Object.assign(x, { upPath: new Path(this.metres(was.upPath.pts, 1 / k)), downPath: new Path(this.metres(was.downPath.pts, 1 / k)), loops, _ways: null });
      }
      try { this._build(l); } finally {
        Object.assign(l, { customTowers, wedges, len });
        for (const [x, was] of beside) Object.assign(x, was, { _ways: null });
      }
    });
    // and what the rest of the game reads of it, in metres
    l.profileP = this.view(l.profileP, l.a, k, l.T, orig);
    for (const key of ['upPath', 'downPath', 'downPath2', 'ropeUp', 'ropeUp2']) if (l[key]) l[key] = new Path(this.metres(l[key].pts, k));
    if (l.retLine) l.retLine = this.metres(l.retLine, k);
    l.ways = l.ways.map((e) => this.entryView(e, k)); l._way = [...l.ways];
    for (const end in l.loops) l.loops[end] = this.metres(l.loops[end], k);
    l._ways = null;
    if (l.exitD != null) l.exitD *= k;
    if (l.stock) l.stock = l.stock.map((p) => ({ ...p, x: p.x * k, y: p.y * k, z: p.z * k, low: p.low * k }));     // a Poma's platters in its magazine
    if (l.riders) l.riders = l.riders.map((side) => side.map((r) => ({ s: r.s, d: r.d * k })));    // (s stays in units, for the rope loads)
    if (l.kicks) this.buildKicks(l);
    const model = l.vis; model.scale.setScalar(k); l.vis = new THREE.Group(); l.vis.add(model);
    this._grade(l, l.profileP);
    if (l.track) l.vis.add(this.trackMesh(l.track));
    if (l.planned) this.ghostify(l.vis);
  },
  // automatic pylon layouts are certified; the slope is checked for every surface lift and carpet
  _grade(l, P) {
    const T = l.T, a = l.a;
    l.track = T.kind === 'surface' ? this.trackCheck(T, P, a) : null;
    l.issues = (l.customTowers ? this.inspect(T, P, a).issues : []).concat(this.gradeIssues(T, P), l.track ? this.trackIssues(l, l.track) : []);
    if (P.low) l.issues.push('The way down runs too low over the ground for its empty bars: move a station or a bend, or grade the ground under it');
    if (P.clash) l.issues.push('The way down runs too close to the bend\'s wheel: bend the line more sharply, or make the sections longer');
    if (P.mixed) l.issues.push('It bends both ways, which normal clamps can\'t do: choose the two-wheel portal under Curve pylon, or take out a bend');
  },
  _build(l) {
    this.initAssets();
    this._pomaStyle = this.stationStyle(l);
    const T = l.T, a = l.a, b = l.b, g = new THREE.Group(), M = this.M;
    const split = this.isSplit(l) && Net.lineOf(l).length > 1;
    let P = this.profile(T, a, this.level(l, 'a'), b, this.level(l, 'b'), l.customTowers || null, this.wings(l), this.sidesOf(l));
    if (split && !l.customTowers) {
      const at = this.above(l) || P.hl <= 4 * PORTAL_AT ? [] : [P.hl - PORTAL_AT];      // (a portal near the top station only)
      if (at.length) P = this.profile(T, a, this.level(l, 'a'), b, this.level(l, 'b'), this._withPylons(T, P, at), this.wings(l), this.sidesOf(l));
    }
    const down = split ? this._wayDown(l, P) : null;
    l.retTowers = down ? down.pylons.length : 0;
    l.retCost = down ? down.pylons.length * this.towerPrice(T, T.towerH, 'tbarSlimMast') : 0;     // (by the pylon, so grading the ground costs nothing)
    l.retLine = down ? down.pts : null;
    l.downKey = down ? [down.a.x, down.a.z, down.R.ux, down.R.uz, down.R.hl].map((v) => v.toFixed(1)).join() : '';
    const { hl, ux, uz, px, pz, prof } = P;
    l.profileP = P; l.stock = this._stock = [];
    for (const p of this.wedged(l.wedges, prof.slice(1, -1).filter((q) => !q.mouth))) p.wedge = true;
    if (T.model === 'poma' && !P.bendA && !this.fixedPlatters(l)) {
      const s = Math.min(POMA_DRIVE.front, prof[1].s - 5), y = P.cableY(prof[0], prof[1], s);     // (a pylon can stand right in front)
      const old = this._pomaStyle === 'steep' && !T.dual, fall = this._pomaStyle === 'steep' && T.dual ? POMA_DRIVE.fall.dual : POMA_DRIVE.fall[this._pomaStyle];
      P.drive = { s, y, top: clamp(y + fall, prof[0].y + 2, prof[0].y + (old ? 6 : 2.2) + fall), big: POMA_DRIVE.big[this._pomaStyle] };     // (the single old beam keeps its steep fall on a slope)
    }
    if (!this._k) this._grade(l, P);                  // (in units: graded after, in metres)
    const rotY = Math.atan2(ux, uz);
    l.towers = P.towers;
    l.quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    l.quatDown = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (down ? down.rotY : rotY) + Math.PI);
    l.dir = { ux, uz, px, pz }; l._way = null; l.ways = [this.way(l), this.way(l, true)];
    const accent = M.station[l.type] || M.steel;
    const paint = () => l.paint || (l.paint = Looks.surf(this.colorOf(l), 'plain', { rough: 0.4, metal: 0.15 }));
    const mat = (key) => (key === 'accent' ? accent : key === 'paint' ? paint() : key.startsWith('house:') ? Looks.M[key.slice(6)] : M[key]);

    if (T.kind === 'belt') {
      const line = this.groundLine(P, a, 0, 0);
      const belt = makeRibbon(line, 0x2a2d31, 1, 2.4);
      belt.material.depthWrite = true; belt.material.transparent = false;
      belt.position.y = -1.4;                          // a ribbon is drawn 2 m up, as runs are: down into the frame, under the riders' feet
      g.add(belt);
      const parts = new Parts(), F = new THREE.Matrix4().makeRotationY(rotY).premultiply(new THREE.Matrix4().makeTranslation(a.x, a.y, a.z));
      // the belt runs in a low steel frame with yellow edges, over a drum in a housing at each end
      for (const n of [a, b]) if (n.vis) n.vis.visible = false;
      const w = 1.45, at = (p) => (p.x - a.x) * ux + (p.z - a.z) * uz, y = (sx, p) => this._floor(F, sx, at(p)) + 0.4;   // each edge on its own ground
      for (let k = 0; k + 1 < line.length; k++) for (const sx of [-w, w]) {
        const p = line[k], q = line[k + 1];
        this._strut(parts, 'galv', F, [sx, y(sx, p), at(p)], [sx, y(sx, q), at(q)], 0.5);
        this._strut(parts, 'edge', F, [sx, y(sx, p) + 0.3, at(p)], [sx, y(sx, q) + 0.3, at(q)], 0.14);
      }
      for (const [p, o] of [[line[0], -1], [line[line.length - 1], 1]]) {
        this._tube(parts, 'rubber', F, [-w, y(-w, p) - 0.1, at(p)], [w, y(w, p) - 0.1, at(p)], 0.45);
        this._strut(parts, 'accent', F, [-w - 0.2, y(-w, p) - 0.1, at(p) + o * 1.1], [w + 0.2, y(w, p) - 0.1, at(p) + o * 1.1], 0.9);
      }
      for (let k = 0; k + 1 < line.length; k++) {               // ribs across the belt
        const p = line[k], q = line[k + 1], n = Math.max(1, Math.round((at(q) - at(p)) / 0.9));
        for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, z = at(p) + (at(q) - at(p)) * u, yc = y(0, p) + (y(0, q) - y(0, p)) * u; this._strut(parts, 'dusk', F, [-1.15, yc + 0.5, z], [1.15, yc + 0.5, z], 0.14); }
      }
      // a red slatted fence along it, or a tunnel of clear panels on steel hoops with boards along its foot
      const tunnel = this.stationStyle(l) === 'tunnel', bare = this.stationStyle(l) === 'bare', xo = w + 1.4, hoop = [[xo, 0], [xo, 2.4]];
      for (let k = 1; k < 8; k++) hoop.push([xo * Math.cos((k * Math.PI) / 8), 2.4 + 4.2 * Math.sin((k * Math.PI) / 8)]);
      hoop.push([-xo, 2.4], [-xo, 0]);
      const mid = (p) => (y(-w, p) + y(w, p)) / 2 - 0.4, arch = (p, [x, h]) => [x, mid(p) + h, at(p)], panes = [];
      for (let k = 0; k < line.length; k++) {
        const p = line[k], q = line[k + 1];
        if (tunnel) for (const u of q ? [0, 0.25, 0.5, 0.75] : [0]) {
          const on = (h) => (u ? arch(p, h).map((v, j) => v + (arch(q, h)[j] - v) * u) : arch(p, h));
          for (let i = 1; i < hoop.length; i++) this._strut(parts, 'galv', F, on(hoop[i - 1]), on(hoop[i]), 0.16);
        }
        else if (!bare) this._strut(parts, 'dark', F, [xo + 0.2, y(xo, p) - 1, at(p)], [xo + 0.2, y(xo, p) + 2.6, at(p)], 0.2);
        if (!q) break;
        if (!tunnel) { if (!bare) for (const h of [0.5, 1.15, 1.8, 2.45]) this._plank(parts, 'marker', F, [xo, y(xo, p) + h, at(p)], [xo, y(xo, q) + h, at(q)], 0.12, 0.42); continue; }
        for (const sx of [-1, 1]) { this._plank(parts, 'timber', F, [sx * xo, mid(p) + 0.95, at(p)], [sx * xo, mid(q) + 0.95, at(q)], 0.14, 2.1); this._strut(parts, 'dark', F, [sx * (xo - 0.08), mid(p) + 2.05, at(p)], [sx * (xo - 0.08), mid(q) + 2.05, at(q)], 0.18); }      // upright walls with a rail on top
        for (let i = 1; i < hoop.length; i++) { const A = arch(p, hoop[i - 1]), B = arch(p, hoop[i]), C = arch(q, hoop[i]), D = arch(q, hoop[i - 1]); panes.push(...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C); }
      }
      if (tunnel) { const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((panes.length / 3) * 2), 2)); pg.computeVertexNormals(); parts.add('glass', pg, F); }
      this._operatorHut(parts, F, -8, 6);
      this._entry(parts, F, l, this.way(l));
      parts.build(g, mat);
      l.upPath = new Path(line.map((p) => ({ ...p, y: p.y + 0.8 })));
      l.downPath = l.upPath;
      l.vis = g;
      if (l.planned) this.ghostify(g);
      return;
    }

    const parts = new Parts();
    const below = this.below(l), above = this.above(l);
    if (T.kind === 'aerial') { l.upPath = new Path(this.ropeLine(P, a, 1, T.gauge)); l.downPath = new Path(this.ropeLine(P, a, -1, T.gauge).reverse()); }   // the stations are built round them
    const FL = yawFrame(rotY, P.swap).premultiply(new THREE.Matrix4().makeTranslation(a.x, 0, a.z));
    this._blocks = []; this._pair = T.twin;
    this._spins = []; this._chains = [];               // wheels that turn with the rope and the stations' chains, collected while building
    this._bogies = T.kind === 'aerial' && !T.saddles ? [] : null; this._bogieStruts = []; this._bogieDark = new Set(); this._trains = [];
    for (const [k, t] of P.trains.entries()) {
      const r = P.rtrains && P.rtrains[k];          // (the return rope's own, beside a whirl)
      this._battery(parts, FL, l, t, r || down ? [-1] : null); if (r) this._battery(parts, FL, l, r, [1]);
      const st = P.prof[t.i].ypair ? P.prof[t.i].type : this.pylonType(l, P.prof[t.i]);
      t.walk = null;
      if (['mgd', 'y', 'twin', 'lattice'].includes(st) && T.kind !== 'surface') this._walkway(parts, FL, l, t);
    }
    for (let i = 1; i < prof.length - 1; i++) {
      const p = prof[i], s = p.foot != null ? p.foot : p.s; this._feet = p.wedge ? [] : null;
      this.pylon(parts, l, P, i, rotY, FL);
      if (this._feet) { const feet = this._feet; this._feet = null; this._wedges(parts, feet.length ? feet : [[new THREE.Matrix4().makeTranslation(a.x + P.ux * s, 0, a.z + P.uz * s), 0, 0, 2.2, 2.2]], this.wedgeH(T, p.y - P.ground(s))); }
    }
    if (down) this._drawDown(parts, l, P, down);
    this._loopWheels = [];
    for (const e of [P.bendA ? 1 : 0, P.bendB ? -1 : 0]) if (e) for (const sgn of [1, -1]) this.bendGuide(parts, l, P, a, sgn, e, rotY);
    if (P.bendA) this.bendPylon(parts, l, a);
    else if (below) this.junction(parts, l, below, a); else this.station(parts, l, a, 0, true, rotY, P);
    if (!above) this.station(parts, l, b, hl, false, rotY, P);
    const wheels = this._loopWheels; this._loopWheels = null;
    if (l.exit) this._exitSpot(parts, FL, l);
    if (this.detachable(T)) {                          // its end stations' machinery, and the mid-station's below it
      l._ways = null;
      for (const w of this.ways(l).list) if (w.zf == null) this._works(parts, l, w);
      if (below) for (const w of this.ways(below).list) if (w.zf != null) this._works(parts, l, w);
    }
    parts.build(g, mat);
    this._buildSpins(l, g); this._buildChains(l, g); this._buildBlocks(l, g, mat);
    this._buildBogies(l, g, FL);

    // ropes: one per side, or two/three for funitels, 3S and trams
    const ropeParts = new Parts(), ropeMat = (k) => (k === 'track' ? M.trackRope : k === 'haul' ? M.haulRope : M.ropeMesh);
    // points closer than `gap` would make a zero-length piece of tube
    const dedupe = (pts, gap) => pts.filter((p, k) => k === 0 || p.distanceToSquared(pts[k - 1]) > gap);
    // a jig-back's line ropes sag under its cabins as they pass, so each is kept apart and moved every frame
    const dyn = T.kind === 'tram' && !l.planned;
    l.dynRopes = dyn ? [] : null;
    // on chairlifts and gondolas the rope over each train follows its rocking bogies
    const rockable = !!l.bogies && !l.planned;
    l.rockRopes = rockable ? [] : null; l.dipLine = rockable ? [[], []] : null;
    l.ropeSpans = dyn ? this.ropeSpans(P) : null;
    l._loads = null;
    const tram = T.kind === 'tram', up1 = above && above.dir ? above : null;                                     // at a mid-station a tramway's ropes end at its sheaves, a bend's ropes at its wheels
    const det = this.detachable(T), s0 = !below ? 0 : tram ? this.tramMid(below, l).rope : det ? this.letGo(l) : 0, s1 = hl - (!up1 ? 0 : tram ? this.tramMid(l, up1).rope : det ? this.letGo(l) : 0);
    const ends = (line) => {
      if (T.bends) return line;
      for (const [p, s] of [[line[0], s0], [line[line.length - 1], s1]]) { const by = s < hl / 2 ? s : s - hl; p.x += ux * by; p.z += uz * by; }
      return line.filter((p, k) => { const s = (p.x - a.x) * ux + (p.z - a.z) * uz; return !k || k === line.length - 1 || (s > s0 && s < s1); });
    };
    for (const sgn of T.single ? [1] : [1, -1]) (T.ropes || [0]).forEach((o, k) => {
      const dy = this.ropeDY(T, k);
      const ret = T.model === 'poma' && (T.dual ? o !== 0 : sgn < 0);        // a Poma's return rope: its own profile
      const way = T.twin ? this.twinLine(P, a, sgn, sgn * Math.sign(o)) : down && sgn < 0 ? down.pts : this.ropeLine(P, a, 1, sgn * (T.gauge + o), ret);
      const line = dedupe(ends(way).map((p) => new THREE.Vector3(p.x, p.y + dy, p.z)), 0.01);
      if (line.length < 2) return;
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), M.cable);
      g.add(ln);
      const key = this.isSaddle(T, k) ? 'track' : T.saddles ? 'haul' : 'rope', r = this.isSaddle(T, k) ? 0.2 : T.kind === 'surface' ? 0.06 : 0.15;
      if (rockable) {
        // the rope's points over a train are at its wheels' contacts: tie each to its bogie
        const geo = this.ropeTube(line, r, 5), lx = -sgn * (T.gauge + o), sAt = line.map((p) => (p.x - a.x) * ux + (p.z - a.z) * uz), contacts = [];
        sAt.forEach((sv, i) => {
          for (const b of l.bogies) {
            if (Math.abs(b.x - lx) > 0.01) continue;
            if (Math.abs(b.sa - sv) < 0.02) { contacts.push({ i, s: sv, b, end: 0 }); break; }
            if (Math.abs(b.sb - sv) < 0.02) { contacts.push({ i, s: sv, b, end: 1 }); break; }
          }
        });
        g.add(new THREE.Mesh(geo, ropeMat(key)));
        const side = sgn > 0 ? 0 : 1;
        l.rockRopes.push({ side, geo, line: ln, contacts, pts: line.map((p) => ({ x: p.x, y: p.y, z: p.z })), base: line.map((p) => ({ y: p.y })) });
        if (!l.dipLine[side].length) l.dipLine[side] = contacts.slice().sort((p, q) => p.s - q.s);
        return;
      }
      if (!dyn) { ropeParts.add(key, this.ropeTube(line, r, 5)); return; }
      const geo = this.ropeTube(line, r, 5);
      g.add(new THREE.Mesh(geo, ropeMat(key)));
      l.dynRopes.push({ side: sgn > 0 ? 0 : 1, haul: !this.isSaddle(T, k), geo, line: ln, pts: line.map((p) => ({ x: p.x, y: p.y, z: p.z })),
                        base: line.map((p) => ({ y: p.y })), s: line.map((p) => (p.x - a.x) * ux + (p.z - a.z) * uz) });
    });
    // round the bullwheels at both ends: the rope comes in level and wraps half way round each one
    l.loops = {}; l._ways = null;
    for (const loop of this.ropeLoops(l, P, wheels)) {
      if (!loop.strand) l.loops[loop.top ? 'top' : 'bot'] = loop.top ? loop : loop.slice().reverse();        // the way a fixed grip takes round the wheel
      if (T.twin && !loop.strand) continue;                // (the way its clamps take, between the two ropes)
      const pts = dedupe(loop.map((p) => new THREE.Vector3(p.x, p.y, p.z)), 0.0001);
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), M.cable));
      if (pts.length > 1) ropeParts.add(T.saddles ? 'haul' : 'rope', this.ropeTube(pts, T.kind === 'surface' ? 0.06 : 0.15, 5));
    }
    ropeParts.build(g, ropeMat);
    const up = this.ropeLine(P, a, 1, T.gauge), back = down ? down.pts.slice().reverse() : this.ropeLine(P, a, -1, T.gauge, T.model === 'poma').reverse();
    if (T.kind === 'surface' && T.dual) {
      // two lines side by side: riders go up both inner tracks (either side of the masts), the platters
      // come back on the outer ropes. upPath is the centre line; riders are drawn beside it.
      const out = T.gauge + T.ropes[1];
      l.upPath = new Path(this.groundLine(P, a, 1, 0));
      l.ropeUp = new Path(up); l.ropeUp2 = new Path(this.ropeLine(P, a, -1, T.gauge));
      l.downPath = new Path(this.ropeLine(P, a, 1, out, true).reverse()); l.downPath2 = new Path(this.ropeLine(P, a, -1, out, true).reverse());
    } else if (T.kind === 'surface') {
      // riders are dragged along the snow under the uphill rope
      l.upPath = new Path(this.groundLine(P, a, 1, T.gauge));
      l.ropeUp = new Path(T.twin ? this.twinLine(P, a, 1, 0) : up);
      l.downPath = new Path(T.twin ? this.twinLine(P, a, -1, 0).reverse().map((p) => ({ ...p, roll: -p.roll })) : back);
    } else if (T.kind !== 'aerial') {
      l.upPath = new Path(up);
      l.downPath = new Path(back);
    }
    // the big tramway's V riders ("Seilreiter"): fixed on the track ropes along each span, about every 120 m, with
    // where each lies along both tracks' paths (the down path runs from the top)
    l.riders = null;
    const dOf = (path, s, desc) => {                   // path distance at s along the line
      let lo = 0, hi = path.length; const p = {};
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; path.at(m, p); const sm = (p.x - a.x) * ux + (p.z - a.z) * uz; if ((sm < s) !== desc) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    l.exitD = l.exit ? dOf(l.upPath, this.exitAt(l).s, false) : null;
    if (T.kind === 'tram' && !T.group && !l.planned && l.ropeSpans) {
      const spots = [];
      for (const [A, B] of l.ropeSpans) { const n = Math.floor((B - A) / (120 * this._m)); for (let i = 1; i <= n; i++) spots.push(A + ((B - A) * i) / (n + 1)); }
      // the down track's riders sit a little apart from the up track's, so the two ropes don't swing in step
      l.riders = [spots.map((s) => ({ s, d: dOf(l.upPath, s, false) })), T.single ? [] : spots.map((s) => s + 12 * this._m).map((s) => ({ s, d: dOf(l.downPath, s, true) }))];
    }
    l.kicks = null;
    if (T.kind === 'aerial') this.buildKicks(l);
    if (!this._k && l.track) g.add(this.trackMesh(l.track));          // where the riders are pulled up the snow
    l.vis = g;
    if (!this._k && l.planned) this.ghostify(g);
  },

  // The rope's turn round each station bullwheel of lift l (wheels as the stations drew them, in their own
  // frames). A wheel of radius R centred at lateral offset c takes the ropes at c ± R (a funitel's pairs
  // at R ± their offset): straight in from the line's end to the wheel, then half way round it.
  ropeLoops(l, P, wheels) {
    const T = l.T, a = l.a, out = [], v = new THREE.Vector3();
    if (T.kind === 'belt') return out;
    if (this.detachable(T)) return this.stationRopes(l, P);
    const haulOnly = T.saddles || T.kind === 'tram', dyH = haulOnly ? this.ropeDY(T, T.haulRope) : 0;
    const list = wheels.map((w) => {
      v.set(w.x, w.y, w.z).applyMatrix4(w.F);
      const dx = v.x - a.x, dz = v.z - a.z;
      return { s: dx * P.ux + dz * P.uz, off: dx * P.px + dz * P.pz, y: v.y, R: w.R, tilt: w.tilt || 0 };
    }).filter((w) => w.s <= 1 || w.s >= P.hl - 1);
    const W = (s, off, y) => ({ x: a.x + P.ux * s + P.px * off, y, z: a.z + P.uz * s + P.pz * off });
    for (const w of list) {
      const top = w.s > P.hl / 2, sEnd = top ? Math.min(P.hl, w.s) : Math.max(0, w.s), dir = top ? 1 : -1;
      let yEnd = (top ? P.prof[P.prof.length - 1] : P.prof[0]).y + dyH;
      if (T.twin) {                                       // the pair turns on edge on its way to the two wheels: the outer rope to the upper one
        for (const k of [1, -1, 0]) {                     // (k = 0: the way of the clamps, outside both, see twinLine)
          const on = (s, e, f) => {                       // e: which side of the loop; f: how far it has turned, 0 to 1
            const r = (f * Math.PI) / 2, x = T.gauge + TWIN * (k ? k * Math.cos(r) : Math.sin(r));
            return { ...W(s, w.off + e * x, yEnd + (w.y - yEnd) * f + TWIN * (k ? k * Math.sin(r) : 1 - Math.cos(r))), roll: -r };
          };
          const way = (e) => Array.from({ length: 13 }, (_, i) => on(sEnd + ((w.s - sEnd) * i) / 12, e, smooth(i / 12))), turn = [];
          for (let i = 1; i < 32; i++) { const f = (i / 32) * Math.PI, x = T.gauge + (k ? 0 : TWIN); turn.push({ ...W(w.s + dir * x * Math.sin(f), w.off + x * Math.cos(f), w.y + (k || 1) * TWIN), roll: -Math.PI / 2 }); }
          out.push(Object.assign([...way(1), ...turn, ...way(-1).reverse()], { top, strand: k !== 0 }));
        }
        continue;
      }
      if (T.model === 'poma') { const L = this.ropeLine(P, a, 1, T.gauge); yEnd = L[top ? L.length - 1 : 0].y; }      // a Poma's rope meets its wheel above the node
      const turns = T.model === 'poma' || T.kind === 'tram' ? [[w.R, T.single ? T.ropes[2] : w.R]] : haulOnly ? [[w.R, T.gauge]] : (T.ropes || [0]).map((o) => [w.R + o, T.gauge + o]);   // [radius on the wheel, offset on the line]
      for (const [r, x0] of turns) {
        if (r <= 0.2) continue;
        const part = T.single ? [w.s - dir * 6.2] : [];                  // a single track's two strands part behind the berth
        const pts = [W(sEnd, w.off + x0, yEnd), ...part.map((s) => W(s, w.off + x0, yEnd))];
        pts.top = top;
        for (let k = 0; k <= 24; k++) {
          const f = (k / 24) * Math.PI;
          const u = (r * Math.sin(f)) / Math.hypot(1, w.tilt);
          pts.push(W(w.s + dir * u, w.off + r * Math.cos(f), w.y + u * w.tilt));
        }
        pts.push(...part.map((s) => W(s, w.off - x0, yEnd)), W(sEnd, w.off - x0, yEnd));
        out.push(pts);
      }
    }
    return out;
  },

  // the haul rope inside a detachable lift's stations, from where the grips let go of it (see ropeDown)
  stationRopes(l, P) {
    const T = l.T, a = l.a, g = T.gauge, R = this.wheelR(T), out = [], W = (s, off, y) => ({ x: a.x + P.ux * s + P.px * off, y, z: a.z + P.uz * s + P.pz * off });
    for (const top of [false, true]) {
      const next = top ? this.above(l) : this.below(l), mid = next ? this.letGo(l) : 0, o = top ? 1 : -1, q = this.ropeDown(T, mid);
      if (top && next && !next.dir) continue;                        // (not built yet)
      const s = (w) => (top ? P.hl : 0) + o * (w - mid), yt = (top ? P.prof[P.prof.length - 1] : P.prof[0]).y;
      if (T.model === 'funitel') {
        const { R: r, out: aside, dip } = FUNI_WHEEL;
        for (const sg of [1, -1]) for (const k of T.ropes) {
          const x = sg * (g + k + Math.sign(k) * aside), pts = [W(s(0), sg * (g + k), yt)];
          for (let i = 0; i <= 8; i++) { const f = (i / 16) * Math.PI; pts.push(W(s(q.a + (r + 0.15) * Math.sin(f)), x, yt - dip - (r + 0.15) * (1 - Math.cos(f)))); }
          pts.push(W(s(q.a + r + 0.15), x, yt - this.stationH(T) + this.deckY(T))); out.push(pts);
        }
        continue;
      }
      const y0 = yt + (T.saddles ? this.wheelDY(T) : 0), y1 = yt + this.wheelDY(T), turn = [];
      const bend = [-1, -0.5, 0, 0.5, 1].map((k) => k * ROLLERS.half), way = (sg) => [0, ...bend.map((w) => q.a + w), ...bend.map((w) => q.b + w)].map((w) => { const u = this.ropePart(q, w); return W(s(w), sg * (g - u * (g - R)), y0 + u * (y1 - y0)); });
      for (let k = 0; k <= 24; k++) { const f = (k / 24) * Math.PI; turn.push(W(s(q.len) + o * R * Math.sin(f), R * Math.cos(f), y1)); }
      out.push(Object.assign([...way(1), ...turn, ...way(-1).reverse()], { top }));
    }
    return out;
  },

  // blueprint look for planned lifts
  ghostify(g) {
    if (!this.M.ghost) {
      this.M.ghost = new THREE.MeshBasicMaterial({ color: 0x58a6ff, transparent: true, opacity: 0.38, depthWrite: false });
      this.M.ghostLine = new THREE.LineBasicMaterial({ color: 0x58a6ff, transparent: true, opacity: 0.8 });
      this.shared.add(this.M.ghost); this.shared.add(this.M.ghostLine);
    }
    g.traverse((o) => {
      if (o.isLine) o.material = this.M.ghostLine;
      else if (o.isMesh && !o.userData.track) { if (o.material && !this.shared.has(o.material) && !o.material.userData.shared) o.material.dispose(); o.material = this.M.ghost; }
    });
  },

  dispose(obj) {
    obj.traverse((o) => {
      if (o.geometry && !(this.sharedGeo && this.sharedGeo.has(o.geometry))) o.geometry.dispose();
      if (o.material && !this.shared.has(o.material) && !o.material.userData.shared) o.material.dispose();
    });
  },

  // line segments showing the planned rope and towers
  previewGeometry(T, a, P) {
    if (this.scale(T) !== 1 && !this._k) return this.inUnits(T, (k) => this.previewGeometry(T, this.unitPoint(a, k), P.unit)).map((v) => v * this.scale(T));
    const pts = [];
    const line = T.kind === 'belt' ? this.groundLine(P, a, 0, 0) : this.ropeLine(P, a, 0, 0);
    for (let i = 0; i < line.length - 1; i++) pts.push(line[i].x, line[i].y + 1, line[i].z, line[i + 1].x, line[i + 1].y + 1, line[i + 1].z);
    for (let i = 1; i < P.prof.length - 1; i++) {
      const s = P.prof[i].s, x = a.x + P.ux * s, z = a.z + P.uz * s;
      pts.push(x, P.ground(s), z, x, P.prof[i].y, z);
    }
    return pts;
  },
};
