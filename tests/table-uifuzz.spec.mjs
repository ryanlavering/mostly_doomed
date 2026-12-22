// UI-level leak fuzz (docs/playtest/v5.4-session-findings.md, runs 10-12): random DM actions through the real map UI with canary monsters; after every action no player seat may see a canary that has no public token. The reducer-level fuzz (table-fuzz.spec.mjs) cannot see bugs where the DM UI submits ops the board refuses.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';
import { findLeaks } from './helpers/leak.mjs';

const CANARIES = ['Zzgob', 'Zzorc', 'Zztroll'];
const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; };
const cellAt = async (p, x, y) => p.locator('#tabledrawer canvas').click({ ...await on(p.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }), timeout: 1500 });
const TOOLS = ['Floor', 'Wall', 'Door', 'Locked', 'Reveal'];

async function step(page, b, r, log) {
  const x = Math.floor(r() * 4), y = Math.floor(r() * 4), pick = r();   // a small area so hidden tokens, walls and walkers collide often
  const btn = n => page.getByRole('button', { name: n, exact: true });
  const tryDo = async (what, fn) => { log.push(what); try { await fn(); } catch { /* a control that is not on screen right now is part of the fuzz */ } };
  if (pick < 0.30) {
    await tryDo('place', async () => { await btn('Place token').click({ timeout: 800 }); const sel = page.locator('#tabledrawer select[aria-label="Token to place"]'); const opts = await sel.locator('option').allInnerTexts(); await sel.selectOption({ label: opts[Math.floor(r() * opts.length)] }); if (r() < 0.5) await page.getByLabel('Place hidden').check({ timeout: 800 }); await cellAt(page, x, y); });
  } else if (pick < 0.50) {
    await tryDo('move', async () => { await btn('Move').click({ timeout: 800 }); await cellAt(page, x, y); await cellAt(page, Math.floor(r() * 4), Math.floor(r() * 4)); if (r() < 0.6) await cellAt(page, x, y); });
  } else if (pick < 0.62) {
    await tryDo('reveal-token', async () => { await btn('Move').click({ timeout: 800 }); await cellAt(page, x, y); await btn('Reveal token').click({ timeout: 800 }); });
  } else if (pick < 0.76) {
    await tryDo('paint', async () => { await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: TOOLS[Math.floor(r() * TOOLS.length)] }, { timeout: 800 }); await cellAt(page, x, y); await btn('Move').click({ timeout: 800 }); });
  } else if (pick < 0.82) {
    await tryDo('remove', async () => { await btn('Remove token').click({ timeout: 800 }); await cellAt(page, x, y); });
  } else if (pick < 0.88) {
    await tryDo('hide-all', async () => { await btn(r() < 0.5 ? 'Hide all' : 'Reveal all').click({ timeout: 800 }); });
  } else if (pick < 0.94) {
    await tryDo('free', async () => { await page.getByLabel('Free move (no rules)').setChecked(r() < 0.5, { timeout: 800 }); });
  } else {
    // a player walks their own token wherever the board allows (onto a hidden token's cell, say)
    await tryDo('player-move', async () => { await b.evaluate(([nx, ny]) => { const t = window.__pdTable, g = t.view().game, me = Object.values(g.cards).find(c => c.card.name === 'Thorn'); if (!me) return; const key = 'c:' + me.card.cid, p = g.pos[key]; if (p) t.submit('g/move', { key, from: { x: p.x, y: p.y }, path: [{ x: nx, y: ny }] }); }, [x, y]); });
  }
  await page.waitForTimeout(120);
}

for (const seed of [11, 22, 33, 44, 55]) {
  test(`UI leak fuzz seed ${seed}: no canary reaches a player without a public token`, async ({ app, page, context }) => {
    test.setTimeout(240000);
    const b = await twoPlayers(app, page, context);
    await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
    await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
    await page.evaluate(() => { const o = window.__pdTable.view().game.cards; const cid = Object.values(o)[0].card.cid; window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Zzgob', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }, { name: 'Zzorc', total: 9, kind: 'npc', hp: { cur: 7, max: 7 } }, { name: 'Zztroll', total: 6, kind: 'npc', hp: { cur: 7, max: 7 } }, { name: 'Thorn', total: 15, kind: 'pc', cid }] }; });
    // give the player a token so walking onto hidden cells is possible
    await page.getByRole('button', { name: 'Place token', exact: true }).click();
    await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cellAt(page, 0, 0);
    const r = rng(seed), log = [];
    for (let i = 0; i < 60; i++) {
      await step(page, b, r, log);
      const leaks = await findLeaks([b], CANARIES);
      expect(leaks, `after step ${i} (${log.slice(-6).join(' > ')})`).toEqual([]);
    }
  });
}

test('the leak oracle itself catches a planted leak (a refused op published on purpose)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const m = await import('/src/table/pd-game.js'); m.game.dropRefused = false; window.__pdTable.submit('g/place', { key: 'm:Zzgob', x: 9999, y: 1, sz: 1 }); });   // off the board: the reducer refuses, the guard is off, so it is logged
  await page.waitForTimeout(500);
  const leaks = await findLeaks([b], CANARIES);
  expect(leaks.some(l => l.name === 'Zzgob' && l.where === 'log')).toBe(true);
});
