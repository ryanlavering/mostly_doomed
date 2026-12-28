// D&D 5e's `reward` (SRD 5.1): XP for the foes of a fight, split between the party; and the game's scenes-survived way to a level, on 5e's XP table.
// Pure, no imports (src/rulesets/table.js hands it to the game). The XP a level needs is the sheet's (SHEETS in src/characters.js), a monster's XP its record's.

/** What coins and treasure are worth here, against the prices of this rule set. */
export const COIN = 1;
/** The most one award can be. */
export const MAX = 99999;
export const valid = total => Number.isInteger(total) && total >= 0 && total <= MAX;
/** Even split, rounded down. */
export const share = (total, n) => n > 0 ? Math.floor(total / n) : 0;
/** Who shares: the living (`gone(cid)` says who is not), unless `all` share or nobody is left alive. */
export function sharers(cids, gone, all) { const live = cids.filter(c => !gone(c)); return all || !live.length ? cids : live; }
const baseName = n => String(n).replace(/\s+\d+$/, '');   // pack copies are "Goblin 1", "Goblin 2"
/** The XP of the fight's foes from the monster records: {total, unknown: [names with no known XP, counted as 0]}. */
export function foeXp(foes, pool) {
  const by = new Map((pool || []).map(m => [m.name, m])), unknown = [];
  let total = 0;
  for (const f of foes) { const m = by.get(f) || by.get(baseName(f)), x = m && Number.isFinite(m.xp) && m.xp >= 0 ? Math.floor(m.xp) : null; if (x === null) unknown.push(f); else total += x; }
  return { total, unknown };
}
/** How many scenes survived at level `lv` earn the next one; 0 = there is no such way. */
export const scenes = lv => 4 + lv;
