// The second edition's `check` at the table (docs/design/second-edition.md): four degrees of success. Ten over the target is a critical success, ten under a critical failure; a natural 20 is one degree better, a natural 1 one worse.
// There is no advantage: what helps or hinders is a number. Pure, no imports (src/rulesets/table.js hands it to the game).

export const crits = true, armour = true;
/** 2 critical success, 1 success, 0 failure, -1 critical failure. */
export function degree(total, dc, nat20 = false, nat1 = false) {
  const d = total >= dc + 10 ? 2 : total >= dc ? 1 : total <= dc - 10 ? -1 : 0;
  return Math.max(-1, Math.min(2, d + (nat20 ? 1 : 0) - (nat1 ? 1 : 0)));
}
/** A critical hit doubles all of the damage, the bonus too. */
export const critDice = expr => String(expr || '').replace(/^\s*(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?/, (_, n, d, sign, k) => `${2 * n}d${d}${k ? sign + 2 * k : ''}`);
export const natural = n => ({ nat20: n === 20, nat1: n === 1 });
/** One die, whatever helps or hinders. */
export function attackDie(adv, dis, die) { const n = die(); return { n, r1: n, r2: n }; }
export const twice = false;
/** What helps the attack (the target is off-guard) is worth 2, what hinders it costs 2. */
export const edgeBonus = (adv, dis) => (adv ? 2 : 0) - (dis ? 2 : 0);
/** Shooting with a foe next to you is no harder. */
export const crowds = false;
/** A foe between two of them is off-guard, always. */
export const flanks = true;
/** MD-152: a rogue's precision against whoever is off-guard, on every such hit: agile and finesse weapons, and ranged ones. */
export const sneakDice = (cls, level, { fine, far } = {}) => /^rogue$/i.test(String(cls || '').trim()) && (fine || far) ? (level >= 5 ? '2d6' : '1d6') : '';
export const sneaks = ({ adv }) => !!adv;
export const hits = (total, ac, nat20, nat1) => degree(total, ac, nat20, nat1) >= 1;
export const critHit = (total, ac, nat20) => degree(total, ac, nat20) === 2;
export const closeCrit = () => false;
/** Standard cover is +2, greater cover +4. */
export const coverAc = ac => ac >= 5 ? 4 : ac;
export const meets = (total, dc) => total >= dc;
export function save(mod, dc, adv = false, rng = Math.random) {
  const die = 1 + Math.floor(rng() * 20), total = die + mod + (adv ? 2 : 0);
  return { ok: true, die, total, pass: degree(total, dc, die === 20, die === 1) >= 1 };
}
export const autoFails = () => false;
/** How a save came out: `deg` only for the two ends, 2 a critical success, -1 a critical failure. */
export const outcome = (total, dc, nat20 = false, nat1 = false) => { const d = degree(total, dc, nat20, nat1); return { pass: d >= 1, ...(d === 2 || d === -1 ? { deg: d } : {}) }; };
/** A basic save: nothing on a critical success, half on a success, all on a failure, twice that on a critical failure. */
export const evades = () => false;
export const takes = (e, n, saved, deg) => deg === 2 ? 0 : saved ? (e.half ? Math.floor(n / 2) : 0) : deg === -1 && e.half ? 2 * n : n;
