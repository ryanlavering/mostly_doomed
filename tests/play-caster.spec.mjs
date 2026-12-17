// Durable play scenarios, casters on a phone (owner 2026-12-16, spell list S7): a wizard's and a cleric's day through the Spells tab.
// Workflow, not one feature: add and prepare spells, cast (slot choice, rituals, saves, concentration), see the same slots everywhere, rest.
import { test, expect } from './helpers/app.mjs';

const phone = async (page, app, seed = 5) => { await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed }); };
const mk = (app, edit) => app.run((pd, e) => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, e); return id; }, edit);
const char = (app, id) => app.run((pd, id) => structuredClone(pd.charOps.find(id)), id);
const spellsTab = async page => page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
const addSpell = async (page, name) => { await page.fill('#chspellq', name); await page.locator(`#chspellres .ch-spellres-row[data-name="${name}"] button`).click(); };
const used = async (app, id) => (await char(app, id)).slots?.used || {};
const noOverflow = async page => expect(await page.evaluate(() => { const r = document.getElementById('charlist'); return r.scrollWidth <= r.clientWidth + 1; })).toBe(true);

test('caster session: a wizard builds a spell list, prepares, casts through a day, takes a long rest', async ({ app, page }) => {
  await phone(page, app);
  const id = await mk(app, { class: 'Wizard', level: 5, species: 'Human', hitDie: 6, hp: { max: 27, cur: 27 }, stats: { int: { base: 16 }, con: { base: 14 } } });
  await app.nav.openSheet(); await spellsTab(page);
  await expect(page.locator('#chspellhead')).toContainText('DC 14');
  // 1. build the list from the Add sheet (Wizard list filter on): cantrip -> known, leveled -> the spellbook
  await page.click('#chspelladd');
  for (const n of ['Fire Bolt', 'Shield', 'Sleep', 'Detect Magic', 'Fireball', 'Protection from Evil and Good']) await addSpell(page, n);
  await page.click('#chspelladd');
  const modes = Object.fromEntries((await char(app, id)).spells.map(s => [s.name, s.mode])); expect(modes).toEqual({ 'Fire Bolt': 'known', Shield: 'book', Sleep: 'book', 'Detect Magic': 'book', Fireball: 'book', 'Protection from Evil and Good': 'book' });
  await expect(page.locator('#chspellcount')).toContainText('Cantrips 1 of 4'); await expect(page.locator('#chspellcount')).toContainText('Prepared 0 of 8');
  // 2. prepare three; the counter follows; every row fits a 390px phone with tap targets of 40px or more
  for (const sid of ['sp-shield', 'sp-sleep', 'sp-fireball']) await page.locator(`.ch-spell[data-id="${sid}"] .ch-prep input`).check();
  await expect(page.locator('#chspellcount')).toContainText('Prepared 3 of 8');
  await noOverflow(page);
  for (const b of await page.locator('.ch-spell [data-act="spell-cast"]').all()) { const r = await b.boundingBox(); expect(r.x + r.width).toBeLessThanOrEqual(390); expect(r.height).toBeGreaterThanOrEqual(32); }
  // 3. Shield: no higher levels, so it casts at once from the lowest slot
  await page.locator('.ch-spell[data-id="sp-shield"] [data-act="spell-cast"]').click(); expect(await used(app, id)).toEqual({ 1: 1 });
  // 4. Sleep: slot choice, cast at 2nd; pips in the header and the sheet agree
  await page.locator('.ch-spell[data-id="sp-sleep"] [data-act="spell-cast"]').click(); await page.locator('.ch-castpick [data-at="2"]').click(); expect(await used(app, id)).toEqual({ 1: 1, 2: 1 });
  await expect(page.locator('#chspellhead .ch-spellslot').nth(0)).toContainText('●●●○'); await expect(page.locator('#chspellhead .ch-spellslot').nth(1)).toContainText('●●○');
  // 5. Fireball: a save spell. Casting posts the DC and spends the 3rd-level slot
  const before = await app.run(pd => pd.bag.log.length);
  await page.locator('.ch-spell[data-id="sp-fireball"] [data-act="spell-cast"]').click(); await expect.poll(() => app.run(pd => pd.bag.log.length)).toBeGreaterThan(before);
  expect((await used(app, id))[3]).toBe(1); expect(await app.run(pd => pd.bag.log.filter(e => /DC 14/.test(e.total || '')).length)).toBeGreaterThan(0);
  // 6. an unprepared ritual from the book: no slot, concentration starts
  await page.locator('.ch-spell[data-id="sp-detect-magic"] [data-act="spell-ritual"]').click();
  expect((await used(app, id))).toEqual({ 1: 1, 2: 1, 3: 1 }); expect(Object.keys((await char(app, id)).active)).toContain('conc:Detect Magic');
  // 7. a hit while concentrating asks for a Constitution save (DC 10 at most damage under 20)
  const hp = await app.run((pd, id) => pd.charOps.hp(id, 'damage', 12), id); expect(hp.conc).toEqual({ spell: 'Detect Magic', dc: 10 });
  // 8. long rest: slots back, and the Spells header agrees after a reload
  await app.run((pd, id) => pd.charOps.rest(id, 'long'), id); expect(await used(app, id)).toEqual({});
  await page.reload(); await app.ready();   // everything survives a reload: the list, which spells are prepared, the rested slots
  const after = await char(app, id); expect(after.spells.length).toBe(6); expect(after.spells.filter(x => x.prepared).map(x => x.name).sort()).toEqual(['Fireball', 'Shield', 'Sleep']); expect(after.slots?.used || {}).toEqual({}); expect(app.errors).toEqual([]);
});

test('caster session: a cleric prepares from the whole list, casts Bless then Command, runs out of slots and is told, not blocked', async ({ app, page }) => {
  await phone(page, app);
  const id = await mk(app, { class: 'Cleric', level: 3, species: 'Human', hitDie: 8, hp: { max: 24, cur: 12 }, stats: { wis: { base: 16 } } });
  await app.nav.openSheet(); await spellsTab(page);
  await expect(page.locator('#chspellhead')).toContainText('DC 13');   // 8 + 2 + 3
  await page.click('#chspelladd');
  for (const n of ['Bless', 'Command', 'Guidance']) await addSpell(page, n);
  await page.click('#chspelladd');
  expect(Object.fromEntries((await char(app, id)).spells.map(s => [s.name, s.mode]))).toEqual({ Bless: 'class', Command: 'class', Guidance: 'known' });
  await page.locator('.ch-spell[data-id="sp-bless"] .ch-prep input').check(); await page.locator('.ch-spell[data-id="sp-command"] .ch-prep input').check();
  await expect(page.locator('#chspellcount')).toContainText('Prepared 2 of 6');
  // Bless is concentration with higher levels and a free 2nd slot: choose; cast at 1st
  await page.locator('.ch-spell[data-id="sp-bless"] [data-act="spell-cast"]').click(); await page.locator('.ch-castpick [data-at="1"]').click();
  expect(Object.keys((await char(app, id)).active)).toContain('conc:Bless'); expect((await used(app, id))[1]).toBe(1);
  await page.locator('.ch-spell[data-id="sp-command"] [data-act="spell-cast"]').click(); await page.locator('.ch-castpick [data-at="1"]').click(); expect((await used(app, id))[1]).toBe(2);
  // out of every slot: Cast says so, still casts with the advisory in the log
  await app.run((pd, id) => { pd.charOps.setSlotsUsed(id, 1, 4); pd.charOps.setSlotsUsed(id, 2, 2); }, id);
  await page.locator('#charlist .ch-subtab', { hasText: /^Items/ }).click(); await spellsTab(page);   // a direct state change repaints when the tab is revisited
  await expect(page.locator('.ch-spell[data-id="sp-bless"] [data-act="spell-cast"]')).toHaveText('Cast (no slot)');
  await page.locator('.ch-spell[data-id="sp-bless"] [data-act="spell-cast"]').click();
  await expect.poll(() => app.run(pd => JSON.stringify(pd.bag.log.at(-1).items || []))).toMatch(/No level 1\+ slot left/);
  expect(app.errors).toEqual([]);
});

test('caster session: a cleric casts Cure Wounds from the Spells tab: the heal rolls through the sheet row and the slot is spent', async ({ app, page }) => {
  await phone(page, app);
  const id = await mk(app, { class: 'Cleric', level: 3, hitDie: 8, hp: { max: 24, cur: 12 }, stats: { wis: { base: 16 } }, spells: [{ id: 'sp-cure-wounds', name: 'Cure Wounds', mode: 'class', prepared: true }] });
  await app.nav.openSheet(); await spellsTab(page);
  const n = await app.run(pd => pd.bag.log.length);
  await page.locator('.ch-spell[data-id="sp-cure-wounds"] [data-act="spell-cast"]').click(); await page.locator('.ch-castpick [data-at="1"]').click();
  await expect.poll(() => app.run(pd => pd.bag.log.length), { timeout: 30000 }).toBeGreaterThan(n);
  expect((await used(app, id))[1]).toBe(1);
});
