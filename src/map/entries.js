/* PD-427: a map's ways in and out, [{x, y, name}]. Part of the DM's own record, like secrets; players never get them. Pure. */
export const MAX_ENTRIES = 8;
export const cleanEntries = v => (Array.isArray(v) ? v : []).filter(e => e && Number.isInteger(e.x) && Number.isInteger(e.y) && e.x >= 0 && e.y >= 0 && e.x < 80 && e.y < 80).slice(0, MAX_ENTRIES).map(e => ({ x: e.x, y: e.y, name: String(e.name || 'Entry').slice(0, 30) }));
/** What a stored map says about its entries: only when there are some. */
export const entryPart = j => { const l = cleanEntries(j && j.entries); return l.length ? { entries: l } : {}; };
