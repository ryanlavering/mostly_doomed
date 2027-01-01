// MD-253 (owner, 2026-12-31): "we should definitely add familiars, tamable wild, farm, and wild animals to the game." Step 1: farm and wild animals in the places. Neutral, like the guests of a tavern: hens scatter, deer run, a boar warns first.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { plainFeat, featPart } from '../src/map/features.js';
import { BEASTS, HOMES, ODDS, inWords } from '../src/map/beasts.js';
import { herdFor, awayFrom } from '../src/map/herd.js';
import { foePic } from '../src/map/tokenpic.js';
import { PLACES } from '../src/map/scenetables.js';
import { HOUSE } from '../src/table/allow.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { lineText } from '../src/table/events.js';
import { mulberry32 } from '../src/rand.js';

const field = (w = 16, h = 12) => ({ ...makeMap(w, h), entries: [{ x: 0, y: 5 }], secret: [] }), bear = names => names[0];
test('@quick every animal has words, a home, a picture, and a creature of the monster list if it can fight; every home is a place', () => {
  expect(Object.keys(HOMES).sort()).toEqual(PLACES.map(p => p.id).sort()); const housed = new Set(Object.values(HOMES).flat()); expect([...housed].filter(b => !BEASTS[b])).toEqual([]);
  for (const [id, b] of Object.entries(BEASTS)) { expect(housed.has(id), id).toBe(true); expect(foePic(b.pic || id, 'tiny'), id).toMatch(/^tiny\/./); for (const w of [...b.looks, b.won, ...(b.warns || [])]) expect(w.length, w).toBeLessThanOrEqual(110); expect(inWords([{ name: b.name, beast: id }, { name: 'a well' }, { name: b.name, beast: id }])).toEqual([`two ${b.many}`, 'a well']); expect(b.many).toBeTruthy(); expect(!!b.kinds, id).toBe(b.way === 'warn'); if (b.kinds) expect(PACK_SRD51.monsters.some(m => b.kinds.includes(m.name)), id).toBe(true); }
});
test('@quick a herd is one sort, stands apart from everybody and together, and only in about as many places as it should', () => {
  const m = field(); let n = 0; const sorts = new Set();
  for (let i = 0; i < 400; i++) { const l = herdFor({ map: m, place: 'forest', out: true, rng: mulberry32(i + 1), taken: [{ x: 8, y: 5 }], near: { x: 0, y: 5 }, kindFor: bear }); if (!l.length) continue; n++; sorts.add(l[0].beast);
    expect(new Set(l.map(f => f.beast)).size).toBe(1); expect(new Set(l.map(f => f.x + ',' + f.y)).size).toBe(l.length); for (const f of l) { expect(Math.max(f.x, Math.abs(f.y - 5))).toBeGreaterThanOrEqual(4); expect(Math.max(Math.abs(f.x - 8), Math.abs(f.y - 5))).toBeGreaterThanOrEqual(2); expect(!!f.foe).toBe(BEASTS[f.beast].way === 'warn'); } }
  expect(n / 400).toBeGreaterThan(ODDS.out - .1); expect(n / 400).toBeLessThan(ODDS.out + .1); expect([...sorts].sort()).toEqual(['badger', 'bear', 'boar', 'deer', 'owl']);
  for (let i = 0; i < 100; i++) for (const o of [{ stop: true, kindFor: bear }, {}]) expect(herdFor({ map: m, place: 'forest', out: true, rng: mulberry32(i + 1), ...o }).some(f => f.kind)).toBe(false);   // nobody who warns where nobody wants a fight, nor one the party could not bear
  expect(herdFor({ map: m, place: 'forest', out: true, rng: () => 0, room: 0 })).toEqual([]);
});
test('@quick what is public of one: what it is and whether it has run; the rest stays in the record', () => {
  const m = makeMap(16, 12), f = herdFor({ map: field(), place: 'swamp', out: true, rng: (l => () => l.length ? l.shift() : .5)([0, .9]), kindFor: bear })[0]; expect(f).toMatchObject({ beast: 'boar', kind: 'Boar', foe: { crew: 30, temper: 2 } });
  expect(Object.keys(plainFeat({ ...f, ran: true }, m)).sort()).toEqual(['beast', 'id', 'kind', 'name', 'ran', 'text', 'who', 'x', 'y']); expect(featPart({ feats: [f] }, m).feats[0]).toEqual(f); expect(plainFeat({ ...f, beast: 'constructor' }, m).beast).toBeUndefined();
});
test('@quick out of the way: farther from whoever comes, by a way it can walk, only over ground that is known; in a corner it stays', () => {
  const m = makeMap(9, 5), to = awayFrom(m, { x: 4, y: 2 }, [{ x: 3, y: 2, sz: 1 }], [], 3); expect(to.x).toBe(7); expect(to.path[0]).toEqual([4, 2]); expect(to.path.at(-1)).toEqual([to.x, to.y]);
  const dark = { ...m, cells: m.cells.map((c, i) => i % 9 > 5 ? 'u' : c) }; expect(awayFrom(dark, { x: 4, y: 2 }, [{ x: 3, y: 2, sz: 1 }], [], 3).x).toBe(5); expect(awayFrom(makeMap(9, 1), { x: 8, y: 0 }, [{ x: 7, y: 0, sz: 1 }], [], 3)).toBeNull();
});

let seq = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq, id: a + ':' + seq }, { host: 'dm', players: [] });
const one = (beast, id, x, y, more = {}) => ({ id, x, y, who: true, beast, name: BEASTS[beast].name, text: BEASTS[beast].looks[0], dc: BEASTS[beast].dc, hides: { text: BEASTS[beast].won }, ...(BEASTS[beast].kinds ? { kind: BEASTS[beast].kinds[0], foe: { crew: 30, temper: 2 } } : {}), ...more });
async function place(name, beasts, cls = 'Fighter') {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; const M = await import('../src/map/mappane.js'), H = await import('../src/table/herd.js'), B = await import('../src/table/brawl.js'), { setHost } = await import('../src/table/host.js');
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(20, 9)), label: name }); g = { ...g, cards: { a: { seat: true, bot: true, card: { cid: 'a', name: 'Ann', cls, level: 3, hp: { cur: 20, max: 20 }, speed: 30, conds: [] } } } }; g = red(red(g, 'g/place', { key: 'c:a', x: 1, y: 4 }), 'g/enc', {});
  const pd = { bag: { characters: [], init: { round: 1, turn: 0, rows: [] } }, save() {}, monsterPool: () => PACK_SRD51.monsters, monsterInfo: n => ({ ...PACK_SRD51.monsters.find(m => m.name === n), mods: {} }), alignment: () => '' }, t = { meta: { roomId: name }, view: () => ({ game: g, me: 'dm', host: 'dm', players: [] }), submit: (k, d) => { const n = red(g, k, d); if (n === g) return false; g = n; return true; } };
  if (setHost) setHost(pd); M.putRawLocal(t, JSON.stringify({ enc: encode(makeMap(20, 9)), unrevealed: [], secret: [], label: name, feats: beasts })); t.submit('g/feats', { list: beasts });
  return { t, M, g: () => g, set: n => { g = n; }, go: (x, y) => { g = red(g, 'g/place', { key: 'c:a', x, y }); }, tick: () => H.tickHerd(t, g), crowd: (rng = () => .5) => B.tickPatrons(t, g, pd, rng), rec: () => M.loadLocal(t).feats || [], said: () => lineText(g.events.at(-1), () => 'Ann') };
}
test('@quick hens scatter when somebody is next to them, and say so once; the DM\'s record goes with them, and nobody starts a fight', async () => {
  const w = await place('yard', [one('hen', 'b1', 8, 4), one('hen', 'b2', 9, 4)]); expect(w.tick()).toBe(false); w.go(6, 4); expect(w.tick()).toBe(false); w.go(7, 4); expect(w.tick()).toBe(true); const at = w.g().feats.map(f => [f.x, f.y]); expect(at[0]).not.toEqual([8, 4]); expect(w.said()).toMatch(/^Ann comes close, and the hen gets out of the way/); expect(w.rec().map(f => [f.x, f.y])).toEqual(at); expect(w.tick()).toBe(false);
  const n = w.g().events.length, f = w.g().feats[0]; w.go(f.x - 1, f.y); w.tick(); expect(w.g().events.length - n).toBeLessThanOrEqual(1); expect(w.g().feats).toHaveLength(2); expect(w.g().enc.phase).toBe('free'); expect(w.M.patronsOf(w.t)).toEqual([]);
  expect(red(w.g(), 'g/herd', { moves: [{ id: 'b1', x: 1, y: 1 }] }, 'p')).toBe(w.g()); expect(red(w.g(), 'g/herd', { moves: [{ id: 'b1', x: 99, y: 1 }], gone: ['zz'] })).toBe(w.g());
});
test('@quick a deer runs, and the second time it is gone for good; a druid does not frighten it; when a fight breaks out it is off at once', async () => {
  const w = await place('wood', [one('deer', 'b1', 8, 4)]); w.go(5, 4); expect(w.tick()).toBe(true); const f = w.g().feats[0]; expect(f).toMatchObject({ ran: true }); expect(f.x).toBeGreaterThan(11); expect(w.said()).toContain('the deer runs off'); w.go(f.x - 3, f.y); expect(w.tick()).toBe(true); expect(w.g().feats).toEqual([]); expect(w.rec()).toEqual([]); expect(w.said()).toMatch(/The deer has had enough of company, and is gone/);
  const d = await place('grove', [one('deer', 'b1', 8, 4)], 'Druid'); d.go(7, 4); expect(d.tick()).toBe(false);
  const x = await place('glade', [one('deer', 'b1', 15, 4), one('goat', 'b2', 12, 4)]); x.set({ ...x.g(), enc: { ...x.g().enc, phase: 'combat' } }); expect(x.tick()).toBe(true); expect(x.g().feats.map(q => q.beast)).toEqual(['goat']); expect(x.said()).toContain('wants nothing to do with this');
});
test('@quick winning one over is Animal Handling: then it stays (with the house rule on it comes along, below); a boar warns first, calms down when won over, and charges whoever comes again', async () => {
  const { lookSkill } = await import('../src/table/feats.js'), ask = (w, total) => { w.t.submit('g/allowset', { pets: 'off' }); expect(w.t.submit('g/featlook', { id: 'b1', key: 'c:a', total })).toBe(true); w.M.settleFeats(w.t, w.g()); };
  let w = await place('pen', [one('hen', 'b1', 2, 4)]); expect(lookSkill(w.g(), w.g().feats[0])).toBe('animal handling'); ask(w, 12); expect(w.g().feats[0].told).toBe(BEASTS.hen.won); expect(w.said()).toContain('wins over the hen'); expect(w.g().events.at(-1).say.t).toBe('Bawk?'); expect(w.tick()).toBe(false);
  w = await place('pen2', [one('goat', 'b1', 2, 4)]); ask(w, 3); expect(w.g().feats[0].told).toBeUndefined(); expect(w.said()).toContain('It is not interested.');
  w = await place('wild', [one('boar', 'b1', 8, 4)]); w.go(6, 4); expect(w.crowd()).toBe(true); expect(w.g().feats[0].wary).toBe(true); expect(w.said()).toMatch(/^Ann comes close to the boar\. It /); expect(w.g().enc.phase).toBe('free'); expect(JSON.stringify(w.g())).not.toMatch(/temper|crew/);
  w.go(2, 4); w.crowd(); w.go(6, 4); expect(w.crowd(() => .01)).toBe(true); expect(w.g().feats).toEqual([]); expect(w.g().pos['m:Boar 1']).toMatchObject({ x: 8, y: 4 }); expect(w.g().enc.phase).toBe('rolling');
  w = await place('calm', [one('boar', 'b1', 2, 4)]); ask(w, 15); w.go(4, 4); w.crowd(() => 0); w.go(2, 3); expect(w.crowd(() => 0)).toBe(false); expect(w.g().enc.phase).toBe('free');
});

test('on a phone: hens have their picture and no bar; a tap offers to win one over and no fight; the house rule turns them off', async ({ app, page }) => {
  test.setTimeout(90000); expect(Object.keys(HOUSE.beasts.opts)).toEqual(['on', 'off']);
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const list = [one('hen', 'b1', 5, 4), one('hen', 'b2', 7, 3), one('goat', 'b3', 4, 7), one('boar', 'b4', 10, 8), one('deer', 'b5', 11, 2), one('bear', 'b6', 12, 10), one('mule', 'b7', 8, 10)];
  await page.evaluate(async list => { const M = await import('/src/map/mappane.js'), { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; M.setSight(true); for (const c of Object.values(t.view().game.cards)) t.submit('g/autoplay', { cid: c.card.cid, on: false }); M.loadMapRecord(t, { enc: encode(makeMap(14, 12)), name: 'Yard', unrevealed: [], secret: [], entries: [{ x: 1, y: 4, name: 'In' }] }); M.hideInScene(t, { feats: list }); t.emit('state'); }, list);
  await until(page, () => (window.__pdTable.view().game.map || {}).label === 'Yard'); await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 3 - i, y: 6 })); t.submit('g/enc', {}); }); await until(page, () => (window.__pdTable.view().game.feats || []).length === 7);
  const cv = page.locator('#tabledrawer canvas[data-map]'); await page.waitForTimeout(400); expect(await cv.evaluate(c => c.dataset.bars || '')).not.toMatch(/m:/); const r = await cv.boundingBox(); await page.mouse.click(r.x + 4.5 * r.width / 14, r.y + 7.5 * r.height / 12);
  const win = page.getByRole('button', { name: 'Win it over' }).first(); await expect(win).toBeVisible(); await expect(page.getByRole('button', { name: 'Start a fight' })).toHaveCount(0); await expect.poll(() => win.evaluate(b => b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/herd.png` });
  const lay = () => page.evaluate(async () => { const M = await import('/src/map/mappane.js'), { populate } = await import('/src/table/encpane.js'), { PLACES, rollAll } = await import('/src/map/scenetables.js'), { sceneMap } = await import('/src/map/scenemap.js'), t = window.__pdTable; let n = 0;
    for (let i = 0; i < 12; i++) { const rolls = { ...rollAll(), place: PLACES.findIndex(p => p.id === 'forest') + 1, trouble: 8, size: 6 }, rec = sceneMap(rolls, Math.random); M.loadMapRecord(t, rec); t.emit('state'); for (let n = 0; n < 200; n++) { await new Promise(r => setTimeout(r, 20)); const a = t.view().game.map, b = M.loadLocal(t); if (a && a.label === b.label && a.w === b.w && a.h === b.h) break; t.emit('state'); } const e = rec.entries[0]; Object.values(t.view().game.cards).forEach(c => t.submit('g/place', { key: 'c:' + c.card.cid, x: e.x, y: e.y, fog: true })); populate(t, t.view().game, window.__pd, Math.random, rolls); if ((M.loadLocal(t).feats || []).some(f => f.beast)) n++; } return n; });
  expect(await lay()).toBeGreaterThan(0); await page.evaluate(() => window.__pdTable.submit('g/allowset', { beasts: 'off' })); expect(await lay()).toBe(0);
});

// Step 2: animals that come along
const look = (w, total, id = 'b1') => { expect(w.t.submit('g/featlook', { id, key: 'c:a', total })).toBe(true); w.M.settleFeats(w.t, w.g()); };
const night = (w, d) => { expect(w.t.submit('g/rest', { kind: 'long' })).toBe(true); expect(w.t.submit('g/restans', { id: w.g().rest.id, cid: 'a', ok: true })).toBe(true); const P = w.g().pets[0]; return w.t.submit('g/pet', { act: 'night', id: P.id, ...d }); };
test('@quick an animal that is won over goes with its hero, one for each, and is gone from the place and the DM\'s record; one that is for sale stays', async () => {
  const w = await place('farm', [one('goat', 'b1', 2, 4), one('cat', 'b2', 1, 5), one('mule', 'b3', 2, 3, { cp: 800 })]); look(w, 15); expect(w.g().pets).toMatchObject([{ beast: 'goat', of: 'c:a', trust: 1 }]); expect(w.g().feats.map(f => f.id)).toEqual(['b2', 'b3']); expect(w.rec().map(f => f.id)).toEqual(['b2', 'b3']); expect(w.said()).toContain('Then it comes along.');
  look(w, 20, 'b2'); expect(w.g().pets).toHaveLength(1); expect(w.g().feats.find(f => f.id === 'b2').told).toBe(BEASTS.cat.won); expect(w.said()).not.toContain('comes along');
  const s = await place('sale', [one('mule', 'b1', 2, 4, { cp: 800 })]); look(s, 20); expect(s.g().pets).toBeUndefined(); expect(s.g().feats[0].told).toBe(BEASTS.mule.won);
  const off = await place('none', [one('goat', 'b1', 2, 4)]); off.t.submit('g/allowset', { pets: 'off' }); look(off, 20); expect(off.g().pets).toBeUndefined(); expect(off.g().feats).toHaveLength(1);
});
test('@quick after a long rest it is asked again: once a night, to trust 3 and a name; wild ones are harder; far too low and it leaves', async () => {
  const P = await import('../src/table/pets.js'); let w = await place('night', [one('goat', 'b1', 2, 4)]); look(w, 15); const id = () => w.g().pets[0].id; expect(w.t.submit('g/pet', { act: 'night', id: id(), total: 20 })).toBe(false);
  expect(night(w, { total: 9 })).toBe(true); expect(w.g().pets[0].trust).toBe(2); expect(w.t.submit('g/pet', { act: 'night', id: id(), total: 20 })).toBe(false); expect(P.petHelps(w.g(), 'c:a', 'm:Rat 1', true)).toBeNull();
  expect(night(w, { total: 6 })).toBe(true); expect(w.g().pets[0].trust).toBe(2); expect(w.said()).toContain('still thinking it over'); expect(night(w, { total: 12, name: 'Turnip' })).toBe(true); expect(w.g().pets[0]).toMatchObject({ trust: 3, name: 'Turnip' }); expect(w.said()).toContain('its name is Turnip'); expect(P.petWords(w.g(), 'c:a')).toMatch(/^Turnip, a goat: has advantage once a fight/);
  w = await place('wild night', [one('raven', 'b1', 2, 4)]); look(w, 15); expect(P.petDc(w.g().pets[0])).toBe(BEASTS.raven.dc + 2); night(w, { total: BEASTS.raven.dc }); expect(w.g().pets[0].trust).toBe(1); night(w, { total: 9 }); expect(w.g().pets).toEqual([]); expect(w.said()).toContain('gone its own way');
});
test('@quick its hero goes down: it runs off hurt and is back after a long rest; the hard rule may kill it; a dead hero\'s animal goes to somebody else, or its own way', async () => {
  const { tickPets } = await import('../src/table/petrun.js'), down = (w, st) => w.set({ ...w.g(), dying: st ? { 'c:a': { s: 0, f: 0, st } } : {} }), P = await import('../src/table/pets.js');
  let w = await place('hurt', [one('dog', 'b1', 2, 4)]); look(w, 15); expect(tickPets(w.t, w.g())).toBe(false); down(w, 'dying'); expect(tickPets(w.t, w.g())).toBe(true); expect(w.g().pets[0].away).toBe(true); expect(w.said()).toContain('The dog is hurt, and runs off'); expect(tickPets(w.t, w.g())).toBe(false);
  down(w, ''); w.t.submit('g/rest', { kind: 'long' }); w.t.submit('g/restans', { id: w.g().rest.id, cid: 'a', ok: true }); expect(tickPets(w.t, w.g())).toBe(true); expect(w.g().pets[0].away).toBeUndefined(); expect(w.g().pets[0].trust).toBe(1); expect(w.said()).toContain('The dog is back'); expect(tickPets(w.t, w.g())).toBe(false);
  w.set({ ...w.g(), cards: { ...w.g().cards, b: { seat: true, bot: true, card: { ...w.g().cards.a.card, cid: 'b', name: 'Bo' } } } }); down(w, 'dead'); tickPets(w.t, w.g()); expect(tickPets(w.t, w.g())).toBe(true); expect(w.g().pets[0].of).toBe('c:b');
  w.set({ ...w.g(), dying: { ...w.g().dying, 'c:b': { s: 0, f: 3, st: 'dead' } } }); tickPets(w.t, w.g()); tickPets(w.t, w.g()); expect(w.g().pets).toEqual([]);
  w = await place('hard', [one('dog', 'b1', 2, 4)]); w.t.submit('g/allowset', { pets: 'hard' }); look(w, 15); down(w, 'dying'); tickPets(w.t, w.g(), { rng: () => .1 }); expect(w.g().pets).toEqual([]); expect(w.said()).toContain('is dead'); expect(P.cleanPets([{ id: 'x', beast: 'nope', of: 'c:a' }, { id: 'y', beast: 'cat', of: 'c:a', trust: 9 }, { id: 'z', beast: 'cat', of: 'c:a' }])).toEqual([{ id: 'y', beast: 'cat', of: 'c:a', trust: 3 }]);
});
test('@quick what it is good for: help once a fight on a foe beside its hero, a mule takes one of the fallen; bought at a stop it is theirs at once', async () => {
  const { edges, usesUp } = await import('../src/table/stance.js'), { dragOf } = await import('../src/table/npc.js'), w = await place('stop', [one('dog', 'b1', 2, 4, { cp: 2500 })]);
  expect(w.t.submit('g/petbuy', { id: 'b1', key: 'c:a', cp: 1, name: 'Soot' })).toBe(false); w.go(5, 4); expect(w.t.submit('g/petbuy', { id: 'b1', key: 'c:a', cp: 2500, name: 'Soot' })).toBe(false); w.go(1, 4); expect(red(w.g(), 'g/petbuy', { id: 'b1', key: 'c:a', cp: 2500, name: 'Soot' }, 'p')).toBe(w.g());
  expect(w.t.submit('g/petbuy', { id: 'b1', key: 'c:a', cp: 2500, name: 'Soot' })).toBe(true); expect(w.g().pets).toMatchObject([{ beast: 'dog', trust: 3, name: 'Soot' }]); expect(w.g().feats).toEqual([]);
  const fight = { ...w.g(), combats: 1, pos: { 'c:a': { x: 1, y: 4, sz: 1, reach: 5 }, 'm:Rat 1': { x: 2, y: 4, sz: 1, reach: 5 }, 'm:Rat 2': { x: 9, y: 4, sz: 1, reach: 5 } }, enc: { phase: 'combat', round: 1, turn: 0, order: ['c:a', 'm:Rat 1', 'm:Rat 2'], init: {}, acts: {}, stance: {}, queue: [] } };
  expect(edges(fight, 'c:a', 'm:Rat 1').adv).toContain('Soot helps'); expect(edges(fight, 'c:a', 'm:Rat 2').adv).toEqual([]); expect(usesUp(fight, 'c:a', 'm:Rat 1')).toBe(true); const after = red(fight, 'g/struck', { key: 'c:a', target: 'm:Rat 1' }); expect(edges(after, 'c:a', 'm:Rat 1').adv).toEqual([]); expect(edges({ ...after, combats: 2 }, 'c:a', 'm:Rat 1').adv).toContain('Soot helps');
  const load = { ...w.g(), carry: { 'c:z': 'c:a' } }; expect(dragOf(load, 'c:a')).toBe(2); expect(dragOf({ ...load, pets: [{ ...load.pets[0], beast: 'mule' }] }, 'c:a')).toBe(1); expect(dragOf({ ...load, carry: { 'c:z': 'c:a', 'c:y': 'c:a' }, pets: [{ ...load.pets[0], beast: 'mule' }] }, 'c:a')).toBe(2);
});
for (const width of [320, 390]) test(`at ${width} px: a dog for sale is bought with a tap, costs its price, and sits at the corner of the token; Undo gives the coins and the dog back`, async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async list => { const M = await import('/src/map/mappane.js'), { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; M.setSight(true); for (const c of Object.values(t.view().game.cards)) { t.submit('g/autoplay', { cid: c.card.cid, on: false }); window.__pd.payCoins(c.card.cid, -5000); } M.loadMapRecord(t, { enc: encode(makeMap(10, 9)), name: 'Stop', unrevealed: [], secret: [], entries: [{ x: 1, y: 4, name: 'In' }] }); M.hideInScene(t, { feats: list }); t.emit('state'); }, [one('dog', 'b1', 5, 4, { cp: 2500 })]);
  await until(page, () => (window.__pdTable.view().game.map || {}).label === 'Stop'); await page.evaluate(() => { const t = window.__pdTable, c = Object.values(t.view().game.cards)[0]; t.submit('g/place', { key: 'c:' + c.card.cid, x: 4, y: 4 }); t.submit('g/enc', {}); }); await until(page, () => (window.__pdTable.view().game.feats || []).length === 1);
  const purse = () => page.evaluate(() => window.__pd.purseOf(Object.values(window.__pdTable.view().game.cards)[0].card.cid).cp), had = await purse(), cv = page.locator('#tabledrawer canvas[data-map]'); await page.waitForTimeout(400); const r = await cv.boundingBox(); await page.mouse.click(r.x + 5.5 * r.width / 10, r.y + 4.5 * r.height / 9);
  const buy = page.getByRole('button', { name: 'Buy it, 25 gp' }).first(); await expect(buy).toBeVisible(); await expect.poll(() => buy.evaluate(b => b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pet-buy-${width}.png` }); await buy.click();
  await until(page, () => (window.__pdTable.view().game.pets || []).length === 1); await expect.poll(purse).toBe(had - 2500); await expect.poll(() => cv.evaluate(c => c.dataset.pets)).toMatch(/^c:/); expect(await page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable).feats || [])).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pet-${width}.png` });
  await page.getByRole('button', { name: 'Undo' }).first().click(); await until(page, () => !(window.__pdTable.view().game.pets || []).length && (window.__pdTable.view().game.feats || []).length === 1); await expect.poll(purse).toBe(had);
});
