// PD-440: Random character leaves the panel where it is on a phone. PD-441: the dead are last in Add from my bag, with their controls off.
import { test, expect } from './helpers/app.mjs';
import { openBag, openMore, until, createMap, sheetBody, openSheet } from './helpers/table.mjs';

test('on a phone with a map open, Random character does not move the panel, and the dead go last with nothing to press', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click(); await until(page, () => window.__pdTable.view().ready);
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  await page.setViewportSize({ width: 390, height: 500 }); await openMore(page, 'party'); await openBag(page);
  const drawer = page.locator('#tabledrawer'), rnd = drawer.getByRole('button', { name: 'Random character', exact: true }), rows = drawer.locator('[data-bag]');
  await page.waitForTimeout(700);   // the board's own opening scroll is over
  await rnd.evaluate(b => b.scrollIntoView({ block: 'center' }));
  const top = () => page.locator('#tabledrawer .sbody').evaluate(d => d.scrollTop), before = await top(), n = await rows.count();
  expect(before).toBeGreaterThan(50);
  await rnd.click(); await expect(rows).toHaveCount(n + 1); await expect(drawer.locator('[data-made]')).toContainText('is in your bag');
  await page.waitForTimeout(900);   // long enough for a smooth scroll to show
  expect(Math.abs(await top() - before)).toBeLessThan(20);
  await rnd.click(); await expect(rows).toHaveCount(n + 2);

  // the first dies on the sheet: three failed death saves
  const first = await rows.first().getAttribute('data-bag'), count = drawer.locator('details.addbag > summary .st'), had = +await count.textContent();
  await page.evaluate(nm => { const c = window.__pd.bag.characters.find(x => x.name === nm); c.hp = { ...c.hp, cur: 0 }; c.death = { s: 0, f: 3 }; window.__pdTable.emit('state'); }, first);
  await expect(rows.last()).toHaveAttribute('data-bag', first); await expect(rows.last().locator('.nm')).toContainText('(');
  await expect(rows.last().getByRole('button', { name: `Add ${first} to the party` })).toBeDisabled();
  await expect(rows.first().locator('[data-bag-add]')).toBeEnabled(); await expect(count).toHaveText(String(had - 1));
  await drawer.locator('details.mychars > summary').click(); await expect(drawer.getByLabel(`Offer ${first} to tables`)).toBeDisabled();

  // the next one joins and dies at this table
  const second = await rows.first().getAttribute('data-bag'); await rows.first().locator('[data-bag-add]').click();
  await page.evaluate(nm => { const t = window.__pdTable, k = 'c:' + window.__pd.bag.characters.find(x => x.name === nm).id; t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/down', { key: k, dead: true }); }, second);
  await expect(rows.first()).not.toHaveAttribute('data-bag', second);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/unseat', { id: Object.keys(t.view().game.cards).find(k => k.startsWith('bot:')) }); });
  await expect(drawer.getByRole('button', { name: `Add ${second} to the party` })).toBeDisabled();
  await drawer.getByRole('button', { name: 'Random character', exact: true }).click(); await page.evaluate(() => [...document.querySelectorAll('#tabledrawer [data-bag]')].at(-1).scrollIntoView({ block: 'nearest' })); await page.screenshot({ path: 'test-results/shots/bag-dead.png' });

  for (const r of await rows.all()) expect(await r.locator('.iconed').evaluate(e => { const [i, n] = [...e.children].map(x => x.getBoundingClientRect()); return n.left >= i.right - 1 && i.top < n.top + 30; })).toBe(true);   // PD-443: the name stays beside its icon, however long
  // out of the party, the DM can still name them and bring them back, and then add them again
  await openSheet(page, 'turns'); const dying = drawer.locator('[data-dying-key]'); await expect(dying).toContainText(`${second} is dead.`);
  await dying.getByRole('button').click(); await openSheet(page, 'party');
  await expect(drawer.getByRole('button', { name: `Add ${second} to the party` })).toBeEnabled();
});
