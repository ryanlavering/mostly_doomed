// Undo for a roll or a cast made on a character's sheet (MD-45). The table goes on meanwhile, so nothing is put back wholesale: only what the roll itself changed, and only where nothing has changed it since.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => v === undefined ? undefined : structuredClone(v);

/** What a character and the log are before the roll. */
export const before = (c, log) => ({ c: structuredClone(c), log: new Set(log) });
/** What the roll did: {id, fields: [{key, was, left}], ats}. `ats` are the times of its lines in the log. Pure. */
export function change(b, c, log) {
  const keys = new Set([...Object.keys(b.c), ...Object.keys(c)]);
  return { id: c.id, fields: [...keys].filter(k => !same(b.c[k], c[k])).map(k => ({ key: k, was: copy(b.c[k]), left: copy(c[k]) })), ats: log.filter(e => !b.log.has(e)).map(e => e.ts) };
}
/** Take it back in the bag. A field that something else changed since (damage, a rest, another roll) stays as it is now. */
export function takeBack(ch, bag) {
  const c = bag.characters.find(x => x.id === ch.id), ats = new Set(ch.ats);
  if (c) for (const f of ch.fields) if (same(c[f.key], f.left)) { if (f.was === undefined) delete c[f.key]; else c[f.key] = copy(f.was); }
  bag.log = bag.log.filter(e => !(ats.has(e.ts) && e.character === ch.id));
}
