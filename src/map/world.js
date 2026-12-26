/* MD-5: the places of one game as one world. Every place has a spot on a large grid and a floor: [x, y, z], z 0 is the ground, below it is under the earth. A way that leads east from [0,0,0] leads to [1,0,0]; stairs down lead to [0,0,-1].
   So where a way leads is never stored: it is whatever lies there. When nothing does, a place is chosen that makes sense past that kind of way (owner, 2026-12-23: "The main point is that it makes sense. A sewer can pop up in any building, but not a desert or river. A tavern doesn't have a cave upstairs.").
   When something does, the two are joined whatever they are, and it stays so for that game (owner: "It just becomes canon in that game."). Pure: no DOM, no storage. Docs: docs/design/world.md. */
import { kindAt, blocks, decode, encode } from './grid.js';
import { OPPOSITE, wayDir, cleanEntries } from './entries.js';

export const STEP = { n: [0, -1, 0], s: [0, 1, 0], e: [1, 0, 0], w: [-1, 0, 0], up: [0, 0, 1], down: [0, 0, -1] };
/** What the land is like above and around: kept underground too, so that one who goes down in a desert comes up in a desert. */
export const LANDS = ['town', 'forest', 'desert', 'swamp', 'coast'];
const NEAR = { town: ['forest', 'coast'], forest: ['town', 'swamp', 'coast'], desert: ['coast'], swamp: ['forest', 'coast'], coast: ['town', 'forest', 'desert', 'swamp'] };   // which lands lie next to each other
const LAND_OF = { 'street-market': 'town', tavern: 'town', warehouse: 'town', sewer: 'town', cellar: 'town', 'upper-floor': 'town', forest: 'forest', desert: 'desert', swamp: 'swamp', coast: 'coast' };
const surface = land => land === 'town' ? 'street-market' : land;
const BUILDING = ['tavern', 'warehouse'], DEEP = ['sewer', 'crypt', 'cellar'];
/** The floor a place is on when the party starts there. */
export const floorOf = place => DEEP.includes(place) ? -1 : place === 'upper-floor' ? 1 : 0;

/** The places that make sense past a way: `from` = {place, land}, `dir`, `z` = the floor it leads to. Never empty; one that is named twice is twice as likely. */
export function beyond({ place, land }, dir, z) {
  if ((place === 'cave' || place === 'mine') && (z > 0 || z === 0 && dir === 'down')) return [place];   // higher up in the same hill, and down again
  const town = land === 'town', open = [surface(land), surface(land), ...NEAR[land].map(surface)];
  if (dir === 'up') {
    if (z > 0) return ['upper-floor'];
    if (z < 0) return place === 'sewer' ? ['sewer', 'cellar'] : place === 'cellar' ? ['cellar'] : ['cave', 'mine', 'crypt'];
    return place === 'cellar' ? BUILDING : town ? ['street-market'] : place === 'crypt' ? [surface(land), 'ruined-keep'] : [surface(land)];
  }
  if (dir === 'down') {
    if (z > 0) return ['upper-floor'];
    if (z === 0) return town ? BUILDING : ['ruined-keep'];
    if (BUILDING.includes(place)) return ['cellar', 'cellar', 'sewer', 'crypt'];
    if (place === 'street-market') return ['sewer'];
    if (place === 'sewer' || place === 'cellar') return ['sewer', 'crypt'];
    return place === 'ruined-keep' ? ['crypt', 'crypt', 'cave'] : ['cave', 'crypt', 'mine'];
  }
  if (z > 0) return ['upper-floor'];
  if (z < 0) return place === 'sewer' ? ['sewer', 'sewer', 'crypt', 'cave'] : place === 'cellar' ? ['cellar', 'sewer', 'crypt'] : place === 'crypt' ? ['crypt', 'cave'] : ['cave', 'mine', 'crypt'];
  if (BUILDING.includes(place)) return ['street-market'];
  if (place === 'street-market') return ['street-market', 'street-market', 'tavern', 'tavern', 'warehouse', 'warehouse', ...NEAR.town.map(surface)];
  if (place === 'cave' || place === 'mine') return [place, ...open];
  return place === 'ruined-keep' ? open : [...open, 'ruined-keep', 'cave', 'mine'];
}
/** The land around a new place reached from `from`: its own when it has one, else that of the way there. */
export const landFor = (place, from) => place === 'street-market' || LANDS.includes(place) ? LAND_OF[place] : from ? from.land : LAND_OF[place] || 'forest';

export const emptyWorld = () => ({ v: 1, n: 0, here: null, nodes: {} });
export const nodeAt = (w, at) => { for (const id in w.nodes) { const a = w.nodes[id].at; if (a[0] === at[0] && a[1] === at[1] && a[2] === at[2]) return w.nodes[id]; } return null; };
export const stepFrom = (at, dir) => at.map((v, i) => v + STEP[dir][i]);
/** What lies past the way `dir` of place `id`: {at, node} when it is there already, else {at, places} to choose from. */
export function past(w, id, dir) {
  const from = w.nodes[id], at = stepFrom(from.at, dir), node = nodeAt(w, at);
  return node ? { at, node } : { at, node: null, places: beyond(from, dir, at[2]) };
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

/* ---- the map's own side ---- */
const NEW_WAY = { n: 'North passage', s: 'South passage', e: 'East passage', w: 'West passage', up: 'Stairs up', down: 'Stairs down' };
/** The ways of a map with their sides. */
export const waysOf = (m, entries) => cleanEntries(entries).map(e => ({ x: e.x, y: e.y, name: e.name, dir: wayDir(m, e) }));
/** Two maps that grew together: this one gets a way on the side `dir` when it has none, on floor that can be walked to, as near that side as there is. Returns the entries (the same list when it had one), or null when there is no floor at all. */
export function openWay(m, entries, dir) {
  const list = cleanEntries(entries); if (list.some(e => wayDir(m, e) === dir)) return list;
  const from = list[0] || (() => { const i = m.cells.findIndex(c => c === 'o'); return i < 0 ? null : { x: i % m.w, y: Math.floor(i / m.w) }; })(); if (!from) return null;
  const seen = new Set([from.y * m.w + from.x]), todo = [from], stair = dir === 'up' || dir === 'down'; let best = null;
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
  const ways = node.ways.filter(e => e.x < map.w && e.y < map.h && (node.taken.includes(e.dir) || !['u', 's'].includes(kindAt(map, e.x, e.y))))   // 's': a secret square looks like a wall
    .map(e => ({ x: e.x, y: e.y, dir: e.dir, ...(node.taken.includes(e.dir) ? { name: e.name, taken: true } : { name: '' }) }));   // what the DM calls a way is told once it has been taken
  return { id: node.id, place: node.place, name: node.name, at: node.at, enc: encode(map), ways };
}
const DIRS = Object.keys(STEP), int = v => Number.isInteger(v) && Math.abs(v) < 1000;
/** A public place as it comes in an op, checked; null when it is not one. */
export function cleanPlace(p) {
  if (!p || typeof p !== 'object' || !/^p\d{1,4}$/.test(p.id) || !Array.isArray(p.at) || p.at.length !== 3 || !p.at.every(int) || typeof p.enc !== 'string' || p.enc.length > 8000 || !decode(p.enc)) return null;
  const ways = (Array.isArray(p.ways) ? p.ways : []).filter(e => e && DIRS.includes(e.dir) && int(e.x) && int(e.y)).slice(0, 8).map(e => ({ x: e.x, y: e.y, dir: e.dir, name: String(e.name || '').slice(0, 30), ...(e.taken === true ? { taken: true } : {}) }));
  return { id: p.id, place: String(p.place || '').slice(0, 20), name: String(p.name || '').slice(0, 40), at: [...p.at], enc: p.enc, ways };
}
