// MD-198: what flies from the attacker to the target: six looks, the badge waits for it, nothing of a monster in the dark is told.
import { test, expect } from './helpers/app.mjs';
import { justMe, createMap } from './helpers/table.mjs';
import { LOOKS, lookOf, lookOfSpell, shotOf, cleanShot, flyMs, shotAt, drawShot } from '../src/map/shots.js';
import { impactAt, strikeEnd } from '../src/map/walk.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';

test('@quick MD-198: each kind of attack has its look; a blow from close by has none', () => {
  const far = (label, more = {}) => lookOf({ label, ranged: true, reach: 5, ...more }, 40), thrown = label => lookOf({ label, thrown: true, reach: 5 }, 20);
  expect(['Longbow', 'Shortbow attack', 'Tail Spike'].map(n => far(n))).toEqual(['arrow', 'arrow', 'arrow']); expect(['Light crossbow', 'Hand Crossbow attack', 'Blowgun'].map(n => far(n))).toEqual(['bolt', 'bolt', 'bolt']);
  expect(['Dagger', 'Handaxe attack', 'Light hammer'].map(thrown)).toEqual(['blade', 'blade', 'blade']); expect(['Javelin', 'Spear'].map(thrown)).toEqual(['arrow', 'arrow']); expect([far('Rock'), far('Sling'), far('Spit Poison')]).toEqual(['stone', 'stone', 'stone']);
  expect(far('Fire Bolt spell attack', { spell: true, type: 'fire' })).toBe('ray'); expect(lookOf({ label: 'Spiritual Weapon', spell: true, reach: 999 }, 30)).toBe('blade');
  expect([lookOf({ label: 'Dagger', thrown: true, reach: 5 }, 5), lookOf({ label: 'Glaive', reach: 10 }, 10), lookOf({ label: 'Inflict Wounds', spell: true, reach: 5 }, 5), lookOf(null, 30)]).toEqual(['', '', '', '']);
  expect(shotOf({ label: 'Fire Bolt', spell: true, ranged: true, type: 'fire' }, 30)).toEqual({ look: 'ray', tint: 'fire' }); expect(shotOf({ label: 'Longbow', ranged: true, type: 'piercing' }, 30)).toEqual({ look: 'arrow' });
  expect([lookOfSpell({ range: 60, cond: 'paralyzed' }), lookOfSpell({ range: 60, dmg: '1d4', type: 'psychic' }), lookOfSpell({ range: 150, dmg: '8d6', type: 'fire' }), lookOfSpell({ range: 0, dmg: '8d8', type: 'cold' })]).toEqual([{ look: 'hex' }, { look: 'hex' }, { look: 'ray', tint: 'fire' }, {}]);
});
test('@quick MD-198: it starts at the attacker and ends at the target, a miss goes wide; the number waits for it; every look can be drawn', () => {
  for (const look of LOOKS) {
    const s = { look, from: [0, 0], to: [8, 0] }; expect(shotAt(s, 0)).toMatchObject({ x: 0 }); const e = shotAt(s, 1); expect([e.x, Math.abs(e.y) < 1e-6]).toEqual([8, true]); expect(Math.abs(shotAt({ ...s, miss: true }, 1).y)).toBeGreaterThan(.4);
    expect(flyMs(look, 1)).toBeGreaterThanOrEqual(140); expect(flyMs(look, 60)).toBeLessThanOrEqual(520);
    let n = 0; const x = new Proxy({}, { get: (o, k) => k in o ? o[k] : (...a) => { n += a.length ? a.filter(v => typeof v === 'number' && !Number.isFinite(v)).length * 1000 + 1 : 1; }, set: (o, k, v) => { o[k] = v; return true; } }); for (const u of [0, .5, .99, 1, 1.5]) drawShot(x, s, u, 24); expect(n).toBeGreaterThan(10); expect(n).toBeLessThan(1000);
  }
  expect(flyMs('bolt', 8)).toBeLessThan(flyMs('arrow', 8)); const s = { start: 0, land: 800, k: 1, fly: 400 }; expect(impactAt(s)).toBe(1200); expect(strikeEnd(s)).toBeGreaterThan(1200);
});
test('@quick MD-198: the table tells the look and nothing else, and not where a monster stands in the dark', () => {
  const ctx = { host: 'dm', isActive: () => true }; let n = 0, g = { ...game.init(), dm: 'dm' }; const red = (k, d) => { g = game.reduce(g, { k, d, a: 'dm', s: ++n }, ctx); return g; };
  red('g/map', { enc: encode(makeMap(12, 6)), label: 'T' }); red('g/seat', { bot: true, card: { cid: 'a', name: 'Ada', cls: 'Wizard', level: 5, hp: { cur: 9, max: 9 } } }); red('g/place', { key: 'c:a', x: 1, y: 1 }); red('g/place', { key: 'm:Orc', x: 7, y: 1 });
  red('g/strike', { key: 'c:a', target: 'm:Orc', far: true, look: 'arrow', tint: '<b>', total: 17 }); expect(g.strikes.at(-1)).toEqual({ n: expect.any(Number), key: 'c:a', target: 'm:Orc', far: true, look: 'arrow' });
  red('g/strike', { key: 'c:a', target: 'm:Orc', far: true, look: 'laser' }); expect(g.strikes.at(-1).look).toBeUndefined();
  const n0 = g.strikes.length; red('g/tpl', { shape: 'sphere', x: 7, y: 2, dir: 0, size: 20, by: 'c:a', spell: 'Fireball', save: 'dex', dc: 14, dmg: '8d6', type: 'fire', half: true, look: 'ray', tint: 'fire' }); expect(g.strikes.at(-1)).toMatchObject({ key: 'c:a', look: 'ray', tint: 'fire', to: { x: 7, y: 2 }, hits: ['m:Orc'] }); expect(g.strikes).toHaveLength(n0 + 1);
  red('g/tpl', { shape: 'sphere', x: 7, y: 2, dir: 0, size: 5, by: 'c:a', spell: 'Burst', save: 'dex', dc: 14 }); expect(g.strikes, 'no look: nothing flies').toHaveLength(n0 + 1);
  expect(cleanShot({ look: 'hex', tint: 'psychic', secret: 1 })).toEqual({ look: 'hex', tint: 'psychic' });
  const m = makeMap(12, 6); m.cells = m.cells.map((c, i) => i % 12 > 5 ? 'u' : c); g = { ...g, map: { ...g.map, cells: m.cells } }; const n1 = g.strikes.length; red('g/tpl', { shape: 'sphere', x: 1, y: 1, dir: 0, size: 5, by: 'm:Orc', on: 'c:a', spell: 'Hold Person', save: 'wis', dc: 11, cond: 'paralyzed', look: 'hex' }); expect(g.strikes).toHaveLength(n1);
});
test('MD-198: on the board an arrow, a bolt, a knife, a stone, a ray and a hex are seen in flight, and the badge comes after', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const seen = await page.evaluate(async looks => {
    localStorage.setItem('md.table.motion', '1'); localStorage.setItem('md.table.automon', '0'); const t = window.__pdTable, mo = await import('/src/map/motion.js'); t.submit('g/seat', { bot: false, card: { cid: 'a', name: 'Ada', cls: 'Ranger', level: 5, hp: { cur: 9, max: 9 } } });
    t.submit('g/place', { key: 'c:a', x: 1, y: 2 }); t.submit('g/place', { key: 'm:Orc', x: 8, y: 2 }); t.emit('state'); await new Promise(f => setTimeout(f, 300)); const out = {};
    for (const look of looks) {
      t.submit('g/strike', { key: 'c:a', target: 'm:Orc', far: true, look, ...(look === 'ray' ? { tint: 'fire' } : {}) }); t.emit('state'); const t0 = performance.now(), wait = mo.newsIn(t, t.view().game, 'm:Orc'); let most = 0, n = 0;
      while (performance.now() - t0 < 1900) { await new Promise(requestAnimationFrame); const a = document.querySelector('.mapscroll canvas').dataset.air; if (a && a.startsWith(look)) { n++; most = Math.max(most, +a.split(' ')[1]); } } out[look] = [n > 2, most > 1, wait > 850];
    }
    return out;
  }, LOOKS);
  for (const look of LOOKS) expect(seen[look], look).toEqual([true, true, true]);
});
