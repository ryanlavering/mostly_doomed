// MD-106: light, darkvision and what comes into view go with a token as it walks, not ahead of it to the end of the walk.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { unveiling } from '../src/map/unveil.js';

test('@quick MD-106: a square that comes into view during a walk is shown when the walker has come to where it sees it', () => {
  const U = unveiling(), see = (known, gone, walking, board = 'a') => [...U.see({ board, known, gone: new Set(gone), walking })];
  expect(see(['1', '2'], ['2'], false)).toEqual([]);              // at rest: nothing is held back, whoever sees it or not
  expect(see(['1', '2', '3', '4'], ['2', '3', '4'], true)).toEqual(['3', '4']);
  expect(see(['1', '2', '3', '4'], ['1', '2', '4'], true)).toEqual(['4']);
  expect(see(['1', '2', '3', '4'], ['1', '2', '3'], true)).toEqual([]);   // seen on the way is seen
  expect(see(['1', '2', '3', '4', '5'], ['5'], true)).toEqual(['5']); expect(see(['1', '2', '3', '4', '5'], ['5'], false)).toEqual([]);
  expect(see(['8', '9'], ['9'], true, 'b')).toEqual([]);          // another board: as it is
});

test('MD-106: the torch\'s light travels with its bearer, and the dark ahead opens step by step', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page);
  await page.evaluate(() => { const r = window.__pdTable.meta.roomId; localStorage.setItem('md.table.decide.' + r, 'manual'); localStorage.setItem('md.table.eyes.' + r, 'party'); }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => { const o = window.__pd.charOps; o.list().forEach(c => o.edit(c.id, { species: 'Human', items: [], spells: [] })); window.__pd.save(); localStorage.setItem('md.table.motion', '1'); });
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), place: T.PLACES.findIndex(p => p.id === 'cave') + 1, size: 3 }); t.emit('state'); });
  await page.waitForFunction(() => { const c = document.querySelector('#tabledrawer canvas[data-map]'), g = window.__pdTable.view().game; return c && Object.keys(g.lamps).length && c.dataset.flare === undefined && /lamps 1/.test(c.dataset.light || ''); }, null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const t = window.__pdTable, P = await import('/src/map/path.js'), g = t.view().game, key = Object.keys(g.lamps)[0], p = g.pos[key], others = Object.entries(g.pos).filter(([k]) => k !== key).map(([, q]) => q);
    let best = null; for (let y = 0; y < g.map.h; y++) for (let x = 0; x < g.map.w; x++) { if (g.map.cells[y * g.map.w + x] !== 'o') continue; const w = P.findPath(g.map, p, { x, y }, others), path = w && (w.path || (Array.isArray(w) ? w : null)); if (path && path.length <= 7 && (!best || path.length > best.length)) best = path; }
    const frames = [], cv = () => document.querySelector('#tabledrawer canvas[data-map]'), warmAt = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, sx = 0, sy = 0; for (let i = 0; i < d.length; i += 16) { const v = d[i] - d[i + 2]; if (v > 25) { const q = i / 4; n += v; sx += v * (q % c.width); sy += v * Math.floor(q / c.width); } } const C = c.width / +c.dataset.w; return n ? [sx / n / C, sy / n / C] : null; };
    const known = () => t.view().game.map.cells.filter(k => k !== 'u').length, before = known(); const at0 = warmAt(cv());
    t.submit('g/move', { key, from: { x: p.x, y: p.y }, path: best }); const t0 = performance.now();
    await new Promise(done => { const look = () => { const c = cv(); if (c) frames.push({ moving: !!c.dataset.moving, veil: +(c.dataset.veil || 0), light: c.dataset.light, warm: warmAt(c) }); const now = performance.now() - t0; if (now > 9000 || (now > 1500 && c && !c.dataset.moving)) done(); else setTimeout(look, 60); }; look(); });
    const q = t.view().game.pos[key]; return { steps: best.length, from: [p.x, p.y], to: [q.x, q.y], end: best.at(-1), grew: known() - before, at0, frames };
  });
  expect(r.steps).toBeGreaterThan(3); expect(r.to).toEqual([r.end.x, r.end.y]);
  const walk = r.frames.filter(f => f.moving), last = r.frames.at(-1); expect(walk.length).toBeGreaterThan(8);
  expect(new Set(walk.map(f => f.light)).size, 'what is lit changes on the way').toBeGreaterThan(2);
  const off = f => Math.hypot(f.warm[0] - last.warm[0], f.warm[1] - last.warm[1]), whole = off(walk[0]); expect(whole, 'the glow starts where the bearer starts').toBeGreaterThan(1);
  expect(walk.some(f => off(f) > whole * .25 && off(f) < whole * .75), 'and is seen on the way').toBe(true);
  expect(r.grew).toBeGreaterThan(0); const veils = walk.map(f => f.veil); expect(Math.max(...veils), 'the squares ahead are still black at first').toBeGreaterThan(0); expect(last.veil).toBe(0);
  const top = veils.indexOf(Math.max(...veils)); expect(new Set(veils.slice(top)).size, 'and open step by step').toBeGreaterThan(2); 
});
