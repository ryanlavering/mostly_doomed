// MD-123: the Book: tap a monster and read about it; look up spells, conditions and gear. A player at somebody else's table reads the words, not the numbers.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, showBoard } from './helpers/table.mjs';
import { loreOf } from '../src/lore.js';
import { statBlock } from '../src/game/book.js';
import { TEXT } from '../src/monster-text.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { BESTIARY } from '../src/rulesets/pf2/bestiary.js';

const mon = n => PACK_SRD51.monsters.find(m => m.name === n), flat = b => JSON.stringify(b);
test('@quick MD-123: every monster has a word about it, and every one of 5e the text of its stat block', () => {
  for (const m of [...PACK_SRD51.monsters, ...BESTIARY]) { expect(loreOf(m.name).length, m.name).toBeGreaterThan(8); expect(loreOf(m.name), m.name).not.toMatch(/\bAC\b|\d+ (HP|hit points)/); }
  for (const m of PACK_SRD51.monsters) { const w = TEXT[m.name]; expect(!!w && (!!w.senses || !!w.actions), m.name).toBe(true); for (const k of ['senses', 'languages', 'skills', 'saves', 'legendaryIntro']) expect((w[k] || '').length, `${m.name}: ${k}`).toBeLessThan(500);   // the giant fly had half the book in its languages
    for (const k of ['traits', 'actions', 'reactions', 'legendary']) for (const [n, s] of w[k] || []) { expect(s.length, `${m.name}: ${n}`).toBeLessThan(1400); expect(s, `${m.name}: ${n}`).not.toMatch(/Reference Document|PAGE|\u00ad|\u2010|Appendix/); } }
  expect([loreOf('Dire Wolf') === loreOf('Wolf'), loreOf('Zombie 2') === loreOf('Zombie'), loreOf('Goblin Warrior') === loreOf('Goblin')]).toEqual([false, true, true]);
});
test('@quick MD-123: a stat block holds what the DM needs, in either rule set', () => {
  const z = flat(statBlock(mon('Zombie'), TEXT.Zombie)); for (const w of ['CR 1/4 (50 XP)', '"8"', '22 (3d8+9)', '16 (+3)', '6 (−2)', 'Undead Fortitude', 'must make a Constitution saving throw', 'Slam', 'poisoned']) expect(z).toContain(w);
  expect(flat(statBlock(mon('Zombie')))).toContain('+3 to hit, reach 5 ft. Hit: 1d6+1 bludgeoning damage.');   // the text did not load: the pack's own numbers
  const p = flat(statBlock(BESTIARY.find(m => m.name === 'Zombie Shambler'))); for (const w of ['level -1', 'Fortitude', 'vitality 5, slashing 5', 'Strikes', 'Jaws']) expect(p).toContain(w);
  expect(flat(statBlock({ ...mon('Zombie'), traits: 'Smells of onions.' }))).toContain('Smells of onions.');
});
const box = p => p.locator('.monbox');
async function tapFoe(p, name) { await showBoard(p); const at = await p.evaluate(k => { const g = window.__pdTable.view().game, c = document.querySelector('#tabledrawer canvas[data-map]'), r = c.getBoundingClientRect(), q = g.pos[k]; return { x: r.left + r.width * (q.x + .5) / g.map.w, y: r.top + r.height * (q.y + .5) / g.map.h }; }, 'm:' + name); await p.mouse.click(at.x, at.y); }
test('MD-123: the DM taps a zombie and reads its stat block; the player reads the words, by the house rule', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'm:Zombie 1', x: 4, y: 2 }); }); await until(b, () => !!window.__pdTable.view().game.pos['m:Zombie 1']);
  await tapFoe(page, 'Zombie 1'); await page.locator('#tabledrawer').getByRole('button', { name: 'Read about Zombie 1' }).click();
  await expect(box(page)).toContainText('A corpse that did not get the message'); await expect(box(page)).toContainText('Undead Fortitude'); await expect(box(page)).toContainText('22 (3d8+9)');
  await box(page).getByRole('button', { name: '‹ Back' }).click(); await expect(box(page)).toHaveCount(0); await expect(page.locator('#tabledrawer canvas[data-map]')).toBeVisible();
  await tapFoe(b, 'Zombie 1'); const read = b.locator('#tabledrawer').getByRole('button', { name: 'Read about Zombie 1' }); await read.click();
  await expect(box(b)).toContainText('A corpse that did not get the message'); await expect(box(b)).toContainText('the DM’s to know'); await expect(box(b)).not.toContainText(/Armour Class|22|Undead Fortitude/); await box(b).getByRole('button', { name: '‹ Back' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { lore: 'all' })); await until(b, () => (window.__pdTable.view().game.allow || {}).lore === 'all'); await tapFoe(b, 'Zombie 1'); if (!await read.isVisible()) await tapFoe(b, 'Zombie 1'); await read.click(); await expect(box(b)).toContainText('Undead Fortitude'); await box(b).getByRole('button', { name: '‹ Back' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { lore: 'none' })); await until(b, () => (window.__pdTable.view().game.allow || {}).lore === 'none'); await expect(read).toHaveCount(0);
});
test('MD-123: from the start screen: search over everything, one kind, and nothing runs off a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await page.goto('/index.html?tablenet=loopback&libs=local'); await page.waitForFunction(() => window.__ready === true && window.__pdTable);
  await page.locator('.startscreen').getByRole('button', { name: 'The Book' }).click(); await box(page).getByLabel('Look up').fill('pro');
  await box(page).locator('[data-entry="Prone"]').click(); await expect(box(page)).toContainText('disadvantage on attack rolls'); await box(page).getByRole('button', { name: '‹ Back' }).click(); await expect(box(page).getByLabel('Look up')).toHaveValue('pro');
  for (const [kind, name, words] of [['Spells', 'Bless', /Concentration/], ['Weapons', 'Longsword', /1d8 slashing/], ['Armour', 'Chain Mail', /16/], ['Magic items', 'Bag of Holding', /uncommon/i], ['Monsters', 'Steam Mephit', /Death Burst/]]) {
    await box(page).getByLabel('Kind').selectOption({ label: kind }); await box(page).getByLabel('Look up').fill(name); await box(page).locator(`[data-entry="${name}" i]`).first().click(); await expect(box(page)).toContainText(words);
    const bad = await page.evaluate(() => { const r = document.querySelector('.monbox .monbody'), l = []; if (r.scrollWidth > r.clientWidth + 1) l.push('sideways'); for (const n of document.querySelectorAll('.monbox *')) { if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14) l.push(n.textContent.slice(0, 20)); if (n.matches('button,select,input') && n.getBoundingClientRect().height < 43.5) l.push('small ' + n.textContent.slice(0, 20)); } return l; }); expect(bad, name).toEqual([]);
    await box(page).getByRole('button', { name: '‹ Back' }).click();
  }
  await box(page).getByLabel('Look up').fill('zzz'); await expect(box(page)).toContainText('Nothing by that name'); await page.keyboard.press('Escape'); await expect(box(page)).toHaveCount(0);
});
