/* MD-35: carrying out the lines of chain.js in Manual, with the functions the automations call. Nothing here has rules of its own, and every op refuses a second time, so nothing lands twice. */
import { savedAs } from './burst.js';
import { chainOf, isOpen } from './chain.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { host } from './host.js';
import { hpOf } from './hppane.js';
import { isAlly } from './npc.js';
import { isMonsterKey } from './encounter.js';
import { rollSaveFor, applyHit, saySave } from './castrun.js';
import { soakOf, boostSave } from './powers.js';
import { openBursts, layBurst } from './burstpane.js';
import { sendResult } from './botrun.js';
import { answerConc, rollConc, spellOn } from './concpane.js';
import { foeXp } from './xppane.js';
import { undoPoint } from './undo.js';
import { manual } from './decide.js';
import { cleanAllow } from './allow.js';
import { isMine } from './owners.js';

/** Is this character's sheet on the DM's device? */
function isLocal(t, g, k) {
  if (k[0] !== 'c') return true;
  const e = Object.entries(g.cards || {}).find(([, c]) => !c.away && 'c:' + c.card.cid === k);
  return !e || !!e[1].seat || isMine(g, t.view().me, e[1]);
}
const xpOf = (g, pd) => { let pool = []; try { pool = pd.monsterPool(); } catch {} return foeXp(g.award.foes, pool, g); };
/** The list as the DM's device sees it; [] anywhere else. */
export function linesOf(t) {
  const v = t.view(), g = v.game, me = v.me; if (!g || me !== (g.dm || v.host)) return [];
  const pd = host() || {}, chars = (pd.bag && pd.bag.characters) || [], hp = {}, conc = {};
  // someone off the map may still have a save to make
  for (const k of new Set([...Object.keys(g.pos || {}), ...(g.conc || []).map(c => c.key)])) { const h = hpOf(g, k, pd, me, true); if (h) hp[k] = h.cur; if (k[0] === 'c' && isLocal(t, g, k)) { const s = spellOn(chars.find(c => c.id === k.slice(2))); if (s) conc[k] = s; } }
  const takes = (k, n, type) => { if (!pd.damageFor || k[0] === 'n') return n; const r = pd.damageFor(isMonsterKey(k) ? { monster: k.slice(2).replace(/\s+\d+$/, '') } : soakOf(g, k), n, type, {}); return r ? r.applied : n; };
  return chainOf(g, { hp, conc, takes, xp: g.award ? xpOf(g, pd) : null, bursts: openBursts(t), local: k => isLocal(t, g, k) });
}
/** In Manual, does a line still wait? Bots and monsters do not go on meanwhile (decide.js waits). */
export const chainOpen = t => linesOf(t).some(isOpen);

const failed = new Set();
export const couldNot = id => failed.has(id);
function hit(t, areaId, k) {
  const pd = host(), x = (t.view().game.tpl || []).find(y => y.id === areaId); if (!x) return false;
  if (!t.submit('g/tplhit', { id: x.id, key: k })) return false;
  if (t.view().game.pos[k]) applyHit(t, t.view().game, x, k, x.n, pd);
  return true;
}
/** A line that does nothing (saved, and no damage for it) has nothing to decide. */
function closeZero(t) { for (const l of linesOf(t)) if (l.kind === 'hit' && l.state === 'due' && l.zero) hit(t, ...l.id.slice(4).split('|')); }

/** Do one line: the dice are rolled here, or `n` is what was rolled at the table (for XP, the total). False when nothing was done. */
export async function applyLine(t, id, n) {
  const l = linesOf(t).find(x => x.id === id); if (!l || !isOpen(l)) return false;
  const g = t.view().game, pd = host(); failed.delete(id);
  const no = () => { failed.add(id); t.emit('state'); return false; };
  let done = false;
  if (l.kind === 'res') { const r = (g.res || []).find(x => 'res:' + x.id === id); done = !!r && sendResult(t, r, {}, pd, true) !== false; }
  else if (l.kind === 'burst') done = layBurst(t, id.slice(6));
  else if (l.kind === 'hit') done = hit(t, ...id.slice(4).split('|'));
  else if (l.kind === 'save') {
    const [areaId, k] = id.slice(5).split('|'), x = (g.tpl || []).find(y => y.id === areaId); if (!x) return false;
    if (n !== undefined) done = t.submit('g/tplsave', { id: x.id, key: k, ...savedAs(g, { total: n }, x.dc) });
    else {
      let r = null; try { r = l.local || isMonsterKey(k) || isAlly(k) ? await rollSaveFor(g, pd, x, k, t) : null; } catch (e) { console.warn('save', e); }
      if (r && r.cancelled) return false;
      const now = (t.view().game.tpl || []).find(y => y.id === areaId); if (!now || now.saves[k] !== undefined) return false;
      if (!r || !r.ok || typeof r.pass !== 'boolean') return no();
      const r0 = r; r = boostSave(t, k, r0, x.dc); saySave(g, k, r0, r, x); done = t.submit('g/tplsave', { id: x.id, key: k, ...savedAs(g, r, x.dc, x) });
    }
    closeZero(t);
  } else if (l.kind === 'conc') {
    const c = (g.conc || []).find(y => 'conc:' + y.id === id); if (!c) return false;
    done = n !== undefined ? answerConc(t, c, { ok: n >= c.dc, total: n }, pd) : l.local && await rollConc(t, c, pd);
    if (!done) return no();
  } else if (l.kind === 'xp' && g.award) {
    const total = n ?? xpOf(g, pd).total;
    undoPoint(t, 'xp', 'XP'); done = t.submit('g/award', { id: g.award.id, total });
  }
  t.emit('state'); return !!done;
}

/* Apply all: in memory only, so a reload stops it */
const run = { on: false, busy: false, room: '' };
const roomOf = t => String((t.meta && t.meta.roomId) || 'x');
export const applyingAll = t => run.on && run.room === roomOf(t);
export function applyAll(t) { run.on = true; run.room = roomOf(t); step(t); t.emit('state'); }
export function stopAll(t) { run.on = false; t.emit('state'); }
/** The next line that is due, in order; a line only a person can answer is passed over, and the run ends when nothing is left open. */
function step(t) {
  if (!applyingAll(t) || run.busy || !manual(t) || t.view().game.halt) return;
  const lines = linesOf(t), next = lines.find(l => l.state === 'due' && l.needs !== 'ruling' && !failed.has(l.id));
  if (!next) { if (!lines.some(isOpen)) stopAll(t); return; }
  run.busy = true;
  applyLine(t, next.id).catch(e => { console.warn('apply', e); return false; }).then(ok => { run.busy = false; if (!ok) stopAll(t); else step(t); });
}

/* Manual also means that results in a fight wait for the DM; what the setting was comes back when Manual is left. */
const RES = t => 'md.table.manualres.' + roomOf(t);
function holdResults(t, g, man) {
  let was = null; try { was = localStorage.getItem(RES(t)); } catch {}
  const now = () => cleanAllow(t.view().game.allow || { on: false, res: 'off' });
  if (man) {
    if (!g.allow || g.allow.res !== 'all') { try { if (was === null) localStorage.setItem(RES(t), now().res); } catch {} t.submit('g/allowset', { ...now(), res: 'all' }); }
    for (const r of t.view().game.res || []) if (!r.st) t.submit('g/reshold', { id: r.id });   // no countdown, on the asker's device either
  } else if (was !== null) { try { localStorage.removeItem(RES(t)); } catch {} t.submit('g/allowset', { ...now(), res: was }); }
}
/** Every tick, on the DM's device. */
export function tickChain(t, g, isDM) {
  if (!isDM || g.halt) return;
  const man = manual(t); holdResults(t, g, man);
  if (!man) { run.on = false; return; }
  closeZero(t); step(t);
}
