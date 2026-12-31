/* MD-142: drawn pictures on the tokens, in two sets, and the choice between them, emoji and letters. */
import { test, expect } from './helpers/app.mjs';
import { foePic, heroPics, partyPics } from '../src/map/tokenpic.js';
import { SHEETS } from '../src/map/art/sheets.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import * as PF2 from '../src/rulesets/pf2/bestiary.js';
import { justMe, openSheet, randomIntoParty, until } from './helpers/table.mjs';

const there = pic => { const [set, l] = pic.split('/'); return l.split('+').every(n => SHEETS[set] && SHEETS[set].at[n]); };
test('@quick MD-142: every monster of both rule sets has a picture in both sets, and the odd names the right one', () => {
  const all = [...(PACK_SRD51.content || PACK_SRD51).monsters.map(m => m.name), ...Object.values(PF2).filter(Array.isArray).flat().map(m => m.name).filter(Boolean)]; expect(all.length).toBeGreaterThan(360);
  for (const set of ['crawl', 'tiny']) expect(all.filter(n => !foePic(n, set) || !there(foePic(n, set)))).toEqual([]);
  const f = n => foePic(n, 'crawl'); expect(['Goblin 2', 'Hobgoblin', 'Bugbear', 'Goblin Dog', 'Giant Wolf Spider', 'Winter Wolf', 'Dragon Turtle', 'Minotaur Skeleton', 'Ogre Zombie', 'Spirit Naga', 'Adult Red Dragon', 'Bearded Devil', 'Giant Rat', 'Hill Giant', 'Giant Crab'].map(f)).toEqual(['goblin', 'hobgoblin', 'bugbear', 'hound', 'spider', 'wolf', 'turtle', 'skelbig', 'zombiebig', 'lamia', 'dragongreen', 'demongreen', 'rat', 'giant', 'crab'].map(x => 'crawl/' + x));
  expect([f('Riding Horse'), f('Zzyx'), foePic('Goblin', 'tiny')]).toEqual(['tiny/horse', '', 'tiny/goblin']);   // what the one set lacks the other lends
});
test('@quick MD-142: a hero has the body of the species and the clothes of the class, and no two in a party look the same', () => {
  const kinds = (PACK_SRD51.content || PACK_SRD51), all = []; for (const s of [...kinds.species.map(x => x.name), 'Kobold', '']) for (const c of [...kinds.classes.map(x => x.name), 'Artificer', 'Tinker', '']) for (const set of ['crawl', 'tiny']) all.push(...heroPics({ cid: 'c1', species: s, cls: c }, set)); expect(all.filter(p => !there(p))).toEqual([]);
  expect(heroPics({ cid: 'a', species: 'Hill Dwarf', cls: 'Rogue' }, 'crawl')[0]).toMatch(/^crawl\/=capedark\+=dwarf\d\+=rogue1$/);
  for (const look of ['crawl', 'tiny']) { const p = ['a', 'b', 'c', 'd'].map(cid => ({ cid, species: 'High Elf', cls: 'Wizard' })), got = partyPics(p, look); expect(new Set(Object.values(got)).size, look).toBe(4); expect(partyPics(p, look)).toEqual(got); }
  
});
test('MD-142: the map draws the pictures, a picture is in the middle of its token, and the menu goes round the choices', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await page.addInitScript(() => { if (!localStorage.getItem('md.table.tokens')) localStorage.setItem('md.table.tokens', 'crawl'); }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); for (let i = 0; i < 4; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; loadMapRecord(t, { enc: encode({ w: 12, h: 9, cells: Array(108).fill('o') }), unrevealed: [], secret: [], name: 'Zoo' }); t.emit('state'); });
  await page.waitForFunction(() => window.__pdTable.view().game.map, null, { timeout: 8000 });
  await page.evaluate(() => { const t = window.__pdTable; window.__pics = new Map(); const P = CanvasRenderingContext2D.prototype, pic = P.drawImage; P.drawImage = function (c, x, y, w, h) { if (this.canvas.dataset.map !== undefined && c.dataset && c.dataset.pic) { const m = this.getTransform(), C = this.canvas.width / +this.canvas.dataset.w; window.__pics.set(c.dataset.pic, [(m.a * (x + w / 2) + m.e) / C, (m.d * (y + h / 2) + m.f) / C]); } return pic.apply(this, arguments); };
    Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1 + i * 2, y: 7 }));
    ['Goblin 1', 'Goblin 2', 'Skeleton', 'Zombie', 'Giant Spider', 'Wolf', 'Bandit', 'Kobold', 'Gelatinous Cube', 'Giant Rat', 'Zzyx'].forEach((n, i) => t.submit('g/place', { key: 'm:' + n, x: 1 + i % 5 * 2, y: 1 + Math.floor(i / 5) }));
    t.submit('g/place', { key: 'm:Ogre', x: 1, y: 4, sz: 2 }); t.submit('g/place', { key: 'm:Young Red Dragon', x: 5, y: 4, sz: 2 }); t.submit('g/place', { key: 'm:Owlbear', x: 9, y: 4, sz: 2 }); t.emit('state'); });
  const cv = page.locator('#tabledrawer canvas[data-map]'), pics = async () => { await page.evaluate(() => { window.__pics.clear(); window.__pdTable.emit('state'); }); await page.waitForTimeout(400); return page.evaluate(() => Object.fromEntries(window.__pics)); };
  await expect(cv).toHaveAttribute('data-faces', 'crawl'); await page.waitForTimeout(600); const a = await pics(), names = Object.keys(a);
  expect(names).toEqual(expect.arrayContaining(['crawl/goblin', 'crawl/skeleton', 'crawl/ogre', 'crawl/dragongreen', 'crawl/rat', 'tiny/owlbear'])); expect(names.filter(n => n.startsWith('crawl/=')).length).toBeGreaterThanOrEqual(4);
  expect(Math.abs(a['crawl/ogre'][0] - 2) + Math.abs(a['crawl/ogre'][1] - 5)).toBeLessThan(.1); await page.screenshot({ path: 'test-results/shots/pics-crawl.png' });
  const b = page.locator('#tabledrawer [data-tokens]'), go = async look => { await openSheet(page, 'settings'); await b.selectOption(look); await expect(b).toHaveValue(look); await expect(cv).toHaveAttribute('data-faces', look); };
  await openSheet(page, 'settings'); await expect(b).toHaveValue('crawl'); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); await go('emoji'); await go('letters'); expect(await pics()).toEqual({}); await go('tiny'); await page.waitForTimeout(500);
  expect(Object.keys(await pics()).every(n => n.startsWith('tiny/'))).toBe(true); await cv.evaluate(c => { window.__shot = c.toDataURL(); }); const { writeFileSync } = await import('node:fs'); writeFileSync('test-results/shots/pics-tiny.png', Buffer.from((await page.evaluate(() => window.__shot)).split(',')[1], 'base64'));
  expect(await page.evaluate(() => localStorage.getItem('md.table.tokens'))).toBe('tiny');
});
test('@quick MD-142: who had switched the emoji off keeps the letters', async ({ app, page }) => {
  await app.open(); expect(await page.evaluate(async () => { const T = await import('/src/map/tokenpic.js'); localStorage.removeItem('md.table.tokens'); const a = T.tokenLook(); localStorage.setItem('md.table.emoji', 'off'); return [a, T.tokenLook()]; })).toEqual(['tiny', 'letters']);
});
test('MD-142: on a phone with a fine screen the map is drawn twice as sharp and takes no more room', async ({ browser, app, page }) => {
  await app.open(); const url = page.url().split('?')[0], cx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 3 }), p = await cx.newPage();
  await p.goto(url + '?tablenet=loopback'); await p.getByRole('button', { name: /Get doomed already/ }).click(); await p.locator('[data-doom="play"]').click(); const cv = p.locator('#tabledrawer canvas[data-map]'); await expect(cv).toBeVisible({ timeout: 20000 });
  const s = await cv.evaluate(c => { const x = c.getContext('2d').getTransform().a; return { q: c.width / parseFloat(c.style.width), shape: c.width / c.height - c.dataset.w / c.dataset.h, x, faces: c.dataset.faces }; });
  expect(s.q).toBeGreaterThan(1.2); expect(s.q).toBeLessThanOrEqual(2.01); expect(Math.abs(s.shape)).toBeLessThan(.02); expect(Math.abs(s.x - s.q)).toBeLessThan(.05); expect(s.faces).toBe('tiny'); await cx.close();
});
test('@quick MD-145: the cover put back over a token is the same picture as on the board, dot for dot, on a fine screen too', async ({ app, page }) => {
  await app.open(); const off = await page.evaluate(async () => { const { drawTile, liftCover } = await import('/src/map/tiles.js'), C = 24, out = {};
    for (const q of [1, 1.5, 2]) { const cv = document.createElement('canvas'); cv.width = 5 * C * q; cv.height = 4 * C * q; const x = cv.getContext('2d', { willReadFrequently: true }); x.setTransform(q, 0, 0, q, 0, 0); for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) drawTile(x, i === 3 && j === 2 ? 'h' : 'o', i, j, C, () => 'o'); x.fillStyle = '#ff7a3d55'; x.fillRect(0, 0, 5 * C, 4 * C);
      const n = C * q, was = x.getImageData(3 * n, 2 * n, n, n).data, f = liftCover(cv, 'h', 3, 2, C, 'wild', q); x.imageSmoothingEnabled = false; x.drawImage(f, 3 * C, 2 * C, C, C); const now = x.getImageData(3 * n, 2 * n, n, n).data; let bad = 0; for (let k = 0; k < was.length; k++) if (Math.abs(was[k] - now[k]) > 6) bad++;
      out[q] = [f.width, bad, [...f.getContext('2d').getImageData(0, 0, n, n).data].some(v => v)]; } return out; });
  expect(off).toEqual({ 1: [24, 0, true], 1.5: [36, 0, true], 2: [48, 0, true] });
});
test('@quick MD-145: a device that cannot keep up gets a lighter map, step by step; one that can, or saves its battery, keeps the sharp one', async () => {
  const { pacer, LOOKS } = await import('../src/map/sharp.js'), feed = (p, ms, n = LOOKS) => { let down = 0; for (let i = 0; i < n; i++) down += p.saw(typeof ms === 'function' ? ms(i) : ms); return down; };
  const fast = pacer(); feed(fast, 17, 200); feed(fast, 34, 200); expect(fast.most()).toBe(2); feed(fast, i => i % 5 ? 17 : 300, 200); expect(fast.most(), 'a hitch now and then').toBe(2); feed(fast, 5000, 200); expect(fast.most(), 'away').toBe(2);
  const slow = pacer(); expect(feed(slow, 80)).toBe(1); expect(slow.most()).toBe(1.5); feed(slow, 20, 100); expect(slow.most()).toBe(1.5); feed(slow, 60); expect(slow.most()).toBe(1); expect(feed(slow, 90, 100)).toBe(0);
});
test('MD-260: whoever is down is drawn in grey, picture, emoji or letters, and in color again when up', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; loadMapRecord(t, { enc: encode({ w: 7, h: 5, cells: Array(35).fill('o') }), unrevealed: [], secret: [], name: 'Ward' }); t.emit('state'); });
  await page.waitForFunction(() => window.__pdTable.view().game.map, null, { timeout: 8000 });
  const keys = await page.evaluate(() => { const t = window.__pdTable, l = Object.values(t.view().game.cards).map(c => 'c:' + c.card.cid), real = t.view.bind(t); l.forEach((key, i) => t.submit('g/place', { key, x: 1 + i * 3, y: 2 }));
    window.__down = null; t.view = () => { const v = real(); return window.__down ? { ...v, game: { ...v.game, dying: { [window.__down]: { st: 'dying', s: 0, f: 0 } } } } : v; }; return l; });   // held down: with hit points on the sheet the table would wake them at once
  const cv = page.locator('#tabledrawer canvas[data-map]'), tint = i => cv.evaluate((c, i) => { const C = c.width / +c.dataset.w, x = Math.round((1 + i * 3 + .2) * C), y = Math.round(2.2 * C), n = Math.round(.6 * C), d = c.getContext('2d').getImageData(x, y, n, n).data; let s = 0; for (let k = 0; k < d.length; k += 4) s = Math.max(s, Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2])); return s; }, i);
  for (const look of ['tiny', 'crawl', 'emoji', 'letters']) {
    await page.evaluate(([look, k]) => { localStorage.setItem('md.table.tokens', look); window.__down = k; window.__pdTable.emit('state'); }, [look, keys[0]]); await expect(cv).toHaveAttribute('data-faces', look); await expect(cv).toHaveAttribute('data-grey', keys[0]);
    await expect.poll(() => tint(1), { message: look + ', up' }).toBeGreaterThan(40); const grey = await tint(0); await cv.screenshot({ path: `test-results/shots/grey-${look}.png` });
    await page.evaluate(() => { window.__down = null; window.__pdTable.emit('state'); }); await expect(cv).toHaveAttribute('data-grey', ''); await expect.poll(() => tint(0), { message: look + ', up again' }).toBeGreaterThan(40);
    expect(grey, look + ', down').toBeLessThan(40);
  }
});
