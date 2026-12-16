// The magic8 alias (PD-294, owner 2026-12-15): typing magic8 in a formula means the 20 classic answers on a d20. No visible chip.
import { test, expect } from './helpers/app.mjs';

test('the Magic 8 answers are 20 labels under the cap and the long form parses and prints back as magic8 @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    const m = await import('/src/faces.js'), f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); };
    return { n: m.MAGIC_8.length, longest: Math.max(...m.MAGIC_8.map(w => w.length)), long: f(m.MAGIC_8_NOTATION), alias: f('magic8'), spaced: f('Magic 8'), three: f('3magic8'), mixed: f('d6+magic8'), quoted: f('d6{"magic8"}'), mod: f('magic8+2'),
      terms: pd.parseNotation('magic8', true).terms[0].faces.items.length };
  });
  expect(r.n).toBe(20); expect(r.longest).toBeLessThanOrEqual(32); expect(r.terms).toBe(20);
  expect(r.long).toBe('magic8'); expect(r.alias).toBe('magic8'); expect(r.spaced).toBe('magic8'); expect(r.three).toBe('3magic8'); expect(r.mixed).toBe('1d6+magic8'); expect(r.mod).toBe('magic8+2');
  expect(r.quoted).toBe('1d6{"magic8"}');   // inside quotes it is just a label
});

test('typing magic8 in the dock rolls an answer; there is no Magic 8 chip @quick', async ({ app }) => {
  await app.open({ plain: true }); await app.nav.toPlay(); const page = app.page;
  await expect(page.locator('#qbar [data-preset], #qbar .dchip:has-text("Magic")')).toHaveCount(0);
  await page.fill('#rollbox', 'magic8'); await page.locator('#rollbox').press('Enter'); await page.waitForTimeout(700);
  const r = await app.run(async pd => { const m = await import('/src/faces.js'); pd.simRoll(); return { ans: document.querySelector('#result .tot')?.textContent, all: m.MAGIC_8, dice: pd.dice.length, labs: pd.dice[0].labs.length }; });
  expect(r.dice).toBe(1); expect(r.labs).toBe(20); expect(r.all).toContain(r.ans);
});

test('a long face block shows as {…} in the stage title, with the full text as its tooltip @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => { pd.state.notation = 'd20{' + Array.from({ length: 12 }, (_, i) => `"Answer number ${i}"`).join(',') + '}'; pd.state.shape = 'custom'; await pd.buildDice(); const n = document.getElementById('name'); return { text: n.textContent, title: n.title, len: n.textContent.length }; });
  expect(r.text).toMatch(/^1D20\{…\} · /); expect(r.len).toBeLessThan(60); expect(r.title).toContain('Answer number 3');
});
