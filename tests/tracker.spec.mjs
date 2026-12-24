// The initiative rows the table keeps in the bag (tracker.js), through the host calls. The dice app's tracker panel is not here.
import { test, expect } from './helpers/app.mjs';

const setup = async app => {
  await app.open({ seed: 7 });
  return app.run(pd => {
    const o = pd.charOps; for (const c of [...o.list()]) o.remove(c.id);
    const mira = o.create('Mira'); o.edit(mira, { class: 'Wizard', level: 3, hp: { max: 20, cur: 20 } });
    return mira;
  });
};

test('an initiative roll from the sheet adds a linked row; damage reaches the sheet and Next skips the defeated', async ({ app, page }) => {
  const mira = await setup(app);
  await app.run((pd, id) => pd.rollAttack(id, 'init'), mira);
  let t = await app.run(pd => pd.trackerRows());
  expect(t.rows).toHaveLength(1); expect(t.rows[0]).toMatchObject({ name: 'Mira', kind: 'pc', cid: mira });
  await app.run((pd, id) => { pd.bag.init = { rows: [{ name: 'Goblin 1', total: 30, kind: 'monster', hp: { max: 7, cur: 7 } }, { name: 'Goblin 2', total: 29, kind: 'monster', hp: { max: 7, cur: 7 } }, { name: 'Mira', total: 11, kind: 'pc', cid: id }], turn: 0, round: 1 }; }, mira);
  const r = await app.run(pd => pd.applyDamage([{ target: { row: 'Goblin 2' }, amount: 9 }, { target: { row: 'Mira' }, amount: 6 }]));
  expect(r.ok).toBe(true);
  expect(r.results.map(x => x.hpAfter)).toEqual([0, 14]);
  expect(await app.run((pd, id) => pd.charOps.find(id).hp.cur, mira)).toBe(14);
  t = await app.run(pd => pd.nextTurn());
  expect(t).toMatchObject({ turn: 2, round: 1 });
  t = await app.run(pd => pd.nextTurn());
  expect(t).toMatchObject({ turn: 0, round: 2 });
  await page.locator('#undotoastbtn').click();
  expect(await app.run((pd, id) => [pd.bag.init.rows[1].hp.cur, pd.charOps.find(id).hp.cur], mira)).toEqual([7, 20]);
});

test('a saving throw for each pack monster against a DC names the creature in the log', async ({ app, page }) => {
  await setup(app);
  await app.run(pd => pd.bag.log.splice(0));
  const res = await app.run(pd => [0, 1, 2].map(() => pd.rollSave('Goblin', 'dex', { dc: 13, adv: true })));
  for (const r of res) { expect(r.ok).toBe(true); expect(r.mod).toBe(2); expect(r.pass).toBe(r.total >= 13); expect(r.detail).toMatch(/adv/); }
  expect(await app.run(pd => pd.bag.log.map(e => e.set))).toEqual(['Goblin DEX save', 'Goblin DEX save', 'Goblin DEX save']);
});
