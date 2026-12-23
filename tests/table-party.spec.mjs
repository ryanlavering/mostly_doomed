// PD-451: a Just me party. Tick bag characters, fill up to four with temporary ones, keep the survivors.
import { test, expect } from './helpers/app.mjs';
import { openMore, until, createMap, openSheet, closeSheet, fullAuto } from './helpers/table.mjs';
import { pickClasses, partyLevel, overFor, ROLES } from '../src/table/party.js';
import { quickCharacter, arrayForClass } from '../src/creator.js';
import { normalizeCharacter, spellLimits, CLASS_RULES } from '../src/characters.js';

const rngOf = seed => { let a = seed; return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; };
const role = c => Object.keys(ROLES).find(r => ROLES[r].includes(c));

test('@quick newcomers fill the missing jobs without doubling a class', () => {
  for (let s = 1; s <= 40; s++) {
    const four = pickClasses([], 4, rngOf(s)); expect(four.map(role)).toEqual(['front', 'healer', 'arcane', 'skill']);
    const rest = pickClasses(['Wizard', 'Cleric'], 2, rngOf(s)); expect(rest.map(role)).toEqual(['front', 'skill']);
    const many = pickClasses(['Fighter'], 7, rngOf(s)); expect(new Set([...many, 'Fighter']).size).toBe(8);
  }
  expect(pickClasses([], 0)).toEqual([]);
  expect([partyLevel([]), partyLevel([5]), partyLevel([1, 5]), partyLevel([2, 7, 3])]).toEqual([1, 5, 1, 3]);
});

test('@quick a newcomer of any class and level is a whole, valid sheet with gear and spells', () => {
  for (const cls of Object.keys(CLASS_RULES)) for (const level of [1, 3, 5, 12]) {
    const { patch } = quickCharacter(rngOf(level + cls.length), { class: cls, level, scores: arrayForClass(cls) }), r = normalizeCharacter({ id: 'x', system: '5e', ...patch });
    expect(r.dropped, `${cls} ${level}`).toEqual([]);
    expect([patch.level, patch.class]).toEqual([level, cls]);
    expect(patch.hp.cur).toBe(patch.hp.max); expect(patch.hp.max).toBeGreaterThanOrEqual(level * 3);
    expect(patch.items.length).toBeGreaterThan(0);
    if (spellLimits(r.character) && ['Cleric', 'Wizard', 'Bard'].includes(cls)) expect(patch.spells.length).toBeGreaterThan(1);
  }
  expect(quickCharacter(rngOf(1), { class: 'Fighter', level: 5 }).patch.xp).toBe(6500);
});

test('@quick the survivors card waits for a fight that began after they joined to be over', () => {
  const ch = { id: 'a', temporary: { since: 1 } };
  expect(overFor({ combats: 1, enc: null }, ch)).toBe(false);
  expect(overFor({ combats: 2, enc: { phase: 'combat' } }, ch)).toBe(false);
  expect(overFor({ combats: 2, enc: { phase: 'combat', defeat: true } }, ch)).toBe(true);
  expect(overFor({ combats: 2, enc: { phase: 'free' } }, ch)).toBe(true);
  expect(overFor({ combats: 2, enc: null }, ch)).toBe(true);
  expect(overFor({ combats: 2, enc: null }, { id: 'b' })).toBe(false);
});

test('tick a bag character, fill to four, reload in mid-fight, then keep a survivor', async ({ app, page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=7' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Mira'); o.edit(id, { class: 'Wizard', level: 3, xp: 900, hitDie: 6, hp: { max: 17, cur: 17 } }); });
  const start = async () => { await app.nav.toPlay(); await page.click('#partybtn'); };
  await start(); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click(); await until(page, () => window.__pdTable.view().ready); await fullAuto(page);
  const who = page.locator('#tabledrawer [data-who]'), cards = () => page.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).map(c => c.card));
  await openSheet(page, 'party'); await who.getByLabel('Mira is going').check(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await who.getByLabel('Mira is going').uncheck(); await until(page, () => !Object.keys(window.__pdTable.view().game.cards).length);
  await who.getByLabel('Mira is going').check();
  await who.getByRole('button', { name: 'Fill the party to 4' }).click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  await expect(who.getByRole('button', { name: 'Fill the party to 4' })).toBeDisabled();
  const party = await cards(); expect(party.map(c => c.level)).toEqual([3, 3, 3, 3]); expect(new Set(party.map(c => c.cls)).size).toBe(4);
  const temps = await page.evaluate(() => window.__pd.bag.characters.filter(c => c.temporary).map(c => ({ id: c.id, name: c.name, items: c.items.length })));
  expect(temps.length).toBe(3); expect(temps.every(c => c.items)).toBe(true);
  // not the bag's: not in its file, its list, or Add from my bag
  expect(await page.evaluate(() => window.__pd.bagFileJSON().characters.map(c => c.name))).toEqual(['Mira']);
  await openMore(page, 'party').catch(() => {});
  expect(await page.locator('#tabledrawer [data-bag]').count()).toBe(1);
  await expect(page.locator('#tabledrawer [data-party] .prow', { hasText: 'temporary' })).toHaveCount(3);
  expect(await page.evaluate(() => document.querySelector('#tabledrawer').scrollWidth <= 390)).toBe(true);
  await who.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/party-who-390.png' });

  // hurt one, begin a fight, reload in the middle of it
  await closeSheet(page);
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const [hurt, doomed, third] = temps;
  await page.evaluate(([ids, hurtId]) => { const t = window.__pdTable; window.__pd.charOps.hp(hurtId, 'damage', 2); window.__pd.save();
    ids.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 + i })); t.submit('g/place', { key: 'm:Goblin', x: 8, y: 2 }); t.submit('g/enc', {}); }, [party.map(c => c.cid), hurt.id]);
  await until(page, () => window.__pdTable.view().game.enc.phase === 'combat');
  const before = await page.evaluate(id => window.__pd.bag.characters.find(c => c.id === id), hurt.id);
  await page.reload(); await app.ready(); await start(); await until(page, () => window.__pdTable && window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 4);
  const after = await page.evaluate(id => window.__pd.bag.characters.find(c => c.id === id), hurt.id);
  expect(after.temporary).toEqual(before.temporary); expect(after.items.length).toBe(before.items.length); expect(after.level).toBe(3);
  await expect(page.locator('#tabledrawer [data-survivors]')).toHaveCount(0);

  // one dies, the goblin falls
  await until(page, () => window.__pdTable.view().game.enc.phase === 'combat');
  await page.evaluate(id => window.__pdTable.submit('g/down', { key: 'c:' + id, dead: true }), doomed.id);
  await until(page, () => { const t = window.__pdTable; if (t.view().game.enc.phase !== 'combat') return true; t.submit('g/down', { key: 'm:Goblin' }); return false; });
  const card = page.locator('#tabledrawer [data-survivors]');
  await page.locator('#tabledrawer').getByRole('button', { name: 'Choose who stays' }).click();   // PD-463: the question opens the list as a sheet
  await expect(card.locator('[data-survivor]')).toHaveCount(2); await expect(card.locator(`[data-fallen="${doomed.name}"]`)).toContainText('fallen');
  await expect(card.getByRole('button', { name: `Keep ${doomed.name}` })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/party-survivors-390.png' });
  await page.setViewportSize({ width: 1280, height: 800 }); await page.screenshot({ path: 'test-results/shots/party-survivors-1280.png' });
  await page.reload(); await app.ready(); await start(); await page.locator('#tabledrawer').getByRole('button', { name: 'Choose who stays' }).click(); await expect(card.locator('[data-survivor]')).toHaveCount(2);

  const hp = await page.evaluate(id => window.__pd.bag.characters.find(c => c.id === id).hp, hurt.id);
  await card.getByRole('button', { name: `Keep ${hurt.name}` }).click(); await expect(card.locator('[data-kept]')).toContainText(hurt.name);
  expect(await page.evaluate(() => window.__pd.bagFileJSON().characters.map(c => c.name).sort())).toEqual(['Mira', hurt.name].sort());
  await card.getByRole('button', { name: 'Let the others go' }).click(); await expect(card.locator('[data-let-go]')).toContainText(third.name);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 2);
  await card.getByRole('button', { name: 'Undo' }).click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  await expect(card.getByRole('button', { name: `Keep ${third.name}` })).toBeVisible();
  await card.getByRole('button', { name: 'Let the others go' }).click(); await card.getByRole('button', { name: 'Done' }).click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => window.__pd.bag.characters.map(c => c.name).sort())).toEqual(['Mira', hurt.name].sort());
  expect(await page.evaluate(id => window.__pd.bag.characters.find(c => c.id === id).hp, hurt.id)).toEqual(hp);
});

// The table saved its ops 300 ms late: a page closed at once lost the last moves.
test('a page closed right after a move keeps the move', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready); await page.waitForTimeout(500);
  await page.evaluate(() => { window.__pdTable.submit('g/mode', { pace: 'slow' }); location.reload(); }); await app.ready();
  expect(await page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('game_table/v1')); return JSON.parse(localStorage.getItem(k)).ops.some(o => o.k === 'g/mode'); })).toBe(true);
});
