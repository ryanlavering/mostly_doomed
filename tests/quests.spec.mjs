// MD-244: quests: somebody asks, the goal is put on the world map, the party makes for it, and it is paid, dropped or too late (docs/design/quests.md).
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { QUESTS, KINDS, makeQuest, goesBack } from '../src/map/quests.js';
import { PLACES } from '../src/map/scenetables.js';
import { reduceQuests, openQuests, handOf, questNerve, aimOf } from '../src/table/questlist.js';

test('@quick MD-244: every quest is whole: known places, words that fit, something at the goal where it needs it', () => {
  for (const q of QUESTS) {
    expect(KINDS, q.id).toContain(q.kind); for (const p of q.place) expect(PLACES.some(x => x.id === p), `${q.id}: ${p}`).toBe(true);
    for (const [v, n] of [[q.ask, 200], [q.title, 60], [q.heard, 40], [q.todo, 80], [q.late, 200], [q.who, 24]]) { expect(v, q.id).toBeTruthy(); expect(v.length, `${q.id}: ${v}`).toBeLessThanOrEqual(n); }
    expect(!!q.there, q.id).toBe(['fetch', 'find', 'deliver'].includes(q.kind)); if (q.there) { expect(q.there).toHaveLength(q.kind === 'fetch' ? 3 : 2); expect(q.there.at(-1).length).toBeLessThanOrEqual(200); expect(q.there[0].length).toBeLessThanOrEqual(40); } if (goesBack(q.kind) || q.kind === 'escort') expect(q.thanks, q.id).toBeTruthy(); if (q.note) expect(goesBack(q.kind), q.id).toBe(true);
  }
  expect(new Set(QUESTS.map(q => q.id)).size).toBe(QUESTS.length); const had = []; for (let i = 0; i < QUESTS.length; i++) had.push(makeQuest(Math.random, { had }).tpl); expect(new Set(had).size).toBe(QUESTS.length); for (let i = 0; i < 20; i++) { const { tpl } = makeQuest(Math.random, { written: true }); expect(QUESTS.find(q => q.id === tpl).note).toBeTruthy(); }
});
test('@quick MD-244: the list: three at most, only the DM writes it; which is in hand; what it does to a vote; paid once', () => {
  const at = (id, x) => [id, { id, place: 'forest', at: [x, 0, 0], enc: '', ways: [] }]; let g = { events: [], fx: [], pos: { 'c:a': { x: 1, y: 1 } }, cards: { a: { card: { cid: 'a', name: 'Ann' } } }, world: { w: 'w', here: 'p1', places: Object.fromEntries([at('p1', 0), at('p2', 3), at('p3', 1), at('p4', 2)]) } }, s = 0;
  const red = (d, a = 'dm') => { const was = g; g = reduceQuests(g, { k: 'g/quest', a, s: ++s, d }, { dm: 'dm' }) ?? g; return g !== was; }, add = (id, goal) => ({ add: { id, kind: 'fetch', title: 'T' + id, giver: 'Bo, a cook', todo: 'Fetch it', where: 'there', goal, home: 'p1', pay: '40 gp' } });
  expect(red(add('q2', 'p2'), 'a')).toBe(false); expect(red(add('q2', 'p2'))).toBe(true); expect(red(add('q2', 'p2'))).toBe(false); expect(red(add('q9', 'nowhere'))).toBe(false); expect(red(add('q3', 'p3'))).toBe(true); expect(red(add('q4', 'p4'))).toBe(true); expect(red(add('q5', 'p4'))).toBe(false);
  expect(handOf(g).id).toBe('q3'); expect(red({ hand: 'q2' })).toBe(true); expect(handOf(g).id).toBe('q2'); expect(red({ hand: 'q7' })).toBe(false); expect(red({ hand: '' })).toBe(true); expect(red({ id: 'q4', st: 'back' })).toBe(true); expect(handOf(g).id).toBe('q4'); expect(aimOf(handOf(g))).toBe('p1');
  expect(questNerve(g)).toBe(-1); expect(questNerve({ ...g, world: { ...g.world, here: 'p2' } })).toBe(2); expect(questNerve({ ...g, quests: undefined })).toBe(0);
  expect(red({ id: 'q4', st: 'done', key: 'c:a' })).toBe(true); expect(g.fx).toMatchObject([{ key: 'c:a', kind: 'item', label: '40 gp' }]); expect(red({ id: 'q4', st: 'done', key: 'c:a' })).toBe(false); expect(red({ id: 'q3', st: 'drop' })).toBe(true); expect(openQuests(g).map(q => q.id)).toEqual(['q2']); expect(red({ clear: true })).toBe(true); expect('quests' in g).toBe(false);
});

const start = async (app, page, w = 390) => {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => {
    const t = window.__pdTable, S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), E = await import('/src/table/encpane.js'), J = await import('/src/table/journey.js'), M = await import('/src/map/mappane.js'), no = (id, x) => T.tableOf(id).list.findIndex(e => e.id === x) + 1, wait = async f => { const end = Date.now() + 15000; while (Date.now() < end && !f()) await new Promise(r => setTimeout(r, 30)); return f(); };
    localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); t.submit('g/allowset', { story: 'off', refill: 'never' });
    const key = () => 'md.table.quests.' + t.meta.roomId, g = () => t.view().game, there = was => wait(() => g().map && g().map !== was && !E.arriving() && g().enc && g().world && g().world.here === J.loadWorld(t).here);
    window.__q = { kept: () => JSON.parse(localStorage.getItem(key())), g, wait,
      first: async () => { S.beginScene(t, g(), { ...T.rollAll(), size: 1, place: no('place', 'tavern'), trouble: no('trouble', 'welcome') }); return there(null); },
      ask: async (tpl, place, text) => { const r = JSON.parse(localStorage.getItem(key())) || {}, f = { tpl, place, name: 'Bo, a cook', text, pay: '40 gp' }; localStorage.setItem(key(), JSON.stringify({ had: [], told: {}, n: 0, ...r, laid: f })); t.submit('g/feats', { set: true, list: [{ id: 'f7', x: g().pos[Object.keys(g().pos)[0]].x, y: g().pos[Object.keys(g().pos)[0]].y, name: f.name, who: true, text: 'x', told: text }] }); return wait(() => (g().quests || { list: [] }).list.some(q => q.st === 'open')); },
      road: async () => { const was = g().map; S.beginNext(t, g(), null, null); return there(was); },   // the long road: nobody walks
      home: async () => { const was = g().map, n = J.loadWorld(t); S.beginNext(t, g(), null, null, true, { met: false, dir: 'n', by: { from: n.here, dir: 'n', node: n.nodes.p1 } }); return there(was); },
      peace: () => { M.leaveHidden(t); for (const k of Object.keys(g().pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); t.submit('g/enc', { stop: true }); t.submit('g/enc', {}); },
      look: name => { const f = M.loadLocal(t).feats.find(x => x.name === name); if (f) t.submit('g/feats', { set: true, list: [{ id: f.id, x: f.x, y: f.y, name: f.name, text: 'x', told: f.hides.text }] }); return !!f; } };
  });
};
const q = (page, f, a) => page.evaluate(f, a), state = page => q(page, () => ((__q.g().quests || {}).list || []).map(x => x.st).join()), log = page => q(page, () => (__q.g().events || []).map(e => e.w).join('|'));
test('MD-244: fetch: asked, on the world map, there by the long road; the thing lies there; brought back it is paid; the sheet says all of it', async ({ app, page }) => {
  test.setTimeout(90000); await start(app, page, 320); expect(await q(page, () => __q.first())).toBe(true); const ask = QUESTS.find(x => x.id === 'spoon').ask; expect(await q(page, a => __q.ask('spoon', 'cave', a), ask)).toBe(true);
  const o = await q(page, () => { const g = __q.g(), x = g.quests.list[0]; return { ...x, heard: g.world.places[x.goal].heard, ops: JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)) }; }); expect(o).toMatchObject({ kind: 'fetch', home: 'p1', heard: true, pay: '40 gp', where: 'the troll\'s old kitchen', giver: 'Bo, a cook in the tavern' }); expect(o.ops).not.toContain('Gran. Hands off');
  await q(page, async () => (await import('/src/table/sheets.js')).openSheet('story')); await page.locator('[data-toquests]').click(); const sh = page.locator('[data-sheet="quests"]'); await expect(sh).toContainText('Fetch the ladle and bring it back: the troll\'s old kitchen.'); await expect(sh).toContainText('Pays 40 gp.'); expect((await sh.locator('[data-questdrop]').boundingBox()).height).toBeGreaterThanOrEqual(44); expect(await q(page, () => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/quests-320.png` });
  expect(await q(page, () => __q.road())).toBe(true); expect(await q(page, () => __q.g().world.here)).toBe(o.goal); expect(await q(page, () => __q.g().world.places[__q.g().world.here].place)).toBe('cave'); await q(page, () => __q.peace()); expect(await state(page)).toBe('open');
  expect(await q(page, () => __q.look('a very large ladle'))).toBe(true); await expect.poll(() => state(page)).toBe('back'); await expect(sh).toContainText('Now back to Bo, a cook in the tavern');
  expect(await q(page, () => __q.home())).toBe(true); await expect.poll(() => state(page)).toBe('done'); expect(await log(page)).toContain('Now the soup will taste'); expect(await log(page)).toContain('is paid 40 gp for the party'); await expect(sh.locator('[data-questwas="done"]')).toHaveCount(1);
});
test('MD-244: clear: enemies wait there, and it is done when none is left; escort: there and calm is enough; too late after twelve new places', async ({ app, page }) => {
  test.setTimeout(90000); await start(app, page); await q(page, () => __q.first()); expect(await q(page, () => __q.ask('rats', 'cellar', 'x'))).toBe(true); expect(await q(page, () => __q.road())).toBe(true);
  expect(await q(page, async () => (await import('/src/map/mappane.js')).hiddenLeft(window.__pdTable) + Object.keys(__q.g().pos).filter(k => k[0] === 'm').length)).toBeGreaterThan(0); await page.waitForTimeout(700); expect(await state(page)).toBe('open'); await q(page, () => __q.peace()); await expect.poll(() => state(page)).toBe('back');
  await q(page, () => window.__pdTable.submit('g/quest', { id: __q.g().quests.list[0].id, st: 'drop' })); expect(await q(page, () => __q.ask('goat', 'street-market', 'y'))).toBe(true); expect(await q(page, () => __q.road())).toBe(true); await expect.poll(() => state(page)).toBe('drop,done'); expect(await log(page)).toContain('First prize!');
  expect(await q(page, () => __q.ask('cake', 'tavern', 'z'))).toBe(true); await q(page, () => { const k = Object.keys(localStorage).find(x => x.startsWith('md.table.world.')), w = JSON.parse(localStorage.getItem(k)); w.n += 13; localStorage.setItem(k, JSON.stringify(w)); }); await expect.poll(() => state(page)).toBe('drop,done,late'); expect(await log(page)).toContain('The cake has gone off');
});
test('MD-244: in Full auto: somebody in a tavern asks, the party sets out for it by itself', async ({ app, page }) => {
  test.setTimeout(120000); await start(app, page); await q(page, () => { localStorage.setItem('md.table.quests.' + window.__pdTable.meta.roomId, JSON.stringify({ had: [], told: {}, n: 9 })); }); await q(page, () => __q.first());
  expect((await q(page, () => __q.kept())).laid).toBeTruthy(); await q(page, () => { const t = window.__pdTable; window.__told = []; t.on('state', () => { for (const e of t.view().game.events || []) if (e.w && !window.__told.includes(e.w)) window.__told.push(e.w); }); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.submit('g/mode', { pace: 'ludicrous' }); });
  await expect.poll(() => q(page, () => window.__told.join('|')), { timeout: 60000 }).toMatch(/A new quest: /); await expect.poll(() => q(page, () => window.__told.join('|')), { timeout: 50000 }).toMatch(/The party moves on.*making for /);
});
