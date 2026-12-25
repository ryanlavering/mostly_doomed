/* MD-83 (owner, 2026-12-25: "In combat, zoom in if everyone involved is in the screen"): how close the map can come while everybody in the fight whom this viewer sees stays in view. Pure; mappane.js moves the map (frame). */
export const CLOSE = 56, GROW = 1.2, ROOM = 1.5;   // px per cell at the closest; how much closer it must get to be worth a move; squares kept free around the fighters
/** The fighters' part of the map, in squares: {x0, y0, x1, y1}, or null when this viewer does not see both sides. `shown`: [[key, {x, y, sz}]], only what the viewer sees; `order`: who is in the fight; `out(key)`: dead or gone;
    `mine`: the token this person moves now, with `reach` squares around it; `also`: a square that matters too (the way out of a flight). */
export function fightBox(shown, order, { out = () => false, mine = '', reach = 6, also = null } = {}) {
  const l = shown.filter(([k]) => order.includes(k) && !out(k)); if (!l.some(([k]) => k[0] === 'c') || !l.some(([k]) => k[0] !== 'c')) return null;
  const b = l.map(([k, p]) => { const r = k === mine ? reach : 0, s = p.sz || 1; return [p.x - r, p.y - r, p.x + s + r, p.y + s + r]; }); if (also) b.push([also.x, also.y, also.x + 1, also.y + 1]);
  return { x0: Math.min(...b.map(q => q[0])), y0: Math.min(...b.map(q => q[1])), x1: Math.max(...b.map(q => q[2])), y1: Math.max(...b.map(q => q[3])) };
}
/** The box with room around it, held to the map (w x h squares). */
export const roomy = (b, w, h) => ({ x0: Math.max(0, b.x0 - ROOM), y0: Math.max(0, b.y0 - ROOM), x1: Math.min(w, b.x1 + ROOM), y1: Math.min(h, b.y1 + ROOM) });
/** The largest cell that shows all of the (roomy) box in a pane of W x H px. */
export const cellFor = (b, W, H) => Math.min(CLOSE, Math.floor(Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0))));
/** What to do: 'out' (back to the size the map opened with), 'move' (to `cell`), 'stay', or '' (not ours: the map follows whoever is up). `cell` is the size now, `base` the size it opened with, `seen`: everybody is in view now, `fresh`: no zoom yet this turn. */
export function framing({ want, cell, base, seen, framed, fresh }) {
  if (want <= base) return framed ? 'out' : '';
  if (!seen) return 'move';
  return fresh && want >= cell * GROW ? 'move' : 'stay';
}
