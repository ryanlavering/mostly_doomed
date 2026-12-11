// DM kit tier 1 (docs/design/dm-kit.md): the pure rules. Node only.
import { test, expect } from '@playwright/test';
import * as D from '../src/dmkit.js';
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('@quick conditions: de-duplicated, capped, toggled case-insensitively', () => {
  expect(D.cleanConds(['Poisoned', 'poisoned', ' ', 5, 'Prone'])).toEqual(['Poisoned', 'Prone']);
  expect(D.cleanConds(Array.from({ length: 30 }, (_, i) => 'c' + i))).toHaveLength(D.LIMITS.conds);
  expect(D.toggleCond(['Poisoned'], 'poisoned')).toEqual([]); expect(D.toggleCond([], 'Frightened')).toEqual(['Frightened']); expect(D.toggleCond(['Prone'], 'Prone', true)).toEqual(['Prone']);
});

test('@quick a row keeps what is valid and drops what is not', () => {
  expect(D.cleanRow({ name: 'Goblin', total: '12', hp: { max: 7, cur: 20 }, ac: 15, conds: ['Prone'], dead: true, cid: 'x' })).toEqual({ name: 'Goblin', total: 12, hp: { max: 7, cur: 7 }, ac: 15, conds: ['Prone'], dead: true, cid: 'x' });
  expect(D.cleanRow({ name: 'Old', total: 5 })).toEqual({ name: 'Old', total: 5 });   // a row from before the DM kit loads unchanged
  expect(D.cleanRow({ name: 'x' })).toBeNull(); expect(D.cleanRow({ name: 'y', total: 3, hp: { max: 0 }, ac: 99 })).toEqual({ name: 'y', total: 3 });
});

test('@quick damage and heal clamp; a monster at 0 is defeated and healing revives it; a PC is not auto-defeated', () => {
  const g = { name: 'G', total: 10, kind: 'monster', hp: { max: 7, cur: 7 } };
  const d = D.rowHp(g, 'damage', 9); expect(d.row.hp.cur).toBe(0); expect(d.row.dead).toBe(true); expect(d.from).toBe(7);
  const h = D.rowHp(d.row, 'heal', 3); expect(h.row.hp.cur).toBe(3); expect(h.row.dead).toBeUndefined();
  expect(D.rowHp(g, 'heal', 5).row.hp.cur).toBe(7);
  const pc = D.rowHp({ name: 'Mira', total: 11, kind: 'pc', hp: { max: 16, cur: 1 } }, 'damage', 5); expect(pc.row.hp.cur).toBe(0); expect(pc.row.dead).toBeUndefined();
  expect(D.rowHp({ name: 'n', total: 1 }, 'damage', 3).error).toBeTruthy(); expect(D.rowHp(g, 'damage', -2).error).toBeTruthy();
});

test('@quick Next skips defeated rows, wraps with a new round, and still moves when all are defeated', () => {
  const rows = [{ dead: false }, { dead: true }, { dead: false }];
  expect(D.nextTurn(rows, 0, 1)).toEqual({ turn: 2, round: 1 }); expect(D.nextTurn(rows, 2, 1)).toEqual({ turn: 0, round: 2 });
  expect(D.nextTurn([{ dead: true }, { dead: true }], 0, 1)).toEqual({ turn: 1, round: 1 }); expect(D.nextTurn([], 0, 3)).toEqual({ turn: 0, round: 3 });
});

test('@quick a group add numbers the names, shares a given score, or rolls d20 + mod each', () => {
  const a = D.groupRows({ name: 'Goblin', count: 3, score: 12, hp: 7, ac: 15 });
  expect(a.map(r => [r.name, r.total, r.hp.max, r.ac, r.kind])).toEqual([['Goblin 1', 12, 7, 15, 'monster'], ['Goblin 2', 12, 7, 15, 'monster'], ['Goblin 3', 12, 7, 15, 'monster']]);
  const b = D.groupRows({ name: 'Goblin', count: 2, mod: 2 }, seq(0, 0.99)); expect(b.map(r => r.total)).toEqual([3, 22]);
  expect(D.groupRows({ name: 'Mira', score: 11 })).toEqual([{ name: 'Mira', total: 11 }]);   // one plain entry stays a plain row
  expect(D.groupRows({ name: 'x', count: 500, score: 1 })).toHaveLength(D.LIMITS.group);
});

test('@quick ties swap only with a tied neighbour; ties are detected', () => {
  const rows = [{ name: 'A', total: 14 }, { name: 'B', total: 14 }, { name: 'C', total: 9 }];
  expect(D.isTie(rows, 0)).toBe(true); expect(D.isTie(rows, 2)).toBe(false);
  expect(D.moveTie(rows, 0, 1)).toBe(1); expect(rows.map(r => r.name)).toEqual(['B', 'A', 'C']);
  expect(D.moveTie(rows, 1, 1)).toBe(-1);   // C has a different score
});

test('@quick presets: own data only, unique by name, bounded; secret rolls never leave in the public log', () => {
  expect(D.savePreset([{ name: 'Goblin', hp: 7, ac: 15 }], { name: 'goblin', hp: 9, ac: 14, mod: 2 })).toEqual([{ name: 'goblin', hp: 9, ac: 14, mod: 2 }]);
  expect(D.cleanPresets([{ name: '' }, { name: 'Ogre', hp: 'x' }, null])).toEqual([{ name: 'Ogre' }]);
  const log = [{ total: 5 }, { total: 20, secret: true }]; expect(D.publicLog(log)).toEqual([{ total: 5 }]); expect(D.isSecret(log[1])).toBe(true);
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('a character can have conditions: chips on the sheet, a palette, a log line, and they survive a reload', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Mira'); o.edit(i, { class: 'Wizard', hp: { max: 16, cur: 16 } }); return i; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist .ch-card, #charlist [data-id]').first().click();
  await page.click('#chcondmore'); await page.click('#chcondpal [data-cond="Frightened"]');
  await uexpect(page.locator('#chconds [data-cond="Frightened"]')).toBeVisible();
  let c = await page.evaluate(i => window.__pd.charOps.find(i), id); uexpect(c.conditions).toEqual(['Frightened']); uexpect(c.log.at(-1)).toMatchObject({ type: 'cond', text: 'Frightened on' });
  await page.click('#chconds [data-cond="Frightened"]');
  c = await page.evaluate(i => window.__pd.charOps.find(i), id); uexpect(c.conditions).toEqual([]); uexpect(c.log.at(-1).text).toBe('Frightened off');
  const r = await page.evaluate(i => { const o = window.__pd.charOps; o.setCondition(i, 'Poisoned', true); return o.setCondition(i, 'Poisoned', true).conditions; }, id); uexpect(r).toEqual(['Poisoned']);   // setting it twice is not a second log line
  uexpect(await page.evaluate(i => window.__pd.charOps.find(i).log.filter(e => e.type === 'cond').length, id)).toBe(3);
});

async function openTracker(page, app) {
  await app.open(); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen');
}
const names = page => page.locator('#logpanel .lir input[aria-label="Initiative name"]').evaluateAll(a => a.map(x => x.value));
utest('tracker: "Goblin x3" with HP and AC adds three numbered monster rows; damage to 0 defeats one and Next skips it', async ({ app, page }) => {
  await openTracker(page, app);
  await page.fill('.liadd input[aria-label="Initiative entry name"]', 'Goblin x3'); await page.fill('.liadd input[aria-label="Hit points"]', '7'); await page.fill('.liadd input[aria-label="Armor class"]', '15'); await page.fill('.liadd input[aria-label="Initiative score"]', '12');
  await page.click('#liaddgo');
  uexpect(await names(page)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3']);
  await uexpect(page.locator('#logpanel .lihp')).toHaveText(['7/7', '7/7', '7/7']); await uexpect(page.locator('#logpanel .liac').first()).toHaveText('AC 15');
  await page.click('.liadd .linkbtn:has-text("Done")');
  await page.locator('#logpanel .liopenrow').nth(1).click();
  await page.fill('.lidet input[aria-label="HP amount"]', '9'); await page.click('.lidet [data-act="damage"]');
  await uexpect(page.locator('#logpanel .lir.dead')).toHaveCount(1); await uexpect(page.locator('#logpanel .lihp').nth(1)).toHaveText('0/7');
  await page.click('.lidet [data-act="undo"]'); await uexpect(page.locator('#logpanel .lir.dead')).toHaveCount(0);
  await page.fill('.lidet input[aria-label="HP amount"]', '9'); await page.click('.lidet [data-act="damage"]');
  const turn = () => app.run(pd => pd.bag.init.turn);
  await page.locator('#logpanel .lih .linkbtn', { hasText: 'Next' }).click();   // 0 -> skips the defeated row 1 -> 2
  uexpect(await turn()).toBe(2);
});
utest('tracker: conditions on a row show as chips; a linked player row mirrors the character (HP, AC, conditions both ways)', async ({ app, page }) => {
  await openTracker(page, app);
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Mira'); o.edit(i, { class: 'Wizard', ac: 12, hp: { max: 16, cur: 16 } }); return i; });
  await page.evaluate(i => { const pd = window.__pd; pd.bag.init = { rows: [{ name: 'Mira', total: 11, kind: 'pc', cid: i }], turn: 0, round: 1 }; pd.renderLog(); }, id);
  await uexpect(page.locator('#logpanel .lihp')).toHaveText('16/16'); await uexpect(page.locator('#logpanel .liac')).toHaveText('AC 12');
  await page.click('#logpanel .liopenrow'); await page.click('.lidet [data-cond="Frightened"]');
  uexpect(await page.evaluate(i => window.__pd.charOps.find(i).conditions, id)).toEqual(['Frightened']);   // the row wrote to her sheet
  await uexpect(page.locator('#logpanel .licond')).toHaveText('Frightened');
  await page.fill('.lidet input[aria-label="HP amount"]', '7'); await page.click('.lidet [data-act="damage"]');
  uexpect(await page.evaluate(i => window.__pd.charOps.find(i).hp.cur, id)).toBe(9);
  await page.evaluate(i => window.__pd.charOps.setCondition(i, 'Poisoned', true), id); await page.evaluate(() => window.__pd.renderLog());
  await uexpect(page.locator('#logpanel .licond')).toHaveText(['Frightened', 'Poisoned']);   // and her sheet wrote to the row
});
utest('tracker: a tie can be ordered by hand; presets save, fill the form and survive a reload; the bag file keeps them', async ({ app, page }) => {
  await openTracker(page, app);
  for (const [n, s] of [['Thorn', '14'], ['Pip', '14'], ['Mira', '9']]) { await page.fill('.liadd input[aria-label="Initiative entry name"]', n); await page.fill('.liadd input[aria-label="Initiative score"]', s); await page.click('#liaddgo'); }
  uexpect(await names(page)).toEqual(['Thorn', 'Pip', 'Mira']); await uexpect(page.locator('#logpanel .litie')).toHaveCount(2);
  await page.click('.liadd .linkbtn:has-text("Done")');
  await page.locator('#logpanel .liopenrow').nth(0).click(); await page.click('.lidet [data-act="down"]');
  uexpect(await names(page)).toEqual(['Pip', 'Thorn', 'Mira']);
  await page.click('#logpanel .liopen');
  await page.fill('.liadd input[aria-label="Initiative entry name"]', 'Goblin'); await page.fill('.liadd input[aria-label="Hit points"]', '7'); await page.fill('.liadd input[aria-label="Armor class"]', '15'); await page.fill('.liadd input[aria-label="Initiative modifier (rolls d20 + this when Score is empty)"]', '2');
  await page.click('#lipresave');
  uexpect(await app.run(pd => pd.bag.monsters)).toEqual([{ name: 'Goblin', hp: 7, ac: 15, mod: 2 }]);
  await page.fill('.liadd input[aria-label="Initiative entry name"]', ''); await page.click('.liadd [data-preset="Goblin"]');
  uexpect(await page.inputValue('.liadd input[aria-label="Initiative entry name"]')).toBe('Goblin'); uexpect(await page.inputValue('.liadd input[aria-label="Hit points"]')).toBe('7');
  await page.fill('.liadd input[aria-label="How many"]', '2'); await page.click('#liaddgo');   // no score: rolls d20+2 for each
  const rows = await app.run(pd => pd.bag.init.rows.filter(r => r.name.startsWith('Goblin')).map(r => r.total)); uexpect(rows).toHaveLength(2); for (const t of rows) { uexpect(t).toBeGreaterThanOrEqual(3); uexpect(t).toBeLessThanOrEqual(22); }
});

utest('secret roll: armed for one roll, marked in the log, left out of copies and bag files, then it resets', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay();
  const chip = page.locator('#qchips [data-secret]'); await uexpect(chip).toHaveAttribute('aria-pressed', 'false');
  await chip.click(); await uexpect(chip).toHaveAttribute('aria-pressed', 'true');
  await app.run(pd => { pd.state.notation = 'd20+6'; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); });
  await uexpect(chip).toHaveAttribute('aria-pressed', 'false');   // per roll: back off
  await app.run(pd => { pd.state.notation = 'd20+1'; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); });
  const r = await app.run(pd => ({ log: pd.bag.log.map(e => [e.notation, !!e.secret]), text: pd.logText ? pd.logText() : null, file: pd.bagFileJSON ? pd.bagFileJSON().log.map(e => e.notation) : null }));
  uexpect(r.log.filter(x => x[1]).length).toBe(1); uexpect(r.log.filter(x => !x[1]).length).toBeGreaterThanOrEqual(1);
  uexpect(r.text).not.toBeNull(); uexpect(r.text).not.toContain('d20+6'); uexpect(r.text).toContain('d20+1');
  uexpect(r.file).not.toBeNull(); uexpect(r.file.join()).not.toContain('+6');
  await app.nav.openLog(); await app.run(pd => pd.renderLog()); await uexpect(page.locator('#logpanel .lisec')).toHaveCount(1);
});
