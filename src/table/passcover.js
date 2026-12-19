/* PD-342 E4: the Pass / Got it cover for a device that changes hands. Hides the screen until it is double-tapped (so a pass in transit cannot reveal it by accident). DOM only. */
let el = null;
export const coverUp = () => !!el;
export function showCover(text = 'Pass the device', {doc = document, onDone = () => {}} = {}) {
  if (el) return el;
  el = doc.createElement('div'); el.id = 'passcover'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Pass the device');
  el.style.cssText = 'position:fixed;inset:0;z-index:200;background:#0b0e14;color:#e8ecf4;display:grid;place-items:center;text-align:center;padding:24px;font:600 22px/1.3 system-ui;touch-action:manipulation;user-select:none';
  const msg = doc.createElement('div'); msg.innerHTML = '<div id="passtext"></div><div style="margin-top:16px;font:400 15px/1.3 system-ui;color:#9aa6bd">Double-tap when you have the device: Got it</div>';
  msg.firstChild.textContent = text; el.append(msg);
  let last = 0;
  const hit = () => { const n = Date.now(); if (n - last < 600) hideCover(onDone); last = n; };
  el.addEventListener('click', hit); el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.shiftKey) hideCover(onDone); });
  doc.body.append(el); return el;
}
export function hideCover(onDone) { if (el) { el.remove(); el = null; try { onDone(); } catch {} } }
