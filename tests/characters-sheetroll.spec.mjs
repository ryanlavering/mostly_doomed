// Characters spike, stage 4: rolling from a character's sheet (mat, quick), trait notes in the result and the log, the character log line.
import { test, expect } from './helpers/app.mjs';

const VEX = { class: 'Rogue', level: 3, stats: { dex: { base: 14, bonus: 3 }, wis: 14 }, proficient: { skills: { stealth: 2 }, saves: [] }, traits: ['halfling-lucky'] };
/* the shared page keeps its characters between tests, so every test starts by emptying the bag of them (inline: app.run sends functions as source) */

test('a sheet row sets the dice out with Lucky and the bonus in, and logs nothing until the player rolls', async ({ shared: app }) => {
  await app.reset(3);
  const r = await app.run((pd, vex) => {
    pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = make_(pd, vex), before = pd.bag.log.length, ok = pd.sheetRoll(id, 'skill:stealth', 'mat');
    function make_(pd, vex) { const id = pd.charOps.create('Vex'); pd.charOps.edit(id, vex); return id; }
    return { ok, notation: pd.state.notation, shape: pd.state.shape, logged: pd.bag.log.length - before, active: pd.bag.active.set, events: pd.charOps.find(id).log || [] };
  }, VEX);
  expect(r.ok).toBe(true); expect(r.notation).toBe('1d20r1+7'); expect(r.shape).toBe('custom'); expect(r.logged).toBe(0); expect(r.active).toBeNull(); expect(r.events).toEqual([]);
});

/* a rerolled die is re-thrown by the engine (PD-212); with Auto-reroll on it does so by itself, otherwise the die waits for the player and the roll is logged after the re-throw */
test('rolling it logs the sheet label, character, tags and what Lucky did, and writes one line in the character log', async ({ shared: app }) => {
  let sawArrow = 0, sawPlain = 0;
  for (let seed = 1; seed <= 60 && (!sawArrow || !sawPlain); seed++) {
    await app.reset(seed);
    const r = await app.run((pd, vex) => {
      pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Vex'); pd.charOps.edit(id, vex);
      pd.state.autoReroll = true; pd.sheetRoll(id, 'skill:stealth', 'mat'); pd.startRoll(false, false); pd.simRoll(); pd.settleRoll();
      const e = pd.bag.log.at(-1), ev = pd.charOps.find(id).log;
      return { e, ev, res: document.querySelector('#result .brk.trait') ? document.querySelector('#result .brk.trait').textContent : null };
    }, VEX);
    expect(r.e).toMatchObject({ set: 'Stealth · Vex', character: 'vex', tags: ['check', 'skill'] });
    expect(r.e.notation).toBe('1d20r1+7'); expect(r.ev).toHaveLength(1); expect(r.ev[0]).toMatchObject({ type: 'roll', data: { key: 'skill:stealth', at: r.e.ts } });
    const arrow = r.e.detail.match(/\b1→(\d+)/);
    if (arrow) { sawArrow++; expect(r.e.notes).toEqual([`Lucky: 1→${arrow[1]}`]); } else { sawPlain++; expect(r.e.notes || []).toEqual([]); }
    if (r.e.notes && r.e.notes.length) { expect(r.res).toBe(r.e.notes[0]); expect(r.ev[0].text).toBe(`Stealth ${r.e.total} (${r.e.notes[0]})`); } else { expect(r.res).toBeNull(); expect(r.ev[0].text.trim().startsWith(`Stealth ${r.e.total}`)).toBe(true); }
    expect(+r.e.total).toBeGreaterThanOrEqual(8); expect(+r.e.total).toBeLessThanOrEqual(27);   // d20 + 7, a rerolled 1 included
  }
  expect(sawArrow).toBeGreaterThan(0); expect(sawPlain).toBeGreaterThan(0);
});

test('a character without the trait rolls plain: no reroll, no notes', async ({ shared: app }) => {
  await app.reset(5);
  const r = await app.run((pd, vex) => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Grix'); pd.charOps.edit(id, { ...vex, traits: [] }); pd.state.autoReroll = true; pd.sheetRoll(id, 'save:dex', 'mat'); const n = pd.state.notation; pd.startRoll(false, false); pd.simRoll(); pd.settleRoll(); return { n, e: pd.bag.log.at(-1) }; }, VEX);
  expect(r.n).toBe('1d20+3'); expect(r.e.notes).toBeUndefined(); expect(r.e.character).toBe('grix');
});

test('quick roll gives a result in place, logs it as quick with the character, and says what Lucky did', async ({ shared: app }) => {
  await app.reset(7);
  const r = await app.run((pd, vex) => {
    pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Vex'); pd.charOps.edit(id, vex);
    const before = pd.bag.log.length, ok = pd.sheetRoll(id, 'skill:perception', 'quick'), e = pd.bag.log.at(-1);
    return { ok, added: pd.bag.log.length - before, e, ev: pd.charOps.find(id).log, toast: document.querySelector('#quickres').textContent };
  }, VEX);
  expect(r.ok).toBe(true); expect(r.added).toBe(1);
  expect(r.e).toMatchObject({ set: 'Perception · Vex', quick: true, character: 'vex', tags: ['check', 'skill', 'untrained'] }); expect(r.e.notes[0]).toMatch(/^Lucky: /);   // Vex is not proficient in Perception
  expect(r.ev).toHaveLength(1); expect(r.ev[0].type).toBe('roll'); expect(r.toast).toContain('Perception · Vex'); expect(r.toast).toContain('Lucky');
});

test('in the Characters tab a row puts the dice on the mat and its lightning button rolls in place', async ({ app, page }) => {
  await app.open();
  await app.run((pd, vex) => { const id = pd.charOps.create('Vex'); pd.charOps.edit(id, vex); }, VEX);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await page.click('#charlist .ch-row[data-key="save:dex"] .ch-zap');                              // lightning: stays on the sheet, logs a quick roll
  expect(await app.run(pd => ({ n: pd.bag.log.length, q: pd.bag.log.at(-1).quick, set: pd.bag.log.at(-1).set }))).toEqual({ n: 1, q: true, set: 'Dex save · Vex' });
  await expect(page.locator('#charlist .ch-sheet')).toBeVisible();
  await page.click('#charlist .ch-row[data-key="skill:stealth"]');                                 // the row: the sheet closes and the dice wait on the mat
  await expect(page.locator('#bagsheet')).toBeHidden();
  expect(await app.run(pd => ({ n: pd.bag.log.length, notation: pd.state.notation }))).toEqual({ n: 1, notation: '1d20r1+7' });
});
