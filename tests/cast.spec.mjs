// MD-252: people who come back: a campaign's cast, and the small ones the party has freed, left behind or had a quest from (docs/design/quests.md). The people here are made up for the tests.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { cleanCast, nextLine, smallLine, withCast, SMALL, TROUBLE, fullName } from '../src/map/cast.js';
import { cleanPlot, clueOf } from '../src/map/plot.js';
import { cleanStoryMap } from '../src/map/storymap.js';
import { inThe } from '../src/map/people.js';
import { reduceFolk } from '../src/table/folklist.js';
import { readCampaign } from '../src/map/campaigns.js';
import fs from 'node:fs';

const BO = { id: 'bo', name: 'Bo', trade: 'a baker', look: 'Flour to the elbows.', lines: [{ t: 'Good morning! Mind the step.' }, { t: 'I had nine pies.' }, { t: 'Eight pies. EIGHT.', knows: ['eight'] }, { t: 'You left me in there!', feels: 'harmed' }], heir: { name: 'Mo', trade: 'a baker', look: 'Flour to the knees.', says: 'Bo was my brother. The pies are mine now.' } };
const FACTS = [{ id: 'eight', says: 'There are eight pies.', by: [['note', 'a pie list', 'Sticky.', 'Eight.'], ['cast', 'bo', 'One pie is gone!']] }];
const MAP = { id: 'pie', label: 'The pie stall', place: 'street-market', rows: ['########', '#......#', '.......#', '#......#', '#......#', '########'], entries: [{ x: 0, y: 2, name: 'The road' }], folk: [{ id: 'baker', x: 4, y: 2, name: 'a baker', look: 'x', says: 'Hm.', cast: 'bo' }], beats: [{ id: 'hi', when: { enter: true }, do: [{ feel: 'harmed', who: 'bo' }] }] };
test('@quick MD-252: a cast is checked, a bad one says why; what somebody says next', () => {
  const { cast } = cleanCast([BO], ['eight']); expect(cast).toHaveLength(1); expect(cleanCast(JSON.parse(JSON.stringify(cast)), ['eight']).cast).toEqual(cast); expect(fullName(cast[0])).toBe('Bo, a baker');
  for (const [o, why] of [[{ id: 'B O' }, 'without an id'], [{ trade: '' }, 'without a name or a trade'], [{ lines: [{ t: '' }] }, 'without words'], [{ lines: [{ t: 'x', knows: ['moon'] }] }, 'a fact there is not'], [{ lines: [{ t: 'x', feels: 'bored' }] }, 'a feeling nobody knows'], [{ heir: undefined }, 'nobody takes the part'], [{ heir: { name: 'Mo' } }, 'an heir without']]) expect(cleanCast([{ ...BO, ...o }], ['eight']).why, why).toContain(why);
  expect(cleanCast([BO, BO], ['eight']).why).toContain('two people'); expect(cleanCast([{ ...BO, heir: undefined, safe: true }], ['eight']).cast[0].safe).toBe(true);
  const say = o => (nextLine(cast[0], o) || {}).i, eight = new Set(['eight']); expect(say({})).toBe(0); expect(say({ said: [0] })).toBe(1); expect(say({ said: [0, 1] })).toBeUndefined(); expect(say({ known: eight })).toBe(2); expect(say({ known: eight, said: [2] })).toBeUndefined(); expect(say({ known: eight, feels: 'harmed', said: [2] })).toBe(3);   // never back to what came before
  expect(cleanPlot({ facts: FACTS, cast: [BO] }).plot.cast).toHaveLength(1); expect(cleanPlot({ facts: FACTS }).why).toContain('nobody in the cast'); expect(clueOf(FACTS[0].by[1], undefined, () => ({ name: 'Mo, a baker', look: 'y' }))).toMatchObject({ how: 'who', cast: 'bo', name: 'Mo, a baker', text: 'One pie is gone!' });
});
test('@quick MD-252: the small ones thank twice and grumble once; a story map shows its people as they are now; the public list; what ships is whole', () => {
  for (const k of Object.keys(SMALL)) { const a = smallLine(k, 'coast', [], () => 0), b = smallLine(k, 'coast', [a.i], () => 0); expect(!!b).toBe(k === 'helped'); if (b) { expect(b.i).not.toBe(a.i); expect(smallLine(k, 'coast', [a.i, b.i])).toBeNull(); } for (let i = 0; i < SMALL[k].length; i++) { const t = smallLine(k, 'street market', [], () => i / SMALL[k].length).t; expect(t).not.toContain('{'); expect(t.length).toBeLessThanOrEqual(200); } } for (const t of TROUBLE) expect(t.length).toBeLessThanOrEqual(160);
  expect(['The coast', 'street market', 'cave', 'upper floor', ''].map(inThe)).toEqual(['on the coast', 'at the street market', 'in the cave', 'on the upper floor', 'in the dark']);
  const { map, why } = cleanStoryMap(MAP); expect(why).toBeUndefined(); expect(map.beats[0].do[0]).toEqual({ feel: 'harmed', who: 'bo' }); expect(withCast(map, () => ({ name: 'Mo, a baker', look: 'z' })).folk[0]).toMatchObject({ name: 'Mo, a baker', look: 'z', says: 'Hm.' }); expect(withCast(map, () => null).folk[0].name).toBe('a baker'); expect(cleanStoryMap({ ...MAP, beats: [{ id: 'hi', when: { enter: true }, do: [{ feel: 'sad', who: 'bo' }] }] }).why).toContain('a feeling');
  let g = {}; const red = (d, a = 'dm') => { const was = g; g = reduceFolk(g, { k: 'g/folk', a, d }, { dm: 'dm' }) ?? g; return g !== was; }; expect(red({ id: 's1', name: 'Ann' }, 'x')).toBe(false); expect(red({ id: 's1', name: 'Ann', look: 'Tall.', at: 'Cave', t: 'Hi' })).toBe(true); expect(red({ id: 's1', name: 'Ann', at: 'Coast', t: 'Ho' })).toBe(true); expect(g.folk).toEqual([{ id: 's1', name: 'Ann', look: 'Tall.', at: 'Coast', t: 'Ho', n: 2 }]); expect(red({ id: 's1', dead: true })).toBe(true); expect(red({ id: 's1', dead: true })).toBe(false); expect(red({ clear: true })).toBe(true); expect(g).toEqual({});
  for (const p of JSON.parse(fs.readFileSync('src/campaigns/index.json', 'utf8'))) { const c = readCampaign(fs.readFileSync('src/campaigns/' + p, 'utf8')), ids = (c.cast || []).map(x => x.id); expect(c.facts.length, p).toBeGreaterThan(0); for (const m of c.maps) for (const s of [...m.folk, ...m.beats.flatMap(b => b.do).flatMap(x => x.come ? [x.come] : x.feel ? [{ cast: x.who }] : [])]) if (s.cast) expect(ids, `${p} ${m.id}`).toContain(s.cast); }
});

const start = async (app, page, w = 390) => {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async bo => {
    const t = window.__pdTable, S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), E = await import('/src/table/encpane.js'), J = await import('/src/table/journey.js'), M = await import('/src/map/mappane.js'), C = await import('/src/table/cast.js'), no = (id, x) => T.tableOf(id).list.findIndex(e => e.id === x) + 1;
    localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); t.submit('g/allowset', { story: 'off', quests: 'off', refill: 'never' }); const key = 'md.table.cast.' + t.meta.roomId, g = () => t.view().game;
    window.__c = { g, C, kept: () => JSON.parse(localStorage.getItem(key)), set: o => localStorage.setItem(key, JSON.stringify({ cast: [], folk: {}, n: 0, laid: [], ...__c.kept(), ...o })), cast: () => C.startCast(t, [bo]),
      go: async (place, trouble) => { const was = g().map; S.beginScene(t, g(), { ...T.rollAll(), size: 1, place: no('place', place), trouble: no('trouble', trouble) }); const end = Date.now() + 15000; while (Date.now() < end && !(g().map && g().map !== was && !E.arriving() && g().enc && g().world && g().world.here === J.loadWorld(t).here)) await new Promise(r => setTimeout(r, 30)); return g().map !== was; },
      there: id => (M.loadLocal(t).feats || []).find(f => f.id === id), tell: f => t.submit('g/feats', { set: true, list: [{ id: f.id, x: f.x, y: f.y, name: f.name, who: true, text: 'x', told: f.hides.text }] }),
      cap: () => { const m = M.loadLocal(t); return (m.loot || []).find(l => l.kind === 'npc'); } };
  }, BO);
};
const q = (page, f, a) => page.evaluate(f, a);
test('MD-252: one of the cast turns up at a stop, is on the list of people once they have spoken, and not again at once; nothing of what is to come is sent', async ({ app, page }) => {
  test.setTimeout(90000); await start(app, page, 320); await q(page, () => { __c.cast(); __c.set({ n: 9 }); }); expect(await q(page, () => __c.go('tavern', 'welcome'))).toBe(true);
  const f = await q(page, () => __c.there('fa')); expect(f).toMatchObject({ name: 'Bo, a baker', who: true, hides: { text: 'Good morning! Mind the step.' } }); expect(await q(page, () => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)))).not.toContain('nine pies'); expect(await q(page, () => __c.g().folk)).toBeUndefined();
  await q(page, f => __c.tell(f), f); await expect.poll(() => q(page, () => (__c.g().folk || []).map(x => x.name).join())).toBe('Bo, a baker'); expect(await q(page, () => __c.kept().folk.bo)).toMatchObject({ met: 1, said: [0] });
  await q(page, async () => (await import('/src/table/sheets.js')).openSheet('story')); await page.locator('[data-tofolk]').click(); const sh = page.locator('[data-sheet="folk"]'); await expect(sh).toContainText('Good morning! Mind the step.'); await expect(sh).toContainText('Last met in the tavern.'); expect(await q(page, () => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/folk-320.png` });
  await q(page, () => { __c.set({ n: 9 }); return __c.go('street-market', 'welcome'); }); expect(await q(page, () => __c.there('fa'))).toBeUndefined();
});
test('MD-252: whoever is freed comes back with thanks, whoever is left in chains with a grudge; one of the cast who dies has an heir', async ({ app, page }) => {
  test.setTimeout(90000); await start(app, page); await q(page, () => __c.go('cave', 'captive')); const cap = await q(page, () => __c.cap()); expect(cap).toBeTruthy(); const name = cap.label.replace(/ \(.*/, ''); expect((await q(page, () => __c.kept())).held).toMatchObject({ id: 'new', name, st: 'held' });
  await q(page, c => window.__pdTable.submit('g/loot', { ...c, awake: true }), cap); await expect.poll(async () => (await q(page, () => __c.kept())).held.st).toBe('seen');
  await q(page, () => __c.go('crypt', 'guards')); const left = Object.values((await q(page, () => __c.kept())).folk); expect(left).toHaveLength(1); expect(left[0]).toMatchObject({ feels: 'harmed', at: 'cave', small: { name } }); expect(await q(page, () => __c.g().folk)).toBeUndefined();
  const line = async feels => { await q(page, f => { const r = __c.kept(), id = Object.keys(r.folk)[0]; __c.set({ n: 9, folk: { [id]: { ...r.folk[id], feels: f, last: -9, said: [] } } }); }, feels); await q(page, () => __c.go('tavern', 'welcome')); return q(page, () => __c.there('fa')); };
  const sour = await line('harmed'); expect(sour.name).toBe(name); expect(sour.hides.loot).toBeUndefined(); expect(sour.hides.text).toMatch(/in the cave|In the|spoon|hurry/); const glad = await line('helped'); expect(glad.hides.loot).toBeTruthy();
  await q(page, () => { __c.cast(); __c.set({ folk: { bo: { met: 1, feels: '', at: 'cave', last: -9, said: [0] } }, laid: [], held: { id: 'bo', name: 'Bo', look: 'x', st: 'seen' } }); window.__pdTable.submit('g/loot', { id: 'captive', x: 1, y: 1, kind: 'npc', label: 'Bo (unconscious captive)', hp: { cur: 0, max: 4 }, ds: { s: 0, f: 3, st: 'dead' } }); });
  await expect.poll(async () => (await q(page, () => __c.kept())).folk.bo.heir).toBe(true); await q(page, () => __c.set({ n: 9, folk: { bo: { ...__c.kept().folk.bo, last: -9 } } })); await q(page, () => __c.go('tavern', 'welcome')); expect(await q(page, () => __c.there('fa'))).toMatchObject({ name: 'Mo, a baker', hides: { text: 'Bo was my brother. The pies are mine now.' } });
  expect(await q(page, () => { const t = window.__pdTable, was = JSON.stringify(__c.C.exportCast(t)); __c.C.importCast(t, JSON.parse(was)); const o = __c.C.exportCast(t); return [o.cast.length, o.folk.bo.heir, o.laid.length]; })).toEqual([1, true, 1]);
  await q(page, () => window.__pdTable.submit('g/allowset', { cast: 'off' })); await q(page, () => __c.set({ n: 9, folk: {} })); await q(page, () => __c.go('tavern', 'welcome')); expect(await q(page, () => __c.there('fa'))).toBeUndefined();
});
for (const hp of [4, 0]) test(`MD-252: a captive freed by the party is known from then on, ${hp ? 'awake' : 'out cold'}`, async ({ app, page }) => {
  await start(app, page); await q(page, () => __c.go('cave', 'captive')); const cap = await q(page, () => __c.cap()), name = cap.label.replace(/ \(.*/, '');
  await q(page, c => { const t = window.__pdTable, k = Object.keys(__c.g().pos).find(x => x[0] === 'c'), p = __c.g().pos[k]; t.submit('g/loot', { ...c, x: p.x, y: p.y, awake: c.cur > 0, hp: { cur: c.cur, max: 4 } }); t.submit('g/take', { id: c.id, key: k }); }, { ...cap, cur: hp });
  await expect.poll(async () => Object.values((await q(page, () => __c.kept())).folk).map(f => `${f.small.name} ${f.feels}`).join()).toBe(`${name} helped`); await expect.poll(() => q(page, () => (__c.g().folk || []).map(x => x.name).join())).toBe(name);
});
