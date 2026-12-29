// MD-23 (docs/design/first-table.md): "To start you need" for the DM of a game with friends, what a player waits for, and what is said about connections (MD-22's wording).
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { until, openSheet, createMap, extraPlayer } from './helpers/table.mjs';
import { toStart, playerWaits, started } from '../src/table/tostart.js';
import { CONN_LINE, CONN_MORE, CONN_POINTS } from '../src/table/connsay.js';

const base = (more = {}) => ({ cards: {}, map: null, enc: null, clock: null, fights: 0, award: null, ...more });
const me = { uid: 'D', name: 'Dana', me: true }, ben = { uid: 'P', name: 'Ben', me: false };
const card = (name, more = {}) => ({ card: { cid: name.toLowerCase(), name }, ...more });
const ask = (g, more = {}) => toStart({ g, members: [me], isDM: true, canRoll: true, ...more });

test('@quick to start: four rows ticked from the table, three of which count; the map holds nothing up', () => {
  const empty = ask(base());
  expect(empty.rows.map(r => [r.id, r.ok])).toEqual([['table', true], ['dm', true], ['players', false], ['map', false]]);
  expect([empty.done, empty.of, empty.ready, empty.next]).toEqual([2, 3, false, 'players']);
  expect(empty.rows[2]).toMatchObject({ text: 'Nobody yet', act: { id: 'invite' } }); expect(empty.rows[3]).toMatchObject({ text: 'Optional, but it helps', act: { id: 'roll' } });
  const joined = ask(base(), { members: [me, ben] });
  expect(joined.rows[2]).toMatchObject({ ok: true, text: 'Ben', act: null }); expect([joined.ready, joined.next]).toEqual([true, 'map']);
  const one = ask(base({ cards: { x: card('Thorn') } }));   // one character in the party ticks it too, and Invite stays
  expect(one.rows[2]).toMatchObject({ ok: true, text: 'Thorn', act: { id: 'invite' } }); expect(one.ready).toBe(true);
  expect(ask(base({ cards: { x: card('Thorn', { away: true }) } })).rows[2].ok).toBe(false);
  const all = ask(base({ map: { label: 'Old mill' } }), { members: [me, ben] });
  expect(all.rows[3]).toMatchObject({ ok: true, text: 'Old mill', act: null }); expect([all.done, all.next]).toEqual([3, '']);
  expect(ask(base(), { canRoll: false }).rows[3].act).toBe(null);
  // "You can start" only when Start would work: somebody plays somebody, and on a map one of them stands there
  const party = { cards: { x: card('Thorn') } }, map = { label: 'Old mill' };
  expect([empty, joined, one, ask(base({ ...party, map, pos: {} })), ask(base({ ...party, map, pos: { 'c:thorn': { x: 1, y: 1 } } }))].map(x => x.say))
    .toEqual(['', 'Now the players pick their characters.', 'That is all. You can start.', 'Now put the characters on the map.', 'That is all. You can start.']);
});

test('@quick no card for Just me, for a player, or once a scene was started', () => {
  expect(ask(base(), { solo: true })).toBe(null); expect(toStart({ g: base(), members: [me], isDM: false })).toBe(null);
  expect(started(base({ map: { label: 'x' } }))).toBe(false);   // a map built by hand is not a scene yet
  for (const more of [{ enc: { phase: 'free' } }, { clock: { time: 'day' } }, { fights: 1 }, { award: { id: 'a' } }]) expect(ask(base(more)), JSON.stringify(more)).toBe(null);
});

test('@quick a player is told what they need: a character, then the DM', () => {
  expect(playerWaits({ g: base(), me: 'P' })).toMatchObject({ id: 'character' });
  expect(playerWaits({ g: base({ cards: { P: card('Thorn') } }), me: 'P' })).toEqual({ id: 'scene', text: 'Waiting for the DM to set the scene.' });
  expect(playerWaits({ g: base(), me: 'D', isDM: true })).toBe(null); expect(playerWaits({ g: base({ map: {} }), me: 'P' })).toBe(null); expect(playerWaits({ g: base({ clock: {} }), me: 'P' })).toBe(null);
});

test('@quick what is said about connections is plain, and still true of the vendored library', () => {
  for (const s of [CONN_LINE, CONN_MORE, ...CONN_POINTS]) expect(s).not.toMatch(/\b(STUN|TURN|relays?|peers?|WebRTC|Nostr)\b/i);
  const v = fs.readFileSync(new URL('../lib/game_table/vendor/table-vendor.js', import.meta.url), 'utf8'), said = CONN_POINTS.join(' ');
  // the only address servers it uses are Google's and Cloudflare's, and it has no server that passes the game on: if either changes, so must the words
  expect(v).toContain('.l.google.com:19302'); expect(v).toContain('stun.cloudflare.com'); expect(said).toContain('Google and Cloudflare');
  expect(v).not.toMatch(/["'`]turns?:[a-z0-9.-]+\.[a-z]/i);
  expect(fs.readFileSync(new URL('../lib/game_table/src/net.js', import.meta.url), 'utf8')).toContain('joinRoom({appId, password, identity}, roomId)');   // the library's own meeting points, and a password on every room
});

const PLAY = '/index.html?tablenet=loopback&libs=local';
const SIZES = [[390, 780], [320, 640], [1280, 800]];
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const open = async p => { await p.setViewportSize({ width: 390, height: 780 }); await p.goto(PLAY + '&seed=7'); await ready(p); };
const drawer = p => p.locator('#tabledrawer');
const tocard = p => drawer(p).locator('[data-tostart-card]:visible').last();   // an open sheet's card is over the home's
const home = p => p.evaluate(() => import('/src/table/sheets.js').then(s => s.homeSheets()));
const line = p => drawer(p).locator('[data-tostartline]:visible');
const row = (p, id) => tocard(p).locator(`[data-need="${id}"]`);
/** At the three widths: nothing sideways, 44 px targets and 14 px text in `sel`, one screenshot each. */
async function shots(p, name, sel) {
  for (const [w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
    const bad = await p.evaluate(sel => {
      const out = [];
      for (const n of [document.documentElement, ...document.querySelectorAll('#tabledrawer, .sbody, .gflow, .hmapin, .modal')]) if (n.getClientRects().length && n.scrollWidth - n.clientWidth > 1) out.push('sideways ' + n.className);
      for (const root of document.querySelectorAll(sel)) for (const n of [root, ...root.querySelectorAll('*')]) {
        if (!n.getClientRects().length || n.closest('details:not([open]) > :not(summary)')) continue;
        if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14) out.push(`text ${n.textContent.slice(0, 20)}`);
        if (n.matches('button, summary')) { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) out.push(`target ${n.textContent.slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
      }
      return out;
    }, sel);
    expect(bad, `${name} ${w}`).toEqual([]);
    await p.screenshot({ path: `test-results/shots/md23-${name}-${w}x${h}.png` });
  }
  await p.setViewportSize({ width: 390, height: 780 });
}

test('With friends: the card from nothing to all ticked, folded and put away; the same taps as before', async ({ app, page, context }) => {
  test.setTimeout(150000); await open(page);
  await drawer(page).locator('.startscreen').getByRole('button', { name: /New game/ }).click();
  await page.locator('.gflow').getByRole('button', { name: /With friends/ }).click();
  const say = page.locator('.gflow [data-connsay]'); await expect(say.locator('p')).toHaveText(CONN_LINE); await expect(say.locator('li').first()).toBeHidden();
  await say.locator('summary').click(); await expect(say.locator('li')).toHaveText(CONN_POINTS); await say.locator('li').last().scrollIntoViewIfNeeded(); await shots(page, 'wording', '.gflow');
  await page.locator('.gflow').getByLabel('Your name').fill('Dana'); await page.locator('.gflow').getByRole('button', { name: 'Next: invite friends' }).click();
  await page.locator('.modal').getByRole('button', { name: 'Done' }).click();
  // step 2: the card stands over the party, and nothing new has to be tapped
  await expect(tocard(page)).toBeVisible(); await expect(row(page, 'players')).toContainText('Nobody yet'); await expect(row(page, 'players')).toHaveClass('next');
  await expect(tocard(page).locator('button.primary')).toHaveText(['Invite']); await shots(page, 'sheet-nothing', '[data-tostart-card]');
  await row(page, 'players').getByRole('button', { name: 'Invite' }).click(); await page.locator('.modal').getByRole('button', { name: 'Done' }).click();
  await home(page);
  await expect(tocard(page)).toBeVisible(); await expect(drawer(page).locator('.abtns button.primary')).toHaveCount(0); await shots(page, 'nothing', '[data-tostart-card]');

  const b = await extraPlayer(page, context, 'Ben', 'Thorn'); await b.setViewportSize({ width: 390, height: 780 });
  await until(page, () => window.__pdTable.view().members.length === 2);
  await expect(row(page, 'players')).toContainText('Ben'); await expect(row(page, 'players').locator('button')).toHaveCount(0);
  await expect(tocard(page)).toContainText('That is all. You can start.'); await expect(row(page, 'map')).toHaveClass('next'); await expect(tocard(page).locator('button.primary')).toHaveText(['Roll a scene']);
  await shots(page, 'joined', '[data-tostart-card]');
  await expect(b.locator('#tabledrawer [data-pwait]')).toContainText(/Waiting for the DM|You need a character/); await b.screenshot({ path: 'test-results/shots/md23-player-390x780.png' });

  await tocard(page).getByRole('button', { name: 'Fold' }).click(); await expect(line(page)).toHaveText('To start: 3 of 3 ▸'); await shots(page, 'folded', '[data-tostartline]');
  await line(page).click(); await expect(tocard(page)).toBeVisible();
  await createMap(page);   // a map built by hand is not yet a scene: one line over the buttons, which unfolds
  await page.evaluate(() => { localStorage.removeItem('md.start.folded'); window.__pdTable.emit('state'); });
  await expect(line(page)).toBeVisible(); await shots(page, 'folded-map', '[data-tostartline]');
  await line(page).click(); await expect(row(page, 'map')).toHaveClass('ok'); await expect(tocard(page).locator('li.ok')).toHaveCount(4); await shots(page, 'all', '[data-tostart-card]');

  await tocard(page).getByRole('button', { name: 'Put away' }).click(); await expect(tocard(page)).toHaveCount(0); await expect(line(page)).toHaveCount(0);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="help"]').click(); await page.locator('#tabledrawer [data-toneeds]').click(); await expect(tocard(page)).toBeVisible();
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));   // the scene is started: gone, and for good
  await expect(tocard(page)).toHaveCount(0); await expect(line(page)).toHaveCount(0);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="help"]').click(); await expect(page.locator('#tabledrawer [data-toneeds]')).toHaveCount(0);
});

test('Just me has no card and says nothing about connections', async ({ app, page }) => {
  await open(page);
  await drawer(page).locator('.startscreen').getByRole('button', { name: /New game/ }).click();
  await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  await expect(drawer(page).locator('.pscreen')).toBeVisible(); await expect(page.locator('[data-tostart-card], [data-tostartline], [data-connsay]')).toHaveCount(0);
  await home(page); await expect(page.locator('[data-tostart-card], [data-tostartline]')).toHaveCount(0);
});

test('Join a game says what others can see, on the same screen', async ({ app, page }) => {
  await open(page);
  await drawer(page).locator('.startscreen').getByRole('button', { name: /Join a game/ }).click();
  const say = page.locator('.modal [data-connsay]'); await expect(say.locator('p')).toHaveText(CONN_LINE);
  await say.locator('summary').click(); await expect(say.locator('li')).toHaveText(CONN_POINTS); await shots(page, 'join', '.modal [data-connsay]');
  await page.locator('.modal').getByRole('button', { name: 'Cancel' }).click(); await expect(page.locator('.modal')).toHaveCount(0);
});

test('@quick the page asks no other site for anything before a table is opened: the lettering is our own copy', () => {
  for (const f of ['index.html', 'src/game/boot.js', 'src/game/look.css', 'src/game/flow.css', 'src/app.css']) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/(href|src|url|import)\W{0,4}["'(]https?:/);
  expect(fs.readFileSync('src/game/boot.js', 'utf8')).not.toContain('googleapis'); expect(fs.readFileSync('vendor/fonts/grenze.css', 'utf8')).not.toContain('http');
});
test('whoever comes by a link is asked for a name and nothing else; another code is a tap away (320 px)', async ({ app, page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await app.open({ query: 'tablenet=loopback' });
  const code = 'TBL1.' + Buffer.from(JSON.stringify({ l: 'x'.repeat(22), p: 'y'.repeat(22), a: 'pretty-dice' })).toString('base64url'), url = page.url() + '#' + code; await page.goto('about:blank'); await page.goto(url);
  const box = page.locator('.modal', { hasText: 'Join table' }), text = box.locator('textarea'); await expect(box.getByPlaceholder('Your name')).toBeVisible(); await expect(text).toBeHidden(); await expect(box.getByRole('button', { name: /camera|photo/ })).toHaveCount(0);
  await expect(box.getByRole('button')).toHaveText(['Join', 'Use another code', 'Cancel']); await page.screenshot({ path: 'test-results/shots/join-by-link.png' });
  expect(await box.evaluate(n => [n.scrollWidth <= n.clientWidth + 1, ...[...n.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect().height >= 44)])).toEqual([true, true, true, true]);
  await box.getByRole('button', { name: 'Join', exact: true }).click(); await expect(box).toContainText('Enter your name first.');
  await box.getByPlaceholder('Your name').fill('Gus'); await box.getByPlaceholder('Your name').press('Enter'); await expect(box).toContainText('Contacting the table…');
  await box.getByRole('button', { name: 'Use another code' }).click(); await expect(text).toBeVisible(); await expect(text).toHaveValue(new RegExp(code.slice(0, 12)));
});
