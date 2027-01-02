// MD-251, MD-254: a story map: beats, a choice, a fight that a choice brings; and campaigns as packs (docs/design/story-maps.md). The campaign here is made up for the tests.
import { test, expect } from './helpers/app.mjs';
import { kindName, kindOfName } from '../src/table/kinds.js';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { cleanStoryMap, nextBeat, unfinished, storyRecord, featsOfMap, openTo, foesFor } from '../src/map/storymap.js';
import { packCampaign, unpackCampaign } from '../src/map/campaignpack.js';
import { readCampaign } from '../src/map/campaigns.js';
import { reduceSaga, countOf, leanTo, choiceOf, factsOf, endOf } from '../src/table/saga.js';
import { featPart } from '../src/map/features.js';
import { decode } from '../src/map/grid.js';
import fs from 'node:fs';

const MAP = {
  id: 'pie', label: 'The pie stall', place: 'street-market', time: 'morning',
  rows: ['################', '#..............#', '#..............#', '...............#', '#..............#', '#..............#', '#..............#', '################'], entries: [{ x: 0, y: 3, name: 'The road' }],
  folk: [{ id: 'baker', x: 6, y: 3, name: 'a baker', look: 'Flour to the elbows.', says: 'Somebody ate the ninth pie.' }], things: [{ id: 'crumbs', x: 6, y: 5, name: 'a trail of crumbs', look: 'It stops here.', says: 'They lead nowhere.' }],
  beats: [
    { id: 'hello', when: { enter: true }, do: [{ log: 'It smells of pie.' }] },
    { id: 'ask', main: true, when: { told: ['baker'] }, do: [{ come: { id: 'thief', x: 8, y: 4, name: 'a thief', look: 'Crumbs on the chin.' } }, { say: 'thief', t: 'It was me.' }, { choice: 'end', q: 'What about the thief?', opts: [{ id: 'free', label: 'Let go', for: 'good' }, { id: 'fight', label: 'Fight', for: 'evil' }] }] },
    { id: 'peace', main: true, when: { chose: ['end', 'free'] }, do: [{ fact: 'pie', from: 'a thief', t: 'The ninth pie was the best one.' }, { gift: 'a pie' }, { leave: 'thief' }] },
    { id: 'war', main: true, when: { chose: ['end', 'fight'] }, do: [{ fight: [{ kind: 'Goblin', name: 'Pie thief', x: 9, y: 4 }] }] },
    { id: 'after', main: true, when: { after: ['war'], calm: true }, do: [{ fact: 'won', t: 'That is that.' }] },
  ],
};
const clean = o => cleanStoryMap({ ...MAP, ...o });

test('@quick MD-251: a story map is checked; a bad one says why', () => {
  const { map } = clean({}); expect(map.beats).toHaveLength(5); const m = decode(storyRecord(map).enc); expect([m.w, m.h]).toEqual([16, 8]); expect(featPart({ feats: featsOfMap(map) }, m).feats.map(f => f.id)).toEqual(['baker', 'crumbs']);
  expect(cleanStoryMap(JSON.parse(JSON.stringify(map))).map).toEqual(map);   // checked again it is the same
  const beat = (o, i = 0) => ({ beats: MAP.beats.map((b, n) => n === i ? { ...b, ...o } : b) });
  for (const [o, why] of [[{ place: 'moonbase' }, 'does not know'], [{ rows: ['###'] }, 'rows'], [{ entries: [{ x: 1, y: 0 }] }, 'wall'], [{ folk: [{ ...MAP.folk[0], x: 0, y: 0 }] }, 'wall'], [beat({ do: [{ say: 'nobody', t: 'x' }] }), 'nobody is called'], [beat({ do: [{ run: 'alert(1)' }] }), 'unknown step'], [beat({ when: {} }), 'never comes'], [beat({ when: { chose: ['end', 'maybe'] } }, 2), 'nobody can give'], [beat({ id: 'ask' }), 'two beats']]) expect(clean(o).why, why).toContain(why);
  expect(cleanStoryMap(null).why).toBeTruthy();
});
test('@quick MD-251: which beat comes: told, chosen, calm; and by itself when nobody asks', () => {
  const { map } = clean({}), s = o => ({ done: ['hello'], picks: {}, told: new Set(), party: [], calm: true, ...o }), next = (o, slow) => (nextBeat(map, s(o), slow) || {}).id;
  expect(next({ done: [] })).toBe('hello'); expect(next({})).toBeUndefined(); expect(next({}, true)).toBe('ask'); expect(next({ told: new Set(['baker']) })).toBe('ask'); expect(unfinished(map, s({}))).toBe(true);
  const war = { done: ['hello', 'ask', 'war'], picks: { end: 'fight' } }; expect(next({ ...war, calm: false }, true)).toBeUndefined(); expect(unfinished(map, s({ ...war, calm: false }))).toBe(true); expect(next(war)).toBe('after');
  const peace = { done: ['hello', 'ask', 'peace'], picks: { end: 'free' } }; expect(next(peace, true)).toBeUndefined(); expect(unfinished(map, s(peace))).toBe(false);   // the other answer holds nobody
});
test('@quick MD-251: the choice at the table: one voice each, only for one\'s own, the DM settles it; facts once', () => {
  const card = cid => ({ card: { cid, name: cid }, bot: true }); let g = { events: [], fx: [], map: { label: 'x' }, cards: { a: card('a'), b: card('b'), c: card('c') }, pos: { 'c:a': { x: 1, y: 1 }, 'c:b': { x: 2, y: 1 }, 'c:c': { x: 3, y: 1 } } };
  const red = (k, d, a = 'dm') => { const was = g; g = reduceSaga(g, { k, d, a, s: 1 }, {}, { dm: 'dm', owns: (_g, u, key) => u === key.slice(2) }); return g !== was; }, ask = { id: 'end', q: 'Well?', opts: [{ id: 'free', label: 'Let go' }, { id: 'fight', label: 'Fight' }] };
  expect(red('g/saga', { ask }, 'a')).toBe(false); expect(red('g/saga', { ask })).toBe(true); expect(red('g/saga', { ask })).toBe(false);
  expect(red('g/pick', { id: 'end', key: 'c:b', v: 'free' }, 'a')).toBe(false); expect(red('g/pick', { id: 'end', key: 'c:a', v: 'maybe' }, 'a')).toBe(false); expect(red('g/pick', { id: 'end', key: 'c:a', v: 'free' }, 'a')).toBe(true); expect(countOf(g).sure).toBe(false);
  expect(red('g/pick', { id: 'end', key: 'c:b', v: 'free' })).toBe(true); expect(countOf(g)).toMatchObject({ best: ['free'], sure: true, open: 1 }); expect(red('g/saga', { id: 'end', pick: 'free' }, 'a')).toBe(false); expect(red('g/saga', { id: 'end', pick: 'free' })).toBe(true); expect(choiceOf(g)).toBeNull();
  const fact = { id: 'pie', t: 'Nine pies.' }; expect(red('g/saga', { fact }, 'b')).toBe(false); expect(red('g/saga', { fact })).toBe(true); expect(red('g/saga', { fact })).toBe(false); expect(factsOf(g)).toHaveLength(1); expect(red('g/saga', { clear: true })).toBe(true); expect('saga' in g).toBe(false);
  let n = 0; for (let i = 0; i < 400; i++) if (leanTo(MAP.beats[1].do[2].opts, 'lg', () => (i + .5) / 400) === 'free') n++; expect(n).toBe(300);
});
test('@quick MD-254: a pack: the header can be read, the plot cannot, and it comes back whole', () => {
  const c = { id: 'pies', title: 'Nine Pies', teaser: 'One is gone.', maps: [MAP, { id: 'broken' }] }, text = packCampaign(c); expect(text).toContain('Nine Pies'); for (const w of ['thief', 'baker', 'crumbs']) { expect(text).not.toContain(w); expect(text).not.toContain(Buffer.from(w).toString('base64').slice(0, 6)); }
  expect(unpackCampaign(text).data).toEqual(c); expect(readCampaign(text).maps.map(m => m.id)).toEqual(['pie']); for (const bad of ['', 'x', text.slice(0, -40), text.replace('MDPACK1', 'MDPACK9'), null]) expect(readCampaign(bad)).toBeNull();
  for (const f of JSON.parse(fs.readFileSync('src/campaigns/index.json', 'utf8'))) { const r = readCampaign(fs.readFileSync('src/campaigns/' + f, 'utf8')), all = unpackCampaign(fs.readFileSync('src/campaigns/' + f, 'utf8')).data.maps; expect(r, f).not.toBeNull(); expect(r.maps, f).toHaveLength(all.length); }   // whatever ships is whole
});

/* MD-278: the steps the longer stories need */
const TILL = { ...MAP, id: 'till', label: 'The pie bank', kit: 'store', floor: 'marble', beats: [
  { id: 'in', main: true, when: { enter: true }, do: [{ mark: 'paid-once' }, { choice: 'how', q: 'How will you pay?', opts: [{ id: 'all', label: 'Everything' }, { id: 'pie', label: 'With a pie', knows: ['has-pie'] }] }] },
  { id: 'pay', main: true, when: { chose: ['how', 'all'], knows: ['paid-once'] }, do: [{ pay: 'all', to: 'the pie bank' }] },
  { id: 'never', when: { after: ['pay'], lacks: ['paid-once'] }, do: [{ log: 'Nobody reads this.' }] },
  { id: 'out', main: true, when: { after: ['pay'] }, do: [{ end: 'poor', title: 'Penniless', t: 'They own nothing now, not even a pie.' }] },
] };
test('@quick MD-278: answers that wait for what they know, marks, pay, an end, fights by how many and how good they are: checked, and a bad one says why', () => {
  const { map, why } = cleanStoryMap(TILL); expect(why).toBeFalsy(); expect(cleanStoryMap(JSON.parse(JSON.stringify(map))).map).toEqual(map); expect(map.floor).toBe('marble');
  const one = step => cleanStoryMap({ ...MAP, beats: [{ id: 'x', when: { enter: true }, do: [step] }] });
  for (const [step, word] of [[{ mark: 'No Good!' }, 'a mark without an id'], [{ pay: 0 }, 'pays nothing'], [{ pay: -5 }, 'pays nothing'], [{ end: 'x', t: 'Over.' }, 'without a title'], [{ choice: 'c', q: 'Well?', opts: [{ id: 'a', label: 'A', knows: ['k'] }, { id: 'b', label: 'B', knows: ['k'] }] }, 'nobody may be able to make'], [{ fight: [{ kind: 'Goblin', x: 9, y: 4, heroes: 4 }] }, 'may have nobody in it']]) expect(one(step).why, JSON.stringify(step)).toContain(word);
  const opts = map.beats[0].do[1].opts; expect(openTo(opts, new Set()).map(o => o.id)).toEqual(['all']); expect(openTo(opts, new Set(['has-pie'])).map(o => o.id)).toEqual(['all', 'pie']);
  const l = [{ kind: 'A' }, { kind: 'B', heroes: 4 }, { kind: 'C', level: 5 }], who = (n, lv) => foesFor(l, n, lv).map(f => f.kind).join(''); expect([who(2, 1), who(4, 1), who(2, 5), who(6, 9)]).toEqual(['A', 'AB', 'AC', 'ABC']);
  const st = facts => ({ done: ['in', 'pay'], picks: { how: 'all' }, told: new Set(), party: [], calm: true, facts: new Set(facts) }); expect(nextBeat(map, st(['paid-once'])).id).toBe('out'); expect(nextBeat(map, st([])).id).toBe('never'); expect(nextBeat(map, { ...st([]), done: ['in'] })).toBeFalsy();
});
test('@quick MD-278: the end of a campaign and what they paid come from the DM alone, the end once', () => {
  let g = { events: [], fx: [], map: { label: 'x' }, cards: {}, pos: { 'c:a': { x: 1, y: 1 } } }; const red = (d, a = 'dm') => { const was = g; g = reduceSaga(g, { k: 'g/saga', d, a, s: 1 }, {}, { dm: 'dm', owns: () => false }); return g !== was; }, end = { id: 'poor', title: 'Penniless', t: 'Nothing left.' };
  expect(endOf(g)).toBeNull(); for (const d of [{ end: { ...end, title: '' } }, { end: { ...end, id: 'NO' } }, { paid: 0, key: 'c:a' }, { paid: 5, key: 'c:zz' }, { paid: 5, key: 'm:Rat 1' }]) expect(red(d), JSON.stringify(d)).toBe(false);
  expect(red({ end }, 'a')).toBe(false); expect(red({ paid: 250, key: 'c:a', to: 'the bank' }, 'a')).toBe(false); expect(red({ paid: 250, key: 'c:a', to: 'the bank' })).toBe(true); expect(g.events.at(-1).w).toMatch(/^pays the bank .*2/);
  expect(red({ end })).toBe(true); expect(endOf(g)).toEqual(end); expect(red({ end: { ...end, id: 'rich' } })).toBe(false); expect(endOf(g).id).toBe('poor');
});

test('@quick MD-285: a foe with a name of its own has the stat block of its kind, by the rules\' tables too; a name stands for one kind on a map', () => {
  let g = { events: [], fx: [], map: { label: 'x' }, cards: {}, pos: { 'm:Head porter 1': { x: 1, y: 1 } } }; const red = (d, a = 'dm') => { const was = g; g = reduceSaga(g, { k: 'g/saga', d, a, s: 1 }, {}, { dm: 'dm', owns: () => false }); return g !== was; };
  expect(red({ as: { 'Head porter': 'Bandit Captain' } }, 'a')).toBe(false); for (const as of [{}, { Rat: 'Rat' }, { '': 'Rat' }, { Rat: 5 }]) expect(red({ as }), JSON.stringify(as)).toBe(false);
  expect(red({ as: { 'Head porter': 'Bandit Captain' } })).toBe(true); expect(kindName(g, 'm:Head porter 1')).toBe('Bandit Captain'); expect(kindOfName(g, 'Goblin 3')).toBe('Goblin'); expect(kindName({}, 'm:constructor 1')).toBe('constructor'); expect(kindName(g, 'm:constructor 1')).toBe('constructor');
  const two = cleanStoryMap({ ...MAP, beats: [{ id: 'x', when: { enter: true }, do: [{ fight: [{ kind: 'Goblin', name: 'Thief', x: 9, y: 4 }, { kind: 'Orc', name: 'Thief', x: 8, y: 4 }] }] }] }); expect(two.why).toContain('two kinds');
});

const go = async (app, page, { mode = 'auto', w = 390, map = MAP, coins = 0 } = {}) => {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  if (coins) await page.evaluate(async cp => { const { host } = await import('/src/table/host.js'); for (const c of Object.values(window.__pdTable.view().game.cards)) host().payCoins(c.card.cid, -cp); }, coins);
  await page.evaluate(async ([mode, map]) => { const t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); t.submit('g/mode', { pace: 'ludicrous' }); const { cleanStoryMap } = await import('/src/map/storymap.js'), { beginStoryMap } = await import('/src/table/scenepane.js'); window.__went = beginStoryMap(t, t.view().game, cleanStoryMap(map).map); }, [mode, map]);
};
const game = (page, f) => page.evaluate(f), saga = page => game(page, () => window.__pdTable.view().game.saga || null);
test('MD-251: in Full auto the story plays itself: they talk, somebody comes, the party decides, and nothing to come was sent', async ({ app, page }) => {
  test.setTimeout(120000); await go(app, page); await expect.poll(() => game(page, () => (window.__pdTable.view().game.events || []).some(e => /smells of pie/.test(e.w || ''))), { timeout: 20000 }).toBe(true);
  expect(await game(page, () => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)))).not.toMatch(/ninth pie was the best|That is that|What about the thief/);
  await page.evaluate(async () => (await import('/src/table/tiebreak.js')).setTie(false));
  await expect.poll(async () => ((await saga(page)) || { facts: [] }).facts.map(f => f.id).join(), { timeout: 80000 }).toMatch(/pie|won/);
});
test('MD-251: a tie is the viewer\'s; the answer that wants a fight brings one, and the beat after it waits for the end', async ({ app, page }) => {
  test.setTimeout(120000); await go(app, page); await expect.poll(async () => !!((await saga(page)) || {}).choice, { timeout: 80000 }).toBe(true);
  await page.evaluate(async () => { const t = window.__pdTable, c = t.view().game.saga.choice, S = await import('/src/table/saga.js'), v = S.voices(t.view().game); t.submit('g/pick', { id: c.id, key: v[0], v: 'free' }); t.submit('g/pick', { id: c.id, key: v[1], v: 'fight' }); });
  const card = page.locator('[data-choice="end"]'); await expect(card).toContainText('A tie: you decide.'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/choice-390.png` });
  for (const b of await card.locator('button').all()) { const r = await b.boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x + r.width).toBeLessThanOrEqual(390); }
  await card.getByRole('button', { name: 'Fight' }).click(); await expect.poll(() => game(page, () => [...new Set([...window.__pdTable.ops.values()].filter(o => o.k === 'g/place' && o.d.key[0] === 'm').map(o => o.d.key))].join()), { timeout: 15000 }).toBe('m:Pie thief 1');   // from the ops: a strong party can have felled it before the next look
  await expect.poll(async () => (await saga(page)).facts.map(f => f.id).join(), { timeout: 80000 }).toBe('won');   // only after the fight: a strong party can have won it before the first look, so the order of the ops tells
  expect(await game(page, () => { const l = [...window.__pdTable.ops.values()].sort((a, b) => a.s - b.s), foe = l.findIndex(o => o.k === 'g/place' && o.d.key[0] === 'm'), won = l.findIndex(o => o.k === 'g/saga' && o.d.fact && o.d.fact.id === 'won'); return foe >= 0 && won > foe && l.slice(foe, won).some(o => o.k === 'g/init'); })).toBe(true);
});
test('MD-251: from the stories to come: the story maps that come with the game, and the way there', async ({ app, page }) => {
  await go(app, page, { mode: 'manual', w: 320 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('tales')); const sh = page.locator('[data-sheet="tales"]'); await expect(sh).toContainText('Only you see this page.');
  const fold = sh.locator('[data-storymaps]'); await fold.locator('summary').click(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tales-maps-320.png` }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(() => window.__pdTable.emit('state')); await expect(fold.getByRole('button', { name: 'Go there' })).toBeVisible();   // a redraw does not fold it shut
  const label = await fold.locator('option').first().textContent(); await page.evaluate(() => { const g = window.__pdTable.view().game; if (g.enc && g.enc.phase !== 'free') window.__pdTable.submit('g/enc', { end: true }); }); await fold.getByRole('button', { name: 'Go there' }).click(); await expect.poll(() => game(page, () => (window.__pdTable.view().game.map || {}).label), { timeout: 15000 }).toBe(label);
});
test('MD-278: they pay all they have and the story ends; the answer they could not give and the mark were never sent', async ({ app, page }) => {
  test.setTimeout(120000); await go(app, page, { map: TILL, coins: 250 }); await expect.poll(async () => ((await saga(page)) || {}).end || null, { timeout: 60000 }).toEqual({ id: 'poor', title: 'Penniless', t: 'They own nothing now, not even a pie.' });
  const r = await game(page, async () => { const t = window.__pdTable, { host } = await import('/src/table/host.js'), S = await import('/src/table/saga.js'), g = t.view().game; return { ops: JSON.stringify([...t.ops.values()].map(o => o.d)), purses: S.voices(g).map(k => host().purseOf(k.slice(2)).cp), paid: g.events.filter(e => /pays the pie bank/.test(e.w || '')).length, room: t.meta.roomId, mood: g.map.mood }; });
  expect(r.ops).not.toMatch(/With a pie|paid-once|has-pie|Nobody reads/); expect(r.purses).toEqual([0, 0]); expect(r.paid).toBe(2); expect(r.mood.floor).toBe('marble'); expect(r.ops, 'one answer: no question').not.toContain('How will you pay');
  expect(await game(page, () => localStorage.getItem('md.table.saga.' + window.__pdTable.meta.roomId))).toContain('paid-once');
});
test('MD-285: named foes of a story map strike, resist, hold loot and bring XP like their kind, and Full auto does not wait over XP nobody knows', async ({ app, page }) => {
  test.setTimeout(60000); await go(app, page, { mode: 'manual' });
  await page.waitForFunction(() => (window.__pd.charOps.handGuard || {}).table === window.__pdTable);   // the host learns the names from the table's first tick, and a quick machine is here before it
  const r = await page.evaluate(async () => { const t = window.__pdTable, pd = window.__pd, X = await import('/src/table/xppane.js'), pool = pd.monsterPool(), before = [pd.monsterInfo('Pie thief'), X.foeXp(['Pie thief 1'], pool, t.view().game).unknown.length]; t.submit('g/saga', { as: { 'Pie thief': 'Goblin' } }); const g = t.view().game, i = pd.monsterInfo('Pie thief'), gob = pd.monsterInfo('Goblin');
    return { before, same: JSON.stringify(i) === JSON.stringify(gob), atk: i.attacks.length, save: pd.rollSave('Pie thief', 'dex').ok, xp: X.foeXp(['Pie thief 1', 'Goblin 2'], pool, g), none: pool.some(m => m.name === 'Pie thief') }; });
  expect(r.before).toEqual([null, 1]); expect(r).toMatchObject({ same: true, save: true, xp: { total: 100, unknown: [] }, none: false }); expect(r.atk).toBeGreaterThan(0);
  const given = await page.evaluate(async () => { const X = await import('/src/table/xppane.js'), out = [], t = { submit: (k, d) => out.push(d) }, tick = (foes, id, alone) => { const g = { ...window.__pdTable.view().game, award: { id, foes, cids: [], rounds: 1 }, cards: {} }; X.tickAward(t, g, true, 0, alone); X.tickAward(t, g, true, 0, alone); }; tick(['Nobody 1', 'Goblin 1'], 'a', false); tick(['Nobody 1', 'Goblin 1'], 'b', true); tick(['Nobody 1'], 'c', true); return out; });
  expect(given).toEqual([{ id: 'b', total: 50 }, { id: 'c', dismiss: true }]);
});
