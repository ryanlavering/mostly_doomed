// Characters spike, stage 3: the store ops and the Characters tab (list, sheet, edit). Logic + DOM, no pixels.
import { test, expect } from './helpers/app.mjs';

test('@quick charOps: create, edit with validation, rename, move, event log, remove', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => {
    const o = pd.charOps, out = {};
    const a = o.create('Vex'), b = o.create('Vex'), c = o.create('');
    out.ids = [a, b, c]; out.names = o.list().map(x => x.name);
    out.good = o.edit(a, { level: 3, stats: { dex: { base: 14, bonus: 3 } }, hp: { max: 24, cur: 24 }, class: 'Rogue' });
    out.bad = o.edit(a, { level: 99 }); out.badKeep = o.find(a).level;
    out.gone = o.edit('nope', { level: 2 });
    out.unset = (o.edit(a, { class: undefined }), 'class' in o.find(a));
    out.renamed = o.rename(b, 'vex'); out.names2 = o.list().map(x => x.name);
    o.move(c, 0); out.order = o.list().map(x => x.id);
    for (let i = 0; i < 1005; i++) o.event(a, 'note', 'n' + i);
    out.log = o.find(a).log.length; out.last = o.find(a).log.at(-1).text; out.first = o.find(a).log[0].text; out.noLog = o.event('nope', 'note', 'x');
    pd.bag.sets.push({ id: 's1', name: 'S', character: a, terms: [{ count: 1, sides: 20 }], mod: 0 });
    out.removed = o.remove(a); out.setChar = pd.bag.sets.find(s => s.id === 's1').character; out.after = o.list().map(x => x.id);
    return out;
  });
  expect(r.ids[0]).toBe('vex'); expect(r.ids[1]).toBe('vex-2'); expect(r.names).toEqual(['Vex', 'Vex 2', 'New character']);
  expect(r.good.ok).toBe(true); expect(r.bad.ok).toBe(false); expect(r.bad.errors.join()).toMatch(/level/); expect(r.badKeep).toBe(3); expect(r.gone.ok).toBe(false); expect(r.unset).toBe(false);
  expect(r.renamed).toBe(true); expect(r.names2[1]).toBe('vex 2');   // 'vex' clashes with 'Vex' (case blind), so it becomes 'vex 2'
  expect(r.order[0]).toBe(r.ids[2]);
  expect(r.log).toBe(1000); expect(r.last).toBe('n1004'); expect(r.first).toBe('n5'); expect(r.noLog).toBeNull();
  expect(r.removed).toBe(true); expect(r.setChar).toBeUndefined(); expect(r.after).not.toContain('vex');
});

test('the Characters tab: add, edit, see the sheet and the card, and it all survives a reload', async ({ app, page }) => {
  await app.open();
  await page.click('#bagbtn');
  await page.click('#sheettabs button[data-tab="characters"]');
  await expect(page.locator('#charlist .ch-empty')).toBeVisible();
  await page.click('#charlist .ch-top .btn.pri'); await page.click('#chcrhand');   // + Add character opens the creator; "Fill in by hand" is the edit form on the new character
  await page.fill('#chname', 'Vex'); await page.fill('#chclass', 'Rogue'); await page.fill('#chlevel', '3'); await page.fill('#chac', '15'); await page.fill('#chhp', '24');
  await page.selectOption('#chhd', '8');
  await page.fill('#chb-dex', '14'); await page.fill('#chx-dex', '3'); await page.fill('#chb-wis', '14'); await page.fill('#chb-str', '8');
  await page.click('#charlist .ch-chip[data-k="stealth"]'); await page.click('#charlist .ch-chip[data-k="stealth"]');   // proficient, then expertise
  await page.click('#charlist .ch-chip[data-k="perception"]');
  await page.click('#charlist .ch-chip[data-k="dex"]');                  // saving throws share keys with the ability names: the dex save chip
  await page.click('#charlist .ch-chip[data-k="alert"]');
  await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.pri');                       // Save: back to the sheet
  const dex = page.locator('#charlist .ch-stat[data-ab="dex"]');
  await expect(dex.locator('b')).toHaveText('17'); await expect(dex.locator('u')).toHaveText('14+3'); await expect(dex.locator('i')).toHaveText('+3');
  await expect(page.locator('#charlist .ch-stat[data-ab="str"] i')).toHaveText('-1');
  await expect(page.locator('#charlist .ch-row[data-key="skill:stealth"] .ch-bonus')).toHaveText('+7');       // dex +3, expertise 2 x prof 2
  await expect(page.locator('#charlist .ch-row[data-key="skill:perception"] .ch-bonus')).toHaveText('+4');
  await expect(page.locator('#charlist .ch-row[data-key="save:dex"] .ch-bonus')).toHaveText('+5');
  await expect(page.locator('#charlist .ch-row[data-key="init"] .ch-bonus')).toHaveText('+3');
  await expect(page.locator('#charlist .ch-chip.trait')).toHaveText("Alert");
  await expect(page.locator('#charlist .ch-sheet .ch-q.hp')).toContainText('24 / 24');
  await page.click('#charlist .ch-back');                                // back to the list: one card with its quick stats
  const card = page.locator('#charlist .ch-card');
  await expect(card).toHaveCount(1); await expect(card.locator('.ch-nm')).toContainText('Vex'); await expect(card.locator('.ch-nm small')).toHaveText('Rogue · lvl 3');
  await expect(card).toContainText('24/24'); await expect(card).toContainText('AC15'); await expect(card).toContainText('Init+3'); await expect(card).toContainText('Perc14');
  await page.reload(); await app.ready();
  await page.click('#bagbtn');
  await expect(page.locator('#sheettabs button[data-tab="characters"]')).toHaveClass(/on/);   // the tab is remembered
  await expect(page.locator('#charlist .ch-card .ch-nm')).toContainText('Vex');
  /* the id was made when the character was added and stays put when it is renamed */
  const saved = await app.run(pd => pd.bagToJSON().characters[0]);
  expect(saved).toMatchObject({ id: 'new-character', name: 'Vex', class: 'Rogue', level: 3, ac: 15, hp: { max: 24, cur: 24 }, hitDie: 8, traits: ['alert'],
    stats: { dex: { base: 14, bonus: 3 }, wis: { base: 14 }, str: { base: 8 } }, proficient: { skills: { stealth: 2, perception: 1 }, saves: ['dex', 'int'] } });   // a standard class (Rogue, typed) sets its two saves: dex and int
});

test('the edit form shows why a value is refused and keeps the character as it was; Delete removes it', async ({ app, page }) => {
  await app.open();
  await app.run(pd => { const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { level: 2 }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.click('#charlist .ch-card'); await page.click('#charlist .ch-bar .btn:not(.ch-use)');           // card, then Edit
  await page.fill('#chlevel', '30'); await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.pri');
  await expect(page.locator('#charlist .ch-errs')).toContainText('level');
  expect(await app.run(pd => pd.charOps.list()[0].level)).toBe(2);
  page.once('dialog', d => d.accept().catch(() => {}));                                             // the confirm for Delete (the fixture would fail on a dialog, so answer it first)
  await page.evaluate(() => { window.confirm = () => true; });
  await page.click('#charlist .ch-acts:not(.ch-acts-top) .btn.danger'); await page.fill('#chdelname', await app.run(pd => pd.charOps.list()[0].name)); await page.click('#chdelgo');   // Delete, type the name, Delete forever
  await expect(page.locator('#charlist .ch-empty')).toBeVisible();
  expect(await app.run(pd => pd.charOps.list().length)).toBe(0);
});
