/* Data packs (docs/design/dm-kit.md "Data packs"): one standard JSON format for monsters, conditions and rules text, each with its licence.
   Pure part: validation (bounded, unknown fields dropped, nothing executable), search, and what a monster fills into the tracker.
   Built-in packs are redistributable ones we ship (src/pack-srd51.js, generated from packs/srd-5.1.pack.json); a DM's own packs are
   imported from a file and kept in this browser only (localStorage), never in a bag file. Format: docs/packs/FORMAT.md. */
export const PACK_FORMAT = 'pretty-dice-pack';
export const PACK_VERSION = 1;
export const PACK_VERSION_RULES = 2;   // version 2 adds the rules sections below (slice 6); version 1 packs load as before
/* Rules sections of a version 2 pack: lists of plain JSON records (the extraction script writes them, tests check them). Bounded and cloned, nothing executable. */
export const RULE_SECTIONS = ['classes', 'subclasses', 'species', 'backgrounds', 'feats', 'features'];
const plain = (v, d = 0) => d > 7 ? undefined : typeof v === 'string' ? v.slice(0, 8000) : typeof v === 'number' ? (Number.isFinite(v) ? v : undefined) : typeof v === 'boolean' || v === null ? v : Array.isArray(v) ? v.slice(0, 400).map(x => plain(x, d + 1)).filter(x => x !== undefined) : (v && typeof v === 'object') ? Object.fromEntries(Object.entries(v).slice(0, 60).map(([k, x]) => [String(k).slice(0, 60), plain(x, d + 1)]).filter(([, x]) => x !== undefined)) : undefined;
export const PACK_LIMITS = { monsters: 2000, conditions: 40, attacks: 12, rules: 20, ref: 1500, store: 3_000_000 };
/* Reference sections (spells, weapons, armor, gear, magic items): list of {name, ...text fields}; each field has a max length. cost is a free string like "15 gp". */
export const REF_SECTIONS = {
  spells: { s: { school: 20, castingTime: 80, range: 80, components: 200, duration: 80, text: 4000, higher: 1500 }, label: 'Spell' },
  weapons: { s: { category: 30, cost: 30, weight: 20, damage: 30, damageType: 40, properties: 200 }, label: 'Weapon' },
  armor: { s: { category: 30, cost: 30, ac: 60, strength: 20, stealth: 30, weight: 20 }, label: 'Armor' },
  gear: { s: { cost: 30, weight: 20, text: 1000 }, label: 'Gear' },
  magicItems: { s: { type: 60, rarity: 30, text: 4000, cost: 30 }, label: 'Magic item' },
};
function cleanRef(sec, r) {
  if (!r || typeof r !== 'object') return null; const name = str(r.name, 80); if (!name) return null; const o = { name };
  for (const [k, n] of Object.entries(REF_SECTIONS[sec].s)) { const v = str(r[k], n); if (v) o[k] = v; }
  if (sec === 'spells') { if (isInt(r.level, 0, 9)) o.level = r.level; else return null; if (r.ritual === true) o.ritual = true; if (r.concentration === true) o.concentration = true; if (Array.isArray(r.classes)) { const c = r.classes.map(x => str(x, 24)).filter(Boolean).slice(0, 14); if (c.length) o.classes = c; } }
  if (sec === 'magicItems' && r.attunement === true) o.attunement = true;
  return o;
}
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const DICE = /^\d{1,3}d\d{1,3}([+-]\d{1,3})?$/;
/** What an attack does beyond its first damage (PD-420): reach and range in feet, extra damage, the text of the rest, and a save. */
const attackMore = a => {
  const o = {}, dice = v => DICE.test(String(v || '')); for (const k of ['reach', 'range', 'long']) if (isInt(a[k], 5, 1000)) o[k] = a[k];
  const plus = (Array.isArray(a.plus) ? a.plus : []).filter(p => p && dice(p.damage)).slice(0, 4).map(p => ({ damage: p.damage, type: str(p.type, 24) })); if (plus.length) o.plus = plus;
  if (str(a.rider, 400)) o.rider = str(a.rider, 400);
  const s = a.save; if (s && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(s.ability) && isInt(s.dc, 1, 30)) o.save = { ability: s.ability, dc: s.dc, ...(dice(s.damage) ? { damage: s.damage, type: str(s.type, 24), half: s.half === true } : {}) };
  return o;
};

function cleanMonster(m) {
  if (!m || typeof m !== 'object') return null;
  const name = str(m.name, 60); if (!name || !isInt(m.ac, 0, 40) || !isInt(m.hp, 1, 9999)) return null;
  const o = { name, ac: m.ac, hp: m.hp, initMod: isInt(m.initMod, -20, 20) ? m.initMod : 0 };
  for (const [k, n] of [['size', 20], ['type', 60], ['alignment', 40], ['acNote', 60], ['speed', 100], ['hpDice', 20]]) { const v = str(m[k], n); if (v) o[k] = v; }
  if (o.hpDice && !DICE.test(o.hpDice)) delete o.hpDice;
  const cr = str(m.cr, 8); if (/^(\d+|\d+\/\d+)$/.test(cr)) o.cr = cr;
  if (isInt(m.xp, 0, 10_000_000)) o.xp = m.xp;
  if (isInt(m.passive, 0, 40)) o.passive = m.passive;
  if (m.saves && typeof m.saves === 'object') { const s = {}; for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) if (isInt(m.saves[k], -5, 40)) s[k] = m.saves[k]; if (Object.keys(s).length) o.saves = s; }   // MD-148: the whole bonus of a trained save
  if (Array.isArray(m.ignores)) { const v = m.ignores.map(x => str(x, 24).toLowerCase()).filter(Boolean).slice(0, 20); if (v.length) o.ignores = v; }   // MD-148: conditions that do not take
  if (Array.isArray(m.areas)) { const v = m.areas.map(a => a && str(a.name, 40) && ['cone', 'line'].includes(a.shape) && isInt(a.size, 5, 120) && a.size % 5 === 0 && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(a.save) && isInt(a.dc, 1, 30) && isInt(a.back, 2, 6) && (DICE.test(String(a.damage || '')) || str(a.cond, 24))
    ? { name: str(a.name, 40), shape: a.shape, size: a.size, ...(a.shape === 'line' ? { w: isInt(a.w, 5, 30) && a.w % 5 === 0 ? a.w : 5 } : {}), save: a.save, dc: a.dc, ...(DICE.test(String(a.damage || '')) ? { damage: a.damage, type: str(a.type, 24).toLowerCase(), half: a.half === true } : {}), ...(str(a.cond, 24) ? { cond: str(a.cond, 24).toLowerCase(), again: a.again === true } : {}), back: a.back, ...(str(a.pool, 40) ? { pool: str(a.pool, 40) } : {}) } : null).filter(Boolean).slice(0, 4); if (v.length) o.areas = v; }   // MD-150: breath weapons
  for (const k of ['resist', 'immune', 'vulnerable']) if (Array.isArray(m[k])) { const v = m[k].map(x => str(x, 48).toLowerCase()).filter(Boolean).slice(0, 13); if (v.length) o[k] = v; }   // damage types, some with a condition: "piercing (nonmagical, not silvered)" (PD-368)
  if (m.abilities && typeof m.abilities === 'object') { const a = {}; for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) if (isInt(m.abilities[k], 0, 40)) a[k] = m.abilities[k]; if (Object.keys(a).length) o.abilities = a; }
  if (m.tactics && typeof m.tactics === 'object') {   // PD-420: Pack Tactics, Martial Advantage, a charge
    const t = {}, c = m.tactics.charge; if (m.tactics.pack === true) t.pack = true; if (DICE.test(String(m.tactics.martial || ''))) t.martial = m.tactics.martial;
    if (c && str(c.name, 30) && str(c.with, 20) && isInt(c.ft, 5, 100)) t.charge = { name: str(c.name, 30), ft: c.ft, with: str(c.with, 20).toLowerCase(), ...(DICE.test(String(c.damage || '')) ? { damage: c.damage, type: str(c.type, 24) } : {}), ...(isInt(c.dc, 1, 30) ? { dc: c.dc, prone: c.prone === true } : {}) };
    if (Object.keys(t).length) o.tactics = t;
  }
  if (isInt(m.multi, 2, 8)) o.multi = m.multi;   // MD-86: Multiattack: so many attacks of any kind, or the ways to combine them by name (scripts/packs/add-multiattack.py)
  else if (Array.isArray(m.multi)) { const ways = m.multi.slice(0, 6).map(w => (Array.isArray(w) ? w : []).slice(0, 8).map(s => str(s, 120)).filter(Boolean)).filter(w => w.length > 1); if (ways.length) o.multi = ways; }
  if (typeof m.traits === 'string' && m.traits.trim()) o.traits = m.traits.trim().slice(0, 2000);   // MD-27: free text, for the DM; its lines are kept
  if (m.random === false) o.random = false;   // MD-27: never picked for a random scene
  if (Array.isArray(m.attacks)) {
    const at = []; for (const a of m.attacks.slice(0, PACK_LIMITS.attacks)) { if (!a || !str(a.name, 40) || !isInt(a.toHit, -10, 30) || !DICE.test(String(a.damage || ''))) continue; at.push({ name: str(a.name, 40), kind: str(a.kind, 30), toHit: a.toHit, damage: a.damage, ...(str(a.type, 24) ? { type: str(a.type, 24) } : {}), ...attackMore(a) }); }
    if (at.length) o.attacks = at;
  }
  return o;
}

/** Validate a pack from any source. Returns {pack, dropped:[text]} or {error}. A pack must name its licence; `redistributable` defaults to false. */
export function normalizePack(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== PACK_FORMAT) return { error: 'That file is not a pack (its format must be "pretty-dice-pack")' };
  if (raw.version !== PACK_VERSION && raw.version !== PACK_VERSION_RULES) return { error: `Unsupported pack version ${raw.version} (this app reads versions ${PACK_VERSION} and ${PACK_VERSION_RULES})` };
  const id = str(raw.id, 40).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, ''), name = str(raw.name, 80);
  if (!id || !name) return { error: 'A pack needs an id and a name' };
  const lic = raw.license && typeof raw.license === 'object' ? raw.license : null;
  if (!lic || !str(lic.name, 60)) return { error: 'A pack must say what licence its content is under (license.name)' };
  const dropped = [], pack = { format: PACK_FORMAT, version: raw.version, id, name, license: { name: str(lic.name, 60), ...(str(lic.url, 300) ? { url: str(lic.url, 300) } : {}), ...(str(lic.attribution, 1500) ? { attribution: str(lic.attribution, 1500) } : {}), redistributable: lic.redistributable === true } };
  if (Array.isArray(raw.monsters)) { const out = [], seen = new Set(); for (const m of raw.monsters.slice(0, PACK_LIMITS.monsters)) { const c = cleanMonster(m); if (!c) { dropped.push('a monster entry was not valid'); continue; } const k = c.name.toLowerCase(); if (seen.has(k)) { dropped.push(`duplicate monster ${c.name}`); continue; } seen.add(k); out.push(c); } if (out.length) pack.monsters = out; }
  if (Array.isArray(raw.conditions)) { const out = []; for (const c of raw.conditions.slice(0, PACK_LIMITS.conditions)) { const n = str(c && c.name, 40); if (!n) { dropped.push('a condition without a name'); continue; } out.push({ name: n, rules: (Array.isArray(c.rules) ? c.rules : []).slice(0, PACK_LIMITS.rules).map(r => str(r, 1500)).filter(Boolean) }); } if (out.length) pack.conditions = out; }
  for (const sec of Object.keys(REF_SECTIONS)) if (Array.isArray(raw[sec])) { const out = [], seen = new Set(); for (const r of raw[sec].slice(0, PACK_LIMITS.ref)) { const c = cleanRef(sec, r); if (!c) { dropped.push(`a ${REF_SECTIONS[sec].label.toLowerCase()} entry was not valid`); continue; } const k = c.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(c); } if (out.length) pack[sec] = out; }
  if (raw.version === PACK_VERSION_RULES) for (const sec of RULE_SECTIONS) if (Array.isArray(raw[sec])) { const out = raw[sec].slice(0, 1500).map(r => (r && typeof r === 'object' && !Array.isArray(r) && typeof r.id === 'string' && r.id) ? plain(r) : (dropped.push(`a ${sec} entry without an id`), null)).filter(Boolean); if (out.length) pack[sec] = out; }
  if (!pack.monsters && !pack.conditions && !Object.keys(REF_SECTIONS).some(k => pack[k]) && !RULE_SECTIONS.some(k => pack[k])) return { error: 'The pack has no monsters, conditions or reference tables' };
  return { pack, dropped };
}

/** Reference entries (spells, weapons, armor, gear, magicItems) whose name contains the text, across packs; spells can also be filtered by level (number) or class. */
export function searchRef(packs, sec, query, { level, cls, limit = 12 } = {}) {
  const q = String(query || '').trim().toLowerCase(), hits = [];
  for (const p of packs) for (const r of p[sec] || []) {
    if (sec === 'spells') { if (level !== undefined && level !== null && level !== '' && r.level !== +level) continue; if (cls && !(r.classes || []).includes(cls)) continue; }
    const n = r.name.toLowerCase(), i = n.indexOf(q); if (q && i < 0) continue;
    hits.push({ pack: p.id, entry: r, rank: (i <= 0 ? 0 : 1) + (n === q ? -1 : 0) });
  }
  hits.sort((a, b) => a.rank - b.rank || (a.entry.level || 0) - (b.entry.level || 0) || a.entry.name.localeCompare(b.entry.name));
  return hits.slice(0, limit);
}

/** Monsters whose name contains the text (names starting with it first), across packs; each result carries its pack id. */
export function searchMonsters(packs, query, limit = 8) {
  const q = String(query || '').trim().toLowerCase(); if (!q) return [];
  const hits = [];
  for (const p of packs) for (const m of p.monsters || []) { const n = m.name.toLowerCase(), i = n.indexOf(q); if (i >= 0) hits.push({ pack: p.id, monster: m, rank: (i === 0 ? 0 : 1) + (n === q ? -1 : 0) }); }
  hits.sort((a, b) => a.rank - b.rank || a.monster.name.localeCompare(b.monster.name));
  return hits.slice(0, limit);
}
export const findMonster = (packs, packId, name) => { const p = packs.find(x => x.id === packId), n = String(name || '').toLowerCase(); return p && ((p.monsters || []).find(m => m.name.toLowerCase() === n) || (p.monsters || []).find(m => m.name.toLowerCase().replace(/\s+/g, '') === n.replace(/\s+/g, ''))) || null; };   // second try ignores spaces: saved "Awake ned Tree" / "Liza rdfolk" (PD-369) still find the mended names
/** What a monster fills into the tracker's add form. */
export const monsterForm = (pack, m) => ({ name: m.name, hp: m.hp, ac: m.ac, mod: m.initMod, pk: { p: pack, n: m.name } });
/** Roll notations for a monster's attacks: to hit (d20 + bonus) and damage (as written). */
export const attackRolls = m => (m.attacks || []).map(a => ({ label: a.name, hit: `d20${a.toHit >= 0 ? '+' : ''}${a.toHit}`, dmg: a.damage, type: a.type || '' }));
export const conditionRules = (packs, name) => { for (const p of packs) { const c = (p.conditions || []).find(x => x.name.toLowerCase() === String(name).toLowerCase()); if (c) return c.rules; } return null; };

/** A DM's own packs: kept in this browser (not in the bag), bounded. `storage` is localStorage or a stand-in. */
const KEY = 'mostlydoomed.packs';
let read = { text: '', packs: [] };   // asked for at every look-up: a big pack is cleaned once, until the stored text changes
export function loadUserPacks(storage) { try { const text = storage.getItem(KEY) || '[]'; if (text !== read.text) { const raw = JSON.parse(text); read = { text, packs: (Array.isArray(raw) ? raw : []).map(normalizePack).filter(r => r.pack).map(r => r.pack) }; } return [...read.packs]; } catch { return []; } }
export function saveUserPack(storage, pack, builtinIds = []) {
  if (builtinIds.includes(pack.id)) return { error: `"${pack.id}" is a built-in pack id; give your pack its own id` };
  const cur = loadUserPacks(storage).filter(p => p.id !== pack.id), next = [...cur, pack], text = JSON.stringify(next);
  if (text.length > PACK_LIMITS.store) return { error: 'Too many packs for this browser to keep (limit about 3 MB); remove one first' };
  try { storage.setItem(KEY, text); } catch { return { error: 'This browser would not store the pack (storage full?)' }; }
  return { ok: true, packs: next };
}
export function removeUserPack(storage, id) { const next = loadUserPacks(storage).filter(p => p.id !== id); try { storage.setItem(KEY, JSON.stringify(next)); } catch { /* nothing to do */ } return next; }
