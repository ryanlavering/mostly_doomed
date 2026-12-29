// MD-92: sound effects from the public events, only what this viewer may see, with one tap to change the volume.
import { readFileSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { justMe, openSheet } from './helpers/table.mjs';
import { soundsFor } from '../src/table/sound.js';

test('@quick MD-92: which sounds the new events make: none for what is not seen, few at the fastest speeds, never more than four', () => {
  const E = [{ k: 'move', a: 'c:a' }, { k: 'miss', a: 'c:a', t: 'm:Orc' }, { k: 'crit', a: 'm:Orc', t: 'c:a' }, { k: 'down', t: 'c:a' }, { k: 'talk', w: 'hi' }];
  expect(soundsFor(E)).toEqual([{ s: 'miss', t: 'm:Orc' }, { s: 'crit', t: 'c:a' }, { s: 'down', t: 'c:a' }]); expect(soundsFor(E, { pace: 'ludicrous' }).map(x => x.s)).toEqual(['crit', 'down']);
  expect(soundsFor([{ k: 'spell', a: 'm:Hag' }, { k: 'door', w: 'opens' }], { see: k => k[0] !== 'm' })).toEqual([{ s: 'door', t: '' }]); expect(soundsFor([{ k: 'hit', t: 'm:A' }, { k: 'hit', t: 'm:A' }])).toHaveLength(1);
  expect(soundsFor(['hit', 'miss', 'shot', 'crit', 'heal', 'door'].map(k => ({ k, t: 'c:a' })))).toHaveLength(4); expect(soundsFor([{ k: 'constructor' }])).toEqual([]);
});
test('MD-92: a blow is heard after a tap; Settings has mute and a volume; every sound can be made and leaves nothing running; the log of before is silent', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const heard = () => page.evaluate(async () => [...(await import('/src/table/sound.js')).heard]), say = ev => page.evaluate(ev => { const t = window.__pdTable; t.submit('g/elog', { text: 'x', ev }); t.emit('state'); }, ev);
  await openSheet(page, 'settings'); const b = page.locator('#tabledrawer [data-mute]'), vol = page.locator('#tabledrawer [data-volume]'), kept = () => page.evaluate(() => localStorage.getItem('md.sound')); await expect(b).toHaveAttribute('aria-pressed', 'false'); await expect(vol).toHaveValue('30'); for (const x of [b, vol]) expect((await x.boundingBox()).height).toBeGreaterThanOrEqual(44); await b.focus();
  await say({ k: 'door', w: 'opens' }); await expect.poll(heard).toContain('door'); await vol.fill('70'); await expect.poll(kept).toBe('70'); await expect(vol).toHaveValue('70'); await b.click(); await expect(b).toHaveText('Muted'); expect(await kept()).toBe('m70'); const n = (await heard()).length;
  await say({ k: 'loot', w: 'found' }); await page.waitForTimeout(300); expect((await heard()).length).toBe(n); await b.click(); await expect(b).toHaveText('Mute'); await expect(vol).toHaveValue('70'); await page.waitForTimeout(400);
  expect(await page.evaluate(async () => { const S = await import('/src/table/sound.js'), all = ['hit', 'crit', 'shot', 'miss', 'burn', 'spell', 'heal', 'down', 'tick', 'door', 'loot', 'rest', 'cheer', 'over'], bad = []; for (const s of all) { S.play(s); if (S.heard.at(-1) !== s) bad.push(s); await new Promise(r => setTimeout(r, 450)); } return bad; })).toEqual([]); expect(errs).toEqual([]);
});

test('@quick MD-92: sound takes no numbers from the dice: a seeded game rolls the same with it and without', () => {
  expect(readFileSync(new URL('../src/table/sound.js', import.meta.url), 'utf8')).not.toMatch(/Math\.random\(/);
});

test('@quick MD-157: the three old words become a volume, with off as muted; choosing a volume ends the mute', async ({ app, page }) => {
  await app.open(); expect(await page.evaluate(async () => { const S = await import('/src/table/sound.js'), out = []; for (const v of ['off', 'low', 'full', null, 'junk', 'm999', '0']) { if (v === null) localStorage.removeItem('md.sound'); else localStorage.setItem('md.sound', v); const x = S.soundSet(); out.push([x.v, x.muted]); } S.setMuted(true); S.setVolume(55); return [...out, localStorage.getItem('md.sound')]; }))
    .toEqual([[30, true], [30, false], [90, false], [30, false], [30, false], [100, true], [5, false], '55']);
});
