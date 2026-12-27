// The second edition's `conditions` at the table, without their values yet (frightened is frightened 1). Pure, no imports.

export const LIST = ['blinded', 'clumsy', 'confused', 'dazzled', 'deafened', 'doomed', 'drained', 'enfeebled', 'fascinated', 'fleeing', 'frightened', 'grabbed', 'immobilized', 'invisible', 'off-guard', 'paralyzed', 'petrified', 'prone', 'restrained', 'sickened', 'slowed', 'stunned', 'stupefied', 'unconscious', 'wounded'];
const LOST = ['paralyzed', 'petrified', 'stunned', 'unconscious'], HELD = ['grabbed', 'immobilized', 'restrained', ...LOST], OPEN = ['blinded', 'grabbed', 'off-guard', 'paralyzed', 'prone', 'restrained', 'unconscious'], WORSE = ['clumsy', 'enfeebled', 'frightened', 'prone', 'sickened'];
/** These have a value: frightened 2. */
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
export const nextTurn = c => c;
export const helpless = conds => conds.find(c => LOST.includes(c)) || '';
export const failsSave = () => false;
export const speedLost = conds => conds.some(c => HELD.includes(c)) ? 1000 : 0;
/** Standing up is an action, not a walk; the table does not charge it yet. */
export const standFt = () => 0;
export const dyingEdges = name => ({ adv: [`${name} is unconscious`], dis: [] });
/** Off-guard targets are easier to hit; frightened, sickened, weakened or prone attackers miss more. */
export function edges(me, it) {
  const adv = it.conds.filter(c => OPEN.includes(c)).map(c => `${it.name} is ${c}`), dis = me.conds.filter(c => WORSE.includes(c)).map(c => `${me.name} is ${c}`);
  if (it.prone && !it.conds.includes('prone')) adv.push(`${it.name} is prone`); if (me.prone && !me.conds.includes('prone')) dis.push(`${me.name} is prone`);
  if (me.conds.includes('invisible')) adv.push(`${me.name} is invisible`);
  return { adv, dis };
}
