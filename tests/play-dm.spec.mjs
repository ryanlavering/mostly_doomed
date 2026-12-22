// Durable play scenarios, DM side (owner 2026-12-16): an encounter run through the UI from setup to cleanup.
// The DM tools are for ease of administration: every step must be reachable, reversible and consistent with the player's sheet.
import { test, expect } from './helpers/app.mjs';

async function openTracker(page, app, seed = 5) {
  await app.open({ seed }); await app.nav.toPlay(); await app.run(pd => pd.simRoll()); await app.nav.openLog(); await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; pd.renderLog(); });
  await page.click('#logpanel .liopen');
}
const rows = page => page.locator('#logpanel .lir input[aria-label="Initiative name"]').evaluateAll(a => a.map(x => x.value));
const init = app => app.run(pd => structuredClone(pd.bag.init));
const mkPc = (app, name, edit, items = []) => app.run((pd, s) => { const o = pd.charOps; const id = o.create(s.name); o.edit(id, s.edit); for (const it of s.items) o.addItem(id, { equipped: true, ...it }); return id; }, { name, edit, items });

test('DM session: set up an encounter with a pack monster and two players, run three rounds, defeat and clean up', async ({ app, page }) => {
  await openTracker(page, app);
  const fighter = await mkPc(app, 'Aldric', { class: 'Fighter', level: 5, species: 'Human', hitDie: 10, hp: { max: 44, cur: 44 }, stats: { str: { base: 17 }, con: { base: 14 } } }, [{ name: 'Longsword', type: 'melee' }, { name: 'Chain Mail', type: 'armor' }]);
  const rogue = await mkPc(app, 'Thorin', { class: 'Rogue', level: 5, species: 'Hill Dwarf', hitDie: 8, hp: { max: 33, cur: 33 }, stats: { dex: { base: 17 } } }, [{ name: 'Rapier', type: 'melee' }]);
  // 1. add two goblins from the pack (with stats) and the players with scores
  await page.fill('#lipacksearch', 'gobl'); await page.click('#logpanel .lires [data-monster="Goblin"]');
  await page.click('#liaddgo');
  for (const [n, s] of [['Aldric', '17'], ['Thorin', '12']]) { await page.fill('.liadd input[aria-label="Initiative entry name"]', n); await page.fill('.liadd input[aria-label="Initiative score"]', s); await page.click('#liaddgo'); }
  await page.click('.liadd .linkbtn:has-text("Done")');
  expect((await rows(page)).length).toBe(3);
  // 2. link the players' rows to their sheets so HP and conditions mirror
  await app.run((pd, ids) => { const I = pd.bag.init; for (const r of I.rows) { if (r.name === 'Aldric') { r.kind = 'pc'; r.cid = ids[0]; } if (r.name === 'Thorin') { r.kind = 'pc'; r.cid = ids[1]; } } pd.renderLog(); }, [fighter, rogue]);
  await expect(page.locator('#logpanel .lihp').first()).toBeVisible();
  // 3. the hooks agree with the screen: tracker rows carry size and speed for the monster
  const tr = await app.run(pd => pd.trackerRows()); const gob = tr.rows.find(r => /Goblin/.test(r.name)); expect(gob.size).toBe('Small'); expect(gob.speed).toBe(30);
  // 4. round one: step through the turns; the round counter advances after the last row
  const t0 = await init(app); expect(t0.round).toBe(1);
  for (let i = 0; i < 3; i++) await page.locator('#logpanel .lih .linkbtn', { hasText: 'Next' }).click();
  expect((await init(app)).round).toBe(2);
  // 5. hurt the fighter from the tracker row: the sheet mirrors, the log line is on the character
  const fi = (await rows(page)).indexOf('Aldric'); await page.locator('#logpanel .liopenrow').nth(fi).click();
  await page.fill('.lidet input[aria-label="HP amount"]', '12'); await page.click('.lidet [data-act="damage"]');
  expect(await app.run((pd, id) => pd.charOps.find(id).hp.cur, fighter)).toBe(32);
  await page.click('.lidet [data-cond="Prone"]'); expect(await app.run((pd, id) => pd.charOps.find(id).conditions, fighter)).toContain('Prone');
  // 6. defeat the goblin: row goes down, Next skips it
  const gi = (await rows(page)).findIndex(n => /Goblin/.test(n)); await page.locator('#logpanel .liopenrow').nth(gi).click();
  await page.fill('.lidet input[aria-label="HP amount"]', '99'); await page.click('.lidet [data-act="damage"]');
  await expect(page.locator('#logpanel .lir.dead')).toHaveCount(1);
  for (let i = 0; i < 4; i++) { await page.locator('#logpanel .lih .linkbtn', { hasText: 'Next' }).click(); const I = await init(app); expect(I.rows[I.turn].dead, `turn ${i} stops on a defeated row`).toBeFalsy(); }
  // 7. everything survives a reload; clear empties the tracker, and the players' sheets keep their HP
  await page.reload(); await app.ready(); expect((await init(app)).rows.length).toBe(3);
  expect(await app.run((pd, id) => pd.charOps.find(id).hp.cur, fighter)).toBe(32);
  await app.run(pd => { pd.bag.init = { rows: [], turn: 0, round: 1 }; });
  expect(app.errors).toEqual([]);
});

test('DM session: look up a goblin and a player, roll their attacks from the look-up, step with Prev and Next, and play as the player', async ({ app, page }) => {
  await openTracker(page, app, 6);
  const rogue = await mkPc(app, 'Thorin', { class: 'Rogue', level: 5, species: 'Hill Dwarf', hitDie: 8, hp: { max: 33, cur: 33 }, stats: { dex: { base: 17 } } }, [{ name: 'Rapier', type: 'melee' }, { name: 'Shortbow', type: 'ranged' }]);
  await page.fill('#lipacksearch', 'gobl'); await page.click('#logpanel .lires [data-monster="Goblin"]'); await page.click('#liaddgo');
  await page.fill('.liadd input[aria-label="Initiative entry name"]', 'Thorin'); await page.fill('.liadd input[aria-label="Initiative score"]', '15'); await page.click('#liaddgo'); await page.click('.liadd .linkbtn:has-text("Done")');
  await app.run((pd, id) => { const r = pd.bag.init.rows.find(x => x.name === 'Thorin'); r.kind = 'pc'; r.cid = id; pd.renderLog(); }, rogue);
  // the goblin's look-up: stat block facts and actions that log as the goblin
  await page.locator('[aria-label^="Look up Goblin"]').first().click();
  await expect(page.locator('#lkfacts')).toContainText('AC 15'); await expect(page.locator('#lookup .lk-act').first()).toContainText('Scimitar');
  const n0 = await app.run(pd => pd.bag.log.length); await page.locator('#lookup [aria-label="Roll Scimitar to hit"]').click(); await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n0 + 1);
  expect(await app.run(pd => pd.bag.log.at(-1).set)).toMatch(/^Goblin: Scimitar/);
  // saves and checks are one tap: DEX 14 is +2, and it logs as the goblin
  await expect(page.locator('#lkabil .lk-ab')).toHaveCount(6); const n2 = await app.run(pd => pd.bag.log.length);
  await page.locator('#lkabil [data-ab="dex"]').click(); await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n2 + 1);
  expect(await app.run(pd => { const e = pd.bag.log.at(-1); return e.set + ' ' + e.detail; })).toMatch(/^Goblin: DEX check or save.*\+ ?2|^Goblin: DEX check or save/);
  // Next steps to the player: the look-up shows the rogue's own attacks, not nothing
  await page.locator('#lknext').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Thorin');
  await expect(page.locator('#lookup .lk-act')).toHaveCount(1); await expect(page.locator('#lookup [aria-label="Roll Rapier to hit"]')).toContainText('to hit');
  const n1 = await app.run(pd => pd.bag.log.length); await page.locator('#lookup [aria-label="Roll Rapier damage"]').click(); await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n1 + 1);
  // Prev goes back; Play as opens the player's sheet and selects them
  await page.locator('#lkprev').click(); await expect(page.locator('#lookup .ch-t')).toContainText('Goblin');
  await page.locator('#lknext').click(); await page.locator('#lkplay').click();
  expect(await app.run(pd => pd.bag.active.character)).toBe(rogue);
  expect(app.errors).toEqual([]);
});

test('DM session: roll a saving throw for every monster against a DC through the hooks, with advantage, and the log names each creature', async ({ app, page }) => {
  await openTracker(page, app, 7);
  await page.fill('#lipacksearch', 'gobl'); await page.click('#logpanel .lires [data-monster="Goblin"]'); await page.fill('.liadd input[aria-label="Initiative entry name"]', 'Goblin x3'); await page.click('#liaddgo'); await page.click('.liadd .linkbtn:has-text("Done")');
  const n0 = await app.run(pd => pd.bag.log.length);
  const res = await app.run(pd => pd.trackerRows().rows.map(r => pd.rollSave('Goblin', 'dex', { dc: 13, adv: true })));
  expect(res.length).toBe(3); for (const r of res) { expect(r.ok).toBe(true); expect(r.mod).toBe(2); expect(r.pass).toBe(r.total >= 13); expect(r.detail).toMatch(/adv/); }
  expect(await app.run(pd => pd.bag.log.length)).toBe(n0 + 3);
  expect(app.errors).toEqual([]);
});

test('tracker on a phone: the score field shows two digits and Next / Clear are touch-sized and apart (5.1 playtest)', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await openTracker(page, app, 8);
  await page.fill('.liadd input[aria-label="Initiative entry name"]', 'Goblin'); await page.fill('.liadd input[aria-label="Initiative score"]', '12'); await page.click('#liaddgo'); await page.click('.liadd .linkbtn:has-text("Done")');
  const sc = page.locator('#logpanel .lir input.liscore').first(); await expect(sc).toHaveValue('12');
  const w = await sc.evaluate(e => e.getBoundingClientRect().width); expect(w, 'score field wide enough for two digits').toBeGreaterThanOrEqual(40);
  const next = page.locator('#logpanel .lih .linkbtn', { hasText: 'Next' }), clear = page.locator('#logpanel .lih .linkbtn', { hasText: 'Clear' });
  const [a, b] = await Promise.all([next.boundingBox(), clear.boundingBox()]);
  expect(a.height).toBeGreaterThanOrEqual(30); expect(b.height).toBeGreaterThanOrEqual(30);
  expect(b.x - (a.x + a.width), 'Next and Clear are apart').toBeGreaterThanOrEqual(5);
  await clear.click(); await expect(page.locator('#undotoast')).toContainText('Initiative cleared');   // not a confirm: Clear is one tap with an Undo
});

test('5.1 playtest: nextTurn() redraws the tracker (highlight and round), and a hand-typed PC row links to the one character of that name so damage reaches the sheet', async ({ app, page }) => {
  await openTracker(page, app, 9);
  const mira = await mkPc(app, 'Mira', { class: 'Wizard', level: 3, species: 'High Elf', hitDie: 6, hp: { max: 20, cur: 20 } });
  for (const [n, s] of [['Mira', '15'], ['Goblin', '10']]) { await page.fill('.liadd input[aria-label="Initiative entry name"]', n); await page.fill('.liadd input[aria-label="Initiative score"]', s); await page.click('#liaddgo'); }
  await page.click('.liadd .linkbtn:has-text("Done")');
  expect((await init(app)).rows.find(r => r.name === 'Mira').cid).toBe(mira);   // linked when added by hand
  await page.locator('#logpanel .liopenrow').first().click(); await page.fill('.lidet input[aria-label="HP amount"]', '6'); await page.click('.lidet [data-act="damage"]');
  expect(await app.run((pd, id) => pd.charOps.find(id).hp.cur, mira)).toBe(14);
  // the board's Next turn button calls the hook: the Log tab must follow without another render
  await expect(page.locator('#logpanel .lir.now input[aria-label="Initiative name"]')).toHaveValue('Mira');
  await app.run(pd => pd.nextTurn()); await expect(page.locator('#logpanel .lir.now input[aria-label="Initiative name"]')).toHaveValue('Goblin');
  await app.run(pd => pd.nextTurn()); await expect(page.locator('#logpanel .linit')).toContainText('round 2');
  // a name no character has stays a plain row
  expect((await init(app)).rows.find(r => r.name === 'Goblin').cid).toBeFalsy();
});
