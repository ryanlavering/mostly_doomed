// The second edition's `conditions` at the table. Some have a value (frightened 2); one without a number, from a sheet, counts as 1. Pure, no imports.
// Not here yet: what drained does to hit points and doomed to dying, the flat checks of the blinded and the dazzled, retching to be less sickened.

export const LIST = ['blinded', 'clumsy', 'confused', 'dazzled', 'deafened', 'doomed', 'drained', 'enfeebled', 'fascinated', 'fleeing', 'frightened', 'grabbed', 'immobilized', 'invisible', 'off-guard', 'paralyzed', 'petrified', 'prone', 'restrained', 'sickened', 'slowed', 'stunned', 'stupefied', 'unconscious', 'wounded'];
const LOST = ['paralyzed', 'petrified', 'unconscious'], HELD = ['grabbed', 'immobilized', 'restrained', ...LOST], OPEN = ['blinded', 'grabbed', 'off-guard', 'paralyzed', 'prone', 'restrained', 'unconscious'];
/** These have a value: frightened 2. */
export const INSIDE = [];
export const VALUED = ['clumsy', 'doomed', 'drained', 'enfeebled', 'frightened', 'sickened', 'slowed', 'stunned', 'stupefied', 'wounded'];
export function clean(d) {
  const name = String(d.name || '').toLowerCase(); if (!LIST.includes(name)) return null; const c = {};
  if (typeof d.by === 'string' && /^[cmn]:.{1,38}$/.test(d.by)) c.by = d.by; if (typeof d.src === 'string' && d.src.trim()) c.src = d.src.trim().slice(0, 40);
  if (Number.isInteger(d.dc) && d.dc >= 1 && d.dc <= 60) c.dc = d.dc; if (VALUED.includes(name)) c.n = Number.isInteger(d.n) && d.n >= 1 && d.n <= 4 ? d.n : 1;
  return [name, c];
}
export const fromRider = () => ({});
export const onlyOne = () => false;
export const spared = () => false;
export const holds = () => true;
/** Frightened gets one less at the end of the creature's own turn, and fleeing from a spell is over then; null = over. */
export const nextTurn = (c, own, name) => { if (name !== 'frightened' && !(name === 'fleeing' && c.src)) return c; if (own) return { ...c, on: true }; if (!c.on) return c; const { on: _, ...rest } = c, n = (c.n || 1) - 1; return n > 0 ? { ...rest, n } : null; };
/** What the values take off a number, never two of them together, only the worst. vals = {name: value}; what = 'hit' (`far`: with Dexterity), 'ac', or 'save' with its ability. */
export function toll(vals, what, ab = '') {
  const v = n => vals[n] || 0, dex = what === 'ac' || ab === 'dex' || ab === 'far';
  return Math.max(v('frightened'), v('sickened'), dex ? v('clumsy') : 0, what === 'hit' && ab !== 'far' ? v('enfeebled') : 0, what === 'save' && ab === 'con' ? v('drained') : 0, what === 'save' && ab === 'wis' ? v('stupefied') : 0);
}
/** The turn begins: how many actions slowed and stunned take from it, and what is left of being stunned. */
export const turnStart = vals => { const st = vals.stunned || 0, n = Math.min(3, Math.max(st, vals.slowed || 0)); return n ? { n, stunned: Math.max(0, st - 3) } : null; };
/** What a spell that `leaves` a condition does by how the save went (`deg` 2 or -1: a critical one): {name: value}. */
export const leaves = (name, ok, deg) => name !== 'frightened' ? {} : ok ? (deg === 2 ? {} : { frightened: 1 }) : deg === -1 ? { frightened: 3, fleeing: 1 } : { frightened: 2 };
export const helpless = conds => conds.find(c => LOST.includes(c)) || '';
export const failsSave = () => false;
export const speedLost = conds => conds.some(c => HELD.includes(c)) ? 1000 : 0;
/** Standing up is an action, not a walk; the table does not charge it yet. */
export const standFt = () => 0;
export const dyingEdges = name => ({ adv: [`${name} is unconscious`], dis: [] });
/** Off-guard targets are easier to hit, and prone attackers miss more; what has a value is counted by `toll`. */
export function edges(me, it) {
  const adv = it.conds.filter(c => OPEN.includes(c)).map(c => `${it.name} is ${c}`), dis = me.conds.includes('prone') ? [`${me.name} is prone`] : [];
  if (it.prone && !it.conds.includes('prone')) adv.push(`${it.name} is prone`); if (me.prone && !me.conds.includes('prone')) dis.push(`${me.name} is prone`);
  if (me.conds.includes('invisible')) adv.push(`${me.name} is invisible`);
  return { adv, dis };
}
