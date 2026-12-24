'use strict';
const test = require('node:test'), assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');

const PORT = 20000 + (process.pid % 20000), URL_ = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ski-saves-'));
let child;
test.before(() => new Promise((ok, fail) => {
  child = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PORT, HOST: '127.0.0.1', SAVES_DIR: dir } });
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
  assert.equal((await put('ABCDEFGH34', 'a', { save: {} })).status, 500);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"id":"ABC');
});

test('asking for one resort sends it only when it is newer', async () => {
  const { updatedAt } = await (await put('ABCDEFGH78', 'a', { save: { day: 1 } })).json(), ask = async (q) => (await fetch(`${URL_}/api/players/ABCDEFGH78/${q}`)).json();
  assert.deepEqual(await ask('a?have=' + updatedAt), { updatedAt });
  assert.equal((await ask('a?have=1')).save.day, 1);
  assert.deepEqual(await ask('b?have=1'), { updatedAt: null });
});

// a device: the game's own save and sync code, with a storage of its own
function device() {
  const store = new Map(), src = fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8');
  const Game = { map: { key: 'a' }, day: 1, serialize: () => ({ day: Game.day }) };
  return vm.runInNewContext(src.slice(src.indexOf('const Save = {')) + ';({ Save, Cloud, Game })', {
    Game, UI: { toast() {} }, window: { SKI_MAPS: { a: {}, b: {} } }, location: { protocol: 'file:' }, fetch, AbortSignal, crypto, URL, setTimeout, clearTimeout,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
  });
}
test('two devices keep in step, and neither replaces what was played on the other without asking', async () => {
  const pc = device(), phone = device(), days = async (d) => (await get(d.Cloud.id())).resorts.a.save.day;
  const play = (d, day) => { d.Game.day = day; d.Save.write(true); return d.Cloud.flush('a'); };
  pc.Cloud.setServer(URL_); await pc.Cloud.sync();
  pc.Save.set(pc.Save.key('b'), { day: 3 }); pc.Save.changed('b'); await pc.Cloud.push('b'); await play(pc, 5);
  // the phone was played on its own until now, and an older version of the game marked its save to overwrite the server's
  phone.Game.day = 9; phone.Save.write(); phone.Save.setMeta('a', { ...phone.Save.meta('a'), force: true });
  phone.Cloud.link(pc.Cloud.id(), URL_);
  const { conflicts } = await phone.Cloud.sync();
  assert.equal(conflicts.a.save.day, 5); assert.equal(phone.Save.read('a').day, 9); assert.equal(await days(pc), 5);
  assert.equal(phone.Save.read('b').day, 3); assert.equal(conflicts.b, undefined);
  phone.Cloud.keepLocal('a', conflicts.a.updatedAt); await phone.Cloud.flush('a');
  assert.equal(await days(pc), 9);
  // the PC comes back to the front: the phone went on, and then the other way round
  const there = await pc.Cloud.newer('a');
  assert.equal(there.save.day, 9); assert.equal(pc.Save.meta('a').rev, pc.Save.meta('a').pushed);
  pc.Cloud.take('a', there); assert.equal(await pc.Cloud.newer('a'), null);
  await play(pc, 10); assert.equal((await phone.Cloud.newer('a')).save.day, 10);
  // both went on: the later upload is refused, and the player is asked
  let asked = 0; phone.Cloud.onConflict = () => asked++;
  await play(phone, 11); assert.equal(asked, 1); assert.equal(await days(pc), 10);
  // a game that stands still isn't uploaded again
  const { rev } = pc.Save.meta('a'); pc.Save.write(); pc.Save.write(true); assert.equal(pc.Save.meta('a').rev, rev);
});
test('a new game or a loaded file replaces the progress that was given up, not what another device played since', async () => {
  const pc = device(), phone = device(), there = async () => (await get(pc.Cloud.id())).resorts.a, play = (d, day) => { d.Game.day = day; d.Save.write(true); return d.Cloud.flush('a'); };
  pc.Cloud.setServer(URL_); await pc.Cloud.sync(); await play(pc, 5);
  phone.Cloud.link(pc.Cloud.id(), URL_); await phone.Cloud.sync();
  // in reach of the server: gone there at once, and the new game takes its place
  pc.Save.clear('a'); while (pc.Save.meta('a').syncedAt) await new Promise((r) => setTimeout(r, 5));
  assert.equal(await there(), undefined); await play(pc, 1); assert.equal((await there()).save.day, 1);
  phone.Cloud.take('a', await there()); await play(phone, 2);
  // out of reach, while the phone plays on: the new game waits for an answer
  pc.Cloud.take('a', await there()); pc.Cloud.setServer('http://127.0.0.1:1'); pc.Save.clear('a'); await play(pc, 1); await play(phone, 3);
  pc.Cloud.setServer(URL_); const { conflicts } = await pc.Cloud.sync(); assert.equal(conflicts.a.save.day, 3); assert.equal((await there()).save.day, 3);
  pc.Cloud.keepLocal('a', conflicts.a.updatedAt); await pc.Cloud.flush('a'); assert.equal((await there()).save.day, 1);
  // a file loaded on the phone, which doesn't know of that yet
  let asked = 0; phone.Cloud.onConflict = () => asked++;
  phone.Save.importData({ resort: 'a', save: { day: 20 } }); await phone.Cloud.flush('a'); assert.equal(asked, 1); assert.equal((await there()).save.day, 1);
  phone.Cloud.take('a', await there()); phone.Save.importData({ resort: 'a', save: { day: 20 } }); await phone.Cloud.flush('a'); assert.equal((await there()).save.day, 20);
});
