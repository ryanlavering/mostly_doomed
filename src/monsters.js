// Monsters of your own (MD-27): the numbers, the checks of the form, and the pack they are kept in. Pure (a storage is handed in).
// They are one user pack like any other (id "my-monsters"), so the table, the scene roller and the bots find them as they find the rest.
import { normalizePack, loadUserPacks, saveUserPack, removeUserPack, PACK_FORMAT } from './packs.js';
import { speedsOf } from './hooks.js';
import { freeName } from './map/freename.js';
export { freeName };

export const OWN_ID = 'my-monsters', OWN_NAME = 'Your monsters';
export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
export const TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'];
export const DAMAGE = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const MODES = ['walk', 'fly', 'swim', 'climb', 'burrow'];
/** XP by challenge rating, as the SRD 5.1 has it. */
export const CR_XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
export const CRS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
const crNum = cr => { const [a, b] = String(cr).split('/').map(Number); return b ? a / b : a || 0; };

/* Typical numbers for a challenge rating. These are this game's own rough choice (the SRD 5.1 has no such table, and no other book's table is used):
   a turn's attacks (`times` of them) carry about 4 + 4.5 x CR damage together. */
export function quick(cr, times = 1) {
  const n = crNum(cr), low = { 0: [4, '1d4'], 0.125: [9, '1d4+1'], 0.25: [15, '1d6+1'], 0.5: [24, '1d8+2'] }[n];
  const toHit = low ? 3 : Math.min(14, 4 + Math.floor((n - 1) / 3)), bonus = toHit - 2;
  return { ac: n < 1 ? 12 : n < 3 ? 13 : n < 5 ? 14 : n < 8 ? 15 : n < 11 ? 16 : n < 14 ? 17 : n < 19 ? 18 : 19, hp: low ? low[0] : 15 + 15 * n, toHit,
    damage: low ? low[1] : `${Math.max(1, Math.round(((4 + 4.5 * n) / times - bonus) / 4.5))}d8+${bonus}`, dc: low ? 11 : Math.min(23, 11 + Math.floor((n + 1) / 3)) };
}

const DICE = /^(\d{1,3})d(\d{1,3})([+-]\d{1,3})?$/;
const tidy = v => String(v ?? '').replace(/\s+/g, '').toLowerCase();
/** The average of a dice formula ("4d8+4" is 22), or null when it is not one. */
export const average = v => { const m = DICE.exec(tidy(v)); return m && +m[1] && +m[2] ? Math.floor(+m[1] * (+m[2] + 1) / 2 + +(m[3] || 0)) : null; };
const mod = score => Math.floor(score / 2) - 5;

export const newAttack = (cr = '1/4') => { const q = quick(cr); return { name: 'Strike', mode: 'melee', reach: '5', range: '', long: '', toHit: String(q.toHit), damage: q.damage, type: 'slashing', save: false, ability: 'con', dc: String(q.dc), sdamage: '', stype: 'poison', half: false }; };
/** A blank form, with typical numbers for CR 1/4. */
export function blankForm() {
  const q = quick('1/4');
  return { name: '', size: 'Medium', type: 'monstrosity', cr: '1/4', ac: String(q.ac), hp: String(q.hp), speed: { walk: '30', fly: '', swim: '', climb: '', burrow: '' }, abilities: { str: '12', dex: '12', con: '12', int: '10', wis: '10', cha: '10' }, attacks: [newAttack()], times: '1', resist: [], immune: [], vulnerable: [], traits: '', random: true };
}
/** The form with the typical numbers of its challenge rating in it: AC, HP, and each attack's to hit, damage and DC. */
export function applyQuick(form) {
  const q = quick(form.cr, Math.max(1, Number(form.times) || 1));
  return { ...form, ac: String(q.ac), hp: String(q.hp), attacks: form.attacks.map(a => ({ ...a, toHit: String(q.toHit), damage: q.damage, dc: String(q.dc) })) };
}

const modeOf = a => /melee or ranged/i.test(a.kind || '') ? 'both' : /^ranged/i.test(a.kind || '') ? 'ranged' : 'melee';
const KIND = { melee: 'melee weapon', ranged: 'ranged weapon', both: 'melee or ranged weapon' };
/** A monster record as the form shows it. `ranges[i]`: {range, long} the game reads for attack i, where the record leaves them to the weapon's name. */
export function formOf(m, ranges = []) {
  const s = speedsOf(m.speed), hasDice = average(m.hpDice) === m.hp, str = v => v ? String(v) : '';
  return { name: m.name || '', size: m.size || 'Medium', type: m.type || '', cr: m.cr || '0', ac: String(m.ac), hp: hasDice ? m.hpDice : String(m.hp),
    speed: Object.fromEntries(MODES.map(k => [k, k in s ? String(s[k]) : ''])), abilities: Object.fromEntries(ABILITIES.map(k => [k, String((m.abilities || {})[k] ?? 10)])),
    attacks: (m.attacks || []).map((a, i) => { const r = ranges[i] || {}, v = a.save || {}; return { name: a.name, mode: modeOf(a), reach: String(a.reach || 5), range: str(a.range || r.range), long: str(a.long || r.long), toHit: String(a.toHit), damage: a.damage, type: a.type || '', save: !!a.save, ability: v.ability || 'con', dc: String(v.dc || quick(m.cr || '0').dc), sdamage: v.damage || '', stype: v.type || 'poison', half: !!v.half, was: i }; }), times: Array.isArray(m.multi) ? 'book' : String(m.multi || 1),   // MD-86: how many attacks a turn; 'book' = its own Multiattack, by name
    resist: (m.resist || []).filter(x => DAMAGE.includes(x)), immune: (m.immune || []).filter(x => DAMAGE.includes(x)), vulnerable: (m.vulnerable || []).filter(x => DAMAGE.includes(x)), traits: m.traits || '', random: m.random !== false };
}

/** The form checked: {errors: {field: words}, monster} (monster only with no errors). `taken`: names other monsters have. `base`: the record the form came from,
    whose other fields (what an attack adds, pack tactics, resistance "from nonmagical weapons") are kept. Field keys: name, ac, hp, speed.walk, ab.str, atk.0.damage, ... */
export function recordOf(form, { taken = [], base = null } = {}) {
  const errors = {}, bad = (k, words) => { if (!errors[k]) errors[k] = words; };
  const int = (k, v, lo, hi, what) => { const t = String(v ?? '').trim(), n = Number(t); if (!t || !Number.isInteger(n) || n < lo || n > hi) { bad(k, `${what}: a whole number from ${lo} to ${hi}.`); return null; } return n; };
  const dice = (k, v) => { const t = tidy(v); if (average(t) === null) bad(k, 'Write dice like 1d8+2 or 2d6.'); return t; };
  const name = String(form.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) bad('name', 'Give it a name.'); else if (name.length > 40) bad('name', 'At most 40 letters.'); else if (/(^|\s)\d+$/.test(name)) bad('name', 'A name cannot end in a number: the map numbers each one.'); else if (taken.some(x => x.toLowerCase() === name.toLowerCase())) bad('name', `There is a ${name} already. Choose another name.`);
  const cr = CRS.includes(String(form.cr)) ? String(form.cr) : (bad('cr', 'Choose a challenge rating.'), '0');
  const ac = int('ac', form.ac, 1, 30, 'Armor Class');
  const hpText = tidy(form.hp), hpDice = DICE.test(hpText) ? hpText : '', hp = hpDice ? average(hpText) : Number(hpText);
  if (!hpText || !Number.isInteger(hp) || hp < 1 || hp > 9999) bad('hp', 'Hit points: a number like 22, or dice like 4d8+4.');
  const speeds = {}; for (const k of MODES) { const t = String((form.speed || {})[k] ?? '').trim(); if (!t) continue; const n = int('speed.' + k, t, 0, 200, 'Feet'); if (n !== null && (n || k === 'walk')) speeds[k] = n; }
  const abilities = {}; for (const k of ABILITIES) { const n = int('ab.' + k, (form.abilities || {})[k], 1, 30, k.toUpperCase()); if (n !== null) abilities[k] = n; }
  const attacks = (form.attacks || []).map((a, i) => {
    const at = f => `atk.${i}.${f}`, old = (base && Number.isInteger(a.was) && (base.attacks || [])[a.was]) || null, label = String(a.name ?? '').replace(/\s+/g, ' ').trim();
    if (!label) bad(at('name'), 'Name the attack.'); else if (label.length > 40) bad(at('name'), 'At most 40 letters.');
    const o = { ...(old || {}), name: label, kind: old && modeOf(old) === a.mode ? old.kind || KIND[a.mode] : KIND[a.mode], toHit: int(at('toHit'), a.toHit, -10, 30, 'To hit'), damage: dice(at('damage'), a.damage) };
    delete o.type; delete o.reach; delete o.range; delete o.long; delete o.save;
    if (a.type) o.type = a.type;
    if (a.mode !== 'ranged') o.reach = int(at('reach'), a.reach, 5, 100, 'Reach in feet');
    if (a.mode !== 'melee') {
      o.range = int(at('range'), a.range, 5, 1000, 'Range in feet');
      if (String(a.long ?? '').trim()) { const n = int(at('long'), a.long, 5, 1000, 'Long range'); if (n !== null && o.range !== null && n < o.range) bad(at('long'), 'Long range is not shorter than range.'); o.long = n; }
    }
    if (a.save) { const s = { ability: ABILITIES.includes(a.ability) ? a.ability : 'con', dc: int(at('dc'), a.dc, 1, 30, 'Save DC') }; if (tidy(a.sdamage)) Object.assign(s, { damage: dice(at('sdamage'), a.sdamage), type: a.stype || '', half: !!a.half }); o.save = s; }
    return o;
  });
  if (attacks.length > 12) bad('atk', 'At most 12 attacks.');
  if (Object.keys(errors).length) return { errors };
  const same = (k, v) => base && (base.abilities || {})[k] === v;
  const speed = base && MODES.every(k => (speedsOf(base.speed)[k] ?? null) === (speeds[k] ?? null)) ? base.speed : MODES.filter(k => k in speeds).map(k => `${k === 'walk' ? '' : k + ' '}${speeds[k]} ft.`).join(', ') || '0 ft.';
  const m = { ...(base || {}), name, size: form.size, type: String(form.type || '').trim(), ac, hp, speed, abilities, cr, xp: CR_XP[cr],
    initMod: base && same('dex', abilities.dex) && Number.isInteger(base.initMod) ? base.initMod : mod(abilities.dex),
    passive: base && same('wis', abilities.wis) && Number.isInteger(base.passive) ? base.passive : 10 + mod(abilities.wis), attacks };
  const times = form.times === undefined || form.times === 'book' ? (base || {}).multi : Number(form.times); delete m.multi; if (Array.isArray(times) || times > 1) m.multi = times;
  delete m.hpDice; delete m.random; delete m.traits;
  if (hpDice) m.hpDice = hpDice; if (form.random === false) m.random = false; if (String(form.traits || '').trim()) m.traits = String(form.traits).trim();
  if (base && base.ac !== ac) delete m.acNote;
  for (const k of ['resist', 'immune', 'vulnerable']) { const kept = ((base || {})[k] || []).filter(x => !DAMAGE.includes(x)), v = [...DAMAGE.filter(x => (form[k] || []).includes(x)), ...kept]; if (v.length) m[k] = v; else delete m[k]; }
  if (base && base.saves) m.saves = Object.fromEntries(Object.entries(base.saves).map(([k, v]) => [k, v + mod(abilities[k]) - mod((base.abilities || {})[k] ?? 10)]));   // MD-148: still trained in them
  const p = normalizePack(ownPack([m])); if (p.error || !p.pack.monsters) return { errors: { name: 'This monster could not be read back.' } };   // the same reading a file gets
  return { errors, monster: p.pack.monsters[0] };
}

/* ---- the pack they live in ---- */
export function ownPack(monsters, attribution = '') { return { format: PACK_FORMAT, version: 1, id: OWN_ID, name: OWN_NAME, license: { name: 'My own work', ...(attribution ? { attribution } : {}) }, monsters }; }
const own = storage => loadUserPacks(storage).find(p => p.id === OWN_ID);
export const loadOwn = storage => ((own(storage) || {}).monsters || []).slice();
export const ownCredit = storage => ((own(storage) || { license: {} }).license.attribution) || '';
/** Keep this list as the own pack. `credit`: words owed for something copied into it; once there they stay. Returns {ok} or {error}. */
export function storeOwn(storage, monsters, credit = '') {
  const keep = ownCredit(storage) || credit;
  if (!monsters.length) { removeUserPack(storage, OWN_ID); return { ok: true }; }
  const r = normalizePack(ownPack(monsters, keep)); if (r.error) return { error: r.error };
  return saveUserPack(storage, r.pack);
}
/** Monsters from elsewhere (a file, the DM who hands over) added to one's own. One already here is never written over: the same is left out, a different one of
    the same name comes in as a copy. `taken`: names other packs have. Returns {added: [names]} or {error}. */
export function mergeOwn(storage, monsters, { taken = [], credit = '', rename = true } = {}) {
  const list = loadOwn(storage), added = [];
  for (const raw of monsters) {
    const r = normalizePack(ownPack([raw])), m = r.pack && r.pack.monsters && r.pack.monsters[0]; if (!m) continue;
    const names = [...taken, ...list.map(x => x.name)], twin = list.find(x => x.name.toLowerCase() === m.name.toLowerCase());
    if (twin && JSON.stringify(twin) === JSON.stringify(m)) continue;
    if (names.some(x => x.toLowerCase() === m.name.toLowerCase())) { if (!rename) continue; m.name = freeName(m.name, names); }
    list.push(m); added.push(m.name);
  }
  if (!added.length) return { added };
  const s = storeOwn(storage, list, credit); return s.error ? s : { added };
}

/** Where the screen keeps half-typed forms. */
export const DRAFT_KEY = 'md.monsterform';
