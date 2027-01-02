'use strict';
// Lift/run network + skier simulation.

const LYING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.1);   // how a hanging platter lies
const TIME_SCALE = 30;                 // world seconds per real second at 1x
const TRAM_ACCEL = 0.8;                // m/s², a tramway's cabins starting and braking
const DAY_START = 8.5 * 3600, LAST_ARRIVAL = 14.5 * 3600, DAY_END = 16.5 * 3600;
const SNAP = 25 /* how near an end must come to something to join it, m at most */, WALK = 220 /* the longest footpath, m */, RUN_WIDTH = 34, RUN_COST_PER_M = 25, RUN_OP_PER_M = 1.8;
const FIXED_OP = 3000;                 // lodges, staff, ticket office per day
const TREE_COST = 85;                  // felling + hauling one tree
const EARTH_COST = 0.5;                // € per m³ of cut-and-fill
const RUN_WIDTHS = [16, 60];              // how narrow and wide a run can be (m); RUN_WIDTH is the usual one, and what prices per metre are for
const RUN_DEG = [13, 20, 31];            // steepest a shaped blue, red and black run gets (degrees), a little under the colours' limits
const LEAN = 0.12;                       // how much a shaped run may lean sideways with the hill (rise per metre across)
const BANK_SLOPE = 0.9, BANK_REACH = 60; // banks beside earthworks: rise/run (42°), and how far out they may go (m; further for big brushes)
const earthOp = (pts, half) => ({ pts: pts.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2) })), half: +half.toFixed(1), margin: Math.max(BANK_REACH, Math.round(half * 2)), bank: BANK_SLOPE });
// Bridges carry a run over a gorge: one is built where the ground would make skiers climb BRIDGE_DIP m or more.
// Shaping fills up gullies less than BRIDGE_GORGE m deep, for much less than a bridge costs.
const BRIDGE_DIP = 6, BRIDGE_GORGE = 12, BRIDGE_MAX = 320, BRIDGE_WIDTH = 26, BRIDGE_COST_PER_M = 2000, PIER_COST_PER_M = 800, PIER_GAP = 40;
const MAX_DEBT = 100000, DEBT_DAYS = 3, MIN_REP = 15;
const TICKET = 38, START_MONEY = 900000, MAX_SKIERS = 1500;

const DIFF = [
  { name: 'Blue', color: 0x2f7de1, css: '#2f7de1' },
  { name: 'Red', color: 0xe0393e, css: '#e0393e' },
  { name: 'Black', color: 0x18181c, css: '#18181c' },
];
// crowd: how much a queue puts them off a lift (better skiers know the mountain and go where it's quiet)
// bumps: how they like a piste that is all bumps
const SKILL = [
  { name: 'Beginners', maxDiff: 0, speed: 7, color: 0x3fb0ff, pref: [6, 0, 0], crowd: 0, bumps: -9 },
  { name: 'Intermediates', maxDiff: 1, speed: 10, color: 0xff6a3d, pref: [3, 7, 0], crowd: 0.8, bumps: -6 },
  { name: 'Experts', maxDiff: 2, speed: 13, color: 0x9b4dff, pref: [1, 5, 9], crowd: 2, bumps: -3 },
  { name: 'Freeriders', maxDiff: 2, speed: 14, color: 0xc8f03c, pref: [0, 2, 6], crowd: 3, bumps: 4, offPiste: 10 },
];
const FREERIDER = 3;

// Places to eat. Lodges at the base always have a restaurant; huts and restaurants are built on the mountain.
// td: how far the terrace reaches out in front. A viewing platform is built the same way (near a station,
// piste or lodge, joined by a footpath) but serves no food: guests walk out on it for the view.
const FOOD_TYPES = {
  hut: { name: 'Mountain hut', icon: '🛖', seats: 90, cost: 180000, op: 900, w: 22, d: 16, td: 12,
         desc: 'A wooden hut with a sunny terrace. Coffee, soup and apple strudel.' },
  restaurant: { name: 'Panorama restaurant', icon: '🍽', seats: 260, cost: 520000, op: 2400, w: 40, d: 26, td: 16,
                desc: 'A big self-service restaurant with glass walls and a huge terrace.' },
  deck: { name: 'Viewing platform', icon: '🔭', seats: 0, cost: 140000, op: 250, w: 14, d: 6, td: 10, deck: true,
          desc: 'A steel deck cantilevered out over the drop, with a glass balustrade and coin telescopes. Guests come for the view, so build it where the view is good.' },
};
const DECK_NAMES = ['Adlerblick', 'Skywalk', 'Gipfelblick', 'Sonnenblick', 'Alpenblick', 'Panoramadeck', 'Gamsblick', 'Wolkenblick'];
const TELESCOPE = 2;                    // what a platform's coin telescopes take per visitor
// A place to eat with a view: guests go out of their way for it (up to this many seconds further than
// the nearest place) and pay up to VIEW_PRICE more for the same meal.
const VIEW_PULL = 600, VIEW_PRICE = 0.8;
const LODGE_SEATS = 300, FOOD_REACH = 160;
const FOOD_NAMES = ['Edelweiss', 'Gipfelstube', 'Enzian', 'Murmeltier', 'Sonnenalm', 'Bergkristall', 'Adlerhorst', 'Schneerose', 'Gamsstube', 'Almrausch'];
// what guests eat and when (seconds since midnight), how long they stay, what they spend
const MEALS = {
  morning: { name: 'a morning coffee', spend: 5, mins: [10, 20], happy: 5, chance: 0.45, from: 9.75, to: 10.75 },
  lunch: { name: 'lunch', spend: 21, mins: [30, 50], happy: 12, chance: 0.92, from: 11.5, to: 13.25 },
  afternoon: { name: 'an afternoon coffee', spend: 6, mins: [15, 25], happy: 6, chance: 0.4, from: 14.25, to: 15.5 },
};
// ---------- weather ----------
// Each day has a kind (which tomorrow's is follows from: weather comes in spells), the snow that fell
// overnight (fresh powder: freeriders come for it and track it out during the day), and a wind (its strength, see FREE in wind.js) from one side that
// rises and falls over the day; how it flows over the mountain says wind.js. How cold it is says snow.js: swing: how much warmer the afternoon is than the mean (°C), damp: the air's humidity (%). vis: how much of the view shows (cloud, snowfall). Lifts stop while the gusts at their
// windiest place are over what their type can take (windMax), and start again once they ease.
const WEATHER = {
  sun:   { name: 'Sunny', icon: '☀️', visitors: 1.15, vis: 1, wind: [5, 25], night: [0, 0], swing: 4.5, damp: 62, cold: 0.8, sky: 0xb9d2ec, fog: 30000,
           next: { sun: 0.5, cloud: 0.3, snow: 0.15, storm: 0.05 } },
  cloud: { name: 'Cloudy', icon: '☁️', visitors: 1.0, vis: 0.7, wind: [10, 35], night: [0, 5], swing: 2, damp: 78, cold: 1.1, sky: 0xc5cdd7, fog: 16000,
           next: { sun: 0.35, cloud: 0.3, snow: 0.25, storm: 0.1 } },
  snow:  { name: 'Snowing', icon: '🌨️', visitors: 0.85, vis: 0.3, wind: [15, 45], night: [8, 25], swing: 1, damp: 95, cold: 1.5, sky: 0xcfd5dc, fog: 6500,
           next: { sun: 0.3, cloud: 0.3, snow: 0.25, storm: 0.15 } },
  storm: { name: 'Storm', icon: '🌬️', visitors: 0.5, vis: 0.1, wind: [55, 100], night: [20, 45], swing: 1, damp: 88, cold: 2.2, sky: 0xa8b0ba, fog: 3200,
           next: { sun: 0.3, cloud: 0.25, snow: 0.3, storm: 0.15 } },
};
const pickWeather = (next) => { let u = Math.random(); for (const [k, p] of Object.entries(next)) { u -= p; if (u <= 0) return k; } return 'sun'; };
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0), ALONG = new THREE.Vector3(0, 0, 1), ABOUT = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const PEOPLE = () => 2.5 * Lifts.real;  // how big people are drawn: at real size (the models are 2.5 units to the metre)
const FREE_MAX_G = 1.0;                // freeride lines take pitches up to 45°, never cliffs

// Villages: where some guests stay. One joined to the lifts and runs is where they start and end the
// day, and it has cafés; one that isn't sends its guests to a lodge by bus.
const VILLAGE_SEATS = 200;
// Viewpoints count as reached from any station, run end or restaurant this close (they walk the rest).
const VIEW_REACH = 250;
// Trips guests take during the day, besides skiing whatever comes next: chance per guest by skill
// (beginners, intermediates, experts, freeriders), how much they enjoy it.
const TRIPS = {
  view: { chance: [0.5, 0.4, 0.3, 0.25], happy: 7, mins: [4, 8] },
  explore: { chance: [0.2, 0.55, 0.75, 0.6], happy: 4, mins: [0, 0] },
  summit: { chance: [0, 0, 0, 0], happy: 6, mins: [0, 0] },          // only for guests who came for it
};
// Some guests come for one thing in particular (a viewpoint or platform, lunch at a restaurant with a
// view, the top of the highest lift), chosen on arrival by how famous it is. They head for it first
// (lunch at lunchtime), enjoy it more than a passing guest would, and are disappointed if they can't get there.
const HIGHLIGHT_CHANCE = 0.35, HIGHLIGHT_BONUS = 1.6;
const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');      // (a space that lines don't break at)
const money = (n) => (n < 0 ? '−€' : '€') + fmt(Math.abs(n));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clock = (s) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;

class Path {
  constructor(pts) {
    this.pts = pts;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    }
    this.cum = cum;
    this.length = cum[cum.length - 1];
  }
  at(d, out) {
    const { cum, pts } = this;
    d = clamp(d, 0, this.length);
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], seg = cum[hi] - cum[lo] || 1, t = (d - cum[lo]) / seg;
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    if (a.roll != null) out.roll = a.roll + (b.roll - a.roll) * t;      // (a two-rope T-bar's, see Lifts.twinLine)
    out.deck = !!(a.deck || b.deck);                 // on a bridge
    out.dx = (b.x - a.x) / seg; out.dy = (b.y - a.y) / seg; out.dz = (b.z - a.z) / seg;
    return out;
  }
}

// Centripetal Catmull-Rom through the clicked/drawn points, resampled every `step` metres.
function smoothLine(points, step = 8) {
  const out = [{ x: points[0].x, z: points[0].z }];
  const n = points.length;
  const P = (i) => {
    if (i < 0) return { x: 2 * points[0].x - points[1].x, z: 2 * points[0].z - points[1].z };
    if (i >= n) return { x: 2 * points[n - 1].x - points[n - 2].x, z: 2 * points[n - 1].z - points[n - 2].z };
    return points[i];
  };
  const kd = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)) || 1e-3;
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t1 = kd(p0, p1), t2 = t1 + kd(p1, p2), t3 = t2 + kd(p2, p3);
    const L = (A, B, ta, tb, u) => ({ x: (A.x * (tb - u) + B.x * (u - ta)) / (tb - ta), z: (A.z * (tb - u) + B.z * (u - ta)) / (tb - ta) });
    const segs = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 1; k <= segs; k++) {
      const u = t1 + ((t2 - t1) * k) / segs;
      const A1 = L(p0, p1, 0, t1, u), A2 = L(p1, p2, t1, t2, u), A3 = L(p2, p3, t2, t3, u);
      const B1 = L(A1, A2, 0, t2, u), B2 = L(A2, A3, t1, t3, u);
      out.push(L(B1, B2, t1, t2, u));
    }
  }
  return out;
}

// How steep a line is at each of its points (rise/run) as its colour counts it: the steepest 48 m through there. Less than 0 where it climbs.
function steepness(dense) {
  const n = dense.length, s = [0], out = new Array(n).fill(0);
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z));
  for (let i = 0, j = 0; i < n; i++) {
    while (j < n - 1 && s[j] - s[i] < 48) j++;
    if (i && s[j] - s[i] < 20) break;                            // (the bottom end; a line shorter than that counts as a whole)
    const g = (dense[i].y - dense[j].y) / (s[j] - s[i] || 1);
    for (let k = i; k <= j; k++) out[k] = Math.max(out[k], g);
  }
  return out.map((g, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), up = (dense[b].y - dense[a].y) / (s[b] - s[a] || 1); return up > 0.06 ? -up : g; });
}
const steepest = (dense) => Math.max(0, ...steepness(dense));
const RATE_MAX = [25, 40];               // % steepest a blue and a red run may be; black beyond
function rating(g) { const pct = Math.round(g * 100); return pct <= RATE_MAX[0] ? 0 : pct <= RATE_MAX[1] ? 1 : 2; }
// What makes a line harder than a colour: its stretches too steep for that, the steepest first, { from, to, at: its steepest place, g: how steep that is }
function tooSteep(dense, diff) {
  const parts = [];
  let p = null;
  steepness(dense).forEach((g, i) => {
    if (rating(g) <= diff) { p = null; return; }
    if (!p) parts.push(p = { from: i, g: 0 });
    p.to = i;
    if (g > p.g) { p.g = g; p.a = i; }
    if (g === p.g) p.at = (p.a + i) >> 1;
  });
  return parts.sort((a, b) => b.g - a.g);
}

// the box round a line, m metres clear of it
function boxOf(dense, m) {
  const xs = dense.map((p) => p.x), zs = dense.map((p) => p.z);
  return { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
}

// The surface bulldozers leave behind: the run's own profile without its bumps, nowhere steeper than maxG and never
// uphill, leaning with the hill but by no more than LEAN (so far less earth is moved than for a level one). Both ends
// keep their height and their lie, so stations and the pistes it meets stay as they are, and where it crosses other
// pistes (`met`: their fields) it keeps to their height as far as its steepness allows. Points get their height y,
// lean c (rise per metre to the right) and the slope b of the banks beside them, steeper where the hill is.
function shapeRun(dense, maxG, width, met = []) {
  const n = dense.length, s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + flatDist(dense[i - 1], dense[i]));
  const L = s[n - 1], y0 = dense[0].y, yn = dense[n - 1].y, avg = (y0 - yn) / (L || 1);
  if (avg > maxG) return { pts: null, avg };
  // the mean over r metres either way, less near the ends, which stay as they are
  const soften = (v, r) => v.map((own, i) => {
    const R = Math.min(r, s[i], L - s[i]); let sum = own, w = 1;
    for (const d of [-1, 1]) for (let q = i + d; q >= 0 && q < n && Math.abs(s[q] - s[i]) < R; q += d) { const g = 1 - Math.abs(s[q] - s[i]) / R; sum += v[q] * g; w += g; }
    return sum / w;
  });
  const mid = [], hill = [];
  dense.forEach((p, i) => {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(n - 1, i + 1)], l = flatDist(a, b) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    const at = (o) => Terrain.height(p.x - dz * o, p.z + dx * o), lo = at(-width / 2), hi = at(width / 2);
    hill.push(p.deck ? 0 : (hi - lo) / width);
    mid.push(p.deck || !i || i === n - 1 ? p.y : (lo + hi + 2 * p.y) / 4);
  });
  // the places it has to pass: its ends, the middle of each crossing, and every 40 m where it shares another piste
  const over = dense.map((p) => !p.deck && met.some((f) => Piste.depth(f, Math.round(p.x / FINE), Math.round(p.z / FINE)) > 0)), pins = [0];
  for (let i = 1; i < n - 1; i++) {
    if (!over[i]) continue;
    let j = i; while (j < n - 2 && over[j + 1]) j++;
    for (let q = 0, k = Math.max(1, Math.round((s[j] - s[i]) / 40)); q < k; q++) {
      const m = s.findIndex((v) => v >= s[i] + ((s[j] - s[i]) * (q + 0.5)) / k), a = pins[pins.length - 1], down = dense[a].y - dense[m].y, left = dense[m].y - yn;
      if (m > a && down >= 0 && left >= 0 && down <= maxG * (s[m] - s[a]) && left <= maxG * (L - s[m])) pins.push(m);
    }
    i = j;
  }
  pins.push(n - 1);
  // within the band that still reaches the next of them: worked out from the top and from the bottom, and the mean of the
  // two taken, so what is dug here is filled there
  const lo = [], hi = [];
  for (let k = 1; k < pins.length; k++) for (let i = pins[k - 1], a = i, b = pins[k]; i <= b; i++) { lo[i] = Math.max(dense[b].y, dense[a].y - maxG * (s[i] - s[a])); hi[i] = Math.min(dense[a].y, dense[b].y + maxG * (s[b] - s[i])); }
  const fit = (y) => {
    const f = [y0], b = []; b[n - 1] = yn;
    for (let i = 1; i < n; i++) f[i] = clamp(y[i], Math.max(lo[i], f[i - 1] - maxG * (s[i] - s[i - 1])), Math.min(hi[i], f[i - 1]));
    for (let i = n - 2; i >= 0; i--) b[i] = clamp(y[i], Math.max(lo[i], b[i + 1]), Math.min(hi[i], b[i + 1] + maxG * (s[i + 1] - s[i])));
    return f.map((v, i) => (v + b[i]) / 2);
  };
  const y = fit(soften(fit(soften(mid, 45)), 25)), lean = soften(hill, 30), flat = soften(lean.map((c, i) => { const most = over[i] ? 0.2 : LEAN; return clamp(c, -most, most); }), 20);
  const pts = dense.map((p, i) => {
    const own = smoothstep(0, 18, Math.min(s[i], L - s[i])), deck = [i - 1, i, i + 1].some((q) => dense[q] && dense[q].deck);
    return { x: p.x, z: p.z, y: i === n - 1 ? yn : y[i], c: deck ? 0 : lean[i] + (flat[i] - lean[i]) * own, b: clamp(Math.abs(lean[i]) + 0.35, 0.65, 1.1), deck: p.deck };
  });
  return { pts, avg };
}

// ---------- bridges ----------
// The points of a run that lie on a bridge carry `deck`; the ground points either side are its abutments.
const flatDist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
function bridgeSpans(dense) {                       // [[i, j]]: the abutments' indices
  const out = [];
  for (let i = 1; i < dense.length - 1; i++) {
    if (!dense[i].deck) continue;
    const a = i - 1; while (i < dense.length - 1 && dense[i].deck) i++;
    out.push([a, i]);
  }
  return out;
}
// Decks run straight from abutment to abutment.
function spanDecks(dense) {
  for (const [i, j] of bridgeSpans(dense)) {
    const d = [0]; for (let k = i + 1; k <= j; k++) d.push(d[k - i - 1] + flatDist(dense[k - 1], dense[k]));
    for (let k = i + 1; k < j; k++) dense[k].y = dense[i].y + ((dense[j].y - dense[i].y) * d[k - i]) / d[j - i];
  }
  return dense;
}
function layOnGround(dense) {
  for (const p of dense) if (!p.deck) p.y = Terrain.height(p.x, p.z);
  return spanDecks(dense);
}
// Mark a bridge over every dip the run would have to climb out of: from the near rim to the top of the far
// side, always a little downhill. Returns false if some dip can't be bridged (too wide, or the far side too high).
function markBridges(dense, dip = BRIDGE_DIP) {
  const n = dense.length, y = dense.map((p) => p.y), s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + flatDist(dense[i - 1], dense[i]));
  let from = 0, low = 0, all = true;
  for (let k = 1; k < n; k++) {
    if (y[k] < y[low]) low = k;
    if (y[k] - y[low] < dip) continue;
    let top = k; for (let q = k; q < n && y[q] > y[top] - BRIDGE_DIP; q++) if (y[q] > y[top]) top = q;
    let j = low; while (y[j] < y[top] - 2) j++;      // the last 2 m they coast over
    const fall = (i) => (y[i] - y[j]) / (s[j] - s[i]);
    const fits = (i) => {
      if (i < from || s[j] - s[i] > BRIDGE_MAX || fall(i) < 0.03) return false;
      for (let q = i + 1; q < j; q++) if (y[i] - fall(i) * (s[q] - s[i]) < y[q] - 0.5) return false;
      return true;
    };
    let i = low; while (i >= from && !fits(i)) i--;
    if (i >= from) {
      // start at the rim, not part way down the near wall
      while (i > 1 && fits(i - 1) && fall(i - 1) < 0.35 && (y[i - 2] - y[i]) / (s[i] - s[i - 2]) > Math.max(0.25, fall(i) + 0.1)) i--;
      for (let q = i + 1; q < j; q++) dense[q].deck = true;
      from = j;
    } else all = false;
    k = low = top;
  }
  return all;
}
// saved bridges: the abutments' places, looked up again on the redrawn line
function saveBridges(dense) { return bridgeSpans(dense).map((ij) => ij.map((i) => ({ x: +dense[i].x.toFixed(1), z: +dense[i].z.toFixed(1) }))); }
function restoreBridges(dense, list) {
  const near = (p) => { let b = 0; dense.forEach((q, i) => { if (flatDist(p, q) < flatDist(p, dense[b])) b = i; }); return b; };
  for (const [a, b] of list) for (let i = near(a) + 1, j = near(b); i < j; i++) dense[i].deck = true;
}
// A run's line for saving or redrawing: every third point, and the abutments exactly.
function thinLine(pts) {
  return pts.filter((p, k) => k % 3 === 0 || k === pts.length - 1 || (!p.deck && (pts[k - 1].deck || pts[k + 1].deck))).map((p) => ({ x: p.x, z: p.z }));
}
// the piers under a deck: [{x, z, y: deck, g: ground, dx, dz}] about PIER_GAP m apart
function bridgePiers(dense, [i, j]) {
  const out = [], path = new Path(dense.slice(i, j + 1)), n = Math.ceil(path.length / PIER_GAP);
  for (let k = 1; k < n; k++) {
    const p = path.at((path.length * k) / n, {}), h = Math.hypot(p.dx, p.dz) || 1, g = Terrain.height(p.x, p.z);
    if (p.y - g > 6) out.push({ x: p.x, z: p.z, y: p.y, g, dx: p.dx / h, dz: p.dz / h });
  }
  return out;
}
function bridgeCost(dense) {
  let c = 0;
  for (const ij of bridgeSpans(dense)) {
    c += new Path(dense.slice(ij[0], ij[1] + 1)).length * BRIDGE_COST_PER_M;
    for (const p of bridgePiers(dense, ij)) c += (p.y - p.g) * PIER_COST_PER_M;
  }
  return c;
}
// trees in the way: a bridge 18 m up or more passes over them
function runTrees(dense, width) {
  const parts = [[]];
  for (const p of dense) if (!p.deck || p.y - Terrain.height(p.x, p.z) < 18) parts[parts.length - 1].push(p); else parts.push([]);
  return [...new Set(parts.filter((g) => g.length).flatMap((g) => Terrain.treesNear(g, width / 2 + 5)))];
}
// Terraforming a run. `gaps`: its bridges [[i, j]], abutment to abutment, where the gorge isn't filled in.
function runEarthOp(dense, width) {
  const lie = (p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2), c: +(p.c || 0).toFixed(3), b: +(p.b || BANK_SLOPE).toFixed(2) }), gaps = bridgeSpans(dense);
  return { pts: dense.map(lie), half: width / 2 + 6, margin: BANK_REACH, bank: BANK_SLOPE, round: 8, ...(gaps.length ? { gaps } : {}) };
}
// The bridges of a run: a snow-covered deck on a tapered steel box girder, wooden side walls with a rail,
// concrete piers, and an abutment at each end.
function makeBridges(dense) {
  const M = Looks.M;
  const pos = { snow: [], steel: [], wood: [], concrete: [] }, W = BRIDGE_WIDTH / 2;
  // a six-sided block from its two ends' corners (each in order round the end)
  const block = (key, a, b) => {
    const v = (p, q) => [q[0] - p[0], q[1] - p[1], q[2] - p[2]], [u, w, t] = [v(a[0], a[1]), v(a[0], a[3]), v(a[0], b[0])];
    const turn = (u[1] * w[2] - u[2] * w[1]) * t[0] + (u[2] * w[0] - u[0] * w[2]) * t[1] + (u[0] * w[1] - u[1] * w[0]) * t[2];
    if (turn < 0) [a, b] = [b, a];                                                // faces outwards either way
    const q = (p0, p1, p2, p3) => pos[key].push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    q(a[3], a[2], a[1], a[0]); q(b[0], b[1], b[2], b[3]);
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; q(a[k], a[m], b[m], b[k]); }
  };
  for (const [i, j] of bridgeSpans(dense)) {
    const at = dense.slice(i, j + 1).map((p, k, L) => {
      const a = L[Math.max(0, k - 1)], b = L[Math.min(L.length - 1, k + 1)], l = flatDist(a, b) || 1;
      return { x: p.x, y: p.y, z: p.z, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
    });
    const P = (p, o, h, f = 0) => [p.x - p.dz * o + p.dx * f, p.y + h, p.z + p.dx * o + p.dz * f];
    const end = (p, x0, x1, y0, y1, taper = 0) => [P(p, x0 + taper, y0), P(p, x1 - taper, y0), P(p, x1, y1), P(p, x0, y1)];
    const beam = (key, a, b, ...e) => block(key, end(a, ...e), end(b, ...e));
    for (let k = 0; k < at.length - 1; k++) {
      const a = at[k], b = at[k + 1];
      beam('snow', a, b, -W, W, -0.5, 0);
      beam('steel', a, b, -W - 0.4, W + 0.4, -1.1, -0.5);
      beam('steel', a, b, -W * 0.7, W * 0.7, -3.8, -1.1, W * 0.2);
      for (const sx of [-1, 1]) {
        const e = (x0, x1) => (sx > 0 ? [x0, x1] : [-x1, -x0]);
        beam('wood', a, b, ...e(W, W + 0.25), -0.5, 1.7);
        beam('steel', a, b, ...e(W, W + 0.3), 2.5, 2.8);
      }
    }
    for (const p of at) for (const sx of [-1, 1]) {
      const o = sx * (W + 0.35), c = (h) => [P(p, o - 0.2, h, -0.2), P(p, o + 0.2, h, -0.2), P(p, o + 0.2, h, 0.2), P(p, o - 0.2, h, 0.2)];
      block('steel', c(-1.1), c(2.8));
    }
    const column = (p, top, bottom, w0, d0, w1, d1) => {
      const c = (h, w, d) => [P(p, -w, h, -d), P(p, w, h, -d), P(p, w, h, d), P(p, -w, h, d)];
      block('concrete', c(bottom, w1, d1), c(top, w0, d0));
    };
    for (const p of bridgePiers(dense, [i, j])) {
      const h = p.y - p.g, q = { ...p };
      column(q, -3.7, -5.2, W * 0.62, 1.5, W * 0.4, 1.3);                          // crosshead
      column(q, -5.2, -h - 4, W * 0.36, 1.2, W * 0.36 + h * 0.02, 1.2 + h * 0.03);
    }
    for (const [p, f] of [[at[0], 1], [at[at.length - 1], -1]]) {                 // abutments, down into the ground under them
      const q = { ...p, x: p.x + p.dx * f, z: p.z + p.dz * f };
      let g = 0; for (const o of [-W, 0, W]) for (const d of [-3, 3]) { const c = P(q, o, 0, d); g = Math.min(g, Terrain.height(c[0], c[2]) - q.y); }
      column(q, -0.45, Math.min(-5, g - 3), W + 0.8, 3, W + 0.8, 3);
    }
  }
  const g = new THREE.Group();
  for (const key in pos) {
    if (!pos[key].length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos[key], 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M[key]); m.castShadow = m.receiveShadow = true; m.renderOrder = -2.5; g.add(m);   // before the piste on it
  }
  return g;
}

// An off-piste line from one node down to a lower one, found on the real terrain: always downhill,
// never steeper than FREE_MAX_G, keeping enough height to still reach the target, and seeking out the
// steeper ground freeriders like. Returns null when the mountain doesn't allow it.
function traceFreeride(from, to) {
  const step = 18, ty = Terrain.height(to.x, to.z);
  let x = from.x, z = from.z, y = Terrain.height(x, z), hx = 0, hz = 0, maxG = 0;
  const y0 = y, pts = [{ x, z }];
  for (let k = 0; k < 400; k++) {
    const dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz);
    if (d < 40) {
      if (y < ty) return null;
      pts.push({ x: to.x, z: to.z });
      const dense = smoothLine(pts, 8).map((p) => ({ x: p.x, z: p.z, y: Terrain.height(p.x, p.z) }));
      return { from, to, path: new Path(dense), drop: y0 - ty, maxG };
    }
    const bx = dx / d, bz = dz / d;
    let best = null, bs = -Infinity;
    for (let a = -80; a <= 80; a += 10) {
      const r = (a * Math.PI) / 180, ux = bx * Math.cos(r) - bz * Math.sin(r), uz = bx * Math.sin(r) + bz * Math.cos(r);
      const nx = x + ux * step, nz = z + uz * step;
      if (!Terrain.inside(nx, nz)) continue;
      const ny = Terrain.height(nx, nz), g = (y - ny) / step;
      if (g < 0.03 || g > FREE_MAX_G) continue;                              // keep moving downhill, no cliffs
      if (ny - ty < 0.04 * Math.hypot(to.x - nx, to.z - nz)) continue;      // don't run out of height
      const s = ux * bx + uz * bz + 0.8 * Math.min(g, 0.7) + (k ? 0.5 * (ux * hx + uz * hz) : 0);
      if (s > bs) { bs = s; best = { nx, nz, ny, ux, uz, g }; }
    }
    if (!best) return null;
    x = best.nx; z = best.nz; y = best.ny; hx = best.ux; hz = best.uz; maxG = Math.max(maxG, best.g);
    pts.push({ x, z });
  }
  return null;
}

// the upper section of a bent Poma starts at a curve pylon: riders only pass through, nobody gets on there
const atCurve = (l) => !!(l.T.bends && Lifts.partnerBelow(l));
// the section its riders go on with at the top of this one, round a curve pylon
const roundBend = (l) => { const up = l.T.bends && !l.planned && Lifts.partnerAbove(l); return up && !up.planned ? up : null; };
const CRAMPED = 'Too short: its two stations would stand in each other';
const degToGrade = (d) => Math.tan((d * Math.PI) / 180);
const gradeToDeg = (g) => (Math.atan(g) * 180) / Math.PI;

const GRADE_COLORS = [0x2f7de1, 0xe0393e, 0x18181c, 0xc04dff, 0xffa31a]; // blue, red, black, too steep, uphill
const gradeColor = (g) => GRADE_COLORS[g < -0.06 ? 4 : g > 0.9 ? 3 : rating(g)];

// ---------- shared geometry / materials ----------
const GEO = {}, MAT = {};
function initAssets() {
  if (GEO.box) return;
  GEO.box = new THREE.BoxGeometry(1, 1, 1);
  
  MAT.cable = new THREE.LineBasicMaterial({ color: 0x222428 });
}

function makeRibbon(pts, color, opacity = 0.62, width = RUN_WIDTH, colors = null, flat = false) {
  const n = pts.length, across = 7, pos = new Float32Array(n * across * 3);
  const col = colors ? new Float32Array(n * across * 3) : null, tc = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (let c = 0; c < across; c++) {
      const deck = pts[i].deck, o = (c / (across - 1) - 0.5) * (deck ? Math.min(width, BRIDGE_WIDTH - 1) : width);
      const x = pts[i].x - dz * o, z = pts[i].z + dx * o, k = (i * across + c) * 3;
      pos[k] = x; pos[k + 1] = deck ? pts[i].y + 0.3 : (flat ? pts[i].y : Terrain.height(x, z)) + 2; pos[k + 2] = z;
      if (col) { tc.set(colors[i]); col[k] = tc.r; col[k + 1] = tc.g; col[k + 2] = tc.b; }
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let c = 0; c < across - 1; c++) {
    const a = i * across + c, b = a + 1, d = a + across, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: col ? 0xffffff : color, vertexColors: !!col, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
  }));
  mesh.renderOrder = 2;
  return mesh;
}

function disposeGroup(obj) {
  const shared = new Set([...Object.values(GEO), MAT.cable]);
  obj.traverse((o) => {
    if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
    if (o.material && !shared.has(o.material) && !o.material.userData.shared) o.material.dispose();
  });
}

function makeNodeVisual(n) {
  const g = new THREE.Group();
  g.position.set(n.x, n.y, n.z);
  // buildings are drawn in units, like the lifts, and shown at real size
  const add = (make) => { const o = Lifts.inUnits(LIFT_TYPES.tbar, make, [n]); o.scale.multiplyScalar(Lifts.real); g.add(o); };
  if (n.village) add(() => makeVillageVisual(n));
  else if (n.base) add(() => Looks.lodge(n));
  else if (n.food) add(() => makeFoodVisual(n));
  else { add(() => Looks.runEnd()); g.userData.post = true; }
  return g;
}

// A village: a paved square with a fountain, a church with a steeple, and chalets scattered around it
// (decoration only: lifts and runs may be built between them). Laid out from the name, so it never changes.
// Every building stands on a stone plinth down to the lowest ground under it, so nothing floats on a
// slope; houses keep apart, and skip ground too steep to build on.
function makeVillageVisual(n) {
  let seed = 7; for (const c of n.name) seed = (seed * 31 + c.charCodeAt(0)) | 0;
  const rnd = mulberry32(seed), P = new Parts(), I = new THREE.Matrix4();
  const at = (x, z) => Terrain.height(n.x + x, n.z + z) - n.y;
  // lowest and highest ground under a w x d footprint centred at (x, z), turned by ry
  const span = (x, z, w, d, ry) => {
    let lo = Infinity, hi = -Infinity;
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const lx = (u * w) / 2, lz = (v * d) / 2, y = at(x + lx * c + lz * s, z - lx * s + lz * c);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    return [lo, hi];
  };
  const frame = (x, y, z, ry) => new THREE.Matrix4().makeRotationY(ry).premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
  // the square: a paved round terrace, the fountain in the middle
  const [slo, shi] = span(0, 0, 26, 26, 0);
  P.add('square', new THREE.CylinderGeometry(13, 13, shi - slo + 1.6, 32).translate(0, (slo + shi) / 2 - 0.4, 0));
  Looks.fountain(P, frame(0, shi + 0.4, 0, 0));
  const placed = [[0, 0, 16], [0, -36, 14]];             // square and church: [x, z, radius kept clear]
  const [clo, chi] = span(0, -34, 14, 30, 0);
  Looks.church(P, frame(0, chi + 0.4, -36, 0), clo - chi);
  const count = 9 + Math.round((n.beds || 1) * 6);
  for (let k = 0, tries = 0; k < count && tries < count * 8; tries++) {
    const a = rnd() * Math.PI * 2, r = 30 + rnd() * (40 + count * 3), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = 10 + rnd() * 6, d = 8 + rnd() * 5, h = 6 + rnd() * 3, ry = Math.round(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.3;
    const rad = Math.hypot(w, d) / 2 + 3;
    if (placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + rad)) continue;     // keep apart
    const [lo, hi] = span(x, z, w, d, ry);
    if (hi - lo > Math.max(w, d) * 0.6) continue;                                       // too steep here
    const v = (q) => ((k * 7 + 3) % q) === 0;
    Looks.chalet(P, frame(x, hi, z, ry), w, d, h, lo - hi, { dark: k % 3 === 1, red: k % 4 === 2, stone: v(5), plain: v(4), logs: k % 2 === 0, pitch: (k % 3) * 0.05 });
    placed.push([x, z, rad]); k++;
  }
  return Looks.finish(P, new THREE.Group());
}

// Hut: log walls on a stone plinth, a saddle roof, terrace on the downhill side with tables and parasols.
// Restaurant: glass ground floor, timber upper floor, flat roof, a long terrace. Platform: see Looks.
function makeFoodVisual(n) {
  const T = FOOD_TYPES[n.food.type], P = new Parts(), g = new THREE.Group();
  Looks[T.deck ? 'platform' : n.food.type](P, new THREE.Matrix4(), T, (n.food.drop || 0) / Lifts.real);     // drop: how far the ground falls away under the building
  g.rotation.y = n.food.rot || 0;
  return Looks.finish(P, g);
}

// ---------- network ----------
const Net = {
  reset(scene) {
    this.nodes = []; this.lifts = []; this.runs = []; this.paths = [];
    this.seq = { lift: 1, run: 1, node: 1 }; this.version = 0; this.stale = new Set();
    this.group = new THREE.Group(); scene.add(this.group);
  },

  nearestNode(x, z, r = SNAP, except = null) {
    let best = null, bd = r;
    for (const n of this.nodes) {
      if (n === except || Lifts.bendAt(n)) continue;                   // a curve pylon: nothing starts or ends there
      const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; }
    }
    return best;
  },

  // the lodge, station or run end a pointer at (x, z) means: the nearest within r m, or the one whose building it is on
  nodeAt(x, z, r, except = null) {
    const on = (f) => Math.abs((x - f.cx) * f.ux + (z - f.cz) * f.uz) <= f.hl && Math.abs((z - f.cz) * f.ux - (x - f.cx) * f.uz) <= f.hw;
    return this.nearestNode(x, z, r, except) || (this.footprints().find((f) => f.node !== except && !Lifts.bendAt(f.node) && on(f)) || { node: null }).node;
  },

  addNode(x, z, opts = {}) {
    const n = Object.assign({ id: this.seq.node++, x, z, y: Terrain.height(x, z), base: false, name: null, lifts: [], runs: [], links: [] }, opts);
    n.vis = makeNodeVisual(n); this.group.add(n.vis);
    if (n.village) n.label = Labels.add(`<span class="ico">🏘</span>${n.name}`, 'base village', { x: n.x, y: n.y + 50 * Lifts.real, z: n.z });
    else if (n.base) n.label = Labels.add(`<span class="ico">⌂</span>${n.name}`, 'base', { x: n.x, y: n.y + 40 * Lifts.real, z: n.z });
    if (n.food) n.label = Labels.add(`<span class="ico">${FOOD_TYPES[n.food.type].icon}</span>${n.food.name}`, 'base', { x: n.x, y: n.y + 30 * Lifts.real, z: n.z });
    this.nodes.push(n);
    return n;
  },

  pointNode(p) {
    if (p.node) return p.node;
    const n = this.addNode(p.x, p.z);
    if (p.home) {                                    // a station moved off its spot: footpath back to it
      this.resolveJunction(p.home);                  // the spot may be a point on a piste, split it there
      if (p.home.node) this.linkNodes(n, p.home.node);
    }
    p.node = n;
    return n;
  },
  pointY(p) { return p.node ? p.node.y : Terrain.height(p.x, p.z); },

  pruneNodes() {
    const idle = (n) => !n.base && !n.food && !n.lifts.length && !n.runs.length && n.links.length < 2;      // (where footpaths meet stays)
    for (let n; (n = this.nodes.find(idle));) { this.unlinkNode(n); this.group.remove(n.vis); this.nodes.splice(this.nodes.indexOf(n), 1); }
    // a junction left with nothing on it (no lift, footpath, restaurant or other run) joins its piste
    // back into one run
    for (const n of [...this.nodes]) if (this.nodes.includes(n)) this.mergeAt(n);
  },
  mergeAt(n) {
    if (n.base || n.food || n.lifts.length || n.links.length || n.runs.length !== 2) return null;
    const r1 = n.runs.find((r) => r.b === n), r2 = n.runs.find((r) => r.a === n);
    if (!r1 || !r2 || r1 === r2 || r1.piste !== r2.piste || r1.width !== r2.width || !!r1.planned !== !!r2.planned || r1.a === r2.b) return null;
    const dense = r1.dense.concat(r2.dense.slice(1)), L1 = r1.len;
    for (const r of [r1, r2]) {
      this.runs.splice(this.runs.indexOf(r), 1);
      r.a.runs = r.a.runs.filter((x) => x !== r); r.b.runs = r.b.runs.filter((x) => x !== r);
      this.group.remove(r.vis); disposeGroup(r.vis); r.label.remove();
    }
    const even = (k) => ((r1[k] || 0) * L1 + (r2[k] || 0) * r2.len) / (L1 + r2.len || 1);      // (the halves' state, by their lengths)
    const m = this.addRunEdge({ a: r1.a, b: r2.b, dense, drop: r1.a.y - r2.b.y, cost: (r1.cost || 0) + (r2.cost || 0), points: thinLine(dense),
      wear: even('wear'), cover: even('cover'), skied: Math.max(r1.skied || 0, r2.skied || 0), natural: r1.natural || r2.natural,
      diff: Math.max(r1.diff, r2.diff), maxG: Math.max(r1.maxG || 0, r2.maxG || 0), gradeDeg: r1.gradeDeg || r2.gradeDeg, cross: Math.max(r1.cross || 0, r2.cross || 0),
      piste: r1.piste, planned: r1.planned, width: r1.width, make: r1.make || r2.make, cm: r1.cm && r2.cm && Float32Array.from([...r1.cm, ...r2.cm]) });
    const [h, g] = [r1.heap, r2.heap && { ...r2.heap, at: r2.heap.at.map(([x, z, d]) => [x, z, d + L1]) }];      // avalanche snow on either half stays
    if (h || g) m.heap = h && g ? { all: h.all + g.all, left: h.left + g.left, sent: h.sent || g.sent, at: [...h.at, ...g.at] } : h || g;
    for (const sk of Game.skiers) {                  // skiers on either half carry on along the whole run
      if (sk.edge === r1) sk.edge = m;
      else if (sk.edge === r2) { sk.edge = m; sk.d += L1; }
      if (sk.node === n && !sk.edge) sk.node = m.b;   // anyone standing at the junction goes on down
    }
    this.nodes = this.nodes.filter((x) => x !== n);
    this.group.remove(n.vis);
    this.version++;
    return m;
  },

  // section: part of a bent line (a curve pylon at one end), which may be shorter and flatter
  // as: for a section of a line that is being moved, which side its riders go up on (see Lifts.sides)
  liftPlan(type, p, q, free = false, manual = false, place = true, section = false, as = null) {
    type = LIFT_ALIASES[type] || type;
    const T = LIFT_TYPES[type];
    let a = p, b = q, ya = this.pointY(p), yb = this.pointY(q);
    if (yb < ya && !p.keep) { [a, b] = [b, a]; [ya, yb] = [yb, ya]; }      // (keep: a saved section never turns round, or its bend is lost)
    // starting at the top of (or ending at the bottom of) a lift of the same type continues that line,
    // through a shared angle station
    let joinWith = null, bendDeg = 0;
    if (Lifts.canHaveStations(T) || T.bends) {
      if (a.node) joinWith = this.lifts.find((x) => x.type === type && x.b === a.node && !Lifts.partnerAbove(x));
      if (!joinWith && b.node) joinWith = this.lifts.find((x) => x.type === type && x.a === b.node && !Lifts.partnerBelow(x));
      if (joinWith) {
        const h0 = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / h0, dz = (b.z - a.z) / h0, j = joinWith.dir;
        bendDeg = Math.acos(clamp(dx * j.ux + dz * j.uz, -1, 1)) * 180 / Math.PI;
      }
    }
    // don't build a station on top of a lodge or another station: move it to free ground next to it
    if (place) {
      const shared = (pt) => joinWith && pt.node && (joinWith.a === pt.node || joinWith.b === pt.node);
      if (!shared(a)) a = this.freeStationSpot(T, a, b, true);
      if (!shared(b)) b = this.freeStationSpot(T, b, a, false);
      if (a.moved || b.moved) var crossed = this.crossings(a, b);
      ya = this.pointY(a); yb = this.pointY(b);
    }
    const hl = Math.hypot(b.x - a.x, b.z - a.z), vert = yb - ya, len = Math.hypot(hl, vert);
    const wing = joinWith ? [joinWith.b === a.node ? Lifts.wingOf(T) : 0, joinWith.a === b.node ? Lifts.wingOf(T) : 0] : null;
    if (wing && wing[0]) ya += Lifts.raise(T, a, [b, joinWith.a]);         // the station they share stands as high as the slope needs
    if (wing && wing[1]) yb += Lifts.raise(T, b, [a, joinWith.b]);
    if (T.single) yb += Lifts.summitRise(T, a, ya, b, yb);
    // the line as it would be: which side the riders go up on depends on which way it bends
    const line = joinWith && T.bends ? (joinWith.b === a.node ? [...this.linePoints(joinWith), b] : [a, ...this.linePoints(joinWith)]) : null;
    const sides = as || (line ? Lifts.sides(T, Lifts.bendWays(line), Lifts.bendStyle(joinWith)) : {});
    const P = Lifts.profile(T, a, ya, b, yb, manual && T.pylons.length ? [] : null, wing, sides);
    const trees = Terrain.treesNear([a, b], (T.gauge + 8) * Lifts.scale(T)).length;
    let towersCost = 0;
    for (const t of P.prof.slice(1, -1)) if (!t.mouth) towersCost += Lifts.towerPrice(T, t.h != null ? t.h : (t.y - P.ground(t.s)) / Lifts.hScale(T));
    const build = T.baseCost + T.perM * len + towersCost, cost = build + trees * TREE_COST;
    const grade = T.kind === 'belt' || T.kind === 'surface' ? Lifts.maxGroundGrade(P) : 0;
    const aName = (/^[aeiou8]/i.test(T.name) ? 'An ' : 'A ') + T.name.toLowerCase();
    let msg = null;
    const dam = Avalanche.clash(T, P, a);                              // (nor may its rope or pylons run into a dam)
    if (a.node && a.node === b.node) msg = 'Both ends are on the same spot';
    else if (!section && this.cramped(T, a, b, !joinWith || joinWith.b !== a.node, !joinWith || joinWith.a !== b.node)) msg = CRAMPED;
    else if (len > T.maxLen) msg = `Too long. ${aName} can be at most ${fmt(T.maxLen)} m`;
    else if (dam) msg = dam;
    else if (T.single && Lifts.inspect(T, P, a).issues.length) msg = `${aName} has no pylons, and in one free span its cabin would hit the ground here. Pick a line over a valley or up to a steep peak`;
    else if (joinWith && T.bends && bendDeg > Lifts.maxBend(T, Lifts.bendStyle(joinWith))) msg = `This curve pylon can turn the line by at most ${Lifts.maxBend(T, Lifts.bendStyle(joinWith))}° (this is ${Math.round(bendDeg)}°)`;
    else if (sides.mixed) msg = Lifts.ONE_WAY;
    else if (joinWith && bendDeg > 90) msg = `An angle station can turn the line by at most 90° (this is ${Math.round(bendDeg)}°)`;
    // one station building instead of two terminals; a bend has no station at all, just a curve pylon
    let shared = joinWith ? (T.bends ? T.baseCost * 0.6 - T.bendCost : T.baseCost * 0.4) : 0;
    if (!msg && !free && cost - shared > Game.money) msg = 'Not enough money';
    // too steep is no longer a refusal: it builds, and fails inspection until it's made gentler (bent)
    const steep = T.maxGrade && grade > T.maxGrade ? `Too steep: ${Math.round(grade * 100)}% in places (max ${Math.round(T.maxGrade * 100)}%), it will fail inspection${T.bends ? ' until you bend it across the slope' : ''}` : null;
    let rough = null, roughM = 0;                     // a drag lift's track: how much of it needs grading
    if (T.kind === 'surface' && !msg) {
      const tc = Lifts.trackCheck(T, P, a), k = tc.tracks.length || 1, m = Math.round((tc.lean + tc.bumps) / k);
      if (m >= 10) roughM = m, rough = `${m} m of the riders' track needs grading (red/orange on the line) before it opens`;
      // a new bend that swaps the cables of what is built moves its track too
      if (joinWith && !section && sides.swap !== !!(joinWith.profileP && joinWith.profileP.swap)) rough = [Lifts.swapNote(sides.swap), rough].filter(Boolean).join(' · ');
    }
    return { ok: !msg, msg, steep, rough, roughM, grade, a, b, ya, yb, hl, len, vert, cost: cost - shared, build: build - shared, trees, towers: P.towers, P, T, type,
             manual: manual && T.pylons.length > 0, joinWith, wing, bendDeg, crossed: typeof crossed !== 'undefined' ? crossed : [] };
  },

  sites(l) { return this.sitesAt(l.T, l.a, l.b, !Lifts.partnerBelow(l), !Lifts.partnerAbove(l)); },
  sitesAt(T, a, b, first, last) {                // where the two stations of a lift stand (first, last: the ends of its line)
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    return [first ? Lifts.stationFootprint(T, a, ux, uz, true) : Lifts.junctionFootprint(T, a, ux, uz, false),
      last ? Lifts.stationFootprint(T, b, ux, uz, false) : Lifts.junctionFootprint(T, b, ux, uz, true)];
  },
  cramped(T, a, b, first, last) { return a.x === b.x && a.z === b.z || Lifts.overlaps(...this.sitesAt(T, a, b, first, last), 0); },
  // Cut the trees where a lift's stations stand: a station is wider than the strip along the rope, and longer.
  clearSites(l) {
    for (const f of this.sites(l)) Terrain.cutTrees(Terrain.treesNear([{ x: f.cx, z: f.cz }], Math.hypot(f.hl, f.hw) + 3).filter((i) => {
      const dx = Terrain.trees.pts[3 * i] - f.cx, dz = Terrain.trees.pts[3 * i + 1] - f.cz;
      return Math.abs(dx * f.ux + dz * f.uz) < f.hl + 2 && Math.abs(dx * f.uz - dz * f.ux) < f.hw + 2;
    }));
    if (!atCurve(l)) Game.queueLayout(l);              // and where its queue will stand
  },
  clearForLift(l) { Terrain.clearTrees([l.a, l.b], (l.T.gauge + 8) * Lifts.scale(l.T)); if (l.exit) Terrain.clearTrees([l.exit], 10); this.clearSites(l); },
  // is (x, z) in one of these oriented rectangles, or within `gap` of it?
  within(fps, x, z, gap) {
    return fps.some((F) => { const dx = x - F.cx, dz = z - F.cz; return Math.abs(dx * F.ux + dz * F.uz) < F.hl + gap && Math.abs(-dx * F.uz + dz * F.ux) < F.hw + gap; });
  },
  // Buildings already standing: lodges and every lift station (planned ones too).
  // the other things that hold ground: snow reservoirs and avalanche dams
  works() { return [...Snow.sites(), ...Avalanche.sites()]; },
  footprints(except = []) {
    const out = [];
    for (const n of this.nodes) if (n.base) out.push({ ...(n.village ? { cx: n.x, cz: n.z, ux: 1, uz: 0, hl: 13 * Lifts.real, hw: 13 * Lifts.real } : Lifts.lodgeFootprint(n)), node: n });
    for (const n of this.nodes) if (n.food) out.push({ ...this.foodFootprint(n), node: n });
    for (const l of this.lifts) {
      if (except.includes(l)) continue;
      this.sites(l).forEach((f, k) => out.push({ ...f, node: k ? l.b : l.a }));
    }
    return out;
  },

  // If the station at point `pt` (towards `other`) would overlap a building, find the nearest free
  // spot around it (sideways first) and return it linked to the original node by a footpath.
  // lifts whose lines cross the segment p-q (shared stations and touching ends don't count)
  crossings(p, q, except = null) {
    const out = [];
    const cross = (a, b, c, d) => {
      const o = (p1, p2, p3) => (p2.x - p1.x) * (p3.z - p1.z) - (p2.z - p1.z) * (p3.x - p1.x);
      const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    for (const l of this.lifts) {
      if (l === except || (except && except.line && l.line === except.line)) continue;
      if (cross(p, q, l.a, l.b)) out.push(l);
    }
    return out;
  },

  freeStationSpot(T, pt, other, bottom, fps = [...this.footprints(), ...this.works()], except = null) {
    const fpAt = (x, z) => {
      const dx = other.x - x, dz = other.z - z, d = Math.hypot(dx, dz) || 1;
      return Lifts.stationFootprint(T, { x, z }, dx / d, dz / d, bottom);
    };
    const clashes = (x, z) => { const f = fpAt(x, z); return fps.some((g) => Lifts.overlaps(f, g)); };
    if (!clashes(pt.x, pt.z)) return pt;
    const d0 = Math.hypot(other.x - pt.x, other.z - pt.z) || 1, ux = (other.x - pt.x) / d0, uz = (other.z - pt.z) / d0;
    // first look for a spot whose lift line crosses no other lift, then settle for any free spot
    for (const avoidCrossing of [true, false]) {
      for (const dist of [30, 42, 55, 70, 88, 110, 135, 160]) {
        for (const deg of [90, -90, 60, -60, 120, -120, 30, -30, 150, -150, 0, 180]) {
          const r = deg * Math.PI / 180, dx = ux * Math.cos(r) - uz * Math.sin(r), dz = ux * Math.sin(r) + uz * Math.cos(r);
          const x = pt.x + dx * dist, z = pt.z + dz * dist;
          if (!Terrain.inside(x, z) || clashes(x, z)) continue;
          if (avoidCrossing && this.crossings({ x, z }, other, except).length) continue;
          return { x, z, home: pt.node || pt.junction ? pt : null, moved: true };
        }
      }
    }
    return pt;
  },

  // Move stations that overlap a lodge or an earlier station (e.g. from saves made before stations
  // were kept apart). Free of charge; the first-built station keeps its spot. Returns notes.
  untangleStations() {
    const accepted = this.nodes.filter((n) => n.base && !n.village).map((n) => Lifts.lodgeFootprint(n));   // villages are newer than some saves
    const notes = { moved: 0, reset: [] };
    const P = (n) => ({ x: n.x, z: n.z, node: n });
    for (const l of [...this.lifts].sort((a, b) => a.id - b.id)) {
      let changed = false;
      const oldA = { x: l.a.x, z: l.a.z }, oldDir = { ...l.dir };
      for (const end of ['a', 'b']) {
        const node = l[end], bottom = end === 'a', other = bottom ? l.b : l.a;
        const shared = bottom ? Lifts.partnerBelow(l) : Lifts.partnerAbove(l);     // stations on a line share one hall
        const fp = Lifts.stationFootprint(l.T, node, l.dir.ux, l.dir.uz, bottom);
        if (!shared && accepted.some((g) => Lifts.overlaps(fp, g))) {
          const spot = this.freeStationSpot(l.T, P(node), other, bottom, accepted, l);
          if (spot.moved) {
            this.evacuate(l);
            const N = this.addNode(spot.x, spot.z);
            this.linkNodes(N, node);
            node.lifts = node.lifts.filter((x) => x !== l);
            l[end] = N; N.lifts.push(l);
            changed = true; notes.moved++;
          }
        }
        const dx = l.b.x - l.a.x, dz = l.b.z - l.a.z, d = Math.hypot(dx, dz) || 1;
        accepted.push(Lifts.stationFootprint(l.T, l[end], dx / d, dz / d, bottom));
      }
      if (!changed) continue;
      const plan = this.liftPlan(l.type, P(l.a), P(l.b), true, false, false);
      l.len = plan.len; l.vert = plan.vert;
      this.reprojectTowers(l, oldA, oldDir);
      this.rebuildLift(l);
      if (l.customTowers && l.issues.length) { l.customTowers = null; this.rebuildLift(l); notes.reset.push(l.name); }
      const up = Lifts.partnerAbove(l), down = Lifts.partnerBelow(l);
      if (up) this.rebuildLift(up);
      if (down) this.rebuildLift(down);
    }
    if (notes.moved) { this.pruneNodes(); this.version++; }
    return notes;
  },

  // Hand-placed pylons from a save made on coarser terrain: where carriers or riders now touch a bump
  // the old grid smoothed over, raise the pylons either side of it a metre at a time (at most MAX_RAISE),
  // free. Kept only if that clears every touch without a new problem; otherwise the lift stays as it was.
  clearFinerGround(only = null) {
    const MAX_RAISE = 4, raised = [];
    const hits = (l) => Lifts.inspect(l.T, l.profileP, l.a).samples.filter((x) => x.st === 'hit').map((x) => x.s);
    for (const l of only || this.lifts) {
      if (!l.customTowers || !l.customTowers.length || !l.profileP) continue;
      let at = hits(l);
      if (!at.length) continue;
      const orig = l.customTowers.map((t) => ({ ...t })), before = new Set(l.issues), up = new Map();
      for (let k = 0; k < MAX_RAISE * 2 && at.length; k++) {
        const bump = new Set();
        for (const s of at) {
          let lo = null, hi = null;
          for (const t of l.customTowers) {
            if (t.s <= s && (!lo || t.s > lo.s)) lo = t;
            if (t.s >= s && (!hi || t.s < hi.s)) hi = t;
          }
          for (const t of [lo, hi]) if (t && (up.get(t) || 0) < MAX_RAISE) bump.add(t);
        }
        if (!bump.size) break;
        for (const t of bump) { t.h += 1; up.set(t, (up.get(t) || 0) + 1); }
        this.rebuildLift(l);
        at = hits(l);
      }
      const isHit = (m) => /hit the snow|too low over the riders/.test(m);
      if (!at.length && l.issues.every((m) => before.has(m) || isHit(m))) raised.push(l.name);
      else { l.customTowers = orig; this.rebuildLift(l); }
    }
    return raised;
  },

  // A save made on another terrain model (the map was rebaked from sharper survey data): hand-placed
  // pylons that now fail inspection are lifted a little, and if that isn't enough the lift gets
  // automatic pylons. Returns { raised, auto } lift names.
  refitTerrain() {
    const raised = this.clearFinerGround(), auto = [];
    for (const l of this.lifts) {
      if (!l.customTowers || !l.customTowers.length || !l.issues.length || l.T.kind === 'belt') continue;
      const orig = l.customTowers, had = l.issues.length, wasOpen = l.opt.open;
      l.customTowers = null; this.rebuildLift(l);
      if (l.issues.length >= had) { l.customTowers = orig; this.rebuildLift(l); continue; }   // no better: leave it
      auto.push(l.name);
      if (!l.issues.length && wasOpen !== false && !l.planned) l.opt.open = true;
    }
    return { raised, auto };
  },

  // Where the player's pylons no longer fit beside a mid-station (its hall holds the rope there), the ones next to it go;
  // if that is not enough, the lift gets automatic pylons. Kept only if it helps. Returns the lifts changed.
  fitMidStations(lifts = this.lifts) {
    return lifts.filter((l) => {
      const [wa, wb] = Lifts.wings(l), own = l.customTowers, had = l.issues.length, hl = l.profileP.hl;
      if (!own || !had || !(wa || wb)) return false;
      for (const next of [own.filter((t) => (!wa || t.s > wa + 45) && (!wb || t.s < hl - wb - 45)), null]) {
        l.customTowers = next; this.rebuildLift(l);
        if (!l.issues.length) return true;
      }
      if (l.issues.length < had) return true;
      l.customTowers = own; this.rebuildLift(l);
      return false;
    });
  },

  // the same while playing, told to the player
  fitBeside(lifts) {
    const c = this.fitMidStations(lifts);
    if (c.length && typeof UI !== 'undefined' && UI.toast) UI.toast(`Hand-placed pylons beside the new mid-station of ${c[0].name} no longer fitted: they were taken out or replaced by automatic ones.`);
  },

  // Saves from before wheels carried the spans' load: wheel counts the player set that are now too few
  // for the rope hanging either side are raised to what it needs. Returns the names of lifts changed.
  addWheelsForLoad() {
    const changed = [];
    for (const l of this.lifts) {
      const P = l.profileP;
      if (!l.customTowers || !P || !P.trains || l.T.saddles || l.T.kind === 'surface') continue;
      let any = false;
      for (const t of P.trains) {
        const src = P.prof[t.i].src;
        if (t.i !== t.j || !src || !src.wheels || t.load / t.n <= SPAN_PER_WHEEL * 1.25) continue;
        src.wheels = Math.min(16, 2 * Math.ceil(t.load / SPAN_PER_WHEEL / 2)); any = true;
      }
      if (any) { const wasOpen = l.opt.open; this.rebuildLift(l); if (!l.issues.length && wasOpen) l.opt.open = true; changed.push(l.name); }
    }
    return changed;
  },

  // keep the player's pylons when a lift end moves: same ground positions, re-measured along the new line
  reprojectTowers(l, oldA, oldDir) {
    if (!l.customTowers) return;
    const hl = Math.hypot(l.b.x - l.a.x, l.b.z - l.a.z), ux = (l.b.x - l.a.x) / hl, uz = (l.b.z - l.a.z) / hl;
    l.customTowers = l.customTowers.map((t) => {
      const wx = oldA.x + oldDir.ux * t.s, wz = oldA.z + oldDir.uz * t.s;
      return { ...t, s: +((wx - l.a.x) * ux + (wz - l.a.z) * uz).toFixed(1) };
    }).filter((t) => t.s > 15 && t.s < hl - 15);
  },

  // ---------- moving, bending and straightening a lift ----------
  // A lift's whole line as points from the bottom up: its stations and curve pylons. The Move tool changes a copy of them:
  // moved, left out, or new ones (without a node) where a Poma is to bend. An end can be put at a lodge, another station or
  // a piste (to: that point). linePlan tells what the draft comes to, changeLine gives the lift that line.
  linePoints(l) { const secs = this.lineOf(l); return [secs[0].a, ...secs.map((x) => x.b)].map((n) => ({ x: n.x, z: n.z, node: n })); },
  // nothing but these (a lift's sections, a run) is at n: when they move, it does with its footpaths. Otherwise a lift leaves n,
  // joined to it by a footpath.
  ownSpot(n, own) { return !n.base && !n.food && [...n.runs, ...n.lifts].every((x) => own.includes(x)); },

  // Nothing is refused halfway: `bad` lists what has to change first and `warn` what the player should know, each with the
  // point (k) or the stretch above a point (leg) it is about. memo: stretches worked out before.
  linePlan(l, pts, memo = new Map()) {
    const T = l.T, secs = this.lineOf(l), was = this.linePoints(l), n = pts.length - 1, others = [...this.footprints(secs), ...this.works()], bad = [], warn = [];
    const flat = (p, q) => Math.hypot(q.x - p.x, q.z - p.z), up = (p, q) => Terrain.height(q.x, q.z) - Terrain.height(p.x, p.z);
    const name = (k) => (k === 0 ? 'bottom station' : k === n ? 'top station' : T.bends ? 'curve pylon' : 'mid-station');
    const leg = (p, q, many) => {
      const key = [p.x, p.z, q.x, q.z, many, sides.swap].join();
      if (!memo.has(key)) memo.set(key, this.liftPlan(l.type, { x: p.x, z: p.z }, { x: q.x, z: q.z }, true, false, false, many, sides));
      return memo.get(key);
    };
    const spots = pts.map((p, k) => {                 // where each point comes to stand
      const q = p.node, at = { x: p.x, z: p.z, moved: true };
      if (q && p.x === q.x && p.z === q.z) return { x: p.x, z: p.z, node: q };
      if (T.bends && k && k < n) return { ...at, node: q };
      if (p.to) return { ...this.freeStationSpot(T, p.to, pts[k ? k - 1 : 1], !k, others, l), moved: true };       // beside what stands there
      const own = this.ownSpot(q, secs), paths = own ? q.links : [q], near = paths.filter((m) => flat(m, p) <= WALK);
      if (near.length < paths.length) warn.push(near.length ? { k, tag: 'Loses a footpath', msg: `The ${name(k)} loses a footpath: it would be over ${WALK} m` }
        : { k, tag: 'Joined to nothing', msg: `The ${name(k)} is joined to nothing, over ${WALK} m from where it was. Put it on a piste, a lodge or a station, or join it later` });
      return own ? { ...at, node: q } : { ...at, home: near.length ? { x: q.x, z: q.z, node: q } : null };
    });
    const sides = Lifts.sides(T, Lifts.bendWays(spots), Lifts.bendStyle(l));      // of the line as it would be
    const legs = [], dirs = [], turns = [], src = [], crossed = new Set(), max = T.bends ? Lifts.maxBend(T, Lifts.bendStyle(l)) : 90;
    let trees = 0, price = 0, more = 0;
    for (let i = 0; i < n; i++) {
      const A = spots[i], B = spots[i + 1], d = flat(A, B);
      src[i] = secs.find((x) => x.a === pts[i].node) || src[i - 1];              // the section it was, or was part of
      dirs[i] = { x: (B.x - A.x) / (d || 1), z: (B.z - A.z) / (d || 1) };
      if (i && (turns[i] = Math.acos(clamp(dirs[i - 1].x * dirs[i].x + dirs[i - 1].z * dirs[i].z, -1, 1)) * 180 / Math.PI) > max) bad.push({ k: i, msg: `Turns ${Math.ceil(turns[i])}° (max ${max}°)` });
      if (!Terrain.inside(A.x, A.z) || !Terrain.inside(B.x, B.z)) { bad.push({ leg: i, msg: 'Outside the map' }); continue; }
      if (this.cramped(T, A, B, !i, i === n - 1)) { bad.push({ leg: i, msg: CRAMPED }); continue; }
      const q = legs[i] = leg(A, B, n > 1);
      if (up(A, B) < 0) bad.push({ leg: i, msg: `The ${name(i + 1)} must not be lower than the ${name(i)}` });
      else if (!q.ok) bad.push({ leg: i, msg: q.msg });
      if (q.steep) warn.push({ leg: i, msg: `${Math.round(q.grade * 100)}% steep in places (max ${Math.round(T.maxGrade * 100)}%)` });
      if (!A.moved && !B.moved && src[i].a === A.node && src[i].b === B.node) continue;         // as it was
      this.sitesAt(T, A, B, !i, i === n - 1).forEach((f, e) => {                  // a station that stays turns with its line: only what it didn't touch before counts
        const k = i + e, hits = others.filter((g) => Lifts.overlaps(f, g)), x = !spots[k].moved && secs.find((x) => (e ? x.b : x.a) === pts[k].node), was = x && this.sites(x)[e];
        if (hits.some((g) => !was || !Lifts.overlaps(was, g)) && !bad.some((b) => b.k === k)) bad.push({ k, msg: `The ${name(k)} would overlap another building` });
      });
      for (const x of this.crossings(A, B, l)) crossed.add(x.name);
      if (!src[i].planned) trees += Terrain.treesNear([A, B], (T.gauge + 8) * Lifts.scale(T)).length;
    }
    if (crossed.size) warn.push({ msg: `Crosses ${[...crossed].join(', ')}` });
    if (sides.mixed && !Lifts.sidesOf(l).mixed) bad.push({ msg: Lifts.ONE_WAY });
    if (sides.swap !== Lifts.sidesOf(l).swap) warn.push({ msg: Lifts.swapNote(sides.swap) });
    let keep = null;
    for (const x of secs) if (src.includes(x)) keep = x; else if (x.planned !== keep.planned) bad.push({ msg: 'Part of this lift is only a plan: build it or delete it before you take out the bend there' });
    // only what is longer than before is paid for, new curve pylons and the trees
    legs.forEach((q, i) => { if (!src[i].planned) { price += q.build - T.baseCost; more++; } });
    secs.forEach((x, i) => { if (!x.planned) { price -= leg(was[i], was[i + 1], secs.length > 1).build - T.baseCost; more--; } });
    const value = Math.max(0, price) + Math.max(0, more) * (T.bendCost || 0), cost = value + trees * TREE_COST;
    if (cost > Game.money) bad.push({ msg: `Not enough money (${money(cost)})` });
    const sum = (f) => legs.reduce((a, q) => a + f(q), 0);
    return { ok: !bad.length, msg: bad.length ? bad[0].msg : null, bad, warn, spots, legs, turns, src, cost, value, trees, len: sum((q) => q.len), vert: sum((q) => q.vert), rough: sum((q) => q.roughM),
      changed: n !== secs.length || spots.some((p) => p.moved) };
  },

  changeLine(l, pts) {
    const plan = this.linePlan(l, pts);
    if (!plan.ok) return plan;
    const { src, legs } = plan, secs = this.lineOf(l), head = secs[0], ran = secs.filter((x) => x.opt.open || x.awaitTrack);
    const old = new Map(secs.map((x) => [x, { a: x.a, b: x.b, at: { x: x.a.x, z: x.a.z }, dir: { ...x.dir } }]));
    for (const x of secs) this.evacuate(x);
    const out = secs.find((x) => x.exit), exit = out && out.exit; if (out) this.setExit(out, null);
    for (const x of secs) for (const m of [x.a, x.b]) m.lifts = m.lifts.filter((y) => y !== x);
    const at = plan.spots.map((p, k) => {
      const q = pts[k].node;
      if (!p.moved) return q;
      if (q && p.node === q) { this.moveNode(q, p.x, p.z); return q; }
      this.resolveJunction(p);
      const N = this.pointNode(p);
      if (q && this.ownSpot(q, secs)) for (const s of Game.skiers) if (s.node === q) s.node = N;       // their station has gone there
      return N;
    });
    head.line = legs.length > 1 ? head.line || this.newLine() : null;
    for (const x of secs) if (!src.includes(x)) {     // the section above a bend that is taken out
      this.lifts.splice(this.lifts.indexOf(x), 1); this.group.remove(x.vis); Lifts.dispose(x.vis); x.label.remove();
      head.cost += x.cost; head.retPaid = (head.retPaid || 0) + (x.retPaid || 0);
    }
    let reset = false;
    legs.forEach((q, i) => {
      const x = src[i], o = old.get(x);
      if (x === src[i - 1]) return;
      Object.assign(x, { a: at[i], b: at[i + 1], len: q.len, vert: q.vert });
      x.a.lifts.push(x); x.b.lifts.push(x);
      if (x.customTowers && (pts[i].node !== o.a || pts[i + 1].node !== o.b)) { x.customTowers = null; reset = true; }
      this.reprojectTowers(x, o.at, o.dir);
    });
    legs.forEach((q, i) => {                          // the stretch above a new bend
      const x = src[i];
      if (x !== src[i - 1]) return;
      const above = this.buildLift({ ...q, a: { node: at[i] }, b: { node: at[i + 1] }, planned: x.planned, oldTrack: x.oldTrack, line: head.line }, true, { ...x.opt }, x.name);
      above.cost = above.retPaid || 0;              // (only its share of a way down, paid as it was built)
    });
    const now = this.lineOf(head), built = now.filter((x) => !x.planned), len = built.reduce((a, x) => a + x.len, 0);
    for (const x of now) { const L = Math.hypot(x.b.x - x.a.x, x.b.z - x.a.z), ux = (x.b.x - x.a.x) / L, uz = (x.b.z - x.a.z) / L; x.dir = { ux, uz, px: -uz, pz: ux }; }       // (each is drawn after its neighbours' directions)
    for (const x of now) {
      this.rebuildLift(x);
      Object.assign(x.label.pos, { x: x.a.x, y: x.a.y + Math.max(x.T.towerH, 6) * Lifts.hScale(x.T) + 26 * Lifts.scale(x.T), z: x.a.z });
      const own = x.customTowers, had = x.issues.length;
      if (!own || !had) continue;
      x.customTowers = null; this.rebuildLift(x);                                 // do automatic pylons fit the new line better?
      if (x.issues.length < had) reset = true; else { x.customTowers = own; this.rebuildLift(x); }
    }
    const lost = exit && !this.fitExit(head, exit);
    for (const x of built) { this.clearForLift(x); x.cost += (plan.value * x.len) / len; }
    if (plan.cost) Game.spend(plan.cost);
    // it goes on running if it passes the inspection; a drag lift opens by itself once its new track is graded
    let shut = false;
    for (const part of l.T.bends ? [built] : built.map((x) => [x])) {
      if (!part.some((x) => ran.includes(x))) continue;
      const fails = part.some((x) => x.issues.length);
      if (fails || part.some((x) => !x.opt.open)) this.setLiftOpen(part[0], !fails);
      if (fails) { shut = true; for (const x of part) x.awaitTrack = !!x.track; }
    }
    this.pruneNodes();
    this.version++;
    return { ...plan, lift: head, reset, shut, lost };
  },

  // ---------- middle drop-offs (halfway exits) of drag lifts ----------
  exitOf(l) { return this.whole(l).map((x) => x.exit).find(Boolean) || null; },
  // One at the place of its track nearest to (x, z), on that side of it. A piste or station close by is joined with a short path.
  // except: the drop-off being moved there; only the trees cost then.
  exitPlan(l, x, z, except = null) {
    const E = Lifts.EXIT, T = l.T, near = 45, out = { ok: false, x, z, cost: 0 }; let q = null, best = Infinity, s = 0, side = 1;
    for (const y of this.whole(l)) {
      const p = Lifts.exitAt(y, { x, z }), t = clamp(p.s, 0, y.profileP.hl), d = Math.hypot(p.s - t, p.off);
      if (d < best) { best = d; q = y; s = t; side = p.off < 0 ? -1 : 1; }
    }
    s = Lifts.exitSpot(q, s);
    if (s == null) return { ...out, msg: `No room for a drop-off here: it takes ${Math.round(18.5 * T.speed)} m between two pylons, ${Math.round(E.clear * Lifts.scale(T))} m from the stations` };
    const u = Lifts.scale(T), out1 = E.out * u, off = side * ((T.gauge + (T.dual ? T.ropes[1] : 0)) * u + out1), { ux, uz, px, pz } = q.dir, p = { x: q.a.x + ux * s + px * off, z: q.a.z + uz * s + pz * off };
    const rise = (Terrain.height(p.x, p.z) - Terrain.height(p.x - px * side * out1, p.z - pz * side * out1)) / out1;       // from the track to the exit
    Object.assign(out, p, { l: q, s, side, up: this.whole(l).slice(0, this.whole(l).indexOf(q)).reduce((a, y) => a + y.profileP.hl, 0) + s });
    const n = this.nearestNode(p.x, p.z, near, except), r = this.nearestRunPoint(p.x, p.z, near, null, true), far = (o) => (o ? Math.hypot(o.x - p.x, o.z - p.z) : Infinity);
    if (far(n) < 5) out.node = n;                      // (an earlier exit's place, where pistes still start)
    out.home = far(r) < far(n) ? { x: r.x, z: r.z, junction: r } : n && { x: n.x, z: n.z, node: n };
    out.cost = l.planned ? 0 : (except ? 0 : E.cost) + Terrain.treesNear([p], 10).length * TREE_COST;
    if (!Terrain.inside(p.x, p.z)) return { ...out, msg: 'Outside the map' };
    if (this.within([...this.footprints(), ...this.works()], p.x, p.z, 6)) return { ...out, msg: 'Something stands in the way there' };
    if (rise > E.rise || rise < -E.fall) return { ...out, msg: `The ground ${rise > 0 ? 'rises' : 'falls'} too steeply beside the track here (${Math.round(100 * Math.abs(rise))}%), so riders couldn't ski off. Try the other side or another place` };
    if (out.cost && out.cost > Game.money) return { ...out, msg: `Not enough money (${money(out.cost)})` };       // (a free move works in debt too)
    return { ...out, ok: true };
  },
  // the drag lift without one whose track runs nearest to p
  dragNear(p) {
    let best = null, d = 70;
    for (const l of this.lifts) if (l.T.kind === 'surface' && !this.whole(l).some((x) => x.exit)) {
      const q = Lifts.exitAt(l, p), e = Math.hypot(q.off, q.s - clamp(q.s, 0, l.profileP.hl));
      if (e < d) { d = e; best = l; }
    }
    return best;
  },
  addExit(plan) {
    const l = plan.l;
    if (!plan.ok) return plan;
    if (!l.planned) { Terrain.clearTrees([plan], 10); l.cost += Lifts.EXIT.cost; Game.spend(plan.cost); }
    this.joinExit(l, plan.node || this.addNode(plan.x, plan.z), plan.home); this.version++;
    return plan;
  },
  // By hand: the drop-off gets the path the preview showed. Pistes that start at its old place stay there, walked to if near.
  moveExit(plan) {
    if (!plan.ok) return plan;
    const from = this.whole(plan.l).find((x) => x.exit), n = from.exit;
    if (!from.planned) { Terrain.clearTrees([plan], 10); Game.spend(plan.cost); from.cost -= Lifts.EXIT.cost; plan.l.cost += Lifts.EXIT.cost; }
    this.setExit(from, null); this.rebuildLift(from);
    let m = plan.node || (Math.hypot(n.x - plan.x, n.z - plan.z) < 5 ? n : null);
    if (!m && n.runs.length) m = this.addNode(plan.x, plan.z);
    else if (!m) { m = n; this.moveNode(n, plan.x, plan.z); }
    this.joinExit(plan.l, m, plan.node ? null : plan.home);
    if (m !== n && n.runs.length && Math.hypot(m.x - n.x, m.z - n.z) <= WALK) this.linkNodes(m, n);
    this.pruneNodes(); this.version++;
    if (!this.nodes.includes(n)) for (const s of Game.skiers) if (s.node === n) s.node = m;      // (who stood there)
    return plan;
  },
  removeExit(l) {
    const back = l.planned ? 0 : Lifts.EXIT.cost / 2;
    this.setExit(l, null); l.cost -= 2 * back; Game.money += back;
    this.rebuildLift(l); this.pruneNodes(); this.version++;
    return back;
  },
  setExit(l, n) {
    if (l.exit) l.exit.lifts = l.exit.lifts.filter((x) => x !== l);
    l.exit = n; if (n) n.lifts.push(l);
  },
  joinExit(l, n, to) {
    this.setExit(l, n);
    if (to) { this.resolveJunction(to); this.linkNodes(n, to.node); }
    this.rebuildLift(l);
  },
  // A lift that has moved: its exit stays if the track still passes beside it, or else goes along, with a path to the pistes left behind.
  fitExit(l, n) {
    const q = this.whole(l).find((x) => { const u = Lifts.scale(x.T), e = Lifts.exitAt(x, n), d = Math.abs(e.off) - Lifts.gauge(x.T); return d > 5 * u && d < 20 * u && Math.abs(Lifts.exitSpot(x, e.s) - e.s) < 1; });
    if (q) { this.joinExit(q, n); return true; }
    const p = this.exitPlan(l, n.x, n.z, n);
    if (!p.l) return false;
    if (n.runs.length) this.joinExit(p.l, this.addNode(p.x, p.z), Math.hypot(p.x - n.x, p.z - n.z) <= WALK ? { node: n } : p.home);
    else { this.setExit(p.l, n); this.moveNode(n, p.x, p.z); this.joinExit(p.l, n, n.links.length ? null : p.home); }
    return true;
  },
  // a station or curve pylon moves, and its footpaths with it as far as they reach
  moveNode(n, x, z) {
    const to = n.links;
    this.unlinkNode(n);
    Object.assign(n, { x, z, y: Terrain.height(x, z) }); n.vis.position.set(x, n.y, z);
    for (const m of to) if (Math.hypot(m.x - x, m.z - z) <= WALK) this.linkNodes(n, m);
  },

  // ---------- the Terraform tool ----------
  // A brush stroke along pts, levelling the ground to height y: flat within `half`, blending back
  // to the natural slope over `margin`. Stored with the other earthworks, so it is saved and replayed.
  // Its brush: 'level' to the start height, 'slope' from the start height down/up to the end's
  // in an even ramp (a lift track), or 'smooth' the bumps away and keep the hill's lie. 'raise' and 'lower' change its
  // height by up to `by` metres in a soft mound or hollow, 'back' puts the untouched mountain back.
  flattenOp(pts, y, r, mode = 'level', by = 0) {
    const P = pts.length === 1 ? [pts[0], pts[0]] : pts;
    if (mode === 'raise' || mode === 'lower' || mode === 'back') {
      const soft = mode === 'back' ? 0.35 : 0.85, op = earthOp(P.map((p) => ({ x: p.x, z: p.z, y })), r * (1 - soft));
      return { ...op, margin: +(r * soft).toFixed(1), bank: undefined, ...(mode === 'back' ? { back: 1 } : { add: mode === 'raise' ? by : -by }) };
    }
    let ys = P.map(() => y);
    if (mode === 'slope' && pts.length > 1) {
      const end = P[P.length - 1], y1 = Terrain.height(end.x, end.z), d = [0];
      for (let k = 1; k < P.length; k++) d.push(d[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z));
      const L = d[d.length - 1] || 1;
      ys = d.map((s) => y + (y1 - y) * (s / L));
    }
    const at = P.map((p, k) => ({ x: p.x, z: p.z, y: ys[k] }));
    if (mode === 'smooth') return { ...earthOp(at, r * 0.65), margin: +(r * 0.55).toFixed(1), bank: undefined, smooth: Math.round(r * 0.5) };
    return earthOp(at, r * 0.7 + Terrain.cell / 2);      // a little more, as the ground is a 10 m grid: the brush's middle comes out level
  },
  flattenPlan(op) {
    const ew = Terrain.computeEarthwork(op), trees = Terrain.treesNear(op.pts, op.half).length;
    const volume = ew.cut + ew.fill, cost = volume * EARTH_COST + trees * TREE_COST;
    const out = { op, ew, trees, volume, cost, ok: false };
    if (op.pts.some((p) => this.within(Snow.sites(), p.x, p.z, op.half))) return { ...out, msg: 'A reservoir is there: remove it first (🌨️ Snowmaking)' };
    const dams = Avalanche.sites();
    if (op.pts.some((p) => this.within(dams, p.x, p.z, op.half))) return { ...out, msg: 'An avalanche dam is there: remove it first (❄ Avalanches)' };
    if (volume < 1) return { ...out, msg: op.back ? 'Nothing was dug or filled here' : op.smooth ? 'The ground here is already smooth' : 'The ground here is already level' };
    if (cost > Game.money) return { ...out, msg: `Not enough money (${money(cost)})` };
    return { ...out, ok: true, msg: null };
  },
  flatten(plan) {
    Terrain.clearTrees(plan.op.pts, plan.op.half);
    Game.dig(plan.op);
    Game.spend(plan.cost);
    this.refreshHeights();                          // stations, runs and lifts follow the new ground
    this.version++;
  },

  // ---------- restaurants ----------
  foodFootprint(n, type = n.food.type, rot = n.food.rot || 0) {
    const T = FOOD_TYPES[type], ux = Math.sin(rot), uz = Math.cos(rot), td = T.td;
    const back = T.d / 2 + 2, ahead = T.d / 2 - 2 + td, mid = (ahead - back) / 2;   // building behind, terrace ahead
    const k = Lifts.real;
    return { cx: n.x + ux * mid * k, cz: n.z + uz * mid * k, ux, uz, hl: ((ahead + back) / 2) * k, hw: (T.w / 2 + 2) * k };
  },
  // Where a restaurant of this type would go at (x, z): it joins the nearest station, lodge or piste
  // within FOOD_REACH by a footpath, and faces its terrace down the fall line.
  foodPlan(type, x, z) {
    const T = FOOD_TYPES[type], out = { ok: false, type, T, x, z, cost: T.cost };
    if (!Terrain.inside(x, z)) return { ...out, msg: 'Outside the map' };
    let attach = null, bd = FOOD_REACH;
    for (const n of this.nodes) {
      if (n.food) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; attach = { x: n.x, z: n.z, y: n.y, node: n }; }
    }
    const j = this.nearestRunPoint(x, z, Math.min(bd, FOOD_REACH));
    if (j && Math.hypot(j.x - x, j.z - z) < bd - 20) { bd = Math.hypot(j.x - x, j.z - z); attach = { x: j.x, z: j.z, y: j.y, junction: j }; }
    if (!attach) return { ...out, msg: `Build it within ${FOOD_REACH} m of a lift station, a piste or a lodge, so guests can get there` };
    if (Terrain.slope(x, z) > 0.7) return { ...out, attach, msg: 'Too steep to build here' };
    const e = 10, gx = Terrain.height(x + e, z) - Terrain.height(x - e, z), gz = Terrain.height(x, z + e) - Terrain.height(x, z - e);
    const rot = Math.hypot(gx, gz) > 0.5 ? Math.atan2(-gx, -gz) : Math.atan2(attach.x - x, attach.z - z);   // terrace downhill
    const fp = this.foodFootprint({ x, z }, type, rot);
    if ([...this.footprints(), ...this.works()].some((f) => Lifts.overlaps(fp, f))) return { ...out, attach, rot, fp, msg: 'It would overlap another building' };
    const under = [];
    for (let u = -1; u <= 1; u += 0.25) for (let v = -1; v <= 1; v += 0.25) under.push({ x: fp.cx + fp.ux * fp.hl * u - fp.uz * fp.hw * v, z: fp.cz + fp.uz * fp.hl * u + fp.ux * fp.hw * v });
    const pistes = this.fieldsNear(boxOf(under, 5));
    if (under.some((q) => pistes.some((f) => Piste.depth(f, Math.round(q.x / FINE), Math.round(q.z / FINE)) > 0))) return { ...out, attach, rot, fp, msg: 'It would stand on a piste: build it beside' };
    const trees = Terrain.treesNear([{ x, z }], T.w / 2 + 8).length, cost = T.cost + trees * TREE_COST;
    let drop = 0;
    for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cx = fp.cx + fp.ux * fp.hl * px - fp.uz * fp.hw * pz, cz = fp.cz + fp.uz * fp.hl * px + fp.ux * fp.hw * pz;
      drop = Math.max(drop, Terrain.height(x, z) - Terrain.height(cx, cz));
    }
    const res = { ...out, attach, rot, fp, trees, cost, walk: bd, drop: Math.min(drop + 1, 30) };
    if (cost > Game.money) return { ...res, msg: 'Not enough money' };
    return { ...res, ok: true, msg: null };
  },
  buildFood(plan) {
    const p = { ...plan.attach };
    this.resolveJunction(p);
    if (!p.node) return null;
    const used = new Set(this.nodes.filter((n) => n.food).map((n) => n.food.name));
    const name = (plan.T.deck ? DECK_NAMES : FOOD_NAMES).find((x) => !used.has(x)) || `${plan.T.name} ${this.nodes.filter((n) => n.food).length + 1}`;
    const n = this.addNode(plan.x, plan.z, { food: { type: plan.type, name, rot: plan.rot, drop: plan.drop } });
    this.linkNodes(n, p.node);
    Terrain.clearTrees([{ x: plan.x, z: plan.z }], plan.T.w / 2 + 8);
    Game.spend(plan.cost);
    this.version++;
    return n;
  },
  foodNear(x, z, r = 30) {
    let best = null, bd = r;
    for (const n of this.nodes) if (n.food) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } }
    return best;
  },
  removeFood(n) {
    const exit = n.links.find((m) => !m.food) || n.links[0] || null;
    for (const s of Game.skiers) if (s.node === n && (s.state === 'eat' || s.state === 'atNode')) {
      Game.leaveTable(s); s.state = 'atNode'; s.node = exit || s.node;
    }
    Game.money += FOOD_TYPES[n.food.type].cost * 0.5;
    if (n.label) n.label.remove();
    delete n.food; n.label = null;
    this.group.remove(n.vis); disposeGroup(n.vis);
    if (n.runs.length || n.lifts.length) { n.vis = makeNodeVisual(n); this.group.add(n.vis); }
    else { this.nodes = this.nodes.filter((x) => x !== n); this.unlinkNode(n); }
    this.pruneNodes();                               // its junction on a piste may be free now
    this.version++;
  },

  // A lift end that nothing leads to or from: no lodge, run, footpath or other lift section.
  isolatedEnd(l, end) {
    const n = l[end];
    return !n.base && !n.runs.length && !n.links.length && n.lifts.every((x) => x === l);
  },

  // Player joins a station (or a restaurant: footpathPlanAt) to a lodge, another station, a restaurant or a
  // point on a piste with a footpath (free).
  footpathPlanAt(n, t) {
    if (!t || !(t.node || t.junction)) return { ok: false, msg: 'Point at a lodge, a lift station or a piste' };
    if (t.node === n) return { ok: false, msg: 'That is this place itself' };
    if (t.node && n.links.includes(t.node)) return { ok: false, msg: 'Already joined by a footpath' };
    const d = Math.hypot(t.x - n.x, t.z - n.z);
    if (d > WALK) return { ok: false, msg: `Too far (${Math.round(d)} m, max ${WALK} m of footpath)` };
    return { ok: true, msg: null, n, t, d };
  },
  addFootpathAt(n, t) {
    const fp = this.footpathPlanAt(n, t);
    if (!fp.ok) return fp;
    const p = { ...t };
    this.resolveJunction(p);
    if (!p.node) return { ok: false, msg: 'That piste changed, point at it again' };
    this.linkNodes(fp.n, p.node);
    this.version++;
    return fp;
  },

  // Take away one footpath (between nodes a and b).
  removeFootpath(a, b) {
    if (!a.links.includes(b)) return { ok: false, msg: 'No footpath there' };
    a.links = a.links.filter((x) => x !== b); b.links = b.links.filter((x) => x !== a);
    this.paths = this.paths.filter((p) => {
      if (!((p.a === a && p.b === b) || (p.a === b && p.b === a))) return true;
      this.group.remove(p.vis); disposeGroup(p.vis); return false;
    });
    this.pruneNodes();
    this.version++;
    return { ok: true };
  },
  // Unhook a piste from a station: cut it 30 metres out (a short one after a third) and drop the stub, so it starts
  // (or ends) on its own there. Join it somewhere else with a footpath, or extend it.
  detachRun(r, n) {
    if (r.a !== n && r.b !== n) return { ok: false, msg: 'That piste does not start or end here' };
    const cum = r.path.cum, L = r.path.length, gap = Math.min(30, L / 3);
    if (cum.length < 3) return { ok: false, msg: 'That piste is too short to unhook. Remove it instead' };
    let i = 1;
    if (r.a === n) { while (i < cum.length - 2 && cum[i] < gap) i++; }
    else { i = cum.length - 2; while (i > 1 && L - cum[i] < gap) i--; }
    const J = this.splitRun(r, i);
    const stub = this.runs.find((x) => (x.a === n && x.b === J) || (x.a === J && x.b === n));
    if (stub) this.remove(stub);
    this.version++;
    return { ok: true, node: J };
  },
  nameOf(n) { return n.base ? n.name || 'lodge' : n.food ? n.food.name : n.lifts.length ? (n.lifts[0].exit === n ? `${n.lifts[0].name}'s middle drop-off` : `${n.lifts[0].name} station`) : n.runs.length ? `piste ${n.runs[0].name}` : 'a junction'; },
  // what an end p of a run is joined to, in words; null = nothing
  joinedTo(p, run = null) {
    const n = p.node, r = p.junction ? p.junction.run : n && n.runs.find((x) => x !== run), m = n && n.links.find((x) => Math.hypot(x.x - p.x, x.z - p.z) <= WALK);
    return n && (n.base || n.food || n.lifts.length) ? this.nameOf(n) : r ? r.name : m ? `a footpath to ${this.nameOf(m)}` : null;
  },
  // A place's footpaths, for its panel
  footpaths(n) {
    return n.links.map((m) => ({ kind: 'path', m, label: `🥾 footpath to ${this.nameOf(m)} · ${Math.round(Math.hypot(m.x - n.x, m.z - n.z))} m` }));
  },

  // What a station connects to, for the lift panel: pistes, other lifts, lodges and footpaths.
  connections(l, end) {
    const n = l[end], own = this.whole(l), out = [];
    if (n.base) out.push({ kind: 'base', label: `${n.village ? '🏘' : '🏠'} ${n.name || 'Lodge'}` });
    for (const r of n.runs) out.push({ kind: 'run', r, label: `⛷ ${r.name} · ${DIFF[r.diff].name.toLowerCase()} ${r.a === n ? 'starts' : 'ends'} here` });
    for (const x of n.lifts) if (!own.includes(x)) out.push({ kind: 'lift', label: `🚡 ${x.name} (${x.a === n ? 'bottom' : x.b === n ? 'top' : 'middle drop-off'})` });
    return out.concat(this.footpaths(n));
  },

  // footpath between a moved station and the node it belongs to; skiers walk it freely
  linkNodes(a, b) {
    if (!a || !b || a === b || a.links.includes(b)) return;
    a.links.push(b); b.links.push(a);
    const pts = [], n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6));
    for (let k = 0; k <= n; k++) { const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n; pts.push({ x, y: Terrain.height(x, z), z }); }
    const vis = Piste.skin(pts, 6, [a, b].some((n) => n.lifts.some((l) => l.exit === n)) ? 0xc3cfdd : 0xb9ab98, [], 'path');      // (from a halfway exit: ski tracks)
    this.group.add(vis);
    this.paths.push({ a, b, vis });
  },
  unlinkNode(n) {
    for (const m of n.links) m.links = m.links.filter((x) => x !== n);
    n.links = [];
    this.paths = this.paths.filter((p) => {
      if (p.a !== n && p.b !== n) return true;
      this.group.remove(p.vis); disposeGroup(p.vis); return false;
    });
  },
  // Every node a skier can walk to from n: the whole network of footpaths, not just the next hop
  // (a station moved beside another moved station hangs two paths away from the lodge).
  hubOf(n) {
    if (!n.links || !n.links.length) return [n];
    const out = [n];
    for (let i = 0; i < out.length; i++) for (const m of out[i].links) if (!out.includes(m)) out.push(m);
    return out;
  },

  buildLift(plan, free = false, opt = null, name = null) {
    this.resolveJunction(plan.a); this.resolveJunction(plan.b);
    const A = this.pointNode(plan.a), B = this.pointNode(plan.b), T = plan.T;
    const l = { kind: 'lift', id: this.seq.lift++, type: plan.type, T, a: A, b: B, len: plan.len, vert: plan.vert,
                cost: plan.build, queue: [], carriers: [], clock: 0, dist: 0, nextD: 0, next: T.dwell || 0,
                opt: Object.assign(Lifts.defaultOpt(), opt || {}), ridesToday: 0, customTowers: plan.customTowers || (plan.manual ? [] : null), wedges: plan.wedges || [],
                planned: !!plan.planned };
    if (l.planned) { l.opt.open = false; l.cost = 0; free = true; }
    if (plan.manual) l.opt.open = false;           // opens once the pylons pass inspection
    l.name = name || `L${l.id}`;
    if (plan.oldTrack) l.oldTrack = true;          // built before tracks had to be graded
    if (plan.exit) this.setExit(l, plan.exit);
    if (plan.joinWith) {
      const j = plan.joinWith;
      l.line = j.line = j.line || this.newLine();
      l.name = name || j.name;
      for (const k of ['color', 'pylon', 'station', 'bend']) if (j.opt[k] != null && l.opt[k] == null) l.opt[k] = j.opt[k];
      if (T.kind !== 'tram') { l.opt.speed = j.opt.speed; l.opt.density = j.opt.density; }   // carriers ride through: one rope speed
    } else if (plan.line) l.line = plan.line;
    Lifts.build(l);
    if (l.issues.length || l.planned) l.opt.open = false;
    if (l.issues.length && !l.planned && l.track) l.awaitTrack = true;   // opens by itself once the track is graded
    this.group.add(l.vis);
    l.label = Labels.add('', 'queue', { x: A.x, y: A.y + Math.max(T.towerH, 6) * Lifts.hScale(T) + 26 * Lifts.scale(T), z: A.z });
    A.lifts.push(l); B.lifts.push(l); this.lifts.push(l);
    if (plan.joinWith || (T.bends && l.line)) {       // now that it's registered: the other section's terminal becomes the shared station,
      const beside = [Lifts.partnerBelow(l), Lifts.partnerAbove(l)].filter(Boolean);   // and a bent line's ends know which are curve pylons
      for (const x of [...beside, l]) this.rebuildLift(x);
      if (!free) this.fitBeside(beside);
    }
    if (!free) this.clearForLift(l);
    if (!free) Game.spend(plan.cost);
    this.version++;
    return l;
  },

  // Everything standing where the ground was dug or filled since the last time follows it.
  refreshHeights() {
    const c = Terrain.cell, q = Terrain.dirty, far = 80; Terrain.dirty = null;
    const moved = (...p) => !q || (Math.max(...p.map((v) => v.x)) > q.i0 * c - far && Math.min(...p.map((v) => v.x)) < q.i1 * c + far && Math.max(...p.map((v) => v.z)) > q.j0 * c - far && Math.min(...p.map((v) => v.z)) < q.j1 * c + far);
    for (const n of this.nodes) {
      if (!moved(n)) continue;
      n.y = Terrain.height(n.x, n.z); n.vis.position.y = n.y;
      if (n.village) {                                 // its houses sit on the ground around it: lay them out again
        this.group.remove(n.vis); disposeGroup(n.vis);
        n.vis = makeNodeVisual(n); this.group.add(n.vis);
      }
      if (n.label) n.label.pos.y = n.y + 40 * Lifts.real;
    }
    for (const p of this.paths.filter((p) => moved(p.a, p.b))) {          // footpaths follow the new ground
      this.paths.splice(this.paths.indexOf(p), 1);
      this.group.remove(p.vis); disposeGroup(p.vis);
      p.a.links = p.a.links.filter((x) => x !== p.b); p.b.links = p.b.links.filter((x) => x !== p.a);
      this.linkNodes(p.a, p.b);
    }
    for (const r of this.runs) {
      if (!moved({ x: r.box.x0, z: r.box.z0 }, { x: r.box.x1, z: r.box.z1 })) continue;
      if (!(r.planned && r.gradeDeg)) layOnGround(r.dense);   // graded plans keep their target
      this.placeRun(r); this.stale.add(r);
    }
    const now = new Map(this.rateRuns().filter((r) => !r.planned).map((r) => [r.name, r]));
    for (const r of now.values()) UI.toast(`${r.name} is now ${DIFF[r.diff].name.toLowerCase()} (steepest ${Math.round(r.maxG * 100)}%): the ground under it changed.`);
    for (const l of this.lifts) {
      if (!moved(l.a, l.b)) continue;
      this.group.remove(l.vis); Lifts.dispose(l.vis);
      Lifts.build(l); this.group.add(l.vis);
      l.label.pos.y = l.a.y + Math.max(l.T.towerH, 6) * Lifts.hScale(l.T) + 26 * Lifts.scale(l.T);
    }
    for (const l of this.lifts) if (l.awaitTrack && !l.planned && this.lifts.includes(l)) {   // the ground changed: does it pass now?
      if (this.lineInfo(l).issues.length) continue;
      for (const x of this.whole(l)) x.awaitTrack = false;
      if (this.setLiftOpen(l, true) && typeof UI !== 'undefined' && UI.toast) UI.toast(`${l.name} passed the inspection of its track and is open`);
    }
  },

  // Grade the riders' track of a drag lift (all of a bent line): what it takes, and doing it.
  gradeTrackPlan(l) {
    const ops = Lifts.trackGradeOps(this.whole(l));
    let volume = 0, cost = 0, trees = 0;
    for (const op of ops) { const p = this.flattenPlan(op); volume += p.volume; cost += p.cost; trees += p.trees; }
    const out = { ops, volume, cost, trees, ok: false };
    if (!ops.length) return { ...out, msg: 'This lift has no track to grade' };
    if (volume < 1) return { ...out, msg: 'The track is already graded' };
    if (cost > Game.money) return { ...out, msg: `Not enough money (${money(cost)})` };
    return { ...out, ok: true };
  },
  gradeTrack(l) {
    const plan = this.gradeTrackPlan(l);
    if (!plan.ok) return plan;
    for (const op of plan.ops) { Terrain.clearTrees(op.pts, op.half); Game.dig(op); }
    Game.spend(plan.cost);
    for (const x of this.whole(l)) { x.oldTrack = false; if (!x.opt.open) x.awaitTrack = true; }
    this.refreshHeights();
    // filling the track can bring the ground up under hand-placed pylons' rope: lift them clear (up to 4 m)
    const raised = this.clearFinerGround(this.whole(l));
    if (raised.length && l.awaitTrack && !this.lineInfo(l).issues.length) { for (const x of this.whole(l)) x.awaitTrack = false; this.setLiftOpen(l, true); }
    this.version++;
    return { ...plan, raised, issues: this.lineInfo(l).issues };
  },

  newLine() { return 'ln-' + Math.random().toString(36).slice(2, 10); },

  rebuildLift(l) {
    l._ql = null; this.group.remove(l.vis); Lifts.dispose(l.vis); Lifts.build(l); this.group.add(l.vis);
    this.settleDown(l);
    // a new bend can swap a T-bar's cables, or move a split lift's way down: every section of the line has to follow
    for (const x of this.whole(l)) if (x !== l && x.profileP && (x.profileP.swap !== l.profileP.swap || x.downKey !== l.downKey)) this.rebuildLift(x);
  },
  // A split lift's own return pylons: metres along the way down, from the bottom, kept on the line's first section.
  // Adds one at s, or takes away the one of the player's there.
  toggleDownPylon(l, s) {
    const head = this.head(l), at = head.opt.ret || [], i = at.findIndex((v) => Math.abs(v - s) < 12);
    head.opt.ret = i >= 0 ? at.filter((_, k) => k !== i) : [...at, +s.toFixed(1)];
    for (const x of this.whole(head)) this.rebuildLift(x);
  },
  // A split lift's way down is paid for on its own, whatever changed the line: what it now costs more (or less) than was
  // paid (retPaid, saved with the lift), and its strip through the trees. Not while a save is being loaded.
  settleDown(l) {
    if (l.planned || this.loading) return;
    const d = (l.retCost || 0) - (l.retPaid || 0);
    if (d) { l.cost += d; Game.spend(d); l.retPaid = l.retCost; }
    Lifts.clearDown(l);
  },

  // A bent Poma is one lift, stored as sections between its curve pylons: these see it whole.
  whole(l) { return l && l.kind === 'lift' && l.T.bends && l.line ? this.lineOf(l) : [l]; },
  head(l) { return this.whole(l)[0]; },
  lineInfo(l) {
    const secs = this.whole(l), sum = (f) => secs.reduce((a, x) => a + f(x), 0), h = secs[0];
    return { secs, head: h, tail: secs[secs.length - 1], bends: secs.length - 1,
      len: sum((x) => x.len), vert: sum((x) => x.vert), towers: sum((x) => x.towers || 0) + secs.length - 1,
      ride: sum((x) => Lifts.rideTime(x)), cost: sum((x) => x.cost), daily: sum((x) => Lifts.dailyCost(x)),
      issues: secs.flatMap((x) => x.issues || []), custom: secs.some((x) => x.customTowers),
      queue: h.queue, open: secs.every((x) => x.opt.open), planned: secs.some((x) => x.planned) };
  },
  rename(l, name) { for (const x of this.whole(l)) x.name = name; },

  lineOf(l) {
    if (!l.line) return [l];
    let first = l; while (Lifts.partnerBelow(first)) first = Lifts.partnerBelow(first);
    const out = [first]; let x = first; while ((x = Lifts.partnerAbove(x))) out.push(x);
    return out;
  },

  // Insert a station at distance s along lift l: the lift becomes two sections of one line.
  midStationPlan(l, s) {
    const T = l.T, hl = Math.hypot(l.b.x - l.a.x, l.b.z - l.a.z);
    if (!Lifts.canHaveStations(T)) return { ok: false, msg: `${T.name}s can't have intermediate stations` };
    const x = l.a.x + l.dir.ux * s, z = l.a.z + l.dir.uz * s, y = Terrain.height(x, z);
    if (s <= 0 || s >= hl || this.cramped(T, l.a, { x, z }, !Lifts.partnerBelow(l), false) || this.cramped(T, { x, z }, l.b, false, !Lifts.partnerAbove(l))) return { ok: false, msg: 'Too close to the next station: they would stand in each other' };
    if (y < l.a.y || y > l.b.y) return { ok: false, msg: 'The station must not be lower than the bottom or higher than the top' };
    const cost = l.planned ? 0 : T.baseCost * 0.45 + 40000;
    if (cost > Game.money) return { ok: false, msg: 'Not enough money', cost };
    return { ok: true, x, z, y, s, cost, raise: Lifts.raise(T, { x, z }, [l.a, l.b]) };
  },
  addMidStation(l, s) {
    const plan = this.midStationPlan(l, s);
    if (!plan.ok) return plan;
    this.evacuate(l);
    const M = this.addNode(plan.x, plan.z);
    const top = l.b, P = (n) => ({ x: n.x, z: n.z, node: n });
    const p2 = this.liftPlan(l.type, P(M), P(top), true, false, false);
    p2.planned = l.planned;
    if (l.customTowers) p2.customTowers = l.customTowers.filter((t) => t.s > s + 20).map((t) => ({ ...t, s: t.s - s }));
    p2.wedges = l.wedges.filter((w) => w > s).map((w) => w - s); l.wedges = l.wedges.filter((w) => w <= s);
    // shorten l to the lower section
    top.lifts = top.lifts.filter((x) => x !== l);
    l.b = M; M.lifts.push(l);
    const p1 = this.liftPlan(l.type, P(l.a), P(M), true, false, false);
    if (l.customTowers) l.customTowers = l.customTowers.filter((t) => t.s < s - 20);
    l.len = p1.len; l.vert = p1.vert;
    l.line = l.line || this.newLine();
    p2.line = l.line;
    const l2 = this.buildLift(p2, true, { ...l.opt }, l.name);
    l2.cost = l.planned ? 0 : p2.build * 0.3;      // the existing rope and pylons were re-used
    this.rebuildLift(l);
    this.rebuildLift(l2);
    this.fitBeside([l, l2]);
    if (!l.planned) Game.spend(plan.cost);
    this.version++;
    return { ok: true, cost: plan.cost, node: M, upper: l2 };
  },
  // Remove a mid/angle station: the two sections become one straight lift.
  removeStation(node) {
    const low = this.lifts.find((x) => x.b === node && Lifts.partnerAbove(x)), up = low && Lifts.partnerAbove(low);
    if (!low || !up) return { ok: false, msg: 'This is not a station on a lift line' };
    if (node.runs.length || node.lifts.length > 2) return { ok: false, msg: 'Runs or other lifts use this station; remove them first' };
    const P = (n) => ({ x: n.x, z: n.z, node: n });
    const plan = this.liftPlan(low.type, P(low.a), P(up.b), true, false, false);
    if (!plan.ok) return plan;
    this.evacuate(low); this.evacuate(up);
    this.lifts.splice(this.lifts.indexOf(up), 1);
    up.b.lifts = up.b.lifts.filter((x) => x !== up);
    this.group.remove(up.vis); Lifts.dispose(up.vis); up.label.remove();
    node.lifts = [];
    low.wedges = [...low.wedges, ...up.wedges.map((w) => w + flatDist(low.a, low.b))];
    low.b = up.b; up.b.lifts.push(low);
    low.len = plan.len; low.vert = plan.vert; low.customTowers = null;
    low.cost = Math.max(low.cost, Math.min(low.cost + up.cost, plan.build));   // both sections' value, never more than a new lift
    if (!this.lineOf(low).some((x) => x !== low)) low.line = null;
    this.rebuildLift(low);
    const nextUp = Lifts.partnerAbove(low);
    if (nextUp) this.rebuildLift(nextUp);
    this.pruneNodes();
    this.version++;
    return { ok: true };
  },

  evacuate(l) {
    const foot = l.T.bends ? this.head(l).a : l.a;             // not to a curve pylon: nobody could get away from there
    for (const s of Game.skiers) if (s.edge === l) { const top = s.down && s.state === 'queue'; s.state = 'atNode'; s.edge = null; s.node = top ? l.b : foot; s.down = false; }
    l.queue.length = 0; l.carriers.length = 0; l.downQueue = []; l.downCarriers = [];
  },

  // swap the lift machinery, keeping the stations; half the old lift's value is credited
  upgradePlan(l, type) {
    if (l.line && this.lineOf(l).length > 1) return { ok: false, msg: `Remove the ${l.T.bends ? 'bends' : 'stations'} on this line before changing its type`, cost: 0 };
    if (l.exit && LIFT_TYPES[type].kind !== 'surface') return { ok: false, msg: 'Remove its middle drop-off first: only drag lifts have one', cost: 0 };
    const P = (n) => ({ x: n.x, z: n.z, node: n, keep: true });     // (a change of type never turns a lift round)
    const plan = this.liftPlan(type, P(l.a), P(l.b), true, false, false);
    plan.cost = l.planned ? 0 : Math.max(0, plan.cost - l.cost * 0.5);
    if (plan.ok && plan.cost > Game.money) { plan.ok = false; plan.msg = 'Not enough money'; }
    return plan;
  },
  upgradeLift(l, type) {
    const plan = this.upgradePlan(l, type);
    if (!plan.ok) return plan;
    this.evacuate(l);
    this.group.remove(l.vis); Lifts.dispose(l.vis);
    l.type = plan.type; l.T = plan.T; l.cost = l.planned ? 0 : plan.build; l.len = plan.len; l.customTowers = null;
    if (!(l.T.pylons || []).includes(l.opt.pylon)) delete l.opt.pylon;
    l.clock = l.dist = l.nextD = 0; l.next = l.T.dwell || 0;
    Lifts.build(l);
    this.group.add(l.vis);
    if (!l.planned) { this.clearForLift(l); Game.spend(plan.cost); }
    this.version++;
    this.untangleStations();             // a bigger terminal may now overlap a neighbour
    return plan;
  },
  setLiftOpen(l, open) {
    if (l.T.bends && l.line && !this._openingLine) {              // a bent line is one rope: all sections together
      const all = this.lineOf(l);
      if (open && all.some((x) => x.planned || (x.issues && x.issues.length))) return false;
      this._openingLine = true;
      for (const x of all) this.setLiftOpen(x, open);
      this._openingLine = false;
      return true;
    }
    l.awaitTrack = false;                                            // the player decides from here
    if (open && l.planned) return false;                             // still only a plan
    if (open && l.issues && l.issues.length) return false;        // failed safety inspection
    if (l.opt.open === open) return true;
    l.opt.open = open;
    if (!open) for (const s of [...l.queue, ...(l.downQueue || [])]) { s.state = 'atNode'; s.edge = null; s.down = false; }
    if (!open) { l.queue.length = 0; l.downQueue = []; }
    this.version++;
    return true;
  },

  // Change the pylon style of the whole lift (pylons without their own style follow it).
  pylonStylePlan(l, style) {
    const towers = l.customTowers || Lifts.autoTowers(l.T, l.a, Lifts.level(l, 'a'), l.b, Lifts.level(l, 'b'), Lifts.wings(l));
    const now = Lifts.towersValue(l.T, towers, Lifts.pylonType(l));
    const next = Lifts.towersValue(l.T, towers.map((t) => ({ ...t, type: t.type && PYLONS[t.type].perPylon ? t.type : undefined })), style);
    const tooTall = towers.some((t) => t.h > Lifts.maxPylonH(l.T, style));
    const diff = l.planned ? 0 : next - now;
    return { diff, charge: diff > 0 ? diff : diff / 2, tooTall };
  },
  // A group tramway's cabins per group (each section has its own groups). Adding a cabin to both
  // groups is paid for; taking them off sells them for half.
  setCabins(l, n) {
    const T = l.T, was = Lifts.cabins(l);
    if (!T.group || !T.group.includes(n)) return { ok: false, msg: `A ${T.name.toLowerCase()} can't run ${n} cabins` };
    if (n === was) return { ok: true, charge: 0 };
    const charge = l.planned ? 0 : (n - was) * 2 * T.cabinCost * (n > was ? 1 : 0.5);
    if (charge > Game.money) return { ok: false, msg: 'Not enough money' };
    l.opt.cabins = n;
    if (charge > 0) Game.spend(charge); else Game.money -= charge;
    l.cost += charge;
    this.version++;
    return { ok: true, charge };
  },
  setPylonStyle(l, style) {
    const secs = this.whole(l);
    if (secs.length > 1 && !this._styling) {          // one style for the whole bent line
      const plans = secs.map((x) => this.pylonStylePlan(x, style)), charge = plans.reduce((a, p) => a + p.charge, 0);
      if (plans.some((p) => p.tooTall)) return { ok: false, msg: `Some pylons are taller than “${Lifts.pylonName(l.T, style)}” pylons allow (${Lifts.maxPylonH(l.T, style)} m)` };
      if (charge > Game.money) return { ok: false, msg: 'Not enough money' };
      this._styling = true;
      for (const x of secs) this.setPylonStyle(x, style);
      this._styling = false;
      return { ok: true, charge };
    }
    if (PYLONS[style] && PYLONS[style].perPylon) return { ok: false, msg: `${Lifts.pylonName(l.T, style)} is chosen per pylon in the pylon editor` };
    const p = this.pylonStylePlan(l, style);
    if (p.tooTall) return { ok: false, msg: `Some pylons are taller than “${Lifts.pylonName(l.T, style)}” pylons allow (${Lifts.maxPylonH(l.T, style)} m)` };
    if (p.charge > Game.money) return { ok: false, msg: 'Not enough money' };
    if (p.charge > 0) Game.spend(p.charge); else Game.money -= p.charge;
    l.opt.pylon = style;
    // keep wheels, lean, links and per-pylon-only types (Y-pylons); other pylons follow the new style
    if (l.customTowers) l.customTowers = l.customTowers.map(({ type, ...rest }) => (type && PYLONS[type] && PYLONS[type].perPylon ? { ...rest, type } : rest));
    this.group.remove(l.vis); Lifts.dispose(l.vis); Lifts.build(l); this.group.add(l.vis);
    return { ok: true, charge: p.charge };
  },
  recolorLift(l, hex) { for (const x of this.lineOf(l)) { x.opt.color = hex; if (x.paint) x.paint.color.set(hex); } },
  // carriers ride through the stations of a line, so all its sections run at one speed and spacing
  // (each section of an aerial tramway is its own tramway with its own cabins, so those stay separate)
  sharesSpeed(l) { return l.T.kind !== 'tram' && this.lineOf(l).length > 1; },
  syncLine(l) {
    if (l.T.kind === 'tram') return;
    for (const x of this.lineOf(l)) { x.opt.speed = l.opt.speed; x.opt.density = l.opt.density; }
  },

  // Replace a lift's pylons (from the pylon editor) and rebuild it.
  setTowers(l, towers) {
    l.customTowers = towers.map((t) => {
      const o = { s: +t.s.toFixed(1), h: Math.round(t.h * 10) / 10 };
      if (t.type) o.type = t.type;
      if (t.wheels) o.wheels = t.wheels;
      if (t.mode && t.mode !== 'auto') o.mode = t.mode;
      if (t.lean) o.lean = Math.round(t.lean * 10) / 10;
      if (t.link) o.link = true;
      if ((t.type === 'y' || t.type === 'twin') && t.spread) o.spread = Math.round(t.spread);
      return o;
    });
    l.wedges = towers.filter((t) => t.wedge).map((t) => +t.s.toFixed(1));
    this.group.remove(l.vis); Lifts.dispose(l.vis);
    Lifts.build(l); this.group.add(l.vis);
    if (l.issues.length) this.setLiftOpen(l, false);
  },
  // buys avalanche wedges for the pylons of lift l at these places (m along it)
  wedge(l, at) {
    Game.spend(at.length * Lifts.wedgePrice(l.T)); l.wedges = [...l.wedges, ...at]; this.rebuildLift(l); this.version++;
  },

  // bridges: true = bridge the gorges on the way, or a save's list of them. `old`: the run this line is to replace.
  runPlan(points, free = false, gradeDeg = null, bridges = null, width = RUN_WIDTH, old = null) {
    if (points.length < 2) return { ok: false, msg: 'Click more points down the slope' };
    let dense = smoothLine(points).map((p) => ({ x: p.x, y: Terrain.height(p.x, p.z), z: p.z }));
    let earth = null, bridged = true;
    const perM = (RUN_COST_PER_M * width) / RUN_WIDTH;
    if (Array.isArray(bridges)) restoreBridges(dense, bridges); else if (bridges) bridged = markBridges(dense, gradeDeg ? BRIDGE_GORGE : BRIDGE_DIP);
    spanDecks(dense);
    if (gradeDeg) {
      const met = this.fieldsNear(boxOf(dense, width / 2), old);
      for (;;) {
        earth = shapeRun(dense, degToGrade(gradeDeg), width, met);
        if (!earth.pts) break;
        // what shaping leaves close to the ground needs no bridge
        spanDecks(earth.pts);
        const low = bridgeSpans(earth.pts).filter(([i, j]) => !earth.pts.slice(i, j).some((p) => p.y - Terrain.height(p.x, p.z) >= BRIDGE_DIP));
        if (!low.length) break;
        for (const [i, j] of low) for (let k = i + 1; k < j; k++) dense[k] = { x: dense[k].x, y: Terrain.height(dense[k].x, dense[k].z), z: dense[k].z };
      }
      if (!earth.pts) {
        return { ok: false, dense, path: new Path(dense), len: 0, drop: 0, maxG: earth.avg, diff: 2, cost: 0, colors: dense.map(() => GRADE_COLORS[3]), steepAt: 0, points, trees: 0, gradeDeg, volume: 0, earthCost: 0, width, was: dense.map((p) => p.y),
                 msg: `This line drops ${Math.round(earth.avg * 100)}% on average, too steep for this colour however much you dig (${Math.round(degToGrade(gradeDeg) * 100)}% at most). Take a longer way round, or pick a steeper colour.` };
      }
      earth.was = dense.map((p) => p.y);
      dense = earth.pts;
      // exact cut-and-fill on the ground's grid: what the preview shows
      earth.ew = Terrain.computeEarthwork(runEarthOp(dense, width));
      earth.volume = earth.ew.cut + earth.ew.fill;
    }
    const steep = steepness(dense), maxG = Math.max(0, ...steep);
    // skiers coast over small bumps; reject only a sustained climb
    let low = dense[0].y, climb = 0;
    for (const p of dense) { low = Math.min(low, p.y); climb = Math.max(climb, p.y - low); if (p.y < low + 0.01) low = p.y; }
    const colors = steep.map(gradeColor), steepAt = (steep.indexOf(maxG) + steep.lastIndexOf(maxG)) >> 1;
    // side-hill: how much the piste would lean sideways (worst ~50 m stretch)
    let cross = 0;
    {
      const cs = dense.map((p, i) => {
        if (p.deck) return 0;
        if (earth) return Math.abs(p.c);
        const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
        let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const o = width / 2;
        return Math.abs(Terrain.height(p.x - dz * o, p.z + dx * o) - Terrain.height(p.x + dz * o, p.z - dx * o)) / width;
      });
      for (let i = 0; i + 6 <= cs.length; i++) { let m = 0; for (let q = i; q < i + 6; q++) m += cs[q]; cross = Math.max(cross, m / 6); }
    }
    const felled = runTrees(dense, width), trees = felled.length, bridgeCosts = bridgeCost(dense), spans = bridgeSpans(dense);
    const blocked = spans.length ? this.liftAtDeck(dense) : null;
    const path = new Path(dense), len = path.length;
    const drop = dense[0].y - dense[dense.length - 1].y;
    const diff = rating(maxG);
    const earthCost = earth ? earth.volume * EARTH_COST : 0;
    // changing a run: only what is more than there was is paid for, besides the digging
    const lay = Math.max(0, len * perM + bridgeCosts - (old ? (old.len * RUN_COST_PER_M * old.width) / RUN_WIDTH + bridgeCost(old.dense) : 0));
    const build = lay + earthCost, cost = build + trees * TREE_COST;
    let msg = null;
    if (!(drop > 0)) msg = 'A run has to go downhill';
    else if (climb > 10) msg = `This line climbs ${Math.round(climb)} m uphill — follow the slope down${bridged ? '' : ` (too far or too high on the other side for a bridge of ${BRIDGE_MAX} m)`}`;
    else if (blocked) msg = `${blocked.name} is in the way of the bridge`;
    else if (dense.some((p) => !p.deck && this.within(Snow.sites(), p.x, p.z, width / 2))) msg = 'A reservoir is in the way';
    else if (((dams) => dense.some((p) => !p.deck && this.within(dams, p.x, p.z, width / 2)))(Avalanche.sites())) msg = 'An avalanche dam is in the way';
    else if (maxG > 0.9) msg = `Too steep to groom (${Math.round(maxG * 100)}% in places, at most 90%)${earth ? '' : '. Turn on “Shape the ground” or take a gentler line'}`;
    else if (!free && cost > Game.money) msg = 'Not enough money';
    return { ok: !msg, msg, dense, path, len, drop, maxG, diff, cost, build, trees, colors, steepAt, points,
             gradeDeg, volume: earth ? earth.volume : 0, earthCost, cross, width, felled, ew: earth ? earth.ew : null, was: earth ? earth.was : null,
             bridgeCost: bridgeCosts, bridges: spans.map(([i, j]) => new Path(dense.slice(i, j + 1)).length) };
  },

  // a lift whose rope, cabins or riders would touch a bridge's deck or the skiers on it
  liftAtDeck(dense) {
    for (const l of this.lifts) {
      if (l.planned || !l.upPath) continue;
      const T = l.T, onSnow = T.kind === 'surface' || T.kind === 'belt', reach = Lifts.gauge(T) * 2 + BRIDGE_WIDTH / 2 + 4, pts = l.upPath.pts;
      const up = onSnow ? (T.towerH || 3) * Lifts.hScale(T) : 3, down = onSnow ? 0 : Lifts.hangOf(T);
      for (const d of dense) {
        if (!d.deck) continue;
        for (let k = 1; k < pts.length; k++) {
          if (segDist(d.x, d.z, pts[k - 1].x, pts[k - 1].z, pts[k].x, pts[k].z) > reach) continue;
          const lo = Math.min(pts[k - 1].y, pts[k].y) - down, hi = Math.max(pts[k - 1].y, pts[k].y) + up;
          if (lo < d.y + 7 && hi > d.y - 5) return l;
        }
      }
    }
    return null;
  },

  buildRun(plan, free = false) {
    if (plan.planned) free = true;                 // a plan: no earthworks, no felling, no payment
    if (plan.gradeDeg && !free) {
      Game.dig(runEarthOp(plan.dense, plan.width));
      this.refreshHeights();
      layOnGround(plan.dense);
    }
    // branching off / joining another piste: split it there and use the junction
    const ends = [plan.points[0], plan.points[plan.points.length - 1]];
    for (const p of ends) this.resolveJunction(p);
    const A = this.pointNode(ends[0]), B = this.pointNode(ends[1]);
    plan.dense[0] = { x: A.x, y: A.y, z: A.z };
    plan.dense[plan.dense.length - 1] = { x: B.x, y: B.y, z: B.z };
    spanDecks(plan.dense);
    const r = this.addRunEdge({
      a: A, b: B, dense: plan.dense, diff: plan.diff, drop: plan.drop, maxG: plan.maxG, cost: plan.build,
      gradeDeg: plan.gradeDeg || null, cross: plan.cross || 0, piste: plan.piste || null, planned: !!plan.planned, width: plan.width,
      points: plan.points.map((p) => ({ x: p.x, z: p.z })),
    });
    if (!free) Terrain.cutTrees(runTrees(plan.dense, plan.width));
    this.version++;
    if (free) return r;
    Game.spend(plan.cost);
    const fed = A.base || A.lifts.some((l) => l.a !== A) || A.runs.some((x) => x.b === A);
    if (!fed) UI.toast('Nothing brings skiers to the top of this run yet — end a lift there.');
    return r;
  },

  addRunEdge(o) {
    const r = Object.assign({ kind: 'run', id: this.seq.run++ }, o);
    r.piste = r.piste || r.id;                 // segments of one piste share its number
    r.name = `Run ${r.piste}`;
    r.width = r.width || RUN_WIDTH;
    r.wear = r.wear || 0; r.cover = r.cover || 0;   // how cut up it is (0: just groomed, 1: moguls), and how deep in new snow
    if (r.planned) r.cost = 0;
    r.vis = new THREE.Group(); this.group.add(r.vis);
    r.label = Labels.add(String(r.piste), `run run-${r.diff}${r.planned ? ' planned' : ''}`, { x: 0, y: 0, z: 0 });
    this.placeRun(r, true);
    r.a.runs.push(r); r.b.runs.push(r); this.runs.push(r);
    this.redrawRuns(r.box);
    this.rateRuns(); Snow.aside(r);
    return r;
  },

  // The runs as whole pistes again: what junctions cut apart, [run, the run below it, …] each
  chains() {
    const seen = new Set(), next = (r, down) => (down ? r.b : r.a).runs.find((x) => !seen.has(x) && (down ? x.a === r.b : x.b === r.a) && x.piste === r.piste && !x.planned === !r.planned);
    const out = [];
    for (const r of this.runs) {
      if (seen.has(r)) continue;
      const c = [r]; seen.add(r); out.push(c);
      for (let x = r; (x = next(x, false)); seen.add(x)) c.unshift(x);
      for (let x = r; (x = next(x, true)); seen.add(x)) c.push(x);
    }
    return out;
  },
  // Colour every run by the ground it lies on now. All segments of a piste share the colour of its steepest
  // pitch, so nobody starts down a blue that turns black after a junction. Returns the runs that changed.
  rateRuns() {
    const worst = new Map(), key = (r) => r.piste + (r.planned ? ' plan' : ''), changed = [];
    for (const c of this.chains()) worst.set(key(c[0]), Math.max(worst.get(key(c[0])) || 0, steepest(c.flatMap((r) => r.dense))));
    for (const r of this.runs) {
      r.maxG = worst.get(key(r));
      const diff = rating(r.maxG);
      if (diff === r.diff) continue;
      r.label.el.classList.remove('run-' + r.diff); r.label.el.classList.add('run-' + diff);
      r.diff = diff; changed.push(r); this.stale.add(r);
    }
    return changed;
  },

  // Why a run is not the next easier colour: the stretches of its whole piste too steep for that, the steepest first.
  // pts: the stretch, p: its steepest place, len: m, here: on this very run and not on another part of its piste
  steepSpots(r) {
    if (!r.diff) return [];
    return this.chains().filter((c) => c[0].piste === r.piste && !c[0].planned === !r.planned).flatMap((c) => {
      const line = c.flatMap((x) => x.dense), of = c.flatMap((x) => x.dense.map(() => x));
      return tooSteep(line, r.diff - 1).map((t) => { const pts = line.slice(t.from, t.to + 1); return { g: t.g, pts, p: line[t.at], len: new Path(pts).length, here: of[t.at] === r }; });
    }).sort((a, b) => b.g - a.g);
  },

  // after a run's points changed (`line`: where they lie, not only how high)
  placeRun(r, line = false) {
    const s = r.dense[Math.min(6, r.dense.length - 1)];
    r.path = new Path(r.dense); r.len = r.path.length;
    r.box = boxOf(r.dense, r.width / 2 + 9);
    Object.assign(r.label.pos, { x: s.x, y: s.y + 22, z: s.z });
    if (line) r.field = null;
  },
  // Runs are drawn once per frame, however often they changed: here they are marked, all those that touch `box`
  // (m), because a run's edges are left out where another one meets it.
  redrawRuns(box) { for (const r of this.runs) if (this.meet(r.box, box)) this.stale.add(r); },
  meet(a, b) { return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1; },
  drawRuns() {
    for (const r of this.stale) {
      if (!this.runs.includes(r)) continue;
      const met = this.fieldsNear(r.box, r);
      disposeGroup(r.vis); r.vis.clear();
      if (!r.look) r.look = r.planned ? null : Piste.look();
      if (r.look) r.look.uWide.value = r.width;
      r.vis.add(Piste.skin(r.dense, r.width, DIFF[r.diff].color, met, r.planned ? 'plan' : 'snow', r.field || (r.field = Piste.field(r.dense, r.width)), r.look ? r.look.mat : undefined));
      if (r.planned) continue;
      if (bridgeSpans(r.dense).length) r.vis.add(makeBridges(r.dense));
      const posts = Piste.posts(r, met); if (posts) r.vis.add(posts);
    }
    this.stale.clear();
    if (this.padVersion === this.version) return;
    this.padVersion = this.version;                       // a piste laid or removed beside a split lift's way down: redraw its pads
    for (const l of this.lifts) if (l.retLine && l.retMasts.map((m) => +Lifts.besidePiste(m)).join('') !== l.retPads) this.rebuildLift(l);
  },
  // where the finished runs in a box lie, for drawing one that meets them
  fieldsNear(box, except = null) {
    return this.runs.filter((x) => x !== except && !x.planned && this.meet(x.box, box)).map((x) => x.field || (x.field = Piste.field(x.dense, x.width)));
  },

  // Give a run another line, width or steepness, and other ends if that line has them. The skiers on it stay on it.
  changeRun(r, plan) {
    const was = r.len, ends = [plan.points[0], plan.points[plan.points.length - 1]];
    this.redrawRuns(r.box);
    if (plan.gradeDeg && !r.planned) {
      Game.dig(runEarthOp(plan.dense, plan.width));
      this.refreshHeights();
      layOnGround(plan.dense);
    }
    [r.a, r.b] = ends.map((p, k) => {
      const q = k ? r.b : r.a;
      if (p.node === q) { if (p.x !== q.x || p.z !== q.z) this.moveNode(q, p.x, p.z); return q; }
      this.resolveJunction(p, r);
      const n = this.pointNode(p);
      q.runs = q.runs.filter((x) => x !== r); n.runs.push(r);
      if (this.ownSpot(q, [])) for (const s of Game.skiers) if (s.node === q) s.node = n;
      return n;
    });
    plan.dense[0] = { x: r.a.x, y: r.a.y, z: r.a.z }; plan.dense[plan.dense.length - 1] = { x: r.b.x, y: r.b.y, z: r.b.z };
    Object.assign(r, { dense: spanDecks(plan.dense), drop: r.a.y - r.b.y, width: plan.width, gradeDeg: plan.gradeDeg || null, cross: plan.cross || 0, points: plan.points.map((p) => ({ x: p.x, z: p.z })) });
    this.placeRun(r, true);
    for (const s of Game.skiers) if (s.edge === r) s.d *= r.len / was;
    if (!r.planned) { r.cost += plan.build; Terrain.cutTrees(runTrees(r.dense, r.width)); Game.spend(plan.cost); }
    this.rateRuns(); this.redrawRuns(r.box);
    this.pruneNodes();                             // (a piste it no longer branches off is one run again)
    this.version++;
    return r;
  },

  // What confirming a plan costs right now (trees and earthworks are counted on today's terrain).
  planCost(e, one = false) {
    if (e.kind === 'pond') return Snow.planCost(e);
    if (e.kind === 'lift' && !one && this.whole(e).length > 1) {   // a bent line: all its sections
      const cs = this.whole(e).map((x) => this.planCost(x, true));
      return { build: cs.reduce((a, c) => a + c.build, 0), total: cs.reduce((a, c) => a + c.total, 0) };
    }
    if (e.kind === 'lift') {
      const T = e.T, towers = e.customTowers || Lifts.autoTowers(T, e.a, Lifts.level(e, 'a'), e.b, Lifts.level(e, 'b'), Lifts.wings(e));
      const build = (atCurve(e) ? T.bendCost : T.baseCost) + T.perM * e.len + Lifts.towersValue(T, towers, Lifts.pylonType(e)) + Lifts.cabinsCost(e) + (e.exit ? Lifts.EXIT.cost : 0) + e.wedges.length * Lifts.wedgePrice(T);
      return { build, total: build + Terrain.treesNear([e.a, e.b], (T.gauge + 8) * Lifts.scale(T)).length * TREE_COST };
    }
    let earth = 0;
    if (e.gradeDeg) { const w = Terrain.computeEarthwork(runEarthOp(e.dense, e.width)); earth = (w.cut + w.fill) * EARTH_COST; }
    const build = (e.len * RUN_COST_PER_M * e.width) / RUN_WIDTH + earth + bridgeCost(e.dense);
    return { build, total: build + runTrees(e.dense, e.width).length * TREE_COST };
  },

  plans() { return [...[...this.lifts, ...this.runs].filter((e) => e.planned && !(e.kind === 'lift' && atCurve(e))), ...Game.snow.plans]; },

  // Turn a plan into the real thing: pay, fell, dig, and open it.
  confirmPlan(e) {
    if (e.kind === 'pond') return Snow.build(e);
    const secs = this.whole(e);
    if (secs.length > 1) {                            // a bent line is built in one go
      const c = this.planCost(e);
      if (c.total > Game.money) return { ok: false, msg: `Not enough money to build ${e.name} (${money(c.total)})` };
      this._buildingLine = true;
      for (const x of secs) this.confirmPlan1(x);
      this._buildingLine = false;
      for (const x of secs) this.rebuildLift(x);
      const issues = secs.flatMap((x) => x.issues || []);
      this.setLiftOpen(secs[0], !issues.length);
      return { ok: true, cost: c.total, issues };
    }
    return this.confirmPlan1(e);
  },
  confirmPlan1(e) {
    if (!e.planned) return { ok: true };
    const c = this.planCost(e, true);
    if (c.total > Game.money) return { ok: false, msg: `Not enough money to build ${e.name} (${money(c.total)})` };
    if (e.kind === 'lift') {
      this.clearForLift(e);
      e.planned = false; e.cost = c.build;
      this.rebuildLift(e);
      const beside = [Lifts.partnerBelow(e), Lifts.partnerAbove(e)].filter((x) => x && !x.planned);
      for (const x of beside) this.rebuildLift(x);                   // they share a mid-station from now on
      this.fitBeside([e, ...beside]);
      if (!e.issues.length && !this._buildingLine) e.opt.open = true;
      if (e.issues.length && e.track) e.awaitTrack = true;
    } else {
      if (e.gradeDeg) {
        Game.dig(runEarthOp(e.dense, e.width));
      }
      e.planned = false; e.cost = c.build;
      Terrain.cutTrees(runTrees(e.dense, e.width));
      this.refreshHeights();
      layOnGround(e.dense); this.placeRun(e); this.redrawRuns(e.box);   // it now sits on the real (dug) ground
      this.rateRuns();
      e.label.el.classList.remove('planned');
    }
    Game.spend(c.total);
    this.version++;
    return { ok: true, cost: c.total, issues: e.issues || [] };
  },

  // Closest point on a piste's centreline, away from its ends (those snap to the end nodes instead).
  // the point of a piste nearest to a place, within r m; with `on`, anywhere on the piste will do too
  nearestRunPoint(x, z, r, except = null, on = false) {
    let best = null, bd = Infinity;
    for (const run of this.runs) {
      if (run === except) continue;
      const d = run.dense, edge = 10, reach = on ? Math.max(r, run.width / 2 + 3) : r;
      for (let i = 1; i < d.length - 1; i++) {
        if (d[i].deck) continue;                       // no junctions on a bridge
        const dd = Math.hypot(d[i].x - x, d[i].z - z);
        if (dd < bd && dd < reach && run.path.cum[i] > edge && run.path.length - run.path.cum[i] > edge) { bd = dd; best = { run, i, x: d[i].x, z: d[i].z, y: d[i].y }; }
      }
    }
    return best;
  },

  resolveJunction(p, except = null) {
    if (p.node || !p.junction) return;
    const j = this.nearestRunPoint(p.x, p.z, 10, except);   // look again: an earlier split may have renumbered things
    if (j) { p.node = this.splitRun(j.run, j.i); p.x = p.node.x; p.z = p.node.z; }
  },

  // Cut a piste in two at dense index i; returns the junction node. Skiers on it carry on seamlessly.
  splitRun(r, i) {
    const d = r.dense, J = this.addNode(d[i].x, d[i].z);
    const jp = { x: J.x, y: J.y, z: J.z };
    const first = d.slice(0, i).concat([jp]), second = [jp].concat(d.slice(i + 1));
    const cutAt = r.path.cum[i], frac = cutAt / r.path.length;
    const base = { diff: r.diff, maxG: r.maxG, gradeDeg: r.gradeDeg, cross: r.cross, piste: r.piste, planned: r.planned, width: r.width, wear: r.wear, cover: r.cover, skied: r.skied, natural: r.natural, make: r.make }, k = r.cm && clamp(Math.round(frac * r.cm.length), 1, r.cm.length - 1);
    // detach the old segment (no refund: it is being re-used)
    this.runs.splice(this.runs.indexOf(r), 1);
    for (const n of [r.a, r.b]) n.runs = n.runs.filter((x) => x !== r);
    this.group.remove(r.vis); disposeGroup(r.vis); r.label.remove();
    const r1 = this.addRunEdge(Object.assign({ a: r.a, b: J, dense: first, drop: r.a.y - J.y, cost: r.cost * frac, points: thinLine(first), cm: k && r.cm.slice(0, k) }, base));
    const r2 = this.addRunEdge(Object.assign({ a: J, b: r.b, dense: second, drop: J.y - r.b.y, cost: r.cost * (1 - frac), points: thinLine(second), cm: k && r.cm.slice(k) }, base));
    for (const s of Game.skiers) {
      if (s.edge !== r) continue;
      if (s.d < cutAt) s.edge = r1; else { s.edge = r2; s.d -= cutAt; }
    }
    if (r.heap) for (const [x, from, to] of [[r1, 0, cutAt], [r2, cutAt, Infinity]]) {
      const h = r.heap, at = h.at.filter((p) => p[2] >= from && p[2] < to).map((p) => [p[0], p[1], p[2] - from]), k = at.length / h.at.length;
      if (k) x.heap = { all: h.all * k, left: h.left * k, sent: h.sent, at };
    }
    this.version++;
    return J;
  },

  remove(e) {
    const secs = this.whole(e);
    if (secs.length > 1) { for (const x of secs.reverse()) this.remove1(x); return; }
    this.remove1(e);
  },
  remove1(e) {
    const partners = e.kind === 'lift' ? [Lifts.partnerBelow(e), Lifts.partnerAbove(e)].filter(Boolean) : [];
    const list = e.kind === 'lift' ? this.lifts : this.runs, key = e.kind === 'lift' ? 'lifts' : 'runs';
    if (e.kind === 'run') this.redrawRuns(e.box);
    list.splice(list.indexOf(e), 1);
    for (const n of [e.a, e.b]) n[key] = n[key].filter((x) => x !== e);
    if (e.exit) this.setExit(e, null);
    this.group.remove(e.vis); (e.kind === 'lift' ? Lifts.dispose(e.vis) : disposeGroup(e.vis)); e.label.remove();
    Game.money += e.cost * 0.5;
    for (const s of Game.skiers) {
      if (s.edge !== e) continue;
      s.state = 'atNode'; s.edge = null;
      s.node = e.kind === 'lift' ? e.a : e.b;
    }
    if (e.kind === 'lift') { e.queue.length = 0; e.carriers.length = 0; e.downQueue = []; e.downCarriers = []; }
    for (const x of partners) { if (!this.lifts.includes(x)) continue; if (!this.lineOf(x).some((y) => y !== x)) x.line = null; this.rebuildLift(x); }
    this.pruneNodes();
    this.rateRuns();
    this.version++;
  },

  edgeNear(x, z, r = 45) {
    let best = null, bd = r;
    for (const l of this.lifts) {
      const d = segDist(x, z, l.a.x, l.a.z, l.b.x, l.b.z); if (d < bd) { bd = d; best = l; }
    }
    for (const run of this.runs) {
      const p = run.path.pts;
      for (let i = 0; i < p.length - 2; i += 2) {
        const d = segDist(x, z, p[i].x, p[i].z, p[i + 2].x, p[i + 2].z); if (d < bd) { bd = d; best = run; }
      }
    }
    return best;
  },
};

// ---------- simulation ----------
const TMP = {}, TMP2 = {}, QP = {};
const Game = {
  init(map, scene) {
    initAssets();
    this.map = map; this.scene = scene;
    this.money = START_MONEY; this.day = 1; this.time = DAY_START; this.rep = 50;
    Wind.load(); this.weather = this.newWeather(null);
    this.skiers = []; this.speed = 1; this.paused = false; this.dayOver = false; this.arrivalAcc = this.later = 0;
    this.debtDays = 0; this.over = null; this.starts = []; this.earthworks = []; this.prevStats = null;
    this.cats = [{ type: 'p15' }]; this.nextWeather = null; this.night = false; this.pack = 10; this.swept = new Map(); this.guards = []; this.patrol = 1; this.free = {}; this.morning = false; this.shoot = { auto: false, at: 40 }; this.first = []; this.unshut = new Set();       // the resort's groomers; tomorrow's weather once it's known; watching them work; loose snow on the slopes (cm), what already came down where, barriers and exploders, patrol teams
    this.newDayStats();
    Net.reset(scene);
    for (const p of map.places) if (p.kind === 'base') Net.addNode(p.x, p.z, { base: true, name: p.name });
    for (const p of map.places) if (p.kind === 'village') Net.addNode(p.x, p.z, { base: true, village: true, name: p.name, beds: p.beds || 1 });
    this.thinExtra(false);
    this.views = map.places.filter((p) => p.kind === 'view').map((p, i) => ({ i, name: p.name, x: p.x, z: p.z, elev: p.elev }));

    const cloth = Looks.tinted(); cloth.side = THREE.DoubleSide;             // limbs are open tubes: a bent joint shows sleeve inside, not snow behind
    this.people = {};
    for (const pose of Looks.PEOPLE) {
      const [near, far] = [0, 0.13].map((d) => {
        const m = new THREE.InstancedMesh(Looks.skier(pose, d), cloth, MAX_SKIERS);
        m.setColorAt(0, new THREE.Color()); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m);
        return m;
      });
      near.far = far; this.people[pose] = near;
    }
    this.carMeshes = Lifts.makeCarrierMeshes(scene); Groom.reset(scene); Avalanche.reset(scene); Wind.reset(scene); Snow.reset(scene);
    this.skillColors = SKILL.map((s) => new THREE.Color(s.color));
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._q = new THREE.Quaternion();
  },

  // today's weather from yesterday's: the snow that fell in the night comes with yesterday's clouds
  newWeather(prev = null) {
    const kind = prev && prev.tomorrow ? prev.tomorrow : pickWeather(WEATHER[(prev && prev.kind) || 'sun'].next);
    const W = WEATHER[kind], fellWith = WEATHER[(prev && prev.kind) || kind], rnd = (a, b) => a + Math.random() * (b - a);
    const fresh = Math.round((rnd(...fellWith.night) * (prev ? 1 : 0.5) + (kind === 'snow' || kind === 'storm' ? rnd(3, 10) : 0)) * Terrain.snowfall);
    const temp = prev && prev.ahead != null ? prev.ahead : Snow.mean(prev && prev.temp);
    return { kind, fresh, wind: Math.round(rnd(...W.wind)), phase: Math.random() * 6.28, tomorrow: pickWeather(W.next), dir: Wind.turn(prev), temp, ahead: Snow.mean(temp) };
  },
  // the free wind above the peaks right now (km/h): it builds towards midday and eases again
  gale() {
    const w = this.weather || { wind: 10, phase: 0 }, h = this.time / 3600;
    return w.wind * FREE * (0.75 + 0.3 * Math.sin(((h - 9) / 7) * Math.PI) + 0.12 * Math.sin(h * 5.3 + w.phase * 3));
  },
  // how much of the night's powder is still untracked (cm): freeriders track it out during the day
  powder() {
    const w = this.weather; if (!w || !w.fresh) return 0;
    return w.fresh * Math.max(0, 1 - (this.stats.freeride || 0) / (40 + w.fresh * 6));
  },
  // stop a lift while the gusts at its windiest place are over its limit; start it again once they ease (10% below)
  checkWind() {
    for (const l of Net.lifts) {
      if (l.planned) continue;
      const lim = l.T.windMax || 999, w = Wind.gusts(l);                 // (a bent Poma hangs on one rope: it stops as a whole)
      l.wind = w;
      if (!l.windHold && w > lim) {
        l.windHold = true;
        this.sendAway(l, 'wind');
        this.stats.windStops = (this.stats.windStops || 0) + 1;
        if (typeof UI !== 'undefined' && UI.toast && !Lifts.partnerBelow(l)) UI.toast(`🌬️ ${l.name} stopped: gusts of ${Math.round(w)} km/h ${Wind.where(l)} (its limit is ${lim})`);
        Net.version++;
      } else if (l.windHold && w < lim * 0.9) {
        l.windHold = false;
        if (typeof UI !== 'undefined' && UI.toast && !Lifts.partnerBelow(l)) UI.toast(`${l.name} is running again (gusts of ${Math.round(w)} km/h)`);
        Net.version++;
      }
    }
  },

  // everyone queueing at lift l has to look for something else
  sendAway(l, cause) {
    for (const s of [...l.queue, ...(l.downQueue || [])]) { s.state = 'atNode'; s.edge = null; s.down = false; s.happy = clamp(s.happy - 3, 0, 100); this.note(cause, -3, l.name); }
    l.queue.length = 0; if (l.downQueue) l.downQueue = [];           // (a lift that never ran yet has none)
  },

  newDayStats() {
    this.stats = { visitors: 0, revenue: 0, built: 0, left: 0, happySum: 0, angry: 0, stranded: 0, refunds: 0, freeride: 0, food: 0, meals: 0, hungry: 0, downs: 0,
      repStart: this.rep, arriveSum: 0, arriveN: 0, runsSum: 0, wantSum: 0, gaveUp: 0, mood: {}, moodSrc: {}, leftBy: [[0, 0], [0, 0], [0, 0], [0, 0]] };
    this.warned = {};
  },

  spend(c) { this.money -= c; this.stats.built += c; },

  // Book a change to a guest's happiness under its cause (and where it came from: a lift, a piste, a
  // restaurant), so the reputation panel can say what is helping and what is hurting. Only records.
  note(cause, h, src) {
    if (!h) return;
    const st = this.stats;
    if (!st.mood) { st.mood = {}; st.moodSrc = {}; }
    st.mood[cause] = (st.mood[cause] || 0) + h;
    if (src) { const m = st.moodSrc[cause] || (st.moodSrc[cause] = {}); m[src] = (m[src] || 0) + h; }
  },

  get open() { return Net.lifts.some((l) => l.opt.open && !l.planned) && Net.runs.some((r) => !r.planned); },

  forestLeft() { const t = Terrain.trees; return t ? t.left / t.total : 1; },
  // guests come for the views: clear more than 10 % of the forest and demand drops
  scenery() { return 1 - clamp(1 - this.forestLeft() - 0.1, 0, 0.5) * 1.2; },

  dig(op) { Terrain.applyEarthwork(op); this.earthworks.push(op); },
  // the second layer of trees (from Terrain.trees.first on) makes way for what was there before it
  clearExtra(places, radius) { Terrain.cutTrees(Terrain.treesNear(places, radius).filter((i) => i >= Terrain.trees.first)); },
  thinExtra(oldSave) {
    for (const f of [...Net.footprints(), ...Net.works()]) this.clearExtra([{ x: f.cx, z: f.cz }], Math.hypot(f.hl, f.hw) + 3);
    if (!oldSave) return;
    // a save from before that layer: it goes wherever trees were felled, and along every lift and run
    const T = Terrain.trees;
    for (let i = 0; i < T.first; i++) if (!T.alive[i]) this.clearExtra([{ x: T.pts[3 * i], z: T.pts[3 * i + 1] }], 22);
    for (const l of Net.lifts) if (!l.planned) { this.clearExtra([l.a, l.b], (l.T.gauge + 8) * Lifts.scale(l.T)); if (l.exit) this.clearExtra([l.exit], 10); }
    for (const r of Net.runs) if (!r.planned) Terrain.cutTrees(runTrees(r.dense, r.width).filter((i) => i >= T.first));
    for (const op of this.earthworks) if (op.pts) this.clearExtra(op.pts, op.half);
  },
  cutAt(x, z, r) {
    const idx = Terrain.treesNear([{ x, z }], r);
    const n = Math.min(idx.length, Math.floor(Math.max(0, this.money) / TREE_COST));
    if (!n) return 0;
    Terrain.cutTrees(idx.slice(0, n));
    this.spend(n * TREE_COST);
    return n;
  },

  // what the open lifts carry per hour (wind holds included: guests set out before they know about them)
  liftCapacity() { return Net.lifts.reduce((s, l) => s + (l.opt.open ? (Lifts.seats(l) / Lifts.interval(l)) * 3600 : 0), 0); },

  // villages joined to the lifts bring guests who stay right on the slopes: up to +40 % visitors
  villageDraw() {
    if (this._vdv === Net.version) return this._vd;
    let beds = 0;
    for (const n of Net.nodes) if (n.village && this.canStart(n, 1)) beds += n.beds;
    this._vdv = Net.version;
    return (this._vd = 1 + Math.min(0.4, 0.08 * beds));
  },
  // famous views bring visitors who don't come just for the skiing: each platform and restaurant with a
  // good view adds a little, up to +25 %
  attraction() {
    if (this._atv === Net.version) return this._at;
    let a = 0;
    for (const n of this.decks()) a += 0.07 * clamp((this.viewOf(n) - 0.4) / 0.4, 0, 1);
    for (const n of Net.nodes) a += 0.05 * this.scenic(n);
    this._atv = Net.version;
    return (this._at = 1 + Math.min(0.25, a));
  },
  demandPerHour() {
    let km = 0; const kinds = new Set();
    for (const r of Net.runs) if (!r.planned && !r.shut) { km += r.len / 1000; kinds.add(r.diff); }
    const d = (30 + km * 55) * (0.35 + (1.3 * this.rep) / 100) * (0.7 + 0.15 * kinds.size) * this.scenery() * this.villageDraw() * this.attraction();
    const h = this.time / 3600, tod = h < 11 ? 1.5 : h < 13 ? 0.9 : 0.4;
    const W = WEATHER[(this.weather && this.weather.kind) || 'sun'], pow = this.weather ? Math.min(0.6, (this.weather.fresh || 0) / 50) : 0;
    return Math.min(d * tod * W.visitors * (1 + pow), this.liftCapacity() * 0.35);
  },

  update(dtReal) {
    if (this.paused || this.dayOver || this.over) return;
    let dt = dtReal * TIME_SCALE * this.speed;
    if (this.night || this.morning) { this.time = Math.min(this.time + dt, this.night ? DAY_END + SHIFT : DAY_START - 1); if (this.night) { Snow.until(this.time); Groom.drive(dt); } else Avalanche.step(dt); Groom.tell(Groom.dig(dt)); return; }
    while (dt > 0 && !this.dayOver) { const h = Math.min(dt, 2); this.step(h); dt -= h; }
  },

  step(dt) {
    this.time += dt;
    if (this.open && this.time < LAST_ARRIVAL) {
      this.arrivalAcc += (this.demandPerHour() / 3600) * dt;
      while (this.arrivalAcc >= 1) { this.arrivalAcc -= 1; if (this.skiers.length < MAX_SKIERS) this.spawn(); }
    }
    this.windClock = (this.windClock || 0) + dt;
    if (this.windClock >= 60) {                                               // every game minute
      this.windClock = 0; this.checkWind(); Snow.until(Math.min(this.time, DAY_END - 1));
      if (this.open && this.time < LAST_ARRIVAL) for (let n = Math.ceil(this.later / 10); n > 0 && this.skiers.length < MAX_SKIERS; n--) { this.later--; this.spawn(); }
    }
    Avalanche.step(dt); Groom.tell(Groom.dig(dt));
    for (const l of Net.lifts) this.stepLift(l, dt);
    for (const l of Net.lifts) for (const up = roundBend(l); up && l.carriers.length && l.carriers[0].d >= l.upPath.length;) {    // nobody gets off at a curve pylon
      const c = l.carriers.shift(), on = c.riders.filter(Boolean); c.d -= l.upPath.length; up.carriers.push(c); up.ridesToday += on.length;
      for (const s of on) s.edge = up;
    }
    // how busy each piste and restaurant is right now: guests choose the quieter ones
    for (const r of Net.runs) r.load = 0;
    for (const n of Net.nodes) n.waiting = 0;
    for (const s of this.skiers) {
      if (s.state === 'ski') s.edge.load++;
      else if (s.state === 'eat' && !s.seated && s.place) s.place.waiting++;
    }
    this._gone = false;
    for (const s of this.skiers) this.stepSkier(s, dt);
    if (this._gone) this.skiers = this.skiers.filter((s) => s.state !== 'gone');
    if (this.time >= DAY_END) this.endDay();
  },

  // Where guests wait for a lift (down: at its top, to ride down). From the station's entry (Lifts.entry) the queue goes
  // straight back, then bends whichever way is flattest and clear of buildings, pylons and the other queues; no trees stand
  // in it. P: a point every half row. Kept until something is built or moved.
  queueLayout(l, down) {
    const c = l._ql && l._ql.v === Net.version ? l._ql : (l._ql = { v: Net.version }), key = down ? 'down' : 'up';
    if (c[key]) return c[key];
    const e = Lifts.way(l, down), n = down ? l.b : l.a, { ux, uz } = l.dir, { row, col } = Lifts.queueSize(l.T), step = row / 2;
    const pylons = Net.lifts.flatMap((x) => (x.profileP ? x.profileP.prof.slice(1, -1).map((t) => ({ cx: x.a.x + x.dir.ux * t.s, cz: x.a.z + x.dir.uz * t.s, ux: 1, uz: 0, hl: 1.5, hw: 1.5 })) : []));
    const queues = [];
    for (const x of Net.lifts) {                     // the way in to every other lift, and the crowds of those before this one
      if (x === l || x.planned || atCurve(x) || Math.hypot(x.a.x - n.x, x.a.z - n.z) > 250) continue;
      const q = Lifts.way(x), d = x.dir, { row, col } = Lifts.queueSize(x.T), step = row / 2, at = (k) => ({ cx: x.a.x + d.ux * (q.z + q.dz * k) + d.uz * (q.x + q.dx * k), cz: x.a.z + d.uz * (q.z + q.dz * k) - d.ux * (q.x + q.dx * k) });
      queues.push({ ...at(q.straight / 2), ux: d.ux * q.dz + d.uz * q.dx, uz: d.uz * q.dz - d.ux * q.dx, hl: q.straight / 2, hw: (q.cols * col) / 2 + 1 });
      if (x.id < l.id) { const o = this.queueLayout(x, false); for (let r = q.rows; r < q.rows + 14; r += 2) { const p = o.P[Math.round((q.d0 + r * row) / step)]; queues.push({ cx: p.x, cz: p.z, ux: p.dx, uz: p.dz, hl: row, hw: (Lifts.abreast(q, r) * col) / 2 + 1 }); } }
    }
    const fps = Net.footprints().concat(pylons, queues).filter((F) => Math.hypot(F.cx - n.x, F.cz - n.z) < 200);
    const wide = (r) => Lifts.abreast(e, r) * col, len = 200;       // (100 rows: more than ever wait)
    let best = null, least = Infinity;
    const us = Lifts.scale(l.T);
    for (const R of [16 * us, 9 * us]) for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
      const P = []; let x = n.x + ux * e.z + uz * e.x, z = n.z + uz * e.z - ux * e.x, cost = Math.abs(turn) * 2 + (R < 16 * us ? 12 : 0);
      for (let k = 0; k < len; k++) {
        const a = Math.atan2(e.dx, e.dz) + turn * clamp((k * step - e.straight) / (Math.abs(turn) * R || 1), 0, 1), dx = ux * Math.cos(a) + uz * Math.sin(a), dz = uz * Math.cos(a) - ux * Math.sin(a);
        P.push({ x, z, dx, dz }); x += dx * step; z += dz * step;
      }
      for (let r = e.rows; r < e.rows + 18; r++) {
        const p = P[Math.round((e.d0 + r * row) / step)], h = [-1, 0, 1].map((s) => {
          const X = p.x - (p.dz * s * wide(r)) / 2, Z = p.z + (p.dx * s * wide(r)) / 2;
          if (!Terrain.inside(X, Z) || Net.within(fps, X, Z, 1)) cost += r < e.rows + 8 ? 30 : 10;
          return Terrain.height(X, Z);
        });
        if (p.h == null) p.h = h[1];
        const q = P[Math.round((e.d0 + (r - 1) * row) / step)];
        cost += 25 * Math.max(0, Math.abs(h[2] - h[0]) / wide(r) - 0.12) + 25 * Math.max(0, Math.abs(h[1] - (q.h == null ? h[1] : q.h)) / row - 0.12);
      }
      if (cost < least) { least = cost; best = P; }
    }
    if (!l.planned) Terrain.cutTrees(Terrain.treesNear(best.slice(0, 2 * (e.rows + 10)), wide(e.rows + 8) / 2 + 2));
    return (c[key] = { P: best, e, step, base: Lifts.level(l, down ? 'b' : 'a') });
  },
  // the place d metres back and `off` to the side in queue q, out of line by j metres (less on the inside of a bend, where
  // the rows close up); yaw: facing the front
  queueSpot(q, d, off, out, j) {
    const at = (d) => Math.min(Math.floor(Math.max(0, d) / q.step), q.P.length - 2), u = q.P[at(d)], v = q.P[at(d) + 1];
    d = Math.max(0, d + j * Math.max(0, 1 - (off * (u.dx * v.dz - u.dz * v.dx)) / q.step));
    const i = at(d), f = d / q.step - i, a = q.P[i], b = q.P[i + 1];
    out.x = a.x + (b.x - a.x) * f - a.dz * off; out.z = a.z + (b.z - a.z) * f + a.dx * off;
    out.y = Math.max(Terrain.height(out.x, out.z), q.base + Lifts.entryY(q.e, d)); out.yaw = Math.atan2(-a.dx, -a.dz);
    return out;
  },

  stepLift(l, dt) {
    if (l.planned) return;
    const T = l.T, open = Lifts.running(l), v = Lifts.speed(l), L = l.upPath.length;
    if (!l.downQueue) { l.downQueue = []; l.downCarriers = []; }
    // a Poma's platters: the stock lives at the bottom of the line (a curve pylon launches none)
    const poma = T.model === 'poma', fixed = Lifts.fixedPlatters(l), pool = poma && !fixed && !atCurve(l) ? l : null;
    if (fixed && l.fleet) { l.fleet = l.mag = null; l.launch = []; }        // no magazine: a platter comes by every few seconds
    if (pool && !l.launch) l.launch = [];             // rope position at which each platter in use left
    if (pool) { const f = Lifts.pomaFleet(l); if (l.mag == null || l.mag > f) l.mag = f; l.fleet = f; }
    if (!open && !l.downCarriers.length && !(pool && l.launch.length) && !Net.whole(l).some((x) => x.carriers.length || (T.bends && l.line && Lifts.running(x)))) {   // stopped (a bent line as a whole: it is one rope)
      if (pool) l.mag = l.fleet;                     // the staff put every platter back in the magazine
      return;
    }
    l.clock += dt;
    // a detachable lift's carriers: launched from the bottom station in the morning one by one (l.fill: how far
    // along the loop the first one has got), taken off at closing as they come back (l.drain)
    const det = Lifts.detachable(T), R = det ? Lifts.loop(l) : null, loop = R ? R.total : l.upPath.length + l.downPath.length;
    if (det) {
      if (l.fill == null) l.fill = this.time > DAY_START + 60 ? 2 * loop : 0;      // loaded mid-day: the line is full
      if (open && l.fill < 2 * loop) l.fill += v * dt;
      l.full = l.fill >= loop;
      const tDrain = DAY_END - loop / v;
      l.drain = this.time >= tDrain ? (this.time - tDrain) * v : null;
    }
    const carrierAt = (pos) => Lifts.onLoop(l, pos);
    const on = det && !T.enclosed ? Lifts.aboard(l) : 0, off = det && !T.enclosed ? Lifts.aboard(l, true) : 0;     // chairs: people sit down and get up inside the stations
    // each carrier passing the top station takes riders down (gondolas, funitels, 3S and trams)
    const loadDown = (offset = 0) => {
      if (!open || !l.downQueue.length || !carrierAt(R ? R.down : l.upPath.length)) return;
      const riders = l.downQueue.splice(0, Lifts.seats(l));
      for (const s of riders) s.state = 'lift';
      l.downCarriers.push({ d: offset, riders }); l.downsToday = (l.downsToday || 0) + riders.length; this.stats.downs += riders.length;
    };
    const load = (down = true) => {
      if (down) loadDown();
      if (!open || !l.queue.length || !carrierAt(-on)) return null;
      let n = Lifts.seats(l);
      if (pool) {                                      // out of platters: the riders wait for some to come back
        l.waitingPlatters = l.mag < 1;
        if (l.mag < 1) return null;
        n = Math.min(n, Math.floor(l.mag));
      }
      const riders = l.queue.splice(0, n);
      if (pool) { l.mag -= riders.length; for (let k = 0; k < riders.length; k++) l.launch.push(l.dist); }
      for (const s of riders) s.state = 'lift';
      const c = { d: 0, riders }; l.carriers.push(c); l.ridesToday += riders.length;
      return c;
    };
    for (const c of l.downCarriers) c.d += v * dt;
    while (l.downCarriers.length && l.downCarriers[0].d >= l.downPath.length) {
      for (const s of l.downCarriers.shift().riders) {
        if (s.state !== 'lift') continue;
        s.state = 'atNode'; s.node = l.a; s.edge = null; s.down = false; s.cameBy = null;
      }
    }
    if (T.kind === 'tram') {
      // jig-back: the two cabins take turns: every trip one leaves the valley with the queue while the
      // other leaves the top with those riding down (a single cabin does the one, then the other)
      while (l.clock >= l.next) { l.next += Lifts.tripTime(l); l.trips = (l.trips || 0) + 1; if (T.single && l.trips % 2 === 0) loadDown(); else load(!T.single); }
    } else {
      const sp = v * Lifts.interval(l);
      l.dist += v * dt;
      while (l.dist + on >= l.nextD) { const c = load(); if (c) c.d = l.dist - l.nextD - v * dt; l.nextD += sp; }   // (every carrier moves on by v * dt below)
    }
    for (const c of l.carriers) {
      c.d += v * dt;
      if (l.exit && c.d >= l.exitD && c.d - v * dt < l.exitD) c.riders = c.riders.map((s) => (s && this.letsGo(s, l) ? this.getOff(s, l, l.exit, l.exitD / v) : s));      // (an empty place goes on up)
    }
    if (pool) {                                        // a platter is back once it has gone all the way round the loop
      const loop = Lifts.pomaLoop(l);
      while (l.launch.length && l.dist - l.launch[0] >= loop.up + loop.down + 2 * loop.turn) { l.launch.shift(); l.mag = Math.min(l.fleet, l.mag + 1); }
    }
    while (l.carriers.length && l.carriers[0].d >= L + off && !roundBend(l)) {
      for (const s of l.carriers.shift().riders) if (s && s.state === 'lift') this.getOff(s, l, l.b, L / v);
    }
  },
  // s gets off lift l at n after a ride of t seconds: long open rides are cold, cabins are cosy, T-bars are hard for beginners
  getOff(s, l, n, t) {
    const T = l.T, cold = T.cold * Math.max(0, t / 60 - 5) * 1.2 * WEATHER[(this.weather && this.weather.kind) || 'sun'].cold, tb = T.beginnerPenalty && s.skill === 0 ? T.beginnerPenalty : 0;
    s.state = 'atNode'; s.node = n; s.edge = null; s.cameBy = l;
    if (n === l.exit) l.offToday = (l.offToday || 0) + 1;
    this.note('ride', 1 + (T.comfort || 0) * 0.5, l.name); this.note('cold', -cold, l.name); this.note('tbar', -tb, l.name);
    s.happy = clamp(s.happy + 1 + (T.comfort || 0) * 0.5 - cold - tb, 0, 100);
    return null;
  },
  // Does s let go at the halfway exit of l? Heading somewhere: if they get there sooner that way. Otherwise as strongly as the pistes from
  // here draw them next to those from the top, so all of them do when nothing up there is open for them.
  letsGo(s, l) {
    const n = l.exit, secs = Net.whole(l), top = secs[secs.length - 1].b, goal = this.goalOf(s);
    if (s.state !== 'lift' || !this.outs(l, s.skill).some(([m]) => m === n)) return false;
    if (goal) {
      const dist = this.routeTime(s.skill, goal), far = (m) => (dist.has(m) ? dist.get(m) : Infinity);
      const here = far(n), there = secs.slice(secs.indexOf(l)).reduce((a, x) => a + Lifts.rideTime(x), 0) - Lifts.ends(l)[1][1] + far(top);
      if (here < Infinity || there < Infinity) return here <= there;
    }
    const pull = (m) => this.choices(s, Net.hubOf(m), s.done >= s.want).reduce((a, [, w]) => a + w, 0), here = pull(n);
    return Math.random() * (here + (this.trap(n, top, s.skill) ? 0 : pull(top))) < here;
  },
  // where a guest is heading, if anywhere: to eat, on a trip, home
  goalOf(s) {
    if (s.need) return s.fav && s.fav !== s.leftFull && Net.nodes.includes(s.fav) && this.hasFood(s.fav) ? 'node:' + s.fav.id : 'food';
    if (s.trip) return s.trip.goal;
    return s.done < s.want ? null : s.home && s.home.village ? 'node:' + s.home.id : 'home';
  },
  // where l can take a guest: to its top, and to its halfway exit if they get home from there
  outs(l, skill) { this.travelEdges(skill); return Lifts.ends(l).filter(([n]) => n === l.b || this._home[skill].has(n)); },

  spawn() {
    // fresh powder brings freeriders: their share grows with the snow still untracked
    const pf = clamp(0.08 * (1 + this.powder() / 10), 0.08, 0.45), u = Math.random() * 0.92 / (1 - pf);
    const skill = u < 0.33 ? 0 : u < 0.74 ? 1 : u < 0.92 ? 2 : FREERIDER;
    // where they're staying: a village (by its size) or anywhere near a lodge
    const bases = Net.nodes.filter((n) => n.base), lodges = bases.filter((n) => !n.village);
    let w = Math.random() * bases.reduce((a, n) => a + (n.village ? n.beds : 1), 0), home = lodges[0];
    for (const n of bases) { w -= n.village ? n.beds : 1; if (w <= 0) { home = n; break; } }
    const fromHome = home.village && this.canStart(home, skill);
    if (home.village && !fromHome) this.missed('bus', home.name);      // no lift or run there: by bus to a lodge
    const good = lodges.filter((b) => this.canStart(b, skill));
    // those who could ski here if nothing was closed read the snow report first, and come when there is something open for them
    if (!Net.runs.some((r) => r.shut)) this.starts[skill] = !!(fromHome || good.length);
    else if (!fromHome && !good.length && this.starts[skill] !== false) { this.later++; return; }
    const pool = fromHome ? [home] : good.length ? good : lodges;
    // guests check the queues before they set off: a base area with short queues draws more of them
    const ws = pool.map((b) => this.dodge(this.baseHassle(b, skill), skill) + 0.05);
    let t = Math.random() * ws.reduce((x, y) => x + y, 0), node = pool[0];
    for (let i = 0; i < pool.length; i++) { t -= ws[i]; if (t <= 0) { node = pool[i]; break; } }
    const want = 4 + ((Math.random() * 7) | 0);
    this.skiers.push({
      skill, node, happy: 60 + Math.random() * 10, want, done: 0,
      state: 'atNode', edge: null, d: 0, wait: 0, pace: 0.85 + Math.random() * 0.3, wig: Math.random() * 6.28, last: null,
      meals: this.mealPlan(), need: null, home, trips: this.tripPlan(skill, want), trip: null, seen: new Set(),
    });
    this.giveHighlight(this.skiers[this.skiers.length - 1]);
    this.money += TICKET; this.stats.visitors++; this.stats.revenue += TICKET;
    const g = this.skiers[this.skiers.length - 1];
    this.stats.arriveSum = (this.stats.arriveSum || 0) + g.happy; this.stats.arriveN = (this.stats.arriveN || 0) + 1;
    if (g.node === home && home.village) { g.happy += 3; this.note('doorstep', 3, home.name); }   // skis from the door
  },

  // ---------- food ----------
  // Each guest's day: maybe a coffee mid-morning, lunch, maybe a coffee in the afternoon. A meal
  // whose window has passed by the time they arrive is skipped (they ate before coming up).
  mealPlan() {
    const out = [];
    for (const kind in MEALS) {
      const m = MEALS[kind];
      if (Math.random() > m.chance) continue;
      const at = (m.from + Math.random() * (m.to - m.from)) * 3600;
      if (at < this.time + 20 * 60) { if (kind === 'lunch' && this.time < m.to * 3600) out.push({ kind, at: this.time + 25 * 60 }); continue; }
      out.push({ kind, at });
    }
    return out.sort((a, b) => a.at - b.at);
  },
  // The trips a guest feels like taking today, each after so many runs of the `want` they came for:
  // a viewpoint, or skiing over to another part of the mountain. Taken then, if they can get there.
  tripPlan(skill, want) {
    const out = [], after = () => 1 + Math.floor(Math.random() * Math.max(1, want - 2));
    for (const kind in TRIPS) {
      if (kind === 'view' && !this.views.length && !this.decks().length) continue;
      const vis = kind === 'view' ? 0.3 + 0.7 * this.visibility() : 1;          // fewer bother with a view in cloud
      if (Math.random() < TRIPS[kind].chance[skill] * vis) out.push({ kind, after: after() });
    }
    if (skill && Math.random() < TRIPS.explore.chance[skill] * 0.4) out.push({ kind: 'explore', after: after() });
    return out.sort((a, b) => a.after - b.after);
  },
  // What the resort is known for, each with how famous it is: viewpoints and platforms (by their view),
  // restaurants with a view, and the top of the highest lift. Cached for a few game minutes.
  highlights() {
    const key = Net.version + ':' + Math.floor(this.time / 300);
    if (this._hlKey === key) return this._hl;
    const out = [];
    // only what guests can actually get to: a viewpoint with a station, run end or restaurant near it, a platform with a footpath
    for (const sp of this.viewSpots()) if (sp.q > 0.45 && (sp.deck ? sp.deck.links.length : this.viewTargets(sp.v).length)) out.push({ kind: 'view', spot: sp, name: sp.name, w: sp.q * sp.q * (sp.deck ? 1.5 : 1) * this.visibility() });
    for (const n of Net.nodes) if (this.hasFood(n) && this.scenic(n) > 0.2) out.push({ kind: 'food', node: n, name: n.food.name, w: 0.8 * this.scenic(n) ** 2 });
    let top = null;
    for (const l of Net.lifts) if (!l.planned && l.opt.open && (!top || l.b.y > top.y)) top = l.b;
    if (top && Net.lifts.length > 1) out.push({ kind: 'summit', node: top, name: this.areaName(top), w: 0.3 + clamp(this.viewOf(top) - 0.5, 0, 0.5) });
    this._hlKey = key;
    return (this._hl = out);
  },
  // Maybe this guest came for one of the highlights: a view or the summit first thing, or lunch at that restaurant.
  giveHighlight(s) {
    if (Math.random() > HIGHLIGHT_CHANCE) return;
    const hl = this.highlights(), sum = hl.reduce((a, h) => a + h.w, 0);
    if (!sum) return;
    let t = Math.random() * sum, h = hl[0];
    for (const x of hl) if ((t -= x.w) <= 0) { h = x; break; }
    s.cameFor = h.name;
    if (h.kind === 'food') { s.fav = h.node; if (!s.meals.some((m) => m.kind === 'lunch')) s.meals = this.mealPlan().filter((m) => m.kind === 'lunch').concat(s.meals).sort((a, b) => a.at - b.at); }
    else if (h.kind === 'view') s.trips.unshift({ kind: 'view', after: 0, spot: h.spot, headline: true });
    else s.trips.unshift({ kind: 'summit', after: 0, target: h.node, name: h.name, headline: true });
  },
  // guests who wanted something the resort doesn't offer yet: { kind: { what: count } }
  missed(kind, what) {
    const st = this.stats, m = st.missed || (st.missed = {}), k = m[kind] || (m[kind] = {});
    k[what] = (k[what] || 0) + 1;
  },
  seats(n) { return n.village ? VILLAGE_SEATS : n.base ? LODGE_SEATS : n.food ? FOOD_TYPES[n.food.type].seats : 0; },
  hasFood(n) { return !!(n.base || (n.food && !n.shut && FOOD_TYPES[n.food.type].seats)); },

  // ---------- views ----------
  // How good the view is from a place (0..1, see Terrain.view), and how much of it shows today.
  viewOf(p) { return Terrain.view(p.x, p.z); },
  visibility() { return WEATHER[(this.weather && this.weather.kind) || 'sun'].vis; },
  // a place to eat with a view: 0 for an ordinary one, up to 1 for the best panorama. Lodges are in the valley.
  scenic(n) { return n.food && !FOOD_TYPES[n.food.type].deck ? this.scenicAt(n.x, n.z) : 0; },
  scenicAt(x, z) { return clamp((Terrain.view(x, z) - 0.45) / 0.35, 0, 1); },
  // what the same meal costs there, as a multiple of the usual price
  priceFactor(n) { return 1 + VIEW_PRICE * this.scenic(n); },
  // how much further guests will go to eat with a view today, in seconds (none in a whiteout)
  viewPull(n) { return VIEW_PULL * this.scenic(n) * this.visibility(); },
  decks() { return Net.nodes.filter((n) => n.food && !n.shut && FOOD_TYPES[n.food.type].deck); },
  // the places guests can go for a view: the map's viewpoints and the platforms built, with how good each is
  viewSpots() {
    return [...this.views.map((v) => ({ v, goal: 'view:' + v.i, name: v.name, q: this.viewOf(v) })),
            ...this.decks().map((n) => ({ deck: n, goal: 'node:' + n.id, name: n.food.name, q: this.viewOf(n) * 1.1 }))];
  },
  // expected wait for a table: none while seats are free, else the guests ahead share the tables
  seatWait(n) {
    const seats = this.seats(n);
    if ((n.eating || 0) < seats) return 0;
    return ((n.waiting || 0) + 1) / seats * 35 * 60;
  },

  // ---------- spreading out ----------
  // how much a guest minds crowds: everyone a little, better skiers a lot
  crowdAversion(skill) { return 0.5 + (SKILL[skill].crowd || 0); },
  // Can they ski run r from node h, and get on lift l there? Not if it takes them where the only ways home are too hard for them.
  skis(r, h, skill) { return r.a === h && !r.planned && !r.shut && r.diff <= SKILL[skill].maxDiff && !this.trap(h, r.b, skill); },
  rides(l, h, skill) { return l.a === h && Lifts.running(l) && !l.planned && !atCurve(l) && this.outs(l, skill).some(([n]) => !this.trap(h, n, skill)); },
  // skiers per 100 m of piste right now, as if it had the usual width
  runCrowd(r) { return (r.load || 0) / Math.max(1, (r.path.length * r.width) / RUN_WIDTH / 100); },
  // what a crowded piste costs, in seconds of queueing it feels like: the ride is that much less fun
  runCrowdCost(r, skill) {
    const d = this.runCrowd(r) / 6;                  // up to 6 skiers per 100 m feels fine
    return Math.min(300, (r.path.length / (SKILL[skill].speed * 0.9)) * d * d);
  },
  // From node n: the hassle ahead (queueing, crowded pistes) on the best way on from here, in
  // seconds, skiing down to the next lift. 0 where there's no lift ahead (the end of the day).
  hassleAhead(n, skill) {
    const key = Net.version + ':' + Math.floor(this.time / 30);
    if (this._waKey !== key) { this._waKey = key; this._wa = new Map(); }
    const k = n.id * 4 + skill;
    if (this._wa.has(k)) return this._wa.get(k);
    this._wa.set(k, 0);                                  // guards against loops through footpaths
    const hubs = Net.hubOf(n);
    let best = Infinity, any = false;
    for (const h of hubs) {
      for (const l of h.lifts) if (this.rides(l, h, skill) && this.liftUseful(l, skill)) { any = true; best = Math.min(best, Lifts.waitTime(l)); }
      for (const r of h.runs) if (this.skis(r, h, skill) && !hubs.includes(r.b)) { any = true; best = Math.min(best, this.runCrowdCost(r, skill) + this.hassleAhead(r.b, skill)); }
    }
    const v = Math.min(1800, any ? best : 0);
    this._wa.set(k, v);
    return v;
  },
  // at a base area: the shortest queue for a lift that leads somewhere for this guest, plus what's above it
  baseHassle(b, skill) {
    let best = 1800;
    for (const h of Net.hubOf(b)) for (const l of h.lifts) if (this.rides(l, h, skill) && this.liftUseful(l, skill))
      best = Math.min(best, Lifts.waitTime(l) + 0.25 * this.hassleAfter(l, skill));
    return best;
  },
  hassleAfter(l, skill) { return Math.max(...this.outs(l, skill).map(([n]) => this.hassleAhead(n, skill))); },
  // weight multiplier for heading into `cost` seconds of hassle
  dodge(cost, skill) { return Math.exp(-this.crowdAversion(skill) * cost / 600); },

  // Travel time from every node to the nearest place to eat, for one skill level: skiing (only
  // runs they can ski), lifts (queue + ride) and footpaths. Refreshed every few game minutes, since
  // queues change. Reverse Dijkstra from all the restaurants and lodges.
  canRideDown(l) { return !!(l.T.enclosed && Lifts.running(l) && !l.planned); },
  downWait(l) { return Math.ceil(((l.downQueue || []).length + 1) / Lifts.seats(l)) * Lifts.interval(l); },
  // ways a guest can ride down from these hub nodes: enclosed lifts whose top station is here
  downRides(hubs) {
    const out = [];
    for (const h of hubs) for (const l of h.lifts) if (l.b === h && this.canRideDown(l)) out.push({ kind: 'down', lift: l, a: h, b: l.a });
    return out;
  },
  // Travel edges for one skill level: [from, to, seconds] for skiing (only runs they can ski), lifts
  // (queue + ride), rides down and footpaths. Refreshed every few game minutes, since queues change.
  travelEdges(skill) {
    const key = Net.version + ':' + Math.floor(this.time / 120);
    if (this._teKey !== key) { this._teKey = key; this._te = []; this._home = []; }
    if (this._te[skill]) return this._te[skill];
    const sk = SKILL[skill], out = [];
    for (const r of Net.runs) if (!r.planned && !r.shut && r.diff <= sk.maxDiff) out.push([r.a, r.b, r.path.length / (sk.speed * 0.9)]);
    for (const l of Net.lifts) if (!l.planned && Lifts.running(l)) for (const [n, t] of Lifts.ends(l)) out.push([l.a, n, Lifts.waitTime(l) + t]);
    for (const l of Net.lifts) if (this.canRideDown(l)) out.push([l.b, l.a, this.downWait(l) + Lifts.rideTime(l)]);
    for (const p of Net.paths) { const t = Math.hypot(p.a.x - p.b.x, p.a.z - p.b.z) / 1.4; out.push([p.a, p.b, t], [p.b, p.a, t]); }
    this._te[skill] = out; this._home[skill] = this.dijkstra(this.goalSeeds('home'), this.arriving(out));
    return (this._te[skill] = out.filter(([a, b]) => !this.trap(a, b, skill)));
  },
  arriving(edges) {                                  // node -> [ [from node, seconds] ] edges arriving here
    const into = new Map();
    for (const [a, b, t] of edges) { if (!into.has(b)) into.set(b, []); into.get(b).push([a, t]); }
    return into;
  },
  // Does going from a to b strand guests of this skill: better skiers get home from there, or everybody does on a day when
  // nothing is closed, but they don't now? (Where nobody ever gets home the network isn't finished: they go, get stuck, and the game says so.)
  trap(a, b, skill) {
    this.travelEdges(skill);
    const ever = this.openHome(), stuck = (n) => !this._home[skill].has(n) && ever.has(n);
    return stuck(b) && !stuck(a);
  },
  // the places the best skiers get home from while no wind and no avalanche closes anything
  openHome() {
    if (this._ohv !== Net.version) {
      const out = [], there = (e) => out.push([e.a, e.b, 1]), back = (e) => out.push([e.b, e.a, 1]);
      this._ohv = Net.version;
      for (const r of Net.runs) if (!r.planned) there(r);
      for (const l of Net.lifts) if (!l.planned && l.opt.open) { there(l); if (l.exit) there({ a: l.a, b: l.exit }); if (l.T.enclosed) back(l); }
      for (const p of Net.paths) { there(p); back(p); }
      this._oh = this.dijkstra(this.goalSeeds('home'), this.arriving(out));
    }
    return this._oh;
  },
  dijkstra(seeds, adj) {
    const dist = new Map(seeds), done = new Set();
    for (;;) {
      let u = null, ud = Infinity;
      for (const [n, d] of dist) if (!done.has(n) && d < ud) { ud = d; u = n; }
      if (!u) break;
      done.add(u);
      for (const [a, t] of adj.get(u) || []) if (ud + t < (dist.has(a) ? dist.get(a) : Infinity)) dist.set(a, ud + t);
    }
    return dist;
  },
  // Where a goal can be reached, with a head start in seconds: 'food' (a full place counts as further
  // away by the wait for a table, so guests head for one with room, and one with a view as nearer), 'home' (any lodge or village),
  // 'node:<id>' (one place), 'view:<i>' (anything within VIEW_REACH of a viewpoint, plus the walk).
  goalSeeds(goal) {
    // a place with a view counts as nearer by what guests will travel for it
    if (goal === 'food') return Net.nodes.filter((n) => this.hasFood(n)).map((n) => [n, this.seatWait(n) - this.viewPull(n)]);
    if (goal === 'home') return Net.nodes.filter((n) => n.base).map((n) => [n, 0]);
    const [kind, id] = goal.split(':');
    if (kind === 'node') { const n = Net.nodes.find((x) => x.id === +id); return n ? [[n, 0]] : []; }
    if (kind === 'view') return this.viewTargets(this.views[+id]).map(([n, d]) => [n, d / 1.2]);
    return [];
  },
  // Travel time from every node to the goal, for one skill level (reverse Dijkstra from the goal).
  routeTime(skill, goal) {
    const key = Net.version + ':' + Math.floor(this.time / 120);
    if (this._ftKey !== key) { this._ftKey = key; this._ft = {}; }
    const k = goal + '|' + skill;
    if (this._ft[k]) return this._ft[k];
    return (this._ft[k] = this.dijkstra(this.goalSeeds(goal), this.arriving(this.travelEdges(skill))));
  },
  // Travel time from one node to every other (forward Dijkstra), for picking where to go next.
  routeFrom(skill, node) {
    const out = new Map();
    for (const [a, b, t] of this.travelEdges(skill)) { if (!out.has(a)) out.set(a, []); out.get(a).push([b, t]); }
    return this.dijkstra([[node, 0]], out);
  },
  // nodes guests can enjoy a viewpoint from: [node, metres to walk]. Lone nodes of planned lifts don't count.
  viewTargets(v) {
    const out = [];
    for (const n of Net.nodes) {
      const d = Math.hypot(n.x - v.x, n.z - v.z);
      if (d > VIEW_REACH) continue;
      if (n.base || n.food || n.lifts.some((l) => !l.planned) || n.runs.some((r) => !r.planned)) out.push([n, d]);
    }
    return out;
  },

  // Sit down if there's a free seat, otherwise wait for one.
  sitDown(s, place) {
    place.eating = place.eating || 0; s.recheck = 0;
    if (place !== s.leftFull) s.leftFull = null;
    s.state = 'eat'; s.node = place; s.edge = null; s.place = place; s.d = 0;
    s.seated = place.eating < this.seats(place);
    if (s.seated) this.takeSeat(s);
    else s.queued = 0;
  },
  takeSeat(s) {
    const m = MEALS[s.need.kind], place = s.place;
    place.eating = (place.eating || 0) + 1; s.seated = true; s.seat = Math.floor(Math.random() * 1e6);
    s.eatLeft = (m.mins[0] + Math.random() * (m.mins[1] - m.mins[0])) * 60;
    const late = Math.max(0, (this.time - s.need.at) / 60 - 20);     // got there long after they got hungry
    const where = place.food ? place.food.name : place.name;
    // eating with a view: they enjoy it (if it isn't snowing it out) and pay more for it
    const sc = this.scenic(place), seen = sc * this.visibility() * (m.happy / 2), came = place === s.fav ? 5 : 0;
    const spend = m.spend * this.priceFactor(place);
    this.note('food', m.happy, where); this.note('late', -Math.min(10, late / 4), where);
    this.note('scenicMeal', seen, where); this.note('cameFor', came, where);
    s.happy = clamp(s.happy + m.happy + seen + came - Math.min(10, late / 4), 0, 100);
    if (came) s.fav = null;
    this.money += spend; this.stats.food += spend; this.stats.meals++;
    if (place.food) place.food.today = (place.food.today || 0) + spend;
  },
  // waiting at a full place: go and eat somewhere else if getting there is quicker than the wait here
  eatElsewhere(s) {
    s.recheck = 0;
    const place = s.place, wait = this.seatWait(place);
    if (wait < 5 * 60) return false;
    const hubs = Net.hubOf(place);
    const next = hubs.find((h) => h !== place && this.hasFood(h) && !this.seatWait(h));
    if (next) { s.place = null; this.sitDown(s, next); return true; }          // room next door
    const opts = [];
    for (const h of hubs) {
      for (const r of h.runs) if (this.skis(r, h, s.skill)) opts.push([r, 1]);
      for (const l of h.lifts) if (this.rides(l, h, s.skill)) opts.push([l, 1]);
    }
    for (const d of this.downRides(hubs)) opts.push([d, 1]);
    const go = this.toward(s, opts, 'food');
    if (!go || this.towardTime + 120 > wait) return false;
    s.state = 'atNode'; s.seated = false; s.place = null; s.node = place; s.leftFull = place;
    this.decide(s);                                  // s.need is kept, so this heads for the other place
    return true;
  },
  leaveTable(s) {
    s.leftFull = null;
    if (s.state === 'eat' && s.seated && s.place) s.place.eating = Math.max(0, (s.place.eating || 1) - 1);
    s.seated = false; s.place = null; s.need = null;
  },
  // A hungry guest's best next step towards food: the option whose travel time plus the remaining
  // time to food from where it ends is lowest. null if no food can be reached from here.
  toward(s, opts, goal) {
    const dist = this.routeTime(s.skill, goal);
    let best = null, bt = Infinity;
    for (const [e] of opts) {
      if (!e.kind) continue;                         // no freeride lines when they're heading somewhere
      const rest = (n) => (dist.has(n) ? dist.get(n) : Infinity);
      const t = Math.random() * 30 + (e.kind === 'lift' ? Lifts.waitTime(e) + Math.min(...this.outs(e, s.skill).map(([n, ride]) => ride + rest(n)))
        : (e.kind === 'down' ? this.downWait(e.lift) + Lifts.rideTime(e.lift) : e.path.length / (SKILL[s.skill].speed * 0.9)) + rest(e.b));
      if (t < bt) { bt = t; best = e; }
    }
    this.towardTime = bt;
    return best;
  },

  reach(node, skill) {
    const seen = new Set(Net.hubOf(node)), q = [...seen];
    while (q.length) {
      const n = q.shift();
      for (const m of n.links) if (!seen.has(m)) { seen.add(m); q.push(m); }
      if (n.runs.some((r) => this.skis(r, n, skill))) return true;
      if (SKILL[skill].offPiste && this.freeLines(n, skill).length) return true;
      for (const l of n.lifts) if (l.a === n && Lifts.running(l) && !l.planned) for (const [b] of this.outs(l, skill)) if (!seen.has(b) && !this.trap(n, b, skill)) { seen.add(b); q.push(b); }
    }
    return false;
  },

  liftUseful(l, skill) {
    const key = Net.version + ':' + Math.floor(this.time / 120);          // (the wind stops lifts and lets them go again)
    if (l._uv !== key) { l._uv = key; l._u = SKILL.map(() => null); }
    if (l._u[skill] === null) l._u[skill] = this.outs(l, skill).some(([n]) => this.reach(n, skill));
    return l._u[skill];
  },

  // ---------- freeride ----------
  // Off-piste lines from node n down to a lodge or a lift bottom, except those a slide could reach now and those that lead into a trap.
  freeLines(n, skill) { return this.allFreeLines(n).filter((l) => !Avalanche.across(l.path.pts) && !this.trap(n, l.to, skill)); },
  allFreeLines(n) {                                 // cached until the network changes
    if (this._flv !== Net.version) { this._flv = Net.version; this._fl = new Map(); }
    if (this._fl.has(n)) return this._fl.get(n);
    const out = [];
    for (const t of Net.nodes) {
      if (t === n || n.y - t.y < 120) continue;
      const d = Math.hypot(t.x - n.x, t.z - n.z);
      if (d < 250 || d > 3500) continue;
      if (!Net.hubOf(t).some((h) => h.base || h.lifts.some((l) => l.a === h && !l.planned && !atCurve(l)))) continue;
      const line = traceFreeride(n, t);
      if (line) out.push(line);
    }
    out.sort((a, b) => b.drop - a.drop);
    out.length = Math.min(out.length, 4);           // the few biggest lines from here
    this._fl.set(n, out);
    return out;
  },

  canStart(n0, skill) {
    return Net.hubOf(n0).some((n) => n.runs.some((r) => this.skis(r, n, skill)) || n.lifts.some((l) => this.rides(l, n, skill) && this.liftUseful(l, skill)));
  },

  // The pistes, lifts and lines from these points that suit s, each with how much it draws them
  choices(s, hubs, tired) {
    const sk = SKILL[s.skill], opts = [];
    for (const h of hubs) for (const r of h.runs) {
      if (!this.skis(r, h, s.skill)) continue;
      let w = Math.max(0.3, 1 + sk.pref[r.diff] + (r !== s.last ? 2 : 0) + Groom.feel(r, s.skill));
      if (tired && r.b.base) w *= 4;
      w *= this.dodge(this.runCrowdCost(r, s.skill) + this.hassleAhead(r.b, s.skill), s.skill);   // a quieter piste, a short queue at the bottom
      opts.push([r, w]);
    }
    for (const h of hubs) for (const l of h.lifts) {
      if (!this.rides(l, h, s.skill) || !this.liftUseful(l, s.skill)) continue;
      // pick by expected wait + ride time; beginners avoid T-bars, everyone likes a warm cabin
      let w = 3 / (1 + (Lifts.waitTime(l) + Lifts.rideTime(l) * 0.3) / 300);
      if (l.T.beginnerPenalty && s.skill === 0) w *= 0.3;
      // everyone dodges queues and crowded pistes, better skiers most: this queue, and the pistes from the top
      w *= this.dodge(Lifts.waitTime(l) + 0.25 * this.hassleAfter(l, s.skill), s.skill);
      if (s.cameBy && s.cameBy.line && s.cameBy.line === l.line && !tired) w *= 4;   // stay seated through the station
      w *= 1 + (l.T.comfort || 0) * 0.05;
      opts.push([l, w]);
    }
    if (sk.offPiste) for (const h of hubs) for (const line of this.freeLines(h, s.skill)) {
      const t = line.to, end = Net.hubOf(t);
      if (!end.some((x) => x.base) && !this.canStart(t, s.skill)) continue;     // must lead somewhere open
      let w = sk.offPiste * clamp(line.drop / 300, 0.5, 2) * (line !== s.lastLine ? 1 : 0.5);
      if (tired && end.some((x) => x.base)) w *= 4;
      opts.push([line, w]);
    }
    return opts;
  },

  decide(s) {
    const n = s.node, sk = SKILL[s.skill], tired = s.done >= s.want, hubs = Net.hubOf(n), atBase = hubs.some((h) => h.base);
    if (!s.need && s.meals && s.meals.length && this.time >= s.meals[0].at) s.need = s.meals.shift();
    if (s.need && this.time - s.need.at > 75 * 60) {          // gave up looking for food
      s.happy -= s.need.kind === 'lunch' ? 12 : 4; this.note('hungry', s.need.kind === 'lunch' ? -12 : -4); this.stats.hungry++; s.need = null;
      this.warn('hungry', 'Guests are hungry and can\'t get to anywhere to eat in time. Build a mountain hut or a restaurant near your lifts.');
    }
    let fullHere = null;
    // the restaurant they came for: lunch (or a coffee) there, if it's still there and they can get to it
    let fav = s.need && s.fav && s.fav !== s.leftFull && Net.nodes.includes(s.fav) && this.hasFood(s.fav) ? s.fav : null;
    if (fav && !hubs.includes(fav) && !this.routeTime(s.skill, 'node:' + fav.id).has(n)) { this.missed('food', fav.food.name); fav = s.fav = null; }
    if (fav && hubs.includes(fav)) return this.sitDown(s, fav);
    if (s.need && !fav) {
      const places = hubs.filter((h) => this.hasFood(h) && h !== s.leftFull);
      // a place with a view a little further on beats an ordinary one right here
      const there = this.routeTime(s.skill, 'food').get(n);
      const here = Math.min(...places.map((h) => this.seatWait(h) - this.viewPull(h)));
      if (places.length && there != null && there < here - 60) places.length = 0;
      if (places.length) {
        // the place with the shortest wait, then the most free seats (a hut beside a lodge: whichever is emptier)
        places.sort((a, b) => (this.seatWait(a) - this.seatWait(b)) || ((this.seats(b) - (b.eating || 0)) - (this.seats(a) - (a.eating || 0))));
        if (!this.seatWait(places[0])) return this.sitDown(s, places[0]);
        fullHere = places[0];                            // full: eat elsewhere if that's quicker, decided below
      }
    }
    // a trip they planned: start it when its time comes, if there's somewhere to go
    if (!s.need && !s.trip && s.trips && s.trips.length && s.done >= s.trips[0].after) {
      const p = s.trips.shift();
      if (!tired && this.time < 15.5 * 3600) s.trip = this.startTrip(s, p, hubs);
    }
    if (s.trip && this.tripArrived(s, hubs) && this.finishTrip(s, hubs)) return;      // stopped to enjoy a view
    if (s.trip && (tired || this.time - s.trip.since > 80 * 60)) s.trip = null;        // took too long: gave up on it
    // staying in a village joined to the lifts: ski home to it at the end of the day
    const homeV = s.home && s.home.village ? s.home : null, atHome = homeV && hubs.includes(homeV);
    if (tired && atHome) { s.happy = clamp(s.happy + 3, 0, 100); this.note('skihome', 3, homeV.name); return this.leave(s); }
    const goHome = tired && homeV && this.routeTime(s.skill, 'node:' + homeV.id).has(n);
    if (atBase && tired && !goHome) return this.leave(s);
    if (s.done >= s.want + 4) return this.leave(s);
    const opts = this.choices(s, hubs, tired);
    // heading somewhere (food, or home when tired): any run they can ski, any open lift, or a ride down
    const downs = this.downRides(hubs);
    const goalOpts = () => {
      const all = opts.filter(([e]) => e.kind === 'run').map(([e]) => [e, 1]);
      for (const h of hubs) for (const l of h.lifts) if (this.rides(l, h, s.skill)) all.push([l, 1]);
      return all.concat(downs.map((d) => [d, 1]));
    };
    if (fav) {
      const go = this.toward(s, goalOpts(), 'node:' + fav.id);
      if (go) { opts.length = 0; opts.push([go, 1]); }
    } else if (s.need) {
      const go = this.toward(s, goalOpts(), 'food');
      if (fullHere && (!go || this.towardTime + 120 > this.seatWait(fullHere))) return this.sitDown(s, fullHere);
      if (go) { opts.length = 0; opts.push([go, 1]); }
    } else if (s.trip) {
      const go = this.toward(s, goalOpts(), s.trip.goal);
      if (go) { opts.length = 0; opts.push([go, 1]); } else s.trip = null;          // no way there any more
    } else if (goHome || (tired && !atBase)) {
      const go = this.toward(s, goalOpts(), goHome ? 'node:' + homeV.id : 'home');
      if (go) { opts.length = 0; opts.push([go, 1]); }
    }
    if (!opts.length && downs.length) {
      // nothing they can ski from here: ride down rather than walk, ideally to where they can carry on
      const ok = downs.filter((d) => Net.hubOf(d.b).some((h) => h.base) || this.canStart(d.b, s.skill));
      opts.push([(ok.length ? ok : downs)[0], 1]);
    }
    if (!opts.length) {
      if (atBase) {
        if (!s.done) { s.happy -= 50; this.note('refund', -50, sk.name); this.money -= TICKET; this.stats.revenue -= TICKET; this.stats.refunds++; this.warn('skill' + s.skill, `${sk.name} can't find anything to ski — they need ${sk.maxDiff ? 'easier' : 'blue'} runs all the way down from a lift to a lodge.`); }
        return this.leave(s);
      }
      return this.strand(s);
    }
    let t = Math.random() * opts.reduce((a, o) => a + o[1], 0), pick = opts[0][0];
    for (const [e, w] of opts) { t -= w; if (t <= 0) { pick = e; break; } }
    if (pick.kind === 'down') {                       // ride an enclosed lift back down
      const l = pick.lift;
      if (!l.downQueue) { l.downQueue = []; l.downCarriers = []; }
      s.edge = l; s.down = true; s.state = 'queue'; s.wait = 0; s.cameBy = null; s.node = pick.a;
      l.downQueue.push(s);
      return;
    }
    if (pick.path && !pick.kind) {                   // an off-piste line
      s.line = pick; s.lastLine = pick; s.state = 'free'; s.d = 0; s.cameBy = null; s.edge = null;
      return;
    }
    s.edge = pick;
    const through = pick.kind === 'lift' && s.cameBy && s.cameBy.line && s.cameBy.line === pick.line;
    s.cameBy = null;
    if (pick.kind === 'lift') { s.state = 'queue'; s.wait = 0; if (through) pick.queue.unshift(s); else pick.queue.push(s); }
    else { s.state = 'ski'; s.d = 0; }
  },

  // ---------- trips ----------
  // A name for a part of the mountain: a village, the nearest named place, or the lift that tops out there.
  areaName(n) {
    if (n.base) return n.name;
    let best = null, bd = 450;
    for (const p of this.map.places) {
      if (p.kind === 'base' || p.kind === 'village') continue;
      const d = Math.hypot(p.x - n.x, p.z - n.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) return best.name;
    const l = n.lifts.find((x) => x.b === n);
    return l ? `the top of ${l.name}` : 'another part of the mountain';
  },
  // Pick where a planned trip goes, or null (and count it as missed) if there's nowhere to go.
  startTrip(s, plan, hubs) {
    const pickW = (c) => { let t = Math.random() * c.reduce((a, x) => a + x[1], 0); for (const x of c) if ((t -= x[1]) <= 0) return x[0]; return c[0][0]; };
    if (plan.kind === 'view') {
      // a viewpoint or platform within reach, nearer ones and better views first (unless they came for one)
      const spots = plan.spot ? [plan.spot] : this.viewSpots(), c = [];
      for (const sp of spots) {
        const t = this.routeTime(s.skill, sp.goal).get(s.node);
        if (t != null && t < 75 * 60) c.push([sp, Math.exp(-t / 1200) * (0.2 + 2 * sp.q * sp.q)]);
      }
      if (!c.length) {                                // they wanted a view, but no lift goes near one
        const all = spots.length ? spots : this.viewSpots(), at = (sp) => sp.v || sp.deck;
        const sp = all.reduce((a, b) => (Math.hypot(at(b).x - s.node.x, at(b).z - s.node.z) < Math.hypot(at(a).x - s.node.x, at(a).z - s.node.z) ? b : a));
        this.missed('view', sp.name);
        if (plan.headline) { s.happy -= 4; this.note('cameFor', -4, sp.name); }
        return null;
      }
      const sp = pickW(c);
      return { kind: 'view', goal: sp.goal, view: sp.v || null, deck: sp.deck || null, q: sp.q, name: sp.name, since: this.time, headline: !!plan.headline };
    }
    if (plan.kind === 'summit') {                     // up to the top of the highest lift
      const n = plan.target;
      if (!Net.nodes.includes(n) || !(hubs.includes(n) || this.routeTime(s.skill, 'node:' + n.id).has(s.node))) {
        this.missed('summit', plan.name); s.happy -= 4; this.note('cameFor', -4, plan.name);
        return null;
      }
      return { kind: 'summit', goal: 'node:' + n.id, target: n, name: plan.name, since: this.time, headline: true };
    }
    // explore: ski over to another part of the mountain they haven't been to today, 4-60 minutes away
    const from = this.routeFrom(s.skill, s.node), c = [];
    for (const n of Net.nodes) {
      if (hubs.includes(n) || s.seen.has(n.id) || n === s.home) continue;
      if (!(n.village || n.lifts.some((l) => l.b === n && !l.planned && Lifts.running(l)))) continue;
      const t = from.get(n), d = Math.hypot(n.x - s.node.x, n.z - s.node.z);
      if (t == null || t < 240 || t > 3600 || d < 900 || !this.canStart(n, s.skill)) continue;
      const starts = Net.hubOf(n).reduce((a, h) => a + h.runs.filter((r) => this.skis(r, h, s.skill)).length, 0);
      c.push([n, (1 + starts) * (n.village ? 0.5 : 1) * (1 + Math.min(1, d / 3000)) * Math.exp(-t / 1800)]);
    }
    if (!c.length) { this.missed('explore', 'anywhere'); return null; }
    const n = pickW(c);
    return { kind: 'explore', goal: 'node:' + n.id, target: n, name: this.areaName(n), since: this.time };
  },
  tripArrived(s, hubs) {
    if (s.trip.kind === 'explore' || s.trip.kind === 'summit') return hubs.includes(s.trip.target);
    if (s.trip.deck) return hubs.includes(s.trip.deck);
    return this.viewTargets(s.trip.view).some(([n]) => hubs.includes(n));
  },
  // At the goal. Exploring: pleased, and they ski on from here. A view: they walk over and stay a few
  // minutes (returns true: they're busy).
  finishTrip(s, hubs) {
    const tr = s.trip, T = TRIPS[tr.kind];
    if (tr.kind === 'explore' || tr.kind === 'summit') {
      s.seen.add(tr.target.id); s.trip = null;
      const h = T.happy * (tr.headline ? HIGHLIGHT_BONUS : 1) * (tr.kind === 'summit' ? 0.4 + 0.6 * this.visibility() : 1);
      s.happy = clamp(s.happy + h, 0, 100); this.note(tr.headline ? 'cameFor' : 'explore', h, tr.name);
      return false;
    }
    const stay = (T.mins[0] + Math.random() * (T.mins[1] - T.mins[0])) * 60;
    if (tr.deck) {                                     // out along the platform to the rail; the telescopes take a coin
      const n = tr.deck, F = FOOD_TYPES[n.food.type], ro = n.food.rot || 0;
      const lx = (Math.random() - 0.5) * (F.w - 3), lz = F.d / 2 - 2 + F.td * (0.3 + Math.random() * 0.6);
      s.state = 'view'; s.viewLeft = 60 + stay;
      s.viewAt = { x: n.x + lx * Math.cos(ro) + lz * Math.sin(ro), z: n.z - lx * Math.sin(ro) + lz * Math.cos(ro), y: n.y + 2.45 };
      n.food.visits = (n.food.visits || 0) + 1;
      if (Math.random() < 0.5) { this.money += TELESCOPE; this.stats.food += TELESCOPE; n.food.today = (n.food.today || 0) + TELESCOPE; }
      return true;
    }
    const walk = Math.min(...this.viewTargets(tr.view).filter(([n]) => hubs.includes(n)).map(([, d]) => d));
    s.state = 'view'; s.viewLeft = (walk * 2) / 1.2 + stay;
    const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 14;
    s.viewAt = { x: tr.view.x + Math.cos(a) * r, z: tr.view.z + Math.sin(a) * r };
    return true;
  },

  strand(s) {
    let best = null, bd = Infinity;
    for (const n of Net.nodes) if (n.base && !n.village) { const d = Math.hypot(n.x - s.node.x, n.z - s.node.z); if (d < bd) { bd = d; best = n; } }
    s.walk = { x: s.node.x, z: s.node.z, to: best, len: bd };
    s.state = 'walk'; s.d = 0; s.happy -= 20; this.stats.stranded++;
    this.note('strand', -20, s.last ? s.last.name : s.cameBy ? s.cameBy.name : null);
    if (s.node.runs.some((r) => r.bare)) this.warn('bare', 'Pistes are closed for lack of snow, and skiers who were already up there have to walk down.');
    else if (s.node.runs.some((r) => r.shut)) this.warn('shut', 'Pistes are closed for avalanche danger, and skiers who were already up there have to walk down.');
    else this.warn('strand', 'Skiers are stuck at a dead end and walking back. Connect run ends to a lift or a lodge.');
  },

  leave(s) {
    if (s.state === 'queue' && s.edge) { const q = s.down ? s.edge.downQueue || [] : s.edge.queue, i = q.indexOf(s); if (i >= 0) q.splice(i, 1); }
    s.state = 'gone'; this._gone = true;
    s.happy = clamp(s.happy, 0, 100);
    this.rep += (s.happy - this.rep) * (s.happy < this.rep ? 0.03 : 0.015); // bad news travels faster
    this.stats.left++; this.stats.happySum += s.happy;
    if (s.happy < 35) this.stats.angry++;
    const st = this.stats;
    st.runsSum = (st.runsSum || 0) + s.done; st.wantSum = (st.wantSum || 0) + s.want;
    if (st.leftBy) { st.leftBy[s.skill][0]++; st.leftBy[s.skill][1] += s.happy; }
  },

  warn(key, msg) { if (!this.warned[key]) { this.warned[key] = true; UI.toast(msg); } },

  stepSkier(s, dt) {
    switch (s.state) {
      case 'atNode': this.decide(s); break;
      case 'queue':
        s.wait += dt;
        if (s.wait > 480) { s.happy -= dt * 0.025; this.note('queue', -dt * 0.025, s.edge.name); }
        if (s.happy < 8) {
          this.warn('queue', `Long queues at ${s.edge.name} — skiers are giving up and going home.`);
          this.stats.gaveUp = (this.stats.gaveUp || 0) + 1; this.note('gaveUp', 1, s.edge.name); this.leave(s);
        }
        break;
      case 'ski': {
        const r = s.edge, p = r.path.at(s.d, TMP);
        const steep = clamp(-p.dy / Math.max(0.2, Math.hypot(p.dx, p.dz)), 0, 1);
        s.d += SKILL[s.skill].speed * s.pace * (0.75 + 0.7 * Math.min(1, steep / 0.4)) * dt;
        if (s.d >= r.path.length) {
          const hb = Net.hubOf(r.b), junction = !hb.some((h) => h.base || h.lifts.some((x) => !x.planned && (x.a === h || x.b === h))) && r.b.runs.some((x) => x.a === r.b && !x.planned);
          const lean = Math.max(0, r.cross - 0.3) * (s.skill === 0 ? 30 : 15);   // tilted side-hill piste
          // enjoyment scales with the vertical skied, so splitting a piste into segments changes nothing
          const share = clamp(r.drop / 300, clamp(r.drop / 100, 0, 0.25), 1.5), snow = Groom.feel(r, s.skill), stones = Snow.stones(r), noise = Snow.noise(r);
          s.happy = clamp(s.happy + (SKILL[s.skill].pref[r.diff] - lean + snow + stones + noise) * share, 0, 100);
          this.note('runs', SKILL[s.skill].pref[r.diff] * share, r.name); this.note('sidehill', -lean * share, r.name); this.note('snow', snow * share, r.name); this.note('stones', stones * share, r.name); this.note('guns', noise * share, r.name);
          Groom.ski(r);
          s.route = (s.route || '') + r.piste + ',';
          if (!junction) {
            s.done++;
            if (s.route !== s.lastRoute) { s.happy = clamp(s.happy + 2, 0, 100); this.note('variety', 2); }   // likes variety
            s.lastRoute = s.route; s.route = '';
          }
          s.last = r; s.state = 'atNode'; s.node = r.b; s.edge = null;
        }
        break;
      }
      case 'eat':
        if (!s.seated) {                               // waiting for a table
          s.queued += dt; s.happy -= dt * 0.006; this.note('table', -dt * 0.006, s.place.food ? s.place.food.name : s.place.name);
          if ((s.place.eating || 0) < this.seats(s.place)) this.takeSeat(s);
          else if (s.queued > 5 * 60 && (s.recheck = (s.recheck || 0) + dt) > 120 && this.eatElsewhere(s)) { /* heading off to another place */ }
          else if (s.queued > 20 * 60) { this.warn('full', `${s.place.food ? s.place.food.name : s.place.name} is full and guests are walking away hungry. Build more restaurants.`); this.stats.hungry++; s.happy -= 6; this.note('full', -6, s.place.food ? s.place.food.name : s.place.name); this.leaveTable(s); s.state = 'atNode'; }
        } else {
          s.eatLeft -= dt;
          if (s.eatLeft <= 0) { const p = s.place; this.leaveTable(s); s.state = 'atNode'; s.node = p.food && p.links.length ? p.links.find((m) => !m.food) || p.links[0] : p; }
        }
        break;
      case 'free': {
        const L = s.line, p = L.path.at(s.d, TMP);
        const steep = clamp(-p.dy / Math.max(0.2, Math.hypot(p.dx, p.dz)), 0, 1);
        s.d += SKILL[s.skill].speed * s.pace * (0.6 + 0.6 * Math.min(1, steep / 0.6)) * dt;
        if (s.d >= L.path.length) {
          const pw = Math.min(10, this.powder() / 3);                          // powder: deep snow, untracked
          s.happy = clamp(s.happy + 9 * clamp(L.drop / 300, 0.25, 1.5) + 2 + pw, 0, 100);   // fresh tracks
          const top = L.from.lifts && L.from.lifts.find((x) => x.b === L.from);
          this.note('freeride', 9 * clamp(L.drop / 300, 0.25, 1.5) + 2, top ? top.name : null);
          if (pw > 0.5) this.note('powder', pw, top ? top.name : null);
          s.done++; this.stats.freeride = (this.stats.freeride || 0) + 1;
          s.state = 'atNode'; s.node = L.to; s.line = null; s.last = null;
          if (!Net.nodes.includes(L.to)) this.strand(s);                      // that lift was removed meanwhile
        }
        break;
      }
      case 'view':
        if ((s.viewLeft -= dt) <= 0) {
          // the better the view (and the clearer the day), the more they enjoy it; most of all if they came for it
          const tr = s.trip, q = tr && tr.q != null ? tr.q : 0.6;
          const h = TRIPS.view.happy * (0.4 + q) * (0.25 + 0.75 * this.visibility()) * (tr && tr.headline ? HIGHLIGHT_BONUS : 1);
          s.happy = clamp(s.happy + h, 0, 100); this.note(tr && tr.headline ? 'cameFor' : 'view', h, tr ? tr.name : null);
          this.stats.views = (this.stats.views || 0) + 1;
          s.trip = null; s.state = 'atNode';
        }
        break;
      case 'walk':
        s.d += 2.5 * dt;
        if (s.d >= s.walk.len) { s.state = 'atNode'; s.node = s.walk.to; }
        break;
    }
  },

  endDay() {
    for (const s of this.skiers) if (s.state !== 'gone') this.leave(s);
    this.skiers = []; for (const c of this.cats) { c.late = !!c.dig; if (!c.dig) c.trip = null; }        // (these go on clearing avalanche snow)
    for (const l of Net.lifts) { l.queue.length = 0; l.carriers.length = 0; l.downQueue = []; l.downCarriers = []; l.ridesYesterday = l.ridesToday; l.ridesToday = l.offToday = 0; l.downsYesterday = l.downsToday || 0; l.downsToday = 0; }
    for (const n of Net.nodes) { n.eating = 0; if (n.food) { n.food.yesterday = n.food.today || 0; n.food.today = 0; n.food.visitsYesterday = n.food.visits || 0; n.food.visits = 0; } }
    this.nextWeather = this.newWeather(this.weather);              // (the snow falls while the groomers are out)
    const ops = this.dailyCost();
    this.money -= ops; this.snow.bill = 0;
    this.stats.ops = ops;
    this.dayOver = true;
    this.debtDays = this.money < 0 ? this.debtDays + 1 : 0;
    if (this.money < -MAX_DEBT) this.over = `The bank called in your ${money(-this.money)} debt. The resort is bankrupt.`;
    else if (this.debtDays >= DEBT_DAYS) this.over = `You were in debt for ${DEBT_DAYS} days in a row. The resort is bankrupt.`;
    else if (this.rep < MIN_REP) this.over = 'Your reputation collapsed. Nobody wants to ski here any more.';
    if (this.over) { Save.clear(this.map.key); Save.record(this.map.key, this.day); UI.gameOver(this.over, this.stats); }
    else { Save.record(this.map.key, this.day); Save.write(); UI.daySummary(this.stats); }
  },

  dailyCost() {
    let ops = Net.lifts.some((l) => !l.planned) || Net.runs.some((r) => !r.planned) ? FIXED_OP : 0;
    for (const l of Net.lifts) if (!l.planned) ops += Lifts.dailyCost(l);
    for (const r of Net.runs) if (!r.planned) ops += (r.len * RUN_OP_PER_M * r.width) / RUN_WIDTH;
    for (const n of Net.nodes) if (n.food) ops += FOOD_TYPES[n.food.type].op;
    return ops + Groom.tonight().cost + Avalanche.cost() + Snow.cost();
  },

  serialize() {
    return {
      v: 1, key: this.map.key, cell: Terrain.cell, money: this.money, day: this.day, time: this.dayOver || this.night ? DAY_END : Math.max(DAY_START, this.time),
      guests: SKILL.map((_, k) => this.skiers.filter((s) => s.skill === k && s.state !== 'gone')     // on the mountain now: [count, happiness, runs done, runs wanted]
        .reduce((a, s) => [a[0] + 1, a[1] + s.happy, a[2] + s.done, a[3] + s.want], [0, 0, 0, 0])),
      rep: this.rep, debtDays: this.debtDays, stats: this.stats, prev: this.prevStats || undefined, weather: this.weather, nextWeather: this.nextWeather || undefined, cats: this.cats.map((c) => ({ type: c.type })),
      pack: this.pack, drift: Wind.save(), swept: [...this.swept].map(([k, v]) => [k, Math.round(v)]), guards: this.guards, patrol: this.patrol,
      snow: Snow.save(), free: this.free, shoot: this.shoot, first: this.first, unshut: [...this.unshut], heaps: Net.runs.map((r, i) => r.heap && [i, Math.ceil(r.heap.all), Math.ceil(r.heap.left), +r.heap.sent, r.heap.at]).filter(Boolean), hit: Net.lifts.map((l, i) => (l.hit === this.day ? i : -1)).filter((i) => i >= 0),
      dem: this.map.dem || 'terrarium',            // which terrain model the save was made on
      wheelLoad: 1,                                  // sheave counts follow the spans' load
      halls: 2,                                      // mid-stations have halls of their real length (2: tramways' too)
      nodes: Net.nodes.filter((n) => !n.base).map((n) => Object.assign({ id: n.id, x: n.x, z: n.z },
        n.links.length ? { links: n.links.map((m) => m.id) } : {},
        n.food ? { food: { type: n.food.type, name: n.food.name, rot: n.food.rot, drop: n.food.drop } } : {})),
      bases: Net.nodes.filter((n) => n.base).map((n) => ({ id: n.id, name: n.name })),
      lifts: Net.lifts.map((l) => ({ type: l.type, a: l.a.id, b: l.b.id, opt: l.opt, name: l.name, towers: l.customTowers, wedges: l.wedges.length ? l.wedges : undefined, planned: l.planned || undefined, retPaid: l.retPaid || undefined, line: l.line || undefined, exit: l.exit ? l.exit.id : undefined, cost: l.cost,
        oldTrack: l.oldTrack || undefined, awaitTrack: l.awaitTrack || undefined })),
      tracks: 1,                                    // drag-lift tracks must be graded (older saves' lifts are exempt)
      runs: Net.runs.map((r) => ({ a: r.a.id, b: r.b.id, points: r.points, bridges: bridgeSpans(r.dense).length ? saveBridges(r.dense) : undefined, gradeDeg: r.gradeDeg, width: r.width === RUN_WIDTH ? undefined : r.width, wear: +r.wear.toFixed(3), cover: +r.cover.toFixed(2) || undefined, skied: r.skied || undefined, natural: r.natural || undefined, cm: r.cm && [...r.cm].map(Math.round), make: r.make || undefined, diff: r.diff, maxG: r.maxG, piste: r.piste, planned: r.planned || undefined, cost: r.cost })),
      trees: Terrain.treeMask(),
      earthworks: this.earthworks,
    };
  },

  restore(d) {
    // replay terrain edits first so everything is rebuilt on the graded ground
    for (const op of d.earthworks || []) { Terrain.applyEarthwork(op, false); this.earthworks.push(op); }
    if (this.earthworks.length) { Terrain.refreshMesh(); Terrain.dirty = null; Net.refreshHeights(); }
    const byId = new Map();
    for (const b of d.bases) { const n = Net.nodes.find((x) => x.base && x.name === b.name); if (n) byId.set(b.id, n); }
    for (const n of d.nodes) byId.set(n.id, Net.addNode(n.x, n.z, n.food ? { food: { ...n.food } } : {}));
    const P = (n) => ({ x: n.x, z: n.z, node: n, keep: true });
    this.guards = (d.guards || []).filter((g) => GUARDS[g.type] && (!GUARDS[g.type].dam || (g.pts || []).length > 1)).map((g) => (g.cost || g.free ? g : { ...g, free: g.squares ? g.squares.length : 1 }));      // (older versions put up free ones themselves)
    Net.loading = true;
    for (const l of d.lifts) {
      const plan = Net.liftPlan(l.type, P(byId.get(l.a)), P(byId.get(l.b)), true, false, false);
      const gone = PYLON_ALIASES[plan.T.model] || {}, opt = l.opt && gone[l.opt.pylon] ? { ...l.opt, pylon: gone[l.opt.pylon] } : l.opt;
      if (l.towers) plan.customTowers = l.towers.map((t) => (gone[t.type] ? { ...t, type: gone[t.type] } : t));
      if (l.wedges) plan.wedges = l.wedges;
      plan.planned = !!l.planned;
      plan.joinWith = null; plan.line = l.line || null; plan.exit = byId.get(l.exit);
      plan.oldTrack = l.oldTrack || (!d.tracks && LIFT_TYPES[l.type].kind === 'surface');
      const built = Net.buildLift(plan, true, opt, l.name);
      if (l.awaitTrack) built.awaitTrack = true;
      if (Number.isFinite(l.cost)) built.cost = l.cost;           // older saves: priced as new
      if (l.retPaid > 0) built.retPaid = l.retPaid;
    }
    for (const n of d.nodes) for (const m of n.links || []) if (byId.get(m)) Net.linkNodes(byId.get(n.id), byId.get(m));
    const was = [];                                 // the colours the runs were saved with
    for (const [i, r] of d.runs.entries()) {
      const pts = r.points.map((p) => ({ ...p }));
      pts[0].node = byId.get(r.a); pts[pts.length - 1].node = byId.get(r.b);
      // built runs: the terrain is already graded, recompute on the real surface; graded plans: target profile
      const plan = Net.runPlan(pts, true, r.planned ? r.gradeDeg : null, r.bridges || null, r.width);
      plan.planned = !!r.planned;
      if (plan.dense) {
        if (r.gradeDeg) plan.gradeDeg = r.gradeDeg;
        if (r.piste) plan.piste = r.piste;
        const built = Net.buildRun(plan, true);
        if (Number.isFinite(r.cost)) built.cost = r.cost;
        Object.assign(built, { wear: clamp(+r.wear || 0, 0, 1), cover: clamp(+r.cover || 0, 0, 1), skied: +r.skied || 0, natural: !!r.natural, make: !!r.make }); if (r.cm && r.cm.length) built.cm = Float32Array.from(r.cm);
        if (r.diff != null && !r.planned) was.push([built, r.diff]);
        const [, all, left, sent, at] = (d.heaps || []).find((h) => h[0] === i) || [];
        if (left > 0 && at.length) built.heap = { all, left, sent: !!sent, at };      // (the groomers start from the yard again)
      }
    }
    this.rerated = [...new Set(was.filter(([r, diff]) => r.diff !== diff).map(([r]) => `${r.name} (${DIFF[r.diff].name.toLowerCase()})`))];
    for (const l of Net.lifts) if (l.line) Net.rebuildLift(l);   // stations need both sections to exist
    for (const l of Net.lifts) if (l.line && !Lifts.partnerBelow(l)) Net.syncLine(l);   // older saves: the bottom section sets the speed
    this.fitted = d.halls > 1 ? [] : Net.fitMidStations(Net.lifts.filter((l) => !d.halls || l.T.kind === 'tram')).map((l) => l.name);   // older saves: mid-stations had shorter halls
    Net.lifts.forEach((l, i) => { if (l.line && d.lifts[i].opt.open && !l.planned && !l.issues.length) l.opt.open = true; });   // it may have failed while its other section was missing
    this.untangled = Net.untangleStations();                       // older saves: pull overlapping stations apart
    Net.loading = false;
    // saves from the 20 m terrain: the finer ground shows bumps it smoothed over, so lift hand-placed pylons clear of them
    this.raised = (d.cell || 20) > Terrain.cell ? Net.clearFinerGround() : [];
    this.wheeled = d.wheelLoad ? [] : Net.addWheelsForLoad();         // older saves: enough wheels for the spans' load
    // the map was rebaked from a sharper terrain model since this save was made
    this.refit = (d.dem || 'terrarium') !== (this.map.dem || 'terrarium') && (d.cell || 20) <= Terrain.cell ? Net.refitTerrain() : null;
    Net.pruneNodes();
    for (const r of Net.runs) Net.seq.run = Math.max(Net.seq.run, r.piste + 1, r.id + 1);
    if (d.trees) Terrain.applyTreeMask(d.trees);
    this.thinExtra(d.trees && atob(d.trees).length < Math.ceil(Terrain.trees.total / 8));
    for (const l of Net.lifts) if (!l.planned) Net.clearSites(l);     // older saves: trees were left standing inside stations
    Object.assign(this, { money: d.money, day: d.day, time: d.time, rep: d.rep, debtDays: d.debtDays || 0 });
    this.weather = d.weather && WEATHER[d.weather.kind] ? { dir: 7, ...d.weather } : this.newWeather(null);                       // (it had no direction in older saves)
    this.nextWeather = d.nextWeather && WEATHER[d.nextWeather.kind] ? { dir: 7, ...d.nextWeather } : null;
    this.gotCats = !d.cats; if (d.cats) this.cats = d.cats.filter((c) => CATS[c.type]); else Groom.fleet();
    this.pack = d.pack != null ? +d.pack : 10; this.swept = new Map(d.swept || []);
    this.patrol = clamp(+d.patrol || 1, 1, 9);
    this.shoot = { auto: !!(d.shoot && d.shoot.auto), at: clamp(d.shoot && +d.shoot.at || 40, 30, 80) }; this.first = d.first || []; this.unshut = new Set(d.unshut);
    for (const i of d.hit || []) if (Net.lifts[i]) Net.lifts[i].hit = this.day;
    Wind.restore(d.drift); this.free = d.free || (d.shoot ? {} : Avalanche.gift()); this.gotGuards = d.shoot ? 0 : Object.values(this.free).reduce((a, n) => a + n, 0); Avalanche.today();
    Snow.restore(d.snow); this.gotSnow = !d.snow;
    if (d.stats) this.stats = Object.assign(this.stats, d.stats);
    if (!d.stats || d.stats.repStart == null) this.stats.repStart = this.rep;   // older saves
    this.prevStats = d.prev || null;
    // the guests who were on the mountain have gone home, as happy as they were (on average, per skill level)
    (d.guests || []).forEach(([n, happy, done, want], skill) => {
      for (let i = 0; i < n; i++) this.leave({ skill, happy: happy / n, done: done / n, want: want / n });
    });
    if (this.time >= DAY_END) this.nextDay();
  },

  nextDay() {
    this.nextWeather = this.nextWeather || this.newWeather(this.weather);
    Groom.release(); Snow.until(DAY_START + 86399); Groom.morning(Groom.tonight()); Snow.spread(Groom.tonight()); Snow.k = 0; Groom.dug = 0; Groom.work(SHIFT - (this.night ? this.time - DAY_END : 0)); for (const c of this.cats) c.late = false;
    this.day++; this.time = DAY_START; this.dayOver = this.night = false; this.arrivalAcc = this.later = 0;
    this.weather = this.nextWeather; this.nextWeather = null;
    for (const l of Net.lifts) l.windHold = false;
    for (const l of Net.lifts) { l.fill = 0; l.drain = null; }     // the carriers spent the night in the station
    this.prevStats = this.stats;
    this.newDayStats(); Avalanche.night(); Snow.check(); Snow.report();
  },

  avgHappy() {
    if (!this.skiers.length) return null;
    return this.skiers.reduce((a, s) => a + s.happy, 0) / this.skiers.length;
  },

  // ---------- rendering of moving things ----------
  // A point on a tramway's track rope s along path, and the rope's direction there (dx, dy, dz). Past
  // the ends, in the stations, the track runs on level (a docked group of cabins reaches past the node).
  trackAt(path, s, out) {
    const L = path.length, e = s < 0 ? s : s > L ? s - L : 0;
    path.at(s, out);
    if (e) {
      const h = Math.hypot(out.dx, out.dz) || 1;
      out.dx /= h; out.dz /= h; out.dy = 0;
      out.x += out.dx * e; out.z += out.dz * e;
    }
    return out;
  },
  // carrier orientation q (turned to face along the line) pitched so its length lies along direction p
  tiltAlong(q, p, out) {
    const v = this._tv.set(p.dx, p.dy, p.dz).applyQuaternion(this._qi.copy(q).invert());
    return out.copy(q).multiply(this._qp.setFromAxisAngle(this._ax, Math.abs(v.z) > 1e-6 ? -Math.atan(v.y / v.z) : 0));
  },
  _qs: new THREE.Quaternion(), _qr: new THREE.Quaternion(), _qe: new THREE.Quaternion(), _qw: new THREE.Quaternion(), _qf: new THREE.Quaternion(), _qt: new THREE.Quaternion(), _qi: new THREE.Quaternion(), _qp: new THREE.Quaternion(), _tv: new THREE.Vector3(), _ax: new THREE.Vector3(1, 0, 0),

  render() {
    const M = this._m, V = this._v, S = this._s, tint = this._tint || (this._tint = new THREE.Color()), turn = this._turn || (this._turn = new THREE.Euler(0, 0, 0, 'YXZ')), Q = this._q;
    Net.drawRuns();
    if (this._entries !== Net.version) {               // a new neighbour, or dug ground, can shorten the ramp up to a station
      this._entries = Net.version;
      for (const l of Net.lifts) { const was = JSON.stringify(l.ways); l._way = null; if (JSON.stringify([Lifts.way(l), Lifts.way(l, true)]) !== was) Net.rebuildLift(l); }
    }
    const cm = this.carMeshes, eye = Lifts.eye, drawn = [...Object.values(cm), ...Object.values(this.people)].flatMap((m) => (m.far ? [m, m.far] : [m]));
    for (const m of drawn) m.count = 0;
    // the plain version of a model where it is only a few pixels big
    const pick = (m, x, y, z, reach) => (m.far && eye && (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2 > reach * reach ? m.far : m);
    for (const n of Net.nodes) if (n.vis && n.vis.userData.post) n.vis.visible = !n.lifts.length;      // no signpost where a station stands
    // person s in a pose, feet (or seat) at (x, y, z), facing yaw, pitched along the slope and leaning into a turn
    const gdt = Math.max(0, this.time - (this._rt == null ? this.time : this._rt)); this._rt = this.time;   // game time since the last frame
    const gs = this.paused ? 0 : TIME_SCALE * this.speed, ease = gs ? 1 - Math.exp((-4 * gdt) / gs) : 0;       // (gdt / gs: real seconds)
    Groom.draw(gdt); Avalanche.draw(gdt); Snow.draw(gdt);
    const frame = this._frame = (this._frame || 0) + 1, far2 = (0.6 + 26 * gdt) ** 2;
    const put = (pose, s, x, y, z, yaw, sc = PEOPLE(), pitch = 0, lean = 0) => {
      // from one thing to the next (a piste's end to the queue, the queue to a chair) they move over instead of jumping
      const jump = s.fr === frame - 1 ? (s.px - x) ** 2 + (s.pz - z) ** 2 : 0;
      if (jump > far2 && jump < 22500) { const o = s.off || (s.off = { x: 0, y: 0, z: 0 }); o.x += s.px - x; o.y += s.py - y; o.z += s.pz - z; }
      s.fr = frame; s.px = x; s.py = y; s.pz = z;
      if (s.off) {
        const o = s.off, L = Math.hypot(o.x, o.y, o.z), k = L > 0 ? Math.max(0, 1 - (Math.max(5, 0.35 * L) * gdt) / L) : 0;
        if (k) { o.x *= k; o.y *= k; o.z *= k; x += o.x; y += o.y; z += o.z; if (pose === 'sit' && L * k > 1.5) pose = 'stand'; } else s.off = null;
      }
      const m = pick(this.people[pose], x, y, z, 160), i = m.count;
      if (i >= MAX_SKIERS) return;
      M.compose(V.set(x, y, z), Q.setFromEuler(turn.set(pitch, yaw, lean)), S.set(sc, sc, sc)); m.setMatrixAt(i, M);
      const w = s.look == null ? (s.look = Math.random()) : s.look;                    // each guest's own shade
      m.setColorAt(i, tint.copy(this.skillColors[s.skill]).multiplyScalar(0.62 + 0.38 * w)); m.count = i + 1;
    };
    const lookOf = (s) => (s.look == null ? (s.look = Math.random()) : s.look) * 6.283;
    for (const s of this.skiers) {
      if (s.state === 'ski') {
        const p = s.edge.path.at(s.d, TMP), h = Math.hypot(p.dx, p.dz) || 1;
        const swing = s.edge.width * 0.33, off = Math.sin(s.d / 28 + s.wig) * swing;
        const x = p.x - (p.dz / h) * off, z = p.z + (p.dx / h) * off;
        const w = Math.atan2((Math.cos(s.d / 28 + s.wig) * swing) / 28, 1);           // heading of the turn against the run's
        put('ski', s, x, p.deck ? Math.max(p.y, Terrain.height(x, z)) : Terrain.height(x, z), z, Math.atan2(p.dx, p.dz) - w, PEOPLE(), -Math.atan(p.dy / h) * Math.cos(w), Math.sin(s.d / 28 + s.wig) * 0.3);
      } else if (s.state === 'eat' && s.seated && s.place) {
        const p = s.place, k = s.seat;
        if (p.food) {
          const T = FOOD_TYPES[p.food.type], td = T.td, cols = Math.floor((T.w + 2) / 3), rows = Math.floor(td / 3) - 1;
          if (k % 3 === 0 || (k >> 2) % (cols * rows) >= cols * rows) continue;   // some sit inside
          const c = (k >> 2) % cols, r = Math.floor(((k >> 2) % (cols * rows)) / cols);
          const lx = -T.w / 2 - 1 + 1.5 + c * 3, lz = T.d / 2 - 0.5 + r * 3, ro = p.food.rot || 0;
          put('foot', s, p.x + lx * Math.cos(ro) + lz * Math.sin(ro), p.y + 1.5, p.z - lx * Math.sin(ro) + lz * Math.cos(ro), lookOf(s), PEOPLE());
        } else {
          if (k % 2) continue;                          // half sit inside the lodge
          const a = (k % 360) * Math.PI / 180, rr = 30 + (k % 13);
          put('foot', s, p.x + Math.cos(a) * rr * 0.9, Terrain.height(p.x + Math.cos(a) * rr * 0.9, p.z + Math.sin(a) * rr * 0.7), p.z + Math.sin(a) * rr * 0.7, lookOf(s), PEOPLE());
        }
      } else if (s.state === 'free') {
        const p = s.line.path.at(s.d, TMP), h = Math.hypot(p.dx, p.dz) || 1;
        const off = Math.sin(s.d / 12 + s.wig) * 7;                          // short, quick turns
        const x = p.x - (p.dz / h) * off, z = p.z + (p.dx / h) * off, w = Math.atan2(Math.cos(s.d / 12 + s.wig) * 7 / 12, 1);
        put('ski', s, x, Terrain.height(x, z), z, Math.atan2(p.dx, p.dz) - w, PEOPLE(), -Math.atan(p.dy / h) * Math.cos(w), Math.sin(s.d / 12 + s.wig) * 0.35);
      } else if (s.state === 'view') {
        put('foot', s, s.viewAt.x, s.viewAt.y != null ? s.viewAt.y : Terrain.height(s.viewAt.x, s.viewAt.z), s.viewAt.z, lookOf(s));
      } else if (s.state === 'walk') {
        const t = s.d / (s.walk.len || 1), x = s.walk.x + (s.walk.to.x - s.walk.x) * t, z = s.walk.z + (s.walk.to.z - s.walk.z) * t;
        put('foot', s, x, Terrain.height(x, z), z, Math.atan2(s.walk.to.x - s.walk.x, s.walk.to.z - s.walk.z));
      }
    }
    let col = null;
    const putCar = (model, x, y, z, q, sy = 1, size = 1) => {
      const im = pick(cm[model], x, y, z, 220), i = im.count;
      if (i >= im.instanceMatrix.count) return;
      M.compose(V.set(x, y, z), q, S.set(size, sy * size, size)); im.setColorAt(i, col); im.setMatrixAt(i, M); im.count = i + 1;
      const bub = cm[model + 'Bub']; if (bub) bub.setMatrixAt(bub.count++, M);
    };
    // swinging shows at real and slow speeds; faster, it would only flicker, so it fades out
    const swingK = this.paused ? this._swingK || 0 : clamp((14 - gs) / 8, 0, 1);
    this._swingK = swingK;
    for (const l of Net.lifts) {
      if (l.planned) continue;
      const T = l.T, L = l.upPath.length, { ux, uz, px, pz } = l.dir, v = Lifts.speed(l);
      col = Lifts.colorOf(l);
      const body = Lifts.carModel(l);
      if (T.kind === 'tram') {
        // cabin A on the uphill track, cabin B mirrored on the other one; they leave the valley in turn
        // (A on even trips, B on odd ones), so A's phase in its round trip is one or two trips' worth
        const tUp = L / v, half = Lifts.tripTime(l), period = 2 * half, k = l.trips || 0;
        const ph = ((l.clock - (l.next - half) + ((k + 1) % 2) * half) % period + period) % period;
        // each trip starts and brakes smoothly (TRAM_ACCEL), a little faster in between, in the same time
        const run = (t) => {
          const a = TRAM_ACCEL, disc = a * a * tUp * tUp - 4 * a * L;
          const A = disc >= 0 ? a : (4 * L) / (tUp * tUp), vp = disc >= 0 ? (a * tUp - Math.sqrt(disc)) / 2 : (A * tUp) / 2, ta = vp / A;
          t = clamp(t, 0, tUp);
          return t < ta ? 0.5 * A * t * t : t > tUp - ta ? L - 0.5 * A * (tUp - t) * (tUp - t) : 0.5 * A * ta * ta + vp * (t - ta);
        };
        const d = ph < tUp ? run(ph) : ph < tUp + T.dwell ? L : ph < 2 * tUp + T.dwell ? L - run(ph - tUp - T.dwell) : 0;
        // a group tramway's cabins run one behind the other; the group docks out on the level track in front
        // of each station, as any cabins do at a mid-station: its middle travels between the middles of the berths
        const n = Lifts.cabins(l), us = Lifts.scale(T), gap = (T.groupGap || 0) * us, J = [Lifts.tramBerth(T, Lifts.below(l)), Lifts.tramBerth(T, Lifts.above(l))];
        const w = Lifts.loadW(T, n) / n, hc = (T.group ? 1.05 : 2.6) * CS * us, cars = l._cars || (l._cars = []), loads = [[], []];
        let c = 0;
        [[l.upPath, l.quat], [l.downPath, l.quatDown]].slice(0, T.single ? 1 : 2).forEach(([path, q], side) => {   // side 0: the up track
          const mid = J[side] + (path.length - J[0] - J[1]) * (d / L);
          for (let k = 0; k < n; k++, c++) {
            const p = this.trackAt(path, mid + (k - (n - 1) / 2) * gap, cars[c] || (cars[c] = {}));
            p.path = path; p.d = mid + (k - (n - 1) / 2) * gap; p.q = q; p.side = side; p.s = (p.x - l.a.x) * ux + (p.z - l.a.z) * uz;   // along the line from the bottom
            loads[side].push({ s: p.s / us, w, half: hc / us });         // (the rope is worked in units)
          }
        });
        cars.length = c;
        if (l.riders) {
          // V riders, fixed on the track ropes, hold the haul rope up. The carriage rolls over each one, its
          // clamps lifting the rope off the rider's sheave, and the rope drops back into the V behind it.
          const out = l.riders.map((side) => side.map((r) => r.s));
          // the haul rope is pulled taut while the cabins travel, and goes slack in the station stops
          const moving = ph < tUp || (ph >= tUp + T.dwell && ph < 2 * tUp + T.dwell), now = performance.now();
          const dt = Math.min(0.5, (now - (l._pt || now)) / 1000) * (this.paused ? 0 : this.speed || 1);
          l._pt = now;
          l._pull = l._pull == null ? +moving : l._pull + (+moving - l._pull) * (1 - Math.exp(-dt * 1.5));
          l._haul = { riders: out, extra: 0.05 + (0.008 - 0.05) * l._pull };
        }
        Lifts.setTramLoads(l, loads);                    // the ropes sag under the cabins
        Lifts.turnWheels(l, d);                          // the haul rope moves with cabin A; sprung sheaves give
        // each cabin swings on its carriage's pivot, driven by its horizontal acceleration along its heading
        // (the up track's cabin faces uphill, the other one downhill): braking, starting, and the rope's
        // change of slope over the pylons
        const sw = l._sw || (l._sw = []), wS = Lifts.swingW(T), Lp = Math.max(1.5, T.hang || 3);
        cars.forEach((p, i) => {
          const st = sw[i] || (sw[i] = { th: 0, om: 0, h: null, vh: null }), h = p.side ? -p.s : p.s;
          if (!swingK || gdt <= 0 || gdt > 3) { st.h = h; st.vh = null; if (!swingK) { st.th = 0; st.om = 0; } }
          else {
            // two frames to know its speed before it can accelerate; a jump (the clock moved) starts afresh
            let vh = st.h == null ? null : (h - st.h) / gdt;
            if (vh != null && Math.abs(vh) > 2 * v + 2) vh = null;
            const acc = vh != null && st.vh != null ? (vh - st.vh) / gdt : 0;
            st.h = h; st.vh = vh;
            const n = Math.ceil(gdt / 0.05), dt = gdt / n;
            for (let k = 0; k < n; k++) {
              st.om += (-wS * wS * Math.sin(st.th) + (SWING_EXAG * acc / Lp) * Math.cos(st.th) - 2 * SWING_ZETA * wS * st.om) * dt;
              st.th = clamp(st.th + st.om * dt, -SWING_MAX, SWING_MAX);
            }
          }
          p.th = st.th * swingK;
        });
        sw.length = cars.length;
        for (const p of cars) {
          // on the sagging rope, the carriage lying along it (its ends on either side of the dip)
          const sag = (side, s) => Lifts.deflect(l, side, s / us) * us, sl = (sag(p.side, p.s + hc) - sag(p.side, p.s - hc)) / (2 * hc);
          const h = Math.hypot(p.dx, p.dz), along = Math.sign(p.dx * ux + p.dz * uz) || 1;
          p.y -= sag(p.side, p.s);
          p.dy -= along * h * sl;
          // its rollers ride on top of the saddles: lifted where a bend in the track would cut into it
          let up = 0;
          for (const u of [-1, -0.5, 0.5, 1]) {
            const q = this.trackAt(p.path, p.d + u * hc, TMP);
            up = Math.max(up, q.y - sag(p.side, (q.x - l.a.x) * ux + (q.z - l.a.z) * uz) - p.y - (p.dy / h) * u * hc);
          }
          p.y += up;
          const hung = p.th ? this._qs.copy(p.q).multiply(this._qp.setFromAxisAngle(this._ax, p.th)) : p.q;
          putCar(body, p.x, p.y, p.z, hung, 1, us);
          // a rotating car's round cabin turns once between the stations: its doors face the platform at both ends
          if (T.rotates) putCar('tramRCabin', p.x, p.y, p.z, this._qr.copy(hung).multiply(this._qp.setFromAxisAngle(UP, (d / L) * 2 * Math.PI)), 1, us);
          putCar(T.model + 'Car', p.x, p.y, p.z, this.tiltAlong(p.q, p, this._qt), 1, us);   // the carriage follows the rope's slope
        }
        if (l.riders) [[l.upPath, l.quat], [l.downPath, l.quatDown]].forEach(([path, q], side) => {
          for (const r of l.riders[side]) {                // at their fixed places, riding down with the sagging track ropes
            const p = this.trackAt(path, r.d, TMP);
            p.y -= Lifts.deflect(l, side, r.s) * Lifts.scale(T);
            putCar('tramRider', p.x, p.y, p.z, this.tiltAlong(q, p, this._qt), 1, Lifts.scale(T));
          }
        });
      } else if (T.kind === 'surface') {
        Lifts.turnWheels(l, l.dist); Lifts.moveBlocks(l);
        // spring box on the rope; going up its rod is pulled out down to the rider's hips, coming back
        // it is reeled in, with the T / platter just under the box
        const sp = v * Lifts.interval(l), Lr = l.ropeUp.length, end = T.model + 'End', rod = T.model === 'poma' ? 'pomaRod' : 'surfRod', k = Lifts.scale(T), cs = CS * k, pole = T.model === 'poma' ? 0 : (T.twin ? TWIN_POLE : TBAR_POLE) * k, box = (T.model === 'poma' ? POMA_POLE : T.twin ? TWIN_BOX : 1) * cs;   // where the rod comes out of the spring box
        // with swapped cables the hangers are turned about, their arms being on the other side of the rope
        const flip = l.profileP.swap, over = (q) => (flip ? this._qf.copy(q).multiply(ABOUT) : q);
        const round = (p, q) => over(l.T.bends && l.line ? this._qw.setFromAxisAngle(UP, Math.atan2(p.dx, p.dz)) : q);      // it turns with the rope round a bend
        // a two-rope T-bar's clamp turns with its ropes, on the hinge its bar hangs plumb from
        const clamps = (p, q) => { if (T.twin) putCar('tbar2Clamp', p.x, p.y - TWIN * k, p.z, this._qp.copy(q).multiply(this._qr.setFromAxisAngle(ALONG, p.roll)), 1, k); };
        const hang = (p, q, lenY) => {
          putCar(body, p.x, p.y, p.z, q, 1, k); clamps(p, q);
          const top = p.y - box, len = Math.max(pole || 0.4 * k, top - lenY);
          if (pole) putCar('surfRodO', p.x, top - len + pole, p.z, q, pole / cs, k);
          if (len - pole > 0.01) putCar(rod, p.x, top, p.z, q, (len - pole) / cs, k);
          putCar(end, p.x, top - len, p.z, T.model === 'poma' ? this._qp.copy(q).multiply(LYING) : q, 1, k);      // the platter sits on a bent end
        };
        // it pulls: the rider at d along the rope trails behind the clamp, the pole slanting down from it
        // to the platter or T behind them (upright only where the rope starts and ends). A Poma's pole is one piece with
        // its arm; a T-bar's arm and spring box hang plumb, clear of the wheels behind them, and only the cord slants (from hung m under the rope)
        const next = roundBend(l), beyond = next && next.ropeUp, bent = atCurve(l), hung = T.model === 'tbar' ? box : 0;              // (round a curve pylon the rope goes on in the next section)
        const pull = (rope, d) => {
          const p = rope.at(d, TMP), h = Math.hypot(p.dx, p.dz) || 1, back = 0.31 * cs, qe = this._qe.copy(round(p, l.quat));
          const x = p.x - (p.dx / h) * back, z = p.z - (p.dz / h) * back, y = Terrain.height(p.x, p.z) + 0.75 * cs;
          const ahead = d + Math.max(0, Math.min(0.8 * (p.y - y - hung), bent ? Infinity : d * 0.6, beyond ? Infinity : rope.length - d)), g = ahead > rope.length && beyond ? beyond.at(ahead - rope.length, TMP) : rope.at(ahead, TMP);
          const q0 = round(g, l.quat), out = box - hung, v = this._tv.set(x - g.x, y - g.y + hung, z - g.z), len = Math.max(out + (pole || 0.4 * k), v.length()); v.normalize();
          const tx = g.x + v.x * out, ty = g.y - hung + v.y * out, tz = g.z + v.z * out, c = len - out - pole, px = tx + v.x * c, py = ty + v.y * c, pz = tz + v.z * c;      // c: the cable a T-bar has out of its box; (px, py, pz): where its pole starts
          const q = this._qt.copy(q0).multiply(this._qp.setFromUnitVectors(DOWN, v.applyQuaternion(this._qi.copy(q0).invert())));
          putCar(body, g.x, g.y, g.z, hung ? q0 : q, 1, k); clamps(g, q0);
          if (c > 0.01) putCar(rod, tx, ty, tz, q, c / cs, k);
          if (pole) putCar('surfRodO', px, py, pz, q, pole / cs, k);
          putCar(end, x, y, z, qe, 1, k);
        };
        if (T.model === 'poma') {                    // only the platters in use are on the rope, the others hang in the magazine
          const spare = 14;                              // a few always hang there, to swap for broken ones
          for (let k = 0, n = Math.min(l.mag == null ? Infinity : spare + l.mag, l.stock.length); k < n; k++) hang(l.stock[k], l.quat, l.stock[k].low);
          const us = Lifts.scale(T), low = (p) => Math.max(p.y - POMA_PERCH * us, Terrain.height(p.x, p.z) + us);      // reeled in, clear of the snow
          const k = Lr / (L || 1);
          if (Lifts.fixedPlatters(l)) { for (let d = (l.dist % sp); d < (L || 1); d += sp) for (let j = 0; j < T.seats; j++) pull(j && l.ropeUp2 ? l.ropeUp2 : l.ropeUp, d * k); }
          else for (const c of l.carriers) c.riders.forEach((s, j) => {
            const rope = j && l.ropeUp2 ? l.ropeUp2 : l.ropeUp;
            if (s) pull(rope, c.d * k); else { const p = rope.at(c.d * k, TMP); hang(p, round(p, l.quat), low(p)); }        // (its rider got off halfway)
          });
          for (const r of Lifts.pomaReturning(l)) {
            const second = r.line && l.downPath2, down = second ? l.downPath2 : l.downPath, up = second ? l.ropeUp2 : l.ropeUp, over = r.d - down.length;
            if (r.d >= 0 && over <= 0) { const p = down.at(r.d, TMP); hang(p, round(p, l.quatDown), low(p)); continue; }
            // round a bullwheel, 2 m past the rope's end: from one rope (A) to the other (B)
            const top = r.d < 0, e = top ? 1 : -1, t = top ? r.d + (4 + Math.PI * (T.dual ? T.ropes[1] / 2 : T.gauge)) * us : over;
            const A = (top ? up : down).at(top ? up.length : down.length, this._pa || (this._pa = {})), B = (top ? down : up).at(0, this._pb || (this._pb = {}));
            const rx = (A.x - B.x) / 2, rz = (A.z - B.z) / 2, R = Math.hypot(rx, rz) || 1, th = clamp((t - 2 * us) / R, 0, Math.PI);
            const tilt = (top && l.topTilt) || 0;                                       // (the top wheel lies in its ropes' plane)
            const past = Math.max(0, t - 2 * us - Math.PI * R), s = Math.min(t, 2 * us) - past + (R * Math.sin(th)) / Math.hypot(1, tilt), c = Math.cos(th), sn = Math.sin(th);
            const w = c + (l.stock.length && !top ? (0.36 * past * past) / (R * us) : 0);              // (off the rope, onto the magazine's rail)
            const g = { x: (A.x + B.x) / 2 + rx * w + e * ux * s, y: A.y + (B.y - A.y) * (th / Math.PI) + tilt * s, z: (A.z + B.z) / 2 + rz * w + e * uz * s };
            hang(g, this._qs.setFromAxisAngle(UP, Math.atan2(e * ux * c - (rx / R) * sn, e * uz * c - (rz / R) * sn)), low(g));
          }
        } else {                                       // T-bars: up with the riders, round the bullwheels and back down on the rope
          const W = Lifts.ways(l);
          // only a bar with somebody on it is pulled down to them; an empty one hangs as it does on the way down
          const ph = Lifts.phase(l, false), taken = new Set(l.carriers.filter((c) => c.riders.some(Boolean)).map((c) => Math.round((c.d - ph) / sp)));
          for (let k = 0, d = ph; d < L; d += sp, k++) {
            if (taken.has(k)) pull(l.ropeUp, (d * Lr) / L);
            else { const p = l.ropeUp.at((d * Lr) / L, TMP); hang(p, round(p, l.quat), p.y - box); }
          }
          for (let d = Lifts.phase(l, true) * W.k; d < l.downPath.length; d += sp * W.k) { const p = l.downPath.at(d, TMP); hang(p, round(p, l.quatDown), p.y - box); }
          for (const w of W.list) Lifts.inside(w, (s) => { const p = Lifts.wayAt(w, s, TMP); hang(p, over(this._qw.setFromAxisAngle(UP, p.yaw)), p.y - box); });
        }
      } else if (T.model) {
        const sp = v * Lifts.interval(l), W = Lifts.ways(l), down0 = Lifts.loop(l).down, us = Lifts.scale(T);
        const sOf = (p) => (p.x - l.a.x) * ux + (p.z - l.a.z) * uz;
        // the carriers on each track between the stations, by their distance along it
        const each = (down, cb) => {
          const [from, to] = down ? W.down : W.up, k = down ? W.k : 1;
          let d = Lifts.phase(l, down); d += Math.ceil(Math.max(0, from / k - d) / sp) * sp;
          for (; d * k < to; d += sp) if (Lifts.onLoop(l, (down ? down0 : 0) + d)) cb(d * k);
        };
        if (l.bogies) {                                  // the sheave bogies tip under the grips passing over them
          const g0 = l._g0 || (l._g0 = []), g1 = l._g1 || (l._g1 = []);
          g0.length = 0; g1.length = 0;
          each(false, (d) => g0.push(sOf(l.upPath.at(d, TMP)) / us)); each(true, (d) => g1.push(sOf(l.downPath.at(d, TMP)) / us));
          Lifts.rockTrains(l, [g0, g1]);
        }
        Lifts.turnWheels(l, l.dist);
        // each carrier swings from its grip (a funitel's cabin from its carriage's joint, the carriage
        // itself lying along the ropes)
        const car = (p, y, q, th) => {
          putCar(body, p.x, y, p.z, th ? this._qs.copy(q).multiply(this._qp.setFromAxisAngle(this._ax, th)) : q, 1, us);
          if (T.big) putCar(T.model + 'Car', p.x, y, p.z, this.tiltAlong(q, p, this._qt), 1, us);
        };
        for (const side of [0, 1]) each(side === 1, (d) => { const p = (side ? l.downPath : l.upPath).at(d, TMP); car(p, p.y + Lifts.ropeDip(l, side, sOf(p) / us) * us, side ? l.quatDown : l.quat, swingK ? swingK * Lifts.swingAt(l, side, d, v) : 0); });
        for (const w of W.list) {                        // and those crawling through the stations; the rails there stop their swinging
          const th0 = swingK && w.zf == null ? swingK * Lifts.swingAt(l, w.top ? 0 : 1, w.top ? l.upPath.length : l.downPath.length, v) : 0;
          Lifts.inside(w, (s) => { const p = Lifts.wayAt(w, s, TMP); car(p, p.y, this._qw.setFromAxisAngle(UP, p.yaw), s < 6 * us ? th0 * (1 - s / (6 * us)) : 0); });
        }
      }
      const visible = !T.enclosed;
      const face0 = Math.atan2(ux, uz), face = face0;
      if (visible) for (const c of l.carriers) {
        const n = c.riders.length, W = Lifts.ways(l), out = c.d >= W.up[1], sec = out ? l : c.d < W.up[0] ? W.below : null;
        const w = sec && T.kind === 'aerial' ? (sec === l && !W.above ? W.top : Lifts.ways(sec).list.find((x) => x.up)) : c.d < 0 ? W.bot : null;
        let p, face = face0, cx = px, cz = pz, sway = 1;
        if (w) {                                         // on a chair in a station
          const pc = Lifts.pace(w), t = out ? (c.d - W.up[1]) / v : pc.T - (W.up[0] - c.d) / v;
          const m = t < pc.H ? Lifts.crawl(pc, t) : w.S - Lifts.crawl(pc, pc.T - t);
          sway = out && w.zf == null ? Math.max(0, 1 - m / (6 * Lifts.scale(T))) : 0;
          p = Lifts.wayAt(w, m, TMP); face = p.yaw; cx = -Math.cos(face); cz = Math.sin(face);
        } else p = l.upPath.at(c.d, TMP);
        if (T.bends && l.line) { face = Math.atan2(p.dx, p.dz); cx = -Math.cos(face); cz = Math.sin(face); }              // they turn with the track round a bend
        const th = T.kind === 'aerial' && swingK && sway ? sway * swingK * Lifts.swingAt(l, 0, Math.min(c.d, L), v) : 0, us = Lifts.scale(T), dip = T.kind === 'aerial' ? Lifts.ropeDip(l, 0, ((p.x - l.a.x) * ux + (p.z - l.a.z) * uz) / us) * us : 0;
        c.riders.forEach((s, k) => {
          if (!s) return;
          if (T.kind === 'aerial') {
            const o = (k - (n - 1) / 2) * 0.62 * CS * us, sw = th ? -2.75 * CS * us * Math.sin(th) : 0;     // swinging with the chair
            put('sit', s, p.x + cx * o + ux * sw, p.y + dip - 3.12 * CS * us * Math.cos(th), p.z + cz * o + uz * sw, face, CS * us * 0.95);   // to the chair's scale
          } else {                                                    // same size as chair riders, on the snow
            const cs = CS * Lifts.scale(T), o = T.dual ? (k ? -1 : 1) * Lifts.gauge(T) : n > 1 ? (k ? 0.43 * cs : -0.43 * cs) : 0;   // dual Poma: one on each line
            const x = p.x + cx * o, z = p.z + cz * o;
            put('stand', s, x, T.dual ? Terrain.height(x, z) : p.y, z, face, cs, -Math.atan(p.dy / (Math.hypot(p.dx, p.dz) || 1)));   // to the T-bar's / platter's scale
          }
        });
      }
      for (const [list, down] of [[l.queue, false], [l.downQueue || [], true]]) {      // waiting to get on, or at the top to ride down
        if (!list.length) continue;
        const q = this.queueLayout(l, down), { row, col } = Lifts.queueSize(l.T), shuffle = (from, to, max) => to + clamp(from - to, -max, max) - clamp((from - to) * ease, -3 * gdt, 3 * gdt);
        for (let k = 0, r = 0, w; k < list.length && r < 90; k += w, r++) {
          w = Lifts.abreast(q.e, r);
          const d = q.e.d0 + r * row, loose = r < q.e.rows ? 0.2 : 1, some = list.slice(k, k + w);      // in files at the gates, a loose crowd behind
          for (const s of some) if (s.inq !== q.P) { s.inq = q.P; s.qd = d + 6; s.qs = ((lookOf(s) * 9.7) % 1 - 0.5) * w * col; }
          some.sort((a, b) => a.qs - b.qs);                         // they shuffle up as it moves, without changing places in the row
          some.forEach((s, i) => {
            const u = lookOf(s); s.qd = shuffle(s.qd, d, 1.5 * row); s.qs = shuffle(s.qs, (i - (some.length - 1) / 2) * col, 99);
            const p = this.queueSpot(q, s.qd, s.qs + ((u * 5.1) % 1 - 0.5) * 0.8 * loose * Lifts.scale(T), QP, ((u * 2.3) % 1 - 0.5) * loose * Lifts.scale(T));
            put(T.enclosed && r < q.e.rows ? 'foot' : 'stand', s, p.x, p.y, p.z, p.yaw + (u - 3.14) * 0.12 * loose);        // skis off before the stairs to a cabin
          });
        }
      }
    }
    Lifts.liftPins([this.carMeshes.tbarB, this.carMeshes.tbarOB]);      // (now that the hangers are where they are)
    for (const m of drawn) if (m.count) for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a) { a.updateRange.count = m.count * n; a.needsUpdate = true; }
  },
};

// ---------- persistence (browser localStorage, one save per resort) ----------
const Save = {
  key: (k) => 'skiresort.save.' + k,
  get(name) { try { return JSON.parse(localStorage.getItem(name)); } catch { return null; } },
  set(name, v) { try { localStorage.setItem(name, JSON.stringify(v)); } catch { return false; } return true; },     // false: storage full or blocked
  // names from a save end up in the page's HTML: without '<' they can't add anything to it
  safe(v) { return JSON.parse(JSON.stringify(v).replace(/</g, '‹')); },
  read(k) { return this.safe(this.get(this.key(k))); },
  // sync bookkeeping per resort: rev counts local writes, pushed = rev the cloud has, syncedAt = the cloud version that ours goes on from
  // or may replace. If the cloud has another one by then, the player is asked: nothing is ever overwritten unseen
  meta(k) { return Object.assign({ rev: 0, pushed: 0, syncedAt: null, savedAt: null }, this.get('skiresort.meta.' + k)); },
  setMeta(k, m) { this.set('skiresort.meta.' + k, m); },
  changed(k) { const m = this.meta(k); m.rev++; m.savedAt = Date.now(); this.setMeta(k, m); return m; },
  lastWrite: null, failed: false, left: false,      // left: the page is about to load a newer save, the old one must not be written over it
  write(final) {
    if (!Game.map || Game.over || this.left) return;
    const k = Game.map.key;
    let same = false, failed = false;
    try {
      const text = JSON.stringify(Game.serialize());
      same = localStorage.getItem(this.key(k)) === text;
      if (!same) localStorage.setItem(this.key(k), text);
    } catch { failed = true; }
    if (failed && !this.failed) UI.toast('Your progress could not be saved: this browser\'s storage is full or blocked. Press 💾 Save file to keep it.');
    this.failed = failed;
    if (!failed) {
      if (!same) this.changed(k);          // a paused or hidden game isn't played: uploading it would collide with another device
      this.lastWrite = Date.now();
      Cloud.queue(k, final);
    }
    if (Cloud.onState) Cloud.onState();
  },
  clear(k, seen = this.meta(k).syncedAt) {      // seen: the cloud version the player gives up with it
    try { localStorage.removeItem(this.key(k)); } catch { /* ignore */ }
    const m = this.meta(k); m.rev = m.pushed = 0; m.syncedAt = seen; this.setMeta(k, m);
    Cloud.remove(k);
  },
  best(k) { return this.get('skiresort.best.' + k); },
  record(k, days) { const b = this.best(k); if (!b || days > b.days) this.set('skiresort.best.' + k, { days }); },

  // ---- moving a save between computers: a small JSON file ----
  exportFile() {
    if (!Game.map || Game.over) return null;
    const data = { format: 'ski-resort-save', version: 1, resort: Game.map.key, resortName: Game.map.name,
                   savedAt: new Date().toISOString(), best: this.best(Game.map.key), save: Game.serialize() };
    const name = `ski-resort-${Game.map.key}-day${Game.day}.json`;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  },
  // check a loaded file; returns the parsed data or an error message
  parseFile(text) {
    let d;
    try { d = this.safe(JSON.parse(text)); } catch { return { error: 'That file is not a ski resort save (it is not valid JSON).' }; }
    if (!d || d.format !== 'ski-resort-save' || !d.save || !d.resort) return { error: 'That file is not a ski resort save.' };
    if (!window.SKI_MAPS[d.resort]) return { error: `This save is for a resort this version doesn't have (${d.resort}).` };
    if (!this.fits(d.save, window.SKI_MAPS[d.resort])) return { error: 'This save is damaged or from a newer version of the game, so it was not loaded.' };
    return { data: d };
  },
  // can this save be rebuilt on this map? Known lift and food types, and every lift and run between places that exist
  fits(s, map) {
    if (![s.day, s.money, s.time, s.rep].every(Number.isFinite) || ![s.nodes, s.bases, s.lifts, s.runs].every(Array.isArray)) return false;
    const names = new Set(map.places.filter((p) => p.kind === 'base' || p.kind === 'village').map((p) => p.name));
    const ids = new Set([...s.nodes, ...s.bases.filter((b) => b && names.has(b.name))].map((n) => n && n.id));
    const ends = (e) => e && ids.has(e.a) && ids.has(e.b);
    return s.nodes.every((n) => n && Number.isFinite(n.x) && Number.isFinite(n.z) && (!n.food || Object.hasOwn(FOOD_TYPES, n.food.type))) &&
      s.lifts.every((l) => ends(l) && (l.exit == null || ids.has(l.exit)) && Object.hasOwn(LIFT_TYPES, LIFT_ALIASES[l.type] || l.type)) &&
      s.runs.every((r) => ends(r) && Array.isArray(r.points) && r.points.length > 1 &&
        (r.width == null || (r.width >= RUN_WIDTHS[0] && r.width <= RUN_WIDTHS[1])) &&
        (r.bridges == null || (Array.isArray(r.bridges) && r.bridges.every((b) => Array.isArray(b) && b.length === 2 && b.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z))))));
  },
  importData(d) {
    if (!this.set(this.key(d.resort), d.save)) return;      // the game's next save reports it
    if (d.best) this.record(d.resort, d.best.days);
    this.changed(d.resort);
    Cloud.queue(d.resort, true);
  },
};

// ---------- cloud saves: progress stored on the save server (server.js) under a player ID ----------
const PLAYER_ID_RE = /^[0-9A-HJKMNP-TV-Z]{10}$/;
const Cloud = {
  ALPHA: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',      // Crockford base32: no I, L, O, U
  get gap() { return /^http:\/\/(localhost|127\.)/.test(this.server()) ? 15000 : 60000; },      // between uploads; longer over a network, a phone may be paying for it (leaving the game uploads at once)
  state: 'off',            // off (no server) · checking · ok · saving · offline · conflict
  lastSync: null, onState: null, onConflict: null, playing: null,
  timers: {}, lastPush: {}, blocked: {}, inflight: {},

  none: /\.github\.io$/.test(location.hostname || ''),      // the app's web address only hands out files: saves stay on the device until it's linked to a server
  server() {
    let s = null;
    try { s = localStorage.getItem('skiresort.server'); } catch { /* ignore */ }
    if (s) return s.replace(/\/+$/, '');
    if (this.none) return null;
    if (/^https?:$/.test(location.protocol)) return location.origin;      // the game was opened from server.js
    return this.found;                                                    // opened as a file: a server found on this computer
  },
  found: null, count: 0, DETECT_PORTS: [8642, 8643, 8644],
  // opened as index.html: look for server.js running on this computer
  async detect() {
    if (this.server() || this.none) return;
    for (const port of this.DETECT_PORTS) {
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1200);
        const r = await fetch(`http://localhost:${port}/api/ping`, { signal: ctl.signal, cache: 'no-store' });
        clearTimeout(t);
        if (r.ok && (await r.json()).ok) { this.found = `http://localhost:${port}`; return; }
      } catch { /* not there */ }
    }
  },
  setServer(url) {
    try { if (url) localStorage.setItem('skiresort.server', url); else localStorage.removeItem('skiresort.server'); } catch { /* ignore */ }
  },
  normalizeServer(text) {
    let t = String(text || '').trim();
    if (!t) return null;
    if (!/^https?:\/\//i.test(t)) t = 'http://' + t;
    try { const u = new URL(t); return u.origin; } catch { return null; }
  },

  // ---- player ID ----
  id() {
    let v = null;
    try { v = localStorage.getItem('skiresort.player'); } catch { /* ignore */ }
    if (!PLAYER_ID_RE.test(v || '')) {
      const r = new Uint8Array(10); crypto.getRandomValues(r);
      v = Array.from(r, (b) => this.ALPHA[b & 31]).join('');
      try { localStorage.setItem('skiresort.player', v); } catch { /* ignore */ }
    }
    return v;
  },
  setId(v) { try { localStorage.setItem('skiresort.player', v); } catch { /* ignore */ } },
  pretty(id) { return id.slice(0, 5) + '-' + id.slice(5); },
  // accept what people type: spaces, dashes, lower case, O for 0, I/L for 1
  parseId(text) {
    const v = String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    return PLAYER_ID_RE.test(v) ? v : null;
  },

  set(state) { this.state = state; if (this.onState) this.onState(); },
  url(id, resort) { return `${this.server()}/api/players/${id}` + (resort ? '/' + resort : ''); },

  // GET a player's saves: the doc, null (no such player), or throws when the server can't be reached
  async fetchPlayer(id) {
    const r = await fetch(this.url(id), { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('server error ' + r.status);
    return Save.safe(await r.json());
  },

  // take the cloud copy of one resort into this browser
  take(k, c) {
    if (!Save.set(Save.key(k), c.save)) return;      // not stored: don't call it synced
    if (c.best) Save.record(k, c.best.days);
    const m = Save.meta(k); m.pushed = m.rev; m.syncedAt = c.updatedAt; m.savedAt = c.savedAt;
    Save.setMeta(k, m); delete this.blocked[k];
  },

  // the game comes to the front again: this resort's entry if another device saved it since we last agreed
  async newer(k) {
    const agreed = async () => { if (this.inflight[k]) await this.inflight[k].p; return Save.meta(k).syncedAt; };      // (after an upload of our own under way)
    const have = await agreed();
    if (!this.server()) return null;
    try {
      const r = await fetch(this.url(this.id(), k) + '?have=' + have, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      const c = r.ok && Save.safe(await r.json());
      return c && c.save && await agreed() === have ? c : null;
    } catch { return null; }
  },

  // menu: bring this browser and the cloud up to date. Returns { conflicts: { resort: cloudEntry } }, or null when it no longer matters
  async sync() {
    const out = { conflicts: {} }, run = this.run = (this.run || 0) + 1;
    if (!this.server()) { this.set('checking'); await this.detect(); }
    if (!this.server()) { this.set('off'); return out; }
    this.set('checking');
    let doc;
    try {
      doc = await this.fetchPlayer(this.id());
      if (!doc) await fetch(this.url(this.id()), { method: 'POST' });     // register the ID right away
    } catch { if (run !== this.run) return null; this.set('offline'); return out; }
    if (this.playing || run !== this.run) return null;            // a game was started or another ID chosen meanwhile: don't swap saves under it
    const resorts = (doc && doc.resorts) || {};
    for (const k of Object.keys(window.SKI_MAPS)) {
      const c = resorts[k], m = Save.meta(k), local = Save.read(k), dirty = !!local && m.rev !== m.pushed;
      if (c && c.updatedAt !== m.syncedAt) {
        if (!dirty || JSON.stringify(c.save) === JSON.stringify(local)) this.take(k, c);           // saved on another device, nothing new here: use it
        else out.conflicts[k] = c;             // both changed since they last agreed: the player chooses
      } else if (local && (dirty || !c)) {
        if (!c) {                              // the cloud doesn't have it (an older save, or removed there): upload it
          const m2 = Save.changed(k); m2.syncedAt = null; Save.setMeta(k, m2);
        }
        this.queue(k, true);                   // progress made here (maybe offline) that the cloud lacks
      }
    }
    this.count = Object.keys(window.SKI_MAPS).filter((k) => resorts[k] || Save.read(k)).length;
    this.lastSync = Date.now();
    this.set(Object.keys(out.conflicts).length ? 'conflict' : 'ok');
    return out;
  },

  // player picked one side of a conflict
  keepLocal(k, seen) { const m = Save.meta(k); m.syncedAt = seen; Save.setMeta(k, m); delete this.blocked[k]; this.queue(k, true); },

  queue(k, now) {
    if (!this.server() || this.blocked[k]) return;
    if (now) { clearTimeout(this.timers[k]); this.timers[k] = null; this.push(k, true); return; }
    if (this.timers[k]) return;
    const wait = Math.max(0, this.gap - (Date.now() - (this.lastPush[k] || 0)));
    this.timers[k] = setTimeout(() => { this.timers[k] = null; this.push(k); }, wait);
  },

  async push(k, keepalive) {
    if (!this.server() || this.blocked[k]) return;
    if (this.inflight[k]) { this.inflight[k].again = true; return; }
    const m = Save.meta(k), save = Save.read(k);
    if (!save || m.rev === m.pushed) return;
    const rev = m.rev;
    const body = JSON.stringify({ base: m.syncedAt, save, best: Save.best(k), savedAt: m.savedAt }), url = this.url(this.id(), k);
    let done; const job = this.inflight[k] = { again: false, p: new Promise((r) => { done = r; }) };
    this.lastPush[k] = Date.now();
    if (this.state !== 'conflict') this.set('saving');
    try {
      // POST with a text body is a "simple" request: no preflight, and keepalive lets it finish while the tab closes
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body,
        keepalive: !!keepalive && body.length < 60000 });
      if (url !== this.url(this.id(), k)) return;      // linked to another ID or server meanwhile: this answer says nothing about that one
      if (r.status === 409) {
        this.blocked[k] = true; this.set('conflict');
        if (this.onConflict) this.onConflict(k);
        return;
      }
      if (!r.ok) throw new Error('server error ' + r.status);
      const j = await r.json();
      const m2 = Save.meta(k);
      m2.syncedAt = j.updatedAt; m2.pushed = rev;
      Save.setMeta(k, m2);
      this.lastSync = Date.now();
      this.set('ok');
    } catch {
      this.set('offline');
    } finally {
      this.inflight[k] = null; done();
      if (job.again) this.queue(k);
    }
  },

  // push now and wait for it (at most `ms`), e.g. before leaving the page
  async flush(k, ms = 4000) {
    clearTimeout(this.timers[k]); this.timers[k] = null;
    const go = async () => { if (this.inflight[k]) await this.inflight[k].p; await this.push(k); };
    await Promise.race([go(), new Promise((r) => setTimeout(r, ms))]);
  },

  // a new game replaces the old one: drop the cloud copy right away (the next save would overwrite it anyway)
  async remove(k) {
    if (!this.server()) return;
    clearTimeout(this.timers[k]); this.timers[k] = null; delete this.blocked[k];
    const seen = Save.meta(k).syncedAt;
    try {
      const r = await fetch(this.url(this.id(), k) + '?base=' + (seen || ''), { method: 'DELETE' }), m = Save.meta(k);
      if (r.ok && m.syncedAt === seen) { m.syncedAt = null; Save.setMeta(k, m); }
    } catch { /* offline: the next save replaces it */ }
  },

  // use this player ID (and server) here from now on. Nothing is replaced: sync() uploads what only this device has, loads what only the
  // server has, and what was played in both places is a conflict, for the player to pick
  link(id, server) {
    if (server) this.setServer(server);
    this.setId(id);
    this.blocked = {};
    for (const k of Object.keys(window.SKI_MAPS)) Save.setMeta(k, { rev: Save.read(k) ? 1 : 0, pushed: 0, syncedAt: null, savedAt: Save.meta(k).savedAt });
  },
};
