// PD-370: the strip shows the weapon and the target before Attack rolls, and both can be changed; long range has disadvantage; the off-hand attack is a bonus action.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';
import { whyNot, hampered } from '../src/table/range.js';
import { pickAttack, offHand } from '../src/table/attack.js';
import { playTurn } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { attacksOf } from '../src/hooks.js';
import { sheetRolls, inHand } from '../src/characters.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';

const find = l => n => l.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null, ref = { weapon: find(P.weapons), spell: find(P.spells), armor: find(P.armor) };
const map = { w: 90, h: 5, cells: Array(450).fill('o') }, at = (x, y = 2) => ({ x, y, sz: 1 });
const sword = { key: 'atk:s', label: 'Longsword attack', reach: 5, bonus: 5, damageKey: 'dmg:s' }, dagger = { key: 'atk:d', label: 'Dagger attack', reach: 5, range: 20, long: 60, thrown: true, bonus: 6, damageKey: 'dmg:d' }, bow = { key: 'atk:b', label: 'Shortbow attack', ranged: true, reach: 5, range: 80, long: 320, bonus: 6, damageKey: 'dmg:b' };
const world = (foes, acts = {}) => ({ map, mode: {}, cards: { s: { seat: true, card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 } } } }, pos: { 'c:a': at(1), ...Object.fromEntries(Object.entries(foes).map(([k, x]) => ['m:' + k, at(x)])) }, enc: { phase: 'combat', order: ['c:a'], turn: 0, round: 1, acts: { 'c:a': acts }, down: {} } });
const host = (attacks, hands = []) => ({ bag: { characters: [{ id: 'a', name: 'Vex', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'A', ac: 10, hp: { cur: 30, max: 30 } }, { name: 'B', ac: 10, hp: { cur: 30, max: 30 } }] } }, save() {}, attacksOf: () => attacks, handsOf: () => hands, monsterInfo: () => ({ speed: 30, attacks: [] }) });

test('@quick long range is allowed with disadvantage, and so is a shot with a foe at your side', () => {
  expect(whyNot(map, at(1), at(7), dagger)).toMatch(/30 ft/); expect(whyNot(map, at(1), at(7), dagger, true)).toBeNull(); expect(whyNot(map, at(1), at(14), dagger, true)).toMatch(/reaches 60 ft/);
  expect(hampered(at(1), at(7), dagger)).toMatch(/long range \(over 20 ft\)/); expect(hampered(at(1), at(4), dagger)).toBe(''); expect(hampered(at(1), at(2), dagger, [at(2)])).toBe('');
  expect(hampered(at(1), at(5), bow, [at(5)])).toBe(''); expect(hampered(at(1), at(5), bow, [at(5), at(2)])).toMatch(/next to you/); expect(hampered(at(1), at(30), bow)).toMatch(/over 80 ft/);
});

test('@quick spell attacks reach as far as the spell says; one that needs a slot is marked', () => {
  const ch = { system: '5e', level: 3, class: 'Wizard', stats: { int: { base: 16 } }, items: ['Fire Bolt', 'Guiding Bolt'].map((n, i) => ({ id: 'i' + i, name: 'Scroll of ' + n, type: 'scroll' })) }, a = attacksOf(ch, ref), by = n => a.find(x => x.label.startsWith(n));
  expect(by('Fire Bolt')).toMatchObject({ ranged: true, range: 120, spell: true }); expect(by('Fire Bolt').slot).toBeUndefined(); expect(by('Guiding Bolt')).toMatchObject({ range: 120, slot: 1 });
});

test('@quick the pick: nearest foe in reach by default, the person\'s own weapon and target when chosen, a plain reason when it cannot be', () => {
  const g = world({ A: 2, B: 5 }), pd = host([sword, dagger]);
  expect(pickAttack(g, 'c:a', pd)).toMatchObject({ target: 'm:A', attack: { key: 'atk:s' }, dis: '' });
  expect(pickAttack(g, 'c:a', pd, { attack: 'atk:d' })).toMatchObject({ target: 'm:A', attack: { key: 'atk:d' } });
  expect(pickAttack(g, 'c:a', pd, { target: 'm:B' })).toMatchObject({ target: 'm:B', attack: { key: 'atk:d' } });   // only the dagger gets there
  const no = pickAttack(g, 'c:a', pd, { attack: 'atk:s', target: 'm:B' }); expect(no).toMatchObject({ target: 'm:B', attack: { key: 'atk:s' } }); expect(no.why).toMatch(/20 ft away/);
  expect(pickAttack(g, 'c:a', pd).foes.map(f => f.d)).toEqual([5, 20]); expect(pickAttack(world({ A: 8 }), 'c:a', pd).dis).toMatch(/long range/);
  expect(pickAttack(g, 'c:a', host([{ ...bow, slot: 1, key: 'satk:x' }, bow])).attack.key).toBe('atk:b');
});

test('@quick a long shot rolls with disadvantage and the line says so', () => {
  const asked = [], said = [], pd = { ...host([bow]), rollAttack: (c, k, o) => { asked.push([k, o]); return { ok: true, total: 15 }; } }, g = world({ A: 30 });
  playTurn({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit() {} }, g, 'c:a', pd, { say: x => said.push(x), steps: [{ t: 'attack', target: 'm:A', attack: 'atk:b' }] });
  expect(asked[0]).toMatchObject(['atk:b', { dis: true, why: expect.stringMatching(/long range/) }]); expect(said.join()).toMatch(/hits A with Shortbow.*disadvantage: long range/);
});

test('@quick the off-hand attack: two light weapons, after the action attacked with one, as a bonus action without the modifier', () => {
  const H = (n, x = {}) => ({ id: n, name: n, key: 'atk:' + n, kind: 'weapon', state: 'held', light: true, ranged: false, ...x }), A = n => ({ ...sword, key: 'atk:' + n, label: n + ' attack', damageKey: 'dmg:' + n }), pd = host([A('x'), A('y')], [H('x'), H('y')]);
  expect(offHand(world({ A: 2 }), 'c:a', pd)).toEqual([]);
  const g = world({ A: 2 }, { action: true, atk: 'atk:y' }); expect(offHand(g, 'c:a', pd).map(h => h.id)).toEqual(['x']);
  expect(offHand(world({ A: 2 }, { action: true }), 'c:a', pd)).toEqual([]); expect(offHand(world({ A: 2 }, { action: true, bonus: true, atk: 'atk:y' }), 'c:a', pd)).toEqual([]);
  expect(offHand(g, 'c:a', host([], [H('x', { light: false }), H('y')]))).toEqual([]); expect(offHand(g, 'c:a', host([], [H('x'), H('y', { state: 'dropped' })])).map(h => h.id)).toEqual(['x']);   // the first one was thrown
  const sent = [], asked = [], said = []; pd.rollAttack = (c, k, o) => { asked.push([k, o]); return { ok: true, total: 15 }; };
  playTurn({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => sent.push([k, d]) }, g, 'c:a', pd, { say: x => said.push(x), steps: [{ t: 'attack', target: 'm:A', attack: 'atk:x', off: true }] });
  expect(sent[0]).toEqual(['g/eact', { key: 'c:a', act: 'bonus' }]); expect(asked[1]).toEqual(['dmg:x', { offhand: true }]); expect(said.join()).toMatch(/with x \(off hand\)/);
  const ch = { system: '5e', level: 1, class: 'Rogue', stats: { dex: { base: 16 } }, items: ['Shortsword', 'Dagger'].map((n, i) => ({ id: 'i' + i, name: n, type: 'melee', equipped: true })) }, rows = sheetRolls(ch, ref), row = i => rows.find(r => r.key === 'dmg:i' + i);
  expect([row(0).bonus, row(1).bonus]).toEqual([3, 0]); expect([inHand(row(0), true).bonus, inHand(row(1), false).bonus]).toEqual([0, 3]); expect(inHand(row(0), false)).toBe(row(0)); expect(inHand(row(1), false).label).not.toMatch(/off-hand/);
});

test('on a phone: weapon and target show before the roll, a choice survives redraws, then the off-hand attack; the open sheet follows the table', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' }); await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await page.getByRole('button', { name: 'Create map' }).click(); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const pd = window.__pd, o = pd.charOps, t = window.__pdTable; o.edit(c, { class: 'Fighter', stats: { ...o.find(c).stats, dex: { base: 16 }, str: { base: 10 } }, items: [] }); for (const n of ['Shortsword', 'Dagger']) o.addItem(c, { name: n, type: 'melee', equipped: true });
    pd.bag.init = { round: 1, turn: 0, rows: ['Orc 1', 'Orc 2'].map(name => ({ name, kind: 'npc', total: 0, ac: 1, hp: { cur: 90, max: 90 } })) }; pd.save();
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 2, y: 1 }); t.submit('g/place', { key: 'm:Orc 2', x: 5, y: 1 }); t.submit('g/enc', {}); }, cid);
  const strip = page.locator('#tabledrawer [data-now]'), box = strip.locator('[data-attack]'), wep = box.getByLabel('Attack with'), foe = box.getByLabel('Target');
  await expect(async () => { const k = await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a[0] === 'm') t.submit('g/endturn', {}); return a; }); expect(k).toBe('c:' + cid); }).toPass({ timeout: 40000 });
  await expect(foe).toHaveValue('m:Orc 1', { timeout: 20000 }); await expect(box).toContainText('to hit'); await expect(wep.locator('option:checked')).toHaveText('Shortsword');
  await foe.selectOption('m:Orc 2'); await expect(wep.locator('option:checked')).toHaveText('Dagger');   // the sword does not reach
  await wep.selectOption({ label: 'Shortsword' }); await expect(box).toContainText('Out of reach: that foe is 20 ft away.');
  await foe.selectOption('m:Orc 1'); await page.evaluate(() => window.__pdTable.emit('state')); await wep.selectOption({ label: 'Dagger' }); await page.evaluate(() => window.__pdTable.emit('state')); await expect(wep.locator('option:checked')).toHaveText('Dagger');
  await expect(async () => { await page.screenshot({ path: 'test-results/shots/pd370-choose.png' }); }).toPass();
  await strip.getByRole('button', { name: 'Attack', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.join('|'))).toMatch(/(hits|attacks) Orc 1 with Dagger/);
  const off = strip.getByRole('button', { name: 'Off-hand: Shortsword' }); await expect(off).toBeVisible(); await expect(box).toContainText('bonus action');
  await page.screenshot({ path: 'test-results/shots/pd370-offhand.png' });
  await off.click(); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.join('|'))).toMatch(/Orc 1 with Shortsword \(off hand\)/);
  await expect(off).toHaveCount(0); expect(await page.evaluate(c => window.__pdTable.view().game.enc.acts['c:' + c], cid)).toMatchObject({ action: true, bonus: true });
  expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(1);
  // PD-367: the next turn, a step out of reach: the warning and Disengage are on the board, in view, and do not cover the step
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/endturn', {}); }, cid);
  await expect(async () => { const [k, u] = await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc, a = e.order[e.turn]; if (a[0] === 'm') t.submit('g/endturn', {}); return [a, e.acts[a]]; }); expect(k).toBe('c:' + cid); expect((u || {}).action).toBeFalsy(); }).toPass({ timeout: 20000 });
  const note = page.locator('#tabledrawer [data-oanote]');
  for (const [x, y] of [[1, 4], [4, 3], [7, 3], [0, 3]]) {
    await expect(async () => { await page.evaluate(([c, x1, y1]) => { const cv = document.querySelector('canvas[data-map]'), W = +cv.dataset.w; cv.scrollIntoView({ block: 'end' }); const tap = (cx, cy) => { const v = document.querySelector('canvas[data-map]'), r = v.getBoundingClientRect(), C = r.width / W, o = { bubbles: true, pointerId: 1, isPrimary: true, clientX: r.left + (cx + .5) * C, clientY: r.top + (cy + .5) * C }; v.dispatchEvent(new PointerEvent('pointerdown', o)); v.dispatchEvent(new PointerEvent('pointerup', o)); }; const p = window.__pdTable.view().game.pos['c:' + c]; tap(p.x, p.y); tap(x1, y1); }, [cid, x, y]); await expect(note).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 15000 });
    await expect(note).toContainText('can attack if you go'); await page.waitForTimeout(100);
    const o = await page.evaluate(([x1, y1]) => { const n = document.querySelector('[data-oanote]').getBoundingClientRect(), cv = document.querySelector('canvas[data-map]'), r = cv.getBoundingClientRect(), C = r.width / +cv.dataset.w, s = document.querySelector('#tabledrawer [data-now]').getBoundingClientRect(), cx = r.left + (x1 + .5) * C, cy = r.top + (y1 + .5) * C; return { inView: n.top >= s.bottom - 1 && n.bottom <= innerHeight + 1 && n.left >= 0 && n.right <= innerWidth, covers: cx > n.left && cx < n.right && cy > n.top && cy < n.bottom }; }, [x, y]);
    expect(o).toEqual({ inView: true, covers: false });
    expect(await note.evaluate(n => n.scrollWidth <= n.clientWidth && n.offsetHeight < 80)).toBe(true);   // not squeezed (run 10, 011)
    if (y === 4) await page.screenshot({ path: 'test-results/shots/pd367-note.png' });
  }
  await note.getByRole('button', { name: 'Disengage' }).click(); await expect(note).toHaveCount(0);
  // the open sheet follows a change made at the table
  await page.evaluate(c => { window.__pd.chars.go('sheet', c); }, cid); await page.evaluate(() => { const d = document.querySelector('#bagsheet'); if (d.hidden) document.querySelector('#bagbtn').click(); }); await page.locator('#charlist .ch-subtab', { hasText: /^Items/ }).first().dispatchEvent('click');
  const eq = page.locator('#charlist input[type=checkbox]:checked'); await expect(eq).toHaveCount(2);
  await page.evaluate(c => import('/src/table/hands.js').then(m => { const pd = window.__pd, id = pd.handsOf(c).find(h => h.name === 'Dagger').id; m.doHand(window.__pdTable, 'c:' + c, 'drop', id); }), cid);
  
  await expect(eq).toHaveCount(1);
});

test('@quick a bot does not repeat an attack its foe was seen to be immune to', () => {
  const g = world({ Magmin: 8 }), me = { key: 'c:a', hp: 8, maxHp: 8, speed: 30, role: 'ranged', attacks: [{ key: 'satk:f', ranged: true, range: 120, type: 'fire' }, { key: 'satk:r', ranged: true, range: 60, type: 'cold' }] };
  const first = o => plan(g, me, o).find(s => s.t === 'attack').attack; expect(first({})).toBe('satk:f'); expect(first({ immune: (k, t) => t === 'fire' })).toBe('satk:r'); expect(first({ immune: () => true })).toBe('satk:f');   // nothing better: it still acts
});

test('the table card has the sheet\'s AC: armor and a shield in hand count (run 10 friction 003)', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  const card = () => page.evaluate(() => { const c = Object.values(window.__pdTable.view().game.cards).find(x => !x.away).card; return { ac: c.ac, cid: c.cid }; }), { cid } = await card();
  const gear = (list, stats) => page.evaluate(([c, l, s]) => { const o = window.__pd.charOps; o.edit(c, { class: 'Cleric', ac: undefined, stats: { ...o.find(c).stats, dex: { base: s } }, items: [] }); for (const [name, type] of l) o.addItem(c, { name, type, equipped: true }); }, [cid, list, stats]);
  await gear([['Shield', 'shield']], 10); await expect.poll(async () => (await card()).ac).toBe(12);
  await gear([['Shield', 'shield'], ['Chain mail', 'armor']], 10); await expect.poll(async () => (await card()).ac).toBe(18);
  expect(await page.evaluate(c => window.__pd.defenseOf(c).ac, cid)).toBe(18);
  await gear([], 16); await expect.poll(() => page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(x => !x.away).card.init)).toBe(3);   // the table rolls initiative with the sheet's bonus
  await page.evaluate(c => { window.__pd.chars.go('sheet', c); }, cid); await page.locator('#charlist .ch-subtab', { hasText: /^Spells/ }).first().dispatchEvent('click');
  await expect(page.locator('#chspellhead')).toHaveCount(1); expect(await page.locator('#charlist').innerText()).not.toMatch(/\bShield\b/);   // the item is not the spell (run 10, 007)
});

test('Restore on the device that holds the sheets gives back spell slots, the hand and Relentless Endurance (run 10 friction 004)', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await page.getByRole('button', { name: 'Create map' }).click(); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const r = await page.evaluate(async () => { const m = await import('/src/table/snapctl.js'), t = window.__pdTable, pd = window.__pd, o = pd.charOps, g = () => t.view().game, cid = Object.values(g().cards).find(c => !c.away).card.cid, now = () => { const c = o.find(cid); return JSON.stringify([c.hp.cur, (c.slots || {}).used || {}, c.pools || {}, c.items.map(i => i.equipped)]); };
    o.edit(cid, { species: 'Half-Orc', class: 'Cleric', level: 1, items: [], pools: undefined, slots: undefined, hp: { max: 9, cur: 9 } }); o.addItem(cid, { name: 'Mace', type: 'melee', equipped: true });
    const before = now(), snap = m.captureNow(t, g(), 'snap', 'here'); o.castSpell(cid, 1, 'Cure Wounds'); o.hp(cid, 'damage', 10); o.editItem(cid, o.find(cid).items[0].id, { equipped: false }); const mid = now();
    m.restoreSnap(t, g(), JSON.parse(JSON.stringify(snap))); return { before, mid, after: now() }; });
  expect(r.mid).toMatch(/^\[1,\{"1":1\},\{"relentless":1\},\[false\]\]$/); expect(r.after).toBe(r.before);
});
