'use strict';
// Avalanches: open slopes of about 35 to 50 degrees let their snow go when much has fallen. How much comes down, how far it runs and what it breaks
// follow from how deep the new snow lies. What it would reach stays closed until an exploder or the ski patrol has brought it down. Barriers hold it where it lies.

// holds: cm of loose snow it keeps in place; reach: how far round it brings the snow down (m); keeps: it catches snow that the wind carries by (see wind.js).
// dam: drawn as a line by hand. cost: of each exploder, of barriers or a fence for one square, of a dam per metre of length and m² of height; shot: of firing it once
const GUARDS = {
  bridge: { name: 'Steel snow bridges', holds: 170, cost: 55000, desc: 'Rows of steel beams across the slope hold the snow where it lies: nothing comes down, nothing has to close.' },
  net: { name: 'Snow nets', holds: 150, cost: 45000, desc: 'Steel nets on leaning posts do the same for less, and are hard to see from afar.' },
  rake: { name: 'Timber snow rakes', holds: 60, cost: 22000, desc: 'Logs on props, the old way. Cheap, but after a big storm the snow comes over the top.' },
  gazex: { name: 'Gazex exploder', reach: 90, cost: 110000, shot: 150, desc: 'A steel pipe that fires a gas mixture down at the snow, by remote control.' },
  obellx: { name: "O'Bellx exploder", reach: 65, cost: 70000, shot: 120, desc: 'A gas-filled bell on a post, set down by helicopter. For small slopes.' },
  tower: { name: 'Wyssen blasting tower', reach: 130, cost: 190000, shot: 300, desc: 'A leaning mast that lowers charges over the snow. Reaches furthest.' },
  dam: { name: 'Avalanche dam', dam: true, cost: 20, desc: 'A wall of earth and stones, drawn by hand on the ground below. At an angle it leads the snow past what lies behind it; straight across it stops small slides.' },
  fence: { name: 'Drift fence', keeps: true, cost: 35000, desc: 'Boards that catch the snow the wind carries along. Put it on the side the wind comes from, on the crest or before it: what lies behind gets less.' },
};
// the European danger scale, in plain words
const DANGER = [null, { name: 'low', css: '#8cc63f', say: 'Hardly anything can come down.' }, { name: 'moderate', css: '#e8cf00', say: 'A few steep slopes could be set off.' },
  { name: 'considerable', css: '#ff9200', say: 'Steep slopes are easily set off. A few come down by themselves.' }, { name: 'high', css: '#e0241b', say: 'Many steep slopes come down by themselves, some with a lot of snow.' },
  { name: 'very high', css: '#7a0c14', say: 'Nearly every steep slope comes down by itself, and far.' }];
const SIZES = [null, 'small', 'medium', 'large', 'very large', 'extremely large'];      // about 100, 1000, 10 000, 100 000 m³ and more
const SIDE = 50;                             // slopes are made of squares this wide (m)
const SETTLE = 0.6;                          // how much of the loose snow is still loose a day later
const TEAM = 600, TEAM_TIME = 25 * 60, FIRE = 20;       // a further patrol team: € a day; how long a team takes for one slope, and from one exploder to the next (s)
const GUARD_SCALE = 2.5 * Lifts.real;        // guards, exploders and snow guns: at real size
// The physics. New snow holds on to what lies below by COHESION (Pa) and some friction; once its weight pulls harder, it goes: on 38 degrees from about CRIT cm.
// Under way the ground brakes it, and so does turbulence, the more the faster it is (Voellmy's law). Friction 0.55 and turbulence 1800 m/s² fit 23 real slides of
// 600 to 10 000 m³ (Dreier and others, ISSW 2014), 0.155 and 3000 are for the largest (Swiss guidelines). It presses on what it hits with FLOW · speed².
const COHESION = 350, SNOW = 200, FLOW = 300, CRIT = 50;      // SNOW, FLOW: kg/m³ where it lies and on its way
const MOST = 120;                            // cm of loose snow after the worst storms: what a slope could reach at all
const BY_DAY = 0.15;                         // how likely it is that what held in the night goes by day
const DAWN = 6 * 3600;                       // when the slopes are shot, before the resort opens
const TRACE = 50;                            // m³ that stay on 10 m of a piste which a slide only crosses, for 50 m of its width
const RESCUE = 25000;                        // € for each guest dug out
const SPLIT = 0.2;                           // what is left of the pressure on a pylon behind a wedge: the dense snow goes round it, the powder doesn't (an estimate)
// dams: heights to choose (m), how long one can be and the steepest ground it stands on. Its steep bare side faces the snow.
const DAM = { low: 4, high: 20, step: 2, usual: 8, longest: 1500, ground: 0.84 };
const SHAKE = 400;                           // how far a slide of 100 000 m³ at 30 m/s sets off snow that is about to go (m). Skiers have done so from tens to hundreds of metres away

const Avalanche = {
  reset(scene) { this.scene = scene; this._dams = []; this._drawn = this._tried = null; this.jobs = []; this.loaded = new Set(); this.flows = []; this.shots = this.went = 0; this._mesh = {}; this._labels = []; this._puffs = this._covers = this._map = this._shown = this._placed = this._shut = this._bits = this._sig = this._v = this._ground = this._job = null; this._slopes = []; this.squares = new Map(); },
  key(x, z) { return Math.floor(x / SIDE) + Math.floor(z / SIDE) * this.wide; },
  // the square with this number, also where no avalanche starts
  square(k) { const x = ((k % this.wide) + 0.5) * SIDE, z = (Math.floor(k / this.wide) + 0.5) * SIDE; return this.squares.get(k) || { k, x, z, y: Terrain.height(x, z) }; },

  // ---------- where ----------
  // The squares steep and even enough to let a slab go, and the way the snow would take from each. Looking at the whole map takes a
  // while, so it is done bit by bit between two frames (ms), or at once. True when it is finished.
  survey(ms = Infinity) {
    if (this._ground === Terrain.version) return true;
    const j = this._job && this._job.v === Terrain.version ? this._job : (this._job = { v: Terrain.version, k: 0, all: new Map() });
    const { nx, nz, cell: c, H } = Terrain, n = Math.round(SIDE / c), w = Math.floor((nx - 1) / n), d = Math.floor((nz - 1) / n), end = performance.now() + ms;
    this.wide = w;
    for (; j.k < w * d; j.k++) {
      if (j.k % 32 === 0 && performance.now() > end) return false;
      const i0 = (j.k % w) * n, j0 = Math.floor(j.k / w) * n, h = (a, b) => H[(j0 + b) * nx + i0 + a];
      const gx = (h(n, 0) + h(n, n) - h(0, 0) - h(0, n)) / (2 * SIDE), gz = (h(0, n) + h(n, n) - h(0, 0) - h(n, 0)) / (2 * SIDE), g = Math.hypot(gx, gz);
      if (g < 0.7 || g > 1.25) continue;
      let even = 0;
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = Math.hypot(h(a + 1, b) - h(a, b), h(a, b + 1) - h(a, b)) / c; if (q > 0.55 && q < 1.45) even++; }
      if (even < 0.7 * n * n) continue;
      const x = (i0 + n / 2) * c, z = (j0 + n / 2) * c, a = Math.atan(g);
      j.all.set(j.k, { k: j.k, x, z, y: Terrain.height(x, z), deg: (a * 180) / Math.PI, way: this.way(x, z),
        crit: (100 * COHESION) / (SNOW * 9.81 * Math.cos(a) * (Math.sin(a) - 0.2 * Math.cos(a))) });         // cm, measured straight down, that the slope no longer holds
    }
    this._ground = j.v; this.squares = j.all; this._job = null;
    return true;
  },
  // Speed² after another 10 m where the ground falls by s (m per m), flowing h m deep. big: 0 for small slides to 1 for the largest. Forest brakes hard.
  glide(v2, s, h, big, wood) {
    const f = Math.hypot(1, s) / ((wood ? 400 : 1800 + 1200 * big) * h), end = (s - 0.55 + 0.395 * big) / f;
    return end + (v2 - end) * Math.exp(-196.2 * f);
  },
  // Down the fall line, the straighter on the faster, as far as the most snow would run: x, z and how steep it goes on, every 10 m.
  // shortcut: a small slide takes the way of a big one and only stops earlier, until someone sees one run the wrong way
  way(x, z) {
    const out = [], e = 15; let dx = 0, dz = 0, v2 = 4;
    for (let k = 0; k < 250 && v2 > 0; k++) {
      const gx = (Terrain.height(x + e, z) - Terrain.height(x - e, z)) / (2 * e), gz = (Terrain.height(x, z + e) - Terrain.height(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1e-6;
      const m = Math.min(0.85, Math.sqrt(v2) / 45); dx = dx * m - (gx / g) * (1 - m); dz = dz * m - (gz / g) * (1 - m);
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const s = -(gx * dx + gz * dz);
      out.push(x, z, s); v2 = this.glide(v2, s, 0.9, 0.8);
      if (!Terrain.inside(x + dx * 10, z + dz * 10)) break;
      x += dx * 10; z += dz * 10;
    }
    return new Float32Array(out);
  },
  // The slopes that matter: open squares side by side whose snow could reach a piste, a lift or a building, in pieces of a few hectares.
  slopes() {
    const left = Terrain.trees ? Terrain.trees.left : 0;
    if (this._v === Net.version && this._t === Terrain.version && this._l === left) return this._slopes;
    this.survey(); this._v = Net.version; this._t = Terrain.version; this._l = left;
    const runs = Net.runs.filter((r) => !r.planned), lifts = Net.lifts.filter((l) => !l.planned), huts = Net.nodes.filter((n) => n.base || n.food);
    const sig = [this._t, left, ...runs.map((r) => [r.id, r.width, Math.round(r.len)]), ...lifts.map((l) => [l.name, l.a.id, l.b.id, l.cost, l.profileP && l.profileP.prof.map((p) => Math.round(p.s) + (p.wedge ? 'w' : ''))]), ...huts.map((n) => n.id)].join();
    if (sig === this._sig) return this._slopes;
    this._sig = sig;
    // which piste, and which part of a lift or which building, stands at each point of the grid
    const { nx, nz, cell: c } = Terrain, onRun = new Int16Array(nx * nz).fill(-1), onPart = new Int16Array(nx * nz).fill(-1), parts = [];
    const mark = (map, x, z, r, id) => {
      const R = Math.ceil(r / c), i0 = Math.round(x / c), j0 = Math.round(z / c);
      for (let j = Math.max(0, j0 - R); j <= Math.min(nz - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(nx - 1, i0 + R); i++) if ((i * c - x) ** 2 + (j * c - z) ** 2 <= r * r) map[j * nx + i] = id;
    };
    const part = (e, cost, x, z, r, station = null, more = {}) => mark(onPart, x, z, r, parts.push({ e, cost, station, ...more }) - 1);
    runs.forEach((r, id) => r.dense.forEach((p, i) => { if (!p.deck && i % 2 === 0) mark(onRun, p.x, p.z, r.width / 2 + 10, id); }));
    for (const l of lifts) {
      const P = l.profileP;
      if (P) for (const t of P.prof.slice(1, -1)) if (!t.mouth) part(l, Lifts.towerPrice(l.T, t.h != null ? t.h : (t.y - P.ground(t.s)) / Lifts.hScale(l.T), t.type), l.a.x + l.dir.ux * t.s, l.a.z + l.dir.uz * t.s, 12, null, { s: Lifts.footAt(t), wedge: !!t.wedge });
      for (const n of [l.a, l.b]) part(l, l.T.baseCost / 2, n.x, n.z, 25, n);
    }
    for (const n of huts) part(n, n.food ? FOOD_TYPES[n.food.type].cost : 0, n.x, n.z, 25);
    const T = Terrain.trees, trees = new Uint16Array(this.wide * (Math.ceil((nz * c) / SIDE) + 1)), at = (x, z) => Math.round(z / c) * nx + Math.round(x / c);
    if (T) for (let i = 0; i < T.first; i++) if (T.alive[i]) trees[this.key(T.pts[3 * i], T.pts[3 * i + 1])]++;
    const bad = new Map();
    this.thick = (x, z) => trees[this.key(x, z)] > 2;
    this.meetsOn = (w) => {                                                         // what lies on way w, and after how many steps
      const n = w.length / 3, meets = []; let r = -1, o = -1;
      for (let k = 0; k < n; k++) {
        const p = at(w[3 * k], w[3 * k + 1]), a = onRun[p], b = onPart[p];
        if (a !== r && (r = a) >= 0 && !meets.some((m) => m.on === runs[a])) meets.push({ k, on: runs[a] });
        if (b !== o && (o = b) >= 0 && !meets.some((m) => m.on === parts[b])) meets.push({ k, on: parts[b] });
      }
      return meets;
    };
    for (const q of this.squares.values()) {
      q.dam = false;                                                               // (see fit())
      if (trees[q.k] > 2) continue;                                                // forest holds the snow
      // shortcut: a square whose snow reaches nothing is not looked at again when a dam could turn it onto something
      const w = q.way, n = w.length / 3, meets = this.meetsOn(w);
      if (!meets.length || [-15, 0, 15].reduce((a, u) => a + [-15, 0, 15].filter((v) => onRun[at(q.x + u, q.z + v)] >= 0).length, 0) > 4) continue;       // (groomed snow holds too)
      q.meets = meets; q.wood = new Uint8Array(n); for (let k = 0; k < n; k++) q.wood[k] = trees[this.key(w[3 * k], w[3 * k + 1])] > 2;
      bad.set(q.k, q);
    }
    this.onPiste = (x, z) => runs[onRun[at(x, z)]] || null;
    const seen = new Set(), out = [], w = this.wide, beside = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
    for (const q of bad.values()) {
      if (seen.has(q.k)) continue;
      const all = [q]; seen.add(q.k);
      for (const p of all) for (const d of beside) { const n = bad.get(p.k + d); if (n && !seen.has(n.k)) { seen.add(n.k); all.push(n); } }
      if (all.length < 3) continue;                                                // too small to do harm
      const tiles = new Map(), tile = new Map();
      for (const p of all) { const t = Math.floor(p.x / (4 * SIDE)) + ':' + Math.floor(p.z / (4 * SIDE)); if (!tiles.has(t)) tiles.set(t, []); tiles.get(t).push(p); tile.set(p.k, t); }
      for (const [t, few] of [...tiles].sort((a, b) => a[1].length - b[1].length)) {        // a few squares left over go with their neighbours
        if (few.length > 3) continue;
        const by = {}; for (const p of few) for (const d of beside) { const o = tile.get(p.k + d); if (o && o !== t) by[o] = (by[o] || 0) + 1; }
        const to = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
        if (to) { for (const p of few) { tile.set(p.k, to); tiles.get(to).push(p); } tiles.delete(t); }
      }
      for (const squares of tiles.values()) { const s = this.slope(squares); if (s) out.push(s); }
    }
    const names = {};
    for (const s of out.sort((a, b) => b.runs.size - a.runs.size || b.ha - a.ha)) { const n = (names[s.name] = (names[s.name] || 0) + 1); if (n > 1) s.name += ` (${n})`; }
    this._slopes = out; this.of = new Map(out.flatMap((s) => s.squares.map((q) => [q.k, s]))); this.fit();
    return out;
  },
  slope(squares) {
    const n = squares.length, mean = (f) => squares.reduce((a, q) => a + f(q), 0) / n, x = mean((q) => q.x), z = mean((q) => q.z);
    const s = { id: Math.min(...squares.map((q) => q.k)), squares, x, z, y: Terrain.height(x, z), top: squares.reduce((a, q) => (q.y > a.y ? q : a)), ha: (n * SIDE * SIDE) / 1e4, deg: mean((q) => q.deg), guards: [] };
    s.most = this.slide(s, () => MOST);
    if (!s.most || !s.most.hits.size) return null;                                   // even then it reaches nothing
    const all = this.reaches(s);
    return Object.assign(s, { name: `above ${this.called(all[0])}` });
  },
  // the pistes, lifts and buildings the most snow of slope s would run into, most squares first
  reaches(s) {
    const hits = new Map();
    for (const l of s.most ? s.most.lines : []) for (const { on } of l.meets) if (s.most.hits.has(on)) { const e = on.e || on; hits.set(e, (hits.get(e) || 0) + (e.kind === 'run' ? 1 : 0.1)); }
    const all = [...hits].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
    s.runs = new Set(all.filter((e) => e.kind === 'run')); s.things = all.filter((e) => e.kind !== 'run');
    return all;
  },
  called(e) { return e.food ? e.food.name : e.name || 'the lodge'; },
  at(x, z) { const k = this.key(x, z); return this.slopes().find((s) => s.squares.some((q) => q.k === k)); },
  // the slopes above a run, a lift or a building
  over(e) { return this.slopes().filter((s) => s.runs.has(e) || s.things.includes(e)); },

  // ---------- the snow ----------
  // the danger, 1 to 5, with this many cm of loose snow on a slope of 38 degrees
  level(cm = this.drifted()) { return 1 + (cm >= 8) + (cm >= CRIT / 2) + (cm >= 0.9 * CRIT) + (cm >= 1.5 * CRIT); },
  danger(s) { const f = this.slide(s); return this.level(CRIT * (f ? f.pull : Math.min(0.49, s.squares.reduce((a, q) => a + this.deep(q) / q.crit, 0) / s.squares.length))); },
  // cm of loose snow on the tenth of all steep ground that the wind has loaded most, now or after a night (see Wind.night)
  drifted(n = null) {
    const share = n ? n.share : Wind.share;
    this.survey(); if (this._tenth !== share) { this._tenth = share; const all = Float32Array.from(this.squares.values(), (q) => share[q.k]).sort(); this._load = all.length ? all[Math.floor(all.length * 0.9)] : 1; }
    return (n ? n.pack : Game.pack) * this._load;
  },
  // cm of loose snow on a square, and what of it nothing holds
  on(q, pack = Game.pack, gone = 1, share = Wind.share) { return Math.max(0, pack * share[q.k] - (Game.swept.get(q.k) || 0) * gone); },
  deep(q, pack, gone, share) { return Math.max(0, this.on(q, pack, gone, share) - (q.hold || 0)); },
  // What would come down slope s now, or with `deep` cm on each square: how much (m³) and how deep, how far (m) and fast (m/s), what it hits with how many kPa,
  // and pull: its weight against what holds it. Null if nothing can: that takes half the snow that goes by itself, on three squares.
  // more: a dam that is only being drawn, tried as well.
  slide(s, deep, more) {
    const key = [Game.pack, Game.swept.size, this.look, this.went].join();
    if (!deep && !more && s.key === key) return s.now;
    const free = [], cm = deep || ((q) => this.deep(q)); let sum = 0, pull = 0, f = null;
    for (const q of s.squares) { const d = cm(q); if (d >= q.crit / 2) { free.push(q); sum += d; pull += d / q.crit; } }
    if (free.length > 2) {
      const d = sum / free.length / 100, m3 = SIDE * SIDE * d * free.length, big = clamp((Math.log10(m3) - 3.5) / 1.5, 0, 1), h = d * Math.cos((s.deg * Math.PI) / 180);
      f = { cm: d * 100, m3, size: clamp(Math.round(Math.log10(m3)) - 1, 1, 5), pull: pull / free.length, far: 0, fast: 0, hits: new Map(), lines: [] };
      const walls = more ? this.walls([...this.dams(), more]) : free.some((q) => q.dam) ? this.walls() : null;
      for (const q of free) {
        let way = q.way, meets = q.meets, v, n = 0;
        if (q.dam || (more && this.near(q.way, more))) { const run = this.steer(q, h, big, walls); ({ way, meets, v, n } = run); f.need = Math.max(f.need || 0, run.need); }
        else {
          const last = way.length / 3 - 1; v = new Float32Array(last + 1); let v2 = 4;
          for (; ; n++) { v[n] = Math.sqrt(v2); v2 = this.glide(v2, way[3 * n + 2], h, big, q.wood[n]); if (v2 <= 0 || n >= last) break; }
        }
        for (let k = 0; k <= n; k++) f.fast = Math.max(f.fast, v[k]);
        for (const m of meets) if (m.k <= n) f.hits.set(m.on, Math.max(f.hits.get(m.on) || 0, (FLOW * v[m.k] ** 2) / 1000));
        f.far = Math.max(f.far, n * 10); f.lines.push({ q, way, v, n, d: 0, meets });
      }
    }
    if (!deep && !more) { s.key = key; s.now = f; }
    return f;
  },
  // the dams that stand, and their straight pieces
  dams() { return Game.guards.filter((g) => GUARDS[g.type].dam); },
  walls(dams = this.dams()) {
    return dams.flatMap((g) => g.pts.slice(1).map(([bx, bz], i) => { const [x, z] = g.pts[i], L = Math.hypot(bx - x, bz - z) || 1; return { g, x, z, tx: (bx - x) / L, tz: (bz - z) / L, L, H: g.high }; }));
  },
  // The way the snow of square q takes when dams stand about: down its usual way until it meets one, then along it, if the dam is high enough for its speed and
  // angle (it runs up v² sin² φ / 2g, on top of its own depth and 1 m of old snow), else over it, slower. Every square's snow keeps its own distance from the
  // wall (6 to 34 m), so it runs along it as a stream. way, v and n as slide() has them, what it meets, and the height a dam needs to turn all of it (need).
  steer(q, h, big, walls = this.walls()) {
    const G = 9.81, e = 15, keep = 6 + ((q.k * 7) % 5) * 7, usual = q.way, end = usual.length / 3 - 1, out = [], v = [], over = new Set();
    let x = usual[0], z = usual[1], dx = 0, dz = 0, v2 = 4, i = 0, on = null, need = 0;      // i: how far along its usual way, -1 once it has left it
    for (let k = 0; k < 250; k++) {
      const gx = (Terrain.height(x + e, z) - Terrain.height(x - e, z)) / (2 * e), gz = (Terrain.height(x, z + e) - Terrain.height(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1e-6;
      if (on) { dx = walls[on.w].tx * on.to; dz = walls[on.w].tz * on.to; }
      else if (i >= 0 && i < end) { const l = Math.hypot(usual[3 * i + 3] - x, usual[3 * i + 4] - z) || 1; dx = (usual[3 * i + 3] - x) / l; dz = (usual[3 * i + 4] - z) / l; }
      else { const m = Math.min(0.85, Math.sqrt(v2) / 45); dx = dx * m - (gx / g) * (1 - m); dz = dz * m - (gz / g) * (1 - m); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; i = -1; }
      const s = -(gx * dx + gz * dz);
      out.push(x, z, s); v.push(Math.sqrt(v2));
      v2 = this.glide(v2, s, h, big, this.thick(x, z));
      if (v2 <= 0) break;
      let nx = x + dx * 10, nz = z + dz * 10;
      if (on) {                                                  // along the wall, until it ends or turns away, or the ground leads away from it
        const w = walls[on.w], u = (nx - w.x) * w.tx + (nz - w.z) * w.tz, ax = -w.tz * on.side, az = w.tx * on.side;      // (ax, az: from the wall to the snow)
        if (-(gx * ax + gz * az) / g > 0.35) on = null;
        else if (u < 0 || u > w.L) {
          const j = on.w + on.to, W = walls[j];
          if (!W || W.g !== w.g) on = null;
          else {
            const tx = W.tx * on.to, tz = W.tz * on.to, cos = dx * tx + dz * tz, sin = Math.abs(dx * tz - dz * tx), into = tx * ax + tz * az > 0;
            const asks = into ? (v2 * sin * sin) / (2 * G) + h + 1 : 0;
            if (into && W.H < asks) { on = null; over.add(W.g); v2 = Math.max(1, v2 - 2 * G * Math.max(0, W.H - h - 1)); }
            else if (!into && cos < 0.82) on = null;
            else {
              if (into) { v2 *= Math.max(0, cos) ** 2; need = Math.max(need, asks); }
              const past = u < 0 ? -u : u - w.L, from = on.to > 0 ? past : W.L - past;
              on.w = j; nx = W.x + W.tx * from - W.tz * on.side * on.off; nz = W.z + W.tz * from + W.tx * on.side * on.off;
            }
          }
        }
      } else {
        let hit = null;
        for (let j = 0; j < walls.length; j++) {
          const w = walls[j];
          if (over.has(w.g)) continue;
          const d0 = (x - w.x) * -w.tz + (z - w.z) * w.tx, side = d0 >= 0 ? 1 : -1;
          for (const off of [Math.min(keep, Math.max(0, Math.abs(d0) - 0.5)), 0]) {     // its own line before the wall, and the wall itself
            const sx = w.tx * w.L, sz = w.tz * w.L, rx = nx - x, rz = nz - z, den = rx * sz - rz * sx;
            if (Math.abs(den) < 1e-9 || (rx * -w.tz + rz * w.tx) * side >= 0) continue;       // (only on the way towards the wall)
            const qx = w.x - w.tz * side * off - x, qz = w.z + w.tx * side * off - z, a = (qx * sz - qz * sx) / den, b = (qx * rz - qz * rx) / den;
            if (a >= 0 && a <= 1 && b >= 0 && b <= 1 && (!hit || a < hit.a)) hit = { a, j, off, side };
          }
        }
        if (hit) {
          const w = walls[hit.j], cos = dx * w.tx + dz * w.tz, sin = Math.abs(dx * w.tz - dz * w.tx), asks = (v2 * sin * sin) / (2 * G) + h + 1;
          need = Math.max(need, asks);
          if (w.H >= asks) {                                      // turned: along the wall the way it was going, or downhill if it came straight on
            on = { w: hit.j, to: Math.abs(cos) > 0.25 ? Math.sign(cos) : -(gx * w.tx + gz * w.tz) >= 0 ? 1 : -1, off: hit.off, side: hit.side };
            v2 *= cos * cos; nx = x + (nx - x) * hit.a; nz = z + (nz - z) * hit.a; i = -1;
          } else { over.add(w.g); v2 = Math.max(1, v2 - 2 * G * Math.max(0, w.H - h - 1)); }
        }
      }
      if (!Terrain.inside(nx, nz)) break;
      x = nx; z = nz; if (i >= 0) i++;
    }
    const way = new Float32Array(out);
    return { way, v: new Float32Array(v), n: v.length - 1, meets: this.meetsOn(way), need };
  },
  // does way w pass near dam g?
  near(w, g) {
    for (let i = 1; i < g.pts.length; i++) { const [ax, az] = g.pts[i - 1], [bx, bz] = g.pts[i]; for (let k = 0; k < w.length; k += 3) if (segDist(w[k], w[k + 1], ax, az, bx, bz) < 45) return true; }
    return false;
  },

  // ---------- where a dam stands ----------
  // its crown line: the drawn points with their corners rounded, a point every 4 m
  damLine(pts) {
    const line = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, az] = pts[i - 1], [x, z] = pts[i], [bx, bz] = pts[i + 1], a = Math.hypot(x - ax, z - az) || 1, b = Math.hypot(bx - x, bz - z) || 1, r = Math.min(12, a / 2, b / 2);
      const px = x + ((ax - x) * r) / a, pz = z + ((az - z) * r) / a, qx = x + ((bx - x) * r) / b, qz = z + ((bz - z) * r) / b;
      for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; line.push([u * u * px + 2 * u * t * x + t * t * qx, u * u * pz + 2 * u * t * z + t * t * qz]); }
    }
    line.push(pts[pts.length - 1]);
    const out = [line[0]]; let left = 4;
    for (let i = 1; i < line.length; i++) {
      let [x, z] = line[i - 1]; const [X, Z] = line[i]; let d = Math.hypot(X - x, Z - z);
      for (; d >= left; left = 4) { x += ((X - x) * left) / d; z += ((Z - z) * left) / d; d -= left; out.push([x, z]); }
      left -= d;
    }
    if (left < 3.9) out.push(line[line.length - 1]);
    return out;
  },
  // its cross-sections, along that line: at each [x, z, how high the earth lies], from the foot of the steep side (where the snow comes from, taken to be
  // uphill) over the 3 m crown to the foot of the gentle one. The ends run out into the ground.
  damRows(pts, H) {
    const line = this.damLine(pts), at = [0];
    let up = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], x = (ax + bx) / 2, z = (az + bz) / 2;
      at.push(at[i - 1] + Math.hypot(bx - ax, bz - az));
      up += -(bz - az) * (Terrain.height(x + 8, z) - Terrain.height(x - 8, z)) + (bx - ax) * (Terrain.height(x, z + 8) - Terrain.height(x, z - 8));
    }
    const side = up >= 0 ? 1 : -1, L = at[at.length - 1];
    return line.map(([x, z], i) => {
      const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * side, nz = ((bx - ax) / l) * side;
      const h = H * clamp(Math.min(at[i], L - at[i]) / (1.5 * H), 0, 1);
      return [[1.5 + 0.3 * h, 0], [1.5, h], [0, h], [-1.5, h], [-1.5 - 0.6 * h, h / 2], [-1.5 - 1.25 * h, 0]].map(([o, y]) => [x + nx * o, z + nz * o, y]);
    });
  },
  // the ground that dams take, as Net.within() wants it
  sites(of = this.dams()) {
    return of.flatMap((g) => g.pts.slice(1).map(([bx, bz], i) => { const [ax, az] = g.pts[i], L = Math.hypot(bx - ax, bz - az) || 1; return { cx: (ax + bx) / 2, cz: (az + bz) / 2, ux: (bx - ax) / L, uz: (bz - az) / L, hl: L / 2 + 2, hw: 1.5 + 1.25 * g.high }; }));
  },
  // Why a lift of type T with profile P from a cannot pass these dams, or null. A drag lift or carpet runs on the ground; a rope may cross where its carriers clear the earth.
  clash(T, P, a, dams = this.dams()) {
    if (!dams.length) return null;
    const ground = T.kind === 'surface' || T.kind === 'belt', C = ground ? null : Lifts.carrierExtent(T), wide = Lifts.gauge(T) + (ground ? 3 * Lifts.scale(T) : C.hw + 1);
    let ropes = null;
    const low = (line, s) => {                                    // the height of the rope s metres along the lift
      let was = null;
      for (const p of line) { const t = (p.x - a.x) * P.ux + (p.z - a.z) * P.uz; if (t >= s) return was && t > was.t ? was.y + ((p.y - was.y) * (s - was.t)) / (t - was.t) : p.y; was = { t, y: p.y }; }
      return was ? was.y : Infinity;
    };
    for (const g of dams) for (const row of this.damRows(g.pts, g.high)) for (const [x, z, h] of row) {
      const dx = x - a.x, dz = z - a.z, s = dx * P.ux + dz * P.uz;
      if (h < 0.3 || s < -3 || s > P.hl + 3 || Math.abs(dx * P.px + dz * P.pz) > wide) continue;
      if (ground) return 'An avalanche dam is in the way, and a drag lift cannot cross one';
      if (P.prof.slice(1, -1).some((t) => Math.abs(t.s - s) < 5)) return 'A pylon would stand in an avalanche dam';
      ropes = ropes || [1, -1].map((side) => Lifts.ropeLine(P, a, side, T.gauge));
      const y = Terrain.height(x, z) + h + C.depth + 1;
      if (ropes.some((line) => low(line, s) < y)) return 'The carriers would hit an avalanche dam';
    }
    return null;
  },
  long(pts) { return pts.slice(1).reduce((a, [x, z], i) => a + Math.hypot(x - pts[i][0], z - pts[i][1]), 0); },
  // what a dam along these points (x, z) would be: length, price, the trees it takes and why it cannot stand there (msg)
  damPlan(spots, high = DAM.usual) {
    const pts = spots.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]), out = { pts, high, n: 0, cost: 0, len: this.long(pts), msg: null, felled: [] };
    if (pts.length < 2) return out;
    this.slopes();                                                // (onPiste)
    const rows = this.damRows(pts, high), fps = Net.footprints(), ponds = Snow.sites(), no = (m) => { out.msg = out.msg || m; };
    out.felled = Terrain.trees ? Terrain.treesNear(rows.map((r) => ({ x: r[2][0], z: r[2][1] })), 1.25 * high + 3) : [];
    out.cost = Math.round(GUARDS.dam.cost * high * high * out.len + out.felled.length * TREE_COST); out.n = 1;
    if (out.len < 20) no('Too short for a dam: draw it at least 20 m long');
    if (out.len > DAM.longest) no(`Too long: a dam can be at most ${fmt(DAM.longest)} m`);
    for (const row of rows) {
      if (row.some(([x, z]) => !Terrain.inside(x, z))) { no('Too close to the edge of the map'); continue; }
      const [cx, cz] = row[2];
      if (Terrain.slope(cx, cz) > DAM.ground) no('Too steep here: a dam needs ground of less than 40°');
      for (const [x, z, h] of row) {
        if (h < 0.5) continue;
        const run = this.onPiste(x, z);
        if (run) no(`It would stand on ${run.name}: pistes stay clear`);
        else if (Net.within(fps, x, z, 2)) no('A building or a station is in the way');
        else if (Net.within(ponds, x, z, 1)) no('A reservoir is in the way');
      }
    }
    for (const l of Net.lifts) { const why = l.profileP && this.clash(l.T, l.profileP, l.a, [out]); if (why) no(`${l.name}: ${why}`); }
    return out;
  },
  // What slide f leaves on which piste: m³, and the places. It comes to rest over its last 100 m; where it only crosses a piste, a little stays too.
  lies(f) {
    const out = new Map();
    for (const { way, n } of f.lines) for (let i = 1, left = (SIDE * SIDE * f.cm) / 100; i <= n; i++) {
      const x = way[3 * i], z = way[3 * i + 1], r = this.onPiste(x, z), h = r && (out.get(r) || { m3: 0, at: [] }), stays = i > n - 10 ? left / (n - i + 1) : r ? Math.min(TRACE, left / 10) : 0;
      left -= stays; if (r) { h.m3 += stays; h.at.push([Math.round(x), Math.round(z)]); out.set(r, h); }
    }
    for (const [r, h] of out) if (h.m3 < 100) out.delete(r);
    return out;
  },
  // that snow on piste r: closed until groomers were sent and have cleared it
  pile(r, m3, at) {
    const h = r.heap, all = m3 + (h ? h.left : 0), P = {}, old = h ? h.at.filter((p) => p[2] >= Groom.front(r)[2]) : [];
    const down = (x, z) => { let best = 0, near = Infinity; for (let d = 0; d <= r.path.length; d += 10) { r.path.at(d, P); const e = (P.x - x) ** 2 + (P.z - z) ** 2; if (e < near) { near = e; best = d; } } return best; };
    r.heap = { all, left: all, sent: !!h && h.sent, at: [...old, ...at.filter((_, i) => i % Math.ceil(at.length / 40) === 0).map(([x, z]) => [x, z, down(x, z)])].sort((a, b) => a[2] - b[2]) };
  },
  // How much of what it hits is broken, 0 to 1. A wooden house suffers from 3 kPa and is gone at 30. Lifts are steel and concrete, 50 to 300: an estimate, no source found.
  broken(on, kPa) { return !on.e ? 0 : on.e.kind === 'lift' ? clamp((kPa * (on.wedge ? SPLIT : 1) - 50) / 250, 0, 1) : clamp((kPa - 3) / 27, 0, 1); },
  // the pylons without a wedge that the most snow these slopes could ever let go would damage: which lift, and where along it
  bare(slopes) {
    const by = new Map();
    for (const s of slopes) for (const [on, kPa] of s.most.hits) if (on.s != null && !on.wedge && this.broken(on, kPa) > 0) by.set(on.e, (by.get(on.e) || new Set()).add(on.s));
    return new Map([...by].map(([l, at]) => [l, [...at].sort((a, b) => a - b)]));
  },
  // the most that a slide could ever press on something at this place (kPa)
  press(x, z) {
    const c = Terrain.cell; let most = 0;
    for (const s of this.slopes()) for (const { way, v, n } of s.most.lines) for (let k = 0; k <= n; k++) if (Math.hypot(Math.round(way[3 * k] / c) * c - x, Math.round(way[3 * k + 1] / c) * c - z) <= 12) { most = Math.max(most, (FLOW * v[k] ** 2) / 1000); break; }
    return most;
  },
  // does this slide concern anybody? (a lift with only pylons in the way keeps running)
  // what of slide f counts: the pistes and stations it reaches, and what it breaks
  harmed(f) { return f ? [...f.hits].filter(([on, kPa]) => !on.e || on.station || this.broken(on, kPa) > 0).map(([on]) => on) : []; },
  harms(f) { return this.harmed(f).length > 0; },
  repairs(f) { return f ? [...f.hits].reduce((a, [on, kPa]) => a + this.broken(on, kPa) * on.cost, 0) : 0; },
  // What else goes when slope s does, and how many seconds later: the loaded slopes that its snow runs over, and others that it shakes loose. That reaches the
  // further the more energy the slide has, and the closer the snow there is to going by itself. Each of those can set off more.
  chain(s) {
    const key = [Game.pack, Game.swept.size, this.look, this.went].join(), out = [], seen = new Set([s]), todo = [{ s, at: 0 }];
    if (s.chainKey === key) return s.chained;
    const go = (x, at) => { if (!seen.has(x) && this.slide(x)) { seen.add(x); out.push({ s: x, at }); todo.push({ s: x, at }); } };
    for (const { s: a, at } of todo) {
      const f = this.slide(a);
      if (!f) break;
      for (const l of f.lines) { let t = at; for (let i = 1; i <= l.n; i++) { t += 10 / Math.max(2, l.v[i]); const x = this.of.get(this.key(l.way[3 * i], l.way[3 * i + 1])); if (x) go(x, t); } }
      const far = SHAKE * Math.cbrt((f.m3 * (f.fast / 30) ** 2) / 1e5), l = f.lines.reduce((p, q) => (q.n > p.n ? q : p));
      for (const x of this._slopes) {
        const g = !seen.has(x) && this.slide(x), reach = g && far * Math.min(1, (g.pull - 0.7) / 0.3); let t = at;
        if (reach > 0) for (let i = 0; i <= l.n; i++) { t += 10 / Math.max(2, l.v[i]); if (Math.hypot(l.way[3 * i] - x.x, l.way[3 * i + 1] - x.z) < reach) { go(x, t); break; } }
      }
    }
    s.chainKey = key;
    return (s.chained = out.sort((a, b) => a.at - b.at));
  },
  // the least new snow with which it does (cm), as the slope is protected now, or with dam `more` as well; 0: never
  least(s, more) { for (let p = 25; p <= MOST; p += 5) if (this.harms(this.slide(s, (q) => this.deep(q, p, 0), more))) return p; return 0; },
  from(s) {
    if (s._look !== this.look + this.went * 1e4) { s._look = this.look + this.went * 1e4; s._from = this.least(s); }
    return s._from;
  },
  // What a dam that is being drawn would do, tried without building it. For each slope whose snow passes it: from how much new snow it would still reach something
  // (from, 0: never) and what (on), the same without this dam (was), its slide of the worst storm with the dam (f), and what more height would do (higher: the
  // height that clears all the snow meeting it, if the dam can be that high and it helps; snow that passes its ends is not helped by height).
  tried(g) {
    const key = [g.pts, g.high, this.look, this.went].join();
    if (!this._tried || this._tried.key !== key) {
      const slopes = this.slopes().filter((s) => s.squares.some((q) => this.near(q.way, g))).map((s) => {
        const from = this.least(s, g), hit = from ? this.slide(s, (q) => this.deep(q, from, 0), g) : null, f = this.slide(s, (q) => this.deep(q, MOST, 0), g);
        const high = Math.min(DAM.high, DAM.low + DAM.step * Math.ceil((((f && f.need) || 0) - DAM.low) / DAM.step)), better = from && high > g.high ? this.least(s, { pts: g.pts, high }) : from;
        return { s, from, was: this.from(s), f, higher: from && (!better || better > from) && high > g.high ? { high, from: better } : null, on: this.names([...new Set(this.harmed(hit).map((on) => (on.e ? this.called(on.e) : on.name)))]) };
      });
      this._tried = { key, slopes };
    }
    return this._tried.slopes;
  },
  // The least and the most loose snow on the loaded slopes tomorrow. By day only the kind of weather is known that comes, and so about how much the wind adds.
  ahead() {
    if (Game.nextWeather) { const p = this.drifted(Wind.night(Game.nextWeather)); return [p, p]; }
    const { kind, tomorrow } = Game.weather, w = WEATHER[tomorrow], n = WEATHER[kind].night, more = tomorrow === 'snow' || tomorrow === 'storm';
    return [0, 1].map((i) => (Game.pack * SETTLE + n[i] + (more ? [3, 10][i] : 0)) * (1 + Math.max(0, w.wind[i] - 50) * 0.0054));
  },
  // how likely slope s goes by itself in a night: half of those do whose snow pulls as hard as it holds
  risk(s) { const f = this.slide(s); return f ? 1 / (1 + Math.exp(5.7 * (1 - f.pull))) : 0; },
  guns(s) { return s.guards.filter((g) => GUARDS[g.type].reach); },
  // The night: yesterday's snow has settled a little, new snow and what the wind brings come on top. Exploders left to themselves fire each time enough lies,
  // so that many small slides come instead of a big one. Elsewhere the snow may come down by itself.
  night() {
    for (const [k, v] of Game.swept) if (v * SETTLE < 1) Game.swept.delete(k); else Game.swept.set(k, v * SETTLE);
    { const n = Wind.night(Game.weather); Game.pack = n.pack; Wind.share = n.share; } Game.unshut = new Set();
    this.shots = 0; this.jobs = []; this.flows = []; this.went++;
    const down = [], hit = [];
    for (const s of this.slopes()) {
      const f = this.slide(s), harm = this.harms(f), own = harm && Game.shoot.auto && this.reached(s), rounds = own ? Math.floor(f.cm / Game.shoot.at) : 0;
      if (rounds) hit.push(...this.release(s, 'night', this.guns(s), rounds));
      if (f && Math.random() < this.risk(s) && (harm || s.dammed || this.chain(s).some((c) => this.harms(this.slide(c.s))))) { if (!own) down.push(s); hit.push(...this.release(s, 'night')); }
    }
    this.today();
    if (down.length) UI.toast(`❄ ${down.length > 1 ? `${down.length} avalanches` : 'An avalanche'} came down in the night: ${this.names(down.map((s) => s.name))}.`);
    this.damage(hit);
    const shut = Net.runs.filter((r) => r.shut), last = Math.max(0, ...shut.map((r) => r.shut)), n = this.level();
    if (shut.length && !this.calls()) UI.toast(`❄ Avalanche danger ${DANGER[n].name}, ${n} of 5: ${shut.length} piste${shut.length > 1 ? 's' : ''} closed until the slopes above are cleared, ${last < DAY_END ? `the last about ${clock(last)}` : 'some all day'}.`);
  },
  // Does the morning need the player: is there something to shoot, or a buried piste nobody was sent to? The slopes to shoot in groups that one look takes in, those above most pistes first.
  calls() { return this.waiting().length > 0 || Net.runs.some((r) => r.heap && !r.heap.sent); },
  waiting() { const w = new Set(this.jobs.filter((j) => j.by && j.at === Infinity && !Game.unshut.has(j.s.id)).map((j) => j.s)); return this.slopes().filter((s) => w.has(s)); },
  sectors() {
    const out = []; let left = this.waiting();
    while (left.length) { const a = left[0], near = left.filter((s) => Math.hypot(s.x - a.x, s.z - a.z) < 450); out.push(near); left = left.filter((s) => !near.includes(s)); }
    return out;
  },
  // why piste or lift e is shut now, and until when
  why(e) {
    if (e.heap) {
      const t = Groom.clear(e), snow = `${fmt(Math.ceil(e.heap.left / 100) * 100)} m³ of avalanche snow lie on it. `;
      return snow + (!e.heap.sent ? 'It stays closed until you send groomers' : !t ? 'It waits for a free groomer' : `Groomers clear it, ${t < DAY_END ? `done about ${clock(t)}` : 'done tonight'}`);
    }
    if (e.hit === Game.day) return 'An avalanche hit it, repairs take all day';
    if (e.bare) return Snow.why(e);
    const above = (j) => { const f = this.slide(j.s); return !!f && [...f.hits.keys()].some((on) => (on.e || on) === e); };
    return `Closed for avalanche danger, ${e.shut < DAY_END ? `until about ${clock(e.shut)}` : this.jobs.some((j) => j.by && j.at === Infinity && above(j)) ? 'until you shoot the slope above' : 'all day'}`;
  },
  // Who brings down which slope today, and when: exploders one after the other or when you say so, and the patrol, where you want it first and then above most pistes.
  today() {
    const now = Math.max(Game.time, DAY_START), was = new Map(this.jobs.map((j) => [j.s.id, j])), begun = this.jobs.filter((j) => !j.by && j.at - TEAM_TIME < now).slice(0, Game.patrol); let k = 0;
    const teams = Array.from({ length: Game.patrol }, (_, i) => (begun[i] ? begun[i].at : now)), late = (s) => !Game.first.includes(s.id);      // (what they have begun they finish)
    this.jobs = this.slopes().filter((s) => this.harms(this.slide(s))).sort((a, b) => late(a) - late(b)).map((s) => {
      const old = was.get(s.id), by = this.reached(s) ? this.guns(s) : null;
      if (Game.unshut.has(s.id)) return { s, by, at: Infinity };
      if (old && !old.by === !by && (old.now || begun.includes(old))) return { ...old, s, by };
      if (by) return { s, by, at: Game.shoot.auto ? now + FIRE * ++k : Infinity };
      const at = (teams[teams.indexOf(Math.min(...teams))] += TEAM_TIME);
      return { s, by, at: at < DAY_END - 3600 ? at : Infinity };
    }).sort((a, b) => a.at - b.at);
    this.close();
  },
  // shoot slope s down as soon as the last guests below are gone
  fire(s) {
    if (!this.reached(s) || !this.slide(s)) return false;
    const at = Math.max(Game.time, ...this.jobs.filter((j) => j.now).map((j) => j.at + FIRE));
    Game.unshut.delete(s.id); this.jobs = [...this.jobs.filter((j) => j.s !== s), { s, by: this.guns(s), at, now: true }]; this.close();
    return true;
  },
  // off-piste: does this line cross ground where a slide could come down now?
  across(pts) { return this.loaded.size > 0 && pts.some((p) => this.loaded.has(this.key(p.x, p.z))); },
  // which pistes and lifts are shut now, and until when
  close() {
    const till = new Map(), put = (e, t) => { for (const x of Net.whole(e)) till.set(x, Math.max(till.get(x) || 0, t)); };      // (a bent Poma hangs on one rope)
    this.loaded = new Set();
    for (const s of this.slopes()) { const f = this.slide(s); if (f) for (const l of f.lines) for (let i = 0; i <= l.n; i += 3) this.loaded.add(this.key(l.way[3 * i], l.way[3 * i + 1])); }
    for (const j of this.jobs) {
      const f = this.slide(j.s);
      if (f && !Game.unshut.has(j.s.id)) for (const [on, kPa] of f.hits) if (!on.e || on.station || (on.e.food && this.broken(on, kPa) > 0)) put(on.e || on, Math.max(j.at, Game.time) + 2 * FIRE);
    }
    let changed = false;
    for (const e of [...Net.runs, ...Net.lifts, ...Net.nodes.filter((n) => n.food)]) {
      const t = Math.max(till.get(e) || 0, e.heap || e.bare ? Infinity : 0, e.hit === Game.day ? DAY_END : 0), shut = t > Game.time ? t : 0;
      if (!!shut !== !!e.shut) changed = true;
      if (shut && !e.shut && e.queue) Game.sendAway(e, 'avalanche');
      e.shut = shut;
    }
    if (changed) { Net.version++; this._v = Net.version; }                           // (guests look for other ways; the slopes are the same)
  },
  step(dt) {
    if ((this._c = (this._c || 0) + dt) < FIRE || !this.survey(4)) return;
    const slopes = this._slopes; this._c = 0;
    if (this.slopes() !== slopes) this.today();                                      // something was built or dug: look again
    for (const j of [...this.jobs]) {
      const f = this.slide(j.s), there = f && this.inWay(f);
      if (!f) this.jobs = this.jobs.filter((x) => x !== j);
      else if (Game.time >= j.at) {
        if (there.length) continue;                                                  // (the last guests ski out first)
        const more = this.chain(j.s).length, hit = this.release(j.s, j.by ? 'blast' : 'patrol', j.by || []); this.damage(hit);
        if (more || hit.some((x) => x.under.size)) UI.toast(`❄ The slope ${j.s.name} is down${more ? `, and set off ${more} more` : ''}.${this.covered(hit)}`);
      }
      else if (!Game.morning && Math.random() < (this.risk(j.s) * BY_DAY * FIRE) / (DAY_END - DAY_START)) {         // (before opening only what the player shoots)
        const hit = this.release(j.s, 'itself');
        UI.toast(`❄ An avalanche came down ${j.s.name}${hit.length > 1 ? ` and set off ${hit.length - 1} more` : ''}.${this.covered(hit)}`);
        this.damage(hit);
      }
    }
    this.close();
  },
  covered(hit) { const r = [...new Set(hit.flatMap((f) => [...f.under.keys()]))]; return r.length ? ` It buried ${this.names(r.map((x) => x.name))}: closed until you send groomers, see ❄ Avalanches.` : ''; },
  // the guests a slide would catch now: on the pistes it crosses, waiting at the stations it reaches and in the huts it breaks
  inWay(f) {
    const at = new Set([...f.hits.keys()].map((on) => on.station).filter(Boolean)), huts = new Set([...f.hits].filter(([on, kPa]) => on.e && on.e.food && this.broken(on, kPa) > 0).map(([on]) => on.e)), P = {};
    return Game.skiers.filter((s) => {
      if (s.state === 'queue') return at.has(s.node);
      if (s.state === 'eat') return huts.has(s.place);
      const on = s.state === 'free' ? s.line : s.state === 'ski' && f.hits.has(s.edge) && s.edge;      // off the pistes too
      if (!on) return false;
      const p = on.path.at(s.d, P);
      return f.lines.some((l) => { for (let i = 0; i <= l.n; i++) if ((l.way[3 * i] - p.x) ** 2 + (l.way[3 * i + 1] - p.z) ** 2 < 625) return true; return false; });
    });
  },
  // the penalty for people below a slope that goes
  bury(guests, s) {
    const n = guests.length;
    const rep = Math.min(Game.rep, 40, 10 + 2 * n);
    for (const g of guests) { Game.note('buried', -g.happy); g.happy = 0; Game.leaveTable(g); Game.leave(g); }
    Game.rep = Math.max(0, Game.rep - rep); Game.stats.buried = (Game.stats.buried || 0) + n; this.pay(n * RESCUE);
    UI.toast(`⚠ The avalanche ${s.name} buried ${n} guest${n > 1 ? 's' : ''}. All were dug out alive. Penalty: ${money(n * RESCUE)} for the rescue, and ${Math.round(rep)}% of your reputation.`);
  },
  // Slope s lets go, and what it sets off after it: returns the slides. Whoever is in their way is buried. rounds: shot down that many times in the night, a little each time
  release(s, how, by = [], rounds = 0) {
    const all = [{ s, at: 0 }, ...(rounds ? [] : this.chain(s))], out = [];
    for (const { s: x, at } of all) {
      const f = this.slide(x), there = f && how !== 'night' ? this.inWay(f) : [];
      if (there.length) this.bury(there, x);
      out.push(this.drop(x, x === s || how === 'night' ? how : 'chain', x === s ? by : [], rounds, at));
    }
    return out.filter(Boolean);
  },
  pay(c) { Game.money -= c; Game.stats.slides = (Game.stats.slides || 0) + c; },
  drop(s, how, by, rounds, wait) {
    const at = Game.shoot.at, f = rounds ? this.slide(s, (q) => Math.min(at, this.deep(q))) : this.slide(s);
    this.jobs = this.jobs.filter((j) => j.s !== s);
    if (!f) return null;
    f.under = this.lies(f); for (const [r, h] of f.under) this.pile(r, h.m3 * (rounds || 1), h.at);
    for (const { q } of f.lines) Game.swept.set(q.k, (Game.swept.get(q.k) || 0) + Math.min(rounds * at || Infinity, this.deep(q)));
    for (const g of by) this.shots += GUARDS[g.type].shot * (rounds || 1);
    this.flows.push({ s, by, how, runs: [...f.under.keys()], big: clamp(Math.cbrt(f.m3 / 8000), 0.5, 2.2), m3: f.m3, t: how === 'night' ? 1e6 : -wait, lines: f.lines.map((l) => ({ ...l })), bits: [] });
    this.went++;
    return f;
  },
  // what slides hit costs money, and a lift stands still that day
  damage(slides) {
    const worst = new Map(), names = new Map(); let sum = 0, lift = false;
    for (const f of slides) if (f) for (const [on, kPa] of f.hits) if (this.broken(on, kPa) > 0 && on.day !== Game.day) worst.set(on, Math.max(worst.get(on) || 0, kPa));
    for (const [on, kPa] of worst) {
      on.day = Game.day; sum += this.broken(on, kPa) * on.cost; if (on.e.food) on.e.hit = Game.day; names.set(this.called(on.e), Math.max(names.get(this.called(on.e)) || 0, kPa));
      if (on.e.kind === 'lift') { lift = true; for (const x of Net.whole(on.e)) x.hit = Game.day; }
    }
    if (!names.size) return;
    this.pay(Math.round(sum));
    UI.toast(`⚠ ${slides.length > 1 ? 'Avalanches' : 'It'} hit ${this.names([...names].map(([n, k]) => `${n} with ${Math.round(k)} kPa`))}. Repairs cost ${money(Math.round(sum))}${lift ? ', and what was hit stands still today' : ''}. Less snow in one go hits less hard: see ❄ Avalanches.`);
    this.close();
  },
  names(a) { return a.length > 3 ? `${a.slice(0, 2).join(', ')} and ${a.length - 2} more` : a.join(', '); },
  cost() { return (Game.patrol - 1) * TEAM + (this.shots || 0) + ((Groom.dug || 0) / 3600) * CAT_HOUR; },

  // ---------- protection ----------
  // what protects each square and slope now
  fit() {
    for (const q of this.squares.values()) { q.hold = 0; q.guns = 0; q.dam = false; }
    for (const s of this._slopes) s.guards = [];
    const mine = this._slopes.flatMap((s) => s.squares), dams = this.dams();
    for (const g of Game.guards) {
      if (GUARDS[g.type].dam) continue;
      const T = GUARDS[g.type], fence = T.keeps ? g.squares.map((k) => this.square(k)) : [], under = T.reach ? mine.filter((q) => (q.x - g.x) ** 2 + (q.z - g.z) ** 2 < T.reach ** 2) : g.squares.map((k) => this.squares.get(k)).filter(Boolean), ks = new Set(under.map((q) => q.k));
      for (const q of under) { if (T.holds) q.hold = Math.max(q.hold, T.holds); if (T.reach) q.guns++; }
      for (const s of this._slopes) if (s.squares.some((q) => ks.has(q.k) || fence.some((f) => Math.hypot(f.x - q.x, f.z - q.z) < 200))) s.guards.push(g);
    }
    for (const s of this._slopes) {                                                  // a dam near a way changes where that snow goes
      const by = dams.filter((g) => s.squares.filter((q) => this.near(q.way, g) && (q.dam = true)).length), was = s.dammed;
      s.dammed = by.length > 0; s.guards.push(...by);
      if (s.dammed || was) { s.most = this.slide(s, () => MOST) || s.most; this.reaches(s); }
    }
    this.look = (this.look || 0) + 1;
  },
  reached(s) { return s.squares.filter((q) => q.guns).length >= 0.6 * s.squares.length; },
  // how safe a slope is: held by barriers, brought down by exploders, or left to the patrol
  state(s) { return s.squares.filter((q) => q.hold).length > s.squares.length - 3 ? 'held' : this.reached(s) ? 'blast' : s.dammed && !this.from(s) ? 'turned' : 'open'; },
  // what it takes to protect slope s with this type, and the price
  plan(s, type) {
    const T = GUARDS[type];
    if (T.dam) return { n: 0, cost: 0 };                                             // drawn by hand
    if (!T.reach) return this.pick(s.squares, type);
    let left = s.squares.filter((q) => !q.guns); const at = [];
    while (left.length) {                                                            // the fewest places that reach all of it, high up
      const near = (p) => left.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < T.reach).length, p = s.squares.reduce((a, q) => (near(q) - near(a) || (q.y - a.y) / 1000) > 0 ? q : a);
      at.push(p); left = left.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) >= T.reach);
    }
    return this.pick(at, type);
  },
  // the same for spots picked by hand (x, z): an exploder on each, or barriers on the squares they lie in
  pick(spots, type) {
    const T = GUARDS[type];
    if (T.dam) return this.damPlan(spots);
    const cost = (n) => Math.max(0, n - (Game.free[type] || 0)) * T.cost;
    if (T.reach) return { at: spots, n: spots.length, cost: cost(spots.length) };
    const nets = Wind.nets(), squares = [...new Map(spots.map((p) => this.key(p.x, p.z)).map((k) => [k, this.square(k)])).values()].filter((q) => (T.holds ? q.way && (q.hold || 0) < T.holds : !(nets && nets.has(q.k))));
    return { squares, n: squares.length, cost: cost(squares.length) };
  },
  // p: what plan or pick made of it. Pieces that were given for free are used first
  build(p, type) {
    if (!p.n || p.msg || p.cost > Game.money) return false;
    Game.spend(p.cost);
    if (GUARDS[type].dam) { Terrain.cutTrees(p.felled); Game.guards.push({ type, pts: p.pts, high: p.high, cost: p.cost }); Net.version++; this.fit(); this.today(); return true; }
    const free = Math.min(p.n, Game.free[type] || 0), each = p.cost / (p.n - free || 1);
    if (free) Game.free[type] -= free;
    if (p.at) p.at.forEach((q, i) => Game.guards.push({ type, x: q.x, z: q.z, ...(i < free ? { cost: 0, free: 1 } : { cost: each }) })); else Game.guards.push({ type, squares: p.squares.map((q) => q.k), cost: p.cost, ...(free && { free }) });
    this.fit(); this.today();
    return true;
  },
  // half the price comes back, and what was free can be placed again
  remove(...gone) {
    for (const g of gone) { Game.money += g.cost * 0.5; if (g.free) Game.free[g.type] = (Game.free[g.type] || 0) + g.free; }
    Game.guards = Game.guards.filter((g) => !gone.includes(g));
    if (gone.some((g) => GUARDS[g.type].dam)) { Net.version++; for (const l of Net.lifts) if ((l.issues || []).some((m) => m.includes('avalanche dam'))) Net.rebuildLift(l); }      // (the ground is free again)
    this.fit(); this.today();
  },
  // Older saves: their slopes were safe, or slid by simpler rules. So the exploders that takes are free, and nets where even a small slide would break something:
  // how many of each, for the player to place. (They are put up for a moment to count them.)
  gift() {
    const had = Game.guards, money = Game.money, n = {}; Game.guards = [...had]; Game.money = Infinity;
    for (const s of this.slopes()) {
      if (this.state(s) === 'open') { const [type, p] = ['gazex', 'obellx', 'tower'].map((k) => [k, this.plan(s, k)]).reduce((a, b) => (b[1].cost < a[1].cost ? b : a)); n[type] = (n[type] || 0) + p.n; this.build(p, type); }
      if (this.repairs(this.slide(s, (q) => this.on(q, Game.shoot.at, 0))) > 0) { const p = this.plan(s, 'net'); n.net = (n.net || 0) + p.n; this.build(p, 'net'); }
    }
    Game.guards = had; Game.money = money; Game.stats.built = 0; this.fit();
    this.inPath = [...new Set(this.slopes().flatMap((s) => { const f = this.slide(s, (q) => this.on(q, Game.shoot.at, 0)); return f ? [...f.hits].filter(([on, kPa]) => this.broken(on, kPa) * on.cost > 2e4).map(([on]) => this.called(on.e)) : []; }))];
    return n;
  },

  // Places along the contour lines through these squares: [x, z, and which way the line goes], `step` m apart, a line every `rise` m of height.
  rows(keys, rise, step) {
    const has = new Set(keys), seen = new Set(), out = [], e = 8, c = Terrain.cell, n = Math.round(SIDE / c);
    const grad = (x, z) => [(Terrain.height(x + e, z) - Terrain.height(x - e, z)) / (2 * e), (Terrain.height(x, z + e) - Terrain.height(x, z - e)) / (2 * e)];
    for (const k of keys) for (let q = 0; q < n * n; q++) {
      const x = ((k % this.wide) * n + (q % n) + 0.5) * c, z = (Math.floor(k / this.wide) * n + Math.floor(q / n) + 0.5) * c, [gx, gz] = grad(x, z), g2 = gx * gx + gz * gz, L = Math.round(Terrain.height(x, z) / rise), off = Terrain.height(x, z) - L * rise;
      const cell = (X, Z) => `${L}:${Math.floor(X / c)}:${Math.floor(Z / c)}`;
      if (!g2 || Math.abs(off) > Math.sqrt(g2) * c * 0.6 || seen.has(cell(x, z))) continue;
      const row = [];
      for (const way of [1, -1]) {
        let X = x - (gx / g2) * off, Z = z - (gz / g2) * off;
        for (let i = 0; i < 80; i++) {
          const [a, b] = grad(X, Z), g = Math.hypot(a, b) || 1;
          if (!has.has(this.key(X, Z)) || (i && seen.has(cell(X, Z)) && !row.some((r) => Math.hypot(r[0] - X, r[1] - Z) < 1.6 * step))) break;
          if (i || way > 0) row.push([X, Z, (-b / g) * way, (a / g) * way]);
          for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) seen.add(cell(X + u * c, Z + v * c));
          X += (-b / g) * way * step; Z += (a / g) * way * step;
          const [p, r] = grad(X, Z), d = Math.max(0.05, p * p + r * r), o = clamp(Terrain.height(X, Z) - L * rise, -4, 4); X -= (p / d) * o; Z -= (r / d) * o;
        }
      }
      out.push(...row);
    }
    return out;
  },
  // the boards of a drift fence in square q, across the wind that blows there most: [x, z, and which way the line goes]
  row(q) { const [u, v] = Wind.main(q.x, q.z), l = Math.hypot(u, v) || 1, dx = -v / l, dz = u / l; return [-20, -12, -4, 4, 12, 20].map((s) => [q.x + dx * s, q.z + dz * s, dx, dz]); },

  // ---------- what you see ----------
  _basis(x, z, up = false) {                                                          // stands on the slope, looking down it; `up`: upright
    const e = 6, gx = (Terrain.height(x + e, z) - Terrain.height(x - e, z)) / (2 * e), gz = (Terrain.height(x, z + e) - Terrain.height(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1e-6;
    const V = this._b || (this._b = { m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() });
    if (up) { V.y.set(0, 1, 0); V.z.set(-gx / g, 0, -gz / g); } else { V.y.set(-gx, 1, -gz).normalize(); V.z.set(-gx / g, -g, -gz / g).normalize(); }
    V.x.crossVectors(V.y, V.z);
    return V.m.makeBasis(V.x, V.y, V.z).setPosition(x, Terrain.height(x, z), z);
  },
  mesh(kind, list) {                                                                 // one drawn thing at each of these places (matrices)
    const old = this._mesh[kind];
    if (old && old.room < list.length) { this.scene.remove(old); old.geometry.dispose(); delete this._mesh[kind]; }
    if (!list.length) { if (this._mesh[kind]) this._mesh[kind].count = 0; return; }
    let m = this._mesh[kind];
    if (!m) {
      const room = Math.ceil(list.length * 1.5) + 20;
      m = this._mesh[kind] = new THREE.InstancedMesh(Looks.guard(kind).scale(GUARD_SCALE, GUARD_SCALE, GUARD_SCALE), this._mat || (this._mat = Looks.tinted()), room);
      m.room = room; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
    }
    list.forEach((q, i) => m.setMatrixAt(i, q)); m.count = list.length; m.instanceMatrix.needsUpdate = true;
  },
  // where each barrier and exploder stands
  place() {
    const at = { shelter: [] }; for (const k in GUARDS) at[k] = [];
    for (const g of Game.guards) {
      const T = GUARDS[g.type];
      if (T.dam) continue;
      if (T.reach) {
        const m = this._basis(g.x, g.z, true).clone(); at[g.type].push(m);
        if (g.type === 'gazex') { const x = g.x - m.elements[8] * 17, z = g.z - m.elements[10] * 17; at.shelter.push(this._basis(x, z, true).clone()); }
      } else if (T.holds) { for (const [x, z] of this.rows(g.squares, 15, 4.6 * GUARD_SCALE)) if (!this.onPiste(x, z)) { const m = this._basis(x, z); if (m.elements[5] > 0.57) at[g.type].push(m.clone()); } }        // (no snow stays on faces over 55 degrees)
      else for (const [x, z, dx, dz] of g.squares.flatMap((k) => this.row(this.square(k)))) {
        if (!Terrain.inside(x, z) || this.onPiste(x, z)) continue;
        const e = 4, tilt = Math.atan((Terrain.height(x + dx * e, z + dz * e) - Terrain.height(x - dx * e, z - dz * e)) / (2 * e));
        at[g.type].push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), tilt, 'YZX')).setPosition(x, Terrain.height(x, z), z));
      }
    }
    for (const k in at) this.mesh(k, at[k]);
    for (const m of this._dams || []) { this.scene.remove(m); m.geometry.dispose(); }
    this._dams = this.dams().map((g) => { const m = this.damMesh(g); this.scene.add(m); return m; });
  },
  // a dam, like the one at Kappl in Tyrol: blocks of stone at the foot of the steep side, layers of earth above them with snow on their ledges, the rest under
  // snow in the ground's own colour
  damMesh(g) {
    const rows = this.damRows(g.pts, g.high), pos = [], col = [], rnd = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    const courses = Math.ceil(g.high / 1.2), toe = Math.ceil(courses / 4);                        // rows about 1.3 m each way on the steep side
    // the point a share u along the dam and v up the strip between points j and j + 1 of cross-sections i and i + 1; c: its colour, or snow (null).
    // rough: by how much it sticks out unevenly (m): stones, or drifts in the snow
    const put = (i, j, u, v, c, rough) => {
      const mix = (k) => (rows[i][j][k] * (1 - u) + rows[i + 1][j][k] * u) * (1 - v) + (rows[i][j + 1][k] * (1 - u) + rows[i + 1][j + 1][k] * u) * v;
      const a = Math.round((i + u) * 3), b = Math.round(v * courses), off = (n) => (v > 0 && v < 1 ? (rnd(a, b + n + j * 53) - 0.5) * rough : 0), x = mix(0) + off(7), z = mix(1) + off(13), h = mix(2), m = 0.955 + 0.045 * rnd(a, b + j * 53);
      pos.push(x, Terrain.height(x, z) + (h || -0.4) + off(19), z); col.push(...(c || [0.95 * m, 0.965 * m, m]));     // (the ground's own snow is this colour)
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) {
      const stone = j === 0, nu = stone ? 3 : 2, nv = stone ? courses : j === 1 || j === 2 ? 1 : 3;
      for (let ku = 0; ku < nu; ku++) for (let kv = 0; kv < nv; kv++) {
        const r = rnd(Math.floor((i * 3 + ku + (kv % 2)) / 2), kv + j * 31), grey = 0.27 + 0.25 * r, ledge = kv >= toe && (kv - toe) % 2 === 1;
        const c = !stone || (ledge && r < 0.8) ? null : kv < toe ? [grey * 1.06, grey, grey * 0.93] : [0.33 + 0.1 * r, 0.29 + 0.09 * r, 0.22 + 0.07 * r];
        for (const [du, dv] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) put(i, j, (ku + du) / nu, (kv + dv) / nv, c, stone ? 0.45 : 0.7);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this._earth || (this._earth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    m.castShadow = m.receiveShadow = true; return m;
  },
  draw(gdt) {
    if (!this.survey(4)) return;
    const slopes = this.slopes(), key = this.look + ':' + Terrain.version;
    if (this._placed !== key) { this._placed = key; this.place(); }
    if (this._shut !== Net.version) {                                                  // a rope and crossed poles across the top of every closed piste
      this._shut = Net.version;
      const at = [];
      for (const r of Net.runs) {
        r.label.el.classList.toggle('shut', !!r.shut);
        if (!r.shut) continue;
        const p = r.dense[Math.min(4, r.dense.length - 1)], m = this._basis(p.x, p.z);
        at.push(m.clone().scale(new THREE.Vector3(r.width / 30, 1, 1)));
      }
      this.mesh('closed', at);
    }
    this.snow(gdt);
    return slopes;
  },
  // Slides on their way, their powder clouds and what they leave. Time runs at most 8 times as fast as in life here, or nobody would see them.
  snow(gdt) {
    const heaps = Groom.buried();
    if (!this.flows.length && !this._bits && !heaps.length && !(this._puffs && this._puffs.visible)) return;
    const now = performance.now() / 1000, dt = Math.min(gdt, Math.min(0.1, now - (this._at || now)) * 8); this._at = now;
    const P = this._puffs || (this._puffs = this.cloud()), A = P.geometry.attributes, N = A.position.count, rnd = (a, b) => a + Math.random() * (b - a);
    const puff = (x, y, z, vx, vy, vz, size, life, c = null) => { const i = (P.next = ((P.next || 0) + 1) % N); A.position.setXYZ(i, x, y, z); P.v[i] = { vx, vy, vz, size, life, t: 0, c }; };
    const lump = (x, z, r) => new THREE.Matrix4().compose(new THREE.Vector3(x, Terrain.height(x, z) + r * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 3), rnd(0, 6), 0)), new THREE.Vector3(r, r * 0.75, r * rnd(0.8, 1.4)));
    let bits = 0; const coming = new Set();
    for (const f of this.flows) {
      const shot = f.how === 'blast' || f.how === 'patrol';
      if (!f.t && shot) for (const g of f.by.length ? f.by : [f.s.top]) {   // the shot
        const y = Terrain.height(g.x, g.z) + 6;
        for (const k of [70, 40]) puff(g.x, y, g.z, 0, 0, 0, k, 5, [1, k > 50 ? 0.55 : 0.85, k > 50 ? 0.12 : 0.5]); for (let i = 0; i < 9; i++) puff(g.x, y, g.z, rnd(-6, 6), rnd(1, 5), rnd(-6, 6), rnd(12, 24), rnd(10, 20), [0.42, 0.42, 0.45]);
      }
      f.t += dt;
      if (f.t <= (shot ? 2 : 0)) for (const r of f.runs) coming.add(r);
      else for (const l of f.lines) {
        const n = l.n;
        if (l.d >= n) continue;
        const k = Math.floor(l.d), v = Math.max(6, l.v[k]), step = f.t > 1e5 ? n : Math.min(n - l.d, (v * dt) / 10); l.d += step;
        if (f.t < 1e5) for (let m = Math.random(); m < step * 4 * Math.sqrt(8 / f.lines.length); m++) {
          const i = Math.min(n - 1, Math.floor(l.d - Math.random() * step)), x = l.way[3 * i] + rnd(-20, 20), z = l.way[3 * i + 1] + rnd(-20, 20), u = (l.way[3 * i + 3] - l.way[3 * i]) / 10, w = (l.way[3 * i + 4] - l.way[3 * i + 1]) / 10;
          puff(x, Terrain.height(x, z) + 5, z, u * v * 0.45, rnd(1, 5) - v * 0.12, w * v * 0.45, rnd(26, 42) * Math.max(0.9, f.big) * Math.min(1.5, 0.45 + v / 18), rnd(14, 30));
        }
        if (l.d >= n - 1e-6) for (let i = 0; i < (clamp(f.m3 / 50, 30, 420) * Math.min(1, 12 / this.flows.length)) / f.lines.length; i++) {      // the snow it leaves, in lumps
          const q = Math.max(0, Math.floor(n - Math.random() ** 2 * 9)), x = l.way[3 * q] + rnd(-17, 17), z = l.way[3 * q + 1] + rnd(-17, 17);
          if (!this.onPiste(x, z)) f.bits.push(lump(x, z, rnd(0.5, 1.8) * f.big));
        }
        else for (const r of f.runs) coming.add(r);
      }
      bits += f.bits.length;
    }
    // what lies on the pistes, once it has arrived, and less of it as the groomers get on
    const on = heaps.filter((r) => !coming.has(r)).map(({ heap: h }) => {
      const n = clamp(h.all / 40, 24, 120) / h.at.length, big = clamp(Math.cbrt(h.all / 8000), 0.6, 1.6);
      if (!h.bits) { h.bits = []; h.at.forEach(([x, z], k) => { while (h.bits.length < n * (k + 1)) h.bits.push(lump(x + rnd(-17, 17), z + rnd(-17, 17), rnd(0.5, 1.8) * big)); }); }
      return h.bits.slice(Math.floor((1 - h.left / h.all) * h.bits.length));
    });
    bits += on.reduce((a, b) => a + b.length, 0);
    this._covers = (this._covers || []).filter((m) => { const r = m.userData.run; if (r.heap === m.userData.heap && Net.runs.includes(r)) return true; this.scene.remove(m); m.geometry.dispose(); return false; });
    for (const r of heaps) {
      if (coming.has(r)) continue;
      let m = this._covers.find((x) => x.userData.run === r);
      if (!m) { m = this.cover(r.heap); m.userData.run = r; m.userData.heap = r.heap; this._covers.push(m); this.scene.add(m); }
      const n = m.geometry.attributes.position.count, from = 6 * Math.floor(((1 - r.heap.left / r.heap.all) * n) / 6); m.geometry.setDrawRange(from, n - from);
    }
    if (bits !== this._bits) { this._bits = bits; this.mesh('lump', [...this.flows.flatMap((f) => f.bits), ...on.flat()]); }
    this.drift(P, dt);
  },
  // Puffs of cloud P move on by dt seconds and thin out. thick: how much one hides, falls: it sinks instead of billowing up
  drift(P, dt) {
    const A = P.geometry.attributes, N = A.position.count; let alive = 0; const white = [0.97, 0.985, 1].map((c) => c * (1 - 0.6 * Groom.dark));
    for (let i = 0; i < N; i++) {
      const q = P.v[i];
      if (!q) continue;
      q.t += dt; const a = q.t / q.life;
      if (a >= 1) { P.v[i] = null; A.color.setXYZW(i, 0, 0, 0, 0); alive++; continue; }
      const slow = Math.exp(-dt / 3); q.vx *= slow; q.vz *= slow; q.vy = q.vy * slow + (q.falls || (q.c ? 0 : 0.5)) * dt;
      const x = A.position.getX(i) + q.vx * dt, z = A.position.getZ(i) + q.vz * dt, y = Math.max(A.position.getY(i) + q.vy * dt, Terrain.height(x, z) + 2);
      A.position.setXYZ(i, x, y, z); const [r, g, b] = q.c || white;
      A.color.setXYZW(i, r, g, b, (q.thick || 0.8) * Math.min(1, a * 12) * (1 - a) ** 1.3); A.puff.setX(i, q.size * (0.6 + 2 * Math.sqrt(a))); alive++;
    }
    P.visible = alive > 0;
    if (alive) for (const k of ['position', 'color', 'puff']) A[k].needsUpdate = true;
  },
  // the rough snow a slide has left on a piste, in squares from the top down, as the groomers clear it
  cover(h) {
    const C = 5, R = 5, at = new Map(), pos = [], col = [], cells = [], rnd = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (const [x, z, d] of h.at) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const I = Math.round(x / C) + i, J = Math.round(z / C) + j, e = 1 - Math.hypot(I * C - x, J * C - z) / (R * C), k = I + ':' + J, v = at.get(k);
      if (e > 0 && Terrain.inside(I * C, J * C) && (!v || e > v.e)) at.set(k, { I, J, e, d });
    }
    for (const v of at.values()) { const q = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => at.get(`${v.I + a}:${v.J + b}`)); if (q.every(Boolean)) cells.push([v.d, q]); }
    const deep = clamp(h.all / (cells.length * C * C || 1), 0.8, 2.6);
    for (const v of at.values()) { v.n = rnd(v.I, v.J); v.y = Terrain.facet(v.I * C, v.J * C).y + 0.15 + deep * Math.min(1, 2.5 * v.e) * (0.25 + 1.1 * v.n); }
    for (const [, [a, b, c, d]] of cells.sort((p, q) => p[0] - q[0])) for (const v of [a, b, c, c, b, d]) { pos.push(v.I * C, v.y, v.J * C); const s = 0.44 + 0.24 * v.n; col.push(s, s * 1.03, s * 1.09, Math.min(1, 5 * v.e)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this._rough || (this._rough = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.95, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
    m.receiveShadow = true; return m;
  },
  cloud(N = 3200) {
    const g = new THREE.BufferGeometry(), put = (k, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage));
    put('position', 3); put('color', 4); put('puff', 1);
    const m = new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
    m.onBeforeCompile = (sh) => {                                                    // soft balls, lit from above, thinning out before they meet the ground
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float puff;\nvoid main() {').replace('gl_PointSize = size;', 'gl_PointSize = size * puff;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  float r = 2.0 * length(gl_PointCoord - 0.5); diffuseColor.a *= smoothstep(1.0, 0.25, r) * smoothstep(0.95, 0.6, gl_PointCoord.y); diffuseColor.rgb *= mix(1.0, 0.86, gl_PointCoord.y);');
    };
    const P = new THREE.Points(g, m); P.frustumCulled = false; P.renderOrder = 5; P.v = new Array(N).fill(null); this.scene.add(P);
    return P;
  },
  // The slopes on the map while the ❄ tool is open: green held, blue shot down, red left to the patrol, each with its danger. Strong orange: as far as the snow
  // would run now. Pale: as far as it ever could. pick: { type, spots } being placed by hand.
  show(on, chosen = null, pick = null) {
    const only = chosen && [].concat(chosen), is = (s) => !only || only.includes(s), dam = pick && GUARDS[pick.type].dam ? pick.plan : null;
    const key = on ? [this._placed, this._sig, this.went, Game.pack, only && only.map((s) => s.id), pick && pick.type, dam && dam.high, ...(pick ? pick.spots.map((p) => [p.x, p.z]) : [])].join() : '';
    if (this._shown === key) return;
    this._shown = key;
    for (const l of this._labels) l.remove();
    this._labels = !on ? [] : this.slopes().filter(is).map((s) => Labels.add(UI.chip(this.danger(s)), 'level', { x: s.x, y: s.y + 25, z: s.z }));
    if (this._map) { this.scene.remove(this._map); this._map.geometry.dispose(); this._map.material.dispose(); this._map = null; }
    if (this._drawn) { this.scene.remove(this._drawn); this._drawn.geometry.dispose(); this._drawn = null; }
    if (!on) return;
    if (dam && dam.pts.length > 1) { this._drawn = this.damMesh(dam); this.scene.add(this._drawn); }
    // while a dam is drawn, the orange shows what happens with it: for the chosen slope, else for the slopes it changes (all that meet it, if it changes none)
    const trial = dam && dam.pts.length > 1 && !dam.msg ? this.tried(dam) : [], changed = trial.filter((t) => t.from !== t.was), quiet = trial.length > 0 && !only;
    const moved = new Map((only ? trial.filter((t) => is(t.s)) : changed.length ? changed : trial).map((t) => [t.s, t.f]));
    const { nx, nz, cell: c, H } = Terrain, COL = { held: [0.1, 0.65, 0.25], turned: [0.1, 0.65, 0.25], blast: [0.1, 0.45, 0.95], open: [0.9, 0.12, 0.1] }, some = this.slopes().filter(is), R = pick && GUARDS[pick.type].reach;
    // How much each corner of the grid belongs to: a way the snow could ever take, one it would take now, a slope (and its colour), what is picked. The picture ends
    // where that falls to a half, so that the squares and lines it is worked out in don't show.
    const N = nx * nz, slot = new Int32Array(N).fill(-1), of = [], V = [];              // for each corner touched: which it is, and those four and the colour (r, g, b, a)
    const round = (x, z, r, f) => {
      const i0 = Math.max(0, Math.ceil((x - r) / c)), i1 = Math.min(nx - 1, Math.floor((x + r) / c)), j1 = Math.min(nz - 1, Math.floor((z + r) / c));
      for (let j = Math.max(0, Math.ceil((z - r) / c)); j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * nx + i; let o = slot[k];
        if (o < 0) { o = slot[k] = V.length; of.push(k); V.push(0, 0, 0, 0, 0, 0, 0, 0); }
        f(o, i * c - x, j * c - z);
      }
    };
    const trail = (f, m) => { for (const { way, n } of f ? f.lines : []) for (let i = 0; ; i = Math.min(n, i + 3)) { round(way[3 * i], way[3 * i + 1], 44, (o, x, z) => { const w = 1 - (x * x + z * z) / 2000; if (w > V[o + m]) V[o + m] = w; }); if (i >= n) break; } };
    const bell = (d) => { const u = Math.abs(d) / SIDE; return u < 0.5 ? 0.75 - u * u : u < 1.5 ? (1.5 - u) ** 2 / 2 : 0; };
    const fill = (q, f) => round(q.x, q.z, 1.5 * SIDE, (o, x, z) => f(o, bell(x) * bell(z)));
    const wind = pick && GUARDS[pick.type].keeps;                                         // (then the ground shows where the snow drifts, so the rest stays pale)
    if (!wind && !quiet) for (const s of new Set(only ? [...some, ...some.flatMap((x) => this.chain(x).map((k) => k.s))] : some)) if (!moved.has(s)) trail(this.slide(s), 1);
    if (!wind && !quiet) for (const s of some) if (!moved.has(s)) trail(s.most, 0);
    for (const f of moved.values()) trail(f, 1);
    for (const s of this.slopes()) { const t = [...COL[this.state(s)], wind ? (is(s) ? 0.15 : 0) : !only ? 0.45 : is(s) ? 0.55 : 0.13]; for (const q of s.squares) fill(q, (o, w) => { V[o + 2] += w; for (let k = 0; k < 4; k++) V[o + 4 + k] += w * t[k]; }); }
    if (pick && !GUARDS[pick.type].dam) for (const q of R ? [...this.squares.values()].filter((x) => pick.spots.some((p) => Math.hypot(x.x - p.x, x.z - p.z) < R)) : this.pick(pick.spots, pick.type).squares) fill(q, (o, w) => { V[o + 3] += w; });
    if (R || dam) for (const p of pick.spots) round(p.x, p.z, 15, (o, x, z) => { V[o + 3] = Math.max(V[o + 3], 3 - (x * x + z * z) / 60); });                 // where it stands
    const num = new Int32Array(N).fill(-1), done = new Uint8Array(N), pos = [], mask = [], tone = [], idx = [], add = (k) => {
      if (num[k] < 0) {
        const o = slot[k], x = (k % nx) * c, z = Math.floor(k / nx) * c, w = o < 0 ? 1 : V[o + 2] || 1; num[k] = pos.length / 3; pos.push(x, Math.max(H[k], Terrain.height(x, z)) + 1.2, z);
        for (let m = 0; m < 4; m++) { mask.push(o < 0 ? 0 : V[o + m]); tone.push(o < 0 ? 0 : V[o + 4 + m] / w); }
      }
      return num[k];
    };
    for (const q of of) {
      const o = slot[q];
      if (Math.max(V[o], V[o + 1], V[o + 2], V[o + 3]) > 0.4) for (const k of [q, q - 1, q - nx, q - nx - 1]) {
        if (k < 0 || done[k] || k % nx === nx - 1 || k >= N - nx) continue;
        done[k] = 1; const e = add(k), f = add(k + nx), g = add(k + 1), h = add(k + nx + 1); idx.push(e, f, g, g, f, h);
      }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    for (const [name, v, n] of [['position', pos, 3], ['mask', mask, 4], ['tone', tone, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec4 mask;\nattribute vec4 tone;\nvarying vec4 vMask;\nvarying vec4 vTone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMask = mask; vTone = tone;');
      sh.fragmentShader = 'varying vec4 vMask;\nvarying vec4 vTone;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
  vec4 w = max(fwidth(vMask), 1e-4), on = smoothstep(0.5 - w, 0.5 + w, vMask), rim = 1.0 - smoothstep(w, 2.5 * w, abs(vMask - 0.5));
  vec4 paint = vec4(1.0, 0.45, 0.05, ${chosen ? 0.2 : 0.12} * on.x);
  paint = mix(paint, vec4(1.0, 0.45, 0.05, min(1.0, 0.5 + 0.4 * rim.y)), max(on.y, rim.y * 0.9));
  paint = mix(paint, vec4(vTone.rgb, vTone.a * (1.0 + 0.7 * rim.z)), max(on.z, rim.z * 0.9));
  paint = mix(paint, vMask.w > 2.0 ? vec4(1.0, 1.0, 1.0, 0.95) : vec4(${R ? '0.3, 0.85, 1.0, 0.7' : '1.0, 1.0, 1.0, 0.75'}), on.w);
  diffuseColor = paint;`);
    };
    m.customProgramCacheKey = () => `avalanche ${!!chosen} ${!!R}`;
    this._map = new THREE.Mesh(g, m);
    this._map.renderOrder = 2; this.scene.add(this._map);
  },
};
