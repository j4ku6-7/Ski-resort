'use strict';
const $ = (s) => document.querySelector(s);

// the hints speak of a mouse and keys; this is how they read on a touch screen
const fingerWords = (s) => s
  .replace(/ · Esc to (cancel|finish)| — click to build| · click to grade it| Right-click removes a point\.|(, )?<span class="dim">\[ \][^<]*<\/span>/g, '')
  .replace(/drag pylons to move them · .*/, 'drag pylons to move them')
  .replace(/\bClick to (lay|move|build)\b/g, (_, w) => w[0].toUpperCase() + w.slice(1))
  .replace(/\b(Click|click|Point at|point at|[Pp]oint(?= near| where))\b/g, (w) => (w[0] < 'a' ? 'Tap' : 'tap'));
const when = (t) => (t ? ', ' + new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const UI = {
  // ask before doing something that can't be undone: Enter or the red button confirms, Esc cancels
  ask(title, body, ok, then) {
    const box = $('#confirm');
    $('#confirm-title').textContent = title;
    $('#confirm-body').innerHTML = body;
    $('#confirm-ok').textContent = ok;
    box.hidden = false;
    const done = (yes) => {
      box.hidden = true; removeEventListener('keydown', key, true);
      $('#confirm-ok').onclick = $('#confirm-cancel').onclick = box.onclick = null;
      if (yes) then();
    };
    const key = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); done(e.key === 'Enter'); }
      else e.stopImmediatePropagation();                // no tool shortcuts behind the dialog
    };
    addEventListener('keydown', key, true);
    $('#confirm-ok').onclick = () => done(true);
    $('#confirm-cancel').onclick = () => done(false);
    box.onclick = (e) => { if (e.target === box) done(false); };
    $('#confirm-ok').focus();
  },
  get asking() { return !$('#confirm').hidden; },
  toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 4800);
  },
  daySummary(st) {
    const avg = st.left ? st.happySum / st.left : 0;
    $('#summary-body').innerHTML = `
      <div class="row"><span>Visitors</span><b>${fmt(st.visitors)}</b></div>
      <div class="row"><span>Ticket sales</span><b class="pos">${money(st.revenue)}</b></div>
      <div class="row"><span>Food and drink (${fmt(st.meals || 0)} served)</span><b class="pos">${money(st.food || 0)}</b></div>
      <div class="row"><span>Refunds (nothing to ski)</span><b>${fmt(st.refunds || 0)}</b></div>
      <div class="row"><span>Operating costs</span><b class="neg">${money(-st.ops)}</b></div>
      <div class="row"><span>Construction</span><b class="neg">${money(-st.built)}</b></div>${st.slides ? `
      <div class="row"><span>Avalanches: repairs${st.buried ? ', rescue' : ''}</span><b class="neg">${money(-st.slides)}</b></div>` : ''}${st.buried ? `
      <div class="row"><span>Buried by avalanches</span><b class="neg">${fmt(st.buried)}</b></div>` : ''}
      <div class="row"><span>Average happiness</span><b>${Math.round(avg)}%</b></div>
      <div class="row"><span>Unhappy guests</span><b>${fmt(st.angry)}</b></div>
      <div class="row"><span>Rode a lift down</span><b>${fmt(st.downs || 0)}</b></div>
      <div class="row"><span>Went hungry</span><b>${fmt(st.hungry || 0)}</b></div>
      <div class="row"><span>Freeride descents</span><b>${fmt(st.freeride || 0)}</b></div>
      <div class="row"><span>Stranded at dead ends</span><b>${fmt(st.stranded)}</b></div>
      <div class="row"><span>Reputation</span><b>${Math.round(Game.rep)}%</b></div>
      <div class="row"><span>Balance</span><b class="${Game.money < 0 ? 'neg' : ''}">${money(Game.money)}</b></div>` +
      `<p class="rep-why"><b>Tonight:</b> ${UI.tonight()}</p>` + UI.slides() +
      UI.snow() + UI.repLosses(st) + UI.dangers().map((d) => `<p class="danger">${d}</p>`).join('');
    $('#summary-title').textContent = `Day ${Game.day} is over`;
    $('#watch-cats').hidden = !Groom.tonight().teams.some((t) => t.jobs.length);
    $('#summary').hidden = false;
  },
  // the avalanche danger, 1 to 5, in its colour
  chip(n) { return `<i class="danger-chip" style="background:${DANGER[n].css};color:${n > 1 && n < 4 ? '#1b2430' : '#fff'}">${n}</i>`; },
  // tomorrow's avalanche danger, if it is worth a word
  slides() {
    const A = Avalanche, p = A.ahead()[0], n = A.level(p), next = Game.nextWeather ? Wind.night(Game.nextWeather) : { pack: Game.pack }, come = A.slopes().filter((s) => A.harms(A.slide(s, (q) => A.deep(q, next.pack, SETTLE, next.share)))), open = come.filter((s) => !A.reached(s)).length, hand = Game.shoot.auto ? 0 : come.length - open;
    const heaps = Groom.buried().filter((r) => !r.heap.sent).length, snowed = heaps ? `<p class="rep-why"><span class="warn">⚠ ${heaps} piste${heaps > 1 ? 's lie' : ' lies'} under avalanche snow and stay${heaps > 1 ? '' : 's'} closed until you send groomers: see ❄ Avalanches.</span></p>` : '';
    return snowed + (n < 3 || !A.slopes().length ? '' : `<p class="rep-why"><b>Avalanches:</b> ${UI.chip(n)} ${DANGER[n].name} tomorrow, with ${Math.round(p)} cm of loose snow where the wind drifts it. ` +
      (hand ? `<span class="warn">⚠ ${hand} slope${hand > 1 ? 's' : ''} will wait for you to shoot in the morning.</span> ` : '') + (open ? `<span class="warn">⚠ ${open} slope${open > 1 ? 's' : ''} without protection can reach your pistes, lifts or huts: what lies below stays closed until the ski patrol has been there.</span>` : hand ? '' : 'Your slopes are taken care of.') + '</p>');
  },
  deg(v) { v = Math.round(v); return `${v < 0 ? '−' : ''}${Math.abs(v)}°`; },
  // the coming night's snowmaking, and which piste runs out of snow
  snow() {
    const S = Game.snow, all = Net.runs.filter((r) => !r.planned).map((r) => ({ r, ...Snow.thin(r) })).sort((a, b) => a.cm - b.cm), t = all[0], g = [...S.guns].sort((a, b) => Terrain.height(a.x, a.z) - Terrain.height(b.x, b.z))[0], n = g && Snow.night(Terrain.height(g.x, g.z)), dry = S.ponds.filter((p) => p.water < 0.1 * PONDS[p.size].m3).length;
    if (!t || (!g && t.cm >= STONY)) return '';
    return `<p class="rep-why"><b>Snow:</b> ${t.cm < STONY ? `<span class="warn">⚠ ${t.r.name} has only ${Math.round(t.cm)} cm left at ${fmt(Terrain.elev(t.y))} m. It closes below ${BARE}.</span> ` : ''}` +
      (g ? `Down to ${UI.deg(Snow.air(Terrain.height(g.x, g.z), DAY_START + 79200))} tonight at your lowest machine: ${n.hours ? `${n.hours} hours cold enough, about ${fmt(Math.round(n.m3 / 10) * 10)} m³ from each fan gun.` : 'too mild for snow guns.'}${dry ? ' <span class="warn">⚠ A reservoir is nearly empty.</span>' : ''}` : 'Snow guns could help: see 🌨️ Snowmaking.') + '</p>';
  },
  // the coming night's grooming in a few words, and what is missing to get it all done
  tonight() {
    const plan = Groom.tonight(), { left, steep } = Groom.short(plan), n = plan.pistes.length, k = Game.cats.filter((c) => !c.late).length, busy = Game.cats.length - k, end = DAY_END + Math.max(0, ...plan.teams.map((t) => t.at));
    if (!n) return 'no pistes to groom.';
    const snow = plan.snow >= 1 ? `${Math.round(plan.snow)} cm of new snow. ` : '', late = left.length - steep.length;
    return snow + (busy ? `${busy} groomer${busy > 1 ? 's' : ''} still clear${busy > 1 ? '' : 's'} avalanche snow. ` : '') + (k ? `${k} groomer${k > 1 ? 's' : ''} get${k > 1 ? '' : 's'} ${left.length ? `${n - left.length} of ${n} pistes` : n > 1 ? `all ${n} pistes` : 'the piste'} done by ${clock(end)}, for ${money(plan.cost)}.` : busy ? 'Nobody is left to groom the pistes.' : 'You have no groomers, so the pistes stay cut up.') +
      (steep.length ? ` <span class="warn">⚠ ${steep.length} black piste${steep.length > 1 ? 's need' : ' needs'} a groomer with a winch.</span>` : '') +
      (k && late > 0 ? ` <span class="warn">⚠ ${late} ${late > 1 ? 'are' : 'is'} not finished when their shift ends: another groomer would help.</span>` : '');
  },
  // Why the reputation is where it is: `st` is one day's stats, repEnd the reputation at the end of it.
  repReport(st, repEnd, live) {
    const repStart = st.repStart != null ? st.repStart : repEnd, d = repEnd - repStart;
    const arrive = st.arriveN ? st.arriveSum / st.arriveN : 65;
    const leave = st.left ? st.happySum / st.left : null;
    let h = `<div class="rep-head"><b>${Math.round(repEnd)}%</b>` +
      (Math.abs(d) >= 0.5 ? `<span class="rep-trend ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d))} since the morning</span>` : '<span class="rep-trend">steady since the morning</span>') + '</div>';
    h += `<p class="rep-why">Reputation drifts toward how happy guests are when they go home. An unhappy guest pulls it down twice as hard as a happy one lifts it.</p>`;
    if (!st.visitors) return h + `<p class="rep-empty">No guests ${live ? 'yet today' : 'that day'}.</p>`;
    if (leave === null) {
      const now = Game.avgHappy();
      h += `<p class="rep-why">Guests arrived at about <b>${Math.round(arrive)}%</b>. Nobody has gone home yet, so the reputation hasn't moved${now !== null ? `; guests on the slopes are at <b>${Math.round(now)}%</b> right now` : ''}.</p>`;
    } else {
      const dir = leave < repEnd - 2 ? 'so it is falling' : leave > repEnd + 2 ? 'so it is rising' : 'so it holds about here';
      h += `<p class="rep-why">Guests arrived at about <b>${Math.round(arrive)}%</b> and ${live ? 'have left' : 'left'} at <b>${Math.round(leave)}%</b> on average, ${dir}.`;
      if (st.wantSum) {
        const runs = st.runsSum / st.left, want = st.wantSum / st.left;
        h += ` They went home after <b>${runs.toFixed(1)}</b> runs each, though they came for about ${want.toFixed(0)}.` +
          (runs < want * 0.6 ? ' Every run adds to their day, so queues, slow lifts and long walks that cut it short cost happiness too.' : '');
      }
      h += '</p>';
    }
    const items = moodItems(st), bad = items.filter((i) => i.per < 0), good = items.filter((i) => i.per > 0);
    const max = Math.max(1, ...items.map((i) => Math.abs(i.per)));
    const row = (i) => {
      const M = MOOD[i.key];
      let extra = '';
      if (i.key === 'queue' && st.gaveUp) {
        const at = Object.entries((st.moodSrc || {}).gaveUp || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${fmt(v)} at ${k}`);
        extra = ` ${fmt(st.gaveUp)} guest${st.gaveUp > 1 ? 's' : ''} gave up and went home${at.length ? ` (${at.join(', ')})` : ''}.`;
      }
      return `<div class="rep-item"><div class="top"><span>${M.name}</span><span class="pts ${i.per < 0 ? 'neg' : 'pos'}">${pts(i.per)} per guest</span></div>` +
        `<div class="rep-bar ${i.per < 0 ? 'neg' : 'pos'}" style="width:${Math.round((Math.abs(i.per) / max) * 100)}%;color:${i.per < 0 ? '#d6332f' : '#1a8f4c'}"></div>` +
        (i.srcs.length ? `<div class="src">${i.per < 0 ? 'Mostly' : 'From'} ${i.srcs.map(([k, v]) => `${k} (${pts(v)})`).join(', ')}</div>` : '') +
        (i.per < 0 && M.tip ? `<div class="tip">${M.tip}${extra}</div>` : '') + '</div>';
    };
    h += '<div class="rep-sec">Costing happiness</div>' + (bad.length ? bad.map(row).join('') : '<p class="rep-empty">Nothing worth mentioning.</p>');
    h += '<div class="rep-sec">Adding happiness</div>' + (good.length ? good.map(row).join('') : '<p class="rep-empty">Nothing yet.</p>');
    const ms = st.missed || {}, miss = [];
    const top = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]);
    for (const [name, k] of top(ms.view).slice(0, 3)) miss.push(`<b>${fmt(k)}</b> wanted to see the view at <b>${name}</b>, but couldn't get there: no open lift, run end or restaurant is within ${VIEW_REACH} m of it, or no footpath leads to the platform. A viewing platform up high, near a lift, gives them a view too.`);
    for (const [name, k] of top(ms.food).slice(0, 3)) miss.push(`<b>${fmt(k)}</b> came to have lunch at <b>${name}</b> for the view, but couldn't get there from where they were.`);
    for (const [name, k] of top(ms.summit).slice(0, 3)) miss.push(`<b>${fmt(k)}</b> came to go up to <b>${name}</b>, but no open lift took them there.`);
    for (const [name, k] of top(ms.bus).slice(0, 3)) miss.push(`<b>${fmt(k)}</b> staying in <b>${name}</b> came by bus. Join the village to your lifts with a lift or a run, and they start and finish the day there (and more guests come).`);
    if (ms.explore && ms.explore.anywhere) miss.push(`<b>${fmt(ms.explore.anywhere)}</b> wanted to ski over to another part of the mountain, but there was nowhere new they could get to within an hour. Link up lifts in other areas.`);
    if (miss.length) h += '<div class="rep-sec">Missed chances</div>' + miss.map((m) => `<div class="rep-item"><div class="tip">${m}</div></div>`).join('');
    const by = (st.leftBy || []).map((x, k) => ({ k, n: x[0], avg: x[0] ? x[1] / x[0] : null })).filter((x) => x.n);
    if (by.length > 1) {
      const worst = by.reduce((a, b) => (b.avg < a.avg ? b : a));
      h += '<div class="rep-sec">Happiness when they leave</div>' + by.map((x) =>
        `<div class="rep-skill${x === worst && x.avg < (leave || 0) - 5 ? ' worst' : ''}"><span>${SKILL[x.k].name} (${fmt(x.n)})</span><b>${Math.round(x.avg)}%</b></div>`).join('');
    }
    return h;
  },
  // the three biggest losses, for the end-of-day summary
  repLosses(st) {
    const bad = moodItems(st).filter((i) => i.per <= -0.5).slice(0, 3);
    if (!bad.length) return '';
    return `<p class="rep-why"><b>Biggest happiness losses:</b> ${bad.map((i) => `${MOOD[i.key].name.toLowerCase()}${i.srcs.length ? ` (mostly ${i.srcs[0][0]})` : ''} ${pts(i.per)}`).join(' · ')} per guest. Click Reputation in the top bar for details.</p>`;
  },
  dangers() {
    const out = [];
    if (Game.money < 0) {
      const left = DEBT_DAYS - Game.debtDays;
      out.push(`⚠ You're in debt. Get back above €0 within ${left} day${left === 1 ? '' : 's'}, or go below ${money(-MAX_DEBT)}, and the resort goes bankrupt.`);
    }
    if (Game.rep < MIN_REP + 15) out.push(`⚠ Reputation is ${Math.round(Game.rep)}%. Below ${MIN_REP}% at the end of a day, the resort closes for good.`);
    return out;
  },
  gameOver(reason, st) {
    $('#over-reason').textContent = reason;
    $('#over-body').innerHTML = `
      <div class="row"><span>Days survived</span><b>${Game.day}</b></div>
      <div class="row"><span>Lifts / runs built</span><b>${Net.lifts.length} / ${Net.runs.length}</b></div>
      <div class="row"><span>Final balance</span><b class="neg">${money(Game.money)}</b></div>
      <div class="row"><span>Best on this mountain</span><b>${(Save.best(Game.map.key) || { days: Game.day }).days} days</b></div>`;
    $('#gameover').hidden = false;
  },
};

// What moves guests' happiness, for the reputation panel. `tip` says what to do about a loss.
const MOOD = {
  queue: { name: 'Waiting in lift queues', tip: 'Guests lose patience after 8 minutes in a queue. Give the busy lift more capacity (a faster line, more carriers or a bigger type), or build a second lift next to it.' },
  cold: { name: 'Long, cold rides on open chairs', tip: 'Open chairs get cold after about 5 minutes. Upgrade to a bubble chair or a gondola, or speed the line up.' },
  tbar: { name: 'Beginners on T-bars and button lifts', tip: 'Beginners struggle on surface lifts. Give them a magic carpet or a chairlift up to their blue runs.' },
  sidehill: { name: 'Pistes that lean sideways', tip: 'Beginners mind it most. Terraform these runs (in the run tool), or redraw them closer to the fall line.' },
  snow: { name: 'The snow on the pistes', tip: 'Every guest cuts the piste up a bit more. Get it groomed at night (🚜 Grooming), give the busy ones more width, or build another run beside them.' },
  stones: { name: 'Stones on thin pistes', tip: 'Less than 20 cm of snow lie there and the ground comes through. Make snow (🌨️ Snowmaking):' },
  guns: { name: 'Snow guns running beside them', tip: 'The noise and the wet spray annoy guests. Make snow at night only (🌨️ Snowmaking):' },
  buried: { name: 'Caught by an avalanche', tip: 'Keep closed what lies below a loaded slope (❄ Avalanches):' },
  avalanche: { name: 'Sent away: avalanche danger', tip: 'Barriers or exploders above the stations keep these lifts running (❄ Avalanches):' },
  strand: { name: 'Dead ends, walking back', tip: 'Every run should end at a lift or a lodge. Guests got stuck after these:' },
  refund: { name: 'Nothing they could ski (refunded)', tip: 'Every kind of guest needs a run they can ski from a lift at the base: beginners need blue runs, intermediates blue or red.' },
  hungry: { name: "Couldn't get to food in time", tip: 'Build a mountain hut or a restaurant near your busy lifts and runs.' },
  full: { name: 'Restaurants full, walked away hungry', tip: 'These places are too small for the crowd. Build another hut or restaurant nearby.' },
  table: { name: 'Waiting for a table', tip: 'These places are too small for the crowd. Build another hut or restaurant nearby.' },
  late: { name: 'Long way to food', tip: 'Guests got hungry far from anywhere to eat. Build places to eat on the mountain.' },
  ride: { name: 'Lift rides' },
  runs: { name: 'Skiing runs that suit them' },
  variety: { name: 'Trying a different way down' },
  freeride: { name: 'Fresh tracks off-piste' },
  powder: { name: 'Fresh powder' },
  wind: { name: 'Lifts stopped by the wind', tip: 'Guests waiting for a lift lose patience when the wind stops it. Lifts with a higher wind limit (a funitel or a 3S, gondolas over chairlifts) keep running in storms; the limit for each type is in its description.' },
  food: { name: 'Meals and coffee' },
  scenicMeal: { name: 'Eating with a view' },
  cameFor: { name: 'Got to what they came for', tip: 'Some guests come for one thing: a viewpoint or platform, lunch at a restaurant with a view, or the top of your highest lift. These couldn\'t get there (or got there and found it closed):' },
  view: { name: 'Enjoying a viewpoint' },
  explore: { name: 'Skiing over to another part of the mountain' },
  doorstep: { name: 'Starting from their own village' },
  skihome: { name: 'Skiing home to their village' },
};

// Happiness points per guest by cause, biggest first: { key, per, srcs: [[name, per]] }
function moodItems(st) {
  const n = Math.max(1, st.visitors || 0), out = [];
  for (const [key, sum] of Object.entries(st.mood || {})) {
    if (!MOOD[key] || Math.abs(sum / n) < 0.05) continue;
    const srcs = Object.entries((st.moodSrc || {})[key] || {}).map(([k, v]) => [k, v / n])
      .filter(([, v]) => Math.abs(v) >= Math.abs(sum / n) * 0.08).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
    out.push({ key, per: sum / n, srcs });
  }
  return out.sort((a, b) => Math.abs(b.per) - Math.abs(a.per));
}
const stars = (q) => { const k = Terrain.viewStars(q); return '★'.repeat(k) + '☆'.repeat(5 - k); };
const viewPrice = (fp) => { const sc = Game.scenicAt(fp.x, fp.z); return sc > 0.02 ? ` (prices +${Math.round(VIEW_PRICE * sc * 100)}%)` : ''; };
const pts = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))}`;

// what the Terraform tool can do: name, the hint while pointing, what it is good for
const FLAT = {
  raise: ['Raise', 'click or drag to pile the ground up', 'Click or drag: the ground under the brush rises in a soft mound.'],
  lower: ['Lower', 'click or drag to dig the ground away', 'Click or drag: the ground under the brush sinks into a soft hollow.'],
  level: ['Level', 'drag to level the ground to the height where you start, or click to level one spot', 'Levels the ground to the height where you start. For platforms and flat tracks.'],
  slope: ['Ramp', 'drag from one end to the other to grade one even ramp', 'One even slope from where you start to where you let go. For a drag lift\'s track.'],
  smooth: ['Smooth', 'drag or click over bumps to smooth them', 'Shaves bumps off and fills dips; the hill keeps its overall slope. Go over it again to smooth more.'],
  back: ['Put back', 'drag or click over ground you changed', 'Puts the mountain back the way it was before any digging.'],
  track: ['Lift track', '', 'Point at a T-bar or Poma and click: its whole riders\' track is graded in one go.'],
};

const App = {
  tool: 'select', draft: null, hover: null, preview: null, liftType: 'chair4', foodType: 'hut', panelLift: null,
  manualPylons: false, edit: null, planMode: false, pylonFocus: true, shift: { x: 0, y: 0 }, hold: null,
  lay: { diff: 0, width: RUN_WIDTH, find: true, shape: true, bridge: true },      // how the next run is laid

  init() {
    this.bindImport();
    this.bindCloud();
    for (const b of document.querySelectorAll('.garage-open')) b.onclick = () => this.garage(true);
    addEventListener('message', (e) => { const f = $('#garage').firstChild; if (f && e.source === f.contentWindow && e.data === 'close-garage') this.garage(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#garage').firstChild) { e.stopImmediatePropagation(); this.garage(false); } });      // (before the game's own keys)
    this.renderResorts({});
    this.syncCloud();
  },

  renderResorts(conflicts) {
    const menu = $('#resorts');
    menu.innerHTML = '';
    for (const key of Object.keys(window.SKI_MAPS)) {
      const m = window.SKI_MAPS[key];
      const top = m.places.filter((p) => p.kind === 'peak').sort((a, b) => b.elev - a.elev)[0];
      const save = Save.read(key), best = Save.best(key), other = conflicts[key];
      const b = document.createElement('div');
      b.className = 'card';
      const pct = (v) => `${Math.round(v * 100)} %`, g = m.grades, count = (kind, word) => { const n = m.places.filter((p) => p.kind === kind).length; return n && `${n} ${word}${n > 1 ? 's' : ''}`; };
      const figure = (name, v) => `<span><i>${name}</i><b>${v}</b></span>`;
      b.innerHTML = this.skyline(m) + `<span class="card-top"><span class="card-name">${m.name}</span>${m.level ? `<span class="card-level level-${m.level.toLowerCase()}">${m.level}</span>` : ''}</span>
        <span class="card-region">${m.region}</span>
        <span class="card-figures">${figure('Summit', fmt(top.elev) + ' m')}${figure('Vertical', fmt(m.vertical) + ' m')}${g ? figure('Blue terrain', pct(g.blue)) + figure('Cliffs', pct(g.cliff)) : ''}</span>
        <span class="card-meta">${[`▲ ${top.name}`, `${((m.w * m.cell) / 1000).toFixed(1)} × ${((m.h * m.cell) / 1000).toFixed(1)} km`, count('village', 'village'), count('view', 'viewpoint'), best && `best: ${best.days} days`].filter(Boolean).join(' · ')}</span>` +
        (other ? `<span class="card-note">This resort was also played on another device. Pick which progress to keep; the other is replaced.</span>` : '') +
        `<span class="card-actions">` +
        (save ? `<button class="primary" data-act="continue">Continue · Day ${save.day} · ${money(save.money)}${other ? ` (this device${when(Save.meta(key).savedAt)})` : ''}</button>` : '') +
        (other ? `<button class="primary" data-act="cloud">☁ Day ${other.save.day} · ${money(other.save.money)} (other device${when(other.savedAt)})</button>` : '') +
        `<button class="${save || other ? '' : 'primary'}" data-act="new">New game</button></span>`;
      b.querySelector('[data-act="new"]').onclick = () => {
        if ((save || other) && !b.classList.contains('confirm')) {
          b.classList.add('confirm');
          b.querySelector('[data-act="new"]').textContent = 'Overwrite save? Click again';
          return;
        }
        Save.clear(key, other && other.updatedAt); this.start(key, null);
      };
      if (save) b.querySelector('[data-act="continue"]').onclick = () => { if (other) Cloud.keepLocal(key, other.updatedAt); this.start(key, Save.read(key)); };
      if (other) b.querySelector('[data-act="cloud"]').onclick = () => { Cloud.take(key, other); this.start(key, Save.read(key)); };
      menu.appendChild(b);
    }
  },

  // the mountain's skyline seen from the south, stretched to fill the picture
  skyline(m) {
    if (!m.sky) {
      const bin = atob(m.heights), N = 90;
      const tops = Array.from({ length: N }, (_, c) => {
        let top = 0;
        const i = Math.floor((c / (N - 1)) * (m.w - 1));
        for (let j = 0; j < m.h; j += 2) { const k = 2 * (j * m.w + i); top = Math.max(top, bin.charCodeAt(k) | (bin.charCodeAt(k + 1) << 8)); }
        return top;
      });
      const lo = Math.min(...tops), hi = Math.max(...tops), ys = tops.map((t) => (80 - (68 * (t - lo)) / (hi - lo)).toFixed(1));
      m.sky = `<svg class="card-sky" viewBox="0 0 ${N - 1} 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100L${ys.map((y, c) => `${c} ${y}`).join('L')}L${N - 1} 100Z"/></svg>`;
    }
    return m.sky;
  },

  async syncCloud() {
    const r = await Cloud.sync();
    if (r && !Cloud.playing) this.renderResorts(r.conflicts);
  },

  bindCloud() {
    const link = (id, server) => { Cloud.link(id, server); $('#cloud-id').textContent = Cloud.pretty(id); this.syncCloud(); };
    $('#cloud-id').textContent = Cloud.pretty(Cloud.id());
    $('#cloud-copy').onclick = async () => {
      const txt = Cloud.pretty(Cloud.id());
      let ok = false;
      try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* needs a secure page */ }
      if (!ok) { const r = document.createRange(); r.selectNodeContents($('#cloud-id')); getSelection().removeAllRanges(); getSelection().addRange(r); ok = document.execCommand && document.execCommand('copy'); }
      $('#cloud-copy').textContent = ok ? 'Copied ✓' : 'Select & copy';
      setTimeout(() => { $('#cloud-copy').textContent = 'Copy'; }, 1800);
    };
    const status = () => {
      const el = $('#cloud-status'), at = Cloud.lastSync ? new Date(Cloud.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      const srv = Cloud.server();
      $('#cloud-server-form').hidden = !!srv && Cloud.state !== 'offline';
      el.innerHTML = {
        off: 'Saves stay in this browser. To continue on another device with this ID, start the save server with <code>node server.js</code> on a computer and open the address it prints (or enter it below).',
        checking: 'Checking the save server…',
        saving: 'Saving to the server…',
        ok: Cloud.count
          ? `Synced with the save server${Cloud.found ? ' on this computer (' + srv.replace(/^https?:\/\//, '') + ')' : ''}${at ? ' at ' + at : ''}: ${Cloud.count} resort${Cloud.count > 1 ? 's' : ''} saved under this ID. On another device, enter this ID and the server's address.`
          : `Connected to the save server, but nothing is saved under this ID yet. Start a resort, or import a save file.` +
            (/^https?:$/.test(location.protocol) ? ' Played before by opening <code>index.html</code> as a file? Open it that way once while the server runs: it uploads that progress and shows the ID it\'s under, which you can enter here.' : ''),
        offline: `Can't reach the save server${srv ? ' at ' + srv : ''}. Progress still saves in this browser and is uploaded once the server is back. Is that computer on? And if this browser asked about your local network, it has to be allowed (in the settings of this site).`,
        conflict: 'Some resorts were played on two devices. Pick which progress to keep on their cards.',
      }[Cloud.state] || '';
      if (srv) $('#cloud-server').placeholder = srv.replace(/^https?:\/\//, '');
    };
    Cloud.onState = () => { if (!$('#menu').hidden) status(); else this.saveState(); };
    status();

    const box = $('#cloud-result');
    $('#cloud-load-form').onsubmit = async (e) => {
      e.preventDefault();
      const other = Cloud.parseId($('#cloud-other').value);
      box.hidden = false;
      if (!other) { box.innerHTML = '<p class="danger">A player ID has 10 letters and digits, like <b>K7QM4-XPA2B</b>.</p>'; return; }
      if (other === Cloud.id()) { box.innerHTML = '<p>That is already the ID of this device.</p>'; return; }
      if (!Cloud.server()) { box.innerHTML = '<p class="danger">Connect to the save server first (below).</p>'; return; }
      box.innerHTML = '<p>Looking up ' + Cloud.pretty(other) + '…</p>';
      let doc;
      try { doc = await Cloud.fetchPlayer(other); } catch { box.innerHTML = `<p class="danger">Can't reach the save server at ${Cloud.server()}.</p>`; return; }
      const list = doc ? Object.entries(doc.resorts).filter(([k]) => window.SKI_MAPS[k]) : [];
      if (!doc) { box.innerHTML = `<p class="danger">This server doesn't know ${Cloud.pretty(other)}. Check the ID, and that both devices use the same save server (${Cloud.server().replace(/^https?:\/\//, '')}).</p>`; return; }
      if (!list.length) { box.innerHTML = `<p class="danger">${Cloud.pretty(other)} exists, but nothing is saved under it yet. On the device that has the progress, open the game's menu while it's connected to this server: that uploads it. Then try again.</p>`; return; }
      const both = list.filter(([k]) => Save.read(k));
      box.innerHTML = `<p><b>${Cloud.pretty(other)}</b> has:</p>` +
        list.map(([k, c]) => `<div class="row"><span>${window.SKI_MAPS[k].name}</span><b>Day ${c.save.day} · ${money(c.save.money)}</b></div>`).join('') +
        (both.length ? `<p>Also played here: ${both.map(([k]) => `${window.SKI_MAPS[k].name} (day ${Save.read(k).day})`).join(', ')}. You then pick on the card which progress to keep.</p>` : '') +
        `<p class="dim">Resorts only played here are added to ${Cloud.pretty(other)}. Write down ${Cloud.pretty(Cloud.id())} first if you want to come back to it.</p>` +
        `<div class="btns"><button id="cloud-ok">Use ${Cloud.pretty(other)} here</button><button id="cloud-cancel" class="ghost">Cancel</button></div>`;
      $('#cloud-cancel').onclick = () => { box.hidden = true; };
      $('#cloud-ok').onclick = () => {
        box.hidden = true; $('#cloud-other').value = '';
        link(other);
      };
    };
    $('#cloud-server-form').onsubmit = async (e) => {
      e.preventDefault();
      const typed = $('#cloud-server').value.trim(), url = typed && Cloud.normalizeServer(typed);
      if (typed && !url) { box.hidden = false; box.innerHTML = '<p class="danger">That is not a server address. Use the one <code>node server.js</code> prints, like 192.168.1.20:8642.</p>'; return; }
      box.hidden = true;
      if (url && url !== Cloud.server()) link(Cloud.id(), url); else this.syncCloud();      // (nothing typed: try the same one again)
    };

    // a link that sets up a device: …/#sync=PLAYERID&server=ADDRESS
    const q = new URLSearchParams(location.hash.slice(1)), id = Cloud.parseId(q.get('sync')), url = Cloud.normalizeServer(q.get('server')) || Cloud.server();
    if (id && url && (id !== Cloud.id() || url !== Cloud.server())) UI.ask('Link this device?',
      `<p>Its progress is then kept in step with the save server <b>${url.replace(/^https?:\/\//, '')}</b> under the player ID <b>${Cloud.pretty(id)}</b>. A resort played in both places keeps both versions until you pick one.</p><p>If the browser asks about devices on your local network, allow it.</p>`,
      'Link', () => { history.replaceState(null, '', location.pathname); link(id, url); });
    addEventListener('hashchange', () => { if (location.hash.startsWith('#sync=')) location.reload(); });
    addEventListener('visibilitychange', () => { if (!document.hidden && !Cloud.playing && Cloud.server()) this.syncCloud(); });
  },

  // small "saved" note in the top bar
  saveState() {
    const el = $('#save-state');
    if (!el) return;
    const t = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const local = Save.lastWrite ? 'Saved ' + t(Save.lastWrite) : '';
    const c = {
      ok: ' · ☁ synced', saving: ' · ☁ saving…', checking: '', off: '',
      offline: ' · ☁ offline', conflict: ' · ☁ not synced',
    }[Cloud.state] || '';
    el.textContent = Save.failed ? '⚠ Not saved' : local + c;
    el.classList.toggle('warn', Save.failed || Cloud.state === 'conflict' || Cloud.state === 'offline');
    el.title = Save.failed ? 'This browser\'s storage is full or blocked. Press 💾 Save file to keep your progress.' : {
      ok: `Saved in this browser and on the save server under player ID ${Cloud.pretty(Cloud.id())}.`,
      saving: 'Uploading to the save server…',
      offline: "Saved in this browser. The save server can't be reached; it's uploaded once it's back.",
      conflict: 'Another device saved this resort meanwhile. It keeps saving in this browser; open the menu to choose which progress to keep.',
      off: 'Saved in this browser. Start the save server (node server.js) to keep progress under your player ID.',
    }[Cloud.state] || '';
  },

  bindImport() {
    const input = $('#import-file'), box = $('#import-result');
    $('#import-btn').onclick = () => input.click();
    input.onchange = async () => {
      const f = input.files && input.files[0];
      input.value = '';
      if (!f) return;
      const r = Save.parseFile(await f.text());
      box.hidden = false;
      if (r.error) { box.innerHTML = `<p class="danger">${r.error}</p>`; return; }
      const d = r.data, s = d.save, name = window.SKI_MAPS[d.resort].name, existing = Save.read(d.resort);
      box.innerHTML = `<p><b>${name}</b> · day ${s.day} · ${money(s.money)} · ${s.lifts.length} lifts, ${s.runs.length} runs` +
        (d.savedAt ? ` <span class="dim">(saved ${new Date(d.savedAt).toLocaleString()})</span>` : '') + '</p>' +
        (existing ? `<p class="danger">This replaces your current ${name} save (day ${existing.day}, ${money(existing.money)}).</p>` : '') +
        `<div class="btns"><button id="import-ok">${existing ? 'Replace and load' : 'Load this save'}</button><button id="import-cancel" class="ghost">Cancel</button></div>`;
      $('#import-cancel').onclick = () => { box.hidden = true; };
      $('#import-ok').onclick = () => {
        // start first: the current save is only replaced once the new one has loaded
        try { this.start(d.resort, s); } catch (e) {
          console.error(e);
          $('#hud').hidden = true; $('#menu').hidden = false;
          box.innerHTML = '<p class="danger">This save could not be loaded. Your own progress is unchanged.</p><div class="btns"><button id="import-reload">Back to the menu</button></div>';
          $('#import-reload').onclick = () => location.reload();
          return;
        }
        Save.importData(d); box.hidden = true;
      };
    };
  },

  start(key, save) {
    // a save from a newer version of the game holds lift types this page doesn't know: get the new page, don't open it half-way
    if (save && (save.lifts || []).some((l) => !Object.hasOwn(LIFT_TYPES, LIFT_ALIASES[l.type] || l.type)))
      return UI.ask('A newer game is needed', 'This resort was saved by a newer version of the game. Reload the page to get it, then open the resort again.', 'Reload', async () => {
        // the installed app gives its own copy first: fetch the new one before reloading (it then reloads the menu by itself)
        const reg = location.protocol === 'https:' && navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg) { await reg.update().catch(() => { /* offline */ }); if (reg.installing || reg.waiting) return; }
        location.reload();
      });
    try { this.renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { $('#resorts').innerHTML = '<p class="danger">This browser has 3D graphics (WebGL) switched off or blocked, and the game needs them. In Firefox, open <b>about:config</b>, set <b>webgl.disabled</b> to false and load this page again. Or try another browser.</p>'; return; }
    const map = window.SKI_MAPS[key];
    Cloud.playing = key;
    $('#menu').hidden = true; $('#hud').hidden = false;
    // the top bar wraps on narrow windows: everything below it starts under its real height
    new ResizeObserver(() => document.documentElement.style.setProperty('--top', $('#topbar').offsetHeight + 20 + 'px')).observe($('#topbar'));
    Terrain.load(map);

    const renderer = this.renderer;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    $('#view').appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9d2ec);
    scene.fog = new THREE.Fog(0xb9d2ec, 12000, 30000);
    scene.environment = Looks.environment(renderer); Looks.exposure(renderer);
    // falling snow round the camera (shown while it snows)
    {
      const N = 5000, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { pos[3 * i] = (Math.random() - 0.5) * 800; pos[3 * i + 1] = (Math.random() - 0.5) * 500; pos[3 * i + 2] = (Math.random() - 0.5) * 800; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, transparent: true, opacity: 0.85, depthWrite: false });
      m.onBeforeCompile = (sh) => {                    // soft round flakes, and none big as a plate right before the eye
        sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n  gl_PointSize = min(gl_PointSize, 9.0);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));');
      };
      this.snowfall = new THREE.Points(g, m);
      this.snowfall.frustumCulled = false; this.snowfall.renderOrder = 5; this.snowfall.visible = false; scene.add(this.snowfall);
    }
    this.hemi = new THREE.HemisphereLight(0xe6f1ff, 0x7d828c, 0.7);
    this.sun = new THREE.DirectionalLight(0xfff1dc, 0.85);
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004;
    scene.add(this.hemi, this.sun, this.sun.target);

    scene.add(Terrain.buildMesh(), Terrain.buildSkirt(), Terrain.buildTrees());
    Labels.init($('#labels'));
    for (const p of map.places) {
      if (p.kind === 'base' || p.kind === 'village' || p.kind === 'view') continue;   // lodges and villages label themselves
      if (map.places.some((v) => v.kind === 'view' && Math.hypot(v.x - p.x, v.z - p.z) < 120)) continue;   // a viewpoint here labels it
      const ico = p.kind === 'peak' ? '▲' : p.kind === 'lake' ? '◆' : '•';
      Labels.add(`<span class="ico">${ico}</span>${p.name}<small>${p.elev} m</small>`, 'place ' + p.kind,
        { x: p.x, y: Terrain.height(p.x, p.z) + 30, z: p.z });
    }
    Game.init(map, scene);
    // viewpoints: dimmed until a station, run end or restaurant is close enough for guests to walk there
    for (const v of Game.views) {
      v.label = Labels.add('', 'place view', { x: v.x, y: Terrain.height(v.x, v.z) + 30, z: v.z });
      v.mark = new THREE.Mesh(new THREE.RingGeometry(VIEW_REACH - 6, VIEW_REACH, 64).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.55, depthTest: false }));
      v.mark.position.set(v.x, Terrain.height(v.x, v.z) + 3, v.z); v.mark.renderOrder = 9; v.mark.visible = false;
      scene.add(v.mark);
    }
    this.refreshViews();
    if (save) Game.restore(save);

    // camera: look from below the lowest lodge up toward the highest peak
    const camera = this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 5, 60000);
    const peak = map.places.filter((p) => p.kind === 'peak').sort((a, b) => b.elev - a.elev)[0];
    const base = map.places.filter((p) => p.kind === 'base').sort((a, b) => a.elev - b.elev)[0];
    let dx = base.x - peak.x, dz = base.z - peak.z; const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
    const tx = (peak.x + base.x) / 2, tz = (peak.z + base.z) / 2, ty = Terrain.height(tx, tz);
    camera.position.set(tx + dx * 5200, ty + 3400, tz + dz * 5200);
    const controls = this.controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(tx, ty, tz);
    controls.enableDamping = true; controls.dampingFactor = 0.12;
    controls.maxPolarAngle = 1.45; controls.minDistance = 4; controls.maxDistance = 16000;       // 4 m: close enough for a clamp or a skier
    controls.zoomSpeed = 1.2;
    controls.screenSpacePanning = false;
    controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.touch = matchMedia('(pointer: coarse)').matches;
    controls.update();

    const ringGeo = new THREE.RingGeometry(14, 20, 32).rotateX(-Math.PI / 2);
    this.cursor = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
    this.cursor.renderOrder = 10; scene.add(this.cursor);
    this.snapRing = new THREE.Mesh(new THREE.RingGeometry(SNAP - 5, SNAP, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3dff9a, depthTest: false, transparent: true, opacity: 0.8 }));
    this.snapRing.renderOrder = 10; scene.add(this.snapRing);
    this.joinRing = new THREE.Mesh(new THREE.RingGeometry(RUN_WIDTH / 2 + 2, RUN_WIDTH / 2 + 9, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x35e0ff, depthTest: false, transparent: true, opacity: 0.9 }));
    this.joinRing.renderOrder = 10; this.joinRing.visible = false; scene.add(this.joinRing);
    this.liftLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }));
    this.liftLine.renderOrder = 11; this.liftLine.visible = false; scene.add(this.liftLine);

    this.brush = 45;
    this.brushRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc94d, depthTest: false, transparent: true, opacity: 0.9 }));
    this.brushRing.scale.setScalar(this.brush); this.brushRing.renderOrder = 10; this.brushRing.visible = false;
    scene.add(this.brushRing);
    this.steepTags = []; this.steepBand = null;

    this.bindInput();
    this.bindLiftPanel();
    this.bindFlatOptions();
    this.bindFoodPanel();
    this.bindPylonPanel();
    this.bindProfile();
    this.bindRunOptions();
    this.bindRunPanel();
    this.refreshPlans();
    let contours = false;
    try { contours = localStorage.getItem('skiresort.contours') === '1'; } catch { /* ignore */ }
    this.toggleContours(contours);
    let relief = true;
    try { relief = localStorage.getItem('skiresort.relief') !== '0'; } catch { /* ignore */ }
    this.toggleRelief(relief);
    this.buildLiftPicker();
    $('#resort-name').textContent = map.name;
    this.setTool('select');
    this.last = performance.now();
    this.hudTimer = 0;
    addEventListener('resize', () => {
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); this.shiftView(0, 0);
      if (this.edit && this.edit.sel != null) this.focusPylon(this.edit.sel);
    });
    if (save) UI.toast(`Welcome back: day ${Game.day}, ${money(Game.money)}.`);
    const un = save && Game.untangled;
    if (un && un.moved) UI.toast(`Moved ${un.moved} overlapping station${un.moved > 1 ? 's' : ''} to free ground nearby, free of charge. Footpaths connect them to their old spots.` +
      (un.reset.length ? ` ${un.reset.join(', ')} got automatic pylons again, because the hand-placed ones no longer passed inspection.` : ''));
    if (!Net.lifts.length) UI.toast('Build a lift from a lodge (⌂) up the mountain, then draw a run back down to open the resort.');
    if (save && Game.refit) UI.toast(`This mountain now uses sharper survey terrain (${Game.map.dem === 'swissalti3d' ? 'swisstopo swissALTI3D' : 'IGN RGE ALTI'}), so the ground is more rugged than when you saved.` +
      (Game.refit.raised.length ? ` Hand-placed pylons on ${Game.refit.raised.join(', ')} were raised a few metres to clear it.` : '') +
      (Game.refit.auto.length ? ` ${Game.refit.auto.join(', ')} got automatic pylons, as the hand-placed ones no longer fitted.` : ''));
    if (save && Game.wheeled && Game.wheeled.length) UI.toast(`Sheaves now carry the rope and carriers of the spans either side (at most ${SPAN_PER_WHEEL} m each), so pylons between long spans need more of them. ${Game.wheeled.join(', ')} got extra wheels where you had set too few.`);
    if (save && Game.fitted.length) UI.toast(`Mid-stations now have halls as long as real ones, and these hold the rope beside them. Hand-placed pylons that no longer fitted on ${[...new Set(Game.fitted)].join(', ')} were taken out or replaced by automatic ones, free of charge.`);
    if (save && Game.rerated.length) UI.toast(`Runs are now coloured by how steep they really are, terraforming included. Changed: ${Game.rerated.join(', ')}.`);
    if (save && Game.raised.length) UI.toast(`The mountain is now mapped every 10 m instead of 20 m. Some hand-placed pylons on ${Game.raised.join(', ')} were raised a few metres, free of charge, so the carriers clear bumps the old map smoothed over.`);
    if (save && Game.gotCats) UI.toast(`Your pistes are now groomed by real groomers: you got ${Game.cats.length} for free, enough for all of them. See 🚜 Grooming.`);
    if (save && Game.gotSnow) UI.toast('New: snow melts in the valley and guests scrape it off. A piste closes below 10 cm. See 🌨️ Snowmaking: dig a reservoir, connect it to a stream and buy snow guns.');
    if (save && Game.gotGuards) UI.toast(`Avalanches now run as far as the new snow makes them, so more slopes can reach what you built. You got ${Game.gotGuards} exploder${Game.gotGuards > 1 ? 's and nets' : ''} for free: place them by hand under ❄ Avalanches${Avalanche.inPath && Avalanche.inPath.length ? `, first above ${Avalanche.names(Avalanche.inPath)}, where a slide would break something` : ''}. After snowy nights you fire them yourself, before the resort opens.`);
    let checking = false;
    // the resort went on on another device: go on from there. What was played here since the last upload is only given up if the player says so
    const elsewhere = (c) => {
      const go = async () => { Cloud.take(key, await Cloud.newer(key) || c); Save.left = true; location.replace('?go=' + key); }, m = Save.meta(key);
      if (m.rev === m.pushed) return go();
      if (UI.asking) return;
      this.setSpeed(0);
      UI.ask('Played on another device', `<p>There: <b>day ${c.save.day} · ${money(c.save.money)}</b>${when(c.savedAt)}<br>Here: <b>day ${Game.day} · ${money(Game.money)}</b></p><p>Going on from there gives up what was played here since. Cancel stays here; the Menu then shows both, to pick the one to keep.</p>`, 'Go on from there', go);
    };
    if (save && Cloud.server()) { Save.changed(key); Cloud.queue(key, true); }      // played here from now on: this resort still open on another device hears of it at its next upload
    setInterval(() => { if (!checking) Save.write(); }, 20000);
    addEventListener('beforeunload', () => Save.write(true));
    // the tab going to the background (or a phone locking) may be the last chance to upload
    addEventListener('visibilitychange', async () => {
      if (document.hidden) return Save.write(true);
      checking = true; const c = await Cloud.newer(key); checking = false;
      if (c) elsewhere(c);
    });
    Cloud.onConflict = async () => { const c = await Cloud.newer(key); if (c) elsewhere(c); };
    this.saveState();
    this.last = performance.now(); this.openDawn();
    requestAnimationFrame(() => this.loop());
  },

  // ---------- input ----------
  bindInput() {
    const el = this.renderer.domElement;
    let down = null, replay = false;
    // capture phase: runs before OrbitControls, so a drawing stroke can switch the camera off
    el.addEventListener('pointerdown', (e) => {
      if (replay) return;
      this.touch = e.pointerType === 'touch';
      if (this.touch) $('#hud').classList.add('fold');            // room for the map on a small screen
      if (this.touch && !e.isPrimary) {                           // a second finger: the two move the camera, whatever the first one had begun
        const first = down; down = null;
        if (this.stroke) { this.dropStroke(); replay = true; el.dispatchEvent(new PointerEvent('pointerdown', first.e)); replay = false; }   // (OrbitControls hasn't seen the first one yet)
        return;
      }
      down = { x: e.clientX, y: e.clientY, b: e.button, moved: false, e };
      if (this.touch && !this.draws()) return;                    // it moves the map, or it is a tap: known when it ends
      this.aim = null; this.mouse = { x: e.clientX, y: e.clientY }; this.updateHover();
      if (e.button === 0 && this.tool === 'line') {
        const g = this.grabLine();
        if (g) { this.stroke = { grab: g, pts: this.draft.pts }; this.controls.enabled = false; }
      } else if (e.button === 0 && this.tool === 'pylons' && this.edit && this.edit.hover != null) {
        this.edit.sel = this.edit.hover; this.stroke = { pylon: this.edit.hover }; this.controls.enabled = false; this.drawPylonOverlay();
      } else if (e.button === 0 && this.tool === 'run' && this.draft.done) {
        const k = this.grabRun(), { pts, edit } = this.draft, end = k === 0 ? 0 : k === pts.length - 1 ? 1 : null, at = end != null && pts[k].node;
        if (k != null) { this.stroke = { handle: k, end, pts, own: edit && at && Net.ownSpot(at, [edit]) ? at : null }; this.controls.enabled = false; }
      } else if (e.button === 0 && (this.tool === 'run' || this.tool === 'cut') && this.hover) {
        this.stroke = { cut: 0, last: null }; this.controls.enabled = false;
      } else if (e.button === 0 && this.tool === 'flatten' && this.hover && this.flatMode !== 'track') {
        const h = this.hover;
        this.stroke = { flat: { y: Terrain.height(h.x, h.z), pts: [{ x: h.x, z: h.z }] } }; this.controls.enabled = false; this.flatPlan = null;
      }
    }, true);
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') { this.touch = false; this.aim = null; }
      else if (!down || !e.isPrimary) return;
      else { down.e = e; if (!this.draws()) return; }
      this.mouse = { x: e.clientX, y: e.clientY };
      this.updateHover();
      if (down && this.stroke) {
        if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > (this.touch ? 10 : 6)) down.moved = true;
        if (down.moved) this.strokeMove();
      }
    });
    // a finger's tap on the map can open a panel under it, and the tap's own click (which comes after) mustn't press what
    // has just appeared there; the next touch starts afresh
    let tapped = 0;
    addEventListener('pointerdown', () => { tapped = 0; }, true);
    addEventListener('click', (e) => { if (performance.now() - tapped < 700 && !el.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
    addEventListener('pointerup', (e) => {
      if (!down || !e.isPrimary) return;
      if (this.touch) tapped = performance.now();
      const still = !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (this.touch ? 10 : 6), click = down.b === 0 && e.button === 0 && still;
      if (down.b === 2 && still && this.tool === 'run' && this.draft.done) this.dropHandle();
      if (down.b === 2 && still && this.tool === 'line') this.dropBend((this.grabLine() || {}).k);
      if (this.stroke) { this.controls.enabled = true; if (down.moved) this.strokeEnd(); else this.click(); this.stroke = null; }
      else if (click) { if (this.touch && !this.draws()) this.tap(e); else this.click(); }
      down = null;
    });
    addEventListener('pointercancel', (e) => { if (down && e.isPrimary) { down = null; this.dropStroke(); } });      // the phone took the finger for itself
    el.addEventListener('pointerleave', () => { this.mouse = null; this.updateHover(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // zoom toward whatever is under the cursor (runs before OrbitControls' own dolly)
    el.addEventListener('wheel', (e) => {
      this.mouse = { x: e.clientX, y: e.clientY };
      const hit = this.pickTerrain();
      if (!hit) return;
      const f = e.deltaY < 0 ? 0.18 : -0.06;
      const t = this.controls.target, dx = (hit.x - t.x) * f, dy = (hit.y - t.y) * f, dz = (hit.z - t.z) * f;
      t.x += dx; t.y += dy; t.z += dz;
      this.camera.position.x += dx; this.camera.position.y += dy; this.camera.position.z += dz;
    }, { capture: true, passive: true });
    el.addEventListener('dblclick', () => {
      if (this.tool !== 'select') return;   // in build tools a double-click is two clicks
      const h = this.pickTerrain(); if (h) this.flyTo(h, Math.min(this.camDist(), 900));
    });
    this.keys = new Set();
    addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' || e.target.type === 'range') this.keys.add(e.key.toLowerCase()); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());

    for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => this.setTool(b.dataset.tool);
    for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => this.setSpeed(this.speedOf(b));
    $('#next-day').onclick = $('#end-night').onclick = () => { $('#summary').hidden = $('#night').hidden = true; this.follow = this.sending = null; if (Game.night) this.setSpeed(this.daySpeed); Game.nextDay(); Save.write(true); this.openDawn(); };
    $('#watch-cats').onclick = () => {
      $('#summary').hidden = true; $('#night').hidden = false;
      Game.dayOver = false; Game.night = true; Game.time = DAY_END + CAT_GAP; this.daySpeed = Game.speed; this.setSpeed(5 / TIME_SCALE);
      this.setTool('select'); Game.render(); this.nextCat();
    };
    $('#next-cat').onclick = () => this.nextCat();
    $('#send-cat').onclick = () => { this.sending = this.sending ? null : this.ownCat(); this.updateHover(); };
    this.bindDriving();
    this.bindGroomPanel(); this.bindAvaPanel(); this.bindSnowPanel(); this.bindWindPanel();
    $('#rp-dig').onclick = () => { const r = this.panelRun; if (r && r.heap) this.sendCats([r], !r.heap.sent); this.refreshRunPanel(); };
    $('#to-slopes').onclick = () => this.toSlopes(); $('#open-day').onclick = () => this.openDay();
    $('#dawn-btns').onclick = (e) => { const b = e.target.closest('[data-dawn]'); if (b) this.dawnPress(b.dataset.dawn); };
    $('#retry').onclick = () => { Save.clear(Game.map.key); location.search = '?new=' + Game.map.key; };
    $('#over-menu').onclick = () => location.replace(location.pathname);
    const leave = async (to) => { Save.write(); await Cloud.flush(Game.map.key); location.replace(location.pathname + to); };
    $('#to-menu').onclick = () => leave('');
    $('#update').onclick = () => leave(`?go=${Game.map.key}&renewed`);       // (the same resort, in the new version)
    $('#export-save').onclick = () => {
      Save.write();
      const name = Save.exportFile();
      UI.toast(name ? `Saved ${name} to your downloads. On the other computer, choose "Import save file" in the menu.` : 'Nothing to save.');
    };
    $('#finish-run').onclick = () => this.finishRun();
    $('#undo-run').onclick = () => this.undoRun();
    $('#drop-bend').onclick = () => this.dropBend(this.draft.sel);
    $('#dam-low').onclick = () => this.damHeight(-DAM.step);
    $('#dam-high').onclick = () => this.damHeight(DAM.step);
    $('#do-it').onclick = () => { const v = Net.version; this.click(); if (Net.version !== v) this.aim = null; this.updateHover(); };
    $('#more').onclick = () => $('#topbar').classList.toggle('open');
    for (const p of document.querySelectorAll('.side-panel')) p.addEventListener('pointerdown', (e) => $('#hud').classList.toggle('fold', e.target === p.firstElementChild && !$('#hud').classList.contains('fold')));
    $('#contours').onclick = () => this.toggleContours();
    $('#relief').onclick = () => this.toggleRelief();
    $('#earthworks').onclick = () => this.toggleEarthworks();
    $('#plan-mode').onclick = () => this.setPlanMode(!this.planMode);
    $('#plans-btn').onclick = () => { $('#plans-panel').hidden = !$('#plans-panel').hidden; $('#rep-panel').hidden = true; $('#rep-stat').classList.remove('active'); this.refreshPlans(); };
    this.repDay = 'today';
    $('#rep-stat').onclick = () => {
      const open = $('#rep-panel').hidden;
      $('#rep-panel').hidden = !open; $('#rep-stat').classList.toggle('active', open);
      if (open) { $('#plans-panel').hidden = true; this.refreshRep(); }
    };
    $('#rep-close').onclick = () => { $('#rep-panel').hidden = true; $('#rep-stat').classList.remove('active'); };
    for (const b of document.querySelectorAll('#rep-days button')) b.onclick = () => { this.repDay = b.dataset.day; this.refreshRep(); };
    $('#plans-close').onclick = () => { $('#plans-panel').hidden = true; };
    $('#plans-build-all').onclick = () => this.buildAllPlans();

    addEventListener('keydown', (e) => {
      if ($('#garage').firstChild) return;
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (this.tool === 'avalanche' && this.guard && this.guard.plan && (e.key === '+' || e.key === '=' || e.key === '-')) { this.damHeight(e.key === '-' ? -DAM.step : DAM.step); e.preventDefault(); return; }
      if (this.tool === 'pylons' && this.edit) {
        const ed = this.edit, T = ed.l.T;
        if ((e.key === '+' || e.key === '=' || e.key === '-') && ed.sel != null) {
          const t = ed.towers[ed.sel], step = (e.shiftKey ? 5 : 1) * (e.key === '-' ? -1 : 1);
          t.h = clamp(t.h + step, this.minPylon(T), Lifts.maxPylonH(T, Lifts.pylonType(ed.l, t))); this.applyPylons(); e.preventDefault(); return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel != null) { this.removePylon(); e.preventDefault(); return; }
        if (e.key === 'Escape') { ed.sel = null; this.applyPylons(); return; }
        if (e.key === '[' || e.key === ']') { this.stepPylon(e.key === ']' ? 1 : -1); e.preventDefault(); return; }
        if (e.key === 'Enter') { this.finishPylons(); return; }
      }
      if (this.dawn) return;
      if (Groom.mine) { if (e.key === 'Escape') this.leaveCat(); if (e.key === ' ') this.setSpeed(Game.paused ? Game.speed : 0); if (/^(Escape| |Arrow.*)$/.test(e.key)) e.preventDefault(); return; }
      const keys = { '1': 'select', '2': 'lift', '3': 'run', '4': 'cut', '5': 'bulldoze', '6': 'food', '7': 'flatten', '8': 'groom', '9': 'avalanche', '0': 'wind', m: 'snow', M: 'snow' };
      if (keys[e.key]) this.setTool(keys[e.key]);
      else if (e.key === '[' || e.key === ']') {
        this.setBrush(e.key === ']' ? 1 : -1);
      }
      else if (e.key === 'Escape') {
        if (this.tool === 'path') { const { back } = this.joining; this.setTool('select'); back(); }
        else if (this.tool === 'line') this.leaveLine();
        else if (this.tool === 'station') { this.stationLift = null; this.setTool('select'); }
        else if (this.tool === 'run') this.dropRun(); else this.setTool(this.tool === 'select' ? 'select' : this.tool);
      }
      else if (e.key === 'Enter') this.finishRun();
      else if (e.key === 'Backspace' && (this.tool === 'run' || (this.tool === 'line' && !this.draft.sel) || (this.tool === 'avalanche' && this.guard))) { this.undoRun(); e.preventDefault(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && this.tool === 'line') { this.dropBend(this.draft.sel); e.preventDefault(); }
      else if (e.key === 'h' || e.key === 'H') this.toggleContours();
      else if (e.key === 'r' || e.key === 'R') this.toggleRelief();
      else if (e.key === ' ') { this.setSpeed(Game.paused ? Game.speed : 0); e.preventDefault(); }
      else if (e.key === 't' || e.key === 'T') this.setSpeed(Game.speed === 1 / TIME_SCALE && !Game.paused ? 1 : 1 / TIME_SCALE);   // real time and back
    });
  },

  // brush sizes (m): small ones for a lift track, big ones for platforms and clearings
  BRUSHES: [8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120],
  setBrush(step, index = null) {
    const B = this.BRUSHES, k = index != null ? index : clamp(B.findIndex((b) => b >= this.brush) + step, 0, B.length - 1);
    this.brush = B[k];
    this.brushRing.scale.setScalar(this.brush);
    if ($('#flat-size')) { $('#flat-size').value = k; $('#flat-size-v').textContent = `${this.brush} m`; }
    this.updateHover();
  },

  // the tools with which a drag works on the ground; with all others a finger moves the map
  draws() {
    const t = this.tool;
    return t === 'run' || t === 'cut' || t === 'pylons' || t === 'line' || (t === 'flatten' && this.flatMode !== 'track');
  },
  // A finger doesn't hover. Where a click would spend money a tap therefore only points, which shows the plan and its
  // price, and the button in the hint bar builds it. Everywhere else a tap is a click.
  tap(e) {
    const t = this.tool, asks = t === 'lift' ? !!this.draft.a : t !== 'select' && t !== 'bulldoze' && t !== 'groom' && t !== 'avalanche' && t !== 'snow' && t !== 'wind';
    this.aim = null; this.mouse = { x: e.clientX, y: e.clientY };
    if (asks) this.aim = this.pickTerrain();
    this.updateHover();
    if (!asks) this.click();
  },
  // can what the tap points at be built?
  aimOk() {
    const t = this.tool, p = t === 'lift' ? this.liftPlanNow : t === 'food' ? this.foodPlanNow : t === 'path' ? this.joining.plan
      : t === 'flatten' ? this.trackPick && this.trackPlan : t === 'station' && this.stationPlan;
    return !!(this.aim && p && p.ok);
  },
  // a stroke that turned out to be something else
  dropStroke() {
    const st = this.stroke;
    if (!st) return;
    this.controls.enabled = true;
    if (st.cut) this.strokeEnd();                                 // (these trees are down)
    this.stroke = null;
    if (st.flat) { this.flatPlan = null; this.showGround(null); } else if (st.from != null) this.undoRun(); else if (st.on) this.undoLine();
    this.updateHover();
  },

  setTool(t, draft = null) {
    this.aim = null; $('#hud').classList.remove('fold');
    if (this.edit && t !== 'pylons') this.cancelPylons();
    this.clearPath(); this.clearLine();
    if (t !== 'lift' && this.liftLine) this.liftLine.visible = false;   // the station tool draws its own preview
    this.clearRun();
    this.tool = t;
    this.trackPick = null; this.exitMove = false;
    this.draft = t === 'lift' ? { a: null } : t === 'run' ? this.newDraft() : draft;
    if (t !== 'select') { this.closeRunPanel(); this.closeLiftPanel(); this.closeFoodPanel(); }     // (they'd lie over the tool's own panel)
    $('#lift-types').hidden = t !== 'lift';
    $('#food-types').hidden = t !== 'food';
    if (t === 'food') this.buildFoodPicker();
    this.clearFoodVis();
    $('#run-options').hidden = t !== 'run';
    $('#flat-options').hidden = t !== 'flatten';
    $('#groom-panel').hidden = t !== 'groom'; if (t === 'groom') this.refreshGroomPanel();
    $('#ava-panel').hidden = t !== 'avalanche'; $('#ava-stat').classList.toggle('active', t === 'avalanche'); this.slope = this.guard = null; this.refreshAvaPanel();
    $('#snow-panel').hidden = t !== 'snow'; this.making = this.snowAt = null; this.refreshSnowPanel();
    $('#wind-panel').hidden = t !== 'wind'; this.windAt = null; this.showWind(); this.refreshWindPanel();
    $('#pylon-panel').hidden = t !== 'pylons';
    $('#profile-dock').hidden = t !== 'pylons';
    $('#hud').classList.toggle('pylons', t === 'pylons');
    for (const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('active', b.dataset.tool === t);
    const drawing = t === 'run' || t === 'cut';
    Terrain.showSlopeMap(t === 'run' ? this.lay.diff : null);
    this.controls.mouseButtons.RIGHT = drawing ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    this.controls.touches.TWO = drawing || t === 'flatten' ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE;       // (there one finger draws)
    $('#slope-legend').hidden = t !== 'run';
    this.clearPreview();
    this.showGround(null);
    if (t === 'run') this.syncRunOptions();
    this.updateHover();
  },

  // a speed button's game speed: "real" runs the clock at real time (1x is TIME_SCALE times faster)
  speedOf(b) { return Groom.mine && +b.dataset.speed === 1 ? Groom.mine.pace / TIME_SCALE : b.dataset.speed === 'real' ? 1 / TIME_SCALE : b.dataset.speed === 'slow' ? 5 / TIME_SCALE : +b.dataset.speed; },
  // the garage, a page of its own (js/garage.js) over the game, which holds still meanwhile
  garage(on) {
    const box = $('#garage');
    if (on === !!box.firstChild) return;
    box.hidden = !on;
    if (!on) { box.replaceChildren(); if (this.beforeGarage === false) this.setSpeed(Game.speed); return; }
    this.beforeGarage = $('#hud').hidden ? null : Game.paused;
    if (this.beforeGarage === false) this.setSpeed(0);
    const f = document.createElement('iframe'); f.src = 'garage.html'; f.title = 'Garage'; f.onload = () => f.contentWindow.focus(); box.append(f);
  },
  setSpeed(s) {
    if (s === 0) Game.paused = true; else { Game.paused = false; Game.speed = s; }
    for (const b of document.querySelectorAll('[data-speed]')) {
      b.classList.toggle('active', Game.paused ? b.dataset.speed === '0' : this.speedOf(b) === Game.speed);
    }
  },

  pickTerrain(m = this.mouse) {
    if (this.aim) return this.aim;
    if (!m) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((m.x - r.left) / r.width) * 2 - 1, -((m.y - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    this.ray = ray.ray;
    let prev = 0;
    for (let t = 0; t < 60000;) {
      const step = Math.max(4, t * 0.004);
      t += step;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (!Terrain.inside(x, z)) { prev = t; continue; }
      if (y < Terrain.height(x, z)) {
        let lo = prev, hi = t;
        for (let i = 0; i < 18; i++) {
          const m = (lo + hi) / 2, mx = o.x + d.x * m, mz = o.z + d.z * m;
          if (o.y + d.y * m < Terrain.height(mx, mz)) hi = m; else lo = m;
        }
        const hx = o.x + d.x * hi, hz = o.z + d.z * hi;
        return { x: hx, z: hz, y: Terrain.height(hx, hz) };
      }
      prev = t;
    }
    return null;
  },

  // how near (m) an end must come to something to join it: a finger's or a pointer's width on the screen, SNAP at most
  snapR(p) { return clamp(((this.touch ? 28 : 14) * 2 * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.position.distanceTo(p)) / innerHeight, 8, SNAP); },

  updateHover() {
    if (!this.camera) return;
    const hit = this.pickTerrain();
    const st = this.stroke, building = this.tool === 'lift' || (this.tool === 'run' && (!this.draft.done || (st && st.end != null)));
    this.hover = null; this.snapRing.visible = false; this.joinRing.visible = false; this.cursor.visible = !!hit;
    $('#tooltip').hidden = true;
    if (hit) {
      const R = this.snapR(hit), node = building ? Net.nodeAt(hit.x, hit.z, R, st && st.own) : null;
      const junction = building && !node ? Net.nearestRunPoint(hit.x, hit.z, R, this.draft.edit, true) : null;
      this.hover = node ? { x: node.x, z: node.z, y: node.y, node }
        : junction ? { x: junction.x, z: junction.z, y: junction.y, junction } : hit;
      this.cursor.position.set(hit.x, hit.y + 3, hit.z);
      if (node) { this.snapRing.visible = true; this.snapRing.position.set(node.x, node.y + 3, node.z); }
      this.joinRing.visible = !!junction;
      if (junction) this.joinRing.position.set(junction.x, junction.y + 3, junction.z);
      if (this.tool === 'select' || this.tool === 'bulldoze' || this.tool === 'groom') {
        const f = Net.foodNear(hit.x, hit.z);
        if (f) this.showFoodTooltip(f); else this.showTooltip(Net.edgeNear(hit.x, hit.z));
      }
      if (this.tool === 'food') this.hoverFood(hit);
    }
    if (this.tool === 'pylons' && this.edit) this.hoverPylons(hit);
    if (this.tool === 'path') this.hoverFootpath(hit);
    if (this.tool === 'line') for (const { to } of this.draft.pts) if (to) {        // what an end is joined to
      const r = to.node ? this.snapRing : this.joinRing;
      r.visible = true; r.position.set(to.x, Terrain.height(to.x, to.z) + 3, to.z);
    }
    if (this.tool === 'station' && this.stationAny) { this.stationLift = hit && Net.dragNear(hit); this.stationPlan = null; }
    if (this.tool === 'station' && this.stationLift) {
      const l = this.stationLift, exit = l.T.kind === 'surface';
      const on = hit && (exit ? Net.whole(l) : [l]).map((x) => ({ ...Lifts.exitAt(x, hit), hl: x.profileP.hl })).find((q) => Math.abs(q.off) < 70 && q.s > 0 && q.s < q.hl);
      const p = this.stationPlan = on ? (exit ? Net.exitPlan(l, hit.x, hit.z, this.exitMove ? Net.exitOf(l) : null) : Net.midStationPlan(l, on.s)) : null;
      if (p) {
        const { x, z } = p.x != null ? p : hit;
        this.snapRing.visible = true; this.snapRing.position.set(x, Terrain.height(x, z) + 3, z);
        this.snapRing.material.color.set(p.ok ? 0x3dff9a : 0xff4d4d);
        if (exit && p.ok && p.home) { this.joinRing.visible = true; this.joinRing.position.set(p.home.x, Terrain.height(p.home.x, p.home.z) + 3, p.home.z); }
      }
    } else if (this.snapRing) this.snapRing.material.color.set(0x3dff9a);
    this.brushRing.visible = !!hit && (this.tool === 'cut' || this.tool === 'flatten');
    if (this.brushRing.visible) this.brushRing.position.set(hit.x, hit.y + 4, hit.z);
    this.updatePreview();
  },

  showTooltip(e) {
    const tt = $('#tooltip');
    if (!e || !this.mouse || this.touch) return;
    if (e.kind === 'lift') {
      const w = Net.lineInfo(e), h = w.head;            // a bent Poma shows as the one lift it is
      tt.innerHTML = `<b>${h.name} · ${h.T.name}</b>${w.open ? '' : ' <span class="neg">CLOSED</span>'}${h.windHold ? ` <span class="neg">🌬️ stopped by the wind (gusts of ${Math.round(h.wind || 0)} km/h ${Wind.where(h)}, limit ${h.T.windMax})</span>` : ''}${h.shut ? `<br><span class="neg">❄ ${Avalanche.why(h)}</span>` : ''}${w.issues.length ? ' <span class="neg">⚠ failed inspection</span>' : ''}<br>
        ${fmt(w.len)} m long · climbs ${fmt(w.vert)} m · ${w.towers} towers${w.bends ? ` · ${w.bends} bend${w.bends > 1 ? 's' : ''}` : ''}<br>
        ${fmt(Lifts.capacity(h))} skiers/h · ride ${(w.ride / 60).toFixed(1)} min<br>
        queue ${h.queue.length}${h.queue.length ? ` · wait ~${Math.round(Lifts.waitTime(h) / 60)} min` : ''}` +
        (this.tool === 'select' ? '<br><span class="dim">Click for options</span>' : '');
    } else {
      tt.innerHTML = `<b style="color:${e.diff === 2 ? '#fff' : DIFF[e.diff].css}">${e.name} · ${DIFF[e.diff].name}</b><br>
        ${(e.len / 1000).toFixed(2)} km · drop ${fmt(e.drop)} m<br>steepest ${Math.round(e.maxG * 100)}%${e.planned ? '' : `<br>snow: ${Groom.word(e)}`}${e.shut ? `<br><span class="neg">❄ ${Avalanche.why(e)}</span>` : ''}${this.tool === 'select' ? '<br><span class="dim">Click for options</span>' : ''}`;
    }
    if (e.planned) tt.innerHTML += `<br><span class="plan-tag">📐 plan · about ${money(Net.planCost(e).total)} to build</span>`;
    if (this.tool === 'bulldoze') tt.innerHTML += e.planned ? '<br><span class="neg">Click to delete this plan</span>' : `<br><span class="neg">Click to remove · refund ${money((e.kind === 'lift' ? Net.lineInfo(e).cost : e.cost) / 2)}</span>`;
    tt.style.left = this.mouse.x + 16 + 'px'; tt.style.top = this.mouse.y + 16 + 'px';
    tt.hidden = false;
  },

  clearPreview() {
    if (this.liftLine) this.liftLine.visible = false;
  },

  updatePreview() {
    this.clearPreview();
    const h = this.hover, t = this.tool, d = this.draft;
    let hint = '';
    const at = h ? `<span class="dim">${Math.round(Terrain.elev(h.y))} m · slope ${Math.round(Terrain.slope(h.x, h.z) * 100)}%</span>` : '';
    $('#finish-run').hidden = $('#undo-run').hidden = $('#drop-bend').hidden = $('#dam-low').hidden = $('#dam-high').hidden = true;
    if (t === 'select' && Game.morning) hint = this.morningHint();
    else if (t === 'select' && Game.night) hint = this.sending ? `<b>Tap the piste</b> that the ${CATS[this.sending.type].name} should groom now` : this.nightHint();
    else if (t === 'select' && this.touch) hint = 'One finger moves the map. Two zoom, turn and tilt it. Tap a lift, a run or a restaurant for its options.';
    else if (t === 'select') hint = 'Drag to rotate · right-drag to pan · scroll to zoom toward the cursor · WASD/arrows move · Q/E turn · double-click to fly there · click a lift, a run or a restaurant for its options.';
    else if (t === 'bulldoze') hint = 'Click a lift, run or restaurant to remove it (50% refund).';
    else if (t === 'flatten' && this.flatMode === 'track') {
      // pick the drag lift under the pointer and show what grading its track takes
      const e = h && Net.edgeNear(h.x, h.z), l = e && e.kind === 'lift' && e.T.kind === 'surface' ? Net.head(e) : null;
      if (l !== this.trackPick) {
        this.trackPick = l; this.showGround(null);
        this.trackPlan = l ? Net.gradeTrackPlan(l) : null;
        if (this.trackPlan && this.trackPlan.ops.length) {
          const ew = Terrain.computeEarthwork(this.trackPlan.ops[0]);
          this.showGround(new Map(ew.ks.map((k, n) => [k, ew.dhs[n]])), [], ew.fine);
        }
      }
      const tp = this.trackPlan, w = l && Net.lineInfo(l);
      hint = !l ? '<b>Lift track</b>: point at a T-bar or Poma to grade its riders\' track in one go.'
        : `<b>${l.name}</b>: ${w.issues.some((i) => i.includes('track')) ? '<span class="warn">track not graded</span>' : 'track passes'} · ` +
          (tp.ok ? `${fmt(tp.volume)} m³ of earthworks${tp.trees ? ` · ${tp.trees} trees` : ''} · <b>${money(tp.cost)}</b> · click to grade it` : `<span class="neg">${tp.msg}</span>`);
    }
    else if (t === 'flatten') {
      const fs = this.stroke && this.stroke.flat, fp = this.flatPlan;
      const doing = this.flatMode === 'smooth' ? '<b>Smoothing</b>' : this.flatMode === 'back' ? '<b>Putting the mountain back</b>' : this.flatMode === 'raise' || this.flatMode === 'lower' ? `<b>${this.flatMode === 'raise' ? 'Raising' : 'Lowering'}</b> by ${this.flatBy} m` : this.flatMode === 'slope' && fp ? `Even slope <b>${fmt(Terrain.elev(fs.y))} → ${fmt(Terrain.elev(fp.op.pts[fp.op.pts.length - 1].y))} m</b>` : fs ? `Levelling to <b>${fmt(Terrain.elev(fs.y))} m</b>` : '';
      hint = fs && fp ? (fp.ok ? `${doing}${fp.ew.cut >= 1 ? ` · ${fmt(fp.ew.cut)} m³ dug away` : ''}${fp.ew.fill >= 1 ? ` · ${fmt(fp.ew.fill)} m³ filled up` : ''}${fp.trees ? ` · ${fp.trees} ${fp.trees > 1 ? 'trees' : 'tree'}` : ''} · <b>${money(fp.cost)}</b> · release to build` : `<span class="neg">${fp.msg}</span>`)
        : `<b>${FLAT[this.flatMode][0]}</b>: ${FLAT[this.flatMode][1]} · ` +
          `Brush ${this.brush} m, <span class="dim">[ ] to resize</span> · earthworks €${EARTH_COST.toFixed(2)}/m³, trees ${money(TREE_COST)}${at ? ` · ${at}` : ''}`;
    }
    else if (t === 'food') {
      const fp = this.foodPlanNow, T = FOOD_TYPES[this.foodType];
      hint = !fp ? `<b>${T.name}</b>: point near a lift station, a piste or a lodge. Pick another type on the right.` :
        !fp.ok ? `<span class="neg">${fp.msg}</span>${fp.x != null && Terrain.inside(fp.x, fp.z) ? ` · view here ${stars(Terrain.view(fp.x, fp.z))}` : ''}` :
        `<b>${T.name}</b> · view <b>${stars(Terrain.view(fp.x, fp.z))}</b>${T.deck ? '' : viewPrice(fp)} · ${T.deck ? '' : `${T.seats} seats · `}${fmt(fp.walk)} m footpath to ${fp.attach.node ? (fp.attach.node.base ? fp.attach.node.name : fp.attach.node.lifts.length ? 'the lift station' : 'the piste') : fp.attach.junction.run.name} · ` +
        `<b>${money(fp.cost)}</b>${fp.trees ? ` <span class="dim">(incl. ${fp.trees} trees)</span>` : ''} · ${money(T.op)}/day to run — click to build`;
    }
    else if (t === 'path') {
      const { plan: fp, from } = this.joining;
      hint = !fp ? `Point at a lodge, a lift station, a restaurant or a piste to join ${from} to · Esc to cancel` :
        !fp.ok ? `<span class="neg">${fp.msg}</span>` :
        `Click to lay a <b>${Math.round(fp.d)} m footpath</b> here (free)${fp.t.junction ? `, joining ${fp.t.junction.run.name} at a junction` : ''} · Esc to cancel`;
    }
    else if (t === 'line' && d.plan) {
      const P = d.plan;
      hint = this.lineHint();
      $('#undo-run').hidden = false; $('#undo-run').textContent = d.undo.length ? '↶ Undo' : 'Cancel';
      $('#drop-bend').hidden = !d.sel;
      $('#finish-run').hidden = !P.changed; $('#finish-run').disabled = !P.ok;
      $('#finish-run').textContent = !P.ok ? 'Not possible like this' : `${d.l.planned ? 'Change the plan' : 'Move it'} · ${money(P.cost)}`;
    }
    else if (t === 'station' && this.stationLift) {
      const l = this.stationLift, sp = this.stationPlan, to = sp && sp.ok && sp.home && Net.joinedTo(sp.home);
      hint = !sp ? (l.T.kind === 'surface' ? `${this.touch ? 'Tap the snow' : 'Point'} beside ${l.name}'s track, on the side where riders should let go halfway` : `${this.touch ? 'Tap' : 'Point at'} ${l.name}'s line to place an intermediate station`) :
        sp.ok && l.T.kind === 'surface' ? `Click to ${this.exitMove ? 'move the' : 'put a middle'} drop-off here, ${fmt(sp.up)} m up, on the ${sp.side > 0 ? 'right' : 'left'} · <b>${money(sp.cost)}</b> · ${to ? `a short path joins it to ${to}` : 'then start a piste there'} · Esc to cancel` :
        sp.ok ? `Click to build a station here, ${Math.round(sp.s)} m up the line · <b>${money(sp.cost)}</b>${sp.raise > 4 ? ` · on this slope it stands ${Math.round(sp.raise)} m high; level the ground first (Terraform) for a lower one` : ''} · Esc to cancel` : `<span class="neg">${sp.msg}</span>`;
    }
    else if (t === 'station') hint = `<b>Middle drop-off</b>: ${this.touch ? 'tap the snow' : 'point'} beside the track of a T-bar or Poma, on the side where riders should let go`;
    else if (t === 'pylons' && this.edit) {
      const e = this.edit;
      hint = e.ret != null ? 'Click to place a pylon under the empty rope here, or to take away one you placed'
        : e.hover != null ? 'Drag to move this pylon along the line · click to select it'
        : e.ghost != null ? `Click to add a pylon here (${money(Lifts.towerPrice(e.l.T, e.l.T.towerH, Lifts.pylonType(e.l)))})`
        : 'Point at the lift line to add a pylon · drag pylons to move them · <b>+ / −</b> height (Shift = 5 m) · <b>Del</b> removes · <b>Enter</b> done';
    }
    else if (t === 'groom') hint = Game.night ? '<b>The groomers are out.</b> ☀ Next day ends the night.' : '<b>Grooming</b>: click a piste to see its snow, and to groom it or leave it bumpy';
    else if (t === 'avalanche' && this.guard) {
      const g = this.guard, p = g.plan || Avalanche.pick(g.spots, g.type);
      hint = this.guardHint();
      $('#undo-run').hidden = false; $('#undo-run').textContent = g.spots.length ? '↶ Undo' : 'Cancel';
      $('#finish-run').hidden = !p.n; $('#finish-run').disabled = !!p.msg || p.cost > Game.money; $('#finish-run').textContent = `Build · ${money(p.cost)}`;
      if (g.plan) { $('#dam-low').hidden = $('#dam-high').hidden = false; $('#dam-low').disabled = g.high <= DAM.low; $('#dam-high').disabled = g.high >= DAM.high; }
    }
    else if (t === 'avalanche') hint = '<b>Avalanches</b>: click a coloured slope to manage it · <span style="color:#ff8a80">red</span> has no protection, <span style="color:#8ec5ff">blue</span> is shot down, <span style="color:#8fe3a2">green</span> is held or turned · <span style="color:#ffb074">orange</span>: how far the snow would run now';
    else if (t === 'snow') {
      const m = this.making, q = m && m.spots && m.spots.length ? Snow.quote(m.type, m.spots, m.move) : null, cost = q ? q.cost : m && m.plan ? m.plan.cost : null;
      hint = this.snowHint(q);
      $('#undo-run').hidden = !m; if (m) $('#undo-run').textContent = m.spots && m.spots.length ? '↶ Undo' : m.pond ? 'Later' : 'Cancel';
      $('#finish-run').hidden = cost == null; if (cost != null) { const free = this.onPaper(m); $('#finish-run').disabled = !free && cost > Game.money; $('#finish-run').textContent = free ? `Save the plan · ${money(cost)}` : `${m.pond ? 'Connect' : m.size ? 'Dig it' : m.move ? 'Move it' : 'Buy'} · ${money(cost)}`; }
    }
    else if (t === 'wind') {
      const p = this.windAt, dir = Wind.view && Wind.view.dir != null ? Wind.view.dir : null, d = dir == null ? Game.weather.dir : dir, k = p && Avalanche.key(p.x, p.z);
      if (!p) hint = '<b>Wind</b>: click the ground to see how hard it blows there and how the snow lies';
      else { const [u, v] = Wind.flow(p.x, p.z, d), g = Wind.gust(p.x, p.z, 10, d) * (dir == null ? Game.gale() : STORM * FREE), s = dir == null ? Wind.share[k] : Wind.storm(dir)[k] / 30;
        hint = `<b>${Math.round(Terrain.elev(p.y))} m</b> · gusts of <b>${Math.round(g)} km/h</b>${g > 5 ? ` from the ${FROM[(Math.round((Math.atan2(-u, v) * 4) / Math.PI) + 8) % 8]}` : ''} · ${s < 0.75 ? `${Math.round(100 - s * 100)}% of the loose snow is blown away` : s > 1.25 ? `<b>${s.toFixed(1)} times</b> the usual snow, drifted in` : 'snow lies as it fell'}${dir == null ? ` (${Math.round(s * Game.pack)} cm)` : ''}`; }
    }
    else if (t === 'cut') {
      const n = h ? Terrain.treesNear([h], this.brush).length : 0;
      hint = (this.touch ? `Drag over trees to fell them · <b>${money(TREE_COST)}</b> each` : `Click or drag to fell trees · ${n} under the brush · <b>${money(n * TREE_COST)}</b> · <span class="dim">[ ] brush size · right-drag to rotate</span>`) +
        `<br><span class="dim">Forest left: ${Math.round(Game.forestLeft() * 100)}%. Clear more than 10% and the views suffer, so fewer visitors come.</span>`;
    }
    else if (t === 'lift') {
      const T = LIFT_TYPES[this.liftType];
      if (!d.a) hint = `<b>${T.name}</b>: click the bottom station, snapping to a lodge or run end. Pick another type on the right.`;
      else if (!h && d.from) hint = `Next section from ${d.from.name}'s top station: point where the new section should end · Esc to cancel`;
      else if (!h) hint = `<b>${T.name}</b>: point where the top station should stand · Esc to cancel`;
      else if (h) {
        const plan = Net.liftPlan(this.liftType, d.a, h, this.planMode, this.manualPylons);
        this.liftPlanNow = plan;
        const pts = Lifts.previewGeometry(T, plan.a, plan.P);
        this.liftLine.geometry.dispose();
        this.liftLine.geometry = new THREE.BufferGeometry();
        this.liftLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.liftLine.material.color.set(plan.ok ? 0x3dff9a : 0xff4d4d);
        this.liftLine.visible = true;
        const cap = (T.seats * (T.group ? T.group[0] : 1) / (T.kind === 'tram' ? (plan.len / T.speed + T.dwell) * (T.single ? 2 : 1) : T.interval)) * 3600;   // as Lifts.interval
        hint = (plan.joinWith ? `<b class="join">Continues ${plan.joinWith.name} ${T.bends ? `round a curve pylon (turns ${Math.round(plan.bendDeg)}°, max ${Lifts.maxBend(T, Lifts.bendStyle(plan.joinWith))}°)` : `through an ${plan.bendDeg > 3 ? `angle station (turns ${Math.round(plan.bendDeg)}°)` : 'intermediate station'}`}</b> · ` : '') +
          (d.from && !plan.joinWith ? `<b class="join">Transfer station: skiers change from ${d.from.name} to this ${T.name.toLowerCase()} beside its top station</b>` +
            (Lifts.canHaveStations(d.from.T) && this.liftType !== d.from.type ? ` <span class="dim">(pick ${d.from.T.name} to share one station and let them ride through)</span>` : '') + ' · ' : '') +
          (plan.a.moved || plan.b.moved ? '<span class="dim">Station moved next to the existing building, joined by a footpath</span> · ' : '') +
          (plan.crossed && plan.crossed.length ? `<span class="warn">⚠ crosses ${plan.crossed.map((x) => x.name).join(', ')}</span> · ` : '') +
          `${fmt(plan.len)} m · climbs ${fmt(plan.vert)} m · ${plan.towers} towers · ${fmt(cap)} skiers/h · ride ${(plan.len / T.speed / 60).toFixed(1)} min · <b>${money(plan.cost)}</b>` +
          (plan.trees ? ` <span class="dim">(incl. ${plan.trees} trees to fell)</span>` : '') +
          (plan.ok && plan.steep ? ` · <span class="warn">⚠ ${plan.steep}</span>` : '') +
          (plan.ok && plan.rough ? ` · <span class="warn">⚠ ${plan.rough}</span>` : '') + (plan.ok ? ` · ${this.windy(T, [[plan.P, plan.a]])}` : '') +
          (plan.ok ? ' — click to build' : ` — <span class="neg">${plan.msg}</span>`) + ' · Esc to cancel';
      }
    } else if (t === 'run') {
      this.queueRun();
      hint = this.runHint(h);
      $('#finish-run').hidden = d.pts.length < 2 || (d.done && !this.touch); $('#undo-run').hidden = !this.touch || !d.undo.length; $('#undo-run').textContent = '↶ Undo';
      $('#finish-run').textContent = d.done ? this.buildLabel() : `End it here${this.touch ? '' : ' ⏎'}`; $('#finish-run').disabled = d.done && !(d.plan && d.plan.ok);
    }
    if (this.touch) hint = fingerWords(hint) + (t === 'run' || t === 'cut' || (t === 'flatten' && this.draws()) ? '<br><span class="dim">Two fingers move the map.</span>' : '');
    $('#do-it').hidden = !this.aimOk();
    if (this.aim) $('#do-it').textContent = t === 'path' ? 'Join here' : t === 'flatten' ? 'Grade it' : t === 'lift' && this.planMode ? 'Save the plan' : t === 'station' && this.exitMove ? 'Move it here' : 'Build it here';
    if (t !== 'run' && t !== 'flatten' && t !== 'snow') this.showGround(null);
    if (this.planMode && (t === 'lift' || t === 'run') || t === 'snow' && this.onPaper()) hint = '<b class="plan-tag">📐 PLANNING</b> nothing is paid until you build it from the Plans panel · ' + hint;
    $('#hint').innerHTML = hint + (at ? ' ' + at : '');
  },

  // the Remove tool and the Plans list ask first: one stray click shouldn't cost a cable car
  askRemove(e) {
    if (e.kind === 'pond') return this.dropSnow(e);
    const lift = e.kind === 'lift';
    if (lift) e = Net.head(e);
    const w = lift ? Net.lineInfo(e) : null;
    const what = lift ? `${e.name} (${e.T.name}, ${fmt(w.len)} m)` : `${e.name} (${DIFF[e.diff].name.toLowerCase()} piste, ${fmt(e.len)} m)`;
    const line = lift && !w.bends && Net.lineOf(e).length > 1 ? `<p>This is one section of a line with ${Net.lineOf(e).length} sections; the others stay.</p>` : '';
    const body = e.planned ? `<p>The plan is deleted. Nothing was paid for it yet.</p>`
      : `<p>${lift ? `The lift, its stations${w.bends ? ', curve pylons' : ''} and pylons are` : 'The piste is'} removed and you get back ${money((lift ? w.cost : e.cost) / 2)}, half of what it cost.</p>${line}<p class="danger">This can't be undone.</p>`;
    UI.ask(e.planned ? `Delete the plan for ${what}?` : `Remove ${what}?`, body, e.planned ? 'Delete plan' : 'Remove', () => {
      if (!(lift ? Net.lifts : Net.runs).includes(e)) return;           // already gone
      if (e === this.panelLift) this.closeLiftPanel();
      if (e === this.panelRun) this.closeRunPanel();
      Net.remove(e); UI.toast(e.planned ? `Deleted the plan for ${e.name}` : `Removed ${e.name}. Refund ${money((lift ? w.cost : e.cost) / 2)}`);
      Save.write(); this.refreshPlans(); this.updateHover();
    });
  },

  click() {
    if (UI.asking) return;
    if (this.dawn) return this.dawnTap();
    const h = this.hover, t = this.tool, d = this.draft;
    if (t === 'bulldoze' && h && Snow.at(h.x, h.z)) this.dropSnow(Snow.at(h.x, h.z));
    else if (t === 'bulldoze' && h && Net.foodNear(h.x, h.z)) {
      const f = Net.foodNear(h.x, h.z), name = f.food.name, refund = FOOD_TYPES[f.food.type].cost * 0.5;
      UI.ask(`Remove ${name}?`, `<p>The ${FOOD_TYPES[f.food.type].name.toLowerCase()} is demolished and you get back ${money(refund)}, half of what it cost.</p><p class="danger">This can't be undone.</p>`,
        'Remove', () => { if (!Net.nodes.includes(f)) return; Net.removeFood(f); UI.toast(`Removed ${name}. Refund ${money(refund)}`); Save.write(); this.updateHover(); });
    } else if (t === 'flatten' && h && this.flatMode === 'track') {
      const l = this.trackPick;
      if (!l) return UI.toast('Point at a T-bar or Poma');
      const r = Net.gradeTrack(l);
      if (!r.ok) return UI.toast(r.msg);
      this.trackPick = null; this.showGround(null);
      UI.toast(`Graded ${l.name}'s track: ${fmt(r.volume)} m³ of earthworks for ${money(r.cost)}${r.raised.length ? '; some pylons were raised to keep the rope clear' : ''}${r.issues.length ? `. Still failing: ${r.issues[0]}` : '. It passes.'}`);
      if (this.earthOn) this.refreshEarthworks();
      Save.write(); this.updateHover();
    } else if (t === 'flatten' && h) {
      this.applyFlatten({ y: Terrain.height(h.x, h.z), pts: [{ x: h.x, z: h.z }] });
    } else if (t === 'food') {
      const fp = this.foodPlanNow;
      if (!fp) return;
      if (!fp.ok) return UI.toast(fp.msg);
      const n = Net.buildFood(fp);
      if (!n) return UI.toast('That piste changed, point at it again');
      UI.toast(`Built ${n.food.name}, a ${fp.T.name.toLowerCase()} with ${fp.T.seats} seats, for ${money(fp.cost)}. Guests will come here for coffee and lunch.`);
      Save.write(); this.updateHover();
    } else if (t === 'bulldoze') {
      const e = h && Net.edgeNear(h.x, h.z);
      if (e) this.askRemove(e);
    } else if (t === 'path') {
      const { n, from, back, plan } = this.joining;
      if (!plan) return;
      const r = plan.ok ? Net.addFootpathAt(n, plan.t) : plan;
      if (!r.ok) return UI.toast(r.msg);
      UI.toast(`${from[0].toUpperCase() + from.slice(1)} joined by a ${Math.round(r.d)} m footpath. Skiers can walk it both ways.`);
      Save.write(); this.setTool('select'); back();
      return;
    } else if (t === 'line') {
      const { k } = (this.stroke && this.stroke.grab) || {};
      d.sel = this.isBend(k) ? k : 0;
      this.drawLine();
    } else if (t === 'station' && this.stationLift) {
      const l = this.stationLift, p = this.stationPlan, exit = l.T.kind === 'surface';
      if (!p) return;
      const moved = this.exitMove, r = moved ? Net.moveExit(p) : exit ? Net.addExit(p) : Net.addMidStation(l, p.s);
      if (!r.ok) return UI.toast(r.msg);
      const paid = r.cost ? ` for ${money(r.cost)}` : '';
      UI.toast(moved ? `Moved the drop-off of ${l.name}${paid}` : exit ? `${l.name} has a middle drop-off${paid}. ${r.home ? 'Riders let go there if they like the pistes from it better, or when nothing further up is open for them.' : 'Start a piste there, or join it with a footpath: until then nobody gets off.'}`
        : `Built a station on ${l.name}${paid}. ` + (l.T.kind === 'tram' ? 'It now runs as two tramways, each with its own pair of cabins. Skiers can get off there or change cabins and carry on.' : 'Skiers can get on and off there, or stay on.'));
      this.stationLift = null; Save.write(); this.setTool('select'); this.openLiftPanel(l);
      return;
    } else if (t === 'pylons' && this.edit) {
      const e = this.edit;
      if (e.ret != null) { this.toggleReturnPylon(e.ret); return; }
      if (e.hover != null) { this.selectPylon(e.hover); return; }
      else if (e.ghost != null) {
        e.towers.push({ s: e.ghost, h: e.l.T.towerH });
        e.hover = null; e.ghost = null;
        this.selectPylon(e.towers.length - 1);
        return;
      }
      this.applyPylons();
      return;
    } else if (t === 'avalanche' && this.guard) {
      if (h) this.placeGuard(h);
    } else if (t === 'avalanche') {
      const s = h && Avalanche.at(h.x, h.z);
      if (s) { this.slope = s; this.refreshAvaPanel(); $('#ava-panel').scrollTop = 0; }
    } else if (t === 'snow') {
      if (h) this.snowClick(h);
    } else if (t === 'wind') {
      this.windAt = h || null; this.updateHover();
    } else if (t === 'groom') {
      const e = h && Net.edgeNear(h.x, h.z);
      if (e && e.kind === 'run') { this.setTool('select'); this.openRunPanel(e); }
    } else if (t === 'select' && Groom.mine) {                    // (the wheel is in the player's hands)
    } else if (t === 'select' && this.sending) {
      const p = h && Net.nearestRunPoint(h.x, h.z, 45, null, true);        // (also under a lift)
      if (p) this.sendCat(this.sending, p.run);
    } else if (t === 'select') {
      const f = h && Net.foodNear(h.x, h.z), o = h && !f && Snow.at(h.x, h.z);
      if (o) { this.setTool('snow'); this.snowAt = o; return this.refreshSnowPanel(); }
      this.closeRunPanel();
      if (f) { this.closeLiftPanel(); return this.openFoodPanel(f); }
      this.closeFoodPanel();
      const e = h && Net.edgeNear(h.x, h.z);
      if (e && e.kind === 'lift') this.openLiftPanel(e); else this.closeLiftPanel();
      if (e && e.kind === 'run') this.openRunPanel(e);
    } else if (t === 'lift' && h) {
      if (!d.a) d.a = { ...h };
      else {
        const plan = Net.liftPlan(this.liftType, d.a, h, this.planMode, this.manualPylons);
        if (!plan.ok) return UI.toast(plan.msg);
        plan.planned = this.planMode;
        const l = Net.buildLift(plan);
        UI.toast(plan.planned ? `📐 Planned ${l.name} ${l.T.name}: about ${money(plan.cost)} when you build it` : `${l.name} ${l.T.name} built for ${money(plan.cost)}`);
        this.refreshPlans();
        Save.write();
        this.draft = { a: null };
        if (plan.manual) { l.awaitInspection = true; return this.openPylons(l); }
      }
    } else if (t === 'cut' && h) {
      const n = Game.cutAt(h.x, h.z, this.brush);
      if (n) { UI.toast(`Felled ${n} trees for ${money(n * TREE_COST)}`); Save.write(); }
      else if (Terrain.treesNear([h], this.brush).length) UI.toast('Not enough money');
    } else if (t === 'run' && h) this.clickRun(h);
    this.updateHover();
  },

  // The ground as planned work would leave it, tinted where it is dug away (orange) or filled up (green); null = as it is.
  showGround(changes, felled = [], fine = null) {
    const q = Terrain.showEarth(changes, felled, fine), c = Terrain.cell;
    if (q) Net.redrawRuns({ x0: q.i0 * c, x1: q.i1 * c, z0: q.j0 * c, z1: q.j1 * c });
    if (this.earthMesh) { this.scene.remove(this.earthMesh); this.earthMesh.geometry.dispose(); this.earthMesh.material.dispose(); this.earthMesh = null; }
    if (this.allEarth) this.allEarth.visible = !changes;
    if (changes && changes.size) { this.earthMesh = Terrain.earthOverlay(changes); this.scene.add(this.earthMesh); }
  },

  // ---------- laying a run ----------
  // The draft: the points its curve runs through, `done` once it has an end (its points can be dragged then), and
  // `edit`, the run it replaces. `plan` is what building it would come to, worked out again whenever it changes.
  newDraft() { return { pts: [], undo: [], done: false, edit: null, leg: null, plan: null, rev: 0 }; },

  // the points from the end of the line so far to `h`
  legTo(h) {
    const P = this.draft.pts, last = P[P.length - 1], before = P[P.length - 2];
    if (!last || flatDist(last, h) < 5) return null;
    if (!this.lay.find || (this.stroke && this.stroke.from != null)) return { pts: [{ ...h }], found: true };    // drawn by hand
    const way = Piste.route({ x: last.x, z: last.z, dir: before && { x: last.x - before.x, z: last.z - before.z } }, h, degToGrade(RUN_DEG[this.lay.diff]), this.draft.edit);
    if (!way) return { pts: [{ ...h }], found: flatDist(last, h) < 60 };            // (over a few metres there is no way to look for)
    way[way.length - 1] = { ...h };
    return { pts: way, found: true };
  },
  planRun(pts) {
    const L = this.lay, d = this.draft;
    return Net.runPlan(pts.map((p) => ({ ...p })), this.planMode && !d.edit || !!(d.edit && d.edit.planned), L.shape ? RUN_DEG[L.diff] : null, L.bridge, L.width, d.edit);
  },
  clickRun(h) {
    const d = this.draft;
    if (d.done) return;
    if (!d.pts.length) { d.pts = [{ ...h }]; d.undo = [0]; d.rev++; return; }
    const leg = this.legTo(h);
    if (!leg) return;
    if (!leg.found) return UI.toast(this.noWay());
    d.undo.push(d.pts.length); d.pts = d.pts.concat(leg.pts); d.rev++;
    this.endRun();
  },
  // a lift, a lodge or another piste ends the line
  endRun() { const d = this.draft, end = d.pts[d.pts.length - 1]; if (d.pts.length > 1 && ((end.node && end.node !== d.pts[0].node) || end.junction)) d.done = true; },
  noWay() { return `No ${DIFF[this.lay.diff].name.toLowerCase()} way down from there to here: it is uphill, too steep or blocked by cliffs. Click somewhere nearer, pick a steeper colour, or hold and drag to draw the line yourself.`; },
  undoRun() {                                          // Backspace: the last click goes
    if (this.tool === 'line') return this.undoLine();
    if (this.tool === 'avalanche') { if (!this.guard.spots.pop()) { this.guard = null; $('#hud').classList.remove('fold'); } else if (this.guard.plan) return this.drawDam(); this.refreshAvaPanel(); return this.updateHover(); }
    if (this.tool === 'snow') return this.undoSnow();
    const d = this.draft;
    if (!d.undo.length) return;
    d.done = false; d.pts.length = Math.min(d.pts.length, d.undo.pop()); d.rev++; this.updateHover();
  },
  dropRun() {                                          // Escape: the draft goes; a run being changed stays as it was
    const r = this.draft.edit;
    if (r) { this.setTool('select'); this.openRunPanel(r); } else this.setTool('run');
  },
  finishRun() {                                        // Enter: first the end of the line, then build it
    const d = this.draft;
    if (this.tool === 'line') return this.finishLine();
    if (this.tool === 'avalanche') return this.guard && this.buildGuards();
    if (this.tool === 'snow') return this.buildSnow();
    if (this.tool !== 'run' || d.pts.length < 2) return;
    if (d.move) this.drawRun();
    if (!d.done) { d.done = true; d.rev++; return this.updateHover(); }
    const plan = this.planRun(d.pts), old = d.edit;
    if (!plan.ok) return UI.toast(plan.msg);
    this.clearRun();
    if (old) {
      Net.changeRun(old, plan);
      UI.toast(old.planned ? `📐 Changed the plan for ${old.name}` : `Changed ${old.name} (${DIFF[old.diff].name}) for ${money(plan.cost)}`);
    } else {
      plan.planned = this.planMode;
      const r = Net.buildRun(plan);
      UI.toast(plan.planned ? `📐 Planned ${r.name} (${DIFF[r.diff].name}): about ${money(plan.cost)} when you build it` : `${r.name} (${DIFF[r.diff].name}) built for ${money(plan.cost)}`);
    }
    this.refreshPlans(); this.refreshEarthworks();
    Save.write();
    if (old) { this.setTool('select'); this.openRunPanel(old); } else this.setTool('run');
  },
  buildLabel() {
    const { plan, edit } = this.draft, free = edit ? edit.planned : this.planMode;
    return !plan || !plan.ok ? 'Can\'t be built like this' : `${edit ? 'Change it' : free ? 'Save the plan' : 'Build it'} · ${free ? 'about ' : ''}${money(plan.cost)}`;
  },

  // Changes are drawn at most every 25 ms, and only when something is different.
  queueRun() {
    const key = () => { const d = this.draft, h = d.done || !d.pts.length ? null : this.hover; return [d.rev, d.done, h && [Math.round(h.x / 3), Math.round(h.z / 3), h.node && h.node.id, !!h.junction], ...Object.values(this.lay), this.planMode, Net.version, Terrain.version].join(); };
    if (this.runTimer || key() === this.runKey) return;
    this.runTimer = setTimeout(() => { this.runTimer = null; if (this.tool === 'run') { this.runKey = key(); this.drawRun(); } }, 25);
  },
  drawRun() {
    const d = this.draft, h = this.hover, L = this.lay;
    if (d.move) { d.pts = Piste.moveEnd(...d.move, L.find ? degToGrade(RUN_DEG[L.diff]) : null, d.edit); d.move = null; }
    d.leg = !d.done && d.pts.length && h ? this.legTo(h) : null;
    const pts = d.leg ? d.pts.concat(d.leg.pts) : d.pts, P = d.plan = pts.length > 1 ? this.planRun(pts) : null;
    this.clearDraft();
    if (P && P.dense) {
      this.showGround(P.ew ? new Map(P.ew.ks.map((k, n) => [k, P.ew.dhs[n]])) : new Map(), P.felled || [], P.ew && P.ew.fine);
      this.preview = Piste.skin(P.dense, P.width, P.colors, Net.fieldsNear(boxOf(P.dense, 40), d.edit), 'draft'); this.scene.add(this.preview);
      P.over = tooSteep(P.dense, L.diff).map((s) => ({ g: s.g, p: P.dense[s.at] }));
      if (P.over.length) this.signSteep(P.over, L.diff); else if (P.maxG > 0.05) this.signSteep([{ g: P.maxG, p: P.dense[P.steepAt] }]);
    } else this.showGround(null);
    if (d.done) {
      this.handles = new THREE.Group();
      d.pts.forEach((p, k) => {
        const end = !k || k === d.pts.length - 1, s = new THREE.Sprite(this.dotMat(!end ? '#fff' : Net.joinedTo(p, d.edit) ? '#3dff9a' : '#ffb347'));
        s.scale.setScalar(end ? (this.touch ? 0.045 : 0.03) : 0.022); s.position.set(p.x, Terrain.facet(p.x, p.z).y + 2, p.z); s.renderOrder = end ? 13 : 12; this.handles.add(s);
      });
      this.scene.add(this.handles);
    }
    this.runResult();
    this.updatePreview();
  },
  // a round handle: white, or another colour with a sign on it
  dotMat(fill = '#fff', sign = '') {
    const all = this._dots || (this._dots = {}), key = fill + sign;
    if (all[key]) return all[key];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 9; g.strokeStyle = '#1b2430'; g.stroke();
    if (sign) { g.fillStyle = '#1b2430'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign, 32, 34); }
    return (all[key] = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), sizeAttenuation: false, depthTest: false }));
  },
  clearDraft() {
    if (this.preview) { this.scene.remove(this.preview); this.preview.geometry.dispose(); this.preview = null; }
    if (this.handles) { this.scene.remove(this.handles); this.handles = null; }
    this.clearSteep();
  },
  // signs over steep places on the mountain, { g, p } each; diff: the colour they are too steep for (without: only how steep it is)
  signSteep(spots, diff = null) {
    spots.slice(0, 8).forEach(({ g, p }, k) => this.steepTags.push(Labels.add(diff == null ? `steepest ${Math.round(g * 100)}%`
      : `▲ ${Math.round(g * 100)}%${k ? '' : ` · too steep for ${DIFF[diff].name.toLowerCase()}`}`, `steep at${diff == null ? ' fine' : ''}`, { x: p.x, y: p.y + 4, z: p.z })));
  },
  clearSteep() {
    for (const t of this.steepTags) t.remove();
    this.steepTags = [];
    if (this.steepBand) { this.scene.remove(this.steepBand); for (const m of this.steepBand.children) m.geometry.dispose(); this.steepBand = null; }
  },
  clearRun() {
    clearTimeout(this.runTimer); this.runTimer = null; this.runKey = null;
    if (this.tool !== 'run') return;
    this.clearDraft(); this.showGround(null);
    if (this.draft && this.draft.edit) this.draft.edit.vis.visible = true;
    $('#ro-result').hidden = true;
  },

  // where a place on the ground (or h m above it) is on the screen, in pixels; far off if it is behind the camera
  onScreen(p, h = 2) {
    const v = new THREE.Vector3(p.x, Terrain.facet(p.x, p.z).y + h, p.z).project(this.camera);
    return v.z > 1 ? { x: Infinity, y: Infinity } : { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  },
  // the nearest of some places to the pointer on screen, if within `reach` pixels
  pickPoint(list, reach) {
    let best = -1, bd = reach;
    if (this.mouse) list.forEach((p, i) => {
      const s = this.onScreen(p, p.h), d = Math.hypot(s.x - this.mouse.x, s.y - this.mouse.y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  },
  // press on a point of the finished line to move it, or on the line between two for a new one; null = neither
  grabRun() {
    const d = this.draft, P = d.pts, k = this.pickPoint(P, this.touch ? 32 : 16);
    if (k >= 0) return k;
    const D = d.plan && d.plan.dense, i = D ? this.pickPoint(D, 14) : -1;
    if (i < 1 || i > D.length - 2) return null;
    let q = 0; for (let c = 0; q < P.length - 2; q++) { c += Math.max(1, Math.ceil(flatDist(P[q], P[q + 1]) / 8)); if (i <= c) break; }    // smoothLine's steps
    P.splice(q + 1, 0, { x: D[i].x, z: D[i].z }); d.rev++;
    return q + 1;
  },
  dropHandle() {
    const d = this.draft, k = this.pickPoint(d.pts, 16);
    if (k > 0 && k < d.pts.length - 1) { d.pts.splice(k, 1); d.rev++; this.updateHover(); }
  },

  runHint(h) {
    const d = this.draft, P = d.plan;
    if (!d.pts.length) return h && h.junction ? `Click to <b>branch off ${h.junction.run.name}</b> here` : '<b>Click where the piste starts</b>: the top of a lift, or any piste to branch off it.';
    const what = P && P.dense ? ` · <b>${DIFF[P.diff].name}</b>, ${fmt(P.len)} m, <b>${money(P.cost)}</b>` : '', no = P && P.msg ? ` <span class="neg">${P.msg}</span>` : P && P.over && P.over.length ? ` <span class="warn">▲ Too steep for ${DIFF[this.lay.diff].name.toLowerCase()} in ${P.over.length > 1 ? `${P.over.length} places` : 'one place'}.</span>` : '';
    if (d.done) {
      const [from, to] = [d.pts[0], d.pts[d.pts.length - 1]].map((p) => Net.joinedTo(p, d.edit)), at = (s) => (s ? `<b>${s}</b>` : '<span class="warn">⚠ nothing</span>');
      return `From ${at(from)} to ${at(to)}. Drag an <b>end</b> to another lift, lodge or piste, a <b>white point</b> to change the line, or the line itself to add one. Right-click removes a point.${no}`;
    }
    if (d.leg && !d.leg.found) return `<span class="neg">${this.noWay()}</span>`;
    return `<b>${h && h.node ? 'Click to end it here' : h && h.junction ? `Click to join ${h.junction.run.name} here` : 'Click where it should go'}</b>${h && (h.node || h.junction) ? '' : ': the bottom of a lift, a lodge or another piste ends it. Or hold and drag to draw it by hand'}${what}${no}`;
  },
  // what the line comes to, beside its profile
  runResult() {
    const P = this.draft.plan, on = !!(P && P.dense), row = (k, v) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
    $('#ro-result').hidden = !on;
    if (!on) return;
    this.profile($('#ro-profile'), P.dense, P.was || P.dense.map((p) => Terrain.height(p.x, p.z)));
    const L = this.lay, e = this.draft.edit, rest = e ? Math.max(0, ...Net.runs.filter((x) => x !== e && x.piste === e.piste && !x.planned === !e.planned).map((x) => steepest(x.dense))) : 0;
    const steep = (P.over && P.over.length ? `<p class="small warn">⚠ Too steep for ${DIFF[L.diff].name.toLowerCase()} in ${P.over.length > 1 ? `${P.over.length} places` : 'one place'}, ▲ on the mountain: up to ${Math.round(P.over[0].g * 100)}%, and ${DIFF[L.diff].name.toLowerCase()} is ${RATE_MAX[L.diff]}% at most.${P.gradeDeg ? '' : ' “Shape the ground” evens that out.'}</p>` : '') +
      (rating(rest) > P.diff ? `<p class="small warn">⚠ Another part of ${e.name} is steeper (${Math.round(rest * 100)}%), so all of it stays ${DIFF[rating(rest)].name.toLowerCase()}.</p>` : '');
    const lean = !P.gradeDeg && P.cross > 0.3 ? `<p class="small warn">⚠ It leans ${Math.round(P.cross * 100)}% sideways across the hill, which skiers dislike. “Shape the ground” evens it out.</p>` : '';
    $('#ro-stats').innerHTML = row('Colour', `${DIFF[P.diff].name}, up to ${Math.round(P.maxG * 100)}% steep`) + row('Length / drop', `${fmt(P.len)} m / ${fmt(P.drop)} m`) +
      (P.volume >= 1 ? row('Digging', `${fmt(P.volume)} m³ · ${money(P.earthCost)}`) : '') + (P.trees ? row('Trees to fell', `${P.trees} · ${money(P.trees * TREE_COST)}`) : '') +
      (P.bridges && P.bridges.length ? row(P.bridges.length > 1 ? 'Bridges' : 'Bridge', `${P.bridges.map((m) => `${Math.round(m)} m`).join(' + ')} · ${money(P.bridgeCost)}`) : '') +
      steep + lean + (P.msg ? `<p class="small danger">${P.msg}</p>` : '');
    $('#ro-build').textContent = this.draft.done ? this.buildLabel() : 'End it here'; $('#ro-build').disabled = this.draft.done && !P.ok;
    $('#ro-clear').textContent = this.draft.edit ? 'Leave it as it was' : 'Start again';
  },

  // A run seen from the side: the hill (`was`: its heights), the piste in the colours of its steepness, and what is
  // dug away or filled up between them. Pointing at it reads it out and shows the place on the mountain.
  profile(box, dense, was) {
    const W = 272, H = 92, top = 14, bottom = 78, s = [0];
    for (let i = 1; i < dense.length; i++) s.push(s[i - 1] + flatDist(dense[i - 1], dense[i]));
    const L = s[s.length - 1] || 1, ys = dense.map((p) => p.y).concat(was), lo = Math.min(...ys), hi = Math.max(...ys, lo + 20);
    const X = (i) => (s[i] / L) * W, Y = (y) => bottom - ((y - lo) / (hi - lo)) * (bottom - top), n = dense.length, at = (i, y) => `${X(i).toFixed(1)},${Y(y).toFixed(1)}`;
    const all = dense.map((_, i) => i), hill = all.map((i) => at(i, was[i])).join(' ');
    const between = (f) => `${all.map((i) => at(i, f(was[i], dense[i].y))).join(' ')} ${[...all].reverse().map((i) => at(i, dense[i].y)).join(' ')}`;
    const steep = steepness(dense);
    const lines = [];
    for (let i = 1; i < n; i++) { const c = '#' + gradeColor(steep[i]).toString(16).padStart(6, '0'), l = lines[lines.length - 1]; if (l && l.c === c) l.p += ' ' + at(i, dense[i].y); else lines.push({ c, p: at(i - 1, dense[i - 1].y) + ' ' + at(i, dense[i].y) }); }
    const dug = dense.some((p, i) => !p.deck && Math.abs(was[i] - p.y) > 1), m = (v) => `${fmt(Terrain.elev(v))} m`;
    const rest = `<span>${dug ? '<i class="key" style="background:#d9772b;margin-left:0"></i>dug away<i class="key" style="background:#2a9d8f"></i>filled up' : 'Seen from the side'}</span><span>${fmt(L)} m</span>`;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Profile of the piste from ${m(dense[0].y)} down to ${m(dense[n - 1].y)} over ${fmt(L)} m">
      <polygon points="0,${H} ${hill} ${W},${H}" fill="#e9eef4"/>
      <polygon points="${between(Math.max)}" fill="#d9772b" fill-opacity="0.5"/><polygon points="${between(Math.min)}" fill="#2a9d8f" fill-opacity="0.5"/>
      <polyline points="${hill}" fill="none" stroke="#9aa6b2" stroke-width="1"/>
      ${lines.map((l) => `<polyline points="${l.p}" fill="none" stroke="${l.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
      <text x="0" y="9">${m(dense[0].y)}</text><text x="${W}" y="${H - 3}" text-anchor="end">${m(dense[n - 1].y)}</text>
      <line class="here" y1="${top}" y2="${bottom}" stroke="#5b6673" visibility="hidden"/></svg><div class="read">${rest}</div>`;
    const svg = box.querySelector('svg'), here = box.querySelector('.here'), read = box.querySelector('.read');
    svg.onpointermove = (e) => {
      const r = svg.getBoundingClientRect(), to = clamp((e.clientX - r.left) / r.width, 0, 1) * L; let i = s.findIndex((v) => v >= to); if (i < 0) i = n - 1;
      const p = dense[i], d = p.y - was[i];
      here.setAttribute('x1', X(i)); here.setAttribute('x2', X(i)); here.setAttribute('visibility', 'visible');
      read.innerHTML = `<span><b>${Math.round(steep[i] * 100)}%</b> steep at ${m(p.y)}</span><span>${p.deck ? 'bridge' : Math.abs(d) > 0.5 ? `${Math.abs(d).toFixed(1)} m ${d < 0 ? 'dug away' : 'filled up'}` : `after ${fmt(s[i])} m`}</span>`;
      this.cursor.visible = true; this.cursor.position.set(p.x, p.y + 3, p.z);
    };
    svg.onpointerleave = () => { here.setAttribute('visibility', 'hidden'); read.innerHTML = rest; };
  },

  // ---------- a run's panel ----------
  bindRunPanel() {
    $('#rp-close').onclick = () => this.closeRunPanel();
    $('#rp-edit').onclick = () => this.editRun(this.panelRun);
    $('#rp-remove').onclick = () => this.askRemove(this.panelRun);
    $('#rp-make').onchange = (e) => { this.makeSnow(this.panelRun.piste, e.target.checked); this.refreshRunPanel(); };
    $('#rp-groom').onchange = (e) => { Groom.leave(this.panelRun, !e.target.checked); this.refreshRunPanel(); Save.write(); };
  },
  openRunPanel(r) {
    this.closeLiftPanel(); this.closeFoodPanel();
    this.panelRun = r; $('#run-panel').hidden = false;
    this.profile($('#rp-profile'), r.dense, r.dense.map((p) => p.y));
    this.refreshRunPanel();
  },
  closeRunPanel() { this.panelRun = null; $('#run-panel').hidden = true; this.steepKey = null; this.clearSteep(); },
  refreshRunPanel() {
    const r = this.panelRun, row = (k, v) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
    if (!Net.runs.includes(r)) return this.closeRunPanel();                     // removed, split or joined up meanwhile
    const on = Game.skiers.filter((s) => s.edge === r).length, crowd = Game.runCrowd(r);
    $('#rp-name').innerHTML = `${r.name} · ${DIFF[r.diff].name}${r.planned ? ' · 📐 planned' : ''}`;
    $('#rp-stats').innerHTML = (r.shut ? `<p class="danger">${r.bare && !r.heap ? '🌨️' : '❄'} ${Avalanche.why(r)}.</p>` : '') + row('Length / drop', `${fmt(r.len)} m / ${fmt(r.a.y - r.b.y)} m`) + row('Steepest', `${Math.round(r.maxG * 100)}%`) + row('Width', `${r.width} m`) +
      (r.cross > 0.3 ? row('Leans sideways', `<span class="neg">${Math.round(r.cross * 100)}%, skiers dislike it</span>`) : '') +
      (r.planned ? row('To build it', `about ${money(Net.planCost(r).total)}`) : row('Skiers on it', `${on}${crowd > 6 ? ' <span class="neg">· crowded, make it wider</span>' : ''}`) + row('Snow', Groom.word(r)) + row('Thinnest place', this.depth(Snow.thin(r))) + row('Skied it today', fmt(r.skied || 0)));
    const tonight = Groom.tonight().done.get(r) || 0, dig = r.heap ? (r.heap.sent ? 'Call the groomers back' : '🚜 Send groomers') : '';
    $('#rp-dig').hidden = !dig; if ($('#rp-dig').textContent !== dig) $('#rp-dig').textContent = dig;
    $('#rp-groom-row').hidden = $('#rp-groom-note').hidden = !!r.planned; $('#rp-groom').checked = !r.natural;
    $('#rp-groom-note').innerHTML = r.natural ? 'Left to the bumps: freeriders like that, all others don\'t.' : r.heap ? '<span class="warn">⚠ Not groomed tonight: avalanche snow lies on it.</span>' : tonight > 0.999 ? '<span class="dim">Gets groomed tonight.</span>'
      : `<span class="warn">⚠ ${r.diff === 2 && !Game.cats.some((c) => CATS[c.type].winch) ? 'Too steep for your groomers: black pistes need one with a winch.' : tonight > 0 ? 'Only partly groomed tonight, the shift is too short.' : 'Not groomed tonight: your groomers have no time left for it.'}</span>`;
    const reach = r.planned ? 0 : this.reached([r]); $('#rp-make-row').hidden = $('#rp-make-note').hidden = !!r.planned; $('#rp-make').checked = !!r.make;
    $('#rp-make-note').innerHTML = reach ? `<span class="dim">Your machines reach ${Math.round(reach * 100)}% of it.</span>` : r.make ? '<span class="warn">⚠ No machine reaches it yet: buy some under 🌨️ Snowmaking.</span>' : '';
    $('#rp-remove').textContent = r.planned ? 'Delete this plan' : `Remove · ${money(r.cost / 2)} back`;
    const key = [r.id, r.diff, Net.version, Terrain.version].join();
    if (key !== this.steepKey) { this.steepKey = key; this.markSteep(r); }
  },
  // why the run in the panel is not the next easier colour: those stretches painted and signed on the mountain, and listed to fly to
  markSteep(r) {
    const spots = Net.steepSpots(r), box = $('#rp-steep');
    this.clearSteep(); box.hidden = !spots.length;
    if (!spots.length) return;
    this.steepBand = new THREE.Group(); this.scene.add(this.steepBand);
    for (const s of spots) this.steepBand.add(Piste.skin(s.pts, r.width, DIFF[rating(s.g)].color, [], 'draft'));
    this.signSteep(spots, r.diff - 1);
    box.innerHTML = `<p class="small">${DIFF[r.diff].name}, not ${DIFF[r.diff - 1].name.toLowerCase()}: over ${RATE_MAX[r.diff - 1]}% steep in ${spots.length > 1 ? `${spots.length} places` : 'one place'}, marked on the mountain</p>` +
      spots.slice(0, 6).map((s, k) => `<button data-steep="${k}" aria-label="Show this place">▲ ${Math.round(s.g * 100)}% · ${fmt(s.len)} m${s.here ? '' : ', another part'}</button>`).join('');
    for (const b of box.querySelectorAll('button')) b.onclick = () => this.flyTo(spots[b.dataset.steep].p, 260);
  },
  // ---------- grooming ----------
  bindGroomPanel() {
    $('#groom-panel').onclick = (e) => {
      const b = e.target.closest('[data-buy], [data-sell], [data-see], [data-leave]'), d = b && b.dataset;
      if (!b) return;
      const after = () => { this.refreshGroomPanel(); this.updateHud(); Save.write(); };
      if (d.buy) {
        if (Game.money < CATS[d.buy].cost) return UI.toast(`Not enough money: it costs ${money(CATS[d.buy].cost)}.`);
        Groom.buy(d.buy); after();
        const p = Groom.yard()[Game.cats.length - 1];
        if (p && !Game.night) { this.flyTo({ x: p.x, y: Terrain.height(p.x, p.z) + 4, z: p.z }, 110, new THREE.Vector3(Math.sin(p.yaw + 0.6), 0.45, Math.cos(p.yaw + 0.6))); UI.toast(`🚜 Your new ${CATS[d.buy].name} stands by the lodge.`); }
      } else if (d.sell) UI.ask(`Sell a ${CATS[d.sell].name}?`, `<p>You get ${money(CATS[d.sell].cost / 2)}, half of what a new one costs.</p>`, 'Sell it', () => { Groom.sell(d.sell); after(); });
      else {
        const r = Net.runs.find((x) => x.id === +(d.see || d.leave));
        if (!r) return;
        if (d.leave) { Groom.leave(r, !b.checked); after(); } else { const m = r.dense[r.dense.length >> 1]; this.flyTo(m, 300); }
      }
    };
  },
  refreshGroomPanel() {
    if ($('#groom-panel').hidden) return;
    // (only what changed is written anew, so that a press isn't lost)
    const put = (id, html) => { const el = $(id); if (el._html !== html) el.innerHTML = el._html = html; }, plan = Groom.tonight();
    put('#gr-tonight', `<p class="small"><b>${Game.night ? 'Now' : 'Tonight'}:</b> ${UI.tonight()}</p>`);
    put('#gr-fleet', Object.entries(CATS).map(([k, T]) => [k, T, Game.cats.filter((c) => c.type === k).length]).filter((x) => x[2]).map(([k, T, n]) =>
      `<div class="row"><span>${n} × ${T.name}<br><span class="dim small">${T.ha} ha an hour each</span></span><button data-sell="${k}">Sell one</button></div>`).join('') || '<p class="dim small">None yet.</p>');
    put('#gr-shop', `<p class="dim small">Each costs ${money(CAT_HOUR)} an hour while it works, at most ${SHIFT / 3600} hours a night. A piste of 1 km and ${RUN_WIDTH} m width is ${(RUN_WIDTH / 10).toFixed(1)} ha.</p>` + Object.entries(CATS).map(([k, T]) =>
      `<button class="pick" data-buy="${k}"><span class="pk-ico">🚜</span><span class="pk-name">${T.name}</span><span class="pk-meta">${T.ha} ha an hour${T.winch ? ' · black pistes too' : ''} · <b>${money(T.cost)}</b></span><span class="pk-desc">${T.desc}</span></button>`).join(''));
    const all = Net.chains().filter((c) => !c[0].planned).map((c) => ({ r: c[0], wear: Math.max(...c.map((r) => r.wear)), done: plan.done.get(c[0]) || 0 })).sort((a, b) => Math.round((b.wear - a.wear) * 20) || a.r.id - b.r.id);
    put('#gr-pistes', all.map(({ r, wear, done }) => `<div class="row"><button class="see" data-see="${r.id}"><span style="color:${DIFF[r.diff].css}">●</span> ${r.name}<br><span class="dim small">${Groom.word({ wear })}${r.heap ? ' · <span class="warn">under avalanche snow</span>' : r.natural || done > 0.999 ? '' : ' · <span class="warn">not finished tonight</span>'}</span></button>` +
      `<input type="checkbox" data-leave="${r.id}" aria-label="Groom ${r.name} at night"${r.natural ? '' : ' checked'}></div>`).join('') || '<p class="dim small">No pistes yet.</p>');
  },
  // ---------- wind ----------
  // how often the wind would stop a lift, in words
  windy(T, all) {
    if (T.windMax > 900) return 'no wind stops it';
    const { part, dir } = Wind.idle(T, all);
    return part < 0.005 ? 'the wind hardly ever stops it' : `<span class="${part > 0.1 ? 'warn' : ''}">the wind stops it about ${Math.max(1, Math.round(part * 100))}% of the time, mostly from the ${FROM[dir]}</span>`;
  },
  // the wind is on the map while its tool is open, while a fence is placed (the one that loads the slope most), and with other tools if wanted
  showWind() {
    const g = this.guard && GUARDS[this.guard.type].keeps;
    if (this.tool === 'wind') Wind.view = Wind.view && !Wind.view.fence ? Wind.view : { dir: null };
    else Wind.view = g ? { dir: this.slope ? Wind.loads(this.slope.squares)[0][0] : Game.weather.dir, fence: true } : this.keepWind ? (Wind.view && !Wind.view.fence ? Wind.view : { dir: null }) : null;
  },
  bindWindPanel() {
    const c = [0, 0, 0]; $('.wind-bar').innerHTML = [15, 35, 50, 65, 85, 110].map((v) => { Wind.color(v, c, 0); return `<span style="background:rgb(${c.map((x) => Math.round(x * 255))})">${v}</span>`; }).join('');
    $('#wi-dirs').innerHTML = `<button class="now" data-dir="">As it is now</button>${DIRS.map((d, i) => `<button data-dir="${i}" title="How a storm from the ${FROM[i]} would blow">${d}</button>`).join('')}`;
    $('#wi-dirs').onclick = (e) => { const b = e.target.closest('[data-dir]'); if (!b) return; Wind.view = { dir: b.dataset.dir === '' ? null : +b.dataset.dir }; this.refreshWindPanel(); this.updateHover(); };
    $('#wi-keep').onchange = (e) => { this.keepWind = e.target.checked; };
    $('#wi-lifts').onclick = (e) => { const b = e.target.closest('[data-see]'), l = b && Net.lifts.find((x) => x.id === +b.dataset.see); if (!l) return; const { l: x, s } = Wind.along(l, Wind.view.dir == null ? Game.weather.dir : Wind.view.dir); const X = x.a.x + x.dir.ux * s, Z = x.a.z + x.dir.uz * s; this.flyTo({ x: X, y: Terrain.height(X, Z), z: Z }, 500); };
  },
  refreshWindPanel() {
    if ($('#wind-panel').hidden) return;
    const put = (id, html) => { const el = $(id); if (el._html !== html) el.innerHTML = el._html = html; }, dir = Wind.view.dir, d = dir == null ? Game.weather.dir : dir, gale = dir == null ? Game.gale() : STORM * FREE;
    for (const b of $('#wi-dirs').children) b.classList.toggle('active', b.dataset.dir === (dir == null ? '' : String(dir)));
    put('#wi-now', `<p class="small"><b>${dir == null ? 'Now' : 'A storm'} from the ${FROM[d]}:</b> gusts of about ${Math.round((gale * Wind.home(d)) / 5) * 5} km/h at the lodge and ${Math.round((gale * Wind.crest(d) * (Wind.higher(10) + GUST)) / 5) * 5} km/h on the windiest crest.</p>`);
    const all = Net.lifts.filter((l) => !l.planned && !(l.T.bends && Lifts.partnerBelow(l)) && l.T.windMax < 900).map((l) => ({ l, part: Wind.idle(l.T, Wind.parts(l).map((x) => [x.profileP, x.a])).part, g: Wind.along(l, d).share * gale })).sort((a, b) => b.part - a.part);
    put('#wi-lifts', all.map(({ l, part, g }) => `<div class="row"><button class="see" data-see="${l.id}">${l.name} · ${l.T.name}<br><span class="dim small">stopped ${part < 0.005 ? 'hardly ever' : `about ${Math.max(1, Math.round(part * 100))}% of the time`}</span></button><span class="nowrap ${g > l.T.windMax ? 'neg' : ''}">${Math.round(g / 5) * 5} of ${l.T.windMax} km/h</span></div>`).join('') || '<p class="dim small">No lifts yet.</p>');
  },
  // ---------- avalanches ----------
  // the pylons of lift l, with all its bends, that these slopes could damage: how many, what wedges for them cost, and a button's text
  wedgesFor(l, slopes) {
    const by = Avalanche.bare(slopes), at = Net.whole(l).filter((x) => by.has(x)).map((x) => [x, by.get(x)]), n = at.reduce((a, x) => a + x[1].length, 0), cost = n * Lifts.wedgePrice(l.T);
    return { at, n, cost, text: `🔺 ${n > 1 ? `Wedges for ${n} pylons` : 'Wedge for a pylon'} of ${Net.head(l).name} · ${money(cost)}` };
  },
  buyWedges(l, slopes) {
    const { at, n, cost } = this.wedgesFor(l, slopes);
    if (cost > Game.money) return UI.toast(`Not enough money for the wedges: they cost ${money(cost)}.`);
    for (const x of at) Net.wedge(...x);
    UI.toast(`🔺 ${n > 1 ? `${n} wedges stand` : 'A wedge stands'} before the pylon${n > 1 ? 's' : ''} of ${Net.head(l).name} (${money(cost)}). The snow parts there.`);
    Save.write();
  },
  bindAvaPanel() {
    $('#ava-stat').onclick = () => this.setTool(this.tool === 'avalanche' ? 'select' : 'avalanche');
    $('#ava-panel').onclick = (e) => {
      const b = e.target.closest('[data-slope], [data-wedge], [data-guard], [data-off], [data-dam], [data-undam], [data-clear], [data-team], [data-auto], [data-at], [data-fire], [data-first], [data-open], [data-dig], [data-see]'), d = b && b.dataset, A = Avalanche, s = this.slope;
      if (!b) return;
      const after = () => { this.refreshAvaPanel(); this.updateHud(); this.updateHover(); Save.write(); };
      if (d.team) { Game.patrol = clamp(Game.patrol + +d.team, 1, 9); A.today(); }
      else if (d.auto) { Game.shoot.auto = b.checked; A.today(); }
      else if (d.at) Game.shoot.at = clamp(Game.shoot.at + +d.at, 30, 80);
      else if (d.dig) { const r = Groom.buried().filter((x) => (d.dig === 'all' ? !x.heap.sent : x.id === +d.dig)); this.sendCats(r, d.dig === 'all' || !(r[0] && r[0].heap.sent)); }
      else if (d.see) { const r = Net.runs.find((x) => x.id === +d.see); if (r && r.heap) { const [x, z] = Groom.front(r); this.flyTo({ x, y: Terrain.height(x, z), z }, 300); } }
      else if (d.fire) { const n = (d.fire === 'all' ? this.loadedGuns() : [s]).filter((x) => A.fire(x)).length; if (n && Game.paused) UI.toast('It goes off as soon as time runs again.'); }
      else if (d.first) { const k = Game.first.indexOf(s.id); if (k < 0) Game.first.push(s.id); else Game.first.splice(k, 1); A.today(); }
      else if (d.open && Game.unshut.has(s.id)) { Game.unshut.delete(s.id); A.today(); }
      else if (d.open) return e.preventDefault(), UI.ask(`Open what lies ${s.name.replace('above', 'below the slope above')}?`, `<p>The chance that this slope comes down by itself today is ${this.chance(s)}. Whoever is in its way then gets buried. Digging one guest out costs ${money(RESCUE)}, and your reputation suffers badly.</p>`, 'Open it', () => { Game.unshut.add(s.id); A.today(); after(); });
      else if (d.clear) {
        const back = Game.guards.reduce((a, g) => a + g.cost / 2, 0);
        return UI.ask('Remove all protection?', `<p>All exploders, nets, fences and dams in this resort go.${Game.guards.some((g) => g.free) ? ' What was free goes back to your free pieces, to place where you want.' : ''}${back ? ` You get ${money(back)} back, half of what you paid.` : ''}</p><p>Until you put up new ones, only the patrol makes the slopes safe. After snowfall what lies below stays closed until they are done.</p>`, 'Remove all', () => { A.remove(...Game.guards); after(); });
      }
      else if (d.slope === 'back') this.slope = this.guard = null;
      else if (d.wedge) this.buyWedges(Net.lifts[+d.wedge], [this.slope]);
      else if (d.slope) {
        const x = A.slopes().find((y) => y.id === +d.slope), q = x && x.squares[0].way;
        if (!x) return;
        this.slope = x; $('#ava-panel').scrollTop = 0;
        this.flyTo({ x: x.x, y: x.y, z: x.z }, 420, q.length > 5 ? new THREE.Vector3(q[3] - q[0], 6, q[4] - q[1]) : null);
      } else if (d.guard) {
        this.guard = { type: d.guard, spots: [] };
        if (GUARDS[d.guard].dam) Object.assign(this.guard, { high: DAM.usual, plan: Avalanche.damPlan([]) });          // (drawn point by point)
        if (this.touch) $('#hud').classList.add('fold');
      }
      else if (d.dam) { const g = A.dams()[+d.dam]; if (g) { const [x, z] = g.pts[g.pts.length >> 1]; this.flyTo({ x, y: Terrain.height(x, z), z }, 300); } }
      else if (d.off || d.undam) {
        const g = d.off ? s.guards[+d.off] : A.dams()[+d.undam]; if (!g) return;
        return UI.ask(`Remove the ${GUARDS[g.type].name.replace(/^S(?=[nt])/, 's').replace(/^[TDA](?=[irv])/, (c) => c.toLowerCase())}?`, `<p>${g.cost ? `You get ${money(g.cost / 2)} back, half of what you paid.` : ''} ${g.free ? 'What was free goes back to your free pieces.' : ''}</p>`, 'Remove', () => { A.remove(g); after(); });
      }
      after();
    };
  },
  sendCats(runs, on) {
    if (on && !Game.cats.length) return UI.toast('You have no groomers: buy one under 🚜 Grooming.');
    Groom.send(runs, on); Save.write();
  },
  // the winds that bring slope s more snow than falls on it
  loaders(s) { const l = Wind.loads(s.squares).filter((x) => x[1] > 1.15).slice(0, 2); return l.length ? 'storms from the ' + l.map(([d, n]) => `${FROM[d]} (×${n.toFixed(1)})`).join(' and ') : 'no wind, it lies sheltered or bare'; },
  chance(s) { const p = 100 * Avalanche.risk(s) * BY_DAY; return p < 1 ? 'under 1%' : `${Math.round(p)}%`; },
  // slopes whose exploders could bring something down now, and were not told to yet
  loadedGuns() { const told = new Set(Avalanche.jobs.filter((j) => j.now).map((j) => j.s)); return Avalanche.slopes().filter((s) => Avalanche.reached(s) && Avalanche.slide(s) && !told.has(s)); },
  // a tap on the map while protection is placed by hand: a new spot, or an old one taken back
  placeGuard(h) {
    if (this.guard.plan) {                                        // a dam: points along its line, a tap on one takes it back
      const { spots } = this.guard, k = spots.findIndex((p) => Math.hypot(p.x - h.x, p.z - h.z) < 12);
      if (k >= 0) spots.splice(k, 1); else spots.push({ x: h.x, z: h.z });
      return this.drawDam();
    }
    const { type, spots } = this.guard, R = GUARDS[type].reach, fence = GUARDS[type].keeps, q = R ? { x: h.x, z: h.z } : fence ? Avalanche.square(Avalanche.key(h.x, h.z)) : Avalanche.squares.get(Avalanche.key(h.x, h.z)), k = spots.findIndex((p) => (R ? Math.hypot(p.x - h.x, p.z - h.z) < 30 : q && p.k === q.k));
    if (k >= 0) spots.splice(k, 1);
    else if (!q) return UI.toast('No avalanche starts there: it takes 35 to 50 degrees.');
    else if ((R || fence) && Avalanche.onPiste(h.x, h.z)) return UI.toast('Not on a piste.');
    else if (fence && Wind.woods()[q.k] > 2) return UI.toast('The forest there keeps the wind off already.');
    else spots.push(q);
    this.refreshAvaPanel(); this.updateHover();
  },
  // the dam being drawn, worked out anew after a point or its height has changed
  drawDam() { const g = this.guard; g.plan = Avalanche.damPlan(g.spots, g.high); this.refreshAvaPanel(); this.updateHover(); },
  damHeight(by) { if (!this.guard || !this.guard.plan) return; this.guard.high = clamp(this.guard.high + by, DAM.low, DAM.high); this.drawDam(); },
  buildGuards() {
    const { type, spots, plan } = this.guard, p = plan ? Avalanche.damPlan(spots, this.guard.high) : Avalanche.pick(spots, type);
    if (p.msg) return UI.toast(p.msg);
    if (p.cost > Game.money) return UI.toast(`Not enough money: it costs ${money(p.cost)}.`);
    if (!Avalanche.build(p, type)) return UI.toast('Choose a spot first.');
    this.guard = null; $('#hud').classList.remove('fold'); this.refreshAvaPanel(); this.updateHud(); this.updateHover(); Save.write();
  },
  // the dam being drawn: its size, and why it can't stand there or what it does to the slides that pass it
  damHint() {
    const { spots, plan: p } = this.guard, tap = this.touch ? 'tap' : 'click';
    if (spots.length < 2) return `<b>Avalanche dam</b>: ${tap} points along its line, below the snow; ${tap} one again to take it back`;
    const size = `<b>Dam</b> ${fmt(Math.round(p.len))} m, <b>${p.high} m</b> high`;
    if (p.msg) return `${size} · <b class="warn">${p.msg}</b>`;
    // the slope that was chosen first, whatever the dam does to it; else what it changes, what it makes worse first. The rest is only counted.
    const tried = Avalanche.tried(p), mine = this.slope && tried.find((t) => t.s.id === this.slope.id);
    const when = (cm) => cm || Infinity, worse = (t) => when(t.from) < when(t.was), rank = (t) => (worse(t) ? 0 : !t.from ? 1 : 2);
    const said = (t) => ` · slope ${t.s.name}: ` + (worse(t) ? `<b class="warn">now reaches ${t.on} from ${t.from} cm</b>` : !t.from ? '<b class="pos">turned, whatever falls</b>'
      : t.from > t.was ? `reaches ${t.on} only from <b>${t.from} cm</b>, not ${t.was}` : `still reaches ${t.on} from ${t.from} cm`);
    const met = tried.filter((t) => t !== mine && (t.was || t.from)), changed = met.filter((t) => t.from !== t.was).sort((x, y) => rank(x) - rank(y) || when(x.was) - when(y.was)), same = met.length - changed.length;
    if (!met.length && !this.slope) return `${size} · <span class="dim">no slide that reaches anything passes here</span>`;
    const first = !this.slope ? '' : mine ? said(mine) : ` · slope ${this.slope.name}: its snow does not pass this dam`;
    const shown = this.slope ? '' : changed.slice(0, 2).map(said).join(''), more = changed.length - (this.slope ? 0 : Math.min(2, changed.length));
    // the lowest height that would do better, or, when nothing changes, what else to try
    const can = this.slope ? (mine ? [mine] : []) : met, up = can.filter((t) => t.higher).sort((x, y) => x.higher.high - y.higher.high)[0];
    const stuck = this.slope ? mine && mine.from && mine.from === mine.was : !changed.length && met.some((t) => t.from);
    const advice = up ? `at ${up.higher.high} m ${this.slope ? 'it' : `slope ${up.s.name}`} would be ${up.higher.from ? `reached only from ${up.higher.from} cm` : 'turned'}` : stuck ? 'no change yet: make it longer, lower down or at a slant' : '';
    return size + first + shown + (more ? ` · ${more} ${this.slope ? 'other' : 'more'} changed` : '') + (!this.slope && same ? ` · <span class="dim">${same} slide${same > 1 ? 's pass' : ' passes'} as before</span>` : '') +
      (advice ? ` · <span class="dim">${advice}</span>` : '');
  },
  guardHint() {
    if (this.guard.plan) return this.damHint();
    const { type, spots } = this.guard, T = GUARDS[type], s = this.slope;
    const near = s && T.reach ? s.squares.filter((q) => q.guns || spots.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < T.reach)).length / s.squares.length : 0;
    return `<b>${T.name}</b>: click ${T.reach ? `where it should stand, it reaches ${T.reach} m round` : T.holds ? 'the parts of the slope they should hold' : 'the crest the wind blows over, or the ground before it'}, click again to take it back` +
      (s && T.keeps ? this.relief(s, spots) : '') +
      (s && T.reach ? ` · <b class="${near < 0.6 ? 'warn' : ''}">${Math.round(near * 100)}% of the slope reached</b>, 60% bring it down` : '');
  },
  // what fences on these spots would keep away from slope s in the storm that loads it most
  relief(s, spots) {
    const [d, n] = Wind.loads(s.squares)[0], less = (n > 1.05 && spots.length ? n - s.squares.reduce((a, q) => a + this.tried(d, spots)[q.k], 0) / s.squares.length / 30 : 0) / Math.max(0.05, n - 1);
    return n <= 1.05 ? ' · no wind loads this slope' : ` · a storm from the ${FROM[d]} drifts <b>${Math.round(100 * (n - 1))}%</b> more snow onto the slope${spots.length ? `, with these fences <b class="${less < 0.2 ? 'warn' : ''}">${Math.max(0, Math.round(100 * (n - 1) * (1 - less)))}%</b>` : ''}`;
  },
  tried(d, spots) { const key = d + ':' + spots.map((p) => p.k); if (this._tried !== key) { this._tried = key; this._trial = Wind.storm(d, spots.map((p) => p.k)); } return this._trial; },
  refreshAvaPanel() {
    this.showWind();
    const A = Avalanche, on = !$('#ava-panel').hidden, D = this.dawn;
    if (D) { $('#dawn-top').innerHTML = `Day ${Game.day} · <b>${clock(Game.time)}</b> · ${UI.chip(A.level())} ${DANGER[A.level()].name} · ${Math.round(A.drifted())} cm of loose snow in the drifts`; return A.show(D.stage === 'aim', D.now); }
    if (on && this.slope) this.slope = A.slopes().find((s) => s.id === this.slope.id) || null;
    A.show(on, this.slope, this.guard);
    if (!on) return;
    const put = (id, html) => { const el = $(id); if (el._html !== html) el.innerHTML = el._html = html; }, all = A.slopes(), n = A.level(), s = this.slope, auto = Game.shoot.auto, row = (a, b, c = '') => `<div class="row"><span>${a}</span><b class="${c}">${b}</b></div>`;
    const LOOK = { held: ['#1f9d43', 'barriers'], blast: ['#1f6feb', `exploders, ${auto ? 'automatic' : 'by hand'}`], open: ['#e0241b', 'no protection'], turned: ['#1f9d43', 'a dam turns it'] }, jobs = new Map(A.jobs.map((j) => [j.s, j]));
    const shut = [...Net.runs, ...Net.lifts].filter((e) => e.shut && (e.kind !== 'lift' || !Lifts.partnerBelow(e))), heaps = Groom.buried().sort((a, b) => a.heap.sent - b.heap.sent || a.id - b.id), away = heaps.filter((r) => !r.heap.sent).length;
    // what happens on slope x today
    const now = (x) => {
      const f = A.slide(x), j = jobs.get(x);
      if (!f) return ['', 'safe now'];
      const cm = `${Math.round(f.cm)} cm loose, `;
      return Game.unshut.has(x.id) ? ['neg', cm + 'open below at your risk'] : !j ? ['', cm + 'would reach nothing'] : j.at === Infinity ? ['neg', cm + (j.by ? 'waits for you to shoot' : 'not cleared today')] : ['warn', cm + (j.by ? 'shot down' : 'patrol done') + ` at ${clock(j.at)}`];
    };
    const [lo, hi] = A.ahead().map((p) => A.level(p));
    put('#av-today', s ? '' : `<div class="danger-bar" role="img" aria-label="Danger ${n} of 5">${DANGER.slice(1).map((d, i) => `<i style="background:${d.css}"${i + 1 === n ? ' class="on"' : ''}>${i + 1}</i>`).join('')}</div><p class="small"><b>${DANGER[n].name[0].toUpperCase() + DANGER[n].name.slice(1)}.</b> ${DANGER[n].say}</p>` +
      row('Loose snow', `${Math.round(Game.pack)} cm, ${Math.round(A.drifted())} cm where it drifted`) + row('Tomorrow', UI.chip(lo) + (hi > lo ? ` to ${UI.chip(hi)}` : '')) +
      (shut.length ? row('Closed now', shut.length > 4 ? `${shut.length} pistes and lifts` : shut.map((e) => e.name).join(', '), 'neg') : ''));
    const shop = () => Object.entries(GUARDS).map(([k, T]) => {
      if (T.dam) return `<button class="pick" data-guard="${k}"><span class="pk-ico">🧱</span><span class="pk-name">${T.name}</span><span class="pk-meta">drawn by hand · <b>${money(T.cost * DAM.usual ** 2 * 100)} for 100 m, ${DAM.usual} m high</b></span><span class="pk-desc">${T.desc}</span></button>`;
      const free = Game.free[k] || 0, m = A.plan(s, k).n;
      return `<button class="pick" data-guard="${k}"><span class="pk-ico">${T.holds ? '🟩' : T.reach ? '💥' : '🌬️'}</span><span class="pk-name">${T.name}</span><span class="pk-meta">${T.holds ? `each ${SIDE} × ${SIDE} m, hold ${T.holds} cm of new snow` : T.reach ? `reaches ${T.reach} m · ${money(T.shot)} a shot` : `each ${SIDE} m long, keeps ${KEEPS * 100}% of the snow that blows by`}${m && !T.keeps ? ` · ${m} for all of it` : ''} · <b>${free ? `${free} free, then ` : ''}${money(T.cost)} each</b></span><span class="pk-desc">${T.desc}</span></button>`;
    }).join('');
    const detail = () => {
      const f = A.slide(s), j = jobs.get(s), [c, text] = now(s), from = A.from(s), blast = A.state(s) === 'blast', hits = f ? [...f.hits] : [], names = (a) => A.names([...new Set(a)]);
      const reach = names([...hits.filter(([on]) => !on.e).map(([on]) => on.name), ...hits.filter(([on]) => on.e && (on.station || A.broken(on, f.hits.get(on)))).map(([on, k]) => `${A.called(on.e)} (${Math.round(k)} kPa)`)]), fix = A.repairs(f);
      return `<b class="pk-group">Slope ${s.name}</b>` + row('Danger', `${UI.chip(A.danger(s))} ${DANGER[A.danger(s)].name}`) + row('Size / steepness', `${s.ha.toFixed(1)} ha / ${Math.round(s.deg)}°`) + row('Protection', A.state(s) === 'open' && s.dammed ? 'a dam, not enough for every storm' : LOOK[A.state(s)][1]) + row('Loaded by', this.loaders(s)) + row('Today', text, c) +
        (f ? row('If it goes now', `${fmt(Math.round(f.m3 / 100) * 100)} m³, ${SIZES[f.size]}`) + row('It runs', `${fmt(f.far)} m, up to ${Math.round(f.fast * 3.6)} km/h`) + row('It reaches', reach || 'nothing') + (fix > 500 ? row('It breaks', `about ${money(Math.round(fix / 1000) * 1000)}`, 'neg') : '') + (A.chain(s).length ? row('It sets off', A.names(A.chain(s).map((c) => `the slope ${c.s.name}`)), 'warn') : '') + row('Goes by itself today', this.chance(s)) : '') +
        row('Reaches something', from ? `from ${from} cm of loose snow` : A.state(s) === 'turned' ? 'never, the dam turns it' : 'never, held by barriers') +
        (blast && f && !(j && j.now) ? `<button class="act" data-fire="this">💥 Shoot it down now · ${money(A.guns(s).reduce((a, g) => a + GUARDS[g.type].shot, 0))}</button>` : '') +
        (A.state(s) === 'open' ? `<label class="row"><span>The patrol goes here first</span><input type="checkbox" data-first="1"${Game.first.includes(s.id) ? ' checked' : ''}></label>` : '') +
        (j || Game.unshut.has(s.id) ? `<label class="row"><span>Keep it open below, at my risk</span><input type="checkbox" data-open="1"${Game.unshut.has(s.id) ? ' checked' : ''}></label>` : '') +
        [...new Set([...A.bare([s]).keys()].map((l) => Net.head(l)))].map((l) => `<button class="ghost-btn" data-wedge="${Net.lifts.indexOf(l)}">${this.wedgesFor(l, [s]).text}</button>`).join('') +
        `<button class="ghost-btn" data-slope="back">◂ All slopes</button><b class="pk-group">Build here, spot by spot</b>${shop()}` + (s.guards.length ? '<b class="pk-group">Stands here</b>' : '') +
        s.guards.map((g, i) => `<div class="row"><span>${GUARDS[g.type].name}${g.squares ? `, ${(g.squares.length * SIDE * SIDE / 1e4).toFixed(1)} ha` : ''}</span><button data-off="${i}">Remove</button></div>`).join('');
    };
    put('#av-slope', s ? detail() : '');
    $('#av-rest').hidden = !!s;
    if (s) return;
    const dug = (r) => { const n = Game.cats.filter((c) => c.dig === r).length, t = Groom.clear(r); return !r.heap.sent ? 'nobody sent yet' : !n ? 'waits for a free groomer' : `${n} groomer${n > 1 ? 's' : ''}, ${t < DAY_END ? `done about ${clock(Math.ceil(t / 300) * 300)}` : 'done tonight'}`; };
    put('#av-draw', `<button class="ghost-btn" data-guard="dam">🧱 Draw a dam · ${money(GUARDS.dam.cost * DAM.usual ** 2 * 100)} for 100 m</button>`);      // (first: a button to reach without scrolling)
    put('#av-dams', (A.dams().length ? '<b class="pk-group">Dams</b>' : '') + A.dams().map((g, i) => `<div class="row"><button class="see" data-dam="${i}">🧱 ${fmt(Math.round(A.long(g.pts)))} m long, ${g.high} m high</button><button data-undam="${i}">Remove</button></div>`).join(''));
    put('#av-dig', !heaps.length ? '' : '<b class="pk-group">Buried pistes</b>' + (away > 1 ? `<button class="act" data-dig="all">🚜 Send groomers to all ${away}</button>` : '') +
      heaps.map((r) => `<div class="row"><button class="see" data-see="${r.id}"><span style="color:${DIFF[r.diff].css}">●</span> ${r.name}<br><span class="small ${r.heap.sent ? 'dim' : 'neg'}">${fmt(Math.ceil(r.heap.all / 100) * 100)} m³, ${dug(r)}</span></button><button data-dig="${r.id}">${r.heap.sent ? 'Call back' : '🚜 Send'}</button></div>`).join('') +
      `<p class="dim small">${Game.cats.length ? `${Game.cats.filter((c) => !c.dig).length} of ${Game.cats.length} groomers are free.` : 'You have no groomers: buy one under 🚜 Grooming.'}</p>`);
    const guns = this.loadedGuns();
    put('#av-guns', !Game.guards.some((g) => GUARDS[g.type].reach) ? '<p class="dim small">None yet: choose a slope below to put one up.</p>' :
      `<label class="row"><span>Shoot by themselves<br><span class="dim small">${auto ? 'At night and before opening.' : 'You say when: here, or in the morning before the resort opens. Until then what lies below stays closed.'}</span></span><input type="checkbox" data-auto="1"${auto ? ' checked' : ''}></label>` +
      (auto ? `<div class="row"><span>As soon as <b>${Game.shoot.at} cm</b> lie loose<br><span class="dim small">Less: more shots, small slides. More: big slides that run further and break more.</span></span><span class="nowrap"><button data-at="-10" aria-label="Shoot earlier"${Game.shoot.at < 40 ? ' disabled' : ''}>−</button> <button data-at="10" aria-label="Shoot later"${Game.shoot.at > 70 ? ' disabled' : ''}>+</button></span></div>` : '') +
      (guns.length ? `<button class="act" data-fire="all">💥 Shoot ${guns.length > 1 ? `all ${guns.length} loaded slopes` : 'the loaded slope'} now · ${money(guns.reduce((a, x) => a + A.guns(x).reduce((c, g) => c + GUARDS[g.type].shot, 0), 0))}</button>` : ''));
    put('#av-patrol', `<div class="row"><span>${Game.patrol} team${Game.patrol > 1 ? 's' : ''}<br><span class="dim small">${Game.patrol > 1 ? `${money((Game.patrol - 1) * TEAM)} a day` : `one is free, each more ${money(TEAM)} a day`}</span></span><span class="nowrap"><button data-team="-1" aria-label="One team less"${Game.patrol < 2 ? ' disabled' : ''}>−</button> <button data-team="1" aria-label="One team more"${Game.patrol > 8 ? ' disabled' : ''}>+</button></span></div>
      <p class="dim small">They bring down the slopes that no exploder reaches, ${TEAM_TIME / 60} minutes each. Until then what lies below stays closed.</p>`);
    const rank = (x) => -10 * A.danger(x) - (A.state(x) === 'open');
    const free = Object.entries(Game.free).filter((x) => x[1] > 0).map(([k, n]) => `${n} × ${GUARDS[k].name}`).join(', ');
    put('#av-slopes', (free ? `<p class="small"><b>Free to place:</b> ${free}. Choose a slope for them.</p>` : '') +
      (Game.guards.length ? `<button class="ghost-btn" data-clear="1">Remove all exploders, nets, fences and dams (${Game.guards.length})</button>` : '') +
      ([...all].sort((a, b) => rank(a) - rank(b)).map((x) => { const [c, text] = now(x); return `<div class="row"><button class="see" data-slope="${x.id}">${UI.chip(A.danger(x))} ${x.name[0].toUpperCase() + x.name.slice(1)}<br><span class="dim small"><span style="color:${LOOK[A.state(x)][0]}">●</span> ${LOOK[A.state(x)][1]} · <span class="${c}">${text}</span></span></button></div>`; }).join('') || '<p class="dim small">None: no steep open slope lies above what you have built.</p>'));
  },
  // ---------- snowmaking ----------
  depth(t) { return `<span class="${t.cm < BARE ? 'neg' : t.cm < STONY ? 'warn' : ''}">${Math.round(t.cm)} cm</span> at ${fmt(Terrain.elev(t.y))} m`; },
  // how much of these runs the machines reach, 0 to 1
  reached(runs) { const on = new Set(Game.snow.guns.flatMap((g) => Snow.feeds(g).map((f) => f.r.id + ':' + f.i))); let n = 0, all = 0; for (const r of runs) for (let i = 0; i < Snow.places(r).length; i++) { all++; n += on.has(r.id + ':' + i); } return all ? n / all : 0; },
  makeSnow(piste, on) { for (const r of Net.runs) if (r.piste === piste && !r.planned) r.make = on; this.refreshSnowPanel(); Save.write(); },
  bindSnowPanel() {
    $('#snow-panel').onclick = (e) => {
      const b = e.target.closest('[data-size], [data-gun], [data-tap], [data-pump], [data-make], [data-goal], [data-set], [data-see], [data-sel], [data-move], [data-off], [data-build]'), d = b && b.dataset, S = Game.snow, o = this.snowAt;
      if (!b) return;
      if (d.size) return this.startSnow({ size: d.size });
      if (d.gun) return !GUNS[d.gun].steady && !S.ponds.length ? UI.toast('That machine needs water: dig a reservoir first.') : this.startSnow({ type: d.gun, spots: [] });
      if (d.tap) return this.startSnow({ pond: Snow.find(+d.tap) });
      if (d.move) return this.startSnow({ type: o.type, spots: [], move: o });
      if (d.off) return this.dropSnow(o);
      if (d.build) return this.buildPlan(o);
      if (d.make) return this.makeSnow(+d.make, b.checked);
      if (d.see) { const r = Net.runs.find((x) => x.id === +d.see); if (r) this.flyTo(Snow.thin(r), 320); return; }
      if (d.pump) { if (Game.money < PUMP_COST) return UI.toast(`Not enough money: a pump costs ${money(PUMP_COST)}.`); Snow.addPump(o); }
      else if (d.goal) S.target = clamp(S.target + +d.goal, 20, 80);
      else if (d.set) S[d.set] = b.checked;
      else if (d.sel) { this.snowAt = d.sel === 'back' ? null : Snow.find(+d.sel); if (this.snowAt) { const { x, z } = this.snowAt; this.flyTo({ x, y: Terrain.height(x, z), z }, this.snowAt.type ? 130 : 260); $('#snow-panel').scrollTop = 0; } }
      this.refreshSnowPanel(); this.updateHud(); Save.write();
    };
  },
  // making: a reservoir { size, plan }, its pipe { pond, plan } or machines { type, spots, move }, set out on the map and paid for with one button
  startSnow(m) {
    this.making = m; this.snowAt = null; if (this.touch) $('#hud').classList.add('fold');
    if (m.pond) { const s = Snow.nearest(m.pond); if (s) this.flyTo({ x: (s.x + m.pond.x) / 2, y: m.pond.y, z: (s.z + m.pond.z) / 2 }, clamp(1.6 * s.d, 300, 2200)); }
    this.planSnow();
  },
  planSnow() {
    const m = this.making, p = m && m.size && m.plan;
    this.showGround(p ? p.changes : null, p ? p.felled : []); this.refreshSnowPanel(); this.updateHover();
  },
  snowClick(h) {
    const m = this.making, near = (a, r) => Math.hypot(a.x - h.x, a.z - h.z) < r;
    if (!m) { this.snowAt = Snow.at(h.x, h.z, 14); const e = !this.snowAt && Net.edgeNear(h.x, h.z); if (e && e.kind === 'run' && !e.planned) { this.setTool('select'); return this.openRunPanel(e); } if (this.snowAt) $('#hud').classList.remove('fold'); $('#snow-panel').scrollTop = 0; return this.refreshSnowPanel(); }
    if (m.spots) {
      const k = m.spots.findIndex((s) => near(s, 14)), s = Snow.spot(h.x, h.z);
      if (k >= 0) m.spots.splice(k, 1);
      else if (!s.ok) return UI.toast(s.msg);
      else if (Game.snow.guns.some((g) => g !== m.move && Math.hypot(g.x - s.x, g.z - s.z) < 9)) return UI.toast('A machine stands there already.');
      else if (m.move) m.spots = [s]; else m.spots.push(s);
    } else {
      const p = m.pond ? Snow.tapPlan(m.pond, h.x, h.z) : Snow.pondPlan(m.size, h.x, h.z);
      m.plan = p.ok ? p : null; if (!p.ok) UI.toast(p.msg);
    }
    this.planSnow();
  },
  undoSnow() {
    const m = this.making; if (!m) return;
    if (m.spots && m.spots.length) m.spots.pop(); else if (m.plan) m.plan = null; else { this.making = null; $('#hud').classList.remove('fold'); }
    this.planSnow();
  },
  planned(change) { change(); this.refreshPlans(); this.refreshSnowPanel(); this.updateHud(); this.updateHover(); Save.write(); },
  // what is being placed is only a plan: free, and built later
  onPaper(m = this.making) { return !!m && (m.size ? this.planMode : !!m.pond && !!m.pond.planned); },
  buildSnow() {
    const m = this.making, free = this.onPaper(m), q = m && m.spots && m.spots.length ? Snow.quote(m.type, m.spots, m.move) : null, cost = q ? q.cost : m && m.plan ? m.plan.cost : null, S = Game.snow;
    if (!m) return;
    if (cost == null) return UI.toast(m.pond ? 'Choose a blue stream first.' : 'Choose a place on the map first.');
    if (free) {
      const p = m.pond || Snow.plan(m.plan); this.making = null; this.showGround(null);
      if (m.pond) { this.snowAt = p; $('#hud').classList.remove('fold'); }
      this.planned(() => { if (m.pond) Snow.tap(p, m.plan); }); UI.toast(m.pond ? `📐 Water from ${m.plan.name} is planned too, ${m.plan.take} l/s.` : '📐 The reservoir is planned. Now choose the stream that should fill it, or do that later.');
      return m.pond ? undefined : this.startSnow({ pond: p });
    }
    if (cost > Game.money) return UI.toast(`Not enough money: it costs ${money(cost)}.`);
    this.making = null;
    if (q) {
      // what the player has just put machines beside is meant to get snow
      Snow.buy(q, m.move); const got = m.move ? [m.move] : S.guns.slice(-q.n), off = [...new Set(m.spots.map((s) => s.r))].filter((r) => !r.make), names = [...new Set(off.map((r) => r.name))];
      for (const r of off) for (const x of Net.runs) if (x.piste === r.piste && !x.planned) x.make = true;
      UI.toast(`${m.move ? 'Moved it' : `Bought ${got.length} × ${GUNS[m.type].name}`} for ${money(cost)}.${names.length ? ` Snowmaking is switched on for ${Avalanche.names(names)}.` : ''}`);
    } else if (m.pond) {
      Snow.tap(m.pond, m.plan); const p = m.pond, left = (PONDS[p.size].m3 - p.water) / (Snow.inflow(p) * 86.4);
      UI.toast(`Water from ${m.plan.name} now runs into the reservoir, ${m.plan.take} l/s. It is full in ${left < 1.5 ? 'about a day' : `about ${Math.round(left)} days`}.`);
    } else {
      const p = Snow.dig(m.plan); this.showGround(null); UI.toast(`The reservoir is dug, for ${money(cost)}. It is still empty: now choose the stream that should fill it.`); if (this.earthOn) this.refreshEarthworks();
      this.updateHud(); Save.write(); return this.startSnow({ pond: p });
    }
    $('#hud').classList.remove('fold'); this.planSnow(); this.updateHud(); Save.write();
  },
  dropSnow(o) {
    if (o.planned) return UI.ask(`Delete the plan for the ${o.name.toLowerCase()}?`, '<p>The plan is deleted. Nothing was paid for it yet.</p>', 'Delete plan', () => { if (Snow.find(o.id)) this.planned(() => Snow.remove(o)); });
    const S = Game.snow, own = o.type ? GUNS[o.type].name : PONDS[o.size].name, back = o.cost / 2 + (o.taps || []).reduce((a, t) => a + t.cost / 2, 0), n = o.type ? 0 : S.guns.filter((g) => g.pond === o.id).length;
    UI.ask(o.type ? `Remove this ${own}?` : 'Remove this reservoir?', `<p>You get back ${money(back)}, half of what you paid.${o.type ? '' : ' The ground is put back as it was, and the water in it is lost.'}</p>${n ? `<p>${n} machine${n > 1 ? 's get their' : ' gets its'} water from it. ${S.ponds.length > 1 ? 'They go to the nearest other reservoir.' : 'They stop until there is a new one.'}</p>` : ''}`, 'Remove', () => {
      if (!Snow.find(o.id)) return;
      Snow.remove(o); this.snowAt = null; UI.toast(`Removed. Refund ${money(back)}`); this.refreshSnowPanel(); this.updateHud(); this.updateHover(); Save.write();
    });
  },
  snowHint(q) {
    const m = this.making, p = m && m.plan;
    if (!m) return '<b>Snowmaking</b>: the pistes show how much snow lies there · <span style="color:#ff8a80">red</span> closes, <span style="color:#ffd166">yellow</span> is thin, <span style="color:#8ec5ff">blue</span> is enough · click a machine or a reservoir to manage it';
    if (m.size) return p ? `<b>${PONDS[m.size].name}</b> · ${fmt(PONDS[m.size].m3)} m³ of water at ${fmt(Terrain.elev(p.y))} m · ${fmt(p.m3)} m³ of earth moved${p.trees ? ` · ${p.trees} trees` : ''} · click elsewhere to move it` : `<b>${PONDS[m.size].name}</b>: click fairly flat ground, best near a <span style="color:#8ec5ff">blue stream</span> and close to your pistes`;
    if (m.pond) return p ? `<b>${p.name[0].toUpperCase() + p.name.slice(1)}</b> carries ${fmt(Math.round(p.q))} l/s. ${p.take} l/s may be taken: the reservoir is full in ${Math.max(1, Math.round(PONDS[m.pond.size].m3 / ((Snow.inflow(m.pond) + p.take) * 86.4)))} days · ${fmt(p.len)} m of pipe` : '<b>Fill the reservoir</b>: click the <span style="color:#8ec5ff">blue stream</span> the water should come from';
    return `<b>${GUNS[m.type].name}</b>: ${m.move ? 'click where it should go, beside a piste' : `click beside a piste, click again to take it back${q ? ` · ${q.n} chosen` : ''}`} · its snow falls ${GUNS[m.type].reach} m up and down the piste${q && q.list.some((g) => g.from) ? ' · pipes included' : ''}`;
  },
  refreshSnowPanel() {
    const S = Game.snow, on = !$('#snow-panel').hidden && !this.dawn;
    if (this.snowAt && !Snow.find(this.snowAt.id)) this.snowAt = null;
    Snow.show(on, this.making, this.making && this.making.pond);
    if (!on) return;
    const put = (id, html) => { const el = $(id); if (el._html !== html) el.innerHTML = el._html = html; }, row = (a, b, c = '') => `<div class="row"><span>${a}</span><b class="${c}">${b}</b></div>`, o = this.snowAt, deg = UI.deg;
    const days = (p) => { const l = Snow.inflow(p), left = PONDS[p.size].m3 - p.water; return left < 1 ? 'full' : !l ? 'no stream yet' : `full in ${Math.max(1, Math.round(left / (l * 86.4)))} day${left / (l * 86.4) < 1.5 ? '' : 's'}`; }, level = (p) => Math.round((100 * p.water) / PONDS[p.size].m3);
    if (o) {
      const T = GUNS[o.type] || PONDS[o.size], plan = o.planned && Snow.planCost(o); let h = `<button class="ghost-btn" data-sel="back">◂ All snowmaking</button><b class="pk-group">${T.name}</b>`;
      if (o.type) {
        const [text, c] = Snow.state(o), low = new Map(); for (const { r, i } of Snow.feeds(o)) low.set(r.name, Math.min(low.has(r.name) ? low.get(r.name) : 999, Snow.bed(r)[i]));
        h += row('Now', text, c) + row('Covers', [...low].map(([n, cm]) => `${n}, ${Math.round(cm)} cm`).join('<br>') || 'nothing') + row('At', `${fmt(Terrain.elev(Terrain.height(o.x, o.z)))} m, ${deg(Snow.air(Terrain.height(o.x, o.z)))}`) + row('Most it makes', `${T.max} m³ an hour`) + row('Upkeep', `${money(T.care)} a day, plus power`) +
          (T.wheels ? '<button class="act" data-move="1">Move it</button>' : '');
      } else if (plan) {
        h += '<p class="plan-tag">📐 Only planned: nothing is paid or dug yet.</p>' + row('Holds', `${fmt(T.m3)} m³`) + row('Would fill it', o.taps.length ? `${+Snow.inflow(o).toFixed(1)} l/s from ${[...new Set(o.taps.map((t) => t.name))].join(', ')}, ${days(o)}` : 'nothing: choose a stream', o.taps.length ? '' : 'neg') + (plan.ok ? row('To build it', `${money(plan.dig.cost)}${o.taps.length ? ` and ${money(plan.pipes)} for the pipe` : ''}`) : `<p class="neg small">⚠ ${plan.msg}</p>`) +
          `<button class="act" data-build="1"${plan.ok && plan.total <= Game.money ? '' : ' disabled'}>🏗 Build it · ${money(plan.total)}</button><button class="act" data-tap="${o.id}">💧 Plan ${o.taps.length ? 'another' : 'the'} stream</button>`;
      } else {
        h += row('Water', `${fmt(o.water)} of ${fmt(T.m3)} m³, ${level(o)}%`, level(o) < 10 ? 'neg' : '') + row('Comes in', o.taps.length ? `${+Snow.inflow(o).toFixed(1)} l/s from ${[...new Set(o.taps.map((t) => t.name))].join(', ')}` : 'nothing: connect it to a stream', o.taps.length ? '' : 'neg') + row('That makes it', days(o)) + row('Machines on it', S.guns.filter((g) => g.pond === o.id).length) +
          row('Pumps', `${o.pumps}, up to ${o.pumps * PUMP} l/s`) + `<p class="dim small">One pump is enough for about three fan guns in very cold air.</p>` +
          `<button class="act" data-tap="${o.id}">💧 Connect ${o.taps.length ? 'another' : 'a'} stream</button><button class="ghost-btn" data-pump="1">Add a pump · ${money(PUMP_COST)}</button>`;
      }
      put('#sn-at', h + (plan ? '<button class="danger-btn" data-off="1">Delete the plan</button>' : `<button class="danger-btn" data-off="1">Remove · ${money(o.cost / 2 + (o.taps || []).reduce((a, t) => a + t.cost / 2, 0))} back</button>`));
    } else put('#sn-at', '');
    $('#sn-rest').hidden = !!o;
    if (o) return;
    const runs = Net.runs.filter((r) => !r.planned), pistes = [...new Set(runs.map((r) => r.piste))].map((k) => { const R = runs.filter((r) => r.piste === k), t = R.map((r) => ({ r, ...Snow.thin(r) })).sort((a, b) => a.cm - b.cm)[0]; return { ...t, k, make: R.every((x) => x.make), reach: this.reached(R) }; }).sort((a, b) => a.cm - b.cm);
    const y = pistes.length ? Math.min(...runs.map((r) => r.b.y)) : 0, N = Snow.night(y), out = S.guns.reduce((a, g) => a + (g.out || 0), 0);
    put('#sn-now', row(`Air at ${fmt(Terrain.elev(y))} m`, `${deg(Snow.air(y))} now`) + row(Game.night ? 'Rest of the night' : 'Tonight', N.hours ? `${N.hours} h cold enough` : 'too mild for snow guns', N.hours ? '' : 'warn') + (N.hours ? row('Each fan gun', `${fmt(Math.round(N.m3 / 10) * 10)} m³ in that time`) : '') +
      (S.guns.length ? row('Running now', out ? `${S.guns.filter((g) => g.out).length} of ${S.guns.length}, ${fmt(out)} m³ an hour` : `none of ${S.guns.length}`) + (S.last && S.last.made >= 1 ? row('Made last night', `${fmt(S.last.made)} m³`) : '') + row('Costs today', money(Snow.cost())) : ''));
    const step = S.ponds.length ? (S.ponds.some((p) => p.taps.length) ? (S.guns.length ? 0 : 3) : 2) : 1, no = S.ponds.find((p) => !p.taps.length);
    put('#sn-steps', !step ? '' : `<p class="small"><b>To make snow:</b><br>${['Dig a reservoir', 'Connect it to a stream', 'Buy machines for your pistes'].map((s, i) => `${i + 1 < step ? '✓' : `${i + 1}.`} ${i + 1 === step ? `<b>${s}</b>` : s}`).join('<br>')}</p>` + (step === 1 ? `<button class="act" data-size="small">💧 ${this.planMode ? 'Plan' : 'Dig'} a small reservoir · about ${money(PONDS.small.cost)}</button>` : step === 2 ? `<button class="act" data-tap="${no.id}">💧 Connect it to a stream</button>` : '<button class="act" data-gun="titan">🔵 Place fan guns · ' + money(GUNS.titan.cost) + ' each</button>'));
    put('#sn-pistes', pistes.map((p) => `<div class="row"><button class="see" data-see="${p.r.id}"><span style="color:${DIFF[p.r.diff].css}">●</span> ${p.r.name} · ${this.depth(p)}<br><span class="small ${p.cm < BARE ? 'neg' : 'dim'}">${p.cm < BARE ? 'closed: too little snow · ' : p.cm < STONY ? 'stones come through · ' : ''}${p.reach ? `machines reach ${Math.round(p.reach * 100)}%` : 'no machine beside it'}</span></button><label class="nowrap small"><input type="checkbox" data-make="${p.k}" aria-label="Make snow on ${p.r.name}"${p.make ? ' checked' : ''}> make snow</label></div>`).join('') || '<p class="dim small">No pistes yet.</p>');
    put('#sn-set', !S.guns.length ? '' : `<div class="row"><span>Until <b>${S.target} cm</b> lie there<br><span class="dim small">More lasts longer, but costs water and power.</span></span><span class="nowrap"><button data-goal="-10" aria-label="Less snow"${S.target < 30 ? ' disabled' : ''}>−</button> <button data-goal="10" aria-label="More snow"${S.target > 70 ? ' disabled' : ''}>+</button></span></div>
      <label class="row"><span>Also by day<br><span class="dim small">Guests dislike the noise and the spray.</span></span><input type="checkbox" data-set="day"${S.day ? ' checked' : ''}></label>
      <label class="row"><span>Start by themselves under ${STONY} cm<br><span class="dim small">On every piste they reach, switched on or not.</span></span><input type="checkbox" data-set="auto"${S.auto ? ' checked' : ''}></label>`);
    put('#sn-shop', Object.entries(GUNS).map(([k, T]) => `<button class="pick" data-gun="${k}"><span class="pk-ico">${T.icon}</span><span class="pk-name">${T.name}</span><span class="pk-meta">${T.steady ? `${Math.round(T.max * 24)} m³ a day in any weather · ${T.kw} kW` : `up to ${T.max} m³ an hour, starts at ${T.from}° wet · ${T.kw} kW`} · <b>${money(T.cost)} each</b></span><span class="pk-desc">${T.desc}</span></button>`).join('') + '<p class="dim small">Pipe and cable to the nearest one: ' + money(PIPE_COST) + ' a metre. The wet thermometer shows less than the air: at 0° and dry weather already −3°.</p>');
    put('#sn-water', S.ponds.map((p) => `<div class="row"><button class="see" data-sel="${p.id}">💧 ${PONDS[p.size].name} · <b class="${level(p) < 10 ? 'neg' : ''}">${level(p)}%</b><br><span class="small ${p.taps.length ? 'dim' : 'neg'}">${p.taps.length ? `${+Snow.inflow(p).toFixed(1)} l/s come in` : 'not connected'}, ${days(p)}</span></button></div>`).join('') +
      S.plans.map((p) => `<div class="row"><button class="see" data-sel="${p.id}">📐 ${p.name}<br><span class="small dim">only planned${p.taps.length ? '' : ', no stream yet'}</span></button></div>`).join('') +
      Object.entries(PONDS).map(([k, T]) => `<button class="pick" data-size="${k}"><span class="pk-ico">💧</span><span class="pk-name">${T.name}</span><span class="pk-meta">${fmt(T.m3)} m³, enough for ${fmt(Math.round(T.m3 / SNOW_WATER / 1000) * 1000)} m³ of snow · <b>from ${money(T.cost)}</b> with a pump</span></button>`).join(''));
  },
  // ---------- the morning ----------
  // Before the resort opens, what the night has loaded is shot, one group of slopes after the other: aim, fire, watch it come down, send groomers to what it buried.
  openDawn() {
    if (Game.over || Game.time !== DAY_START || !Avalanche.calls()) return;
    Game.morning = true; Game.time = DAWN; this.toSlopes();
  },
  // From there the player can go to the map and back as often as they like (toMap, toSlopes): until 8:30 everything can be built and changed, and the clock and the groomers run on.
  toSlopes() {
    const c = this.camera.position.clone().sub(this.controls.target);
    this.setTool('select'); document.body.classList.add('dawn'); $('#dawn').hidden = false;
    this.daySpeed = Game.speed; this.setSpeed(5 / TIME_SCALE);
    this.dawn = { left: Avalanche.sectors(), now: [], down: [], back: [this.controls.target.clone(), c.length(), c] };
    this.nextSector();
  },
  nextSector() {
    const D = this.dawn, r = Groom.buried()[0];
    D.now = D.left.shift() || []; D.down = []; D.stage = D.now.length ? 'aim' : 'done'; this.refreshDawn();
    if (D.now.length) this.lookAtSlopes(D.now); else if (r) { const [x, z] = Groom.front(r); this.flyTo({ x, y: Terrain.height(x, z), z }, 500); }
  },
  // these slopes and the way their snow takes, from below
  lookAtSlopes(list) {
    const P = list.flatMap((s) => { const l = (Avalanche.slide(s) || s.most).lines.reduce((p, q) => (q.n > p.n ? q : p)); return [0, 0.5, 1].map((u) => { const i = 3 * Math.round(u * l.n); return { x: l.way[i], y: Terrain.height(l.way[i], l.way[i + 1]) + 15, z: l.way[i + 1] }; }); });
    let dx = 0, dz = 0; for (let i = 0; i < P.length; i += 3) { dx += P[i + 2].x - P[i].x; dz += P[i + 2].z - P[i].z; }
    const l = Math.hypot(dx, dz) || 1, span = (f) => { const v = P.map(f), a = Math.min(...v), b = Math.max(...v); return [(a + b) / 2, b - a]; }; dx /= l; dz /= l;
    const [u, across] = span((p) => p.z * dx - p.x * dz), [v, along] = span((p) => p.x * dx + p.z * dz), dist = clamp(this.fitDist(across + 250, along + 150), 450, 5000);
    const ways = [0.45, 0.8, 1.3].flatMap((up) => [0, 0.5, -0.5, 1, -1].map((a) => [dx * Math.cos(a) - dz * Math.sin(a), up, dz * Math.cos(a) + dx * Math.sin(a)]));
    this.flyTo({ x: v * dx - u * dz, y: span((p) => p.y)[0], z: v * dz + u * dx }, dist, this.clearWay(P.filter((_, i) => i % Math.ceil(P.length / 12) === 0), dist, ways)); this.fly.dur = 1800;
  },
  dawnPress(what) {
    const D = this.dawn;
    if (what === 'next') this.nextSector();
    else if (what === 'map') this.toMap();
    else if (what === 'open') this.openDay();
    else if (what === 'dig') { this.sendCats(Groom.buried(), true); this.refreshDawn(); }
    else if (what === 'skip') D.wait = D.gap = D.end = 0;
    else if (D.stage === 'aim') {
      const all = what === 'all', much = (g) => g.reduce((a, s) => a + (Avalanche.slide(s) || { m3: 0 }).m3, 0);
      if (all) { const groups = [D.now, ...D.left].sort((a, b) => much(b) - much(a)); D.now = groups.flat(); D.left = []; this.lookAtSlopes(groups[0]); }        // (the largest group first, in full view)
      Object.assign(D, { stage: 'fire', fire: [...D.now], shot: 0, wait: all ? 2 : 0.3, gap: Math.min(0.8, 6 / D.now.length), end: 45 }); this.refreshDawn();
    }
  },
  // a tap on a loaded slope: look at it alone
  dawnTap() {
    const D = this.dawn, h = this.pickTerrain(), s = h && Avalanche.at(h.x, h.z);
    if (D.stage !== 'aim' || !s || !Avalanche.waiting().includes(s) || (D.now.length === 1 && D.now[0] === s)) return;
    D.left = [D.now, ...D.left].map((g) => g.filter((x) => x !== s)).filter((g) => g.length); D.now = [s];
    this.lookAtSlopes(D.now); this.refreshDawn();
  },
  // one after the other goes off; then wait until all the snow has come to rest
  dawnStep(dt) {
    const D = this.dawn, A = Avalanche;
    if (!D || D.stage !== 'fire' || (D.end -= dt, D.wait -= dt) > 0) return;
    const s = D.fire.find((x) => A.slide(x));
    if (s) { D.fire.splice(0, D.fire.indexOf(s) + 1); D.down.push(...A.release(s, 'blast', A.guns(s))); D.shot++; D.wait = D.gap; }
    else if (D.end < 0 || !A.flows.some((f) => f.lines.some((l) => l.d < l.n - 0.01))) { if (D.end < 0) for (const f of A.flows) f.t = 1e6; D.stage = 'done'; A.damage(D.down); A.close(); D.left = D.left.map((g) => g.filter((x) => A.slide(x))).filter((g) => g.length); this.refreshDawn(); Save.write(); }
  },
  refreshDawn() {
    const D = this.dawn, A = Avalanche, shots = (list) => money(list.reduce((a, s) => a + A.guns(s).reduce((c, g) => c + GUARDS[g.type].shot, 0), 0)), sum = (F) => fmt(Math.round(F.reduce((a, f) => a + f.m3, 0) / 100) * 100), s = (n) => (n > 1 ? 's' : ''), away = [['map', '🛠 Build meanwhile'], ['open', '☀ Open the resort']], B = [];
    let text = '';
    if (D.stage === 'aim') {
      const more = [...new Set(D.now.flatMap((x) => A.chain(x).map((c) => c.s)))].filter((x) => !D.now.includes(x)), F = [...D.now, ...more].map((x) => A.slide(x)).filter(Boolean), fix = F.reduce((a, f) => a + A.repairs(f), 0), hit = [...new Set(F.flatMap((f) => [...A.lies(f).keys()].map((r) => r.name)))];
      text = `<b>Above ${A.names([...new Set(D.now.map((x) => x.name.replace(/^above | \(\d+\)$/g, '')))])}</b><br>${D.now.length > 1 ? `${D.now.length} slopes, ` : ''}${sum(F)} m³ of snow${more.length ? `, with ${more.length} more slope${s(more.length)} that this sets off` : ''}. ` +
        (hit.length ? `It would bury ${A.names(hit)}` : 'It would bury no piste') + (fix > 500 ? ` and <span class="neg">break about ${money(Math.round(fix / 1000) * 1000)}</span>.` : '.');
      B.push(['fire', `💥 Detonate · ${shots(D.now)}`, 'fire'], ...(D.left.length ? [['all', `💥 All ${D.now.length + D.left.flat().length} · ${shots([...D.now, ...D.left.flat()])}`]] : []), ['next', 'Leave it'], ...away);
    } else if (D.stage === 'done') {
      const heaps = Groom.buried(), wait = heaps.filter((r) => !r.heap.sent), under = D.down.length ? heaps.filter((r) => D.down.some((f) => f.under.has(r))) : wait, off = D.down.length - D.shot, n = Game.cats.length, left = A.waiting().length, busy = this.clearing();
      text = (D.down.length ? `<b>${sum(D.down)} m³ came down${off > 0 ? `, ${off} slope${s(off)} set off by the others` : ''}.</b><br>` : '') + (under.length ? `Buried: <b>${A.names(under.map((r) => r.name))}</b>. ` : D.down.length ? 'It stopped before your pistes. ' : '') +
        (wait.length ? `${wait.length > under.length ? `${under.length ? 'With those from before ' : ''}${wait.length} piste${wait.length > 1 ? 's stay' : ' stays'} closed` : 'Closed'} until groomers have cleared the snow${n ? `, ${Game.cats.filter((c) => !c.dig).length} of ${n} are free` : ', and you have none: buy one under 🚜 Grooming'}. ` : '') +
        (busy ? `${busy}No need to wait here: they carry on while you build, and after opening. ` : '') + (!D.left.length && left ? `${left} slope${s(left)} still loaded: what lies below stays closed.` : '');
      if (wait.length && n) B.push(['dig', `🚜 Send groomers${wait.length > 1 ? ` to ${wait.length} pistes` : ''}`, 'fire dig']);
      B.push(...(D.left.length ? [['next', `Next slopes ▸ ${D.left.length} left`]] : []), ...away);
    } else B.push(['skip', 'Skip ▸▸']);
    $('#dawn-text').innerHTML = text; $('#dawn-btns').innerHTML = B.map(([k, t, c]) => `<button data-dawn="${k}"${c ? ` class="${c}"` : ''}>${t}</button>`).join('');
    this.updateHud();
  },
  // how far the groomers are that were sent to buried pistes
  clearing() { const last = Groom.buried().some((r) => r.heap.sent) && Groom.allClear(); return last ? `🚜 Groomers are at it, ${last < DAY_END ? `all clear about ${clock(last)}` : 'but not done today'}. ` : ''; },
  toMap() {
    const [t, dist, dir] = this.dawn.back;
    this.dawn = null; document.body.classList.remove('dawn'); $('#dawn').hidden = true;
    this.setSpeed(this.daySpeed); this.flyTo(t, dist, dir); this.updateHud(); this.updateHover();
  },
  // by hand, or by itself at 8:30 when the player is on the map
  openDay() {
    if (this.dawn) this.toMap();
    Groom.work(DAY_START - Game.time);                                               // (the groomers carry on until then)
    Game.morning = false; Game.time = DAY_START; Avalanche.today();
    const n = Avalanche.waiting().length; UI.toast(`☀ The resort is open.${n ? ` ${n} slope${n > 1 ? 's are' : ' is'} still loaded: what lies below stays closed until you shoot, see ❄ Avalanches.` : ''}`);
    this.updateHud(); this.updateHover(); Save.write(true);
  },
  morningHint() {
    const n = Groom.buried().filter((r) => !r.heap.sent).length;
    return `<b>The resort opens at ${clock(DAY_START)}.</b> Until then you can build and change everything. ${this.clearing()}` + (n ? `<span class="warn">${n} buried piste${n > 1 ? 's wait' : ' waits'} for groomers</span>, see ❄ Avalanches.` : '');
  },
  // go along with the next team of groomers at work, until the map is moved
  nextCat() {
    const dig = Game.cats.filter((c) => c.late && c.trip && c.pose), out = [...Groom.tonight().teams.map((t) => t.cats.find((c) => c.pose && c.busy)).filter(Boolean), ...dig.filter((c, i) => dig.findIndex((x) => x.dig === c.dig) === i)];
    if (!out.length) return UI.toast('No groomer is at work any more.');
    this.showCat(out[(out.indexOf(this.wasFollow) + 1) % out.length]);
  },
  showCat(c) {
    const q = c.pose, u = Lifts.real, p = { x: q.x, y: q.y + 5 * u, z: q.z }, turn = [0.8, -0.8, 2.3, -2.3, 1.55, -1.55, 0, 3.14];
    this.flyTo(p, 95 * u, this.clearWay([p], 95 * u, [0.5, 0.9, 1.6].flatMap((up) => turn.map((a) => [Math.sin(q.yaw + a), up, Math.cos(q.yaw + a)]))));
    this.wasFollow = this.follow = c; this.at = { x: q.x, y: q.y, z: q.z, yaw: q.yaw };
  },
  goAlong(dt) {
    const c = this.follow, q = c && c.pose, cam = this.camera.position;
    if (!c) return;
    if (!q || !Game.night || !this.hold) { this.follow = null; return; }
    const d = new THREE.Vector3(q.x - this.at.x, q.y - this.at.y, q.z - this.at.z), mine = Groom.mine && Groom.mine.c === c; Object.assign(this.at, { x: q.x, y: q.y, z: q.z });
    if (this.fly) { this.fly.toT.add(d); this.fly.toP.add(d); return; }
    this.controls.target.add(d); cam.add(d); this.hold.add(d);
    if (mine) {                                                           // the view turns with it, a little later, and stays above the ground
      const t = this.controls.target, turn = Math.atan2(Math.sin(q.yaw - this.at.yaw), Math.cos(q.yaw - this.at.yaw)) * (1 - Math.exp(-3 * dt)); this.at.yaw += turn;
      cam.sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(t);
      for (let u = 0.2; u < 1; u += 0.1) { const x = q.x + (cam.x - q.x) * u, z = q.z + (cam.z - q.z) * u; if (Terrain.inside(x, z)) cam.y = Math.max(cam.y, q.y + 5 + (Terrain.height(x, z) + 2 - q.y - 5) / u); }
      return;
    }
    for (let u = 0.1; u < 1; u += 0.1) {                                  // the ground came between: look from another side
      const x = q.x + (cam.x - q.x) * u, z = q.z + (cam.z - q.z) * u;
      if (Terrain.inside(x, z) && Terrain.height(x, z) > q.y + 5 + (cam.y - q.y - 5) * u) return this.showCat(c);
    }
  },

  // ---------- the groomer in the player's hands ----------
  // the one the player looks at, or the first that is out or in the yard
  ownCat() { return Game.cats.includes(this.wasFollow) ? this.wasFollow : Game.cats.find((c) => c.busy) || Game.cats[0] || null; },
  sendCat(c, r) {
    const no = r.planned ? `${r.name} is only planned.` : r.heap ? `Avalanche snow lies on ${r.name}. Tap it without an order to send groomers there.` : r.natural ? `You left ${r.name} to the bumps. Switch grooming on for it first.` : r.diff === 2 && !CATS[c.type].winch ? `${r.name} is black: it needs a groomer with a winch.` : Groom.ready(Net.chains().find((x) => x.includes(r)) || [r]) >= 1 ? `${r.name} is done already.` : c.late ? 'This one still clears avalanche snow.' : '';
    if (no) return UI.toast(no);
    Groom.order(c, r); this.sending = null; this.showCat(c); this.updateHover(); UI.toast(`🚜 ${CATS[c.type].name} drives to ${r.name}.`);
  },
  // the night so far, in a line
  nightHint() {
    const P = Groom.tonight().pistes, n = P.filter((p) => Groom.ready(p) >= 1).length, all = P.reduce((a, p) => a + p.reduce((b, r) => b + r.len * r.width, 0), 0), part = P.reduce((a, p) => a + Groom.ready(p) * p.reduce((b, r) => b + r.len * r.width, 0), 0) / (all || 1);
    return P.length ? `<b>${n} of ${P.length} pistes groomed</b> · ${Math.floor(part * 100)}% of the snow · bright stripes are done, dull snow is not yet` : '<b>The groomers are out.</b> ☀ Next day ends the night.';
  },
  bindDriving() {
    const pad = $('#drive-pad'), knob = pad.firstElementChild;
    const put = (e) => { const b = pad.getBoundingClientRect(), R = b.width / 2, x = (e.clientX - b.left) / R - 1, y = 1 - (e.clientY - b.top) / R, l = Math.max(1, Math.hypot(x, y)); this.stick = [x / l, y / l]; knob.style.transform = `translate(${(x / l) * R * 0.6}px, ${(-y / l) * R * 0.6}px)`; };
    const off = () => { this.stick = null; knob.style.transform = ''; };
    pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); put(e); e.preventDefault(); };
    pad.onpointermove = (e) => { if (this.stick) put(e); };
    pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = off;
    $('#drive-cat').onclick = () => this.takeCat(this.ownCat());
    $('#drive-out').onclick = () => this.leaveCat();
  },
  takeCat(c) {
    if (!c) return UI.toast('You have no groomer. Buy one under 🚜 Grooming.');
    if (Game.time >= DAY_END + SHIFT - 60) return UI.toast('The shift is over. ☀ Next day ends the night.');
    this.setTool('select'); this.sending = this.stick = null; Groom.take(c); Game.render();
    document.body.classList.add('driving'); $('#drive').hidden = false; this.setSpeed(Groom.mine.pace / TIME_SCALE);
    this.controls.enablePan = false; this.controls.touches.ONE = THREE.TOUCH.ROTATE;
    const q = c.pose; this.flyTo({ x: q.x, y: q.y + 6, z: q.z }, 74, new THREE.Vector3(-Math.sin(q.yaw), 0.5, -Math.cos(q.yaw)));
    this.wasFollow = this.follow = c; this.at = { x: q.x, y: q.y, z: q.z, yaw: q.yaw }; this.driveText();
  },
  leaveCat(why) {
    if (!Groom.mine) return;
    const c = Groom.mine.c; Groom.release(); document.body.classList.remove('driving'); $('#drive').hidden = true;
    this.controls.enablePan = true; this.controls.touches.ONE = THREE.TOUCH.PAN; this.setTool('select'); this.setSpeed(5 / TIME_SCALE); this.wasFollow = this.follow = c; if (why) UI.toast(why);
  },
  // keys or the stick on the screen
  steer() {
    const M = Groom.mine, k = this.keys, on = (...a) => a.some((x) => k.has(x)); if (!M) return;
    if (Game.time >= DAY_END + SHIFT) return this.leaveCat('The shift is over: the groomers drive home. ☀ Next day ends the night.');
    M.stick = this.stick || [on('d', 'arrowright') - on('a', 'arrowleft'), on('w', 'arrowup') - on('s', 'arrowdown')];
    if (Math.abs(M.stick[0]) < 0.12) M.stick[0] = 0;                      // (straight on doesn't take a steady hand)
  },
  driveText() {
    const M = Groom.mine; if (!M) return;
    const runs = M.run && M.job.runs, part = runs ? Groom.ready(runs) : 0, el = $('#drive-top'), dig = M.run && M.run.heap;
    const html = `<b>${CATS[M.c.type].name}</b> · ${clock(Game.time)}<br>${M.why ? `<span class="neg">${M.why}</span>` : !runs ? 'Drive to a piste.' : dig ? `${M.run.name}: ${fmt(Math.ceil(dig.left / 10) * 10)} m³ of avalanche snow left` : part >= 1 ? `${M.run.name} is done ✓` : `${M.run.name}: ${Math.floor(part * 100)}% groomed`}`;
    if (el._html !== html) el.innerHTML = el._html = html;
    $('#drive-bar').style.width = `${(dig ? 1 - dig.left / dig.all : part) * 100}%`;
    if (runs && !dig && part >= 1 && M.praised !== M.run.piste) { M.praised = M.run.piste; UI.toast(`✓ ${M.run.name} is smooth from edge to edge.`); }
  },
  // the numbers of the pistes on the map: at night, and while avalanche snow is cleared, with how much is done
  pisteLabels() {
    if (!Game.night && !this._parts && !Net.runs.some((r) => r.heap)) return;
    this._parts = Game.night || Net.runs.some((r) => r.heap);
    for (const c of Net.chains()) for (const r of c) {
      if (r.planned) continue;
      const part = r.heap ? 1 - r.heap.left / r.heap.all : Game.night && !r.natural && c.every((x) => x.len <= r.len) ? Groom.ready(c) : null, pc = part == null ? null : Math.floor(part * 100), el = r.label.el;
      r.label.set(pc == null ? String(r.piste) : pc >= 100 ? `${r.piste} ✓` : `${r.piste} · ${pc}%`);
      el.classList.toggle('part', pc != null); el.classList.toggle('done', pc >= 100); el.style.setProperty('--part', pc == null ? '' : `${pc}%`);
    }
  },

  // lay a finished run anew: the same tool, starting from the line it has
  editRun(r) {
    const line = Piste.tidy(r.dense.map((p) => ({ x: p.x, z: p.z }))), d = this.newDraft();
    line[0] = { x: r.a.x, z: r.a.z, node: r.a }; line[line.length - 1] = { x: r.b.x, z: r.b.z, node: r.b };
    Object.assign(this.lay, { diff: r.gradeDeg ? RUN_DEG.findIndex((g, k) => r.gradeDeg <= g + 1 || k === 2) : r.diff, width: r.width });
    this.setTool('run');
    Object.assign(d, { pts: line, done: true, edit: r }); this.draft = d; r.vis.visible = false;
    this.syncRunOptions();
    if (this.touch) $('#hud').classList.add('fold');               // (the panel would lie over the run)
    this.lookAlong(r.b, r.a, Math.hypot(r.box.x1 - r.box.x0, r.box.z1 - r.box.z0));
  },

  // live cut/fill overlay and price while dragging the Terraform brush
  queueFlatPreview() {
    clearTimeout(this.flatTimer);
    this.flatTimer = setTimeout(() => {
      const st = this.stroke && this.stroke.flat;
      if (!st) return;
      this.flatPlan = Net.flattenPlan(Net.flattenOp(st.pts, st.y, this.brush, this.flatMode, this.flatBy));
      const ew = this.flatPlan.ew;
      this.showGround(new Map(ew.ks.map((k, n) => [k, ew.dhs[n]])), [], ew.fine);
      this.updatePreview();
    }, 60);
  },
  applyFlatten(st) {
    clearTimeout(this.flatTimer);
    const mode = st.pts.length > 1 ? this.flatMode : this.flatMode === 'slope' ? 'level' : this.flatMode;
    const plan = Net.flattenPlan(Net.flattenOp(st.pts, st.y, this.brush, mode, this.flatBy));
    this.flatPlan = null; this.showGround(null);
    if (!plan.ok) { UI.toast(plan.msg); this.updateHover(); return; }
    Net.flatten(plan);
    const what = mode === 'smooth' ? 'Smoothed the ground' : mode === 'back' ? 'Put the mountain back' : mode === 'raise' || mode === 'lower' ? `${mode === 'raise' ? 'Raised' : 'Lowered'} the ground by up to ${this.flatBy} m` : mode === 'slope' ? `Graded an even slope from ${fmt(Terrain.elev(st.y))} m to ${fmt(Terrain.elev(plan.op.pts[plan.op.pts.length - 1].y))} m` : `Levelled the ground to ${fmt(Terrain.elev(st.y))} m`;
    UI.toast(`${what}: ${fmt(plan.volume)} m³ of earthworks${plan.trees ? ` and ${plan.trees} trees` : ''} for ${money(plan.cost)}`);
    Save.write(); this.updateHover();
  },

  toggleEarthworks(on = !this.earthOn) {
    this.earthOn = on;
    $('#earthworks').classList.toggle('active', on);
    this.refreshEarthworks();
  },
  refreshEarthworks() {
    if (this.allEarth) { this.scene.remove(this.allEarth); this.allEarth.geometry.dispose(); this.allEarth.material.dispose(); this.allEarth = null; }
    if (!this.earthOn) return;
    const changes = Terrain.earthworksSoFar();
    if (!changes.size) { UI.toast('Nothing dug or filled yet.'); return; }
    this.allEarth = Terrain.earthOverlay(changes);
    this.scene.add(this.allEarth);
  },

  toggleRelief(on = !this.reliefOn) {
    this.reliefOn = on;
    Terrain.showRelief(on);
    $('#relief').classList.toggle('active', on);
    try { localStorage.setItem('skiresort.relief', on ? '1' : '0'); } catch { /* ignore */ }
  },
  toggleContours(on = !this.contoursOn) {
    this.contoursOn = on;
    Terrain.showContours(on);
    $('#contours').classList.toggle('active', on);
    try { localStorage.setItem('skiresort.contours', on ? '1' : '0'); } catch { /* ignore */ }
  },

  bindFlatOptions() {
    const sync = () => {
      for (const b of document.querySelectorAll('[data-flat]')) b.classList.toggle('active', b.dataset.flat === this.flatMode);
      $('#flat-note').textContent = FLAT[this.flatMode][2];
      $('#flat-size-row').hidden = this.flatMode === 'track'; $('#flat-by-row').hidden = this.flatMode !== 'raise' && this.flatMode !== 'lower';
      $('#flat-by').value = this.flatBy; $('#flat-by-v').textContent = `${this.flatBy} m`;
      this.trackPick = null; this.showGround(null);
      this.updateHover();
    };
    $('#flat-size').oninput = (e) => this.setBrush(0, +e.target.value);
    this.setBrush(0, this.BRUSHES.indexOf(this.brush) >= 0 ? this.BRUSHES.indexOf(this.brush) : 7);
    this.flatMode = 'level'; this.flatBy = 4;
    $('#flat-by').oninput = (e) => { this.flatBy = +e.target.value; sync(); };
    for (const b of document.querySelectorAll('[data-flat]')) b.onclick = () => { this.flatMode = b.dataset.flat; sync(); };
    sync();
  },

  bindRunOptions() {
    const about = ['Never steeper than 23%. Everybody can ski it, beginners nothing else.', 'Never steeper than 36%. For intermediates and better.', 'Up to 60% steep, for experts only. The most direct way down.'];
    const sync = this.syncRunOptions = () => {
      const L = this.lay;
      for (const b of document.querySelectorAll('[data-rdiff]')) b.classList.toggle('active', +b.dataset.rdiff === L.diff);
      $('#ro-title').textContent = this.draft && this.draft.edit ? `Change ${this.draft.edit.name}` : 'New piste';
      $('#ro-about').textContent = L.shape ? about[L.diff] : 'Follows the natural ground, as steep as that is.';
      $('#ro-width').value = L.width; $('#ro-width-v').textContent = `${L.width} m`;
      $('#ro-find').checked = L.find; $('#ro-grade').checked = L.shape; $('#ro-bridge').checked = L.bridge;
      $('#sl-good').style.background = ['#9cc9f5', '#f7b3ad', '#a5a5ae'][L.diff]; $('#sl-text').textContent = `up to ${[25, 40, 60][L.diff]}%: easy to shape`;
      if (this.tool === 'run') Terrain.showSlopeMap(L.diff);
      this.updateHover();
    };
    const set = (k, v) => { this.lay[k] = v; sync(); };
    [$('#ro-width').min, $('#ro-width').max] = RUN_WIDTHS;
    for (const b of document.querySelectorAll('[data-rdiff]')) b.onclick = () => set('diff', +b.dataset.rdiff);
    $('#ro-width').oninput = (e) => set('width', +e.target.value);
    $('#ro-find').onchange = (e) => set('find', e.target.checked);
    $('#ro-grade').onchange = (e) => set('shape', e.target.checked);
    $('#ro-bridge').onchange = (e) => set('bridge', e.target.checked);
    $('#ro-build').onclick = () => this.finishRun();
    $('#ro-clear').onclick = () => this.dropRun();
    sync();
  },

  // ---------- plans ----------
  setPlanMode(on) {
    this.planMode = on;
    $('#plan-mode').classList.toggle('active', on);
    this.refreshSnowPanel(); this.updateHover();
  },

  buildPlan(e) {
    const r = Net.confirmPlan(e);
    if (!r.ok) return UI.toast(r.msg);
    UI.toast(`🏗 Built ${e.name} for ${money(r.cost)}${r.issues.length ? `, but it failed inspection and stays closed: ${r.issues[0]}` : ''}`);
    if (this.earthOn) this.refreshEarthworks();
    Save.write();
    this.refreshPlans();
    if (e.kind === 'pond') { this.snowAt = r.pond; this.refreshSnowPanel(); this.updateHud(); } else if (this.panelLift === Net.head(e)) this.openLiftPanel(e);
  },

  buildAllPlans() {
    let n = 0, spent = 0;
    for (const e of Net.plans()) {
      const r = Net.confirmPlan(e);
      if (!r.ok) { UI.toast(`${r.msg}. Stopped after ${n} build${n === 1 ? '' : 's'}.`); break; }
      n++; spent += r.cost;
    }
    if (n) UI.toast(`🏗 Built ${n} planned item${n === 1 ? '' : 's'} for ${money(spent)}`);
    if (this.earthOn) this.refreshEarthworks();
    Save.write();
    this.refreshPlans();
  },

  refreshPlans() {
    const plans = Net.plans();
    $('#plans-btn').textContent = `📐 Plans${plans.length ? ` (${plans.length})` : ''}`;
    if ($('#plans-panel').hidden) return;
    let total = 0;
    $('#plans-list').innerHTML = plans.length ? '' : '<p class="dim small">No plans yet. Switch on <b>📐 Plan only</b> in the toolbar and place lifts, runs or reservoirs. Nothing is paid until you build them here.</p>';
    plans.forEach((e, i) => {
      const c = Net.planCost(e); total += c.total;
      const pond = e.kind === 'pond', what = pond ? `💧 ${fmt(PONDS[e.size].m3)} m³ · ${e.taps.length ? `water from ${[...new Set(e.taps.map((t) => t.name))].join(', ')}` : 'no stream yet'}` : e.kind === 'lift' ? `${e.T.icon} ${e.T.name} · ${fmt(Net.lineInfo(e).len)} m` : `${DIFF[e.diff].name} run · ${fmt(e.len)} m${e.gradeDeg ? ' · shaped' : ''}`;
      const warn = pond ? (c.ok ? '' : `<span class="neg small">⚠ ${c.msg}</span>`) : e.kind === 'lift' && Net.lineInfo(e).issues.length ? `<span class="neg small">⚠ would fail inspection</span>` : '';
      const row = document.createElement('div');
      row.className = 'plan-row';
      row.innerHTML = `<div><b>${e.name}</b> <span class="dim small">${what}</span><br>${money(c.total)} ${warn}</div>
        <div class="plan-btns"><button data-a="show" title="Show">◎</button><button data-a="build">Build</button><button data-a="del" title="Delete plan">✕</button></div>`;
      row.querySelector('[data-a="show"]').onclick = () => {
        if (pond) return this.showPond(e);
        const t = e.kind === 'lift' ? Net.lineInfo(e).tail : e, m = e.kind === 'lift' ? { x: (e.a.x + t.b.x) / 2, z: (e.a.z + t.b.z) / 2 } : e.dense[e.dense.length >> 1];
        this.flyTo({ x: m.x, y: Terrain.height(m.x, m.z), z: m.z }, Math.max(500, (e.kind === 'lift' ? Net.lineInfo(e).len : e.len) * 0.9));
        if (e.kind === 'lift') this.openLiftPanel(e);
      };
      row.querySelector('[data-a="build"]').onclick = () => this.buildPlan(e);
      row.querySelector('[data-a="del"]').onclick = () => this.askRemove(e);
      $('#plans-list').appendChild(row);
    });
    $('#plans-total').innerHTML = `${money(total)}${total > Game.money ? ' <span class="neg">(more than you have)</span>' : ''}`;
    $('#plans-build-all').disabled = !plans.length;
    $('#plans-build-all').textContent = plans.length ? `Build all · ${money(total)}` : 'Build all';
  },

  showPond(p) { this.setTool('snow'); this.snowAt = p; this.flyTo({ x: p.x, y: Terrain.height(p.x, p.z), z: p.z }, 260); this.refreshSnowPanel(); $('#hud').classList.remove('fold'); $('#snow-panel').scrollTop = 0; },

  // ---------- restaurants ----------
  buildFoodPicker() {
    const box = $('#food-types');
    box.innerHTML = `<b class="pk-title">Places to eat</b>
      <p class="dim small">Guests want a coffee mid-morning, lunch around midday and a coffee in the afternoon. When it's time, they head for the quickest place to eat, by piste, lift and footpath, but they'll go up to ${VIEW_PULL / 60} minutes further for a great view, and pay up to ${Math.round(VIEW_PRICE * 100)}% more for the same meal there. The lodges at the base have ${LODGE_SEATS} seats.</p>`;
    const pick = (key, T, meta) => {
      const b = document.createElement('button');
      b.className = 'pick' + (key === this.foodType ? ' active' : '');
      b.innerHTML = `<span class="pk-ico">${T.icon}</span><span class="pk-name">${T.name}</span>
        <span class="pk-meta">${meta} · ${money(T.cost)} · ${money(T.op)}/day</span><span class="pk-desc">${T.desc}</span>`;
      b.onclick = () => { this.foodType = key; this.buildFoodPicker(); this.updateHover(); };
      box.appendChild(b);
    };
    for (const [key, T] of Object.entries(FOOD_TYPES)) if (!T.deck) pick(key, T, `${T.seats} seats`);
    box.insertAdjacentHTML('beforeend', `<b class="pk-title">Lookouts</b><p class="dim small">Guests who want a view head for a viewpoint or a platform, the better the view the more of them, and some come just for one. Point anywhere to see how good the view is there (★ in the hint below).</p>`);
    for (const [key, T] of Object.entries(FOOD_TYPES)) if (T.deck) pick(key, T, `telescopes ${money(TELESCOPE)}`);
    const list = Net.nodes.filter((n) => n.food);
    if (list.length) box.insertAdjacentHTML('beforeend', '<b class="pk-title">Yours</b>' + list.map((n) => {
      const T = FOOD_TYPES[n.food.type];
      return `<div class="row small"><span>${T.icon} ${n.food.name} <span class="dim">${stars(Game.viewOf(n))}</span></span><b>${T.deck ? `${fmt(n.food.visits || 0)} visits` : `${n.eating || 0}/${T.seats}`} · ${money(n.food.today || 0)} today</b></div>`;
    }).join(''));
  },
  clearFoodVis() {
    if (this.foodVis) { this.scene.remove(this.foodVis); this.foodVis.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.foodVis = null; }
    this.foodPlanNow = null;
  },
  hoverFood(hit) {
    this.clearFoodVis();
    if (!hit) return;
    const fp = this.foodPlanNow = Net.foodPlan(this.foodType, hit.x, hit.z);
    const col = fp.ok ? 0x3dff9a : 0xff4d4d, y = (x, z) => Terrain.height(x, z) + 3, g = new THREE.Group();
    if (fp.fp) {
      const f = fp.fp, c = [];
      for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) {
        const x = f.cx + f.ux * f.hl * a - f.uz * f.hw * b, z = f.cz + f.uz * f.hl * a + f.ux * f.hw * b;
        c.push(new THREE.Vector3(x, y(x, z), z));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: col, depthTest: false })));
    }
    if (fp.attach) {
      const t = fp.attach, line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(fp.x, y(fp.x, fp.z), fp.z), new THREE.Vector3(t.x, y(t.x, t.z), t.z)]),
        new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 4, gapSize: 3, depthTest: false }));
      line.computeLineDistances(); g.add(line);
    }
    g.traverse((o) => { o.renderOrder = 12; });
    this.foodVis = g; this.scene.add(g);
  },
  showFoodTooltip(n) {
    const tt = $('#tooltip'), T = FOOD_TYPES[n.food.type];
    if (!this.mouse || this.touch) return;
    tt.innerHTML = `<b>${T.icon} ${n.food.name} · ${T.name}</b><br>View ${stars(Game.viewOf(n))}${Game.scenic(n) ? ` · prices +${Math.round((Game.priceFactor(n) - 1) * 100)}%` : ''}<br>` +
      (T.deck ? `${fmt(Game.skiers.filter((s) => s.state === 'view' && s.trip && s.trip.deck === n).length)} on the platform now · ${fmt(n.food.visits || 0)} visits today<br>` : `${n.eating || 0} of ${T.seats} seats taken<br>`) +
      `${T.deck ? 'Telescopes' : 'Sales'} today ${money(n.food.today || 0)}${n.food.yesterday != null ? ` <span class="dim">(yesterday ${money(n.food.yesterday)})</span>` : ''} · costs ${money(T.op)}/day` +
      (this.tool === 'bulldoze' ? `<br><span class="neg">Click to remove · refund ${money(T.cost / 2)}</span>` : '');
    tt.style.left = this.mouse.x + 16 + 'px'; tt.style.top = this.mouse.y + 16 + 'px';
    tt.hidden = false;
  },

  // ---------- next section of a line ----------
  // Lift tool with the start fixed on this lift's top station. The same type (detachable chairs and
  // gondolas) continues the line through a shared angle station; any other type gets its own
  // station beside it, joined by a footpath, where skiers change lifts.
  startNextSection(l) {
    this.closeLiftPanel();
    if (l.type !== this.liftType) { this.liftType = l.type; this.buildLiftPicker(); }
    this.setTool('lift');
    this.draft.a = { x: l.b.x, z: l.b.z, y: l.b.y, node: l.b };
    this.draft.from = l;
    this.flyTo({ x: l.b.x, y: l.b.y, z: l.b.z }, 900);
    this.updateHover();
  },

  // ---------- moving a lift ----------
  // The draft is a copy of the lift's whole line (Net.linePoints). Its points can be dragged in any order, taken out or, on a
  // Poma, added. What doesn't fit is only marked, and the lift stays as it is until "Move it". sel: the chosen curve pylon.
  startLine(l, pts = null) {
    const was = Net.linePoints(l);
    this.setTool('line', { l, pts: pts || was, undo: pts ? [was] : [], sel: 0, memo: new Map() });
    this.lookAlong(was[0], was[was.length - 1]);
    this.drawLine(); this.updateHover();
  },
  // look at the ground from a (below) up to b so that it runs up the screen, clear of the bars; size: how much there is to see, m
  lookAlong(a, b, size = 0, least = 300) {
    const L = flatDist(a, b) || 1, x = a.x + (b.x - a.x) * 0.42, z = a.z + (b.z - a.z) * 0.42;
    this.flyTo({ x, y: Terrain.height(x, z), z }, Math.max(least, Math.max(L, size) * (innerWidth < innerHeight ? 1.9 : 1.5)), { x: (a.x - b.x) / L, y: 1.2, z: (a.z - b.z) / L });
  },
  isBend(k) { const d = this.draft; return d.l.T.bends && k > 0 && k < d.pts.length - 1; },
  queueLine() { if (!this.lineTimer) this.lineTimer = setTimeout(() => { this.lineTimer = null; if (this.tool === 'line') { this.drawLine(); this.updatePreview(); } }, 25); },
  clearLine() {
    if (this.lineVis) { this.scene.remove(this.lineVis); this.lineVis.traverse((o) => { if (o.geometry && !o.isSprite) { o.geometry.dispose(); o.material.dispose(); } }); this.lineVis = null; }
    for (const t of this.lineTags || []) t.remove();
    this.lineTags = [];
  },
  drawLine() {
    const d = this.draft, T = d.l.T, P = d.plan = Net.linePlan(d.l, d.pts, d.memo), S = P.spots, n = S.length - 1, h = Math.max(2, Math.min(T.towerH, 15)) * Lifts.hScale(T);
    this.clearLine();
    const g = this.lineVis = new THREE.Group(), C = new THREE.Color(), rope = { pos: [], col: [] }, band = { pos: [], col: [] };
    const add = (to, ...p) => { to.pos.push(...p); for (let i = 0; i < p.length; i += 3) to.col.push(C.r, C.g, C.b); };
    const tag = (p, k, key) => {                         // what is wrong at a place, or how much the line turns there
      const bad = P.bad.filter((b) => b[key] === k), all = bad.concat(P.warn.filter((b) => b[key] === k)).map((b) => b.tag || b.msg);
      const text = all.length ? all.join('<br>') : key === 'k' && this.isBend(k) ? `${Math.round(P.turns[k])}°` : '';
      if (text) this.lineTags.push(Labels.add(text, `steep ${bad.length ? 'bad' : all.length ? '' : 'fine'}`, { x: p.x, y: Terrain.height(p.x, p.z) + h * 2, z: p.z }));
    };
    const mid = (i) => ({ x: (S[i].x + S[i + 1].x) / 2, z: (S[i].z + S[i + 1].z) / 2 });
    d.along = []; let long = 0;
    for (let i = 0; i < n; i++) {
      const A = S[i], B = S[i + 1], L = flatDist(A, B) || 1, m = Math.ceil(L / 10), w = 3, px = (-(B.z - A.z) / L) * w, pz = ((B.x - A.x) / L) * w, q = P.legs[i];
      if (L > flatDist(S[long], S[long + 1])) long = i;
      C.set(P.bad.some((b) => b.leg === i || b.k === i || b.k === i + 1) ? 0xff4d4d : P.warn.some((b) => b.leg === i) ? 0xffb347 : 0x3dff9a);
      if (q) add(rope, ...Lifts.previewGeometry(T, q.a, q.P));
      const at = (k) => { const x = A.x + ((B.x - A.x) * k) / m, z = A.z + ((B.z - A.z) * k) / m; return { x, z, y: Terrain.height(x, z) + 1.5, h, leg: i }; };
      for (let k = 0; k < m; k++) {
        const a = at(k), b = at(k + 1);
        add(band, a.x - px, a.y, a.z - pz, a.x + px, a.y, a.z + pz, b.x + px, b.y, b.z + pz, a.x - px, a.y, a.z - pz, b.x + px, b.y, b.z + pz, b.x - px, b.y, b.z - pz);
        d.along.push(a, { ...a, h: 2 });
      }
      tag(mid(i), i, 'leg');
    }
    // a handle on every point, and one beside the line that moves all of it
    const M = mid(long), L = flatDist(S[long], S[long + 1]) || 1, off = clamp(flatDist(S[0], S[n]) * 0.12, 25, 150);
    d.dots = S.map((p) => ({ x: p.x, z: p.z, h })).concat({ x: M.x - ((S[long + 1].z - S[long].z) / L) * off, z: M.z + ((S[long + 1].x - S[long].x) / L) * off, h });
    d.dots.forEach((p, k) => {
      const y = Terrain.height(p.x, p.z), s = new THREE.Sprite(k > n ? this.dotMat('#8cc4ff', '✥') : this.dotMat(P.bad.some((b) => b.k === k) ? '#ff4d4d' : k && k === d.sel ? '#35e0ff' : '#fff'));
      s.scale.setScalar((this.touch ? 0.04 : 0.026) * (k > n ? 1.25 : 1)); s.position.set(p.x, y + h, p.z); s.renderOrder = 13; g.add(s);
      C.set(0xffffff); add(rope, p.x, y, p.z, p.x, y + h, p.z);
      if (k > n) add(rope, p.x, y + h, p.z, M.x, Terrain.height(M.x, M.z) + h, M.z); else tag(p, k, 'k');
    });
    for (const [O, Mat, q, opt] of [[THREE.Mesh, THREE.MeshBasicMaterial, band, { opacity: 0.5, side: THREE.DoubleSide }], [THREE.LineSegments, THREE.LineBasicMaterial, rope, {}]]) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(q.col, 3));
      const o = new O(geo, new Mat({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, ...opt })); o.renderOrder = 12; g.add(o);
    }
    this.scene.add(g);
  },
  // What of the draft is under the pointer: a point (k), the handle for the whole lift (all) or, on a Poma, its line (the stretch
  // above point leg). x, z: the ground there, and dx, dy: how far from it the pointer took hold, on the screen.
  grabLine() {
    const d = this.draft, r = this.touch ? 32 : 16, k = this.pickPoint(d.dots, r), i = k < 0 && d.l.T.bends ? this.pickPoint(d.along, r) : -1, p = k >= 0 ? d.dots[k] : d.along[i];
    if (!p) return null;
    const s = this.onScreen(p, 0);
    return { ...(k < 0 ? { leg: p.leg } : k === d.pts.length ? { all: true } : { k }), x: p.x, z: p.z, dx: this.mouse.x - s.x, dy: this.mouse.y - s.y };
  },
  dragLine() {
    const st = this.stroke, d = this.draft, g = st.grab, h = this.pickTerrain({ x: this.mouse.x - g.dx, y: this.mouse.y - g.dy });
    if (!h) return;
    if (!st.on) { st.on = true; d.undo.push(st.pts); }
    d.pts = st.pts.map((p) => (g.all ? { x: p.x + h.x - g.x, z: p.z + h.z - g.z, node: p.node } : { ...p }));
    if (g.leg != null) d.pts.splice(g.leg + 1, 0, { x: h.x, z: h.z });
    else if (!g.all) d.pts[g.k] = this.putPoint(g.k, h);
    const k = g.leg != null ? g.leg + 1 : g.k; d.sel = this.isBend(k) ? k : 0;
    this.queueLine();
  },
  // point k of the draft at h; an end joins a lodge, a station or a piste it is put on
  putPoint(k, h) {
    const d = this.draft, node = d.pts[k].node, at = { x: h.x, z: h.z, node }, secs = Net.lineOf(d.l);
    if (k && k < d.pts.length - 1) return at;
    const R = this.snapR(h), near = Net.nearestNode(h.x, h.z, R), run = !near && Net.nearestRunPoint(h.x, h.z, R, null, true);
    if (near === node) return Net.ownSpot(node, secs) ? at : { x: node.x, z: node.z, node };           // (back where it was)
    if (near && !near.lifts.some((x) => secs.includes(x))) return { x: near.x, z: near.z, node, to: { x: near.x, z: near.z, node: near } };
    return run ? { x: run.x, z: run.z, node, to: { x: run.x, z: run.z, junction: run } } : at;
  },
  dropBend(k) {
    const d = this.draft;
    if (!this.isBend(k)) return;
    d.undo.push(d.pts); d.pts = d.pts.filter((_, i) => i !== k); d.sel = 0;
    this.drawLine(); this.updateHover();
  },
  undoLine() {
    const d = this.draft;
    if (!d.undo.length) return this.leaveLine();
    d.pts = d.undo.pop(); d.sel = 0;
    this.drawLine(); this.updateHover();
  },
  leaveLine() { const { l } = this.draft; this.setTool('select'); this.openLiftPanel(l); },
  finishLine() {
    const { l, pts, plan } = this.draft;
    if (!plan.changed) return;
    const r = Net.changeLine(l, pts);
    if (!r.ok) return UI.toast(r.msg);
    UI.toast(`${l.planned ? '📐 Changed the plan for' : 'Moved'} ${r.lift.name}${r.cost ? ` for ${money(r.cost)}` : ''}.` + (r.reset ? ' Hand-placed pylons that no longer fitted were replaced by automatic ones.' : '') + (r.lost ? ' There was no room left for its middle drop-off.' : '') +
      (r.shut ? r.lift.T.kind === 'surface' ? ' It opens again once its track is graded: press “Grade the track”.' : ' It stays closed until it passes the safety inspection.' : ''));
    Save.write(); this.refreshPlans(); this.setTool('select'); this.openLiftPanel(r.lift); $('#lift-panel').scrollTop = 0;
  },
  lineHint() {
    const d = this.draft, P = d.plan, T = d.l.T, places = (list) => [...new Set(list.map((b) => b.msg))].slice(0, 3).join(' · ');
    if (!P.changed) return `<b>Drag a white point</b> to move it${T.bends ? ', or the line itself to pull a new bend out of it' : ''}. <b>✥</b> moves the whole lift.${T.bends && P.turns.length ? ' <b>Click a curve pylon</b> to take only that one out.' : ''} Nothing changes before you press “Move it”.`;
    return `${fmt(P.len)} m · climbs ${fmt(P.vert)} m${T.maxGrade ? ` · up to ${Math.round(Math.max(0, ...P.legs.map((q) => q.grade)) * 100)}% steep` : ''}${P.trees ? ` · ${fmt(P.trees)} trees to fell` : ''}` +
      (P.bad.length ? ` · <span class="neg">${places(P.bad)}</span>` : '') + (!P.bad.length && P.warn.length ? ` · <span class="warn">⚠ ${places(P.warn)}</span>` : '') +
      (!P.bad.length && P.rough ? ` · <span class="warn">⚠ ${fmt(P.rough)} m of the riders' track needs grading then</span>` : '');
  },

  // ---------- footpaths ----------
  // join node n (called `from`) to a lodge, a station, a restaurant or a piste; back() opens the panel it came from
  startPath(n, from, back) {
    this.joining = { n, from, back, plan: null };
    this.setTool('path');
    this.flyTo({ x: n.x, y: n.y, z: n.z }, 420);
  },
  clearPath() {
    if (this.pathVis) { this.scene.remove(this.pathVis); this.pathVis.geometry.dispose(); this.pathVis.material.dispose(); this.pathVis = null; }
  },
  // snap to a lodge / station (not this one) or a point on a piste
  hoverFootpath(hit) {
    const m = this.joining, n = m.n;
    let t = null;
    this.clearPath();
    if (hit) {
      const R = this.snapR(hit), o = Net.nodeAt(hit.x, hit.z, R, n), j = !o && Net.nearestRunPoint(hit.x, hit.z, R, null, true);
      if (o) t = { x: o.x, z: o.z, y: o.y, node: o };
      if (j) t = { x: j.x, z: j.z, y: j.y, junction: j };
    }
    m.plan = hit ? Net.footpathPlanAt(n, t) : null;
    if (!t) return;
    const col = m.plan.ok ? 0x3dff9a : 0xff4d4d, y = (x, z) => Terrain.height(x, z) + 3;
    const pts = [], k = Math.max(2, Math.ceil(Math.hypot(t.x - n.x, t.z - n.z) / 6));
    for (let i = 0; i <= k; i++) { const x = n.x + ((t.x - n.x) * i) / k, z = n.z + ((t.z - n.z) * i) / k; pts.push(new THREE.Vector3(x, y(x, z), z)); }
    const line = this.pathVis = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: col, dashSize: 5, gapSize: 3, depthTest: false }));
    line.computeLineDistances(); line.renderOrder = 12; this.scene.add(line);
    const ring = t.node ? this.snapRing : this.joinRing;   // updateHover hides it again every frame
    ring.position.set(t.x, t.y + 3, t.z); ring.visible = true;
  },

  // ---------- pylon editor ----------
  minPylon(T) { return Math.max(4, Math.round(T.towerH * 0.5)); },

  openPylons(l) {
    if (!l.T.pylons.length) return UI.toast(`${l.name} has no pylons.`);
    const T = l.T, start = (l.customTowers || Lifts.autoTowers(T, l.a, Lifts.level(l, 'a'), l.b, Lifts.level(l, 'b'), Lifts.wings(l))).map((t) => ({ ...t }));
    for (const t of Lifts.wedged(l.wedges, start)) t.wedge = true;
    this.edit = {
      l, origCustom: l.customTowers ? l.customTowers.map((t) => ({ ...t })) : null, origWedges: l.wedges,
      origValue: Lifts.towersValue(T, start, Lifts.pylonType(l)), towers: start, sel: null, hover: null, ghost: null, profScale: null,
      wasOpen: l.opt.open || !!l.awaitInspection, origRet: Net.head(l).opt.ret || [],
    };
    this.closeLiftPanel();
    this.profScale = null;
    this.setTool('pylons');
    this.applyPylons();
    const hl = flatDist(l.a, l.b), mid = { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, z: (l.a.z + l.b.z) / 2 }, { ux, uz, px, pz } = l.dir;
    const side = Math.sign((this.camera.position.x - mid.x) * px + (this.camera.position.z - mid.z) * pz) || 1, dist = Math.max(150, this.fitDist(hl * 1.25, l.b.y - l.a.y + T.towerH * 2 * Lifts.hScale(T) + 30 * Lifts.scale(T)));
    const at = (k) => ({ x: mid.x + ux * hl * k, y: mid.y + (l.b.y - l.a.y) * k + T.towerH * Lifts.hScale(T), z: mid.z + uz * hl * k });
    this.flyTo(mid, dist, this.clearWay([at(-0.4), at(0), at(0.4)], dist, [[px * side, 0.45, pz * side], [-px * side, 0.45, -pz * side], [px * side, 0.9, pz * side], [-px * side, 0.9, -pz * side]]));
  },

  applyPylons() {
    const e = this.edit;
    Net.setTowers(e.l, e.towers);
    this.drawPylonOverlay();
    this.refreshPylonPanel();
    this.updatePreview();
  },

  // where on a split lift's empty rope the pointer is (metres along it from the bottom), if it is on that one rather than the riders'
  onDownRope(l) {
    if (!Lifts.isSplit(l) || !this.ray || !this.mouse) return null;
    const secs = Net.whole(l), V = (p) => new THREE.Vector3(p.x, p.y, p.z), on = new THREE.Vector3();
    const near = (pts) => { let best = null; for (let i = 1; i < pts.length; i++) { const d = this.ray.distanceSqToSegment(V(pts[i - 1]), V(pts[i]), null, on); if (!best || d < best.d) best = { d, p: on.clone() }; } return best; };
    const down = secs.flatMap((x) => x.retLine || []), dn = near(down), up = near(secs.flatMap((x) => x.ropeUp.pts));
    if (!dn || dn.d >= up.d || Math.sqrt(dn.d) > Math.max(4, this.camera.position.distanceTo(dn.p) * 0.02)) return null;
    const A = down[0], B = down[down.length - 1], L = Math.hypot(B.x - A.x, B.z - A.z), s = ((dn.p.x - A.x) * (B.x - A.x) + (dn.p.z - A.z) * (B.z - A.z)) / L;
    return s > 15 && s < L - 15 ? s : null;              // (not at the portals)
  },

  toggleReturnPylon(s) {
    const e = this.edit, price = Lifts.towerPrice(e.l.T, e.l.T.towerH, 'tbarSlimMast'), had = (Net.head(e.l).opt.ret || []).some((v) => Math.abs(v - s) < 12), money0 = Game.money;
    if (!had && !e.l.planned && price > Game.money) return UI.toast(`Not enough money for a return pylon (${money(price)}).`);
    Net.toggleDownPylon(e.l, s); e.ret = null;
    this.drawPylonOverlay(); this.refreshPylonPanel();
    const d = money0 - Game.money;
    UI.toast(`Return pylon ${had ? 'taken away' : 'placed'}${d ? ` (${money(Math.abs(d))} ${d > 0 ? 'paid' : 'back'})` : ''}.`);
  },

  hoverPylons(hit) {
    const e = this.edit, l = e.l, d = l.dir, hl = Math.hypot(l.b.x - l.a.x, l.b.z - l.a.z);
    let hov = null, ghost = null;
    this.editS = null;
    e.ret = this.onDownRope(l);
    // pointing at the rope or a pylon itself counts too: seen from the side, the ground behind it is far off the line
    if (this.mouse && this.ray) {
      const o = this.ray.origin, v = this.ray.direction, t = ((l.a.x - o.x) * d.px + (l.a.z - o.z) * d.pz) / (v.x * d.px + v.z * d.pz), q = { x: o.x + v.x * t, z: o.z + v.z * t };
      const at = (q.x - l.a.x) * d.ux + (q.z - l.a.z) * d.uz, y = o.y + v.y * t, pr = l.profileP.prof, k = pr.findIndex((p, i) => i && p.s >= at);
      if (t > 0 && at > 0 && k > 0 && y > Terrain.height(q.x, q.z) - 2 && y < l.profileP.cableY(pr[k - 1], pr[k], at) + 12) hit = q;
    }
    if (hit && e.ret == null) {
      const rx = hit.x - l.a.x, rz = hit.z - l.a.z, s = rx * d.ux + rz * d.uz, perp = Math.abs(rx * d.px + rz * d.pz);
      this.editS = s;
      const [lo, hi] = Lifts.pylonRange(l);
      if (perp < 55 && s > lo && s < hi) {
        let bd = 20;
        e.towers.forEach((t, i) => { const dd = Math.abs(t.s - s); if (dd < bd) { bd = dd; hov = i; } });
        if (hov === null) ghost = s;
      }
    }
    if (this.stroke && this.stroke.pylon != null) return;
    if (hov !== e.hover || (ghost === null) !== (e.ghost === null) || (ghost !== null && Math.abs(ghost - (e.ghost || 0)) > 2)) {
      e.hover = hov; e.ghost = ghost; this.drawPylonOverlay();
    }
  },

  // profile point (head position, height, train) of draft pylon i
  pylonInfo(i) {
    const e = this.edit, P = e.l.profileP, src = e.l.customTowers && e.l.customTowers[i];
    const pi = P.prof.findIndex((q) => q.src === src);
    if (pi < 1) return null;
    const q = P.prof[pi], heads = P.prof.filter((r) => r.src === src).map((r) => ({ s: r.s, y: r.y }));
    const head = heads.length > 1 ? (heads[0].s + heads[1].s) / 2 : q.s;
    return { pi, head, y: q.y, foot: q.foot, heads, t: Lifts.trainFor(P, pi) };
  },

  drawPylonOverlay() {
    if (this.editGroup) {
      this.scene.remove(this.editGroup);
      this.editGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this.editGroup = null;
    }
    const e = this.edit;
    if (!e) { for (const lb of this.pylonLabels || []) lb.remove(); this.pylonLabels = []; return; }
    const l = e.l, T = l.T, P = l.profileP, g = new THREE.Group();
    const { samples } = Lifts.inspect(T, P, l.a);
    const col = { ok: [0.24, 1, 0.6], low: [1, 0.6, 0.1], hit: [1, 0.2, 0.15], high: [1, 0.85, 0.2] };
    const pos = [], cc = [];
    for (let i = 0; i < samples.length - 1; i++) {
      const p = samples[i], q = samples[i + 1], c = col[p.st === 'ok' ? q.st : p.st];
      pos.push(p.x, p.y + 1, p.z, q.x, q.y + 1, q.z); cc.push(...c, ...c);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    const rope = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }));
    rope.renderOrder = 12; g.add(rope);
    const order = e.towers.map((t, i) => i).sort((a, b) => e.towers[a].s - e.towers[b].s);
    for (const i of e.towers.keys()) {
      const t = e.towers[i], inf = this.pylonInfo(i), hs = inf ? inf.head : t.s;
      const x = l.a.x + l.dir.ux * hs, z = l.a.z + l.dir.uz * hs, fx = l.a.x + l.dir.ux * t.s, fz = l.a.z + l.dir.uz * t.s;
      const gy = Terrain.height(fx, fz), topY = inf ? inf.y : gy + t.h * Lifts.hScale(T);
      const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(1.6, Lifts.gauge(T) + 3 * Lifts.scale(T)), 14, 10), new THREE.MeshBasicMaterial({
        color: i === e.sel ? 0x35e0ff : i === e.hover ? 0xffcf5a : 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }));
      m.position.set(x, topY + 2 * Lifts.scale(T), z); m.renderOrder = 13; m.userData.handle = 0.1; g.add(m);   // close up it shrinks, to leave the wheels in view
      // guide line from the foot to the head, so the pylon (and its lean) reads even when tiny on screen
      const hp = (inf ? inf.heads : [{ s: hs, y: topY }]).flatMap((h) => [new THREE.Vector3(fx, gy, fz),
        new THREE.Vector3(l.a.x + l.dir.ux * h.s, h.y, l.a.z + l.dir.uz * h.s)]);
      const vg = new THREE.BufferGeometry().setFromPoints(hp);
      const v = new THREE.LineSegments(vg, new THREE.LineBasicMaterial({ color: i === e.sel ? 0x35e0ff : 0xffffff, depthTest: false }));
      v.renderOrder = 13; g.add(v);
    }
    // labels: P1 · 18 m
    for (const lb of this.pylonLabels || []) lb.remove();
    this.pylonLabels = order.map((i, rank) => {
      const t = e.towers[i], inf = this.pylonInfo(i), hs = inf ? inf.head : t.s;
      const x = l.a.x + l.dir.ux * hs, z = l.a.z + l.dir.uz * hs;
      const extra = (t.lean ? ` ↗${Math.round(t.lean)}°` : '') + (inf && inf.t && inf.t.linked ? ' 🔗' : '');
      return Labels.add(`P${rank + 1} · ${Math.round(t.h * Lifts.hScale(T))} m${extra}`, 'pylon' + (i === e.sel ? ' sel' : ''), { x, y: (inf ? inf.y : Terrain.height(x, z) + t.h * Lifts.hScale(T)) + 14 * Lifts.scale(T), z });
    });
    if (e.ghost != null) {
      const x = l.a.x + l.dir.ux * e.ghost, z = l.a.z + l.dir.uz * e.ghost, gy = Terrain.height(x, z);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6 * Lifts.scale(T), 2.4 * Lifts.scale(T), T.towerH * Lifts.hScale(T), 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthTest: false }));
      m.position.set(x, gy + T.towerH * Lifts.hScale(T) / 2, z); m.renderOrder = 13; m.userData.handle = 1; g.add(m);
    }
    this.editGroup = g; this.scene.add(g);
    this.pylonOrder = order;
    this.drawProfile();
  },

  refreshPylonPanel() {
    const e = this.edit, l = e.l, T = l.T;
    $('#pp-title').textContent = `${l.name} · ${T.name} pylons${l.planned ? ' (plan)' : ''}`;
    const secs = Net.whole(l), k = secs.indexOf(l);       // a bent line: one stretch between curve pylons at a time
    $('#pp-ret-note').hidden = !Lifts.isSplit(l);
    $('#pp-part').hidden = secs.length < 2;
    if (secs.length > 1) {
      $('#pp-part-of').textContent = `Stretch ${k + 1} of ${secs.length} · ${k === 0 ? 'bottom station' : 'curve pylon'} → ${k === secs.length - 1 ? 'top station' : 'curve pylon'}`;
      $('#pp-part-prev').disabled = k === 0; $('#pp-part-next').disabled = k === secs.length - 1;
    }
    $('#pp-count').textContent = e.towers.length;
    const diff = l.planned ? 0 : Lifts.towersValue(T, e.towers, Lifts.pylonType(l)) - e.origValue;
    $('#pp-cost').innerHTML = Math.abs(diff) < 1 ? '—' : diff > 0 ? `<span class="neg">${money(-diff)}</span>` : `<span class="pos">refund ${money(-diff / 2)}</span>`;
    $('#pp-issues').innerHTML = l.issues.length
      ? l.issues.map((i) => `<p class="danger">⚠ ${i}</p>`).join('') + '<p class="dim small">The lift stays closed until it passes inspection.</p>'
      : '<p class="ok">✓ Passes the safety inspection</p>';
    const sel = e.sel != null ? e.towers[e.sel] : null;
    $('#pp-sel').hidden = !sel;
    if (!sel) $('#pp-count-of').textContent = e.towers.length ? `${e.towers.length} pylons · ▶ to start` : 'no pylons yet';
    if (sel) {
      const rank = this.pylonOrder ? this.pylonOrder.indexOf(e.sel) + 1 : e.sel + 1;
      $('#pp-sel-name').textContent = `Pylon ${rank} · ${Math.round(sel.s)} m along the line`;
      $('#pp-count-of').textContent = `${rank} of ${e.towers.length}`;
      const style = Lifts.pylonType(l, sel), maxH = Lifts.maxPylonH(T, style);
      if (sel.h > maxH) sel.h = maxH;
      const r = $('#pp-h'); r.min = this.minPylon(T); r.max = maxH; r.value = sel.h;
      $('#pp-h-v').textContent = `${Math.round(sel.h * Lifts.hScale(T))} m · ${money(Lifts.towerPrice(T, sel.h, style))}`;
      $('#pp-type').innerHTML = `<option value="">Lift default (${Lifts.pylonName(T, Lifts.pylonType(l))})</option>` +
        Lifts.pylonsOf(l).map((k) => `<option value="${k}">${Lifts.pylonName(T, k)} · up to ${Math.round(Lifts.maxPylonH(T, k) * Lifts.hScale(T))} m</option>`).join('');
      $('#pp-type').value = sel.type || '';
            const inf = this.pylonInfo(e.sel), tr = inf && inf.t;
      const middle = tr && tr.linked && inf.pi > tr.i && inf.pi < tr.j;
      r.disabled = !!middle;
      $('#pp-h-note').textContent = middle ? 'This pylon sits inside a linked sheave train; its head follows the rope curve.' : '';
      const isY = sel.type === 'y' || sel.type === 'twin', twin = sel.type === 'twin';
      $('#pp-spread-row').hidden = !isY;
      const poma = !!l.profileP.poma; $('#pp-lean-row').hidden = $('#pp-align').hidden = twin || poma;      // a Y leans as a whole, twin legs and a Poma's masts stay upright
      $('#pp-link').parentNode.hidden = $('#pp-link-note').hidden = T.kind === 'surface';                   // (only chairs and cabins have trains that several pylons share)
      $('#pp-spread').min = twin ? 12 : 8; $('#pp-spread').max = twin ? 40 : 30;
      $('#pp-spread').value = sel.spread || (twin ? 22 : 16);
      $('#pp-spread-v').textContent = `${Math.round(sel.spread || (twin ? 22 : 16))} m between the ${twin ? 'legs' : 'heads'}`;
      $('#pp-lean').value = sel.lean || 0;
      $('#pp-lean-v').textContent = `${(sel.lean || 0).toFixed(0)}°${sel.lean ? (sel.lean > 0 ? ' uphill' : ' downhill') : ' (upright)'}`;
      $('#pp-link').checked = !!sel.link;
      $('#pp-link-note').textContent = tr && tr.linked
        ? `Linked train P${tr.i}–P${tr.j}: ${tr.n} wheels share a ${tr.deg.toFixed(1)}° bend.`
        : 'Link this pylon\'s sheaves to the next pylon (up to 4 pylons, at most 45 m apart) to spread a big bend over more wheels.';
      const kPa = !Avalanche.survey(5) ? 0 : Avalanche.press(l.a.x + l.dir.ux * sel.s, l.a.z + l.dir.uz * sel.s); $('#pp-wedge').checked = !!sel.wedge; $('#pp-wedge-l').textContent = `🔺 Avalanche wedge · ${money(Lifts.wedgePrice(T))}`;
      $('#pp-wedge-note').innerHTML = kPa > 50 ? `<span class="${sel.wedge ? '' : 'neg'}">The worst avalanche hits it with ${Math.round(kPa)} kPa${sel.wedge ? `, the wedge leaves ${Math.round(kPa * SPLIT)}` : ''}. Harm starts at 50.</span>` : 'No avalanche can harm this pylon.';
      const w = $('#pp-wheels'), count = !tr ? '?' : tr.mode === 'both' && !T.saddles ? `${tr.n} under + ${tr.n} over` : tr.n;
      w.max = poma ? POMA_WHEEL.most : 16; w.step = poma ? 1 : 2; w.value = sel.wheels || 0;
      $('#pp-wheels-v').textContent = sel.wheels ? `${count} wheel${count === 1 ? '' : 's'}` : `auto (${count})`;
      // 3S: saddles under the track ropes always; the choice is whether the haul rope is held down too
      const modes = this.edit.l.T.saddles ? SADDLE_MODES : SHEAVE_MODES;
      if ($('#pp-mode').dataset.set !== (this.edit.l.T.saddles ? '3s' : 'std')) {
        $('#pp-mode').innerHTML = Object.entries(modes).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        $('#pp-mode').dataset.set = this.edit.l.T.saddles ? '3s' : 'std';
      }
      $('#pp-mode').value = modes[sel.mode] ? sel.mode : 'auto';
      if (tr) {
        const over = tr.perWheel > MAX_BEND && !poma;
        $('#pp-bend').innerHTML = `Rope bends <b>${tr.deg.toFixed(1)}°</b> here, ${tr.press ? 'pressing down' : 'lifting up'} · <b class="${over ? 'neg' : ''}">${tr.perWheel.toFixed(1)}° per wheel</b>${poma ? '' : ` (max ${MAX_BEND}°)`} · ${this.edit.l.T.saddles ? SADDLE_MODES[tr.mode].toLowerCase() : SHEAVE_MODES[tr.mode].toLowerCase() + ' wheels'}` + this.forceNote(l, tr);
      }
    }
  },

  // what the rope does to the selected pylon, as in a line calculation: loaded, and empty at its highest tension
  forceNote(l, tr) {
    const { full, bare } = Lifts.trainForce(l.T, l.profileP, tr), t = (v) => `${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)} t`;
    if (full > 0 && bare > 0) return `<br>⬇ The rope <b>pushes down</b> with about ${t(full)} when loaded, ${t(bare)} when empty.`;
    if (full < 0) return `<br>⬆ The rope <b>pulls up</b> with about ${t(bare)} when empty, ${t(full)} when loaded.`;
    return `<br><span class="warn">⚠ The rope pushes down (${t(full)}) when loaded but pulls up (${t(bare)}) when empty, so it could lift off the wheels. Move this pylon or change its height.</span>`;
  },

  // Side view of the lift line: ground, rope (coloured by inspection), pylons. Vertical scale is
  // stretched to fit, so every pylon is visible and can be dragged in both directions.
  profileView() {
    const cv = $('#profile'), dpr = devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const e = this.edit, l = e.l, P = l.profileP, hl = P.hl;
    if (!this.profScale || this.profDrag == null) {
      let lo = Infinity, hi = -Infinity;
      for (let s = 0; s <= hl; s += 5) { const g = P.ground(s); lo = Math.min(lo, g); hi = Math.max(hi, g); }
      for (const p of P.prof) hi = Math.max(hi, p.y);
      hi = Math.max(hi, lo + 30);
      const pad = (hi - lo) * 0.12 + 8;
      this.profScale = { lo: lo - pad * 0.4, hi: hi + pad };
    }
    const { lo, hi } = this.profScale, ml = 46, mr = 14, mt = 12, mb = 22;
    return {
      cv, dpr, W, H, hl, P, l,
      sx: (s) => ml + (s / hl) * (W - ml - mr), xs: (x) => ((x - ml) / (W - ml - mr)) * hl,
      sy: (y) => mt + (1 - (y - lo) / (hi - lo)) * (H - mt - mb), ys: (py) => lo + (1 - (py - mt) / (H - mt - mb)) * (hi - lo),
      ml, mr, mt, mb, lo, hi,
    };
  },

  drawProfile() {
    const e = this.edit;
    if (!e || $('#profile-dock').hidden) return;
    const v = this.profileView(), { cv, dpr, W, H, hl, P, l, sx, sy } = v, T = l.T;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#eef3f8'; ctx.fillRect(0, 0, W, H);
    // elevation grid
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#6b7785'; ctx.strokeStyle = '#d7e0ea'; ctx.lineWidth = 1;
    const step = [10, 20, 50, 100, 200, 500].find((s) => (v.hi - v.lo) / s < 7) || 1000;
    for (let y = Math.ceil(v.lo / step) * step; y < v.hi; y += step) {
      ctx.beginPath(); ctx.moveTo(v.ml, sy(y)); ctx.lineTo(W - v.mr, sy(y)); ctx.stroke();
      ctx.fillText(`${Math.round(Terrain.elev(y))}`, 4, sy(y) + 4);
    }
    ctx.fillText('0 m', v.ml, H - 6);
    ctx.fillText(`${fmt(hl)} m`, W - v.mr - 46, H - 6);
    // ground
    ctx.beginPath(); ctx.moveTo(sx(0), H - v.mb);
    for (let s = 0; s <= hl; s += Math.max(2, hl / 400)) ctx.lineTo(sx(s), sy(P.ground(s)));
    ctx.lineTo(sx(hl), sy(P.ground(hl))); ctx.lineTo(sx(hl), H - v.mb); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#8a9aab'; ctx.lineWidth = 1.5; ctx.stroke();
    // carrier clearance line (bottom of the chairs/cabins)
    const insp = Lifts.inspect(T, P, l.a), hang = T.kind === 'surface' ? 0 : Lifts.hangOf(T);
    if (hang) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = '#9aa7b5'; ctx.lineWidth = 1; ctx.beginPath();
      insp.samples.forEach((p, i) => { const X = sx(p.s), Y = sy(p.y - hang); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // rope, coloured by inspection status
    const col = { ok: '#1fbf6a', low: '#ff9a1a', hit: '#ff3b2f', high: '#e6b800' };
    ctx.lineWidth = 3;
    for (let i = 0; i < insp.samples.length - 1; i++) {
      const p = insp.samples[i], q = insp.samples[i + 1];
      ctx.strokeStyle = col[p.st === 'ok' ? q.st : p.st];
      ctx.beginPath(); ctx.moveTo(sx(p.s), sy(p.y)); ctx.lineTo(sx(q.s), sy(q.y)); ctx.stroke();
    }
    // stations
    ctx.fillStyle = '#4a5562';
    for (const s of [0, hl]) { const g = P.ground(s); ctx.fillRect(sx(s) - 6, sy(g + T.towerH * Lifts.hScale(T)), 12, sy(g) - sy(g + T.towerH * Lifts.hScale(T))); }
    // pylons
    const order = this.pylonOrder || e.towers.map((_, i) => i);
    e.towers.forEach((t, i) => {
      const inf = this.pylonInfo(i), headS = inf ? inf.head : t.s, g = P.ground(t.s), X = sx(t.s), sel = i === e.sel, hov = i === e.hover;
      const topY = inf ? inf.y : g + t.h * Lifts.hScale(T), XH = sx(headS);
      ctx.strokeStyle = sel ? '#0aa8d6' : hov ? '#e0a400' : '#2b3440'; ctx.lineWidth = sel || hov ? 4 : 3;
      const style = Lifts.pylonType(l, t), w = Math.max(3, (sy(g) - sy(g + t.h * Lifts.hScale(T))) * 0.12);
      ctx.beginPath();
      if (style === 'lattice') { ctx.moveTo(X - w, sy(g)); ctx.lineTo(XH, sy(topY)); ctx.lineTo(X + w, sy(g)); }
      else if (style === 'portal' || style === 'latticePortal') { ctx.moveTo(X - 4, sy(g)); ctx.lineTo(XH - 3, sy(topY)); ctx.lineTo(XH + 3, sy(topY)); ctx.lineTo(X + 4, sy(g)); }
      else if (style === 'twin' && inf && inf.heads.length > 1) {
        for (const h of inf.heads) { ctx.moveTo(sx(h.s), sy(P.ground(h.s))); ctx.lineTo(sx(h.s), sy(h.y)); }
        ctx.moveTo(sx(inf.heads[0].s) - 6, sy(inf.heads[0].y)); ctx.lineTo(sx(inf.heads[1].s) + 6, sy(inf.heads[1].y));
      }
      else if (style === 'y' && inf && inf.heads.length > 1) {
        const [A, B] = inf.heads, mz = (A.s + B.s) / 2 - t.s, my = (A.y + B.y) / 2 - g, k = Lifts.yFork(Math.hypot(mz, my), Math.hypot(B.s - A.s, B.y - A.y)), FX = sx(t.s + mz * k), FY = sy(g + my * k);
        ctx.moveTo(X, sy(g)); ctx.lineTo(FX, FY);
        for (const h of inf.heads) { ctx.moveTo(FX, FY); ctx.lineTo(sx(h.s), sy(h.y)); }
      }
      else { ctx.moveTo(X, sy(g)); ctx.lineTo(XH, sy(topY)); }
      ctx.stroke();
      ctx.fillStyle = sel ? '#35e0ff' : hov ? '#ffcf5a' : '#ffffff';
      ctx.beginPath(); ctx.arc(XH, sy(topY), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const tr = inf && inf.t;
      if (tr && inf.pi === tr.i) {                     // draw each train once (linked trains span several pylons)
        const lifts = !tr.press && tr.deg > 0.3 && (tr.mode === 'support' || (this.edit && this.edit.l.T.saddles));   // 3S track ropes can't be held down
        const over = tr.perWheel > MAX_BEND && !P.poma, bad = over || lifts || (tr.mode === 'hold' && tr.press && tr.deg > 0.3);
        const top = sy(topY), wr = Math.min(4, Math.max(2, (sx(tr.sp) - sx(0)) * 0.45));
        if (tr.linked) {
          ctx.strokeStyle = '#0aa8d6'; ctx.lineWidth = 2; ctx.beginPath();
          for (const q of Lifts._sets(tr)) for (const w of [q.a, q.b]) ctx[w === q.a ? 'moveTo' : 'lineTo'](sx(tr.wheelS[w]), sy(tr.yAt(tr.wheelS[w])) + wr * 2.6); ctx.stroke();
        }
        for (const set of tr.mode === 'both' ? ['support', 'hold'] : [tr.mode]) {
          for (const ws of tr.wheelS) {
            const X2 = sx(ws), Y2 = sy(tr.yAt(ws)) + (set === 'hold' ? -wr - 1 : wr + 1);
            ctx.beginPath(); ctx.arc(X2, Y2, wr, 0, Math.PI * 2);
            ctx.fillStyle = bad ? '#ff3b2f' : '#3a3f46'; ctx.fill();
          }
        }
        if (bad) { ctx.fillStyle = '#ff3b2f'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('!', X + 8, top + 4); }
      }
      if (sel || hov || e.towers.length <= 14) {
        ctx.fillStyle = '#1b2430'; ctx.font = (sel ? 'bold ' : '') + '11px system-ui, sans-serif';
        ctx.fillText(`P${order.indexOf(i) + 1} ${Math.round(t.h * Lifts.hScale(T))} m${t.lean ? ` ${Math.round(t.lean)}°` : ''}`, XH - 18, sy(topY) - 10);
      }
    });
    // ghost pylon under the mouse
    if (this.profGhost) {
      const { s, h } = this.profGhost, g = P.ground(s);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#2b3440'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx(s), sy(g)); ctx.lineTo(sx(s), sy(g + h)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#1b2430'; ctx.fillText(`+ ${Math.round(h * Lifts.hScale(T))} m · ${money(Lifts.towerPrice(T, h, Lifts.pylonType(l)))}`, sx(s) + 6, sy(g + h * Lifts.hScale(T)) - 4);
    }
  },

  bindProfile() {
    const cv = $('#profile');
    const at = (ev) => {
      const r = cv.getBoundingClientRect(), v = this.profileView(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const s = v.xs(x), T = this.edit.l.T, g = v.P.ground(clamp(s, 0, v.hl));
      return { v, x, y, s, h: clamp((v.ys(y) - g) / Lifts.hScale(T), this.minPylon(T), Lifts.maxPylonH(T, Lifts.pylonType(this.edit.l))) };
    };
    const near = (p) => {
      let best = null, bd = 9;
      this.edit.towers.forEach((t, i) => { const d = Math.abs(p.v.sx(t.s) - p.x); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    cv.addEventListener('pointermove', (ev) => {
      const e = this.edit; if (!e) return;
      const p = at(ev);
      if (this.profDrag != null) {
        const t = e.towers[this.profDrag];
        t.s = clamp(p.s, ...Lifts.pylonRange(this.edit.l)); t.h = Math.round(p.h);
        if (!this.profRaf) this.profRaf = requestAnimationFrame(() => { this.profRaf = 0; this.applyPylons(); });
        return;
      }
      const hov = near(p);
      e.hover = hov;
      const [lo, hi] = Lifts.pylonRange(this.edit.l);
      this.profGhost = hov == null && p.s > lo && p.s < hi ? { s: p.s, h: Math.round(p.h) } : null;
      this.drawPylonOverlay();
    });
    cv.addEventListener('pointerleave', () => { if (this.edit && this.profDrag == null) { this.profGhost = null; this.edit.hover = null; this.drawPylonOverlay(); } });
    cv.addEventListener('pointerdown', (ev) => {
      const e = this.edit; if (!e) return;
      const p = at(ev);
      if (ev.button === 2) { const i = near(p); if (i != null) { e.sel = i; this.removePylon(); } return; }
      let i = near(p);
      const [lo, hi] = Lifts.pylonRange(e.l);
      if (i == null && p.s > lo && p.s < hi) { e.towers.push({ s: p.s, h: Math.round(p.h) }); i = e.towers.length - 1; }
      if (i == null) return;
      const changed = e.sel !== i;
      e.sel = i; this.profDrag = i; this.profGhost = null;
      if (changed) this.focusPylon(i);
      cv.setPointerCapture(ev.pointerId);
      this.applyPylons();
    });
    cv.addEventListener('pointerup', () => { if (this.profDrag != null) { const i = this.profDrag; this.profDrag = null; this.profScale = null; this.applyPylons(); this.focusPylon(i); } });
    cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
    addEventListener('resize', () => this.drawProfile());
  },

  // select pylon i (draft index), refresh, and fly the camera to it
  selectPylon(i, focus = true) {
    const e = this.edit;
    if (!e || i == null || !e.towers[i]) return;
    e.sel = i;
    this.applyPylons();
    if (focus) this.focusPylon(i);
  },

  // side view of one pylon, framed to its height, from where the camera is if nothing stands in the way there
  focusPylon(i) {
    const e = this.edit;
    if (!e || !this.pylonFocus) return;
    const l = e.l, t = e.towers[i], inf = this.pylonInfo(i), { ux, uz, px, pz } = l.dir, c = this.camera.position;
    const hs = inf ? inf.head : t.s, x = l.a.x + ux * hs, z = l.a.z + uz * hs;
    const g = Terrain.height(l.a.x + ux * t.s, l.a.z + uz * t.s), top = inf ? inf.y : g + t.h * Lifts.hScale(l.T), tall = top - g;
    const span = Math.abs(hs - t.s) * 2 + (inf && inf.heads.length > 1 ? Math.abs(inf.heads[1].s - inf.heads[0].s) : 0);
    const u = Lifts.scale(l.T), p = { x, y: g + tall * 0.55, z }, dist = Math.max(50 * u, this.fitDist(span + (l.T.gauge * 2 + 16) * u, tall * 1.3 + 8 * u));
    const side = Math.sign((c.x - x) * px + (c.z - z) * pz) || 1, end = Math.sign((c.x - x) * ux + (c.z - z) * uz) || 1;
    const ways = [0.32, 0.75].flatMap((up) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([s, a]) => [px * side * s + ux * end * a * 0.35, up, pz * side * s + uz * end * a * 0.35]));
    this.flyTo(p, dist, this.clearWay([p, { x, y: top, z }], dist, ways));
  },

  // previous / next pylon along the line
  stepPylon(dir) {
    const e = this.edit;
    if (!e || !e.towers.length) return;
    const order = e.towers.map((_, i) => i).sort((a, b) => e.towers[a].s - e.towers[b].s);
    const k = e.sel == null ? (dir > 0 ? -1 : order.length) : order.indexOf(e.sel);
    const next = order[clamp(k + dir, 0, order.length - 1)];
    if (next !== e.sel) this.selectPylon(next);
  },

  removePylon() {
    const e = this.edit;
    if (e.sel == null) return;
    e.towers.splice(e.sel, 1); e.sel = null; e.hover = null;
    this.applyPylons();
  },

  finishPylons(next = null) {
    const e = this.edit, l = e.l, T = l.T;
    const diff = l.planned ? 0 : Lifts.towersValue(T, e.towers, Lifts.pylonType(l)) - e.origValue;
    if (diff > 0 && diff > Game.money) return UI.toast(`Not enough money for these pylons (${money(diff)}).`);
    if (diff > 0) Game.spend(diff); else Game.money -= diff / 2;
    this.edit = null; Net.version++;
    this.drawPylonOverlay();
    if (l.planned) UI.toast(`📐 ${l.name} plan updated${l.issues.length ? `. It would fail inspection: ${l.issues[0]}` : '. It would pass inspection'}.`);
    else if (l.issues.length) UI.toast(`${l.name} failed the safety inspection and stays closed: ${l.issues[0]}.`);
    else {
      if (e.wasOpen) Net.setLiftOpen(l, true);
      l.awaitInspection = false;
      UI.toast(`${l.name} passed the safety inspection${e.wasOpen ? ' and is open' : ''}.`);
    }
    Save.write();
    if (next) return this.openPylons(next);         // on to the next part of a bent line
    this.setTool('select');
    this.openLiftPanel(l);
  },

  cancelPylons() {
    const e = this.edit;
    if (!e) return;
    this.edit = null;
    const l = e.l;
    l.customTowers = e.origCustom; l.wedges = e.origWedges;
    const head = Net.head(l);
    Net.group.remove(l.vis); Lifts.dispose(l.vis); Lifts.build(l); Net.group.add(l.vis);
    if ((head.opt.ret || []) !== e.origRet) { head.opt.ret = e.origRet; for (const x of Net.whole(head)) Net.rebuildLift(x); }      // (paid back)
    if (e.wasOpen && !l.awaitInspection) Net.setLiftOpen(l, true);
    this.drawPylonOverlay();
    $('#pylon-panel').hidden = true;
    $('#profile-dock').hidden = true;
  },

  bindPylonPanel() {
    const part = (d) => { const e = this.edit; if (!e) return; const secs = Net.whole(e.l), x = secs[secs.indexOf(e.l) + d]; if (x) this.finishPylons(x); };
    $('#pp-part-prev').onclick = () => part(-1);
    $('#pp-part-next').onclick = () => part(1);
    $('#pp-h').oninput = (ev) => { const e = this.edit; if (e && e.sel != null) { e.towers[e.sel].h = +ev.target.value; this.applyPylons(); } };
    $('#pp-h').onchange = () => { const e = this.edit; if (e && e.sel != null) this.focusPylon(e.sel); };
    $('#pp-del').onclick = () => this.removePylon();
    $('#pp-prev').onclick = () => this.stepPylon(-1);
    $('#pp-next').onclick = () => this.stepPylon(1);
    $('#pp-focus').checked = this.pylonFocus;
    $('#pp-focus').onchange = (ev) => { this.pylonFocus = ev.target.checked; if (this.pylonFocus && this.edit && this.edit.sel != null) this.focusPylon(this.edit.sel); };
    $('#pp-spread').oninput = (ev) => { const e = this.edit; if (e && e.sel != null) { e.towers[e.sel].spread = +ev.target.value; this.applyPylons(); } };
    $('#pp-lean').oninput = (ev) => { const e = this.edit; if (e && e.sel != null) { e.towers[e.sel].lean = +ev.target.value || 0; if (!e.towers[e.sel].lean) delete e.towers[e.sel].lean; this.applyPylons(); } };
    $('#pp-align').onclick = () => {
      const e = this.edit; if (!e || e.sel == null) return;
      const inf = this.pylonInfo(e.sel); if (!inf || !inf.t) return;
      e.towers[e.sel].lean = Math.round(Lifts.alignedLean(inf.t));
      this.applyPylons();
    };
    $('#pp-link').onchange = (ev) => { const e = this.edit; if (e && e.sel != null) { if (ev.target.checked) e.towers[e.sel].link = true; else delete e.towers[e.sel].link; this.applyPylons(); } };
    $('#pp-wedge').onchange = (ev) => { const e = this.edit; if (e && e.sel != null) { if (ev.target.checked) e.towers[e.sel].wedge = true; else delete e.towers[e.sel].wedge; this.applyPylons(); } };
    $('#pp-wheels').oninput = (ev) => {
      const e = this.edit; if (!e || e.sel == null) return;
      const n = +ev.target.value; if (n) e.towers[e.sel].wheels = n; else delete e.towers[e.sel].wheels;
      this.applyPylons();
    };
    $('#pp-mode').onchange = (ev) => {
      const e = this.edit; if (!e || e.sel == null) return;
      if (ev.target.value === 'auto') delete e.towers[e.sel].mode; else e.towers[e.sel].mode = ev.target.value;
      this.applyPylons();
    };
    $('#pp-mode').innerHTML = Object.entries(SHEAVE_MODES).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); $('#pp-mode').dataset.set = 'std';
    $('#pp-type').onchange = (ev) => {
      const e = this.edit; if (!e || e.sel == null) return;
      if (ev.target.value) e.towers[e.sel].type = ev.target.value; else delete e.towers[e.sel].type;
      this.applyPylons();
    };
    $('#pp-auto').onclick = () => { const e = this.edit, l = e.l; e.towers = Lifts.autoTowers(l.T, l.a, Lifts.level(l, 'a'), l.b, Lifts.level(l, 'b'), Lifts.wings(l)); e.sel = null; this.applyPylons(); };
    $('#pp-cancel').onclick = () => { this.cancelPylons(); this.setTool('select'); };
    $('#pp-done').onclick = () => this.finishPylons();
    $('#lp-wedge').onclick = () => { const l = this.panelLift; if (l) { this.buyWedges(l, Avalanche.slopes()); this.refreshLiftPanel(); } };
    $('#lp-pylons').onclick = () => { const l = this.panelLift; if (l) this.openPylons(l); };
  },

  buildLiftPicker() {
    const box = $('#lift-types');
    box.innerHTML = `<b class="pk-title">Lift type: ${LIFT_TYPES[this.liftType].name}</b>
      <label class="toggle"><input type="checkbox" id="manual-pylons"${this.manualPylons ? ' checked' : ''}> Place pylons myself</label>`;
    box.querySelector('#manual-pylons').onchange = (ev) => { this.manualPylons = ev.target.checked; this.updateHover(); };
    const drop = document.createElement('button'); drop.id = 'pick-drop'; drop.className = 'pick';
    drop.innerHTML = `<span class="pk-ico">⤴</span><span class="pk-name">+ Middle drop-off</span><span class="pk-meta">${money(Lifts.EXIT.cost)} · on a T-bar or Poma you have</span><span class="pk-desc">Riders can let go halfway up. Then point beside its track.</span>`;
    drop.onclick = () => {
      if (!Net.lifts.some((l) => l.T.kind === 'surface' && !Net.whole(l).some((x) => x.exit))) return UI.toast('This needs a T-bar or Poma that has no middle drop-off yet');
      this.stationAny = true; this.stationLift = this.stationPlan = null; this.setTool('station');
    };
    box.appendChild(drop);
    let lastGroup = null;
    for (const [key, T] of Object.entries(LIFT_TYPES)) {
      const group = T.kind === 'belt' || T.kind === 'surface' ? 'Surface lifts' : T.kind === 'tram' ? 'Cable car' : T.enclosed ? 'Gondolas' : 'Chairlifts';
      if (group !== lastGroup) { const h = document.createElement('div'); h.className = 'pk-group'; h.textContent = group; box.appendChild(h); lastGroup = group; }
      const cap = T.kind === 'tram' ? `about ${fmt(T.capHint)}` : fmt((T.seats / T.interval) * 3600);
      const b = document.createElement('button');
      b.className = 'pick' + (key === this.liftType ? ' active' : '');
      b.innerHTML = `<span class="pk-ico">${T.icon}</span><span class="pk-name">${T.name}</span>
        <span class="pk-meta">${cap}/h · ${T.speed} m/s · ≤ ${fmt(T.maxLen)} m${T.cold === 0 ? ' · enclosed' : ''}</span>
        <span class="pk-meta">${money(T.baseCost)} + €${T.perM}/m${T.towerCost ? ` + ${money(T.towerCost)}/pylon` : ''}${T.group ? ` · ${T.group.join(' or ')} cabins of ${T.seats}` : T.seats > 4 && T.kind !== 'tram' ? ` · ${T.seats} per ${T.enclosed ? 'cabin' : 'chair'}` : ''}</span>
        <span class="pk-desc">${T.desc}</span>`;
      b.onclick = () => { this.liftType = key; this.buildLiftPicker(); $('#hud').classList.add('fold'); this.updateHover(); };
      box.appendChild(b);
    }
  },

  // ---------- a restaurant's panel: what it is, how busy, and its footpaths ----------
  openFoodPanel(n) {
    this.closeLiftPanel();
    this.panelFood = n;
    $('#food-panel').hidden = false;
    this.refreshFoodPanel();
  },
  closeFoodPanel() { this.panelFood = null; $('#food-panel').hidden = true; },
  refreshFoodPanel() {
    const n = this.panelFood;
    if (!n || !n.food || !Net.nodes.includes(n)) return this.closeFoodPanel();
    const T = FOOD_TYPES[n.food.type], seated = Game.skiers.filter((s) => s.state === 'eat' && s.place === n).length;
    const onDeck = Game.skiers.filter((s) => s.state === 'view' && s.trip && s.trip.deck === n).length;
    const fans = Game.skiers.filter((s) => s.fav === n || (s.trip && s.trip.deck === n && s.trip.headline) || (s.trips || []).some((t) => t.spot && t.spot.deck === n)).length;
    $('#fp-name').textContent = n.food.name;
    $('#fp-type').textContent = T.deck ? T.name : `${T.name} · ${T.seats} seats`;
    $('#fp-stats').innerHTML = (n.shut ? `<p class="danger">❄ ${Avalanche.why(n)}.</p>` : '') + `<div class="row"><span>View</span><b>${stars(Game.viewOf(n))}${Game.visibility() < 0.5 ? ' <span class="dim">(hidden today)</span>' : ''}</b></div>` +
      (T.deck ? `<div class="row"><span>On the platform now</span><b>${fmt(onDeck)}</b></div>
      <div class="row"><span>Visits today</span><b>${fmt(n.food.visits || 0)}</b></div>
      <div class="row"><span>Telescopes today</span><b>${money(n.food.today || 0)}</b></div>`
      : `<div class="row"><span>Guests now</span><b>${fmt(seated)} of ${T.seats}</b></div>
      ${Game.scenic(n) ? `<div class="row"><span>Prices for the view</span><b>+${Math.round((Game.priceFactor(n) - 1) * 100)}%</b></div>` : ''}
      <div class="row"><span>Sales today</span><b>${money(n.food.today || 0)}</b></div>`) +
      (fans ? `<div class="row"><span>Guests here today who came for it</span><b>${fmt(fans)}</b></div>` : '') +
      `<div class="row"><span>Running cost</span><b class="neg">${money(-T.op)}/day</b></div>`;
    const items = Net.footpaths(n);
    const html = (items.length ? items.map((c, i) => `<div class="conn-row"><span>${c.label}</span><button data-fconn="del" data-i="${i}" title="Remove this footpath">✕</button></div>`).join('')
      : '<div class="conn-row neg small">no footpath: nobody can get here</div>') +
      `<button class="ghost-btn small" data-fconn="add">🥾 Add a footpath to a piste, lodge, station or restaurant</button>`;
    if ($('#fp-conn').innerHTML !== html) $('#fp-conn').innerHTML = html;
    $('#fp-remove').textContent = `Remove ${T.name.toLowerCase()} (refund ${money(T.cost * 0.5)})`;
  },
  bindFoodPanel() {
    $('#fp-close').onclick = () => this.closeFoodPanel();
    $('#fp-conn').onclick = (ev) => {
      const b = ev.target.closest('[data-fconn]'), n = this.panelFood;
      if (!b || !n) return;
      if (b.dataset.fconn === 'add') {
        return this.startPath(n, n.food.name, () => this.openFoodPanel(n));
      }
      const c = Net.footpaths(n)[+b.dataset.i];
      if (c) { Net.removeFootpath(n, c.m); UI.toast(n.links.length ? 'Footpath removed' : `Footpath removed: nobody can get to ${n.food.name} now`); Save.write(); }
      this.refreshFoodPanel();
    };
    $('#fp-remove').onclick = () => {
      const n = this.panelFood; if (!n) return;
      const name = n.food.name, refund = FOOD_TYPES[n.food.type].cost * 0.5;
      UI.ask(`Remove ${name}?`, `<p>It is demolished and you get back ${money(refund)}, half of what it cost.</p><p class="danger">This can't be undone.</p>`, 'Remove',
        () => { if (!Net.nodes.includes(n)) return; this.closeFoodPanel(); Net.removeFood(n); UI.toast(`Removed ${name}. Refund ${money(refund)}`); Save.write(); this.updateHover(); });
    };
  },

  openLiftPanel(l) {
    this.closeFoodPanel && this.panelFood && this.closeFoodPanel();
    l = Net.head(l);                                  // a bent Poma opens as one lift
    this.panelLift = l;
    const p = $('#lift-panel'), T = l.T;
    $('#lp-name').value = l.name;
    $('#lp-speed').value = Math.round(l.opt.speed * 100);
    $('#lp-density').value = Math.round(l.opt.density * 100);
    $('#lp-density-row').hidden = T.kind === 'tram' || T.kind === 'belt' || Lifts.fixedPlatters(l);
    const shared = Net.sharesSpeed(l);
    $('#lp-shared').hidden = !shared;
    if (shared && T.bends) $('#lp-shared').hidden = true;
    else if (shared) $('#lp-shared').textContent = `The carriers ride through the stations, so all ${Net.lineOf(l).length} sections of this line run at the same speed and with the same carriers.`;
    $('#lp-open').checked = Net.lineInfo(l).open;
    // (a T-bar's tube-frame station has no photo behind it: offered only where a lift already stands on it)
    const st = $('#lp-style'), styles = Object.entries(Lifts.stylesOf(T)).filter(([k]) => T.model !== 'tbar' || k !== 'tatra' || Lifts.stationStyle(l) === k), styled = styles.length > 0;
    $('#lp-style-row').hidden = !styled;
    if (styled) {
      st.innerHTML = styles.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
      st.value = Lifts.stationStyle(l);
    }
    $('#lp-cabins-row').hidden = !T.group;
    if (T.group) {
      const cs = $('#lp-cabins');
      const was = Lifts.cabins(l);
      cs.innerHTML = T.group.map((n) => `<option value="${n}">${n} cabins · ${n * T.seats} people${n > was && !l.planned ? ` · ${money((n - was) * 2 * T.cabinCost)}` : ''}</option>`).join('');
      cs.value = Lifts.cabins(l);
    }
    const ps = $('#lp-pylon');
    ps.innerHTML = Lifts.pylonsOf(l).filter((k) => !PYLONS[k].perPylon).map((k) => `<option value="${k}">${Lifts.pylonName(T, k)}</option>`).join('');
    ps.value = Lifts.pylonType(l);
    $('#lp-pylon-row').hidden = $('#lp-pylon-note').hidden = !T.pylons.length;
    const be = $('#lp-bend');
    $('#lp-bend-row').hidden = $('#lp-bend-note').hidden = !(T.bends && !T.twin && (Net.lineOf(l).length > 1 || T.model === 'tbar'));   // (a straight T-bar too: it decides which ways it may bend)
    const turns = T.bends ? Lifts.sharpest(Net.linePoints(Net.head(l))) : 0;                     // a type that can't turn that far is greyed out
    be.innerHTML = Object.entries(Lifts.bendsOf(T)).map(([k, b]) => `<option value="${k}"${turns > Lifts.maxBend(T, k) + 0.5 ? ' disabled' : ''}>${b.name}${turns > Lifts.maxBend(T, k) + 0.5 ? ` (up to ${Lifts.maxBend(T, k)}°)` : ''}</option>`).join('');
    be.value = Lifts.bendStyle(l);
    $('#lp-colors').innerHTML = (T.kind === 'belt' ? [] : LIFT_COLORS).map((c) => {
      const hex = '#' + c.toString(16).padStart(6, '0');
      return `<button class="swatch${(l.opt.color != null ? l.opt.color : T.color) === c ? ' on' : ''}" data-c="${c}" style="background:${hex}" aria-label="Colour ${hex}"></button>`;
    }).join('');
    $('#lp-focus').onclick = () => { const p = Net.linePoints(Net.head(l)); this.lookAlong(p[0], p[p.length - 1], 0, 120); };      // the whole lift in view
    for (const b of $('#lp-colors').querySelectorAll('.swatch')) b.onclick = () => { Net.recolorLift(l, +b.dataset.c); Save.write(); this.openLiftPanel(l); };
    $('#lp-color-row').hidden = T.kind === 'belt';
    const sel = $('#lp-up');
    sel.innerHTML = Object.entries(LIFT_TYPES).filter(([k]) => k !== l.type)
      .map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('');
    p.hidden = false;
    this.refreshLiftPanel();
  },
  closeLiftPanel() { this.panelLift = null; $('#lift-panel').hidden = true; },
  joinEnd(l, end) { this.startPath(l[end], `${l.name}'s ${end === 'a' ? 'bottom station' : end === 'exit' ? 'middle drop-off' : 'top station'}`, () => this.openLiftPanel(l)); },

  refreshLiftPanel() {
    const l = this.panelLift;
    if (!l || !Net.lifts.includes(l)) return this.closeLiftPanel();
    const T = l.T;
    const line = Net.lineOf(l), sec = line.indexOf(l) + 1, w = Net.lineInfo(l), bent = w.bends > 0;
    $('#lp-type').textContent = `${T.icon} ${T.name}${l.planned ? ' · 📐 planned' : ''}${bent ? ` · ${w.bends} bend${w.bends > 1 ? 's' : ''}` : line.length > 1 ? ` · section ${sec} of ${line.length}` : ''}`;
    $('#lp-move').textContent = T.bends ? (bent ? '⇄ Move, change bends' : '⇄ Move or bend') : '⇄ Move';
    const out = w.secs.find((x) => x.exit), drag = T.kind === 'surface';
    $('#lp-station').hidden = drag ? !!out : !Lifts.canHaveStations(T);
    $('#lp-station').textContent = drag ? '+ Add a middle drop-off' : '+ Add a station halfway';
    $('#lp-unexit').hidden = $('#lp-exit-move').hidden = !out;
    if (out) $('#lp-unexit').textContent = `✕ Remove the drop-off${l.planned ? '' : ` (refund ${money(Lifts.EXIT.cost / 2)})`}`;
    $('#lp-next').hidden = !!Lifts.partnerAbove(w.tail);
    $('#lp-unstation').hidden = !Lifts.partnerAbove(l);
    if (bent) $('#lp-unstation').textContent = `Straighten the line (${w.bends === 1 ? 'take its bend out' : `take all ${w.bends} bends out`})`;
    else if (Lifts.partnerAbove(l)) {
      const bend = Lifts.bendAngle(l, Lifts.partnerAbove(l));
      $('#lp-unstation').textContent = `Remove the ${bend > 3 ? `angle station (${Math.round(bend)}°)` : 'station'} at the top of this section`;
    }
    $('#lp-speed-v').textContent = `${(Lifts.speed(l)).toFixed(1)} m/s`;
    $('#lp-density-l').textContent = T.model === 'poma' ? 'Platters in the fleet' : 'Carriers on the line';
    $('#lp-density-v').textContent = T.model === 'poma' && l.fleet ? `${l.fleet}` : `${Math.round(l.opt.density * 100)}%`;
    $('#lp-stats').innerHTML = `
      <div class="row"><span>Length / climb</span><b>${fmt(w.len)} m / ${fmt(w.vert)} m</b></div>
      <div class="row"><span>Pylons</span><b>${w.towers}${bent ? ` <small>(${w.bends} curve)</small>` : ''}${w.custom ? ' <small>(placed by you)</small>' : ''}</b></div>
      <div class="row"><span>Capacity</span><b>${fmt(Lifts.capacity(l))} skiers/h</b></div>
      <div class="row"><span>Ride time</span><b>${(w.ride / 60).toFixed(1)} min</b></div>
      <div class="row"><span>Queue</span><b>${l.queue.length}${l.queue.length ? ` · ~${Math.round(Lifts.waitTime(l) / 60)} min` : ''}</b></div>` +
      (T.model === 'poma' && l.fleet ? `<div class="row"><span>Platters in the magazine</span><b>${Math.floor(l.mag)} of ${l.fleet}${l.mag < 1 && l.queue.length ? ' <span class="neg">· empty, riders wait</span>' : ''}</b></div>` : '') + `
      <div class="row"><span>Rides today</span><b>${fmt(l.ridesToday)}${l.ridesYesterday != null ? ` <small>(yesterday ${fmt(l.ridesYesterday)})</small>` : ''}</b></div>` +
      (out ? `<div class="row"><span>Got off halfway</span><b>${fmt(out.offToday || 0)} today <small>(${fmt(w.secs.slice(0, w.secs.indexOf(out)).reduce((a, x) => a + x.profileP.hl, 0) + Lifts.exitAt(out).s)} m up)</small></b></div>` : '') +
      (T.enclosed ? `<div class="row"><span>Riding down</span><b>${fmt(l.downsToday || 0)} today${(l.downQueue || []).length ? ` · ${l.downQueue.length} waiting at the top` : ''}</b></div>` : '') + `
      <div class="row"><span>Running cost</span><b class="neg">${money(-w.daily)}/day${l.planned ? ' <small>(once built)</small>' : ''}</b></div>`;
    const plan = Net.upgradePlan(l, $('#lp-up').value);
    $('#lp-up-go').textContent = plan.ok ? (l.planned ? 'Change type' : `Upgrade · ${money(plan.cost)}`) : 'Upgrade';
    $('#lp-up-go').disabled = !plan.ok;
    $('#lp-up-msg').textContent = plan.ok ? '' : plan.msg;
    $('#lp-remove').textContent = `Remove lift (refund ${money(w.cost / 2)})`;
    const sp = Net.pylonStylePlan(l, $('#lp-pylon').value);
    $('#lp-bend-note').textContent = Lifts.bendsOf(T)[Lifts.bendStyle(l)].desc;
    $('#lp-pylon-note').textContent = `${PYLONS[Lifts.pylonType(l)].desc} Max height ${Math.round(Lifts.maxPylonH(T, Lifts.pylonType(l)) * Lifts.hScale(T))} m.`;
    const endOf = (e) => (e === 'a' ? l : w.tail);
    $('#lp-inspect').innerHTML = (l.shut ? `<p class="danger">❄ ${Avalanche.why(l)}.</p>` : '') + (l.windHold ? `<p class="danger">🌬️ Stopped by the wind: gusts of ${Math.round(l.wind || 0)} km/h ${Wind.where(l)}, over the ${l.T.windMax} km/h a ${T.name.toLowerCase()} can run in. It starts again when they ease.</p>` : '') +
      `<p class="dim small">Gusts now ${Math.round(Wind.gusts(l))} km/h ${Wind.where(l)} · ${l.T.windMax > 900 ? 'no wind stops it' : `runs up to ${l.T.windMax} km/h · ${this.windy(l.T, Wind.parts(l).map((x) => [x.profileP, x.a]))}`}</p>` + (w.issues.length ? `<p class="danger">⚠ ${l.planned ? 'Would fail' : 'Failed'} safety inspection: ${[...new Set(w.issues)].join('; ')}</p>` : '') +
      ['a', 'b'].filter((e) => Net.isolatedEnd(endOf(e), e)).map((e) => `<p class="danger">⚠ The ${e === 'a' ? 'bottom' : 'top'} station isn't connected to any run, lodge or footpath, so skiers can't ${e === 'a' ? 'get to it' : 'leave it'}.</p>`).join('');
    $('#lp-path-a').hidden = !Net.isolatedEnd(l, 'a');
    $('#lp-path-b').hidden = !Net.isolatedEnd(w.tail, 'b');
    $('#lp-plan').hidden = !l.planned;
    $('#lp-open-row').hidden = !!l.planned;
    if (l.planned) $('#lp-build').textContent = `Build it · ${money(Net.planCost(l).total)}`;
    $('#lp-remove').hidden = false;
    if (l.planned) $('#lp-remove').textContent = 'Delete plan';
    { const w = !l.planned && Avalanche.survey(5) && this.wedgesFor(l, Avalanche.slopes()); $('#lp-wedge').hidden = !w || !w.n; if (w) $('#lp-wedge').textContent = w.text; }
    $('#lp-pylons').hidden = !l.T.pylons.length;
    // what each station connects to: pistes, lifts, lodges, footpaths (add, remove, unhook)
    if (!$('#lp-conn-box').dataset.init) { $('#lp-conn-box').dataset.init = 1; $('#lp-conn-box').open = true; }
    const connHtml = [['a', 'Bottom station', l], ...(out ? [['exit', 'Middle drop-off', out]] : []), ['b', 'Top station', w.tail]].map(([end, name, x]) => {
      const items = Net.connections(x, end);
      return `<div class="conn-end"><b>${name}</b>` +
        (items.length ? items.map((c, i) => `<div class="conn-row"><span>${c.label}</span>` +
          (c.kind === 'path' ? `<button data-conn="del" data-end="${end}" data-i="${i}" title="Remove this footpath">✕</button>` : '') +
          (c.kind === 'run' ? `<button data-conn="detach" data-end="${end}" data-i="${i}" title="Unhook this piste from the station: it is cut 30 m out">unhook</button>` : '') + '</div>').join('')
          : '<div class="conn-row neg small">nothing: ' + (end === 'exit' ? 'nobody gets off here yet' : 'skiers can\'t ' + (end === 'a' ? 'get to it' : 'leave it')) + '</div>') +
        `<button class="ghost-btn small" data-conn="add" data-end="${end}">🥾 Add a footpath to a piste, lodge or station</button></div>`;
    }).join('');
    if ($('#lp-conn').innerHTML !== connHtml) $('#lp-conn').innerHTML = connHtml;     // (refreshed often: keep the buttons under the pointer)
    $('#lp-path-a').hidden = $('#lp-path-b').hidden = true;      // the connections box has the footpath buttons
    // the riders' track of a drag lift
    const tr = w.secs.filter((x) => x.track);
    $('#lp-track').hidden = !tr.length; $('#lp-grade').hidden = true;
    if (tr.length) {
      const metres = (q) => tr.map((x) => Math.round(x.track[q] / x.track.tracks.length)), sum = (v) => v.reduce((a, x) => a + x, 0), lean = metres('lean'), bumps = metres('bumps');
      const rough = Math.max(...lean, ...bumps) >= 5, gp = rough ? Net.gradeTrackPlan(l) : null;      // (each section by itself, as the inspection does)
      $('#lp-track-note').innerHTML = !rough ? '<span class="ok">✓ Track graded</span> <span class="dim">· riders are pulled up the grey-blue line</span>'
        : `<span class="${w.secs.some((x) => x.oldTrack) ? 'dim' : 'neg'}">Track: ${sum(lean)} m leans sideways (orange), ${sum(bumps)} m bumps (red)</span>` +
          (w.secs.some((x) => x.oldTrack) ? ' <span class="dim">· built before tracks had to be graded, so it may run anyway</span>' : '');
      $('#lp-grade').hidden = !rough; $('#lp-grade').className = w.secs.some((x) => x.oldTrack) ? 'ghost-btn' : 'primary-btn';      // (first of all: without it the lift stays closed)
      if (gp) {
        $('#lp-grade').disabled = !gp.ok;
        $('#lp-grade').textContent = gp.ok ? `🚜 Grade the track · ${fmt(gp.volume)} m³ · ${money(gp.cost)}` : `🚜 ${gp.msg}`;
      }
    }
  },

  bindLiftPanel() {
    const L = () => this.panelLift;
    $('#lp-close').onclick = () => this.closeLiftPanel();
    $('#lp-name').oninput = (e) => { if (L()) Net.rename(L(), e.target.value.slice(0, 24).replace(/</g, '‹') || L().name); };
    $('#lp-name').onchange = () => Save.write();
    $('#lp-speed').oninput = (e) => { L().opt.speed = e.target.value / 100; Net.syncLine(L()); this.refreshLiftPanel(); };
    $('#lp-density').oninput = (e) => { L().opt.density = e.target.value / 100; Net.syncLine(L()); this.refreshLiftPanel(); };
    for (const id of ['#lp-speed', '#lp-density']) $(id).onchange = () => Save.write();
    $('#lp-open').onchange = (e) => {
      if (!Net.setLiftOpen(L(), e.target.checked)) { e.target.checked = false; UI.toast(`${L().name} failed the safety inspection. Fix its pylons first.`); }
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-up').onchange = () => this.refreshLiftPanel();
    $('#lp-style').onchange = (e) => {
      Lifts.setStyle(L(), e.target.value);
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-bend').onchange = (e) => {
      const pts = Net.linePoints(Net.head(L())), most = Lifts.maxBend(L().T, e.target.value);
      if (Lifts.sharpest(pts) > most + 0.5) this.toast(`That curve pylon takes bends of up to ${most}°; this lift turns ${Math.round(Lifts.sharpest(pts))}°`);
      else if (Lifts.sides(L().T, Lifts.bendWays(pts), e.target.value).mixed) this.toast('This lift bends both ways, which that curve pylon can\'t do');
      else if (!Lifts.setBend(L(), e.target.value)) this.toast('Not enough money for the separate way down');
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-cabins').onchange = (e) => {
      const l = L(), n = +e.target.value, was = Lifts.cabins(l), r = Net.setCabins(l, n);
      if (!r.ok) { UI.toast(r.msg); e.target.value = was; return; }
      UI.toast(`${l.name}: ${n} cabins in each group, ${n * l.T.seats} people a trip${r.charge > 0 ? `, for ${money(r.charge)}` : r.charge < 0 ? `, the spare cabins sold for ${money(-r.charge)}` : ''}`);
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-pylon').onchange = (e) => {
      const l = L(), r = Net.setPylonStyle(l, e.target.value);
      if (!r.ok) { UI.toast(r.msg); e.target.value = Lifts.pylonType(l); return; }
      UI.toast(`${l.name}: pylons now “${Lifts.pylonName(l.T, e.target.value)}”${r.charge > 0 ? ` for ${money(r.charge)}` : r.charge < 0 ? `, refund ${money(-r.charge)}` : ''}`);
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-up-go').onclick = () => {
      const l = L(), from = l.T.name, plan = Net.upgradeLift(l, $('#lp-up').value);
      if (!plan.ok) return UI.toast(plan.msg);
      UI.toast(`${l.name}: ${from} → ${l.T.name} for ${money(plan.cost)}`);
      Save.write(); this.openLiftPanel(l);
    };
    $('#lp-build').onclick = () => this.buildPlan(L());
    $('#lp-conn').onclick = (ev) => {
      const b = ev.target.closest('[data-conn]');
      if (!b) return;
      const l = L(), end = b.dataset.end, w = Net.lineInfo(l), x = end === 'a' ? l : end === 'exit' ? w.secs.find((y) => y.exit) : w.tail, c = Net.connections(x, end)[+b.dataset.i];
      if (b.dataset.conn === 'add') return this.joinEnd(x, end);
      if (b.dataset.conn === 'del' && c) { Net.removeFootpath(x[end], c.m); UI.toast('Footpath removed'); }
      if (b.dataset.conn === 'detach' && c) {
        const r = Net.detachRun(c.r, x[end]);
        if (!r.ok) return UI.toast(r.msg);
        UI.toast(`${c.r.name} no longer starts or ends at ${l.name}. Join it somewhere else with a footpath, or extend it.`);
      }
      Save.write(); this.refreshLiftPanel();
    };
    $('#lp-grade').onclick = () => {
      const l = L(), r = Net.gradeTrack(l);
      if (!r.ok) return UI.toast(r.msg);
      UI.toast(`Graded ${l.name}'s track: ${fmt(r.volume)} m³ of earthworks for ${money(r.cost)}${r.raised.length ? '; some pylons were raised to keep the rope clear' : ''}${r.issues.length ? `. Still failing: ${r.issues[0]}` : ''}`);
      if (this.earthOn) this.refreshEarthworks();
      Save.write(); this.openLiftPanel(l);
    };
    $('#lp-move').onclick = () => this.startLine(L());
    const tail = () => Net.lineInfo(L()).tail;          // a bent line's top station is on its last section
    $('#lp-next').onclick = () => this.startNextSection(tail());
    $('#lp-path-a').onclick = () => this.joinEnd(L(), 'a');
    $('#lp-path-b').onclick = () => this.joinEnd(tail(), 'b');
    $('#lp-station').onclick = () => { const l = L(); this.closeLiftPanel(); this.stationLift = l; this.stationAny = false; this.stationPlan = null; this.setTool('station'); };
    $('#lp-exit-move').onclick = () => { const l = L(); this.closeLiftPanel(); this.stationLift = l; this.stationAny = false; this.stationPlan = null; this.setTool('station'); this.exitMove = true; };
    $('#lp-unexit').onclick = () => {
      const l = L(), back = Net.removeExit(Net.whole(l).find((x) => x.exit));
      UI.toast(`Middle drop-off removed${back ? `. Refund ${money(back)}` : ''}`); Save.write(); this.openLiftPanel(l);
    };
    $('#lp-unstation').onclick = () => {
      const l = L();
      if (Net.lineInfo(l).bends) { const p = Net.linePoints(l); return this.startLine(l, [p[0], p[p.length - 1]]); }       // shown first, like any other move
      const r = Net.removeStation(l.b);
      if (!r.ok) return UI.toast(r.msg);
      UI.toast('Station removed: the two sections are one lift again'); Save.write(); this.openLiftPanel(l);
    };
    $('#lp-remove').onclick = () => {
      const l = L();
      if (!$('#lp-remove').classList.contains('confirm')) {
        $('#lp-remove').classList.add('confirm'); $('#lp-remove').textContent = 'Click again to remove'; return;
      }
      $('#lp-remove').classList.remove('confirm');
      this.closeLiftPanel(); Net.remove(l); UI.toast(`Removed ${l.name}`); Save.write(); this.refreshPlans();
    };
  },

  strokeMove() {
    if (this.stroke.grab) return this.dragLine();
    const h = this.hover, st = this.stroke;
    if (st.pylon != null) {
      const e = this.edit;
      if (this.editS != null) { e.towers[st.pylon].s = clamp(this.editS, ...Lifts.pylonRange(e.l)); this.applyPylons(); }
      return;
    }
    if (!h) return;
    if (st.flat) {
      const pts = st.flat.pts, last = pts[pts.length - 1];
      if (Math.hypot(last.x - h.x, last.z - h.z) < this.brush * 0.3) return;
      pts.push({ x: h.x, z: h.z });
      this.queueFlatPreview();
      return;
    }
    if (this.tool === 'cut') {
      if (st.last && Math.hypot(st.last.x - h.x, st.last.z - h.z) < this.brush * 0.4) return;
      st.last = { x: h.x, z: h.z };
      st.cut += Game.cutAt(h.x, h.z, this.brush);
      return;
    }
    const d = this.draft, pts = d.pts, last = pts[pts.length - 1];
    if (st.end != null) d.move = [st.pts, st.end, h.node || h.junction ? { ...h } : { x: h.x, z: h.z, node: st.own }];
    else if (st.handle != null) pts[st.handle] = { x: h.x, z: h.z };
    if (st.handle != null) { d.rev++; this.queueRun(); return; }
    if (st.from == null) { st.from = pts.length; d.undo.push(st.from); }
    if (!last) { pts.push({ ...h }); d.rev++; return; }
    const gap = Math.hypot(last.x - h.x, last.z - h.z);
    if (gap >= 20) { pts.push({ x: h.x, z: h.z }); d.rev++; }
  },

  strokeEnd() {
    if (this.stroke.pylon != null || this.stroke.grab) return;
    if (this.stroke.flat) return this.applyFlatten(this.stroke.flat);
    if (this.tool === 'cut') {
      if (this.stroke.cut) { UI.toast(`Felled ${this.stroke.cut} trees for ${money(this.stroke.cut * TREE_COST)}`); Save.write(); }
      return;
    }
    if (this.stroke.handle != null) return;
    // drawn by hand: without the wobbles, from the last point before it on
    const h = this.hover, d = this.draft, from = Math.max(0, (this.stroke.from || 0) - 1), drawn = d.pts.slice(from);
    if (h && drawn.length && flatDist(drawn[drawn.length - 1], h) > 5) drawn.push({ ...h });
    if (drawn.length > 1) {
      const line = Piste.tidy(drawn), at = h && drawn.length > 1 && flatDist(drawn[drawn.length - 1], h) < 5 ? h : drawn[drawn.length - 1];
      line[0] = drawn[0]; line[line.length - 1] = { ...at };
      d.pts = d.pts.slice(0, from).concat(line);
    }
    d.rev++; this.endRun();
    this.updateHover();
  },

  // ---------- loop ----------
  camDist() { return this.camera.position.distanceTo(this.controls.target); },

  // Smoothly move the orbit centre to `target`, ending `dist` metres away, optionally from direction `dir`.
  flyTo(target, dist, dir = null) {
    const c = this.camera, t = this.controls.target, a = this.clearArea();
    const off = dir ? new THREE.Vector3(dir.x, dir.y, dir.z).normalize() : c.position.clone().sub(t).normalize();
    this.fly = {
      t0: performance.now(), dur: 700,
      fromT: t.clone(), toT: new THREE.Vector3(target.x, target.y, target.z),
      fromP: c.position.clone(), toP: new THREE.Vector3(target.x, target.y, target.z).add(off.multiplyScalar(dist)),
      fromS: this.shift, toS: { x: a.x - innerWidth / 2, y: a.y - innerHeight / 2 },
    };
    this.hold = this.fly.toT; this.follow = null;
  },
  // the part of the window that no panel lies over, its middle (x, y) and size in px: the whole window as long as none is open
  clearArea() {
    const shown = (q) => [...document.querySelectorAll(q)].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height), panels = shown('.side-panel, #profile-dock, #dawn-card');
    let l = 0, t = 0, r = innerWidth, b = innerHeight;
    if (panels.length) for (const q of [...panels, ...shown('#topbar, #tools, #hintbar')]) {
      if (q.right <= l || q.left >= r || q.bottom <= t || q.top >= b) continue;
      const size = ([l, t, r, b]) => Math.max(0, r - l) * Math.max(0, b - t);                    // cut it off where the least goes
      [l, t, r, b] = [[l, t, r, q.top], [l, q.bottom, r, b], [l, t, q.left, b], [q.right, t, r, b]].sort((A, B) => size(B) - size(A))[0];
    }
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  },
  // draw the middle of the view x, y px beside the middle of the window
  shiftView(x, y) {
    this.shift = { x, y };
    if (x || y) this.camera.setViewOffset(innerWidth, innerHeight, -x, -y, innerWidth, innerHeight); else this.camera.clearViewOffset();
  },
  // how far away something w m wide and h m high just fits into that part of the window
  fitDist(w, h) { const a = this.clearArea(); return (Math.max(w / a.w, h / a.h) * innerHeight) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)); },
  // the clearest way to look at some places from dist m off: of these directions [x, y, z] the one with the least ground, buildings and trees between
  clearWay(places, dist, ways) {
    const fps = Net.footprints();
    let best = null, least = Infinity;
    ways.forEach((w, k) => {
      const d = new THREE.Vector3(...w).normalize(), near = Math.min(dist, 60);
      let cost = k * 0.5;                                         // (rather the first ones)
      for (const p of places) {
        for (let i = 1; i <= 14; i++) {
          const u = (dist * i) / 14, x = p.x + d.x * u, z = p.z + d.z * u, over = p.y + d.y * u - (Terrain.inside(x, z) ? Terrain.height(x, z) : -1e4);
          if (over < 2 || (over < 26 && u > 10 && Net.within(fps, x, z, 3))) cost += 4;
        }
        cost += 0.3 * Terrain.treesNear([p, { x: p.x + d.x * near, z: p.z + d.z * near }], 4).length;
      }
      if (cost < least) { least = cost; best = d; }
    });
    return best;
  },

  updateCamera(dt) {
    const c = this.camera, t = this.controls.target;
    if (this.fly) {
      const f = this.fly, u = Math.min(1, (performance.now() - f.t0) / f.dur), e = u * u * (3 - 2 * u);
      t.lerpVectors(f.fromT, f.toT, e); c.position.lerpVectors(f.fromP, f.toP, e);
      this.shiftView(f.fromS.x + (f.toS.x - f.fromS.x) * e, f.fromS.y + (f.toS.y - f.fromS.y) * e);
      if (u >= 1) this.fly = null;
    } else if ((this.shift.x || this.shift.y) && !this.dawn && !document.querySelector('.side-panel:not([hidden])')) {        // the panels are gone: back to the middle
      const k = Math.max(0, 1 - dt * 6), to = (v) => (Math.abs(v * k) < 0.5 ? 0 : v * k);
      this.shiftView(to(this.shift.x), to(this.shift.y));
    }
    // keyboard: WASD / arrows pan, Q/E rotate
    let k = this.keys || new Set(); const dist = this.camDist();
    let fx = 0, fz = 0, rot = 0;
    if (Groom.mine) k = new Set();                                       // (they steer the groomer)
    if (k.has('w') || k.has('arrowup')) fz += 1;
    if (k.has('s') || k.has('arrowdown')) fz -= 1;
    if (k.has('a') || k.has('arrowleft')) fx -= 1;
    if (k.has('d') || k.has('arrowright')) fx += 1;
    if (k.has('q')) rot += 1;
    if (k.has('e')) rot -= 1;
    if (this.dawn && !this.fly) rot += 0.03 * Math.cos(performance.now() / 9000);           // (it never stands quite still)
    if (fx || fz) {
      const fwd = t.clone().sub(c.position); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x), sp = dist * 0.9 * dt;
      const mv = fwd.multiplyScalar(fz * sp).add(right.multiplyScalar(fx * sp));
      t.add(mv); c.position.add(mv);
    }
    if (rot) {
      const off = c.position.clone().sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot * 1.4 * dt);
      c.position.copy(t).add(off);
    }
    // keep the orbit centre on the map and resting on the ground, and the camera above the snow
    const cx = clamp(t.x, 0, Terrain.W), cz = clamp(t.z, 0, Terrain.D);
    if (cx !== t.x || cz !== t.z) { c.position.x += cx - t.x; c.position.z += cz - t.z; t.x = cx; t.z = cz; }
    if (!this.fly && this.hold && this.hold.distanceToSquared(t) > 0.01) this.hold = null;       // (what it flew to stays the middle, also high above the ground, until the map is moved)
    if (!this.fly && !this.hold) {
      const dy = (Terrain.height(t.x, t.z) - t.y) * Math.min(1, dt * 6);
      t.y += dy; c.position.y += dy;
    }
    const floor = Terrain.inside(c.position.x, c.position.z) ? Terrain.height(c.position.x, c.position.z) + 1.5 : -Infinity;
    if (c.position.y < floor) c.position.y = floor;
    // near plane follows the zoom so close-ups don't clip and far views don't z-fight
    const near = clamp(dist / 400, 0.3, 20);
    if (Math.abs(near - c.near) / c.near > 0.2) { c.near = near; c.updateProjectionMatrix(); }
    // pylon handles keep a readable on-screen size
    if (this.editGroup) for (const m of this.editGroup.children) if (m.userData.handle) m.scale.setScalar(Math.max(m.userData.handle, c.position.distanceTo(m.position) / 350));
  },

  // the sky, fog, sunlight and falling snow for today's weather
  showWeather(dt) {
    const w = Game.weather, W = WEATHER[(w && w.kind) || 'sun'];
    const n = Groom.dark = Game.night ? Math.min(1, Groom.dark + dt / 9) : Game.morning ? 0.2 : 0;       // dusk, for those who stay to watch the groomers, and dawn
    if (this._sky !== W || this._dark !== n || this._red !== Game.morning) {
      this._sky = W; this._dark = n; this._red = Game.morning;
      this.scene.background.set(W.sky).lerp(this._nightSky || (this._nightSky = new THREE.Color(0x14213a)), n); if (Game.morning) this.scene.background.lerp(new THREE.Color(0xffb596), 0.5); this.scene.fog.color.copy(this.scene.background);
      this.hemi.intensity = 0.7 - 0.34 * n; this.hemi.color.set(0xe6f1ff).lerp(this._blue || (this._blue = new THREE.Color(0x93afe6)), n); this.sun.color.set(0xfff1dc).lerp(this._moon || (this._moon = new THREE.Color(0x86a4dc)), n); if (Game.morning) { this.sun.color.set(0xff9d66); this.hemi.color.set(0xc9dcff); }
      const M = Looks.M.glass, k = Math.round(n * 4), E = this.envs || (this.envs = [this.scene.environment]);        // what shiny things reflect darkens in steps
      this.scene.environment = E[k] || (E[k] = Looks.environment(this.renderer, 1 - k * 0.23));
      M.emissive.set(0xffb45e); M.emissiveIntensity = 0.75 * clamp(n * 2 - 1, 0, 1);                                // lights in the windows
      this.scene.fog.far = W.fog + 12000; this.scene.fog.near = Math.min(12000, W.fog * 0.4);
    }
    Looks.laden.value = Terrain.snowfall * (0.8 + 0.05 * Math.min(20, (w && w.fresh) || 0));      // fresh snow weighs the trees down
    this.sun.intensity *= 1 - 0.55 * n;
    if (Game.morning) this.sun.intensity = 1.15;                                      // the first sun on the snow
    if (W !== WEATHER.sun) this.sun.intensity *= W === WEATHER.cloud ? 0.7 : W === WEATHER.snow ? 0.55 : 0.4;
    const snowing = w && (w.kind === 'snow' || w.kind === 'storm');
    this.snowfall.visible = !!snowing;
    if (!snowing) return;
    // the box of flakes follows the camera; they fall, drift with the wind, and wrap round
    const c = this.camera.position, P = this.snowfall.geometry.attributes.position, a = P.array, fall = 6 * dt, [u, v] = Wind.flow(this.controls.target.x, this.controls.target.z, w.dir), blow = (Game.gale() / 3.6) * dt, dx = u * blow, dz = v * blow;
    this.snowfall.position.copy(c);
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= fall * (0.7 + ((i * 7) % 10) / 20); a[i] += dx; a[i + 2] += dz;
      if (a[i + 1] < -250) a[i + 1] += 500;
      for (const k of [i, i + 2]) if (a[k] > 400) a[k] -= 800; else if (a[k] < -400) a[k] += 800;
    }
    P.needsUpdate = true;
    this.snowfall.material.size = w.kind === 'storm' ? 2.8 : 2.2;
  },

  loop() {
    requestAnimationFrame(() => this.loop());      // first of all: an error in one frame must not freeze the game
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    Game.update(dt);
    Game.render();
    // sun follows the time of day
    const f = clamp((Game.time - DAY_START) / (DAY_END - DAY_START), 0, 1), ang = Math.PI * (0.15 + 0.7 * f);
    this.sun.position.set(Math.cos(ang) * 10000 + Terrain.W / 2, Math.sin(ang) * 7000 + 2000, Terrain.D / 2 + 6000);
    this.sun.target.position.set(Terrain.W / 2, 0, Terrain.D / 2); this.sun.target.updateMatrixWorld();
    this.sun.intensity = 0.55 + 0.4 * Math.sin(Math.PI * f);
    this.showWeather(dt);
    this.steer(); this.goAlong(dt); this.dawnStep(dt); if (Game.morning && !this.dawn && Game.time >= DAY_START - 1) this.openDay();
    this.updateCamera(dt);
    this.controls.update();
    Looks.followShadow(this.sun, this.controls.target, this.camera.position.distanceTo(this.controls.target));
    Looks.watchSpeed(dt, this.sun.castShadow, this.renderer); Terrain.treeDetail(this.camera.position); Lifts.eye = this.camera.position;
    if (this.tool === 'avalanche') Wind.learn();
    Wind.draw(dt, this.camera, innerWidth, innerHeight);
    if (!$('#garage').firstChild) this.renderer.render(this.scene, this.camera);
    Terrain.drawn();
    Labels.update(this.camera, innerWidth, innerHeight);
    if ((this.hudTimer -= dt) <= 0) { this.hudTimer = 0.25; this.updateHud(); }
  },

  // viewpoint labels: reachable or not, and the walking range shown while building
  refreshViews() {
    if (this._viewsV === Net.version) return;
    this._viewsV = Net.version;
    for (const v of Game.views) {
      const ok = Game.viewTargets(v).length > 0;
      v.label.set(`<span class="ico">🔭</span>${v.name}<small>${v.elev ? v.elev + ' m · ' : ''}${ok ? 'viewpoint' : `no lift within ${VIEW_REACH} m`}</small>`);
      v.label.el.classList.toggle('far', !ok);
    }
  },

  refreshRep() {
    if ($('#rep-panel').hidden) return;
    const prev = Game.prevStats;
    if (!prev) this.repDay = 'today';
    for (const b of document.querySelectorAll('#rep-days button')) {
      b.classList.toggle('active', b.dataset.day === this.repDay);
      if (b.dataset.day === 'prev') b.disabled = !prev;
    }
    $('#rep-body').innerHTML = this.repDay === 'prev'
      ? UI.repReport(prev, Game.stats.repStart != null ? Game.stats.repStart : Game.rep, false)
      : UI.repReport(Game.stats, Game.rep, true);
  },

  updateHud() {
    $('#money').textContent = money(Game.money);
    $('#money').classList.toggle('neg', Game.money < 0);
    $('#clock').textContent = `Day ${Game.day} · ${clock(Game.time)}`;
    $('#guests').textContent = fmt(Game.skiers.length);
    const a = Game.avgHappy();
    $('#happy').textContent = a === null ? '—' : `${a > 70 ? '😀' : a > 45 ? '🙂' : '😟'} ${Math.round(a)}%`;
    $('#rep').textContent = `${Math.round(Game.rep)}%`;
    {
      const w = Game.weather, W = WEATHER[w.kind], pw = Game.powder(), held = Net.lifts.filter((l) => l.windHold && !Lifts.partnerBelow(l));
      const [home, crest] = [Wind.home(w.dir), Wind.crest(w.dir) * (Wind.higher(10) + GUST)].map((s) => Math.round((s * Game.gale()) / 5) * 5);
      $('#weather').textContent = `${W.icon} ${W.name} · ${UI.deg(Snow.air(0))} in the valley · ${pw >= 1 ? `${Math.round(pw)} cm powder · ` : ''}wind ${DIRS[w.dir]} ${home} km/h, ${crest} on the crests${held.length ? ` · 🌬️ ${held.length} lift${held.length > 1 ? 's' : ''} stopped` : ''}`;
      $('#weather-stat').title = `${W.name}. ${w.fresh ? `${w.fresh} cm of fresh snow overnight${pw >= 1 ? `, ${Math.round(pw)} cm still untracked: freeriders come for it` : ', tracked out now'}. ` : ''}` +
        `Wind from the ${FROM[w.dir]}, gusts of about ${home} km/h at the lodge and ${crest} km/h on the crests: see 🌬️ Wind.${held.length ? ` Stopped by the wind: ${held.map((l) => l.name).join(', ')}.` : ''} Tomorrow: ${WEATHER[w.tomorrow].name.toLowerCase()}.`;
    }
    $('#rep').classList.toggle('neg', Game.rep < MIN_REP + 15);
    {
      const n = Avalanche.level(), snowed = Groom.buried().filter((r) => !r.heap.sent).length, left = Avalanche.jobs.length + snowed, el = $('#ava'), html = `${UI.chip(n)}<span class="wide"> ${DANGER[n].name}</span>${left ? ` <span class="neg">⚠${left}</span>` : ''}`;
      if (el._html !== html) { el.innerHTML = el._html = html; $('#ava-stat').title = `Avalanche danger ${DANGER[n].name}, ${n} of 5. ${left ? `${left - snowed} slopes above your pistes, lifts or huts are still loaded, ${snowed} buried pistes wait for groomers.` : 'Nothing threatens your pistes now.'}`; }
    }
    if ((this.repTick = (this.repTick || 0) + 1) % 4 === 0) this.refreshRep();
    this.refreshViews();
    const building = this.tool === 'lift' || this.tool === 'run' || this.tool === 'food';
    for (const v of Game.views) v.mark.visible = building;
    $('#costs').textContent = money(-Game.dailyCost());
    $('#forest').textContent = `${Math.round(Game.forestLeft() * 100)}%`;
    $('#forest').classList.toggle('neg', Game.scenery() < 1);
    const danger = UI.dangers()[0];
    $('#danger').hidden = !danger || Game.dayOver;
    if (danger) $('#danger').textContent = danger;
    $('#status').textContent = Game.night ? 'Groomers at work' : Game.morning ? `Opens at ${clock(DAY_START)}` : Game.open ? (Game.time < LAST_ARRIVAL ? `${Math.round(Game.demandPerHour())} arrivals/h` : 'Ticket office closed') : 'Closed — build a lift and a run';
    for (const l of Net.lifts) {
      const q = l.queue.length, inner = l.T.bends && Lifts.partnerBelow(l);
      if (l.windHold && !inner && !Lifts.partnerBelow(l)) { l.label.show(true); l.label.set(`🌬️ ${l.name} · wind ${Math.round(l.wind || 0)} km/h`); l.label.el.classList.add('long'); continue; }
      l.label.show(q > 0 && !inner);
      if (q) {
        const w = Lifts.waitTime(l) / 60;
        l.label.set(`${l.name} · ${q}${w >= 1 ? ` · ${Math.round(w)} min` : ''}`);
        l.label.el.classList.toggle('long', w > 10);
      }
    }
    if (this.panelLift) this.refreshLiftPanel();
    if (this.panelRun) this.refreshRunPanel();
    this.pisteLabels(); this.driveText(); if ((Game.night || Game.morning) && !this.dawn && this.tool === 'select') this.updateHover();
    { const n = Game.morning && !this.dawn ? Avalanche.waiting().length : 0; $('#morning').hidden = !Game.morning || !!this.dawn; $('#to-slopes').hidden = !n; $('#to-slopes').textContent = `💥 ${n} loaded slope${n > 1 ? 's' : ''}`; }
    this.refreshGroomPanel(); this.refreshAvaPanel(); this.refreshSnowPanel(); this.refreshWindPanel();
    if (this.panelFood) this.refreshFoodPanel();
    if ((this.planTimer = (this.planTimer || 0) + 1) % 8 === 0) this.refreshPlans();
  },
};

// The game as an installed app: from its https address the browser keeps it on the device (sw.js), offered by a button in
// the menu. A new version is fetched while the old one runs. The menu switches to it by itself, and so does a running game when
// the player has just come to it and isn't in the middle of something. Otherwise it waits for them to press the button or come back.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const sw = navigator.serviceWorker;
  let stored = !!sw.controller, came = 0;                          // (the first visit only stores the game); when the player came (back)
  const busy = () => App.tool !== 'select' || UI.asking || Game.night || Game.morning || Game.dayOver || Game.over || App.dawn;
  sw.addEventListener('controllerchange', () => {
    if (!stored) stored = true; else if ($('#hud').hidden) location.reload(); else if (performance.now() - came < 30000 && !busy()) $('#update').click(); else $('#update').hidden = false;
  });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const look = () => { if (!document.hidden) reg.update().catch(() => { /* offline */ }); };
    addEventListener('visibilitychange', () => { came = performance.now(); if (!document.hidden && !$('#update').hidden && !busy()) $('#update').click(); else look(); });
    setInterval(look, 5 * 60000);
  });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); $('#install').hidden = false; $('#install').onclick = () => e.prompt(); });
  addEventListener('appinstalled', () => { $('#install').hidden = true; });
}

addEventListener('DOMContentLoaded', () => {
  App.init();
  const q = new URLSearchParams(location.search), key = q.get('new') || q.get('go');      // right into a new game, or on with the save
  if (window.SKI_MAPS[key]) { history.replaceState(null, '', location.pathname); App.start(key, q.get('new') ? null : Save.read(key)); if (q.has('renewed')) UI.toast(`Updated to version ${$('#ver').textContent.slice(1)}.`); }
});
