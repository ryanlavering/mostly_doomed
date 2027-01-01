/* MD-253: what the animals of a place do (map/beasts.js has who they are). Calm or not, they take no turn: the DM's device moves them out of the way, by g/herd {moves: [{id, x, y}], gone: [ids], key?, fight?}.
   Hens scatter; a deer runs, and the second time it is gone; when a fight breaks out everything that runs is off at once. Only over squares the party has seen. One that warns is a matter for brawl.js, like a guest of a tavern. */
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { isOut } from './encounter.js';
import { waits } from './decide.js';
import { stands } from '../map/path.js';
import { tellFeats } from '../map/mappane.js';
import { BEASTS, NEAR, FAR, isBeast, theBeast, gentle } from '../map/beasts.js';
import { awayFrom } from '../map/herd.js';

export const beastsOn = g => houseRule(g, 'beasts') === 'on';
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), many = (l, one, more) => l.length > 1 ? more : one;
const called = l => l.length > 1 ? 'the ' + BEASTS[l[0].beast].many : theBeast(l[0]), cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function reduceHerd(g, { k, d, a }, h) {
  switch (k) {
    case 'g/herd': {
      const had = g.feats || []; if (a !== h.dm || !g.map) return g; const list = Array.isArray(d.moves) ? d.moves.slice(0, 20) : [], gone = Array.isArray(d.gone) ? had.filter(f => isBeast(f) && d.gone.includes(f.id)) : [], to = new Map();
      for (const m of list) { const f = m && had.find(x => x.id === m.id && isBeast(x)); if (f && !gone.includes(f) && Number.isInteger(m.x) && Number.isInteger(m.y) && stands(g.map, m.x, m.y, 1)) to.set(f.id, { x: m.x, y: m.y }); }
      if (!to.size && !gone.length) return g; const moved = had.filter(f => to.has(f.id)), key = typeof d.key === 'string' && g.pos[d.key] ? d.key : '', first = moved.some(f => !f.ran);
      const o = { ...g, feats: had.filter(f => !gone.includes(f)).map(f => to.has(f.id) ? { ...f, ...to.get(f.id), ran: true } : f) };
      if (gone.length) return tell(o, null, { k: 'sight', w: d.fight === true ? `${cap(called(gone))} ${many(gone, 'wants', 'want')} nothing to do with this, and ${many(gone, 'is', 'are')} gone` : `${cap(called(gone))} ${many(gone, 'has', 'have')} had enough of company, and ${many(gone, 'is', 'are')} gone` });
      return !first ? o : tell(o, null, key ? { k: 'sight', a: key, w: `comes close, and ${called(moved)} ${BEASTS[moved[0].beast].way === 'run' ? many(moved, 'runs', 'run') : many(moved, 'gets', 'get')} ${BEASTS[moved[0].beast].way === 'run' ? 'off' : 'out of the way'}` } : { k: 'sight', w: `${cap(called(moved))} ${many(moved, 'moves', 'move')} away` });
    }
    default: return undefined;
  }
}

/** Every tick on the DM's device. True when something moved. */
export function tickHerd(t, g) {
  const all = (g.feats || []).filter(f => isBeast(f) && !f.kind), shy = all.filter(f => BEASTS[f.beast].way === 'run' && !f.told); if (!all.length || !g.map || !g.enc || g.halt) return false;
  if (g.enc.phase !== 'free') return shy.length > 0 && ['rolling', 'combat'].includes(g.enc.phase) && put(t, { gone: shy.map(f => f.id), fight: true });
  if (waits(t) || all.some(f => f.ask)) return false;
  const people = Object.entries(g.pos).filter(([k]) => !isOut(g, k)).map(([key, p]) => ({ key, ...p })), cls = k => { const c = Object.values(g.cards).find(x => 'c:' + x.card.cid === k); return c ? c.card.cls : ''; }, moves = [], gone = [], at = new Map(all.map(f => [f.id, f])); let by = '';
  for (const f of all) {
    const way = BEASTS[f.beast].way, close = !NEAR[way] || f.told ? [] : people.filter(p => p.key[0] === 'c' && !gentle(cls(p.key)) && apart(p, f) <= NEAR[way]); if (!close.length) continue; by = by || close[0].key;
    if (way === 'run' && f.ran) { gone.push(f.id); at.delete(f.id); continue; }
    const others = [...people.filter(p => !close.includes(p)), ...(g.loot || []), ...(g.feats || []).filter(x => x.id !== f.id && !at.has(x.id)), ...[...at.values()].filter(x => x.id !== f.id)], to = awayFrom(g.map, f, close, others, FAR[way]);
    if (to) { moves.push({ id: f.id, x: to.x, y: to.y }); at.set(f.id, { ...f, x: to.x, y: to.y }); }   // cornered: it stays, and hopes
  }
  return (moves.length > 0 || gone.length > 0) && put(t, { moves, gone, ...(by ? { key: by } : {}) });
}
/** The op, and the DM's record after it. */
function put(t, d) {
  if (!t.submit('g/herd', d)) return false; const now = new Map((t.view().game.feats || []).map(f => [f.id, f]));
  tellFeats(t, l => l.filter(f => !(d.gone || []).includes(f.id)).map(f => { const o = isBeast(f) && now.get(f.id); return o && o.ran ? { ...f, x: o.x, y: o.y, ran: true } : f; })); return true;
}
