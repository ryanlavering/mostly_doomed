/* PD-342 E3: the Encounter card for the table drawer: start, free-movement queue, initiative, turns, end. Pure view over g.enc (see encounter.js). */
import { coinK, houseRule } from './allow.js';
import { floorsOff, fallTo } from './journey.js';
import { riskAt, gainAt } from '../map/world.js';
import { guestly } from './owners.js';
import { concHit } from './conc.js';
import { openBodies, searchWhy } from './bodies.js';
import { ownCheck, pickLock } from './exam.js';
import { handCheck } from './inspire.js';
import { handsFor } from './hands.js';
import { spellTargets } from './spells.js';
import { spellsOn } from './boons.js';
import { openFeats, lookWhy, lookSkill, lookWords, lookVerb, lookDone, capFirst, featsOn } from './feats.js';
import { beastsOn } from './herd.js';
import { herdFor } from '../map/herd.js';
import { inWords } from '../map/beasts.js';
import { patronsFor, sociable, PEACE, alOf } from '../map/patrons.js';
import { undoPoint } from './undo.js';
import { viewBox } from '../map/layers.js';
import { nextName, namesInUse, rowOf } from '../map/newmon.js';
import { activeKey, combatants, isOut, isLost, captives } from './encounter.js';
import { host } from './host.js';
import { lockBonus } from './locks.js';
import { hpControl, hpOf, hpBar } from './hppane.js';
import { healNow, rollDice, entryOf } from './botrun.js';
import { askCheck } from './triespane.js';
import { askFirst, offWhy } from './allowpane.js';
import { toughNow, toughBelow, toughMode } from './tough.js';
import { hurtable } from './canhurt.js';
import { folkFor, innFor } from '../map/traders.js';
import { bossNow, bossLaid, tickBoss } from './boss.js';
import { pickMode } from './habits.js';   // MD-178
import { sneakNow, sneakLaid } from './sneak.js';   // MD-171
import { hardNow, hardLaid, hardShare, HARD_LEAST, HARD_MOST } from './hard.js';   // MD-170
import { tickMorale } from './morale.js';
import { tickHardy } from './hardy.js';
import { tickGut } from './gutrun.js';
import { storyScene, villainLaid, clueCarried, thanksAt } from './story.js';   // MD-33
import { factScene, factCarried } from './campaign.js';   // MD-244
import { questScene } from './quests.js';
import { castScene, castCaptive, castHere } from './cast.js';   // MD-252
import { featuresFor, FEATS_MAX } from '../map/features.js';
import { person, secretOf } from '../map/people.js';
import { boxed, bearable, MIMIC } from '../map/chests.js';
import { trapsFor, deepFor, landing } from '../map/traps.js';
import { takenOf } from './taken.js';
import { trapsOn, pitsOn, snaresOn } from './traps.js';
import { speakUp } from './decide.js';
import { prizeOf, anyPrize, vaultPrizes, KINDS } from '../map/treasure.js';
import { vaultOf, hinted } from '../map/vault.js';
import { hiddenPassage } from '../map/passage.js';
import { keyFor, keyName, keyRoll, keyWords, lockLevel, LOCK_DCS } from './keys.js';
import { ruleOf, bodyRule } from './allow.js';
import { stanceWords, stanceOf } from './stance.js';
import { marksOn } from './conds.js';
import { powerWhy, powerTargets } from './powers.js';
import { mendTargets } from './mend.js';
import { usePower } from './powerpane.js';
import { takeRest, restName } from './restpane.js';
import { takeXp } from './xppane.js';
import { FOUND_AS, statsOf, vitals, vitalWords, isDead } from './npc.js';
import { nowState, sceneChecklist } from './now.js';
import { sheetName } from './sheetlink.js';
import { withIcon } from './classicon.js';
import { unpopulate, mapMonsters, lurkers } from '../map/mappane.js';
import { endEncounter, startEncounter } from './snapctl.js';
import { pickMonsters, place, rewardSpot, entrySpots, startSpots, layScene, pickBoss, crNum, TOUGH } from '../map/scene.js';
import { PLACES, entryFor, tableOf, poolFor, landBound } from '../map/scenetables.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { secretsOf, chestOf, untold, tellUntold, setHiddenCaptive, hideInScene, loadMapRecord, reopenMap, lightAt, sightOn, setSight, darken, loadLocal, enterDark, lightWayIn } from '../map/mappane.js';
import { fits } from '../map/path.js';
import { SAMPLES, CATEGORIES, sampleExport } from '../map/samples.js';
import { deadTag, isGone } from './dead.js';
import { inHand } from './hand.js';

const nameOf = (g, k) => k[0] === 'c' ? (((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?') + deadTag(g, k) : k.slice(2);
const mineKey = (g, me, k) => inHand(g, me, k);
const d20 = () => 1 + Math.floor(Math.random() * 20);

const monsterDex = n => { try { const i = host().monsterInfo(n.replace(/\s+\d+$/, '')); return i ? i.mods.dex : 0; } catch { return 0; } };
/** An initiative the DM already gave a monster in the tracker (a scene's own monsters wait there with 0). */
const tracked = n => { try { const r = (host().bag.init.rows || []).find(x => x.kind !== 'pc' && !x.cid && x.name === n); return r && Number.isFinite(+r.total) ? +r.total : 0; } catch { return 0; } };
/** The initiative rolls the DM's device submits: d20 plus the card's init (players) or the monster's Dex modifier, ties left in roll order. A score the DM entered for a monster stands (run 10: it was rolled over). */
export function rollInitiative(g, monsterMod = monsterDex, given = tracked) {
  return combatants(g).map(k => {
    const c = k[0] === 'c' ? Object.values(g.cards).find(x => x.card.cid === k.slice(2)) : null;
    const mod = c ? Number(c.card.init) || 0 : monsterMod(k.slice(2));
    return { key: k, total: (!c && given(k.slice(2))) || d20() + mod };
  });
}

/** The DM's condition picker for one creature in the fight list (PD-421): picking one sets it, picking it again takes it off. */
export function condPick({ t, g, $ }, k) {
  const on = [...Object.keys(marksOn(g, k)), ...(stanceOf(g, k).prone ? ['prone'] : [])], cap = c => c[0].toUpperCase() + c.slice(1), C = rulesetOfTable(g).conditions;
  return $('select', { class: 'small', 'data-cond-for': k, 'aria-label': `Condition of ${nameOf(g, k)}`, title: 'Set a condition for this fight; pick it again to end it', onchange: ev => { const [c, n] = ev.target.value.split('|'); ev.target.value = ''; if (c) { undoPoint(t, 'condition', `${c} on ${nameOf(g, k)}`, k); t.submit('g/cond', { key: k, name: c, on: !!n || !on.includes(c), ...(n ? { n: +n } : {}) }); } } },
    $('option', { value: '' }, 'Condition…'), ...C.LIST.flatMap(c => { const n = C.VALUED.includes(c) && on.includes(c) ? (marksOn(g, k)[c] || {}).n || 1 : 0; return [$('option', { value: c }, on.includes(c) ? `✓ ${cap(c)}${n ? ' ' + n : ''} (end)` : cap(c)), n && n < 4 ? $('option', { value: `${c}|${n + 1}` }, `${cap(c)} ${n + 1}`) : null].filter(Boolean); }));
}

const SIZE = {Tiny: 1, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4};
/** Fill the scene (DM): monsters sized to the party on plain floor away from the party, tracker rows for them, a reward in the far room. Returns a note for the DM. */
/** The DM's own map: what is under the fog, with secret doors as walls. null when this device has none. */
const realMap = t => { const m = loadLocal(t); return m && { ...m, cells: m.cells.map((c, i) => (m.secret || []).includes((i % m.w) + ',' + Math.floor(i / m.w)) ? 's' : c) }; };
/** What the people of a place need to be made: a night's price, the wares by the party's level, names. */
const folkBy = (g, pd, lv, rng) => ({ rng, bed: pd.bedPrice ? pd.bedPrice(g.rules) : 0, stock: k => pd.stock ? pd.stock(k, Math.round(lv.reduce((a, b) => a + b, 0) / lv.length), rng, g.rules) : [], newName: () => pd.newName ? pd.newName(rng, Object.values(g.cards).map(c => c.card.name)).split(' ')[0] : 'A stranger' });
/** MD-227: back in a tavern that has no innkeeper (one left before there was always one): somebody has taken the place over. */
function keepInn(t, g, pd) {
  const m = realMap(t), feats = (m && m.feats) || []; if (!m || !pd || feats.some(f => f.trade === 'inn')) return;
  const lv = Object.values(g.cards).filter(c => !c.away).map(c => Number(c.card.level) || 1), inn = innFor({ map: m, taken: [...Object.values(g.pos), ...Object.values(m.staged || {}), ...(m.loot || []), ...feats], ...folkBy(g, pd, lv.length ? lv : [1], Math.random) });
  if (inn.length) hideInScene(t, { feats: [...inn, ...feats] });
}
const BUSY = ['ambush', 'nest', 'two-groups'].map(id => 1 + tableOf('trouble').list.findIndex(x => x.id === id));   // what is up when new ones have moved in
/** MD-236: what the secret room of this map holds, and who or what hints at it: {feats, loot, note}. `feats` = what stands about already. */
const vaultOn = g => houseRule(g, 'vault') === 'on';
function secretRoom(t, g, feats, rich, rng, keep = []) {   // keep: the ones with something of their own to say (a story)
  const m = loadLocal(t), pass = m && hiddenPassage(m); if (pass) { const was = feats; feats = hinted(feats, pass, rng, keep); keep = [...keep, ...feats.filter(f => !was.includes(f))]; }   // MD-302
  const v = m && vaultOn(g) && vaultOf(m); if (!v) return { feats, loot: [], note: '' };
  const spots = v.spots.length > 1 ? v.spots : [v.spots[0]], loot = vaultPrizes(rich, rng).slice(0, spots.length).map((label, i) => ({ id: 'vault' + (i + 1), ...spots[i], kind: 'loot', label }));
  return { feats: hinted(feats, v.door, rng, keep), loot, note: ` There is a secret room behind the hidden door at ${v.door}: ${loot.map(l => l.label).join(' and ')}.` };
}
/** MD-237: a level for each lock of a new scene, and sometimes a key, lying where one gets to without opening a locked door: {locks: {'x,y': DC}, key?: a find}. */
function locksAndKey(g, m, start, taken, levels, rng) {
  const at = m.cells.flatMap((c, i) => c === 'L' ? [`${i % m.w},${Math.floor(i / m.w)}`] : []), locks = Object.fromEntries(at.map(c => [c, LOCK_DCS[lockLevel(levels, rng) - 1]])), lv = houseRule(g, 'keys') === 'on' ? keyRoll(at.length > 0, rng) : 0;
  const s = lv && place({ ...m, cells: m.cells.map(c => c === 'L' ? 's' : c) }, [{}], start, rng, { taken, minFar: 4 })[0]; return { locks, ...(s ? { key: { id: 'key', x: s.x, y: s.y, kind: 'loot', label: keyWords(lv) } } : {}) };
}
/** MD-252: somebody they have met before, unless the news of this place comes by one of them. */
const comesBack = (t, g, o, fact) => { const f = castScene(t, g, fact.cast ? { ...o, rng: () => .999 } : o); if (fact.cast && fact.feat) castHere(t, fact.cast, fact.feat.name, fact.feat.hides.text); return f; };
const recent = [];   // names picked lately: the next Populate steers away from them
const DANGER = Object.keys(TOUGH);
export function populate(t, g, pd, rng = Math.random, scene = null, moved = false) {   // moved: into a place the party knows (MD-31): one level easier, a lesser prize, no captive, and the place stays as they left it
  // scene: the rolls of the scene tables (PD-450)
  const party = Object.keys(g.pos).filter(k => k[0] === 'c'); if (!party.length || !g.map) return 'Place at least one character on the map first.';
  const here = Object.values(g.cards).filter(c => !c.away && !isGone(g, 'c:' + c.card.cid));   // the living: nobody is sure to come for the dead (MD-80)
  const off = houseRule(g, 'depth') === 'on' ? floorsOff(t) : 0, tough = (moved ? toughBelow() : toughNow()) * riskAt(off), levels = here.map(c => Number(c.card.level) || 1), lv = levels.length ? levels : [1];
  const mid = { x: Math.round(party.reduce((n, k) => n + g.pos[k].x, 0) / party.length), y: Math.round(party.reduce((n, k) => n + g.pos[k].y, 0) / party.length) };
  const gone = moved ? [] : unpopulate(t, g);   // Populate again starts over instead of piling on
  const real = realMap(t), map = real && real.w === g.map.w && real.h === g.map.h ? real : g.map;   // the published map hides rock and floor alike under the fog: rewards and monsters landed in rock (run 11 friction 035)
  const start = fits(map, mid.x, mid.y, 1) ? mid : (({ x, y }) => ({ x, y }))(g.pos[party[0]]);   // the middle of a party spread round a corner can be a wall
  { const rows0 = (pd.bag.init && pd.bag.init.rows) || []; if (gone.length && pd.bag.init) pd.bag.init.rows = rows0.filter(r => !gone.some(n => r.name === n)); }
  const can = hurtable(pd, here.map(c => c.card.cid));   // MD-74
  const rolled = pd.monsterPool().filter(m => m.random !== false && can(m));   // MD-27: one's own may be kept out of random scenes
  const T = rulesetOfTable(g).threat, xpOf = cr => T.worth(crNum(cr), lv);
  const taken = Object.values(g.pos), top = Math.max(...lv) + 1, near = n => poolFor(rolled, entryFor('place', scene).id, m => xpOf(m.cr) > 0 && T.foe(crNum(m.cr)) && crNum(m.cr) <= n), full = here.filter(c => c.card.hp).map(c => c.card.hp.max);
  const stop = scene && !moved && entryFor('trouble', scene).id === 'welcome';   // MD-32: a stop: people, some of them traders, and nobody to fight
  if (stop) {
    const place = entryFor('place', scene).id, folk = folkFor({ map: real || map, place, taken: Object.values(g.pos), near: start, ...folkBy(g, pd, lv, rng) });
    const clue = storyScene(t, g, { map: real || map, place, taken: [...Object.values(g.pos), ...folk], fight: false, pd }).feat; if (clue) folk.push(clue);
    const old = thanksAt(t, g, { map: real || map, taken: [...Object.values(g.pos), ...folk], levels: lv }); if (old) folk.push(old);
    const fact = factScene(t, g, { map: real || map, taken: [...Object.values(g.pos), ...folk], fight: false, full: !!clue, pd }); if (fact.feat) folk.push(fact.feat);
    const asks = questScene(t, g, { map: real || map, taken: [...Object.values(g.pos), ...folk], fight: false, levels: lv, rng }); folk.push(...asks);
    const again = comesBack(t, g, { map: real || map, taken: [...Object.values(g.pos), ...folk], levels: lv, rng }, fact); if (again) folk.push(again);
    const v = secretRoom(t, g, folk, { coin: rulesetOfTable(g).reward.COIN * coinK(g), levels: lv, tough: toughNow() }, rng, [clue, old, fact.feat, again, ...asks]);
    const herd = herdHere(g, { map: real || map, place, taken: [...Object.values(g.pos), ...v.feats, ...v.loot], near: start, rng, stop, n: v.feats.length });
    hideInScene(t, { feats: [...v.feats, ...herd], ...boxed(v.loot, false, rng) }); setSight(true); darken(t); return `Nobody to fight here. About: ${inWords([...folk, ...herd]).join('; ')}.${v.note}`;
  }
  const tale = scene && !moved ? storyScene(t, g, { map: real || map, place: entryFor('place', scene).id, taken, pd }) : { feat: null, villain: false, carried: false };   // MD-33
  const fact = scene && !moved ? factScene(t, g, { map: real || map, taken: tale.feat ? [...taken, tale.feat] : taken, full: !!tale.feat || tale.carried || tale.villain, pd }) : { feat: null, carried: false };
  const hp = full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0, due = scene && !moved && bossNow(t, g, pd, T.each(T.budget(lv) * tough, lv.length)), boss = due || tale.villain ? pickBoss(near(top + 1), lv, rng, { T, avoid: recent, share: tough, hp }) : [];   // MD-60
  const hard = !!scene && !moved && !boss.length && !tale.villain && hardNow(t, g, rng);   // MD-170
  const sneak = !!scene && !moved && !boss.length && !tale.villain && !hard && sneakNow(t, g, rng);   // MD-171
  const seats = scene && !moved && !boss.length && !tale.villain && !tale.carried && !hard && !sneak && entryFor('place', scene).id === 'tavern' && !['ambush', 'captive'].includes(entryFor('trouble', scene).id) && featsOn(g) && houseRule(g, 'patrons') === 'calm' ? near(top).filter(sociable) : [], peace = seats.length > 0 && rng() < PEACE;   // MD-242
  const laid = scene && layScene(map, start, peace ? seats : near(top), lv, rng, entryFor('trouble', scene).id, { T, taken, avoid: recent, tough: hard ? hardShare(tough) : tough, boss, hp, ...(hard ? { least: HARD_LEAST, most: HARD_MOST } : {}) });
  const picks = laid ? laid.picks : pickMonsters(rolled.filter(landBound), lv, rng, { T, avoid: recent, share: tough, hp });
  if (peace && picks.length) return settleIn(t, g, pd, { map: real || map, scene, laid, lv, start, taken, tale, fact, rng });
  const spots = laid ? laid.spots : place(map, picks.map(m => ({ sz: SIZE[m.size] || 1 })), start, rng, { taken, together: true }), counts = {}, rows = [], hidden = [];
  recent.push(...new Set(picks.map(m => m.name))); recent.splice(0, Math.max(0, recent.length - 6));
  const inUse = namesInUse(g, pd.bag.init && pd.bag.init.rows);   // a Goblin 1 the DM placed by hand keeps its name to itself
  picks.forEach((m, i) => { if (!spots[i]) return; counts[m.name] = (counts[m.name] || 0) + 1; const name = nextName(m.name, [...inUse, ...rows.map(r => r.name)]); hidden.push({ key: 'm:' + name, x: spots[i].x, y: spots[i].y, sz: SIZE[m.size] || 1, i }); rows.push(rowOf(m, name, houseRule(g, 'mhp') === 'roll')); });
  const init = pd.bag.init || (pd.bag.init = { round: 1, turn: 0, rows: [] }); init.rows = [...(init.rows || []), ...rows]; try { pd.save(); } catch {}
  const used = Object.values(g.pos).concat(spots.filter(Boolean)), r = laid ? laid.reward : rewardSpot(map, start, used), rich = { coin: rulesetOfTable(g).reward.COIN * coinK(g), levels: lv, tough: toughNow() * gainAt(off), deep: off, ...(boss.length ? { more: true } : {}) }, best = hard ? { ...rich, tough: rich.tough * 2, more: true } : rich, what = laid ? prizeOf(entryFor('prize', scene).id, best) : anyPrize(rich, rng), loot = [];
  if (r) loot.push({ id: 'reward', x: r.x, y: r.y, kind: 'loot', label: what });
  if (r && hard) {   // MD-170: a second one beside it, of another kind
    const at = place(map, [{}], start, rng, { taken: used.concat([r], laid.npc ? [laid.npc] : []), near: r })[0], kinds = KINDS.filter(k => k !== entryFor('prize', scene).id);
    if (at) { used.push(at); loot.push({ id: 'reward2', x: at.x, y: at.y, kind: 'loot', label: prizeOf(kinds[Math.floor(rng() * kinds.length)], best) }); }
  }
  const hero = scene && !moved ? takenOf(g)[0] : null, cap = hero && laid && !laid.npc ? place(map, [{}], start, rng, { taken: used.concat(r ? [r] : []), minFar: 6, ...(spots.find(Boolean) ? { near: spots.find(Boolean) } : {}) })[0] || place(map, [{}], start, rng, { taken: used.concat(r ? [r] : []) })[0] : laid ? laid.npc : rng() < 0.5 ? place(map, [{}], start, rng, { taken: used.concat(r ? [r] : []), minFar: 4 })[0] : null;   // sometimes a captive lies unconscious somewhere along the way
  const strongest = () => { const b = picks.map((m, i) => ({ m, i })).filter(o => spots[o.i]).sort((a, c) => xpOf(c.m.cr) - xpOf(a.m.cr))[0], n = picks.slice(0, b.i).filter((_, i) => spots[i]).length; return hidden[n].key; };
  const by = [r, cap].filter(Boolean); for (const h of hidden) { if (laid && !(hero && cap && !laid.npc && Math.max(Math.abs(cap.x - h.x), Math.abs(cap.y - h.y)) <= 3) ? laid.posts[h.i] : by.some(q => Math.max(Math.abs(q.x - h.x), Math.abs(q.y - h.y)) <= 3)) h.post = true; delete h.i; }   // MD-89: a guard stays by what it guards; the others mill about
  const people = {};
  if (cap && hero) { const { card } = hero.c; loot.push({ id: 'captive', x: cap.x, y: cap.y, kind: 'npc', hero: card.cid, label: `${card.name} (blindfolded captive)`, about: 'There is a sack over their head. It is complaining.', awake: true, ...(card.hp && card.hp.cur > 0 ? { hp: { cur: card.hp.cur, max: Math.max(card.hp.cur, card.hp.max) } } : {}) }); }   // MD-240
  else if (cap) { const who = castCaptive(t, g, person(rng, { place: scene ? entryFor('place', scene).id : '', name: pd.newName ? pd.newName(rng, Object.values(g.cards).map(c => c.card.name)) : undefined }), rng), { fights } = who, as = laid && laid.npc.hurt ? FOUND_AS[1 + Math.floor(rng() * 2)] : FOUND_AS[Math.floor(rng() * FOUND_AS.length)], max = statsOf({ fights }).hp, cur = as[2](max); loot.push({ id: 'captive', x: cap.x, y: cap.y, kind: 'npc', label: `${who.name} (${as[1]} captive)`, about: who.about, awake: cur > 0, fights, hp: { cur, max } }); people.captive = secretOf(who); }
  const mim = houseRule(g, 'mimic') === 'on' && !hard && !sneak && !boss.length && !tale.villain && rolled.find(m => m.name === MIMIC), bites = !!mim && bearable(T, mim, crNum(mim.cr), lv);   // MD-175
  if (moved) { const had = [...(loadLocal(t).loot || []), ...(g.loot || [])].some(l => l.id === 'reward'); hideInScene(t, { monsters: hidden, ...boxed(r && !had ? [{ id: 'reward', x: r.x, y: r.y, kind: 'loot', label: prizeOf(entryFor('prize', scene).id, { ...rich, less: true }), moved: true }] : [], bites, rng) }); setSight(true); return ''; }
  hardLaid(t, g, hard && hidden.length > 0); sneakLaid(t, g, sneak && hidden.length > 0);
  if (due && boss.length && spots[0]) bossLaid(t, g, hidden[0].key);
  if (tale.villain && hidden.length) villainLaid(t, boss.length && spots[0] ? hidden[0].key : strongest());
  const feats = scene ? featuresFor({ map: real || map, place: entryFor('place', scene).id, ...(vaultOn(g) ? { hidden: false } : {}), rng, danger: DANGER.indexOf(toughMode()) * 5 / (DANGER.length - 1), taken: loot, ...rich }) : [];   // MD-24: what stands about; what one hides is for this device alone
  if (tale.carried && hidden.length) clueCarried(t, strongest()); if (fact.carried && hidden.length) factCarried(t, strongest());
  const put = f => { if (!f || loot.some(l => l.x === f.x && l.y === f.y)) return; const at = feats.findIndex(x => x.x === f.x && x.y === f.y); if (at >= 0) feats.splice(at, 1); feats.push(f); };
  const asks = scene && !moved ? questScene(t, g, { map: real || map, taken: [...used, ...loot, tale.feat, fact.feat].filter(Boolean), levels: lv, rng }) : []; [tale.feat, fact.feat, ...asks].forEach(put);
  if (scene && entryFor('place', scene).id === 'tavern') feats.unshift(...innFor({ map: real || map, taken: [...used, ...loot, ...feats], near: start, ...folkBy(g, pd, lv, rng) }));   // MD-227: beds upstairs, whatever goes on in the taproom
  const turned = scene ? locksAndKey(g, real || map, start, [...used, ...loot, ...feats, ...(cap ? [cap] : [])], lv, rng) : null; if (turned && turned.key) loot.push(turned.key);
  const v = scene ? secretRoom(t, g, feats, rich, rng, [tale.feat, fact.feat, ...asks]) : { feats, loot: [], note: '' }, box = boxed(loot.filter(l => l.id !== 'key'), bites, rng), safe = boxed(v.loot, false, rng);   // MD-236: no mimic in there
  const bears = (names, m = rolled.find(x => names.includes(x.name))) => m && bearable(T, m, crNum(m.cr), lv) ? m.name : '', herd = scene && !hard && !sneak && !boss.length && !tale.villain ? herdHere(g, { map: real || map, place: entryFor('place', scene).id, taken: [...used, ...hidden, ...loot, ...v.feats, ...v.loot, ...(cap ? [cap] : [])], near: start, rng, kindFor: bears, n: v.feats.length }) : [];   // MD-253
  const wires = scene && trapsOn(g) && !hard && !sneak && !boss.length && !tale.villain ? trapsFor({ map: real ? { ...real, entries: real.entries || [] } : map, place: entryFor('place', scene).id, start, taken: [...used, ...hidden, ...loot, ...v.feats, ...v.loot], foes: pickMonsters(near(top).filter(landBound), lv, rng, { T, share: tough * (picks.length ? .4 : .8), maxCount: 3, mini: 0, hp }).map(m => m.name), deep: pitsOn(g) && fallTo(t, 1) ? deepFor(lv) : 0, snare: snaresOn(g), rng }) : [];   // MD-238
  hideInScene(t, { monsters: hidden, traps: wires, loot: [...box.loot, ...safe.loot, ...loot.filter(l => l.id === 'key')], chests: { ...box.chests, ...safe.chests }, feats: [...v.feats, ...herd], people, ...(scene ? { locks: turned.locks } : {}) }); setSight(true); darken(t);   // the scene starts dark: the party sees by line of sight
  return `Hid ${rows.length} monster${rows.length === 1 ? '' : 's'} (${Object.entries(counts).map(([n, c]) => c + ' ' + n).join(', ')}); they appear when their cell is revealed.${due && boss.length && spots[0] ? ` ${rows[0].name} is a boss: the party is close to a new level.` : ''}${hard && hidden.length ? ' This is a hard room: more of them than usual, and better loot.' : ''}${r ? ` Reward: a chest with ${what} at ${r.x},${r.y}, the spot farthest from the party.` : ''}${cap ? ` A captive lies at ${cap.x},${cap.y}.` : ''}${v.note}`;
}

/** MD-253: the animals of a place, when the table wants any. `n` = the features it has already. */
const herdHere = (g, { n, place, ...o }) => beastsOn(g) && featsOn(g) ? herdFor({ ...o, place, out: !!(PLACES.find(p => p.id === place) || {}).out, room: FEATS_MAX - n }) : [];
/** MD-242: a tavern full of people who would be monsters anywhere else: they sit there until somebody provokes them (brawl.js). No prize lies about: what they own is theirs. */
function settleIn(t, g, pd, { map, scene, laid, lv, start, taken, tale, fact, rng }) {
  const by = folkBy(g, pd, lv, rng), folk = patronsFor({ picks: laid.picks, spots: laid.spots, rng, newName: by.newName }), used = [...taken, ...folk], inn = innFor({ map, taken: used, near: start, ...by });
  recent.push(...new Set(laid.picks.map(m => m.name))); recent.splice(0, Math.max(0, recent.length - 6)); const told = [tale.feat, fact.feat].filter(Boolean); told.push(...questScene(t, g, { map, taken: [...used, ...inn, ...told], fight: false, levels: lv, rng })); { const again = comesBack(t, g, { map, taken: [...used, ...inn, ...told], levels: lv, rng }, fact); if (again) told.push(again); } used.push(...told);
  const rich = { coin: rulesetOfTable(g).reward.COIN * coinK(g), levels: lv, tough: toughNow() }, feats = featuresFor({ map, place: 'tavern', ...(vaultOn(g) ? { hidden: false } : {}), rng, danger: DANGER.indexOf(toughMode()) * 5 / (DANGER.length - 1), taken: [...used, ...inn], ...rich });
  const v = secretRoom(t, g, [...inn, ...folk, ...told, ...feats].slice(0, FEATS_MAX), rich, rng, [...told, ...folk]);
  const herd = herdHere(g, { map, place: 'tavern', taken: [...used, ...inn, ...v.feats, ...v.loot], near: start, rng, stop: true, n: v.feats.length });
  hardLaid(t, g, false); sneakLaid(t, g, false); hideInScene(t, { feats: [...v.feats, ...herd], ...boxed(v.loot, false, rng) }); setSight(true); darken(t); return `Nobody here starts a fight unless provoked. About: ${folk.map(f => f.name).join('; ')}.${v.note}`;
}

const state = { note: '', entering: null, leaving: '' };
/** Take monsters out of the initiative tracker (a rewind brings them back: snapshots keep the tracker). */
export function dropRows(names) {
  const pd = host(), I = pd && pd.bag && pd.bag.init, gone = new Set(names); if (!I || !gone.size || !(I.rows || []).some(r => r.kind !== 'pc' && !r.cid && gone.has(r.name))) return 0;
  const before = I.rows.length; I.rows = I.rows.filter(r => r.kind === 'pc' || r.cid || !gone.has(r.name)); I.turn = 0; if (!I.rows.length) I.round = 1;
  try { pd.save(); } catch {} try { if (typeof pd.renderLog === 'function') pd.renderLog(); } catch {}
  return before - I.rows.length;
}
const FIGHT = t => 'md.table.fight.' + ((t.meta && t.meta.roomId) || 'x');
/** DM poll: when a fight is over, however it ended, its defeated and fled monsters leave the tracker; one still standing on the board or hidden again by a rewind keeps its row. */
export function tickTracker(t, g) {
  let was = []; try { was = JSON.parse(localStorage.getItem(FIGHT(t)) || '[]'); } catch {}
  if (g.enc && g.enc.phase === 'combat') { const now = [...new Set([...was, ...g.enc.order.filter(k => k[0] === 'm').map(k => k.slice(2))])]; if (now.length !== was.length) try { localStorage.setItem(FIGHT(t), JSON.stringify(now)); } catch {} return; }
  if (!was.length) return;
  try { localStorage.removeItem(FIGHT(t)); } catch {}
  let hid = []; try { const m = loadLocal(t) || {}; hid = [...Object.keys(m.staged || {}).map(k => k.slice(2)), ...(m.hiddenRows || [])]; } catch {}
  dropRows(was.filter(n => !hid.includes(n) && !(g.pos['m:' + n] && !(g.enc && g.enc.down && g.enc.down['m:' + n]))));
}
/** Move the party to another saved map: leave this one, load the other, and once it is published put the party inside the entry (the first open cells from the top left). */
export function enterMap(t, g, rec, scene = null, who = null, back = null) {   // scene: rolled (PD-450); it is laid out once the party stands on the map. back: a place they have been to (journey.js), which is as they left it
  const on = Object.keys(g.pos).filter(k => k[0] === 'c'), party = who || (on.length || !state.entering ? on : state.entering.party);   // a second move before the first has placed anyone keeps the party
  dropRows(mapMonsters(t, g)); t.submit('g/leave', {}); if (scene || back) for (const l of g.loot || []) t.submit('g/unloot', { id: l.id });   // what lay there stays there
  if (!(back ? reopenMap(t, rec, { label: rec.name, mood: rec.mood }) : loadMapRecord(t, rec))) return false;
  const real = realMap(t);
  const hole = rec.fell && real ? landing(real, rec.entries || []) : null, way = hole || (rec.entries || [])[0], from = way ? [way.x, way.y] : rec.start;
  let spots = real && from ? startSpots(real, party, from, back ? Object.values(rec.staged || {}) : []) : []; if (spots.length < party.length) spots = real ? entrySpots(real, party) : [];
  if (back) { if (spots.length) lightAt(t, spots); const I = host() && host().bag; if (I && back.rows.length) { const init = I.init || (I.init = { round: 1, turn: 0, rows: [] }); init.rows = [...(init.rows || []), ...back.rows.filter(r => !(init.rows || []).some(x => x.name === r.name))]; try { host().save(); } catch {} } }
  else if (scene && spots.length) { setSight(true); enterDark(t, spots); }   // MD-91: a rolled scene is always played by sight. It was switched on only once the scene was laid out, so the first map of a new game went out whole
  else if (sightOn() && spots.length) enterDark(t, spots);   // sight is on: the players get only what the party sees from the way in
  state.entering = { party, label: String(rec.name || '').slice(0, 40), spots, scene, back, hole }; return true;
}
/** The party is between two places. */
export const arriving = () => !!state.entering;
const TRIES = 6;
/** Whoever is not on the map yet gets a square: the ones worked out before the map was published, as far as they are free, then the nearest free ones to the way in, lit first. True once everybody stands. */
function putIn(t, g, e) {
  const missing = () => { const now = t.view().game; return e.party.filter(k => !now.pos[k] && Object.values(now.cards).some(c => 'c:' + c.card.cid === k)); };
  if (!e.tried) for (const sp of e.spots && e.spots.length ? e.spots : entrySpots(g.map, e.party)) if (!g.pos[sp.key]) t.submit('g/place', sp);
  if (e.tried && Date.now() - e.tried < 500) return !missing().length;   // a table over the network answers in its own time
  if (e.tried) { const left = missing(), now = t.view().game, real = realMap(t), door = e.hole || (loadLocal(t).entries || [])[0] || (e.spots || [])[0], taken = [...Object.values(now.pos), ...captives(now), ...Object.values(loadLocal(t).staged || {})];
    if (left.length) { const spots = real && door ? startSpots(real, left, [door.x, door.y], taken) : []; if (spots.length) lightWayIn(t, now, spots);
      for (const sp of [...spots, ...entrySpots(t.view().game.map, left.slice(spots.length), [...taken, ...spots])]) t.submit('g/place', sp); } }
  e.tried = Date.now(); e.n = (e.n || 0) + 1; return !missing().length;
}
export function tickEntry(t, g) {
  tickBoss(t, g); tickMorale(t, g, host(), autopilotOn(g)); tickHardy(t, g, host()); tickGut(t, t.view().game, host());
  const e = state.entering; if (!e || !g.map) return;
  if (g.map.label !== e.label) return;
  { const real = realMap(t); if (real && (real.w !== g.map.w || real.h !== g.map.h)) return; }   // two places of the same name in a row: what is on the table is still the one before, and a scene laid out by its size loses whoever stands outside the new one
  if (!putIn(t, g, e) && e.n < TRIES) return;   // a square lost to somebody else is no reason to stay outside: they were left out for good, and with nobody in no scene began
  g = t.view().game;
  if (e.placed) {   // PD-450: the party stands: hide what the scene holds, and off they go
    if (g.rest && g.rest.rows.some(r => r.st === 'ask') && Date.now() - e.placed < 4000) return; if (g.rest) t.submit('g/rest', { stop: true });
    state.entering = null; if (!Object.keys(g.pos).some(k => k[0] === 'c')) return;
    if (e.back) { if (e.back.place === 'tavern') keepInn(t, g, host()); if (e.back.bodies.length) t.submit('g/bodies', { list: e.back.bodies }); if (e.back.refill) populate(t, g, host(), Math.random, { ...e.scene, trouble: BUSY[e.back.met ? 0 : Math.floor(Math.random() * BUSY.length)] }, true); startEncounter(t, t.view().game); if (e.back.quiet) t.submit('g/idle', { done: true }); t.emit('state'); return; }   // nothing new is laid out in a place they know
    if (e.scene.laid) { startEncounter(t, t.view().game); t.emit('state'); return; }   // MD-251: made by hand, with everything in it
    state.note = populate(t, g, host(), Math.random, e.scene); startEncounter(t, t.view().game); t.emit('state'); return;
  }
  if (e.scene) { e.placed = Date.now(); return; }
  state.entering = null; state.note = `The party enters ${e.label}.`; t.emit('state');
}
/** Monster autopilot: the DM's own choice when set; unset, it is on only while every character is played by a bot or a seat (nobody at the table is playing one), so a table with people playing leaves the monsters to the DM (run 4/5). */
export const autopilotOn = g => { let v = null; try { v = localStorage.getItem('md.table.automon'); } catch {} if (v === '0') return false; if (v === '1') return true; return !(g && Object.values(g.cards || {}).some(c => !c.away && !c.bot && !c.seat && !guestly(g, c))); };   // MD-129: a guest does not take the monsters away from the table
/** PD-359: how fast bots and autopilot monsters play, for the whole table. */
const paceBox = ($, t, g) => { const now = (g.mode && g.mode.pace) || 'normal'; return $('label', { class: 'row' }, 'Bot speed ', $('select', { 'aria-label': 'Bot speed', onchange: ev => pickMode(t, { pace: ev.target.value }) }, ...[['ludicrous', 'Ludicrous'], ['faster', 'Faster'], ['fast', 'Fast'], ['normal', 'Normal'], ['slow', 'Slow: easy to follow']].map(([v, l]) => $('option', Object.assign({ value: v }, v === now ? { selected: '' } : {}), l)))); };
const sightBox = ($, t) => $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Reveal by sight', onchange: ev => { setSight(ev.target.checked); t.emit('state'); } }, sightOn() ? { checked: '' } : {})), ' Reveal the map by line of sight');
const rowsSeen = new Set(); let rowsRoom = '';
/** Monsters whose tracker row was there and is gone, while the token still stands on the map (run 15, 004). A token that never had a row is the DM's own business. */
export function orphans(g, rows, room = '') {
  if (room !== rowsRoom) { rowsRoom = room; rowsSeen.clear(); } for (const r of rows) rowsSeen.add(r.name);
  return Object.keys(g.pos || {}).filter(k => k[0] === 'm' && rowsSeen.has(k.slice(2)) && !rows.some(r => r.name === k.slice(2)) && !(g.enc && g.enc.down && g.enc.down[k]));
}
/** One line for each, with the button that takes it off. */
const orphanRows = (t, g, $) => orphans(g, (((host() || {}).bag || {}).init || {}).rows || [], String((t.meta && t.meta.roomId) || '')).map(k => $('div', { class: 'prow fight', 'data-orphan': k }, $('div', { class: 'nm' }, `${k.slice(2)} is out of the tracker but still on the map.`), $('button', { class: 'small', onclick: () => t.submit('g/unplace', { key: k }) }, 'Take off the map')));
/** Set the scene (DM, no encounter yet): a checklist in graph order, with the buttons that fill each line. Start encounter is in the Now strip. */
export function renderScene({ table: t, g, $ }, extra = null) {
  let local = {}; try { local = loadLocal(t) || {}; } catch {}
  const list = sceneChecklist(g, local, sightOn()), by = Object.fromEntries(list.map(i => [i.id, i]));
  const chars = Object.values(g.cards).filter(c => !c.away), unplaced = chars.map(c => 'c:' + c.card.cid).filter(k => !g.pos[k]);
  const ways = local.entries || [], way = ways[state.way | 0] || ways[0];
  const placeParty = () => {   // PD-427: around the way in the DM chose; a map without one fills from the top left
    const taken = Object.values(g.pos), real = way && realMap(t), spots = real ? startSpots(real, unplaced, [way.x, way.y], taken) : [];
    if (spots.length) lightWayIn(t, g, spots);
    for (const sp of [...spots, ...entrySpots(g.map, unplaced.slice(spots.length), [...taken, ...spots])]) t.submit('g/place', sp);
  };
  const row = (item, ...extra) => $('div', { class: 'prow', 'data-scene': item.id }, $('span', { class: 'st', 'aria-hidden': 'true' }, item.ok ? '✓' : '○'), $('div', { class: 'nm' }, item.text), ...extra);
  const canPop = typeof (host() || {}).monsterPool === 'function', placed = chars.length - unplaced.length;
  return $('div', { class: 'card', 'data-key': 'enc', 'data-stage': 'scene' }, $('h2', {}, 'Set the scene'),
    row(by.map),
    row(by.party, unplaced.length && ways.length > 1 ? $('select', { 'aria-label': 'Party enters at', onchange: ev => { state.way = +ev.target.value; t.emit('state'); } }, ...ways.map((w, i) => $('option', Object.assign({ value: i }, w === way ? { selected: '' } : {}), w.name))) : null,
      unplaced.length ? $('button', { class: 'small', title: way ? `Put every unplaced character at ${way.name}` : 'Put every unplaced character on the first open cells', onclick: placeParty }, 'Place party') : null),
    row(by.populate, canPop ? $('button', Object.assign({ class: 'small', title: placed ? '' : 'Place someone first', onclick: () => { const n = populate(t, g, host()); try { window.__pdMapNote && window.__pdMapNote(n); } catch {} state.note = n; t.emit('state'); } }, placed ? {} : { disabled: '' }), by.populate.ok ? 'Populate again' : 'Populate scene') : null),
    ...[...(g.loot || []).map(l => [l, false]), ...(local.loot || []).map(l => [l, true])].filter(([l]) => l.kind === 'npc').map(([l, hid]) => $('div', { class: 'prow fight', 'data-captive': l.id }, $('div', { class: 'nm' }, `Captive: ${l.label}${hid ? ', still hidden' : ''}`, $('div', { class: 'st' }, vitalWords(vitals(l))), l.about ? $('div', { class: 'muted' }, l.about) : null, secretLine(t, l, $)),
      $('select', { 'aria-label': `How ${l.label} is found`, onchange: ev => { const v = ev.target.value; ev.target.value = ''; if (!v) return; if (hid) setHiddenCaptive(t, l.id, v); else t.submit('g/capt', { id: l.id, state: v }); t.emit('state'); } }, $('option', { value: '' }, 'Found as…'), ...FOUND_AS.map(([id, words, hp]) => $('option', { value: id }, `${words[0].toUpperCase() + words.slice(1)}: ${hp(vitals(l).hp.max)} HP`))))),
    ...orphanRows(t, g, $),
    $('div', { class: 'prow' }, sightBox($, t)),
    row(by.rules),
    $('p', { class: 'muted' }, 'Players already see what you have revealed. Start encounter (above) opens free movement; a visible monster starts initiative.'),
    state.note ? $('p', { class: 'muted', role: 'status' }, state.note) : null, extra);
}

export function renderEnc({ table: t, g, me, isDM, $, open = true }) {   // open: its sheet is on screen; else nobody sees it and it is not built (MD-160)
  const e = g.enc;
  if (!g.map) return null;
  if (e) state.note = '';   // what Populate hid is old news once the encounter has run (run 14, 039)
  if (e && !open) return null;
  if (!e) return isDM ? renderScene({ table: t, g, $ }, null) : null;   // what happened is in the log under the board (PD-459)
  const who = k => nameOf(g, k), pic = (k, name) => withIcon($, ((entryOf(g, k) || [])[1] || { card: {} }).card.cls, isGone(g, k), name);   // PD-443
  const mineTok = Object.keys(g.pos).filter(k => k[0] === 'c' && (isDM || mineKey(g, me, k))), near = l => mineTok.find(k => Math.max(Math.abs(g.pos[k].x - l.x), Math.abs(g.pos[k].y - l.y)) <= (g.pos[k].sz || 1));
  const openLook = l => (g.exams || []).some(x => x.item === l.id);
  const freeBtn = (l, k) => { const r = lootDo(t, g, l, k, me, isDM); return $('button', Object.assign({ class: 'small', title: r.title, onclick: r.run }, r.why ? { disabled: '' } : {}), r.label); };
  const handsFull = k => { const pd = host(); return !!pd && !!pd.handsOf && k[0] === 'c' && handsFor(g, k, pd).now < 1; };   // carrying someone takes a hand (run 9); a sheet on another device is not known here
  const sip = k => {   // a healing potion between fights (run 11): only on the device that holds the sheet, and only when hurt
    const pd = host(), cid = k.slice(2), find = () => pd && ((pd.bag || {}).characters || []).find(c => c.id === cid), ch = find(), hp = () => { const c = find(); return c.hp.cur ?? c.hp.max; };   // looked up each time: using an item replaces the record
    if (!ch || !ch.hp || !mineTok.includes(k) || isOut(g, k) || !pd.hasPotion || !pd.hasPotion(cid) || hp() >= ch.hp.max) return null;
    return $('button', { class: 'small', 'data-sip': k, onclick: () => askFirst(t, { type: 'aid', key: k, text: `${who(k)}: drink a potion` }, () => { const was = hp(); if ((pd.drinkPotion(cid) || {}).ok) t.submit('g/eact', { key: k, act: 'action', did: 'potion', n: Math.max(0, hp() - was) }); t.emit('state'); }) }, 'Drink potion');
  };
  const give = to => {   // a potion for a hurt companion beside you, between fights (run 14, 016)
    const pd = host(), hp = hpOf(g, to, pd, me, isDM); if (!pd || !pd.hasPotion || !pd.giveAwayPotion || !hp || hp.cur >= hp.max || ((g.dying || {})[to] || {}).st === 'dead') return null;
    const p = g.pos[to], from = mineTok.find(k => { const q = g.pos[k]; return k !== to && !isOut(g, k) && ((pd.bag || {}).characters || []).some(c => c.id === k.slice(2)) && pd.hasPotion(k.slice(2)) && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1; }); if (!from) return null;
    const say = (text, ev) => isDM ? t.submit('g/elog', { text, ...(ev !== undefined ? { ev } : {}) }) : t.submit('g/roll', { roll: { label: text.slice(0, 120), notation: 'bot', total: 0, faces: [], detail: text.slice(0, 120) } });
    return $('button', { class: 'small', 'data-give': to, title: `From ${who(from)}, who is next to them`, onclick: () => askFirst(t, { type: 'aid', key: from, text: `${who(from)}: give ${who(to)} a potion` }, () => { const gave = pd.giveAwayPotion(from.slice(2)) || {}; if (!gave.ok) return; const n = rollDice(gave.dice || '2d4+2'); healNow(t, t.view().game, from, to, n, pd, `${who(from)} gives ${who(to)} a healing potion`, ` (${n} HP)`, say, isDM); t.emit('state'); }) }, `Potion from ${who(from)}`);
  };
  const lay = to => {   // MD-28: Lay on Hands between fights, from whoever is next to them (or for oneself)
    const pd = host(), hp = hpOf(g, to, pd, me, isDM); if (e.phase !== 'free' || !pd || !pd.powersOf || !hp || hp.cur >= hp.max || ((g.dying || {})[to] || {}).st === 'dead') return null;
    let p = null; const from = mineTok.find(k => { p = k[0] === 'c' && !isOut(g, k) && pd.powersOf(k.slice(2)).find(x => x.kind === 'touch'); return p && !powerWhy(g, k, p) && powerTargets(g, k, p).some(x => x.k === to); }); if (!from) return null;
    const n = Math.min(p.left, hp.max - Math.max(0, hp.cur)), say = (text, ev) => t.submit('g/elog', { key: from, text, ...(ev !== undefined ? { ev } : {}) });
    return $('button', { class: 'small', 'data-lay': to, onclick: () => usePower({ t, key: from, p, on: to, n, pd, isDM, say }) }, `${p.name}${from === to ? '' : ` from ${who(from)}`} (${n} HP)`);
  };
  const mend = to => {   // MD-140: the same for a Heal: two actions' worth from where the healer stands, there is time enough
    const pd = host(), hp = hpOf(g, to, pd, me, isDM); if (e.phase !== 'free' || !pd || !pd.powersOf || !hp || hp.cur >= hp.max || ((g.dying || {})[to] || {}).st === 'dead') return null;
    let p = null; const from = mineTok.find(k => { p = k[0] === 'c' && !isOut(g, k) && pd.powersOf(k.slice(2)).find(x => x.kind === 'mend'); return p && !powerWhy(g, k, p) && mendTargets(g, k, p, p.ways[1], pd).some(x => x.k === to); }); if (!from) return null;
    const say = (text, ev) => t.submit('g/elog', { key: from, text, ...(ev !== undefined ? { ev } : {}) });
    return $('button', { class: 'small', 'data-mend': to, onclick: () => usePower({ t, key: from, p, on: to, acts: 2, pd, isDM, say }) }, `${p.name}${from === to ? '' : ` from ${who(from)}`} (${p.ways[1].dice}, ${p.left} left)`);
  };
  const guide = to => {   // MD-50: Guidance between fights, for the next check, from whoever is next to them
    const pd = host(); if (e.phase !== 'free' || !pd || !pd.spellsOf || isOut(g, to) || spellsOn(g, to).guidance) return null;
    let s = null; const from = mineTok.find(k => { s = k[0] === 'c' && !isOut(g, k) && (pd.spellsOf(k.slice(2)) || []).find(x => x.boon === 'guidance'); return s && !s.ends && spellTargets(g, k, s).some(x => x.k === to); }); if (!from) return null;
    return $('button', { class: 'small', 'data-guide': to, title: 'A d4 more on the next ability check', onclick: () => askFirst(t, { type: 'aid', key: from, text: `${who(from)}: ${s.name} on ${who(to)}` }, () => { if ((pd.castNow(from.slice(2), s.id) || {}).ok) t.submit('g/boon', { key: from, name: 'guidance', on: [to] }); t.emit('state'); }) }, `Guidance${from === to ? '' : ` from ${who(from)}`}`);
  };
  const allyRows = e.phase !== 'combat' ? [] : Object.entries(g.npcs || {}).map(([nk, n]) => {   // rescued captives while the fight goes on (PD-363)
    const act = e.order[e.turn], out = !!e.down[nk], mineAct = mineTok.includes(act), next = !n.by && g.pos[nk] && mineAct && Math.max(Math.abs(g.pos[act].x - g.pos[nk].x), Math.abs(g.pos[act].y - g.pos[nk].y)) <= (g.pos[act].sz || 1);
    const b = (label, op, d) => $('button', { class: 'small', onclick: () => t.submit(op, d) }, label);
    return $('div', { class: 'prow', 'data-ally': nk }, $('div', { class: 'nm' }, $('div', {}, `Ally: ${nk.slice(2)}`), $('div', { class: 'st' }, n.by ? `carried by ${who(n.by)}, at half speed` : out ? vitalWords(n) : `${n.mode === 'fight' ? 'fighting' : 'making for safety'} · ${n.hp.cur}/${n.hp.max} HP`)),
      $('div', { class: 'row' }, n.by ? (n.by === act && mineAct ? b('Put down', 'g/carry', { key: nk, by: null }) : null) : out && next ? (handsFull(act) ? $('span', { class: 'st' }, 'To carry: free a hand first') : b('Carry', 'g/carry', { key: nk, by: act })) : null,
        isDM && out && !isDead(n) ? b('Wakes up', 'g/npc', { key: nk, wake: true }) : null, isDM && !out ? b(n.mode === 'fight' ? 'Send to safety' : 'Let them fight', 'g/npc', { key: nk, mode: n.mode === 'fight' ? 'flee' : 'fight' }) : null));
  });
  const lootRows = (g.loot || []).map(l => { const k = near(l); return $('div', { class: 'prow fight', 'data-loot': l.id }, $('div', { class: 'nm' }, `${l.kind === 'npc' ? 'Captive' : 'Reward'}: ${l.label}`, l.fact ? $('div', { class: 'st' }, l.fact) : l.known ? $('div', { class: 'st' }, 'looked over') : l.kind === 'npc' ? $('div', { class: 'st' }, 'not looked over yet') : null,
    l.kind === 'npc' && (isDM || vitals(l).hp.cur < 1) ? $('div', { class: 'st', 'data-vitals': '' }, vitalWords(vitals(l))) : null, l.about ? $('div', { class: 'muted' }, l.about) : null, isDM ? secretLine(t, l, $) : null, isDM && l.chest ? chestLine(t, l, $) : null),
    k ? $('div', { class: 'row' }, !openLook(l) ? $('button', { class: 'small', onclick: () => t.submit('g/exam', { id: l.id, key: k }) }, l.known ? 'Look closer' : 'Examine') : null, isDead(l) ? null : freeBtn(l, k)) : $('span', { class: 'st' }, 'not within reach')); });
  const bodyRows = openBodies(g).map(b => { const k = mineTok.find(x => searchWhy(g, b, x) !== null); if (!k) return null; const r = searchDo(t, g, b, k, isDM);   // PD-469
    return $('div', { class: 'prow fight', 'data-body': b.id }, $('div', { class: 'nm' }, `Body: ${b.key.slice(2)}`), $('div', { class: 'row' }, $('button', Object.assign({ class: 'small', title: r.title, onclick: r.run }, r.why ? { disabled: '' } : {}), 'Search the body'))); }).filter(Boolean);
  const featRows = openFeats(g).map(f => { const k = mineTok.find(x => lookWhy(g, f, x) !== null); if (!k) return null; const r = lookDo(t, g, f, k, isDM);   // MD-24
    return $('div', { class: 'prow fight', 'data-featrow': f.id }, $('div', { class: 'nm' }, capFirst(f.name)), $('div', { class: 'row' }, $('button', Object.assign({ class: 'small', title: r.title, onclick: r.run }, r.why ? { disabled: '' } : {}), lookVerb(f)))); }).filter(Boolean);
  const foundRows = (g.found || []).slice(-4).map(f => $('div', { class: 'st' }, `${f.by || 'Someone'} ${f.kind === 'npc' ? 'freed' : 'took'} ${f.label}`));
  if (isDM) foundRows.push(...untold(t, g).map(p => $('div', { class: 'prow fight', 'data-untold': p.id }, $('div', { class: 'nm' }, `${p.name} has something to say`, $('div', { class: 'muted' }, `Only you know: wants ${p.wants}. Knows: “${p.text}”`)),   // MD-25
    $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => { tellUntold(t, p); t.emit('state'); } }, 'Tell the party'), $('button', { class: 'small', onclick: () => { tellUntold(t, p, true); t.emit('state'); } }, 'Keep it back')))));
  const takeOver = k => {   // PD-452: watching, one tap makes a character yours and one gives it back; it counts from their next step
    const c = isDM && k[0] === 'c' && Object.values(g.cards).find(x => !x.away && x.seat && 'c:' + x.card.cid === k); if (!c || isGone(g, k)) return null;
    return $('button', { class: 'small', 'data-takeover': k, title: c.bot ? 'You play this character from their next step' : 'A bot plays this character again', onclick: () => t.submit('g/autoplay', { cid: k.slice(2), on: !c.bot }) }, c.bot ? 'Take over' : 'Give back'); };
  const kids = [$('div', { class: 'between' }, $('h2', {}, e.phase === 'combat' ? `Round ${e.round}` : 'Encounter'), $('span', { class: 'badge' }, e.phase === 'free' ? 'free movement' : e.phase === 'rolling' ? 'rolling initiative' : 'combat'))];
  if (e.phase === 'free') {
    kids.push($('p', { class: 'muted' }, e.queue.length ? 'Queued moves, oldest first:' : `Move your token on the board; ${g.allow && ruleOf(g, 'move') !== 'wait' ? 'it goes unless the DM stops it' : 'the DM releases each move'}. Bots move by themselves.`));
    for (const q of e.queue) kids.push($('div', { class: 'prow' }, $('div', { class: 'nm' }, `${who(q.key)} to ${q.path[q.path.length - 1].x},${q.path[q.path.length - 1].y}`),
      isDM ? $('button', { class: 'small', onclick: () => t.submit('g/unqueue', { id: q.id }) }, 'Retract') : null));   // a player retracts from the Now strip
    for (const k of Object.keys(g.pos).filter(x => x[0] === 'c')) { const [hpb, hpe] = hpControl({ table: t, g, me, isDM, pd: host(), $ }, k); if (hpb) kids.push($('div', { class: 'prow' }, $('div', { class: 'nm' }, pic(k, who(k))), sip(k), give(k), lay(k), mend(k), guide(k), takeOver(k), hpb)); if (hpe) kids.push(hpe); }   // HP from the table (PD-357)
    if (isDM) kids.push(askCheck({ t, g, $ }));
    if (isDM) kids.push($('div', { class: 'row' }, $('button', { class: 'small', onclick: () => endEncounter(t, g) }, 'End encounter')));   // Next move is in the Now strip
  } else if (e.phase === 'rolling') {
    kids.push($('p', { class: 'muted' }, isDM ? 'Rolling initiative for the party and the monsters in view…' : 'The DM is rolling initiative.'));
  } else {
    const act = e.order[e.turn], mine = isDM || mineKey(g, me, act), u = e.acts[act] || {};
    for (const k of e.order) { const [hpb, hpe] = hpControl({ table: t, g, me, isDM, pd: host(), $ }, k); const bar = hpBar(hpOf(g, k, host(), me, isDM));
      kids.push($('div', { class: 'prow fight' + (k === act && !isLost(e, k) ? ' act' : '') + (e.down[k] ? ' away' : ''), ...(bar ? { 'data-bar': bar.tone, style: `--hpf:${bar.pct}%` } : {}) }, $('div', { class: 'nm' }, k[0] === 'c' ? pic(k, sheetName($, k.slice(2), who(k))) : who(k), isLost(e, k) && !e.down[k] ? $('span', { class: 'chip', 'data-lost': '' }, 'out of sight') : null, ...stanceWords(g, k).map(w => $('span', { class: 'chip', 'data-stance': '' }, w))), $('span', { class: 'st' }, String(e.init[k])), hpb,
      takeOver(k),
      isDM && !e.down[k] && !(g.dying && g.dying[k]) ? condPick({ t, g, $ }, k) : null,
      isDM && !e.down[k] ? $('button', { class: 'small', onclick: () => { const r = k[0] === 'm' && (((host() || {}).bag || {}).init || {}).rows, row = (r || []).find(x => x.name === k.slice(2)); t.submit('g/down', { key: k, ...(row && row.hp && row.hp.cur > 0 ? { fled: true } : {}) }); } }, k[0] === 'm' ? 'Down / fled' : 'Down') : null)); if (hpe) kids.push(hpe); }
    if (isDM) { const hid = lurkers(g); if (hid.length) kids.push($('p', { class: 'muted', 'data-lurkers': '' }, 'Only you see these. They hear the party and take their turns unseen:'), ...hid.map(x => $('div', { class: 'prow fight' }, $('div', { class: 'nm' }, x.key.slice(2), $('span', { class: 'chip' }, 'hidden')), x.acted >= e.round ? $('span', { class: 'st' }, 'has acted this round') : null, $('span', { class: 'st' }, String(x.total))))); }   // P20-1 a
    const stripHas = new Set(nowState(g, me, { isDM, autoMon: autopilotOn(g) }).actions.map(a => a.id));   // the Now strip owns the buttons it offers; the card keeps only the DM's override for a seat the strip does not play
    if (stripHas.has('end-turn')) { /* in the Now strip */ } else if (mine) kids.push($('div', { class: 'row' }, $('button', { class: 'small', disabled: u.action ? '' : null, onclick: () => t.submit('g/eact', { key: act, act: 'action' }) }, u.action ? 'Action used' : 'Use action'),
      $('button', { class: 'small', disabled: u.bonus ? '' : null, onclick: () => t.submit('g/eact', { key: act, act: 'bonus' }) }, u.bonus ? 'Bonus used' : 'Use bonus action'), $('button', { onclick: () => t.submit('g/endturn', {hand: true}) }, 'End turn')));
    else kids.push($('p', { class: 'muted' }, `${who(act)} is up.`));
    if (isDM) {
      kids.push($('button', { class: 'small', onclick: () => endEncounter(t, g) }, 'End encounter'));
    }
  }
  if (e.phase === 'free' && e.report) kids.push($('p', { class: 'muted', role: 'status' }, `Encounter over after ${e.report.rounds} round${e.report.rounds === 1 ? '' : 's'}: ${e.report.foes.join(', ')} down or fled${e.report.party ? `; ${e.report.party} of the party fell` : ''}.`));
  if (isDM) kids.push(...orphanRows(t, g, $));
  kids.push(...allyRows, ...lootRows, ...bodyRows, ...featRows, ...foundRows);
  if (isDM) kids.push(...nextMapRow({ t, g, $ }));
  return $('div', { class: 'card', 'data-key': 'enc' }, ...kids);
}

/** The DM's way on to another map: in the fight list, and in Wrap up (PD-465). */
export function nextMapRow({ t, g, $ }) {
  const out = [];
  const saved = (host() && host().savedMaps) ? host().savedMaps() : [], pick = v => v.startsWith('sample:') ? (m => m && (x => ({ name: x.label, ...x }))({ ...sampleExport(m), start: m.start }))(SAMPLES.find(x => 'sample:' + x.id === v)) : saved.find(x => x.id === v);   // the built-in samples are always there to go to (run 7, verdict 030)
    const opt = (v, n) => $('option', { value: v }, n), sel = $('select', { 'aria-label': 'Next map', 'data-keep': 'nextmap' }, opt('', 'Move the party to…'), saved.length ? $('optgroup', { label: 'Your maps' }, ...saved.map(x => opt(x.id, x.name))) : null, ...CATEGORIES.map(c => $('optgroup', { label: c }, ...SAMPLES.filter(x => x.category === c).map(x => opt('sample:' + x.id, x.name)))));   // PD-453
    out.push($('div', { class: 'row' }, sel, $('button', { class: 'small', onclick: () => { const r = pick(sel.value), left = (g.loot || []).filter(l => l.kind === 'npc' && !isDead(l)), tag = left.map(l => l.id).join() + sel.value; if (r && left.length && state.leaving !== tag) { state.leaving = tag; t.emit('state'); return; } state.leaving = ''; if (r) undoPoint(t, 'map', 'new map'); const smp = sel.value.startsWith('sample:'); sel.value = ''; if (r && smp) setSight(true);   /* a sample map starts dark (PD-339) */ if (r) enterMap(t, g, r); } }, 'Go')),
      state.leaving && (g.loot || []).some(l => l.kind === 'npc') ? $('p', { class: 'muted', role: 'status', 'data-left-behind': '' }, `${g.loot.filter(l => l.kind === 'npc').map(l => l.label).join(', ')} would be left behind. Tap Go again to move on.`) : null, $('button', { class: 'small', onclick: () => { undoPoint(t, 'map', 'leave the map'); dropRows(mapMonsters(t, g)); t.submit('g/leave', {}); } }, 'Leave to no map'));
  return out;
}

/** PD-460: the rules of play in a running encounter, for the Settings sheet. */
export function encRules({ table: t, g, $ }) {
  const auto = autopilotOn(g);
  return [g.enc.phase === 'combat' ? $('label', { class: 'row autopilot' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Monster autopilot', onchange: ev => { try { localStorage.setItem('md.table.automon', ev.target.checked ? '1' : '0'); } catch {} t.emit('state'); } }, auto ? { checked: '' } : {})), $('span', {}, 'Monster autopilot (close in, keep range if archers, retreat when hurt)')) : null,
    paceBox($, t, g), viewBox({ t, g, $ }), sightBox($, t)].filter(Boolean);
}

/** Damage or healing waiting for the characters on this device: one tap applies it to the sheet. */
/** A bot's heal or damage that the DM's device puts on the sheet by itself (botrun.js): no question. */
const selfTaken = (g, pd, f) => { const c = ['heal', 'damage'].includes(f.kind) && Object.values(g.cards || {}).find(x => 'c:' + x.card.cid === f.key); return !!c && !!c.bot && !!c.seat && !!((pd && pd.bag && pd.bag.characters) || []).some(x => x.id === c.card.cid); };
/** MD-129: damage and healing on a guest's character: nobody has to tap it. Its own device takes it (takeHits), or the bots do once they have it back. */
const guestHit = (g, f) => ['heal', 'damage'].includes(f.kind) && Object.values(g.cards || {}).some(c => !c.away && 'c:' + c.card.cid === f.key && guestly(g, c));
const taken = new Set();
/** On a guest's device, every tick. */
export function takeHits(t, g, me, pd) {
  for (const f of g.fx || []) {
    const cid = String(f.key || '').slice(2); if (taken.has(f.id) || !guestHit(g, f) || !mineKey(g, me, f.key) || !((pd && pd.bag && pd.bag.characters) || []).some(c => c.id === cid)) continue;
    taken.add(f.id); takeHit(t, pd, f);
  }
}
function takeHit(t, pd, f) { let r; try { r = pd.charOps.hp(f.key.slice(2), f.kind, f.n); pd.save(); } catch {} t.submit('g/fxdone', { id: f.id }); concHit(t, f.key, r); }
export function renderFx({ table: t, g, me, isDM, pd, $ }) {
  const mine = (g.fx || []).filter(f => f.kind !== 'item' && (f.kind === 'xp' || f.kind === 'rest' ? mineKey(g, me, f.key) : !guestHit(g, f) && ((isDM && !selfTaken(g, pd, f)) || mineKey(g, me, f.key)))); if (!mine.length) return null;   // XP is for the person holding the sheet (the DM's own seats take it by themselves)
  const name = k => nameOf(g, k);
  return $('div', { class: 'card', 'data-pending': '', 'data-key': 'fx', 'data-split': '' }, $('h2', {}, 'For your character'), ...mine.map(f => f.kind === 'rest' ? $('div', { class: 'prow', 'data-rest-prompt': f.rid, 'data-qk': 'fx:' + f.id, 'data-nonstop': '' }, $('div', { class: 'nm' }, f.label || 'Take a rest now?'),
    $('button', { class: 'small primary', onclick: () => takeRest(t, pd, f.rid, f.key.slice(2), f.rk) }, `Take ${restName(g, f.rk)}`),
    $('button', { class: 'small', onclick: () => t.submit('g/restans', { id: f.rid, cid: f.key.slice(2), ok: false }) }, 'Not now')) : $('div', { class: 'prow', 'data-qk': 'fx:' + f.id, ...(f.kind === 'xp' ? { 'data-nonstop': '' } : {}) }, $('div', { class: 'nm' }, f.label || `${name(f.key)}: ${f.kind} ${f.n}`),
    mineKey(g, me, f.key) ? $('button', { class: 'small', onclick: () => {
      if (f.kind === 'xp') { if (t.submit('g/fxdone', { id: f.id })) { takeXp(pd, f); } return; }   // the op first: a second tap or a stale prompt is refused and adds nothing
      takeHit(t, pd, f); } }, f.kind === 'xp' ? f.to ? 'Take the XP' : `Take ${f.n} XP` : f.kind === 'heal' ? `Heal ${f.n}` : `Take ${f.n}`) : null,
    $('button', { class: 'small', onclick: () => t.submit('g/fxdone', { id: f.id }) }, 'Dismiss'))));
}

/** The same line several times in a row is told once, with how often. */
export const tellTimes = msgs => msgs.reduce((out, m) => { const o = out[out.length - 1]; if (o && o.m === m) o.n++; else out.push({ m, n: 1 }); return out; }, []).map(({ m, n }) => n > 1 ? `${m} (${n} times)` : m);
/** PD-346: doors next to my characters (open, close, try the lock) and a search for secret doors; the DM's device settles each request. */
/** PD-469: searching body `b` as `k`: {label, why, title, run}. */
export function searchDo(t, g, b, k, isDM) {
  const no = searchWhy(g, b, k), why = no === null ? 'Out of reach' : no || offWhy(g, 'object', isDM), pay = g.enc && g.enc.phase === 'combat' && bodyRule(g) !== 'free';
  return { label: pay ? 'Search (action)' : 'Search', why, title: why || (pay ? 'Uses the action' : ''), run: () => askFirst(t, { type: 'object', key: k, text: `${nameOf(g, k)}: search the body of ${b.key.slice(2)}` }, () => { undoPoint(t, 'loot', 'search', k); t.submit('g/search', { id: b.id, key: k }); }) };
}
/** What only the DM knows about a captive (MD-25); nothing at a table where they tell it by themselves, or it would be told twice. */
function chestLine(t, l, $) { const c = speakUp(t) ? null : chestOf(t, l.id); return c ? $('div', { class: 'muted', 'data-secret': '' }, `Only you know: ${c.mimic ? 'it is a mimic, and holds' : 'it holds'} ${c.holds || 'nothing'}.`) : null; }
function secretLine(t, l, $) { const s = speakUp(t) ? null : secretsOf(t, l); return s ? $('div', { class: 'muted', 'data-secret': '' }, `Only you know: wants ${s.wants}. Knows: “${s.text}”`) : null; }
/** MD-24: looking `f` over as `k`: {why, title, run}. The roll is made here, where the sheet is. */
export function lookDo(t, g, f, k, isDM) {
  const no = lookWhy(g, f, k), why = no === null ? (f.by || {})[k] !== undefined ? lookDone(f) : 'Not now' : no || offWhy(g, 'object', isDM), pay = g.enc && g.enc.phase === 'combat';
  return { why, title: why || (pay ? 'Uses the action' : ''), run: () => askFirst(t, { type: 'object', key: k, text: `${nameOf(g, k)}: ${lookWords(f).replace(/^./, c => c.toLowerCase())}` }, () => ownCheck(t, (host() || {}).bag, k, lookSkill(g, f), capFirst(lookSkill(g, f)), r => handCheck(t, { op: 'g/featlook', base: { id: f.id, key: k, ...alOf(f, k, host()) }, key: k, r, label: `${capFirst(lookSkill(g, f))}` }))) };
}
/** Taking a reward, or freeing a captive, as `k` who stands next to it: {label, why, title, run}. In a fight a captive is freed on the turn of one next to them, with the action (PD-363). */
export function lootDo(t, g, l, k, me, isDM) {
  const e = g.enc, mineTok = Object.keys(g.pos).filter(x => x[0] === 'c' && (isDM || mineKey(g, me, x)));
  const fight = !!e && e.phase === 'combat' && l.kind === 'npc', act = fight && e.order[e.turn], by = fight ? (mineTok.includes(act) && Math.max(Math.abs(g.pos[act].x - l.x), Math.abs(g.pos[act].y - l.y)) <= (g.pos[act].sz || 1) ? act : null) : k;
  const spent = by && fight && (e.acts[by] || {}).action, why = fight && !by ? 'On the turn of a character next to them' : spent ? 'The action is already used' : offWhy(g, 'object', isDM);
  return { label: l.kind === 'npc' ? (fight ? 'Free (action)' : 'Free') : l.chest ? 'Open' : 'Take', why, title: why || (fight ? 'Uses the action' : ''), run: () => askFirst(t, { type: 'object', key: by, text: `${nameOf(g, by)}: ${l.kind === 'npc' ? 'free' : l.chest ? 'open' : 'take'} ${l.label}` }, () => t.submit('g/take', { id: l.id, key: by })) };
}
/** Opening, shutting or picking the door at x,y as `k` who stands next to it: {act, why, run}, or null when there is no door there. */
export function doorDo(t, g, k, x, y, isDM) {
  const kind = g.map.cells[y * g.map.w + x], act = kind === 'D' ? 'open' : kind === 'O' ? 'close' : kind === 'L' ? 'unlock' : null; if (!act) return null;
  const off = offWhy(g, 'object', isDM), sent = (g.dreq || []).some(r => r.key === k && r.act === act && r.x === x && r.y === y);
  const blocked = act === 'close' && Object.values(g.pos).some(q => x >= q.x && x < q.x + (q.sz || 1) && y >= q.y && y < q.y + (q.sz || 1));   // someone stands in the doorway: it cannot be shut
  const ring = act === 'unlock' && keyFor(g), noAct = act === 'unlock' && !ring && g.enc && g.enc.phase === 'combat' && (activeKey(g) !== k || !!(g.enc.acts[k] || {}).action);
  return { act, blocked, why: blocked ? 'Someone is standing in the doorway' : noAct ? 'Picking a lock takes your action, on your turn' : off || (sent ? 'Asked: waiting for the DM\'s device' : ''),
    run: () => askFirst(t, { type: 'object', key: k, text: `${nameOf(g, k)}: ${act} the door at ${x},${y}` }, () => act === 'unlock' ? pickLock(t, k, { x, y }, lockBonus((host() || {}).bag, k)) : t.submit('g/dreq', { key: k, act, x, y })) };
}
export function renderDoors({ table: t, g, me, isDM, $ }) {
  if (!g.map) return null;
  const toks = Object.keys(g.pos).filter(k => k[0] === 'c' && !isOut(g, k) && (isDM || mineKey(g, me, k))), rows = [], pending = new Set((g.dreq || []).map(r => r.key + r.act + r.x + r.y));
  for (const k of toks) {
    const p = g.pos[k], who = nameOf(g, k);
    for (let y = p.y - 1; y <= p.y + (p.sz || 1); y++) for (let x = p.x - 1; x <= p.x + (p.sz || 1); x++) {
      if (x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) continue;
      const r = doorDo(t, g, k, x, y, isDM); if (!r) continue; const kind = g.map.cells[y * g.map.w + x];
      rows.push($('div', { class: 'prow' }, $('div', { class: 'nm' }, `${who}: ${kind === 'D' ? 'closed door' : kind === 'O' ? 'open door' : 'locked door'} at ${x},${y}`),
        $('button', { class: 'small', disabled: r.why ? '' : null, title: r.why || null, onclick: r.run }, r.act === 'open' ? 'Open' : r.act === 'close' ? (r.blocked ? 'Close (occupied)' : 'Close') : keyFor(g) ? `Use ${keyName(keyFor(g))}` : 'Try the lock')));
    }
  }
  const search = toks.length ? $('div', { class: 'row' }, ...toks.map(k => $('button', { class: 'small', disabled: pending.has(k + 'search' + g.pos[k].x + g.pos[k].y) ? '' : null, onclick: () => handCheck(t, { op: 'g/dreq', base: { key: k, act: 'search' }, key: k, label: 'the search' }) }, toks.length > 1 ? `${nameOf(g, k)} searches` : 'Search for secret doors'))) : null;
  if (!rows.length && !search) return null;   // what a door did is told in the log (PD-459)
  return $('div', { class: 'card', 'data-key': 'doors' }, $('h2', {}, 'Doors'), ...rows, search);
}
