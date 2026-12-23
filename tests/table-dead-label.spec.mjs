// PD-434: a dead character's name carries a label wherever it is printed; the living and the monsters do not.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';
import { deadTag, DEAD_WORDS } from '../src/table/dead.js';
import { nameOf } from '../src/table/now.js';
import { initials } from '../src/table/initials.js';
import { iconFor, CLASS_ICONS } from '../src/table/classicon.js';
import { CLASS_RULES } from '../src/characters.js';

test('@quick every class has its own icon, the dead a skull, and a made-up class none', () => {
  expect(Object.keys(CLASS_ICONS).sort()).toEqual(Object.keys(CLASS_RULES).sort()); expect(new Set(Object.values(CLASS_ICONS)).size).toBe(Object.keys(CLASS_ICONS).length);
  expect([iconFor('fighter'), iconFor('Fighter', true), iconFor('Chef'), iconFor(null), iconFor('Chef', true)]).toEqual(['⚔️', '💀', '', '', '💀']);
});

test('@quick only the dead are labelled, with a word that stays the same, and the token letters do not change', () => {
  const g = { cards: { u: { card: { cid: 'a', name: 'Wick' } } }, dying: { 'c:a': { st: 'dying' } } };
  expect(nameOf(g, 'c:a')).toBe('Wick');
  g.dying['c:a'].st = 'dead';
  const tag = deadTag(g, 'c:a'); expect(DEAD_WORDS.map(w => ` (${w})`)).toContain(tag); expect(deadTag(g, 'c:a')).toBe(tag);
  expect(nameOf(g, 'c:a')).toBe('Wick' + tag); expect(nameOf(g, 'm:Orc 1')).toBe('Orc 1'); expect(initials(nameOf(g, 'c:a'))).toBe('WI');
});

test('the party list and the fight list show it on a player\'s phone', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  const icon = b.locator('#tabledrawer .iconed', { hasText: 'Thorn' }).first().locator('.cicon'); await expect(icon).toHaveText('⚔️');   // PD-443
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/down', { key: 'c:thorn', dead: true }); });
  await until(b, () => ((window.__pdTable.view().game.dying || {})['c:thorn'] || {}).st === 'dead');
  const tag = await b.evaluate(async () => (await import('/src/table/dead.js')).deadTag(window.__pdTable.view().game, 'c:thorn'));
  await expect(b.locator('#tabledrawer')).toContainText('Thorn' + tag);
  await expect(icon).toHaveText('💀');
});
