/* v5.4 condition halos: a ring of coloured arcs around a token, one arc per condition (owner request 2026-12-16).
   Known conditions have fixed colours (CONDITIONS in dmkit.js); any other label takes the next colour from a rotating palette, in the order it first appears on the board, so a table can invent its own markers. Pure, no DOM. */
export const COND_COLORS = {
  blinded: '#1a1a1a', charmed: '#f06292', deafened: '#bdbdbd', exhausted: '#6d4c41', frightened: '#ff9800', grappled: '#26a69a',
  incapacitated: '#9575cd', invisible: '#e3f2fd', paralyzed: '#fdd835', petrified: '#607d8b', poisoned: '#43a047', prone: '#e0c080',
  restrained: '#3f51b5', stunned: '#ff5252', unconscious: '#1565c0', concentrating: '#00e5ff',
};
export const PALETTE = ['#ff6e40', '#69f0ae', '#ea80fc', '#ffd740', '#40c4ff', '#b2ff59', '#ff8a80', '#a7ffeb'];
const norm = s => String(s || '').trim().toLowerCase();
/** Conditions that count as halos: the label list minus band markers ('≈bloodied') and blanks, de-duplicated, at most 6 per token. */
export const haloConds = list => { const seen = new Set(), out = []; for (const c of Array.isArray(list) ? list : []) { const n = norm(c); if (!n || n[0] === '≈' || seen.has(n)) continue; seen.add(n); out.push(String(c).trim().slice(0, 24)); if (out.length === 6) break; } return out; };
/** The colour table for a board: known names are fixed; unknown names get palette colours in the order given (callers pass every label on the board, sorted by first appearance). */
export function colorMap(labels) { const m = new Map(); let i = 0; for (const l of labels) { const n = norm(l); if (!n || m.has(n)) continue; m.set(n, COND_COLORS[n] || PALETTE[i++ % PALETTE.length]); } return m; }
/** Arc segments for a token with k conditions: [{from, to}] in radians, clockwise from 12 o'clock, with a small gap between arcs. */
export function arcs(k) { if (!k) return []; if (k === 1) return [{ from: -Math.PI / 2, to: Math.PI * 1.5 }]; const gap = 0.14, w = (Math.PI * 2) / k; return Array.from({ length: k }, (_, i) => ({ from: -Math.PI / 2 + i * w + gap / 2, to: -Math.PI / 2 + (i + 1) * w - gap / 2 })); }
