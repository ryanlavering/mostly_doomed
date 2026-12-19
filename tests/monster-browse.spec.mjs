// PD-336: browse the monster tables by CR band and kind, add in one tap.
import { test, expect } from '@playwright/test';
import { test as utest, expect as uexpect } from './helpers/app.mjs';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { normalizePack } from '../src/packs.js';
import { crValue, browse, kinds, family, BANDS } from '../src/monsterbrowse.js';

const packs = [normalizePack(PACK_SRD51).pack];

test('@quick crValue reads fractions; family folds subtypes; bands filter and sort easiest first', () => {
  expect(crValue('1/4')).toBe(0.25); expect(crValue('10')).toBe(10); expect(crValue('')).toBe(0);
  expect(family('humanoid (goblinoid)')).toBe('humanoid'); expect(family('swarm of Tiny beasts')).toBe('swarm');
  const minions = browse(packs, { band: 'minion', limit: 500 });
  expect(minions.length).toBeGreaterThan(20); expect(minions.every(h => h.cr <= 0.5)).toBe(true);
  expect(minions.map(h => h.cr)).toEqual([...minions.map(h => h.cr)].sort((a, b) => a - b));
  expect(minions.some(h => h.monster.name === 'Goblin')).toBe(true);
  const dragons = browse(packs, { kind: 'dragon', limit: 500 }); expect(dragons.length).toBeGreaterThan(10); expect(dragons.every(h => family(h.monster.type) === 'dragon')).toBe(true);
  expect(browse(packs, { q: 'gobl' }).map(h => h.monster.name)).toContain('Goblin');
  expect(browse(packs, { limit: 5 })).toHaveLength(5); expect(kinds(packs)).toContain('undead'); expect(BANDS[0].id).toBe('all');
});

utest('tracker: Browse, filter to Minions and Humanoid, add three Goblins in one tap each; rows remember the pack', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen'); await page.click('#librowse');
  await page.locator('#libpanel select[aria-label="Challenge band"]').selectOption('minion');
  await page.locator('#libpanel select[aria-label="Monster kind"]').selectOption('humanoid');
  await page.fill('#libpanel input[aria-label="How many to add"]', '3');
  await uexpect(page.locator('#libpanel [data-addmonster="Goblin"]')).toContainText('CR 1/4 · AC 15 · HP 7');
  await page.screenshot({ path: 'test-results/shots/monster-browse.png' });
  await page.click('#libpanel [data-addmonster="Goblin"]');
  const rows = await app.run(pd => pd.bag.init.rows);
  uexpect(rows.map(r => r.name)).toEqual(expect.arrayContaining(['Goblin 1', 'Goblin 2', 'Goblin 3'])); uexpect(rows[0].pk).toEqual({ p: 'srd-5.1', n: 'Goblin' }); uexpect(rows[0].hp).toEqual({ max: 7, cur: 7 });
  await uexpect(page.locator('#libpanel [role="status"]')).toContainText('Added 3 Goblin');
  await page.screenshot({ path: 'test-results/shots/monster-browse-added.png' });
});
