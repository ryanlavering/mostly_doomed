// MD-53 (owner, 2026-12-24): half the party down in a fight: the rest vote to stand or flee, carry their wounded to the nearest way out, and go on without a rest.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { nerveOf } from '../src/rulesets/5e/nerve.js';
import { standChance, castVote, nearestWay, fleePlan, toFetch } from '../src/table/fleebot.js';
import { voteOpen, gotAway, voters } from '../src/table/flight.js';
import { dragOf } from '../src/table/npc.js';
import { playTurn, meOf } from '../src/table/botrun.js';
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

test('@quick asked when half is down, not before; each votes for their own; a tie stands; the next to fall is a new question', () => {
  let g = down(fight(), 'd'); expect(g.flight).toBe(null); g = down(g, 'c'); expect(voteOpen(g)).toBe(true); expect(g.flight).toMatchObject({ st: 'ask', downs: 2, at: null });
  const t = g.enc.turn; expect(red(g, 'g/endturn', {}, 'ann').enc.turn).toBe(t); expect(red(g, 'g/move', { key: 'c:a', from: { x: 5, y: 3 }, path: [{ x: 4, y: 3 }] }, 'ann')).toBe(g);   // the turns wait
  expect(red(g, 'g/flightway', { x: 1, y: 3 }, 'ann')).toBe(g); g = way(g); expect(g.flight.at).toEqual({ x: 1, y: 3, dir: 'w' });
  expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:b'] }, 'ann')).toBe(g); expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:a'] })).toBe(g); expect(red(g, 'g/flightvote', { v: 'flee', keys: ['c:c'] })).toBe(g);   // not another's, not a player's by the DM, not the fallen's
  g = red(g, 'g/flightvote', { v: 'flee', keys: ['c:a'] }, 'ann'); expect(g.flight.st).toBe('ask'); const tie = red(g, 'g/flightvote', { v: 'stand', keys: ['c:b'] }); expect(tie.flight.st).toBe('stand'); expect(log(tie)).toContain('stands and fights (1 to flee, 1 to stand)');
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
  const m = { ...g.map, cells: [...g.map.cells] }; m.cells[3 * 24] = 'u'; expect(nearestWay({ ...g, map: m }, ways)).toEqual({ x: 23, y: 3, dir: 'e' });
  const wall = makeMap(24, 7); for (let y = 0; y < 7; y++) setKind(wall, 3, y, 's'); expect(nearestWay({ ...g, map: wall }, ways)).toEqual({ x: 23, y: 3, dir: 'e' });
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
test('@quick MD-169: a vote on hold waits for the last word, which counts whatever the votes were; only the DM has it', () => {
  const g0 = down(fight(), 'a', 'b'), g = red(g0, 'g/flightway', { x: 1, y: 3, dir: 'w', hold: true }), up = voters(g), all = red(g, 'g/flightvote', { v: 'stand', keys: up }); expect(g.flight.hold).toBe(true); expect(all.flight.st).toBe('ask'); expect(red(all, 'g/flightvote', { say: 'flee' }, 'ann')).toBe(all); expect(red(all, 'g/flightvote', { say: 'run' })).toBe(all);
  const f = red(all, 'g/flightvote', { say: 'flee' }); expect(f.flight.st).toBe('flee'); expect(f.flight.hold).toBeUndefined(); expect(log(f)).toContain(`The party flees on your word (0 to flee, ${up.length} to stand)`); expect(red(all, 'g/flightvote', { count: true }).flight.st).toBe('stand');
  const plain = way(g0); expect(red(plain, 'g/flightvote', { say: 'flee' }), 'no last word where nobody holds the vote').toBe(plain);
});
for (const w of [390, 320]) test(`MD-169: Full auto: whoever watches has ten seconds and the last word; Pause stops the clock (${w} px)`, async ({ app, page }) => {
  test.setTimeout(120000); await hall(app, page, 'auto', w); await page.evaluate(() => { window.__pd.nerve = () => 50; window.__was = Math.random; Math.random = () => .4; }); await fell(page); const line = card(page).locator('[data-tie]'), st = () => page.evaluate(() => (window.__pdTable.view().game.flight || {}).st), left = async () => +(/in (\d+)/.exec(await line.textContent()) || [])[1];
  await expect(line).toHaveText(/^Moving on in \d+: $/, { timeout: 15000 }); await expect(card(page)).toContainText('2 to stand, 0 to flee'); await expect(card(page)).toContainText('they stand and fight.'); const n = await left(); await expect.poll(left, { timeout: 6000 }).toBeLessThan(n);
  const buttons = card(page).getByRole('button'); await expect(buttons).toHaveCount(3); for (const b of await buttons.all()) await expect.poll(async () => { const r = await b.boundingBox(); return !!r && r.height >= 44 && r.x >= 0 && r.x + r.width <= w; }).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `test-results/shots/tie-${w}.png` });
  await card(page).getByRole('button', { name: 'Pause' }).click(); await expect(line).toHaveText('Paused. '); await page.waitForTimeout(11000); expect(await st()).toBe('ask'); await card(page).getByRole('button', { name: 'Go on' }).click(); await expect(line).toHaveText(/^Moving on/);
  await card(page).getByRole('button', { name: 'Flee' }).click(); await expect.poll(st).toMatch(/flee|gone/); await expect(card(page)).toHaveCount(0);
});
test('MD-169: nobody answers: the vote of the party stands after ten seconds', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, 'auto'); await page.evaluate(() => { window.__pd.nerve = () => 50; window.__was = Math.random; Math.random = () => .4; }); await fell(page); await expect(card(page).locator('[data-tie]')).toHaveText(/^Moving on/, { timeout: 15000 }); const at = Date.now();
  await page.waitForFunction(() => (window.__pdTable.view().game.flight || {}).st === 'stand', undefined, { timeout: 20000 }); expect(Date.now() - at).toBeGreaterThan(7000);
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
