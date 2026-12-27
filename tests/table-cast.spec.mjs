// PD-465: one tap on Cast for a spell with an area: the slot, the damage once, the monsters' saves, full, half or none applied, the log. A person rolls their own save.
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, extraPlayer, until, createMap, randomIntoParty, placeAt, on, openSheet, closeSheet, justMe } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { tickCast } from '../src/table/castrun.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(20, 8)), label: 'T' });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 20, max: 20 }, speed: 30, ac: 10 } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 2 });
  g = red(g, 'g/place', { key: 'm:Orc 1', x: 3, y: 2 }); g = red(g, 'g/place', { key: 'm:Orc 2', x: 4, y: 2 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: ['c:a', 'm:Orc 1', 'm:Orc 2'].map((key, i) => ({ key, total: 20 - i })) });
}
const cone = { by: 'c:a', shape: 'cube', x: 2, y: 2, dir: 0, size: 15, spell: 'Burning Hands', save: 'dex', dc: 13, dmg: '3d6', type: 'fire', half: true, auto: true, n: 11 };

test('@quick an area that resolves itself keeps the roll that came with it, and each creature is marked once', () => {
  let g = red(fight(), 'g/tpl', cone, 'p1'); const x = g.tpl[0]; expect(x).toMatchObject({ auto: true, n: 11, hits: ['m:Orc 1', 'm:Orc 2'] });
  expect(g.events.filter(e => e.k === 'roll').at(-1)).toMatchObject({ a: 'c:a', n: 11 });
  expect(red(g, 'g/tplhit', { id: x.id, key: 'm:Orc 1' })).toBe(g);   // its save is not in yet
  g = red(g, 'g/tplsave', { id: x.id, key: 'm:Orc 1', ok: false }); expect(red(g, 'g/tplhit', { id: x.id, key: 'm:Orc 1' }, 'p1')).toBe(g);   // only the DM's device
  g = red(g, 'g/tplhit', { id: x.id, key: 'm:Orc 1' }); expect(g.tpl[0].done).toEqual(['m:Orc 1']); expect(red(g, 'g/tplhit', { id: x.id, key: 'm:Orc 1' })).toBe(g);
  g = red(g, 'g/tplsave', { id: x.id, key: 'm:Orc 2', ok: true }); g = red(g, 'g/tplhit', { id: x.id, key: 'm:Orc 2' }); expect(g.tpl).toEqual([]);
});

test('@quick the DM\'s device rolls the monsters\' saves and applies full or half once, also when it looks again', async () => {
  let g = red(fight(), 'g/tpl', cone, 'p1'), rolled = 0;
  const table = { view: () => ({ game: g, me: 'dm', host: 'dm', members: [] }), emit() {}, whisper: () => true, meta: { roomId: 'r' }, submit(k, d) { const was = g; g = red(g, k, d, 'dm'); return g !== was; } };
  const rows = [{ name: 'Orc 1', hp: { cur: 40, max: 40 } }, { name: 'Orc 2', hp: { cur: 40, max: 40 } }];
  const pd = { bag: { characters: [], init: { rows } }, save() {}, rollSave: t => { rolled++; return { ok: true, pass: t === 'Orc 2' }; } };
  const was = globalThis.window; globalThis.window = { __pd: pd };
  try {
    for (let i = 0; i < 4; i++) { tickCast(table, g, 'dm', true, pd); await new Promise(r => setTimeout(r, 10)); }
  } finally { globalThis.window = was; }
  expect(rows.map(r => r.hp.cur)).toEqual([29, 35]); expect(rolled).toBe(2); expect(g.tpl).toEqual([]);
  expect(g.events.filter(e => e.k === 'burn').map(e => [e.t, e.n, e.w])).toEqual([['m:Orc 1', 11, 'failed']]); expect(g.events.filter(e => e.k === 'save').map(e => [e.t, e.n, e.w])).toEqual([['m:Orc 2', 5, 'half']]);
});

const wizard = id => { const o = window.__pd.charOps; o.edit(id, { class: 'Wizard', level: 3, items: [], traits: [], slots: undefined, stats: { ...o.find(id).stats, int: { base: 16 } }, spells: [{ id: 'z1', name: 'Burning Hands', mode: 'known' }] }); window.__pd.save(); };
const shot = (p, name) => p.screenshot({ path: `test-results/shots/${name}.png` });
const slots = (p, c) => p.evaluate(c => (window.__pd.charOps.find(c).slots || {}).used || {}, c);
const orcs = p => p.evaluate(() => window.__pd.bag.init.rows.map(r => r.hp.cur));
/** End turns from the DM's page until `key` is up with everything unused. */
const myTurn = (dm, key) => expect(async () => { const [k, u] = await dm.evaluate(k => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a !== k) t.submit('g/endturn', {}); return [a, (e && e.acts[a]) || {}]; }, key); expect(k).toBe(key); expect(u).toEqual({}); }).toPass({ timeout: 30000 });
/** More…, the spell, aim east of the square 2,2, Cast. */
async function cast(page) {
  const d = page.locator('#tabledrawer'); await d.locator('[data-now]').getByRole('button', { name: 'More…' }).click();
  await d.locator('[data-palette]').getByRole('button', { name: /^Burning Hands/ }).click(); await d.getByRole('button', { name: 'Aim it on the map' }).click();
  const form = d.locator('[data-spellform]'), cv = d.locator('canvas[data-map]');
  await cv.click(await on(cv, { x: 2 * 40, y: 2 * 40 + 20 })); await cv.click(await on(cv, { x: 9 * 40, y: 2 * 40 + 20 })); await expect(form).toContainText('Hits');
  const clear = await form.evaluate(f => { const says = [...f.querySelectorAll('p')].find(p => p.textContent.includes('Hits')), r = document.createRange(); r.selectNodeContents(says); return [...f.querySelectorAll('button')].find(b => b.textContent === 'Cast').getBoundingClientRect().top - r.getBoundingClientRect().bottom; });
  expect(clear).toBeGreaterThanOrEqual(-1);   // MD-126: whom it hits lay half behind the Cast button
  await form.getByRole('button', { name: 'Cast', exact: true }).click();
}

test('a player casts: the monsters are done at once, the other player rolls their own save, and the card goes by itself', async ({ app, page, context }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 });
  const b = await twoPlayers(app, page, context), c = await extraPlayer(page, context, 'Mia', 'Mira');
  for (const p of [b, c]) await p.setViewportSize({ width: 390, height: 700 });
  const own = async p => (await until(p, () => !!window.__pdTable.view().game.cards[window.__pdTable.view().me]), p.evaluate(() => { const v = window.__pdTable.view(); return v.game.cards[v.me].card.cid; })), cid = await own(b), mira = await own(c);
  await b.evaluate(wizard, cid);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 2);
  await createMap(page); await until(c, () => !!window.__pdTable.view().game.map);
  await page.evaluate(([a, m]) => { const t = window.__pdTable; window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'monster', hp: { cur: 60, max: 60 }, ac: 13 }] };
    t.submit('g/place', { key: 'c:' + a, x: 1, y: 2 }); t.submit('g/place', { key: 'c:' + m, x: 4, y: 2 }); t.submit('g/place', { key: 'm:Goblin', x: 3, y: 2 }); t.submit('g/enc', {}); }, [cid, mira]);
  await myTurn(page, 'c:' + cid);
  await until(b, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] === k; }, 'c:' + cid);
  const hpMira = await c.evaluate(m => window.__pd.charOps.find(m).hp.cur, mira);
  await cast(b);
  await expect.poll(() => orcs(page)).not.toEqual([60]); expect(await slots(b, cid)).toEqual({ 1: 1 });
  const card = p => p.locator('#tabledrawer [data-key^="tpl:"]');
  await expect(card(c)).toContainText('Mira'); await expect(card(c).getByRole('button', { name: 'Roll save' })).toBeVisible();
  await expect(card(page)).toContainText('Mira'); await expect(card(page).getByRole('button', { name: /^Apply/ })).toHaveCount(0); await expect(card(b)).toHaveCount(0);
  await shot(page, 'pd465-cast-dm-waits-390x700'); await shot(c, 'pd465-cast-player-save-390x700');
  await card(c).getByRole('button', { name: 'Roll save' }).click();
  await until(page, () => !window.__pdTable.view().game.tpl.length);
  await expect(card(page)).toHaveCount(0); await expect(card(c)).toHaveCount(0);
  const ev = await c.evaluate(() => window.__pdTable.view().game.events);
  expect(ev.filter(e => e.k === 'roll' && !(e.a || '').startsWith('c:')).map(e => [e.a, e.w, e.n, e.x])).toEqual([]);   // MD-125: the goblin's save, with its modifier, was in every log as "Roll: d20"
  expect(ev.filter(e => e.k === 'spell')).toHaveLength(1); expect(ev.filter(e => e.k === 'save' || e.k === 'burn').map(e => e.t).sort()).toEqual(['c:' + mira, 'm:Goblin'].sort());
  await expect.poll(() => c.evaluate(() => (window.__pdTable.view().game.fx || []).some(f => f.kind === 'damage') || document.querySelector('#tabledrawer').textContent.includes('damage'))).toBe(true);
  expect(hpMira).toBeGreaterThan(0);
  await shot(b, 'pd465-cast-log-390x700');
});

test('Just me: one tap casts and applies; Undo takes back the damage and the slot; nothing is left to tap', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(x => !x.away).card.cid);
  await page.evaluate(wizard, cid);
  await page.evaluate(c => { const t = window.__pdTable; window.__pd.bag.init = { round: 1, turn: 0, rows: ['Orc 1', 'Orc 2'].map(name => ({ name, total: 1, kind: 'monster', hp: { cur: 60, max: 60 }, ac: 13 })) };
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 }); t.submit('g/place', { key: 'm:Orc 1', x: 3, y: 2 }); t.submit('g/place', { key: 'm:Orc 2', x: 4, y: 2 }); t.submit('g/enc', {}); }, cid);
  await myTurn(page, 'c:' + cid);
  await cast(page);
  await until(page, () => !window.__pdTable.view().game.tpl.length && window.__pd.bag.init.rows.every(r => r.hp.cur < 60));
  await expect(page.locator('#tabledrawer [data-key^="tpl:"]')).toHaveCount(0); await expect(page.locator('#tabledrawer [data-question]')).toHaveCount(0);
  expect(await slots(page, cid)).toEqual({ 1: 1 }); await shot(page, 'pd465-cast-solo-390x700');
  await page.locator('#tabledrawer [data-log]').getByRole('button', { name: /Undo/ }).click();
  await expect.poll(() => orcs(page)).toEqual([60, 60]); await expect.poll(() => slots(page, cid)).toEqual({});
  expect(await page.evaluate(() => window.__pdTable.view().game.tpl.length)).toBe(0);
});
test('Full auto never asks for a save: with a full roll log it is rolled as always, and when the sheet gives nothing a plain d20 decides', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable, pd = window.__pd; loadMapRecord(t, { enc: encode({ w: 12, h: 6, cells: Array(72).fill('o') }), unrevealed: [], secret: [], name: 'Hall' });
    pd.bag.log = Array.from({ length: 200 }, (_, i) => ({ ts: i, set: 'old', notation: 'd6', total: 1, detail: 'd6: 1' })); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, was = t.submit; window.__saves = []; t.submit = (k, d) => { if (k === 'g/tplsave') window.__saves.push([typeof d.ok, d.n >= 1]); return was.call(t, k, d); }; });
  const bite = () => page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; if (!t.view().game.pos[k]) t.submit('g/place', { key: k, x: 3, y: 3 }); const p = t.view().game.pos[k];
    window.__cards = 0; window.__off = window.__off || t.on('state', () => setTimeout(() => { window.__cards += document.querySelectorAll('#tabledrawer [data-key^="tpl:"]').length; }, 50)); t.submit('g/tpl', { shape: 'sphere', x: p.x, y: p.y, size: 5, dir: 0, by: 'm:Giant Wolf Spider 4', spell: 'Bite', save: 'con', dc: 11, on: k, auto: true, dmg: '1d1', type: 'poison', half: true, n: 0 }); return t.view().game.tpl.length; });
  const done = async () => { await until(page, () => window.__pdTable.view().game.tpl.length === 0); await page.waitForTimeout(150); expect(await page.evaluate(() => window.__cards)).toBe(0); return page.evaluate(() => window.__saves.splice(0)); };
  expect(await bite()).toBe(1); expect(await done()).toEqual([['boolean', true]]); await page.evaluate(() => { window.__pd.rollSave = () => ({ ok: false }); }); expect(await bite()).toBe(1); expect(await done()).toEqual([['boolean', true]]);
});
