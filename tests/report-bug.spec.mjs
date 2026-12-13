// PD-248: the menu has a Report a bug link to the GitHub issue form, with the context prefilled (and no private data).
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
test('@quick Report a bug is a new-tab link to the issue form with version and device context', async ({ app }) => {
  await app.open();
  const a = app.page.locator('#bugbtn');
  await expect(a).toHaveAttribute('target', '_blank');
  await a.focus();                                   // refreshes the href
  const u = new URL(await a.getAttribute('href'));
  expect(u.origin + u.pathname).toBe('https://github.com/ryanlavering/pretty_dice/issues/new');
  expect(u.searchParams.get('template')).toBe('bug.yml');
  const ctx = u.searchParams.get('context');
  expect(ctx).toMatch(/Version: 4\.3\.1 \(engine e\d+\)/);
  expect(ctx).toMatch(/Device: (desktop|mobile)/);
  expect(ctx).toMatch(/Room: (Design|Play)/);
  expect(ctx).toMatch(/Screen: \d+x\d+/);
  expect(ctx).not.toMatch(/@/);
  const yml = fs.readFileSync(new URL('../.github/ISSUE_TEMPLATE/bug.yml', import.meta.url), 'utf8');
  for (const id of ['did', 'saw', 'expected', 'context']) expect(yml).toContain(`id: ${id}`);
  expect(yml).toContain('labels: ["bug"]');
});
test('Report a bug opens a small sheet: Copy debug info is optional, Open GitHub stays a new-tab link and says whether debug info was copied', async ({ app, page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await app.open({ seed: 5, query: 'demo=wizard' });
  await page.locator('#bugbtn').dispatchEvent('click');   // the menu item sits in the drawer, whose slide-in never counts as stable in lite mode await expect(page.locator('#bugsheet')).toBeVisible();
  const ctx0 = new URL(await page.locator('#bugopen').getAttribute('href')).searchParams.get('context'); expect(ctx0).toContain('Debug info: not included');
  await page.locator('#bugcopy').click(); await expect(page.locator('#bugstat')).toContainText('Copied');
  const ctx1 = new URL(await page.locator('#bugopen').getAttribute('href')).searchParams.get('context'); expect(ctx1).toContain('pasted in the form');
  const clip = await page.evaluate(() => navigator.clipboard.readText()); const blob = JSON.parse(clip); expect(blob.fmt).toBe('pd-replay/1'); expect(blob.anon).toBe(true);
  await expect(page.locator('#bugopen')).toHaveAttribute('target', '_blank');
  await page.locator('#bugclose').click(); await expect(page.locator('#bugsheet')).toBeHidden();
});
