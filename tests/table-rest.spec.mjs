// PD-361: the DM offers a short or long rest; each person answers for their own character; seats and bots rest at once.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { twoPlayers, until, randomIntoParty } from './helpers/table.mjs';

/** The drawer is rebuilt on every op, so a locator screenshot can lose its element mid-capture: clip the page to the box instead. */
const shot = (loc, path) => expect(async () => { await loc.scrollIntoViewIfNeeded({ timeout: 1000 }); const clip = await loc.boundingBox(); await loc.page().screenshot({ path, clip }); }).toPass({ timeout: 10000 });   // the drawer may be redrawn between the steps
const ctx = { host: 'dm', isActive: () => true };
let S = 0;
const op = (k, d, a = 'dm') => ({ k, d, a, s: ++S }), red = (g, o) => game.reduce(g, o, ctx);
const card = (cid, name) => ({ card: { cid, name, hp: { cur: 9, max: 9 }, conds: [] } });
const table = () => ({ ...game.init(), dm: 'dm', cards: { p1: card('a', 'Rook'), p2: card('b', 'Vex'), 'bot:c': { ...card('c', 'Sera'), seat: true, bot: true } } });

test('@quick an offer lists everyone as waiting and gives each character one prompt, with no map needed', () => {
  const g = red(table(), op('g/rest', { kind: 'long' }));
  expect(g.map).toBeNull();
  expect(g.rest.kind).toBe('long');
  expect(g.rest.rows.map(r => [r.cid, r.st])).toEqual([['a', 'ask'], ['b', 'ask'], ['c', 'ask']]);
  expect(g.fx.filter(f => f.kind === 'rest').map(f => [f.key, f.rk, f.label])).toEqual([['c:a', 'long', 'Take a long rest now?'], ['c:b', 'long', 'Take a long rest now?'], ['c:c', 'long', 'Take a long rest now?']]);
});

test('@quick only the DM offers, only long or short, and never in a fight', () => {
  const g = table();
  expect(red(g, op('g/rest', { kind: 'long' }, 'p1'))).toBe(g);
  for (const kind of ['epic', '', null, undefined, 5]) expect(red(g, op('g/rest', { kind }))).toBe(g);
  for (const phase of ['combat', 'rolling']) { const f = { ...g, enc: { phase, order: [], down: {}, queue: [] } }; expect(red(f, op('g/rest', { kind: 'short' }))).toBe(f); }
  expect(red({ ...g, enc: { phase: 'free', order: [], down: {}, queue: [] } }, op('g/rest', { kind: 'short' })).rest.kind).toBe('short');
  expect(red({ ...game.init(), dm: 'dm' }, op('g/rest', { kind: 'long' })).rest).toBeNull();   // nobody to offer it to
});

test('@quick a person answers once for their own character; taken and declined show; the prompt goes with the answer', () => {
  let g = red(table(), op('g/rest', { kind: 'long' }));
  const id = g.rest.id;
  expect(red(g, op('g/restans', { id, cid: 'b', ok: true }, 'p1'))).toBe(g);   // not their character
  expect(red(g, op('g/restans', { id, cid: 'a', ok: 'yes' }, 'p1'))).toBe(g);
  expect(red(g, op('g/restans', { id: 'old', cid: 'a', ok: true }, 'p1'))).toBe(g);   // not this offer
  g = red(g, op('g/restans', { id, cid: 'a', ok: true }, 'p1'));
  g = red(g, op('g/restans', { id, cid: 'b', ok: false }, 'p2'));
  expect(g.rest.rows.map(r => r.st)).toEqual(['taken', 'declined', 'ask']);
  expect(g.fx.map(f => f.key)).toEqual(['c:c']);
  expect(red(g, op('g/restans', { id, cid: 'a', ok: true }, 'p1'))).toBe(g);   // a second tap from the same prompt changes nothing
  expect(red(g, op('g/restans', { id, cid: 'b', ok: true }, 'p2'))).toBe(g);   // nor does changing a no into a yes
});

test('@quick the DM can answer only for a seat; a repeated offer retires the old prompts so none can apply twice', () => {
  let g = red(table(), op('g/rest', { kind: 'long' }));
  const id1 = g.rest.id;
  expect(red(g, op('g/restans', { id: id1, cid: 'a', ok: true }))).toBe(g);   // the DM cannot rest a person's character for them
  g = red(g, op('g/restans', { id: id1, cid: 'c', ok: true }));
  expect(g.rest.rows[2].st).toBe('taken');
  g = red(g, op('g/rest', { kind: 'short' }));
  expect(g.rest.id).not.toBe(id1);
  expect(g.fx.every(f => f.rid === g.rest.id && f.rk === 'short')).toBe(true);
  expect(red(g, op('g/restans', { id: id1, cid: 'a', ok: true }, 'p1'))).toBe(g);   // an answer to the old offer is refused
  expect(g.rest.rows.every(r => r.st === 'ask')).toBe(true);
});

test('@quick a rest prompt cannot be dropped with fxdone; the DM can close the offer; a restore clears it', () => {
  let g = red(table(), op('g/rest', { kind: 'long' }));
  const f = g.fx[0];
  expect(red(g, op('g/fxdone', { id: f.id }, 'p1'))).toBe(g);
  expect(red(g, op('g/fxdone', { id: f.id }))).toBe(g);
  expect(red(g, op('g/rest', { stop: true }, 'p1'))).toBe(g);
  const closed = red(g, op('g/rest', { stop: true }));
  expect(closed.rest).toBeNull(); expect(closed.fx).toHaveLength(0);
  const { rest: _r, ...old } = game.init();   // a table from before this feature
  expect(red({ ...old, dm: 'dm' }, op('g/restans', { id: 'x', cid: 'a', ok: true }))).toEqual({ ...old, dm: 'dm' });
});

test('the DM offers a long rest; the seat rests at once; the other device takes or declines its own prompt once', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await randomIntoParty(page);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.seat));
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { hp: { max: c.hp.max, cur: 1 } }); });   // the seat is hurt
  await page.setViewportSize({ width: 390, height: 844 });
  const offer = page.locator('#tabledrawer [data-key="restoffer"]');
  await expect(offer).toBeVisible();
  await shot(offer, 'test-results/shots/rest-offer-dm-390.png');
  await offer.getByRole('button', { name: 'Long' }).click();
  await until(page, () => !!window.__pdTable.view().game.rest);
  await until(page, () => window.__pd.charOps.list().every(c => c.hp.cur === c.hp.max));   // the seat rested by itself
  await b.setViewportSize({ width: 390, height: 844 });
  const prompt = b.locator('#tabledrawer [data-key="fx"]');
  await expect(prompt).toContainText('Take a long rest now?');
  await shot(prompt, 'test-results/shots/rest-prompt-player-390.png');
  const hp0 = await b.evaluate(() => window.__pd.charOps.list().find(c => c.name === 'Thorn').hp.cur);
  expect(hp0).toBe(14);
  await prompt.getByRole('button', { name: 'Take long rest' }).click();
  await until(b, () => window.__pd.charOps.list().find(c => c.name === 'Thorn').hp.cur === 20);
  await until(page, () => window.__pdTable.view().game.rest.rows.every(r => r.st === 'taken'));
  const card = page.locator('#tabledrawer [data-key="rest"]');
  await expect(card).toContainText('2 of 2 rested');
  await expect(async () => { await card.scrollIntoViewIfNeeded({ timeout: 1000 }); await shot(card, 'test-results/shots/rest-status-dm-390.png'); }).toPass({ timeout: 10000 });   // the drawer may redraw between the two
  // a second offer, declined: nothing is applied
  await b.evaluate(() => window.__pd.charOps.edit(window.__pd.charOps.list().find(c => c.name === 'Thorn').id, { hp: { max: 20, cur: 5 } }));
  await page.locator('#tabledrawer [data-key="restoffer"]').getByRole('button', { name: 'Short' }).click();
  await b.locator('#tabledrawer [data-key="fx"]').getByRole('button', { name: 'Not now' }).click();
  await until(page, () => window.__pdTable.view().game.rest.rows.some(r => r.st === 'declined'));
  await expect(page.locator('#tabledrawer [data-key="rest"]')).toContainText('not now');
  expect(await b.evaluate(() => window.__pd.charOps.list().find(c => c.name === 'Thorn').hp.cur)).toBe(5);
});
