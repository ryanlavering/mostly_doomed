// MD-52: Wild Shape: which beasts, the action and the bonus action, the sheet that takes the blows, what the table shows, and bots.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { powersOf } from '../src/rulesets/5e/powers.js';
import { formsFor, botForm } from '../src/rulesets/5e/shape.js';
import { monsterInfo } from '../src/hooks.js';
import { modOf } from '../src/sheetmath.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { doShape, tickShape, shownForm } from '../src/table/shape.js';
import { cleanBoons } from '../src/table/powers.js';
import { plan } from '../src/table/bots.js';
import { playTurn, meOf, acOfKey } from '../src/table/botrun.js';
import { pickAttack } from '../src/table/attack.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const info = m => monsterInfo(m, null), forms = (level, o = {}) => formsFor({ class: 'Druid', level, ...o }, PACK_SRD51.monsters, info), named = l => forms(l).map(f => f.name);
let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const druid = (o = {}) => ({ id: 'd', name: 'D', system: '5e', class: 'Druid', level: 2, stats: { str: 8, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp: { cur: 17, max: 17 }, items: [], active: {}, ...o });
function table(sheet = druid(), foeAt = 4) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { sd: { seat: true, bot: true, card: { cid: 'd', name: 'D', cls: 'Druid', level: 2, hp: { ...sheet.hp }, ac: 12, speed: 30, conds: [] } } } };
  g = red(g, 'g/place', { key: 'c:d', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: foeAt, y: 1 }); g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [{ key: 'c:d', total: 20 }, { key: 'm:Orc 1', total: 5 }] });
  const said = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); return g !== o; } };
  const pd = { bag: { characters: [sheet], init: { rows: [{ name: 'Orc 1', hp: { cur: 30, max: 30 }, ac: 10 }] } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6' }] }),
    attacksOf: () => sheet.form ? sheet.form.atk.map((a, i) => ({ key: 'form:' + i, label: a.name, bonus: a.toHit, dmg: a.damage, type: a.type, reach: a.reach, form: true })) : [{ key: 'atk:s', label: 'Sickle attack', reach: 5, damageKey: 'dmg:s', bonus: 1 }], rollAttack: () => ({ ok: true, total: 12 }),
    powersOf: () => powersOf(sheet), usePower: (c, id, k) => { sheet.pools = { ...(sheet.pools || {}), [id]: ((sheet.pools || {})[id] || 0) + k }; return { ok: true }; },
    formsOf: () => formsFor(sheet, PACK_SRD51.monsters, info), formOf: () => sheet.form || null, shape: (c, name) => { sheet.form = pd.formsOf().find(f => f.name === name); return !!sheet.form; }, unshape: () => { const had = !!sheet.form; delete sheet.form; return had; } };
  return { t, pd, said, sheet, get g() { return g; }, set g(v) { g = v; }, p: kind => powersOf(sheet).find(x => x.kind === kind), tick: () => tickShape(t, g, 'dm', true, pd), steps: () => plan(g, meOf(g, 'c:d', pd)) };
}

test('@quick which beasts, by level: no swimming before 4, no flying before 8, and the challenge rating', () => {
  expect(named(1)).toEqual([]); expect(formsFor({ class: 'Cleric', level: 5 }, PACK_SRD51.monsters, info)).toEqual([]);
  expect(named(2)).toContain('Wolf'); for (const no of ['Brown Bear', 'Crocodile', 'Eagle', 'Black Bear', 'Skeleton']) expect(named(2)).not.toContain(no);
  expect(named(4)).toContain('Black Bear'); expect(named(4)).toContain('Crocodile'); expect(named(4)).not.toContain('Brown Bear'); expect(named(4).join()).not.toMatch(/Giant Wasp/); expect(named(8)).toContain('Brown Bear'); expect(named(8)).toContain('Giant Wasp');
  const wolf = forms(2).find(f => f.name === 'Wolf'); expect(wolf).toMatchObject({ hp: 11, max: 11, ac: 13, speed: 40, cr: '1/4', str: 12, dex: 15, con: 12 }); expect(wolf.atk[0]).toMatchObject({ name: 'Bite', toHit: 4, damage: '2d4+2' });
  expect(modOf(druid({ form: wolf }), 'dex')).toBe(2); expect(modOf(druid({ form: wolf }), 'wis')).toBe(3);
});

test('@quick Wild Shape takes the action and a use, leaving it the bonus action; the table shows the form and nothing is changed on the druid', () => {
  const T = table(), p = T.p('shape'); expect(p).toMatchObject({ name: 'Wild Shape', time: 'action', left: 2 });
  expect(doShape(T.t, T.g, 'c:d', p, { pd: T.pd, form: 'Wolf' })).toBe(''); expect(T.sheet.pools).toEqual({ wildshape: 1 }); expect(T.sheet.hp).toEqual({ cur: 17, max: 17 }); expect(T.g.enc.acts['c:d']).toMatchObject({ action: true, bonus: false });
  expect(T.g.boons['c:d'].form).toEqual({ name: 'Wolf', hp: 11, max: 11, ac: 13, speed: 40, atk: ['Bite +4, 2d4+2'] }); expect(acOfKey(T.g, 'c:d', T.pd)).toBe(13); expect(cleanBoons(JSON.parse(JSON.stringify(T.g.boons)))).toEqual(T.g.boons); expect(T.g.elog.join()).toContain('takes the shape of a Wolf');
  expect(T.p('shape')).toBeUndefined(); expect(pickAttack({ ...T.g, pos: { ...T.g.pos, 'm:Orc 1': { ...T.g.pos['m:Orc 1'], x: 2 } }, enc: { ...T.g.enc, acts: {} } }, 'c:d', T.pd).attack.label).toBe('Bite');
  expect(doShape(T.t, T.g, 'c:d', T.p('unshape'), { pd: T.pd })).toBe(''); expect(T.sheet.form).toBeUndefined(); expect(T.g.boons).toEqual({}); expect(T.g.enc.acts['c:d'].bonus).toBe(true);
  expect(doShape(T.t, T.g, 'c:d', T.p('shape'), { pd: T.pd, form: 'Wolf' })).toBe('Your action is used this turn.');
});

test('@quick the table follows the sheet: hurt, taken back, down, and the end of the fight', () => {
  const T = table(); doShape(T.t, T.g, 'c:d', T.p('shape'), { pd: T.pd, form: 'Wolf' });
  T.sheet.form = { ...T.sheet.form, hp: 4 }; T.tick(); expect(T.g.boons['c:d'].form.hp).toBe(4);
  T.g = { ...T.g, boons: {} }; T.tick(); expect(T.g.boons['c:d'].form.hp).toBe(4);   // taken back on the table alone: the sheet says what is
  delete T.sheet.form; T.tick(); expect(T.g.boons).toEqual({}); expect(T.g.events.some(e => e.w === 'is no longer a Wolf')).toBe(true);
  for (const over of [g => ({ ...g, enc: { ...g.enc, phase: 'free' } }), g => ({ ...g, enc: null }), g => ({ ...g, enc: { ...g.enc, down: { 'c:d': true } } })]) {
    const X = table(); doShape(X.t, X.g, 'c:d', X.p('shape'), { pd: X.pd, form: 'Wolf' }); X.g = over(X.g); X.tick(); expect(X.sheet.form).toBeUndefined(); expect(X.g.boons).toEqual({});
  }
});

test('@quick a druid bot takes a beast when the fight is close and the beast is better, then bites', () => {
  const T = table(); expect(T.steps().filter(s => s.t === 'power')).toEqual([{ t: 'power', power: 'wildshape', kind: 'shape', target: forms(2)[0].name }].map(s => ({ t: s.t, power: s.power, target: s.target })));
  expect(table(druid(), 22).steps().some(s => s.t === 'power')).toBe(false); expect(table(druid({ pools: { wildshape: 2 } })).steps().some(s => s.t === 'power')).toBe(false);
  playTurn(T.t, T.g, 'c:d', T.pd, { say: x => T.said.push(x) }); expect(T.sheet.form.name).toBe(forms(2)[0].name); expect(T.g.boons['c:d'].form).toEqual(shownForm(T.sheet.form));
  const me = meOf(T.g, 'c:d', T.pd); expect(me).toMatchObject({ formed: true, heal: null, word: null, role: 'melee', hp: T.sheet.form.hp });
  T.g = { ...T.g, enc: { ...T.g.enc, turn: 0, round: 2, acts: {} }, pos: { ...T.g.pos, 'c:d': { ...T.g.pos['c:d'], x: 3 } } }; playTurn(T.t, T.g, 'c:d', T.pd, { rng: () => .7, say: x => T.said.push(x) }); expect(T.said.join()).toMatch(/hits Orc 1/);
});

test('in the page: a druid takes a beast form from More, the beast takes the blows, the rest carries on, and the fight\'s end gives the druid back', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const c = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Bryn'); o.edit(id, { class: 'Druid', level: 2, stats: { str: 8, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp: { max: 17, cur: 17 }, spells: [] });
    t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Bryn', cls: 'Druid', level: 2, hp: { max: 17, cur: 17 }, speed: 30, ac: 11 } }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin 1', x: 2, y: 1 });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Goblin 1', total: 4 }] }); return id; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  const st = () => page.evaluate(id => { const g = window.__pdTable.view().game, ch = window.__pd.charOps.find(id); return { hp: ch.hp.cur, form: ch.form ? `${ch.form.name} ${ch.form.hp}` : '', shown: ((g.boons || {})['c:' + id] || {}).form?.hp ?? null }; }, c);
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  const d = page.locator('#tabledrawer'); await d.locator('[data-now]').getByRole('button', { name: 'More…' }).click(); await d.locator('[data-palette]').getByRole('button', { name: /^Wild Shape/ }).click();
  await d.getByRole('combobox', { name: 'Beast' }).selectOption('Wolf'); await expect(d.locator('[data-beast]')).toContainText('11 HP · Armour 13 · Speed 40 ft · Bite +4');
  await d.getByRole('button', { name: 'Take the shape' }).evaluate(b => b.scrollIntoView({ block: 'nearest' })); await page.screenshot({ path: 'test-results/shots/shape-pick.png' }); await d.getByRole('button', { name: 'Take the shape' }).click();
  await expect.poll(st).toEqual({ hp: 17, form: 'Wolf 11', shown: 11 }); expect(await page.evaluate(id => [window.__pd.spellsOf(id).length, window.__pd.attacksOf(id).map(a => a.label), window.__pd.defenseOf(id)], c)).toEqual([0, ['Bite'], { ac: 13, speed: 40 }]);
  await d.getByRole('button', { name: 'Undo' }).click(); await expect.poll(st).toEqual({ hp: 17, form: '', shown: null }); expect(await page.evaluate(id => window.__pd.charOps.find(id).pools, c)).toBeUndefined();
  await page.evaluate(id => { window.__pd.usePower(id, 'wildshape', 1); window.__pd.shape(id, 'Wolf'); }, c); await expect.poll(st).toEqual({ hp: 17, form: 'Wolf 11', shown: 11 });
  const cell = d.locator(`[data-mem="c:${c}"]`); await expect(cell).toHaveAttribute('aria-label', /11 of 11 HP, In wolf form/i); await page.screenshot({ path: 'test-results/shots/shape-on.png' });
  await cell.click(); await cell.click(); await expect(d.locator('[data-form]')).toContainText('Own HP 17/17'); await page.screenshot({ path: 'test-results/shots/shape-card.png' }); expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(id => window.__pd.charOps.hp(id, 'damage', 4), c); await expect.poll(st).toEqual({ hp: 17, form: 'Wolf 7', shown: 7 });
  await page.evaluate(id => window.__pd.charOps.hp(id, 'heal', 2), c); await expect.poll(st).toEqual({ hp: 17, form: 'Wolf 9', shown: 9 });
  await page.evaluate(id => window.__pd.charOps.hp(id, 'damage', 12), c); await expect.poll(st).toEqual({ hp: 14, form: '', shown: null });
  await page.evaluate(id => { window.__pd.shape(id, 'Wolf'); }, c); await expect.poll(st).toEqual({ hp: 14, form: 'Wolf 11', shown: 11 });
  await page.evaluate(() => window.__pdTable.submit('g/enc', { stop: true })); await expect.poll(st).toEqual({ hp: 14, form: '', shown: null });
  await page.evaluate(id => { window.__pd.shape(id, 'Wolf'); window.__pd.showSheet(id); }, c);   // the sheet says so too, and the way back is there
  if (await page.evaluate(() => { const b = document.querySelector('[data-sit="form"]'); if (b) b.scrollIntoView({ block: 'nearest' }); return !!b; }))   // looked for and scrolled to in one go: a redraw between two steps took the element away (GitHub, 2026-12-25 and 31)
    await page.screenshot({ path: 'test-results/shots/shape-sheet.png' });
});

test('@quick MD-296: bots take different wild beasts, never a farm animal or one that cannot walk, and always one the druid may take', () => {
  for (const level of [2, 4, 8]) {
    const may = new Set(named(level)), pick = x => botForm({ class: 'Druid', level }, PACK_SRD51.monsters, info, x), got = new Set(Array.from({ length: 200 }, (_, i) => pick('d|' + i).name));
    expect(got.size, String(level)).toBeGreaterThanOrEqual(5); for (const n of got) { expect(may.has(n), n).toBe(true); expect(n).not.toMatch(/horse|pony|mule|goat|elk|deer|shark|octopus/i); } expect(pick('same').name).toBe(pick('same').name);
  }
  expect(botForm({ class: 'Druid', level: 1 }, PACK_SRD51.monsters, info, 'x')).toBe(null); expect(botForm({ class: 'Druid', level: 2 }, PACK_SRD51.monsters.filter(m => m.name === 'Draft Horse'), info, 'x').name).toBe('Draft Horse');   // better than nothing
});
test('MD-296 in the page: a druid keeps one form in a fight and takes others in later ones', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=11' }); const r = await page.evaluate(async () => { const pd = window.__pd, id = await pd.randomCharacter({ class: 'Druid', level: 2 }), l = n => pd.botForm(id, n + '|0').name; return { same: l(1) === l(1), many: new Set(Array.from({ length: 30 }, (_, n) => l(n))).size, ok: pd.shape(id, l(3)), fighter: pd.botForm('nobody', 1) }; });
  expect(r.same).toBe(true); expect(r.many).toBeGreaterThan(3); expect(r.ok).toBe(true); expect(r.fighter).toBe(null);
});
