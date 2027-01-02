'use strict';
// Runs the game's logic on a real save, with stand-ins for the few browser parts it touches.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const canvas = new Proxy({}, { get: () => () => ({ addColorStop() {}, data: [] }), set: () => true });
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, getContext: () => canvas });
const store = new Map();
const browser = {
  window: globalThis, self: globalThis, location: { protocol: 'file:' }, addEventListener() {},
  document: { createElement: el, createElementNS: el },
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
};
for (const [k, value] of Object.entries(browser)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
for (const f of ['vendor/three.min.js', 'vendor/BufferGeometryUtils.js', 'data/ankogel.js', 'data/wind.js', 'data/water.js', 'js/looks.js', 'js/terrain.js', 'js/labels.js', 'js/lifts.js', 'js/piste.js', 'js/groom.js', 'js/wind.js', 'js/snow.js', 'js/avalanche.js', 'js/game.js'])
  vm.runInThisContext(read(f), { filename: f });
const toasts = [];
globalThis.UI = { toast: (m) => toasts.push(m), daySummary() {}, gameOver() {}, chip: String };
const { Game, Net, Save, Terrain, Labels, THREE } = vm.runInThisContext('({ Game, Net, Save, Terrain, Labels, THREE })');

const FILE = read('ski-resort-ankogel-day17.json');
const sample = () => JSON.parse(FILE);
const copy = (v) => JSON.parse(JSON.stringify(v));
function boot(save) {
  const scene = new THREE.Scene(), map = window.SKI_MAPS.ankogel;
  Terrain.load(map); scene.add(Terrain.buildMesh(), Terrain.buildTrees());
  Labels.items.clear(); Labels.init(el());
  Game.init(map, scene); Game.restore(save);
}

test('every carrier, person, tree and building is made of valid geometry', () => {
  boot(sample().save);
  const { Looks, Lifts } = vm.runInThisContext('({ Looks, Lifts })'), found = [];
  const check = (name, geo) => { const p = geo.attributes.position; found.push(name); assert.ok(p.count > 0 && p.array.every(Number.isFinite), name); };
  // the plain ones for far away are no bigger than the real ones, and much lighter
  const size = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()).toArray(); };
  const plain = (name, near, far) => { check(name + ' far', far); assert.ok(size(far).every((v, i) => v < size(near)[i] + 0.05 && v > size(near)[i] * 0.6 - 0.3), name); assert.ok(far.attributes.position.count < (near.index || near.attributes.position).count, name); };
  for (const [k, m] of Object.entries(Lifts.makeCarrierMeshes(new THREE.Scene()))) { check(k, m.geometry); if (m.far) plain(k, m.geometry, m.far.geometry); }
  for (const pose of ['ski', 'stand', 'sit', 'foot']) { check(pose, Looks.skier(pose)); plain(pose, Looks.skier(pose), Looks.skier(pose, 0.13)); }
  Net.group.traverse((m) => m.isMesh && check('built: ' + (m.parent && m.parent.uuid), m.geometry));      // village, lodge, stations, pylons
  assert.ok(new Set(found).size > 25);
});

test('a resort survives saving and loading, refund values included', () => {
  boot(sample().save);
  Net.runs[0].cost = 123456; Net.lifts[0].cost = 654321;
  const a = copy(Game.serialize());
  boot(a);
  const b = copy(Game.serialize());
  for (const k of ['money', 'day', 'rep', 'trees']) assert.deepEqual(b[k], a[k], k);
  for (const k of ['lifts', 'runs']) assert.deepEqual(b[k].map((e) => [e.name, e.type, e.piste, e.cost]), a[k].map((e) => [e.name, e.type, e.piste, e.cost]), k);
});

test('guests on the mountain count as gone home after a reload', () => {
  boot(sample().save);
  Game.stats.left = 0; Game.rep = 80;
  Game.skiers = [0, 0, 2].map((skill) => ({ skill, happy: 10, done: 1, want: 5, state: 'ski' }));
  boot(copy(Game.serialize()));
  assert.equal(Game.stats.left, 3);
  assert.equal(Game.stats.angry, 3);
  assert.ok(Game.rep < 80);
});

test('saves that cannot be rebuilt are refused', () => {
  const bad = (change) => { const d = sample(); change(d.save); return Save.parseFile(JSON.stringify(d)).error; };
  assert.equal(bad(() => {}), undefined);
  assert.ok(bad((s) => { s.lifts[0].type = 'hoverlift'; }));
  assert.ok(bad((s) => { s.lifts[0].a = 99999; }));
  assert.ok(bad((s) => { s.runs[0].b = 99999; }));
  assert.ok(bad((s) => { delete s.runs; }));
});

test('names in a save cannot add HTML to the page', () => {
  const d = sample(); d.save.lifts[0].name = '<img src=x>'; d.save.stats = { moodSrc: { queue: { '<b>': 1 } } };
  assert.ok(!JSON.stringify(Save.parseFile(JSON.stringify(d).replace('<img', '\\u003cimg'))).includes('<'));
});

test('a failed save is reported, not shown as saved', () => {
  boot(sample().save);
  const ok = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('full'); };
  Save.lastWrite = null; toasts.length = 0; Save.write(); Save.write();
  assert.equal(Save.failed, true); assert.equal(Save.lastWrite, null); assert.equal(toasts.length, 1);
  localStorage.setItem = ok; Save.write();
  assert.equal(Save.failed, false); assert.ok(Save.lastWrite);
});

test('the denser forest leaves older saves their clearings, and grows nothing back on a lift', () => {
  boot(sample().save);
  const T = Terrain.trees, lifts = Net.lifts.filter((l) => !l.planned);
  assert.ok(T.total > 1.6 * T.first, `${T.first} of ${T.total}`);
  assert.ok(T.left > 0.8 * T.total);
  for (const l of lifts) assert.equal(Terrain.treesNear([l.a, l.b], (l.T.gauge + 8) * scaleOf(l)).filter((i) => i >= T.first).length, 0, `new trees on ${l.name}`);
  const left = T.left;
  boot(copy(Game.serialize()));
  assert.equal(Terrain.trees.left, left, 'the same forest after saving and loading');
});

test('the wind is stronger at midday than in the morning', () => {
  boot(sample().save);
  const mean = (h) => { let t = 0; for (let k = 0; k < 100; k++) { Game.weather = { wind: 40, phase: k * 0.0628 }; Game.time = h * 3600; t += Game.gale(); } return t / 100; };
  assert.ok(mean(12.5) > mean(9) * 1.2);
  assert.ok(mean(12.5) > mean(16) * 1.2);
});

test('levelling makes the ground level, with banks that are not walls', () => {
  boot(sample().save);
  const { nx, cell } = Terrain, x = 3004, z = 3003, hill = 0.5;
  for (const brush of [8, 30, 80]) {
    for (let k = 0; k < Terrain.H.length; k++) Terrain.H[k] = (k % nx) * cell * hill;      // an even hillside
    const y = Terrain.height(x, z), op = Net.flattenOp([{ x, z }], y, brush, 'level'), { ks } = Terrain.computeEarthwork(op);
    Terrain.applyEarthwork(op, false);
    for (let a = 0; a < 6.28; a += 0.5) assert.ok(Math.abs(Terrain.height(x + Math.cos(a) * brush * 0.7, z + Math.sin(a) * brush * 0.7) - y) < 1);
    const steepest = Math.max(...ks.map((k) => Terrain.slope((k % nx) * cell, Math.floor(k / nx) * cell)));
    assert.ok(steepest < 1.15, `brush ${brush}: bank ${steepest.toFixed(2)}`);
  }
});

test('earthworks from older saves keep their shape', () => {
  boot(sample().save);
  const pts = [{ x: 3000, z: 3000, y: Terrain.height(3000, 3000) + 10 }, { x: 3100, z: 3000, y: Terrain.height(3000, 3000) + 10 }];
  const { ks, dhs } = Terrain.computeEarthwork({ pts, half: 22, margin: 22 });
  const k = 303 * Terrain.nx + 305, i = ks.indexOf(k);         // 30 m from the line: 8 m into the 22 m blend
  const u = 8 / 22, w = 1 - u * u * (3 - 2 * u);
  assert.ok(Math.abs(dhs[i] - (pts[0].y - Terrain.H[k]) * w) < 1e-3);
});

test('the banks of earthworks are smooth whichever way they cross the grid, and leave no gaps in the ground', () => {
  boot(sample().save);
  const { nx, H, cell } = Terrain, x0 = 3500, z0 = 3100;
  for (const deg of [3, 20, 37, 45, 71]) for (const [name, op, b] of [['a lift track', { half: 5.7, margin: 60, round: 8 }, 1.2], ['a run', { half: 26, margin: 60, round: 8 }, 0.95], ['a track in an older save', { half: 12, margin: 10 }]]) {
    // an even hillside, climbing 20% along the strip and 60% across it: whatever bends along the strip comes from the digging
    const ux = Math.cos((deg * Math.PI) / 180), uz = Math.sin((deg * Math.PI) / 180), hill = (x, z) => 600 + 0.2 * ((x - x0) * ux + (z - z0) * uz) + 0.6 * ((z - z0) * ux - (x - x0) * uz);
    for (let k = 0; k < H.length; k++) H[k] = hill((k % nx) * cell, Math.floor(k / nx) * cell);
    Terrain.fine.clear(); Terrain.split.fill(0);
    const pts = []; for (let s = -200; s <= 200; s += 10) pts.push({ x: x0 + ux * s, z: z0 + uz * s, y: 600 + 0.2 * s, c: 0, b });
    Terrain.applyEarthwork({ pts, ...op }, false);
    for (let o = -op.half - 25; o <= op.half + 25; o += 1.5) {
      const y = []; for (let s = -120; s <= 120; s += 2) y.push(Terrain.height(x0 + ux * s - uz * o, z0 + uz * s + ux * o) - 0.2 * s);
      const mean = y.reduce((p, q) => p + q) / y.length, off = Math.max(...y.map((v) => Math.abs(v - mean)));
      assert.ok(off < 0.55, `${name} at ${deg} degrees, ${o} m beside it: ripples of ${off.toFixed(2)} m`);
    }
    // each side of a finer cell (its first, its last point and the step between) lies on the cell beyond it
    for (const [k, g] of Terrain.fine) for (const [q, a, b, step] of [[k + 1, 4, 0, 5], [k - 1, 0, 4, 5], [k + nx, 20, 0, 1], [k - nx, 0, 20, 1]]) {
      const h = Terrain.finer(q, H), c = [q, q + 1, q + nx, q + nx + 1], ends = [b, b + 4 * step].map((m) => H[c[(m % 5 ? 1 : 0) + (m > 4 ? 2 : 0)]]);
      for (let m = 0; m < 5; m++) { const gap = Math.abs(g[a + m * step] - (h ? h[b + m * step] : ends[0] + ((ends[1] - ends[0]) * m) / 4)); assert.ok(gap < 0.002, `${name} at ${deg} degrees: a gap of ${gap.toFixed(3)} m`); }
    }
  }
});

test('a run has the colour of its ground, also after terraforming', () => {
  boot(sample().save);
  Game.money = 1e9;
  const check = () => {
    const worst = {};
    for (const r of Net.runs) {
      if (r.planned) continue;
      let far = 0, g = 0;                                       // steepest 48 m, measured on the terrain itself
      const y = r.dense.map((p) => Terrain.height(p.x, p.z)), s = r.dense.map((p, i) => (far += i ? Math.hypot(p.x - r.dense[i - 1].x, p.z - r.dense[i - 1].z) : 0));
      for (let i = 0; i < s.length; i++) { let j = s.findIndex((v) => v - s[i] >= 48); if (j < 0) j = s.length - 1; if (s[j] - s[i] >= 20) g = Math.max(g, (y[i] - y[j]) / (s[j] - s[i])); }
      worst[r.piste] = Math.max(worst[r.piste] || 0, g);
    }
    for (const r of Net.runs) if (!r.planned) {
      const g = worst[r.piste];
      assert.ok(r.diff === 0 ? g < 0.27 : r.diff === 1 ? g > 0.23 && g < 0.42 : g > 0.38, `${r.name}: colour ${r.diff} at ${Math.round(g * 100)}%`);
    }
  };
  check();
  const old = Net.runs.find((r) => r.id === 4), colour = old.diff;
  for (const id of [4, 5, 20, 26, 29]) {
    const r = Net.runs.find((x) => x.id === id && !x.planned);
    const plan = r && Net.runPlan(r.points.map((p) => ({ ...p })), false, 14);
    if (!plan || !plan.ok) continue;
    plan.points[0].node = r.a; plan.points[plan.points.length - 1].node = r.b;
    Net.buildRun(plan);
    check();
  }
  assert.notEqual(old.diff, colour);                              // it lies on the graded ground now
  boot(copy(Game.serialize()));
  check();
});

test('what makes a run its colour is marked, and cutting a piste in two changes neither', () => {
  boot(sample().save);
  const { rating, tooSteep, steepest } = vm.runInThisContext('({ rating, tooSteep, steepest })');
  // 200 m gentle, 100 m at 30 %, 200 m gentle, a point every 5 m
  let y = 500; const line = [...Array(101).keys()].map((i) => ({ x: i * 5, z: 0, y: (y -= i > 40 && i <= 60 ? 1.5 : 0.5) }));
  assert.equal(rating(steepest(line)), 1);
  const [spot, ...more] = tooSteep(line, 0);
  assert.equal(more.length, 0); assert.ok(Math.abs(spot.g - 0.3) < 1e-9 && spot.at > 40 && spot.at < 60 && spot.from >= 28 && spot.to <= 72, JSON.stringify(spot));
  assert.deepEqual(tooSteep(line, 1), []);
  assert.equal(rating(steepest(line.slice(42, 45))), 1);                       // a line shorter than a pitch counts as a whole
  for (const r of Net.runs) assert.equal(Net.steepSpots(r).length > 0, r.diff > 0, r.name);
  for (const id of [4, 5, 20]) {
    const r = Net.runs.find((x) => x.id === id && !x.planned), { diff, maxG, piste } = r, was = Net.steepSpots(r).map((s) => [s.g, s.len]);
    for (const share of [0.3, 0.5, 0.9]) {
      const x = Net.runs.filter((x) => x.piste === piste && !x.planned).sort((a, b) => b.len - a.len)[0];
      Net.splitRun(x, Math.max(1, Math.floor(x.dense.length * share) - 1));
      const parts = Net.runs.filter((x) => x.piste === piste && !x.planned);
      for (const q of parts) { assert.equal(q.diff, diff); assert.ok(Math.abs(q.maxG - maxG) < 0.02, `${maxG} / ${q.maxG}`); }
      const now = parts.map((q) => Net.steepSpots(q));
      assert.ok(now.every((s) => s.length === was.length));
      if (was.length) assert.equal(parts.filter((q, i) => now[i].length && now[i][0].here).length, 1);        // the steepest place lies on one of them
    }
  }
});

test('lifts and runs may be as short and as flat as you like, as long as stations stand clear of each other', () => {
  boot(sample().save);
  Game.money = 1e9;
  const T = vm.runInThisContext('LIFT_TYPES'), { Lifts } = vm.runInThisContext('({ Lifts })'), x = 1500, z = 2500, n = Net.lifts.length;
  for (const type of Object.keys(T)) {
    const plan = (d) => Net.liftPlan(type, { x, z }, { x: x + d, z }, false, false, false);
    assert.match(plan(1).msg, /stand in each other/, type);
    const p = plan(60);
    if (T[type].single) { assert.ok(p.ok || /hit the ground/.test(p.msg)); continue; }
    assert.ok(p.ok, `${type}: ${p.msg}`); assert.ok(!Lifts.overlaps(...Net.sitesAt(p.T, p.a, p.b, true, true), 0), type);
    const l = Net.buildLift(p); assert.ok(l.vis.children.length); Net.remove(l);
  }
  assert.equal(Net.lifts.length, n);
  const top = { x, z }, fall = (p) => Terrain.height(x, z) - Terrain.height(p.x, p.z);          // the gentlest way down, 10 and 30 m long
  const low = [10, 30].map((d) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: x + d * Math.cos(k * 0.785), z: z + d * Math.sin(k * 0.785) })).filter((p) => fall(p) > 0.2).sort((a, b) => fall(a) - fall(b))[0]);
  for (const end of low) {
    const plan = Net.runPlan([{ ...top }, { ...end }], false, null, true, 34);
    assert.ok(plan.ok && plan.drop < 25, plan.msg);
    const back = Net.runPlan([{ ...end }, { ...top }], false, null, true, 34); assert.match(back.msg, /downhill/);
    Net.buildRun(plan); Net.drawRuns();
  }
  const short = Net.runs.slice(-2).map((r) => [r.len, r.diff]); assert.ok(short[0][0] < 13);
  boot(copy(Game.serialize()));
  Net.runs.slice(-2).forEach((r, i) => { assert.ok(Math.abs(r.len - short[i][0]) < 1); assert.equal(r.diff, short[i][1]); });
});

test('an end joins what it is put on, not what is only somewhere near', () => {
  boot(sample().save);
  const l = Net.lifts.find((x) => !x.planned && x.T.kind === 'aerial'), f = Net.sites(l)[1], [cx, cz] = [f.cx + f.ux * f.hl * 0.9, f.cz + f.uz * f.hl * 0.9];
  assert.equal(Net.nodeAt(l.b.x + 5, l.b.z, 25), l.b);
  assert.equal(Net.nodeAt(cx, cz, 8), l.b);                                    // the far end of its hall
  assert.equal(Net.nodeAt(f.cx + f.uz * (f.hw + 30), f.cz - f.ux * (f.hw + 30), 25, null) === l.b, false);
  const r = Net.runs.filter((x) => !x.planned && x.len > 300).sort((a, b) => b.len - a.len)[0], i = r.path.cum.findIndex((c) => c > 14), p = r.dense[i], q = r.dense[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z);
  const beside = (o) => Net.nearestRunPoint(p.x - ((q.z - p.z) / d) * o, p.z + ((q.x - p.x) / d) * o, 8, null, true);
  assert.equal(beside(r.width / 2 - 2).run, r);                                // on the snow of the piste, close to its end
  assert.notEqual((beside(r.width / 2 + 12) || {}).run, r);
});

test('a found piste is as gentle as its colour promises, and lies on the ground like a blanket', () => {
  const { Piste, RUN_DEG, degToGrade, FINE, BRIDGE_DIP, bridgeSpans, boxOf } = vm.runInThisContext('({ Piste, RUN_DEG, degToGrade, FINE, BRIDGE_DIP, bridgeSpans, boxOf })');
  for (const [name, colours] of [['L1', [0, 1, 2]], ['L11', [0, 1]], ['L8', [0]]]) for (const d of colours) {
    boot(sample().save); Game.money = 1e9;
    const { a: foot, b: top } = Net.lifts.find((l) => l.name === name), max = degToGrade(RUN_DEG[d]), label = `${name} ${d}`;
    const way = Piste.route({ x: top.x, z: top.z }, { x: foot.x, z: foot.z }, max);
    assert.ok(way, label);
    way[way.length - 1] = { x: foot.x, z: foot.z, node: foot };
    const plan = Net.runPlan([{ x: top.x, z: top.z, node: top }, ...way], false, RUN_DEG[d], true, 40);
    assert.ok(plan.ok && plan.maxG < max + 0.005, `${label}: ${plan.msg} ${plan.maxG}`);
    const met = Net.fieldsNear(boxOf(plan.dense, 20)), on = plan.dense.filter((p) => !p.deck && met.some((f) => Piste.depth(f, Math.round(p.x / FINE), Math.round(p.z / FINE)) > 10)).map((p) => ({ ...p, was: Terrain.height(p.x, p.z) }));
    const r = Net.buildRun(plan);
    // it crosses other pistes at their height (the red one gets there too high to reach it), and bridges stand clear of the ground
    if (name !== 'L1' || d !== 1) for (const p of on) assert.ok(Math.abs(Terrain.height(p.x, p.z) - p.was) < 6, `${label}: ${(Terrain.height(p.x, p.z) - p.was).toFixed(1)} m of earth on a crossing`);
    for (const [i, j] of bridgeSpans(r.dense)) assert.ok(r.dense.slice(i, j).some((p) => p.y - Terrain.height(p.x, p.z) > BRIDGE_DIP - 1), label);
    assert.ok(r.maxG < max + 0.01 && r.diff <= d && r.cross < 0.3, `${label}: built ${Math.round(r.maxG * 100)}% steep, leaning ${Math.round(r.cross * 100)}%`);
    assert.ok(r.dense.every((p) => p.deck || Math.abs(p.y - Terrain.height(p.x, p.z)) < 0.01), label);
    // its surface neither floats over the ground nor sinks into it, in the middle of its triangles either
    const { attributes: { position: P }, index: { array: g } } = Piste.skin(r.dense.filter((p) => !p.deck), r.width, 0).geometry;
    for (let i = 0; i < g.length; i += 3) {
      const [x, y, z] = ['X', 'Y', 'Z'].map((c) => (P['get' + c](g[i]) + P['get' + c](g[i + 1]) + P['get' + c](g[i + 2])) / 3);
      assert.ok(Math.abs(Terrain.facet(x, z).y - y) < 0.02, `${label}: ${(Terrain.facet(x, z).y - y).toFixed(2)} m off the ground`);
    }
  }
});

test('a finished run can be laid anew: wider, gentler, with its ends and its skiers, also after a reload', () => {
  boot(sample().save); Game.money = 1e9;
  const { Piste, RUN_DEG } = vm.runInThisContext('({ Piste, RUN_DEG })'), r = Net.runs.find((q) => q.id === 12), { a, b } = r, others = Net.runs.length;
  const line = Piste.tidy(r.dense.map((p) => ({ x: p.x, z: p.z })));
  line[0] = { x: a.x, z: a.z, node: a }; line[line.length - 1] = { x: b.x, z: b.z, node: b };
  assert.ok(line.length < r.dense.length / 4);
  const plan = Net.runPlan(line, false, RUN_DEG[1], true, 50, r), skier = { edge: r, d: r.len / 2 }, money = Game.money;
  assert.ok(plan.ok, plan.msg);
  Game.skiers = [skier];
  Net.changeRun(r, plan);
  assert.ok(r.a === a && r.b === b && Net.runs.includes(r) && Net.runs.length === others);
  assert.equal(r.width, 50); assert.equal(r.diff, 1);
  assert.ok(Math.abs(skier.d - r.len / 2) < 1 && Math.abs(money - plan.cost - Game.money) < 1);
  Game.skiers = [];
  boot(copy(Game.serialize()));
  const again = Net.runs.find((q) => q.name === r.name);
  assert.ok(again.width === 50 && again.diff === 1 && Math.abs(again.len - r.len) < r.len * 0.02);
  assert.ok(Net.runs.filter((q) => q !== again).every((q) => q.width === 34));              // the others came without a width
});

test('a run can start and end somewhere else: at a station, on another piste or on free ground', () => {
  const { Piste, RUN_DEG, degToGrade } = vm.runInThisContext('({ Piste, RUN_DEG, degToGrade })'), flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const ends = (r) => [r.a, r.b].map((n) => ({ x: n.x, z: n.z, node: n }));
  // run r with its end (0 top, 1 bottom) put at the nearest of some places it can go to, as the run tool does it
  const move = (r, end, places) => {
    const line = Piste.tidy(r.dense.map((p) => ({ x: p.x, z: p.z }))), q = end ? r.b : r.a; [line[0], line[line.length - 1]] = ends(r);
    for (const p of places.filter((p) => Terrain.inside(p.x, p.z)).sort((p, s) => flat(p, q) - flat(s, q)).slice(0, 6)) {
      const plan = Net.runPlan(Piste.moveEnd(line, end, p, degToGrade(RUN_DEG[2]), r), false, RUN_DEG[2], true, r.width, r);
      if (plan.ok) { Net.changeRun(r, plan); sound(); return p; }
    }
    assert.fail(`${r.name}: nowhere to put its end`);
  };
  const sound = () => {
    for (const r of Net.runs) assert.ok(r.a.runs.includes(r) && r.b.runs.includes(r) && Net.nodes.includes(r.a) && Net.nodes.includes(r.b) && flat(r.dense[0], r.a) + flat(r.dense[r.dense.length - 1], r.b) < 0.1, `${r.name} is joined at both ends`);
    for (const n of Net.nodes) assert.ok(n.runs.every((r) => Net.runs.includes(r) && (r.a === n || r.b === n)));
  };
  const run = (id) => Net.runs.find((r) => r.id === id), list = () => Net.runs.map((r) => [r.name, ...ends(r).flatMap((p) => [Math.round(p.x), Math.round(p.z)])].join()).sort();
  boot(sample().save); Game.money = 1e9;
  // from where it joined another piste to a station: that piste is one run again, and the skiers on this one stay on it
  let r = run(11), q = r.b, was = q.runs.filter((x) => x !== r), skier = { state: 'ski', edge: r, d: r.len / 2 };
  assert.ok(was.length === 2 && was[0].piste === was[1].piste);
  Game.skiers = [skier];
  const p = move(r, 1, Net.nodes.filter((n) => n.lifts.length).map((n) => ({ x: n.x, z: n.z, node: n })));
  assert.ok(r.b === p.node && Net.joinedTo(p, r) === `${p.node.lifts[0].name} station` && !Net.nodes.includes(q) && was.every((x) => !Net.runs.includes(x)));
  assert.ok(skier.edge === r && Math.abs(skier.d - r.len / 2) < 1 && Math.abs(r.drop - (r.a.y - r.b.y)) < 0.1);
  // onto free ground, and from there further on, taking its footpath and whoever stands there along
  const round = (n) => [0, 1, 2, 3, 4, 5].map((k) => ({ x: n.x + 60 * Math.cos(k), z: n.z + 60 * Math.sin(k), node: Net.ownSpot(n, [r]) ? n : null }));
  move(r, 1, round(r.b)); q = r.b; assert.ok(q !== p.node && Net.joinedTo(ends(r)[1], r) === null);
  Net.linkNodes(q, p.node); skier = { state: 'atNode', node: q, edge: null }; Game.skiers = [skier];
  move(r, 1, round(q)); assert.ok(r.b === q && q.links.includes(p.node) && skier.node === q && /^a footpath to L/.test(Net.joinedTo(ends(r)[1], r)));
  // its start onto the middle of another piste, which is split there
  r = run(1);
  const j = move(r, 0, Net.runs.filter((x) => x !== r && !x.planned).map((x) => ({ x, m: x.dense[x.dense.length >> 1] })).map(({ m }) => ({ ...m, junction: Net.nearestRunPoint(m.x, m.z, 10, r) })).filter((m) => m.junction));
  assert.equal(r.a.runs.filter((x) => x.name === j.junction.run.name).length, 2);
  Game.skiers = [];
  const before = list(); boot(copy(Game.serialize())); assert.deepEqual(list(), before); sound();
  // where footpaths meet stays when nothing else is there: it may be the way from the lodge to a lift
  const [A, B] = Net.nodes.filter((n) => n.lifts.length), M = Net.addNode((A.x + B.x) / 2, (A.z + B.z) / 2), T = Net.addNode(M.x + 30, M.z);
  for (const n of [A, B, T]) Net.linkNodes(n, M);
  Net.pruneNodes(); assert.ok(Net.nodes.includes(M) && !Net.nodes.includes(T) && Net.hubOf(A).includes(B));
});

test('the ground can be raised, lowered and put back', () => {
  boot(sample().save); Game.money = 1e9;
  const x = 3000, z = 3000, spot = () => Terrain.height(x, z), y = spot();
  const go = (mode, by) => { const plan = Net.flattenPlan(Net.flattenOp([{ x, z }], y, 40, mode, by)); assert.ok(plan.ok, `${mode}: ${plan.msg}`); Net.flatten(plan); };
  go('raise', 6); assert.ok(Math.abs(spot() - y - 6) < 0.05);
  go('lower', 9); assert.ok(Math.abs(spot() - y + 3) < 0.05);
  go('back'); assert.ok(Math.abs(spot() - y) < 0.05);
  // looking at a change leaves the mountain alone
  const H = Terrain.H.slice(), k = 300 * Terrain.nx + 300;
  Terrain.showEarth(new Map([[k, 12]])); assert.ok(Terrain.facet(x, z).y > y + 11);
  Terrain.showEarth(null); assert.ok(Math.abs(Terrain.facet(x, z).y - H[k]) < 0.01);
  assert.deepEqual(Terrain.H, H);
  // the squares the ground is drawn in cover the map once, finer cells instead of coarse ones, and enclose their ground
  let area = 0; const v = new THREE.Vector3();
  for (const m of Terrain.mesh.children) {
    const { index: { array: g }, attributes: { position: P } } = m.geometry, X = P.array;
    for (let i = 0; i < g.length; i += 3) { const [a, b, c] = [3 * g[i], 3 * g[i + 1], 3 * g[i + 2]]; area += ((X[c] - X[a]) * (X[b + 2] - X[a + 2]) - (X[b] - X[a]) * (X[c + 2] - X[a + 2])) / 2; }
    for (let i = 0; i < g.length; i += 97) assert.ok(m.geometry.boundingSphere.distanceToPoint(v.fromBufferAttribute(P, g[i])) < 0.01);
  }
  assert.ok(Terrain.fine.size > 0 && Math.abs(area - Terrain.W * Terrain.D) < 1, `${area} of ${Terrain.W * Terrain.D} m2 drawn`);
});

test('hangers and cabins pass every pylon without touching it', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), ray = new THREE.Ray(), hits = new Set();
  // side: half the carrier's width; tube and top: how far below the rope the hanger's outer part ends and the carrier begins
  const cars = { chair1: [0.45, 1.4, 2.6], chair2: [0.8, 1.4, 2.6], chair3: [1.05, 1.4, 2.6], chair4: [1.3, 1.4, 2.6], chair6: [1.95, 1.4, 2.3], chair8: [2.55, 1.4, 2.3], cabin6: [0.85, 0.8, 1.75], gondola: [0.95, 0.85, 1.85], gondola10: [1.1, 1, 2.15] };
  // where to look for steel: [what, metres out from the rope (towards the outer side), metres under it]
  const mono = ([side, tube, top]) => [['hanger', 0.76, 1.1], ['hanger', 0.9, tube * 2.5], ['hanger', 1.04, tube * 2.5],
    ['carrier', -side * 2.5, top * 2.5], ['carrier', 0, top * 2.5], ['carrier', side * 2.5, top * 2.5]];
  // a 2S: the hanger out beside the track rope, its carriage's clamps down to the haul rope, and the cabin
  const twin = [['hanger', 1.0, 0.1], ['hanger', 1.55, 0.7], ['hanger', 1.75, 2.5], ['hanger', 1.8, 4.75], ['hanger', 1.4, 6.6], ['clamp', 0.5, 0.2], ['clamp', 0.5, 0.75], ['clamp', 0.5, 1.2],
    ...[8.2, 11, 14].flatMap((down) => [-3.1, 0, 3.1].map((out) => ['carrier', out, down]))];
  for (const [type, probes] of Object.entries({ chair1: mono(cars.chair1), chair2: mono(cars.chair2), chair3: mono(cars.chair3), chair4f: mono(cars.chair4), chair4: mono(cars.chair4), chair6: mono(cars.chair6), chair8: mono(cars.chair8), gondola6: mono(cars.cabin6), gondola: mono(cars.gondola), gondola10: mono(cars.gondola10), gondola2s: twin })) {
    let plan = null;
    for (let a = 0; a < 6.28; a += 0.2) {
      const D = type === 'gondola2s' ? 1900 : 1100, x = n.x + Math.cos(a) * D, z = n.z + Math.sin(a) * D;     // (a 2S spans a short line without a pylon)
      if (!Terrain.inside(x, z)) continue;
      const p = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x, z });
      if (p.ok && p.towers && (!plan || p.vert > plan.vert)) plan = p;
    }
    assert.ok(plan, `no line for a ${type}`);
    const l = Net.buildLift(plan);
    const k = scaleOf(l), towers = l.profileP.prof.slice(1, -1).map(({ s, y }) => ({ s, h: (y - l.profileP.ground(s)) / Lifts.hScale(l.T) })), mid = towers.length >> 1;
    for (const style of l.T.pylons) for (const mode of ['support', 'hold', 'both']) {
      l.opt.pylon = style;                                      // Y and twin pylons are chosen per pylon: the middle one
      l.customTowers = towers.map((w, i) => ({ ...w, mode, type: i === mid ? style : undefined }));
      Net.rebuildLift(l); l.vis.updateMatrixWorld(true);
      const at = (t, s, x, down) => new THREE.Vector3(l.a.x + l.dir.ux * s + l.dir.uz * x, t.yAt(s) - down * k, l.a.z + l.dir.uz * s - l.dir.ux * x);
      const t = l.profileP.trains.find((x) => x.s0 < towers[mid].s + 25 * k && x.s1 > towers[mid].s - 25 * k), tris = [], meshes = [];
      l.vis.traverse((m) => m.isMesh && meshes.push(m));
      for (const m of meshes) {                                  // the pylon's own triangles, near the rope
        if (m.isInstancedMesh || m.geometry.index) continue;
        const P = m.geometry.attributes.position, near = (v) => { const s = (v.x - l.a.x) * l.dir.ux + (v.z - l.a.z) * l.dir.uz; return s > t.s0 - 6 * k && s < t.s1 + 6 * k; };
        for (let i = 0; i < P.count; i += 3) {
          const tri = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, i + j).applyMatrix4(m.matrixWorld));
          if (tri.some(near)) tris.push(tri);
        }
      }
      assert.ok(tris.length > 100, `${type}/${style}: no pylon found`);
      for (const sgn of [-1, 1]) for (const [what, out, down] of probes)
        for (let s = t.s0 - 2 * k; s < t.s1 + 2 * k; s += 2 * k) {
          const p = at(t, s, sgn * (l.T.gauge + out) * k, down), q = at(t, s + 2 * k, sgn * (l.T.gauge + out) * k, down), len = p.distanceTo(q), hit = new THREE.Vector3();
          ray.set(p, q.sub(p).normalize());
          if (tris.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(p) <= len)) hits.add(`${type}/${style}: ${what} at ${out}, train ${t.mode}`);
        }
    }
    Net.remove(l);
  }
  assert.deepEqual([...hits], []);
});

test('each head of a Y-pylon stands square to the rope and has its own wheels, which rock alone', () => {
  const save = sample().save; save.lifts = []; save.runs = []; boot(save); Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base); let plan = null;
  for (let a = 0; !plan && a < 6.28; a += 0.2) { const x = n.x + Math.cos(a) * 1100, z = n.z + Math.sin(a) * 1100, p = Terrain.inside(x, z) && Net.liftPlan('gondola', { x: n.x, z: n.z, node: n }, { x, z }); if (p && p.ok && p.vert > 100) plan = p; }
  const l = Net.buildLift(plan), s = l.profileP.hl / 2, train = () => l.profileP.trains.find((t) => t.heads && t.heads.length > 1);
  for (const [spread, lean, wheels] of [[16, 0], [16, -14], [8, 0], [30, 10], [16, 0, 8]]) {
    Net.setTowers(l, [{ s: s / 2, h: 20 }, { s, h: 40, type: 'y', spread, lean, wheels }, { s: s * 1.5, h: 20 }]);
    const P = l.profileP.unit, t = P.trains.find((t) => t.heads && t.heads.length > 1), sets = Lifts._sets(t), W = t.wheelS, name = `${spread} m, ${lean} degrees`; assert.equal(t.n, wheels || W.length, name); assert.ok(t.perWheel < 4.5, name);
    assert.deepEqual(sets.map((q) => q.b - q.a + 1), [t.n / 2, t.n / 2], name); for (const q of sets) assert.ok(Math.abs((W[q.a] + W[q.b]) / 2 - q.s) < 0.1, `${name}: its wheels stand ${W[q.a]} to ${W[q.b]}, the head at ${q.s}`);
    assert.ok(W.every((w, i) => !i || w - W[i - 1] > 1.6), `${name}: wheels overlap`);
    for (const q of P.prof.filter((p) => p.ypair)) { const C = Lifts._yHead(l.T, P, t, q), z = q.s - C.s, y = q.y - C.y; assert.ok(Math.abs(z + y * t.slopeAt(q.s)) < 0.01 && Math.hypot(z, y) > 2, name); }
    // a cabin on the lowest wheel tips the lower head's wheels and leaves the upper head's level
    Lifts.rockTrains(l, [[W[0]], []]); const [a, b] = l.rockers.filter((r) => !r.side && r.c > t.s0 && r.c < t.s1); assert.ok(a.phi !== 0 && b.phi === 0, name);
  }
  // linked pylons: every pair of wheels hangs from the nearer one
  Net.setTowers(l, [{ s: s / 2, h: 20 }, { s, h: 40, link: true }, { s: s + 30, h: 40 }, { s: s * 1.5, h: 20 }]);
  const t = train(), [a, b] = Lifts._sets(t), k = scaleOf(l); assert.ok(a.a === 0 && b.a === a.b + 1 && b.b === t.n - 1 && t.wheelS[a.b] < s + 17 && t.wheelS[b.a] > s + 13);
});

test('T-bar hangers go round the wheel of every station type without touching its steel', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts, Path } = vm.runInThisContext('({ Lifts, Path })'), n = Net.nodes.find((x) => x.base), box = new THREE.Box3(), tri = new THREE.Triangle(), hits = new Set();
  let plan = null;
  for (let a = 0; a < 6.28; a += 0.2) {
    const x = n.x + Math.cos(a) * 400, z = n.z + Math.sin(a) * 400, p = Terrain.inside(x, z) && Net.liftPlan('tbar', { x: n.x, z: n.z, node: n }, { x, z });
    if (p && p.ok && (!plan || p.vert > plan.vert)) plan = p;
  }
  const l = Net.buildLift(plan);
  // across, half the length, and height below the rope, as they are drawn
  const parts = [['arm', -0.45, -0.22, 0.06, -0.5, -0.2], ['arm', -0.55, -0.34, 0.06, -1, -0.5], ['arm', -0.45, 0.05, 0.06, -1.45, -1], ['spring box', -0.25, 0.25, 0.5, -2.45, -1.45], ['bar', -1.4, 1.4, 0.15, -3.85, -3.5]];
  for (const style of Object.keys(Lifts.stylesOf(l.T))) {
    Lifts.setStyle(l, style);
    for (const [end, node] of [['bot', l.a], ['top', l.b]]) {
      const tris = [], way = new Path(l.loops[end]), spots = [];
      const k = scaleOf(l);
      l.vis.updateMatrixWorld(true);
      l.vis.traverse((m) => {
        if (!m.isMesh || m.isInstancedMesh || m.material === Lifts.M.ropeMesh) return;
        const P = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry).attributes.position;
        for (let i = 0; i < P.count; i += 3) { const q = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, i + j).applyMatrix4(m.matrixWorld)); if (q.some((w) => Math.hypot(w.x - node.x, w.z - node.z) < 25 * k)) tris.push(q); }
      });
      // the big wheels too (they are drawn as copies of one shared shape; the arms do run round the upright sheaves' rims)
      for (const { key, mesh, items } of l.spin) if (key !== 'sheave' && key !== 'spoked' && key !== 'groove') for (const it of items) if (Math.hypot(inWorld(mesh, it.base).elements[12] - node.x, inWorld(mesh, it.base).elements[14] - node.z) < 25) {
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, P = g.attributes.position;
        for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, i + j).applyMatrix4(inWorld(mesh, it.base))));
      }
      assert.ok(tris.length > 100, `${style}: no station found`);
      const L = l.upPath.length;
      // (2.5 m behind the start stands the boarding gate, which riders push through)
      // (a queue that stands further out than the rope: from the gate they step across to it)
      const out = Math.abs(Lifts.way(l).x) - l.T.gauge * k, track = trackPoints(l.upPath, end === 'bot' ? -5 : L - 10, end === 'bot' ? 10 : L - 0.5);
      if (end === 'bot') track.forEach(({ p, t }, i) => { const v = new THREE.Vector3(-t.z, 0, t.x); p.addScaledVector(v, Math.sign((p.x - node.x) * v.x + (p.z - node.z) * v.z) * out * Math.min(1, Math.max(0, (5 - i * 0.5) / 2))); });
      assert.ok(Math.abs(out - (style === 'legs' ? 3 * k : 0)) < 1e-6, `${style}: the queue is ${out} m out`);
      if (riderBlocked(tris, track.filter((_, i) => end !== 'bot' || i !== 5))) hits.add(`${style}, ${end}: steel on the riders' track`);
      for (let d = 0; d < way.length; d += 0.4 * k) spots.push(way.at(d, {}));
      for (let d = 0; d < 12 * k; d += 0.4 * k) spots.push(l.downPath.at(end === 'top' ? d : l.downPath.length - d, {}));
      for (const p of spots) {
        const w = Math.atan2(p.dx, p.dz), c = Math.cos(w), s = Math.sin(w);
        for (const q of tris) {
          if (Math.hypot(q[0].x - p.x, q[0].z - p.z) > 25) continue;
          const [a, b, d] = q.map((o) => new THREE.Vector3((o.x - p.x) * c - (o.z - p.z) * s, o.y - p.y, (o.x - p.x) * s + (o.z - p.z) * c)); tri.set(a, b, d);
          for (const [what, x0, x1, half, y0, y1] of parts) { box.min.set(x0 * k, y0 * k, -half * k); box.max.set(x1 * k, y1 * k, half * k); if (box.intersectsTriangle(tri)) hits.add(`${style}, ${end}: ${what}`); }
        }
      }
    }
  }
  assert.deepEqual([...hits], []);
});

test('carriers slow down and go round inside the stations, keep apart and never jump, and riders sit on them', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9; Game.gale = () => 5; Game.time = 11 * 3600; Game.speed = 1 / 300; Game.skiers = [];
  const { Lifts, LIFT_TYPES, CS } = vm.runInThisContext('({ Lifts, LIFT_TYPES, CS })');
  const M = new THREE.Matrix4(), base = Net.nodes.find((n) => n.base), dt = 0.25;
  const at = (mesh, i) => { mesh.getMatrixAt(i, M); return [M.elements[12], M.elements[13], M.elements[14]]; };
  const all = (mesh) => Array.from({ length: mesh.count }, (_, i) => at(mesh, i));
  const near = (p, list) => Math.min(...list.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
  const line = (type, from, len, dir, spread) => {
    for (let k = 0; k < 40; k++) {
      const a = dir + (k % 2 ? 1 : -1) * (spread / 40) * k, to = { x: from.x + Math.cos(a) * len, z: from.z + Math.sin(a) * len };
      const plan = Terrain.inside(to.x, to.z) && Net.liftPlan(type, { x: from.x, z: from.z, node: from }, to);
      if (plan && plan.ok) return Net.buildLift(plan);
    }
    return null;
  };
  for (const type of ['chair1', 'chair2', 'chair3', 'chair4f', 'chair4', 'chair6', 'chair8', 'gondola6', 'gondola', 'gondola10', 'funitel', 'gondola2s', 'gondola3s', 'mid-station']) {
    for (const l of [...Net.lifts]) Net.remove(l);
    const mid = type === 'mid-station', T = LIFT_TYPES[mid ? 'chair4' : type], lifts = [line(mid ? 'chair4' : type, base, type === 'gondola3s' || type === 'gondola2s' ? 1300 : 700, 0, 6.2)];
    if (mid) lifts.push(line('chair4', lifts[0].b, 600, Math.atan2(lifts[0].dir.uz, lifts[0].dir.ux) + 0.3, 1.2));
    assert.ok(lifts.every(Boolean), type + ': no line found');
    if (mid) assert.equal(Lifts.partnerAbove(lifts[0]), lifts[1], 'the two sections share a mid-station');
    for (const l of lifts) { l.opt.open = true; l.fill = null; }
    const seat = () => { Game.time += dt; for (const l of lifts) { while (l.queue.length < 8) l.queue.push({ state: 'queue', skill: 1, happy: 80, done: 0, want: 5 }); Game.stepLift(l, dt); } };
    const v = Lifts.speed(lifts[0]), mesh = Game.carMeshes[T.model], box = Lifts.carBox(T.model), det = Lifts.detachable(T), counts = new Set();
    for (let k = 0; k < 400; k++) seat();
    let prev = null, slowest = 1e9;
    for (let k = 0; k < Lifts.interval(lifts[0]) / dt + 2; k++) {                // in one interval the carriers together cover the whole loop
      seat(); Game.render();
      const now = all(mesh); counts.add(now.length);
      if (prev) for (const p of now) {
        const d = near(p, prev); slowest = Math.min(slowest, d);
        assert.ok(d < v * dt * 1.2 + 0.1, `${type}: a carrier jumped ${d.toFixed(2)} m, the rope moved ${(v * dt).toFixed(2)}`);
      }
      if (k % 8 === 0) for (let i = 0; i < now.length; i++) for (let j = 0; j < i; j++) {
        const d = Math.hypot(now[i][0] - now[j][0], now[i][2] - now[j][2]);
        assert.ok(d > 2 * box.hd * Lifts.scale(T), `${type}: two carriers ${d.toFixed(1)} m apart, each ${(2 * box.hd * Lifts.scale(T)).toFixed(1)} long`);
      }
      if (!T.enclosed) for (const p of all(Game.people.sit)) assert.ok(near(p, now) < Math.hypot(3.4 * CS, box.hw) * Lifts.scale(T) + 1.5, `${type}: a rider sits ${near(p, now).toFixed(1)} m from the nearest chair`);
      prev = now;
    }
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${type}: carriers come and go: ${[...counts]}`);
    if (det) assert.ok(slowest < v * dt * 0.6, `${type}: no carrier slows down (${(slowest / dt).toFixed(1)} m/s)`);
    if (!T.enclosed) assert.ok(Game.people.sit.count > 10, `${type}: riders are drawn`);
  }
});

test('the tyres in a station turn just as fast as the carriers under them move', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9; Game.gale = () => 5;
  const { Lifts } = vm.runInThisContext('({ Lifts })'), n = Net.nodes.find((x) => x.base), M = new THREE.Matrix4(), B = new THREE.Matrix4();
  let l = null;
  for (let a = 0; a < 6.28 && !l; a += 0.1) {
    const to = { x: n.x + Math.cos(a) * 700, z: n.z + Math.sin(a) * 700 }, plan = Terrain.inside(to.x, to.z) && Net.liftPlan('chair6', { x: n.x, z: n.z, node: n }, to);
    if (plan && plan.ok) l = Net.buildLift(plan);
  }
  l.opt.open = true; l.fill = null;
  const k0 = scaleOf(l);
  const { items, mesh } = l.spin.find((x) => x.key === 'tyre'), top = items.map((it, i) => ({ it, i })).filter(({ it }) => it.way.top);
  const look = (dist) => {
    l.dist = dist; Lifts.turnWheels(l, dist);
    const at = []; Lifts.inside(Lifts.ways(l).top, (s) => at.push(s));
    return { at, turn: (k) => { mesh.getMatrixAt(k, M); M.premultiply(B.copy(items[k].base).invert()); return Math.atan2(M.elements[6], M.elements[5]); } };
  };
  for (const [speed, density] of [[1, 1], [1, 0.6], [0.6, 1], [0.6, 0.6]]) {
    l.opt.speed = speed; l.opt.density = density;
    let seen = 0;
    for (let k = 0; k < 40 / k0; k++) {                       // (a shorter station has fewer chairs in it at a time)
      const d = 5000 + k * 0.7, p = look(d), S = Lifts.ways(l).top.S, before = p.at.map((s) => top.reduce((m, t) => (Math.abs(t.it.end * k0 - Math.min(s, S - s)) < Math.abs(m.it.end * k0 - Math.min(s, S - s)) ? t : m))), t0 = before.map((t) => p.turn(t.i)), q = look(d + 0.05);
      if (q.at.length !== p.at.length) continue;                                  // one came in or went out
      p.at.forEach((s, j) => {
        if (Math.abs(before[j].it.end * k0 - Math.min(s, S - s)) > 0.25 * k0) return;       // only a chair right under a tyre
        const carrier = (q.at[j] - s) / 0.05, turned = t0[j] - q.turn(before[j].i), tyre = (Math.atan2(Math.sin(turned), Math.cos(turned)) * before[j].it.R * k0) / 0.05;
        assert.ok(Math.abs(carrier - tyre) < 0.06, `speed ${speed}, density ${density}: ${s.toFixed(1)} m in, a chair goes ${carrier.toFixed(2)} m per metre of rope, the tyre over it ${tyre.toFixed(2)}`); seen++;
      });
    }
    assert.ok(seen > 20);
  }
});
test("in the stations the rope drops away from the open grips: to a lower bullwheel, a funitel's into the floor, a 3S's and 2S's sideways", () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const { Lifts } = vm.runInThisContext('({ Lifts })');
  for (const type of ['chair4', 'chair6', 'chair8', 'gondola6', 'gondola', 'gondola10', 'funitel', 'gondola2s', 'gondola3s']) {
    boot(save); Game.money = 1e9;
    const n = Net.nodes.find((x) => x.base), D = type === 'gondola3s' || type === 'gondola2s' ? 1300 : 800;
    let l = null;
    for (let a = 0; a < 6.28 && !l; a += 0.1) {
      const to = { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D }, plan = Terrain.inside(to.x, to.z) && Net.liftPlan(type, { x: n.x, z: n.z, node: n }, to);
      if (plan && plan.ok) l = Net.buildLift(plan);
    }
    const T = l.T, drop = (r) => r[0].y - Math.min(...r.map((p) => p.y)), across = (p) => Math.abs((p.x - l.a.x) * l.dir.px + (p.z - l.a.z) * l.dir.pz);
    const want = T.model === 'funitel' ? Lifts.stationH(T) - Lifts.deckY(T) : T.saddles ? 0 : 2.1, ropes = Lifts.stationRopes(l, l.profileP);
    assert.equal(ropes.length, T.model === 'funitel' ? 8 : 2, `${type}: ropes in its two stations`);
    for (const r of ropes) assert.ok(Math.abs(drop(r) - want) < 1e-6, `${type}: its rope drops ${drop(r)} m, not ${want}`);
    if (T.model === 'funitel') continue;
    // seen from a carrier the rope slides from its grip to the bullwheel: nothing of the carrier may hang there
    const A = ropes[0][0], B = ropes[0][10], to = [across(A) - across(B), B.y - A.y], pos = Lifts.carrierGeometry(T.model).attributes.position, len = Math.hypot(...to);
    assert.ok(to[0] > 0.9, `${type}: the rope draws in beside the carriers`);
    if (T.saddles) continue;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), u = (x * to[0] + y * to[1]) / len;
      if (u > 0.16 && u < len) assert.ok(Math.abs(x * to[1] - y * to[0]) / len > 0.15, `${type}: a part at ${x.toFixed(2)}, ${y.toFixed(2)} is in the rope's way`);
    }
  }
});
const midOnSlope = (types) => {
  const { Lifts } = vm.runInThisContext('({ Lifts })');
  const save = sample().save; save.lifts = []; save.runs = [];
  let high = 0;
  for (const type of types) {
    boot(save); Game.money = 1e9;
    const base = Net.nodes.find((n) => n.base);
    for (let a = 0, n = 0; a < 6.28 && n < 5; a += 0.4) {
      const to = { x: base.x + Math.cos(a) * 1300, z: base.z + Math.sin(a) * 1300 }, plan = Terrain.inside(to.x, to.z) && Net.liftPlan(type, { x: base.x, z: base.z, node: base }, to);
      if (!plan || !plan.ok) continue;
      const l = Net.buildLift(plan), mid = Net.addMidStation(l, l.profileP.hl * 0.55);
      if (mid.ok) {
        n++; high = Math.max(high, Lifts.level(l, 'b') - l.b.y);
        assert.ok(Math.abs(Lifts.level(l, 'b') - Lifts.level(mid.upper, 'a')) < 0.01, `${type}: both sections meet at one height`);
        const hits = (x, near) => Lifts.inspect(x.T, x.profileP, x.a).samples.filter((h) => h.st === 'hit' && near(h.s)).length, wing = 100 * scaleOf(l);
        assert.equal(hits(l, (s) => s > l.profileP.hl - wing) + hits(mid.upper, (s) => s < wing), 0, `${type} at ${a.toFixed(1)}: carriers in the snow`);
        Net.remove(mid.upper);
      }
      Net.remove(l);
    }
  }
  assert.ok(high > 10, `one of them was on a slope: ${high}`);
};
test('a mid-station on a slope keeps chairs and gondolas out of the snow', () => midOnSlope(['gondola', 'chair6', 'gondola2s', 'gondola3s']));
test('a mid-station on a slope keeps funitel and tramway cabins out of the snow', () => midOnSlope(['funitel', 'tram', 'tramRound', 'tramGroup']));

test('pylons from older saves are fitted to the hall of a mid-station', () => {
  const { Lifts } = vm.runInThisContext('({ Lifts })');
  // the player's own pylons, one of them where the longer hall stands now
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const base = Net.nodes.find((n) => n.base), at = (a) => ({ x: base.x + Math.cos(a) * 1300, z: base.z + Math.sin(a) * 1300 });
  const plan = [...Array(63)].map((_, k) => at(k / 10)).filter((q) => Terrain.inside(q.x, q.z)).map((q) => Net.liftPlan('gondola', { x: base.x, z: base.z, node: base }, q)).find((q) => q.ok);
  const l = Net.buildLift(plan), up = Net.addMidStation(l, l.profileP.hl * 0.55).upper, hl = l.profileP.hl;
  l.customTowers = [...Lifts.autoTowers(l.T, l.a, Lifts.level(l, 'a'), l.b, Lifts.level(l, 'b'), Lifts.wings(l)).filter((t) => t.s < hl - 70), { s: hl - 52, h: 3 }];
  Net.rebuildLift(l);
  assert.ok(l.issues.length, 'the pylon beside the station is in the way');
  const old = copy(Game.serialize()); delete old.halls;
  for (const x of old.lifts) x.opt.open = true;
  boot(old);
  assert.deepEqual([...Game.fitted], [l.name]);
  assert.ok(Net.lifts.length === 2 && up && Net.lifts.every((x) => !x.issues.length && x.opt.open));

  // a section that is only planned leaves the finished lift its own top station, and shares it once it is built
  const [low, next] = Net.lifts, ways = () => Lifts.ways(low).list.length, both = ways();
  next.planned = true; Net.version++; Net.rebuildLift(next); Net.rebuildLift(low);
  assert.ok(Lifts.above(low) === null && Lifts.below(next) === low && Lifts.ways(low).top, 'its carriers turn at its own top station');
  assert.ok(Net.confirmPlan(next).ok && Lifts.above(low) === next && !low.issues.length && !next.issues.length);
  assert.equal(ways(), both);
});

test('huts and platforms go beside a piste, never on one', () => {
  boot(sample().save); Game.money = 1e9;
  let beside = 0;
  for (const r of Net.runs) if (!r.planned) for (let i = 5; i < r.dense.length - 5; i += 12) {
    const q = r.dense[i], p = r.dense[i + 1], L = Math.hypot(p.x - q.x, p.z - q.z), at = (d) => Net.foodPlan('hut', q.x - ((p.z - q.z) / L) * d, q.z + ((p.x - q.x) / L) * d);
    assert.ok(!at(0).ok, `${r.name}: a hut in the middle of the piste`);
    beside += at(65).ok;
  }
  assert.ok(beside > 10, 'there is room beside them');
});

test('T-bar hangers pass every pylon style without touching it, on both ropes, held from below or above', () => {
  // (the pylons' steelwork only: a mode is forced on the mid-line ones, and the rope's own sheaves are left out, as on a span as steep
  // as 45 degrees a spring box hanging plumb still passes through the one under it)
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
  const n = Net.nodes.find((x) => x.base), hits = new Set();
  let plan = null;
  for (let a = 0; a < 6.28; a += 0.2) { const p = Net.liftPlan('tbar', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 700, z: n.z + Math.sin(a) * 700 }); if (p.ok && (!plan || p.towers > plan.towers)) plan = p; }
  assert.ok(plan && plan.towers > 2, 'a T-bar with a few pylons');
  const l = Net.buildLift(plan); l.opt.open = true;
  const towers = l.profileP.prof.slice(1, -1).map(({ s, y }) => ({ s, h: (y - l.profileP.ground(s)) / scaleOf(l) }));
  assert.ok(l.T.pylons.length >= 4);
  const mid = (s) => s > 60 * scaleOf(l) && s < l.profileP.hl - 60 * scaleOf(l), { Lifts } = vm.runInThisContext('({ Lifts })'), model = Lifts.carModel;
  for (const bow of ['', 'B']) for (const style of l.T.pylons) for (const mode of bow ? ['auto', 'both'] : ['auto', 'support', 'hold', 'both']) {
    Lifts.carModel = (x) => model.call(Lifts, x) + bow;                      // (the capped clamps of a Baco curve)
    l.opt.pylon = style; l.customTowers = towers.map((w) => ({ ...w, mode: mid(w.s) ? mode : 'auto' })); Net.rebuildLift(l);
    const at = l.profileP.prof.slice(1, -1).filter(({ s }) => mode === 'auto' || mid(s)).map(({ s }) => ({ x: l.a.x + l.dir.ux * s, z: l.a.z + l.dir.uz * s }));
    for (const part of struck([l], (p) => at.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 8 * scaleOf(l)), 150, (x, i) => { x.dist = 1000 + i * 0.2; }, TBAR_LINES(), ['spoked', 'sheave', 'groove'])) hits.add(`${style}, ${mode}: ${part}`);
  }
  Lifts.carModel = model;
  assert.deepEqual([...hits], []);
});

test('Poma poles pass the pylons without touching them', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), ray = new THREE.Ray(), hit = new THREE.Vector3(), hits = new Set();
  for (const [type, own] of [['poma'], ['poma2'], ['poma', { wheels: 4 }], ['poma2', { wheels: 3, mode: 'hold' }]]) {      // (own: how the player set their wheels)
    let plan = null;
    for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.2) plan = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 500, z: n.z + Math.sin(a) * 500 });
    assert.ok(plan.ok, `no line for a ${type}`);
    const l = Net.buildLift(plan); if (own) Net.setTowers(l, Lifts.autoTowers(l.T, l.a, l.a.y, l.b, l.b.y).map((t) => ({ ...t, ...own })));
    l.vis.updateMatrixWorld(true);
    const posts = l.profileP.prof.slice(1, -1).map((p) => p.s), tris = [], k = scaleOf(l), meshes = [];
    const sOf = (v) => (v.x - l.a.x) * l.dir.ux + (v.z - l.a.z) * l.dir.uz;
    l.vis.traverse((m) => m.isMesh && meshes.push(m));
    for (const m of meshes) {
      if (m.isInstancedMesh || m.geometry.index) continue;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i += 3) {
        const tri = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, i + j).applyMatrix4(m.matrixWorld)), s = sOf(tri[0]);
        if (posts.some((p) => Math.abs(p - s) < 4 * k)) tris.push(tri);
      }
    }
    assert.ok(tris.length > 100);
    // the arm bows out to its own right-hand side past the wheels, then the pole hangs in line with the rope
    for (const [name, rope, turn, slant] of [['up', l.ropeUp, 1, 0.8], ['up 2', l.ropeUp2, 1, 0.8], ['down', l.downPath, -1, 0], ['down 2', l.downPath2, -1, 0]]) if (rope)
      for (const [out, down] of [[0.4, 0.6], [0.4, 1.1], [0.4, 1.6], [0, 2.2], [0, 2.7], [0, 3.2]]) {
        const at = (d) => { const p = rope.at(d, {}), b = down * slant * k; return new THREE.Vector3(p.x + l.dir.uz * out * k * turn - l.dir.ux * b, p.y - down * k, p.z - l.dir.ux * out * k * turn - l.dir.uz * b); };
        for (let d = 0; d + k < rope.length; d += k) {
          const p = at(d), s = sOf(p);
          if (!posts.some((x) => Math.abs(x - s) < 5 * k)) continue;
          const q = at(d + k), len = p.distanceTo(q);
          ray.set(p, q.sub(p).normalize());
          if (tris.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(p) <= len)) hits.add(`${type} ${name}: ${out} beside, ${down} below the rope`);
        }
      }
    Net.remove(l);
  }
  assert.deepEqual([...hits], []);
});

test('wheels per sheave: a surface lift gets as many as the player sets, and its rope runs over each of them', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts, POMA_WHEEL, clamp } = vm.runInThisContext('({ Lifts, POMA_WHEEL, clamp })'), n = Net.nodes.find((x) => x.base);
  for (const type of ['tbar', 'poma', 'poma2']) {
    let plan = null;
    for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.2) plan = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 500, z: n.z + Math.sin(a) * 500 });
    const l = Net.buildLift(plan), auto = Lifts.autoTowers(l.T, l.a, l.a.y, l.b, l.b.y), drawn = () => l.spin.reduce((a, m) => a + m.items.length, 0);
    for (const [wheels, mode] of [[4], [2, 'support'], [4, 'hold'], [4, 'both']]) {
      const name = `${type}, ${wheels} wheels, ${mode || 'auto'}`, set = (n) => Net.setTowers(l, auto.map((t) => ({ ...t, wheels: n, ...(mode && { mode }) })));
      set(2); const two = drawn(); set(wheels);      // (compared with two set: left to itself a pylon may take more)
      const P = l.profileP, at = P.prof.slice(1, -1); assert.ok(at.length > 2 && at.every((p, i) => Lifts.trainFor(P, i + 1).n === wheels), name);
      if (wheels === 4) assert.ok(drawn() >= two + at.length * 2, `${name}: more wheels are drawn`);
      if (!P.poma) continue;
      for (const ret of [false, true]) {
        const line = Lifts.pomaRopeLine(P, l.a, 0, ret).map((q) => [(q.x - l.a.x) * P.ux + (q.z - l.a.z) * P.uz, q.y]), side = ret && P.dual ? 'support' : undefined;
        for (const p of (ret ? P.dprof : P.prof).slice(1, -1)) {
          const W = Lifts.pomaWheels(p, side); assert.equal(W.length, wheels * (Lifts.pomaSet(p, side).mode === 'both' ? 2 : 1), name);
          for (const w of W) {
            const far = Math.min(...line.slice(1).map(([s, y], i) => { const [a, b] = line[i], L = (s - a) ** 2 + (y - b) ** 2 || 1, u = clamp(((w.s - a) * (s - a) + (w.y - b) * (y - b)) / L, 0, 1); return Math.hypot(a + (s - a) * u - w.s, b + (y - b) * u - w.y); }));
            assert.ok(Math.abs(far - POMA_WHEEL.R) < 0.08, `${name}: the rope passes a wheel's middle at ${far.toFixed(2)} m`);
          }
        }
      }
    }
    Net.remove(l);
  }
});

test('every type of every lift can be built, chosen for a whole line, saved and loaded', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  for (const [type, D] of [['tbar', 400], ['poma', 400], ['poma2', 400], ['chair4', 600], ['funitel', 1300], ['gondola2s', 1300], ['gondola3s', 1300], ['tram', 1300]]) {
    boot(copy(save));
    Game.money = 1e9; Game.time = 10 * 3600;
    const n = Net.nodes.find((x) => x.base);
    let plan = null;
    for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.1) plan = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D });
    assert.ok(plan.ok, `no line for a ${type}`);
    const l = Net.buildLift(plan), styles = Object.keys(Lifts.stylesOf(l.T));
    for (const f of Net.sites(l)) assert.equal(Terrain.treesNear([{ x: f.cx, z: f.cz }], Math.min(f.hl, f.hw)).length, 0, `trees inside a ${type} station`);
    assert.ok(styles.length >= 3, type);
    for (const style of styles) {
      Lifts.setStyle(l, style);
      assert.equal(Lifts.stationStyle(l), style);
      Game.stepLift(l, 1); Game.render();
      assert.ok(Game.carMeshes[Lifts.carModel(l)], `${type}/${style} has a carrier`);
    }
    boot(copy(Game.serialize()));
    assert.equal(Lifts.stationStyle(Net.lifts[0]), styles[styles.length - 1], `${type} after loading`);
    Net.lifts[0].opt.station = 'constructor';           // not a type: back to the default
    assert.ok(styles.includes(Lifts.stationStyle(Net.lifts[0])));
  }
});

test('a cable car cabin stops level with its platform, on lines with pylons and without', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), seen = new Set(), geo = Lifts.makeCarrierMeshes(new THREE.Scene());
  const kinds = [['tram', 0], ['tram', 1], ['tramSingle', 0]];                          // type, with pylons?
  for (let a = 0; a < 6.28 && seen.size < kinds.length; a += 0.1) for (const type of ['tram', 'tramSingle']) {
    const at = (d) => ({ x: n.x + Math.cos(a) * d, z: n.z + Math.sin(a) * d }), plan = Net.liftPlan(type, at(60), at(1200));
    if (!plan.ok) continue;
    const l = Net.buildLift(plan), P = l.profileP, y = Lifts.ropeLine(P, l.a, 1, 0).map((p) => [Math.hypot(p.x - l.a.x, p.z - l.a.z), p.y]);
    // the track rope is level as far as the dock reaches, at both ends
    const docks = [y.filter(([s]) => s < P.dock + 0.01), y.filter(([s]) => s > P.hl - P.dock - 0.01)];
    for (const dock of docks) assert.ok(dock.length > 1 && dock.every(([, h]) => Math.abs(h - dock[0][1]) < 1e-9));
    const g = geo[Lifts.carModel(l)].geometry;
    g.computeBoundingBox();
    const under = Lifts.tramFloor(l.T) - Lifts.stationH(l.T) - g.boundingBox.min.y;     // the frame below the cabin's floor
    assert.ok(under > 0 && under < 1.2, `${type}: ${under}`);
    seen.add(type + !!l.towers); Net.remove(l);
  }
  assert.deepEqual([...seen].sort(), kinds.map(([type, towers]) => type + !!towers).sort());
});

test('at a tramway mid-station each section has its own berth, level with the platform', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  for (const type of ['tram', 'tramRound', 'tramGroup']) {
    boot(save); Game.money = 1e9; Game.time = 10 * 3600;
    const n = Net.nodes.find((x) => x.base), at = (a) => ({ x: n.x + Math.cos(a) * 1300, z: n.z + Math.sin(a) * 1300 });
    const plan = [...Array(63)].map((_, k) => at(k / 10)).filter((q) => Terrain.inside(q.x, q.z)).map((q) => Net.liftPlan(type, { x: n.x, z: n.z, node: n }, q)).find((q) => q.ok);
    const low = Net.buildLift(plan), { node, upper } = Net.addMidStation(low, low.profileP.hl * 0.5), T = low.T, half = Lifts.tramHalf(T) * Lifts.scale(T), gauge = Lifts.gauge(T);
    assert.ok(Lifts.wings(low)[1] && Lifts.wings(upper)[0] && !low.issues.length && !upper.issues.length);
    for (const l of [low, upper]) {
      l.opt.open = true;
      const near = [[], []], level = Lifts.level(l, l === low ? 'b' : 'a') + Lifts.stationH(T) * Lifts.scale(T);
      for (let k = 0; k < 3000; k++) {
        Game.stepLift(l, 0.5); Game.render();
        for (const side of [0, 1]) near[side].push(l._cars.filter((c) => c.side === side).map((c) => [Math.hypot(c.x - node.x, c.z - node.z), c.y]));
      }
      for (const side of near) {
        const stop = side.reduce((a, q) => (Math.min(...q.map((c) => c[0])) < Math.min(...a.map((c) => c[0])) ? q : a));   // the cabins of one track, as near to the station as they come
        const mean = stop.reduce((a, c) => a + Math.sqrt(c[0] ** 2 - gauge ** 2), 0) / stop.length;
        assert.ok(Math.abs(mean - Lifts.tramBerth(T, true)) < 0.5 && mean - half > gauge, `${type}: stops ${mean} m from the node`);
        for (const c of stop) assert.ok(Math.abs(c[1] - level) < 0.05, `${type}: rope ${c[1] - level} m off at the platform`);
      }
    }
  }
});

test('guests queue up to the gates, clear of buildings and of each other, and nobody jumps', () => {
  boot(sample().save); Game.money = 1e9; Game.time = 11 * 3600; Game.speed = 1 / 30; Game.paused = false;
  const lifts = Net.lifts.filter((l) => !l.planned), guest = (l) => ({ state: 'queue', skill: 1, happy: 80, done: 0, want: 5, edge: l }), all = [];
  for (const l of lifts) { while (l.queue.length < 90) l.queue.push(guest(l)); all.push(...l.queue); }
  for (let k = 0; k < 30; k++) { Game.time += 1; Game.render(); }
  for (const l of lifts) {
    const e = Lifts.way(l), front = l.queue[0], x = l.a.x + l.dir.ux * e.z + l.dir.uz * e.x, z = l.a.z + l.dir.uz * e.z - l.dir.ux * e.x;
    assert.ok(Math.hypot(front.px - x, front.pz - z) < 2 + e.cols * 1.2, `${l.name}: the front row stands at the way in`);
    const others = Net.footprints([l]), inside = l.queue.filter((s) => Net.within(others, s.px, s.pz, -2)).length;
    assert.ok(inside < 5, `${l.name}: ${inside} of 90 in a building`);
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(Math.hypot(all[i].px - all[j].px, all[i].pz - all[j].pz) > 0.5 * Math.min(scaleOf(all[i].edge), scaleOf(all[j].edge)), `${all[i].edge.name}/${all[j].edge.name}: one guest in another`);
  // half a minute at real speed: they shuffle up, step onto the chairs and ride off, each a little further every frame
  const l = lifts.find((x) => x.type === 'chair2'), was = new Map(), dt = 1 / 60;
  l.opt.open = true;
  for (let k = 0; k < 1800; k++) {
    Game.time += dt; Game.stepLift(l, dt); Game.render();
    for (const s of all) if (s.edge === l) {
      const p = [s.px + (s.off ? s.off.x : 0), s.pz + (s.off ? s.off.z : 0)], q = was.get(s);
      if (q && k > 100) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8, 'nobody jumps');
      was.set(s, p);
    }
  }
  assert.ok(l.queue.length < 86 && l.queue.length > 70, 'and the line gets shorter');
});

test('guests go nowhere they cannot get home from', () => {
  boot(sample().save); Game.money = 1e9; Game.time = 11 * 3600;
  const runsFrom = (n) => Net.hubOf(n).flatMap((h) => h.runs.filter((r) => r.a === h));
  // Run 53 and the reds after it end where only blacks go on: intermediates keep off it, until those are made red
  const red = Net.runs.find((r) => r.name === 'Run 53'), blacks = Net.runs.filter((r) => r.diff === 2);
  assert.ok(red.diff === 1 && !Game.skis(red, red.a, 1) && Game.skis(red, red.a, 2));
  for (const r of blacks) r.diff = 1;
  Net.version++;
  assert.ok(Game.skis(red, red.a, 1));
  // a chairlift with only blacks down from its top: not even hungry beginners go up to the hut there
  const l = Net.lifts.find((x) => !x.T.enclosed && Game.rides(x, x.a, 0) && Net.hubOf(x.a).some((h) => h.base) && !Net.hubOf(x.b).some((h) => h.lifts.some((y) => y !== x)));
  for (const r of runsFrom(l.b)) r.diff = 2;
  l.b.food = { type: 'hut', name: 'Top hut' }; Net.version++;
  const hungry = (skill) => { const s = { skill, node: l.a, need: { kind: 'lunch', at: Game.time }, fav: l.b, done: 1, want: 5, happy: 80, trips: [], meals: [], seen: new Set(), state: 'atNode', wig: 0, pace: 1 }; Game.decide(s); return s; };
  for (let k = 0; k < 40; k++) assert.notEqual(hungry(0).edge, l);
  assert.equal(hungry(2).edge, l, 'an expert does');
  for (const r of runsFrom(l.b)) r.planned = true;
  Net.version++;
  assert.ok(Game.rides(l, l.a, 0), 'where nobody gets home the pistes are not finished: they go, and the game says who gets stuck');
});

test('a rotating cable car turns its cabins right round once a trip, under a hanger that does not turn', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9; Game.time = 10 * 3600;
  const n = Net.nodes.find((x) => x.base), at = (a) => ({ x: n.x + Math.cos(a) * 1300, z: n.z + Math.sin(a) * 1300 });
  const l = Net.buildLift([...Array(63)].map((_, k) => at(k / 10)).filter((q) => Terrain.inside(q.x, q.z)).map((q) => Net.liftPlan('tramRound', { x: n.x, z: n.z, node: n }, q)).find((q) => q.ok));
  assert.equal(Lifts.carModel(l), 'tramR');
  l.opt.open = true;
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), yaws = [], turned = [];
  const yaw = (mesh, i) => { mesh.getMatrixAt(i, M); M.decompose(p, q, s); return new THREE.Euler().setFromQuaternion(q, 'YXZ').y; };
  for (let k = 0; k < 1200; k++) {
    Game.stepLift(l, 0.5); Game.render();
    const hang = Game.carMeshes.tramR, cab = Game.carMeshes.tramRCabin;
    assert.equal(cab.count, 2, 'two cabins under two hangers'); assert.equal(hang.count, 2);
    yaws.push(yaw(hang, 0));
    turned.push(Math.atan2(Math.sin(yaw(cab, 0) - yaw(hang, 0)), Math.cos(yaw(cab, 0) - yaw(hang, 0))));
  }
  assert.ok(Math.max(...yaws) - Math.min(...yaws) < 0.2, 'the hanger keeps its heading');
  assert.ok(turned.some((a) => Math.abs(a) > 3), 'half way up the cabin faces back');
  assert.ok(turned.some((a) => Math.abs(a) < 1e-3), 'at the stations it is square again');
});

test('a single-cabin tramway has one cabin on one track and no pylons: up with one queue, down with the other', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9; Game.time = 10 * 3600;
  const n = Net.nodes.find((x) => x.base), at = (a, d) => ({ x: n.x + Math.cos(a) * d, z: n.z + Math.sin(a) * d }), plans = [];
  for (let a = 0; a < 6.28; a += 0.1) plans.push(Net.liftPlan('tramSingle', at(a, 60), at(a, 1200)));
  assert.ok(plans.some((p) => /no pylons/.test(p.msg)), 'refused where the cabin would hit the ground');
  const l = Net.buildLift(plans.find((p) => p.ok)), guest = () => ({ state: 'queue', skill: 1, happy: 80, done: 0, want: 5 });
  assert.equal(l.towers, 0); assert.ok(!Lifts.canHaveStations(l.T));
  l.opt.open = true;
  Game.stepLift(l, 0.1);
  const len = l.upPath.length, full = [];
  for (let k = 0, trips = 0; k < 4000 && full.length < 4; k++) {
    while (l.queue.length < 30) l.queue.push(guest());
    while (l.downQueue.length < 30) l.downQueue.push(guest());
    Game.stepLift(l, 0.5); Game.render();
    assert.equal(l._cars.length, 1);
    if (l.trips > trips) { trips = l.trips; full.push([l.carriers.length, l.downCarriers.length, Math.round(l._cars[0].d / len)]); }
    for (const c of l.carriers) assert.ok(Math.abs(c.d - l._cars[0].d) < 60, 'those riding up are in the cabin');
    for (const c of l.downCarriers) assert.ok(Math.abs(len - c.d - l._cars[0].d) < 60, 'and those riding down');
  }
  assert.deepEqual(full, [[1, 0, 0], [0, 1, 1], [1, 0, 0], [0, 1, 1]]);
  assert.ok(Math.abs(Lifts.capacity(l) - (15 * 3600) / (2 * Lifts.tripTime(l))) < 1e-6);
});

test('the real tramway from Skalnaté pleso up Lomnický štít can be built on its own map', () => {
  vm.runInThisContext(read('data/lomnica.js'), { filename: 'data/lomnica.js' });
  const map = window.SKI_MAPS.lomnica, open = () => { const scene = new THREE.Scene(); Terrain.load(map); scene.add(Terrain.buildMesh(), Terrain.buildTrees()); Labels.items.clear(); Labels.init(el()); Game.init(map, scene); };
  open(); Game.money = 1e9;
  const plan = Net.liftPlan('tramSingle', { x: 4613, z: 2546 }, { x: 3100, z: 1890 });
  assert.ok(plan.ok, plan.msg);
  const l = Net.buildLift(plan), up = Lifts.level(l, 'b') - l.b.y;
  assert.ok(!l.issues.length && up > 0 && up <= 40, 'its top station stands high enough to clear the ridge');
  const saved = copy(Game.serialize());
  open(); Game.restore(saved);
  assert.ok(Net.lifts.length === 1 && !Net.lifts[0].issues.length && Lifts.level(Net.lifts[0], 'b') - Net.lifts[0].b.y === up);
});

test('a modern Poma has platters all round the rope and never runs out of them', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save);
  Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5;
  const n = Net.nodes.find((x) => x.base);
  let plan = null;
  for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.1) plan = Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 400, z: n.z + Math.sin(a) * 400 });
  const l = Net.buildLift(plan); l.opt.open = true;
  assert.equal(Lifts.pomaReturning(l).length, 0);       // nobody riding: all in the magazine
  Lifts.setStyle(l, 'modern');
  const sp = Lifts.speed(l) * Lifts.interval(l);
  assert.ok(Math.abs(Lifts.pomaReturning(l).length - l.downPath.length / sp) < 8);
  for (let i = 0; i < 300; i++) { while (l.queue.length < 3) l.queue.push({ state: 'queue', skill: 1, happy: 80 }); Game.stepLift(l, 1); }
  assert.ok(l.ridesToday >= Math.floor((300 * Lifts.speed(l)) / sp) - 1, `${l.ridesToday} rides`);
});

// which parts of a Poma's platters run through the lifts' steelwork where near(point) says to look, over n pictures; move(lift, k): the next one
// a T-bar's arm (bulging away from the big wheels' middles), spring box, pole and T; drawn 2.5 times life size, in metres here (a rod's length is in its matrix)
const TBAR_LINES = () => {
  const { tbar, tbarO, surfRod, surfRodO, tbarEnd } = Game.carMeshes, lines = [[tbarEnd, 'T', -1.38, 0, 1.38, 0]];
  for (const im of [tbar, tbarO]) lines.push([im, 'clamp', 0, 0, 0, 0.035], [im, 'arm', -0.36, -0.4, -0.5, -0.68], [im, 'arm', -0.5, -0.68, -0.54, -1.2], [im, 'arm', -0.54, -1.2, -0.15, -1.5], [im, 'arm', -0.15, -1.5, 0, -1.6], [im, 'spring box', 0, -1.45, 0, -2.45], [im, 'spring box', -0.22, -1.95, 0.22, -1.95]);
  const { tbarB, tbarOB } = Game.carMeshes;      // a Baco curve's: the same arm (their cap, like the clamp, rolls under the small sheaves)
  for (const im of [tbarB, tbarOB]) lines.push([im, 'arm', -0.36, -0.4, -0.5, -0.68], [im, 'arm', -0.5, -0.68, -0.54, -1.2], [im, 'arm', -0.54, -1.2, -0.15, -1.5], [im, 'arm', -0.15, -1.5, 0, -1.6], [im, 'spring box', 0, -1.45, 0, -2.45]);
  for (const im of [surfRod, surfRodO]) lines.push([im, 'rod', 0, 0, 0, -2.5]);
  return lines;
};
const POMA_LINES = () => { const { poma, pomaEnd } = Game.carMeshes; return [[poma, 'arm', 0.4, -0.4, 0.4, -1.7], [poma, 'elbow', 0.4, -1.7, 0, -2.15], [poma, 'pole', 0, -2.15, 0, -POMA_PERCH + 0.2], [pomaEnd, 'platter', 0, 0.2, 0, -0.6]]; };
// a mesh's triangles near enough, and those of the lifts' fixed steelwork (not the ropes and tyres)
function trisOf(tris, near, g, W) {
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i += 3) {
    const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, i + k).applyMatrix4(W));
    if (near(t[0])) tris.push(t);
  }
  return tris;
}
// the probes below are written in the units lifts are drawn in (2.5 to the metre); k: metres per unit for this lift
const scaleOf = (l) => vm.runInThisContext('Lifts').scale(l.T);
const inWorld = (mesh, base) => mesh.matrixWorld.clone().multiply(base);                 // where a copy of a shared wheel stands
// the pins of a Baco curve's wheel move: the hangers against them as they stand in each picture, and some do lift
function pinned(lifts, near, n, move, lines) {
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), M = new THREE.Matrix4(), hits = new Set();
  const pins = lifts.flatMap((l) => l.spin.filter((s) => s.key === 'pin'));
  if (!pins.length) return ['no pins'];
  let lifted = 0, down = 0;
  for (let i = 0; i < n; i++) {
    for (const l of lifts) move(l, i);
    Game.render();
    const tris = [];
    for (const { mesh, items } of pins) items.forEach((it, k) => {
      mesh.getMatrixAt(k, M);
      const y = new THREE.Vector3().setFromMatrixColumn(M, 0).y - new THREE.Vector3().setFromMatrixColumn(it.base, 0).y;
      if (Math.abs(y) > 0.5) lifted++; else down++;
      mesh.updateMatrixWorld(true); trisOf(tris, near, mesh.geometry, mesh.matrixWorld.clone().multiply(M));
    });
    for (const [im, part, x, y0, x1, y1] of lines) for (let k = 0; k < im.count; k++) {
      im.getMatrixAt(k, M);
      const p = new THREE.Vector3(x, y0, 0).applyMatrix4(M), q = new THREE.Vector3(x1, y1, 0).applyMatrix4(M);
      if (!near(p)) continue;
      const len = p.distanceTo(q); ray.set(p, q.sub(p).normalize());
      if (!hits.has(`${part} in a pin`) && tris.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(p) <= len)) hits.add(`${part} in a pin`);
    }
  }
  if (!lifted || !down) hits.add(`pins never move (${lifted} up, ${down} down)`);
  return [...hits];
}
const bendRopeOf = (l, at, off, ret, e) => { const Lifts = vm.runInThisContext('Lifts'); return Lifts.inUnits(l.T, () => Lifts.bendRope(l.profileP.unit || l.profileP, at, off, ret, e)); };
function steelOf(lifts, near) {
  const tris = [];
  for (const l of lifts) {
    l.vis.updateMatrixWorld(true);
    l.vis.traverse((m) => {
      if (m.isMesh && !m.isInstancedMesh && !m.geometry.index && ![Lifts.M.ropeMesh, Lifts.M.rubber].includes(m.material)) trisOf(tris, near, m.geometry, m.matrixWorld);
    });
  }
  return tris;
}
const dense = (pts) => pts.flatMap((p, i) => { const b = i && pts[i - 1], n = b ? Math.ceil(p.distanceTo(b) / 0.3) || 1 : 1; return b ? Array.from({ length: n }, (_, k) => b.clone().lerp(p, (k + 1) / n)) : [p]; });
// at a T-bar bend each wheel turns the way its rope runs (else it goes into hits), and no steelwork stands in a big wheel's rim or spokes
function bendWheels(low, high, what, hits) {
  const { Lifts } = vm.runInThisContext('({ Lifts })'), bow = !!low.profileP.bendB?.bar.pins, split = !!low.profileP.bendB?.bar.split;
  assert.equal(Lifts.carModel(low).endsWith('B'), bow, `${what}: the capped clamps go with the pinned wheel`); assert.equal(Lifts.carModel(high), Lifts.carModel(low));
  // [along the axle, radius] of a big wheel's flanges and rim (its axle is x, its radius 1)
  const RIM = { eight: [[-0.064, 1.04], [0, 0.986], [0.064, 1.04]], wide: [[-0.028, 0.99], [0, 0.985], [0.03, 1.02]], yellow8: [[-0.064, 1.04], [0, 1], [0.064, 1.04]], stud: [[-0.028, 0.99], [0, 0.985], [0.053, 1.075]] };
  const at = low.b, near = (p, d) => Math.hypot(p.x - at.x, p.z - at.z) < d * scaleOf(low), V = (p) => new THREE.Vector3(p.x, p.y, p.z);
  const along = [[low.ropeUp, high.ropeUp], ...(split ? [] : [[high.downPath, low.downPath]])].flatMap(([A, B]) => { const pts = dense([...A.pts, ...B.pts].map(V)); return pts.slice(1).map((p, i) => ({ p, t: p.clone().sub(pts[i]).normalize() })).filter((q) => near(q.p, 32)); });
  const steel = steelOf([low, high], (p) => near(p, 40)), ray = new THREE.Ray(), hit = new THREE.Vector3(), c = new THREE.Vector3(), a = new THREE.Vector3();
  let wheels = 0, big = 0;
  for (const l of [low, high]) for (const { key, mesh, items } of l.spin) for (const it of items) {
    const W = inWorld(mesh, it.base), k = scaleOf(l), R = it.R * k;
    c.setFromMatrixPosition(W); a.setFromMatrixColumn(W, 0).normalize();
    if (!['yellow8', 'eight', 'wide', 'stud', 'disc', 'sheave', 'groove'].includes(key) || !near(c, 32)) continue;
    let best = null;
    for (const q of along) { const d = q.p.clone().sub(c), h = d.dot(a), off = Math.hypot(h, d.addScaledVector(a, -h).length() - R); if (!best || off < best.off) best = { off, d: d.clone(), t: q.t }; }
    if (best.off > 0.4 * k) continue;                                                // (no rope on it)
    wheels++; if (it.sign * a.clone().cross(best.d).dot(best.t) <= 0) hits.add(`${what}: a ${key} wheel turns backwards`);
    if (!RIM[key]) continue;
    big++;
    const skew = Math.asin(Math.min(1, Math.abs(best.t.dot(a)))) * 57.3; if (skew > 2) hits.add(`${what}: a rope meets a ${key} wheel ${skew.toFixed(0)} degrees out of its plane`);
    const P = (x, r, f) => new THREE.Vector3(x, r * Math.cos(f), r * Math.sin(f)).applyMatrix4(W), lines = [];
    for (let k = 0; k < 64; k++) for (const [x, r] of RIM[key]) lines.push([P(x, r, (k * Math.PI) / 32), P(x, r, ((k + 1) * Math.PI) / 32)]);
    for (let k = 0; k < 36; k++) lines.push([P(0, 0.12, (k * Math.PI) / 18), P(0, 1, (k * Math.PI) / 18)]);
    const close = steel.filter((t) => t[0].distanceTo(c) < R * 1.2 + t[0].distanceTo(t[1]) + t[0].distanceTo(t[2]));
    for (const [from, to] of lines) {
      const len = from.distanceTo(to); ray.set(from, to.clone().sub(from).normalize());
      if (close.some(([x, y, z]) => ray.intersectTriangle(x, y, z, false, hit) && hit.distanceTo(from) <= len)) { hits.add(`${what}: steelwork in a big wheel`); break; }
    }
  }
  assert.equal(big, split ? 1 : low.profileP.bendB.bar.maxBend ? 0 : bow ? 2 : 3, `${what}: every big wheel with a rope on it`); assert.ok(wheels > (split ? 4 : bow ? 8 : 10), `${what}: ${wheels} wheels checked`);
}
// the room riders take on their track: across it and up it, every half metre along the points; true where steel stands in it
// which of these triangles the line from a to b can touch: those listed in the 2 m squares of the map its box covers
const GRIDS = new WeakMap();
function closeTo(tris, a, b) {
  let G = GRIDS.get(tris);
  const cells = (ps, on) => { const [x0, x1, z0, z1] = [Math.min(...ps.map((p) => p.x)), Math.max(...ps.map((p) => p.x)), Math.min(...ps.map((p) => p.z)), Math.max(...ps.map((p) => p.z))].map((v) => Math.floor(v / 2)); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) on(`${i},${j}`); };
  if (!G) { G = new Map(); for (const t of tris) cells(t, (k) => { if (G.has(k)) G.get(k).push(t); else G.set(k, [t]); }); GRIDS.set(tris, G); }
  const out = []; cells([a, b], (k) => { for (const t of G.get(k) || []) out.push(t); });
  return out;
}
function riderBlocked(tris, pts) {
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const cast = (a, b) => { const len = a.distanceTo(b); ray.set(a, b.clone().sub(a).normalize()); return closeTo(tris, a, b).some(([x, y, z]) => ray.intersectTriangle(x, y, z, false, hit) && hit.distanceTo(a) <= len); };
  return pts.some(({ p, t }) => {
    const n = V(-t.z, 0, t.x).normalize(), at = (u, h) => { const q = p.clone().addScaledVector(n, u); q.y = Terrain.height(q.x, q.z) + h; return q; };
    return [0.4, 1, 1.7].some((h) => cast(at(-0.55, h), at(0.55, h))) || [-0.55, 0, 0.55].some((u) => cast(at(u, 0.3), at(u, 1.8)));
  });
}
// points every half metre along a track, with its heading, within `from` to `to` metres of its start (negative: behind it)
function trackPoints(path, from, to) {
  const V = (p) => new THREE.Vector3(p.x, p.y, p.z), out = [];
  for (let d = from; d <= to; d += 0.5) {
    const a = V(path.at(Math.max(0, d), {})), t = V(path.at(Math.max(0, d) + 0.5, {})).sub(a).setY(0).normalize();
    out.push({ p: a.addScaledVector(t, Math.min(0, d)), t });
  }
  return out;
}
function struck(lifts, near, n, move, lines = POMA_LINES(), skip = []) {
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), M = new THREE.Matrix4(), tris = steelOf(lifts, near).filter((t) => !skip.includes('mat') || t.some((v) => v.y - Terrain.height(v.x, v.z) > 0.8 * scaleOf(lifts[0]))), bare = tris.slice(), hits = new Set();     // (bare: no wheels; a clamp rides through a sheave's groove. skip 'mat': what lies on the snow, where a bar may brush it on a hillside)
  // (the arms do run round the upright wheels' rims)
  for (const l of lifts) for (const { key, mesh, items } of l.spin) if (l.T.model === 'tbar' ? key !== 'bull' && key !== 'pin' && !skip.includes(key) : ['flat', 'disc', 'eight'].includes(key)) for (const it of items) trisOf(tris, near, mesh.geometry, inWorld(mesh, it.base));
  assert.ok(tris.length > 1000);
  let passed = 0;
  for (let i = 0; i < n; i++) {
    for (const l of lifts) move(l, i);
    Game.render();
    for (const [im, part, x, y0, x1, y1] of lines) for (let k = 0; k < im.count; k++) {
      im.getMatrixAt(k, M);
      const p = new THREE.Vector3(x, y0, 0).applyMatrix4(M), q = new THREE.Vector3(x1, y1, 0).applyMatrix4(M);
      if (!near(p)) continue;
      passed++;
      const len = p.distanceTo(q), by = hits.has(part) ? [] : closeTo(part === 'clamp' ? bare : tris, p, q); ray.set(p, q.sub(p).normalize());
      if (by.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(p) <= len)) hits.add(part);
    }
  }
  assert.ok(passed > 40, `${passed} platters passed`);
  return hits;
}

test('a Poma drive station: the ropes run through without a kink, no platter touches it, and the magazine holds those not in use', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const sides = new Set();
  for (const [type, style, a, D] of [['poma', 'tatra', 6.2, 400], ['poma', 'steep', 2.6, 300], ['poma2', 'tatra', 4.2, 400], ['poma2', 'steep', 1.05, 500]]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    const what = `${type} ${style}`, n = Net.nodes.find((x) => x.base), l = Net.buildLift(Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D }));
    Lifts.setStyle(l, style); l.opt.open = true;
    const P = l.profileP, near = (p, d) => Math.hypot(p.x - l.a.x, p.z - l.a.z) < d * scaleOf(l), V = (p) => new THREE.Vector3(p.x, p.y, p.z);
    sides.add(Lifts.pomaMouth(P, true).side);
    for (const pts of [l.ropeUp.pts, l.downPath.pts].map((r) => r.map(V).filter((p) => near(p, 25)))) {
      const d = pts.slice(1).map((p, i) => p.clone().sub(pts[i])).filter((v) => v.length() > 0.02 * scaleOf(l));
      assert.ok(Math.max(...d.map((v, i) => (i ? v.angleTo(d[i - 1]) : 0))) < 0.12, `${what}: a kink in the rope`);
    }
    const stored = () => { Game.render(); const M = new THREE.Matrix4(); let k = 0; for (let i = 0; i < Game.carMeshes.poma.count; i++) { Game.carMeshes.poma.getMatrixAt(i, M); const p = new THREE.Vector3().setFromMatrixPosition(M); if (l.stock.some((s) => p.distanceTo(V(s)) < 0.01)) k++; } return k; };
    assert.equal(stored(), l.stock.length, `${what}: full before the first rider`);
    l.mag = 3; assert.equal(stored(), 17, `${what}: 3 and the spare ones`);
    const loop = Lifts.pomaLoop(l); l.dist = 1e5; l.fleet = 9999; l.launch = []; l.carriers = [];      // platters everywhere, with riders and on the way back
    for (let q = 0; q < loop.up + loop.down + 2 * loop.turn; q += 1.7 * scaleOf(l)) l.launch.push(l.dist - q);
    for (let d = 0; d < l.upPath.length; d += 1.9 * scaleOf(l)) l.carriers.push({ d, riders: l.T.dual ? [{ skill: 1 }, { skill: 1 }] : [{ skill: 1 }] });
    assert.deepEqual([...struck([l], (p) => near(p, 20), 4, (x) => { x.dist += 0.43 * scaleOf(x); for (const c of x.carriers) c.d = Math.min(x.upPath.length, c.d + 0.43 * scaleOf(x)); })], [], what);
  }
  assert.equal(sides.size, 2, 'the return rope held down at some, carried at others');
});

test('platters pass every type of Poma curve pylon without touching it, whichever way it turns', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const hits = new Set(), kinds = Object.keys(BENDS);
  // (0.785 rad = 45°: the sharpest a Poma may turn)
  for (const [turn, steeper] of [[0.5, true], [-0.5, true], [0.5, false], [-0.5, false], [0.785, false], [-0.785, false]]) {      // where it gets steeper the small wheels hold the rope down, else they carry it
    boot(copy(save));
    Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    const n = Net.nodes.find((x) => x.base);
    let low = null, high = null;
    for (let a = 0; a < 6.28 && !high; a += 0.1) {
      const to = (p, b) => ({ x: p.x + Math.cos(b) * 250, z: p.z + Math.sin(b) * 250 });
      const p = Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, to(n, a));
      if (!p.ok) continue;
      low = Net.buildLift(p); Lifts.setBend(low, 'gate');
      const q = Net.liftPlan('poma', { x: low.b.x, z: low.b.z, node: low.b }, to(low.b, Math.atan2(low.dir.uz, low.dir.ux) + turn));
      if (q.ok && q.joinWith) high = Net.buildLift(q);
      if (!high || bendRopeOf(high, high.a, high.T.gauge, false, 1).hold !== steeper) { Net.remove(low); high = null; }
    }
    assert.ok(high && Net.lineOf(low).length === 2, 'a bent line');
    assert.equal(Lifts.bendStyle(high), 'gate');         // a new section looks like the rest of its line
    Lifts.setStyle(low, 'modern');                       // platters all the way round
    const at = low.b, near = (p, d) => Math.hypot(p.x - at.x, p.z - at.z) < d * scaleOf(low), V = (p) => new THREE.Vector3(p.x, p.y, p.z);
    // each rope goes on from section to section round the wheels, without a gap or a kink
    for (const [A, B] of [[low.ropeUp, high.ropeUp], [high.downPath, low.downPath]]) {
      const p = [...A.pts, ...B.pts].map(V), u = A.pts.length, d = [];
      assert.ok(p[u - 1].distanceTo(p[u]) < 0.01, 'the ropes meet');
      p.splice(u, 1);
      for (let i = 1; i < p.length; i++) if (near(p[i], 9) && p[i].distanceTo(p[i - 1]) > 0.02 * scaleOf(low)) d.push(p[i].clone().sub(p[i - 1]));
      for (let i = 1; i < d.length; i++) assert.ok(d[i].angleTo(d[i - 1]) < 0.2, `a kink of ${d[i].angleTo(d[i - 1])}`);
    }
    for (const kind of kinds) {
      Lifts.setBend(low, kind);
      for (const l of [low, high]) l.opt.open = true;
      for (const part of struck([low, high], (p) => near(p, 14), Math.ceil(40 / scaleOf(low)), (l, i) => { l.dist = 1000 + i * 0.3 * scaleOf(low); })) hits.add(`${kind}, turn ${turn}, ${steeper ? 'steeper' : 'flatter'}: ${part}`);
    }
    boot(copy(Game.serialize()));
    assert.deepEqual(Net.lifts.map((l) => Lifts.bendStyle(l)), [kinds.at(-1), kinds.at(-1)], 'after loading');
    Net.lifts[0].opt.bend = 'constructor';               // not a type: back to the default
    assert.equal(Lifts.bendStyle(Net.lifts[0]), kinds[0]);
  }
  assert.deepEqual([...hits], []);
});

// two sections of a bent T-bar from the lodge, turned by turn (radians); fits: whether this place will do
function bentBar(turn, fits = () => true) {
  const n = Net.nodes.find((x) => x.base), P = (m) => ({ x: m.x, z: m.z, node: m }), to = (p, b, D) => ({ x: p.x + Math.cos(b) * D, z: p.z + Math.sin(b) * D });
  for (const D of [250, 180, 320, 420, 500]) for (let a = 0; a < 6.28; a += 0.1) {
    const p = Net.liftPlan('tbar', P(n), to(n, a, D)); if (!p.ok) continue;
    const low = Net.buildLift(p), q = Net.liftPlan('tbar', P(low.b), to(low.b, a + turn, D)), high = q.ok && q.joinWith ? Net.buildLift(q) : null;
    if (high && fits(low, high)) return [low, high];
    if (high) Net.remove(high); Net.remove(low);
  }
  assert.fail(`no place for a T-bar that turns ${turn}`);
}

test('a T-bar bending right with normal clamps swaps its cables, and can then bend only that way', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const side = (l) => { const p = l.upPath.pts[2], d = (p.x - l.a.x) * -(l.b.z - l.a.z) + (p.z - l.a.z) * (l.b.x - l.a.x); return d > 0 ? 'right' : 'left'; };       // the riders' track, seen uphill
  for (const [turn, want] of [[0.3, 'left'], [-0.3, 'right']]) {
    boot(copy(save)); Game.money = 1e9;
    const [low, high] = bentBar(turn), name = `turn ${turn}`;
    assert.deepEqual([side(low), side(high)], [want, want], `${name}: riders`);
    // a third section bending the other way is refused
    const far = (b) => ({ x: high.b.x + Math.cos(b) * 250, z: high.b.z + Math.sin(b) * 250 }), way = Math.atan2(high.b.z - high.a.z, high.b.x - high.a.x);
    assert.equal(Net.liftPlan('tbar', { x: high.b.x, z: high.b.z, node: high.b }, far(way - Math.sign(turn) * 0.3), true).msg, Lifts.ONE_WAY, name);
    // the pinned wheel bends both ways, so nothing is swapped
    Lifts.setBend(low, 'bowPortal'); assert.deepEqual([side(low), side(high)], ['right', 'right'], `${name}: pinned wheel`);
    Lifts.setBend(low, 'whirl'); assert.deepEqual([side(low), side(high)], [want, want], `${name}: back`);
    boot(copy(Game.serialize()));
    assert.deepEqual(Net.lifts.map(side), [want, want], `${name}: after loading`);
  }
});

test('a planned right bend leaves a running T-bar alone, a moved line can\'t bend both ways, and a saved one that does still loads', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const side = (l) => (l.profileP.swap ? 'left' : 'right');
  boot(copy(save)); Game.money = 1e9;
  const [first, second] = bentBar(0.3), at = { x: second.a.x, z: second.a.z }, far = { x: second.b.x, z: second.b.z };
  Net.remove(second);                                                              // (the whole lift goes)
  const base = Net.nodes.find((x) => x.base), low = Net.buildLift(Net.liftPlan('tbar', { x: base.x, z: base.z, node: base }, at));
  assert.equal(side(low), 'right', 'straight');
  const plan = Net.liftPlan('tbar', { ...at, node: low.b }, far);
  assert.ok(plan.rough.includes(Lifts.swapNote(true)), plan.rough);
  plan.planned = true;
  const next = Net.buildLift(plan);
  assert.deepEqual([side(low), side(next)], ['right', 'right'], 'only planned');
  Net.confirmPlan(next);
  assert.deepEqual([side(low), side(next)], ['left', 'left'], 'built');
  // moving the line: a second bend the other way is refused
  const way = Math.atan2(next.b.z - next.a.z, next.b.x - next.a.x), on = { x: next.b.x + Math.cos(way - 0.3) * 200, z: next.b.z + Math.sin(way - 0.3) * 200 };
  const [p0, p1, p2] = Net.linePoints(low), draft = Net.linePlan(low, [p0, p1, { x: p2.x, z: p2.z }, { ...p2, ...on }]);      // the top goes on, a new bend stays
  assert.ok(draft.bad.some((b) => b.msg === Lifts.ONE_WAY), draft.msg);
  // one built with a Baco curve, then saved with a whirl
  Lifts.setBend(low, 'bowPortal');
  const third = Net.liftPlan('tbar', { x: next.b.x, z: next.b.z, node: next.b }, on, true);
  assert.ok(third.ok, third.msg);
  Net.buildLift(third, true);
  const d = copy(Game.serialize()); for (const l of d.lifts) l.opt.bend = 'whirl';
  boot(d);
  assert.equal(Net.lifts.length, 3);
  assert.ok(Net.lifts.every((l) => !l.profileP.swap && l.issues.some((m) => m.startsWith('It bends both ways'))), JSON.stringify(Net.lifts.map((l) => l.issues)));
});

test('T-bars pass every type of T-bar curve pylon without touching it, and both ropes run round it without a kink', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const { BAR_BENDS } = vm.runInThisContext('({ BAR_BENDS })'), kinds = Object.keys(BAR_BENDS), hits = new Set();
  for (const [turn, steeper] of [[0.5, true], [-0.5, true], [0.5, false], [-0.5, false], [0.12, true], [0.25, true], [-0.25, false]]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    const [low, high] = bentBar(turn, (l, h) => { const { t } = bendRopeOf(h, h.a, h.T.gauge, false, 1); return t && (t.mode === 'hold') === steeper && ![l, h].some((x) => x.issues.some((m) => /^Too steep/.test(m))); });       // steeper above the bend: held down (and no steeper than a T-bar may run)
    assert.equal(Net.lineOf(low).length, 2); const at = low.b, near = (p, d) => Math.hypot(p.x - at.x, p.z - at.z) < d * scaleOf(low), V = (p) => new THREE.Vector3(p.x, p.y, p.z);
    for (const kind of kinds) {
      if (Math.abs(turn) * 57.3 > Lifts.maxBend(low.T, kind)) continue;
      Lifts.setBend(low, kind); const what = `${kind}, turn ${turn}, ${steeper ? 'steeper' : 'flatter'}`; assert.deepEqual([low, high].map((l) => Lifts.bendStyle(l)), [kind, kind]);
      const split = !!BAR_BENDS[kind].split;              // (its return rope goes its own way)
      for (const [A, B] of [[low.ropeUp, high.ropeUp], ...(split ? [] : [[high.downPath, low.downPath]])]) {
        const p = [...A.pts, ...B.pts].map(V), u = A.pts.length, d = [];
        assert.ok(p[u - 1].distanceTo(p[u]) < 0.01, `${what}: the ropes meet`); p.splice(u, 1);
        for (let i = 1; i < p.length; i++) if (near(p[i], 30) && p[i].distanceTo(p[i - 1]) > 0.02 * scaleOf(low)) d.push(p[i].clone().sub(p[i - 1]));
        for (let i = 1; i < d.length; i++) assert.ok(d[i].angleTo(d[i - 1]) < 0.13, `${what}: a kink of ${d[i].angleTo(d[i - 1])}`);
      }
      // an empty bar hangs 5.3 m under its rope and is 2.8 m across: nowhere may one reach the riders' rope, or the return rope somewhere else
      const [back, front] = [[high.downPath, low.downPath], [low.ropeUp, high.ropeUp]].map(([A, B]) => dense([...A.pts, ...B.pts].map(V)).filter((p) => near(p, 30)));
      let gap = 99;
      const k = scaleOf(low);
      back.forEach((p, i) => {
        for (const o of front) if (Math.hypot(p.x - o.x, p.z - o.z) < 1.4 * k) gap = Math.min(gap, p.y - o.y);
        for (let j = i + 40; j < back.length; j++) if (Math.hypot(p.x - back[j].x, p.z - back[j].z) < 1.4 * k) gap = Math.min(gap, Math.abs(p.y - back[j].y));
      });
      assert.ok(split || gap > 5.3 * k, `${what}: a bar ${gap.toFixed(2)} m from the other rope`);
      // a whirl's guide wheels start by its own wheels, where the pylon holds them; only a down rope that
      // sags away from the pylon stays level past the other wheel first
      const Q = high.profileP.bendA;
      if (Q.bar.z) for (const [l, e] of [[high, 1], [low, -1]]) for (const off of [l.T.gauge, -l.T.gauge]) {
        const g = bendRopeOf(l, e > 0 ? l.a : l.b, off, off < 0, e).t; if (!g) continue;
        const near = e > 0 ? g.s0 : l.profileP.unit.hl - g.s1;
        assert.ok(near <= Q.bar.z + Q.bar.R || (off < 0 && g.slopeAt(e > 0 ? g.s1 : g.s0) < 0.02), `${what}: guide wheels start ${near.toFixed(1)} m out along the line`);
      }
      for (const l of [low, high]) l.opt.open = true;
      for (const part of struck([low, high], (p) => near(p, 26), Math.ceil(150 / scaleOf(low)), (l, i) => { l.dist = 1000 + i * 0.16 * scaleOf(l); }, TBAR_LINES())) hits.add(`${what}: ${part}`);
      bendWheels(low, high, what, hits);
      if (riderBlocked(steelOf([low, high], (p) => near(p, 30)), [low, high].flatMap((l) => trackPoints(l.upPath, 0, l.upPath.length - 0.5)).filter((q) => near(q.p, 20)))) hits.add(`${what}: steel on the riders' track`);
      if (kind === 'bowPortal') for (const part of struck([low, high], (p) => near(p, 26), Math.ceil(150 / scaleOf(low)), (l, i) => { l.dist = 1000 + i * 0.16 * scaleOf(l); }, [Game.carMeshes.tbarB, Game.carMeshes.tbarOB].map((im) => [im, 'cap', -0.12, 0.2, 0.12, 0.2]), ['sheave', 'groove'])) hits.add(`${what}: ${part}`);
      if (kind === 'bowPortal') for (const part of pinned([low, high], (p) => near(p, 26), Math.ceil(150 / scaleOf(low)), (l, i) => { l.dist = 1000 + i * 0.16 * scaleOf(l); }, TBAR_LINES())) hits.add(`${what}: ${part}`);
    }
    const last = Lifts.bendStyle(Net.lifts[0]);
    boot(copy(Game.serialize())); assert.deepEqual(Net.lifts.map((l) => Lifts.bendStyle(l)), [last, last], 'after loading');
  }
  assert.deepEqual([...hits], []);
});

// what the empty bars of a two-rope T-bar touch as they swing about their clamps at the station round c: 10 degrees along the rope, 6 in towards
// the wheel's axle, and 6 outwards, as far as the guide rail lets them (the rail itself does not count: they lean on it)
function swung(lifts, c, l, n, move) {
  const k = scaleOf(l), { tbar2, tbarEnd } = Game.carMeshes, near = (p) => Math.hypot(p.x - c.x, p.z - c.z) < 24 * k, ray = new THREE.Ray(), hit = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Matrix4(), hits = new Set(), V = (x, y, m) => new THREE.Vector3(x, y, 0).applyMatrix4(m);
  const tris = steelOf(lifts, near).filter((t) => t.some((v) => v.y - Terrain.height(v.x, v.z) > 0.8 * k)), o = c === l.b ? 6 * k : -6 * k, axle = { x: c.x + l.dir.ux * o, z: c.z + l.dir.uz * o };
  for (const { key, mesh, items } of l.spin) if (key === 'dish' || key === 'bowl') for (const it of items) trisOf(tris, near, mesh.geometry, inWorld(mesh, it.base));
  let passed = 0;
  for (let i = 0; i < n; i += 2) {
    for (const s of lifts) move(s, i);
    Game.render();
    for (let j = 0; j < tbar2.count; j++) {
      tbar2.getMatrixAt(j, M); tbarEnd.getMatrixAt(j, E);
      const h = V(0, 0, M), T = V(0, 0, E); if (!near(h) || Math.hypot(T.x - h.x, T.z - h.z) > 0.3 * k) continue;      // (one that pulls a rider slants)
      passed++;
      const X = new THREE.Vector3(1, 0, 0).transformDirection(M), Z = new THREE.Vector3(0, 0, 1).transformDirection(M), out = Math.sign(X.x * (h.x - axle.x) + X.z * (h.z - axle.z)) || 1, rail = h.y - 2.9 * k;
      for (const [way, axis, deg] of [['along', X, 10], ['along', X, -10], ['out', Z, 6 * out], ['in', Z, -6 * out]]) for (const u of [0.5, 1]) for (const [part, A, B] of [['T', V(-1.38, 0, E), V(1.38, 0, E)], ['arm', V(0, -0.4, M), V(0, -4.45, M)], ['rod', V(0, -4.45, M), T]]) {
        const [p, q] = [A, B].map((v) => v.clone().sub(h).applyAxisAngle(axis, (u * deg * Math.PI) / 180).add(h)), len = p.distanceTo(q); ray.set(p, q.clone().sub(p).normalize());
        if (closeTo(tris, p, q).some((t) => ray.intersectTriangle(...t, false, hit) && hit.distanceTo(p) <= len && !(way === 'out' && part === 'arm' && Math.abs(hit.y - rail) < 0.35 * k))) hits.add(`${part} swinging ${way}`);
      }
    }
  }
  assert.ok(passed > 40, `${passed} bars swung`);
  return hits;
}
test('a two-rope T-bar bends left and right on one line, and its bars pass its pylons, curves and stations without touching them', () => {
  const { Lifts } = vm.runInThisContext('({ Lifts })'), save = sample().save, hits = new Set(), V = (p) => new THREE.Vector3(p.x, p.y, p.z); save.lifts = []; save.runs = [];
  const LINES = () => { const { tbar2, tbar2Clamp, surfRod, surfRodO, tbarEnd } = Game.carMeshes; return [[tbarEnd, 'T', -1.38, 0, 1.38, 0], [tbar2, 'arm', 0, -0.4, 0, -3.45], [tbar2, 'spring box', 0, -3.45, 0, -4.45], [tbar2, 'spring box', -0.5, -3.9, 0.2, -3.9], [tbar2Clamp, 'clamp', -0.25, 0.3, 0.25, 0.3], ...[surfRod, surfRodO].map((im) => [im, 'rod', 0, 0, 0, -2.5])]; };
  for (const [first, second] of [[0.3, -0.3], [-0.6, 0.6], [0.77, -0.15]]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    const n = Net.nodes.find((x) => x.base), P = (m) => ({ x: m.x, z: m.z, node: m }), to = (p, b, D) => ({ x: p.x + Math.cos(b) * D, z: p.z + Math.sin(b) * D });
    let secs = null;
    for (const D of [250, 180, 320]) for (let a = 0; a < 6.28 && !secs; a += 0.1) {
      const built = []; let from = n, way = a;
      for (const turn of [0, first, second]) { if (built.length) way = Math.atan2(from.z - built.at(-1).a.z, from.x - built.at(-1).a.x); way += turn; const p = Net.liftPlan('tbar2', P(from), to(from, way, D)); if (!p.ok || !!built.length !== !!p.joinWith) break; built.push(Net.buildLift(p)); from = built.at(-1).b; }
      if (built.length === 3 && built.every((l) => !l.issues.some((m) => /^Too steep/.test(m)))) secs = built; else for (const l of built.reverse()) if (Net.lifts.includes(l)) Net.remove(l);
    }
    assert.ok(secs, `no place for turns ${first}, ${second}`); const k = scaleOf(secs[0]), what = `turns ${first}, ${second}`;
    assert.ok(secs.every((l) => !l.profileP.swap), `${what}: nothing is swapped`);
    for (const l of secs) l.opt.open = true;
    // both ropes, and the clamps' way, go on from one section to the next and round the stations without a kink
    for (const [A, B] of [[0, 1], [1, 2]]) for (const [p, q] of [[secs[A].ropeUp, secs[B].ropeUp], [secs[B].downPath, secs[A].downPath]]) {
      assert.ok(V(p.pts.at(-1)).distanceTo(V(q.pts[0])) < 0.02, `${what}: the ways meet`); assert.ok(Math.abs(p.pts.at(-1).roll - q.pts[0].roll) < 0.01, `${what}: the clamps are turned alike`);
      const pts = [...p.pts, ...q.pts.slice(1)].map(V).filter((v, i, all) => !i || v.distanceTo(all[i - 1]) > 0.02 * k), d = pts.slice(1).map((v, i) => v.clone().sub(pts[i]));
      for (let i = 1; i < d.length; i++) if (Math.hypot(pts[i].x - secs[A].b.x, pts[i].z - secs[A].b.z) < 30 * k && d[i].angleTo(d[i - 1]) > 0.14) hits.add(`${what}: a kink of ${d[i].angleTo(d[i - 1]).toFixed(2)}`);
    }
    for (const [l, e] of [[secs[0], 'bot'], [secs[2], 'top']]) { const w = l.loops[e], [A, B] = e === 'top' ? [l.ropeUp, l.downPath] : [l.downPath, l.ropeUp]; assert.ok(V(A.pts.at(-1)).distanceTo(V(w[0])) < 0.02 && V(B.pts[0]).distanceTo(V(w.at(-1))) < 0.02, `${what}: on round the ${e} wheels`); }
    const move = (l, i) => { l.dist = 1000 + i * 0.16 * k; }, N = Math.ceil(80 / k), spots = [['curve', secs[0].b], ['curve', secs[1].b]];
    for (const l of secs) l.profileP.prof.slice(1, -1).forEach((p) => spots.push(['pylon', { x: l.a.x + l.dir.ux * p.s, z: l.a.z + l.dir.uz * p.s }]));
    for (const [name, c] of spots) {
      const near = (p) => Math.hypot(p.x - c.x, p.z - c.z) < (name === 'curve' ? 22 : 9) * k;
      for (const part of struck(secs, near, N, move, LINES())) hits.add(`${what}, ${name}: ${part}`);
      if (riderBlocked(steelOf(secs, near), secs.flatMap((l) => trackPoints(l.upPath, 0, l.upPath.length - 0.5)).filter((q) => near(q.p)))) hits.add(`${what}, ${name}: steel on the riders' track`);
    }
    if (first === 0.3) for (const style of Object.keys(Lifts.stylesOf(secs[0].T))) {
      Lifts.setStyle(secs[0], style);
      for (const [name, c] of [['bottom', secs[0].a], ['top', secs[2].b]]) for (const part of struck(secs, (p) => Math.hypot(p.x - c.x, p.z - c.z) < 24 * k, N, move, LINES(), ['mat'])) hits.add(`${style} ${name}: ${part}`);
    }
    for (const [name, c, l] of [['bottom', secs[0].a, secs[0]], ['top', secs[2].b, secs[2]]]) for (const part of swung(secs, c, l, N, move)) hits.add(`${what}, ${name}: ${part}`);
    boot(copy(Game.serialize())); assert.deepEqual(Net.lifts.map((l) => l.type), ['tbar2', 'tbar2', 'tbar2'], 'after loading');
  }
  assert.deepEqual([...hits], []);
});

test('riders get on a two-rope T-bar at the bottom, ride it up through a left and a right bend, and get off at the top', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  for (const [first, second] of [[0.3, -0.3], [-0.3, 0.3]]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.skiers = []; Game.spawn = () => {};
    const n = Net.nodes.find((x) => x.base), P = (m) => ({ x: m.x, z: m.z, node: m }), to = (p, b, D) => ({ x: p.x + Math.cos(b) * D, z: p.z + Math.sin(b) * D });
    let secs = null;
    for (const D of [180, 250, 320]) for (let a = 0; a < 6.28 && !secs; a += 0.1) {
      const built = []; let from = n, way = a;
      for (const turn of [0, first, second]) { if (built.length) way = Math.atan2(from.z - built.at(-1).a.z, from.x - built.at(-1).a.x); way += turn; const p = Net.liftPlan('tbar2', P(from), to(from, way, D)); if (!p.ok || !!built.length !== !!p.joinWith) break; built.push(Net.buildLift(p)); from = built.at(-1).b; }
      if (built.length === 3) { Net.gradeTrack(built[0]); if (built.every((l) => Lifts.running(l))) secs = built; }
      if (!secs) for (const l of built.reverse()) if (Net.lifts.includes(l)) Net.remove(l);
    }
    assert.ok(secs, `no line with turns ${first}, ${second} runs`);
    assert.ok(Net.lineOf(secs[0]).length === 3 && secs.every((l) => Lifts.stationStyle(l) === 'kupfer'), 'one line, with its own stations');
    const riders = Array.from({ length: 8 }, () => ({ state: 'queue', skill: 1, happy: 80, edge: secs[0] })), total = secs.reduce((s, l) => s + l.upPath.length, 0), seen = new Set();
    secs[0].queue.push(...riders);
    for (let i = 0; i < total / Lifts.speed(secs[0]) + 90; i++) { Game.step(1); for (const l of secs) for (const c of l.carriers) for (const r of c.riders) if (r) seen.add(`${secs.indexOf(l)} ${riders.indexOf(r)}`); }
    assert.equal(seen.size, 24, 'every rider on a bar in all three sections');
    assert.ok(riders.every((r) => r.state === 'atNode' && r.node === secs[2].b), `all at the top: ${riders.map((r) => r.state)}`);
  }
});

test('on broken ground no strut of a T-bar curve pylon stands in its wheels', () => {
  vm.runInThisContext(read('data/hintertux.js'), { filename: 'data/hintertux.js' });
  const map = window.SKI_MAPS.hintertux, save = sample().save, scene = new THREE.Scene(); save.lifts = []; save.runs = [];
  Terrain.load(map); scene.add(Terrain.buildMesh(), Terrain.buildTrees()); Labels.items.clear(); Labels.init(el()); Game.init(map, scene); Game.restore({ ...copy(save), map: 'hintertux' }); Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), P = (m) => ({ x: m.x, z: m.z, node: m }), to = (p, b) => ({ x: p.x + Math.cos(b) * 220, z: p.z + Math.sin(b) * 220 });
  const low = Net.buildLift(Net.liftPlan('tbar', P(n), to(n, 0.05))), high = Net.buildLift(Net.liftPlan('tbar', P(low.b), to(low.b, 0.05 - 0.6))), hits = new Set();
  const { BAR_BENDS, Lifts } = vm.runInThisContext('({ BAR_BENDS, Lifts })');
  for (const kind of Object.keys(BAR_BENDS)) { Lifts.setBend(low, kind); bendWheels(low, high, `broken ground, ${kind}`, hits); }      // the return rope's sheaves stand far below the whirl's wheel here
  assert.deepEqual([...hits], []);
});

test('riders stay on a bent T-bar round its curve pylon, each on a bar, and the bars stand evenly round the whole loop', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.skiers = []; Game.spawn = () => {};
  const secs = bentBar(0.35), [low, high] = secs; Net.gradeTrack(low);
  assert.ok(Net.lineOf(low).length === 2 && secs.every((l) => Lifts.running(l)), 'a bent line that runs');
  const riders = Array.from({ length: 12 }, () => ({ state: 'queue', skill: 1, happy: 80, edge: low })), at = new Map(), total = low.upPath.length + high.upPath.length, sp = Lifts.speed(low) * Lifts.interval(low);
  low.queue.push(...riders); let seen = 0;
  for (let i = 0; i < 500; i++) {
    Game.step(1);
    for (const l of secs) for (const c of l.carriers) if (c.riders.some(Boolean)) { const off = (c.d - Lifts.phase(l, false)) / sp; assert.ok(Math.abs(off - Math.round(off)) * sp < 0.6, `${(off - Math.round(off)) * sp} m beside its bar`); seen++; }
    for (const r of riders) {
      const l = secs.find((x) => x.carriers.some((c) => c.riders.includes(r))), was = at.get(r);
      if (!l) { assert.ok(was == null ? r.state === 'queue' : was > total - 2 * Lifts.speed(low) && r.node === high.b, `off the lift ${was} m up, of ${total}`); continue; }
      const d = l.carriers.find((c) => c.riders.includes(r)).d + (l === high ? low.upPath.length : 0);
      assert.ok(r.state === 'lift' && r.edge === l && (was == null || Math.abs(d - was - Lifts.speed(low)) < 1e-6), `${d} m up, after ${was}`); at.set(r, d);
    }
  }
  assert.ok(seen > 100 && riders.every((r) => r.state === 'atNode' && r.node === high.b), 'all at the top');
  // the bars, one after the other: up both sections, round the top, down both and round the bottom, with the same gap everywhere
  const W = secs.map((l) => Lifts.ways(l)), len = (w) => (w ? w.S : 0), up = [0, low.upPath.length], round = total + len(W[1].top), down = [round + high.downPath.length / W[1].k, round];
  assert.deepEqual([W[0].at[0], W[1].at[0], W[0].at[1], W[1].at[1]].map(Math.round), [...up, ...down].map(Math.round));
  const loop = down[0] + low.downPath.length / W[0].k + len(W[0].bot); assert.ok(Math.abs(loop / sp - Math.round(loop / sp)) < 1e-6 && W.every((w) => Math.abs(w.k - 1) < 0.1), `${loop / sp} bars, ${W.map((w) => w.k)}`);
});

test('one grading makes a Poma pass: round its bends, and where a pitch is too steep for it', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const start = (a, D) => {                                 // a Poma from the lodge towards a, and the line it stands on
    boot(copy(save));
    Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5;
    const n = Net.nodes.find((x) => x.base), plan = Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D });
    assert.ok(plan.ok, plan.msg);
    return Net.buildLift(plan);
  };
  const passes = (l, what) => {
    assert.ok(Net.lineInfo(l).issues.length && !Net.lineInfo(l).open, `${what}: rough at first`);
    Net.gradeTrack(l);
    assert.deepEqual(Net.lineInfo(l).issues, [], what);
    assert.ok(Net.lineInfo(l).open, `${what}: opens by itself`);
  };
  for (const [a, turn] of [[4.2, 34], [1.05, -20], [1.05, 20]]) {
    const low = start(a, 400), dir = Math.atan2(low.dir.uz, low.dir.ux) + turn * Math.PI / 180, at = low.b;
    const q = Net.liftPlan('poma', { x: at.x, z: at.z, node: at }, { x: at.x + Math.cos(dir) * 400, z: at.z + Math.sin(dir) * 400 });
    assert.ok(q.ok && q.joinWith, q.msg); Net.buildLift(q);
    passes(low, `next section, turned ${turn} degrees`);
  }
  const l = start(6.2, 800);
  assert.ok(Net.lineInfo(l).issues.some((i) => i.startsWith('Too steep')));
  passes(l, 'steep pitch');
  assert.ok(pullBend(l), 'room for a bend');
  passes(l, 'a bend pulled out of a graded line');
});

// pull a bend out of the middle of a straight Poma, to the side where there is room
function pullBend(l) {
  const [a, b] = Net.linePoints(l);
  return [60, -60].some((d) => Net.changeLine(l, [a, { x: (a.x + b.x) / 2 + l.dir.px * d, z: (a.z + b.z) / 2 + l.dir.pz * d }, b]).ok);
}

test('a bent line stays one lift after loading, also where a section goes a little downhill (as grading can leave it)', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), l = Net.buildLift(Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(6.2) * 500, z: n.z + Math.sin(6.2) * 500 }));
  assert.ok(pullBend(l));
  const s = copy(Game.serialize()), y0 = Net.head(l).a.y, joint = s.nodes.find((m) => m.id === s.lifts.find((x) => x.a !== s.lifts[0].a).a);
  const low = [...Array(63).keys()].map((k) => ({ x: n.x + Math.cos(k / 10) * 200, z: n.z + Math.sin(k / 10) * 200 })).find((p) => Terrain.height(p.x, p.z) < y0 - 1);
  assert.ok(low, 'somewhere lower than the bottom station'); Object.assign(joint, low);
  boot(s);
  assert.deepEqual(Net.lifts.map((x) => Net.lineOf(x).length), [2, 2]);
});

test('a whole Poma line is planned before it moves: points in any order, one bend taken out, nothing done until it fits', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), secs = [], P = (m) => ({ x: m.x, z: m.z, node: m });
  for (let a0 = 0; a0 < 6.28 && secs.length < 4; a0 += 0.1) {                 // a line with three curves of 29 degrees
    for (const l of secs.splice(0).reverse()) Net.remove(l);
    let m = n, a = a0;
    for (const turn of [0, 0.5, -0.5, 0.5]) {
      if (secs.length) a = Math.atan2(secs[secs.length - 1].dir.uz, secs[secs.length - 1].dir.ux);      // (on from the way the last one really runs)
      const p = Net.liftPlan('poma', P(m), { x: m.x + Math.cos(a += turn) * 220, z: m.z + Math.sin(a) * 220 });
      if (!p.ok || p.vert < 0 || (secs.length && !p.joinWith) || p.bendDeg > 35) break;      // (gentle curves: it is pulled about below)
      secs.push(Net.buildLift(p)); m = secs[secs.length - 1].b;
    }
  }
  const l = secs[0], state = () => JSON.stringify([Game.money, Net.linePoints(l).map((p) => [p.x, p.z, p.node.id]), Net.lifts.length, Net.nodes.length]);
  const sound = () => {
    for (const x of Net.lifts) for (const m of [x.a, x.b]) assert.ok(Net.nodes.includes(m) && m.lifts.includes(x), 'every lift stands on nodes that know it');
    for (const m of Net.nodes) for (const x of m.lifts) assert.ok(Net.lifts.includes(x) && (x.a === m || x.b === m), 'no node keeps a lift that is gone');
    for (const p of Net.paths) assert.ok(Net.nodes.includes(p.a) && Net.nodes.includes(p.b) && p.a.links.includes(p.b));
  };
  assert.equal(secs.length, 4);

  // one curve pylon pulled aside alone: the turns next to it get too sharp, which is marked and changes nothing
  const was = state(), pts = Net.linePoints(l), out = secs[1].dir, side = [70, -70].map((d) => pts.map((p, k) => (k === 2 ? { ...p, x: p.x + out.px * d, z: p.z + out.pz * d } : p)));
  const sharp = side.find((q) => Net.linePlan(l, q).bad.some((b) => b.k && /^Turns/.test(b.msg)));
  assert.ok(sharp && !Net.changeLine(l, sharp).ok && state() === was, 'too sharp: marked, not done');

  // the middle bend alone goes; the two others, the name and the first section stay
  const [p0, p1, p2, p3, p4] = pts, r = Net.changeLine(l, [p0, p1, p3, p4]);
  assert.ok(r.ok, r.msg); sound();
  assert.deepEqual(Net.linePoints(l).map((p) => p.node), [p0, p1, p3, p4].map((p) => p.node));
  assert.ok(!Net.nodes.includes(p2.node) && Net.lifts.length === 3 && Net.lineInfo(l).bends === 2 && Net.lineOf(l).every((x) => x.name === l.name), 'one bend less');

  // the whole lift 40 m along: the station leaves the lodge, joined to it by a footpath
  const moved = [[40, 0], [-40, 0], [0, 40], [0, -40]].some(([dx, dz]) => Net.changeLine(l, Net.linePoints(l).map((p) => ({ x: p.x + dx, z: p.z + dz, node: p.node }))).ok);
  assert.ok(moved && l.a !== n && l.a.links.includes(n), 'moved, still joined to the lodge'); sound();
  Net.gradeTrack(l);
  assert.deepEqual(Net.lineInfo(l).issues, []); assert.ok(Net.lineInfo(l).open, 'runs again once graded');

  // far away its footpath would be too long: told, not refused; and it all comes back from a save
  const far = Net.linePlan(l, Net.linePoints(l).map((p) => ({ x: p.x + 300, z: p.z + 300, node: p.node })));
  assert.ok(far.warn.some((w) => w.k === 0 && w.tag === 'Joined to nothing'));
  const line = Net.linePoints(l).map((p) => [Math.round(p.x), Math.round(p.z)]);
  boot(copy(Game.serialize()));
  assert.deepEqual(Net.linePoints(Net.lifts[0]).map((p) => [Math.round(p.x), Math.round(p.z)]), line);
});

test('the wheels of a bent Poma are seen to turn the right way at every game speed', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), l = Net.buildLift(Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(6.2) * 800, z: n.z + Math.sin(6.2) * 800 }));
  assert.ok(pullBend(l));
  const M = new THREE.Matrix4(), B = new THREE.Matrix4(), gap = { flat: 30, eight: 45, spoked: 60, sheave: 120, groove: 120, bull: 60 }, seen = new Set();
  const angles = (x) => x.spin.map((s) => s.items.map((it, i) => { s.mesh.getMatrixAt(i, M); M.premultiply(B.copy(it.base).invert()); return Math.atan2(M.elements[6], M.elements[5]); }));
  let pos = 1000;
  for (const speed of [1 / 30, 1 / 6, 1, 2, 4]) for (const x of Net.lineOf(l)) for (let k = 0, was = null; k < 6; k++) {     // 60 pictures a second
    Lifts.turnWheels(x, (pos += (l.T.speed * 30 * speed) / 60));
    const now = angles(x);
    if (was) x.spin.forEach((s, i) => s.items.forEach((it, j) => {
      const d = (Math.atan2(Math.sin(now[i][j] - was[i][j]), Math.cos(now[i][j] - was[i][j])) * 180 / Math.PI) * it.sign;
      assert.ok(d > 0.5 && d < gap[s.key] / 2, `${s.key} at ${speed}x turns ${d.toFixed(1)} degrees a picture`); seen.add(s.key);
    }));
    was = now;
  }
  assert.ok(seen.has('eight'), 'a curve pylon wheel among them');
});

test('a drag lift with a halfway exit has two ends: riders let go where the pistes they like start, and nobody rides on to closed ones', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.skiers = []; Game.spawn = () => {};
  const n = Net.nodes.find((x) => x.base), P = (m) => ({ x: m.x, z: m.z, node: m });
  const l = Net.buildLift(Net.liftPlan('poma', P(n), { x: n.x + Math.cos(6.2) * 800, z: n.z + Math.sin(6.2) * 800 })), beside = (s, o) => ({ x: l.a.x + l.dir.ux * s + l.dir.px * o, z: l.a.z + l.dir.uz * s + l.dir.pz * o });
  const k0 = scaleOf(l);
  Net.gradeTrack(l);
  assert.ok(Lifts.running(l));
  // it takes its place clear of the pylons and the stations, on the side it was put on, and costs money
  const spots = [-50, 60, 200, 430, 640, 900].flatMap((s) => [-20, 20].map((o) => { const { x, z } = beside(s, o * k0); return Net.exitPlan(l, x, z); }));
  for (const p of spots) {
    const track = beside(p.s, p.side * Lifts.gauge(l.T)), lead = (Terrain.height(p.x, p.z) - Terrain.height(track.x, track.z)) / (Lifts.EXIT.out * k0);
    assert.ok(p.s >= 60 * k0 && p.s <= l.profileP.hl - 60 * k0, p.msg); assert.equal(p.ok, lead <= 0.2 && lead >= -0.7, `${lead} ${p.msg}`);        // riders must be able to ski off
    const next = l.profileP.prof.find((q) => q.s > p.s), last = l.profileP.prof.filter((q) => q.s <= p.s).pop();
    assert.ok(next.s - p.s > 14 * l.T.speed && p.s - last.s > 3 * l.T.speed, 'time to let go and for the pole to reel in');
  }
  assert.ok(spots.some((p) => p.ok));
  // somewhere on the mountain the ground beside a track is too steep to ski off, and that is refused
  let steep = false;
  for (let a = 0; a < 6.28 && !steep; a += 0.2) {
    const p = Net.liftPlan('poma', P(n), { x: n.x + Math.cos(a) * 800, z: n.z + Math.sin(a) * 800 }); if (!p.ok) continue;
    const m = Net.buildLift(p);
    steep = [...Array(80)].some((_, i) => [-20, 20].some((o) => { const x = m.a.x + m.dir.ux * i * 10 + m.dir.px * o * k0, z = m.a.z + m.dir.uz * i * 10 + m.dir.pz * o * k0; return /ground (rises|falls)/.test(Net.exitPlan(m, x, z).msg || ''); }));
    Net.remove(m);
  }
  assert.ok(steep, 'an exit beside steep ground is refused');
  assert.deepEqual(spots.map((p) => p.side), [-1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1]);
  const mid = beside(430, 20 * k0); assert.ok(Net.dragNear(mid) === l && !Net.dragNear(beside(430, 90)), 'pointing beside its track finds the lift');
  const was = Game.money, plan = Net.addExit(Net.exitPlan(l, mid.x, mid.z)), E = l.exit;
  assert.equal(Net.dragNear(mid), null, 'one is enough');
  assert.ok(plan.ok && E && Net.nodes.includes(E) && was - Game.money === plan.cost && plan.cost >= Lifts.EXIT.cost);
  assert.ok(Math.abs(Lifts.exitAt(l).s - plan.s) < 0.1 && l.exitD > plan.s && l.exitD < l.upPath.length);
  // who gets off where: one piste from the exit, one from the top
  const run = (a, o) => { const m = Lifts.exitAt(l, a).s / 2; return Net.buildRun(Net.runPlan([P(a), beside(m, o), P(n)], true), true); };
  const low = run(E, 60), high = run(l.b, -90); low.diff = high.diff = 0;
  const ride = (k = 60, o = {}) => {
    Net.version++; l.carriers = []; l.queue.length = 0; l.offToday = 0; l.launch = []; l.mag = null;
    const riders = Array.from({ length: k }, () => ({ state: 'queue', skill: 1, happy: 80, edge: l, done: 0, want: 5, meals: [], trips: [], seen: new Set(), pace: 1, wig: 0, ...o }));
    l.queue.push(...riders);
    for (let i = 0; i < k * 4 + 500; i++) { Game.time = 10 * 3600 + i; Game.stepLift(l, 1); }
    assert.ok(riders.every((r) => r.state === 'atNode' && r.edge === null && (r.node === E || r.node === l.b)), 'everybody got off');
    assert.equal(l.offToday, riders.filter((r) => r.node === E).length);
    return l.offToday / k;
  };
  const both = ride(300);
  assert.ok(both > 0.25 && both < 0.75, `${both} let go halfway where both pistes are alike`);
  high.shut = true; assert.equal(ride(), 1, 'the upper piste is closed: all of them');
  high.shut = false; low.shut = true; assert.equal(ride(), 0, 'the lower one is closed: nobody');
  low.shut = false; high.diff = 2; assert.equal(ride(), 1, 'too hard up there for them');
  assert.ok(Game.rides(l, l.a, 0) && Game.liftUseful(l, 0), 'so beginners take it too');
  high.diff = 0; assert.equal(ride(60, { done: 5 }), 1, 'the shorter way home');
  Net.setExit(l, null); high.diff = 2; Net.version++; assert.ok(!Game.liftUseful(l, 0), 'which they would not without it');
  Net.setExit(l, E); high.diff = 0; Net.version++;
  // moved by hand: only trees to pay; the piste that started there stays, and moving back finds it again
  const to = [150, 250, 640, 750].flatMap((s) => [-20, 20].map((o) => beside(s, o))).map((p) => Net.exitPlan(l, p.x, p.z, E)).find((p) => p.ok && Math.abs(p.s - plan.s) > 100);
  assert.ok(to && to.cost < Lifts.EXIT.cost && Net.exitOf(l) === E, to && to.msg);
  let cash = Game.money; const worth = l.cost; Net.moveExit(to);
  const M = l.exit; assert.ok(M !== E && Math.abs(Lifts.exitAt(l).s - to.s) < 0.1 && cash - Game.money === to.cost && l.cost === worth && !E.lifts.length && Net.nodes.includes(E) && E.runs.some((r) => r.piste === low.piste));       // (the new spot's path may join that piste and split it)
  Game.skiers = [{ state: 'atNode', node: M }]; Game.money = -5; cash = Game.money; const back = Net.moveExit(Net.exitPlan(l, E.x, E.z, M));
  assert.ok(back.ok && l.exit === E && !Net.nodes.includes(M) && cash - Game.money === back.cost && Game.skiers[0].node === E, back.msg || 'back where it was, with who stood there');
  Game.skiers = []; Game.money = 1e9;
  // saved and loaded
  const saved = copy(Game.serialize()); assert.ok(Save.fits(saved, window.SKI_MAPS.ankogel)); boot(saved);
  const k = Net.lifts[0], F = k.exit;
  assert.ok(F && Math.hypot(F.x - E.x, F.z - E.z) < 0.01 && F.lifts.includes(k) && F.runs.length === 1 && Math.abs(k.exitD - l.exitD) < 0.5);
  // moved: it goes along, and a path leads back to its piste; taken away: half its price back, its piste stays
  Game.money = 1e9;
  const pts = Net.linePoints(k), r = Net.changeLine(k, [pts[0], { x: pts[1].x + k.dir.px * 150, z: pts[1].z + k.dir.pz * 150, node: pts[1].node }]);
  assert.ok(r.ok && !r.lost, r.msg);
  const G = k.exit, at = Lifts.exitAt(k); assert.ok(G !== F && F.lifts.length === 0 && Net.hubOf(G).includes(F) && at.off < 0 && Math.abs(-at.off - Lifts.gauge(k.T) - Lifts.EXIT.out * k0) < 0.1, 'beside the track again, on the side of its piste');
  const had = Game.money, runs = Net.runs.length; assert.equal(Net.removeExit(k), Lifts.EXIT.cost / 2); assert.equal(Game.money - had, Lifts.EXIT.cost / 2);
  assert.ok(!k.exit && !Net.nodes.includes(G) && Net.runs.length === runs);
  // and on the other drag lifts, on either side
  for (const [type, a] of [['tbar', 5.2], ['poma2', 5.9]]) for (const side of [1, -1]) {
    const m = Net.nodes.find((x) => x.base), q = Net.buildLift(Net.liftPlan(type, P(m), { x: m.x + Math.cos(a) * 600, z: m.z + Math.sin(a) * 600 }), true);
    let e; for (let s = 60; s < q.profileP.hl && !(e && e.ok); s += 10) e = Net.exitPlan(q, q.a.x + q.dir.ux * s + side * 20 * q.dir.px, q.a.z + q.dir.uz * s + side * 20 * q.dir.pz);
    Net.addExit(e);
    assert.ok(e.ok && e.side === side && Math.sign(Lifts.exitAt(q).off) === side, e.msg);
    q.vis.traverse((o) => o.isMesh && assert.ok(o.geometry.attributes.position.array.every(Number.isFinite)));
    if (type === 'tbar') {
      // moved a little way, beside a piste: the path goes where the preview showed, not back the way the old one did
      const at = (s, o) => ({ x: q.a.x + q.dir.ux * s + q.dir.px * o, z: q.a.z + q.dir.uz * s + q.dir.pz * o });
      const H = Net.addNode(q.exit.x + q.dir.px * side * 30, q.exit.z + q.dir.pz * side * 30); Net.linkNodes(q.exit, H); Net.linkNodes(H, m); const near = [80, -80, 100, -100].map((d) => e.s + d).filter((s) => s > 60 && s < q.profileP.hl - 60);
      let go; for (const s of near) { const r = Net.runPlan([P(q.b), at(s, side * (15 + Math.abs(Lifts.exitAt(q).off))), P(m)], true); if (!r.ok) continue; const built = Net.buildRun(r, true), p = Net.exitPlan(q, at(s, side * 20).x, at(s, side * 20).z, q.exit); if (p.ok && p.home && p.home.junction) { go = p; break; } Net.remove(built); }
      assert.ok(go, 'a place beside a piste'); Net.moveExit(go);
      assert.ok(Math.abs(Lifts.exitAt(q).s - go.s) < 0.1 && go.home.node && go.home.node.runs.length && q.exit.links.includes(go.home.node), `${q.exit.links.length} paths, none to the piste the preview showed`);
    }
    const E2 = q.exit; Net.remove(q); assert.ok(!Net.nodes.includes(E2) || E2.links.length > 1, 'gone with its lift');
  }
});

test('riders stay on a bent Poma round its curve pylon, and the wind stops the line as a whole', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.skiers = []; Game.spawn = () => {};
  const n = Net.nodes.find((x) => x.base), leg = (m, a) => Net.buildLift(Net.liftPlan('poma', { x: m.x, z: m.z, node: m }, { x: m.x + Math.cos(a) * 400, z: m.z + Math.sin(a) * 400 }));
  const low = leg(n, 1.05), high = leg(low.b, Math.atan2(low.dir.uz, low.dir.ux) + 0.35), secs = [low, high];
  Net.gradeTrack(low);
  assert.ok(Net.lineOf(low).length === 2 && secs.every((l) => Lifts.running(l)), 'a bent line that runs');
  const riders = Array.from({ length: 12 }, () => ({ state: 'queue', skill: 1, happy: 80, edge: low })), at = new Map(), total = low.upPath.length + high.upPath.length;
  low.queue.push(...riders);
  for (let i = 0; i < 600; i++) {
    Game.step(1);
    for (const r of riders) {
      const l = secs.find((x) => x.carriers.some((c) => c.riders.includes(r))), was = at.get(r);
      if (!l) { assert.ok(was == null ? r.state === 'queue' : was > total - 2 * Lifts.speed(low) && r.node === high.b, `off the lift ${was} m up, of ${total}`); continue; }
      const d = l.carriers.find((c) => c.riders.includes(r)).d + (l === high ? low.upPath.length : 0);
      assert.ok(r.state === 'lift' && r.edge === l && (was == null || Math.abs(d - was - Lifts.speed(low)) < 1e-6), `${d} m up, after ${was}`);
      at.set(r, d);
    }
  }
  assert.ok(riders.every((r) => r.state === 'atNode' && r.node === high.b), 'all at the top');
  // a wind just too strong at the windiest place of the one part, not of the other
  const Wind = vm.runInThisContext('Wind'), own = secs.map((l) => Wind.air(l.profileP, l.a, Game.weather.dir).share), top = Math.max(...own); assert.ok(Math.min(...own) < top * 0.99);
  Game.gale = () => (low.T.windMax * 1.005) / top; Game.checkWind();
  assert.ok(secs.every((l) => l.windHold), 'too windy at one place: all of it stops');
  Game.gale = () => 5; Game.checkWind(); assert.ok(secs.every((l) => Lifts.running(l)), 'and starts again');
});

test('a Poma bend and a mid-station look right as soon as they are built or moved, not only after loading', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const drawn = (l) => Net.lineOf(l).map((x) => {
    const out = []; x.vis.updateMatrixWorld(true);
    x.vis.traverse((m) => {
      if (!m.isMesh) return;
      let h = 0; for (const v of m.geometry.attributes.position.array) h = (h * 31 + Math.round(v * 20)) | 0;
      out.push([h, ...m.matrixWorld.elements.map((v) => Math.round(v * 100) | 0)].join());
    });
    return out.join('\n');
  });
  const settled = (l, what) => {                              // building every section once more changes nothing
    const was = drawn(l);
    for (let k = 0; k < 2; k++) for (const x of Net.lineOf(l)) Net.rebuildLift(x);
    drawn(l).forEach((d, i) => assert.ok(d === was[i], `${what}: section ${i + 1} was out of date`));
  };
  const move = (l, end) => assert.ok([[30, 0], [-30, 0], [0, 30], [0, -30]].some(([dx, dz]) => Net.changeLine(l, Net.linePoints(l).map((p) => (p.node === l[end] ? { ...p, x: p.x + dx, z: p.z + dz } : p))).ok), `room to move the ${end} station`);
  const plan = (type, n, a, D) => Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D });
  const start = () => { boot(copy(save)); Game.money = 1e9; return Net.nodes.find((x) => x.base); };

  const l = Net.buildLift(plan('poma', start(), 6.2, 800));
  assert.ok(pullBend(l)); settled(l, 'a bend pulled out of a line');
  move(l, 'a'); settled(l, 'its bottom station moved');

  const n = start();
  let low = null, high = null;
  for (let a = 0; a < 6.28 && !high; a += 0.2) {
    const p = plan('gondola', n, a, 800);
    if (!p.ok) continue;
    low = Net.buildLift(p);
    const q = plan('gondola', low.b, a + 0.25, 800);
    if (q.ok && q.joinWith) high = Net.buildLift(q); else Net.remove(low);
  }
  assert.ok(high, 'a gondola with a mid-station');
  settled(low, 'a next section built');
  move(high, 'b'); settled(low, 'its top station moved');
});

test('a leaning funitel pylon keeps its beam over the sheave trains it carries', () => {
  boot(sample().save);
  Game.money = 1e9;
  const n = Net.nodes.find((x) => x.base), made = [], tower = Lifts._funitelTower;
  let plan = null;
  for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.1) plan = Net.liftPlan('funitel', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 900, z: n.z + Math.sin(a) * 900 });
  assert.ok(plan.ok);
  const l = Net.buildLift(plan);
  Lifts._funitelTower = function (parts, style, l, P, p, t, F, FS, FL, yB, topAbs) {
    const v = new THREE.Vector3(0, topAbs, p.s).applyMatrix4(FL).applyMatrix4(FS.clone().invert());
    made.push([p.s - p.foot, v.z, v.y - yB]);
    return tower.apply(this, arguments);
  };
  try {
    l.customTowers = Lifts.autoTowers(l.T, l.a, l.a.y, l.b, l.b.y).map((t, i) => ({ ...t, lean: i % 2 ? 12 : -12 }));
    Net.rebuildLift(l);
  } finally { Lifts._funitelTower = tower; }
  assert.ok(made.some(([lean]) => Math.abs(lean) > 2), 'some pylons lean');
  for (const [, z, y] of made) assert.ok(Math.abs(z) < 0.1 && Math.abs(y) < 0.1, `beam off by ${z}, ${y}`);
});

// a line down the mountain that has to cross a gorge: refused without a bridge, fine with one
function gorgeLine() {
  for (let x = 400; x < Terrain.W - 400; x += 90) for (let z = 400; z < Terrain.D - 400; z += 90) for (let a = 0; a < 6.28; a += 0.52) {
    const pts = [0, 200, 400, 600].map((d) => ({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }));
    if (!Terrain.inside(pts[3].x, pts[3].z)) continue;
    const plan = Net.runPlan(pts, true, null, true);
    if (plan.ok && plan.bridges.length === 1 && plan.bridges[0] > 60 && !Net.runPlan(pts, true).ok) return pts;
  }
  return null;
}

test('guests cut the pistes up, and groomers lay them smooth at night as far as their shift and their winches go', () => {
  boot(sample().save);
  const { Groom, SHIFT, FIXED_OP } = vm.runInThisContext('({ Groom, SHIFT, FIXED_OP })'), runs = Net.runs.filter((r) => !r.planned), r = runs[0], was = { diff: r.diff, width: r.width };
  // an older save gets as many groomers as its pistes need
  assert.ok(Game.gotCats && Game.cats.length); assert.equal(Groom.short(Groom.plan(0)).left.length, 0);
  // steep and narrow pistes wear faster; beginners mind the bumps most, freeriders like them
  const worn = (diff, width, n = 3000) => { Object.assign(r, { diff, width, wear: 0 }); for (let k = 0; k < n; k++) Groom.ski(r); return r.wear; };
  assert.ok(worn(0, 34) < worn(1, 34) && worn(1, 34) < worn(2, 34) && worn(1, 34) < worn(1, 20)); assert.ok(worn(2, 16, 1e5) <= 1);
  assert.ok(Groom.feel(r, 0) < Groom.feel(r, 2) && Groom.feel(r, 2) < 0 && Groom.feel(r, 3) > 0);
  Object.assign(r, was);
  // without a winch the black ones stay as they are, and one old groomer doesn't get far
  runs[1].diff = 2; for (const x of Net.chains().find((c) => c.includes(runs[1]))) x.diff = 2;
  Game.cats = [{ type: 'pb600' }, { type: 'pb600' }];
  const plan = Groom.plan(0), ends = plan.teams.flatMap((t) => t.jobs.map((j) => j.to));
  assert.equal(plan.done.get(runs[1]), 0); assert.ok(Groom.short(plan).steep.length); assert.ok(Math.max(...ends) <= SHIFT);
  Game.cats = [{ type: 'pb600w' }]; assert.ok(Groom.plan(0).done.get(runs[1]) > 0.99);
  Game.cats = [{ type: 'p15' }];
  const slow = Groom.plan(30); assert.ok(slow.teams[0].at <= SHIFT && Groom.short(slow).left.length > 0);
  // in the morning: smooth where they were, cut up and under new snow where not
  for (const x of runs) Object.assign(x, { wear: 0.5, skied: 9 });
  Groom.morning(slow);
  for (const x of runs) { const d = slow.done.get(x); assert.ok(d > 0.999 ? x.wear < 0.01 : d === 0 ? x.wear > 0.5 && x.cover > 0.9 : x.wear < 1, x.name); assert.equal(x.skied, 0); }
  // a piste left to the bumps is left out, and all this outlives a reload
  Groom.leave(runs[2], true); assert.ok(!Groom.plan(0).done.has(runs[2]));
  Game.cats = []; const free = Game.dailyCost(), had = Game.money; Groom.buy('leitwolfw'); Groom.buy('p15'); assert.ok(Game.dailyCost() > free && Game.money < had);
  Groom.sell('p15'); runs[0].wear = 0.42;
  const b = copy(Game.serialize()); boot(b);
  assert.deepEqual(Game.cats.map((c) => c.type), ['leitwolfw']); assert.equal(Game.gotCats, false);
  assert.ok(Net.runs[0].wear > 0.41 && Net.runs[0].wear < 0.43 && Net.runs[2].natural && FIXED_OP > 0);
});

test('a winch groomer hangs on a taut cable from posts beside its black pistes, and only there', () => {
  boot(sample().save);
  const { Groom, WINCH } = vm.runInThisContext('({ Groom, WINCH })'), long = Net.chains().filter((c) => !c[0].planned).sort((a, b) => b.reduce((s, r) => s + r.len, 0) - a.reduce((s, r) => s + r.len, 0));
  for (const r of long[0]) r.diff = 2;
  Game.cats = [{ type: 'pb600w' }]; const plan = Groom.plan(0), fps = Net.footprints(); Groom.lay(plan);
  const jobs = plan.teams[0].jobs, black = jobs.filter((j) => j.runs[0].diff === 2); assert.ok(black.some((j) => j.runs.includes(long[0][0])));
  for (const j of jobs) assert.equal(!!j.hooks, j.runs[0].diff === 2);
  let far = 0, bare = 0, all = 0;
  for (const j of black) { for (const h of j.hooks) assert.ok(!Net.within(fps, h.x, h.z, 1) && Net.runs.every((r) => r.planned || r.dense.every((q) => Math.hypot(q.x - h.x, q.z - h.z) > r.width / 2 + 1)), 'a post in a building or on a piste');
    for (let d = 0; d <= j.path.length; d += 25) {
      const h = Groom.hook(j, d), p = j.path.at(d, {}), L = h && Math.hypot(h.x - p.x, h.z - p.z); all++; if (!h) { bare++; continue; } assert.ok(L <= WINCH + 1);
      for (let u = 0.05; u < 1; u += 0.05) {                 // (above the start it runs over open ground)
        let near = 1e9, k = 0; j.path.pts.forEach((q, i) => { const D = Math.hypot(q.x - h.x - (p.x - h.x) * u, q.z - h.z - (p.z - h.z) * u); if (D < near) { near = D; k = i; } }); if (k && near > j.width / 2 + 10) far++;
      }
    }
  }
  assert.ok(bare < 0.15 * all, `without a cable at ${bare} of ${all} places`); assert.equal(far, 0, 'the cable stays over the piste, it does not cut through the forest at a bend');
  // pulled tight: from hook to boom, never in the snow, straight or sagging a little where it hangs free, bent only over a crest
  const j = black[0], h = j.hooks[0], p = j.path.at(Math.min(j.path.length, h.to) - 5, {}), a = { x: h.x, y: h.y + 2, z: h.z }, b = { x: p.x, y: Terrain.height(p.x, p.z) + 6, z: p.z };
  const pts = Groom.taut(a, b, Array.from({ length: 121 }, () => ({}))), ground = (q) => Terrain.height(q.x, q.z); assert.ok(Math.abs(pts[0].y - a.y) < 1e-6 && Math.abs(pts[120].y - b.y) < 1e-6);
  for (let i = 1; i < 120; i++) { const q = pts[i], bend = pts[i - 1].y + pts[i + 1].y - 2 * q.y, over = q.y - ground(q); assert.ok(over > 0.49, 'in the snow'); assert.ok(bend < 0.05, 'slack'); if (bend < -0.001) assert.ok(over < 0.51, 'bent in the air'); }
});

test('groomers stay on their piste all night, side by side, and park clear of buildings and pistes', () => {
  boot(sample().save);
  const { Groom, SHIFT, CAT_GAP } = vm.runInThisContext('({ Groom, SHIFT, CAT_GAP })');
  Game.cats = ['pb600', 'pb600', 'leitwolf', 'pb600w'].map((type) => ({ type }));
  const yard = Groom.yard(), fps = Net.footprints();
  assert.equal(yard.length, 4);
  yard.forEach((p, i) => { assert.ok(!Net.within(fps, p.x, p.z, 2) && !Net.nearestRunPoint(p.x, p.z, 5), 'spot ' + i); for (const q of yard.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 12); });
  const plan = Groom.plan(5); Groom.lay(plan);
  let worked = 0;
  for (const t of plan.teams) t.cats.forEach((c, i) => {
    let last = null;
    for (let s = 0; s <= SHIFT; s += 20) {
      const p = Groom.spot(t, i, s, {});
      if (!p) continue;
      assert.ok([p.x, p.z, p.dx, p.dz].every(Number.isFinite));
      if (p.job) { worked++; const n = p.job.path.at(p.d, {}); assert.ok(Math.hypot(p.x - n.x, p.z - n.z) < p.job.width / 2, 'on the piste'); }
      last = p;
    }
    assert.ok(last || !t.jobs.length);
  });
  assert.ok(worked > 100 && CAT_GAP < SHIFT);
});

// an evening with these groomers, `s` seconds after closing time
function dusk(cats, s = 300) {
  boot(sample().save); const { Groom, DAY_END } = vm.runInThisContext('({ Groom, DAY_END })');
  Game.cats = cats.map((type) => ({ type })); for (const r of Net.runs) r.wear = 0.6;
  Game.time = DAY_END - 1; Game.endDay(); Game.dayOver = false; Game.night = true; Game.nextWeather.fresh = 0;
  const to = (t) => { Game.time = DAY_END + t; Groom.draw(5); return Groom.tonight(); }; to(s);
  return { Groom, to, chain: (r) => Net.chains().find((c) => c.includes(r)) };
}

test('the groomers\' night goes on from any moment: what is done stays done, and only who is taken or sent leaves', () => {
  const { Groom, to, chain } = dusk(['pb600', 'pb600', 'leitwolf', 'pb600w', 'p15', 'pb100']), at = (c) => [c.pose.x, c.pose.z], far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  for (let i = 0; i < 20; i++) to(5400);               // (the leap there is smoothed out over some seconds)
  const first = to(5400), done = new Map(first.pistes.map((p) => [p[0], Groom.ready(p)])), team = first.teams.find((t) => t.cats.length === 3), [taken, ...rest] = team.cats, was = new Map(Game.cats.map((c) => [c, at(c)])), hours = first.cost;
  assert.ok([...done.values()].some((d) => d > 0.02) && [...done.values()].some((d) => d === 0), 'some are done, some are not');
  // the snow they left shows as much as the plan says
  for (const t of first.teams) for (const j of t.jobs) if (j.to < 5400) assert.ok(done.get(j.runs[0]) === 1, `${j.runs[0].name} ${done.get(j.runs[0])}`);
  // one is taken out of a team of three: nobody else moves, and what it leaves undone somebody still does
  Groom.take(taken); let plan = to(5400);
  assert.notEqual(plan, first); assert.ok(!plan.teams.some((t) => t.cats.includes(taken)) && plan.teams.some((t) => t.cats[0] === rest[0] && t.cats[1] === rest[1]));
  for (const c of Game.cats) assert.ok(far(at(c), was.get(c)) < 1, `${c.type} jumped ${far(at(c), was.get(c))} m`);
  let last = new Map(Game.cats.map((c) => [c, at(c)]));
  for (let t = 5405; t < 9000; t += 5) { to(t); for (const c of rest) { const p = at(c); assert.ok(far(p, last.get(c)) < 60, `${t}: ${far(p, last.get(c))}`); last.set(c, p); } }
  // given back, it goes on by itself from where it stands
  Groom.release(); plan = to(9000); const own = plan.teams.find((t) => t.cats[0] === taken); assert.ok(own && own.cats.length === 1 && far(at(taken), last.get(taken) || was.get(taken)) < 60);
  assert.ok(plan.teams.every((t) => t.at <= 7 * 3600 + 1 && t.jobs.every((j, i) => !i || j.from >= t.jobs[i - 1].to - 1e-6)));
  // sent to a piste that nobody has begun: its team leaves at once and does that one next, and no strip is planned twice
  const goal = plan.pistes.find((p) => Groom.ready(p) === 0 && p[0].diff < 2 && !plan.teams.some((t) => t.on && t.on.runs[0] === p[0]));
  if (goal) { Groom.order(rest[0], goal[0]); plan = to(9000); const t = plan.teams.find((x) => x.cats.includes(rest[0])); assert.equal(t.jobs[0].runs[0], goal[0]); assert.ok(t.jobs[0].from <= 9000 + 301); }
  for (const p of plan.pistes) { const lanes = plan.teams.flatMap((t) => t.jobs.filter((j) => j !== t.on && j.runs[0] === p[0]).flatMap((j) => j.lanes)); assert.equal(new Set(lanes).size, lanes.length, p[0].name); }
  // the morning finds the pistes as the plan says
  for (const [r, d] of done) assert.ok(plan.done.get(r) >= d - 0.05, `${r.name} was ${d}, now ${plan.done.get(r)}`);
  const end = new Map(plan.done); Game.nextDay(); assert.ok(hours > 0 && !Net.runs.some((r) => r.track) && Game.cats.every((c) => !c.mine && c.sent == null));
  for (const [r, d] of end) assert.ok(d > 0.999 ? r.wear < 0.01 : r.wear > 0.59 * (1 - d) - 0.01, `${r.name} ${d} ${r.wear}`);
});

test('a groomer in the player\'s hands grooms where it drives, stops at trees and buildings, and gets a piste done in about the time it takes by itself', () => {
  const { Groom, to, chain } = dusk(['pb600']), c = Game.cats[0], { DAY_END, SHIFT } = vm.runInThisContext('({ DAY_END, SHIFT })');
  const r = Net.runs.filter((x) => !x.planned && x.diff < 2 && !x.dense.some((p) => p.deck)).sort((a, b) => a.len - b.len).find((x) => chain(x).length === 1 && x.len > 250), n = Groom.strips(r.width), L = r.path.length; assert.ok(r);
  for (const x of Net.runs) if (x !== r) x.natural = true;             // (this one is the night's work)
  const alone = Groom.plan(0).teams[0].jobs[0], took = alone.to - alone.from; Groom.take(c); const M = Groom.mine, lane = (k, d) => { const o = r.path.at(clamp(d, 0, L), {}), l = Math.hypot(o.dx, o.dz), w = ((k + 0.5) / n - 0.5) * r.width; return [o.x - (o.dz / l) * w, o.z + (o.dx / l) * w]; };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  Object.assign(M, { x: lane(0, 4)[0], z: lane(0, 4)[1], posts: [], fps: [] }); { const [x, z] = lane(0, 30); M.yaw = Math.atan2(x - M.x, z - M.z); }
  let time = 0; const step = (stick, dt = 0.05) => { M.stick = stick; Groom.drive(dt * M.pace); time += dt * M.pace; };
  // down one strip and up the next, as somebody would who looks ahead
  const block = Groom.block; Groom.block = () => [0, ''];
  for (let k = 0; k < n; k++) for (let d = 0; d < L + 14; d += 0) {
    const here = Groom.along(r, M.x, M.z), down = k % 2 === 0, on = here ? (down ? here.d : L - here.d) : d + 1; d = Math.max(d + 0.05, on); if (d > L - 3) break;
    const [x, z] = lane(k, down ? on + 22 : L - on - 22), want = Math.atan2(x - M.x, z - M.z), turn = Math.atan2(Math.sin(want - M.yaw), Math.cos(want - M.yaw)); step([clamp(-turn * 2.5, -1, 1), Math.abs(turn) > 1 ? 0 : 1]);
    assert.ok(time < 6 * 3600, 'lost its way');
  }
  Groom.block = block; const ready = Groom.ready([r]); assert.ok(ready > 0.9, `groomed ${ready}`); assert.ok(time > 0.8 * took && time < 1.8 * took, `${time} s at the wheel, ${took} s alone`);
  // standing still, turning on the spot or going backwards grooms nothing
  const sum = Groom.raked(r); for (let i = 0; i < 40; i++) step([1, 0]); for (let i = 0; i < 40; i++) step([0, -1]); assert.ok(Math.abs(Groom.raked(r) - sum) < 0.02);
  // the plan knows what was done by hand, and so does the morning
  Groom.release(); assert.ok(to(300 + time).done.get(r) > 0.95); Game.nextDay(); assert.ok(r.wear < 0.05, String(r.wear));
  // it can't drive into a building or trees, and always gets away again
  const b = dusk(['pb600', 'pb600w']); Groom.take(Game.cats[0]); const Q = Groom.mine, hut = Net.nodes.find((x) => x.base), go = (stick, s) => { for (let t = 0; t < s; t += 0.05) { Q.stick = stick; Groom.drive(0.05 * Q.pace); } };
  for (let a = 0; a < 6.28; a += 0.7) {
    Object.assign(Q, { x: hut.x - Math.sin(a) * 70, z: hut.z - Math.cos(a) * 70, yaw: a, v: 0, why: '' }); if (Groom.block(Q.x, Q.z)[0]) continue; go([0, 1], 12);
    assert.ok(Groom.block(Q.x, Q.z)[0] <= 0.01, 'inside something'); const x = Q.x, z = Q.z; go([0, -1], 2); assert.ok(Math.hypot(Q.x - x, Q.z - z) > 3 || Groom.block(Q.x - Math.sin(a) * 2, Q.z - Math.cos(a) * 2)[0], 'stuck');
  }
  // black pistes need the winch; its cable follows it there
  const black = b.chain(Net.runs.filter((x) => !x.planned).sort((p, q) => q.len - p.len)[0]); for (const x of black) x.diff = 2; const [px, pz] = [black[0].path.at(60, {}), black[0].path.at(80, {})];
  const run = (i) => { Groom.release(); Groom.take(Game.cats[i]); const W = Groom.mine; Object.assign(W, { x: px.x, z: px.z, yaw: Math.atan2(pz.x - px.x, pz.z - px.z), posts: [], fps: [] }); for (let t = 0; t < 1.2; t += 0.05) { W.stick = [0, 1]; Groom.drive(0.05 * W.pace); } return [Groom.raked(black[0]), W.why, Game.cats[i].cable]; };
  const [none, why] = run(0); assert.ok(none === 0 && /winch/.test(why), `${none} ${why}`); const [some, , cable] = run(1); assert.ok(some > 0 && cable, 'groomed on the cable');
  // avalanche snow: the blade clears it as fast as the machine does by itself
  Groom.release(); const h = Net.runs.find((x) => !x.planned && x.diff < 2 && x.len > 200), m = h.path.at(h.path.length / 2, {}); h.heap = { all: 5000, left: 5000, sent: false, at: [[m.x, m.z, h.path.length / 2]] }; Groom.take(Game.cats[0]); const D = Groom.mine;
  Object.assign(D, { x: m.x, z: m.z, yaw: Math.atan2(m.dx, m.dz), posts: [], fps: [] }); D.stick = [0, 1]; Groom.drive(1 * D.pace); Groom.dig(60); assert.ok(Math.abs(5000 - h.heap.left - 60 * Groom.push(D.c)) < 1, String(h.heap.left)); assert.ok(Groom.clear(h) > Game.time);
  Groom.release(); assert.ok(SHIFT > 0 && DAY_END > 0);
});

test('a run crosses a gorge on a bridge, also after terraforming, a junction, and saving and loading', () => {
  const spansOf = vm.runInThisContext('bridgeSpans');
  const save = sample().save; save.lifts = []; save.runs = []; save.nodes = [];
  for (const grade of [null, 30]) {
    boot(copy(save)); Game.money = 1e9;
    const pts = gorgeLine();
    assert.ok(pts, 'a gorge on the map');
    let plan = Net.runPlan(copy(pts), false, grade, true);
    if (grade && !plan.ok) continue;                     // too steep on average to grade
    assert.ok(plan.bridgeCost > plan.bridges[0] * 2000 - 1 && plan.cost > plan.bridgeCost);
    const [i, j] = spansOf(plan.dense)[0], mid = plan.dense[(i + j) >> 1], bottom = Terrain.height(mid.x, mid.z);
    assert.ok(mid.y > bottom + 3, 'the deck is above the ground');
    const r = Net.buildRun(plan);
    assert.ok(Math.abs(Terrain.height(mid.x, mid.z) - bottom) < 1, 'terraforming leaves the gorge open');
    const deck = (runs) => runs.flatMap((x) => spansOf(x.dense).map(([p, q]) => [x.dense[p], x.dense[q]].map((e) => [e.x, e.y, e.z].map(Math.round))));
    const was = deck([r]);
    assert.equal(was.length, 1);
    for (let k = 1; k < r.dense.length; k++) assert.ok(r.dense[k].y < r.dense[k - 1].y + 6);
    // nobody can branch off on the bridge, but they can beside it
    const hit = Net.nearestRunPoint(mid.x, mid.z, 5);
    assert.ok(!hit || !hit.run.dense[hit.i].deck);
    Net.splitRun(r, i > 8 ? 6 : j + 2);
    const near = (a, b) => a.flat(2).every((v, k) => Math.abs(v - b.flat(2)[k]) <= 6);
    assert.ok(near(was, deck(Net.runs)), 'the split keeps the bridge');
    const file = JSON.parse(JSON.stringify(Game.serialize()));
    assert.ok(Save.fits(file, window.SKI_MAPS.ankogel));
    boot(file);
    const now = deck(Net.runs);
    assert.equal(now.length, 1, 'the bridge is still there after loading');
    assert.ok(near(was, now), `${JSON.stringify(was)} / ${JSON.stringify(now)}`);
    file.runs.find((x) => x.bridges).bridges = [[{ x: 'a', z: 1 }]];
    assert.equal(Save.fits(file, window.SKI_MAPS.ankogel), false);
  }
});

const TYPES = vm.runInThisContext('LIFT_TYPES');
const clampLen = (T) => Math.min(T.maxLen, 1300);
test('automatic pylons are clearly pushed or pulled by the rope, and pass the inspection', () => {
  boot(sample().save);
  const n = Net.nodes.find((x) => x.base); let leaning = 0;
  for (const type of ['chair4', 'gondola', 'funitel', 'gondola2s', 'gondola3s', 'tram']) {
    const T = TYPES[type], len = clampLen(T); let lines = 0;
    for (let a = 0; a < 6.28 && lines < 4; a += 0.35) {
      const to = { x: n.x + Math.cos(a) * len, z: n.z + Math.sin(a) * len };
      if (!Terrain.inside(to.x, to.z)) continue;
      const plan = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, to, true);
      if (!plan.ok) continue;
      lines++;
      const A = plan.a, B = plan.b, ya = Terrain.height(A.x, A.z), yb = Terrain.height(B.x, B.z);
      const towers = Lifts.autoTowers(T, A, ya, B, yb), auto = Lifts.profile(T, A, ya, B, yb), P = Lifts.profile(T, A, ya, B, yb, towers);
      assert.deepEqual(Lifts.inspect(T, P, A).issues, [], `${type} at ${a.toFixed(2)}`);
      for (const t of towers) assert.ok(t.h <= Lifts.maxPylonH(T, T.pylons[0]), `${type}: ${t.h} m is too tall`);
      auto.prof.forEach((q, i) => assert.ok(Math.hypot(q.s - P.prof[i].s, q.y - P.prof[i].y) < 0.6, `${type}: a leaning pylon still holds the rope at the same place`));
      leaning += towers.filter((t) => t.lean).length;
      for (const t of P.trains) {
        if (T.kind === 'aerial' && !T.saddles && (t.s < 60 || t.s > P.hl - 60)) continue;      // the guides at the stations
        const f = Lifts.trainForce(T, P, t);
        assert.ok(f.full * f.bare > 0, `${type}: the rope is loose on the pylon at ${Math.round(t.s)} m`);
        if (T.saddles) assert.ok(f.bare > 0, `${type}: nothing holds a track rope down`);
      }
    }
    assert.ok(lines > 0, type);
  }
  assert.ok(leaning > 5, 'pylons on a slope lean');
});

test('more snow falls and stays in a snowy resort, and only cliffs are bare rock', () => {
  boot(sample().save);
  const usual = Terrain.snowfall, tone = (deg) => { const c = [0, 0, 0]; Terrain.tone(100, Math.tan((deg * Math.PI) / 180), 0, c, 0); return c[0]; };
  assert.equal(usual, 1); assert.ok(tone(38) > 0.85 && tone(55) < 0.5, 'snow holds on 38 degrees and not on 55');
  const real = Math.random; Math.random = () => 0.5; const w = { kind: 'snow', tomorrow: 'snow', dir: 7 };
  try { const some = Game.newWeather(w).fresh; Terrain.snowfall = 1.4; assert.ok(Math.abs(Game.newWeather(w).fresh - 1.4 * some) <= 1); } finally { Terrain.snowfall = usual; Math.random = real; }
});
test('the wind is known on every kind of lift, also on one without a rope', () => {
  boot(sample().save);
  const { Wind, Lifts } = vm.runInThisContext('({ Wind, Lifts })'), n = Net.nodes.find((x) => x.base), y = (p) => Terrain.height(p.x, p.z);
  for (const [type, T] of Object.entries(TYPES)) {
    const D = Math.min(T.maxLen, 700) - 5, b = [0, 1, 2, 3, 4, 5, 6].map((a) => ({ x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D })).find((q) => Terrain.inside(q.x, q.z)), P = Lifts.profile(T, n, y(n), b, y(b));
    for (let d = 0; d < 8; d++) { const { share, s } = Wind.air(P, n, d); assert.ok(share > 0 && share < 4 && s >= 0 && s <= P.hl + 1, `${type} from ${d}: ${share} at ${s}`); }
  }
});
test('the air flows over every mountain, and carries the loose snow from the crests to the lee sides', () => {
  const names = fs.readdirSync(path.join(__dirname, '..', 'data')).filter((f) => f !== 'wind.js' && f !== 'water.js');
  for (const f of names) { const head = read('data/' + f).slice(0, 400), key = f.slice(0, -3), W = window.SKI_WIND[key], [w, h] = ['w', 'h'].map((k) => Math.floor((head.match(`"${k}": (\\d+)`)[1] - 1) / 10)); assert.ok(W && W.w === w && W.h === h && W.dirs.length === 8 && W.dirs.every((s) => atob(s).length === 2 * w * h), key); }
  boot(sample().save); Game.guards = [];
  const { Wind, Groom, SIDE, FREE } = vm.runInThisContext('({ Wind, Groom, SIDE, FREE })'), N = Wind.wide * Wind.deep, mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, all = Array.from({ length: N }, (_, k) => k);
  const X = (k) => ((k % Wind.wide) + 0.5) * SIDE, Z = (k) => (Math.floor(k / Wind.wide) + 0.5) * SIDE, inner = all.filter((k) => X(k) > 300 && Z(k) > 300 && X(k) < Wind.wide * SIDE - 300 && Z(k) < Wind.deep * SIDE - 300);
  const high = inner.slice().sort((a, b) => Terrain.height(X(b), Z(b)) - Terrain.height(X(a), Z(a))), even = new Float32Array(N).fill(40), wood = Wind.woods();
  for (const dir of [2, 5, 7]) {
    const { v } = Wind.field(dir), snow = Wind.blow(even, dir, 85), climb = (k) => { const [a, b] = Wind.flow(X(k), Z(k), dir), l = Math.hypot(a, b) || 1; return (Terrain.height(X(k) + (a / l) * 40, Z(k) + (b / l) * 40) - Terrain.height(X(k) - (a / l) * 40, Z(k) - (b / l) * 40)) / 80; };
    assert.ok(mean(high.slice(0, 400).map((k) => v[k])) > 1.4 * mean(high.slice(-2000).map((k) => v[k])), 'calmer in the valley than on the crests');
    assert.ok(Math.abs(mean(snow) - 40) < 0.05 && snow.every((s) => s >= 0), 'none of it is lost'); assert.deepEqual(Wind.blow(even, dir, 5), even, 'a light wind leaves it');
    const up = high.slice(0, 5000).filter((k) => wood[k] < 3), lee = up.filter((k) => climb(k) < -0.45), front = up.filter((k) => climb(k) > 0.45); assert.ok(lee.length > 100 && front.length > 100);
    assert.ok(mean(lee.map((k) => snow[k])) > 1.15 * mean(front.map((k) => snow[k])), `more in the lee: ${mean(lee.map((k) => snow[k]))} and ${mean(front.map((k) => snow[k]))} cm`);
    // a fence takes snow from what lies behind it
    const at = up.filter((k) => v[k] * 85 * FREE > 90).sort((a, b) => snow[a] - snow[b])[0], [a, b] = Wind.flow(X(at), Z(at), dir), l = Math.hypot(a, b), net = [-1, 0, 1].map((s) => all.find((k) => Math.abs(X(k) - X(at) + (s * b * SIDE) / l) <= SIDE / 2 && Math.abs(Z(k) - Z(at) - (s * a * SIDE) / l) <= SIDE / 2));
    const kept = Wind.blow(even, dir, 85, new Set(net)), behind = all.filter((k) => { const x = X(k) - X(at), z = Z(k) - Z(at), s = (x * a + z * b) / l; return s > 60 && s < 260 && Math.abs(x * b - z * a) / l < 60; });
    assert.ok(mean(behind.map((k) => kept[k])) < mean(behind.map((k) => snow[k])) - 0.5, 'a fence keeps it from what lies behind');
  }
  // how it lies outlasts a reload, an older save gets it from its weather, and drifts make some pistes more work than others
  Game.pack = 10; Game.weather = { ...Game.weather, fresh: 40, wind: 95, dir: 3 }; const n = Wind.night(Game.weather), fell = Net.runs.map((r) => Wind.on(r, n)); assert.ok(Math.max(...fell) > 1.2 * Math.min(...fell), 'not the same on every piste');
  const work = Groom.plan(40, n); assert.ok(Net.runs.every((r, i) => work.on.get(r) === fell[i])); Wind.share = n.share; const was = Array.from(n.share), file = copy(Game.serialize());
  boot(copy(file)); assert.equal(Game.weather.dir, 3); assert.ok(Wind.share.every((s, k) => Math.abs(s - Math.min(was[k], 255 / 32)) < 0.02));
  delete file.drift; delete file.weather.dir; boot(file); assert.ok(Game.weather.dir >= 0 && Game.weather.dir < 8); assert.ok(Math.abs(mean(Wind.share) - 1) < 1e-3);
  assert.equal(Math.round(100 * Wind.over(0)), 100); assert.equal(Wind.over(500), 0); for (let i = 0; i < 200; i++) { const d = Wind.turn({ dir: i % 8 }); assert.ok(Number.isInteger(d) && d >= 0 && d < 8); }
});

test('steep open slopes slide after heavy snow, forest and barriers hold them, and nobody is sent below one', () => {
  boot(sample().save);
  const { Avalanche, Groom, GUARDS, Wind, DAY_START, DAY_END, Looks } = vm.runInThisContext('({ Avalanche, Groom, GUARDS, Wind, DAY_START, DAY_END, Looks })'); Wind.share.fill(0.82);      // (as if no wind had blown)
  const run = Net.runs.find((r) => !r.planned), c = Terrain.cell;
  for (const k of [...Object.keys(GUARDS).filter((k) => !GUARDS[k].dam), 'shelter', 'closed', 'lump']) assert.ok(Looks.guard(k).attributes.position.array.every(Number.isFinite), k);
  // a 40 degree face, 200 m wide, ending on the first piste
  const top = run.dense[0], end = run.dense[run.dense.length >> 1], keep = Terrain.H.slice(), alive = Terrain.trees.alive.slice();
  const face = () => { for (let j = 0; j < Terrain.nz; j++) for (let i = 0; i < Terrain.nx; i++) { const x = i * c - end.x, z = j * c - end.z; if (Math.abs(x) < 100 && z > 0 && z < 300) Terrain.H[j * Terrain.nx + i] = end.y + z * 0.84; } Terrain.version++; };
  face(); Terrain.trees.alive.fill(0); Terrain.trees.left--; Game.guards = []; Game.pack = 0; Game.swept.clear(); Avalanche.jobs = [];
  const s = Avalanche.slopes().find((x) => x.runs.has(run) && Math.abs(x.x - end.x) < 100 && x.z > end.z);
  assert.ok(s && Math.abs(s.deg - 40) < 3, 'the face is found'); assert.equal(Avalanche.state(s), 'open');
  // forest on it holds the snow
  const T = Terrain.trees, was = Array.from(T.pts.slice(0, 1800)); for (let i = 0; i < 600; i++) { T.pts[3 * i] = end.x - 100 + (i % 24) * 8.5; T.pts[3 * i + 1] = end.z + Math.floor(i / 24) * 12; T.alive[i] = 1; } T.left++;
  assert.ok(!Avalanche.slopes().some((x) => x.squares.some((q) => q.k === s.id)), 'forest'); was.forEach((v, i) => { T.pts[i] = v; }); T.alive.fill(0); T.left -= 2;
  const at = () => Avalanche.slopes().find((x) => x.id === s.id), day = (cm = 60) => { Game.time = DAY_START; Game.pack = cm; Game.swept.clear(); for (const r of Net.runs) r.heap = null; Avalanche.today(); }, job = () => Avalanche.jobs.find((j) => j.s === at());
  // the more new snow, the more comes, the faster and further, and the harder it hits; and never faster than a free fall
  let last = null; assert.equal(Avalanche.slide(at(), () => 15), null, 'too little snow to slide');
  for (const cm of [30, 50, 80, 120]) {
    const f = Avalanche.slide(at(), () => cm), l = f.lines[0]; assert.ok(Math.abs(f.m3 - 2500 * f.lines.length * cm / 100) < 1);
    for (const { way, v, n } of f.lines) for (let k = 1; k <= n; k++) assert.ok(v[k] ** 2 <= 4 + 2 * 9.81 * (Terrain.height(way[0], way[1]) - Terrain.height(way[3 * k], way[3 * k + 1]) + 30), 'faster than falling');
    assert.ok([...Avalanche.lies(f).values()].reduce((a, h) => a + h.m3, 0) <= f.m3 + 1, 'more snow than came down');
    if (last) { assert.ok(f.m3 > last.m3 && f.fast > last.fast && f.far >= last.far && f.lines.every((q, i) => q.n >= last.lines[i].n), cm); assert.ok((f.hits.get(run) || 0) >= (last.hits.get(run) || 0) && Avalanche.repairs(f) >= Avalanche.repairs(last), cm); }
    last = f;
  }
  const from = Avalanche.from(at()); assert.ok(from >= 25 && from < 120); day(from - 5); assert.ok(!job(), 'too little to reach anything: nothing closes'); day(from); assert.ok(job());
  // 60 cm of new snow: closed until the patrol has been there, and then until groomers were sent to clear what came down
  const real = Math.random, step = () => { Avalanche._c = 1e9; Avalanche.step(0); }; Math.random = () => 0.999;
  try {
    day(); assert.ok(Avalanche.slide(at())); assert.ok(run.shut > Game.time);
    for (const skill of [0, 1, 2]) { assert.ok(!Game.skis(run, run.a, skill)); assert.ok(!Game.travelEdges(skill).some((e) => e[0] === run.a && e[1] === run.b && !run.a.links.includes(run.b) && !Net.runs.some((r) => r !== run && r.a === run.a && r.b === run.b))); }
    Game.first = [s.id]; Avalanche.today(); const first = Avalanche.jobs[0]; assert.equal(first.s, at(), 'the patrol goes first where you want it'); assert.ok(first.at < DAY_END);
    Game.time += 600; Avalanche.today(); assert.equal(Avalanche.jobs[0].at, first.at, 'a patrol team carries on whatever gets built');
    toasts.length = 0; Game.time = first.at; step(); assert.equal(Avalanche.slide(at()), null); assert.ok(run.heap && run.heap.left > 100 && run.shut, 'the snow lies on the piste'); assert.ok(toasts.some((x) => /send groomers/.test(x)));
    Avalanche.jobs = []; Game.cats = [{ type: 'p15' }, { type: 'pb600' }]; const all = run.heap.all, wait = (h) => { for (let i = 0; i < h * 60; i++) { Groom.dig(60); Game.time += 60; } Avalanche.close(); };
    wait(5); assert.equal(run.heap.left, all); assert.ok(run.shut, 'nobody was sent: it stays closed'); assert.match(Avalanche.why(run), /until you send groomers/);
    Game.time = DAY_START; Groom.dug = 0; Groom.send([run]); assert.ok(Game.cats.some((x) => x.dig === run)); const due = Groom.clear(run);
    Groom.dig(60); assert.equal(run.heap.left, all, 'they have to drive there first');
    assert.ok(Groom.push({ type: 'pb600' }) > 1.5 * Groom.push({ type: 'p15' }), 'a big machine clears more');
    const saved = copy(Game.serialize()); assert.ok(saved.swept.length); assert.equal(saved.heaps.length, Groom.buried().length); assert.deepEqual(saved.heaps.filter((h) => h[3]).map((h) => h[0]), [Net.runs.indexOf(run)], 'only sent to this one'); assert.deepEqual(saved.first, [s.id]); Game.first = [];
    while (run.heap && Game.time < DAY_END) { Groom.dig(60); Game.time += 60; } assert.ok(Math.abs(Game.time - due) < 300, `clear when they said: ${Game.time - due}`); assert.ok(!run.shut, 'open again'); assert.ok(Avalanche.cost() > 50, 'their hours cost money');
    wait(2); assert.ok(Game.cats.every((x) => !x.trip && !x.dig), 'back in the yard');
    // each kind of protection
    Game.shoot.auto = true;
    for (const type of Object.keys(GUARDS).filter((k) => !GUARDS[k].keeps && !GUARDS[k].dam)) {
      Game.guards = []; Avalanche.fit(); const p = Avalanche.plan(at(), type), had = Game.money = 1e8;
      assert.ok(Avalanche.build(p, type)); assert.equal(Game.money, had - p.cost); assert.ok(at().guards.length, type); assert.equal(Avalanche.plan(at(), type).n, 0, type);
      day(); const left = job();
      if (GUARDS[type].holds) { assert.ok(!left, type); day((GUARDS[type].holds + 60) / 0.82); assert.ok(job(), type + ' has its limit'); assert.ok(Avalanche.slide(at()).cm < 70, 'only what lies above the barriers comes'); }
      else if (GUARDS[type].reach) { assert.equal(Avalanche.state(at()), 'blast'); assert.ok(left.by.length && left.at < DAY_START + 1800, type); }
      for (const g of [...at().guards]) Avalanche.remove(g); assert.equal(at().guards.length, 0); assert.ok(Math.abs(Game.money - (had - p.cost / 2)) < 1, type);
    }
    // placed by hand: only where you put it
    Game.free = {};                                              // (the older sample save came with some)
    const top3 = [...at().squares].sort((p, q) => q.y - p.y).slice(0, 3), net = Avalanche.pick(top3, 'net'); assert.equal(net.n, 3); assert.equal(net.cost, 3 * GUARDS.net.cost);
    Game.free = { net: 2 }; assert.equal(Avalanche.pick(top3, 'net').cost, GUARDS.net.cost, 'free pieces first'); assert.ok(Avalanche.build(Avalanche.pick(top3, 'net'), 'net')); assert.equal(Game.free.net, 0);
    assert.equal(at().squares.filter((q) => q.hold).length, 3); assert.equal(Avalanche.pick(top3, 'net').n, 0, 'nothing twice'); { const cash = Game.money; Avalanche.remove(at().guards[0]); assert.equal(Game.money, cash + GUARDS.net.cost / 2); assert.equal(Game.free.net, 2, 'free ones come back'); Game.free = {}; }
    // shot by hand: nothing happens until you say so, and then at once
    assert.ok(Avalanche.build(Avalanche.plan(at(), 'gazex'), 'gazex')); Game.shoot.auto = false; day(); assert.equal(job().at, Infinity); Game.time += 3600; step(); assert.ok(run.shut && Avalanche.slide(at()));
    assert.deepEqual(Avalanche.sectors().flat(), Avalanche.waiting()); assert.ok(Avalanche.calls() && Avalanche.waiting().includes(at()), 'the morning asks for it');
    assert.ok(Avalanche.fire(at())); step(); assert.equal(Avalanche.slide(at()), null, 'shot'); assert.ok(run.shut > Game.time);
    // the preview covers the slope and the way its snow would take, and ends a little beside them
    day(); Avalanche._shown = null; Avalanche.show(true); { const { position: p, mask: m } = Avalanche._map.geometry.attributes, l = Avalanche.slide(at()).lines[0], on = (x, z, k) => { for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - x, p.getZ(i) - z) < 7.1) return m.array[4 * i + k]; return 0; };
      assert.ok(p.array.every(Number.isFinite) && m.array.every(Number.isFinite) && Avalanche._map.geometry.index.array.every((i) => i < p.count)); assert.ok(on(at().x, at().z, 2) > 0.5); assert.ok(on(l.way[3 * l.n], l.way[3 * l.n + 1], 1) > 0.5); assert.ok(on(at().x + 260, at().z, 2) < 0.5); } Avalanche.show(false); assert.equal(Avalanche._map, null);
    // kept open at your own risk: whoever is in its way gets buried
    day(); Game.unshut.add(s.id); Avalanche.today(); Avalanche.jobs = Avalanche.jobs.filter((j) => j.s === at()); Avalanche.close(); assert.ok(!run.shut, 'open below the loaded slope');
    let d = 0, near = 1e9; for (let u = 0; u < run.path.length; u += 5) { const p = run.path.at(u, {}), e = Math.hypot(p.x - end.x, p.z - end.z - 20); if (e < near) { near = e; d = u; } }
    const guest = { state: 'ski', edge: run, d, skill: 1, happy: 80, done: 1, want: 4 }; Game.skiers = [guest]; Game.rep = 60; Game.stats.buried = 0; const cash = Game.money; toasts.length = 0; Math.random = () => 0; step();
    assert.equal(guest.state, 'gone'); assert.ok(Game.rep < 50 && Game.money <= cash - 25000); assert.ok(toasts.some((x) => /Penalty/.test(x))); assert.equal(Game.stats.buried, 1); assert.equal(Avalanche.slide(at()), null);
  } finally { Math.random = real; Terrain.H.set(keep); Terrain.trees.alive.set(alive); Terrain.version++; }
});

test('before the resort opens slopes come down only when the player shoots them, and groomers clear the pistes meanwhile', () => {
  boot(sample().save);
  const { Avalanche, Groom, DAWN, DAY_START } = vm.runInThisContext('({ Avalanche, Groom, DAWN, DAY_START })'), real = Math.random;
  Game.money = 1e9; Game.shoot.auto = false; while (Game.cats.length < 4) Groom.buy('p15');
  for (const s of Avalanche.slopes()) if (Avalanche.state(s) === 'open') Avalanche.build(Avalanche.plan(s, 'tower'), 'tower');
  try {
    Math.random = () => 0.999; Game.pack = 0; Game.swept.clear(); for (const r of Net.runs) r.heap = null; Game.weather = { ...Game.weather, fresh: 90, wind: 20 }; Avalanche.night();
    const n = Avalanche.waiting().length, run = (min) => { for (let t = 0; t < min * 60; t += 6) Game.update(0.2); }; assert.ok(n > 1);
    Game.speed = 1; Game.paused = false; Game.morning = true; Game.time = DAWN; Math.random = () => 0;                  // whatever could happen by chance does
    run(20); assert.equal(Avalanche.waiting().length, n, 'nothing comes down by itself'); assert.ok(Math.abs(Game.time - DAWN - 1200) < 10);
    const s = Avalanche.waiting().find((x) => Avalanche.lies(Avalanche.slide(x)).size); assert.ok(s && Avalanche.fire(s)); run(2);
    assert.equal(Avalanche.slide(s), null, 'shot from the map'); assert.ok(Avalanche.waiting().length < n);
    const heaps = Groom.buried(), left = () => heaps.reduce((a, r) => a + (r.heap ? r.heap.left : 0), 0), was = left(); assert.ok(was > 0);
    Groom.send(heaps); run(60); assert.ok(left() < was, 'the groomers are at it'); assert.ok(!Game.skiers.length);
    run(120); assert.equal(Game.time, DAY_START - 1, 'and the day waits for the opening'); assert.equal(copy(Game.serialize()).time, DAY_START);
  } finally { Math.random = real; Game.morning = false; }
});

test('an avalanche sets off the slope below it, a big one also slopes further away, and whoever is buried costs you', () => {
  boot(sample().save);
  const { Avalanche, Wind, DAY_START, DAY_END } = vm.runInThisContext('({ Avalanche, Wind, DAY_START, DAY_END })'); Wind.share.fill(0.82);
  const run = Net.runs.find((r) => !r.planned), c = Terrain.cell, end = run.dense[run.dense.length >> 1], keep = Terrain.H.slice(), real = Math.random;
  const steep = (x0, z0, long, y0) => (x, z) => (x > x0 && x < x0 + 200 && z > z0 && z < z0 + long ? y0 + (z - z0) * 0.84 : null), shelf = (x, z) => (Math.abs(x) < 100 && z >= 300 && z < 400 ? 252 : null);
  const put = (...faces) => { Terrain.H.set(keep); for (let j = 0; j < Terrain.nz; j++) for (let i = 0; i < Terrain.nx; i++) for (const f of faces) { const y = f(i * c - end.x, j * c - end.z); if (y != null) Terrain.H[j * Terrain.nx + i] = end.y + y; } Terrain.version++; };
  const at = (x, z) => Avalanche.slopes().reduce((p, q) => (Math.hypot(q.x - end.x - x, q.z - end.z - z) < Math.hypot(p.x - end.x - x, p.z - end.z - z) ? q : p)), snow = (cm) => { Game.pack = cm; Avalanche.went++; }, off = (a, b) => Avalanche.chain(a).find((k) => k.s === b);
  Terrain.trees.alive.fill(0); Terrain.trees.left--; Game.guards = []; Game.swept.clear(); Avalanche.jobs = []; Math.random = () => 0.999;
  try {
    // one above the other: once its snow gets that far, the lower one goes too, a little later
    put(steep(-100, 0, 300, 0), shelf, steep(-100, 400, 250, 252)); const low = at(0, 150), high = at(0, 525); assert.ok(high.y > low.y + 200);
    snow(35); assert.ok(Avalanche.slide(high) && !off(high, low), 'the snow stops above'); snow(60); assert.ok(off(high, low).at > 0); assert.ok(!off(low, high) || off(low, high).at > 0);
    for (const q of low.squares) Game.swept.set(q.k, 25); snow(60); assert.ok(off(high, low), 'also one too thin to shake loose, as the snow runs over it'); Game.swept.clear();
    // side by side, 300 m apart: only a big one shakes the other loose, and only while snow lies there
    put(steep(-100, 0, 300, 0), steep(-400, 0, 300, 0)); const one = at(0, 150), two = at(-300, 150); assert.ok(one !== two);
    snow(45); assert.ok(Avalanche.slide(two) && !off(one, two), 'too small to shake the other'); snow(60); const later = off(one, two); assert.ok(later.at > 0);
    assert.ok(Avalanche.chain(one).every((k, i, all) => k.s !== one && (!i || k.at >= all[i - 1].at)), 'one after the other');
    for (const q of two.squares) Game.swept.set(q.k, 1e3); snow(60); assert.ok(!off(one, two), 'already down'); Game.swept.clear(); snow(60);
    // guests below either of them, and in a hut that breaks, are dug out at your cost
    const hits = Avalanche.slide(two).hits, hut = { food: { type: 'hut' }, seats: [], tables: [], eating: 0, links: [] }, near = [...hits.keys()].find((on) => !on.e); const far = Avalanche.slide(two).lines.reduce((p, q) => (q.n > p.n ? q : p)); far.q.meets.push({ k: far.n >> 1, on: { e: hut, cost: 1000 } }); Avalanche.went++;
    const eats = { state: 'eat', place: hut, happy: 80, done: 1, want: 2, skill: 1 }, rides = { state: 'lift', edge: near, happy: 80 }, line = { path: { at: () => ({ x: far.way[3 * far.n], z: far.way[3 * far.n + 1] }) } }, rider = { state: 'free', line, d: 0, happy: 80, done: 1, want: 2, skill: 3 };
    assert.deepEqual(Avalanche.inWay(Avalanche.slide(two)).length, 0); Game.skiers = [eats, rides, rider]; assert.deepEqual(Avalanche.inWay(Avalanche.slide(two)), [eats, rider], 'off the pistes too'); Game.skiers = [eats, rides];
    Game.time = DAY_START + 3600; Game.rep = 60; Game.stats.buried = Game.stats.slides = 0; const cash = Game.money; toasts.length = 0; const down = Avalanche.release(one, 'self');
    assert.ok(down.length > 1 && !Avalanche.slide(one) && !Avalanche.slide(two), 'both are down'); assert.equal(eats.state, 'gone'); assert.equal(rides.state, 'lift'); assert.equal(Game.stats.buried, 1); assert.ok(Game.money <= cash - 25000 && Game.stats.slides >= 25000); assert.ok(Game.rep <= 48 && Game.rep > 44); assert.ok(toasts.some((m) => /Penalty/.test(m)));
  } finally { Math.random = real; Terrain.H.set(keep); Terrain.version++; }
});

test('a wedge before a pylon splits the avalanche, stays with its pylon and is kept in the save', () => {
  boot(sample().save);
  const { Avalanche, SPLIT } = vm.runInThisContext('({ Avalanche, SPLIT })'), c = Terrain.cell, keep = Terrain.H.slice(), l = Net.lifts.find((x) => !x.planned && x.profileP.prof.length > 4);
  // a 40 degree face that ends 15 m beside its middle pylon
  const p = l.profileP.prof[l.profileP.prof.length >> 1], s = Lifts.footAt(p), D = l.dir, x0 = l.a.x + D.ux * s, z0 = l.a.z + D.uz * s, y0 = Terrain.height(x0, z0);
  try {
    for (let j = 0; j < Terrain.nz; j++) for (let i = 0; i < Terrain.nx; i++) { const x = i * c - x0, z = j * c - z0, u = x * D.px + z * D.pz; if (u > 15 && u < 320 && Math.abs(x * D.ux + z * D.uz) < 100) Terrain.H[j * Terrain.nx + i] = y0 + (u - 15) * 0.84; }
    Terrain.trees.alive.fill(0); Terrain.trees.left--; Terrain.version++; Game.guards = [];
    const above = () => Avalanche.slopes().filter((q) => Avalanche.bare([q]).get(l)), hit = () => Avalanche.slopes().flatMap((q) => [...q.most.hits].filter(([on]) => on.e === l && on.s === s)), harm = () => hit().reduce((a, [on, kPa]) => a + Avalanche.broken(on, kPa) * on.cost, 0);
    assert.ok(above().length && Avalanche.bare(above()).get(l).includes(s), 'the pylon is in danger'); const kPa = Avalanche.press(x0, z0), was = harm(); assert.ok(kPa > 50 && Math.abs(kPa - Math.max(...hit().map((h) => h[1]))) < 1); assert.ok(was > 0);
    Game.money = 1e6; const hand = l.customTowers, at = Avalanche.bare(above()).get(l); Net.wedge(l, at); assert.equal(Game.money, 1e6 - at.length * Lifts.wedgePrice(l.T)); assert.equal(above().length, 0, 'none left in danger'); assert.ok(harm() < was * 0.2 && SPLIT < 1); assert.equal(l.customTowers, hand, 'its pylons stay as they are');
    // a big pylon has a bigger one, at most 7 m high, and beside a drag lift's mast the riders have room
    const size = (T, h) => { const P = new Parts(); Lifts._wedges(P, [[new THREE.Matrix4().makeTranslation(x0, y0, z0), 0, 0, 2.2, 2.2]], Lifts.wedgeH(T, h)); const b = new THREE.Box3(); for (const g of Object.values(P.by).flat()) { g.computeBoundingBox(); b.union(g.boundingBox); } return [b.max.y - y0, b.max.x - b.min.x]; };
    const { gondola, tbar } = LIFT_TYPES, low = size(gondola, 14), tall = size(gondola, 50); assert.ok(tall[0] > low[0] + 2 && tall[1] > 1.6 * low[1], `${low} ${tall}`); assert.equal(Lifts.wedgeH(gondola, 90), 7); assert.deepEqual(size(tbar, 18), size(tbar, 12));
    // the wedge goes with its pylon, and comes back out of the save
    const wedged = () => l.profileP.prof.filter((q) => q.wedge).map(Lifts.footAt); assert.deepEqual(wedged(), at); const T = (hand || Lifts.autoTowers(l.T, l.a, Lifts.level(l, 'a'), l.b, Lifts.level(l, 'b'), Lifts.wings(l))).map((t) => ({ ...t })); for (const t of Lifts.wedged(l.wedges, T)) t.wedge = true;
    const own = T.find((t) => t.wedge && Math.abs(t.s - s) < 1), other = Lifts.towersValue(l.T, T); own.s += 9; Net.setTowers(l, T); assert.ok(wedged().some((q) => Math.abs(q - s - 9) < 0.2)); delete own.wedge; assert.ok(Math.abs(other - Lifts.towersValue(l.T, T) - Lifts.wedgePrice(l.T)) < 1);
    const d = copy(Game.serialize()), name = l.name; assert.deepEqual(d.lifts.find((q) => q.name === name).wedges, l.wedges); Terrain.H.set(keep); Terrain.version++; boot(d); assert.equal(Net.lifts.find((q) => q.name === name).wedges.length, at.length);
  } finally { Terrain.H.set(keep); Terrain.version++; }
});

test('a hand-drawn dam turns or stops an avalanche, a low one is run over, and it keeps off pistes, lifts and steep ground', () => {
  boot(sample().save);
  const { Avalanche, GUARDS, Wind, DAY_START } = vm.runInThisContext('({ Avalanche, GUARDS, Wind, DAY_START })'); Wind.share.fill(0.82);  // (the worst storm: 98 cm everywhere)
  const run = Net.runs.find((r) => !r.planned), c = Terrain.cell, end = run.dense[run.dense.length >> 1], keep = Terrain.H.slice(), split = Terrain.split.slice(), alive = Terrain.trees.alive.slice();
  // a 42 degree face, 130 m long, above a run-out of 100 m (17 degrees), which ends on the first piste
  const rise = (z) => (z < 100 ? z * 0.3 : z < 230 ? 30 + (z - 100) * 0.9 : 147 + (z - 230) * 0.1);
  for (let j = 0; j < Terrain.nz; j++) for (let i = 0; i < Terrain.nx; i++) { const x = i * c - end.x, z = j * c - end.z; if (Math.abs(x) < 230 && z > 0 && z < 420) Terrain.H[j * Terrain.nx + i] = end.y + rise(z); }
  Terrain.split.fill(0);                                                  // (the graded pistes' finer cells would keep the old ground)
  try {
    for (const r of Net.runs) if (r !== run) r.planned = true;          // (only this piste, and no lifts, so that the run-out is free)
    const lifts = Net.lifts; Net.lifts = [];
    Net.version++; Terrain.version++; Terrain.trees.alive.fill(0); Terrain.trees.left--; Game.guards = []; Game.pack = 60; Game.swept.clear(); Avalanche.jobs = [];
    const s = Avalanche.slopes().filter((x) => x.runs.has(run) && Math.abs(x.x - end.x) < 150 && x.z > end.z + 100).sort((a, b) => b.squares.length - a.squares.length)[0];
    assert.ok(s, 'the face is found');
    const fall = (cm) => Avalanche.slide(s, () => cm), ends = (f) => f.lines.map((l) => ({ x: l.way[3 * l.n] - end.x, z: l.way[3 * l.n + 1] - end.z })), at = (dx, dz) => ({ x: end.x + dx, z: end.z + dz });
    const free = fall(80); assert.ok(free.hits.get(run) > 3, 'it reaches the piste'); assert.equal(Avalanche.state(s), 'open');
    const put = (pts, high) => { Game.money = 1e8; const p = Avalanche.damPlan(pts, high); assert.equal(p.msg, null); assert.ok(Avalanche.build(p, 'dam')); return p; };
    const gone = () => { Avalanche.remove(...Game.guards); Game.money = 1e8; };
    // straight across the run-out, high enough: everything stops in front of it
    const across = [at(-160, 50), at(160, 50)];
    const met = Avalanche.tried(Avalanche.damPlan(across, 16)).find((t) => t.s === s);       // the preview, while it is being drawn
    assert.ok(met.was > 0 && !met.from && Avalanche.state(s) === 'open' && !s.guards.length && fall(80).hits.has(run), 'trying a dam out builds nothing');
    const p = put(across, 16); assert.ok(Math.abs(p.len - 320) < 1 && p.cost >= 20 * 16 * 16 * 320 && Game.money === 1e8 - p.cost);
    assert.match(Net.liftPlan('tbar', at(0, 25), at(0, 90), true).msg, /avalanche dam/);       // (and it holds its ground against other things)
    let f = fall(80); assert.ok(!f.hits.has(run), 'nothing on the piste'); assert.ok(ends(f).every((q) => q.z > 45), `all stays in front: ${ends(f).map((q) => Math.round(q.z))}`); assert.ok(f.need > 3 && f.need < 16, `needs ${f.need}`);
    assert.equal(s.guards.length, 1); assert.ok(fall(120).hits.has(run), '120 cm on every square, more than any storm leaves here, would still top it'); assert.equal(Avalanche.from(s), 0); assert.equal(Avalanche.state(s), 'turned');
    Game.time = DAY_START; Game.pack = 100; Game.swept.clear(); Avalanche.today(); assert.ok(!Avalanche.jobs.some((j) => j.s === s), 'nothing to close or shoot');
    const real = Math.random; Math.random = () => 0;                          // it still comes down in the night, and lies at the dam
    try { Game.weather = { ...Game.weather, kind: 'snow' }; Avalanche.night(); } finally { Math.random = real; }
    assert.ok(Avalanche.flows.some((q) => q.s === s), 'seen to come down'); assert.ok(!run.heap, 'but not onto the piste'); Game.swept.clear(); Game.pack = 60;
    // kept in the save
    const d = copy(Game.serialize()); assert.deepEqual(d.guards.filter((g) => g.type === 'dam').map((g) => [g.high, g.pts.length]), [[16, 2]]);
    gone(); assert.ok(fall(80).hits.get(run) > 3, 'without it, as before'); assert.ok(s.runs.has(run)); assert.equal(Avalanche.state(s), 'open'); assert.equal(s.guards.length, 0);
    // too low: the snow goes over it, slower
    put(across, 4); f = fall(120); const bare = (() => { gone(); return fall(120); })();
    put(across, 4); f = fall(120); assert.ok(f.hits.has(run) && f.hits.get(run) < bare.hits.get(run), `${f.hits.get(run)} of ${bare.hits.get(run)}`); assert.ok(f.need > 4); gone();
    const low = Avalanche.tried(Avalanche.damPlan(across, 4)).find((t) => t.s === s);      // the preview says what more height would do
    assert.ok(low.from && low.higher && low.higher.high > 4 && low.higher.high % 2 === 0, `from ${low.from}, higher ${JSON.stringify(low.higher)}`);
    put(across, low.higher.high); assert.equal(Avalanche.from(s), low.higher.from, 'and built that high, it does so'); gone();
    // at an angle: led along it to the side
    put([at(55, 95), at(-30, 45)], 16); f = fall(80);
    const moved = f.lines.filter((l, k) => Math.hypot(l.way[3 * l.n] - free.lines[k].way[3 * free.lines[k].n], l.way[3 * l.n + 1] - free.lines[k].way[3 * free.lines[k].n + 1]) > 40);
    assert.ok(moved.length >= 2, `${moved.length} of ${f.lines.length} streams led elsewhere`);
    assert.ok(f.lines.every((l) => { for (let i = 0; i <= l.n; i++) { const x = l.way[3 * i] - end.x, z = l.way[3 * i + 1] - end.z; if (x > -26 && x < 50 && z < 45 + (x + 30) * (50 / 85) - 5) return false; } return true; }), 'none gets behind it');
    gone();
    // two that leave nothing for even the most snow to hit: the slope stays listed when the ground is looked at anew, as after trees are felled
    put(across, 20); put([at(-160, 75), at(160, 75)], 20); assert.equal(Avalanche.from(s), 0); Terrain.trees.left--;
    const again = Avalanche.slopes().find((x) => x.id === s.id); assert.ok(again && Avalanche.state(again) === 'turned', 'still listed: ' + !!again); gone();
    // where one may not stand
    const msg = (pts, high = 8) => Avalanche.damPlan(pts, high).msg;
    assert.match(msg([at(-40, 16), at(40, 16)]), /piste/);       // (just inside the reshaped ground, over the piste's side)
    assert.match(msg([at(-60, 170), at(60, 170)]), /steep/); assert.match(msg([at(-60, 60), at(-50, 60)]), /Too short/);
    Net.lifts = lifts;
    const l = Net.lifts.find((x) => !x.planned && x.T.kind === 'surface') || Net.lifts.find((x) => !x.planned), mid = { x: (l.a.x + l.b.x) / 2, z: (l.a.z + l.b.z) / 2 };
    assert.match(msg([{ x: mid.x - l.dir.px * 30, z: mid.z - l.dir.pz * 30 }, { x: mid.x + l.dir.px * 30, z: mid.z + l.dir.pz * 30 }], 20), /lift|cannot cross|pylon|carriers|piste|building|station|steep/);
    const q = Avalanche.damPlan([at(-60, 50), at(60, 50)], 8); Game.money = q.cost - 1; assert.ok(!Avalanche.build(q, 'dam') && !Game.guards.length, 'not without the money');
    assert.equal(Avalanche.plan(s, 'dam').n, 0); assert.ok(GUARDS.dam.dam);
  } finally { Terrain.H.set(keep); Terrain.split.set(split); Terrain.trees.alive.set(alive); Terrain.version++; }
});

test('all avalanche protection can be taken away at once, and what was free is placed again', () => {
  boot(sample().save);
  const { Avalanche } = vm.runInThisContext('({ Avalanche })'), slopes = () => Avalanche.slopes();
  Game.money = 1e9; Game.free = { tower: 2 }; for (const s of slopes().slice(0, 4)) Avalanche.build(Avalanche.plan(s, 'tower'), 'tower');
  const paid = Game.guards.reduce((a, g) => a + g.cost, 0), had = Game.money; assert.ok(Game.guards.length > 2 && paid > 0);
  Avalanche.remove(...Game.guards);
  assert.equal(Game.guards.length, 0); assert.equal(Game.free.tower, 2); assert.ok(Math.abs(Game.money - had - paid / 2) < 1);
  assert.ok(slopes().every((s) => !s.guards.length && Avalanche.state(s) === 'open'));
  const cash = Game.money; Avalanche.build(Avalanche.pick([slopes()[0].top], 'tower'), 'tower'); assert.equal(Game.money, cash); assert.equal(Game.free.tower, 1);
});
test('a night of heavy snow brings slides down by themselves, and exploders and protection survive a reload', () => {
  boot(sample().save);
  const { Avalanche, Groom, DAY_START, DAY_END } = vm.runInThisContext('({ Avalanche, Groom, DAY_START, DAY_END })'), real = Math.random;
  assert.ok(Game.gotGuards > 0 && !Game.guards.length, 'an older save gets pieces to place by hand'); assert.equal(Object.values(Game.free).reduce((a, n) => a + n), Game.gotGuards);
  const cash = Game.money; Game.money = 1e9; for (const s of Avalanche.slopes()) if (Avalanche.state(s) === 'open') assert.ok(Avalanche.build(Avalanche.plan(s, 'tower'), 'tower')); Game.money = cash;
  { const old = Game.serialize(); old.guards = [{ type: 'gazex', x: 1, z: 1, cost: 0 }]; old.free = {}; boot(copy(old)); Avalanche.remove(Game.guards[0]); assert.equal(Game.free.gazex, 1, 'one that an older version put up can be placed anew'); }
  boot(sample().save); Game.money = 1e9; for (const s of Avalanche.slopes()) if (Avalanche.state(s) === 'open') Avalanche.build(Avalanche.plan(s, 'tower'), 'tower'); Game.money = cash;
  // left to themselves, exploders shoot several times in such a night, so that never more than 40 cm come at once
  Game.shoot.auto = true;
  const ready = () => { Game.pack = 0; Game.swept.clear(); for (const r of Net.runs) r.heap = null; Game.weather = { ...Game.weather, fresh: 90, wind: 20 }; toasts.length = 0; Avalanche.night(); };
  Math.random = () => 0.999; ready(); assert.ok(Avalanche.shots > 0); assert.ok(Avalanche.jobs.every((j) => j.by && j.at < DAY_END)); assert.ok(!toasts.some((t) => /came down/.test(t)));
  assert.ok(Avalanche.slopes().every((s) => { const f = Avalanche.slide(s); return !Avalanche.harms(f) || f.cm < 40; }));
  Game.shoot = { auto: false, at: 60 }; ready(); Math.random = real; assert.equal(Avalanche.shots, 0); assert.ok(Avalanche.jobs.length && Avalanche.jobs.every((j) => j.at === Infinity)); assert.ok(Avalanche.calls());
  const sectors = Avalanche.sectors(); assert.ok(sectors.length && sectors.every((g) => g.length)); assert.equal(sectors.flat().length, Avalanche.waiting().length); assert.equal(new Set(sectors.flat()).size, Avalanche.waiting().length);
  for (const s of Avalanche.waiting()) if (Avalanche.slide(s)) assert.ok(Avalanche.release(s, 'blast', Avalanche.guns(s)).length); assert.ok(Avalanche.shots > 0 && !Avalanche.waiting().length);
  // what lies on the pistes is shared out: every piste one groomer first, and what they don't finish by day goes on at night, while the others groom
  Avalanche.close(); const heaps = Groom.buried(); assert.ok(heaps.length); Game.cats = ['pb600', 'pb600', 'pb100', 'pb600w'].map((type) => ({ type })); Groom.send(heaps);
  assert.equal(new Set(Game.cats.map((c) => c.dig).filter(Boolean)).size, Math.min(4, heaps.length)); const big = heaps.reduce((a, r) => (r.heap.all > a.heap.all ? r : a)); assert.ok(Game.cats.some((c) => c.dig === big));
  Groom.send(heaps, false); assert.ok(Game.cats.every((c) => !c.dig && c.trip), 'called back'); Groom.send([big]); big.heap.all = 1e6; big.heap.left = 8e5; Groom.dig(60); assert.ok(Game.cats.every((c) => c.dig === big), 'all of them to the big one');
  // cut in two, each part keeps what lies on it
  const cut = Math.floor(big.dense.length / 2), left = big.heap.left, J = Net.splitRun(big, cut), parts = Net.runs.filter((r) => (r.a === J || r.b === J) && r.heap); assert.ok(parts.length && Math.abs(parts.reduce((a, r) => a + r.heap.left, 0) - left) < 1); Groom.dig(1); assert.ok(Game.cats.every((c) => Net.runs.includes(c.dig)));
  const lies = () => Net.runs.reduce((a, r) => a + (r.heap ? r.heap.left : 0), 0), sum = lies(); assert.ok(Net.mergeAt(J)); assert.ok(Math.abs(lies() - sum) < 1, 'joined again: it still lies there'); Groom.dig(1); assert.ok(Game.cats.every((c) => Net.runs.includes(c.dig)));
  Game.unshut.add(Avalanche.slopes()[0].id);
  const guards = copy(Game.guards), hit = Net.lifts.findIndex((l) => !l.planned && !l.line), open = [...Game.unshut], lie = Net.runs.map((r) => r.heap && Math.ceil(r.heap.left)); Net.lifts[hit].hit = Game.day;
  Game.time = DAY_START; boot(copy(Game.serialize())); assert.deepEqual(copy(Game.guards), guards); assert.equal(Game.gotGuards, 0); assert.deepEqual(copy(Game.shoot), { auto: false, at: 60 }); assert.deepEqual([...Game.unshut], open);
  assert.deepEqual(Net.runs.map((r) => r.heap && r.heap.left), lie.map((x) => x || undefined)); assert.equal(Net.lifts[hit].shut, DAY_END, 'a lift that was hit stands still after a reload too');
  for (let i = 0; i < 50; i++) Game.step(3); assert.ok(Game.cats.some((c) => c.dig), 'the groomers are on their way again');      // and the game goes on
  Game.endDay(); assert.ok(Game.cats.some((c) => c.late)); const out = Groom.tonight().teams.flatMap((t) => t.cats); assert.ok(out.every((c) => !c.late)); const before = Net.runs.reduce((a, r) => a + (r.heap ? r.heap.left : 0), 0);
  Game.nextWeather = { ...Game.weather, fresh: 0, wind: 0 }; Game.pack = 0; Game.nextDay(); assert.ok(Net.runs.reduce((a, r) => a + (r.heap ? r.heap.left : 0), 0) < before - 5e4); assert.ok(Game.cats.every((c) => !c.late));
  Game.guards = []; Avalanche.fit(); Game.pack = 0; Game.swept.clear(); toasts.length = 0; Game.weather = { ...Game.weather, fresh: 90, wind: 20 }; Math.random = () => 0;
  try { Avalanche.night(); assert.ok(toasts.some((t) => /came down/.test(t))); assert.ok(Avalanche.slopes().every((s) => !Avalanche.harms(Avalanche.slide(s)))); } finally { Math.random = real; }
});

test('snow melts where it is mild, thin pistes close, and an older save starts with enough of it and with no machines', () => {
  boot(sample().save);
  const { Snow, Avalanche, WEATHER, DAY_START, DAY_END, BARE, FIRST } = vm.runInThisContext('({ Snow, Avalanche, WEATHER, DAY_START, DAY_END, BARE, FIRST })'), runs = Net.runs.filter((r) => !r.planned), low = Terrain.map.minH;
  assert.ok(Game.gotSnow && !Game.snow.guns.length && !Game.snow.ponds.length, 'nothing is given'); assert.ok(runs.every((r) => Snow.thin(r).cm >= FIRST && !r.bare));
  // every mountain has its streams, inside the map and with water in them
  for (const [key, list] of Object.entries(window.SKI_WATER)) { assert.ok(list.length > 5, key); for (const [name, b] of list) assert.ok(typeof name === 'string' && atob(b).length % 6 === 0 && atob(b).length >= 12, key); }
  assert.ok(Snow.streams.every((s) => s.pts.every((p) => p.x >= 0 && p.z >= 0 && p.x <= Terrain.W && p.z <= Terrain.D && p.q >= 1)));
  // colder higher up and at night, and a wet thermometer shows less: 13.7° at 20° and 50 % (Stull)
  Game.weather = { ...Game.weather, kind: 'sun', temp: -6, ahead: -6, tomorrow: 'sun' }; Game.nextWeather = null;
  assert.ok(Snow.air(1000, 50400) < Snow.air(0, 50400) - 4 && Snow.air(0, 93600) < Snow.air(0, 50400) - 4); assert.ok(Snow.wet(0, 50400) < Snow.air(0, 50400));
  const air = Snow.air, damp = WEATHER.sun.damp; try { Snow.air = () => 20; WEATHER.sun.damp = 50; assert.ok(Math.abs(Snow.wet(0, 50400) - 13.7) < 0.1); } finally { Snow.air = air; WEATHER.sun.damp = damp; }
  // a mild spell takes the snow in the valley and leaves it on top; what falls there is rain
  const at = (e, sun = 1) => Snow.natural(e - low, sun), was = [1300, 2500].map((e) => at(e)); Game.weather.temp = Game.weather.ahead = 6; for (let k = 0; k < 24; k++) Snow.hour(DAY_START + k * 3600);
  assert.ok(at(1300) < was[0] * 0.85 && at(2500) > was[1] * 0.9, `${was} -> ${at(1300)}, ${at(2500)}`); assert.ok(Snow.after(20, 1300 - low, 1, DAY_END, 5) < 20 && Snow.after(20, 2900 - low, 0.4, DAY_END + 28800, 5) > 20);
  // the sunny side goes first
  assert.ok(Snow.after(20, 1300 - low, 1.8, 46800, 0) < Snow.after(20, 1300 - low, 0.2, 46800, 0) - 0.1);
  // too little left: closed, nobody is sent there, and open again once there is enough
  const r = runs.reduce((a, b) => (b.b.y < a.b.y ? b : a)); r.cm.fill(BARE - 3); toasts.length = 0; Snow.check(true); assert.ok(r.bare && r.shut === Infinity && toasts.some((m) => m.includes(r.name) && /too little snow/.test(m))); assert.match(Avalanche.why(r), /Too little snow/);
  assert.ok(runs.some((x) => !x.bare && !x.shut), 'the others stay open'); r.cm.fill(BARE + 1); Snow.check(true); assert.ok(!r.bare && !r.shut);
  assert.ok(Snow.stones(r) < -3); r.cm.fill(40); assert.equal(Snow.stones(r), -0);
  // guests scrape it off, more the more of them come, and a piste cut in two or joined again keeps its snow
  Game.weather.temp = Game.weather.ahead = -15; const scraped = (n) => { r.cm.fill(40); r.passed = n; Snow.hour(DAY_START); return 40 - r.cm[0]; }; assert.ok(scraped(2000) > scraped(0) + 0.5); assert.equal(r.passed, 0);
  const long = runs.reduce((a, b) => (b.len > a.len ? b : a)); Snow.bed(long).forEach((_, i) => { long.cm[i] = 20 + i; }); long.make = true; const sum = (l) => l.reduce((a, x) => a + (Snow.bed(x).reduce((p, c) => p + c, 0) / x.cm.length) * x.path.length, 0), had = sum([long]);
  const J = Net.splitRun(long, long.dense.length >> 1), two = Net.runs.filter((x) => x.a === J || x.b === J); assert.equal(two.length, 2); assert.ok(two.every((x) => x.make) && Math.abs(sum(two) / had - 1) < 0.06); assert.ok(Snow.bed(two[1])[0] !== Snow.bed(two[0])[0]);
  assert.ok(Net.mergeAt(J)); const one = Net.runs.filter((x) => x.make); assert.equal(one.length, 1); assert.ok(Math.abs(sum(one) / had - 1) < 0.06);
});

test('a planned reservoir costs nothing and changes nothing until it is built, then it comes with its streams', () => {
  boot(sample().save);
  const { Snow } = vm.runInThisContext('({ Snow })'), S = Game.snow; Game.money = 2e7;
  const low = Net.runs.filter((r) => !r.planned).reduce((a, b) => (b.b.y < a.b.y ? b : a)), P = low.dense[low.dense.length >> 1], ok = [];
  for (let x = P.x - 1200; x <= P.x + 1200; x += 80) for (let z = P.z - 1200; z <= P.z + 1200; z += 80) { const q = Snow.pondPlan('small', x, z); if (q.ok) ok.push(q); }
  const plan = ok.sort((a, b) => a.cost - b.cost)[0], cash = Game.money, ground = Float32Array.from(Terrain.H), others = Net.plans().length, p = Snow.plan(plan), same = () => Terrain.H.every((h, i) => h === ground[i]);
  const taps = Snow.streams.flatMap((s) => s.pts).map((q) => Snow.tapPlan(p, q.x, q.z)).filter((q) => q.ok).sort((a, b) => a.cost - b.cost), tap = taps[0]; Snow.tap(p, tap);
  assert.equal(Game.money, cash); assert.ok(same()); assert.equal(S.ponds.length, 0); assert.equal(Net.plans().length, others + 1); assert.equal(Snow.find(p.id), p); assert.equal(Snow.at(p.x, p.z), p);
  assert.match(Snow.pondPlan('small', p.x + 30, p.z).msg, /planned/); { const more = Snow.tapPlan(p, tap.x, tap.z); assert.ok(!more.ok || more.take <= tap.q / 2 - tap.take + 0.1, 'its own planned intake counts'); }
  // machines take no water from it, and it is still there after loading
  Snow.hour(0); assert.equal(p.water, 0); const saved = copy(Game.serialize()); boot(saved); const q = Game.snow.plans[0]; assert.deepEqual([q.x, q.z, q.size, q.taps.length], [p.x, p.z, 'small', 1]); assert.ok(same());
  // building it asks for all the money at once, or does nothing
  const c = Net.planCost(q); assert.ok(c.ok && Math.abs(c.total - plan.cost - tap.cost) < 2); Game.money = c.total - 1; assert.match(Net.confirmPlan(q).msg, /Not enough money/); assert.equal(Game.snow.plans.length, 1);
  Game.money = 2e7; const r = Net.confirmPlan(q); assert.ok(r.ok); assert.ok(Math.abs(r.cost - c.total) < 2 && Math.abs(2e7 - Game.money - c.total) < 2); assert.deepEqual([Game.snow.plans.length, Game.snow.ponds.length, Game.snow.ponds[0].taps.length], [0, 1, 1]); assert.ok(!same());
  // what gets in its way is named; deleting a plan gives nothing back
  const far = ok.find((o) => Math.hypot(o.x - p.x, o.z - p.z) > 500), w = Snow.plan(far); Snow.dig(Snow.pondPlan('small', far.x, far.z, w)); assert.match(Net.confirmPlan(w).msg, /in the way/); const left = Game.money; Snow.remove(w); assert.deepEqual([Game.money, Game.snow.plans.length], [left, 0]);
});

test('a reservoir fills from its stream, and bought machines make snow with its water when it is cold', () => {
  boot(sample().save);
  const { Snow, Piste, GUNS, PONDS, DAY_START, DAY_END, SNOW_WATER, INTAKE_COST, PUMP } = vm.runInThisContext('({ Snow, Piste, GUNS, PONDS, DAY_START, DAY_END, SNOW_WATER, INTAKE_COST, PUMP })'), S = Game.snow;
  Game.money = 2e7; const runs = Net.runs.filter((r) => !r.planned), low = runs.reduce((a, b) => (b.b.y < a.b.y ? b : a)), P = low.dense[low.dense.length >> 1], tries = [];
  for (let x = P.x - 1200; x <= P.x + 1200; x += 80) for (let z = P.z - 1200; z <= P.z + 1200; z += 80) tries.push(Snow.pondPlan('small', x, z));
  const plans = tries.filter((p) => p.ok).sort((a, b) => a.cost - b.cost); assert.ok(plans.length > 5); assert.ok(tries.some((p) => /steep/.test(p.msg)) && !Snow.pondPlan('small', P.x, P.z).ok, 'not on a piste');
  // dug: water in the middle would be 6 m deep, the crest is level all round, and earth is moved rather than carried away
  const plan = plans[0], cash = Game.money, H0 = Float32Array.from(Terrain.H), pond = Snow.dig(plan), T = PONDS.small, h = (u, v) => Terrain.height(pond.x + pond.ux * u - pond.uz * v, pond.z + pond.uz * u + pond.ux * v);
  assert.equal(Game.money, cash - plan.cost); assert.ok(Math.abs(h(0, 0) - (pond.y - T.deep)) < 0.7, `${h(0, 0)} ${pond.y}`); for (const v of [-T.r - 3, T.r + 3]) assert.ok(Math.abs(h(0, v) - pond.y) < 1, `crest ${h(0, v)} ${pond.y}`); assert.ok(Math.abs(h(T.long / 2 + T.r + 3, 0) - pond.y) < 1);
  assert.ok([...plan.changes.values()].reduce((a, v) => a + v, 0) < plan.changes.size * 0.3); assert.equal(pond.water, 0); assert.equal(Snow.level({ ...pond, water: 0 }) < 0.01 && Math.abs(Snow.level({ ...pond, water: T.m3 }) - (T.deep - 1)) < 0.01, true);
  // nothing else is built into it
  assert.equal(Piste.taken()[Math.round(pond.z / Terrain.cell) * Terrain.nx + Math.round(pond.x / Terrain.cell)], 3); assert.match(Net.flattenPlan(Net.flattenOp([{ x: pond.x, z: pond.z }], pond.y, 40, 'raise', 5)).msg, /reservoir/); assert.ok(!Snow.pondPlan('small', pond.x + 30, pond.z).ok);
  // no stream, no water; with one it fills slowly, and never more than half of the stream is taken
  Snow.hour(DAY_START); assert.equal(pond.water, 0); const taps = Snow.streams.flatMap((s) => s.pts).map((q) => Snow.tapPlan(pond, q.x, q.z)).filter((t) => t.ok).sort((a, b) => a.cost - b.cost), tap = taps[0]; assert.ok(tap.take <= tap.q / 2 + 0.05 && tap.cost > INTAKE_COST); assert.ok(!Snow.tapPlan(pond, pond.x + 1, pond.z).ok || Snow.stream(pond.x, pond.z));
  const paid = Game.money; Snow.tap(pond, tap); assert.equal(Game.money, paid - tap.cost); Snow.hour(DAY_START); assert.ok(Math.abs(pond.water - tap.take * 3.6) < 0.5); { const more = Snow.tapPlan(pond, tap.x, tap.z); assert.ok(!more.ok || more.take <= tap.q / 2 - tap.take + 0.1); }
  pond.water = 1e9; Snow.hour(DAY_START); assert.ok(pond.water <= 1e9); pond.water = 6000;
  // machines stand beside a piste, and are paid for with the pipe to them
  const d = low.path.length / 2, q = low.path.at(d, {}), spot = Snow.spot(q.x - q.dz * 20, q.z + q.dx * 20); assert.ok(spot.ok, spot.msg); assert.ok(!Snow.spot(pond.x, pond.z).ok || Snow.spot(pond.x, pond.z).r); assert.ok(runs.every((r) => r.dense.every((p) => Math.hypot(p.x - spot.x, p.z - spot.z) > r.width / 2)), 'beside it, not on it');
  const quote = Snow.quote('titan', [spot]), money = Game.money; assert.ok(quote.cost > GUNS.titan.cost); Snow.buy(quote); const g = S.guns[0]; assert.equal(Game.money, money - quote.cost); assert.equal(g.pond, pond.id); assert.ok(Snow.feeds(g).some((f) => f.r === low) && Math.abs(Snow.feeds(g).reduce((a, f) => a + f.w, 0) - 1) < 1e-9);
  // it runs only when it is cold enough, at night, where the player wants snow and too little lies, and while there is water
  const cold = (t) => { Game.weather = { ...Game.weather, kind: 'sun', temp: t, ahead: t, tomorrow: 'sun' }; Game.nextWeather = null; }, night = DAY_END + 14400, bed = () => runs.reduce((a, r) => a + r.cm.reduce((p, c) => p + c, 0), 0), work = (t = night) => { for (const r of runs) Snow.bed(r).fill(25); Snow.work(t); return g.out; };
  cold(-9); assert.equal(work(), 0, 'not switched on'); assert.match(Snow.state(g)[0], /not switched on/); low.make = true; for (const r of runs) if (Snow.feeds(g).some((f) => f.r === r)) r.make = true;
  const before = [pond.water, S.bill, S.made]; assert.ok(work() > 40); const made = g.out; assert.ok(Math.abs(before[0] - pond.water - made * SNOW_WATER) < 0.01); assert.ok(S.bill > before[1] + 4 && Math.abs(S.made - before[2] - made) < 1e-6); assert.ok(bed() > runs.reduce((a, r) => a + r.cm.length * 25, 0) + 1);
  assert.equal(work(DAY_START + 7200), 0, 'by day it stands still'); S.day = true; assert.ok(work(DAY_START + 7200) > 0); assert.ok(Snow.noise(low) < 0); S.day = false; assert.ok(work() > 0); cold(6); assert.equal(work(), 0, 'too warm'); cold(-9);
  pond.water = 0; assert.equal(work(), 0, 'no water'); assert.match(Snow.state(g)[0], /empty/); pond.water = 6000; S.target = 24; assert.equal(work(), 0, 'enough lies there'); S.target = 40; low.make = false; for (const r of runs) r.make = false; S.auto = true; assert.equal(work(), 0); for (const r of runs) r.cm.fill(12); Snow.work(night); assert.ok(g.out > 0, 'by itself where little is left, if the player wants that'); S.auto = false;
  // more machines than one pump feeds: the thinnest places first
  const more = []; for (let s = 40; s < low.path.length - 40 && more.length < 5; s += 90) { const p = low.path.at(s, {}), o = Snow.spot(p.x - p.dz * 20, p.z + p.dx * 20); if (o.ok && more.every((m) => Math.hypot(m.x - o.x, m.z - o.z) > 20)) more.push(o); }
  Snow.buy(Snow.quote('tr10', more)); cold(-20); low.make = true; for (const r of runs) Snow.bed(r).fill(25); pond.water = 6000; Snow.work(night); assert.ok(S.guns.reduce((a, x) => a + x.out, 0) * SNOW_WATER <= PUMP * 3.6 + 0.01); const one = S.guns.reduce((a, x) => a + x.out, 0); Snow.addPump(pond); for (const r of runs) r.cm.fill(25); Snow.work(night); if (S.guns.length > 3) assert.ok(S.guns.reduce((a, x) => a + x.out, 0) > one + 1);
  // the Snowfactory needs neither cold nor reservoir
  cold(8); Snow.buy(Snow.quote('factory', [{ ...spot, x: spot.x + 12 }])); const f = S.guns[S.guns.length - 1]; for (const r of runs) { r.make = true; r.cm.fill(25); } Snow.work(night); assert.ok(f.out > 8 && f.pond === undefined);
  // a night comes out the same, whether it is watched hour by hour or skipped, and the morning tells what was made
  cold(-9); const start = copy(Game.serialize()), sleep = (steps) => { boot(copy(start)); cold(-9); Game.nextWeather = { ...Game.weather, fresh: 4 }; Game.night = true; for (const t of steps) Snow.until(t); Snow.until(DAY_START + 86399); Game.night = false; return JSON.stringify([Net.runs.map((r) => [...Snow.bed(r)]), Game.snow.ponds[0].water, Game.snow.bill]); };
  const quick = sleep([]); assert.equal(sleep([DAY_END, DAY_END + 1800, DAY_END + 9000, DAY_END + 20000]), quick);
  // all of it is kept in the save, and what is removed pays half back and puts the ground back
  const kept = copy(Game.serialize()); boot(copy(kept)); assert.ok(!Game.gotSnow); assert.deepEqual(copy(Game.serialize()).snow, kept.snow); assert.deepEqual(copy(Game.serialize()).runs.map((r) => [r.cm, r.make]), kept.runs.map((r) => [r.cm, r.make]));
  const p = Game.snow.ponds[0], gun = Game.snow.guns[0], m0 = Game.money; Snow.remove(gun); assert.equal(Game.money, m0 + gun.cost / 2); const m1 = Game.money; Snow.remove(p); assert.ok(Math.abs(Game.money - m1 - p.cost / 2 - p.taps[0].cost / 2) < 1); assert.ok(Game.snow.guns.every((x) => x.pond === undefined));
  assert.ok(Math.abs(Terrain.height(p.x, p.z) - (() => { const k = Math.round(p.z / Terrain.cell) * Terrain.nx + Math.round(p.x / Terrain.cell); return H0[k]; })()) < 3, 'the ground is back');
});

test('a T-bar at real size is the one drawn 2.5 to the metre, shrunk, and its riders\' track has ground all the way', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts, LIFT_TYPES } = vm.runInThisContext('({ Lifts, LIFT_TYPES })'), k = Lifts.real, T = LIFT_TYPES.tbar;
  assert.ok(k < 1);
  const lifts = bentBar(0.35);
  const read = (s) => lifts.flatMap((l) => {
    const out = [l.upPath, l.downPath, l.ropeUp].flatMap((p) => p.pts).concat(l.profileP.prof.map((p) => ({ x: p.s, y: p.y, z: 0 }))).flatMap((p) => [p.x * s, p.y * s, p.z * s]), v = new THREE.Vector3();
    l.vis.updateMatrixWorld(true);                       // and the steelwork
    l.vis.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !m.userData.track) { const a = m.geometry.attributes.position; out.push(a.count); for (let i = 0; i < a.count; i += 5) out.push(...v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).multiplyScalar(s).toArray()); } });
    return out;
  });
  // one pylon of every kind, and a wedge
  const own = lifts.map((l) => ({ towers: T.pylons.map((type, i) => ({ s: (l.profileP.hl * (i + 1)) / (T.pylons.length + 1), h: 11 + (i % 4), type })), wedge: l.profileP.hl / (T.pylons.length + 1) }));
  const build = (s) => lifts.forEach((l, i) => { Object.assign(l, { customTowers: own[i].towers.map((t) => ({ ...t, s: t.s / s })), wedges: [own[i].wedge / s] }); Lifts.build(l); });
  build(1);
  for (const l of lifts) assert.ok(l.track.tracks.flat().every((p) => Number.isFinite(p.y)), 'track heights');
  const real = read(1), { height: h, slope } = Terrain, { maxSpan, towerGap } = T;
  try {                                                // the same, in a world magnified 1 / k times
    Lifts.real = 1; T.maxSpan /= k; T.towerGap /= k; const big_ = (x, z) => h.call(Terrain, x * k, z * k) / k; Terrain.height = big_;
    Terrain.slope = (x, z) => { Terrain.height = h; const r = slope.call(Terrain, x * k, z * k); Terrain.height = big_; return r; };
    for (const n of Net.nodes) { n.x /= k; n.y /= k; n.z /= k; }
    build(k);
    const big = read(k);
    assert.equal(big.length, real.length);
    assert.ok(big.every((v, i) => Math.abs(v - real[i]) < 1e-6), 'ropes, tracks, pylons and steelwork');
  } finally { Lifts.real = k; Object.assign(Terrain, { height: h, slope }); Object.assign(T, { maxSpan, towerGap }); }
});

test('a lodge or village sits on its own ground from the moment it is placed', () => {
  boot(sample().save);
  const make = vm.runInThisContext('makeNodeVisual'), spot = Net.nodes.find((n) => n.base);
  const bounds = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return [...b.min.toArray(), ...b.max.toArray()].map((v) => v.toFixed(3)).join(); };
  const nodes = [...Net.nodes.filter((n) => n.base), Net.addNode(spot.x + 120, spot.z + 90, { base: true, name: 'new' })];
  assert.ok(nodes.length > 1);
  for (const n of nodes) assert.equal(bounds(n.vis), bounds(make(n)), n.name);
});

test('a curve pylon with rows of small wheels turns the line by 15 degrees at most', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts } = vm.runInThisContext('({ Lifts })'), [low] = bentBar(0.4), pts = Net.linePoints(low);
  assert.ok(Lifts.sharpest(pts) > 15 && Lifts.maxBend(low.T, 'rows') === 15 && Lifts.maxBend(low.T, 'whirl') === low.T.maxBend);
  for (const ways of [[1], [-1], [1, -1]]) assert.deepEqual(Lifts.sides(low.T, ways, 'rows'), { swap: false, mixed: false }, 'turns either way with the cables as they are');
  const [a, b] = [0.2, 0.33].map((t) => Lifts.sharpest([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100 + 100 * Math.cos(t), z: 100 * Math.sin(t) }]));
  assert.ok(Math.abs(a - 11.46) < 0.1 && Math.abs(b - 18.9) < 0.1);
  Net.remove(Net.lineOf(low)[1]);
  Net.remove(Net.lineOf(low)[0]);
  const [x, top] = bentBar(0.05, (l) => Lifts.sharpest(Net.linePoints(l)) < 14); Lifts.setBend(x, 'rows');
  const pts2 = Net.linePoints(x), [, mid, end] = pts2, was = x.dir, side = Math.sign(was.ux * top.dir.uz - was.uz * top.dir.ux);
  const turned = (by) => { const dx = end.x - mid.x, dz = end.z - mid.z, c = Math.cos(by * side), s = Math.sin(by * side); return { x: mid.x + dx * c - dz * s, z: mid.z + dx * s + dz * c, node: end.node }; };
  const bad = (by) => Net.linePlan(x, [pts2[0], mid, turned(by)]).bad.map((b) => b.msg).join('|');
  assert.match(bad(0.35), /Turns \d+° \(max 15°\)/);
  assert.doesNotMatch(bad(0), /\(max 15°\)/);
});

test('the wheels on a lift are drawn when it is looked at from beside it, and only then', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts } = vm.runInThisContext('({ Lifts })'), n = Net.nodes.find((x) => x.base);
  for (const type of ['tbar', 'gondola']) {
    let plan = null;
    for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.2) plan = Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 500, z: n.z + Math.sin(a) * 500 });
    const l = Net.buildLift(plan), p = l.upPath.pts[Math.floor(l.upPath.pts.length / 2)];
    assert.ok(Math.hypot(p.x, p.z) > 2000, 'far from the map corner, where the old test of distance happened to work');
    const drawn = (dx) => { Lifts.eye = new THREE.Vector3(p.x + dx, p.y, p.z); Game.render(); return l.spin.filter((s) => s.items.every((it) => it.R < 1 && !it.way)).reduce((a, s) => a + s.mesh.count, 0); };
    assert.ok(drawn(0) > 20, `${type}: no wheels beside it`);
    assert.equal(drawn(3000), 0, `${type}: wheels drawn 3 km off`);
    Lifts.eye = null; Net.remove(l);
  }
});

test("a saved T-bar with lattice-truss pylons, no longer offered, gets the lattice T-pylon at no charge", () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(save); Game.money = 1e9;
  const { Lifts } = vm.runInThisContext('({ Lifts })'), n = Net.nodes.find((x) => x.base);
  let plan = null;
  for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.2) plan = Net.liftPlan('tbar', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 400, z: n.z + Math.sin(a) * 400 });
  const l = Net.buildLift(plan), data = copy(Game.serialize());
  const old = data.lifts.find((x) => x.type === 'tbar');
  old.opt.pylon = 'lattice';
  old.towers = l.profileP.prof.slice(1, -1).map((p, i) => ({ s: +p.s.toFixed(1), h: 10, ...(i ? {} : { type: 'lattice' }) }));
  boot(copy(data));
  const [x] = Net.lifts, money = Game.money;
  assert.equal(money, data.money); assert.equal(Lifts.pylonType(x), 'tbarSlimMast'); assert.equal(x.customTowers[0].type, 'tbarSlimMast');
  assert.ok(!x.T.pylons.includes('lattice'));
});

test("a split T-bar: the way down is one straight rope of its own, paid for, its strip cleared, clear of the riders and the steel", () => splitClear('splitMast'));
test('a split T-bar with arched portals over the riders\' rope alone: the same', () => splitClear('splitArch'));
test('a split T-bar with old one-armed steel masts: the same', () => splitClear('splitOld'));
function splitClear(pylon) {
  const save = sample().save; save.lifts = []; save.runs = [];
  for (const turn of [0.35, -0.35, 0.5]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    let [low, high] = bentBar(turn, (l, h) => ![l, h].some((x) => x.issues.some((m) => /^Too steep/.test(m))));
    const money = Game.money, cost = [low.cost, high.cost], what = `${pylon}, turn ${turn}`, k = scaleOf(low);
    assert.equal(Lifts.setBend(low, 'split'), true);
    const extra = low.cost + high.cost - cost[0] - cost[1];
    assert.ok(extra > 0 && low.retTowers + high.retTowers >= 2, `${what}: ${extra} for ${low.retTowers + high.retTowers} pylons`);
    assert.ok(Math.abs(money - Game.money - extra) < 0.01, `${what}: paid`);
    assert.equal(Lifts.stationStyle(low), 'legs');
    assert.deepEqual(low.issues.concat(high.issues).filter((m) => /way down/.test(m)), [], what);
    if (pylon !== 'splitMast') { const m = Game.money, r = Net.setPylonStyle(low, pylon); assert.ok(r.ok && r.charge > 0 && Math.abs(m - Game.money - r.charge) < 0.01, `${what}: ${r.msg}`); }
    for (const x of [low, high]) assert.equal(Lifts.pylonType(x), pylon, what);
    const down = dense([...high.downPath.pts, ...low.downPath.pts].map((p) => new THREE.Vector3(p.x, p.y, p.z))), A = down[0], B = down[down.length - 1], L = Math.hypot(B.x - A.x, B.z - A.z);
    assert.ok(Math.hypot(high.downPath.pts.at(-1).x - low.downPath.pts[0].x, high.downPath.pts.at(-1).z - low.downPath.pts[0].z) < 0.01, `${what}: the rope meets`);
    for (const p of down) assert.ok(Math.abs((p.x - A.x) * (B.z - A.z) - (p.z - A.z) * (B.x - A.x)) / L < 0.05, `${what}: the way down is straight`);
    for (const x of [low, high]) assert.equal(Terrain.treesNear(x.retLine, 1.5 * k / 0.4).length, 0, `${what}: trees on the way down`);
    // the empty bars: never over the riders' track, never in the snow or the steel
    const open = down.filter((p) => Math.hypot(p.x - A.x, p.z - A.z) > 6 && Math.hypot(p.x - B.x, p.z - B.z) > 6);
    const up = dense([...low.ropeUp.pts, ...high.ropeUp.pts].map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    for (const p of open) {
      assert.ok(!up.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.8 * k), `${what}: an empty bar over the riders`);
      assert.ok(p.y - Terrain.height(p.x, p.z) > 5.4 * k, `${what}: an empty bar in the snow`);
    }
    const tris = steelOf([low, high], () => true), ray = new THREE.Ray(), hit = new THREE.Vector3(), nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L;
    for (const p of open) {
      const y = p.y - 5 * k, from = new THREE.Vector3(p.x - nx * 1.4 * k, y, p.z - nz * 1.4 * k), dir = new THREE.Vector3(nx, 0, nz);
      ray.set(from, dir);
      assert.ok(!closeTo(tris, from, from.clone().addScaledVector(dir, 2.8 * k)).some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(from) <= 2.8 * k), `${what}: an empty bar in the steel at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    }
    for (const x of [low, high]) assert.ok(!riderBlocked(tris, trackPoints(x.upPath, 6, x.upPath.length - 6)), `${what}: steel on the riders' track`);
    // the hangers on both ropes pass every mast and both portals
    low.opt.open = high.opt.open = true;
    const stands = [low, high].flatMap((x) => x.profileP.prof.slice(1, -1).map((q) => ({ x: x.a.x + x.dir.ux * q.s, z: x.a.z + x.dir.uz * q.s })));
    for (const x of [low, high]) for (const p of x.retLine) stands.push(p);
    for (const [n, o] of [[low.a, -1], [high.b, 1]]) for (const m of [0, 6 * k]) { const d = o < 0 ? low.dir : high.dir; stands.push({ x: n.x + o * d.ux * m, z: n.z + o * d.uz * m }); }      // both stations: the column, and the stand under the wheel
    const by = (p) => stands.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 4);
    const hits = struck([low, high], by, Math.ceil(150 / k), (x, i) => { x.dist = 1000 + i * 0.16 * k; }, TBAR_LINES(), ['spoked', 'sheave', 'groove', 'mat']);
    assert.deepEqual([...hits], [], `${what}: the hangers`);
    // saved and loaded as it is, and nothing charged again
    const a = copy(Game.serialize()), before = [low.cost, high.cost, low.retTowers, high.retTowers];
    boot(a);
    [low, high] = Net.lifts.filter((l) => l.type === 'tbar');
    for (const x of [low, high]) assert.equal(Lifts.pylonType(x), pylon, `${what}: loaded`);
    assert.deepEqual([low.cost, high.cost, low.retTowers, high.retTowers], before, what);
    assert.equal(Game.money, a.money, what);
    // and back: the money comes back with it
    Game.money = 1e9;
    assert.equal(Lifts.setBend(low, 'whirl'), true);
    assert.ok(Math.abs(Game.money - 1e9 - extra) < 0.01 && !low.retLine && !low.retTowers, `${what}: given back`);
  }
  // without the money for it, nothing changes
  boot(copy(save)); Game.money = 1e9;
  const [low] = bentBar(0.35), was = Lifts.bendStyle(low);
  Game.money = 100;
  assert.equal(Lifts.setBend(low, 'split'), false);
  assert.deepEqual([Lifts.bendStyle(low), Game.money, !!low.retLine], [was, 100, false]);
}

test('a split T-bar has pylon styles of its own: others chosen before stay out of it, a straight one keeps the usual ones, and changing back costs nothing twice', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  boot(copy(save)); Game.money = 1e9;
  const { Lifts } = vm.runInThisContext('({ Lifts })'), [low, high] = bentBar(0.35);
  assert.ok(Net.setPylonStyle(low, 'tbarArch').ok);
  Lifts.setBend(low, 'split');
  assert.deepEqual([low, high].map((x) => Lifts.pylonType(x)), ['splitMast', 'splitMast'], 'an old save with another style looks as before');
  assert.ok(Net.setPylonStyle(low, 'splitArch').ok);
  const m = Game.money; Net.setPylonStyle(low, 'splitArch');
  assert.equal(Game.money, m, 'the same again is free');
  Net.remove(high);
  assert.ok(low.T.pylons.includes(Lifts.pylonType(low)), 'straight: a two-rope pylon');
  Lifts.setBend(low, 'whirl');
  assert.ok(low.T.pylons.includes(Lifts.pylonType(low)));
});

test('a split T-bar with two bends the same way, to the right and to the left: one straight way down, and a section taken off gives its share back', () => {
  for (const way of [1, -1]) {
    const { Lifts } = vm.runInThisContext('({ Lifts })');
    const save = sample().save; save.lifts = []; save.runs = [];
    boot(copy(save)); Game.money = 1e9;
    const P = (m) => ({ x: m.x, z: m.z, node: m });
    let line = null;
    for (let turn = 0.3; !line && turn < 0.4; turn += 0.03) {
      boot(copy(save)); Game.money = 1e9;
      const [low, high] = bentBar(way * turn, (l, h) => {
        const at = Math.atan2(h.dir.uz, h.dir.ux) + way * turn, q = Net.liftPlan('tbar', P(h.b), { x: h.b.x + Math.cos(at) * 250, z: h.b.z + Math.sin(at) * 250 });
        return q.ok && !!q.joinWith;
      });
      const at = Math.atan2(high.dir.uz, high.dir.ux) + way * turn, top = Net.buildLift(Net.liftPlan('tbar', P(high.b), { x: high.b.x + Math.cos(at) * 250, z: high.b.z + Math.sin(at) * 250 }));
      line = [low, high, top];
    }
    const [low, , top] = line;
    assert.equal(Net.lineOf(low).length, 3);
    assert.deepEqual(Lifts.bendWays([low.a, ...line.map((x) => x.b)]), [way, way]);      // (1: to the right)
    const cost = line.reduce((v, x) => v + x.cost, 0), money = Game.money;
    assert.equal(Lifts.setBend(low, 'split'), true);
    assert.ok(Math.abs(line.reduce((v, x) => v + x.cost, 0) - cost - (money - Game.money)) < 0.01, 'paid');
    const down = [...line].reverse().flatMap((x) => x.downPath.pts), A = down[0], B = down[down.length - 1], L = Math.hypot(B.x - A.x, B.z - A.z);
    for (const p of down) assert.ok(Math.abs((p.x - A.x) * (B.z - A.z) - (p.z - A.z) * (B.x - A.x)) / L < 0.05, 'the way down is straight');
    for (const [a, b] of [[line[2], line[1]], [line[1], line[0]]]) assert.ok(Math.hypot(a.downPath.pts.at(-1).x - b.downPath.pts[0].x, a.downPath.pts.at(-1).z - b.downPath.pts[0].z) < 0.01, 'the rope meets');
    const drawn = () => { let n = 0; for (const x of line) x.vis.traverse((o) => { if (o.geometry) n += o.geometry.attributes.position.count; }); return n; };
    const bare = drawn();
    const redraw = () => { Net.version++; Net.drawRuns(); };
    Net.runs.push({ planned: false, dense: down, width: 20 });
    redraw();
    assert.ok(drawn() > bare, 'a piste beside the way down puts pads on its pylons');
    Net.runs.pop();
    redraw();
    assert.equal(drawn(), bare, 'and they go when the piste does');
    Net.remove(top);
    for (const x of Net.lineOf(low)) assert.ok(Math.abs((x.retPaid || 0) - (x.retCost || 0)) < 0.01, 'what is paid follows what stands');
    assert.equal(Lifts.sides(low.T, [1, -1], 'split').mixed, true, 'bends both ways are refused');
  }
});

test('a split T-bar: the player places and takes away pylons under the empty rope, pays and gets the money back, and they are saved', () => {
  const { Lifts } = vm.runInThisContext('({ Lifts })'), save = sample().save; save.lifts = []; save.runs = [];
  boot(copy(save)); Game.money = 1e9;
  const [low] = bentBar(0.35);
  assert.equal(Lifts.setBend(low, 'split'), true);
  const all = () => Net.lineOf(low).reduce((v, x) => v + x.retTowers, 0), down = () => Net.lineOf(low).flatMap((x) => x.retLine);
  const L = Math.hypot(down().at(-1).x - down()[0].x, down().at(-1).z - down()[0].z), n = all(), money = Game.money;
  Net.toggleDownPylon(low, L * 0.4);
  assert.equal(Net.head(low).opt.ret.length, 1);
  assert.ok(all() >= n && Game.money <= money, `${all()} pylons of ${n}`);
  const placed = all(), paid = money - Game.money;
  boot(copy(Game.serialize()));
  const again = Net.lifts[0];
  assert.deepEqual(Net.head(again).opt.ret, [+(L * 0.4).toFixed(1)], 'saved');
  assert.equal(Net.lineOf(again).reduce((v, x) => v + x.retTowers, 0), placed, 'and built again');
  const m1 = Game.money;
  Net.toggleDownPylon(again, L * 0.4 + 3);
  assert.deepEqual(Net.head(again).opt.ret, []);
  assert.equal(Net.lineOf(again).reduce((v, x) => v + x.retTowers, 0), n);
  assert.ok(Math.abs(Game.money - m1 - paid) < 0.01, 'paid back');
});

test('a run joined back at an idle junction keeps how worn and snowed on it was, and stays natural', () => {
  boot(sample().save);
  const r = Net.runs.filter((x) => !x.planned).sort((a, b) => b.len - a.len)[0];
  Object.assign(r, { wear: 0.6, cover: 0.3, skied: 7, natural: true });
  const m = Net.mergeAt(Net.splitRun(r, Math.floor(r.dense.length / 2)));
  assert.ok(m, 'joined');
  assert.deepEqual([+m.wear.toFixed(3), +m.cover.toFixed(3), m.skied, m.natural], [0.6, 0.3, 7, true]);
});

test('a Poma\'s floating return wheel is held in line with the rope: the cable runs from it to the mast and straight down to the block', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const { Lifts } = vm.runInThisContext('({ Lifts })'), tube = Lifts._tube;
  for (const style of ['tatra', 'steep', 'modern']) {
    boot(copy(save)); Game.money = 1e9;
    const n = Net.nodes.find((x) => x.base); let plan = null;
    for (let a = 0; a < 6.28 && !(plan && plan.ok); a += 0.2) plan = Net.liftPlan('poma', { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * 400, z: n.z + Math.sin(a) * 400 });
    const l = Net.buildLift(plan), lines = [], held = Lifts._floatingWheel;
    let on = false;
    Lifts._tube = function (p, k, F, a, b, r) { if (on && k === 'dark' && r === 0.05) lines.push([a, b]); return tube.call(this, p, k, F, a, b, r); };
    Lifts._floatingWheel = function (...v) { on = true; held.apply(this, v); on = false; };
    try { Lifts.setStyle(l, style); } finally { Lifts._tube = tube; Lifts._floatingWheel = held; }
    assert.ok(lines.length > 20, style);
    for (let i = 1; i < lines.length; i++) assert.ok(Math.hypot(...lines[i][0].map((v, k) => v - lines[i - 1][1][k])) < 1e-6, `${style}: one cable without a gap`);
    const turn = ([a, b], [c, d]) => new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).angleTo(new THREE.Vector3(...d).sub(new THREE.Vector3(...c)));
    for (let i = 1; i < lines.length; i++) assert.ok(turn(lines[i - 1], lines[i]) < 0.35, `${style}: it leaves the pulleys without a kink (${turn(lines[i - 1], lines[i]).toFixed(2)} at ${i})`);
    const [a, b] = lines[lines.length - 1];
    assert.ok(Math.abs(a[2] - b[2]) < 1e-6 && a[1] - b[1] > 2, `${style}: straight down to the block`);
  }
});

test('a Poma\'s top wheel lies in the plane of its ropes, platters go round it without touching anything, and its block rises with the riders', () => {
  const save = sample().save; save.lifts = []; save.runs = [];
  const { Lifts } = vm.runInThisContext('({ Lifts })'), tilts = [];
  for (const [type, style, a, D] of [['poma', 'tatra', 6.2, 400], ['poma', 'steep', 2.6, 300], ['poma2', 'tatra', 4.2, 400], ['poma2', 'steep', 1.05, 500]]) {
    boot(copy(save)); Game.money = 1e9; Game.time = 10 * 3600; Game.gale = () => 5; Game.speed = 1 / 300;
    const what = `${type} ${style}`, n = Net.nodes.find((x) => x.base), l = Net.buildLift(Net.liftPlan(type, { x: n.x, z: n.z, node: n }, { x: n.x + Math.cos(a) * D, z: n.z + Math.sin(a) * D }));
    Lifts.setStyle(l, style); l.opt.open = true; tilts.push(l.topTilt);
    const k = scaleOf(l), near = (p) => Math.hypot(p.x - l.b.x, p.z - l.b.z) < 14 * k;
    // the rope runs on the wheel's rim all the way round
    l.vis.updateMatrixWorld(true);
    const wheel = l.spin.find((s) => s.key === 'flat' && s.items.some((it) => near(new THREE.Vector3().setFromMatrixPosition(inWorld(s.mesh, it.base)))));
    const loop = l.loops.top.slice(1, -1).map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const fit = Math.min(...wheel.items.map((it) => { const W = inWorld(wheel.mesh, it.base), c = new THREE.Vector3().setFromMatrixPosition(W), axle = new THREE.Vector3().setFromMatrixColumn(W, 0).normalize(); return Math.max(...loop.map((p) => { const d = p.clone().sub(c), h = d.dot(axle); return Math.hypot(h, d.addScaledVector(axle, -h).length() - it.R * k); })); }));
    assert.ok(fit < 0.05, `${what}: the rope leaves the rim by ${fit.toFixed(2)} m`);
    const turn = Lifts.pomaLoop(l); l.dist = 1e5; l.fleet = 9999; l.launch = []; l.carriers = [];
    for (let q = 0; q < turn.up + turn.down + 2 * turn.turn; q += 1.7 * k) l.launch.push(l.dist - q);
    assert.deepEqual([...struck([l], near, 12, (x, i) => { x.dist = 1e5 + i * 0.16 * k; })], [], what);
    l.launch = [];
    const at = () => l.blocks.map((b) => b.block.position.y * k), low = at();
    l.carriers = []; for (let d = 1; d < l.upPath.length; d += Lifts.speed(l) * Lifts.interval(l)) l.carriers.push({ d, riders: Array.from({ length: l.T.seats }, () => ({ state: 'lift', skill: 1, look: 0.5, happy: 80, edge: l })) });
    for (let i = 0; i < 200; i++) Lifts.moveBlocks(l);
    assert.ok(at().every((y, i) => y > low[i] + 0.4 && y <= 0.5), `${what}: lifted ${at()}`);
    assert.equal(l.blocks.length, type === 'poma2' ? 2 : 1);
  }
  assert.ok(Math.max(...tilts) > 0.1, `tilts ${tilts}`);
});

test('the garage can show every pylon, curve pylon, chair and cabin the game has, in a world of its own', () => {
  vm.runInThisContext(read('js/garage.js'), { filename: 'js/garage.js' });
  const { Garage, LIFT_TYPES } = vm.runInThisContext('({ Garage, LIFT_TYPES })');
  Garage.world();
  const G = Garage.groups(), items = Object.values(G).flat().flatMap((g) => g.items);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const [type, T] of Object.entries(LIFT_TYPES)) {
    for (const k of T.pylons) assert.ok(items.some((i) => i.id === `${type}/${k}`), `${type} ${k}`);
    if (T.model) assert.ok(items.some((i) => i.type === type && i.kind === 'car'), `${type}: its carrier`);
  }
  for (const i of items) {
    const v = Garage.place(i), at = Math.hypot(v.at.x - 200, v.at.z - 300);
    assert.ok([v.at.x, v.at.z, v.yaw, v.top, ...v.half].every(Number.isFinite) && v.top > 1 && at > 20, i.id);
    if (i.pylon) assert.ok(v.l.profileP.prof.some((p) => { const s = p.foot != null ? p.foot : p.s; return Lifts.pylonType(v.l, p) === i.pylon && Math.hypot(v.l.a.x + v.l.dir.ux * s - v.at.x, v.l.a.z + v.l.dir.uz * s - v.at.z) < 1; }), `${i.id}: that pylon stands there`);
    if (i.bend) assert.equal(Lifts.bendStyle(v.l), i.bend);
    if (i.kind === 'car') assert.ok(v.size.y > 1 && v.size.y < 20, `${i.id}: ${v.size.y.toFixed(1)} m high`);
  }
});
