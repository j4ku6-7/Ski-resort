'use strict';
// The snow on the ground, and the snow the player makes. How cold it is at each height decides whether snow or rain falls and what melts; guests scrape some off.
// Where too little is left a piste closes. Against that: a reservoir, fed by a real stream, and machines beside the pistes. Nothing of it is given for free.

// max: m³ of snow an hour in very cold air; from, full: the wet-bulb temperatures (°C) where it starts and where it gives that much; kw: fan and compressor;
// reach: how far along the piste its snow falls, either way (m); loss: what blows away or dries up on the way down; care: € a day.
// After the makers' figures in Bächler's table of 2022. shortcut: none is given for the TR10 and TT10, they count like the Titan, until TechnoAlpin publishes one
const GUNS = {
  titan: { name: 'DemacLenko Titan 4.0', icon: '🔵', max: 120, from: -1.5, full: -11, kw: 23, reach: 60, loss: 0.1, cost: 32000, care: 45, wheels: true, desc: 'A fan gun on a sledge: throws far and starts in mild cold. You can move it whenever you like.' },
  tr10: { name: 'TechnoAlpin TR10', icon: '🟡', max: 120, from: -1.5, full: -11, kw: 23, reach: 60, loss: 0.1, cost: 32000, care: 45, wheels: true, desc: 'The same kind of fan gun from the other big maker, with 24 nozzles. Can be moved too.' },
  tt10: { name: 'TechnoAlpin TT10 on a tower', icon: '🗼', max: 120, from: -1.5, full: -11, kw: 23, reach: 75, loss: 0.12, cost: 42000, care: 45, desc: 'The fan gun on a fixed tower: reaches further, and groomers and guests pass below it.' },
  eos: { name: 'DemacLenko EOS lance', icon: '📏', max: 69, from: -2, full: -9, kw: 2, reach: 35, loss: 0.25, cost: 9000, care: 12, desc: 'A 10 m lance: cheap, silent and hardly needs power. It wants colder air, and the wind takes a quarter of its snow.' },
  tl8: { name: 'TechnoAlpin TL8 lance', icon: '📏', max: 69, from: -2, full: -9, kw: 4, reach: 35, loss: 0.25, cost: 9000, care: 12, desc: 'The other maker\'s lance, just as high.' },
  factory: { name: 'TechnoAlpin Snowfactory', icon: '🧊', max: 8.7, steady: true, kw: 180, reach: 60, loss: 0, cost: 350000, care: 150, desc: 'A container that freezes flakes of ice, whatever the weather, even at +15 °C: about 200 m³ a day. It takes water from the mains and a lot of power.' },
};
// r: half its width at the rim, long: how much longer than wide, deep: m; m3: what it holds
const PONDS = {
  small: { name: 'Small reservoir', m3: 8000, r: 22, long: 26, deep: 6, cost: 200000 },
  medium: { name: 'Reservoir', m3: 30000, r: 34, long: 38, deep: 9, cost: 600000 },
  large: { name: 'Big reservoir', m3: 90000, r: 48, long: 58, deep: 12, cost: 1500000 },
};
const PUMP = 40, PUMP_COST = 90000;          // l/s that one pump brings to the machines, enough for about three fan guns in very cold air
const INTAKE_COST = 40000, PIPE_COST = 60;   // a weir in the stream; a metre of buried pipe and cable
const TAKE = 0.5, TAKE_MOST = 30;           // how much of a stream may be taken in all, and l/s for one intake: a small reservoir fills in three days
const POWER = 0.2, LIFT_KWH = 0.0042;        // € per kWh; kWh to bring 1 m³ of water 1 m up
const NOZZLE = 200;                          // the pressure a machine needs, as metres of water
const SNOW_WATER = 0.4, MADE_PACK = 0.89;    // m³ of water in 1 m³ of made snow, and what is left of that snow once groomed (450 kg/m³)
const BED = 50;                              // a piste's snow is known for every 50 m of it
const BARE = 10, STONY = 20;                 // cm: below, a piste is closed; below, stones come through
const SCRAPE = 0.0005;                       // cm that one guest takes off a red piste of the usual width
const NEW_PACK = 0.22;                       // cm of groomed snow from 1 cm of new snow (100 kg/m³)
const SHRINK = 0.02;                        // how much of a cover goes each day by itself: it settles, and the ground below is warm. The winter never ends here, so this sets how deep it gets
const FIRST = 25;                            // cm that lie everywhere when a resort opens
const COLDER = { jasna: -2, lomnica: -2.5 }; // °C, against the Alps at the same height
const LANDS = 41;                            // the natural snow is known for every 100 m of height, up to 4000 m
const USUAL = [[0, 0], [800, 3], [1000, 8], [1300, 20], [1600, 42], [2000, 80], [2500, 98], [4000, 110]];      // m above sea level, cm of it on average: what this weather leaves in the end

const Snow = {
  reset(scene) { this.scene = scene; this.streams = this.read(); this._mesh = {}; this._ghost = { scene, _mesh: {}, _mat: this._ghost ? this._ghost._mat : null }; this._ponds = []; this._plans = []; this._labels = []; this._trial = this._puffs = this._map = this._shown = this._placed = this._seen = this._where = null; this.k = 0; this.land = this.usual(FIRST); Game.snow = { ponds: [], guns: [], plans: [], target: 40, day: false, auto: false, bill: 0, made: 0, used: 0, next: 1 }; },

  // ---------- how cold it is ----------
  // the mean of a day at 2000 m (°C) after one with `was`: cold and mild spells last for days
  mean(was = null) { const m = -6 + (COLDER[Terrain.map.key] || 0); return Math.round((m + (was == null ? 0 : 0.75 * (was - m)) + (Math.random() + Math.random() + Math.random() - 1.5) * 6) * 10) / 10; },
  // °C at height y (above the map's lowest point) at time t, which goes on counting after midnight. The night leads from today's weather to tomorrow's.
  // On clear nights the cold air sinks into the valleys, so that it is hardly milder there than above.
  air(y, t = Game.time) {
    const a = Game.weather, b = Game.nextWeather, h = t / 3600, f = clamp((h - 16.5) / 16, 0, 1), mix = (p, q) => p + (q - p) * f;
    const swing = mix(WEATHER[a.kind].swing, WEATHER[b ? b.kind : a.tomorrow].swing) * Math.cos(((h - 14) / 12) * Math.PI), from = a.temp == null ? -6 : a.temp, to = b ? b.temp : a.ahead;
    return mix(from, to == null ? from : to) + swing + ((2000 - Terrain.elev(y)) / 1000) * (5 + swing / 3);
  },
  // the same as a wet thermometer shows it, which is what counts for making snow (Stull's formula, 2011)
  wet(y, t = Game.time) {
    const a = Game.weather, b = Game.nextWeather, f = clamp((t / 3600 - 16.5) / 16, 0, 1), T = this.air(y, t), h = WEATHER[a.kind].damp * (1 - f) + WEATHER[b ? b.kind : a.tomorrow].damp * f;
    return T < -20 ? T : T * Math.atan(0.151977 * Math.sqrt(h + 8.313659)) + Math.atan(T + h) - Math.atan(h - 1.676331) + 0.00391838 * h ** 1.5 * Math.atan(0.023101 * h) - 4.686035;
  },
  // how squarely the midday sun shines on the ground at (x, z): 1 on level ground, about 2 on a steep southern slope, 0 on a northern one
  sunny(x, z) {
    const gx = (Terrain.height(x + 20, z) - Terrain.height(x - 20, z)) / 40, gz = (Terrain.height(x, z + 20) - Terrain.height(x, z - 20)) / 40;
    return clamp((1 - 2.16 * gz) / Math.hypot(1, gx, gz), 0, 2.2);
  },

  // ---------- the snow on the ground ----------
  // how much of the snow that falls on the upper mountain falls at height y: the valleys get less
  share(y) { return clamp(0.55 + (0.45 * (Terrain.elev(y) - 1000)) / 1000, 0.4, 1); },
  // What an hour at time t does to a cover of cm: `falls` cm of new snow higher up, or rain where it is too warm, and what the air and the sun melt (Pellicciotti's formula, 2005)
  after(cm, y, sun, t, falls) {
    const T = this.air(y, t), h = (t / 3600) % 24, light = h > 7.5 && h < 17 ? 420 * Math.sin(((h - 7.5) / 9.5) * Math.PI) * WEATHER[Game.weather.kind].vis : 0;
    return clamp(cm * (1 - SHRINK / 24) + falls * this.share(y) * clamp((1.5 - T) / 2, 0, 1) * NEW_PACK - (0.05 * Math.max(0, T) * (falls ? 3 : 1) + 0.0094 * 0.4 * light * sun * clamp((T + 1) / 2, 0, 1)) / 4.5, 0, 300);
  },
  // the natural snow in a usual midwinter, at least `least` cm: for every 100 m of height, on the shady and the sunny side
  usual(least = 0) {
    return Float32Array.from({ length: 2 * LANDS }, (_, i) => {
      const e = 100 * (i >> 1), k = Math.max(1, USUAL.findIndex(([h]) => h >= e)), [a, p] = USUAL[k - 1], [b, q] = USUAL[k];
      return Math.max(least, (p + ((q - p) * (e - a)) / (b - a)) * Terrain.snowfall * (i % 2 ? 0.75 : 1.2));
    });
  },
  // cm of it at height y where the sun shines like that
  natural(y, sun = 1) {
    const e = clamp(Terrain.elev(y) / 100, 0, LANDS - 1.001), i = e | 0, f = e - i, s = clamp((sun - 0.4) / 1.2, 0, 1), L = this.land, at = (o) => L[2 * i + o] * (1 - f) + L[2 * i + 2 + o] * f;
    return at(0) * (1 - s) + at(1) * s;
  },
  // the middles of run r's stretches from the top down, and how sunny they are
  places(r) {
    if (r._bed !== r.path) { const n = Math.max(1, Math.round(r.path.length / BED)); r._bed = r.path; r._places = Array.from({ length: n }, (_, i) => { const p = r.path.at(((i + 0.5) / n) * r.path.length, {}); return { x: p.x, y: p.y, z: p.z, sun: this.sunny(p.x, p.z) }; }); }
    return r._places;
  },
  // cm of groomed snow on each of them. A new piste has what lies there by nature; when its line changes, the snow stays where it was along it
  bed(r) {
    const P = this.places(r), c = r.cm;
    if (!c) r.cm = Float32Array.from(P, (p) => this.natural(p.y, p.sun));
    else if (c.length !== P.length) r.cm = Float32Array.from(P, (_, i) => c[Math.min(c.length - 1, Math.floor(((i + 0.5) / P.length) * c.length))]);
    return r.cm;
  },
  // the thinnest place of run r: { cm, y }
  thin(r) { const c = this.bed(r); let k = 0; for (let i = 1; i < c.length; i++) if (c[i] < c[k]) k = i; return { cm: c[k], ...this.places(r)[k] }; },
  // what thin snow and running machines take from a guest's enjoyment of run r
  stones(r) { return -4 * clamp((STONY - this.thin(r).cm) / (STONY - BARE), 0, 1); },
  noise(r) { return Game.snow.guns.some((g) => g.out && this.feeds(g).some((f) => f.r === r)) ? -1.5 : 0; },
  why(r) { const t = this.thin(r); return `Too little snow: ${Math.round(t.cm)} cm at ${fmt(Terrain.elev(t.y))} m, it opens with ${BARE}. Make snow there, or wait until enough has fallen`; },

  // Everything up to time t, hour by hour since the opening, so that a night comes out the same whether it is watched or skipped
  until(t) { for (; DAY_START + this.k * 3600 <= t; this.k++) this.hour(DAY_START + this.k * 3600); },
  hour(t) {
    const S = Game.snow, night = t >= DAY_END, plan = night ? Groom.tonight() : null, runs = Net.runs.filter((r) => !r.planned);
    for (const p of S.ponds) { const all = this.inflow(p) * 3.6, m3 = Math.min(PONDS[p.size].m3 - p.water, all); if (m3 > 0) { p.water += m3; S.bill += (this.uphill(p) * POWER * m3) / all; } }
    this.work(t);
    for (const r of runs) {
      const c = this.bed(r), P = this.places(r), falls = plan ? (plan.on.get(r) || 0) / 16 : 0, off = (r.passed || 0) * SCRAPE * [0.6, 1, 1.4][r.diff] * (RUN_WIDTH / r.width); r.passed = 0;
      for (let i = 0; i < c.length; i++) c[i] = this.after(c[i] - off, P[i].y, P[i].sun, t + 1800, falls);
    }
    const falls = night && Game.nextWeather ? Game.nextWeather.fresh / 16 : 0;
    for (let i = 0; i < this.land.length; i++) this.land[i] = this.after(this.land[i], 100 * (i >> 1) - Terrain.map.minH, i % 2 ? 1.6 : 0.4, t + 1800, falls);
    this.check(!night);
  },
  // The groomers push the snow out along each piste, some 100 m either way: from the heaps below the machines to where it is thin
  spread(plan) {
    for (const c of Net.chains()) {
      if (c[0].planned || !(plan.done.get(c[0]) > 0.5)) continue;
      const all = c.flatMap((r) => [...this.bed(r)].map((cm) => ({ cm, w: r.width }))), n = all.length, out = new Float32Array(n);
      all.forEach((a, i) => { for (let d = -2; d <= 2; d++) { let j = i + d; j = j < 0 ? -1 - j : j >= n ? 2 * n - 1 - j : j; j = clamp(j, 0, n - 1); out[j] += (a.cm * a.w * (3 - Math.abs(d))) / 9 / all[j].w; } });
      let k = 0; for (const r of c) for (let i = 0; i < r.cm.length; i++) r.cm[i] = out[k++];
    }
  },
  // close what has too little snow, and open what has enough again. By day a piste is not closed for the last centimetre
  check(day = false, quiet = false) {
    const shut = [], open = [];
    for (const r of Net.runs) {
      if (r.planned) continue;
      const cm = this.thin(r).cm, bare = cm < (r.bare || !day ? BARE : BARE - 2);
      if (bare !== !!r.bare) { r.bare = bare; (bare ? shut : open).push(r); }
    }
    if (!shut.length && !open.length) return;
    Avalanche.close();
    if (quiet || !day) return;
    if (shut.length) UI.toast(`🌨️ ${Avalanche.names(shut.map((r) => r.name))} ${shut.length > 1 ? 'are' : 'is'} closed: too little snow is left.`);
  },
  // the morning after: what was made, and what has to stay closed
  report() {
    const S = Game.snow, thin = Net.runs.filter((r) => r.bare), dry = S.ponds.filter((p) => p.water < 0.05 * PONDS[p.size].m3 && p.tapped);
    if (S.made >= 1) UI.toast(`🌨️ ${fmt(S.made)} m³ of snow made since yesterday, with ${fmt(S.used)} m³ of water.${dry.length ? ' The reservoir ran empty.' : ''}`);
    if (thin.length) UI.toast(`🌨️ Closed for lack of snow: ${Avalanche.names(thin.map((r) => r.name))}. See Snowmaking.`);
    S.last = { made: S.made, used: S.used }; S.made = S.used = 0;
  },

  // ---------- water ----------
  // the streams of this map: { name, x, z, q } with q: l/s in winter, point by point downstream
  read() {
    return ((window.SKI_WATER || {})[Terrain.map.key] || []).map(([name, b]) => {
      const s = atob(b), n = s.length / 6, at = (i, k) => s.charCodeAt(6 * i + 2 * k) | (s.charCodeAt(6 * i + 2 * k + 1) << 8);
      return { name: name || 'the stream', pts: Array.from({ length: n }, (_, i) => ({ x: at(i, 0) * 2, z: at(i, 1) * 2, q: (at(i, 2) / 100) ** 2 })) };
    });
  },
  // the stream nearest to (x, z), within `far` metres: the place on it and what flows there
  stream(x, z, far = 90) {
    let best = null;
    this.streams.forEach((s, k) => s.pts.forEach((p, i) => {
      const n = s.pts[i + 1]; if (!n) return;
      const dx = n.x - p.x, dz = n.z - p.z, t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = p.x + t * dx, pz = p.z + t * dz, d = Math.hypot(x - px, z - pz);
      if (d < far) { far = d; best = { k, name: s.name, x: px, z: pz, q: p.q, d }; }
    }));
    return best;
  },
  // the place of any stream nearest to pond p, and how far that is
  nearest(p) { return this.streams.flatMap((s) => s.pts).reduce((a, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return !a || d < a.d ? { x: q.x, z: q.z, d } : a; }, null); },
  pond(id) { return Game.snow.ponds.find((p) => p.id === id); },
  inflow(p) { return p.taps.reduce((a, t) => a + t.take, 0); },
  // kWh an hour to pump the stream's water up to pond p
  uphill(p) { return p.taps.reduce((a, t) => a + t.take * 3.6 * Math.max(0, p.y - t.y) * LIFT_KWH, 0); },
  // pond p fed from the stream near (x, z)
  tapPlan(p, x, z) {
    const s = this.stream(x, z); if (!s) return { ok: false, msg: 'Tap one of the blue streams.' };
    const taken = [...Game.snow.ponds, ...(p.planned ? [p] : [])].flatMap((o) => o.taps).filter((t) => t.k === s.k).reduce((a, t) => a + t.take, 0), take = Math.min(TAKE_MOST, Math.max(0, s.q * TAKE - taken)), y = Terrain.height(s.x, s.z), len = Math.hypot(s.x - p.x, s.z - p.z, y - p.y);
    const cost = Math.round(INTAKE_COST + len * PIPE_COST);
    return { ok: take >= 0.5 && len < 4000, msg: take < 0.5 ? `Hardly any water is left to take from ${s.name}.` : 'That is too far from the reservoir.', k: s.k, name: s.name, x: Math.round(s.x), z: Math.round(s.z), y, q: s.q, take: +take.toFixed(1), len, cost };
  },
  tap(p, plan) { if (!p.planned) Game.spend(plan.cost); p.tapped = true; this._placed = null; p.taps.push({ k: plan.k, name: plan.name, x: plan.x, z: plan.z, y: +plan.y.toFixed(1), take: plan.take, cost: plan.cost }); },

  // Where a reservoir would lie, long side along the slope: dug into the hill, the dam built from what is dug out, at the height where the two come out even
  // self: the planned one that is to be built there
  pondPlan(size, x, z, self = null) {
    const T = PONDS[size], c = Terrain.cell, no = (msg) => ({ ok: false, msg, size, x, z }), e = 30, R = T.r + 6;
    if (x < R + 70 || z < R + 70 || x > Terrain.W - R - 70 || z > Terrain.D - R - 70) return no('Too close to the edge of the map.');
    const gx = Terrain.height(x + e, z) - Terrain.height(x - e, z), gz = Terrain.height(x, z + e) - Terrain.height(x, z - e), g = Math.hypot(gx, gz), ux = g ? -gz / g : 1, uz = g ? gx / g : 0, L = T.long / 2;
    const A = { x: x - ux * L, z: z - uz * L }, B = { x: x + ux * L, z: z + uz * L }, on = [], taken = Piste.taken();
    for (let j = Math.floor((z - R - L) / c); j <= (z + R + L) / c; j++) for (let i = Math.floor((x - R - L) / c); i <= (x + R + L) / c; i++) {
      const d = segDist(i * c, j * c, A.x, A.z, B.x, B.z), k = j * Terrain.nx + i;
      if (d > R) continue;
      if (taken[k]) return no(`${['', 'A piste', 'A lift', 'A building', 'An avalanche dam'][taken[k]]} is in the way.`);
      on.push({ k, h: Terrain.H[k], deep: clamp((T.r - d) * 0.5, 0, T.deep) });
    }
    if (this.streams.some((s) => s.pts.some((p) => segDist(p.x, p.z, A.x, A.z, B.x, B.z) < R))) return no('A stream runs there. Put it beside the stream.');
    if (Game.snow.ponds.some((p) => Math.hypot(p.x - x, p.z - z) < R + PONDS[p.size].r + (T.long + PONDS[p.size].long) / 2)) return no('Another reservoir is in the way.');
    if (Game.snow.plans.some((p) => p !== self && Math.hypot(p.x - x, p.z - z) < R + PONDS[p.size].r + (T.long + PONDS[p.size].long) / 2)) return no('You planned a reservoir there: build it, or delete the plan.');
    let lo = Math.min(...on.map((q) => q.h)), hi = Math.max(...on.map((q) => q.h)) + T.deep; const steep = hi - T.deep - lo;
    for (let n = 0; n < 20; n++) { const y = (lo + hi) / 2, sum = on.reduce((a, q) => a + (y - q.deep - q.h), 0); if (sum > 0) hi = y; else lo = y; }
    const y = lo, dam = Math.max(...on.map((q) => y - q.h)), wall = Math.max(...on.map((q) => q.h - y)), m3 = on.reduce((a, q) => a + Math.abs(y - q.deep - q.h), 0) * c * c;
    if (dam > 16 || wall > 16 || steep > 34) return no('Too steep here: a reservoir needs fairly flat ground.');
    const felled = Terrain.trees ? Terrain.treesNear([A, B], R + 4) : [], trees = felled.length, pts = [A, B].map((p) => ({ ...p, y }));
    const ops = [{ pts, half: R, margin: 60, bank: 0.6 }, { pts: pts.map((p) => ({ ...p, y: y - T.deep })), half: T.r - 2 * T.deep, margin: 60, bank: 0.5 }];
    return { ok: true, size, x, z, y, ux, uz, ops, changes: new Map(on.map((q) => [q.k, y - q.deep - q.h])), felled, trees, m3, cost: Math.round(T.cost + m3 * EARTH_COST * 1.3 + trees * TREE_COST) };
  },
  dig(plan) {
    const { ops, size, y } = plan, id = Game.snow.next++, short = (o) => ({ ...o, pts: o.pts.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2) })) });
    Terrain.clearTrees(ops[0].pts, ops[0].half + 4); for (const o of ops) Game.dig(short(o)); Net.refreshHeights();
    const p = { id, size, x: Math.round(plan.x), z: Math.round(plan.z), y: +y.toFixed(1), ux: +plan.ux.toFixed(3), uz: +plan.uz.toFixed(3), water: 0, pumps: 1, taps: [], cost: plan.cost };
    Game.spend(plan.cost); Game.snow.ponds.push(p); this.rewire(); this._placed = null;
    return p;
  },
  // ---------- plans ----------
  // A reservoir that is only planned, with the streams meant for it: nothing is paid or dug, and it is in nobody's way, until it is built from the plan
  plan(P) {
    const p = { kind: 'pond', planned: true, id: Game.snow.next++, name: PONDS[P.size].name, size: P.size, x: P.x, z: P.z, y: P.y, ux: P.ux, uz: P.uz, water: 0, taps: [] };
    Game.snow.plans.push(p); this._placed = null; return p;
  },
  // what a planned one would cost as things are now, or what is in its way
  planCost(p) {
    const dig = this.pondPlan(p.size, p.x, p.z, p), pipes = p.taps.reduce((a, t) => a + t.cost, 0);
    return { ok: dig.ok, msg: dig.msg, dig, pipes, build: dig.ok ? dig.cost + pipes : 0, total: dig.ok ? dig.cost + pipes : 0 };
  },
  build(p) {
    const c = this.planCost(p), had = Game.money; if (!c.ok) return { ok: false, msg: `${p.name}: ${c.msg}` };
    if (c.total > had) return { ok: false, msg: `Not enough money to build the ${p.name.toLowerCase()} (${money(c.total)})` };
    this.remove(p); const pond = this.dig(c.dig); for (const t of p.taps) { const q = this.tapPlan(pond, t.x, t.z); if (q.ok) this.tap(pond, { ...q, cost: t.cost }); }     // (the price that was shown; another reservoir may have taken some of the water since)
    return { ok: true, cost: had - Game.money, issues: [], pond };
  },
  addPump(p) { Game.spend(PUMP_COST); p.pumps++; p.cost += PUMP_COST; },

  // ---------- machines ----------
  // Where one set down at (x, z) stands: just beside the nearest piste, blowing across it
  spot(x, z) {
    let best = null, near = 45;
    for (const r of Net.runs) {
      if (r.planned) continue;
      for (let i = 1; i < r.dense.length; i++) {
        const a = r.dense[i - 1], b = r.dense[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), d = segDist(x, z, a.x, a.z, b.x, b.z) - r.width / 2;
        if (d < near && l && !a.deck && !b.deck) { near = d; const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (l * l), 0, 1), side = (x - a.x) * -dz + (z - a.z) * dx >= 0 ? 1 : -1; best = { r, x: a.x + t * dx, z: a.z + t * dz, ox: (-dz / l) * side, oz: (dx / l) * side, dx: dx / l, dz: dz / l }; }
      }
    }
    if (!best) return { ok: false, msg: 'Machines stand beside a piste: tap its edge.' };
    const { r, ox, oz, dx, dz } = best, off = r.width / 2 + 4, p = { x: best.x + ox * off, z: best.z + oz * off };
    if (Net.runs.some((o) => !o.planned && o.dense.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < o.width / 2 + 1))) return { ok: false, msg: 'Another piste runs there: try the other edge.' };
    if (!Terrain.inside(p.x, p.z) || Net.within(Net.footprints(), p.x, p.z, 3)) return { ok: false, msg: 'A building is in the way.' };
    if (Net.within(Avalanche.sites(), p.x, p.z, 2)) return { ok: false, msg: 'An avalanche dam is in the way.' };
    return { ok: true, r, x: +p.x.toFixed(1), z: +p.z.toFixed(1), yaw: +Math.atan2(-ox + dx * 0.5, -oz + dz * 0.5).toFixed(2) };
  },
  // The network a machine can be joined to: reservoirs, and machines that already have a pipe
  mains() { const S = Game.snow; return [...S.ponds.map((p) => ({ x: p.x, z: p.z, pond: p.id })), ...S.guns.filter((g) => this.pond(g.pond)).map((g) => ({ x: g.x, z: g.z, pond: g.pond }))]; },
  // What machines of this type on these spots cost, each joined to the nearest pipe. move: one that is only moved
  quote(type, spots, move = null) {
    const T = GUNS[type], net = this.mains().filter((m) => !move || m.x !== move.x || m.z !== move.z), list = []; let cost = 0;
    for (const s of spots) {
      const from = T.steady ? null : net.reduce((a, m) => (!a || Math.hypot(m.x - s.x, m.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? m : a), null), pipe = from ? Math.round(Math.hypot(from.x - s.x, from.z - s.z) * PIPE_COST) : 0, own = (move ? 0 : T.cost) + pipe;
      list.push({ type, x: s.x, z: s.z, yaw: s.yaw, pond: from ? from.pond : undefined, from: from ? [Math.round(from.x), Math.round(from.z)] : undefined, cost: own }); cost += own;
      if (from) net.push({ x: s.x, z: s.z, pond: from.pond });
    }
    return { list, cost, n: list.length };
  },
  buy(q, move = null) {
    Game.spend(q.cost);
    if (move) Object.assign(move, q.list[0], { cost: move.cost + q.cost, out: 0 }); else Game.snow.guns.push(...q.list.map((g) => ({ ...g, id: Game.snow.next++, out: 0 })));
    this._where = this._placed = null;
  },
  // half of the price comes back. A reservoir's ground is put back too, and its machines go to the nearest other one
  remove(o) {
    const S = Game.snow; if (o.planned) { S.plans.splice(S.plans.indexOf(o), 1); this._placed = null; return; }
    Game.money += o.cost / 2; this._where = this._placed = null;
    if (o.type) { S.guns.splice(S.guns.indexOf(o), 1); return; }
    S.ponds.splice(S.ponds.indexOf(o), 1); Game.money += o.taps.reduce((a, t) => a + t.cost / 2, 0);
    const T = PONDS[o.size], pts = [-1, 1].map((s) => ({ x: o.x + (s * o.ux * T.long) / 2, z: o.z + (s * o.uz * T.long) / 2, y: 0 }));
    Game.dig({ pts, half: T.r + 45, margin: 40, back: true }); Net.refreshHeights(); this.rewire();
  },
  rewire() { for (const g of Game.snow.guns) if (!GUNS[g.type].steady && !this.pond(g.pond)) { const p = [...Game.snow.ponds].sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; g.pond = p ? p.id : undefined; } },
  // the stretches of piste where machine g's snow comes down: { r, i, w: its share }
  feeds(g) {
    const key = Net.version + ':' + Terrain.version, W = this._where && this._where.key === key ? this._where : (this._where = { key, of: new Map() });
    if (W.of.has(g)) return W.of.get(g);
    const R = GUNS[g.type].reach + BED / 2, out = [];
    for (const r of Net.runs) if (!r.planned) this.places(r).forEach((p, i) => { const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < R) out.push({ r, i, w: 1 - d / R }); });
    const sum = out.reduce((a, f) => a + f.w, 0); for (const f of out) f.w /= sum;
    W.of.set(g, out); return out;
  },
  // m³ of snow an hour that a machine of type T makes at wet-bulb temperature tw
  rate(T, tw) { return T.steady ? T.max : T.max * clamp((T.from - tw) / (T.from - T.full), 0, 1); },
  // the least snow (cm) on what machine g is to cover, or null if nothing there needs any
  needs(g) {
    const S = Game.snow; let low = null;
    for (const { r, i } of this.feeds(g)) { const cm = this.bed(r)[i]; if ((r.make && cm < S.target) || (S.auto && cm < STONY)) low = low == null ? cm : Math.min(low, cm); }
    return low;
  },
  // One hour's snowmaking. Water and pumps go to the machines where least snow lies first
  work(t) {
    const S = Game.snow, dark = t >= DAY_END, todo = [];
    for (const g of S.guns) { g.out = 0; const low = dark || S.day ? this.needs(g) : null; if (low != null) todo.push([low, g]); }
    for (const p of S.ponds) p.lift = p.pumps * PUMP * 3.6;
    for (const [, g] of todo.sort((a, b) => a[0] - b[0])) {
      const T = GUNS[g.type], y = Terrain.height(g.x, g.z), p = this.pond(g.pond), can = this.rate(T, this.wet(y, t + 1800)), water = T.steady ? 0 : p ? Math.min(can * SNOW_WATER, p.water, p.lift) : 0, made = T.steady ? can : water / SNOW_WATER;
      if (made < 2) continue;
      if (p && !T.steady) { p.water -= water; p.lift -= water; S.used += water; }
      g.out = made; S.made += made; S.bill += (T.kw + (T.steady ? 0 : water * Math.max(0, y - p.y + NOZZLE) * LIFT_KWH)) * POWER;
      for (const { r, i, w } of this.feeds(g)) r.cm[i] = Math.min(300, r.cm[i] + (100 * made * MADE_PACK * (1 - T.loss) * w) / ((r.path.length / r.cm.length) * r.width));
    }
  },
  // what snowmaking costs until this evening: power so far, and looking after it all
  cost() { const S = Game.snow; return S.bill + S.guns.reduce((a, g) => a + GUNS[g.type].care, 0) + S.ponds.reduce((a, p) => a + 0.02 * PONDS[p.size].m3 + 100, 0); },

  // ---------- for the player ----------
  // the ground the reservoirs take up, as Net.footprints has it for buildings
  sites(of = Game.snow ? Game.snow.ponds : []) { return of.map((p) => { const T = PONDS[p.size]; return { cx: p.x, cz: p.z, ux: p.ux, uz: p.uz, hl: T.long / 2 + T.r + 6, hw: T.r + 6 }; }); },
  // the machine or reservoir at (x, z)
  at(x, z, R = 8) {
    const S = Game.snow, d = (o) => Math.hypot(o.x - x, o.z - z), g = S.guns.reduce((a, b) => (d(b) < (a ? d(a) : R) ? b : a), null);
    return g || [...S.ponds, ...S.plans].find((p) => Net.within(this.sites([p]), x, z, 0)) || null;
  },
  find(id) { return [...Game.snow.guns, ...Game.snow.ponds, ...Game.snow.plans].find((o) => o.id === id) || null; },
  // machines a new piste r runs over move to its edge
  aside(r) { if (!r.planned && Game.snow) for (const g of Game.snow.guns) if (r.dense.some((q) => Math.hypot(q.x - g.x, q.z - g.z) < r.width / 2 + 1)) { const s = this.spot(g.x, g.z); if (s.ok) { Object.assign(g, { x: s.x, z: s.z, yaw: s.yaw }); this._where = this._placed = null; } } },
  // the coming night (or the rest of this one) at height y: the coldest wet-bulb temperature, the hours cold enough for a fan gun, and how much snow one makes in them
  night(y) {
    const N = { low: 99, hours: 0, m3: 0 };
    for (let t = Math.max(DAY_END, DAY_START + this.k * 3600); t < DAY_START + 86400; t += 3600) { const w = this.wet(y, t + 1800), m = this.rate(GUNS.titan, w); N.low = Math.min(N.low, w); if (m >= 2) { N.hours++; N.m3 += m; } }
    return N;
  },
  // what machine g is doing: [in words, how to colour it]
  state(g) {
    const T = GUNS[g.type], S = Game.snow, p = this.pond(g.pond), y = Terrain.height(g.x, g.z), on = this.feeds(g);
    if (g.out) return [`makes ${fmt(g.out)} m³ an hour`, 'pos'];
    if (!on.length) return ['no piste in its reach', 'neg'];
    if (this.needs(g) == null) return on.some((f) => f.r.make) ? ['off: enough snow lies there', ''] : ['off: snowmaking is not switched on for its piste', 'warn'];
    if (!T.steady && !p) return ['off: no reservoir', 'neg'];
    if (!T.steady && p.water < 2) return ['off: the reservoir is empty', 'neg'];
    if (Game.time < DAY_END && !S.day) return ['waits for the evening', ''];
    return !T.steady && this.rate(T, this.wet(y)) < 2 ? [`off: too warm, ${this.wet(y).toFixed(1)}° on the wet thermometer`, 'warn'] : !T.steady && p.lift < 1 ? ['off: the pumps can bring no more water', 'warn'] : ['starts within the hour', ''];
  },

  // ---------- what is seen of it ----------
  depths: { value: 0 }, goal: { value: 40 },       // with the tool open the pistes show how deep the snow is: red, yellow, and blue from the goal on
  ground: { uLand: { value: null }, uWater: { value: null }, uWaterSize: { value: new THREE.Vector2(1, 1) }, uWaterView: { value: 0 }, uBare: { value: 1 } },
  // a small picture of depths of snow, 4 steps a cm, w by h of them
  strip(w = 1, h = 1) { return this.picture(new Uint8Array(4 * w * h), w, h, THREE.RGBAFormat); },
  picture(a, w, h, kind) { const t = new THREE.DataTexture(a, w, h, kind); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; },
  // how wide a stream with q l/s is drawn (m)
  wide(q) { return clamp(3 + 0.32 * Math.sqrt(q), 3.6, 13); },
  // For every 2.5 m of the map how far inside a stream it lies (128: on the bank, 127 steps for 14 m), so that the banks stay sharp however close one looks
  banks() {
    const key = Terrain.map.key; if (this._banks && this._banks.key === key) return this._banks;
    const F = 4, c = Terrain.cell / F, w = (Terrain.nx - 1) * F, h = (Terrain.nz - 1) * F, a = new Uint8Array(w * h);
    for (const { pts } of this.read()) for (let n = 1; n < pts.length; n++) {
      const p = pts[n - 1], q = pts[n], half = this.wide(q.q) / 2, R = half + 14, dx = q.x - p.x, dz = q.z - p.z, L = dx * dx + dz * dz || 1;
      const i1 = Math.min(w - 1, (Math.max(p.x, q.x) + R) / c), j1 = Math.min(h - 1, (Math.max(p.z, q.z) + R) / c);
      for (let j = Math.max(0, Math.ceil((Math.min(p.z, q.z) - R) / c)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((Math.min(p.x, q.x) - R) / c)); i <= i1; i++) {
        const x = (i + 0.5) * c - p.x, z = (j + 0.5) * c - p.z, s = clamp((x * dx + z * dz) / L, 0, 1), v = 128 + ((half - Math.hypot(x - s * dx, z - s * dz)) / 14) * 127;
        if (v > a[j * w + i]) a[j * w + i] = v;
      }
    }
    return (this._banks = { key, a, w, h, c });
  },
  // trees that would stand in the water move to the bank
  dry(pts) {
    const { a, w, h, c } = this.banks(), at = (x, z) => a[clamp((z / c) | 0, 0, h - 1) * w + clamp((x / c) | 0, 0, w - 1)];
    for (let i = 0; i < pts.length; i += 3) for (let n = 0; n < 8 && at(pts[i], pts[i + 1]) > 105; n++) {
      const x = pts[i], z = pts[i + 1], gx = at(x - 4, z) - at(x + 4, z), gz = at(x, z - 4) - at(x, z + 4), l = Math.hypot(gx, gz);
      pts[i] += l ? (3 * gx) / l : 3; pts[i + 1] += l ? (3 * gz) / l : 0;
    }
  },
  // Below the snow line the winter-brown meadows come through, in patches, sooner on the sunny side; and the streams. Added to the ground's shader
  groundLook(sh) {
    Object.assign(sh.uniforms, this.ground);
    sh.fragmentShader = 'uniform sampler2D uLand;\nuniform sampler2D uWater;\nuniform vec2 uWaterSize;\nuniform float uWaterView;\nuniform float uBare;\n' + sh.fragmentShader.replace('  if (uContours > 0.5) {', `  {
    vec3 wn = normalize(vWN); vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * vXZ;
    float white = dot(vColor.rgb, vec3(0.33)), light = min(0.95, dot(gl_FragColor.rgb, vec3(0.33)) / max(0.2, white)), px = max(length(dFdx(vXZ)), length(dFdy(vXZ)));
    float cm = texture2D(uLand, vec2((clamp((vElev + uBase) / 100.0, 0.0, 40.0) + 0.5) / 41.0, 0.25 + 0.5 * clamp((wn.y + 2.16 * wn.z - 0.4) / 1.2, 0.0, 1.0))).r * 63.75;
    if (cm < 30.0 && uBare > 0.5) {
      float patchy = 0.45 * tNoise(q / 47.0) + 0.3 * tNoise(q / 17.0 + 3.0) + 0.25 * mix(tNoise(q / 4.3), 0.5, smoothstep(1.0, 4.0, px));
      vec3 meadow = mix(mix(vec3(0.42, 0.37, 0.22), vec3(0.33, 0.35, 0.18), tNoise(q / 61.0 + 9.0)), vec3(0.27, 0.23, 0.15), 0.6 * tNoise(q / 7.0));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, meadow * light * 1.15, 0.93 * smoothstep(-0.05, 0.05, patchy - 0.26 - 0.045 * min(cm, 8.0) - 0.02 * max(cm - 8.0, 0.0)) * smoothstep(0.55, 0.75, white));
    }
    float w = texture2D(uWater, vXZ / uWaterSize).r;
    if (w > 0.02) {
      float m = (w * 255.0 - 128.0) / 127.0 * 14.0, edge = (tNoise(vXZ / 2.7) - 0.5) * 1.5 * (1.0 - smoothstep(0.5, 3.0, px)), s = max(px, 0.15);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.80, 0.87, 0.93) * light, 0.85 * smoothstep(-s, s, m + edge + 0.9));                                             // ice along the banks
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.11, 0.19, 0.22), vec3(0.20, 0.30, 0.33), tNoise(vXZ / 1.3) * tNoise(vXZ / 4.1 + 5.0) * 1.6) * light, 0.92 * smoothstep(-s, s, m + 1.4 * edge - 0.3));
      if (uWaterView > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.05, 0.42, 0.95), 0.9 * smoothstep(-s, s, m + min(11.0, 1.0 + 1.4 * px)));
    }
  }
  if (uContours > 0.5) {`);
  },

  // a model on the ground at (x, z), its front turned to yaw
  stand(x, z, yaw, y = Terrain.height(x, z), sx = 1, sy = sx) { return new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(sx, sy, sx)).setPosition(x, y, z); },
  // where the machines, pump houses and weirs stand
  place() {
    const S = Game.snow, at = { pumps: [], weir: [] }; for (const k in GUNS) at[k] = [];
    for (const g of S.guns) at[g.type].push(this.stand(g.x, g.z, g.yaw));
    for (const p of S.ponds) {
      const R = PONDS[p.size].r + 6; at.pumps.push(this.stand(p.x - p.uz * R, p.z + p.ux * R, Math.atan2(p.uz, -p.ux), p.y));
      for (const t of p.taps) {
        const s = (this.streams[t.k] || { pts: [] }).pts, i = s.reduce((b, q, j) => (Math.hypot(q.x - t.x, q.z - t.z) < Math.hypot(s[b].x - t.x, s[b].z - t.z) ? j : b), 0), a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
        if (a) at.weir.push(this.stand(t.x, t.z, Math.atan2(b.x - a.x, b.z - a.z), undefined, clamp(this.wide(s[i].q) / 9, 0.55, 1.2)));
      }
    }
    for (const k in at) Avalanche.mesh.call(this, k, at[k]);
    for (const b of this._ponds) { this.scene.remove(b); b.traverse((o) => o.geometry && o.geometry.dispose()); }
    this._ponds = S.ponds.map((p) => this.basin(p));
    for (const o of this._plans) { this.scene.remove(o); o.label.remove(); o.traverse((m) => m.geometry && m.geometry.dispose()); }
    this._plans = S.plans.map((p) => this.ghost(p));
  },
  // a planned one: its shape in blue, like planned lifts, with a wall that shows it even where it would lie in the hill
  ghost(p) {
    const T = PONDS[p.size], G = new THREE.Group(), o = this.outline(T, T.r + 1.6), wall = [], at = ([x, z]) => { const h = Terrain.height(p.x + x * p.ux - z * p.uz, p.z + x * p.uz + z * p.ux) - p.y; return [[x, Math.min(0, h) - 0.5, z], [x, Math.max(0.4, h + 2), z]]; };
    o.forEach((a, i) => { const [p0, p1] = at(a), [q0, q1] = at(o[(i + 1) % o.length]); wall.push(...p0, ...q0, ...p1, ...p1, ...q0, ...q1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); G.add(new THREE.Mesh(g), new THREE.Mesh(this.sheet(T, T.r + 1.6).translate(0, 0.4, 0))); Lifts.initAssets(); Lifts.ghostify(G);
    G.position.set(p.x, p.y, p.z); G.rotation.y = Math.atan2(-p.uz, p.ux); this.scene.add(G); G.label = Labels.add(`📐 ${p.name}`, 'water planned', { x: p.x, y: p.y + 14, z: p.z });
    return G;
  },
  // the outline of a reservoir r wide, round its middle, x along it
  outline(T, r, n = 14) { return Array.from({ length: 2 * n + 2 }, (_, i) => { const s = i <= n ? 1 : -1, a = ((i <= n ? i : i - n - 1) / n - 0.5) * Math.PI; return [s * (T.long / 2 + r * Math.cos(a)), s * r * Math.sin(a)]; }); },
  sheet(T, r) { const o = this.outline(T, r), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap(([x, z], i) => { const [u, w] = o[(i + 1) % o.length]; return [0, 0, 0, u, 0, w, x, 0, z]; }), 3)); g.computeVertexNormals(); return g; },
  // A reservoir as in the photos: stones on the inner bank, water with ice on it, a fence round the crest
  basin(p) {
    const T = PONDS[p.size], G = new THREE.Group(), b = T.r - 2 * T.deep, pos = [], F = new Tint(), rings = [[T.r + 1.6, 0], [T.r, 0.4], [b, 0.4 - T.deep]].map(([r, y]) => this.outline(T, r).map(([x, z]) => [x, y, z]));
    for (let k = 0; k < 2; k++) for (let i = 0, n = rings[0].length; i < n; i++) { const j = (i + 1) % n; pos.push(...rings[k][i], ...rings[k + 1][i], ...rings[k][j], ...rings[k][j], ...rings[k + 1][i], ...rings[k + 1][j]); }
    const bank = new THREE.BufferGeometry(); bank.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bank.computeVertexNormals();
    const floor = this.sheet(T, b); floor.translate(0, 0.4 - T.deep, 0);
    const stone = this._stone || (this._stone = Looks.surf(0x8d877c, 'stone', { snow: 0.34 })), add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; G.add(o); return o; };
    add(bank, stone); add(floor, stone); G.water = add(this.sheet(T, T.r), this.water());
    const o = this.outline(T, T.r + 2.6), posts = []; let left = 0;
    o.forEach((a, i) => { const q = o[(i + 1) % o.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); let d = left; for (; d < l; d += 5) posts.push([a[0] + ((q[0] - a[0]) * d) / l, a[1] + ((q[1] - a[1]) * d) / l]); left = d - l; });
    posts.forEach(([x, z], i) => {
      const [u, w] = posts[(i + 1) % posts.length], gate = (X, Z) => Math.abs(X) < 6.5 && Z > 0;      // open towards the pump house
      if (gate(x, z)) return;
      F.limb([x, -0.6, z], [x, 1.9, z], 0.12, 0.1, 0x7d6248, 'cloth', 5); if (!gate(u, w)) for (const y of [0.95, 1.65]) F.limb([x, y, z], [u, y, w], 0.06, 0.06, 0x8d7355, 'cloth', 4);
    });
    const fence = add(F.done(), this._mat || (this._mat = Looks.tinted())); fence.castShadow = true;
    G.position.set(p.x, p.y, p.z); G.rotation.y = Math.atan2(-p.uz, p.ux); G.pond = p; this.scene.add(G);
    return G;
  },
  // metres of water in reservoir p
  level(p) {
    const T = PONDS[p.size], b = T.r - 2 * T.deep, V = (h) => (Math.PI * h * (3 * b * b + 6 * b * h + 4 * h * h)) / 3 + T.long * h * 2 * (b + h), full = T.deep - 1; let lo = 0, hi = full;
    for (let n = 0; n < 14; n++) { const h = (lo + hi) / 2; if (V(h) / V(full) < p.water / T.m3) lo = h; else hi = h; }
    return lo;
  },
  water() {
    if (this._water) return this._water;
    const m = this._water = new THREE.MeshStandardMaterial({ color: 0x12313a, roughness: 0.14, envMapIntensity: 0.45 }); m.userData.shared = true;
    m.onBeforeCompile = (sh) => {                                                                             // grey ice with snow blown over it, open where the water comes in
      sh.vertexShader = 'varying vec2 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position.xz;');
      sh.fragmentShader = `varying vec2 vAt;
float iHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float iNoise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(iHash(i), iHash(i + vec2(1.0, 0.0)), u.x), mix(iHash(i + vec2(0.0, 1.0)), iHash(i + vec2(1.0, 1.0)), u.x), u.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float ice = smoothstep(0.36, 0.42, 0.65 * iNoise(vAt / 17.0 + 4.0) + 0.35 * iNoise(vAt / 5.0)), blown = smoothstep(0.45, 0.7, 0.6 * iNoise(vAt / 9.0 + 20.0) + 0.4 * iNoise(vAt / 2.6));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.53, 0.57), vec3(0.86, 0.90, 0.95), blown), ice);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.55 + 0.35 * blown, ice);');
    };
    return m;
  },
  draw(gdt) {
    const S = Game.snow, seen = `${Game.day} ${this.k} ${Net.version} ${Terrain.version}`, G = this.ground;
    if (this._seen !== seen) {
      this._seen = seen;
      const bytes = (t, f) => { const a = t.image.data; for (let i = 0; 4 * i < a.length; i++) a[4 * i] = Math.min(255, 4 * f(i)); t.needsUpdate = true; };
      if (!G.uLand.value) G.uLand.value = this.strip(LANDS, 2);
      bytes(G.uLand.value, (i) => this.land[2 * (i % LANDS) + ((i / LANDS) | 0)]);
      for (const r of Net.runs) if (r.look) {
        const c = this.bed(r), u = r.look.uCover; if (u.value.image.width !== c.length) { u.value.dispose(); u.value = this.strip(c.length); }
        r.look.uLong.value = r.path.length; bytes(u.value, (i) => c[i]);
      }
    }
    if (this._bankOf !== Terrain.map.key) { const b = this.banks(); this._bankOf = b.key; if (G.uWater.value) G.uWater.value.dispose(); G.uWater.value = this.picture(b.a, b.w, b.h, THREE.RedFormat); G.uWaterSize.value.set(b.w * b.c, b.h * b.c); }
    G.uBare.value = Terrain.slopeOn == null && !Terrain.driftView.value ? 1 : 0;
    if (this._placed !== Terrain.version) { this._placed = Terrain.version; this.place(); }
    for (const b of this._ponds) if (b.was !== b.pond.water) { b.was = b.pond.water; b.water.visible = b.was > 1; b.water.position.y = 0.4 - PONDS[b.pond.size].deep + this.level(b.pond); }
    this.blow(gdt);
  },
  // the clouds of snow in front of running machines, for the nearest ones
  blow(gdt) {
    const on = Game.snow.guns.filter((g) => g.out && g.type !== 'factory'); if (!on.length && !(this._puffs && this._puffs.visible)) return;
    const now = performance.now() / 1000, dt = Math.min(gdt, 0.1, Math.max(0, now - (this._at || now))), P = this._puffs || (this._puffs = Avalanche.cloud.call(this, 2600)), pos = P.geometry.attributes.position, eye = Lifts.eye, rnd = (a, b) => a + Math.random() * (b - a); this._at = now;
    const near = on.map((g) => [eye ? Math.hypot(eye.x - g.x, eye.z - g.z) : 0, g]).filter(([d]) => d < 3000).sort((a, b) => a[0] - b[0]).slice(0, 60), each = dt * Math.min(45, 800 / near.length), gale = (Game.gale() / 3.6) * 0.3, lit = Groom.dark > 0.3 ? [0.66, 0.7, 0.77] : [0.8, 0.86, 0.94];
    for (const [, g] of near) for (let m = Math.random(); m < each; m++) {
      const fan = GUNS[g.type].kw > 10, up = GUARD_SCALE * (g.type === 'tt10' ? 4.7 : fan ? 2.5 : 7.2), fwd = GUARD_SCALE * (fan ? 0.9 : 3.3), s = Math.sin(g.yaw), c = Math.cos(g.yaw), v = fan ? rnd(15, 20) : rnd(2, 4), side = rnd(-0.12, 0.12) * v, [u, w] = Wind.flow(g.x, g.z, Game.weather.dir), i = (P.next = ((P.next || 0) + 1) % pos.count);
      pos.setXYZ(i, g.x + s * fwd, Terrain.height(g.x, g.z) + up, g.z + c * fwd);
      P.v[i] = { vx: s * v + c * side + u * gale, vy: fan ? rnd(8, 11) : rnd(0, 1.5), vz: c * v - s * side + w * gale, size: fan ? 5 : 3.6, life: rnd(2.4, 3.8), t: 0, c: lit, thick: 0.45 + 0.4 * Math.min(1, g.out / 80), falls: fan ? -5.5 : -3.5 };
    }
    Avalanche.drift(P, dt);
  },
  // With the tool open: pipes, what each machine reaches, the streams' names and what flows in them. pick: { type, spots } or { plan } being placed, pond: one that is to get its water
  show(on, pick = null, pond = null) {
    this.depths.value = this.ground.uWaterView.value = on ? 1 : 0; this.goal.value = Math.max(21, Game.snow.target);
    const S = Game.snow, key = on ? [this._placed, S.guns.length, S.ponds.map((p) => p.taps.length + ':' + Math.round((20 * p.water) / PONDS[p.size].m3)), S.plans.map((p) => p.id + ':' + p.taps.length), pick && [pick.type, pick.plan && [pick.plan.x, pick.plan.z, pick.plan.y], ...(pick.spots || []).map((s) => [s.x, s.z])], pond && pond.id].join() : '';
    if (this._shown === key) return;
    this._shown = key; for (const l of this._labels) l.remove(); this._labels = [];
    if (this._map) { this.scene.remove(this._map); this._map.geometry.dispose(); this._map = null; }
    const spots = on && pick && pick.spots ? pick.spots : [], ghost = this._ghost; if (!ghost._mat) { ghost._mat = Looks.tinted(); Object.assign(ghost._mat, { transparent: true, opacity: 0.6 }); ghost._mat.emissive.set(0x1f6feb); ghost._mat.emissiveIntensity = 0.35; }
    for (const k in GUNS) Avalanche.mesh.call(ghost, k, pick && pick.type === k ? spots.map((s) => this.stand(s.x, s.z, s.yaw)) : []);
    if (this._trial) { this.scene.remove(this._trial); this._trial.traverse((o) => o.geometry && o.geometry.dispose()); this._trial = null; }
    if (!on) return;
    if (pick && pick.plan && pick.plan.ok && pick.plan.ops) { this._trial = this.basin({ ...pick.plan, water: PONDS[pick.plan.size].m3 }); this._trial.water.position.y = -1; }
    const pos = [], col = [], band = (a, b, half, c) => {
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = Math.ceil(l / 12), nx = (-(b.z - a.z) / l) * half, nz = ((b.x - a.x) / l) * half; let was = null;
      for (let i = 0; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, q = [[x + nx, Terrain.height(x + nx, z + nz) + 1.3, z + nz], [x - nx, Terrain.height(x - nx, z - nz) + 1.3, z - nz]]; if (was) { pos.push(...was[0], ...was[1], ...q[0], ...q[0], ...was[1], ...q[1]); for (let k = 0; k < 6; k++) col.push(...c); } was = q; }
    };
    const PIPE = [0.02, 0.2, 0.55], NEW = [0.1, 0.75, 1], ring = (s, R, c) => { for (let i = 0; i < 40; i++) { const at = (k) => ({ x: s.x + R * Math.cos((k * Math.PI) / 20), z: s.z + R * Math.sin((k * Math.PI) / 20) }); band(at(i), at(i + 1), 1, c); } };
    for (const g of S.guns) if (g.from) band({ x: g.from[0], z: g.from[1] }, g, 1.4, PIPE);
    for (const p of [...S.ponds, ...S.plans]) for (const t of p.taps) band(t, p, 2, p.planned ? NEW : PIPE);
    if (spots.length) { for (const g of this.quote(pick.type, spots, pick.move).list) if (g.from) band({ x: g.from[0], z: g.from[1] }, g, 1.4, NEW); for (const s of spots) ring(s, GUNS[pick.type].reach, NEW); }
    if (pick && pick.plan && pick.plan.k != null) band(pick.plan, pond, 2, NEW);
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      this._map = new THREE.Mesh(g, this._line || (this._line = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); this._map.renderOrder = 2; this._map.frustumCulled = false; this.scene.add(this._map);
    }
    for (const p of S.ponds) this._labels.push(Labels.add(`💧 ${Math.round((100 * p.water) / PONDS[p.size].m3)}%`, 'water', { x: p.x, y: p.y + 14, z: p.z }));
    if (!S.ponds.length || pond || S.ponds.some((p) => !p.taps.length)) {                                       // the streams' names, where they carry most
      const near = pond || S.ponds.find((p) => !p.taps.length);
      this.streams.map((s) => s.pts.reduce((b, q, i) => { const d = near ? Math.hypot(q.x - near.x, q.z - near.z) : -q.q; return i > 2 && i < s.pts.length - 3 && (!b || d < b.d) ? { s, q, d } : b; }, null)).filter(Boolean).sort((a, b) => a.d - b.d).slice(0, 12)
        .forEach(({ s, q }) => this._labels.push(Labels.add(`${s.name === 'the stream' ? '' : `${s.name} · `}${fmt(Math.round(q.q))} l/s`, 'water', { x: q.x, y: Terrain.height(q.x, q.z) + 6, z: q.z })));
    }
  },

  save() {
    const S = Game.snow, r1 = (x) => Math.round(x * 10) / 10;
    return { k: this.k, land: [...this.land].map(Math.round), target: S.target, day: S.day, auto: S.auto, bill: r1(S.bill), made: r1(S.made), used: r1(S.used), last: S.last, next: S.next, plans: S.plans, ponds: S.ponds.map(({ lift, ...p }) => ({ ...p, water: Math.round(p.water) })), guns: S.guns.map((g) => ({ ...g, out: Math.round(g.out) || 0 })) };
  },
  // older saves knew no snow depth: a usual midwinter lies there, and at least FIRST cm on their pistes, so that there is time to build
  restore(d) {
    const S = Game.snow;
    if (d) {
      if (d.land && d.land.length === 2 * LANDS) this.land = Float32Array.from(d.land);
      this.k = clamp(+d.k || 0, 0, 24); Object.assign(S, { target: clamp(+d.target || 40, 20, 80), day: !!d.day, auto: !!d.auto, bill: +d.bill || 0, made: +d.made || 0, used: +d.used || 0, last: d.last, next: +d.next || 1 });
      S.plans = (d.plans || []).filter((p) => PONDS[p.size]); S.ponds = (d.ponds || []).filter((p) => PONDS[p.size]); S.guns = (d.guns || []).filter((g) => GUNS[g.type]);
    } else { this.land = this.usual(); for (const r of Net.runs) if (!r.planned) { r.cm = null; r.cm = this.bed(r).map((c) => Math.max(FIRST, c)); } }
    this.check(false, true);
  },
};
