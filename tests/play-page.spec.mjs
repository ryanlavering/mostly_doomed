// PD-475: the table on its own page, play.html, without the 3D code; one bag and one table between it and Pretty Dice.
import { test, expect } from './helpers/app.mjs';
import { HOST_MEMBERS } from '../src/table/host.js';
import { openSheet, closeSheet, until, createMap } from './helpers/table.mjs';

const PLAY = '/play.html?tablenet=loopback';
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const shot = async (p, name) => { for (const [w, h] of [[390, 700], [1280, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await p.screenshot({ path: `test-results/shots/pd475-${name}-${w}x${h}.png` });
  expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#tabledrawer, #charlist')].map(n => n.scrollWidth - n.clientWidth))), `${name} ${w} sideways`).toBeLessThanOrEqual(1); }
  await p.setViewportSize({ width: 390, height: 700 }); };
const stored = p => p.evaluate(() => JSON.parse(localStorage.getItem('prettydice.bag.v1')));
const start = page => page.locator('#tabledrawer .startmenu');
/* the game page's way into a solo game (docs/design/first-settling.md): New game, Just me, which opens the party screen */
const newSolo = async page => { await start(page).getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click(); await expect(page.locator('#tabledrawer .pscreen')).toBeVisible(); };
const hurt = (p, name, n) => p.evaluate(([name, n]) => { const pd = window.__pd, c = pd.charOps.list().find(x => x.name === name); pd.charOps.edit(c.id, { hp: { max: 20, cur: n } }); pd.save(); }, [name, n]);
const hpOf = (p, name) => p.evaluate(name => { const c = window.__pd.bag.characters.find(x => x.name === name); return c && c.hp && c.hp.cur; }, name);
const make = (p, name) => p.evaluate(name => { const pd = window.__pd, id = pd.charOps.create(name); pd.charOps.edit(id, { class: 'Fighter', level: 1, hitDie: 10, hp: { max: 20, cur: 20 } }); pd.save(); return id; }, name);
/* a second device in one browser context: its own stored bag and table */
const otherDevice = page => page.addInitScript(() => { const S = Storage.prototype, m = k => /^(prettydice|game_table)/.test(k) ? 'dev2:' + k : k; for (const f of ['getItem', 'setItem', 'removeItem']) { const real = S[f]; S[f] = function (k, ...a) { return real.call(this, this === localStorage ? m(String(k)) : k, ...a); }; } });

test('play.html gives the table every host member, and asks for nothing 3D', async ({ app, page }) => {
  const asked = []; page.on('request', r => asked.push(r.url()));
  await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY + '&seed=3'); await ready(page);
  const missing = await page.evaluate(names => names.filter(k => window.__pd[k] === undefined), Object.keys(HOST_MEMBERS));
  expect(missing).toEqual([]);
  expect(await page.evaluate(names => names.filter(k => k !== 'bag' && k !== 'charOps' && typeof window.__pd[k] !== 'function'), Object.keys(HOST_MEMBERS))).toEqual([]);
  await expect(start(page).getByRole('button')).toHaveText([/New game/, /Join a game/, /Characters/]);
  await expect(page.locator('#tabledrawer [aria-label^="Close the table"]')).toHaveCount(0);
  await shot(page, 'start');
  await page.setViewportSize({ width: 1280, height: 800 }); const off = await start(page).evaluate(n => { const r = n.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - innerWidth / 2); }); expect(off).toBeLessThan(2); await page.setViewportSize({ width: 390, height: 700 });
  await start(page).getByRole('button', { name: /Characters/ }).click(); await expect(page.locator('#charback')).toBeInViewport();
  await page.evaluate(() => window.__pd.randomCharacter({ class: 'Wizard', level: 3 })); await page.locator('#charback').click(); await start(page).getByRole('button', { name: /Characters/ }).click();
  await shot(page, 'characters-list');
  await page.locator('#charlist .ch-card').first().click(); await expect(page.locator('#charback')).toBeInViewport(); await shot(page, 'sheet');
  // a row tapped on the sheet is rolled here, and logged as in Pretty Dice
  await page.locator('#charlist .ch-row.go').first().click(); await expect(page.locator('#playroll')).toBeVisible(); await shot(page, 'sheet-roll');
  const e = await page.evaluate(() => window.__pd.bag.log.at(-1)); expect(e.character).toBeTruthy(); expect(e.quick).toBe(true); expect(e.total).toMatch(/^\d+$/);
  await page.locator('#charback').click(); await expect(page.locator('#charpanel')).toBeHidden();
  await newSolo(page); await until(page, () => window.__pdTable.view().ready);
  const bad = asked.filter(u => /three|cannon|\/src\/main\.js|\/src\/sound|\/sounds\/|\/games\/|\/src\/story/i.test(u));
  expect(bad).toEqual([]);
});

test('one bag: a design made in Pretty Dice survives play.html, and a character changed on one page shows on the other', async ({ app, page, context }) => {
  await app.open({ query: 'tablenet=loopback' });
  await make(page, 'Mira'); await page.evaluate(() => { const pd = window.__pd; pd.setOps.saveCurrent('Keep me'); pd.save(); });
  const before = await stored(page); expect(before.designs.length).toBeGreaterThan(0); expect(before.sets.map(s => s.name)).toContain('Keep me');
  const b = await context.newPage(); const errs = []; b.on('pageerror', e => errs.push(String(e))); await b.goto(PLAY); await ready(b);
  await hurt(b, 'Mira', 7); await make(b, 'Orla');
  await b.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 0, rows: [{ name: 'Orc', total: 9, kind: 'npc' }] }; window.__pd.saveMap('Cellar', { enc: '10x10:100o', unrevealed: [], secret: [] }); });
  const after = await stored(b);
  for (const k of ['designs', 'sets', 'pending', 'draft', 'jail', 'name']) expect(after[k], k).toEqual(before[k]);
  expect(after.active.design).toBe(before.active.design);
  await expect.poll(() => hpOf(page, 'Mira')).toBe(7); await expect.poll(() => hpOf(page, 'Orla')).toBe(20);
  expect(await page.evaluate(() => [window.__pd.bag.init.rows[0].name, window.__pd.savedMaps()[0].name])).toEqual(['Orc', 'Cellar']);
  await page.evaluate(() => window.__pd.save()); expect((await stored(page)).characters.map(c => c.name)).toEqual(['Mira', 'Orla']);   // Pretty Dice's next save keeps them
  await hurt(page, 'Orla', 3); await expect.poll(() => hpOf(b, 'Orla')).toBe(3);
  // while somebody types on the sheet, it waits
  await b.evaluate(() => window.__pd.showSheet(window.__pd.bag.characters[0].id, 'edit'));
  const box = b.locator('#charlist input[type=text], #charlist input:not([type])').first(); await box.focus();
  await hurt(page, 'Orla', 11); await b.waitForTimeout(300); expect(await hpOf(b, 'Orla')).toBe(3);
  await box.blur(); await expect.poll(() => hpOf(b, 'Orla')).toBe(11);
  expect(errs).toEqual([]);
});

test('a first visit on play.html: the characters are still there in Pretty Dice', async ({ app, page }) => {
  await page.goto(PLAY); await ready(page); await make(page, 'Nim');
  await app.open(); expect(await page.evaluate(() => window.__pd.bag.characters.map(c => c.name))).toEqual(['Nim']);
  expect(await page.evaluate(() => window.__pd.bag.designs.length)).toBe(1);
});

test('one table per device: the other page says where it is and takes it over', async ({ app, page, context }) => {
  await app.open({ query: 'tablenet=loopback&onetable' }); await app.nav.toPlay(); await page.click('#partybtn');
  await start(page).getByRole('button', { name: /Just me/ }).click(); await until(page, () => window.__pdTable.view().ready);
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'slow' }));
  const b = await context.newPage(); const errs = []; b.on('pageerror', e => errs.push(String(e))); await b.setViewportSize({ width: 390, height: 700 }); await b.goto(PLAY + '&onetable'); await ready(b);
  const away = b.locator('#tabledrawer [data-away]'); await expect(away).toContainText('open in another window'); await expect(start(b)).toBeHidden();
  await until(b, () => !window.__pdTable.active); expect(await page.evaluate(() => window.__pdTable.active)).toBe(true);
  await shot(b, 'elsewhere');
  await away.getByRole('button', { name: 'Use the table here' }).click(); await until(b, () => window.__pdTable.view().ready && window.__pdTable.view().game.mode.pace === 'slow');
  await expect(away).toHaveCount(0); await expect(page.locator('#tabledrawer [data-away]')).toBeVisible(); await until(page, () => !window.__pdTable.active);
  await page.locator('#tabledrawer [data-away]').getByRole('button').click(); await until(page, () => window.__pdTable.view().ready); await expect(away).toBeVisible();
  expect(errs).toEqual([]);
});

test('a solo adventure on a phone, start to end, with a reload in the middle', async ({ app, page }) => {
  test.setTimeout(360000); await page.setViewportSize({ width: 390, height: 700 }); await page.goto(PLAY + '&seed=11'); await ready(page);
  await newSolo(page);
  await page.locator('#tabledrawer .pscreen').getByRole('button', { name: 'Fill with random heroes' }).click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  await page.locator('#tabledrawer .pscreen').getByRole('button', { name: 'Next: set the scene' }).click();
  await page.locator('#tabledrawer [data-key="sceneroll"]').getByRole('button', { name: 'Open the table' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'fast' }));
  const card = page.locator('#tabledrawer [data-key="sceneroll"]');
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await expect(card).toBeVisible();
  await card.locator('[data-rollall]').click(); await expect(card.locator('[data-rollall]')).toHaveText('Roll all again', { timeout: 15000 });
  for (const [id, n] of Object.entries({ place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 })) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  await card.locator('select[aria-label="Who decides"]').selectOption('auto');
  await card.locator('[data-begin]').click();
  // watching: the bots explore until somebody is seen, then the fight starts by itself
  let last = '', still = Date.now();
  for (;;) { const st = await page.evaluate(() => { const t = window.__pdTable, g = t.view().game; return { n: t.ops.size, phase: g.enc && g.enc.phase, pos: g.pos, log: window.__pd.bag.log.slice(-4).map(e => e.label || e.set), now: (document.querySelector('#tabledrawer [data-now]') || {}).textContent }; });
    if (st.phase === 'combat') break; if (st.n + st.phase !== last) { last = st.n + st.phase; still = Date.now(); }
    expect(Date.now() - still, 'stuck: ' + JSON.stringify(st)).toBeLessThan(25000); await page.waitForTimeout(400); }
  await shot(page, 'fight');
  await page.reload(); await ready(page); await until(page, () => window.__pdTable.view().ready && !!window.__pdTable.view().game.enc && Object.keys(window.__pdTable.view().game.cards).length === 4);
  expect(await page.evaluate(() => window.__pd.bag.characters.length)).toBe(4);
  // the bots fight on by themselves; then whatever still stands runs, and the fight is over
  await expect.poll(() => page.evaluate(() => window.__pd.bag.log.filter(e => e.character).length), { timeout: 60000 }).toBeGreaterThan(1);
  expect(await page.evaluate(() => window.__pdTable.view().game.combats)).toBeGreaterThanOrEqual(1);   // not the round: a won fight sets it back to 0, and four bots can beat one bandit before this line
  await expect.poll(() => page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.phase === 'combat') for (const k of e.order.filter(k => k[0] === 'm' && !e.down[k])) t.submit('g/down', { key: k, fled: true }); return !!document.querySelector('#tabledrawer [data-key="sceneroll"]'); }), { timeout: 150000 }).toBe(true);   // the walk to two more hidden monsters took up to 62 s in 20 tables
  await expect.poll(() => page.evaluate(() => !window.__pdTable.view().game.award && window.__pd.charOps.list().some(c => c.xp > 0)), { timeout: 30000 }).toBe(true);
  // wrap up: rest, level up in the characters panel, and back
  const lead = await page.evaluate(() => { const o = window.__pd.charOps, c = o.list().find(x => !(x.death && x.death.dead)); o.edit(c.id, { xp: 2700 }); window.__pd.save(); return c.id; });
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Wrap up', exact: true }).click();
  const wrap = page.locator('#tabledrawer [data-sheet="wrap"]'); await expect(wrap).toBeVisible(); await shot(page, 'wrap');
  await wrap.getByRole('button', { name: /^Level up / }).first().click(); await expect(page.locator('#charpanel')).toBeVisible(); await expect(page.locator('#charback')).toHaveAccessibleName('Back to the table'); await shot(page, 'levelup');
  await page.evaluate(() => { const b = [...document.querySelectorAll('#charlist button')].find(x => x.textContent.startsWith('Roll the d')); if (b) b.click(); });
  await expect(page.locator('#charlist')).not.toContainText('mat');
  await expect(page.locator('#chlvapply')).toBeEnabled(); await page.locator('#chlvapply').click(); await expect.poll(() => page.evaluate(() => Math.max(...window.__pd.charOps.list().map(c => c.level || 1)))).toBeGreaterThanOrEqual(2);
  await page.locator('#charback').click(); await expect(page.locator('#charpanel')).toBeHidden(); await expect(page.locator('#tabledrawer')).toBeVisible();
  await expect(page.locator('#tableback')).toHaveCount(0);
  // leave, and come back after a reload
  const n = await page.evaluate(() => window.__pd.bag.characters.length);
  await page.reload(); await ready(page); await until(page, () => window.__pdTable.view().ready);
  expect(await page.evaluate(() => window.__pd.bag.characters.length)).toBe(n);
  expect(await page.evaluate(id => window.__pd.bag.characters.find(c => c.id === id).level, lead)).toBeGreaterThanOrEqual(1);
  await openSheet(page, 'people'); await page.locator('#tabledrawer').getByRole('button', { name: 'Leave', exact: true }).click(); await page.locator('.gt.modal-back').getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(start(page)).toBeVisible({ timeout: 10000 });
});

test('two devices: one on play.html, one in Pretty Dice', async ({ app, page, context }) => {
  test.setTimeout(150000); await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage(); const errs = []; b.on('pageerror', e => errs.push(String(e))); await otherDevice(b); await b.setViewportSize({ width: 390, height: 700 }); await b.goto(PLAY); await ready(b);
  const id = await make(b, 'Thorn'); await b.evaluate(async ([m, id]) => { localStorage.setItem('pd.table.cid', id); const t = window.__pdTable; t.meta = m; await t.enter(); }, [meta, id]);
  await until(b, () => window.__pdTable.view().ready); await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' }));
  await until(page, () => window.__pdTable.view().members.length === 2);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await b.evaluate(id => window.__pd.rollAttack(id, 'init'), id);
  await until(page, () => window.__pdTable.view().game.feed.some(r => /Thorn/.test(r.label || '')));
  await expect(b.locator('#playroll')).toBeHidden(); await expect(b.locator('#undotoast')).toBeHidden();   // a roll made for the table is in its log, not over the board
  await hurt(b, 'Thorn', 4); await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn' && c.card.hp.cur === 4));
  expect(await page.evaluate(() => window.__pd.bag.characters.some(c => c.name === 'Thorn'))).toBe(false);   // two devices, two bags
  await shot(b, 'player');
  expect(errs).toEqual([]);
});
