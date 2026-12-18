// Run 13 P2: on a phone the board and the spell form must be on screen after Create map / Cast area.
import { test, expect } from '../helpers/app.mjs';
import { startTable, createMap, inView } from './fixture.mjs';

test('run 13 P2: Create map and Cast area bring the board and the spell form into view (390x844)', async ({ app, page }) => {
  await startTable(app, page, { phone: true });
  await createMap(page);
  await expect.poll(() => inView(page, '.mapscroll'), { timeout: 5000 }).toBe(true);
  await page.getByRole('button', { name: 'Cast area' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Cast area' }).click();
  await expect.poll(() => inView(page, '[data-spellform]'), { timeout: 5000 }).toBe(true);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => inView(page, '.mapscroll'), { timeout: 5000 }).toBe(true);
});

test('run 14 P2: a note for the player (opportunity attack total) lands with the strip on screen, not above it (390x844)', async ({ app, page }) => {
  await startTable(app, page, { phone: true });
  await createMap(page);
  await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); d.scrollTop = d.scrollHeight; });
  await page.evaluate(() => import('/src/map/mappane.js').then(m => m.mapNote('Thorn attacks Goblin: 17.')));
  await page.evaluate(() => window.__pdTable.submit('g/mode', { move: 'any' }));   // any re-render shows the note
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('attacks Goblin: 17');
  await expect.poll(() => page.evaluate(() => { const r = document.querySelector('#tabledrawer .mapstatus').getBoundingClientRect(); return r.bottom > 20 && r.top < innerHeight - 60; }), { timeout: 5000 }).toBe(true);
});

test('run 13 P3: Place, Remove and Paint say what the tool does in the strip', async ({ app, page }) => {
  await startTable(app, page, { phone: true });
  await createMap(page);
  const strip = page.locator('#tabledrawer .mapstatus');
  await page.getByRole('button', { name: 'Remove token' }).click();
  await expect(strip).toContainText('take it off the board');
  await page.getByRole('button', { name: 'Place token' }).click();
  await expect(strip).toContainText('Pick a token');
  await page.getByLabel('Paint tool').selectOption({ label: 'Wall' });
  await expect(strip).toContainText('Painting Wall');
});

test('owner report: a paint stroke keeps its canvas (a mid-stroke re-render froze Safari on iPhone)', async ({ app, page }) => {
  await startTable(app, page, { phone: true });
  await createMap(page);
  await page.getByLabel('Paint tool').selectOption({ label: 'Wall' });
  await page.waitForTimeout(1500);   // let the poll settle
  const r = await page.evaluate(async () => {
    const cv = () => document.querySelector('#tabledrawer canvas[data-map]'), first = cv();
    const b = first.getBoundingClientRect(), k = b.width / 10;
    const ev = (t, x, y) => cv().dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'touch', clientX: b.left + x * k + k / 2, clientY: b.top + y * k + k / 2, bubbles: true, isPrimary: true }));
    ev('pointerdown', 0, 0);
    let swapped = false;
    for (let s = 0; s < 60; s++) { ev('pointermove', Math.min(9, s / 6), 1 + (s % 4)); if (cv() !== first) swapped = true; await new Promise(r => setTimeout(r, 16)); }   // about a second: long enough for the 500 ms poll to publish the map
    ev('pointerup', 9, 4);
    return swapped;
  });
  expect(r).toBe(false);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => { const j = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pd.table.map.')))); return !!j.enc; })).toBe(true);
});
