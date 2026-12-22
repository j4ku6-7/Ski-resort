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
for (const f of ['vendor/three.min.js', 'vendor/BufferGeometryUtils.js', 'data/ankogel.js', 'js/terrain.js', 'js/labels.js', 'js/lifts.js', 'js/game.js'])
  vm.runInThisContext(read(f), { filename: f });
const toasts = [];
globalThis.UI = { toast: (m) => toasts.push(m), daySummary() {}, gameOver() {} };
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

test('the wind is stronger at midday than in the morning', () => {
  boot(sample().save);
  const mean = (h) => { let t = 0; for (let k = 0; k < 100; k++) { Game.weather = { wind: 40, phase: k * 0.0628 }; Game.time = h * 3600; t += Game.windAt(0); } return t / 100; };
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
