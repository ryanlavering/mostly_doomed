// The made-up `toy` set's `check` (?debug only): no armor class. An attack's die and bonus hit on 10 or more, whatever the target; there are no critical hits. Pure, no imports.

export const TARGET = 10;
export const crits = false, armour = false;   // a 20 is just a high number; nothing about the target makes it harder to hit
export const critDice = expr => String(expr || '');
export const natural = () => ({ nat20: false, nat1: false });
export function attackDie(adv, dis, die) { const r1 = die(), r2 = adv === dis ? r1 : die(); return { n: Math[adv ? 'max' : 'min'](r1, r2), r1, r2 }; }
export const hits = total => total >= TARGET;
export const critHit = () => false, twice = true, edgeBonus = () => 0, crowds = true, coverAc = ac => ac, flanks = false, sneakDice = () => '', sneaks = () => false;
export const closeCrit = () => false;
export const meets = (total, dc) => total >= dc;
export function save(mod, dc, adv = false, rng = Math.random) {
  const d20 = () => 1 + Math.floor(rng() * 20), die = adv ? Math.max(d20(), d20()) : d20(), total = die + mod;
  return { ok: true, die, total, pass: meets(total, dc) };
}
export const autoFails = () => false;
export const evades = () => false;
export const takes = (e, n, saved) => saved ? (e.half ? Math.floor(n / 2) : 0) : n;
/** How a save came out: passed or not, nothing beyond. */
export const outcome = (total, dc) => ({ pass: meets(total, dc) });
