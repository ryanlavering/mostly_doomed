// Hooks the 5.1 table and its map call through window.__pd (PD-307, board JC-134, JC-139). Pure helpers: main.js wires them to the live app.
// Reach, speed and size are plain numbers in feet so a map can use them without parsing text.
import { sheetRolls, saveBonus, castingAbility, DEFAULT_RULES } from './characters.js';
import { modOf, profOf } from './sheetmath.js';
import { handsOf, weaponRec } from './weapons.js';
import { magicOf, bonusOf } from './magicitems.js';
import { rulesetOfTable } from './rulesets/table.js';

const bigWeapon = w => /\breach\b/i.test((w && w.properties) || '');
/** Feet a creature's speed text gives for walking: "30 ft., swim 40 ft." -> 30; "fly 60 ft." only -> 0. */
export function walkSpeed(text) {
  const s = String(text || ''), m = /^\s*(?:walk\s+)?(\d+)\s*ft/i.exec(s); return m ? +m[1] : 0;
}
/** Every speed in the text by mode: {walk:30, swim:40}. */
export function speedsOf(text) {
  const out = {}; const s = String(text || '');
  for (const part of s.split(',')) { const m = /^\s*(?:(burrow|climb|fly|swim|walk)\s+)?(\d+)\s*ft/i.exec(part); if (m) out[(m[1] || 'walk').toLowerCase()] = +m[2]; }
  return out;
}
/** MD-148: how far it gets in a turn: flying where that is faster than walking; what neither walks nor flies swims, burrows or climbs. */
export function paceOf(text) { const s = speedsOf(text); return Math.max(s.walk || 0, s.fly || 0) || Math.max(s.swim || 0, s.burrow || 0, s.climb || 0); }
/** MD-152: the dice of a Sneak Attack with this weapon; not when it is switched on on the sheet, whose damage roll has them already. */
const slyOf = (ch, r, rec) => { const d = (ch.active || {})['offer:sneak'] ? '' : rulesetOfTable({ rules: ch.system }).check.sneakDice(ch.class, Number(ch.level) || 1, { fine: !!r.fine || /finesse/i.test((rec && rec.properties) || ''), far: r.tags.includes('ranged') }); return d ? { sneak: d } : {}; };
/** The character's weapon attacks for a map: [{key, label, bonus, ranged, reach, damageKey, flat?}]. Reach is 5, or 10 with a reach weapon; `flat` is the damage of an attack without damage dice. */
export function attacksOf(ch, ref) {
  if (!ch) return [];
  const rows = sheetRolls(ch, ref), items = new Map((ch.items || []).map(i => [i.id, i]));
  return rows.filter(r => r.kind === 'ATTACK').map(r => {
    const id = r.key.replace(/^s?atk:/, ''), it = items.get(id), rec = it && ref && ref.weapon ? weaponRec(ref, it.name) : null;
    if (r.cast) return { key: r.key, label: r.label, bonus: r.bonus, ranged: true, reach: 5, range: r.cast.range, long: 0, thrown: false, spell: true, type: r.cast.type, how: { magic: true }, acts: r.cast.acts, damageKey: r.key.replace(/^satk:/, 'sdmg:') };   // MD-141: rules with spells of their own say it on the row
    if (/^satk:/.test(r.key)) { const sp = spellNamed(ref, r); return { key: r.key, label: r.label, bonus: r.bonus, ...spellReach(sp), ...(sp && sp.level > 0 ? { slot: sp.level } : {}), spell: true, ...hitOf(ch, r, it, rec, ref), damageKey: r.key.replace(/^(s?)atk:/, '$1dmg:') }; }
    return { key: r.key, label: r.label, bonus: r.bonus, ranged: r.tags.includes('ranged'), reach: bigWeapon(rec) ? 10 : 5, range: rangeIn(rec) || (r.tags.includes('ranged') ? 60 : 0), long: longIn(rec), thrown: thrownIn(rec), ...(/loading/i.test((rec && rec.properties) || '') ? { loading: true } : {}), ...(r.agile || rec && rec.agile ? { agile: true } : {}), ...(r.ability === 'str' ? { str: true } : {}), ...hitOf(ch, r, it, rec, ref), ...(r.flat ? { flat: r.flat } : {}), ...slyOf(ch, r, rec), damageKey: r.key.replace(/^(s?)atk:/, '$1dmg:') };
  });
}
/** PD-365: the hands of a character for the table: every weapon and shield on the sheet with where it is now. {items: [{id, name, state: 'held'|'carried'|'dropped'|'stowed', need, kind, ranged, reach, range, thrown, key}], used, free}.
    o = {equip, unequip, undrop} asks what it would be (see weapons.handsOf). */
export function handsView(ch, ref, o = {}) {
  if (!ch) return { items: [], used: 0, free: 2 };
  const h = handsOf(ch, ref, o), row = (x, state) => {
    const rec = x.rec, ranged = !!rec && (/ranged/i.test(rec.category || '') || x.item.type === 'ranged');
    return { id: x.id, name: x.name, state, need: x.need, kind: x.kind, ranged, reach: bigWeapon(rec) ? 10 : 5, range: rangeIn(rec) || (ranged ? 60 : 0), long: longIn(rec), thrown: thrownIn(rec), light: !!rec && /\blight\b/i.test(rec.properties || ''), key: 'atk:' + x.id };
  };
  return { items: [...h.held.map(x => row(x, 'held')), ...h.carried.map(x => row(x, 'carried')), ...h.dropped.map(x => row(x, 'dropped')), ...h.stowed.map(x => row(x, 'stowed'))], used: h.used, free: 2 - h.used };
}
/** What an attack deals and with what: {type, how} for damageTaken. A spell's type comes from its text and is never "nonmagical"; a Monk's fists count as magical from level 6. */
const hitOf = (ch, r, it, rec, ref) => {
  if (/^satk:/.test(r.key)) { const sp = spellNamed(ref, r), m = /\d+d\d+\s+(\w+)\s+damage/i.exec((sp && sp.text) || '') || /takes (\w+) damage equal to \d+d\d+/i.exec((sp && sp.text) || ''); return { type: m ? m[1].toLowerCase() : '', how: {} }; }
  if (!it) return { type: 'bludgeoning', how: { weapon: true, ...(/monk/i.test(ch.class || '') && Number(ch.level) >= 6 ? { magic: true } : {}) } };
  return { type: String((rec && rec.damageType) || '').toLowerCase(), how: howOf(it) };
};
/** What a weapon is made of, from its name: "Longsword +1", "Silvered dagger", "Adamantine mace", or a known magic item. */
const howOf = it => { const n = String((it && it.name) || ''); return { weapon: true, ...(bonusOf(it || {}) > 0 || /\bmagic(al)?\b/i.test(n) || magicOf(n) ? { magic: true } : {}), ...(/silver/i.test(n) ? { silvered: true } : {}), ...(/adamant/i.test(n) ? { adamantine: true } : {}) }; };
/** A weapon record's normal range in feet ("thrown (range 20/60)" is 20), and whether it is a melee weapon that can be thrown. */
const rangeIn = rec => { const m = rec && /range\s+(\d+)/i.exec(rec.properties || ''); return m ? +m[1] : 0; };
/** The long range ("range 20/60" is 60; 0 when there is none): allowed with disadvantage (PD-370). */
const longIn = rec => { const m = rec && /range\s+\d+\/(\d+)/i.exec(rec.properties || ''); return m ? +m[1] : 0; };
const spellNamed = (ref, r) => ref && ref.spell ? ref.spell(String(r.label).replace(/ spell attack.*$/, '')) : null;
/** How far a spell attack goes: a ranged one its range (Produce Flame, cast on yourself, throws 30 ft), a melee one 5 ft or, for a spell that strikes at a distance (Spiritual Weapon), its range. */
const spellReach = sp => { const ranged = /ranged spell attack/i.test((sp && sp.text) || ''), m = /(\d+)\s*f/i.exec((sp && sp.range) || ''), ft = m ? +m[1] : 0; return ranged ? { ranged: true, reach: 5, range: ft || 30 } : { ranged: false, reach: Math.max(5, ft), range: 0 }; };
const thrownIn = rec => !!rec && /thrown/i.test(rec.properties || '') && /melee/i.test(rec.category || '');
const weaponNamed = (ref, n) => { if (!ref || !ref.weapon) return null; const w = ref.weapon(n); if (w) return w; const m = /^(light|heavy|hand)\s+crossbow$/i.exec(n || ''); return m ? ref.weapon(`Crossbow, ${m[1]}`) : null; };
/** What a map needs from a monster record: size, speeds in feet, ability modifiers and its attacks with reach (reach 5 unless the record says). */
export function monsterInfo(m, ref) {
  if (!m) return null;
  const mods = {}; for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha']) mods[a] = m.mods ? m.mods[a] || 0 : Math.floor(((m.abilities && m.abilities[a]) ?? 10) / 2 - 5);
  return { name: m.name, kind: String(m.type || '').toLowerCase().replace(/\s*\(.*$/, '').trim(), cr: m.cr, ...(m.tactics ? { tactics: m.tactics } : {}), ...(m.multi ? { multi: m.multi } : {}), ...(Array.isArray(m.areas) ? { areas: m.areas } : {}), size: m.size || 'Medium', speed: walkSpeed(m.speed), speeds: speedsOf(m.speed), pace: paceOf(m.speed), ...(Array.isArray(m.ignores) ? { ignores: m.ignores } : {}), ac: m.ac, mods, ...(m.saves ? { saves: m.saves } : {}), ...(Number.isInteger(m.sight) ? { sight: m.sight } : {}), passive: Number.isInteger(m.passive) ? m.passive : 10 + mods.wis, attacks: (m.attacks || []).map(a => ({ name: a.name, ranged: /^ranged/i.test(a.kind || ''), thrown: /melee or ranged/i.test(a.kind || ''), range: /ranged/i.test(a.kind || '') ? a.range || rangeIn(weaponNamed(ref, a.name)) || (/^ranged/i.test(a.kind) ? 60 : 20) : 0, long: /ranged/i.test(a.kind || '') ? a.long || longIn(weaponNamed(ref, a.name)) : 0, toHit: a.toHit, damage: a.damage, type: a.type || '', reach: Number.isInteger(a.reach) ? a.reach : 5, ...(a.plus ? { plus: a.plus } : {}), ...(a.rider ? { rider: a.rider } : {}), ...(a.save ? { save: a.save } : {}) })) };
}
/** The modifier a target adds to a saving throw: a character's sheet number, or a monster's ability modifier. */
export function saveModOf(target, ability) {
  if (target && target.stats) return saveBonus(target, ability);
  const info = target && target.mods ? target : monsterInfo(target); return info ? (info.saves || {})[ability] ?? info.mods[ability] ?? 0 : 0;
}

const PHYSICAL = ['bludgeoning', 'piercing', 'slashing'];
/** Damage types a character resists, is vulnerable to or is immune to: Rage (physical) while raging, a Dwarf's poison, a Tiefling's fire. A monster's record says its own (resist / vulnerable / immune arrays, PD-368). */
export function resistancesOf(who) {
  const out = { resist: new Set(), vulnerable: new Set(), immune: new Set() }; if (!who) return out;
  for (const k of ['resist', 'vulnerable', 'immune']) for (const t of Array.isArray(who[k]) ? who[k] : []) out[k].add(String(t).toLowerCase());
  if (who.soak || who.weak || who.hard) out.flat = { soak: who.soak || [], weak: who.weak || [], hard: who.hard || 0 };
  const sp = who.system && who.system !== DEFAULT_RULES ? '' : String(who.species || '').toLowerCase();   // what 5e gives its species
  if (/dwarf/.test(sp)) out.resist.add('poison'); if (/tiefling/.test(sp)) out.resist.add('fire');
  if (who.active && who.active.rage) for (const t of PHYSICAL) out.resist.add(t);
  return out;
}
/** The second edition's way: weakness adds a number, then resistance and Hardness take one away. Entries are [type, how much, ...what gets past it]. */
function flatHarm(n, t, { soak, weak, hard }, how) {
  if (!n) return { applied: 0, why: '' };
  const is = w => w === t || w === 'physical' && PHYSICAL.includes(t) || w === 'silver' && !!how.silvered || w === 'adamantine' && !!how.adamantine;
  const most = list => Math.max(0, ...list.filter(([w, , ...past]) => is(w) && !past.some(is)).map(e => e[1])), w = most(weak), r = most(soak) + hard;
  return { applied: Math.max(0, n + w - r), why: w > r ? 'weak to it' : r > w ? 'resistant' : '' };
}
/** What a hit of this type finally does: immunity 0, resistance half (rounded down), vulnerability double; resistance and vulnerability cancel. */
/** `how` describes a weapon hit: {weapon: true, magic, silvered, adamantine}. "(nonmagical...)" entries count only against a weapon that is not magical (nor made of the named metal). */
export function damageTaken(amount, type, res, how = {}) {
  const n = Math.max(0, Math.floor(+amount || 0)), t = String(type || '').toLowerCase();
  if (!t || !res) return { applied: n, why: '' };
  const has = set => { for (const e of set) { const m = /^(\w+)(?: \(nonmagical(?:, not (\w+))?\))?$/.exec(e); if (!m || m[1] !== t) continue; if (!e.includes('(') || (how.weapon && !how.magic && !(m[2] && how[m[2]]))) return true; } return false; };
  if (has(res.immune)) return { applied: 0, why: 'immune' };
  if (res.flat) return flatHarm(n, t, res.flat, how);
  const r = has(res.resist), v = has(res.vulnerable);
  if (r && !v) return { applied: Math.floor(n / 2), why: 'resistant' }; if (v && !r) return { applied: n * 2, why: 'vulnerable' };
  return { applied: n, why: '' };
}
const ABN = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
/** The area a spell covers, read from its text: {shape, size (feet), save, dc, damage:{dice,type}} or null when it has no cone, line, sphere or cube. The base-level damage; dc is the caster's spell save DC. */
export function spellAreaOf(spell, ch) {
  if (!spell) return null; const t = String(spell.text || '').replace(/\s+/g, ' ');
  let shape = null, size = null, m;
  if ((m = /(\d+)[- ]foot[- ]radius sphere/i.exec(t))) { shape = 'sphere'; size = +m[1]; }
  else if ((m = /(\d+)[- ]foot cone/i.exec(t))) { shape = 'cone'; size = +m[1]; }
  else if ((m = /(\d+)[- ]foot[- ]cube|(\d+)[- ]foot cube/i.exec(t))) { shape = 'cube'; size = +(m[1] || m[2]); }
  else if ((m = /(\d+)[- ]foot line|line (\d+) feet long|(\d+) feet long and/i.exec(t))) { shape = 'line'; size = +(m[1] || m[2] || m[3]); }
  if (!shape) return null;
  const sv = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i.exec(t), save = sv ? ABN[sv[1].toLowerCase()] : null;
  const dm = /(\d+d\d+)(?:\s*\+\s*\d+)?\s+([a-z]+)\s+damage/i.exec(t), ca = ch ? castingAbility(ch) : null;
  return { shape, size, save, dc: save && ca ? 8 + profOf(ch) + modOf(ch, ca.ab) : null, damage: dm ? { dice: dm[1], type: dm[2].toLowerCase() } : null };
}
