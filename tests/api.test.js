process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const app = require('../server');

let server;
let base;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const get = async (path) => {
  const res = await fetch(base + path);
  const type = res.headers.get('content-type') || '';
  return { status: res.status, type, body: type.includes('json') ? await res.json() : null };
};

test('home page, wiki and roguelike are served', async () => {
  for (const path of ['/', '/wiki/', '/roguelike/']) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.match(r.type, /html/);
  }
});

test('docs list endpoints and totals', async () => {
  const { status, body } = await get('/api');
  assert.equal(status, 200);
  assert.equal(body.total_records.jobs, 26);
  assert.equal(body.total_records.monsters, 360);
  assert.ok(body.endpoints.monsters.all);
});

const ok = [
  '/api/health', '/api/stats', '/api/jobs', '/api/jobs/job_002', '/api/jobs/knight', '/api/jobs/cavaleiro',
  '/api/jobs/crystal/wind', '/api/jobs/crystal/vento', '/api/jobs/knight/abilities', '/api/jobs/knight/equipment',
  '/api/characters', '/api/characters/bartz', '/api/characters/npcs', '/api/characters/npcs/npc_001',
  '/api/magic', '/api/magic/white', '/api/magic/song', '/api/magic/terrain', '/api/magic/all?school=black',
  '/api/magic/spell/spell_w001', '/api/equipment', '/api/equipment/weapons', '/api/equipment/weapons/swords',
  '/api/equipment/armor', '/api/equipment/armor/shields', '/api/equipment/legendary', '/api/equipment/all?job=knight',
  '/api/equipment/item/weapon_s001', '/api/items', '/api/items/recovery', '/api/items/battle', '/api/items/boosters',
  '/api/items/key', '/api/items/rare', '/api/items/item_r001', '/api/items/all?q=pocao', '/api/monsters',
  '/api/monsters/all?world=1&limit=5', '/api/monsters/world/2', '/api/monsters/bosses', '/api/monsters/bosses/world/optional',
  '/api/monsters/notable', '/api/monsters/summons', '/api/monsters/special', '/api/monsters/boss_001',
  '/api/abilities', '/api/abilities/command', '/api/abilities/support', '/api/abilities/innate',
  '/api/abilities/all?job=knight', '/api/abilities/job/thief', '/api/abilities/ability_c001',
  '/api/id/monster_004', '/api/random/monsters', '/api/search?q=bahamut', '/api/images/map', '/api/images/list'
];

test('every documented JSON endpoint answers 200', async () => {
  for (const path of ok) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(r.body, path);
  }
});

test('item categories that used to be broken now return data', async () => {
  assert.ok((await get('/api/items/battle')).body.items.length > 0);
  assert.ok((await get('/api/items/boosters')).body.items.length > 0);
});

test('filters, sorting and pagination', async () => {
  const { body } = await get('/api/monsters/all?kind=boss&sort=hp&order=desc&limit=3');
  assert.equal(body.count, 3);
  assert.ok(body.results[0].hp >= body.results[1].hp);
  const weapons = (await get('/api/equipment/all?category=weapon&min_attack=100')).body;
  assert.ok(weapons.results.every((w) => w.attack >= 100));
  const accents = (await get('/api/search?q=pocao&type=items')).body;
  assert.ok(accents.total_results > 0, 'search ignores accents');
});

test('unknown resources return 404 JSON', async () => {
  for (const path of ['/api/jobs/nope', '/api/monsters/nope', '/api/magic/nope', '/api/nope', '/api/images/id/monster_001']) {
    const r = await get(path);
    assert.equal(r.status, 404, path);
  }
  assert.equal((await get('/api/search')).status, 400);
});

test('image ids resolve to real image files', async () => {
  const res = await fetch(`${base}/api/images/id/img_char_001`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image/);
});
