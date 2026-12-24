// PD-425: the DM sees a player's action before it happens: Allow on a countdown, Wait, Deny.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore, openSheet, closeSheet, createMap } from './helpers/table.mjs';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { cleanAllow, pending, counting, ruleOf } from '../src/table/allow.js';
import { encode, makeMap } from '../src/map/grid.js';

/** A table with a DM, two players with a character each on the map, and free movement running. */
function table(allow) {
  const ops = [], seq = {}; let l = 0;
  const op = (a, k, d = {}) => { ops.push({ a, s: seq[a] = (seq[a] || 0) + 1, l: ++l, k, d }); return reduce(ops, game).game; };
  op('dm', 'create', { title: 'T', name: 'DM' }); op('ann', 'join', { name: 'Ann' }); op('ben', 'join', { name: 'Ben' });
  op('ann', 'g/card', { card: { cid: 'vex', name: 'Vex' } }); op('ben', 'g/card', { card: { cid: 'oak', name: 'Oak' } });
  op('dm', 'g/map', { enc: encode(makeMap(8, 6)) }); op('dm', 'g/place', { key: 'c:vex', x: 1, y: 1 }); op('dm', 'g/place', { key: 'c:oak', x: 1, y: 3 }); op('dm', 'g/enc', {});
  if (allow) op('dm', 'g/allowset', allow); return op;
}
const door = { type: 'object', key: 'c:vex', text: 'Vex: open the door' };

test('@quick settings: only the DM sets them, nonsense becomes the start value, and without them nobody asks', () => {
  const op = table(); expect(op('ann', 'g/allowset', { on: true }).allow).toBeUndefined(); expect(op('ann', 'g/decl', door).decl).toBeUndefined();
  const g = op('dm', 'g/allowset', { on: true, secs: 99, rules: { move: { free: 'constructor', fight: 'deny' }, bogus: {} } });
  expect(g.allow.secs).toBe(3); expect(g.allow.rules.move).toEqual({ free: 'count', fight: 'deny' }); expect(g.allow.rules.bogus).toBeUndefined();
  expect([ruleOf(g, 'object'), ruleOf(g, 'basic'), ruleOf(g, 'friend')]).toEqual(['count', 'once', 'wait']);
  expect(ruleOf(op('dm', 'g/allowset', { on: false }), 'friend')).toBe('once');
});

test('@quick a declared action: one per player, held, allowed or denied by the DM only, and taken back by its player only', () => {
  const op = table({}); let g = op('ann', 'g/decl', door); const id = g.decl[0].id;
  expect(pending(g, 'dm')).toMatchObject([{ id, a: 'ann', secs: 3 }]); expect(op('ann', 'g/decl', door).decl).toHaveLength(1);
  expect(op('ben', 'g/decl', door).decl).toHaveLength(1);   // not Ben's character
  expect(op('ben', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('ask'); expect(op('ann', 'g/declans', { id, act: 'no' }).decl[0].st).toBe('ask'); expect(op('ben', 'g/declx', { id }).decl).toHaveLength(1);
  g = op('dm', 'g/declans', { id, act: 'hold' }); expect(counting(pending(g, 'dm'))).toBe(null);
  expect(op('ann', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('hold');   // what the DM holds is not let through by the player
  g = op('dm', 'g/declans', { id, act: 'no', why: ' it is\nstuck ' }); expect(g.decl[0]).toMatchObject({ st: 'no', why: 'it is stuck' }); expect(pending(g, 'dm')).toEqual([]);
  expect(op('ann', 'g/declx', { id }).decl).toEqual([]);
});

test('@quick with the DM\'s phone gone the player\'s device ends the countdown, but not while paused, nor when the rule is to wait', () => {
  const op = table({}); let id = op('ann', 'g/decl', door).decl[0].id;
  op('dm', 'g/pause', { on: true }); expect(op('ann', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('ask');
  op('dm', 'g/pause', { on: false }); expect(op('ann', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('ok'); op('ann', 'g/declx', { id });
  id = op('ann', 'g/decl', { ...door, type: 'friend' }).decl[0].id; expect(op('ann', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('ask');
  op('ann', 'g/declx', { id }); op('dm', 'g/allowset', { secs: 0 }); id = op('ann', 'g/decl', door).decl[0].id; expect(op('ann', 'g/declans', { id, act: 'ok' }).decl[0].st).toBe('ask');
});

test('@quick queued moves get the same answers: a held one holds up the rest (PD-447), a denied one is told, and a released one walks', () => {
  const op = table({}); op('ann', 'g/queue', { key: 'c:vex', path: [{ x: 2, y: 1 }] }); let g = op('ben', 'g/queue', { key: 'c:oak', path: [{ x: 2, y: 3 }] }); const [q1, q2] = g.enc.queue;
  expect(counting(pending(g, 'dm')).id).toBe(q1.id); g = op('dm', 'g/declans', { id: q1.id, act: 'hold' }); expect(counting(pending(g, 'dm'))).toBe(null); expect(op('ben', 'g/declans', { id: q2.id, act: 'ok' }).enc.queue).toHaveLength(2);
  g = op('dm', 'g/qgo', { id: q2.id }); expect(g.pos['c:oak']).toMatchObject({ x: 2, y: 3 }); expect(g.pos['c:vex']).toMatchObject({ x: 1, y: 1 });
  g = op('dm', 'g/declans', { id: q1.id, act: 'no', why: 'a noise' }); expect(g.enc.queue).toEqual([]); expect(g.decl).toMatchObject([{ a: 'ann', st: 'no', why: 'a noise' }]); expect(g.pos['c:vex']).toMatchObject({ x: 1, y: 1 });
  g = op('ann', 'g/queue', { key: 'c:vex', path: [{ x: 2, y: 1 }] }); g = op('ann', 'g/declans', { id: g.enc.queue[0].id, act: 'ok' }); expect(g.pos['c:vex']).toMatchObject({ x: 2, y: 1 });   // the DM's phone is gone
});

test('@quick the DM\'s own and the bots\' moves are not asked about; a player who leaves takes the question along', () => {
  const op = table({}); op('dm', 'g/seat', { card: { cid: 'rook', name: 'Rook' } }); op('dm', 'g/place', { key: 'c:rook', x: 4, y: 4 }); let g = op('dm', 'g/queue', { key: 'c:rook', path: [{ x: 4, y: 3 }] });
  expect(pending(g, 'dm')).toEqual([]); g = op('ann', 'g/decl', door); expect(pending(g, 'dm')).toHaveLength(1); expect(op('ann', 'leave').decl).toEqual([]); expect(cleanAllow(null).on).toBe(true);
});

/** Two phones with free movement on a small map, and a closed door beside Thorn. */
async function doorScene(app, page, context, allow) {
  const b = await twoPlayers(app, page, context), cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map); await until(page, id => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
  await page.evaluate(async ({ id, allow }) => { const { exportLocal, importLocal } = await import('/src/map/mappane.js'), { decode, encode } = await import('/src/map/grid.js'), t = window.__pdTable, j = exportLocal(t), m = decode(j.enc); m.cells[m.w + 2] = 'D'; importLocal(t, { ...j, enc: encode(m) }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/enc', {}); localStorage.setItem('md.table.allow', JSON.stringify(allow));   /* the DM's saved choice is told to the table */ t.emit('state'); }, { id: cid, allow });
  await until(b, id => { const g = window.__pdTable.view().game; return g.enc && g.allow && g.pos['c:' + id] && g.map.cells[g.map.w + 2] === 'D'; }, cid); return b;
}
const cell = p => p.evaluate(() => { const m = window.__pdTable.view().game.map; return m.cells[m.w + 2]; });

test('two phones: nothing happens before the answer; Deny tells why, Wait stops the countdown, no answer allows it', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await doorScene(app, page, context, { secs: 4 }), open = async () => { await openSheet(b, 'turns'); await b.locator('#tabledrawer [data-key="doors"]').getByRole('button', { name: 'Open', exact: true }).click(); await closeSheet(b); }, card = page.locator('#tabledrawer [data-allow]');
  await open(); await expect(b.locator('[data-asking]')).toContainText('Waiting for the DM'); await expect(card).toContainText('Thorn: open the door at 2,1'); await expect(card.getByRole('button', { name: /^Allow \d$/ })).toBeVisible();
  await card.getByRole('button', { name: 'Deny' }).click(); await page.getByLabel('Reason, if you like').fill('It is stuck'); await page.getByRole('button', { name: 'Send', exact: true }).click();   // PD-463: denied at once, the reason after
  await expect(b.locator('.nownote')).toContainText('The DM said no: It is stuck'); await expect(b.locator('[data-asking]')).toHaveCount(0); expect(await cell(page)).toBe('D');
  // the reason may overtake the no: it stays on the screen all the same, and does not stick to the next one
  const deny = async () => { await card.getByRole('button', { name: 'Deny' }).click(); await expect(b.locator('[data-asking]')).toHaveCount(0); await closeSheet(page); };
  await open(); await expect(b.locator('[data-asking]')).toBeVisible(); await b.evaluate(() => import('/src/table/allowpane.js').then(m => m.deniedWhy(window.__pdTable, 'It is nailed shut'))); await deny(); await expect(b.locator('.nownote')).toContainText('The DM said no: It is nailed shut');
  await open(); await expect(b.locator('[data-asking]')).toBeVisible(); await deny(); await expect(b.locator('.nownote')).toContainText('The DM said no. Nothing is spent.');
  await open(); await card.getByRole('button', { name: 'Wait' }).click(); await expect(b.locator('[data-asking]')).toContainText('The DM is thinking'); await page.waitForTimeout(5000); expect(await cell(page)).toBe('D');
  await b.getByRole('button', { name: 'Take it back' }).click(); await expect(card).toHaveCount(0); expect(await cell(page)).toBe('D');
  await open(); await expect(card).toBeVisible(); await expect.poll(() => cell(b), { timeout: 12000 }).toBe('O'); await expect(card).toHaveCount(0);
});

test('two phones: a type switched off greys the button, and the settings are the DM\'s', async ({ app, page, context }) => {
  test.setTimeout(60000); const b = await doorScene(app, page, context, {}); await openMore(page, 'tools'); await openSheet(b, 'turns');
  await page.locator('[data-allowset] summary').click(); await page.getByLabel('Open a door, take loot, free a captive: exploring').selectOption('deny');
  const btn = b.locator('#tabledrawer [data-key="doors"]').getByRole('button', { name: 'Open', exact: true }); await expect(btn).toBeDisabled(); await expect(btn).toHaveAttribute('title', 'The DM has switched this off.');
  await expect(b.locator('[data-allowset]')).toHaveCount(0);
  await page.getByLabel('Ask me before players act').uncheck(); await expect(btn).toBeEnabled(); await btn.click(); await expect.poll(() => cell(b)).toBe('O');
});

test('the settings box stays open when the table is drawn anew in the very moment it is opened, and closed when it is closed', async ({ app, page, context }) => {
  test.setTimeout(60000); await doorScene(app, page, context, {}); await openMore(page, 'tools'); const tap = () => page.evaluate(() => { document.querySelector('[data-allowset] summary').click(); window.__pdTable.emit('state'); }), box = page.locator('[data-allowset]');
  await tap(); await page.waitForTimeout(500); await expect(box).toHaveAttribute('open', ''); await tap(); await page.waitForTimeout(500); await expect(box).not.toHaveAttribute('open', '');
});

test('two phones, in a fight: no die is rolled and no action spent until the DM allows the attack; one that comes after the turn does nothing', async ({ app, page, context }) => {
  test.setTimeout(90000); const wait = { rules: { attack: { free: 'count', fight: 'wait' } } }, b = await twoPlayers(app, page, context);
  const cid = await b.evaluate(() => { const id = localStorage.getItem('md.table.cid'); window.__pd.charOps.addItem(id, { name: 'Mace', type: 'melee', equipped: true }); return id; });
  await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
  await page.evaluate(({ id, wait }) => { const t = window.__pdTable; localStorage.setItem('md.table.allow', JSON.stringify(wait)); localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); t.submit('g/enc', {}); }, { id: cid, wait });
  const myTurn = () => page.waitForFunction(k => { const t = window.__pdTable, e = t.view().game.enc; if (!e || e.phase !== 'combat' || !t.view().game.allow) return false; if (e.order[e.turn] === k) return true; t.submit('g/endturn', {}); return false; }, 'c:' + cid, { timeout: 15000, polling: 500 });
  await myTurn(); const strip = b.locator('#tabledrawer [data-now]'), card = page.locator('#tabledrawer [data-allow]'), acted = () => b.evaluate(k => { const g = window.__pdTable.view().game; return { spent: !!(g.enc.acts[k] || {}).action, rolls: g.feed.length }; }, 'c:' + cid);
  const before = await acted(); expect(before.spent).toBe(false); await strip.getByRole('button', { name: /^Attack( |$)/ }).click();
  await expect(card).toContainText('Thorn: attack Goblin with Mace'); expect(await acted()).toEqual(before);
  await page.evaluate(() => window.__pdTable.submit('g/endturn', {})); await expect(b.locator('#tabledrawer [data-now] .nownote')).toContainText('Too late'); await expect(b.locator('#tabledrawer [data-now] .nownote')).toBeInViewport();   // PD-459, PD-460: a refusal shows where the actions are, in view
  await expect(card).toHaveCount(0);
  await myTurn(); await strip.getByRole('button', { name: /^Attack( |$)/ }).click(); await card.getByRole('button', { name: 'Allow' }).click(); await expect.poll(async () => (await acted()).spent, { timeout: 8000 }).toBe(true); await expect(card).toHaveCount(0);
});

test('asking again right after a no is a new question, not "one thing at a time"', async ({ app, page }) => {
  await app.open(); const sent = await page.evaluate(async () => {
    const { askFirst } = await import('/src/table/allowpane.js'), { cleanAllow } = await import('/src/table/allow.js'), out = [];
    const g = { dm: 'dm', allow: cleanAllow({}), enc: { phase: 'free', queue: [] }, decl: [], cards: {}, pos: {} }, t = { view: () => ({ me: 'ann', host: 'dm', game: g }), submit: (k, d) => out.push([k, d.text]), emit() {} }, ask = text => askFirst(t, { type: 'object', key: 'c:a', text }, () => out.push(['ran', text]));
    ask('first'); g.decl = [{ id: 'ann:1', a: 'ann', type: 'object', text: 'first', st: 'ask' }]; ask('too early'); g.decl = [{ ...g.decl[0], st: 'no' }]; ask('again'); return out; });   // no tick in between
  expect(sent).toEqual([['g/decl', 'first'], ['g/decl', 'again']]);
});
