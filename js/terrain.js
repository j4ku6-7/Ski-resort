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

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const Terrain = {
  load(map) {
    this.map = map;
    this.nx = map.w; this.nz = map.h; this.cell = map.cell;
    const bin = atob(map.heights), n = this.nx * this.nz;
    const H = new Float32Array(n);
    let max = 0;
    for (let i = 0; i < n; i++) {
      H[i] = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) * map.scale;
      if (H[i] > max) max = H[i];
    }
    this.H = H; this.maxY = max;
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
    this.slopeOn = false;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Drawn in the fragment shader so they stay crisp at any distance:
    // - height lines every 10 m (5 m close up), stronger every 50 m, bold every 250 m; each set fades in
    //   only once its lines are far enough apart on screen
    // - relief: a fixed hillshade (light from the north-west, whatever the camera does), a cool tint on
    //   shady slopes and a fine snow grain, so the shape of the ground reads even on plain white snow
    this.contours = { value: 0 };
    this.relief = { value: 1 };
    const base = { value: this.map.minH };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uContours = this.contours;
      sh.uniforms.uRelief = this.relief;
      sh.uniforms.uBase = base;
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
    gl_FragColor.rgb *= 0.80 + 0.24 * hs + grain * (0.6 + steep);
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
    };
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.receiveShadow = true;
    return this.mesh;
  },

  // Terrain colours (snow, forest, rock, ice) and the slope-map tint. `r` = {i0, i1, j0, j1} limits the
  // work to the vertices in that patch of the grid (after an earthwork); without it, the whole map.
  computeColors(r = null) {
    const { nx, nz, cell: c, H } = this, n = nx * nz * 3;
    if (!r || !this.baseColors) { r = { i0: 0, i1: nx - 1, j0: 0, j1: nz - 1 }; this.baseColors = new Float32Array(n); this.slopeColors = new Float32Array(n); }
    const col = this.baseColors;
    const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    const tl = this.map.treeline || 1550, gl = this.map.glacier;
    for (let j = r.j0; j <= r.j1; j++) {
      for (let i = r.i0; i <= r.i1; i++) {
        const k = j * nx + i, y = H[k];
        const g = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * c);
        const e = this.elev(y);
        const noise = (Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 * 0.05;
        const rock = smoothstep(0.72, 1.05, g);
        const forest = 1 - smoothstep(tl - 250, tl + 100, e);
        // glaciers: flatter ground above the glacier line gets a cold blue-white tint
        const ice = gl ? smoothstep(gl - 80, gl + 120, e) * (1 - smoothstep(0.45, 0.75, g)) : 0;
        let rr = 0.95 - forest * 0.07, gr = 0.965 - forest * 0.05, b = 1.0 - forest * 0.04;
        rr = rr * (1 - rock) + (0.42 + noise) * rock;
        gr = gr * (1 - rock) + (0.41 + noise) * rock;
        b = b * (1 - rock) + (0.43 + noise) * rock;
        col[3 * k] = rr * (1 - ice) + 0.80 * ice; col[3 * k + 1] = gr * (1 - ice) + 0.90 * ice; col[3 * k + 2] = b * (1 - ice) + 0.98 * ice;
      }
    }
    this.makeSlopeColors(col, this.slopeColors, r);
  },

  // Vertex normals of the grid mesh in a patch: the area-weighted sum of the faces around each vertex,
  // as three.js computes them for the whole mesh, so a patch blends in seamlessly.
  patchNormals(r) {
    const { nx, nz, H, cell: c } = this, N = this.mesh.geometry.attributes.normal.array;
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
      const k = 3 * (j * nx + i), l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1;
      N[k] /= l; N[k + 1] /= l; N[k + 2] /= l;
    }
  },

  // Cut-and-fill along a graded piste. op.pts = centreline with target heights {x, z, y}.
  // Flat across the piste. Beyond it the bank rises or falls at slope `bank` until it meets the natural
  // ground, at most `margin` away; without `bank`, it blends back to natural ground over `margin`.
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
    const ks = [], dhs = [];
    const soft = op.smooth ? this.blurred(i0, i1, j0, j1, Math.max(1, Math.round(op.smooth / c))) : null;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = i * c, z = j * c, cbx = Math.floor(x / B), cbz = Math.floor(z / B);
        let best = Infinity, ty = 0, bestK = -1, past = 0;
        for (let bx = cbx - 1; bx <= cbx + 1; bx++) for (let bz = cbz - 1; bz <= cbz + 1; bz++) {
          const list = buckets.get(key(bx, bz));
          if (list) for (const k of list) {
            const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
            const raw = l2 ? ((x - a.x) * dx + (z - a.z) * dz) / l2 : 0, t = Math.max(0, Math.min(1, raw));
            const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
            if (d < best || (d === best && k < bestK)) { best = d; bestK = k; ty = a.y + (b.y - a.y) * t; past = (raw - t) * Math.sqrt(l2); }
          }
        }
        if (best > reach) continue;
        // a bridge starts here (stopA / stopB): nothing is dug or filled beyond the abutment
        if ((op.stopA && bestK === 0 && past < -c) || (op.stopB && bestK === pts.length - 2 && past > c)) continue;
        if (soft) ty = soft[(j - j0) * (i1 - i0 + 1) + (i - i0)];      // smoothing: towards the blurred ground
        const k = j * nx + i, gap = ty - H[k], d = best - half;
        let dh = gap;
        if (d > 0 && op.bank) dh = Math.sign(gap) * Math.max(0, Math.abs(gap) - op.bank * d) * (1 - smoothstep(op.margin * 0.6, op.margin, d));
        else if (d > 0) dh = gap * (1 - smoothstep(half, reach, best));      // smoothing, and earthworks from older saves
        if (Math.abs(dh) < 0.01) continue;
        ks.push(k); dhs.push(dh);
      }
    }
    let cut = 0, fill = 0, maxCut = 0, maxFill = 0;
    for (const dh of dhs) {
      if (dh < 0) { cut -= dh * c * c; maxCut = Math.max(maxCut, -dh); }
      else { fill += dh * c * c; maxFill = Math.max(maxFill, dh); }
    }
    return { ks, dhs, cut, fill, maxCut, maxFill };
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
    const reach = op.half + op.margin, H = this.H;
    // trees in the zone: remember their ground height so they can follow the new surface (or be removed)
    const trees = this.trees ? this.treesNear(op.pts, reach).map((i) => {
      const x = this.trees.pts[3 * i], z = this.trees.pts[3 * i + 1];
      return { i, x, z, y: this.height(x, z) };
    }) : [];
    const ew = this.computeEarthwork(op);
    for (let n = 0; n < ew.ks.length; n++) H[ew.ks[n]] += ew.dhs[n];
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
    if (refresh) {
      let i0 = Infinity, i1 = -1, j0 = Infinity, j1 = -1;
      for (const k of ew.ks) { const i = k % this.nx, j = (k - i) / this.nx; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      if (i1 >= 0) this.refreshMesh({ i0, i1, j0, j1 });
    }
    return volume;
  },

  // After the heights changed. `r` = the grid patch {i0, i1, j0, j1} that changed (all of it if omitted).
  refreshMesh(r = null) {
    this.maxY = 0;
    for (const h of this.H) if (h > this.maxY) this.maxY = h;
    if (!this.mesh) return;
    const pos = this.mesh.geometry.attributes.position;
    for (let k = 0; k < this.H.length; k++) pos.array[3 * k + 1] = this.H[k];
    pos.needsUpdate = true;
    if (r) {
      // colours read neighbours up to 40 m away, normals one cell: grow the patch to cover both
      const g = Math.max(1, Math.round(40 / this.cell)) + 1, { nx, nz } = this;
      r = { i0: Math.max(0, r.i0 - g), i1: Math.min(nx - 1, r.i1 + g), j0: Math.max(0, r.j0 - g), j1: Math.min(nz - 1, r.j1 + g) };
      this.patchNormals(r);
      this.mesh.geometry.attributes.normal.needsUpdate = true;
    } else this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
    this.computeColors(r);
    const attr = this.mesh.geometry.attributes.color;
    attr.array.set(this.slopeOn ? this.slopeColors : this.baseColors);
    attr.needsUpdate = true;
  },

  // Piste-grade overlay: blue <= 25 %, red <= 40 %, black <= 90 %, purple = too steep.
  makeSlopeColors(base, out, r) {
    const { nx, nz, cell: c, H } = this;
    const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    const tint = [[0.55, 0.72, 1.0], [1.0, 0.62, 0.6], [0.38, 0.38, 0.42], [0.62, 0.35, 0.75]];
    const d = Math.max(1, Math.round(40 / c));        // grade over 80 m, whatever the grid spacing
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) {
      const k = j * nx + i;
      const g = Math.hypot(at(i + d, j) - at(i - d, j), at(i, j + d) - at(i, j - d)) / (2 * d * c);
      const t = tint[g <= 0.25 ? 0 : g <= 0.4 ? 1 : g <= 0.9 ? 2 : 3];
      for (let q = 0; q < 3; q++) out[3 * k + q] = base[3 * k + q] * 0.35 + t[q] * 0.65;
    }
  },

  // Transparent overlay of height changes: red = dug away, blue = filled up. Drawn on whichever
  // surface is higher so it is never hidden. `changes` = Map(vertex index -> metres).
  earthOverlay(changes, lift = 1.2) {
    const { nx, cell: c, H } = this, pos = [], col = [];
    const cells = new Set();
    for (const k of changes.keys()) {
      const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        if (i + di >= 0 && j + dj >= 0 && i + di < nx - 1 && j + dj < this.nz - 1) cells.add((j + dj) * nx + i + di);
      }
    }
    const vert = (k) => {
      const dh = changes.get(k) || 0, i = k % nx, j = (k / nx) | 0, a = Math.abs(dh);
      pos.push(i * c, Math.max(H[k], H[k] + dh) + lift, j * c);
      const t = Math.min(1, a / 8), alpha = a < 0.15 ? 0 : 0.25 + 0.55 * t;
      if (dh < 0) col.push(0.95, 0.35 - 0.2 * t, 0.25 - 0.15 * t, alpha);
      else col.push(0.25 - 0.15 * t, 0.55 - 0.2 * t, 1.0, alpha);
    };
    for (const k of cells) {
      const a = k, b = k + 1, d = k + nx, e = d + 1;
      for (const v of [a, d, b, b, d, e]) vert(v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    }));
    mesh.renderOrder = 8;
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

  showSlopeMap(on) {
    if (!this.mesh || this.slopeOn === on) return;
    this.slopeOn = on;
    const attr = this.mesh.geometry.attributes.color;
    attr.array.set(on ? this.slopeColors : this.baseColors);
    attr.needsUpdate = true;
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
    for (let z = step / 2; z < g.D; z += step) {
      for (let x = step / 2; x < g.W; x += step) {
        const px = x + (rnd() - 0.5) * step * 0.9, pz = z + (rnd() - 0.5) * step * 0.9;
        const e = g.elev(g.height(px, pz));
        const tl = this.map.treeline || 1550;
        let p = e < tl - 300 ? 0.92 : e < tl + 70 ? 0.92 * (tl + 70 - e) / 370 : 0;
        if (g.slope(px, pz) > 0.85) p *= 0.15;
        p *= 0.55 + 0.6 * (0.5 + 0.5 * Math.sin(px * 0.0031 + 1.3) * Math.cos(pz * 0.0027 - 0.4));
        if (rnd() < p) pts.push(px, pz, 0.7 + rnd() * 0.7);
      }
    }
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
    this.trees = { mesh, pts, alive: new Uint8Array(count).fill(1), total: count, left: count, B, bw, buckets, tiles: [...tiles.values()],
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
