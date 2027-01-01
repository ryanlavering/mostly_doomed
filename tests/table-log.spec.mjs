// PD-459: the structured log under the board: one line per event, nothing in it that players may not know, and a box that never moves the board.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, justMe } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { KINDS, EVENTS_MAX, cleanEvent, tell, lineText, lineNumber, sideOf, shownEvents, lineRoll } from '../src/table/events.js';
import { rollBadges } from '../src/table/pops.js';
import { playTurn, tickBots } from '../src/table/botrun.js';

const name = k => k[0] === 'c' ? k.slice(2).replace(/^./, c => c.toUpperCase()) : k.slice(2);
let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Vex and Pia (bot seats) against Orc 1 on a 12x8 floor; the order is Vex, Orc 1, Pia. */
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(12, 8)), label: 'T' });
  for (const [cid, nm, y] of [['vex', 'Vex', 1], ['pia', 'Pia', 3]]) { g = red(g, 'g/seat', { card: { cid, name: nm, cls: 'Fighter', hp: { cur: 733, max: 733 }, speed: 30, ac: 13 } }); g = red(g, 'g/place', { key: 'c:' + cid, x: 1, y }); }
  g = red(g, 'g/place', { key: 'm:Orc 1', x: 3, y: 2 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: ['c:vex', 'm:Orc 1', 'c:pia'].map((key, i) => ({ key, total: 20 - i })) });
}

test('@quick every kind of event has an icon and a line in words that stands without it', () => {
  const rows = {
    move: [{ a: 'c:vex', n: 15 }, 'Vex moves, 15 feet'], hit: [{ a: 'c:thorn', t: 'm:Goblin', n: 1 }, 'Thorn hits Goblin, 1 damage'], shot: [{ a: 'c:ottoline', t: 'm:Orc 1', n: 4 }, 'Ottoline hits Orc 1, 4 damage'],
    crit: [{ a: 'c:vex', t: 'm:Orc 3', n: 19 }, 'Vex hits Orc 3 hard, 19 damage'], miss: [{ a: 'm:Orc 1', t: 'c:thorn' }, 'Orc 1 misses Thorn, a miss'], guard: [{ a: 'c:thorn', w: 'dodges' }, 'Thorn dodges'], power: [{ a: 'c:vex', t: 'c:thorn', w: 'inspires' }, 'Vex inspires Thorn'],
    spell: [{ a: 'c:pia', w: 'Burning Hands' }, 'Pia casts Burning Hands'], burn: [{ t: 'm:Orc 1', n: 9 }, 'Orc 1 is caught in it, 9 damage'], save: [{ t: 'm:Orc 2', n: 4, w: 'half' }, 'Orc 2 saves, half, 4 damage'], hurt: [{ t: 'c:pia', n: 6 }, 'Pia is hurt, 6 damage'],
    heal: [{ a: 'c:oak', t: 'c:pia', n: 5 }, 'Oak heals Pia, plus 5'], down: [{ t: 'c:vex' }, 'Vex falls'], dsave: [{ a: 'c:vex', n: 14, w: '1 of 3' }, 'Vex: death save, 1 of 3, rolled 14'], up: [{ t: 'c:vex', w: 'is awake again' }, 'Vex is awake again'],
    cond: [{ t: 'm:Goblin', w: 'is prone' }, 'Goblin is prone'], turn: [{ a: 'c:vex' }, "Vex's turn is over"], join: [{ a: 'm:Orc 1' }, 'Orc 1 joins the fight'], door: [{ a: 'c:vex', w: 'opens the door.' }, 'Vex opens the door.'],
    loot: [{ a: 'c:vex', w: 'takes a strongbox' }, 'Vex takes a strongbox'], check: [{ a: 'c:bram', w: 'Perception: a success', n: 15 }, 'Bram Perception: a success, rolled 15'], roll: [{ a: 'c:bram', w: 'Athletics', n: 7 }, 'Bram rolls Athletics, rolled 7'],
    call: [{ t: 'c:vex', w: 'rules it out for' }, 'The DM rules it out for Vex'], rest: [{ a: 'c:vex', w: 'takes a short rest' }, 'Vex takes a short rest'], xp: [{ n: 300 }, 'The party earns XP, 300 XP'], vote: [{ w: 'Vote: “Go?” Yes 2, No 0.' }, 'Vote: “Go?” Yes 2, No 0.'],
    talk: [{ w: 'Encounter ended by the DM.' }, 'Encounter ended by the DM.'], back: [{ w: 'Back to Round 2' }, 'Back to Round 2'], sight: [{ w: 'In sight: a well' }, 'In sight: a well'], story: [{ w: 'So this is the Host: Ogre 1' }, 'So this is the Host: Ogre 1'],
  };
  expect(Object.keys(rows).sort()).toEqual(Object.keys(KINDS).sort());
  for (const [k, [ev, line]] of Object.entries(rows)) { expect(KINDS[k][0], k).toBeTruthy(); expect(lineText({ k, ...ev }, name), k).toBe(line); }
  expect(lineNumber({ k: 'heal', t: 'm:Orc 1' })).toMatchObject({ text: '+' }); expect(lineNumber({ k: 'hit', n: 7 }).text).toBe('−7'); expect(lineNumber({ k: 'miss' }).text).toBe('miss');
  expect([sideOf({ k: 'hit', a: 'c:x' }), sideOf({ k: 'hit', a: 'm:x' }), sideOf({ k: 'call', t: 'c:x' }), sideOf({ k: 'talk' })]).toEqual(['us', 'them', 'dm', '']);
});

test('@quick the table keeps only the listed fields, clipped, the last 60, without the numbers that are the DM\'s', () => {
  const g = fight();
  expect(cleanEvent(g, { k: 'nonsense' })).toBeNull();
  const row = cleanEvent(g, { k: 'hit', a: 'c:vex', t: 'm:Orc 1', n: 3, ac: 13, hp: 9, dc: 12, x: 'y'.repeat(900), w: 'w'.repeat(900) });
  expect(Object.keys(row).sort()).toEqual(['a', 'k', 'n', 'r', 't', 'tn', 'w', 'x']); for (const v of [row.x, row.w]) { expect(v.length).toBeLessThanOrEqual(300); expect(v.length).toBeGreaterThan(200); expect(v).toMatch(/…$/); } expect(row).toMatchObject({ r: 1, tn: 0 });
  expect(cleanEvent(g, { k: 'talk', w: 'breaks free (Athletics 15 against DC 13); AC 17; 4 of 9 HP; 7/9 HP (escape DC 12)' }).w).not.toMatch(/DC|AC|HP|13|17|9|12/);
  expect(cleanEvent(g, { k: 'talk', a: 'nobody', n: -4, w: 'hello' })).toEqual({ k: 'talk', r: 1, tn: 0, w: 'hello' });
  let many = g; for (let i = 0; i < EVENTS_MAX + 15; i++) many = red(many, 'g/elog', { text: 'Line ' + i });
  expect(many.events).toHaveLength(EVENTS_MAX); expect(many.events.at(-1)).toMatchObject({ k: 'talk', w: 'Line ' + (EVENTS_MAX + 14) }); expect(new Set(many.events.map(e => e.id)).size).toBe(EVENTS_MAX); expect(many.elog).toHaveLength(8);
  // a table that was running before there were events
  const old = { ...g }; delete old.events; expect(tell(old, 'x').events).toHaveLength(1); expect(red(old, 'g/elog', { text: 'x' }).events).toHaveLength(1);
});

test('@quick a creature the players cannot see makes no event, and a monster\'s healing follows the house rule', () => {
  const g = fight();
  for (const ev of [{ k: 'hit', a: 'm:Orc 9', t: 'c:vex', n: 2 }, { k: 'cond', t: 'm:Orc 9', w: 'is prone' }]) expect(cleanEvent(g, ev)).toBeNull();
  expect(cleanEvent({ ...g, enc: { ...g.enc, down: { 'm:Orc 9': true } } }, { k: 'down', t: 'm:Orc 9' })).toBeTruthy();
  const heal = rule => cleanEvent({ ...g, allow: { heal: rule } }, { k: 'heal', t: 'm:Orc 1', n: 8, x: 'Orc 1 regains 8 HP.' });
  expect(heal('number').n).toBe(8); expect(heal('sign')).toEqual({ k: 'heal', t: 'm:Orc 1', r: 1, tn: 0 }); expect(heal('none')).toBeNull(); expect(heal(undefined).n).toBeUndefined();
});

test('@quick the roll stands in the line: to hit, a save of the party\'s, a check; never a monster\'s save', () => {
  const g = fight(), line = ev => lineText(cleanEvent(g, ev), name);
  expect(line({ k: 'hit', a: 'c:vex', t: 'm:Orc 1', n: 8, d: 17 })).toBe('Vex hits Orc 1, rolled 17 to hit, 8 damage'); expect(line({ k: 'miss', a: 'm:Orc 1', t: 'c:vex', d: 9 })).toBe('Orc 1 misses Vex, rolled 9 to hit, a miss');
  expect(line({ k: 'burn', a: 'm:Orc 1', t: 'c:vex', w: 'failed', n: 6, d: 11 })).toBe('Vex fails the save, save 11, 6 damage'); expect(cleanEvent(g, { k: 'save', a: 'c:vex', t: 'm:Orc 1', n: 3, d: 16 }).d).toBeUndefined(); expect(cleanEvent(g, { k: 'burn', a: 'c:vex', d: 16 }).d).toBeUndefined();
  expect(lineRoll({ k: 'check', a: 'c:vex', n: 15 })).toEqual({ n: 15, say: '' }); expect(lineRoll({ k: 'xp', n: 300 })).toBeNull(); expect(lineRoll({ k: 'move', n: 30 })).toBeNull(); expect(lineRoll({ k: 'hit', n: 3 })).toBeNull();
  expect(rollBadges([{ id: '1', k: 'burn', a: 'c:vex', t: 'c:pia', d: 11 }], '')).toEqual([]);   // the die over a token is its own roll
  // through the table: the total comes with the save, a mark by hand has none, a monster's is dropped
  let t = red(g, 'g/tpl', { shape: 'sphere', x: 2, y: 2, size: 20, spell: 'Shatter', save: 'con', dc: 12 }); const id = t.tpl[0].id; expect(t.tpl[0].hits).toEqual(expect.arrayContaining(['c:vex', 'c:pia', 'm:Orc 1']));
  t = red(t, 'g/tplsave', { id, key: 'm:Orc 1', ok: true, n: 18 }); t = red(t, 'g/tplsave', { id, key: 'c:pia', ok: true }); t = red(t, 'g/tplsave', { id, key: 'c:vex', ok: false, n: 7 });
  expect(t.tpl[0].rolls).toEqual({ 'c:vex': 7 }); expect(t.events.filter(e => ['save', 'burn'].includes(e.k)).map(e => [e.t, e.d])).toEqual(expect.arrayContaining([['c:vex', 7], ['c:pia', undefined], ['m:Orc 1', undefined]]));
  expect(red(t, 'g/tplsave', { id, key: 'c:vex', ok: true }).tpl[0].rolls).toEqual({});
});

test('@quick a blow names what struck, and a save the spell', () => {
  const name = k => ({ 'c:vex': 'Vex', 'm:Lizard': 'Lizard', 'm:Orc 1': 'Orc 1' })[k], line = e => lineText(e, name), at = { a: 'c:vex', t: 'm:Orc 1' }, foe = { a: 'm:Lizard', t: 'c:vex' };
  expect(line({ k: 'miss', ...foe, w: 'Bite' })).toBe("Lizard's bite misses Vex, a miss"); expect(line({ k: 'miss', ...foe, w: 'Claws (Bear or Hybrid Form Only)' })).toBe("Lizard's claws miss Vex, a miss");
  expect(line({ k: 'shot', ...at, n: 5, w: 'Longbow' })).toBe("Vex's arrow hits Orc 1, 5 damage"); expect(line({ k: 'hit', ...at, n: 5, w: 'Hand Crossbow' })).toBe("Vex's bolt hits Orc 1, 5 damage"); expect(line({ k: 'crit', ...at, n: 9, w: 'Fire Bolt spell' })).toBe("Vex's fire bolt hits Orc 1 hard, 9 damage");
  expect(line({ k: 'hit', ...at, n: 5, w: 'Cutlass' })).toContain('cutlass hits'); expect(line({ k: 'hit', ...foe, n: 5, w: 'Hooves' })).toContain('hooves hit ');
  expect(line({ k: 'burn', t: 'c:vex', n: 6, w: 'failed', x: 'Burning Hands: 6 fire' })).toBe('Vex fails against Burning Hands, 6 damage'); expect(line({ k: 'save', t: 'c:vex', n: 3, w: 'half', x: 'Death Burst (Steam Mephit 2): 6 fire' })).toBe('Vex saves against Death Burst, half, 3 damage');
});
test('@quick a player\'s device speaks only for its own creature; steps make one move line, folded away once the turn does more', () => {
  let g = fight(); g = red(g, 'g/card', { card: { cid: 'ben', name: 'Ben', hp: { cur: 9, max: 9 } } }, 'p2'); g = red(g, 'g/place', { key: 'c:ben', x: 1, y: 6 });
  const forged = red(g, 'g/elog', { key: 'c:ben', text: 'Ben hits.', ev: { k: 'hit', a: 'm:Orc 1', t: 'c:vex', n: 99 } }, 'p2'); expect(forged.events.at(-1)).toMatchObject({ a: 'c:ben' });
  expect(red(g, 'g/elog', { key: 'c:vex', text: 'no', ev: { k: 'down', t: 'c:pia' } }, 'p2')).toBe(g); expect(red(g, 'g/elog', { key: 'c:ben', text: '', ev: { k: 'down', t: 'c:pia' } }, 'p2')).toBe(g);
  g = red(g, 'g/move', { key: 'c:vex', from: { x: 1, y: 1 }, path: [{ x: 1, y: 0 }] }); g = red(g, 'g/move', { key: 'c:vex', from: { x: 1, y: 0 }, path: [{ x: 2, y: 0 }] });
  expect(g.events.filter(e => e.k === 'move')).toEqual([expect.objectContaining({ a: 'c:vex', n: 10 })]); expect(shownEvents(g.events)[0].k).toBe('move');
  g = red(g, 'g/elog', { text: 'Vex hits Orc 1.', ev: { k: 'hit', a: 'c:vex', t: 'm:Orc 1', n: 3 } }); expect(shownEvents(g.events).map(e => e.k)).toEqual(['hit']); expect(g.events.map(e => e.k)).toContain('move');
  g = red(g, 'g/endturn', { hand: true }); expect(g.events.at(-1)).toMatchObject({ k: 'turn', a: 'c:vex', tn: 0 }); expect(red(g, 'g/endturn', {}).events).toBe(g.events);
});

const pd = () => ({ bag: { characters: ['vex', 'pia'].map(id => ({ id, name: id, hp: { cur: 733, max: 733 } })), init: { rows: [{ name: 'Orc 1', ac: 12, hp: { cur: 317, max: 317 } }, { name: 'Orc 2', ac: 19, hp: { cur: 419, max: 419 } }] } }, save() {}, healChar() {}, attacksOf: () => [{ key: 'atk:s', label: 'Longsword attack', reach: 5, bonus: 7, damageKey: 'dmg:s' }], rollAttack: (cid, k) => ({ ok: true, total: k.startsWith('dmg') ? 6 : 16 }), monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d6+1', toHit: 6, reach: 5 }] }) });

test('@quick a whole fight with a hidden monster: nothing a player receives tells of it, or of HP, armour or a DC', () => {
  const T = { g: fight(), all: new Map() }, sheets = pd();
  T.t = { view: () => ({ me: 'dm', host: 'dm', game: T.g }), submit: (k, d) => { const was = T.g; T.g = red(T.g, k, d); for (const e of T.g.events) T.all.set(e.id, e); return T.g !== was; } };
  let seed = 5; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // what could give the hidden Orc 2 away: a line about it, a roll of the DM's named after it, a spell at it
  for (let i = 0; i < 24 && T.g.enc && T.g.enc.phase === 'combat'; i++) {
    const k = T.g.enc.order[T.g.enc.turn];
    T.t.submit('g/elog', { text: 'x', ev: [{ k: 'hit', a: 'm:Orc 2', t: k, n: 4 }, { k: 'cond', t: 'm:Orc 2', w: 'is prone' }] });
    T.t.submit('g/roll', { roll: { label: 'Orc 2 Dexterity save', notation: '1d20+2', total: 11, faces: [9], detail: '1d20: 9 + 2' } });
    playTurn(T.t, T.g, k, sheets, { rng, say: (text, own, ev) => { if (!own) T.t.submit('g/elog', { text, ...(ev !== undefined ? { ev } : {}) }); } });
    if (T.g.enc && T.g.enc.phase === 'combat' && T.g.enc.order[T.g.enc.turn] === k) T.t.submit('g/endturn', {});
  }
  const seen = [...T.all.values()], words = seen.map(e => [e.x, e.w].filter(Boolean).join(' ')).join(' | ');
  expect(seen.length).toBeGreaterThan(12); expect(seen.some(e => e.k === 'hit')).toBe(true); expect(seen.some(e => e.k === 'miss')).toBe(true);
  expect(JSON.stringify(seen)).not.toMatch(/Orc 2/); expect(words).not.toMatch(/\bDC\b|\bAC\b|\bHP\b|armou?r|317|419|733/i);
  for (const e of seen) { expect(Object.keys(e).filter(k => !['id', 'k', 'a', 't', 'n', 'r', 'tn', 'x', 'w', 'd'].includes(k))).toEqual([]); if (e.a === 'm:Orc 1' && (e.k === 'hit' || e.k === 'crit')) expect(e.x).not.toMatch(/to hit/); }
});

// the owner's approved screen: map, then the log. The same events as the mockup's "Watching the fight".
for (const [w, h] of [[390, 700], [320, 640], [1280, 800]])
  test(`a fight's log at ${w}x${h}: under the board, a fixed height, colours, numbers, and the dice one tap away`, async ({ app, page }) => {
    test.setTimeout(90000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback' }); await openTable(page);
    await justMe(page);
    const card = page.locator('#tabledrawer [data-key="sceneroll"]');
    for (let i = 0; i < 2; i++) { await randomIntoParty(page); await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(i + 1); }
    await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await expect(card).toBeVisible(); await card.locator('select[aria-label="DM decisions"]').selectOption('auto');   // PD-466: the bots play on their own
   
    for (const [id, v] of Object.entries({ place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 })) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(v));
    await page.evaluate(() => window.__pdTable.submit('g/allowset', { feats: 'off' }));   // a thing coming into view at its own time would be the newest line
    await card.locator('[data-begin]').click();
    await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length; }), { timeout: 15000 }).toBe(2);
    await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));
    const log = page.locator('#tabledrawer [data-log]'), board = () => page.locator('#tabledrawer canvas[data-map]').evaluate(c => { const d = document.querySelector('#tabledrawer'); return Math.round(c.closest('.mapscroll').getBoundingClientRect().top + d.scrollTop); });
    await expect(log).toBeVisible(); const top = await board();
    await page.evaluate(() => {
      const t = window.__pdTable, g = t.view().game, [v, th] = Object.keys(g.pos).filter(k => k[0] === 'c'), say = (ev, text = 'x') => t.submit('g/elog', { text, ev });
      const at = g.pos[v]; for (let r = 1; r < 8 && !t.view().game.pos['m:Orc 1']; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (!t.view().game.pos['m:Orc 1']) t.submit('g/place', { key: 'm:Orc 1', x: at.x + dx, y: at.y + dy });
      const foe = t.view().game.pos['m:Orc 1'] ? 'm:Orc 1' : v;
      say({ k: 'move', a: foe, n: 30 }); say({ k: 'hit', a: foe, t: th, n: 4 }); say({ k: 'guard', a: th, w: 'dodges' }); say({ k: 'miss', a: foe, t: th, d: 11, x: 'Axe, 11 to hit: misses' });
      say({ k: 'heal', a: v, t: th, n: 7, x: 'Healing Word (level 1 slot)' }); say({ k: 'crit', a: v, t: foe, n: 19, d: 24, x: 'Greataxe, 24 to hit, 19 damage' }); say({ k: 'down', t: foe });
    });
    await expect(log.locator('.now1 .ev')).toContainText('falls'); await expect(log.locator('.ev[data-kind="crit"]')).toContainText('−19'); await expect(log.locator('.ev[data-kind="heal"]')).toContainText('+7');
    await expect(log.locator('.ev[data-kind="crit"]')).toHaveAttribute('aria-label', /hits Orc 1 hard, rolled 24 to hit, 19 damage/); await expect(log.locator('.ev[data-kind="crit"] .evroll')).toHaveText('24'); await expect(log.locator('.ev[data-kind="miss"] .evroll')).toHaveText('11');
    if (w < 900) { await expect.poll(() => page.evaluate(() => { const r = q => document.querySelector('#tabledrawer ' + q).getBoundingClientRect(), m = r('.hmid'); return [Math.round(m.height), Math.abs(Math.round(m.top - r('.hmap').bottom)) <= 1]; }), 'log and actions share a fixed height, directly under the board (PD-460)').toEqual([150, true]); await expect.poll(board, 'the board does not move').toBe(top); }   // polled: a redraw replaces the canvas, and one just replaced measures 0
    else {   // a wide screen puts the log in the column beside the map (look.css), where nothing cuts it off
      await expect.poll(() => page.evaluate(() => { const r = q => document.querySelector('#tabledrawer ' + q).getBoundingClientRect(), l = r('.hlog'), m = r('.hmap'); return [l.left >= m.right - 1, l.right <= innerWidth + 1, l.bottom <= innerHeight + 1, l.height >= 150]; })).toEqual([true, true, true, true]); await expect.poll(board, 'the board does not move').toBe(top);
    }
    expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(1);
    await log.evaluate(e => e.scrollIntoView({ block: 'end' })); await page.waitForTimeout(900);
    // with room (a desktop) the dice in words stand under each line, and no line lies over the next
    const rows = await log.evaluate(l => ({ dice: [...l.querySelectorAll('.dx')].some(n => n.getClientRects().length), over: [...l.querySelectorAll('.tllines > *')].filter((n, i, all) => all[i + 1] && Math.max(...[n, ...n.querySelectorAll('*')].map(x => x.getBoundingClientRect().bottom)) > all[i + 1].getBoundingClientRect().top + 5).length }));
    if (w === 1280) expect(rows.over).toBe(0); if (w < 1280) expect(rows.dice).toBe(false); await page.screenshot({ path: `test-results/shots/log-${w}x${h}.png` });
    await page.evaluate(() => window.__pdTable.submit('g/pause', { on: false })); await log.locator('.ev[data-kind="crit"]').click(); const full = page.locator('#tabledrawer .tlfull'); await expect(full).toContainText('Greataxe, 24 to hit'); await expect(full.locator('.tlone.on')).toContainText('hard');
    await page.locator('#tabledrawer [data-depth="detail"]').click(); await expect(full).toContainText('moves');   // folded away on the board's side, kept here
    await page.screenshot({ path: `test-results/shots/log-full-${w}x${h}.png` });
    const close = page.locator('#tabledrawer').getByRole('button', { name: 'Close the log' });   // PD-460: the sheet's own ✕
    expect(await close.evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(40);
    await close.click(); await expect(full).toHaveCount(0);
    expect(errs).toEqual([]);
  });

test('watching bots fight fills the log with hits, and the DM alone reads armour and HP', async ({ app, page }) => {
  test.setTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page);
  await justMe(page);
  const card = page.locator('#tabledrawer [data-key="sceneroll"]');
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(i + 1); }
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'ludicrous' }));
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await expect(card).toBeVisible(); await card.locator('select[aria-label="DM decisions"]').selectOption('auto');   // PD-466: the bots play on their own
   
  for (const [id, v] of Object.entries({ place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 })) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(v));
  await card.locator('[data-begin]').click();
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.events || []).filter(e => ['hit', 'shot', 'crit', 'miss'].includes(e.k)).length), { timeout: 90000 }).toBeGreaterThanOrEqual(4);
  const s = await page.evaluate(() => ({ events: window.__pdTable.view().game.events, notes: Object.entries(localStorage).filter(([k]) => k.startsWith('md.table.dmnote.')).map(([, v]) => v).join() }));
  expect(JSON.stringify(s.events)).not.toMatch(/\bDC\b|\bAC\b|\bHP\b|Armour/); expect(s.notes).toMatch(/Armour \d+\./);
  for (const e of s.events.filter(e => ['hit', 'shot', 'crit', 'miss'].includes(e.k))) expect(e.d, 'every blow says what was rolled').toBeGreaterThan(0);
  await expect(page.locator('#tabledrawer [data-log] .ev').first()).toBeVisible(); await page.locator('#tabledrawer [data-log]').evaluate(e => e.scrollIntoView({ block: 'end' })); await page.waitForTimeout(500); await page.screenshot({ path: 'test-results/shots/log-watch-390x700.png' });
  expect(errs).toEqual([]);
});

test('the open log stands still while the fight goes on, counts what is new, and shows long texts whole', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await randomIntoParty(page);
  const say = (from, n) => page.evaluate(([from, n]) => { for (let i = from; i < from + n; i++) { const w = `line ${i} ${'and a long story about it '.repeat(8)}the end of ${i}`; window.__pdTable.submit('g/elog', { text: w, ev: { k: 'talk', w } }); } }, [from, n]);
  await say(100, 40); const strip = page.locator('#tabledrawer [data-log] .ev'); await expect(strip.first()).toContainText('line 139'); await strip.first().click();
  const full = page.locator('#tabledrawer .tlfull'), more = page.locator('#tabledrawer .tlmore'), line = full.locator('.tlone', { hasText: 'line 125 ' }); await expect(full).toContainText('the end of 139'); await expect(more).toHaveText('Latest ↓');
  expect(await line.locator('.tx').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0); await line.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  const y = async () => Math.round((await line.boundingBox()).y), was = await y(); await say(200, 45); await page.waitForTimeout(500);
  expect(await y()).toBe(was); await expect(more).toHaveText('New ↓'); await page.screenshot({ path: 'test-results/shots/log-still-390x700.png' });
  await more.click(); await expect(full.locator('.tlone').last()).toContainText('line 244'); await expect(more).toHaveText('Latest ↓'); await expect(full).toContainText('the end of 100');   // the table itself keeps 60, this device more
  expect(await page.evaluate(() => { const b = document.querySelector('#tabledrawer .sbody'); return b.scrollWidth - b.clientWidth; })).toBeLessThanOrEqual(0);
});
test('@quick a long name does not cut off what was rolled (playtest: "Unarmed strike damage (1d4 Martial Arts")', () => {
  let g = { ...game.init(), dm: 'dm' }; const name = 'Mehen Pepperfinger of the Long Road', what = 'Unarmed strike damage (1d4 Martial Arts)';
  g = red(g, 'g/seat', { card: { cid: 'mehen', name, cls: 'Monk', hp: { cur: 9, max: 9 }, speed: 30, ac: 13 } }); const had = Object.values(g.cards)[0].card.name;
  g = red(g, 'g/roll', { roll: { label: `${had} ${what}`, notation: '1d4+2', total: 5, faces: [3], detail: '1d4: 3 + 2' } });
  expect(g.events.at(-1)).toMatchObject({ k: 'roll', a: 'c:mehen', w: what }); expect(g.feed.at(-1).label).toBe(`${had} ${what}`);
});
