// Hooks the 5.1 table and its map call through window.__pd (PD-307, board JC-134, JC-139). Pure helpers: main.js wires them to the live app.
// Reach, speed and size are plain numbers in feet so a map can use them without parsing text.
import { sheetRolls, saveBonus, castingAbility } from './characters.js';
import { modOf, profOf } from './sheetmath.js';
import { handsOf } from './weapons.js';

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
/** The character's weapon attacks for a map: [{key, label, bonus, ranged, reach, damageKey}]. Reach is 5, or 10 with a reach weapon. */
export function attacksOf(ch, ref) {
  if (!ch) return [];
  const rows = sheetRolls(ch, ref), items = new Map((ch.items || []).map(i => [i.id, i]));
  return rows.filter(r => r.kind === 'ATTACK').map(r => {
    const id = r.key.replace(/^s?atk:/, ''), it = items.get(id), rec = it && ref && ref.weapon ? ref.weapon(String(it.name || '').replace(/^\+\d\s+/, '')) : null;
    return { key: r.key, label: r.label, bonus: r.bonus, ranged: r.tags.includes('ranged'), reach: bigWeapon(rec) ? 10 : 5, range: rangeIn(rec) || (r.tags.includes('ranged') ? 60 : 0), thrown: thrownIn(rec), damageKey: r.key.replace(/^(s?)atk:/, '$1dmg:') };
  });
}
/** PD-365: the hands of a character for the table: every weapon and shield on the sheet with where it is now. {items: [{id, name, state: 'held'|'carried'|'dropped'|'stowed', need, kind, ranged, reach, range, thrown, key}], used, free}.
    o = {equip, unequip, undrop} asks what it would be (see weapons.handsOf). */
export function handsView(ch, ref, o = {}) {
  if (!ch) return { items: [], used: 0, free: 2 };
  const h = handsOf(ch, ref, o), row = (x, state) => {
    const rec = x.rec, ranged = !!rec && (/ranged/i.test(rec.category || '') || x.item.type === 'ranged');
    return { id: x.id, name: x.name, state, need: x.need, kind: x.kind, ranged, reach: bigWeapon(rec) ? 10 : 5, range: rangeIn(rec) || (ranged ? 60 : 0), thrown: thrownIn(rec), key: 'atk:' + x.id };
  };
  return { items: [...h.held.map(x => row(x, 'held')), ...h.carried.map(x => row(x, 'carried')), ...h.dropped.map(x => row(x, 'dropped')), ...h.stowed.map(x => row(x, 'stowed'))], used: h.used, free: 2 - h.used };
}
/** A weapon record's normal range in feet ("thrown (range 20/60)" is 20), and whether it is a melee weapon that can be thrown. */
const rangeIn = rec => { const m = rec && /range\s+(\d+)/i.exec(rec.properties || ''); return m ? +m[1] : 0; };
const thrownIn = rec => !!rec && /thrown/i.test(rec.properties || '') && /melee/i.test(rec.category || '');
const weaponNamed = (ref, n) => { if (!ref || !ref.weapon) return null; const w = ref.weapon(n); if (w) return w; const m = /^(light|heavy|hand)\s+crossbow$/i.exec(n || ''); return m ? ref.weapon(`Crossbow, ${m[1]}`) : null; };
/** What a map needs from a monster record: size, speeds in feet, ability modifiers and its attacks with reach (reach 5 unless the record says). */
export function monsterInfo(m, ref) {
  if (!m) return null;
  const mods = {}; for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha']) mods[a] = Math.floor(((m.abilities && m.abilities[a]) ?? 10) / 2 - 5);
  return { name: m.name, size: m.size || 'Medium', speed: walkSpeed(m.speed), speeds: speedsOf(m.speed), ac: m.ac, mods, attacks: (m.attacks || []).map(a => ({ name: a.name, ranged: /^ranged/i.test(a.kind || ''), thrown: /melee or ranged/i.test(a.kind || ''), range: /ranged/i.test(a.kind || '') ? rangeIn(weaponNamed(ref, a.name)) || (/^ranged/i.test(a.kind) ? 60 : 20) : 0, toHit: a.toHit, damage: a.damage, reach: Number.isInteger(a.reach) ? a.reach : 5 })) };
}
/** The modifier a target adds to a saving throw: a character's sheet number, or a monster's ability modifier. */
export function saveModOf(target, ability) {
  if (target && target.stats) return saveBonus(target, ability);
  const info = target && target.mods ? target : monsterInfo(target); return info ? info.mods[ability] ?? 0 : 0;
}

const PHYSICAL = ['bludgeoning', 'piercing', 'slashing'];
/** Damage types a character resists, is vulnerable to or is immune to: Rage (physical) while raging, a Dwarf's poison, a Tiefling's fire. Pack monsters carry no resistance data yet, so a creature row has none unless the row says (resist / vulnerable / immune arrays). */
export function resistancesOf(who) {
  const out = { resist: new Set(), vulnerable: new Set(), immune: new Set() }; if (!who) return out;
  for (const k of ['resist', 'vulnerable', 'immune']) for (const t of Array.isArray(who[k]) ? who[k] : []) out[k].add(String(t).toLowerCase());
  const sp = String(who.species || '').toLowerCase();
  if (/dwarf/.test(sp)) out.resist.add('poison'); if (/tiefling/.test(sp)) out.resist.add('fire');
  if (who.active && who.active.rage) for (const t of PHYSICAL) out.resist.add(t);
  return out;
}
/** What a hit of this type finally does: immunity 0, resistance half (rounded down), vulnerability double; resistance and vulnerability cancel. */
export function damageTaken(amount, type, res) {
  const n = Math.max(0, Math.floor(+amount || 0)), t = String(type || '').toLowerCase();
  if (!t || !res) return { applied: n, why: '' };
  if (res.immune.has(t)) return { applied: 0, why: 'immune' };
  const r = res.resist.has(t), v = res.vulnerable.has(t);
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
