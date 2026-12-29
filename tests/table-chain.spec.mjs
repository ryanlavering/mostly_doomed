// MD-35, docs/design/dm-checklist.md: what follows from what just happened, as lines.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { chainOf, isOpen } from '../src/table/chain.js';
import { until, justMe, randomIntoParty, twoPlayers, createMap, openSheet, closeSheet } from './helpers/table.mjs';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(12, 8)), label: 'T' });
  for (const [cid, name, bot] of [['o', 'Oak', false], ['v', 'Vex', true], ['t', 'Tamsin', true]]) g = red(g, 'g/seat', { bot, card: { cid, name, hp: { cur: 20, max: 20 } } });
  for (const [key, x] of [['c:o', 4], ['c:v', 5], ['c:t', 6], ['m:Steam Mephit 2', 5]]) g = red(g, 'g/place', { key, x, y: key[0] === 'm' ? 3 : 4 });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: ['c:o', 'c:v', 'c:t', 'm:Steam Mephit 2'].map((key, i) => ({ key, total: 20 - i })) });
}
const extra = o => ({ hp: { 'c:o': 20, 'c:v': 20, 'c:t': 3, 'm:Steam Mephit 2': 9 }, conc: { 'c:t': 'Bless' }, xp: { total: 50, unknown: [] }, ...o });
const ids = l => l.map(x => x.id);
const at = (l, id) => l.find(x => x.id === id);
const HIT = { kind: 'attack', key: 'c:o', target: 'm:Steam Mephit 2', total: 17, hit: true, n: 9 };

test('@quick a held hit: the line, and what would follow from it', () => {
  let g = red(fight(), 'g/allowset', { res: 'all' }); g = red(g, 'g/res', HIT);
  const l = chainOf(g, extra()), res = l[0];
  expect(res).toMatchObject({ kind: 'res', state: 'due' }); expect(res.does).toContain('Oak hits Steam Mephit 2');
  expect(l.slice(1).map(x => [x.kind, x.state])).toEqual([['down', 'would'], ['burst', 'would'], ['fight', 'would']]);
  expect(l[1].from).toBe(res.id); expect(l[2].does).toBe('Death Burst: everyone within 5 ft');
  expect(chainOf(g, extra({ hp: { 'm:Steam Mephit 2': 21 } }))).toHaveLength(1);   // not enough to drop it: nothing follows
  expect(l.every(x => x.why.length > 20)).toBe(true);
});
test('@quick a death burst to come, its saves and damage, then XP', () => {
  let g = red(fight(), 'g/down', { key: 'm:Steam Mephit 2' }), l = chainOf(g, extra());
  expect(ids(l)).toEqual(['burst:Steam Mephit 2', 'burst:Steam Mephit 2:saves']);   // XP waits for the burst
  expect(l[0]).toMatchObject({ state: 'due', needs: 'nothing' });
  g = red(g, 'g/tpl', { shape: 'cube', x: 4, y: 3, dir: 0, size: 15, spell: 'Death Burst', save: 'dex', dc: 10, dmg: '1d8', type: 'fire', half: false, burst: 'Steam Mephit 2', auto: true, n: 5 });
  const id = g.tpl[0].id; l = chainOf(g, extra()); expect(at(l, 'burst:Steam Mephit 2')).toBeUndefined();
  expect(at(l, `save:${id}|c:o`)).toMatchObject({ state: 'waiting', needs: 'roll' }); expect(at(l, `save:${id}|c:v`).state).toBe('due');   // Oak is played by hand
  expect(at(l, `hit:${id}|c:t`)).toMatchObject({ state: 'would', does: 'if it fails: 1d8 fire damage' });
  expect(at(l, `hit:${id}|c:t:down`)).toMatchObject({ from: `hit:${id}|c:t`, state: 'would', does: 'may fall to 0 HP' });   // 5 damage, 3 HP left
  expect(chainOf(g, extra({ hp: { 'c:t': 30 } })).find(x => x.id === `hit:${id}|c:t:conc`).does).toBe('Constitution save, DC 10, or Bless ends');
  g = red(g, 'g/tplsave', { id, key: 'c:v', ok: true, n: 14 }); g = red(g, 'g/tplsave', { id, key: 'c:t', ok: false, n: 4 }); l = chainOf(g, extra());
  expect(at(l, `save:${id}|c:v`)).toMatchObject({ state: 'done', result: 'rolled 14: safe' });
  expect(at(l, `hit:${id}|c:v`)).toMatchObject({ state: 'due', zero: true, does: 'takes no damage' });
  expect(at(l, `hit:${id}|c:t`)).toMatchObject({ state: 'due', zero: false, does: 'takes 5 fire damage' });
  expect(chainOf(g, extra({ takes: () => 2 })).find(x => x.id === `hit:${id}|c:t`).does).toBe('takes 2 fire damage');   // resistance
  g = red(g, 'g/tplhit', { id, key: 'c:t' }); expect(at(chainOf(g, extra()), `hit:${id}|c:t`).state).toBe('done');
  g = red(g, 'g/tplsave', { id, key: 'c:o', ok: true }); for (const key of ['c:o', 'c:v']) g = red(g, 'g/tplhit', { id, key });
  g = red(g, 'g/burst', { name: 'Steam Mephit 2' }); l = chainOf(g, extra()); expect(ids(l)).toEqual(['xp:' + g.award.id]); expect(l[0]).toMatchObject({ state: 'due', does: 'XP for the fight: 50, 16 each' });
  expect(chainOf(g, extra({ xp: { total: 0, unknown: ['Thing'] } }))[0].needs).toBe('ruling');
});
test('@quick a concentration save is a line: a person\'s waits, a bot\'s is due', () => {
  let g = red(fight(), 'g/conc', { key: 'c:o', dc: 12 }); g = red(g, 'g/conc', { key: 'c:t', dc: 10 });
  const l = chainOf(g, extra()); expect(l.map(x => x.state)).toEqual(['waiting', 'due']); expect(l[1].does).toBe('Constitution save, DC 10, or Bless ends'); expect(l.filter(isOpen)).toHaveLength(2);
  g = red(g, 'g/concres', { id: g.conc[0].id, ok: true }); expect(chainOf(g, extra()).map(x => x.state)).toEqual(['due']);
});

const shot = (p, name) => p.screenshot({ path: `test-results/shots/${name}.png` });
const sideways = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); });
const view = page => page.evaluate(() => window.__pdTable.view().game);
const by = (page, value) => page.evaluate(v => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, v), value);
const card = page => page.locator('#tabledrawer [data-question] [data-chain]');
const lineEl = (page, id) => page.locator(`#tabledrawer [data-sheet="chain"] [data-line^="${id}"]`);
const LAND = async rows => { const pd = window.__pd, t = window.__pdTable, { encode, makeMap } = await import('/src/map/grid.js'); pd.bag.init = { round: 1, turn: 0, rows: rows.map(([name, , , hp]) => ({ name, ac: 12, hp: { cur: hp, max: hp } })) };
  t.submit('g/map', { enc: encode(makeMap(20, 12)) }); for (const [name, x, y] of rows) t.submit('g/place', { key: 'm:' + name, x, y, sz: 1 }); };
/** A Just me game in `mode`: three characters round a Steam Mephit, the first played by hand, in a fight. */
async function mephit(app, page, mode, size = { width: 390, height: 844 }) {
  await page.setViewportSize(size); await app.open({ query: 'tablenet=loopback&seed=11' });
  await justMe(page); await until(page, () => window.__pdTable.view().ready);
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const cids = Object.values((await view(page)).cards).map(c => c.card.cid);
  await page.evaluate(c => { for (const id of c) window.__pd.charOps.edit(id, { hp: { max: 60, cur: 60 } }); window.__pd.save(); }, cids);
  await by(page, mode); await page.evaluate(LAND, [['Steam Mephit 1', 5, 5, 21]]);
  await page.evaluate(c => { const t = window.__pdTable; c.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 4 + i, y: 6 })); t.submit('g/autoplay', { cid: c[0], on: false }); }, cids);
  await until(page, () => Object.keys(window.__pdTable.view().game.pos).length === 4); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  await page.evaluate(c => window.__pdTable.submit('g/init', { rolls: [...c.map((id, i) => ({ key: 'c:' + id, total: 20 - i })), { key: 'm:Steam Mephit 1', total: 5 }] }), cids);
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  await page.evaluate(() => { const t = window.__pdTable, was = t.submit.bind(t); window.__sent = []; t.submit = (k, d) => { const ok = was(k, d); if (ok && /^g\/(tpl|tplsave|tplhit|award|burst)$/.test(k)) window.__sent.push(k); return ok; }; });
  return cids;
}
const kill = page => page.evaluate(async () => { const { changeHp } = await import('/src/table/hppane.js'), t = window.__pdTable; changeHp(t, t.view().game, 'm:Steam Mephit 1', 'damage', 99, window.__pd, true); });
const count = (page, op) => page.evaluate(o => window.__sent.filter(k => k === o).length, op);

test('Manual: the game waits; Apply all does the lines, stops at the hand-played character\'s save and goes on after it', async ({ app, page }) => {
  test.setTimeout(180000); const cids = await mephit(app, page, 'manual'); await kill(page);
  await expect(card(page)).toContainText('Steam Mephit 1: Death Burst: everyone within 5 ft', { timeout: 15000 });
  await page.waitForTimeout(4000); expect((await view(page)).tpl).toEqual([]); expect(await count(page, 'g/tpl')).toBe(0); expect((await view(page)).allow.res).toBe('all');   // nothing by itself
  await shot(page, 'md35-due-line-390x844'); expect(await sideways(page)).toBeLessThanOrEqual(1);
  await card(page).getByRole('button', { name: 'Apply', exact: true }).click(); await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  await page.waitForTimeout(2500); expect((await view(page)).tpl[0].saves).toEqual({});   // bots wait too
  await expect(card(page).locator('[data-chainmore]')).toHaveText(/\d+ more to do/); await card(page).locator('[data-chainmore]').click();
  const sheet = page.locator('#tabledrawer [data-sheet="chain"]');
  await expect(lineEl(page, 'save:')).toHaveCount(3); await expect(lineEl(page, `save:`).filter({ hasText: 'asked, waiting' })).toHaveCount(1);
  await expect(lineEl(page, 'hit:').filter({ hasText: 'if it fails: 1d8 fire damage' })).toHaveCount(3);
  await lineEl(page, 'save:').first().locator('.chaintext').click(); await expect(sheet.locator('.chainwhy').first()).toContainText('saving throw');
  await sheet.getByRole('button', { name: 'Apply all' }).click();
  await expect.poll(async () => Object.keys((await view(page)).tpl[0].saves).sort()).toEqual(cids.slice(1).map(c => 'c:' + c).sort());
  await expect(sheet.getByRole('status')).toHaveText(/Waiting for /); await page.waitForTimeout(2500);
  expect((await view(page)).tpl[0].saves['c:' + cids[0]]).toBeUndefined(); expect((await view(page)).award, 'the XP waits for the burst').toBeTruthy();
  await shot(page, 'md35-list-waiting-390x844'); expect(await sideways(page)).toBeLessThanOrEqual(1);
  for (const b of await sheet.locator('button:visible').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43);
  const mine = lineEl(page, `save:`).filter({ hasText: 'asked, waiting' });
  await mine.getByRole('button', { name: 'Enter' }).click(); await mine.getByRole('spinbutton').fill('17'); await mine.getByRole('button', { name: 'OK' }).click();
  await until(page, () => !window.__pdTable.view().game.tpl.length && !window.__pdTable.view().game.award);   // it went on by itself, XP and all
  expect([await count(page, 'g/tpl'), await count(page, 'g/tplsave'), await count(page, 'g/tplhit'), await count(page, 'g/award')]).toEqual([1, 3, 3, 1]);
});

test('Manual after a reload: the list is the same and nothing lands twice', async ({ app, page }) => {
  test.setTimeout(180000); const cids = await mephit(app, page, 'manual'); await kill(page);
  await card(page).getByRole('button', { name: 'Apply', exact: true }).click({ timeout: 15000 }); await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  await card(page).getByRole('button', { name: 'Apply', exact: true }).click(); await until(page, () => Object.keys(window.__pdTable.view().game.tpl[0].saves).length === 1);
  const before = await page.evaluate(async () => (await import('/src/table/chainrun.js')).linesOf(window.__pdTable).map(l => [l.id, l.state]));
  await page.reload(); await until(page, () => window.__ready && window.__pdTable && window.__pdTable.view().ready && window.__pdTable.view().game.tpl.length === 1);
  await expect.poll(() => page.evaluate(async () => (await import('/src/table/chainrun.js')).linesOf(window.__pdTable).map(l => [l.id, l.state]))).toEqual(before);
  await page.waitForTimeout(2500); expect((await view(page)).tpl).toHaveLength(1);
});

test('Full auto does it all by itself, and the list is only there to read', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await mephit(app, page, 'auto', { width: 320, height: 700 }); await kill(page);
  await page.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: 'Roll save' }).waitFor({ timeout: 15000 });
  await expect(card(page)).toHaveCount(0); await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="story"]').click(); await page.locator('#tabledrawer [data-tochain]').click();
  const sheet = page.locator('#tabledrawer [data-sheet="chain"]'); await expect(lineEl(page, 'save:')).toHaveCount(3);
  await expect(sheet.getByRole('button', { name: /^Apply|^Enter/ })).toHaveCount(0); expect(await sideways(page)).toBeLessThanOrEqual(1); await shot(page, 'md35-read-only-320x700');
  await closeSheet(page); await page.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: 'Roll save' }).click();
  await until(page, () => !window.__pdTable.view().game.tpl.length && !(window.__pdTable.view().game.enc.burst || []).length); expect(await count(page, 'g/tplhit')).toBe(3);
});

test('with another person at the table the DM has two choices, and the player is not sent the list', async ({ app, page, context }) => {
  test.setTimeout(150000); const b = await twoPlayers(app, page, context); await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await openSheet(page, 'settings'); const pick = page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]');
  await expect(pick.locator('option')).toHaveText(['Manual', 'The game']); await expect(pick).toHaveValue('auto'); await pick.selectOption('manual'); await closeSheet(page);
  await page.evaluate(LAND, [['Steam Mephit 1', 5, 5, 21]]); await until(page, () => !!window.__pdTable.view().game.pos['m:Steam Mephit 1']);
  const cid = await b.evaluate(() => window.__pdTable.view().game.cards[window.__pdTable.view().me].card.cid);
  await page.evaluate(c => window.__pdTable.submit('g/place', { key: 'c:' + c, x: 5, y: 6 }), cid); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await page.evaluate(c => window.__pdTable.submit('g/init', { rolls: [{ key: 'c:' + c, total: 20 }, { key: 'm:Steam Mephit 1', total: 5 }] }), cid);
  await kill(page);
  await expect(card(page)).toContainText('Death Burst', { timeout: 15000 }); await card(page).getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(card(page)).toContainText('Asked, waiting');
  await expect(b.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: 'Roll save' })).toBeVisible();
  await expect(b.locator('#tabledrawer [data-chain], #tabledrawer [data-line]')).toHaveCount(0); await openSheet(b, 'menu'); await b.locator('#tabledrawer [data-go="story"]').click(); await expect(b.locator('#tabledrawer [data-tochain]')).toHaveCount(0); await closeSheet(b);
  await b.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: 'Roll save' }).click();
  // a save here takes nothing (the line closes by itself); a failure is the DM's to apply
  await expect.poll(async () => { if (/fire damage/.test(await card(page).textContent().catch(() => ''))) await card(page).getByRole('button', { name: 'Apply', exact: true }).click(); return (await view(page)).tpl.length; }, { timeout: 15000 }).toBe(0);
});

test('Manual: a result of an attack is held with no countdown, and is a line', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await mephit(app, page, 'manual'); await until(page, () => (window.__pdTable.view().game.allow || {}).res === 'all');
  await page.evaluate(c => window.__pdTable.submit('g/res', { kind: 'attack', key: 'c:' + c, target: 'm:Steam Mephit 1', total: 18, hit: true, n: 4, detail: '4 slashing' }), cids[0]);
  await until(page, () => ((window.__pdTable.view().game.res || [])[0] || {}).st === 'hold'); await page.waitForTimeout(5000); expect((await view(page)).res).toHaveLength(1);
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="story"]').click(); await page.locator('#tabledrawer [data-tochain]').click(); await lineEl(page, 'res:').getByRole('button', { name: 'Apply', exact: true }).click();
  await until(page, () => !window.__pdTable.view().game.res.length); expect(await page.evaluate(() => window.__pd.bag.init.rows[0].hp.cur)).toBe(17);
  await closeSheet(page); await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption('big');
  await expect.poll(async () => (await view(page)).allow.res).not.toBe('all');   // what it was before Manual
});
