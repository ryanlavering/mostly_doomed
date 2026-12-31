// Owner, 2026-12-24: "Everyone is dead / game over needs to be cleaned up and clarified"; poison and other saves still asked for a tap in Full auto; the death saves belong on the dying one's card.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, randomIntoParty, until } from './helpers/table.mjs';
import { partyOver, overWords, standing } from '../src/table/over.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { monsterInfo } from '../src/hooks.js';
import { playTurn, baseName } from '../src/table/botrun.js';
import { tickCast } from '../src/table/castrun.js';

const G = (sts, enc = {}) => ({ map: {}, combats: 2, enc: { phase: 'combat', down: {}, ...enc }, cards: Object.fromEntries(sts.map((s, i) => ['u' + i, { card: { cid: 'c' + i, name: 'Hero' + i + ' Long' } }])), pos: Object.fromEntries(sts.map((s, i) => ['c:c' + i, { x: i, y: 1 }])), dying: Object.fromEntries(sts.flatMap((s, i) => s ? [['c:c' + i, { st: s, s: 1, f: 2 }]] : [])) });
test('@quick Game over is only when everyone is dead; the other moments have their own names', () => {
  const free = { phase: 'free' }, lost = { defeat: { round: 2 } }, kind = (...a) => (partyOver(G(...a)) || {}).kind;
  expect([kind(['dying', 'dead'], lost), kind(['dead', 'dead'], lost), kind(['dying', 'stable'], free), kind(['stable', 'dead'], free), kind(['dead', 'dead'], free), kind(['', 'dead'], free), kind(['dying', 'dying'])]).toEqual(['down', 'dead', 'fate', 'out', 'dead', undefined, undefined]);
  const w = g => overWords(g, partyOver(g)); expect(w(G(['dead', 'dead'], free))).toMatchObject({ title: 'Game over', lines: ['Everyone is dead: Hero0 and Hero1.', expect.any(String)] });
  expect(w(G(['stable', 'dead'], free)).lines).toEqual(['Hero0 will wake with 1 HP in a few hours.', 'Hero1 is dead.']); expect(w(G(['dying', 'stable'], free)).lines).toContain('Hero0: 1 good, 2 bad');
});

test('@quick a round that began with everyone down is not one to go back to', () => {
  const s = (hp, st) => ({ pub: { dying: st ? { 'c:a': { st } } : {} }, party: { a: { hp: { cur: hp, max: 9 } } } }); expect([standing(s(5)), standing(s(0)), standing(s(5, 'dead')), standing(null)]).toEqual([true, false, false, false]);
});
let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
test('@quick a fight is not lost while a hero who has just come waits for the next round; nor when one comes after all have fallen (MD-245)', () => {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(14, 6)), label: 'T' }); for (const [c, p] of [['a', 'p1'], ['b', 'p2']]) g = red(g, 'g/card', { card: { cid: c, name: c, hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, p);
  g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 2, y: 1 }); g = red(red(g, 'g/enc'), 'g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:a', total: 10 }] }); const fall = x => red(x, 'g/down', { key: 'c:a' });
  expect(fall(g).enc.defeat).toBeTruthy(); let on = red(red(g, 'g/place', { key: 'c:b', x: 5, y: 3 }), 'g/join', { key: 'c:b', total: 30 }); expect(on.enc.join).toHaveLength(1); on = fall(on); expect(on.enc.defeat).toBeUndefined(); expect(partyOver(on)).toBe(null);
  for (let i = 0; i < 4 && !on.enc.order.includes('c:b'); i++) on = red(on, 'g/endturn', {}); expect(on.enc.order).toContain('c:b'); expect(red(on, 'g/down', { key: 'c:b' }).enc.defeat).toBeTruthy();
  const late = red(fall(g), 'g/place', { key: 'c:b', x: 5, y: 3 }); expect(late.enc.defeat).toBeUndefined(); expect(late.enc.phase).toBe('combat');
});
/** A snake bites Vex: what is left on the table after a few ticks. */
async function bite({ bot, pass = false, after = false }) {
  const mon = x => P.monsters.find(m => m.name === x), foe = 'Giant Poisonous Snake', key = `m:${foe} 1`; let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(14, 6)), label: 'T' });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 60, max: 60 }, speed: 30, ac: 10 } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key, x: 2, y: 1 }); g = red(red(g, 'g/enc'), 'g/init', { rolls: [{ key, total: 20 }, { key: 'c:a', total: 10 }] });
  g = { ...g, cards: { p1: { ...g.cards.p1, bot, seat: true } } }; const ch = { id: 'a', name: 'Vex', hp: { cur: 60, max: 60 } }, T = { g };
  const pd = { bag: { characters: [ch], init: { rows: [{ name: `${foe} 1`, ac: 12, hp: { cur: 11, max: 11 } }] } }, save() {}, attacksOf: () => [], monsterInfo: x => monsterInfo(mon(baseName(x))), rollSave: async () => ({ ok: true, pass, total: 7 }), charOps: { find: () => ch, list: () => [ch], hp: (id, k, x) => { ch.hp.cur -= x; return {}; } } };
  const t = { view: () => ({ me: 'dm', host: 'dm', game: T.g }), submit: (k, d) => { const was = T.g; T.g = red(T.g, k, d); return T.g !== was; }, emit() {} };
  playTurn(t, T.g, key, pd, { rng: () => 0.7, say() {}, steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); const laid = T.g.tpl.length, hurt = 60 - ch.hp.cur;
  if (after) T.g = { ...T.g, enc: { ...T.g.enc, phase: 'free' } };
  for (let i = 0; i < 4; i++) { tickCast(t, T.g, 'dm', true, pd); await new Promise(r => setTimeout(r, 5)); } return { laid, left: T.g.tpl.length, more: (60 - ch.hp.cur) - hurt, log: T.g.elog.join('|') };
}
test('@quick a poisonous bite on a bot resolves itself, save and damage, in the fight and after it; a person is still asked for their save', async () => {
  for (const after of [false, true]) { const r = await bite({ bot: true, after }); expect(r).toMatchObject({ laid: 1, left: 0 }); expect(r.log).toMatch(/Bite: Vex fails, \d+/); }
  const hand = await bite({ bot: false }); expect(hand).toMatchObject({ laid: 1, left: 1, more: 0 });
});

/** A Just me party of two in a fight that it has just lost. `st`: how each of them fares. */
async function lost(app, page, mode, st) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async mode => { const t = window.__pdTable, pd = window.__pd, cs = Object.values(t.view().game.cards).map(c => c.card.cid); localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); t.submit('g/mode', { pace: 'fast' });
    const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'); loadMapRecord(t, { enc: encode({ w: 12, h: 8, cells: Array(96).fill('o') }), unrevealed: [], secret: [] }); t.emit('state'); while (!t.view().game.map) await new Promise(r => setTimeout(r, 50));
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }] }; pd.save(); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 + i })); t.submit('g/place', { key: 'm:Goblin', x: 9, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Goblin', total: 1 }, ...cs.map((c, i) => ({ key: 'c:' + c, total: 10 + i }))] }); t.emit('state'); }, mode);
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await until(page, () => Object.keys(localStorage).some(k => /snap/.test(k) && JSON.parse(localStorage.getItem(k)).snaps?.length));
  await page.evaluate(st => { const t = window.__pdTable, pd = window.__pd; Object.values(t.view().game.cards).map(c => c.card.cid).forEach((c, i) => { pd.charOps.hp(c, 'damage', pd.charOps.find(c).hp.cur); t.submit('g/down', { key: 'c:' + c, ...(st[i % st.length] === 'dead' ? { dead: true } : {}) }); if (st[i % st.length] === 'stable') t.submit('g/stabilize', { key: 'c:' + c }); }); pd.save(); t.emit('state'); }, st);
  const d = page.locator('#tabledrawer'); await expect(d.locator('[data-overkind]')).toBeVisible(); return d;
}
const fits = async d => { for (const width of [390, 320]) { await d.page().setViewportSize({ width, height: 640 }); const bad = await d.evaluate(x => { const l = []; if (x.scrollWidth > x.clientWidth + 1) l.push('sideways'); for (const b of x.querySelectorAll('[data-overkind] button')) { const r = b.getBoundingClientRect(); if (r.height < 44 || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) l.push(b.textContent); } return l; }); expect(bad, String(width)).toEqual([]); } };
test('everyone down: one panel, the saves on the cards, their fate, and the stable wake', async ({ app, page }) => {
  test.setTimeout(90000); const d = await lost(app, page, 'big', ['stable', 'dying']), over = d.locator('[data-overkind]');
  await expect(over).toHaveAttribute('data-overkind', 'down'); await expect(d.locator('.htop')).toContainText('Everyone is down'); await expect(d.locator('[data-now]')).not.toContainText('Stabilise');
  await expect(d.locator('[data-partyrow] .dsaves').first()).toHaveAttribute('data-dsaves', /^\d\/\d$/); await expect(d.locator('[data-partyrow] .mnm [data-gi=skull]')).toHaveCount(0); await fits(d); await page.screenshot({ path: 'test-results/shots/over-down.png' });
  await over.getByRole('button', { name: 'Roll their fate' }).click();
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return Object.values(g.cards).filter(c => !(g.dying || {})['c:' + c.card.cid]).length; }), { timeout: 30000 }).toBeGreaterThan(0); await expect(over).toHaveCount(0);
});
test('all dead is Game over: New game, or the round again with everyone alive', async ({ app, page }) => {
  test.setTimeout(90000); const d = await lost(app, page, 'auto', ['dead']), over = d.locator('[data-overkind="dead"]');
  await expect(over).toContainText('Game over'); await expect(over.getByRole('button', { name: 'New game' })).toBeVisible(); await fits(d); await page.screenshot({ path: 'test-results/shots/over-dead.png' });
  await page.waitForTimeout(7000); await expect(over).toBeVisible();   // Full auto does not walk the dead on
  await over.locator('[data-over="again"]').click(); await expect(over).toHaveCount(0); expect(await page.evaluate(() => Object.values(window.__pdTable.view().game.dying || {}).filter(x => x.st === 'dead').length)).toBe(0);
});
test('Full auto rolls the fate by itself', async ({ app, page }) => {
  test.setTimeout(90000); await lost(app, page, 'auto', ['dying']); await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.enc || {}).phase), { timeout: 20000 }).toBe('free');
});
