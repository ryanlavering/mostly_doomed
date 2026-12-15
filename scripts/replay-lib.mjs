// Replay runner (docs/design/replay-and-audit.md, step 4): loads a debug blob in the sandbox and plays its steps with real input, measuring churn.
// runReplay(page, blob, { baseURL, vp, lenient, shotsDir }) -> report. Used by scripts/replay.mjs and the Playwright specs.
import fs from 'node:fs';
import path from 'node:path';

const seedMath = seed => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Mark the target element (data-pd-run) and report where it is and what covers it. null when it does not exist. */
const probe = (page, tgt) => page.evaluate(tgt => {
  document.querySelectorAll('[data-pd-run]').forEach(x => x.removeAttribute('data-pd-run'));
  const e = window.__pd.resolveTarget(tgt); if (!e) return null; e.setAttribute('data-pd-run', '1');
  let r = e.getBoundingClientRect(), moved = 0;
  const inView = r => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0 && r.height > 0;
  if (!inView(r)) { const top0 = r.top; e.scrollIntoView({ block: 'center', inline: 'nearest' }); r = e.getBoundingClientRect(); moved = Math.abs(Math.round(r.top - top0)); }
  const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), top = document.elementFromPoint(x, y);
  const hit = top && (top === e || e.contains(top) || top.contains(e) && top.tagName === 'LABEL');
  return { moved, offscreen: !inView(r), obscured: !hit, by: hit ? '' : top ? (top.id ? '#' + top.id : top.tagName.toLowerCase() + (top.className && typeof top.className === 'string' ? '.' + top.className.split(' ')[0] : '')) : 'nothing', tag: e.tagName.toLowerCase(), type: e.type || '' };
}, tgt);

const uiSig = page => page.evaluate(() => { const u = window.__pd.captureUi(); return JSON.stringify({ room: u.room, pane: u.pane, so: u.sheet.open, st: u.sheet.tab, sv: u.sheet.view, ss: u.sheet.sub, open: u.open.filter(x => x !== 'restbox') }); });
/** Share of the mat (the canvas) that a tap would still reach: a coarse hit-test grid. */
const matShare = page => page.evaluate(() => { const c = window.__pd.canvas; if (!c) return 0; const r = c.getBoundingClientRect(); let ok = 0, n = 0; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = r.left + r.width * i / 8, y = r.top + r.height * j / 8; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue; n++; if (document.elementFromPoint(x, y) === c) ok++; } return n ? ok / n : 0; });
/** Height of the canvas that is on screen and not under the docked pane or Strip, as a share of the viewport height (a docked pane shrinks the stage; matShare cannot see that). */
const stagePx = page => page.evaluate(() => { const c = window.__pd.canvas; if (!c) return 0; const r = c.getBoundingClientRect(); let top = Math.max(0, r.top), bot = Math.min(innerHeight, r.bottom); for (const id of ['sheetstrip']) { const e = document.getElementById(id); if (e && !e.hidden) { const b = e.getBoundingClientRect(); if (b.top > top) bot = Math.min(bot, b.top); } } return Math.max(0, bot - top) / innerHeight; });
const settle = async page => { for (let i = 0; i < 6; i++) { const done = await page.evaluate(() => { const pd = window.__pd; if (!pd.rolling || pd.settled) return true; pd.step(1800); return !pd.rolling || pd.settled; }); if (done) return; } };

export async function runReplay(page, blob, { baseURL = '', vp = null, lenient = false, shotsDir = null, stepTimeout = 2000 } = {}) {
  const start = blob.checkpoints && blob.checkpoints[0] && blob.checkpoints[0].at === 0 ? blob.checkpoints[0].snapshot : null;   // the screen the trail began on; without it the steps start from the blob's snapshot
  const text = JSON.stringify(start ? { ...blob, snapshot: start } : blob), v = vp || blob.viewport || { w: 390, h: 844 };
  await page.setViewportSize({ width: v.w, height: v.h });
  await page.addInitScript(seedMath, blob.seed || 1);
  await page.addInitScript(t => { if (!sessionStorage.getItem('pd-replay-seeded')) { localStorage.setItem('prettydice.replayin', t); sessionStorage.setItem('pd-replay-seeded', '1'); } }, text);
  await page.goto(`${baseURL}/index.html?libs=local&seed=${blob.seed || 1}&lite&replay=run&fair=0`);
  await page.waitForFunction(() => window.__ready === true && window.__pd, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__replayDone === true, null, { timeout: 30000 });
  const steps = blob.steps || [], rep = { steps: steps.length, taps: 0, rollActions: 0, nonRollTaps: 0, roomSwitches: 0, panelSwitches: 0, scrolls: 0, scrollPx: 0, obscured: [], weak: [], onMat: 0, offMat: 0, failures: [], build: blob.build };
  if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
  let prevSig = await uiSig(page), prevRoom = await page.evaluate(() => window.__pd.captureUi().room);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i], next = steps[i + 1], isRoll = (s.k === 'tap' || s.k === 'key') && next && next.k === 'roll';
    if (s.k === 'roll') continue;   // the preceding tap made it happen
    try {
      if ((await matShare(page)) >= 0.5) rep.onMat++; else rep.offMat++;
      { const sp = await stagePx(page); rep.stageSum = (rep.stageSum || 0) + sp; rep.stageN = (rep.stageN || 0) + 1; }   // sheet-pane stage px share: the dice area's height as a share of the screen, before each step
      if (isRoll && Array.isArray(next.faces)) await page.evaluate(f => window.__pd.rigFaces([f]), next.faces);
      if (s.k === 'resize') { await page.setViewportSize({ width: s.v[0], height: s.v[1] }); continue; }
      if (s.k === 'key' && !s.tgt) { await page.keyboard.press(String(s.v).replace(/^Ctrl\+/, 'Control+')); }
      else {
        let p = null, lastErr = null;
        for (let attempt = 0; attempt < 4; attempt++) {   // the app re-renders lists now and then, which drops the mark between probe and click: probe again
          const t0 = Date.now(); while (!(p = await probe(page, s.tgt)) && Date.now() - t0 < stepTimeout) await page.waitForTimeout(100);
          if (!p) throw new Error(`no ${s.tgt}`);
          const loc = page.locator('[data-pd-run="1"]').first();
          try {
            if (s.k === 'tap') { if (p.obscured) await loc.evaluate(e => e.click()); else await loc.click({ timeout: 1500, force: true }); }   // hit-testing is done above; force skips the stability wait that endless CSS animations never satisfy
            else if (s.k === 'fill') await loc.fill(String(s.v ?? ''), { timeout: 1500 });
            else if (s.k === 'select') await loc.selectOption(String(s.v ?? ''), { timeout: 1500 });
            else if (s.k === 'key') await loc.press(String(s.v), { timeout: 1500 });
            else if (s.k === 'cell') { const pos = await loc.evaluate((e, c) => { const r = e.getBoundingClientRect(), w = +e.dataset.w, h = +e.dataset.h; return { x: (c[0] + .5) * r.width / w, y: (c[1] + .5) * r.height / h }; }, s.v); await loc.click({ position: pos, timeout: 1500, force: true }); }
            else if (s.k === 'scroll') { await loc.evaluate((e, y) => { e.scrollTop = y; }, s.v); }
            lastErr = null; break;
          } catch (e) { lastErr = e; }
        }
        if (lastErr) throw lastErr;
        if (s.weak) rep.weak.push(s.tgt);
        if (p.moved) { rep.scrolls++; rep.scrollPx += p.moved; }
        if (p.obscured) rep.obscured.push({ step: i, tgt: s.tgt, by: p.by });
        if (s.k === 'scroll') { rep.scrolls++; rep.scrollPx += Math.abs(s.v || 0); }
      }
      if (isRoll) { rep.rollActions++; await settle(page); } else if (s.k !== 'scroll') rep.nonRollTaps++;
      if (s.k === 'tap') rep.taps++;
      const sig = await uiSig(page), room = await page.evaluate(() => window.__pd.captureUi().room);
      if (room !== prevRoom) rep.roomSwitches++; if (sig !== prevSig) rep.panelSwitches++; prevSig = sig; prevRoom = room;
      if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `step-${String(i).padStart(3, '0')}.png`) });
    } catch (e) {
      rep.failures.push({ step: i, tgt: s.tgt || s.k, msg: String(e.message).split('\n')[0] });
      if (!lenient) break;
    }
  }
  rep.rollActions = steps.filter(s => s.k === 'roll').length;
  rep.tapsPerRoll = rep.rollActions ? +(rep.nonRollTaps / rep.rollActions).toFixed(2) : null;
  rep.stagePx = rep.stageN ? +(rep.stageSum / rep.stageN).toFixed(2) : null; delete rep.stageSum; delete rep.stageN;
  rep.matShare = rep.onMat + rep.offMat ? +(rep.onMat / (rep.onMat + rep.offMat)).toFixed(2) : null;
  rep.finalUi = await page.evaluate(() => window.__pd.captureUi());
  return rep;
}
