// MD-171 (owner, 2026-12-29): sneak rooms: the party spots the enemies first, and may creep by.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { sneakDue } from '../src/table/sneak.js';
import { unaware } from '../src/table/quiet.js';
import { aurasDue } from '../src/table/aura.js';
import { voteOpen, gotAway } from '../src/table/flight.js';
import { fleePlan } from '../src/table/fleebot.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 7, cells: Array.from({ length: 168 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries('abcd'.split('').map(c => ['s' + c, { seat: true, bot: true, card: { cid: c, name: c.toUpperCase(), cls: 'Fighter', level: 1, hp: { cur: 10, max: 10 }, ac: 12, speed: 30, conds: [] } }])) };
  'abcd'.split('').forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c, x: 5 + i, y: 3 }); }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 14, y: 3 });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })).concat([{ key: 'm:Orc 1', total: 5 }]) });
}
const quiet = g => red(red(g, 'g/quiet', {}), 'g/flightway', { x: 18, y: 3, dir: 'e' }), all = (g, v) => red(g, 'g/flightvote', { v, keys: ['c:a', 'c:b', 'c:c', 'c:d'] }), O = 'm:Orc 1', log = g => JSON.stringify(g.elog), ends = (g, i) => { while (i--) g = red(g, 'g/endturn', {}); return g; };

test('@quick a sneak room comes after two fights, one in eight, two fights apart, and the house rule turns it off', () => {
  const at = (combats, o = {}) => ({ combats, ...o }), yes = () => 0; let drawn = 0;
  expect(sneakDue(at(1), null, () => { drawn++; return 0; })).toBe(false); expect(drawn).toBe(0); expect(sneakDue(at(2), null, yes)).toBe(true); expect(sneakDue(at(2), null, () => .2)).toBe(false); expect(sneakDue(at(3), 2, yes)).toBe(false); expect(sneakDue(at(4), 2, yes)).toBe(true); expect(sneakDue(at(4, { allow: { sneak: 'off' } }), null, yes)).toBe(false);
});
test('@quick only the DM opens the vote, once; creeping by, nobody gives chase, nobody strikes at them, and the last one out ends it', () => {
  const g0 = fight(); expect(red(g0, 'g/quiet', {}, 'ann')).toBe(g0); const off = red(g0, 'g/allowset', { sneak: 'off' }); expect(red(off, 'g/quiet', {})).toBe(off);
  const g = quiet(g0); expect(voteOpen(g)).toBe(true); expect(g.flight).toMatchObject({ quiet: true, st: 'ask' }); expect(red(g, 'g/quiet', {})).toBe(g); expect(unaware(g, O)).toBe(true); expect(unaware(g0, O)).toBe(false);
  let c = all(g, 'flee'); expect(c.flight).toMatchObject({ st: 'flee', quiet: true }); expect(log(c)).toContain('The party creeps by (4 to creep by, 0 to attack)'); expect(red(c, 'g/creep', { key: 'c:a', total: 9, ok: true }, 'ann')).toBe(c);
  c = { ...c, pos: { ...c.pos, 'c:a': { ...c.pos['c:a'], x: 13, y: 3 } } }; c = red(c, 'g/creep', { key: 'c:a', total: 15, ok: true }); expect(log(c)).toContain('A moves without a sound (Stealth 15)'); expect(red(c, 'g/creep', { key: 'c:a', total: 3, ok: false }), 'once each').toBe(c);
  const past = red(c, 'g/move', { key: 'c:a', from: { x: 13, y: 3 }, path: [{ x: 13, y: 4 }, { x: 14, y: 5 }, { x: 15, y: 5 }, { x: 16, y: 5 }] }); expect(past.pos['c:a'].x).toBe(16); expect(past.oa).toEqual([]);
  let o = { ...c, pos: Object.fromEntries(Object.entries(c.pos).map(([k, p], i) => [k, k[0] === 'c' ? { ...p, x: 17, y: 1 + i } : p])) }; o = { ...o, pos: { ...o.pos, 'c:a': { ...o.pos['c:a'], y: 2 }, 'c:b': { ...o.pos['c:b'], y: 3 }, 'c:c': { ...o.pos['c:c'], y: 4 }, 'c:d': { ...o.pos['c:d'], x: 18, y: 4 } } }; const ran = (o.tally || {}).ran | 0;
  for (const k of 'abcd') o = red(o, 'g/out', { key: 'c:' + k }); expect(gotAway(o)).toBe(true); expect(o.flight.quiet).toBe(true); expect(log(o)).toContain('crept by, and nobody noticed'); expect((o.tally || {}).ran | 0).toBe(ran);
});
test('@quick heard once more than half have failed: the fight is on; with somebody out already the others run', () => {
  let g = all(quiet(fight()), 'flee'); for (const k of 'ab') g = red(g, 'g/creep', { key: 'c:' + k, total: 4, ok: false }); expect(unaware(g, O), 'half may fail').toBe(true); const out = { ...g, flight: { ...g.flight, out: ['c:d'] }, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => k !== 'c:d')) };
  g = red(g, 'g/creep', { key: 'c:c', total: 5, ok: false }); expect(g.flight.st).toBe('stand'); expect(g.flight.quiet).toBeUndefined(); expect(unaware(g, O)).toBe(false); expect(log(g)).toContain('The enemies hear them: the fight is on');
  const run = red(out, 'g/creep', { key: 'c:c', total: 5, ok: false }); expect(run.flight).toMatchObject({ st: 'flee', out: ['c:d'] }); expect(run.flight.quiet).toBeUndefined();
  const hit = red(all(quiet(fight()), 'flee'), 'g/elog', { key: 'c:a', text: 'A hits Orc 1', ev: { k: 'hit', a: 'c:a', t: O, w: 'hits' } }); expect(hit.flight.quiet).toBeUndefined(); expect(log(hit)).toContain('The enemies are alarmed');
});
test('@quick attacked instead, each of them loses its first turn and no more', () => {
  let g = all(quiet(fight()), 'stand'); expect(g.flight).toMatchObject({ st: 'stand', quiet: true }); expect(log(g)).toContain('The party attacks'); expect(unaware(g, O)).toBe(true); g = ends(g, 4); expect(g.enc.order[g.enc.turn]).toBe(O); expect(unaware(g, O)).toBe(true); g = ends(g, 1); expect(g.enc.round).toBe(2); expect(unaware(g, O)).toBe(false);
  const no = red(red(fight(), 'g/quiet', {}), 'g/flightway', { none: true }); expect(no.flight.st).toBe('stand'); expect(unaware(no, O)).toBe(true); expect(log(no)).toContain('no way past them');
});
test('@quick a medusa that has not noticed them turns nobody to stone', () => {
  const M = 'm:Medusa 1', put = g => { const { [O]: p, ...pos } = g.pos; return { ...g, pos: { ...pos, [M]: { ...p, x: 9 } }, enc: { ...g.enc, order: g.enc.order.map(k => k === O ? M : k) } }; };
  expect(aurasDue(put(fight())).map(a => a.by)).toEqual([M]); expect(aurasDue(put(all(quiet(fight()), 'flee')))).toEqual([]);
});
test('@quick a bot creeps at a walk', () => {
  const g = all(quiet(fight()), 'flee'), p = fleePlan(g, { key: 'c:d', speed: 30, hp: 10, maxHp: 10, powers: [] }); expect(p.map(s => s.t)).toEqual(['move', 'endturn']); expect(p[0].path.length).toBeLessThanOrEqual(6);
});

async function hall(page, app, w, mode, many = 3) {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < many; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(m => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, m), mode);
}
test('a sneak room is laid out on this device only, without a mimic', async ({ app, page }) => {
  test.setTimeout(90000); await hall(page, app, 390, 'manual');
  const r = await page.evaluate(async () => {
    const E = await import('/src/table/encpane.js'), T = await import('/src/map/scenetables.js'), P = await import('/src/table/scenepane.js'), M = await import('/src/map/mappane.js'), { mulberry32 } = await import('/src/rand.js'), t = window.__pdTable, key = 'md.table.sneak.' + t.meta.roomId, wait = ms => new Promise(f => setTimeout(f, ms));
    const row = (id, x) => 1 + T.tableOf(id).list.findIndex(p => p.id === x), scene = { ...T.rollAll(), size: 5, layout: 4, place: row('place', 'crypt'), trouble: row('trouble', 'guards'), prize: row('prize', 'coins') };
    P.beginScene(t, t.view().game, scene, mulberry32(3)); for (let i = 0; i < 60 && !t.view().game.enc; i++) await wait(200); t.submit('g/enc', { end: true }); const from = t.ops.size, read = () => JSON.parse(localStorage.getItem(key) || '{}');
    let got = null; for (let i = 1; i < 200 && !got; i++) { E.populate(t, { ...t.view().game, combats: 2 }, window.__pd, mulberry32(i), scene); if (read().map) got = i; }
    const out = { got, kept: read(), label: t.view().game.map.label, mimic: Object.values(M.loadLocal(t).chests || {}).some(c => c.mimic), sent: JSON.stringify([...t.ops.values()].slice(from).map(o => o.k)) }; E.populate(t, { ...t.view().game, combats: 3 }, window.__pd, mulberry32(1), scene); return { ...out, after: read() };
  });
  expect(r.got).toBeTruthy(); expect(r.kept).toEqual({ last: 2, map: r.label }); expect(r.mimic).toBe(false); expect(r.sent).not.toContain('g/quiet'); expect(r.after).toEqual({ last: 2 });
});
for (const w of [390, 320]) test(`Full auto: creep by, or attack? They see a way past, and every one of them gets there (${w} px)`, async ({ app, page }) => {
  test.setTimeout(180000); await hall(page, app, w, 'auto', 4);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; { const seen = []; window.__pd.nerve = id => { if (!seen.includes(id)) seen.push(id); return seen.indexOf(id) % 2 ? -50 : 50; }; } Math.random = () => .9;
    const cells = Array(24 * 9).fill('o'), all = cells.map((_, i) => i % 24 + ',' + Math.floor(i / 24)); loadMapRecord(t, { enc: encode({ w: 24, h: 9, cells }), unrevealed: all.filter(s => +s.split(',')[0] > 17), secret: [], name: 'Old hall', entries: [{ x: 0, y: 2, name: 'In' }, { x: 23, y: 2, name: 'Out' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.sneak.' + t.meta.roomId, JSON.stringify({ last: 0, map: t.view().game.map.label }));
    pd.bag.init = { round: 1, turn: 0, rows: [1, 2].map(i => ({ name: 'Goblin ' + i, hp: { cur: 60, max: 60 }, ac: 15, total: 30 })) }; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 5 + i, y: 2 })); [1, 2].forEach(i => t.submit('g/place', { key: 'm:Goblin ' + i, x: 14, y: 5 + i })); t.submit('g/enc', {}); });
  const card = page.locator('#tabledrawer [data-question] [data-flight]'); await expect(card).toContainText('They have not noticed you. Creep by, or attack?', { timeout: 15000 }); await expect(card.locator('[data-tie]')).toHaveText(/^Moving on in \d+: $/, { timeout: 20000 });
  expect(await page.evaluate(() => window.__pdTable.view().game.flight.at), 'the far way out, which nobody had seen').toMatchObject({ x: 23, y: 2 });
  for (const b of await card.getByRole('button').all()) await expect.poll(async () => { const r = await b.boundingBox(); return !!r && r.height >= 44 && r.x >= 0 && r.x + r.width <= w; }).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `test-results/shots/sneak-${w}.png` });
  await card.getByRole('button', { name: 'Creep by' }).click();
  await page.waitForFunction(() => [...window.__pdTable.ops.values()].some(o => o.k === 'g/leave' || (o.k === 'g/out')) && /crept by/.test(JSON.stringify([...window.__pdTable.ops.values()].length && window.__pdTable.view().game.elog)) || (window.__pdTable.view().game.flight || {}).st === 'gone', null, { timeout: 90000 });
  const r = await page.evaluate(() => { const l = [...window.__pdTable.ops.values()]; return { creep: l.filter(o => o.k === 'g/creep').map(o => o.d.ok), foes: l.filter(o => o.k === 'g/move' && o.d.key[0] === 'm').length, sent: JSON.stringify(l.filter(o => o.k === 'g/creep').map(o => Object.keys(o.d))) }; }); expect(r.creep).toEqual([true, true, true, true]); expect(r.foes, 'no enemy stirred').toBe(0); expect(r.sent).not.toMatch(/dc|passive/);
});
