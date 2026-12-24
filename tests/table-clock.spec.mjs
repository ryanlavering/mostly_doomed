// Owner, 2026-12-23: the time of day of an adventure that goes on runs from its start by the time the game takes; a long rest begun early in the night lasts until dawn.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';
import { after, timeOf, timeNo, setTo, cleanClock, runClock } from '../src/table/clock.js';
import { TIMES } from '../src/map/scenetables.js';
import { game } from '../src/table/pd-game.js';

const at = (h, day = 3, moon = -14) => ({ t: (day * 24 + h) * 3600, moon }), hour = c => (c.t / 3600) % 24;
test('@quick the day goes round, and every time of day has its place on the scene table', () => {
  expect([5, 8, 12, 15, 19, 22, 2].map(h => timeOf(at(h)))).toEqual(['dawn', 'morning', 'noon', 'afternoon', 'evening', 'night', 'night']);
  for (const x of TIMES) { const c = setTo(null, x.id); expect(timeOf(c)).toBe(x.id); expect(TIMES[timeNo(c) - 1].id).toBe(x.id); for (const h of [1, 9, 20]) { const n = setTo(at(h), x.id); expect(timeOf(n), `${x.id} from ${h}`).toBe(x.id); expect(n.t).toBeGreaterThanOrEqual(at(h).t); expect(n.t - at(h).t).toBeLessThanOrEqual(86400); } }
  const moonless = setTo(null, 'moonless'); expect(timeOf({ ...moonless, t: moonless.t + 86400 })).toBe('moonless'); expect(timeOf({ ...moonless, t: moonless.t + 4 * 86400 })).toBe('night'); expect(timeOf({ ...moonless, t: moonless.t + 5 * 3600 })).toBe('moonless');   // after midnight it is the same night
});
test('@quick rests: an hour, eight hours, and until dawn when begun early in the night', () => {
  expect(hour(after(at(9), 'short'))).toBe(10); expect(hour(after(at(9), 'long'))).toBe(17); expect(hour(after(at(1), 'long'))).toBe(9);
  for (const h of [18, 19, 20.5, 22]) expect(hour(after(at(h), 'long')), `from ${h}`).toBe(6); expect(after(at(18), 'long').t - at(18).t).toBe(12 * 3600);
  expect(hour(after(at(23), 'long'))).toBe(7);   // late to bed: the full eight hours
});
test('@quick the clock at the table: started by the first scene, moved by rests, rounds and steps; a rest nobody takes costs nothing', () => {
  let g = game.init(), s = 0; const red = (k, d, a = 'dm') => (g = game.reduce(g, { k, d, a, s: ++s }, { host: 'dm' }));
  for (const cid of ['a', 'b']) red('g/seat', { bot: false, card: { cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30 } });
  expect(g.clock).toBe(null); red('g/rest', { kind: 'long' }); red('g/rest', { stop: true }); expect(g.clock).toBe(null);
  red('g/clock', { time: 'evening' }, 'p'); expect(g.clock).toBe(null); red('g/clock', { time: 'tea' }); expect(g.clock).toBe(null);
  red('g/clock', { time: 'evening' }); expect(hour(g.clock)).toBe(19);
  red('g/rest', { kind: 'short' }); expect(hour(g.clock)).toBe(20); red('g/rest', { kind: 'long' }); expect(hour(g.clock)).toBe(6); red('g/rest', { stop: true }); expect(hour(g.clock)).toBe(19);
  red('g/rest', { kind: 'long' }); red('g/restans', { id: g.rest.id, cid: 'a', ok: true }); red('g/rest', { stop: true }); expect(hour(g.clock)).toBe(6); expect(g.elog.join()).toContain('The long rest ends at dawn.');
  const runs = o => runClock({ clock: at(9), ...o[0] }, { clock: null, ...o[1] }, o[2]).clock.t - at(9).t, c = at(9), pos = { 'c:a': { x: 1, y: 1 }, 'c:b': { x: 2, y: 1 } };
  expect(runs([{ clock: c, enc: { phase: 'combat', round: 2 } }, { clock: c, enc: { phase: 'combat', round: 3 } }, { k: 'g/endturn' }])).toBe(6);
  expect(runs([{ clock: c, pos, enc: { phase: 'free' } }, { clock: c, pos: { ...pos, 'c:a': { x: 5, y: 1 } }, enc: { phase: 'free' } }, { k: 'g/qgo' }])).toBe(3);   // two walkers share a round
  expect(cleanClock({ t: 'x' })).toBe(null);
});
test('the next scene goes on in time: its Time row is not rolled, follows the rest, and can be set by hand', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  const begin = o => page.evaluate(async o => { const s = await import('/src/table/scenepane.js'), t = window.__pdTable; return s[o ? 'beginScene' : 'beginNext'](t, t.view().game, o || undefined); }, o), time = () => page.evaluate(async () => { const { timeOf } = await import('/src/table/clock.js'), g = window.__pdTable.view().game; return [timeOf(g.clock), g.map && g.map.mood.time]; });
  expect(await page.evaluate(() => window.__pdTable.view().game.clock)).toBe(null);
  await begin({ place: 8, layout: 1, time: 1, weather: 1, trouble: 8, prize: 1 }); await expect.poll(time).toEqual(['dawn', 'dawn']);
  await page.waitForTimeout(1500); expect(await begin()).toBe(true); await expect.poll(time).toEqual(['morning', 'morning']);   // dawn at six and an hour's rest
  // the card: the scene is over
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/clock', { time: 'evening' }); t.submit('g/leave', {}); }); await page.waitForFunction(() => !window.__pdTable.view().game.map && !document.querySelector('#tabledrawer [data-question]')); await page.waitForTimeout(500); if (!await page.locator('#tabledrawer [data-key="sceneroll"]').isVisible()) await page.locator('#tabledrawer [data-now]').getByRole('button', { name: /Roll the scene|Next adventure/ }).first().click();
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'), sel = card.locator('[data-scenerow="time"] select'); await expect(card).toBeVisible();
  const want = await card.locator('[data-restfirst]').count() ? '1' : '4'; for (let i = 0; i < 4; i++) { await card.locator('[data-rollall]').click(); await expect(card.locator('[data-rollall]')).toHaveText('Roll all again', { timeout: 15000 }); await expect(sel).toHaveValue(want); }
  await expect(card.locator('[data-clock]')).toContainText('runs on from the last scene'); await sel.selectOption('2'); await expect(sel).toHaveValue('2'); await expect(card.locator('[data-clock]')).toContainText('You set the time');
  await page.screenshot({ path: 'test-results/shots/clock-card-390x700.png' });
});
