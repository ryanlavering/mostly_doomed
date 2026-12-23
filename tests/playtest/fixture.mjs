import { createMap as buildMap } from '../helpers/table.mjs';
// Shared setup for playtest repro scripts. No Pretty Dice imports beyond the page globals (window.__pd, window.__pdTable), so the shape can move to a game_table testkit later.
export const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 });

/** DM page: open the app on the loopback net, open the Party drawer, start a table. */
export async function startTable(app, page, { name = 'Dana', phone = false } = {}) {
  if (phone) await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer').waitFor({ state: 'visible' });
  await page.evaluate(n => window.__pdTable.start(n), name);
  await until(page, () => window.__pdTable.view().ready);
}

/** The DM builds a blank map in the UI and waits for the published map. */
export async function createMap(page) {
  await buildMap(page);
  await until(page, () => window.__pdTable.view().game.map);
}

/** True when the first element matching sel inside the drawer starts on screen (not under the bottom edge). */
export const inView = (page, sel) => page.evaluate(s => { const e = document.querySelector('#tabledrawer ' + s); if (!e) return false; const r = e.getBoundingClientRect(); return r.bottom > 20 && r.top < innerHeight - 60; }, sel);
