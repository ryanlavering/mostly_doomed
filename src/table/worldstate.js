/* MD-30: what everybody knows of the world (docs/design/world.md). Pure, no DOM.
   g.world = null | {w: which world, here: place id | '', places: {id: publicPlace() of src/map/world.js}}, the place heard of last at the end. MD-280: a place is never forgotten; one left long ago keeps only what it was, where it lies and its ways (lean()). It comes from the DM's device (worldpane.js tickWorld, journey.js leavePlace),
   which sends one place at a time, made from the published map: a way nobody has seen, a monster, loot or a secret is never in it. */
import { cleanPlace } from '../map/world.js';

export const MAX_PLACES = 2000, MAX_PICTURES = 60, MAX_OLD = 40;   // beyond that the places left longest ago lose their picture and name, and after very many they go; MAX_OLD: old places in one op
/** An old place: about 100 characters. */
export const lean = p => p.heard ? p : { id: p.id, place: p.place, name: '', at: p.at, enc: '', ways: p.ways.map(e => ({ x: 0, y: 0, dir: e.dir, name: '', ...(e.taken ? { taken: true } : {}) })) };
/** g/world {w, here, place?}: a place as it is known now, and where the party is; {w, old: [places]}: some it knew before and has lost (games from before MD-280). {clear: true}: a new game. Only from the DM. */
export function reduceWorld(g, op, ctx, { dm }) {
  switch (op.k) {
    case 'g/world': {
      const d = op.d && typeof op.d === 'object' ? op.d : {}; if (op.a !== dm) return g;
      if (d.clear === true) { if (!g.world && !g.keys) return g; const { keys: _k, ...rest } = g; return { ...rest, world: null }; }   // a new game: the old keys fit nothing any more
      if (typeof d.w !== 'string' || !/^\w{1,20}$/.test(d.w)) return g;
      const old = g.world && g.world.w === d.w ? g.world : { w: d.w, here: '', places: {} }, p = d.place === undefined ? null : cleanPlace(d.place); if (d.place !== undefined && !p) return g;
      let places = old.places;
      if (Array.isArray(d.old)) {
        const spots = new Set(Object.values(places).map(x => x.at.join())), back = {};
        for (const o of d.old.slice(0, MAX_OLD)) { const c = cleanPlace(o); if (!c || c.heard || places[c.id] || spots.has(c.at.join()) || Object.keys(places).length + Object.keys(back).length >= MAX_PLACES) continue; spots.add(c.at.join()); back[c.id] = lean(c); }
        return Object.keys(back).length ? { ...g, world: { ...old, places: { ...back, ...places } } } : g;
      }
      if (p) {
        const { [p.id]: _was, ...rest } = places, ids = Object.keys(rest), [x, y, z] = p.at; if (ids.some(id => { const a = rest[id].at; return a[0] === x && a[1] === y && a[2] === z; })) return g;   // two places never share a spot
        places = { ...Object.fromEntries(ids.slice(-(MAX_PLACES - 1)).map((id, i, l) => [id, i < l.length - MAX_PICTURES + 1 && rest[id].enc ? lean(rest[id]) : rest[id]])), [p.id]: p };
      }
      const here = typeof d.here === 'string' && Object.hasOwn(places, d.here) ? d.here : '';
      return { ...g, world: { w: d.w, here, places } };
    }
    default: return undefined;
  }
}
