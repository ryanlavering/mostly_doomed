// PD-361: the DM offers a short or long rest; each person answers for their own character; seats and bots rest at once.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { takeRest, tickRest, renderHitDice, hd, hdRng } from '../src/table/restpane.js';
import { twoPlayers, until, randomIntoParty, openSheet } from './helpers/table.mjs';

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
  await openSheet(page, 'ask');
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

// PD-373: Hit Dice on a short rest. A fake sheet store and table stand in for the app: the die roll is fixed at 4 (heals 4 + Con 0).
function hdWorld(chars, tbl = table()) {
  const sheets = Object.fromEntries(chars.map(c => [c.cid, { name: c.name, die: c.die ?? 8, left: c.left, cur: c.cur, max: 9 }])), logged = [];
  const pd = { save() {}, charOps: {
    list: () => chars.map(c => ({ id: c.cid })), rest() {}, hitDice: id => sheets[id] ? { ...sheets[id] } : null,
    spendHitDie(id, roll) { const c = sheets[id]; if (c.left <= 0) return { ok: false }; const to = Math.min(c.max, c.cur + roll), healed = to - c.cur; c.left--; c.cur = to; return { ok: true, healed }; } } };
  const t = { g: red(tbl, op('g/rest', { kind: 'short' })), submit(k, d) { const before = this.g; this.g = red(this.g, op(k, d, this.me)); if (this.g === before) return false; logged.push(this.g.elog); return true; }, emit() {} };
  t.me = 'dm'; hd.clear(); hdRng.fn = () => 0.5;   // d8: 1 + floor(4) = 5
  return { pd, t, sheets, rid: () => t.g.rest.id };
}
const lastLog = t => (t.g.elog || []).at(-1);
const cardOf = (cid, name, extra = {}) => ({ card: { cid, name, hp: { cur: 3, max: 9 }, conds: [] }, ...extra });

test('@quick a hurt person with dice is offered them after a short rest; one tap spends exactly one and heals', () => {
  const w = hdWorld([{ cid: 'a', name: 'Rook', left: 2, cur: 3 }]);
  w.t.me = 'p1'; expect(takeRest(w.t, w.pd, w.rid(), 'a', 'short')).toBe(true);
  expect(hd.has('a')).toBe(true);
  const seen = []; const $ = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat() });
  const card = renderHitDice({ table: w.t, pd: w.pd, $ });
  const txt = n => JSON.stringify(n);
  expect(txt(card)).toContain('Spend a Hit Die (2 left)'); expect(txt(card)).toContain('Done'); expect(txt(card)).toContain('3/9 HP');
  const btn = card.kids[1].kids.find(k => k.tag === 'button' && /Spend/.test(txt(k)));
  btn.attrs.onclick();
  expect(w.sheets.a.left).toBe(1); expect(w.sheets.a.cur).toBe(8);   // exactly one die: 3 + 5
  expect(txt(renderHitDice({ table: w.t, pd: w.pd, $ }))).toContain('(1 left)');
  expect(w.t.g.elog).toEqual(['Rook takes a short rest.']);   // no Hit Dice line until Done
  const done = renderHitDice({ table: w.t, pd: w.pd, $ }).kids[1].kids.find(k => /Done/.test(txt(k)));
  done.attrs.onclick();
  expect(lastLog(w.t)).toBe('Rook spends 1 Hit Die and regains 5 HP.'); expect(hd.size).toBe(0);
  expect(takeRest(w.t, w.pd, w.rid(), 'a', 'short')).toBe(false);   // answered once: no second offer
});

test('@quick no offer at full HP, with no dice left, after a long rest, or when the system has no hit die', () => {
  for (const [c, kind] of [[{ left: 2, cur: 9 }, 'short'], [{ left: 0, cur: 3 }, 'short'], [{ left: 2, cur: 3 }, 'long'], [{ left: 0, cur: 3, die: 0 }, 'short']]) {
    const w = hdWorld([{ cid: 'a', name: 'Rook', ...c }]); w.t.g = red(table(), op('g/rest', { kind })); w.t.me = 'p1';
    takeRest(w.t, w.pd, w.rid(), 'a', kind); expect(hd.size).toBe(0);
    const $ = (tag, attrs, ...kids) => ({ tag, attrs, kids }); expect(renderHitDice({ table: w.t, pd: w.pd, $ })).toBeNull();
  }
});

test('@quick the offer ends by itself at full HP or with the last die, and says what was regained', () => {
  const w = hdWorld([{ cid: 'a', name: 'Rook', left: 1, cur: 3 }]); w.t.me = 'p1';
  takeRest(w.t, w.pd, w.rid(), 'a', 'short');
  const $ = (tag, attrs, ...kids) => ({ tag, attrs, kids: kids.flat() });
  renderHitDice({ table: w.t, pd: w.pd, $ }).kids[1].kids.find(k => k.tag === 'button' && /Spend/.test(JSON.stringify(k))).attrs.onclick();
  expect(renderHitDice({ table: w.t, pd: w.pd, $ })).toBeNull();   // no dice left
  tickRest(w.t, w.t.g, 'p1', false, w.pd);
  expect(lastLog(w.t)).toBe('Rook spends 1 Hit Die and regains 5 HP.'); expect(hd.size).toBe(0);
});

test('@quick a seat on the DM device is offered Hit Dice but nothing is spent for it', () => {
  const tbl = { ...table(), cards: { dm: cardOf('s', 'Seat', { seat: true }) } };
  const w = hdWorld([{ cid: 's', name: 'Seat', left: 3, cur: 2 }], tbl);
  tickRest(w.t, w.t.g, 'dm', true, w.pd);
  expect(w.t.g.rest.rows[0].st).toBe('taken');
  expect(hd.has('s')).toBe(true); expect(w.sheets.s.left).toBe(3); expect(w.sheets.s.cur).toBe(2);
  tickRest(w.t, w.t.g, 'dm', true, w.pd); expect(w.sheets.s.left).toBe(3);   // still waiting on a tap
});

test('@quick a bot spends one die at a time while below half HP, then stops, and tells the table once', () => {
  const tbl = { ...table(), cards: { dm: cardOf('b', 'Sera', { seat: true, bot: true }) } };
  const w = hdWorld([{ cid: 'b', name: 'Sera', left: 5, cur: 1 }], tbl);
  hdRng.fn = () => 0;   // each die rolls 1
  w.pd.charOps.spendHitDie = (id, roll) => { const c = w.sheets[id]; c.left--; c.cur += roll; return { ok: true, healed: roll }; };
  tickRest(w.t, w.t.g, 'dm', true, w.pd);
  expect(w.sheets.b.cur).toBe(5);   // 1 -> 5: stops once at half of 9 or more
  expect(w.sheets.b.left).toBe(1);
  expect(lastLog(w.t)).toBe('Sera spends 4 Hit Dice and regains 4 HP.');
  expect((w.t.g.elog || []).length).toBe(2);   // the rest line and one Hit Dice line
  expect(hd.size).toBe(0);
});

test('@quick a bot with dice that is not below half spends none; an odd Hit Dice line is refused', () => {
  const tbl = { ...table(), cards: { dm: cardOf('b', 'Sera', { seat: true, bot: true }) } };
  const w = hdWorld([{ cid: 'b', name: 'Sera', left: 3, cur: 5 }], tbl);
  tickRest(w.t, w.t.g, 'dm', true, w.pd); expect(w.sheets.b.left).toBe(3); expect(hd.size).toBe(0);
  const g = table();
  expect(red(g, op('g/resthd', { cid: 'a', n: 2, hp: 7 }, 'p2'))).toBe(g);   // not their character
  expect(red(g, op('g/resthd', { cid: 'a', n: 0, hp: 7 }, 'p1'))).toBe(g);
  expect(red(g, op('g/resthd', { cid: 'a', n: 2, hp: 7 }, 'p1')).elog.at(-1)).toBe('Rook spends 2 Hit Dice and regains 7 HP.');
});

test('PD-373 in the real page, phone width: a seat is offered its Hit Dice, a tap heals, Done tells the table', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible(); await until(page, () => window.__pdTable);
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready && window.__pdTable.view().game.dm);
  const cid = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Vex'); o.edit(id, { hp: { max: 30, cur: 3 }, hitDie: 8, level: 4, class: 'Rogue' }); window.__pdTable.submit('g/seat', { bot: false, card: { cid: id, name: 'Vex', hp: { cur: 3, max: 30 } } }); return id; });
  await until(page, c => Object.values(window.__pdTable.view().game.cards).some(x => x.card.cid === c), cid);
  await page.evaluate(() => window.__pdTable.submit('g/rest', { kind: 'short' }));
  const card = page.locator('#tabledrawer [data-key="hd"]'); await expect(card).toContainText('Vex: 3/30 HP'); await expect(card).toContainText('4 left');
  await shot(card, 'test-results/shots/pd373-hitdice.png');
  const box = await card.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(390);
  await card.getByRole('button', { name: /Spend a Hit Die/ }).click(); await expect(card).toContainText('3 left');
  expect(await page.evaluate(c => window.__pd.charOps.find(c).hp.cur, cid)).toBeGreaterThan(3);
  await card.getByRole('button', { name: 'Done' }).click(); await expect(card).toHaveCount(0);
  await until(page, () => (window.__pdTable.view().game.elog || []).some(x => /Vex spends 1 Hit Die and regains \d+ HP/.test(x)));
});
test('@quick PD-373: a fight closes an open Hit Dice offer', async () => {
  const { tickRest, hd } = await import('../src/table/restpane.js'), sent = []; hd.clear(); hd.set('a', { n: 1, hp: 5 });
  const pd = { charOps: { list: () => [], hitDice: () => ({ name: 'Vex', die: 8, left: 2, cur: 5, max: 20 }) } };
  tickRest({ submit: (k, d) => { sent.push([k, d]); return true; } }, { cards: {}, enc: { phase: 'combat' } }, 'dm', true, pd); expect(hd.size).toBe(0); expect(sent).toEqual([['g/resthd', { cid: 'a', n: 1, hp: 5 }]]);
});

// Run 11, friction 025: a long rest brought a dead character back to 9/9 and erased the death.
const withDying = st => ({ ...table(), dying: { 'c:a': { s: 0, f: st === 'dead' ? 3 : 1, st, due: false } } });
test('@quick the dead and the dying take no rest and are not asked; a stable character may', () => {
  for (const st of ['dead', 'dying']) { const g = red(withDying(st), op('g/rest', { kind: 'long' })); expect(g.rest.rows.map(r => r.st)).toEqual([st, 'ask', 'ask']); expect(g.fx.map(f => f.key)).toEqual(['c:b', 'c:c']); expect(red(g, op('g/restans', { id: g.rest.id, cid: 'a', ok: true }, 'p1'))).toBe(g); }
  expect(red(withDying('stable'), op('g/rest', { kind: 'long' })).rest.rows[0].st).toBe('ask');
  let g = red(table(), op('g/rest', { kind: 'long' })); g = { ...g, dying: withDying('dead').dying }; expect(red(g, op('g/restans', { id: g.rest.id, cid: 'a', ok: true }, 'p1'))).toBe(g);   // died after the offer
  const only = { ...withDying('dead'), cards: { p1: table().cards.p1 } }; expect(red(only, op('g/rest', { kind: 'long' }))).toBe(only);
});

test('@quick a rest everyone has answered goes when the next fight starts; an open one stays (run 16, 024)', () => {
  const at = st => { const g = { ...table(), rest: { id: 'r', kind: 'long', rows: [{ cid: 'a', name: 'Rook', st: 'taken' }, { cid: 'b', name: 'Vex', st }] }, map: { w: 2, h: 1, cells: ['o', 'o'] }, pos: { 'c:a': { x: 0, y: 0, sz: 1 }, 'm:Orc 1': { x: 1, y: 0, sz: 1 } }, enc: { phase: 'rolling', order: [], down: {}, queue: [] } }; return red(g, op('g/init', { rolls: [{ key: 'c:a', total: 9 }, { key: 'm:Orc 1', total: 5 }] })); };
  expect(at('taken').enc.phase).toBe('combat'); expect(at('taken').rest).toBeNull(); expect(at('ask').rest.id).toBe('r');
});
