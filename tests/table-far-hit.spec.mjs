// P17-1: a hit rolled on a player's own phone comes off the monster on the DM's device, once, and everybody reads it. P17-2: what a player tries while the game is paused is refused in words, never promised.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { tickHits, playTurn, takeOA } from '../src/table/botrun.js';
import { attackNow } from '../src/table/attack.js';
import { encode, makeMap } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true }; let s = 0;
const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++s }, ctx);
function table() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(8, 6)), label: 'Hall' });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } } } };
  g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 2, y: 1 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }] });
}
/** A device at the table: `me` submits into the shared state `box.g`; a refused op returns false, as the library does. */
const device = (box, me) => ({ view: () => ({ me, host: 'dm', game: box.g }), submit: (k, d) => { const n = red(box.g, k, d, me); if (n === box.g) return false; box.g = n; box.sent.push(k); return true; }, emit() {} });
const orc = hp => ({ bag: { init: { rows: [{ name: 'Orc 1', hp: { cur: hp, max: 15 } }] }, characters: [] }, save() {}, monsterInfo: () => ({ ac: 5 }) });
const vex = { bag: { characters: [{ id: 'a', hp: { cur: 9, max: 9 } }], init: { rows: [] } }, save() {}, monsterInfo: () => ({ ac: 5 }), attacksOf: () => [{ key: 'atk:1', label: 'Sword attack', bonus: 30, reach: 5, damageKey: 'dmg:1' }], rollAttack: (c, k) => ({ ok: true, total: k === 'dmg:1' ? 6 : 30 }) };

test('@quick only the attacker\'s player (or the DM) reports a hit, on a monster on the board, with a real number', () => {
  const g = table(), hit = { key: 'c:a', target: 'm:Orc 1', n: 6 }; expect(red(g, 'g/hit', hit, 'p1').hits).toMatchObject([hit]); expect(red(g, 'g/hit', hit, 'p2')).toBe(g);
  for (const bad of [{ n: 0 }, { n: 1.5 }, { n: 1000 }, { target: 'c:a' }, { target: 'm:Orc 9' }]) expect(red(g, 'g/hit', { ...hit, ...bad }, 'p1')).toBe(g);
  const h = red(g, 'g/hit', hit, 'p1'), id = h.hits[0].id; expect(red(h, 'g/hitdone', { id }, 'p1')).toBe(h); expect(red(h, 'g/hitdone', { id }).hits).toEqual([]);
  expect(red(g, 'g/elog', { key: 'c:a', text: 'Vex misses.' }, 'p1').elog).toContain('Vex misses.'); expect(red(g, 'g/elog', { key: 'c:a', text: 'x' }, 'p2')).toBe(g); expect(red(g, 'g/elog', { text: 'x' }, 'p1')).toBe(g);
});

test('@quick the hit comes off the DM\'s monster once, the table reads it, and the last one ends the fight', () => {
  const box = { g: table(), sent: [] }, dm = device(box, 'dm'), p1 = device(box, 'p1'), pd = orc(10), swing = () => playTurn(p1, box.g, 'c:a', vex, { steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:1' }] });
  swing(); expect(box.g.elog.at(-1)).toMatch(/^Vex hits Orc 1 with Sword.* for 6\.$/); expect(box.g.hits).toHaveLength(1);
  const old = box.g; tickHits(p1, old, false, vex); expect(box.g.hits).toHaveLength(1); tickHits(dm, old, true, pd); tickHits(dm, old, true, pd); expect(pd.bag.init.rows[0].hp.cur).toBe(4); expect(box.g.hits).toEqual([]);   // the second look is at the same old state: refused, not applied again
  box.g = red(red(box.g, 'g/endturn', {}), 'g/endturn', {}); swing(); tickHits(dm, box.g, true, pd); expect(pd.bag.init.rows[0].hp.cur).toBe(0); expect(box.g.enc.phase).toBe('free');
});

test('@quick paused: no attack and no opportunity attack is rolled on a player\'s device', () => {
  const box = { g: red(table(), 'g/pause', { on: true }), sent: [] }, p1 = device(box, 'p1'), said = []; let rolled = 0; const pd = { ...vex, rollAttack: () => { rolled++; return { ok: true, total: 9 }; } };
  expect(attackNow(p1, box.g, 'c:a', pd, n => said.push(n))).toBe(false); expect(said[0]).toContain('Paused by the DM'); takeOA(p1, box.g, { id: 'x', reactor: 'c:a', mover: 'm:Orc 1' }, pd); expect(rolled).toBe(0); expect(box.sent).toEqual([]);
});

test('two phones: a move tried while paused is refused in words; a hit from the player\'s phone takes the DM\'s monster down', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map); const cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
  await page.evaluate(c => { localStorage.setItem('md.table.automon', '0'); localStorage.setItem('md.table.los', '0'); const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'free');
  const tap = (p, x, y) => p.evaluate(([x, y]) => { const c = document.querySelector('#tabledrawer canvas'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(), k = r.width / +c.dataset.w; return { x: r.left + (x + .5) * k, y: r.top + (y + .5) * k }; }, [x, y]).then(q => p.mouse.click(q.x, q.y));
  await tap(b, 1, 1); await tap(b, 3, 1); await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await until(b, () => window.__pdTable.view().game.halt === true);
  await expect(async () => { await tap(b, 3, 1); await expect(b.locator('#tabledrawer')).toContainText('Paused by the DM: nobody moves until the game goes on.', { timeout: 1500 }); }).toPass({ timeout: 20000 });   // again if the page still moved under the finger: the strip for the pause comes in just then await expect(b.locator('#tabledrawer')).not.toContainText('Move queued');
  expect(await b.evaluate(c => window.__pdTable.submit('g/dreq', { key: 'c:' + c, act: 'search' }), cid)).toBe(false); await expect(b.locator('#tabledrawer .nownote')).toContainText('that did not happen'); await b.screenshot({ path: 'test-results/shots/p17-2-paused.png' });
  await page.evaluate(() => { const t = window.__pdTable, I = window.__pd.bag.init || (window.__pd.bag.init = { round: 1, turn: 0, rows: [] }); I.rows = [...(I.rows || []), { name: 'Orc 1', total: 1, kind: 'npc', ac: 1, hp: { cur: 1, max: 15 } }]; t.submit('g/pause', { on: false }); t.submit('g/place', { key: 'm:Orc 1', x: 2, y: 1 }); });
  await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn][0] === 'm') t.submit('g/endturn', {}); });
  await until(b, () => { const e = window.__pdTable.view().game.enc; return e.order[e.turn][0] === 'c'; });
  await b.evaluate(async c => { const { playTurn } = await import('/src/table/botrun.js'), t = window.__pdTable, pd = Object.assign(Object.create(window.__pd), { rollAttack: () => ({ ok: true, total: 25 }) }); playTurn(t, t.view().game, 'c:' + c, pd, { steps: [{ t: 'attack', target: 'm:Orc 1', at: { key: 'x', label: 'Sword attack', reach: 5, bonus: 30, damageKey: 'dmg:x' } }] }); }, cid);
  await until(page, () => window.__pd.bag.init.rows.find(r => r.name === 'Orc 1').hp.cur === 0); await until(b, () => { const g = window.__pdTable.view().game; return g.enc.phase === 'free' && !(g.hits || []).length; });
  for (const p of [page, b]) expect(await p.evaluate(() => window.__pdTable.view().game.elog.some(l => /hits Orc 1/.test(l)))).toBe(true);
});

test('@quick a character\'s hit on a paralyzed target from next to it asks the sheet for critical damage; an ordinary hit does not (P22-1)', () => {
  for (const down of [true, false]) {
    const box = { g: table(), sent: [] }, asked = [], pd = { ...vex, rollAttack: (c, k, o) => { asked.push([k, !!(o && o.crit)]); return vex.rollAttack(c, k); } }; if (down) box.g = red(box.g, 'g/cond', { key: 'm:Orc 1', name: 'paralyzed', on: true });
    playTurn(device(box, 'p1'), box.g, 'c:a', pd, { steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:1' }] }); expect(asked).toEqual([['atk:1', false], ['dmg:1', down]]); expect(/\(critical\)/.test(box.g.elog.at(-1))).toBe(down);
  }
});
