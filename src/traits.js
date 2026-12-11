// Character traits and the one place a roll meets its character (docs/design/characters-spike.md, "The one seam").
// Pure: works on the parsed roll model {terms, mod, stats, group}, never on text, so the grammar pass can change the spelling without touching this.
import { statValue, signed } from './characters.js';

/* A trait is a named bundle that edits the roll for rolls whose tags overlap its own. transform(terms) returns the new terms, or null when it has nothing to do. */
export const TRAITS = {
  'halfling-lucky': {
    name: 'Halfling Lucky', tags: ['attack', 'check', 'save'],
    summary: 'When you roll a 1 on a d20 for an attack, check or save, reroll the die and use the new roll.',
    note: 'Lucky: a natural 1 is rerolled',
    report(detail) { const m = String(detail).match(/\b1→\d+/g); return m ? 'Lucky: ' + m.join(', ') : 'Lucky: no 1 rolled'; },   // what happened, read back from the roll's own detail text (the engine writes a rerolled die as 1→14)
    transform(terms) {   // reroll a natural 1, once per die, before keep/drop (the engine's existing r1); d20 terms that already reroll are left alone
      let changed = false;
      const out = terms.map(t => { if (t.sides !== 20 || t.reroll || t.faces) return t; changed = true; return { ...t, reroll: { op: '=', v: 1 } }; });
      return changed ? out : null;
    },
  },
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
  for (const id of (character && character.traits) || []) {
    const tr = table[id];
    if (!tr || !tr.tags.some(t => tags.includes(t))) continue;
    const next = tr.transform(terms);
    if (!next) continue;
    terms = next; notes.push({ trait: id, name: tr.name, text: tr.note });
  }
  const modText = applied.map(a => `${signed(a.sign * a.value)} ${a.name}`).join(' ');
  return { terms, mod, ...(roll.group > 1 ? { group: roll.group } : {}), applied, notes, modText };
}

/** What the traits did to a finished roll, one line each, for the result and the log. `notes` is resolveRoll's notes. */
export function traitReports(notes, detail, table = TRAITS) {
  return notes.map(n => { const tr = table[n.trait]; return tr && tr.report ? tr.report(detail) : n.text; });
}
