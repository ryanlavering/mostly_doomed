// Run 6 (PD-348): the Doors card offers nothing to a fallen character, and no Close for a doorway someone stands in.
import { test, expect } from '@playwright/test';
import { renderDoors } from '../src/table/encpane.js';

const $ = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat(9).filter(x => x != null) });
const text = n => typeof n === 'string' ? n : n.kids.map(text).join(' ');
const find = (n, f, out = []) => { if (typeof n === 'string') return out; if (f(n)) out.push(n); n.kids.forEach(k => find(k, f, out)); return out; };
const btns = n => find(n, x => x.tag === 'button');
// 5x3 room, an open door at 2,1 and a closed one at 4,1
const map = { w: 5, h: 3, cells: ['w', 'w', 'w', 'w', 'w', 'o', 'o', 'O', 'o', 'D', 'w', 'w', 'w', 'w', 'w'] };
const base = pos => ({ map, pos, cards: { p1: { card: { cid: 'a', name: 'Rook' } }, p2: { card: { cid: 'b', name: 'Vex' } } }, dreq: [], dlog: [], enc: null, dying: {} });
const draw = g => renderDoors({ table: { submit() {} }, g, me: 'p1', isDM: true, $ });

test('a fallen character gets no door rows and no search button', () => {
  const g = base({ 'c:a': { x: 3, y: 1, sz: 1 }, 'c:b': { x: 1, y: 1, sz: 1 } });
  expect(text(draw(g))).toContain('Rook: closed door at 4,1');
  const down = { ...g, dying: { 'c:a': { s: 0, f: 0, st: 'dying' } } };
  const card = draw(down);
  expect(text(card)).not.toContain('Rook');
  expect(btns(card).some(b => /Rook/.test(text(b)))).toBe(false);
  expect(draw({ ...down, dying: { 'c:a': { st: 'dead' }, 'c:b': { st: 'stable' } } })).toBeNull();   // nobody left to ask
});

test('an open door someone stands in cannot be closed from the card', () => {
  const g = base({ 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 2, y: 1, sz: 1 } });   // Vex is in the doorway at 2,1
  const row = find(draw(g), n => n.attrs.class === 'prow' && /Rook: open door/.test(text(n)))[0], b = btns(row)[0];
  expect(text(b)).toMatch(/occupied/); expect(b.attrs.disabled).toBe('');
  const g2 = base({ 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 0, y: 0, sz: 1 } });
  const b2 = btns(find(draw(g2), n => n.attrs.class === 'prow' && /Rook: open door/.test(text(n)))[0])[0];
  expect(text(b2)).toBe('Close'); expect(b2.attrs.disabled).toBeNull();
});
