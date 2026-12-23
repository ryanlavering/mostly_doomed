// PD-425, second half: after the dice and before anything changes, the DM sees the result and sends it as it is, or changed.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { playTurn, sendResult, tickResults, tickHits, healNow, tickBots } from '../src/table/botrun.js';
import { pending } from '../src/table/allow.js';
import { nowState } from '../src/table/now.js';
import { encode, makeMap } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true }; let s = 0;
const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++s }, ctx);
/** Vex (a player's) beside an orc, Oak (another player's) near, on Vex's turn. */
function table(allow = {}) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(8, 6)), label: 'Hall' });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, ac: 12, speed: 30 } }, p2: { card: { cid: 'b', name: 'Oak', hp: { cur: 3, max: 9 }, ac: 12 } } } };
  g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'c:b', x: 1, y: 2 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 2, y: 1 }); g = red(g, 'g/enc', {});
  g = red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }, { key: 'c:b', total: 2 }] }); return allow ? red(g, 'g/allowset', allow) : g;
}
const device = (box, me) => ({ view: () => ({ me, host: 'dm', game: box.g }), submit: (k, d) => { const n = red(box.g, k, d, me); if (n === box.g) return false; box.g = n; return true; }, emit() {} });
const orc = hp => ({ bag: { init: { rows: [{ name: 'Orc 1', hp: { cur: hp, max: 15 } }] }, characters: [] }, save() {}, monsterInfo: () => ({ ac: 5, attacks: [{ name: 'Axe', damage: '1d1+3', toHit: 30, reach: 5 }] }) });
const vex = (roll = 30) => ({ bag: { characters: [{ id: 'a', hp: { cur: 9, max: 9 } }], init: { rows: [] } }, save() {}, monsterInfo: () => ({ ac: 5 }), attacksOf: () => [{ key: 'atk:1', label: 'Sword attack', bonus: 3, reach: 5, damageKey: 'dmg:1' }], rollAttack: (c, k) => ({ ok: true, total: k === 'dmg:1' ? 6 : roll }) });
const setup = (roll, allow) => { const box = { g: table(allow) }, p1 = device(box, 'p1'), dm = device(box, 'dm'), pd = orc(10); playTurn(p1, box.g, 'c:a', vex(roll), { steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:1' }] }); return { box, p1, dm, pd, hp: () => pd.bag.init.rows[0].hp.cur }; };

test('@quick a player\'s hit waits: nothing is told, no HP moves, the turn cannot end and no bot plays on; sent as it is, it lands once', () => {
  const { box, p1, dm, pd, hp } = setup(30), x = box.g.res[0]; expect(x).toMatchObject({ a: 'p1', key: 'c:a', target: 'm:Orc 1', hit: true, total: 30, n: 6 }); expect(JSON.stringify(x)).not.toMatch(/"ac"|"hp"/);
  expect(box.g.elog || []).not.toContainEqual(expect.stringContaining('hits')); expect(box.g.hits || []).toEqual([]); expect(box.g.enc.acts['c:a'].action).toBe(true); expect(pending(box.g, 'dm')).toMatchObject([{ id: x.id, secs: 3 }]);
  expect(nowState(box.g, 'p1', {}).actions.find(a => a.id === 'end-turn')).toMatchObject({ disabled: true });
  const turn = { ...box.g, enc: { ...box.g.enc, turn: 1 } }, off = nowState(turn, 'dm', { isDM: true, autoMon: false }).actions; for (const id of ['attack', 'play-turn', 'end-turn']) expect(off.find(a => a.id === id), id).toMatchObject({ disabled: true });   // an opportunity attack that may fell the orc on its own turn (P34-1)
  const at = { ...box.g, enc: { ...box.g.enc, turn: 1 } }, state = {}; tickBots({ ...dm, view: () => ({ me: 'dm', host: 'dm', game: at }) }, at, pd, state, { autoMonsters: true }); expect(state.done).toBeUndefined();
  expect(sendResult(dm, x, {}, pd, true)).toBe(true); expect(sendResult(dm, x, {}, pd, true)).toBe(false); expect(hp()).toBe(4); expect(box.g.elog.at(-1)).toMatch(/^Vex hits Orc 1 with Sword.* for 6\.$/); expect(box.g.res).toEqual([]);
});

test('@quick the DM changes it: a hit to a miss, a miss to a hit, the damage, the words; the table is not told that it was changed', () => {
  let a = setup(30); sendResult(a.dm, a.box.g.res[0], { hit: false, n: 0 }, a.pd, true); expect(a.hp()).toBe(10); expect(a.box.g.elog.at(-1)).toMatch(/^Vex attacks Orc 1 with Sword.* and misses\.$/);
  a = setup(2); expect(a.box.g.res[0]).toMatchObject({ hit: false, n: 0 }); sendResult(a.dm, a.box.g.res[0], { hit: true, n: 4 }, a.pd, true); expect(a.hp()).toBe(6); expect(a.box.g.elog.at(-1)).toMatch(/^Vex hits Orc 1 .* for 4\.$/);
  a = setup(30); sendResult(a.dm, a.box.g.res[0], { n: 10, text: 'Vex runs the orc through.' }, a.pd, true); expect(a.hp()).toBe(0); expect(a.box.g.elog).toContain('Vex runs the orc through.'); expect(a.box.g.enc.phase).toBe('free');
});

test('@quick a changed result leaves no trace in the shared log: not the roll, not the dice, not the DM\'s note (PD-459)', () => {
  const last = (total, f) => { const a = setup(total), x = a.box.g.res[0]; sendResult(a.dm, x, f, a.pd, true); return a.box.g.events.filter(e => ['hit', 'miss', 'shot', 'crit'].includes(e.k)).at(-1); };
  const miss = last(30, { hit: false, n: 0 }); expect(miss.k).toBe('miss'); expect(JSON.stringify([miss.x, miss.w])).not.toMatch(/30|to hit|Rolled|sent/);
  const hit = last(2, { hit: true, n: 4 }); expect(hit).toMatchObject({ k: 'hit', n: 4 }); expect(hit.x).not.toMatch(/to hit|Rolled|sent/);
  const less = last(30, { n: 5 }); expect(less.n).toBe(5); expect(less.x).toMatch(/30 to hit, 5 damage/);
  expect(last(30, { hit: false, n: 0, text: 'The blade slips.' }).x).toBe('The blade slips.'); expect(last(30, {}).x).toMatch(/30 to hit, .*6 damage|30 to hit, 6/); expect(last(2, {}).x).toMatch(/2 to hit: misses/);
});

test('@quick only the DM holds or changes it; with the DM\'s phone gone the player\'s device lets it go, unless it is held', () => {
  const { box, p1, dm, pd, hp } = setup(30), id = box.g.res[0].id; expect(red(box.g, 'g/reshold', { id }, 'p1')).toBe(box.g); expect(red(box.g, 'g/resdone', { id }, 'p2')).toBe(box.g);
  dm.submit('g/reshold', { id }); expect(sendResult(p1, box.g.res[0], {}, vex(), false)).toBe(false); expect(box.g.res).toHaveLength(1);
  const b = setup(30); expect(sendResult(b.p1, b.box.g.res[0], {}, vex(), false)).toBe(true); expect(b.box.g.hits).toMatchObject([{ target: 'm:Orc 1', n: 6 }]); tickHits(b.dm, b.box.g, true, b.pd); expect(b.hp()).toBe(4);
});

test('@quick a heal goes back to the caster\'s device with what the DM made of it, and is done once', () => {
  const box = { g: table({}) }, p1 = device(box, 'p1'), dm = device(box, 'dm'), pd = vex(); healNow(p1, box.g, 'c:a', 'c:b', 5, pd, 'Vex\'s Cure Wounds heals Oak', ' for 5', () => {}, false);
  expect(box.g.fx).toEqual([]); expect(red(box.g, 'g/resend', { id: box.g.res[0].id, n: 99 }, 'p1')).toBe(box.g); sendResult(dm, box.g.res[0], { n: 2 }, orc(9), true); const old = box.g; tickResults(dm, old, 'dm', true, orc(9)); expect(box.g.res).toHaveLength(1);
  tickResults(p1, old, 'p1', false, pd); tickResults(p1, old, 'p1', false, pd); expect(box.g.fx).toMatchObject([{ key: 'c:b', kind: 'heal', n: 2 }]); expect(box.g.res).toEqual([]); expect(box.g.elog.at(-1)).toContain('heals Oak for 2');
});

test('@quick the setting: off, or without any, results go out at once; monsters\' wait only when the DM wants to see every one', () => {
  for (const allow of [null, { res: 'off' }]) { const a = setup(30, allow); expect(a.box.g.res || []).toEqual([]); expect(a.box.g.hits).toHaveLength(1); }
  const swing = allow => { const box = { g: table(allow) }, dm = device(box, 'dm'), pd = orc(10); playTurn(dm, box.g, 'm:Orc 1', pd, { say: text => dm.submit('g/elog', { text }), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); return { box, dm, pd }; };
  expect(swing({}).box.g.fx).toMatchObject([{ key: 'c:a', kind: 'damage' }]); const { box, dm, pd } = swing({ res: 'all' }); expect(box.g.fx).toEqual([]); expect(box.g.res).toHaveLength(1);
  sendResult(dm, box.g.res[0], { hit: true, n: 1 }, pd, true); expect(box.g.fx).toMatchObject([{ key: 'c:a', kind: 'damage', n: 1 }]);
});

test('two phones: the DM changes the damage before the player hears of it, and keeps the rolled result in a list of their own', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 });
  const cid = await b.evaluate(() => { const id = localStorage.getItem('pd.table.cid'); window.__pd.charOps.addItem(id, { name: 'Mace', type: 'melee', equipped: true }); window.__pd.rollAttack = (c, k) => ({ ok: true, total: /^dmg/.test(k) ? 5 : 25 }); return id; });
  await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
  await page.evaluate(id => { const t = window.__pdTable; window.__pd.bag.init = { rows: [{ name: 'Goblin', hp: { cur: 7, max: 7 }, ac: 13, total: 1 }], turn: 0, round: 1 }; localStorage.setItem('pd.table.allow', '{}'); localStorage.setItem('pd.table.automon', '0'); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(k => { const t = window.__pdTable, e = t.view().game.enc; if (!e || e.phase !== 'combat' || !t.view().game.allow) return false; if (e.order[e.turn] === k) return true; t.submit('g/endturn', {}); return false; }, 'c:' + cid, { timeout: 15000, polling: 500 });
  const top = () => page.locator('#tabledrawer canvas[data-map]').evaluate(e => Math.round(e.getBoundingClientRect().top)),   /* PD-460: the question opens over the log; the board itself must not move */ card = page.locator('#tabledrawer [data-result]'), strip = b.locator('#tabledrawer [data-now]');
  await expect(strip.getByRole('button', { name: 'Attack', exact: true })).toBeVisible(); const before = await top(); await strip.getByRole('button', { name: 'Attack', exact: true }).click();
  await expect(card).toContainText('Thorn hits Goblin with Mace'); await expect(page.locator('#tabledrawer [data-now] .nowtext')).toHaveText('Play waits for your ruling'); await expect(card).toContainText('Only you: 25 against AC 13. Goblin: 7 to 2 HP'); expect(await top()).toBe(before); await expect(card.getByRole('button', { name: 'Send' })).toBeInViewport(); await page.screenshot({ path: 'test-results/shots/pd425-result.png' });
  const log = b.locator('#tabledrawer [data-log]'); await expect(strip).toContainText('The DM is deciding'); await expect(log).not.toContainText(/hits\s*Goblin/);   // PD-459, PD-460: told where the actions are
  await expect(strip.getByRole('button', { name: 'End turn' })).toBeDisabled();
  await card.getByRole('button', { name: 'Change' }).click(); await page.getByLabel('Damage', { exact: true }).fill('3'); await expect(page.getByLabel('What the players read')).toHaveValue(/for 3\.$/); await page.screenshot({ path: 'test-results/shots/pd425-change.png' }); await card.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => b.evaluate(() => window.__pdTable.view().game.elog.join('|'))).toMatch(/Thorn hits Goblin with Mace.* for 3\./); await expect(log.locator('.ev[data-kind="hit"]')).toContainText('−3'); await expect(strip.getByRole('button', { name: 'End turn' })).toBeEnabled(); expect(await page.evaluate(() => window.__pd.bag.init.rows.find(r => r.name === 'Goblin').hp.cur)).toBe(4);
  await expect(page.locator('[data-reslog]')).toContainText('5 became 3'); await expect(b.locator('[data-reslog]')).toHaveCount(0);
  await b.evaluate(() => window.__pdTable.submit('g/endturn', {})); await page.evaluate(() => { const t = window.__pdTable, p = t.view().game.pos['m:Goblin']; t.submit('g/move', { key: 'm:Goblin', from: { x: p.x, y: p.y }, path: [{ x: 3, y: 1 }, { x: 4, y: 1 }] }); });   // P34-3: the sheet is on Ben's phone, so the attack is Ben's to make
  const oa = p => p.locator('#tabledrawer .card', { hasText: 'Opportunity attacks' }); await expect(oa(b).getByRole('button', { name: /^Attack: Mace/ })).toBeVisible(); await expect(oa(page)).toContainText('Ben decides'); await expect(oa(page).getByRole('button', { name: /^Attack/ })).toHaveCount(0); await expect(oa(page).getByRole('button', { name: 'Pass' })).toBeVisible();
});
