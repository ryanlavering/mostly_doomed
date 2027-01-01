/* MD-276 (owner, 2027-01-01): what one walks on, by the kind of place: boards, brick, pavers, slabs, marble, earth and grass, in the strengths the owner picked from a picture (docs/design/map-art.md). Only for the look of it; quiet enough that tokens, doors and cover stay the brightest. Pure. */
import { encode, decode } from './grid.js';
/* [x, y, width, height, colour's letter] in eighths of a square: b the ground, d joints, l light, e the other shade. `v` = the variant of the square (0 to 3), `odd` = every other square, as on a chess board */
const courses = [[0, 3.5, 8, .5, 'd'], [0, 7.5, 8, .5, 'd']];
const wood = v => [...courses, v & 1 ? [2 + v, 0, .5, 3.5, 'd'] : [5 - v, 4, .5, 3.5, 'd'], [v, 1.5, 3, .5, 'l'], [4, 5.5, 2 + v / 2, .5, 'l']];
const brick = v => [...courses, [3.5, 0, .5, 3.5, 'd'], [7.5, 4, .5, 3.5, 'd'], ...(v & 1 ? [[4, 0, 3.5, 3.5, 'l']] : []), ...(v & 2 ? [[0, 4, 3.5, 3.5, 'l']] : [])];
const paver = v => [...courses, [3.5, 0, .5, 8, 'd'], [7.5, 0, .5, 8, 'd'], [v & 1 ? 0 : 4, v & 2 ? 0 : 4, 3.5, 3.5, 'l']];
const slab = v => [[0, 0, 7.5, .5, 'l'], [0, 7.5, 8, .5, 'd'], [7.5, 0, .5, 8, 'd'], ...(v === 1 ? [[2, 2, .5, 2, 'd'], [2.5, 4, 1.5, .5, 'd'], [4, 4.5, .5, 1.5, 'd']] : v === 2 ? [[5, 5.5, 2.5, .5, 'd'], [5, 6, .5, 1.5, 'd']] : [])];
const marble = (v, odd) => !odd ? [[0, 0, 8, 8, 'e']] : v & 1 ? [[1, 2, 2, .5, 'l'], [3, 2.5, 1.5, .5, 'l'], [4.5, 3, .5, 1.5, 'l']] : [[4, 5, 2, .5, 'l'], [3, 5.5, 1, .5, 'l']];
const earth = v => [[1 + v, 2, 1, 1, 'd'], [5, 5 - v / 2, 1.5, .5, 'l'], [2, 6, .5, .5, 'l']];
const grass = v => [[1 + v, 2, .5, 1, 'l'], [2 + v, 1.5, .5, 1.5, 'l'], [6 - v, 5.5, .5, 1, 'l'], [5, 3, 1.5, .5, 'd']];
export const FLOORS = {
  wood: { art: wood, b: '#4a3728', d: '#33261d', l: '#553f2e' }, brick: { art: brick, b: '#443332', d: '#312a2d', l: '#4d3a39' }, paver: { art: paver, b: '#3b404b', d: '#2c3039', l: '#424752' },
  slab: { art: slab, b: '#323641', d: '#292d36', l: '#373b46' }, marble: { art: marble, b: '#3b3f4b', e: '#2f343f', l: '#424753' }, cream: { art: marble, b: '#57513f', e: '#3f3b32', l: '#645d4a' },
  straw: { art: grass, b: '#4b3a28', d: '#40311f', l: '#665436' }, dirt: { art: earth, b: '#4b3a28', d: '#40311f', l: '#56442f' }, earth: { art: earth, b: '#343234', d: '#2e2d33', l: '#393738' }, grass: { art: grass, b: '#3c5816', d: '#334913', l: '#4d6a22' }   // one green (owner): under the blue of a night out of doors (TINT in scenetables.js) it is the dark one the owner picked, by day it is much greener
};
const OF_KIT = { farm: 'grass', room: 'wood', store: 'brick', drain: 'brick', street: 'paver', tomb: 'slab', ruin: 'slab', cave: 'earth', wood: 'grass' };
/** The floor of a map with this mood, '' for the plain one. */
export const floorOf = mood => !mood ? '' : Object.hasOwn(FLOORS, mood.floor || '') ? mood.floor : Object.hasOwn(OF_KIT, mood.kit || '') ? OF_KIT[mood.kit] : '';
/** The pieces of one square of it, or null for the plain floor. */
export const floorArt = (f, v, odd) => Object.hasOwn(FLOORS, f || '') ? [[0, 0, 8, 8, FLOORS[f].b], ...FLOORS[f].art(v, odd).map(([x, y, w, h, c]) => [x, y, w, h, FLOORS[f][c]])] : null;
/** A hall of marble, or '': mostly in a palace, now and then in a tower or a keep that stands alone, so that the floor does not tell which it is. Warehouses have none. */
export const marbleFor = (house, place, rng = Math.random) => !house || !['ruined-keep', 'upper-floor'].includes(place) || rng() >= (house.as === 'palace' ? .6 : .15) ? '' : rng() < .5 ? 'cream' : 'marble';
/* MD-277: a place with more than one ground has it square by square, in `mood.lay`, coded like the cells of a map: o grass, d dirt, D boards, O straw, u not seen. */
const LAID = { o: 'grass', d: 'dirt', D: 'wood', O: 'straw' };
export const layOk = s => typeof s === 'string' && s.length <= 20000 && /^\d{1,2}x\d{1,2}:(\d+[odDOu])*$/.test(s) && !!decode(s);
/** What of it may leave the DM's device: nothing of squares that are not shown (`cells` as they go out), nor what lies under a wall. */
export function shownLay(s, cells) { const m = layOk(s) && decode(s); return m && m.cells.length === cells.length ? encode({ ...m, cells: m.cells.map((k, i) => cells[i] === 'u' ? 'u' : cells[i] === 's' ? 'o' : k) }) : ''; }
let last = ['', null];
/** (i, j) => the floor of that square. */
export function floorsOf(mood) { const one = floorOf(mood), s = mood && mood.lay; if (!s) return () => one; if (last[0] !== s) last = [s, layOk(s) ? decode(s) : null]; const m = last[1]; return m ? (i, j) => i < 0 || j < 0 || i >= m.w || j >= m.h ? one : LAID[m.cells[j * m.w + i]] || one : () => one; }
/** Indoors on a farm: furniture in the house, hay and barrels in the barn, and no bushes. */
export const kitOn = (kit, fl) => kit !== 'farm' ? kit : fl === 'wood' ? 'room' : fl === 'straw' ? 'barn' : kit;
