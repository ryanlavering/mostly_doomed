// MD-27: "Your monsters" on a phone: made, changed, deleted with Undo, kept over a reload, carried to a file, placed and fought with.
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on, createMap, placeToken, done, openMore, closeSheet } from './helpers/table.mjs';

const SHOTS = 'test-results/shots/md27-';
const box = page => page.locator('.monbox');
const field = (page, k) => box(page).locator(`[data-f="${k}"]`);
/* no sideways scroll, nothing to tap under 44 px, no text under 14 px */
const fits = page => box(page).evaluate(b => { const body = b.querySelector('.monbody'); return { wide: body.scrollWidth - body.clientWidth > 0, low: [...b.querySelectorAll('button, select, input[type=text], summary, label.tick')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent || e.dataset.f), small: [...b.querySelectorAll('*')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.textContent) }; });
const OK = { wide: false, low: [], small: [] };

for (const [width, height] of [[390, 844], [320, 640]]) test(`at ${width} px: copy a goblin, change it, see what is wrong, save; a half-typed one comes back after a reload; delete and Undo; to a file and back`, async ({ app, page }) => {
  page.setDefaultTimeout(15000); await page.setViewportSize({ width, height }); await app.open();
  const about = async () => { await page.locator('.startscreen').getByRole('button', { name: 'About' }).click(); await page.locator('.gflow [data-mine]').click(); await expect(box(page)).toBeVisible(); };
  const own = () => page.evaluate(() => window.__pd.ownMonsters(['Gristle', 'Goblin copy', 'Mud Thing']).map(m => [m.name, m.ac, m.hp, m.attacks.length]));
  await about(); await expect(box(page)).toContainText('None yet'); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `empty-${width}.png` });
  await box(page).getByLabel('Copy a monster').selectOption('Goblin'); await expect(field(page, 'name')).toHaveValue('Goblin copy'); await expect(field(page, 'ac')).toHaveValue('15'); await expect(field(page, 'hp')).toHaveValue('2d6');
  expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `form-${width}.png` });
  expect(await box(page).locator('[data-f="traits"]').evaluate(e => getComputedStyle(e).paddingTop)).toBe('8px');   // the text sat on the upper edge
  await field(page, 'name').fill('Goblin'); await field(page, 'ac').fill('99'); await field(page, 'atk.0.damage').fill('lots'); await box(page).locator('[data-save]').click();
  await expect(box(page).locator('[data-err="name"]')).toContainText('already'); await expect(box(page).locator('[data-err="ac"]')).toContainText('1 to 30'); await expect(box(page).locator('[data-err="atk.0.damage"]')).toContainText('1d8+2');
  await page.screenshot({ path: SHOTS + `errors-${width}.png` });
  await field(page, 'name').fill('Gristle'); await expect(box(page).locator('[data-err="name"]')).toBeHidden(); await field(page, 'ac').fill('16'); await field(page, 'atk.0.damage').fill('1d8+2');
  await field(page, 'atk.0.mode').selectOption('ranged'); await expect(field(page, 'atk.0.range')).toBeVisible(); await box(page).getByRole('checkbox', { name: 'A hit also asks' }).first().check(); await expect(field(page, 'atk.0.dc')).toBeVisible();
  await field(page, 'atk.0.sdamage').fill('2d6'); await box(page).locator('[data-f="atk.0.dc"]').scrollIntoViewIfNeeded(); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `attack-${width}.png` });
  await box(page).getByText('Resistances and immunities').click(); await box(page).getByRole('group', { name: 'Immune to' }).getByRole('button', { name: 'Poison' }).click(); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `resist-${width}.png` });
  await box(page).locator('[data-save]').click(); await expect(box(page).getByRole('status')).toHaveText('Gristle is saved.'); expect(await own()).toEqual([['Gristle', 16, 7, 2]]);
  expect(await page.evaluate(() => [window.__pd.monsterInfo('Gristle').attacks[0].save.damage, window.__pd.damageFor({ monster: 'Gristle' }, 9, 'poison').applied])).toEqual(['2d6', 0]);

  /* half typed, the page goes away, it is still there */
  await box(page).getByRole('button', { name: 'New monster' }).click(); await field(page, 'name').fill('Mud Thing'); await field(page, 'cr').selectOption('3'); await box(page).getByRole('button', { name: 'Fill in typical numbers for CR 3' }).click();
  await expect(field(page, 'hp')).toHaveValue('60'); await box(page).getByRole('button', { name: 'Undo' }).click(); await expect(field(page, 'hp')).toHaveValue('15'); await field(page, 'hp').fill('31');
  await page.reload(); await app.ready(); await about(); await expect(box(page).locator('.draft')).toContainText('Mud Thing'); await page.screenshot({ path: SHOTS + `list-${width}.png` }); expect(await fits(page)).toEqual(OK);
  await box(page).getByRole('button', { name: 'Go on with Mud Thing' }).click(); await expect(field(page, 'hp')).toHaveValue('31'); await box(page).locator('[data-save]').click(); await expect(box(page).locator('.draft')).toHaveCount(0);
  expect((await own()).map(x => x[0])).toEqual(['Gristle', 'Mud Thing']);

  /* change, delete, Undo */
  await box(page).getByRole('button', { name: 'Edit Gristle' }).click(); await field(page, 'ac').fill('17'); await box(page).locator('[data-save]').click(); expect((await own())[0][1]).toBe(17);
  await box(page).getByRole('button', { name: 'Delete Gristle' }).click(); expect((await own()).map(x => x[0])).toEqual(['Mud Thing']); await box(page).getByRole('button', { name: 'Undo' }).click(); expect((await own()).map(x => x[0]).sort()).toEqual(['Gristle', 'Mud Thing']);

  /* to a file, and in again */
  const [dl] = await Promise.all([page.waitForEvent('download'), box(page).getByRole('button', { name: 'Save to a file' }).click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8'), pack = JSON.parse(text); expect(pack.id).toBe('my-monsters'); expect(pack.monsters.map(m => m.name).sort()).toEqual(['Gristle', 'Mud Thing']);
  for (const n of ['Gristle', 'Mud Thing']) await box(page).getByRole('button', { name: `Delete ${n}` }).click();
  await box(page).getByLabel('Monster file').setInputFiles({ name: 'm.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await expect(box(page).getByRole('status')).toContainText('Added: '); expect(await own()).toHaveLength(2);
  await box(page).getByRole('button', { name: '‹ Back' }).click(); await expect(box(page)).toHaveCount(0); await expect(page.locator('.gflow [data-mine]')).toHaveText('Your monsters (2)');
});

test('one made from the map editor is placed, stays the DM\'s secret, and attacks as a bot with its own numbers', async ({ app, page, context }) => {
  page.setDefaultTimeout(20000); const b = await twoPlayers(app, page, context); await page.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  const cv = page.locator('#tabledrawer canvas'), cell = async (x, y) => cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 }));
  await placeToken(page, 'Thorn'); await cell(1, 1); await done(page);
  await placeToken(page, null); const pick = page.locator('#tabledrawer select[aria-label="New monster"]');
  await page.setViewportSize({ width: 320, height: 640 }); await expect(pick).toBeVisible(); await page.evaluate(() => document.querySelector('#tabledrawer select[aria-label="New monster"]').scrollIntoView({ block: 'nearest' })); await page.screenshot({ path: SHOTS + 'maptool-320.png' }); await page.setViewportSize({ width: 390, height: 844 });
  await pick.selectOption({ label: 'Make your own…' }); await box(page).getByRole('button', { name: 'New monster' }).click();
  await field(page, 'name').fill('Ember Hound'); await field(page, 'hp').fill('77'); await field(page, 'ac').fill('19');
  await field(page, 'atk.0.name').fill('Cinder Bite'); await field(page, 'atk.0.toHit').fill('30'); await field(page, 'atk.0.damage').fill('1d4+1'); await field(page, 'atk.0.type').selectOption('fire'); await field(page, 'traits').fill('Smells of smoke.');
  await box(page).locator('[data-save]').click(); await expect(box(page)).toHaveCount(0);
  await expect(page.locator('#tabledrawer')).toContainText('Ember Hound 1: tap its square. Smells of smoke.'); await cell(2, 1); await done(page); await until(b, () => !!window.__pdTable.view().game.pos['m:Ember Hound 1']);
  expect(await page.evaluate(() => (window.__pd.bag.init.rows || []).filter(r => r.kind !== 'pc').map(r => [r.name, r.ac, r.hp.max]))).toEqual([['Ember Hound 1', 19, 77]]);
  /* players see none of it */
  const seen = await b.evaluate(() => JSON.stringify(window.__pdTable.view().game)); expect(seen).not.toContain('Smells of smoke'); expect(seen).not.toContain('"ac":19'); expect(seen).not.toContain('"max":77');
  /* another device takes over as DM: the monster goes with the role, and fights there with its own numbers */
  expect(await b.evaluate(() => window.__pd.monsterInfo('Ember Hound'))).toBeNull();
  await openMore(page, 'device'); await page.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: 'Ben' }); await page.getByRole('button', { name: 'Hand over' }).click(); await closeSheet(page); await closeSheet(b);
  await b.getByRole('button', { name: 'Accept' }).click(); await until(b, () => window.__pdTable.view().game.dm === window.__pdTable.view().me);
  expect(await b.evaluate(() => window.__pd.monsterInfo('Ember Hound').attacks[0].name)).toBe('Cinder Bite');
  await b.evaluate(() => { localStorage.setItem('md.table.automon', '1'); window.__pdTable.submit('g/enc', {}); }); await until(b, () => (window.__pdTable.view().game.enc || {}).phase);
  await expect.poll(async () => b.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e && e.phase === 'combat' && e.order[e.turn] && e.order[e.turn][0] === 'c') t.submit('g/endturn', { key: e.order[e.turn] }); return JSON.stringify(t.view().game); }), { timeout: 40000 }).toContain('Cinder Bite');
  await b.screenshot({ path: SHOTS + 'fight.png' });
});
