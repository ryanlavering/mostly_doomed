// The built-in Magic 8 chip (PD-294, owner 2026-12-15): the 20 classic answers as a d20 label list, loaded from the dock like Adv/Dis.
import { test, expect } from './helpers/app.mjs';

test('the Magic 8 string is 20 answers under the label cap and parses and prints back @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async () => {
    const m = await import('/src/faces.js');
    const p = window.__pd.parseNotation(m.MAGIC_8_NOTATION, true);
    return { n: m.MAGIC_8.length, longest: Math.max(...m.MAGIC_8.map(w => w.length)), err: p.error || null, back: p.error ? '' : window.__pd.fmtNotation(p.terms, p.mod, p.group), notation: m.MAGIC_8_NOTATION };
  });
  expect(r.n).toBe(20); expect(r.longest).toBeLessThanOrEqual(32); expect(r.err).toBeNull(); expect(r.back).toBe('1' + r.notation);
});

test('the Magic 8 dock chip loads the 8-ball into the roll box, rolls an answer, and a double-click adds it @quick', async ({ app }) => {
  await app.open({ plain: true }); await app.nav.toPlay(); const page = app.page;
  const chip = page.locator('#qbar .dchip[data-preset="magic8"]');
  await expect(chip).toHaveCount(1);
  await chip.click(); await page.waitForTimeout(400);
  const v = await page.inputValue('#rollbox'); expect(v).toMatch(/^1d20\{"It is certain"/); expect(v).toContain('"Very doubtful"');
  await page.locator('#rollbtn').click(); await page.waitForTimeout(600);
  const ans = await app.run(async pd => { pd.startRoll(false, false); pd.simRoll(); return document.querySelector('#result .tot')?.textContent || null; });
  expect(ans).toBeTruthy(); expect(v).toContain('"' + ans + '"');
  await page.locator('#qbar .dchip[data-die="6"]').click(); await page.waitForTimeout(300);
  await page.locator('#qbar .dchip[data-preset="magic8"]').dblclick(); await page.waitForTimeout(500);
  expect(await page.inputValue('#rollbox')).toMatch(/^1d6\+1d20\{"It is certain"/);   // double-click adds it to the formula
});

test('a long face block shows as {…} in the stage title, with the full text as its tooltip @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => { const m = await import('/src/faces.js'); pd.state.notation = m.MAGIC_8_NOTATION; pd.state.shape = 'custom'; await pd.buildDice(); const n = document.getElementById('name'); return { text: n.textContent, title: n.title, len: n.textContent.length }; });
  expect(r.text).toMatch(/^1D20\{…\} · /); expect(r.len).toBeLessThan(60); expect(r.title).toContain('It is certain');
});
