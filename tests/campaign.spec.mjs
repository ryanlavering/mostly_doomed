// MD-244: a campaign in play: facts that reach the party, a story map put into the world near them, and the way there (docs/design/quests.md). The campaign here is made up for the tests.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { cleanPlot, dueFact, duePlace, clueOf } from '../src/map/plot.js';
import { packCampaign, unpackCampaign } from '../src/map/campaignpack.js';
import { readCampaign } from '../src/map/campaigns.js';
import { towards, spotNear, cleanPlace } from '../src/map/world.js';
import fs from 'node:fs';

const MAP = {
  id: 'pie', label: 'The pie stall', place: 'street-market', time: 'morning',
  rows: ['################', '#..............#', '#..............#', '...............#', '#..............#', '#..............#', '#..............#', '################'], entries: [{ x: 0, y: 3, name: 'The road' }],
  folk: [{ id: 'baker', x: 6, y: 3, name: 'a baker', look: 'Flour to the elbows.', says: 'Somebody ate the ninth pie.' }], things: [],
  beats: [{ id: 'hello', main: true, when: { enter: true }, do: [{ log: 'It smells of pie.' }] }],
};
const FACTS = [
  { id: 'eight', says: 'There were nine pies, and now there are eight.', by: [['note', 'a pie list', 'Sticky.', 'Nine baked. Eight sold. Nought left.'], ['who', 'a pie seller', 'I had nine pies this morning. Count them!'], ['chapter']] },
  { id: 'stall', says: 'The pies come from a stall with a blue roof.', needs: ['eight'], by: [['note', 'a pie box', 'Empty.', 'From the stall with the blue roof.'], ['who', 'a hungry boy', 'They come from the stall with the blue roof.']] },
];
const CAMP = { id: 'pies', title: 'Nine Pies', teaser: 'One is gone.', maps: [MAP], facts: FACTS, places: [{ map: 'pie', heard: 'a stall with a blue roof', knows: ['eight', 'stall'], level: 1 }] };

test('@quick MD-244: a plot is checked; a bad one says why; what is due next', () => {
  const { plot } = cleanPlot(CAMP, ['pie']); expect(plot.facts).toHaveLength(2); expect(cleanPlot(JSON.parse(JSON.stringify(plot)), ['pie']).plot).toEqual(plot);
  const f = (o, i = 0) => ({ facts: FACTS.map((x, n) => n === i ? { ...x, ...o } : x) });
  for (const [o, why] of [[f({ says: '' }), 'without words'], [f({ needs: ['stall'] }), 'does not come before'], [f({ by: [['chapter']] }), 'nobody and nothing'], [f({ by: [['rumour', 'x']] }), 'unknown carrier'], [f({ id: 'eight' }, 1), 'two facts'], [{ places: [{ map: 'moon', heard: 'x' }] }, 'without its story map'], [{ places: [{ ...CAMP.places[0], knows: ['moon'] }] }, 'there is not']]) expect(cleanPlot({ ...CAMP, ...o }, ['pie']).why, why).toContain(why);
  expect(dueFact(plot, new Set()).id).toBe('eight'); expect(dueFact(plot, new Set(['eight'])).id).toBe('stall'); const all = new Set(['eight', 'stall']); expect(dueFact(plot, all)).toBeNull();
  expect(duePlace(plot, new Set(['eight']), [], 5)).toBeNull(); expect(duePlace(plot, all, [], 0)).toBeNull(); expect(duePlace(plot, all, [], 1).map).toBe('pie'); expect(duePlace(plot, all, ['pie'], 1)).toBeNull();
  expect(clueOf(plot.facts[0].by[1], () => 'Wilhelmina Longname')).toMatchObject({ how: 'who', name: 'Wilhelmina Lon, a pie seller' });
  const c = readCampaign(packCampaign(CAMP)); expect(c.facts).toHaveLength(2); expect(c.places).toHaveLength(1); expect(readCampaign(packCampaign({ ...CAMP, ...f({ says: '' }) }))).toMatchObject({ facts: [], places: [], maps: [{ id: 'pie' }] });
  for (const p of JSON.parse(fs.readFileSync('src/campaigns/index.json', 'utf8'))) { const text = fs.readFileSync('src/campaigns/' + p, 'utf8'), r = readCampaign(text); expect(r.facts, p).toHaveLength((unpackCampaign(text).data.facts || []).length); expect(r.places, p).toHaveLength((unpackCampaign(text).data.places || []).length); }   // whatever ships is whole
});
test('@quick MD-244: a place only heard of: two to four steps away on free ground; the way there is the one that ends nearest', () => {
  const node = (id, at, dirs, taken = []) => ({ id, at, place: 'forest', land: 'forest', name: id, ways: dirs.map(dir => ({ x: 0, y: 0, dir })), taken }), w = { v: 1, n: 3, here: 'p1', nodes: { p1: node('p1', [0, 0, 0], ['n', 'w', 'e'], ['e']), p2: node('p2', [1, 0, 0], ['w', 's', 'e'], ['w']), p3: { ...node('p3', [3, 0, 0], []), story: 'pie' } } };
  for (let i = 0; i < 60; i++) { const s = spotNear(w, [0, 0, 0], 0, () => i / 60), d = Math.abs(s[0]) + Math.abs(s[1]); expect(d).toBeGreaterThanOrEqual(2); expect(d).toBeLessThanOrEqual(4); expect(s).not.toEqual([3, 0, 0]); }
  expect(towards(w, 'p1', 'p3')).toEqual(['e', 'e']); expect(towards(w, 'p2', 'p3')).toEqual(['e']); expect(towards(w, 'p1', 'p3', n => n.id === 'p1' ? n.ways : [])).toEqual(['n']); expect(towards(w, 'p1', 'p3', () => [])).toBeNull(); expect(towards(w, 'p1', 'p9')).toBeNull();
  const p = { id: 'p3', place: 'forest', name: 'a stall', at: [3, 0, 0], enc: '', ways: [{ x: 1, y: 1, dir: 'n' }], heard: true }; expect(cleanPlace(p)).toEqual({ ...p, ways: [] }); expect(cleanPlace({ ...p, heard: undefined })).toBeNull();
});

const start = async (app, page, { w = 390 } = {}) => {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
};
const begin = (page, text) => page.evaluate(async text => { const t = window.__pdTable, C = await import('/src/table/campaign.js'), { readCampaign } = await import('/src/map/campaigns.js'); C.startCampaign(t, t.view().game, readCampaign(text)); t.submit('g/allowset', { quests: 'off' }); }, text ?? packCampaign(CAMP));
const scene = (page, rolls) => page.evaluate(async rolls => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable, no = (id, x) => T.tableOf(id).list.findIndex(e => e.id === x) + 1; t.submit('g/pause', { on: false });
  const ok = S.beginScene(t, t.view().game, { ...T.rollAll(), size: 1, place: no('place', rolls.place), trouble: no('trouble', rolls.trouble || 'welcome') }); return ok; }, rolls);
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('md.table.campaign.' + window.__pdTable.meta.roomId)));
const facts = page => page.evaluate(() => ((window.__pdTable.view().game.saga || {}).facts || []).map(f => f.id).join());
const sent = page => page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)));

test('MD-244: after two places without news the next fact lies by the way in; asked about, the party learns it; nothing of it was sent before', async ({ app, page }) => {
  await start(app, page); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); await begin(page);
  await page.evaluate(() => { const t = window.__pdTable, k = 'md.table.campaign.' + t.meta.roomId; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), since: 2 })); });
  expect(await scene(page, { place: 'street-market' })).toBe(true); await expect.poll(async () => (await kept(page)).since).toBe(3); const r = await kept(page); expect(r.laid.fact).toBe('eight');
  const f = await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), l = M.loadLocal(window.__pdTable), f = l.feats.find(x => x.id === 'f8'), e = l.entries[0]; return { ...f, d: Math.max(Math.abs(f.x - e.x), Math.abs(f.y - e.y)) }; });
  expect(f.hides.text).toBe(r.laid.text); expect(f.who).toBe(true); expect(f.d).toBeLessThanOrEqual(8); expect(await sent(page)).not.toContain(r.laid.text); expect(await sent(page)).not.toContain('now there are eight');
  await page.evaluate(({ name, text, x, y }) => { const t = window.__pdTable; t.submit('g/pause', { on: false }); t.submit('g/feats', { set: true, list: [{ id: 'f8', x, y, name, who: true, text: 'x', told: text }] }); }, { ...r.laid, x: f.x, y: f.y });
  await expect.poll(() => facts(page)).toBe('eight'); await expect.poll(async () => (await kept(page)).since).toBe(0); expect(await sent(page)).not.toContain('blue roof');
});
test('MD-244: after four places somebody comes and says it; then the story map is heard of and shown on the world map; a game started anew forgets it', async ({ app, page }) => {
  await start(app, page, { w: 320 }); await begin(page); await scene(page, { place: 'forest' });
  const long = () => page.evaluate(() => { const t = window.__pdTable, k = 'md.table.campaign.' + t.meta.roomId; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), since: 4, laid: undefined })); });
  await page.evaluate(async () => { const t = window.__pdTable, M = await import('/src/map/mappane.js'); window.__calm = setInterval(() => { const g = t.view().game, mon = Object.keys(g.pos).filter(k => k[0] === 'm'); if (M.hiddenLeft(t)) M.leaveHidden(t); for (const k of mon) t.submit('g/unplace', { key: k }); if (g.enc && g.enc.phase !== 'free' && !mon.length) { t.submit('g/enc', { stop: true }); t.submit('g/enc', {}); } }, 100);   // nobody to fight: while initiative is asked for no order is taken
    t.submit('g/mode', { pace: 'ludicrous' }); t.submit('g/pause', { on: false }); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); });
  await long(); await expect.poll(() => facts(page), { timeout: 40000 }).toContain('eight'); await expect.poll(async () => (await kept(page)).n, 'the record has counted it: else that puts the count of places back').toBe(1); await long(); await expect.poll(() => facts(page), { timeout: 40000 }).toBe('eight,stall');
  const heard = () => page.evaluate(() => Object.values((window.__pdTable.view().game.world || { places: {} }).places).filter(p => p.heard)); await expect.poll(async () => (await heard()).length, { timeout: 40000 }).toBe(1); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'));
  const [p] = await heard(); expect(p).toMatchObject({ name: 'a stall with a blue roof', enc: '', ways: [] }); expect(await sent(page)).not.toContain('pie stall');
  await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('world')); const sheet = page.locator('[data-sheet="world"]'), tile = sheet.locator(`[data-place="${p.id}"]`); await expect(tile).toHaveAttribute('aria-label', /a stall with a blue roof, only heard of/); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/heard-320.png` });
  await tile.click(); await expect(sheet).toContainText('only heard of it'); await expect(sheet.locator('[data-send]')).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/heard-one-320.png` }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(async () => { clearInterval(window.__calm); const R = await import('/src/game/roster.js'); R.resetTable(window.__pdTable); }); expect(await kept(page)).toBeNull();
});
test('MD-244: in Full auto the party makes for the place it has heard of, comes there by the way it took, and the story begins', async ({ app, page }) => {
  test.setTimeout(150000); await start(app, page); await begin(page); await scene(page, { place: 'street-market' });
  await page.evaluate(async () => { const t = window.__pdTable, M = await import('/src/map/mappane.js'); window.__told = []; t.on('state', () => { for (const e of t.view().game.events || []) if (e.w && !window.__told.includes(e.w)) window.__told.push(e.w); });
    setInterval(() => { const g = t.view().game, mon = Object.keys(g.pos).filter(k => k[0] === 'm'); if (M.hiddenLeft(t)) M.leaveHidden(t); for (const k of mon) t.submit('g/unplace', { key: k }); if (g.enc && g.enc.phase === 'combat' && !mon.length) { t.submit('g/enc', { stop: true }); t.submit('g/enc', {}); } }, 100);   // nobody to fight on the way
    for (const id of ['eight', 'stall']) t.submit('g/saga', { fact: { id, t: id } }); t.submit('g/allowset', { story: 'off', feats: 'off', quests: 'off' }); const J = await import('/src/table/journey.js'); while (!J.hearOf(t, t.view().game, { map: 'pie', heard: 'a stall with a blue roof', place: 'street-market' }, () => .5)) await new Promise(r => setTimeout(r, 50));
    { const k = 'md.table.campaign.' + t.meta.roomId; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), heard: ['pie'] })); }   /* two places away, not four: the walk is what is looked at */ localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.submit('g/mode', { pace: 'ludicrous' }); t.submit('g/pause', { on: false }); });
  await expect.poll(() => page.evaluate(() => window.__told.some(x => /making for a stall with a blue roof/.test(x))), { timeout: 40000 }).toBe(true);   // unasked
  await expect.poll(() => page.evaluate(() => { const t = window.__pdTable, g = t.view().game, p = Object.values((g.world || { places: {} }).places).find(x => x.heard); if (g.enc && g.enc.phase === 'free' && Object.keys(g.world.places).length > 2 && !(g.orders || {}).place) t.submit('g/order', { k: 'place', id: p.id }); return !!(t.view().game.orders || {}).place || g.map.label === 'The pie stall'; }), { timeout: 20000 }).toBe(true);   // and "Go here", to a place nobody has been to
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.map || {}).label), { timeout: 60000 }).toBe('The pie stall');
  const r = await page.evaluate(async () => { const J = await import('/src/table/journey.js'), t = window.__pdTable, w = J.loadWorld(t), n = w.nodes[w.here]; return { told: window.__told, name: n.name, story: n.story, taken: n.taken, count: Object.keys(w.nodes).length, heard: Object.values(t.view().game.world.places).filter(p => p.heard).length }; });
  expect(r.told.join('|')).toContain('making for a stall with a blue roof'); expect(r.name).toBe('The pie stall'); expect(r.story).toBe(undefined); expect(r.count).toBeLessThanOrEqual(11); await expect.poll(() => page.evaluate(() => Object.values(window.__pdTable.view().game.world.places).filter(p => p.heard).length)).toBe(0);
  await expect.poll(() => page.evaluate(() => window.__told.includes('It smells of pie.')), { timeout: 30000 }).toBe(true);
});
test('MD-244: the first place of a new game offers a campaign; Begin starts it; free play is the default', async ({ app, page }) => {
  await page.route('**/src/campaigns/index.json', r => r.fulfill({ json: ['pies.mdpack'] })); await page.route('**/src/campaigns/pies.mdpack', r => r.fulfill({ body: packCampaign(CAMP) }));
  await start(app, page, { w: 320 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll')); const pick = page.locator('[data-campaign] select'); await expect(pick).toHaveValue(''); expect((await pick.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await pick.selectOption('pies'); await expect(page.locator('[data-campaign]')).toContainText('One is gone.'); await page.locator('[data-rollall]').click(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pick-320.png` }); if (process.env.SHOTS) { await page.locator('[data-campaign]').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOTS}/pick2-320.png` }); } await expect(page.locator('[data-begin]')).toBeEnabled(); await page.locator('[data-begin]').click();
  await expect.poll(async () => ((await kept(page)) || {}).id).toBe('pies'); expect(await sent(page)).not.toContain('Nine Pies');
});
