// Roll notation (src/notation.js): the parser, keep, reroll, a floor, signed dice, group rolls and the roll made in code.
// Ported from Pretty Dice's notation, notation-reroll, notation-signed and groupnotation specs: plain dice only, no page.
import { test, expect } from '@playwright/test';
import { createNotation, applyReroll, keepSum } from '../src/notation.js';
import { range, mulberry32 } from '../src/rand.js';

/* as src/game/host-lite.js sets it up */
const SIDES = Object.fromEntries(range(2, 120).filter(n => n !== 100).map(n => [n, 'd' + n])), no = { error: 'Only plain dice here' };
const { parseNotation, fmtNotation, quickRoll } = createNotation({ SIDES, MAXDICE: 24, SIDE_LIST: () => 'any N from 2 to 120', nearSides: () => '', supported: () => range(2, 120), defaultVariant: () => null, resolveVariant: () => no, registerRound: () => {}, mappedTag: () => '',
  findDesign: () => null, strict: () => false, MAGIC_8_BODY: '', isMagic8: () => false, fmtFaces: () => '', parseFaceBlock: () => no, listError: () => null, dealError: () => null, dealTerms: terms => terms.map(() => null), faceName: () => '' });
const f = s => { const p = parseNotation(s); return p.error ? 'ERR ' + p.error : fmtNotation(p.terms, p.mod, p.group); };

test('@quick parses kh/kl/dh/dl and adv/dis, with or without a count, and round-trips them', () => {
  expect(['4d6kh3+2', '2d20kl', '4d6dl1', '5d8dh2', 'd20adv+5', 'd20dis', '3d6kh3', 'd20+5 adv', '2d20kh', '2d20kh+3', '4d6dl', '4d6dh', '2D20 KH + 3'].map(f))
    .toEqual(['4d6kh3+2', '2d20kl1', '4d6kh3', '5d8kl3', '2d20kh1+5', '2d20kl1', '3d6', '2d20kh1+5', '2d20kh1', '2d20kh1+3', '4d6kh3', '4d6kl3', '2d20kh1+3']);
  for (const bad of ['2d20adv', '3d6kh4', '3d6dl3', '2d20k', '4d6d', '2d20kh0']) expect(f(bad), bad).toMatch(/^ERR/);
  expect([keepSum([3, 6, 2, 5], { mode: 'h', n: 2 }).sum, keepSum([3, 6, 2, 5], { mode: 'l', n: 1 }).sum]).toEqual([11, 2]);
});

test('@quick rerolls: forms, errors, order and the cap', () => {
  expect(['d20r1+5', '4d6r<=2', '2d6r<3', 'd20r>18', 'd20r>=19', '2d20kh1r1', 'd20advr1+5', '4D6 R1 KH3', '4d6kh3r<=2+2', '4x d20r1+2', 'd20r1+d6r<3', '24d6r1'].map(f))
    .toEqual(['1d20r1+5', '4d6r<=2', '2d6r<3', '1d20r>18', '1d20r>=19', '2d20r1kh1', '2d20r1kh1+5', '4d6r1kh3', '4d6r<=2kh3+2', '4x 1d20r1+2', '1d20r1+1d6r<3', '24d6r1']);
  for (const bad of ['4d6r', '4d6r<', 'd6r<7', 'd6r<=6', 'd6r>0', 'd6r7', 'd%r1', '25d6r1', '5x 5d6r1']) expect(f(bad), bad).toMatch(/^ERR/);
  expect(f('d6r<7')).toMatch(/would reroll every face/); expect(f('25d6r1')).toMatch(/Too many dice/);
  const t = { count: 2, sides: 20, reroll: { op: '=', v: 1 }, keep: { mode: 'h', n: 1 } };
  const a = applyReroll([1, 7], t, () => 14), b = applyReroll([1, 7], t, () => 1);   // once only: rerolled to 1 again, it stays 1
  expect([a.vals, a.orig[0], keepSum(a.vals, t.keep).sum, b.vals]).toEqual([[14, 7], 1, 14, [1, 7]]);
});

test('@quick signed dice, a floor per die and group rolls', () => {
  expect(['d20+5-1d4', '1d20+5 - 2d4', '2d6m2', '2d6m2kh1', '-d4', '1d8+2d6m3+4', '4x d20+2', '3X2d6kh1-1', '12x 2d6', '4d6'].map(f))
    .toEqual(['1d20-1d4+5', '1d20-2d4+5', '2d6m2', '2d6m2kh1', '-1d4', '1d8+2d6m3+4', '4x 1d20+2', '3x 2d6kh1-1', '12x 2d6', '4d6']);
  expect(f('2d6m1')).toMatch(/m needs 2/); expect(f('1x d20')).toMatch(/^ERR/); expect(f('13x 2d6')).toMatch(/Too many dice/);
});

test('@quick a roll made in code totals what it shows, and the same seed rolls the same', () => {
  const roll = (s, seed) => { const p = parseNotation(s); return quickRoll({ terms: p.terms, mod: p.mod, group: p.group }, mulberry32(seed)); };
  for (let seed = 1; seed < 20; seed++) {
    const a = roll('1d20-1d4+2d6m3+1', seed), m = a.detail.match(/^1d20: (\d+)\s+·\s+−1d4: (\d+)\s+·\s+2d6m3: ([^·]*?) = (\d+)/); expect(m, a.detail).toBeTruthy();
    expect(Math.min(...m[3].split('+').map(x => +x.trim().replace(/^.*→/, '')))).toBeGreaterThanOrEqual(3);
    expect(a.total).toBe(+m[1] - +m[2] + +m[4] + 1); expect(roll('1d20-1d4+2d6m3+1', seed)).toEqual(a);
    const k = roll('2d20kh1+2', seed), d = k.detail.match(/2d20kh1: (\(?\d+\)?)\+(\(?\d+\)?) = (\d+)/); expect(+d[3]).toBe(Math.max(...[d[1], d[2]].map(x => +x.replace(/[()]/g, '')))); expect(k.total).toBe(+d[3] + 2);
    const g = roll('3x d20+4', seed); expect(g.items).toHaveLength(3); g.items.forEach(i => { const x = i.text.match(/^#\d+: (\d+) \+ 4 = (\d+)$/); expect(x, i.text).toBeTruthy(); expect(+x[2]).toBe(+x[1] + 4); });
  }
});
