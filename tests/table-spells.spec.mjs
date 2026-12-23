// PD-413: spells in the palette: what is ready, what it costs, whom it reaches; the slot and the action go when it is cast, saves and damage follow on one card.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, on, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { spellsOf } from '../src/spellcast.js';
import { spellTargets, spellWhy, diceAt, originOk } from '../src/table/spells.js';
import { legalActions, likeliest } from '../src/table/palette.js';
import { pickAttack } from '../src/table/attack.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';

const find = l => n => l.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null, ref = { weapon: find(P.weapons), spell: find(P.spells), armor: find(P.armor) };
const caster = (cls, level, names, o = {}) => ({ system: '5e', level, class: cls, stats: { int: { base: 16 }, wis: { base: 16 }, cha: { base: 16 } }, items: [], spells: names.map((name, i) => ({ id: 's' + i, name, mode: 'known' })), ...o });
const by = l => Object.fromEntries(l.map(s => [s.name, s]));
let n = 0; const red = (g, k, d, a = 'p1') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight({ orcX = 6, wall = false } = {}) {
  const m = makeMap(40, 6); if (wall) for (let y = 0; y < 6; y++) setKind(m, 4, y, 's'); let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(m), label: 'T' }, 'dm');
  for (const [cid, name, a, y] of [['a', 'Vex', 'p1', 1], ['b', 'Pia', 'p2', 2]]) { g = red(g, 'g/card', { card: { cid, name, hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, a); g = red(g, 'g/place', { key: 'c:' + cid, x: 1, y }, 'dm'); }
  g = red(g, 'g/place', { key: 'm:Orc 1', x: orcX, y: 1 }, 'dm'); g = red(g, 'g/enc', {}, 'dm'); return red(g, 'g/init', { rolls: ['c:a', 'c:b', 'm:Orc 1'].map((key, i) => ({ key, total: 20 - i })) }, 'dm');
}

test('@quick what is ready to cast is read from the sheet and the spell text', () => {
  const w = by(spellsOf(caster('Wizard', 5, ['Fire Bolt', 'Magic Missile', 'Burning Hands', 'Thunderwave', 'Hold Person', 'Fireball', 'Shield', 'Misty Step', 'Mage Armor', 'Alarm', 'Light']), ref));
  expect(w['Fire Bolt']).toMatchObject({ kind: 'attack', key: 'satk:s0', level: 0 }); expect(w['Magic Missile']).toMatchObject({ kind: 'sure', dmg: '3d4+3', slots: [1, 2, 3] }); expect(w['Burning Hands']).toMatchObject({ kind: 'area', shape: 'cone', size: 15, range: 0, save: 'dex', dc: 14, dmg: '3d6', type: 'fire', half: true });
  expect(w.Thunderwave).toMatchObject({ dmg: '2d8', type: 'thunder', half: true }); expect(w['Hold Person']).toMatchObject({ kind: 'save', save: 'wis', conc: true, range: 60, slots: [2, 3] }); expect(w['Hold Person'].dmg).toBeUndefined(); expect(w['Misty Step']).toMatchObject({ time: 'bonus', kind: 'other' }); expect(w['Mage Armor'].kind).toBe('other'); expect(w.Light.kind).toBe('other');
  expect(w.Shield).toBeUndefined(); expect(w.Alarm).toBeUndefined();   // a reaction; a minute to cast
  const c = by(spellsOf(caster('Cleric', 5, ['Sacred Flame', 'Cure Wounds', 'Healing Word', 'Bless'], { active: { 'conc:Bless': true }, slots: { used: { 1: 4 } } }), ref));
  expect(c['Sacred Flame']).toMatchObject({ kind: 'save', dmg: '2d8', type: 'radiant', half: false }); expect(c['Cure Wounds']).toMatchObject({ kind: 'heal', dice: '1d8+3', range: 5, slots: [2, 3] }); expect(c['Healing Word']).toMatchObject({ kind: 'heal', dice: '1d4+3', time: 'bonus', range: 60 }); expect(c.Bless.ends).toBe('Bless');
  const book = caster('Wizard', 1, ['Sleep']); book.spells[0].mode = 'book'; expect(spellsOf(book, ref)).toEqual([]); book.spells[0].prepared = true; expect(spellsOf(book, ref).length).toBe(1);
});

test('@quick a higher slot adds dice, and an area starts within reach', () => {
  const w = by(spellsOf(caster('Wizard', 5, ['Magic Missile', 'Burning Hands', 'Fireball']), ref)); expect(diceAt('3d4+3', w['Magic Missile'], 3)).toBe('5d4+5'); expect(diceAt('3d6', w['Burning Hands'], 2)).toBe('4d6'); expect(diceAt('8d6', w.Fireball, 3)).toBe('8d6');
  const p = { x: 2, y: 2, sz: 1 }; expect(originOk(p, w['Burning Hands'], 3, 3)).toBe(true); expect(originOk(p, w['Burning Hands'], 4, 3)).toBe(false); expect(originOk(p, w.Fireball, 33, 2)).toBe(true); expect(originOk(p, w.Fireball, 34, 2)).toBe(false);
});

test('@quick targets: healing reaches friends and the fallen, a save spell foes in range and in sight', () => {
  const heal = { kind: 'heal', range: 60, level: 1, slots: [1], time: 'action' }, hold = { kind: 'save', range: 60, level: 2, slots: [2], time: 'action' }; let g = fight();
  expect(spellTargets(g, 'c:a', heal).map(x => x.k)).toEqual(['c:a', 'c:b']); expect(spellTargets(g, 'c:a', hold)).toEqual([{ k: 'm:Orc 1', d: 25 }]); expect(spellTargets(fight({ orcX: 20 }), 'c:a', hold)).toEqual([]); expect(spellWhy(fight({ wall: true }), 'c:a', hold)).toMatch(/No clear line/); expect(spellWhy(fight({ orcX: 20 }), 'c:a', hold)).toBe('Nobody within 60 ft.');
  g = red(g, 'g/down', { key: 'c:b' }, 'dm'); expect(spellTargets(g, 'c:a', heal).map(x => x.k)).toContain('c:b'); g = { ...g, dying: { 'c:b': { s: 0, f: 3, st: 'dead' } } }; expect(spellTargets(g, 'c:a', heal).map(x => x.k)).toEqual(['c:a']);
  expect(spellWhy(g, 'c:a', { ...hold, slots: [] })).toBe('No level 2 slot left.'); expect(spellWhy(g, 'c:a', { ...hold, innate: 2, left: 0 })).toMatch(/long rest/);
});

test('@quick the turn: one action, one bonus action, and only a cantrip beside a bonus action spell; the table is told', () => {
  const cast = (g, name, level, time = 'action', o = {}, a) => red(g, 'g/cast', { key: 'c:a', name, level, time, ...o }, a), g = fight();
  const one = cast(g, 'Bless', 1); expect(one.enc.acts['c:a']).toMatchObject({ action: true, leveled: true }); expect(one.elog.at(-1)).toBe('Vex casts Bless (level 1 slot).'); expect(cast(one, 'Light', 0)).toBe(one); expect(cast(one, 'Healing Word', 1, 'bonus')).toBe(one);
  const word = cast(g, 'Healing Word', 1, 'bonus', { on: 'c:b', heal: 5 }); expect(word.elog.at(-1)).toBe('Vex casts Healing Word on Pia (level 1 slot): 5 HP healed.'); expect(cast(word, 'Cure Wounds', 1)).toBe(word); expect(cast(word, 'Fire Bolt', 0).enc.acts['c:a'].action).toBe(true);
  expect(cast(g, 'Bless', 1, 'action', {}, 'p2')).toBe(g); expect(red(g, 'g/cast', { key: 'c:b', name: 'Bless', level: 1 }, 'p2')).toBe(g);   // somebody else's character, or turn
  const bolt = { key: 'satk:g', label: 'Guiding Bolt spell attack', ranged: true, range: 120, slot: 1, damageKey: 'sdmg:g', bonus: 6 }, pd = { bag: { characters: [] }, attacksOf: () => [bolt] }; expect(pickAttack(g, 'c:a', pd).why).toBeUndefined(); expect(pickAttack(word, 'c:a', pd).why).toBeTruthy();
});

test('@quick a spell on one target makes a card for that target only; its damage is rolled once, by the caster or the DM', () => {
  let g = red(fight(), 'g/tpl', { by: 'c:a', shape: 'cube', x: 1, y: 2, dir: 0, size: 5, spell: 'Sacred Flame', save: 'dex', dc: 13, on: 'm:Orc 1', dmg: '1d8', type: 'radiant' }); const x = g.tpl[0]; expect(x).toMatchObject({ hits: ['m:Orc 1'], dmg: '1d8', half: false });
  expect(red(g, 'g/tpldmg', { id: x.id, n: 5 }, 'p2')).toBe(g); g = red(g, 'g/tpldmg', { id: x.id, n: 5 }); expect(g.tpl[0].n).toBe(5); expect(red(g, 'g/tpldmg', { id: x.id, n: 8 })).toBe(g); expect(g.elog.at(-1)).toBe('Sacred Flame: 5 radiant damage rolled (1d8).');
  expect(red(fight(), 'g/tpl', { by: 'c:a', shape: 'cube', x: 1, y: 2, size: 5, dmg: 'lots', type: 'fire' }).tpl[0].dmg).toBeUndefined();
});

test('@quick the palette lists spells with their cost, puts healing first for someone down, and says why one cannot be cast', () => {
  const list = spellsOf(caster('Cleric', 1, ['Cure Wounds', 'Healing Word', 'Bless']), ref), pd = { bag: { characters: [{ id: 'a', hp: { cur: 9, max: 9 } }] }, attacksOf: () => [], spellsOf: () => list }; let g = fight();
  const of = g => Object.fromEntries(legalActions(g, 'c:a', pd).filter(a => a.group === 'spell').map(a => [a.label, a])); expect(of(g)['Healing Word']).toMatchObject({ ok: true, hint: 'level 1, bonus action' }); expect(of(g).Bless.hint).toBe('level 1, concentration');
  g = red(g, 'g/down', { key: 'c:b' }, 'dm'); expect(likeliest(legalActions(g, 'c:a', pd)).map(a => a.label)).toEqual(expect.arrayContaining(['Cure Wounds', 'Healing Word']));
  expect(of(red(g, 'g/cast', { key: 'c:a', name: 'Healing Word', level: 1, time: 'bonus' })).Bless.why).toMatch(/only a cantrip/);
});

test('on a phone: heal yourself with a chosen slot, Sacred Flame to applied damage, Burning Hands aimed on the map', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const pd = window.__pd, t = window.__pdTable; pd.charOps.edit(c, { class: 'Cleric', level: 3, items: [], traits: [], slots: undefined, hp: { max: 40, cur: 10 }, spells: ['Sacred Flame', 'Cure Wounds', 'Bless', 'Burning Hands'].map((name, i) => ({ id: 'z' + i, name, mode: 'known' })) });
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', total: 1, kind: 'monster', hp: { cur: 60, max: 60 }, ac: 13 }] };
    t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 2 }); t.submit('g/enc', {}); }, cid);
  const turn = () => expect(async () => { const [k, u] = await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a[0] === 'm') t.submit('g/endturn', {}); return [a, e && e.acts[a]]; }); expect(k).toBe('c:' + cid); expect(u || {}).toEqual({}); }).toPass({ timeout: 30000 });
  const d = page.locator('#tabledrawer'), strip = d.locator('[data-now]'), pal = page.locator('#tabledrawer [data-palette]'), more = strip.getByRole('button', { name: 'More…' }), last = d.locator('[data-log]'), told = words => expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.join('|'))).toMatch(words), hp = () => page.evaluate(c => window.__pd.charOps.find(c).hp.cur, cid), slots = () => page.evaluate(c => (window.__pd.charOps.find(c).slots || {}).used || {}, cid), orc = () => page.evaluate(() => window.__pd.bag.init.rows.find(r => r.name === 'Orc 1').hp.cur);
  const inside = async () => { expect(await strip.evaluate(x => [...x.querySelectorAll('button, select, input')].filter(q => { const r = q.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 1); }).map(q => q.textContent))).toEqual([]); expect(await d.evaluate(x => x.scrollWidth - x.clientWidth)).toBeLessThanOrEqual(1); };
  await turn(); await more.click(); await pal.locator('[data-group="spell"]').scrollIntoViewIfNeeded(); await expect(pal.locator('[data-group="spell"] button')).toHaveCount(4); await inside(); await page.screenshot({ path: 'test-results/shots/pd413-spells.png' });
  await pal.getByRole('button', { name: /^Cure Wounds/ }).click(); await expect(pal).toContainText('heals 1d8'); await pal.getByLabel('Spell slot').selectOption('2'); await expect(pal).toContainText('heals 2d8'); await inside(); await page.screenshot({ path: 'test-results/shots/pd413-cast-form.png' });
  await pal.getByRole('button', { name: 'Cast (2nd level)' }).click(); await expect(last).toContainText('heals themselves'); await told('casts Cure Wounds on themselves (level 2 slot)'); expect(await slots()).toEqual({ 2: 1 }); await expect.poll(hp).toBeGreaterThan(10);
  await strip.getByRole('button', { name: 'End turn' }).click(); await turn();
  await more.click(); await pal.getByRole('button', { name: /^Sacred Flame/ }).click(); await pal.getByRole('button', { name: 'Cast', exact: true }).click(); const card = d.locator('[data-key^="tpl:"]'); await expect(card).toContainText('Sacred Flame on Orc 1');
  await card.getByRole('button', { name: 'Roll 1d8 radiant' }).click(); await expect(card.getByRole('button', { name: /^Apply \d radiant/ })).toBeDisabled(); await expect(() => card.scrollIntoViewIfNeeded()).toPass(); await page.screenshot({ path: 'test-results/shots/pd413-spell-card.png' });
  const was = await orc(); await card.getByRole('button', { name: 'Failed' }).click(); await card.getByRole('button', { name: /^Apply \d radiant/ }).click(); await expect(card).toHaveCount(0); expect(await orc()).toBeLessThan(was); await told(/Sacred Flame: Orc 1 \d+ damage/); await expect(last.locator('.ev[data-kind="burn"], .ev[data-kind="save"]').first()).toContainText(/Orc 1.*−\d/s);
  await strip.getByRole('button', { name: 'End turn' }).click(); await turn();
  await more.click(); await pal.getByRole('button', { name: /^Burning Hands/ }).click(); await pal.getByRole('button', { name: 'Aim it on the map' }).click(); const form = d.locator('[data-spellform]'); await expect(form).toContainText('15 ft cone'); expect(await slots()).toEqual({ 2: 1 });   // nothing spent while aiming
  const cv = d.locator('canvas[data-map]'); await cv.click(await on(cv, { x: 1 * 40 + 20, y: 5 * 40 })); await expect(form).not.toContainText('Hits Orc 1');   // one tap points it: down the map, away from the orc
  await cv.click(await on(cv, { x: 8 * 40, y: 1 * 40 + 20 })); await expect(form).toContainText('Hits Orc 1.'); await expect(() => form.scrollIntoViewIfNeeded()).toPass(); await page.screenshot({ path: 'test-results/shots/pd413-aim.png' });
  const hurt = await orc(); await form.getByRole('button', { name: 'Cast', exact: true }).click(); await expect.poll(orc).toBeLessThan(hurt); await expect(card).toHaveCount(0); expect(await slots()).toEqual({ 1: 1, 2: 1 }); await expect(last).toContainText(/Orc 1.*−\d/s); await told('casts Burning Hands (level 1 slot)'); await told(/Burning Hands: \d+ fire damage rolled \(3d6\)/);   // PD-465: the one tap does the rest
});
