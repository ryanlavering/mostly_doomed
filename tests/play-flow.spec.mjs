// New game and party (docs/design/first-settling.md, lane B): every path to a new game, a new scene and a changed party, at 390 px; then the screens at 320, 390 and 1280.
import { test, expect } from './helpers/app.mjs';
import { until, openSheet, closeSheet, ownStorage } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';

const PLAY = '/index.html?tablenet=loopback&libs=local';
const SCENE = { place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 };
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const open = async (p, query = '&seed=7', w = 390, h = 780) => { await p.setViewportSize({ width: w, height: h }); await p.goto(PLAY + query); await ready(p); };
const startScreen = p => p.locator('#tabledrawer .startscreen');
const over = p => p.locator('.gflow');
const party = p => p.locator('#tabledrawer .pscreen');
const head = p => p.locator('#tabledrawer .hsheet .shead');
const back = p => head(p).locator('.sx');
const scene = p => p.locator('#tabledrawer [data-key="sceneroll"]');
const member = (p, name) => party(p).locator(`.chc[data-card="${name}"]`);
const cards = p => p.evaluate(() => Object.entries(window.__pdTable.view().game.cards).filter(([, c]) => !c.away).map(([uid, c]) => ({ uid, cid: c.card.cid, name: c.card.name, bot: !!c.bot, hp: c.card.hp && c.card.hp.cur })));
const names = async p => (await cards(p)).map(c => c.name).sort();
const count = (p, n) => until(p, n => Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).length === n, n);
const make = (p, name, more = {}) => p.evaluate(([name, more]) => { const pd = window.__pd, id = pd.charOps.create(name, more.system); pd.charOps.edit(id, { species: 'Human', class: 'Fighter', level: 1, hitDie: 10, hp: { max: 12, cur: 12 }, ...more, system: undefined, ...(more.system ? { system: more.system } : {}) }); pd.save(); return id; }, [name, more]);

/** Start screen → New game → Just me: the party screen, step 2. */
async function newSolo(p) {
  await startScreen(p).getByRole('button', { name: /New game/ }).click();
  await over(p).getByRole('button', { name: /Just me/ }).click();
  await expect(party(p)).toBeVisible(); await expect(head(p)).toContainText('Party'); await expect(head(p).locator('h2')).toHaveAttribute('data-sub', 'New game, step 2 of 3');
}
async function toScene(p) { await party(p).getByRole('button', { name: 'Next: set the scene' }).click(); await expect(scene(p)).toBeVisible(); }
async function begin(p, quiet) {
  for (const [id, n] of Object.entries(SCENE)) await scene(p).locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  if (quiet) await scene(p).locator('[data-scenerow="trouble"] select').selectOption({ label: 'Quiet' });   // no fight begins before the test holds the game
  await scene(p).locator('[data-begin]').click(); await until(p, () => !!window.__pdTable.view().game.enc && !!window.__pdTable.view().game.map);
}
/** A game on its way: a full party of random heroes on a map. */
async function playing(p, query, quiet) {
  await open(p, query); await newSolo(p); await party(p).getByRole('button', { name: 'Fill with random heroes' }).click(); await count(p, 4);
  await toScene(p); await begin(p, quiet); await until(p, () => Object.keys(window.__pdTable.view().game.pos).filter(k => k[0] === 'c').length === 4);
}
/** A monster beside the party, initiative rolled, and everything held still. */
async function fight(p) {
  await p.evaluate(() => {
    const t = window.__pdTable; t.submit('g/pause', { on: true });
    if (t.view().game.enc.phase !== 'combat') {
      const at = Object.entries(t.view().game.pos).find(([k]) => k[0] === 'c')[1];
      for (let r = 1; r < 6 && !t.view().game.pos['m:Ogre']; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (!t.view().game.pos['m:Ogre']) t.submit('g/place', { key: 'm:Ogre', x: at.x + dx, y: at.y + dy });
      const g = t.view().game; t.submit('g/init', { rolls: Object.keys(g.pos).map((key, i) => ({ key, total: 20 - i })) });
    }
  });
  await until(p, () => window.__pdTable.view().game.enc.phase === 'combat');
}
const toStart = async p => { await openSheet(p, 'menu'); await p.locator('#tabledrawer [data-tostart]').click(); await expect(startScreen(p)).toBeVisible(); };
const sheetDead = (p, cid) => p.evaluate(cid => { const c = window.__pd.bag.characters.find(x => x.id === cid); return !!(c && c.death && c.death.f >= 3); }, cid);

/** Nothing runs off sideways; what can be tapped on the new screens is 44 px or more and its text 14 px or more. */
async function look(p, name, sel, sizes = [[320, 640], [1280, 800], [390, 780]]) {
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
    const bad = await p.evaluate(sel => {
      const out = [], wide = Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#tabledrawer, .startscreen, .sbody, .gflow')].filter(n => n.getClientRects().length).map(n => n.scrollWidth - n.clientWidth));
      if (wide > 1) out.push('sideways ' + wide);
      for (const root of document.querySelectorAll(sel)) for (const n of [root, ...root.querySelectorAll('*')]) {
        if (!n.getClientRects().length || n.closest('svg, [hidden], details:not([open]) > :not(summary)')) continue;
        if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14 && parseFloat(getComputedStyle(n).fontSize) > 0) out.push(`text ${n.tagName}.${n.className} ${n.textContent.slice(0, 20)}`);
        if (n.matches('button, select, summary, input:not([type=checkbox])')) { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) out.push(`target ${n.className} ${n.textContent.slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`); if (r.right > innerWidth + 1 || r.left < -1) out.push('off ' + n.textContent.slice(0, 20)); }
      }
      return out.slice(0, 12);
    }, sel);
    expect(bad, `${name} ${w}`).toEqual([]);
    await p.screenshot({ path: `test-results/shots/flow-${name}-${w}x${h}.png` });
  }
}

test('@quick only characters of the table\'s rule set can join, and the rules are set once', () => {
  let n = 0; const ctx = { host: 'dm', isActive: () => true }, red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, ctx);
  const card = (cid, rules) => ({ cid, name: cid, ...(rules ? { rules } : {}) });
  const old = game.init(); expect('rules' in old).toBe(false);   // a stored table that says nothing
  expect(Object.keys(red(old, 'g/seat', { card: card('a') }).cards)).toHaveLength(1); expect(red(old, 'g/seat', { card: card('t', 'toy') })).toBe(old);
  expect(red(old, 'g/rules', { id: 'toy' }, 'someone')).toBe(old);
  const toy = red(old, 'g/rules', { id: 'toy' }); expect(toy.rules).toBe('toy'); expect(red(toy, 'g/rules', { id: '5e' })).toBe(toy);
  for (const [k, d, a] of [['g/seat', { card: card('a') }], ['g/card', { card: card('a') }, 'p'], ['g/share', { card: card('a') }, 'p']]) expect(red(toy, k, d, a), k).toBe(toy);
  const sat = red(toy, 'g/seat', { card: card('t', 'toy') }); expect(Object.values(sat.cards)[0].card.rules).toBe('toy');
  expect(red(red(old, 'g/seat', { card: card('a') }), 'g/rules', { id: 'toy' }).rules).toBeUndefined();   // somebody is in it
});

test('New game: who plays, the party, the scene; Back loses nothing; a reload keeps the step', async ({ app, page }) => {
  test.setTimeout(150000); await open(page);
  await expect(startScreen(page).getByRole('button')).toHaveText([/Get doomed already!/, /New game/, /Join a game/, /Characters/, /Saved games/, 'How to play', 'The Book', 'About']);
  await look(page, 'start-first', '.startscreen');
  await startScreen(page).getByRole('button', { name: /New game/ }).click();
  await expect(over(page).locator('.gfhead')).toContainText('Who plays?'); await expect(over(page).getByLabel('Rules')).toHaveValue('5e');   // MD-127: two rule sets, 5e unless somebody asks
  await look(page, 'who', '.gflow');
  await over(page).getByRole('button', { name: /With friends/ }).click(); await expect(over(page).getByLabel('Your name')).toBeVisible(); await look(page, 'who-friends', '.gflow');
  await over(page).getByRole('button', { name: '‹ Back' }).click(); await expect(over(page)).toHaveCount(0); expect(await page.evaluate(() => window.__pdTable.active)).toBe(false);
  await newSolo(page);
  await expect(party(page).locator('button').first()).toHaveText('Fill with random heroes'); await expect(party(page).locator('.pempty')).toHaveCount(4);
  await expect(party(page).locator('[data-same]')).toHaveCount(0); await expect(party(page).getByRole('button', { name: 'Next: set the scene' })).toBeDisabled();
  await look(page, 'party-empty', '.pscreen, .shead');
  await party(page).getByRole('button', { name: 'Fill with random heroes' }).click(); await count(page, 4); await expect(party(page).locator('.chc')).toHaveCount(4);
  const four = await names(page); await look(page, 'party-full', '.pscreen, .shead');
  await toScene(page); await expect(head(page).locator('h2')).toHaveAttribute('data-sub', 'New game, step 3 of 3'); await look(page, 'scene', '[data-key=sceneroll], .shead', [[390, 780]]);
  await scene(page).locator('[data-scenerow="place"] select').selectOption('2');
  await scene(page).getByRole('button', { name: 'Edit party' }).click(); await expect(party(page)).toBeVisible(); await toScene(page);
  await back(page).click(); await expect(party(page)).toBeVisible(); expect(await names(page)).toEqual(four);
  await back(page).click(); await expect(over(page).locator('.gfhead')).toContainText('Who plays?');
  await over(page).getByRole('button', { name: '‹ Back' }).click(); await expect(startScreen(page).getByRole('button', { name: /^Continue/ })).toContainText('Setting the scene');
  await startScreen(page).getByRole('button', { name: /New game/ }).click();   // nothing has begun: nothing to warn about
  await over(page).getByRole('button', { name: /Just me/ }).click(); await expect(party(page)).toBeVisible(); expect(await names(page)).toEqual(four);
  await page.reload(); await ready(page); await expect(party(page)).toBeVisible(); await expect(head(page).locator('h2')).toHaveAttribute('data-sub', 'New game, step 2 of 3'); expect(await names(page)).toEqual(four);
  await toScene(page); await expect(scene(page).locator('[data-scenerow="place"] select')).toHaveValue('2'); await begin(page);
  await expect(page.locator('#tabledrawer .hsheet')).toBeHidden(); expect((await page.evaluate(() => window.__pdTable.view().game.rules))).toBe('5e');
});

test('at the table: Edit in the party row, the menu, swap, remove, add, random, make one, and the sheet', async ({ app, page }) => {
  test.setTimeout(150000); await playing(page, undefined, true); await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));
  const edit = page.locator('#tabledrawer [data-mem="add"]'); await expect(edit).toHaveText('Edit');
  await expect.poll(async () => (await page.locator('#tabledrawer .hparty').boundingBox() || { height: 999 }).height).toBeLessThan(75);   // four and Edit in one line
  await page.screenshot({ path: 'test-results/shots/flow-table-390x780.png' });
  await openSheet(page, 'menu'); await expect(page.locator('#tabledrawer [data-sheet="menu"] .menulist button')).toHaveText([/Party/, /Story/, /Map and time/, /Ask or offer/, /People/, /Settings/, /Help/, /Report a bug/]);
  await look(page, 'menu', '.menulist');
  await page.locator('#tabledrawer [data-go="maptools"]').click(); await expect(page.locator('#tabledrawer [data-sheet="maptools"] .menulist button')).toHaveText([/Edit the map/, /What is shown/, /Go back in time/, /New scene/]); await closeSheet(page);
  await edit.click(); await expect(party(page)).toBeVisible(); await expect(head(page).locator('h2')).toHaveText('Party'); await expect(back(page)).toHaveAttribute('data-back', 'Table');
  await make(page, 'Mira'); await make(page, 'Olga', { death: { s: 0, f: 3 } }); await page.evaluate(() => window.__pdTable.emit('state'));
  const [first, second] = await cards(page);
  // swap: the chosen character takes the place, played as the one who left was
  await member(page, first.name).getByRole('button', { name: 'Swap' }).click(); await expect(head(page).locator('h2')).toHaveText('Swap ' + first.name);
  await expect(party(page).locator('[data-pick="Olga"]').getByRole('button', { name: 'Choose' })).toBeDisabled(); await expect(party(page).locator('[data-pick="Olga"]')).toContainText('Dead characters stay out of the party.');
  await look(page, 'swap', '.pscreen, .shead', [[390, 780]]);
  await back(page).click(); await expect(member(page, first.name)).toBeVisible();   // Back: nothing changed
  await member(page, first.name).getByRole('button', { name: 'Swap' }).click(); await party(page).locator('[data-pick="Mira"]').getByRole('button', { name: 'Choose' }).click();
  await until(page, n => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === n), 'Mira'); expect(await names(page)).not.toContain(first.name);
  expect((await cards(page)).find(c => c.name === 'Mira').bot).toBe(true);
  await member(page, 'Mira').getByRole('button', { name: 'Play them yourself' }).click(); await expect(member(page, 'Mira')).toContainText('You');
  await member(page, second.name).getByRole('button', { name: 'Remove' }).click(); await count(page, 3); await expect(party(page).locator('.pempty')).toHaveCount(1);
  await party(page).getByRole('button', { name: 'Random hero' }).click(); await count(page, 4);
  await member(page, 'Mira').getByRole('button', { name: 'Remove' }).click(); await count(page, 3);
  await party(page).getByRole('button', { name: 'Add from my characters' }).click(); await party(page).locator('[data-pick="Mira"]').getByRole('button', { name: 'Add' }).click(); await count(page, 4);
  // the sheet, and back
  await member(page, 'Mira').getByRole('button', { name: 'Mira: open' }).click(); await expect(page.locator('#charpanel')).toBeVisible(); await expect(page.locator('#charback')).toHaveText('Party'); await page.locator('#charback').click(); await expect(party(page)).toBeVisible();
  // make one: left unfinished nobody joins, finished they do
  await party(page).getByRole('button', { name: 'Make one' }).click(); await expect(page.locator('#charback')).toHaveText('Party'); await page.locator('#charback').click(); await expect(party(page).getByRole('alert')).toContainText('nobody was added'); expect((await cards(page)).length).toBe(4);
  await party(page).getByRole('button', { name: 'Make one' }).click(); await expect(page.locator('#charpanel')).toBeVisible();
  await page.evaluate(() => { const pd = window.__pd, c = pd.bag.characters.at(-1); pd.charOps.edit(c.id, { name: 'Newt', class: 'Rogue', hp: { max: 9, cur: 9 } }); pd.save(); }); await page.locator('#charback').click(); await count(page, 5);
  await expect(member(page, 'Newt')).toBeVisible(); await party(page).getByRole('button', { name: 'Done' }).click(); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden();
});

test('during a fight: the party screen says why it waits; New scene ends the fight only at Begin; New game asks first', async ({ app, page }) => {
  test.setTimeout(150000); await playing(page); await fight(page);
  await expect(page.locator('#tabledrawer [data-mem="add"]')).toHaveCount(0);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="party"]').click();
  await expect(party(page).locator('.preason').first()).toHaveText('In a fight: the party can be changed when it is over.');
  for (const name of ['Swap', 'Remove']) for (const b of await party(page).getByRole('button', { name }).all()) await expect(b).toBeDisabled();
  for (const name of ['Add from my characters', 'Random hero', 'Make one']) await expect(party(page).getByRole('button', { name })).toBeDisabled();
  await look(page, 'party-fight', '.pscreen, .shead', [[390, 780]]);
  await closeSheet(page);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="maptools"]').click(); await page.locator('#tabledrawer [data-go="newscene"]').click(); await expect(scene(page)).toContainText('Begin ends this fight');
  await look(page, 'newscene', '[data-key=sceneroll], .shead', [[390, 780]]);
  await back(page).click(); expect(await page.evaluate(() => window.__pdTable.view().game.enc.phase)).toBe('combat');
  const were = await names(page), label = await page.evaluate(() => window.__pdTable.view().game.map.label);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="maptools"]').click(); await page.locator('#tabledrawer [data-go="newscene"]').click(); await expect(scene(page).locator('[data-scenerow="place"] select')).toHaveValue('');
  for (const [id, n] of Object.entries({ ...SCENE, place: 3 })) await scene(page).locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  await scene(page).locator('[data-begin]').click(); await until(page, l => { const g = window.__pdTable.view().game; return !!g.map && !!g.enc && g.map.label !== l && !g.pos['m:Ogre'] && !g.halt; }, label); expect(await names(page)).toEqual(were);
  await fight(page);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="newgame"]').click();
  await expect(over(page).locator('[data-ends]')).toContainText('is kept in Saved games'); await expect(over(page).locator('[data-ends]')).toContainText('Your characters are kept');
  await look(page, 'ending', '.gflow');
  await over(page).getByRole('button', { name: 'Keep playing' }).click(); await expect(startScreen(page)).toBeHidden(); expect(await names(page)).toEqual(were);
});

test('after a finished fight: New game offers to keep the heroes, then the same party, rested and without the dead', async ({ app, page }) => {
  test.setTimeout(180000); await playing(page); await fight(page);
  const [a, b, c] = await cards(page);
  await page.evaluate(([dead, hurt]) => { const t = window.__pdTable; t.submit('g/down', { key: 'c:' + dead, dead: true }); const pd = window.__pd; pd.charOps.hp(hurt, 'damage', 3); pd.save(); t.submit('g/pause', { on: false }); }, [a.cid, b.cid]);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/down', { key: 'm:Ogre', fled: true }); });
  await until(page, () => window.__pdTable.view().game.enc.phase !== 'combat');
  await toStart(page); await look(page, 'start-going', '.startscreen', [[390, 780]]); await startScreen(page).getByRole('button', { name: /New game/ }).click(); await over(page).getByRole('button', { name: 'End it and start new' }).click();
  await expect(over(page).locator('.gfhead')).toContainText('Keep any of these?'); await expect(over(page).locator('.chc')).toHaveCount(3);   // not the dead one
  await look(page, 'keep', '.gflow', [[390, 780]]);
  await over(page).locator(`.chc[data-card="${b.name}"]`).getByRole('button', { name: 'Keep' }).click(); await over(page).getByRole('button', { name: 'Continue' }).click();
  await over(page).getByRole('button', { name: /Just me/ }).click(); await expect(party(page)).toBeVisible(); await count(page, 0);
  expect(await sheetDead(page, a.cid)).toBe(true);
  const same = party(page).locator('[data-same]'); await expect(same).toContainText('Same party as last time'); await expect(same).toContainText(c.name); await expect(same).not.toContainText(a.name);
  await look(page, 'party-same', '.pscreen, .shead', [[390, 780]]);
  await same.click(); await count(page, 3); const again = await cards(page);
  expect(again.map(x => x.cid).sort()).toEqual([b.cid, c.cid, (await cards(page)).find(x => x.cid !== b.cid && x.cid !== c.cid).cid].sort()); expect(again.map(x => x.cid)).not.toContain(a.cid);
  expect(again.find(x => x.cid === b.cid).hp).toBe(await page.evaluate(id => window.__pd.bag.characters.find(x => x.id === id).hp.max, b.cid));
  await toScene(page); await begin(page); expect((await cards(page)).length).toBe(3);
});

test('after a total defeat, and after a reload: New scene and New game both go on; the dead stay behind', async ({ app, page }) => {
  test.setTimeout(180000); await playing(page); await fight(page);
  const all = await cards(page);
  await page.evaluate(all => { const t = window.__pdTable; t.submit('g/pause', { on: false }); all.forEach((c, i) => t.submit('g/down', { key: 'c:' + c.cid, ...(i < 2 ? { dead: true } : {}) })); }, all);
  await until(page, () => !!window.__pdTable.view().game.enc.defeat);
  await page.reload(); await ready(page); await until(page, () => window.__pdTable.view().ready && !!window.__pdTable.view().game.enc);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="maptools"]').click(); await page.locator('#tabledrawer [data-go="newscene"]').click(); await expect(scene(page)).toBeVisible();
  for (const [id, n] of Object.entries(SCENE)) await scene(page).locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  await scene(page).locator('[data-begin]').click(); await count(page, 2); await until(page, () => !!window.__pdTable.view().game.enc && !window.__pdTable.view().game.enc.defeat && Object.keys(window.__pdTable.view().game.pos).filter(k => k[0] === 'c').length === 2);
  expect((await names(page))).toEqual([all[2].name, all[3].name].sort()); expect(await sheetDead(page, all[0].cid)).toBe(true);
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));
  await page.reload(); await ready(page); await until(page, () => window.__pdTable.view().ready);
  await toStart(page); await startScreen(page).getByRole('button', { name: /New game/ }).click(); await over(page).getByRole('button', { name: 'End it and start new' }).click();
  await over(page).getByRole('button', { name: 'Continue' }).click(); await over(page).getByRole('button', { name: /Just me/ }).click();
  await party(page).locator('[data-same]').click(); await count(page, 2); expect(await names(page)).toEqual([all[2].name, all[3].name].sort());
  // the menu's New game from here, and Continue's Edit party
  await back(page).click(); await over(page).getByRole('button', { name: '‹ Back' }).click();
  await startScreen(page).getByRole('button', { name: 'Edit party' }).click(); await expect(party(page).locator('.chc')).toHaveCount(2);
  await look(page, 'party-two', '.pscreen, .shead', [[320, 640]]);
});

test('with friends at the table: New game keeps them; a player changes only their own; playing alone closes the table', async ({ app, page, context }) => {
  test.setTimeout(180000); await open(page);
  await startScreen(page).getByRole('button', { name: /New game/ }).click(); await over(page).getByRole('button', { name: /With friends/ }).click();
  await over(page).getByLabel('Your name').fill('Dana'); await over(page).getByRole('button', { name: 'Next: invite friends' }).click();
  await expect(page.locator('.gt.modal-back')).toContainText('Add players'); await page.locator('.gt.modal-back').getByRole('button', { name: 'Done' }).click(); await expect(party(page)).toBeVisible();
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage(); const errs = []; b.on('pageerror', e => errs.push(String(e)));
  await ownStorage(b, 'dev2');
  await open(b); await make(b, 'Thorn');
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta); await until(b, () => window.__pdTable.view().ready); await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' }));
  await until(page, () => window.__pdTable.view().members.length === 2);
  // the player: their own character, nothing else
  await b.locator('#tabledrawer').getByRole('button', { name: 'Pick a character' }).click(); await expect(party(b)).toContainText('The DM changes the party.');
  await party(b).getByRole('button', { name: 'Choose my character' }).click(); await party(b).locator('[data-pick="Thorn"]').getByRole('button', { name: 'Play' }).click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn'));
  await expect(member(b, 'Thorn')).toContainText('You'); await expect(member(b, 'Thorn').getByRole('button', { name: 'Remove' })).toBeDisabled();
  await look(b, 'party-player', '.pscreen, .shead', [[390, 780]]);
  await party(page).getByRole('button', { name: 'Fill the empty places' }).click(); await count(page, 4);
  await expect(member(page, 'Thorn')).toContainText('Ben'); await expect(member(page, 'Thorn').getByRole('button', { name: 'Swap' })).toBeDisabled(); await expect(member(page, 'Thorn')).toContainText('only Ben can change them');
  await toScene(page); await begin(page);
  await toStart(page); await startScreen(page).getByRole('button', { name: /New game/ }).click(); await expect(over(page)).toContainText('At the table: Ben.');
  await over(page).getByRole('button', { name: 'End it and start new' }).click(); await over(page).getByRole('button', { name: 'Continue' }).click();
  await over(page).getByRole('button', { name: /With friends/ }).click(); await expect(party(page)).toBeVisible(); await count(page, 1);
  expect(await page.evaluate(() => window.__pdTable.meta.roomId)).toBe(meta.roomId); expect(await page.evaluate(() => window.__pdTable.view().game.map)).toBeNull();
  await until(b, () => window.__pdTable.view().members.length === 2 && !window.__pdTable.view().game.map);
  await party(page).locator('[data-same]').click(); await count(page, 4);
  await page.waitForTimeout(1500); expect(await page.evaluate(() => window.__pdTable.view().game.map)).toBeNull();   // this device's old map is not sent again
  await back(page).click(); await expect(over(page)).toContainText('The game of Ben ends.'); await over(page).getByRole('button', { name: /Just me/ }).click(); await expect(party(page)).toBeVisible();
  await until(b, () => !window.__pdTable.active || window.__pdTable.view().closed);
  await count(page, 3); expect(await page.evaluate(() => window.__pdTable.view().members.length)).toBe(1);
  expect(errs).toEqual([]);
});

test('a second rule set: New game asks, random heroes are of it, others stand last with the reason', async ({ app, page }) => {
  test.setTimeout(150000); await open(page);
  await page.evaluate(async () => { const c = await import('/src/characters.js'); c.SHEETS.other = { ...c.TOY_SHEET, name: 'Other rules' }; });
  await make(page, 'Mira'); await make(page, 'Gizmo', { system: 'other', class: 'Tinker', hitDie: 6 });
  await startScreen(page).getByRole('button', { name: /New game/ }).click(); await expect(over(page).getByLabel('Rules')).toBeVisible(); await look(page, 'who-rules', '.gflow', [[390, 780]]);
  await over(page).getByLabel('Rules').selectOption('other'); await over(page).getByRole('button', { name: /Just me/ }).click(); await expect(party(page)).toBeVisible();
  expect(await page.evaluate(() => window.__pdTable.view().game.rules)).toBe('other');
  await party(page).getByRole('button', { name: 'Add from my characters' }).click();
  await expect(party(page).locator('[data-pick]').last()).toHaveAttribute('data-pick', 'Mira'); await expect(party(page).locator('[data-pick="Mira"]')).toContainText('Mira'); await expect(party(page).locator('[data-pick="Mira"]').getByRole('button')).toHaveText(['', 'Add']);   // the card's own open button, then Add
  await expect(party(page).locator('[data-pick="Mira"]').getByRole('button', { name: 'Add' })).toBeDisabled(); await expect(party(page).locator('[data-pick="Mira"]')).toContainText('This game uses Other rules.');
  await party(page).locator('[data-pick="Gizmo"]').getByRole('button', { name: 'Add' }).click(); await count(page, 1);
  await party(page).getByRole('button', { name: 'Fill the empty places' }).click(); await count(page, 4);
  expect(await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).map(c => window.__pd.bag.characters.find(x => x.id === c.card.cid).system))).toEqual(['other', 'other', 'other', 'other']);
  // the next game remembers the rules and the party
  await back(page).click(); await expect(over(page).getByLabel('Rules')).toHaveValue('other');
});

test('About: the rules licence in its own words, one tap from the start screen (MD-43)', async ({ app, page }) => {
  test.setTimeout(90000); await open(page); const { readFile } = await import('node:fs/promises');
  const words = JSON.parse(await readFile('packs/srd-5.1.pack.json', 'utf8')).license.attribution; expect(await readFile('NOTICE.md', 'utf8')).toContain(words);
  await startScreen(page).getByRole('button', { name: 'About' }).click(); await expect(over(page)).toContainText(words); await expect(over(page)).toContainText('Trystero');
  expect(await over(page).locator('a').evaluateAll(l => l.map(a => a.href))).toEqual(['https://dnd.wizards.com/resources/systems-reference-document', 'https://creativecommons.org/licenses/by/4.0/legalcode']);
  await look(page, 'about', '.gflow'); await over(page).getByRole('button', { name: /Back/ }).click(); await expect(over(page)).toHaveCount(0);
});

test('MD-178: bot speed, who may move and DM decisions carry over into the next new game', async ({ page }) => {
  await playing(page, '&seed=7', true); const now = () => page.evaluate(async () => { const { decideMode } = await import('/src/table/decide.js'), t = window.__pdTable; return [t.meta.roomId, t.view().game.mode.pace, t.view().game.mode.move, decideMode(t)]; });
  const first = await now(); expect(first.slice(1)).toEqual(['normal', 'turn', 'auto']); await openSheet(page, 'settings');
  for (const [l, v] of [['Bot speed', 'faster'], ['Movement mode', 'any'], ['DM decisions', 'big']]) await page.locator(`#tabledrawer [data-sheet="settings"] select[aria-label="${l}"]`).selectOption(v);
  await expect.poll(async () => (await now()).slice(1)).toEqual(['faster', 'any', 'big']); await page.evaluate(() => localStorage.removeItem('md.table.decide.' + window.__pdTable.meta.roomId));   // what this game had is not what the next one goes by
  await closeSheet(page); await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="newgame"]').click();
  await over(page).getByRole('button', { name: 'End it and start new' }).click(); await over(page).locator('button.gold').last().click(); await over(page).getByRole('button', { name: /Just me/ }).click(); await expect(party(page)).toBeVisible(); await expect.poll(async () => (await now()).slice(1)).toEqual(['faster', 'any', 'big']);
});
test('MD-79 a new Just me game opens in the Party view while it is on Full auto; by hand the DM sees everything; a view once picked stays', async ({ page }) => {
  await playing(page, '&seed=7'); const word = page.locator('#tabledrawer .hview > span').nth(1), mode = v => page.evaluate(async v => { const { setDecide } = await import('/src/table/decide.js'); setDecide(window.__pdTable, v); window.__pdTable.emit('state'); }, v);
  await expect(word).toHaveText('Party');
  for (const [m, w] of [['manual', 'DM'], ['big', 'DM'], ['auto', 'Party']]) { await mode(m); await expect(word, m).toHaveText(w); }
  await page.locator('#tabledrawer [data-viewchip] select').selectOption('dm'); await expect(word).toHaveText('DM');
  await mode('manual'); await mode('auto'); await expect(word).toHaveText('DM');
  await page.reload(); await ready(page); await expect(word).toHaveText('DM');
  // a game from before this has no view of its own: it keeps the shared choice
  await page.evaluate(() => { localStorage.removeItem('md.table.eyes.' + window.__pdTable.meta.roomId); window.__pdTable.emit('state'); }); await expect(word).toHaveText('DM');
  await page.locator('#tabledrawer [data-viewchip] select').selectOption('party'); expect(await page.evaluate(() => localStorage.getItem('md.table.eyes'))).toBe('party');
});
