// v5.4 durable play scenario: one whole evening at the table, driven through the real UI from the DM's and from each player's seat.
// Two players (Thorn, Mira) and a DM; map, tokens, initiative, turn-gated moves, a spell area with real saves, an opportunity attack with a real attack roll, round end, DM handoff.
// Shots (every step, both seats): test-results/session/<cfg>/. Findings: docs/playtest/v5.4-session-findings.md. Run: npm test -- table-session
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, extraPlayer, openMore, on } from './helpers/table.mjs';
import { CONFIGS, setConfig, watchErrors, converged, noOverflow, startRecording, saveRecording, logClean } from './helpers/matrix.mjs';
import { audit } from './helpers/friction.mjs';
import { mkdirSync } from 'node:fs';

const cellAt = async (p, x, y) => p.locator('#tabledrawer canvas').click(await on(p.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));
const cidOf = p => p.evaluate(() => window.__pdTable.view().game.cards[window.__pdTable.view().me].card.cid);
const findings = [];
for (const cfg of Object.keys(CONFIGS)) {
  test(`session: a whole evening, DM and two players (${cfg})`, async ({ app, page, context }) => {
    const errs = watchErrors(page); const dir = `test-results/session/${cfg}`; mkdirSync(dir, { recursive: true });
    let n = 0; const who = new Map(); const snap = async (label, ...ps) => { n++; for (const p of ps) { await p.screenshot({ path: `${dir}/${String(n).padStart(2, '0')}-${label}-${who.get(p)}.png` }); const f = await audit(p, { min: p.viewportSize().width > 600 ? 24 : 40 }); for (const x of f) findings.push({ cfg, step: label, who: who.get(p), ...x }); } };
    const thorn = await twoPlayers(app, page, context); watchErrors(thorn);
    const mira = await extraPlayer(page, context, 'Mia', 'Mira'); watchErrors(mira); who.set(page, 'dm'); who.set(thorn, 'thorn'); who.set(mira, 'mira');
    await setConfig(page, thorn, cfg); await mira.setViewportSize({ width: CONFIGS[cfg].pl[0], height: CONFIGS[cfg].pl[1] });
    await until(page, () => Object.keys(window.__pdTable.view().game.cards).length >= 1);
    await startRecording(page, thorn);
    await snap('01-table-no-map', page, thorn, mira);
    await page.getByRole('button', { name: 'Create map' }).click(); await until(thorn, () => !!window.__pdTable.view().game.map);
    await snap('02-map-created', page, thorn, mira);
    await noOverflow(page, thorn, mira);
    const place = async (name, x, y) => { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: name }); await cellAt(page, x, y); };
    await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 2);
    const tc = await cidOf(thorn), mc = await cidOf(mira);
    await page.evaluate(([tc, mc]) => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Thorn', total: 17, kind: 'pc', cid: tc }, { name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 }, ac: 13 }, { name: 'Mira', total: 9, kind: 'pc', cid: mc }] }; }, [tc, mc]);
    await until(thorn, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows.length === 3);
    await place('Thorn', 2, 2); await place('Mira', 2, 4); await place('Goblin', 4, 2);
    await until(mira, () => Object.keys(window.__pdTable.view().game.pos).length === 3);
    await snap('03-tokens-placed', page, thorn, mira);
    // turn gating: Mira is not up. She is told why, and nothing moves (the reducer would drop the move silently, so the UI must say so).
    await cellAt(mira, 2, 4); await cellAt(mira, 4, 4);
    await expect(mira.locator('#tabledrawer .mapstatus')).toContainText("Thorn's turn, not yours yet");
    await snap('04-mira-off-turn', page, thorn, mira);
    await cellAt(mira, 4, 4); await mira.waitForTimeout(300);
    expect(await page.evaluate(() => { const g = window.__pdTable.view().game; return JSON.stringify(Object.entries(g.pos).filter(([k]) => k.startsWith('c:')).map(([k, p]) => [p.x, p.y]).sort()); })).toBe(JSON.stringify([[2, 2], [2, 4]]));
    // Thorn's turn: the strip says so, then select, destination, confirm
    await expect(thorn.locator('#tabledrawer .mapstatus')).toContainText('Your turn, Thorn');
    await cellAt(thorn, 2, 2); await cellAt(thorn, 3, 3); await expect(thorn.locator('#tabledrawer .mapstatus')).toContainText('Tap again to move'); await snap('05-thorn-preview', page, thorn);
    await cellAt(thorn, 3, 3); await until(page, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 3 && p.y === 3));
    await snap('06-thorn-moved', page, thorn, mira);
    // DM walks the goblin away from Thorn: Thorn's player gets the opportunity-attack prompt (nothing rolls by itself)
    await page.getByRole('button', { name: 'Move', exact: true }).click();
    await page.getByLabel('Free move (no rules)').check();
    await cellAt(page, 4, 2); await cellAt(page, 7, 2); await cellAt(page, 7, 2);
    await until(page, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 7));
    await page.getByLabel('Free move (no rules)').uncheck();
    await snap('07-goblin-walked', page, thorn, mira);
    // next turn: Goblin, then Mira (real hook), and Mira casts a cone at the goblin
    await expect(thorn.locator('#tabledrawer [data-now]')).toContainText(/Waiting for you: 1 reaction/);   // the OA prompt is signalled above the board
    // run 13 P2: taking the opportunity attack shows its total in the strip above the board, not only in a feed at the bottom of the drawer
    await thorn.locator('#tabledrawer [data-pending]').getByRole('button', { name: 'Attack' }).click();
    await expect(thorn.locator('#tabledrawer .mapstatus')).toContainText(/(attacks|hits) Goblin/);
    console.log('SESSION thornStrip', await thorn.locator('#tabledrawer .mapstatus').innerText());
    await page.evaluate(() => { window.__pd.nextTurn(); window.__pd.nextTurn(); });
    await until(mira, () => { const r = window.__pdTable.view().game.proj.rows; return r[2].active; });
    await expect(mira.locator('#tabledrawer .mapstatus')).toContainText('Your turn, Mira');
    await mira.getByRole('button', { name: 'Cast area' }).click(); await snap('08-mira-aim-open', page, mira);
    await mira.locator('#tabledrawer select[aria-label="Area shape"]').selectOption({ index: 0 });
    await mira.locator('#tabledrawer select[aria-label="Save"]').selectOption({ index: 1 }); await mira.locator('#tabledrawer input[aria-label="Save DC"]').fill('12');
    await mira.locator('#tabledrawer select[aria-label="Area size"]').selectOption({ index: 3 });
    await cellAt(mira, 3, 4); await cellAt(mira, 8, 2); await snap('09-mira-aim-aimed', page, mira);
    await mira.getByRole('button', { name: 'Cast', exact: true }).click();
    await until(page, () => window.__pdTable.view().game.tpl.length === 1);
    await snap('10-spell-cast', page, thorn, mira);
    const hits = await page.evaluate(() => window.__pdTable.view().game.tpl[0].hits);
    console.log('SESSION hits', JSON.stringify(hits));
    const rollAll = page.getByRole('button', { name: 'Roll all monster saves' });
    if (await rollAll.count()) { await rollAll.click(); await page.waitForTimeout(800); }
    await snap('11-saves-rolled', page, mira);
    console.log('SESSION saves', JSON.stringify(await page.evaluate(() => window.__pdTable.view().game.tpl[0].saves)));
    await page.locator('#tabledrawer').getByRole('button', { name: /^Close (?!the table)/ }).last().click();   // the spell card's own Close, not the drawer's
    await until(thorn, () => window.__pdTable.view().game.tpl.length === 0);
    console.log('SESSION findings', JSON.stringify(findings.slice(0, 40)));
    await converged(page, thorn); await saveRecording('session', cfg, page, thorn);
    expect(errs).toEqual([]);
  });
}

test('DM fog and hidden tokens (playtest F7/F8/F9): Hide all keeps tokens, a hidden monster with a visible initiative row is flagged, Place hidden is one-shot', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows.length === 1);
  const place = async (name, x, y, hidden) => { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: name }); if (hidden) await page.getByLabel('Place hidden').check(); await cellAt(page, x, y); };
  await place('Goblin', 5, 5, true);
  await until(b, () => window.__pdTable.view().game.proj.rows.every(r => r.name !== 'Goblin'));   // run 7 P1: a hidden monster's initiative row is hidden from players too
  expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view().game.proj))).not.toContain('Goblin');
  await page.getByRole('button', { name: 'Place token' }).click(); await expect(page.getByLabel('Place hidden')).not.toBeChecked();   // F9: one-shot
  await place('Thorn', 1, 1, false); await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  await page.getByRole('button', { name: 'Hide all' }).click(); await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
  expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(1);   // F7: Thorn is still on the board
  await page.getByRole('button', { name: 'Reveal all' }).click(); await until(b, () => window.__pdTable.view().game.map.cells.every(c => c !== 'u'));
  expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(1);
  await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 5, 5); await page.getByRole('button', { name: 'Reveal token' }).click();
  await until(b, () => window.__pdTable.view().game.proj.rows.some(r => r.name === 'Goblin'));   // revealing shows the row again
  // the DM's tools and the board share a phone screen: the rarely used controls sit under the board (F16)
  await page.setViewportSize({ width: 390, height: 844 });
  const y = await page.evaluate(() => ({ cv: document.querySelector('#tabledrawer canvas').getBoundingClientRect().top, hide: [...document.querySelectorAll('#tabledrawer button')].find(x => x.textContent === 'Hide all').getBoundingClientRect().top }));
  expect(y.hide).toBeGreaterThan(y.cv);
  await converged(page, b); expect(errs).toEqual([]);
});

test('DM at the table (playtest run 2): Next turn on the board, hidden monster moves, paint drags on touch, hand-over offer is signalled, DM nudge counts only monster saves', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await page.setViewportSize({ width: 390, height: 844 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Orc', total: 8, kind: 'npc', vis: 'band', hp: { cur: 9, max: 9 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows.length === 2);
  const strip = page.locator('#tabledrawer [data-now]');
  await expect(strip).toContainText('Goblin');                        // run 2 #1: the DM sees the turn and steps it without leaving the board
  await strip.getByRole('button', { name: 'Next turn' }).click();
  await expect(strip).toContainText('Orc');
  // hidden monster: select and move it with taps (run 2: it silently did nothing)
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Goblin' }); await page.getByLabel('Place hidden').check(); await cellAt(page, 2, 2);
  await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 2, 2); await cellAt(page, 6, 3);
  expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pd.table.map.'))) || '{}').staged || {}).map(p => [p.x, p.y]))).toEqual([[6, 3]]);
  // touch painting: the canvas must not claim the gesture for scrolling while a paint tool is on (run 2 #2)
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ index: 1 });
  await expect.poll(() => page.locator('#tabledrawer canvas').evaluate(c => getComputedStyle(c).touchAction)).toBe('none');   // polled: a canvas replaced by a redraw reads ''
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await expect.poll(() => page.locator('#tabledrawer canvas').evaluate(c => getComputedStyle(c).touchAction)).toBe('pan-x pan-y');   // polled: a canvas replaced by a redraw reads ''
  // a hand-over offer to the other player is signalled on the board, not only at the bottom of the drawer
  await openMore(page, 'device');
  await page.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: 'Ben' }); await page.getByRole('button', { name: 'Hand over', exact: true }).click();
  await expect(b.locator('#tabledrawer [data-now]')).toContainText('Waiting for you: a DM hand-over');
  await converged(page, b); expect(errs).toEqual([]);
});

test('DM spell area over a hidden token (playtest run 3 P2): the card says who is hidden in it; nothing about it enters the shared state; Cast needs an aim; Next turn ignores a double tap', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Orc', total: 8, kind: 'npc', vis: 'hidden', hp: { cur: 9, max: 9 } }, { name: 'Imp', total: 5, kind: 'npc', vis: 'band', hp: { cur: 3, max: 3 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows.length === 2);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Orc' }); await page.getByLabel('Place hidden').check(); await cellAt(page, 4, 4);
  await page.getByRole('button', { name: 'Cast area' }).click();
  await expect(page.getByRole('button', { name: 'Cast', exact: true })).toBeDisabled();
  await page.locator('#tabledrawer select[aria-label="Area shape"]').selectOption('sphere'); await page.locator('#tabledrawer select[aria-label="Save"]').selectOption({ index: 1 });
  await cellAt(page, 4, 4); await expect(page.getByRole('button', { name: 'Cast', exact: true })).toBeEnabled(); await page.getByRole('button', { name: 'Cast', exact: true }).click();
  await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  await expect(page.locator('#tabledrawer')).toContainText('hidden from players and not tracked here: Orc');
  await logClean(['Orc'], b);   // the player's op log never names the hidden token
  expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view().game.tpl))).not.toContain('Orc');
  const turn = () => page.evaluate(() => window.__pd.bag.init.turn);
  const before = await turn(); await page.getByRole('button', { name: 'Next turn' }).dblclick(); await page.waitForTimeout(500);
  expect(await turn()).toBe((before + 1) % 3);
  await converged(page, b); expect(errs).toEqual([]);
});

test('DM safety and signals (playtest run 4): New map needs a second tap; a character claim or request shows in the board strip', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cellAt(page, 2, 2);
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' }); await cellAt(page, 5, 5); await page.getByRole('button', { name: 'Move', exact: true }).click();
  const walls = () => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pd.table.map.')))).enc);
  const before = await walls();
  await page.getByRole('button', { name: 'New map' }).click();                      // first tap only asks
  await expect(page.getByRole('button', { name: 'Replace this map? Tap again' })).toBeVisible();
  expect(await walls()).toBe(before);
  await page.getByRole('button', { name: 'Replace this map? Tap again' }).click();
  expect(await walls()).not.toBe(before);
  // a claim for a character someone else holds reaches the DM's board strip, not only the card at the bottom
  const cid = await b.evaluate(() => { const g = window.__pdTable.view().game; return Object.values(g.cards).map(c => c.card.cid)[0]; });
  await page.evaluate(c => window.__pdTable.submit('g/claim', { cid: c }), cid);
  await expect(page.locator('#tabledrawer [data-now]')).toContainText(/Waiting for you: .*player request/);
  await converged(page, b); expect(errs).toEqual([]);
});

test('DM places a visible monster into a fogged room (playtest run 5 P2): it is placed hidden with an explanation, never a silent no-op; fast paint strokes leave no gaps', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
  await page.getByRole('button', { name: 'Hide all' }).click(); await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Goblin' }); await cellAt(page, 6, 6);
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('still fogged, so the token is placed hidden');
  expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(0);
  // a fast stroke: pointer moves three cells at a time must still paint every cell in between
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' });
  await expect(page.locator('#tabledrawer select[aria-label="Paint tool"]')).toHaveClass(/primary/);
  let box, was = ''; await expect(async () => { await page.locator('#tabledrawer canvas').scrollIntoViewIfNeeded({ timeout: 1000 }); box = await page.locator('#tabledrawer canvas').boundingBox(); const now = JSON.stringify(box), same = now === was; was = now; expect(box && same).toBeTruthy(); }).toPass({ timeout: 8000, intervals: [250] }); const C = box.width / 10;   // the drawer may still be scrolling to the note
  await page.mouse.move(box.x + C / 2, box.y + 2.5 * C); await page.mouse.down(); await page.mouse.move(box.x + 3.5 * C, box.y + 2.5 * C); await page.evaluate(() => { window.__pdTable.submit('g/elog', { text: 'news in the middle of a stroke' }); window.__pdTable.emit('state'); }); await page.mouse.move(box.x + 6.5 * C, box.y + 2.5 * C); await page.mouse.up();
  const walls = await page.evaluate(() => { const j = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pd.table.map.')))); return j.enc; });
  const m = await page.evaluate(async enc => { const g = await import('/src/map/grid.js'); const d = g.decode(enc); return [0, 1, 2, 3, 4, 5, 6].map(x => d.cells[2 * d.w + x]).join(''); }, walls);
  expect(m).toBe('sssssss');
  await converged(page, b); expect(errs).toEqual([]);
});

test('Roll all monster saves works for pack copies named "Goblin 2" and says so when a roll fails (playtest run 6 P2)', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin 2', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Ghost 1', total: 5, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows.length === 2);
  for (const [n, x] of [['Goblin 2', 4], ['Ghost 1', 4]]) { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: n }); await cellAt(page, x, n === 'Ghost 1' ? 5 : 4); }
  await page.evaluate(() => { const real = window.__pd.rollSave; window.__pd.rollSave = (t, a, o) => t === 'Goblin' ? { ok: true, total: 4, die: 4, pass: false } : (t === 'Goblin 2' ? { ok: false, error: 'no such character or monster' } : { ok: false, error: 'no such character or monster' }); });
  await page.getByRole('button', { name: 'Cast area' }).click(); await page.locator('#tabledrawer select[aria-label="Area shape"]').selectOption('sphere'); await page.locator('#tabledrawer select[aria-label="Area size"]').selectOption({ index: 2 }); await page.locator('#tabledrawer select[aria-label="Save"]').selectOption({ index: 1 });
  await cellAt(page, 4, 5); await page.getByRole('button', { name: 'Cast', exact: true }).click(); await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  await page.getByRole('button', { name: 'Roll all monster saves' }).click();
  await until(page, () => window.__pdTable.view().game.tpl[0].saves['m:Goblin 2'] === false);
  await expect(page.locator('#tabledrawer')).toContainText("Could not roll Ghost 1's save");
  await converged(page, b); expect(errs).toEqual([]);
});

test('conditions show as halos and in text; tapping a token names its conditions (owner request)', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await b.setViewportSize({ width: 390, height: 844 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 }, conds: ['Poisoned', 'Marked'] }, { name: 'Orc', total: 8, kind: 'npc', vis: 'band', hp: { cur: 9, max: 9 }, conds: ['Blinded', 'Stunned', 'Prone'] }, { name: 'Imp', total: 5, kind: 'npc', vis: 'band', hp: { cur: 3, max: 3 }, conds: ['Concentrating'] }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.rows[0].conds);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Goblin' }); await cellAt(page, 4, 4);
  for (const [n, x] of [['Orc', 6], ['Imp', 8]]) { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: n }); await cellAt(page, x, 4); }
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 3);
  mkdirSync('test-results/session', { recursive: true }); await b.screenshot({ path: 'test-results/session/halos-phone.png' });
  await expect(b.locator('#tabledrawer [aria-label="Condition colours"]')).toContainText('Poisoned'); await expect(b.locator('#tabledrawer [aria-label="Condition colours"]')).toContainText('Marked');
  const green = await b.locator('#tabledrawer canvas').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x43) < 10 && Math.abs(d[i + 1] - 0xa0) < 10 && Math.abs(d[i + 2] - 0x47) < 10) return true; return false; });
  expect(green, 'a green (poisoned) arc is drawn').toBe(true);
  await b.locator('#tabledrawer canvas').click(await on(b.locator('#tabledrawer canvas'), { x: 4 * 40 + 20, y: 4 * 40 + 20 }));
  await expect(b.locator('#tabledrawer .mapstatus')).toContainText('Goblin: Poisoned, Marked.');   // also: tapping a monster is no longer silent
  await converged(page, b); expect(errs).toEqual([]);
});

test('the board does not move under a finger (run 8 P2), a wall is never painted under a token, and a lost race says so', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await b.setViewportSize({ width: 390, height: 844 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
  await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
  const place = async (n, x, y) => { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: n }); await cellAt(page, x, y); };
  await place('Thorn', 2, 2); await place('Goblin', 3, 2);
  await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.some(r => r.name === 'Goblin'); });   // CI race: a late turn publication would drop the player's selection
  await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 2 && g.mode.move === 'any'; });
  const top = () => b.evaluate(() => { const c = document.querySelector('#tabledrawer canvas'); return Math.round(c.getBoundingClientRect().top - c.closest('.card').getBoundingClientRect().top); });   // the board's offset inside its card: immune to scrolling
  const t0 = await top(); const cb = b.locator('#tabledrawer canvas');
  await cb.click(await on(cb, { x: 2 * 40 + 20, y: 2 * 40 + 20 })); const t1 = await top();
  await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 })); await expect(b.locator('#tabledrawer .mapstatus')).toContainText('opportunity attack'); const t2 = await top();
  expect([t0, t1, t2]).toEqual([t0, t0, t0]);   // selecting and previewing a move that provokes an attack must not move the board
  // lost race: the DM drops the goblin onto the destination before the player confirms
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Goblin', x: 0, y: 2, sz: 1 }));   // forced onto the destination; refused (occupied or not): the player's move must now fail or land, and say which
  await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 }));
  await expect(b.locator('#tabledrawer .mapstatus')).toContainText('could not move there', { timeout: 8000 });
  // a wall under a token is refused with a reason, and the token stays
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' }); await cellAt(page, 2, 2);
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('A token is standing there');
  expect(await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(2);
  await converged(page, b); expect(errs).toEqual([]);
});

test('Reveal token on a fogged cell is refused and the token stays staged; hand-typed PC rows are not withheld (playtest run 11 P1/P2)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Troll', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }, { name: 'Thorn', total: 15, hp: { cur: 14, max: 20 } }] }; });
  await page.getByRole('button', { name: 'Hide all' }).click(); await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Troll' }); await cellAt(page, 6, 6);
  await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 6, 6);
  await page.getByRole('button', { name: 'Reveal token' }).click();
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('Reveal the fog');
  const stagedLeft = await page.evaluate(() => { const j = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('pd.table.map.')))); return Object.keys(j.staged || {}); });
  expect(stagedLeft).toEqual(['m:Troll']);
  await page.waitForTimeout(800);
  expect(await b.evaluate(() => (localStorage.getItem('game_table/v1') || '').includes('m:Troll'))).toBe(false);   // no refused op in the public log
  // the hand-typed PC row (no kind) links to Thorn's card by name and is published; the Troll row stays private
  await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.some(r => r.name === 'Thorn') && !p.rows.some(r => r.name === 'Troll'); });
});

test('the DM UI never submits a placement the board will refuse: wall, occupied, hidden-occupied, reveal onto a walked-on cell (playtest run 12 P1/P2)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Wraith', total: 12, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Gorbag', total: 9, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }, { name: 'Orc', total: 8, kind: 'npc', vis: 'band', hp: { cur: 7, max: 7 } }] }; });
  const place = async (name, x, y, hidden) => { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: name }); if (hidden) await page.getByLabel('Hidden').check(); await cellAt(page, x, y); };
  const logHas = n => b.evaluate(s => (localStorage.getItem('game_table/v1') || '').includes(s), n);
  // a wall cell
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' }); await cellAt(page, 5, 5); await page.getByRole('button', { name: 'Move', exact: true }).click();
  await place('Wraith', 5, 5, false);
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('wall');
  // an occupied cell
  await place('Orc', 2, 2, false); await until(b, () => !!window.__pdTable.view().game.pos['m:Orc']);
  await place('Wraith', 2, 2, false);
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('Someone is standing there');
  await page.waitForTimeout(600); expect(await logHas('m:Wraith')).toBe(false);
  // hidden token staged, then a visible token onto its cell is refused; a walked-on cell refuses Reveal
  await place('Gorbag', 8, 8, true);
  await place('Wraith', 8, 8, false);
  await expect(page.locator('#tabledrawer .mapstatus')).toContainText('hidden token');
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc', x: 8, y: 8, sz: 1 }));   // the board accepts something onto the hidden token's cell (a player could walk there)
  await until(b, () => { const o = window.__pdTable.view().game.pos['m:Orc']; return o && o.x === 8; });
  await page.getByRole('button', { name: 'Move', exact: true }).click(); await cellAt(page, 8, 8);
  const rv = page.getByRole('button', { name: 'Reveal token' });
  if (await rv.count()) { await rv.click(); await expect(page.locator('#tabledrawer .mapstatus')).toContainText('standing there'); }
  await page.waitForTimeout(600); expect(await logHas('m:Gorbag')).toBe(false);
});

test('placing a pack: the next one is ready after each tap, a hidden one is never offered, and a Large monster takes 2 by 2 squares (run 16, 012 and 035)', async ({ app, page, context }) => {
  const errs = watchErrors(page); const b = await twoPlayers(app, page, context); watchErrors(b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: ['Wolf 1', 'Wolf 2', 'Wolf 3', 'Constrictor Snake'].map((name, i) => ({ name, total: 12 - i, kind: 'npc', vis: 'band', hp: { cur: 11, max: 11 } })) }; });
  const pick = async name => { await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: name }); }, sel = page.locator('#tabledrawer select[aria-label="Token to place"]');
  await pick('Wolf 3'); await page.getByLabel('Place hidden').check(); await cellAt(page, 7, 7); await expect(sel).toHaveCount(0);   // a hidden one ends the tool
  await pick('Wolf 1'); await cellAt(page, 2, 2); await expect(sel).toHaveValue('m:Wolf 2');
  await cellAt(page, 4, 2); await expect(sel).toHaveCount(0);   // Wolf 3 is hidden: not offered
  await pick('Constrictor Snake'); await cellAt(page, 5, 4);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 3);
  expect(await b.evaluate(() => { const p = window.__pdTable.view().game.pos; return [p['m:Wolf 1'].sz, p['m:Wolf 2'].x, p['m:Constrictor Snake'].sz, !!p['m:Wolf 3']]; })).toEqual([1, 4, 2, false]);
  await converged(page, b); expect(errs).toEqual([]);
});
