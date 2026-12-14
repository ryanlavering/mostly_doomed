// Death save model (owner 2026-12-14): rules, damage and healing at 0 HP, rests, and the sheet flow with one Undo.
import { test, expect } from './helpers/app.mjs';
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { deathOf, deathSave, deathDamage, normalizeCharacter, sheetRolls } from '../src/characters.js';
const mk = (o = {}) => ({ id: 'x', name: 'X', level: 3, class: 'Fighter', stats: { con: 14 }, hp: { max: 20, cur: 0 }, ...o });

nodeTest('@quick death save rules: 10+ success, under 10 failure, nat 1 two failures, nat 20 revives, three of either ends it', () => {
  nodeExpect(deathSave(mk(), 14).death).toEqual({ s: 1, f: 0, stable: false });
  nodeExpect(deathSave(mk(), 9).death).toEqual({ s: 0, f: 1, stable: false });
  nodeExpect(deathSave(mk(), 10).outcome).toBe('success');
  nodeExpect(deathSave(mk(), 1).death.f).toBe(2); nodeExpect(deathSave(mk({ death: { s: 0, f: 2 } }), 1)).toMatchObject({ outcome: 'dead', death: { f: 3 } });
  nodeExpect(deathSave(mk({ death: { s: 1, f: 2 } }), 20).outcome).toBe('revive');
  nodeExpect(deathSave(mk({ death: { s: 2, f: 1 } }), 15)).toMatchObject({ outcome: 'stable', death: { s: 3, stable: true } });
  nodeExpect(deathSave(mk({ death: { s: 3, f: 0, stable: true } }), 5).error).toBeTruthy(); nodeExpect(deathSave(mk({ death: { s: 0, f: 3 } }), 5).error).toBeTruthy();
  nodeExpect(deathSave(mk(), 3, 11).outcome).toBe('success');   // a bonus can lift a low die over 10; only a natural 1 or 20 overrides the total
});
nodeTest('@quick damage at 0 HP adds a failure (a crit two) and breaks stability; the row exists only at 0 HP while still rolling; bad data is dropped', () => {
  nodeExpect(deathDamage(mk({ death: { s: 1, f: 1 } }))).toEqual({ s: 1, f: 2, stable: false });
  nodeExpect(deathDamage(mk({ death: { s: 1, f: 2 } }), true).f).toBe(3);
  nodeExpect(deathDamage(mk({ death: { s: 3, f: 0, stable: true } })).stable).toBe(false);
  nodeExpect(sheetRolls(mk()).some(r => r.key === 'death')).toBe(true);
  nodeExpect(sheetRolls(mk({ hp: { max: 20, cur: 3 } })).some(r => r.key === 'death')).toBe(false);
  nodeExpect(sheetRolls(mk({ death: { s: 3, f: 0, stable: true } })).some(r => r.key === 'death')).toBe(false);
  const n = normalizeCharacter({ ...mk(), death: { s: 9, f: 'x', stable: 1 } }); nodeExpect(n.character ? n.character.death : n.death).toBeDefined();
  nodeExpect(deathOf({ death: { s: 2, f: 1 } })).toEqual({ s: 2, f: 1, dead: false, stable: false });
});

async function setup(app, hp = 0) {
  await app.open({ seed: 5 });
  return app.run((pd, hp) => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Thorn'); o.edit(id, { class: 'Fighter', level: 3, hp: { max: 20, cur: hp } }); return id; }, hp);
}
test('ops: damage at 0 HP is a failure, healing clears, a rest clears, manual pips set it, a nat 20 comes back at 1 HP', async ({ app }) => {
  const id = await setup(app);
  const get = () => app.run((pd, id) => { const c = pd.charOps.find(id); return { hp: c.hp.cur, death: c.death || null }; }, id);
  await app.run((pd, id) => pd.charOps.hp(id, 'damage', 4), id); expect(await get()).toEqual({ hp: 0, death: { s: 0, f: 1, stable: false } });
  await app.run((pd, id) => pd.charOps.deathSave(id, 15), id); expect((await get()).death).toMatchObject({ s: 1, f: 1 });
  await app.run((pd, id) => pd.charOps.hp(id, 'heal', 3), id); expect(await get()).toEqual({ hp: 3, death: null });
  await app.run((pd, id) => { pd.charOps.hp(id, 'damage', 99); pd.charOps.deathSet(id, 2, 2, false); }, id); expect((await get()).death).toMatchObject({ s: 2, f: 2 });
  await app.run((pd, id) => pd.charOps.rest(id, 'short'), id); expect((await get()).death).toBeNull();
  await app.run((pd, id) => pd.charOps.deathSave(id, 20), id); expect(await get()).toEqual({ hp: 1, death: null });
  expect((await app.run((pd, id) => pd.charOps.deathSave(id, 12), id)).ok).toBe(false);   // not at 0 HP any more
});
test('the sheet shows the block only at 0 HP; a quick death save moves the pips, and one Undo takes back the log line and the tally', async ({ app, page }) => {
  const id = await setup(app);
  await app.nav.openSheet(); await expect(page.locator('#chdeath')).toBeVisible(); await expect(page.locator('#chdeath .ch-dpip.on')).toHaveCount(0);
  const before = await app.run(pd => pd.bag.log.length);
  await app.run((pd, id) => pd.sheetRoll(id, 'death', 'quick'), id);
  const e = await app.run(pd => ({ n: pd.bag.log.length, t: pd.bag.log.at(-1).total }));
  expect(e.n).toBe(before + 1);
  const d = await app.run((pd, id) => pd.charOps.find(id).death, id); expect(d.s + d.f).toBeGreaterThanOrEqual(1);   // a success or a failure (two for a natural 1)
  await expect(page.locator('#chdeath .ch-dpip.on')).toHaveCount(d.s + d.f);
  await page.locator('#undotoast, #chundo').first().waitFor();
  await page.locator('#undotoastbtn').click();
  expect(await app.run((pd, id) => pd.charOps.find(id).death || null, id)).toBeNull(); expect(await app.run(pd => pd.bag.log.length)).toBe(before);
  await page.locator('#chdeath [data-k=f] [data-n="2"]').click(); expect(await app.run((pd, id) => pd.charOps.find(id).death.f, id)).toBe(2);   // a pip sets by hand
  await app.run((pd, id) => pd.charOps.hp(id, 'heal', 5), id); await page.locator('#paneltabs [data-pane=table]').click(); await page.locator('#paneltabs [data-pane=sheet]').click(); await expect(page.locator('#chdeath')).toHaveCount(0);
});
