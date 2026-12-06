/**
 * Final Fantasy V API
 * API REST com os dados de Final Fantasy V (jobs, personagens, magias,
 * equipamentos, itens, monstros e habilidades), em português e inglês.
 *
 * Também serve a página inicial (public/), a Wiki (wiki/) e o
 * roguelike de demonstração (public/roguelike/).
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { load, norm, slug, matches, displayName, isRealImage, IMAGES_DIR, JSON_DIR } = require('./lib/data');
const pkg = require('./package.json');

const app = express();
const PORT = process.env.PORT || 3000;
const db = load();
const { raw, collections: C } = db;

// =============================================
// MIDDLEWARE
// =============================================
app.disable('x-powered-by');
app.use(cors());
app.use(express.json());

if (process.env.NODE_ENV !== 'test') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// Cache leve para respostas da API (os dados são estáticos)
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'public, max-age=300');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/wiki', express.static(path.join(__dirname, 'wiki')));
app.use('/data', express.static(JSON_DIR));
app.use('/img', express.static(IMAGES_DIR));

// =============================================
// HELPERS
// =============================================
const notFound = (res, message, extra = {}) => res.status(404).json({ error: message, ...extra });

const toNumber = (value) => {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Aplica ?sort, ?order, ?limit e ?offset a uma lista.
 * sort aceita qualquer campo numérico ou "name".
 */
function listResponse(req, list, extra = {}) {
  let result = list;
  const { sort, order } = req.query;
  if (sort) {
    const dir = order === 'desc' ? -1 : 1;
    const value = (r) => (sort === 'name' ? norm(displayName(r, 'en')) : r[sort]);
    result = [...result].sort((a, b) => {
      const va = value(a); const vb = value(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });
  }
  const total = result.length;
  const offset = Math.max(0, toNumber(req.query.offset) || 0);
  const limitParam = toNumber(req.query.limit);
  const limit = limitParam === undefined ? total : Math.max(0, Math.min(limitParam, 500));
  const page = result.slice(offset, offset + limit);
  return { total, count: page.length, offset, limit, ...extra, results: page };
}

/** Filtros comuns por texto, aplicados quando o parâmetro existe. */
function textFilter(list, query, fields) {
  if (!query) return list;
  const q = norm(query);
  return list.filter((r) => fields.some((f) => matches(r[f], q)));
}

function rangeFilter(list, req, field, minKey = `min_${field}`, maxKey = `max_${field}`) {
  const min = toNumber(req.query[minKey]);
  const max = toNumber(req.query[maxKey]);
  return list.filter((r) => (min === undefined || (r[field] ?? -Infinity) >= min)
    && (max === undefined || (r[field] ?? Infinity) <= max));
}

const imageUrl = (imageId) => (imageId ? `/api/images/id/${imageId}` : null);

/** Encontra um job por id (job_002), slug (knight, cavaleiro) ou nome. */
function findJob(key) {
  const k = norm(key);
  return C.jobs.find((j) => j.id === key || slug(j.name_en) === slug(key) || slug(j.name) === slug(key)
    || norm(j.name_en) === k || norm(j.name) === k);
}

function findCharacter(key) {
  const k = slug(key);
  return C.characters.find((c) => c.id === key || slug(c.name) === k
    || slug(c.name.split(' ')[0]) === k || slug(c.nickname) === k);
}

const jobAbilities = (job) => C.abilities.filter((a) => a.source_en === job.name_en || a.job_en === job.name_en
  || (job.id === 'job_001' && a.source_en === 'Default'));

const jobEquipment = (job) => C.equipment.filter((e) => Array.isArray(e.jobs)
  && (e.jobs.includes(job.name_en) || e.jobs.includes('All')));

// =============================================
// DOCUMENTAÇÃO
// =============================================
const endpoints = {
  meta: {
    docs: 'GET /api',
    health: 'GET /api/health',
    stats: 'GET /api/stats',
    by_id: 'GET /api/id/:id',
    random: 'GET /api/random/:type (jobs, characters, spells, equipment, items, monsters, abilities)',
    search: 'GET /api/search?q=termo&type=jobs|characters|npcs|monsters|bosses|magic|equipment|items|abilities&limit=20'
  },
  jobs: {
    list: 'GET /api/jobs?crystal=&q=',
    single: 'GET /api/jobs/:id  (job_002, knight, cavaleiro)',
    by_crystal: 'GET /api/jobs/crystal/:crystal  (vento|wind, agua|water, fogo|fire, terra|earth, gba)',
    abilities: 'GET /api/jobs/:id/abilities',
    equipment: 'GET /api/jobs/:id/equipment'
  },
  characters: {
    list: 'GET /api/characters',
    single: 'GET /api/characters/:id  (char_001, bartz)',
    npcs: 'GET /api/characters/npcs',
    npc: 'GET /api/characters/npcs/:id'
  },
  magic: {
    overview: 'GET /api/magic',
    all: 'GET /api/magic/all?school=&q=&min_mp_cost=&max_mp_cost=&level=',
    school: 'GET /api/magic/:school  (white, black, time, summon, blue, song, terrain)',
    spell: 'GET /api/magic/spell/:id'
  },
  equipment: {
    overview: 'GET /api/equipment',
    all: 'GET /api/equipment/all?category=weapon|armor|legendary&type=&job=&q=&min_attack=&min_defense=&sort=attack&order=desc',
    weapons: 'GET /api/equipment/weapons',
    weapons_by_type: 'GET /api/equipment/weapons/:type',
    armor: 'GET /api/equipment/armor',
    armor_by_type: 'GET /api/equipment/armor/:type  (shields, helmets, armor_body, accessories)',
    legendary: 'GET /api/equipment/legendary',
    single: 'GET /api/equipment/item/:id'
  },
  items: {
    overview: 'GET /api/items',
    all: 'GET /api/items/all?category=&q=',
    category: 'GET /api/items/:category  (recovery, offensive|battle, stat|boosters, key, elemental, rare)',
    single: 'GET /api/items/:id'
  },
  monsters: {
    overview: 'GET /api/monsters',
    all: 'GET /api/monsters/all?world=1&kind=enemy|boss|summon|special&q=&weakness=&location=&min_level=&max_level=&min_hp=&max_hp=&sort=hp&order=desc&limit=20&offset=0',
    by_world: 'GET /api/monsters/world/:number',
    bosses: 'GET /api/monsters/bosses',
    bosses_by_world: 'GET /api/monsters/bosses/world/:number  (1, 2, 3, optional)',
    notable: 'GET /api/monsters/notable',
    summons: 'GET /api/monsters/summons',
    special: 'GET /api/monsters/special',
    single: 'GET /api/monsters/:id'
  },
  abilities: {
    overview: 'GET /api/abilities',
    all: 'GET /api/abilities/all?category=&q=&job=&max_abp_cost=',
    command: 'GET /api/abilities/command',
    support: 'GET /api/abilities/support',
    innate: 'GET /api/abilities/innate',
    by_job: 'GET /api/abilities/job/:job',
    single: 'GET /api/abilities/:id'
  },
  images: {
    serve: 'GET /api/images/:folder/:filename',
    list: 'GET /api/images/list',
    by_id: 'GET /api/images/id/:image_id',
    map: 'GET /api/images/map'
  }
};

const totals = () => ({
  jobs: C.jobs.length,
  characters: C.characters.length,
  npcs: C.npcs.length,
  spells: C.spells.length,
  spells_by_school: Object.fromEntries(Object.keys(db.schools)
    .map((s) => [s, C.spells.filter((x) => x.school === s).length])),
  equipment: C.equipment.length,
  weapons: C.equipment.filter((e) => e.category === 'weapon').length,
  armor: C.equipment.filter((e) => e.category === 'armor').length,
  legendary_weapons: C.equipment.filter((e) => e.category === 'legendary').length,
  items: C.items.length,
  monsters: C.monsters.length,
  regular_enemies: C.monsters.filter((m) => m.kind === 'enemy').length,
  bosses: C.monsters.filter((m) => m.kind === 'boss').length,
  abilities: C.abilities.length
});

const docs = (req, res) => res.json({
  name: 'Final Fantasy V API',
  version: pkg.version,
  description: 'API REST com os dados de Final Fantasy V, em português e inglês',
  conventions: {
    pagination: '?limit=N&offset=N nas rotas de lista (/all, /search)',
    sorting: '?sort=campo&order=asc|desc nas rotas /all',
    search: 'buscas ignoram maiúsculas e acentos e consideram nomes em pt-BR e en'
  },
  total_records: totals(),
  endpoints,
  static_files: {
    home: 'GET / (página inicial)',
    wiki: 'GET /wiki/',
    roguelike: 'GET /roguelike/',
    data: 'GET /data/:file (JSON bruto)',
    images: 'GET /img/:path (imagem bruta)'
  },
  credits: { game: 'Final Fantasy V © Square Enix', api: 'Dados compilados pela comunidade' }
});

app.get('/api', docs);
app.get('/api/docs', docs);

app.get('/api/health', (req, res) => res.json({ status: 'ok', version: pkg.version, uptime_s: Math.round(process.uptime()) }));

app.get('/api/stats', (req, res) => {
  const monsters = C.monsters.filter((m) => typeof m.hp === 'number');
  const top = (list, field, n = 5) => [...list].filter((r) => typeof r[field] === 'number')
    .sort((a, b) => b[field] - a[field]).slice(0, n)
    .map((r) => ({ id: r.id, name: displayName(r, 'en'), [field]: r[field] }));
  const weakness = {};
  C.monsters.forEach((m) => {
    const w = m.weakness?.en;
    if (!w || w === 'None') return;
    w.split(/[,/]/).map((s) => s.trim()).filter(Boolean).forEach((el) => { weakness[el] = (weakness[el] || 0) + 1; });
  });
  res.json({
    totals: totals(),
    monsters: {
      highest_hp: top(monsters, 'hp'),
      highest_level: top(monsters, 'level'),
      most_gil: top(monsters, 'gil'),
      weakness_count: Object.fromEntries(Object.entries(weakness).sort((a, b) => b[1] - a[1]))
    },
    equipment: {
      strongest_weapons: top(C.equipment.filter((e) => e.category !== 'armor'), 'attack'),
      best_defense: top(C.equipment, 'defense')
    },
    spells: { most_expensive: top(C.spells, 'mp_cost') }
  });
});

app.get('/api/id/:id', (req, res) => {
  const entry = db.index.get(req.params.id);
  if (!entry) return notFound(res, 'ID não encontrado', { id: req.params.id });
  res.json({ type: entry.type, ...entry.record, image_url: imageUrl(entry.record.image_id) });
});

app.get('/api/random/:type?', (req, res) => {
  const type = req.params.type || 'monsters';
  const list = C[type] || C[`${type}s`];
  if (!list) return notFound(res, 'Tipo inválido', { available: Object.keys(C) });
  const count = Math.min(Math.max(toNumber(req.query.count) || 1, 1), 50);
  const picks = [...list].sort(() => Math.random() - 0.5).slice(0, count);
  res.json(count === 1 ? picks[0] : { count: picks.length, results: picks });
});

// =============================================
// JOBS
// =============================================
const CRYSTALS = {
  vento: 'Wind', wind: 'Wind', agua: 'Water', water: 'Water', fogo: 'Fire', fire: 'Fire',
  terra: 'Earth', earth: 'Earth', padrao: 'Default', default: 'Default', gba: 'GBA Exclusive'
};
const filterCrystal = (list, crystal) => {
  const k = norm(crystal);
  const en = CRYSTALS[k] || CRYSTALS[k.split(' ')[0]];
  return list.filter((j) => (en ? j.crystal_en === en : norm(j.crystal).includes(k) || norm(j.crystal_en).includes(k)));
};

app.get('/api/jobs', (req, res) => {
  let list = C.jobs;
  if (req.query.crystal) list = filterCrystal(list, req.query.crystal);
  list = textFilter(list, req.query.q || req.query.name, ['name', 'name_en', 'name_jp']);
  res.json({ total: list.length, jobs: list });
});

app.get('/api/jobs/crystal/:crystal', (req, res) => {
  const list = filterCrystal(C.jobs, req.params.crystal);
  if (!list.length) {
    return notFound(res, 'Nenhum job encontrado para este cristal', {
      crystal: req.params.crystal,
      available_crystals: ['vento/wind', 'agua/water', 'fogo/fire', 'terra/earth', 'padrao/default', 'gba']
    });
  }
  res.json({ crystal: req.params.crystal, total: list.length, jobs: list });
});

app.get('/api/jobs/:id', (req, res) => {
  const job = findJob(req.params.id);
  if (!job) return notFound(res, 'Job não encontrado', { id: req.params.id, valid_format: 'job_XXX, nome em inglês ou português (ex: job_002, knight, cavaleiro)' });
  res.json({ ...job, image_url: imageUrl(job.image_id) });
});

app.get('/api/jobs/:id/abilities', (req, res) => {
  const job = findJob(req.params.id);
  if (!job) return notFound(res, 'Job não encontrado', { id: req.params.id });
  const list = jobAbilities(job);
  res.json({ job: { id: job.id, name: job.name, name_en: job.name_en }, total: list.length, abilities: list });
});

app.get('/api/jobs/:id/equipment', (req, res) => {
  const job = findJob(req.params.id);
  if (!job) return notFound(res, 'Job não encontrado', { id: req.params.id });
  const list = jobEquipment(job);
  res.json({ job: { id: job.id, name: job.name, name_en: job.name_en }, total: list.length, equipment: list });
});

// =============================================
// CHARACTERS
// =============================================
app.get('/api/characters', (req, res) => {
  res.json({ total: C.characters.length, characters: C.characters });
});

app.get('/api/characters/npcs', (req, res) => {
  res.json({ total: C.npcs.length, npcs: C.npcs });
});

app.get('/api/characters/npcs/:id', (req, res) => {
  const npc = C.npcs.find((n) => n.id === req.params.id || slug(n.name_en || n.name) === slug(req.params.id));
  if (!npc) return notFound(res, 'NPC não encontrado', { id: req.params.id });
  res.json({ ...npc, image_url: imageUrl(npc.image_id) });
});

app.get('/api/characters/:id', (req, res) => {
  const char = findCharacter(req.params.id);
  if (!char) return notFound(res, 'Personagem não encontrado', { id: req.params.id });
  res.json({ ...char, image_url: imageUrl(char.image_id) });
});

// =============================================
// MAGIC
// =============================================
app.get('/api/magic', (req, res) => {
  res.json({
    metadata: raw.magic.metadata,
    total: C.spells.length,
    schools: Object.fromEntries(Object.entries(db.schools).map(([id, s]) => [s.key, {
      id,
      label: s.label,
      total: C.spells.filter((x) => x.school === id).length,
      endpoint: `/api/magic/${id}`
    }]))
  });
});

app.get('/api/magic/all', (req, res) => {
  let list = C.spells;
  if (req.query.school) {
    const school = db.schoolAlias[norm(req.query.school)];
    list = list.filter((s) => s.school === school);
  }
  if (req.query.level) list = list.filter((s) => s.level === toNumber(req.query.level));
  list = textFilter(list, req.query.q, ['name', 'effect']);
  list = rangeFilter(list, req, 'mp_cost');
  res.json(listResponse(req, list));
});

app.get('/api/magic/spell/:id', (req, res) => {
  const spell = C.spells.find((s) => s.id === req.params.id)
    || C.spells.find((s) => slug(s.name?.en) === slug(req.params.id) || slug(s.name?.['pt-BR']) === slug(req.params.id));
  if (!spell) return notFound(res, 'Magia não encontrada', { id: req.params.id });
  const school = db.schools[spell.school];
  res.json({ ...spell, school_label: school.label, school_description: raw.magic[school.key].description });
});

app.get('/api/magic/:school', (req, res) => {
  const school = db.schoolAlias[norm(req.params.school)];
  if (!school) return notFound(res, 'Escola de magia não encontrada', { requested: req.params.school, available: Object.keys(db.schools) });
  res.json(raw.magic[db.schools[school].key]);
});

// =============================================
// EQUIPMENT
// =============================================
app.get('/api/equipment', (req, res) => {
  res.json({
    total: C.equipment.length,
    weapons: { types: db.weaponTypes, total: C.equipment.filter((e) => e.category === 'weapon').length, endpoint: '/api/equipment/weapons' },
    armor: { types: db.armorTypes, total: C.equipment.filter((e) => e.category === 'armor').length, endpoint: '/api/equipment/armor' },
    legendary: { total: C.equipment.filter((e) => e.category === 'legendary').length, endpoint: '/api/equipment/legendary' },
    search: '/api/equipment/all'
  });
});

app.get('/api/equipment/all', (req, res) => {
  let list = C.equipment;
  if (req.query.category) list = list.filter((e) => e.category === req.query.category);
  if (req.query.type) list = list.filter((e) => e.type === req.query.type);
  if (req.query.job) {
    const job = findJob(req.query.job);
    const name = job ? job.name_en : req.query.job;
    list = list.filter((e) => Array.isArray(e.jobs) && (e.jobs.includes(name) || e.jobs.includes('All')));
  }
  list = textFilter(list, req.query.q, ['name', 'element', 'special']);
  ['attack', 'defense', 'evasion', 'magic_defense', 'price'].forEach((f) => { list = rangeFilter(list, req, f); });
  res.json(listResponse(req, list));
});

const groupResponse = (group, types, totalKey, typesKey, listKey) => {
  const result = {};
  let total = 0;
  types.forEach((type) => {
    result[type] = { description: group[type].description, total: group[type].items.length, items: group[type].items };
    total += group[type].items.length;
  });
  return { [totalKey]: total, [typesKey]: types, [listKey]: result };
};

app.get('/api/equipment/weapons', (req, res) => {
  res.json(groupResponse(raw.equipment.weapons, db.weaponTypes, 'total_weapons', 'weapon_types', 'weapons'));
});

app.get('/api/equipment/weapons/:type', (req, res) => {
  const weapons = raw.equipment.weapons[req.params.type];
  if (!weapons?.items) return notFound(res, 'Tipo de arma não encontrado', { requested: req.params.type, available_types: db.weaponTypes });
  res.json(weapons);
});

app.get('/api/equipment/armor', (req, res) => {
  res.json(groupResponse(raw.equipment.armor, db.armorTypes, 'total_armor', 'armor_types', 'armor'));
});

const ARMOR_ALIAS = { body: 'armor_body', shield: 'shields', helmet: 'helmets', accessory: 'accessories' };
app.get('/api/equipment/armor/:type', (req, res) => {
  const armor = raw.equipment.armor[ARMOR_ALIAS[req.params.type] || req.params.type];
  if (!armor?.items) return notFound(res, 'Tipo de armadura não encontrado', { requested: req.params.type, available_types: db.armorTypes });
  res.json(armor);
});

app.get('/api/equipment/legendary', (req, res) => res.json(raw.equipment.legendary_weapons));

['shields', 'helmets', 'accessories'].forEach((type) => {
  app.get(`/api/equipment/${type}`, (req, res) => res.json(raw.equipment.armor[type]));
});

app.get('/api/equipment/item/:id', (req, res) => {
  const item = C.equipment.find((e) => e.id === req.params.id)
    || C.equipment.find((e) => slug(e.name?.en) === slug(req.params.id) || slug(e.name?.['pt-BR']) === slug(req.params.id));
  if (!item) return notFound(res, 'Equipamento não encontrado', { id: req.params.id });
  res.json(item);
});

// =============================================
// ITEMS
// =============================================
app.get('/api/items', (req, res) => {
  res.json({
    metadata: raw.items.metadata,
    total: C.items.length,
    categories: Object.fromEntries(Object.entries(db.itemCategories).map(([id, key]) => [id, {
      total: raw.items[key].items.length,
      description: raw.items[key].description,
      endpoint: `/api/items/${id}`
    }])),
    search: '/api/items/all'
  });
});

app.get('/api/items/all', (req, res) => {
  let list = C.items;
  if (req.query.category) {
    const cat = db.itemAlias[req.query.category] || req.query.category;
    list = list.filter((i) => i.category === cat);
  }
  list = textFilter(list, req.query.q, ['name', 'effect']);
  list = rangeFilter(list, req, 'price');
  res.json(listResponse(req, list));
});

app.get('/api/items/:category', (req, res) => {
  const key = req.params.category;
  const category = db.itemAlias[key] || key;
  if (db.itemCategories[category]) return res.json(raw.items[db.itemCategories[category]]);
  const item = C.items.find((i) => i.id === key)
    || C.items.find((i) => slug(i.name?.en) === slug(key) || slug(i.name?.['pt-BR']) === slug(key));
  if (item) return res.json(item);
  notFound(res, 'Categoria ou item não encontrado', {
    requested: key,
    available_categories: [...Object.keys(db.itemCategories), ...Object.keys(db.itemAlias)]
  });
});

// =============================================
// MONSTERS
// =============================================
app.get('/api/monsters', (req, res) => {
  res.json({
    metadata: raw.monsters.metadata,
    total: C.monsters.length,
    categories: {
      regular_enemies: { worlds: [1, 2, 3], endpoint: '/api/monsters/world/:number' },
      bosses: { total: C.monsters.filter((m) => m.kind === 'boss').length, endpoint: '/api/monsters/bosses' },
      summons: { endpoint: '/api/monsters/summons' },
      special: { endpoint: '/api/monsters/special' },
      notable: { endpoint: '/api/monsters/notable' }
    },
    search: '/api/monsters/all'
  });
});

app.get('/api/monsters/all', (req, res) => {
  let list = C.monsters;
  if (req.query.world) list = list.filter((m) => m.world === toNumber(req.query.world));
  if (req.query.kind) list = list.filter((m) => m.kind === req.query.kind);
  list = textFilter(list, req.query.q, ['name']);
  list = textFilter(list, req.query.weakness, ['weakness']);
  list = textFilter(list, req.query.location, ['location']);
  ['level', 'hp', 'exp', 'gil'].forEach((f) => { list = rangeFilter(list, req, f); });
  res.json(listResponse(req, list));
});

const WORLD_KEYS = { 1: 'world_one', 2: 'world_two', 3: 'world_three' };

app.get('/api/monsters/world/:world', (req, res) => {
  const key = WORLD_KEYS[req.params.world];
  if (!key) return notFound(res, 'Mundo não encontrado', { requested: req.params.world, available_worlds: ['1', '2', '3'] });
  const monsters = raw.monsters[`${key}_enemies`];
  res.json({ world: Number(req.params.world), total: monsters.length, monsters });
});

app.get('/api/monsters/bosses', (req, res) => res.json(raw.monsters.bosses));

app.get('/api/monsters/bosses/world/:world', (req, res) => {
  const w = req.params.world;
  const key = WORLD_KEYS[w] ? `${WORLD_KEYS[w]}_bosses` : `${w}_bosses`;
  const bosses = raw.monsters.bosses[key];
  if (!Array.isArray(bosses)) return notFound(res, 'Bosses não encontrados para este mundo', { requested: w, available: ['1', '2', '3', 'optional'] });
  res.json({ world: toNumber(w) ?? w, total: bosses.length, bosses });
});

app.get('/api/monsters/notable', (req, res) => res.json(raw.monsters.notable_monsters));

app.get('/api/monsters/summons', (req, res) => {
  res.json({ total: raw.monsters.summons.length, summons: raw.monsters.summons });
});

app.get('/api/monsters/special', (req, res) => {
  const special = raw.monsters.special_monsters;
  res.json({ description: special.description, total: special.items.length, monsters: special.items });
});

app.get('/api/monsters/:id', (req, res) => {
  const m = C.monsters.find((x) => x.id === req.params.id)
    || C.monsters.find((x) => slug(x.name?.en) === slug(req.params.id));
  if (!m) return notFound(res, 'Monstro não encontrado', { id: req.params.id });
  res.json({ ...m, image_url: imageUrl(m.image_id) });
});

// =============================================
// ABILITIES
// =============================================
app.get('/api/abilities', (req, res) => {
  const categories = {};
  Object.entries(db.abilityGroups).forEach(([id, key]) => {
    categories[id] = { total: raw.abilities[key].abilities.length, endpoint: `/api/abilities/${id}` };
  });
  res.json({ metadata: raw.abilities.metadata, total: C.abilities.length, categories, search: '/api/abilities/all' });
});

app.get('/api/abilities/all', (req, res) => {
  let list = C.abilities;
  if (req.query.category) list = list.filter((a) => a.category === req.query.category);
  if (req.query.job) {
    const job = findJob(req.query.job);
    list = job ? list.filter((a) => jobAbilities(job).includes(a)) : [];
  }
  list = textFilter(list, req.query.q, ['name', 'name_en', 'description', 'description_en']);
  list = rangeFilter(list, req, 'abp_cost');
  res.json(listResponse(req, list));
});

app.get('/api/abilities/command', (req, res) => res.json(raw.abilities.command_abilities));
app.get('/api/abilities/support', (req, res) => res.json(raw.abilities.support_abilities));
app.get('/api/abilities/innate', (req, res) => res.json(raw.abilities.job_innate_abilities));

app.get('/api/abilities/job/:job', (req, res) => {
  const job = findJob(req.params.job);
  if (!job) return notFound(res, 'Job não encontrado', { job: req.params.job });
  const list = jobAbilities(job);
  res.json({ job: { id: job.id, name: job.name, name_en: job.name_en }, total: list.length, abilities: list });
});

app.get('/api/abilities/:id', (req, res) => {
  const a = C.abilities.find((x) => x.id === req.params.id)
    || C.abilities.find((x) => slug(x.name_en) === slug(req.params.id) || slug(x.name) === slug(req.params.id));
  if (!a) return notFound(res, 'Habilidade não encontrada', { id: req.params.id });
  res.json(a);
});

// =============================================
// IMAGES
// =============================================
app.use('/api/images', express.static(IMAGES_DIR));

app.get('/api/images/list', (req, res) => {
  const result = {};
  const listDir = (dir, obj) => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        obj[entry.name] = {};
        listDir(full, obj[entry.name]);
      } else if (/\.(png|gif)$/i.test(entry.name) && isRealImage(full)) {
        obj[entry.name.replace(/\.[^.]+$/, '')] = `/api/images/${path.relative(IMAGES_DIR, full).split(path.sep).join('/')}`;
      }
    });
  };
  listDir(IMAGES_DIR, result);
  res.json({ base_url: '/api/images/', images: result });
});

/** Resolve um image_id: mapa explícito, depois arquivos na raiz e em images/monsters. */
function resolveImage(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  const candidates = [];
  if (raw.imageMap[id]) candidates.push(path.join(IMAGES_DIR, raw.imageMap[id]));
  ['', 'monsters'].forEach((sub) => {
    const dir = path.join(IMAGES_DIR, sub);
    ['png', 'gif'].forEach((ext) => candidates.push(path.join(dir, `${id}.${ext}`)));
    try {
      fs.readdirSync(dir).filter((f) => f.startsWith(`${id}_`)).forEach((f) => candidates.push(path.join(dir, f)));
    } catch { /* pasta ausente */ }
  });
  return candidates.find((file) => fs.existsSync(file) && fs.statSync(file).isFile() && isRealImage(file)) || null;
}

app.get('/api/images/id/:imageId', (req, res) => {
  const filePath = resolveImage(req.params.imageId);
  if (!filePath) {
    return notFound(res, 'Imagem não encontrada', {
      image_id: req.params.imageId,
      hint: 'Use GET /api/images/list para listar as imagens disponíveis, ou GET /api/images/map para ver o mapa de image_id'
    });
  }
  res.sendFile(filePath);
});

app.get('/api/images/map', (req, res) => {
  const num = (id) => parseInt(id.replace(/\D/g, ''), 10) || 0;
  const sorted = Object.keys(raw.imageMap).sort((a, b) => num(a) - num(b));
  const map = {};
  sorted.forEach((id) => { map[id] = raw.imageMap[id] ? `/api/images/${raw.imageMap[id]}` : null; });
  res.json({
    base_url: '/api/images/',
    total_mapped: sorted.filter((id) => raw.imageMap[id]).length,
    total_missing: sorted.filter((id) => !raw.imageMap[id]).length,
    map
  });
});

// =============================================
// SEARCH
// =============================================
const SEARCH_GROUPS = {
  jobs: () => [C.jobs, ['name', 'name_en', 'name_jp']],
  characters: () => [C.characters, ['name', 'name_jp', 'nickname']],
  npcs: () => [C.npcs, ['name', 'name_en']],
  monsters: () => [C.monsters.filter((m) => m.kind !== 'boss'), ['name']],
  bosses: () => [C.monsters.filter((m) => m.kind === 'boss'), ['name']],
  spells: () => [C.spells, ['name']],
  weapons: () => [C.equipment.filter((e) => e.category !== 'armor'), ['name']],
  armor: () => [C.equipment.filter((e) => e.category === 'armor'), ['name']],
  items: () => [C.items, ['name']],
  abilities: () => [C.abilities, ['name', 'name_en']]
};
const TYPE_TO_GROUPS = {
  jobs: ['jobs'], characters: ['characters', 'npcs'], npcs: ['npcs'], monsters: ['monsters', 'bosses'],
  bosses: ['bosses'], magic: ['spells'], spells: ['spells'], equipment: ['weapons', 'armor'],
  weapons: ['weapons'], armor: ['armor'], items: ['items'], abilities: ['abilities']
};

app.get('/api/search', (req, res) => {
  const { q, type } = req.query;
  if (!q || !String(q).trim()) {
    return res.status(400).json({ error: 'Parâmetro "q" é obrigatório', example: '/api/search?q=bahamut' });
  }
  const groups = type ? TYPE_TO_GROUPS[type] : Object.keys(SEARCH_GROUPS);
  if (!groups) return res.status(400).json({ error: 'Tipo inválido', available_types: Object.keys(TYPE_TO_GROUPS) });
  const limit = toNumber(req.query.limit);
  const query = norm(q);
  const results = {};
  let total = 0;
  groups.forEach((g) => {
    const [list, fields] = SEARCH_GROUPS[g]();
    const found = list.filter((r) => fields.some((f) => matches(r[f], query)));
    total += found.length;
    results[g] = limit === undefined ? found : found.slice(0, limit);
  });
  res.json({ query: q, type_filter: type || 'all', total_results: total, results });
});

// =============================================
// 404 / ERROS
// =============================================
app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint não encontrado',
    path: req.path,
    method: req.method,
    documentation: 'Acesse /api para ver todos os endpoints disponíveis'
  });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Erro:', err);
  res.status(500).json({ error: 'Erro interno do servidor', message: err.message });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  Final Fantasy V API v${pkg.version}`);
    console.log(`  Início:    http://localhost:${PORT}/`);
    console.log(`  API:       http://localhost:${PORT}/api`);
    console.log(`  Wiki:      http://localhost:${PORT}/wiki/`);
    console.log(`  Roguelike: http://localhost:${PORT}/roguelike/\n`);
  });
}

module.exports = app;
