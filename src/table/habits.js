/* MD-178 (owner, 2026-12-29: "Bot speed and some other settings related to the game in general should persist from game to game"): what was last picked for how a game runs, on this device. A new game starts with it; a saved game keeps its own.
   mode: bot speed and who may move (g/mode); decide: "DM decisions" of a game alone. House rules, danger, sound, dice and the map's look were kept already. */
const KEY = 'md.table.habits';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const keep = p => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...p })); } catch {} };
/** Settings: the DM picks the bot speed or the movement mode. */
export function pickMode(t, p) { if (!t.submit('g/mode', p)) return false; keep({ mode: { ...load().mode, ...p } }); return true; }
export const pickedDecide = v => keep({ decide: v });
/** A new game: `setDecide(value)` where the table is played alone. */
export function bringHabits(t, setDecide = null) { const h = load(); if (h.mode && typeof h.mode === 'object') t.submit('g/mode', h.mode); if (setDecide && h.decide) setDecide(h.decide); }
