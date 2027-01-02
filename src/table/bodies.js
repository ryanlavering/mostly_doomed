/* PD-469: a fallen monster leaves a body; a character on or next to it searches it, once. Pure (no DOM).
   g.bodies = [{id, key, x, y, sz, n, ask?: {id, key}, done?}]: n = the fight it fell in; ask = a search the DM's device has yet to answer. Public, and it never holds what is in it:
   that is rolled on the DM's device when the search is made (tickBodies), from the monster record there, and travels as the find alone. */
import { kindName } from './kinds.js';   // MD-285
import { activeKey, isOut, isMonsterKey } from './turns.js';
import { seen } from '../map/grid.js';
import { coinK, bodyRule } from './allow.js';
import { tell } from './events.js';
import { bodyLoot } from './bodyloot.js';
import { inCoins } from '../map/treasure.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { crNum } from '../map/scene.js';

export const BODIES_MAX = 40;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const nameOf = (g, k) => (((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {}).card) || {}).name || 'Someone';
const baseName = k => k.slice(2).replace(/\s+\d+$/, '');

/** `g` with the body of the monster `key`, which falls where its token stands. None for one the players do not see. */
export function addBody(g, key, id) {
  const p = g.pos[key];
  if (!isMonsterKey(key) || !p || !g.map || !seen(g.map, p)) return g;
  return { ...g, bodies: [...(g.bodies || []), { id, key, x: p.x, y: p.y, sz: p.sz || 1, n: g.combats | 0 }].slice(-BODIES_MAX) };
}
/** Is `key`'s token on the body or next to it? */
export const atBody = (p, b) => !!p && Math.max(b.x - (p.x + (p.sz || 1) - 1), p.x - (b.x + (b.sz || 1) - 1), b.y - (p.y + (p.sz || 1) - 1), p.y - (b.y + (b.sz || 1) - 1)) <= 1;
/** The bodies there are to search: none with the house rule off. One whose monster still stands again (a new token under the old name) is not one. */
export const openBodies = g => bodyRule(g) === 'off' ? [] : (g.bodies || []).filter(b => !b.done && !b.ask);
/** Why `key` cannot search body `b` now: '' when it can, null when the offer makes no sense at all (not next to it, not up). */
export function searchWhy(g, b, key) {
  const e = g.enc;
  if (bodyRule(g) === 'off' || b.done || b.ask || !key || key[0] !== 'c' || !atBody(g.pos[key], b) || (g.dying && g.dying[key]) || isOut(g, key)) return null;
  if (!e || e.phase === 'free') return '';
  if (e.phase !== 'combat' || e.defeat) return null;
  if (activeKey(g) !== key) return 'On your own turn.';
  return bodyRule(g) !== 'free' && (e.acts[key] || {}).action ? 'Your action is used this turn.' : '';
}

export function reduceBodies(g, op, ctx, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, a = op.a;
  switch (op.k) {
    case 'g/search': {   // a character searches a body: in a fight this is the turn's action (2014 rules), unless the house rule says free
      const b = (g.bodies || []).find(x => x.id === d.id), key = typeof d.key === 'string' ? d.key : '';
      if (!b || !(a === h.dm || h.owns(g, a, key)) || searchWhy(g, b, key) !== '') return g;
      const e = g.enc, pay = e && e.phase === 'combat' && bodyRule(g) !== 'free';
      return { ...g, ...(pay ? { enc: { ...e, acts: { ...e.acts, [key]: { ...(e.acts[key] || { action: false, bonus: false }), action: true } } } } : {}), bodies: g.bodies.map(x => x === b ? { ...b, ask: { id: a + ':' + op.s, key } } : x) };
    }
    case 'g/bodies': {   // the party is back in a place it knows: the bodies lie where they lay (journey.js)
      if (a !== h.dm || !g.map || (g.bodies || []).length || !Array.isArray(d.list)) return g;
      const num = (v, n) => Number.isInteger(v) && v >= 0 && v < n, list = d.list.filter(b => isObj(b) && typeof b.id === 'string' && typeof b.key === 'string' && isMonsterKey(b.key) && num(b.x, g.map.w) && num(b.y, g.map.h)).slice(-BODIES_MAX);
      return list.length ? { ...g, bodies: list.map(b => ({ id: b.id.slice(0, 60), key: b.key.slice(0, 60), x: b.x, y: b.y, sz: num(b.sz, 5) && b.sz ? b.sz : 1, n: b.n | 0, ...(b.done === true ? { done: true } : {}) })) } : g;
    }
    case 'g/searched': {   // the DM's device says what was there
      const b = (g.bodies || []).find(x => x.id === d.id);
      if (a !== h.dm || !b || !b.ask || b.ask.id !== d.req) return g;
      const key = b.ask.key, found = (Array.isArray(d.found) ? d.found : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 6).map(x => x.slice(0, 60)), { ask: _a, ...rest } = b;
      const what = found.length ? found.length > 1 ? `${found.slice(0, -1).join(', ')} and ${found.at(-1)}` : found[0] : String(d.line || 'nothing of use.').slice(0, 80);
      const o = { ...g, bodies: g.bodies.map(x => x === b ? { ...rest, done: true } : x), fx: found.length ? [...g.fx, ...found.map((label, i) => ({ id: `${a}:${op.s}:${i}`, key, kind: 'item', n: 1, label }))].slice(-30) : g.fx };   // loot.js puts it on the sheet, once
      return tell(o, null, { k: 'loot', a: key, w: `searches ${b.key.slice(2)}: ${what}` });
    }
    default: return undefined;
  }
}

const sent = new Set(), rolled = new Map();   // what a body held is rolled once: a search taken back and made again finds the same
/** Every tick on the DM's device: roll what an asked-for body holds. `pd` = host() (monsterPool). */
export function tickBodies(t, g, pd, rng = Math.random) {
  for (const b of g.bodies || []) {
    const tag = b.ask && `${(t.meta && t.meta.roomId) || 'x'}|${b.ask.id}|${g.restored ? g.restored.at : ''}|${(g.undone && g.undone.id) || ''}`; if (!tag || sent.has(tag)) continue;
    const pool = (pd && pd.monsterPool && pd.monsterPool()) || [], find = k => pool.find(m => String(m.name).toLowerCase() === kindName(g, k).toLowerCase()), mon = find(b.key);
    const fight = [...(g.bodies || []).filter(x => x.n === b.n).map(x => x.key), ...(b.n === (g.combats | 0) ? Object.keys(g.pos).filter(isMonsterKey) : [])];   // the leader: the highest challenge rating of that fight, 3 or more
    const cr = mon ? crNum(mon.cr) : 0, leader = cr >= 3 && fight.every(k => crNum((find(k) || {}).cr) <= cr);
    const k = `${(t.meta && t.meta.roomId) || 'x'}|${b.id}`, r = rolled.get(k) || bodyLoot(mon || { name: baseName(b.key), type: '', cr: 0 }, rng, { leader });
    rolled.set(k, r);
    if (t.submit('g/searched', { id: b.id, req: b.ask.id, found: r.found.map(w => inCoins(w, rulesetOfTable(g).reward.COIN * coinK(g))), line: r.line })) sent.add(tag);
  }
}
