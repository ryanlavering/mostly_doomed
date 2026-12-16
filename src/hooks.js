// Hooks the 5.1 table and its map call through window.__pd (PD-307, board JC-134, JC-139). Pure helpers: main.js wires them to the live app.
// Reach, speed and size are plain numbers in feet so a map can use them without parsing text.
import { sheetRolls, saveBonus } from './characters.js';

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
    return { key: r.key, label: r.label, bonus: r.bonus, ranged: r.tags.includes('ranged'), reach: bigWeapon(rec) ? 10 : 5, damageKey: r.key.replace(/^(s?)atk:/, '$1dmg:') };
  });
}
/** What a map needs from a monster record: size, speeds in feet, ability modifiers and its attacks with reach (reach 5 unless the record says). */
export function monsterInfo(m) {
  if (!m) return null;
  const mods = {}; for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha']) mods[a] = Math.floor(((m.abilities && m.abilities[a]) ?? 10) / 2 - 5);
  return { name: m.name, size: m.size || 'Medium', speed: walkSpeed(m.speed), speeds: speedsOf(m.speed), ac: m.ac, mods, attacks: (m.attacks || []).map(a => ({ name: a.name, ranged: /ranged/i.test(a.kind || ''), toHit: a.toHit, damage: a.damage, reach: Number.isInteger(a.reach) ? a.reach : 5 })) };
}
/** The modifier a target adds to a saving throw: a character's sheet number, or a monster's ability modifier. */
export function saveModOf(target, ability) {
  if (target && target.stats) return saveBonus(target, ability);
  const info = target && target.mods ? target : monsterInfo(target); return info ? info.mods[ability] ?? 0 : 0;
}
