// Owner, 2026-12-23: bots put on better armor and take up better weapons when they find them.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, justMe } from './helpers/table.mjs';
import { betterGear, gearWords } from '../src/gear.js';
import { scrub } from '../src/table/events.js';
import { parseLoot } from '../src/table/loot.js';
import { bodyLoot } from '../src/table/bodyloot.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';

const find = l => n => l.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null, ref = { weapon: find(P.weapons), armor: find(P.armor), spell: find(P.spells) };
const who = (cls, { str = 10, dex = 10 } = {}, use = [], found) => { const it = (label, id, equipped) => ({ id, equipped, ...parseLoot(label).item }); return { id: 'x', system: '5e', class: cls, level: 1, stats: { str: { base: str }, dex: { base: dex } }, items: [...use.map((u, i) => it(u, 'u' + i, true)), it(found, 'new', false)] }; };
const better = (...a) => { const r = betterGear(who(...a), ref, 'new'); return r && [r.off, r.ac]; };

test('@quick better armor is put on; not when it is worse, not trained with, or too heavy', () => {
  expect(better('Fighter', { str: 16, dex: 12 }, ['a leather armor'], 'a chain mail')).toEqual([['Leather Armor'], [12, 16]]);
  expect(better('Fighter', { str: 16, dex: 12 }, ['a chain mail'], 'a leather armor')).toBe(null); expect(better('Fighter', { str: 10, dex: 12 }, ['a leather armor'], 'a chain mail')).toBe(null); expect(better('Wizard', {}, [], 'a chain shirt')).toBe(null);
  expect(better('Rogue', { dex: 18 }, ['a leather armor'], 'a studded leather armor')).toEqual([['Leather Armor'], [15, 16]]);
  expect(better('Cleric', {}, ['a mace'], 'a shield')).toEqual([[], [10, 12]]); expect(better('Cleric', {}, ['a mace', 'a shield'], 'a +1 shield')).toEqual([['Shield'], [12, 13]]); expect(better('Fighter', { str: 16 }, ['a greatsword'], 'a shield')).toBe(null);
});
test('@quick a better weapon is taken up in place of the one like it; hands, training and Sneak Attack count', () => {
  const off = (...a) => { const r = better(...a); return r && r[0]; };
  expect(off('Fighter', { str: 16 }, ['a shortsword'], 'a longsword')).toEqual(['Shortsword']); expect(off('Fighter', { str: 16 }, ['a longsword'], 'a shortsword')).toBe(null); expect(off('Fighter', { str: 16 }, ['a longsword'], 'a silvered longsword')).toBe(null);
  expect(off('Fighter', { str: 16 }, ['a longsword'], 'a +1 longsword')).toEqual(['Longsword']); expect(off('Fighter', { str: 16 }, ['a longsword', 'a shield'], 'a greatsword')).toBe(null);   // the shield stays
  expect(off('Rogue', { str: 16, dex: 16 }, ['a dagger'], 'a longsword')).toBe(null); expect(off('Rogue', { dex: 16 }, ['a dagger'], 'a rapier')).toEqual(['Dagger']); expect(off('Wizard', { str: 14 }, ['a dagger'], 'a greataxe')).toBe(null);
  expect(off('Fighter', { str: 10, dex: 16 }, ['a longbow'], 'a greataxe')).toBe(null); expect(off('Fighter', { dex: 16 }, ['a shortbow'], 'a longbow')).toEqual(['Shortbow']);
  expect(off('Fighter', { str: 16 }, [], 'a mace')).toEqual([]);
});
test('@quick what armored foes wear can be found on them, and becomes armor the rules know', () => {
  let n = 1; const rng = () => (n = (n * 16807) % 2147483647) / 2147483647, all = new Set(); for (const m of P.monsters) for (let i = 0; i < 40; i++) for (const f of bodyLoot(m, rng).found) all.add(f);
  const worn = [...all].map(f => [f, parseLoot(f).item]).filter(([f, i]) => i && (i.type === 'armor' || i.type === 'shield')); expect(worn.length).toBeGreaterThan(5);
  for (const [f, i] of worn) expect(ref.armor(i.name) || ref.armor(i.name.replace(/ armor$/i, '')), f).toBeTruthy();
});
test('a bot that finds better armor wears it, says so in the log, and a character you play is left alone', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page); await randomIntoParty(page);
  await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.cards).length === 2); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const [a, b] = await page.evaluate(() => { const t = window.__pdTable, o = window.__pd.charOps, ids = Object.values(t.view().game.cards).map(c => c.card.cid);
    ids.forEach((c, i) => { const r = o.edit(c, { class: i ? 'Wizard' : 'Fighter', subclass: undefined, ac: undefined, stats: { ...o.find(c).stats, str: { base: 16 }, dex: { base: 10 } }, items: [] }); if (!r.ok) throw new Error(r.errors.join()); t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 + i }); }); window.__pd.save(); return ids; });
  const take = (label, by) => page.evaluate(([label, by]) => { const t = window.__pdTable; t.submit('g/loot', { id: 'r' + label.length, x: 2, y: 1, label }); t.submit('g/take', { id: 'r' + label.length, key: 'c:' + by }); }, [label, by]);
  const has = cid => page.evaluate(c => window.__pd.charOps.find(c).items.map(i => [i.name, !!i.equipped]), cid);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  await take('a chain mail', b);   // the wizard finds it: it goes to the fighter, who puts it on
  await expect.poll(() => has(a), { timeout: 15000 }).toEqual([['Chain Mail', true]]); expect(await has(b)).toEqual([]);
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__pdTable.view().game.elog))).toMatch(/hands Chain Mail to .*puts on Chain Mail \(armor class 10 to 17\)/);   // 16, and the Defense style it chose by itself (MD-55)
  await page.evaluate(c => window.__pdTable.submit('g/autoplay', { cid: c, on: false }), a); await take('a longsword', a); await expect.poll(() => has(a)).toEqual([['Chain Mail', true], ['Longsword', false]]); await page.waitForTimeout(2500); expect((await has(a))[1][1]).toBe(false);
});

test('@quick what a hero puts on keeps its numbers in the log; a monster\'s AC still never gets there (MD-248)', () => {
  const w = gearWords('+2 Shield', { what: 'armor', ac: [16, 18], off: [] }); expect(scrub(w)).toBe('puts on +2 Shield (armor class 16 to 18)'); expect(scrub('Orc has AC 13')).toBe('Orc has');
});
