/* MD-240 (owner, 2026-12-31): "Sometimes trigger one on one, and if the trapped player fails they are blind and taken to a future encounter (next new map) as a prisoner that must be saved."
   g.taken = undefined | [{id, c, p}]: the heroes who are gone: the place in g.cards they had, that entry, and their token. Out of g.cards they are in nobody's way: no turn, no share, no seat to fill.
   encpane.js lays them out in the next new place that has somebody to guard them: loot of kind 'npc' with `hero`, their cid. Freed (g/take), they stand there again, and in a fight they join it. Pure. */
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v), cidOf = x => x.c.card.cid, without = (o, k) => { const { [k]: _, ...rest } = o || {}; return rest; };
export const takenOf = g => g.taken || [];
const put = (g, list) => { const { taken: _t, ...rest } = g; return list.length ? { ...rest, taken: list } : rest; };
const upIn = (g, k) => k[0] === 'c' && !(g.dying || {})[k];
/** May a trap take this one? Only a hero of the table's own (a guest or another player would have nothing left to do), one at a time, and never the last one standing. */
export function mayTake(g, key) { const c = Object.values(g.cards || {}).find(x => !x.away && x.card && 'c:' + x.card.cid === key); return !!c && !!c.seat && !c.guest && !!(g.pos || {})[key] && upIn(g, key) && !takenOf(g).length && Object.keys(g.pos).some(k => k !== key && upIn(g, k)); }
export function take(g, key) {
  if (!mayTake(g, key)) return g; const [id, c] = Object.entries(g.cards).find(([, x]) => !x.away && 'c:' + x.card.cid === key);
  return { ...put(g, [...takenOf(g), { id, c, p: g.pos[key] }]), cards: without(g.cards, id), pos: without(g.pos, key), ...(g.enc ? { enc: { ...without(g.enc, 'snared'), queue: (g.enc.queue || []).filter(q => q.key !== key) } } : {}) };
}
/** Freed by `key` (or the DM). In a fight that is the action of whoever does it. */
export function release(g, l, key, said) {
  const x = takenOf(g).find(t => cidOf(t) === l.hero), rest = { ...g, exams: (g.exams || []).filter(e => e.item !== l.id), loot: g.loot.filter(q => q !== l) }; if (!x) return rest;
  const e = g.enc, fight = e && e.phase === 'combat' && key[0] === 'c', acts = fight && (e.acts[key] || rulesetOfTable(g).turn.unspent()), name = x.c.card.name;
  const o = { ...put(rest, takenOf(g).filter(t => t !== x)), cards: { ...g.cards, [x.id]: x.c }, pos: { ...g.pos, ['c:' + l.hero]: { ...x.p, x: l.x, y: l.y } }, ...(fight ? { enc: { ...e, acts: { ...e.acts, [key]: { ...acts, action: true } } } } : {}) };
  return tell(o, null, { k: 'loot', ...(key[0] === 'c' && said ? { a: key, w: `takes the sack off ${name}'s head` } : { w: `${name} is free again` }), say: { x: l.x, y: l.y, by: name, t: 'What took you so long?' } });
}
/** They are at the table again some other way: added from the bag, say. */
export const backAgain = (g, cid) => takenOf(g).some(x => cidOf(x) === cid) ? put(g, takenOf(g).filter(x => cidOf(x) !== cid)) : g;
export const cleanTaken = v => (Array.isArray(v) ? v : []).filter(x => isObj(x) && typeof x.id === 'string' && isObj(x.c) && isObj(x.c.card) && typeof x.c.card.cid === 'string' && isObj(x.p) && Number.isInteger(x.p.x) && Number.isInteger(x.p.y)).slice(0, 3);
/** Back to an earlier moment (`was` = who was gone then): who is gone now and was not is back in the party, and the other way round. */
export function rewound(g, was) {
  const then = cleanTaken(was), now = takenOf(g); if (!then.length && !now.length) return g;
  let cards = g.cards; for (const x of now) if (!then.some(y => cidOf(y) === cidOf(x))) cards = { ...cards, [x.id]: x.c };
  for (const y of then) for (const [id, c] of Object.entries(cards)) if (c.card.cid === cidOf(y)) cards = without(cards, id); return { ...put(g, then), cards };
}
