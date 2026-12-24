/* PD-427: a map's ways in and out, [{x, y, name}]. Part of the DM's own record, like secrets; players never get them. Pure. */
export const MAX_ENTRIES = 8;
export const cleanEntries = v => (Array.isArray(v) ? v : []).filter(e => e && Number.isInteger(e.x) && Number.isInteger(e.y) && e.x >= 0 && e.y >= 0 && e.x < 80 && e.y < 80).slice(0, MAX_ENTRIES).map(e => ({ x: e.x, y: e.y, name: String(e.name || 'Entry').slice(0, 30), ...(Object.hasOwn(OPPOSITE, e.dir) ? { dir: e.dir } : {}) }));
/** What a stored map says about its entries: only when there are some. */
export const entryPart = j => { const l = cleanEntries(j && j.entries); return l.length ? { entries: l } : {}; };
/* Where a way leads (owner, 2026-12-23): `dir` is stored for stairs, ladders and shafts ('up', 'down'), and for a way made where two maps grew together (world.js); any other way leads off the side of the map it is nearest to. */
export const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up' };
export const DIR_WORDS = { n: 'north', s: 'south', e: 'east', w: 'west', up: 'up', down: 'down' };
/** 'n' | 's' | 'e' | 'w' | 'up' | 'down' */
export function wayDir(m, e) {
  if (Object.hasOwn(OPPOSITE, e.dir)) return e.dir;
  return [['w', e.x], ['e', m.w - 1 - e.x], ['n', e.y], ['s', m.h - 1 - e.y]].reduce((a, b) => b[1] < a[1] ? b : a)[0];
}
/** The entries with the way that leads `dir` first: the party comes in there. null when no way does. */
export function arriveBy(m, entries, dir) { const i = entries.findIndex(e => wayDir(m, e) === dir); return i < 0 ? null : [entries[i], ...entries.filter((_, j) => j !== i)]; }
