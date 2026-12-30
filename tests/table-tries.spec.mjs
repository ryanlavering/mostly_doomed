// PD-413, step 2: Other. A player says what the character tries; the DM asks for a check, allows it or not, and decides what it costs; everyone sees each step.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { capture, restoreOp } from '../src/table/snapshot.js';
import { lastLines } from '../src/table/now.js';
import { edges, edgeText, usesUp } from '../src/table/stance.js';

let n = 0; const red = (g, k, d, a = 'p1') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(8, 8)), label: 'T' }, 'dm');
  for (const [u, cid] of [['p1', 'a'], ['p2', 'b']]) { g = red(g, 'g/card', { card: { cid, name: cid === 'a' ? 'Vex' : 'Rook', hp: { cur: 9, max: 9 } } }, u); g = red(g, 'g/place', { key: 'c:' + cid, x: cid === 'a' ? 1 : 3, y: 1 }, 'dm'); }
  g = red(g, 'g/place', { key: 'm:Orc', x: 5, y: 1 }, 'dm'); g = red(g, 'g/enc', {}, 'dm'); return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'c:b', total: 10 }, { key: 'm:Orc', total: 5 }] }, 'dm');
}
const say = (g, text = 'swing from the chandelier') => red(g, 'g/try', { key: 'c:a', text }), id = g => g.tries[0].id;

test('@quick an idea costs nothing until the DM rules; a check, a roll, what happens; each step is told', () => {
  let g = say(fight()); expect(g.tries[0]).toMatchObject({ st: 'ask', name: 'Vex' }); expect(g.enc.acts['c:a'] || {}).toEqual({}); expect(g.elog.at(-1)).toBe('Vex tries something: swing from the chandelier');
  expect(say(g, 'another')).toBe(g);   // one at a time
  g = red(g, 'g/tryres', { id: id(g), act: 'check', skill: 'acrobatics', dc: 15, cost: 'action' }, 'dm'); expect(g.tries[0]).toMatchObject({ st: 'roll', skill: 'acrobatics' }); expect(g.enc.acts['c:a'].action).toBe(true); expect(g.elog.at(-1)).toBe('The DM asks Vex for Acrobatics (action).'); expect(g.elog.join()).not.toContain('15');
  expect(red(g, 'g/tryroll', { id: id(g), total: 18 }, 'p2')).toBe(g); g = red(g, 'g/tryroll', { id: id(g), total: 18, d20: 14, bonus: 4 }); expect(g.tries[0].st).toBe('pass'); expect(g.elog.at(-1)).toBe('Vex rolls Acrobatics: 18, a success.'); expect(g.feed.at(-1)).toMatchObject({ label: 'Vex · Acrobatics', total: 18, notation: '1d20+4' });
  expect(red(g, 'g/tryclose', { id: id(g) })).toBe(g);   // the DM still has to say what happens
  expect(say(g, 'something new').tries.map(t => t.text)).toEqual(['something new']);   // but a DM who never answers does not hold the player up
  g = red(g, 'g/tryres', { id: id(g), act: 'tell', note: 'You land behind the orc.' }, 'dm'); expect(g.tries[0].st).toBe('told'); expect(g.elog.at(-1)).toBe('Vex: You land behind the orc.'); expect(red(g, 'g/tryclose', { id: id(g) }).tries).toEqual([]);
});

test('@quick the DM can take an unanswered check back and ask again; what it cost this turn is given back (run 16, 031)', () => {
  let g = say(fight()); const ask = o => { g = red(g, 'g/tryres', { id: id(g), act: 'check', skill: 'athletics', dc: 15, cost: 'action', ...o }, 'dm'); }, back = (a = 'dm') => red(g, 'g/tryres', { id: id(g), act: 'back' }, a);
  expect(back()).toBe(g); ask(); expect(back('p1')).toBe(g); g = back();
  expect(g.tries[0]).toMatchObject({ st: 'ask', text: 'swing from the chandelier' }); expect(g.tries[0].skill).toBeUndefined(); expect(g.tries[0].dc).toBeUndefined(); expect(g.enc.acts['c:a'].action).toBe(false); expect(g.elog.at(-1)).toBe('The DM takes back the Athletics check for Vex.');
  ask({ skill: 'intimidation', dc: 10 }); expect(g.tries[0]).toMatchObject({ st: 'roll', skill: 'intimidation', dc: 10 }); expect(g.enc.acts['c:a'].action).toBe(true);
  g = red(g, 'g/tryroll', { id: id(g), total: 12 }); expect(back()).toBe(g);   // rolled: it stands
  let u = red(fight(), 'g/eact', { key: 'c:a', act: 'action' }); g = say(u); ask(); g = back(); expect(g.enc.acts['c:a'].action).toBe(true);   // an action used before the idea is not given back
});

test('@quick the DM decides the cost; only the DM rules; no idea from the dying, for someone else or without words; a restore and the next map clear them', () => {
  const g = say(fight()), r = o => red(g, 'g/tryres', { id: id(g), ...o }, 'dm');
  expect(r({ act: 'yes', cost: 'bonus' }).enc.acts['c:a']).toMatchObject({ bonus: true, action: false }); expect(r({ act: 'yes', cost: 'none' }).enc.acts['c:a']).toBeUndefined(); expect(r({ act: 'yes' }).enc.acts['c:a']).toBeUndefined();
  const no = r({ act: 'no', cost: 'action', note: 'The rope is rotten.' }); expect(no.enc.acts['c:a']).toBeUndefined(); expect(no.elog.at(-1)).toBe('The DM rules it out for Vex. The rope is rotten.'); expect(say(no, 'jump instead').tries.map(t => t.text)).toEqual(['jump instead']);
  expect(red(g, 'g/tryres', { id: id(g), act: 'yes', cost: 'none' }, 'p1')).toBe(g); for (const o of [{ skill: 'juggling', dc: 10 }, { skill: 'stealth', dc: 99 }, { skill: 'stealth' }]) expect(r({ act: 'check', ...o })).toBe(g);
  const f = fight(); expect(red(f, 'g/try', { key: 'c:a', text: 'x' }, 'p2')).toBe(f); expect(say(f, '   ')).toBe(f); expect(say(f, 'y'.repeat(500)).tries[0].text.length).toBe(160); const down = { ...f, dying: { 'c:a': { st: 'dying', s: 0, f: 0 } } }; expect(say(down)).toBe(down);
  expect(red(g, 'g/leave', {}, 'dm').tries).toEqual([]); expect(red(g, 'g/restore', restoreOp(capture(fight())), 'dm').tries).toEqual([]);
});

test('@quick the DM can ask for a check nobody announced; only the DM, one at a time (run 14, 002)', () => {
  const f = { ...fight(), enc: { phase: 'free', order: [], down: {}, queue: [] } }, ask = (g, a = 'dm', check = { skill: 'perception', dc: 12 }) => red(g, 'g/try', { key: 'c:a', text: 'listen at the door', check }, a);
  let g = ask(f); expect(g.tries[0]).toMatchObject({ st: 'roll', skill: 'perception', dc: 12, cost: 'none' }); expect(g.elog.at(-1)).toBe('The DM asks Vex for Perception: listen at the door'); expect(ask(g)).toBe(g);
  expect(ask(f, 'p1')).toBe(f); for (const c of [null, {}, { skill: 'juggling', dc: 12 }, { skill: 'stealth', dc: 99 }]) expect(ask(f, 'dm', c)).toBe(f);
  g = red(g, 'g/tryroll', { id: id(g), total: 14 }); expect(g.tries[0].st).toBe('pass'); g = red(g, 'g/tryres', { id: id(g), act: 'tell', note: 'Two voices.' }, 'dm'); expect(g.elog.at(-1)).toBe('Vex: Two voices.');
});
test('@quick a natural 20 on a death save, or a death, keeps its place in the strip', () => {
  expect(lastLines(['a', 'b', 'c', 'd'])).toEqual(['b', 'c', 'd']); expect(lastLines(['Vex: death save 20. Awake again', 'b', 'c', 'd'])).toEqual(['Vex: death save 20. Awake again', 'c', 'd']);
  expect(lastLines(['Rook is killed outright.', 'b'])).toEqual(['Rook is killed outright.', 'b']); expect(lastLines(['Vex: death save 2 (0 successes, 1 failure).', 'b', 'c', 'd'])).toEqual(['b', 'c', 'd']); expect(lastLines([])).toEqual([]);
});

test('two devices: in free movement the DM asks for Perception, and a hurt companion gets a potion', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); });
  const box = page.locator('#tabledrawer [data-askcheck]'), pl = b.locator('#tabledrawer [data-tries]'); await openSheet(page, 'turns'); await box.locator('summary').click(); await box.getByLabel('What the check is for').fill('listen at the door'); await box.getByLabel('DC of the check').selectOption('10');
  await page.evaluate(() => { window.__was = document.querySelector('#tabledrawer [data-askcheck]'); window.__pdTable.submit('g/elog', { text: 'something else' }); }); await until(page, () => !window.__was.isConnected);   // the form was drawn anew (late on a slow machine), and what was typed is still there
  await expect(box.getByLabel('What the check is for')).toHaveValue('listen at the door'); await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/pd417-askcheck-390.png' });
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1);
  await box.getByRole('button', { name: 'Ask' }).click(); await pl.getByRole('button', { name: 'Roll Perception' }).click(); await expect(pl).toContainText(/You rolled -?\d+/);
  const cid = await page.evaluate(() => { const pd = window.__pd, c = { ...structuredClone(pd.bag.characters.find(c => c.id === 'thorn') || {}), id: 'giver', name: 'Giver', items: [{ id: 'pot1', name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' }] }; if (!c.hp) c.hp = { cur: 9, max: 9 }; pd.bag.characters.push(c); pd.save(); return c.id; });
  await page.evaluate(cid => { const t = window.__pdTable; t.submit('g/seat', { card: { cid, name: 'Giver', hp: { cur: 9, max: 9 } } }); t.submit('g/place', { key: 'c:' + cid, x: 2, y: 1 }); }, cid); await until(page, () => !!window.__pdTable.view().game.pos['c:giver']);
  await openSheet(page, 'turns'); await page.locator('#tabledrawer [data-give="c:thorn"]').click(); await until(page, () => window.__pdTable.view().game.elog.some(x => /Giver gives Thorn a healing potion \(\d+ HP\)/.test(x))); await until(page, () => window.__pdTable.view().game.fx.some(f => f.kind === 'heal' && f.key === 'c:thorn'));
  await expect(page.locator('#tabledrawer [data-give]')).toHaveCount(0);   // one potion, one use
});

test('two devices: the player tells the DM from the palette, the DM asks for a check, the player rolls, the DM says what happens', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); await page.evaluate(() => { localStorage.setItem('md.table.automon', '0'); localStorage.setItem('md.table.newbot', '0'); });
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map); await b.setViewportSize({ width: 390, height: 844 }); await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc', x: 2, y: 1 }); t.submit('g/enc', {}); });
  await expect(async () => { expect(await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a[0] === 'm') t.submit('g/endturn', {}); return a; })).toBe('c:thorn'); }).toPass({ timeout: 20000 });
  const strip = b.locator('#tabledrawer [data-now]'); await strip.getByRole('button', { name: 'More…' }).click(); const inp = b.locator('#tabledrawer').getByLabel('Something else'); await inp.fill('kick the brazier over'); await b.evaluate(() => window.__pdTable.emit('state')); await expect(inp).toHaveValue('kick the brazier over');
  await b.screenshot({ path: 'test-results/shots/pd413-other-player.png' }); await b.locator('#tabledrawer').getByRole('button', { name: 'Tell the DM' }).click(); await closeSheet(b);
  const dm = page.locator('#tabledrawer [data-tries]'), pl = b.locator('#tabledrawer [data-tries]'); await expect(dm).toContainText('Thorn: kick the brazier over'); await expect(pl).toContainText('You told the DM'); await expect(page.locator('#tabledrawer .hturn b')).toHaveText('Needs you');
  expect(await dm.locator('.nm').first().evaluate(x => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().width <= x.getBoundingClientRect().width + 1 && getComputedStyle(x).whiteSpace === 'normal' && x.offsetWidth > 250; })).toBe(true);   // the whole idea can be read
  await dm.getByRole('button', { name: 'Ask a check…' }).click(); await dm.getByLabel('Skill to roll').selectOption('athletics'); await dm.getByLabel('DC', { exact: true }).selectOption('5'); await dm.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/pd413-other-dm.png' });   // PD-463: the form is the question's sheet
  for (const p of [page, b]) expect(await p.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1);
  await dm.getByRole('button', { name: 'Ask for a check' }).click(); await pl.getByRole('button', { name: 'Roll Athletics' }).click(); await expect(pl).toContainText(/You rolled -?\d+: a (success|failure)/); expect(await b.evaluate(() => window.__pdTable.view().game.enc.acts['c:thorn'].action)).toBe(true);
  await dm.getByLabel('What happens').fill('Coals scatter around the orc.'); await dm.getByRole('button', { name: 'Tell everyone' }).click(); await expect(pl).toContainText('Coals scatter around the orc.'); await expect(b.locator('#tabledrawer [data-log]')).toContainText('Thorn: Coals scatter around the orc.');
  await pl.getByRole('button', { name: 'OK' }).click(); await expect(pl).toHaveCount(0);
});

test('@quick PD-417: the DM can grant advantage with the answer: it counts on the next attack, once, until the end of the next turn', () => {
  const g = say(fight()), w = x => edgeText(edges(x, 'c:a', 'm:Orc')), end = (x, k) => { for (let i = 0; i < k; i++) x = red(x, 'g/endturn', {}, 'dm'); return x; };
  const yes = red(g, 'g/tryres', { id: id(g), act: 'yes', cost: 'action', edge: true }, 'dm'); expect(w(yes)).toBe('advantage: the DM grants it'); expect(yes.elog.slice(-2)).toEqual(['The DM allows it for Vex (action).', 'Vex has advantage on their next attack.']); expect(usesUp(yes, 'c:a', 'm:Orc')).toBe(true);
  expect(w(red(yes, 'g/struck', { key: 'c:a', target: 'm:Orc' }))).toBe(''); expect(w(end(yes, 3))).not.toBe(''); expect(w(end(yes, 4))).toBe('');
  expect(w(red(g, 'g/tryres', { id: id(g), act: 'yes' }, 'dm'))).toBe(''); expect(w(red(g, 'g/tryres', { id: id(g), act: 'no', edge: true }, 'dm'))).toBe('');
  let c = red(g, 'g/tryres', { id: id(g), act: 'check', skill: 'acrobatics', dc: 5 }, 'dm'); c = red(c, 'g/tryroll', { id: id(c), total: 12 }); expect(w(red(c, 'g/tryres', { id: id(c), act: 'tell', note: 'You land behind it.', edge: true }, 'dm'))).toBe('advantage: the DM grants it');
});
