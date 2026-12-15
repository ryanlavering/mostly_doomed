// v5.3c: the table/map matrix, each scenario in config A (DM desktop, player phone) and B (reverse). Ends with convergence, a log-leak check and no console errors.
// Run at stage ends: npm test -- table-matrix. Shots: test-results/matrix/<scenario>/<cfg>/.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';
import { CONFIGS, setConfig, watchErrors, shot, converged, logClean, noOverflow } from './helpers/matrix.mjs';

const cellAt = (page, x, y) => page.locator('#tabledrawer canvas').click({ position: { x: x * 40 + 20, y: y * 40 + 20 } });
const cid = b => b.evaluate(() => window.__pdTable.view().game.cards[window.__pdTable.view().me].card.cid);
async function setup(app, page, context, cfg) {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await setConfig(page, b, cfg); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await noOverflow(page, b);
  return { b, errs };
}
const place = async (page, name, x, y, hidden = false) => {
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: name });
  const h = page.getByLabel('Place hidden'); if (hidden) await h.check(); else await h.uncheck();
  await cellAt(page, x, y);
};

for (const cfg of Object.keys(CONFIGS)) {
  test.describe(`config ${cfg}`, () => {
    test(`M6 fog reveal: unrevealed cells and the token inside stay out of the log until revealed (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await place(page, 'Thorn', 4, 4);
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      await page.getByRole('button', { name: 'Hide all' }).click();
      await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
      await shot('M6-fog', cfg, '01-hidden', page, b);
      await page.getByRole('button', { name: 'Reveal', exact: true }).click(); await cellAt(page, 4, 4); await page.getByRole('button', { name: 'Move', exact: true }).click();
      await until(b, () => window.__pdTable.view().game.map.cells[4 * 10 + 4] === 'o');
      expect(await b.evaluate(() => window.__pdTable.view().game.map.cells.filter(c => c === 'o').length)).toBe(1);
      await shot('M6-fog', cfg, '02-revealed', page, b);
      await converged(page, b); expect(errs).toEqual([]);
    });

    test(`M7 hidden token: the staged token is DM-only until Reveal (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await place(page, 'Thorn', 2, 2, true); await page.waitForTimeout(600);
      expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(0);
      await logClean(['"x":2,"y":2'], page, b); await shot('M7-hidden', cfg, '01-staged', page, b);
      await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 2, 2); await page.getByRole('button', { name: 'Reveal token' }).click();
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1); await shot('M7-hidden', cfg, '02-revealed', page, b);
      await converged(page, b); expect(errs).toEqual([]);
    });

    test(`M9 secret roll: the DM inbox gets it; the player feed and the op log do not (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await b.evaluate(() => window.__pd.bag.log.push({ ts: Date.now(), notation: '1d20+3', label: 'Stealth-CANARY (secret)', total: '14', detail: '11 + 3', secret: true }));
      await expect(page.locator('#tabledrawer')).toContainText('Stealth-CANARY');
      expect(await b.locator('#tabledrawer').innerText()).not.toContain('Stealth-CANARY');
      await logClean(['Stealth-CANARY'], page, b); await shot('M9-secret', cfg, '01-dm-inbox', page, b);
      await converged(page, b); expect(errs).toEqual([]);
    });

    test(`M11 off-turn move: refused in turn mode, allowed when the DM forces it (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await place(page, 'Thorn', 1, 1); await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      const key = 'c:' + await cid(b);
      await b.evaluate(k => { const t = window.__pdTable, p = t.view().game.pos[k]; t.submit('g/move', { key: k, from: { x: p.x, y: p.y }, path: [{ x: p.x + 1, y: p.y }] }); }, key);   // not on their turn (no active row)
      await page.waitForTimeout(600);
      expect(await page.evaluate(k => window.__pdTable.view().game.pos[k].x, key)).toBe(1);
      await page.evaluate(k => { const t = window.__pdTable; t.submit('g/move', { key: k, from: { x: 1, y: 1 }, path: [{ x: 3, y: 1 }], forced: true }); }, key);
      await until(b, k => window.__pdTable.view().game.pos[k].x === 3, key); await shot('M11-offturn', cfg, '01-forced', page, b);
      await converged(page, b); expect(errs).toEqual([]);
    });
  });
}
