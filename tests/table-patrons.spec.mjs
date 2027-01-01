// MD-242 (owner, 2026-12-31): "In a tavern, my party met a band of nobles and others. It turned into a brawl immediately. Let's let most tavern scenes be populated with 'monsters' that are neutral until provoked (some more prickly than others). These neutrals get no red outline or health bar until initiative. Players may talk to them ... if they dare. Some don't want you close. This is where player alignment can be a great mechanic."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { plainFeat, featPart } from '../src/map/features.js';
import { patronsFor, rapport, leanOf, talkTo, dares, sociable, TEMPERS } from '../src/map/patrons.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { lineParts } from '../src/table/events.js';
import { pickMonsters } from '../src/map/scene.js';
import { mulberry32 } from '../src/rand.js';

const mon = n => PACK_SRD51.monsters.find(m => m.name === n);
test('@quick alignment: the lawful good get on with nobles and not with thugs, the chaotic evil the other way round, and no alignment counts for nothing', () => {
  const r = (al, n) => rapport(al, leanOf(mon(n))); expect([r('lg', 'Noble'), r('ce', 'Noble'), r('lg', 'Thug'), r('ce', 'Thug'), r('n', 'Noble') + 0, r('', 'Thug') + 0, r('ln', 'Noble'), r('cn', 'Bandit')]).toEqual([4, -4, -4, 4, 0, 0, 2, 2]);
  const foe = { crew: 1, temper: 1 }, lean = leanOf(mon('Noble')); expect([talkTo(foe, 7, 'lg', lean), talkTo(foe, 7, 'n', lean), talkTo(foe, 7, 'ce', lean), talkTo(foe, 7, 'le', lean)]).toEqual(['pal', 'cold', 'insult', 'cold']);
  expect(dares('lg', lean, .7)).toBe(true); expect(dares('ce', lean, .1)).toBe(false); expect(['Noble', 'Thug', 'Mastiff', 'Ogre'].map(n => sociable(mon(n)))).toEqual([true, true, false, false]);
});
test('@quick the guests: people with a name and a kind, one temper per crew, every temper turns up, and none of it is public', () => {
  const picks = ['Thug', 'Thug', 'Noble', 'Bandit'].map(mon), spots = [{ x: 1, y: 1 }, { x: 2, y: 1 }, null, { x: 3, y: 1 }], n = [0, 0, 0];
  for (let i = 0; i < 300; i++) { const l = patronsFor({ picks, spots, rng: mulberry32(i + 1), newName: () => 'Olga' }); expect(l.map(f => f.kind)).toEqual(['Thug', 'Thug', 'Bandit']); expect(new Set(l.map(f => JSON.stringify(f.foe))).size).toBe(1); n[l[0].foe.temper]++; }
  expect(Math.min(...n)).toBeGreaterThan(20); const m = makeMap(8, 8), f = patronsFor({ picks, spots, rng: mulberry32(3), newName: () => 'Olga' })[0]; expect(f.name).toBe('Olga the thug');
  expect(Object.keys(plainFeat({ ...f, foe: { ...f.foe, mad: 'c:a' } }, m)).sort()).toEqual(['id', 'kind', 'name', 'text', 'who', 'x', 'y']); expect(featPart({ feats: [f] }, m).feats[0]).toEqual(f); expect(featPart({ feats: [{ ...f, foe: { crew: 'x', temper: 9 } }] }, m).feats[0].foe).toBeUndefined();
});

test('@quick a small party never finds the room empty because every creature it has not met lately is too strong', () => {
  const pool = ['Bandit', 'Cultist', 'Noble', 'Spy', 'Berserker', 'Druid', 'Priest'].map(mon); for (let i = 0; i < 60; i++) expect(pickMonsters(pool, [1, 1], mulberry32(i + 1), { avoid: ['Bandit', 'Cultist', 'Noble'] }).length).toBeGreaterThan(0);
});

let seq = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq, id: a + ':' + seq }, { host: 'dm', players: [] });
const guest = (id, x, y, more = {}) => ({ id, x, y, who: true, kind: 'Thug', name: `${id.toUpperCase()}olga the thug`, text: 'Big.', dc: 11, hides: { text: 'CANARY tip.' }, foe: { crew: 1, temper: 1 }, ...more });
/** A DM's device without a page: the ops, the record and the bag. */
async function inn(name, guests, al = '') {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; const M = await import('../src/map/mappane.js'), B = await import('../src/table/brawl.js'), { setHost } = await import('../src/table/host.js').then(h => ({ setHost: h.setHost }));
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(16, 9)), label: name }); g = { ...g, cards: Object.fromEntries(['a', 'b'].map(c => [c, { seat: true, bot: true, card: { cid: c, name: c, cls: 'Fighter', level: 3, hp: { cur: 20, max: 20 }, speed: 30, conds: [] } }])) };
  g = red(red(red(g, 'g/place', { key: 'c:a', x: 2, y: 4 }), 'g/place', { key: 'c:b', x: 1, y: 7 }), 'g/enc', {});
  const pd = { bag: { characters: [], init: { round: 1, turn: 0, rows: [] } }, save() {}, monsterPool: () => PACK_SRD51.monsters, monsterInfo: n => ({ ...mon(n), mods: {} }), alignment: () => al }, t = { meta: { roomId: name }, view: () => ({ game: g, me: 'dm', host: 'dm', players: [] }), submit: (k, d) => { const n = red(g, k, d); if (n === g) return false; g = n; return true; } };
  if (setHost) setHost(pd); M.putRawLocal(t, JSON.stringify({ enc: encode(makeMap(16, 9)), unrevealed: [], secret: [], label: name, feats: guests })); red(g, 'g/feats', { list: [] }); t.submit('g/feats', { list: guests });
  return { t, pd, M, B, g: () => g, go: d => { g = red(g, 'g/place', d); }, set: n => { g = n; }, tick: rng => B.tickPatrons(t, g, pd, rng || (() => .5)) };
}
test('@quick they start nothing: no initiative, and they are nobody\'s target; too close, and they say so once; the next time it can be a brawl of the whole crew', async () => {
  const w = await inn('one', [guest('g1', 8, 4), guest('g2', 9, 6), guest('g3', 12, 2, { kind: 'Noble', foe: { crew: 2, temper: 0 } })]); expect(w.g().enc.phase).toBe('free'); expect(JSON.stringify(w.g())).not.toMatch(/CANARY|temper|crew/);
  expect(w.tick()).toBe(false); w.go({ key: 'c:a', x: 7, y: 4 }); expect(w.tick()).toBe(true); expect(w.g().feats.map(f => !!f.wary)).toEqual([true, true, false]); expect(w.g().events.at(-1)).toMatchObject({ a: 'c:a', say: { x: 8, y: 4, by: 'G1olga' } }); expect(w.g().enc.phase).toBe('free');
  expect(w.tick(() => 0)).toBe(false); w.go({ key: 'c:a', x: 6, y: 4 }); expect(w.tick(() => 0)).toBe(false); w.go({ key: 'c:a', x: 12, y: 3 }); expect(w.tick(() => 0)).toBe(false);   // staying is not coming; the noble does not mind
  w.go({ key: 'c:a', x: 7, y: 4 }); expect(w.tick(() => .9)).toBe(false); w.go({ key: 'c:a', x: 5, y: 4 }); w.tick(); w.go({ key: 'c:a', x: 7, y: 4 }); expect(w.tick(() => .04)).toBe(true);
  expect(Object.keys(w.g().pos).filter(k => k[0] === 'm').sort()).toEqual(['m:Thug 1', 'm:Thug 2']); expect(w.g().pos['m:Thug 1']).toMatchObject({ x: 8, y: 4 }); expect(w.g().enc.phase).toBe('rolling'); expect(w.g().feats.map(f => f.id)).toEqual(['g3']); expect(w.pd.bag.init.rows.map(r => r.name)).toEqual(['Thug 1', 'Thug 2']); expect(w.M.patronsOf(w.t).map(f => f.id)).toEqual(['g3']);
});
test('@quick a blow brings the crew to its feet, those out of sight wait where they are; a player only starts it with their own hero, and not in a fight', async () => {
  const w = await inn('two', [guest('g1', 8, 4)]); w.M.patronsKeep(w.t, f => f); const m = w.M.loadLocal(w.t); w.M.hideInScene(w.t, { feats: [...m.feats, guest('g2', 12, 7)] });
  expect(red(w.g(), 'g/provoke', { id: 'g1', key: 'c:a' }, 'stranger')).toBe(w.g()); expect(red({ ...w.g(), halt: true }, 'g/provoke', { id: 'g1', key: 'c:a' })).toMatchObject({ halt: true }); expect(red(w.g(), 'g/provoke', { id: 'zz', key: 'c:a' })).toBe(w.g());
  expect(red(w.g(), 'g/patron', { act: 'brawl', id: 'g1', ids: ['g1'], t: 'Ha!' }, 'p')).toBe(w.g()); expect(w.t.submit('g/provoke', { id: 'g1', key: 'c:a' })).toBe(true); expect(w.tick()).toBe(true);
  expect(Object.keys(w.g().pos).filter(k => k[0] === 'm')).toEqual(['m:Thug 1']); expect(w.M.loadLocal(w.t).staged['m:Thug 2']).toMatchObject({ x: 12, y: 7, auto: true }); const e = w.g().events.at(-1); expect(lineParts(e).slice(0, 2)).toEqual([{ key: 'c:a' }, expect.stringMatching(/^ starts a fight with G1olga the thug/)]); expect(JSON.stringify(w.g())).not.toContain('Thug 2');
});
test('@quick a talk: won over they tell something and the crew is at ease; turned away nothing is told; an insult is a warning, or a brawl when they were warned', async () => {
  const say = async (name, total, al, more) => { const w = await inn(name, [guest('g1', 3, 4, more), guest('g2', 9, 6, more)]); expect(w.t.submit('g/featlook', { id: 'g1', key: 'c:a', total, ...(al ? { al } : {}) })).toBe(true); w.M.settleFeats(w.t, w.g()); return w; };
  let w = await say('pal', 11, 'n'); expect(w.g().feats[0]).toMatchObject({ told: 'CANARY tip.' }); expect(w.g().feats[0].ask).toBeUndefined(); expect(w.tick()).toBe(false); expect(w.M.patronsOf(w.t).every(f => f.foe.pal)).toBe(true);
  w = await say('cold', 11, 'lg'); expect(w.g().feats[0].told).toBeUndefined(); expect(w.g().feats[0].wary).toBeUndefined(); expect(w.g().events.at(-1).say.t).toBeTruthy(); expect(JSON.stringify(w.g())).not.toContain('CANARY');
  w = await say('insult', 5, 'lg'); expect(w.g().feats.map(f => f.wary)).toEqual([true, true]); expect(w.g().enc.phase).toBe('free'); expect(w.M.patronsOf(w.t).some(f => f.foe.mad)).toBe(false);
  w = await say('brawl', 5, 'lg', { wary: true }); expect(w.g().enc.phase).toBe('free'); expect(w.tick()).toBe(true); expect(w.g().enc.phase).toBe('rolling'); expect(Object.keys(w.g().pos).filter(k => k[0] === 'm')).toHaveLength(2);
});

const tavern = async (app, page, bots) => {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async bots => { const M = await import('/src/map/mappane.js'), { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; M.setSight(true); for (const c of Object.values(t.view().game.cards)) t.submit('g/autoplay', { cid: c.card.cid, on: bots }); M.loadMapRecord(t, { enc: encode(makeMap(14, 12)), name: 'Inn', unrevealed: [], secret: [], entries: [{ x: 1, y: 4, name: 'In' }] });
    const one = (id, x, y, name, kind, crew) => ({ id, x, y, who: true, kind, name, text: 'One boot missing.', dc: 5, hides: { text: 'CANARY tip.' }, foe: { crew, temper: 0 } }); M.hideInScene(t, { feats: [one('g1', 4, 4, 'Olga the thug', 'Thug', 1), one('g2', 9, 8, 'Bert the thug', 'Thug', 1), one('g3', 10, 3, 'Ada the noble', 'Noble', 2)] }); t.emit('state'); }, bots);
  await until(page, () => (window.__pdTable.view().game.map || {}).label === 'Inn'); await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 3 - i, y: 4 })); t.submit('g/enc', {}); }); await until(page, () => (window.__pdTable.view().game.feats || []).length === 3);
};
test('on a phone: a tap on a guest offers a talk and a fight; no bar and no initiative before, both after', async ({ app, page }) => {
  test.setTimeout(60000); await tavern(app, page, false); await page.waitForTimeout(300); const cv = page.locator('#tabledrawer canvas[data-map]'); await expect.poll(() => cv.evaluate(c => c.dataset.bars || '')).not.toMatch(/m:/); expect(await page.evaluate(() => window.__pdTable.view().game.enc.phase)).toBe('free');
  const r = await cv.boundingBox(); await page.mouse.click(r.x + 4.5 * r.width / 14, r.y + 4.5 * r.height / 12); await expect(page.locator('#tabledrawer')).toContainText('Olga the thug: One boot missing.'); const talk = page.getByRole('button', { name: 'Talk', exact: true }), hit = page.getByRole('button', { name: 'Start a fight' }); await expect(talk).toBeVisible(); await expect(hit).toBeVisible();
  await expect.poll(() => hit.evaluate(b => b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/patrons-calm.png` });
  await hit.click(); await until(page, () => ['rolling', 'combat'].includes(window.__pdTable.view().game.enc.phase)); const g = await page.evaluate(() => window.__pdTable.view().game); expect(Object.keys(g.pos).filter(k => k[0] === 'm').sort()).toEqual(['m:Thug 1', 'm:Thug 2']); expect(g.feats.map(f => f.id)).toEqual(['g3']);
  await expect.poll(() => cv.evaluate(c => c.dataset.bars || '')).toMatch(/m:Thug 1/); expect(JSON.stringify(g)).not.toContain('CANARY'); if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/patrons-brawl.png` }); }
});
test('a rolled tavern is mostly peaceful: guests with a name instead of hidden monsters; with the house rule off they are foes', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const lay = () => page.evaluate(async () => { const M = await import('/src/map/mappane.js'), { populate } = await import('/src/table/encpane.js'), { PLACES, rollAll } = await import('/src/map/scenetables.js'), { sceneMap } = await import('/src/map/scenemap.js'), t = window.__pdTable, n = { calm: 0, foes: 0, both: 0, inn: 0, empty: 0 };
    for (let i = 0; i < 16; i++) { const rolls = { ...rollAll(), place: PLACES.findIndex(p => p.id === 'tavern') + 1, trouble: 8, size: 6 }, rec = sceneMap(rolls, Math.random); M.loadMapRecord(t, rec); t.emit('state'); for (let n = 0; n < 200; n++) { await new Promise(r => setTimeout(r, 20)); const a = t.view().game.map, b = M.loadLocal(t); if (a && a.label === b.label && a.w === b.w && a.h === b.h) break; t.emit('state'); } const e = rec.entries[0]; Object.values(t.view().game.cards).forEach((c, j) => t.submit('g/place', { key: 'c:' + c.card.cid, x: e.x, y: e.y + j, fog: true }));
      const said = populate(t, t.view().game, window.__pd, Math.random, rolls); if (/^Place at/.test(said)) { i--; if (++n.empty > 60) break; continue; } const m = M.loadLocal(t), a = (m.feats || []).filter(f => f.foe).length, b = Object.keys(m.staged || {}).filter(k => k[0] === 'm').length; if (a) n.calm++; if (b) n.foes++; if (a && b) n.both++; if ((m.feats || []).some(f => f.trade === 'inn')) n.inn++; } return n; });
  const on = await lay(); expect(on.calm).toBeGreaterThanOrEqual(9); expect(on.calm + on.foes).toBe(16); expect(on.both).toBe(0); await page.evaluate(() => window.__pdTable.submit('g/allowset', { patrons: 'foes' })); expect((await lay()).calm).toBe(0); expect(on.inn).toBeGreaterThan(12);
});
test('Full auto: a party of bots spends its time among them and moves on, without a fight nobody wanted', async ({ app, page }) => {
  test.setTimeout(90000); await tavern(app, page, true); await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'ludicrous' })); await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'free'; });
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'free' && e.idle >= 6; }, null, { timeout: 60000 }); expect(await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'm'))).toBe(false);
});
