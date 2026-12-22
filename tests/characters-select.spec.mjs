// Characters: the design chooser, the Use (select) action and the bag header's design / set / character slots (PD-142.14.24 and .27).
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await app.open();
  return page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const a = o.create('Anya'), b = o.create('Bram'); return [a, b]; });
}
test('selecting is its own action: opening a card does not select; Use does, the header shows it, and the x clears it', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await expect(page.locator('#bagcharname')).toHaveText('No character');
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.locator(`#charlist [data-id="${a}"]`).click(); await expect(page.locator('#bagcharname')).toHaveText('No character');   // viewing a card/sheet is not selecting
  await page.locator(`.ch-use[data-use="${a}"]`).first().click();
  await expect(page.locator('#bagcharname')).toHaveText('Anya'); await expect(page.locator('#bagcharx')).toBeVisible();
  expect(await page.evaluate(() => window.__pd.bag.active.character)).toBe(a);
  await page.click('#bagcharx'); await expect(page.locator('#bagcharname')).toHaveText('No character');
});
test('a character can be given a bag design; the card shows it and Use puts it on the mat', async ({ app, page }) => {
  const [a] = await setup(page, app);
  const pick = await page.evaluate(() => { const b = window.__pd.bag; if (b.designs.length < 2) b.designs.push({ ...structuredClone(b.designs[0]), id: 'dz-two', name: 'Second' }); return b.designs[1].id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${a}"]`).click();
  await page.getByRole('button', { name: 'Edit' }).click(); await page.click(`#chdesigns [data-d="${pick}"]`); await page.locator('.ch-acts:not(.ch-acts-top) .btn.pri', { hasText: 'Save' }).click();
  expect(await page.evaluate(id => window.__pd.charOps.find(id).design, a)).toBe(pick);
  await page.locator(`.ch-use[data-use="${a}"]`).first().click();
  await expect.poll(() => page.evaluate(() => window.__pd.bag.active.design)).toBe(pick);
});
test('the character design chip shows on their roll-log lines and initiative row', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await page.evaluate(id => { const b = window.__pd.bag; window.__pd.charOps.edit(id, { design: b.designs[0].id }); b.log.push({ ts: Date.now(), set: 'Test', notation: 'd20', total: '12', character: id }); b.init = { rows: [{ name: 'Anya', total: 12, kind: 'pc', cid: id }], turn: 0, round: 1 }; }, a);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); // open bag to be sure state is live
  await page.evaluate(() => document.querySelector('#paneltabs [data-pane="log"]').click());
  await expect(page.locator('#logpanel .le .lithumb')).toHaveCount(1);
  await expect(page.locator('#logpanel .lir .lithumb')).toHaveCount(1);
});
test('round 9: "Fill it all in" keeps typed identity fields; a class typed in the creator gets its class saves in Edit', async ({ app, page }) => {
  await setup(page, app);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.click('#charlist .ch-top .btn.pri');
  await page.locator('#charlist input[type=text]').nth(0).fill('Pip');
  await page.locator('#charlist input[type=text]').nth(1).fill('Halfling');
  await page.locator('#charlist input[type=text]').nth(2).fill('Wizard');
  await page.click('#chcrall-in');
  const vals = await page.evaluate(() => [...document.querySelectorAll('#charlist input[type=text]')].slice(0, 4).map(i => i.value));
  expect(vals.slice(0, 3)).toEqual(['Pip', 'Halfling', 'Wizard']); expect(vals[3]).not.toBe('');   // background was empty, so it is filled
  await page.click('#chcrhand');
  await expect(page.locator('#charlist .ch-chip[data-k="int"]').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#charlist .ch-chip[data-k="wis"]').first()).toHaveAttribute('aria-pressed', 'true');
});
test('round 9: choosing Scroll, Potion or Food on a new item defaults it to one use, not durable', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${a}"]`).click();
  await page.click('.ch-subtab[data-sub="items"]'); await page.click('#chitemadd');
  await page.fill('#chiname', 'Scroll of Sacred Flame'); await page.click('#chiform .ch-type[data-t="scroll"]');
  await expect(page.locator('#chidurable')).not.toBeChecked(); await expect(page.locator('#chiuses')).toHaveValue('1');
  await page.click('#chiform .ch-type[data-t="melee"]'); await page.check('#chidurable'); await page.click('#chiform .ch-type[data-t="generic"]'); await expect(page.locator('#chidurable')).toBeChecked();
});
test('round 9 decisions 7 and 12: a creator Level field sets XP to the threshold; Fill it all in again rerolls generated values and keeps typed ones', async ({ app, page }) => {
  await setup(page, app);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.click('#charlist .ch-top .btn.pri');
  await page.fill('#chcrname', 'Pip');
  await page.click('#chcrall-in');
  const first = await page.evaluate(() => ['chcrname', 'chcrspecies', 'chcrclass', 'chcrbg'].map(i => document.getElementById(i).value));
  expect(first[0]).toBe('Pip');
  let changed = false;
  for (let k = 0; k < 8 && !changed; k++) { await page.click('#chcrall-in'); const now = await page.evaluate(() => ['chcrname', 'chcrspecies', 'chcrclass', 'chcrbg'].map(i => document.getElementById(i).value)); expect(now[0]).toBe('Pip'); changed = now.slice(1).some((v, i) => v !== first[i + 1]); }
  expect(changed, 'generated values are rerolled on a repeat press').toBe(true);
  await page.fill('#chcrlevel', '3'); await page.click('#chcrfinish');
  await expect(page.locator('#chxppill')).toContainText('900');
  expect(await page.evaluate(() => { const o = window.__pd.charOps; const c = o.list().find(x => x.name === 'Pip'); return [c.level, c.xp]; })).toEqual([3, 900]);
});

test('cluster 2: the Bag header character chip is a picker; choosing selects the character without opening the sheet', async ({ page, app }) => {
  const [a, b] = await setup(page, app);
  await page.click('#bagbtn'); const tab0 = await page.locator('#sheettabs button.on').getAttribute('data-tab');
  await page.click('#bagcharbtn');
  const menu = page.locator('#bagcharmenu'); await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Bram' }).click();
  await expect(page.locator('#bagcharname')).toHaveText('Bram'); await expect(menu).toHaveCount(0);
  expect(await page.evaluate(() => window.__pd.bag.active.character)).toBe(b);
  await expect(page.locator('#sheettabs button.on')).toHaveAttribute('data-tab', tab0);   // choosing did not switch tabs
  await page.click('#bagcharbtn'); await page.getByRole('menuitem', { name: 'No character' }).click();
  await expect(page.locator('#bagcharname')).toHaveText('No character');
  await page.click('#bagcharbtn'); await page.keyboard.press('Escape'); await page.mouse.click(5, 300); await expect(menu).toHaveCount(0);   // an outside click closes it
  expect(await page.evaluate(() => { document.querySelector('#bagcharbtn').click(); const open = !!document.querySelector('#bagcharmenu'); document.body.click(); return [open, !!document.querySelector('#bagcharmenu')]; })).toEqual([true, false]);   // even in the same instant
});

test('cluster 2 (.34): log lines name the character; a reroll formula is explained; the Log "Who is rolling?" box names the selected character', async ({ page, app }) => {
  const [a] = await setup(page, app);
  await page.evaluate(id => { const b = window.__pd.bag; b.active.character = id; b.log.push({ ts: Date.now(), set: '1d20r1', notation: '1d20r1', total: '12', detail: '12', character: id, label: 'attack' }); }, a);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.evaluate(() => document.querySelector('#paneltabs [data-pane="log"]').click());
  const line = page.locator('#logpanel .le').first();
  await expect(line.locator('.who')).toHaveText('Anya');
  await expect(line.locator('.ttl')).toHaveAttribute('title', /a die that shows 1 is rolled again/);
  await expect(page.locator('#logpanel .lwho input')).toHaveAttribute('placeholder', /Rolling as Anya/);
});

test('PD-142.14.46: Edit has Delete, Cancel and Save beside the heading (and a copy at the bottom); the top ones work', async ({ page, app }) => {
  const [a] = await setup(page, app);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.locator(`#charlist [data-id="${a}"]`).click(); await page.getByRole('button', { name: 'Edit' }).click();
  const top = page.locator('#charlist .ch-bar .ch-acts-top');
  await expect(top.getByRole('button', { name: 'Delete' })).toBeVisible(); await expect(top.getByRole('button', { name: 'Cancel' })).toBeVisible(); await expect(top.getByRole('button', { name: 'Save' })).toBeVisible();
  await expect(page.locator('#charlist .ch-form .ch-acts')).toHaveCount(1);   // the bottom copy
  await page.fill('#chname', 'Anya Renamed'); await top.getByRole('button', { name: 'Save' }).click();
  expect((await page.evaluate(() => window.__pd.charOps.list().map(c => c.name))).includes('Anya Renamed')).toBe(true);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.locator('#charlist .ch-bar .ch-acts-top').getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('#chdelbox')).toBeVisible();   // typed-name confirm
  await page.fill('#chdelname', 'Anya Renamed'); await page.locator('#chdelgo').click();
  expect((await page.evaluate(() => window.__pd.charOps.list().map(c => c.name))).includes('Anya Renamed')).toBe(false);
});
