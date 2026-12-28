/* The map is drawn as sharp as the screen, up to twice (MD-142): four times the dots to draw. A device that cannot keep up gets fewer (owner, 2026-12-28): the time between two frames right after a drawing says how it does.
   Below about 22 frames a second for most of the last looks: one step down. A phone that saves its battery shows 30, which is not slow. For this visit only: the next one starts sharp again. */
export const STEPS = [2, 1.5, 1], SLOW = 45, LOOKS = 24;
export function pacer() {
  let at = 0, gaps = [];
  return {
    most: () => STEPS[at],
    /** One gap between frames, in ms. True: it is a step down from now on. Under 1 or over a second says nothing (the page was away). */
    saw(ms) {
      if (!(ms >= 1 && ms < 1000) || at >= STEPS.length - 1) return false; gaps.push(ms); if (gaps.length < LOOKS) return false;
      const mid = [...gaps].sort((a, b) => a - b)[LOOKS >> 1]; gaps = []; if (mid <= SLOW) return false; at++; return true;
    },
  };
}
const own = pacer(); let looking = false, from = 0;
export const mostSharp = () => own.most();
/** Asked after every drawing; the first seconds of a map, when pictures and maps are still coming, do not count. */
export function lookAfter(ratio) {
  const now = performance.now(); if (!from) from = now; if (looking || ratio <= 1 || now - from < 4000 || document.hidden) return; looking = true;
  requestAnimationFrame(a => requestAnimationFrame(b => { looking = false; if (!document.hidden) own.saw(b - a); }));
}
