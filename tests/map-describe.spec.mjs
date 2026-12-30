// PD-414: token letters from the words of the name. PD-415: what is on a square, by hover or with Describe on; players learn nothing the board does not already send them.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on, createMap, openMore, closeSheet, showBoard } from './helpers/table.mjs';
import { initials, lettersFor } from '../src/table/initials.js';
import { describeCell } from '../src/map/describe.js';
import { makeMap, setKind } from '../src/map/grid.js';

test('@quick initials: the first two words that carry the name', () => {
  for (const [n, want] of [['Larry the Brave', 'LB'], ['Giant Owl', 'GO'], ['Giant Owl 2', 'GO'], ['Orc 1', 'OR'], ['Vex', 'VE'], ['Mira of the Hills', 'MH'], ['The Thing', 'TH'], ['Will-o\'-Wisp', 'WO'], ['Adult Black Dragon 1', 'AB'], ['Élan Vital', 'ÉV'], ['"Red" Kate', 'RK'], ['X', 'X'], ['The', 'TH'], ['', '?'], ['7', '7']]) expect(initials(n), n).toBe(want);
  expect(lettersFor('Larry the Brave', 'LT')).toBe('LB'); expect(lettersFor('Larry the Brave', 'ZZ')).toBe('ZZ'); expect(lettersFor('Goblin', 'G2')).toBe('G2');   // saved the old way: worked out again; chosen: kept
});

test('@quick a square in words: terrain and its rule, tokens (all of a big one\'s squares), rewards, captives, areas; the DM\'s secrets only when given', () => {
  const map = makeMap(8, 8); setKind(map, 1, 1, 'd'); setKind(map, 2, 2, 's'); setKind(map, 3, 3, 'u');
  const o = { map, tokens: [['m:Ogre 1', { x: 5, y: 5, sz: 2 }]], info: k => ({ name: 'Ogre 1', hp: 'bloodied', conds: ['Prone'] }), loot: [{ x: 1, y: 1, kind: 'loot', label: 'a gem' }, { x: 4, y: 1, kind: 'npc', label: 'Old Bram (bound captive)' }, { x: 3, y: 3, kind: 'loot', label: 'a crown' }], areas: [{ name: 'Fireball', save: 'dex', dc: 13, cells: [[6, 6]] }] };
  expect(describeCell(o, 1, 1)).toEqual({ title: 'Rough ground · 1,1', lines: ['Difficult terrain: costs double to cross.', 'A gem: stand next to it to take it.'] });
  expect(describeCell(o, 6, 6).lines).toEqual(['Ogre 1: Large, bloodied, Prone.', 'In the area of Fireball (DC 13 DEX save).']); expect(describeCell(o, 4, 1).lines[0]).toMatch(/^Old Bram .*Examine or Free/);
  expect(describeCell(o, 2, 2)).toEqual({ title: 'Wall · 2,2', lines: ['Blocks movement and sight.'] }); expect(JSON.stringify(describeCell(o, 3, 3))).not.toContain('crown'); expect(describeCell(o, 8, 0)).toBeNull();
  const dm = describeCell({ ...o, secret: ['2,2'], unrevealed: ['2,2'], staged: [['m:Bat 1', { x: 2, y: 2, sz: 1 }]], info: () => ({ name: 'Bat 1', hp: '1/1 HP' }) }, 2, 2).lines.join(' '); expect(dm).toMatch(/Secret door: players see a wall.*Hidden from players.*Bat 1: 1\/1 HP. Hidden from players/);
});

test('hover shows a token\'s full name and the square; a player sees the band and a plain wall where the DM sees numbers and a secret; Describe works by tap and moves nothing', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const pd = window.__pd, t = window.__pdTable, mp = await import('/src/map/mappane.js'); pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Giant Owl 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 5, max: 19 } }] }; pd.save(); t.submit('g/mode', { move: 'any' });
    t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Giant Owl 1', x: 4, y: 1 }); const G = await import('/src/map/grid.js'), j = JSON.parse(mp.rawLocal(t)), m = G.decode(j.enc); m.cells[2 * m.w + 4] = 'D'; mp.putRawLocal(t, JSON.stringify({ ...j, enc: G.encode(m), secret: ['4,2'] })); mp.publishMap(t, t.view().game); });
  await until(b, () => { const g = window.__pdTable.view().game; return g.pos['m:Giant Owl 1'] && g.proj && g.proj.rows.some(r => r.band === 'bloodied') && g.map.cells[2 * g.map.w + 4] === 's'; });
  const hover = async (p, x, y) => { let text = ''; await expect(async () => { const r = await p.locator('canvas[data-map]').boundingBox(), C = r.width / await p.evaluate(() => +document.querySelector('canvas[data-map]').dataset.w); await p.mouse.move(r.x + (x + .3) * C, r.y + (y + .3) * C); await p.mouse.move(r.x + (x + .5) * C, r.y + (y + .5) * C); await expect(p.locator('#tileinfo')).toContainText(`· ${x},${y}`, { timeout: 1500 }); text = await p.locator('#tileinfo').innerText(); }).toPass({ timeout: 15000 }); return text; };
  await showBoard(b); const pl = await hover(b, 4, 1); expect(pl).toContain('Giant Owl 1'); expect(pl).toContain('bloodied'); expect(pl).not.toMatch(/5\/19|AC 12/);
  const wall = await hover(b, 4, 2); expect(wall).toContain('Wall'); expect(wall).not.toMatch(/ecret|door/);
  await showBoard(page); const dm = await hover(page, 4, 1); expect(dm).toMatch(/Giant Owl 1: AC 12, 5\/19 HP/); expect(await hover(page, 4, 2)).toContain('Secret door: players see a wall.');
  await page.screenshot({ path: 'test-results/shots/pd415-hover.png' });
  await b.setViewportSize({ width: 390, height: 844 }); await openMore(b, 'tools'); await expect(b.locator('[data-sheet="settings"]').getByRole('button', { name: /^(Zoom|Fit|Describe)/ })).toHaveCount(0); await closeSheet(b); await openMore(b, 'zoom'); await expect(b.locator('#tabledrawer .hsheet')).toHaveAttribute('aria-label', 'Map'); await expect(b.locator('[data-sheet="maptools"] button')).toHaveText(['Zoom −', 'Zoom +', 'Fit', 'Describe']);   /* MD-215: a player's map entry */ await b.getByRole('button', { name: 'Describe', exact: true }).click(); const cv = b.locator('canvas[data-map]'), C = 40;
  await cv.click(await on(cv, { x: 1.5 * C, y: 1.5 * C })); await expect(b.locator('#tileinfo')).toContainText('Thorn: Fighter'); await b.screenshot({ path: 'test-results/shots/pd415-phone.png' });
  // a redraw, or a list that scrolls elsewhere, leaves the words up (PD-458); a board that moves away takes them along
  await b.evaluate(async () => { window.__pdTable.emit('state'); await new Promise(r => setTimeout(r, 200)); const l = document.querySelector('#tabledrawer .tllines'); if (l) l.dispatchEvent(new Event('scroll')); }); await b.waitForTimeout(100);
  const box = await b.locator('#tileinfo').boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(390);
  await cv.click(await on(cv, { x: 2.5 * C, y: 1.5 * C })); await cv.click(await on(cv, { x: 2.5 * C, y: 1.5 * C })); expect(await b.evaluate(() => window.__pdTable.view().game.pos['c:thorn'].x)).toBe(1);
  // two fingers zoom while Describe is on, and describe nothing
  const w0 = await cv.evaluate(c => c.getBoundingClientRect().width); await cv.evaluate(c => { const r = c.getBoundingClientRect(), x = r.left + 60, y = r.top + 60, f = (type, id, dx) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, isPrimary: id === 11, clientX: x + dx, clientY: y })); f('pointerdown', 11, 0); f('pointerdown', 12, 40); f('pointermove', 12, 120); f('pointerup', 12, 120); f('pointerup', 11, 0); });
  await expect.poll(() => cv.evaluate(c => c.getBoundingClientRect().width)).toBeGreaterThan(w0 * 1.3); await expect(b.locator('#tileinfo')).toBeHidden(); await openMore(b, 'zoom'); await b.getByRole('button', { name: 'Fit', exact: true }).click(); await closeSheet(b);
  await b.getByRole('button', { name: /Describing/ }).click(); await expect(b.locator('#tileinfo')).toBeHidden();
  await cv.click(await on(cv, { x: 1.5 * C, y: 1.5 * C })); await cv.click(await on(cv, { x: 2.5 * C, y: 1.5 * C })); await cv.click(await on(cv, { x: 2.5 * C, y: 1.5 * C })); await until(b, () => window.__pdTable.view().game.pos['c:thorn'].x === 2);
});
