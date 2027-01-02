/* PD-450: the map for a rolled scene, as a saved-map record: about one time in three a built map of that place, when there is one; else a new one. The built ones are all of medium size: they come up for that size only, and there one time in two. Pure. */
import { entryFor, sceneLabel, moodOf, sidesOf } from './scenetables.js';
import { generate } from './gen.js';
import { encode, decode } from './grid.js';
import { arriveBy } from './entries.js';
import { SAMPLES, sampleExport } from './samples.js';

/** A built map as this party finds it: it comes in by the way that leads back to where it was. null when the map has no such way. */
function builtFor(s, arrive) { const r = sampleExport(s); if (!arrive) return { ...r, start: s.start }; const l = arriveBy(decode(r.enc), r.entries || [], arrive); return l && { ...r, entries: l, start: [l[0].x, l[0].y] }; }
/** MD-273: the sides of a map upstairs fit on those below it, and the other way round: `most`, `least` = [w, h]. Whichever way the other one lies. */
export function fitSides({ w, h }, { most, least } = {}) {
  const turn = (a, b) => (a[0] > a[1]) === (b[0] > b[1]) || a[0] === a[1] || b[0] === b[1] ? b : [b[1], b[0]]; let s = [w, h];
  if (least) { const l = turn(s, least); s = [Math.max(s[0], l[0]), Math.max(s[1], l[1])]; } if (most) { const m = turn(s, most); s = [Math.min(s[0], m[0]), Math.min(s[1], m[1])]; } return { w: s[0], h: s[1] };
}
/** `rolls.fit`: {most, least}, from fitting() in world.js. `rolls.arrive`: where the way in must lead ('n', 's', 'e', 'w', 'up', 'down'), when the party left the last map by a known way. */
export function sceneMap(rolls, rng = Math.random) {
  const place = entryFor('place', rolls).id, layout = entryFor('layout', rolls).id, arrive = rolls.arrive && rolls.arrive !== 'short' ? rolls.arrive : null, size = entryFor('size', rolls), built = SAMPLES.filter(s => s.place === place && (!size || size.id === 'medium')).map(s => builtFor(s, arrive)).filter(r => { if (!r) return false; const m = rolls.fit && decode(r.enc), f = m && fitSides(m, rolls.fit); return !m || f.w === m.w && f.h === m.h; }), name = sceneLabel(rolls), mood = moodOf(rolls);
  if (built.length && rng() < (size ? 1 / 2 : 1 / 3)) return { ...built[Math.floor(rng() * built.length)], name, mood };
  const { w, h } = fitSides(size ? sidesOf(size, rng) : { w: 24, h: 18 }, rolls.fit);
  const m = generate({ place, layout, w, h, seed: 1 + Math.floor(rng() * 2 ** 30), arrive });
  return { enc: encode(m), unrevealed: [], secret: m.secret || [], entries: m.entries, start: m.entries[0] && [m.entries[0].x, m.entries[0].y], name, mood: m.lay ? { ...mood, lay: encode({ w: m.w, h: m.h, cells: m.lay }) } : mood };
}
