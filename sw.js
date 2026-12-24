// The installed app's copy of the game (js/main.js registers it, on https only). Every file is kept on the device, so the
// game starts without a network. `node tools/app.js` writes the list below. A changed file changes this script, which is how
// a browser notices a new version; it then fetches the changed files only.
const FILES = {
  'index.html': 'sha256-FpPCpDkETjY9nB8cS9Ty72seMQ5a0tvljcpeywl+MMw=',
  'manifest.webmanifest': 'sha256-npBDXK6Ii6GMkKeIBHFGJP8CPlnCSFhdGRU9RypWlP0=',
  'icons/icon-192.png': 'sha256-11WYaHsBSz2Ml6mJxI39Dg+xnVp4FRF69KqS7e/GeD8=',
  'css/style.css': 'sha256-gWSrJyVjbOk0nEIeGYn2BZnWsV+RZg2QW/ZpPOUzk9I=',
  'vendor/three.min.js': 'sha256-80RGv4dbX7Dc2TgZ/+HZ4YLUZjTuhV9dkExsSsfNvJU=',
  'vendor/OrbitControls.js': 'sha256-tMblP5hThTWxH9ZlVifUf7WHezrZclaL/wpwJsS21cQ=',
  'vendor/BufferGeometryUtils.js': 'sha256-QGeBH44pjqucScmB8/O32zIt8hrVI7aywmSIFYzAyyQ=',
  'data/jasna.js': 'sha256-214r6A4cttXQUhmfR/6Xvc6k4j5qAtgfGun0FguCbMQ=',
  'data/lomnica.js': 'sha256-rqGVAbwZ9EqtL55Eog1K6hTvximzj53ktOHCiD8gvXY=',
  'data/hintertux.js': 'sha256-744FXD9Xjzgqt90loU3CNfMucvzb/tSNAAAZZRxLJKU=',
  'data/moelltal.js': 'sha256-RWBz7DvWF4Lhtch3CBo2ejB7WQ+kBM+7nAudAEXh0qA=',
  'data/ankogel.js': 'sha256-fNjOHcxTx3U8vwITplXo/CROMpbkZygko6TEg09+Gws=',
  'data/grandsmontets.js': 'sha256-VJP7zg0lI1d9wVXlP/6uPX4XDiHrU0Jre7Q9s34VVDo=',
  'data/titlis.js': 'sha256-nAGgoMqXgHRHrm1V8jeRMVDjr53w5cW+k7MoZgeHzUc=',
  'data/stanton.js': 'sha256-kPfGpYcEhJiAhQiJ/4Nz+ApFZhij0mY10F9W9Ec/T5A=',
  'data/lagrave.js': 'sha256-2v8OosCC8N3Q7mraX2OUil8ZnP7wR/27CUJk2rzeNbk=',
  'data/wind.js': 'sha256-80H1iGvewtlzuhdbgmnhEx8Fjpob5xP/EzP4fZSCYXE=',
  'data/water.js': 'sha256-aLdK11mt162HEoTVTXXrU83Ohz+sithRv40wDmz8VdU=',
  'js/looks.js': 'sha256-6ILQtfRdThu7AyR0vrs2vgX3SslSzzT04bUdjRCq1eM=',
  'js/terrain.js': 'sha256-fGKzYgTw41O7XHDm6Yvq6gdz7D02EjvYcs3IhivdsGI=',
  'js/labels.js': 'sha256-1VOFxA5Pxi+IG4jbvpoA12nIHT1BSRx9YKSsrBrtJ3I=',
  'js/lifts.js': 'sha256-lOjB50TPJJCCXn2754psvSDwHKRQXAV9dLHmND0B6OY=',
  'js/piste.js': 'sha256-PhUaJ1DlQJ2HmuMMPVoUh0jHGKCaVlN/3LBZXuYb9dM=',
  'js/groom.js': 'sha256-yect1nw5UxIvbd/EGwP1fNoKko5C8CHKDgCTycPI9Os=',
  'js/wind.js': 'sha256-Aa7X8JLQRmq+0QgR1c3ZCpTiSbtA02yFjspA0QOYUYM=',
  'js/snow.js': 'sha256-b1nmMtwyfm4cUivgalvPrwxWgSGQfzHhcRefvsawHhk=',
  'js/avalanche.js': 'sha256-bO4eKH6Qi72RWeJFrEUwsROYVE1tZr3UNzZcYF1XP08=',
  'js/game.js': 'sha256-Bg087HpQDIHfTjX4PCrRFArEQVMU2PgHHin8CJX0s4Y=',
  'js/main.js': 'sha256-W82EXn+Kl90AnzPAkiOOvRvWlvdWvoVBrhHV8mwbm6Y=',
  'icons/icon-512.png': 'sha256-WgaQEl1U/nesum5kABmramBlQWmQbPvEGMSzmoWhpBU=',
};
const url = (f) => `${f}?${FILES[f]}`, open = () => caches.open('ski-resort');

addEventListener('install', (e) => {
  skipWaiting();                                                   // (a running page has loaded all it needs)
  e.waitUntil(open().then((c) => Promise.all(Object.keys(FILES).map(async (f) => {
    if (await c.match(url(f))) return;
    const get = (u) => fetch(u, { integrity: FILES[f] });         // refuses a file that isn't the listed one; then all of it is tried again later
    await c.put(url(f), await get(f).catch(() => get(url(f))));    // as the page has just loaded it, or else past any older copy on the way
  }))));
});
addEventListener('activate', (e) => e.waitUntil(open().then(async (c) => {
  const now = new Set(Object.keys(FILES).map((f) => new URL(url(f), location).href));
  for (const r of await c.keys()) if (!now.has(r.url)) await c.delete(r);
  await clients.claim();
})));
addEventListener('fetch', (e) => {
  const f = e.request.url.split(/[?#]/)[0].slice(new URL('./', location).href.length) || 'index.html';
  if (e.request.method === 'GET' && e.request.url.startsWith(new URL('./', location).href) && FILES[f]) e.respondWith(open().then((c) => c.match(url(f))).then((r) => r || fetch(e.request)));
});
