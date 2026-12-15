#!/usr/bin/env node
// Records the sheet-pane scenarios (stage 3-5 audit, 2026-12-14) in docs/scenarios-pane/, starting from the fixtures in docs/scenarios/fixtures.
// Needs the app served: node scripts/serve.mjs 8160   Usage: node scripts/make-scenarios-pane.mjs [--url http://127.0.0.1:8160] [--only id,id] [--fixtures]
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const URL_ = opt('url', 'http://127.0.0.1:8160'), only = opt('only', '') ? opt('only').split(',') : null, DIR = 'docs/scenarios-pane';
const seedMath = seed => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const SEED = 7;
const settle = async page => { for (let i = 0; i < 8; i++) { const done = await page.evaluate(() => { const pd = window.__pd; if (!pd.rolling || pd.settled) return true; pd.step(1800); return !pd.rolling || pd.settled; }); if (done) return; } };

async function freshPage(browser, vp, blob) {
  const page = await browser.newPage({ viewport: { width: vp[0], height: vp[1] } });
  await page.addInitScript(seedMath, SEED);
  if (blob) await page.addInitScript(t => { if (!sessionStorage.getItem('pd-mk-seeded')) { localStorage.setItem('prettydice.replayin', t); sessionStorage.setItem('pd-mk-seeded', '1'); } }, JSON.stringify(blob));
  await page.goto(`${URL_}/index.html?libs=local&seed=${SEED}&lite&fair=0&multipoop${blob ? '&replay=1&rec' : ''}`);
  await page.waitForFunction(() => window.__ready === true && window.__pd, null, { timeout: 60000 });
  if (blob) await page.waitForFunction(() => window.__replayDone === true, null, { timeout: 30000 });
  return page;
}
const snapBlob = (page, anon = false) => page.evaluate(async anon => { const r = await window.__pd.debugInfo({ anon }); return r.blob; }, anon);

const tap = async (page, loc) => { const e = loc.first(); await e.waitFor({ state: 'attached', timeout: 4000 }); await e.evaluate(x => x.click()); };   // a programmatic click: a result card can sit over a control (the runner reports that as an obscured event on replay)
const fillc = async (loc, v) => { await loc.fill(v); await loc.evaluate(e => e.dispatchEvent(new Event('change', { bubbles: true }))); };   // a real blur fires change; the programmatic taps below do not blur


fs.mkdirSync(DIR, { recursive: true });
const FIX = n => JSON.parse(fs.readFileSync(`docs/scenarios/fixtures/${n}.json`, 'utf8'));
const row = (page, key, text) => page.locator(`#charlist [data-key^="${key}"]`).filter({ hasText: text });
const chipKey = async (page, list, rowText) => { const c = page.locator(`#sheetstrip .ss-chip[data-list=${list}]`); await c.focus(); await page.keyboard.press('Enter'); await tap(page, page.locator('#ssmenu .ssm-item').filter({ hasText: rowText })); };   // a press-and-drag cannot be replayed: Enter on the chip opens the same list
const chipTap = (page, list) => page.locator(`#sheetstrip .ss-chip[data-list=${list}]`).first().click();
const roll = async page => { await tap(page, page.locator('#rollbtn')); await settle(page); };
const start = (char, height = 'panel') => ({ room: 'play', pane: 'sheet', sheet: { open: false, char, height } });
const HP0 = (name) => page => page.evaluate(n => { const o = window.__pd.charOps, c = o.list().find(x => x.name === n); o.hp(c.id, 'set', 0); }, name);
const SCEN = {
  'pp-attack-strip': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn attacks with the Strip: Attacks chip, Roll, Roll damage', watch: 'is the Strip enough for a whole attack', start: start('Thorn', 'strip'),
    async run(page) { await chipTap(page, 'attacks'); await roll(page); await tap(page, page.locator('#dmgnext')); await roll(page); } },
  'pp-attack-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn attacks from the Panel rows', watch: 'drop to the Strip on place; the Panel scroll position', start: start('Thorn', 'panel'),
    async run(page) { await tap(page, row(page, 'atk:', 'Longsword')); await roll(page); await tap(page, page.locator('#dmgnext')); await roll(page); } },
  'pp-attack-desk': { role: 'player', fixture: 'party-l3', vp: [1280, 800], devices: ['1280x800'], goal: 'Thorn attacks on desktop with the sheet in the side pane', watch: 'row, Roll, Roll damage, Roll: nothing else', start: start('Thorn'),
    async run(page) { await tap(page, row(page, 'atk:', 'Longsword')); await roll(page); await tap(page, page.locator('#dmgnext')); await roll(page); } },
  'pp-skill-strip': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Pip rolls Perception from the Strip Checks list', watch: 'finding Perception in the Checks and Skills columns', start: start('Pip', 'strip'),
    async run(page) { await chipKey(page, 'checks', /Perception/); await roll(page); } },
  'pp-skill-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Pip rolls Perception from the Panel with the Jump chip', watch: 'scrolling in the 46% panel', start: start('Pip', 'panel'),
    async run(page) { await tap(page, page.locator('#chjump [data-jump="skill"]')); await tap(page, row(page, 'skill:', 'Perception')); await roll(page); } },
  'pp-potion-strip': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn drinks the Potion of Healing from the Strip Items list', watch: 'one tap to use; is the HP change visible', start: start('Thorn', 'strip'), setup: HP0('Thorn') && (page => page.evaluate(() => { const o = window.__pd.charOps, c = o.list().find(x => x.name === 'Thorn'); o.hp(c.id, 'set', 12); })),
    async run(page) { await chipTap(page, 'items'); await page.waitForTimeout(200); } },
  'pp-potion-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn drinks the Potion of Healing from the Panel Items tab', watch: 'Items tab, Use', start: start('Thorn', 'panel'), setup: page => page.evaluate(() => { const o = window.__pd.charOps, c = o.list().find(x => x.name === 'Thorn'); o.hp(c.id, 'set', 12); }),
    async run(page) { await tap(page, page.locator('#charlist button').filter({ hasText: /^Items/ })); await tap(page, page.locator('#charlist [data-key], #charlist li, #charlist .ch-item').filter({ hasText: 'Potion of Healing' }).locator('button').filter({ hasText: /^Use$/ })); await page.waitForTimeout(200); } },
  'pp-cast-strip': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Mira casts Burning Hands (save spell) and rolls its damage from the Strip', watch: 'cast bar, Failed/Undo, damage row via the list', start: start('Mira', 'strip'),
    async run(page) { await chipKey(page, 'spells', /Burning Hands/); await page.waitForTimeout(200); await chipKey(page, 'spells', /Burning Hands.*damage|damage/i); await roll(page); } },
  'pp-cast-desk': { role: 'player', fixture: 'party-l3', vp: [1280, 800], devices: ['1280x800'], goal: 'Mira casts Burning Hands and rolls damage on desktop', watch: 'cast bar over the mat', start: start('Mira'),
    async run(page) { await tap(page, row(page, 'sdc:', 'Burning Hands')); await page.waitForTimeout(200); await tap(page, row(page, 'sdmg:', 'Burning Hands')); await roll(page); } },
  'pp-switch-strip': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn attacks, then Mira takes over from the Strip chooser and casts', watch: 'chooser tap count; do the chips follow', start: start('Thorn', 'strip'),
    async run(page) { await chipTap(page, 'attacks'); await roll(page); await page.locator('#sheetstrip select').selectOption({ label: 'Mira' }); await page.waitForTimeout(250); await chipKey(page, 'spells', /Burning Hands/); await page.waitForTimeout(200); } },
  'pp-switch-desk': { role: 'player', fixture: 'party-l3', vp: [1280, 800], devices: ['1280x800'], goal: 'Thorn attacks, then Mira takes over from the name chooser and casts', watch: 'compare with p-switch-title', start: start('Thorn'),
    async run(page) { await tap(page, row(page, 'atk:', 'Longsword')); await roll(page); await page.locator('#chchooser').selectOption({ label: 'Mira' }); await page.waitForTimeout(250); await tap(page, row(page, 'sdc:', 'Burning Hands')); await page.waitForTimeout(200); } },
  'pp-death-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn is at 0 HP: death save, then Mira-style heal from the HP panel', watch: 'where the death block sits in the Panel; heal path', start: start('Thorn', 'panel'), setup: HP0('Thorn'),
    async run(page) { await tap(page, page.locator('#chdeath [data-key="death"]')); await roll(page); await tap(page, page.locator('#sshp')); await page.locator('#chamt').fill('7'); await tap(page, page.locator('#charlist .ch-panel button').filter({ hasText: /^Heal$/ })); await page.waitForTimeout(200); } },
  'pp-pickup-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Wrong row tapped: pick up the dice, tap the right row, roll', watch: 'cost of a mistake', start: start('Thorn', 'panel'),
    async run(page) { await tap(page, row(page, 'ability:', 'Strength')); await tap(page, page.locator('#pickup')); await tap(page, row(page, 'atk:', 'Longsword')); await roll(page); } },
  'pp-rest-panel': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844'], goal: 'Thorn takes a short rest and spends a hit die', watch: 'rest panel in the pane; hit die roll', start: start('Thorn', 'panel'), setup: page => page.evaluate(() => { const o = window.__pd.charOps, c = o.list().find(x => x.name === 'Thorn'); o.hp(c.id, 'set', 12); }),
    async run(page) { await tap(page, page.locator('#chshort')); await tap(page, page.locator('#charlist button').filter({ hasText: /Spend a hit die/ })); await roll(page); } },
  'dmp-lookup-desk': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800'], goal: 'A goblin attacks Thorn from the look-up: g, hit, damage, back to the tracker, Target, Apply', watch: 'compare with dm-mattack (two pickers, Details open)', start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { await page.keyboard.press('g'); await page.keyboard.press(']'); await page.waitForTimeout(250); await tap(page, page.locator('#lookup [aria-label^="Roll Scimitar to hit"]')); await page.waitForTimeout(150); await settle(page); await tap(page, page.locator('#lookup [aria-label^="Roll Scimitar damage"]')); await page.waitForTimeout(150); await settle(page);
      await tap(page, page.locator('#lktracker')); await tap(page, page.locator('#logpanel .le').nth(1).locator('button[data-act="target"]')); await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ })); await tap(page, page.locator('#logpanel .le').first().locator('button[data-act="apply"]')); await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ })); } },
  'dmp-lookup-phone': { role: 'dm', fixture: 'dm-goblins', vp: [390, 844], devices: ['390x844'], goal: 'Same attack on a phone: Current, hit, damage, Tracker, Target, Apply', watch: 'the Panel height and the tab round trip', start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { await tap(page, page.locator('#logpanel [data-act="current"]')); await page.waitForTimeout(250); await page.locator('#lkchooser').selectOption({ label: 'Goblin 1' }); await page.waitForTimeout(250); await tap(page, page.locator('#lookup [aria-label^="Roll Scimitar to hit"]')); await page.waitForTimeout(150); await settle(page); await tap(page, page.locator('#lookup [aria-label^="Roll Scimitar damage"]')); await page.waitForTimeout(150); await settle(page);
      await tap(page, page.locator('#lktracker')); await tap(page, page.locator('#logpanel .le').nth(1).locator('button[data-act="target"]')); await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ })); await tap(page, page.locator('#logpanel .le').first().locator('button[data-act="apply"]')); await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ })); } },
  'dmp-3rounds-desk': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800'], goal: 'Three rounds from the look-up: g once, then for each monster turn the hit button, and Next turn in the look-up', watch: 'no tab round trip; compare dm-3rounds (39 taps) and the first version of this scenario (54 taps, 30 panel switches)', start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { const rows = await page.evaluate(() => window.__pd.bag.init.rows.length); await page.keyboard.press('g'); await page.waitForTimeout(250);
      for (let r = 0; r < 3; r++) for (let i = 0; i < rows; i++) {
        const on = await page.evaluate(() => { const I = window.__pd.bag.init; return I.rows[I.turn] && I.rows[I.turn].kind === 'monster'; });
        if (on) { await tap(page, page.locator('#lookup .lk-hit').first()); await page.waitForTimeout(150); await settle(page); }
        await tap(page, page.locator('#lknextturn')); await page.waitForTimeout(150); } } },
  'dmp-find-desk': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800'], goal: 'DM looks up the Hobgoblin by name with / and rolls its attack', watch: 'find box, Enter, hit', start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { await page.keyboard.press('/'); await page.waitForTimeout(200); await page.locator('#lkfind').fill('hob'); await page.locator('#lkfind').press('Enter'); await page.waitForTimeout(250); await tap(page, page.locator('#lookup .lk-hit').first()); await page.waitForTimeout(150); await settle(page); } },
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const [id, sc] of Object.entries(SCEN)) {
    if (only && !only.includes(id)) continue;
    const fx = FIX(sc.fixture), base = { ...fx, snapshot: { ...fx.snapshot, ui: { ...fx.snapshot.ui, room: 'play', pane: 'table', sheet: { open: false } } } };
    const page = await freshPage(browser, sc.vp, base);
    if (sc.setup) await sc.setup(page);
    await page.evaluate(s => window.__pd.applyUi(s), sc.start); await page.waitForTimeout(900); await page.evaluate(() => window.__pd.rec.clear());
    try { await sc.run(page); } catch (e) { console.error('FAILED', id, String(e.message).split('\n').slice(0, 3).join(' | ')); console.error('  screen:', JSON.stringify(await page.evaluate(() => ({ ui: window.__pd.captureUi(), active: window.__pd.bag.active, chars: window.__pd.charOps.list().map(c => c.name), pane: (document.getElementById('sheetpane') || {}).hidden, txt: ((document.getElementById('charlist') || {}).innerText || '').slice(0, 200) }))).slice(0, 700)); }
    const blob = await snapBlob(page); blob.id = id; blob.role = sc.role; blob.devices = sc.devices; blob.goal = sc.goal; blob.watch = sc.watch; blob.fixture = sc.fixture;
    fs.writeFileSync(`${DIR}/${id}.json`, JSON.stringify(blob)); console.log('scenario', id, (blob.steps || []).length, 'steps', (blob.steps || []).filter(s => s.k === 'roll').length, 'rolls'); await page.close();
  }
} finally { await browser.close(); }
