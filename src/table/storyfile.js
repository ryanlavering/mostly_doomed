/* MD-263, step 5: the record of a game (chronicle.js) as a file: on its own, to be read on any device, or as part of a saved game (game/saves.js). A file comes from anywhere: every row is built anew from what is known to be right. Pure. */
import { cleanEvent } from './events.js';
import { cleanPlace } from '../map/world.js';
import { decode } from '../map/grid.js';
import { KITS } from '../map/tiles.js';
import { FLOORS, layOk } from '../map/floors.js';
import { skyOf } from '../map/scenetables.js';
import { MOST } from './chronicle.js';

export const STORY = 'mostly-doomed-story', VERSION = 1, BIGGEST = 4e7;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const keyOk = k => /^[cmn]:.{1,60}$/.test(k), spot = p => Array.isArray(p) && num(p[0], 200) && num(p[1], 200), square = p => [p[0], p[1], num(p[2], 9) && p[2] || 1];
const entries = (o, n) => Object.entries(isObj(o) ? o : {}).slice(0, n), WHY = ['came', 'saw', 'left', 'fight', 'round', 'over', 'hour'], HOW = ['note', 'fact', 'end', 'level'];
function cleanRow(r) {
  if (!isObj(r) || !num(r.i, 1e9)) return null; const out = { i: r.i, k: r.k }; for (const [k, most] of [['c', 1e10], ['f', 1e6], ['r', 1e5]]) if (num(r[k], most)) out[k] = r[k]; if (/^p\d{1,4}$/.test(r.p)) out.p = r.p;
  if (r.k === 'place') return { ...out, name: str(r.name, 60) };
  if (r.k === 'story') return HOW.includes(r.how) ? { ...out, how: r.how, id: str(r.id, 80), t: str(r.t, 600), ...(r.from ? { from: str(r.from, 60) } : {}), ...(r.at ? { at: str(r.at, 60) } : {}) } : null;
  if (r.k === 'event') {
    if (!isObj(r.e)) return null; const e = cleanEvent({ pos: { [r.e.a]: 1, [r.e.t]: 1 } }, r.e); if (!e) return null;
    return { ...out, e: { ...e, id: str(r.e.id, 80), r: num(r.e.r, 1e5) ? r.e.r : 0, tn: num(r.e.tn, 1e3) ? r.e.tn : 0, ...(num(r.e.n, 99999) ? { n: r.e.n } : {}), ...(r.e.gone ? { gone: true } : {}) } };
  }
  if (r.k === 'walk') { const w = r.w; return isObj(w) && keyOk(w.key) && Array.isArray(w.path) && w.path.length > 1 && w.path.length < 400 && w.path.every(spot) ? { ...out, w: { n: num(w.n, 1e9) ? w.n : 0, key: w.key, path: w.path.map(p => [p[0], p[1]]), spd: num(w.spd, 500) && w.spd || 30, ...(w.dash ? { dash: true } : {}) } } : null; }
  if (r.k === 'put') return { ...out, pos: Object.fromEntries(entries(r.pos, 200).filter(([k, p]) => keyOk(k) && (p === 0 || spot(p))).map(([k, p]) => [k, p && square(p)])) };
  if (r.k !== 'frame' || !WHY.includes(r.why) || typeof r.map !== 'string' || r.map.length > 16000 || !decode(r.map)) return null;
  const fell = (Array.isArray(r.out) ? r.out : []).filter(keyOk).slice(0, 200);
  return { ...out, why: r.why, map: r.map, ...(Object.hasOwn(KITS, r.kit) ? { kit: r.kit } : {}), ...(typeof r.floor === 'string' && Object.hasOwn(FLOORS, r.floor) ? { floor: r.floor } : {}), ...(layOk(r.lay) ? { lay: r.lay } : {}), ...(skyOf(r.mood) ? { mood: skyOf(r.mood) } : {}), pos: Object.fromEntries(entries(r.pos, 200).filter(([k, p]) => keyOk(k) && spot(p)).map(([k, p]) => [k, square(p)])), ...(fell.length ? { out: fell } : {}),
    who: Object.fromEntries(entries(r.who, 60).filter(([, l]) => Array.isArray(l)).map(([k, l]) => [k.slice(0, 80), [str(l[0], 40), str(l[1], 30), num(l[2], 99) ? l[2] : 1]])) };
}
/** Rows from a file, checked, in order, each number once. */
export function cleanRows(list) { const by = new Map(); for (const r of (Array.isArray(list) ? list : []).slice(0, MOST * 1.1)) { const c = cleanRow(r); if (c) by.set(c.i, c); } return [...by.values()].sort((a, b) => a.i - b.i); }
/** The world as the table shows it to everybody, for the picture from above; null without one. */
export function cleanWorld(w) { const places = {}; for (const [, p] of entries(w && w.places, 2000)) { const c = cleanPlace(p); if (c) places[c.id] = c; } return Object.keys(places).length ? { w: 'file', here: '', places } : null; }
export const toStory = ({ rows, world = null, at = Date.now() }) => JSON.stringify({ format: STORY, version: VERSION, at, rows, ...(world ? { world: { places: world.places } } : {}) });
/** {rows, world, at} or {error}. A saved game's file can be read too: it has the story in it. */
export function fromStory(text) {
  let o = null; try { o = JSON.parse(text); } catch {} const s = isObj(o) && (o.format === STORY ? o : o.format === 'mostly-doomed-game' && isObj(o.story) ? o.story : null); if (!s) return { error: 'There is no story in that file.' };
  if (!(o.version <= VERSION)) return { error: 'That file is from a newer version of the game. Reload the page and try again.' };
  const rows = cleanRows(s.rows); return rows.length ? { rows, world: cleanWorld(s.world), at: Number.isFinite(s.at) ? s.at : 0 } : { error: 'The story in that file is empty or damaged.' };
}
