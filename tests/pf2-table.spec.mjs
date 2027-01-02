// MD-127: the second edition can be chosen in New game, and a person plays a turn by its rules: three actions counted down, a harder second Strike, no Dodge or bonus action to press.
import { readFileSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { TABLE_RULES } from '../src/rulesets/index.js';
import { NOTICE } from '../src/rulesets/pf2/notice.js';
import { legalActions, likeliest } from '../src/table/palette.js';
import { pickAttack } from '../src/table/attack.js';
import { edgeText } from '../src/table/stance.js';
import { attacksOf } from '../src/hooks.js';
import { newCharacter } from '../src/characters.js';
import { classesFor } from '../src/table/party.js';
import { PF2_SHEET, CLASSES } from '../src/rulesets/pf2/sheet.js';

const T = TABLE_RULES.pf2.turn, F = TABLE_RULES['5e'].turn;
const spend = n => { let u = T.unspent(); while (n--) u = T.take(u, 'action', true); return u; };
const scene = (rules, acts) => ({ rules, cards: { p: { card: { cid: 'a', name: 'Ada', speed: 25, hp: { cur: 20, max: 20 } } } }, pos: { 'c:a': { x: 1, y: 1 }, 'm:Rat 1': { x: 2, y: 1 }, 'c:b': { x: 5, y: 5 } }, use: {}, dying: {}, loot: [], reacted: {}, mode: {}, enc: { phase: 'combat', round: 1, turn: 0, order: ['c:a', 'm:Rat 1'], acts: acts ? { 'c:a': acts } : {}, down: {}, stance: {} } });
const pd = { bag: { characters: [{ id: 'a', name: 'Ada', hp: { cur: 20, max: 20 } }] }, attacksOf: () => [{ key: 'atk:s', label: 'Sword attack', reach: 5, bonus: 9, damageKey: 'dmg:s' }] };
test('@quick MD-127: what is left of a turn is said the way of the rules', () => {
  expect([0, 1, 2, 3].map(n => T.left(spend(n)))).toEqual([['3 actions'], ['2 actions'], ['1 action'], []]);
  expect([F.left({}), F.left({ action: true, more: 1 }), F.left({ action: true, bonus: true })]).toEqual([['Action', 'Bonus action'], ['1 more attack', 'Bonus action'], []]);
});
test('@quick MD-127: only what these rules have is offered; 5e keeps all of its own', () => {
  const ids = g => legalActions(g, 'c:a', pd).map(a => a.id), two = ids(scene('pf2'));
  expect(two).toEqual(expect.arrayContaining(['attack', 'dash'])); for (const no of ['disengage', 'dodge', 'help', 'hide', 'ready', 'offhand']) expect(two, no).not.toContain(no);
  expect(ids(scene('5e'))).toEqual(expect.arrayContaining(['attack', 'dash', 'disengage', 'dodge', 'help:m:Rat 1', 'hide', 'ready']));
  const all = legalActions(scene('pf2', spend(3)), 'c:a', pd); expect(all.find(a => a.id === 'attack')).toMatchObject({ ok: false, why: 'Your three actions are used.' }); expect(likeliest(all).map(a => a.id)).not.toContain('attack');
  expect(legalActions(scene('pf2', spend(1)), 'c:a', pd).find(a => a.id === 'attack')).toMatchObject({ ok: true, label: 'Attack again' });
});
test('@quick MD-127: the strip knows what a further Strike loses; help is a number, not a second die', () => {
  expect([0, 1, 2].map(n => pickAttack(scene('pf2', spend(n)), 'c:a', pd).less)).toEqual([0, -5, -10]); expect(pickAttack(scene('5e'), 'c:a', pd).less).toBe(0);
  const C = TABLE_RULES.pf2.check, e = (adv, dis) => ({ adv, dis }); expect([edgeText(e(['B is off-guard'], []), C), edgeText(e([], ['A is frightened']), C), edgeText(e(['x'], ['y']), C), edgeText(e([], []), C)]).toEqual(['+2: B is off-guard', '−2: A is frightened', 'x, y: even', '']);
  expect(edgeText(e(['B is prone'], []), TABLE_RULES['5e'].check)).toBe('advantage: B is prone');
});
test('@quick MD-127: a fist and a dagger are agile, a longsword is not: the second Strike loses 4, or 5', () => {
  const of = name => { const c = { ...newCharacter('x', 'pf2'), id: 'x', class: 'Fighter', items: name ? [{ id: 'w', name, type: 'melee', equipped: true }] : [] }; return attacksOf(c)[0]; };
  expect([of(''), of('Dagger'), of('Longsword')].map(a => [a.label, T.strikePenalty(1, a.agile)])).toEqual([['Fist attack', -4], ['Dagger attack', -4], ['Longsword attack', -5]]);
});
test('@quick MD-141: four random heroes are one of each class, whatever was rolled; 5e keeps what it rolled', () => {
  let n = 1; const rng = () => (n = n * 48271 % 2147483647) / 2147483647; for (let i = 0; i < 40; i++) expect(classesFor('pf2', [], 4, rng).sort()).toEqual(['Cleric', 'Fighter', 'Rogue', 'Wizard']);
  const seen = new Set(); for (let i = 0; i < 40; i++) classesFor('5e', [], 4, rng).forEach(c => seen.add(c)); expect(seen.size).toBeGreaterThan(8);
});
test('@quick MD-127: the words the licence asks for are the same on About and in NOTICE.md', () => {
  const file = readFileSync(new URL('../NOTICE.md', import.meta.url), 'utf8').split('## Second-edition rules (ORC)')[1].trim().replace(/`/g, '').split(/\n\n+/); expect(NOTICE).toEqual(file); expect(NOTICE.join(' ')).toContain('TX 9-307-067');
  expect((PF2_SHEET.notRolled || []).every(c => Object.hasOwn(CLASSES, c))).toBe(true);
});

for (const width of [390, 320]) test(`MD-127: New game with these rules, and a turn by hand, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' });
  const flat = async () => expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0), over = page.locator('.gflow'), strip = page.locator('#tabledrawer');
  await page.getByRole('button', { name: 'About', exact: true }).click(); await expect(over).toContainText('TX 9-307-067'); await expect(over).toContainText('Linda Zayas-Palmer'); await flat(); await over.getByRole('button', { name: '‹ Back' }).click();
  await page.locator('.startscreen').getByRole('button', { name: /New game/ }).click(); await expect(over.getByLabel('Rules')).toHaveValue('5e'); await expect(over.locator('.gftrial')).toBeHidden();
  await over.getByLabel('Rules').selectOption('pf2'); await expect(over.locator('.gftrial')).toContainText('An early trial'); await flat(); await over.getByRole('button', { name: /Just me/ }).click();
  await page.getByRole('button', { name: 'Fill with random heroes' }).click(); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).length === 4);
  const seen = await page.evaluate(() => window.__pd.bag.characters.filter(c => c.temporary).map(c => [c.system, c.class])); expect(seen.every(([s, c]) => s === 'pf2' && ['Fighter', 'Rogue', 'Cleric', 'Wizard'].includes(c)) && seen.some(([, c]) => c === 'Wizard'), JSON.stringify(seen)).toBe(true);
  await page.getByRole('button', { name: 'Play them yourself' }).first().click();
  const key = await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, g = () => t.view().game, me = Object.values(g().cards).find(c => !c.bot), k = 'c:' + me.card.cid;
    for (const [id, c] of Object.entries(g().cards)) if (c !== me && c.seat) t.submit('g/unseat', { id }); localStorage.setItem('md.table.automon', '0'); window.__pd.charOps.edit(me.card.cid, { items: [{ id: 'w', name: 'Longsword', type: 'melee', equipped: true }] });
    window.__pd.bag.init = { rows: [{ name: 'Zombie Brute 1', ac: 15, hp: { cur: 500, max: 500 } }] };
    t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' }); t.submit('g/place', { key: k, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Zombie Brute 1', x: 5, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: k, total: 25 }, { key: 'm:Zombie Brute 1', total: 3 }] }); return k; });
  await page.evaluate(() => import('/src/table/sheets.js').then(m => m.homeSheets()));
  const used = () => page.evaluate(k => ((window.__pdTable.view().game.enc.acts || {})[k] || {}).used || 0, key);
  await expect(strip).toContainText('3 actions'); await strip.getByRole('button', { name: /^Move to it/ }).click(); await expect.poll(used).toBe(1); await expect(strip).toContainText('2 actions'); await flat();
  const hit = strip.getByRole('button', { name: /^Attack Zombie/ }); await hit.click(); await expect.poll(used, { timeout: 20000 }).toBe(2);
  await expect(strip).toContainText("1 action"); await expect(strip.locator(".nowtext")).toContainText(/\(-[45]: Strike 2 this turn\)/); await page.screenshot({ path: `test-results/shots/pf2-strike2-${width}.png` });   // an agile weapon loses 4
  await strip.getByRole('button', { name: 'More…' }).click(); const more = strip.locator('[data-palette]'); await expect(more).toContainText('Actions'); await expect(more).toContainText('Stride again'); for (const no of ['Dodge', 'Disengage', 'Bonus action', 'Hide']) await expect(more).not.toContainText(no); await flat();
});
