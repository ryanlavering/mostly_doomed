// PD-357: HP from the table in three taps or fewer, through the sheet's own rules.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet } from './helpers/table.mjs';
import { changeHp, hpOf, hpBar } from '../src/table/hppane.js';
import { orphans } from '../src/table/encpane.js';

const setup = (cards, extra = {}) => { const sent = [], row = { name: 'Orc 1', hp: { cur: 10, max: 15 } }, ch = { id: 'a', name: 'Vex', hp: { cur: 5, max: 9 } };
  const g = { dm: 'dm', cards, pos: { 'c:a': {}, 'c:b': {}, 'm:Orc 1': {} }, npcs: { 'n:Bram': { hp: { cur: 0, max: 9 } } }, enc: { phase: 'combat', order: ['c:a', 'c:b', 'm:Orc 1'], down: {} }, ...extra };
  const pd = { bag: { characters: [ch], init: { rows: [row] } }, save() {}, charOps: { hp: (id, kind, n) => { ch.hp.cur = kind === 'heal' ? Math.min(ch.hp.max, ch.hp.cur + n) : Math.max(0, ch.hp.cur - n); return { ok: true }; } } };
  return { g, pd, sent, row, ch, t: me => ({ view: () => ({ me, host: 'dm', game: g }), submit: (k, d) => { sent.push([k, d]); return true; } }) }; };
const cards = { s: { seat: true, card: { cid: 'a', name: 'Vex', hp: { cur: 5, max: 9 } } }, p2: { card: { cid: 'b', name: 'Rook', hp: { cur: 8, max: 8 } } } };

test('@quick the DM changes anyone: sheet here, sheet elsewhere, monster, ally; a player only their own', () => {
  let s = setup(cards), dm = s.t('dm');
  expect(changeHp(dm, s.g, 'c:a', 'heal', 3, s.pd, true)).toBe('Vex regains 3 HP.'); expect(s.ch.hp.cur).toBe(8);
  expect(changeHp(dm, s.g, 'c:a', 'damage', 8, s.pd, true)).toBe('Vex takes 8 damage.'); expect(s.sent).toEqual([['g/down', { key: 'c:a' }]]);
  s = setup(cards); expect(changeHp(s.t('dm'), s.g, 'c:a', 'damage', 30, s.pd, true)).toBe('Vex takes 30 damage.'); expect(s.sent[0]).toEqual(['g/down', { key: 'c:a', dead: true }]);
  s = setup(cards); { const told = []; expect(changeHp(s.t('dm'), s.g, 'c:a', 'damage', 30, s.pd, true, x => told.push([x, s.sent.length]))).toBe(''); expect(told).toEqual([['Vex takes 30 damage.', 0]]); expect(s.sent).toHaveLength(1); }   // the damage first, then the fall, each once (run 14, 023)
  s = setup(cards); expect(changeHp(s.t('dm'), s.g, 'c:b', 'damage', 4, s.pd, true)).toContain('their player taps'); expect(s.sent[0]).toEqual(['g/fx', { key: 'c:b', dmg: 4, label: 'Rook takes 4 damage' }]);
  s = setup(cards); changeHp(s.t('dm'), s.g, 'm:Orc 1', 'heal', 50, s.pd, true); expect(s.row.hp.cur).toBe(15); changeHp(s.t('dm'), s.g, 'm:Orc 1', 'damage', 15, s.pd, true); expect(s.row.dead).toBe(true); expect(s.sent).toEqual([['g/down', { key: 'm:Orc 1' }]]);
  changeHp(s.t('dm'), s.g, 'n:Bram', 'heal', 4, s.pd, true); expect(s.sent.at(-1)).toEqual(['g/npc', { key: 'n:Bram', heal: 4 }]);
  s = setup(cards); expect(changeHp(s.t('p2'), s.g, 'm:Orc 1', 'damage', 4, s.pd, false)).toBe(''); expect(changeHp(s.t('p2'), s.g, 'c:a', 'heal', 4, s.pd, false)).toBe(''); expect(s.sent).toEqual([]);
  expect(hpOf(s.g, 'm:Orc 1', s.pd, 'p2', false)).toBeNull(); for (const n of [0, -3, 1.5, 5000, NaN]) expect(changeHp(s.t('dm'), s.g, 'c:a', 'damage', n, s.pd, true)).toBe('');
});
test('@quick the row bar is green above half, amber at half or less, red at a quarter or less, and absent without numbers', () => {
  expect(hpBar({ cur: 20, max: 20 })).toEqual({ pct: 100, tone: 'ok' }); expect(hpBar({ cur: 11, max: 20 }).tone).toBe('ok'); expect(hpBar({ cur: 10, max: 20 }).tone).toBe('half'); expect(hpBar({ cur: 5, max: 20 }).tone).toBe('low'); expect(hpBar({ cur: -3, max: 20 })).toEqual({ pct: 0, tone: 'low' }); expect(hpBar(null)).toBeNull();
});
test('@quick a monster taken out of the tracker is offered for removal from the map; one that never had a row is not (run 15, 004)', () => {
  const g = { pos: { 'm:Wolf': {}, 'm:Loose': {}, 'm:Orc': {}, 'c:a': {} }, enc: { down: {} } }, rows = [{ name: 'Wolf' }, { name: 'Orc' }];
  expect(orphans(g, rows, 'r')).toEqual([]); expect(orphans(g, [rows[1]], 'r')).toEqual(['m:Wolf']); expect(orphans({ ...g, enc: { down: { 'm:Wolf': true } } }, [rows[1]], 'r')).toEqual([]); expect(orphans(g, rows, 'r')).toEqual([]); expect(orphans(g, [], 'other')).toEqual([]);
});
test('on a phone: tap the HP, type, tap Heal; a half-typed number survives a redraw; the player does it for their own character', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); });
  await openSheet(b, 'turns'); const own = b.locator('#tabledrawer [data-hp="c:thorn"]'); await expect(own).toHaveText('14/20 HP'); await own.click();
  await b.locator('#tabledrawer [data-hpedit] input').fill('4'); await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'something else' })); await until(b, () => window.__pdTable.view().game.elog.length > 0);
  await expect(b.locator('#tabledrawer [data-hpedit] input')).toHaveValue('4'); await b.locator('#tabledrawer [data-hpedit]').getByRole('button', { name: 'Heal' }).click();
  await until(b, () => window.__pd.bag.characters.find(c => c.id === 'thorn').hp.cur === 18); await expect(own).toHaveText('18/20 HP'); await expect(b.locator('#tabledrawer [data-hpedit]')).toHaveCount(0);
  // a potion between fights (run 11): offered on the owner's device while hurt, gone at full HP or with none left
  const sip = b.locator('#tabledrawer [data-sip="c:thorn"]'); await expect(sip).toHaveCount(0);
  await b.evaluate(() => { const c = window.__pd.bag.characters.find(c => c.id === 'thorn'); c.items = [...(c.items || []), { id: 'pot1', name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' }]; window.__pd.save(); window.__pdTable.emit('state'); });
  await sip.click(); await until(page, () => window.__pdTable.view().game.elog.some(x => /drinks a healing potion and regains 2 HP/.test(x))); await until(b, () => window.__pd.bag.characters.find(c => c.id === 'thorn').hp.cur === 20); await expect(sip).toHaveCount(0);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc 1', x: 6, y: 3 })); await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  await expect(b.locator('#tabledrawer [data-hp="m:Orc 1"]')).toHaveCount(0);   // a monster's HP is the DM's
  await openSheet(page, 'turns'); await openSheet(b, 'turns'); await page.locator('#tabledrawer [data-hp="m:Orc 1"]').click(); await page.locator('#tabledrawer [data-hpedit] input').fill('6');
  await expect(async () => { await page.locator('#tabledrawer [data-hpedit]').scrollIntoViewIfNeeded({ timeout: 1000 }); await page.screenshot({ path: 'test-results/shots/hp-edit-390.png' }); }).toPass();
  await page.locator('#tabledrawer [data-hpedit]').getByRole('button', { name: 'Damage' }).click(); await expect(page.locator('#tabledrawer [data-hp="m:Orc 1"]')).toHaveText('9/15 HP');
  await until(page, () => window.__pdTable.view().game.elog.includes('Orc 1 takes 6 damage.')); 
  const orc = p => p.locator('#tabledrawer .prow.fight', { hasText: 'Orc 1' }).first();
  await expect(orc(page)).toHaveAttribute('data-bar', 'ok'); await expect(orc(page)).toHaveAttribute('style', /--hpf:60%/); await expect(orc(b)).not.toHaveAttribute('data-bar', /./);   // players see no bar on a monster
  await expect(orc(page)).toHaveCSS('background-image', /linear-gradient/);
  await expect(async () => { await orc(page).scrollIntoViewIfNeeded({ timeout: 1000 }); await page.screenshot({ path: 'test-results/shots/pd429-bars-390.png' }); }).toPass();
  await page.setViewportSize({ width: 1280, height: 800 }); await expect(async () => { await orc(page).scrollIntoViewIfNeeded({ timeout: 1000 }); await page.screenshot({ path: 'test-results/shots/pd429-bars-desktop.png' }); }).toPass();
  expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth <= d.clientWidth; })).toBe(true);
});
