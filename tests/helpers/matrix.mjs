// v5.3c matrix helpers (docs/design/v5.3-polish.md section 1): configs, screenshots, convergence, log-leak and console-error checks.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { until } from './table.mjs';

export const CONFIGS = { A: { dm: [1280, 800], pl: [390, 844] }, B: { dm: [390, 844], pl: [1280, 800] } };   // DM desktop + player phone, and the reverse
export async function setConfig(page, b, cfg) { await page.setViewportSize({ width: CONFIGS[cfg].dm[0], height: CONFIGS[cfg].dm[1] }); await b.setViewportSize({ width: CONFIGS[cfg].pl[0], height: CONFIGS[cfg].pl[1] }); }
export function watchErrors(...pages) { const errs = []; for (const p of pages) { p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); }); } return errs; }
export const shot = async (name, cfg, n, page, b) => { const dir = `test-results/matrix/${name}/${cfg}`; mkdirSync(dir, { recursive: true }); await page.screenshot({ path: `${dir}/${n}-dm.png` }); await b.screenshot({ path: `${dir}/${n}-pl.png` }); };
const publicState = p => p.evaluate(() => JSON.stringify(window.__pdTable.view().game));
/** Both pages fold to the same public game state. */
export async function converged(page, b) { await expect.poll(async () => (await publicState(page)) === (await publicState(b)), { timeout: 8000 }).toBe(true); }
/** No canary string anywhere in either page's full op log. */
export async function logClean(canaries, ...pages) { for (const p of pages) { const log = await p.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()])); for (const c of canaries) expect(log, `canary "${c}" leaked into the op log`).not.toContain(c); } }
/** The Table drawer never scrolls sideways (F-1: a 400 px map canvas pushed every card 40 px past a phone screen). */
export async function noOverflow(...pages) { for (const p of pages) { const o = await p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; }); expect(o, 'drawer scrolls sideways').toBeLessThanOrEqual(1); } }
export { until };

/** Record a scenario for later rerunning: the step trail on both pages, saved as debug blobs next to the shots (v5.3c). */
export async function startRecording(...pages) { for (const p of pages) await p.evaluate(() => { window.__pd.rec.start(); window.__pd.rec.clear(); }); }
export async function saveRecording(id, cfg, page, b) {
  const dir = `test-results/matrix/${id}/${cfg}`; mkdirSync(dir, { recursive: true });
  for (const [who, p] of [['dm', page], ['pl', b]]) { const blob = await p.evaluate(async () => (await window.__pd.debugInfo({ anon: false })).blob); writeFileSync(`${dir}/${who}.blob.json`, JSON.stringify(blob)); }
}
/** The end of every scenario: both pages agree, nothing broke, the recording is saved. */
export async function finish(page, b, { errs, id, cfg }) { await converged(page, b); expect(errs).toEqual([]); await saveRecording(id, cfg, page, b); }
