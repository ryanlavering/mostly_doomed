// D&D 5e's `turn` (SRD 5.1): an action, a bonus action, movement and a reaction; Dash, Disengage, Dodge. Pure, no imports (src/rulesets/table.js hands it to the game).

/** What a turn has to spend besides movement, and a turn with none of it spent. */
export const SPENDS = ['action', 'bonus'];
export const unspent = () => ({ action: false, bonus: false });
/** The turn's entry with one `what` spent, or null when that one is gone; and one given back. */
export const take = (cur, what) => cur[what] ? null : { ...cur, [what]: true };
export const giveBack = (cur, what) => ({ ...cur, [what]: false });
/** What the turn's controls say (MD-127). `bonus`: '' where there is no such thing; `left`: what the turn still holds, in a few words. */
export const SAYS = { spent: 'Your action is used this turn.', bonus: 'Your bonus action is used this turn.', cost: 'Takes your action', group: 'Action', groupUsed: 'Action (used)', mark: 'action', dash: 'Dash', dashed: 'You have already dashed.', dashHint: '', stand: '', stood: '' };
export const left = u => [u.action ? '' : 'Action', u.action && u.more > 0 ? `${u.more} more attack${u.more > 1 ? 's' : ''}` : '', u.bonus ? '' : 'Bonus action'].filter(Boolean);
/** Attacks after the first of a turn are as good as it; they come with the Attack action (blows, below), not with another; and a Dash was the action. */
export const strikePenalty = () => 0, strikesOn = () => false, dashStrikes = false;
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
/** MD-190: may a hero of this class and level attack recklessly (SRD: a barbarian from level 2)? */
export const reckless = (cls, level) => /^barbarian$/i.test(String(cls || '').trim()) && level >= 2;
/** Squeezed into a small space: disadvantage on Dexterity saves. */
export const tightHurtsSave = (tight, ability) => ability === 'dex' && !!tight;
/** What cover worth `ac` adds to a save (SRD: the same on Dexterity saves). */
export const coverSave = (ac, ability) => ability === 'dex' ? ac : 0;

/** A creature's turn begins: its reaction is back. (What it has spent starts empty too.) */
export const reactionBack = (reacted, key) => { const { [key]: _, ...rest } = reacted || {}; return rest; };
/** `mark` = the round its reaction was used in, if it was. In a fight it is gone until the creature's own turn; with only the tracker, once a round. */
export const reactionSpent = (mark, inFight, round) => inFight ? mark !== undefined : mark === round;

/** Who has a reaction to strike with: everybody. Leaving the reach calls for it, not a step inside it, and everybody may know. */
export const reacts = () => true, reactsWithin = false, reactsSecret = false;
/** Getting up takes no action (it costs movement: conditions.standFt); a shield is worn, not raised. */
export const standSpends = () => null, raises = () => 0;

/** Extra Attack (SRD 5.1): how many attacks more than one the Attack action of this class and level has. */
export function extraAttacks(cls, level) {
  const c = String(cls || '').trim().toLowerCase(), l = Number(level) || 1;
  return c === 'fighter' ? (l >= 20 ? 3 : l >= 11 ? 2 : l >= 5 ? 1 : 0) : ['barbarian', 'monk', 'paladin', 'ranger'].includes(c) && l >= 5 ? 1 : 0;
}
/* does the attack fit this place in a Multiattack: a name, "A|B", "*m" any melee attack, "*r" any ranged or thrown one, "*" any */
const fits = (slot, a) => slot.split('|').some(s => s === '*' || (s === '*m' ? !a.ranged : s === '*r' ? !!(a.ranged || a.thrown) : s.toLowerCase() === String(a.label || '').toLowerCase()));
/* the places still open after the attacks `made`, for every way to have filled the others */
const openAfter = (way, made) => made.length ? way.flatMap((s, i) => fits(s, made[0]) ? openAfter(way.filter((_, j) => j !== i), made.slice(1)) : []) : [way];
/** The Attack action goes on: after the attacks `made` (keys of who.attacks), which may follow? {n: how many more at most, keys: with what}.
    who = {attacks, multi: a monster's Multiattack (a number, or lists of names), extra: a character's Extra Attack}. A spell is no Attack action; a crossbow is loaded once an action. */
export function blows(who, made) {
  const none = { n: 0, keys: [] }, all = who.attacks || [], did = made.map(k => all.find(a => a.key === k)); if (!made.length || did.some(a => a && a.spell)) return none;
  if (who.multi) {
    if (did.some(a => !a)) return none;
    const ways = typeof who.multi === 'number' ? [Array(who.multi).fill('*')] : who.multi, open = ways.flatMap(w => openAfter(w, did)).filter(w => w.length), keys = all.filter(a => open.some(w => w.some(s => fits(s, a)))).map(a => a.key);
    return keys.length ? { n: Math.max(...open.map(w => w.length)), keys } : none;
  }
  const n = Math.max(0, 1 + (who.extra || 0) - made.length), keys = n ? all.filter(a => !a.spell && !(a.loading && made.includes(a.key))).map(a => a.key) : [];
  return keys.length ? { n, keys } : none;
}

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
