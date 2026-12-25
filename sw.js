// The installed app's copy of the game (js/main.js registers it, on https only). Every file is kept on the device, so the
// game starts without a network. `node tools/app.js` writes the list below. A changed file changes this script, which is how
// a browser notices a new version; it then fetches the changed files only.
const FILES = {
  'index.html': 'sha256-PKEbMDAhNxS08jS19BmQLC+zUyvvjaOGqihajv/Fkhw=',
  'manifest.webmanifest': 'sha256-npBDXK6Ii6GMkKeIBHFGJP8CPlnCSFhdGRU9RypWlP0=',
  'icons/icon-192.png': 'sha256-11WYaHsBSz2Ml6mJxI39Dg+xnVp4FRF69KqS7e/GeD8=',
  'css/style.css': 'sha256-u5ey8RwUEeApL0HsK3fqezosAbQLLwIEc1r1Nv8LwZ8=',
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
  'js/lifts.js': 'sha256-TUJUTq2VyJcgH0UBHMS+Lc8fn4H8xcNKbAhQmULz4KQ=',
  'js/piste.js': 'sha256-nr47NAZXy+LkC/8GqWdWys2kU0j3pSXgFpjYyfGb1VM=',
  'js/groom.js': 'sha256-RVx4ZmQhvQwmR/OX6yI92E2WelrluMh7UOWSueNoATc=',
  'js/wind.js': 'sha256-Aa7X8JLQRmq+0QgR1c3ZCpTiSbtA02yFjspA0QOYUYM=',
  'js/snow.js': 'sha256-BqnhztwHJzWj5rzYMCd8atjy0Ct+sgqcYgpCxpx5LgQ=',
  'js/avalanche.js': 'sha256-1cK59xUJnqk/iFbzp0pE2B4LgDXstans+/rpZUcQh0E=',
  'js/game.js': 'sha256-/BIquEG88vVMF6CMoRjhYVi1VvfxE99iaPtX8aw77EE=',
  'js/main.js': 'sha256-UtCNA5PeAUEQ2hM3ZYdqh5xp/WHTH5iF2rQWhgy+FQ0=',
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
