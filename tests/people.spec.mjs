// MD-25: people the party meets: made up by role, look and manner (public), with something they want and know (the DM's device only) until they tell it.
import { test, expect } from './helpers/app.mjs';
import * as P from '../src/map/people.js';
import { PLACES } from '../src/map/scenetables.js';
import { mulberry32 } from '../src/rand.js';
import { randomName } from '../src/names.js';
import { makeMap, encode } from '../src/map/grid.js';
import { describeCell } from '../src/map/describe.js';
import { game } from '../src/table/pd-game.js';
import { lookWhy, lookSkill, lookWords } from '../src/table/feats.js';
import { captives, openCell } from '../src/table/encounter.js';
import { featPart, plainFeat } from '../src/map/features.js';
import { randomIntoParty, until, justMe, openSheet, editMap, editView, tool, done } from './helpers/table.mjs';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });

test('@quick every place has its own trades; the same dice give the same person; texts fit; many different ones', () => {
  expect(Object.keys(P.ROLES).sort()).toEqual(PLACES.map(p => p.id).sort()); const abouts = new Set(), bad = [];
  for (const { id: place } of PLACES) for (let s = 1; s <= 30; s++) {
    const make = () => { const r = mulberry32(s * 91 + place.length); return P.person(r, { place, name: randomName(r) }); }, p = make(); expect(make()).toEqual(p); abouts.add(p.about);
    if (p.about.length > 160 || p.wants.length > 120 || p.talk.length > 160 || p.name.length > 36 || typeof p.fights !== 'boolean') bad.push(p);
  }
  expect(bad).toEqual([]); expect(abouts.size).toBeGreaterThan(PLACES.length * 25); expect(P.person(() => 0).name).toBe('A stranger');
});
test('@quick what they tell is true when they tell it: the hidden door, the prize, how many are left, else some talk', () => {
  const m = { ...makeMap(12, 9), secret: ['11,1'], loot: [{ id: 'reward', kind: 'loot', x: 1, y: 8 }], staged: { 'm:Orc 1': {}, 'm:Orc 2': {}, 'c:a': {} } }, p = knows => ({ name: 'Mira', knows, talk: 'Wolves.' });
  expect(P.tells(p('door'), m)).toEqual({ text: 'There is a hidden door in the north-east of this place. Look, there.', door: '11,1' }); expect(P.tells(p('door'), { ...m, secret: [] })).toEqual({ text: 'Wolves.' });
  expect(P.tells(p('prize'), m).text).toContain('in the south-west'); expect(P.tells(p('prize'), { ...m, loot: [{ kind: 'npc', x: 1, y: 1 }] }).text).toBe('Wolves.'); expect(P.tells(p('foes'), m).text).toContain('I counted 2'); expect(P.tells(p('foes'), { ...m, staged: {} }).text).toBe('Wolves.');
  expect(P.whereabouts(m, 6, 4)).toBe('in the middle');
});
test('@quick the DM\'s record is checked when it is read, and a captive on the board carries only what anybody sees', () => {
  const who = { name: 'Mira', wants: 'CANARY', knows: 'door', talk: 'CANARY' }; expect(P.peoplePart({ people: { captive: { ...who, x: 1 }, '<b>': who, no: {}, odd: { ...who, knows: 'all' } } })).toEqual({ people: { captive: who, odd: { ...who, knows: 'talk' } } }); expect(P.peoplePart({})).toEqual({}); expect(P.peoplePart({ people: [who] })).toEqual({});
  const g = red(red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)), label: 'T' }), 'g/loot', { id: 'captive', kind: 'npc', x: 2, y: 2, label: 'Mira (bound captive)', about: 'A cook: muddy.', wants: 'CANARY', awake: true });
  expect(g.loot[0].about).toBe('A cook: muddy.'); expect(JSON.stringify(g)).not.toContain('CANARY'); expect(describeCell({ map: g.map, loot: g.loot }, 2, 2).lines.join()).toContain('A cook: muddy.');
});
test('@quick a person standing about: takes up the square, is talked to with Persuasion, not in a fight; what they want is the DM\'s', () => {
  const own = { id: 'h1', x: 3, y: 3, who: true, name: 'Mira', text: 'A cook: muddy.', dc: 10, wants: 'CANARY', hides: { text: 'CANARY' } }, map = makeMap(10, 10); expect(plainFeat(own, map)).toEqual({ id: 'h1', x: 3, y: 3, who: true, name: 'Mira', text: 'A cook: muddy.' }); expect(featPart({ feats: [own] }, map).feats[0]).toEqual(own);
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(map), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } }, 'pa'); g = red(red(g, 'g/place', { key: 'c:a', x: 2, y: 3 }), 'g/enc'); g = red(g, 'g/feats', { list: [own] });
  expect(JSON.stringify(g)).not.toContain('CANARY'); const f = g.feats[0]; expect(captives(g)).toEqual([{ x: 3, y: 3, sz: 1, hostile: false }]); expect(openCell(g, 3, 3)).toBe(false); expect(lookSkill(g, f)).toBe('persuasion'); expect(lookWords(f)).toBe('Talk to Mira'); expect(lookWhy(g, f, 'c:a')).toBe('');
  expect(lookWhy({ ...g, enc: { ...g.enc, phase: 'combat', order: ['c:a'], turn: 0, round: 1 } }, f, 'c:a')).toBe(null); expect(captives(red(g, 'g/allowset', { feats: 'off' }))).toEqual([]);
  const ask = red(g, 'g/featlook', { id: 'h1', key: 'c:a', total: 12 }, 'pa'), req = ask.feats[0].ask.id; expect(red(ask, 'g/feattold', { id: 'h1', req, text: 'Wolves.' }).events.at(-1).w).toBe('talks to Mira: “Wolves.”'); expect(red(ask, 'g/feattold', { id: 'h1', req }).events.at(-1).w).toBe('talks to Mira: nothing worth hearing');
});

/** One character beside a bound captive who knows of the hidden door at 9,6. */
async function held(app, page, mode) {
  await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async mode => { const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, m = G.makeMap(14, 12), cid = Object.values(t.view().game.cards)[0].card.cid; localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); for (let y = 0; y < 12; y++) G.setKind(m, 9, y, y === 6 ? 'D' : 's');
    t.submit('g/autoplay', { cid, on: false }); M.loadMapRecord(t, { enc: G.encode(m), name: 'Hall', secret: ['9,6'], unrevealed: [] });
    M.hideInScene(t, { loot: [{ id: 'captive', kind: 'npc', x: 3, y: 3, label: 'Mira Vane (bound captive)', about: 'A cook: mud to the waist.', awake: true, hp: { cur: 4, max: 4 } }], people: { captive: { name: 'Mira Vane', wants: 'CANARY-want', knows: 'door', talk: 'CANARY-talk' } } }); window.__k = 'c:' + cid; }, mode);
  await until(page, () => { const g = window.__pdTable.view().game; return (g.map || {}).label === 'Hall' && g.loot.length === 1; });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: window.__k, x: 2, y: 3 }); t.submit('g/enc', {}); });
}
const sent = page => page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d))), door = page => page.evaluate(() => window.__pdTable.view().game.map.cells[6 * 14 + 9]);
const freed = page => page.evaluate(() => window.__pdTable.submit('g/take', { id: 'captive', key: window.__k }));
test('playing alone, a freed captive tells the party what they know, once, and the hidden door opens to everybody', async ({ app, page }) => {
  test.setTimeout(60000); await held(app, page, 'big'); expect(await door(page)).toBe('s'); expect(await sent(page)).not.toMatch(/CANARY|hidden door/); await openSheet(page, 'turns'); await expect(page.locator('#tabledrawer [data-loot="captive"]')).toContainText('mud to the waist'); await expect(page.locator('[data-secret]')).toHaveCount(0);
  await freed(page); await until(page, () => window.__pdTable.view().game.map.cells[6 * 14 + 9] === 'D'); const all = await sent(page); expect(all.match(/Mira Vane tells the party/g)).toHaveLength(1); expect(all).toContain('hidden door in the'); expect(await page.evaluate(() => window.__pdTable.view().game.events.filter(e => e.say).map(e => [e.say.x, e.say.y, e.say.t]))).toEqual([[3, 3, 'Thank you!'], [3, 3, expect.stringContaining('hidden door')]]); await expect(page.locator('.npcword')).toContainText('hidden door');   /* MD-208 */ expect(all).not.toContain('CANARY');
  await page.reload(); await app.ready(); await until(page, () => window.__pdTable.view().ready && window.__pdTable.view().game.found.length === 1); await page.waitForTimeout(1200); expect((await sent(page)).match(/Mira Vane tells the party/g)).toHaveLength(1);
});
test('in Manual the DM reads what they want and know, and says when they tell it', async ({ app, page }) => {
  test.setTimeout(60000); await held(app, page, 'manual'); await openSheet(page, 'turns'); await expect(page.locator('#tabledrawer [data-loot="captive"] [data-secret]')).toContainText('wants CANARY-want'); await freed(page);
  const row = page.locator('#tabledrawer [data-untold="captive"]'); await expect(row).toContainText('hidden door'); expect(await sent(page)).not.toMatch(/CANARY|hidden door/); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); const b = row.getByRole('button', { name: 'Tell the party' }); await expect(async () => { await b.scrollIntoViewIfNeeded({ timeout: 1000 }); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); }).toPass({ timeout: 8000 }); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/people-manual.png` });
  await b.click(); await expect(row).toHaveCount(0); await until(page, () => window.__pdTable.view().game.map.cells[6 * 14 + 9] === 'D'); expect(await sent(page)).toContain('Mira Vane tells the party');
});
test('map editor at 320 px: the DM puts a person down, reads what they know in the list, and the party talks to them', async ({ app, page }) => {
  test.setTimeout(90000); await page.addInitScript(() => { Math.random = () => .7; }); await held(app, page, 'big'); await page.setViewportSize({ width: 320, height: 640 }); await editMap(page); const V = editView(page); await tool(page, 'entry'); await V.getByRole('button', { name: 'Things' }).click(); await V.getByLabel('Thing to put down').selectOption('who'); await page.waitForTimeout(400);
  const at = await page.evaluate(() => { const r = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(); return [r.x + 2.5 * r.width / 14, r.y + 4.5 * r.height / 12]; }); await page.mouse.click(...at); await V.getByRole('button', { name: 'List (1)' }).click();
  await expect(page.getByLabel(/^Wants: /)).toHaveValue(/^to /); const knows = page.getByLabel(/^Knows: /); await knows.fill('CANARY-secret'); await knows.press('Tab'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/people-list.png` }); await V.getByRole('button', { name: 'Close' }).click(); await done(page);
  await until(page, () => window.__pdTable.view().game.feats.length === 1); expect(await sent(page)).not.toContain('CANARY'); const b = page.getByRole('button', { name: /^Talk to / }); await expect(b).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/people-talk.png` }); await b.click(); await expect(page.locator('#tabledrawer')).toContainText('CANARY-secret');
});
