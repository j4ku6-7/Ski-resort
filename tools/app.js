// Lists the files the installed app needs, with their hashes, in sw.js: `node tools/app.js` after every change to the game
// (test/app.test.js fails if it was forgotten). Without it installed apps don't notice the new version. The menu says when that was.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f));

function stamped() {
  const page = [...read('index.html').toString().matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const files = new Set(['index.html', ...page, ...JSON.parse(read('manifest.webmanifest')).icons.map((i) => i.src)]);
  const list = [...files].map((f) => `  '${f}': 'sha256-${crypto.createHash('sha256').update(read(f)).digest('base64')}',\n`).join('');
  return read('sw.js').toString().replace(/const FILES = \{[^}]*\}/, () => `const FILES = {\n${list}}`);
}
module.exports = stamped;
if (require.main === module) {
  const now = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  fs.writeFileSync(path.join(root, 'index.html'), read('index.html').toString().replace(/(<small id="version">)[^<]*/, `$1Version of ${now}`));
  fs.writeFileSync(path.join(root, 'sw.js'), stamped());
}
