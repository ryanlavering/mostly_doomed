// DM tracker (PD-142.14.33, .34): + init only on initiative or labelled lines, a wider score box, and a compact mode.
import { test, expect } from './helpers/app.mjs';
async function rolled(app, page) {
  await app.open();
  await app.run(pd => { pd.state.notation = '3x d20+1'; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); });
  await app.nav.openLog(); await app.run(pd => pd.renderLog());
}
test('+ init shows on labelled lines; unlabelled lines keep it in a small menu (.34)', async ({ app, page }) => {
  await rolled(app, page);
  await expect(page.locator('#logpanel .ini:not(.more)')).toHaveCount(0); await expect(page.locator('#logpanel .ini.more')).toHaveCount(1);
  await app.run(pd => { pd.bag.log.at(-1).label = 'Goblins'; pd.renderLog(); });
  await expect(page.locator('#logpanel .ini:not(.more)')).toHaveCount(1); await expect(page.locator('#logpanel .ini.more')).toHaveCount(0);
});
test('tracker rows: the score box fits two digits, and Compact keeps one line per row and persists (.33)', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await rolled(app, page);
  await page.locator('#logpanel .ini.more').first().click(); await page.locator('#cardmenu button', { hasText: 'Add to initiative' }).click();
  await expect(page.locator('#logpanel .lir')).toHaveCount(3);
  const w = await page.locator('#logpanel .liscore').first().evaluate(e => e.getBoundingClientRect().width); expect(w).toBeGreaterThanOrEqual(56);
  await app.run(pd => { const r = pd.bag.init.rows[0]; r.ac = 15; r.conds = ['Poisoned', 'Prone']; pd.renderLog(); });
  const open = await page.locator('#logpanel .lir').first().evaluate(e => e.getBoundingClientRect().height);
  await page.locator('#logpanel [data-act="compact"]').click();
  await expect(page.locator('#logpanel .linit.compact')).toHaveCount(1);
  const hs = await page.locator('#logpanel .lir').evaluateAll(a => a.map(e => e.getBoundingClientRect().height));
  for (const h of hs) expect(h).toBeLessThan(44); expect(open).toBeGreaterThanOrEqual(hs[0]);
  await page.reload(); await app.nav.openLog(); await expect(page.locator('#logpanel .linit.compact')).toHaveCount(1);
});

test('a labelled damage line has Apply, which damages a chosen row; conditions add advisory lines (.40)', async ({ app, page }) => {
  await rolled(app, page);
  await app.run(pd => { pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 9, max: 9 } }, { name: 'Orc', total: 8, kind: 'npc' }] }; const e = pd.bag.log.at(-1); e.label = 'Damage'; e.total = '5'; pd.renderLog(); });
  await page.locator('#logpanel .apply').first().click();
  await expect(page.locator('#cardmenu button')).toHaveCount(1);               // only the row with HP is offered
  await page.locator('#cardmenu button', { hasText: 'Goblin' }).click();
  await expect(page.locator('#logpanel .lihp')).toHaveText('4/9');
});

test('condition chips carry a one-line rule reminder (.19)', async ({ app, page }) => {
  await rolled(app, page);
  await app.run(pd => { pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 9, max: 9 }, conds: ['Poisoned'] }] }; pd.renderLog(); });
  await expect(page.locator('#logpanel .licond').first()).toHaveAttribute('title', /disadvantage on attack rolls/i);
  await page.locator('#logpanel .liopenrow').click();
  await expect(page.locator('#logpanel [data-cond="Frightened"]')).toHaveAttribute('title', /source of fear/);
});

test('the empty monster search opens the Packs reference search with the same words (.16)', async ({ app, page }) => {
  await rolled(app, page);
  await page.locator('#logpanel .liopen').click();
  await page.fill('#lipacksearch', 'Magic Missile'); await page.click('#lipackopen');
  await expect(page.locator('#lirefq')).toHaveValue('Magic Missile');
  await expect(page.locator('#lipackspanel')).toContainText('Magic Missile');
});

test('an attack line has Target; choosing a row shows hit or miss against its AC (.54)', async ({ app, page }) => {
  await app.open();
  await app.run(pd => { pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', ac: 15 }, { name: 'Orc', total: 8, kind: 'npc' }] };
    pd.bag.log.push({ ts: Date.now(), notation: 'd20+5', label: 'Longsword attack', total: '21', detail: '1d20: 16 · +5 = 21', items: [{ sides: 20, text: '1d20: 16' }], modText: '+5 = 21' },
                     { ts: Date.now() + 1, notation: 'd20+1', label: 'Bow attack', total: '5', detail: '', items: [{ sides: 20, text: '1d20: 4' }] },
                     { ts: Date.now() + 2, notation: 'd20+0', label: 'Spear attack', total: '20', detail: '', items: [{ sides: 20, text: '1d20: 1' }] }); });
  await app.nav.openLog(); await app.run(pd => pd.renderLog());
  const t = page.locator('#logpanel .tgt'); await expect(t).toHaveCount(3);
  await expect(page.locator('#cardmenu')).toBeHidden();
  await t.nth(0).click(); await expect(page.locator('#cardmenu button')).toHaveCount(1); await page.locator('#cardmenu button', { hasText: 'Goblin' }).click();   // newest first: Spear (nat 1)
  await expect(page.locator('#logpanel .lvs').first()).toContainText('MISS'); await expect(page.locator('#logpanel .lvs').first()).toContainText('natural 1');
  await page.locator('#logpanel .tgt').nth(1).click(); await page.locator('#cardmenu button', { hasText: 'Goblin' }).click(); await expect(page.locator('#logpanel .lvs').nth(1)).toContainText('MISS');
  await page.locator('#logpanel .tgt').nth(2).click(); await page.locator('#cardmenu button', { hasText: 'Goblin' }).click(); await expect(page.locator('#logpanel .lvs').nth(2)).toContainText('HIT');
});

test('cover on a tracker row: half and three-quarters raise the AC attacked, full cover cannot be targeted; prone is noted (.75)', async ({ app, page }) => {
  await app.open();
  await app.run(pd => { pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', ac: 13, cover: 50 }, { name: 'Orc', total: 8, kind: 'npc', ac: 12, cover: 100 }, { name: 'Imp', total: 5, kind: 'npc', ac: 10, cover: 75, conds: ['Prone'] }] };
    pd.bag.log.push({ ts: Date.now(), notation: 'd20+5', label: 'Longsword attack', total: '15', detail: '', items: [{ sides: 20, text: '1d20: 10' }] }); });
  await app.nav.openLog(); await app.run(pd => pd.renderLog());
  await page.locator('#logpanel .tgt').first().click();
  await expect(page.locator('#cardmenu button', { hasText: 'Orc' })).toContainText("can't be targeted");
  await expect(page.locator('#cardmenu button', { hasText: 'Goblin' })).toContainText('AC 15');   // 13 + 2 half cover
  await page.locator('#cardmenu button', { hasText: 'Goblin' }).click();
  await expect(page.locator('#logpanel .lvs').first()).toContainText('with cover'); await expect(page.locator('#logpanel .lvs').first()).toContainText('HIT');   // 15 meets AC 15
  await page.locator('#logpanel .tgt').first().click(); await page.locator('#cardmenu button', { hasText: 'Imp' }).click();   // 10+5 vs 10+5 = 15: HIT, prone noted
  await expect(page.locator('#logpanel .lvs').first()).toContainText('prone');
  expect(await app.run(pd => pd.bag.init.rows.map(r => r.cover))).toEqual([50, 100, 75]);
});

test('the tracker row details have Cover chips that set and clear it (.75)', async ({ app, page }) => {
  await app.open();
  await app.run(pd => { pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', ac: 13 }] }; });
  await app.nav.openLog(); await app.run(pd => pd.renderLog());
  await page.locator('#logpanel .liopenrow').first().click();
  const chip = page.locator('#logpanel .licover [data-cover="75"]');
  await chip.first().click(); expect(await app.run(pd => pd.bag.init.rows[0].cover)).toBe(75);
  await page.locator('#logpanel .licover [data-cover="0"]').first().click(); expect(await app.run(pd => pd.bag.init.rows[0].cover)).toBeUndefined();
});
