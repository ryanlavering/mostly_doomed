/* MD-24: what stands about in a room, once the party has seen it (docs/design/room-features.md). Pure (no DOM).
   g.feats = [{id, x, y, name, text}]: public, so only what anybody sees who looks. What one hides and its DC stay in the DM's record of the map (m.feats, map/features.js), and so does every one not seen yet. */
import { houseRule } from './allow.js';
import { tell } from './events.js';
import { plainFeat, FEATS_MAX } from '../map/features.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const featsOn = g => houseRule(g, 'feats') === 'on';
/** The ones on the board: none with the house rule off. */
export const openFeats = g => featsOn(g) ? g.feats || [] : [];
const and = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];

export function reduceFeats(g, op, ctx, h) {   // h: {dm}
  if (op.k !== 'g/feats') return undefined;   // {list, again}: they have come into view; again = the party has seen them before
  const d = isObj(op.d) ? op.d : {}; if (op.a !== h.dm || !g.map || !featsOn(g) || !Array.isArray(d.list)) return g;
  const had = g.feats || [], ids = new Set(had.map(f => f.id)), list = [];
  for (const raw of d.list) { const f = plainFeat(raw, g.map); if (f && !ids.has(f.id)) { ids.add(f.id); list.push(f); } }
  if (!list.length) return g; const o = { ...g, feats: [...had, ...list].slice(0, FEATS_MAX) };
  return d.again === true ? o : tell(o, null, { k: 'sight', w: `In sight: ${and(list.map(f => f.name))}` });
}
