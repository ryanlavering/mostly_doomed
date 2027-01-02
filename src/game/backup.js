// Characters to a file and back (MD-45): a copy to keep, or to take to another device. Nothing leaves this device but the file the person saves.
import { normalizeCharacter } from '../characters.js';
import { uniqueId, uniqueName } from '../bagcore.js';

export const FORMAT = 'mostly-doomed-characters', VERSION = 1, MOST = 200, BIGGEST = 5e6;

/** The text of the file. */
export const toFile = (characters, now = new Date()) => JSON.stringify({ format: FORMAT, version: VERSION, saved: now.toISOString(), characters }, null, 1);
export const fileName = (characters, now = new Date()) => {
  const one = characters.length === 1 ? String(characters[0].name || '').normalize('NFKD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) : '';
  return `mostly-doomed-${one || 'characters'}-${now.toISOString().slice(0, 10)}.json`;
};

/** What a file holds: {list: [character], dropped}, {home} or {error}. A bag file saved from Pretty Dice is read too: it has the same list. Pure. */
export function fromFile(text) {
  let o = null; try { o = JSON.parse(text); } catch { /* said below */ }
  if (o && typeof o === 'object' && o.format === 'mostly-doomed-home') return { home: o };   // MD-258: one of this bag's heroes, back from a party (staying.js)
  if (!o || typeof o !== 'object' || !Array.isArray(o.characters)) return { error: 'There are no characters in that file.' };
  if (o.format === FORMAT && !(o.version <= VERSION)) return { error: 'That file is from a newer version of the game. Reload the page and try again.' };
  const list = [], ids = new Set();
  for (const raw of o.characters.slice(0, MOST)) {
    let r = null; try { r = normalizeCharacter(raw); } catch { /* counted as not readable */ }
    if (!r) continue;
    const c = structuredClone(r.character); c.id = uniqueId(c.id, ids); ids.add(c.id); delete c.temporary; list.push(c);   // loaded on purpose: it is kept
  }
  return list.length ? { list, dropped: o.characters.length - list.length } : { error: 'No character in that file could be read.' };
}
/** Put one of them into the bag. One that is here already is never written over: a copy goes beside it. Returns its id here. */
export function load(bag, c) {
  const list = bag.characters, n = structuredClone(c); n.id = uniqueId(c.id, new Set(list.map(x => x.id))); n.name = uniqueName(list.map(x => x.name), c.name);
  list.push(n); return n.id;
}
/** Hand the file to the browser. */
export function save(characters) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([toFile(characters)], { type: 'application/json' }));
  a.href = url; a.download = fileName(characters); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
