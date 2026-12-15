// v5.1d: DM-only secret rolls by whisper, two-phase DM handoff, Rebuild from table, DM-confirmed character takeover. Loopback net; screenshots for owner review.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';

test('a player secret roll reaches the DM by whisper and never enters the shared log', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await b.waitForTimeout(700);
  await b.evaluate(() => window.__pd.bag.log.push({ ts: Date.now(), notation: '1d20+3', label: 'Stealth (secret)', total: '14', detail: '11 + 3', secret: true }));
  await expect(page.locator('#tabledrawer')).toContainText('Secret rolls');
  await expect(page.locator('#tabledrawer')).toContainText('Stealth (secret)');
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('Stealth');
  expect(await b.locator('#tabledrawer').innerText()).not.toContain('Secret rolls');
  await page.screenshot({ path: 'test-results/shots/table-secret.png' });
});

test('DM handoff is two-phase: the tracker moves, then the role', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 3, turn: 0, rows: [{ name: 'Orc', total: 14, kind: 'npc', hp: { cur: 5, max: 30 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.round === 3);
  await page.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: 'Ben' });
  await page.getByRole('button', { name: 'Hand over' }).click();
  await expect(b.locator('#tabledrawer')).toContainText('wants to hand you the DM role');
  expect(await page.evaluate(() => window.__pdTable.view().game.dm)).not.toBe(await b.evaluate(() => window.__pdTable.view().me));   // not moved before the ack
  await b.getByRole('button', { name: 'Accept' }).click();
  await until(page, () => window.__pdTable.view().game.dm !== window.__pdTable.view().me);
  expect(await b.evaluate(() => window.__pd.bag.init.rows[0].name)).toBe('Orc');   // the tracker arrived
  await expect(b.locator('#tabledrawer')).toContainText('You are the DM');
  await expect(page.locator('#tabledrawer')).toContainText('You are a player');
  await b.screenshot({ path: 'test-results/shots/table-handoff.png' });
});

test('Rebuild from table seeds a tracker from the projection, approximate for monsters', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 1, rows: [{ name: 'Orc', total: 14, kind: 'npc', hp: { cur: 5, max: 30 } }, { name: 'Dana', total: 9, kind: 'pc', hp: { cur: 8, max: 20 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.round === 2);
  const to = await b.evaluate(() => window.__pdTable.view().me);
  await page.evaluate(t => window.__pdTable.submit('g/dm', { to: t }), to);   // the DM role moves to a device with no tracker (the old one is gone)
  await b.evaluate(() => { window.__pd.bag.init = { rows: [], turn: 0, round: 1 }; });
  await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
  await b.waitForTimeout(1200);
  expect(await b.evaluate(() => window.__pdTable.view().game.proj.rows.length)).toBe(2);   // the empty tracker did not wipe the table's projection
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
  const c = await context.newPage(); await c.goto(page.url()); await c.waitForFunction(() => window.__pd && window.__pd.bag);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  await c.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
  await c.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(c, () => window.__pdTable.view().ready);
  await c.evaluate(() => window.__pdTable.submit('join', { name: 'Cy' }));
  await expect(c.getByRole('button', { name: 'Ask the DM to move it here' })).toBeVisible();
  await c.getByRole('button', { name: 'Ask the DM to move it here' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('Character claims');
  await page.screenshot({ path: 'test-results/shots/table-claim.png' });
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await until(c, () => { const v = window.__pdTable.view(); return v.game.cards[v.me] && !v.game.cards[v.me].away; });
  const g = await page.evaluate(() => window.__pdTable.view().game);
  expect(Object.values(g.cards).filter(x => !x.away).length).toBe(1);
});
