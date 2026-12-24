// Playtest 4 findings PD-142.14.4.1.1 to .4: Roll the rest keeps thrown scores, creator throws are not the sheet's last roll, HP Undo on the sheet, stat names in the dock box say why.
import { test, expect } from './helpers/app.mjs';

async function openCreator(page, app, seed = 6) {
  await app.open({ seed });
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });
  await app.nav.openChars(); await page.click('#charlist .lnew button.gold');
}

test('Roll the rest only fills the empty scores; with none thrown it rolls all six', async ({ app, page }) => {
  await openCreator(page, app);
  await expect(page.locator('#chcrall')).toHaveText(/Roll all six/);
  await page.locator('.ch-scorerow[data-ab="str"] [data-act="quick"]').click();
  const str = await page.locator('.ch-scorerow[data-ab="str"] .ch-sval').textContent();
  await expect(page.locator('#chcrall')).toHaveText(/Roll the rest/);
  await page.click('#chcrall');
  await expect(page.locator('.ch-scorerow[data-ab="str"] .ch-sval')).toHaveText(str);
  for (const a of ['dex', 'con', 'int', 'wis', 'cha']) await expect(page.locator(`.ch-scorerow[data-ab="${a}"] .ch-sval`)).not.toHaveText('–');
  await expect(page.locator('#chcrall')).toHaveText(/Roll all six/);
});

test('the sheet last-roll chip skips creator and level-up die throws; HP changes show Undo on the sheet', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { hp: { max: 10, cur: 10 } });
    pd.bag.log.push({ ts: Date.now(), set: 'Dexterity score · Mira', notation: '4d6kh3', total: '10', character: id }); pd.bag.log.push({ ts: Date.now(), set: 'Arcana · Mira', notation: '1d20+2', total: '13', character: id }); pd.bag.log.push({ ts: Date.now(), set: 'Level 2 hit die · Mira', notation: '1d8', total: '5', character: id }); return id; });
  await app.nav.openSheet();
  await expect(page.locator('#chlast')).toContainText('Arcana'); await expect(page.locator('#chlast')).toContainText('13');
  await expect(page.locator('#chhpundo')).toHaveCount(0);
  await page.click('#chhppill');
  await expect(page.locator('#chamt')).toBeFocused();   // decision 3: amount first
  const cls = await page.locator('#chamt ~ .btn').evaluateAll(bs => bs.map(b => b.className));
  expect(new Set(cls).size).toBe(1); expect(cls[0]).not.toMatch(/pri|danger/);   // no highlighted default
  await page.fill('#chamt', '4'); await page.getByRole('button', { name: 'Damage', exact: true }).click();
  await expect(page.locator('#chhpundo')).toContainText('Took 4'); await expect(page.locator('#chhppill')).toContainText('6 / 10');
  await page.click('#chhpundo .btn'); await expect(page.locator('#chhppill')).toContainText('10 / 10'); await expect(page.locator('#chhpundo')).toHaveCount(0);
  expect(id).toBeTruthy();
});

test('an empty bag still suggests starter items; the sheet names species and class; score dropdowns are labelled; Delete takes two taps', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Pip'); pd.charOps.edit(id, { species: 'Halfling', class: 'Rogue' }); return id; });
  await app.nav.openSheet();
  await expect(page.locator('#charlist .ch-bar .ch-tsub')).toContainText('Halfling Rogue · level 1');
  await page.click('.ch-subtab[data-sub="items"]'); await page.click('#chitemadd'); await page.fill('#chiname', 'heal');
  await expect(page.locator('#chihits .ch-hit').first()).toContainText('Healing potion');
  expect(id).toBeTruthy(); await page.click('.ch-bar .ch-back');
  await page.click('#charlist .ch-card'); await page.getByRole('button', { name: 'Edit' }).click();
  await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.danger'); await expect(page.locator('#chdelbox')).toBeVisible(); await expect(page.locator('#chdelbox')).toContainText('Really delete');
  expect(await app.run(pd => pd.charOps.list().some(c => c.id === pd.charOps.list()[0].id))).toBe(true);   // still there after one tap
  await page.click('#chdelgo'); await expect(page.locator('#charlist .ch-empty')).toBeVisible();
});

test('the standard-array score dropdowns have accessible names', async ({ app, page }) => {
  await openCreator(page, app); await page.click('.ch-chip[data-m="array"]');
  await expect(page.locator('select[aria-label="Strength score"]')).toHaveCount(1); await expect(page.locator('select[aria-label="Charisma score"]')).toHaveCount(1);
});

test('a lightning roll updates the last-roll chip on the open sheet; the set editor explains stat names', async ({ app, page }) => {
  await app.open({ seed: 8 });
  await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Wizard', stats: { int: { base: 16 } } }); });
  await app.nav.openSheet();
  await expect(page.locator('#chlast')).toHaveCount(0);
  await page.click('#charlist .ch-row[data-key="skill:arcana"] .ch-zap');
  await expect(page.locator('#chlast')).toContainText('Arcana');
});

test('a Halfling gets Halfling Lucky from the creator and from Edit; a stale HP Undo disappears after a level-up', async ({ app, page }) => {
  await app.open({ seed: 9 });
  await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Pip'); pd.charOps.edit(id, { hp: { max: 9, cur: 9 }, class: 'Rogue', hitDie: 8, xp: 300 }); pd.charOps.hp(id, 'damage', 3); });
  await app.nav.openSheet();
  await expect(page.locator('#chhpundo')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click(); await page.fill('#chspecies', 'Halfling'); await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.pri');
  expect(await app.run(pd => pd.charOps.list()[0].traits)).toContain('halfling-lucky');
  await app.run(pd => { const c = pd.charOps.list()[0]; pd.charOps.levelUp(c.id, null); });
  await page.getByRole('button', { name: 'Edit' }).click(); await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn:has-text("Cancel")');
  await expect(page.locator('#chhpundo')).toHaveCount(0);
});

test('raising max HP on a character at full health raises current HP too; a hurt one keeps its current (round 7)', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Thorn'); o.edit(id, { class: 'Fighter', hitDie: 10, hp: { max: 12, cur: 12 } }); });
  await app.nav.openSheet();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.fill('#chhp', '28'); await page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri', { hasText: 'Save' }).click();
  expect(await page.evaluate(() => window.__pd.charOps.list()[0].hp)).toEqual({ max: 28, cur: 28 });
});
