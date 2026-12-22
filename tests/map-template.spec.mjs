// v5.3d: spell template geometry and ops. Pure model, no browser.
import { test, expect } from '@playwright/test';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { cellsOf, targets, inside, snap45, clean } from '../src/map/template.js';
import { makeMap, encode } from '../src/map/grid.js';

const set = c => new Set(c.map(([x, y]) => x + ',' + y));

test('@quick sphere: radius 20 ft (4 cells) on an intersection covers the cells whose centres are within 4', () => {
  const c = set(cellsOf({ shape: 'sphere', x: 10, y: 10, dir: 0, size: 20 }, 30, 30));
  expect(c.has('10,10')).toBe(true); expect(c.has('13,10')).toBe(true); expect(c.has('14,10')).toBe(false);   // centre 13.5 is 3.5 away; 14.5 is 4.5 away
  expect(c.has('13,13')).toBe(false);   // 3.5,3.5 is 4.95 away
  expect(c.size).toBe(52);   // the cell centres within 4 of an intersection
});
test('@quick cube: 15 ft side, origin mid-face, east and rotated', () => {
  const e = set(cellsOf({ shape: 'cube', x: 5, y: 5, dir: 0, size: 15 }, 30, 30));
  expect(e.size).toBe(9);   // 3 x 3 cells
  for (let x = 5; x < 8; x++) for (let y = 4; y < 7; y++) expect(e.has(x + ',' + y), `${x},${y}`).toBe(true);
  const s = set(cellsOf({ shape: 'cube', x: 5, y: 5, dir: 90, size: 15 }, 30, 30));   // pointing south
  expect(s.size).toBe(9); expect(s.has('3,5')).toBe(true); expect(s.has('5,7')).toBe(true); expect(s.has('6,5')).toBe(false); expect(s.has('3,8')).toBe(false);   // half-open across: x 3..5 when pointing south
});
test('@quick line: 30 ft by 5 ft east covers one row of 6 cells; width 10 covers two rows', () => {
  const one = set(cellsOf({ shape: 'line', x: 2, y: 3, dir: 0, size: 30 }, 20, 20));
  expect(one.size).toBe(6); for (let x = 2; x < 8; x++) expect(one.has(x + ',3')).toBe(true);
  expect(cellsOf({ shape: 'line', x: 2, y: 3, dir: 0, size: 30, w: 10 }, 20, 20).length).toBe(12);
});
test('@quick cone: 15 ft east widens with distance; 4 cells long covers a triangle', () => {
  const c = set(cellsOf({ shape: 'cone', x: 5, y: 5, dir: 0, size: 15 }, 30, 30));
  expect(c.has('5,4')).toBe(false); expect(c.has('5,5')).toBe(false);   // centre 0.5 along: half-width 0.25, lateral 0.5 -> outside
  expect(c.has('7,4')).toBe(true); expect(c.has('7,5')).toBe(true); expect(c.has('7,3')).toBe(false);
  expect(c.has('8,4')).toBe(false);   // beyond 15 ft (centre at 3.5 > 3)
});
test('@quick direction is clockwise degrees from east and snaps to 45', () => {
  expect(inside({ shape: 'line', x: 5, y: 5, dir: 90, size: 20 }, 5, 7)).toBe(true);   // south
  expect(inside({ shape: 'line', x: 5, y: 5, dir: 90, size: 20 }, 7, 5)).toBe(false);
  expect(snap45(22)).toBe(0); expect(snap45(23)).toBe(45); expect(snap45(-10)).toBe(0); expect(snap45(350)).toBe(0); expect(snap45(200)).toBe(180);
});
test('@quick targets: any footprint cell in the area hits; a large token is hit by an edge cell', () => {
  const t = { shape: 'sphere', x: 5, y: 5, dir: 0, size: 15 };
  expect(targets(t, { 'm:Orc': { x: 5, y: 5, sz: 1 }, 'm:Far': { x: 20, y: 20, sz: 1 }, 'm:Ogre': { x: 6, y: 6, sz: 2 }, 'm:Edge': { x: 7, y: 5, sz: 2 } })).toEqual(['m:Edge', 'm:Ogre', 'm:Orc']);
});
test('@quick clean rejects bad shapes, sizes and origins', () => {
  expect(clean({ shape: 'cone', x: 3, y: 3, size: 15, dir: -90 }, 10, 10)).toEqual({ shape: 'cone', x: 3, y: 3, dir: 270, size: 15 });
  for (const bad of [{ shape: 'blob', x: 1, y: 1, size: 15 }, { shape: 'cone', x: 1, y: 1, size: 17 }, { shape: 'cone', x: 1, y: 1, size: 500 }, { shape: 'cone', x: 99, y: 1, size: 15 }, { shape: 'cone', x: 1.5, y: 1, size: 15 }, null, 'x'])
    expect(clean(bad, 10, 10)).toBeNull();
});

let L = 0; const ops = [], seqs = {};
const op = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
const G = () => reduce(ops, game).game;
const fresh = () => { ops.length = 0; L = 0; for (const k in seqs) delete seqs[k]; op('dm', 'create', { title: 'T', name: 'DM' }); op('p1', 'join', { name: 'Thorn' }); op('p2', 'join', { name: 'Wren' });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('p2', 'g/card', { card: { cid: 'c2', name: 'Wren' } }); op('dm', 'g/map', { enc: encode(makeMap(12, 12)) });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 5 }); op('dm', 'g/place', { key: 'c:c2', x: 8, y: 9 }); op('dm', 'g/place', { key: 'm:Orc', x: 4, y: 5 }); op('dm', 'g/place', { key: 'm:Imp', x: 9, y: 5 }); };

test('@quick g/tpl: the reducer computes the hits from public positions; a player places only for their own token; caps hold', () => {
  fresh();
  op('p1', 'g/tpl', { by: 'c:c1', shape: 'cone', x: 3, y: 5, dir: 0, size: 30, spell: 'Burning Hands', save: 'dex', dc: 13, hits: ['m:Imp', 'c:c2'] });   // a client-supplied hit list is ignored
  const t = G().tpl[0];
  expect(t.hits).toEqual(['m:Orc']); expect(t.spell).toBe('Burning Hands'); expect(t.dc).toBe(13); expect(t.id).toMatch(/^p1:/);
  op('p2', 'g/tpl', { by: 'c:c1', shape: 'sphere', x: 5, y: 5, size: 20 }); expect(G().tpl.length).toBe(1);   // not their token
  op('x', 'g/tpl', { by: 'c:c1', shape: 'sphere', x: 5, y: 5, size: 20 }); expect(G().tpl.length).toBe(1);
  op('dm', 'g/tpl', { shape: 'sphere', x: 9, y: 5, size: 10, save: 'wis', dc: 99 }); expect(G().tpl[1].hits).toEqual(['m:Imp']); expect(G().tpl[1].dc).toBeNull();
  for (let i = 0; i < 12; i++) op('dm', 'g/tpl', { shape: 'cube', x: 1, y: 1, size: 5 });
  expect(G().tpl.length).toBe(10);
});
test('@quick g/tplsave and g/tplclose: owner or DM only, only listed targets, pass/fail only', () => {
  fresh(); op('p1', 'g/tpl', { by: 'c:c1', shape: 'sphere', x: 4, y: 5, size: 10, save: 'dex', dc: 12 });
  const id = G().tpl[0].id; expect(G().tpl[0].hits).toContain('m:Orc'); expect(G().tpl[0].hits).toContain('c:c1');
  op('p2', 'g/tplsave', { id, key: 'c:c1', ok: true }); expect(G().tpl[0].saves).toEqual({});   // not theirs
  op('p1', 'g/tplsave', { id, key: 'c:c1', ok: false }); op('dm', 'g/tplsave', { id, key: 'm:Orc', ok: true }); op('dm', 'g/tplsave', { id, key: 'm:Imp', ok: true }); op('dm', 'g/tplsave', { id, key: 'm:Orc', ok: 'yes', total: 17 });
  expect(G().tpl[0].saves).toEqual({ 'c:c1': false, 'm:Orc': true });
  op('p2', 'g/tplclose', { id }); expect(G().tpl.length).toBe(1);
  op('p1', 'g/tplclose', { id }); expect(G().tpl.length).toBe(0);
});

test('@quick the saves of an area are told once, when the last one is in', () => {
  const ctx = { host: 'dm', isActive: () => true }; let n = 0; const red = (g, k, d) => game.reduce(g, { k, d, a: 'dm', s: ++n }, ctx);
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)) }); g = red(g, 'g/place', { key: 'm:Orc', x: 4, y: 4 }); g = red(g, 'g/place', { key: 'm:Imp', x: 5, y: 4 });
  g = red(g, 'g/tpl', { shape: 'sphere', x: 5, y: 5, dir: 0, size: 10, spell: 'Fireball', save: 'dex', dc: 13 }); const id = g.tpl[0].id, was = g.elog.length;
  g = red(g, 'g/tplsave', { id, key: 'm:Orc', ok: true }); expect(g.elog.length).toBe(was); g = red(g, 'g/tplsave', { id, key: 'm:Imp', ok: false }); expect(g.elog.at(-1)).toBe('Fireball: Orc saved; Imp failed.');
  expect(red(g, 'g/tplsave', { id, key: 'm:Imp', ok: true }).elog.length).toBe(g.elog.length);
});
