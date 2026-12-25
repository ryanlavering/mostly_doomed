// PD-454: the DM's map layers (this device only, drawing only) and player view (the players' own drawing of the published map).
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on, openMore, tool, done, openSheet, closeSheet } from './helpers/table.mjs';
import { makeMap, setKind, encode } from '../src/map/grid.js';
import { projectMap } from '../src/table/project.js';
import { LAYERS, layersFor, tokenLayer, unpublished } from '../src/map/layers.js';

test('@quick a layer switched off hides it from the DM only; a player is never affected', () => {
  const off = ['monsters', 'grid'], dm = layersFor(true, off), pl = layersFor(false, off);
  expect(dm.monsters).toBe(false); expect(dm.grid).toBe(false); expect(dm.characters).toBe(true);
  expect(LAYERS.every(([id]) => pl[id])).toBe(true);
  expect(['m:Orc', 'c:a', 'n:Prisoner'].map(tokenLayer)).toEqual(['monsters', 'characters', 'characters']);
});
test('@quick unpublished: the DM map differs from what the players have', () => {
  const m = { ...makeMap(6, 4), secret: ['2,2'], unrevealed: ['5,3'], label: 'T' }, p = projectMap(m), pub = { ...makeMap(6, 4), label: 'T' };
  setKind(pub, 2, 2, 's'); setKind(pub, 5, 3, 'u');
  expect(encode(pub)).toBe(p.enc); expect(unpublished(m, pub, false)).toBe(false);
  expect(unpublished(m, pub, true)).toBe(true); expect(unpublished({ ...m, secret: [] }, pub, false)).toBe(true); expect(unpublished(m, null, false)).toBe(true); expect(unpublished(null, pub, false)).toBe(false);
});

/** A map with one of everything players must not get, and a few things they do. */
const RECORD = () => {
  const m = makeMap(10, 10); setKind(m, 3, 3, 'D'); setKind(m, 4, 6, 's');
  const unrevealed = []; for (let y = 0; y < 10; y++) for (let x = 7; x < 10; x++) unrevealed.push(x + ',' + y);
  return { enc: encode(m), unrevealed, secret: ['3,3'], label: 'T', staged: { 'm:Lurker': { x: 8, y: 8, sz: 1 } }, loot: [{ id: 'hid', kind: 'loot', x: 9, y: 9, label: 'a crown' }], hiddenRows: ['Lurker'], entries: [{ x: 0, y: 5, name: 'Front door' }, { x: 9, y: 5, name: 'Back door' }] };
};
const canvas = p => p.locator('#tabledrawer canvas');
const pixels = async p => { await expect(canvas(p)).not.toHaveAttribute('data-fitting', '', { timeout: 8000 }); return canvas(p).evaluate(c => c.width + 'x' + c.height + ' ' + c.toDataURL()); };
const same = (a, b) => expect.poll(async () => (await pixels(a)) === (await pixels(b)), { timeout: 8000 }).toBe(true);
const mapLen = p => p.evaluate(() => window.__pdTable.ops.size);
const layer = (page, id) => page.locator(`#tabledrawer input[data-layer="${id}"]`);

async function setup(app, page, context) {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async j => { const M = await import('/src/map/mappane.js'); M.importLocal(window.__pdTable, j); window.__pdTable.emit('state'); }, RECORD());
  await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  await page.evaluate(c => { const t = window.__pdTable; window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc', total: 3, kind: 'npc', hp: { cur: 4, max: 15 } }] };
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc', x: 5, y: 2 }); t.submit('g/loot', { id: 'seen', kind: 'loot', x: 2, y: 5, label: 'a ring' });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + c, total: 20 }, { key: 'm:Orc', total: 3 }] }); }, cid);
  await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 2 && g.enc && g.enc.phase === 'combat' && g.loot.length === 1 && !!(g.proj && g.proj.rows.some(r => r.name === 'Orc')); });
  return { b, cid, uid: await b.evaluate(() => window.__pdTable.view().me) };
}

const see = (page, v) => page.locator('#tabledrawer [data-viewchip] select').selectOption(v), chip = page => page.locator('#tabledrawer [data-viewchip]');
const word = page => page.locator('#tabledrawer .hview > span').nth(1);
test('MD-56 the party\'s view on the DM\'s device draws what a player\'s device draws; the chip is small, and the choice holds', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const { b, cid } = await setup(app, page, context);
  const sent = await b.evaluate(() => JSON.stringify(window.__pdTable.view().game));
  for (const secret of ['Lurker', 'a crown', 'Front door', 'Back door']) expect(sent).not.toContain(secret); expect(JSON.parse(sent).map.ways).toEqual([{ x: 0, y: 5 }]);   // MD-82: a way in view is theirs to see
  expect(await b.evaluate(() => { const m = window.__pdTable.view().game.map; return [m.cells[33], m.cells[88]]; })).toEqual(['s', 'u']);   // the secret door reads as wall, the far side as unknown
  expect((await pixels(page)) === (await pixels(b))).toBe(false);   // the DM's own board is not the players'
  await expect(chip(b)).toHaveCount(0); await expect(word(page)).toHaveText('DM');
  const ops = await mapLen(page); await see(page, 'party'); await expect(word(page)).toHaveText('Party'); await same(page, b); expect(await mapLen(page)).toBe(ops);
  await expect(page.locator('#tabledrawer [data-unpublished]')).toHaveCount(0);
  await see(page, cid); await expect(word(page)).toHaveText('Thorn'); await same(page, b);
  for (const [width, height, name] of [[390, 700, 'phone'], [320, 640, 'small'], [1280, 800, 'desk']]) {
    await page.setViewportSize({ width, height }); await expect(chip(page)).toBeInViewport({ ratio: 1 }); const r = await chip(page).boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.width).toBeLessThanOrEqual(150);
    await page.screenshot({ path: `test-results/shots/view-chip-${name}.png` }); }
  await page.setViewportSize(b.viewportSize());
  // a character standing in the dark: its own player still sees it, the others do not, and each view says the same
  await page.evaluate(async j => { const M = await import('/src/map/mappane.js'); M.importLocal(window.__pdTable, { ...j, unrevealed: [...j.unrevealed, '1,1'] }); window.__pdTable.emit('state'); }, RECORD());
  await until(b, () => window.__pdTable.view().game.map.cells[11] === 'u'); await same(page, b);
  const asThorn = await pixels(page);
  await see(page, 'party'); await expect.poll(async () => (await pixels(page)) !== asThorn).toBe(true);
  // the same choice beside Bot speed, and it is kept over a reload
  await openSheet(page, 'settings'); const box = page.getByLabel('Map shows'); await expect(box).toHaveValue('party'); await box.selectOption('dm'); await expect(word(page)).toHaveText('DM'); await box.selectOption('party'); await closeSheet(page);
  await page.reload(); await page.waitForFunction(() => window.__pd && window.__pd.bag);
  if (!(await canvas(page).isVisible())) await page.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable(true)));
  await expect(word(page)).toHaveText('Party', { timeout: 15000 });
});
test('MD-56 in the party\'s view a tap still moves a hero, says nothing of what is hidden, and editing shows the whole map', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const { b, cid } = await setup(app, page, context); await see(page, 'party'); await same(page, b);
  const tap = async (x, y) => canvas(page).click(await on(canvas(page), { x: x * 40 + 20, y: y * 40 + 20 })), status = page.locator('#tabledrawer .mapstatus');
  await tap(8, 8); await expect(status).not.toContainText('Lurker'); await page.keyboard.press('Escape');
  await tap(5, 2); await expect(status).not.toContainText('/15');
  await tap(1, 1); await tap(2, 2); await tap(2, 2); await until(b, c => { const p = window.__pdTable.view().game.pos['c:' + c]; return p.x === 2 && p.y === 2; }, cid);
  await tool(page, 'who'); await expect(chip(page)).toHaveCount(0); await done(page);
  await expect(word(page)).toHaveText('Party'); await same(page, b);
});

test('layers change only the DM\'s drawing, survive a reload, are never sent, and hidden tokens do not react to taps', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const { b } = await setup(app, page, context);
  await page.evaluate(() => { const t = window.__pdTable, send = t.room.send.bind(t.room); window.__wire = []; t.room.send = (m, to) => { window.__wire.push(JSON.stringify(m)); return send(m, to); }; });
  const ops = await mapLen(page), players = await pixels(b), mine = await pixels(page);
  await page.setViewportSize({ width: 390, height: 700 }); await canvas(page).evaluate(e => e.scrollIntoView({ block: 'start' })); await page.screenshot({ path: 'test-results/shots/layers-dm-board-phone.png' }); await page.setViewportSize(b.viewportSize());
  await expect.poll(async () => (await pixels(page)) === mine).toBe(true);
  await openMore(page, 'shown'); await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const list = page.locator('#tabledrawer [data-layerlist]');
  for (const [id] of LAYERS) expect((await list.locator('label', { has: page.locator(`input[data-layer="${id}"]`) }).boundingBox()).height).toBeGreaterThanOrEqual(40);
  for (const [id] of LAYERS) {   // each switch by itself changes this board, and back again
    await layer(page, id).uncheck(); await expect.poll(async () => ((await pixels(page)) !== mine) || id).toBe(true);
    await layer(page, id).check(); await expect.poll(async () => ((await pixels(page)) === mine) || id).toBe(true);
  }
  for (const [id] of LAYERS) await layer(page, id).uncheck();
  await expect(page.locator('#tabledrawer [data-layers-off]')).toContainText('monsters, characters, hidden things');
  await expect(page.getByRole('button', { name: 'Layers (8 off)' })).toBeVisible();
  await closeSheet(page); await page.getByRole('button', { name: 'Show all' }).click(); await openMore(page, 'shown'); await expect.poll(async () => (await pixels(page)) === mine).toBe(true);
  await layer(page, 'monsters').uncheck(); await layer(page, 'hidden').uncheck();
  expect(await pixels(b)).toBe(players);
  await page.setViewportSize({ width: 390, height: 700 }); await expect(async () => list.scrollIntoViewIfNeeded({ timeout: 1000 })).toPass({ timeout: 10000 }); await page.screenshot({ path: 'test-results/shots/layers-list-phone.png' });
  expect(await page.locator('#tabledrawer').evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 }); await expect(async () => list.scrollIntoViewIfNeeded({ timeout: 1000 })).toPass({ timeout: 10000 }); await page.screenshot({ path: 'test-results/shots/layers-list-desk.png' });
  await page.setViewportSize(b.viewportSize());
  // taps on the squares of the switched-off monsters select, move and remove nothing
  await closeSheet(page);
  const tap = async (x, y) => canvas(page).click(await on(canvas(page), { x: x * 40 + 20, y: y * 40 + 20 })), status = page.locator('#tabledrawer .mapstatus');
  await tap(5, 2); await expect(status).toContainText('a layer you switched off'); await expect(status).not.toContainText('Tap a destination');
  await tap(8, 8); await expect(status).toContainText('Lurker is there'); await expect(page.getByRole('button', { name: 'Show to players' })).toHaveCount(0);
  await tool(page, 'who'); await page.locator('#tabledrawer [data-editmap]').getByRole('button', { name: 'Take off' }).click(); await tap(5, 2); await expect(page.locator('#tabledrawer .ehint')).toContainText('a layer you switched off');
  await done(page);
  expect(await mapLen(page)).toBe(ops + 2);   // none of this became an op: only edit mode's pause and go-on (PD-458)
  await closeSheet(page); await see(page, 'party'); await same(page, b);   // the party's view ignores the DM's layers
  await see(page, 'dm');
  expect((await page.evaluate(() => window.__wire.join('\n'))).match(/layer|monsters|pd\.table/i)).toBeNull();
  expect(await mapLen(page)).toBe(ops + 2);
  // kept on this device through a reload
  await page.reload(); await page.waitForFunction(() => window.__pd && window.__pd.bag);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('md.table.layers')).sort())).toEqual(['hidden', 'monsters']);
  if (!(await canvas(page).isVisible())) await page.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable(true)));
  await openMore(page, 'shown'); await expect(page.getByRole('button', { name: 'Layers (2 off)' })).toBeVisible({ timeout: 15000 });
});
