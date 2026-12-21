// Run 7 friction 004: Undo on a sheet roll put a natural 20 nobody rolled into the log and on the table; one throw was published twice; the table never heard of the Undo.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';

const rollPerception = app => app.run(pd => {
  const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { class: 'Wizard', level: 3, hp: { max: 14, cur: 14 } });
  pd.pause(); pd.sheetRoll(id, 'skill:perception', 'mat');
  let n = 0; do { pd.simRoll({ rerolls: 6 }); n++; } while (pd.leans.some(Boolean) && n < 10);
  for (let k = 0; k < 40; k++) pd.renderOnce(1 / 60);
  return { id, log: pd.bag.log.filter(e => e.total !== undefined).length };
});

test('Undo after a sheet roll logs nothing new, whatever face the fresh die shows', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const warns = []; page.on('console', m => { if (m.text().includes('PD-155')) warns.push(m.text()); });
  const r0 = await rollPerception(app); expect(r0.log).toBeGreaterThan(0);
  await expect(page.locator('#undotoastbtn')).toBeVisible();
  // the last throw's face must differ from the fresh die's, as in the run (1, then 20)
  await page.evaluate(() => { const pd = window.__pd; pd.recFaces[0] = -1; });
  await page.locator('#undotoastbtn').click();
  const after = await app.run(pd => { const n = pd.bag.log.length; for (let k = 0; k < 80; k++) pd.renderOnce(1 / 60); return { before: n, after: pd.bag.log.length, last: pd.bag.log.at(-1) }; });
  expect(after.after).toBe(after.before);
  expect(warns).toEqual([]);
});

test('reading the same throw twice logs it once', async ({ app }) => {
  await app.open({ seed: 5 });
  await rollPerception(app);
  const r = await app.run(pd => { const n = pd.bag.log.length, ev = pd.bag.log.at(-1).ts; pd.finishRoll(); pd.finishRoll(); return { n, m: pd.bag.log.length, same: pd.bag.log.at(-1).ts === ev }; });
  expect(r).toEqual({ n: r.n, m: r.n, same: true });
});

test('g/unroll marks only the roller\'s own roll, and keeps it in the list', () => {
  const ctx = { host: 'dm', isActive: () => true }, op = (k, d, a, s) => ({ k, d, a, s });
  let g = { ...game.init(), dm: 'dm' };
  g = game.reduce(g, op('g/roll', { roll: { label: 'Vex · Perception', notation: '1d20+2', faces: [], total: '3', at: 111 } }, 'p1', 1), ctx);
  expect(g.feed[0]).toMatchObject({ label: 'Vex · Perception', at: 111 });
  expect(game.reduce(g, op('g/unroll', { at: 111 }, 'p2', 2), ctx)).toBe(g);
  expect(game.reduce(g, op('g/unroll', { at: 0 }, 'p1', 3), ctx)).toBe(g);
  g = game.reduce(g, op('g/unroll', { at: 111 }, 'p1', 4), ctx);
  expect(g.feed).toHaveLength(1); expect(g.feed[0].undone).toBe(true);
});
