// Spell slots and rests (owner 2026-12-12, cards .73 and .74): SRD tables, pips, spend on cast with Undo, short and long rests.
import { test, expect } from './helpers/app.mjs';
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { slotMax, slotsUsed, slotsLeft, slotFor, hitDiceLeft, hasSlots, normalizeCharacter } from '../src/characters.js';
const mk = (o = {}) => ({ id: 'x', name: 'X', level: 5, class: 'Wizard', stats: { con: 14 }, ...o });

nodeTest('@quick slot tables: full, half and pact casters, overrides on top, none for fighters', () => {
  nodeExpect(slotMax(mk())).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
  nodeExpect(slotMax(mk({ level: 20 }))).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
  nodeExpect(slotMax(mk({ class: 'Paladin', level: 1 }))).toEqual(Array(9).fill(0));
  nodeExpect(slotMax(mk({ class: 'Ranger', level: 5 }))).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
  nodeExpect(slotMax(mk({ class: 'Warlock', level: 11 }))).toEqual([0, 0, 0, 0, 3, 0, 0, 0, 0]);
  nodeExpect(hasSlots(mk({ class: 'Fighter' }))).toBe(false);
  nodeExpect(slotMax(mk({ class: 'Fighter', slots: { max: { 1: 2 } } }))[0]).toBe(2);   // a third-caster types them in Edit
  nodeExpect(slotMax(mk({ slots: { max: { 1: 1 } } }))[0]).toBe(1);   // what is typed wins over the table
});

nodeTest('@quick slotFor takes the spell level, else the next level up that has one; used is clamped to max', () => {
  const c = mk({ slots: { used: { 1: 4, 2: 1, 3: 9 } } });
  nodeExpect(slotsUsed(c)).toEqual([4, 1, 2, 0, 0, 0, 0, 0, 0]);
  nodeExpect(slotFor(c, 1)).toBe(2);
  nodeExpect(slotFor(c, 3)).toBe(null);
  nodeExpect(slotFor(mk(), 2)).toBe(2);
  nodeExpect(hitDiceLeft(mk({ hdUsed: 2 }))).toBe(3);
});

nodeTest('@quick bad slots data is dropped one field at a time', () => {
  const r = normalizeCharacter({ id: 'x', name: 'X', slots: { max: { 1: 3, 12: 4, 2: 99 }, used: [1] }, hdUsed: 99 });
  nodeExpect(r.character.slots.max).toEqual({ 1: 3 }); nodeExpect('hdUsed' in r.character).toBe(false); nodeExpect(r.dropped.length).toBeGreaterThanOrEqual(3);
});

test('ops: castSpell spends and upcasts, runs out without blocking, rests restore and log', async ({ app }) => {
  await app.open({ seed: 5 });
  const r = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira');
    o.edit(id, { class: 'Wizard', level: 3, hitDie: 6, stats: { con: { base: 14 } }, hp: { max: 12, cur: 4 }, items: [{ id: 'w1', name: 'Wand charm', type: 'generic', uses: 0, usesMax: 3, recharge: 'long', equipped: false }, { id: 't1', name: 'Torch', type: 'tool', uses: 0, usesMax: 1, recharge: 'short', equipped: false }] });
    const out = {}; out.a = o.castSpell(id, 1, 'Burning Hands'); out.b = o.castSpell(id, 1, 'X'); out.c = o.castSpell(id, 1, 'X'); out.d = o.castSpell(id, 1, 'X'); out.e = o.castSpell(id, 1, 'X');
    out.left = o.find(id).slots.used; out.shortR = o.rest(id, 'short'); out.torch = o.find(id).items.map(i => i.uses);
    out.longR = o.rest(id, 'long'); const c = o.find(id); out.after = { used: c.slots.used, hp: c.hp.cur, items: c.items.map(i => i.uses) };
    out.log = c.log.map(e => e.type + ':' + e.text).filter(t => /slot|rest/.test(t)).length; out.hd = o.spendHitDie(id, 4); out.hp2 = o.find(id).hp.cur; out.hdUsed = o.find(id).hdUsed; return out; });
  expect(r.a).toMatchObject({ level: 1, left: 3, upcast: false }); expect(r.d).toMatchObject({ level: 1, left: 0 }); expect(r.e).toMatchObject({ level: 2, upcast: true });   // four first-level slots, then the fifth cast goes up to level 2
  expect(r.shortR.restored).toEqual(['1 item']); expect(r.torch).toEqual([0, 1]);   // only the short-rest item (the second) comes back
  expect(r.after.used).toEqual({}); expect(r.after.hp).toBe(12); expect(r.after.items).toEqual([3, 1]);
  expect(r.log).toBeGreaterThan(5); expect(r.hd.ok).toBe(true); expect(r.hp2).toBe(12);
});

test('the sheet shows pips; a tap spends and gives back; Long rest restores with an Undo bar', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { class: 'Wizard', level: 1, hp: { max: 8, cur: 3 } }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await expect(page.locator('#chslots .ch-pip')).toHaveCount(2);
  await page.locator('#chslots .ch-pip[data-lv="1"]').first().click();
  await expect(page.locator('#chslots .ch-pip.spent')).toHaveCount(1);
  expect(await app.run((pd, id) => pd.charOps.find(id).slots.used[1], id)).toBe(1);
  await page.locator('#chslots .ch-pip.spent').click();
  await expect(page.locator('#chslots .ch-pip.spent')).toHaveCount(0);
  await page.locator('#chslots .ch-pip').first().click();
  await page.click('#chlong'); await expect(page.locator('#chrestbox')).toBeVisible();
  await page.getByRole('button', { name: 'Take a long rest' }).click();
  await expect(page.locator('#undotoast')).toContainText('Long rest');
  expect(await app.run((pd, id) => pd.charOps.find(id).hp.cur, id)).toBe(8);
  await page.click('#undotoastbtn');
  expect(await app.run((pd, id) => [pd.charOps.find(id).hp.cur, pd.charOps.find(id).slots.used[1]], id)).toEqual([3, 1]);
});

test('rolling a leveled spell row spends a slot with Undo; running out only warns', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { class: 'Wizard', level: 1, hp: { max: 8, cur: 8 } }); o.addItem(id, { name: 'Burning Hands', type: 'generic', uses: null }); return id; });
  const key = await app.run((pd, id) => pd.charOps.find(id).items[0].id, id);
  await app.run((pd, a) => { pd.bag.log.length = 0; return pd.sheetRoll(a.id, 'sdmg:' + a.key, 'quick'); }, { id, key });
  expect(await app.run((pd, id) => pd.charOps.find(id).slots.used[1], id)).toBe(1);
  await expect(page.locator('#undotoast')).toContainText('slot spent');
  await app.run((pd, a) => { pd.sheetRoll(a.id, 'sdmg:' + a.key, 'quick'); pd.sheetRoll(a.id, 'sdmg:' + a.key, 'quick'); }, { id, key });
  const out = await app.run((pd, id) => ({ used: pd.charOps.find(id).slots.used[1], text: pd.bag.log.slice(-1)[0] && JSON.stringify(pd.bag.log.slice(-1)[0]) }), id);
  expect(out.used).toBe(2); expect(out.text).toMatch(/No level 1\+ slot left/);
  await app.run(() => 0);
});

test('Edit: typed slots override the class table; an item can be set to come back on a rest', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hp: { max: 10, cur: 10 } }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await expect(page.locator('#chslots')).toHaveCount(0);   // a fighter has none
  await page.click('#charlist .ch-bar .btn:not(.ch-use)');
  await page.fill('#chsl-1', '2'); await page.locator('.ch-acts:not(.ch-acts-top) .btn.pri').click();
  await expect(page.locator('#chslots .ch-pip')).toHaveCount(2);   // an Eldritch Knight's slots, typed
  await page.click('.ch-subtab[data-sub="items"]'); await page.getByRole('button', { name: /Add item/ }).first().click();
  await page.fill('#chiname', 'Wand of sparks'); await page.uncheck('#chidurable'); await page.fill('#chiuses', '3'); await page.selectOption('#chirecharge', 'long');
  await page.click('#chisave');
  const it = await app.run((pd, id) => pd.charOps.find(id).items[0], id);
  expect(it).toMatchObject({ recharge: 'long', usesMax: 3, uses: 3 });
});

test('movement: species speed, a typed speed wins, conditions add advisory lines (card .72)', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', species: 'Dwarf', hp: { max: 10, cur: 10 } }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await expect(page.locator('#chspeed')).toContainText('25 ft');
  await page.click('#charlist .ch-bar .btn:not(.ch-use)'); await page.fill('#chspeedin', '35'); await page.fill('#chmoves', 'swim 20'); await page.locator('.ch-acts:not(.ch-acts-top) .btn.pri').click();
  await expect(page.locator('#chspeed')).toContainText('35 ft'); await expect(page.locator('#chspeed')).toHaveAttribute('title', /swim 20/);
  await app.run((pd, id) => { pd.charOps.setCondition(id, 'Prone', true); pd.charOps.setCondition(id, 'Grappled', true); }, id);
  await page.click('.ch-bar .ch-back'); await page.click('#charlist .ch-card');
  await expect(page.locator('#chspeedadv')).toContainText('speed is 0'); await expect(page.locator('#chspeedadv')).toContainText('Prone');
});
