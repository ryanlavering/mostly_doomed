// PD-360: XP for a finished fight: one offer per fight, the DM awards it once, split evenly, each character takes it with one tap.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { reduce } from '../lib/game_table/src/reducer.js';
import { encode } from '../src/map/grid.js';
import { foeXp } from '../src/table/xppane.js';
import { twoPlayers, until, randomIntoParty, createMap } from './helpers/table.mjs';

/** The drawer is rebuilt on every op, so a locator screenshot can lose its element mid-capture: clip the page to the box instead. */
const shot = (loc, path) => expect(async () => { await loc.scrollIntoViewIfNeeded({ timeout: 1000 }); const clip = await loc.boundingBox(); await loc.page().screenshot({ path, clip }); }).toPass({ timeout: 10000 });   // the drawer may be redrawn between the steps
const ctx = { host: 'dm', isActive: () => true };
let S = 0;
const op = (k, d, a = 'dm') => ({ k, d, a, s: ++S }), red = (g, o) => game.reduce(g, o, ctx);
const card = (cid, name) => ({ card: { cid, name, hp: { cur: 9, max: 9 }, conds: [] } });
/** Three characters and two orcs in combat on a small map; the foes are down one at a time by the test. */
const fight = () => {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }));
  g = { ...g, cards: { p1: card('a', 'Rook'), p2: card('b', 'Vex'), 'bot:c': { ...card('c', 'Sera'), seat: true, bot: true } } };
  for (const [k, x, y] of [['c:a', 1, 1], ['c:b', 1, 2], ['c:c', 1, 3], ['m:Orc 1', 6, 3], ['m:Orc 2', 6, 5]]) g = red(g, op('g/place', { key: k, x, y }));
  return { ...g, enc: { phase: 'combat', order: ['c:a', 'c:b', 'c:c', 'm:Orc 1', 'm:Orc 2'], turn: 0, round: 4, init: {}, acts: {}, down: {}, queue: [], tid: 1 } };
};
const won = () => { let g = fight(); g = red(g, op('g/down', { key: 'm:Orc 1' })); return red(g, op('g/down', { key: 'm:Orc 2' })); };

test('@quick the last foe down leaves one offer naming the foes and the party in that fight; a fled foe counts', () => {
  let g = fight();
  g = red(g, op('g/down', { key: 'm:Orc 1' }));
  expect(g.award).toBeNull();   // not over yet
  g = red(g, op('g/unplace', { key: 'm:Orc 2' }));   // the last foe left the board (fled)
  expect(g.enc.phase).toBe('free');
  expect(g.award).toEqual({ id: 'x1', foes: ['Orc 1', 'Orc 2'], cids: ['a', 'b', 'c'], rounds: 4 });
  expect(g.fights).toBe(1);
});

test('@quick the DM awards once: the total is split evenly, rounded down, one prompt per character; a second award or a forged one changes nothing', () => {
  let g = won();
  const forged = red(g, op('g/award', { id: 'x1', total: 900 }, 'p1'));
  expect(forged).toBe(g);
  for (const total of [-1, 1.5, 100000, '100', null, NaN]) expect(red(g, op('g/award', { id: 'x1', total }))).toBe(g);
  expect(red(g, op('g/award', { id: 'x9', total: 100 }))).toBe(g);   // not this fight's offer
  const a = red(g, op('g/award', { id: 'x1', total: 100 }));
  expect(a.award).toBeNull();
  expect(a.fx.filter(f => f.kind === 'xp').map(f => [f.key, f.n])).toEqual([['c:a', 33], ['c:b', 33], ['c:c', 33]]);
  expect(a.elog.at(-1)).toBe('The party earns 100 XP (33 each).');
  const again = red(a, op('g/award', { id: 'x1', total: 100 }));   // a second tap, a race or a replay
  expect(again).toBe(a);
  expect(a.fx.length).toBe(3);
});

test('@quick an offer cannot be awarded twice even when the whole log is folded again (reload) or two DM taps race', () => {
  const log = [
    { a: 'dm', s: 1, l: 1, k: 'create', d: { title: 'T', name: 'DM' } },
    { a: 'dm', s: 2, l: 2, k: 'g/dm', d: { to: 'dm' } },
  ];
  let g = won(); g = { ...g, dm: 'dm' };
  const o1 = { a: 'dm', s: 3, l: 3, k: 'g/award', d: { id: 'x1', total: 90 } }, o2 = { a: 'dm', s: 4, l: 4, k: 'g/award', d: { id: 'x1', total: 90 } };
  const once = red(red(g, o1), o2), twice = red(red(red(g, o1), o2), o1);
  expect(once.fx.filter(f => f.kind === 'xp')).toHaveLength(3);
  expect(twice.fx.filter(f => f.kind === 'xp')).toHaveLength(3);
  expect(log.length).toBe(2);
});

test('@quick the offer stays when the party moves on or leaves the map, and goes when awarded, dismissed, or the next fight starts', () => {
  let g = won();
  g = red(g, op('g/move', { key: 'c:a', from: { x: 1, y: 1 }, forced: true, path: [{ x: 2, y: 1 }] }));
  expect(g.award && g.award.id).toBe('x1');
  const left = red(g, op('g/leave', {}));
  expect(left.map).toBeNull(); expect(left.award.id).toBe('x1');
  const noMap = red(left, op('g/award', { id: 'x1', total: 30 }));   // no map: no token is needed to receive XP
  expect(noMap.fx.map(f => f.n)).toEqual([10, 10, 10]);
  expect(red(g, op('g/award', { id: 'x1', dismiss: true })).award).toBeNull();
  expect(red(g, op('g/award', { id: 'x1', dismiss: true }, 'p2'))).toBe(g);
  // the next fight: a g/init that starts combat clears the old offer
  let h = { ...g, enc: { ...g.enc, phase: 'rolling' }, pos: { ...g.pos, 'm:Imp': { x: 5, y: 5, sz: 1, reach: 5 } } };
  h = red(h, op('g/init', { rolls: [{ key: 'c:a', total: 10 }, { key: 'm:Imp', total: 5 }] }));
  expect(h.enc.phase).toBe('combat'); expect(h.award).toBeNull();
  expect(red(h, op('g/award', { id: 'x1', total: 50 }))).toBe(h);
});

test('@quick ending the encounter by hand offers XP for the foes that are down, and nothing when none is', () => {
  let g = fight();
  expect(red(g, op('g/enc', { stop: true })).award).toBeNull();
  g = red(g, op('g/down', { key: 'm:Orc 1' }));
  const e = red(g, op('g/enc', { stop: true }));
  expect(e.enc).toBeNull();
  expect(e.award).toEqual({ id: 'x1', foes: ['Orc 1'], cids: ['a', 'b', 'c'], rounds: 4 });
});

test('@quick a zero share, an away character and an old state without the new fields are all handled', () => {
  let g = won();
  const z = red(g, op('g/award', { id: 'x1', total: 2 }));   // 2 / 3 = 0 each: nobody is prompted
  expect(z.fx).toHaveLength(0); expect(z.award).toBeNull();
  const away = red({ ...g, cards: { ...g.cards, p2: { ...g.cards.p2, away: true } } }, op('g/award', { id: 'x1', total: 90 }));
  expect(away.fx.map(f => f.key)).toEqual(['c:a', 'c:c']);
  const { award: _a, fights: _f, ...old } = game.init();   // a table started before this feature
  expect(red({ ...old, dm: 'dm' }, op('g/award', { id: 'x1', total: 5 }))).toEqual({ ...old, dm: 'dm' });   // no offer, nothing happens
  const g2 = { ...old, ...fight(), award: undefined, fights: undefined };
  const w = red(red(g2, op('g/down', { key: 'm:Orc 1' })), op('g/down', { key: 'm:Orc 2' }));
  expect(w.award.id).toBe('x1');
});

test('@quick a restore to an earlier moment drops the open offer', () => {
  const g = won();
  const pub = { map: { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }) }, enc: { phase: 'free', order: [] }, pos: {} };
  expect(red(g, op('g/restore', { pub, label: 'before' })).award).toBeNull();
});

test('@quick the default total comes from the monster records; an unknown foe counts 0 and is named', () => {
  const pool = [{ name: 'Goblin', xp: 50 }, { name: 'Orc', xp: 100 }];
  expect(foeXp(['Goblin 1', 'Goblin 2', 'Orc 1'], pool)).toEqual({ total: 200, unknown: [] });
  expect(foeXp(['Goblin 1', 'Mystery 3'], pool)).toEqual({ total: 50, unknown: ['Mystery 3'] });
  expect(foeXp(['Goblin'], undefined)).toEqual({ total: 0, unknown: ['Goblin'] });
});

test('the DM awards XP in one tap; the other device and the seat take their share; a second award is refused', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await randomIntoParty(page);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.seat));
  const cids = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).map(c => c.card.cid));
  await page.evaluate(cs => { const t = window.__pdTable; cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 + 2 * i })); t.submit('g/place', { key: 'm:Goblin', x: 7, y: 2 }); t.submit('g/enc', {}); }, cids);
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.phase === 'combat' && !e.down['m:Goblin']) t.submit('g/down', { key: 'm:Goblin' }); });
  await until(page, () => !!window.__pdTable.view().game.award);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'After the fight', exact: true }).click();   // PD-465: the XP is in After the fight
  const card = page.locator('#tabledrawer [data-key="xp"]');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-xp-split]')).toHaveText('50 XP, 25 each (2 characters)');
  await card.locator('input').fill('120');
  await expect(card.locator('[data-xp-split]')).toHaveText('120 XP, 60 each (2 characters)');
  await shot(card, 'test-results/shots/xp-card-dm-390.png');
  await card.getByRole('button', { name: 'Award XP' }).click();
  await until(page, () => !window.__pdTable.view().game.award);
  expect(await page.evaluate(() => window.__pdTable.submit('g/award', { id: 'x1', total: 120 }))).toBe(false);   // a second tap is refused before it is published
  // the seat (a character on the DM device) takes its share by itself
  await until(page, () => window.__pd.charOps.list().some(c => c.xp === 60));
  // the other device: one tap
  await b.setViewportSize({ width: 390, height: 844 });
  const fx = b.locator('#tabledrawer [data-key="fx"]');
  await expect(fx).toContainText('+60 XP');
  await shot(fx, 'test-results/shots/xp-prompt-player-390.png');
  await fx.getByRole('button', { name: 'Take 60 XP' }).click();
  await until(b, () => window.__pd.charOps.list().some(c => c.name === 'Thorn' && c.xp === 60));
  await until(b, () => !window.__pdTable.view().game.fx.length);
  expect(await b.evaluate(() => window.__pd.charOps.list().find(c => c.name === 'Thorn').xp)).toBe(60);
});
