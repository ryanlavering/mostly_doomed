// Owner's review of 2026-12-23: what the books leave open is decided here and can be changed at the table; fights are slower to read; a die badge shows what was rolled.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, closeSheet } from './helpers/table.mjs';
import { cleanAllow, houseRule, HOUSE } from '../src/table/allow.js';
import { sharers, reduceXp } from '../src/table/xp.js';
import { cleanEvent } from '../src/table/events.js';
import { rollBadges } from '../src/table/pops.js';
import { paceK } from '../src/map/walk.js';
import { DEAD_WORDS } from '../src/table/dead.js';

test('@quick house rules: every one has a start value, takes only its own choices, and survives cleaning', () => {
  expect(Object.fromEntries(Object.keys(HOUSE).map(k => [k, houseRule({}, k)]))).toEqual({ xp: 'living', mile: 'on', esc: 'hide', peek: 'once', flank: 'off', mdice: 'show', lore: 'words', flee: 'vote', guests: 'mid', nights: 'dusk', coin: 'fair', load: 'str', mhp: 'roll', refill: 'half', trips: 'ten', quests: 'on', cast: 'on', beasts: 'on', pets: 'on', feats: 'on', dead: 'both', ends: 'party', heed: 'align', depth: 'on', boss: 'on', hard: 'on', sneak: 'on', vault: 'on', keys: 'on', passage: 'on', patrons: 'calm', mimic: 'on', traps: 'on', snare: 'on', heart: 'on', mill: 'on', dark: 'on', torch: 'doom', back: 'all', stops: 'on', story: 'on' });
  expect(cleanAllow({ xp: 'all', esc: 'constructor', mdice: 'hide' })).toMatchObject({ xp: 'all', esc: 'hide', peek: 'once', mdice: 'hide' });
});
test('@quick only the living share the XP; the dying count as living; the house rule brings the dead back in', () => {
  const g = { cards: { u: { card: { cid: 'a', name: 'A' } }, v: { card: { cid: 'b', name: 'B' } }, w: { card: { cid: 'c', name: 'C' } } }, dying: { 'c:a': { st: 'dead' }, 'c:b': { st: 'dying' } }, award: { id: 'x1', foes: ['Orc'], cids: ['a', 'b', 'c'] }, fx: [] };
  expect(sharers(g)).toEqual(['b', 'c']); const o = reduceXp(g, { k: 'g/award', a: 'dm', s: 1, d: { id: 'x1', total: 100 } }, {}, { dm: 'dm' }); expect(o.fx.map(f => [f.key, f.n])).toEqual([['c:b', 50], ['c:c', 50]]);
  expect(sharers({ ...g, allow: { xp: 'all' } })).toEqual(['a', 'b', 'c']); expect(sharers({ ...g, dying: Object.fromEntries('abc'.split('').map(c => ['c:' + c, { st: 'dead' }])) })).toHaveLength(3);
});
test('@quick a fight goes slower than before and exploring a little faster, at every speed', () => {
  for (const pace of ['ludicrous', 'faster', 'fast', 'normal', 'slow']) { const k = phase => paceK({ mode: { pace }, enc: phase && { phase } }); expect(k('combat')).toBeGreaterThan(k(null)); expect(k('free')).toBeLessThan(k(null)); }
});
test('@quick the die badge: new rolls only, the attack\'s total and not its damage; a monster\'s only when the table may see it', () => {
  const ev = [{ id: '1', k: 'hit', a: 'c:a', t: 'm:Orc', n: 5, d: 17 }, { id: '2', k: 'miss', a: 'm:Orc', d: 9 }, { id: '3', k: 'heal', a: 'c:a', n: 4 }, { id: '4', k: 'check', a: 'c:b', n: 12 }, { id: '5', k: 'roll', n: 3 }, { id: '6', k: 'crit', a: 'c:a', n: 20, d: 24 }];
  expect(rollBadges(ev, null)).toEqual([]); expect(rollBadges(ev, '1').map(x => [x.key, x.n, x.crit])).toEqual([['m:Orc', 9, false], ['c:b', 12, false], ['c:a', 24, true]]); expect(rollBadges(ev, 'taken back')).toEqual([]); expect(rollBadges(ev.slice(0, 1), '')).toHaveLength(1);
  const g = { pos: { 'm:Orc': {} } }; expect(cleanEvent(g, ev[1]).d).toBe(9); expect(cleanEvent({ ...g, allow: { mdice: 'hide' } }, ev[1]).d).toBeUndefined(); expect(cleanEvent({ ...g, allow: { mdice: 'hide' } }, ev[0]).d).toBe(17); expect(cleanEvent({ pos: {} }, ev[1])).toBeNull();
});
test('@quick the words for the dead are short and all different', () => { expect(new Set(DEAD_WORDS).size).toBe(DEAD_WORDS.length); expect(DEAD_WORDS.length).toBeGreaterThan(30); for (const w of DEAD_WORDS) expect(w.length).toBeLessThanOrEqual(22); });

test('a roll shows as a die over its token for DM and player; one in the fog shows only to the DM', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 700 });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0')); await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 3, y: 3 }); t.submit('g/place', { key: 'm:Orc 1', x: 6, y: 3 }); }); await until(b, () => !!window.__pdTable.view().game.pos['m:Orc 1']);
  for (const p of [page, b]) { await closeSheet(p); await p.evaluate(() => { window.__dice = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.classList && n.classList.contains('hex') && (window.__dice.push(n.dataset.pop + ' ' + n.textContent), (window.__shape = window.__shape || []).push(n.offsetWidth / n.offsetHeight))))).observe(document.body, { childList: true, subtree: true }); }); }
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/elog', { text: 'x', ev: { k: 'miss', a: 'm:Orc 1', t: 'c:thorn', d: 13 } }); t.submit('g/elog', { text: 'y', ev: { k: 'hit', a: 'c:thorn', t: 'm:Orc 1', n: 4, d: 21 } }); });
  for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__dice)).toEqual(expect.arrayContaining(['m:Orc 1 13', 'c:thorn 21']));
  for (const p of [page, b]) {   // MD-161: a hexagon as wide as a hexagon, on the map and in the log (the library's own .die once made it 72 px wide)
    for (const r of await p.evaluate(() => window.__shape)) { expect(r).toBeGreaterThan(.8); expect(r).toBeLessThan(1); }
    const log = await p.evaluate(() => [...document.querySelectorAll('.evroll')].filter(e => e.offsetWidth).map(e => [e.offsetWidth / e.offsetHeight, e.scrollWidth - e.clientWidth])); expect(log.length).toBeGreaterThan(0); for (const [r, over] of log) { expect(r).toBeGreaterThan(.8); expect(r).toBeLessThan(1); expect(over).toBe(0); }
  }
  await b.screenshot({ path: 'test-results/shots/die-badge-390.png' }); await expect(b.locator('.hpop.hex')).toHaveCount(0, { timeout: 5000 });
});
