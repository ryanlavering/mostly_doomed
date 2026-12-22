// PD-371: a monster with a death effect gives the DM a prompt with the area, the save and the damage. Nothing happens without a tap.
import { test, expect } from './helpers/app.mjs';
import { DEATHS, areaFor, newDeaths, sentence, takes, deathOf } from '../src/table/burst.js';
import { targets, clean } from '../src/map/template.js';
import { gap } from '../src/table/range.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { until } from './helpers/table.mjs';

test('@quick every listed monster is in the pack, and numbered copies are found', () => {
  for (const n of Object.keys(DEATHS)) expect(P.monsters.some(m => m.name === n), n).toBe(true);
  expect(deathOf('Magmin 2').dc).toBe(11); expect(deathOf('Goblin 1')).toBeNull();
  expect(sentence(DEATHS.Magmin)).toBe('Each creature within 10 ft makes a DC 11 Dexterity save: 2d6 fire damage on a failure, half on a success.');
  expect(sentence(DEATHS['Dust Mephit'])).toMatch(/DC 10 Constitution save: blinded/);
});
test('@quick the area is every cell within the distance, for each size and at the map edges', () => {
  for (const [p, e] of [[{ x: 9, y: 9, sz: 1 }, DEATHS.Magmin], [{ x: 0, y: 0, sz: 1 }, DEATHS.Magmin], [{ x: 19, y: 19, sz: 1 }, DEATHS.Magmin], [{ x: 1, y: 7, sz: 1 }, DEATHS['Ice Mephit']], [{ x: 8, y: 8, sz: 3 }, DEATHS.Balor], [{ x: 0, y: 9, sz: 3 }, DEATHS.Balor], [{ x: 9, y: 9, sz: 2 }, DEATHS.Magmin]]) {
    const pos = {}, want = []; for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const c = { x, y, sz: 1 }, k = `m:${x},${y}`; pos[k] = c; const inside = x >= p.x && x < p.x + p.sz && y >= p.y && y < p.y + p.sz; if (inside || gap(c, p) <= e.r) want.push(k); }
    const t = clean(areaFor(p, e), 20, 20); expect(t, JSON.stringify(p)).not.toBeNull(); expect(targets(t, pos)).toEqual(want.sort());
  }
});
test('@quick a death is announced once, not for one already dead at first sight, and again after a restore', () => {
  const seen = {}, row = (n, cur) => ({ name: n, hp: { cur, max: 9 } });
  expect(newDeaths([row('Magmin 1', 9), row('Magmin 2', 0), row('Goblin', 0)], seen)).toEqual([]);
  expect(newDeaths([row('Magmin 1', 0), row('Magmin 2', 0)], seen)).toEqual(['Magmin 1']); expect(newDeaths([row('Magmin 1', 0)], seen)).toEqual([]);
  newDeaths([row('Magmin 1', 9)], seen); expect(newDeaths([row('Magmin 1', 0)], seen)).toEqual(['Magmin 1']);
  expect([takes(DEATHS.Magmin, 7, true), takes(DEATHS.Magmin, 7, false), takes(DEATHS['Steam Mephit'], 7, true)]).toEqual([3, 7, 0]);
});
test('the DM sees the prompt, places the area, marks the saves and applies the damage once', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible(); await until(page, () => window.__pdTable);
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready && window.__pdTable.view().game.dm);
  await page.evaluate(async () => {
    const pd = window.__pd, t = window.__pdTable, { encode, makeMap } = await import('/src/map/grid.js');
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Magmin 1', ac: 14, hp: { cur: 9, max: 9 } }, { name: 'Ogre 1', ac: 11, hp: { cur: 59, max: 59 } }, { name: 'Goblin 1', ac: 15, hp: { cur: 7, max: 7 } }] };
    t.submit('g/map', { enc: encode(makeMap(20, 12)) });
    t.submit('g/place', { key: 'm:Magmin 1', x: 5, y: 5, sz: 1 }); t.submit('g/place', { key: 'm:Ogre 1', x: 7, y: 5, sz: 1 }); t.submit('g/place', { key: 'm:Goblin 1', x: 12, y: 5, sz: 1 });
  });
  await until(page, () => window.__pdTable.view().game.pos['m:Goblin 1']); await page.waitForTimeout(1500);   // the poll has to see it alive
  const card = page.locator('[data-burst="Magmin 1"]'); await expect(card).toHaveCount(0);
  await page.evaluate(() => { window.__pd.bag.init.rows[0].hp.cur = 0; });
  await expect(card).toContainText('Magmin 1 dies: Death Burst'); await expect(card).toContainText('DC 11 Dexterity save');
  await card.getByRole('button', { name: 'Show who is hit' }).click();
  await until(page, () => (window.__pdTable.view().game.tpl[0] || { hits: [] }).hits.includes('m:Ogre 1'));
  expect(await page.evaluate(() => window.__pdTable.view().game.tpl[0].hits)).not.toContain('m:Goblin 1');
  await expect(card.getByRole('button', { name: /Roll 2d6/ })).toBeDisabled();
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.tpl[0]; for (const k of e.hits) t.submit('g/tplsave', { id: e.id, key: k, ok: false }); });
  await card.getByRole('button', { name: /Roll 2d6/ }).click(); await expect(card).toHaveCount(0);
  const hp = await page.evaluate(() => window.__pd.bag.init.rows.map(r => r.hp.cur)); expect(hp[1]).toBeGreaterThanOrEqual(47); expect(hp[1]).toBeLessThanOrEqual(57); expect(hp[2]).toBe(7);
  expect(await page.evaluate(() => window.__pdTable.view().game.tpl.length)).toBe(0);
});

test('the last foe to die still gets its card, though its token has left the map (a lone Magmin, run 10)', async () => {
  const { tickBurst, renderBurst } = await import('../src/table/burstpane.js'), $ = (tag, a, ...k) => ({ tag, a, k }), t = { meta: { roomId: 'lone' }, emit() {}, submit() {} }, row = { name: 'Magmin 1', hp: { cur: 9, max: 9 } }, pd = { bag: { init: { rows: [row] } } }, map = { w: 9, h: 9, cells: [] };
  tickBurst(t, { map, pos: { 'm:Magmin 1': { x: 4, y: 4, sz: 1 } } }, true, pd); row.hp.cur = 0; tickBurst(t, { map, pos: {} }, true, pd); pd.bag.init.rows = []; tickBurst(t, { map, pos: {} }, true, pd);
  const cards = renderBurst({ table: t, g: { map, pos: {}, tpl: [] }, isDM: true, pd, $ }); expect(cards.length).toBe(1); expect(JSON.stringify(cards)).toContain('Magmin 1 dies: Death Burst');
  tickBurst({ ...t, meta: { roomId: 'other' } }, { map, pos: {} }, true, { bag: { init: { rows: [{ name: 'Magmin 2', hp: { cur: 0, max: 9 } }] } } }); expect(renderBurst({ table: t, g: { map, pos: {}, tpl: [] }, isDM: true, pd, $ })).toBeNull();   // another table starts clean
});

test('a death still to be dealt with comes back after a reload, and does not come back once it is done', async () => {
  const { tickBurst, renderBurst } = await import('../src/table/burstpane.js'), $ = (tag, a, ...k) => ({ tag, a, k }), sent = [], map = { w: 9, h: 9, cells: [] }, pd = { bag: { init: { rows: [] } } };
  let g = { map, pos: {}, tpl: [], enc: { phase: 'free', down: { 'm:Magmin 3': true }, burst: [{ name: 'Magmin 3', x: 4, y: 4, sz: 1 }] } }; const t = { meta: { roomId: 'reload' }, emit() {}, submit: (k, d) => sent.push([k, d]), view: () => ({ game: g }) };
  tickBurst(t, g, true, pd); const cards = renderBurst({ table: t, g, isDM: true, pd, $ }); expect(cards.length).toBe(1);
  const find = n => n && n.k ? n.k.flat().map(x => x && x.tag === 'button' && x.k[0] === 'Skip' ? x : find(x)).find(Boolean) : null; find(cards[0]).a.onclick(); expect(sent).toEqual([['g/burst', { name: 'Magmin 3' }]]);
  tickBurst(t, g, true, pd); expect(renderBurst({ table: t, g, isDM: true, pd, $ })).toBeNull();   // the table has not answered yet
  g = { ...g, enc: { ...g.enc, burst: [] } }; tickBurst(t, g, true, pd); expect(renderBurst({ table: t, g, isDM: true, pd, $ })).toBeNull();
});

test('@quick a captive in the area is named on the card', async () => {
  const { captivesIn } = await import('../src/table/burstpane.js'), a = clean(areaFor({ x: 9, y: 3, sz: 1 }, DEATHS.Magmin), 20, 20), l = (x, y, kind = 'npc') => ({ id: 'q', x, y, kind, label: 'Odalys (bound)' });
  expect(captivesIn({ loot: [l(9, 5)] }, a)).toEqual(['Odalys']); expect(captivesIn({ loot: [l(9, 6)] }, a)).toEqual([]); expect(captivesIn({ loot: [l(9, 5, 'loot')] }, a)).toEqual([]);
});

// Run 12, friction 027: "Magmin 1 dies" stayed on screen after a restore had brought the Magmin back, and its real death would have used the old square.
test('a restore takes the card back with the death, and the next death gets a new card on its own square', async () => {
  const { tickBurst, renderBurst } = await import('../src/table/burstpane.js'), $ = (tag, a, ...k) => ({ tag, a, k }), sent = [], map = { w: 20, h: 20, cells: [] }, row = { name: 'Magmin 4', hp: { cur: 5, max: 9 } }, pd = { bag: { init: { rows: [row] } } };
  let g = { map, pos: { 'm:Magmin 4': { x: 9, y: 2, sz: 1 } }, tpl: [], enc: { phase: 'combat', down: {}, burst: [] } }; const t = { meta: { roomId: 'back' }, emit() {}, submit: (k, d) => sent.push([k, d]), view: () => ({ game: g }) }, look = () => { tickBurst(t, g, true, pd); return renderBurst({ table: t, g, isDM: true, pd, $ }); };
  look(); row.hp.cur = 0; g = { ...g, enc: { ...g.enc, down: { 'm:Magmin 4': true }, burst: [{ name: 'Magmin 4', x: 9, y: 2, sz: 1 }] } }; expect(look()).toHaveLength(1);
  g = { ...g, restored: { at: 77 }, pos: { 'm:Magmin 4': { x: 5, y: 4, sz: 1 } }, enc: { phase: 'combat', down: {}, burst: [] } }; row.hp.cur = 1; expect(look()).toBeNull(); expect(look()).toBeNull();
  row.hp.cur = 0; g = { ...g, enc: { ...g.enc, down: { 'm:Magmin 4': true }, burst: [{ name: 'Magmin 4', x: 5, y: 4, sz: 1 }] } }; const c = look(); expect(c).toHaveLength(1);
  const find = n => n && n.k ? n.k.flat().map(x => x && x.tag === 'button' && x.k[0] === 'Show who is hit' ? x : find(x)).find(Boolean) : null; find(c[0]).a.onclick(); expect(sent.at(-1)[1]).toMatchObject(areaFor({ x: 5, y: 4, sz: 1 }, DEATHS.Magmin));
});
