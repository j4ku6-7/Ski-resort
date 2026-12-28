'use strict';
// How things look: materials (reflecting the sky, with procedural boards, masonry, plaster, snow on top of
// flat parts), skier figures, spruces and buildings. Models are drawn in metres.

// Collects coloured geometry into one mesh; every piece has a colour and a finish [roughness, metalness].
// White parts take the instance's own colour; Tint.PANTS picks one of a few trouser colours per person.
const FINISH = { paint: [0.32, 0.05], cloth: [0.9, 0], metal: [0.38, 0.85], dark: [0.55, 0.3], glass: [0.08, 0.85], rubber: [0.85, 0], skin: [0.7, 0], galv: [0.5, 0.65] };
// The same part for far away, in as few triangles as its shape allows: smaller than d it is left out (null), bars and
// tubes get three sides, round bodies flat faces d big.
function coarse(g, d) {
  const P = g.attributes.position, q = g.parameters || {}, out = [], at = (i) => [P.getX(i), P.getY(i), P.getZ(i)];
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
  if (Math.max(s.x, s.y, s.z) < d) return null;
  if ((g.index ? g.index.count : P.count) <= 36) return g;
  const rows = g.type === 'TubeGeometry' ? q.tubularSegments : g.type === 'CylinderGeometry' && Math.max(q.radiusTop, q.radiusBottom) < 0.25 ? q.heightSegments : 0;
  if (rows) {
    const n = Math.ceil(rows / 5), J = (j) => Math.round((j * rows) / n) * (q.radialSegments + 1), I = (i) => Math.round((i * q.radialSegments) / 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) {
      const [a, b, c, e] = [J(j) + I(i), J(j + 1) + I(i), J(j + 1) + I(i + 1), J(j) + I(i + 1)].map(at);
      out.push(a, b, e, b, c, e);
    }
  } else {
    // corners closer together than d become one, in the middle between them
    const cells = new Map(), seen = new Set(), n = g.index ? g.index.count : P.count;
    const cell = Array.from({ length: P.count }, (_, i) => {
      const v = at(i), k = v.map((x) => Math.round(x / d)).join(), c = cells.get(k) || { k, n: 0, v: [0, 0, 0] };
      cells.set(k, c); c.n++; v.forEach((x, j) => { c.v[j] += (x - c.v[j]) / c.n; });
      return c;
    });
    for (let i = 0; i < n; i += 3) {
      const t = [0, 1, 2].map((j) => cell[g.index ? g.index.getX(i + j) : i + j]), k = t.map((c) => c.k).sort().join(' ');
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2] || seen.has(k)) continue;
      seen.add(k); out.push(...t.map((c) => c.v));
    }
  }
  if (!out.length) return null;
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.length * 2), 2)); r.computeVertexNormals();
  return r;
}

class Tint {
  constructor(far = 0) { this.parts = []; this.far = far; }                 // far: see coarse()
  add(geo, color, finish = 'paint', x = 0, y = 0, z = 0) {
    if (x || y || z) geo.translate(x, y, z);
    if (this.far && !(geo = coarse(geo, this.far))) return this;
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color), f = FINISH[finish];
    const col = new Float32Array(n * 3), fin = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; fin[2 * i] = f[0]; fin[2 * i + 1] = f[1]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('fin', new THREE.BufferAttribute(fin, 2));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, x, y, z, c, f) { return this.add(new THREE.BoxGeometry(w, h, d), c, f, x, y, z); }
  // a round limb or bar from p to q, r0 thick at p and r1 at q
  limb(p, q, r0, r1, c, f, seg = 5) {
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, f === 'cloth');
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g, c, f, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
  }
  ball(r, x, y, z, c, f, sx = 1, sy = 1, sz = 1, seg = 8) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(3, seg - 3)).scale(sx, sy, sz), c, f, x, y, z); }
  done(scale = 1) { const g = THREE.BufferGeometryUtils.mergeBufferGeometries(this.parts); g.scale(scale, scale, scale); return g; }
}
Tint.PANTS = 0xff00ff;

const Looks = {
  // ---------- light ----------
  // Colours up to 0.7 stay as they are; brighter ones (sunlit snow, white walls) roll off softly instead of clipping.
  exposure(renderer) {
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
      'vec3 CustomToneMapping( vec3 color ) { vec3 x = max( color - 0.7, 0.0 ); return min( color, 0.7 ) + 0.3 * x / ( x + 0.2 ); }');
    renderer.toneMapping = THREE.CustomToneMapping;
  },
  // What shiny things reflect: a clear winter sky over snow, with a dark band of mountains between.
  environment(renderer, light = 1) {
    const s = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP;
void main() {
  vec3 d = normalize(vP); float a = atan(d.z, d.x);
  float ridge = 0.10 + 0.05 * sin(a * 3.0 + 1.0) + 0.03 * sin(a * 7.0) + 0.02 * sin(a * 17.0);
  vec3 c = mix(vec3(0.62, 0.72, 0.84), vec3(0.20, 0.38, 0.66), smoothstep(0.1, 0.9, d.y));
  c = mix(vec3(0.30, 0.34, 0.40), c, smoothstep(ridge - 0.02, ridge + 0.02, d.y));
  c = mix(vec3(0.62, 0.66, 0.72), c, smoothstep(-0.03, 0.03, d.y));
  c += vec3(6.0, 5.4, 4.6) * smoothstep(0.985, 0.998, dot(d, normalize(vec3(0.5, 0.55, 0.5))));
  gl_FragColor = vec4(c * vec3(${light.toFixed(3)}, ${light.toFixed(3)}, ${Math.sqrt(light * Math.min(1, light + 0.1)).toFixed(3)}), 1.0);
}` }));
    s.add(sky);
    const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.01).texture;
    pm.dispose(); sky.geometry.dispose(); sky.material.dispose();
    return t;
  },

  // Shadows only round where the camera looks: the closer it is, the smaller and sharper the area.
  followShadow(sun, at, dist) {
    const near = dist < 1400;
    sun.castShadow = near && !this.slow;
    if (!sun.castShadow) return;
    const R = clamp(dist * 0.9, 60, 1000), cam = sun.shadow.camera, dir = this._dir || (this._dir = new THREE.Vector3());
    dir.copy(sun.position).sub(sun.target.position).normalize();
    // moved in whole steps, so the edges of the shadows don't shimmer while the camera glides
    const step = R / 16, tx = Math.round(at.x / step) * step, ty = Math.round(at.y / step) * step, tz = Math.round(at.z / step) * step;
    sun.target.position.set(tx, ty, tz); sun.target.updateMatrixWorld();
    sun.position.set(tx, ty, tz).addScaledVector(dir, 2500);
    if (this._R !== R) { this._R = R; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 200; cam.far = 5000; cam.updateProjectionMatrix(); sun.shadow.normalBias = R / 700; }
  },
  // on a computer or phone that can't keep up: drops the shadows for good, and then draws fewer pixels
  watchSpeed(dt, on, renderer) {
    if ((!on && !this.slow) || this.keepShadows) return;
    this._ft = (this._ft == null ? 0.02 : this._ft) * 0.98 + dt * 0.02;
    if (this._ft <= 0.045) return;
    if (!this.slow) this.slow = true; else if (renderer.getPixelRatio() > 1) renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.5));
    this._ft = 0.02;                                               // (see how it does now)
  },

  // ---------- materials ----------
  // kind: plain | wood | log | shingle | stone | plaster | concrete | galv | ribbed | solar; snow: how much of it lies on parts that face up
  surf(color, kind = 'plain', o = {}) {
    const { snow = 0, rough, metal = 0, env = 0.5, ...rest } = o;
    const R = rough != null ? rough : { galv: 0.5, ribbed: 0.5, plain: 0.6 }[kind] || 0.9;
    const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: R, metalness: metal, envMapIntensity: env }, rest));
    m.userData.shared = true;
    const K = ['plain', 'wood', 'log', 'shingle', 'stone', 'plaster', 'concrete', 'galv', 'ribbed', 'solar'].indexOf(kind);
    if (!K && !snow) return m;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vSP;\nvarying vec3 vSN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSP = position; vSN = normal;');
      sh.fragmentShader = `#define KIND ${K}\n#define SNOW ${snow.toFixed(2)}\n` + this.PATTERN + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  float sSnow = surface(diffuseColor.rgb);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.85, sSnow);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - sSnow);');
    };
    m.customProgramCacheKey = () => `surf${K}/${snow}`;
    return m;
  },
  PATTERN: `varying vec3 vSP;
varying vec3 vSN;
float sH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sH(i), sH(i + vec2(1.0, 0.0)), u.x), mix(sH(i + vec2(0.0, 1.0)), sH(i + vec2(1.0, 1.0)), u.x), u.y);
}
// colours the surface; returns how much snow lies here (0..1)
float surface(inout vec3 c) {
  vec3 n = normalize(vSN);
  float flatness = abs(n.y);
  vec3 h = flatness > 0.99 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x));
  vec2 p = vec2(dot(vSP, h), flatness > 0.99 ? vSP.z : vSP.y / max(0.15, sqrt(1.0 - n.y * n.y)));   // metres along and up the surface
  float px = max(fwidth(p.x), fwidth(p.y)), k = 1.0;                      // the pattern fades out before it gets finer than a pixel
#if KIND == 1
  float r = floor(p.y / 0.42), f = fract(p.y / 0.42); k = clamp(1.4 - px / 0.25, 0.0, 1.0);
  c *= mix(1.0, (0.80 + 0.34 * sH(vec2(r, 3.0))) * (0.86 + 0.28 * sNoise(vec2(p.x * 0.7, p.y * 16.0 + r * 7.0))) * (1.0 - 0.55 * smoothstep(0.90, 0.97, f)), k);
  c *= 0.90 + 0.2 * sNoise(p * 0.23);
#elif KIND == 2
  float r = floor(p.y / 0.75), f = fract(p.y / 0.75) * 2.0 - 1.0; k = clamp(1.4 - px / 0.4, 0.0, 1.0);
  c *= mix(0.86, (0.50 + 0.62 * sqrt(max(0.0, 1.0 - f * f))) * (0.88 + 0.24 * sH(vec2(r, 5.0))) * (0.9 + 0.2 * sNoise(vec2(p.x * 0.6, p.y * 9.0))), k);
#elif KIND == 3
  float r = floor(p.y / 0.6), f = fract(p.y / 0.6), u = p.x / 0.5 + 0.5 * mod(r, 2.0); k = clamp(1.4 - px / 0.3, 0.0, 1.0);
  c *= mix(0.92, (0.72 + 0.45 * sH(vec2(floor(u), r))) * (0.6 + 0.4 * smoothstep(0.0, 0.3, f)) * (0.75 + 0.25 * smoothstep(0.0, 0.12, abs(fract(u) - 0.5) * 2.0 < 0.9 ? 1.0 : 0.0)), k);
#elif KIND == 4
  float r = floor(p.y / 0.7 + 0.25 * sNoise(vec2(p.x * 0.8, 1.0))), u = p.x / (0.9 + 0.7 * sH(vec2(r, 9.0))) + 0.37 * r;
  float fy = fract(p.y / 0.7 + 0.25 * sNoise(vec2(p.x * 0.8, 1.0))), fx = fract(u);
  float joint = min(smoothstep(0.0, 0.10, min(fy, 1.0 - fy)), smoothstep(0.0, 0.07, min(fx, 1.0 - fx))); k = clamp(1.4 - px / 0.35, 0.0, 1.0);
  c *= mix(0.9, mix(0.55, 0.78 + 0.42 * sH(vec2(floor(u), r)), joint) * (0.85 + 0.3 * sNoise(p * 5.0)), k);
#elif KIND == 5
  c *= 0.93 + 0.08 * sNoise(p * 0.5) + 0.06 * sNoise(p * 6.0) * clamp(1.5 - px * 4.0, 0.0, 1.0);
#elif KIND == 6
  k = clamp(1.4 - px / 0.3, 0.0, 1.0);
  c *= (0.80 + 0.22 * sNoise(p * 0.35) + 0.12 * sNoise(vec2(p.x * 2.5, p.y * 0.3))) * (1.0 - 0.22 * k * (1.0 - smoothstep(0.0, 0.05, abs(fract(p.y / 2.4) - 0.5)))) * (0.95 + 0.1 * k * sNoise(p * 8.0));
#elif KIND == 7
  c *= 0.88 + 0.14 * sNoise(p * 0.6) + 0.12 * sNoise(p * 3.5) * clamp(1.5 - px * 2.0, 0.0, 1.0);
#elif KIND == 8
  float f = fract(p.x / 0.5); k = clamp(1.4 - px / 0.2, 0.0, 1.0);
  c *= mix(0.94, 0.74 + 0.36 * smoothstep(0.0, 0.25, abs(f - 0.5)), k);
#elif KIND == 9
  vec2 q = p / vec2(2.6, 4.3), e = (0.5 - abs(fract(q) - 0.5)) * vec2(2.6, 4.3), l = (0.5 - abs(fract(p / 0.43) - 0.5)) * 0.43; k = clamp(1.4 - px / 0.4, 0.0, 1.0);
  c *= 0.85 + 0.3 * sH(floor(q)) + 0.5 * clamp(1.3 - px / 0.05, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.03, min(l.x, l.y)));
  c = mix(c, vec3(0.45, 0.48, 0.52), k * 0.8 * (1.0 - smoothstep(0.03, 0.09, min(e.x, e.y))));
#endif
  float s = 0.0;
  if (SNOW > 0.0) {
    float drift = 0.6 * sNoise(vSP.xz * 0.3) + 0.33 * sNoise(vSP.xz * 1.1) + 0.07 * sNoise(vSP.xz * 4.0);
    s = smoothstep(0.42, 0.72, n.y) * smoothstep(1.0 - SNOW - 0.12, 1.0 - SNOW + 0.12, 1.0 - drift * 0.9 + 0.05);
    c = mix(c, vec3(0.90, 0.93, 0.98), s);
  }
  return s;
}
`,
  // the material of Tint models; people: jackets in the instance's colour, trousers and helmets to go with it
  tinted() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.75 });
    m.userData.shared = true;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec2 fin;\nvarying vec2 vFin;\n' + sh.vertexShader.replace('#include <color_vertex>', `vColor = color; vFin = fin;
#ifdef USE_INSTANCING_COLOR
  if (min(color.r, min(color.g, color.b)) > 0.99) vColor = instanceColor;
  else if (color.r > 0.99 && color.g < 0.01 && color.b > 0.99) {
    float w = fract(dot(instanceColor, vec3(137.0, 311.0, 73.0)) * 7.0);
    vColor = w < 0.3 ? vec3(0.10, 0.11, 0.13) : w < 0.5 ? vec3(0.13, 0.19, 0.33) : w < 0.65 ? vec3(0.45, 0.46, 0.48) : w < 0.8 ? vec3(0.32, 0.14, 0.13) : w < 0.92 ? vec3(0.20, 0.27, 0.18) : vec3(0.82, 0.82, 0.80);
  }
#endif`);
      sh.fragmentShader = 'varying vec2 vFin;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y;');
    };
    m.customProgramCacheKey = () => 'tinted';
    return m;
  },
  // everything buildings are made of
  get M() {
    const s = (...a) => this.surf(...a), M = {
      plaster: s(0xe8e0d0, 'plaster'), wood: s(0x8a5a34, 'wood'), dark: s(0x4f3222, 'wood'), log: s(0x8d5c34, 'log'), deck: s(0xa07850, 'wood', { snow: 0.12 }), stone: s(0x99938a, 'stone', { snow: 0.6 }),
      roof: s(0x4a3a30, 'shingle', { snow: 0.93 }), slate: s(0x4b5058, 'shingle', { snow: 0.45 }), tile: s(0x2c313b, 'shingle', { snow: 0.1 }), snow: s(0xe9eff7, 'plaster', { rough: 0.85 }), concrete: s(0xa9a69e, 'concrete', { snow: 0.6 }),
      steel: s(0x5d656e, 'galv', { metal: 0.6, env: 0.8 }), galv: s(0xa7aeb5, 'galv', { metal: 0.6, env: 0.9 }), trim: s(0xf0ece2, 'plain', { rough: 0.7 }), shutter: s(0x2f5d3c, 'plain', { rough: 0.7 }), shutterRed: s(0x9c2f27, 'plain', { rough: 0.7 }),
      glass: s(0x40566a, 'plain', { rough: 0.07, metal: 0.8, env: 1.0 }), clear: s(0xa9c6d8, 'plain', { rough: 0.05, metal: 0.2, env: 1.2, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
      red: s(0xb9342a, 'plain', { rough: 0.8 }), white: s(0xefece4, 'plain', { rough: 0.8 }), gold: s(0xd8b04a, 'plain', { rough: 0.3, metal: 0.9, env: 1.2 }), black: s(0x24272b, 'plain'),
      square: s(0xa9a39a, 'stone', { snow: 0.35 }), pisteBlue: s(0x1f62c0, 'plain'), pisteRed: s(0xc52a22, 'plain'), pisteBlack: s(0x1d1f22, 'plain'),
    };
    Object.defineProperty(this, 'M', { value: M });
    return M;
  },

  // ---------- people ----------
  // A skier, facing +z, feet at the origin (sitting: seat at the origin). Pose: ski (crouched over parallel
  // skis, poles back), stand (on skis, waiting), sit (on a chair, skis hanging), foot (walking boots, no skis).
  skier(pose, far = 0) {
    const T = new Tint(far), J = 0xffffff, P = Tint.PANTS, BOOT = 0x26282c, GLOVE = 0x1c1e22, SKI = 0xcfd4da, SKIN = 0xd9a583;
    const two = (f) => { f(-1); f(1); }, sit = pose === 'sit', ski = pose === 'ski';
    const before = (p, q, d) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); return p.map((v, i) => v - ((q[i] - v) * d) / L); };   // a limb starts inside the one before it: no gap at the bend
    const hip = sit ? [0.1, 0.1, -0.02] : ski ? [0.1, 0.74, -0.2] : [0.1, 0.88, 0], knee = sit ? [0.12, 0.13, 0.42] : ski ? [0.14, 0.5, 0.14] : [0.12, 0.48, 0.03], foot = sit ? [0.12, -0.32, 0.46] : [0.13, 0.12, -0.03];
    const neck = sit ? [0, 0.62, -0.06] : ski ? [0, 1.2, 0.1] : [0, 1.42, 0], fwd = ski ? 0.12 : 0.02;
    two((s) => {
      const at = (p) => [p[0] * s, p[1], p[2]];
      T.limb(at(hip), at(knee), 0.095, 0.075, P, 'cloth'); T.limb(before(at(knee), at(foot), 0.04), at(foot), 0.078, 0.098, P, 'cloth');   // trousers over the boots
      const [bx, by, bz] = at(foot);
      T.limb([bx, by + 0.02, bz], [bx, by - 0.04, bz + 0.01], 0.07, 0.08, BOOT, 'dark'); T.box(0.12, 0.1, 0.31, bx, by - 0.07, bz + 0.06, BOOT, 'dark');
      const sh = [s * 0.2, neck[1] - 0.06, neck[2]], el = sit ? [s * 0.27, 0.32, 0.08] : ski ? [s * 0.34, 0.94, 0.2] : [s * 0.29, 1.12, 0.02], ha = sit ? [s * 0.16, 0.24, 0.34] : ski ? [s * 0.32, 0.88, 0.48] : pose === 'foot' ? [s * 0.3, 0.88, 0.1] : [s * 0.3, 1.0, 0.27];
      T.limb(sh, el, 0.07, 0.058, J, 'cloth'); T.limb(before(el, ha, 0.04), ha, 0.057, 0.048, J, 'cloth'); T.ball(0.062, ...ha, GLOVE, 'cloth', 1, 1, 1, 5);
      if (pose !== 'foot') {
        const y = by - 0.13, z = bz + 0.1;                                                    // the ski: tail, waist, turned-up tip
        T.box(0.1, 0.025, 1.36, bx, y, z - 0.08, SKI, 'paint');
        const tip = new THREE.BoxGeometry(0.09, 0.022, 0.24); tip.rotateX(-0.42); T.add(tip, SKI, 'paint', bx, y + 0.045, z + 0.7);
        T.box(0.075, 0.05, 0.34, bx, y + 0.03, bz + 0.06, 0x3a3d42, 'dark');                       // binding
        const [hx, hy, hz] = ha, end = sit ? [s * 0.05, hy - 0.5, hz + 0.65] : ski ? [s * 0.44, 0.34, -0.5] : [s * 0.36, 0.03, 0.42];
        T.limb([hx, hy + 0.07, hz], end, 0.012, 0.009, 0x9aa0a8, 'metal', 3); T.limb(end, [end[0], end[1] - 0.012, end[2]], 0.04, 0.04, 0x26282c, 'dark', 4);
      }
    });
    // body: hips, a jacket widening to the shoulders, collar, back protector or rucksack bulge
    const h0 = [0, hip[1] - 0.05, hip[2]], waist = [0, hip[1] + 0.16, hip[2] + (neck[2] - hip[2]) * 0.3], top = [0, neck[1] - 0.06, neck[2]];
    const torso = (p, q, a, b, c) => { const t = new Tint(far); t.limb([0, 0, 0], [0, Math.hypot(q[1] - p[1], q[2] - p[2]), 0], a, b, c, 'cloth', 8); const g = t.parts[0]; g.scale(1.32, 1, 0.86); g.rotateX(Math.atan2(q[2] - p[2], q[1] - p[1])); g.translate(...p); T.parts.push(g); };
    torso(h0, waist, 0.15, 0.145, J); torso(before(waist, top, 0.05), top, 0.145, 0.168, J); torso(top, before(top, waist, 0.09), 0.168, 0.075, J);
    const hx = neck[2] + fwd, hy = neck[1] + 0.15;
    T.ball(0.105, 0, hy - 0.01, hx, SKIN, 'skin', 0.9, 1.1, 1);
    T.ball(0.135, 0, hy + 0.045, hx - 0.015, P, 'paint', 0.95, 0.95, 1.08);                       // helmet
    T.box(0.19, 0.075, 0.06, 0, hy + 0.02, hx + 0.095, 0x1a2430, 'glass');                         // goggles
    T.box(0.2, 0.03, 0.05, 0, hy + 0.066, hx + 0.09, 0x26282c, 'dark');
    return T.done();
  },
  PEOPLE: ['ski', 'stand', 'sit', 'foot'],

  // ---------- groomers ----------
  // A snow groomer in metres, facing +z, its tracks on the ground: a blade in front, a tiller (or a beam) behind.
  // Lamps for the night: [x, y, z] of the lights in front and behind, and of the orange beacon. deck: where a winch stands.
  GROOMER: {
    p15: { front: [[-0.62, 1.42, 1.02], [0.62, 1.42, 1.02]], back: [[0, 2.1, -0.42]], beacon: [0, 2.72, 0.3] },
    pb170: { front: [[-0.8, 1.22, 2.36], [0.8, 1.22, 2.36], [-0.7, 2.84, 1.9], [0.7, 2.84, 1.9]], back: [[0, 2.75, 0.3]], beacon: [0.5, 2.98, 1.1] },
    pb100: { front: [[-0.8, 1.3, 2.4], [0.8, 1.3, 2.4], [-0.85, 2.92, 1.75], [0.85, 2.92, 1.75]], back: [[-0.8, 2.86, 0.25], [0.8, 2.86, 0.25]], beacon: [0, 3.02, 0.8] },
    pb600: { front: [[-0.95, 1.36, 2.5], [0.95, 1.36, 2.5], [-0.85, 2.98, 1.8], [0.85, 2.98, 1.8]], back: [[-0.9, 2.92, 0.25], [0.9, 2.92, 0.25]], beacon: [0.75, 3.06, 0.8] },
    leitwolf: { front: [[-0.95, 1.5, 2.55], [0.95, 1.5, 2.55], [-0.75, 3.02, 1.55], [0.75, 3.02, 1.55]], back: [[-0.7, 2.9, 0.1], [0.7, 2.9, 0.1]], beacon: [0.6, 3.16, 0.6] },
  },
  // Avalanche protection, after photos. Barriers stand in the slope's own frame: x along it, y away from it, z down it. Exploders
  // stand upright on a slope of about 40 degrees that falls away towards z.
  guard(kind) {
    const T = new Tint(), RUST = 0x7d4a30, WOOD = 0x86684a, GALV = 0xb4babf, two = (f) => { f(-1); f(1); };
    if (kind === 'bridge') {                                 // beams across two girders that lean downhill, each on a long prop
      const up = (y) => 0.1 * y;
      for (let i = 0; i < 7; i++) T.box(4.5, 0.26, 0.12, 0, 0.45 + i * 0.6, up(0.45 + i * 0.6), i % 3 ? RUST : 0x8d5a3d, 'cloth');
      two((d) => { T.limb([d * 1.4, -0.4, 0.05], [d * 1.4, 4.25, up(4.25) + 0.16], 0.13, 0.1, 0x6a3e29, 'cloth', 4); T.limb([d * 1.4, 2.9, up(2.9) + 0.15], [d * 1.4, -1, 3.7], 0.09, 0.09, 0x6a3e29, 'cloth', 4); });
    } else if (kind === 'net') {                             // a leaning post, ropes from its head, a net down to the slope above it
      const top = [0, 3.9, 0.5];
      T.limb([0, -0.3, 0], top, 0.11, 0.09, 0x5f666c, 'galv', 6);
      two((d) => { T.limb(top, [d * 1.2, -0.6, 4.8], 0.03, 0.03, 0x4a5056, 'metal', 3); T.limb(top, [d * 2.3, 3.5, 0.3], 0.03, 0.03, 0x4a5056, 'metal', 3); });
      for (let i = 0; i <= 6; i++) { const x = -2.3 + i * 0.767; T.limb([x, 3.5 + 0.4 * (1 - Math.abs(x) / 2.3), 0.35], [x, -0.1, -2.4], 0.025, 0.025, 0x5a6066, 'metal', 3); }
      for (let i = 1; i < 6; i++) T.limb([-2.3, i * 0.6, -2.4 + i * 0.46], [2.3, i * 0.6, -2.4 + i * 0.46], 0.025, 0.025, 0x5a6066, 'metal', 3);
    } else if (kind === 'rake') {                            // upright logs on two cross logs, propped from below
      for (let i = 0; i < 8; i++) T.limb([-2 + i * 0.57, -0.3, 0], [-2 + i * 0.57, 2.9 + 0.15 * (i % 3), 0.25], 0.1, 0.085, i % 2 ? WOOD : 0x735740, 'cloth', 5);
      for (const y of [0.9, 2.1]) T.limb([-2.3, y, 0.09 * y + 0.18], [2.3, y, 0.09 * y + 0.18], 0.12, 0.12, 0x6b513a, 'cloth', 5);
      two((d) => T.limb([d * 1.5, 2.2, 0.4], [d * 1.5, -0.8, 2.8], 0.11, 0.11, 0x6b513a, 'cloth', 5));
    } else if (kind === 'gazex') {                           // a thick pipe rising out of the slope, its mouth bent down at the snow; the gas store uphill
      const path = [[-4.6, -1], [0, 1.9], [1.8, 2.9], [2.7, 3.1], [3.4, 2.6], [3.7, 1.7]], r = 0.42;
      path.slice(1).forEach(([z, y], i) => { T.limb([0, path[i][1], path[i][0]], [0, y, z], r, r, 0xa9b0b6, 'paint', 12); if (i < 4) T.ball(r, 0, y, z, 0xa9b0b6, 'paint', 1, 1, 1, 12); });
      T.limb([0, 1.62, 3.72], [0, 1.72, 3.7], r * 0.8, r * 0.8, 0x15171a, 'rubber', 12); T.limb([0, 2.35, 0.82], [0, 2.47, 1.03], 0.6, 0.6, 0x8b9298, 'galv', 12);
      T.limb([0, -5, 1.5], [0, 2.6, 1.5], 0.24, 0.24, 0x9aa1a7, 'galv', 8); T.limb([0, -0.8, -2.2], [0, 1.2, -1.1], 0.7, 0.55, 0x9c9c98, 'cloth', 8);
    } else if (kind === 'shelter') {                         // its gas store, a little uphill
      const y = 0.4, z = 0; T.add(new THREE.CylinderGeometry(1.25, 1.25, 2.3, 14), 0x6d7a72, 'paint', 0, y + 0.6, z); T.ball(1.25, 0, y + 1.75, z, 0x6d7a72, 'paint', 1, 0.55, 1, 14);
      T.box(0.75, 1.5, 0.1, 0, y + 0.7, z + 1.22, 0x4c5750); T.box(3, 2, 3, 0, y - 1.5, z, 0x9c9c98, 'cloth');
      for (let i = 0; i < 4; i++) T.add(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 8), i % 2 ? 0xb5261f : 0x2c5f9e, 'paint', 1.6, y - 0.3 + 0.3, z - 0.6 + i * 0.36);
      T.limb([-1.4, y - 1, z], [-1.4, y + 4.2, z], 0.05, 0.035, GALV, 'galv', 5); T.box(0.9, 0.6, 0.05, -1.4, y + 3.4, z + 0.1, 0x1b2b4a, 'glass');
    } else if (kind === 'obellx') {                          // a bell on a short post, open below, its gas bottles round the neck
      T.limb([0, -1.2, 0], [0, 3.6, 0.9], 0.17, 0.14, GALV, 'galv', 8); T.box(1.3, 2, 1.3, 0, -1.1, 0, 0x9c9c98, 'cloth'); T.limb([0, 3.4, 0.85], [0, 3.7, 1.9], 0.12, 0.1, GALV, 'galv', 6);
      const at = (y0, y1, a, b, c, f = 'metal') => T.add(new THREE.CylinderGeometry(b, a, y1 - y0, 16, 1, false), c, f, 0, (y0 + y1) / 2, 2.1);
      at(1.9, 3.3, 1.0, 0.55, 0xc9ced2); at(3.3, 4.1, 0.62, 0.5, 0x3a4046, 'dark'); at(4.1, 4.4, 0.5, 0.12, 0xc9ced2); at(1.82, 1.94, 1.06, 1.06, 0x3a4046, 'dark'); at(1.8, 1.83, 0.9, 0.9, 0x121416, 'rubber');
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; T.add(new THREE.CylinderGeometry(0.13, 0.13, 0.85, 7), i % 2 ? 0xb5261f : 0xe4e7ea, 'paint', Math.cos(a) * 0.68, 3.72, 2.1 + Math.sin(a) * 0.68); }
      T.limb([0, 4.3, 2.1], [0, 5.2, 2.1], 0.025, 0.02, 0x3a4046, 'metal', 4); T.add(new THREE.BoxGeometry(0.7, 0.04, 0.5).rotateX(0.6), 0x1b2b4a, 'glass', 0, 4.55, 1.75);
    } else if (kind === 'tower') {                           // a slim mast leaning out over the slope, the magazine with its charges on top
      const top = [0, 9.2, 2.5]; T.limb([0, -1.4, -0.4], top, 0.3, 0.17, 0xc3c8cc, 'galv', 12); T.box(1.8, 2.6, 1.8, 0, -1.2, 0, 0x9c9c98, 'cloth');
      for (let i = 0; i < 16; i++) { const y = 0.8 + i * 0.5; T.box(0.42, 0.05, 0.05, 0, y, (y + 1.4) * 0.274 - 0.4 - 0.33, 0x8b9298, 'galv'); }
      const six = (r0, r1, y0, y1, c, f = 'paint') => T.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 6), c, f, 0, (y0 + y1) / 2, 2.55);
      six(0.95, 0.95, 9.2, 10.7, 0x69756c); six(0.98, 0.98, 9.55, 9.75, 0xe8c21a); six(1.1, 0.05, 10.7, 11.5, 0xeef1f3); six(0.8, 0.95, 9, 9.2, 0x2c3033, 'dark');
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + 0.5; T.add(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 7), 0xc8281e, 'paint', Math.cos(a) * 0.62, 8.75, 2.55 + Math.sin(a) * 0.62); }
      two((d) => T.add(new THREE.BoxGeometry(0.06, 1, 0.9).rotateZ(d * -0.25), 0x1b2b4a, 'glass', d * 1.02, 10.2, 2.55));
    } else if (kind === 'fence') {                           // boards with gaps between rusty posts
      two((d) => { T.box(0.18, 4.6, 0.22, d * 1.75, 1.9, 0, RUST, 'cloth'); T.limb([d * 1.75, 3.2, 0], [d * 1.75, -0.4, 1.9], 0.07, 0.07, RUST, 'cloth', 4); });
      for (let i = 0; i < 11; i++) T.box(4, 0.17, 0.05, 0, 0.75 + i * 0.325, -0.14, i % 4 === 1 ? 0x9a8468 : WOOD, 'cloth');
    } else if (kind === 'closed') {                          // crossed poles and a rope with flags across a piste 30 m wide
      two((d) => { T.limb([-0.7 * d, -0.2, 0.5], [0.7 * d, 1.5, 0.5], 0.045, 0.045, d > 0 ? 0xe08a12 : 0x15171a, 'paint', 5); T.limb([d * 7.4, -0.3, 0.5], [d * 7.4, 1.5, 0.5], 0.045, 0.045, 0xe08a12, 'paint', 5); });
      T.limb([-7.4, 1.15, 0.5], [7.4, 1.15, 0.5], 0.03, 0.03, 0xe8c21a, 'cloth', 4);
      for (let i = -6; i <= 6; i++) if (i) for (let q = 0; q < 4; q++) T.box(0.24, 0.17, 0.03, i * 1.05 + (q % 2 ? 0.12 : -0.12), 0.98 - (q >> 1) * 0.17, 0.5, (q % 2) ^ (q >> 1) ? 0x15171a : 0xf2cf1b, 'cloth');   // black and yellow checks: avalanche danger
    } else if (!this.snowmaker(T, kind)) { const g = new THREE.IcosahedronGeometry(1 / GUARD_SCALE, 0); g.computeVertexNormals(); T.add(g, 0xe6edf5, 'cloth'); }                                       // a lump of slid snow
    return T.done();
  },

  // What makes snow, after photos: fan guns, lances, a Snowfactory, and a reservoir's pump house and the weir in its stream. +z: where it blows. False if kind is none of them
  snowmaker(T, kind) {
    const GALV = 0xb4babf, BLACK = 0x17191c, two = (f) => { f(-1); f(1); }, small = (k) => { for (const g of T.parts) g.scale(k, k, k); return true; };
    // a fan gun's barrel round (0, y, 0), pitched up; s: along it, u and v: across it
    const pitch = 0.58, sin = Math.sin(pitch), cos = Math.cos(pitch), barrel = (y, blue) => {
      const at = (s, u = 0, v = 0) => [u, y + sin * s + cos * v, cos * s - sin * v], tube = (s0, s1, r0, r1, c, f = 'paint', seg = 20) => T.limb(at(s0), at(s1), r0, r1, c, f, seg), skin = blue ? 0x1467b8 : 0xf3b31c;
      if (blue) { tube(-0.95, -0.8, 0.8, 0.8, 0x0e4f93); tube(-0.8, -0.1, 0.78, 0.66, skin); tube(-0.1, 0.55, 0.66, 0.71, skin); tube(0.55, 0.95, 0.71, 0.92, skin); }
      else { tube(-0.95, -0.82, 0.76, 0.76, 0xd99a10); tube(-0.82, 0.5, 0.68, 0.8, skin); tube(0.5, 0.62, 0.8, 0.88, 0xc9cdd2); tube(0.62, 0.95, 0.88, 0.88, 0xc9cdd2); two((d) => T.box(0.03, 0.34, 0.8, d * 0.76, y - 0.12, -0.05, 0xf1f3f5)); }
      tube(0.95, 0.965, 0.74, 0.74, BLACK, 'rubber'); tube(0.965, 1.0, 0.2, 0.1, 0x33393f, 'dark', 10);                                   // looking into it: dark, the fan's hub in the middle
      for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, u = Math.cos(a) * 0.81, v = Math.sin(a) * 0.81; T.limb(at(0.93, u, v), at(1.03, u * 0.97, v * 0.97), 0.035, 0.02, 0xe3e7ea, 'metal', 5); }       // nozzles
      tube(-0.965, -0.95, 0.7, 0.7, 0x2a2f34, 'dark'); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; T.limb(at(-0.98), at(-0.98, Math.cos(a) * 0.72, Math.sin(a) * 0.72), 0.015, 0.015, 0xaab0b6, 'metal', 3); }      // the grille it sucks air through
      two((d) => T.limb([d * 0.5, y - 0.85, 0], [d * 0.8, y, 0], 0.06, 0.06, GALV, 'galv', 6)); T.limb([0, y - 0.95, 0], [0, y - 0.6, 0], 0.34, 0.42, BLACK, 'cloth', 10);
      T.limb(at(-0.35, 0, 0.72), at(-0.35, 0, 0.98), 0.055, 0.05, 0xff8a1e, 'paint', 8);                                                   // its beacon
    };
    if (kind === 'titan' || kind === 'tr10') {
      const blue = kind === 'titan', y = 1.9; barrel(y, blue);
      T.box(0.95, 0.8, 0.85, 0, 0.95, -0.05, blue ? 0x1467b8 : BLACK, blue ? 'paint' : 'cloth'); two((d) => { for (let i = 0; i < 4; i++) T.box(0.02, 0.05, 0.6, d * 0.485, 0.75 + i * 0.13, -0.05, blue ? 0x0b2f55 : 0x3b4248, 'dark'); });
      T.limb([0, 0.5, 1.5], [0, 0.5, -1.45], 0.07, 0.07, GALV, 'galv', 6); T.limb([-1.05, 0.5, -1.2], [1.05, 0.5, -1.2], 0.07, 0.07, GALV, 'galv', 6);          // the frame on its three legs
      for (const [x, z] of [[0, 1.5], [-1.05, -1.2], [1.05, -1.2]]) { T.limb([x, -0.4, z], [x, 1.15, z], 0.055, 0.055, GALV, 'galv', 6); T.limb([x, 0.02, z], [x, 0.08, z], 0.2, 0.2, GALV, 'galv', 8); T.limb([x, 1.15, z], [x + 0.2, 1.15, z], 0.025, 0.025, BLACK, 'rubber', 4); }
      two((d) => T.limb([d * 0.95, 0.5, -1.2], [0, 1.2, 0.3], 0.045, 0.045, GALV, 'galv', 5)); T.add(new THREE.TorusGeometry(0.3, 0.05, 5, 12).rotateY(1.57), blue ? 0x23282d : 0x9da4aa, 'rubber', 0.62, 1.0, -0.35);
    } else if (kind === 'tt10') {
      barrel(4.1, false); T.limb([0, -1.2, 0], [0, 3.1, 0], 0.13, 0.13, GALV, 'galv', 10); T.limb([0, -0.3, 0], [0, 2.5, 0], 0.4, 0.4, 0xc4181d, 'cloth', 14); T.limb([0, 2.3, 0], [0, 2.5, 0], 0.42, 0.42, 0x8e1014, 'cloth', 14);
      T.box(0.8, 0.62, 0.7, 0, 3.0, -0.1, 0xf3b31c); T.limb([0.3, 2.8, -0.35], [0.36, 0.5, -0.3], 0.05, 0.05, BLACK, 'rubber', 5); T.box(0.42, 1.1, 0.34, 0.95, 0.4, -0.5, 0x2f5d8c);                 // and the box with its hydrant
    } else if (kind === 'eos' || kind === 'tl8') {
      const c = kind === 'eos' ? 0x1467b8 : 0xf3b31c, top = [0, 10.1, 4.6], on = (s) => [0, 1.4 + (top[1] - 1.4) * s, top[2] * s];
      T.limb([0, -1, 0], [0, 1.5, 0], 0.1, 0.1, GALV, 'galv', 8); T.limb([0, -0.3, 0], [0, 1.25, 0], 0.3, 0.3, c, 'cloth', 12); T.limb([0, 0.95, -0.24], on(0.42), 0.1, 0.075, 0xc9ced2, 'galv', 8); T.limb(on(0.4), top, 0.06, 0.045, 0xd8dcdf, 'metal', 6);
      T.limb([0, 0.9, 0.42], on(0.24), 0.05, 0.05, 0x59616a, 'metal', 6); T.limb([0.12, 1.2, 0], [0.09, on(0.96)[1], on(0.96)[2]], 0.025, 0.025, BLACK, 'rubber', 4);
      T.limb(on(0.965), [0, 10.35, 4.75], 0.13, 0.15, c, 'paint', 10); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; T.limb([Math.cos(a) * 0.14, 10.2 + Math.sin(a) * 0.12, 4.66], [Math.cos(a) * 0.2, 10.3 + Math.sin(a) * 0.17, 4.9], 0.025, 0.015, 0xe3e7ea, 'metal', 4); }
      T.box(0.4, 1.0, 0.32, 0.75, 0.35, -0.35, 0x2f5d8c); return small(0.7);
    } else if (kind === 'factory') {
      T.box(12.2, 2.6, 2.45, 0, 1.55, 0, 0xeef1f3); T.box(12.24, 0.5, 2.49, 0, 0.55, 0, 0x1273c4); T.box(12.3, 0.3, 2.3, 0, 0.12, 0, 0x4a5056, 'dark'); for (let i = 0; i < 21; i++) two((d) => T.box(0.06, 1.95, 0.05, -5.9 + i * 0.59, 1.8, d * 1.23, 0xd9dde1));
      for (const x of [-4.6, -2.4]) { T.box(1.7, 1.5, 0.08, x, 1.75, 1.25, 0x23282d, 'dark'); for (let i = 0; i < 6; i++) T.box(1.6, 0.05, 0.1, x, 1.15 + i * 0.24, 1.28, 0x8f979e, 'metal'); } T.box(0.95, 2, 0.08, 0.4, 1.35, 1.26, 0x1273c4);
      for (const x of [-4.4, -2.6, -0.8]) { T.add(new THREE.CylinderGeometry(0.72, 0.78, 0.45, 16), 0x9aa1a7, 'galv', x, 3.05, 0); T.add(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 16), 0x17191c, 'dark', x, 3.29, 0); }
      [[3.4, 1.5, 1.2], [3.4, 1.9, 2.2], [3.4, 2.9, 3.4], [3.4, 3.4, 4.7], [3.4, 3.2, 6]].forEach((q, i, P) => { if (i) T.limb(P[i - 1], q, 0.2, 0.2, 0x2b3036, 'rubber', 8); }); T.ball(3.1, 3.4, -0.2, 8.4, 0xe9eff7, 'cloth', 1.1, 0.42, 1, 12);
      return small(0.7);
    } else if (kind === 'pumps') {
      T.box(9, 8, 6, 0, -1.9, 0, 0xa3a098, 'cloth'); T.box(9.1, 1.9, 6.1, 0, 3.0, 0, 0x8a6a49, 'cloth'); for (let i = 0; i < 15; i++) two((d) => T.box(0.06, 1.9, 0.05, -4.2 + i * 0.6, 3.0, d * 3.06, 0x6f5338, 'cloth'));
      T.box(10, 0.3, 7, 0, 4.1, 0, 0x5b636b, 'galv'); T.box(9.8, 0.55, 6.8, 0, 4.5, 0, 0xe9eff7, 'cloth'); T.box(1.5, 2.2, 0.12, 2.4, 1.1, 3.05, 0x4c5a55); for (const x of [-2.8, -0.6]) { T.box(1.5, 1, 0.1, x, 1.3, 3.04, 0x23282d, 'dark'); for (let i = 0; i < 4; i++) T.box(1.4, 0.06, 0.14, x, 0.95 + i * 0.24, 3.06, 0x9aa1a7, 'metal'); }
      return small(0.6);
    } else if (kind === 'weir') {
      T.box(5.6, 1.5, 0.45, 0, -0.1, 0, 0x9c9c98, 'cloth'); T.box(1.8, 1.4, 1.7, 1.5, -0.1, 1, 0xa3a39f, 'cloth'); for (let i = 0; i < 9; i++) T.box(0.05, 0.06, 1.6, 0.75 + i * 0.19, 0.64, 1, 0x4a5056, 'metal');
      T.box(0.9, 1.7, 0.6, 3.3, 0.8, 0.9, 0x5f7468); T.box(1.05, 0.14, 0.75, 3.3, 1.72, 0.9, 0xe9eff7, 'cloth'); T.limb([2.4, 0.1, 1], [3.6, 0.1, 2.4], 0.16, 0.16, 0x2c6fb0, 'paint', 8);
    } else return false;
    return true;
  },
  groomer(kind) {
    const T = new Tint(), DARK = 0x1d2024, ALU = 0xb2b8be, GLASS = 0x25343f, two = (f) => { f(-1); f(1); };
    const base = kind.replace(/w$/, ''), old = base === 'p15' || base === 'pb170', wolf = base === 'leitwolf', small = base === 'pb100';
    const paint = { p15: 0xd9531e, pb170: 0xd8431f, pb100: 0xc4211b, pb600: 0xc4211b, leitwolf: 0xb8bec5 }[base];
    // a body w wide with this outline [z, y] seen from the side, getting narrower by `taper` a metre above y0
    const hull = (pts, w, c, f = 'paint', x = 0, taper = 0, y0 = 1.6) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w, bevelEnabled: false }), P = g.attributes.position;
      g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0);
      if (taper) { for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (1 - taper * Math.max(0, P.getY(i) - y0))); g.computeVertexNormals(); }
      return T.add(g, c, f, x);
    };
    const wheel = (x, y, z, r, w, c, f = 'dark', seg = 12) => T.add(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2), c, f, x, y, z);
    const turned = (w, h, d, ry, rx, x, y, z, c, f) => T.add(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry), c, f, x, y, z);

    // tracks: a belt round wheels, with an aluminium bar across it every 27 cm
    const W = { p15: 1.4, pb170: 1.35, pb100: 1.05 }[base] || 1.55, gap = small ? 0.5 : 0.55, zf = small ? 2.0 : base === 'p15' ? 1.95 : 2.25, zr = -zf - 0.05, X = gap + W / 2;
    const rim = [[zr + 0.65, 0.4, 0.36], [zf - 0.7, 0.4, 0.36], [zf, base === 'p15' ? 0.58 : 0.68, base === 'p15' ? 0.32 : 0.36], [zr, 0.7, 0.38]].flatMap(([z, y, r]) => Array.from({ length: 20 }, (_, k) => [z + r * Math.cos(k * 0.314), y + r * Math.sin(k * 0.314)]));
    let at = rim.reduce((a, p) => (p[1] < a[1] ? p : a)); const first = at, belt = [];
    do {                                                       // once round the outside of the wheels
      belt.push(at); let next = rim[0];
      for (const p of rim) { const c = (next[0] - at[0]) * (p[1] - at[1]) - (next[1] - at[1]) * (p[0] - at[0]); if (next === at || c < 0 || (c === 0 && Math.hypot(p[0] - at[0], p[1] - at[1]) > Math.hypot(next[0] - at[0], next[1] - at[1]))) next = p; }
      at = next;
    } while (at !== first && belt.length < 90);
    const round = belt.map((p, i) => { const q = belt[(i + 1) % belt.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), L = round.reduce((a, b) => a + b, 0), n = Math.round(L / 0.27);
    for (let k = 0; k < n; k++) {
      let s = (k * L) / n, i = 0; while (s > round[i]) s -= round[i++];
      const p = belt[i], q = belt[(i + 1) % belt.length], u = s / round[i], z = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u, a = Math.atan2(q[1] - p[1], q[0] - p[0]), nz = Math.sin(a), ny = -Math.cos(a);
      two((d) => {
        turned(W * 0.94, 0.035, (L / n) * 1.04, 0, -a, d * X, y, z, 0x17191c, 'rubber');
        turned(W, 0.11, 0.06, 0, -a, d * X, y + ny * 0.06, z + nz * 0.06, ALU, 'metal');
      });
    }
    two((d) => {
      for (let k = 0; k < 4; k++) { const z = zr + 0.65 + (k * (zf - zr - 1.35)) / 3; wheel(d * (X + W * 0.2), 0.42, z, 0.35, W * 0.42, 0x202327); wheel(d * (X + W * 0.2), 0.42, z, 0.17, W * 0.44, 0x868d94, 'metal', 8); }
      wheel(d * (X + W * 0.2), base === 'p15' ? 0.58 : 0.68, zf, 0.3, W * 0.42, 0x202327); wheel(d * (X + W * 0.2), 0.7, zr, 0.35, W * 0.42, old ? 0xc98a1a : 0x3a3f45, 'dark', 9);
    });
    T.box(gap * 2 - 0.06, 0.62, zf - zr - 0.3, 0, 0.8, 0, DARK, 'dark');

    // the cab: glass all round between dark posts, on a painted nose
    const cab = (body, glass, roof, w, c, posts, taper = 0.07) => {
      hull(body, w, c, 'paint', 0, taper); hull(glass, w - 0.06, GLASS, 'glass', 0, taper); hull(roof, w + 0.08, old ? c : DARK, old ? 'paint' : 'dark', 0, taper);
      for (const [p, q, r] of posts) two((d) => T.limb([d * (w / 2 - 0.05) * (1 - taper * Math.max(0, p[1] - 1.6)), p[1], p[0]], [d * (w / 2 - 0.05) * (1 - taper * Math.max(0, q[1] - 1.6)), q[1], q[0]], r, r, old ? c : DARK, old ? 'paint' : 'dark', 4));
    };
    const mirrors = (w, y, z) => two((d) => { T.limb([d * w / 2, y + 0.3, z], [d * (w / 2 + 0.38), y + 0.22, z + 0.22], 0.025, 0.025, DARK, 'dark', 4); T.box(0.07, 0.46, 0.24, d * (w / 2 + 0.4), y, z + 0.22, DARK, 'dark'); });
    const lamps = (y, z, w, k) => { T.box(w, 0.13, 0.12, 0, y, z - 0.07, DARK, 'dark'); for (let i = 0; i < k; i++) T.add(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8).rotateX(Math.PI / 2), 0xe9eef2, 'glass', ((i + 0.5) / k - 0.5) * w * 0.94, y, z + 0.01); };
    const G = this.GROOMER[base];
    if (base === 'p15') {
      // orange covers over the tracks with a ribbed nose, a grey cab in the middle, a ribbed grey bonnet behind
      two((d) => {
        hull([[-2.45, 1.12], [-2.45, 1.22], [1.2, 1.26], [2.9, 0.78], [2.75, 0.45], [2.45, 0.8], [1.2, 1.14]], W + 0.18, paint, 'paint', d * X);
        const x = d * (X + W / 2 + 0.07);
        for (let k = 0; k < 6; k++) T.box(0.05, 0.62, 0.1, x, 0.78, -2.25 + k * 0.82, paint); T.box(0.06, 0.1, 4.5, x, 0.5, -0.15, paint);
        for (let k = 0; k < 6; k++) turned(W * 0.9, 0.05, 0.06, 0, 0.27, d * X, 1.24 - k * 0.065, 1.35 + k * 0.23, 0xe8682c, 'paint');
      });
      hull([[-2.3, 1.0], [-2.3, 1.42], [-0.3, 1.5], [-0.3, 1.0]], 1.25, 0x9d9f9c); for (let k = 0; k < 9; k++) T.box(1.05, 0.03, 0.07, 0, 1.47 + k * 0.008, -2.1 + k * 0.2, 0x7f8280, 'galv');
      cab([[-0.35, 1.0], [1.12, 1.0], [1.05, 1.6], [-0.35, 1.6]], [[-0.33, 1.58], [1.04, 1.58], [0.72, 2.42], [-0.28, 2.46]], [[-0.38, 2.42], [0.8, 2.38], [0.74, 2.5], [-0.34, 2.56]], 1.5, 0xa9aaa4, [[[1.02, 1.6], [0.72, 2.42], 0.05], [[0.3, 1.6], [0.28, 2.44], 0.05], [[-0.3, 1.6], [-0.28, 2.46], 0.06]], 0.12);
      two((d) => { T.limb([d * 0.62, 1.22, 1.06], [d * 0.62, 1.42, 1.0], 0.02, 0.02, DARK, 'dark', 4); T.add(new THREE.CylinderGeometry(0.11, 0.09, 0.1, 9).rotateX(Math.PI / 2), 0xe9eef2, 'glass', d * 0.62, 1.42, 1.0); });
      // a beam on two arms and a grader behind it
      two((d) => { T.limb([d * 0.5, 0.85, zr], [d * 1.1, 0.35, -3.6], 0.05, 0.05, 0x6b7177, 'galv'); T.limb([d * 1.1, 0.35, -3.6], [d * 1.1, 0.2, -4.4], 0.04, 0.04, 0x6b7177, 'galv'); });
      T.box(4.5, 0.32, 0.16, 0, 0.18, -3.6, 0x8a5a34, 'cloth'); T.box(4.5, 0.2, 0.3, 0, 0.12, -4.4, 0x6b7177, 'galv');
    } else {
      if (base === 'pb170') {
        // a square cab, black grille, a flat bed with a rail round it
        cab([[0.25, 1.08], [2.3, 1.08], [2.34, 1.66], [0.25, 1.66]], [[0.28, 1.64], [2.32, 1.64], [2.05, 2.68], [0.3, 2.7]], [[0.18, 2.66], [2.12, 2.62], [2.08, 2.8], [0.22, 2.86]], 2.3, paint, [[[2.31, 1.66], [2.06, 2.66], 0.07], [[1.25, 1.66], [1.2, 2.68], 0.06], [[0.32, 1.66], [0.32, 2.7], 0.1]], 0.05);
        T.box(1.9, 0.26, 0.06, 0, 1.3, 2.34, DARK, 'dark'); for (let k = 0; k < 3; k++) T.box(1.3, 0.025, 0.03, 0, 1.21 + k * 0.08, 2.38, 0x565c62, 'dark'); T.add(new THREE.TorusGeometry(0.1, 0.015, 4, 12), ALU, 'metal', 0, 1.3, 2.4);
        two((d) => T.box(0.22, 0.16, 0.05, d * 1.0, 1.3, 2.35, 0xf09a2a, 'glass'));
        T.box(2.5, 0.12, 2.6, 0, 1.2, -1.15, 0x5d646b, 'galv');
        two((d) => { for (let k = 0; k < 4; k++) T.limb([d * 1.2, 1.25, -2.4 + k * 0.85], [d * 1.2, 1.6, -2.4 + k * 0.85], 0.025, 0.025, DARK, 'dark', 4); T.limb([d * 1.2, 1.6, -2.4], [d * 1.2, 1.6, 0.15], 0.025, 0.025, DARK, 'dark', 4); });
        T.limb([-1.2, 1.6, -2.4], [1.2, 1.6, -2.4], 0.025, 0.025, DARK, 'dark', 4);
        T.box(1.5, 0.5, 0.9, 0, 1.5, -0.45, 0x2b2f34, 'dark');
        mirrors(2.3, 2.05, 2.0); lamps(2.84, 1.92, 1.7, 2);
      } else if (!wolf) {
        // PistenBully: red nose and cheeks, big sloping windscreen, louvres behind the cab, a low flat tail
        const w = small ? 2.1 : 2.45, k = small ? -0.06 : 0;
        cab([[-0.35, 1.05], [2.2, 1.05], [2.52, 1.28], [2.44, 1.66], [0.1, 1.95], [-0.35, 1.95]], [[0.12, 1.6], [2.43, 1.6], [1.92, 2.72 + k], [0.3, 2.78 + k]], [[-0.02, 2.74 + k], [2.0, 2.7 + k], [1.9, 2.86 + k], [0.1, 2.95 + k]], w, paint, [[[2.42, 1.62], [1.93, 2.72], 0.07], [[0.98, 1.72], [0.96, 2.78], 0.045], [[0.12, 1.9], [0.24, 2.8], 0.14]], 0.09);
        two((d) => hull([[0.3, 1.9], [0.3, 2.72], [-0.12, 2.6], [-0.75, 1.95]], 0.16, paint, 'paint', d * (w / 2 - 0.16)));
        hull(base === kind ? [[0.05, 1.1], [0.05, 2.5], [-0.35, 2.4], [-1.0, 1.86], [-2.55, 1.5], [-2.6, 1.1]] : [[0.05, 1.1], [0.05, 2.5], [-0.2, 2.4], [-0.38, 1.5], [-2.55, 1.42], [-2.6, 1.1]], w - 0.5, 0x25282d, 'dark');
        two((d) => { hull([[-0.3, 1.08], [-0.3, 1.9], [-1.15, 1.66], [-1.5, 1.08]], 0.2, paint, 'paint', d * (w / 2 - 0.12)); for (let i = 0; i < 5; i++) turned(0.05, 0.05, 0.62 - i * 0.05, 0, 0.42, d * (w / 2 - 0.0), 1.2 + i * 0.11, -0.78 + i * 0.03, DARK, 'dark'); });
        two((d) => hull([[-1.4, 1.12], [-1.5, 1.42], [-2.75, 1.3], [-2.75, 1.12]], small ? 0.7 : 1.0, 0x2b2f34, 'dark', d * (small ? 0.75 : 1.0)));
        T.limb([-w / 2 + 0.3, 1.8, -0.55], [-w / 2 + 0.3, 2.85, -0.45], 0.075, 0.075, 0xc3c8cd, 'metal', 8);                    // exhaust
        T.box(w * 0.86, 0.1, 0.05, 0, 1.46, 2.5, 0x8f1512); two((d) => T.box(0.42, 0.13, 0.06, d * (w / 2 - 0.3), 1.34, 2.49, 0xdfe6ec, 'glass'));
        mirrors(w, 2.0, 2.05); lamps(2.95 + k, 1.84, w * 0.8, 6); lamps(2.93 + k, 0.02, w * 0.7, 4);
      } else {
        // Leitwolf: a dark cab leaning forward, silver flanks that rise to its shoulders and fall away to the tail
        cab([[0.2, 1.05], [2.35, 1.05], [2.62, 1.4], [2.45, 1.72], [0.2, 1.8]], [[0.1, 1.7], [2.46, 1.68], [1.62, 2.86], [0.05, 2.9]], [[-0.3, 2.62], [0.0, 2.84], [1.72, 2.82], [1.6, 2.98], [0.05, 3.02], [-0.35, 2.72]], 2.35, 0x2a2e33, [[[2.44, 1.7], [1.63, 2.86], 0.08], [[1.05, 1.76], [0.8, 2.88], 0.05], [[0.15, 1.8], [0.0, 2.9], 0.15]], 0.11);
        two((d) => hull([[2.4, 1.12], [2.5, 1.42], [0.85, 1.78], [0.0, 2.32], [-0.45, 2.2], [-1.6, 1.85], [-2.75, 1.42], [-2.7, 1.2], [-0.5, 1.1]], 0.5, paint, 'paint', d * 1.02, 0.12, 1.3));
        two((d) => { T.box(0.03, 0.12, 0.5, d * 1.28, 1.52, 0.2, DARK, 'dark'); T.box(0.03, 0.05, 1.3, d * 1.285, 1.3, -1.4, 0x7d848b, 'galv'); });
        hull(base === kind ? [[0.1, 1.1], [0.0, 2.3], [-0.5, 2.15], [-1.7, 1.78], [-2.8, 1.36], [-2.8, 1.1]] : [[0.1, 1.1], [0.0, 2.3], [-0.3, 2.15], [-0.42, 1.5], [-2.8, 1.36], [-2.8, 1.1]], 1.6, 0x2a2e33, 'dark');
        if (base === kind) for (let k = 0; k < 5; k++) T.box(1.3, 0.04, 0.1, 0, 2.02 - k * 0.09, -0.85 - k * 0.26, 0x43494f, 'dark');
        T.limb([-0.85, 1.7, -0.7], [-0.85, 2.7, -0.62], 0.07, 0.07, 0xc3c8cd, 'metal', 8);
        two((d) => T.box(0.36, 0.13, 0.05, d * 0.9, 1.48, 2.56, 0xe9eef2, 'glass'));
        mirrors(2.35, 2.1, 2.0); lamps(3.02, 1.6, 1.8, 6); lamps(2.95, -0.22, 1.5, 4);
      }
      // the blade: a curved plate with a grid on top, wings turned forward, on two arms
      const bw = small ? 3.6 : old ? 4.2 : 5.0, z0 = zf + (small ? 1.15 : 1.35), bc = wolf ? 0x33373c : 0x23262b;
      const plate = [[z0 + 0.2, 0.05], [z0 + 0.02, 0.38], [z0, 0.72], [z0 + 0.12, 1.04], [z0 + 0.04, 1.06], [z0 - 0.09, 0.74], [z0 - 0.07, 0.36], [z0 + 0.12, 0.03]];
      hull(plate, bw, bc, 'dark'); T.box(bw, 0.07, 0.1, 0, 0.06, z0 + 0.17, old ? 0x868d94 : 0xb23a2c, 'metal');
      two((d) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(plate.map(([z, y]) => new THREE.Vector2(z - z0, y))), { depth: 0.75, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(d > 0 ? 0.75 : 0, 0, 0); g.rotateY(-d * 0.6); T.add(g, bc, 'dark', d * bw / 2, 0, z0); });
      for (let k = 0; k <= Math.round(bw / 0.28); k++) T.box(0.03, 0.34, 0.03, -bw / 2 + k * (bw / Math.round(bw / 0.28)), 1.22, z0 + 0.12, bc, 'dark'); for (const y of [1.22, 1.4]) T.box(bw, 0.04, 0.05, 0, y, z0 + 0.12, bc, 'dark');
      two((d) => { T.limb([d * 0.42, 0.72, zf - 0.3], [d * 0.62, 0.45, z0 - 0.05], 0.09, 0.08, DARK, 'dark', 6); T.limb([d * 0.3, 1.02, zf - 0.1], [d * 1.0, 0.75, z0 - 0.05], 0.05, 0.05, 0x9aa1a8, 'metal', 6); });
      T.box(1.5, 0.5, 0.18, 0, 0.55, z0 - 0.2, DARK, 'dark');
      // the tiller: a covered shaft with the comb that leaves the corduroy trailing behind it, a flap at each end
      const tw = small ? 3.9 : old ? 4.4 : 5.4, z1 = zr - 0.95, tc = old ? 0xd9a514 : wolf ? 0x2a2e33 : 0x33373c, fc = old ? 0xd9a514 : wolf ? 0xb3231c : 0x3a3f45;
      two((d) => { T.limb([d * 0.4, 0.95, zr + 0.35], [d * 0.5, 0.62, z1 + 0.1], 0.08, 0.08, DARK, 'dark', 6); T.limb([d * 0.25, 1.15, zr + 0.4], [d * 0.8, 0.66, z1 - 0.1], 0.045, 0.045, 0x9aa1a8, 'metal', 6); });
      hull([[z1 + 0.12, 0.16], [z1 + 0.1, 0.52], [z1 - 0.18, 0.66], [z1 - 0.52, 0.5], [z1 - 0.58, 0.16]], tw, tc, old ? 'paint' : 'dark');
      hull([[z1 - 0.5, 0.42], [z1 - 0.54, 0.3], [z1 - 1.42, 0.02], [z1 - 1.42, 0.08]], tw, fc, old ? 'paint' : 'dark');
      for (let k = 0; k < Math.round(tw / 0.36); k++) turned(0.05, 0.05, 0.95, 0, -0.36, (k + 0.5) * 0.36 - tw / 2, 0.27, z1 - 0.95, wolf ? 0x8a1913 : 0x16181b, 'dark');
      two((d) => T.box(0.09, 0.5, 1.3, d * (tw / 2 + 0.05), 0.3, z1 - 0.45, fc, 'paint'));
    }
    T.ball(0.1, ...G.beacon, 0xf28a18, 'glass', 1, 1.25, 1); T.limb([G.beacon[0], G.beacon[1] - 0.2, G.beacon[2]], [G.beacon[0], G.beacon[1] - 0.06, G.beacon[2]], 0.05, 0.05, DARK, 'dark', 6);
    if (base !== kind) T.add(new THREE.CylinderGeometry(0.95, 1.02, 0.2, 20), DARK, 'dark', 0, this.WINCH_AT[0] - 0.1, this.WINCH_AT[1]);      // the winch's turntable
    return T.done();
  },
  // The winch, turning on its table (the origin): the housing of the drum behind the cab, and an arm over the roof, so that the cable leaves in front of the
  // windscreen. After photos of the PistenBully 600 W and the Leitwolf at work. Points are [z, y]
  WINCH_AT: [1.5, -1.5], BOOM_TIP: [1.5, 3.95],             // [y, z] of the table on the groomer; [up, out] of the tip from the table
  boom(kind) {
    const T = new Tint(), RED = 0xc4211b, DARK = 0x1d2024, wheel = (y, z, r, c, f = 'paint') => T.add(new THREE.CylinderGeometry(r, r, 0.11, 16).rotateZ(Math.PI / 2), c, f, 0, y, z);
    const side = (P, w, c, f, x = 0, holes = []) => {
      const V = (Q) => Q.map(([z, y]) => new THREE.Vector2(z, y)), s = new THREE.Shape(V(P)); s.holes = holes.map((h) => new THREE.Path(V(h)));
      T.add(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(w / 2, 0, 0), c, f, x, 0, 0);
    };
    if (kind === 'leitwolfw') {                             // black, with a sharp bend above the cab and a red wheel at the bend and at the tip
      side([[-0.95, 0.02], [-1, 0.7], [-0.75, 1.12], [0.3, 1.16], [0.75, 0.75], [0.85, 0.02]], 1.15, 0x2a2e33, 'dark');
      for (const d of [-1, 1]) {
        side([[-0.7, 0.85], [-0.45, 1.36], [1.72, 2.44], [2.1, 2.44], [3.98, 1.7], [3.92, 1.4], [1.95, 2.06], [0.05, 1.0]], 0.07, DARK, 'dark', d * 0.2, [[[0.1, 1.28], [0.25, 1.5], [1.5, 2.12], [1.62, 2.02]], [[2.15, 2.12], [2.2, 2.26], [3.4, 1.8], [3.35, 1.72]]]);
      }
      for (const [y, z] of [[1.2, 0], [1.75, 1], [2.3, 1.9], [1.95, 2.85]]) T.box(0.42, 0.09, 0.09, 0, y, z, DARK, 'dark');
      wheel(2.12, 2.05, 0.27, RED); wheel(1.62, 3.8, 0.23, RED);
    } else {                                                 // all red, the arm an arch with openings
      side([[-0.95, 0.02], [-1.04, 0.6], [-0.95, 1.12], [-0.6, 1.48], [0, 1.58], [0.48, 1.4], [0.8, 0.98], [0.9, 0.45], [0.88, 0.02]], 1.3, RED, 'paint');
      T.box(0.95, 0.85, 0.08, 0, 0.72, -1.03, DARK, 'dark'); T.add(new THREE.CylinderGeometry(0.34, 0.34, 0.6, 14).rotateZ(Math.PI / 2), 0x8b9299, 'galv', 0, 0.72, -0.84);      // the drive, open at the back
      side([[-0.55, 1.3], [-0.38, 1.76], [0.1, 2.06], [0.75, 2.2], [1.6, 2.17], [2.8, 1.96], [3.6, 1.75], [3.96, 1.62], [3.93, 1.4], [3.3, 1.56], [2.3, 1.7], [1.2, 1.7], [0.85, 1.48], [0.5, 1.1]], 0.36, RED, 'paint', 0,
        [[[1.1, 1.84], [1.1, 2.05], [1.65, 2.04], [2.65, 1.86], [2.3, 1.81]], [[0.3, 1.62], [0.72, 2.04], [0.95, 2.05], [0.95, 1.78], [0.68, 1.56]]]);
      wheel(1.5, 3.95, 0.13, DARK, 'dark'); wheel(1.72, 3.9, 0.1, DARK, 'dark'); T.ball(0.09, 0, 1.92, 3.45, 0xe9eef2, 'glass');
    }
    return T.done();
  },
  // where the cable is hooked in: a steel post in concrete, with a loop round it. HOOK: [up, out] of the hook
  HOOK: [0.62, 0.3],
  post() {
    const T = new Tint(), [u, o] = this.HOOK;
    T.box(1.2, 0.5, 1.2, 0, -0.08, 0, 0xa3a29c, 'cloth'); T.limb([0, 0, 0], [0, 0.95, 0], 0.13, 0.13, 0x5f666c, 'galv', 10);
    [0xe8682c, 0xf2f3f4, 0xe8682c].forEach((c, k) => T.limb([0, 0.95 + k * 0.17, 0], [0, 1.12 + k * 0.17, 0], 0.13, 0.13, c, 'paint', 10));
    T.add(new THREE.TorusGeometry(0.18, 0.045, 6, 16).rotateX(Math.PI / 2), 0x2a2e33, 'dark', 0, u, 0); T.add(new THREE.TorusGeometry(0.09, 0.03, 5, 12).rotateY(Math.PI / 2), 0xb2b8be, 'metal', 0, u, o - 0.04);
    return T.done();
  },

  // ---------- spruces ----------
  // r of the vertex colour: how dark this part of the crown is; g: how much snow lies on it; b: trunk.
  spruce(tiers, seg, rnd) {
    const pos = [], col = [], v = (p, c) => { pos.push(...p); col.push(...c); };
    for (let k = 0; k < 5; k++) {                                                              // trunk
      const a = (k / 5) * 6.283, b = ((k + 1) / 5) * 6.283, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r], T = [0.8, 0, 1];
      v(p(a, 0.42, 0), T); v(p(a, 0.3, 5), T); v(p(b, 0.42, 0), T); v(p(b, 0.42, 0), T); v(p(a, 0.3, 5), T); v(p(b, 0.3, 5), T);
    }
    for (let t = 0; t < tiers; t++) {
      const u = t / (tiers - 1), R = (4.1 * Math.pow(1 - u, 0.8) + 0.5) * (0.92 + rnd() * 0.16), y = 2.6 + 17 * Math.pow(u, 0.92), up = (17 / tiers) * 1.55 + 0.9, turn = rnd() * 6.28;
      const tip = [0, y + up, 0], rim = [];
      for (let k = 0; k < seg; k++) {                                                        // branch tips stick out and droop, the gaps between lie further in and higher
        const out = k % 2 === 0, a = turn + (k / seg) * 6.283 + (rnd() - 0.5) * 0.25, r = R * (out ? 0.9 + rnd() * 0.25 : 0.55 + rnd() * 0.12);
        rim.push({ p: [Math.cos(a) * r, y - (out ? 0.12 : -0.14) * R + (rnd() - 0.5) * 0.4, Math.sin(a) * r], c: [out ? 1.15 : 0.6, out ? 0.35 + rnd() * 0.5 : 0.1, 0] });
      }
      for (let k = 0; k < seg; k++) { const a = rim[k], b = rim[(k + 1) % seg]; v(tip, [0.62, u > 0.85 ? 0.7 : 0.3, 0]); v(b.p, b.c); v(a.p, a.c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    // lit as a rounded crown rather than as flat shards
    const N = g.attributes.normal, P = g.attributes.position;
    for (let i = 0; i < N.count; i++) { const x = P.getX(i), z = P.getZ(i), l = Math.hypot(x, z) || 1, n = new THREE.Vector3(N.getX(i) + (x / l) * 0.6, N.getY(i) + 0.35, N.getZ(i) + (z / l) * 0.6).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
    return g;
  },
  laden: { value: 1 },                                                                          // how much snow the trees carry
  treeMat() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLaden = this.laden;
      sh.vertexShader = 'uniform float uLaden;\nvarying vec3 vTP;\nvarying vec2 vTS;\n' + sh.vertexShader.replace('#include <color_vertex>', `vTP = position; vTS = vec2(0.0);
#ifdef USE_INSTANCING_COLOR
  vTS = vec2(min(1.0, color.g * uLaden * (0.35 + 0.65 * fract(instanceMatrix[3].x * 0.173 + instanceMatrix[3].z * 0.311))), color.b);
  vTP += instanceMatrix[3].xyz * 0.37;
  vColor = mix(instanceColor * color.r, vec3(0.26, 0.19, 0.14), color.b);
#else
  vColor = color;
#endif`);
      // twigs: fine light and dark along the branches; the snow lies on them in clumps
      sh.fragmentShader = `varying vec3 vTP;
varying vec2 vTS;
float tH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float tN(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); vec2 o = vec2(0.0, 1.0);
  return mix(mix(mix(tH(i), tH(i + o.yxx), u.x), mix(tH(i + o.xyx), tH(i + o.yyx), u.x), u.y), mix(mix(tH(i + o.xxy), tH(i + o.yxy), u.x), mix(tH(i + o.xyy), tH(i + 1.0), u.x), u.y), u.z);
}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float near = clamp(1.3 - fwidth(vTP.y) * 2.2, 0.0, 1.0), clump = tN(vTP * vec3(1.6, 2.6, 1.6));
  diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * tN(vTP * vec3(5.0, 9.0, 5.0)), near * (1.0 - vTS.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98), mix(vTS.x * 0.8, smoothstep(0.42, 0.62, vTS.x * 0.75 + clump * 0.45), near) * (1.0 - vTS.y));`);
    };
    return m;
  },

  // ---------- buildings (added to a Parts, in the frame F: x across, y up, z towards the front) ----------
  box(P, key, F, w, h, d, x, y, z, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); P.add(key, g, F); },
  bar(P, key, F, p, q, r, seg = 6) {
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); P.add(key, g, F);
  },
  // an upright polygon [[x, y], ...] from z0 to z1
  slab(P, key, F, pts, z0, z1) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false }); g.translate(0, 0, z0); P.add(key, g, F); },
  // a window w x h centred at (u, y) on the wall whose outside is at `off` along axis dir (0 front +z, 1 right +x, 2 back, 3 left)
  window(P, F, dir, off, u, y, w, h, shutter = null, frame = 'trim') {
    const W = F.clone().multiply(new THREE.Matrix4().makeRotationY((dir * Math.PI) / 2)), B = (k, ...a) => this.box(P, k, W, ...a), t = Math.min(0.28, w * 0.1);
    B(frame, w + t * 2, h + t * 2, 0.16, u, y, off + 0.03); B('glass', w, h, 0.12, u, y, off + 0.09);
    B(frame, t * 0.7, h, 0.06, u, y, off + 0.16); if (h > 1.4) B(frame, w, t * 0.7, 0.06, u, y + h * 0.16, off + 0.16);
    B(frame, w + t * 4, t, 0.4, u, y - h / 2 - t, off + 0.16);
    if (shutter) for (const s of [-1, 1]) B(shutter, w * 0.5, h + t, 0.12, u + s * (w * 0.75 + t), y, off + 0.07);
  },
  // a railed balcony across a wall: from u0 to u1 at floor height y
  balcony(P, F, dir, off, u0, u1, y, depth = 1.6, key = 'dark', rail = 1.5) {
    const W = F.clone().multiply(new THREE.Matrix4().makeRotationY((dir * Math.PI) / 2)), B = (k, ...a) => this.box(P, k, W, ...a), L = u1 - u0, m = (u0 + u1) / 2;
    B(key, L, 0.25, depth, m, y, off + depth / 2);
    B(key, L, 0.18, 0.2, m, y + rail, off + depth - 0.1); B(key, L, 0.14, 0.12, m, y + 0.35, off + depth - 0.1);
    for (const s of [u0 + 0.08, u1 - 0.08]) { B(key, 0.16, rail, 0.16, s, y + rail / 2, off + depth - 0.1); B(key, 0.12, 0.16, depth, s, y + rail, off + depth / 2); B(key, 0.1, rail * 0.6, depth - 0.2, s, y + rail * 0.55, off + depth / 2); }
    const n = Math.round(L / 0.45); for (let k = 0; k <= n; k++) B(key, 0.24, rail - 0.4, 0.07, u0 + 0.15 + ((L - 0.3) * k) / n, y + 0.15 + rail / 2, off + depth - 0.1);
    for (let k = 0; k <= Math.max(1, Math.round(L / 6)); k++) { const u = u0 + 0.3 + ((L - 0.6) * k) / Math.max(1, Math.round(L / 6)); B(key, 0.22, 0.22, depth, u, y - 0.2, off + depth / 2); }
  },
  // A saddle roof over a w x d body whose walls end at y, ridge along z: boarded gables, thick overhanging
  // eaves on beams, a blanket of snow, a chimney. pitch: rise per metre.
  gable(P, F, w, d, y, pitch, o = {}) {
    const { over = 1.4, wall = 'wood', roof = 'roof', snow = 0.45, chimney = true, beams = true } = o, hw = w / 2, rise = hw * pitch, a = Math.atan(pitch), t = 0.35;
    this.slab(P, wall, F, [[-hw, y - 0.02], [hw, y - 0.02], [0, y + rise]], -d / 2, d / 2);
    const L = d + over * 2, sl = (hw + over) / Math.cos(a);
    for (const s of [-1, 1]) {
      const cx = (s * (hw + over)) / 2, cy = y + rise - ((hw + over) / 2) * pitch;
      this.box(P, roof, F, sl, t, L, cx, cy + t / 2 / Math.cos(a), 0, 0, -s * a);
      if (snow) this.box(P, 'snow', F, sl - 0.5, snow, L - 0.4, cx - s * 0.1, cy + (t + snow / 2) / Math.cos(a), 0, 0, -s * a);
      for (const z of [-L / 2, L / 2]) this.box(P, 'dark', F, sl, 0.55, 0.16, cx, cy + 0.1, z, 0, -s * a);          // bargeboards
      if (beams) for (const x of [hw * 0.96, hw * 0.5]) this.box(P, 'dark', F, 0.35, 0.45, L - 0.3, s * x, y + rise - x * pitch - 0.25, 0);   // purlins
    }
    if (beams) this.box(P, 'dark', F, 0.4, 0.55, L - 0.3, 0, y + rise - 0.35, 0);
    if (chimney) { const x = hw * 0.45, h = rise * 0.55 + 1.8, yb = y + rise - x * pitch; this.box(P, 'stone', F, 1.2, h, 1.2, x, yb + h / 2 - 0.4, -d * 0.18); this.box(P, 'concrete', F, 1.6, 0.25, 1.6, x, yb + h - 0.35, -d * 0.18); this.box(P, 'snow', F, 1.4, 0.3, 1.4, x, yb + h - 0.1, -d * 0.18); }
    return y + rise;
  },
  // a table with two benches; a parasol
  table(P, F, x, y, z, k = 1) { const B = (key, ...a) => this.box(P, key, F, ...a); B('wood', 1.7 * k, 0.12 * k, 0.8 * k, x, y + 0.76 * k, z); for (const s of [-1, 1]) { B('wood', 1.7 * k, 0.1 * k, 0.32 * k, x, y + 0.45 * k, z + s * 0.72 * k); B('dark', 0.1 * k, 0.76 * k, 1.5 * k, x + s * 0.6 * k, y + 0.38 * k, z); } },
  parasol(P, F, x, y, z, r, h, key) {
    this.bar(P, 'trim', F, [x, y, z], [x, y + h, z], 0.09); const g = new THREE.CylinderGeometry(0.12, r, r * 0.42, 8, 1); g.translate(x, y + h - r * 0.18, z); P.add(key, g, F);
    const v = new THREE.CylinderGeometry(r, r, 0.35, 8, 1, true); v.translate(x, y + h - r * 0.39 - 0.17, z); P.add(key, v, F); this.bar(P, 'concrete', F, [x, y, z], [x, y + 0.25, z], 0.7, 10);
  },
  finish(P, g) { P.build(g, (k) => this.M[k]); for (const m of g.children) { m.castShadow = m.material !== this.M.clear; m.receiveShadow = true; if (m.material.transparent) m.renderOrder = 4; } return g; },

  // The base lodge: a big Tyrolean house, 46 x 30 m. Stone and plaster ground floor with an arcade of tall windows and
  // the entrance, two timber storeys with balconies right across the front, a broad saddle roof under snow.
  lodge(n) {
    const g = new THREE.Group(), P = new Parts(), F = new THREE.Matrix4(), B = (k, ...a) => this.box(P, k, F, ...a), W = 46, D = 30;
    const at = (x, z) => Terrain.height(n.x + x, n.z + z) - n.y;
    let lo = 0; for (let x = -24; x <= 24; x += 4) for (let z = -16; z <= 20; z += 4) lo = Math.min(lo, at(x, z));
    B('stone', W + 1, 2.2 - lo + 1, D + 1, 0, (2.2 + lo - 1) / 2, 0);
    B('plaster', W, 5, D, 0, 4.6, 0); B('wood', W + 0.3, 5.5, D + 0.3, 0, 9.8, 0); B('wood', W + 0.3, 5.2, D + 0.3, 0, 15.1, 0);
    for (const y of [7.1, 12.5]) B('dark', W + 0.8, 0.4, D + 0.8, 0, y, 0);
    // front (+z) and back
    for (const dir of [0, 2]) for (let x = -18; x <= 18; x += 6) {
      if (dir || Math.abs(x) > 3) this.window(P, F, dir, D / 2, x, 4.6, 3.2, 3.4);
      this.window(P, F, dir, D / 2 + 0.15, x, 9.9, 2.1, 2.7, 'shutter'); this.window(P, F, dir, D / 2 + 0.15, x, 15.2, 2.1, 2.7, 'shutter');
    }
    for (const dir of [1, 3]) for (let z = -10; z <= 10; z += 5) { this.window(P, F, dir, W / 2, z, 4.6, 2.2, 2.6); this.window(P, F, dir, W / 2 + 0.15, z, 9.9, 1.8, 2.4, 'shutter'); this.window(P, F, dir, W / 2 + 0.15, z, 15.2, 1.8, 2.4, 'shutter'); }
    for (const y of [7.5, 12.9]) this.balcony(P, F, 0, D / 2 + 0.1, -W / 2, W / 2, y, 2.4);
    // the entrance: a glazed porch under its own little roof, steps
    B('dark', 8, 0.4, 3.4, 0, 6.9, D / 2 + 1.8); for (const x of [-3.6, 3.6]) B('dark', 0.5, 4.6, 0.5, x, 4.6, D / 2 + 3); B('glass', 5.2, 3.9, 0.3, 0, 4.2, D / 2 + 0.05); for (const x of [-2.6, 0, 2.6]) B('trim', 0.2, 3.9, 0.2, x, 4.2, D / 2 + 0.2);
    B('snow', 8.2, 0.35, 3.6, 0, 7.25, D / 2 + 1.8);
    for (let k = 0; k < 4; k++) B('stone', 9, 2.2 - k * 0.55 - lo, 1, 0, (2.2 - k * 0.55 + lo) / 2, D / 2 + 1 + k);
    const top = this.gable(P, F, W, D, 17.6, 0.42, { over: 2.8, snow: 0.7, chimney: false });
    for (const dir of [0, 2]) { for (const x of [-7, 0, 7]) this.window(P, F, dir, D / 2, x, 20.3, 2, 2.4, 'shutter'); this.window(P, F, dir, D / 2, 0, 24.3, 1.4, 1.3); }
    this.balcony(P, F, 0, D / 2, -11, 11, 18.2, 2);
    for (const [x, z] of [[11, -8], [-12, 5]]) { B('stone', 2, 7, 2, x, top - 3.4, z); B('concrete', 2.6, 0.35, 2.6, x, top + 0.2, z); B('snow', 2.3, 0.35, 2.3, x, top + 0.5, z); }
    for (const s of [-1, 1]) { const y = at(s * 17, D / 2 + 8); this.bar(P, 'trim', F, [s * 17, y - 1, D / 2 + 8], [s * 17, y + 14, D / 2 + 8], 0.3); B(s > 0 ? 'red' : 'pisteBlue', 0.06, 4.6, 1.7, s * 17, y + 11, D / 2 + 9); B('trim', 0.07, 1.5, 1.7, s * 17, y + 11, D / 2 + 9); }   // flags, their poles in the ground
    return this.finish(P, g);
  },

  // A chalet on a stone plinth: a plastered ground floor, timber above with a balcony on the gable, shutters.
  chalet(P, F, w, d, h, lo, look) {
    const B = (k, ...a) => this.box(P, k, F, ...a), g = h * 0.5, wood = look.dark ? 'dark' : 'wood', sh = look.red ? 'shutterRed' : 'shutter';
    B('stone', w + 0.5, 0.5 - lo + 1.5, d + 0.5, 0, (0.5 + lo - 1.5) / 2, 0); B(look.stone ? 'stone' : 'plaster', w, g, d, 0, 0.5 + g / 2, 0); B(look.plain ? 'plaster' : wood, w + 0.15, h - g, d + 0.15, 0, 0.5 + g + (h - g) / 2, 0);
    const cols = Math.max(2, Math.round(w / 3.4)), y1 = 0.5 + g * 0.55, y2 = 0.5 + g + (h - g) * 0.52;
    for (const dir of [0, 2]) for (let k = 0; k < cols; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / cols;
      if (dir || k !== (cols >> 1)) this.window(P, F, dir, d / 2, x, y1, 1.1, 1.25, sh);
      this.window(P, F, dir, d / 2 + 0.08, x, y2, 1.1, 1.3, sh);
    }
    const dx = -w / 2 + (w * ((cols >> 1) + 0.5)) / cols; B('dark', 1.5, 2.3, 0.16, dx, 1.65, d / 2 + 0.05); B('trim', 1.9, 0.18, 0.3, dx, 2.9, d / 2 + 0.1);
    for (const dir of [1, 3]) for (const z of [-d * 0.24, d * 0.24]) { this.window(P, F, dir, w / 2, z, y1, 1.0, 1.15, sh); this.window(P, F, dir, w / 2 + 0.08, z, y2, 1.0, 1.15, sh); }
    this.balcony(P, F, 0, d / 2 + 0.05, -w / 2, w / 2, 0.5 + g + 0.1, 1.3, wood === 'dark' ? 'wood' : 'dark', 1.0);
    this.gable(P, F, w, d, 0.5 + h, 0.45 + look.pitch, { over: 1.3, wall: look.plain ? 'wood' : wood, snow: 0.45 });
    this.window(P, F, 0, d / 2, 0, 0.5 + h + w * 0.1, 0.9, 0.9);
    if (look.logs) B('log', 0.8, 1.6, 3.2, w / 2 + 0.6, 0.9, 0);                                  // firewood along the wall
  },
  // A village church: white nave with tall arched windows and a steep slate roof; the tower in front with a clock,
  // belfry openings and a slim spire with a gilded ball and cross.
  church(P, F, lo) {
    const B = (k, ...a) => this.box(P, k, F, ...a), arch = (W, off, u, y, w, h) => { const pts = [[u - w / 2, y], [u + w / 2, y]]; for (let k = 0; k <= 8; k++) pts.push([u + (Math.cos((k / 8) * Math.PI) * w) / 2, y + h + (Math.sin((k / 8) * Math.PI) * w) / 2]);
      const c = [u, y + h * 0.6], big = pts.map(([x, yy]) => [c[0] + (x - c[0]) * 1.35, c[1] + (yy - c[1]) * 1.13]); this.slab(P, 'trim', W, big, off - 0.2, off + 0.06); this.slab(P, 'glass', W, pts, off - 0.2, off + 0.1); };
    const side = (dir) => F.clone().multiply(new THREE.Matrix4().makeRotationY((dir * Math.PI) / 2));
    B('stone', 13, 1.2 - lo + 1, 23, 0, (1.2 + lo - 1) / 2, 0); B('plaster', 12, 10, 22, 0, 5.6, 0);
    this.gable(P, F, 12, 22, 10.6, 1.15, { over: 0.7, wall: 'plaster', roof: 'slate', snow: 0, chimney: false, beams: false });
    for (const d of [1, 3]) for (const z of [-7.5, -2.5, 2.5, 7.5]) { arch(side(d), 6, z, 3.2, 1.3, 3.4); this.box(P, 'plaster', side(d), 0.8, 7, 0.9, z + 2.5, 4.4, 6.3); }
    const z = 14, S = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, z)), sd = (d) => S.clone().multiply(new THREE.Matrix4().makeRotationY((d * Math.PI) / 2));
    this.box(P, 'stone', S, 7, 1.4 - lo + 1, 7, 0, (1.4 + lo - 1) / 2, 0); this.box(P, 'plaster', S, 6, 24, 6, 0, 12.6, 0);
    for (const y of [9.5, 17.8, 24.4]) this.box(P, 'trim', S, 6.5, 0.35, 6.5, 0, y, 0);
    for (let d = 0; d < 4; d++) {
      for (const u of [-1.1, 1.1]) arch(sd(d), 3, u, 19, 1.2, 2.6);                                              // belfry
      const f = new THREE.CylinderGeometry(1.25, 1.25, 0.16, 24); f.rotateX(Math.PI / 2); f.translate(0, 15.2, 3.05); P.add('trim', f, sd(d));
      this.box(P, 'black', sd(d), 0.12, 1.0, 0.06, 0, 15.6, 3.16); this.box(P, 'black', sd(d), 0.7, 0.12, 0.06, 0.3, 15.2, 3.16);
      this.slab(P, 'plaster', sd(d), [[-3, 24.5], [3, 24.5], [0, 28]], 2.6, 3);
    }
    arch(S, 3, 0, 1.4, 1.9, 2.6); arch(S, 3, 0, 10.6, 0.9, 1.8);
    const sp = new THREE.CylinderGeometry(0.12, 3.5, 15, 8, 1); sp.rotateY(Math.PI / 8); sp.translate(0, 32, 0); P.add('slate', sp, S);
    this.ball(P, 'gold', S, 0.42, 0, 39.8, 0); this.box(P, 'gold', S, 0.16, 2, 0.16, 0, 41, 0); this.box(P, 'gold', S, 1.1, 0.16, 0.16, 0, 41.3, 0);
  },
  ball(P, key, F, r, x, y, z) { const g = new THREE.SphereGeometry(r, 12, 9); g.translate(x, y, z); P.add(key, g, F); },
  fountain(P, F) {
    const c = (k, rt, rb, h, y, seg = 8) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(0, y + h / 2, 0); P.add(k, g, F); };
    c('stone', 2.7, 2.8, 1, 0); c('snow', 2.35, 2.35, 0.1, 0.95); c('stone', 0.45, 0.6, 2.4, 0.9); c('stone', 1.1, 0.5, 0.4, 2.4); c('stone', 0.25, 0.35, 1.1, 2.8); this.ball(P, 'gold', F, 0.3, 0, 4.1, 0);
  },

  // the end of a run or a crossing: a signpost beside it
  runEnd() {
    const P = new Parts(), F = new THREE.Matrix4(), B = (k, ...a) => this.box(P, k, F, ...a);
    this.bar(P, 'dark', F, [8, -4, 0], [8, 7.6, 0], 0.16);
    for (const [k, y, r] of [['pisteBlue', 6.8, 0.3], ['pisteRed', 5.9, -0.5], ['trim', 5, 1.2]]) {
      const W = F.clone().multiply(new THREE.Matrix4().makeTranslation(8, y, 0)).multiply(new THREE.Matrix4().makeRotationY(r));
      this.slab(P, k, W, [[-0.4, -0.35], [2.6, -0.35], [3.1, 0], [2.6, 0.35], [-0.4, 0.35]], 0.12, 0.24);
    }
    this.bar(P, 'pisteRed', F, [8, 7.6, 0], [8, 8.2, 0], 0.16); B('snow', 0.5, 0.2, 0.5, 8, 8.3, 0);
    return this.finish(P, new THREE.Group());
  },

  // the terrace in front (+z) of a hut or restaurant: a boarded deck on posts, a railing, tables and parasols
  terrace(P, F, w, z0, td, drop, tables, umbrella) {
    const B = (k, ...a) => this.box(P, k, F, ...a), zc = z0 + td / 2, y = 1.5;
    B('deck', w, 0.35, td, 0, y - 0.17, zc); B('dark', w, 0.5, 0.35, 0, y - 0.55, z0 + td - 0.2);
    for (let x = -w / 2 + 0.6; x <= w / 2; x += (w - 1.2) / Math.round(w / 6)) for (const z of [z0 + td - 0.5, zc]) B('dark', 0.4, 2 + drop, 0.4, x, y - 0.4 - (2 + drop) / 2, z);
    const rail = (x0, za, x1, zb) => {
      const L = Math.hypot(x1 - x0, zb - za), n = Math.max(1, Math.round(L / 2.4));
      for (let k = 0; k <= n; k++) B('dark', 0.18, 1.9, 0.18, x0 + ((x1 - x0) * k) / n, y + 0.95, za + ((zb - za) * k) / n);
      for (const h of [0.7, 1.25]) B('wood', Math.max(0.1, Math.abs(x1 - x0)), 0.16, Math.max(0.1, Math.abs(zb - za)), (x0 + x1) / 2, y + h, (za + zb) / 2);
      B('dark', Math.max(0.28, Math.abs(x1 - x0)), 0.12, Math.max(0.28, Math.abs(zb - za)), (x0 + x1) / 2, y + 1.9, (za + zb) / 2);
    };
    rail(-w / 2, z0 + td - 0.15, w / 2, z0 + td - 0.15); rail(-w / 2, z0 + 0.4, -w / 2, z0 + td); rail(w / 2, z0 + 0.4, w / 2, z0 + td - 4);
    for (let r = 0; r < 2; r++) for (let k = 0; k < tables; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / tables, z = z0 + td * (r ? 0.75 : 0.32);
      this.table(P, F, x, y, z, 2);
      if ((k + r) % 2 === 0) this.parasol(P, F, x, y, z, 2.7, 6, umbrella[(k + r) % umbrella.length]);
    }
  },
  // an old alpine hut
  hut(P, F, T, drop) {
    const B = (k, ...a) => this.box(P, k, F, ...a), W = T.w, D = T.d, F2 = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -2));
    const b = (k, ...a) => this.box(P, k, F2, ...a);
    b('stone', W + 0.8, 3.4 + drop + 1, D + 0.8, 0, (3.4 - drop - 1) / 2, 0); b('log', W, 6.6, D, 0, 6.5, 0);
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) for (let y = 3.8; y < 9.6; y += 0.75) b('dark', 0.9, 0.42, 0.42, x, y, z);        // log ends at the corners
    for (const x of [-7.6, -3.8, 3.8, 7.6]) this.window(P, F2, 0, D / 2, x, 6, 1.7, 2.1, 'shutterRed');
    b('dark', 2.4, 4, 0.2, 0, 4.4, D / 2 + 0.05); b('trim', 1.3, 1.2, 0.1, 0, 5.4, D / 2 + 0.16); b('dark', 5, 0.3, 2.4, 0, 7.4, D / 2 + 1.1); b('snow', 5, 0.3, 2.4, 0, 7.7, D / 2 + 1.1);
    for (const d of [1, 3]) for (const z of [-4, 1, 5]) this.window(P, F2, d, W / 2, z, 6, 1.6, 1.9, 'shutterRed');
    for (const x of [-6, 0, 6]) this.window(P, F2, 2, D / 2, x, 6, 1.6, 1.9, 'shutterRed');
    this.gable(P, F2, W, D, 9.8, 0.55, { over: 2, snow: 0.6, wall: 'wood' });
    for (const x of [-3, 3]) this.window(P, F2, 0, D / 2, x, 11.6, 1.5, 1.8, 'shutterRed');
    this.balcony(P, F2, 0, D / 2, -6.5, 6.5, 10.1, 1.5, 'dark', 1.2);
    b('dark', 7, 1.3, 0.25, 0, 14.2, D / 2 + 0.2); b('gold', 5.4, 0.28, 0.1, 0, 14.4, D / 2 + 0.36); b('gold', 3.6, 0.18, 0.1, 0, 13.95, D / 2 + 0.36);      // name board
    for (let k = 0; k < 4; k++) b('log', 1, 1.8, 2.2, W / 2 + 0.7, 3.6, -5.5 + k * 2.3);
    this.terrace(P, F, W + 4, D / 2 - 2, T.td, drop, 4, ['red', 'white']);
    this.bar(P, 'trim', F, [W / 2 + 1, 1, D / 2 + 8], [W / 2 + 1, 13, D / 2 + 8], 0.12); B('red', 0.06, 0.6, 2.6, W / 2 + 1, 12.3, D / 2 + 9.4); B('white', 0.07, 0.6, 2.6, W / 2 + 1, 11.7, D / 2 + 9.4); B('red', 0.06, 0.6, 2.6, W / 2 + 1, 11.1, D / 2 + 9.4);
  },
  // a modern panorama restaurant: glass front between slim timber fins, a cantilevered roof with solar panels
  restaurant(P, F, T, drop) {
    const W = T.w, D = T.d, F2 = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -2)), b = (k, ...a) => this.box(P, k, F2, ...a);
    b('concrete', W + 1, 2.4 + drop + 1, D + 1, 0, (1.6 - drop - 1.8) / 2, 0);
    b('stone', W, 6, D * 0.55, 0, 4.4, -D * 0.225); b('wood', W, 5.6, D * 0.55, 0, 10.5, -D * 0.225);
    b('glass', W - 0.8, 5.8, D * 0.45, 0, 4.4, D * 0.27); b('glass', W - 0.8, 5.3, D * 0.45, 0, 10.4, D * 0.27);
    b('dark', W + 0.6, 0.6, D + 0.6, 0, 7.5, 0); b('deck', W + 0.6, 0.3, 3.4, 0, 7.6, D / 2 + 1.6);
    for (let x = -W / 2 + 0.3; x <= W / 2; x += (W - 0.6) / 14) { b('wood', 0.28, 11.8, 0.7, x, 7.4, D / 2 + 0.15); }
    for (const s of [-1, 1]) for (let z = D * 0.05; z <= D / 2; z += D * 0.11) b('wood', 0.6, 11.8, 0.28, (s * W) / 2, 7.4, z);
    b('clear', W + 0.4, 1.4, 0.1, 0, 8.6, D / 2 + 3.2); b('steel', W + 0.5, 0.12, 0.18, 0, 9.35, D / 2 + 3.2); for (let x = -W / 2; x <= W / 2 + 0.1; x += W / 10) b('steel', 0.12, 1.7, 0.12, x, 8.5, D / 2 + 3.2);
    for (const x of [-15, -9, 9, 15]) this.window(P, F2, 2, D / 2, x, 10.5, 2.6, 2.4, null, 'dark'); for (const d of [1, 3]) for (const z of [-9, -4]) this.window(P, F2, d, W / 2, z, 10.5, 2.2, 2.4, null, 'dark');
    // the roof: one slope rising towards the view, deep eaves
    const a = -0.07; b('dark', W + 5, 0.9, D + 7, 0, 14.6, 1, a); b('wood', W + 4.4, 0.2, D + 6.4, 0, 14.1, 1, a); b('snow', W + 4.4, 0.6, D + 6.4, 0, 15.3, 1, a);
    for (let x = -W / 2 + 4; x < W / 2 - 2; x += 5.4) b('glass', 4.6, 0.2, 6.5, x, 16.3, -4, 0.35);
    b('steel', 2.2, 3, 2.2, W * 0.32, 16.6, -9); b('galv', 2.8, 0.3, 2.8, W * 0.32, 18.2, -9); b('concrete', 5, 3, 4, -W * 0.3, 16.5, -9); b('snow', 5.2, 0.4, 4.2, -W * 0.3, 18.1, -9);
    b('glass', 5, 4.4, 0.3, 0, 3.8, D / 2 + 0.6); for (const x of [-2.5, 0, 2.5]) b('steel', 0.18, 4.4, 0.2, x, 3.8, D / 2 + 0.8);
    this.terrace(P, F, W + 4, D / 2 - 2, T.td, drop, 7, ['white', 'red', 'white']);
  },
  // viewing platform: a concrete anchor block in the slope, a grated steel deck running out from it over the drop on raking
  // struts, glass balustrade between steel posts, coin telescopes at the rail, a panorama board
  platform(P, F, T, drop) {
    const B = (k, ...a) => this.box(P, k, F, ...a), W = T.w, D = T.d, z0 = -D / 2 - 2, z1 = D / 2 - 2 + T.td, L = z1 - z0, y = 2.2, h = 9 + drop * 0.6;                                                   // (deep enough to end in the ground)
    B('concrete', W * 0.7, h, 5, 0, y - h / 2, z0 + 2.5);
    B('deck', W, 0.16, L, 0, y + 0.18, (z0 + z1) / 2); B('steel', W, 0.24, L, 0, y - 0.02, (z0 + z1) / 2);
    for (const x of [-W * 0.42, -W * 0.14, W * 0.14, W * 0.42]) { B('steel', 0.4, 0.8, L, x, y - 0.5, (z0 + z1) / 2); B('steel', 0.6, 0.1, L, x, y - 0.92, (z0 + z1) / 2); }
    for (let z = z0 + 1; z < z1; z += 2.4) B('steel', W, 0.3, 0.22, 0, y - 0.35, z);
    const zb = z0 + L * 0.3, dy = y + drop * 0.3 + 1;
    for (const s of [-1, 1]) {
      const x = s * (W / 2 - 1.2); this.bar(P, 'steel', F, [x, y - 0.8, z1 - 1.5], [x, y - 0.8 - (dy - 0.8) * 2.2, z1 - 1.5 - (z1 - 1.5 - zb) * 1.35], 0.32, 10); this.bar(P, 'steel', F, [x, y - 0.8, (z1 + zb) / 2 + 1], [x, y - 0.8 - (dy - 0.8) * 0.9, z1 - 1.5 - (z1 - 1.5 - zb) * 0.55], 0.16, 8);
      B('clear', 0.08, 1.7, L - 4.2, s * (W / 2 - 0.1), y + 1.25, (z0 + 4 + z1) / 2); B('galv', 0.3, 0.14, L - 4, s * (W / 2 - 0.1), y + 2.15, (z0 + 4 + z1) / 2);
      for (let z = z0 + 4; z <= z1; z += (L - 4.1) / 5) B('steel', 0.14, 2, 0.16, s * (W / 2 - 0.02), y + 1.1, z);
    }
    this.bar(P, 'steel', F, [-(W / 2 - 1.2), y - 0.8 - (dy - 0.8) * 0.81, z1 - 1.5 - (z1 - 1.5 - zb) * 0.5], [W / 2 - 1.2, y - 0.8 - (dy - 0.8) * 0.81, z1 - 1.5 - (z1 - 1.5 - zb) * 0.5], 0.16, 8);
    B('clear', W, 1.7, 0.08, 0, y + 1.25, z1 - 0.1); B('galv', W, 0.14, 0.3, 0, y + 2.15, z1 - 0.1); for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 6) B('steel', 0.16, 2, 0.14, x, y + 1.1, z1 - 0.02);
    for (const x of [-W / 4, W / 4]) {
      this.bar(P, 'steel', F, [x, y + 0.2, z1 - 1.2], [x, y + 2.6, z1 - 1.2], 0.12, 8); this.bar(P, 'galv', F, [x, y + 0.2, z1 - 1.2], [x, y + 0.35, z1 - 1.2], 0.45, 12);
      this.bar(P, 'galv', F, [x, y + 2.95, z1 - 2], [x, y + 2.7, z1 - 0.7], 0.3, 12); this.bar(P, 'black', F, [x, y + 2.72, z1 - 0.8], [x, y + 2.66, z1 - 0.5], 0.33, 12); B('galv', 0.5, 0.5, 0.4, x, y + 2.5, z1 - 1.2);
    }
    this.bar(P, 'steel', F, [-0.9, y, z1 - 1], [-0.9, y + 2.4, z1 - 1], 0.07); this.bar(P, 'steel', F, [0.9, y, z1 - 1], [0.9, y + 2.4, z1 - 1], 0.07); B('trim', 2.4, 0.08, 1, 0, y + 2.6, z1 - 0.9, 0.5); // panorama board
    this.bar(P, 'trim', F, [W / 2 - 0.6, y, z0 + 4.5], [W / 2 - 0.6, y + 9, z0 + 4.5], 0.1); for (const [k, q] of [['red', 0], ['white', 0.6], ['red', 1.2]]) B(k, 0.05, 0.6, 2.7, W / 2 - 0.6, y + 7.4 + q, z0 + 5.9);
  },
};
