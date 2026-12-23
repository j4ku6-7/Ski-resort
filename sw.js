// The installed app's copy of the game (js/main.js registers it, on https only). Every file is kept on the device, so the
// game starts without a network. `node tools/app.js` writes the list below. A changed file changes this script, which is how
// a browser notices a new version; it then fetches the changed files only.
const FILES = {
  'index.html': 'sha256-B+wQGS/kCTq3jqs8fhLnDU21lYJEfHtn43y4cOTbB8I=',
  'manifest.webmanifest': 'sha256-npBDXK6Ii6GMkKeIBHFGJP8CPlnCSFhdGRU9RypWlP0=',
  'icons/icon-192.png': 'sha256-11WYaHsBSz2Ml6mJxI39Dg+xnVp4FRF69KqS7e/GeD8=',
  'css/style.css': 'sha256-ms+P2RDrgCZr3yJ8OPLybtfiJFN8JbSQJvaxPITvdWs=',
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
  'js/looks.js': 'sha256-8M18jjks7CXCCg6QqLn6snxT52MEdH3SY8wursww1lk=',
  'js/terrain.js': 'sha256-iTDof+crSOYp7nHrKuGKEpqU+GHgfmNmC68gzPGIhWA=',
  'js/labels.js': 'sha256-1VOFxA5Pxi+IG4jbvpoA12nIHT1BSRx9YKSsrBrtJ3I=',
  'js/lifts.js': 'sha256-lOjB50TPJJCCXn2754psvSDwHKRQXAV9dLHmND0B6OY=',
  'js/piste.js': 'sha256-SN7yTE5YdhV6K8MZJwosgeKfNTNr9iQZmYYM0PdTNsc=',
  'js/groom.js': 'sha256-MGopBRd/K5mQtOyWFg3MlVhTXsgo27bSHGwGaxA2qC4=',
  'js/avalanche.js': 'sha256-xA83B6HogVVjkawLQPf5yvd8M9HAQjLbTKRb9RATAvc=',
  'js/game.js': 'sha256-Iqj3oYf3ucXp4S88ut8r+EAbDW+F6xOrhxj3sSbZY3U=',
  'js/main.js': 'sha256-MbLVJWJInRYfhEGruMWybjXtTAJBRj+P0S784vhacWg=',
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
