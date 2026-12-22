// v5.0 slice 5: weapon training, the ability a weapon uses, and what a weapon's rows are made of (docs/design/v5-roll-features.md section 3.4, 3.5).
// Pure: no DOM, no app state. characters.js turns the result into sheet rows.
import { modOf } from './sheetmath.js';
import { effectsOf } from './effects.js';
import { bonusOf } from './magicitems.js';

const SIMPLE = 'simple', MARTIAL = 'martial';
/* Weapon training by class (SRD 5.1): categories and named weapons. A class not listed (free-form) is taken as trained in everything. */
export const WEAPON_TRAINING = {
  barbarian: { cats: [SIMPLE, MARTIAL] }, fighter: { cats: [SIMPLE, MARTIAL] }, paladin: { cats: [SIMPLE, MARTIAL] }, ranger: { cats: [SIMPLE, MARTIAL] },
  cleric: { cats: [SIMPLE] }, warlock: { cats: [SIMPLE] }, artificer: { cats: [SIMPLE] },
  bard: { cats: [SIMPLE], named: ['crossbow, hand', 'longsword', 'rapier', 'shortsword'] },
  rogue: { cats: [SIMPLE], named: ['crossbow, hand', 'longsword', 'rapier', 'shortsword'] },
  monk: { cats: [SIMPLE], named: ['shortsword'] },
  druid: { cats: [], named: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'] },
  sorcerer: { cats: [], named: ['dagger', 'dart', 'sling', 'quarterstaff', 'crossbow, light'] },
  wizard: { cats: [], named: ['dagger', 'dart', 'sling', 'quarterstaff', 'crossbow, light'] },
};
const SPECIES_NAMED = [[/\bdwarf\b/i, ['battleaxe', 'handaxe', 'light hammer', 'warhammer']], [/high elf/i, ['longsword', 'shortsword', 'shortbow', 'longbow']]];
const lc = s => String(s || '').trim().toLowerCase();
/** Is this character trained with this pack weapon? Unknown class: yes (nothing is flagged). */
export function trainedWith(ch, w) {
  const t = WEAPON_TRAINING[lc(ch && ch.class)]; if (!t) return true;
  const cat = lc(w.category).startsWith('simple') ? SIMPLE : lc(w.category).startsWith('martial') ? MARTIAL : null, name = lc(w.name);
  if (cat && t.cats.includes(cat)) return true; if ((t.named || []).includes(name)) return true;
  for (const [re, names] of SPECIES_NAMED) if (re.test(String((ch && ch.species) || '')) && names.includes(name)) return true;
  return false;
}
/** Monk martial arts die by level. */
export const martialDie = level => level >= 17 ? 10 : level >= 11 ? 8 : level >= 5 ? 6 : 4;

const WEAPON_GATES = ['ranged', 'melee', 'one-handed', 'two-handed'];
export const weaponGateOk = (g, c) => g === 'ranged' ? c.ranged : g === 'melee' ? !c.ranged : g === 'one-handed' ? !c.ranged && !c.twoHanded && c.lone : g === 'two-handed' ? !c.ranged && c.twoHanded : false;
export const isWeaponGate = g => WEAPON_GATES.includes(g);

const HAND_TYPES = ['melee', 'ranged', 'twohand'];
/** PD-365: what is in the two hands. Equipped weapons and a shield, in list order, take hands until they are full (a two-handed weapon takes both, anything else one); the rest of what is equipped is carried.
    `ref.dropped(id)` lists items dropped in the current fight: they are out of hand. o = {equip: id, unequip: id, undrop: id} asks "what if". Returns {held, carried, dropped, stowed, used}, each an array of {id, name, need, kind:'weapon'|'shield', item, rec}. */
export function handsOf(ch, ref, o = {}) {
  const gone = new Set((ch && ref && typeof ref.dropped === 'function' ? ref.dropped(ch.id) : []) || []), out = { held: [], carried: [], dropped: [], stowed: [], used: 0 };
  const next = o.equip || o.undrop, items = (ch && ch.items) || [];   // what is already in hand keeps its hand; the thing being taken up comes last, wherever it is on the list (run 9 friction 010: a bow listed above two daggers pushed them out)
  for (const it of next ? [...items.filter(i => i.id !== next), ...items.filter(i => i.id === next)] : items) {
    const shield = it.type === 'shield', wtype = HAND_TYPES.includes(it.type); if (!shield && !wtype) continue;
    const rec = wtype && ref && ref.weapon ? weaponRec(ref, it.name) : null; if (wtype && !rec) continue;
    const need = shield ? 1 : (/two-handed/.test(lc(rec.properties)) || it.type === 'twohand' ? 2 : 1), row = { id: it.id, name: it.name, need, kind: shield ? 'shield' : 'weapon', item: it, rec };
    const on = next === it.id ? true : o.unequip === it.id ? false : !!it.equipped;
    if (gone.has(it.id) && o.undrop !== it.id) out.dropped.push(row);   // on the floor, whatever the Equipped box says
    else if (!on) out.stowed.push(row);
    else if (out.used + need <= 2) { out.held.push(row); out.used += need; }
    else out.carried.push(row);
  }
  return out;
}

/** The pack record behind an item's name: "+1 Longsword", "Longsword +1", "Silvered Dagger" and "Adamantine Mace" are a longsword, a dagger and a mace (PD-368; the bonus itself is read by bonusOf). */
export const weaponRec = (ref, name) => ref.weapon(name) || ref.weapon(String(name || '').replace(/\s*\+\s*\d\b\s*/, ' ').replace(/\b(silver(ed)?|adamant(ine)?|magic(al)?)\b/ig, ' ').replace(/[(),]/g, ' ').replace(/\s+/g, ' ').trim()) || null;
/** Everything the equipped weapons need to know about each other: who is the off-hand, whether a shield is carried. Only what is in hand counts (see handsOf). */
export function wieldOf(ch, ref) {
  const list = [], hands = handsOf(ch, ref), shield = hands.held.some(h => h.kind === 'shield'), held = new Set(hands.held.map(h => h.id));
  for (const it of (ch && ch.items) || []) {
    if (!held.has(it.id) || !HAND_TYPES.includes(it.type)) continue;
    const w = weaponRec(ref, it.name); if (!w) continue;
    const props = lc(w.properties), ranged = /ranged/.test(lc(w.category)) || it.type === 'ranged';
    list.push({ it, w, props, ranged, twoRaw: /two-handed/.test(props) || it.type === 'twohand', light: /\blight\b/.test(props), finesse: /finesse/.test(props), versatile: ((/versatile \((\d+d\d+)\)/.exec(props)) || [])[1] || null });
  }
  const melee = list.filter(x => !x.ranged && !x.twoRaw), off = melee.length >= 2 && melee[0].light && melee[1].light ? melee[1].it.id : null;
  return { list, shield, off, others: id => list.filter(x => x.it.id !== id).length };
}

/** The ability a weapon uses: the item's own choice, else Dex for ranged, the better of Str and Dex for finesse, else Str. */
export function weaponAbility(ch, x) {
  if (x.it.ability === 'str' || x.it.ability === 'dex') return x.it.ability;
  return x.ranged ? 'dex' : x.finesse && modOf(ch, 'dex') > modOf(ch, 'str') ? 'dex' : 'str';
}

/** Style effects (gate `weapon`) that apply to one row: [{kind, amount|reroll, src}]. */
export function styleFx(ch, tag, c) {
  const out = [];
  for (const e of effectsOf(ch)) {
    if (!e.when || e.when.weapon === undefined || !(e.on || []).includes(tag) || !weaponGateOk(e.when.weapon, c)) continue;
    if (e.kind === 'bonus' && e.amount) out.push({ kind: 'bonus', amount: e.amount, src: e.src, note: e.note });
    else if (e.kind === 'crit' && e.n) out.push({ kind: 'critdice', n: e.n, src: e.src, note: e.note });
    else if (e.kind === 'reroll' && e.die === 'damage') { const m = /^(<=|>=|<|>)?(\d+)$/.exec(String(e.at)); if (m) out.push({ kind: 'reroll', reroll: { op: m[1] || '=', v: +m[2] }, src: e.src, note: e.note }); }
  }
  return out;
}
