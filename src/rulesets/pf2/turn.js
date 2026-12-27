// The second edition's `turn`: three actions, and everything costs one: a Stride, a Strike, drawing a weapon. Each further Strike of a turn is harder (the multiple attack penalty). Pure, no imports.
// A turn's entry is {action, bonus, used, strikes}: `action` and `bonus` turn true when all three are used, so whoever asks "is there an action left?" the table's way is answered right.
// Reactions: only some creatures have a Reactive Strike, and nothing says yet which, so nobody strikes at whoever leaves.

export const ACTIONS = 3;
export const SPENDS = ['action', 'bonus'];
export const unspent = () => ({ action: false, bonus: false, used: 0, strikes: 0 });
const at = (cur, used) => ({ ...cur, used, action: used >= ACTIONS, bonus: used >= ACTIONS });
/** One action spent, or null when there is none left. `atk`: it was a Strike. */
export const take = (cur, what, atk) => cur.action || !SPENDS.includes(what) ? null : { ...at(cur, (cur.used || 0) + 1), strikes: (cur.strikes || 0) + (atk ? 1 : 0) };
export const giveBack = cur => at(cur, Math.max(0, (cur.used || 0) - 1));
/** What the turn's controls say (MD-127): no bonus action, a count of what is left. */
export const SAYS = { spent: 'Your three actions are used.', bonus: '', cost: 'Takes an action', group: 'Actions', groupUsed: 'Actions (all used)', mark: 'an action', dash: 'Stride again', dashed: 'You have walked twice: a third time is not possible yet.', dashHint: 'Your Speed once more' };
export const left = u => { const n = ACTIONS - (u.used || 0); return n > 0 ? [`${n} action${n > 1 ? 's' : ''}`] : []; };
/** What a Strike loses after `n` others this turn: 5, then 10; with an agile weapon 4, then 8. */
export const strikePenalty = (n, agile) => -Math.min(2, n || 0) * (agile ? 4 : 5) || 0;
/** Is there an action for one more Strike? */
export const strikesOn = cur => !!cur && !cur.action;
/** Two Strides leave an action to Strike with. */
export const dashStrikes = true;
export const freshMove = tid => ({ tid, ft: 0, dash: false, dis: false, diagN: 0 });
export const reach = (speed, use) => use.dash ? speed * 2 : speed;
/** A Stride costs an action; the steps after the first are part of it. */
export const moveSpends = use => use.paid ? null : 'action';
/** The table's dash is a second Stride: an action of its own, on top of the first one's. */
export const MOVES = { dash: { mark: { dash: true }, does: 'strides twice', told: 'strides twice' } };
export const moveCost = () => 'action';
export const stanceCost = () => null;
export const dodgeHinders = () => false;
export const dodgeHelpsSave = () => false;
export const tightHurtsSave = () => false;
/** Cover helps on Reflex saves: +2, greater cover +4. */
export const coverSave = (ac, ability) => ability !== 'dex' ? 0 : ac >= 5 ? 4 : ac;
export const reactionBack = reacted => reacted || {};
export const reactionSpent = () => true;
export const extraAttacks = () => 0;
export const blows = () => ({ n: 0, keys: [] });
/** Drawing and putting away take an action (Interact); letting go is free. */
export function handCost(who, act) {
  if (!who.active) return { ok: false, use: 'none', why: 'It is not your turn: weapons change on your own turn.' };
  if (who.dying) return { ok: false, use: 'none', why: 'Nobody who is dying can do that.' };
  if (act === 'drop') return { ok: true, use: 'none' };
  return who.used && who.used.action ? { ok: false, use: 'none', why: 'Your three actions are used.' } : { ok: true, use: 'action' };
}
