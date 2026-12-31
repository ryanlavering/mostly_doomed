// MD-16 (docs/design/dice-mat.md): a person who throws their own dice. The mat here is a stand-in (tests/helpers/standmat) with Pretty Dice's messages and no dice.
import { test, expect } from './helpers/app.mjs';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openTable, randomIntoParty, createMap, justMe, openSheet, closeSheet } from './helpers/table.mjs';

const STAND = '/tests/helpers/standmat/';
/** A Just me fight: one character next to one goblin, on the character's turn. opts: mode ('throw'), decide ('big'), mat (the stand-in's behaviour) */
async function fight(app, page, { mode = 'throw', decide = 'big', mat = { mode: 'ok' }, at = STAND, height = 844, party = 1, foe = 'Goblin' } = {}) {
  await page.addInitScript(([a, m, f]) => { window.__mdDiceAt = a; window.__mat = m; window.__foe = f; }, [at, mat, foe]);
  await page.setViewportSize({ width: 390, height });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('md.table.newbot', '0'));
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < party; i++) await randomIntoParty(page);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(([mode, decide]) => { localStorage.setItem('md.table.dice', mode); localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, decide); }, [mode, decide]);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; Object.values(t.view().game.cards).filter(x => !x.away && x.card.cid !== c).forEach((x, i) => t.submit('g/place', { key: 'c:' + x.card.cid, x: 1, y: 4 + i })); t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:' + window.__foe, x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; }, null, { timeout: 15000 });
  await expect(attackBtn(page)).toBeVisible({ timeout: 30000 });
  return { cid, key: 'c:' + cid };
}
const attackBtn = page => page.locator('#tabledrawer [data-now]').getByRole('button', { name: /^Attack( |$)/ });
const mat = page => page.locator('#dicemat');
const onMat = page => page.frameLocator('#dicemat iframe').locator('#total');   // the total, as the mat shows it
const under = page => mat(page).locator('.dm-line');   // the line under it
const throwBtn = page => mat(page).getByRole('button', { name: 'Throw', exact: true });
const state = (page, key) => page.evaluate(k => { const g = window.__pdTable.view().game; return { acted: !!((g.enc.acts || {})[k] || {}).action, log: window.__pd.bag.log.length, asks: window.__asks || [], elog: g.elog || [], events: (g.events || []).map(e => e.k) }; }, key);
const rolls = page => page.evaluate(() => window.__pd.bag.log.filter(e => e.items && e.items.length).map(e => ({ label: e.label, total: e.total, detail: e.detail })));
const acted = (page, key) => page.waitForFunction(k => !!((window.__pdTable.view().game.enc.acts || {})[k] || {}).action, key, { timeout: 8000 });

test('MD-249: put away, the mat is out of sight and out of reach, but its frame keeps its size, so the dice of the next throw are seen', async ({ app, page }) => {
  await fight(app, page); await attackBtn(page).click(); await expect(throwBtn(page)).toBeEnabled({ timeout: 15000 });
  const inside = fn => page.frames().find(f => /standmat/.test(f.url())).evaluate(fn), size = () => inside(() => [document.documentElement.clientWidth, document.documentElement.getBoundingClientRect().width]), was = await size(); expect(was[1]).toBeGreaterThan(300);
  await inside(() => { window.__least = 9999; new ResizeObserver(() => { window.__least = Math.min(window.__least, document.documentElement.clientWidth); }).observe(document.documentElement); window.__drawn = 0; const draw = () => { window.__drawn++; requestAnimationFrame(draw); }; draw(); });
  await expect.poll(() => inside(() => window.__drawn)).toBeGreaterThan(5);
  await mat(page).getByRole('button', { name: '‹ Map' }).click(); await expect(mat(page)).toBeHidden(); await page.waitForTimeout(400); expect(await size()).toEqual(was);
  const n = await inside(() => window.__drawn); await page.waitForTimeout(500); expect(await inside(() => window.__drawn)).toBe(n);   // it does not draw while nobody sees it
  expect(await page.evaluate(() => [[195, 700], [60, 820]].some(([x, y]) => document.elementFromPoint(x, y).closest('#dicemat')))).toBe(false);
  await attackBtn(page).click(); await expect(throwBtn(page)).toBeEnabled({ timeout: 15000 }); expect(await inside(() => window.__least)).toBe(was[1]);
  await expect.poll(() => inside(() => window.__drawn)).toBeGreaterThan(n + 5);
});
test('Rolled for you (the default) rolls at once and loads nothing of Pretty Dice', async ({ app, page }) => {
  const seen = []; page.on('request', r => seen.push(r.url()));
  const { key } = await fight(app, page, { mode: 'code' });
  await attackBtn(page).click();
  await acted(page, key);
  await expect(mat(page)).toHaveCount(0);
  expect(seen.filter(u => /standmat|pretty_dice|throw=1/.test(u))).toEqual([]);
});

test('MD-151: in Full auto a person who plays the character throws for its attack; a save the game asks for is rolled', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [19] } }); await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'); window.__pdTable.emit('state'); });
  const own = await page.evaluate(async k => { const { throwsOwn } = await import('/src/table/ownroll.js'), t = window.__pdTable, g = t.view().game; return [throwsOwn(t, g, k), throwsOwn(t, g, k, true)]; }, key); expect(own).toEqual([true, false]);
  await attackBtn(page).click(); await expect(mat(page)).toContainText('to hit'); await throwBtn(page).click(); await expect(mat(page)).toContainText('Now throw'); await acted(page, key); await throwBtn(page).click(); await expect(mat(page)).toBeHidden({ timeout: 8000 });
});
test('Full auto never opens the mat by itself', async ({ app, page }) => {
  const { key } = await fight(app, page, { decide: 'big' });
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'));
  await expect(mat(page)).toHaveCount(0);
  await page.waitForTimeout(2500);
  expect((await state(page, key)).asks).toEqual([]);
  await expect(mat(page)).toHaveCount(0);
});

test('an attack then its damage: the dice asked, the faces in the log, one of each', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [19] } });
  const before = (await rolls(page)).length;
  await attackBtn(page).click();
  await expect(mat(page)).toContainText('attacks Goblin');
  await expect(mat(page)).toContainText('to hit');
  expect((await state(page, key)).acted).toBe(false);   // nothing is spent before the throw
  await expect(throwBtn(page)).toBeEnabled();
  await throwBtn(page).click();
  await expect(mat(page)).toContainText('a hit. Now throw');
  await acted(page, key);
  await throwBtn(page).click();
  await expect(mat(page)).toBeHidden({ timeout: 8000 });
  const made = (await rolls(page)).slice(before), s = await state(page, key);
  expect(s.asks.length).toBe(2);
  expect(s.asks[0]).toEqual([20]);
  expect(made.length).toBe(2);
  expect(made[0].detail).toContain('19');
  const die = s.asks[1][0];
  expect(made[1].detail).toContain(String(Math.ceil(die / 2)));
});

test('a natural 20 doubles the damage dice asked', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [20] } });
  await attackBtn(page).click();
  await throwBtn(page).click();
  await expect(mat(page)).toContainText('a critical hit. Now throw');
  await acted(page, key);   // before the damage: it counts as it lands, and may end the fight
  await throwBtn(page).click();
  await expect(mat(page)).toBeHidden({ timeout: 8000 });
  const s = await state(page, key);
  expect(s.asks[1].length).toBeGreaterThanOrEqual(2);
});

test('advantage asks for two d20', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [2, 3] } });
  await page.evaluate(() => window.__pdTable.submit('g/cond', { key: 'm:Goblin', name: 'prone', on: true }));
  await attackBtn(page).click();
  await throwBtn(page).click();
  await acted(page, key);
  expect((await state(page, key)).asks[0]).toEqual([20, 20]);
});

test('back before the throw: nothing is rolled or spent, and Attack is still there', async ({ app, page }) => {
  const { key } = await fight(app, page);
  const before = (await state(page, key)).log;
  await attackBtn(page).click();
  await expect(throwBtn(page)).toBeVisible();
  await mat(page).getByRole('button', { name: /Map/ }).click();
  await expect(mat(page)).toBeHidden();
  const s = await state(page, key);
  expect([s.acted, s.log]).toEqual([false, before]);
  await attackBtn(page).click();   // at once: not taken for a double tap
  await expect(throwBtn(page)).toBeVisible();
});

test('Roll for me on the mat rolls in code', async ({ app, page }) => {
  const { key } = await fight(app, page);
  const before = (await rolls(page)).length;
  await attackBtn(page).click();
  await mat(page).getByRole('button', { name: 'Roll for me' }).click();
  await acted(page, key);
  await page.waitForTimeout(500);
  if (await mat(page).isVisible()) await mat(page).getByRole('button', { name: 'Roll for me' }).click().catch(() => {});   // the damage, if it hit
  await expect(mat(page)).toBeHidden({ timeout: 8000 });
  expect((await rolls(page)).length).toBeGreaterThan(before);
});

for (const [name, cfg] of [['a wrong number', { mode: 'ok', faces: [25] }], ['a mat that says no', { mode: 'no' }], ['a mat that is never ready', { mode: 'mute' }], ['dice that never land', { mode: 'hang' }]]) {
  test(`${name}: rolled in code, once`, async ({ app, page }) => {
    const { key } = await fight(app, page, { mat: cfg });
    const before = (await rolls(page)).filter(r => /d20/.test(r.detail)).length;
    await attackBtn(page).click();
    if (cfg.mode !== 'mute') await throwBtn(page).click();
    await page.waitForFunction(k => !!((window.__pdTable.view().game.enc.acts || {})[k] || {}).action, key, { timeout: 25000 });
    // a hit asks for damage next: the same trouble, the same way out
    await page.waitForTimeout(500);
    if (await mat(page).isVisible() && await throwBtn(page).isEnabled().catch(() => false)) await throwBtn(page).click().catch(() => {});
    await expect(mat(page)).toBeHidden({ timeout: 25000 });
    expect((await rolls(page)).filter(r => /d20/.test(r.detail)).length).toBe(before + 1);
  });
}

test('landing twice counts once', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'twice', faces: [19] } });
  await attackBtn(page).click();
  await throwBtn(page).click();
  await expect(mat(page)).toContainText('Now throw');
  await acted(page, key);
  await throwBtn(page).click();
  await expect(mat(page)).toBeHidden({ timeout: 8000 });
  expect((await state(page, key)).asks.length).toBe(2);
  expect((await rolls(page)).find(r => /d20/.test(r.detail)).detail).toContain('19');
});

test('the turn gone while the mat is open: the attack is not made', async ({ app, page }) => {
  const { key } = await fight(app, page);
  const before = (await state(page, key)).log;
  await attackBtn(page).click();
  await expect(throwBtn(page)).toBeVisible();
  await page.evaluate(() => window.__pdTable.submit('g/endturn', {}));
  await expect(mat(page)).toBeHidden({ timeout: 8000 });
  expect((await state(page, key)).asks.length).toBe(1);
  expect((await rolls(page)).filter(r => /d20/.test(r.detail)).length).toBe(0);
  expect(before).toBeGreaterThanOrEqual(0);
});

test('a saving throw asked of a person is thrown', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [17] } });
  await page.evaluate(k => { const t = window.__pdTable, g = t.view().game; t.submit('g/tpl', { shape: 'cube', size: 5, dir: 0, x: g.pos[k].x, y: g.pos[k].y, by: 'm:Goblin', spell: 'Fumes', save: 'dex', dc: 12, on: k, auto: true }); }, key);
  await page.waitForFunction(() => (window.__pdTable.view().game.tpl || []).length > 0, null, { timeout: 8000 });
  await page.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: /^Roll/ }).first().click();
  await expect(mat(page)).toContainText('DEX save');
  await throwBtn(page).click();
  await expect(under(page)).toHaveText(/ saves against Fumes, rolled \d+\.$/);
  await page.waitForFunction(k => (window.__pdTable.view().game.tpl || []).every(x => x.saves[k] !== undefined), key, { timeout: 8000 });
  expect((await rolls(page)).at(-1).detail).toContain('17');
});

test('a death save is thrown', async ({ app, page }) => {
  const { cid, key } = await fight(app, page, { mat: { mode: 'ok', faces: [14] }, party: 2 });
  await page.evaluate(c => { const pd = window.__pd, ch = pd.bag.characters.find(x => x.id === c); pd.charOps.edit(c, { hp: { ...ch.hp, cur: 0 } }); pd.save(); window.__pdTable.submit('g/down', { key: 'c:' + c }); }, cid);
  const roll = page.locator('#tabledrawer').getByRole('button', { name: /^(Roll )?(a )?death save/i }).first();
  await expect(async () => { await page.evaluate(k => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] !== k) t.submit('g/endturn', {}); }, key); await expect(roll).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 40000 });   // round to their turn
  await roll.click();
  await expect(mat(page)).toContainText('death save');
  await throwBtn(page).click(); await expect(under(page)).toHaveText(/: death save, 1 of 3, rolled 14\.$/);
  await page.waitForFunction(k => { const d = (window.__pdTable.view().game.dying || {})[k]; return d && (d.ok || d.succ || d.s); }, key, { timeout: 8000 });
});

const cast = (page, key, o) => page.evaluate(async ([key, o]) => { const C = await import('/src/table/castrun.js'), t = window.__pdTable, p = t.view().game.pos['m:Goblin']; C.castOwn(t, { shape: 'cube', size: 5, dir: 0, x: p.x, y: p.y, by: key, spell: 'Burning Hands', save: 'dex', dc: 30, dmg: '3d6', type: 'fire', half: true, on: 'm:Goblin', ...o }); }, [key, o || {}]);
const spells = page => page.evaluate(() => (window.__pdTable.view().game.tpl || []).map(x => [x.spell, x.n ?? null]));
test('MD-88: the damage of a spell is thrown; put aside, the card keeps the roll, and it counts once', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [2, 3, 4] } });
  await cast(page, key); await expect(mat(page)).toContainText('Burning Hands'); await expect(mat(page)).toContainText('3d6 fire damage');
  await mat(page).getByRole('button', { name: /Map/ }).click(); await expect(mat(page)).toBeHidden(); expect(await spells(page)).toEqual([['Burning Hands', null]]);
  await page.locator('#tabledrawer').getByRole('button', { name: 'Roll 3d6 fire' }).click(); await throwBtn(page).click(); await expect(under(page)).toHaveText('Burning Hands, 9 fire damage.'); await expect(mat(page)).toBeHidden({ timeout: 8000 });
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__pdTable.view().game.elog))).toContain('Burning Hands: 9 fire damage rolled (3d6)'); expect((await state(page, key)).asks).toEqual([[6, 6, 6], [6, 6, 6]]);
});
test('MD-88: with Rolled for you, and with more dice than the mat takes, a spell rolls at once', async ({ app, page }) => {
  const { key } = await fight(app, page); await page.evaluate(() => localStorage.setItem('md.table.dice', 'code')); await cast(page, key, { dmg: '1d4' }); await page.waitForTimeout(500); await expect(mat(page)).toHaveCount(0); expect((await spells(page)).filter(([, n]) => n === null)).toEqual([]);
  await page.evaluate(() => localStorage.setItem('md.table.dice', 'throw')); await cast(page, key, { dmg: '14d6' }); await page.waitForTimeout(500); await expect(mat(page)).toHaveCount(0); expect((await spells(page)).filter(([, n]) => n === null)).toEqual([]);
});
test('MD-88: everybody saves against a spell without half damage: nothing to throw, and the card goes', async ({ app, page }) => {
  const { key } = await fight(app, page); await cast(page, key, { half: false, dc: 1, spell: 'Sacred Flame', dmg: '1d8', type: 'radiant' });
  await expect.poll(() => spells(page), { timeout: 10000 }).toEqual([]); await expect(mat(page)).toBeHidden(); expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.elog))).not.toContain('damage rolled');
});
test('MD-88: a healing spell is thrown before the slot is spent; back keeps the slot', async ({ app, page }) => {
  const { cid, key } = await fight(app, page, { mat: { mode: 'ok', faces: [2] } });
  await page.evaluate(c => { const pd = window.__pd, ch = pd.charOps.find(c); pd.charOps.edit(c, { hp: { ...ch.hp, cur: 1, max: 30 } }); pd.save(); }, cid); await page.waitForFunction(c => Object.values(window.__pdTable.view().game.cards).some(x => x.card.cid === c && x.card.hp.cur === 1 && x.card.hp.max === 30), cid, { timeout: 8000 });
  const go = () => page.evaluate(async key => {
    const { castForm } = await import('/src/table/spellpane.js'), t = window.__pdTable, $ = (tag, a = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(a)) if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v); n.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return n; };
    const pd = Object.assign(Object.create(window.__pd), { castNow: () => { window.__cast = (window.__cast || 0) + 1; return { ok: true, level: 1 }; } }), s = { id: 's', name: 'Cure Wounds', kind: 'heal', dice: '1d8+3', level: 1, slots: [1], range: 5, time: 'action' };
    const box = castForm({ t, g: t.view().game, key, s, mem: { cast: { id: 's', on: key } }, pd, $, note() {}, done() {}, isDM: true }); [...box.querySelectorAll('button')].find(b => /^Cast/.test(b.textContent)).click(); }, key);
  const now = () => page.evaluate(c => [window.__cast || 0, window.__pd.charOps.find(c).hp.cur], cid);
  await go(); await expect(mat(page)).toContainText('Cure Wounds'); await mat(page).getByRole('button', { name: /Map/ }).click(); await expect(mat(page)).toBeHidden(); expect(await now()).toEqual([0, 1]);
  await go(); await throwBtn(page).click(); await expect(under(page)).toHaveText(/ heals themselves, plus 5\.$/); await expect(mat(page)).toBeHidden({ timeout: 8000 }); await expect.poll(now).toEqual([1, 6]); expect((await state(page, key)).asks).toEqual([[8], [8]]);
});
test('MD-88: a lock is picked with the d20 thrown', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [19] } });
  await page.evaluate(async key => { const X = await import('/src/table/exam.js'), t = window.__pdTable, p = t.view().game.pos[key]; window.__sent = []; const real = t.submit.bind(t); t.submit = (k, d) => { if (k === 'g/dreq') window.__sent.push(d); return real(k, d); }; X.pickLock(t, key, { x: p.x + 1, y: p.y }, 3); }, key);
  await expect(mat(page)).toContainText('picking the lock'); await expect(mat(page)).toContainText('d20+3'); await throwBtn(page).click(); await expect(under(page)).toHaveText(/: picking the lock, rolled 22\.$/); await expect.poll(() => page.evaluate(() => window.__sent.map(d => [d.act, d.n, d.mod]))).toEqual([['unlock', 19, 3]]);
});
test('MD-88: a row tapped on the sheet goes on the mat, over the sheet; back rolls nothing', async ({ app, page }) => {
  const { cid } = await fight(app, page, { mat: { mode: 'ok', faces: [18] } }); await page.evaluate(c => window.__pd.showSheet(c), cid);
  const before = (await rolls(page)).length, row = page.locator('#charpanel [data-key="save:dex"]').first(); await expect(row).toBeAttached(); await row.evaluate(n => n.click());
  await expect(mat(page)).toBeVisible(); await mat(page).getByRole('button', { name: '‹ Sheet' }).click(); await expect(mat(page)).toBeHidden(); expect((await rolls(page)).length).toBe(before);
  await row.evaluate(n => n.click()); await expect(throwBtn(page)).toBeEnabled(); await throwBtn(page).click(); await expect(mat(page)).toBeHidden({ timeout: 8000 }); const now = await rolls(page); expect(now.length).toBe(before + 1); expect(now.at(-1).detail).toContain('18');
});

test('the Dice choice: in the menu, two cards, and what Full auto still rolls for you', async ({ app, page }) => {
  let looks = 0; page.on('request', r => { if (r.method() === 'HEAD' && r.url().includes('throwpage')) looks++; });
  await fight(app, page, { mode: 'code', decide: 'big' });
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'));
  await openSheet(page, 'settings');
  await page.locator('#tabledrawer [data-todice]').click();
  const box = page.locator('#tabledrawer [data-dicebox]');
  await expect(box.getByRole('radio', { name: /Rolled for you/ })).toHaveAttribute('aria-checked', 'true');
  await box.getByRole('radio', { name: /I throw mine/ }).click();
  await expect(box.locator('[data-fullauto]')).toBeVisible();
  await box.getByRole('button', { name: 'Ask me at big moments' }).click();
  await expect(box.locator('[data-fullauto]')).toHaveCount(0);
  for (const b of await box.locator('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.waitForTimeout(1500);
  expect(looks).toBe(1);   // the sheet's redraws do not look again, again and again
  await closeSheet(page);
});

test('with no Pretty Dice at the address the choice stays on Rolled for you, and says so', async ({ app, page }) => {
  await fight(app, page, { mode: 'code', at: '/tests/helpers/nothing-here/' });
  await openSheet(page, 'settings');
  await page.locator('#tabledrawer [data-todice]').click();
  const box = page.locator('#tabledrawer [data-dicebox]');
  await expect(box.locator('[data-nomat]')).toBeVisible();
  await expect(box.getByRole('radio', { name: /I throw mine/ })).toBeDisabled();
  expect(app.errors.every(e => /404/.test(e))).toBe(true);   // the browser's own note of the look that found nothing
  app.errors.length = 0;
});

// The real page, from a Pretty Dice checkout beside this one (PD_THROW_DIR); it is not in this repository, so without it the test is skipped.
const REAL = resolve(process.env.PD_THROW_DIR || '../pretty_dice');
test('the real Pretty Dice throw page: a save, then an attack after the mat was put away', async ({ app, page }) => {
  test.skip(!existsSync(join(REAL, 'src/throwpage.js')), 'no Pretty Dice with a throw page beside this checkout');
  test.setTimeout(240000);
  await page.route('**/pretty_dice/**', route => { const path = join(REAL, new URL(route.request().url()).pathname.replace(/^\/pretty_dice\//, '') || 'index.html'); return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 }); });
  const { key } = await fight(app, page, { at: '/pretty_dice/' });
  const asked = [];
  await page.exposeFunction('__heard', d => asked.push(d));
  await page.evaluate(() => addEventListener('message', e => { if (e.data && e.data.pd === 'landed') window.__heard(e.data.values); }));
  const throwAll = async () => { for (let i = 0; i < 2; i++) { await expect(throwBtn(page).or(page.locator('#dicemat[hidden]')).first()).toBeAttached(); if (!await mat(page).isVisible()) return; await expect(throwBtn(page)).toBeEnabled({ timeout: 30000 }); const n = asked.length; await throwBtn(page).click(); await expect.poll(() => asked.length, { timeout: 30000 }).toBe(n + 1); await page.waitForTimeout(1500); } };
  await page.evaluate(k => { const t = window.__pdTable, g = t.view().game; t.submit('g/tpl', { shape: 'cube', size: 5, dir: 0, x: g.pos[k].x, y: g.pos[k].y, by: 'm:Goblin', spell: 'Fumes', save: 'dex', dc: 12, on: k, auto: true }); }, key);   // a first roll: a save
  await page.locator('#tabledrawer [data-key^="tpl:"]').getByRole('button', { name: /^Roll/ }).first().click();
  await throwAll();
  await expect(mat(page)).toBeHidden({ timeout: 15000 });
  const first = asked.length;
  await attackBtn(page).click();   // and another, the frame having been put away
  await throwAll();
  await expect(mat(page)).toBeHidden({ timeout: 15000 });
  expect(asked.length).toBeGreaterThan(first);
  expect(await page.frameLocator('#dicemat iframe').locator('body').evaluate(() => Number.isFinite(window.__throwView()))).toBe(true);   // MD-249: the dice are still in the picture
  const logged = (await rolls(page)).filter(r => /d20/.test(r.detail));
  for (const [i, v] of [asked[0], asked[first]].entries()) { expect(v[0]).toBeGreaterThanOrEqual(1); expect(v[0]).toBeLessThanOrEqual(20); expect(logged[i].detail).toContain(String(v[0])); }
});

const only404 = app => { expect(app.errors.filter(e => !/status of 404/.test(e))).toEqual([]); app.errors.length = 0; };   // the browser notes every 404 this test causes
test('the newest Pretty Dice release has no throw page yet: the mat comes from its main build', async ({ app, page }) => {
  await page.route(/\/pretty_dice\//, (route, req) => { const u = new URL(req.url()); return u.pathname.startsWith('/pretty_dice/main/') ? route.continue({ url: u.origin + STAND + u.pathname.slice('/pretty_dice/main/'.length) + u.search }) : route.fulfill({ status: 404, body: '' }); });
  const { key } = await fight(app, page, { at: '', mat: { mode: 'ok', faces: [2] } });
  await attackBtn(page).click(); await expect(throwBtn(page)).toBeEnabled({ timeout: 10000 });
  expect(await mat(page).locator('iframe').getAttribute('src')).toBe('/pretty_dice/main/?throw=1');
  await throwBtn(page).click(); await acted(page, key); only404(app);
});
test('no throw page anywhere: a tap still rolls, in code, and the next one asks again', async ({ app, page }) => {
  let asked = 0; await page.route(/\/pretty_dice\//, route => { asked++; return route.fulfill({ status: 404, body: '' }); });
  const { key } = await fight(app, page, { at: '' });
  await attackBtn(page).click(); await acted(page, key);
  await expect(mat(page)).toBeHidden(); expect(asked).toBeGreaterThanOrEqual(2); only404(app);
});
test('@quick the mat tells a player a character\'s save DC, never a monster\'s; the DM sees both', async () => {
  const { saveWords } = await import('../src/table/castrun.js'), foe = { spell: 'Fumes', dc: 12, by: 'm:Goblin' }, own = { spell: 'Web', dc: 13, by: 'c:a' };
  expect([saveWords(foe, false), saveWords({ ...foe, by: null }, false), saveWords(own, false), saveWords(foe, true)]).toEqual(['Fumes', 'Fumes', 'Web, DC 13', 'Fumes, DC 12']);
});

test('MD-158: the total stays on the mat to be read, bonus and all, then fades; a tap goes on at once', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [19] } }); await attackBtn(page).click(); await throwBtn(page).click();
  const sum = onMat(page); await expect(sum).toHaveText(/\d/); const seen = Date.now(), n = +(await sum.textContent()); await acted(page, key);
  const made = (await rolls(page)).find(r => /d20/.test(r.detail)); expect(n).toBe(+made.total);
  await expect(under(page)).toHaveText(new RegExp(`^\\S+'s \\S.* hits Goblin, rolled ${n} to hit\\.$`));   // what the total means (owner, 2026-12-28)
  await expect(mat(page)).toContainText('Now throw', { timeout: 6000 }); expect(Date.now() - seen).toBeGreaterThan(2000);   // the damage waits until the first number was read
  await throwBtn(page).click(); await expect.poll(() => page.evaluate(() => (window.__totals || []).length)).toBe(2); const dmg = (await rolls(page)).at(-1); await expect(under(page)).toHaveText(new RegExp(`^\\S.*'s \\S.* hits Goblin, rolled ${n} to hit, \\d+ damage\\.$`)); expect(+(await sum.textContent())).toBe(+dmg.total);
  const told = await page.evaluate(() => window.__totals); expect(told.map(x => x[1])).toEqual([String(n), String(dmg.total)]); if (n !== 19) expect(told[0][2]).toBe(`19 ${n > 19 ? '+' : '−'} ${Math.abs(n - 19)}`);
  await page.waitForTimeout(500); await expect(mat(page)).toBeVisible(); const at = Date.now(); await mat(page).getByRole('button', { name: 'Go on' }).click(); await expect(mat(page)).toBeHidden(); expect(Date.now() - at).toBeLessThan(1800);
});
test('MD-158: under the mat a miss is said', async ({ app, page }) => {
  const { key } = await fight(app, page, { mat: { mode: 'ok', faces: [2] } }); await attackBtn(page).click(); await throwBtn(page).click();
  await expect(under(page)).toHaveText(/^\S.*'s \S.* misses Goblin, rolled \d+ to hit\.$/); await acted(page, key); await expect(mat(page)).toBeHidden({ timeout: 8000 });
});
test('@quick MD-158: what a death save comes to', async () => {
  const { deathMeans } = await import('../src/table/ownroll.js'), say = (n, x) => deathMeans({ dying: { 'c:a': x }, cards: { v: { card: { cid: 'a', name: 'Vex Marlowe' } } } }, 'c:a')(n);
  const x = { s: 0, f: 1, st: 'dying', due: true }; expect([say(20, x), say(14, x), say(5, x), say(1, x), say(12, { ...x, s: 2 })]).toEqual(['back up with 1 HP, rolled 20', '1 of 3, rolled 14', '2 of 3 failed, rolled 5', 'dead, rolled 1', 'stable, rolled 12'].map(w => `Vex: death save, ${w}`));
});
test('MD-158: a leaning die thrown again is said, and its throw counts though it took longer than the wait', async ({ app, page }) => {
  test.setTimeout(90000); await fight(app, page, { mat: { mode: 'again', after: 15200 } }); await attackBtn(page).click(); await throwBtn(page).click();
  await expect(mat(page)).toContainText('A die was leaning: it is thrown again.'); await expect(onMat(page)).toHaveText(/\d/, { timeout: 20000 }); expect((await rolls(page)).find(r => /d20/.test(r.detail)).detail).toContain('19');
});
test('@quick MD-158: how a total came about', async () => {
  const { sumWords } = await import('../src/table/owndice.js'); expect([sumWords([20], [12], 17), sumWords([20], [12], 12), sumWords([6, 6], [2, 3], 4), sumWords([20, 20], [3, 17], 22), sumWords([6, 6], [2, 3], 5)]).toEqual(['12 + 5', '', '2 + 3 − 1', 'thrown: 3 and 17', '2 + 3']);
});
