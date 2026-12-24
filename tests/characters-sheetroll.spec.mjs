// Characters spike, stage 4: rolling from a character's sheet (rolled in code here), trait notes in the result and the log, the character log line.
import { test, expect } from './helpers/app.mjs';

const VEX = { class: 'Rogue', level: 3, stats: { dex: { base: 14, bonus: 3 }, wis: 14 }, proficient: { skills: { stealth: 2 }, saves: [] }, traits: ['halfling-lucky'] };
const make = (page, hero, name = 'Vex') => page.evaluate(([h, n]) => { const pd = window.__pd, id = pd.charOps.create(n); pd.charOps.edit(id, h); return id; }, [hero, name]);

test('rolling logs the sheet label, character, tags and what Lucky did, and writes one line in the character log', async ({ app, page }) => {
  await app.open({ seed: 3 }); await make(page, VEX);
  const rolls = await page.evaluate(() => { const pd = window.__pd, out = [];
    for (let i = 0; i < 200; i++) { pd.charOps.edit('vex', { log: [] }); pd.rollAttack('vex', 'skill:stealth'); out.push({ e: pd.bag.log.at(-1), ev: pd.charOps.find('vex').log }); if (out.some(o => /\b1→/.test(o.e.detail))) break; }
    return out; });
  let sawArrow = 0, sawPlain = 0;
  for (const { e, ev } of rolls) {
    expect(e).toMatchObject({ set: 'Stealth · Vex', quick: true, character: 'vex', tags: ['check', 'skill'] });
    expect(e.notation).toBe('1d20r1+7'); expect(ev).toHaveLength(1); expect(ev[0]).toMatchObject({ type: 'roll', data: { key: 'skill:stealth' } });
    const arrow = e.detail.match(/\b1→(\d+)/);
    if (arrow) { sawArrow++; expect(e.notes).toEqual([`Lucky: 1→${arrow[1]}`]); expect(ev[0].text).toBe(`Stealth ${e.total} (quick) (${e.notes[0]})`); } else { sawPlain++; expect(e.notes || []).toEqual([]); expect(ev[0].text.trim().startsWith(`Stealth ${e.total}`)).toBe(true); }
    expect(+e.total).toBeGreaterThanOrEqual(8); expect(+e.total).toBeLessThanOrEqual(27);   // d20 + 7, a rerolled 1 included
  }
  expect(sawArrow).toBeGreaterThan(0); expect(sawPlain).toBeGreaterThan(0);
});

test('a character without the trait rolls plain: no reroll, no notes', async ({ app, page }) => {
  await app.open({ seed: 5 }); await make(page, { ...VEX, traits: [] }, 'Grix');
  const e = await page.evaluate(() => { window.__pd.rollAttack('grix', 'save:dex'); return window.__pd.bag.log.at(-1); });
  expect(e.notation).toBe('1d20+3'); expect(e.notes).toBeUndefined(); expect(e.character).toBe('grix');
});

test('on the sheet a row and its lightning button both roll in place, and the result says what Lucky did', async ({ app, page }) => {
  await app.open({ seed: 7 }); await make(page, VEX); await app.nav.openSheet();
  await page.click('#charlist .ch-row[data-key="save:dex"] .ch-zap');
  expect(await app.run(pd => ({ n: pd.bag.log.length, q: pd.bag.log.at(-1).quick, set: pd.bag.log.at(-1).set }))).toEqual({ n: 1, q: true, set: 'Dex save · Vex' });
  await expect(page.locator('#charlist .ch-sheet')).toBeVisible();
  let e;   // Lucky shows when a 1 comes up: tap until one does (Vex is not proficient in Perception)
  for (let i = 0; i < 200 && !(e && e.notes); i++) { await page.click('#charlist .ch-row[data-key="skill:perception"]'); e = await app.run(pd => pd.bag.log.at(-1)); }
  expect(e).toMatchObject({ set: 'Perception · Vex', quick: true, character: 'vex', tags: ['check', 'skill', 'untrained'] }); expect(e.notes[0]).toMatch(/^Lucky: /);
  await expect(page.locator('#playroll')).toContainText('Perception · Vex'); await expect(page.locator('#charlist .ch-sheet')).toBeVisible();
});
