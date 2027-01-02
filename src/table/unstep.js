/* PD-464 (7a): taking back the last step: a move, Dash, Disengage, Dodge, Help, Hide, a weapon drawn or put away, End turn. Pure (no DOM), the same on every device.
   g.step = {id, by, key, label, before, gone, made, merged, hand}: what the step changed, as it was. Any op that is not in NEUTRAL drops it, so a blow, a door, new ground or the next creature ends the offer. */
import { tell } from './events.js';
import { alsoId } from './owners.js';

const NEUTRAL = new Set(['g/pause', 'g/raise', 'g/req', 'g/reqdone', 'g/vote', 'g/ask', 'g/vclose', 'g/claim', 'g/claimdone', 'g/share', 'g/unshare', 'g/token', 'g/pop', 'g/idle', 'g/allowset', 'g/decl', 'g/declans', 'g/declx', 'g/proj', 'g/world', 'g/story', 'g/pick', 'g/roll', 'g/unroll', 'g/fxdone', 'g/spent', 'g/feats', 'g/order', 'g/own', 'g/sit', 'g/stand', 'g/lodge']);
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** The words for the step `op` made, or '' when it is not one that can be taken back. */
function labelFor(g, n, op, d) {
  if (d.paid === true) return '';   // MD-50: it cost something on the sheet: undo.js gives both back
  switch (op.k) {
    case 'g/move': return d.tell === true && !d.forced && (n.oa || []).every(o => (g.oa || []).some(x => x.id === o.id)) ? 'move' : '';   // not after an opportunity attack
    case 'g/act': return d.tell === true ? (d.act === 'dash' ? 'Dash' : 'Disengage') : '';
    case 'g/stance': return ({ dodge: 'Dodge', help: 'Help', hide: 'Hide', reckless: 'Reckless' })[d.act] || '';
    case 'g/hand': return ({ draw: 'draw', stow: 'put away', drop: 'drop' }[d.act] || '') + (d.name ? ` ${String(d.name).slice(0, 40)}` : ' weapon');
    case 'g/endturn': return d.hand === true && !((n.enc || {}).burst || []).length ? 'end turn' : '';
    default: return '';
  }
}
const STEPS = new Set(['g/move', 'g/act', 'g/stance', 'g/hand', 'g/endturn']);
/** Called after every op that changed the table: keep, make or drop g.step. */
export function noteStep(g, n, op) {
  if (n === g || op.k === 'g/unstep') return n;
  const d = op.d && typeof op.d === 'object' ? op.d : {};
  const fighting = g.enc && g.enc.phase === 'combat' && n.enc && n.enc.phase === 'combat';   // in a fight only: that is where the log has the line, and a fight that starts or ends is not taken back
  const label = STEPS.has(op.k) && fighting && same(g.map, n.map) ? labelFor(g, n, op, d) : '';
  if (label) {
    const before = {}, gone = [];
    for (const k of new Set([...Object.keys(g), ...Object.keys(n)])) if (k !== 'events' && k !== 'step' && k !== 'undone' && g[k] !== n[k]) { if (g[k] === undefined) gone.push(k); else before[k] = g[k]; }
    const id = `${op.a}:${op.s}`, made = (n.events || []).filter(e => String(e.id).startsWith(id + '.')).map(e => e.id), had = new Set((n.events || []).map(e => e.id));
    const merged = op.k === 'g/move' && (g.events || []).length && !had.has(g.events.at(-1).id) ? g.events.at(-1) : null;   // two moves make one line: the earlier one stays
    const key = op.k === 'g/endturn' ? g.enc.order[g.enc.turn] : d.key;
    return { ...n, step: { id, by: op.a, key, label: label.trim(), before, gone, made, merged, ...(op.k === 'g/hand' ? { hand: { item: d.item, act: d.act } } : {}) } };
  }
  if (!n.step) return n;
  // an op that leaves the step alone may still change what the step would put back (a hit that has since been applied to a sheet would land twice): then the offer ends
  if (NEUTRAL.has(op.k) && ![...Object.keys(n.step.before), ...n.step.gone].some(k => k !== 'elog' && g[k] !== n[k])) return n;
  if (op.k === 'g/card') { const id = d.also === true ? alsoId((d.card || {}).cid) : op.a, a = (g.cards || {})[id], b = (n.cards || {})[id]; if (a && b && same(a.card.hp, b.card.hp) && same(a.card.conds, b.card.conds)) return n; }   // a sheet published again with nothing hurt
  const { step: _s, ...rest } = n; return rest;
}
/** g/unstep {id}: by who took the step, or the DM. */
export function reduceUnstep(g, op, ctx, h) {   // h: {dm}
  switch (op.k) { case 'g/unstep': break; default: return undefined; }
  const s = g.step, a = op.a;
  if (!s || !op.d || op.d.id !== s.id || !(a === h.dm || a === s.by)) return g;
  const { step: _s, ...out } = { ...g, ...s.before };
  for (const k of s.gone) delete out[k];
  let rows = (g.events || []).map(e => s.made.includes(e.id) ? { ...e, gone: true } : e);
  if (s.merged) { const i = rows.findIndex(e => s.made.includes(e.id)); if (i >= 0) rows = [...rows.slice(0, i), s.merged, { ...rows[i], n: Math.max(0, (rows[i].n || 0) - (s.merged.n || 0)) }, ...rows.slice(i + 1)]; }
  return tell({ ...out, events: rows, undone: { id: s.id, key: s.key, ...(s.hand ? { hand: s.hand } : {}) } }, null, { k: 'back', w: `Taken back: ${s.label}` });
}
