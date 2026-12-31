// MD-19: two players on one phone (docs/design/one-phone-two-players.md): a DM, and a phone with two characters.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet, closeSheet } from './helpers/table.mjs';
import { nextHolder } from '../src/table/owners.js';

test('@quick the phone goes to whoever is asked something, else to whose turn it is', () => {
  const p = (cid, asks = 0, turn = false) => ({ cid, asks, turn });
  expect(nextHolder([p('a'), p('b')], 'a')).toBe(null);
  expect(nextHolder([p('a'), p('b', 0, true)], 'a')).toBe('b');
  expect(nextHolder([p('a', 0, true), p('b')], 'a')).toBe(null);
  expect(nextHolder([p('a', 0, true), p('b', 1)], 'a')).toBe('b');     // another's save comes before one's own turn
  expect(nextHolder([p('a', 1), p('b', 1)], 'a')).toBe(null);          // the holder answers first
  expect(nextHolder([p('a', 1), p('b', 0, true)], 'a')).toBe(null);
  expect(nextHolder([p('a', 0, true), p('b')], 'b')).toBe('a');        // and back once theirs is answered
});

const cards = page => page.evaluate(() => Object.entries(window.__pdTable.view().game.cards).map(([id, c]) => ({ id, cid: c.card.cid, name: c.card.name, of: c.of, away: c.away })));
const game = page => page.evaluate(() => window.__pdTable.view().game);
const submit = (page, k, d) => page.evaluate(([k, d]) => window.__pdTable.submit(k, d), [k, d]);
/** The cover is up for `name`, and nothing else is there to see, read, focus or tap. */
async function covered(b, name, secret) {
  const cover = b.locator('#passcover');
  await expect(cover.getByRole('button', { name: `I am ${name}`, exact: true })).toBeVisible();
  const tree = await b.locator('body').ariaSnapshot();
  expect(tree).toContain(`Pass the phone to ${name}`);
  for (const s of [secret, 'Party', 'Menu']) if (s) expect(tree.replace(new RegExp(`I am still ${s}`, 'g'), '')).not.toContain(s);
  expect(await b.evaluate(() => [...document.body.children].filter(e => e.id !== 'passcover' && !['SCRIPT', 'STYLE', 'LINK'].includes(e.tagName) && !(e.inert && getComputedStyle(e).visibility === 'hidden')).map(e => e.id || e.tagName))).toEqual([]);
  for (let i = 0; i < 5; i++) { await b.keyboard.press('Tab'); expect(await b.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#passcover'))).toBe(true); }
  await b.keyboard.press('Escape'); await expect(cover).toBeVisible();
  for (const [x, y] of [[5, 5], [200, 400], [350, 30]]) expect(await b.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('#passcover'), [x, y])).toBe(true);
}
const takeIt = async (b, name) => { await b.locator('#passcover').getByRole('button', { name: `I am ${name}`, exact: true }).click(); await expect(b.locator('#passcover')).toHaveCount(0); };
const whose = (b, name) => expect(b.locator('#tabledrawer [data-whose]')).toHaveText(`${name}'s view`);
const noSideScroll = async b => expect(await b.evaluate(() => [...document.querySelectorAll('#tabledrawer .hsheet, #tabledrawer .sbody, #passcover, body')].filter(e => e.offsetParent || e.id === 'passcover').every(e => e.scrollWidth <= e.clientWidth + 1))).toBe(true);
const shot = (page, name) => page.screenshot({ path: `test-results/shots/phone-${name}.png` });

/** A phone with Thorn (its first) and Bryn (added for somebody beside), and the DM. */
async function setUp(app, page, context) {
  const b = await twoPlayers(app, page, context);
  await b.setViewportSize({ width: 390, height: 780 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await b.evaluate(() => { const o = window.__pd.charOps, id = o.create('Bryn'); o.edit(id, { hp: { max: 12, cur: 12 }, ac: 13, class: 'Rogue', level: 2 }); window.__pd.save(); });
  const sheet = await openSheet(b, 'party');
  await sheet.locator('[data-beside]').click();
  await shot(b, 'pick-390');
  await sheet.locator('[data-pick="Bryn"]').getByRole('button', { name: 'Add', exact: true }).click();
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 2);
  return { b, sheet };
}

test('a phone adds a second character, takes it out, undoes that, and passes from a party tile with everything hidden', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const { b, sheet } = await setUp(app, page, context);
  const [first, second] = await cards(page); expect(second).toMatchObject({ name: 'Bryn', of: first.id, away: false, id: `also:${second.cid}` });
  await whose(b, 'Thorn');
  const bryn = sheet.locator('.chc[data-card="Bryn"]');
  await expect(bryn).toContainText('On this phone'); await expect(bryn.getByRole('button', { name: 'Open sheet' })).toHaveCount(0);
  await noSideScroll(b); await shot(b, 'party-390');
  await b.setViewportSize({ width: 320, height: 640 }); await noSideScroll(b); await shot(b, 'party-320'); await b.setViewportSize({ width: 390, height: 780 });
  await bryn.getByRole('button', { name: 'Remove' }).click();
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await sheet.locator('.pundo').scrollIntoViewIfNeeded(); await shot(b, 'undo-390');
  await sheet.getByRole('button', { name: 'Undo: Bryn leaves the party' }).click();
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 2);
  await closeSheet(b); await whose(b, 'Thorn');
  // a tap on one's own tile, outside a fight
  await b.locator(`#tabledrawer [data-mem="c:${second.cid}"]`).click();
  await covered(b, 'Bryn', 'Thorn'); await noSideScroll(b); await shot(b, 'cover-390');
  await b.setViewportSize({ width: 320, height: 640 }); await noSideScroll(b); await shot(b, 'cover-320'); await b.setViewportSize({ width: 390, height: 780 });
  await b.locator('#passcover').getByRole('button', { name: 'I am still Thorn' }).click(); await whose(b, 'Thorn');
  await b.locator(`#tabledrawer [data-mem="c:${second.cid}"]`).click();
  await b.reload(); await b.waitForFunction(() => window.__pdTable && window.__pdTable.active);   // loaded again while covered: still covered
  await covered(b, 'Bryn', 'Thorn');
  await takeIt(b, 'Bryn'); await whose(b, 'Bryn'); await shot(b, 'view-390');
  await b.setViewportSize({ width: 320, height: 640 }); await noSideScroll(b); await shot(b, 'view-320'); await b.setViewportSize({ width: 390, height: 780 });
  // one person for both: no cover
  const one = (await openSheet(b, 'people')).getByRole('checkbox', { name: 'One person plays them all' });
  await one.check(); await one.scrollIntoViewIfNeeded(); await noSideScroll(b); await shot(b, 'one-390'); await closeSheet(b);
  await b.locator(`#tabledrawer [data-mem="c:${first.cid}"]`).click();
  await whose(b, 'Thorn'); await expect(b.locator('#passcover')).toHaveCount(0);
  // the one in hand goes out of the party: covered before the other's view is there
  await (await openSheet(b, 'people')).getByRole('checkbox', { name: 'One person plays them all' }).uncheck(); await closeSheet(b);
  await b.locator(`#tabledrawer [data-mem="c:${second.cid}"]`).click(); await takeIt(b, 'Bryn'); await whose(b, 'Bryn');
  await (await openSheet(b, 'party')).locator('.chc[data-card="Bryn"]').getByRole('button', { name: 'Remove' }).click();
  await expect(b.locator('#passcover').getByRole('button', { name: 'I am Thorn', exact: true })).toBeVisible();
  await expect(b.locator('#passcover').getByRole('button')).toHaveCount(1);
  await takeIt(b, 'Thorn');
});

test('two on one phone in a fight: turns, a save and a vote pass it between them; one leaves and comes back', async ({ app, page, context }) => {
  test.setTimeout(150000);
  const { b } = await setUp(app, page, context);
  await closeSheet(b);
  const [first, second] = await cards(page), T = `c:${first.cid}`, B = `c:${second.cid}`;
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  for (const [key, x] of [[T, 1], [B, 2], ['m:Orc 1', 6]]) expect(await submit(page, 'g/place', { key, x, y: 2 })).not.toBe(false);
  await page.evaluate(rolls => { const t = window.__pdTable; t.submit('g/enc', {}); t.submit('g/init', { rolls }); }, [{ key: T, total: 20 }, { key: B, total: 15 }, { key: 'm:Orc 1', total: 1 }]);   // in one go: between two steps the game rolled its own on a slow machine, and the orc began (GitHub, 2026-12-31)
  await whose(b, 'Thorn'); await expect(b.locator('#passcover')).toHaveCount(0);
  await b.locator('#tabledrawer').getByRole('button', { name: 'End turn', exact: true }).click();
  await covered(b, 'Bryn', 'Thorn'); await takeIt(b, 'Bryn'); await whose(b, 'Bryn');
  await expect(b.locator('#tabledrawer').getByRole('button', { name: 'End turn', exact: true })).toBeVisible();
  // a save for both: the holder first, then the phone goes over
  await submit(page, 'g/tpl', { shape: 'sphere', x: 1, y: 2, size: 20, spell: 'Burst', save: 'dex', dc: 12 });
  await until(page, () => (window.__pdTable.view().game.tpl[0] || { hits: [] }).hits.length >= 2);
  const saved = b.locator('#tabledrawer').getByRole('button', { name: 'Saved', exact: true });
  await expect(saved).toHaveCount(1); await saved.click();
  await covered(b, 'Thorn', 'Bryn'); await takeIt(b, 'Thorn'); await whose(b, 'Thorn');
  await expect(saved).toHaveCount(1); await saved.click();
  await until(page, ([t, k]) => { const s = window.__pdTable.view().game.tpl[0].saves; return s[t] === true && s[k] === true; }, [T, B]);
  // and back to Bryn, whose turn it still is
  await covered(b, 'Bryn', 'Thorn'); await takeIt(b, 'Bryn');
  await submit(page, 'g/tplclose', { id: (await game(page)).tpl[0].id });
  // a vote for each
  await submit(page, 'g/ask', { q: 'Onwards?' });
  const yes = b.locator('#tabledrawer [data-key="vote"]').getByRole('button', { name: 'Yes', exact: true });
  await yes.click();
  await covered(b, 'Thorn', 'Bryn'); await takeIt(b, 'Thorn'); await yes.click();
  await until(page, () => Object.keys(window.__pdTable.view().game.vote.votes).length === 2);
  // Bryn's phone leaves and comes back: both are away, then both are there
  const meta = await b.evaluate(() => window.__pdTable.meta);
  await b.evaluate(() => window.__pdTable.leave());
  await until(page, () => Object.values(window.__pdTable.view().game.cards).every(c => c.away));
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(b, () => window.__pdTable.view().ready);
  await submit(b, 'join', { name: 'Ben' });
  await until(page, () => { const c = Object.values(window.__pdTable.view().game.cards); return c.length === 2 && c.every(x => !x.away); });
  await b.reload(); await b.waitForFunction(() => window.__pdTable && window.__pdTable.active);
  await until(b, () => window.__pdTable.view().ready && Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).length === 2);
});
