// D&D 5e's `turn` (SRD 5.1): an action, a bonus action, movement and a reaction; Dash, Disengage, Dodge. Pure, no imports (src/rulesets/table.js hands it to the game).

/** What a turn has to spend besides movement, and a turn with none of it spent. */
export const SPENDS = ['action', 'bonus'];
export const unspent = () => ({ action: false, bonus: false });
/** The turn's entry with one `what` spent, or null when that one is gone; and one given back. */
export const take = (cur, what) => cur[what] ? null : { ...cur, [what]: true };
export const giveBack = (cur, what) => ({ ...cur, [what]: false });
/** What a move takes besides movement: nothing. */
export const moveSpends = () => null;
/** A turn's movement before any of it is used. */
export const freshMove = tid => ({ tid, ft: 0, dash: false, dis: false, diagN: 0 });
/** How far this turn goes: the speed, twice with a Dash. */
export const reach = (speed, use) => use.dash ? speed * 2 : speed;

/** Dash and Disengage: what they leave on the turn's movement, the words for the event and for the line in the list. */
export const MOVES = { dash: { mark: { dash: true }, does: 'dashes', told: 'dashes' }, disengage: { mark: { dis: true }, does: 'disengages: no opportunity attack', told: 'disengages (no opportunity attack)' } };
/** Dash and Disengage take the action, or the bonus action for who has that (Cunning Action, Step of the Wind). */
export const moveCost = bonus => bonus === true ? 'bonus' : 'action';
/** Dodge, Help, Hide and Ready take the action; some can Dodge or Hide with the bonus action. */
export const stanceCost = (act, bonus) => bonus === true && ['dodge', 'hide'].includes(act) ? 'bonus' : 'action';
/** Dodge: an attacker the dodger can see has disadvantage, and Dexterity saves have advantage. */
export const dodgeHinders = (dodging, unseen) => !!dodging && !unseen;
export const dodgeHelpsSave = (dodging, ability) => ability === 'dex' && !!dodging;

/** A creature's turn begins: its reaction is back. (What it has spent starts empty too.) */
export const reactionBack = (reacted, key) => { const { [key]: _, ...rest } = reacted || {}; return rest; };
/** `mark` = the round its reaction was used in, if it was. In a fight it is gone until the creature's own turn; with only the tracker, once a round. */
export const reactionSpent = (mark, inFight, round) => inFight ? mark !== undefined : mark === round;

/** What changing what is in hand costs on a creature's turn (2014): one draw or stow a turn is free, the next uses the action; a shield always uses the action; dropping is free; nothing uses a bonus action.
    who = {active: it is this creature's turn, dying, used: what the turn has spent}. act: 'draw' | 'stow' | 'drop'. Returns {ok, use: 'none' | 'free' | 'action', why}. */
export function handCost(who, act, shield = false) {
  if (!who.active) return { ok: false, use: 'none', why: 'It is not your turn: weapons change on your own turn.' };
  if (who.dying) return { ok: false, use: 'none', why: 'Nobody who is dying can do that.' };
  const u = who.used || {};
  if (act === 'drop') return shield ? { ok: false, use: 'none', why: 'A shield is strapped on: taking it off uses the action.' } : { ok: true, use: 'none' };
  if (shield) return u.action ? { ok: false, use: 'none', why: 'Your action is spent: a shield takes the action.' } : { ok: true, use: 'action' };
  if (!u.free) return { ok: true, use: 'free' };
  return u.action ? { ok: false, use: 'none', why: 'You have changed weapons once this turn and your action is spent.' } : { ok: true, use: 'action' };
}
