// The made-up `toy` set's `turn` (?debug only): three actions, and moving costs one; "Hurry" (the table's dash) is a second move. No bonus action, no reaction, no dodging. Pure, no imports.
// A turn's entry is {action, bonus, used}: `action` and `bonus` turn true when all three are used, so whoever asks "is there an action left?" the table's way is answered right.

export const ACTIONS = 3;
/** What a caller may ask to spend: either word costs one of the three. */
export const SPENDS = ['action', 'bonus'];
export const unspent = () => ({ action: false, bonus: false, used: 0 });
const at = (cur, used) => ({ ...cur, used, action: used >= ACTIONS, bonus: used >= ACTIONS });
/** The turn's entry with one `what` spent, or null when there is none left. */
export const take = (cur, what) => cur.action || !SPENDS.includes(what) ? null : at(cur, (cur.used || 0) + 1);
/** What the turn's controls say (MD-127): no bonus action, a count of what is left. */
export const SAYS = { spent: 'Your three actions are used.', bonus: '', cost: 'Takes an action', group: 'Actions', groupUsed: 'Actions (all used)', mark: 'an action', dash: 'Hurry', dashed: 'You have already hurried.', dashHint: '' };
export const left = u => { const n = ACTIONS - (u.used || 0); return n > 0 ? [`${n} action${n > 1 ? 's' : ''}`] : []; };
export const strikePenalty = () => 0, strikesOn = () => false, dashStrikes = false;
export const giveBack = cur => at(cur, Math.max(0, (cur.used || 0) - 1));
export const freshMove = tid => ({ tid, ft: 0, dash: false, dis: false, diagN: 0 });
export const reach = (speed, use) => use.dash ? speed * 2 : speed;
/** The first move of a turn costs an action; the steps after it are part of it. */
export const moveSpends = use => use.paid ? null : 'action';
export const MOVES = { dash: { mark: { dash: true, paid: true }, does: 'hurries', told: 'hurries' } };
export const moveCost = () => 'action';
export const stanceCost = () => null;
export const dodgeHinders = () => false;
export const dodgeHelpsSave = () => false;
export const reckless = () => false;
export const tightHurtsSave = () => false;
export const coverSave = () => 0;
export const reactionBack = reacted => reacted || {};
export const reactionSpent = () => true;
export const reacts = () => true, reactsWithin = false, reactsSecret = false, standSpends = () => null, raises = () => 0;

/** An attack is an action: nothing more comes with it. */
export const extraAttacks = () => 0;
export const blows = () => ({ n: 0, keys: [] });

/** Drawing and putting away take an action; dropping is free. */
export function handCost(who, act) {
  if (!who.active) return { ok: false, use: 'none', why: 'It is not your turn: weapons change on your own turn.' };
  if (who.dying) return { ok: false, use: 'none', why: 'Nobody who is out can do that.' };
  if (act === 'drop') return { ok: true, use: 'none' };
  return who.used && who.used.action ? { ok: false, use: 'none', why: 'Your three actions are used.' } : { ok: true, use: 'action' };
}
