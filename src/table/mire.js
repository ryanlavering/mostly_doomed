/* MD-209: the ground some spells leave behind for as long as their caster concentrates (Web, Entangle): every foot in it costs two, and webs catch whoever walks into them or begins a turn in them.
   g.map.mire = [{id, by, boon, shape, x, y, dir, size, dc?, until, met: {key: turn}}]: public, part of the map, so whoever prices a step (src/map/path.js) knows of it. `met`: who has had the save this turn, or needs none.
   Laid with the spell (g/tpl), ended by g/boon {name, area, end}: with the concentration, the fight or its minute. Rules only, no DOM. */
import { inside, clean } from '../map/template.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { areaFor } from './burst.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v), ROUNDS = 10;
/** `catches`: a save for whoever comes in or begins a turn there; and out of it, one is free. */
export const GROUND = { entangle: { word: 'grasping vines' }, web: { word: 'webs', catches: 'dex' } };
export const mires = g => (g.map && g.map.mire) || [];
const withMires = (g, list) => { const { mire: _m, ...map } = g.map; return { ...g, map: list.length ? { ...map, mire: list } : map }; };
const turnNo = g => g.enc.round * 100 + g.enc.turn, stuck = (g, k, a) => !!(((g.boons || {})[k] || {}).spells || {})[a.boon];
/** Does somebody at `p` ({x, y, sz}) stand in it? */
export const inMire = (a, p) => { const n = p.sz || 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (inside(a, p.x + i + .5, p.y + j + .5)) return true; return false; };
/** Spiders and their kind walk webs freely, by the rules in play. */
export const websFree = (g, k) => k[0] === 'm' && rulesetOfTable(g).threat.webs(k.slice(2).replace(/\s+\d+$/, ''));
export const spared = (g, k, boon) => !!(GROUND[boon] || {}).catches && websFree(g, k);

/** The spell `e` (g/tpl) has just been laid. One caster keeps up one. */
export function layMire(g, e) {
  if (!e.boon || e.on || !e.by || !Object.hasOwn(GROUND, e.boon) || !g.enc || g.enc.phase !== 'combat') return g;
  const a = { id: e.id, by: e.by, boon: e.boon, shape: e.shape, x: e.x, y: e.y, dir: e.dir, size: e.size, ...(e.w ? { w: e.w } : {}), ...(e.dc ? { dc: e.dc } : {}), until: g.enc.round + ROUNDS, met: Object.fromEntries(e.hits.map(k => [k, turnNo(g)])) };
  return withMires(g, [...mires(g).filter(x => x.by !== e.by), a].slice(-6));
}
export const endMire = (g, id) => withMires(g, mires(g).filter(a => a.id !== id));
/** `k` needs no save of `boon`'s ground this turn (any more). */
export const metMire = (g, k, boon) => !g.enc || !mires(g).some(a => a.boon === boon && inMire(a, g.pos[k] || { x: -9, y: -9 })) ? g : withMires(g, mires(g).map(a => a.boon === boon && inMire(a, g.pos[k]) ? { ...a, met: { ...a.met, [k]: turnNo(g) } } : a));
/** `k`'s turn begins: held already, it has nothing to save against, not even once it has torn itself free. */
export const turnMire = (g, k) => g.pos[k] ? [...new Set(mires(g).map(a => a.boon))].filter(b => stuck(g, k, { boon: b })).reduce((x, b) => metMire(x, k, b), g) : g;

const catching = (g, k) => !g.enc || g.enc.phase !== 'combat' || !g.pos[k] || websFree(g, k) ? [] : mires(g).filter(a => GROUND[a.boon].catches && a.dc && !stuck(g, k, a) && a.met[k] !== turnNo(g));
/** Who has to save now because of where they stand on their own turn: [{key, area}]. */
export const catchesDue = g => { const k = g.enc && g.enc.order && g.enc.order[g.enc.turn]; if (!k || (g.dying || {})[k] || (g.enc.down || {})[k]) return []; const a = catching(g, k).find(a => inMire(a, g.pos[k])); return a ? [{ key: k, area: a }] : []; };
/** On the DM's device: lay that save on the table. */
export function layCatches(t, g) {
  let any = false; for (const { key, area: a } of catchesDue(g)) if (t.submit('g/tpl', { ...areaFor(g.pos[key], { r: 0 }), by: a.by, spell: 'Web', save: GROUND[a.boon].catches, dc: a.dc, on: key, boon: a.boon, auto: true })) any = true;
  return any;
}
/** Webs stop a walk where it comes into them, until the save is made: the path up to there, or null when it may go on. `ok(path)`: can it end so? */
export function haltAt(g, k, path, ok) {
  if (!Array.isArray(path) || path.length < 2 || path.length > 60 || !path.every(p => isObj(p) && Number.isInteger(p.x) && Number.isInteger(p.y)) || !g.enc || g.enc.order[g.enc.turn] !== k) return null;
  const at = g.pos[k]; for (const a of catching(g, k)) if (!inMire(a, at)) for (let i = 0; i < path.length - 1; i++) if (inMire(a, { ...path[i], sz: at.sz }) && ok(path.slice(0, i + 1))) return path.slice(0, i + 1);
  return null;
}
/** Is the ground worth a caster's concentration when it holds nobody? A person decides that alone; a bot lets go unless it can still catch a foe that stands in it. */
export function keepsMire(g, by, boon) {
  const a = mires(g).find(a => a.by === by && a.boon === boon); if (!a) return false;
  const bot = Object.values(g.cards || {}).some(c => c.bot && c.card && 'c:' + c.card.cid === by);
  return !bot || (!!GROUND[boon].catches && Object.keys(g.pos).some(k => (k[0] === 'm') !== (by[0] === 'm') && !((g.enc || {}).down || {})[k] && !websFree(g, k) && inMire(a, g.pos[k])));
}
/** From a snapshot: only what is well formed. */
export function mirePart(v, m) {
  const list = (Array.isArray(v) ? v : []).slice(0, 6).flatMap(a => { const c = isObj(a) && Object.hasOwn(GROUND, a.boon) && typeof a.id === 'string' && typeof a.by === 'string' && clean(a, m.w, m.h); return c ? [{ id: a.id.slice(0, 80), by: a.by.slice(0, 80), boon: a.boon, ...c, ...(Number.isInteger(a.dc) && a.dc > 0 && a.dc <= 30 ? { dc: a.dc } : {}), until: a.until | 0, met: Object.fromEntries(Object.entries(isObj(a.met) ? a.met : {}).filter(([, n]) => Number.isInteger(n)).slice(0, 60)) }] : []; });
  return list.length ? { mire: list } : {};
}
