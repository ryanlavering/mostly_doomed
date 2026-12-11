// Characters spike, stage 6: the Items subtab (add, type icon, uses or durable, two-click Use with undo, library search, notes, equipped, reorder).
import { test, expect } from './helpers/app.mjs';
async function openItems(page, app) {
  await app.open();
  const id = await page.evaluate(() => { const pd = window.__pd; for (const c of [...pd.charOps.list()]) pd.charOps.remove(c.id); pd.bag.itemLibrary = []; const id = pd.charOps.create('Brann'); pd.charOps.edit(id, { class: 'Fighter' }); return id; }); 
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist .ch-card, #charlist [data-id]').first().click();
  await page.click('.ch-subtab[data-sub="items"]'); return id;
}
const addItem = async (page, name, { type, uses, notes } = {}) => {
  await page.click('#chitemadd'); await page.fill('#chiname', name);
  if (type) await page.click(`.ch-type[data-t="${type}"]`);
  if (uses !== undefined) { await page.uncheck('#chidurable'); await page.fill('#chiuses', String(uses)); }
  if (notes) await page.fill('#chinotes', notes);
  await page.click('#chisave');
};

test('add a durable and a limited item; the type icon, count and notes show; saved items reach the bag library', async ({ app, page }) => {
  const id = await openItems(page, app);
  await addItem(page, 'Longsword', { type: 'melee', notes: 'Silvered.\nSecond line' });
  await addItem(page, 'Healing potion', { type: 'potion', uses: 3 });
  await expect(page.locator('.ch-item')).toHaveCount(2);
  await expect(page.locator('.ch-item').nth(0)).toContainText('Durable'); await expect(page.locator('.ch-item').nth(0)).toContainText('Silvered.');
  await expect(page.locator('.ch-item').nth(1)).toContainText('3 uses left'); await expect(page.locator('.ch-item').nth(0).locator('svg')).toHaveCount(1);
  await expect(page.locator('.ch-item .btn.use')).toHaveCount(1);   // durable items show no Use button
  const r = await page.evaluate(i => ({ items: window.__pd.charOps.find(i).items.map(x => [x.name, x.type, x.uses]), lib: window.__pd.bag.itemLibrary.map(x => x.name) }), id);
  expect(r.items).toEqual([['Longsword', 'melee', null], ['Healing potion', 'potion', 3]]); expect(r.lib).toEqual(['Healing potion', 'Longsword']);
});

test('Use is two clicks: nothing changes at the first, Cancel backs out, the second spends one and Undo restores it', async ({ app, page }) => {
  const id = await openItems(page, app);
  await addItem(page, 'Healing potion', { type: 'potion', uses: 2 });
  const use = page.locator('.ch-item .btn.use'), uses = () => page.evaluate(i => window.__pd.charOps.find(i).items[0].uses, id);
  await use.click(); await expect(use).toHaveText('Confirm use'); expect(await uses()).toBe(2);
  await page.locator('.ch-item .btn.cancel').click(); await expect(use).toHaveText('Use'); expect(await uses()).toBe(2);
  await use.click(); await use.click(); await expect(page.locator('.ch-item')).toContainText('1 use left'); expect(await uses()).toBe(1);
  await expect(page.locator('#chundo')).toContainText('Used Healing potion (2 → 1)');
  await page.click('#chundo .btn'); await expect(page.locator('.ch-item')).toContainText('2 uses left'); expect(await uses()).toBe(2);
  const log = await page.evaluate(i => window.__pd.charOps.find(i).log.filter(e => e.type === 'item').map(e => [e.data.kind, !!e.undone]), id);
  expect(log).toEqual([['add', false], ['use', true]]);
  await expect(page.locator('#chundo')).toHaveCount(0);
});

test('at zero uses the item stays, greyed, and can be refilled in its editor', async ({ app, page }) => {
  const id = await openItems(page, app);
  await addItem(page, 'Scroll of light', { type: 'scroll', uses: 1 });
  await page.locator('.ch-item .btn.use').click(); await page.locator('.ch-item .btn.use').click();
  await expect(page.locator('.ch-item.spent')).toHaveCount(1); await expect(page.locator('.ch-item .btn.use')).toBeDisabled();
  await page.click('.ch-item .ied'); await page.fill('#chiuses', '4'); await page.click('#chisave');
  await expect(page.locator('.ch-item.spent')).toHaveCount(0); await expect(page.locator('.ch-item')).toContainText('4 uses left');
});

test('typing a name offers items used anywhere in the bag; picking one copies type, uses and notes', async ({ app, page }) => {
  const id = await openItems(page, app);
  await page.evaluate(() => { const pd = window.__pd, o = pd.charOps.create('Other'); pd.charOps.addItem(o, { name: 'Rope of climbing', type: 'tool', uses: 5, notes: '50 ft' }); });
  await page.click('#chitemadd'); await page.fill('#chiname', 'ROPE');
  await expect(page.locator('#chihits .ch-hit')).toHaveCount(2); await expect(page.locator('#chihits .ch-hit').first()).toContainText('Rope of climbing'); await page.click('#chihits .ch-hit');   // the bag's own entry first, then the built-in starter Rope (50 ft)
  await expect(page.locator('#chiuses')).toHaveValue('5'); await expect(page.locator('#chinotes')).toHaveValue('50 ft'); await expect(page.locator('.ch-type.on')).toHaveAttribute('data-t', 'tool');
  await page.click('#chisave'); await expect(page.locator('.ch-item')).toContainText('Rope of climbing');
});

test('equip, reorder and remove', async ({ app, page }) => {
  const id = await openItems(page, app);
  await addItem(page, 'Shield', { type: 'shield' }); await addItem(page, 'Helm', { type: 'helmet' });
  await page.locator('.ch-item').nth(0).locator('input[type=checkbox]').check();
  await page.locator('.ch-item').nth(1).locator('.ch-mv .btn').first().click();   // move Helm up
  await expect(page.locator('.ch-item').nth(0)).toContainText('Helm');
  expect(await page.evaluate(i => window.__pd.charOps.find(i).items.map(x => [x.name, x.equipped]), id)).toEqual([['Helm', false], ['Shield', true]]);
  await page.locator('.ch-item').nth(0).locator('.ied').click(); await page.click('#chidel');
  await expect(page.locator('.ch-item')).toHaveCount(1);
  await page.click('#chitemadd'); await page.click('#chisave'); await expect(page.locator('#chiform .ch-errs')).toContainText('needs a name');
});

test('a potion whose notes say "Heals 2d4+2 HP" heals on Use, logs it, and Undo restores the HP', async ({ app, page }) => {
  const id = await openItems(page, app);
  const r = await page.evaluate(i => {
    const o = window.__pd.charOps; o.edit(i, { hp: { max: 30, cur: 10 } });
    const it = o.addItem(i, { name: 'Healing potion', type: 'potion', uses: 2, notes: 'Heals 2d4+2 HP.' }).item;
    const u = o.useItem(i, it.id); const after = o.find(i).hp.cur; const line = o.find(i).log.at(-1).text;
    o.undoUse(i, u.entry.id); return { heal: u.heal, after, line, undone: o.find(i).hp.cur, uses: o.find(i).items[0].uses };
  }, id);
  expect(r.heal.total).toBeGreaterThanOrEqual(4); expect(r.heal.total).toBeLessThanOrEqual(10);
  expect(r.after).toBe(10 + r.heal.total); expect(r.line).toMatch(/healed \d+ \(2d4\+2: \d\+\d \+2\) → \d+\/30/); expect(r.undone).toBe(10); expect(r.uses).toBe(2);
});
