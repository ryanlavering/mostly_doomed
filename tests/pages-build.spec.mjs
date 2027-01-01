// The published site (scripts/build-pages.sh): the game under /main/ with only relative URLs, so that it works under /mostly_doomed/. Built from
// the commit checked out here. The published page renames storage (scripts/pages-head.py): what bring.js reads there is checked too.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe' }).toString().trim();
let dir, server, base;

test.beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'md-pages-'));
  const clone = join(dir, 'clone'), site = join(dir, 'site');
  git(repo, 'clone', '--quiet', '--shared', '--no-tags', repo, clone);
  git(clone, 'update-ref', 'refs/remotes/origin/main', git(repo, 'rev-parse', 'HEAD'));   // main is what is being tested
  git(clone, 'checkout', '--quiet', '--detach', git(repo, 'rev-parse', 'HEAD'));
  execFileSync('bash', ['scripts/build-pages.sh', site], { cwd: clone, stdio: 'pipe' });
  server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith('/mostly_doomed/') || path.includes('..')) { res.writeHead(404).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    try { const body = await readFile(join(site, path.slice('/mostly_doomed/'.length))); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/mostly_doomed/`;
});
test.afterAll(async () => { if (server) server.close(); if (dir) await rm(dir, { recursive: true, force: true }); });

async function openMain(page) {
  const bad = []; page.on('pageerror', e => bad.push(e.message)); page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) bad.push(r.status() + ' ' + r.url()); });
  await page.goto(base + 'main/?libs=local&tablenet=loopback');
  await page.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
  return bad;
}

test('@quick the built site: a page of links, and the game under main/ with its build stamp and nothing missing', async ({ page }) => {
  await page.goto(base); await expect(page.getByRole('link', { name: 'Play the newest build' })).toBeVisible();
  const bad = await openMain(page);
  expect(await page.evaluate(() => window.__PD_BUILD)).toMatch(/^main-[0-9a-f]+$/);
  await expect(page.locator('#tabledrawer [data-start="New game"]')).toBeVisible();
  await page.locator('#tabledrawer [data-start="New game"]').click(); await page.locator('.gflow [data-who="Just me"]').click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 15000 });
  await page.waitForLoadState('networkidle');
  expect(bad).toEqual([]);
});

test('@quick MD-124: the guide has an address of its own that outlives a build, with its look, its lettering and its pictures', async ({ page }) => {
  const bad = []; page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) bad.push(r.status() + ' ' + r.url()); });
  await page.goto(base); await page.getByRole('link', { name: 'How to play' }).click(); await expect(page).toHaveURL(base + 'guide/'); await expect(page.getByRole('heading', { level: 1 })).toHaveText('How to play Mostly Doomed');
  expect(await page.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => 0); } await document.fonts.ready; return [[...document.images].filter(i => !i.naturalWidth).map(i => i.src), document.fonts.check("40px 'Grenze Gotisch'")]; })).toEqual([[], true]); expect(bad).toEqual([]);
});

test('@quick MD-283: every page of the site has its icon, for a tab and for a home screen', async ({ page }) => {
  for (const at of ['', 'main/', 'guide/']) {
    await page.goto(base + at);
    const got = await page.evaluate(async () => Promise.all([...document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]')].map(async l => { const r = await fetch(l.href), i = new Image(); i.src = l.type === 'image/svg+xml' ? 'data:image/svg+xml,' + encodeURIComponent(await r.text()) : URL.createObjectURL(await r.blob()); await i.decode(); return [l.rel, r.status, i.naturalWidth > 0]; })));
    expect(got, at).toEqual([['icon', 200, true], ['icon', 200, true], ['apple-touch-icon', 200, true]]);
  }
});

const bag = (...names) => JSON.stringify({ format: 'pretty-dice-bag', version: 1, sets: [], designs: [], log: [], characters: names.map((name, i) => ({ id: 'id-' + name, name, species: 'Human', class: 'Fighter', level: i + 1, stats: {}, hp: { max: 10, cur: 10 }, items: [] })), packs: [] });
const seed = (page, data) => page.addInitScript(data => { if (sessionStorage.getItem('seeded')) return; for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); }, data);
const mine = page => page.evaluate(() => window.__pd.charOps.list().map(c => c.name));

test('published: characters made on the page before this repository are there at the first start, and the real Pretty Dice bag can be read', async ({ page }) => {
  const theirs = bag('Piet'), before = bag('Olga', 'Sam');
  await seed(page, { 'prettydice.bag.v1': theirs, 'md@main:prettydice.bag.v1': before, 'md@main:pd.table.cid': 'id-Sam' });
  const bad = await openMain(page);
  expect((await mine(page)).sort()).toEqual(['Olga', 'Sam']);
  expect(await page.evaluate(() => localStorage.getItem('md.table.cid'))).toBe('id-Sam');
  await page.locator('#tabledrawer [data-start="Characters"]').click();
  const box = page.locator('#charlist .lbring'); await expect(box.locator('summary')).toHaveText('Bring from Pretty Dice (1)');
  await box.locator('summary').click(); await box.getByRole('button', { name: 'Bring Piet' }).click();
  await expect(box).toHaveCount(0); expect((await mine(page)).sort()).toEqual(['Olga', 'Piet', 'Sam']);
  // copies only: what was there is as it was, and a second start brings nothing back
  const kept = () => page.evaluate(() => [Object.prototype.hasOwnProperty.call(localStorage, 'prettydice.bag.v1') && localStorage['prettydice.bag.v1'], localStorage['md@main:prettydice.bag.v1']]);
  expect(await kept()).toEqual([theirs, before]);
  await page.evaluate(() => { window.__pd.charOps.remove('id-Sam'); window.__pd.save(); });
  await page.reload(); await page.waitForFunction(() => window.__ready === true);
  expect((await mine(page)).sort()).toEqual(['Olga', 'Piet']);
  expect(bad).toEqual([]);
});
