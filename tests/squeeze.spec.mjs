// MD-87: a big creature squeezes through a space one size too small (SRD 5.1): double cost, clumsy while it lasts.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { edges, saveHow } from '../src/table/stance.js';
import { approach as botWay, plan } from '../src/table/bots.js';
import { walks } from '../src/table/flee.js';
import { approach as creep } from '../src/map/lurk.js';
import { provokes } from '../src/map/oa.js';
import { encode } from '../src/map/grid.js';
import { findPath, findWay, pathCost, landed, stepsFrom } from '../src/map/path.js';
import { rulesetOfTable } from '../src/rulesets/table.js';

/* rows of o (floor), s (wall), D (door) */
const map = (...rows) => ({ w: rows[0].length, h: rows.length, cells: rows.join('').split('') });
const GAP = map('ooosoooo', 'ooosoooo', 'oooooooo', 'ooosoooo', 'ooosoooo'), ctx = { host: 'dm', isActive: () => true }, red = (g, k, d, s = 1) => game.reduce(g, { k, d, a: 'dm', s }, ctx);
const table = (m, over = {}) => red({ ...game.init(), dm: 'dm', ...over }, 'g/map', { enc: encode(m), label: 'T' });

test('@quick MD-87: through a gap of one square at double cost, only where there is no way at full size, and whole again behind it', () => {
  const ogre = { x: 0, y: 1, sz: 2 }, goal = { x: 5, y: 1 }; expect(findPath(GAP, ogre, goal)).toBe(null);
  const r = findWay(GAP, ogre, goal), p = pathCost(GAP, ogre, r.path); expect(p.error).toBeUndefined(); expect(p.ft).toBe(r.ft); expect(r.path.some(c => c.q && c.x === 3 && c.y === 2)).toBe(true); expect(r.path.at(-1).q).toBeFalsy();
  const n = r.path.filter(c => c.q).length; expect(r.ft).toBe(r.path.length * 5 + n * 5); expect(landed(GAP, ogre, r.path.at(-1))).toEqual({ x: 5, y: 1, sz: 2 });
  const open = map('ooosoooo', 'oooooooo', 'oooooooo', 'ooosoooo'); expect(findWay(open, ogre, goal).path.some(c => c.q)).toBe(false);
  expect(findWay(GAP, { x: 0, y: 1, sz: 3 }, goal)).toBe(null); expect(findWay(GAP, { x: 0, y: 1, sz: 1 }, { x: 5, y: 2 }).path.some(c => c.q)).toBe(false);   // one size, never two; nobody of one square squeezes
});
test('@quick MD-87: no way through a wall, around a corner that is shut, or through a foe; a made-up path is refused', () => {
  const slant = map('oosss', 'oosss', 'ssooo', 'ssooo'); expect(findWay(slant, { x: 0, y: 0, sz: 2 }, { x: 3, y: 2 })).toBe(null);
  const shut = map('ooosoo', 'ooosoo', 'ooosoo'); for (const c of stepsFrom(shut, { x: 1, y: 0, sz: 2 }, { x: 1, y: 0 }, [], { squeeze: true })) expect(c.x).toBeLessThan(3);
  expect(findWay(GAP, { x: 0, y: 1, sz: 2 }, { x: 5, y: 1 }, [{ x: 3, y: 2, sz: 1, hostile: true }])).toBe(null);
  const bad = p => pathCost(GAP, { x: 1, y: 1, sz: 2 }, p).error; expect([bad([{ x: 3, y: 2 }]), bad([{ x: 4, y: 2, q: 1 }]), bad([{ x: 3, y: 1, q: 1 }])]).toEqual(['blocked', 'blocked', 'blocked']); expect(pathCost(GAP, { x: 2, y: 2, sz: 1 }, [{ x: 3, y: 2, q: 1 }]).error).toBe('blocked');
  for (const id of ['toy', 'pf9']) expect(pathCost(GAP, { x: 1, y: 1, sz: 2 }, [{ x: 3, y: 2, q: 1 }], [], '555', 0, rulesetOfTable({ rules: id }).distance).error, id).toBe('blocked');
});
test('@quick MD-87: the table keeps its full size, it fights badly while squeezed, and grows back where there is room', () => {
  let g = table(GAP); for (const [key, x, y, sz] of [['m:Ogre', 1, 1, 2], ['c:a', 6, 2, 1]]) g = red(g, 'g/place', { key, x, y, sz });
  g = red(g, 'g/move', { key: 'm:Ogre', from: { x: 1, y: 1 }, path: [{ x: 3, y: 2, q: 1 }] }, 2); expect(g.pos['m:Ogre']).toMatchObject({ x: 3, y: 2, sz: 1, big: 2 }); expect(g.use['m:Ogre'].ft).toBe(10);
  expect(edges(g, 'm:Ogre', 'c:a').dis.join()).toContain('squeezed'); expect(edges(g, 'c:a', 'm:Ogre').adv.join()).toContain('squeezed'); expect([saveHow(g, 'm:Ogre', 'dex').dis, saveHow(g, 'm:Ogre', 'con'), saveHow(g, 'c:a', 'dex')]).toEqual([true, {}, {}]);
  expect(red(g, 'g/place', { key: 'm:Ogre', x: 3, y: 2, sz: 1, big: 2 }, 3).pos['m:Ogre'].big).toBe(2); expect(red(g, 'g/place', { key: 'm:Ogre', x: 3, y: 2, sz: 1, big: 9 }, 3).pos['m:Ogre'].big).toBeUndefined();
  g = red(g, 'g/move', { key: 'm:Ogre', from: { x: 3, y: 2 }, path: [{ x: 4, y: 2, q: 1 }] }, 4); expect(g.pos['m:Ogre']).toMatchObject({ x: 4, y: 2, sz: 2 }); expect(g.pos['m:Ogre'].big).toBeUndefined(); expect(edges(g, 'm:Ogre', 'c:a').dis).toEqual([]);
});
test('@quick MD-87: a monster on its own goes through the gap, step by step within its speed, and every move it plans is one the table takes', () => {
  let g = table(map('ooosssssoooo', 'ooosssssoooo', 'oooooooooooo', 'ooosssssoooo', 'ooosssssoooo')); g = red(red(g, 'g/place', { key: 'm:Ogre', x: 0, y: 1, sz: 2 }), 'g/place', { key: 'c:a', x: 11, y: 2 });
  expect(botWay(g, 'm:Ogre', 'c:a', 5, 40, '555')).not.toBe(null); const me = { key: 'm:Ogre', hp: 50, maxHp: 50, speed: 20, role: 'melee', attacks: [{ key: 'club', reach: 5, range: 5 }] }; let hit = 0, big = 0;
  for (let n = 1; n < 9 && !hit; n++) for (const s of plan({ ...g, use: {} }, me)) { if (s.t === 'attack') hit = n; if (s.t !== 'move') continue; const p = g.pos['m:Ogre'], was = g; g = red({ ...g, use: {} }, 'g/move', { key: 'm:Ogre', from: { x: p.x, y: p.y }, path: s.path }, 10 + n); expect(g.pos).not.toBe(was.pos); if (g.pos['m:Ogre'].big) big++; }
  expect(big).toBeGreaterThan(0); expect(hit).toBeGreaterThan(1); expect(g.pos['m:Ogre']).toMatchObject({ sz: 2 }); expect(g.pos['m:Ogre'].big).toBeUndefined();
});
test('@quick MD-87: one nobody sees squeezes too; leaving a reach counts from where it really is; a squeezed one knows its ways', () => {
  const to = creep(GAP, { x: 1, y: 1, sz: 2 }, [{ x: 7, y: 2, sz: 1 }], 10); expect(to).toMatchObject({ x: 3, y: 2, q: 1, ft: 10 }); expect(landed(GAP, { x: 1, y: 1, sz: 2, auto: true }, to)).toEqual({ x: 3, y: 2, sz: 1, big: 2, auto: true });
  const foe = [{ key: 'c:a', x: 0, y: 2, sz: 1, reach: 5, hostile: true }]; expect(provokes({ x: 1, y: 1, sz: 2 }, [{ x: 2, y: 2, q: 1 }], foe)).toEqual(['c:a']); expect(provokes({ x: 1, y: 1, sz: 2 }, [{ x: 1, y: 2, q: 1 }], foe)).toEqual([]);
  const w = walks(GAP, { x: 3, y: 2, sz: 1, big: 2 }); expect(w.get('5,1')).toBeTruthy(); expect(w.get('3,1')).toBeUndefined();
});
