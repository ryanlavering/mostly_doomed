/* The silly backstory generator (pure). genBackstory(rng, character, locks) picks one entry per part from the data tables, favouring entries tagged for the
   character's species, class or alignment, and keeping any part the caller has locked. rng is a function returning [0,1) (the app's seeded one under ?seed=N). */
import { ORIGINS, EVENTS, MOTIVATIONS, QUIRKS } from './backstory-data.js';
const low = v => String(v || '').trim().toLowerCase();
const text = e => (typeof e === 'string' ? e : e.t);
/** Entries that fit the character: untagged ones always; tagged ones when a tag matches. Tagged matches are weighted x3 so a fit is likely but not certain. */
function pool(table, ch) {
  const out = [];
  for (const e of table) {
    if (typeof e === 'string') { out.push(e); continue; }
    const tags = [['species', low(ch && ch.species)], ['class', low(ch && ch.class)], ['align', low(ch && ch.alignment)]].filter(([k]) => e[k]);
    if (tags.length && tags.every(([k, v]) => e[k].includes(v))) out.push(e, e, e);
  }
  return out;
}
const pick = (rng, list, not) => { const l = not ? list.filter(x => !not.includes(text(x))) : list; return l.length ? l[Math.min(l.length - 1, Math.floor(rng() * l.length))] : null; };
/** Returns {origin, events:[a, b], motivation, quirk} (strings). locks = same shape with only the parts to keep (events may be [a, null] to keep one). */
export function genBackstory(rng, ch, locks = {}) {
  const lk = locks || {}, ev = Array.isArray(lk.events) ? lk.events : [];
  const e1 = ev[0] || text(pick(rng, pool(EVENTS, ch))), e2 = ev[1] || text(pick(rng, pool(EVENTS, ch), [e1]));
  return {
    origin: lk.origin || text(pick(rng, pool(ORIGINS, ch))), events: [e1, e2],
    motivation: lk.motivation || text(pick(rng, pool(MOTIVATIONS, ch))), quirk: lk.quirk || text(pick(rng, pool(QUIRKS, ch)))
  };
}
/** Join the parts into a short paragraph. Every part is a verb phrase, so each sentence starts with the name (events two onward with "later, they"). */
export function renderBackstory(parts, name = 'They') {
  const n = String(name || 'They').trim() || 'They', f = x => String(x).replace(/\{name\}/g, n).replace(/[.!?]+$/, '');
  return [`${n} ${f(parts.origin)}.`, `${n} ${f(parts.events[0])}.`, `Later, they ${f(parts.events[1])}.`, `${n} ${f(parts.motivation)}.`, `${n} ${f(parts.quirk)}.`].join(' ');
}
