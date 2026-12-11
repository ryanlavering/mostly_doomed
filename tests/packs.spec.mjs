// Data packs: validation, search, the shipped SRD 5.1 pack, and the tracker's monster search and pack import.
import { test, expect } from '@playwright/test';
import * as P from '../src/packs.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { test as utest, expect as uexpect } from './helpers/app.mjs';

const good = { format: 'pretty-dice-pack', version: 1, id: 'My Pack!', name: 'Mine', license: { name: 'Home brew' }, monsters: [{ name: 'Gribble', ac: 12, hp: 9, initMod: 1, cr: '1/2', attacks: [{ name: 'Stab', toHit: 3, damage: '1d4+1' }, { name: 'Bad', toHit: 3, damage: 'lots' }], evil: '<script>' }] };

test('@quick a pack must be the right format and name its licence; unknown and unsafe fields are dropped', () => {
  expect(P.normalizePack({}).error).toMatch(/pretty-dice-pack/); expect(P.normalizePack({ ...good, version: 9 }).error).toMatch(/version/); expect(P.normalizePack({ ...good, license: undefined }).error).toMatch(/licence/);
  const r = P.normalizePack(good); expect(r.error).toBeUndefined(); expect(r.pack.id).toBe('my-pack'); expect(r.pack.license.redistributable).toBe(false);   // not redistributable unless it says so
  expect(r.pack.monsters[0].evil).toBeUndefined(); expect(r.pack.monsters[0].attacks).toEqual([{ name: 'Stab', kind: '', toHit: 3, damage: '1d4+1' }]);
  expect(P.normalizePack({ ...good, monsters: [{ name: 'x', ac: 99, hp: 1 }, ...good.monsters, ...good.monsters] }).dropped).toEqual(['a monster entry was not valid', 'duplicate monster Gribble']);
});
test('@quick the shipped SRD 5.1 pack is valid, attributed, redistributable and has the known stat blocks', () => {
  const r = P.normalizePack(PACK_SRD51); expect(r.error).toBeUndefined(); expect(r.dropped).toEqual([]);
  expect(r.pack.license).toMatchObject({ name: 'CC-BY-4.0', redistributable: true }); expect(r.pack.license.attribution).toContain('System Reference Document 5.1'); expect(r.pack.license.attribution).toContain('Wizards of the Coast LLC');
  expect(r.pack.monsters.length).toBeGreaterThan(290); expect(r.pack.conditions).toHaveLength(15);
  const g = P.findMonster([r.pack], 'srd-5.1', 'goblin'); expect(g).toMatchObject({ ac: 15, hp: 7, hpDice: '2d6', initMod: 2, cr: '1/4', xp: 50 }); expect(g.attacks[0]).toMatchObject({ name: 'Scimitar', toHit: 4, damage: '1d6+2' });
  expect(P.findMonster([r.pack], 'srd-5.1', 'Hobgoblin')).toMatchObject({ ac: 18, hp: 11 }); expect(P.findMonster([r.pack], 'srd-5.1', 'Owlbear')).toMatchObject({ hp: 59, cr: '3' });
  for (const m of r.pack.monsters) { expect(Math.floor((m.abilities.dex - 10) / 2), m.name).toBe(m.initMod); }   // a parse slip shows up here
});
test('@quick search ranks names that start with the text first; attacks and conditions read back', () => {
  const packs = [P.normalizePack(PACK_SRD51).pack], hits = P.searchMonsters(packs, 'gob').map(h => h.monster.name); expect(hits[0]).toBe('Goblin'); expect(hits).toContain('Hobgoblin');
  expect(P.searchMonsters(packs, '')).toEqual([]); expect(P.attackRolls(P.findMonster(packs, 'srd-5.1', 'Goblin'))[0]).toEqual({ label: 'Scimitar', hit: 'd20+4', dmg: '1d6+2', type: 'slashing' });
  expect(P.conditionRules(packs, 'prone').length).toBeGreaterThan(1); expect(P.conditionRules(packs, 'nonsense')).toBeNull();
});
test('@quick user packs persist in storage, cannot shadow a built-in id, and are bounded', () => {
  const mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }, pack = P.normalizePack(good).pack;
  expect(P.saveUserPack(st, pack, ['srd-5.1']).ok).toBe(true); expect(P.loadUserPacks(st).map(p => p.id)).toEqual(['my-pack']);
  expect(P.saveUserPack(st, { ...pack, id: 'srd-5.1' }, ['srd-5.1']).error).toMatch(/built-in/);
  expect(P.removeUserPack(st, 'my-pack')).toEqual([]); st.setItem('prettydice.packs', 'not json'); expect(P.loadUserPacks(st)).toEqual([]);
});

utest('tracker: search a pack, pick Goblin, add three; the row remembers its source and rolls its attacks', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen');
  await page.fill('#lipacksearch', 'gobl'); await uexpect(page.locator('#logpanel .lires [data-monster]').first()).toContainText('Goblin · CR 1/4 · AC 15 · HP 7');
  await page.click('#logpanel .lires [data-monster="Goblin"]');
  uexpect(await page.inputValue('.liadd input[aria-label="Hit points"]')).toBe('7'); uexpect(await page.inputValue('.liadd input[aria-label="Initiative modifier (rolls d20 + this when Score is empty)"]')).toBe('2');
  await page.fill('.liadd input[aria-label="How many"]', '3'); await page.click('#liaddgo');
  const rows = await app.run(pd => pd.bag.init.rows); uexpect(rows.map(r => r.name)).toEqual(expect.arrayContaining(['Goblin 1', 'Goblin 2', 'Goblin 3'])); uexpect(rows[0].pk).toEqual({ p: 'srd-5.1', n: 'Goblin' });
  await page.click('.liadd .linkbtn:has-text("Done")'); await page.locator('#logpanel .liopenrow').first().click();
  await uexpect(page.locator('.lidatk [data-act="hit"]').first()).toContainText('Scimitar +4');
  const before = await app.run(pd => pd.bag.log.length); await page.locator('.lidatk [data-act="hit"]').first().click();
  const e = await app.run(pd => pd.bag.log.at(-1)); uexpect(e.set).toMatch(/^Goblin \d: Scimitar to hit$/); uexpect(await app.run(pd => pd.bag.log.length)).toBe(before + 1);
});
utest('tracker: the Packs panel shows the licence and attribution; a user pack file imports, shows "stays on this device" when not redistributable, and bad files are refused', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen'); await page.click('#lipacks');
  await uexpect(page.locator('#lipackspanel')).toContainText('CC-BY-4.0'); await uexpect(page.locator('#lipackspanel')).toContainText('Wizards of the Coast LLC');
  await page.setInputFiles('#lipackfile', { name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(good)) });
  await uexpect(page.locator('#lipackspanel')).toContainText('stays on this device'); await uexpect(page.locator('#lipackspanel')).toContainText('Mine');
  await page.fill('#lipacksearch', 'grib'); await uexpect(page.locator('#logpanel .lires [data-monster="Gribble"]')).toBeVisible();
  await page.setInputFiles('#lipackfile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"nope"}') });
  await uexpect(page.locator('#lipackspanel [role="status"]')).toContainText('pretty-dice-pack');
  await page.click('#lipackspanel [data-act="rmpack"]'); await page.fill('#lipacksearch', 'grib'); await uexpect(page.locator('#logpanel .lires [data-monster="Gribble"]')).toHaveCount(0);
});
