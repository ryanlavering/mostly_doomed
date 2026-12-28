// MD-153 (step 7 of docs/design/second-edition.md): the second edition's rests: wounds are treated by whoever is trained in Medicine, and a night gives back a little, not everything. In 5e nothing changes.
import { test, expect } from './helpers/app.mjs';
import { newCharacter } from '../src/characters.js';
import { quickCharacter } from '../src/creator.js';
import { rulesetOf } from '../src/rulesets/index.js';
import { rulesetOfTable } from '../src/rulesets/table.js';
import { PF2_SHEET } from '../src/rulesets/pf2/sheet.js';
import { game } from '../src/table/pd-game.js';
import { takeRest, renderHitDice, tickRest } from '../src/table/restpane.js';
import { care, healerOf } from '../src/table/care.js';
import { hdRng } from '../src/table/hdrng.js';
import { openTable, justMe } from './helpers/table.mjs';

const R = rulesetOfTable({ rules: 'pf2' }).rest, FIVE = rulesetOfTable({}).rest;
/** A table of the DM's own seats; `chars`: {id: {cur, max, med}}. `dice`: faces, each as [sides, n]. */
function world(chars, dice = [], rules = 'pf2') {
  const hp = structuredClone(chars), t = { g: { ...game.init(), dm: 'dm' }, n: 0, emit() {}, view: () => ({ me: 'dm', game: t.g }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); return t.g !== was; } };
  t.submit('g/rules', { id: rules });
  for (const [id, c] of Object.entries(hp)) t.submit('g/seat', { bot: true, card: { cid: id, name: id.toUpperCase(), rules, cls: 'Cleric', level: 1, hp: { cur: c.cur, max: c.max }, ac: 15, speed: 25, conds: [], med: c.med } });
  const pd = { save() {}, charOps: { list: () => Object.keys(hp).map(id => ({ id })), rest() {}, hitDice: id => hp[id] && { name: id.toUpperCase(), die: 0, left: 0, cur: hp[id].cur, max: hp[id].max }, hp: (id, k, n) => { hp[id].cur = Math.max(0, Math.min(hp[id].max, hp[id].cur + (k === 'heal' ? n : -n))); return { ok: true }; } } };
  const left = [...dice]; hdRng.fn = () => { const [s, n] = left.shift() || [2, 1]; return (n - .5) / s; }; care.clear();
  return { t, pd, hp, left, rest: (kind, id, bot) => { t.submit('g/rest', { kind }); return takeRest(t, pd, t.g.rest.id, id, kind, bot); }, log: () => t.g.elog.at(-1) };
}
test.afterEach(() => { hdRng.fn = Math.random; care.clear(); });
const $ = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat() }), find = (n, ok) => !n || typeof n !== 'object' ? null : ok(n) ? n : (n.kids || []).map(k => find(k, ok)).find(Boolean) || null;

test('@quick MD-153: a check against 15: 2d8, 4d8 when it goes very well, 1d8 lost when it goes wrong; once in an hour, twice around a night', () => {
  expect([2, 1, 0, -1].map(R.treatDice)).toEqual([{ dice: '4d8' }, { dice: '2d8' }, null, { dice: '1d8', harm: true }]); expect([R.TREAT_DC, R.treats('short'), R.treats('long'), FIVE.treats('short'), FIVE.treats('long')]).toEqual([15, 1, 2, 0, 0]);
  for (const t of [0, 3600 * 10, 3600 * 20, 3600 * 23.5]) for (const k of ['long', 'short', 'none']) expect(R.ends(t, k)).toBe(FIVE.ends(t, k));
  const of = (face, ...more) => { const w = world({ a: { cur: 10, max: 60 }, b: { cur: 60, max: 60, med: 7 } }, [[20, face], ...more]); w.rest('short', 'a', true); return [w.hp.a.cur, w.log()]; };
  expect(of(8, [8, 3], [8, 5])).toEqual([18, "B treats A's wounds (15 against 15): 8 HP."]); expect(of(7)).toEqual([10, "B treats A's wounds (14 against 15), to no use."]);
  expect(of(18, [8, 1], [8, 2], [8, 3], [8, 4])).toEqual([20, "B treats A's wounds (25 against 15), very well: 10 HP."]); expect(of(1, [8, 6])).toEqual([4, "B treats A's wounds (8 against 15) and makes them worse: 6 HP lost."]);
  const low = world({ a: { cur: 2, max: 60 }, b: { cur: 60, max: 60, med: 7 } }, [[20, 1], [8, 8]]); low.rest('short', 'a', true); expect(low.hp.a.cur, 'never to 0').toBe(1);
});
test('@quick MD-153: the best healer on their feet does it, their own wounds too; without one nobody is treated; a scratch is left alone by bots', () => {
  const w = world({ a: { cur: 10, max: 60, med: 3 }, b: { cur: 60, max: 60, med: 7 }, c: { cur: 0, max: 60, med: 9 } }, [[20, 10], [8, 4], [8, 4]]); expect(healerOf(w.t.g).cid).toBe('b');
  w.t.g = { ...w.t.g, dying: { 'c:b': { s: 0, f: 0, st: 'stable', due: false } } }; expect(healerOf(w.t.g).cid).toBe('a'); w.rest('short', 'a', true); expect(w.log()).toBe('A treats their own wounds (13 against 15), to no use.');
  const none = world({ a: { cur: 10, max: 60 } }); none.rest('short', 'a', true); expect([none.hp.a.cur, none.log()]).toEqual([10, "A takes an hour's rest."]);
  const scratch = world({ a: { cur: 57, max: 60, med: 7 } }); scratch.rest('short', 'a', true); expect(scratch.log()).toBe("A takes an hour's rest.");
  const five = world({ a: { cur: 10, max: 60, med: 7 } }, [], '5e'); five.rest('short', 'a', true); expect([five.hp.a.cur, five.log()]).toEqual([10, 'A takes a short rest.']);
});
test('@quick MD-153: a person is asked, taps for each treatment, and a fight ends the offer', () => {
  const w = world({ a: { cur: 10, max: 60 }, b: { cur: 60, max: 60, med: 7 } }, [[20, 10], [8, 4], [8, 4]]); w.rest('long', 'a', false); expect(w.hp.a.cur).toBe(10);
  const card = () => renderHitDice({ table: w.t, pd: w.pd, $ }), go = () => find(card(), n => n.tag === 'button' && /^Treat wounds/.test(n.kids[0])); expect(go().kids[0]).toBe('Treat wounds (2)'); expect(JSON.stringify(card())).toContain('B, Medicine +7 against 15');
  go().attrs.onclick(); expect(w.hp.a.cur).toBe(18); expect(go().kids[0]).toBe('Treat wounds'); tickRest(w.t, { ...w.t.g, enc: { phase: 'combat' } }, 'dm', true, w.pd); expect(card()).toBeNull();
});
test('@quick MD-153: the table takes such a line only from whoever holds the sheet, with a healer who is there and numbers that can be', () => {
  const w = world({ a: { cur: 10, max: 60 }, b: { cur: 60, max: 60, med: 7 } }), ok = { cid: 'a', by: 'c:b', deg: 1, n: 17, hp: 9 }, send = d => w.t.submit('g/resthd', { ...ok, ...d });
  for (const bad of [{ by: 'c:a' }, { by: 'c:x' }, { by: 5 }, { deg: 3 }, { deg: 0 }, { deg: -1 }, { n: 0 }, { hp: 100 }, { hp: -1 }, { hp: 1.5 }]) expect(send(bad), JSON.stringify(bad)).toBe(false);
  expect(game.reduce(w.t.g, { k: 'g/resthd', d: ok, a: 'p9', s: 99 }, { host: 'dm', isActive: () => true })).toBe(w.t.g); expect(send({})).toBe(true); expect(w.t.g.events.at(-1)).toMatchObject({ k: 'heal', a: 'c:b', t: 'c:a', n: 9 });
  const five = world({ a: { cur: 10, max: 60 }, b: { cur: 60, max: 60, med: 7 } }, [], '5e'); expect(five.t.submit('g/resthd', ok)).toBe(false);
});
test('@quick MD-153: Medicine is on the card only for the trained; a quick cleric is, and never has too many skills; a night is Constitution times level', () => {
  const c = o => ({ ...newCharacter('X', 'pf2'), class: 'Wizard', species: 'Human', level: 3, stats: { str: 10, dex: 10, con: 14, int: 18, wis: 12, cha: 10 }, ...o });
  expect(rulesetOf(c({})).defense(c({}))).not.toHaveProperty('med'); expect(rulesetOf(c({})).defense(c({ proficient: { skills: { medicine: 1 }, saves: [] } })).med).toBe(6);
  expect([PF2_SHEET.nightHp(c({})), PF2_SHEET.nightHp(c({ stats: { ...c({}).stats, con: 8 } }))]).toEqual([6, 3]);
  let s = 7; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 20; i++) { const sk = quickCharacter(rng, { system: 'pf2', class: 'Cleric' }).patch.proficient.skills; expect(sk).toMatchObject({ medicine: 1, religion: 1 }); }
});
test("MD-153: on a phone: a night is not all, the words are these rules' own, and somebody trained heals", async ({ app, page }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  const made = await page.evaluate(async () => {
    const { quickCharacter } = await import('/src/creator.js'), { seatCharacter } = await import('/src/table/party.js'), o = window.__pd.charOps, t = window.__pdTable; t.submit('g/rules', { id: 'pf2' });
    const [cl, f] = ['Cleric', 'Fighter'].map(cls => { const id = o.create(cls, 'pf2'); o.edit(id, quickCharacter(Math.random, { system: 'pf2', class: cls, name: cls }).patch); return id; }), max = o.find(f).hp.max, low = () => o.edit(f, { hp: { max, cur: 1 } });
    low(); const text = o.rest(f, 'long').text, cur = o.find(f).hp.cur; low(); seatCharacter(t, o.find(cl), true); seatCharacter(t, o.find(f), false); return { text, cur, max };
  });
  expect(made.text).toMatch(/^Night's rest: \d+ HP/); expect(made.cur).toBeGreaterThan(1); expect(made.cur).toBeLessThan(made.max);
  await page.evaluate(() => window.__pdTable.submit('g/rest', { kind: 'long' })); const strip = page.locator('#tabledrawer'), row = strip.locator('[data-care]');
  await expect(row).toContainText('against 15'); const b = row.getByRole('button', { name: 'Treat wounds (2)' }); await expect(b).toBeInViewport({ ratio: 1 }); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await page.screenshot({ path: 'test-results/shots/pf2-rest-320.png' }); await b.click();
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.filter(x => /^Cleric treats Fighter's wounds \(\d+ against 15\)/.test(x)).length)).toBe(1); expect(await page.evaluate(() => window.__pdTable.view().game.elog)).toContain("Fighter takes a night's rest.");
});
