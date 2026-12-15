// Money (v5.0): a purse of coins, costs parsed from the pack's strings ("15 gp"), change-making, and buy/sell. Pure; the character ops are in charui.js.
// Rates are fixed by the SRD: 1 pp = 10 gp, 1 gp = 2 ep = 10 sp, 1 sp = 10 cp, so 1 ep = 5 sp. The store of truth for any price is integer copper.
export const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];
export const COIN_CP = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
export const COIN_NAMES = { cp: 'copper', sp: 'silver', ep: 'electrum', gp: 'gold', pp: 'platinum' };
const MAX_COIN = 999999;

/** "15 gp", "1,500 gp", "5 sp", "2 gp 5 sp" -> copper (integer), or null when it is not a price (varies, "—", magic items). */
export function parseCost(text) {
  const t = String(text ?? '').trim().toLowerCase(); if (!t || /^[—–-]$/.test(t)) return null;
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(cp|sp|ep|gp|pp)\b/g; let m, sum = 0, n = 0;
  while ((m = re.exec(t))) { const v = parseFloat(m[1].replace(/,/g, '')) * COIN_CP[m[2]]; if (!Number.isInteger(v)) return null; sum += v; n++; }
  return n && !t.replace(re, '').replace(/\band\b|[\s,+]/g, '') ? sum : null;   // anything left over ("varies", "per day") is not a plain price
}
export const cleanPurse = p => { const o = {}; for (const c of COINS) { const v = p && p[c]; o[c] = Number.isInteger(v) && v >= 0 && v <= MAX_COIN ? v : 0; } return o; };
export const purseCopper = p => COINS.reduce((s, c) => s + (cleanPurse(p)[c]) * COIN_CP[c], 0);
export const purseEmpty = p => purseCopper(p) === 0;

/** Copper as the fewest coins from gp, sp, cp (what a shopkeeper gives back; ep and pp only when the purse already holds them). */
export function coinsFor(cp, denoms = ['gp', 'sp', 'cp']) { const o = cleanPurse({}); let r = cp; for (const d of [...denoms].sort((a, b) => COIN_CP[b] - COIN_CP[a])) { o[d] = Math.floor(r / COIN_CP[d]); r -= o[d] * COIN_CP[d]; } return o; }
/** "2 gp 5 sp 3 cp" for a copper amount in the usual three coins; "0 cp" when nothing. */
export function formatCopper(cp) { const o = coinsFor(Math.max(0, cp | 0)); const bits = ['gp', 'sp', 'cp'].filter(c => o[c]).map(c => `${o[c]} ${c}`); return bits.length ? bits.join(' ') : '0 cp'; }
export const formatPurse = p => { const q = cleanPurse(p), bits = [...COINS].reverse().filter(c => q[c]).map(c => `${q[c]} ${c}`); return bits.length ? bits.join(' ') : 'no coins'; };

/** Add coins of one kind (negative removes; never below 0 of that kind, no change made: a manual edit). */
export function addCoins(p, coin, n) { if (!COINS.includes(coin) || !Number.isInteger(n)) return { ok: false, error: 'Not a coin amount' }; const q = cleanPurse(p); if (q[coin] + n < 0) return { ok: false, error: `Only ${q[coin]} ${coin}` }; q[coin] = Math.min(MAX_COIN, q[coin] + n); return { ok: true, purse: q }; }

/** Pay `cost` copper. Spends the lowest coins first; if that leaves a gap, the smallest single coin that covers it (largest coin otherwise); change comes back in gp, sp, cp.
 *  Returns { ok, purse, paid, change } or { ok:false, error } when the purse is short. Total copper only ever drops by exactly `cost`. */
export function spend(p, cost) {
  if (!Number.isInteger(cost) || cost < 0) return { ok: false, error: 'Not a price' };
  const q = cleanPurse(p); if (purseCopper(q) < cost) return { ok: false, error: `Short by ${formatCopper(cost - purseCopper(q))}` };
  const paid = cleanPurse({}); let rest = cost;
  for (const c of COINS) { const take = Math.min(q[c], Math.floor(rest / COIN_CP[c])); q[c] -= take; paid[c] += take; rest -= take * COIN_CP[c]; }
  while (rest > 0) {
    const c = COINS.find(x => q[x] > 0 && COIN_CP[x] >= rest) || [...COINS].reverse().find(x => q[x] > 0);
    q[c]--; paid[c]++; rest -= COIN_CP[c];
  }
  const over = -rest, change = coinsFor(over);   // rest <= 0 here: the overpayment comes back as change
  for (const c of COINS) q[c] = Math.min(MAX_COIN, q[c] + change[c]);
  return { ok: true, purse: q, paid, change, cost };
}
/** Receive copper (a sale, a reward) as coins: gp, sp, cp. */
export function earn(p, cp) { if (!Number.isInteger(cp) || cp < 0) return { ok: false, error: 'Not an amount' }; const q = cleanPurse(p), c = coinsFor(cp); for (const k of COINS) q[k] = Math.min(MAX_COIN, q[k] + c[k]); return { ok: true, purse: q, got: c }; }
/** Swap coins up or down at the fixed rates: `from` coins of one kind into the other kind, as many whole coins as fit. Returns the new purse or an error. */
export function exchange(p, from, to, n) {
  if (!COINS.includes(from) || !COINS.includes(to) || from === to || !Number.isInteger(n) || n < 1) return { ok: false, error: 'Pick two different coins and an amount' };
  const q = cleanPurse(p); if (q[from] < n) return { ok: false, error: `Only ${q[from]} ${from}` };
  const cp = n * COIN_CP[from], got = Math.floor(cp / COIN_CP[to]), used = got * COIN_CP[to] / COIN_CP[from];   // the coin values divide each other, so `used` is whole
  if (!got) return { ok: false, error: `${n} ${from} is less than 1 ${to}` };
  q[from] -= used; q[to] += got; return { ok: true, purse: q, got, to };
}
/** What a shop pays for an item: half the listed price (SRD), rounded down. */
export const sellPrice = cp => Math.floor(cp / 2);
