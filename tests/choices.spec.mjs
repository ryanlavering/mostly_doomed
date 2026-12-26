// Owner, 2026-12-24: "How do I find and make this choice?" ("1 choice to make" on a member's card)
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, openSheet, closeSheet } from './helpers/table.mjs';
import { settle } from '../src/rulesets/5e/settle.js';
import { choicesDue } from '../src/rules.js';
import { quickCharacter } from '../src/creator.js';
import { newCharacter } from '../src/characters.js';

test('@quick a bot settles every choice of every class, with what suits it', () => {
  for (const cls of ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard']) for (const level of [1, 2, 3, 6, 10]) {
    const c = { ...newCharacter('x'), ...quickCharacter(Math.random, { class: cls, level }).patch }, s = settle(c), after = { ...c, ...(s ? s.patch : {}) }; expect(!!s, cls + level).toBe(choicesDue(c).length > 0);
    const left = choicesDue(after).filter(x => x.id !== 'expertise' || Object.values(after.proficient.skills).includes(1)); expect(left, cls + level).toEqual([]); if (left.length === choicesDue(after).length) expect(settle(after)).toBe(null);
  }
  const f = (type, cls = 'Fighter') => settle({ ...newCharacter('x'), class: cls, level: 2, items: [{ id: 'a', name: 'A', type, equipped: true }] }).words; expect(f('ranged')).toContain('Archery'); expect(f('twohand')).toContain('Great Weapon'); expect(f('melee')).toContain('Dueling'); expect(f('armor')).toContain('Defense');
  const r = settle({ ...newCharacter('x'), class: 'Rogue', level: 2, proficient: { skills: { insight: 1, perception: 1, stealth: 1, athletics: 2 }, saves: [] } }); expect(r.words).toBe('Expertise in stealth'); expect(r.patch.proficient.skills).toEqual({ insight: 1, perception: 1, stealth: 2, athletics: 2 });
  expect(settle({ system: 'toy', class: 'Rogue', level: 2 })).toBe(null);
});

async function table(app, page, mode, w = 390) {
  await page.setViewportSize({ width: w, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption(mode); await closeSheet(page);
  return page.evaluate(() => { const pd = window.__pd, id = Object.values(window.__pdTable.view().game.cards)[0].card.cid; pd.charOps.edit(id, { class: 'Rogue', level: 3, subclass: undefined, traits: [], proficient: { skills: { stealth: 1, perception: 1, insight: 1 }, saves: [] } }); pd.save(); return id; });
}
for (const w of [390, 320]) test(`the yellow tag on a member's card goes to the choices, and one tap makes each (${w} px)`, async ({ app, page }) => {
  const id = await table(app, page, 'big', w), cell = page.locator(`#tabledrawer [data-partyrow] button[data-key="c:${id}"], #tabledrawer [data-partyrow] button`).first(), tag = page.locator('#tabledrawer button.chc-act');
  await expect(async () => { if (!await tag.count()) await cell.click(); await expect(tag).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 15000 }); await expect(tag).toHaveText('2 choices to make'); expect((await tag.boundingBox()).height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: `test-results/shots/choice-card-${w}.png` });
  await tag.click(); const due = page.locator('#chdue'); await expect(due).toBeInViewport({ ratio: 0.9 }); await page.waitForTimeout(300); await page.screenshot({ path: `test-results/shots/choice-sheet-${w}.png` });
  expect(await due.evaluate(d => Math.min(...[...d.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await due.locator('[data-pick="subclass"] button').first().click(); await due.locator('[data-skill="stealth"]').click(); await due.locator('[data-skill="insight"]').click(); await expect(due).toHaveCount(0);
  expect(await page.evaluate(id => { const c = window.__pd.charOps.find(id); return [c.subclass, c.proficient.skills]; }, id)).toEqual(['Thief', { stealth: 2, perception: 1, insight: 2 }]);
});
test('Full auto: a bot makes its own choices between fights, and the log says so; in Big moments they are left to you', async ({ app, page }) => {
  const id = await table(app, page, 'big');
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; loadMapRecord(t, { enc: encode({ w: 12, h: 6, cells: Array(72).fill('o') }), unrevealed: [], secret: [], name: 'Hall' }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + Object.values(t.view().game.cards)[0].card.cid, x: 3, y: 3 }); const k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: 'm:Rat 1', x: 9, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: k, total: 9 }, { key: 'm:Rat 1', total: 3 }] }); t.submit('g/down', { key: 'm:Rat 1' }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'free'); const sub = () => page.evaluate(id => window.__pd.charOps.find(id).subclass || '', id); await page.waitForTimeout(2500); expect(await sub()).toBe('');
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption('auto'); await closeSheet(page); await expect.poll(sub, { timeout: 8000 }).toBe('Thief');
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.events))).toContain('chooses Thief, Expertise in stealth and perception');
});
