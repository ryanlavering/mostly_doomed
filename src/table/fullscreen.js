/* MD-259 (owner, 2026-12-31): the whole screen, without the browser's bars. The browser allows it only on a tap, and an iPhone not at all: there the button is not shown. */
const root = () => document.documentElement, ask = () => root().requestFullscreen || root().webkitRequestFullscreen;
export const canFill = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!ask();
export const filled = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
/** Into it or out of it; true when it went through. */
export async function toggleFull() { try { if (filled()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await ask().call(root(), { navigationUI: 'hide' }); return true; } catch { return false; } }
