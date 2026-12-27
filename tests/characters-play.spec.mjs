// Characters spike, stage 5: HP, XP and level-up on the sheet; the level-up hit die, rolled in code.
import { test, expect } from './helpers/app.mjs';
const HERO = { class: 'Fighter', level: 3, xp: 1000, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 }, stats: { con: { base: 14 } } };
async function openSheet(page, app) {
  await app.open();
  const id = await page.evaluate(h => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); const id = window.__pd.charOps.create('Brann'); window.__pd.charOps.edit(id, h); return id; }, HERO);
  await app.nav.openSheet();
  return id;
}
test('HP: damage and heal from the sheet, clamped, each one a character log line', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.click('#chhppill'); await page.fill('#chamt', '9'); await page.getByRole('button', { name: 'Damage', exact: true }).click();
  await expect(page.locator('#chhppill')).toContainText('19 / 28');
  await page.fill('#chamt', '99'); await page.getByRole('button', { name: 'Heal', exact: true }).click();
  await expect(page.locator('#chamt')).toBeVisible();   // the panel stays open for the next change
  await expect(page.locator('#chhppill')).toContainText('28 / 28');
  const log = await page.evaluate(i => window.__pd.charOps.find(i).log.map(e => e.type + ':' + e.text), id);
  expect(log).toEqual(['hp:Took 9 (19/28)', 'hp:Healed 9 (28/28)']);
});
test('XP adds, shows the level-up threshold, and Level up with the average applies once and is final', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await expect(page.locator('#chxppill')).toContainText(/1000\s*of 2700/);
  await page.click('#chxppill'); await page.fill('#chamt', '1800'); await page.getByRole('button', { name: 'Add XP' }).click();
  await expect(page.locator('#chxppill')).toContainText(/2800\s*Level up/);
  await page.getByRole('button', { name: 'Level up…' }).click();
  await expect(page.locator('#chlvapply')).toBeDisabled();   // nothing chosen yet: the user decides
  await page.click('#chlvavg');
  await expect(page.locator('#chlvres')).toContainText('Average: 6 +2 = +8 HP (28 → 36)');   // d10 average 6, Con 14 gives +2
  await expect(page.locator('#chlvguide')).toContainText('yours will be 36');   // the hint follows the choice (PD-142.14.6)
  await page.click('#chlvapply');
  const c = await page.evaluate(i => window.__pd.charOps.find(i), id);
  expect(c.level).toBe(4); expect(c.hp).toEqual({ max: 36, cur: 36 }); expect(c.log.map(e => e.type)).toEqual(['xp', 'level']);
  expect(c.log[1].text).toContain('ability score increase due');
});
test('Level up with the hit die: it is rolled here, and the number comes back to the level-up screen', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.click('#chxppill'); await page.getByRole('button', { name: 'Level up…' }).click();
  await page.getByRole('button', { name: 'Roll the d10' }).click();
  await expect(page.locator('#chlvres')).toContainText(/Rolled \d+: \d+ \+2 = \+\d+ HP/);
  const rolled = +(await page.locator('#chlvres').textContent()).match(/Rolled (\d+)/)[1];
  expect(await page.evaluate(() => window.__pd.bag.log.at(-1).notation)).toBe('1d10');
  await page.click('#chlvapply');
  const c = await page.evaluate(i => window.__pd.charOps.find(i), id);
  expect(c.level).toBe(4); expect(c.hp.max).toBe(28 + rolled + 2);
});
test('Max HP: the form shows what 5e would give and uses what you type', async ({ app, page }) => {
  await openSheet(page, app);
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('#chhphint')).toContainText('5e would give');
  await page.fill('#chhp', '50'); await page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri', { hasText: 'Save' }).click();
  await expect(page.locator('#chhppill')).toContainText('/ 50');
});

test('an Initiative roll from the sheet puts the character in the tracker, once', async ({ app, page }) => {
  const id = await openSheet(page, app);
  const r = await page.evaluate(i => {
    const pd = window.__pd; pd.rollAttack(i, 'init'); const first = pd.bag.init.rows.map(x => x.name);
    pd.rollAttack(i, 'init');
    return { first, rows: pd.bag.init.rows.map(x => ({ n: x.name, t: x.total })), logged: pd.bag.log.at(-1).total };
  }, id);
  expect(r.first).toEqual(['Brann']); expect(r.rows).toHaveLength(1); expect(r.rows[0].t).toBe(+r.logged);
});

test('level 4 brings the ability score increase picker; applying spends two points and logs them', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.evaluate(i => window.__pd.charOps.edit(i, { stats: { str: { base: 15, bonus: 0 }, con: { base: 14 } } }), id);
  await page.click('#chxppill'); await page.getByRole('button', { name: 'Level up…' }).click();
  await page.click('#chlvavg'); await expect(page.locator('#chasi')).toBeVisible();
  await page.click('#chasi-str-plus'); await page.click('#chasi-str-plus'); await expect(page.locator('#chasi-con-plus')).toBeDisabled();
  await page.click('#chlvapply');
  const c = await page.evaluate(i => window.__pd.charOps.find(i), id);
  expect(c.level).toBe(4); expect(c.stats.str.base).toBe(17); expect(c.log.at(-1).text).toMatch(/STR \+2/);
});

test('XP can be set in Edit', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.getByRole('button', { name: 'Edit' }).click(); await page.fill('#chxp', '2750');
  await page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri').click();
  expect(await page.evaluate(i => window.__pd.charOps.find(i).xp, id)).toBe(2750);
});

test('New offers the two rule sets, 5e first (MD-127)', async ({ app, page }) => {
  await app.open(); await app.nav.openChars();
  await expect(page.locator('#charlist .lnew .btn, #charlist .lnew button').first()).toBeVisible(); expect(await page.locator('#chsystem option').allTextContents()).toEqual(['Dungeons & Dragons 5e', 'Second edition rules']); await expect(page.locator('#chsystem')).toHaveValue('5e');
});

/* the tiny second rule set in characters.js stands in for one to come (docs/design/rule-sets.md) */
const toy = page => page.evaluate(() => import('/src/characters.js').then(m => m.enableDebugSystems()));

test('a second rule set is offered once it exists; a character made with it uses it', async ({ app, page }) => {
  await app.open(); await toy(page); await app.nav.openChars();
  const sel = page.locator('#chsystem');
  expect(await sel.locator('option').allTextContents()).toEqual(['Dungeons & Dragons 5e', 'Second edition rules', 'Toy system (debug)']);
  await sel.selectOption('toy'); await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window.__pd.charOps.list().at(-1) || {}).system)).toBe('toy');
});

test('the sheet shows the character\'s last roll at the top', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await expect(page.locator('#chlast')).toHaveCount(0);
  await page.locator('#charlist .ch-row.go').first().click();
  const total = await page.evaluate(() => window.__pd.bag.log.at(-1).total);
  await expect(page.locator('#chlast .ch-lastt')).toHaveText(String(total));
});

test('a toy character levels up with flat HP and no roll, and its skill chips cycle four ranks', async ({ app, page }) => {
  await app.open(); await toy(page);
  const id = await page.evaluate(() => { const pd = window.__pd, id = pd.charOps.create('Tink', 'toy'); pd.charOps.edit(id, { hp: { max: 8, cur: 8 }, stats: { dex: { base: 14 } }, xp: 100 }); pd.showSheet(id, 'levelup'); return id; });
  await expect(page.locator('#chlvres')).toContainText('+8 HP'); await expect(page.locator('#charlist').getByRole('button', { name: /^Roll the d/ })).toHaveCount(0);
  await page.locator('#chlvapply').click();
  expect(await page.evaluate(i => { const c = window.__pd.charOps.find(i); return [c.level, c.hp.max]; }, id)).toEqual([2, 16]);
  await page.evaluate(i => window.__pd.showSheet(i, 'edit'), id);
  const chip = page.locator('.ch-chip[data-k="fixing"]'); for (let n = 0; n < 3; n++) await chip.click();
  await expect(chip).toContainText('master');
});
