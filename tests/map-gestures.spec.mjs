// PD-348.17: a map opens whole; two fingers zoom and pan and never edit.
import { test, expect } from './helpers/app.mjs';

const open = async (app, page, size) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.locator('#tabledrawer select[aria-label="New map size"]').selectOption(size); await page.getByRole('button', { name: 'Create map' }).click(); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
};
const dims = page => page.evaluate(() => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), sc = cv.parentElement; return { cell: cv.width / +cv.dataset.w, cw: cv.width, ch: cv.height, sw: sc.clientWidth, sh: sc.clientHeight, l: sc.scrollLeft, t: sc.scrollTop }; });
const walls = page => page.evaluate(() => window.__pdTable.view().game.map.cells.filter(c => c === 's').length);
/** Real touches through the browser, so the browser's own scrolling takes part. */
const touch = async (page, context) => { const cdp = await context.newCDPSession(page); return (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); };

test('a 30x30 map opens whole on a phone; a pinch zooms in and edits nothing, with a paint tool or without; the zoom stays', async ({ app, page, context }) => {
  await open(app, page, '30');
  await expect.poll(async () => { const d = await dims(page); return d.cw <= d.sw && d.ch <= d.sh + 1; }).toBe(true);
  const t = await touch(page, context), cv = page.locator('#tabledrawer canvas[data-map]'); let last = (await dims(page)).cell;
  for (const tool of ['', 's']) {
    if (tool) await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption(tool);
    await cv.scrollIntoViewIfNeeded(); const b = await cv.evaluate(c => { const r = c.parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await t('touchStart', [b.x - 20, b.y]); await t('touchStart', [b.x - 20, b.y], [b.x + 20, b.y]);
    for (let i = 1; i <= 5; i++) await t('touchMove', [b.x - 20 - i * 4, b.y], [b.x + 20 + i * 4, b.y]);
    await t('touchEnd', [b.x - 40, b.y]); await t('touchEnd');
    await expect.poll(async () => (await dims(page)).cell).toBeGreaterThan(last * 1.5); last = (await dims(page)).cell;
    expect(await walls(page)).toBe(0); expect(await page.evaluate(() => window.visualViewport.scale)).toBe(1);
  }
  const d = await dims(page); expect(d.l).toBeGreaterThan(0);   // zoomed about the fingers, not the corner
  await page.evaluate(() => window.__pdTable.emit('state')); expect((await dims(page)).cell).toBe(last);
});
