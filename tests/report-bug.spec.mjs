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
  expect(ctx).toMatch(/Version: 4\.4 \(engine e\d+\)/);
  expect(ctx).toMatch(/Device: (desktop|mobile)/);
  expect(ctx).toMatch(/Room: (Design|Play)/);
  expect(ctx).toMatch(/Screen: \d+x\d+/);
  expect(ctx).not.toMatch(/@/);
  const yml = fs.readFileSync(new URL('../.github/ISSUE_TEMPLATE/bug.yml', import.meta.url), 'utf8');
  for (const id of ['did', 'saw', 'expected', 'context']) expect(yml).toContain(`id: ${id}`);
  expect(yml).toContain('labels: ["bug"]');
});
