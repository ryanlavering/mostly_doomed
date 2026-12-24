// PD-413: the palette shows what a character can do now, in one place, with its cost; what cannot be done says why; and the last few actions, people's own included, are in the event list.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, createMap, closeSheet, justMe } from './helpers/table.mjs';
import { legalActions, likeliest } from '../src/table/palette.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'p1') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const sword = { key: 'atk:s', label: 'Shortsword attack', reach: 5, bonus: 5, damageKey: 'dmg:s' };
const pdOf = (o = {}) => ({ bag: { characters: [{ id: 'a', name: 'Vex', hp: { cur: 3, max: 9 } }], init: { rows: [] } }, attacksOf: () => [sword], handsOf: () => [{ id: 's', name: 'Shortsword', key: 'atk:s', kind: 'weapon', state: 'held', light: true }, { id: 'd', name: 'Dagger', key: 'atk:d', kind: 'weapon', state: 'held', light: true }], hasPotion: () => false, monsterInfo: () => ({ speed: 30, attacks: [] }), ...o });
function fight(orcX = 2) {
  const m = makeMap(12, 6); setKind(m, 0, 2, 'D'); let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(m), label: 'T' }, 'dm');
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 3, max: 9 }, speed: 30 } }); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }, 'dm'); g = red(g, 'g/place', { key: 'm:Orc 1', x: orcX, y: 1 }, 'dm'); g = red(g, 'g/enc', {}, 'dm');
  return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }] }, 'dm');
}
const by = l => Object.fromEntries(l.map(a => [a.id, a]));

test('@quick what is offered follows the board: a foe beside you, a door, a captive, a reward, a potion; nothing when it is not your turn', () => {
  let g = fight(); g = red(g, 'g/loot', { id: 'cap', x: 2, y: 2, kind: 'npc', label: 'Old Bram (bound captive)', awake: true }, 'dm'); g = red(g, 'g/loot', { id: 'gem', x: 1, y: 2, label: 'a gem' }, 'dm'); g = red(g, 'g/loot', { id: 'far', x: 9, y: 4, label: 'a crown' }, 'dm');
  const l = by(legalActions(g, 'c:a', pdOf({ hasPotion: () => true })));
  expect(l.attack).toMatchObject({ ok: true, hint: 'Shortsword on Orc 1', group: 'action' }); expect(l['free:cap'].label).toBe('Free Old Bram'); expect(l['take:gem']).toMatchObject({ group: 'free', ok: true }); expect(l['take:far']).toBeUndefined(); expect(l['door:0,2'].label).toBe('Open the door at 0,2'); expect(l.potion.ok).toBe(true);
  expect(l.offhand).toMatchObject({ ok: false, why: 'Attack with one light weapon first.' });
  expect(likeliest(Object.values(l)).map(a => a.id)).toEqual(['attack', 'potion', 'free:cap']);
  expect(legalActions(red(g, 'g/endturn', {}), 'c:a', pdOf())).toEqual([]); expect(legalActions({ ...g, enc: null }, 'c:a', pdOf())).toEqual([]);
  const far = legalActions(fight(9), 'c:a', pdOf()); expect(by(far).attack.why).toMatch(/Nothing in reach/); expect(likeliest(far).map(a => a.id)).toEqual(['dash', 'door:0,2', 'attack']);   // Attack stays in view and says why not
});

test('@quick the palette and the reducer agree: what it offers is accepted, what it refuses changes nothing', () => {
  let g = fight(); g = red(g, 'g/loot', { id: 'gem', x: 1, y: 2, label: 'a gem' }, 'dm'); g = red(g, 'g/loot', { id: 'cap', x: 2, y: 2, kind: 'npc', label: 'Old Bram (bound captive)', awake: true }, 'dm');
  const op = a => a.loot ? ['g/take', { id: a.loot, key: 'c:a' }] : a.door ? ['g/dreq', { key: 'c:a', ...a.door }] : ['dash', 'disengage'].includes(a.id) ? ['g/act', { key: 'c:a', act: a.id }] : null;
  const check = state => { let seen = 0; for (const a of legalActions(state, 'c:a', pdOf())) { const o = op(a); if (!o) continue; seen++; const after = red(state, ...o); expect(after === state ? 'refused' : 'done', a.id + ' ' + a.why).toBe(a.ok ? 'done' : 'refused'); } return seen; };
  expect(check(g)).toBe(5); const spent = red(g, 'g/eact', { key: 'c:a', act: 'action' }); expect(check(spent)).toBe(5); expect(by(legalActions(spent, 'c:a', pdOf()))['dash'].why).toMatch(/action is used/);
});

test('@quick people\'s own moves, Dash, Disengage and a potion are told; steps in a row are one line', () => {
  let g = fight(5); g = red(g, 'g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }], tell: true }); g = red(g, 'g/move', { key: 'c:a', from: { x: 1, y: 2 }, path: [{ x: 1, y: 3 }, { x: 2, y: 3 }], tell: true }); expect(g.elog.slice(-1)).toEqual(['Vex moves 15 ft.']); expect(g.elog.filter(l => /moves/.test(l)).length).toBe(1);
  expect(red(g, 'g/act', { key: 'c:a', act: 'dash', tell: true }).elog.at(-1)).toBe('Vex dashes.'); expect(red(g, 'g/act', { key: 'c:a', act: 'dash' }).elog.at(-1)).toBe('Vex moves 15 ft.');   // a bot tells its own
  expect(red(g, 'g/eact', { key: 'c:a', act: 'action', did: 'potion', n: 7 }).elog.at(-1)).toBe('Vex drinks a healing potion and regains 7 HP.'); expect(red(g, 'g/eact', { key: 'c:a', act: 'action', did: 'wins the game' }).elog).toEqual(g.elog);
});

test('on a phone: three likeliest, More with reasons, a potion through it, Dash through it, and the longer event list', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const o = window.__pd.charOps, t = window.__pdTable; o.edit(c, { class: 'Fighter', items: [], hp: { max: 20, cur: 4 } }); o.addItem(c, { name: 'Longsword', type: 'melee', equipped: true }); o.addItem(c, { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' });
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  const mine = () => expect(async () => { const [k, u] = await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a[0] === 'm') t.submit('g/endturn', {}); return [a, e && e.acts[a]]; }); expect(k).toBe('c:' + cid); expect(u || {}).toEqual({}); }).toPass({ timeout: 30000 });
  await mine(); const strip = page.locator('#tabledrawer [data-now]'), btns = strip.locator('.nowbtns button'), pal = page.locator('#tabledrawer [data-palette]');   // PD-460: More is a sheet
  await expect(btns).toHaveText([/^Attack/, 'Drink potion', 'More…', 'End turn'], { timeout: 20000 }); await expect(pal).toHaveCount(0);
  const inside = async () => { expect(await strip.evaluate(x => [...x.querySelectorAll('button, select')].filter(q => { const r = q.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 1); }).map(q => q.textContent))).toEqual([]); const w = await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; }); expect(w).toBeLessThanOrEqual(1); };
  await inside();
  await strip.getByRole('button', { name: 'More…' }).click(); await expect(pal.locator('[data-group="action"]')).toContainText('Longsword on Orc 1'); await expect(page.locator('#tabledrawer [data-sheet="more"] [data-group="also"]')).toContainText('Second Wind');   // MD-28: a badly hurt fighter's best; PD-460: at most four buttons, the rest is in More
  await inside(); await page.screenshot({ path: 'test-results/shots/pd413-more.png' });
  await pal.getByRole('button', { name: /Drink potion/ }).click(); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.join('|'))).toMatch(/drinks a healing potion and regains \d+ HP/);
  expect(await page.evaluate(c => window.__pd.charOps.find(c).hp.cur, cid)).toBeGreaterThan(4); await expect(strip.getByRole('button', { name: /^Attack( |$)/ })).toHaveCount(0);
  await strip.getByRole('button', { name: 'More…' }).click(); await expect(pal.getByRole('button', { name: /^Dash/ })).toBeDisabled(); await expect(pal).toContainText('Your action is used this turn.');
  await pal.getByRole('button', { name: 'Use bonus action for something else' }).click(); await expect(pal.getByRole('button', { name: 'Undo: bonus action used' })).toBeVisible();
  await closeSheet(page);
  await strip.getByRole('button', { name: 'End turn' }).click(); await mine(); await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: /^Dash/ }).click(); const log = page.locator('#tabledrawer [data-log]'); await expect(log).toContainText('dashes');   // PD-459: the log under the board
  const tall = () => page.evaluate(() => Math.round(document.querySelector('#tabledrawer [data-log]').getBoundingClientRect().height));   /* found and measured in one step: a redraw in between leaves the old box, 0 high */ await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'Short.' })); const one = await tall(); await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'A very long line that certainly wraps over several rows of the log on a phone screen, again and again and again, to see whether it grows.' })); await expect(log).toContainText('very long'); expect(await tall()).toBe(one); expect(one).toBeGreaterThan(40);   // PD-433: the box keeps its size
  await page.evaluate(() => { const t = window.__pdTable; for (let i = 1; i < 10; i++) t.submit('g/elog', { text: 'Line ' + i }); }); await expect(log.locator('.now1')).toContainText('Line 9'); await log.locator('.ev').first().click(); await expect(page.locator('#tabledrawer .tlfull')).toContainText('dashes'); await expect(page.locator('#tabledrawer .tlfull')).toContainText('Line 1'); await page.getByRole('button', { name: 'Close the log' }).click();
  const d = await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; }); expect(d).toBeLessThanOrEqual(1); await page.screenshot({ path: 'test-results/shots/pd413-strip.png' });
});
