// PD-347 R0: the pure helpers behind the Now strip, the stage card and the More sections.
import { test, expect } from '@playwright/test';
import { plays, tokenMeant, turnsUntil, waitingFor, nowState, homeless, STEP_UI, moreSections, moreOpen, sceneChecklist } from '../src/table/now.js';
import { STEPS } from '../src/table/flow.js';
import { entrySpots } from '../src/map/scene.js';
import { makeMap } from '../src/map/grid.js';
import { fits } from '../src/map/path.js';

const card = (cid, name, extra = {}) => ({ card: { cid, name, speed: 30, ...extra } });
const base = () => ({
  dm: 'D', map: makeMap(10, 8), mode: { move: 'turn' }, proj: null, oa: [], fx: [], tpl: [], reqs: [], claims: [], dreq: [], use: {}, loot: [], found: [],
  cards: { P: card('vex', 'Vex'), D: card('dmc', 'Gus'), B: { ...card('ott', 'Ottoline'), bot: true }, S: { ...card('sea', 'Seat'), seat: true } },
  pos: { 'c:vex': { x: 1, y: 1, sz: 1 }, 'c:ott': { x: 1, y: 2, sz: 1 }, 'c:sea': { x: 1, y: 3, sz: 1 }, 'm:Goblin 1': { x: 5, y: 5, sz: 1 }, 'm:Goblin 2': { x: 6, y: 5, sz: 1 } },
  enc: null,
});
const combat = (turn, extra = {}) => ({ ...base(), enc: { phase: 'combat', queue: [], order: ['c:vex', 'm:Goblin 1', 'c:ott', 'm:Goblin 2'], init: {}, turn, round: 2, acts: {}, down: {}, report: null, ...extra } });

test('@quick plays: own card, DM-held seat, bot seat, someone else, monsters with autopilot on or off', () => {
  const g = base();
  expect(plays(g, 'c:vex', 'P')).toBe('me');
  expect(plays(g, 'c:vex', 'D', { isDM: true })).toBe('other');
  expect(plays(g, 'c:sea', 'D', { isDM: true })).toBe('me');
  expect(plays(g, 'c:ott', 'D', { isDM: true })).toBe('bot');
  expect(plays(g, 'c:dmc', 'D', { isDM: true })).toBe('me');
  expect(plays(g, 'm:Goblin 1', 'D', { isDM: true, autoMon: true })).toBe('bot');
  expect(plays(g, 'm:Goblin 1', 'D', { isDM: true, autoMon: false })).toBe('me');
  expect(plays(g, 'm:Goblin 1', 'P')).toBe('other');
  expect(plays(g, 'c:nobody', 'P')).toBe('other');
});

test('@quick turnsUntil counts live tokens only, and is null outside combat', () => {
  expect(turnsUntil(base(), 'c:vex')).toBe(null);
  const g = combat(0);
  expect(turnsUntil(g, 'c:vex')).toBe(0);
  expect(turnsUntil(g, 'c:ott')).toBe(2);
  expect(turnsUntil(g, 'm:Goblin 2')).toBe(3);
  g.enc.down['m:Goblin 1'] = true;
  expect(turnsUntil(g, 'c:ott')).toBe(1);
  const h = combat(2); delete h.pos['m:Goblin 2'];
  expect(turnsUntil(h, 'c:vex')).toBe(1);   // the removed goblin is skipped
  expect(turnsUntil(h, 'c:nope')).toBe(null);
});

test('@quick waitingFor: reactions at the current turn, saves, damage, requests and what the table waits on', () => {
  const g = combat(1);
  g.oa = [{ id: 'a', tid: 201, reactor: 'c:vex', mover: 'm:Goblin 1' }, { id: 'b', tid: 100, reactor: 'c:vex', mover: 'm:Goblin 1' }, { id: 'c', tid: 201, reactor: 'c:ott', mover: 'm:Goblin 1' }];
  g.fx = [{ id: 'f', key: 'c:vex', kind: 'damage', n: 4 }, { id: 'g', key: 'c:ott', kind: 'damage', n: 1 }];
  g.tpl = [{ id: 't', save: 'dex', hits: ['c:vex', 'm:Goblin 1'], saves: {} }];
  const mine = waitingFor(g, 'P').you;
  expect(mine.find(x => x.kind === 'react').n, 'only this turn, only mine').toBe(1);
  expect(mine.find(x => x.kind === 'fx').n).toBe(1);
  expect(mine.find(x => x.kind === 'save').n).toBe(1);
  g.reqs = [{ id: 'r' }]; g.claims = [{ id: 'k', a: 'P' }];
  g.oa.push({ id: 'd', tid: 201, reactor: 'm:Goblin 1', mover: 'c:vex' }); const all = waitingFor(g, 'D', { isDM: true, offer: true }), dm = all.you;
  expect(dm.find(x => x.kind === 'react').n, 'the monster\'s; the players choose for their own (P34-3)').toBe(1); expect(all.table.filter(x => /to use or pass a reaction/.test(x))).toHaveLength(1);
  expect(dm.find(x => x.kind === 'save').n).toBe(2);
  expect(dm.map(x => x.kind)).toEqual(expect.arrayContaining(['offer', 'request']));
  expect(dm.find(x => x.kind === 'request').n, 'a claim counts as a request').toBe(2);
  expect(dm.find(x => x.kind === 'offer').text).toBe('a DM hand-over');
  const f = { ...base(), enc: { phase: 'free', queue: [{ id: 'q1', a: 'B', key: 'c:ott', path: [{ x: 2, y: 2 }] }, { id: 'q2', a: 'P', key: 'c:vex', path: [{ x: 2, y: 1 }] }], report: null }, dreq: [{ id: 'P:1', key: 'c:vex', act: 'open', x: 2, y: 1 }] };
  expect(waitingFor(f, 'P').table).toEqual(['the DM to release your move (2nd in line)', 'the DM device: 1 door request']);
});

test('@quick nowState: stage, text and buttons for each stage and role', () => {
  const g = base();
  g.map = null; g.pos = {};
  expect(nowState(g, 'D', { isDM: true }).text).toMatch(/4 characters \(1 bot\)\. Then choose a map/);
  expect(nowState(g, 'P').text).toBe('You play Vex');
  expect(nowState({ ...g, cards: {} }, 'P').text).toBe('Pick the character you play');
  const s = base(); s.pos = { 'c:vex': { x: 1, y: 1, sz: 1 } };
  const sd = nowState(s, 'D', { isDM: true });
  expect(sd.chip).toBe('Set the scene'); expect(sd.text).toMatch(/1 of 4 placed/); expect(sd.actions.map(a => a.id)).toEqual(['open-enc']);
  expect(nowState(s, 'P').actions).toEqual([]);
  const x = { ...base(), enc: { phase: 'free', queue: [], report: null } };
  expect(nowState(x, 'D', { isDM: true })).toMatchObject({ stage: 'explore', text: 'Explore: tap a token, then where it goes', actions: [{ id: 'release-move', disabled: true }] });
  { const only = (...ids) => ({ ...x, cards: Object.fromEntries(Object.entries(x.cards).filter(([u]) => ids.includes(u))) }); expect(nowState(only('B'), 'D', { isDM: true }).text).toBe('The bots explore by themselves'); expect(nowState(only('B', 'P'), 'D', { isDM: true }).text).toBe('Explore: waiting for the players to move'); }   // PD-348.18
  x.enc.queue = [{ id: 'q', a: 'P', key: 'c:vex', path: [{ x: 2, y: 1 }] }];
  expect(nowState(x, 'D', { isDM: true }).actions[0]).toMatchObject({ label: 'Next move (1)' });
  expect(nowState(x, 'P')).toMatchObject({ text: 'Your move is queued (1st)', actions: [{ id: 'unqueue', label: 'Retract', qid: 'q' }] });
  const r = { ...base(), enc: { phase: 'rolling', queue: [] } };
  expect(nowState(r, 'D', { isDM: true, rollingMs: 500 }).actions).toEqual([]);
  expect(nowState(r, 'D', { isDM: true, rollingMs: 2500 }).actions.map(a => a.id)).toEqual(['auto-init']);
  expect(nowState(r, 'P').actions).toEqual([]);
  const a = { ...base(), enc: { phase: 'free', queue: [], report: { rounds: 3, foes: [], party: 0 } } };
  expect(nowState(a, 'P')).toMatchObject({ stage: 'after', text: 'Fight over · 3 rounds' });
  expect(nowState(a, 'D', { isDM: true }).text).toMatch(/explore on/);
});

test('@quick nowState in combat: my turn, a bot, a monster by hand, someone else, and the turns until me', () => {
  const g = combat(0); g.use = { 'c:vex': { tid: 200, ft: 10 } };
  const mine = nowState(g, 'P');
  expect(mine.chip).toBe('Round 2'); expect(mine.text).toBe('Your turn: Vex · 10/30 ft');
  expect(mine.actions.map(a => a.label)).toEqual(['Attack', 'Use action', 'Use bonus action', 'End turn']);
  g.enc.acts['c:vex'] = { action: true };
  expect(nowState(g, 'P').actions.map(a => [a.label, !!a.disabled])).toEqual([['Action used', true], ['Use bonus action', false], ['End turn', false]]);
  const other = nowState(combat(1), 'P'); expect(other.text).toBe("Goblin 1's turn · 3 turns until you"); expect(other.actions).toEqual([]);
  expect(nowState(combat(3), 'P').text).toBe("Goblin 2's turn · you are next");
  expect(nowState(combat(2), 'D', { isDM: true }).text).toBe('Ottoline (bot) is taking their turn…');
  expect(nowState(combat(1), 'D', { isDM: true, autoMon: true }).text).toBe('Goblin 1 is taking its turn…');
  const byHand = nowState(combat(1), 'D', { isDM: true, autoMon: false });
  expect(byHand.text).toBe('Goblin 1: you play it'); expect(byHand.actions.map(a => a.id)).toEqual(['attack', 'play-turn', 'end-turn']);
  expect(nowState(combat(0), 'D', { isDM: true, memberName: () => 'Sam' }).text).toBe('Waiting for Vex (Sam)');
});

test('@quick nowState: a legacy tracker round with no table encounter shows Next turn to the DM only', () => {
  const g = { ...base(), proj: { round: 2, rows: [{ name: 'Thorn', total: 17, active: true }, { name: 'Imp', total: 9 }] } };
  expect(nowState(g, 'D', { isDM: true })).toMatchObject({ chip: 'Tracker', text: 'Round 2 · Thorn', actions: [{ id: 'tracker-next' }] });
  expect(nowState(g, 'P')).toMatchObject({ chip: 'Tracker', text: "Round 2 · Thorn's turn", actions: [] });
  expect(nowState({ ...g, proj: { round: 1, rows: [{ name: 'Thorn', total: 17 }] } }, 'D', { isDM: true }).text, 'rows but nobody active yet: the DM can start').toBe('Round 1 · not started');
});

test('@quick every step a person can take has a home on screen, and the registry names only real steps', () => {
  expect(homeless(), 'steps with no control home (add them to STEP_UI in src/table/now.js)').toEqual([]);
  const ids = new Set(STEPS.map(s => s.id));
  expect(Object.keys(STEP_UI).filter(k => !ids.has(k))).toEqual([]);
  expect(Object.values(STEP_UI).every(v => /^(strip|card|board|needs|menu|more:(tools|device|rolls|tracker|party))$/.test(v))).toBe(true);
});

test('@quick More sections follow the stage and role, and a choice holds until the stage changes', () => {
  const g = base(), ids = (gg, role, st) => moreSections(gg, role, st).map(s => s.id);
  expect(ids({ ...g, map: null }, 'dm', 'party'), 'no Party section while the party is the stage card').toEqual(['rolls', 'device']);
  expect(ids(g, 'dm', 'scene')).toEqual(['party', 'tools', 'shown', 'snaps', 'rolls', 'device']);
  expect(moreSections(g, 'dm', 'scene').find(s => s.id === 'tools').open).toBe(true);
  expect(moreSections({ ...g, cards: {} }, 'dm', 'scene').find(s => s.id === 'party').open).toBe(true);
  expect(moreSections(g, 'dm', 'scene').find(s => s.id === 'party').open, 'a character is still off the map').toBe(true);
  const placedAll = { ...g, cards: { P: g.cards.P }, pos: { 'c:vex': { x: 1, y: 1, sz: 1 } } };
  expect(moreSections(placedAll, 'dm', 'scene').find(s => s.id === 'party').open, 'everyone is placed: folded').toBe(false);
  expect(ids(g, 'player', 'explore'), 'a player has the board settings, and nothing of the DM\'s').toEqual(['party', 'tools', 'rolls', 'device']);
  const t = { ...g, proj: { round: 1, rows: [{ name: 'Thorn', active: true }] } };
  expect(moreSections(t, 'dm', 'explore').find(s => s.id === 'tracker')).toEqual({ id: 'tracker', open: true });
  expect(ids({ ...t, enc: { phase: 'free' } }, 'dm', 'explore'), 'the tracker card is hidden while a table encounter exists').not.toContain('tracker');
  expect(moreOpen('tools', 'scene', true, {})).toBe(true);
  expect(moreOpen('tools', 'scene', true, { tools: { stage: 'scene', open: false } })).toBe(false);
  expect(moreOpen('tools', 'explore', false, { tools: { stage: 'scene', open: true } })).toBe(false);
});

test('@quick sceneChecklist reports map, party, scene contents and the rules in graph order', () => {
  const g = base(), c = sceneChecklist(g, { staged: { 'm:Orc 1': {}, 'm:Orc 2': {} }, loot: [{}] }, true);   // staged is an object keyed by token (a Populate scene played back as "no monsters" when it was counted as a list)
  expect(c.map(i => i.id)).toEqual(['map', 'party', 'populate', 'sight', 'rules']);
  expect(c[0].text).toBe('Map: Map (10×8)');
  expect(c[1]).toMatchObject({ ok: false, text: 'Party on the map: 3 of 4' });
  expect(c[2].text).toBe('Monsters and rewards: 4 monsters (2 hidden), 1 reward');
  expect(c[3].text).toBe('Players see: by line of sight');
  expect(c[4].text).toBe('Movement: players move on their turn');
  expect(sceneChecklist({ ...base(), map: null }, {}, false)[0]).toMatchObject({ ok: false, text: 'No map yet' });
});

test('@quick entrySpots picks the same cells the party-entry loop used before', () => {
  for (const [w, h] of [[10, 8], [6, 6]]) {
    const map = makeMap(w, h); map.cells[0] = '#'; map.cells[1] = 'u'; map.cells[w + 2] = '#';
    const keys = ['c:a', 'c:b', 'c:c'], taken = [], old = [];
    for (const k of keys) { let spot = null; for (let y = 0; y < map.h && !spot; y++) for (let x = 0; x < map.w && !spot; x++) if (fits(map, x, y, 1) && map.cells[y * map.w + x] !== 'u' && !taken.some(o => o.x === x && o.y === y)) spot = { x, y }; if (spot) { taken.push(spot); old.push({ key: k, ...spot }); } }
    expect(entrySpots(map, keys)).toEqual(old);
  }
  expect(entrySpots(makeMap(2, 1), ['c:a', 'c:b', 'c:c']).length, 'no room: the last key is left out').toBe(2);
  expect(entrySpots(makeMap(3, 1), ['c:a'], [{ x: 0, y: 0 }])[0]).toMatchObject({ x: 1, y: 0 });
});

test('@quick Populate scene never picks livestock as a foe', async () => {
  const { pickMonsters, LIVESTOCK } = await import('../src/map/scene.js');
  expect(LIVESTOCK.test('Draft Horse')).toBe(true); expect(LIVESTOCK.test('Wolf')).toBe(false); expect(LIVESTOCK.test('Warhorse')).toBe(false);
  const pool = [{ name: 'Draft Horse', cr: '1/4' }, { name: 'Goblin', cr: '1/4' }];
  for (let i = 0; i < 30; i++) for (const m of pickMonsters(pool, [1, 1], () => Math.random())) expect(m.name).not.toBe('Draft Horse');
});

test('pickMonsters steers away from recently picked names when there is room', async () => {
  const { pickMonsters } = await import('../src/map/scene.js');
  const pool = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name, cr: '1/4', size: 'Medium' }));
  let n = 0; const rng = () => ((n++ * 0.37) % 1);
  for (let i = 0; i < 20; i++) for (const m of pickMonsters(pool, [1], rng, { avoid: ['A', 'B'] })) expect(['A', 'B']).not.toContain(m.name);
});

test('@quick Populate\'s monster rows (initiative 0) never take Start encounter away; rows with initiative do (run-1 F1)', () => {
  const owl = { ...base(), proj: { round: 1, rows: [{ name: 'Giant Owl 1', total: 0, active: true, kind: 'monster' }] } };
  const n = nowState(owl, 'D', { isDM: true });
  expect(n.chip).not.toBe('Tracker'); expect(n.actions.map(a => a.id)).toContain('open-enc');
  const fight = { ...base(), proj: { round: 1, rows: [{ name: 'Giant Owl 1', total: 14, active: true, kind: 'monster' }] } };
  expect(nowState(fight, 'D', { isDM: true }).chip).toBe('Tracker');
});

test('@quick Populate plans through doors: every sample map gets monsters and a reward away from the start (run-1 F2)', async () => {
  const { SAMPLES, sampleMap } = await import('../src/map/samples.js'), { place, rewardSpot, distances } = await import('../src/map/scene.js');
  for (const s of SAMPLES) {
    const m = sampleMap(s), start = { x: s.start[0], y: s.start[1] };
    let n = 0; const rng = () => ((n++ * 0.61803) % 1);
    const spots = place(m, [{ sz: 1 }, { sz: 1 }], start, rng, { taken: [start] });
    expect(spots.filter(Boolean).length, `${s.id}: monsters placed`).toBeGreaterThan(0);
    const r = rewardSpot(m, start, [start]), d = distances(m, start);
    expect(r, `${s.id}: a reward spot`).not.toBeNull();
    expect(d.get(r.y * m.w + r.x), `${s.id}: the reward is a real walk away`).toBeGreaterThanOrEqual(8);
  }
});

test('@quick Start encounter waits for a character on the map and says so in the line itself (PD-348.33)', () => {
  const b = base(), none = nowState({ ...b, pos: {} }, 'D', { isDM: true }), on = nowState(b, 'D', { isDM: true }), act = s => s.actions.find(a => a.id === 'open-enc');
  expect(act(none)).toMatchObject({ disabled: true }); expect(act(none).reason).toBeTruthy(); expect(none.text).toMatch(/(place|add) a character to start$/); if (Object.keys(b.pos).some(k => k[0] === 'c')) expect(act(on).disabled).toBeFalsy();
});

test('@quick damage only the player\'s phone can apply is not on the DM\'s list: the table waits for that player (P28-1 a)', () => {
  const g = { ...base(), fx: [{ id: '1', key: 'c:vex', kind: 'damage', n: 3 }] }, dm = waitingFor(g, 'D', { isDM: true }), p = waitingFor(g, 'P');
  expect(dm.you.find(x => x.kind === 'fx')).toBeUndefined(); expect(dm.table.join()).toContain('Vex\'s player to apply'); expect(p.you.find(x => x.kind === 'fx')).toMatchObject({ n: 1 });
  expect(waitingFor({ ...g, fx: [{ id: '2', key: 'c:sea', kind: 'damage', n: 3 }] }, 'D', { isDM: true }).you.find(x => x.kind === 'fx')).toMatchObject({ n: 1 });
});

test('@quick a tap on a square with nothing chosen means your own token; for the DM whoever\'s turn it is, a held character too, but no bot or other player (P27-1 a)', () => {
  const g = combat(0), at = order => ({ ...g, enc: { ...g.enc, order: [order] } }); expect(tokenMeant(g, 'P', false)).toBe('c:vex'); expect(tokenMeant(base(), 'D', true)).toBe(null);
  expect(['c:sea', 'm:Goblin 1', 'c:ott', 'c:vex'].map(k => tokenMeant(at(k), 'D', true))).toEqual(['c:sea', 'm:Goblin 1', null, null]);
});
