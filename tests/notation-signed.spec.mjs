// Slice 2 (PD-298): signed dice (-1d4), a floor per die (m2), source labels in the detail, damage-die reroll (r<=2)
import { test, expect } from './helpers/app.mjs';

test('@quick parser: signed dice, per-die minimum, normal forms and errors', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => { const f = s => { const p = pd.parseNotation(s); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); };
    return Object.fromEntries(['d20+5-1d4', '1d20+5 - 2d4', '2d6m2', '2d6m2kh1', '2d6r<=2m2', '-d4', '1d8+2d6m3+4'].map(s => [s, f(s)])); });
  expect(r['d20+5-1d4']).toBe('1d20-1d4+5');
  expect(r['1d20+5 - 2d4']).toBe('1d20-2d4+5');
  expect(r['2d6m2']).toBe('2d6m2'); expect(r['2d6m2kh1']).toBe('2d6m2kh1'); expect(r['2d6r<=2m2']).toBe('2d6r<=2m2');
  expect(r['-d4']).toBe('-1d4');
  expect(r['1d8+2d6m3+4']).toBe('1d8+2d6m3+4');
  const bad = await app.run(pd => pd.parseNotation('2d6m1').error);
  expect(bad).toMatch(/m needs 2/);
});

test('@quick a signed die subtracts, a floor lifts low dice, a label names the source', async ({ shared: app }) => {
  await app.reset(3);
  const r = await app.run(pd => {
    const run = (terms, mod = 0) => { const t = pd.setOps.quickOf({ name: 'T', terms, mod }); return { t, e: pd.bag.log.at(-1) }; };
    const out = [];
    for (let i = 0; i < 12; i++) { const { t, e } = run([{ count: 1, sides: 20 }, { count: 1, sides: 4, neg: true, src: 'Bane' }], 5); out.push({ t, d: e.detail }); }
    const fl = []; for (let i = 0; i < 12; i++) { const { t, e } = run([{ count: 4, sides: 6, min: 3 }]); fl.push({ t, d: e.detail }); }
    const gw = []; for (let i = 0; i < 12; i++) { const { t, e } = run([{ count: 2, sides: 6, reroll: { op: '<=', v: 2 }, src: 'Greatsword' }]); gw.push({ t, d: e.detail }); }
    return { out, fl, gw };
  });
  for (const x of r.out) { expect(x.d).toContain('−1d4 (Bane)'); const m = x.d.match(/^1d20: (\d+)\s+·\s+−1d4 \(Bane\): (\d+)\s+·\s+\+5/); expect(m, x.d).toBeTruthy(); expect(x.t).toBe(+m[1] - +m[2] + 5); }
  for (const x of r.fl) { expect(x.d).toContain('4d6m3'); const vals = x.d.match(/: (.*)$/)[1].split('=')[0].split('+').map(s => +s.trim().replace(/^.*→/, '')); expect(Math.min(...vals)).toBeGreaterThanOrEqual(3); expect(x.t).toBe(vals.reduce((a, b) => a + b, 0)); }
  for (const x of r.gw) { expect(x.d).toContain('2d6r<=2 (Greatsword)'); }
  expect(r.gw.some(x => /\d→\d/.test(x.d))).toBe(true);   // across 12 rolls at least one die was rerolled
});

test('@quick a signed group roll subtracts per line', async ({ shared: app }) => {
  await app.reset(5);
  const r = await app.run(pd => { const t = pd.setOps.quickOf({ name: 'G', terms: [{ count: 1, sides: 20 }, { count: 1, sides: 4, neg: true }], mod: 0, group: 2 }); return { t, e: pd.bag.log.at(-1) }; });
  const nums = r.e.items.map(i => i.text.match(/= (-?\d+)$/)[1]);
  expect(String(r.t).split(' · ')).toEqual(nums);
  for (const i of r.e.items) expect(i.text).toMatch(/ − \d|\+ −|−\d/);
});

test('a physical roll with a signed die and a floor totals correctly and shows both in the breakdown', async ({ shared: app }) => {
  await app.reset(2);
  const r = await app.run(pd => {
    pd.state.notation = '1d20-1d4+2d6m3+1'; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false);
    pd.simRoll(); const e = pd.bag.log.at(-1);
    return { total: +e.total, detail: e.detail, text: document.querySelector('#result .tot').textContent };
  });
  const m = r.detail.match(/^1d20: (\d+)\s+·\s+−1d4: (\d+)\s+·\s+2d6m3: ([^·]*?) = (\d+)\s+·\s+\+1 = (\d+)/);
  expect(m, r.detail).toBeTruthy();
  const dice = m[3].split('+').map(s => +s.trim().replace(/^.*→/, ''));
  expect(Math.min(...dice)).toBeGreaterThanOrEqual(3);
  expect(r.total).toBe(+m[1] - +m[2] + dice.reduce((a, b) => a + b, 0) + 1);
  expect(r.text).toBe(String(r.total));
});
