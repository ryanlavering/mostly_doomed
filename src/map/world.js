/* MD-5: the places of one game as one world. Every place has a spot on a large grid and a floor: [x, y, z], z 0 is the ground, below it is under the earth. A way that leads east from [0,0,0] leads to [1,0,0]; stairs down lead to [0,0,-1].
   So where a way leads is never stored: it is whatever lies there. When nothing does, a place is chosen that makes sense past that kind of way (owner, 2026-12-23: "The main point is that it makes sense. A sewer can pop up in any building, but not a desert or river. A tavern doesn't have a cave upstairs.").
   When something does, the two are joined whatever they are, and it stays so for that game (owner: "It just becomes canon in that game."). Pure: no DOM, no storage. Docs: docs/design/world.md. */
import { kindAt, blocks, decode, encode } from './grid.js';
import { OPPOSITE, wayDir, cleanEntries } from './entries.js';

export const STEP = { n: [0, -1, 0], s: [0, 1, 0], e: [1, 0, 0], w: [-1, 0, 0], up: [0, 0, 1], down: [0, 0, -1] };
/** What the land is like above and around: kept underground too, so that one who goes down in a desert comes up in a desert. */
export const LANDS = ['town', 'forest', 'desert', 'swamp', 'coast'];
const NEAR = { town: ['forest', 'coast'], forest: ['town', 'swamp', 'coast'], desert: ['coast'], swamp: ['forest', 'coast'], coast: ['town', 'forest', 'desert', 'swamp'] };   // which lands lie next to each other
const LAND_OF = { 'street-market': 'town', tavern: 'town', warehouse: 'town', sewer: 'town', cellar: 'town', 'upper-floor': 'town', farm: 'town', forest: 'forest', desert: 'desert', swamp: 'swamp', coast: 'coast' };
const surface = land => land === 'town' ? 'street-market' : land;
const BUILDING = ['tavern', 'warehouse'], DEEP = ['sewer', 'crypt', 'cellar'];
/** The floor a place is on when the party starts there. */
export const floorOf = place => DEEP.includes(place) ? -1 : place === 'upper-floor' ? 1 : 0;

/** The places that make sense past a way: `from` = {place, land}, `dir`, `z` = the floor it leads to. Never empty; one that is named twice is twice as likely. */
export function beyond({ place, land }, dir, z) {
  if (place === 'farm' && dir === 'down' && z < 0) return ['cellar'];   // MD-277: a root cellar
  const town = land === 'town', open = [surface(land), surface(land), ...NEAR[land].map(surface)], hollow = place === 'cave' || place === 'mine', top = town ? ['street-market'] : [surface(land), 'ruined-keep'];
  if (hollow && z > 0) return ['ruined-keep'];   // MD-136: up out of a mine in a hillside is the keep on the hill, not one more mine
  if (hollow && z === 0 && dir === 'down') return [place];
  if (dir === 'up') {
    if (z > 0) return ['upper-floor'];
    if (z < 0) return place === 'sewer' ? ['sewer', 'cellar'] : place === 'cellar' ? ['cellar'] : town ? ['cellar', 'cellar', 'crypt', 'cave'] : ['crypt', 'cave'];
    return place === 'cellar' ? BUILDING : top;
  }
  if (dir === 'down') {
    if (z > 0) return ['upper-floor'];
    if (z === 0) return place === 'ruined-keep' ? ['ruined-keep', 'cave'] : town ? BUILDING : ['ruined-keep'];
    if (BUILDING.includes(place)) return ['cellar', 'cellar', 'sewer', 'crypt'];
    if (place === 'street-market') return ['sewer'];
    if (place === 'sewer' || place === 'cellar') return ['sewer', 'crypt'];
    return place === 'ruined-keep' ? ['crypt', 'crypt', 'cave'] : ['cave', 'crypt', 'mine'];
  }
  if (z > 0) return place === 'ruined-keep' ? ['ruined-keep', 'upper-floor'] : ['upper-floor'];   // the castle on the hill goes on
  if (z < 0) return place === 'sewer' ? ['sewer', 'sewer', 'crypt', 'cave'] : place === 'cellar' ? ['cellar', 'sewer', 'crypt'] : place === 'crypt' ? ['crypt', 'cave'] : ['cave', 'mine', 'crypt'];
  if (BUILDING.includes(place)) return ['street-market'];
  if (place === 'street-market') return ['street-market', 'street-market', 'tavern', 'tavern', 'warehouse', 'warehouse', 'farm', 'farm', ...NEAR.town.map(surface)];
  if (place === 'farm') return ['farm', 'street-market', 'street-market', ...NEAR.town.map(surface), 'ruined-keep'];
  if (hollow || place === 'ruined-keep') return hollow ? [...open, 'ruined-keep'] : open;
  return [...open, ...(NEAR[land].includes('town') ? ['farm'] : []), 'ruined-keep', 'ruined-keep', NEAR[land].includes('town') ? 'street-market' : surface(land), 'cave', 'mine'];
}
/** The land around a new place reached from `from`: its own when it has one, else that of the way there. */
export const landFor = (place, from) => place === 'street-market' || place === 'farm' || LANDS.includes(place) ? LAND_OF[place] : from ? from.land : LAND_OF[place] || 'forest';

export const emptyWorld = () => ({ v: 1, n: 0, here: null, nodes: {} });
export const nodeAt = (w, at) => { for (const id in w.nodes) { const a = w.nodes[id].at; if (a[0] === at[0] && a[1] === at[1] && a[2] === at[2]) return w.nodes[id]; } return null; };
export const stepFrom = (at, dir) => at.map((v, i) => v + STEP[dir][i]);
/* MD-273 (owner, 2027-01-01): "In towers and any upstairs place: unless there's a reason for the gap (sky bridge etc) there must be a logical room below down to ground level. Rooms upstairs shouldn't be significantly larger than their downstairs."
   So what stands upstairs, or can be walked to up there, decides what may come under it, and a way up there that would end over a street is no way. A keep on a hill has the hill below it. */
const HOUSE = ['tavern', 'warehouse', 'upper-floor', 'ruined-keep'], HILL = ['cave', 'mine'], SIDES = ['n', 's', 'e', 'w'];
const inColumn = (w, at) => Object.values(w.nodes).filter(n => n.at[0] === at[0] && n.at[1] === at[1]);
/** Can something stand at `at` (floor 1 or higher) with what is under it now? `place`: what it would be. */
export const holdsUp = (w, at, place = 'upper-floor') => inColumn(w, at).every(n => n.at[2] < 0 || n.at[2] >= at[2] || HOUSE.includes(n.place) || HILL.includes(n.place) && (place === 'ruined-keep' || at[2] > 1));   // on a hill, with a keep between: needed()
/** What has to be at the free spot `at` so that the floors above it stand on something; null when anything may. First the lowest place over it, else a place upstairs next door with a way that leads over it. */
const needer = (w, at) => {
  const z = at[2]; if (z < 0) return null; const over = inColumn(w, at).filter(n => n.at[2] > z).sort((a, b) => a.at[2] - b.at[2])[0];
  const by = over || Object.values(w.nodes).find(n => n.at[2] > 0 && n.at[2] >= z && SIDES.some(d => (n.ways || []).some(e => e.dir === d) && ((a => a[0] === at[0] && a[1] === at[1])(stepFrom(n.at, d))))); return by && by.at[2] > 0 ? by : null;
};
export function needed(w, at) {
  const z = at[2], by = needer(w, at); if (!by) return null;
  if (by.place === 'ruined-keep' || z > 0 && inColumn(w, at).some(n => n.at[2] >= 0 && n.at[2] < z && HILL.includes(n.place))) return z > 0 ? ['ruined-keep'] : ['ruined-keep', ...HILL]; return z > 0 ? ['upper-floor', 'ruined-keep'] : by.land === 'town' ? BUILDING : ['ruined-keep'];
}
/** The sides of a place at `at` that would lead out over a street or a wood. */
export const overNothing = (w, at, place) => at[2] < 1 ? [] : SIDES.filter(d => { const to = stepFrom(at, d); return !nodeAt(w, to) && !holdsUp(w, to, place); });
/* MD-274 (owner, 2027-01-01): "Buildings should be either towers (stack with few horizontal connectors) or palaces (lots of connectors)". A node has `house: {id, as}`, the same for all of one building, on the DM's device only. */
export const TOWER_TOP = 4, HALLS = 5, BRIDGE = 1 / 6, CLIMB = .8;
/** The building a new place belongs to: that of the floors over or under it, or of the palace next door; else a new one. null for what is no building. */
export function houseOf(w, at, place, from = null, rng = Math.random) {
  if (!HOUSE.includes(place) || at[2] < 0) return null; const by = needer(w, at), next = from && from.at[2] === at[2] && at[2] > 0 ? from : null;
  const has = inColumn(w, at).find(n => n.house) || [next, by].find(n => n && n.house && n.house.as === 'palace'); return has ? has.house : { id: 'h' + (w.n + 1), as: next && next.house || rng() < .5 ? 'tower' : 'palace' };
}
/** The ways of a map (`m`, `entries`) as its building has them: a tower climbs, and has a bridge to the next one now and then; a palace has doors on every side, up to HALLS rooms on a floor. `back`: the side they come from, which stays. */
export function houseWays(w, m, entries, { at, place, house, back = null, top = 2 }, rng = Math.random) {
  let list = cleanEntries(entries); const z = at[2], dirOf = e => wayDir(m, e), air = overNothing(w, at, place), there = d => d === back || !!nodeAt(w, stepFrom(at, d)); const below = d => { const s = stepFrom(at, d), n = nodeAt(w, [s[0], s[1], 0]); return air.includes(d) && !!n && n.ways.length > 0 && !HOUSE.includes(n.place) && !HILL.includes(n.place); };   // MD-275: a place they know lies under that side: a window
  list = list.flatMap(e => dirOf(e) === back || !air.includes(dirOf(e)) ? [e] : below(dirOf(e)) ? [{ ...e, name: 'Window', win: true }] : []); if (!list.some(e => e.win)) for (const d of SIDES) if (d !== back && below(d)) { const l = openWay(m, list, d); if (l && l.length > list.length) { list = [...l.slice(0, -1), { ...l.at(-1), name: 'Window', win: true }]; break; } }
  if (!house) return list;
  const tower = house.as === 'tower', add = d => { const l = list.some(e => dirOf(e) === d) ? null : openWay(m, list, d); if (l && l.length > list.length && dirOf(l.at(-1)) === d) list = l; }, fresh = e => !e.win && SIDES.includes(dirOf(e)) && !there(dirOf(e));
  if (z > 0) {
    const halls = Object.values(w.nodes).filter(n => n.at[2] === z && n.house && n.house.id === house.id), known = new Set([at.join(), ...halls.flatMap(n => [n.at, ...(n.ways || []).filter(e => SIDES.includes(e.dir)).map(e => stepFrom(n.at, e.dir))]).map(a => a.join())]);   // also the rooms nobody has been in yet
    if (tower) { const one = rng() < BRIDGE && list.find(fresh); list = list.filter(e => e === one || !fresh(e)); }
    else {
      const at2 = d => stepFrom(at, d).join(), sides = () => new Set(list.map(dirOf).filter(x => SIDES.includes(x))); list = list.filter(e => !fresh(e) || known.has(at2(dirOf(e))) || known.size < HALLS && !!known.add(at2(dirOf(e))));
      for (const d of SIDES) if (!air.includes(d) && (known.has(at2(d)) ? halls.some(n => n.at.join() === at2(d)) : sides().size < 3 && known.size < HALLS)) { add(d); known.add(at2(d)); }
    }
  }
  const high = tower ? TOWER_TOP : top; if (z >= high) list = list.filter(e => dirOf(e) !== 'up' || back === 'up'); else if ((tower || z === 0) && rng() < CLIMB) add('up'); return list;
}
/** How big a place at `at` may be, by the floors above and below it: {most: [w, h]} of the nearest one below (else of `from`, the place upstairs next door), {least: [w, h]} of the largest one above. */
export function fitting(w, at, from = null) {
  if (at[2] < 0) return {}; const l = inColumn(w, at).filter(n => n.at[2] >= 0 && HOUSE.includes(n.place) && n.w > 0 && n.h > 0), below = l.filter(n => n.at[2] < at[2]).sort((a, b) => b.at[2] - a.at[2])[0] || (at[2] > 0 && from && from.at[2] > 0 && from.w > 0 ? from : null), above = l.filter(n => n.at[2] > at[2]).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return { ...(below && at[2] > 0 ? { most: [below.w, below.h] } : {}), ...(above ? { least: [above.w, above.h] } : {}) };
}
/** What lies past the way `dir` of place `id`: {at, node} when it is there already, else {at, places} to choose from. */
export function past(w, id, dir) {
  if (dir === 'short') { const from = w.nodes[id], node = w.nodes[((from.ways || []).find(e => e.dir === dir) || {}).to] || null; return { at: node ? node.at : from.at, node, places: node ? undefined : [from.place] }; }   // MD-302
  const from = w.nodes[id], side = stepFrom(from.at, dir), win = (from.ways || []).some(e => e.win && e.dir === dir), at = win ? [side[0], side[1], 0] : side, node = nodeAt(w, at);
  if (node) return { at, node }; const places = beyond(from, dir, at[2]), want = needed(w, at), fit = want && places.filter(p => want.includes(p)); return { at, node: null, places: !want ? places : fit.length ? fit : want.slice(0, want[0] === 'ruined-keep' || want[0] === 'upper-floor' ? 1 : 2) };
}
/** MD-239: where somebody ends up who falls `deep` floors at most from place `id`: {drop, at, node} or {drop, at, places}, as past() has it. The first place under there stops them; the ground does too, for who falls upstairs; `shut(node)`: one they must not fall into. null: there is nothing to fall into. */
export function under(w, id, deep, bottom = -4, shut = () => false) {
  const from = w.nodes[id], [x, y, z] = from.at, low = Math.max(z - deep, z > 0 ? 0 : bottom); let to = z;
  while (to > low) { const node = nodeAt(w, [x, y, to - 1]); if (node && shut(node)) break; to--; if (node) return { drop: z - to, at: [x, y, to], node }; }
  if (to === z) return null; const at = [x, y, to], places = beyond(from, 'down', to), want = needed(w, at), fit = want && places.filter(p => want.includes(p)); return { drop: z - to, at, node: null, places: !want ? places : fit.length ? fit : want.slice(0, 1) };
}
/** A new place in the world: `ways` as the map's own record has them, each with the side it leads to. Returns [world, id]. */
export function addPlace(w, { place, at, land, name = '', ways = [] }) {
  if (nodeAt(w, at)) throw new Error('there is a place already');
  const id = 'p' + (w.n + 1); return [{ ...w, n: w.n + 1, nodes: { ...w.nodes, [id]: { id, place, land, at, name, ways, taken: [] } } }, id];
}
/** The first place, or one that no way leads to (the DM picked it: the party travels): well apart from all others. */
export function farSpot(w, place) {
  const all = Object.values(w.nodes); return all.length ? [Math.max(...all.map(n => n.at[0])) + 4, 0, floorOf(place)] : [0, 0, floorOf(place)];
}
/** The party has gone from `a` by `dir` to `b`: both sides remember it. */
export function walked(w, a, dir, b) {
  if ((w.nodes[a].ways || []).some(e => e.win && e.dir === dir)) return { ...w, here: b };   // MD-275: nobody climbs back in
  const mark = (n, d) => n.taken.includes(d) ? n : { ...n, taken: [...n.taken, d] };
  return { ...w, here: b, nodes: { ...w.nodes, [a]: mark(w.nodes[a], dir), [b]: mark(w.nodes[b], OPPOSITE[dir]) } };
}
/** From here to the nearest place with a way nobody has taken: the sides to go, in order ([] = there is one here). null when all has been walked. `known(node)`: the ways the party knows of. */
export function toUnknown(w, id = w.here, known = n => n.ways) {
  const seen = new Set([id]), todo = [[id, []]];
  while (todo.length) {
    const [at, path] = todo.shift(), n = w.nodes[at]; if (known(n).some(x => !n.taken.includes(x.dir) && !past(w, at, x.dir).node)) return path;
    for (const d of n.taken) { const to = past(w, at, d).node; if (to && !seen.has(to.id)) { seen.add(to.id); todo.push([to.id, [...path, d]]); } }
  }
  return null;
}

/** MD-108: the way to the nearest place that `is` accepts, by ways the party has walked: {id, path: [dir]}, the place itself with an empty path; null when there is none. */
export function nearestPlace(w, id, is) {
  const seen = new Set([id]), todo = [[id, []]]; if (!w.nodes[id]) return null;
  while (todo.length) { const [at, path] = todo.shift(); if (is(at)) return { id: at, path }; for (const d of w.nodes[at].taken) { const to = past(w, at, d).node; if (to && !seen.has(to.id)) { seen.add(to.id); todo.push([to.id, [...path, d]]); } } }
  return null;
}

/** MD-244: a free spot two to four steps from `at` on the floor z, for a place they have only heard of; null when everything around is taken. */
export function spotNear(w, at, z, rng = Math.random) {
  const l = []; for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) { const d = Math.abs(dx) + Math.abs(dy), p = [at[0] + dx, at[1] + dy, z]; if (d >= 2 && d <= 4 && !nodeAt(w, p) && !needed(w, p)) l.push(p); } return l.length ? l[Math.floor(rng() * l.length)] : null;
}
/** Steps between two spots of the world; a floor counts for two. */
export const apart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + 2 * Math.abs(a[2] - b[2]);
/** MD-300: the ways of a new map at `at` for a party that makes for `goal`, a spot it has only heard of: one of them at least leads nearer. Without it they came to the room next to the place, found no way in and went round and round it. */
export function wayNearer(w, m, entries, at, goal, place) {
  const air = overNothing(w, at, place), near = [...SIDES, 'down', 'up'].filter(d => !air.includes(d) && apart(stepFrom(at, d), goal) < apart(at, goal)), list = cleanEntries(entries), flat = at[0] === goal[0] && at[1] === goal[1];
  if (list.some(e => !e.win && near.includes(wayDir(m, e)))) return list; const fit = d => { const n = nodeAt(w, stepFrom(at, d)); return !n || n.at.join() === goal.join(); };
  for (const d of near.filter(d => fit(d) && (SIDES.includes(d) || flat || at[2] > 0))) { const l = openWay(m, list, d); if (l && l.length > list.length && wayDir(m, l.at(-1)) === d) return l; } return list;
}
/** MD-244: towards a place no way they have walked leads to: by the way nobody has taken that ends nearest to it, counting the steps to get there. The sides to go, in order; null when no way is left. */
export function towards(w, id, target, known = n => n.ways) {
  const goal = w.nodes[target], seen = new Set([id]), todo = [[id, []]]; if (!goal || !w.nodes[id]) return null; let best = null;
  while (todo.length) {
    const [at, path] = todo.shift(), n = w.nodes[at];
    for (const { dir } of known(n)) if (!n.taken.includes(dir)) { const cost = path.length + 1 + apart(past(w, at, dir).at, goal.at); if (!best || cost < best.cost) best = { cost, path: [...path, dir] }; }
    for (const d of n.taken) { const to = past(w, at, d).node; if (to && !seen.has(to.id)) { seen.add(to.id); todo.push([to.id, [...path, d]]); } }
  }
  return best && best.path;
}

/* MD-270 (owner, 2026-12-31): "if the party chooses to go to a spot on the map that is more than 3 rooms away they may choose to warp there. The chance of a wayward encounter along the way scales regularly with the number of intervening rooms, and the party might be pulled into a transit room if they find monsters." */
export const TRIP_OVER = 3;
/** How likely something happens on a trip past `n` places, each with the chance `each`. */
export const tripRisk = (n, each) => 1 - (1 - each) ** Math.max(0, n);
/** A trip over `hops` (the sides to go, all walked before): {end: the last place reached, from, dir: the way into it, met: true when they were held up there, past: places passed}. `busy(id)`: enemies still stand there, so nobody gets by. null when the way is broken. */
export function trip(w, id, hops, { each = .1, busy = () => false, rng = Math.random } = {}) {
  let at = id; for (const [i, dir] of hops.entries()) {
    const n = w.nodes[at] && w.nodes[at].taken.includes(dir) && past(w, at, dir).node; if (!n) return null; const last = i === hops.length - 1, held = !last && busy(n.id), met = !last && !held && rng() < each;
    if (last || held || met) return { end: n.id, from: at, dir, met, held, past: i }; at = n.id;
  } return null;
}

/* MD-136 (owner, 2026-12-27): "bias toward going up if they haven't been to the surface in 5 or more encounters (retracing cleared rooms that do not have new monsters does not count)". */
const UNDER = ['cave', 'mine', 'crypt', 'sewer', 'cellar'], BACK = 12;
export const LONG_BELOW = 5;
/** Open country, a street, a house and every floor of it, a keep and its tower. Not a cave or a mine, even one entered on level ground. */
export const isSurface = place => !UNDER.includes(place);
/** Encounters since the party was last on the surface. `fresh`: a new place, or new monsters in an old one. */
export const belowNow = (n, place, fresh) => isSurface(place) ? 0 : (n | 0) + (fresh ? 1 : 0);
/** How likely the party makes for the surface: 3 in 4 after five, always after nine. */
export const upChance = n => n < LONG_BELOW ? 0 : Math.min(1, 0.75 + (n - LONG_BELOW) / 16);
/** The sides that lead towards the surface: a way up nobody has taken (or out of a hillside), else the first step to the nearest place that has one or is on the surface, a few places back at most; else any new way here that does not go down. null: no such way is known. */
export function upward(w, id, known = n => n.ways) {
  const here = w.nodes[id]; if (!here || isSurface(here.place)) return null;
  const free = n => known(n).map(x => x.dir).filter(d => !n.taken.includes(d)), out = n => free(n).filter(d => d === 'up' || d !== 'down' && n.at[2] >= 0 && !isUnder(past(w, n.id, d).node));
  const near = nearestPlace(w, id, x => isSurface(w.nodes[x].place) || out(w.nodes[x]).length > 0); if (near && near.path.length <= BACK) return near.path.length ? [near.path[0]] : out(here);
  const level = free(here).filter(d => d !== 'down' && !past(w, id, d).node); return level.length ? level : null;
}
/** MD-138, the order to go deep: a way down nobody has taken, else the first step to the nearest place that has one, else any new way that does not go up. null: no such way is known. */
export function downward(w, id, known = n => n.ways) {
  if (!w.nodes[id]) return null; const free = n => known(n).map(x => x.dir).filter(d => !n.taken.includes(d));
  const near = nearestPlace(w, id, x => free(w.nodes[x]).includes('down')); if (near && near.path.length <= BACK) return near.path.length ? [near.path[0]] : ['down'];
  const level = free(w.nodes[id]).filter(d => d !== 'up' && !past(w, id, d).node); return level.length ? level : null;
}
/** MD-139 (owner, 2026-12-27): "Increased depth or height should have some additional risk/reward component." `n` = floors below or above the ground. Per floor the monsters get 15 parts in 100 more, a prize 30 more: who dares, gains. */
export const riskAt = n => 1 + 0.15 * Math.abs(n), gainAt = n => 1 + 0.3 * Math.abs(n);
const isUnder = n => !!n && !isSurface(n.place);

/* ---- the map's own side ---- */
const NEW_WAY = { n: 'North passage', s: 'South passage', e: 'East passage', w: 'West passage', up: 'Stairs up', down: 'Stairs down', short: 'Passage' };
/** The ways of a map with their sides. */
export const waysOf = (m, entries) => cleanEntries(entries).map(e => ({ x: e.x, y: e.y, name: e.name, dir: wayDir(m, e), ...(e.win ? { win: true } : {}), ...(e.to ? { to: e.to } : {}) }));
/** Two maps that grew together: this one gets a way on the side `dir` when it has none, on floor that can be walked to, as near that side as there is. Returns the entries (the same list when it had one), or null when there is no floor at all. */
export function openWay(m, entries, dir) {
  const list = cleanEntries(entries); if (list.some(e => wayDir(m, e) === dir)) return list;
  const from = list[0] || (() => { const i = m.cells.findIndex(c => c === 'o'); return i < 0 ? null : { x: i % m.w, y: Math.floor(i / m.w) }; })(); if (!from) return null;
  const seen = new Set([from.y * m.w + from.x]), todo = [from], stair = !SIDES.includes(dir); let best = null;
  while (todo.length) {
    const c = todo.shift(), edge = { n: c.y, s: m.h - 1 - c.y, w: c.x, e: m.w - 1 - c.x }, apart = Math.min(99, ...list.map(e => Math.max(Math.abs(e.x - c.x), Math.abs(e.y - c.y))));
    const cost = stair ? -apart : edge[dir] * 10 - Math.min(6, apart);
    if (kindAt(m, c.x, c.y) === 'o' && apart > 0 && (!best || cost < best.cost)) best = { x: c.x, y: c.y, cost };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.x + dx, y = c.y + dy, i = y * m.w + x, k = kindAt(m, x, y); if (!seen.has(i) && (!blocks(k) || k === 'D' || k === 'L')) { seen.add(i); todo.push({ x, y }); } }
  }
  return best ? [...list, { x: best.x, y: best.y, name: NEW_WAY[dir], ...(wayDir(m, best) === dir ? {} : { dir }) }].slice(-8) : null;
}

/** What everybody may see of a place on the world map: its shape as far as the party has seen it, and the ways whose square it has seen. `map` is the published map, never the DM's. */
export function publicPlace(node, map) {
  const ways = node.ways.filter(e => !e.win && e.x < map.w && e.y < map.h && (node.taken.includes(e.dir) || !['u', 's'].includes(kindAt(map, e.x, e.y))))   // 's': a secret square looks like a wall
    .map(e => ({ x: e.x, y: e.y, dir: e.dir, ...(node.taken.includes(e.dir) ? { name: e.name, taken: true, ...(e.to ? { to: e.to } : {}) } : { name: '' }) }));   // what the DM calls a way is told once it has been taken
  return { id: node.id, place: node.place, name: node.name, at: node.at, enc: encode(map), ways };
}
/** The public place past a way `e` of the public place `p`: next door, or where a passage they have gone comes out. */
export const placePast = (places, byAt, p, e) => e.dir !== 'short' ? byAt.get(stepFrom(p.at, e.dir).join()) : places[e.to] || Object.values(places).find(q => q.ways.some(x => x.dir === 'short' && x.taken && x.to === p.id));
const DIRS = Object.keys(OPPOSITE), int = v => Number.isInteger(v) && Math.abs(v) < 1000;
/** A public place as it comes in an op, checked; null when it is not one. */
export function cleanPlace(p) {
  if (!p || typeof p !== 'object' || !/^p\d{1,4}$/.test(p.id) || !Array.isArray(p.at) || p.at.length !== 3 || !p.at.every(int) || typeof p.enc !== 'string' || p.enc.length > 8000 || !(p.enc === '' ? p.heard === true || !p.name : p.heard !== true && decode(p.enc))) return null;   // heard: nobody has been there yet (MD-244); no picture and no name: one left long ago (MD-280)
  const ways = (Array.isArray(p.ways) ? p.ways : []).filter(e => e && DIRS.includes(e.dir) && int(e.x) && int(e.y)).slice(0, 8).map(e => ({ x: e.x, y: e.y, dir: e.dir, name: String(e.name || '').slice(0, 30), ...(e.taken === true ? { taken: true, ...(e.dir === 'short' && /^p\d{1,4}$/.test(e.to) ? { to: e.to } : {}) } : {}) }));
  return { id: p.id, place: String(p.place || '').slice(0, 20), name: String(p.name || '').slice(0, 40), at: [...p.at], enc: p.enc, ways: p.heard === true ? [] : ways, ...(p.heard === true ? { heard: true } : {}) };
}
