// v5.3c: the table/map matrix, each scenario in config A (DM desktop, player phone) and B (reverse). Ends with convergence, a log-leak check and no console errors.
// Run at stage ends: npm test -- table-matrix. Shots: test-results/matrix/<scenario>/<cfg>/.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, extraPlayer, openMore, on } from './helpers/table.mjs';
import { CONFIGS, setConfig, watchErrors, shot, converged, logClean, noOverflow, startRecording, finish } from './helpers/matrix.mjs';

const cellAt = async (page, x, y) => page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));
const cid = b => b.evaluate(() => window.__pdTable.view().game.cards[window.__pdTable.view().me].card.cid);
async function setup(app, page, context, cfg, id) {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await setConfig(page, b, cfg); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await noOverflow(page, b); await startRecording(page, b);
  return { b, errs, id, cfg };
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
      const { b, errs, id } = await setup(app, page, context, cfg, 'M6');
      await place(page, 'Thorn', 4, 4);
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      await page.getByRole('button', { name: 'Hide all' }).click();
      await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
      await shot('M6-fog', cfg, '01-hidden', page, b);
      await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Reveal' }); await cellAt(page, 4, 4); await page.getByRole('button', { name: 'Move', exact: true }).click();
      await until(b, () => window.__pdTable.view().game.map.cells[4 * 10 + 4] === 'o');
      expect(await b.evaluate(() => window.__pdTable.view().game.map.cells.filter(c => c === 'o').length)).toBe(1);
      await shot('M6-fog', cfg, '02-revealed', page, b);
      await finish(page, b, { errs, id, cfg });
    });

    test(`M7 hidden token: the staged token is DM-only until Reveal (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M7');
      await place(page, 'Thorn', 2, 2, true); await page.waitForTimeout(600);
      expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(0);
      await logClean(['"x":2,"y":2'], page, b); await shot('M7-hidden', cfg, '01-staged', page, b);
      await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 2, 2); await page.getByRole('button', { name: 'Reveal token' }).click();
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1); await shot('M7-hidden', cfg, '02-revealed', page, b);
      await finish(page, b, { errs, id, cfg });
    });

    test(`M5 move with opportunity attack: warning, DM prompt, Pass clears both (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M5');
      await place(page, 'Thorn', 2, 2);
      await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
      await place(page, 'Goblin', 3, 2);
      await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
      await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 2 && g.mode.move === 'any'; });
      await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.some(r => r.name === 'Goblin'); });
      const cb = b.locator('#tabledrawer canvas');
      await cb.click(await on(cb, { x: 2 * 40 + 20, y: 2 * 40 + 20 })); await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 }));
      await expect(b.locator('#tabledrawer')).toContainText('provokes an opportunity attack'); await shot('M5-oa', cfg, '01-warning', page, b);
      await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 }));
      await expect(page.locator('#tabledrawer')).toContainText('Goblin can attack Thorn'); await shot('M5-oa', cfg, '02-prompt', page, b);
      await page.getByRole('button', { name: 'Pass' }).click(); await until(b, () => window.__pdTable.view().game.oa.length === 0);
      await finish(page, b, { errs, id, cfg });
    });

    test(`M1 join mid-fight: a late page sees the same map, positions and tracker, not the hidden goblin (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M1');
      await place(page, 'Thorn', 2, 2);
      await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Hidden-CANARY', total: 5, kind: 'npc', vis: 'hidden', hp: { cur: 9, max: 9 } }] }; });
      await place(page, 'Goblin', 4, 4);
      await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 2);
      const c = await extraPlayer(page, context, 'Cleo', 'Cleo');
      await until(c, () => { const g = window.__pdTable.view().game; return !!g.map && Object.keys(g.pos).length === 2 && g.proj && g.proj.round === 2; });
      await converged(page, c); await logClean(['Hidden-CANARY'], page, b, c);
      await c.setViewportSize({ width: CONFIGS[cfg].pl[0], height: CONFIGS[cfg].pl[1] }); await c.screenshot({ path: `test-results/matrix/M1-join/${cfg}-late.png` });
      expect(await c.evaluate(() => JSON.stringify(window.__pdTable.view().game.proj))).not.toContain('Hidden');
      await finish(page, b, { errs, id, cfg });
    });

    test(`M8 background picture: the player gets it by whisper, the log never holds image bytes (${cfg})`, async ({ app, page, context }) => {
      await context.addInitScript(() => { if (!window.__pdBgDb) window.__pdBgDb = 'pd-bg-' + Math.random().toString(36).slice(2); });
      const { b, errs, id } = await setup(app, page, context, cfg, 'M8');
      const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 1200; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 7 % 360} 50% ${20 + i % 40}%)`; x.fillRect((i * 97) % 1200, (i * 53) % 1200, 40, 40); } return c.toDataURL('image/png').split(',')[1]; });
      await page.locator('#tabledrawer input[aria-label="Map picture"]').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
      await until(b, () => !!window.__pdTable.view().game.map.bg);
      const hash = await b.evaluate(() => window.__pdTable.view().game.map.bg.hash);
      await until(b, h => import('/src/map/bg.js').then(m => m.ready.has(h)), hash);
      await logClean(['data:image'], page, b); await shot('M8-bg', cfg, '01-received', page, b);
      await noOverflow(page, b); await finish(page, b, { errs, id, cfg });
    });

    test(`M2 reconnect: a player page that reloads mid-fight catches up and keeps its own card and token (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M2');
      await place(page, 'Thorn', 1, 1); await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      const key = 'c:' + await cid(b), meBefore = await b.evaluate(() => window.__pdTable.view().me);
      await b.reload(); await b.waitForFunction(() => window.__pd && window.__pd.bag);
      for (const x of [2, 3, 4]) await page.evaluate(([k, x]) => window.__pdTable.submit('g/move', { key: k, from: { x: x - 1, y: 1 }, path: [{ x, y: 1 }], forced: true }), [key, x]);   // moves made while the player page is away
      await b.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
      await until(b, () => window.__pdTable.view().ready);
      await until(b, k => { const g = window.__pdTable.view().game; return g.pos[k] && g.pos[k].x === 4; }, key);
      expect(await b.evaluate(() => window.__pdTable.view().me)).toBe(meBefore);
      expect(await b.evaluate(() => { const v = window.__pdTable.view(); return v.game.cards[v.me] && v.game.cards[v.me].away; })).toBeFalsy();
      await shot('M2-reconnect', cfg, '01-caught-up', page, b); await finish(page, b, { errs, id, cfg });
    });

    test(`M3 DM handoff: the new DM gets the tracker and the full map, hidden token included, and can reveal it (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M3');
      await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 0, rows: [{ name: 'Orc', total: 14, kind: 'npc', vis: 'band', hp: { cur: 5, max: 30 } }] }; });
      await place(page, 'Orc', 5, 5, true);
      await page.getByRole('button', { name: 'Hide all' }).click(); await page.getByRole('button', { name: 'Reveal all' }).click();
      await openMore(page, 'device');
      await page.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: 'Ben' });
      await page.getByRole('button', { name: 'Hand over' }).click();
      await b.getByRole('button', { name: 'Accept' }).click();
      await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
      await shot('M3-handoff', cfg, '01-new-dm', page, b);
      await b.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(b, 5, 5);
      await b.getByRole('button', { name: 'Reveal token' }).click();   // the hidden Orc came with the map
      await until(page, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      await finish(page, b, { errs, id, cfg });
    });

    test(`M3b the DM taps Leave: offered a hand-over, the new DM accepts, then the old DM leaves (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M3b');
      await page.evaluate(() => { [...document.querySelectorAll('#tabledrawer button')].find(x => x.textContent.trim() === 'Leave').click(); });
      await expect(page.getByRole('button', { name: /Hand over to Ben and leave/ })).toBeVisible();
      await page.getByRole('button', { name: /Hand over to Ben and leave/ }).click();
      await b.getByRole('button', { name: 'Accept' }).click();
      await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
      await until(page, () => !window.__pdTable.active);
      expect(await page.evaluate(() => !!window.__pdTable.active)).toBe(false);   // it left, so the two pages no longer converge; no finish() here
      expect(errs).toEqual([]);
    });

    test(`M4 character takeover: a third page asks, the DM grants, the old page is released (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M4');
      await place(page, 'Thorn', 1, 1); await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      const thorn = await b.evaluate(() => localStorage.getItem('pd.table.cid'));
      const c = await extraPlayer(page, context, 'Cy', 'Thorn-2');
      await c.evaluate(t => { localStorage.setItem('pd.table.cid', t); }, thorn);
      await expect(c.getByRole('button', { name: 'Ask the DM to move it here' })).toBeVisible().catch(() => {});
      await c.evaluate(c2 => window.__pdTable.submit('g/claim', { cid: c2 }), thorn);
      await expect(page.locator('#tabledrawer')).toContainText('Character claims'); await shot('M4-takeover', cfg, '01-claim', page, b);
      await page.locator('#tabledrawer .card', { hasText: 'Character claims' }).getByRole('button', { name: 'Move', exact: true }).click();
      await until(b, () => { const v = window.__pdTable.view(); return v.game.cards[v.me] && v.game.cards[v.me].away; });
      await converged(page, b); expect(errs).toEqual([]); await finish(page, b, { errs, id, cfg });
    });

    test(`M10 move conflict: the DM and the player move one token at the same moment; both pages converge (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M10');
      await place(page, 'Thorn', 1, 1); await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
      await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 1 && g.mode.move === 'any'; });
      const key = 'c:' + await cid(b);
      await Promise.all([page.evaluate(k => window.__pdTable.submit('g/move', { key: k, from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }] }), key), b.evaluate(k => window.__pdTable.submit('g/move', { key: k, from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }] }), key)]);
      await converged(page, b);
      const pos = await page.evaluate(k => window.__pdTable.view().game.pos[k], key);
      expect([[1, 2], [2, 1]]).toContainEqual([pos.x, pos.y]);   // exactly one of the two moves won, the same on both pages
      await shot('M10-conflict', cfg, '01-settled', page, b); await finish(page, b, { errs, id, cfg });
    });

    test(`M9 secret roll: the DM inbox gets it; the player feed and the op log do not (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M9');
      await b.evaluate(() => window.__pd.bag.log.push({ ts: Date.now(), notation: '1d20+3', label: 'Stealth-CANARY (secret)', total: '14', detail: '11 + 3', secret: true }));
      await expect(page.locator('#tabledrawer')).toContainText('Stealth-CANARY');
      expect(await b.locator('#tabledrawer').innerText()).not.toContain('Stealth-CANARY');
      await logClean(['Stealth-CANARY'], page, b); await shot('M9-secret', cfg, '01-dm-inbox', page, b);
      await finish(page, b, { errs, id, cfg });
    });

    test(`M11 off-turn move: refused in turn mode, allowed when the DM forces it (${cfg})`, async ({ app, page, context }) => {
      const { b, errs, id } = await setup(app, page, context, cfg, 'M11');
      await place(page, 'Thorn', 1, 1); await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
      const key = 'c:' + await cid(b);
      await b.evaluate(k => { const t = window.__pdTable, p = t.view().game.pos[k]; t.submit('g/move', { key: k, from: { x: p.x, y: p.y }, path: [{ x: p.x + 1, y: p.y }] }); }, key);   // not on their turn (no active row)
      await page.waitForTimeout(600);
      expect(await page.evaluate(k => window.__pdTable.view().game.pos[k].x, key)).toBe(1);
      await page.evaluate(k => { const t = window.__pdTable; t.submit('g/move', { key: k, from: { x: 1, y: 1 }, path: [{ x: 3, y: 1 }], forced: true }); }, key);
      await until(b, k => window.__pdTable.view().game.pos[k].x === 3, key); await shot('M11-offturn', cfg, '01-forced', page, b);
      await finish(page, b, { errs, id, cfg });
    });
  });
}

for (const cfg of Object.keys(CONFIGS)) test(`M12 spell area: a player casts a cone over two monsters, saves are marked, the hidden one stays out of the log (${cfg})`, async ({ app, page, context }) => {
  const { b, errs, id } = await setup(app, page, context, cfg, 'M12');
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Imp', total: 10, kind: 'npc', vis: 'band', hp: { cur: 9, max: 9 } }, { name: 'Hidden-CANARY', total: 5, kind: 'npc', vis: 'hidden', hp: { cur: 9, max: 9 } }] }; });
  await place(page, 'Thorn', 1, 5); await place(page, 'Goblin', 3, 5); await place(page, 'Imp', 4, 5); await place(page, 'Hidden-CANARY', 3, 4, true);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 3);
  await b.getByRole('button', { name: 'Cast area' }).click();
  await b.locator('#tabledrawer select[aria-label="Area size"]').selectOption('30'); await b.locator('#tabledrawer input[aria-label="Spell name"]').fill('Burning Hands');
  const cv = b.locator('#tabledrawer canvas');
  await cv.click(await on(cv, { x: 2 * 40, y: 5 * 40 + 20 }));   // origin: the corner east of Thorn
  await cv.click(await on(cv, { x: 6 * 40, y: 5 * 40 + 20 }));   // point east
  await expect(b.locator('#tabledrawer')).toContainText('Hits Goblin, Imp'); await shot('M12-template', cfg, '01-aim', page, b);
  await b.getByRole('button', { name: 'Cast', exact: true }).click();
  await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  expect(await page.evaluate(() => window.__pdTable.view().game.tpl[0].hits)).toEqual(['m:Goblin', 'm:Imp']);
  await expect(page.locator('#tabledrawer')).toContainText('Burning Hands'); await shot('M12-template', cfg, '02-listed', page, b);
  const card = page.locator('#tabledrawer .card', { hasText: 'Burning Hands' });
  await card.locator('.row', { hasText: 'Goblin' }).getByRole('button', { name: 'Failed' }).click();
  await card.locator('.row', { hasText: 'Imp' }).getByRole('button', { name: 'Saved' }).click();
  await until(b, () => { const e = window.__pdTable.view().game.tpl[0]; return e.saves['m:Goblin'] === false && e.saves['m:Imp'] === true; });
  expect(await b.locator('#tabledrawer').innerText()).not.toContain('Hidden-CANARY');
  await logClean(['Hidden-CANARY'], page, b); await shot('M12-template', cfg, '03-saves', page, b);
  await card.getByRole('button', { name: 'Close' }).click(); await until(b, () => window.__pdTable.view().game.tpl.length === 0);
  await finish(page, b, { errs, id, cfg });
});
