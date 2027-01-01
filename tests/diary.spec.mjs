// MD-279: the story so far as the party's diary, on a scroll (src/table/diary.js, scroll.js; docs/design/chronicle.md).
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { diaryOf, many, ordinal } from '../src/table/diary.js';
import { toStory } from '../src/table/storyfile.js';
import { makeMap, encode } from '../src/map/grid.js';
import { writeFileSync } from 'node:fs';

const enc = encode(makeMap(6, 4)), H = 3600, D = 86400, WHO = { ash: ['Ash the Tall', 'Bard', 2], bo: ['Bo Reed', 'Cleric', 2] };
/** Rows from a short script; `c` is the hour counted from the first midnight. */
function story() {
  const rows = []; let c = 8 * H, n = 0; const put = (k, x = {}) => rows.push({ i: n++, c, k, ...x }), place = (name, p, at) => { c = at; put('place', { name, p }); put('frame', { why: 'came', map: enc, pos: { 'c:ash': [1, 1, 1] }, who: WHO }); };
  const ev = (k, x = {}, f) => put('event', { ...(f ? { f, r: x.r || 1 } : {}), e: { id: `e${n}`, k, r: f ? x.r || 1 : 0, tn: 0, ...x } }), fight = (f, foes) => put('frame', { f, r: 1, why: 'fight', map: enc, pos: { 'c:ash': [1, 1, 1], 'c:bo': [2, 1, 1], ...Object.fromEntries(foes.map((k, x) => ['m:' + k, [x, 3, 1]])) }, who: WHO });
  place('Forest, morning, clear', 'p1', 8 * H); put('story', { how: 'note', id: 'a.0', t: 'The well has been sold.', from: 'Ida, a baker', at: 'Street market' });
  place('Cave, morning, rain', 'p2', 9 * H); ev('door', { a: 'c:ash', w: 'opens the door.' }); place('Crypt, morning, rain', 'p3', 10 * H); place('Cave, noon, clear', 'p4', 11 * H);
  place('Mine, noon, clear', 'p5', 12 * H); fight(1, ['Wolf 1', 'Wolf 2', 'Cult Fanatic 1']); ev('spell', { a: 'c:bo', w: 'Fireball' }, 1); for (const w of ['Wolf 1', 'Wolf 2']) { ev('burn', { a: 'c:bo', t: 'm:' + w, n: 20, x: 'Fireball: 20 fire', w: 'failed' }, 1); ev('down', { t: 'm:' + w }, 1); }
  ev('hit', { a: 'm:Cult Fanatic 1', t: 'c:ash', n: 9, w: 'Dagger' }, 1); ev('down', { t: 'c:ash' }, 1); ev('hit', { a: 'c:bo', t: 'm:Cult Fanatic 1', n: 30, w: 'Mace', r: 2 }, 1); ev('down', { t: 'm:Cult Fanatic 1', r: 2 }, 1);
  ev('power', { a: 'c:bo', w: 'Bless ends' }); ev('loot', { a: 'c:bo', w: 'searches Wolf 1: nothing of use.' }); ev('loot', { a: 'c:bo', w: 'opens a chest: a +1 shield' }); put('story', { how: 'level', id: 'bo.3', t: 'Bo Reed reaches level 3.' });
  place('Ruined keep, evening, storm', 'p6', 19 * H); fight(2, ['Ogre 1']); ev('vote', { w: 'The party flees (2 to flee, 0 to stand)' }, 2); ev('guard', { w: 'Ash the Tall and Bo Reed got away' });
  place('Mine, night, clear', 'p5', 22 * H); ev('dsave', { a: 'c:ash', w: 'dead' }); place('The Crooked Lamp', 'p7', D + 9 * H); put('story', { how: 'end', id: 'a', t: 'The water is back.' });
  return rows;
}
const words = b => b.t === 'p' ? b.s.map(s => s.p.map(x => typeof x === 'string' ? x : x[1]).join('')).join(' ') : b.t === 'fight' ? `${b.how}: ${b.tail}` : b.text || b.title || `${b.name}, ${b.is}. ${b.when}`;

test('@quick MD-279: words for many and for the days', () => {
  expect(['wolf', 'dire wolf', 'swarm of bats', 'mummy', 'vampire spawn', 'giant octopus', 'thug', 'bugbear', 'lizardfolk', 'harpy'].map(many)).toEqual(['wolves', 'dire wolves', 'swarms of bats', 'mummies', 'vampire spawn', 'giant octopuses', 'thugs', 'bugbears', 'lizardfolk', 'harpies']);
  expect([1, 12, 20, 21, 40, 99, 100].map(ordinal)).toEqual(['first', 'twelfth', 'twentieth', 'twenty-first', 'fortieth', 'ninety-ninth', '']);
});
test('@quick MD-279: the record becomes a diary: days, places, fights, clues and deaths, told by us; what only the log needs is left out', () => {
  const rows = story(), b = diaryOf(rows), all = b.map(words).join('\n');
  expect(b.filter(x => x.t === 'day').map(x => x.title)).toEqual(['The first day', 'The first night', 'The second day']);
  expect(words(b[1])).toMatch(/^There were two of us: Ash the Tall and Bo Reed\. It began in a forest\.$/);
  expect(all).toMatch(/through two caves and a crypt/); expect(all).toMatch(/Two wolves and a cult fanatic|two wolves and a cult fanatic/); expect(all).toMatch(/Bo(’s Fireball took two| cast Fireball, and two)/); expect(all).toContain('won: in two rounds. Ash went down.'); expect(all).toContain('fled: in one round.'); expect(all).toContain('Bo reached level 3.');
  expect(all).toContain('Ash the Tall, a bard of level 2. Died on the first night, in the mine.'); expect(all).not.toMatch(/Bless|searches|opens the door/);
  const clue = b.find(x => x.t === 'clue'); expect(clue).toMatchObject({ text: 'The well has been sold.', from: 'Ida, a baker', at: 'at the street market' }); expect(b.at(-1)).toMatchObject({ t: 'clue', end: true });
  expect(b[0].sum).toContainEqual(['fight', '1 won']); expect(b[0].sub).toBe('Morning, clear');
  // the same rows make the same words, in the order of the rows, so the map and the bookmark can go by their numbers
  expect(diaryOf(rows)).toEqual(b); let last = -1; for (const x of b) for (const i of [x.i, ...(x.s || []).map(s => s.i)]) { expect(i).toBeGreaterThanOrEqual(last); last = i; }
});
test('@quick MD-279: a fight still going on is not won, everybody down is lost, and a name of its own gets no article', () => {
  const rows = story(), at = rows.findIndex(r => r.f === 1), on = diaryOf(rows.slice(0, at + 4)); expect(on.find(x => x.t === 'fight')).toMatchObject({ how: 'on' });
  const end = rows.slice(0, at + 1).concat([{ k: 'event', f: 1, r: 1, e: { id: 'x', k: 'down', t: 'c:ash', r: 1 } }, { k: 'event', f: 1, r: 1, e: { id: 'y', k: 'down', t: 'c:bo', r: 1 } }, { k: 'event', e: { id: 'z', k: 'talk', w: 'Quiet.' } }].map((r, n) => ({ i: 500 + n, ...r }))); expect(diaryOf(end).find(x => x.t === 'fight')).toMatchObject({ how: 'lost' });
  const named = rows.map(r => r.f !== 2 || !r.pos ? r : { ...r, pos: { 'c:ash': [1, 1, 1], 'm:Mother Pike 1': [2, 2, 1] } }), all = diaryOf(named, { known: n => n !== 'Mother Pike' }).map(words).join('\n'); expect(all).toContain('Mother Pike'); expect(all).not.toMatch(/a mother pike/i);
});
test('@quick MD-287: who joins later is introduced once, by the event or by being there; a place called "A market" reads like any other', () => {
  const who = (...l) => Object.fromEntries(l.map(c => [c, [c === 'kim' ? 'Kim Post' : c === 'lee' ? 'Lee Marsh' : WHO[c][0], 'Bard', 1]])), frame = (...l) => ({ k: 'frame', why: 'came', map: enc, pos: {}, who: who(...l) });
  const b = diaryOf([{ k: 'place', name: 'A market, morning, clear', p: 'p1' }, frame('ash', 'bo'), { k: 'place', name: 'Cave, noon, clear', p: 'p2' }, { k: 'event', f: 1, r: 2, e: { id: 'j', k: 'join', a: 'c:kim', r: 2, w: 'comes to take the place of Bo Reed' } }, { k: 'event', f: 1, r: 2, e: { id: 'j2', k: 'join', a: 'c:kim', r: 2 } }, frame('ash', 'kim'), frame('ash', 'kim', 'lee'), frame('ash', 'kim', 'lee')].map((r, i) => ({ i, c: 9 * H, ...r }))), all = b.map(words).join('\n');
  expect(all).toContain('It began in a market.'); expect(all).toContain('Kim Post came to take the place of Bo.'); expect(all.match(/Kim/g)).toHaveLength(1); expect(all).toMatch(/Lee Marsh (joined us|came with us)/); expect(all.match(/Lee/g)).toHaveLength(1);
});
test('@quick MD-279: who comes late is told in one piece what was known before', () => {
  const rows = [{ k: 'place', name: 'Cave, noon, clear' }, ...[1, 2, 3].map(n => ({ k: 'story', how: 'note', id: 's.' + n, t: `Piece ${n}` }))].map((r, i) => ({ i, c: 43200, ...r })), b = diaryOf(rows); expect(b.filter(x => x.t === 'clue')).toEqual([]); expect(b.find(x => x.t === 'known').list).toHaveLength(3);
});
for (const width of [390, 320, 1280]) test(`MD-279 at ${width} px: the story opens as a scroll; a fight opens in place; the log is one tap away and back`, async ({ app, page }) => {
  await page.setViewportSize({ width, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1);
  const file = test.info().outputPath('s.json'); writeFileSync(file, toStory({ rows: story() })); await page.evaluate(async () => { (await import('/src/table/sheets.js')).openSheet('log'); window.__pdTable.emit('state'); });
  const sheet = page.locator('[data-sheet="log"]'), body = page.locator('#tabledrawer .sbody'), map = sheet.locator('[data-moment]'); await sheet.locator('input[type=file]').setInputFiles(file); await expect(sheet.locator('.dyday')).toHaveCount(3); await expect(sheet.locator('.dyday').first()).toBeInViewport(); await expect(sheet.locator('.sldepth')).toBeHidden(); await expect(sheet.locator('[data-storyfilter]')).toBeHidden();
  await expect.poll(() => page.evaluate(async () => { await document.fonts.ready; return ['18px Alegreya', '25px "Uncial Antiqua"'].every(f => document.fonts.check(f) && [...document.fonts].some(x => x.status === 'loaded' && f.includes(x.family.replace(/"/g, '')))); }), 'its own letters, from our own files').toBe(true);
  const won = sheet.locator('.dyfight').first(); await expect(won).toContainText('Won in two rounds. Ash went down.'); await won.locator('summary').click(); await expect(won).toContainText('Round 1.'); await expect(won).toContainText('Fireball strikes Wolf 1 for 20.'); await won.scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/shots/diary-${width}.png` });
  // a sentence leads the map to its place
  const line = sheet.locator('.dyp [data-i]', { hasText: 'level 3' }); await line.click(); await expect(line).toHaveClass(/slhere/); await expect(map.locator('.slcap')).toContainText('Mine');
  const small = await sheet.evaluate(s => { const l = [...s.querySelectorAll('.tlfull *, .slbar *')].filter(n => n.offsetParent); return { text: l.filter(n => [...n.childNodes].some(c => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14).length, tap: l.filter(n => n.matches('button, summary, select') && n.getBoundingClientRect().height < 44).map(n => n.textContent) }; }); expect(small).toEqual({ text: 0, tap: [] });
  expect(await body.evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
  await sheet.locator('[data-storylog]').click(); await expect(sheet.locator('.slplace').first()).toBeAttached(); await expect(sheet.locator('.sldepth')).toBeVisible(); await sheet.locator('[data-depth="story"]').click(); await expect(sheet.locator('.dyday')).toHaveCount(3); await expect(sheet.locator('[data-storylog]')).toBeVisible();
  await sheet.locator('.dydeath').scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/shots/diary-end-${width}.png` });
});
