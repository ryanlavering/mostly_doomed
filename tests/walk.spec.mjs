// PD-455: tokens walk their path and wind up their blows; PD-456: the class badge. The pure parts first, then one bot's turn watched on the board.
import { test, expect } from './helpers/app.mjs';
import { openTable, until, seatMine, createMap } from './helpers/table.mjs';
import { walkMs, walkAt, strikeAt, impactAt, strikeEnd, noteWalk, MOVE_MS } from '../src/map/walk.js';
import { badgeFor, roundBadge } from '../src/map/classbadge.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';

const row = n => Array.from({ length: n + 1 }, (_, i) => [i, 0]);

test('@quick a full move takes about three seconds, a short one its share, a dash is quicker per square, the pace scales it', () => {
  expect(walkMs(row(6), { spd: 30 })).toBe(MOVE_MS); expect(walkMs(row(2), { spd: 30 })).toBe(1000); expect(walkMs(row(5), { spd: 25 })).toBe(3000);
  expect(walkMs(row(6), { spd: 30, dash: true })).toBe(1800); expect([.5, 1, 1.5].map(k => walkMs(row(6), { k }))).toEqual([1500, 3000, 4500]);
});

test('@quick a walk passes through the squares of its path with eased ends and a hop, and jumps a gap', () => {
  const path = [[0, 0], [1, 0], [2, 1], [2, 2]], at = ms => walkAt(path, ms, 3000);
  expect([at(0).x, at(0).y]).toEqual([0, 0]); expect(at(3000)).toMatchObject({ x: 2, y: 2, done: true });
  let was = at(0), hop = 0; for (let ms = 50; ms <= 3000; ms += 50) { const p = at(ms); expect(Math.hypot(p.x - was.x, p.y - was.y)).toBeLessThan(.25); hop = Math.max(hop, p.lift); was = p; }
  expect(hop).toBeGreaterThan(.1); expect(at(150).x).toBeLessThan(.15);   // eased away from the start
  const gap = [[0, 0], [1, 0], [5, 0], [6, 0]]; for (let ms = 0; ms <= 3000; ms += 20) { const x = walkAt(gap, ms, 3000).x; expect(x > 1.0001 && x < 4.9999).toBe(false); }
});

test('@quick a strike shakes and builds, holds while the dice roll, then lunges at the foe (a bow kicks back)', () => {
  const s = { start: 0, land: 800, k: 1, dir: [1, 0] }, amp = (from, to) => { let m = 0; for (let t = from; t < to; t += 5) m = Math.max(m, Math.abs(strikeAt(s, t).dx)); return m; };
  expect(amp(0, 150)).toBeLessThan(amp(600, 800)); expect(amp(600, 800)).toBeLessThanOrEqual(.061); expect(strikeAt(s, 780).glow).toBeGreaterThan(.8);
  expect(impactAt(s)).toBe(975); expect(strikeAt(s, 975).lx).toBeCloseTo(.33, 2); expect(strikeAt(s, strikeEnd(s))).toBeNull();
  expect(strikeAt({ ...s, far: true }, 975).lx).toBeCloseTo(-.15, 2);
  const dice = { ...s, land: null }; expect(strikeAt(dice, 9000).phase).toBe('shake'); expect(impactAt(dice)).toBe(Infinity);
});

test('@quick the public record of a walk carries no square of a monster in the players\' dark, and strikes only between seen tokens', () => {
  let n = 0; const ctx = { host: 'dm', isActive: () => true }, red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, ctx);
  const m = makeMap(12, 3); for (const x of [4, 5]) for (let y = 0; y < 3; y++) setKind(m, x, y, 'u');
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(m) });
  g = red(g, 'g/seat', { bot: true, card: { cid: 'a', name: 'A', speed: 25 } }); g = red(g, 'g/place', { key: 'c:a', x: 0, y: 0 }); g = red(g, 'g/place', { key: 'm:Orc', x: 2, y: 1 });
  expect(g.walks).toBeUndefined(); expect(game.reduce(g, { k: 'g/strike', d: { key: 'm:Ghost', target: 'c:a' }, a: 'dm', s: 99 }, ctx)).toBe(g);
  const path = [3, 4, 5, 6, 7].map(x => ({ x, y: 1 }));
  const moved = red(g, 'g/move', { key: 'm:Orc', from: { x: 2, y: 1 }, path });
  const w = noteWalk(g, 1, 'm:Orc', g.pos['m:Orc'], path).at(-1);
  expect(w.path).toEqual([[2, 1], [3, 1], [6, 1], [7, 1]]); for (const [x] of w.path) expect([4, 5]).not.toContain(x);
  if (moved.walks) expect(moved.walks.at(-1).path.some(([x]) => x === 4 || x === 5)).toBe(false);
  const own = red(g, 'g/move', { key: 'c:a', from: { x: 0, y: 0 }, path: [{ x: 1, y: 0 }] }); expect(own.walks.at(-1)).toMatchObject({ key: 'c:a', path: [[0, 0], [1, 0]], spd: 25 });
  expect(red(own, 'g/move', { key: 'c:a', path: [{ x: 1, y: 2 }], forced: true }).walks).toBe(own.walks);   // put there by the DM: no walk
  const hit = red(g, 'g/strike', { key: 'm:Orc', target: 'c:a', far: true, total: 17 }); expect(hit.strikes.at(-1)).toEqual({ n: expect.any(Number), key: 'm:Orc', target: 'c:a', far: true });
});

test('@quick the badge: a class for a character, the skull for the dead, none on a small token or a monster', () => {
  const g = { cards: { p: { card: { cid: 'a', cls: 'Wizard' } } }, dying: {} };
  expect([badgeFor(g, 'c:a', 40), badgeFor(g, 'c:a', 20), badgeFor(g, 'm:Orc', 40), badgeFor({ ...g, dying: { 'c:a': { st: 'dead' } } }, 'c:a', 40)]).toEqual(['wizard', '', '', 'skull']);
  for (const a of [-Math.PI / 2, 0, Math.PI, Math.PI * 1.5]) { const d = Math.atan2(Math.sin(roundBadge(a) + Math.PI / 4), Math.cos(roundBadge(a) + Math.PI / 4)); expect(Math.abs(d)).toBeGreaterThan(.49); }
});

test('a bot walks square by square to its foe, shakes and lunges only after it has arrived', async ({ app, page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brom'); o.edit(id, { class: 'Fighter', level: 3, hp: { max: 28, cur: 28 }, ac: 17 }); });
  await openTable(page);
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready);
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '1'); localStorage.setItem('md.table.botdice', '0'); localStorage.setItem('md.table.motion', '1'); localStorage.setItem('md.table.automon', '1'); });
  await seatMine(page);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.bot));
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.bot).card.cid);
  await page.evaluate(() => {
    window.__seen = []; const note = () => { const c = document.querySelector('#tabledrawer canvas[data-map]'); if (c && c.dataset.moving) window.__seen.push({ t: performance.now(), m: c.dataset.moving }); };
    new MutationObserver(note).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-moving'] });
  });
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 }); t.submit('g/place', { key: 'm:Goblin', x: 6, y: 2 }); t.submit('g/mode', { pace: 'normal' }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.locator('#tabledrawer canvas[data-map]').scrollIntoViewIfNeeded();
  // whoever wins initiative walks first
  await page.waitForFunction(() => window.__seen.some(s => / (lunge|recoil) /.test(s.m)), null, { timeout: 25000 });
  await page.screenshot({ path: 'test-results/shots/pd455-lunge.png' });
  const seen = await page.evaluate(() => window.__seen), who = seen[0].m.split(' ')[0];
  const of = (...phases) => seen.flatMap(s => s.m.split('; ').map(x => x.split(' ')).filter(x => x[0] === who && phases.includes(x[1])).map(x => ({ t: s.t, x: +x[2].split(',')[0] })));
  const walk = of('walk'), shake = of('shake'), lunge = of('lunge', 'recoil');
  expect(walk.filter(p => Math.abs(p.x - Math.round(p.x)) > .1).length, 'drawn between squares').toBeGreaterThan(3);
  expect(shake.length).toBeGreaterThan(3); expect(shake[0].t).toBeGreaterThan(walk.at(-1).t); expect(lunge[0].t).toBeGreaterThan(shake[0].t);
  expect(lunge[0].t - walk[0].t, 'about the length of a turn').toBeLessThan(6500);
  await expect.poll(() => page.evaluate(() => document.querySelector('#tabledrawer canvas[data-map]').dataset.moving || '')).toBe('');
  // a device that joins or reloads plays nothing old; what happens after it looked is played, and a forced move cuts it short
  expect(await page.evaluate(async () => {
    const mo = await import('/src/map/motion.js'), t = { meta: { roomId: 'elsewhere' }, view: () => ({ ready: true }) }, p = { x: 3, y: 0, sz: 1 }, g = { pos: { 'c:z': p }, walks: [{ n: 5, key: 'c:z', path: [[0, 0], [1, 0], [2, 0], [3, 0]], spd: 30 }] };
    mo.note(t, g); const joined = mo.look('c:z', p).moving;
    g.walks = [...g.walks, { n: 9, key: 'c:z', path: [[0, 0], [1, 0], [2, 0], [3, 0]], spd: 30 }]; mo.note(t, g); const after = mo.look('c:z', p);
    return [joined, after.moving, after.x < 3, mo.look('c:z', { x: 6, y: 0, sz: 1 }).x];
  })).toEqual([false, true, true, 6]);
});

/* ---- MD-250: a slow device ---- */
test('@quick MD-250: the clock of what is seen starts a walk from where it stood, skips no more than a tenth of a second at a time, and never holds a walk back by more than a second', async () => {
  const { heldClock, GAP_MS, FIRST_MS, HOLD_MOST } = await import('../src/map/motion.js'); let real = 5000; const c = heldClock(() => real);
  real += 700; expect(c.at()).toBe(5700);   // nothing moves: the wall's time
  const t0 = c.begin(); real += 500; expect(c.at() - t0).toBe(FIRST_MS); c.tick(); expect(c.at() - t0).toBe(FIRST_MS);   // half a second of work before the first picture
  real += 16; c.tick(); expect(c.at() - t0).toBe(FIRST_MS + 16);   // a quick picture: as long as it took
  const t1 = c.at(); real += 300; expect(c.at() - t1).toBe(GAP_MS);
  c.tick(); const t2 = c.at(); let last = t2; for (let i = 0; i < 20; i++) { real += 400; c.tick(); expect(c.at()).toBeGreaterThan(last); last = c.at(); }
  expect(real - 5700 - (last - t0)).toBe(HOLD_MOST);   // slow all the time: no slow motion for ever
  const t4 = c.begin(.1); real += 2000; expect(Math.round(c.at() - t4)).toBe(2000 - HOLD_MOST / 10);   // at Ludicrous hardly at all
  c.rest(); const t3 = c.at(); real += 5000; expect(c.at() - t3).toBe(5000);
});
test('MD-250: the device is busy for half a second when a walk begins: the token sets off from its square all the same, and gets there', async ({ app, page }) => {
  await page.addInitScript(() => localStorage.setItem('md.table.motion', '1')); await app.open({ query: 'tablenet=loopback' });
  const xs = await page.evaluate(async () => {
    const mo = await import('/src/map/motion.js'), t = { meta: { roomId: 'busy' }, view: () => ({ ready: true }), emit() {} }, p = { x: 5, y: 0, sz: 1 }, g = { pos: { 'c:z': p }, walks: [] }, out = [], cv = document.createElement('canvas'); document.body.append(cv);
    mo.note(t, g); g.walks = [{ n: 1, key: 'c:z', path: [0, 1, 2, 3, 4, 5].map(x => [x, 0]), spd: 30 }]; mo.note(t, g); const draw = () => out.push(mo.look('c:z', p).x); draw(); mo.animate(cv, draw);
    const till = performance.now() + 600; while (performance.now() < till); await new Promise(r => setTimeout(r, 4500)); return out; });
  expect(xs[0]).toBeLessThan(.05); expect(xs[1], 'first picture after the work').toBeLessThan(.2); expect(xs.at(-1)).toBe(5); expect(xs.every((x, i) => !i || x >= xs[i - 1]), 'never back').toBe(true);
});
