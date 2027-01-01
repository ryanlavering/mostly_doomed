/* PD-371: monsters that do something when they die. Pure (no DOM). The pack carries no trait text, so the effects are listed here, from the SRD 5.1 stat blocks.
   {name, r (feet from the creature), save, dc, dmg, type, half (half damage on a success)} or {cond, mark} instead of damage: the words, and the condition the table keeps. */
import { kindName } from './kinds.js';   // MD-285
import { rulesetOfTable } from '../rulesets/table.js';
import { BOONS } from './boonlist.js';
export const DEATHS = {
  'Magmin': {name: 'Death Burst', r: 10, save: 'dex', dc: 11, dmg: '2d6', type: 'fire', half: true},
  'Dust Mephit': {name: 'Death Burst', r: 5, save: 'con', dc: 10, cond: 'blinded for 1 minute (a new save at the end of each of its turns)', mark: 'blinded'},
  'Ice Mephit': {name: 'Death Burst', r: 5, save: 'dex', dc: 10, dmg: '1d8', type: 'slashing', half: true},
  'Magma Mephit': {name: 'Death Burst', r: 5, save: 'dex', dc: 11, dmg: '2d6', type: 'fire', half: true},
  'Steam Mephit': {name: 'Death Burst', r: 5, save: 'dex', dc: 10, dmg: '1d8', type: 'fire', half: false},
  'Balor': {name: 'Death Throes', r: 30, save: 'dex', dc: 20, dmg: '20d6', type: 'fire', half: true}
};
const baseName = n => String(n).replace(/\s+\d+$/, '');   // pack copies are "Magmin 1", "Magmin 2"
export const deathOf = name => DEATHS[baseName(name)] || null;
export const SAVES = {str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma'};
/** What happens, in a sentence. */
export const sentence = e => `Each creature within ${e.r} ft makes a DC ${e.dc} ${SAVES[e.save]} save: ${e.cond ? `${e.cond} on a failure` : `${e.dmg} ${e.type} damage on a failure, ${e.half ? 'half' : 'none'} on a success`}.`;

/** The area as a spell template (src/map/template.js): the square of every cell within `r` feet of the token, distance counted as everywhere on the grid. A cube is anchored on the middle of one side, so next to the left edge of the map it is laid from the right. */
export function areaFor(p, e) {
  const sz = p.sz || 1, size = sz * 5 + 2 * e.r, left = p.x - e.r / 5;
  return left >= 0 ? {shape: 'cube', x: left, y: p.y + Math.floor(sz / 2), dir: 0, size} : {shape: 'cube', x: p.x + sz + e.r / 5, y: p.y + Math.ceil(sz / 2), dir: 180, size};
}
/** Watch the tracker for deaths. `seen` (name -> 'up' | 'dead') is kept by the caller. Returns the rows that dropped to 0 HP since the last look and have a death effect; one that was already dead when first seen (a reload) is not announced again, and one healed or restored may die again. */
export function newDeaths(rows, seen) {
  const out = [], names = new Set();
  for (const r of rows || []) {
    if (!r || !r.hp || !deathOf(r.name)) continue;
    names.add(r.name); const dead = r.hp.cur <= 0, was = seen[r.name];
    if (dead && was === 'up') out.push(r.name);
    seen[r.name] = dead ? 'dead' : 'up';
  }
  for (const n of Object.keys(seen)) if (!names.has(n)) delete seen[n];
  return out;
}
/** MD-191: does this creature slip out of the way of such things (Evasion)? */
export const evasive = (g, k) => { if (!g || !k || (k[0] !== 'm' && k[0] !== 'c')) return false; const c = k[0] === 'c' && (Object.values(g.cards || {}).find(x => x.card && x.card.cid === k.slice(2)) || {}).card; return !!rulesetOfTable(g).check.evades(k[0] === 'm' ? { name: kindName(g, k) } : { cls: (c || {}).cls, level: (c || {}).level }); };
/** What one target (`key`) takes from the rolled damage. */
export const takes = (e, n, saved, g = null, deg = undefined, key = '') => rulesetOfTable(g).check.takes(e, n, saved, deg, evasive(g, key));
/** A rolled save (pd.rollSave's answer) as g/tplsave wants it: {ok, n, deg}; `deg` only where the rules know more than passed and failed. */
export function savedAs(g, r, dc, e) {
  if (r.sure) return { ok: true, n: r.total, sure: true };   // MD-162: failed, and shrugged off
  const die = r.die, o = Number.isInteger(dc) && Number.isInteger(r.total) ? rulesetOfTable(g).check.outcome(r.total, dc, r.nat20 === true || die === 20, r.nat1 === true || die === 1) : { pass: r.pass };
  const left = e && Array.isArray(r.ignores) && [e.cond, e.leaves, e.prone && 'prone', ...((BOONS[e.boon] || {}).conds || [])].filter(Boolean);   // MD-148: a monster that a condition does not take to
  return { ok: o.pass, n: r.total, ...(o.deg ? { deg: o.deg } : {}), ...(left && left.some(c => r.ignores.includes(c)) ? { spared: true } : {}) };
}
