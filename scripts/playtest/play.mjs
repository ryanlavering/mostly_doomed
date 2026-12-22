// Playtest driver 2: short scenes, one call per action, one or two phones. Guide: scripts/playtest/README.md
//   PD_LOCK_NOTE="PLAYTEST ..." sh scripts/with-test-lock.sh node scripts/playtest/play.mjs <scene> <run-dir> [--root dir] [--port 8808] [--web 8809] [--max 25]
// The agent only uses act.mjs. Every action is one record in <run-dir>/transcript.md: the taps, what changed, the new event lines, automatic checks.
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildStorage } from './scene.mjs';
import { diffState, checkState } from './watch.mjs';

const args = process.argv.slice(2), flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args.splice(i, 2)[1]; };
const here = path.dirname(new URL(import.meta.url).pathname), root = path.resolve(flag('root', path.join(here, '../..'))), port = +flag('port', 8808), webPort = +flag('web', 8809), maxMin = +flag('max', 25);
const [sceneName, runArg] = args, scene = JSON.parse(fs.readFileSync(path.join(here, 'scenes', sceneName + '.json'), 'utf8')), run = path.resolve(runArg);
fs.mkdirSync(path.join(run, 'shots'), { recursive: true });
const T0 = Date.now(), logFile = path.join(run, 'log.jsonl'), log = o => fs.appendFileSync(logFile, JSON.stringify({ t: Date.now() - T0, ...o }) + '\n');
const web = spawn('python3', ['-m', 'http.server', String(webPort), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
const { storage, query, dmId, meta, playerBag } = buildStorage(scene), names = scene.phones === 2 ? ['dm', 'player'] : ['dm'], phones = {};
await new Promise(r => setTimeout(r, 700));
const browser = await chromium.launch();
process.on('exit', () => web.kill());

/** Each phone is its own browser context (own storage, like a real device). The loopback net needs one shared BroadcastChannel, so its messages are carried across here. */
async function openPhone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), ph = phones[name] = { ctx, problems: [], ops: [] };
  await ctx.exposeBinding('__ptbus', (_s, ch, data) => { for (const [n, o] of Object.entries(phones)) if (n !== name && o.page) o.page.evaluate(([c, d]) => window.__ptrecv && window.__ptrecv(c, d), [ch, data]).catch(() => {}); });
  await ctx.exposeBinding('__ptop', (_s, op, d) => { ph.ops.push(op); log({ on: name, op, d }); });
  const player = Object.fromEntries(Object.entries(storage).filter(([k]) => /^prettydice\./.test(k)));
  if (name === 'player') { player['prettydice.bag.v1'] = playerBag; player['pd.table.cid'] = scene.player; }
  await ctx.addInitScript(({ seed, store, id }) => {
    const nth = +(/^pt(\d+)$/.exec(window.name) || [0, 0])[1]; if (window === top) window.name = 'pt' + (nth + 1);
    let a = (seed + nth * 7919) >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    try { if (!localStorage.getItem('__pt_init')) { for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v); localStorage.setItem('__pt_init', '1'); } sessionStorage.setItem('gt.loopback.id', id); } catch {}
    const open = new Set(); window.__ptrecv = (ch, data) => { for (const c of open) if (c.name === ch && c.onmessage) c.onmessage({ data }); };
    window.BroadcastChannel = class { constructor(n) { this.name = n; open.add(this); } postMessage(d) { window.__ptbus(this.name, JSON.parse(JSON.stringify(d))); } close() { open.delete(this); } addEventListener() {} removeEventListener() {} };
    setInterval(() => { const t = window.__pdTable; if (t && t.submit && !t.__pt) { t.__pt = 1; const s = t.submit.bind(t); t.submit = (k, d) => { window.__ptop(k, JSON.stringify(d || {}).slice(0, 300)); return s(k, d); }; } }, 200);
  }, { seed: (scene.seed || 1) + (name === 'player' ? 101 : 0), store: name === 'dm' ? storage : player, id: name === 'dm' ? dmId : 'ptplayer' });
  const page = ph.page = await ctx.newPage(); page.setDefaultTimeout(6000);
  try { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); } catch {}
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /skipped op/.test(t)) ph.problems.push(t.slice(0, 200)); });
  page.on('pageerror', e => ph.problems.push('page error: ' + String(e).slice(0, 200)));
  await enter(name);
}
async function enter(name) {   // the DM resumes the saved table; the player's phone comes in as an admitted member (the invite itself is covered by specs)
  const { page } = phones[name]; await page.goto(`http://127.0.0.1:${webPort}/index.html?${query}`); await page.waitForFunction(() => window.__pd && window.__pd.bag, null, { timeout: 60000 });
  if (name === 'dm') { await page.waitForTimeout(1500); if (!await page.locator('#tabledrawer').isVisible()) await page.getByText('Start game').locator('visible=true').first().click(); }
  else { await page.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable(true))); await page.evaluate(async m => { const t = window.__pdTable; if (!t.meta && !await t.resume()) { t.meta = m; await t.enter(); } }, meta); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 15000 }); await page.evaluate(() => { const v = window.__pdTable.view(); if (!v.members.some(m => m.me)) window.__pdTable.submit('join', { name: 'Ben' }); }); }
  await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready, null, { timeout: 15000 }); await page.waitForTimeout(800);
}
const state = name => phones[name].page.evaluate(async () => {
  const t = window.__pdTable, v = t && t.view(), g = v && v.game; if (!g) return null;
  const [C, S] = await Promise.all([import('/src/table/conds.js'), import('/src/table/stance.js')]), marks = {}; for (const k of [...new Set([...Object.keys(g.pos || {}), ...((g.enc || {}).order || [])])]) { let c = []; try { c = [...S.condsIn(g, k), ...((S.stanceOf(g, k) || {}).prone ? ['prone'] : [])]; } catch {} c = [...new Set(c)].sort(); if (c.length) marks[k] = c.join(', '); }
  const e = g.enc, strip = document.querySelector('#tabledrawer [data-now]'), bs = strip ? [...strip.querySelectorAll('button')].filter(b => b.offsetParent) : [];
  const mapKey = Object.keys(localStorage).find(k => k.startsWith('pd.table.map.')), local = g.dm === v.me && mapKey ? JSON.parse(localStorage.getItem(mapKey)) : {}, rows = ((window.__pd.bag.init || {}).rows) || [];
  return { pos: g.pos || {}, phase: e ? e.phase : 'design', round: e && e.round, turn: e && e.phase === 'combat' ? (e.order || [])[e.turn] || null : null, order: (e && e.order) || [], down: Object.keys((e && e.down) || {}), use: g.use || {}, w: g.map && g.map.w, h: g.map && g.map.h, elog: g.elog || [], feed: (g.feed || []).slice(-12).map(r => { const x = r.roll || r; return `${x.label}: ${x.total}${x.detail ? ' (' + x.detail + ')' : ''}`; }),
    cards: Object.fromEntries(Object.values(g.cards || {}).map(c => [c.card.name, { cid: c.card.cid, hp: c.card.hp && c.card.hp.cur, max: c.card.hp && c.card.hp.max, conds: (c.card.conds || []).map(x => x.name || x) }])), foes: g.dm === v.me ? Object.fromEntries(rows.map(r => [r.name, r.hp && r.hp.cur])) : {}, conds: marks, loot: (g.loot || []).map(l => l.id), halt: !!g.halt,
    staged: Object.keys(local.staged || {}), stagedAt: Object.fromEntries(Object.entries(local.staged || {}).map(([k, p]) => [k, `${p.x},${p.y}`])), wire: JSON.stringify(g), text: (document.querySelector('#tabledrawer') || {}).innerText || '',
    strip: strip ? { say: [...strip.querySelectorAll('.badge,.nowtext,.nownote,.nowwait,.nowtable,.nowhand span')].map(x => x.innerText.trim()).filter(Boolean).join(' | '), can: bs.filter(b => !b.disabled).map(b => b.innerText.trim() || b.ariaLabel), cannot: bs.filter(b => b.disabled).map(b => `${b.innerText.trim()} (${b.title})`) } : null, cards_open: [...document.querySelectorAll('#tabledrawer [data-pending]')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 260)) };
});
const steps = {   // one line per tap; the rest of the line is the argument
  async click(p, a) {   // by its spoken name first, then by its visible text; the exact name wins; several that fit = nothing is tapped (runs 17, 18, 24: the first match was the wrong one)
    const m = /^(=?)(.*?)(?:\s+#(\d+))?(?:\s+@(.+))?$/.exec(a), box = m[4] ? p.locator(m[4]) : p.locator('body'), rx = new RegExp('^\\s*' + m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$'), seen = l => l.locator('visible=true');
    const ways = [seen(box.getByRole('button', { name: m[2], exact: true })), seen(box.locator('summary, button', { hasText: rx })), ...(m[1] ? [] : [seen(box.getByRole('button', { name: m[2] })), seen(box.locator('summary, button', { hasText: m[2] }))])];
    let l = null, n = 0; for (const w of ways) if ((n = await w.count())) { l = w; break; } if (!l) throw new Error(`no button "${m[2]}" in sight`);
    if (n > 1 && !m[3]) throw new Error(`${n} buttons fit "${m[2]}": ${(await l.evaluateAll(els => els.slice(0, 6).map((b, i) => `#${i + 1} ${b.ariaLabel || b.innerText.trim()} [in: ${((b.parentElement || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 40)}]`))).join('; ')}. Add #number`);
    l = l.nth((+m[3] || 1) - 1); await l.scrollIntoViewIfNeeded(); await l.click(); },
  async text(p, a) { const l = p.getByText(a).locator('visible=true').first(); await l.scrollIntoViewIfNeeded(); await l.click(); },
  async cell(p, a) { const [x, y] = a.split(/[ ,]+/).map(Number), q = await p.evaluate(([x, y]) => { const cv = document.querySelector('#tabledrawer canvas[data-map]'); cv.scrollIntoView({ block: 'nearest' }); const at = () => { const b = cv.getBoundingClientRect(); return { x: b.left + (x + .5) * b.width / +cv.dataset.w, y: b.top + (y + .5) * b.height / +cv.dataset.h }; }; let q = at(); const s = cv.closest('.mapscroll'), d = document.querySelector('#tabledrawer'); if (s) s.scrollLeft += q.x - innerWidth / 2; for (const e of [d, s]) if (e) { q = at(); e.scrollTop += q.y - innerHeight * .6; } q = at(); return { ...q, ok: document.elementFromPoint(q.x, q.y) === cv }; }, [x, y]); if (!q.ok) throw new Error('that cell is covered or off screen'); await p.touchscreen.tap(q.x, q.y); },
  async tap(p, a) { const [x, y] = a.split(/[ ,]+/).map(Number); await p.touchscreen.tap(x, y); },
  async fill(p, a) { const [l, v] = a.split(/\s*=\s*/); await p.getByLabel(l).or(p.getByPlaceholder(l)).locator('visible=true').first().fill(v, { timeout: 5000 }); },
  async pick(p, a) { const [l, v] = a.split(/\s*=\s*/), s = p.getByLabel(l).locator('visible=true').first(), o = (await s.locator('option').allInnerTexts()).find(t => t.toLowerCase().includes(String(v).toLowerCase())); if (!o) throw new Error(`no option "${v}"; there are: ${(await s.locator('option').allInnerTexts()).slice(0, 20).join(' / ')}`); await s.selectOption({ label: o }); },
  async check(p, a) { await p.getByLabel(a).locator('visible=true').first().check(); }, async uncheck(p, a) { await p.getByLabel(a).locator('visible=true').first().uncheck(); },
  async key(p, a) { await p.keyboard.press(a); }, async scroll(p, a) { await p.locator('#tabledrawer').evaluate((e, d) => e.scrollBy(0, d), +a); }, async wait(p, a) { await p.waitForTimeout(Math.min(30000, +a || 1000)); },
};
const settle = async () => {   // done when nothing changed for 1.2 s on the DM's phone (bots and monsters play on their own), 25 s at most
  let was = '', since = Date.now(); const end = Date.now() + 25000;
  while (Date.now() < end) { const s = await state('dm'), sig = s && JSON.stringify([s.pos, s.turn, s.round, s.elog, s.cards, s.foes, s.strip]); if (sig !== was) { was = sig; since = Date.now(); } else if (Date.now() - since > 1200) return; await phones.dm.page.waitForTimeout(200); } };
let n = 0, last = {}; const met = new Set(); const all = async () => Object.fromEntries(await Promise.all(names.map(async k => [k, await state(k)])));
const picture = async (on, tag) => { const f = `shots/${String(n).padStart(3, '0')}-${on}${tag || ''}.jpg`; await phones[on].page.screenshot({ path: path.join(run, f), type: 'jpeg', quality: 60 }); return f; };
const view = (s, on) => [`${on}: ${s.phase}${s.round ? ` round ${s.round}, turn ${s.turn}` : ''}${s.halt ? ', PAUSED' : ''}`, s.strip && `strip: ${s.strip.say}`, s.strip && `can: ${s.strip.can.join(' / ')}`, s.strip && s.strip.cannot.length ? `cannot: ${s.strip.cannot.join(' / ')}` : null, ...s.cards_open.map(c => 'card: ' + c)].filter(Boolean);
const where = s => `HP: ${Object.entries(s.cards).map(([k, c]) => `${k} ${c.hp}/${c.max}`).join(', ')}; foes: ${Object.entries(s.foes).map(([k, h]) => `${k} ${h}${s.staged.includes('m:' + k) ? ' hidden at ' + s.stagedAt['m:' + k] : ''}`).join(', ') || 'none'}; at: ${Object.entries(s.pos).map(([k, p]) => `${k} ${p.x},${p.y}${s.conds[k] ? ` (${s.conds[k]})` : ''}`).join(', ')}`;
const cmds = {
  /** {text}: first lines "hat:", "why:" (story and rule relied on), "on: player"; then one step per line. */
  async act({ text }) {
    const head = {}, todo = []; for (const l of String(text).split('\n').map(x => x.trim()).filter(Boolean)) { const m = /^(hat|why|step|on):\s*(.+)$/.exec(l); m ? head[m[1]] = m[2] : todo.push(l); }
    let on = head.on === 'player' && phones.player ? 'player' : 'dm', fail = null; n++; const before = await all(); for (const p of Object.values(phones)) { p.ops = []; p.problems = []; }
    for (const l of todo) { const [, k, a = ''] = /^(\S+)\s*(.*)$/.exec(l); try { if (k === 'on') { if (!phones[a]) throw new Error('no such phone'); on = a; continue; } if (!steps[k]) throw new Error('unknown step'); await steps[k](phones[on].page, a); await phones[on].page.waitForTimeout(300); } catch (e) { fail = `"${l}" failed, the steps after it were not done: ${String(e.message).split('\n')[0].slice(0, 420)}`; break; } }
    await settle(); for (const s of [before.dm, last.dm]) for (const k in (s || {}).pos) met.add(k); const after = last = await all(), shot = await picture(on), changes = diffState(before.dm, after.dm), checks = (Object.keys(after.dm.pos).forEach(k => met.add(k)), checkState(before, after, phones, met));
    const rec = [`## ${String(n).padStart(3, '0')} ${head.hat || on}`, head.why && `why: ${head.why}`, head.step && `step: ${head.step}`, `did: ${todo.join('; ')}`, fail && `STEP FAILED: ${fail}`, `changed: ${changes.length ? changes.join('; ') : 'nothing'}`, `ops: ${[...new Set(Object.values(phones).flatMap(p => p.ops))].join(' ') || 'none'}`, ...checks.map(c => 'CHECK: ' + c), `shot: ${shot}`].filter(Boolean), screens = [...names.flatMap(k => view(after[k], k)).map(l => l.slice(0, 400)), where(after.dm)];
    fs.appendFileSync(path.join(run, 'transcript.md'), [...rec, ...screens].join('\n') + '\n\n');   // the screens too: the referee has nothing else to check a claim about buttons with
    log({ n, act: text, ops: Object.fromEntries(Object.entries(phones).map(([k, p]) => [k, p.ops])), checks, fail });
    return [...rec.slice(head.why ? 2 : 1), ...names.flatMap(k => view(after[k], k)), where(after.dm)].join('\n');
  },
  async look() { last = await all(); return [...names.flatMap(k => view(last[k], k)), where(last.dm)].join('\n'); },
  async buttons({ on = 'dm' }) { return (await phones[on].page.locator(await phones[on].page.locator('#tabledrawer').isVisible() ? '#tabledrawer' : 'body').ariaSnapshot()).split('\n').filter(l => /button|combobox|textbox|checkbox|heading/.test(l)).map(l => l.trim().slice(0, 140)).slice(0, 120).concat(await phones[on].page.evaluate(() => [...[...document.querySelectorAll('#tabledrawer details:not([open]) > summary')].filter(x => x.offsetParent).map(x => 'folded (click it): ' + x.innerText.replace(/\s+/g, ' ').slice(0, 80)), ...[...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog]')].filter(x => x.offsetParent || x.open).map(x => 'DIALOG OPEN: ' + x.innerText.replace(/\s+/g, ' ').slice(0, 300))])).join('\n'); },
  async shot({ on = 'dm', tag = '' }) { return path.join(run, await picture(on, '-' + (tag || Date.now() % 1e5))); },
  async bug({ level, text }) { fs.appendFileSync(path.join(run, 'findings.md'), `- [${String(n).padStart(3, '0')}] ${level || 'minor'}: ${text}\n`); const s = await picture('dm', '-bug'); return `written; ${s}`; },
  async eval({ on = 'dm', js }) { return JSON.stringify(await phones[on].page.evaluate(js)); },
  async reload({ on = 'dm' }) { await enter(on); return cmds.look(); },
  async end() { setTimeout(() => stop('ended'), 100); return 'ended'; },
};
async function stop(why) { log({ end: why, actions: n }); await browser.close().catch(() => {}); web.kill(); process.exit(0); }
for (const k of names) try { await openPhone(k); } catch (e) { const p = phones[k].page, f = path.join(run, 'shots/start-failed.jpg'); await p.screenshot({ path: f, type: 'jpeg' }).catch(() => {}); console.log(`Error: the ${k} phone did not get in: ${String(e.message).split('\n')[0]}; buttons: ${(await p.getByRole('button').allInnerTexts().catch(() => [])).slice(0, 30).join(' / ')}; ${phones[k].problems.join('; ')}; ${f}`); await stop('start failed'); }
await settle(); last = await all(); fs.writeFileSync(path.join(run, 'transcript.md'), `# ${sceneName}: ${scene.about}\nbuild ${scene.build || ''}${await new Promise(r => { let b = ''; const p = spawn('git', ['-C', root, 'rev-parse', '--short', 'HEAD']); p.stdout.on('data', d => b += d); p.on('close', () => r(b.trim())); })}, seed ${scene.seed}\nstart: ${where(last.dm)}\n\n`);
let busy = Promise.resolve();
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { busy = busy.then(async () => { let out; try { const { cmd, ...a } = JSON.parse(b); if (!cmds[cmd]) throw new Error('unknown command ' + cmd); out = await cmds[cmd](a); } catch (e) { out = 'ERROR ' + String(e.message).split('\n')[0].slice(0, 300); } res.end(out + '\n'); }); }); }).listen(port, '127.0.0.1', () => console.log(`ready on ${port}: ${sceneName}`));
setTimeout(() => stop(`time limit of ${maxMin} minutes`), maxMin * 60000);   // a forgotten session must not keep the test lock
