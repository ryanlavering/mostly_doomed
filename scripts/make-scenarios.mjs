#!/usr/bin/env node
// Builds the fixtures and records the scenarios in docs/scenarios/ (docs/design/replay-and-audit.md, step 5).
// Needs the app served: node scripts/serve.mjs 8160   Usage: node scripts/make-scenarios.mjs [--url http://127.0.0.1:8160] [--only id,id] [--fixtures]
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const URL_ = opt('url', 'http://127.0.0.1:8160'), only = opt('only', '') ? opt('only').split(',') : null, DIR = 'docs/scenarios';
const seedMath = seed => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const SEED = 7;
const settle = async page => { for (let i = 0; i < 8; i++) { const done = await page.evaluate(() => { const pd = window.__pd; if (!pd.rolling || pd.settled) return true; pd.step(1800); return !pd.rolling || pd.settled; }); if (done) return; } };

/** ---- fixtures: a bag built with the app's own character operations ---- */
const PARTY = [
  { name: 'Thorn', class: 'Fighter', species: 'Human', level: 3, hitDie: 10, ac: 16, hp: 34, stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, skills: ['athletics', 'perception'], saves: ['str', 'con'],
    items: [{ name: 'Longsword', type: 'melee', equipped: true }, { name: 'Shortbow', type: 'ranged', equipped: true }, { name: 'Potion of Healing', type: 'potion', uses: 1 }] },
  { name: 'Mira', class: 'Wizard', species: 'Elf', level: 3, hitDie: 6, ac: 12, hp: 18, stats: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 }, skills: ['arcana', 'investigation'], saves: ['int', 'wis'],
    items: [{ name: 'Quarterstaff', type: 'melee', equipped: true }, { name: 'Burning Hands', type: 'scroll', uses: 1 }] },
  { name: 'Pip', class: 'Rogue', species: 'Halfling', level: 3, hitDie: 8, ac: 14, hp: 21, stats: { str: 8, dex: 16, con: 12, int: 12, wis: 12, cha: 14 }, skills: ['perception', 'stealth', 'sleight of hand', 'acrobatics'], saves: ['dex', 'int'],
    items: [{ name: 'Shortsword', type: 'melee', equipped: true }, { name: 'Dagger', type: 'melee', equipped: true }, { name: "Thieves' Tools", type: 'tool', uses: null }] },
  { name: 'Brother Cael', class: 'Cleric', species: 'Dwarf', level: 3, hitDie: 8, ac: 18, hp: 28, stats: { str: 12, dex: 10, con: 14, int: 10, wis: 16, cha: 12 }, skills: ['medicine', 'insight'], saves: ['wis', 'cha'],
    items: [{ name: 'Mace', type: 'melee', equipped: true }, { name: 'Shield', type: 'shield', uses: null }] },
];
const MONSTERS = [['Goblin 1', 14, 7, 15, 'Goblin'], ['Goblin 2', 12, 7, 15, 'Goblin'], ['Goblin 3', 9, 7, 15, 'Goblin'], ['Goblin 4', 7, 7, 15, 'Goblin'], ['Hobgoblin', 6, 11, 18, 'Hobgoblin']];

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

async function makeFixture(browser, id, { level = 3, monsters = false } = {}) {
  const page = await freshPage(browser, [1280, 800]);
  await page.evaluate(({ party, mons, level }) => {
    const o = window.__pd.charOps;
    for (const c of party) { const id = o.create(c.name); const stats = Object.fromEntries(Object.entries(c.stats).map(([k, v]) => [k, { base: v }]));
      o.edit(id, { class: c.class, species: c.species, level, hitDie: c.hitDie, ac: c.ac, hp: { max: c.hp + (level - 3) * 6, cur: c.hp + (level - 3) * 6 }, stats, proficient: { skills: Object.fromEntries(c.skills.map(s => [s, 1])), saves: c.saves } });
      for (const it of c.items) o.addItem(id, { uses: null, ...it }); }
    if (mons) { const pcs = o.list(); window.__pd.bag.init = { round: 1, turn: 0, rows: [...mons.map(([name, total, hp, ac, pk]) => ({ name, total, kind: 'monster', hp: { max: hp, cur: hp }, ac, pk: { p: 'srd-5.1', n: pk } })), ...pcs.slice(0, 3).map((c, i) => ({ name: c.name, total: 18 - i * 4, kind: 'pc', cid: c.id }))].sort((a, b) => b.total - a.total) }; }
    window.__pd.applyUi({ room: 'play', pane: mons ? 'log' : 'table' });
  }, { party: PARTY, mons: monsters ? MONSTERS : null, level });
  await page.waitForTimeout(700);
  const blob = await snapBlob(page); blob.fixture = id; delete blob.steps; delete blob.checkpoints;
  fs.writeFileSync(`${DIR}/fixtures/${id}.json`, JSON.stringify(blob)); await page.close(); return blob;
}

/** ---- scenarios: scripted with real clicks on a ?rec page that starts from a fixture ---- */
const tap = async (page, loc) => { const e = loc.first(); await e.waitFor({ state: 'attached', timeout: 4000 }); await e.evaluate(x => x.click()); };   // a programmatic click: a result card can sit over a control (the runner reports that as an obscured event on replay)
const fillc = async (loc, v) => { await loc.fill(v); await loc.evaluate(e => e.dispatchEvent(new Event('change', { bubbles: true }))); };   // a real blur fires change; the programmatic taps below do not blur

const toChar = async (page, name) => { if (!(await page.locator('#sheettabs button[data-tab=characters]').first().isVisible().catch(() => false))) await tap(page, page.locator('#bagbtn')); await tap(page, page.locator('#sheettabs button[data-tab=characters]')); await tap(page, page.locator('#charlist .ch-card').filter({ hasText: name })); };
const row = (page, key, text) => page.locator(`#charlist [data-key^="${key}"]`).filter({ hasText: text });
const PSTART = { room: 'play', pane: 'table', sheet: { open: false } };
const P = (goal, watch, fixture = 'party-l3', vp = [390, 844], devices = ['390x844']) => ({ role: 'player', fixture, vp, devices, goal, watch, start: PSTART });
const SCEN = {
  'p-attack': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844', '1280x800'], goal: 'Fighter hits with a longsword and deals damage', watch: 'the sheet closes for the throw, then reopening it to find the damage row',
    start: { room: 'play', pane: 'table', sheet: { open: false } },
    async run(page) {
      await tap(page, page.locator('#bagbtn')); await tap(page, page.locator('#sheettabs button[data-tab=characters]'));
      await tap(page, page.locator('#charlist .ch-card').filter({ hasText: 'Thorn' }));
      await tap(page, page.locator('#charlist [data-key]').filter({ hasText: 'Longsword' }).filter({ hasText: /attack/i }));
      await tap(page, page.locator('#rollbtn')); await settle(page);
      await tap(page, page.locator('#backtosheet'));
      await tap(page, page.locator('#charlist [data-key]').filter({ hasText: 'Longsword' }).filter({ hasText: /damage/i }));
      await tap(page, page.locator('#rollbtn')); await settle(page);
    } },

  'p-skill': { role: 'player', fixture: 'party-l3', vp: [390, 844], devices: ['390x844', '1280x800'], goal: 'Rogue rolls Perception when the DM asks', watch: 'finding the Skills fold; scrolling on 390 px',
    start: { room: 'play', pane: 'table', sheet: { open: false } },
    async run(page) {
      await tap(page, page.locator('#bagbtn')); await tap(page, page.locator('#sheettabs button[data-tab=characters]'));
      await tap(page, page.locator('#charlist .ch-card').filter({ hasText: 'Pip' }));
      const row = page.locator('#charlist [data-key="skill:perception"]');
      if (!(await row.first().isVisible())) await tap(page, page.locator('#charlist .ch-fold').filter({ hasText: 'Skills' }));
      await tap(page, row); await tap(page, page.locator('#rollbtn')); await settle(page);
    } },
  'dm-setup': { role: 'dm', fixture: 'party-l3', vp: [1280, 800], devices: ['1280x800', '390x844'], goal: 'DM builds an encounter: four goblins and a hobgoblin from the SRD pack', watch: 'tracker form, monster search, group add',
    start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) {
      await tap(page, page.locator('#logpanel .liopen'));
      await tap(page, page.locator('#lipacks').or(page.locator('#lipacksearch')));
      const q = page.locator('#lipacksearch'); await fillc(q, 'Goblin'); await page.waitForTimeout(300);
      await tap(page, page.locator('#logpanel .lires button').filter({ hasText: /^Goblin/ }));
      await fillc(page.locator('input[aria-label="How many"]'), '4'); await tap(page, page.locator('#liaddgo'));
      await fillc(q, 'Hobgoblin'); await page.waitForTimeout(300); await tap(page, page.locator('#logpanel .lires button').filter({ hasText: /^Hobgoblin/ }));
      await tap(page, page.locator('#liaddgo')); await tap(page, page.locator('#logpanel button').filter({ hasText: /^Done$/ }));
    } },
  'dm-3rounds': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800', '390x844'], goal: 'DM runs three rounds: Next, a monster attack roll each turn', watch: 'the Log pane scroll as the log grows under the tracker',
    start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) {
      const rows = await page.evaluate(() => window.__pd.bag.init.rows.length);
      for (let r = 0; r < 3; r++) for (let i = 0; i < rows; i++) {
        const on = await page.evaluate(() => { const I = window.__pd.bag.init; return I.rows[I.turn] && I.rows[I.turn].kind === 'monster'; });
        if (on) { await page.locator('#rollbox').fill('d20+4'); await page.locator('#rollbox').press('Enter'); await page.waitForTimeout(150); await settle(page); }
        await tap(page, page.locator('#logpanel button').filter({ hasText: /^Next$/ }));
      }
    } },
  'dm-mattack': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800', '390x844'], goal: 'A goblin attacks Thorn: attack roll, Target for hit or miss, damage, Apply', watch: 'the Target menu, then the Apply menu: two pickers',
    start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) {
      await tap(page, page.locator('#logpanel [aria-label="Details for Goblin 1"]'));
      await tap(page, page.locator('#logpanel button').filter({ hasText: /Scimitar/ }).filter({ hasText: /\+\d/ })); await page.waitForTimeout(150); await settle(page);
      await tap(page, page.locator('#logpanel .le').first().locator('button[data-act="target"]'));
      await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ }));
      await tap(page, page.locator('#logpanel button').filter({ hasText: /slashing/ })); await page.waitForTimeout(150); await settle(page);
      await tap(page, page.locator('#logpanel .le').first().locator('button[data-act="apply"]'));
      await tap(page, page.locator('#cardmenu button').filter({ hasText: /Thorn/ }));
    } },
  'p-save-spell': { ...P('Wizard posts the Burning Hands save DC, then rolls its damage', 'DC card and damage row far apart'),
    async run(page) { await toChar(page, 'Mira'); await tap(page, row(page, 'sdc:', 'Burning Hands')); await tap(page, row(page, 'sdmg:', 'Burning Hands')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'p-adv': { ...P('Rogue attacks with advantage from the sheet toggle', 'Advantage control placement versus the attack row'),
    async run(page) { await toChar(page, 'Pip'); await tap(page, page.locator('#charlist button').filter({ hasText: /^Advantage$/ })); await tap(page, row(page, 'atk:', 'Shortsword')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'p-lightning': { ...P('Fighter attacks and damages using only the lightning quick-roll buttons', 'mat never used; mat share is a low bound'),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, page.locator('#charlist button[aria-label^="Quick roll Longsword attack"]')); await page.waitForTimeout(200); await tap(page, page.locator('#charlist button[aria-label^="Quick roll Longsword damage"]')); await page.waitForTimeout(200); } },
  'p-short': { ...P('Fighter takes a short rest and spends a hit die', 'rest panel scroll; hit die to the mat and back'),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, page.locator('#chshort')); await tap(page, page.locator('#charlist button').filter({ hasText: /Spend a hit die/ })); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'p-long': { ...P('Wizard takes a long rest, then checks slots', 'confirm step and slot check'),
    async run(page) { await toChar(page, 'Mira'); await tap(page, page.locator('#chlong')); await tap(page, page.locator('#charlist button').filter({ hasText: /Take a long rest/ })); await page.waitForTimeout(250); } },
  'p-potion': { ...P('Fighter drinks a Potion of Healing mid-fight', 'Items sub-tab to use, then HP to heal: two places'),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, page.locator('#charlist button').filter({ hasText: /^Items/ })); await tap(page, page.locator('#charlist [data-key], #charlist li, #charlist .ch-item').filter({ hasText: 'Potion of Healing' }).locator('button').filter({ hasText: /^Use$/ })); await page.waitForTimeout(250); } },
  'p-switch': { ...P('One device, two characters: Thorn attacks, then Mira casts', 'switching the active character; right name on the log', 'party-l3', [1280, 800], ['1280x800']),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, row(page, 'atk:', 'Longsword')); await tap(page, page.locator('#rollbtn')); await settle(page);
      await tap(page, page.locator('#charlist [aria-label="Back"]'));
      await toChar(page, 'Mira'); await tap(page, row(page, 'sdmg:', 'Burning Hands')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'dm-clear': { role: 'dm', fixture: 'dm-goblins', vp: [1280, 800], devices: ['1280x800'], goal: 'DM ends the encounter: clears the tracker, keeps the log', watch: 'Clear in the tracker versus Clear in the log (destructive mix-up)',
    start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { await tap(page, page.locator('#logpanel button').filter({ hasText: /^Next$/ }).locator('xpath=following-sibling::button[normalize-space()="Clear"]')); await page.waitForTimeout(250); } },
  'dm-secret': { role: 'dm', fixture: 'dm-goblins', vp: [390, 844], devices: ['390x844'], goal: 'DM rolls a secret Perception check for a player', watch: 'Secret switch resets itself; check it stayed hidden',
    start: { room: 'play', pane: 'log', sheet: { open: false } },
    async run(page) { await tap(page, page.locator('[data-secret]')); await page.locator('#rollbox').fill('d20+2'); await page.locator('#rollbox').press('Enter'); await page.waitForTimeout(150); await settle(page); } },
  'p-attack-offer': { ...P('Fighter hits with a longsword, then rolls damage from the Roll damage offer (after PD-287)', 'the offer replaces Back to sheet plus finding the damage row', 'party-l3', [390, 844], ['390x844', '1280x800']),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, row(page, 'atk:', 'Longsword')); await tap(page, page.locator('#rollbtn')); await settle(page);
      await tap(page, page.locator('#dmgnext')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'p-skill-jump': { ...P('Rogue rolls Perception using the Jump to Skills chip (after PD-285)', 'one tap to the Skills fold instead of a long scroll', 'party-l3', [390, 844], ['390x844', '1280x800']),
    async run(page) { await toChar(page, 'Pip'); await tap(page, page.locator('#chjump [data-jump="skill"]')); await tap(page, row(page, 'skill:', 'Perception')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
  'p-switch-title': { ...P('One device, two characters, switching from the sheet title (after PD-292)', 'the title switcher replaces Back, pick and re-scroll', 'party-l3', [1280, 800], ['1280x800', '390x844']),
    async run(page) { await toChar(page, 'Thorn'); await tap(page, row(page, 'atk:', 'Longsword')); await tap(page, page.locator('#rollbtn')); await settle(page);
      await tap(page, page.locator('#bagbtn')); await tap(page, page.locator('#charlist .ch-t')); await tap(page, page.locator('#chswitch [data-switch-to]').filter({ hasText: 'Mira' }));
      await tap(page, row(page, 'sdmg:', 'Burning Hands')); await tap(page, page.locator('#rollbtn')); await settle(page); } },
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const fx = {};
  for (const [id, o] of [['party-l3', {}], ['party-l5', { level: 5 }], ['dm-goblins', { monsters: true }]]) { if (args.includes('--reuse') && fs.existsSync(`${DIR}/fixtures/${id}.json`)) fx[id] = JSON.parse(fs.readFileSync(`${DIR}/fixtures/${id}.json`, 'utf8')); else { fx[id] = await makeFixture(browser, id, o); console.log('fixture', id, JSON.stringify(fx[id]).length, 'bytes'); } }
  for (const [id, sc] of Object.entries(SCEN)) {
    if (only && !only.includes(id)) continue;
    const base = { ...fx[sc.fixture], snapshot: { ...fx[sc.fixture].snapshot, ui: { ...fx[sc.fixture].snapshot.ui, ...sc.start } } };
    const page = await freshPage(browser, sc.vp, base); await page.evaluate(s => window.__pd.applyUi(s), sc.start); await page.waitForTimeout(400); await page.evaluate(() => window.__pd.rec.clear());
    try { await sc.run(page); } catch (e) { console.error('FAILED', id, String(e.message).split('\n').slice(0, 3).join(' | ')); console.error('  screen:', JSON.stringify(await page.evaluate(() => ({ ui: window.__pd.captureUi(), chars: (document.getElementById('charlist') || {}).innerText && document.getElementById('charlist').innerText.slice(0, 300), n: window.__pd.charOps.list().length, le: [...document.querySelectorAll('#logpanel .le')].slice(0, 3).map(e => e.innerText.replace(/\n/g, ' / ').slice(0, 160)), btns: [...document.querySelectorAll('#logpanel button, #charlist button, [role=menuitem]')].filter(e => e.offsetParent).map(e => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 24)).slice(0, 40) }))).slice(0, 1500)); await page.close(); continue; }
    const blob = await snapBlob(page); blob.id = id; blob.role = sc.role; blob.devices = sc.devices; blob.goal = sc.goal; blob.watch = sc.watch; blob.fixture = sc.fixture;
    fs.writeFileSync(`${DIR}/${id}.json`, JSON.stringify(blob)); console.log('scenario', id, blob.steps.length, 'steps', blob.steps.filter(s => s.k === 'roll').length, 'rolls'); await page.close();
  }
} finally { await browser.close(); }
