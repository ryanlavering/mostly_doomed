// v5.0 slice 8 (PD-304): class resources.
import { test, expect } from '@playwright/test';
import { poolsOf, restPools } from '../src/resources.js';
import { normalizeCharacter } from '../src/characters.js';

const mk = (cls, level, o = {}) => ({ id: 'x', name: 'X', class: cls, level, stats: { cha: { base: 16 } }, ...o });
const by = (ch, id) => poolsOf(ch).find(p => p.id === id);

test('@quick maxima follow the class table', () => {
  expect([1, 3, 6, 12, 17].map(l => by(mk('Barbarian', l), 'rage').max)).toEqual([2, 3, 4, 5, 6]);
  expect(by(mk('Monk', 1), 'ki')).toBeUndefined(); expect(by(mk('Monk', 7), 'ki').max).toBe(7);
  expect(by(mk('Sorcerer', 5), 'sorcery').max).toBe(5); expect(by(mk('Paladin', 4), 'layonhands').max).toBe(20);
  expect([1, 2, 17].map(l => (by(mk('Fighter', l), 'actionsurge') || { max: 0 }).max)).toEqual([0, 1, 2]);
  expect([8, 9, 13, 17].map(l => (by(mk('Fighter', l), 'indomitable') || { max: 0 }).max)).toEqual([0, 1, 2, 3]);
  expect([1, 2, 6, 18].map(l => (by(mk('Cleric', l), 'channel') || { max: 0 }).max)).toEqual([0, 1, 2, 3]);
  expect(by(mk('Bard', 3), 'inspiration').max).toBe(3); expect(by(mk('Bard', 3), 'inspiration').recharge).toBe('long'); expect(by(mk('Bard', 5), 'inspiration').recharge).toBe('short');
  expect(poolsOf(mk('Rogue', 5))).toEqual([]); expect(poolsOf(mk('', 5))).toEqual([]); expect(poolsOf(null)).toEqual([]);
});
test('@quick rests restore by recharge; spent counts are clamped and validated', () => {
  const f = mk('Fighter', 9, { pools: { secondwind: 1, actionsurge: 1, indomitable: 1 } });
  expect(poolsOf(f).map(p => p.left)).toEqual([0, 0, 0]);
  const s = restPools(f, 'short'); expect(s.restored).toEqual(['Second Wind', 'Action Surge']); expect(s.pools).toEqual({ indomitable: 1 });
  const l = restPools(f, 'long'); expect(l.restored.length).toBe(3); expect(l.pools).toEqual({});
  expect(restPools(mk('Fighter', 9), 'long')).toBeNull();
  expect(by(mk('Monk', 3, { pools: { ki: 99 } }), 'ki').used).toBe(3);   // clamped to the maximum
  const n = normalizeCharacter({ id: 'a', name: 'A', pools: { rage: 2, bad: -1, worse: 'x' } }); expect(n.character.pools).toEqual({ rage: 2 });
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('pips spend and restore, Rage spends a rage and is refused when none are left, a short rest restores Second Wind', async ({ app, page }) => {
  await app.open({ seed: 4 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Brun'); o.edit(i, { class: 'Barbarian', level: 1, traits: ['rage'] }); });
  await app.nav.openSheet();
  await uexpect(page.locator('#chpools [data-pool="rage"] .ch-slotn')).toHaveText('2 / 2');
  await page.locator('#chsituation [data-sit="rage"]').click();
  await uexpect(page.locator('#chpools [data-pool="rage"] .ch-slotn')).toHaveText('1 / 2');
  await page.locator('#chsituation [data-sit="rage"]').click();   // off (no refund)
  await page.locator('#chsituation [data-sit="rage"]').click();   // on again: last rage
  await uexpect(page.locator('#chpools [data-pool="rage"] .ch-slotn')).toHaveText('0 / 2');
  await page.locator('#chsituation [data-sit="rage"]').click();   // off
  await page.locator('#chsituation [data-sit="rage"]').click();   // refused
  uexpect(await app.run(pd => !!pd.charOps.list()[0].active.rage)).toBe(false);
  await page.locator('#chpools [data-pool="rage"] .ch-pip').first().click();   // give one back by hand
  await uexpect(page.locator('#chpools [data-pool="rage"] .ch-slotn')).toHaveText('1 / 2');
  await app.run(pd => { const o = pd.charOps, c = o.list()[0]; o.edit(c.id, { class: 'Fighter', level: 3 }); o.setPoolUsed(c.id, 'secondwind', 1); const r = o.rest(c.id, 'short'); return r.text; });
  uexpect(await app.run(pd => pd.charOps.list()[0].pools)).toEqual({ rage: 1 });   // rage is a long-rest pool: still 1 spent (it is no longer a Fighter pool, but the count is kept)
});
