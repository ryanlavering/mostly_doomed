// MD-50: Flurry of Blows, Channel Divinity (Turn Undead, Preserve Life), and bots who dash for the bonus action.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { powersOf } from '../src/rulesets/5e/powers.js';
import { turnable, shares, channelWhy, doChannel } from '../src/table/channel.js';
import { tickCast } from '../src/table/castrun.js';
import { spellsOn, tickBoons } from '../src/table/boons.js';
import { resolveRoll } from '../src/traits.js';
import { cleanBoons } from '../src/table/powers.js';
import { legalActions } from '../src/table/palette.js';
import { plan } from '../src/table/bots.js';
import { playTurn, meOf, hurt } from '../src/table/botrun.js';
import { game, reactorsFor } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls, level = 2, o = {}) => ({ id, name: id.toUpperCase(), system: '5e', class: cls, level, stats: { str: 14, dex: 14, con: 12, int: 10, wis: 16, cha: 10 }, hp: { cur: 20, max: 20 }, items: [], ...o });
function table(chars, foes, d = 20, extra = {}) {   // foes: [[name, x]]
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: c.level, hp: { ...c.hp }, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); foes.forEach(([k, x]) => { g = red(g, 'g/place', { key: 'm:' + k, x, y: 1 }); }); g = red(g, 'g/enc', {});
  g = red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...foes.map(([k], i) => ({ key: 'm:' + k, total: 5 - i }))] });
  const said = [], rows = foes.map(([name]) => ({ name, hp: { cur: 13, max: 13 }, ac: 12 })), find = id => chars.find(c => c.id === id);
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, dd) => { const o = g; g = red(g, k, dd); return g !== o; } };
  const pd = { bag: { characters: chars, init: { rows } }, save() {}, monsterInfo: m => ({ speed: 30, kind: /Skeleton|Wight/.test(m) ? 'undead' : 'humanoid', cr: /Wight/.test(m) ? '3' : '1/4', attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6' }] }), attacksOf: () => [{ key: 'atk:unarmed', label: 'Unarmed strike attack', reach: 5, damageKey: 'dmg:unarmed', bonus: 4 }], rollAttack: (c, k) => ({ ok: true, total: k.startsWith('dmg') ? 4 : d }),
    rollSave: () => ({ ok: true, total: 5, pass: false }), powersOf: id => powersOf(find(id)), usePower: (id, p, k) => { const c = find(id); c.pools = { ...(c.pools || {}), [p]: ((c.pools || {})[p] || 0) + k }; return { ok: true }; }, charOps: { find, hp: (id, how, k) => { const c = find(id); c.hp = { ...c.hp, cur: Math.min(c.hp.max, c.hp.cur + (how === 'heal' ? k : -k)) }; return { ok: true }; } }, healChar: (id, k) => { const c = find(id); c.hp = { ...c.hp, cur: Math.min(c.hp.max, c.hp.cur + k) }; return true; }, ...extra };
  return { t, pd, rows, said, find, get g() { return g; }, set g(v) { g = v; }, p: (id, kind) => powersOf(find(id)).find(x => x.kind === kind), saves: async () => { for (let i = 0; i < 4; i++) { tickCast(t, g, 'dm', true, pd); await new Promise(r => setTimeout(r, 5)); } } };
}

test('@quick who has them, from which level, and what they say', () => {
  const kinds = (c, l, o) => powersOf(hero('a', c, l, o)).filter(p => ['flurry', 'turn', 'share'].includes(p.kind)).map(p => [p.name, p.left, p.destroy]);
  expect(kinds('Monk', 1)).toEqual([]); expect(kinds('Monk', 3, { pools: { ki: 1 } })).toEqual([['Flurry of Blows', 2, undefined]]); expect(kinds('Cleric', 1)).toEqual([]); expect(kinds('Cleric', 2)).toEqual([['Turn Undead', 1, undefined]]);
  expect(kinds('Cleric', 6, { subclass: 'Life Domain' })).toEqual([['Turn Undead', 2, .5], ['Preserve Life', 2, undefined]]); expect(powersOf(hero('a', 'Cleric', 5)).find(p => p.kind === 'turn')).toMatchObject({ dc: 14, save: 'wis', range: 30, foe: 'undead' }); expect(kinds('Paladin', 2)).toEqual([]); expect(kinds('Paladin', 3)).toEqual([['Turn the Unholy', 1, undefined]]); expect(kinds('Paladin', 3, { subclass: 'Oath of Vengeance' })).toEqual([]);
});

test('@quick Flurry of Blows: after the attack, two strikes for one ki; the second goes to the next foe when the first falls', () => {
  const T = table([hero('m', 'Monk')], [['Orc 1', 2], ['Orc 2', 3]]); T.g = { ...T.g, pos: { ...T.g.pos, 'm:Orc 2': { ...T.g.pos['m:Orc 2'], x: 2, y: 2 } } }; const row = () => legalActions(T.g, 'c:m', T.pd).find(a => a.id === 'power:flurry');
  expect(row().why).toBe('Attack with your action first.'); T.rows[0].hp.cur = 5; playTurn(T.t, T.g, 'c:m', T.pd, { say: x => T.said.push(x), steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:unarmed' }] }); expect(T.rows[0].hp.cur).toBe(1); expect(row()).toMatchObject({ ok: true, group: 'bonus' });
  playTurn(T.t, T.g, 'c:m', T.pd, { say: x => T.said.push(x), steps: [{ t: 'flurry', target: 'm:Orc 1' }] }); expect(T.said.filter(x => /hits Orc/.test(x)).map(x => /Orc \d/.exec(x)[0])).toEqual(['Orc 1', 'Orc 1', 'Orc 2']); expect(T.find('m').pools).toEqual({ ki: 1 }); expect(T.g.enc.acts['c:m']).toMatchObject({ action: true, bonus: true }); expect(row().ok).toBe(false);
  const B = table([hero('m', 'Monk')], [['Orc 1', 2]]); B.rows[0].hp = { cur: 50, max: 50 }; playTurn(B.t, B.g, 'c:m', B.pd, { say: x => B.said.push(x) }); expect(B.said.filter(x => /hits Orc/.test(x)).length).toBe(3);   // a bot does it too
  const dry = table([hero('m', 'Monk', 2, { pools: { ki: 2 } })], [['Orc 1', 2]]); playTurn(dry.t, dry.g, 'c:m', dry.pd, { say: x => dry.said.push(x) }); expect(dry.said.filter(x => /hits Orc/.test(x)).length).toBe(2);
});

test('@quick Turn Undead: only undead in reach save; who fails flees, takes no reactions, and comes back when hurt', async () => {
  const T = table([hero('c', 'Cleric')], [['Skeleton 1', 3], ['Skeleton 2', 5], ['Orc 1', 4], ['Skeleton 3', 12]]), p = T.p('c', 'turn'); expect(turnable(T.g, 'c:c', p, T.pd)).toEqual(['m:Skeleton 1', 'm:Skeleton 2']); expect(channelWhy(table([hero('c', 'Cleric')], [['Orc 1', 3]]).g, 'c:c', p, T.pd)).toBe('No undead within 30 ft.');
  expect(doChannel(T.t, T.g, 'c:c', p, { pd: T.pd, heal() {} })).toBe(''); expect(T.g.enc.acts['c:c'].action).toBe(true); expect(T.find('c').pools).toEqual({ channel: 1 }); expect(T.g.tpl.length).toBe(2); await T.saves(); expect(T.g.tpl).toEqual([]);
  expect(Object.keys(T.g.boons)).toEqual(['m:Skeleton 1', 'm:Skeleton 2']); expect(T.rows.map(r => r.hp.cur)).toEqual([13, 13, 13, 13]); expect(reactorsFor(T.g, 'c:c').filter(r => r.hostile && !r.reacted).map(r => r.key)).toEqual(['m:Orc 1', 'm:Skeleton 3']);
  const st = plan(T.g, meOf(T.g, 'm:Skeleton 1', T.pd)); expect(st.some(s => s.t === 'attack')).toBe(false); expect(st[0].t).toBe('dash'); expect(st[1].path.at(-1).x).toBeGreaterThan(3);
  hurt(T.g, 'm:Skeleton 1', 2, T.pd, T.t, true); expect(spellsOn(T.g, 'm:Skeleton 1').turned).toBeUndefined(); expect(plan(T.g, meOf(T.g, 'm:Skeleton 1', T.pd)).some(s => s.t === 'attack')).toBe(true);
});

test('@quick Destroy Undead at level 5: the weak ones fall, the strong ones flee', async () => {
  const T = table([hero('c', 'Cleric', 5)], [['Skeleton 1', 3], ['Wight 1', 5]]); doChannel(T.t, T.g, 'c:c', T.p('c', 'turn'), { pd: T.pd, heal() {} }); await T.saves();
  expect(T.rows.map(r => r.hp.cur)).toEqual([0, 13]); expect(T.g.elog.join()).toContain('Skeleton 1 is destroyed'); expect(spellsOn(T.g, 'm:Wight 1').turned).toBeTruthy(); expect(T.g.enc.down['m:Skeleton 1']).toBeTruthy();
});

test('@quick Preserve Life: the fallen and the worst hurt first, up to half their HP; bots use both when it is worth it', () => {
  const life = o => hero('c', 'Cleric', 2, { subclass: 'Life', ...o }), T = table([life(), hero('f', 'Fighter', 2, { hp: { cur: 4, max: 20 } }), hero('w', 'Wizard', 2, { hp: { cur: 1, max: 12 } }), hero('r', 'Rogue', 2, { hp: { cur: 11, max: 20 } })], [['Orc 1', 12]]), p = T.p('c', 'share');
  expect(p.pool).toBe(10); expect(shares(T.g, 'c:c', p)).toEqual([{ k: 'c:w', n: 5 }, { k: 'c:f', n: 5 }]); const got = []; expect(doChannel(T.t, T.g, 'c:c', p, { pd: T.pd, heal: (k, n) => got.push(k + n) })).toBe(''); expect(got).toEqual(['c:w5', 'c:f5']);
  expect(channelWhy(table([life()], [['Orc 1', 5]]).g, 'c:c', p, T.pd)).toMatch(/below half/);
  const bot = X => plan(X.g, meOf(X.g, 'c:c', X.pd)).filter(s => s.t === 'power').map(s => s.kind); expect(bot(table([life(), hero('f', 'Fighter', 2, { hp: { cur: 1, max: 20 } })], [['Orc 1', 12]]))).toEqual(['share']); expect(bot(table([life()], [['Skeleton 1', 4], ['Skeleton 2', 5]]))).toEqual(['turn']); expect(bot(table([life()], [['Skeleton 1', 4], ['Orc 1', 5]]))).toEqual([]);
});

test('@quick a rogue or monk bot dashes for the bonus action and still attacks', () => {
  const steps = (cls, o) => { const T = table([hero('r', cls, 2, o)], [['Orc 1', 11]]); return plan(T.g, meOf(T.g, 'c:r', T.pd)); };
  expect(steps('Rogue').map(s => s.t)).toEqual(['dash', 'move', 'attack', 'endturn']); expect(steps('Rogue')[0]).toEqual({ t: 'dash', bonus: true }); expect(steps('Monk')[0]).toEqual({ t: 'dash', bonus: true, pay: 'ki' }); expect(steps('Monk', { pools: { ki: 2 } }).map(s => s.t)).toEqual(['dash', 'move', 'endturn']); expect(steps('Fighter').map(s => s.t)).toEqual(['dash', 'move', 'endturn']);
  const T = table([hero('r', 'Monk')], [['Orc 1', 11]]); playTurn(T.t, T.g, 'c:r', T.pd, { say: x => T.said.push(x) }); expect(T.said.join()).toMatch(/dashes.*hits Orc 1/); expect(T.find('r').pools).toEqual({ ki: 1 });
});

test('@quick a paladin: Sacred Weapon adds Charisma to weapon attacks for ten rounds; one use with Turn the Unholy', () => {
  const pal = o => hero('p', 'Paladin', 3, { stats: { str: 16, dex: 10, con: 12, int: 10, wis: 10, cha: 16 }, active: {}, ...o }), T = table([pal()], [['Orc 1', 3]]), p = T.p('p', 'sacred'), laid = new Set(), tick = () => tickBoons(T.t, T.g, 'dm', true, T.pd, laid, () => {});
  T.pd.charOps.edit = (id, o) => Object.assign(T.find(id), o); expect(p).toMatchObject({ name: 'Sacred Weapon', time: 'action', left: 1 }); expect(red(T.g, 'g/boon', { key: 'c:p', name: 'sacred-weapon', on: ['c:p', 'm:Orc 1'] })).toBe(T.g);
  expect(doChannel(T.t, T.g, 'c:p', p, { pd: T.pd, heal() {} })).toBe(''); expect(T.find('p').pools).toEqual({ channel: 1 }); expect(T.g.enc.acts['c:p'].action).toBe(true); expect(T.g.boons['c:p'].spells['sacred-weapon']).toEqual({ by: 'c:p', until: 11 }); expect(cleanBoons(JSON.parse(JSON.stringify(T.g.boons)))).toEqual(T.g.boons);
  tick(); expect(T.find('p').active).toEqual({ 'sacred-weapon': true }); const mod = tags => resolveRoll({ terms: [{ count: 1, sides: 20 }], mod: 5, sheet: true }, T.find('p'), tags).mod; expect([mod(['attack', 'melee']), mod(['attack', 'spell']), mod(['damage', 'melee']), mod(['check'])]).toEqual([8, 5, 5, 5]);
  expect(channelWhy(T.g, 'c:p', T.p('p', 'turn'), T.pd)).toBe('Used up: rest to get it back.');
  T.g = { ...T.g, enc: { ...T.g.enc, round: 11 } }; tick(); tick(); expect(T.g.boons).toEqual({}); expect(T.find('p').active).toEqual({});
});

test('@quick Turn the Unholy turns fiends and undead; a paladin bot turns two, or takes up Sacred Weapon when the foes are many', async () => {
  const pal = () => hero('p', 'Paladin', 3, { stats: { str: 16, dex: 10, con: 12, int: 10, wis: 10, cha: 14 } }), T = table([pal()], [['Skeleton 1', 3], ['Imp 1', 5], ['Orc 1', 4]]);
  const info = T.pd.monsterInfo; T.pd.monsterInfo = m => ({ ...info(m), ...(/Imp/.test(m) ? { kind: 'fiend' } : {}) });
  const p = T.p('p', 'turn'); expect(p).toMatchObject({ name: 'Turn the Unholy', dc: 12 }); expect(turnable(T.g, 'c:p', p, T.pd)).toEqual(['m:Skeleton 1', 'm:Imp 1']); expect(channelWhy(table([pal()], [['Orc 1', 3]]).g, 'c:p', p, T.pd)).toBe('No fiend or undead within 30 ft.');
  const bot = X => plan(X.g, meOf(X.g, 'c:p', X.pd)); expect(bot(T).filter(s => s.t === 'power').map(s => s.kind)).toEqual(['turn']);
  const many = table([pal()], [['Orc 1', 8], ['Orc 2', 9], ['Orc 3', 10]]); expect(bot(many).map(s => s.t)).toEqual(['power', 'move', 'endturn']); expect(bot(many)[0].kind).toBe('sacred');
  expect(bot(table([pal()], [['Orc 1', 3]])).some(s => s.t === 'power' && s.kind === 'sacred')).toBe(false); expect(bot({ ...many, g: { ...many.g, enc: { ...many.g.enc, round: 3 } } }).some(s => s.t === 'power')).toBe(false);
  playTurn(many.t, many.g, 'c:p', many.pd, { say: x => many.said.push(x) }); expect(spellsOn(many.g, 'c:p')['sacred-weapon']).toBeTruthy(); expect(many.find('p').pools).toEqual({ channel: 1 });
  doChannel(T.t, T.g, 'c:p', p, { pd: T.pd, heal() {} }); await T.saves(); expect(Object.keys(T.g.boons).sort()).toEqual(['m:Imp 1', 'm:Skeleton 1']);
});

test('in the page: Turn Undead is in More for a cleric of level 2, and the skeletons near them save and flee', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const c = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Wren'); o.edit(id, { class: 'Cleric', level: 2, stats: { str: 10, dex: 12, con: 12, int: 10, wis: 20, cha: 10 }, prof: 10, hp: { max: 20, cur: 20 } });
    t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 2, hp: { max: 20, cur: 20 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Skeleton 1', x: 4, y: 1 }); t.submit('g/place', { key: 'm:Goblin 1', x: 5, y: 1 });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Skeleton 1', total: 5 }, { key: 'm:Goblin 1', total: 4 }] }); return id; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  expect(await page.evaluate(id => window.__pd.powersOf(id).find(p => p.kind === 'turn').dc, c)).toBe(23);   // a skeleton cannot make it
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'More…' }).click(); const b = page.locator('#tabledrawer [data-palette]').getByRole('button', { name: /^Turn Undead/ }); await expect(b).toBeEnabled(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/turn.png' }); await b.click();
  await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.boons || {}))).toEqual(['m:Skeleton 1']); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.tpl.length)).toBe(0); expect(await page.evaluate(id => window.__pd.charOps.find(id).pools, c)).toEqual({ channel: 1 });
});

test('in the page: a paladin of level 3 finds both in More, and Sacred Weapon goes on the sheet', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const c = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Ansel'); o.edit(id, { class: 'Paladin', level: 3, stats: { str: 16, dex: 10, con: 12, int: 10, wis: 10, cha: 16 }, hp: { max: 28, cur: 28 } });
    t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Ansel', cls: 'Paladin', level: 3, hp: { max: 28, cur: 28 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Skeleton 1', x: 4, y: 1 });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Skeleton 1', total: 5 }] }); return id; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'More…' }).click(); const pal = page.locator('#tabledrawer [data-palette]');
  await expect(pal.getByRole('button', { name: /^Turn the Unholy/ })).toBeEnabled(); const b = pal.getByRole('button', { name: /^Sacred Weapon/ }); await b.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/paladin.png' }); await b.click();
  await expect.poll(() => page.evaluate(id => window.__pd.charOps.find(id).active, c)).toEqual({ 'sacred-weapon': true }); expect(await page.evaluate(id => window.__pd.charOps.find(id).pools, c)).toEqual({ channel: 1 });
  await page.screenshot({ path: 'test-results/shots/paladin-on.png' }); expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(320);
});
