// The made-up `toy` set's `conditions` (?debug only): three of them. Dazed: no actions. Held: speed 0. Shaken: its attacks take the worse of two dice. They last until the DM takes them off.
// Pure, no imports.

export const LIST = ['dazed', 'held', 'shaken'];
export function clean(d) {
  const name = String(d.name || '').toLowerCase(); if (!LIST.includes(name)) return null; const c = {};
  if (typeof d.by === 'string' && /^[cmn]:.{1,38}$/.test(d.by)) c.by = d.by; if (typeof d.src === 'string' && d.src.trim()) c.src = d.src.trim().slice(0, 40);
  return [name, c];
}
export const fromRider = () => ({});
export const onlyOne = () => false;
export const spared = () => false;
export const holds = () => true;
export const nextTurn = c => c;
export const helpless = conds => conds.includes('dazed') ? 'dazed' : '';
export const failsSave = () => false;
export const speedLost = conds => conds.includes('held') ? 1000 : 0;
export const standFt = () => 0;
export const dyingEdges = () => ({ adv: [], dis: [] });
export const edges = me => ({ adv: [], dis: me.conds.includes('shaken') ? [`${me.name} is shaken`] : [] });
/** No condition has a value here. */
export const INSIDE = [];
export const VALUED = [], toll = () => 0, turnStart = () => null;
export const leaves = () => ({});
