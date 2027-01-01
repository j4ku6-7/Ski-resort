// Lists the files the installed app needs, with their hashes, in sw.js: `node tools/app.js` after every change to the game
// (test/app.test.js fails if it was forgotten). Without it installed apps don't notice the new version. It also numbers the version, for the menu and the top bar.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f));

function stamped() {
  const page = ['index.html', 'garage.html'].flatMap((f) => [...read(f).toString().matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]));
  const files = new Set(['index.html', 'garage.html', ...page, ...JSON.parse(read('manifest.webmanifest')).icons.map((i) => i.src)]);
  const list = [...files].map((f) => `  '${f}': 'sha256-${crypto.createHash('sha256').update(read(f)).digest('base64')}',\n`).join('');
  return read('sw.js').toString().replace(/const FILES = \{[^}]*\}/, () => `const FILES = {\n${list}}`);
}
module.exports = stamped;
if (require.main === module) {
  // the version's number: how many changes were published, with this one
  const n = +require('child_process').spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: root }).stdout + 1, now = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  fs.writeFileSync(path.join(root, 'index.html'), read('index.html').toString().replace(/(<small id="version">)[^<]*/, `$1Version ${n} · ${now}`).replace(/(<small id="ver"[^>]*>)[^<]*/, `$1v${n}`));
  fs.writeFileSync(path.join(root, 'sw.js'), stamped());
}
