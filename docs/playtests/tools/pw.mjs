// Per-role browser driver for the playtest. Usage: node pw.mjs <role> <command> [args...]
// Each role has its own Chromium (own profile dir, own CDP port, one tab). Commands are user-level only.
// Run from the repo root so @playwright/test resolves (npm install first).
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const ROOT = process.env.PT_DIR ? process.env.PT_DIR + '/' : new URL('..', import.meta.url).pathname;   // PT_DIR holds profiles/ and shots/
const ROLES = { dm: 9301, p1: 9302, p2: 9303, p3: 9304 };
const [role, cmd, ...a] = process.argv.slice(2);
const port = ROLES[role];
// Live feed (docs/playtests/tools/live.mjs reads it): every driver command is appended to events.jsonl; say/finding/note/round are free-text events with no browser.
const ev = o => { try { mkdirSync(ROOT, { recursive: true }); appendFileSync(ROOT + 'events.jsonl', JSON.stringify({ t: Date.now(), role, ...o }) + '\n'); } catch {} };
const FREE = ['say', 'note', 'finding', 'round'].includes(cmd);
const LOG = ROOT + 'log/';   // significant-moment screenshots for replay (a say, a finding, a read of the page, an explicit shot); events carry the file name in img
async function capture(pg) { try { mkdirSync(LOG, { recursive: true }); const name = `${Date.now()}-${role}.jpg`; await pg.screenshot({ path: LOG + name, type: 'jpeg', quality: 55, timeout: 5000 }); return name; } catch { return null; } }
const throttle = () => { try { const f = LOG + '.last-' + role, last = existsSync(f) ? +readFileSync(f, 'utf8') : 0; if (Date.now() - last < 2500) return false; writeFileSync(f, String(Date.now())); return true; } catch { return true; } };
if ((!port && !['say', 'note', 'finding', 'round'].includes(cmd)) || !cmd) { console.error('usage: node pw.mjs <dm|p1|p2|p3> <open|shot|text|snap|click|clickxy|type|press|drag|wheel|size|close|select|selects|fill|fields|clickx|say|finding|note|round> ...  (say "play-log line"; finding "title" [severity] [detail]; note/round are for the table runner)'); process.exit(2); }
const up = () => fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.ok, () => false);
if (FREE) {
  let img = null;
  if ((cmd === 'say' || cmd === 'finding') && port && await up()) { try { const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5000 }); const pg = b.contexts()[0].pages()[0]; if (pg) img = await capture(pg); await b.close().catch(() => {}); } catch {} }
  ev({ ...(cmd === 'finding' ? { type: 'finding', title: a[0] || '', sev: a[1] || '', detail: a[2] || '' } : { type: cmd, text: a.join(' ') }), ...(img ? { img } : {}) }); console.log('logged' + (img ? ' (+screenshot)' : '')); process.exit(0);
}
async function launch(url, vp) {
  if (await up()) return;
  const dir = ROOT + 'profiles/' + role; mkdirSync(dir, { recursive: true });
  const exe = process.env.PT_GPU ? chromium.executablePath().replace('chromium-', 'chromium_headless_shell-').replace('chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell') : chromium.executablePath();   // PT_GPU: Playwright's headless shell
  const p = spawn(exe, [...(process.env.PT_GPU ? [] : ['--headless=new']), `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, `--window-size=${vp[0]},${vp[1]}`,
    ...(process.env.PT_GPU ? ['--use-gl=angle', '--use-angle=gl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),   // default CPU SwiftShader; PT_GPU=1 tries the WSL2 GPU (Mesa d3d12) but the app fails to start there in the full Chrome (shader log null); it works in Playwright's headless shell
    '--ignore-gpu-blocklist', '--no-first-run', '--no-sandbox', url], { detached: true, stdio: 'ignore', env: process.env.PT_GPU ? { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib:' + (process.env.LD_LIBRARY_PATH || ''), MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA' } : process.env });
  p.unref();
  for (let i = 0; i < 100 && !(await up()); i++) await new Promise(r => setTimeout(r, 200));
}
if (cmd === 'open') {
  const url = a[0], vp = (a[1] || '1280x800').split('x').map(Number);
  await launch(url, vp);
}
if (!(await up())) { console.error(`no browser for ${role}; run: node pw.mjs ${role} open <url> [WxH]`); process.exit(1); }
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] || await ctx.newPage();
const out = s => console.log(s);
try {
  switch (cmd) {
    case 'open': { const vp = (a[1] || '1280x800').split('x').map(Number); await page.setViewportSize({ width: vp[0], height: vp[1] });
      if (!page.url().startsWith(a[0].split('?')[0])) await page.goto(a[0]); await page.waitForTimeout(4000); out('opened ' + page.url()); break; }
    case 'size': { const vp = a[0].split('x').map(Number); await page.setViewportSize({ width: vp[0], height: vp[1] }); out('ok'); break; }
    case 'shot': { const f = ROOT + 'shots/' + (a[0] || role + '.png'); await page.screenshot({ path: f }); out(f); break; }
    case 'text': out((await page.locator('body').innerText()).slice(0, 6000)); break;       // what is visible on the page, as text
    case 'snap': out((await page.locator('body').ariaSnapshot()).slice(0, 8000)); break;      // accessibility tree: buttons, fields, labels
    case 'click': await page.getByText(a[0], { exact: a[1] === 'exact' }).first().click({ timeout: 8000 }); out('clicked'); break;   // by visible text
    case 'clickrole': await page.getByRole(a[0], { name: a[1] }).first().click({ timeout: 8000 }); out('clicked'); break;            // clickrole button "Roll"
    case 'clickx': await page.getByRole(a[0], { name: a[1], exact: true }).first().click({ timeout: 8000 }); out('clicked'); break;
    case 'clickxy': await page.mouse.click(+a[0], +a[1]); out('clicked'); break;
    case 'type': await page.keyboard.type(a[0]); out('typed'); break;
    case 'press': await page.keyboard.press(a[0]); out('pressed'); break;
    case 'drag': { const [x1, y1, x2, y2] = a.map(Number); await page.mouse.move(x1, y1); await page.mouse.down();
      for (let i = 1; i <= 8; i++) { await page.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8); await page.waitForTimeout(25); }
      await page.mouse.up(); out('dragged'); break; }
    case 'wheel': await page.mouse.wheel(0, +a[0]); out('scrolled'); break;
    case 'selects': out(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('select')].map((e, i) => ({ i, id: e.id, near: (e.closest('label,div')?.innerText || '').slice(0, 40).replace(/\n/g, ' '), value: e.value, options: [...e.options].map(o => o.text).slice(0, 20), visible: !!e.offsetParent }))), null, 0)); break;
    case 'select': { const el = page.locator('select').nth(+a[0]); await el.scrollIntoViewIfNeeded(); await el.selectOption({ label: a[1] }); out('selected'); break; }   // select <index from 'selects'> "<option text>"
    case 'fill': { const el = page.locator('input:visible, textarea:visible').nth(+a[0]); await el.fill(a[1]); out('filled'); break; }   // fill <nth visible field> "<text>"
    case 'fields': out(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('input,textarea')].filter(e => e.offsetParent).map((e, i) => ({ i, id: e.id, ph: e.placeholder, v: e.value.slice(0, 30) }))), null, 0)); break;
    case 'wait': await page.waitForTimeout(+a[0] * 1000); out('waited'); break;
    case 'close': await browser.close().catch(() => {}); out('closed'); break;
    default: out('unknown command');
  }
  { const look = ['snap', 'text', 'shot', 'wait', 'selects', 'fields'].includes(cmd), img = (cmd === 'shot' || ((cmd === 'snap' || cmd === 'text') && throttle())) ? await capture(page) : null;
    ev({ type: look ? 'look' : 'act', cmd, arg: a.join(' ').slice(0, 120), ...(img ? { img } : {}) }); }
} catch (e) { out('ERROR: ' + e.message.split('\n')[0]); ev({ type: 'act', cmd, arg: a.join(' ').slice(0, 120), error: e.message.split('\n')[0].slice(0, 120) }); }
await browser.close().catch(() => {});   // detaches from CDP (does not kill the browser when connected over CDP? see close)
