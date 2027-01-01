/* MD-244: the quests everybody knows of. Pure (no DOM, no storage). g.quests = {list: [{id, kind, title, giver, todo, where: what people call the goal, goal, home: places of g.world, pay, st: 'open' | 'back' (done there, to be told at home) | 'done' | 'late' | 'drop'}], hand?: the one a person wants first}, by g/quest from the DM's device; it is not there until somebody asks for something. */
import { tell } from './events.js';
export const OPEN_MOST = 3, LIST_MOST = 30;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', PLACE = /^p\d{1,4}$/;
export const questsOf = g => (g.quests || {}).list || [];
export const openQuests = g => questsOf(g).filter(q => q.st === 'open' || q.st === 'back');
/** Where a quest takes the party now. */
export const aimOf = q => q.st === 'back' ? q.home : q.goal;
/** The quest in hand: the one somebody picked; else the one that only has to be told at home; else the nearest. null without one. */
export function handOf(g) {
  const l = openQuests(g), pl = (g.world || {}).places || {}, here = pl[(g.world || {}).here], far = q => { const p = pl[aimOf(q)]; return here && p ? Math.abs(p.at[0] - here.at[0]) + Math.abs(p.at[1] - here.at[1]) + Math.abs(p.at[2] - here.at[2]) : 99; };
  return l.find(q => q.id === (g.quests || {}).hand) || [...l].sort((a, b) => (b.st === 'back') - (a.st === 'back') || far(a) - far(b))[0] || null;
}
/** What it does to a vote to stand or flee, in points of nerve: what they came for is in this place, or it waits elsewhere. */
export const questNerve = g => { const here = (g.world || {}).here, l = openQuests(g); return !here || !l.length ? 0 : l.some(q => q.st === 'open' && q.goal === here) ? 2 : -1; };
/** g/quest {add: {…}} | {id, st, fact words: w, pay to: key} | {hand: id | ''} | {clear: true}; from the DM's device only. */
export function reduceQuests(g, op, { dm }) {
  switch (op.k) { case 'g/quest': break; default: return undefined; }
  const d = isObj(op.d) ? op.d : {}, s = g.quests || { list: [] }, put = o => ({ ...g, quests: { ...s, ...o } }); if (op.a !== dm) return g;
  if (d.clear === true) { const { quests: _q, ...rest } = g; return g.quests ? rest : g; }
  if (isObj(d.add)) {
    const a = d.add, q = { id: str(a.id, 12), kind: str(a.kind, 10), title: str(a.title, 60), giver: str(a.giver, 60), todo: str(a.todo, 80), where: str(a.where, 40), goal: str(a.goal, 6), home: str(a.home, 6), pay: str(a.pay, 60), st: 'open' };
    if (!/^\w{1,12}$/.test(q.id) || !q.title || !q.todo || !PLACE.test(q.goal) || !PLACE.test(q.home) || s.list.some(x => x.id === q.id) || openQuests(g).length >= OPEN_MOST) return g;
    return tell(put({ list: [...s.list, q].slice(-LIST_MOST) }), null, { k: 'vote', w: `A new quest: ${q.title}. ${q.todo}` });
  }
  if (typeof d.hand === 'string') { if (d.hand === (s.hand || '') || d.hand && !openQuests(g).some(q => q.id === d.hand)) return g; const q = s.list.find(x => x.id === d.hand); return q ? tell(put({ hand: d.hand }), null, { k: 'vote', w: `First of all: ${q.title}` }) : put({ hand: '' }); }
  const q = openQuests(g).find(x => x.id === d.id); if (!q || !['back', 'done', 'late', 'drop'].includes(d.st) || d.st === q.st) return g;
  const n = put({ list: s.list.map(x => x === q ? { ...q, st: d.st } : x), ...(d.st !== 'back' && s.hand === q.id ? { hand: '' } : {}) }), w = str(d.w, 200);
  if (d.st === 'done') { const key = typeof d.key === 'string' && d.key[0] === 'c' && g.pos[d.key] ? d.key : '', paid = key && q.pay ? { ...n, fx: [...g.fx, { id: `${op.a}:${op.s}`, key, kind: 'item', n: 1, label: q.pay }].slice(-30) } : n; return tell(paid, null, key ? { k: 'loot', a: key, w: `is paid ${q.pay} for the party: ${q.title}` } : { k: 'vote', w: `Done: ${q.title}` }); }
  return tell(n, null, { k: 'vote', w: d.st === 'back' ? `Done there: ${q.title}. Now back to ${q.giver}` : d.st === 'drop' ? `The party drops a quest: ${q.title}` : `Too late: ${q.title}. ${w}` });
}
