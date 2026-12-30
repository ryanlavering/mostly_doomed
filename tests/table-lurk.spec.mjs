// PD-348.23 (D114): in a fight with reveal by sight on, a monster nobody sees is not on the players' board. It rolls, listens and moves on the DM's device; the op log never names one the table has not met.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, twoPlayers, until, on, createMap, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { calmDue, quietFight, activeKey } from '../src/table/encounter.js';
import { standoff, quitters } from '../src/table/standoff.js';
import { nowState } from '../src/table/now.js';
import { tickBots } from '../src/table/botrun.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { soundTo, inEarshot, notices, approach, dueRound } from '../src/map/lurk.js';

const ctx = { host: 'dm', isActive: () => true }; let s = 0;
const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++s }, ctx);
function table(order = [['c:a', 20], ['m:Orc 1', 10], ['m:Orc 2', 5]]) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 6)), label: 'Hall', sight: true });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } } } };
  for (const [i, [key]] of order.entries()) g = red(g, 'g/place', { key, x: 1 + 3 * i, y: 1 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: order.map(([key, total]) => ({ key, total })) });
}
const wall = (gap = null) => { const m = makeMap(13, 5); for (let y = 0; y < 5; y++) setKind(m, 6, y, 's'); if (gap) setKind(m, 6, 2, gap); return m; };

test('@quick sound goes round walls, reaches less far through a closed door, and not through a locked or secret one', () => {
  const a = { x: 4, y: 2 }, b = { x: 8, y: 2 };
  expect(soundTo(makeMap(13, 5), a, b, 60)).toBe(20); expect(inEarshot(wall(), a, b)).toBe(false); expect(inEarshot(wall('O'), a, b)).toBe(true); expect(inEarshot(wall('D'), a, b)).toBe(true); expect(inEarshot(wall('L'), a, b)).toBe(false);
  expect(inEarshot(wall('D'), a, b, new Set(['6,2']))).toBe(false); expect(inEarshot(wall('D'), { x: 1, y: 2 }, { x: 12, y: 2 })).toBe(false); expect(inEarshot(wall('O'), { x: 1, y: 2 }, { x: 12, y: 2 })).toBe(true);
});

test('@quick whoever hides is noticed only by a passive Perception that reaches their Stealth', () => {
  const m = makeMap(13, 5), mon = { x: 1, y: 1 }, open = { key: 'c:a', x: 5, y: 1 }, sly = { key: 'c:b', x: 5, y: 3, stealth: 12 };
  expect(notices(m, mon, [open, sly], 8).map(p => p.key)).toEqual(['c:a']); expect(notices(m, mon, [open, sly], 12).map(p => p.key)).toEqual(['c:a', 'c:b']); expect(notices(m, mon, [sly], 11)).toEqual([]);
});

test('@quick it walks as far as its speed, stops where it is seen, waits at a closed door, and never ends on somebody', () => {
  const p = [{ key: 'c:a', x: 11, y: 2 }], m = makeMap(13, 5);
  expect(approach(m, { x: 0, y: 2 }, p, 30)).toMatchObject({ ft: 30, seen: false }); expect(approach(m, { x: 0, y: 2 }, p, 30, { inSight: x => x >= 3 })).toMatchObject({ x: 3, ft: 15, seen: true });
  expect(approach(wall('D'), { x: 3, y: 2 }, p, 60)).toMatchObject({ x: 5, y: 2 }); expect(approach(wall(), { x: 3, y: 2 }, p, 60)).toBeNull(); expect(approach(m, { x: 10, y: 2 }, p, 30)).toBeNull();
  const lane = makeMap(8, 1), end = approach(lane, { x: 0, y: 0 }, [{ x: 7, y: 0 }], 15, { others: [{ x: 3, y: 0, sz: 1 }] }); expect(end.x).toBe(2);
});

test('@quick the private place in the order: once a round, when its initiative is passed, or as the round ends', () => {
  const e = (turn, round) => ({ order: ['c:a', 'm:x'], init: { 'c:a': 15, 'm:x': 8 }, turn, round });
  expect(dueRound({ total: 10, acted: 1 }, e(0, 2))).toBe(0); expect(dueRound({ total: 10, acted: 1 }, e(1, 2))).toBe(2); expect(dueRound({ total: 10, acted: 2 }, e(1, 2))).toBe(0); expect(dueRound({ total: 3, acted: 1 }, e(1, 2))).toBe(0); expect(dueRound({ total: 3, acted: 1 }, e(0, 3))).toBe(2);
});

test('@quick a foe out of sight keeps its place, does not end the fight, and comes back; only the DM can do it', () => {
  const g = table(), v = red(g, 'g/veil', { key: 'm:Orc 1' }); expect(red(g, 'g/veil', { key: 'm:Orc 1' }, 'p1')).toBe(g); expect(red(g, 'g/veil', { key: 'c:a' })).toBe(g);
  expect(v.pos['m:Orc 1']).toBeUndefined(); expect(v.enc).toMatchObject({ phase: 'combat', order: g.enc.order, lost: { 'm:Orc 1': true } }); expect(v.enc.unseen).toBeUndefined();
  const w = red(v, 'g/veil', { key: 'm:Orc 2' }); expect(w.enc.phase).toBe('combat'); expect(w.enc.unseen).toEqual({ round: 1, turn: 0 });
  const t2 = red(w, 'g/endturn', {}); expect(activeKey(t2)).toBe('m:Orc 1'); expect(nowState(t2, 'dm', { isDM: true, autoMon: false })).toMatchObject({ actions: [{ id: 'end-turn' }] }); expect(nowState(t2, 'dm', { isDM: true, autoMon: false }).text).toContain('out of sight');
  const back = red(t2, 'g/place', { key: 'm:Orc 1', x: 6, y: 3, ft: 15 }); expect(back.enc.lost).toEqual({ 'm:Orc 2': true }); expect(back.enc.unseen).toBeUndefined(); expect(back.use['m:Orc 1']).toMatchObject({ ft: 15, came: true });
  expect(red(red(g, 'g/down', { key: 'm:Orc 2' }), 'g/unplace', { key: 'm:Orc 1' }).enc.phase).toBe('free');   // a token the DM takes off is out, as before
  let last = red(red(g, 'g/down', { key: 'm:Orc 2' }), 'g/veil', { key: 'm:Orc 1' }); expect(last.enc.phase).toBe('combat'); expect(red(last, 'g/down', { key: 'm:Orc 1' }).enc.phase).toBe('free'); expect(red(last, 'g/unplace', { key: 'm:Orc 1' }).enc.phase).toBe('free');
});

test('@quick after a full round with no foe in sight the DM, and only the DM, may end the fight; the escaped give no XP', () => {
  let g = red(red(table(), 'g/down', { key: 'm:Orc 2' }), 'g/veil', { key: 'm:Orc 1' }); const has = (x, me, isDM) => nowState(x, me, { isDM }).actions.some(a => a.id === 'call-off');
  expect(quietFight(g)).toBe(false); expect(red(g, 'g/enc', { calm: true })).toBe(g);
  g = red(red(g, 'g/endturn', {}), 'g/endturn', {}); expect(g.enc.round).toBe(2); expect(quietFight(g)).toBe(true); expect(has(g, 'dm', true)).toBe(true); expect(has(g, 'p1', false)).toBe(false); expect(red(g, 'g/enc', { calm: true }, 'p1')).toBe(g);
  const o = red(g, 'g/enc', { calm: true }); expect(o.enc.phase).toBe('free'); expect(o.enc.lost).toBeUndefined(); expect(o.award.foes).toEqual(['Orc 2']); expect(red(o, 'g/place', { key: 'm:Orc 1', x: 5, y: 3 }).enc.phase).toBe('rolling');
});

test('@quick by itself such a fight ends after three rounds, not before', () => {
  let g = red(red(table(), 'g/down', { key: 'm:Orc 2' }), 'g/veil', { key: 'm:Orc 1' }); const at = g.enc.round; let n = 0; while (!calmDue(g) && n++ < 40) g = red(g, 'g/endturn', {});
  expect(g.enc.round).toBe(at + 3); expect(calmDue(red(g, 'g/place', { key: 'm:Orc 1', x: 5, y: 3 }))).toBe(false);
});
test('@quick the turn of a foe out of sight is played off the board, once, and then ends', async () => {
  let g = red(red(table(), 'g/veil', { key: 'm:Orc 1' }), 'g/endturn', {}); const sent = [], crept = [], state = {};
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = red(g, k, d); }, emit() {} }, opts = { autoMonsters: true, delay: 0, creep: (x, k) => { crept.push(k); return false; } };
  tickBots(t, g, { bag: {}, monsterInfo: () => ({}) }, state, opts); tickBots(t, g, { bag: {}, monsterInfo: () => ({}) }, state, opts); await new Promise(r => setTimeout(r, 30));
  expect(crept).toEqual(['m:Orc 1']); expect(sent).toEqual(['g/endturn']); expect(activeKey(g)).toBe('m:Orc 2');
});

test('two phones: a door shuts and the orc is gone for the player; a second one nobody met is never in the log; it opens and both can come', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  const cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
  await page.evaluate(async c => {
    const [{ putRawLocal }, { makeMap, setKind, encode }] = await Promise.all([import('/src/map/mappane.js'), import('/src/map/grid.js')]), m = makeMap(14, 7), t = window.__pdTable; window.__ops = []; const send = t.submit.bind(t); t.submit = (k, d) => { window.__ops.push(JSON.stringify([k, d])); return send(k, d); };
    for (let y = 0; y < 7; y++) setKind(m, 6, y, 's'); setKind(m, 6, 3, 'O'); const dark = []; for (let y = 0; y < 7; y++) for (let x = 0; x < 14; x++) dark.push(x + ',' + y);
    localStorage.setItem('md.table.automon', '0'); localStorage.setItem('md.table.los', '1');
    putRawLocal(t, JSON.stringify({ enc: encode(m), unrevealed: dark, secret: [], label: 'Two rooms', staged: { 'm:Orc 1': { x: 9, y: 3, sz: 1, reach: 5, auto: true }, 'm:Ogre 7': { x: 7, y: 0, sz: 1, reach: 5, auto: true } }, hiddenRows: ['Orc 1', 'Ogre 7'], loot: [] }));
    t.submit('g/place', { key: 'c:' + c, x: 2, y: 3 });
  }, cid);
  await until(page, c => window.__pdTable.view().game.map.label === 'Two rooms' && (window.__pdTable.view().game.pos['c:' + c] || window.__pdTable.submit('g/place', { key: 'c:' + c, x: 2, y: 3 }), !!window.__pdTable.view().game.pos['c:' + c]), cid);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  await until(b, () => { const g = window.__pdTable.view().game; return g.enc && g.enc.phase === 'combat' && !!g.pos['m:Orc 1']; });
  const local = () => page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable));
  await expect.poll(async () => { const l = (await local()).lurk; return l && Object.keys(l.rolls); }).toEqual(['m:Ogre 7']);
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn][0] === 'm') t.submit('g/endturn', {}); });   // whose turn it is does not leave the board
  await until(b, () => { const e = window.__pdTable.view().game.enc; return e.order[e.turn][0] === 'c'; });
  const door = k => page.evaluate(async k => { const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, j = JSON.parse(M.rawLocal(t)), m = G.decode(j.enc); G.setKind(m, 6, 3, k); M.putRawLocal(t, JSON.stringify({ ...j, enc: G.encode(m) })); t.emit('state'); }, k);
  await door('D');
  await until(b, () => { const g = window.__pdTable.view().game; return !g.pos['m:Orc 1'] && g.enc.lost['m:Orc 1']; });
  expect(await b.evaluate(() => window.__pdTable.view().game.enc.phase)).toBe('combat'); expect((await local()).staged['m:Orc 1']).toMatchObject({ x: 9, y: 3 });
  for (const p of [page, b]) { await openSheet(p, 'turns'); expect(await p.evaluate(() => { const r = document.querySelector('#tabledrawer [data-lost]').getBoundingClientRect(); return r.width > 2 * r.height; }), 'the tag is one line, not a blob (P18-1 b)').toBe(true); await closeSheet(p); }
  await b.evaluate(() => document.querySelector('#tabledrawer canvas').scrollIntoView({ block: 'center' })); await b.screenshot({ path: 'test-results/shots/pd348-23-gone.png' });
  expect((await page.evaluate(() => window.__ops.join('\n')))).not.toContain('Ogre'); expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view()))).not.toContain('Ogre');
  for (const p of [page, b]) await openSheet(p, 'turns');   // built only while it is open (MD-160)
  await expect(page.locator('#tabledrawer .prow', { hasText: 'Ogre 7' })).toContainText(String((await local()).lurk.rolls['m:Ogre 7'].total)); await expect(b.locator('#tabledrawer [data-lurkers]')).toHaveCount(0);   // the DM's list has it, the player's does not
  for (const p of [page, b]) await closeSheet(p);
  await page.evaluate(() => document.querySelector('#tabledrawer canvas').scrollIntoView({ block: 'center' })); await page.screenshot({ path: 'test-results/shots/pd348-23-dm.png' });
  await door('O'); await until(b, () => { const g = window.__pdTable.view().game; return !!g.pos['m:Orc 1'] && !(g.enc.lost || {})['m:Orc 1']; });
  const rolled = (await local()).lurk.rolls['m:Ogre 7'].total;
  await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, j = JSON.parse(M.rawLocal(t)); j.staged['m:Ogre 7'] = { ...j.staged['m:Ogre 7'], x: 8, y: 3 }; M.putRawLocal(t, JSON.stringify(j)); t.emit('state'); });
  await until(b, () => { const g = window.__pdTable.view().game; return !!g.pos['m:Ogre 7'] && (g.enc.init['m:Ogre 7'] !== undefined || (g.enc.join || []).some(j => j.key === 'm:Ogre 7')); });
  expect(await b.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.init['m:Ogre 7'] ?? e.join.find(j => j.key === 'm:Ogre 7').total; })).toBe(rolled);   // it joins with what it rolled in private
  await door('D'); await until(b, () => { const e = window.__pdTable.view().game.enc; return e.lost && e.lost['m:Orc 1']; }); await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Orc 1' }));
  await expect.poll(async () => Object.keys((await local()).staged)).not.toContain('m:Orc 1');   // killed out of sight: gone for good, not back on its feet when the door opens
});

test('the DM walks a monster out of the party\'s sight by two taps, before a fight and on its own turn in one; where it stands stays on the DM\'s device (PD-428, owner)', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const b = await twoPlayers(app, page, context); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  const cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
  await page.evaluate(async c => {
    const [{ putRawLocal }, { makeMap, setKind, encode }] = await Promise.all([import('/src/map/mappane.js'), import('/src/map/grid.js')]), m = makeMap(12, 5), t = window.__pdTable; window.__ops = []; const send = t.submit.bind(t); t.submit = (k, d) => { window.__ops.push(JSON.stringify([k, d])); return send(k, d); };
    for (let y = 0; y < 5; y++) if (y !== 2) setKind(m, 5, y, 's'); const dark = []; for (let y = 0; y < 5; y++) for (let x = 0; x < 12; x++) dark.push(x + ',' + y);
    localStorage.setItem('md.table.automon', '0'); localStorage.setItem('md.table.los', '1');
    putRawLocal(t, JSON.stringify({ enc: encode(m), unrevealed: dark, secret: [], label: 'Gap', staged: { 'm:Orc 1': { x: 7, y: 2, sz: 1, reach: 5, auto: true } }, hiddenRows: ['Orc 1'], loot: [] }));
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 });
  }, cid);
  await until(page, c => window.__pdTable.view().game.map.label === 'Gap' && (window.__pdTable.view().game.pos['c:' + c] || window.__pdTable.submit('g/place', { key: 'c:' + c, x: 1, y: 2 }), !!window.__pdTable.view().game.pos['c:' + c]), cid);
  const shown = () => until(b, () => { const p = window.__pdTable.view().game.pos['m:Orc 1']; return p && p.x === 7 && p.y === 2; }), local = () => page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable));
  const tap = async (x, y) => { const cv = page.locator('#tabledrawer canvas'); await cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 })); };
  const status = page.locator('#tabledrawer .mapstatus');
  await shown(); expect(await b.evaluate(() => window.__pdTable.view().game.map.cells[7])).toBe('u');
  // while nobody fights
  await tap(7, 2); await tap(7, 0); await expect(status).toContainText('10 ft out of the party\'s sight'); await tap(7, 0);
  await until(b, () => !window.__pdTable.view().game.pos['m:Orc 1']); await expect(status).toContainText('Only you see where it stands');
  expect((await local()).staged['m:Orc 1']).toMatchObject({ x: 7, y: 0 });
  // back into view, then the same on its own turn
  await tap(7, 0); await tap(7, 2); await shown();
  await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await until(b, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat' && e.order.includes('m:Orc 1'); });
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] !== 'm:Orc 1') t.submit('g/endturn', {}); });
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] === 'm:Orc 1'; });
  await tap(7, 2); await tap(7, 0); await expect(status).toContainText('out of the party\'s sight'); await tap(7, 0);
  await until(b, () => { const g = window.__pdTable.view().game; return !g.pos['m:Orc 1'] && g.enc.lost && g.enc.lost['m:Orc 1'] && g.enc.phase === 'combat'; });
  expect((await local()).staged['m:Orc 1']).toMatchObject({ x: 7, y: 0 });
  expect(await page.evaluate(() => window.__ops.filter(o => /"x":7,"y":[01]\b/.test(o)))).toEqual([]);   // the squares in the dark were never sent
  await page.getByRole('button', { name: 'End turn' }).first().click(); await until(page, () => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== 'm:Orc 1'; });
});

test('Full auto: a fight whose last foe has gone out of sight does not go on for ever (playtest: round 94)', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback', seed: 5 }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); t.submit('g/mode', { pace: 'ludicrous' }); S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, place: 1 }); });
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; });
  await page.evaluate(() => { const t = window.__pdTable, g = () => t.view().game, m = g().map, at = m.cells.findIndex((c, i) => c === 'o' && !Object.values(g().pos).some(p => p.y * m.w + p.x === i)); window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin 91', hp: { cur: 7, max: 7 }, ac: 15, total: 1 }] };
    t.submit('g/place', { key: 'm:Goblin 91', x: at % m.w, y: Math.floor(at / m.w) }); if (g().enc.phase !== 'combat') t.submit('g/init', { rolls: Object.keys(g().pos).map((k, i) => ({ key: k, total: k[0] === 'm' ? 1 : 20 - i })) }); t.submit('g/veil', { key: 'm:Goblin 91' }); });
  expect(await page.evaluate(() => { const e = window.__pdTable.view().game.enc; return [e.phase, !!e.unseen]; })).toEqual(['combat', true]);
  await page.evaluate(() => { const t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.emit('state'); });
  await page.waitForFunction(() => (window.__pdTable.view().game.enc || {}).phase !== 'combat', null, { timeout: 45000 });
});

test('@quick MD-70: one hides first and the last one in sight falls after it: that fight ends by itself too', () => {
  let g = red(red(table(), 'g/veil', { key: 'm:Orc 1' }), 'g/down', { key: 'm:Orc 2' }); const at = g.enc.round; expect(g.enc.phase).toBe('combat');
  let n = 0; while (!calmDue(g) && n++ < 40) g = red(g, 'g/endturn', {});
  expect(g.enc.round).toBe(at + 3); expect(red(g, 'g/enc', { calm: true }).enc.phase).toBe('free');
  expect(red(g, 'g/place', { key: 'm:Orc 1', x: 5, y: 3 }).enc.unseen).toBeUndefined();   // it shows itself again: the fight goes on
});

test('@quick MD-73: four rounds in which nobody does a thing, or eight of walking about, are a standoff; a blow, or a round taken back, starts the count again', () => {
  const at = (round, k, id = k, n = 1) => ({ enc: { phase: 'combat', n, round }, events: [{ id: 'x', k: 'hit' }, ...(k ? [{ id, k }] : []), { id: 't' + round, k: 'talk' }] });
  const run = list => list.reduce((m, g) => standoff(m, g), null), due = list => !!run(list).due, rounds = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
  expect(due(rounds(4, r => at(r)))).toBe(false); expect(due(rounds(5, r => at(r)))).toBe(true);
  expect(due([...rounds(4, r => at(r)), at(5, 'miss')])).toBe(false);
  expect(due(rounds(8, r => at(r, 'move', 'm' + r)))).toBe(false); expect(due(rounds(9, r => at(r, 'move', 'm' + r)))).toBe(true); expect(due(rounds(40, r => at(r, 'miss', 'm' + r)))).toBe(false);
  expect(due([...rounds(4, r => at(r)), at(2), at(5)])).toBe(false); expect(due([...rounds(4, r => at(r)), at(5, '', '', 2)])).toBe(false); expect(standoff(null, { enc: { phase: 'free' } })).toBe(null);
  const g = red(table(), 'g/down', { key: 'm:Orc 2' }); expect(quitters(g)).toEqual(['m:Orc 1']);
});

test('MD-73, Full auto: a foe nobody can get at, and that can get at nobody, gives up (playtest: round 660)', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback', seed: 5 }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); t.submit('g/mode', { pace: 'ludicrous' }); S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, place: 1 }); });
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; });
  await page.evaluate(() => { const pd = window.__pd; for (const c of pd.charOps.list()) pd.charOps.edit(c.id, { hp: { cur: 300, max: 300 } }); pd.save(); });   // whoever else is in the scene is not to win: a party that flees never sees the foe give up (MD-204)
  // a square in sight with rock all round it: nothing to walk through, nothing to shoot through
  await page.evaluate(async () => {
    const P = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, g = () => t.view().game; localStorage.setItem('md.table.los', '0');   // with sight on, a walled-in foe would go into hiding instead
    const l = JSON.parse(P.rawLocal(t)), m = G.decode(l.enc), taken = Object.values(g().pos);
    const at = [...Array(m.w * m.h).keys()].map(i => ({ x: i % m.w, y: Math.floor(i / m.w) })).filter(c => c.x > 1 && c.y > 1 && c.x < m.w - 2 && c.y < m.h - 2 && taken.every(p => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) > 2)).at(-1);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) G.setKind(m, at.x + x, at.y + y, x || y ? 's' : 'o'); l.unrevealed = []; l.enc = G.encode(m); P.putRawLocal(t, JSON.stringify(l)); P.publishMap(t, g());
    window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin 91', hp: { cur: 7, max: 7 }, ac: 15, total: 1 }] };
    t.submit('g/place', { key: 'm:Goblin 91', ...at }); if (g().enc.phase !== 'combat') t.submit('g/init', { rolls: Object.keys(g().pos).map((k, i) => ({ key: k, total: k[0] === 'm' ? 1 : 20 - i })) });
    localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.emit('state');
  });
  expect(await page.evaluate(() => { const g = window.__pdTable.view().game; return [g.enc.phase, !!g.pos['m:Goblin 91']]; })).toEqual(['combat', true]);
  await page.waitForFunction(() => window.__pdTable.view().game.events.some(e => /Goblin 91 has had enough, and leaves/.test(e.w || '')), null, { timeout: 60000 });
  expect(await page.evaluate(() => { const g = window.__pdTable.view().game; return [(g.enc || {}).phase, !!g.pos['m:Goblin 91']]; })).toEqual(['free', false]);
});
