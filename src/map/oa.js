/* v5.2d opportunity attack detection (docs/design/v5.2-map.md section 4). Pure: the reducer folds prompts from it, the mover's UI warns from it. The game only OFFERS the attack, never rolls it. */
const NO_REACT = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
/** Distance in cells between two footprints ({x, y, sz}); 1 = adjacent. */
export function gap(a, b) {
  const sa = a.sz || 1, sb = b.sz || 1;
  return Math.max(a.x - (b.x + sb - 1), b.x - (a.x + sa - 1), 0, a.y - (b.y + sb - 1), b.y - (a.y + sa - 1));
}
/** The last square of `path` still inside the reactor's reach: an opportunity attack is made there, before the mover leaves it. null when it never leaves. */
const sizeAt = (m, p) => (m.big || m.sz || 1) - (p.q ? 1 : 0);   // MD-87: squeezed, it is one smaller
export function leavingFrom(mover, path, r) {
  const cells = Math.max(1, Math.floor((r.reach || 5) / 5)); let cur = {x: mover.x, y: mover.y, sz: mover.sz || 1};
  for (const p of path) { const nxt = {x: p.x, y: p.y, sz: sizeAt(mover, p)}; if (gap(cur, r) <= cells && (r.any || gap(nxt, r) > cells)) return {x: cur.x, y: cur.y}; cur = nxt; }
  return null;
}
/** Reactors the mover provokes while walking `path` from `from`. reactors: [{key, x, y, sz, reach (ft), hostile, reacted (bool), conds[]}].
    A step provokes when the mover starts it inside the reactor's reach and ends it outside; one prompt per reactor per move. `any`: a step inside the reach does too (the rules' turn.reactsWithin). */
export function provokes(mover, path, reactors, {disengaged = false} = {}) {
  if (disengaged) return [];
  const out = [], seen = new Set();
  let cur = {x: mover.x, y: mover.y, sz: mover.sz || 1};
  for (const p of path) {
    const nxt = {x: p.x, y: p.y, sz: sizeAt(mover, p)};
    for (const r of reactors) {
      if (r.in || seen.has(r.key) || !r.hostile || r.reacted || (r.conds || []).some(c => NO_REACT.includes(String(c).toLowerCase()))) continue;
      const cells = Math.max(1, Math.floor((r.reach || 5) / 5));
      if (gap(cur, r) <= cells && (r.any || gap(nxt, r) > cells)) { seen.add(r.key); out.push(r.key); }
    }
    cur = nxt;
  }
  return out;
}
