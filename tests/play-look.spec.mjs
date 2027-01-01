// PD-476: the new game's look on play.html: the start screen and Continue, each menu choice, the scene screen, characters and the sheet, the desktop map, narrow phones, the way back.
import { test, expect } from './helpers/app.mjs';
import { until, openSheet, closeSheet, justMe, createMap } from './helpers/table.mjs';

const PLAY = '/index.html?tablenet=loopback&libs=local';
const SIZES = [[390, 700], [320, 640], [1280, 800]];
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const start = p => p.locator('#tabledrawer .startscreen');
const roll = p => p.locator('#tabledrawer [data-key="sceneroll"]');
/** Look at a screen at each size: a picture, and nothing sideways. `text` holds the parts whose text must be 14 px or more and buttons 44 px. */
async function look(p, name, text) {
  for (const [w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
    await p.screenshot({ path: `test-results/shots/pd476-${name}-${w}x${h}.png` });
    expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#tabledrawer, #charlist, .startscreen, .sbody')].filter(n => n.offsetParent || n.id === 'tabledrawer').map(n => n.scrollWidth - n.clientWidth))), `${name} ${w} sideways`).toBeLessThanOrEqual(1);
  }
  await p.setViewportSize({ width: 390, height: 700 });
  if (text) expect(await p.evaluate(sel => {
    const bad = [];
    for (const root of document.querySelectorAll(sel)) for (const n of [root, ...root.querySelectorAll('*')]) {
      if (!n.getClientRects().length || n.closest('svg, [hidden]')) continue;
      const own = [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
      if (own && parseFloat(getComputedStyle(n).fontSize) < 14) bad.push(`text ${n.tagName}.${n.className} ${n.textContent.slice(0, 20)}`);
      if (n.tagName === 'BUTTON' && !n.matches('.ch-pip, .ch-dpip') && n.getBoundingClientRect().height < 43.5) bad.push(`target ${n.className} ${n.textContent.slice(0, 20)}`);
    }
    return bad.slice(0, 12);
  }, text), name).toEqual([]);
}

test('the start screen: each choice asks for what it needs, once; a game with friends goes on to the party', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY); await ready(page);
  const name = await page.evaluate(async () => (await import('./src/game/boot.js')).GAME_NAME);
  expect(await page.title()).toBe(name); await expect(start(page).locator('h1')).toHaveText(name);
  await expect(start(page).getByRole('button')).toHaveText([/Get doomed already!/, /New game/, /Join a game/, /Characters/, /Saved games/, 'How to play', 'The Book', 'About']);
  await expect(page.locator('#tabledrawer input[placeholder="Your name"]')).toBeHidden();   // no second Table box under the menu
  await expect(page.locator('#tabledrawer .lanbox')).toBeHidden();
  await page.evaluate(() => document.fonts.ready); expect(await page.evaluate(() => document.fonts.check('600 40px "Grenze Gotisch"'))).toBe(true);
  await look(page, 'start', '.startscreen');
  await start(page).getByRole('button', { name: /Join a game/ }).click();
  const join = page.locator('.gt.modal-back'); await expect(join.locator('input[placeholder="Your name"]')).toHaveCount(1); await join.getByRole('button', { name: 'Cancel' }).click(); await expect(start(page)).toBeVisible();
  await start(page).getByRole('button', { name: /New game/ }).click();
  const ask = page.locator('.gflow'); await ask.getByRole('button', { name: /With friends/ }).click(); await expect(ask.getByLabel('Your name')).toHaveCount(1); await expect(ask.getByLabel('LAN address for invite links')).toBeVisible();   // the tests are on localhost
  await look(page, 'newtable', '.gflow'); await ask.getByLabel('Your name').fill('Dana'); await ask.getByRole('button', { name: 'Next: invite friends' }).click();
  await expect(page.locator('.gt.modal-back')).toContainText('Add players'); await page.locator('.gt.modal-back').getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('#tabledrawer .pscreen')).toBeVisible(); await expect(page.locator('.gt.modal-back')).toHaveCount(0);
  expect(await page.evaluate(() => window.__pdTable.view().members[0].name)).toBe('Dana');
});

test('Just me goes by the party to the scene; Continue shows what is stored and resumes it; a way back on every screen', async ({ app, page, context }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY + '&seed=5'); await ready(page);
  await start(page).getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  const crew = page.locator('#tabledrawer .pscreen'); await crew.locator('[data-fill]').click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  await crew.getByRole('button', { name: 'Next: set the scene' }).click();
  const card = roll(page); await expect(card).toBeVisible(); const back = page.locator('#tabledrawer .hsheet .sx'); await expect(back).toBeInViewport();
  await card.locator('[data-rollall]').click(); await expect(card.locator('[data-rollall]')).toHaveText('Roll all again');
  await expect(card.locator('h1')).not.toHaveText('Roll the scene'); await expect(card.locator('.scenerow[data-scenerow]')).toHaveCount(7); await expect(card.locator('[data-begin]')).toBeInViewport();
  for (const [id, n] of Object.entries({ place: 5, layout: 4, time: 2, weather: 1, trouble: 8, prize: 1 })) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  await expect(page.locator('#tabledrawer .hsheet .sback')).toBeHidden();
  await page.evaluate(() => { document.querySelector('#tabledrawer .sbody').scrollTop = 0; });
  await look(page, 'scene', '[data-key=sceneroll]');
  await card.locator('[data-begin]').click(); await until(page, () => !!window.__pdTable.view().game.enc);
  await expect(card).toBeHidden();
  const label = await page.evaluate(() => window.__pdTable.view().game.map.label);
  await look(page, 'table');
  // the way back from the table is in its menu
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-tostart]').click();
  const cont = start(page).getByRole('button', { name: /Continue/ }); await expect(cont).toContainText('Continue: ' + label); await expect(cont.locator('small.where')).not.toHaveText(''); await expect(cont.locator('small.names')).not.toHaveText('');
  // while the start screen is up, a Just me game waits: a step already under way ends, then nothing more
  await page.waitForTimeout(2500); const n = await page.evaluate(() => window.__pdTable.ops.size); await page.waitForTimeout(2500); expect(await page.evaluate(() => window.__pdTable.ops.size)).toBe(n);
  await look(page, 'start-continue', '.startscreen');
  await start(page).getByRole('button', { name: /Characters/ }).click(); await expect(page.locator('#charback')).toBeInViewport(); await expect(page.locator('#charback')).toHaveText('Start'); await page.locator('#charback').click();
  // another visit starts here, and Continue goes back to the same table
  const two = await context.newPage(); await page.close(); await two.setViewportSize({ width: 390, height: 700 }); await two.goto(PLAY); await ready(two);
  await expect(start(two).getByRole('button', { name: /Continue/ })).toContainText(label);
  await start(two).getByRole('button', { name: /Continue/ }).click(); await expect(start(two)).toBeHidden();
  await expect(two.locator('#tabledrawer canvas[data-map]')).toBeVisible(); await expect(two.locator('#tabledrawer [data-menubtn]')).toBeInViewport();
  // a reload goes back to where one was
  await two.reload(); await ready(two); await expect(two.locator('#tabledrawer canvas[data-map]')).toBeVisible(); await expect(start(two)).toBeHidden();
  // a desktop: the map fills the left, turn, party and log stand on the right
  await two.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => two.evaluate(() => { const c = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(), b = document.querySelector('#tabledrawer .hmap').getBoundingClientRect(); return Math.max(c.width / b.width, c.height / b.height); }), { timeout: 15000 }).toBeGreaterThan(.85);
  const at = await two.evaluate(() => Object.fromEntries(['.hbrand', '.hmap', '.htop', '.hrowslot', '.hlog'].map(s => { const r = document.querySelector('#tabledrawer ' + s).getBoundingClientRect(); return [s, [Math.round(r.left), Math.round(r.width), Math.round(r.height)]]; })));
  expect(at['.hmap'][1]).toBe(900); for (const s of ['.htop', '.hrowslot', '.hlog']) expect(at[s][0], s).toBeGreaterThanOrEqual(900); expect(at['.hlog'][2]).toBeGreaterThan(200);
  await two.screenshot({ path: 'test-results/shots/pd476-desktop-1280x800.png' });
  await two.locator('#tabledrawer .hbrand').click(); await expect(start(two).getByRole('button', { name: /Continue/ })).toBeVisible();
});

test('My characters and the sheet', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY + '&seed=3'); await ready(page);
  await page.evaluate(async () => { const pd = window.__pd; const mk = (name, cls, more) => { const id = pd.charOps.create(name); pd.charOps.edit(id, { species: 'Human', class: cls, level: 1, hitDie: 10, hp: { max: 20, cur: 20 }, ...more }); return id; };
    mk('Mabel', 'Barbarian', { death: { s: 0, f: 3 } }); mk('Thorn Ironbrow', 'Fighter', { xp: 900, stats: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 } }); await pd.randomCharacter({ class: 'Cleric', level: 3 }); pd.save(); });
  await start(page).getByRole('button', { name: /Characters/ }).click();
  const rows = page.locator('#charlist .ch-card'); await expect(rows).toHaveCount(3); await expect(rows.last()).toContainText('Mabel ('); await expect(rows.last()).toHaveClass(/fallen/);
  await expect(rows.first()).toContainText('Level up'); await expect(page.locator('#charpanelsub')).toHaveText('2 living, 1 fallen');
  await look(page, 'characters', '#charpanel');
  await page.getByRole('button', { name: 'Random' }).click(); await expect(rows).toHaveCount(4);
  await rows.filter({ hasText: 'Thorn' }).click();
  const head = page.locator('#charlist .shd-body'); await expect(head.locator('.abs > div')).toHaveCount(6); await expect(head).toContainText('Second Wind'); await expect(page.locator('#charpanelsub')).toHaveText('Human Fighter 1'); await expect(page.locator('#charback')).toBeInViewport();
  await head.locator('.atk button').first().click(); await expect(page.locator('#playroll .tot')).toHaveText(/^\d+$/);
  await head.getByRole('button', { name: /^Second Wind 1 of 1: available/ }).click(); await expect(head.getByRole('button', { name: /^Second Wind 1 of 1: spent/ })).toBeVisible();
  await look(page, 'sheet', '#charpanel .cphead, #charpanel .shd');
  await page.locator('#charlist .ch-row.go').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/pd476-sheet-below-390x700.png' });
});

// Owner, 2026-12-23: "Edit the map shows all editor controls in the sidebar, not the main area on desktop."
test('editing the map on a desktop takes the main area', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto(PLAY + '&seed=5'); await ready(page);
  await start(page).getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  const crew = page.locator('#tabledrawer .pscreen'); await crew.locator('[data-fill]').click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4); await crew.getByRole('button', { name: 'Next: set the scene' }).click(); await page.locator('[data-rollall]').click();
  await expect(page.locator('[data-begin]')).toBeEnabled({ timeout: 15000 }); await page.locator('[data-begin]').click(); await expect(page.locator('#tabledrawer canvas[data-map]')).toBeVisible({ timeout: 15000 });
  // editing the map there: the tools in a band above the map, which keeps the main area; the whole-map panel stands on the right and does not cover it
  await page.locator('#tabledrawer [data-menubtn]').first().click(); await page.locator('#tabledrawer [data-go="maptools"]').click(); await page.getByRole('button', { name: 'Edit the map' }).click();
  const area = s => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }, '#tabledrawer [data-editmap] ' + s);   // found and measured in one go: a redraw swaps the element
  await expect(page.locator('#tabledrawer [data-editmap]')).toBeVisible(); await expect.poll(async () => { const b = await area('.emap'); return [b[0], b[2]]; }).toEqual([0, 1280]); const [, t, , h] = await area('.emap');   // polled: a redraw swaps the element, and one just taken out measures 0
  expect(h).toBeGreaterThan(600); for (const s of ['.etools', '.epal']) { const b = await area(s); expect(b[1] + b[3], s).toBeLessThanOrEqual(t + 1); }
  await expect.poll(() => page.evaluate(() => { const c = document.querySelector('[data-editmap] canvas').getBoundingClientRect(), b = document.querySelector('[data-editmap] .emap').getBoundingClientRect(); return c.right > b.left + 200 && c.bottom > b.top + 200 && c.left < b.right - 200; })).toBe(true);
  await page.locator('[data-tool="whole"]').click(); await expect.poll(() => area('.esheet')).toEqual([900, 0, 380, 800]); await page.screenshot({ path: 'test-results/shots/edit-desktop-1280x800.png' });
  await page.locator('.esheet [aria-label="Close"]').click(); await page.locator('[data-editmap] .done').click(); await expect(page.locator('#tabledrawer [data-editmap]')).toHaveCount(0);
});

test('MD-216 on a desktop: the side panel drags wider and narrower within its limits, by mouse and by keys, is kept over a reload, and a phone has none of it', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY); await ready(page); const grip = page.locator('#tabledrawer .tdgrip'); await expect(grip).toBeHidden();
  await justMe(page); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map); await expect(grip).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 }); await expect(grip).toBeVisible();
  const at = () => page.evaluate(() => { const w = s => Math.round(document.querySelector('#tabledrawer ' + s).getBoundingClientRect().width), c = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(), m = document.querySelector('#tabledrawer .hmap').getBoundingClientRect(); return { side: w('.htop'), map: w('.hmap'), whole: c.width <= m.width + 1 && c.height <= m.height + 1, sideways: document.documentElement.scrollWidth > innerWidth }; }), drag = async dx => { const r = await grip.boundingBox(), x = r.x + r.width / 2; await page.mouse.move(x, 600); await page.mouse.down(); await page.mouse.move(x + dx / 2, 600); await page.mouse.move(x + dx, 600); await page.mouse.up(); };
  await expect.poll(at).toEqual({ side: 380, map: 900, whole: true, sideways: false });
  await drag(-170); await expect.poll(at).toEqual({ side: 550, map: 730, whole: true, sideways: false }); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/side-550.png` });
  await openSheet(page, 'menu'); expect(Math.round((await page.locator('#tabledrawer .hsheet').boundingBox()).width)).toBe(550); await closeSheet(page);
  await page.reload(); await ready(page); await expect.poll(async () => (await at()).side).toBe(550);
  await drag(-900); await expect.poll(async () => (await at()).map).toBe(420); await page.setViewportSize({ width: 1000, height: 700 }); await expect.poll(at).toMatchObject({ side: 580, map: 420, sideways: false }); await page.setViewportSize({ width: 1280, height: 800 });
  await drag(900); await expect.poll(at).toMatchObject({ side: 320, map: 960, whole: true, sideways: false }); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/side-320.png` });
  await grip.focus(); await page.keyboard.press('ArrowLeft'); await expect.poll(async () => (await at()).side).toBe(360); await grip.dblclick({ position: { x: 5, y: 600 } }); await expect.poll(async () => (await at()).side).toBe(380);
});
