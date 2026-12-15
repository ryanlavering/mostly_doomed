#!/usr/bin/env node
// Replay a debug blob: node scripts/replay.mjs blob.json [--vp 390x844] [--url http://127.0.0.1:8124] [--lenient] [--shots dir] [--json]
// Batch: node scripts/replay.mjs --scenarios docs/scenarios --vp 390x844,1280x800 [--out docs/audit/2026-12-13] writes churn.json and churn.md
// The app must be served (node scripts/serve.mjs 8124). Prints the churn table (docs/design/replay-and-audit.md section 3).
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { decodeBlob } from '../src/debuginfo.js';
import { runReplay } from './replay-lib.mjs';
const args = process.argv.slice(2), flag = n => args.includes('--' + n), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const scenDir = opt('scenarios', '');
const file = scenDir ? null : args.find(a => !a.startsWith('--') && fs.existsSync(a));
if (!file && !scenDir) { console.error('usage: node scripts/replay.mjs blob.json [--vp 390x844] [--url http://127.0.0.1:8124] [--lenient] [--shots dir] [--json]'); process.exit(2); }
const vpS = opt('vp', ''), parseVp = t => ({ w: +t.split('x')[0], h: +t.split('x')[1] }), vp = vpS && !scenDir ? parseVp(vpS) : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), base = opt('url', 'http://127.0.0.1:8124');
if (scenDir) {
  const vps = (vpS || '390x844,1280x800').split(','), files = fs.readdirSync(scenDir).filter(f => f.endsWith('.json')).sort(), rows = [], out = opt('out', null);
  for (const f of files) { const blob = await decodeBlob(fs.readFileSync(`${scenDir}/${f}`, 'utf8')); for (const v of vps) {
    const ctx = await browser.newContext(), page = await ctx.newPage(); let rep;
    try { rep = await runReplay(page, blob, { baseURL: base, vp: parseVp(v), lenient: flag('lenient'), shotsDir: flag('shots') && out ? `${out}/shots/${blob.id}-${v}` : null }); } catch (e) { rep = { failures: [{ step: -1, tgt: 'load', msg: e.message }], steps: 0 }; }
    await ctx.close(); rows.push({ id: blob.id || f, vp: v, ...rep, finalUi: undefined }); console.log(`${blob.id || f} @ ${v}: ${rep.failures.length ? 'FAILED ' + rep.failures[0].msg : `taps/roll ${rep.tapsPerRoll ?? '-'}, non-roll taps ${rep.nonRollTaps}, panel ${rep.panelSwitches}, scrolls ${rep.scrolls}, obscured ${rep.obscured.length}, mat ${rep.matShare}`}`); } }
  await browser.close();
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/churn.json`, JSON.stringify(rows, null, 1));
    const md = ['| scenario | viewport | rolls | non-roll taps | taps/roll | room sw | panel sw | scrolls (px) | obscured | mat share | stage px | weak |', '|---|---|---|---|---|---|---|---|---|---|---|---|', ...rows.map(r => r.failures && r.failures.length ? `| ${r.id} | ${r.vp} | FAILED: ${r.failures[0].msg} |||||||||` : `| ${r.id} | ${r.vp} | ${r.rollActions} | ${r.nonRollTaps} | ${r.tapsPerRoll ?? '-'} | ${r.roomSwitches} | ${r.panelSwitches} | ${r.scrolls} (${r.scrollPx}) | ${r.obscured.length} | ${r.matShare ?? '-'} | ${r.stagePx ?? '-'} | ${r.weak.length} |`)];
    fs.writeFileSync(`${out}/churn.md`, md.join('\n') + '\n'); console.log('wrote', out); }
  process.exit(rows.some(r => r.failures && r.failures.length) ? 1 : 0);
}
const blob = await decodeBlob(fs.readFileSync(file, 'utf8'));
const page = await browser.newPage();
const rep = await runReplay(page, blob, { baseURL: base, vp, lenient: flag('lenient'), shotsDir: opt('shots', null) });
await browser.close();
if (flag('json')) console.log(JSON.stringify(rep, null, 2));
else {
  const row = (k, v) => console.log(k.padEnd(24) + v);
  row('steps', rep.steps); row('roll actions', rep.rollActions); row('non-roll taps', rep.nonRollTaps); row('taps per roll', rep.tapsPerRoll ?? '-'); row('room switches', rep.roomSwitches); row('panel/tab switches', rep.panelSwitches);
  row('scrolls', `${rep.scrolls} (${rep.scrollPx} px)`); row('obscured controls', rep.obscured.length); row('mat share', rep.matShare ?? '-'); row('weak targets', rep.weak.length);
  for (const o of rep.obscured) console.log(`  obscured: step ${o.step} ${o.tgt} covered by ${o.by}`);
  for (const w of rep.weak) console.log(`  weak: ${w}`);
  for (const f of rep.failures) console.log(`  FAILED: step ${f.step} ${f.tgt}: ${f.msg}`);
}
process.exit(rep.failures.length ? 1 : 0);
