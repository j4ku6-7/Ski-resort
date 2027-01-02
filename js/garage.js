'use strict';
// The garage: every pylon, curve pylon, chair and cabin of the game in 3D on a turntable. It is a page of its own (garage.html),
// shown over the game: it builds its lifts on a small flat map in a world of its own, so the resort being played is never touched.

const Garage = {
  MAP: { key: 'garage', name: 'Garage', region: '', level: 'Easy', w: 150, h: 60, cell: 10, minH: 1000, scale: 0.1, treeline: 0, glacier: 9000, treeCell: 20, treeBase: 0, vertical: 1,
    grades: { blue: 0.2, red: 0.3, black: 0.5, cliff: 0.9 }, places: [] },
  tab: 'pylons', color: null,

  // what stands in it, straight from the game's own lists: { tab: [{ name, items: [{ id, name, sub, desc, type, … }] }] }
  groups() {
    const pylons = [], curves = [], cars = new Map(), kind = (T) => (T.kind === 'surface' ? 'Surface lifts' : T.kind === 'tram' ? 'Tramways' : T.enclosed ? 'Gondolas' : 'Chairs');
    for (const [type, T] of Object.entries(LIFT_TYPES)) {
      const row = (pylon, split) => ({ id: `${type}/${pylon}`, kind: 'pylon', type, pylon, split, name: Lifts.pylonName(T, pylon), desc: PYLONS[pylon].desc, sub: split ? 'way up of a split lift' : `up to ${Math.round(Lifts.maxPylonH(T, pylon) * Lifts.hScale(T))} m` });
      const rows = [...T.pylons.map((k) => row(k)), ...(T.model === 'tbar' && !T.twin ? SPLIT_PYLONS.map((k) => row(k, true)) : [])];
      if (rows.length) pylons.push({ name: T.name, items: rows });
      if (T.bends) curves.push({ name: T.name, items: Object.entries(Lifts.bendsOf(T)).map(([k, b]) => ({ id: `${type}/bend/${k}`, kind: 'curve', type, bend: k, name: b.name, desc: b.desc, sub: `turns up to ${Lifts.maxBend(T, k)}°` })) });
      if (!T.model) continue;
      const seen = new Set();
      for (const [style, name] of [[null, ''], ...Object.entries(Lifts.stylesOf(T))]) {
        const model = Lifts.carModel({ T, type, opt: { station: style }, profileP: {} });
        if (seen.has(model)) continue;
        seen.add(model);
        if (!cars.has(kind(T))) cars.set(kind(T), []);
        cars.get(kind(T)).push({ id: `${type}/car/${model}`, kind: 'car', type, style, name: T.name + (seen.size > 1 ? ` · ${name}` : ''), desc: T.desc, sub: `${T.seats} ${T.seats > 1 ? 'people' : 'person'}` });
      }
    }
    return { pylons, curves, cars: [...cars].map(([name, items]) => ({ name, items })) };
  },

  // the garage's own flat world
  world() {
    const M = this.MAP;
    Terrain.load({ ...M, heights: btoa('\xe8\x03'.repeat(M.w * M.h)) });
    const scene = this.scene = new THREE.Scene();
    Terrain.buildMesh(); Terrain.buildTrees();
    Labels.items.clear(); Labels.init(document.createElement('div'));
    Game.init(Terrain.map, scene);
    Object.assign(Game, { money: 1e12, time: 12 * 3600, paused: true, gale: () => 0 });
  },
  lift(type, a, b) {
    const p = Net.liftPlan(type, a, b);
    if (!p.T || !p.a || !p.b) throw new Error(`${type}: ${p.msg}`);
    return Net.buildLift(p, true);
  },

  // Builds the lift an item belongs to and says what of it to show: { at: the middle on the ground, yaw, half: [along, across], top, l }
  place(item) {
    for (const l of [...Net.lifts]) if (Net.lifts.includes(l)) Net.remove(l);
    const T = LIFT_TYPES[item.type], z = Terrain.D / 2, len = T.kind === 'surface' ? 300 : 700, k = Lifts.scale(T), end = (x) => ({ x, z });
    let l = this.lift(item.type, end(200), end(200 + len));
    if (item.kind === 'curve' || item.split) {
      const style = item.bend || 'split', t = (-Math.min(20, Lifts.maxBend(T, style) - 1) * Math.PI) / 180, B = { x: l.b.x, z: l.b.z, node: l.b };
      this.lift(item.type, B, { x: B.x + Math.cos(t) * 200, z: B.z + Math.sin(t) * 200 });
      Lifts.setBend(l, style);
    }
    if (this.color != null) Net.recolorLift(l, this.color);
    const look = (p, half, top) => ({ at: p, yaw: Math.atan2(l.dir.ux, l.dir.uz), half, top, l });
    if (item.kind === 'curve') return look({ x: l.b.x, z: l.b.z }, [10, 10], (Lifts.stationH(T) + (item.bend === 'whirl' && T.model === 'tbar' ? 27 : 6)) * k);
    if (item.kind === 'car') return this.carOn(l, item, look);
    const s0 = l.len / 2, per = PYLONS[item.pylon].perPylon, auto = l.profileP.prof.slice(1, -1).filter((p) => !p.mouth);
    const mid = auto.length ? auto.reduce((a, b) => (Math.abs(b.s - s0) < Math.abs(a.s - s0) ? b : a)) : { s: s0 };
    if (per || !auto.length) {
      const others = auto.filter((p) => p !== mid && Math.abs(p.s - mid.s) > 40).map((p) => ({ s: p.s, h: p.y - l.profileP.ground(p.s) }));
      Net.setTowers(l, [...others, { s: mid.s, h: auto.length ? mid.y - l.profileP.ground(mid.s) : T.towerH * k, ...(per ? { type: item.pylon } : {}) }].sort((a, b) => a.s - b.s));
    }
    if (!per) { const r = Net.setPylonStyle(l, item.pylon); if (!r.ok) throw new Error(r.msg); }
    const now = l.profileP.prof.slice(1, -1), p = now.reduce((a, b) => (Math.abs(b.s - mid.s) < Math.abs(a.s - mid.s) ? b : a)), s = p.foot != null ? p.foot : p.s;
    const big = Math.max(T.gauge, ...(T.ropes || [0]).map((o) => T.gauge + Math.abs(o))) * k, along = ['y', 'twin'].includes(item.pylon) ? 17 : T.kind === 'surface' ? 4 : T.big || T.kind === 'tram' ? 13 : 8;
    return look({ x: l.a.x + l.dir.ux * s, z: l.a.z + l.dir.uz * s }, [along, big + 7], p.y - Terrain.height(l.a.x, l.a.z) + 3);
  },
  // one carrier of lift l hanging free between two pylons
  carOn(l, item, look) {
    const T = l.T;
    if (T.model === 'poma') Lifts.setStyle(l, 'modern');                  // (its platters are on the rope all the time)
    else if (item.style) Lifts.setStyle(l, item.style);
    l.opt.open = true;
    if (T.kind === 'tram') { l.trips = 1; l.next = Lifts.tripTime(l); l.clock = (0.35 * l.upPath.length) / Lifts.speed(l); }
    Lifts.eye = null; Game.render();
    const body = Game.carMeshes[Lifts.carModel(l)], M = new THREE.Matrix4(), p = new THREE.Vector3(), masts = [...l.profileP.prof.map((q) => q.s)];
    let best = null;
    for (let i = 0; i < body.count; i++) {
      body.getMatrixAt(i, M); p.setFromMatrixPosition(M);
      const aside = (p.x - l.a.x) * l.dir.px + (p.z - l.a.z) * l.dir.pz;
      if (T.model === 'poma' && (T.dual ? Math.abs(aside) < (T.gauge + T.ropes[1] / 2) * Lifts.scale(T) : aside > 0)) continue;      // (reeled in, on its way back)
      const s = (p.x - l.a.x) * l.dir.ux + (p.z - l.a.z) * l.dir.uz, free = Math.min(...masts.map((m) => Math.abs(m - s)));
      if (!best || free > best.free + 0.01) best = { free, x: p.x, y: p.y, z: p.z };
    }
    if (!best) throw new Error(`${item.id}: no carrier on the rope`);
    const half = T.kind === 'tram' || T.big ? [7, 4] : [2.4, T.kind === 'surface' ? 1.1 : 3];
    // its size: everything of it that hangs there
    const box = new THREE.Box3(), one = new THREE.Box3();
    for (const m of Object.values(Game.carMeshes)) for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, M); p.setFromMatrixPosition(M);
      if (Math.hypot(p.x - best.x, p.z - best.z) > half[1]) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(one.copy(m.geometry.boundingBox).applyMatrix4(M));
    }
    return { ...look({ x: best.x, z: best.z }, half, best.y - box.min.y + 1.2), floor: box.min.y - 0.15, size: box.getSize(new THREE.Vector3()) };
  },
};

// the page itself
if (document.getElementById && document.getElementById('gar-canvas')) {
  const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), LIST = Garage.groups(), pick = {};
  const renderer = new THREE.WebGLRenderer({ canvas: $('#gar-canvas'), antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.autoClear = false; Looks.exposure(renderer);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.3, 3000), controls = new THREE.OrbitControls(camera, renderer.domElement), stage = new THREE.Scene();
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, enablePan: false, autoRotateSpeed: 1.2 });
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  Garage.world();
  const env = Looks.environment(renderer);
  for (const s of [stage, Garage.scene]) {
    const sun = new THREE.DirectionalLight(0xfff1dc, 0.85); sun.position.set(30, 60, 20);
    s.add(new THREE.HemisphereLight(0xe6f1ff, 0x7d828c, 0.7), sun); s.environment = env;
  }
  stage.background = new THREE.Color(0xd5e2ee);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 72), new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.95 })); stage.add(floor);
  let cut = [], dirty = true;

  const show = (item) => {
    pick[Garage.tab] = item.id;
    for (const b of document.querySelectorAll('#gar-list button')) { const on = b.dataset.id === item.id; b.classList.toggle('on', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    let v;
    try { v = Garage.place(item); } catch (e) { console.error(e); $('#gar-info').textContent = `“${item.name}” can't be shown.`; return; }
    Lifts.eye = null; Game.render();
    if (item.kind !== 'car') for (const m of Object.values(Game.carMeshes)) m.count = 0;      // (the edge of the picture would cut them in half)
    for (const l of Net.lifts) { l.vis.traverse((m) => { if (m.userData.track) m.visible = false; }); if (l.track) l.vis.children.slice(1).forEach((c) => { c.visible = false; }); }
    for (const n of Net.nodes) if (n.vis) n.vis.visible = false;
    const y = v.floor != null ? v.floor : Terrain.height(v.at.x, v.at.z), R = Math.hypot(...v.half) * (item.kind === 'car' ? 0.9 : 1);
    const u = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)), w = new THREE.Vector3(u.z, 0, -u.x), c = new THREE.Vector3(v.at.x, y, v.at.z);
    cut = [[u, v.half[0]], [w, v.half[1]]].flatMap(([d, h]) => [new THREE.Plane(d.clone(), h - d.dot(c)), new THREE.Plane(d.clone().negate(), h + d.dot(c))]);
    floor.position.set(c.x, y - 0.13, c.z); floor.scale.set(R, 1, R);
    // the camera: far enough to see all its height, and its width on a narrow phone, leaving room for the boxes
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), D = Math.max((v.top * 0.72) / tan + (item.kind === 'curve' ? R * 0.75 : 0), (R * (item.kind === 'curve' ? 0.6 : 0.95)) / (tan * Math.max(0.3, camera.aspect)), 5);
    controls.target.set(c.x, y + v.top * 0.48, c.z);
    camera.position.set(c.x - u.x * D * 0.8 + w.x * D * 0.55, y + v.top * 0.48 + D * 0.18, c.z - u.z * D * 0.8 + w.z * D * 0.55);
    controls.minDistance = D * 0.2; controls.maxDistance = D * 2.5; controls.autoRotate = true;
    info(item, v); dirty = true;
  };

  const info = (item, v) => {
    const T = LIFT_TYPES[item.type], k = Lifts.scale(T), m1 = (n) => `${n.toFixed(1)} m`, row = (a, b) => `<span>${a}</span><b>${b}</b>`;
    const rows = item.kind === 'car' ? [row('Carries', `${T.seats} ${T.seats > 1 ? 'people' : 'person'}`), row('Height with its hanger', m1(v.size.y)), row('Speed', `${T.speed} m/s`), row('Runs in gusts up to', T.windMax > 900 ? 'any' : `${T.windMax} km/h`)]
      : item.kind === 'curve' ? [row('Turns the line by up to', `${Lifts.maxBend(T, item.bend)}°`), row('A new bend costs', money(T.bendCost))]
      : [row('Can be up to', `${Math.round(Lifts.maxPylonH(T, item.pylon) * Lifts.hScale(T))} m tall`), row('Price at standard height', money(Lifts.towerPrice(T, T.towerH, item.pylon)))];
    $('#gar-info').innerHTML = `<h3>${esc(item.name)}</h3><div class="gar-grid">${rows.join('')}</div><p>${esc(item.desc || '')}</p>` +
      (item.kind === 'car' ? `<div class="gar-colors">${LIFT_COLORS.map((c) => { const h = '#' + c.toString(16).padStart(6, '0'); return `<button data-c="${c}" class="${c === (Garage.color != null ? Garage.color : T.color) ? 'on' : ''}" style="background:${h}" aria-label="Colour ${h}"></button>`; }).join('')}</div>` : '');
    for (const b of document.querySelectorAll('.gar-colors button')) b.onclick = () => { Garage.color = +b.dataset.c; const at = camera.position.clone(), turn = controls.autoRotate; show(item); camera.position.copy(at); controls.autoRotate = turn; };
  };

  const list = () => {
    for (const b of document.querySelectorAll('#gar-tabs button')) b.classList.toggle('on', b.dataset.tab === Garage.tab);
    const G = LIST[Garage.tab], all = G.flatMap((g) => g.items), item = all.find((i) => i.id === pick[Garage.tab]) || all[0], g = G.find((x) => x.items.includes(item));
    $('#gar-group').innerHTML = G.map((x, i) => `<option value="${i}"${x === g ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    $('#gar-list').innerHTML = g.items.map((i) => `<button data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${esc(i.sub)}</span></button>`).join('');
    for (const b of document.querySelectorAll('#gar-list button')) b.onclick = () => show(all.find((i) => i.id === b.dataset.id));
    show(item);
  };
  $('#gar-group').onchange = (e) => { pick[Garage.tab] = LIST[Garage.tab][+e.target.value].items[0].id; list(); };
  for (const b of document.querySelectorAll('#gar-tabs button')) b.onclick = () => { Garage.tab = b.dataset.tab; list(); };
  const close = () => parent.postMessage('close-garage', '*');
  $('#gar-close').onclick = close; addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); dirty = true; };
  addEventListener('resize', size); controls.addEventListener('change', () => { dirty = true; });
  size(); list();
  const frame = () => {
    requestAnimationFrame(frame);
    const up = controls.target.y - floor.position.y - 0.6;      // the camera stays above the ground, however near or far it is
    controls.maxPolarAngle = Math.acos(clamp(-up / camera.position.distanceTo(controls.target), -1, 0)); controls.update();
    if (!dirty) return;                                   // (nothing moved: no battery spent)
    dirty = false; renderer.clear();
    renderer.clippingPlanes = []; renderer.render(stage, camera);
    renderer.clippingPlanes = cut; renderer.render(Garage.scene, camera);
  };
  frame();
}
