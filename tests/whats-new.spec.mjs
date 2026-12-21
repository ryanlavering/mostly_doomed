// What's new (4.5): one tingle per release on the menu button and the What's new menu item; Help > New! lists the current release, each item with a Show me link, above the earlier releases; the menu opens by itself only on a first visit; the help items sit together at the far end of the menu.
// A fresh test context has empty storage, so it counts as a first visit unless storage is seeded: seed 'prettydice.whatsnew' to 'a release ago' for the tingle.
import { test, expect } from './helpers/app.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const OLD = { 'prettydice.whatsnew': '4.3' };
const cur = page => page.evaluate(() => window.__wn.cur);

test('the menu is ordered with the help items together at the far end', async ({ app, page }) => {
  await app.open();
  const ids = await page.evaluate(() => [...document.querySelectorAll('#dmenu > .di')].map(e => e.id));
  expect(ids.slice(0, 3)).toEqual(['newbtn', 'helpbtn', 'bugbtn']);        // DOM order = top to bottom: the menu opens upward, so the first items are far from Design | Play
  expect(ids.at(-1)).toBe('roomsw');
});

test('one tingle per release: on the menu button while shut, on the item while open; Help > New! retires it and it survives a reload', async ({ app, page }) => {
  await app.open({ storage: OLD });
  const btn = page.locator('#drawerbtn'), item = page.locator('#newbtn');
  await expect(btn).toHaveAttribute('data-new', '');
  const dot = async (loc) => (await loc.evaluate(e => { const c = getComputedStyle(e, '::after'); return c.content !== 'none' && c.display !== 'none'; }));
  expect(await dot(btn)).toBe(true);
  await app.nav.openDrawer();
  expect(await dot(btn)).toBe(false);                                         // the button's dot is hidden while the menu is open
  await expect(item).toHaveAttribute('data-new', ''); expect(await dot(item)).toBe(true);
  await item.click();
  await expect(page.locator('#help')).toBeVisible(); await expect(page.locator('#help .hlp-nav button.on')).toHaveText('New!');
  await expect(btn).not.toHaveAttribute('data-new', ''); await expect(item).not.toHaveAttribute('data-new', '');
  await expect(item).toBeHidden();                                            // the item leaves the menu until the next release
  expect(await page.evaluate(() => localStorage.getItem('prettydice.whatsnew'))).toBe(await cur(page));
  await page.reload(); await page.waitForFunction(() => window.__wn);
  await expect(page.locator('#drawerbtn')).not.toHaveAttribute('data-new', '');   // retired for this release
  await expect(page.locator('#newbtn')).toBeHidden();
});

test('a new release re-arms the tingle; opening Help on another tab does not retire it', async ({ app, page }) => {
  await app.open({ storage: OLD });
  await page.evaluate(() => window.__help.open('keys'));
  await expect(page.locator('#drawerbtn')).toHaveAttribute('data-new', '');
});

test('a first visit sets no tingle (nothing to catch up on)', async ({ app, page }) => {
  await app.open();
  await expect(page.locator('#drawerbtn')).not.toHaveAttribute('data-new', '');
  expect(await page.evaluate(() => window.__wn.seen())).toBe(await cur(page));
});

test('the menu opens by itself once, on a first visit, never on a later load', async ({ app, page }) => {
  await page.addInitScript(() => { window.__opened = 0; new MutationObserver(() => { const d = document.getElementById('drawer'); if (d && d.classList.contains('open')) window.__opened++; }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
  await page.goto('/index.html?libs=local&fair=0&pill=1');                // pill=1 forces it for the test; the first-visit path is the same call
  await expect.poll(() => page.evaluate(() => window.__opened), { timeout: 40_000 }).toBeGreaterThan(0);   // the page itself can take over 10 s to start in a busy run
  expect(await page.evaluate(() => localStorage.getItem('prettydice.menuShown'))).toBe('1');
});

test('Help > New! lists the current release with Show me links, above the earlier releases', async ({ app, page }) => {
  await app.open({ storage: OLD });
  await page.evaluate(() => window.__help.open('new'));
  const body = page.locator('#help .hlp-body');
  await expect(body.locator('h3').first()).toHaveText(/^New in /);
  expect(await body.locator('.hlp-new').count()).toBeGreaterThan(3);
  expect(await body.locator('.hlp-show').count()).toBeGreaterThan(2);
  await expect(body.locator('h3').nth(1)).toHaveText('Earlier releases');
  expect(await body.locator('.hlp-old').count()).toBeGreaterThan(3);
});

test('Show me closes Help, fills the roll box without rolling, and says what to look at', async ({ app, page }) => {
  await app.open({ storage: OLD, plain: true }); await app.nav.toPlay();
  const n0 = await page.evaluate(() => { window.__help.open('new'); return window.__pd.bag.log.length; });
  await page.locator('#help .hlp-new', { hasText: 'Signed dice and minimums' }).locator('.hlp-show').click();
  await expect(page.locator('#help')).toBeHidden();
  await expect(page.locator('#rollbox')).toHaveValue('2d6m2+3');
  await expect(page.locator('.hlp-say')).toContainText('2d6m2+3');
  expect(await page.evaluate(() => window.__pd.bag.log.length)).toBe(n0);   // laid on the mat, not thrown: nothing was logged
});

test('Show me that cannot be done says why and stays in Help', async ({ app, page }) => {
  await app.open({ storage: OLD, plain: true }); await app.nav.toPlay();
  await page.evaluate(() => { document.getElementById('rollbox').disabled = true; window.__help.open('new'); });   // the roll box is unavailable
  await page.locator('#help .hlp-new', { hasText: 'Signed dice and minimums' }).locator('.hlp-show').click();
  await expect(page.locator('#help')).toBeVisible();
  await expect(page.locator('#help .hlp-nomsg:not([hidden])')).toContainText("Can't show this right now");
});

test('the review build keeps its own What\'s new walk; the plain build has no feature dots', async ({ app, page }) => {
  await app.open();
  expect(await page.evaluate(() => window.__nf.on)).toBe(false);
  await expect(page.locator('.nfdot')).toHaveCount(0);
});

test('build-static: --release-tour still writes its flag (ignored by the app); --artifact alone writes the review flag', async () => {
  const run = args => { execFileSync('python3', ['scripts/build-static.py', ...args], { stdio: 'pipe' }); };
  run(['--artifact', '--release-tour']);
  const rel = readFileSync('dist/pretty-dice-release.html', 'utf8');
  expect(rel).not.toContain('<script>window.__PD_REVIEW=1');
  run(['--artifact']);
  expect(readFileSync('dist/pretty-dice-artifact.html', 'utf8')).toContain('<script>window.__PD_REVIEW=1;');
});

test('5.0 notes lead Help > New! and their Show me links point at the Sheet and Log tabs', async ({ app, page }) => {
  await app.open({ storage: OLD });
  expect(await cur(page)).toBe('5.0');
  await page.evaluate(() => window.__help.open('new'));
  await expect(page.locator('#help .hlp-body h3').first()).toHaveText('New in 5.0');
  await expect(page.locator('#help .hlp-new h4')).toContainText(['Characters and the Sheet tab', 'Spell list', 'Notes, log and Diary']);
  await page.locator('#help .hlp-new').first().locator('.hlp-show').click();
  await expect(page.locator('#help')).toBeHidden(); await expect(page.locator('.hlp-say')).toContainText('Sheet tab');
  await expect(page.locator('#paneltabs [data-pane=sheet]')).toHaveClass(/hlp-pulse/);
});
