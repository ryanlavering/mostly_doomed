/* MD-175: treasure chests, and now and then a mimic. Everybody sees "a chest"; what is in it stands only in the DM device's record of the map: `chests` {id: {holds, tid, mimic?, key?, x?, y?}}.
   holds = the find in words; mimic = it is one; key, x, y = the token it became and where it stood; tid = the id its treasure gets when it lies there after the fight. Pure. */
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '', num = v => Number.isInteger(v) && v >= 0 && v < 1000;
export const A_CHEST = 'a chest', MIMIC = 'Mimic', ODDS = 1 / 10;
/** That part of a stored or handed-over record, checked; nothing when there is none. */
export function chestPart(j) {
  const src = j && j.chests && typeof j.chests === 'object' && !Array.isArray(j.chests) ? j.chests : {}, out = {};
  for (const [id, c] of Object.entries(src).slice(0, 20)) if (/^[\w-]{1,30}$/.test(id) && c && typeof c === 'object') out[id] = {holds: str(c.holds, 60), tid: str(c.tid, 30), ...(c.mimic === true ? {mimic: true} : {}), ...(str(c.key, 60).startsWith('m:') && num(c.x) && num(c.y) ? {key: str(c.key, 60), x: c.x, y: c.y} : {})};
  return Object.keys(out).length ? {chests: out} : {};
}
/** `loot` with each reward in a chest: {loot, chests}. `mimic`: may one of them be one? At most one is. */
export function boxed(loot, mimic, rng) {
  const chests = {}; let left = mimic;
  const list = loot.map(l => { if (l.kind !== 'loot') return l; const is = left && rng() < ODDS; if (is) left = false;
    chests[l.id] = {holds: l.label, tid: 'treasure-' + Math.floor(rng() * 1e9).toString(36), ...(is ? {mimic: true} : {})}; return {...l, label: A_CHEST, chest: true}; });
  return {loot: list, chests};
}
/** Can the party take one on, on top of what else is here? `T` = the rule set's threat, `m` = the mimic's record, or undefined where the rules have none. */
export const bearable = (T, m, cr, levels) => !!m && T.foe(cr) && T.worth(cr, levels) <= T.budget(levels) * 1.5;
