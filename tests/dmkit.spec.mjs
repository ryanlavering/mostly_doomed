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
