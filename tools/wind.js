'use strict';
// How the wind blows over each map: solves the flow of air around the mountains, for wind from eight directions, and keeps the wind near the ground in data/wind.js.
//   node tools/wind.js [map...]     (all maps take about half an hour on six cores; the others in the file stay as they are)
// The air is a fluid without compression (Navier-Stokes) in a box of cells 100 x 100 x 50 m that reaches 1 km above the highest peak. The ground closes the part of
// every cell face that lies below it and slows the air next to it. Outside the box blows the free wind, which grows with height. Each step the air carries its own
// speed along (semi-Lagrangian, stable at any step), the ground takes some of it, and pressure pushes the air so that no more flows into a cell than out of it.
// It runs until the free wind has crossed the map six times; the last half is averaged, as eddies come and go. Not in it: warm and cold air, so no foehn, no slope or valley breezes.
const fs = require('fs'), path = require('path'), os = require('os'), { fork } = require('child_process');
const DATA = path.join(__dirname, '..', 'data'), OUT = path.join(DATA, 'wind.js'), DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const D = 100, DZ = 50, PAD = 8, ABOVE = 1000, NEAR = 30, ROUGH = 0.3;      // size of a cell (m), cells of margin, air above the peaks (m), height above the ground of the wind kept (m), roughness of the ground (m)
const STEP = 2, SWEEPS = 15, CROSS = 6;      // cells the free wind goes in a step, rounds for the pressure in each (30 change the result by 3 %), how often it crosses the map

function read(key) {
  const window = {}; new Function('window', fs.readFileSync(path.join(DATA, key + '.js'), 'utf8'))(window);
  const m = window.SKI_MAPS[key], b = Buffer.from(m.heights, 'base64'), H = new Float32Array(m.w * m.h), v = new Uint16Array(b.buffer, b.byteOffset, m.w * m.h);
  for (let i = 0; i < H.length; i++) H[i] = v[i] * m.scale;
  return { key, w: m.w, h: m.h, cell: m.cell, H };
}

// the wind from direction dir over map m: east and south part of its speed near the ground, as a share of the free wind above the peaks, for every 100 m square
function flow(m, dir, log) {
  const { w: W, h: Hh, H, cell } = m, s = D / cell, cx = Math.floor((W - 1) / s), cy = Math.floor((Hh - 1) / s), nx = cx + 2 * PAD, ny = cy + 2 * PAD;
  let top = 0; for (const v of H) top = Math.max(top, v);
  // Cell q stands at i, j, k = 1 to nx, ny, nz, with a layer of cells outside the box all round. Its west, north and lower face have the same number.
  const nz = Math.ceil((top + ABOVE) / DZ), sx = nx + 2, sxy = sx * (ny + 2), N = sxy * (nz + 2), at = (i, j, k) => k * sxy + j * sx + i;
  const h = (x, y) => H[Math.min(Hh - 1, Math.max(0, Math.round(y / cell))) * W + Math.min(W - 1, Math.max(0, Math.round(x / cell)))];      // (m from the map's corner; its edges go on outside)
  const open = (v, k) => Math.min(1, Math.max(0, (k * DZ - v) / DZ)), mid = (k) => (k - 0.5) * DZ;
  const angle = (dir * Math.PI) / 4, ex = -Math.sin(angle), ey = Math.cos(angle), free = (z) => 0.45 + 0.55 * Math.min(1, Math.max(0, z) / Math.min(top, 1800));      // (from the north blows to the south)
  // a: the open part of each face. U, V, Z: the speed through it, to the east, south and up. P: the pressure in a cell
  const [ax, ay, az, U, V, Z, U2, V2, Z2, P, B, C] = Array.from({ length: 12 }, () => new Float32Array(N)), r = D / DZ, r2 = r * r;      // (lengths are in cells, and those are half as high as wide)
  for (let j = 1; j <= ny + 1; j++) for (let i = 1; i <= nx + 1; i++) {
    const X = (i - 1 - PAD) * D, Y = (j - 1 - PAD) * D, west = [], north = [], under = [];
    for (let u = 5; u < D; u += 10) { west.push(h(X, Y + u)); north.push(h(X + u, Y)); for (let v = 5; v < D; v += 30) under.push(h(X + u, Y + v)); }
    for (let k = 1; k <= nz + 1; k++) {
      const q = at(i, j, k), mean = (list, f) => list.reduce((s, v) => s + f(v), 0) / list.length;
      if (j <= ny && k <= nz) U[q] = (ax[q] = mean(west, (v) => open(v, k))) && ex * free(mid(k));
      if (i <= nx && k <= nz) V[q] = (ay[q] = mean(north, (v) => open(v, k))) && ey * free(mid(k));
      if (i <= nx && j <= ny && k > 1) az[q] = mean(under, (v) => (v < (k - 1) * DZ ? 1 : 0));
    }
  }
  const cells = [[], []];
  for (let k = 1; k <= nz; k++) for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) {
    const q = at(i, j, k), d = ax[q] + ax[q + 1] + ay[q] + ay[q + sx] + r2 * (az[q] + az[q + sxy]);
    if (d > 1e-3) { C[q] = 1.7 / d; cells[(i + j + k) & 1].push(q); }
  }
  const [red, black] = cells.map((c) => Int32Array.from(c)), leak = (q) => ax[q + 1] * U[q + 1] - ax[q] * U[q] + ay[q + sx] * V[q + sx] - ay[q] * V[q] + r * (az[q + sxy] * Z[q + sxy] - az[q] * Z[q]);
  const squeeze = (rounds) => {
    for (const list of [red, black]) for (const q of list) B[q] = leak(q);
    for (let n = 0; n < rounds; n++) for (const list of [red, black]) for (let c = 0; c < list.length; c++) {
      const q = list[c]; P[q] = C[q] * (ax[q + 1] * P[q + 1] + ax[q] * P[q - 1] + ay[q + sx] * P[q + sx] + ay[q] * P[q - sx] + r2 * (az[q + sxy] * P[q + sxy] + az[q] * P[q - sxy]) - B[q]) - 0.7 * P[q];
    }
    for (let q = sxy; q < N; q++) { if (ax[q]) U[q] -= P[q] - P[q - 1]; if (ay[q]) V[q] -= P[q] - P[q - sx]; if (az[q]) Z[q] -= r * (P[q] - P[q - sxy]); }
  };
  // faces in the ground take the speed of the open ones beside them, so that air close to it is not slowed twice
  const under = [[U, ax], [V, ay], [Z, az]].map(([F, a]) => {
    const known = Uint8Array.from(a, (v) => (v > 0 ? 1 : 0)), layers = [], inside = (q) => { const i = q % sx, j = Math.floor(q / sx) % (ny + 2); return i > 0 && j > 0 && i <= nx && j <= ny && q >= sxy; };
    for (let l = 0; l < 3; l++) {
      const list = []; for (let q = 0; q < N - sxy; q++) if (!known[q] && inside(q)) { const g = [q - 1, q + 1, q - sx, q + sx, q + sxy].filter((p) => known[p]); if (g.length) list.push([q, ...g]); }
      layers.push(list); for (const g of list) known[g[0]] = 1;
    }
    return { F, layers };
  });
  const fill = () => { for (const { F, layers } of under) for (const list of layers) for (const g of list) { let t = 0; for (let n = 1; n < g.length; n++) t += F[g[n]]; F[g[0]] = t / (g.length - 1); } };
  // the speed at (x, y, z) in cells from the corner of the box: from the eight faces round it, outside the box the free wind
  const look = (F, x, y, z) => {
    const i = x | 0, j = y | 0, k = z | 0, a = x - i, b = y - j, c = z - k, q = k * sxy + j * sx + i, p = q + sxy;
    return ((F[q] * (1 - a) + F[q + 1] * a) * (1 - b) + (F[q + sx] * (1 - a) + F[q + sx + 1] * a) * b) * (1 - c) + ((F[p] * (1 - a) + F[p + 1] * a) * (1 - b) + (F[p + sx] * (1 - a) + F[p + sx + 1] * a) * b) * c;
  };
  const out = (x, y, z) => x < 0.5 || y < 0.5 || x > nx - 0.5 || y > ny - 0.5 || z > nz - 0.5, low = (z) => Math.max(0.5, z);
  const u = (x, y, z) => (out(x, y, z) ? ex * free(z * DZ) : look(U, x + 1, y + 0.5, low(z) + 0.5)), v = (x, y, z) => (out(x, y, z) ? ey * free(z * DZ) : look(V, x + 0.5, y + 1, low(z) + 0.5));
  const w = (x, y, z) => (out(x, y, z) ? 0 : look(Z, x + 0.5, y + 0.5, low(z) + 1));
  const carry = (dt) => {
    for (const [F, a, get, dx, dy, dz] of [[U2, ax, u, 0, 0.5, 0.5], [V2, ay, v, 0.5, 0, 0.5], [Z2, az, w, 0.5, 0.5, 0]]) for (let k = 1; k <= nz + 1; k++) for (let j = 1; j <= ny + 1; j++) for (let i = 1; i <= nx + 1; i++) {
      const q = at(i, j, k); if (!a[q]) continue;
      const x = i - 1 + dx, y = j - 1 + dy, z = k - 1 + dz, X = x - 0.5 * dt * u(x, y, z), Y = y - 0.5 * dt * v(x, y, z), Q = z - 0.5 * dt * r * w(x, y, z);
      F[q] = get(x - dt * u(X, Y, Q), y - dt * v(X, Y, Q), z - dt * r * w(X, Y, Q));
    }
    U.set(U2); V.set(V2); Z.set(Z2);
    // what the ground takes: the law of the wall, for the open height of the lowest open face
    for (const [F, a, o] of [[U, ax, V], [V, ay, U]]) for (let q = sxy; q < N; q++) {
      if (!a[q] || (a[q] === 1 && a[q - sxy] === 1)) continue;
      const deep = Math.max(0.1, a[q]) * DZ, cd = (0.4 / Math.log(Math.max(5, deep / 2) / ROUGH)) ** 2; F[q] /= 1 + (cd * Math.hypot(F[q], o[q]) * dt * D) / deep;
    }
  };
  squeeze(300); fill();
  const steps = Math.ceil((CROSS * Math.max(nx, ny)) / STEP), sum = new Float64Array(2 * cx * cy); let n = 0;
  for (let t = 0; t < steps; t++) {
    carry(STEP); squeeze(SWEEPS); fill();
    if (t < steps / 2 || t % 4) continue;
    n++;
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) for (let a = 1; a < 6; a += 2) for (let b = 1; b < 6; b += 2) {
      const z = (h((i + a / 6) * D, (j + b / 6) * D) + NEAR) / DZ; sum[2 * (j * cx + i)] += u(i + PAD + a / 6, j + PAD + b / 6, z) / 9; sum[2 * (j * cx + i) + 1] += v(i + PAD + a / 6, j + PAD + b / 6, z) / 9;
    }
  }
  if (log) log({ steps, cells: red.length + black.length, leak: [red, black].reduce((m, l) => l.reduce((a, q) => Math.max(a, Math.abs(leak(q))), m), 0) });
  return { w: cx, h: cy, v: Float32Array.from(sum, (x) => x / n) };
}

// one byte for each part, 1/80 of the free wind; written so that a map can be computed again without the others
const pack = (v) => Buffer.from(Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round(x * 80)))).buffer).toString('base64');
function load() { const window = {}; try { new Function('window', fs.readFileSync(OUT, 'utf8'))(window); } catch { /* not there yet */ } return window.SKI_WIND || {}; }

module.exports = { read, flow, pack, DIRS };
if (require.main === module && process.send) process.on('message', ({ key, dir }) => { const f = flow(read(key), dir); process.send({ key, dir, w: f.w, h: f.h, v: pack(f.v) }); });
else if (require.main === module) {
  const keys = process.argv.slice(2), all = load(), done = {}, maps = keys.length ? keys : fs.readdirSync(DATA).filter((f) => f !== 'wind.js' && f.endsWith('.js')).map((f) => f.slice(0, -3));
  const todo = maps.flatMap((key) => DIRS.map((_, dir) => ({ key, dir }))), next = (p) => (todo.length ? p.send(todo.shift()) : p.disconnect());
  for (let n = Math.max(1, Math.floor(os.cpus().length / 2)); n; n--) {
    const p = fork(__filename);
    p.on('message', ({ key, dir, w, h, v }) => {
      const m = (done[key] = done[key] || { w, h, dirs: [] }); m.dirs[dir] = v; console.log(key, DIRS[dir]);
      if (m.dirs.filter(Boolean).length === DIRS.length) { all[key] = m; fs.writeFileSync(OUT, `// made by tools/wind.js: the wind near the ground, see there\nwindow.SKI_WIND = ${JSON.stringify(all).replace(/"(\w+)":\{"w"/g, '\n"$1":{"w"')};\n`); }
      next(p);
    });
    next(p);
  }
}
