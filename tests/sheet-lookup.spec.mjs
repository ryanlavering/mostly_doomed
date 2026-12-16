// Sheet pane stage 4: DM look-ups in the Sheet tab, cross links and the g [ ] / keys.
import { test, expect } from './helpers/app.mjs';
async function setup(app, page) {
  await app.open({ seed: 5, query: 'demo=dm' });
  await app.run(pd => { const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Wizard', level: 3, hp: { max: 11, cur: 11 } }); });
  await page.locator('#paneltabs [data-pane=log]').click(); await expect(page.locator('#logpanel .linit')).toBeVisible();
}
test('Current ▸ and the row look-up open a stat view in the Sheet tab; Tracker goes back; the dock character is untouched', async ({ app, page }) => {
  await setup(app, page);
  const before = await app.run(pd => pd.bag.active.character || null);
  await page.locator('#logpanel [data-act=current]').click();
  await expect(page.locator('#lookup')).toBeVisible(); await expect(page.locator('#lookup .ch-t')).toContainText('Goblin');
  await expect(page.locator('#lkfacts')).toContainText('AC 13'); await expect(page.locator('#lkpos')).toContainText("Goblin's turn"); await expect(page.locator('#lkpos')).toContainText('next: Orc');
  await page.locator('#lktracker').click(); await expect(page.locator('#logpanel .linit')).toBeVisible(); await expect(page.locator('#lookup')).toBeHidden();
  await page.locator('#logpanel .lirw').nth(2).locator('.lilook').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Imp'); await expect(page.locator('#lkfacts')).toContainText('Prone');
  expect(await app.run(pd => pd.bag.active.character || null)).toBe(before);
});
test('keys: g looks up the turn, ] and [ step through the tracker without moving the turn, / finds by name', async ({ app, page }) => {
  await setup(app, page);
  await page.locator('#paneltabs [data-pane=table]').click(); await page.keyboard.press('g');
  await expect(page.locator('#lookup .ch-t')).toContainText('Goblin');
  await page.keyboard.press(']'); await expect(page.locator('#lookup .ch-t')).toContainText('Orc');
  await page.keyboard.press('['); await page.keyboard.press('['); await expect(page.locator('#lookup .ch-t')).toContainText('Imp');   // wraps
  expect(await app.run(pd => pd.bag.init.turn)).toBe(0);
  await page.keyboard.press('/'); await expect(page.locator('#lkfind')).toBeFocused();
  await page.keyboard.type('orc'); await page.keyboard.press('Enter'); await expect(page.locator('#lookup .ch-t')).toContainText('Orc');
});
test('the chooser has Play as and Look up groups; picking a character returns to the sheet, picking a creature opens its look-up', async ({ app, page }) => {
  await setup(app, page);
  await page.locator('#logpanel [data-act=current]').click();
  await expect(page.locator('#lkchooser optgroup[label="Play as"] option')).toContainText(['Mira']); await expect(page.locator('#lkchooser optgroup[label="Look up"] option')).toHaveCount(3);
  await page.locator('#lkchooser').selectOption({ label: 'Imp' }); await expect(page.locator('#lookup .ch-t')).toContainText('Imp');
  await page.locator('#lkchooser').selectOption({ label: 'Mira' }); await expect(page.locator('#lookup')).toBeHidden(); await expect(page.locator('#charlist .ch-t')).toContainText('Mira');
  expect(await app.run(pd => pd.charOps.find(pd.bag.active.character).name)).toBe('Mira');
});
test('a pack monster shows its actions in the look-up; rolling logs as that creature, and the log line name links back', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen'); await page.fill('#lipacksearch', 'gobl'); await page.click('#logpanel .lires [data-monster="Goblin"]');
  await page.click('#liaddgo'); await page.click('.liadd .linkbtn:has-text("Done")');
  await page.locator('#logpanel .lirw').first().locator('.lilook').click();
  await expect(page.locator('#lookup .lk-act').first()).toContainText('Scimitar');
  const n = await app.run(pd => pd.bag.log.length); await page.locator('#lookup [aria-label="Roll Scimitar to hit"]').click();
  await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n + 1);
  expect(await app.run(pd => pd.bag.log.at(-1).set)).toMatch(/^Goblin: Scimitar/);
  await page.locator('#lktracker').click(); await page.locator('#logpanel .who.go[title^="Look up"]').first().click();
  await expect(page.locator('#lookup .ch-t')).toContainText('Goblin');
});
test('touch controls: Prev and Next step through the tracker, Next turn advances the turn and the view follows it', async ({ app, page }) => {
  await setup(app, page);
  await page.locator('#logpanel [data-act=current]').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Goblin');
  await page.locator('#lknext').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Orc');
  await page.locator('#lkprev').click(); await page.locator('#lkprev').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Imp');   // wraps
  expect(await app.run(pd => pd.bag.init.turn)).toBe(0);
  await page.locator('#lknextturn').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Orc');
  expect(await app.run(pd => pd.bag.init.turn)).toBe(1); await expect(page.locator('#lkpos')).toContainText("Orc's turn");
  await expect(page.locator('#densebtn')).toBeHidden();
});
test('the commit Undo bar sits above the roll dock instead of over the Roll button', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Thorn'); o.edit(id, { class: 'Fighter', level: 3, hp: { max: 20, cur: 20 } }); return id; });
  await app.nav.toPlay(); await app.run((pd, id) => pd.sheetRoll(id, 'init', 'quick'), id);
  await expect(page.locator('#undotoast')).toBeVisible();
  const bar = await page.locator('#undotoast').boundingBox(), dock = await page.locator('#rollbtn').boundingBox();
  expect(bar.y + bar.height).toBeLessThanOrEqual(dock.y + 1);
});

test('a player character in the tracker shows its attack rows in the look-up; hit and damage roll through the sheet', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=dm' });
  const cid = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Brun'); o.edit(id, { class: 'Fighter', level: 5, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true }); return id; });
  await page.locator('#paneltabs [data-pane=log]').click(); await expect(page.locator('#logpanel .linit')).toBeVisible();
  await app.run((pd, id) => { pd.bag.init.rows.push({ name: 'Brun', total: 1, kind: 'pc', cid: id }); pd.renderLog(); }, cid);
  await page.locator('[aria-label="Look up Brun"]').click();
  const act = page.locator('#lookup .lk-act'); await expect(act.first()).toContainText('Longsword');
  await expect(page.locator('#lookup [aria-label="Roll Longsword to hit"]')).toContainText('+6 to hit'); await expect(page.locator('#lookup [aria-label="Roll Longsword damage"]')).toContainText('1d8');
  const n = await app.run(pd => pd.bag.log.length); await page.locator('#lookup [aria-label="Roll Longsword to hit"]').click();
  await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n + 1);
  expect(await app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/d20/);
  await page.locator('#lookup [aria-label="Roll Longsword damage"]').click();
  await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n + 2);
});
