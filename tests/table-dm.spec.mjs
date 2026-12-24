// v5.1d: DM-only secret rolls by whisper, two-phase DM handoff, Rebuild from table, DM-confirmed character takeover. Loopback net; screenshots for owner review.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore, openSheet, ownStorage } from './helpers/table.mjs';

test('a player secret roll reaches the DM by whisper and never enters the shared log', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await b.waitForTimeout(700);
  await b.evaluate(() => window.__pd.bag.log.push({ ts: Date.now(), notation: '1d20+3', label: 'Stealth (secret)', total: '14', detail: '11 + 3', secret: true }));
  await expect(page.locator('#tabledrawer')).toContainText(/rolled in secret: 14 \(Stealth/); await expect(b.locator('#tabledrawer')).toContainText('Your secret roll went to the DM only.');   // P21-1 c: both are told
  await expect(page.locator('#tabledrawer')).toContainText('Secret rolls');
  await expect(page.locator('#tabledrawer')).toContainText('Stealth (secret)');
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('Stealth');
  expect(await b.locator('#tabledrawer').innerText()).not.toContain('Secret rolls');
  await page.screenshot({ path: 'test-results/shots/table-secret.png' });
});

test('DM handoff is two-phase: the tracker moves, then the role', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 3, turn: 0, rows: [{ name: 'Orc', total: 14, kind: 'npc', vis: 'band', hp: { cur: 5, max: 30 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.round === 3);
  await openMore(page, 'device');
  await page.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: 'Ben' });
  await page.getByRole('button', { name: 'Hand over' }).click();
  await expect(b.locator('#tabledrawer')).toContainText('wants to hand you the DM role');
  expect(await page.evaluate(() => window.__pdTable.view().game.dm)).not.toBe(await b.evaluate(() => window.__pdTable.view().me));   // not moved before the ack
  await b.getByRole('button', { name: 'Accept' }).click();
  await until(page, () => window.__pdTable.view().game.dm !== window.__pdTable.view().me);
  expect(await b.evaluate(() => window.__pd.bag.init.rows[0].name)).toBe('Orc');   // the tracker arrived
  await expect(b.locator('#tabledrawer [data-top]')).toContainText('DM');   // the role chip in the top line says who is the DM
  await expect(page.locator('#tabledrawer [data-top]').getByRole('button', { name: 'Raise your hand' })).toBeVisible();   // a player's top line
  await b.screenshot({ path: 'test-results/shots/table-handoff.png' });
});

test('Rebuild from table seeds a tracker from the projection, approximate for monsters', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 1, rows: [{ name: 'Orc', total: 14, kind: 'npc', vis: 'band', hp: { cur: 5, max: 30 } }, { name: 'Dana', total: 9, kind: 'pc', hp: { cur: 8, max: 20 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.round === 2);
  const to = await b.evaluate(() => window.__pdTable.view().me);
  await page.evaluate(t => window.__pdTable.submit('g/dm', { to: t }), to);   // the DM role moves to a device with no tracker (the old one is gone)
  await b.evaluate(() => { window.__pd.bag.init = { rows: [], turn: 0, round: 1 }; });
  await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
  await b.waitForTimeout(1200);
  expect(await b.evaluate(() => window.__pdTable.view().game.proj.rows.length)).toBe(2);   // the empty tracker did not wipe the table's projection
  await openMore(b, 'tracker');
  await b.getByRole('button', { name: 'Rebuild from table' }).click();
  const init = await b.evaluate(() => window.__pd.bag.init);
  expect(init.round).toBe(2); expect(init.turn).toBe(1);
  expect(init.rows.find(r => r.name === 'Orc').conds).toContain('≈critical');
  expect(init.rows.find(r => r.name === 'Orc').hp).toBeUndefined();
  expect(init.rows.find(r => r.name === 'Dana').hp).toEqual({ cur: 8, max: 20 });
});

test('DM-confirmed takeover of a character held by another online device', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const c = await context.newPage(); await ownStorage(c, 'dev2'); await c.goto(page.url()); await c.waitForFunction(() => window.__pd && window.__pd.bag);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  await expect(c.locator('#tabledrawer')).toBeVisible();   // the page opens the table itself; a toggle here closed it again on a fast start (GitHub, 2026-12-24)
  await c.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(c, () => window.__pdTable.view().ready);
  await c.evaluate(() => window.__pdTable.submit('join', { name: 'Cy' }));
  await c.locator('#tabledrawer [data-start="Continue"]').click();   // a second tab of a device that has been at a table starts at the start screen
  await expect(c.getByRole('button', { name: 'Ask the DM to move it here' })).toBeVisible();
  await c.getByRole('button', { name: 'Ask the DM to move it here' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('Character claims');
  await page.screenshot({ path: 'test-results/shots/table-claim.png' });
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await until(c, () => { const v = window.__pdTable.view(); return v.game.cards[v.me] && !v.game.cards[v.me].away; });
  const g = await page.evaluate(() => window.__pdTable.view().game);
  expect(Object.values(g.cards).filter(x => !x.away).length).toBe(1);
});

test('a player token picture is resized under the cap and reaches the DM; Remove restores the disc', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(b, () => { const v = window.__pdTable.view(); return v.game.cards[v.me]; });
  const png = await b.evaluate(async () => {   // a big noisy picture, so the quality loop is exercised
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d');
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${(i * 37) % 360} 70% ${20 + (i % 60)}%)`; x.fillRect((i * 53) % 600, (i * 91) % 400, 30, 30); }
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  await openSheet(b, 'party'); await b.getByRole('button', { name: 'Token picture' }).click();
  await b.setInputFiles('input[type=file][aria-label="Token picture"]', { name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.token && c.token.img));
  const len = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.token && c.token.img).token.img.length);
  expect(len).toBeLessThanOrEqual(12000); expect(len).toBeGreaterThan(500);
  await openSheet(page, 'party'); await expect(page.locator('#tabledrawer img.tok')).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/table-token-picture.png' });
  await openSheet(b, 'party'); await b.getByRole('button', { name: 'Remove picture' }).click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).every(c => !(c.token && c.token.img)));
});
