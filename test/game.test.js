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
