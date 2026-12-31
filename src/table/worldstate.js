/* MD-30: what everybody knows of the world (docs/design/world.md). Pure, no DOM.
   g.world = null | {w: which world, here: place id | '', places: {id: publicPlace() of src/map/world.js}}, the place heard of last at the end. It comes from the DM's device (worldpane.js tickWorld, journey.js leavePlace),
   which sends one place at a time, made from the published map: a way nobody has seen, a monster, loot or a secret is never in it. */
import { cleanPlace } from '../map/world.js';

export const MAX_PLACES = 200, MAX_PICTURES = 60;   // beyond that the places left longest ago lose their picture, then go
/** g/world {w, here, place?}: a place as it is known now, and where the party is; {clear: true}: a new game. Only from the DM. */
export function reduceWorld(g, op, ctx, { dm }) {
  switch (op.k) {
    case 'g/world': {
      const d = op.d && typeof op.d === 'object' ? op.d : {}; if (op.a !== dm) return g;
      if (d.clear === true) { if (!g.world && !g.keys) return g; const { keys: _k, ...rest } = g; return { ...rest, world: null }; }   // a new game: the old keys fit nothing any more
      if (typeof d.w !== 'string' || !/^\w{1,20}$/.test(d.w)) return g;
      const old = g.world && g.world.w === d.w ? g.world : { w: d.w, here: '', places: {} }, p = d.place === undefined ? null : cleanPlace(d.place); if (d.place !== undefined && !p) return g;
      let places = old.places;
      if (p) {
        const { [p.id]: _was, ...rest } = places, ids = Object.keys(rest), at = JSON.stringify(p.at); if (ids.some(id => JSON.stringify(rest[id].at) === at)) return g;   // two places never share a spot
        places = { ...Object.fromEntries(ids.slice(-(MAX_PLACES - 1)).map((id, i, l) => [id, i < l.length - MAX_PICTURES + 1 && rest[id].enc ? { ...rest[id], enc: '' } : rest[id]])), [p.id]: p };
      }
      const here = typeof d.here === 'string' && Object.hasOwn(places, d.here) ? d.here : '';
      return { ...g, world: { w: d.w, here, places } };
    }
    default: return undefined;
  }
}
