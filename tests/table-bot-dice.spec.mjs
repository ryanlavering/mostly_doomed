// PD-436: playing alone, a bot's attack is thrown as real dice on the mat and the landed result is what counts.
import { test, expect } from './helpers/app.mjs';
import { until, randomIntoParty } from './helpers/table.mjs';
import { encode, makeMap } from '../src/map/grid.js';

test('a bot throws its attack on the mat and the turn waits for the dice', async ({ app, page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready);   // nobody else joins
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '1'); localStorage.setItem('pd.table.botdice', '1'); });
  await randomIntoParty(page);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.bot));
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(([c, enc]) => { const t = window.__pdTable; t.submit('g/map', { enc }); t.submit('g/place', { key: 'c:' + c, x: 5, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 6, y: 1 }); t.submit('g/enc', {}); }, [cid, encode(makeMap(20, 12))]);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  const goblin = page.getByRole('button', { name: /Play Goblin/ });
  const thrown = c => window.__pd.bag.log.find(e => e.character === c && !e.quick && /d20/.test(e.notation) && e.total !== '');
  for (let i = 0; i < 8 && !await page.evaluate(thrown, cid); i++) { if (await goblin.isVisible()) await goblin.click().catch(() => {}); await page.waitForTimeout(1500); }
  const e = await page.waitForFunction(thrown, cid, { timeout: 20000 }).then(h => h.jsonValue());
  // the table's account of the attack uses the number that landed
  await until(page, n => JSON.stringify(window.__pdTable.view().game.enc?.log || window.__pdTable.view().game).includes(`: ${n} misses`) || JSON.stringify(window.__pdTable.view().game).includes(' hits Goblin'), +e.total);
});
