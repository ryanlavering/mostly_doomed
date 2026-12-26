// MD-91 (owner, 2026-12-25): "When starting a new game in party view, I briefly saw full map." It was drawn, and published whole, before the scene went dark.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';

test('MD-91: a new Full auto game never shows, nor publishes, more of the map than the party sees', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => { const r = window.__pdTable.meta.roomId; localStorage.setItem('md.table.decide.' + r, 'auto'); localStorage.setItem('md.table.eyes.' + r, 'mode'); localStorage.removeItem('md.table.los'); }); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const r = await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), M = await import('/src/map/mappane.js'), { decode } = await import('/src/map/grid.js'), t = window.__pdTable, sent = [], drawn = [], sub = t.submit.bind(t);
    t.submit = (k, d) => { if (k === 'g/map') { const m = decode(d.enc); sent.push(m.cells.filter(c => c !== 'u').length / m.cells.length); } return sub(k, d); };
    /* how much of the board on the screen is not dark: a middle point of every square */
    const look = () => { const cv = document.querySelector('#tabledrawer canvas[data-map]'); if (!cv || !cv.offsetParent || !cv.width) return; const w = +cv.dataset.w, h = +cv.dataset.h, C = cv.width / w, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.floor((y + .3) * C) * cv.width + Math.floor((x + .3) * C)) * 4; if (d[i] + d[i + 1] + d[i + 2] > 75) n++; } drawn.push(n / (w * h)); };
    S.beginScene(t, t.view().game, { ...T.rollAll(), place: 1, size: 2, trouble: 1, time: 2, weather: 1 }, (await import('/src/rand.js')).mulberry32(5)); t.emit('state'); look();
    for (const end = Date.now() + 2500; Date.now() < end;) { await new Promise(r => requestAnimationFrame(r)); look(); }
    const l = M.loadLocal(t); return { sent, drawn: Math.max(...drawn), frames: drawn.length, pos: Object.keys(t.view().game.pos).length, hidden: l.unrevealed.length / l.cells.length }; });
  expect(r.pos).toBeGreaterThanOrEqual(2); expect(r.frames).toBeGreaterThan(5); expect(r.hidden, 'a place that is not seen whole from the way in').toBeGreaterThan(.2);
  expect(Math.max(...r.sent), 'the most of the map any published one shows').toBeLessThan(.8); expect(r.drawn, 'the most of it on the screen in any frame').toBeLessThan(.8);
});
