// Character traits and the one place a roll meets its character (docs/design/characters-spike.md, "The one seam").
// Pure: works on the parsed roll model {terms, mod, stats, group}, never on text, so the grammar pass can change the spelling without touching this.
import { statValue, signed, profOf } from './characters.js';
import { conditionDice } from './dmkit.js';
import { UNIVERSAL, FEATURES, effectsOf, isStatic } from './effects.js';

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
/* The trait table the sheet UI reads (name, summary, requires, toggle, tags), built from the feature data in effects.js. */
const tagsOf = f => [...new Set(f.effects.flatMap(e => e.on || (e.kind === 'prof' && e.what === 'untrained' ? ['untrained'] : [])))];
const traitOf = f => ({ ...(f.requires ? { requires: f.requires } : {}), ...(f.toggle ? { toggle: true } : {}), name: f.name, tags: tagsOf(f), summary: f.summary, note: f.note, ...(f.id === 'halfling-lucky' ? { report: luckyReport } : {}) });
/* switches anyone can receive (Bless, Bane, Guidance): the sheet shows them for every character; they are not traits to pick */
export const SWITCHES = Object.fromEntries(Object.values(UNIVERSAL).map(f => [f.id, traitOf(f)]));
export const TRAITS = Object.fromEntries(Object.values(FEATURES).map(f => [f.id, { ...(f.requires ? { requires: f.requires } : {}), ...(f.toggle ? { toggle: true } : {}), name: f.name, tags: tagsOf(f), summary: f.summary, note: f.note, ...(f.id === 'halfling-lucky' ? { report: luckyReport } : {}) }]));


/**
 * Resolve a roll for a character: stat names become numbers and the character's traits edit the dice.
 *   roll: {terms, mod, stats?:[{name,sign}], group?}   tags: ['attack'|'check'|'save'|...]   character: the character, or null/undefined for none
 * Returns {terms, mod, group?, applied:[{name,sign,value}], notes:[{trait,text}], modText} or {error}.
 * Nothing in `roll` or `character` is changed; `applied` is what the log keeps, so a later sheet edit cannot rewrite history.
 */
export function resolveRoll(roll, character, tags = [], effects = null) {
  let mod = roll.mod || 0, terms = structuredClone(roll.terms);
  const applied = [], notes = [], consumed = [];
  for (const s of roll.stats || []) {
    if (!character) return { error: `${s.name} needs a character` };
    const v = statValue(character, s.name);
    if (v === null) return { error: `${s.name} is not a stat` };
    mod += s.sign * v; applied.push({ name: s.name, sign: s.sign, value: v });
  }
  const act = (character && character.active) || {}, fx = Array.isArray(effects) ? effects : effectsOf(character);
  const extra = [], scope = {}; for (const e of fx) if (e.kind === 'toggle') scope[e.id] = e.scope || 'sticky';
  const advS = [], disS = [];   // advantage and disadvantage sources, from features, switches and conditions: they cancel as a whole (v5.0)
  for (const e of fx) {
    if (!(e.on || e.kind === 'prof') || (e.on && !e.on.some(t => tags.includes(t)))) continue;
    if (e.kind === 'prof' && !(e.what === 'untrained' && tags.includes('untrained'))) continue;
    if (!gateOk(e.when, act, roll.ability, tags)) continue;
    if (roll.sheet && isStatic(e)) {   // a sheet row already carries its static effects in its number: only name the source in the roll's notes
      if ((e.kind === 'bonus' && e.amount) || (e.kind === 'prof' && (e.round === 'up' ? Math.ceil : Math.floor)(profOf(character) * e.rank))) notes.push({ trait: e.featureId, name: e.src, text: e.note });
      continue;
    }
    if (e.when && e.when.offer !== undefined && !consumed.includes('offer:' + e.when.offer)) consumed.push('offer:' + e.when.offer);   // an offer (Dwarven Resilience vs poison) is used up by the roll it fed
    if (e.when && e.when.toggle !== undefined && scope[e.when.toggle] === 'roll' && !consumed.includes(e.when.toggle)) consumed.push(e.when.toggle);   // a one-roll switch (Guidance) is used up by the roll it fed
    if (e.kind === 'adv') advS.push({ label: e.src, id: e.featureId, text: e.note });
    else if (e.kind === 'dis') disS.push({ label: e.src, id: e.featureId, text: e.note });
    else if (e.kind === 'reroll' && e.die === 'd20') { const next = applyRule(`d20 -> d20r${e.at}`, terms); if (next) { terms = next; notes.push({ trait: e.featureId, name: e.src, text: e.note, reroll: true }); } }
    else if (e.kind === 'dice') { const n = (e.n === undefined ? 1 : e.n) * (roll.crit ? 2 : 1); if (!n) continue; extra.push({ count: n, sides: +String(e.die).slice(1), ...(e.sign < 0 ? { neg: true } : {}), src: e.src }); notes.push({ trait: e.featureId, name: e.src, text: e.note }); }
    else if (e.kind === 'bonus' && e.amount) { mod += e.amount; notes.push({ trait: e.featureId, name: e.src, text: e.note }); }
    else if (e.kind === 'min') { let hit = false; terms = terms.map(t => { if (t.sides !== 20 || t.faces || (t.min || 0) >= e.value) return t; hit = true; return { ...t, min: e.value }; }); if (hit) notes.push({ trait: e.featureId, name: e.src, text: e.note }); }
    else if (e.kind === 'prof') { const b = (e.round === 'up' ? Math.ceil : Math.floor)(profOf(character) * e.rank); if (b) { mod += b; notes.push({ trait: e.featureId, name: e.src, text: e.note }); } }
  }
  if (['attack', 'check', 'save', 'initiative'].some(t => tags.includes(t))) {   // universal toggles (PD-142.14.52) and conditions join the same pool; toggles clear after the roll that used them (consumed)
    const sight = !!act.notinsight, cd = conditionDice(character && sight ? (character.conditions || []).filter(x => String(x.name || x).toLowerCase() !== 'frightened') : character && character.conditions, tags, roll.ability, character && character.exhaustion), others = [];
    if (sight && cleanHas(character && character.conditions, 'frightened')) { consumed.push('notinsight'); notes.push({ trait: 'cond', name: 'Frightened', text: 'Frightened: the source is not in sight this roll' }); }
    if (act.adv) { advS.push({ label: 'switched on', toggle: 'adv' }); consumed.push('adv'); }
    if (act.dis) { disS.push({ label: 'switched on', toggle: 'dis' }); consumed.push('dis'); }
    for (const c of cd.adv) advS.push({ label: c, cond: true }); for (const c of cd.dis) disS.push({ label: c, cond: true });
    const names = l => l.map(x => x.label).join(', ');
    if (advS.length && disS.length) notes.push({ trait: 'advdis', name: 'Advantage and disadvantage', text: `Advantage (${names(advS)}) and disadvantage (${names(disS)}) cancel: a straight roll` });
    else if (advS.length || disS.length) {
      const isAdv = advS.length > 0, src = isAdv ? advS : disS, next = applyRule(isAdv ? 'd20 -> d20adv' : 'd20 -> d20dis', terms);
      if (next) {
        terms = next;
        for (const x of src) if (x.id) notes.push({ trait: x.id, name: x.label, text: x.text });   // a feature keeps its own note ("Rage: advantage on Strength")
        const generic = src.filter(x => !x.id);
        if (generic.length) { const only = generic.length === 1 && generic[0].toggle; notes.push({ trait: isAdv ? 'adv' : 'dis', name: isAdv ? 'Advantage' : 'Disadvantage', text: only ? (isAdv ? 'Advantage (switched on)' : 'Disadvantage (switched on)') : `${isAdv ? 'Advantage' : 'Disadvantage'}: ${names(generic)}` }); }
      }
    }
  }
  if (['attack', 'check', 'save'].some(t => tags.includes(t))) for (const k of Object.keys(act)) {   // Bardic Inspiration held (JC-31): the die is added to the next d20 roll, then used up
    const m = /^inspired:d(6|8|10|12)$/.exec(k); if (!m) continue;
    extra.push({ count: 1, sides: +m[1], src: 'Bardic Inspiration' }); consumed.push(k); notes.push({ trait: 'inspired', name: 'Bardic Inspiration', text: `Bardic Inspiration: +1d${m[1]}` }); break; }
  terms = [...terms, ...extra];
  const modText = applied.map(a => `${signed(a.sign * a.value)} ${a.name}`).join(' ');
  return { terms, mod, ...(roll.group > 1 ? { group: roll.group } : {}), applied, notes, modText, consumed };
}
const cleanHas = (conds, n) => (conds || []).some(x => String(x.name || x).toLowerCase() === n);
/** Does an effect's gate hold? Slice 1 knows toggle, ability and offer; gates for later slices (armor, weapon...) do not hold yet, so those effects stay off. */
function gateOk(when, act, ability, tags = []) {
  if (!when) return true;
  for (const [k, v] of Object.entries(when)) {
    if (k === 'toggle') { if (!act[v]) return false; }
    else if (k === 'offer') { if (!act['offer:' + v]) return false; }
    else if (k === 'proficient') { if ((!tags.includes('untrained') && tags.includes('skill')) !== !!v) return false; }   // a skill you are trained in (not untrained)
    else if (k === 'unspelled') { if (tags.includes('spell')) return false; }   // MD-52: a weapon, not a spell attack
    else if (k === 'ability') { if (!v.includes(ability)) return false; }
    else return false;
  }
  return true;
}

/** What the traits did to a finished roll, one line each, for the result and the log. `notes` is resolveRoll's notes. A reroll is told only when it happened, whichever pack the trait came from. */
export function traitReports(notes, detail, table = TRAITS) {
  return notes.map(n => { const tr = table[n.trait]; return tr && tr.report ? tr.report(detail) : n.reroll && detail ? luckyReport(detail) : n.text; }).filter(Boolean);
}

/** Does a trait fit this character? Used to filter the Edit list when the standard rules are on. A trait with no `requires` fits everyone. */
export function traitFits(tr, ch) {
  const r = tr && tr.requires; if (!r) return true;
  const eq = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  return (!r.species || eq(ch.species, r.species)) && (!r.class || [].concat(r.class).some(c => eq(ch.class, c)));
}
