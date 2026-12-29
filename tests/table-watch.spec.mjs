// PD-461: watching and taking over (docs/design/table-panel-mobile.md, sections 1, 3 and 4): one tap in the top line, the map follows whoever is up, the log folds away.
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, until, createMap, randomIntoParty, fullAuto, justMe } from './helpers/table.mjs';

const take = p => p.locator('#tabledrawer .htop .take');
const bot = (p, c) => p.evaluate(id => !!Object.values(window.__pdTable.view().game.cards).find(x => x.card.cid === id).bot, c);
const upIs = (p, k) => p.waitForFunction(who => { const t = window.__pdTable, e = t.view().game.enc; if (!e || e.phase !== 'combat') return false; if (e.order[e.turn] === who) return true; t.submit('g/endturn', {}); return false; }, k, { timeout: 20000, polling: 400 });
/** The top line's four parts stand side by side, inside the panel, 40 px high. */
async function fitsTop(p) {
  const r = await p.evaluate(() => [...document.querySelectorAll('#tabledrawer .htop button')].map(e => { const q = e.getBoundingClientRect(); return [q.left, q.right, q.height, e.scrollWidth - e.clientWidth]; }));
  const w = await p.evaluate(() => document.querySelector('#tabledrawer').getBoundingClientRect().right);
  r.forEach(([l, right, h], i) => { expect(h).toBeGreaterThanOrEqual(39.5); expect(right).toBeLessThanOrEqual(w + 1); if (i) expect(l).toBeGreaterThanOrEqual(r[i - 1][1] - 1); });
}
async function solo(app, page, size, mapSize = '10') {
  await page.setViewportSize({ width: size[0], height: size[1] }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page); await randomIntoParty(page); await createMap(page, mapSize);
  await until(page, () => !!window.__pdTable.view().game.map);
  return page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
}

test('320x640, the DM: one tap takes over the friend who is named, one gives back; it fits the top line', async ({ app, page }) => {
  test.setTimeout(90000); const cid = await solo(app, page, [320, 640]), name = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.name.split(' ')[0]);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 8, y: 8 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat'); await upIs(page, 'm:Goblin');
  await expect(take(page)).toContainText('Take over'); await expect(take(page)).toContainText(name); await fitsTop(page); await page.screenshot({ path: 'test-results/shots/pd461-watching-320x640.png' });
  await take(page).click(); await expect.poll(() => bot(page, cid)).toBe(false); await expect(take(page)).toContainText('Give back'); await fitsTop(page);
  await take(page).click(); await expect.poll(() => bot(page, cid)).toBe(true); await expect(take(page)).toContainText('Take over');
});

test('a character taken over while the bot is between two steps: the rest of the turn is the person\'s', async ({ app, page }) => {
  test.setTimeout(90000); const cid = await solo(app, page, [390, 700]), key = 'c:' + cid;
  await page.evaluate(([c]) => { const o = window.__pd.charOps, t = window.__pdTable; o.edit(c, { class: 'Fighter', items: [], hp: { max: 30, cur: 30 } }); o.addItem(c, { name: 'Mace', type: 'melee', equipped: true }); t.submit('g/autoplay', { cid: c, on: false });
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 5, y: 1 }); t.submit('g/enc', {}); }, [cid]);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat'); await upIs(page, key);
  await take(page).click(); await until(page, k => window.__pdTable.view().game.pos[k].x !== 1, key);   // given back: it walks
  await take(page).click(); await expect.poll(() => bot(page, cid)).toBe(false); await page.waitForTimeout(5000);
  expect(await page.evaluate(k => { const e = window.__pdTable.view().game.enc; return [e.order[e.turn] === k, !!(e.acts[k] || {}).action]; }, key)).toEqual([true, false]);
});

test('a player has the button for their own character only', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context), cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
  await b.setViewportSize({ width: 390, height: 700 }); await createMap(page);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await until(b, () => !!window.__pdTable.view().game.enc);
  await expect(take(b)).toContainText('Give back'); await expect(take(b)).toContainText('Thorn'); await expect(take(page)).toHaveCount(0); await fitsTop(b);
  await take(b).click(); await expect.poll(() => bot(b, cid)).toBe(true); await take(b).click(); await expect.poll(() => bot(b, cid)).toBe(false);
});

/** Is the token in the part of the map on screen? */
const inView = (p, key) => p.evaluate(k => { const d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'), q = window.__pdTable.view().game.pos[k], C = cv.getBoundingClientRect().width / +cv.dataset.w, r = cv.getBoundingClientRect(), box = d.getBoundingClientRect(), x = r.left + (q.x + .5) * C, y = r.top + (q.y + .5) * C; return x > box.left && x < box.right && y > box.top && y < box.bottom; }, key);
const where = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'); return [Math.round(d.scrollLeft), Math.round(d.scrollTop)]; });

test('a player watching: the zoomed map slides to whoever is up, stays where the player put it until they tap Follow, and gives no sign of a hidden monster', async ({ app, page, context }) => {
  test.setTimeout(150000); await page.emulateMedia({ reducedMotion: 'reduce' });
  const b = await twoPlayers(app, page, context); await b.emulateMedia({ reducedMotion: 'reduce' }); await b.setViewportSize({ width: 390, height: 700 });
  const cid = await b.evaluate(() => localStorage.getItem('md.table.cid')), key = 'c:' + cid;
  await createMap(page, '30'); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(k => { const t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 28, y: 28 }); t.submit('g/place', { key: 'm:Orc', x: 28, y: 1 }); t.submit('g/enc', {}); }, key);
  await until(b, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await b.evaluate(async () => (await import('/src/map/mappane.js')).mapNote(''));
  await upIs(page, key); await upIs(page, 'm:Goblin'); await expect.poll(() => inView(b, 'm:Goblin')).toBe(true);
  await b.screenshot({ path: 'test-results/shots/pd461-follow-390x700.png' });
  await upIs(page, 'm:Orc'); await expect.poll(() => inView(b, 'm:Orc')).toBe(true);
  /* the player takes hold of the scrollbar and looks elsewhere */
  await b.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'); d.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); d.scrollLeft = 0; d.scrollTop = 0; });
  await b.evaluate(() => window.__pdTable.emit('state')); await b.waitForTimeout(300); expect(await where(b)).toEqual([0, 0]);
  await upIs(page, 'm:Goblin'); await b.waitForTimeout(500); expect(await where(b)).toEqual([0, 0]); await b.locator('#tabledrawer [data-follow]').click(); await expect.poll(() => inView(b, 'm:Goblin')).toBe(true);
  /* a monster nobody can see is up: nothing moves and nothing names it in the button */
  await page.evaluate(() => window.__pdTable.submit('g/veil', { key: 'm:Orc' })); await until(b, () => !window.__pdTable.view().game.pos['m:Orc']);
  await upIs(page, key); await expect.poll(() => inView(b, key)).toBeDefined(); await b.waitForTimeout(300); const still = await where(b);
  await upIs(page, 'm:Orc'); await b.waitForTimeout(400); expect(await where(b)).toEqual(still); await expect(take(b)).toContainText('Thorn');
});

test('watching, a swipe down folds the log to one line and the map takes the room; a swipe up brings it back; on your turn the map keeps its size (MD-177)', async ({ app, page, context }) => {
  test.setTimeout(150000); const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 700 });
  const cid = await b.evaluate(() => localStorage.getItem('md.table.cid')), key = 'c:' + cid;
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(k => { const t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 8, y: 8 }); t.submit('g/enc', {}); }, key);
  await until(b, () => window.__pdTable.view().game.enc?.phase === 'combat'); await upIs(page, 'm:Goblin'); await until(b, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== k; }, key);
  const size = () => b.evaluate(() => ['.hmap', '.hmid'].map(s => Math.round(document.querySelector('#tabledrawer ' + s).getBoundingClientRect().height)));
  const swipe = async dy => { const r = await b.locator('#tabledrawer .hlog').boundingBox(); await b.mouse.move(r.x + 100, r.y + r.height / 2); await b.mouse.down(); await b.mouse.move(r.x + 100, r.y + r.height / 2 + dy, { steps: 4 }); await b.mouse.up(); };
  const [map, mid] = await size(); expect(mid).toBe(150);
  await swipe(60); await expect.poll(size).toEqual([map + 106, 44]); await b.screenshot({ path: 'test-results/shots/pd461-folded-390x700.png' });
  await expect(b.locator('#tabledrawer .hsheet')).toBeHidden();   // a swipe is not a tap on the line
  await b.evaluate(() => window.__pdTable.emit('state')); expect(await size()).toEqual([map + 106, 44]); expect(await b.evaluate(() => localStorage.getItem('md.table.logfold'))).toBe('1');
  await b.evaluate(() => { const L = window.__sizes = new Set(), f = () => { L.add(document.querySelector('#tabledrawer .hmap').clientHeight); requestAnimationFrame(f); }; f(); });
  await upIs(page, key); const end = b.locator('#tabledrawer .hact button').first(); await expect(end).toBeVisible(); expect((await end.boundingBox()).y).toBeLessThan(700); expect(await size()).toEqual([map + 106, 44]); await b.screenshot({ path: 'test-results/shots/md177-mine-390x700.png' });
  await upIs(page, 'm:Goblin'); await expect.poll(size).toEqual([map + 106, 44]);
  expect(await b.evaluate(() => [...window.__sizes]), 'the map never changed size with the turn').toHaveLength(1);
  await swipe(-40); await expect.poll(size).toEqual([map, 150]);
});
