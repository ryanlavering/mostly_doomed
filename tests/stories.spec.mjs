// MD-33: a story told by letters and people on the way, with a villain at the end (docs/design/stories.md).
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { STORIES, makeStory, cleanStory, clueAt } from '../src/map/stories.js';
import { reduceStory, titleOf, storyNow } from '../src/table/story.js';
import { PLACES } from '../src/map/scenetables.js';
import { featPart } from '../src/map/features.js';
import { makeMap } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';

test('@quick every story is whole: its places exist, each clue fits the record, and the ends are there', () => {
  const ids = PLACES.map(p => p.id), m = { ...makeMap(20, 16), entries: [{ x: 0, y: 5, dir: 'west' }], secret: [] };
  for (const s of STORIES) { expect(s.lair.every(p => ids.includes(p)), s.id).toBe(true); expect(s.clues.length, s.id).toBeGreaterThanOrEqual(3); expect(s.end.length, s.id).toBeLessThanOrEqual(160); expect(s.thanks.length, s.id).toBeGreaterThan(20); expect(s.thanks.length, s.id).toBeLessThanOrEqual(160); for (const v of s.clues.flat()) expect(['note', 'who']).toContain(v[0]); }
  for (let i = 0; i < 200; i++) { const s = makeStory(mulberry32(i), { newName: () => 'Bartholomew-Maximilian' }); expect(cleanStory(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const c of s.clues) { const f = clueAt({ map: m, clue: c, rng: mulberry32(i) }), [kept] = featPart({ feats: [f] }, m).feats; expect(kept, c.name).toEqual(f); expect(Math.max(Math.abs(f.x), Math.abs(f.y - 5))).toBeGreaterThanOrEqual(4); } }
  expect(new Set(Array.from({ length: 60 }, (_, i) => makeStory(mulberry32(i), { had: STORIES.slice(1).map(s => s.id) }).tpl))).toEqual(new Set([STORIES[0].id]));   // none twice until all are told
  expect(cleanStory({ id: 'x' })).toBeNull(); expect(clueAt({ map: { ...m, entries: [] }, clue: makeStory().clues[0] })).toBeNull();
});
test('@quick the journal: clues in order, the villain, the end; only from the DM', () => {
  let g = { events: [] }; const red = (d, a = 'dm') => (g = reduceStory(g, { k: 'g/story', d, a }, { dm: 'dm' })), note = n => ({ id: 's1', title: 'The Quiet King', of: 2, n, note: { how: 'note', from: 'a bill', at: 'Crypt', text: `part ${n}` } });
  const same = d => { const was = g; red(...d); expect(g).toBe(was); };
  same([note(0), 'player']); same([note(1)]); red(note(0)); same([note(0)]); expect(storyNow(g).notes).toHaveLength(1); red(note(1)); same([note(2)]); same([{ id: 'other', foe: 'x' }]);
  red({ id: 's1', foe: 'the Quiet King', key: 'm:Ogre 1' }); expect(g.events.at(-1).w).toBe('So this is the Quiet King: Ogre 1'); red({ id: 's1', end: 'Quiet at last.' }); expect(storyNow(g)).toBeNull(); same([{ id: 's1', foe: 'again' }]);
  for (let i = 2; i < 10; i++) red({ ...note(0), id: 's' + i }); expect(g.story.list).toHaveLength(6); red({ clear: true }); expect(g.story).toBeNull();
});

const start = async (app, page, w = 390, h = 800) => {
  await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); });
};
const scene = async (page, place, n) => {
  await page.evaluate(async ([place, n]) => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; window.__was = JSON.stringify((t.view().game.map || {}).enc || 0); t.submit('g/enc', { end: true });
    S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, size: 5, layout: 4, place: 1 + T.tableOf('place').list.findIndex(p => p.id === place) }, (await import('/src/rand.js')).mulberry32(n)); }, [place, n]);
  await expect.poll(() => page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, m = M.loadLocal(t), g = t.view().game; return !!g.enc && !!m && (m.loot || []).some(l => l.id === 'reward') && Object.keys(g.pos).filter(k => k[0] === 'c').length; }), { timeout: 15000 }).toBe(2);
  return page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, m = M.loadLocal(t); return { plan: JSON.parse(localStorage.getItem('md.table.story.' + t.meta.roomId)), clue: (m.feats || []).find(f => f.id === 'f0') || null, sent: JSON.stringify([...t.ops.values()].map(o => o.d)) }; });
};
test('a whole story: the clue is hidden until read, the account keeps it, the villain is named when seen, its fall ends it', async ({ app, page }) => {
  test.setTimeout(100000); await start(app, page); const a = await scene(page, 'crypt', 5), first = a.plan.plan.clues[0];
  expect(a.clue).toMatchObject({ name: first.name, dc: 5, hides: { text: first.text } }); expect(a.sent).not.toContain(first.text); expect(a.sent).not.toContain(a.plan.plan.title); expect(a.sent).not.toContain('g/story');
  // somebody stands beside it and reads it, the ordinary way
  await page.evaluate(async clue => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, k = Object.keys(t.view().game.pos).find(x => x[0] === 'c'), { x, y } = t.view().game.pos[k], f = { ...clue, x, y }, { hides, dc, wants, ...pub } = f; t.submit('g/enc', { end: true }); M.hideInScene(t, { feats: [f] }); t.submit('g/feats', { list: [pub] }); t.submit('g/featlook', { id: 'f0', key: k, total: 15 }); }, a.clue);
  const journal = () => page.evaluate(() => (window.__pdTable.view().game.story || { list: [] }).list.at(-1) || null);
  await expect.poll(async () => ((await journal()) || { notes: [] }).notes.length, { timeout: 8000 }).toBe(1); expect(await journal()).toMatchObject({ title: 'A story', of: a.plan.plan.clues.length, notes: [{ from: first.name, at: 'Crypt', text: first.text }] });
  // what was found is in the story so far; what is to come is on a page of its own, folded, for the DM alone
  const menu = async to => { await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('menu')); await page.locator('#tabledrawer [data-go="story"]').click(); await page.locator(`[data-sheet="story"] ${to}`).click(); }, tale = page.locator('[data-sheet="log"]'), sh = page.locator('[data-sheet="tales"]');
  await menu('[data-go="log"]'); await expect(tale.locator('.slstory', { hasText: first.text.slice(0, 40) })).toHaveCount(1); await expect(tale.locator('[data-storyopenline]')).toHaveText(`Part 1 of ${a.plan.plan.clues.length} of a story. There is more to find.`);
  await menu('[data-totales]'); await expect(sh.getByText(a.plan.plan.clues[1].text.slice(0, 40))).toBeHidden(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tales-390.png` });
  await sh.getByText('What is still to come').click(); for (let i = 1; i < a.plan.plan.clues.length; i++) { await sh.getByRole('button', { name: 'Tell the party now' }).click(); await expect.poll(async () => (await journal()).notes.length).toBe(i + 1); }
  await expect(sh.getByRole('button', { name: 'Tell the party now' })).toHaveCount(0); await page.evaluate(async () => (await import('/src/table/sheets.js')).homeSheets());
  // now the villain, in a place that fits
  const b = await scene(page, a.plan.plan.lair.find(p => p !== 'cellar' && p !== 'upper-floor'), 7); expect(b.clue).toBeNull(); expect(b.plan.key).toMatch(/^m:/); expect(b.sent).not.toContain(b.plan.key.slice(2)); expect(b.sent).not.toContain(a.plan.plan.end);
  await page.evaluate(async key => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, g = t.view().game, at = Object.values(g.pos), i = g.map.cells.findIndex((c, i) => c === 'o' && !at.some(p => p.y * g.map.w + p.x === i)); M.hideInScene(t, { monsters: [{ key, x: i % g.map.w, y: Math.floor(i / g.map.w), sz: 1 }] }); }, b.plan.key);
  await expect.poll(async () => (await journal()).foe, { timeout: 8000 }).toBe(a.plan.plan.foe);
  await page.evaluate(key => { const t = window.__pdTable, g = t.view().game; if (g.enc.phase !== 'combat') t.submit('g/init', { rolls: Object.keys(g.pos).map((k, i) => ({ key: k, total: 20 - i })) }); t.submit('g/down', { key }); }, b.plan.key);
  await expect.poll(async () => (await journal()).end, { timeout: 8000 }).toBe(a.plan.plan.end); expect((await journal()).title).toBe(a.plan.plan.title); await menu('[data-go="log"]'); await expect(tale.locator('[data-how="end"]')).toContainText(`${a.plan.plan.title}. ${a.plan.plan.end}`); await expect(tale.locator('[data-storyopenline]')).toHaveCount(0); await page.evaluate(async () => (await import('/src/table/sheets.js')).homeSheets());
  const c = await scene(page, 'forest', 9); expect(c.plan.plan.id).not.toBe(a.plan.plan.id); expect(c.plan.plan.tpl).not.toBe(a.plan.plan.tpl); expect(c.clue).not.toBeNull();   // the next one begins
});
test('@quick MD-180: the title of a story is not told before its end, and not at all of one that was dropped', () => {
  let g = { events: [] }; const red = d => { g = reduceStory(g, { k: 'g/story', d, a: 'dm' }, { dm: 'dm' }); }, note = { how: 'note', from: 'a bill', at: 'Crypt', text: 'Eleven bells.' }, said = () => g.events.map(e => e.w).join(' | '), last = () => g.story.list.at(-1);
  red({ id: 's1', title: 'Somebody Sold the Moon', of: 2, n: 0, note }); red({ id: 's1', foe: 'the Moonmonger', key: 'm:Ogre 1' });   // the title is there already in a game from before
  expect(said()).toContain('Part 1 of 2 of a story is found'); expect(said()).not.toContain('Sold'); expect(titleOf(last())).toBe('A story');
  red({ id: 's1', title: 'Somebody Sold the Moon', end: 'It is back.' }); expect(said()).toContain('Somebody Sold the Moon, the end. It is back.'); expect(titleOf(last())).toBe('Somebody Sold the Moon');
  red({ id: 's2', title: 'The Ninth Guest', of: 2, n: 0, note }); red({ id: 's2', end: 'Nobody knows.', drop: true }); expect(titleOf(last())).toBe('A story'); expect(said()).not.toContain('Ninth');
});
test('a clue nobody found is laid out again, the house rule turns stories off, and a new game empties the story', async ({ app, page }) => {
  test.setTimeout(80000); await start(app, page); const a = await scene(page, 'crypt', 5), b = await scene(page, 'forest', 6); expect(b.plan.plan.id).toBe(a.plan.plan.id); expect(b.clue.hides.text).toBe(a.clue.hides.text);
  await page.evaluate(async () => { const S = await import('/src/table/story.js'), t = window.__pdTable; S.tellClue(t, t.view().game); t.submit('g/allowset', { story: 'off' }); }); const c = await scene(page, 'crypt', 8); expect(c.clue).toBeNull();
  expect(await page.evaluate(() => window.__pdTable.view().game.story.list.length)).toBe(1); await page.evaluate(async () => (await import('/src/game/roster.js')).resetTable(window.__pdTable));
  expect(await page.evaluate(() => [window.__pdTable.view().game.story, localStorage.getItem('md.table.story.' + window.__pdTable.meta.roomId)])).toEqual([null, null]);
});
test('stories to come at 320 px: nothing sideways, targets of 44 px; another story asks once more', async ({ app, page }) => {
  test.setTimeout(60000); await start(app, page, 320, 640); await scene(page, 'crypt', 5); await page.evaluate(async () => { const S = await import('/src/table/story.js'), t = window.__pdTable; S.tellClue(t, t.view().game); S.tellClue(t, t.view().game); (await import('/src/table/sheets.js')).openSheet('tales'); });
  const sh = page.locator('[data-sheet="tales"]'), dm = sh.locator('[data-storydm] summary'); await dm.click(); await expect(sh.getByRole('button', { name: 'Another story' })).toBeVisible();
  for (const l of [dm, sh.getByRole('button', { name: 'Tell the party now' }), sh.getByRole('button', { name: 'Another story' })]) await expect.poll(async () => ((await l.boundingBox()) || { height: 0 }).height).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tales-320.png` });
  await sh.getByRole('button', { name: 'Another story' }).click(); await sh.getByRole('button', { name: 'Really drop this one' }).click(); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.story.list.at(-1).end)).toBe('Nobody ever learned how it ended.');
});
test('a clue on an enemy is found with its body; somebody from a story that ended well says thanks at the next stop, once', async ({ app, page }) => {
  test.setTimeout(80000); await start(app, page); await scene(page, 'crypt', 5);
  const r = await page.evaluate(async () => { const S = await import('/src/table/story.js'), { STORIES } = await import('/src/map/stories.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, g = () => t.view().game, note = { how: 'note', name: 'a bill', look: 'Paper.', text: 'Eleven bells.' };
    S.importStory(t, { plan: { ...S.storyPlan(t, g()).plan, title: STORIES[0].title, clues: [{ ...note, text: 'Take every bell.' }, note, { how: 'who', name: 'Marta, a carter', look: 'Mud.', text: 'I carted them.' }] } }); S.tellClue(t, g()); const map = M.loadLocal(t), rng = () => .1;
    S.storyScene(t, g(), { map, place: 'crypt', rng }); const laid = S.storyScene(t, g(), { map, place: 'crypt', rng }), stop = S.storyScene(t, g(), { map, place: 'tavern', rng, fight: false }); const pc = Object.keys(g().pos).find(k => k[0] === 'c'), p = g().pos[pc]; S.clueCarried(t, 'm:Ogre 7'); t.submit('g/enc', { end: true }); t.submit('g/bodies', { list: [{ id: 'b1', key: 'm:Ogre 7', x: p.x, y: p.y, sz: 1, n: 0 }] });
    S.tickStory(t, g()); const before = S.storyNow(g()).notes.length, ok = t.submit('g/search', { id: 'b1', key: pc }); return { laid: [laid.carried, laid.feat], stop: [stop.carried, stop.feat && stop.feat.name], before, ok: !!ok }; });
  expect(r).toEqual({ laid: [true, null], stop: [false, 'a bill'], before: 1, ok: true });
  await expect.poll(() => page.evaluate(() => (((window.__pdTable.view().game.story || {}).list || [])[0] || { notes: [] }).notes.slice(1).map(n => [n.how, n.from, n.text])), { timeout: 8000 }).toEqual([['body', 'on Ogre 7, a bill', 'Eleven bells.']]);
  const thanks = await page.evaluate(async () => { const S = await import('/src/table/story.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, g = () => t.view().game, map = M.loadLocal(t), id = S.storyNow(g()).id, ask = () => S.thanksAt(t, g(), { map });
    t.submit('g/story', { id, title: 'x', of: 3, n: 2, note: { how: 'who', from: 'Marta, a carter', at: 'Crypt', text: 'I carted them.' } }); const early = ask(); t.submit('g/story', { id, title: (await import('/src/map/stories.js')).STORIES[0].title, end: 'Done.' }); return [early, ask(), ask()]; });
  expect(thanks[0]).toBeNull(); expect(thanks[1]).toMatchObject({ id: 'f9', who: true, name: 'Marta, a carter', dc: 5 }); expect(thanks[1].hides.loot).toBeTruthy(); expect(thanks[1].hides.text).toMatch(/bell/); expect(thanks[2]).toBeNull();
});
test('moving on by itself, the party comes to a place where the villain can be; the plan goes to the next DM', async ({ app, page }) => {
  test.setTimeout(80000); await start(app, page); await scene(page, 'crypt', 5);
  const r = await page.evaluate(async () => { const S = await import('/src/table/story.js'), P = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable, g = () => t.view().game, empty = S.lairNow(t, g()); while (S.tellClue(t, g()));
    const lair = S.lairNow(t, g()), room = t.meta.roomId, k = 'md.table.scene.' + room; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), fought: 9 })); t.submit('g/enc', { end: true }); P.beginNext(t, g()); const place = T.tableOf('place').list[P.sceneRolls(t).place - 1].id;
    const all = S.exportStory(t), was = localStorage.getItem('md.table.story.' + room); S.clearStory(t); S.importStory(t, JSON.parse(JSON.stringify(all))); const now = JSON.parse(localStorage.getItem('md.table.story.' + room)); S.importStory(t, { plan: { id: '<x>' } }); return { empty, lair, place, same: JSON.stringify(now.plan) === JSON.stringify(JSON.parse(was).plan), kept: !!localStorage.getItem('md.table.story.' + room) }; });
  expect(r.empty).toEqual([]); expect(r.lair).toContain(r.place); expect(r.same).toBe(true); expect(r.kept).toBe(true);
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('md.table.story.' + window.__pdTable.meta.roomId)) || {}).key || ''), { timeout: 15000 }).toMatch(/^m:/);
});

test('@quick MD-71: a villain the party ran from is not in the very next scene, and then comes back', async () => {
  const had = globalThis.localStorage, box = new Map(); globalThis.localStorage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  try {
    const { newStory, storyScene, storyPlan, lairNow } = await import('../src/table/story.js');
    const t = { meta: { roomId: 'r71' }, submit: () => true }, g0 = { cards: {}, rules: '5e' }, plan = newStory(t, g0, null, () => .3);
    const g = { ...g0, story: { list: [{ id: plan.id, title: plan.title, of: plan.clues.length, notes: plan.clues.map(c => ({ how: c.how, from: '', at: '', text: c.text })), foe: plan.foe }] } };
    expect(storyPlan(t, g).due).toBe(true);
    const at = place => storyScene(t, g, { map: null, place }).villain, lair = plan.lair[0], none = 'nowhere';
    expect(lairNow(t, g)).toEqual(plan.lair);
    expect(at(lair)).toBe(true); expect(lairNow(t, g)).toEqual([]);   // the way on is not led back to it at once either
    expect(at(lair)).toBe(false); expect(at(lair)).toBe(true);
    expect([at(none), at(none), at(none), at(none), at(none)]).toEqual([false, false, false, true, false]);   // one of rest, two without a fitting place, then it comes to them
  } finally { if (had === undefined) delete globalThis.localStorage; else globalThis.localStorage = had; }
});
