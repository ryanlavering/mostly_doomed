/* PD-458: the DM's map edit mode, the parts without a screen. Whether it is on is kept per room on this device, so a reload comes back into it (still paused, nothing sent);
   token changes are held in the map record as `draft` ({key: {x,y,sz,reach} | null}) until Done. Pure but for localStorage. */
import { overlaps, stands } from './path.js';

const keyOf = t => 'md.table.edit.' + ((t && t.meta && t.meta.roomId) || 'x');
/** {paused: edit mode paused the game, fresh: it made the map, key: the map it opened on} while editing, else null. */
export function editOf(t) { try { const v = JSON.parse(localStorage.getItem(keyOf(t))); return v && typeof v === 'object' ? v : null; } catch { return null; } }
export const isEditing = t => !!editOf(t);
export function setEdit(t, v) { try { if (v) localStorage.setItem(keyOf(t), JSON.stringify(v)); else localStorage.removeItem(keyOf(t)); } catch {} }

/** The tokens as the board will have them after Done. A map (a new one, say) drops those that no longer stand on it. */
export function draftPos(pos, draft, map) {
  const out = { ...pos };
  for (const [k, p] of Object.entries(draft || {})) { if (p) out[k] = p; else delete out[k]; }
  if (map) for (const [k, p] of Object.entries(out)) if (!stands(map, p.x, p.y, p.sz || 1)) delete out[k];
  return out;
}
/** The ops that turn the published tokens `pos` into the draft, in an order the table takes: removals first, then each move once its square is free (two that swap: one is lifted first). */
export function commitPlan(pos, draft, lost = () => false) {
  const ops = [], now = { ...pos }, moves = [];
  for (const [key, p] of Object.entries(draft || {})) {
    if (!p) { if (now[key] || lost(key)) ops.push({ k: 'g/unplace', d: { key } }); delete now[key]; }
    else { const was = now[key]; if (!was || was.x !== p.x || was.y !== p.y) moves.push([key, p]); }
  }
  while (moves.length) {
    let i = moves.findIndex(([key, p]) => !Object.entries(now).some(([k, o]) => k !== key && overlaps(p.x, p.y, p.sz || 1, o)));
    if (i < 0) { const held = moves.find(([key]) => now[key]); if (!held) i = 0; else { ops.push({ k: 'g/unplace', d: { key: held[0] } }); delete now[held[0]]; continue; } }   // nothing to lift: send it and let the table say no
    const [key, p] = moves.splice(i, 1)[0]; now[key] = p; ops.push({ k: 'g/place', d: { key, x: p.x, y: p.y, sz: p.sz || 1, ...(p.reach ? { reach: p.reach } : {}) } });
  }
  return ops;
}
