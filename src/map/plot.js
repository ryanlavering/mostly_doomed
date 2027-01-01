/* MD-244: the plot of a campaign: what the party has to understand, and the story maps that open when it does (docs/design/quests.md). Pure data, checked here; a bad one is refused with a word why.
   facts: [{id, says: the line the party learns, needs: [facts known before], by: [carriers]}]; a carrier is a clue as in stories.js, ['note', what lies there, what anybody sees, what it says] or ['who', a trade, what they say], ['cast', id of somebody of the cast, what they say] (MD-252), or ['chapter']: a story that ended well.
   places: [{map: id of a story map, heard: what people call it, knows: [facts], level, first?: the game begins there}]. */
import { cleanCast } from './cast.js';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', ID = /^[a-z0-9-]{1,16}$/, list = v => Array.isArray(v) ? v : [];
export const FACTS_MOST = 20, CARRIERS = 8;
class Bad extends Error {}
const need = (v, why) => { if (!v) throw new Bad(why); return v; };
const c2 = (v, cast) => cast.includes(v) && v;
function carrier(c, id, cast) {
  const [how, name, a, b] = list(c); if (how === 'chapter') return ['chapter'];
  if (how === 'note') return ['note', need(str(name, 40), `${id}: a note without a name`), str(a, 140), need(str(b, 160), `${id}: a note that says nothing`)];
  if (how === 'who') return ['who', need(str(name, 24), `${id}: somebody without a trade`), need(str(a, 160), `${id}: somebody who says nothing`)];
  if (how === 'cast') return ['cast', need(c2(name, cast), `${id}: nobody in the cast is called that`), need(str(a, 160), `${id}: somebody who says nothing`)];
  throw new Bad(`${id}: an unknown carrier`);
}
/** {plot: {facts, places}} when it is sound, else {why}. `maps`: the ids of the campaign's story maps. */
export function cleanPlot(j, maps = []) {
  try {
    need(isObj(j), 'no plot'); const facts = [], known = new Set(), who = cleanCast(j.cast, list(j.facts).map(f => isObj(f) ? f.id : '')); need(who.cast, who.why); const cast = who.cast.map(p => p.id); need(list(j.facts).length <= FACTS_MOST, 'too many facts');
    for (const f of list(j.facts)) {   // a fact needs only those before it, so there is always a way through
      const id = need(isObj(f) && ID.test(f.id) && f.id, 'a fact without an id'); need(!known.has(id), `two facts called ${id}`);
      const needs = list(f.needs).map(x => need(known.has(x) && x, `${id}: needs a fact that does not come before it`)), by = list(f.by).slice(0, CARRIERS).map(c => carrier(c, id, cast)); need(by.some(c => !['chapter', 'cast'].includes(c[0])), `${id}: nobody and nothing can bring it`);
      facts.push({ id, says: need(str(f.says, 160), `${id}: a fact without words`), needs, by }); known.add(id);
    }
    const places = list(j.places).map(p => { const map = need(isObj(p) && maps.includes(p.map) && p.map, 'a place without its story map'); return { map, heard: need(str(p.heard, 40), `${map}: nobody can say what it is called`), knows: list(p.knows).map(x => need(known.has(x) && x, `${map}: opens by a fact there is not`)), level: Math.max(1, Math.min(20, p.level | 0)), ...(p.first === true ? { first: true } : {}) }; }); need(places.filter(p => p.first).length < 2, 'two places to begin in');
    need(new Set(places.map(p => p.map)).size === places.length, 'one story map in two places'); return { plot: { facts, places, ...(cast.length ? { cast: who.cast } : {}) } };
  } catch (e) { if (e instanceof Bad) return { why: e.message }; throw e; }
}
/** The next fact the party can learn, or null. `known`: a Set of ids. */
export const dueFact = (plot, known) => plot.facts.find(f => !known.has(f.id) && f.needs.every(x => known.has(x))) || null;
/** The next story map to hear of, or null. `heard`: the maps they have heard of. */
export const duePlace = (plot, known, heard, level) => plot.places.find(p => !p.first && !heard.includes(p.map) && level >= p.level && p.knows.every(x => known.has(x))) || null;
/** A carrier as a clue to lay out (stories.js clueAt). `newName()`: a name for a person. */
export const clueOf = (c, newName = () => 'A stranger', castNow = () => null) => c[0] === 'cast' ? { how: 'who', cast: c[1], name: (castNow(c[1]) || {}).name || 'A stranger', look: (castNow(c[1]) || {}).look || '', text: c[2] } : c[0] === 'note' ? { how: 'note', name: c[1], look: c[2], text: c[3] } : { how: 'who', name: `${str(newName(), 14) || 'A stranger'}, ${c[1]}`, look: 'Looks as if there is something to tell.', text: c[2] };
