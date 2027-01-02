// MD-292 (owner, 2027-01-01): the party's tiles show the spell slots that are left.
import { test, expect } from './helpers/app.mjs';
import { justMe, until } from './helpers/table.mjs';
import { cleanCard, publicCard } from '../src/table/project.js';

test('@quick the public card carries the slots checked, and none for whoever has none', () => {
  expect(publicCard({ id: 'a', name: 'A' }, { slots: [[1, 3, 4], [2, 0, 3]] }).slots).toEqual([[1, 3, 4], [2, 0, 3]]); expect('slots' in publicCard({ id: 'a', name: 'A' }, { slots: [] })).toBe(false);
  expect(cleanCard({ cid: 'a', name: 'A', slots: [[1, 9, 4], [1, 1, 1], 'x', [12, 1, 1], [3, -2, 2], [5, 1, 99]] }).slots).toEqual([[1, 0, 4], [3, 0, 2]]); expect('slots' in cleanCard({ cid: 'a', name: 'A', slots: 'all' })).toBe(false);
});
test('a tile shows the slots left per level, follows the sheet, fits at every width and is no taller', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page);
  const ids = await page.evaluate(async () => { const P = await import('/src/table/party.js'), t = window.__pdTable, pd = window.__pd, ids = [];
    for (const cls of ['Cleric', 'Fighter', 'Wizard', 'Warlock']) { const id = await pd.randomCharacter({ class: cls, level: 16 }); ids.push(id); P.seatCharacter(t, pd.bag.characters.find(c => c.id === id), true); } pd.save(); return ids; });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  const tile = i => page.locator(`#tabledrawer [data-partyrow] [data-mem="c:${ids[i]}"]`), lit = i => tile(i).locator('.mslots > span').evaluateAll(l => l.map(s => `${s.dataset.lv}:${s.querySelectorAll('i.on').length}/${s.children.length}`).join(' '));
  await expect.poll(() => lit(0)).toBe('1:4/4 2:3/3 3:3/3 4:3/3 5:2/2 6:1/1 7:1/1 8:1/1'); expect(await lit(1)).toBe(''); expect(await lit(3)).toMatch(/^5:3\/3/);
  const r = await page.evaluate(ids => { const pd = window.__pd, out = [[0, 1, 3], [0, 3, 3], [0, 8, 1], [2, 1, 1], [2, 4, 2]].map(([i, lv, n]) => pd.charOps.setSlotsUsed(ids[i], lv, n).ok); pd.save(); return out; }, ids); expect(r).toEqual([true, true, true, true, true]);
  await expect.poll(() => lit(0)).toBe('1:1/4 2:3/3 3:0/3 4:3/3 5:2/2 6:1/1 7:1/1 8:0/1'); await expect(tile(0)).toHaveAttribute('aria-label', /, 11 of 18 spell slots/); await expect(tile(1)).not.toHaveAttribute('aria-label', /slots/);
  for (const width of [320, 390, 1200]) { await page.setViewportSize({ width, height: 800 }); await expect.poll(() => tile(0).evaluate(e => e.getBoundingClientRect().height)).toBe(54);
    const bad = await page.locator('#tabledrawer [data-partyrow] .mem').evaluateAll(l => l.flatMap(e => { const r = e.getBoundingClientRect(); return [...e.querySelectorAll('.mnm,.mbar,.mslots,.mslots i,.mst,.mlv')].filter(x => { const q = x.getBoundingClientRect(); return q.bottom > r.bottom + .5 || q.top < r.top - .5 || q.right > r.right + .5; }).map(x => x.className + x.tagName); })); expect(bad).toEqual([]);
    const y = await page.locator('#tabledrawer [data-partyrow] .mem .mst').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().top))); expect(new Set(y).size, 'the lines stay level').toBe(1);
    await page.locator('#tabledrawer [data-partyrow]').screenshot({ path: `test-results/shots/md292-${width}.png` }); }
});
