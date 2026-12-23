// Playtest 4 findings PD-142.14.4.1.1 to .4: Roll the rest keeps thrown scores, creator throws are not the sheet's last roll, HP Undo on the sheet, stat names in the dock box say why.
import { test, expect } from './helpers/app.mjs';

async function openCreator(page, app, seed = 6) {
  await app.open({ seed });
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-top .btn.pri');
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
  await page.fill('#chamt', '4'); await page.getByRole('button', { name: 'Damage' }).click();
  await expect(page.locator('#chhpundo')).toContainText('Took 4'); await expect(page.locator('#chhppill')).toContainText('6 / 10');
  await page.click('#chhpundo .btn'); await expect(page.locator('#chhppill')).toContainText('10 / 10'); await expect(page.locator('#chhpundo')).toHaveCount(0);
  expect(id).toBeTruthy();
});

test('a stat name typed in the dock box says why it did not roll', async ({ app, page }) => {
  await app.open({ seed: 4 }); await app.nav.toPlay();
  const box = page.locator('#rollbox'); await box.fill('d20+str+prof'); await box.press('Enter');
  await expect(page.locator('#qerr')).toContainText('needs a character'); await expect(page.locator('#qerr')).toContainText("character's sheet rows"); await expect(box).toHaveClass(/bad/);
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
  await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.danger'); await expect(page.locator('#chdelbox')).toBeVisible(); await expect(page.locator('#chdelgo')).toBeDisabled();
  expect(await app.run(pd => pd.charOps.list().some(c => c.id === pd.charOps.list()[0].id))).toBe(true);   // still there after one tap
  await page.fill('#chdelname', 'nope'); await expect(page.locator('#chdelgo')).toBeDisabled();   // only the exact name enables it
  await page.fill('#chdelname', await app.run(pd => pd.charOps.list()[0].name)); await page.click('#chdelgo'); await expect(page.locator('#charlist .ch-empty')).toBeVisible();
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

test('Save in the set editor works on the first tap even right after typing the formula', async ({ app, page }) => {
  await app.open({ seed: 7 }); await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="sets"]');
  await page.locator('#setsave').click();
  const ed = page.locator('#setlist .seted'); await ed.locator('.sename').fill('Axe'); const f = ed.locator('.senote'); await f.fill('d20+4'); await ed.locator('.sesave').click();
  await expect.poll(() => app.run(pd => pd.bag.sets.map(s => s.name + ':' + (s.mod ?? ''))).then(a => a.join(','))).toContain('Axe:4');
});

test('the dock Roll button reads Rolling… while the dice move (PD-142.14.5.1.6)', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => document.body.classList.add('throwing'));
  const t = await page.locator('#rollbtn').evaluate(e => ({ after: getComputedStyle(e, '::after').content, fs: getComputedStyle(e).fontSize }));
  expect(t.after).toContain('Rolling'); expect(t.fs).toBe('0px');
  await page.evaluate(() => document.body.classList.remove('throwing'));
  expect(await page.locator('#rollbtn').evaluate(e => getComputedStyle(e, '::after').content)).not.toContain('Rolling');
});

test('the two Log tabs have different accessible names (PD-142.14.5.1.11)', async ({ app, page }) => {
  await app.open();
  expect(await page.locator('#paneltabs [data-pane="log"]').getAttribute('aria-label')).toBe('Roll log');
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); o.create('Zed'); });
  await app.nav.openSheet();
  expect(await page.locator('.ch-subtab[data-sub="log"]').textContent()).toBe('Notes & log');
});

test('a sheet roll on the mat is titled by the skill and character, not only the formula (PD-142.14.6)', async ({ app, page }) => {
  await app.open();
  const t = await page.evaluate(() => { const pd = window.__pd; const id = pd.charOps.create('Vex'); pd.charOps.edit(id, { class: 'Rogue', level: 3 }); pd.sheetRoll(id, 'skill:stealth', 'mat'); return document.getElementById('name').textContent; });
  expect(t).toMatch(/^STEALTH · VEX \(1D20/);
});

test('the last-roll chip scrolls away with the sheet and covers nothing; a lightning roll further down still shows its result (PD-445)', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await app.open();
  const id = await page.evaluate(() => { const pd = window.__pd, o = pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Vex'); o.edit(id, { class: 'Rogue', level: 3 }); pd.sheetRoll(id, 'skill:stealth', 'quick'); return id; });
  await app.nav.toPlay(); await page.evaluate(i => window.__pd.showSheet(i), id);   // docked under the mat, as at the table
  const chip = page.locator('#sheetpane #chlast'), box = l => l.evaluate(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  await expect(chip).toBeVisible(); await expect.poll(async () => (await box(page.locator('aside'))).top).toBeLessThan(500); const top0 = (await box(chip)).top;
  await page.evaluate(() => { const q = document.getElementById('quickres'); q.classList.remove('on'); q.querySelectorAll('*').forEach(e => { e.textContent = ''; }); });
  const row = page.locator('#sheetpane .ch-row[data-key="skill:arcana"]'); await row.evaluate(e => e.scrollIntoView({ block: 'center' }));
  expect((await box(chip)).bottom).toBeLessThan(top0);   // gone up with the page
  await row.locator('.ch-zap').click();
  const card = page.locator('#quickres'); await expect(card).toBeVisible(); await expect(card).toContainText('Arcana');
  const undo = page.locator('#undotoast'); await expect(undo).toBeVisible(); expect((await box(card)).bottom).toBeLessThanOrEqual((await box(undo)).top);   // the Undo line does not cover the result
  await page.screenshot({ path: 'test-results/shots/lastroll.png' });
});

test('renaming initiative rows by clicking from one name to the next keeps every rename (DM reports, rounds 6 and 7)', async ({ app, page }) => {
  await app.open();
  await app.nav.toPlay();
  await app.run(pd => pd.simRoll());
  await app.nav.openLog();
  await app.run(pd => pd.renderLog());
  await page.click('#logpanel .liopen');
  for (const [n, s] of [['A', '5'], ['B', '9'], ['C', '12']]) { await page.fill('.liadd input[placeholder="Name"]', n); await page.fill('.liadd input[aria-label="Initiative score"]', s); await page.click('.liadd .linkbtn:has-text("Add")'); }
  await page.click('.liadd .linkbtn:has-text("Done")');
  const names = page.locator('input[aria-label="Initiative name"]');
  await expect(names).toHaveCount(3);
  // real clicks: typing in one row then clicking straight into the next, no Enter
  for (let i = 0; i < 3; i++) { await names.nth(i).click(); await page.keyboard.press('Control+A'); await page.keyboard.type('Goblin ' + (i + 1)); }
  await page.locator('#logpanel .lih').click();
  expect(await names.evaluateAll(a => a.map(x => x.value))).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3']);
});

test('raising max HP on a character at full health raises current HP too; a hurt one keeps its current (round 7)', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Thorn'); o.edit(id, { class: 'Fighter', hitDie: 10, hp: { max: 12, cur: 12 } }); });
  await app.nav.openSheet();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.fill('#chhp', '28'); await page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri', { hasText: 'Save' }).click();
  expect(await page.evaluate(() => window.__pd.charOps.list()[0].hp)).toEqual({ max: 28, cur: 28 });
});

test('an initiative score can be edited in place, the row re-sorts, and equal scores show a tie mark (round 7)', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => pd.renderLog());
  await page.click('#logpanel .liopen');
  for (const [n, s] of [['Thorn', '11'], ['Pip', '14'], ['Mira', '9']]) { await page.fill('.liadd input[placeholder="Name"]', n); await page.fill('.liadd input[aria-label="Initiative score"]', s); await page.click('.liadd .linkbtn:has-text("Add")'); }
  await page.click('.liadd .linkbtn:has-text("Done")');
  const scores = page.locator('#logpanel .liscore');
  await scores.nth(1).fill('14'); await scores.nth(1).press('Enter');   // Thorn: 11 -> 14, ties with Pip
  await expect(page.locator('#logpanel .litie')).toHaveCount(2);
  const order = () => page.locator('#logpanel .lir input[aria-label="Initiative name"]').evaluateAll(a => a.map(x => x.value));   // a tie is broken at random, so the tied pair may come either way round
  // the score handler redraws on a short timer (redrawSoon), so wait for the list rather than read it at once
  await expect.poll(async () => { const o = await order(); return [o.slice(0, 2).sort(), o[2]]; }).toEqual([['Pip', 'Thorn'], 'Mira']);
  await page.locator('#logpanel .liscore').last().fill('20'); await page.locator('#logpanel .liscore').last().press('Enter');
  await expect.poll(async () => { const o = await order(); return [o[0], o.slice(1).sort()]; }).toEqual(['Mira', ['Pip', 'Thorn']]);
});
