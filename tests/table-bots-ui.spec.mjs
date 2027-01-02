// PD-342 E5: bot seats and auto monsters play a whole fight on the DM device; the DM only starts it. Browser.
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, until, openMore, randomIntoParty, createMap, wholeMap, done, openSheet, closeSheet, fullAuto, justMe } from './helpers/table.mjs';

const addBots = async (page, n) => {   // a bag character joins the party, flagged as bot-played
  for (let i = 0; i < n; i++) {
    await randomIntoParty(page);
    await page.waitForFunction(k => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === k, i + 1);
  }
};

test('two bot seats and an auto goblin play rounds of a fight on the DM device without anyone touching the board', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => localStorage.setItem('md.table.automon', '1'));   // with a person playing, autopilot is off unless the DM turns it on
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 2);
  const cids = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).map(c => c.card.cid));
  await page.evaluate(([a, c]) => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + a, x: 1, y: 1 }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 3 }); }, cids);
  await page.getByRole('button', { name: 'Start encounter' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Goblin', x: 7, y: 2 }));
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  // the DM device plays every turn: three rounds pass (or the fight ends first) with nobody touching the board
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && (e.phase === 'free' || e.round >= 3); }, null, { timeout: 60000 });
  await expect(page.locator('#tabledrawer [role=log]')).toContainText(/hits|misses/);   // what the bots did is told in the log
});

test('autopilot off: the DM plays a monster turn with one button', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.addInitScript(() => localStorage.setItem('md.table.automon', '0'));
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 1);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 6, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc.phase === 'combat');
  // make it the goblin's turn if the bot is first: the bot plays itself, then the goblin waits for the button
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] === 'm:Goblin'; }, null, { timeout: 20000 });
  const before = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.pos['m:Goblin']));
  await page.getByRole('button', { name: 'Play its turn', exact: true }).click();
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== 'm:Goblin' || e.round > 1; }, null, { timeout: 10000 });
});

const present = page => page.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).length);
test('Random hero adds exactly one character per click', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  const n0 = await page.evaluate(() => window.__pd.bag.characters.length);
  const sheet = await openSheet(page, 'party'), btn = sheet.getByRole('button', { name: 'Random hero', exact: true });
  for (let i = 1; i <= 3; i++) {
    await btn.click(); await until(page, n => window.__pd.bag.characters.length === n, n0 + i);
    await expect(btn).toBeEnabled(); await expect.poll(() => present(page)).toBe(1 + i);
  }
  await page.waitForTimeout(500); expect(await present(page)).toBe(4);
});

test('a character made meanwhile can be added to the party at once; so can one made while the table was closed (owner, 2026-12-22)', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  const sheet = await openSheet(page, 'party'), add = name => sheet.locator(`[data-pick="${name}"]`).getByRole('button', { name: 'Add', exact: true });
  const made = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Fresh Fred'); o.edit(id, { class: 'Fighter', level: 1, hp: { max: 10, cur: 10 } }); return id; });
  await sheet.getByRole('button', { name: 'Add from my characters' }).click();
  await add('Fresh Fred').click();
  await until(page, id => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), made);
  await closeSheet(page); await openSheet(page, 'menu'); await page.getByRole('button', { name: '‹ Start screen' }).click(); await expect(page.locator('#tabledrawer .startscreen')).toBeVisible();   // away from the table
  const second = await page.evaluate(() => window.__pd.charOps.create('Late Lena', '5e')); expect(second).toBeTruthy();
  await page.locator('#tabledrawer [data-start="Continue"]').click(); await expect(page.locator('#tabledrawer .hsheet')).toBeVisible(); await page.evaluate(() => import('/src/table/sheets.js').then(s => s.homeSheets()));   // Continue with no map lands on Set the scene
  await openSheet(page, 'party'); await sheet.getByRole('button', { name: 'Add from my characters' }).click(); await expect(add('Late Lena')).toBeVisible();
});

test('a player goes AFK: the bot flag is on their own character and they can turn it off again', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(b, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const mine = (await openSheet(b, 'party')).locator('.chc', { hasText: 'Thorn' });
  await mine.getByRole('button', { name: 'Let a bot play' }).click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.bot && !c.seat));
  await mine.getByRole('button', { name: 'Play them yourself' }).click();
  await until(page, () => !Object.values(window.__pdTable.view().game.cards).some(c => c.bot));
});

test('a player lends a character; the DM adds it to the party; a public one offers itself on joining', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const nm = await b.evaluate(async () => { const i = await window.__pd.randomCharacter(); return window.__pd.bag.characters.find(c => c.id === i).name; });
  await b.evaluate(() => window.__pdTable.emit('state'));
  const theirs = await openSheet(b, 'party');
  await theirs.locator('details.pshare summary').click();
  await b.getByLabel(`Offer ${nm} to tables`, { exact: true }).check();
  await until(b, () => Object.keys(window.__pdTable.view().game.pool).length === 1); await b.evaluate(() => window.__pdTable.emit('state'));
  await expect(b.getByLabel(`Offer ${nm} to tables`, { exact: true })).toBeVisible();   // the tick redraws the table; the fold stays open (owner, 2026-12-22)
  await until(page, () => Object.keys(window.__pdTable.view().game.pool).length === 1);
  const sheet = await openSheet(page, 'party'); await sheet.getByRole('button', { name: 'Add from my characters' }).click();
  await sheet.locator(`[data-pick="${nm}"]`).getByRole('button', { name: 'Add', exact: true }).click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.seat));
  // public: the flag makes a character offer itself without a click
  await b.evaluate(async () => { const i = await window.__pd.randomCharacter(); window.__pd.setPublic(i, true); });
  await until(page, () => Object.keys(window.__pdTable.view().game.pool).length === 2);
});

test('Hand-off cover hides the screen until a double tap', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await openMore(page, 'device');
  await page.getByRole('button', { name: 'Hand-off cover', exact: true }).click();
  await expect(page.locator('#passcover')).toBeVisible();
  await page.locator('#passcover').click();
  await page.waitForTimeout(900);
  await page.locator('#passcover').click();   // two single taps too far apart do not reveal
  await expect(page.locator('#passcover')).toBeVisible();
  await page.locator('#passcover').dblclick();
  await expect(page.locator('#passcover')).toHaveCount(0);
});

test('bots in free movement follow the party: they queue after a human moves', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 1);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 8 }); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc.phase === 'free');
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/queue', { key: 'c:thorn', path: [{ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }] }); });
  await page.waitForFunction(c => window.__pdTable.view().game.enc.queue.some(q => q.key === 'c:' + c), cid, { timeout: 15000 });
});

test('a party of only bots walks to a reward on its own and takes it', async ({ app, page, context }) => {
  test.setTimeout(120000);
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await addBots(page, 2);
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i })); t.submit('g/loot', { id: 'gem', x: 8, y: 8, label: 'a gem' }); t.submit('g/enc', {}); });
  await page.waitForFunction(() => window.__pdTable.view().game.found.some(f => f.id === 'gem'), null, { timeout: 90000 });
});

test('damage aimed at a human character is a one-tap prompt on their device that edits their sheet', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/fx', { key: 'c:thorn', dmg: 4, label: 'Goblin hits Thorn for 4' }); });
  const hp0 = await b.evaluate(() => window.__pd.bag.characters.find(c => c.id === 'thorn').hp.cur);
  await b.getByRole('button', { name: 'Take 4' }).click();
  await b.waitForFunction(h => window.__pd.bag.characters.find(c => c.id === 'thorn').hp.cur === h - 4, hp0);
  await until(page, () => window.__pdTable.view().game.fx.length === 0);
});

test('a party of only bots gets through a closed door to the reward', async ({ app, page, context }) => {
  test.setTimeout(150000);
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.saveMap('Door room', { enc: '12x5:' + '5o1s6o5o1s6o5o1D6o5o1s6o5o1s6o'.replace(/^(.*)$/, '$1') }); window.__pdTable.emit('state'); });
  await wholeMap(page); await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ label: 'Door room' });
  await page.getByRole('button', { name: 'Load', exact: true }).click(); await done(page);
  await page.waitForFunction(() => { const m = window.__pdTable.view().game.map; return m && m.cells[2 * 12 + 5] === 'D'; }, null, { timeout: 8000 });
  await addBots(page, 2);
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i })); t.submit('g/loot', { id: 'gem', x: 9, y: 2, label: 'a gem' }); t.submit('g/enc', {}); });
    await page.waitForFunction(() => window.__pdTable.view().game.found.some(f => f.id === 'gem'), null, { timeout: 120000 });
  expect(await page.evaluate(() => window.__pdTable.view().game.map.cells[2 * 12 + 5])).toBe('O');
});

test('with a person playing a character, monster autopilot starts off; the DM can turn it on (owner call)', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 1);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 6, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc.phase === 'combat');
  await expect(page.getByLabel('Monster autopilot')).not.toBeChecked();
});

test('bots wait for a person-played character (even a DM-held seat) instead of exploring ahead (run-6 friction 001)', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); localStorage.setItem('md.table.newbot', '0'); });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await randomIntoParty(page);   // the person-played character (a seat held by the DM, not a bot)
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).some(c => !c.bot && !c.away));
  await page.evaluate(() => localStorage.setItem('md.table.newbot', '1'));
  await addBots(page, 2);
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => !c.away); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i })); t.submit('g/loot', { id: 'gem', x: 8, y: 8, label: 'a gem' }); t.submit('g/enc', {}); });
  await page.waitForTimeout(9000);
  const g = await page.evaluate(() => window.__pdTable.view().game);
  expect(g.found).toEqual([]);   // nobody walked off to the gem
  expect(Object.values(g.pos).map(p => p.x).every(x => x === 1)).toBe(true);
});

test('the DC of a monster\'s save is for the DM only: the player\'s card asks for the save without the number (P17-4, owner)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => {
    const { areaFor } = await import('/src/table/burst.js'), t = window.__pdTable, cid = Object.values(t.view().game.cards)[0].card.cid, m = t.view().game.map; let at = null;
    for (let i = 0; i < m.cells.length && !at; i++) if (m.cells[i] === 'o') at = { x: i % m.w, y: Math.floor(i / m.w) };
    t.submit('g/place', { key: 'c:' + cid, ...at }); t.submit('g/tpl', { ...areaFor({ ...at, sz: 1 }, { r: 0 }), by: 'm:Wolf 1', spell: 'Bite', save: 'str', dc: 11, on: 'c:' + cid, prone: true });
  });
  const card = p => p.locator('#tabledrawer [data-key^="tpl:"]');
  await expect(card(page)).toContainText('STR DC 11');
  await expect(card(b)).toContainText('STR save'); await expect(card(b)).not.toContainText('11');
  await expect(card(b).getByRole('button', { name: 'Roll save' })).toBeVisible();
});
