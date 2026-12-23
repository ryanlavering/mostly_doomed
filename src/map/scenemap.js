/* PD-450: the map for a rolled scene, as a saved-map record: about one time in three a built map of that place, when there is one; else a new one. Pure. */
import { entryFor, sceneLabel, moodOf } from './scenetables.js';
import { generate } from './gen.js';
import { encode } from './grid.js';
import { SAMPLES, sampleExport } from './samples.js';

export function sceneMap(rolls, rng = Math.random) {
  const place = entryFor('place', rolls).id, layout = entryFor('layout', rolls).id, built = SAMPLES.filter(s => s.place === place), name = sceneLabel(rolls), mood = moodOf(rolls);
  if (built.length && rng() < 1 / 3) { const s = built[Math.floor(rng() * built.length)]; return { ...sampleExport(s), start: s.start, name, mood }; }
  const m = generate({ place, layout, w: 24, h: 18, seed: 1 + Math.floor(rng() * 2 ** 30) });
  return { enc: encode(m), unrevealed: [], secret: m.secret || [], entries: m.entries, start: m.entries[0] && [m.entries[0].x, m.entries[0].y], name, mood };
}
