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
test('@quick every SRD 5.1 stat block is in the pack except the documented one, with clean names (PD-369)', () => {
  const r = P.normalizePack(PACK_SRD51), packs = [r.pack];
  for (const n of ['Giant Fly', 'Young Black Dragon', 'Young Copper Dragon', 'Gorgon', 'Hell Hound', 'Merrow', 'Ochre Jelly', 'Werebear', 'Werewolf', 'Bandit', 'Bandit Captain', 'Awakened Tree', 'Lizardfolk']) expect(P.findMonster(packs, 'srd-5.1', n), n).toBeTruthy();
  expect(P.findMonster(packs, 'srd-5.1', 'Avatar of Death')).toBeNull();   // left out on purpose: its hit points are half its summoner's, not a number (docs/packs/FORMAT.md)
  expect(P.findMonster(packs, 'srd-5.1', 'Werebear')).toMatchObject({ hp: 135, ac: 10, cr: '5', alignment: 'neutral good', immune: expect.any(Array) });
  expect(P.findMonster(packs, 'srd-5.1', 'Hell Hound').immune).toEqual(['fire']); expect(P.findMonster(packs, 'srd-5.1', 'Ochre Jelly').resist).toEqual(['acid']);
  expect(P.findMonster(packs, 'srd-5.1', 'Giant Fly').cr).toBeUndefined();   // the SRD gives the Giant Fly no Challenge
  expect(P.findMonster(packs, 'srd-5.1', 'Awake ned Tree').name).toBe('Awakened Tree'); expect(P.findMonster(packs, 'srd-5.1', 'Liza rdfolk').name).toBe('Lizardfolk');   // names saved before the fix still resolve
  expect(r.pack.monsters.length).toBe(318);
  for (const m of r.pack.monsters) { expect(m.name, m.name).not.toMatch(/\s{2,}|^\s|\s$/); for (const w of m.name.split(' ').slice(1)) expect(['of', 'the', 'and'].includes(w) || /^[A-Z(]/.test(w), `${m.name}: "${w}" looks like a split word`).toBe(true); }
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
  expect(P.removeUserPack(st, 'my-pack')).toEqual([]); st.setItem('mostlydoomed.packs', 'not json'); expect(P.loadUserPacks(st)).toEqual([]);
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

test('@quick the SRD pack carries spells, weapons, armor, gear and magic items with costs; search filters spells by level and class', () => {
  const pk = P.normalizePack(PACK_SRD51).pack, packs = [pk];
  expect(pk.spells.length).toBeGreaterThan(300); expect(pk.weapons.length).toBeGreaterThan(30); expect(pk.armor).toHaveLength(13); expect(pk.gear.length).toBeGreaterThan(90); expect(pk.magicItems.length).toBeGreaterThan(200);
  expect(P.searchRef(packs, 'spells', 'fireball')[0].entry).toMatchObject({ name: 'Fireball', level: 3, school: 'evocation' });
  expect(P.searchRef(packs, 'spells', 'fire bolt')[0].entry).toMatchObject({ level: 0, range: '120 feet', components: 'V, S' });
  const w3 = P.searchRef(packs, 'spells', '', { level: 3, cls: 'Wizard', limit: 99 }).map(h => h.entry.name); expect(w3).toContain('Fireball'); expect(w3).not.toContain('Cure Wounds');
  expect(P.searchRef(packs, 'armor', 'plate')[0].entry).toMatchObject({ name: 'Plate', cost: '1,500 gp', ac: '18' });
  expect(P.searchRef(packs, 'weapons', 'longbow')[0].entry).toMatchObject({ cost: '50 gp', damage: '1d8' });
  expect(P.searchRef(packs, 'gear', 'rope')[0].entry.cost).toMatch(/gp|sp/);
  expect(P.searchRef(packs, 'magicItems', 'bag of holding')[0].entry.rarity).toBe('uncommon');
  for (const s of pk.spells) { expect(JSON.stringify(s), s.name).not.toMatch(/=====|Compone|System Reference/); expect(s.duration, s.name).toBeTruthy(); }
  // user packs may carry the same sections; bad entries are dropped
  const r = P.normalizePack({ format: 'pretty-dice-pack', version: 1, id: 'x', name: 'X', license: { name: 'mine' }, spells: [{ name: 'Zap', level: 1, school: 'evocation', evil: 1 }, { name: 'Bad', level: 12 }], gear: [{ name: 'Rope', cost: '1 gp' }] });
  expect(r.pack.spells).toEqual([{ name: 'Zap', school: 'evocation', level: 1 }]); expect(r.dropped).toEqual(['a spell entry was not valid']); expect(r.pack.gear[0].cost).toBe('1 gp');
});
utest('tracker: the reference search finds a spell by level, opens its text, and shows armor cost and condition rules', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.nav.openLog();
  await page.click('#logpanel .liopen'); await page.click('#lipacks');
  await page.selectOption('#lireflv', '3'); await page.fill('#lirefq', 'fireb');
  const it = page.locator('#liref [data-ref="Fireball"]'); await uexpect(it).toContainText('Level 3 evocation'); await it.locator('summary').click(); await uexpect(it).toContainText('20-foot-radius');
  await page.selectOption('#lirefsec', 'armor'); await page.fill('#lirefq', 'plate'); await uexpect(page.locator('#liref [data-ref="Plate"]')).toContainText('1,500 gp');
  await page.selectOption('#lirefsec', 'conditions'); await page.fill('#lirefq', 'prone'); await page.locator('#liref [data-ref="Prone"] summary').click(); await uexpect(page.locator('#liref [data-ref="Prone"]')).toContainText('disadvantage');
});

test('@quick pack weapons and spells give sheet rows: weapon attack/damage, spell attack/damage and save DC', async () => {
  const C = await import('../src/characters.js');
  const look = (sec, n) => PACK_SRD51[sec].find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null;
  const ref = { weapon: n => look('weapons', n), spell: n => look('spells', n) };
  const c = C.newCharacter('Tess'); c.class = 'Wizard'; c.stats.str.base = 16; c.stats.int.base = 16;
  c.items = [{ id: 'w', name: 'Longsword', type: 'melee', uses: null, equipped: true }, { id: 'u', name: 'Dagger', type: 'melee', uses: null, equipped: false }, { id: 's', name: 'Fire Bolt', type: 'scroll', uses: 1, equipped: false }, { id: 't', name: 'Scroll of Sacred Flame', type: 'scroll', uses: 1, equipped: false }];
  const rows = C.sheetRolls(c, ref), by = k => rows.find(r => r.key === k);
  expect(by('atk:w').bonus).toBe(3);   /* a Wizard is not trained with a Longsword (slice 5): no proficiency bonus */ expect(by('dmg:w').terms).toEqual([{ count: 1, sides: 8 }]); expect(by('dmg:w').bonus).toBe(3);
  expect(by('atk:u')).toBeUndefined();   // not equipped
  expect(by('satk:s').bonus).toBe(3 + 2); expect(by('sdmg:s').terms).toEqual([{ count: 1, sides: 10 }]);
  expect(by('sdc:t').label).toMatch(/DC 13 \(INT\)/); expect(C.sheetRolls(c).some(r => /^(atk|satk)/.test(r.key))).toBe(false);   // no ref: unchanged
});

utest('tracker: a search with no monster match says so and points to the Packs reference', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen');
  await page.fill('#lipacksearch', 'Magic Missile'); await uexpect(page.locator('#lipacknone')).toContainText('Spells, weapons, items and conditions are searched under Packs');
  await page.fill('#lipacksearch', 'gobl'); await uexpect(page.locator('#lipacknone')).toHaveCount(0);
});

utest('items: Equipped is in the Add item form, labelled per item, and an equipped weapon gets sheet rows', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3 }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist [data-id]').first().click();
  await page.getByRole('tab', { name: /^Items/ }).click(); await page.click('#chitemadd'); await page.fill('#chiname', 'Longsword'); await page.click('#chiform .ch-type[data-t="melee"]'); await page.check('#chiequipped'); await page.click('#chisave');
  await uexpect(page.getByRole('checkbox', { name: 'Equipped Longsword' })).toBeChecked();
  await page.getByRole('tab', { name: 'Sheet' }).click(); await uexpect(page.locator('.ch-sheet .ch-row', { hasText: 'Longsword attack' })).toBeVisible();
});

utest('creator: Fill in by hand carries the typed name, species, class and AC into the Edit form', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.getByRole('button', { name: '+ Add character' }).click();
  await page.fill('#chcrname', 'Pip'); await page.fill('#chcrspecies', 'Halfling'); await page.fill('#chcrclass', 'Rogue'); await page.fill('#chcrac', '14'); await page.click('#chcrhand');
  await uexpect(page.locator('#chname')).toHaveValue('Pip'); await uexpect(page.locator('#chspecies')).toHaveValue('Halfling'); await uexpect(page.locator('#chclass')).toHaveValue('Rogue');
});

test('@quick no monster carries a neighbour\'s attacks (Lizardfolk had the Werebear\'s, Merfolk the Merrow\'s)', async () => {
  const { PACK_SRD51: P } = await import('../src/pack-srd51.js'), names = n => P.monsters.find(m => m.name === n).attacks.map(a => a.name);
  expect(names('Lizardfolk')).toEqual(['Bite', 'Heavy Club', 'Javelin', 'Spiked Shield']); expect(names('Merfolk')).toEqual(['Spear']); expect(names('Assassin')).toEqual(['Shortsword', 'Light Crossbow']); for (const n of ['Adult Black Dragon', 'Adult Copper Dragon']) expect(names(n)).toEqual(['Bite', 'Claw', 'Tail']);
  for (const m of P.monsters) { const a = (m.attacks || []).map(x => x.name); expect(new Set(a).size, `${m.name}: ${a}`).toBe(a.length); }
});
test('@quick PD-390: monsters have the attacks of their own stat block, and whole types', async () => {
  const { PACK_SRD51: P } = await import('../src/pack-srd51.js'), of = n => (P.monsters.find(m => m.name === n).attacks || []).map(a => a.name);
  for (const [n, a] of [['Worg', 'Bite'], ['Basilisk', 'Bite'], ['Gargoyle', 'Bite'], ['Griffon', 'Claws'], ['Cult Fanatic', 'Dagger'], ['Rat', 'Bite']]) expect(of(n), n).toContain(a);
  expect(of('Wererat').some(a => a.startsWith('Hand Crossbow'))).toBe(true);
  expect(of('Weretiger').filter(a => /Wolf|Spear/.test(a))).toEqual([]); expect(of('Harpy')).toEqual(['Claws', 'Club']); expect(P.monsters.flatMap(m => m.attacks || []).filter(a => a.name.startsWith('Actions '))).toEqual([]);
  expect(P.monsters.find(m => m.name === 'Imp')).toMatchObject({ type: 'fiend (devil, shapechanger)', alignment: 'lawful evil' });
});
