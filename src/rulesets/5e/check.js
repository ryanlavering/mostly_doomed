// D&D 5e's `check` (SRD 5.1) at the table: an attack against AC, a natural 20 or 1, critical damage, saves and checks against a DC. Pure, no imports (src/rulesets/table.js hands it to the game).

/** A natural 20 on an attack is a critical hit; the target's armour class (and cover) decides a hit. */
export const crits = true, armour = true;
/** A critical hit rolls the damage dice twice; the bonus counts once. */
export const critDice = expr => String(expr || '').replace(/^\s*(\d+)d/, (_, n) => `${2 * n}d`);
export const natural = n => ({ nat20: n === 20, nat1: n === 1 });
/** The d20 of an attack with no sheet: a second die only when exactly one of advantage and disadvantage holds. */
export function attackDie(adv, dis, die) { const r1 = die(), r2 = adv === dis ? r1 : die(); return { n: Math[adv ? 'max' : 'min'](r1, r2), r1, r2 }; }
/** A natural 20 always hits, a natural 1 never does; else the total has to reach the AC. */
export const hits = (total, ac, nat20, nat1) => nat20 || (!nat1 && total >= ac);
/** A hit is a critical one on a natural 20, whatever the total. */
export const critHit = (total, ac, nat20) => !!nat20;
/** What helps or hinders is a second die, not a number. */
export const twice = true, edgeBonus = () => 0;
/** Shooting with a foe next to you is hindered. */
export const crowds = true;
/** Two on opposite sides of a foe: an optional rule here (the house rule `flank`). */
export const flanks = false;
/** MD-152: a rogue's Sneak Attack. The dice of a hit with this weapon (`fine`: finesse, `far`: ranged), '' for everybody else; and when they count: once a turn, with advantage, or with a friend beside the foe and no disadvantage. */
export const sneakDice = (cls, level, { fine, far } = {}) => /^rogue$/i.test(String(cls || '').trim()) && (fine || far) ? Math.ceil(Math.max(1, Math.min(20, level || 1)) / 2) + 'd6' : '';
export const sneaks = ({ adv, dis, pal, used }) => !used && !dis && !!(adv || pal);
/** Cover as the map gives it: 2 for half, 5 for three-quarters. */
export const coverAc = ac => ac;
/** A hit from within 5 ft on somebody who lies dying, is paralyzed or is unconscious is a critical hit. `conds()` is asked only from that near. */
export const closeCrit = (ft, lying, conds) => ft <= 5 && (!!lying || conds().some(c => c === 'paralyzed' || c === 'unconscious'));
/** A save or a check: the total has to reach the DC. */
export const meets = (total, dc) => total >= dc;
/** A save with one modifier, the better of two dice with advantage. */
export function save(mod, dc, adv = false, rng = Math.random) {
  const d20 = () => 1 + Math.floor(rng() * 20), die = adv ? Math.max(d20(), d20()) : d20(), total = die + mod;
  return { ok: true, die, total, pass: meets(total, dc) };
}
/** The unconscious fail Strength and Dexterity saves by themselves. */
export const autoFails = ability => ability === 'str' || ability === 'dex';
/** MD-191: Evasion (SRD): a rogue or a monk from level 7, and the Assassin. `who`: {cls, level} or {name}. */
export const evades = who => who.name !== undefined ? who.name === 'Assassin' : /^(rogue|monk)$/i.test(String(who.cls || '').trim()) && who.level >= 7;
/** What one target takes from an area's damage: on a success half where the area says so, else nothing. With Evasion a Dexterity save for half is for nothing, and a failed one for half. */
export const takes = (e, n, saved, deg, evasive) => { const slips = !!evasive && !!e.half && e.save === 'dex'; return saved ? (e.half && !slips ? Math.floor(n / 2) : 0) : slips ? Math.floor(n / 2) : n; };
/** How a save came out: passed or not, nothing beyond. */
export const outcome = (total, dc) => ({ pass: meets(total, dc) });
