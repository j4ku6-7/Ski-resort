'use strict';
// The wind, and the snow it moves. data/wind.js holds how the air flows over each mountain near the ground, for wind from eight directions, worked out as a fluid
// (see tools/wind.js). Here it gets today's strength. It takes loose snow from where it blows hard, carries it along, and drops it where it slows down.

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], FROM = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const OFTEN = [2, 1, 1, 1, 2, 3, 5, 5];      // how often it comes from each: mostly from the west, as in the Alps and the Tatras (an estimate)
const FREE = 1.8;                            // km/h of mean wind above the peaks for each point of a day's wind (see WEATHER): 180 in the worst storm
const STORM = 70;                            // the wind of a usual storm, to show and to plan with
const FLOW_CELL = 100, FLOW_UP = 30, ROUGH = 0.3;      // the flow is kept for squares of 100 m, 30 m above the ground; roughness of the ground (m)
const LIFTS_SNOW = 7;                        // m/s, 10 m above the ground, that move fresh snow (5 to 9 are measured)
const SETTLES = 50;                          // m on which most of the moving snow falls out where the wind can't carry it
const NIGHT_WIND = 10 * 3600;                // s for which the wind of a night blows
const GUST = 0.65;                           // gusts blow so much of the wind at 30 m harder than the mean wind (three standard deviations). They stop lifts, the mean wind moves the snow
const HIGH = 150;                            // m over which the wind above a place comes closer to the free one
const KEEPS = 0.7;                           // share of the passing snow that a drift fence keeps

const Wind = {
  load() {
    const W = (window.SKI_WIND || {})[Terrain.map.key], { nx, nz, cell } = Terrain;
    this.dirs = W ? W.dirs.map((s) => Int8Array.from(atob(s), (c) => c.charCodeAt(0))) : null; this.w = W ? W.w : 0; this.h = W ? W.h : 0;
    this.wide = Math.floor(((nx - 1) * cell) / SIDE); this.deep = Math.floor(((nz - 1) * cell) / SIDE);        // squares, the same as those of the avalanches
    this._fields = []; this._tops = []; this._v = this._night = null; this._to = [0, 0];
    this.share = new Float32Array(this.wide * this.deep).fill(1);                       // the loose snow on each square, for 1 cm of Game.pack
  },
  // the wind from direction dir near the ground at (x, z), to the east and to the south, as a share of the free wind
  flow(x, z, dir, to = this._to) {
    const D = this.dirs && this.dirs[dir];
    if (!D) { const a = (dir * Math.PI) / 4, s = 0.35 + 0.35 * Math.min(1, Terrain.height(x, z) / 1500); to[0] = -Math.sin(a) * s; to[1] = Math.cos(a) * s; return to; }      // a map without a computed flow
    const px = clamp(x / FLOW_CELL - 0.5, 0, this.w - 1.001), pz = clamp(z / FLOW_CELL - 0.5, 0, this.h - 1.001), i = px | 0, j = pz | 0, a = px - i, b = pz - j, q = 2 * (j * this.w + i), r = q + 2 * this.w;
    for (let n = 0; n < 2; n++) to[n] = ((D[q + n] * (1 - a) + D[q + 2 + n] * a) * (1 - b) + (D[r + n] * (1 - a) + D[r + 2 + n] * a) * b) / 80;
    return to;
  },
  // the way it goes at (x, z) most of the time
  main(x, z) { const to = [0, 0]; OFTEN.forEach((o, d) => { const [u, v] = this.flow(x, z, d); to[0] += o * u; to[1] += o * v; }); return to; },
  // tomorrow's direction: it likes to stay as it is
  turn(prev) {
    const odds = OFTEN.map((o, d) => o * (prev ? [8, 3, 1, 0.5, 0.3][Math.min((d - prev.dir + 8) % 8, (prev.dir - d + 8) % 8)] : 1)); let r = Math.random() * odds.reduce((a, b) => a + b);
    return Math.max(0, odds.findIndex((o) => (r -= o) < 0));
  },
  // how much more it blows `up` metres above the ground than where the flow was taken (the law of the wall)
  higher(up) { return Math.log(clamp(up, 3, 150) / ROUGH) / Math.log(FLOW_UP / ROUGH); },

  // The gusts `up` metres above the ground at (x, z), as a share of the free wind.
  // shortcut: above 30 m the wind comes closer and closer to the free one of that height, an estimate; to be exact tools/wind.js would have to keep a second height
  gust(x, z, up, dir) {
    const [u, v] = this.flow(x, z, dir), s = Math.hypot(u, v), high = 1 - Math.exp(-Math.max(0, up - FLOW_UP) / HIGH), free = 0.45 + 0.55 * Math.min(1, (Terrain.height(x, z) + up) / Math.min(Terrain.maxY, 1800));
    return s * this.higher(Math.min(up, FLOW_UP)) * (1 - high) + free * high + GUST * s;
  },
  // the gusts at the windiest place of lift l now (km/h)
  gusts(l) { return this.along(l, Game.weather.dir).share * Game.gale(); },
  // that place in words
  where(l, dir = Game.weather.dir) {
    const { l: x, s } = this.along(l, dir), P = x.profileP, i = P ? P.prof.reduce((b, p, k) => (Math.abs(p.s - s) < Math.abs(P.prof[b].s - s) ? k : b), 0) : 0;
    return !P || s >= P.hl - 20 ? (l.T.bends && x.b.bend ? 'at a bend' : 'at its top station') : s <= 20 ? (l.T.bends && x.a.bend ? 'at a bend' : 'at its bottom station') : P.prof.length < 3 ? 'on the way up' : `at pylon ${clamp(i, 1, P.prof.length - 2)}`;
  },
  // How much of the opening hours the wind would stop a lift of type T on this profile (from a), over all kinds of weather as often as they come: { part, dir: from where mostly }
  idle(T, all) {
    const by = OFTEN.map((o, d) => (o / OFTEN.reduce((a, b) => a + b)) * this.over(T.windMax / (FREE * Math.max(1e-6, ...all.map(([P, a]) => this.air(P, a, d).share)))));
    return { part: by.reduce((a, b) => a + b), dir: by.indexOf(Math.max(...by)) };
  },
  // how much of the time the day's wind is over x
  over(x) {
    if (!this._hours) {
      const kinds = Object.keys(WEATHER); let p = kinds.map(() => 0.25); for (let i = 0; i < 50; i++) p = kinds.map((k) => kinds.reduce((a, from, j) => a + p[j] * WEATHER[from].next[k], 0));      // how often each kind comes
      this._hours = kinds.flatMap((k, i) => Array.from({ length: 80 }, (_, n) => { const [a, b] = WEATHER[k].wind, h = 8.5 + ((n % 8) + 0.5); return [(a + ((b - a) * ((n >> 3) + 0.5)) / 10) * (0.75 + 0.3 * Math.sin(((h - 9) / 7) * Math.PI)), p[i] / 80]; }));
    }
    return this._hours.reduce((a, [v, p]) => a + (v > x ? p : 0), 0);
  },
  // where along lift l the gusts from dir are hardest at the rope: as a share of the free wind, and how far up the line (m). A bent one counts as a whole
  along(l, dir) {
    let best = { share: 0, s: 0, l };
    for (const x of this.parts(l)) { const own = this.air(x.profileP, x.a, dir); if (own.share > best.share) best = { ...own, l: x }; }
    return best;
  },
  parts(l) { return (l.T.bends && l.dir ? Net.whole(l) : [l]).filter((x) => x.profileP); },
  air(P, a, dir) {
    const all = P.air || (P.air = []); if (all[dir]) return all[dir];
    const best = (all[dir] = { share: 0, s: 0 }), look = (s, y) => { const w = this.gust(a.x + P.ux * s, a.z + P.uz * s, y - P.ground(s), dir); if (w > best.share) { best.share = w; best.s = s; } };
    P.prof.forEach((p, i) => { const q = P.prof[i - 1]; look(p.s, p.y); if (q) for (let n = Math.ceil((p.s - q.s) / 60), k = 1; k < n; k++) { const s = q.s + ((p.s - q.s) * k) / n; look(s, P.cableY ? P.cableY(q, p, s) : q.y + ((p.y - q.y) * k) / n); } });      // (a carpet has no rope)
    return best;
  },

  // ---------- the snow ----------
  // the height of the middle of each square, over 70 m so that a boulder doesn't count
  lie() {
    const { nx, nz, H, cell: c } = Terrain, n = Math.round(SIDE / c), w = this.wide, d = this.deep, h = new Float32Array(w * d);
    for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k++) { let s = 0, m = 0; for (let b = Math.max(0, j * n - 1); b <= Math.min(nz - 1, j * n + n + 1); b += 2) for (let a = Math.max(0, i * n - 1); a <= Math.min(nx - 1, i * n + n + 1); a += 2) { s += H[b * nx + a]; m++; } h[k] = s / m; }
    return h;
  },
  // for each square of 50 m: how fast it blows 10 m up (share of the free wind) and where to (parts of it that go east and south)
  field(dir) {
    if (this._v !== Terrain.version) { this._v = Terrain.version; this._fields = []; this._lie = this.lie(); }
    if (this._fields[dir]) return this._fields[dir];
    const w = this.wide, d = this.deep, N = w * d, ten = this.higher(10), v = new Float32Array(N), X = new Float32Array(N), Z = new Float32Array(N), H = this._lie;
    const h = (i, j) => { i = clamp(i, 0, w - 1.001); j = clamp(j, 0, d - 1.001); const a = i | 0, b = j | 0, q = b * w + a, x = i - a, y = j - b; return (H[q] * (1 - x) + H[q + 1] * x) * (1 - y) + (H[q + w] * (1 - x) + H[q + w + 1] * x) * y; };
    for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k++) {
      const [a, b] = this.flow((i + 0.5) * SIDE, (j + 0.5) * SIDE, dir), s = Math.hypot(a, b) || 1e-6, ex = (1.5 * a) / s, ez = (1.5 * b) / s, l = Math.abs(a) + Math.abs(b) || 1;
      // the flow is too coarse for small bumps and hollows: it blows harder over the ones than in the others
      v[k] = s * ten * clamp(1 + (2 * h(i, j) - h(i - ex, j - ez) - h(i + ex, j + ez)) / (3 * SIDE), 0.5, 1.5); X[k] = a / l; Z[k] = b / l;
    }
    return (this._fields[dir] = { v, X, Z });
  },
  // how many trees stand in each square; more than two keep the wind off the snow
  woods() {
    const T = Terrain.trees, left = T ? T.left : 0;
    if (!this._woods || this._left !== left || this._woods.length !== this.wide * this.deep) {
      this._left = left; this._woods = new Uint16Array(this.wide * this.deep);
      if (T) for (let i = 0; i < T.alive.length; i++) if (T.alive[i]) { const a = Math.floor(T.pts[3 * i] / SIDE), b = Math.floor(T.pts[3 * i + 1] / SIDE); if (a < this.wide && b < this.deep) this._woods[b * this.wide + a]++; }
    }
    return this._woods;
  },
  // squares with a drift fence
  nets() { const on = new Set(Game.guards.filter((g) => GUARDS[g.type].keeps && g.squares).flatMap((g) => g.squares)); return on.size ? on : null; },
  // The snow after a night with weather w: what was loose has settled a little, the new comes on top, and the wind blows it about. came: cm that are new on each square
  night(w) {
    const n = this._night, sig = [Game.pack, Game.guards.length, Terrain.version, w.fresh, w.wind, w.dir].join();
    if (n && n.sig === sig && n.of === this.share) return n;
    const old = this.share.map((s) => s * Game.pack * SETTLE), all = this.blow(old.map((v) => v + w.fresh), w.dir, w.wind, this.nets()), pack = all.reduce((a, b) => a + b, 0) / all.length;
    return (this._night = { sig, of: this.share, pack, share: all.map((v) => (pack ? v / pack : 1)), came: all.map((v, k) => Math.max(0, v - old[k])) });
  },
  // cm of new snow on run r after a night like that
  on(r, n) { let t = 0, m = 0; for (let i = 0; i < r.dense.length; i += 3) { const p = r.dense[i], v = n.came[Math.floor(p.x / SIDE) + Math.floor(p.z / SIDE) * this.wide]; if (v >= 0) { t += v; m++; } } return m ? t / m : 0; },
  // the strongest wind on any crest, 30 m up, as a share of the free wind
  crest(dir) { const D = this.dirs && this.dirs[dir], T = this._tops; if (!T[dir]) { let m = 0; if (D) for (let q = 0; q < D.length; q += 2) m = Math.max(m, Math.hypot(D[q], D[q + 1]) / 80); T[dir] = m || 0.7; } return T[dir]; },
  // the gusts at the lodge, as a share of the free wind
  home(dir) { const n = Net.nodes.find((x) => x.base); return n ? this.gust(n.x, n.z, 10, dir) : 0.3; },
  // How a storm from dir with 30 cm of new snow would lay it: cm on each square. more: further squares with a fence, only to try them.
  storm(dir, more = null) {
    const nets = this.nets(), sig = [Terrain.version, Terrain.trees ? Terrain.trees.left : 0, nets ? [...nets] : ''].join(), even = () => new Float32Array(this.wide * this.deep).fill(30);
    if (more) return this.blow(even(), dir, STORM, new Set([...(nets || []), ...more]));
    if (this._stormSig !== sig) { this._stormSig = sig; this._storms = []; }
    return this._storms[dir] || (this._storms[dir] = this.blow(even(), dir, STORM, nets));
  },
  // works that out for all directions, one at a time between two frames
  learn() { for (let d = 0; d < 8; d++) { this.storm(d); if (this._known !== this._stormSig + d) { this._known = this._stormSig + d; if (d < 7) return; } } },
  // the winds that load these squares with the most snow: [direction, how many times what falls], the worst first
  loads(squares) { return OFTEN.map((_, d) => { const s = this.storm(d); return [d, squares.reduce((a, q) => a + s[q.k], 0) / squares.length / 30]; }).sort((a, b) => b[1] - a[1]); },
  save() { return btoa(String.fromCharCode(...this.share.map((s) => Math.min(255, Math.round(s * 32))))); },
  restore(s) { const b = s ? atob(s) : ''; if (b.length === this.share.length) this.share = Float32Array.from(b, (c) => c.charCodeAt(0) / 32); else this.share = this.night({ ...Game.weather, fresh: 0 }).share; },
  // What a wind from dir of strength `wind` makes of `snow` (cm on each square) in a night. The faster it blows the more it can carry
  // (Tabler's law, kg/s on each metre across), and no more than lies there. None is lost, but fences (nets) keep what they catch: that snow lies firm.
  blow(snow, dir, wind, nets = null) {
    const { v, X, Z } = this.field(dir), w = this.wide, d = this.deep, N = w * d, wood = this.woods(), free = (wind * FREE) / 3.6, kg = ((SIDE * SIDE * SNOW) / 100) / NIGHT_WIND, stay = Math.exp(-SIDE / SETTLES);
    const can = new Float32Array(N), out = new Float32Array(N), into = new Float32Array(N), now = new Float32Array(N);
    for (let k = 0; k < N; k++) { const u = v[k] * free; if (u > LIFTS_SNOW && wood[k] <= 2) can[k] = (u ** 3.8 / 233847) * SIDE * (Math.abs(X[k]) + Math.abs(Z[k])); }
    const each = (i, j) => {
      const k = j * w + i; let t = 0;
      if (i && X[k - 1] > 0) t += out[k - 1] * X[k - 1]; if (i < w - 1 && X[k + 1] < 0) t -= out[k + 1] * X[k + 1];
      if (j && Z[k - w] > 0) t += out[k - w] * Z[k - w]; if (j < d - 1 && Z[k + w] < 0) t -= out[k + w] * Z[k + w];
      into[k] = t; out[k] = nets && nets.has(k) ? t * (1 - KEEPS) : Math.min(t * stay + can[k] * (1 - stay), t + snow[k] * kg);
    };
    for (let n = 0; n < 12; n++) for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) each(n & 1 ? w - 1 - a : a, n & 2 ? d - 1 - b : b);
    if (nets) for (const k of nets) into[k] = out[k];
    // gusts spread what comes and goes over the squares beside
    let had = 0, has = 0; const more = into.map((v, k) => { const i = k % w, j = (k / w) | 0; return i && j && i < w - 1 && j < d - 1 ? (v - out[k]) / kg : 0; });
    for (let k = 0; k < N; k++) {
      const i = k % w, j = (k / w) | 0; now[k] = snow[k];
      if (i && j && i < w - 1 && j < d - 1) now[k] = Math.max(0, snow[k] + (4 * more[k] + 2 * (more[k - 1] + more[k + 1] + more[k - w] + more[k + w]) + more[k - w - 1] + more[k - w + 1] + more[k + w - 1] + more[k + w + 1]) / 16);
      had += snow[k]; has += now[k];
    }
    for (let k = 0; k < N; k++) now[k] *= had / (has || 1);                            // (some leaves the map, as much comes in)
    return now;
  },

  // ---------- what you see ----------
  reset(scene) { this.scene = scene; this._lines = this._map = this._snow = this._lifts = null; this.view = null; this._drawn = this._painted = null; },
  // How the snow lies, for the ground to show (see Terrain.groundLook): bare crests and drifts, or in strong colours while one looks at the wind.
  paint() {
    const v = this.view, day = !v || v.dir == null, lies = day ? this.share : this.storm(v.dir), one = day ? 1 : 30, N = this.wide * this.deep, loud = v ? 1 : 0;
    if (this._painted === lies && Terrain.driftView.value === loud) return;
    this._painted = lies; Terrain.driftView.value = loud;
    if (!this._map || this._map.image.width !== this.wide) { this._map = new THREE.DataTexture(new Uint8Array(4 * N), this.wide, this.deep, THREE.RGBAFormat); this._map.magFilter = this._map.minFilter = THREE.LinearFilter; Terrain.drift.value = this._map; Terrain.driftSize.value.set(this.wide * SIDE, this.deep * SIDE); }
    const a = this._map.image.data; for (let k = 0; k < N; k++) a[4 * k] = Math.min(255, (64 * lies[k]) / one);
    this._map.needsUpdate = true;
  },
  // Gusts in colours: from about 55 km/h chairlifts stop, from 75 gondolas too
  color(kmh, out, o) {
    const S = this.SHADES; let i = 1; while (i < S.length - 1 && kmh > S[i][0]) i++;
    const [a, b] = [S[i - 1], S[i]], t = clamp((kmh - a[0]) / (b[0] - a[0]), 0, 1); for (let n = 0; n < 3; n++) out[o + n] = (a[n + 1] + (b[n + 1] - a[n + 1]) * t) / 255;
  },
  SHADES: [[0, 120, 190, 235], [30, 40, 130, 225], [50, 30, 80, 200], [60, 235, 130, 20], [75, 225, 60, 30], [110, 150, 0, 60]],
  // Places on the ground evenly spread over the screen: x, z and how far from the eye
  seeds(eye, w, h) {
    const n = 26, cols = Math.round(n * Math.sqrt(w / h)), rows = Math.round(n * Math.sqrt(h / w)), out = [], o = eye.position, d = new THREE.Vector3(), top = Terrain.maxY; let rnd = 7; const some = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      d.set(((i + some()) / cols) * 2 - 1, ((j + some()) / rows) * 2 - 1, 0.5).unproject(eye).sub(o).normalize();
      for (let s = 30; s < 25000; s += Math.max(12, s * 0.02)) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (d.y > 0 && y > top) break; if (Terrain.inside(x, z) && y < Terrain.height(x, z)) { out.push([x, z, s, some()]); break; } }
    }
    return out;
  },
  // Streaks that go with the air from there. Each is as long as the air gets in the same time, so the longer the faster, and longer far away, to look the same.
  streaks(seeds, dir, gale) {
    const turns = 16, ten = (this.higher(10) + GUST) * gale, to = [0, 0], c = [0, 0, 0], pos = [], next = [], run = [], tone = [], idx = [];
    for (let [x, z, s, phase] of seeds) {
      const P = [], far = (s * (0.35 + gale / 400)) / turns, up = 6 + s * 0.005; let long = 0;
      for (let k = 0; k <= turns; k++) {
        let [u, v] = this.flow(x, z, dir, to); P.push(x, Terrain.height(x, z) + up, z, Math.hypot(u, v) * ten);
        [u, v] = this.flow(x + u * far * 0.5, z + v * far * 0.5, dir, to); long += Math.hypot(u, v) * far; const X = x + u * far, Z = z + v * far;
        if (!Terrain.inside(X, Z)) break;
        x = X; z = Z;
      }
      const m = P.length / 4; if (m < 4 || long < s * 0.015) continue;
      for (let k = 0; k < m; k++) {
        const a = 4 * k, b = k < m - 1 ? a + 4 : a - 4, q = k < m - 1 ? 1 : -1, id = pos.length / 3; this.color(P[a + 3], c, 0);
        for (const side of [-1, 1]) { pos.push(P[a], P[a + 1], P[a + 2]); next.push(P[a] + q * (P[b] - P[a]), P[a + 1] + q * (P[b + 1] - P[a + 1]), P[a + 2] + q * (P[b + 2] - P[a + 2])); run.push(k / turns, phase, side); tone.push(c[0], c[1], c[2]); }
        if (k) idx.push(id - 2, id - 1, id, id, id - 1, id + 1);
      }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx); for (const [k, a] of Object.entries({ position: pos, next, run, tone })) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    return g;
  },
  // The snow the wind takes along now: puffs that go with the air from where it picks snow up, most from where it carries most. Behind a crest they fly on and sink.
  snow(dt, eye) {
    const dir = Game.weather.dir, free = Game.gale() / 3.6, blows = !this.view && !Game.night && this.crest(dir) * this.higher(10) * free > LIFTS_SNOW * 1.2;
    if (!blows && !(this._snow && this._snow.visible)) return;
    const P = this._snow || (this._snow = Avalanche.cloud(400)), A = P.geometry.attributes, N = P.v.length, { v } = this.field(dir), wood = this.woods(), white = [0.97, 0.985, 1].map((c) => c * (1 - 0.6 * Groom.dark)), to = [0, 0], D = Math.min(dt, 0.1);
    const at = App.controls.target, reach = 1.2 * eye.position.distanceTo(at) + 300; let L = this._lifts;
    if (!L || L.v !== v || Math.abs(L.free / free - 1) > 0.1 || Math.abs(L.reach / reach - 1) > 0.2 || Math.hypot(L.x - at.x, L.z - at.z) > 0.2 * reach) {             // where it picks snow up, in sight
      L = this._lifts = { v, free, reach, x: at.x, z: at.z, k: [], sum: [], all: 0 };
      v.forEach((s, k) => { if (s * free > LIFTS_SNOW * 1.2 && wood[k] <= 2 && this.share[k] * Game.pack > 2 && Math.hypot(((k % this.wide) + 0.5) * SIDE - at.x, (Math.floor(k / this.wide) + 0.5) * SIDE - at.z) < reach) { L.k.push(k); L.sum.push((L.all += s ** 3.8)); } });
    }
    let left = blows && L.all ? (N * D) / 6 + (this._more || 0) : 0, any = false;
    for (let i = 0; i < N; i++) {
      let q = P.v[i];
      if (!q && left >= 1) {
        left--; const r = Math.random() * L.all, k = L.k[L.sum.findIndex((s) => s >= r)], x = ((k % this.wide) + Math.random()) * SIDE, z = (Math.floor(k / this.wide) + Math.random()) * SIDE;
        q = P.v[i] = { x, y: Terrain.height(x, z) + 3, z, u: 0, v: 0, t: 0, size: clamp(reach / 36, 8, 70) * (0.7 + 0.6 * Math.random()) };
      }
      if (!q) continue;
      const g = Terrain.height(q.x, q.z) + 3; q.t += D / 7; any = true;
      if (q.t >= 1 || !Terrain.inside(q.x, q.z)) { P.v[i] = null; A.color.setXYZW(i, 0, 0, 0, 0); continue; }
      if (q.y < g + 6) { this.flow(q.x, q.z, dir, to); q.u = 2 * free * to[0]; q.v = 2 * free * to[1]; } else { q.u *= 1 - 0.15 * D; q.v *= 1 - 0.15 * D; }        // (twice as fast as in life, to be seen from afar)
      q.x += q.u * D; q.z += q.v * D; q.y = Math.max(q.y - 5 * D, Terrain.height(q.x, q.z) + 3);
      const size = q.size * (1 + 2 * q.t); A.position.setXYZ(i, q.x, q.y + 0.3 * size, q.z); A.puff.setX(i, size); A.color.setXYZW(i, ...white, 0.45 * Math.min(1, q.t * 8) * (1 - q.t));
    }
    this._more = left % 1; P.visible = any; if (any) for (const k of ['position', 'color', 'puff']) A[k].needsUpdate = true;
  },
  // view: null, or { dir } for how a storm from dir would blow (dir null: the wind as it is now). eye: the camera
  draw(dt, eye, w, h) {
    this.paint(); this.snow(dt, eye);
    if (!this.view) { if (this._lines) this._lines.visible = false; return; }
    const now = this.view.dir == null, dir = now ? Game.weather.dir : this.view.dir, gale = now ? Game.gale() : STORM * FREE;
    if (!this._lines) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, size: { value: new THREE.Vector2() }, wide: { value: 6 } },
        vertexShader: `attribute vec3 next; attribute vec3 run; attribute vec3 tone; uniform vec2 size; uniform float wide, time; varying vec3 vTone; varying float vAge, vSide;
void main() {
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(next, 1.0);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * size + vec2(1e-6));
  a.xy += vec2(-d.y, d.x) * run.z * wide / size * a.w; gl_Position = a;
  vTone = tone; vSide = run.z; vAge = mod(time + run.y * 1.5, 1.5) - run.x;
}`,
        fragmentShader: `varying vec3 vTone; varying float vAge, vSide;
void main() {
  if (vAge < 0.0 || vAge > 0.5) discard;
  float a = 1.0 - vAge / 0.5, side = abs(vSide) / (0.25 + 0.75 * a * smoothstep(0.0, 0.012, vAge));                       // thinner towards its tail
  gl_FragColor = vec4(mix(vTone, vec3(1.0), smoothstep(0.55, 0.95, side) * 0.6), pow(a, 1.3) * (1.0 - smoothstep(0.8, 1.0, side)));
}` });
      this._lines = new THREE.Mesh(new THREE.BufferGeometry(), m); this._lines.frustumCulled = false; this._lines.renderOrder = 6; this.scene.add(this._lines);
    }
    const L = this._lines, U = L.material.uniforms, D = this._drawn, P = eye.position, Q = eye.quaternion;
    L.visible = true; U.time.value = (U.time.value + dt * 0.5) % 1500; U.size.value.set(w, h); this._rest = (this._rest || 0) + dt;
    // drawn anew once the view has moved on, and only now and then on the way
    if (D && D.dir === dir && D.w === w && Math.abs(D.gale / gale - 1) < 0.12 && (this._rest < 0.6 || (D.p.distanceTo(P) < 0.06 * D.far && Math.abs(D.q.dot(Q)) > 0.9985))) return;
    const seeds = this.seeds(eye, w, h); this._rest = 0;
    this._drawn = { dir, gale, w, p: P.clone(), q: Q.clone(), far: seeds.length ? seeds.reduce((a, s) => a + s[2], 0) / seeds.length : 1000 }; L.geometry.dispose(); L.geometry = this.streaks(seeds, dir, gale);
  },
};
