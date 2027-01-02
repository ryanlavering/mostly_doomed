// MD-53 (owner, 2026-12-24): half the party down in a fight: the rest vote to stand or flee, carry their wounded to the nearest way out, and go on without a rest.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { nerveOf } from '../src/rulesets/5e/nerve.js';
import { standChance, castVote, nearestWay, noBetter, fleePlan, toFetch } from '../src/table/fleebot.js';
import { voteOpen, gotAway, voters, rallied } from '../src/table/flight.js';
import { dragOf } from '../src/table/npc.js';
import { playTurn, meOf, spentNow, tickBots } from '../src/table/botrun.js';
import { legalActions } from '../src/table/palette.js';
import { handsFor } from '../src/table/hands.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Four in a row at x 5 to 8, foes at the right, the way out at 1,3. */
function fight(foes = [['Orc 1', 14]], o = {}) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 7, cells: Array.from({ length: 168 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries('abcd'.split('').map((c, i) => [i ? 's' + c : 'ann', { ...(i ? { seat: true, bot: true } : {}), card: { cid: c, name: c.toUpperCase(), cls: 'Fighter', level: 1, hp: { cur: 10, max: 10 }, ac: 12, speed: 30, conds: [] } }])) };
  'abcd'.split('').forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c, x: 5 + i, y: 3 }); }); for (const [k, x, y = 3] of foes) g = red(g, 'g/place', { key: 'm:' + k, x, y });
  if (o.before) g = o.before(g); g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })).concat(foes.map(([k], i) => ({ key: 'm:' + k, total: 5 - i }))) });
}
const down = (g, ...l) => l.reduce((x, c) => red(x, 'g/down', { key: 'c:' + c }), g), way = g => red(g, 'g/flightway', { x: 1, y: 3, dir: 'w' });
const flee = g => red(red(way(g), 'g/flightvote', { v: 'flee', keys: ['c:a'] }, 'ann'), 'g/flightvote', { v: 'flee', keys: ['c:b', 'c:c', 'c:d'] });
const turn = (g, k) => { for (let i = 0; i < 12 && g.enc.order[g.enc.turn] !== k; i++) g = red(g, 'g/endturn', {}); return g; };
const log = g => (g.elog || []).map(x => x.text || x).join('\n');

test('@quick asked when half is down, not before; each votes for their own; a coin settles a tie; the next to fall is a new question', () => {
  let g = down(fight(), 'd'); expect(g.flight).toBe(null); g = down(g, 'c'); expect(voteOpen(g)).toBe(true); expect(g.flight).toMatchObject({ st: 'ask', downs: 2, at: null });
  const t = g.enc.turn; expect(red(g, 'g/endturn', {}, 'ann').enc.turn).toBe(t); expect(red(g, 'g/move', { key: 'c:a', from: { x: 5, y: 3 }, path: [{ x: 4, y: 3 }] }, 'ann')).toBe(g);   // the turns wait
  expect(red(g, 'g/flightway', { x: 1, y: 3 }, 'ann')).toBe(g); g = way(g); expect(g.flight.at).toEqual({ x: 1, y: 3, dir: 'w' });
  expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:b'] }, 'ann')).toBe(g); expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:a'] })).toBe(g); expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:c'] })).toBe(g);   // not another's, not a player's by the DM, not the fallen's
  g = red(g, 'g/flightvote', { v: 'flee', keys: ['c:a'] }, 'ann'); expect(g.flight.st).toBe('ask'); const even = red(g, 'g/flightvote', { v: 'stand', keys: ['c:b'] }), tie = red(even, 'g/flightvote', { count: true, coin: 'stand' }), ran = red(even, 'g/flightvote', { count: true, coin: 'flee' }); expect(even.flight.st).toBe('ask'); expect(red(even, 'g/flightvote', { count: true, coin: 'flee' }, 'ann')).toBe(even); expect(tie.flight.st).toBe('stand'); expect(log(tie)).toContain('stands and fights by the toss of a coin (1 to flee, 1 to stand)'); expect(ran.flight.st).toBe('flee'); expect(log(ran)).toContain('flees by the toss of a coin (1 to flee, 1 to stand)');
  expect(red(tie, 'g/endturn', {}, 'ann').flight.st).toBe('stand'); expect(red(g, 'g/flightvote', { count: true }).flight.st).toBe('flee');   // the DM need not wait for somebody who is away
  let up = red(tie, 'g/revive', { key: 'c:c' }); expect(up.flight.downs).toBe(1); up = down(up, 'c'); expect(voteOpen(up)).toBe(true);
  expect(down(red(fight(), 'g/allowset', { flee: 'off' }), 'c', 'd').flight).toBe(null); expect(red(down(fight(), 'c', 'd'), 'g/flightway', { none: true }).flight.st).toBe('stand');
});
test('@quick a way out nobody has seen is refused, and whoever was already out cold did not fall in this fight', () => {
  let g = down(fight(), 'c', 'd'); const m = { w: 24, h: 7, cells: [...g.map.cells] }; m.cells[3 * 24 + 1] = 'u'; g = red(g, 'g/map', { enc: encode(m), label: 'T' }); expect(way(g).flight.at).toBe(null);
  const g2 = fight([['Orc 1', 14]], { before: x => ({ ...x, dying: { 'c:c': { s: 3, f: 0, st: 'stable' }, 'c:d': { s: 3, f: 0, st: 'stable' } } }) }); expect(voteOpen(g2)).toBe(false); expect(voteOpen(down(g2, 'b'))).toBe(true);
});
test('@quick carrying: only next to them, two at most, slower for each; they go along, and are laid down when the carrier falls or they wake', () => {
  let g = turn(flee(down(fight(), 'c', 'd')), 'c:b'); expect(red(g, 'g/carry', { key: 'c:d', by: 'c:b' })).toBe(g); expect(red(g, 'g/carry', { key: 'c:a', by: 'c:b' })).toBe(g);
  g = red(g, 'g/carry', { key: 'c:c', by: 'c:b' }); expect(g.carry).toEqual({ 'c:c': 'c:b' }); expect(g.pos['c:c']).toMatchObject({ x: 6, y: 3 }); expect(dragOf(g, 'c:b')).toBe(2);
  g = red(g, 'g/move', { key: 'c:b', from: { x: 6, y: 3 }, path: [{ x: 6, y: 4 }, { x: 7, y: 4 }] }); expect(g.use['c:b'].ft).toBe(20); expect(g.pos['c:c']).toMatchObject({ x: 7, y: 4 }); expect(g.walks.slice(-2).map(w => w.key)).toEqual(['c:b', 'c:c']);
  g = red(g, 'g/carry', { key: 'c:d', by: 'c:b' }); expect(dragOf(g, 'c:b')).toBe(3); const at = x => Object.values(x.pos).map(p => p.x + ',' + p.y);
  const fell = down(g, 'b'); expect(fell.carry).toEqual({}); expect(new Set(at(fell)).size).toBe(5);
  const woke = red(g, 'g/revive', { key: 'c:c' }); expect(woke.carry).toEqual({ 'c:d': 'c:b' }); expect([woke.pos['c:c'].x, woke.pos['c:c'].y]).not.toEqual([7, 4]);
  const laid = red(g, 'g/carry', { key: 'c:d', by: null }); expect(laid.carry).toEqual({ 'c:c': 'c:b' }); expect(new Set(at(laid)).size).toBe(4);
});
test('@quick out by the way out: the last one ends the fight, who was not carried is dead, the carried are still out cold in the next place', () => {
  let g = turn(flee(down(fight(), 'c', 'd')), 'c:a'); expect(red(g, 'g/out', { key: 'c:a' }, 'ann')).toBe(g);
  g = { ...g, pos: { ...g.pos, 'c:a': { ...g.pos['c:a'], x: 2, y: 3 }, 'c:b': { ...g.pos['c:b'], x: 2, y: 4 }, 'c:c': { ...g.pos['c:c'], x: 3, y: 4 } } };
  g = red(g, 'g/out', { key: 'c:a' }, 'ann'); expect(g.pos['c:a']).toBeUndefined(); expect(g.enc.order[g.enc.turn]).toBe('c:b'); g = red(g, 'g/carry', { key: 'c:c', by: 'c:b' }); g = red(g, 'g/out', { key: 'c:b' });
  expect(gotAway(g)).toBe(true); expect(g.enc).toBe(null); expect(g.flight).toMatchObject({ out: ['c:a', 'c:b', 'c:c'], left: ['c:d'] }); expect(g.dying['c:d'].st).toBe('dead'); expect(g.dying['c:c'].st).toBe('stable'); expect(g.pos['m:Orc 1']).toBeTruthy(); expect(log(g)).toContain('D was left behind.');
  const next = red(g, 'g/leave', {}); expect(next.flight).toBe(null); expect(next.dying).toMatchObject({ 'c:c': { st: 'stable' }, 'c:d': { st: 'dead' } });
  let h = turn(flee(down(fight(), 'c', 'd')), 'c:a'); h = red({ ...h, pos: { ...h.pos, 'c:a': { ...h.pos['c:a'], x: 1, y: 2 } } }, 'g/out', { key: 'c:a' }); const lost = down(h, 'b'); expect(gotAway(lost)).toBe(true); expect(lost.flight.left).toEqual(['c:b', 'c:c', 'c:d']);   // the last one inside falls: no defeat, one got away
  const won = red(h, 'g/down', { key: 'm:Orc 1' }); expect(won.enc.phase).toBe('free'); expect(won.flight).toBe(null); expect(won.pos['c:a']).toBeTruthy();   // the foes fall after all
});
test('@quick leaving a foe\'s side on the run brings the usual opportunity attack', () => {
  let g = turn(flee(down(fight([['Orc 1', 5, 4]]), 'c', 'd')), 'c:a'); g = red(g, 'g/move', { key: 'c:a', from: { x: 5, y: 3 }, path: [{ x: 4, y: 3 }, { x: 3, y: 3 }, { x: 2, y: 3 }] }, 'ann'); expect(g.oa.map(o => o.reactor)).toEqual(['m:Orc 1']);
});

test('@quick bots vote by alignment, class and species, and the dice decide', () => {
  expect(nerveOf({ class: 'Barbarian', species: 'Half-Orc', alignment: 'lg' })).toBe(7); expect(nerveOf({ class: 'Rogue', species: 'Gnome', alignment: 'ne' })).toBe(-5); expect(nerveOf({ class: 'Druid', species: 'Human', alignment: 'n' })).toBe(0); expect(nerveOf({})).toBe(0);
  const g = down(fight([['Orc 1', 14], ['Orc 2', 15]]), 'c', 'd'), p = (k, f = 1) => standChance(g, 'c:a', k, f); expect(p(7)).toBeGreaterThan(p(0)); expect(p(0)).toBeGreaterThan(p(-5)); expect(p(0, .1)).toBeLessThan(p(0)); expect(p(99)).toBe(95); expect(p(-99)).toBe(5);
  expect(castVote(g, 'c:a', 0, 1, () => 0).v).toBe('stand'); expect(castVote(g, 'c:a', 0, 1, () => .999).v).toBe('flee');
});
test('@quick the nearest way out for all together, seen ones only; out of doors the edge counts', () => {
  const g = down(fight(), 'c', 'd'), ways = [{ x: 23, y: 3, name: 'Far' }, { x: 0, y: 3, name: 'Near' }]; expect(nearestWay(g, ways)).toEqual({ x: 0, y: 3, dir: 'w' }); expect(nearestWay(g, [])).toBe(null); expect(nearestWay(g, [], true).dir).toBe('n');
  expect(nearestWay(g, ways, false, new Map([['w', 1]]))).toEqual({ x: 23, y: 3, dir: 'e' }); expect(nearestWay(g, [ways[1]], false, new Map([['w', 1]]))).toEqual({ x: 0, y: 3, dir: 'w' });   // MD-246: back to those they ran from only when there is no other way
  const m = { ...g.map, cells: [...g.map.cells] }; m.cells[3 * 24] = 'u'; expect(nearestWay({ ...g, map: m }, ways)).toEqual({ x: 23, y: 3, dir: 'e' });
  const wall = makeMap(24, 7); for (let y = 0; y < 7; y++) setKind(wall, 3, y, 's'); expect(nearestWay({ ...g, map: wall }, ways)).toEqual({ x: 23, y: 3, dir: 'e' });
});

test('@quick MD-261: they go back to a room they ran from only when nothing else is in sight, to the one with fewer enemies, and only when those are fewer than here', () => {
  const g0 = down(fight([['Orc 1', 14], ['Orc 2', 15]]), 'c', 'd'), g = { ...g0, map: makeMap(60, 7) }, w = { x: 0, y: 3, name: 'Back' }, far = { x: 59, y: 3, name: 'Far' }, dir = (l, m) => (nearestWay(g, l, false, new Map(m)) || {}).dir;
  expect(dir([w, far], [['w', 1]]), 'another way, however far').toBe('e'); expect(dir([w, far], [['w', 5], ['e', 2]]), 'both lead back: the fewer enemies').toBe('e'); expect(dir([w, far], [['w', 2], ['e', 2]]), 'as many: the nearer').toBe('w');
  const at = { x: 0, y: 3, dir: 'w' }; expect([1, 2, 3].map(n => noBetter(g, at, new Map([['w', n]])))).toEqual([false, true, true]); expect(noBetter(g, at, new Map([['e', 9]]))).toBe(false); expect(noBetter(g, null, new Map())).toBe(false);
  expect(noBetter(red(g0, 'g/down', { key: 'm:Orc 1' }), at, new Map([['w', 1]])), 'one here is beaten').toBe(true);
  const o = red(g0, 'g/flightway', { none: true, back: true }); expect(voteOpen(g0)).toBe(true); expect(o.flight).toMatchObject({ st: 'stand', rally: true }); expect(JSON.stringify(o.events.at(-1))).toContain('leads back');
});

const pdFor = (g, hands = {}) => ({ bag: { characters: [], init: { rows: [] } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', reach: 5, toHit: 0, damage: '1d1' }] }), attacksOf: () => [], handsOf: id => hands[id] || [], charOps: { editItem: () => ({ ok: true }) } });
test('@quick bots fetch the wounded, each their own, and all get out', () => {
  let g = flee(down(fight([['Orc 1', 14]]), 'c', 'd')); const pd = pdFor(g), t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); return g !== o; } }; g = { ...g, cards: { ...g.cards, ann: { ...g.cards.ann, seat: true, bot: true } } };
  expect(toFetch(g, 'c:b', () => 1)).toEqual(['c:c']); expect(toFetch(g, 'c:a', () => 1)).toEqual(['c:d']); expect(toFetch(g, 'c:b', () => 2)).toEqual(['c:c', 'c:d']);
  for (let i = 0; i < 40 && g.enc; i++) { const k = g.enc.order[g.enc.turn]; if (k[0] === 'c' && !g.dying[k]) playTurn(t, g, k, pd); else g = red(g, 'g/endturn', {}); }
  expect(gotAway(g)).toBe(true); expect(g.flight.out.sort()).toEqual(['c:a', 'c:b', 'c:c', 'c:d']); expect(g.flight.left).toEqual([]);
});
test('@quick a hurt bot with a foe at its side slips away, a sound one runs; with no way through it fights', () => {
  const g = turn(flee(down(fight([['Orc 1', 6, 4]]), 'c', 'd')), 'c:a'), me = hp => ({ key: 'c:a', hp, maxHp: 10, speed: 30, powers: [], hands: [] }), kinds = p => p.map(s => s.t), none = { cap: () => 0 };
  expect(kinds(fleePlan(g, me(3), none))).toEqual(['disengage', 'move', 'out']);
  const far = { ...g, flight: { ...g.flight, at: { x: 23, y: 0, dir: 'e' } } }; expect(kinds(fleePlan(far, me(3), none))).toEqual(['disengage', 'move', 'endturn']); expect(kinds(fleePlan(far, me(10), none))).toEqual(['dash', 'move', 'endturn']);
  const m = makeMap(24, 7); for (let y = 0; y < 7; y++) setKind(m, 3, y, 's'); expect(fleePlan({ ...g, map: m }, me(10), none)).toBe(null);
});
test('@quick by hand: Carry needs a free hand and says so; Put down; Leave by the way out', () => {
  let g = turn(flee(down(fight(), 'c', 'd')), 'c:b'); const full = pdFor(g, { b: [{ id: 'x', name: 'Greataxe', kind: 'weapon', state: 'held', need: 2 }] }), free = pdFor(g, { b: [{ id: 's', name: 'Shield', kind: 'shield', state: 'held', need: 1 }] }), row = (pd, id) => legalActions(g, 'c:b', pd).find(a => a.id === id);
  expect(row(full, 'lift:c:c')).toMatchObject({ ok: false, why: 'Free a hand first.' }); expect(row(free, 'lift:c:c').ok).toBe(true); expect(row(free, 'lift:c:d')).toBeUndefined(); expect(handsFor(g, 'c:b', full)).toEqual({ now: 0, most: 2 }); expect(handsFor(g, 'c:b', free)).toEqual({ now: 1, most: 1 });
  g = red(g, 'g/carry', { key: 'c:c', by: 'c:b' }); expect(row(free, 'drop:c:c').ok).toBe(true); expect(row(free, 'out')).toBeUndefined(); g = { ...g, pos: { ...g.pos, 'c:b': { ...g.pos['c:b'], x: 1, y: 3 } } }; expect(row(free, 'out').ok).toBe(true);
});
test('@quick a rewind brings back the vote and who carries whom', async () => {
  const { capture, restoreOp } = await import('../src/table/snapshot.js'); let g = red(turn(flee(down(fight(), 'c', 'd')), 'c:b'), 'g/carry', { key: 'c:c', by: 'c:b' }); const s = capture(g); expect(red(red(g, 'g/enc', { stop: true }), 'g/restore', restoreOp(s))).toMatchObject({ flight: { st: 'flee' }, carry: { 'c:c': 'c:b' } });
});

async function hall(app, page, mode, w = 390) {
  await page.setViewportSize({ width: w, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < 4; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'faster' })); await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption(mode); await closeSheet(page);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(144).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 2, name: 'In' }, { x: 22, y: 2, name: 'Out' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; window.__rests = 0; t.on('state', () => { if (t.view().game.rest) window.__rests++; });
    pd.bag.init = { round: 1, turn: 0, rows: [1, 2].map(i => ({ name: 'Goblin ' + i, hp: { cur: 60, max: 60 }, ac: 15, total: 1 })) }; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 5 + i, y: 2 })); [1, 2].forEach(i => t.submit('g/place', { key: 'm:Goblin ' + i, x: 15, y: 1 + i })); t.submit('g/enc', {}); });
  if (mode === 'big') await page.locator('#tabledrawer [data-question]').getByRole('button', { name: 'Fight on' }).click();
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
}
/** At 0 HP by hand: a half-orc hit that hard would stand again at 1 HP, and the vote would rightly be off. */
const fell = page => page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; for (const c of Object.values(t.view().game.cards).slice(2)) { pd.charOps.hp(c.card.cid, 'set', 0); t.submit('g/down', { key: 'c:' + c.card.cid }); } });
const card = page => page.locator('#tabledrawer [data-question] [data-flight]');

for (const w of [390, 320]) test(`Big moments: the vote is asked, Flee brings them out and the next place comes without a rest (${w} px)`, async ({ app, page }) => {
  test.setTimeout(170000); await hall(app, page, 'big', w); await page.evaluate(() => Math.random = () => .5); await fell(page); await expect(card(page)).toContainText('Half the party is down. Stand, or flee?', { timeout: 15000 }); await expect(card(page)).toContainText('Way out: the west');
  await expect.poll(() => card(page).evaluate(c => Math.min(...[...c.querySelectorAll('button')].map(b => b.getBoundingClientRect().height))), { timeout: 3000 }).toBeGreaterThanOrEqual(44);   /* polled: a card taken away by a redraw measures 0 */ expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `test-results/shots/flight-ask-${w}.png` });
  const at = await page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.round * 100 + e.turn; }); await page.waitForTimeout(2500); expect(await page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.round * 100 + e.turn; })).toBe(at);
  await card(page).getByRole('button', { name: 'Flee' }).click(); await until(page, () => window.__pdTable.view().game.flight.st === 'flee');
  await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.carry).length || !!(window.__pdTable.view().game.flight || {}).out?.length), { timeout: 40000 }).toBeTruthy(); await page.waitForTimeout(600); await page.screenshot({ path: `test-results/shots/flight-run-${w}.png` });
  for (let i = 0; i < 60 && !await page.locator('[data-through]').count(); i++) { const b = page.locator('#tabledrawer [data-question] [data-decide]').getByRole('button', { name: /Fight on|Leave them/ }); if (await b.count()) await b.first().click().catch(() => {}); await page.waitForTimeout(1000); }
  await page.screenshot({ path: `test-results/shots/flight-gone-${w}.png` }); await expect(page.locator('#tabledrawer')).not.toContainText("'s turn."); await page.locator('[data-through]').click();
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && Object.keys(g.pos).some(k => k[0] === 'c') && !!g.enc; }), { timeout: 40000 }).toBe(true); expect(await page.evaluate(() => window.__rests)).toBe(0);
});
test('@quick MD-211: a tie on hold waits for the word of whoever watches, and only the DM may send it; a majority is not to be overruled, by word or by coin', () => {
  const g0 = down(fight(), 'a', 'b'), g = red(g0, 'g/flightway', { x: 1, y: 3, dir: 'w', hold: true }), up = voters(g), most = red(g, 'g/flightvote', { v: 'stand', keys: up }), all = red(red(g, 'g/flightvote', { v: 'stand', keys: [up[0]] }), 'g/flightvote', { v: 'flee', keys: [up[1]] }); expect(up).toHaveLength(2); expect(red(most, 'g/flightvote', { say: 'flee' })).toBe(most); expect(red(most, 'g/flightvote', { count: true, coin: 'flee' }).flight.st).toBe('stand'); expect(g.flight.hold).toBe(true); expect(all.flight.st).toBe('ask'); expect(red(all, 'g/flightvote', { say: 'flee' }, 'ann')).toBe(all); expect(red(all, 'g/flightvote', { say: 'run' })).toBe(all);
  const f = red(all, 'g/flightvote', { say: 'flee' }); expect(f.flight.st).toBe('flee'); expect(f.flight.hold).toBeUndefined(); expect(log(f)).toContain(`The party flees on your word (1 to flee, 1 to stand)`); expect(red(all, 'g/flightvote', { count: true }).flight.st).toBe('stand');
  const plain = way(g0); expect(red(plain, 'g/flightvote', { say: 'flee' }), 'no last word where nobody holds the vote').toBe(plain);
});
for (const w of [390, 320]) test(`MD-169: Full auto: a tie, and whoever watches has ten seconds to decide it; Pause stops the clock (${w} px)`, async ({ app, page }) => {
  test.setTimeout(120000); await hall(app, page, 'auto', w); await page.evaluate(() => { { const seen = []; window.__pd.nerve = id => { if (!seen.includes(id)) seen.push(id); return seen.indexOf(id) % 2 ? -50 : 50; }; } window.__was = Math.random; Math.random = () => .4; }); await fell(page); const line = card(page).locator('[data-tie]'), st = () => page.evaluate(() => (window.__pdTable.view().game.flight || {}).st), left = async () => +(/in (\d+)/.exec(await line.textContent()) || [])[1];
  await expect(line).toHaveText(/^Moving on in \d+: $/, { timeout: 15000 }); await expect(card(page)).toContainText('1 to stand, 1 to flee'); await expect(card(page)).toContainText('It is a tie: you decide.'); await expect(card(page)).toContainText('a coin decides.'); const n = await left(); await expect.poll(left, { timeout: 6000 }).toBeLessThan(n);
  const buttons = card(page).getByRole('button'); await expect(buttons).toHaveCount(4); for (const b of await buttons.all()) await expect.poll(async () => { const r = await b.boundingBox(); return !!r && r.height >= 44 && r.x >= 0 && r.x + r.width <= w; }).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `test-results/shots/tie-${w}.png` });
  await card(page).getByRole('button', { name: 'Pause' }).click(); await expect(line).toHaveText('Paused. ');
  await page.setViewportSize(w === 390 ? { width: 852, height: 332 } : { width: 667, height: 320 }); await expect.poll(() => page.evaluate(() => { const r = q => document.querySelector('#tabledrawer ' + q).getBoundingClientRect(), m = r('.hmap'), a = r('.hact'), p = r('.hparty'), b = [...document.querySelectorAll('#tabledrawer [data-question] [data-flight] button')].map(e => e.getBoundingClientRect()); return [m.top === 0 && m.bottom === innerHeight, m.right <= a.left + 1, p.bottom <= innerHeight + 1, a.bottom <= p.top + 1, b.length === 4 && b.every(x => x.height >= 44 && x.left >= a.left && x.right <= innerWidth && x.bottom <= a.bottom + 1)]; })).toEqual([true, true, true, true, true]); await page.screenshot({ path: `test-results/shots/tie-side-${w}.png` }); await page.setViewportSize({ width: w, height: 800 });   // MD-299: turned on its side, the map keeps the whole height and the question stands beside it
  await page.waitForTimeout(11000); expect(await st()).toBe('ask'); await card(page).getByRole('button', { name: 'Go on' }).click(); await expect(line).toHaveText(/^Moving on/);
  await card(page).getByRole('button', { name: 'Flee' }).click(); await expect.poll(st).toMatch(/flee|gone/); await expect(card(page)).toHaveCount(0);
});
test('MD-211: nobody answers a tie: a coin is tossed after ten seconds', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, 'auto'); await page.evaluate(() => { { const seen = []; window.__pd.nerve = id => { if (!seen.includes(id)) seen.push(id); return seen.indexOf(id) % 2 ? -50 : 50; }; } window.__was = Math.random; Math.random = () => .4; }); await fell(page); await expect(card(page).locator('[data-tie]')).toHaveText(/^Moving on/, { timeout: 15000 }); const at = Date.now();
  await page.waitForFunction(() => (window.__pdTable.view().game.flight || {}).st === 'stand', undefined, { timeout: 20000 }); expect(Date.now() - at).toBeGreaterThan(7000); expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.elog))).toContain('by the toss of a coin (1 to flee, 1 to stand)');
});
test('MD-211: Full auto: a party that agrees is not held up: no buttons, no clock', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, 'auto'); await page.evaluate(() => { window.__pd.nerve = () => 50; Math.random = () => .4; window.__asked = 0; new MutationObserver(() => { if (document.querySelector('[data-flight] button, [data-flight] [data-tie]')) window.__asked++; }).observe(document.body, { childList: true, subtree: true }); }); await fell(page); const at = Date.now();
  await page.waitForFunction(() => (window.__pdTable.view().game.flight || {}).st === 'stand', undefined, { timeout: 15000 }); expect(Date.now() - at).toBeLessThan(9000); expect(await page.evaluate(() => window.__asked)).toBe(0);
});
test('Full auto: the bots vote by themselves and play goes on; whoever got away is in the next place without a rest', async ({ app, page }) => {
  test.setTimeout(170000); await hall(app, page, 'auto'); await openSheet(page, 'settings'); const box = page.locator('#tabledrawer [data-tiebox] input'); await expect(box).toBeChecked(); await box.uncheck(); await closeSheet(page); /* MD-169: switched off, nothing is asked */ await page.evaluate(() => { window.__pd.nerve = () => -50; window.__was = Math.random; Math.random = () => .6; }); await fell(page);
  await page.waitForFunction(() => ['flee', 'gone'].includes((window.__pdTable.view().game.flight || {}).st), undefined, { timeout: 20000 }); await expect(card(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && !!g.enc; }), { timeout: 120000 }).toBe(true); expect(await page.evaluate(() => window.__rests)).toBe(0);
});
test('@quick MD-115: a place is quiet after a round of looking about, with no foe in sight and none hidden', async () => {
  const { quietHere } = await import('../src/table/onward.js'), g = (o = {}, pos = {}) => ({ cards: { a: { card: { cid: 'a' } } }, pos: { 'c:a': { x: 1, y: 1, sz: 1 }, ...pos }, enc: { phase: 'free', idle: 1, queue: [], down: {}, ...o } }), foe = { 'm:Rat': { x: 5, y: 5, sz: 1 } };
  expect([quietHere(g(), 0), quietHere(g({ idle: 0 }), 0), quietHere(g(), 1), quietHere(g({}, foe), 0), quietHere(g({ down: { 'm:Rat': true } }, foe), 0), quietHere(g({ phase: 'combat' }), 0), quietHere(g({ queue: [{}] }), 0), quietHere({ ...g(), halt: true }, 0)]).toEqual([true, false, false, false, true, false, false, false]);
});
test('MD-115: a party that fled into a quiet place rests there, once; with something hidden there it does not', async ({ app, page }) => {
  test.setTimeout(170000); await hall(app, page, 'auto'); await page.evaluate(() => { window.__pd.nerve = () => -50; Math.random = () => .6; }); await fell(page);
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && !!g.enc; }), { timeout: 120000 }).toBe(true);
  const room = await page.evaluate(() => window.__pdTable.meta.roomId); expect(await page.evaluate(r => localStorage.getItem('md.table.ran.' + r), room)).toBeTruthy();
  /* a place of our own under their feet, first with a rat hidden in it */
  await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), { loadWorld } = await import('/src/table/journey.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); for (const k of Object.keys(t.view().game.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); M.leaveHidden(t); M.hideInScene(t, { monsters: [{ key: 'm:Rat', x: 0, y: 0, post: true }] }); t.submit('g/enc', { end: true }); t.submit('g/enc', {}); window.__hid = M.hiddenLeft(t); localStorage.setItem('md.table.ran.' + t.meta.roomId, `${loadWorld(t).here}|${t.view().game.combats | 0}`); window.__rests = 0; });
  const tick = hush => page.evaluate(async hush => { const O = await import('/src/table/onward.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable; if (hush) M.leaveHidden(t); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); const g = t.view().game; O.tickOnward(t, { ...g, enc: { ...g.enc, phase: 'free', idle: 99, queue: [] } }, false); const r = t.view().game.rest; return [M.hiddenLeft(t), !!r, localStorage.getItem('md.table.ran.' + t.meta.roomId), JSON.stringify(t.view().game.elog)]; }, hush);
  const hid = await tick(false); expect(hid[0]).toBeGreaterThan(0); expect(hid[1]).toBe(false); expect(hid[2]).toBeTruthy(); const now = await tick(true); expect(now.slice(0, 3)).toEqual([0, true, null]);
  expect(now[3], 'read at once: the table keeps eight lines, and the rests push it out').toContain('It is quiet here.'); expect(await page.evaluate(() => window.__pdTable.view().game.fx.filter(f => f.kind === 'rest').length + window.__pdTable.view().game.rest.rows.filter(r => r.st === 'taken').length)).toBeGreaterThan(0);
});
/* MD-205 (owner, 2026-12-30): a bot too hurt to fight, whom nobody can heal, counts as down for the vote; if the party stands, it goes back in. */
const worn = (g, k, cur = 2) => ({ ...g, cards: Object.fromEntries(Object.entries(g.cards).map(([s, c]) => [s, c.card.cid === k ? { ...c, card: { ...c.card, hp: { cur, max: 10 } } } : c])) });
const spent = (g, k, a) => red(worn(g, k), 'g/spent', { key: 'c:' + k }, a);
test('@quick MD-205: one down and one spent out of four open the vote; the spent one votes too, and a vote to stand calls it back', () => {
  const one = spent(fight(), 'b'); expect(one.enc.spent).toEqual({ 'c:b': true }); expect(one.flight).toBe(null); expect(log(one)).toContain('B is too hurt to go on, and nobody can heal them.');
  expect(red(one, 'g/spent', { key: 'c:b' })).toBe(one); const g0 = fight(); expect(red(g0, 'g/spent', { key: 'c:b' }, 'ann')).toBe(g0); expect(red(g0, 'g/spent', { key: 'c:a' }, 'ann')).toBe(g0); expect(red(g0, 'g/spent', { key: 'm:Orc 1' })).toBe(g0);   // not another's, not a person's own hero, not a monster
  let g = down(one, 'd'); expect(voteOpen(g)).toBe(true); expect(g.flight).toMatchObject({ downs: 2, hurt: true }); expect(g.events.at(-1).w).toBe('Half the party is down or too hurt to fight: stand or flee?'); expect(rallied(g)).toBe(false); expect(voters(g)).toEqual(['c:a', 'c:b', 'c:c']);
  g = red(red(way(g), 'g/flightvote', { v: 'stand', keys: ['c:a'] }, 'ann'), 'g/flightvote', { v: 'stand', keys: ['c:b', 'c:c'] }); expect(g.flight).toMatchObject({ st: 'stand', rally: true }); expect(rallied(g)).toBe(true); expect(log(g)).toContain('B goes back into the fight.');
  expect(voteOpen(down(g, 'b'))).toBe(false); expect(voteOpen(down(g, 'c'))).toBe(true);   // it was counted already; another one falling is a new question
  const fell = spent(down(fight(), 'd'), 'b'); expect(voteOpen(fell)).toBe(true); expect(voteOpen(worn(red(fell, 'g/spent', { key: 'c:b', end: true }), 'b', 9))).toBe(false);   // healed: no question any more
  expect(rallied(red(down(fight(), 'c', 'd'), 'g/flightway', { none: true }))).toBe(true); expect(rallied(spent(down(red(fight(), 'g/allowset', { flee: 'off' }), 'd'), 'b'))).toBe(true); expect(rallied(fight())).toBe(false);
});
test('@quick MD-205: spent is who is at a quarter or less with nobody to heal them; told before the turn, and back in the fight after the vote', async () => {
  const chars = 'abcd'.split('').map(id => ({ id, name: id.toUpperCase(), class: 'Fighter', level: 1, hp: { cur: id === 'b' ? 2 : 10, max: 10 }, items: [] })), AXE = { key: 'atk:x', label: 'Axe', reach: 5, bonus: 5, dmg: '1d8' };
  const make = (o = {}) => ({ bag: { characters: chars, init: { rows: [{ name: 'Orc 1', hp: { cur: 15, max: 15 }, ac: 13 }] } }, attacksOf: () => [AXE], healFor: () => ({ kind: 'none' }), save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6' }] }), ...o });
  const g0 = turn(worn(fight([['Orc 1', 7, 4]]), 'b'), 'c:b'), pd = make(); expect(spentNow(g0, 'c:b', pd)).toBe(true); expect(spentNow(g0, 'c:c', pd)).toBe(false); expect(spentNow(g0, 'c:b', make({ hasPotion: id => id === 'c' }))).toBe(false); expect(spentNow(g0, 'c:b', make({ powersOf: id => id === 'b' ? [{ id: 'w', kind: 'heal', left: 1 }] : [] }))).toBe(false); expect(spentNow(g0, 'c:b', make({ powersOf: id => id === 'c' ? [{ id: 'l', kind: 'touch', left: 0 }] : [] }))).toBe(true);
  const cleric = { ...pd, bag: { ...pd.bag, characters: chars.map(c => c.id === 'c' ? { ...c, class: 'Cleric' } : c) } }, gc = { ...g0, cards: { ...g0.cards, sc: { ...g0.cards.sc, card: { ...g0.cards.sc.card, cls: 'Cleric' } } } }; expect(spentNow(gc, 'c:b', { ...cleric, healFor: id => id === 'c' ? { kind: 'slot', left: 1 } : { kind: 'none' } })).toBe(false); expect(spentNow(gc, 'c:b', { ...cleric, healFor: id => id === 'c' ? { kind: 'slot', left: 0 } : { kind: 'none' } })).toBe(true); expect(spentNow(down(gc, 'c'), 'c:b', { ...cleric, healFor: id => id === 'c' ? { kind: 'slot', left: 1 } : { kind: 'none' } })).toBe(true);   // the healer has fallen
  let g = g0; const did = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) did.push(k); return g !== o; } };
  await playTurn(t, g, 'c:b', pd, { rng: () => .5 }); expect(did).not.toContain('g/strike');   // on its own it holds back
  g = red(red(way(turn(spent(down(g0, 'd'), 'b'), 'c:b')), 'g/flightvote', { v: 'stand', keys: ['c:a'] }, 'ann'), 'g/flightvote', { v: 'stand', keys: ['c:b', 'c:c'] }); expect(g.flight.rally).toBe(true); did.length = 0;
  await playTurn(t, g, 'c:b', pd, { rng: () => .5 }); expect(did).toContain('g/strike');
});
test('@quick MD-205: the bot says so by itself as its turn comes, and does not move while the others vote', async () => {
  const chars = 'abcd'.split('').map(id => ({ id, name: id.toUpperCase(), class: 'Fighter', level: 1, hp: { cur: id === 'b' ? 2 : id === 'd' ? 0 : 10, max: 10 }, items: [] })), pd = { bag: { characters: chars, init: { rows: [{ name: 'Orc 1', hp: { cur: 15, max: 15 }, ac: 13 }] } }, attacksOf: () => [], healFor: () => ({ kind: 'none' }), save() {}, monsterInfo: () => null };
  let g = turn(down(worn(fight(), 'b'), 'd'), 'c:b'); const did = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) did.push(k); return g !== o; } }, state = {};
  tickBots(t, g, pd, state, { delay: 0 }); expect(did).toEqual(['g/spent']); expect(voteOpen(g)).toBe(true); tickBots(t, g, pd, state, { delay: 0 }); await new Promise(r => setTimeout(r, 30)); expect(did).toEqual(['g/spent']);
});
