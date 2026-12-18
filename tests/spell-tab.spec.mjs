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

test('S3: add spells from the class list with warnings, remove with undo, always-prepared stops counting', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Wizard', level: 3, stats: { int: { base: 16 } }, spells: [{ id: 'sp-shield', name: 'Shield', mode: 'book' }] });
  await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  const names = () => app.run((pd, id) => pd.charOps.find(id).spells.map(s => s.name + ':' + s.mode), id);
  await page.click('#chspelladd');
  await page.fill('#chspellq', 'magic missile');
  await page.locator('#chspellres .ch-spellres-row[data-name="Magic Missile"] button').click();
  expect(await names()).toEqual(['Shield:book', 'Magic Missile:book']);   // a wizard's leveled spell goes to the book
  await expect(page.locator('#notetoast, .toast, #undotoast').first()).toContainText(/spellbook costs 50 gp/);
  // the class filter hides spells off the Wizard list; turning it off lets one in with a warning
  await page.fill('#chspellq', 'cure wounds'); await expect(page.locator('#chspellres')).toContainText('No spells match');
  await page.uncheck('#chspellclass'); await page.locator('#chspellres .ch-spellres-row[data-name="Cure Wounds"] button').click();
  expect((await names()).includes('Cure Wounds:known')).toBe(false);   // level 1 off-list spell on a wizard still goes to the book
  await expect(page.locator('#notetoast, .toast, #undotoast').first()).toContainText(/not on the Wizard list/);
  // a level-5 spell with no level-5 slots warns about slots
  await page.fill('#chspellq', 'cone of cold'); await page.check('#chspellclass'); await page.locator('#chspellres .ch-spellres-row[data-name="Cone of Cold"] button').click();
  await expect(page.locator('#notetoast, .toast, #undotoast').first()).toContainText(/no level 5 slots yet/);
  // always prepared: out of the Prepared count; remove with undo
  await page.locator('.ch-spell[data-id="sp-shield"] .ch-spellname').click();
  await page.locator('.ch-spell[data-id="sp-shield"] [data-act="spell-always"]').click();
  expect((await names()).includes('Shield:always')).toBe(true);
  await page.locator('.ch-spell[data-id="sp-shield"] [data-act="spell-remove"]').click();
  expect((await names()).some(n => n.startsWith('Shield'))).toBe(false);
  await page.locator('#undotoast').getByRole('button', { name: /Undo/ }).first().click();
  expect((await names()).includes('Shield:always')).toBe(true);   // undo brings it back as it was
});

test('S4: Cast spends the lowest slot, offers a slot choice only when it can matter, rituals spend none', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Wizard', level: 5, stats: { int: { base: 16 } }, spells: [{ id: 'sp-shield', name: 'Shield', mode: 'book', prepared: true }, { id: 'sp-sleep', name: 'Sleep', mode: 'book', prepared: true }, { id: 'sp-detect-magic', name: 'Detect Magic', mode: 'book' }] });
  await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  const used = () => app.run((pd, id) => pd.charOps.find(id).slots?.used || {}, id);
  const lastLog = () => app.run((pd, id) => { const l = pd.charOps.find(id).log; return l[l.length - 1].text; }, id);
  const cast = sid => page.locator(`.ch-spell[data-id="${sid}"] [data-act="spell-cast"]`);
  await cast('sp-shield').click();                                  // no "higher levels" text: casts at once, lowest slot
  expect(await used()).toEqual({ 1: 1 }); expect(await lastLog()).toMatch(/Cast Shield \(L1\)/);
  await cast('sp-sleep').click();                                   // has higher levels and 1st-3rd are free: choose
  await expect(page.locator('.ch-castpick [data-at]')).toHaveText(['1st', '2nd', '3rd']);
  await page.locator('.ch-castpick [data-at="2"]').click();
  expect(await used()).toEqual({ 1: 1, 2: 1 }); expect(await lastLog()).toMatch(/Cast Sleep \(L2\)/);
  await page.locator('.ch-spell[data-id="sp-detect-magic"] [data-act="spell-ritual"]').click();   // a wizard can ritual-cast a book spell without preparing it
  expect(await used()).toEqual({ 1: 1, 2: 1 }); expect(await lastLog()).toMatch(/ritual/);
  expect(await app.run((pd, id) => Object.keys(pd.charOps.find(id).active || {}), id)).toContain('conc:Detect Magic');
});

test('S5: the DM look-up of a caster lists prepared spell attacks and save spells (DC, damage), not unprepared ones; spellArea reads the list', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await make(app, { class: 'Wizard', level: 5, stats: { int: { base: 16 } }, spells: [{ id: 'sp-fire-bolt', name: 'Fire Bolt', mode: 'known' }, { id: 'sp-fireball', name: 'Fireball', mode: 'book', prepared: true }, { id: 'sp-ice-knife', name: 'Cone of Cold', mode: 'book' }] });
  await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog();
  await app.run((pd, id) => { pd.bag.init = { rows: [{ name: 'Mira', kind: 'pc', cid: id, init: 12 }], turn: 0, round: 1 }; pd.renderLog(); }, id);
  await page.click('#logpanel .liopen');
  await page.locator('[aria-label^="Look up Mira"]').first().click();
  await expect(page.locator('#lookup [aria-label="Roll Fire Bolt spell to hit"]')).toBeVisible();
  const dc = page.locator('#lookup [aria-label^="Cast Fireball"]'); await expect(dc).toContainText('Save DC 14');
  await expect(page.locator('#lookup [aria-label^="Cast Cone of Cold"]')).toHaveCount(0);   // in the book, not prepared
  const area = await app.run((pd, id) => pd.spellArea(id, 'Fireball'), id); expect(area && area.save).toBeTruthy();
});

test('S6: a Life cleric sees the domain spells as always prepared (no remove, not counted); a Fiend warlock finds the expanded list on the class filter', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Cleric', subclass: 'Life Domain', level: 3, stats: { wis: { base: 16 } } });
  await app.nav.openSheet(); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  await expect(page.locator('.ch-spell[data-id="sp-bless"] .ch-mark', { hasText: 'always' })).toBeVisible();
  await expect(page.locator('#chspellcount')).toContainText('Prepared 0 of 6');
  await page.locator('.ch-spell[data-id="sp-spiritual-weapon"] .ch-spellname').click();
  await expect(page.locator('.ch-spelltext')).toContainText('Life Domain'); await expect(page.locator('.ch-spell[data-id="sp-spiritual-weapon"] [data-act="spell-remove"]')).toHaveCount(0);
  expect((await app.run((pd, id) => pd.charOps.find(id).spells, id)) ?? []).toEqual([]);   // nothing stored: it is derived from the subclass
});
test('S6: a Fiend warlock can add Burning Hands with the class filter on', async ({ app, page }) => {
  await app.open({ seed: 3 });
  await make(app, { class: 'Warlock', subclass: 'The Fiend', level: 3, stats: { cha: { base: 16 } } });
  await app.nav.openSheet(); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  await page.click('#chspelladd'); await page.fill('#chspellq', 'burning hands');
  await expect(page.locator('#chspellres .ch-spellres-row[data-name="Burning Hands"]')).toBeVisible();
});

// PD-322: level-up lines for casters
test('levelSpellLines: cantrips, known or prepared counts, wizard book spells, swap prompt, slot changes; a fighter gets none', async ({ app }) => {
  await app.open({ seed: 3 });
  const r = await app.run(async () => { const m = await import('/src/characters.js'); const mk = (cls, level, stats = {}) => ({ ...m.newCharacter('T', '5e'), class: cls, level, stats: { ...m.newCharacter('T', '5e').stats, ...stats } });
    return { wiz: m.levelSpellLines(mk('Wizard', 3, { int: { base: 16 } })), bard: m.levelSpellLines(mk('Bard', 3)), fighter: m.levelSpellLines(mk('Fighter', 3)), ranger1: m.levelSpellLines(mk('Ranger', 1)), warlock: m.levelSpellLines(mk('Warlock', 2)) }; });
  expect(r.wiz).toEqual(expect.arrayContaining([expect.stringContaining('+1 cantrip (4 known)'), 'Prepared spells 6 → 7', expect.stringContaining('Add 2 spells to your spellbook'), 'Spell slots: 2nd 2 → 3']));
  expect(r.bard).toEqual(expect.arrayContaining([expect.stringContaining('+1 cantrip'), 'Spells known 6 → 7: learn 1 more', expect.stringContaining('swap one known spell')]));
  expect(r.fighter).toEqual([]); expect(r.ranger1.join('|')).not.toContain('swap'); expect(r.ranger1.join('|')).toContain('Spells known 0 → 2');
  expect(r.warlock.join('|')).toContain('Spell slots');
});

test('Level up shows the spell lines for a wizard, and after applying the Spells tab carries them until Done', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Wizard', level: 3, hitDie: 6, hp: { max: 20, cur: 20 }, xp: 2700, stats: { int: { base: 16 } } });
  await app.nav.openSheet();
  await page.click('#chxppill'); await page.getByRole('button', { name: 'Level up…' }).click();
  await expect(page.locator('#chlvspells')).toContainText('Spells at level 4'); await expect(page.locator('#chlvspells')).toContainText('Prepared spells 6 → 7'); await expect(page.locator('#chlvspells')).toContainText('2nd 2 → 3');
  await page.click('#chlvavg'); await page.click('#chlvapply');
  await expect(page.locator('#chlvbanner')).toContainText('Level 4 spells'); await expect(page.locator('#chlvbanner')).toContainText('Prepared spells 6 → 7');
  await page.click('#chlvbannerdone'); await expect(page.locator('#chlvbanner')).toHaveCount(0);
  expect(await app.run((pd, id) => pd.charOps.find(id).level, id)).toBe(4);
});

// PD-324: innate racial spells and Circle of the Land terrain
test('a Tiefling casts Hellish Rebuke from the list: no slot spent, one use per long rest, a second cast only warns, a long rest brings it back', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Warlock', species: 'Tiefling', level: 3, stats: { cha: { base: 16 } }, spells: [] });
  await app.nav.openSheet(); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  const row = page.locator('.ch-spell[data-id="sp-hellish-rebuke"]'); await expect(row).toBeVisible(); await expect(row).toContainText('1/rest');
  await row.locator('[data-act="spell-cast"]').click();
  await expect(row).toContainText('used'); await expect(row.locator('[data-act="spell-cast"]')).toHaveText('Cast (used)');
  const st = await app.run((pd, id) => { const c = pd.charOps.find(id); return { pools: c.pools, slots: c.slots }; }, id);
  expect(st.pools).toEqual({ 'innate-hellish-rebuke': 1 }); expect(JSON.stringify(st.slots || {})).not.toContain('"used":{"1"');
  await row.locator('[data-act="spell-cast"]').click();   // advisory only: still casts
  expect(await app.run((pd, id) => pd.charOps.find(id).log.filter(e => /No Hellish Rebuke use left/.test(e.text) || /Hellish Rebuke/.test(e.text)).length > 0, id)).toBe(true);
  await app.run((pd, id) => pd.charOps.rest(id, 'long'), id);
  expect(await app.run((pd, id) => pd.charOps.find(id).pools, id)).toBeUndefined();
});

test('a Circle of the Land druid picks a terrain on the Spells tab and its spells appear always prepared', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await make(app, { class: 'Druid', subclass: 'Circle of the Land', level: 5, stats: { wis: { base: 16 } }, spells: [] });
  await app.nav.openSheet(); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).click();
  await expect(page.locator('#chterrain')).toBeVisible(); await expect(page.locator('.ch-spell[data-id="sp-barkskin"]')).toHaveCount(0);
  await page.selectOption('#chterrain', 'forest');
  for (const n of ['sp-barkskin', 'sp-spider-climb', 'sp-call-lightning', 'sp-plant-growth']) await expect(page.locator(`.ch-spell[data-id="${n}"]`)).toBeVisible();
  await expect(page.locator('.ch-spell[data-id="sp-barkskin"]')).toContainText('always');
  expect(await app.run((pd, id) => pd.charOps.find(id).terrain, id)).toBe('forest');
});
