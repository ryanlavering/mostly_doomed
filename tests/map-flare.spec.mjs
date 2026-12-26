// MD-105: a torch catches in steps, from dark through low red to its full light, and blinks now and then.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { STEPS, SOON, stepAt, blinkAt, lights } from '../src/map/flare.js';

const TOTAL = STEPS.reduce((n, s) => n + s[0], 0), warmth = t => { const [r, g] = [1, 3].map(i => parseInt(t.slice(i, i + 2), 16)); return r + g; };
test('@quick MD-105: a light sputters, goes out, and climbs from red to orange; then it burns as it always did', () => {
  expect(stepAt(-5).reach).toBe(0); expect(stepAt(0)).toMatchObject({ n: 0 }); expect(stepAt(STEPS[0][0]).reach).toBe(0); expect(stepAt(TOTAL)).toBe(null); expect(stepAt(-Infinity, true).reach).toBe(0); expect(stepAt(Infinity)).toBe(null);
  const lit = STEPS.filter(s => s[1]); expect(warmth(lit.at(-1)[2])).toBeGreaterThan(warmth(lit[0][2]) * 2); expect(lit.at(-1)[1]).toBeGreaterThan(.8); expect(TOTAL).toBeLessThan(2000); expect(Math.min(...STEPS.map(s => s[0]))).toBeGreaterThanOrEqual(150);   // steps one can see, not a fade
});
test('@quick MD-105: the blinks are few, short, the same on every look, and each torch has its own', () => {
  let changes = 0, was = 0, out = 0, bad = 0, most = 0; const N = 600000; for (let t = 0; t < N; t += 10) { const b = blinkAt('c:a', t); if (!(b.left > 0)) bad++; if (b.dip !== was) changes++; was = b.dip; if (b.dip) out += 10; }
  expect(changes / 2 / (N / 60000)).toBeGreaterThan(5); expect(changes / 2 / (N / 60000)).toBeLessThan(20); expect(out / N).toBeLessThan(.06);
  for (let t = 0; t < N; t += 1000) { let n = 0, w = 0; for (let u = t; u < t + 1000; u += 10) { const d = blinkAt('c:a', u).dip; if (d && !w) n++; w = d; } most = Math.max(most, n); } expect([bad, most <= 3]).toEqual([0, true]);   // never a strobe
  expect(blinkAt('c:a', 12345)).toEqual(blinkAt('c:a', 12345)); const at = k => Array.from({ length: 3000 }, (_, i) => blinkAt(k, i * 20).dip).join(''); expect(at('c:a')).not.toBe(at('c:b'));
});
test('@quick MD-105: only a torch being struck flares: not one carried into a new place, not after a reload, not a foe\'s, not with motion off', () => {
  const L = lights(), a = { key: 'c:a', kind: 'torch' }, see = (now, o = {}) => L.see({ room: 'r', board: 'one', lamps: [a], cells: () => ['1,1'], now, mode: 'full', ...o });
  expect(see(1000).rising).toBe(false);   // it was burning when the page opened
  expect(see(2000, { board: 'two', lamps: [], held: [a] }).rising).toBe(false); const s0 = see(2100, { board: 'two' }); expect(s0.rising).toBe(false); expect(s0.of.get('c:a').dip).toBeDefined();   // owner, 2026-12-26: a lit torch walks in full bright, and flickers; its bearer is put on the board a moment after the board is there
  see(3000, { board: 'three', lamps: [] }); let s = see(4000, { board: 'three' }); expect(s.rising).toBe(true); expect(s.of.get('c:a').reach).toBe(0); expect(see(4000 + SOON + 10, { board: 'three' }).of.get('c:a').n).toBe(0); expect(see(4000 + SOON + TOTAL + 5, { board: 'three' }).rising).toBe(false);   // burnt out during the rest, struck again in the new place
  s = see(9000, { board: 'three', lamps: [a, { key: 'c:b', kind: 'light' }, { key: 'm:Bandit', kind: 'torch' }] }); expect(s.of.get('c:b').reach).toBe(0); expect(s.of.get('m:Bandit').reach).toBeUndefined(); expect([...s.known]).toEqual(['1,1']);
  s = see(9000 + SOON + TOTAL + 5, { board: 'three', lamps: [a, { key: 'c:b', kind: 'light' }] }); expect(s.rising).toBe(false); expect(s.of.has('c:b')).toBe(false);   // a spell burns steadily
  for (const mode of ['off', 'still']) { const o = lights(), at = (now, board) => o.see({ room: 'r', board, lamps: [a], cells: () => [], now, mode }); at(1, 'x'); const r = at(2, 'y'); expect([r.rising, r.of.size, r.left]).toEqual([false, 0, Infinity]); }
});

test('MD-105: a cave opens dark, then the torch catches step by step; what it has not reached yet is black', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page);
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.eyes.' + window.__pdTable.meta.roomId, 'party'); }); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const o = window.__pd.charOps; o.list().forEach(c => o.edit(c.id, { species: 'Human', items: [], spells: [] })); window.__pd.save(); localStorage.setItem('md.table.motion', '1'); });
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  await page.evaluate(() => { const see = window.__flare = []; const look = () => { const c = document.querySelector('#tabledrawer canvas[data-map]'); if (c && c.dataset.light !== undefined) { const v = c.dataset.flare ?? (/lamps 0/.test(c.dataset.light) ? 'none' : 'full'); if (!see.length || see.at(-1).v !== v) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const C = c.width / +c.dataset.w, g = window.__pdTable.view().game, kinds = new Set(); if (v === '1') for (let j = Math.ceil(g.map.h / 2); j < g.map.h; j++) for (let i = 0; i < g.map.w; i++) kinds.add([...c.getContext('2d').getImageData(i * C, j * C, C, C).data].join().length + ':' + [0, C / 2 | 0].map(n => [...c.getContext('2d').getImageData(i * C + n, j * C + n, 1, 1).data].join()).join('|')); let warm = 0; for (let i = 0; i < d.length; i += 64) if (d[i] > d[i + 2] + 25 && d[i] > 60) warm++; see.push({ v, at: performance.now(), warm, kinds: kinds.size, url: c.toDataURL() }); } } requestAnimationFrame(look); }; look(); });
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), place: T.PLACES.findIndex(p => p.id === 'cave') + 1, size: 2 }); t.emit('state'); });
  await page.waitForFunction(() => window.__flare.some(x => x.v === '6') && window.__flare.at(-1).v === 'full', null, { timeout: 20000 });
  const all = await page.evaluate(() => window.__flare), seq = all.map(x => x.v), from = seq.indexOf('0');
  expect(seq[0]).toBe('none'); expect(all[from].at - all[0].at).toBeGreaterThan(1200); expect(seq.slice(from, from + 8)).toEqual(['0', '1', '2', '3', '4', '5', '6', 'full']);
  const w = n => all[from + n].warm; expect(w(1)).toBeLessThanOrEqual(w(0)); expect(w(3)).toBeGreaterThan(w(2)); expect(w(4)).toBeLessThan(w(3)); expect(w(6)).toBeGreaterThan(w(4));
  expect(all[from + 1].kinds, 'squares not lit yet look like squares not seen').toBe(1);
  const { mkdirSync, writeFileSync } = await import('node:fs'); mkdirSync('test-results/shots', { recursive: true }); [all[0], ...all.slice(from, from + 8)].forEach((x, i) => writeFileSync(`test-results/shots/flare-${i}.png`, Buffer.from(x.url.split(',')[1], 'base64')));
  /* a lit torch walks into the next cave: full bright from the first picture on */
  await page.evaluate(async () => { window.__flare.length = 0; const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), { timeOf } = await import('/src/table/clock.js'), t = window.__pdTable, now = timeOf(t.view().game.clock); S.beginScene(t, t.view().game, { ...T.rollAll(), place: T.PLACES.findIndex(p => p.id === 'cave') + 1, size: 3, time: T.tableOf('time').list.findIndex(x => x.id === now) + 1 }); t.emit('state'); });
  await page.waitForFunction(() => window.__flare.some(x => x.v === 'full'), null, { timeout: 15000 }); await page.waitForTimeout(1500); expect((await page.evaluate(() => window.__flare.map(x => x.v))).filter(v => /^-?\d/.test(v))).toEqual([]);
  /* done with the place, the torch burnt down in a rest: nobody lights another just to leave; something new to see, and one is lit */
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'free'; }, null, { timeout: 15000 });
  const tick = done => page.evaluate(async done => { const L = await import('/src/table/lamppane.js'), t = window.__pdTable, g = t.view().game, key = Object.keys(g.lamps)[0]; L.tickLamps(t, g); if (key) t.submit('g/lamp', { key }); const now = t.view().game, sent = []; await new Promise(r => setTimeout(r, 1600)); L.tickLamps({ ...t, emit() {}, submit: (k, d) => { sent.push(k); return true; } }, { ...now, lamps: {}, loot: [], enc: { ...now.enc, phase: 'free', idle: done ? 99 : 0 } }); return sent; }, done);
  expect(await tick(true)).toEqual([]); expect(await tick(false)).toEqual(['g/lamp']);
});
