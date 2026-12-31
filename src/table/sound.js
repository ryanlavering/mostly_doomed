/* MD-92 (owner, 2026-12-25): "It would be nice to have sound effects in the game." Made in the browser with Web Audio, no files. Every device plays what its own viewer may see, from the public events; a blow sounds when it lands.
   Low at first; Menu > Settings has a mute switch and a volume (MD-157). A browser starts sound only after a tap. A phone's silent switch is respected. At the two fastest speeds only what matters is heard. */
import { newsIn, after } from '../map/motion.js';
import { goneFrom, lit } from '../map/walk.js';

const KEY = 'md.sound', OLD = { off: 'm30', low: '30', full: '90' }, MOST = 4;   // kept as the volume, 5 to 100, with an m before it while muted; the three words are from before MD-157
/** {v: 5..100, muted}: this device's sound. */
export function soundSet() { let s = ''; try { s = localStorage.getItem(KEY) || ''; } catch {} if (Object.hasOwn(OLD, s)) s = OLD[s]; const m = /^(m?)(\d{1,3})$/.exec(s); return m ? { v: Math.min(100, Math.max(5, +m[2])), muted: !!m[1] } : { v: 30, muted: false }; }
const quiet = () => soundSet().muted;
function keep({ v, muted }) { try { localStorage.setItem(KEY, (muted ? 'm' : '') + v); } catch {} if (muted) { if (au.ctx) au.ctx.suspend().catch(() => {}); } else wake(); }
export function setMuted(on) { keep({ ...soundSet(), muted: !!on }); if (!on) play('heal'); }
/** A volume chosen is meant to be heard: it ends the mute. `sample`: play one, to hear how loud it is. */
export function setVolume(v, sample = false) { keep({ v: Math.min(100, Math.max(5, Math.round(+v) || 5)), muted: false }); if (sample) play('heal'); }

/* event kind -> sound; the ones worth hearing at any speed */
const OF = { hit: 'hit', hurt: 'hit', burn: 'burn', shot: 'shot', crit: 'crit', miss: 'miss', spell: 'spell', power: 'spell', heal: 'heal', up: 'heal', down: 'down', dsave: 'tick', door: 'door', loot: 'loot', rest: 'rest', story: 'spell' }, KEY_SOUNDS = new Set(['crit', 'down', 'heal', 'loot', 'rest']);
/** What to play for the events that are new: [{s, t}], t = whose place it is heard at the moment a blow lands. `see(key)`: may this viewer see it. Pure. */
export function soundsFor(fresh, { pace = 'normal', see = () => true } = {}) {
  const quick = pace === 'faster' || pace === 'ludicrous', out = [];
  for (const e of fresh) { const s = Object.hasOwn(OF, e.k) ? OF[e.k] : ''; if (!s || (quick && !KEY_SOUNDS.has(s))) continue; const who = [e.a, e.t].filter(Boolean); if (who.length && !who.some(see)) continue; if (!out.some(x => x.s === s && x.t === (e.t || ''))) out.push({ s, t: e.t || '' }); }
  return out.slice(-MOST);
}

const au = { ctx: null, out: null, noise: null, voices: 0 };
/** Inside a tap: the browser lets sound begin. */
function wake() {
  if (quiet()) return;
  try {
    if (!au.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = au.ctx = new AC(), lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 12; au.out = c.createGain(); au.out.connect(lim); lim.connect(c.destination);
      const b = au.noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate), d = b.getChannelData(0); let z = 1; for (let i = 0; i < d.length; i++) { z = z * 48271 % 2147483647; d[i] = z / 1073741823.5 - 1; }   /* its own numbers: the dice share Math.random, and a seeded game must roll the same with sound and without */ }
    if (au.ctx.state !== 'running') au.ctx.resume().catch(() => {});
  } catch { au.ctx = null; }
}
const env = (t, g, dur) => { const n = au.ctx.createGain(); n.gain.setValueAtTime(.0001, t); n.gain.exponentialRampToValueAtTime(g, t + .008); n.gain.exponentialRampToValueAtTime(.0001, t + dur); n.connect(au.out); return n; };
const done = src => { au.voices++; src.onended = () => { au.voices--; src.disconnect(); }; };
function tone(type, f0, f1, g, dur, at = 0) { const t = au.ctx.currentTime + at, o = au.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(env(t, g, dur)); done(o); o.start(t); o.stop(t + dur + .02); }
let nth = 0; const noiseAt = () => (nth = (nth + .618) % 1);   // where in the noise a hiss begins: never the same twice running
function hiss(type, f0, f1, q, g, dur, at = 0) { const t = au.ctx.currentTime + at, s = au.ctx.createBufferSource(), f = au.ctx.createBiquadFilter(); s.buffer = au.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f); f.connect(env(t, g, dur)); done(s); s.start(t, noiseAt() * .1, dur + .02); }
const bell = (l, g = .25, gap = .09, dur = .35) => l.forEach((f, i) => tone('triangle', f, f, g, dur, i * gap));
const MAKE = {
  hit: () => { hiss('lowpass', 1400, 200, 1, .7, .13); tone('sine', 150, 55, .6, .16); },
  crit: () => { hiss('lowpass', 2600, 160, 1, .9, .22); tone('sine', 190, 38, .9, .32); hiss('bandpass', 3800, 2600, 9, .35, .3, .02); },
  shot: () => { tone('sawtooth', 320, 90, .16, .09); hiss('bandpass', 2600, 700, 2, .45, .16, .04); },
  miss: () => hiss('bandpass', 700, 2300, 2, .3, .2),
  burn: () => { hiss('lowpass', 500, 2200, 1, .55, .35); tone('sine', 90, 45, .5, .35); },
  spell: () => { bell([659, 988, 1319], .12, .06, .4); hiss('highpass', 4000, 8000, 1, .06, .4); },
  heal: () => bell([523, 659, 784], .2, .08, .4),
  down: () => { tone('sine', 220, 48, .7, .55); hiss('lowpass', 500, 90, 1, .5, .3, .18); },
  tick: () => tone('square', 900, 700, .08, .05),
  door: () => { tone('sawtooth', 105, 165, .1, .28); hiss('lowpass', 420, 160, 2, .5, .12, .26); },
  loot: () => bell([1568, 2093, 1760, 2349], .1, .05, .18),
  rest: () => bell([392, 330, 262], .16, .2, .7),
  cheer: () => { bell([523, 659, 784], .2, .1, .25); bell([1047, 1319], .2, .12, .8); tone('triangle', 1047, 1047, .22, .9, .3); },
  over: () => [294, 277, 262, 196].forEach((f, i) => tone('triangle', f, f * .985, .26, i === 3 ? 1.6 : .45, i * .38)),
};
export function play(s) { if (quiet() || document.hidden || !au.ctx || au.ctx.state !== 'running' || au.voices > 14 || !Object.hasOwn(MAKE, s)) return; au.out.gain.value = soundSet().v / 100; heard.push(s); if (heard.length > 20) heard.shift(); try { MAKE[s](); } catch {} }
/** The last sounds played here, for the tests. */
export const heard = [];

const st = { room: null, last: null, over: false };
/** Every redraw: play what is new since the last one. `all`: this viewer sees everything. `lost`: everyone is dead. */
export function tickSound(t, g, { all = false, cheer = false, lost = false } = {}) {
  const room = String((t.meta && t.meta.roomId) || ''), ev = g.events || [], top = ev.length ? ev[ev.length - 1].id : ''; if (!t.view().ready) return;
  if (st.room !== room) { Object.assign(st, { room, last: top, over: lost }); return; }
  if (cheer) play('cheer'); if (lost && !st.over) play('over'); st.over = lost;
  if (st.last === top) return; const at = ev.findIndex(e => e.id === st.last), fresh = at < 0 && st.last !== '' ? [] : ev.slice(at + 1); st.last = top;   // a rewind starts the log anew: nothing of it is news
  if (!fresh.length || quiet()) return;
  const gone = g.map ? goneFrom(g.map, g.pos, g) : null, see = k => { const p = g.pos[k]; return all || k[0] !== 'm' || !p || (!!g.map && lit(g.map, p.x, p.y, p.sz || 1, gone)); };
  soundsFor(fresh, { pace: (g.mode || {}).pace, see }).forEach(({ s, t: k }, i) => { const wait = (k ? newsIn(t, g, k) : 0) + i * 70; if (wait) after(wait, () => play(s)); else play(s); });
}
if (typeof document !== 'undefined') { for (const e of ['pointerup', 'keydown']) document.addEventListener(e, wake, true); document.addEventListener('visibilitychange', () => { if (document.hidden && au.ctx) au.ctx.suspend().catch(() => {}); else if (au.ctx) wake(); }); }
