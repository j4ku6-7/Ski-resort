'use strict';
// A piste's line and looks: finding a way down the mountain, tidying a line drawn by hand, and the groomed
// snow, edges and marker poles of the finished run.

// the directions a route can take on its grid, in order round the compass
const WAYS = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];
const FINE = 5;                          // m between the points of a piste's surface (the ground's 10 m cells, halved; halved again on finer ground)
const POST_GAP = 45;                     // m between marker poles along an edge

const Piste = {
  // ---------- finding a way ----------
  // The mountain as a skier feels it: bumps shorter than a turn evened out. Worked out again when the ground changes.
  feel() {
    if (!this._feel || this._feel.H !== Terrain.H || this._feel.v !== Terrain.version) this._feel = { H: Terrain.H, v: Terrain.version, y: Terrain.blurred(0, Terrain.nx - 1, 0, Terrain.nz - 1, 2) };
    return this._feel.y;
  },
  // What already stands on the mountain, on the ground's grid: 1 = a piste, 2 = under a lift, 3 = a building, 4 = an avalanche dam.
  taken(except = null) {
    const key = Net.version + ':' + Terrain.version + ':' + (except ? except.id : '');
    if (this._taken && this._taken.key === key && this._taken.H === Terrain.H) return this._taken.map;
    const { nx, nz, cell: c } = Terrain, map = new Uint8Array(nx * nz);
    const stamp = (x, z, r, v) => {
      for (let j = Math.max(0, Math.ceil((z - r) / c)); j <= Math.min(nz - 1, (z + r) / c); j++) for (let i = Math.max(0, Math.ceil((x - r) / c)); i <= Math.min(nx - 1, (x + r) / c); i++) {
        if (Math.hypot(i * c - x, j * c - z) <= r) map[j * nx + i] = Math.max(map[j * nx + i], v);
      }
    };
    for (const r of Net.runs) if (r !== except) for (const p of r.dense) stamp(p.x, p.z, r.width / 2 + 30, 1);
    for (const l of Net.lifts) { const n = Math.ceil(l.len / 10); for (let k = 0; k <= n; k++) stamp(l.a.x + ((l.b.x - l.a.x) * k) / n, l.a.z + ((l.b.z - l.a.z) * k) / n, (l.T.gauge || 0) + 12, 2); }
    for (const f of [...Net.footprints(), ...Snow.sites()]) for (let d = -f.hl; d <= f.hl; d += c) stamp(f.cx + f.ux * d, f.cz + f.uz * d, f.hw + 14, 3);
    for (const f of Avalanche.sites()) for (let d = -f.hl; d <= f.hl; d += c) stamp(f.cx + f.ux * d, f.cz + f.uz * d, f.hw + 14, 4);
    this._taken = { key, H: Terrain.H, map };
    return map;
  },

  // The way down from one point to another that skis best: never much steeper than maxG (rise/run), never uphill,
  // with few sharp turns, keeping off ground that leans a lot, existing pistes and buildings. An A* search over places and
  // headings. Returns the points of the line (without `from`), or null if there is no such way.
  route(from, to, maxG, except = null) {
    let way = null;
    for (const k of [0.9, 0.75, 0.6]) {                    // a little gentler than allowed: smoothing cuts corners, and it leaves some play
      const next = this.search(from, to, maxG * k, except);
      if (!next) break;
      way = next;
      const line = smoothLine([from, ...way]); let len = 0;
      for (let i = 1; i < line.length; i++) len += flatDist(line[i - 1], line[i]);
      if ((Terrain.height(from.x, from.z) - Terrain.height(to.x, to.z)) / len < maxG * 0.97) break;
    }
    return way;
  },
  // A line with its first (end 0) or last point (end 1) put at `to`. It leaves its old course where that takes neither a
  // sharp turn nor a climb, and finds its way from there (maxG: as for route, null = straight on).
  moveEnd(line, end, to, maxG, except = null) {
    const keep = end ? line.slice(0, -1) : line.slice(1).reverse(), y = (p) => Terrain.height(p.x, p.z);
    const fits = (a, b) => flatDist(b, to) > 15 && (y(b) - y(to)) * (end ? 1 : -1) > 3 && (b.x - a.x) * (to.x - b.x) + (b.z - a.z) * (to.z - b.z) > 0.3 * flatDist(a, b) * flatDist(b, to);
    while (keep.length > 1 && !fits(keep[keep.length - 2], keep[keep.length - 1])) keep.pop();
    const b = keep[keep.length - 1], a = keep[keep.length - 2], at = { x: b.x, z: b.z, dir: a && { x: b.x - a.x, z: b.z - a.z } };
    const way = ((maxG && (end ? this.route(at, to, maxG, except) : this.route({ x: to.x, z: to.z }, b, maxG, except))) || []).slice(0, -1);
    return end ? [...keep, ...way, { ...to }] : [{ ...to }, ...way, ...keep.reverse()];
  },
  search(from, to, maxG, except) {
    const { nx, nz, cell } = Terrain, dist = Math.hypot(to.x - from.x, to.z - from.z);
    const m = dist < 1300 ? 2 : dist < 2600 ? 3 : 4, step = m * cell, pad = 260 + dist * 0.35, feel = this.feel(), taken = this.taken(except);
    const yEnd = Terrain.height(to.x, to.z);
    if (Terrain.height(from.x, from.z) <= yEnd) return null;
    const lo = (a, b) => Math.max(0, Math.floor((Math.min(a, b) - pad) / step)), hi = (a, b, n) => Math.min(Math.floor((n - 1) / m), Math.ceil((Math.max(a, b) + pad) / step));
    const i0 = lo(from.x, to.x), i1 = hi(from.x, to.x, nx), j0 = lo(from.z, to.z), j1 = hi(from.z, to.z, nz), w = i1 - i0 + 1, n = w * (j1 - j0 + 1);
    const cellOf = (p) => (clamp(Math.round(p.z / step), j0, j1) - j0) * w + clamp(Math.round(p.x / step), i0, i1) - i0;
    const start = cellOf(from), goal = cellOf(to), gi = goal % w, gj = (goal / w) | 0;
    if (start === goal) return null;
    const at = (k) => ((((k / w) | 0) + j0) * nx + (k % w) + i0) * m;                 // the ground's grid point under a place
    const cost = new Float32Array(n * 16).fill(Infinity), came = new Int32Array(n * 16).fill(-1), shut = new Uint8Array(n * 16);
    const heap = [], key = [];                                                          // a binary heap of states by cost so far + what is left at least
    const push = (s, f) => { let i = heap.length; heap.push(s); key.push(f); while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = s; key[i] = f; };
    const pop = () => {
      const top = heap[0], s = heap.pop(), f = key.pop(), N = heap.length;
      if (N) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= N) break; if (q + 1 < N && key[q + 1] < key[q]) q++; if (key[q] >= f) break; heap[i] = heap[q]; key[i] = key[q]; i = q; } heap[i] = s; key[i] = f; }
      return top;
    };
    const left = (k, y) => Math.max(step * Math.hypot((k % w) - gi, ((k / w) | 0) - gj), (y - yEnd) / maxG);
    const heading = from.dir;                                                           // carry on the way the line arrived here
    for (let d = 0; d < 16; d++) {
      if (heading && WAYS[d][0] * heading.x + WAYS[d][1] * heading.z < 0.4 * Math.hypot(...WAYS[d])) continue;
      cost[start * 16 + d] = 0; push(start * 16 + d, 0);
    }
    const TURN = [0, 0.15, 0.6, 1.6];
    let end = -1;
    for (let tries = 0; heap.length && tries < 400000; tries++) {
      const s = pop(); if (shut[s]) continue; shut[s] = 1;
      const k = s >> 4, d = s & 15;
      if (k === goal) { end = s; break; }
      const q = at(k), y = feel[q], ki = k % w, kj = (k / w) | 0;
      for (let t = -3; t <= 3; t++) {
        const e = (d + t) & 15, [di, dj] = WAYS[e], ni = ki + di, nj = kj + dj;
        if (ni < 0 || nj < 0 || ni >= w || nj > j1 - j0) continue;
        const nk = nj * w + ni, ns = nk * 16 + e;
        if (shut[ns]) continue;
        const p = at(nk), L = step * Math.hypot(di, dj), y1 = feel[p], g = (y - y1) / L;
        if (g < -0.05 || g > maxG + 0.3 || (y1 < yEnd - 4 && nk !== goal)) continue;
        const pi = p % nx, pj = (p / nx) | 0;
        const gx = (feel[p + (pi < nx - 1 ? 1 : 0)] - feel[p - (pi ? 1 : 0)]) / (2 * cell), gz = (feel[p + (pj < nz - 1 ? nx : 0)] - feel[p - (pj ? nx : 0)]) / (2 * cell);
        const lean = Math.abs(gz * di - gx * dj) / Math.hypot(di, dj);
        if (lean > 0.95) continue;                                                      // no bank would hold there
        // how much longer than it is a metre feels: too flat, too steep, leaning (dear to level), or in the way
        let f = 1 + (g < 0.06 ? (0.06 - g) * 25 : 0) + (g > maxG ? (g - maxG) * 120 : 0) + (lean > 0.15 ? (lean - 0.15) * 8 : 0);
        if (taken[p] && Math.min(Math.hypot(pi * cell - from.x, pj * cell - from.z), Math.hypot(pi * cell - to.x, pj * cell - to.z)) > 90) f *= [1, 4, 1.4, 8, 8][taken[p]];
        const c = cost[s] + L * f + TURN[Math.abs(t)] * step;
        if (c < cost[ns]) { cost[ns] = c; came[ns] = s; push(ns, c + left(nk, y1)); }
      }
    }
    if (end < 0) return null;
    const line = [];
    for (let s = end; s >= 0; s = came[s]) { const k = s >> 4; line.push({ x: ((k % w) + i0) * step, z: (((k / w) | 0) + j0) * step }); }
    line.reverse(); line[0] = { x: from.x, z: from.z }; line[line.length - 1] = { x: to.x, z: to.z };
    return this.tidy(line).slice(1);
  },

  // A line without its wobbles, as the few points a smooth curve through them needs. The ends stay.
  tidy(line, reach = 28, tol = 6) {
    const P = [line[0]];                                                                // a point every 10 m or so
    for (let k = 1; k < line.length; k++) {
      const a = line[k - 1], b = line[k], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 10));
      for (let q = 1; q <= n; q++) P.push({ x: a.x + ((b.x - a.x) * q) / n, z: a.z + ((b.z - a.z) * q) / n });
    }
    const N = P.length - 1, r = Math.ceil(reach / 5);
    const get = (i, c) => (i < 0 ? 2 * P[0][c] - P[Math.min(N, -i)][c] : i > N ? 2 * P[N][c] - P[Math.max(0, 2 * N - i)][c] : P[i][c]);
    const S = P.map((_, i) => {
      let x = 0, z = 0, W = 0;
      for (let q = -r; q <= r; q++) { const g = Math.exp(-0.5 * ((q * 10) / reach) ** 2); W += g; x += g * get(i + q, 'x'); z += g * get(i + q, 'z'); }
      return { x: x / W, z: z / W };
    });
    S[0] = P[0]; S[N] = P[N];
    const keep = new Set([0, N]), cut = (a, b) => {
      let far = 0, at = -1;
      for (let i = a + 1; i < b; i++) { const d = segDist(S[i].x, S[i].z, S[a].x, S[a].z, S[b].x, S[b].z); if (d > far) { far = d; at = i; } }
      if (far > tol) { keep.add(at); cut(a, at); cut(at, b); }
    };
    cut(0, N);
    const out = [...keep].sort((a, b) => a - b).map((i) => S[i]);
    return out.filter((p, i) => i === 0 || i === out.length - 1 || (flatDist(p, out[i - 1]) > 22 && flatDist(p, out[out.length - 1]) > 22));
  },

  // ---------- what it looks like ----------
  // Where a run lies, on a FINE grid: how far right of its middle each point is (off), how far beyond its ends (ext)
  // and which point of the line is nearest (seg). Bridges are left out: they have a deck of their own.
  field(dense, width) {
    const half = width / 2, R = half + 9, F = FINE;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of dense) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const i0 = Math.max(0, Math.floor((x0 - R) / F)), j0 = Math.max(0, Math.floor((z0 - R) / F));
    const w = Math.min(Math.floor(Terrain.W / F), Math.ceil((x1 + R) / F)) - i0 + 1, h = Math.min(Math.floor(Terrain.D / F), Math.ceil((z1 + R) / F)) - j0 + 1;
    const near = new Float32Array(w * h).fill(R), off = new Float32Array(w * h), ext = new Float32Array(w * h), seg = new Int32Array(w * h).fill(-1);
    for (let k = 0; k < dense.length - 1; k++) {
      const a = dense[k], b = dense[k + 1];
      if (a.deck || b.deck) continue;
      const first = !k || dense[k - 1].deck, last = k === dense.length - 2 || dense[k + 2].deck;
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
      if (!l) continue;
      for (let j = Math.max(0, Math.ceil((Math.min(a.z, b.z) - R) / F) - j0); j <= Math.min(h - 1, (Math.max(a.z, b.z) + R) / F - j0); j++) {
        for (let i = Math.max(0, Math.ceil((Math.min(a.x, b.x) - R) / F) - i0); i <= Math.min(w - 1, (Math.max(a.x, b.x) + R) / F - i0); i++) {
          const px = (i + i0) * F - a.x, pz = (j + j0) * F - a.z, raw = (px * dx + pz * dz) / l2, t = clamp(raw, 0, 1), d = Math.hypot(px - t * dx, pz - t * dz), q = j * w + i;
          if (d >= near[q]) continue;
          const o = (pz * dx - px * dz) / l, end = (first && raw < 0) || (last && raw > 1);
          near[q] = d; seg[q] = k; off[q] = end ? o : Math.sign(o) * d; ext[q] = end ? Math.abs(raw - t) * l : 0;
        }
      }
    }
    return { i0, j0, w, h, off, ext, seg, half };
  },
  // how deep inside a run's field a point of the FINE grid is (negative: outside)
  depth(f, i, j) {
    const a = i - f.i0, b = j - f.j0;
    if (a < 0 || b < 0 || a >= f.w || b >= f.h) return -99;
    const q = b * f.w + a;
    return f.seg[q] < 0 ? -99 : Math.min(f.half - Math.abs(f.off[q]), 3 - f.ext[q]);
  },

  // The surface of a run, cut from the ground's own triangles so that it lies exactly on them. Each point knows its
  // place across the run; the material draws the edges from that and fades out past them, so they are never jagged.
  // `tint`: a colour (hex) or one per point of the line. `others`: fields of the runs it meets, whose edges go on through it.
  skin(dense, width, tint, others = [], kind = 'snow', f = this.field(dense, width), mat = this.material(kind)) {
    const pos = [], nor = [], at = [], row = [], col = [], idx = [], cum = new Path(dense).cum, id = new Int32Array(f.w * f.h).fill(-1), c = new THREE.Color();
    const colour = Array.isArray(tint) ? tint.map((h) => c.set(h).toArray()) : null, plain = colour ? null : c.set(tint).toArray();
    const add = (x, y, z, nx, ny, nz, o, e, ext, cover, k) => {
      const a = dense[k], b = dense[k + 1] || a, dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      pos.push(x, y, z); nor.push(nx, ny, nz); at.push(o, e, ext, cover); row.push(b === a ? cum[k] : cum[k] + t * (cum[k + 1] - cum[k])); col.push(...(plain || colour[k])); return pos.length / 3 - 1;
    };
    const vert = (i, j) => {
      const q = j * f.w + i;
      if (id[q] >= 0) return id[q];
      const x = (i + f.i0) * FINE, z = (j + f.j0) * FINE, n = Terrain.facet(x, z);
      let cover = -99; for (const g of others) cover = Math.max(cover, this.depth(g, i + f.i0, j + f.j0));
      return (id[q] = add(x, n.y, z, n.nx, n.ny, n.nz, f.off[q], f.half - Math.abs(f.off[q]), f.ext[q], cover, f.seg[q]));
    };
    // on finer ground (Terrain.fine) it takes steps half as long; the points between know the mean of their neighbours' places
    const between = new Map(), half = (a, b) => {
      if (!(a % 2 || b % 2)) return vert(a / 2, b / 2);
      const key = b * 2 * f.w + a, i = a >> 1, j = b >> 1; if (between.has(key)) return between.get(key);
      const p = vert(i + (a % 2), j), q = vert(i, j + (b % 2)), x = (a / 2 + f.i0) * FINE, z = (b / 2 + f.j0) * FINE, n = Terrain.facet(x, z);
      const v = add(x, n.y, z, n.nx, n.ny, n.nz, ...[0, 1, 2, 3].map((c) => (at[4 * p + c] + at[4 * q + c]) / 2), f.seg[j * f.w + i]);
      between.set(key, v); return v;
    };
    for (let j = 0; j < f.h - 1; j++) for (let i = 0; i < f.w - 1; i++) {
      const Q = [j * f.w + i, j * f.w + i + 1, (j + 1) * f.w + i, (j + 1) * f.w + i + 1];
      if (Q.some((q) => f.seg[q] < 0) || Math.min(...Q.map((q) => Math.abs(f.off[q]))) > f.half + 1.2 || Math.min(...Q.map((q) => f.ext[q])) > 7) continue;
      const steps = Terrain.finer((((j + f.j0) * FINE / Terrain.cell) | 0) * Terrain.nx + (((i + f.i0) * FINE / Terrain.cell) | 0)) ? 1 : 2;
      for (let v = 0; v < 2; v += steps) for (let u = 0; u < 2; u += steps) {
        const a = half(2 * i + u, 2 * j + v), b = half(2 * i + u + steps, 2 * j + v), d = half(2 * i + u, 2 * j + v + steps), e = half(2 * i + u + steps, 2 * j + v + steps);
        idx.push(a, d, b, b, d, e);
      }
    }
    for (const [i, j] of bridgeSpans(dense)) {
      const W = Math.min(width, BRIDGE_WIDTH - 1) / 2; let prev = null;
      for (let k = i; k <= j; k++) {
        const a = dense[Math.max(i, k - 1)], b = dense[Math.min(j, k + 1)], l = flatDist(a, b) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, p = dense[k];
        const row = [-1, -0.5, 0, 0.5, 1].map((u) => add(p.x - dz * u * W, p.y + 0.3, p.z + dx * u * W, 0, 1, 0, u * W, W - Math.abs(u * W), 0, -99, k));
        if (prev) for (let u = 0; u < 4; u++) idx.push(prev[u], prev[u + 1], row[u], prev[u + 1], row[u + 1], row[u]);
        prev = row;
      }
    }
    const geo = new THREE.BufferGeometry();
    for (const [name, v, n] of [['position', pos, 3], ['normal', nor, 3], ['aPlace', at, 4], ['aRow', row, 1], ['aTint', col, 3]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(v, n));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = kind === 'draft' ? -1 : kind === 'path' ? -3 : -2; mesh.receiveShadow = true;
    return mesh;
  },

  // Groomed snow in the groomer's passes, with ribs across the slope close up and an edge line in the run's colour.
  // From far away the whole run takes on some of its colour, so the map stays easy to read. Guests cut the ribs up into bumps.
  //   snow: a finished run · draft: one being drawn, coloured by steepness · plan: a blueprint · path: a trodden footpath
  // How a finished run's snow looks just now (see Groom.paint): a material of its own, but the same program for all.
  //   uSnow: how cut up, strips across, whether it is night, new snow · uTrack: at night, what is groomed and in which tone (see Groom.track) · uWide: the run's width
  look() {
    const u = { uSnow: { value: new THREE.Vector4(0, 3, 1, 0) }, uTrack: { value: Snow.strip() }, uWide: { value: RUN_WIDTH }, uCover: { value: Snow.strip() }, uLong: { value: 1 }, uDepths: Snow.depths, uGoal: Snow.goal };
    return Object.assign(u, { mat: this.material('snow', u) });
  },
  _mat: {},
  material(kind, look = null) {
    if (this._mat[kind] && !look) return this._mat[kind];
    // drawn with the solid things, right after the ground, so that skis and boots are never painted over
    const m = new THREE.MeshLambertMaterial({ ...INKED, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    m.userData.shared = true;
    const near = { snow: '0.05', draft: '0.42', plan: '0.75', path: '1.0' }[kind], far = { snow: '0.34', draft: '0.55', plan: '0.75', path: '1.0' }[kind];
    m.customProgramCacheKey = () => 'piste-' + kind + (look ? '+' : '');
    m.onBeforeCompile = (sh) => {
      Terrain.groundLook(sh, kind === 'path' ? 0.8 : 0.35);
      if (look) for (const k in look) if (k !== 'mat') sh.uniforms[k] = look[k];
      sh.vertexShader = 'attribute vec4 aPlace;\nattribute float aRow;\nattribute vec3 aTint;\nvarying vec4 vPlace;\nvarying float vRow;\nvarying vec3 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPlace = aPlace; vRow = aRow; vTint = aTint;');
      sh.fragmentShader = 'varying vec4 vPlace;\nvarying float vRow;\nvarying vec3 vTint;\n' + sh.fragmentShader.replace('void main() {', (look ? this.SNOW : '') + 'void main() {').replace('#include <color_fragment>', `#include <color_fragment>
  {
    float o = vPlace.x, px = clamp(fwidth(o), 0.001, 50.0), away = length(vViewPosition);
    float e = vPlace.y${kind === 'path' ? ' + (tNoise(vXZ / 9.0) - 0.5) * 1.4' : ''};
    vec3 c = vec3(1.0);
    ${kind === 'path' ? '' : look ? 'c = groomed(o, px);' : `
    float u = o / 5.6 + 64.0, s = fract(u);
    c *= 1.0 + (mod(floor(u), 2.0) - 0.5) * 0.04 * (1.0 - smoothstep(1.2, 4.0, px));
    c *= 1.0 - 0.09 * (1.0 - smoothstep(0.08, 0.3 + px, min(s, 1.0 - s) * 5.6)) * (1.0 - smoothstep(0.3, 1.2, px));
    c *= 1.0 + 0.05 * cos(o * 12.6) * (1.0 - smoothstep(0.06, 0.2, px));`}
    c = mix(c, vTint, mix(${near}, ${far}, smoothstep(300.0, 2500.0, away))${look ? ' * (1.0 - uDepths)' : ''});
    ${kind === 'path' ? '' : `
    float w = clamp(px * 2.4, 0.55, 9.0), line = smoothstep(-0.2, 0.2 + px, e) * (1.0 - smoothstep(w, w + max(px, 0.2), e)) * (1.0 - smoothstep(-1.5, 0.5, vPlace.w)) * (1.0 - smoothstep(0.0, 2.0, vPlace.z));
    c = mix(c, vTint, line * ${kind === 'plan' ? 'step(0.4, fract((vXZ.x + vXZ.y) / 26.0))' : 'mix(0.75, 1.0, smoothstep(100.0, 500.0, away))'});`}
    diffuseColor.rgb = c;
    diffuseColor.a = ${kind === 'plan' ? '0.5 * ' : ''}smoothstep(-0.9, 0.7, e) * (1.0 - smoothstep(0.0, 7.0, vPlace.z));
  }`);
    };
    return look ? m : (this._mat[kind] = m);
  },

  // the snow of a finished run: the groomers' strips and ribs where it is smooth, heaps with scraped snow between where it is cut up
  SNOW: `uniform vec4 uSnow;
uniform sampler2D uTrack;
uniform float uWide;
uniform sampler2D uCover;
uniform float uLong;
uniform float uDepths;
uniform float uGoal;
float heaps(vec2 p) { return tNoise(p) * 0.68 + tNoise(p * 2.2 + 5.3) * 0.32; }
vec3 groomed(float o, float px) {
  float u = clamp((o / uWide + 0.5) * uSnow.y, 0.001, uSnow.y - 0.001), n = floor(u), s = fract(u), night = uSnow.z;
  vec2 lies = night > 0.5 ? texture2D(uTrack, vec2(vRow / uLong, o / uWide + 0.5)).rg : vec2(0.0);
  float done = smoothstep(0.4, 0.6, lies.x), left = night * (1.0 - done), tone = mix(mod(n, 2.0), smoothstep(0.3, 0.7, lies.y), night) - 0.5;
  float rough = uSnow.x * (1.0 - done), deep = uSnow.w * (1.0 - done), ribs = (1.0 - smoothstep(0.03, 0.3, rough + deep)) * (1.0 - left);
  vec3 c = vec3(1.0);
  // smooth: strips that catch the light in turn, a seam between them, and the ribs of the tiller close up
  c *= 1.0 + tone * mix(0.045, 0.13, night) * ribs * (1.0 - smoothstep(1.2, mix(4.0, 14.0, night), px));
  float seam = mix(1.0 - smoothstep(0.08, 0.3 + px, min(s, 1.0 - s) * uWide / uSnow.y), 1.0 - smoothstep(0.1, 0.2, abs(lies.y - 0.5)), night);
  c *= 1.0 - 0.09 * ribs * seam * (1.0 - smoothstep(0.3, 1.2, px));
  c *= 1.0 + mix(0.05, 0.09, night) * ribs * cos(o * 12.6) * (1.0 - smoothstep(0.06, 0.2, px));
  // cut up: heaps with scraped snow between them. At night, before the groomers come, more of it and greyer
  float bumps = max(smoothstep(0.1, 0.95, rough), 0.6 * left) * (1.0 - 0.5 * deep) * (1.0 - smoothstep(1.5, 6.0, px));
  if (bumps > 0.01) {
    vec2 q = vXZ / 6.0; float h = heaps(q), x = heaps(q + vec2(0.18, 0.0)) - h, z = heaps(q + vec2(0.0, 0.18)) - h;
    c *= 1.0 + bumps * clamp((x + z) * 1.9, -0.34, 0.2);
    c *= mix(vec3(1.0), vec3(0.88, 0.92, 0.98), bumps * (1.0 - smoothstep(0.25, 0.55, h)));
  }
  c *= 1.0 - 0.05 * rough; c *= mix(vec3(1.0), vec3(0.74, 0.78, 0.84), left);
  float cm = texture2D(uCover, vec2(vRow / uLong, 0.5)).r * 63.75;                               // where little snow is left, the ground comes through
  if (cm < 24.0) {
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * vXZ; float patchy = 0.5 * tNoise(q / 19.0) + 0.3 * tNoise(q / 6.3 + 3.0) + 0.2 * mix(tNoise(q / 1.9), 0.5, smoothstep(0.5, 2.0, px));
    c = mix(c, mix(vec3(0.42, 0.36, 0.25), vec3(0.33, 0.33, 0.19), tNoise(q / 11.0)), smoothstep(-0.05, 0.05, patchy - 0.25 - 0.03 * cm));
  }
  if (uDepths > 0.5) c = mix(c, cm < 20.0 ? mix(vec3(0.80, 0.08, 0.08), vec3(1.0, 0.72, 0.10), clamp((cm - 8.0) / 12.0, 0.0, 1.0)) : mix(vec3(1.0, 0.72, 0.10), vec3(0.10, 0.45, 0.95), clamp((cm - 20.0) / max(1.0, uGoal - 20.0), 0.0, 1.0)), 0.8);
  return c;
}
`,

  // Marker poles down both edges, orange-topped on the right as in the Alps, every other one with a disc in the run's colour.
  posts(r, others) {
    const pos = [], col = [], c = new THREE.Color(), cum = r.path.cum, D = r.dense, half = r.width / 2 + 0.9, own = c.set(DIFF[r.diff].color).toArray(), orange = c.set(0xff7a1c).toArray(), white = [0.95, 0.95, 0.95];
    const quad = (k, ...v) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); col.push(...k); } };
    const block = (k, p, ux, uz, w, d, y0, y1) => {                                    // a box w wide along (ux, uz) and d deep, standing at p
      const v = (a, b, y) => [p.x + ux * a * w - uz * b * d, y, p.z + uz * a * w + ux * b * d], C = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      for (let q = 0; q < 4; q++) { const [a, b] = [C[q], C[(q + 1) % 4]]; quad(k, v(...b, y0), v(...a, y0), v(...a, y1), v(...b, y1)); }
      quad(k, ...[3, 2, 1, 0].map((q) => v(...C[q], y1)));
    };
    for (let s = 14, n = 0, k = 1; s < r.path.length - 10; s += POST_GAP, n++) {
      while (k < D.length - 1 && cum[k] < s) k++;
      const a = D[k - 1], b = D[k], l = flatDist(a, b) || 1, t = (s - cum[k - 1]) / (cum[k] - cum[k - 1] || 1), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
      if (a.deck || b.deck) continue;                                                   // a bridge has walls
      for (const side of [-1, 1]) {
        const p = { x: a.x + (b.x - a.x) * t - dz * half * side, z: a.z + (b.z - a.z) * t + dx * half * side };
        if (!Terrain.inside(p.x, p.z) || others.some((f) => this.depth(f, Math.round(p.x / FINE), Math.round(p.z / FINE)) > -2)) continue;
        const y = Terrain.facet(p.x, p.z).y;
        block(own, p, 1, 0, 0.22, 0.22, y - 1, y + 4.2); block(side > 0 ? orange : own, p, 1, 0, 0.24, 0.24, y + 4.2, y + (side > 0 ? 5.6 : 4.8));
        if (n % 2 === (side > 0 ? 0 : 1)) { block(white, p, -dz, dx, 1.7, 0.1, y + 2.35, y + 4.05); block(own, p, -dz, dx, 1.42, 0.16, y + 2.49, y + 3.91); }
      }
    }
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this._post || (this._post = Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { userData: { shared: true } }))); mesh.castShadow = true;
    return mesh;
  },
};
