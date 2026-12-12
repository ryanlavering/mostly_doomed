// Characters spike, stage 5: HP, XP and level-up on the sheet; the level-up hit die rolled on the mat.
import { test, expect } from './helpers/app.mjs';
const HERO = { class: 'Fighter', level: 3, xp: 1000, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 }, stats: { con: { base: 14 } } };
async function openSheet(page, app) {
  await app.open();
  const id = await page.evaluate(h => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); const id = window.__pd.charOps.create('Brann'); window.__pd.charOps.edit(id, h); return id; }, HERO);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist .ch-card, #charlist [data-id]').first().click();
  return id;
}
test('HP: damage and heal from the sheet, clamped, each one a character log line', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.click('#chhppill'); await page.fill('#chamt', '9'); await page.getByRole('button', { name: 'Damage' }).click();
  await expect(page.locator('#chhppill')).toContainText('19 / 28');
  await page.fill('#chamt', '99'); await page.getByRole('button', { name: 'Heal' }).click();
  await expect(page.locator('#chamt')).toBeVisible();   // the panel stays open for the next change
  await expect(page.locator('#chhppill')).toContainText('28 / 28');
  const log = await page.evaluate(i => window.__pd.charOps.find(i).log.map(e => e.type + ':' + e.text), id);
  expect(log).toEqual(['hp:Took 9 (19/28)', 'hp:Healed 99 (28/28)']);
});
test('XP adds, shows the level-up threshold, and Level up with the average applies once and is final', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await expect(page.locator('#chxppill')).toContainText('1000 / 2700');
  await page.click('#chxppill'); await page.fill('#chamt', '1800'); await page.getByRole('button', { name: 'Add XP' }).click();
  await expect(page.locator('#chxppill')).toContainText('2800 / 2700');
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
test('Level up on the mat: the die rests, the player throws it, the result comes back to the level-up screen', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.click('#chxppill'); await page.getByRole('button', { name: 'Level up…' }).click();
  await page.click('#chlvmat');
  await expect(page.locator('#bagsheet')).toBeHidden();
  expect(await page.evaluate(() => window.__pd.state.notation)).toBe('1d10');
  await page.evaluate(() => { window.__pd.startRoll(false, false); window.__pd.simRoll(); window.__pd.settleRoll(); });
  await expect(page.locator('#bagsheet')).toBeVisible();
  await expect(page.locator('#chlvres')).toContainText(/Rolled \d+: \d+ \+2 = \+\d+ HP/);
  const rolled = +(await page.locator('#chlvres').textContent()).match(/Rolled (\d+)/)[1];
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

test('an Initiative roll from the sheet puts the character in the tracker, once', async ({ shared: app }) => {
  await app.reset(7);
  const r = await app.run(pd => {
    pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); pd.bag.init = { rows: [], turn: 0, round: 1 };
    const id = pd.charOps.create('Vex'); pd.charOps.edit(id, { class: 'Rogue', stats: { dex: { base: 14, bonus: 0 } } });
    pd.sheetRoll(id, 'init', 'quick'); const first = pd.bag.init.rows.map(x => x.name);
    pd.sheetRoll(id, 'init', 'quick');
    return { first, rows: pd.bag.init.rows.map(x => ({ n: x.name, t: x.total })), logged: pd.bag.log.at(-1).total };
  });
  expect(r.first).toEqual(['Vex']); expect(r.rows).toHaveLength(1); expect(r.rows[0].t).toBe(+r.logged);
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

test('after a sheet row is rolled on the mat, a chip leads back to that sheet; XP can be set in Edit', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await page.evaluate(i => { const pd = window.__pd; pd.sheetRoll(i, 'init', 'mat'); pd.startRoll(false, false); pd.simRoll(); pd.settleRoll(); }, id);
  const chip = page.locator('#backtosheet'); await expect(chip).toBeVisible(); await expect(chip).toHaveText('Back to Brann');
  await chip.click(); await expect(page.locator('#chxppill')).toBeVisible();
  await page.evaluate(i => window.__pd.chars.go('edit', i), id); await page.fill('#chxp', '2750');
  await page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri').click();
  expect(await page.evaluate(i => window.__pd.charOps.find(i).xp, id)).toBe(2750);
});

test('without ?debug only 5e is offered', async ({ app, page }) => {
  await app.open();
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await expect(page.locator('#charlist .btn.pri').first()).toBeVisible(); await expect(page.locator('#chsystem')).toHaveCount(0);
});

test('?debug offers the toy rules system; a toy character uses its own system', async ({ app, page }) => {
  await app.open({ query: 'oddball&debug=1' });
  await page.locator('#bagbtn').dispatchEvent('click'); await page.locator('#sheettabs button[data-tab="characters"]').dispatchEvent('click');
  const r = await page.evaluate(() => {
    const sel = document.querySelector('#chsystem'), opts = [...sel.options].map(o => o.textContent); sel.value = 'toy';
    document.querySelector('#charlist .btn.pri').click(); return { opts, system: window.__pd.charOps.list().at(-1).system };
  });
  expect(r.opts).toEqual(['Dungeons & Dragons 5e', 'Toy system (debug)']); expect(r.system).toBe('toy');
});

test('the sheet shows the character\'s last roll at the top, and the Back chip lands on it', async ({ app, page }) => {
  const id = await openSheet(page, app);
  await expect(page.locator('#chlast')).toHaveCount(0);
  await page.evaluate(i => { const pd = window.__pd; pd.sheetRoll(i, 'init', 'mat'); pd.startRoll(false, false); pd.simRoll(); pd.settleRoll(); }, id);
  await page.locator('#backtosheet').click();
  const total = await page.evaluate(() => window.__pd.bag.log.at(-1).total);
  await expect(page.locator('#chlast .ch-lastt')).toHaveText(String(total)); await expect(page.locator('#chlast .ch-lastn')).toHaveText('Initiative');
});

test('a toy character levels up with flat HP and no roll, and its skill chips cycle four ranks', async ({ app, page }) => {
  await app.open({ query: 'oddball&debug=1' });
  const id = await page.evaluate(() => { const pd = window.__pd, id = pd.charOps.create('Tink', 'toy'); pd.charOps.edit(id, { hp: { max: 8, cur: 8 }, stats: { dex: { base: 14 } } }); pd.chars.go('levelup', id); return id; });
  await page.locator('#bagbtn').dispatchEvent('click'); await page.locator('#sheettabs button[data-tab="characters"]').dispatchEvent('click');
  await expect(page.locator('#chlvmat')).toHaveCount(0); await expect(page.locator('#chlvres')).toContainText('+8 HP');
  await page.locator('#chlvapply').dispatchEvent('click');
  expect(await page.evaluate(i => { const c = window.__pd.charOps.find(i); return [c.level, c.hp.max]; }, id)).toEqual([2, 16]);
  await page.evaluate(i => window.__pd.chars.go('edit', i), id);
  const chip = page.locator('.ch-chip[data-k="fixing"]'); for (let n = 0; n < 3; n++) await chip.dispatchEvent('click');
  await expect(chip).toContainText('master');
});
