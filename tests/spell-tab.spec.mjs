// v5.0 spell list S2 (PD-320): the Spells sub-tab: grouped by level, counters, unfolded pack text, prepare box, link to Items.
import { test, expect } from './helpers/app.mjs';

const make = (app, patch) => app.run((pd, patch) => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, patch); return id; }, patch);

test('a wizard sees a Spells tab: levels, counters, spell text, prepare box that persists, link to Items', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Wizard', level: 3, stats: { int: { base: 16 } }, spells: [{ id: 'sp-fire-bolt', name: 'Fire Bolt', mode: 'known' }, { id: 'sp-shield', name: 'Shield', mode: 'book' }, { id: 'sp-fireball', name: 'Fireball', mode: 'book', prepared: true }, { id: 'sp-find-familiar', name: 'Find Familiar', mode: 'book' }] });
  await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  await expect(page.locator('#chspellhead')).toContainText('DC 13');
  await expect(page.locator('.ch-spellgrp h4')).toHaveText(['Cantrips', '1st level', '3rd level']);
  await expect(page.locator('#chspellcount')).toContainText('Cantrips 1 of 3'); await expect(page.locator('#chspellcount')).toContainText('Prepared 1 of 6');
  await page.locator('.ch-spell[data-id="sp-fireball"] .ch-spellname').click();
  await expect(page.locator('.ch-spelltext')).toContainText(/8d6/);
  await page.locator('.ch-spell[data-id="sp-shield"] .ch-prep input').check();
  await expect(page.locator('#chspellcount')).toContainText('Prepared 2 of 6');
  expect(await app.run((pd, id) => pd.charOps.find(id).spells.find(s => s.id === 'sp-shield').prepared, id)).toBe(true);
  await page.locator('#chspellfoot button').click(); await expect(page.locator('#chitemadd')).toBeVisible();
});

test('a fighter has no Spells tab', async ({ app, page }) => {
  await app.open({ seed: 3 });
  await make(app, { class: 'Fighter', level: 3 }); await app.nav.openSheet();
  await expect(page.locator('#charlist .ch-subtab', { hasText: /^Spells/ })).toHaveCount(0);
});
test('a spell item on an older sheet shows in the list', async ({ app, page }) => {
  await app.open({ seed: 3 });
  await make(app, { class: 'Wizard', level: 1, items: [{ id: 'i1', name: 'Magic Missile', type: 'generic', uses: null, equipped: false }] });
  await app.nav.openSheet(); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  await expect(page.locator('.ch-spell[data-id="i1"]')).toContainText('Magic Missile');
});
