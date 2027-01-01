/* MD-32: a party of only bots at a stop: each goes to the traders it has something to do with, one deal at a time; then somebody pays for beds when the party needs a long rest, by day too (MD-227). On the device that runs the table. */
import { buyWhy } from './pets.js';
import { buyPet } from './petrun.js';
import { gentle } from '../map/beasts.js';
import { bodyPlan } from './botfree.js';
import { tradeWhy, bedsAt, priceAt } from './trade.js';
import { fuelCounts } from './lamps.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { openFeats } from './feats.js';
import { deal } from './tradepane.js';
import { restFor } from './scenepane.js';
import { motionMode, busyMs } from '../map/motion.js';
import { waitK } from '../map/walk.js';

const DEALS = 6, WALKS = 4, FAR = 150, HURT = .6;
const needsNight = (g, pd) => restFor(g, pd).kind === 'long' || Object.values(g.cards || {}).some(c => !c.away && (c.card.hp && c.card.hp.cur > 0 && c.card.hp.cur < c.card.hp.max * HURT || pd.spent && pd.spent(c.card.cid) || pd.worn && pd.worn(c.card.cid).tired));
/** True while somebody is on the way to a trader or dealing. */
export function shopAbout(t, g, pd, state, mine, meFor, now) {
  if (!pd || !pd.shopping) return false; const all = openFeats(g), traders = all.filter(f => f.trade), stock = all.filter(f => f.cp); if (!(traders.length || stock.length) || !mine.length) return false;
  const at = ((t.meta && t.meta.roomId) || 'x') + '|' + ((g.map && g.map.label) || ''), s = state.shop && state.shop.at === at ? state.shop : (state.shop = { at, n: {}, walks: {}, slept: false, next: 0 });
  if (g.rest && g.rest.rows.some(r => r.st === 'ask')) return true; if (now < s.next) return true; if (g.enc.queue.length || (motionMode() === 'full' && busyMs(t) > 0)) return true;
  const wants = [];   // [key, trader, what]
  for (const k of mine) for (const f of traders) { const id = f.id + '>' + k; if ((s.n[id] || 0) >= DEALS || (s.walks[id] || 0) >= WALKS) continue; const d = pd.shopping(k.slice(2), { trade: f.trade, off: f.off, wares: f.wares }, cp => priceAt(f, cp), fuelCounts(g) ? rulesetOfTable(g).light.FUEL : 0); if (d) wants.push([k, f, d, id]); }
  if (!wants.length && !s.slept && needsNight(g, pd)) for (const f of traders) { const cp = bedsAt(g, f), k = cp && mine.filter(k => pd.purseOf(k.slice(2)).cp >= cp).sort((a, b) => pd.purseOf(b.slice(2)).cp - pd.purseOf(a.slice(2)).cp)[0], id = f.id + '>bed'; if (k && (s.walks[id] || 0) < WALKS) wants.push([k, f, { act: 'bed', cp }, id]); }
  if (!wants.length && stock.length) {   // MD-253: one of them may take a liking to an animal that is for sale, and can spare the coins
    if (s.fond === undefined) s.fond = mine.find(k => { const c = Object.values(g.cards).find(x => 'c:' + x.card.cid === k); return Math.random() < (c && gentle(c.card.cls) ? .6 : .15); }) || '';
    const f = s.fond && !(g.pets || []).some(p => p.of === s.fond) && stock.find(x => pd.purseOf(s.fond.slice(2)).cp >= x.cp * 4), id = f && f.id + '>pet'; if (f && mine.includes(s.fond) && (s.walks[id] || 0) < WALKS && buyWhy(g, f, s.fond) !== null) wants.push([s.fond, f, { act: 'pet' }, id]);
  }
  for (const [k, f, d, id] of wants) if (d.act === 'pet' ? buyWhy(g, f, k) === '' : tradeWhy(g, f, k) === '') {
    if (d.act === 'pet') { s.next = now + 900 * waitK(g); s.fond = ''; buyPet(t, f, k, true); return true; }
    s.n[id] = (s.n[id] || 0) + 1; s.next = now + 900 * waitK(g); if (d.act === 'bed') s.slept = true; const why = deal(t, f, k, d, true); if (why) s.n[id] = DEALS;
    if (!why && d.wear && pd.gearUp) { const c = pd.charOps.find(k.slice(2)), it = c && [...c.items].reverse().find(i => i.name === d.name && !i.equipped), w = it && pd.gearUp(c.id, it.id); if (w) t.submit('g/elog', { text: `${c.name} ${w}.` }); }
    return true;
  }
  for (const [k, f, , id] of wants) { s.walks[id] = (s.walks[id] || 0) + 1; const p = bodyPlan(g, [k], meFor, new Set(), [{ id: f.id, x: f.x, y: f.y, sz: 1 }], FAR); if (p) { t.submit('g/queue', { key: k, path: p.path }); return true; } }
  return false;
}
