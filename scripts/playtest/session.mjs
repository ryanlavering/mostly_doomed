// Playtest driver: one headless mobile browser, a tiny HTTP command port, and a log of everything.
//   node scripts/playtest/session.mjs <scenario> <run-dir> [--root <dir to serve>] [--port <cmd port>]
// The agent never touches Playwright; it runs `node scripts/playtest/pt.mjs <command> ...` (see README.md).
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2), flag = n => { const i = args.indexOf('--' + n); return i < 0 ? null : args.splice(i, 2)[1]; };
const root = path.resolve(flag('root') || process.cwd()), cmdPort = +(flag('port') || 8788), webPort = +(flag('web') || 8789);
const [scenarioName, runDirArg] = args;
const scen = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'scenarios', scenarioName + '.json'), 'utf8'));
const run = path.resolve(runDirArg); fs.mkdirSync(path.join(run, 'shots'), { recursive: true });
const logf = fs.createWriteStream(path.join(run, 'log.jsonl'), { flags: 'a' }), T0 = Date.now();
let seq = 0, shotN = 0;
const log = o => logf.write(JSON.stringify({ t: Date.now() - T0, ...o }) + '\n');
fs.writeFileSync(path.join(run, 'scenario.json'), JSON.stringify({ ...scen, root, startedAt: new Date().toISOString(), commit: (() => { try { return fs.readFileSync(path.join(root, '.git'), 'utf8').slice(0, 80); } catch { return ''; } })() }, null, 1));

const web = spawn('python3', ['-m', 'http.server', String(webPort), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: scen.viewport || { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
// a fixed Math.random, so Populate, bots and monster play repeat; and an event recorder in the page
await ctx.addInitScript(({ seed }) => {
  const nth = +(/^pt(\d+)$/.exec(window.name) || [0, 0])[1]; if (window === top) window.name = 'pt' + (nth + 1);   // window.name survives a reload: each load gets its own dice, still repeatable (run 10: a reload replayed the same fight roll for roll)
  let a = (seed + nth * 7919) >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const desc = el => { if (!el || !el.tagName) return ''; const r = el.getAttribute && (el.getAttribute('role') || ''); const al = el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title') || ''); const tx = (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40); return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (r ? '[' + r + ']' : '') + (al ? '(' + al + ')' : '') + (tx ? ' "' + tx + '"' : ''); };
  const push = o => { try { window.__ptpush && window.__ptpush(o); } catch {} };
  addEventListener('pointerdown', e => push({ k: 'pointerdown', type: e.pointerType, x: Math.round(e.clientX), y: Math.round(e.clientY), target: desc(e.target) }), true);
  addEventListener('pointerup', e => push({ k: 'pointerup', type: e.pointerType, x: Math.round(e.clientX), y: Math.round(e.clientY) }), true);
  addEventListener('click', e => push({ k: 'click', target: desc(e.target.closest && e.target.closest('button,a,summary,label,canvas,[role]') || e.target) }), true);
  addEventListener('keydown', e => push({ k: 'key', key: e.key, target: desc(e.target) }), true);
  addEventListener('change', e => push({ k: 'change', target: desc(e.target), value: String(e.target.value || e.target.checked || '').slice(0, 40) }), true);
  const sc = {}; addEventListener('scroll', e => { const el = e.target === document ? document.scrollingElement : e.target, key = desc(el).split(' ')[0] + (el.className ? '.' + String(el.className).split(' ')[0] : ''); clearTimeout(sc[key]); sc[key] = setTimeout(() => push({ k: 'scroll', el: key, top: Math.round(el.scrollTop || 0), left: Math.round(el.scrollLeft || 0) }), 150); }, true);
  addEventListener('load', () => setTimeout(() => { const t = window.__pdTable; if (t && t.submit && !t.__wrapped) { t.__wrapped = 1; const s = t.submit.bind(t); t.submit = (k, d) => { push({ k: 'op', op: k, d: JSON.stringify(d || {}).slice(0, 200) }); return s(k, d); }; } }, 0));
  setInterval(() => { const t = window.__pdTable; if (t && t.submit && !t.__wrapped) { t.__wrapped = 1; const s = t.submit.bind(t); t.submit = (k, d) => { push({ k: 'op', op: k, d: JSON.stringify(d || {}).slice(0, 200) }); return s(k, d); }; } }, 400);
}, { seed: scen.randomSeed ?? 1 });
await ctx.exposeBinding('__ptpush', (_src, o) => log({ kind: 'event', ...o }));
const page = await ctx.newPage();
try { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); } catch {}   // a fix swapped into the served build must show up on the next reload (run 5: a cached module made a new button do nothing)
page.on('console', m => { if (['error', 'warning'].includes(m.type())) log({ kind: 'console', type: m.type(), text: m.text().slice(0, 300) }); });
page.on('pageerror', e => log({ kind: 'pageerror', text: String(e).slice(0, 300) }));
if (scen.loopbackId) await ctx.addInitScript(id => { try { sessionStorage.setItem('gt.loopback.id', id); } catch {} }, scen.loopbackId);   // the seat of the saved table's DM, whatever the dice seed
for (const [k, v] of Object.entries(scen.storage || {})) await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem('__pt_init')) localStorage.setItem(k, v); }, [k, typeof v === 'string' ? v : JSON.stringify(v)]);
await ctx.addInitScript(() => { try { if (!localStorage.getItem('__pt_init')) localStorage.setItem('__pt_init', '1'); } catch {} });
await page.goto(`http://127.0.0.1:${webPort}/index.html?${scen.query || ''}`);
await page.waitForTimeout(scen.settleMs || 2500);

const gameSummary = () => page.evaluate(() => {
  const t = window.__pdTable, v = t && t.view && t.view(), g = v && v.game; if (!g) return { table: 'not started' };
  const cards = Object.entries(g.cards || {}).map(([u, c]) => ({ who: c.card.name, hp: c.card.hp && c.card.hp.cur + '/' + c.card.hp.max, seat: !!c.seat, bot: !!c.bot, away: !!c.away }));
  return { dm: g.dm === v.me, map: g.map && { w: g.map.w, h: g.map.h, label: g.map.label }, pos: Object.fromEntries(Object.entries(g.pos || {}).map(([k, p]) => [k, p.x + ',' + p.y])), enc: g.enc && { phase: g.enc.phase, round: g.enc.round, turn: g.enc.turn, order: g.enc.order, down: Object.keys(g.enc.down || {}), queue: (g.enc.queue || []).length, report: g.enc.report }, loot: (g.loot || []).map(l => l.id + '@' + l.x + ',' + l.y), found: (g.found || []).map(f => f.label), cards, mode: g.mode, restored: g.restored && g.restored.label };
});
const snapshot = async () => {
  const d = page.locator('#tabledrawer'), vis = await d.isVisible().catch(() => false);
  const tree = vis ? await d.ariaSnapshot().catch(() => '') : await page.locator('body').ariaSnapshot().catch(() => '');
  const scroll = await page.evaluate(() => { const dr = document.querySelector('#tabledrawer'), ms = document.querySelector('#tabledrawer .mapscroll'); return { drawer: dr && { top: Math.round(dr.scrollTop), max: Math.round(dr.scrollHeight - dr.clientHeight) }, map: ms && { l: Math.round(ms.scrollLeft), t: Math.round(ms.scrollTop) }, mode: dr && dr.dataset.mode, bodyClass: document.body.className }; });
  return { scroll, game: await gameSummary(), aria: tree.split('\n').slice(0, 160).join('\n') };
};
const shot = async label => { const f = `shots/${String(++shotN).padStart(3, '0')}-${(label || 'shot').replace(/[^\w-]+/g, '_').slice(0, 40)}.png`; await page.screenshot({ path: path.join(run, f) }); return f; };
const find = (name, o = {}) => { const root = o.in ? page.locator(o.in) : page; return o.exact ? root.getByRole('button', { name, exact: true }).first() : root.getByRole('button', { name }).first(); };

const cmds = {
  async snap() { return snapshot(); },
  async shot({ label }) { return { file: await shot(label), ...(await snapshot()).scroll }; },
  async click({ name, text, exact, within }) { const l = text ? page.getByText(text, { exact: !!exact }).first() : find(name, { exact, in: within }); await l.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await l.click({ timeout: 6000 }); await page.waitForTimeout(400); return { ok: true }; },
  async tap({ x, y }) { await page.touchscreen.tap(+x, +y); await page.waitForTimeout(400); return { ok: true }; },
  async cell({ x, y }) {   // tap a map cell; it is first scrolled clear of the sticky strip (run 8: a hidden cell's tap landed on Attack)
    const p = await page.evaluate(([x, y]) => { const cv = document.querySelector('#tabledrawer canvas[data-map]'); cv.scrollIntoView({ block: 'nearest' }); const at = () => { const b = cv.getBoundingClientRect(); return { x: b.left + (x + .5) * b.width / +cv.dataset.w, y: b.top + (y + .5) * b.height / +cv.dataset.h }; }; let q = at(); const box = [cv.closest('.mapscroll'), document.querySelector('#tabledrawer')].filter(Boolean); box[0].scrollLeft += q.x - innerWidth / 2; q = at(); for (const e of box.reverse()) { q = at(); e.scrollTop += q.y - innerHeight * .6; } q = at(); return { ...q, ok: document.elementFromPoint(q.x, q.y) === cv }; }, [+x, +y]);
    if (!p.ok) throw new Error(`cell ${x},${y} is covered or off screen`); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(400); return { tapped: [+x, +y] }; },
  async drag({ x1, y1, x2, y2, steps }) { await page.mouse.move(+x1, +y1); await page.mouse.down(); await page.mouse.move(+x2, +y2, { steps: +(steps || 10) }); await page.mouse.up(); await page.waitForTimeout(400); return { ok: true }; },
  async dragcells({ x1, y1, x2, y2 }) { const cv = page.locator('#tabledrawer canvas[data-map]'); const w = +(await cv.getAttribute('data-w')), h = +(await cv.getAttribute('data-h')); await cv.scrollIntoViewIfNeeded(); const b = await cv.boundingBox(), cw = b.width / w, ch = b.height / h; await page.mouse.move(b.x + (+x1 + .5) * cw, b.y + (+y1 + .5) * ch); await page.mouse.down(); await page.mouse.move(b.x + (+x2 + .5) * cw, b.y + (+y2 + .5) * ch, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(400); return { ok: true }; },
  async scroll({ el, dy }) { const sel = el === 'map' ? '#tabledrawer .mapscroll' : el === 'page' ? 'html' : '#tabledrawer'; await page.locator(sel).evaluate((e, d) => { e.scrollBy(0, d); }, +dy); await page.waitForTimeout(300); return { ok: true }; },
  async fill({ label, value }) { await page.getByLabel(label).first().fill(String(value)); return { ok: true }; },
  async check({ label, on }) { const l = page.getByLabel(label, { exact: true }).first(); (on === 'false' || on === false) ? await l.uncheck() : await l.check(); await page.waitForTimeout(300); return { ok: true }; },
  async key({ key }) { await page.keyboard.press(key); return { ok: true }; },
  async wait({ ms }) { await page.waitForTimeout(+ms || 1000); return { ok: true }; },
  async eval({ js }) { return { value: await page.evaluate(js) }; },
  async note({ kind, text }) { const k = ['narrate', 'expect', 'observe', 'bug', 'idea'].includes(kind) ? kind : 'narrate'; fs.appendFileSync(path.join(run, 'journal.md'), `- [cmd ${seq}, ${((Date.now() - T0) / 1000).toFixed(0)}s] **${k}**: ${text}\n`); log({ kind: 'note', noteKind: k, text }); return { ok: true, note: k }; },
  /** Save the browser's whole localStorage as a scenario fixture (same shape as scenarios/*.json): copy it to scripts/playtest/scenarios/ and start a later run from this exact story point. */
  async savefixture({ name }) { const storage = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== '__pt_init') o[k] = localStorage.getItem(k); } return o; }); const out = { ...scen, name: String(name || 'fixture'), about: `Fixture saved at command ${seq} of ${scenarioName}`, storage }; const f = path.join(run, `fixture-${String(name || 'fixture').replace(/[^\w-]+/g, '_')}.json`); fs.writeFileSync(f, JSON.stringify(out)); return { file: f, keys: Object.keys(storage).length }; },
  async reload() { await page.reload(); await page.waitForTimeout(scen.settleMs || 2500); return { ok: true }; },
  async end() { setTimeout(async () => { await browser.close(); web.kill(); server.close(); logf.end(); process.exit(0); }, 200); return { ok: true, run }; },
};
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  let r; const { cmd, args: a = {} } = body ? JSON.parse(body) : {}, n = ++seq;
  log({ kind: 'cmd', n, cmd, args: a });
  try { if (!cmds[cmd]) throw new Error('unknown command ' + cmd); r = await cmds[cmd](a); if (['click', 'tap', 'cell', 'drag', 'dragcells', 'scroll', 'check', 'fill', 'key', 'reload'].includes(cmd)) { const s = await snapshot(); r = { ...r, scroll: s.scroll, game: s.game }; if (a.shot !== false && !['scroll', 'fill', 'check', 'key'].includes(cmd)) r.file = await shot(cmd + '-' + (a.name || a.text || '')); } }
  catch (e) { r = { error: String(e.message || e).split('\n')[0].slice(0, 300) }; try { r.file = await shot('error'); } catch {} }
  log({ kind: 'result', n, ...(r.error ? { error: r.error } : { file: r.file, game: r.game && { enc: r.game.enc, pos: r.game.pos, loot: r.game.loot, found: r.game.found } }) });
  r = { n, ...r };
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(r));
});
server.listen(cmdPort, '127.0.0.1', () => { log({ kind: 'ready', scenario: scenarioName, cmdPort, webPort }); console.log(`playtest session ready: commands on :${cmdPort}, run dir ${run}`); });
