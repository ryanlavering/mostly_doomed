/* MD-129: a table with its door open keeps its screen on, where the browser can: a tablet or TV that falls asleep stops the game for everybody. A browser drops the lock whenever the page is hidden, so it is asked for again. */
let lock = null, asking = false, next = 0;
export function tickAwake(on, nav = globalThis.navigator, now = Date.now()) {
  if (!nav || !nav.wakeLock) return;
  if (!on) { if (lock) { lock.release().catch(() => {}); lock = null; } return; }
  if (lock && !lock.released) return;
  if (asking || now < next || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) return;
  asking = true; next = now + 10000;   // refused (a flat battery): not asked again at every tick
  nav.wakeLock.request('screen').then(l => { lock = l; }, () => {}).finally(() => { asking = false; });
}
