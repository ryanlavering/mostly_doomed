// Words on faces (PD-294.8): baseline-free visual checks on the atlas the renderer draws. Every labelled face must carry real ink
// (not a speck), the ink must lie inside its cell with a margin, and it must be legibly tall. Screenshot baselines do not exist in
// this repo yet (docs/design/testing.md plans them), so these invariants stand in; they hold on any machine.
import { test, expect } from './helpers/app.mjs';

const EIGHT = ['It is certain', 'Without a doubt', 'Yes definitely', 'You may rely on it', 'As I see it, yes', 'Most likely', 'Outlook good', 'Yes', 'Signs point to yes', 'Reply hazy', 'Ask again later', 'Better not tell', 'Cannot predict', 'Concentrate', 'Do not count on it', 'My reply is no', 'My sources say no', 'Outlook not so good', 'Very doubtful', 'Try again'];
const CASES = [
  ['the d3~d6 word cube', 'd3~d6{"Red","Green","Blue sky"}', 6],
  ['the 20-answer 8-ball d20', 'd20{' + EIGHT.map(w => `"${w}"`).join(',') + '}', 20],
  ['a partial list on a d6 (words, then numbers)', 'd6{"a","b"*2=7}', 6],
  ['a long die with words', 'd7~long{"Red","Green","Blue sky","Yellow","Orange","Pink","Teal"}', 7],
];

for (const [name, notation, faces] of CASES) {
  test(`${name}: every face carries legible ink inside its cell @quick`, async ({ shared: app }) => {
    await app.reset(1);
    const r = await app.run(async (pd, n) => {
      pd.state.notation = n; pd.state.shape = 'custom'; pd.state.numSize = .65; await pd.buildDice();
      const a = pd.dice[0].atlas, g = a.mask.image.getContext('2d'), out = [];
      a.info.forEach((inf, i) => {
        if (!inf.items) return;
        const cx = (i % a.cols) * a.cell, cy = Math.floor(i / a.cols) * a.cell, d = g.getImageData(cx, cy, a.cell, a.cell).data;
        let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (let y = 0; y < a.cell; y++) for (let x = 0; x < a.cell; x++) if (d[(y * a.cell + x) * 4] > 127) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        out.push({ i, n, x0, x1, y0, y1, cell: a.cell, txt: inf.items.map(t => t.txt).join(' ') });
      });
      return out;
    }, notation);
    expect(r.length).toBe(faces);
    for (const f of r) {
      const where = `face ${f.i} "${f.txt}"`;
      expect(f.n, where + ' has ink').toBeGreaterThan(150);
      expect(f.y1 - f.y0, where + ' is legibly tall (more than 2% of the cell; the barrel bug left 5 px)').toBeGreaterThan(Math.round(f.cell * .02));
      expect(f.x0, where + ' stays inside its cell').toBeGreaterThanOrEqual(1); expect(f.y0, where).toBeGreaterThanOrEqual(1);
      expect(f.x1, where).toBeLessThanOrEqual(f.cell - 2); expect(f.y1, where).toBeLessThanOrEqual(f.cell - 2);
    }
  });
}
