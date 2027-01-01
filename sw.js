// The installed app's copy of the game (js/main.js registers it, on https only). Every file is kept on the device, so the
// game starts without a network. `node tools/app.js` writes the list below. A changed file changes this script, which is how
// a browser notices a new version; it then fetches the changed files only.
const FILES = {
  'index.html': 'sha256-AmwBI1X98qdm9H+RWZdyh05vBKvXnPu/OKkekYKflc4=',
  'garage.html': 'sha256-EYaEtRanis6L5lyhex5FbZWvgOP6X0jFcH7yEJU0MIU=',
  'manifest.webmanifest': 'sha256-npBDXK6Ii6GMkKeIBHFGJP8CPlnCSFhdGRU9RypWlP0=',
  'icons/icon-192.png': 'sha256-11WYaHsBSz2Ml6mJxI39Dg+xnVp4FRF69KqS7e/GeD8=',
  'css/style.css': 'sha256-prpHdCQScmYqZVTkIaBkDV6UYRJZnjxyG7A4sJWV3GM=',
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
  'js/looks.js': 'sha256-2X2bdmn7H3xt6UwxRukksxAyxNu8MMekD1NC/r1bOhM=',
  'js/terrain.js': 'sha256-4pcV1bq7W2Z9QpEZCHfmIDEgn+O/s8DEzC1+DXnbUoA=',
  'js/labels.js': 'sha256-1VOFxA5Pxi+IG4jbvpoA12nIHT1BSRx9YKSsrBrtJ3I=',
  'js/lifts.js': 'sha256-eGkZGIUfJfQLWggf2PqbC4GRcq6eKElKkbX+XmQogNY=',
  'js/piste.js': 'sha256-nr47NAZXy+LkC/8GqWdWys2kU0j3pSXgFpjYyfGb1VM=',
  'js/groom.js': 'sha256-3PsNJ9ej6iSQ/WN9AzUJ6TmR0D9laL6kryvqWEHGed4=',
  'js/wind.js': 'sha256-FV3r5StY4hH0u/TvUPMON/A2qJFFKzMxdX1/h2vbglQ=',
  'js/snow.js': 'sha256-eHLgY2H05s6eExiuG2Tk9e46JnxhSLK1GCzraJyUUHo=',
  'js/avalanche.js': 'sha256-fU4Z+GXBAciGfIX1Vsyt7jTpKSZP8itR1vTcZc0RyEE=',
  'js/game.js': 'sha256-6IR44UDnnJqoYqPs3J7V4RDF1tUkmjzo5OKzvz18cRM=',
  'js/main.js': 'sha256-mzNAk/7flJZU65WxB5vfpBt1IicAD4PoW3/2TkrCnxI=',
  'css/garage.css': 'sha256-yTeq7GtHn34ujC1H6b5G9YQ4gSkiQLebRBAJgACF57c=',
  'js/garage.js': 'sha256-zaK1MqVb1eTqkhrYFD4vwtjSpObidcVEr4UY3CYihs0=',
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
