'use strict';
const test = require('node:test'), assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const PORT = 20000 + (process.pid % 20000), URL_ = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ski-saves-'));
let child;
test.before(() => new Promise((ok, fail) => {
  child = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PORT, SAVES_DIR: dir } });
  child.stdout.once('data', ok); child.once('exit', () => fail(new Error('server did not start')));
}));
test.after(() => { child.kill(); fs.rmSync(dir, { recursive: true }); });

const put = (id, resort, body) => fetch(`${URL_}/api/players/${id}/${resort}`, { method: 'POST', body: JSON.stringify(body) });
const get = async (id) => (await fetch(`${URL_}/api/players/${id}`)).json();

test('a malformed address gets a 400 and the server lives on', async () => {
  assert.equal((await fetch(URL_ + '/%')).status, 400);
  assert.equal((await fetch(URL_ + '/api/ping')).status, 200);
});

test('resorts uploaded at the same time are all kept', async () => {
  const keys = ['a', 'b', 'c', 'd', 'e'], pad = 'x'.repeat(300000);
  const rs = await Promise.all(keys.map((k) => put('ABCDEFGH12', k, { save: { pad } })));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.deepEqual(Object.keys((await get('ABCDEFGH12')).resorts).sort(), keys);
});

test('an upload based on an old version is refused', async () => {
  const { updatedAt } = await (await put('ABCDEFGH56', 'a', { save: { day: 1 } })).json();
  assert.equal((await put('ABCDEFGH56', 'a', { base: updatedAt, save: { day: 2 } })).status, 200);
  assert.equal((await put('ABCDEFGH56', 'a', { base: updatedAt, save: { day: 3 } })).status, 409);
  assert.equal((await get('ABCDEFGH56')).resorts.a.save.day, 2);
});

test('a damaged save file is never overwritten', async () => {
  const f = path.join(dir, 'ABCDEFGH34.json');
  fs.writeFileSync(f, '{"id":"ABC');
  assert.equal((await fetch(`${URL_}/api/players/ABCDEFGH34`, { method: 'POST' })).status, 500);
  assert.equal((await put('ABCDEFGH34', 'a', { force: true, save: {} })).status, 500);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"id":"ABC');
});
