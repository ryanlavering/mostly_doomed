// The published site (scripts/build-pages.sh): the game at the root, stamped, with only relative URLs, so that it works under /mostly_doomed/.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

test('@quick the built site boots under a sub-path, with its build stamp and nothing missing', async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), 'md-pages-'));
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith('/mostly_doomed/') || path.includes('..')) { res.writeHead(404).end(); return; }
    const file = join(dir, path.slice('/mostly_doomed/'.length) || 'index.html');
    try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file)); } catch { res.writeHead(404).end(); }
  });
  try {
    execFileSync('bash', ['scripts/build-pages.sh', dir], { cwd: repo, stdio: 'pipe' });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const bad = []; page.on('pageerror', e => bad.push(e.message)); page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) bad.push(r.status() + ' ' + r.url()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/mostly_doomed/?libs=local&tablenet=loopback`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    expect(await page.evaluate(() => window.__PD_BUILD)).toMatch(/^main-[0-9a-f]+$/);
    await expect(page.locator('#tabledrawer [data-start="Just me"]')).toBeVisible();
    await page.locator('#tabledrawer [data-start="Just me"]').click(); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    expect(bad).toEqual([]);
  } finally { server.close(); await rm(dir, { recursive: true, force: true }); }
});
