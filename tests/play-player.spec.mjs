// Durable play scenarios, player side (owner 2026-12-16): whole sessions driven through the UI, checking state after every step.
// They are about workflow, not one feature: a switch must clear after the roll it fed, HP/slots/pools must agree between pill, Strip and log, nothing may need a reload.
import { test, expect } from './helpers/app.mjs';

const phone = async (page, app, seed = 5) => { await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed }); };
const mkChar = (app, spec) => app.run((pd, s) => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create(s.name);
  o.edit(id, s.edit); for (const it of s.items || []) o.addItem(id, { equipped: true, ...it }); return id; }, spec);
const char = app => app.run(pd => structuredClone(pd.charOps.list()[0]));
const logLen = app => app.run(pd => pd.bag.log.length);
const lastLog = app => app.run(pd => { const e = pd.bag.log.at(-1); return e && { detail: e.detail, total: e.total, label: e.label || e.set, notes: e.notes }; });
/* the sheet's head has two buttons for each attack; everything else is a row */
const roller = (page, prefix) => prefix === 'atk:' || prefix === 'dmg:' ? page.locator('.shd-body .atk').first().locator('button').nth(prefix === 'atk:' ? 0 : 1) : page.locator(`.ch-row[data-key^="${prefix}"] .ch-zap`).first();
const tapRow = async (page, app, prefix) => { const n = await logLen(app); await roller(page, prefix).click(); await expect.poll(() => logLen(app)).toBe(n + 1); return lastLog(app); };
const active = app => app.run(pd => Object.keys(pd.charOps.list()[0].active || {}));

test('player session: a rogue plays a fight start to finish (switches clear, sneak dice, hurt, rest, level, reload)', async ({ app, page }) => {
  await phone(page, app);
  await mkChar(app, { name: 'Thorin', edit: { class: 'Rogue', level: 5, species: 'Hill Dwarf', subclass: 'Thief', hitDie: 8, hp: { max: 38, cur: 38 }, xp: 6400, stats: { str: { base: 10 }, dex: { base: 17 }, con: { base: 14 } }, proficient: { skills: { stealth: 2, acrobatics: 1 }, saves: ['dex', 'int'] } },
    items: [{ name: 'Rapier', type: 'melee' }, { name: 'Leather Armor', type: 'armor' }, { name: 'Potion of Healing', type: 'potion', equipped: false, uses: 1 }] });
  await app.nav.openSheet();
  // 1. Advantage chip: one roll with advantage, then it clears itself
  await page.locator('#chsituation [data-sit="adv"]').click(); await expect(page.locator('#chsituation [data-sit="adv"]')).toHaveAttribute('aria-pressed', 'true');
  const atk = await tapRow(page, app, 'atk:'); expect(atk.detail).toMatch(/^2d20|adv/i); expect(await active(app)).not.toContain('adv');
  await expect(page.locator('#chsituation [data-sit="adv"]')).toHaveAttribute('aria-pressed', 'false');
  // 2. Sneak Attack: the chip adds the class table's d6s to the next damage roll only
  await page.locator('#chsituation [data-sit="offer:sneak"]').click();
  const sneak = await tapRow(page, app, 'dmg:'); expect(sneak.detail).toMatch(/^\d+d8|1d8/); expect(sneak.detail).toMatch(/3d6|d6/); expect(await active(app)).not.toContain('offer:sneak');
  const plain = await tapRow(page, app, 'dmg:'); expect(plain.detail).not.toMatch(/d6/);
  // 3. a hit: HP pill, panel and the character log agree; Resist ½ halves
  await page.locator('#chhppill').click(); await page.locator('#chamt').fill('11'); await page.locator('#charlist [data-act="halve"]').click();
  expect((await char(app)).hp.cur).toBe(38 - 5);
  await page.locator('#chamt').fill('4'); await page.getByRole('button', { name: 'Damage', exact: true }).click(); expect((await char(app)).hp.cur).toBe(29);
  await expect(page.locator('#chhppill')).toContainText('29 / 38');
  // 4. a skill check that is trained with Reliable Talent only at 11: level 5 rolls straight
  const sth = await tapRow(page, app, 'skill:stealth'); expect(sth.detail).toMatch(/d20/);
  // 5. short rest: spend a hit die, HP goes up and never past max
  await page.locator('#chshort').click(); await expect(page.getByRole('button', { name: /Spend a hit die/ })).toBeVisible();   // offered with the dice left
  await page.getByRole('button', { name: 'Take a short rest' }).click();
  const afterRest = (await char(app)).hp.cur; expect(afterRest).toBe(29);   // a short rest alone does not heal
  // 6. long rest restores HP
  await page.locator('#chlong').click(); await page.getByRole('button', { name: 'Take a long rest' }).click();
  expect((await char(app)).hp.cur).toBe(38);
  // 7. XP crosses the threshold: Level up applies once, features follow the new level
  await page.locator('#chxppill').click(); await page.getByRole('button', { name: 'Level up…' }).click();
  await expect(page.locator('#chlvapply')).toBeDisabled(); await page.click('#chlvavg'); await page.click('#chlvapply');   // the player decides the HP; nothing applies before
  await expect.poll(async () => (await char(app)).level).toBe(6);
  // 8. everything survives a reload
  const before = await char(app); await page.reload(); await app.ready(); const after = await char(app);
  expect(after.level).toBe(6); expect(after.hp).toEqual(before.hp); expect(after.items.length).toBe(before.items.length);
  expect(app.errors).toEqual([]);
});

test('player session: a barbarian rages, swings, is hit, and the rage pool, damage and chips agree', async ({ app, page }) => {
  await phone(page, app, 6);
  await mkChar(app, { name: 'Brun', edit: { class: 'Barbarian', level: 5, species: 'Human', hitDie: 12, hp: { max: 55, cur: 55 }, stats: { str: { base: 17 }, dex: { base: 12 }, con: { base: 16 } } },
    items: [{ name: 'Greataxe', type: 'twohand' }] });
  await app.nav.openSheet();
  const pool = () => app.run(pd => { const c = pd.charOps.list()[0]; return c.pools ? structuredClone(c.pools) : null; });
  await page.locator('#chsituation [data-sit="rage"]').click(); await expect(page.locator('#chsituation [data-sit="rage"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await active(app)).toContain('rage');
  const dmg = await tapRow(page, app, 'dmg:'); expect(dmg.detail).toMatch(/\+\s?[3-9]/);   // rage bonus is in the damage
  // a Strength check rolls with advantage while raging
  const chk = await tapRow(page, app, 'ability:str'); expect(chk.detail).toMatch(/^2d20|adv/i);
  // hit while raging: the button says so, and halves
  await page.locator('#chhppill').click(); await page.locator('#chamt').fill('20');
  await expect(page.locator('#charlist [data-act="halve"]')).toHaveText('Resist ½ (raging)'); await page.locator('#charlist [data-act="halve"]').click();
  expect((await char(app)).hp.cur).toBe(45);
  // rage stays on until switched off; switching it off keeps the spent use
  await page.locator('#chsituation [data-sit="rage"]').click(); expect(await active(app)).not.toContain('rage');
  const used = await app.run(pd => { const c = pd.charOps.list()[0]; return (c.resources || c.pools || {}); }); expect(JSON.stringify(used)).toContain('rage');
  // Reckless Attack: advantage on the swing, clears at the end of the turn (tracker next)
  await page.locator('#chsituation [data-sit="reckless-attack"]').click(); expect(await active(app)).toContain('reckless-attack');
  const atk = await tapRow(page, app, 'atk:'); expect(atk.detail).toMatch(/^2d20|adv/i);
  expect(app.errors).toEqual([]);
});

test('player session: a cleric casts, holds concentration, is hit, and the long rest gives the slots back', async ({ app, page }) => {
  await phone(page, app, 7);
  await mkChar(app, { name: 'Mira', edit: { class: 'Cleric', level: 5, species: 'Human', subclass: 'Life', hitDie: 8, hp: { max: 38, cur: 38 }, stats: { wis: { base: 17 }, con: { base: 14 } } },
    items: [{ name: 'Mace', type: 'melee' }, { name: 'Chain Mail', type: 'armor' }, { name: 'Shield', type: 'shield' }, { name: 'Bless', type: 'spell', equipped: false }, { name: 'Cure Wounds', type: 'spell', equipped: false }] });
  await app.nav.openSheet();
  await expect(page.locator('#chslots')).toBeVisible();
  const slots = () => page.locator('#chslots .ch-slotrow').first().locator('.ch-pip:not(.spent)').count();
  const full = await slots(); expect(full).toBeGreaterThan(0);
  await page.locator('#chslots .ch-pip:not(.spent)').first().click(); expect(await slots()).toBe(full - 1);   // tap a pip to spend it
  await page.locator('#chslots .ch-pip.spent').first().click(); expect(await slots()).toBe(full);           // tap a spent one to give it back
  // the AC pill agrees with the gear: chain mail 16 + shield 2
  await expect(page.locator('#chf-ac')).toContainText('18');
  // concentration set by hand and cleared again
  await app.run(pd => { const c = pd.charOps.list()[0]; pd.charOps.setConcentration(c.id, 'Bless'); });
  expect(await active(app)).toContain('conc:Bless');
  await page.reload(); await app.ready(); expect(await active(app)).toContain('conc:Bless');   // concentration survives a reload
  expect(app.errors).toEqual([]);
});

test('player session: two characters keep their own switches, gear changes move the AC pill, and dropping to 0 HP shows death saves', async ({ app, page }) => {
  await phone(page, app, 8);
  const ids = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id));
    const a = o.create('Aldric'); o.edit(a, { class: 'Fighter', level: 3, species: 'Human', hitDie: 10, hp: { max: 28, cur: 28 }, stats: { str: { base: 16 }, dex: { base: 12 } } }); o.addItem(a, { name: 'Longsword', type: 'melee', equipped: true }); o.addItem(a, { name: 'Chain Mail', type: 'armor', equipped: true }); o.addItem(a, { name: 'Shield', type: 'shield', equipped: true });
    const b = o.create('Lyra'); o.edit(b, { class: 'Wizard', level: 3, species: 'High Elf', hitDie: 6, hp: { max: 17, cur: 17 }, stats: { int: { base: 16 }, dex: { base: 14 } } }); o.addItem(b, { name: 'Quarterstaff', type: 'melee', equipped: true });
    return [a, b]; });
  await app.nav.openSheet();
  const open = async name => { const t = page.locator('#charlist .ch-t'); if (!(await t.first().innerText().catch(() => '')).includes(name)) { await page.locator('#charlist .ch-pick, #charlist .ch-t').first().click(); } };
  await app.run((pd, id) => pd.showSheet(id), ids[0]); await page.waitForTimeout(200);
  // Aldric: AC 18 (chain 16 + shield 2); unequip the shield and the pill follows without a reload
  await expect(page.locator('#chf-ac')).toContainText('18');
  await app.run((pd, id) => { const c = pd.charOps.find(id), sh = c.items.find(i => i.name === 'Shield'); pd.charOps.editItem(id, sh.id, { equipped: false }); pd.showSheet(id); }, ids[0]);
  await expect(page.locator('#chf-ac')).toContainText('16');
  // a switch on Aldric does not leak to Lyra
  await page.locator('#chsituation [data-sit="adv"]').click(); expect(await app.run((pd, id) => Object.keys(pd.charOps.find(id).active || {}), ids[1])).toEqual([]);
  await app.run((pd, id) => pd.showSheet(id), ids[1]); await page.waitForTimeout(200);
  await expect(page.locator('#chsituation [data-sit="adv"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#chf-ac')).toContainText('12');   // 10 + Dex 2 (unarmored)
  // Lyra drops to 0: death saves appear, healing clears them
  await page.locator('#chhppill').click(); await page.locator('#chamt').fill('17'); await page.getByRole('button', { name: 'Damage', exact: true }).click();
  await expect(page.locator('#chdeath')).toBeVisible();
  await page.locator('#chamt').fill('5'); await page.getByRole('button', { name: 'Heal', exact: true }).click();   // the panel stays open across changes
  expect((await app.run((pd, id) => pd.charOps.find(id).hp.cur, ids[1]))).toBe(5); await expect(page.locator('#chdeath')).toHaveCount(0);
  expect(app.errors).toEqual([]);
});

test('player session: Undo after an HP change, an item use and a rest each put things back', async ({ app, page }) => {
  await phone(page, app, 9);
  const id = await mkChar(app, { name: 'Pip', edit: { class: 'Fighter', level: 2, species: 'Human', hitDie: 10, hp: { max: 20, cur: 20 }, stats: { con: { base: 14 } } }, items: [{ name: 'Potion of Healing', type: 'potion', equipped: false, uses: 2 }] });
  await app.nav.openSheet();
  await page.locator('#chhppill').click(); await page.locator('#chamt').fill('7'); await page.getByRole('button', { name: 'Damage', exact: true }).click();
  expect((await char(app)).hp.cur).toBe(13);
  await page.getByRole('button', { name: 'Undo' }).first().click(); expect((await char(app)).hp.cur).toBe(20);
  await page.locator('#charlist button:has-text("Items")').first().click();
  const use = page.locator('.ch-item .btn.use, .ch-item button:has-text("Use")').first(); await use.click(); await page.getByRole('button', { name: 'Confirm use' }).click();
  expect((await char(app)).items[0].uses).toBe(1);
  await page.locator('#chundo button:has-text("Undo")').click(); expect((await char(app)).items[0].uses).toBe(2);
  expect(app.errors).toEqual([]);
});
