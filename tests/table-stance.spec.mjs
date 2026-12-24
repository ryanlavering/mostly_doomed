// PD-413, step 3: Dodge, Help, Hide and Ready do something: attacks ask stance.js for advantage and disadvantage, and each lasts as long as the rules say.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { edges, edgeText, stanceOf, stanceWords, dodgesSave, watchers } from '../src/table/stance.js';
import { legalActions } from '../src/table/palette.js';
import { opposite, tacticsFor } from '../src/table/conds.js';
import { attackNow, pickAttack } from '../src/table/attack.js';
import { playTurn, tickBots } from '../src/table/botrun.js';

let n = 0; const red = (g, k, d, a = 'p1') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }), wait = ms => new Promise(r => setTimeout(r, ms));
/** Vex (p1) at 1,1 and Pia (p2) at 1,3; Orc 1 at orcX,1; a wall down column 5 when asked. Order: Vex, Pia, Orc 1. */
function fight({ orcX = 2, wall = false } = {}) {
  const m = makeMap(14, 6); if (wall) for (let y = 0; y < 5; y++) setKind(m, 5, y, 's'); let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(m), label: 'T' }, 'dm');
  for (const [cid, name, a, y] of [['a', 'Vex', 'p1', 1], ['b', 'Pia', 'p2', 3]]) { g = red(g, 'g/card', { card: { cid, name, hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, a); g = red(g, 'g/place', { key: 'c:' + cid, x: 1, y }, 'dm'); }
  g = red(g, 'g/place', { key: 'm:Orc 1', x: orcX, y: 1 }, 'dm'); g = red(g, 'g/enc', {}, 'dm');
  return red(g, 'g/init', { rolls: ['c:a', 'c:b', 'm:Orc 1'].map((key, i) => ({ key, total: 20 - i })) }, 'dm');
}
const end = (g, k = 1) => { for (let i = 0; i < k; i++) g = red(g, 'g/endturn', {}, 'dm'); return g; }, words = (g, a, b, why) => edgeText(edges(g, a, b, why));
const pdOf = (o = {}) => ({ bag: { characters: [{ id: 'a', name: 'Vex', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'Orc 1', ac: 10, hp: { cur: 40, max: 40 } }] } }, save() {}, attacksOf: () => [{ key: 'atk:s', label: 'Longsword attack', reach: 5, bonus: 5, damageKey: 'dmg:s' }], monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }), ...o });
const tableOf = (g, me = 'dm') => { const T = { g, sent: [], t: { view: () => ({ me, host: 'dm', game: T.g }), submit: (k, d) => { T.sent.push([k, d]); T.g = red(T.g, k, d, me); } } }; return T; };

test('@quick Dodge: attacks on the dodger have disadvantage until its next turn, Dexterity saves have advantage, and falling ends it', () => {
  let g = red(fight(), 'g/stance', { key: 'c:a', act: 'dodge' }); expect(g.enc.acts['c:a'].action).toBe(true); expect(g.elog.at(-1)).toMatch(/Vex dodges/);
  expect(red(g, 'g/stance', { key: 'c:a', act: 'dodge' })).toBe(g); expect(red(fight(), 'g/stance', { key: 'c:a', act: 'dodge' }, 'p2').enc.stance).toEqual({}); expect(red(fight(), 'g/stance', { key: 'c:b', act: 'dodge' }, 'p2').enc.stance).toEqual({});   // the action, the owner, the turn
  g = end(g, 2); expect(words(g, 'm:Orc 1', 'c:a')).toBe('disadvantage: Vex is dodging'); expect(dodgesSave(g, 'c:a', 'dex')).toBe(true); expect(dodgesSave(g, 'c:a', 'con')).toBe(false); expect(stanceWords(g, 'c:a')).toEqual(['dodging']);
  expect(stanceOf(red(g, 'g/down', { key: 'c:a' }, 'dm'), 'c:a')).toEqual({}); expect(red(g, 'g/down', { key: 'c:a' }, 'dm').enc.stance).toEqual({}); expect(words(end(g), 'm:Orc 1', 'c:a')).toBe('');
});

// The owner, 2026-12-23: "When two or more players are on opposite sides of an enemy that's a special condition (surrounded?) and gives bonus to attacks, right?" An optional rule of 5e: a house rule here, off to start with.
test('@quick flanking: off unless the house rule is on; opposite sides or corners, melee, a friend who can fight; monsters too', () => {
  const at = (x, y, sz = 1) => ({ x, y, sz }), q = at(5, 5), big = at(5, 5, 2);
  for (const [a, b, yes] of [[at(4, 5), at(6, 5), true], [at(4, 4), at(6, 6), true], [at(5, 4), at(5, 6), true], [at(4, 5), at(5, 4), false], [at(4, 5), at(6, 4), false], [at(4, 4), at(6, 4), false]]) expect(opposite(a, b, q), JSON.stringify([a, b])).toBe(yes);
  for (const [a, b, yes] of [[at(4, 5), at(7, 6), true], [at(4, 4), at(7, 7), true], [at(5, 4), at(6, 7), true], [at(4, 5), at(5, 4), false], [at(4, 4), at(7, 4), false]]) expect(opposite(a, b, big), 'large ' + JSON.stringify([a, b])).toBe(yes);
  let g = red(fight(), 'g/place', { key: 'c:b', x: 3, y: 1 }, 'dm'); const sword = { label: 'Longsword', reach: 5 }, bow = { label: 'Shortbow', ranged: true }, adv = (g, a, b, x = sword, able) => tacticsFor(g, a, b, x, null, null, able).adv;
  expect(adv(g, 'c:a', 'm:Orc 1')).toEqual([]);
  g = { ...g, allow: { ...(g.allow || {}), flank: 'adv' } }; expect(adv(g, 'c:a', 'm:Orc 1')).toEqual(['flanking']); expect(adv(g, 'c:b', 'm:Orc 1')).toEqual(['flanking']); expect(adv(g, 'c:a', 'm:Orc 1', bow)).toEqual([]); expect(adv(g, 'c:a', 'm:Orc 1', sword, () => false)).toEqual([]);
  expect(adv(red(g, 'g/down', { key: 'c:b' }, 'dm'), 'c:a', 'm:Orc 1')).toEqual([]);
  const ring = { ...g, pos: { 'm:Orc 1': at(4, 2), 'm:Orc 2': at(6, 2), 'c:a': at(5, 2), 'c:b': at(9, 4) } }; expect(adv(ring, 'm:Orc 1', 'c:a')).toEqual(['flanking']); expect(adv({ ...ring, enc: { ...ring.enc, down: { 'm:Orc 2': true } } }, 'm:Orc 1', 'c:a')).toEqual([]);
  expect(pickAttack(g, 'c:a', pdOf()).edge).toBe('advantage: flanking');   // the strip says it before the roll
});

test('@quick Help: the next attack by an ally on that foe has advantage, once; not after the helper\'s next turn, and only for a foe beside them', () => {
  expect(red(fight({ orcX: 4 }), 'g/stance', { key: 'c:a', act: 'help', on: 'm:Orc 1' }).enc.acts).toEqual({});
  const g = end(red(fight(), 'g/stance', { key: 'c:a', act: 'help', on: 'm:Orc 1' })); expect(words(g, 'c:b', 'm:Orc 1')).toBe('advantage: Vex helps'); expect(words(g, 'c:a', 'm:Orc 1')).toBe(''); expect(words(g, 'm:Orc 1', 'c:b')).toBe('');
  expect(words(g, 'c:b', 'm:Orc 1', 'long range')).toBe('advantage (Vex helps) and disadvantage (long range) cancel');
  expect(words(red(g, 'g/struck', { key: 'c:b', target: 'm:Orc 1' }, 'p2'), 'c:b', 'm:Orc 1')).toBe(''); expect(words(end(g, 2), 'c:b', 'm:Orc 1')).toBe('');
});

test('@quick Hide: not in view of a foe; Stealth must beat the passive Perception; an attack or a foe\'s clear view ends it', () => {
  const open = fight({ orcX: 9 }), shut = fight({ orcX: 9, wall: true }), hide = (g, total, dc = 11) => red(g, 'g/stance', { key: 'c:a', act: 'hide', total, dc });
  expect(watchers(open, 'c:a')).toEqual(['m:Orc 1']); expect(hide(open, 20)).toBe(open); expect(stanceOf(hide(shut, 11), 'c:a')).toEqual({}); expect(hide(shut, 11).elog.at(-1)).toMatch(/is noticed/); expect(hide(shut, 11).enc.acts['c:a'].action).toBe(true);
  let g = end(hide(shut, 12), 3); expect(stanceWords(g, 'c:a')).toEqual(['hidden']); expect(words(g, 'c:a', 'm:Orc 1')).toBe('advantage: unseen');   // it holds over the next turns
  expect(stanceOf(red(g, 'g/struck', { key: 'c:a', target: 'm:Orc 1' }), 'c:a')).toEqual({});
  const near = g => red(g, 'g/place', { key: 'm:Orc 1', x: 3, y: 1 }, 'dm'), seen = near(g); expect(stanceWords(seen, 'c:a')).toEqual([]); expect(seen.elog.at(-1)).toBe('Orc 1 spots Vex.');   // at once (owner, 2026-12-23)
  let out = red(end(g, 3), 'g/move', { key: 'c:a', path: [{ x: 1, y: 2 }] }); expect(stanceWords(out, 'c:a')).toEqual(['hidden']);   // a step that stays behind the wall
  g = near(red(g, 'g/allowset', { peek: 'turn' }, 'dm')); expect(stanceWords(g, 'c:a')).toEqual(['hidden']); g = end(g); expect(stanceWords(g, 'c:a')).toEqual([]);   // the house rule: until the turn is over
});

test('@quick Ready: an attack on another turn costs the reaction; it is lost at the next turn and cannot follow an opportunity attack', () => {
  const g0 = fight({ orcX: 6 }), set = o => red(g0, 'g/stance', { key: 'c:a', act: 'ready', text: 'it comes close', ft: 5, ...o }); expect(set({ text: ' ' })).toBe(g0); expect(set({ ft: 2 })).toBe(g0);
  let g = set({}); expect(g.elog.at(-1)).toBe('Vex readies an attack for when it comes close.'); expect(red(g, 'g/ready', { key: 'c:a', act: 'go' })).toBe(g); g = end(g, 2);
  const used = red(g, 'g/ready', { key: 'c:a', act: 'go' }); expect(used.reacted['c:a']).toBeDefined(); expect(stanceOf(used, 'c:a')).toEqual({}); expect(red({ ...g, reacted: { 'c:a': 1 } }, 'g/ready', { key: 'c:a', act: 'go' }).enc.stance).toEqual(g.enc.stance);
  const passed = red(g, 'g/ready', { key: 'c:a', act: 'wait' }); expect(stanceOf(passed, 'c:a').ready.hush).toBe(true); expect(stanceOf(end(g), 'c:a')).toEqual({});
});

test('@quick the palette offers all four with a reason when one cannot be done, and the reducer agrees', () => {
  const by = (g, pd = pdOf()) => Object.fromEntries(legalActions(g, 'c:a', pd).map(a => [a.id, a]));
  const near = by(fight()); expect(near.dodge.ok).toBe(true); expect(near['help:m:Orc 1']).toMatchObject({ ok: true, label: 'Help against Orc 1' }); expect(near.hide.why).toBe('Orc 1 can see you.'); expect(near.ready).toMatchObject({ ok: true, ft: 5 });
  const far = by(fight({ orcX: 9, wall: true })); expect(far.help.why).toBe('No foe is next to you.'); expect(far.hide.ok).toBe(true);
  const op = a => a.id === 'dodge' ? { act: 'dodge' } : a.id.startsWith('help') ? { act: 'help', on: a.on } : a.id === 'hide' ? { act: 'hide', total: 15, dc: 10 } : a.id === 'ready' ? { act: 'ready', text: 'x', ft: a.ft } : null;
  for (const o of [{}, { orcX: 9 }, { orcX: 9, wall: true }]) for (const g of [fight(o), red(fight(o), 'g/eact', { key: 'c:a', act: 'action' })]) { let seen = 0; for (const a of Object.values(by(g))) { const d = op(a); if (!d) continue; seen++; expect(red(g, 'g/stance', { key: 'c:a', ...d }) !== g, `${a.id}: ${a.why}`).toBe(a.ok); } expect(seen).toBe(4); }
});

test('@quick the dice follow: two d20 for a monster against a dodger, advantage passed to the sheet for a helped character, and the line says why', () => {
  const g = end(red(fight(), 'g/stance', { key: 'c:a', act: 'dodge' }), 2), T = tableOf(g), said = [], dice = [0.95, 0.1]; let i = 0;
  playTurn(T.t, T.g, 'm:Orc 1', pdOf(), { rng: () => dice[i++ % 2], say: x => said.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); expect(said.join()).toMatch(/Orc 1 attacks Vex with Axe \(disadvantage: Vex is dodging; d20: 20 and 3\): 8 misses/);
  const H = tableOf(red(red(fight(), 'g/place', { key: 'c:b', x: 2, y: 2 }, 'dm'), 'g/eact', { key: 'c:a', act: 'bonus' })), asked = []; H.g = { ...H.g, enc: { ...H.g.enc, stance: { 'c:b': { help: 'm:Orc 1' } } } };
  playTurn(H.t, H.g, 'c:a', pdOf({ rollAttack: (c, k, o) => { asked.push([k, o]); return { ok: true, total: 15 }; } }), { say: x => said.push(x), steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:s' }] });
  expect(asked[0]).toEqual(['atk:s', { adv: true, dis: false, why: 'Pia helps' }]); expect(said.at(-1)).toMatch(/Vex hits Orc 1 with Longsword \(advantage: Pia helps\)/); expect(H.g.enc.stance).toEqual({});
});

test('a monster that walks into reach waits for the readied attack; "Not now" lets it go on', async () => {
  for (const pass of [false, true]) {
    const T = tableOf(end(red(fight({ orcX: 6 }), 'g/stance', { key: 'c:a', act: 'ready', text: 'it comes close', ft: 5 }), 2)), pd = pdOf({ rollAttack: () => ({ ok: true, total: 15 }) }), state = { done: `1:2:m:Orc 1` }, opts = { rng: () => 0.5, delay: 0 }, said = [];
    playTurn(T.t, T.g, 'm:Orc 1', pd, { rng: () => 0.5, step: 30 }); expect(T.g.pos['m:Orc 1'].x).toBe(2); await wait(60); tickBots(T.t, T.g, pd, state, opts); await wait(30);
    expect(T.sent.some(([k]) => k === 'g/eact')).toBe(false);
    if (pass) T.t.submit('g/ready', { key: 'c:a', act: 'wait' }); else { expect(attackNow(T.t, T.g, 'c:a', pd, x => said.push(x), {}, false, true)).toBe(true); expect(said.join()).toMatch(/Vex hits Orc 1 with Longsword \(readied\)/); expect(T.g.enc.acts['c:a']).toBeUndefined(); expect(T.g.reacted['c:a']).toBeDefined(); }
    tickBots(T.t, T.g, pd, state, opts); await wait(30); expect(T.sent.some(([k]) => k === 'g/eact')).toBe(true);
    await wait(40); tickBots(T.t, T.g, pd, state, opts); await wait(30); expect(T.sent.at(-1)[0]).toBe('g/endturn');   // and the turn is finished
  }
});

test('on a phone: Dodge, Ready with its trigger, and the readied attack on the monster\'s turn', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const o = window.__pd.charOps, t = window.__pdTable; o.edit(c, { class: 'Fighter', items: [], hp: { max: 20, cur: 20 } }); o.addItem(c, { name: 'Longsword', type: 'melee', equipped: true });
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 1 }); t.submit('g/enc', {}); }, cid);
  const turn = who => expect(async () => { const [k, u] = await page.evaluate(w => { const t = window.__pdTable, e = t.view().game.enc, a = e && e.phase === 'combat' && e.order[e.turn]; if (a && a[0] !== w) t.submit('g/endturn', {}); return [a, e && e.acts[a]]; }, who); expect(k && k[0]).toBe(who); expect(u || {}).toEqual({}); }).toPass({ timeout: 30000 });
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), more = strip.getByRole('button', { name: 'More…' });
  const inside = async () => { expect(await strip.evaluate(x => [...x.querySelectorAll('button, select, input')].filter(q => { const r = q.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 1); }).map(q => q.textContent))).toEqual([]); expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); };
  await turn('c'); await more.click(); await expect(pal.getByRole('button', { name: /^Hide/ })).toBeDisabled(); await expect(pal).toContainText('Orc 1 can see you.'); await inside(); expect(await pal.locator('.palbtns button').evaluateAll(l => l.filter(b => { const r = b.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b); const q = t.getBoundingClientRect(); return q.top < r.top + 3 || q.bottom > r.bottom - 3; }).map(b => b.textContent))).toEqual([]);   // the hint has room inside its button
  await page.screenshot({ path: 'test-results/shots/pd413-stance-more.png' });
  await pal.getByRole('button', { name: /^Dodge/ }).click(); await expect(page.locator('#tabledrawer [data-log]')).toContainText('dodges'); await expect(page.locator('#tabledrawer [data-stance]')).toHaveText('dodging');
  await turn('m'); await turn('c'); await expect(page.locator('#tabledrawer [data-stance]')).toHaveCount(0);
  await more.click(); await pal.getByRole('button', { name: /^Ready an attack/ }).click(); const when = page.locator('#tabledrawer').getByLabel('Attack when'); await when.fill('the orc steps up'); await inside(); await page.screenshot({ path: 'test-results/shots/pd413-ready-form.png' });
  await page.locator('#tabledrawer').getByRole('button', { name: 'Ready it' }).click(); await expect(page.locator('#tabledrawer [data-log]')).toContainText('readies an attack for when the orc steps up'); await turn('m');
  const box = strip.locator('[data-ready]'); await expect(box).toContainText('attack when the orc steps up'); await expect(box.getByRole('button', { name: 'Strike' })).toBeDisabled();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc 1', x: 2, y: 1 })); await expect(box.getByRole('button', { name: 'Strike' })).toBeEnabled(); await expect(box).toContainText('reaction'); await inside(); await page.screenshot({ path: 'test-results/shots/pd413-ready-go.png' });
  await box.getByRole('button', { name: 'Strike' }).click(); await expect(page.locator('#tabledrawer [data-log]')).toContainText('(readied)'); await expect(box).toHaveCount(0);
});

// Run 12, friction 004: a failed save against Vicious Mockery did damage and nothing else; the target's next attack then came up critical.
test('@quick Vicious Mockery: disadvantage on the next attack only, gone at the end of its next turn, and with a corrected save', () => {
  const mock = (g, ok = false) => { g = red(g, 'g/tpl', { shape: 'sphere', x: 2, y: 1, dir: 0, size: 5, spell: 'Vicious Mockery', save: 'wis', dc: 11, on: 'm:Orc 1', dmg: '1d4', type: 'psychic' }, 'dm'); const id = g.tpl.at(-1).id; return [red(g, 'g/tplsave', { id, key: 'm:Orc 1', ok }, 'dm'), id]; };
  const [g, id] = mock(fight()); expect(g.enc.stance['m:Orc 1']).toEqual({ mocked: {} }); expect(g.elog.at(-1)).toBe('Orc 1 has disadvantage on their next attack.'); expect(mock(fight(), true)[0].enc.stance).toEqual({});
  expect(red(g, 'g/tplsave', { id, key: 'm:Orc 1', ok: true }, 'dm').enc.stance).toEqual({});
  let h = g; while (h.enc.order[h.enc.turn] !== 'm:Orc 1') h = end(h); expect(words(h, 'm:Orc 1', 'c:a')).toBe('disadvantage: Orc 1 is stung by Vicious Mockery');   // still there when its turn comes
  expect(words(end(h), 'm:Orc 1', 'c:a')).toBe('');   // it did not attack: over with its turn
  const T = tableOf(h), said = [], dice = [0.95, 0.1]; let i = 0; playTurn(T.t, T.g, 'm:Orc 1', pdOf(), { rng: () => dice[i++ % 2], say: x => said.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] });
  expect(said.join()).toMatch(/\(disadvantage: Orc 1 is stung by Vicious Mockery; d20: 20 and 3\): 8 misses/); expect(T.sent.some(([k]) => k === 'g/struck')).toBe(true); expect(words(T.g, 'm:Orc 1', 'c:a')).toBe('');
});

// PD-419: the DM chooses what a monster attacks with, and whom, the fallen included.
test('@quick a monster at the fallen: offered last, with advantage, and a hit from next to them is critical: two failed death saves', () => {
  let g = red(fight(), 'g/down', { key: 'c:a' }, 'dm'); while (g.enc.order[g.enc.turn] !== 'm:Orc 1') g = end(g);
  const p = pickAttack(g, 'm:Orc 1', pdOf()); expect(p.attack.key).toBe('m0'); expect(p.foes.at(-1)).toMatchObject({ k: 'c:a', down: true }); expect(p.target).not.toBe('c:a');
  expect(pickAttack(g, 'm:Orc 1', pdOf(), { target: 'c:a' })).toMatchObject({ target: 'c:a', edge: 'advantage: Vex is unconscious' });
  expect(pickAttack({ ...g, dying: { 'c:a': { s: 0, f: 3, st: 'dead' } } }, 'm:Orc 1', pdOf()).foes.some(f => f.k === 'c:a')).toBe(false);
  const T = tableOf(g), said = [], dice = [0.6, 0.5]; let i = 0; attackNow(T.t, g, 'm:Orc 1', pdOf(), x => said.push(x), { target: 'c:a' });
  if (/ hits /.test(said.join())) { expect(said.join()).toContain('(critical)'); expect(T.g.dying['c:a'].f).toBeGreaterThanOrEqual(2); } else expect(T.g.dying['c:a'].f).toBe(0);
  const U = tableOf(g), told = []; playTurn(U.t, U.g, 'm:Orc 1', pdOf(), { rng: () => dice[i++ % 2], say: x => told.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); expect(told.join()).toMatch(/hits Vex with Axe \(critical\) \(advantage: Vex is unconscious; d20: 13 and 11\).*two failed death saves/); expect(U.g.dying['c:a'].f).toBe(2);
  expect(U.g.enc.acts['m:Orc 1'].action).toBe(true); expect(U.sent.some(([k]) => k === 'g/struck')).toBe(false);
  const W = tableOf({ ...g, cards: { ...g.cards, p1: { ...g.cards.p1, card: { ...g.cards.p1.card, hp: { cur: 0, max: 1 } } } } }), end1 = []; i = 0; playTurn(W.t, W.g, 'm:Orc 1', pdOf(), { rng: () => dice[i++ % 2], say: x => end1.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); expect(end1.join()).toContain('kills outright'); expect(W.g.dying['c:a'].st).toBe('dead');   // damage of the full maximum
});

test('@quick a monster run by hand has one action: neither Attack nor Play turn gives a second attack (run 13 friction 006)', () => {
  let g = fight(); while (g.enc.order[g.enc.turn] !== 'm:Orc 1') g = end(g);
  const T = tableOf(g), hits = () => T.sent.filter(([k, d]) => k === 'g/eact' && d.act === 'action').length, step = { rng: () => 0.6, say() {}, steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] };
  playTurn(T.t, T.g, 'm:Orc 1', pdOf(), step); expect(hits()).toBe(1); playTurn(T.t, T.g, 'm:Orc 1', pdOf(), step); playTurn(T.t, g, 'm:Orc 1', pdOf(), step); expect(hits()).toBe(1);   // also when the tap still held the old state
  playTurn(T.t, T.g, 'm:Orc 1', pdOf(), { rng: () => 0.6, say() {} }); expect(hits()).toBe(1); expect(T.sent.at(-1)[0]).toBe('g/endturn'); expect(T.g.enc.order[T.g.enc.turn]).not.toBe('m:Orc 1');
});
