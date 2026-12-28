/* MD-109: emoji on the tokens, and the switch back to letters. */
import { test, expect } from './helpers/app.mjs';
import { foeEmoji, facesFor, partyFaces, numberOf } from '../src/map/emoji.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { justMe, openSheet, randomIntoParty, until } from './helpers/table.mjs';

test('@quick MD-109: every monster of the built-in pack has a picture, the odd names the right one, and an unknown one keeps its letters', () => {
  const all = (PACK_SRD51.content || PACK_SRD51).monsters.map(m => m.name); expect(all.length).toBeGreaterThan(300); expect(all.filter(n => !foeEmoji(n))).toEqual([]);
  expect(['Goblin 2', 'Hobgoblin', 'Bugbear', 'Bearded Devil', 'Death Dog', 'Giant Wolf Spider', 'Winter Wolf', 'Dragon Turtle', 'Minotaur Skeleton', 'Ogre Zombie', 'Spirit Naga', 'Black Dragon Wyrmling'].map(foeEmoji)).toEqual(['👺', '👹', '👹', '👿', '🐕', '🕷️', '🐺', '🐢', '💀', '🧟', '🐍', '🐲']);
  expect([foeEmoji('Street Bowler'), foeEmoji('Zzyx')]).toEqual(['', '']); expect([numberOf('Goblin 12'), numberOf('Goblin')]).toEqual(['12', '']);
});
test('@quick MD-109: a character gets the face closest to its species and class, and no two in a party the same while there is a choice', () => {
  const f = (species, cls) => facesFor({ species, cls })[0]; expect([f('High Elf', 'Wizard'), f('Mountain Dwarf', 'Fighter'), f('Hill Dwarf', 'Wizard'), f('Human', 'Wizard'), f('Halfling', 'Rogue'), f('Half-Elf', 'Ranger'), f('Half-Elf', 'Bard'), f('Tiefling', 'Warlock'), f('Half-Orc', 'Barbarian'), f('Human', 'Tinker'), f()]).toEqual(['🧝', '🧔', '🧙', '🧙', '🥷', '🧝', '🧑‍🎤', '😈', '👹', '🧑', '🧑']);
  const p = ['Wood Elf Ranger', 'High Elf Wizard', 'Human Wizard', 'Human Wizard'].map((s, i) => ({ cid: 'c' + i, species: s.replace(/ \w+$/, ''), cls: s.split(' ').at(-1) })), got = partyFaces(p); expect(Object.values(got)).toEqual(['🧝', '🧙', '🧑', '🧑‍🦱']); expect(partyFaces(p)).toEqual(got);
});

test('MD-109: the map shows the pictures, a number tells two alike apart, and Menu > Tokens brings the letters back and keeps it so', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await page.addInitScript(() => { if (!localStorage.getItem('md.table.tokens')) localStorage.setItem('md.table.tokens', 'emoji'); }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; loadMapRecord(t, { enc: encode({ w: 12, h: 9, cells: Array(108).fill('o') }), unrevealed: [], secret: [], name: 'Zoo' }); t.emit('state'); });
  await page.waitForFunction(() => window.__pdTable.view().game.map, null, { timeout: 8000 });
  await page.evaluate(() => { const t = window.__pdTable; window.__said = new Set(); const P = CanvasRenderingContext2D.prototype, was = P.fillText; P.fillText = function (s) { if (this.canvas.dataset.map !== undefined) window.__said.add(String(s)); return was.apply(this, arguments); }; const pic = P.drawImage; P.drawImage = function (c) { if (this.canvas.dataset.map !== undefined && c.dataset && c.dataset.glyph) window.__said.add(c.dataset.glyph); return pic.apply(this, arguments); };
    Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1 + i * 2, y: 7 }));
    ['Goblin 1', 'Goblin 2', 'Skeleton', 'Zombie', 'Giant Spider', 'Wolf', 'Bandit', 'Kobold', 'Gelatinous Cube', 'Ghost', 'Zzyx'].forEach((n, i) => t.submit('g/place', { key: 'm:' + n, x: 1 + i % 5 * 2, y: 1 + Math.floor(i / 5) }));
    t.submit('g/place', { key: 'm:Ogre', x: 1, y: 4, sz: 2 }); t.submit('g/place', { key: 'm:Young Red Dragon', x: 5, y: 4, sz: 2 }); t.submit('g/place', { key: 'm:Owlbear', x: 9, y: 4, sz: 2 }); t.emit('state'); });
  const cv = page.locator('#tabledrawer canvas[data-map]'), said = () => page.evaluate(() => [...window.__said]), fresh = () => page.evaluate(() => { window.__said.clear(); window.__pdTable.emit('state'); });
  await expect(cv).toHaveAttribute('data-faces', 'emoji'); await page.waitForTimeout(500); await fresh(); await page.waitForTimeout(300); const a = await said(); expect(a).toEqual(expect.arrayContaining(['👺', '1', '2', '💀', '🧌', '🐉'])); expect(a.some(x => /^Z/.test(x))).toBe(true);   // nobody knows a Zzyx: its letters
  await page.screenshot({ path: 'test-results/shots/emoji.png' }); const b = page.locator('#tabledrawer [data-tokens]'); await openSheet(page, 'menu'); await expect(b).toHaveText(/Tokens: emoji/); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await b.click(); await expect(b).toHaveText(/Tokens: letters/); await expect(cv).toHaveAttribute('data-faces', 'letters'); await fresh(); await page.waitForTimeout(300); expect((await said()).filter(x => /\p{Extended_Pictographic}/u.test(x) && ['👺', '💀', '🧌', '🐉'].includes(x))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('md.table.tokens'))).toBe('letters'); await b.click(); await expect(cv).toHaveAttribute('data-faces', 'tiny');
});
test('@quick MD-111: faces and class badges sit in the middle, also where the phone measures emoji of several codes wrongly', async ({ app, page }) => {
  await app.open();
  const off = await page.evaluate(async () => {
    /* what Safari on the iPhone does: such a text counts as next to nothing wide, so "centred" starts at the middle */
    const P = CanvasRenderingContext2D.prototype, was = P.fillText; P.fillText = function (s, x, y) { return was.call(this, s, this.textAlign === 'center' && /[\u{FE0F}\u{200D}]/u.test(s) ? x + this.measureText(s).width / 2 : x, y); };
    const E = await import('/src/map/emoji.js'), B = await import('/src/map/classbadge.js'), out = {}, R = 100;
    const mid = (draw, scale) => { const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); x.scale(scale, scale); draw(x, 200 / scale); const d = x.getImageData(0, 0, 400, 400).data; let l = 400, r = -1, t = 400, b = -1; for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) if (d[(j * 400 + i) * 4 + 3] > 24) { l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, j); b = j; } return r < 0 ? 99 : Math.max(Math.abs((l + r + 1) / 2 - 200), Math.abs((t + b + 1) / 2 - 200)); };
    for (const e of ['🧑‍🌾', '🕷️', '🥷', '💂']) for (const k of [1, 2]) out[e + k] = mid((x, m) => E.drawEmoji(x, e, m, m, R), k);
    for (const e of ['⚔️', '🗡️', '🌿']) { const rr = R * .18, plain = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }).getContext('2d'); let at = null; const draw = plain.drawImage; plain.drawImage = function (c, x, y, w, h) { at = [x + w / 2, y + h / 2]; return draw.call(this, c, x, y, w, h); }; B.drawBadge(plain, e, 200, 200, R); out[e] = at ? Math.max(Math.abs(at[0] - 200 - R * .34), Math.abs(at[1] - 200 + R * .34)) : 99; }
    P.fillText = was; return out; });
  for (const [e, n] of Object.entries(off)) expect(n, e).toBeLessThan(1.6);
});
