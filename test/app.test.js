'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');

test('the installed app knows the files of this version', () => {
  assert.ok(require('../tools/app.js')() === fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), 'the game changed: run `node tools/app.js`, or installed apps keep the old version');
});
