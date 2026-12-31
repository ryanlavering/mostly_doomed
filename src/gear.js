// Is a found thing better than what this character uses, and what would they put away for it? (owner, 2026-12-23: "Are bots smart enough to equip better weapons and armor if they find them?")
// 5e, or by the ways a rule set hands over as `by` {ac(ch) -> {ac, warnings, speed}, trained(ch, rec), sneaks(rec)}. Pure: no DOM, no app state. It tries the change on a copy and lets the sheet's own rules (armor.js, weapons.js, characters.js) say what comes of it, so training, Strength, Dexterity, hands and +1 all count.
import { sheetRolls, DEFAULT_RULES } from './characters.js';
import { acOf as fiveAc } from './armor.js';
import { handsOf, wieldOf, weaponRec, trainedWith as fiveTrained } from './weapons.js';

const avg = r => (r ? (r.terms || []).reduce((n, t) => n + t.count * (t.sides + 1) / 2, 0) + (r.bonus || 0) : 0);
/** What an equipped weapon is worth a turn: its average damage times the chance to hit armor class 14. */
function worth(ch, ref) {
  const rows = sheetRolls(ch, ref), out = {};
  for (const r of rows) if (r.kind === 'ATTACK' && r.key.startsWith('atk:') && r.key !== 'atk:unarmed') { const id = r.key.slice(4), d = rows.find(x => x.key === 'dmg2:' + id) || rows.find(x => x.key === 'dmg:' + id); out[id] = Math.max(.05, Math.min(.95, (21 - (14 - r.bonus)) / 20)) * (d ? avg(d) : r.flat || 0); }
  return out;
}
const put = (ch, on, off) => ({ ...ch, items: ch.items.map(i => i.id === on ? { ...i, equipped: true } : off.includes(i.id) ? { ...i, equipped: false } : i) });
/** {items, off: [names put away], gain, what: 'armor'|'weapon', ac: [before, after]} when `itemId` is better than what it would replace; else null. */
export function betterGear(ch, ref, itemId, by = null) {
  const acOf = by ? by.ac : fiveAc, trainedWith = by ? by.trained : fiveTrained;
  const it = ch && (ch.items || []).find(i => i.id === itemId); if (!it || it.equipped || (!by && ch.system && ch.system !== DEFAULT_RULES)) return null;
  const was = acOf(ch, ref), nameOf = id => ch.items.find(i => i.id === id).name;
  if (it.type === 'armor' || it.type === 'shield') {
    const off = ch.items.filter(i => i.equipped && i.type === it.type).map(i => i.id), next = put(ch, itemId, off), now = acOf(next, ref), had = handsOf(ch, ref), has = handsOf(next, ref);
    if (now.ac <= was.ac || now.warnings.length > was.warnings.length || (now.speed && !was.speed)) return null;   // no better, not trained with it, or too heavy
    if (had.held.some(h => h.kind === 'weapon' && !has.held.some(x => x.id === h.id))) return null;   // a shield is not worth the weapon
    return { items: next.items, off: off.map(nameOf), gain: now.ac - was.ac, what: 'armor', ac: [was.ac, now.ac], ...(by && it.type === 'shield' ? { shield: true } : {}) };
  }
  const rec = ['melee', 'ranged', 'twohand'].includes(it.type) && ref.weapon ? weaponRec(ref, it.name) : null, cls = String(ch.class || '').trim().toLowerCase();
  if (!rec || !trainedWith(ch, rec) || cls === 'monk') return null;   // a monk's own art stays
  const far = r => /ranged/i.test(r.category || ''), base = worth(ch, ref), wield = wieldOf(ch, ref), mine = wield.list.filter(x => x.ranged === far(rec));
  if (cls === 'rogue' && !far(rec) && !(by ? by.sneaks(rec) : /finesse/i.test(rec.properties || ''))) return null;   // no Sneak Attack with it
  if (!mine.length && wield.list.length) return null;   // of a kind they do not use
  let best = null;
  for (const x of mine.length ? mine : [null]) {
    const off = x ? [x.it.id] : [], next = put(ch, itemId, off), after = worth(next, ref), held = handsOf(next, ref), gain = (after[itemId] || 0) - (x ? base[x.it.id] || 0 : 0);
    if (!after[itemId] || gain < .25 || acOf(next, ref).ac < was.ac || held.carried.length > handsOf(ch, ref).carried.length || (wield.off && !wieldOf(next, ref).off)) continue;   // nothing else may fall out of their hands for it
    if (!best || gain > best.gain) best = { items: next.items, off: off.map(nameOf), gain, what: 'weapon', ac: [was.ac, was.ac] };
  }
  return best;
}
/** The words for the log, without a name in front: "puts on Chain Mail (armor class 13 to 16)". Not "AC 13": the log strips that from every line, for the monsters' sake (scrub in table/events.js), and left "( to 16)" (MD-248). */
export const gearWords = (name, r) => r.shield ? `takes ${name} in hand` : r.what === 'armor' ? `puts on ${name} (armor class ${r.ac[0]} to ${r.ac[1]})` : `takes up ${name}${r.off.length ? ` and puts ${r.off.join(' and ')} away` : ''}`;
