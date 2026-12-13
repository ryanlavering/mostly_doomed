#!/usr/bin/env node
// Replay a debug blob: node scripts/replay.mjs blob.json [--vp 390x844] [--url http://127.0.0.1:8124] [--lenient] [--shots dir] [--json]
// The app must be served (node scripts/serve.mjs 8124). Prints the churn table (docs/design/replay-and-audit.md section 3).
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { decodeBlob } from '../src/debuginfo.js';
import { runReplay } from './replay-lib.mjs';
const args = process.argv.slice(2), flag = n => args.includes('--' + n), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const file = args.find(a => !a.startsWith('--') && fs.existsSync(a));
if (!file) { console.error('usage: node scripts/replay.mjs blob.json [--vp 390x844] [--url http://127.0.0.1:8124] [--lenient] [--shots dir] [--json]'); process.exit(2); }
const blob = await decodeBlob(fs.readFileSync(file, 'utf8')), vpS = opt('vp', ''), vp = vpS ? { w: +vpS.split('x')[0], h: +vpS.split('x')[1] } : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage();
const rep = await runReplay(page, blob, { baseURL: opt('url', 'http://127.0.0.1:8124'), vp, lenient: flag('lenient'), shotsDir: opt('shots', null) });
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
