/**
 * Carrega os JSONs de json/ e monta índices achatados para a API.
 * Nenhum dado é alterado: os registros originais são reaproveitados
 * com alguns campos de contexto (categoria, mundo, escola...).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const JSON_DIR = path.join(ROOT, 'json');
const IMAGES_DIR = path.join(ROOT, 'images');

const read = (file) => JSON.parse(fs.readFileSync(path.join(JSON_DIR, file), 'utf8'));

/** Normaliza texto para busca: minúsculas e sem acentos. */
const norm = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .trim();

const slug = (value) => norm(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Todas as strings de um campo que pode ser texto ou {en, pt-BR}. */
const texts = (value) => {
  if (value == null) return [];
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (typeof value === 'object') return Object.values(value).flatMap(texts);
  return [];
};

const matches = (value, query) => texts(value).some((s) => norm(s).includes(query));

/** Nome legível em inglês/português, qualquer que seja o formato do registro. */
const displayName = (record, lang = 'pt-BR') => {
  if (!record) return null;
  const { name } = record;
  if (name && typeof name === 'object') return name[lang] || name['pt-BR'] || name.en;
  if (lang === 'en' && record.name_en) return record.name_en;
  return name;
};

function load() {
  const raw = {
    jobs: read('jobs.json'),
    characters: read('characters.json'),
    magic: read('magic.json'),
    equipment: read('equipment.json'),
    items: read('items.json'),
    monsters: read('monsters.json'),
    abilities: read('abilities.json'),
    imageMap: read('image_map.json').map
  };

  // ---------- Magias ----------
  const schools = {
    white: { key: 'white_magic', label: 'Magia Branca', aliases: ['branca'] },
    black: { key: 'black_magic', label: 'Magia Negra', aliases: ['negra'] },
    time: { key: 'time_magic', label: 'Magia do Tempo', aliases: ['tempo'] },
    summon: { key: 'summon_magic', label: 'Invocação', aliases: ['invocacao', 'summons'] },
    blue: { key: 'blue_magic', label: 'Magia Azul', aliases: ['azul'] },
    song: { key: 'bardsong', label: 'Canções (Bardo)', aliases: ['bardsong', 'songs', 'cancao', 'cancoes'] },
    terrain: { key: 'terrain', label: 'Terreno (Geomante)', aliases: ['geomancy', 'geomante', 'terreno'] }
  };
  const schoolAlias = {};
  Object.entries(schools).forEach(([id, s]) => {
    [id, s.key, ...s.aliases].forEach((a) => { schoolAlias[a] = id; });
  });
  const spells = Object.entries(schools).flatMap(([school, s]) =>
    (raw.magic[s.key]?.spells || []).map((spell) => ({ ...spell, school })));

  // ---------- Equipamentos ----------
  const equipment = [];
  const weaponTypes = Object.keys(raw.equipment.weapons).filter((k) => raw.equipment.weapons[k]?.items);
  const armorTypes = Object.keys(raw.equipment.armor).filter((k) => raw.equipment.armor[k]?.items);
  weaponTypes.forEach((type) => raw.equipment.weapons[type].items
    .forEach((item) => equipment.push({ ...item, category: 'weapon', type })));
  armorTypes.forEach((type) => raw.equipment.armor[type].items
    .forEach((item) => equipment.push({ ...item, category: 'armor', type })));
  (raw.equipment.legendary_weapons?.items || [])
    .forEach((item) => equipment.push({ ...item, category: 'legendary', type: slug(item.type || 'legendary') }));

  // ---------- Itens ----------
  const itemCategories = {
    recovery: 'recovery_items',
    offensive: 'offensive_items',
    stat: 'stat_items',
    key: 'key_items',
    elemental: 'elemental_items',
    rare: 'rare_items'
  };
  const itemAlias = { battle: 'offensive', boosters: 'stat', stat_boosters: 'stat', key_items: 'key' };
  const items = Object.entries(itemCategories).flatMap(([category, key]) =>
    (raw.items[key]?.items || []).map((item) => ({ ...item, category })));

  // ---------- Monstros ----------
  const worldKeys = { 1: 'world_one', 2: 'world_two', 3: 'world_three' };
  const monsters = [];
  Object.entries(worldKeys).forEach(([world, key]) => {
    (raw.monsters[`${key}_enemies`] || []).forEach((m) => monsters.push({ ...m, kind: 'enemy', world: Number(world) }));
  });
  Object.entries(raw.monsters.bosses).forEach(([group, list]) => {
    if (!Array.isArray(list)) return;
    const world = Object.entries(worldKeys).find(([, key]) => group === `${key}_bosses`);
    list.forEach((m) => monsters.push({ ...m, kind: 'boss', group, world: world ? Number(world[0]) : null }));
  });
  (raw.monsters.summons || []).forEach((m) => monsters.push({ ...m, kind: 'summon', world: null }));
  (raw.monsters.special_monsters?.items || []).forEach((m) => monsters.push({ ...m, kind: 'special', world: null }));

  // ---------- Habilidades ----------
  const abilityGroups = { command: 'command_abilities', support: 'support_abilities', innate: 'job_innate_abilities' };
  const abilities = Object.entries(abilityGroups).flatMap(([category, key]) =>
    (raw.abilities[key]?.abilities || []).map((a) => ({ ...a, category })));

  const jobs = raw.jobs.jobs;
  const characters = raw.characters.characters;
  const npcs = raw.characters.npcs;

  // ---------- Índice global por id ----------
  const index = new Map();
  const register = (type, list) => list.forEach((record) => { if (record.id) index.set(record.id, { type, record }); });
  register('job', jobs);
  register('character', characters);
  register('npc', npcs);
  register('spell', spells);
  register('equipment', equipment);
  register('item', items);
  register('monster', monsters);
  register('ability', abilities);

  const collections = { jobs, characters, npcs, spells, equipment, items, monsters, abilities };

  return {
    raw, collections, index, schools, schoolAlias, itemCategories, itemAlias,
    weaponTypes, armorTypes, abilityGroups, imagesDir: IMAGES_DIR
  };
}

/** Lê os primeiros bytes para não servir páginas HTML salvas com extensão de imagem. */
function isRealImage(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(8);
    fs.readSync(fd, buf, 0, 8, 0);
    fs.closeSync(fd);
    const sig = buf.toString('latin1');
    return sig.startsWith('GIF8') || sig.startsWith('\x89PNG') || (buf[0] === 0xff && buf[1] === 0xd8);
  } catch {
    return false;
  }
}

module.exports = { load, norm, slug, texts, matches, displayName, isRealImage, IMAGES_DIR, JSON_DIR };
