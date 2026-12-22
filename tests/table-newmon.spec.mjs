// PD-348.33: the DM can put a monster from the packs straight on the map; it gets its tracker row, a free name and its size when it is placed, and joins a running fight.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';
import { byDanger, nextName, namesInUse, rowOf } from '../src/map/newmon.js';

test('@quick the list goes from weak to strong, and a name in use is never given again', () => {
  expect(byDanger([{ name: 'Wolf', cr: '1/4' }, { name: 'Lich', cr: '21' }, { name: 'Rat', cr: 0 }, { name: 'Goblin', cr: '1/4' }, { name: 'Ogre', cr: '2' }, { name: 'Wolf', cr: '1/4' }])).toEqual([['0', ['Rat']], ['1/4', ['Goblin', 'Wolf']], ['2', ['Ogre']], ['21', ['Lich']]]);
  const used = namesInUse({ pos: { 'm:Goblin 1': {}, 'c:a': {} }, enc: { down: { 'm:Goblin 4': true }, order: ['c:a', 'm:Goblin 3'] } }, [{ name: 'Goblin 2' }], { 'm:Goblin 5': {} });
  expect(nextName('Goblin', used)).toBe('Goblin 6'); expect(nextName('Orc', used)).toBe('Orc 1'); expect(byDanger(null)).toEqual([]);
  expect(rowOf({ name: 'Orc', ac: 13, hp: 15 }, 'Orc 1')).toEqual({ name: 'Orc 1', total: 0, kind: 'npc', ac: 13, hp: { cur: 15, max: 15 } });
});

test('on a phone: a dropped pick leaves nothing; a hidden one stays private; a visible one gets its size and joins the fight', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await page.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  const cv = page.locator('#tabledrawer canvas'), cell = async (x, y) => cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 })), place = () => page.getByRole('button', { name: 'Place token' }).click();
  const pick = page.locator('#tabledrawer select[aria-label="New monster"]'), rows = () => page.evaluate(() => ((window.__pd.bag.init || {}).rows || []).filter(r => r.kind !== 'pc').map(r => r.name));
  await place(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(1, 1);
  await place(); await pick.selectOption('Goblin'); await expect(pick).toHaveValue('Goblin'); await expect(page.locator('#tabledrawer')).toContainText('Goblin 1: tap its cell.'); await page.screenshot({ path: 'test-results/shots/pd348-33-pick.png' });
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Move', exact: true }).click(); expect(await rows()).toEqual([]);
  await place(); await pick.selectOption('Goblin'); await page.getByLabel('Place hidden').check(); await cell(5, 1); await expect.poll(rows).toEqual(['Goblin 1']);
  await place(); await pick.selectOption('Ogre'); await cell(5, 4); await until(b, () => !!window.__pdTable.view().game.pos['m:Ogre 1']); expect(await b.evaluate(() => window.__pdTable.view().game.pos['m:Ogre 1'].sz)).toBe(2);
  expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('Goblin');
  await page.evaluate(() => { localStorage.setItem('pd.table.automon', '0'); window.__pdTable.submit('g/enc', {}); }); await until(page, () => (window.__pdTable.view().game.enc || {}).phase);
  await place(); await pick.selectOption('Goblin'); await cell(3, 5); await until(b, () => !!window.__pdTable.view().game.pos['m:Goblin 2']); expect(await rows()).toEqual(['Goblin 1', 'Ogre 1', 'Goblin 2']);
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.enc.order || []).filter(k => k[0] === 'm').sort()), { timeout: 20000 }).toEqual(['m:Goblin 2', 'm:Ogre 1']);
});
