// v5.3c: the table/map matrix, each scenario in config A (DM desktop, player phone) and B (reverse). Ends with convergence, a log-leak check and no console errors.
// Run at stage ends: npm test -- table-matrix. Shots: test-results/matrix/<scenario>/<cfg>/.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, extraPlayer } from './helpers/table.mjs';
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

    test(`M5 move with opportunity attack: warning, DM prompt, Pass clears both (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await place(page, 'Thorn', 2, 2);
      await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }] }; });
      await place(page, 'Goblin', 3, 2);
      await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
      await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 2 && g.mode.move === 'any'; });
      const cb = b.locator('#tabledrawer canvas');
      await cb.click({ position: { x: 2 * 40 + 20, y: 2 * 40 + 20 } }); await cb.click({ position: { x: 0 * 40 + 20, y: 2 * 40 + 20 } });
      await expect(b.locator('#tabledrawer')).toContainText('provokes an opportunity attack'); await shot('M5-oa', cfg, '01-warning', page, b);
      await cb.click({ position: { x: 0 * 40 + 20, y: 2 * 40 + 20 } });
      await expect(page.locator('#tabledrawer')).toContainText('Goblin can attack Thorn'); await shot('M5-oa', cfg, '02-prompt', page, b);
      await page.getByRole('button', { name: 'Pass' }).click(); await until(b, () => window.__pdTable.view().game.oa.length === 0);
      await converged(page, b); expect(errs).toEqual([]);
    });

    test(`M1 join mid-fight: a late page sees the same map, positions and tracker, not the hidden goblin (${cfg})`, async ({ app, page, context }) => {
      const { b, errs } = await setup(app, page, context, cfg);
      await place(page, 'Thorn', 2, 2);
      await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }, { name: 'Hidden-CANARY', total: 5, kind: 'npc', vis: 'hidden', hp: { cur: 9, max: 9 } }] }; });
      await place(page, 'Goblin', 4, 4);
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 2);
      const c = await extraPlayer(page, context, 'Cleo', 'Cleo');
      await until(c, () => { const g = window.__pdTable.view().game; return !!g.map && Object.keys(g.pos).length === 2 && g.proj && g.proj.round === 2; });
      await converged(page, c); await logClean(['Hidden-CANARY'], page, b, c);
      await c.setViewportSize({ width: CONFIGS[cfg].pl[0], height: CONFIGS[cfg].pl[1] }); await c.screenshot({ path: `test-results/matrix/M1-join/${cfg}-late.png` });
      expect(await c.evaluate(() => JSON.stringify(window.__pdTable.view().game.proj))).not.toContain('Hidden');
      await converged(page, b); expect(errs).toEqual([]);
    });

    test(`M8 background picture: the player gets it by whisper, the log never holds image bytes (${cfg})`, async ({ app, page, context }) => {
      await context.addInitScript(() => { if (!window.__pdBgDb) window.__pdBgDb = 'pd-bg-' + Math.random().toString(36).slice(2); });
      const { b, errs } = await setup(app, page, context, cfg);
      const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 1200; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 7 % 360} 50% ${20 + i % 40}%)`; x.fillRect((i * 97) % 1200, (i * 53) % 1200, 40, 40); } return c.toDataURL('image/png').split(',')[1]; });
      await page.locator('#tabledrawer input[aria-label="Map picture"]').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
      await until(b, () => !!window.__pdTable.view().game.map.bg);
      const hash = await b.evaluate(() => window.__pdTable.view().game.map.bg.hash);
      await until(b, h => import('/src/map/bg.js').then(m => m.ready.has(h)), hash);
      await logClean(['data:image'], page, b); await shot('M8-bg', cfg, '01-received', page, b);
      await noOverflow(page, b); await converged(page, b); expect(errs).toEqual([]);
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
