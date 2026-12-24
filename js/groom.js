'use strict';
// Grooming: guests cut the pistes up and snow falls on them. After closing time the groomers drive out and lay the pistes
// smooth again, as many as they get to before their shift ends.

// ha: hectares an hour; winch: hangs on a cable from the top, so it can work on black pistes
const CATS = {
  p15: { name: 'Prinoth P15 (1960s)', ha: 2, cost: 40000, desc: 'A small old machine that drags a beam behind it. Slow, but cheap.' },
  pb170: { name: 'PistenBully 170 (1980s)', ha: 3, cost: 90000, desc: 'Second-hand: a square cab, a flat bed and a yellow tiller.' },
  pb100: { name: 'PistenBully 100', ha: 3.5, cost: 150000, desc: 'The small modern one, for a few kilometres of piste.' },
  pb600: { name: 'PistenBully 600', ha: 5, cost: 260000, desc: 'The red machine most resorts in the Alps drive.' },
  leitwolf: { name: 'Prinoth Leitwolf', ha: 5.5, cost: 290000, desc: 'The big silver one: does the most in a night.' },
  pb600w: { name: 'PistenBully 600 with winch', ha: 4, winch: true, cost: 380000, desc: 'Its boom hangs it on a 1 000 m cable from the top: it can groom black pistes.' },
  leitwolfw: { name: 'Prinoth Leitwolf with winch', ha: 4, winch: true, cost: 380000, desc: 'Its boom hangs it on a 1 000 m cable from the top: it can groom black pistes.' },
};
const SHIFT = 7 * 3600, CAT_HOUR = 220;      // how long groomers work each night (s), and what one costs an hour: driver, diesel, repairs (€)
const CAT_GAP = 5 * 60, CAT_TEAM = 3;        // driving on to the next piste (s); how many work side by side, one behind the other
const CAT_PASS = 11.5, CAT_LAG = 26, CAT_TAIL = 9;        // the strip one lays smooth, the distance to the one in front, from its middle to its tiller (m)
const WEAR = 0.00012, WEAR_FAIR = 0.35;      // how much one guest cuts up a red piste of the usual width; snow nobody likes or minds
const PUSH = 3000, CAT_ROAD = 6;             // m³ of avalanche snow a groomer levels in an hour, for each hectare an hour it grooms (an estimate); how fast it drives (m/s)
const WINCH = 1000, CABLE_SAG = 9e-5;         // how far a winch's cable reaches (m); its weight over twice its pull (1/m): 11 mm of steel, half a kilo a metre, pulled with 3 t
const DRIVE = { till: 10, go: 18, back: 7, turn: 0.9, grip: 0.5, room: 5 };       // one the player drives, as it looks (m/s): grooming, over snow that is done, backwards; how fast it turns (1/s); the steepest it climbs without a winch; how near its middle gets to trees (m)
const CAT_SCALE = 2.3;                       // drawn larger than life, like people and carriers
const SNOW_WORK = 40, SNOW_WEAR = 60;        // cm of new snow that take twice the work, and that ruin a piste left alone

const Groom = {
  // a guest's turns wear a piste, on steep ground more than on flat, and a narrow one more than a wide one
  ski(r) {
    r.wear += (1 - r.wear) * WEAR * [0.6, 1, 1.4][r.diff] * (RUN_WIDTH / r.width);
    r.cover *= 0.995; r.skied = (r.skied || 0) + 1; r.passed = (r.passed || 0) + 1;
  },
  // what the snow on a piste adds to a guest's enjoyment of it: most want it smooth, freeriders like bumps
  feel(r, skill) { return SKILL[skill].bumps * (r.wear - WEAR_FAIR); },
  word(r) { return r.wear < 0.08 ? 'fresh corduroy' : r.wear < 0.3 ? 'smooth' : r.wear < 0.55 ? 'cut up' : r.wear < 0.8 ? 'bumpy' : 'moguls'; },

  // up to three groomers side by side; those with a winch work alone
  teams() {
    const of = (w) => Game.cats.filter((c) => !c.late && !c.mine && !!CATS[c.type].winch === w), pack = of(false).sort((a, b) => CATS[b.type].ha - CATS[a.type].ha), out = of(true).map((c) => [c]);
    for (let i = 0; i < pack.length; i += CAT_TEAM) out.push(pack.slice(i, i + CAT_TEAM));
    return out.map((cats) => this.team(cats, 0));
  },
  team(cats, since) { return { cats, winch: !!CATS[cats[0].type].winch, rate: cats.reduce((a, c) => a + CATS[c.type].ha, 0) * 1e4 / 3600, since, at: since, jobs: [] }; },
  // the pistes to groom, each with its stretches from the top down
  pistes() { return Net.chains().filter((c) => !c[0].planned && !c[0].natural && !c.some((r) => r.heap)); },
  // The night's work with `snow` cm of new snow, or as the wind lays it on each piste (see Wind.night): which team does which piste, from when to when (s after
  // closing time), and how much of it is done (0 to 1) when the shift ends. Black pistes first, as few can do them, then the busiest. When it is made anew in the
  // middle of the night (see regroup), the teams first finish what they are at or where they were sent, and all do only the strips that are left (lanes).
  plan(snow, night = null, teams = this.teams()) {
    const on = new Map(Net.runs.map((r) => [r, night ? Wind.on(r, night) : snow])), done = new Map(), busy = (p) => Math.max(...p.map((r) => r.skied || 0));
    const at = (t, p) => (t.sent != null ? t.sent === p[0].piste : !!t.on && t.on.runs[0] === p[0]), begun = (p) => teams.some((t) => at(t, p)), own = (p) => !!this.mine && p.includes(this.mine.run);
    const pistes = this.pistes().sort((a, b) => begun(b) - begun(a) || own(a) - own(b) || (b[0].diff === 2) - (a[0].diff === 2) || busy(b) - busy(a));
    for (const runs of pistes) {
      const strips = this.strips(this.width(runs)), had = Array.from({ length: strips }, (_, k) => this.had(runs, k, strips, teams)), lanes = had.flatMap((h, k) => (h < 0.9 ? [k] : []));
      const t = teams.filter((x) => (x.winch || runs[0].diff < 2) && x.at + CAT_GAP < SHIFT).sort((a, b) => at(b, runs) - at(a, runs) || a.at - b.at)[0];
      let part = 0;
      if (t && lanes.length) {
        const from = t.at + (t.on && t.on.runs[0] === runs[0] && t.jobs.length < 2 ? 0 : CAT_GAP), need = ((lanes.length / strips) * runs.reduce((a, r) => a + r.len * r.width * (1 + on.get(r) / SNOW_WORK), 0)) / t.rate;
        t.at = Math.min(SHIFT, from + need); part = (t.at - from) / need;
        t.jobs.push({ runs, from, to: t.at, part, strips, lanes });
      }
      for (const r of runs) done.set(r, 1 - (lanes.reduce((a, k) => a + 1 - had[k], 0) / strips) * (1 - part));
    }
    return { teams, pistes, done, snow, on, cost: teams.reduce((a, t) => a + (t.at / 3600) * CAT_HOUR * t.cats.length, 0) };
  },
  // how much of strip k of a piste is done (0 to 1), with what the team that is on it just now still does
  had(runs, k, strips, teams) {
    const j = teams.map((t) => t.on).find((x) => x && x.runs[0] === runs[0] && x.slots.some((i) => this.strip(x, this.last(x), i) === k));
    return Math.max(runs.reduce((a, r) => a + r.len * this.raked(r, k / strips, (k + 1) / strips), 0) / runs.reduce((a, r) => a + r.len, 0), j ? j.part * j.passes - this.last(j) : 0);
  },
  // The teams in the middle of the night, s seconds after closing time, when a groomer was taken, given back, bought or sent somewhere: the others finish the
  // pass they are on, those who were sent leave at once, and one that was given back or is new works alone.
  regroup(s) {
    this.mark(s);
    const free = new Set(Game.cats.filter((c) => !c.late && !c.mine)), out = [], runs = new Set(Net.runs);
    for (const t of this._plan.teams) {
      const keep = t.cats.map((c, i) => [c, i]).filter(([c]) => free.delete(c)), cats = keep.map(([c]) => c), n = keep.length && this.team(cats, s), j = t.jobs.find((x) => s < x.to && s >= x.from - CAT_GAP); if (!n) continue;
      n.sent = cats[0].sent; out.push(n);
      if (!j || !j.runs.every((r) => runs.has(r) && !r.heap) || (n.sent != null && n.sent !== j.runs[0].piste) || this.stale(j, Math.floor(this.turn(j, s)))) { n.start = this.whereabouts(cats[0]); continue; }
      const one = (j.to - j.from) / (j.part * j.passes), q = Math.min(j.part * j.passes, Math.floor(this.turn(j, s) + 1e-9) + 1);
      j.slots = keep.map(([, i]) => j.slots[i]); j.to = j.from + q * one; j.part = q / j.passes; Object.assign(n, { on: j, at: j.to, jobs: [j] });
    }
    for (const c of free) out.push(Object.assign(this.team([c], s), { sent: c.sent, start: this.whereabouts(c) }));
    return out;
  },
  // is all of this pass of job j done already, by somebody else?
  stale(j, pass) { return j.slots.every((i) => this.had(j.runs, this.strip(j, pass, i), j.strips, []) > 0.9); },
  // where groomer c is: how far down which piste, or just the place; null when it has not been drawn yet
  whereabouts(c) {
    const q = c.pose, r = q && Net.runs.find((x) => !x.planned && this.along(x, q.x, q.z));
    return q ? { x: q.x, z: q.z, ...(r ? { run: r, d: this.along(r, q.x, q.z).d } : {}) } : null;
  },
  // send the team of groomer c to piste r at once
  order(c, r) { for (const x of (this.tonight().teams.find((t) => t.cats.includes(c)) || { cats: [c] }).cats) x.sent = r.piste; },
  // Tonight's plan: by day with as much snow as is expected, after closing time with what falls.
  tonight() {
    const key = [Net.version, Game.day, Game.cats.map((c) => c.type + !!c.late + !!c.mine + c.sent), Net.runs.filter((r) => r.natural).map((r) => r.id), Game.nextWeather ? 'night' + (this.again || 0) : Math.floor(Game.time / 600)].join();
    if (this._key !== key) {
      const w = Game.nextWeather, going = Game.night && this._plan && this._plan.night ? this.regroup(Game.time - DAY_END) : undefined;
      this._key = key; this._plan = w ? Object.assign(this.plan(w.fresh, Wind.night(w), going), { night: true }) : this.plan(this.forecast());
    }
    return this._plan;
  },
  // cm of snow expected tonight: it comes with today's clouds, and some more if tomorrow's bring it
  forecast() { const w = Game.weather, n = WEATHER[w.kind].night; return (n[0] + n[1]) / 2 + (w.tomorrow === 'snow' || w.tomorrow === 'storm' ? 6 : 0); },
  // the pistes groomed to the end tonight, and those that are not: with the reason they are left
  short(plan = this.tonight()) {
    const left = plan.pistes.filter((p) => plan.done.get(p[0]) < 0.999), winch = Game.cats.some((c) => CATS[c.type].winch);
    return { left, steep: winch ? [] : left.filter((p) => p[0].diff === 2) };
  },
  // morning: what was groomed is smooth, what was not lies under the new snow
  morning(plan) {
    for (const r of Net.runs) {
      const left = 1 - (plan.done.has(r) ? plan.done.get(r) : this.raked(r)), snow = plan.on.get(r) || 0;
      r.wear = Math.min(1, r.wear + snow / SNOW_WEAR) * left; r.cover = Math.min(1, snow / 25) * left; r.skied = 0;
      if (r.track) { r.track.tex.dispose(); r.track = null; }
    }
    for (const c of Game.cats) c.sent = null;
  },
  buy(type) { Game.spend(CATS[type].cost); Game.cats.push({ type }); this.share(); },
  sell(type) { Game.money += CATS[type].cost * 0.5; const of = Game.cats.filter((c) => c.type === type); Game.cats.splice(Game.cats.indexOf(of.find((c) => !c.trip) || of[0]), 1); this.share(); },
  // groom this whole piste from now on, or leave it to the bumps
  leave(r, natural) { for (const x of Net.chains().find((c) => c.includes(r)) || [r]) x.natural = natural; },
  // older saves: their pistes were groomed without groomers, so they get as many as that takes
  fleet() {
    Game.cats = [];
    for (const type of ['pb600w', 'pb600']) for (let k = 0; k < 30; k++) {
      const { left } = this.short(this.plan(0));
      if (!left.some((p) => type === 'pb600' || p[0].diff === 2)) break;
      Game.cats.push({ type });
    }
  },

  // ---------- avalanche snow ----------
  // A piste it lies on (r.heap: how much there was, is left, where, and whether groomers were sent) stays closed until groomers have cleared it.
  // They go on by day and by night until it is done; what is not by closing time is missing from the night's round.
  buried() { return Net.runs.filter((r) => r.heap); },
  push(c) { return (CATS[c.type].ha * PUSH) / 3600; },
  send(runs, on = true) { for (const r of runs) if (r.heap) r.heap.sent = on; this.share(); },
  // Who goes where: each piste they were sent to gets one groomer first, then more go where most is left, as long as there is a quarter of an hour's work for each.
  share() {
    const crew = new Map(this.buried().filter((r) => r.heap.sent).map((r) => [r, 0])), free = Game.cats.filter((c) => !crew.has(c.dig) && !c.mine);
    for (const c of Game.cats) if (crew.has(c.dig)) crew.set(c.dig, crew.get(c.dig) + this.push(c));
    let k = 0;
    for (const c of free) {
      const p = this.push(c), need = ([r, n]) => (n ? r.heap.left / (n + p) : 1e9 + r.heap.left), [r] = [...crew].filter((x) => need(x) > 900).sort((a, b) => need(b) - need(a))[0] || [];
      if (r) { crew.set(r, crew.get(r) + p); this.go(c, r, k++); } else if (c.dig) this.go(c, null, k++);
    }
  },
  go(c, r, k) {                                                                      // (k-th in the column)
    const i = Game.cats.indexOf(c), yard = () => this.yard()[i] || Net.nodes.find((n) => n.base) || Net.nodes[0], T = c.trip, from = !T ? this.whereabouts(c) || yard() : T.d < T.path.length ? { ...T.path.at(Math.max(0, T.d), {}) } : T.to;
    const to = r ? { run: r, d: this.front(r)[2] } : yard();
    c.dig = r; c.trip = { path: this.trip(from, to), d: -k * CAT_LAG, to };
  },
  front(r) { const { at, left, all } = r.heap; return at[Math.min(at.length - 1, Math.floor((1 - left / all) * at.length))]; },      // [x, z, how far down the piste]: they work from the top down
  // the shortest way from one place to another, a place being a point or { run, d }: so far down that piste
  trip(p, q) {
    const near = (o) => Net.nodes.reduce((a, n) => (Math.hypot(n.x - o.x, n.z - o.z) < Math.hypot(a.x - o.x, a.z - o.z) ? n : a));
    const part = (r, d, up) => { const P = r.path, pts = P.pts.filter((_, i) => (up ? P.cum[i] < d : P.cum[i] > d)); return [{ ...P.at(d, {}) }, ...(up ? pts.reverse() : pts)]; };
    const ends = (o) => (o.run ? [[o.run.a, part(o.run, o.d, true)], [o.run.b, part(o.run, o.d, false)]] : [[near(o), [o]]]); let best = null;
    for (const [n, a] of ends(p)) for (const [m, b] of ends(q)) { const r = this.road(n, m), w = r && this.line([...a, ...r.pts, ...b.reverse()]); if (w && (!best || w.length < best.length)) best = w; }
    return best || this.line([ends(p)[0][1][0], ends(q)[0][1][0]]);                  // (no piste leads there: across country)
  },
  line(way) { return new Path(way.map((o) => ({ x: o.x, z: o.z, y: o.deck ? o.y : Terrain.height(o.x, o.z), deck: o.deck })).filter((o, i, P) => !i || Math.hypot(o.x - P[i - 1].x, o.z - P[i - 1].z) > 0.5)); },
  // dt seconds of driving and clearing; returns the pistes that got clear
  dig(dt) {
    if (this._dv !== Net.version) { this._dv = Net.version; this.share(); }           // (one may have been removed or cut in two)
    const done = [];
    for (const c of Game.cats) {
      const T = c.trip, h = c.dig && c.dig.heap;
      if (!T && !(c.mine && h)) continue;
      this.dug = (this.dug || 0) + dt;
      if (T && T.d < T.path.length) T.d += CAT_ROAD * dt;
      else if (!c.dig) c.trip = null;                                                // back in the yard
      else if (h && (h.left -= this.push(c) * dt) <= 0) { done.push(c.dig); c.dig.heap = null; }
    }
    if (done.length) { Avalanche.close(); this.share(); }
    return done;
  },
  // the same for a longer time at once
  work(time) { const done = []; for (let t = 0; t < time; t += 60) done.push(...this.dig(Math.min(60, time - t))); this.tell(done); },
  tell(done) { if (done.length) UI.toast(`🚜 ${Avalanche.names(done.map((r) => r.name))} ${done.length > 1 ? 'are' : 'is'} clear of avalanche snow.`); },
  // when piste r will be clear, with the groomers that are there or on their way (null: nobody is), and when all are that groomers were sent to
  clear(r) {
    let left = r.heap.left, rate = 0, t = 0;
    for (const [a, p] of Game.cats.filter((c) => c.dig === r).map((c) => [c.trip ? Math.max(0, (c.trip.path.length - c.trip.d) / CAT_ROAD) : 0, this.push(c)]).sort((x, y) => x[0] - y[0])) {
      if (rate * (a - t) >= left) break;
      left -= rate * (a - t); t = a; rate += p;
    }
    return rate ? Game.time + t + left / rate : null;
  },
  allClear() {
    const R = this.buried().filter((r) => r.heap.sent), at = R.map((r) => this.clear(r)), all = Game.time + 1800 + (1.1 * R.reduce((a, r) => a + r.heap.left, 0)) / Game.cats.reduce((a, c) => a + this.push(c), 0);
    return at.includes(null) ? all : Math.min(all, Math.max(...at));                 // (half an hour for the roads between them: measured on two large resorts)
  },

  // ---------- on the mountain ----------
  // Where they stand by day: in rows beside the busiest lodge, clear of buildings, lifts, queues and pistes, and of trees if it can be.
  yard() {
    const n = Game.cats.length, key = Net.version + ':' + n;
    if (this._yk === key) return this._yard;
    this._yk = key; this._yard = [];
    const busy = (b) => Net.hubOf(b).reduce((a, h) => a + h.lifts.length + h.runs.length, 0), b = Net.nodes.filter((x) => x.base && !x.village).sort((a, c) => busy(c) - busy(a))[0];
    if (!b || !n) return this._yard;
    const far = (p) => Math.hypot(p.x - b.x, p.z - b.z), fps = Net.footprints().filter((f) => Math.hypot(f.cx - b.x, f.cz - b.z) < 350);
    const lines = Net.lifts.filter((l) => !l.planned && Math.min(far(l.a), far(l.b)) < 500), queues = lines.filter((l) => !atCurve(l)).flatMap((l) => Game.queueLayout(l, false).P.slice(0, 60).filter((_, i) => i % 6 === 0));
    const R = 260, pistes = Net.fieldsNear({ x0: b.x - R, x1: b.x + R, z0: b.z - R, z1: b.z + R }), across = Math.min(n, 6);
    let least = Infinity;
    for (let r = 48; r <= 200; r += 12) for (let k = 0; k < 32; k++) {
      const a = k * 0.19635, fx = Math.cos(a), fz = Math.sin(a), row = []; let cost = r / 8;
      for (let i = 0; i < n && cost < least; i++) {
        const u = ((i % across) - (across - 1) / 2) * 16, v = r + Math.floor(i / across) * 26, p = { x: b.x + fx * v - fz * u, z: b.z + fz * v + fx * u, yaw: Math.atan2(fx, fz) }, y = Terrain.height(p.x, p.z);
        for (const [s, t] of [[0, 0], [10, 6], [10, -6], [-10, 6], [-10, -6]]) {
          const x = p.x + fx * s - fz * t, z = p.z + fz * s + fx * t;
          if (!Terrain.inside(x, z) || Net.within(fps, x, z, 2) || pistes.some((f) => Piste.depth(f, Math.round(x / FINE), Math.round(z / FINE)) > -3)) cost = Infinity;
          cost += Math.abs(Terrain.height(x, z) - y) * 1.5;
        }
        const along = [-12, 0, 12].map((s) => ({ x: p.x + fx * s, z: p.z + fz * s }));
        cost += Terrain.treesNear(along, 13).length * 6 + Terrain.treesNear(along, 8).length * 60;
        if (queues.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 16) || lines.some((l) => segDist(p.x, p.z, l.a.x, l.a.z, l.b.x, l.b.z) < 12)) cost = Infinity;
        row.push(p);
      }
      if (cost < least) { least = cost; this._yard = row; }
    }
    return this._yard;
  },
  // The way from p to q: over the pistes, up or down, and the footpaths between them. Null where they don't connect.
  road(p, q) {
    const near = (o) => Net.nodes.reduce((a, n) => (Math.hypot(n.x - o.x, n.z - o.z) < Math.hypot(a.x - o.x, a.z - o.z) ? n : a), Net.nodes[0]), A = near(p), B = near(q), adj = new Map(), way = [p];
    const add = (a, b, w, pts) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, w, pts]); };
    for (const r of Net.runs) if (!r.planned) { add(r.a, r.b, r.len, r.dense); add(r.b, r.a, r.len, [...r.dense].reverse()); }
    for (const w of Net.paths) for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) add(a, b, 2 * flatDist(a, b), [a, b]);
    const left = Game.dijkstra([[B, 0]], adj);
    if (!left.has(A)) return null;
    for (let n = A; n !== B;) { const [m, , pts] = adj.get(n).reduce((a, e) => ((left.has(e[0]) ? left.get(e[0]) : Infinity) + e[1] < left.get(a[0]) + a[1] ? e : a), adj.get(n).find((e) => left.has(e[0]))); way.push(...pts); n = m; }
    way.push(q);
    return this.line(way);
  },
  strips(width) { return Math.max(1, Math.round(width / CAT_PASS)); },
  width(runs) { return runs.reduce((a, r) => a + r.len * r.width, 0) / runs.reduce((a, r) => a + r.len, 0); },
  // the lines for tonight's plan: every piste in strips, up one and down the next, and the roads between them (those that are under way stay as they are)
  lay(plan) {
    const yard = this.yard(), lodge = Net.nodes.find((n) => n.base) || Net.nodes[0];
    for (const t of plan.teams) {
      const home = yard[Game.cats.indexOf(t.cats[0])] || lodge; let at = t.start || home;
      for (const j of t.jobs) {
        const begun = !!j.path, P = j.path || (j.path = new Path(j.runs.flatMap((r, i) => r.dense.slice(i ? 1 : 0)))), [top, foot] = [P.pts[0], P.pts[P.pts.length - 1]];
        if (!begun) {
          j.width = this.width(j.runs); j.abreast = Math.min(t.cats.length, j.lanes.length); j.passes = Math.ceil(j.lanes.length / j.abreast); j.slots = t.cats.map((_, i) => i);
          j.up = Math.hypot(at.x - foot.x, at.z - foot.z) < Math.hypot(at.x - top.x, at.z - top.z);       // start at the nearer end
          j.hooks = CATS[t.cats[0].type].winch && j.runs[0].diff === 2 ? this.hooks(j) : null;       // other pistes are done without the cable
          j.road = at === t.start ? this.trip(at, j.up ? foot : top) : this.road(at, j.up ? foot : top);
        }
        at = j.up === (this.last(j) % 2 === 0) ? top : foot;
      }
      t.home = at === t.start ? this.trip(at, home) : this.road(at, home);
    }
    this._laid = plan;
  },
  // Where the winch's cable is hooked in on job j, from the top down: posts beside the piste. A taut cable runs straight, so round a bend, or after
  // 1 000 m, the next post takes over. The first one stands above the start if there is room. to: how far down the piste (m) each one serves
  hooks(j) {
    const P = j.path, half = j.width / 2, fps = [...Net.footprints(), ...Snow.sites()], out = [];
    const at = (s, off) => { const p = P.at(s, {}), l = Math.hypot(p.dx, p.dz) || 1, nx = -p.dz / l, nz = p.dx / l; return { s, x: p.x + nx * off, y: p.y, z: p.z + nz * off, nx, nz }; };
    const line = []; for (let s = 0; s < P.length; s += 10) line.push(at(s, 0)); line.push(at(P.length, 0));
    const free = (q) => !Net.within(fps, q.x, q.z, 2) && !Net.runs.some((r) => !r.planned && r.dense.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < r.width / 2 + 2));
    // does the straight line from a to q stay over the piste, from its point i to k?
    const over = (a, q, i, k) => { const x = q.x - a.x, z = q.z - a.z, L = Math.hypot(x, z); if (L > WINCH) return false; for (let n = i + 1; n < k; n++) { const p = line[n], c = p.nx * z - p.nz * x; if (Math.abs(c) < 0.2 * L || Math.abs(((p.x - a.x) * z - (p.z - a.z) * x) / c) > half + 5) return false; } return true; };
    for (let i = 0; i < line.length;) {
      const sides = []; let best = null;                     // beside the piste, on the side from which it reaches further
      if (!i) for (let b = 5, p = line[0]; b < 90; b += 10) sides.push([{ s: 0, x: p.x - p.nz * b, z: p.z + p.nx * b }]);
      for (let n = i; n < line.length && n < i + 6; n++) sides.push([-1, 1].map((d) => at(line[n].s, d * (half + 3))));
      for (const two of sides) for (const a of best ? [] : two) {
        if (!free(a) || (a.nx == null && Terrain.height(a.x, a.z) < line[0].y)) continue;
        const n = Math.round(a.s / 10); let k = n; while (k + 1 < line.length && [-1, 1].every((e) => { const q = line[k + 1]; return over(a, { x: q.x + q.nx * e * half, z: q.z + q.nz * e * half }, n, k + 1); })) k++;
        if (!best || k > best.k) best = { ...a, k };
      }
      if (!best) { i += 6; continue; }                       // no room between buildings and other pistes
      const q = line[Math.min(best.k, line.length - 1)]; best.yaw = Math.atan2(q.x - best.x, q.z - best.z); best.to = q.s; best.y = Terrain.height(best.x, best.z); out.push(best);
      if (best.k >= line.length - 2) break;
      i = Math.max(i + 3, best.k - 4);
    }
    if (out.length) out[out.length - 1].to = Infinity;
    return out;
  },
  // the post that a groomer hangs on at d metres down the piste of job j; above the first one it works without
  hook(j, d) { return (j.hooks || []).find((h) => d <= h.to && h.s < d + 5) || null; },
  // The cable from a to b through the points pts: pulled tight over the snow, so between its ends it only touches the crests, and sags a little where it hangs free.
  // (Without its sag that is the upper hull of the ground.)
  taut(a, b, pts) {
    const n = pts.length - 1, L = Math.hypot(b.x - a.x, b.z - a.z), sag = (i) => CABLE_SAG * ((i / n) * L) ** 2, H = [];
    pts.forEach((p, i) => {
      p.x = a.x + ((b.x - a.x) * i) / n; p.z = a.z + ((b.z - a.z) * i) / n;
      const y = (i === 0 ? a.y : i === n ? b.y : Terrain.height(p.x, p.z) + 0.5) - sag(i);
      for (let k = H.length - 1; k > 0 && (H[k][1] - H[k - 1][1]) * (i - H[k - 1][0]) <= (y - H[k - 1][1]) * (H[k][0] - H[k - 1][0]); k--) H.pop();
      H.push([i, y]);
    });
    pts.forEach((p, i) => { let k = 1; while (H[k][0] < i) k++; const [i0, y0] = H[k - 1], [i1, y1] = H[k]; p.y = y0 + ((y1 - y0) * (i - i0)) / (i1 - i0) + sag(i); });
    return pts;
  },
  // Job j at time s: how many passes are done, which one it is on (0, 1…), whether it goes up, and how far the first groomer has come on it (m); its last pass, and the strip that the groomer in place i does on one.
  turn(j, s) { return clamp((s - j.from) / (j.to - j.from), 0, 1) * j.part * j.passes; },
  last(j) { return Math.max(0, Math.ceil(j.part * j.passes - 1e-6) - 1); },
  strip(j, pass, i) { return j.lanes[Math.min(j.lanes.length - 1, pass * j.abreast + Math.min(i, j.abreast - 1))]; },
  stage(j, s) {
    const q = this.turn(j, s), pass = Math.min(this.last(j), Math.floor(q)), up = (pass % 2 === 0) === j.up;
    return { pass, up, on: (q - pass) * (j.path.length + (j.abreast - 1) * CAT_LAG) };
  },
  // Where groomer i of team t is, s seconds after closing time: on a strip, on a road between two pistes, or home (null).
  spot(t, i, s, out) {
    const j = t.jobs.find((x) => s < x.to), last = t.jobs[t.jobs.length - 1];
    if (j && s >= j.from) {
      const { pass, up, on } = this.stage(j, s), k = this.strip(j, pass, j.slots[i]), L = j.path.length, d = clamp(on - j.slots[i] * CAT_LAG, 0, L), p = j.path.at(up ? L - d : d, out), l = Math.hypot(p.dx, p.dz) || 1;
      const off = ((k + 0.5) / j.strips - 0.5) * j.width, sx = p.dx / l, sz = p.dz / l;
      out.up = [sx, sz]; out.d = up ? L - d : d; out.off = off; out.job = j;
      out.x -= sz * off; out.z += sx * off; if (up) { out.dx = -p.dx; out.dz = -p.dz; }
      return out;
    }
    const road = j ? j.road : t.home, from = j ? j.from - CAT_GAP : last ? last.to : t.since;
    out.job = null;
    if (!road) return j ? null : undefined;
    const lag = (j ? j.slots[i] : i) * CAT_LAG, d = (j ? (s - from) / CAT_GAP * (road.length + lag) : (s - from) * 6) - lag;      // (each keeps its place in the column when one is taken out)
    if (!j && d >= road.length) return undefined;             // back in the yard
    road.at(Math.max(0, d), out); return out;
  },
  // What is groomed at night, for each piste: a map of it, about a metre across and two along, with how much of each spot is done and in which of two tones the light
  // falls on it. The groomers fill it as they drive.
  track(r) {
    if (r.track) return r.track;
    const n = clamp(Math.ceil(r.path.length / 2), 2, 2048), m = Math.max(4, Math.round(r.width)), a = new Uint8Array(2 * n * m);
    return (r.track = { n, m, a, tex: Snow.picture(a, n, m, THREE.RGFormat) });
  },
  // groom piste r from x0 to x1 m down it and from u0 to u1 across it (0 to 1)
  rake(r, x0, x1, u0, u1, tone) {
    const T = this.track(r), f = T.n / r.path.length, a = Math.max(0, x0 * f), b = Math.min(T.n, x1 * f); if (b <= a) return;
    for (let c = Math.floor(a); c < b; c++) for (let v = Math.round(u0 * T.m), part = Math.ceil(255 * (Math.min(b, c + 1) - Math.max(a, c))); v < Math.round(u1 * T.m); v++) { const i = 2 * (v * T.n + c); T.a[i] = Math.min(255, T.a[i] + part); T.a[i + 1] = tone ? 255 : 0; }
    for (let c = Math.ceil(a - 0.5); c < b - 0.5; c++) this.across(r, c, u0, u1, tone);
    T.tex.needsUpdate = true; T.sum = null;
  },
  // the same spot on every other piste that crosses r there: a groomer doesn't lift its tiller at a junction
  across(r, c, u0, u1, tone) {
    const near = Net.runs.filter((x) => x !== r && !x.planned && Net.meet(x.box, r.box)); if (!near.length) return;
    const p = r.path.at(((c + 0.5) / this.track(r).n) * r.path.length, {}), l = Math.hypot(p.dx, p.dz) || 1;
    for (let o = (u0 - 0.5) * r.width + 0.5; o < (u1 - 0.5) * r.width; o++) this.dab(near, p.x - (p.dz / l) * o, p.z + (p.dx / l) * o, () => tone);
  },
  // groom the spot at (x, z) on each of these pistes; tone: which of the two, from how it lies there
  dab(runs, x, z, tone) {
    for (const r of runs) {
      const p = this.along(r, x, z); if (!p) continue;
      const T = this.track(r), i = this.cell(p); T.a[i] = 255; T.a[i + 1] = tone(p) ? 255 : 0; T.tex.needsUpdate = true; T.sum = null;
    }
  },
  cell(p) { const T = this.track(p.r); return 2 * (clamp(Math.floor((p.off / p.r.width + 0.5) * T.m), 0, T.m - 1) * T.n + clamp(Math.floor((p.d / p.r.path.length) * T.n), 0, T.n - 1)); },
  // how much of piste r, or of the part from u0 to u1 across it, is groomed (0 to 1)
  raked(r, u0 = 0, u1 = 1) {
    const T = r.track; if (!T) return 0;
    if (!T.sum) { T.sum = new Float64Array(T.m); for (let v = 0; v < T.m; v++) for (let c = 0; c < T.n; c++) T.sum[v] += T.a[2 * (v * T.n + c)] / 255 / T.n; }
    const a = Math.round(u0 * T.m), b = Math.max(a + 1, Math.round(u1 * T.m)); let all = 0; for (let v = a; v < b; v++) all += T.sum[v];
    return all / (b - a);
  },
  // how much of a whole piste is groomed; what was driven over by hand counts as done with a few crumbs left
  ready(runs) { return Math.min(1, runs.reduce((a, r) => a + r.len * this.raked(r), 0) / runs.reduce((a, r) => a + r.len, 0) / 0.97); },
  // what the teams have passed over until s
  mark(s) {
    if (this._laid !== this._plan) this.lay(this._plan);
    for (const t of this._plan.teams) for (const j of t.jobs) {
      const q = this.turn(j, s), L = j.path.length, all = L + (j.abreast - 1) * CAT_LAG;
      while ((j.seen || 0) < q) {
        const p = Math.floor(j.seen || 0), end = Math.min(q, p + 1), up = (p % 2 === 0) === j.up;
        if ((j.seen || 0) === p && this.stale(j, p)) this.again = (this.again || 0) + 1;            // (the player was there first: see tonight)
        for (const i of j.slots) {
          const [a, b] = end === p + 1 ? [0, L] : [j.seen || 0, end].map((x) => clamp((x - p) * all - CAT_TAIL - i * CAT_LAG, 0, L)), k = this.strip(j, p, i); let at = 0;
          for (const r of j.runs) { if (b > a) this.rake(r, (up ? L - b : a) - at, (up ? L - a : b) - at, k / j.strips, (k + 1) / j.strips, k % 2); at += r.path.length; }
        }
        j.seen = end;
      }
    }
  },
  // the snow every piste is drawn with; at night what is not groomed yet looks cut up, and what is done has its stripes
  paint(s) {
    if (s != null) this.mark(s);
    for (const r of Net.runs) if (r.look) { r.look.uSnow.value.set(r.wear, this.strips(r.width), s == null ? 0 : 1, r.cover); if (s != null) r.look.uTrack.value = this.track(r).tex; }
  },

  // ---------- driving one yourself ----------
  // The player takes groomer c out of its team. stick: to the left or right (-1 to 1) and back or forward (-1 to 1); pace: how many seconds of the night go by in one
  // at the wheel, so that every machine looks as fast at work and still needs as long for a piste as it does without the player.
  mine: null,
  take(c) {
    const q = c.pose || this.yard()[Game.cats.indexOf(c)] || Net.nodes[0], posts = [];
    for (const l of Net.lifts) if (!l.planned && l.profileP) for (const t of l.profileP.prof.slice(1, -1)) if (!t.mouth) posts.push([l.a.x + l.dir.ux * t.s, l.a.z + l.dir.uz * t.s]);
    c.mine = true; c.trip = c.dig = c.cable = null; this.mine = { c, x: q.x, z: q.z, yaw: q.yaw || 0, v: 0, stick: [0, 0], pace: DRIVE.till / ((CATS[c.type].ha * 1e4) / 3600 / CAT_PASS), posts, fps: [...Net.footprints(), ...Snow.sites()], deck: null, run: null, why: '' };
    this.share();
  },
  release() {
    const c = this.mine && this.mine.c; if (!c) return;
    this.mine = null; c.mine = false; c.dig = c.cable = null; if (c.late) this.go(c, null, 0); this.share();
  },
  // where on piste r a point lies: how far down it (d) and to the right of its middle (off), and how high the bridge is there, if it is one; null beside it
  along(r, x, z) {
    const B = r.box, D = r.dense; let best = null, least = r.width / 2 + 0.5; if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) return null;
    for (let k = 0; k < D.length - 1; k++) {
      const a = D[k], b = D[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, px = x - a.x, pz = z - a.z, u = (px * dx + pz * dz) / (l * l), t = clamp(u, 0, 1), d = Math.hypot(px - t * dx, pz - t * dz);
      if (d < least) { least = d; best = (t !== u && !(u < 0 ? k : D.length - 2 - k) && Math.abs(u - t) * l > 1) ? null : { r, d: r.path.cum[k] + t * (r.path.cum[k + 1] - r.path.cum[k]), off: Math.sign(pz * dx - px * dz) * d, sx: dx / l, sz: dz / l, deck: a.deck || b.deck ? a.y + t * (b.y - a.y) : null }; }
    }
    return best;
  },
  // how deep the middle of the player's groomer would be at (x, z) in something it can't drive through (m; 0: the way is free), and what that is
  block(x, z) {
    const M = this.mine, R = DRIVE.room, P = Terrain.trees && Terrain.trees.pts; let deep = 0, what = '';
    const add = (d, w) => { if (d > deep) { deep = d; what = w; } };
    if (![-9, 9].every((d) => Terrain.inside(x + d, z) && Terrain.inside(x, z + d))) return [99, 'The map ends here.'];
    for (const i of Terrain.treesNear([{ x, z }], R)) add(R - Math.hypot(P[3 * i] - x, P[3 * i + 1] - z), 'Trees are in the way.');
    for (const [px, pz] of M.posts) add(R + 1 - Math.hypot(px - x, pz - z), 'A pylon is in the way.');
    for (const F of M.fps) { const dx = x - F.cx, dz = z - F.cz; add(Math.min(F.hl + R - Math.abs(dx * F.ux + dz * F.uz), F.hw + R - Math.abs(dz * F.ux - dx * F.uz)), 'A building is in the way.'); }
    if (M.deck == null) add(10 * (Terrain.slope(x, z) - 1), 'The ground is too steep here.');
    return [deep, what];
  },
  // dt seconds of the night at the wheel
  drive(dt) { for (let t = this.mine ? dt / this.mine.pace : 0; t > 1e-6; t -= 0.1) this.roll(this.mine, Math.min(t, 0.1)); },
  roll(M, t) {
    const T = CATS[M.c.type], [side, gas] = M.stick, runs = Net.runs.filter((r) => !r.planned), at = (u, w) => [M.x + Math.sin(M.yaw) * u + Math.cos(M.yaw) * w, M.z + Math.cos(M.yaw) * u - Math.sin(M.yaw) * w];
    const spots = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((w) => at(-CAT_TAIL + 1, w)), near = runs.filter((r) => spots.some(([x, z]) => this.along(r, x, z))), here = near.map((r) => this.along(r, M.x, M.z)).find(Boolean) || null;
    const bare = (r) => (r.diff === 2 && !T.winch ? 'Black pistes need a groomer with a winch.' : '');
    const work = near.filter((r) => !r.heap && !bare(r)), fresh = work.some((r) => spots.filter(([x, z]) => { const p = this.along(r, x, z); return p && this.track(r).a[this.cell(p)] < 128; }).length > 2), on = here && this.tonight().on.get(here.r);
    const want = gas * (gas < 0 ? DRIVE.back : fresh ? DRIVE.till / (1 + (on || 0) / SNOW_WORK) : DRIVE.go); M.v += clamp(want - M.v, -16 * t, 8 * t);
    M.yaw -= side * DRIVE.turn * t * (M.v < -0.3 ? -1 : 1); M.why = here ? bare(here.r) : '';
    if (here && here.r !== M.run) { const runs = Net.chains().find((c) => c.includes(here.r)) || [here.r], P = new Path(runs.flatMap((r, i) => r.dense.slice(i ? 1 : 0))); M.job = { runs, path: P, width: this.width(runs) }; M.job.hooks = T.winch && here.r.diff === 2 ? this.hooks(M.job) : null; }
    M.run = here && here.r; M.deck = here && here.deck;
    M.c.cable = here && M.job.hooks ? this.hook(M.job, here.d + M.job.runs.slice(0, M.job.runs.indexOf(here.r)).reduce((a, r) => a + r.path.length, 0)) : null;
    const [x, z] = at(M.v * t, 0), was = this.block(M.x, M.z)[0], [deep, what] = this.block(x, z), s = Math.sign(M.v), h = (u) => { const [a, b] = at(u, 0); return Terrain.height(a, b); };
    if (deep > was) { M.v = 0; M.why = what; } else if (M.deck == null && !T.winch && s * (h(6) - h(-6)) > 12 * DRIVE.grip) { M.v = 0; M.why = 'Too steep to climb without a winch: come from above.'; } else { M.x = x; M.z = z; }
    // its blade pushes avalanche snow on, and its tiller leaves corduroy
    const f = here && here.r.heap && this.front(here.r); M.c.dig = f && M.v > 0.5 && Math.hypot(f[0] - M.x, f[1] - M.z) < 45 ? here.r : null;
    if (M.v > 0.3) for (const [x, z] of spots) this.dab(work, x, z, (p) => p.sx * Math.sin(M.yaw) + p.sz * Math.cos(M.yaw) < 0);
  },

  // ---------- drawing ----------
  dark: 0,                                       // how dark it is (0 to 1): only for those who stay to watch the groomers
  reset(scene) { this.scene = scene; this._mesh = {}; this._night = this._ropes = this._yk = this._key = this._laid = this._dv = this._plan = this.mine = null; this.dark = this.dug = 0; },
  model(kind) {
    if (this._mesh[kind]) return this._mesh[kind];
    const T = CATS[kind], make = (g) => { const m = new THREE.InstancedMesh(g.scale(CAT_SCALE, CAT_SCALE, CAT_SCALE), this._mat || (this._mat = Looks.tinted()), T ? 60 : 200); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; };
    return (this._mesh[kind] = { car: make(T ? Looks.groomer(kind) : Looks.post()), boom: T && T.winch ? make(Looks.boom(kind)) : null });
  },
  draw(gdt) {
    const s = Game.night ? Game.time - DAY_END : null, plan = this.tonight(), yard = this.yard(), lit = [];
    if (s != null && this._laid !== plan) this.lay(plan);
    this.paint(s);
    for (const k in this._mesh) { const { car, boom } = this._mesh[k]; car.count = 0; if (boom) boom.count = 0; }
    Game.cats.forEach((c, i) => {
      if (c.mine || (s != null && !c.late)) return;
      if (c.trip) { this.digger(c, gdt); if (this.dark) lit.push(c); } else { c.pose = c.cable = null; if (yard[i]) this.place(c, yard[i], yard[i].yaw, 0); }
    });
    if (s != null) for (const t of plan.teams) t.cats.forEach((c, i) => {
      const p = this.spot(t, i, s, this._o || (this._o = {})), home = yard[Game.cats.indexOf(c)];
      c.busy = !!(p && p.job); c.cable = c.busy ? this.hook(p.job, p.d) : null;
      if (p) { this.place(c, p, Math.atan2(p.dx, p.dz), gdt, p.deck ? p.y : null); lit.push(c); }
      else if (p === undefined && home) this.place(c, home, home.yaw, 0);
      else c.pose = null;
    });
    if (this.mine) { this.place(this.mine.c, this.mine, this.mine.yaw, 0, this.mine.deck); lit.push(this.mine.c); }
    if (s != null) for (const t of [...plan.teams, ...(this.mine && this.mine.job ? [{ jobs: [this.mine.job] }] : [])]) for (const j of t.jobs) for (const h of j.hooks || []) {
      const { car } = this.model('post'), m = this._pm || (this._pm = new THREE.Matrix4()); if (car.count < 200) car.setMatrixAt(car.count++, m.makeRotationY(h.yaw).setPosition(h.x, h.y, h.z));
    }
    for (const k in this._mesh) for (const m of Object.values(this._mesh[k])) if (m && m.count) m.instanceMatrix.needsUpdate = true;
    if (this._mat) this._mat.envMapIntensity = 1 + 5 * this.dark;         // (their own lamps show them)
    this.lights(lit); this.cables(lit.filter((c) => c.cable));
  },
  // One that was sent to avalanche snow: on its way there or back, or pushing it down the piste beside the others, backing up and pushing again.
  digger(c, gdt) {
    const { path, d } = c.trip, o = this._o || (this._o = {}); c.cable = null;
    if (d < path.length || !c.dig || !c.dig.heap) { path.at(d, o); return this.place(c, o, Math.atan2(o.dx, o.dz), gdt, o.deck ? o.y : null); }
    const all = Game.cats.filter((x) => x.dig === c.dig && x.trip && x.trip.d >= x.trip.path.length), k = all.indexOf(c), n = Math.min(this.strips(c.dig.width), all.length), row = Math.floor(k / n), u = (Game.time / 14 + k * 0.4) % 2;
    c.dig.path.at(this.front(c.dig)[2] - 20 + 40 * (u < 1 ? u : 2 - u) - row * 2 * CAT_LAG, o);
    const l = Math.hypot(o.dx, o.dz) || 1, off = ((k % n) - (n - 1) / 2) * CAT_PASS;
    this.place(c, { x: o.x - (o.dz / l) * off, z: o.z + (o.dx / l) * off }, Math.atan2(o.dx, o.dz), gdt);
  },
  // Put groomer c on the ground at p, facing yaw. It turns and changes strips at its own pace, not at once.
  place(c, p, yaw, gdt, deck = null) {
    const { car, boom } = this.model(c.type), T = this._t || (this._t = { m: new THREE.Matrix4(), r: new THREE.Matrix4(), e: new THREE.Euler(0, 0, 0, 'YXZ') });
    let q = c.pose;
    if (!q || !gdt || Math.hypot(p.x - q.tx, p.z - q.tz) > 400) q = c.pose = { ox: 0, oz: 0, yaw };
    else {
      if (Math.hypot(p.x - q.tx, p.z - q.tz) > 3 + 25 * gdt) { q.ox += q.tx - p.x; q.oz += q.tz - p.z; }
      const k = Math.exp(-gdt / 14); q.ox *= k; q.oz *= k;
      const d = Math.atan2(Math.sin(yaw - q.yaw), Math.cos(yaw - q.yaw)); q.yaw += clamp(d, -0.14 * gdt, 0.14 * gdt);
    }
    q.tx = p.x; q.tz = p.z; q.x = p.x + q.ox; q.z = p.z + q.oz;
    const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), h = (f, r) => Terrain.height(q.x + fx * f + fz * r, q.z + fz * f - fx * r), F = h(6, 0), B = h(-6, 0), L = h(0, 4), R = h(0, -4);
    q.y = deck == null ? Math.max((F + B) / 2, (L + R) / 2) + 0.1 : deck + 0.4;
    T.e.set(deck == null ? -Math.atan2(F - B, 12) : 0, q.yaw, deck == null ? Math.atan2(L - R, 8) : 0); T.m.makeRotationFromEuler(T.e).setPosition(q.x, q.y, q.z);
    q.m = (q.m || new THREE.Matrix4()).copy(T.m); car.setMatrixAt(car.count++, T.m);
    if (boom) {                                              // it points to where the cable is hooked in, and without one over the cab
      const [u, w] = Looks.WINCH_AT, a = c.cable ? Math.atan2(c.cable.x - q.x - fx * w * CAT_SCALE, c.cable.z - q.z - fz * w * CAT_SCALE) - q.yaw : 0;
      T.r.makeRotationY(a).setPosition(0, u * CAT_SCALE, w * CAT_SCALE); q.b = (q.b || new THREE.Matrix4()).multiplyMatrices(T.m, T.r); boom.setMatrixAt(boom.count++, q.b);
    }
  },
  // The winches' cables, each from the hook on its post to the tip of the arm: a rope close up, and a line that still shows from across the valley.
  cables(cats) {
    const R = this._ropes || (this._ropes = []), V = this._v || (this._v = new THREE.Vector3()), [u, o] = Looks.HOOK;
    cats.forEach((c, i) => {
      if (!R[i]) {
        Lifts.initAssets(); const pts = Array.from({ length: 121 }, () => ({ x: 0, y: 0, z: 0 })), g = Lifts.ropeTube(pts, 0.07, 5), l = new THREE.BufferGeometry();
        l.setAttribute('position', g.attributes.position); l.setIndex(pts.slice(1).flatMap((_, k) => [k * 5, k * 5 + 5]));
        R[i] = { pts, g, on: [new THREE.Mesh(g, Lifts.M.ropeMesh), new THREE.LineSegments(l, Lifts.M.cable)] }; for (const m of R[i].on) { m.frustumCulled = false; this.scene.add(m); }
      }
      const h = c.cable; V.set(0, ...Looks.BOOM_TIP).multiplyScalar(CAT_SCALE).applyMatrix4(c.pose.b);
      Lifts.ropeTubeSet(R[i].g, this.taut({ x: h.x + Math.sin(h.yaw) * o * CAT_SCALE, y: h.y + u * CAT_SCALE, z: h.z + Math.cos(h.yaw) * o * CAT_SCALE }, V, R[i].pts));
    });
    R.forEach((r, i) => { for (const m of r.on) m.visible = i < cats.length; });
  },
  // Lamps that show from across the valley, and the snow they light up in front and behind.
  lights(lit) {
    if (!this._night) {
      if (!lit.length) return;
      const geo = (n, ...names) => { const g = new THREE.BufferGeometry(); for (const k of names) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); return g; };
      const add = (o) => { o.frustumCulled = false; this.scene.add(o); return o; }, max = 60;
      const dot = new THREE.PointsMaterial({ size: 34, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      dot.onBeforeCompile = (sh) => {                        // a bright core in a soft glow, smaller far away
        sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n  gl_PointSize *= clamp(150.0 / -mvPosition.z, 0.28, 1.0);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  float far = 2.0 * length(gl_PointCoord - 0.5); diffuseColor.rgb *= smoothstep(0.3, 0.1, far) + 0.45 * pow(max(0.0, 1.0 - far), 2.0);');
      };
      // light multiplies what lies under it, so the corduroy shows in it; three times over, as one pass can only double it
      const beam = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
      const S = 20, idx = [];
      for (let p = 0; p < max * 2; p++) for (let layer = 0; layer < 3; layer++) for (let r = 0; r < 3; r++) for (let k = 0; k < S; k++) {
        const o = p * (3 * S + 1), a = r ? o + 1 + (r - 1) * S + k : o, b = r ? o + 1 + (r - 1) * S + ((k + 1) % S) : o, c = o + 1 + r * S + k, d = o + 1 + r * S + ((k + 1) % S);
        idx.push(a, d, c); if (r) idx.push(a, b, d);
      }
      const pool = geo(max * 2 * (3 * S + 1), 'position', 'color'); pool.setIndex(idx);
      this._night = { S, dots: add(new THREE.Points(geo(max * 7, 'position', 'color'), dot)), pools: add(new THREE.Mesh(pool, beam)) };
      this._night.pools.renderOrder = 3; this._night.dots.renderOrder = 4;
    }
    const { S, dots, pools } = this._night, on = lit.length > 0, V = this._v || (this._v = new THREE.Vector3()), glow = clamp(this.dark * 3 - 0.5, 0, 1);
    dots.visible = pools.visible = on && glow > 0;
    if (!on) return;
    let n = 0, v = 0; const D = dots.geometry.attributes, P = pools.geometry.attributes, blink = performance.now() / 1000;
    const lamp = (q, at, r, g, b) => { V.set(...at).multiplyScalar(CAT_SCALE).applyMatrix4(q.m); D.position.setXYZ(n, V.x, V.y, V.z); D.color.setXYZ(n++, r * glow, g * glow, b * glow); };
    for (const cat of lit) {
      const q = cat.pose, L = Looks.GROOMER[cat.type.replace(/w$/, '')], fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
      for (const at of L.front) lamp(q, at, 1, 0.95, 0.82); for (const at of L.back) lamp(q, at, 0.55, 0.5, 0.42);
      const f = Math.max(0, Math.sin(blink * 5 + q.tx)) ** 2; lamp(q, L.beacon, f, 0.5 * f, 0.05 * f);
      for (const [mid, along, across, k] of [[31, 29, 15, 0.5], [-20, 12, 13, 0.36]]) {
        const put = (u, w, i) => { const x = q.x + fx * (mid + u * along) + fz * w * across, z = q.z + fz * (mid + u * along) - fx * w * across; P.position.setXYZ(v, x, Terrain.facet(x, z).y + 0.25, z); P.color.setXYZ(v++, i * k * glow, 0.94 * i * k * glow, 0.8 * i * k * glow); };
        put(0, 0, 1); for (const [r, i] of [[0.38, 0.8], [0.7, 0.32], [1, 0]]) for (let a = 0; a < S; a++) put(r * Math.cos((a * 6.2832) / S), r * Math.sin((a * 6.2832) / S), i);
      }
    }
    dots.geometry.setDrawRange(0, n); pools.geometry.setDrawRange(0, lit.length * 2 * 45 * S);
    for (const a of [D.position, D.color, P.position, P.color]) a.needsUpdate = true;
  },
};
