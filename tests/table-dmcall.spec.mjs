// PD-447 (owner): while the DM has a call to make, no other action is carried out and no turn begins or ends.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap } from './helpers/table.mjs';
import { dmCall, counting, pending, cleanAllow } from '../src/table/allow.js';

test('@quick what counts as a call, in what order, and that a countdown never runs past one', () => {
  const g = { enc: { phase: 'combat', queue: [], order: [], down: {} }, cards: {}, allow: cleanAllow({}), tries: [], exams: [], decl: [], res: [] }, call = o => (dmCall({ ...g, ...o }, 'dm') || {}).id;
  expect(call({})).toBeUndefined(); expect(dmCall({ ...g, enc: null, tries: [{ id: 't', st: 'ask' }] }, 'dm')).toBeNull();
  for (const st of ['ask', 'pass', 'fail']) expect(call({ tries: [{ id: 't', st }] })).toBe('t'); for (const st of ['roll', 'yes', 'no', 'told']) expect(call({ tries: [{ id: 't', st }] })).toBeUndefined();   // a player's roll is not the DM's call
  const cards = { p: { card: { cid: 'vex' } }, b: { bot: true, card: { cid: 'rook' } } }, burst = { ...g.enc, burst: [{ name: 'Mephit 1' }] };
  expect(call({ exams: [{ id: 'x', st: 'ask' }] })).toBe('x'); expect(call({ cards, exams: [{ id: 'x', st: 'ask', key: 'c:vex' }] })).toBe('x'); expect(call({ cards, exams: [{ id: 'x', st: 'ask', key: 'c:rook' }] })).toBeUndefined();   // a bot's look holds nobody up expect(call({ exams: [{ id: 'x', st: 'roll' }] })).toBeUndefined();
  expect(call({ res: [{ id: 'r', kind: 'heal', head: '', detail: '', n: 1 }] })).toBe('r'); expect(call({ cards, enc: burst })).toBe('burst:Mephit 1'); expect(call({ cards: { b: cards.b }, enc: burst })).toBeUndefined();   // only bots play: watch it
  const ask = { id: 'a', a: 'ann', key: 'c:a', type: 'object', text: 'x', st: 'ask' }, free = { ...g, enc: { ...g.enc, phase: 'free' }, decl: [ask] };
  expect(counting(pending(free, 'dm'), free).id).toBe('a'); const idea = { ...free, tries: [{ id: 't', st: 'ask' }] }; expect(counting(pending(idea, 'dm'), idea)).toBeNull();
  const held = { ...free, decl: [{ ...ask, st: 'hold' }, { ...ask, id: 'b', a: 'ben' }] }; expect(counting(pending(held, 'dm'), held)).toBeNull();
});

test('a player\'s idea stops the fight until the DM rules: no end of turn, no monster turn, and both sides are told why', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 1280, height: 1200 });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '1'));
  await b.evaluate(() => { window.__pd.charOps.edit('thorn', { hp: { max: 200, cur: 200 } }); window.__pd.save(); }); await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.hp.cur === 200));   // the orc may strike first, and a critical hit would end the test with Thorn down
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Orc 1', x: 7, y: 6 }); });
  const mine = () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat' && e.order[e.turn] === 'c:thorn'; };
  await b.waitForFunction(mine, null, { timeout: 30000 });
  const at = () => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.round + ':' + e.turn; }), was = await at();
  await b.evaluate(() => window.__pdTable.submit('g/try', { key: 'c:thorn', text: 'swing from the lamp' })); await until(page, () => window.__pdTable.view().game.tries.length === 1);
  await expect(b.locator('#tabledrawer [data-deciding]')).toContainText('The DM is deciding: Thorn: swing from the lamp. Everything else waits.');
  { const take = b.getByRole('button', { name: /^Take \d+$/ }); if (await take.count()) await take.click(); }   // PD-463: damage to apply is a question, which stands where the buttons are
  await expect(page.locator('#tabledrawer .hturn b')).toHaveText('Needs you'); await expect(b.getByRole('button', { name: 'End turn', exact: true })).toBeDisabled();
  await b.evaluate(() => { window.__pdTable.submit('g/endturn', {}); window.__pdTable.submit('g/move', { key: 'c:thorn', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }] }); });   // a screen that lags behind
  await page.waitForTimeout(1500); expect(await at()).toBe(was); expect(await page.evaluate(() => window.__pdTable.view().game.pos['c:thorn'].x)).toBe(1);
  await b.screenshot({ path: 'test-results/shots/dmcall-player.png' });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/tryres', { id: t.view().game.tries[0].id, act: 'no' }); });
  await expect(b.locator('#tabledrawer [data-deciding]')).toHaveCount(0); await b.locator('#tabledrawer [data-question]').getByRole('button', { name: 'OK' }).click(); await b.getByRole('button', { name: 'End turn', exact: true }).click();
  await page.waitForFunction(w => { const e = window.__pdTable.view().game.enc; return e.round + ':' + e.turn !== w; }, was, { timeout: 8000 });
  expect(await page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn]; })).toBe('m:Orc 1');
});
