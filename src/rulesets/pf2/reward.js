// The second edition's `reward`: XP by a foe's level against the party's, the whole of it to each one, 1000 to a level (PF2_SHEET). Pure, no imports (src/rulesets/table.js hands it to the game).

/** What coins and treasure are worth against 5e's: things cost a tenth to a fifth here. Ours, set so that a level brings a party about what the book gives it in coin. */
export const COIN = .2;
export const MAX = 9999;
export const valid = total => Number.isInteger(total) && total >= 0 && total <= MAX;
export const share = (total, n) => n > 0 ? total : 0;
/** Who gets it: the living (`gone(cid)` says who is not), unless `all` do or nobody is left alive. */
export function sharers(cids, gone, all) { const live = cids.filter(c => !gone(c)); return all || !live.length ? cids : live; }
const baseName = n => String(n).replace(/\s+\d+$/, ''), BY_GAP = [10, 15, 20, 30, 40, 60, 80, 120, 160];
/** The XP of the fight's foes from the monster records: {total, unknown: [names with no known level, counted as 0]}. `levels`: the party's. */
export function foeXp(foes, pool, levels = []) {
  const by = new Map((pool || []).map(m => [m.name, m])), unknown = [], l = [...levels].sort((a, b) => a - b), lv = l.length ? l[Math.floor(l.length / 2)] : 1;
  let total = 0;
  for (const f of foes) { const m = by.get(f) || by.get(baseName(f)); if (!m || !Number.isInteger(m.cr)) unknown.push(f); else if (m.cr - lv >= -4) total += BY_GAP[Math.min(8, m.cr - lv + 4)]; }
  return { total, unknown };
}
/** The game's own way to a level, by scenes survived at level `lv`. */
export const scenes = lv => 4 + lv;
