// PD-342 E5: bot seats and auto monsters play a whole fight on the DM device; the DM only starts it. Browser.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore, randomIntoParty, openBag } from './helpers/table.mjs';

const addBots = async (page, n) => {   // a bag character joins the party, flagged as bot-played
  for (let i = 0; i < n; i++) {
    await randomIntoParty(page);
    await page.waitForFunction(k => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === k, i + 1);
  }
};

test('two bot seats and an auto goblin play rounds of a fight on the DM device without anyone touching the board', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => localStorage.setItem('pd.table.automon', '1'));   // with a person playing, autopilot is off unless the DM turns it on
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 2);
  const cids = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).map(c => c.card.cid));
  await page.evaluate(([a, c]) => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + a, x: 1, y: 1 }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 3 }); }, cids);
  await page.getByRole('button', { name: 'Start encounter' }).click();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Goblin', x: 7, y: 2 }));
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  // the DM device plays every turn: three rounds pass (or the fight ends first) with nobody touching the board
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && (e.phase === 'free' || e.round >= 3); }, null, { timeout: 60000 });
  const note = await page.locator('#tabledrawer .mapstatus').innerText();
  expect(note.length).toBeGreaterThan(0);
});

test('autopilot off: the DM plays a monster turn with one button', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.addInitScript(() => localStorage.setItem('pd.table.automon', '0'));
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => localStorage.setItem('pd.table.automon', '0'));
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await addBots(page, 1);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 6, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc.phase === 'combat');
  // make it the goblin's turn if the bot is first: the bot plays itself, then the goblin waits for the button
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] === 'm:Goblin'; }, null, { timeout: 20000 });
  const before = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.pos['m:Goblin']));
  await page.getByRole('button', { name: /Play Goblin/ }).click();
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== 'm:Goblin' || e.round > 1; }, null, { timeout: 10000 });
});

test('Random character adds exactly one character per click', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  const n0 = await page.evaluate(() => window.__pd.bag.characters.length);
  const btn = page.getByRole('button', { name: 'Random character', exact: true });
  await btn.click(); await page.waitForFunction(n => window.__pd.bag.characters.length === n + 1, n0);
  await btn.click(); await btn.click(); await page.waitForFunction(n => window.__pd.bag.characters.length === n + 3, n0);
});

test('a character made with New character can be added to the party at once; so can one made in the bag while the table was closed (owner, 2026-12-22)', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await openBag(page);
  await page.getByRole('button', { name: 'New character', exact: true }).click();
  await expect(page.locator('#bagsheet')).toBeVisible(); await expect(page.locator('#tabledrawer')).toBeHidden();
  const made = await page.evaluate(() => { const c = window.__pd.bag.characters.at(-1); document.querySelector('#bagsheet').hidden = true; return { id: c.id, name: c.name }; });   // the sheet closes
  await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.getByRole('button', { name: `Add ${made.name} to the party`, exact: true }).click();
  await until(page, id => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), made.id);
  await page.getByRole('button', { name: 'Close the table' }).click();
  const second = await page.evaluate(() => { const id = window.__pd.charOps.create('Late Lena', '5e'); return id; }); expect(second).toBeTruthy();
  await page.evaluate(async () => { (await import('/src/table/tablepane.js')).toggleTable(true); });
  await expect(page.getByRole('button', { name: 'Add Late Lena to the party', exact: true })).toBeVisible();
});

test('a player goes AFK: the bot flag is on their own character and they can turn it off again', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(b, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await b.getByLabel(/Bot plays Thorn/).check();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.bot && !c.seat));
  await b.getByLabel(/Bot plays Thorn/).uncheck();
  await until(page, () => !Object.values(window.__pdTable.view().game.cards).some(c => c.bot));
});

test('a player shares a character; the DM adds it to the party as a bot; a public one offers itself on joining', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const nm = await b.evaluate(async () => { const i = await window.__pd.randomCharacter(); return window.__pd.bag.characters.find(c => c.id === i).name; });
  await b.evaluate(() => window.__pdTable.emit('state'));
  await openBag(b);
  await b.locator('#tabledrawer details.mychars summary').click();
  await b.getByLabel(`Offer ${nm} to tables`, { exact: true }).check();
  await until(b, () => Object.keys(window.__pdTable.view().game.pool).length === 1); await b.evaluate(() => window.__pdTable.emit('state'));
  await expect(b.getByLabel(`Offer ${nm} to tables`, { exact: true })).toBeVisible();   // the tick redraws the table; Sharing stays open (owner, 2026-12-22)
  await until(page, () => Object.keys(window.__pdTable.view().game.pool).length === 1);
  await openBag(page);
  await page.locator('#tabledrawer [data-offer] [data-bag-add]').first().click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.seat && c.bot));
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
  await page.getByRole('button', { name: 'Create map' }).click();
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
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await addBots(page, 2);
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i })); t.submit('g/loot', { id: 'gem', x: 8, y: 8, label: 'a gem' }); t.submit('g/enc', {}); });
  await page.waitForFunction(() => window.__pdTable.view().game.found.some(f => f.id === 'gem'), null, { timeout: 90000 });
});

test('damage aimed at a human character is a one-tap prompt on their device that edits their sheet', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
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
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.saveMap('Door room', { enc: '12x5:' + '5o1s6o5o1s6o5o1D6o5o1s6o5o1s6o'.replace(/^(.*)$/, '$1') }); window.__pdTable.emit('state'); });
  await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ label: 'Door room' });
  await page.getByRole('button', { name: 'Load', exact: true }).click();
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
  await page.getByRole('button', { name: 'Create map' }).click();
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
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); localStorage.setItem('pd.table.newbot', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await randomIntoParty(page);   // the person-played character (a seat held by the DM, not a bot)
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).some(c => !c.bot && !c.away));
  await page.evaluate(() => localStorage.setItem('pd.table.newbot', '1'));
  await addBots(page, 2);
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => !c.away); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i })); t.submit('g/loot', { id: 'gem', x: 8, y: 8, label: 'a gem' }); t.submit('g/enc', {}); });
  await page.waitForTimeout(9000);
  const g = await page.evaluate(() => window.__pdTable.view().game);
  expect(g.found).toEqual([]);   // nobody walked off to the gem
  expect(Object.values(g.pos).map(p => p.x).every(x => x === 1)).toBe(true);
});

test('desktop: the left edge of the table pane drags to resize it; the width is kept, a double click resets it (owner, 2026-12-22)', async ({ app, page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(async () => { (await import('/src/table/tablepane.js')).toggleTable(true); });
  const pane = page.locator('#tabledrawer'), grip = page.getByRole('separator', { name: 'Resize the table pane' }), width = async () => Math.round((await pane.boundingBox()).width);
  expect(await width()).toBe(420);
  const drag = async to => { const g = await grip.boundingBox(); await page.mouse.move(g.x + g.width / 2, 400); await page.mouse.down(); await page.mouse.move(to, 400, { steps: 4 }); await page.mouse.up(); };
  const mat = async () => Math.round(await page.locator('#stage').evaluate(e => e.getBoundingClientRect().right));
  await expect.poll(mat).toBe(860);   // PD-430: the mat ends where the pane starts
  await drag(580); expect(Math.abs(await width() - 700)).toBeLessThanOrEqual(2);
  await expect.poll(mat).toBe(700);   // a very wide pane overlaps it rather than squeeze it away
  await page.screenshot({ path: 'test-results/shots/pd430-wide.png' });
  expect(+(await page.evaluate(() => localStorage.getItem('pd.table.width')))).toBe(await width());
  await drag(1270); expect(await width()).toBe(320);   // never too narrow to use
  await grip.press('ArrowLeft'); expect(await width()).toBe(360);
  await grip.dblclick(); expect(await width()).toBe(420);
  await page.screenshot({ path: 'test-results/shots/pd430-docked.png' });
  await page.getByRole('button', { name: 'Close the table' }).click(); await expect.poll(mat).toBe(1280);
  await page.evaluate(async () => { (await import('/src/table/tablepane.js')).toggleTable(true); });
  await page.setViewportSize({ width: 390, height: 844 }); expect(await width()).toBe(390); await expect(grip).toBeHidden();   // on a phone it fills the screen, as before
});

test('the DC of a monster\'s save is for the DM only: the player\'s card asks for the save without the number (P17-4, owner)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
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
