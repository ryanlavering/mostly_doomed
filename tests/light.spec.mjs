// MD-102: light and darkness: what sheds light, who sees in the dark, and what that does to a fight.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { edges as attackEdges } from '../src/table/stance.js';
import { playTurn, strikesLight } from '../src/table/botrun.js';
import { isDark, lampsOn, seesIn, whoLights, blindHere } from '../src/table/lamps.js';
import { encode } from '../src/map/grid.js';
import { moodOf, PLACES } from '../src/map/scenetables.js';
import { litCells, seesInDark, allSeeInDark, seesToken } from '../src/map/light.js';
import { LAMPS, darkvision, monsterSight, carriesLight, edges } from '../src/rulesets/5e/light.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';

const room = (w, h, walls = []) => ({ w, h, cells: Array.from({ length: w * h }, (_, i) => walls.includes((i % w) + ',' + Math.floor(i / w)) ? 's' : 'o') });
test('@quick MD-102: a torch lights 20 ft brightly and 20 ft dimly, and a wall stops it', () => {
  const m = room(30, 9), l = litCells(m, [{ x: 10, y: 4, bright: 4, dim: 4 }]); expect([l.get('10,4'), l.get('14,4'), l.get('15,4'), l.get('18,4'), l.get('19,4')]).toEqual([2, 2, 1, 1, undefined]);
  const wall = room(30, 9, Array.from({ length: 9 }, (_, y) => '12,' + y)), w = litCells(wall, [{ x: 10, y: 4, bright: 4, dim: 4 }]); expect([w.has('12,4'), w.has('13,4')]).toEqual([true, false]);
});
test('@quick MD-102: in the dark one sees what is lit, what darkvision reaches, and what one can touch', () => {
  const m = room(40, 5), none = new Map(), man = { x: 5, y: 2 }, dwarf = { x: 5, y: 2, dv: 12 };
  expect([...seesInDark(m, man, none).keys()].length).toBe(9); expect(seesInDark(m, dwarf, none).get('17,2')).toBe('dark'); expect(seesInDark(m, dwarf, none).has('18,2')).toBe(false);
  const far = litCells(m, [{ x: 15, y: 2, bright: 1, dim: 1 }]), s = seesInDark(m, man, far); expect([s.get('15,2'), s.has('10,2')]).toEqual(['lit', false]);   // a light far off is seen, the way to it is not
  expect(allSeeInDark(m, [man, dwarf], far).get('14,2')).toBe('lit'); expect(allSeeInDark(m, [man, dwarf], far).get('9,2')).toBe('dark');
  expect(seesToken(m, man, { x: 8, y: 2 }, [])).toBe(false); expect(seesToken(m, man, { x: 6, y: 2, sz: 2 }, [])).toBe(true);
  const rough = room(24, 14, ['8,3', '8,4', '8,5', '12,9', '13,9', '4,8']), lamps = [{ x: 10, y: 6, bright: 4, dim: 4 }]; for (const v of [{ x: 3, y: 6 }, { x: 14, y: 11, dv: 6 }, { x: 5, y: 9, sz: 2, dv: 2 }]) { const all = seesInDark(rough, v, litCells(rough, lamps)); for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) expect(seesToken(rough, v, { x, y }, lamps), `${x},${y}`).toBe(all.has(x + ',' + y)); }   // the short way and the long way agree
});
test('@quick MD-102: who sees in the dark, by the rules', () => {
  expect([['Human'], ['Halfling'], ['Dragonborn'], ['Mountain Dwarf'], ['Half-Elf'], ['Half-Orc'], ['Tiefling'], ['Rock Gnome'], ['Drow']].map(([species]) => darkvision({ species }))).toEqual([0, 0, 0, 60, 60, 60, 60, 60, 120]);
  expect(darkvision({ species: 'Human', features: ['Darkvision'] })).toBe(60); expect(darkvision({ species: 'Human', items: ['Goggles of Night'] })).toBe(60);
  const at = n => { const m = PACK_SRD51.monsters.find(x => x.name === n); expect(m, n).toBeTruthy(); return monsterSight(m.name, m.type); };
  expect(Object.fromEntries(['Goblin', 'Orc', 'Kobold', 'Bandit', 'Cultist', 'Lizardfolk', 'Wolf', 'Brown Bear', 'Giant Rat', 'Giant Spider', 'Skeleton', 'Ogre', 'Hill Giant', 'Adult Red Dragon', 'Duergar', 'Grimlock'].map(n => [n, at(n)])))
    .toEqual({ Goblin: 60, Orc: 60, Kobold: 60, Bandit: 0, Cultist: 0, Lizardfolk: 0, Wolf: 0, 'Brown Bear': 0, 'Giant Rat': 60, 'Giant Spider': 60, Skeleton: 60, Ogre: 60, 'Hill Giant': 0, 'Adult Red Dragon': 120, Duergar: 120, Grimlock: 30 });
  expect(monsterSight('Goblin 3', 'humanoid (goblinoid)')).toBe(60); expect([carriesLight('humanoid (any race)', 0), carriesLight('beast', 0), carriesLight('humanoid (orc)', 60)]).toEqual([true, false, false]);
  expect(LAMPS.light.hand).toBeFalsy(); expect(LAMPS.torch).toMatchObject({ bright: 20, dim: 20, lasts: 3600, hand: true });
  expect(edges({ me: 'Vex', it: 'Goblin', sees: false, seen: true })).toEqual({ adv: [], dis: ['Vex cannot see Goblin in the dark'] }); expect(edges({ me: 'Vex', it: 'Bat', sees: true, seen: true })).toEqual({ adv: [], dis: [] });
});

const ctx = { host: 'dm', members: ['dm', 'p'] }; let seq = 0;
const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq }, ctx);
const mood = { far: 12, time: 'noon', sky: 'clear', dark: true };
function cave(o = {}) {
  let g = game.init(); for (const [cid, dv] of [['man', 0], ['dwarf', 60]]) g = red(g, 'g/seat', { bot: true, card: { cid, name: cid, hp: { cur: 9, max: 9 }, speed: 30, dv } });
  g = red(g, 'g/map', { enc: encode(room(30, 7)), label: 'Cave', mood, ...o }); g = red(g, 'g/clock', { time: 'noon' });
  g = red(g, 'g/place', { key: 'c:man', x: 4, y: 3 }); g = red(g, 'g/place', { key: 'c:dwarf', x: 4, y: 4 }); return red(g, 'g/place', { key: 'm:Goblin', x: 10, y: 3, dv: 60 });
}
test('@quick MD-102: caves, mines, sewers, crypts and cellars are dark, and nothing else', () => {
  expect(PLACES.filter(p => p.dark).map(p => p.id).sort()).toEqual(['cave', 'cellar', 'crypt', 'mine', 'sewer']); const at = id => PLACES.findIndex(p => p.id === id) + 1;
  expect(moodOf({ place: at('cave'), time: 1, weather: 1 }).dark).toBe(true); expect(moodOf({ place: at('tavern'), time: 1, weather: 1 }).dark).toBeUndefined();
  const g = cave(); expect(isDark(g)).toBe(true); expect(isDark(red(g, 'g/allowset', { dark: 'off' }))).toBe(false); expect(isDark({ ...g, rules: 'toy' })).toBe(false);
});
test('@quick MD-102: in the dark, who cannot see is hindered and who is not seen is helped; a torch ends both, for an hour', () => {
  let g = cave(); const why = (a, b) => { const e = attackEdges(g, a, b); return [e.adv.length, e.dis.length]; };
  expect([seesIn(g, 'c:man', 'm:Goblin'), seesIn(g, 'c:dwarf', 'm:Goblin'), seesIn(g, 'm:Goblin', 'c:man')]).toEqual([false, true, true]);
  expect(why('c:man', 'm:Goblin')).toEqual([0, 1]); expect(why('m:Goblin', 'c:man')).toEqual([1, 0]); expect(why('c:dwarf', 'm:Goblin')).toEqual([0, 0]); expect(blindHere(g, 'c:man')).toBe(true);
  expect(red(g, 'g/lamp', { key: 'c:man', kind: 'sun' })).toBe(g); expect(red(g, 'g/lamp', { key: 'c:man', kind: 'torch' }, 'p')).toBe(g); expect(red(g, 'g/lamp', { key: 'm:Goblin', kind: 'torch' })).toBe(g);
  g = red(g, 'g/lamp', { key: 'c:dwarf', kind: 'torch' }); expect(g.lamps['c:dwarf'].kind).toBe('torch'); expect(g.events.at(-1).w).toBe('lights a torch'); expect(why('c:man', 'm:Goblin')).toEqual([0, 0]); expect(why('m:Goblin', 'c:man')).toEqual([0, 0]);
  const late = red({ ...g, clock: { ...g.clock, t: g.clock.t + 3601 } }, 'g/elog', { text: 'x' }); expect(late.lamps).toEqual({}); expect(late.events.some(e => e.w === 'light burns out')).toBe(true); expect(red(g, 'g/lamp', { key: 'c:dwarf' }).lamps).toEqual({});
});
test('@quick MD-102: a bandit brings a torch; in a fight, making light is the action', () => {
  let g = cave(); g = red(g, 'g/place', { key: 'm:Bandit', x: 20, y: 3, dv: 0, lamp: 'torch' }); expect(lampsOn(g).length).toBe(1); expect(seesIn(g, 'c:man', 'm:Bandit')).toBe(true); expect(seesIn(g, 'c:man', 'm:Goblin')).toBe(false);
  g = red(g, 'g/enc', { start: true }); g = red(g, 'g/init', { rolls: [{ key: 'c:man', total: 20 }, { key: 'c:dwarf', total: 10 }, { key: 'm:Goblin', total: 5 }, { key: 'm:Bandit', total: 2 }] }); expect(g.enc.phase).toBe('combat');
  expect(red(g, 'g/lamp', { key: 'c:dwarf', kind: 'torch' })).toBe(g); const h = red(g, 'g/lamp', { key: 'c:man', kind: 'torch' }); expect(h.enc.acts['c:man'].action).toBe(true); expect(red(h, 'g/lamp', { key: 'c:man', kind: 'belt' })).toBe(h);
});
test('@quick MD-119: a bot that can see no enemy lights a torch with its free hand before it fights, and only then', () => {
  const pd = (o = {}) => ({ bag: { characters: ['man', 'dwarf'].map(id => ({ id, name: id, hp: { cur: 9, max: 9 }, items: [], spells: o.spells || [] })) }, attacksOf: () => [{ key: 'a', label: 'Sword', reach: 5, bonus: 3 }], handsOf: () => o.hands || [], save() {} });
  const full = { hands: [{ id: 'g', name: 'Greatsword', kind: 'weapon', state: 'held', hands: 2, two: true }, { id: 's', name: 'Shield', kind: 'shield', state: 'held' }] };
  const start = (g, first = 'c:man') => red(red(g, 'g/enc', { start: true }), 'g/init', { rolls: Object.keys(g.pos).map(key => ({ key, total: key === first ? 20 : 5 })) });
  const g = start(cave()); expect(strikesLight(g, 'c:man', pd())).toBe('torch'); expect(strikesLight(g, 'c:man', pd({ spells: [{ name: 'Light' }] }))).toBe('light'); expect(strikesLight(g, 'c:man', pd(full)), 'both hands full').toBe('');
  expect(strikesLight(g, 'c:dwarf', pd()), 'sees in the dark').toBe(''); expect(strikesLight(start(red(cave(), 'g/place', { key: 'm:Goblin', x: 5, y: 3, dv: 60 })), 'c:man', pd()), 'a foe within reach is felt').toBe(''); expect(strikesLight(start(red(cave(), 'g/place', { key: 'm:Bandit', x: 20, y: 3, dv: 0, lamp: 'torch' })), 'c:man', pd()), 'a foe with a light is seen').toBe('');
  expect(strikesLight(start(red(cave(), 'g/lamp', { key: 'c:dwarf', kind: 'torch' })), 'c:man', pd()), 'a friend has one').toBe('');
  let now = g; const sent = [], t = { meta: { roomId: 'x' }, view: () => ({ me: 'dm', host: 'dm', game: now }), emit() {}, submit: (k, d) => { const n = red(now, k, d); if (n === now) return false; sent.push(k); now = n; return true; } };
  playTurn(t, now, 'c:man', pd()); expect(now.lamps['c:man'].kind).toBe('torch'); expect(sent).toEqual(['g/lamp', 'g/endturn']); expect(now.enc.order[now.enc.turn]).not.toBe('c:man'); expect(now.pos['c:man']).toMatchObject({ x: 4, y: 3 });
});
test('@quick MD-102: one good light for the party: the spell first, then a free hand, then a lamp on the belt; none when all see in the dark', () => {
  const g = cave(), any = () => true, has = o => k => ({ spell: () => !!(o[k] || {}).spell, hand: !!(o[k] || {}).hand });
  expect(whoLights(g, any, has({ 'c:man': { hand: true }, 'c:dwarf': { spell: true } }))).toEqual({ key: 'c:dwarf', kind: 'light' }); expect(whoLights(g, any, has({ 'c:dwarf': { hand: true } }))).toEqual({ key: 'c:dwarf', kind: 'torch' }); expect(whoLights(g, any, has({}))).toEqual({ key: 'c:man', kind: 'belt' });
  expect(whoLights(red(g, 'g/lamp', { key: 'c:dwarf', kind: 'torch' }), any, has({ 'c:man': { hand: true } }))).toBe(null); expect(whoLights(red(g, 'g/lamp', { key: 'c:man', kind: 'belt' }), any, has({}))).toBe(null); expect(whoLights(g, () => false, has({ 'c:man': { hand: true } }))).toBe(null);
  const all = red(g, 'g/seat', { bot: true, card: { cid: 'man', name: 'man', hp: { cur: 9, max: 9 }, speed: 30, dv: 60 } }); expect(whoLights(all, any, has({ 'c:man': { hand: true } }))).toBe(null);
});

test('MD-102: a cave: a bot lights the way, the map shows the circle and the blue night, nothing hidden goes out, and it can be switched off', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page);
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const o = window.__pd.charOps; o.list().forEach((c, i) => o.edit(c.id, { species: i ? 'Dwarf' : 'Human', items: [], spells: [] })); window.__pd.save(); });
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).map(c => c.card.dv || 0).sort().join() === '0,60', null, { timeout: 8000 });
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), place: T.PLACES.findIndex(p => p.id === 'cave') + 1, size: 2 }); t.emit('state'); });
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.mood && g.map.mood.dark && Object.values(g.lamps).some(l => l.kind === 'torch'); }, null, { timeout: 12000 });
  const cv = page.locator('#tabledrawer canvas[data-map]'); await expect(cv).toHaveAttribute('data-light', /lit [1-9]\d* dark \d+ touch \d+ lamps 1/); await page.waitForTimeout(600); await page.screenshot({ path: 'test-results/shots/cave-dm.png' });
  await page.evaluate(() => { localStorage.setItem('md.table.eyes.' + window.__pdTable.meta.roomId, 'party'); window.__pdTable.emit('state'); }); await page.waitForTimeout(600); await page.screenshot({ path: 'test-results/shots/cave-party.png' });
  const seen = await page.evaluate(async () => { const L = await import('/src/table/lamps.js'), t = window.__pdTable, g = t.view().game, now = L.darkView(g, g.map, L.partyOn(g)); let known = 0; g.map.cells.forEach(c => { if (c !== 'u') known++; }); return { known, now: now.size }; }); expect(seen.known).toBeGreaterThan(8); expect(seen.known).toBeLessThanOrEqual(seen.now + 2);
  /* MD-107: the DM sees the place, the party what any of them sees, one character only what that one sees */
  const r = await page.evaluate(async () => {
    const t = window.__pdTable, L = await import('/src/table/lamps.js'), wait = ms => new Promise(r => setTimeout(r, ms)), g0 = t.view().game, by = d => 'c:' + Object.values(g0.cards).find(c => !!c.card.dv === d).card.cid, dwarf = by(true), man = by(false);
    for (const key of Object.keys(g0.lamps)) t.submit('g/lamp', { key }); const only = (g, key) => new Set(L.darkView(g, g.map, L.partyOn(g).filter(p => p.key === key)).keys());
    const g = t.view().game, a = only(g, dwarf), b = only(g, man), taken = new Set(Object.values(g.pos).map(p => p.x + ',' + p.y)), spot = [...a].filter(c => !b.has(c) && !taken.has(c) && !(g.map.ways || []).some(w => Math.max(Math.abs(w.x - +c.split(',')[0]), Math.abs(w.y - +c.split(',')[1])) <= 2) && g.map.cells[+c.split(',')[1] * g.map.w + +c.split(',')[0]] === 'o'), [sx, sy] = spot[0].split(',').map(Number), [mx, my] = spot.at(-1).split(',').map(Number);
    t.submit('g/place', { key: 'm:Goblin', x: mx, y: my }); const dark = g.map.cells.findIndex(k => k === 'u'), un = [dark % g.map.w, Math.floor(dark / g.map.w)], out = { spots: spot.length };
    for (const [name, v] of [['dm', 'dm'], ['party', 'party'], ['dwarf', dwarf.slice(2)], ['man', man.slice(2)]]) { localStorage.setItem('md.table.eyes.' + t.meta.roomId, v); t.emit('state'); await wait(350); const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / +c.dataset.w, lum = (x, y) => { const d = c.getContext('2d').getImageData(x * C, y * C, C, C).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n / (d.length / 4); }, rgb = (x, y) => { const d = c.getContext('2d').getImageData(x * C, y * C, C, C).data, n = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) n[i % 4] += d[i]; return n.map(v => v / (d.length / 4)); };
      out[name] = { rgb: rgb(sx, sy), spot: lum(sx, sy), unseen: lum(...un), foe: lum(mx, my), light: c.dataset.light, bars: c.dataset.bars, url: c.toDataURL() }; }
    return out; });
  const { writeFileSync } = await import('node:fs'); for (const n of ['dm', 'party', 'dwarf', 'man']) { writeFileSync(`test-results/shots/view-${n}.png`, Buffer.from(r[n].url.split(',')[1], 'base64')); delete r[n].url; }
  expect(r.spots).toBeGreaterThan(2); expect(r.dm.spot).toBeGreaterThan(r.party.spot); expect(r.dm.unseen).toBeGreaterThan(r.party.unseen); expect(r.dwarf.spot).toBeCloseTo(r.party.spot, 0); expect(r.man.spot).toBeLessThan(r.party.spot * .7); expect(r.man.light).toMatch(/dark 0 /); expect(r.dwarf.light).not.toMatch(/dark 0 /);
  const [red, green, blue] = r.dwarf.rgb; expect(blue).toBeGreaterThan(green * 1.15); expect(green).toBeLessThan(red * 1.6); expect(blue).toBeGreaterThan(55);   // owner, 2026-12-26: day for night, not a night vision device
  expect(r.party.foe).toBeGreaterThan(r.man.foe * 2.5); expect(r.dwarf.foe).toBeCloseTo(r.party.foe, 0); expect(r.man.bars).not.toContain('Goblin');
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { ...window.__pdTable.view().game.allow, dark: 'off' })); await expect(cv).not.toHaveAttribute('data-light', /./);
});
test('MD-120: from a light outward each square is a little darker and bluer than the last: no ring of another colour', async ({ app, page }) => {
  await page.setViewportSize({ width: 1100, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { species: 'Dwarf', items: [] }); window.__pd.save(); }); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => c.card.dv === 60), null, { timeout: 8000 });
  for (const kind of ['light', 'torch']) {
    const r = await page.evaluate(async kind => {
      const { encode } = await import('/src/map/grid.js'), t = window.__pdTable, key = 'c:' + Object.values(t.view().game.cards)[0].card.cid, wait = ms => new Promise(f => setTimeout(f, ms)); if (t.view().game.map) t.submit('g/leave', {}); for (const k of Object.keys(t.view().game.lamps || {})) t.submit('g/lamp', { key: k });
      t.submit('g/map', { enc: encode({ w: 24, h: 9, cells: Array(24 * 9).fill('o') }), label: 'Cave', mood: { far: 12, time: 'noon', sky: 'clear', dark: true } }); t.submit('g/place', { key, x: 2, y: 4 }); t.submit('g/lamp', { key, kind }); localStorage.setItem('md.table.eyes.' + t.meta.roomId, 'party'); t.emit('state'); await wait(600);
      const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / +c.dataset.w, row = []; for (let x = 4; x < 14; x++) { const d = c.getContext('2d').getImageData(Math.ceil(x * C) + 2, Math.ceil(4 * C) + 2, C - 4, C - 4).data, n = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) n[i % 4] += d[i] / (d.length / 4); row.push(n); } return { row, light: c.dataset.light, url: c.toDataURL() }; }, kind);
    const fs = await import('node:fs'); fs.mkdirSync('test-results/shots', { recursive: true }); fs.writeFileSync(`test-results/shots/fade-${kind}.png`, Buffer.from(r.url.split(',')[1], 'base64')); expect(r.light).toMatch(/lamps 1/);
    const sum = r.row.map(n => n[0] + n[1] + n[2]), blue = r.row.map((n, i) => (n[2] - n[0]) / sum[i]);
    for (let i = 1; i < sum.length; i++) { expect(sum[i], `${kind}: brightness ${sum.map(Math.round)}`).toBeLessThan(sum[i - 1] + 6); expect(blue[i], `${kind}: blue ${blue.map(v => v.toFixed(2))}`).toBeGreaterThan(blue[i - 1] - .02); }
  }
});

test('owner, 2026-12-26: four torches in a heap light a square no brighter than one, and the tops of walls stay in the night', async ({ app, page }) => {
  await page.setViewportSize({ width: 1100, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'));
  for (let i = 0; i < 4; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const r = await page.evaluate(async () => {
    const { encode } = await import('/src/map/grid.js'), t = window.__pdTable, wait = ms => new Promise(f => setTimeout(f, ms)), keys = Object.values(t.view().game.cards).map(c => 'c:' + c.card.cid), cells = Array(24 * 9).fill('o'); for (let i = 0; i < 24; i++) cells[i] = cells[24 * 8 + i] = 's';
    t.submit('g/map', { enc: encode({ w: 24, h: 9, cells }), label: 'Cave', mood: { far: 12, time: 'noon', sky: 'clear', dark: true } }); keys.forEach((key, i) => t.submit('g/place', { key, x: 2 + i % 2, y: 4 + (i >> 1) })); localStorage.setItem('md.table.eyes.' + t.meta.roomId, 'party'); t.emit('state');
    const see = () => { const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / +c.dataset.w, sum = (x, y) => { const d = c.getContext('2d').getImageData(Math.ceil(x * C) + 2, Math.ceil(y * C) + 2, C - 4, C - 4).data, n = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) n[i % 4] += d[i] / (d.length / 4); return n; }; return { floor: sum(4, 4), wall: sum(4, 0), light: c.dataset.light, url: c.toDataURL() }; };
    t.submit('g/lamp', { key: keys[1], kind: 'torch' }); await wait(700); const one = see(); keys.forEach(key => { if (key !== keys[1]) t.submit('g/lamp', { key, kind: 'torch' }); }); await wait(700); return { one, four: see() }; });
  const fs = await import('node:fs'); fs.mkdirSync('test-results/shots', { recursive: true }); for (const k of ['one', 'four']) fs.writeFileSync(`test-results/shots/torches-${k}.png`, Buffer.from(r[k].url.split(',')[1], 'base64'));
  expect(r.one.light).toMatch(/lamps 1/); expect(r.four.light).toMatch(/lamps 4/); r.four.floor.forEach((v, i) => expect(Math.abs(v - r.one.floor[i]), `${r.one.floor.map(Math.round)} then ${r.four.floor.map(Math.round)}`).toBeLessThan(6));
  expect(r.four.floor[0]).toBeGreaterThan(r.four.floor[2]); expect(r.four.wall[2]).toBeGreaterThan(r.four.wall[0]);   // the floor is warm, the wall's top blue
});
