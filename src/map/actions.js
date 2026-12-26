// The DM's map actions as pure plans, shared by the map pane, the UI leak fuzz and any later driver (MCP). A plan says what to do and never touches the table: {do:'refuse', hint} | {do:'stage', pos, hint?} | {do:'submit', op, unstage?}.
// Why this exists: a refused op still lands in every member's log with the token's name (playtest runs 10-12 P1), so every check lives here once.
import { kindAt } from './grid.js';
import { fits, overlaps } from './path.js';

/** ctx = { local: the DM's full map (with .staged), pub: the published map or null, pos: public tokens }. */
const pubOf = ctx => ctx.pub || ctx.local;

/** Why the public board would refuse a token at (x,y), or '' when it would not. `hidden`: the token will be staged on this device, so fog is fine. */
export function refusal(ctx, key, x, y, sz = 1, hidden = false) {
  const pub = pubOf(ctx);
  if (!fits(ctx.local, x, y, sz)) return 'That spot is a wall or off the board.';   // the DM's own map is ahead of the published one by up to a poll
  if (!fits(pub, x, y, sz) && !(hidden && kindAt(pub, x, y) === 'u')) return kindAt(pub, x, y) === 'u' ? 'Reveal the fog on that spot first (Edit map, Light).' : 'That spot is a wall or off the board.';
  if (Object.entries(ctx.pos || {}).some(([k, o]) => k !== key && overlaps(x, y, sz, o))) return 'Someone is standing there.';
  if (Object.entries(ctx.local.staged || {}).some(([k, o]) => k !== key && overlaps(x, y, sz, o))) return 'A hidden token is standing there.';
  return '';
}

/** Place a token: hidden, or visible onto a fogged cell (staged with a note), or visible. */
export function planPlace(ctx, key, x, y, { hidden = false, sz = 1 } = {}) {
  const fogged = kindAt(pubOf(ctx), x, y) === 'u';
  if (hidden || fogged) {
    const hint = refusal(ctx, key, x, y, sz, true); if (hint) return { do: 'refuse', hint };
    return hidden ? { do: 'stage', pos: { x, y, sz } } : { do: 'stage', pos: { x, y, sz }, hint: 'That room is still fogged, so the token is placed hidden. Select it and tap Reveal token when the party gets there.' };
  }
  const hint = refusal(ctx, key, x, y, sz); if (hint) return { do: 'refuse', hint };
  return { do: 'submit', op: { k: 'g/place', d: { key, x, y, sz } } };
}

/** Reveal a staged token where it stands. */
export function planReveal(ctx, key) {
  const p = (ctx.local.staged || {})[key]; if (!p) return { do: 'refuse', hint: 'That token is not hidden.' };
  if (Object.entries(ctx.pos || {}).some(([k, o]) => k !== key && overlaps(p.x, p.y, p.sz, o))) return { do: 'refuse', hint: 'Someone is standing there; move them or this token first.' };
  const hint = refusal(ctx, key, p.x, p.y, p.sz); if (hint) return { do: 'refuse', hint };
  return { do: 'submit', op: { k: 'g/place', d: { key, x: p.x, y: p.y, sz: p.sz, ...(p.big ? { big: p.big } : {}) } }, unstage: key };
}

/** A DM forced move of a visible token to one cell. */
export function planFreeMove(ctx, key, from, x, y, sz = 1) {
  const hint = refusal(ctx, key, x, y, sz); if (hint) return { do: 'refuse', hint };
  return { do: 'submit', op: { k: 'g/move', d: { key, from: { x: from.x, y: from.y }, path: [{ x, y }], forced: true } } };
}
