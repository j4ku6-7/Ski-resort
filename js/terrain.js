'use strict';
// Real-world heightfield: x = metres east, z = metres south (from the NW corner),
// y = metres above the lowest point of the map (add map.minH for elevation a.s.l.).

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grit = (i, j) => ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) * 0.05;        // how much lighter or darker rock is at a point of the grid
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// How much snow falls in each resort, 1 being usual in the Alps: St. Anton lies where the storms from the north-west run into the mountains (estimates after yearly sums)
const SNOWFALL = { stanton: 1.4, titlis: 1.2, grandsmontets: 1.2, lagrave: 0.9, jasna: 0.9, lomnica: 0.8 };
const SQUARE = 80;                              // the ground is drawn in squares of this many cells
// The 10 m grid is too coarse for dug ground: a bank crossing it at an angle bends at the grid's corners only, and gets teeth.
// So where digging leaves a shape the grid misses by more than FINE_TOL metres, a cell keeps heights of its own, FINER times
// as close together (Terrain.fine: FINE_N a row, row by row).
const FINER = 4, FINE_N = FINER + 1, FINE_TOL = 0.3;
// those heights as the grid's own two triangles would have them, from the cell's corners (at its start, along x, along z, opposite)
function across(a, b, c, d) {
  const g = new Float32Array(FINE_N * FINE_N);
  for (let v = 0, m = 0; v <= FINER; v++) for (let u = 0; u <= FINER; u++, m++) {
    g[m] = u + v <= FINER ? a + ((b - a) * u + (c - a) * v) / FINER : d + ((c - d) * (FINER - u) + (b - d) * (FINER - v)) / FINER;
  }
  return g;
}
// see-through but drawn along with the solid things; the picture itself stays opaque, or the page would shine through
const INKED = { blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

const Terrain = {
  load(map) {
    this.map = map; this.snowfall = SNOWFALL[map.key] || 1; this.deepSnow.value = clamp01((this.snowfall - 0.8) / 0.6);
    this.nx = map.w; this.nz = map.h; this.cell = map.cell;
    const bin = atob(map.heights), n = this.nx * this.nz;
    const H = new Float32Array(n);
    let max = 0;
    for (let i = 0; i < n; i++) {
      H[i] = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) * map.scale;
      if (H[i] > max) max = H[i];
    }
    this.H = H; this.maxY = max;
    this.S = H.slice();                   // the heights on screen: H, or the mountain as it would be (showEarth)
    this.fine = new Map(); this.split = new Uint8Array(n);        // the finer cells, and a mark on each
    this._plan = null; this.version = 0;
    this.dirty = null;                    // the grid patch dug since Net.refreshHeights last looked
    this.H0 = H.slice();                  // the untouched mountain, for the earthworks overlay
    this.W = (this.nx - 1) * this.cell;
    this.D = (this.nz - 1) * this.cell;
  },

  inside(x, z) { return x >= 0 && z >= 0 && x <= this.W && z <= this.D; },
  elev(y) { return y + this.map.minH; },

  height(x, z) {
    const c = this.cell, nx = this.nx, H = this.H;
    const fx = Math.min(Math.max(x / c, 0), nx - 1.0001);
    const fz = Math.min(Math.max(z / c, 0), this.nz - 1.0001);
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * nx + i;
    if (this.split[k]) {
      const g = this.fine.get(k), u = tx * FINER, v = tz * FINER, p = u | 0, q = v | 0, s = u - p, t = v - q, m = q * FINE_N + p;
      return (g[m] * (1 - s) + g[m + 1] * s) * (1 - t) + (g[m + FINE_N] * (1 - s) + g[m + FINE_N + 1] * s) * t;
    }
    return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) +
           (H[k + nx] * (1 - tx) + H[k + nx + 1] * tx) * tz;
  },

  // How good the view is from (x, z), 0..1, standing on a terrace a few metres up: open horizons all
  // round, seeing a long way, a deep valley spread out below, and big faces rising across it. Sampled along 32 bearings out to
  // 9 km (a bearing that runs off the map is taken to carry on as it was). Cached per 10 m.
  view(x, z) {
    const key = Math.round(x / 10) * 100003 + Math.round(z / 10), c = this._view || (this._view = new Map());
    if (c.has(key)) return c.get(key);
    const e0 = this.height(x, z) + 8, N = 32, open = [], far = [], drop = [], peak = [];
    for (let a = 0; a < N; a++) {
      const dx = Math.sin((a / N) * Math.PI * 2), dz = Math.cos((a / N) * Math.PI * 2);
      let hor = -Infinity, seen = 0, low = 0, high = 0, d = 40;
      for (; d < 9000; d *= 1.08) {
        const px = x + dx * d, pz = z + dz * d;
        if (!this.inside(px, pz)) break;
        const h = this.height(px, pz), t = (h - e0) / d;
        if (t >= hor) {                                                                   // this ground shows over everything nearer
          hor = t; seen = d;
          if (d < 4000) low = Math.max(low, e0 - h);
          if (d > 800) high = Math.max(high, h - e0);                                     // a big face across the valley
        }
      }
      if (seen < d * 0.9 && hor < 0) seen = d;                                           // ran off the map looking down: still open
      open.push(clamp01(1 - Math.atan(hor) * 180 / Math.PI / 20));
      far.push(clamp01(seen / 6000));
      drop.push(clamp01(low / 900));
      peak.push(clamp01(high / 1400));
    }
    const mean = (v) => v.reduce((s, q) => s + q, 0) / v.length;
    const best = (v) => mean([...v].sort((p, q) => q - p).slice(0, N / 3));              // a view only needs to open one way
    const q = clamp01(0.3 * mean(open) + 0.25 * best(far) + 0.3 * best(drop) + 0.3 * best(peak));
    c.set(key, q);
    return q;
  },
  viewStars(q) { return 1 + Math.round(clamp01((q - 0.3) / 0.5) * 4); },             // 1-5

  // gradient as rise/run (0.25 = 25 %)
  slope(x, z) {
    const e = this.cell;
    const dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    const dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  },

  buildMesh() {
    const { nx, nz, cell: c, H } = this;
    const pos = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        pos[3 * k] = i * c; pos[3 * k + 1] = H[k]; pos[3 * k + 2] = j * c;
      }
    }
    this.computeColors();
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let p = 0;
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
        idx[p++] = a; idx[p++] = cc; idx[p++] = b;
        idx[p++] = b; idx[p++] = cc; idx[p++] = d;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.baseColors.slice(), 3));  // own copy: overlays swap into it
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    this.slopeOn = null;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.contours = { value: 0 };
    this.relief = { value: 1 };
    this.base = { value: this.map.minH };
    mat.onBeforeCompile = (sh) => { this.groundLook(sh); this.driftLook(sh); Snow.groundLook(sh); };
    // Drawn in squares sharing the same corners, so that the graphics card skips those out of sight. The mesh itself
    // draws nothing, but it is always looked at, so changed corners always get there.
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; geo.setDrawRange(0, 0);
    this.squares = [];
    for (let j0 = 0; j0 < nz - 1; j0 += SQUARE) for (let i0 = 0; i0 < nx - 1; i0 += SQUARE) {
      const i1 = Math.min(nx - 1, i0 + SQUARE), j1 = Math.min(nz - 1, j0 + SQUARE), part = new THREE.BufferGeometry(), own = new Uint32Array((i1 - i0) * (j1 - j0) * 6);
      for (let j = j0; j < j1; j++) own.set(idx.subarray((j * (nx - 1) + i0) * 6, (j * (nx - 1) + i1) * 6), (j - j0) * (i1 - i0) * 6);
      for (const [k, a] of Object.entries(geo.attributes)) part.setAttribute(k, a);
      part.setIndex(new THREE.BufferAttribute(own, 1)); part.boundingSphere = new THREE.Sphere();
      const m = new THREE.Mesh(part, mat); m.receiveShadow = true; m.renderOrder = -4;                    // first: pistes blend onto it
      this.mesh.add(m); this.squares.push({ i0, i1, j0, j1, sphere: part.boundingSphere, mesh: m, fine: null });
    }
    geo.setIndex(null); this.bound({ i0: 0, i1: nx - 1, j0: 0, j1: nz - 1 });
    return this.mesh;
  },
  // the finer heights of cell k, if it has any: on screen, or (S = H) as the ground is
  finer(k, S = this.S) {
    const p = S === this.H ? null : this._plan;
    return p && p.fine.has(k) ? p.fine.get(k) : this.split[k] ? this.fine.get(k) : null;
  },
  // the height at a point of the finer grid (FINER steps a cell), wherever it is
  finerY(I, J, S = this.S) {
    const { nx, nz } = this; I = Math.min(Math.max(I, 0), (nx - 1) * FINER); J = Math.min(Math.max(J, 0), (nz - 1) * FINER);
    const i = Math.min(nx - 2, (I / FINER) | 0), j = Math.min(nz - 2, (J / FINER) | 0), k = j * nx + i, u = I - i * FINER, v = J - j * FINER, g = this.finer(k, S);
    if (g) return g[v * FINE_N + u];
    if (u + v <= FINER) return S[k] + ((S[k + 1] - S[k]) * u + (S[k + nx] - S[k]) * v) / FINER;
    const d = S[k + nx + 1]; return d + ((S[k + nx] - d) * (FINER - u) + (S[k + 1] - d) * (FINER - v)) / FINER;
  },
  // the normal there, from the slope over 5 m either way: any closer, and banks show stripes where they cross the grid
  finerNormal(I, J, S = this.S) {
    const Y = new Float32Array(25); for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) Y[b * 5 + a] = this.finerY(I + a - 2, J + b - 2, S);
    return this.leaning(Y, 12, 5);
  },
  // the same at place m of a table of such heights, w a row
  leaning(Y, m, w) {
    const s = [1, 4, 6, 4, 1], d = [-1, -2, 0, 2, 1], h = (128 * this.cell) / FINER; let gx = 0, gz = 0;
    for (let b = 0, q = m - 2 * w - 2; b < 5; b++, q += w - 5) for (let a = 0; a < 5; a++, q++) { gx += Y[q] * d[a] * s[b]; gz += Y[q] * s[a] * d[b]; }
    gx /= h; gz /= h; const l = Math.hypot(gx, 1, gz);
    return [-gx / l, 1 / l, -gz / l];
  },
  // Draw the finer cells of every square touching patch r, and leave them out of the coarse ground.
  paintFine(r) {
    const { nx, cell: c } = this, n = FINER, F = FINE_N, col = this.mesh.geometry.attributes.color.array, N = this.mesh.geometry.attributes.normal.array;
    for (const q of this.squares) {
      if (q.i0 > r.i1 || q.i1 < r.i0 || q.j0 > r.j1 || q.j1 < r.j0) continue;
      const index = q.mesh.geometry.index, own = index.array, cells = [];
      for (let j = q.j0, p = 0; j < q.j1; j++) for (let i = q.i0; i < q.i1; i++, p += 6) {
        const k = j * nx + i, g = this.finer(k);
        if (g) cells.push([k, i, j, g]);
        if (!g === (own[p] !== own[p + 1])) continue;                     // drawn that way already
        own.set(g ? [k, k, k, k, k, k] : [k, k + nx, k + 1, k + 1, k + nx, k + nx + 1], p); index.needsUpdate = true;
      }
      if (q.fine) { this.mesh.remove(q.fine); q.fine.geometry.dispose(); q.fine = null; }
      if (!cells.length) continue;
      const pos = new Float32Array(cells.length * F * F * 3), nor = new Float32Array(pos.length), tint = new Float32Array(pos.length), idx = new Uint32Array(cells.length * n * n * 6);
      const W = 3 * n + 1, Y = new Float32Array(W * W);                      // the heights in the cell and one cell round it
      let o = 0, w = 0;
      for (const [k, i, j, g] of cells) {
        for (let b = 0, m = 0; b < W; b++) for (let a = 0; a < W; a++, m++) Y[m] = this.finerY((i - 1) * n + a, (j - 1) * n + b);
        const first = o / 3, corner = (A, u, v, a) => { const s = u / n, t = v / n; return (A[3 * k + a] * (1 - s) + A[3 * k + 3 + a] * s) * (1 - t) + (A[3 * (k + nx) + a] * (1 - s) + A[3 * (k + nx) + 3 + a] * s) * t; };
        const lone = [j > 0 && this.finer(k - nx), i > 0 && this.finer(k - 1), this.finer(k + 1), this.finer(k + nx)].map((x) => !x);     // sides (z-, x-, x+, z+) with coarse ground beyond
        for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++, o += 3) {
          const y = g[v * F + u], m = (v + n) * W + u + n;
          pos[o] = (i + u / n) * c; pos[o + 1] = y; pos[o + 2] = (j + v / n) * c;
          // its corners, and the sides it shares with coarse ground, look as that does
          if ((u % n || v % n) && !((!v && lone[0]) || (!u && lone[1]) || (u === n && lone[2]) || (v === n && lone[3]))) {
            nor.set(this.leaning(Y, m, W), o);
            this.tone(y, Math.hypot(Y[m + n] - Y[m - n], Y[m + n * W] - Y[m - n * W]) / (2 * c), (grit(i, j) * (n - u) * (n - v) + grit(i + 1, j) * u * (n - v) + grit(i, j + 1) * (n - u) * v + grit(i + 1, j + 1) * u * v) / (n * n), tint, o);
            if (this.slopeOn != null) for (let a = 0; a < 3; a++) tint[o + a] = corner(col, u, v, a);
          } else for (let a = 0; a < 3; a++) { nor[o + a] = corner(N, u, v, a); tint[o + a] = corner(col, u, v, a); }
        }
        for (let v = 0; v < n; v++) for (let u = 0; u < n; u++, w += 6) { const a = first + v * F + u; idx.set([a, a + F, a + 1, a + 1, a + F, a + F + 1], w); }
      }
      const geo = new THREE.BufferGeometry(); geo.boundingSphere = q.sphere;
      for (const [name, A] of [['position', pos], ['normal', nor], ['color', tint]]) geo.setAttribute(name, new THREE.BufferAttribute(A, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      q.fine = new THREE.Mesh(geo, this.mesh.material); q.fine.receiveShadow = true; q.fine.renderOrder = -4; this.mesh.add(q.fine);
    }
  },
  // how high and low the squares touching patch r reach
  bound(r) {
    const { nx, cell: c, S } = this;
    for (const q of this.squares) {
      if (q.i0 > r.i1 || q.i1 < r.i0 || q.j0 > r.j1 || q.j1 < r.j0) continue;
      let lo = Infinity, hi = -Infinity;
      for (let j = q.j0; j <= q.j1; j++) for (let k = j * nx + q.i0; k <= j * nx + q.i1; k++) {
        if (S[k] < lo) lo = S[k]; if (S[k] > hi) hi = S[k];
        const g = this.finer(k); if (g) for (const y of g) { if (y < lo) lo = y; if (y > hi) hi = y; }
      }
      q.sphere.center.set(((q.i0 + q.i1) / 2) * c, (lo + hi) / 2, ((q.j0 + q.j1) / 2) * c); q.sphere.radius = Math.hypot((q.i1 - q.i0) * c, hi - lo, (q.j1 - q.j0) * c) / 2;
    }
  },

  // Drawn in the fragment shader so they stay crisp at any distance:
  // - height lines every 10 m (5 m close up), stronger every 50 m, bold every 250 m; each set fades in
  //   only once its lines are far enough apart on screen
  // - relief: a fixed hillshade (light from the north-west, whatever the camera does), a cool tint on
  //   shady slopes and a fine snow grain, so the shape of the ground reads even on plain white snow
  // `grain` = how rough the snow is (pistes are groomed smooth).
  groundLook(sh, grain = 1) {
    sh.uniforms.uContours = this.contours;
    sh.uniforms.uRelief = this.relief;
    sh.uniforms.uBase = this.base;
    sh.vertexShader = 'varying float vElev;\nvarying vec3 vWN;\nvarying vec2 vXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vElev = position.y; vXZ = position.xz; vWN = normal;');
    sh.fragmentShader = `uniform float uContours;
uniform float uRelief;
uniform float uBase;
varying float vElev;
varying vec3 vWN;
varying vec2 vXZ;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float tLine(float e, float step, float f) { return abs(fract(e / step + 0.5) - 0.5) * step / f; }
` + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (uRelief > 0.5) {
    vec3 n = normalize(vWN);
    float hs = clamp(dot(n, normalize(vec3(-0.55, 0.65, -0.52))), 0.0, 1.0);
    float steep = clamp(1.0 - n.y, 0.0, 1.0);
    float grain = (tNoise(vXZ / 2.5) - 0.5) * 0.06 + (tNoise(vXZ / 11.0) - 0.5) * 0.07 + (tNoise(vXZ / 40.0) - 0.5) * 0.05;
    gl_FragColor.rgb *= 0.87 + 0.24 * hs + ${grain.toFixed(2)} * grain * (0.6 + steep);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.86, 0.92, 1.06), clamp(0.62 - hs, 0.0, 0.6));
  }
  if (uContours > 0.5) {
    float e = vElev + uBase;
    float f = max(fwidth(e), 1e-4);
    float l5 = (1.0 - smoothstep(0.3, 1.0, tLine(e, 5.0, f))) * smoothstep(6.0, 12.0, 5.0 / f);
    float l10 = (1.0 - smoothstep(0.35, 1.1, tLine(e, 10.0, f))) * smoothstep(4.0, 9.0, 10.0 / f);
    float l50 = (1.0 - smoothstep(0.5, 1.4, tLine(e, 50.0, f))) * smoothstep(3.0, 7.0, 50.0 / f);
    float l250 = 1.0 - smoothstep(0.8, 2.1, tLine(e, 250.0, f));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.50, 0.30, 0.16), max(max(l5 * 0.2, l10 * 0.36), max(l50 * 0.62, l250 * 0.88)));
  }`);
  },

  // Where the wind has blown the loose snow away lies old hard snow with some bare ground, and where it dropped it a smooth drift (see Wind.paint). With driftView in strong colours.
  deepSnow: { value: 0 },                        // how snowy a resort this is, 0 to 1
  drift: { value: null }, driftSize: { value: new THREE.Vector2(1, 1) }, driftView: { value: 0 },
  driftLook(sh) {
    Object.assign(sh.uniforms, { uDrift: this.drift, uDriftSize: this.driftSize, uDriftView: this.driftView, uDeep: this.deepSnow });
    sh.fragmentShader = 'uniform sampler2D uDrift;\nuniform vec2 uDriftSize;\nuniform float uDriftView;\nuniform float uDeep;\n' + sh.fragmentShader.replace('  if (uContours > 0.5) {', `  float lies = texture2D(uDrift, vXZ / uDriftSize).r * 3.98;
  if (uDriftView > 0.5) {
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.52, 0.33, 0.16), 0.75 * smoothstep(0.92, 0.25, lies));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.42, 0.26, 0.80), 0.70 * smoothstep(1.10, 2.60, lies));
  } else {
    vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vXZ;
    float up = clamp(vWN.y / length(vWN), 0.0, 1.0), white = dot(vColor.rgb, vec3(0.33)), light = min(0.86, dot(gl_FragColor.rgb, vec3(0.33)) / max(0.2, white)), far = smoothstep(1.0, 4.0, fwidth(vXZ.x) + fwidth(vXZ.y));
    float rough = 0.5 * tNoise(p / 31.0) + 0.3 * tNoise(p / 11.0 + 7.0) + 0.2 * mix(tNoise(p / 3.3), 0.5, far), thin = smoothstep(0.85, 0.10, lies + (rough - 0.5) * 0.9) * smoothstep(0.55, 0.8, white);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.78, 0.81) * light, 0.75 * thin);                                      // the old hard snow under it
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.44, 0.41, 0.39) * light, 0.8 * (1.0 - 0.8 * uDeep) * thin * smoothstep(0.44, 0.32, rough));       // and here and there the ground
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.94, 0.96, 1.0) * light, 0.9 * smoothstep(1.2, 2.2, lies + (rough - 0.5) * 0.5) * smoothstep(0.45, 0.65, up));
  }
  if (uContours > 0.5) {`);
  },

  // Terrain colours (snow, forest, rock, ice) and the slope-map tint. `r` = {i0, i1, j0, j1} limits the
  // work to the vertices in that patch of the grid (after an earthwork); without it, the whole map.
  computeColors(r = null) {
    const { nx, nz, cell: c, S: H } = this, n = nx * nz * 3;
    if (!r || !this.baseColors) { r = { i0: 0, i1: nx - 1, j0: 0, j1: nz - 1 }; this.baseColors = new Float32Array(n); this.slopeColors = new Float32Array(n); }
    const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) {
      const k = j * nx + i;
      this.tone(H[k], Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * c), grit(i, j), this.baseColors, 3 * k);
    }
    this.makeSlopeColors(this.baseColors, this.slopeColors, r);
  },
  // the colour of ground y high and g steep, its rock a little lighter or darker (noise), into out from o on
  tone(y, g, noise, out, o) {
    const tl = this.map.treeline || 1550, gl = this.map.glacier, e = this.elev(y);
    const deep = this.deepSnow.value, rock = smoothstep(0.85 + 0.2 * deep, 1.2 + 0.3 * deep, g);      // snow holds up to 40 or 45 degrees, only cliffs stay bare
    const forest = 1 - smoothstep(tl - 250, tl + 100, e);
    // glaciers: flatter ground above the glacier line gets a cold blue-white tint
    const ice = gl ? smoothstep(gl - 80, gl + 120, e) * (1 - smoothstep(0.45, 0.75, g)) : 0;
    let rr = 0.95 - forest * 0.07, gr = 0.965 - forest * 0.05, b = 1.0 - forest * 0.04;
    rr = rr * (1 - rock) + (0.42 + noise) * rock;
    gr = gr * (1 - rock) + (0.41 + noise) * rock;
    b = b * (1 - rock) + (0.43 + noise) * rock;
    out[o] = rr * (1 - ice) + 0.80 * ice; out[o + 1] = gr * (1 - ice) + 0.90 * ice; out[o + 2] = b * (1 - ice) + 0.98 * ice;
  },

  // Vertex normals of the grid mesh in a patch: the area-weighted sum of the faces around each vertex,
  // as three.js computes them for the whole mesh, so a patch blends in seamlessly.
  patchNormals(r) {
    const { nx, nz, S: H, cell: c } = this, N = this.mesh.geometry.attributes.normal.array;
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) { const k = 3 * (j * nx + i); N[k] = N[k + 1] = N[k + 2] = 0; }
    const add = (k, x, y, z) => {
      const i = k % nx, j = (k - i) / nx;
      if (i >= r.i0 && i <= r.i1 && j >= r.j0 && j <= r.j1) { N[3 * k] += x; N[3 * k + 1] += y; N[3 * k + 2] += z; }
    };
    // face (A, B, C): (C - B) x (A - B); the mesh's two triangles per cell are (a, cc, b) and (b, cc, d)
    const face = (A, B, C) => {
      const ax = (A % nx) * c, az = ((A / nx) | 0) * c, bx = (B % nx) * c, bz = ((B / nx) | 0) * c, cx = (C % nx) * c, cz = ((C / nx) | 0) * c;
      const ux = cx - bx, uy = H[C] - H[B], uz = cz - bz, vx = ax - bx, vy = H[A] - H[B], vz = az - bz;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      add(A, x, y, z); add(B, x, y, z); add(C, x, y, z);
    };
    for (let j = Math.max(0, r.j0 - 1); j <= Math.min(nz - 2, r.j1); j++) {
      for (let i = Math.max(0, r.i0 - 1); i <= Math.min(nx - 2, r.i1); i++) {
        const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
        face(a, cc, b); face(b, cc, d);
      }
    }
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) {
      const v = j * nx + i, k = 3 * v, l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1;
      N[k] /= l; N[k + 1] /= l; N[k + 2] /= l;
      if (this.finer(v) || (i && this.finer(v - 1)) || (j && this.finer(v - nx)) || (i && j && this.finer(v - nx - 1))) N.set(this.finerNormal(i * FINER, j * FINER), k);
    }
  },

  // Cut-and-fill along a graded piste. op.pts = centreline with target heights {x, z, y}.
  // Flat across the piste. Beyond it the bank rises or falls at slope `bank` until it meets the natural
  // ground, at most `margin` away; without `bank`, it blends back to natural ground over `margin`.
  // Runs shaped with `round` lean across by c (rise per metre to the right) and have their own bank slope b at each
  // point; their banks start and end in a curve `round` m long, and past the ends the ground fades back to what it was.
  // op.gaps = its bridges, [from, to] in pts.
  // op.add raises or lowers the ground instead, op.back puts back the untouched mountain, op.smooth evens it out.
  // Height change per grid vertex for a graded piste (does not modify the terrain).
  computeEarthwork(op) {
    const { nx, nz, cell: c, H } = this, pts = op.pts;
    const half = op.half, reach = half + op.margin;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const i0 = Math.max(0, Math.floor((x0 - reach) / c)), i1 = Math.min(nx - 1, Math.ceil((x1 + reach) / c));
    const j0 = Math.max(0, Math.floor((z0 - reach) / c)), j1 = Math.min(nz - 1, Math.ceil((z1 + reach) / c));
    // bucket the segments so each vertex only checks the ones that can be within reach
    const B = reach + 10, buckets = new Map(), key = (bx, bz) => bx * 100003 + bz;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      for (let bx = Math.floor(Math.min(a.x, b.x) / B); bx <= Math.floor(Math.max(a.x, b.x) / B); bx++) {
        for (let bz = Math.floor(Math.min(a.z, b.z) / B); bz <= Math.floor(Math.max(a.z, b.z) / B); bz++) {
          const kk = key(bx, bz); if (!buckets.has(kk)) buckets.set(kk, []); buckets.get(kk).push(k);
        }
      }
    }
    const around = new Map(), near = (x, z) => {             // the segments that can be within reach of a point
      const bx0 = Math.floor(x / B), bz0 = Math.floor(z / B), kk = key(bx0, bz0); let list = around.get(kk);
      if (!list) {
        list = new Set(); for (let bx = bx0 - 1; bx <= bx0 + 1; bx++) for (let bz = bz0 - 1; bz <= bz0 + 1; bz++) for (const k of buckets.get(key(bx, bz)) || []) list.add(k);
        around.set(kk, list = [...list].sort((a, b) => a - b));
      }
      return list;
    };
    const soft = op.smooth ? this.blurred(i0, i1, j0, j1, Math.max(1, Math.round(op.smooth / c))) : null, softAt = (i, j) => soft[(Math.min(j, j1) - j0) * (i1 - i0 + 1) + Math.min(i, i1) - i0];
    // how far the ground at (x, z), h high (h0 before anything was dug, `even` once blurred), rises or sinks; list: the segments to look at
    let off = 0;                                     // and how far off the line it is
    const change = (x, z, h, h0, even, list) => {
      let best = Infinity, ty = 0, bestK = -1, at = 0, past = 0, bank = op.bank, side = 0;
      for (const k of list) {
        const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
        const raw = l2 ? ((x - a.x) * dx + (z - a.z) * dz) / l2 : 0, t = Math.max(0, Math.min(1, raw));
        const ox = x - a.x - t * dx, oz = z - a.z - t * dz, d = Math.sqrt(ox * ox + oz * oz);       // (Math.hypot is several times slower)
        if (d < best || (d === best && k < bestK)) {
          best = d; bestK = k; at = t; ty = a.y + (b.y - a.y) * t; past = (raw - t) * Math.sqrt(l2);
          if (op.round) {
            const l = Math.sqrt(l2) || 1, o = ((z - a.z) * dx - (x - a.x) * dz) / l, end = (k === 0 && raw < 0) || (k === pts.length - 2 && raw > 1);
            ty += (a.c + (b.c - a.c) * t) * Math.max(-half, Math.min(half, end ? o : Math.sign(o) * d)) + (end ? (past * (b.y - a.y)) / l : 0);
            bank = a.b + (b.b - a.b) * t; past = end ? past : 0; side = end ? Math.abs(o) : d;
          }
        }
      }
      if ((off = best) > reach) return 0;
      const span = op.gaps && op.gaps.find(([a, b]) => bestK >= a && bestK < b);
      if (span) {                                      // a bridge: between its abutments only what would stick through the deck is dug away
        const a = pts[bestK], b = pts[bestK + 1], off = (e) => Math.hypot(a.x + (b.x - a.x) * at - pts[e].x, a.z + (b.z - a.z) * at - pts[e].z);
        if (Math.min(off(span[0]), off(span[1])) > c && (ty -= 0.5) >= h) return 0;
      }
      // the same in older saves, where every stretch between bridges is a job of its own
      if ((op.stopA && bestK === 0 && past < -c) || (op.stopB && bestK === pts.length - 2 && past > c)) return 0;
      if (soft) ty = even;                             // smoothing: towards the blurred ground
      const gap = ty - h, d = (op.round ? side : best) - half, R = op.round;
      let dh = gap;
      if (op.add) dh = op.add * (1 - smoothstep(half, reach, best));
      else if (op.back) dh = (h0 - h) * (1 - smoothstep(half, reach, best));
      else if (R) {
        if (d > 0) {
          const v = Math.abs(gap) - (d < R ? (bank * d * d) / (2 * R) : bank * (d - R / 2)), w = (bank * R) / 4;
          dh = Math.sign(gap) * Math.min(Math.abs(gap), v <= -w ? 0 : v >= w ? v : ((v + w) * (v + w)) / (4 * w)) * (1 - smoothstep(op.margin * 0.6, op.margin, d));
        }
        dh *= 1 - smoothstep(0, 14, Math.abs(past));
      } else if (d > 0 && op.bank) dh = Math.sign(gap) * Math.max(0, Math.abs(gap) - op.bank * d) * (1 - smoothstep(op.margin * 0.6, op.margin, d));
      else if (d > 0) dh = gap * (1 - smoothstep(half, reach, best));        // smoothing, and earthworks from older saves
      return Math.abs(dh) < 0.01 ? 0 : dh;
    };
    const ks = [], dhs = [], moved = new Map(), cells = new Set();          // cells: those it may change, also where it passes between the grid's points
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const list = near(i * c, j * c); if (!list.length) continue;
      const k = j * nx + i, dh = change(i * c, j * c, H[k], this.H0[k], soft && softAt(i, j), list);
      if (dh) { ks.push(k); dhs.push(dh); moved.set(k, H[k] + dh); }
      if (dh || off < half + c * 0.75) for (const a of [0, 1]) for (const b of [0, 1]) if (i >= a && j >= b && i - a < nx - 1 && j - b < nz - 1) cells.add(k - a - b * nx);
    }
    const fine = this.fineWork(cells, moved, near, change, soft && softAt, pts);
    let cut = 0, fill = 0, maxCut = 0, maxFill = 0;
    for (const dh of dhs) {
      if (dh < 0) { cut -= dh * c * c; maxCut = Math.max(maxCut, -dh); }
      else { fill += dh * c * c; maxFill = Math.max(maxFill, dh); }
    }
    return { ks, dhs, fine, cut, fill, maxCut, maxFill };
  },
  // The same earthwork between the grid's points, in these cells; moved: Map(point of the grid -> its new height).
  // Map(cell -> its finer heights from now on, or null where the grid will do again).
  fineWork(cells, moved, near, change, softAt, pts) {
    const { nx, nz, cell: c, H, H0 } = this, n = FINER, F = FINE_N, out = new Map(), now = (k) => (moved.has(k) ? moved.get(k) : H[k]);
    let longest = 1; for (let k = 1; k < pts.length; k++) longest = Math.max(longest, Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
    for (const k of cells) {
      const i = k % nx, j = (k / nx) | 0, four = (f) => across(f(k), f(k + 1), f(k + nx), f(k + nx + 1)), had = this.split[k] ? this.fine.get(k) : null;
      const old = had || four((q) => H[q]), h0 = four((q) => H0[q]), even = softAt && across(softAt(i, j), softAt(i + 1, j), softAt(i, j + 1), softAt(i + 1, j + 1)), to = four(now), g = to.slice();
      // only the segments nearest to the cell matter in it; past one that is too far away by some metres, so are those that these metres hold
      const x = (i + 0.5) * c, z = (j + 0.5) * c, far = []; let most = Infinity, next = 0;
      for (const q of near(x, z)) {
        if (q < next) continue;
        const d = segDist(x, z, pts[q].x, pts[q].z, pts[q + 1].x, pts[q + 1].z); most = Math.min(most, d + 1.5 * c);
        if (d <= most) far.push([q, d]); else next = q + (d - most) / longest;
      }
      const list = far.filter(([, d]) => d <= most).map(([q]) => q);
      const dig = (u, v) => { const m = v * F + u; g[m] = old[m] + change((i + u / n) * c, (j + v / n) * c, old[m], h0[m], even && even[m], list); return Math.abs(g[m] - to[m]); }, h = n / 2;
      if (!had && Math.max(dig(h, h), dig(h, 0), dig(0, h), dig(n, h), dig(h, n)) < FINE_TOL / 2) continue;
      let off = 0;
      for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) if (u % n || v % n) off = Math.max(off, dig(u, v));
      if (off >= FINE_TOL) out.set(k, g); else if (had) out.set(k, null);
    }
    // a side shared with a cell that stays as it is follows that one, so that no gap opens between them
    const at = [(m) => m, (m) => m * F, (m) => m * F + n, (m) => n * F + m], beside = [[-nx, 3], [-1, 2], [1, 1], [nx, 0]];
    const join = (g, e, other, o) => { for (let m = 1; m < n; m++) g[at[e](m)] = other ? other[at[o](m)] : g[at[e](0)] + ((g[at[e](n)] - g[at[e](0)]) * m) / n; };
    for (const [k, g] of [...out]) beside.forEach(([d, o], e) => {
      const q = k + d; if (q < 0 || q >= nx * nz || (out.has(q) && out.get(q))) return;
      const other = out.has(q) || !this.split[q] ? null : this.fine.get(q);
      if (g) join(g, e, other, o); else if (other) { const copy = other.slice(); join(copy, o, null); out.set(q, copy); }
    });
    return out;
  },

  // The ground over grid patch [i0..i1] x [j0..j1], blurred (two box passes of radius r cells each way,
  // close to a Gaussian): bumps and steps go, the overall slope stays.
  blurred(i0, i1, j0, j1, r) {
    const { nx, nz, H } = this, pad = 2 * r;
    const a0 = Math.max(0, i0 - pad), a1 = Math.min(nx - 1, i1 + pad), b0 = Math.max(0, j0 - pad), b1 = Math.min(nz - 1, j1 + pad);
    const w = a1 - a0 + 1, h = b1 - b0 + 1;
    let g = new Float64Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = H[(j + b0) * nx + i + a0];
    const pass = (src, dx, dy) => {
      const out = new Float64Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let sum = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const ii = i + dx * k, jj = j + dy * k;
          if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
          sum += src[jj * w + ii]; n++;
        }
        out[j * w + i] = sum / n;
      }
      return out;
    };
    for (let p = 0; p < 2; p++) g = pass(pass(g, 1, 0), 0, 1);
    const ow = i1 - i0 + 1, out = new Float64Array(ow * (j1 - j0 + 1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out[(j - j0) * ow + (i - i0)] = g[(j - b0) * w + (i - a0)];
    return out;
  },

  // Cut-and-fill along a graded piste. op.pts = centreline with target heights {x, z, y}.
  // Flat across the piste, blending back to natural ground over `margin`. Returns m³ moved.
  // refresh = false skips rebuilding the mesh (call refreshMesh once after a batch, e.g. loading a save)
  applyEarthwork(op, refresh = true) {
    if (this._plan) this.showEarth(null);
    this.version++;
    const reach = op.half + op.margin, H = this.H;
    // trees in the zone: remember their ground height so they can follow the new surface (or be removed)
    const trees = this.trees ? this.treesNear(op.pts, reach).map((i) => {
      const x = this.trees.pts[3 * i], z = this.trees.pts[3 * i + 1];
      return { i, x, z, y: this.height(x, z) };
    }) : [];
    const ew = this.computeEarthwork(op);
    for (let n = 0; n < ew.ks.length; n++) H[ew.ks[n]] += ew.dhs[n];
    for (const [k, g] of ew.fine) { if (g) this.fine.set(k, g); else this.fine.delete(k); this.split[k] = g ? 1 : 0; }
    const volume = ew.cut + ew.fill;
    if (this.trees) {
      const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), cut = [];
      for (const t of trees) {
        const ny = this.height(t.x, t.z);
        if (Math.abs(ny - t.y) > 1.5) { cut.push(t.i); continue; }       // dug out or buried
        this.trees.get(t.i, m); m.elements[13] = ny - 1; this.trees.set(t.i, m);
      }
      this.cutTrees(cut);
    }
    let i0 = Infinity, i1 = -1, j0 = Infinity, j1 = -1;
    for (const k of ew.ks) { const i = k % this.nx, j = (k - i) / this.nx; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    if (i1 >= 0) {
      const q = this.dirty; this.dirty = q ? { i0: Math.min(i0, q.i0), i1: Math.max(i1, q.i1), j0: Math.min(j0, q.j0), j1: Math.max(j1, q.j1) } : { i0, i1, j0, j1 };
      if (refresh) this.refreshMesh({ i0, i1, j0, j1 });
    }
    return volume;
  },

  // After the heights changed. `r` = the grid patch {i0, i1, j0, j1} that changed (all of it if omitted).
  refreshMesh(r = null) {
    this.maxY = 0;
    for (const h of this.H) if (h > this.maxY) this.maxY = h;
    this.S.set(this.H);
    if (!this.mesh) return;
    this.paint(r);
  },

  // Show the mountain as it would be after `changes` (Map: grid point -> metres), without the trees in `cut`;
  // null shows it as it is. Only on screen: H, and so everything that asks for heights, stays untouched.
  // fine: its finer cells (as from computeEarthwork). Returns the grid patch that looks different now.
  showEarth(changes, cut = [], fine = null) {
    const was = this._plan, { nx, H, S, cell: c, trees: T } = this;
    if (!changes && !was) return null;
    const r = { i0: Infinity, i1: -1, j0: Infinity, j1: -1 };
    const set = (k, y) => { const i = k % nx, j = (k / nx) | 0; S[k] = y; r.i0 = Math.min(r.i0, i); r.i1 = Math.max(r.i1, i); r.j0 = Math.min(r.j0, j); r.j1 = Math.max(r.j1, j); };
    if (was) { for (const k of was.changes.keys()) set(k, H[k]); for (const [i, m] of was.trees) T.set(i, m); }
    this._plan = null;
    if (changes) {
      const moved = new Map(), gone = new THREE.Matrix4().makeScale(0, 0, 0), to = this._plan = { changes, trees: moved, fine: fine || new Map() };
      if (!fine) for (const k of changes.keys()) for (const q of [k, k - 1, k - nx, k - nx - 1]) to.fine.set(q, null);
      for (const [k, dh] of changes) set(k, H[k] + dh);
      const hide = (i) => { if (!moved.has(i)) { const m = new THREE.Matrix4(); T.get(i, m); moved.set(i, m); } T.set(i, gone); };
      if (T) {
        for (const i of cut) hide(i);
        for (let bz = Math.floor((r.j0 * c) / T.B); bz <= Math.floor((r.j1 * c) / T.B); bz++) for (let bx = Math.floor((r.i0 * c) / T.B); bx <= Math.floor((r.i1 * c) / T.B); bx++) {
          for (const i of T.buckets.get(bz * T.bw + bx) || []) {
            if (!T.alive[i] || moved.has(i)) continue;
            const x = T.pts[3 * i], z = T.pts[3 * i + 1];
            if (!changes.has(Math.round(z / c) * nx + Math.round(x / c))) continue;
            const y = this.facet(x, z).y, dy = y - this.height(x, z);
            if (Math.abs(dy) > 1.5) { hide(i); continue; }                  // dug out or buried, as in applyEarthwork
            const m = new THREE.Matrix4(); T.get(i, m); moved.set(i, m); const n = m.clone(); n.elements[13] = y - 1; T.set(i, n);
          }
        }
      }
      to.trees = [...moved];
    }
    if (r.i1 < 0) return null;
    if (this.mesh) this.paint(r);
    return r;
  },

  // The ground on screen at (x, z): exactly on the mesh's triangles, with its normal. S = H: as it is, whatever is previewed.
  facet(x, z, S = this.S) {
    const { nx, nz, cell: c } = this, N = this.mesh.geometry.attributes.normal.array;
    const fx = Math.min(Math.max(x / c, 0), nx - 1.0001), fz = Math.min(Math.max(z / c, 0), nz - 1.0001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const a = j * nx + i, far = u + v > 1, p = far ? a + nx + 1 : a, q = far ? a + nx : a + 1, r = far ? a + 1 : a + nx, s = far ? 1 - u : u, t = far ? 1 - v : v;
    const g = this.finer(a, S);
    if (g) {
      const U = u * FINER, V = v * FINER, P = U | 0, Q = V | 0, su = U - P, sv = V - Q, over = su + sv > 1, I = i * FINER + P, J = j * FINER + Q, w = over ? [1 - su, 1 - sv] : [su, sv];
      const tri = over ? [[1, 1], [0, 1], [1, 0]] : [[0, 0], [1, 0], [0, 1]], y = tri.map(([e, f]) => g[(Q + f) * FINE_N + P + e]), M = tri.map(([e, f]) => this.finerNormal(I + e, J + f, S));
      const at = (A) => A[0] + w[0] * (A[1] - A[0]) + w[1] * (A[2] - A[0]);
      return { y: at(y), nx: at(M.map((m) => m[0])), ny: at(M.map((m) => m[1])), nz: at(M.map((m) => m[2])) };
    }
    const mix = (A, n, o) => A[n * p + o] + s * (A[n * q + o] - A[n * p + o]) + t * (A[n * r + o] - A[n * p + o]);
    return { y: mix(S, 1, 0), nx: mix(N, 3, 0), ny: mix(N, 3, 1), nz: mix(N, 3, 2) };
  },

  // Redraw a patch of the ground from the heights on screen (all of it without `r`).
  paint(r) {
    const { nx, nz, S } = this, geo = this.mesh.geometry, { position, normal } = geo.attributes;
    if (r) {
      // colours read neighbours up to 40 m away, normals one cell: grow the patch to cover both
      const g = Math.max(1, Math.round(40 / this.cell)) + 1;
      r = { i0: Math.max(0, r.i0 - g), i1: Math.min(nx - 1, r.i1 + g), j0: Math.max(0, r.j0 - g), j1: Math.min(nz - 1, r.j1 + g) };
    }
    const q = r || { i0: 0, i1: nx - 1, j0: 0, j1: nz - 1 };
    for (let j = q.j0; j <= q.j1; j++) for (let k = j * nx + q.i0; k <= j * nx + q.i1; k++) position.array[3 * k + 1] = S[k];
    this.patchNormals(q); this.bound(q);
    this.computeColors(r);
    this.paintColors(q);
    for (const a of [position, normal]) this.upload(a, q.j0, q.j1);
    this.paintFine(q);
  },
  paintColors(q) {
    const { nx } = this, color = this.mesh.geometry.attributes.color, from = this.slopeOn == null ? this.baseColors : this.slopeColors;
    for (let j = q.j0; j <= q.j1; j++) { const a = 3 * (j * nx + q.i0), b = 3 * (j * nx + q.i1 + 1); color.array.set(from.subarray(a, b), a); }
    this.upload(color, q.j0, q.j1);
  },
  // Send only the rows that changed to the graphics card. Rows still waiting for a frame go along (`drawn` clears them).
  upload(attr, j0, j1) {
    const w = attr.rows = attr.rows ? [Math.min(attr.rows[0], j0), Math.max(attr.rows[1], j1)] : [j0, j1];
    attr.updateRange.offset = w[0] * this.nx * 3; attr.updateRange.count = (w[1] - w[0] + 1) * this.nx * 3; attr.needsUpdate = true;
  },
  drawn() { for (const a of Object.values(this.mesh.geometry.attributes)) a.rows = null; },

  // Where a run of the chosen colour (slopeOn: 0 blue, 1 red, 2 black) can go without digging, tinted in that
  // colour; purple = too steep to groom at all.
  makeSlopeColors(base, out, r) {
    if (this.slopeOn == null) return;
    const { nx, nz, cell: c, S: H } = this;
    const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    const t = [[0.5, 0.74, 1.0], [1.0, 0.68, 0.64], [0.62, 0.62, 0.68]][this.slopeOn], max = [0.25, 0.4, 0.6][this.slopeOn], purple = [0.72, 0.58, 0.84];
    const d = Math.max(1, Math.round(40 / c));        // grade over 80 m, whatever the grid spacing
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) {
      const k = j * nx + i;
      const g = Math.hypot(at(i + d, j) - at(i - d, j), at(i, j + d) - at(i, j - d)) / (2 * d * c);
      const on = 0.5 * (1 - smoothstep(max * 0.92, max * 1.08, g)), off = 0.3 * smoothstep(0.86, 0.96, g);
      for (let q = 0; q < 3; q++) out[3 * k + q] = base[3 * k + q] * (1 - on - off) + t[q] * on + purple[q] * off;
    }
  },

  // Transparent overlay of height changes, on the ground on screen: orange = dug away, green = filled up. Drawn right
  // after the ground and the finished pistes, so a run being laid lies on top of it.
  // `changes` = Map(vertex index -> metres).
  earthOverlay(changes, lift = 0.4) {
    const { nx, cell: c, S } = this, pos = [], col = [];
    const cells = new Set();
    for (const k of changes.keys()) {
      const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        if (i + di >= 0 && j + dj >= 0 && i + di < nx - 1 && j + dj < this.nz - 1) cells.add((j + dj) * nx + i + di);
      }
    }
    const vert = (k) => point(changes.get(k) || 0, (k % nx) * c, S[k], ((k / nx) | 0) * c);
    const point = (dh, x, y, z) => {
      const a = Math.abs(dh);
      pos.push(x, y + lift, z);
      const t = Math.min(1, a / 8), alpha = 0.62 * smoothstep(0.2, 7, a);
      if (dh < 0) col.push(0.85, 0.47 - 0.12 * t, 0.17, alpha); else col.push(0.16, 0.62 - 0.1 * t, 0.56, alpha);
    };
    for (const k of cells) {
      const a = k, b = k + 1, d = k + nx, e = d + 1, g = this.finer(k);
      if (!g) { for (const v of [a, d, b, b, d, e]) vert(v); continue; }
      const dh = across(...[a, b, d, e].map((v) => changes.get(v) || 0)), F = FINE_N;
      for (let v = 0; v < FINER; v++) for (let u = 0; u < FINER; u++) {
        const m = v * F + u; for (const q of [m, m + F, m + 1, m + 1, m + F, m + F + 1]) point(dh[q], ((k % nx) + (q % F) / FINER) * c, g[q], (((k / nx) | 0) + ((q / F) | 0) / FINER) * c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, ...INKED, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6,
    }));
    mesh.renderOrder = -1.5;
    return mesh;
  },

  // every change made to the mountain so far
  earthworksSoFar() {
    const m = new Map();
    for (let k = 0; k < this.H.length; k++) { const d = this.H[k] - this.H0[k]; if (Math.abs(d) > 0.05) m.set(k, d); }
    return m;
  },

  showContours(on) { if (this.contours) this.contours.value = on ? 1 : 0; },
  showRelief(on) { if (this.relief) this.relief.value = on ? 1 : 0; },

  showSlopeMap(on) {                                  // null, or the colour of run (0-2) to show good ground for
    if (!this.mesh || this.slopeOn === on) return;
    this.slopeOn = on;
    const all = { i0: 0, i1: this.nx - 1, j0: 0, j1: this.nz - 1 };
    this.makeSlopeColors(this.baseColors, this.slopeColors, all); this.paintColors(all); this.paintFine(all);
  },

  // Earth-coloured walls around the map so it reads like a diorama block.
  buildSkirt() {
    const { nx, nz, cell: c, H } = this, bottom = -160;
    const pos = [];
    const edge = (pts) => {
      for (let k = 0; k < pts.length - 1; k++) {
        const [x0, z0, y0] = pts[k], [x1, z1, y1] = pts[k + 1];
        pos.push(x0, y0, z0, x0, bottom, z0, x1, y1, z1, x1, y1, z1, x0, bottom, z0, x1, bottom, z1);
      }
    };
    const row = (j) => Array.from({ length: nx }, (_, i) => [i * c, j * c, H[j * nx + i]]);
    const colm = (i) => Array.from({ length: nz }, (_, j) => [i * c, j * c, H[j * nx + i]]);
    edge(row(0)); edge(row(nz - 1)); edge(colm(0)); edge(colm(nx - 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x6d5f52, side: THREE.DoubleSide }));
  },

  // The ground trees are laid out on: the untouched mountain on the coarser grid the maps were first
  // baked at (every other sample of the fine grid lands exactly on it). Saves store felled trees by index,
  // and the layout's random sequence depends on the ground, so this keeps older saves' forests intact.
  treeGround() {
    const map = this.map, s = Math.max(1, Math.round((map.treeCell || this.cell) / this.cell)), c = this.cell * s;
    const nx = Math.floor((this.nx - 1) / s) + 1, nz = Math.floor((this.nz - 1) / s) + 1;
    const base = map.treeBase != null ? map.treeBase : map.minH, off = Math.round((map.minH - base) / map.scale);
    const H = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      H[j * nx + i] = (Math.round(this.H0[j * s * this.nx + i * s] / map.scale) + off) * map.scale;
    }
    const height = (x, z) => {
      const fx = Math.min(Math.max(x / c, 0), nx - 1.0001);
      const fz = Math.min(Math.max(z / c, 0), nz - 1.0001);
      const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * nx + i;
      return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) +
             (H[k + nx] * (1 - tx) + H[k + nx + 1] * tx) * tz;
    };
    const slope = (x, z) => Math.hypot((height(x + c, z) - height(x - c, z)) / (2 * c), (height(x, z + c) - height(x, z - c)) / (2 * c));
    return { height, slope, elev: (y) => y + base, W: (nx - 1) * c, D: (nz - 1) * c };
  },

  buildTrees() {
    const rnd = mulberry32(1234), step = 30, pts = [], g = this.treeGround();
    const grow = (rnd, from, share) => {
      for (let z = from; z < g.D; z += step) {
        for (let x = from; x < g.W; x += step) {
          const px = x + (rnd() - 0.5) * step * 0.9, pz = z + (rnd() - 0.5) * step * 0.9;
          const e = g.elev(g.height(px, pz));
          const tl = this.map.treeline || 1550;
          let p = e < tl - 300 ? 0.92 : e < tl + 70 ? 0.92 * (tl + 70 - e) / 370 : 0;
          if (g.slope(px, pz) > 0.85) p *= 0.15;
          p *= 0.55 + 0.6 * (0.5 + 0.5 * Math.sin(px * 0.0031 + 1.3) * Math.cos(pz * 0.0027 - 0.4));
          if (rnd() < p * share) pts.push(px, pz, 0.7 + rnd() * 0.7);
        }
      }
    };
    grow(rnd, step / 2, 1);
    // A second layer between those, listed after them so that the trees felled in a save (by index) stay the right ones.
    // Only the first layer counts for wind and avalanches, which are as they were.
    const first = pts.length / 3;
    grow(mulberry32(4321), step, 0.8);
    Snow.dry(pts);
    const count = pts.length / 3;
    // Spruces, in tiles of 500 m: only the tiles in view are drawn, the near ones with fuller branches.
    const shapes = mulberry32(77), full = [Looks.spruce(12, 16, shapes), Looks.spruce(13, 14, shapes)], far = Looks.spruce(5, 8, shapes), mat = Looks.treeMat();
    const TILE = 500, tiles = new Map(), slot = new Int32Array(count), tileOf = new Array(count), mesh = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const key = Math.floor(pts[3 * i] / TILE) + ',' + Math.floor(pts[3 * i + 1] / TILE);
      if (!tiles.has(key)) tiles.set(key, { n: 0, x: (Math.floor(pts[3 * i] / TILE) + 0.5) * TILE, z: (Math.floor(pts[3 * i + 1] / TILE) + 0.5) * TILE });
      tileOf[i] = tiles.get(key); slot[i] = tileOf[i].n++;
    }
    for (const t of tiles.values()) {
      t.y = this.height(t.x, t.z);
      const ball = new THREE.Sphere(new THREE.Vector3(t.x, t.y, t.z), TILE * 1.1);
      const own = (g) => { const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.boundingSphere = ball; return c; };   // shared shape, its own bounds
      t.far = own(far); t.near = own(full[(tiles.size + t.n) % 2]);
      t.mesh = new THREE.InstancedMesh(t.far, mat, t.n); t.mesh.castShadow = true; mesh.add(t.mesh);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    const colA = new THREE.Color(0x1d3324), colB = new THREE.Color(0x35503a), tmp = new THREE.Color(), turn = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = pts[3 * i], z = pts[3 * i + 1], k = pts[3 * i + 2];
      m.compose(v.set(x, this.height(x, z) - 1, z), q, s.set(k, k * (0.9 + 0.3 * rnd()), k));
      tileOf[i].mesh.setMatrixAt(slot[i], m.multiply(turn.makeRotationY(i * 2.4)));
      tileOf[i].mesh.setColorAt(slot[i], tmp.copy(colA).lerp(colB, rnd()));
    }
    const B = 100, bw = Math.ceil(this.W / B) + 1, buckets = new Map();
    for (let i = 0; i < count; i++) {
      const key = Math.floor(pts[3 * i + 1] / B) * bw + Math.floor(pts[3 * i] / B);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(i);
    }
    this.trees = { mesh, pts, first, alive: new Uint8Array(count).fill(1), total: count, left: count, B, bw, buckets, tiles: [...tiles.values()],
      get: (i, m) => tileOf[i].mesh.getMatrixAt(slot[i], m), set: (i, m) => { tileOf[i].mesh.setMatrixAt(slot[i], m); tileOf[i].mesh.instanceMatrix.needsUpdate = true; } };
    return mesh;
  },

  // full branches on the trees near the camera
  treeDetail(cam) {
    if (this.trees) for (const t of this.trees.tiles) {
      const near = Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z) < 550;
      if (near !== t.isNear) { t.isNear = near; t.mesh.geometry = near ? t.near : t.far; }
    }
  },

  // indices of standing trees within `radius` of a polyline (a single point works too)
  treesNear(line, radius) {
    const t = this.trees, found = new Set();
    if (!t) return [];
    const { B, bw, buckets, pts, alive } = t, step = Math.min(8, radius / 2), r2 = radius * radius;
    const probe = (x, z) => {
      for (let bz = Math.floor((z - radius) / B); bz <= Math.floor((z + radius) / B); bz++) {
        for (let bx = Math.floor((x - radius) / B); bx <= Math.floor((x + radius) / B); bx++) {
          const list = buckets.get(bz * bw + bx);
          if (list) for (const i of list) {
            if (!alive[i]) continue;
            const dx = pts[3 * i] - x, dz = pts[3 * i + 1] - z;
            if (dx * dx + dz * dz < r2) found.add(i);
          }
        }
      }
    };
    probe(line[0].x, line[0].z);
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step);
      for (let j = 1; j <= n; j++) probe(a.x + ((b.x - a.x) * j) / n, a.z + ((b.z - a.z) * j) / n);
    }
    return [...found];
  },

  cutTrees(indices) {
    const t = this.trees;
    if (!t || !indices.length) return 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    for (const i of indices) if (t.alive[i]) { t.alive[i] = 0; t.set(i, zero); n++; }
    t.left -= n;
    return n;
  },

  // 1 bit per tree, base64 — trees are generated from a fixed seed, so this restores them exactly
  treeMask() {
    const a = this.trees.alive, bytes = new Uint8Array(Math.ceil(a.length / 8));
    for (let i = 0; i < a.length; i++) if (!a[i]) bytes[i >> 3] |= 1 << (i & 7);
    let s = ''; for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  },
  applyTreeMask(mask) {
    const bin = atob(mask), cut = [];
    for (let i = 0; i < this.trees.alive.length; i++) if (bin.charCodeAt(i >> 3) & (1 << (i & 7))) cut.push(i);
    this.cutTrees(cut);
  },

  clearTrees(line, radius) { return this.cutTrees(this.treesNear(line, radius)); },
};

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
