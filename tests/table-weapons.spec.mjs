// PD-365: weapons in hand. Two hands; in a fight, on your own turn, one draw or stow is free and the next uses the action; a shield uses the action; dropping is free; free outside a fight.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, createMap, fullAuto, justMe } from './helpers/table.mjs';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { makeMap, setKind, encode } from '../src/map/grid.js';
import { handCost } from '../src/table/encounter.js';
import { handsOf } from '../src/weapons.js';
import { handsView } from '../src/hooks.js';
import { sheetRolls } from '../src/characters.js';
import { acOf } from '../src/armor.js';
import { plan } from '../src/table/bots.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';

const find = (list, n) => list.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null;
const ref = (dropped = []) => ({ weapon: n => find(PACK_SRD51.weapons, n), armor: n => find(PACK_SRD51.armor, n), spell: () => null, dropped: () => dropped });
const TYPE = n => /bow|crossbow/i.test(n) ? 'ranged' : /shield/i.test(n) ? 'shield' : /mail|plate/i.test(n) ? 'armor' : 'melee';
const mk = (items, o = {}) => ({ id: 'x', name: 'X', level: 5, class: 'Fighter', stats: { str: { base: 16 }, dex: { base: 14 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: items.map(([n, eq = true], i) => ({ id: 'i' + i, name: n, type: TYPE(n), equipped: eq })), ...o });
const ids = list => list.map(h => h.id);

test('@quick two hands: a two-handed weapon takes both, a shield one, the rest of what is equipped is carried', () => {
  let h = handsOf(mk([['Greatsword']]), ref()); expect(ids(h.held)).toEqual(['i0']); expect(h.used).toBe(2);
  h = handsOf(mk([['Longsword'], ['Shield']]), ref()); expect(ids(h.held)).toEqual(['i0', 'i1']);
  h = handsOf(mk([['Greatsword'], ['Shield']]), ref()); expect(ids(h.held)).toEqual(['i0']); expect(ids(h.carried)).toEqual(['i1']);   // list order decides
  h = handsOf(mk([['Shortsword'], ['Dagger'], ['Handaxe']]), ref()); expect(ids(h.held)).toEqual(['i0', 'i1']); expect(ids(h.carried)).toEqual(['i2']);   // two light weapons still work
  h = handsOf(mk([['Longsword'], ['Dagger', false]]), ref()); expect(ids(h.stowed)).toEqual(['i1']);
  h = handsOf(mk([['Longsword'], ['Dagger']]), ref(['i0'])); expect(ids(h.dropped)).toEqual(['i0']); expect(ids(h.held)).toEqual(['i1']);   // a dropped weapon is out of hand
  h = handsOf(mk([['Shortbow', false], ['Dagger'], ['Dagger']]), ref(), { equip: 'i0' }); expect(ids(h.held)).toEqual(['i1', 'i2']); expect(ids(h.carried)).toEqual(['i0']);   // run 9 friction 010: listed first, but the hands are full
  h = handsOf(mk([['Dagger', false], ['Dagger'], ['Shield']]), ref(), { equip: 'i0' }); expect(ids(h.held)).toEqual(['i1', 'i2']); expect(ids(h.carried)).toEqual(['i0']);
  h = handsOf(mk([['Longbow'], ['Dagger']]), ref(), { unequip: 'i0' }); expect(ids(h.held)).toEqual(['i1']);
});

test('@quick only what is in hand attacks, and a shield out of hand gives no AC', () => {
  const rows = ch => sheetRolls(ch, ref()).filter(r => r.kind === 'ATTACK').map(r => r.label);
  expect(rows(mk([['Longsword'], ['Dagger'], ['Handaxe']])).length).toBe(2);   // two in hand, the third carried
  expect(rows(mk([['Greatsword'], ['Longbow']])).some(l => /Longbow/.test(l))).toBe(false);
  expect(rows(mk([['Longsword'], ['Dagger']]).items.length ? mk([['Longsword'], ['Dagger']]) : null).length).toBe(2);
  const ac = ch => acOf(ch, ref()).ac;
  expect(ac(mk([['Chain mail'], ['Longsword'], ['Shield']]))).toBe(18);
  expect(ac(mk([['Chain mail'], ['Greatsword'], ['Shield']]))).toBe(16);   // the shield does not fit beside a greatsword
  expect(ac(mk([['Chain mail'], ['Longsword'], ['Shield']]), ) ).toBe(18);
  const unarmed = sheetRolls(mk([['Longsword', false]]), ref()).some(r => r.key === 'atk:unarmed'); expect(unarmed).toBe(true);
  expect(handsView(mk([['Longsword'], ['Shield'], ['Dagger', false]]), ref()).items.map(i => [i.name, i.state])).toEqual([['Longsword', 'held'], ['Shield', 'held'], ['Dagger', 'stowed']]);
});

let L = 0; const ops = [], seqs = {};
const op = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
const G = () => reduce(ops, game).game;
const fight = () => { ops.length = 0; L = 0; for (const k in seqs) delete seqs[k];
  op('dm', 'create', { title: 'T', name: 'DM' }); op('p1', 'join', { name: 'Thorn' }); op('p2', 'join', { name: 'Wren' });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('p2', 'g/card', { card: { cid: 'c2', name: 'Wren' } });
  op('dm', 'g/map', { enc: encode(makeMap(12, 6)) });
  op('dm', 'g/place', { key: 'c:c1', x: 1, y: 1 }); op('dm', 'g/place', { key: 'c:c2', x: 1, y: 3 }); op('dm', 'g/place', { key: 'm:Goblin', x: 2, y: 1 });
  op('dm', 'g/enc', {}); op('dm', 'g/init', { rolls: [{ key: 'c:c1', total: 20 }, { key: 'm:Goblin', total: 10 }, { key: 'c:c2', total: 5 }] }); };

test('@quick what a change of hands costs: one free draw or stow a turn, then the action; a shield the action; dropping is free; never the bonus action', () => {
  fight();
  expect(G().enc.phase).toBe('combat');
  expect(handCost(G(), 'c:c2', 'draw')).toMatchObject({ ok: false });   // not Wren's turn
  expect(handCost(G(), 'c:c1', 'draw')).toEqual({ ok: true, use: 'free' });
  expect(handCost(G(), 'c:c1', 'draw', true)).toEqual({ ok: true, use: 'action' });
  expect(handCost(G(), 'c:c1', 'drop')).toEqual({ ok: true, use: 'none' });
  op('p1', 'g/hand', { key: 'c:c1', act: 'stow', item: 'sword' });
  expect(G().enc.acts['c:c1']).toMatchObject({ free: true }); expect(G().enc.acts['c:c1'].action).toBeFalsy(); expect(G().enc.acts['c:c1'].bonus).toBeFalsy();
  expect(handCost(G(), 'c:c1', 'draw')).toEqual({ ok: true, use: 'action' });
  op('p1', 'g/hand', { key: 'c:c1', act: 'draw', item: 'axe' });
  expect(G().enc.acts['c:c1']).toMatchObject({ free: true, action: true }); expect(G().enc.acts['c:c1'].bonus).toBeFalsy();
  const before = G(); op('p1', 'g/hand', { key: 'c:c1', act: 'stow', item: 'axe' });
  expect(G()).toEqual(before);   // a third change is refused: free used, action spent
  expect(handCost(G(), 'c:c1', 'draw').why).toMatch(/action is spent|once this turn/);
  op('p1', 'g/hand', { key: 'c:c1', act: 'drop', item: 'axe' });   // dropping is free even now
  expect(G().enc.dropped['c:c1']).toEqual(['axe']);
});

test('@quick the reducer checks who and when; the next turn starts fresh; a dropped weapon can be picked up as a draw; the fight ending clears the drops', () => {
  fight();
  const g0 = G();
  op('p2', 'g/hand', { key: 'c:c1', act: 'stow', item: 'sword' }); expect(G()).toEqual(g0);   // not theirs
  op('p2', 'g/hand', { key: 'c:c2', act: 'stow', item: 'sword' }); expect(G()).toEqual(g0);   // not their turn
  op('p1', 'g/hand', { key: 'c:c1', act: 'juggle', item: 'sword' }); expect(G()).toEqual(g0);
  op('p1', 'g/hand', { key: 'c:c1', act: 'stow', item: 5 }); expect(G()).toEqual(g0);
  op('p1', 'g/hand', { key: 'c:c1', act: 'drop', item: 'sword' });
  expect(G().enc.dropped['c:c1']).toEqual(['sword']); expect(G().enc.acts['c:c1']).toBeUndefined();
  op('p1', 'g/hand', { key: 'c:c1', act: 'draw', item: 'sword' });   // picked up: a draw, the free one
  expect(G().enc.dropped['c:c1']).toEqual([]); expect(G().enc.acts['c:c1'].free).toBe(true);
  op('p1', 'g/endturn', {}); op('dm', 'g/endturn', {}); op('dm', 'g/endturn', {});
  expect(G().enc.turn).toBe(0); expect(G().enc.acts['c:c1']).toBeUndefined();   // a new turn: the free change is back
  op('dm', 'g/hand', { key: 'c:c1', act: 'drop', item: 'dag' });
  op('dm', 'g/down', { key: 'm:Goblin' });
  expect(G().enc.phase).toBe('free'); expect((G().enc.dropped || {})['c:c1']).toBeUndefined();   // the fight is over: back in hand
});

test('@quick bots: a ranged bot in melee drops the bow and draws a dagger, once per turn; empty hands draw first', () => {
  fight();
  const bow = { id: 'bow', name: 'Longbow', state: 'held', need: 2, kind: 'weapon', ranged: true, reach: 5, range: 150, thrown: false, key: 'atk:bow' };
  const dag = { id: 'dag', name: 'Dagger', state: 'stowed', need: 1, kind: 'weapon', ranged: false, reach: 5, range: 20, thrown: true, key: 'atk:dag' };
  const me = (hands, attacks) => ({ key: 'c:c1', hp: 20, maxHp: 20, speed: 30, role: 'ranged', attacks, hands });
  let p = plan(G(), me([bow, dag], [{ key: 'atk:bow', label: 'Longbow', reach: 5, range: 150, ranged: true }]));
  expect(p[0]).toMatchObject({ t: 'hands', drop: ['bow'], draw: 'dag', names: { drop: ['longbow'], draw: 'dagger' } });
  expect(p[1]).toMatchObject({ t: 'attack', target: 'm:Goblin', attack: 'atk:dag' });
  expect(p.filter(s => s.t === 'hands').length).toBe(1);
  op('p1', 'g/hand', { key: 'c:c1', act: 'stow', item: 'cloak' });   // the free change is already used this turn
  p = plan(G(), me([bow, dag], [{ key: 'atk:bow', label: 'Longbow', reach: 5, range: 150, ranged: true }]));
  expect(p.some(s => s.t === 'hands')).toBe(false);   // falls back to stepping away and shooting
  fight();
  p = plan(G(), { ...me([{ ...bow, state: 'stowed' }, dag], [{ key: 'atk:unarmed', label: 'Unarmed strike attack', reach: 5, ranged: false }]) });
  expect(p[0]).toMatchObject({ t: 'hands', drop: [], draw: 'bow' });   // hands empty: draw (a ranged bot takes the bow)
  p = plan(G(), { ...me([bow], [{ key: 'atk:bow', label: 'Longbow', reach: 5, range: 150, ranged: true }]) });
  expect(p.some(s => s.t === 'hands')).toBe(false);   // nothing else to draw: step back and shoot as before
});

const openFight = async (app, page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('md.table.newbot', '0'));
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await gear(page, cid);
  return cid;
};
const gear = (page, cid) => page.evaluate(c => { const o = window.__pd.charOps; o.edit(c, { class: 'Fighter', items: [] }); for (const [n, t, eq] of [['Longsword', 'melee', true], ['Shield', 'shield', true], ['Dagger', 'melee', false], ['Greataxe', 'melee', false]]) o.addItem(c, { name: n, type: t, equipped: eq }); }, cid);

test('the Weapons control on your turn, and the sheet follows the same rule (390 px)', async ({ app, page }) => {
  test.setTimeout(120000);
  const cid = await openFight(app, page);
  // outside a fight the sheet is free: hands are full (sword and shield), so ticking Equipped on the dagger offers to put something away
  const state = () => page.evaluate(c => window.__pd.handsOf(c).map(i => i.name + ':' + i.state).join(' '), cid);
  expect(await state()).toContain('Longsword:held'); expect(await state()).toContain('Dagger:stowed');
  await page.evaluate(c => { localStorage.setItem('md.table.automon', '0'); const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 5, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; }, null, { timeout: 15000 });
  // the dice say who goes first: when it is the goblin, its turn is passed over (it has not moved)
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn][0] === 'm') t.submit('g/endturn', {}); });
  const strip = page.locator('#tabledrawer [data-now]');
  await expect(strip.getByRole('button', { name: 'Move to it, 15 ft' })).toBeVisible({ timeout: 20000 });   // PD-462: the foe is out of reach, so the button walks there
  const box = page.locator('#tabledrawer details[data-hands]');
  await strip.getByRole('button', { name: 'More…' }).click();   // PD-460: Weapons is in the More sheet
  await expect(box.locator('summary')).toContainText('Weapons: Longsword, Shield');
  await box.locator('summary').click();
  await expect(box.locator('[data-item]')).toHaveCount(4);
  await expect(box).toContainText('Put away (free)'); await expect(box).toContainText('Draw (free)');
  await page.screenshot({ path: 'test-results/shots/pd365-weapons-open.png' });
  // stow the shield: a shield uses the action
  const row = n => box.locator('[data-item]', { hasText: n });
  await expect(row('Shield')).toContainText('Take off (uses your action)'); await expect(row('Shield').getByRole('button', { name: /Drop/ })).toHaveCount(0);   // strapped on: no free drop
  await row('Longsword').getByRole('button', { name: /Put away/ }).click();   // the free change
  await expect(box.locator('summary')).toContainText('Weapons: Shield');
  await expect(row('Dagger')).toContainText('Draw (uses your action)');
  expect(await page.evaluate(c => window.__pdTable.view().game.enc.acts['c:' + c], cid)).toMatchObject({ free: true });
  await row('Dagger').getByRole('button', { name: /Draw/ }).click();   // the action
  await expect(box.locator('summary')).toContainText('Weapons: Shield, Dagger');
  expect(await page.evaluate(c => window.__pdTable.view().game.enc.acts['c:' + c], cid)).toMatchObject({ free: true, action: true });
  expect(await page.evaluate(() => window.__pdTable.view().game.elog.slice(-2).join(' '))).toMatch(/puts away the Longsword\. .*draws the Dagger \(action\)\./);   // everyone sees it
  await expect(strip.getByRole('button', { name: /^(Attack( |$)|Move to it)/ })).toHaveCount(0);   // the action is spent
  await expect(row('Longsword').getByRole('button', { name: /Draw/ })).toBeDisabled();
  await expect(row('Longsword')).toContainText(/action is spent|once this turn/);
  await page.screenshot({ path: 'test-results/shots/pd365-weapons-spent.png' });
  // the sheet: a change during the fight is refused with a plain reason, and nothing changes
  const r = await page.evaluate(c => { const o = window.__pd.charOps, it = o.find(c).items.find(i => i.name === 'Greataxe'); return o.editItem(c, it.id, { equipped: true }); }, cid);
  expect(r.ok).toBe(false); expect(r.errors.join(' ')).toMatch(/spent|hands are full|once this turn/);
  expect(await state()).toContain('Greataxe:stowed');
  // dropping is free and shows on the sheet; the next turn the free change is back
  await row('Dagger').getByRole('button', { name: /Drop/ }).click();
  await expect(box.locator('summary')).toContainText('Weapons: Shield');
  expect(await state()).toContain('Dagger:dropped'); expect(await page.evaluate(c => window.__pd.charOps.find(c).items.find(i => i.name === 'Dagger').equipped, cid)).toBe(false);
  await page.evaluate(() => window.__pdTable.submit('g/enc', { stop: true })); expect(await state()).toContain('Dagger:stowed');   // it does not jump back into the hand after the fight (run 9)
  const w = await page.evaluate(() => document.querySelector('#tabledrawer').scrollWidth - document.querySelector('#tabledrawer').clientWidth); expect(w).toBeLessThanOrEqual(1);
});

test('on the sheet, outside a fight, ticking Equipped with full hands offers to put something away', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ seed: 3 });
  const cid = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Brann'); });
  await gear(page, cid);
  await app.nav.openSheet();
  await page.waitForSelector('.ch-subtab[data-sub="items"]'); await page.click('.ch-subtab[data-sub="items"]');
  await expect(page.locator('.ch-item', { hasText: 'Longsword' })).toContainText('In hand');
  await page.locator('.ch-item', { hasText: 'Greataxe' }).getByRole('checkbox').click();   // not check(): the box stays clear until a hand is free
  const offer = page.locator('.ch-handoffer');
  await expect(offer).toContainText('Hands are full'); await expect(offer.getByRole('button', { name: 'Longsword' })).toBeVisible();
  expect(await page.evaluate(c => window.__pd.handsOf(c).find(i => i.name === 'Greataxe').state, cid)).toBe('stowed');   // nothing changed yet
  await page.screenshot({ path: 'test-results/shots/pd365-sheet-offer.png' });
  await offer.getByRole('button', { name: 'Longsword' }).click();   // a two-hander still needs both hands: the shield has to go too
  await expect(offer).toContainText('Hands are full');
  await offer.getByRole('button', { name: 'Shield' }).click();
  await expect(page.locator('.ch-item', { hasText: 'Greataxe' })).toContainText('In hand');
  await expect(page.locator('.ch-handoffer')).toHaveCount(0);
});

test('a ranged bot caught in melee drops the bow and draws a dagger, and says so', async ({ app, page }) => {
  test.setTimeout(120000);
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page);   // PD-466
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => {
    const o = window.__pd.charOps, id = o.create('Rook'); o.edit(id, { class: 'Ranger', level: 3, hp: { max: 40, cur: 40 }, stats: { dex: { base: 16 }, str: { base: 12 } } });
    for (const [n, t, eq] of [['Longbow', 'ranged', true], ['Dagger', 'melee', false]]) o.addItem(id, { name: n, type: t, equipped: eq });
    window.__pdTable.submit('g/seat', { bot: true, card: { cid: id, name: 'Rook', hp: { cur: 40, max: 40 }, ac: 14 } });
    return id; });
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(() => (window.__pdTable.view().game.elog || []).some(l => /Rook drops the longbow and draws a dagger/.test(l)), null, { timeout: 60000 });
  const s = await page.evaluate(c => window.__pd.handsOf(c).map(i => i.name + ':' + i.state).join(' '), cid);
  expect(s).toContain('Dagger:held'); expect(s).toContain('Longbow:dropped');
  await page.waitForFunction(() => (window.__pdTable.view().game.elog || []).some(l => /Rook (attacks|hits) Goblin with Dagger|Rook (attacks|hits)/.test(l)), null, { timeout: 30000 });   // the attack is the next step of the same turn
});
