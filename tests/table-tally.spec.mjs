// MD-95: how many maps and fights, and the score sheet when everyone is dead. MD-96: hit point bars wait for the badge. MD-97, MD-99.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { capture, restoreOp } from '../src/table/snapshot.js';
import { encode, makeMap } from '../src/map/grid.js';
import { totals, lasted, cleanTally, tallied } from '../src/table/tally.js';
import { momentOf } from '../src/table/clock.js';
import { epitaph, heroLines, rank } from '../src/table/epitaph.js';
import { partyOver, overWords } from '../src/table/over.js';
import { risen, cheerWords, savedNow, savedWords } from '../src/table/cheer.js';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const map = label => ({ enc: encode(makeMap(12, 6)), label });
function fight() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', map('Crypt, noon, fog')); g = red(g, 'g/clock', { time: 'noon' });
  for (const [cid, name] of [['a', 'Vex Fern'], ['b', 'Ursa']]) g = red(g, 'g/seat', { bot: true, card: { cid, name, hp: { cur: 9, max: 9 }, speed: 30 } });
  for (const [key, x] of [['c:a', 1], ['c:b', 2], ['m:Dire Wolf 1', 3], ['m:Dire Wolf 2', 5]]) g = red(g, 'g/place', { key, x, y: 1 });
  return red(red(g, 'g/enc'), 'g/init', { rolls: ['c:a', 'm:Dire Wolf 1', 'c:b', 'm:Dire Wolf 2'].map((key, i) => ({ key, total: 20 - i })) });
}
const blow = (g, ev) => red(g, 'g/elog', { text: 'x', ev });
test('@quick MD-95: maps, fights, foes, blows and the dead are counted as they happen; the log may forget', () => {
  let g = fight(); expect(tallied(g)).toBe(false); expect(g.tally.from).toBe('Crypt');
  g = blow(g, { k: 'miss', a: 'c:a', t: 'm:Dire Wolf 1' }); g = blow(g, { k: 'crit', a: 'c:a', t: 'm:Dire Wolf 1', n: 14 }); g = red(g, 'g/down', { key: 'm:Dire Wolf 1' });
  expect(g.tally).toMatchObject({ foes: 1, won: 0, big: { nm: 'Vex Fern', n: 14, foe: 'Dire Wolf' }, who: { a: { foes: 1, dmg: 14, crit: 1, miss: 1 } } });
  const snap = JSON.parse(JSON.stringify(capture(g)));
  g = blow(g, { k: 'hit', a: 'm:Dire Wolf 2', t: 'c:b', n: 9 }); g = red(g, 'g/down', { key: 'c:b', dead: true }); expect(g.tally.lost).toEqual([{ cid: 'b', nm: 'Ursa', by: 'Dire Wolf', at: 'Crypt', lv: 1, t: 12 * 3600 }]); expect(g.tally.who.b).toMatchObject({ down: 1, dmg: 0 });
  g = red(g, 'g/down', { key: 'm:Dire Wolf 2', fled: true }); expect(g.enc.phase).toBe('free'); expect(g.tally).toMatchObject({ won: 1, foes: 1, maps: 0 });   // who fled was not beaten
  for (let i = 0; i < 80; i++) g = blow(g, { k: 'talk', w: 'hm' }); const away = red(g, 'g/leave', {}); expect(away.tally).toMatchObject({ maps: 1, won: 1, foes: 1 });
  expect(red(away, 'g/leave', {}).tally.maps, 'nobody on a map: nothing finished').toBe(1);
  const back = red(away, 'g/restore', restoreOp(snap)); expect(back.tally).toMatchObject({ maps: 0, won: 0, lost: [] }); expect(cleanTally({ maps: 'x', lost: [3], who: { a: null } })).toMatchObject({ maps: 0, lost: [{ nm: '' }], who: { a: { foes: 0 } } });
  const { tally: _t, ...old } = snap.pub; expect(red(away, 'g/restore', { pub: old, label: 'old' }).tally.maps, 'a snapshot from before the count').toBe(1);
});
test('@quick MD-95: a lost fight is not won, and one brought back is not among the lost', () => {
  let g = fight(); for (const key of ['c:a', 'c:b']) g = red(g, 'g/down', { key, dead: true }); for (const key of ['m:Dire Wolf 1', 'm:Dire Wolf 2']) g = red(g, 'g/down', { key, fled: true }); expect(g.tally).toMatchObject({ won: 0, foes: 0 }); expect(g.tally.lost).toHaveLength(2); expect(red(g, 'g/leave', {}).tally.maps).toBe(0);
  let h = red(fight(), 'g/down', { key: 'c:b', dead: true }); for (const key of ['m:Dire Wolf 1', 'm:Dire Wolf 2']) h = red(h, 'g/down', { key }); h = red(h, 'g/deus', { cid: 'b' }); expect(h.dying['c:b']).toBeUndefined(); expect(h.tally).toMatchObject({ lost: [], back: 1 });
});
test('@quick MD-95: the story of the party: three to five sentences, the same everywhere, for a short and a long life', () => {
  const T = (maps, o = {}) => ({ tally: { maps, won: maps, ran: 0, foes: maps * 3, back: 0, neu: 0, from: 'Ruined keep', lost: [{ cid: 'b', nm: 'Ursa Major', by: 'Orc', at: 'Crypt' }], who: { a: { nm: 'Vex Fern', foes: 4, dmg: 80, crit: 1, miss: 9, down: 1 } }, big: { nm: 'Vex Fern', n: 17, foe: 'Ogre' }, ...o } });
  for (let m = 0; m < 30; m++) for (const o of [{}, { ran: 2, back: 1 }, { lost: [], who: {}, big: undefined, from: undefined }]) { const g = T(m, o), l = epitaph(g, ['Vex Fern', 'Ursa Major']); expect(l.length).toBeGreaterThanOrEqual(3); expect(l.length).toBeLessThanOrEqual(5); expect(l.join(' ')).not.toMatch(/undefined|NaN|\ba [aeiou]|\b1 (maps|fights|enemies)/); expect(epitaph(g, ['Vex Fern', 'Ursa Major'])).toEqual(l); expect(rank(g)).toBeTruthy(); }
  for (const from of ['A market', 'The Reading of the Will']) for (let m = 0; m < 8; m++) expect(epitaph(T(m, { from }), ['Vex']).join(' '), 'MD-287').not.toMatch(/the (a|the) /i);
  expect(epitaph({}, []).join(' ')).not.toMatch(/undefined/); expect(new Set(Array.from({ length: 20 }, (_, m) => epitaph(T(m), ['Vex'])[0])).size).toBeGreaterThan(2);
  expect(heroLines(T(1, { lost: [{ cid: 'a', nm: 'Vex Fern', by: 'Orc', at: 'Crypt' }] }))).toEqual([{ nm: 'Vex Fern', dead: true, text: 'beat 4 · 80 damage · felled by an Orc (Crypt)' }]);
  expect(totals(T(1)).map(x => x[0])).not.toContain('Fights fled'); expect(lasted({ tally: { t0: 0 }, clock: { t: 90000 } })).toBe('1 day 1 hour');
});
/** The first map is won and left with one of the first two dead, whose place a newcomer took: Ursa and Newt go on. */
function second() {
  let g = red(fight(), 'g/down', { key: 'c:a', dead: true }); for (const key of ['m:Dire Wolf 1', 'm:Dire Wolf 2']) g = red(g, 'g/down', { key });
  g = red(g, 'g/leave', {}); g = red(g, 'g/map', map('Mine, noon, fog')); g = red(g, 'g/seat', { bot: true, card: { cid: 'n', name: 'Newt', hp: { cur: 9, max: 9 }, speed: 30 } });
  g = red(red(g, 'g/place', { key: 'c:b', x: 1, y: 1 }), 'g/place', { key: 'c:n', x: 2, y: 1 }); return red(red(g, 'g/recruit', { cid: 'n', for: 'a' }), 'g/enc');
}
test('@quick MD-116: the fall of the last of the first heroes is told and counted; the game goes on unless the house rule ends it', () => {
  let g = second(); expect(g.tally).toMatchObject({ first: { a: 'Vex Fern', b: 'Ursa' }, neu: 1, maps: 1 }); expect(Object.keys(g.tally.first)).toEqual(['a', 'b']); expect(g.tally.end).toBeUndefined();
  g = red(g, 'g/allowset', { on: false, ends: 'first' }); expect(partyOver(g), 'one of the first still lives').toBe(null);
  const newt = red(g, 'g/down', { key: 'c:n', dead: true }); expect(newt.tally.end, 'a newcomer is not one of them').toBeUndefined();
  g = red(g, 'g/down', { key: 'c:b', dead: true }); expect(g.tally.end).toEqual({ nm: 'Ursa', maps: 1 }); expect(g.elog.at(-1)).toBe('Ursa was the last of those who set out. Newt goes on without them.');
  expect(g.events.filter(e => /set out/.test(e.w || ''))).toHaveLength(1); expect(new Set(g.events.map(e => e.id)).size).toBe(g.events.length); expect(totals(g)).toContainEqual(['Maps the first heroes saw', 1]);
  expect(partyOver(g)).toMatchObject({ kind: 'dead', first: true }); expect(overWords(g, partyOver(g))).toEqual({ title: 'Game over', lines: ['Ursa was the last of the first heroes.', 'Still standing around: Newt.'] });
  expect(epitaph(g, ['Ursa']).at(-1), 'somebody is left to ask').toBe('What got Ursa is unclear. The others say it was like that when they came.');
  expect(partyOver(red(g, 'g/allowset', { on: false, ends: 'party' }))).toBe(null); expect(cleanTally(JSON.parse(JSON.stringify(g.tally)))).toMatchObject({ first: g.tally.first, end: g.tally.end });
  const all = red(red(g, 'g/allowset', { on: false }), 'g/down', { key: 'c:n', dead: true }); expect(all.elog.filter(x => /set out/.test(x))).toHaveLength(1); expect(partyOver(all).kind).toBe('dead'); expect(partyOver(all).first).toBeUndefined();
  let both = fight(); for (const key of ['c:a', 'c:b']) both = red(both, 'g/down', { key, dead: true }); expect(both.elog.join(), 'nobody goes on: Game over says it').not.toMatch(/set out/);
  const back = red(red(g, 'g/allowset', { on: false }), 'g/deus', { cid: 'b' }); expect(back.dying['c:b']).toBeUndefined(); expect(back.tally.end).toBeUndefined();
  for (let m = 0; m < 20; m++) expect(epitaph({ tally: { ...g.tally, maps: m } }, ['Ursa']).join(' ')).not.toMatch(/undefined/);
});
test('@quick MD-99: a level gained is told once, never for a newcomer', () => {
  const a = { a: { nm: 'Vex', lv: 1 }, b: { nm: 'Ursa', lv: 1 } }; expect(risen(a, { a: { nm: 'Vex', lv: 2 }, b: { nm: 'Ursa', lv: 1 }, c: { nm: 'New', lv: 3 } })).toEqual([{ cid: 'a', nm: 'Vex', lv: 2 }]); expect(risen(a, a)).toEqual([]);
  expect(cheerWords([{ nm: 'Vex', lv: 2 }, { nm: 'Ursa', lv: 2 }])).toBe('Vex and Ursa reach level 2!'); expect(cheerWords([{ nm: 'Vex', lv: 3 }])).toBe('Vex reaches level 3!');
});
test('@quick MD-97: the log says that a Disengage draws no attack', () => { const g = red(fight(), 'g/act', { key: 'c:a', act: 'disengage' }); expect(g.events.at(-1).w).toBe('disengages: no opportunity attack'); });

test('@quick MD-118: a 20 on a death save with the whole party down is told, counted and in the story; with somebody still up it is an ordinary one', () => {
  const save = (g, n) => red({ ...g, dying: { ...g.dying, 'c:a': { ...g.dying['c:a'], due: true } } }, 'g/dsave', { key: 'c:a', n }), told = g => g.events.at(-1).w;
  let g = red(fight(), 'g/down', { key: 'c:a' }); const one = save(g, 20); expect(one.dying['c:a']).toBeUndefined(); expect(savedNow(one).n).toBe(0); expect(told(one)).toBe('is awake again, lying on the ground');
  g = red(g, 'g/down', { key: 'c:b' }); expect(savedNow(save(g, 12)).n).toBe(0); g = save(g, 20); expect(savedNow(g)).toEqual({ n: 1, cid: 'a', nm: 'Vex Fern' }); expect(told(g)).toBe('rolls a 20 with everyone down, and gets up');
  expect(savedWords(savedNow(g))).toBe('Everyone was down. Vex rolls a 20 and gets up!'); expect(totals(g)).toContainEqual(['Saved by a 20 with everyone down', 1]); expect(cleanTally(JSON.parse(JSON.stringify(g.tally))).saved).toEqual(g.tally.saved);
  expect(new Set(Array.from({ length: 20 }, (_, m) => epitaph({ tally: { ...g.tally, maps: m } }, ['Vex']).find(x => /got up/.test(x)))).size).toBeGreaterThan(1);
});

/* MD-229 (owner, 2026-12-30): "In score sheet, list character levels and (if dead) the time of death (in game time)." */
test('@quick MD-229: the score sheet knows every hero\'s level, and when the dead died, also after a snapshot and after they left the table', () => {
  expect([0, 12 * 3600, 86400 + 21 * 3600 + 40 * 60 + 59, 86399].map(momentOf)).toEqual(['day 1, 12:00 am', 'day 1, 12:00 pm', 'day 2, 9:40 pm', 'day 1, 11:59 pm']);
  let g = fight(); g = { ...g, cards: Object.fromEntries(Object.entries(g.cards).map(([k, c]) => [k, { ...c, card: { ...c.card, level: c.card.cid === 'b' ? 3 : 2 } }])), clock: { ...g.clock, t: 86400 + 75600 } };
  g = red(g, 'g/down', { key: 'c:b', dead: true }); expect(heroLines(g)).toEqual([{ nm: 'Ursa', dead: true, lv: 3, died: 'day 2, 9:00 pm', text: 'beat nobody · 0 damage · died (Crypt)' }, { nm: 'Vex Fern', dead: false, lv: 2, text: 'beat nobody · 0 damage' }]);
  const kept = cleanTally(JSON.parse(JSON.stringify(g.tally))); expect(kept.lost).toEqual(g.tally.lost); const later = { ...g, tally: kept, clock: { ...g.clock, t: 9e5 }, cards: Object.fromEntries(Object.entries(g.cards).filter(([, c]) => c.card.cid !== 'b')) }; expect(heroLines(later).find(h => h.nm === 'Ursa')).toMatchObject({ lv: 3, died: 'day 2, 9:00 pm' });
  expect(cleanTally({ lost: [{ cid: 'b', nm: 'Ursa', t: 'x', lv: -1 }] }).lost).toEqual([{ cid: 'b', nm: 'Ursa', by: '', at: '' }]);   // from before
});

const fits = async (page, sel) => { for (const width of [390, 320]) { await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(150); expect(await page.evaluate(sel => { const l = []; for (const x of document.querySelectorAll(sel)) { const r = x.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) l.push(x.className + ' sideways'); if (x.tagName === 'BUTTON' && r.height < 44) l.push(x.className + ' low'); } return l; }, sel), String(width)).toEqual([]); } };
test('MD-95, MD-99: the count on the map opens the score sheet; levels on the tiles; the cheer; the end', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); for (let i = 0; i < 4; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); const go = label => { t.submit('g/map', { enc: encode(makeMap(12, 8)), label }); Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1 + i, y: 1 })); }; go('Crypt, noon'); t.submit('g/clock', { time: 'noon' }); t.submit('g/enc', {}); t.submit('g/leave', {}); go('Cave, noon'); t.submit('g/enc', {}); t.emit('state'); });
  const uncut = async () => { for (const width of [390, 320]) { await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(100); expect(await page.evaluate(() => [...document.querySelectorAll('#tabledrawer .mem .mst > span:first-child, #tabledrawer .mem .mlv')].filter(x => { const r = x.getBoundingClientRect(), p = x.parentElement.getBoundingClientRect(); return x.scrollWidth > x.clientWidth + 1 || r.right > p.right + 1; }).map(x => x.textContent)), `cut at ${width}`).toEqual([]); } };
  const d = page.locator('#tabledrawer'), chip = d.locator('[data-tally]'); await expect(chip).toHaveAttribute('data-tally', '1 0'); await expect(d.locator('[data-mem] .mlv').first()).toHaveText('L1'); await fits(page, '#tabledrawer .htally, #tabledrawer .mem, #tabledrawer .mem .mlv, #tabledrawer .mem .pl');
  await uncut(); await chip.click(); await expect(d.locator('[data-score]')).toContainText('Maps finished'); await expect(d.locator('[data-epitaph]')).toHaveCount(0); await d.getByRole('button', { name: 'Close this sheet' }).click();
  await page.evaluate(() => { const t = window.__pdTable, l = Object.values(t.view().game.cards).slice(0, 2); for (const c of l) { window.__pd.charOps.edit(c.card.cid, { xp: 300 }); window.__pd.charOps.levelUp(c.card.cid, null, null); } window.__pd.save(); t.emit('state'); });
  await expect(d.locator('[data-cheer]')).toContainText('level 2!'); await page.waitForTimeout(500); await page.screenshot({ path: 'test-results/shots/cheer.png' }); await expect(d.locator('[data-mem] .mlv').first()).toHaveText('L2'); await expect(d.locator('[data-cheer]')).toHaveCount(0, { timeout: 6000 }); await expect(d.locator('.mem.cheered')).toHaveCount(0);
  await page.evaluate(() => { const t = window.__pdTable; for (const c of Object.values(t.view().game.cards)) t.submit('g/down', { key: 'c:' + c.card.cid, dead: true }); t.emit('state'); });
  const over = d.locator('[data-overkind="dead"]'); await expect(over.locator('[data-epitaph]')).toBeVisible(); await fits(page, '#tabledrawer [data-overkind] *'); await page.setViewportSize({ width: 390, height: 700 }); await page.screenshot({ path: 'test-results/shots/end.png' });
  await over.getByRole('button', { name: 'Score sheet' }).click(); await expect(d.locator('[data-sheet=score]')).toContainText('Heroes lost'); await expect(d.locator('.shero')).toHaveCount(4); expect((await d.locator('.shero small').allTextContents()).map(x => x.trim()).sort()).toEqual(['level 1', 'level 1', 'level 2', 'level 2']); await expect(d.locator('.shero [data-died]')).toHaveText(Array(4).fill(/^Died day 1, 12:\d\d pm$/)); await fits(page, '#tabledrawer [data-sheet=score] *'); await page.setViewportSize({ width: 390, height: 700 }); await page.screenshot({ path: 'test-results/shots/score.png' });
});
test('MD-118: the banner says who got the party back, fits a phone, and goes away', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const r = await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, keys = Object.values(t.view().game.cards).map(c => 'c:' + c.card.cid); t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Crypt' }); keys.forEach((key, i) => t.submit('g/place', { key, x: 1 + i, y: 1 })); t.submit('g/enc', {}); for (const key of keys) { window.__pd.charOps.hp(key.slice(2), 'set', 0); t.submit('g/down', { key }); } t.emit('state'); await new Promise(f => setTimeout(f, 300)); return { key: keys[1], x: t.view().game.dying[keys[1]] }; }); expect(r.x).toMatchObject({ st: 'dying' });
  await page.evaluate(key => { const t = window.__pdTable; t.submit('g/dsave', { key, n: 20 }); t.emit('state'); }, r.key);
  const b = page.locator('#tabledrawer [data-cheer]'); await expect(b).toContainText('Everyone was down.'); await expect(page.locator('#tabledrawer .mem.cheered')).toHaveCount(1); await page.waitForTimeout(500); await page.screenshot({ path: 'test-results/shots/comeback.png' });
  await expect(page.locator('#tabledrawer [data-overkind]')).toHaveCount(0); await expect(b).toHaveCount(0, { timeout: 6000 });
});
test('MD-116: with the house rule the game stops when the last of the first heroes is dead, and Play on goes on', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'); window.__pdTable.submit('g/allowset', { on: false, res: 'off', ends: 'first' }); }); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const place = (label, n) => page.evaluate(async ([label, n]) => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; if (t.view().game.map) t.submit('g/leave', {}); t.submit('g/map', { enc: encode(makeMap(12, 8)), label }); Object.values(t.view().game.cards).slice(0, n).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1 + i, y: 2 })); t.submit('g/enc', {}); t.emit('state'); }, [label, n]);
  await place('Crypt', 1); expect(await page.evaluate(() => Object.keys(window.__pdTable.view().game.tally.first).length)).toBe(1); await place('Mine', 2);
  await page.evaluate(() => { const t = window.__pdTable, cid = Object.keys(t.view().game.tally.first)[0]; t.submit('g/down', { key: 'c:' + cid, dead: true }); t.emit('state'); });
  const d = page.locator('#tabledrawer'), over = d.locator('[data-overkind="dead"]'); await expect(over).toContainText('was the last of the first heroes'); await fits(page, '#tabledrawer [data-overkind] *'); await page.setViewportSize({ width: 390, height: 700 }); await page.screenshot({ path: 'test-results/shots/first-gone.png' });
  const at = () => page.evaluate(() => JSON.stringify([window.__pdTable.view().game.pos, (window.__pdTable.view().game.map || {}).label])); await page.waitForTimeout(1500); const was = await at(); await page.waitForTimeout(5000); expect(await at(), 'nobody moves').toBe(was);
  await over.getByRole('button', { name: 'Play on' }).click(); await expect(over).toHaveCount(0); await d.locator('[data-decide="deus"]').getByRole('button', { name: 'Leave them' }).click();   // MD-168: the dead hero is asked about first
  await expect.poll(at, { timeout: 30000 }).not.toBe(was);
});
test('MD-96: a bar keeps its place until the badge arrives, for a spell as for a blow, and moves without one after a moment', async ({ app, page }) => {
  await app.open({ query: '' }); const r = await page.evaluate(async () => {
    localStorage.setItem('md.table.motion', '1'); const mo = await import('/src/map/motion.js'); let drawn = 0; const t = { meta: { roomId: 'bars' }, view: () => ({ ready: true }), emit: () => { drawn++; } }, g = { pos: {} }, wait = ms => new Promise(f => setTimeout(f, ms)), o = {}; mo.note(t, g);
    const bar = (n, fight = true) => mo.barOf('c:a', { cur: n }, 'row', fight).cur; o.first = bar(9); o.held = bar(4); await wait(200); o.still = bar(4); mo.arrived('c:a'); o.after = bar(4); o.redrawn = drawn; bar(1); await wait(1100); o.alone = bar(1); o.woke = drawn; o.peace = bar(7, false); return o; });
  expect(r).toMatchObject({ first: 9, held: 9, still: 9, after: 4, redrawn: 1, alone: 1, woke: 2, peace: 7 });
});
