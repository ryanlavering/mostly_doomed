/* PD-450: the map for a rolled scene, as a saved-map record: about one time in three a built map of that place, when there is one; else a new one. The built ones are all of medium size: they come up for that size only, and there one time in two. Pure. */
import { entryFor, sceneLabel, moodOf, sidesOf } from './scenetables.js';
import { generate } from './gen.js';
import { encode, decode } from './grid.js';
import { arriveBy } from './entries.js';
import { SAMPLES, sampleExport } from './samples.js';

/** A built map as this party finds it: it comes in by the way that leads back to where it was. null when the map has no such way. */
function builtFor(s, arrive) { const r = sampleExport(s); if (!arrive) return { ...r, start: s.start }; const l = arriveBy(decode(r.enc), r.entries || [], arrive); return l && { ...r, entries: l, start: [l[0].x, l[0].y] }; }
/** `rolls.arrive`: where the way in must lead ('n', 's', 'e', 'w', 'up', 'down'), when the party left the last map by a known way. */
export function sceneMap(rolls, rng = Math.random) {
  const place = entryFor('place', rolls).id, layout = entryFor('layout', rolls).id, arrive = rolls.arrive || null, size = entryFor('size', rolls), built = SAMPLES.filter(s => s.place === place && (!size || size.id === 'medium')).map(s => builtFor(s, arrive)).filter(Boolean), name = sceneLabel(rolls), mood = moodOf(rolls);
  if (built.length && rng() < (size ? 1 / 2 : 1 / 3)) return { ...built[Math.floor(rng() * built.length)], name, mood };
  const { w, h } = size ? sidesOf(size, rng) : { w: 24, h: 18 };
  const m = generate({ place, layout, w, h, seed: 1 + Math.floor(rng() * 2 ** 30), arrive });
  return { enc: encode(m), unrevealed: [], secret: m.secret || [], entries: m.entries, start: m.entries[0] && [m.entries[0].x, m.entries[0].y], name, mood };
}
