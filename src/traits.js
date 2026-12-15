// Character traits and the one place a roll meets its character (docs/design/characters-spike.md, "The one seam").
// Pure: works on the parsed roll model {terms, mod, stats, group}, never on text, so the grammar pass can change the spelling without touching this.
import { statValue, signed, profOf } from './characters.js';
import { conditionDice } from './dmkit.js';

/* A trait is a named bundle that edits the roll for rolls whose tags overlap its own. transform(terms) returns the new terms, or null when it has nothing to do. */
/* Traits as rewrite rules (owner 2026-12-11): most always-on traits are "a plain d20 becomes a d20 with a suffix", written the way a player would type it:
     rule: 'd20 -> d20r1'     (Halfling Lucky: reroll a natural 1)      rule: 'd20 -> d20adv'   (advantage)      rule: 'd20 -> d20dis'   (disadvantage)
   A reroll rule applies to every d20 that does not reroll yet (kept dice included); advantage and disadvantage only to a single d20 with nothing on it. Anything already shaped is left alone, so rules never stack. Flat bonuses use bonus(character). */
export function applyRule(rule, terms) {
  const m = /^d20\s*->\s*d20(r(?:<=|>=|<|>)?\d+|adv|dis)$/.exec(rule || ''); if (!m) return null;
  const suf = m[1]; let changed = false;
  const out = terms.map(t => {
    if (t.sides !== 20 || t.faces) return t;   // custom faces are left alone
    if (suf === 'adv' || suf === 'dis') { if (t.count !== 1 || t.keep) return t; changed = true; return { ...t, count: 2, keep: { mode: suf === 'adv' ? 'h' : 'l', n: 1 } }; }   // advantage goes on one plain d20 only; a reroll already on it (Halfling Lucky) stays, so a Halfling can still have advantage (round 10)
    if (t.reroll) return t;   // a die that already rerolls is not given a second reroll rule
    changed = true; const r = /^r(<=|>=|<|>)?(\d+)$/.exec(suf); return { ...t, reroll: { op: r[1] || '=', v: +r[2] } };
  });
  return changed ? out : null;
}
const luckyReport = detail => { const m = String(detail).match(/\b1→\d+/g); return m ? 'Lucky: ' + m.join(', ') : null; };   // nothing to report when no 1 came up   // read back from the roll's own detail text (the engine's log line)
export const TRAITS = {
  'halfling-lucky': { requires: { species: 'halfling' }, name: 'Halfling Lucky', tags: ['attack', 'check', 'save'], rule: 'd20 -> d20r1', summary: 'When you roll a 1 on a d20 for an attack, check or save, reroll the die and use the new roll.', note: 'Lucky: a natural 1 is rerolled', report: luckyReport },
  'feral-instinct': { requires: { class: 'barbarian' }, name: 'Feral Instinct', tags: ['initiative'], rule: 'd20 -> d20adv', summary: 'Barbarian: you have advantage on initiative rolls.', note: 'Feral Instinct: advantage on initiative' },
  rage: { requires: { class: 'barbarian' }, toggle: true, abilities: ['str'], name: 'Rage', tags: ['check', 'save'], rule: 'd20 -> d20adv', summary: 'Barbarian, while raging (switch it on in the sheet): advantage on Strength checks and Strength saving throws.', note: 'Rage: advantage on Strength' },
  alert: { name: 'Alert', tags: ['initiative'], bonus: () => 5, summary: 'Feat: +5 to initiative.', note: 'Alert: +5 to initiative' },
  'jack-of-all-trades': { requires: { class: 'bard' }, name: 'Jack of All Trades', tags: ['untrained'], bonus: ch => Math.floor(profOf(ch) / 2), summary: 'Bard: add half your proficiency bonus (rounded down) to any skill check you are not proficient in.', note: 'Jack of All Trades: half proficiency added' },
};

/**
 * Resolve a roll for a character: stat names become numbers and the character's traits edit the dice.
 *   roll: {terms, mod, stats?:[{name,sign}], group?}   tags: ['attack'|'check'|'save'|...]   character: the character, or null/undefined for none
 * Returns {terms, mod, group?, applied:[{name,sign,value}], notes:[{trait,text}], modText} or {error}.
 * Nothing in `roll` or `character` is changed; `applied` is what the log keeps, so a later sheet edit cannot rewrite history.
 */
export function resolveRoll(roll, character, tags = [], table = TRAITS) {
  let mod = roll.mod || 0, terms = structuredClone(roll.terms);
  const applied = [], notes = [];
  for (const s of roll.stats || []) {
    if (!character) return { error: `${s.name} needs a character` };
    const v = statValue(character, s.name);
    if (v === null) return { error: `${s.name} is not a stat` };
    mod += s.sign * v; applied.push({ name: s.name, sign: s.sign, value: v });
  }
  const act = (character && character.active) || {};
  for (const id of (character && character.traits) || []) {
    const tr = table[id];
    if (!tr || !tr.tags.some(t => tags.includes(t))) continue;
    if (tr.toggle && !act[id]) continue;                                   // a situational trait (Rage) works only while it is switched on
    if (tr.abilities && !tr.abilities.includes(roll.ability)) continue;      // and only for the abilities it names
    let used = false;
    if (tr.rule) { const next = applyRule(tr.rule, terms); if (next) { terms = next; used = true; } }
    if (tr.bonus) { const b = tr.bonus(character); if (b) { mod += b; used = true; } }
    if (tr.transform) { const next = tr.transform(terms); if (next) { terms = next; used = true; } }
    if (used) notes.push({ trait: id, name: tr.name, text: tr.note });
  }
  if (['attack', 'check', 'save', 'initiative'].some(t => tags.includes(t))) {   // universal toggles (PD-142.14.52) and, since v5.0, conditions: all sources are collected, then advantage and disadvantage cancel each other. Toggles clear after one roll (main.js)
    const cd = conditionDice(character && character.conditions, tags, roll.ability), adv = [...(act.adv ? ['switched on'] : []), ...cd.adv], dis = [...(act.dis ? ['switched on'] : []), ...cd.dis];
    const why = l => l.map(x => x === 'switched on' ? 'switched on' : x).join(', ');
    if (adv.length && dis.length) notes.push({ trait: 'advdis', name: 'Advantage and disadvantage', text: `Advantage (${why(adv)}) and disadvantage (${why(dis)}) cancel: a straight roll` });
    else if (adv.length || dis.length) { const isAdv = adv.length > 0, src = isAdv ? adv : dis, next = applyRule(isAdv ? 'd20 -> d20adv' : 'd20 -> d20dis', terms);
      if (next) { terms = next; const toggleOnly = src.length === 1 && src[0] === 'switched on'; notes.push({ trait: isAdv ? 'adv' : 'dis', name: isAdv ? 'Advantage' : 'Disadvantage', text: toggleOnly ? (isAdv ? 'Advantage (switched on)' : 'Disadvantage (switched on)') : `${isAdv ? 'Advantage' : 'Disadvantage'}: ${why(src)}` }); } }
  }
  const modText = applied.map(a => `${signed(a.sign * a.value)} ${a.name}`).join(' ');
  return { terms, mod, ...(roll.group > 1 ? { group: roll.group } : {}), applied, notes, modText };
}

/** What the traits did to a finished roll, one line each, for the result and the log. `notes` is resolveRoll's notes. */
export function traitReports(notes, detail, table = TRAITS) {
  return notes.map(n => { const tr = table[n.trait]; return tr && tr.report ? tr.report(detail) : n.text; }).filter(Boolean);
}

/** Does a trait fit this character? Used to filter the Edit list when the standard rules are on. A trait with no `requires` fits everyone. */
export function traitFits(tr, ch) {
  const r = tr && tr.requires; if (!r) return true;
  const eq = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  return (!r.species || eq(ch.species, r.species)) && (!r.class || eq(ch.class, r.class));
}
