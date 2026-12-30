// MD-200: "Report a bug" stands in the menu; the form is filled in with where one was; the debug info has no invite, no ids, and typed names only when asked for.
import { existsSync, readFileSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { justMe, openSheet, sheetBody, createMap, randomIntoParty } from './helpers/table.mjs';
import { debugState, typedNames, pack, unpack, formLink, LIMIT } from '../src/table/bugreport.js';

const view = { members: [{ uid: 'uid-aaaa', name: 'Robin' }], game: { dm: 'uid-aaaa', cards: { 'uid-aaaa': { card: { cid: 'x', name: 'Ada Thorn' } } }, elog: ["Ada hits. Robin's Ada Thorn falls. Adage stays."], pos: { 'c:x': { x: 1 } }, odd: 'ROOM1234 here' } };
test('@quick MD-200: names, people and the table itself are not in the debug info', async () => {
  const s = JSON.stringify(debugState(view, { hide: ['ROOM1234', undefined, ''] })); for (const no of ['Robin', 'Thorn', 'Ada ', 'uid-aaaa', 'ROOM1234']) expect(s).not.toContain(no); expect(s).toContain('Hero1 hits. Player1\'s Hero1 falls. Adage stays.');
  const open = JSON.stringify(debugState(view, { anon: false, hide: ['ROOM1234'] })); expect(open).toContain('Ada Thorn'); expect(open).not.toContain('uid-aaaa'); expect(open).not.toContain('ROOM1234'); expect(typedNames({})).toEqual([]);
  const small = debugState(view), big = { ...small, pad: 'abc '.repeat(LIMIT / 3) }; expect(await unpack(await pack(small))).toEqual(small); const z = await pack(big); expect(z.length).toBeLessThan(LIMIT); expect(await unpack(z)).toEqual(big); await expect(unpack('{}')).rejects.toThrow();
});
test('@quick MD-200: the link opens the one form there is, filled in', () => {
  const u = new URL(formLink({ version: 'v', rules: '5e', role: 'player', where: 'on the map', screen: '1x1', browser: 'b' }, true)); expect(u.origin + u.pathname).toBe('https://github.com/ryanlavering/mostly_doomed/issues/new'); expect(existsSync(new URL('../.github/ISSUE_TEMPLATE/' + u.searchParams.get('template'), import.meta.url))).toBe(true);
  expect(readFileSync(new URL('../.github/ISSUE_TEMPLATE/bug.yml', import.meta.url), 'utf8')).toContain('id: context'); expect(u.searchParams.get('context')).toContain('Where: on the map'); expect(u.searchParams.get('context')).toContain('copied, paste it below');
});
for (const [w, h] of [[390, 760], [320, 600]]) test(`MD-200: from the menu to the form at ${w}: it fits, survives the game's redraws, and copies`, async ({ app, page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await createMap(page); await randomIntoParty(page);
  await openSheet(page, 'menu'); await page.screenshot({ path: `test-results/shots/bug-menu-${w}.png` }); await page.locator('#tabledrawer [data-go="bug"]').click(); const s = sheetBody(page, 'bug'); await expect(s).toBeVisible();
  await expect(s.locator('[data-bugopen]')).toHaveAttribute('target', '_blank'); expect(new URL(await s.locator('[data-bugopen]').getAttribute('href')).searchParams.get('context')).toContain('Where: on the map');
  await s.locator('[data-bugcopy]').click(); await expect(s.locator('[data-bugsaid]')).toContainText('Copied'); await expect(s.locator('[data-bugsaid]')).toBeInViewport({ ratio: 1 }); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/elog', { text: 'a bot did something' }); t.emit('state'); }); await expect(s.locator('[data-bugsaid]')).toContainText('Copied');
  const { text, meta, name } = await page.evaluate(async () => { const t = window.__pdTable; return { text: await navigator.clipboard.readText(), meta: t.meta, name: Object.values(t.view().game.cards)[0].card.name }; }), full = JSON.stringify(await unpack(text)); expect(full).not.toContain(name); for (const k of ['roomId', 'password', 'tableId']) expect(full, k).not.toContain(meta[k]); expect(full).toContain('Hero1');
  for (const b of await s.locator('a, button, label').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); expect(await page.locator('#tabledrawer').evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0); await page.screenshot({ path: `test-results/shots/bug-${w}.png` });
  await page.locator('#tabledrawer .sback').click(); await expect(sheetBody(page, 'menu')).toBeVisible();
});
