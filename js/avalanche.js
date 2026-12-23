'use strict';
// Avalanches: open slopes of about 35 to 50 degrees let their snow go when much has fallen. What lies below stays closed until
// an exploder or the ski patrol has brought it down. Barriers hold it where it lies.

// holds: cm of loose snow it keeps in place; reach: how far round it brings the snow down (m); less: share of the snow it keeps out.
// cost: of each exploder, of barriers for one square of the slope, of a metre of fence; shot: of firing it once
const GUARDS = {
  bridge: { name: 'Steel snow bridges', holds: 170, cost: 55000, desc: 'Rows of steel beams across the slope hold the snow where it lies: nothing comes down, nothing has to close.' },
  net: { name: 'Snow nets', holds: 150, cost: 45000, desc: 'Steel nets on leaning posts do the same for less, and are hard to see from afar.' },
  rake: { name: 'Timber snow rakes', holds: 60, cost: 22000, desc: 'Logs on props, the old way. Cheap, but after a big storm the snow comes over the top.' },
  gazex: { name: 'Gazex exploder', reach: 90, cost: 110000, shot: 150, desc: 'A steel pipe that fires a gas mixture down at the snow, by remote control before opening.' },
  obellx: { name: "O'Bellx exploder", reach: 65, cost: 70000, shot: 120, desc: 'A gas-filled bell on a post, set down by helicopter. For small slopes.' },
  tower: { name: 'Wyssen blasting tower', reach: 130, cost: 190000, shot: 300, desc: 'A leaning mast that lowers charges over the snow. Reaches furthest.' },
  fence: { name: 'Drift fence', less: 0.45, cost: 700, desc: 'Stands above the slope and catches snow the wind would blow into it. Fewer dangerous days, not none.' },
};
const DANGER = [null, { name: 'low', css: '#8cc63f' }, { name: 'moderate', css: '#e8cf00' }, { name: 'considerable', css: '#ff9200' }, { name: 'high', css: '#e0241b' }, { name: 'very high', css: '#7a0c14' }];
const SIDE = 50;                             // slopes are made of squares this wide (m)
const LOOSE = 25, SETTLE = 0.6;              // cm of loose snow that make a slope dangerous; how much of it is still loose a day later
const TEAM = 600, TEAM_TIME = 25 * 60, FIRE = 20;       // a further patrol team: € a day; how long a team takes for one slope, and from one exploder to the next (s)
const GUARD_SCALE = 2;                       // drawn larger than life, like people and carriers

const Avalanche = {
  reset(scene) { this.scene = scene; this.jobs = []; this.loaded = new Set(); this.flows = []; this.until = new Map(); this.shots = 0; this._mesh = {}; this._puffs = this._map = this._shown = this._placed = this._shut = this._bits = null; this._sig = this._v = this._slopes = null; this.squares = new Map(); this._ground = null; },
  key(x, z) { return Math.floor(x / SIDE) + Math.floor(z / SIDE) * this.wide; },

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
      const x = (i0 + n / 2) * c, z = (j0 + n / 2) * c;
      // the wind mostly blows from the north-west, so more snow lies on slopes facing south-east
      j.all.set(j.k, { k: j.k, x, z, y: Terrain.height(x, z), deg: (Math.atan(g) * 180) / Math.PI, lee: 1 - (0.18 * (gx + gz)) / g, way: this.way(x, z) });
    }
    this._ground = j.v; this.squares = j.all; this._job = null;
    return true;
  },
  // down the fall line, the straighter on the faster, until friction stops it: x, z and speed (m/s) every 10 m
  way(x, z) {
    const out = [], e = 15; let dx = 0, dz = 0, v2 = 4;
    for (let k = 0; k < 250; k++) {
      out.push(x, z, Math.sqrt(v2));
      const gx = (Terrain.height(x + e, z) - Terrain.height(x - e, z)) / (2 * e), gz = (Terrain.height(x, z + e) - Terrain.height(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1e-6;
      const m = Math.min(0.85, Math.sqrt(v2) / 45); dx = dx * m - (gx / g) * (1 - m); dz = dz * m - (gz / g) * (1 - m);
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const s = -(gx * dx + gz * dz), cos = 1 / Math.hypot(1, s);
      v2 += (20 / cos) * (9.81 * cos * (s - 0.52) - v2 / 600);
      if (v2 <= 0 || !Terrain.inside(x + dx * 10, z + dz * 10)) break;
      x += dx * 10; z += dz * 10;
    }
    return new Float32Array(out);
  },
  // The slopes that matter: open squares side by side whose snow would reach a piste, a lift or a building, in pieces of a few hectares.
  slopes() {
    const left = Terrain.trees ? Terrain.trees.left : 0;
    if (this._v === Net.version && this._t === Terrain.version && this._l === left) return this._slopes;
    this.survey(); this._v = Net.version; this._t = Terrain.version; this._l = left;
    const runs = Net.runs.filter((r) => !r.planned), lifts = Net.lifts.filter((l) => !l.planned), huts = Net.nodes.filter((n) => n.base || n.food);
    const sig = [this._t, left, ...runs.map((r) => [r.id, r.width, Math.round(r.len)]), ...lifts.map((l) => [l.name, l.a.id, l.b.id]), ...huts.map((n) => n.id)].join();
    if (sig === this._sig) return this._slopes;
    this._sig = sig;
    // which piste, and which lift or building, lies at each point of the grid
    const { nx, nz, cell: c } = Terrain, onRun = new Int16Array(nx * nz).fill(-1), onThing = new Int16Array(nx * nz).fill(-1), things = [];
    const mark = (map, x, z, r, id) => {
      const R = Math.ceil(r / c), i0 = Math.round(x / c), j0 = Math.round(z / c);
      for (let j = Math.max(0, j0 - R); j <= Math.min(nz - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(nx - 1, i0 + R); i++) if ((i * c - x) ** 2 + (j * c - z) ** 2 <= r * r) map[j * nx + i] = id;
    };
    runs.forEach((r, id) => r.dense.forEach((p, i) => { if (!p.deck && i % 2 === 0) mark(onRun, p.x, p.z, r.width / 2 + 10, id); }));
    for (const l of lifts) {
      const id = things.push(l) - 1; mark(onThing, l.a.x, l.a.z, 25, id); mark(onThing, l.b.x, l.b.z, 25, id);
      if (l.profileP) for (const t of l.profileP.prof.slice(1, -1)) mark(onThing, l.a.x + l.dir.ux * t.s, l.a.z + l.dir.uz * t.s, 12, id);
    }
    for (const n of huts) mark(onThing, n.x, n.z, 25, things.push(n) - 1);
    const trees = new Map(), T = Terrain.trees;
    if (T) for (let i = 0; i < T.alive.length; i++) if (T.alive[i]) { const k = this.key(T.pts[3 * i], T.pts[3 * i + 1]); trees.set(k, (trees.get(k) || 0) + 1); }
    const bad = new Map(), at = (x, z) => Math.round(z / c) * nx + Math.round(x / c);
    for (const q of this.squares.values()) {
      if (trees.get(q.k) > 2) continue;                                            // forest holds the snow
      if ([-15, 0, 15].reduce((a, u) => a + [-15, 0, 15].filter((v) => onRun[at(q.x + u, q.z + v)] >= 0).length, 0) > 4) continue;       // and so do groomers
      q.runs = new Set(); q.things = new Set();
      for (let i = 0; i < q.way.length; i += 3) { const p = at(q.way[i], q.way[i + 1]); if (onRun[p] >= 0) q.runs.add(runs[onRun[p]]); if (onThing[p] >= 0) q.things.add(things[onThing[p]]); }
      if (q.runs.size || q.things.size) bad.set(q.k, q);
    }
    this.onPiste = (x, z) => onRun[at(x, z)] >= 0;
    const seen = new Set(), out = [], w = this.wide, beside = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
    for (const q of bad.values()) {
      if (seen.has(q.k)) continue;
      const all = [q]; seen.add(q.k);
      for (const p of all) for (const d of beside) { const n = bad.get(p.k + d); if (n && !seen.has(n.k)) { seen.add(n.k); all.push(n); } }
      if (all.length < 3) continue;                                                // too small to do harm
      const parts = new Map(), tile = new Map();
      for (const p of all) { const t = Math.floor(p.x / (4 * SIDE)) + ':' + Math.floor(p.z / (4 * SIDE)); if (!parts.has(t)) parts.set(t, []); parts.get(t).push(p); tile.set(p.k, t); }
      for (const [t, few] of [...parts].sort((a, b) => a[1].length - b[1].length)) {        // a few squares left over go with their neighbours
        if (few.length > 3) continue;
        const by = {}; for (const p of few) for (const d of beside) { const o = tile.get(p.k + d); if (o && o !== t) by[o] = (by[o] || 0) + 1; }
        const to = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
        if (to) { for (const p of few) { tile.set(p.k, to); parts.get(to).push(p); } parts.delete(t); }
      }
      for (const squares of parts.values()) out.push(this.slope(squares));
    }
    const names = {};
    for (const s of out.sort((a, b) => b.runs.size - a.runs.size || b.ha - a.ha)) { const n = (names[s.name] = (names[s.name] || 0) + 1); if (n > 1) s.name += ` (${n})`; }
    this._slopes = out; this.fit();
    return out;
  },
  slope(squares) {
    const n = squares.length, mean = (f) => squares.reduce((a, q) => a + f(q), 0) / n, x = mean((q) => q.x), z = mean((q) => q.z), hits = new Map();
    for (const q of squares) for (const e of [...q.runs, ...q.things]) hits.set(e, (hits.get(e) || 0) + (e.kind === 'run' ? 1 : 0.1));
    const all = [...hits].sort((a, b) => b[1] - a[1]).map((e) => e[0]), name = (e) => (e.food ? e.food.name : e.name || 'the lodge');
    return { id: Math.min(...squares.map((q) => q.k)), squares, x, z, y: Terrain.height(x, z), top: squares.reduce((a, q) => (q.y > a.y ? q : a)), ha: n * SIDE * SIDE / 1e4, deg: mean((q) => q.deg),
      runs: new Set(all.filter((e) => e.kind === 'run')), things: all.filter((e) => e.kind !== 'run'), shuts: all.filter((e) => e.kind === 'run' || (e.kind === 'lift' && this.stationUnder(squares, e))), below: all.map(name), name: `above ${name(all[0])}`, guards: [] };
  },
  at(x, z) { const k = this.key(x, z); return this.slopes().find((s) => s.squares.some((q) => q.k === k)); },
  // the slopes above a run, a lift or a building
  over(e) { return this.slopes().filter((s) => s.runs.has(e) || s.things.includes(e)); },

  // ---------- the snow ----------
  level(p = Game.pack) { return 1 + (p >= 8) + (p >= LOOSE) + (p >= 45) + (p >= 75); },
  // cm of loose snow on a square, and on the squares of a slope where nothing holds it
  on(q) { return Math.max(0, Game.pack * q.lee * (1 - (q.less || 0)) - (Game.swept.get(q.k) || 0)); },
  free(s) { return s.squares.filter((q) => (q.hold || 0) < this.on(q)); },
  load(s) { const f = this.free(s); return f.length < 3 ? 0 : f.reduce((a, q) => a + this.on(q), 0) / f.length; },
  // the loose snow after a night with weather w: some has settled, the new comes on top, and a storm drifts it onto the slopes
  after(w) { const p = Game.pack * SETTLE + w.fresh; return p + Math.max(0, w.wind - 35) * 0.3 * Math.min(1, p / 20); },
  // The night: yesterday's snow has settled a little, new snow and what the wind brings come on top. Where much lies and nobody
  // can shoot it down, some of it comes down by itself.
  night() {
    for (const [k, v] of Game.swept) if (v * SETTLE < 1) Game.swept.delete(k); else Game.swept.set(k, v * SETTLE);
    Game.pack = this.after(Game.weather);
    this.until = new Map(); this.shots = 0; this.jobs = []; this.flows = [];
    const down = this.slopes().filter((s) => !this.reached(s) && Math.random() < this.risk(s)), hit = down.flatMap((s) => this.release(s, 'night'));
    this.today();
    if (down.length) UI.toast(`❄ ${down.length > 1 ? `${down.length} avalanches` : 'An avalanche'} came down in the night: ${this.names(down.map((s) => s.name))}.`);
    this.damage(hit);
    const shut = Net.runs.filter((r) => r.shut), last = Math.max(0, ...shut.map((r) => r.shut)), n = this.level();
    if (shut.length) UI.toast(`❄ Avalanche danger ${DANGER[n].name}, ${n} of 5: ${shut.length} piste${shut.length > 1 ? 's' : ''} closed until the slopes above are cleared, ${last < DAY_END ? `the last ${this.till(last)}` : 'some all day'}.`);
  },
  till(t) { return t < DAY_END ? `opens about ${clock(t)}` : 'all day'; },              // (something closed until then)
  risk(s) { return clamp((this.load(s) - 30) / 160, 0, 0.35); },
  // how long groomers need to clear the pistes after it (s): they stand ready where exploders bring it down
  clearing(cm, blast) { return 60 * (blast ? 4 + 0.4 * cm : 20 + 0.5 * cm); },
  // Who brings down which slope today, and when: exploders one after the other, then the patrol, slopes above most pistes first.
  today() {
    const now = Math.max(Game.time, DAY_START), begun = this.jobs.filter((j) => !j.by && j.at - TEAM_TIME < now).slice(0, Game.patrol); let k = 0;
    const teams = Array.from({ length: Game.patrol }, (_, i) => (begun[i] ? begun[i].at : now));      // (what they have begun they finish)
    this.jobs = this.slopes().filter((s) => this.load(s) >= LOOSE).map((s) => {
      if (this.reached(s)) return { s, at: now + FIRE * ++k, by: s.guards.filter((g) => GUARDS[g.type].reach) };
      const old = begun.find((j) => j.s.id === s.id);
      if (old) return { s, at: old.at, by: null };
      const at = (teams[teams.indexOf(Math.min(...teams))] += TEAM_TIME);
      return { s, at: at < DAY_END - 3600 ? at : Infinity, by: null };
    }).sort((a, b) => a.at - b.at);
    this.close();
  },
  // off-piste: does this line cross ground where a slide could come down now?
  across(pts) { return this.loaded.size > 0 && pts.some((p) => this.loaded.has(this.key(p.x, p.z))); },
  // which pistes and lifts are shut now, and until when
  close() {
    const till = new Map(), put = (s, t) => { for (const e of s.shuts) for (const x of Net.whole(e)) till.set(x, Math.max(till.get(x) || 0, t)); };      // (a bent Poma hangs on one rope)
    for (const s of this.slopes()) { const t = Math.max(0, ...s.squares.map((q) => this.until.get(q.k) || 0)); if (t > Game.time) put(s, t); }
    for (const j of this.jobs) put(j.s, j.at + this.clearing(this.load(j.s), j.by));
    this.loaded = new Set(this.jobs.flatMap((j) => j.s.squares.flatMap((q) => { const ks = []; for (let i = 0; i < q.way.length; i += 9) ks.push(this.key(q.way[i], q.way[i + 1])); return ks; })));
    let changed = false;
    for (const e of [...Net.runs, ...Net.lifts]) {
      const t = Math.max(till.get(e) || 0, e.hit === Game.day ? DAY_END : 0), shut = t > Game.time ? t : 0;
      if (!!shut !== !!e.shut) changed = true;
      if (shut && !e.shut && e.queue) Game.sendAway(e, 'avalanche');
      e.shut = shut;
    }
    if (changed) { Net.version++; this._v = Net.version; }                           // (guests look for other ways; the slopes are the same)
  },
  // (a lift with only pylons in the way keeps running)
  stationUnder(squares, l) { return squares.some((q) => { for (let i = 0; i < q.way.length; i += 3) for (const n of [l.a, l.b]) if ((q.way[i] - n.x) ** 2 + (q.way[i + 1] - n.z) ** 2 < 625) return true; return false; }); },
  step(dt) {
    if ((this._c = (this._c || 0) + dt) < FIRE || !this.survey(4)) return;
    const slopes = this._slopes; this._c = 0;
    if (this.slopes() !== slopes) this.today();                                      // something was built or dug: look again
    for (const j of [...this.jobs]) {
      if (Game.time >= j.at) this.damage(this.release(j.s, j.by ? 'blast' : 'patrol', j.by || []));
      else if (!j.by && Math.random() < (this.risk(j.s) * FIRE) / 14400) { UI.toast(`❄ An avalanche came down ${j.s.name}. Nobody was hurt: everything below was closed.`); this.damage(this.release(j.s, 'itself')); }
    }
    this.close();
  },
  // Slope s lets go. The lifts and huts that a big one breaks:
  release(s, how, by = []) {
    const cm = this.load(s), free = this.free(s), clear = Math.max(Game.time, DAY_START) + this.clearing(cm, by.length);
    this.jobs = this.jobs.filter((j) => j.s !== s);
    for (const q of free) { Game.swept.set(q.k, Game.pack * q.lee * (1 - (q.less || 0))); this.until.set(q.k, clear); }
    for (const g of by) this.shots += GUARDS[g.type].shot;
    this.flows.push({ s, by, how, clear, big: clamp(cm / 40, 0.6, 2), t: how === 'night' ? 1e6 : 0, lines: free.map((q) => ({ way: q.way, d: 0 })), bits: [] });
    return cm > (by.length ? 90 : 45) ? s.things.filter((e) => free.some((q) => q.things.has(e))) : [];
  },
  damage(hit) {
    let sum = 0; const names = [];
    for (const e of new Set(hit.flatMap((x) => Net.whole(x)))) {
      if (e.hit === Game.day) continue;
      e.hit = Game.day; names.push(e.kind === 'lift' ? e.name : e.food ? e.food.name : 'the lodge'); sum += Math.round((e.food ? FOOD_TYPES[e.food.type].cost : e.kind === 'lift' ? e.cost : 0) * 0.05);
    }
    if (!names.length) return;
    Game.spend(sum);
    UI.toast(`⚠ It hit ${this.names([...new Set(names)])}. Repairs cost ${money(sum)}${hit.some((e) => e.kind === 'lift') ? ', and the lift stands still today' : ''}. Barriers above hold the snow: see ❄ Avalanches.`);
  },
  names(a) { return a.length > 3 ? `${a.slice(0, 2).join(', ')} and ${a.length - 2} more` : a.join(', '); },
  cost() { return (Game.patrol - 1) * TEAM + (this.shots || 0); },

  // ---------- protection ----------
  // what protects each square and slope now
  fit() {
    for (const q of this.squares.values()) { q.hold = 0; q.less = 0; q.guns = 0; }
    for (const s of this._slopes) s.guards = [];
    for (const g of Game.guards) {
      const T = GUARDS[g.type], under = T.reach ? [...this.squares.values()].filter((q) => Math.hypot(q.x - g.x, q.z - g.z) < T.reach) : g.squares.map((k) => this.squares.get(k)).filter(Boolean), ks = new Set(under.map((q) => q.k));
      for (const q of under) { if (T.holds) q.hold = Math.max(q.hold, T.holds); if (T.less) q.less = T.less; if (T.reach) q.guns++; }
      for (const s of this._slopes) if (s.squares.some((q) => ks.has(q.k))) s.guards.push(g);
    }
    this.look = (this.look || 0) + 1;
  },
  reached(s) { return s.squares.filter((q) => q.guns).length >= 0.6 * s.squares.length; },
  // how safe a slope is: held by barriers, brought down by exploders, or left to the patrol
  state(s) { return s.squares.filter((q) => q.hold).length > s.squares.length - 3 ? 'held' : this.reached(s) ? 'blast' : 'open'; },
  // what it takes to protect slope s with this type, and the price
  plan(s, type) {
    const T = GUARDS[type];
    if (T.holds) { const squares = s.squares.filter((q) => q.hold < T.holds); return { squares, n: squares.length, cost: squares.length * T.cost }; }
    if (T.less) { const squares = s.squares.filter((q) => !q.less), m = squares.length ? Math.round(this.crown(s).length * 8) : 0; return { squares, n: m, cost: m * T.cost }; }
    let left = s.squares.filter((q) => !q.guns); const at = [];
    while (left.length) {                                                            // the fewest places that reach all of it, high up
      const near = (p) => left.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < T.reach).length, p = s.squares.reduce((a, q) => (near(q) - near(a) || (q.y - a.y) / 1000) > 0 ? q : a);
      at.push(p); left = left.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) >= T.reach);
    }
    return { at, n: at.length, cost: at.length * T.cost };
  },
  build(s, type, free = false) {
    const p = this.plan(s, type), T = GUARDS[type];
    if (!p.n || (!free && p.cost > Game.money)) return false;
    if (!free) Game.spend(p.cost);
    if (p.at) for (const q of p.at) Game.guards.push({ type, x: q.x, z: q.z, cost: free ? 0 : T.cost }); else Game.guards.push({ type, squares: p.squares.map((q) => q.k), cost: free ? 0 : p.cost });
    this.fit(); this.today();
    return true;
  },
  remove(s, type) {
    for (const g of s.guards.filter((x) => x.type === type)) { Game.money += g.cost * 0.5; Game.guards.splice(Game.guards.indexOf(g), 1); }
    this.fit(); this.today();
  },
  // older saves: their slopes were safe without anything, so exploders stand there already
  gift() {
    for (const s of this.slopes()) this.build(s, ['gazex', 'obellx', 'tower'].reduce((a, b) => (this.plan(s, b).cost < this.plan(s, a).cost ? b : a)), true);
    return Game.guards.length;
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
  // the line along the upper edge of a slope, where a fence stands
  crown(s) {
    let dx = 0, dz = 0; for (const q of s.squares) if (q.way.length > 5) { dx += q.way[3] - q.x; dz += q.way[4] - q.z; }
    const best = new Map(), l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;             // downhill
    for (const q of s.squares) { const u = Math.round((q.x * -dz + q.z * dx) / SIDE), v = q.x * dx + q.z * dz; if (!best.has(u) || v < best.get(u)[0]) best.set(u, [v, u]); }
    const ends = [...best.values()].sort((p, q) => p[1] - q[1]), out = [];
    for (const [v, u] of ends) for (let i = 0; i < SIDE / 8; i++) { const V = v - SIDE * 0.75, U = u * SIDE + i * 8 - SIDE / 2; out.push([U * -dz + V * dx, U * dx + V * dz, -dz, dx]); }
    return out;
  },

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
      if (T.reach) {
        const m = this._basis(g.x, g.z, true).clone(); at[g.type].push(m);
        if (g.type === 'gazex') { const x = g.x - m.elements[8] * 17, z = g.z - m.elements[10] * 17; at.shelter.push(this._basis(x, z, true).clone()); }
      } else if (T.holds) { for (const [x, z] of this.rows(g.squares, 15, 4.6 * GUARD_SCALE)) if (!this.onPiste(x, z)) { const m = this._basis(x, z); if (m.elements[5] > 0.57) at[g.type].push(m.clone()); } }        // (no snow stays on faces over 55 degrees)
      else for (const [x, z, dx, dz] of this.crown({ squares: g.squares.map((k) => this.squares.get(k)).filter(Boolean) })) {
        if (!Terrain.inside(x, z) || this.onPiste(x, z)) continue;
        const e = 4, tilt = Math.atan((Terrain.height(x + dx * e, z + dz * e) - Terrain.height(x - dx * e, z - dz * e)) / (2 * e));
        at[g.type].push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), tilt, 'YZX')).setPosition(x, Terrain.height(x, z), z));
      }
    }
    for (const k in at) this.mesh(k, at[k]);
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
    if (!this.flows.length && !this._bits && !(this._puffs && this._puffs.visible)) return;
    const now = performance.now() / 1000, dt = Math.min(gdt, Math.min(0.1, now - (this._at || now)) * 8); this._at = now;
    const P = this._puffs || (this._puffs = this.cloud()), A = P.geometry.attributes, N = A.position.count, rnd = (a, b) => a + Math.random() * (b - a);
    const puff = (x, y, z, vx, vy, vz, size, life, c = null) => { const i = (P.next = ((P.next || 0) + 1) % N); A.position.setXYZ(i, x, y, z); P.v[i] = { vx, vy, vz, size, life, t: 0, c }; };
    this.flows = this.flows.filter((f) => Game.time < f.clear);
    let bits = 0;
    for (const f of this.flows) {
      if (!f.t && f.how !== 'itself') for (const g of f.by.length ? f.by : [f.s.top]) {   // the shot
        const y = Terrain.height(g.x, g.z) + 6;
        for (const k of [70, 40]) puff(g.x, y, g.z, 0, 0, 0, k, 5, [1, k > 50 ? 0.55 : 0.85, k > 50 ? 0.12 : 0.5]); for (let i = 0; i < 9; i++) puff(g.x, y, g.z, rnd(-6, 6), rnd(1, 5), rnd(-6, 6), rnd(12, 24), rnd(10, 20), [0.42, 0.42, 0.45]);
      }
      f.t += dt;
      if (f.t > 2 || f.how === 'itself') for (const l of f.lines) {
        const n = l.way.length / 3 - 1;
        if (l.d >= n) continue;
        const k = Math.floor(l.d), v = Math.max(9, l.way[3 * k + 2]), step = f.t > 1e5 ? n : Math.min(n - l.d, (v * dt) / 10); l.d += step;
        if (f.t < 1e5) for (let m = 0; m < step * 2 * Math.sqrt(8 / f.lines.length); m++) if (Math.random() < 0.9) {
          const i = Math.min(n - 1, Math.floor(l.d - Math.random() * step)), x = l.way[3 * i] + rnd(-20, 20), z = l.way[3 * i + 1] + rnd(-20, 20), u = (l.way[3 * i + 3] - l.way[3 * i]) / 10, w = (l.way[3 * i + 4] - l.way[3 * i + 1]) / 10;
          puff(x, Terrain.height(x, z) + 5, z, u * v * 0.45, rnd(1, 5) - v * 0.12, w * v * 0.45, rnd(26, 42) * f.big * Math.min(1.8, 0.8 + l.d / 50), rnd(12, 26));
        }
        if (l.d >= n - 1e-6) for (let i = 0; i < Math.min(26, 160 / f.lines.length + 6); i++) {                            // the snow it leaves, in lumps
          const q = Math.max(0, Math.floor(n - Math.random() ** 2 * 9)), x = l.way[3 * q] + rnd(-17, 17), z = l.way[3 * q + 1] + rnd(-17, 17), r = rnd(0.5, 1.8) * Math.sqrt(f.big);
          f.bits.push(new THREE.Matrix4().compose(new THREE.Vector3(x, Terrain.height(x, z) + r * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 3), rnd(0, 6), 0)), new THREE.Vector3(r, r * 0.75, r * rnd(0.8, 1.4))));
        }
      }
      bits += f.bits.length;
    }
    if (bits !== this._bits) { this._bits = bits; this.mesh('lump', this.flows.flatMap((f) => f.bits)); }
    let alive = 0;
    for (let i = 0; i < N; i++) {
      const q = P.v[i];
      if (!q) continue;
      q.t += dt; const a = q.t / q.life;
      if (a >= 1) { P.v[i] = null; A.color.setXYZW(i, 0, 0, 0, 0); alive++; continue; }
      const slow = Math.exp(-dt / 3); q.vx *= slow; q.vz *= slow; q.vy = q.vy * slow + (q.c ? 0 : 0.5 * dt);
      const x = A.position.getX(i) + q.vx * dt, z = A.position.getZ(i) + q.vz * dt, y = Math.max(A.position.getY(i) + q.vy * dt, Terrain.height(x, z) + 2);
      A.position.setXYZ(i, x, y, z); const [r, g, b] = q.c || [0.97, 0.985, 1];
      A.color.setXYZW(i, r, g, b, 0.8 * Math.min(1, a * 12) * (1 - a) ** 1.3); A.puff.setX(i, q.size * (0.6 + 2 * Math.sqrt(a))); alive++;
    }
    P.visible = alive > 0;
    if (alive) for (const k of ['position', 'color', 'puff']) A[k].needsUpdate = true;
  },
  cloud() {
    const N = 1600, g = new THREE.BufferGeometry(), put = (k, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage));
    put('position', 3); put('color', 4); put('puff', 1);
    const m = new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
    m.onBeforeCompile = (sh) => {                                                    // soft balls, lit from above, thinning out before they meet the ground
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float puff;\nvoid main() {').replace('gl_PointSize = size;', 'gl_PointSize = size * puff;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  float r = 2.0 * length(gl_PointCoord - 0.5); diffuseColor.a *= smoothstep(1.0, 0.25, r) * smoothstep(0.95, 0.6, gl_PointCoord.y); diffuseColor.rgb *= mix(1.0, 0.86, gl_PointCoord.y);');
    };
    const P = new THREE.Points(g, m); P.frustumCulled = false; P.renderOrder = 5; P.v = new Array(N).fill(null); this.scene.add(P);
    return P;
  },
  // The slopes on the map while the ❄ tool is open: green held, blue shot down, red left to the patrol, and where their snow would run.
  show(on, chosen = null) {
    const key = on ? [this._placed, this._sig, chosen && chosen.id].join() : '';
    if (this._shown === key) return;
    this._shown = key;
    if (this._map) { this.scene.remove(this._map); this._map.geometry.dispose(); this._map.material.dispose(); this._map = null; }
    if (!on) return;
    const { nx, cell: c, H } = Terrain, tint = new Map(), n = Math.round(SIDE / c), COL = { held: [0.1, 0.65, 0.25], blast: [0.1, 0.45, 0.95], open: [0.9, 0.12, 0.1] };
    for (const s of this.slopes()) if (!chosen || s === chosen) for (const q of s.squares) for (let i = 0; i < q.way.length; i += 3) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
      const k = Math.floor(q.way[i + 1] / c + b) * nx + Math.floor(q.way[i] / c + a); if (!tint.has(k)) tint.set(k, [1, 0.55, 0.1, chosen ? 0.42 : 0.2]);
    }
    for (const s of this.slopes()) for (const q of s.squares) for (let k = 0; k < n * n; k++) tint.set((Math.floor(q.k / this.wide) * n + Math.floor(k / n)) * nx + (q.k % this.wide) * n + (k % n), [...COL[this.state(s)], !chosen ? 0.45 : s === chosen ? 0.55 : 0.13]);
    const pos = [], col = [];
    for (const [k, t] of tint) {
      const i = k % nx, j = Math.floor(k / nx);
      if (i < 0 || j < 0 || i >= nx - 1 || j >= Terrain.nz - 1) continue;
      for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { pos.push((i + a) * c, Math.max(H[(j + b) * nx + i + a], Terrain.height((i + a) * c, (j + b) * c)) + 1.2, (j + b) * c); col.push(...t); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this._map = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this._map.renderOrder = 2; this.scene.add(this._map);
  },
};
