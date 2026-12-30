// MD-208: people the party deals with speak in a bubble over them, and a coin is tossed for money bought with, sold for or found.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { coinOf, newMoments, sayMs } from '../src/table/moments.js';
import { cleanEvent, foundNumber } from '../src/table/events.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { writtenOn } from '../src/table/writing.js';
import { FEATURES } from '../src/map/features.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const world = () => { let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } }, 'pa'); return red(red(g, 'g/place', { key: 'c:a', x: 2, y: 3 }), 'g/enc', {}); };
const last = g => g.events.at(-1), WHO = { id: 'h1', x: 3, y: 3, who: true, name: 'Mira', text: 'A cook: muddy.' };

test('@quick MD-208: somebody talked to says it over their own square; with nothing to say, three dots; a thing does not speak', () => {
  const ask = red(red(world(), 'g/feats', { list: [WHO] }), 'g/featlook', { id: 'h1', key: 'c:a', total: 12 }, 'pa'), req = ask.feats[0].ask.id, tell = d => last(red(ask, 'g/feattold', { id: 'h1', req, ...d }));
  expect(tell({ text: 'They stole my bell!' }).say).toEqual({ x: 3, y: 3, by: 'Mira', t: 'They stole my bell!' }); expect(tell({}).say).toEqual({ x: 3, y: 3, by: 'Mira' }); expect(coinOf(tell({ text: 'Here.', loot: '20 gp' }))).toBe('gp'); expect(coinOf(tell({ text: 'He owed 400 gp.' }))).toBe('');
  const { who: _w, ...desk } = WHO, thing = red(red(world(), 'g/feats', { list: [desk] }), 'g/featlook', { id: 'h1', key: 'c:a', total: 12 }, 'pa'); expect(last(red(thing, 'g/feattold', { id: 'h1', req: thing.feats[0].ask.id, text: 'Dust.' })).say).toEqual({ x: 3, y: 3, by: 'Mira', t: 'Dust.', on: 'plaque' });   // MD-214
});

test('@quick MD-208: a trader has a word for every deal, and a freed captive for the rescuer, unless they are out cold', () => {
  const shop = { ...WHO, id: 'p2', trade: 'arms', wares: [{ name: 'Shield', type: 'shield', cp: 1000, q: 2 }] }, g = red(red(world(), 'g/feats', { list: [shop] }), 'g/trade', { id: 'p2', key: 'c:a', act: 'buy', name: 'Shield', cp: 1000 }, 'pa');
  expect(last(g).say).toMatchObject({ x: 3, y: 3, t: expect.stringMatching(/\w/) }); expect(coinOf(last(g))).toBe('gp');
  const free = awake => red(red(world(), 'g/loot', { id: 'k', x: 3, y: 4, kind: 'npc', label: 'Bo (bound captive)', awake }), 'g/take', { id: 'k', key: 'c:a' }, 'pa'); expect(last(free(true)).say).toEqual({ x: 3, y: 4, by: 'Bo', t: 'Thank you!' }); expect(free(true).found.at(-1)).toMatchObject({ x: 3, y: 4 }); expect(last(free(false)).say).toBeUndefined();
});

test('@quick MD-208: which lines are money, what is new, and only clean fields travel', () => {
  const e = (k, w, a = 'c:a') => ({ id: w, k, a, w }); expect([e('loot', 'searches Orc 1: 12 gp and a comb'), e('loot', 'takes a pouch of 1,040 sp'), e('loot', 'takes a gem worth 50 gp'), e('loot', 'sells A cup worth 40 gp to Bo for 20 gp'), e('loot', 'takes a rope'), e('talk', 'has 3 gp'), e('loot', 'x 3 gp', 'm:Orc 1')].map(coinOf)).toEqual(['gp', 'sp', '', 'gp', '', '', '']);
  const ev = [{ id: '1', k: 'talk', say: { x: 1, y: 1, t: 'a' } }, { id: '2', k: 'talk', say: { x: 1, y: 1, t: 'b' } }, e('loot', 'takes 5 gp')]; expect(newMoments(ev, null)).toEqual({ says: [], coins: [] }); expect(newMoments(ev, 'gone')).toEqual({ says: [], coins: [] }); expect(newMoments(ev, '1')).toEqual({ says: [{ x: 1, y: 1, t: 'b' }], coins: [{ key: 'c:a', metal: 'gp' }] });
  expect(cleanEvent({}, { k: 'talk', w: 'x', say: { x: 1, y: 2, t: 'DC 14 is high', hp: 3 } }).say).toEqual({ x: 1, y: 2, t: 'is high' }); expect(cleanEvent({}, { k: 'talk', w: 'x', say: { x: -1, y: 2 } }).say).toBeUndefined(); expect([sayMs(''), sayMs('x'.repeat(20)), sayMs('x'.repeat(200))]).toEqual([1800, 3700, 13600]); expect([sayMs('x'.repeat(20), .5), sayMs('x'.repeat(200), .15), sayMs('', .15)], 'MD-218: by the speed of the game').toEqual([1850, 2040, 600]);
});

for (const width of [390, 320]) test(`MD-208 on a ${width} px phone: a long clue is readable in its bubble, inside the map, and goes away; found coin is tossed`, async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, id = window.__pd.charOps.create('Wren'); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 1, hp: { max: 8, cur: 8 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/feats', { list: [{ id: 'h1', x: 0, y: 0, who: true, name: 'Mira', text: 'A cook.' }, { id: 'h2', x: 9, y: 6, who: true, name: 'Bo', text: 'A carter.' }] }); window.__cid = id; });
  await page.waitForTimeout(900);
  const LONG = 'I measured the river twice. Then somebody rubbed it out. What the Mapmaker draws comes true, and what is erased was never there.', say = (x, y, t) => page.evaluate(([x, y, t]) => window.__pdTable.submit('g/elog', { text: 'somebody speaks', ev: { k: 'talk', w: 'somebody speaks', say: { x, y, ...(t ? { t } : {}) } } }), [x, y, t]);
  const words = page.locator('.npcword'), measure = async () => { await page.waitForTimeout(700); return page.evaluate(() => { const m = document.querySelector('#tabledrawer .mapscroll').getBoundingClientRect(), b = document.querySelector('.npcword'), r = b.getBoundingClientRect(); return { in: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1, tip: (([p, c]) => { const q = p.getPointAtLength(0), n = p.getAttribute('d').match(/L([-\d.]+) ([-\d.]+)L/), o = p.closest('.npcsay').getBoundingClientRect(), W = +c.dataset.w, k = c.getBoundingClientRect(), C = k.width / W, [sx, sy] = p.closest('.npcsay').dataset.spot.split(',').map(Number); return { x: Math.floor((o.left + +n[1] - k.left) / C) - sx, y: Math.floor((o.top + +n[2] - k.top) / C) - sy, far: p.closest('.npcsay').querySelector('.npcword').getBoundingClientRect().bottom <= k.top + sy * C + 1 || p.closest('.npcsay').querySelector('.npcword').getBoundingClientRect().top >= k.top + (sy + 1) * C - 1 }; })([document.querySelector('.npctail path'), document.querySelector('#tabledrawer canvas[data-map]')]), w: r.width, px: parseFloat(getComputedStyle(b).fontSize), cut: b.scrollHeight > b.clientHeight + 1 }; }); };
  await say(0, 0, LONG); await say(9, 6, LONG); await say(9, 6);   // MD-210: three at once are heard one after another; a tap goes on to the next
  for (const spot of ['0,0', '9,6']) { await expect(page.locator(`.npcsay[data-spot="${spot}"]:not(.dots)`)).toHaveCount(1); await expect(words).toHaveCount(1); const r = await measure(); expect(r).toMatchObject({ in: true, cut: false, tip: { x: 0, y: 0, far: true } });   /* MD-212: the tail ends in the speaker's square, and the words leave it free */ expect(r.px).toBeGreaterThanOrEqual(14); expect(r.w).toBeGreaterThan(150); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/say-${width}-${spot[0]}.png` }); await words.click(); }
  await expect(page.locator('.npcsay.dots')).toHaveCount(1); await expect(words).toHaveCount(1);
  await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'loot', a: 'c:' + window.__cid, w: 'takes a pouch of 12 gp' } })); await expect(page.locator('.hpops .cointoss.gp')).toHaveCount(1); await page.waitForTimeout(350); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/toss-${width}.png` });
  await expect(page.locator('.cointoss')).toHaveCount(0); await expect(page.locator('.npcsay')).toHaveCount(0, { timeout: 12000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('@quick MD-222: money found while looking comes after the words; a price on a sign is no money; the log shows what was found', () => {
  const look = d => { const a = red(red(world(), 'g/feats', { list: [{ id: 'f1', x: 3, y: 3, name: 'an old well', text: 'Deep.' }] }), 'g/featlook', { id: 'f1', key: 'c:a', total: 12 }, 'pa'); return last(red(a, 'g/feattold', { id: 'f1', req: a.feats[0].ask.id, ...d })); };
  const e = look({ text: 'A bad year.', loot: 'a pouch of 65 gp' }), sign = look({ text: 'Bed: 3 gp a night.' }), m = newMoments([{ id: '0' }, e], '0');
  expect(m.coins).toEqual([]); expect(m.says).toEqual([expect.objectContaining({ to: 'c:a', coin: 'gp', on: 'plaque' })]); expect(foundNumber(e)).toEqual({ text: '+65 gp', tone: 'coin', say: '' });
  expect(coinOf(sign)).toBe(''); expect(foundNumber(sign)).toBe(null); expect(coinOf(look({ text: 'It is worth a look.', loot: '1,040 sp' }))).toBe('sp');
  expect(foundNumber({ k: 'loot', a: 'c:a', w: 'searches Orc 1: 12 gp and a comb' }).text).toBe('+12 gp'); expect(foundNumber({ k: 'loot', a: 'c:a', w: 'buys a Rope for 1 gp' })).toBe(null);
  const deal = { id: 'z', k: 'loot', a: 'c:a', w: 'buys a Rope from Bo for 1 gp', say: { x: 1, y: 1, t: 'Fine!' } }; expect(newMoments([{ id: '0' }, deal], '0')).toMatchObject({ says: [{ deal: true }], coins: [{ key: 'c:a', metal: 'gp' }] });
});

test('MD-222: a bot finds a pouch: it is in the purse; the note goes, a beat, the coin is tossed, and only then play goes on', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, id = window.__cid = window.__pd.charOps.create('Wren'); t.submit('g/seat', { bot: true, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 1, hp: { max: 8, cur: 8 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 4, y: 4 }); }); await page.waitForTimeout(900);
  const gold = () => page.evaluate(() => ((window.__pd.charOps.list().find(c => c.id === window.__cid) || {}).purse || {}).gp || 0), was = await gold();
  await page.evaluate(async () => { const { waits } = await import('/src/table/decide.js'), log = window.__seen = [], T0 = performance.now(); let old = ''; const tick = () => { const s = [document.querySelector('.npcword') && 'note', document.querySelector('.cointoss') && 'coin', waits(window.__pdTable) && 'waits'].filter(Boolean).join('+'); if (s !== old) { old = s; log.push([s, performance.now() - T0]); } requestAnimationFrame(tick); }; tick(); });
  // the look itself needs the DM's record; its answer is what counts here
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/feats', { set: true, list: [{ id: 'f1', x: 5, y: 4, name: 'an old well', text: 'Deep.' }] }); t.submit('g/enc', {}); t.submit('g/elog', { text: 'x', ev: { k: 'check', a: 'c:' + window.__cid, n: 11, w: 'looks over the old well: A bad year. There is also a pouch of 65 gp.', say: { x: 5, y: 4, by: 'An old well', t: 'A bad year. There is also a pouch of 65 gp.', on: 'plaque' } } }); });
  await expect(page.locator('.npcword')).toHaveCount(1); await page.waitForTimeout(400); expect(await page.locator('.cointoss').count()).toBe(0); await page.locator('.npcword').click(); await expect(page.locator('.cointoss.gp')).toHaveCount(1); await expect(page.locator('.cointoss')).toHaveCount(0);
  const seen = await page.evaluate(() => window.__seen), at = f => seen.findIndex(([s]) => f(s)), note = at(s => /note/.test(s)), coin = at(s => /coin/.test(s)); expect(note).toBeGreaterThanOrEqual(0); expect(seen.slice(note, coin).map(([s]) => s).filter(s => !/waits/.test(s)), JSON.stringify(seen)).toEqual([]);
  const bare = seen.findIndex(([s], i) => i > note && s === 'waits'); expect(bare).toBeGreaterThan(note); expect(bare).toBeLessThan(coin); expect(seen[coin][1] - seen[bare][1]).toBeGreaterThan(200); expect(seen[coin][0]).toContain('waits');
  await expect(page.locator('#tabledrawer .ev .n.coin').first()).toHaveText('+65 gp');
  await page.evaluate(() => window.__pdTable.submit('g/loot', { id: 'q', x: 4, y: 5, kind: 'loot', label: 'a pouch of 65 gp' })); await page.evaluate(() => window.__pdTable.submit('g/take', { id: 'q', key: 'c:' + window.__cid })); await expect.poll(gold).toBe(was + 65);
});

test('MD-210: nothing goes on by itself while somebody speaks; the end of the time or a tap lets it', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map); await page.waitForTimeout(900);
  const waits = () => page.evaluate(async () => (await import('/src/table/decide.js')).waits(window.__pdTable)), say = t => page.evaluate(t => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, ...(t ? { t } : {}) } } }), t);
  expect(await waits()).toBe(false); await say('The well is dry.'); await expect(page.locator('.npcword')).toHaveCount(1); expect(await waits()).toBe(true); await page.locator('.npcword').click(); await expect(page.locator('.npcword')).toHaveCount(0); expect(await waits()).toBe(false);
  await say(); await expect(page.locator('.npcword')).toHaveCount(1); expect(await waits()).toBe(true); await expect(page.locator('.npcword')).toHaveCount(0, { timeout: 5000 }); expect(await waits()).toBe(false);
  // MD-218: what one merely sees on a thing is shown while play goes on, and is not cut short
  const soft = (t, more) => page.evaluate(([t, more]) => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, by: 'A well', t, on: 'plaque', ...more } } }), [t, more]), words = page.locator('.npcword span');
  await soft('Deep.', { soft: true }); await expect(words).toHaveText('Deep.'); expect(await waits()).toBe(false);
  // MD-219: two who look at things at once: the second waits for the first to be read, and so does play
  const at = Date.now(); await soft('Dark.', { soft: true }); await soft('A rope!', {}); await page.waitForTimeout(900); await expect(words).toHaveText('Deep.'); expect(await waits()).toBe(true);
  await expect(words).toHaveText('Dark.', { timeout: 5000 }); expect(Date.now() - at).toBeGreaterThan(1500); expect(await waits()).toBe(true); await page.locator('.npcword').click(); await expect(words).toHaveText('A rope!'); expect(await waits()).toBe(true); await page.locator('.npcword').click(); await expect(words).toHaveCount(0); expect(await waits()).toBe(false);
});

test('MD-212: whoever was just freed has left the map, and is still to be seen for as long as they speak; the name stands with the words', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, id = window.__cid = window.__pd.charOps.create('Wren'); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 1, hp: { max: 8, cur: 8 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 4, y: 4 }); t.submit('g/loot', { id: 'k', x: 5, y: 4, kind: 'npc', label: 'Bo (bound captive)', awake: true }); }); await page.waitForTimeout(900);
  await page.evaluate(() => window.__pdTable.submit('g/take', { id: 'k', key: 'c:' + window.__cid })); await expect(page.locator('.npcword b')).toHaveText('Bo'); await expect(page.locator('.npcword span')).toHaveText('Thank you!'); await expect(page.locator('.npcring.who')).toHaveText('B'); await page.waitForTimeout(500); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/freed.png` });
  await page.locator('.npcword').click(); await expect(page.locator('.npcring')).toHaveCount(0);
  await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, by: 'Wren', t: 'Hm.' } } })); await expect(page.locator('.npcring')).toHaveCount(1); await expect(page.locator('.npcring.who')).toHaveCount(0);
});

test('@quick MD-214: what a look shows stands on what it was written on; with nothing found, what anybody sees, and only for the first who looks', () => {
  const at = (name, text) => writtenOn(name, text), row = (name, i) => { const r = Object.values(FEATURES).flat().find(r => r[0] === name); return at(name, r[i]); };
  expect(['a book of the dead', 'an old campfire', 'a bookcase', 'a clerk\'s desk', 'a pie stand'].map(n => row(n, 2))).toEqual(Array(5).fill('book')); expect(['a stone hearth', 'a foreman\'s stool', 'a wanted poster', 'a lost caravan wagon'].map(n => row(n, 2))).toEqual(Array(4).fill('scroll'));
  expect(['a sagging prop', 'a public well', 'a cluster of crystals', 'a four-poster bed', 'a boiler', 'a swamp'].filter(n => n !== 'a swamp').map(n => row(n, 2))).toEqual(Array(5).fill('plaque')); expect(row('a statue of a hero', 1)).toBe('plaque'); expect(row('a rusted grate', 1)).toBe('plaque');
  expect([at('a torn ledger page', 'x'), at('a last reminder', 'You asked about my books.'), at('a menu', 'Soup.'), at('a wet ribbon', 'Stitched on it: “no”')]).toEqual(['scroll', 'scroll', 'scroll', 'plaque']);
  const WELL = { id: 'f1', x: 3, y: 3, name: 'an old well', text: 'Deep.' }, look = (g, key, by, d = {}) => { const a = red(g, 'g/featlook', { id: 'f1', key, total: 4 }, by); return red(a, 'g/feattold', { id: 'f1', req: a.feats[0].ask.id, ...d }); };
  let g = red(world(), 'g/feats', { list: [WELL] }); g = red(red(g, 'g/card', { card: { cid: 'b', name: 'Bo', hp: { cur: 9, max: 9 }, speed: 30 } }, 'pb'), 'g/place', { key: 'c:b', x: 4, y: 3 });
  const one = look(g, 'c:a', 'pa'); expect(last(one).say).toEqual({ x: 3, y: 3, by: 'An old well', t: 'Deep.', on: 'plaque', soft: true }); const two = look(one, 'c:b', 'pb'); expect(two.feats[0].by).toHaveProperty(['c:b']); expect(last(two).say).toBeUndefined();
  expect(last(look(one, 'c:b', 'pb', { text: 'A note: “Went out.”', loot: 'a dagger' })).say).toEqual({ x: 3, y: 3, by: 'An old well', t: 'A note: “Went out.” There is also a dagger.', on: 'scroll' });
  const ev = on => cleanEvent({}, { k: 'talk', w: 'x', say: { x: 1, y: 2, t: 'a', on } }).say; expect(ev('book')).toEqual({ x: 1, y: 2, t: 'a', on: 'book' }); expect(ev('x" onload=')).toEqual({ x: 1, y: 2, t: 'a' });
});

for (const width of [390, 320]) test(`MD-214 on a ${width} px phone: a plaque, a book and a scroll are readable, inside the map, without a tail, and play waits for them`, async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => window.__pdTable.submit('g/feats', { list: [[0, 0], [4, 4], [9, 6]].map(([x, y], i) => ({ id: 'w' + i, x, y, name: 'a thing', text: 'Odd.' })) })); await page.waitForTimeout(900);
  const LONG = 'I measured the river twice. Then somebody rubbed it out. What the Mapmaker draws comes true, and what is erased was never there. There is also a silver cup.', words = page.locator('.npcword');
  await page.evaluate(t => [['plaque', 0, 0], ['book', 4, 4], ['scroll', 9, 6]].forEach(([on, x, y]) => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x, y, by: 'An out-of-tune harpsichord', t, on } } })), LONG);
  for (const on of ['plaque', 'book', 'scroll']) {
    await expect(page.locator(`.npcsay.${on}`)).toHaveCount(1); await expect(words).toHaveCount(1); await expect(page.locator('.npctail')).toHaveCount(0); await expect(page.locator('.npcring:not(.who)')).toHaveCount(1); await page.waitForTimeout(700); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${on}-${width}.png` });
    expect(await page.evaluate(async () => { const m = document.querySelector('#tabledrawer .mapscroll').getBoundingClientRect(), b = document.querySelector('.npcword'), r = b.getBoundingClientRect(), s = b.querySelector('span'), parts = [...b.querySelectorAll('b,span')]; return { in: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1, fits: b.scrollWidth <= b.clientWidth + 8 && parts.every(p => { const q = p.getBoundingClientRect(); return q.left >= r.left && q.right <= r.right && q.bottom <= r.bottom; }), px: parseFloat(getComputedStyle(s).fontSize) >= 14, tall: r.height >= 44, waits: (await import('/src/table/decide.js')).waits(window.__pdTable) }; })).toEqual({ in: true, fits: true, px: true, tall: true, waits: true });
    if (on === 'book') expect(await page.evaluate(() => { const b = document.querySelector('.npcword'), r = b.getBoundingClientRect(), mid = r.left + r.width / 2, l = [...b.querySelector('span').getClientRects(), b.querySelector('b').getBoundingClientRect()], left = l.filter(x => x.right <= mid - 8), right = l.filter(x => x.left >= mid + 8), end = s => Math.max(...s.map(x => x.bottom)); return { all: left.length + right.length === l.length, both: left.length > 0 && right.length > 0, even: Math.abs(end(left) - end(right)) < 40, wide: r.width > r.height }; }), 'MD-219: print on both pages, none over the spine').toEqual({ all: true, both: true, even: true, wide: true });
    await words.click();
  }
  await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, by: 'A book of the dead', t: 'The last entry is dated tomorrow.', on: 'book' } } })); await expect(page.locator('.npcsay.book')).toHaveCount(1); await page.waitForTimeout(600); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/book2-${width}.png` }); await words.click();
  await expect(words).toHaveCount(0); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
