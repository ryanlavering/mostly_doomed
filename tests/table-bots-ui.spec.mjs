// PD-342 E5: bot seats and auto monsters play a whole fight on the DM device; the DM only starts it. Browser.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';

test('two bot seats and an auto goblin play rounds of a fight on the DM device without anyone touching the board', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Add a bot seat' }).click(); await page.getByRole('button', { name: 'Add a bot seat' }).click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === 2);
  const cids = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).map(c => c.card.cid));
  await page.evaluate(([a, c]) => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + a, x: 1, y: 1 }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 3 }); }, cids);
  await page.getByRole('button', { name: 'Start encounter' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Goblin', x: 7, y: 2 }));
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  // the DM device plays every turn: three rounds pass (or the fight ends first) with nobody touching the board
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && (e.phase === 'free' || e.round >= 3); }, null, { timeout: 60000 });
  const note = await page.locator('#tabledrawer .mapstatus').innerText();
  expect(note.length).toBeGreaterThan(0);
});
