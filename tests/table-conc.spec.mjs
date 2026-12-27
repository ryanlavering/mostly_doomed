// MD-35: damage from the table to someone concentrating asks for a Constitution save (SRD: DC 10 or half the damage). Bots roll at once, a person is asked, at 0 HP the spell has ended already.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, until, justMe, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function table() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(8, 8)), label: 'T' });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Tamsin', hp: { cur: 20, max: 20 } } }, 'p1');
  return red(g, 'g/seat', { bot: true, card: { cid: 'b', name: 'Vex', hp: { cur: 20, max: 20 } } });
}

test('@quick a save is asked by the holder or the DM, answered once, and told', () => {
  let g = table();
  for (const [d, a] of [[{ key: 'c:a', dc: 9 }, 'p1'], [{ key: 'c:a', dc: 10.5 }, 'p1'], [{ key: 'c:zz', dc: 10 }, 'dm'], [{ key: 'm:Orc', dc: 10 }, 'dm'], [{ key: 'c:a', dc: 10 }, 'p2']]) expect(red(g, 'g/conc', d, a)).toBe(g);
  g = red(g, 'g/conc', { key: 'c:a', dc: 12 }, 'p1'); const x = g.conc[0]; expect(x).toEqual({ id: x.id, key: 'c:a', dc: 12 });
  expect(red(g, 'g/concres', { id: x.id, ok: true }, 'p2')).toBe(g); expect(red(g, 'g/concres', { id: x.id, total: 14 }, 'p1')).toBe(g); expect(red(g, 'g/concres', { id: x.id, ok: true, total: 500 }, 'p1')).toBe(g);
  const done = red(g, 'g/concres', { id: x.id, total: 6, ok: false, spell: 'Bless' }, 'p1');
  expect(done.conc).toEqual([]); expect(done.elog.at(-1)).toBe('Tamsin loses Bless (6).'); expect(red(done, 'g/concres', { id: x.id, ok: true }, 'p1')).toBe(done);
  expect(red(g, 'g/concres', { id: x.id, total: 14, ok: true, spell: 'Bless' }, 'p1').elog.at(-1)).toBe('Tamsin keeps concentration (14).');
});
test('@quick the DM answers for another device: the holder carries it out, with the DM\'s answer', () => {
  let g = red(table(), 'g/conc', { key: 'c:a', dc: 10 }, 'dm'); const id = g.conc[0].id;
  g = red(g, 'g/concres', { id, total: 4, ok: false }); expect(g.conc[0]).toMatchObject({ ok: false, total: 4 }); expect(red(g, 'g/concres', { id, ok: true })).toBe(g);
  g = red(g, 'g/concres', { id, ok: true, total: 19, spell: 'Bless' }, 'p1'); expect(g.conc).toEqual([]); expect(g.elog.at(-1)).toBe('Tamsin loses Bless (4).');
  let s = red(table(), 'g/conc', { key: 'c:b', dc: 10 }); s = red(s, 'g/concres', { id: s.conc[0].id, ok: true }); expect(s.conc).toEqual([]);   // a seat is the DM's own
  let gone = red(table(), 'g/conc', { key: 'c:b', dc: 10 }); const was = gone.events.length; gone = red(gone, 'g/concres', { id: gone.conc[0].id, drop: true }); expect([gone.conc.length, gone.events.length]).toEqual([0, was]);
});

async function solo(app, page) {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await openTable(page); await justMe(page); await until(page, () => window.__pdTable.view().ready);
  await randomIntoParty(page); await createMap(page);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  await page.evaluate(c => { window.__pd.charOps.edit(c, { hp: { max: 60, cur: 60 } }); window.__pd.charOps.setConcentration(c, 'Bless'); window.__pd.save();
    const t = window.__pdTable, was = t.submit.bind(t); window.__sent = []; t.submit = (k, d) => { if (k.startsWith('g/conc')) window.__sent.push(k); return was(k, d); }; }, cid);
  return cid;
}
const hit = (page, cid, n) => page.evaluate(async ([c, n]) => { const { changeHp } = await import('/src/table/hppane.js'), t = window.__pdTable; changeHp(t, t.view().game, 'c:' + c, 'damage', n, window.__pd, true); }, [cid, n]);
const conc = (page, cid) => page.evaluate(c => Object.keys(window.__pd.charOps.find(c).active || {}).filter(k => k.startsWith('conc:')), cid);
const told = page => page.evaluate(() => (window.__pdTable.view().game.elog || []).filter(l => /concentration|loses Bless/.test(l)));

test('a bot rolls its concentration save at once, one for one hit', async ({ app, page }) => {
  test.setTimeout(120000); const cid = await solo(app, page); await hit(page, cid, 8);
  await until(page, () => window.__sent.includes('g/concres') && !window.__pdTable.view().game.conc.length); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__sent)).toEqual(['g/conc', 'g/concres']);
  const lines = await told(page); expect(lines).toHaveLength(1); expect(lines[0]).toMatch(/(keeps concentration|loses Bless) \(\d+\)\./);
  expect((await conc(page, cid)).length).toBe(/keeps/.test(lines[0]) ? 1 : 0);
});
test('a person is asked, also after a reload of the question; a failure ends the spell on the sheet', async ({ app, page }) => {
  test.setTimeout(120000); const cid = await solo(app, page);
  await page.evaluate(c => window.__pdTable.submit('g/autoplay', { cid: c, on: false }), cid);
  await hit(page, cid, 50);   // DC 25: nobody at level 1 makes it
  const card = page.locator('#tabledrawer [data-conc]'); await expect(card).toContainText('Constitution save, DC 25, to keep Bless'); await page.waitForTimeout(1500);
  expect(await conc(page, cid)).toEqual(['conc:Bless']); await card.getByRole('button', { name: 'Roll' }).click();
  await until(page, () => !window.__pdTable.view().game.conc.length); await expect.poll(() => conc(page, cid)).toEqual([]); await expect(card).toHaveCount(0);
  expect((await told(page))[0]).toMatch(/loses Bless \(\d+\)\./);
});
test('MD-121: whoever is stunned loses the spell, told once and without a save; frightened does not do it', async ({ app, page }) => {
  test.setTimeout(120000); const cid = await solo(app, page), mark = c => page.evaluate(([id, c]) => { window.__pd.charOps.setCondition(id, c, true); window.__pd.save(); window.__pdTable.emit('state'); }, [cid, c]);
  await mark('Frightened'); await page.waitForTimeout(1500); expect(await conc(page, cid)).toEqual(['conc:Bless']);
  await mark('Stunned'); await expect.poll(() => conc(page, cid), { timeout: 8000 }).toEqual([]); await page.waitForTimeout(1200);
  const l = await told(page); expect(l).toHaveLength(1); expect(l[0]).toMatch(/is stunned and loses Bless\.$/); expect(await page.evaluate(() => window.__sent)).toEqual([]);
});
test('at 0 HP there is no save: the sheet has ended the spell', async ({ app, page }) => {
  test.setTimeout(120000); const cid = await solo(app, page); await hit(page, cid, 70);
  await page.waitForTimeout(1500); expect(await conc(page, cid)).toEqual([]); expect(await page.evaluate(() => window.__sent)).toEqual([]);
});
test('Manual: the game does not roll a bot\'s save; it is a line, and Apply rolls it once', async ({ app, page }) => {
  test.setTimeout(120000); const cid = await solo(app, page);
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'));
  await hit(page, cid, 8);
  const card = page.locator('#tabledrawer [data-question] [data-chain]'); await expect(card).toContainText('Constitution save, DC 10, or Bless ends');
  await expect(page.locator('#tabledrawer [data-conc]')).toHaveCount(0); await page.waitForTimeout(2500); expect(await page.evaluate(() => window.__sent)).toEqual(['g/conc']);
  await card.getByRole('button', { name: 'Apply', exact: true }).click();
  await until(page, () => !window.__pdTable.view().game.conc.length); await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => window.__sent)).toEqual(['g/conc', 'g/concres']); expect((await told(page))[0]).toMatch(/(keeps concentration|loses Bless) \(\d+\)\./);
});
