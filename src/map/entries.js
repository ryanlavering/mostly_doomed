/* PD-427: a map's ways in and out, [{x, y, name}]. Part of the DM's own record, like secrets; players get those whose square they have seen (seenWays). Pure. */
export const MAX_ENTRIES = 8;
export const cleanEntries = v => (Array.isArray(v) ? v : []).filter(e => e && Number.isInteger(e.x) && Number.isInteger(e.y) && e.x >= 0 && e.y >= 0 && e.x < 80 && e.y < 80).slice(0, MAX_ENTRIES).map(e => ({ x: e.x, y: e.y, name: String(e.name || 'Entry').slice(0, 30), ...(Object.hasOwn(OPPOSITE, e.dir) ? { dir: e.dir } : {}), ...(e.known === true ? { known: true } : {}), ...(e.win === true ? { win: true } : {}), ...(e.dir === 'short' && /^p\d{1,4}$/.test(e.to) ? { to: e.to } : {}) }));   // to: the place a passage leads to (MD-302); known: the party has been to the place it leads to (MD-93)
/** What a stored map says about its entries: only when there are some. */
export const entryPart = j => { const l = cleanEntries(j && j.entries); return l.length ? { entries: l } : {}; };
/** MD-82: the ways the players know: {ways} of those on a square their map shows, only when there are some. `pub` = the players' map {w, h, cells}: a way in the fog, or behind a secret door that still reads as wall, is not told, and neither is what the DM calls one (a name can give things away; world.js publicPlace has the same rule) until the party has been where it leads (`known`, MD-93). */
export function seenWays(pub, entries) { const l = cleanEntries(entries).filter(e => e.x < pub.w && e.y < pub.h && !['u', 's'].includes(pub.cells[e.y * pub.w + e.x])).map(({ name, to: _t, ...e }) => e.known || e.win ? { ...e, name } : e); return l.length ? { ways: l } : {}; }
/* Where a way leads (owner, 2026-12-23): `dir` is stored for stairs, ladders and shafts ('up', 'down'), and for a way made where two maps grew together (world.js); any other way leads off the side of the map it is nearest to. */
export const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up', short: 'short' };   // short: a passage behind a locked door, to wherever it goes (passage.js)
export const DIR_WORDS = { n: 'north', s: 'south', e: 'east', w: 'west', up: 'up', down: 'down', short: 'through the passage' };
/** 'n' | 's' | 'e' | 'w' | 'up' | 'down' */
export function wayDir(m, e) {
  if (Object.hasOwn(OPPOSITE, e.dir)) return e.dir;
  return [['w', e.x], ['e', m.w - 1 - e.x], ['n', e.y], ['s', m.h - 1 - e.y]].reduce((a, b) => b[1] < a[1] ? b : a)[0];
}
/** The entries with the way that leads `dir` first: the party comes in there. null when no way does. */
export function arriveBy(m, entries, dir) { const i = entries.findIndex(e => wayDir(m, e) === dir); return i < 0 ? null : [entries[i], ...entries.filter((_, j) => j !== i)]; }
