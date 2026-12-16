import { test, expect } from '@playwright/test';
import { COND_COLORS, PALETTE, haloConds, colorMap, arcs } from '../src/map/halo.js';
import { CONDITIONS } from '../src/dmkit.js';

test('@quick every standard condition has its own fixed colour', () => {
  const cols = CONDITIONS.map(c => COND_COLORS[c.toLowerCase()]);
  expect(cols.every(Boolean)).toBe(true); expect(new Set(cols).size).toBe(CONDITIONS.length);
});
test('@quick haloConds drops band markers, blanks and repeats, caps at 6', () => {
  expect(haloConds(['Poisoned', ' poisoned ', '≈bloodied', '', 'Prone'])).toEqual(['Poisoned', 'Prone']);
  expect(haloConds(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toHaveLength(6); expect(haloConds(null)).toEqual([]);
});
test('@quick unknown labels take palette colours in order of first appearance, case-insensitively; known ones keep theirs', () => {
  const m = colorMap(['Poisoned', 'Marked', 'poisoned', 'On fire', 'MARKED']);
  expect(m.get('poisoned')).toBe(COND_COLORS.poisoned); expect(m.get('marked')).toBe(PALETTE[0]); expect(m.get('on fire')).toBe(PALETTE[1]);
  expect(colorMap(Array.from({ length: 10 }, (_, i) => 'x' + i)).get('x8')).toBe(PALETTE[0]);   // the palette wraps
});
test('@quick arcs: one full ring, or k arcs that do not overlap', () => {
  expect(arcs(0)).toEqual([]); expect(arcs(1)).toHaveLength(1);
  const a = arcs(3); expect(a).toHaveLength(3); for (let i = 1; i < 3; i++) expect(a[i].from).toBeGreaterThan(a[i - 1].to);
});
