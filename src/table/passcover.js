/* PD-342 E4: the Pass / Got it cover for a device that changes hands. Hides the screen until it is double-tapped (so a pass in transit cannot reveal it by accident). DOM only.
   MD-19: and the pass between two players on one phone. Under either cover nothing else of the page can be seen, read out, focused or tapped: it is all inert and hidden. */
let el = null, off = null;
export const coverUp = () => !!el;

/** Everything of the page but the cover goes away, also what is added later (a toast, a pop-up); keys reach the cover only. Returns the way back. */
function shield(node, doc) {
  if (!doc.getElementById('cover-css')) { const st = doc.createElement('style'); st.id = 'cover-css'; st.textContent = 'body>[data-covered],body>[data-covered] *{visibility:hidden!important}'; doc.head.append(st); }
  const took = [], hide = n => { if (n !== node && n.nodeType === 1 && !n.inert && !['SCRIPT', 'STYLE', 'LINK'].includes(n.tagName)) { n.inert = true; n.setAttribute('data-covered', ''); took.push(n); } };
  [...doc.body.children].forEach(hide);
  const mo = new MutationObserver(l => l.forEach(r => r.addedNodes.forEach(hide))); mo.observe(doc.body, {childList: true});
  const keys = e => { if (e.key === 'Tab' || (node.contains(e.target) && e.key !== 'Escape')) return; e.stopImmediatePropagation(); e.preventDefault(); };
  window.addEventListener('keydown', keys, true);
  return () => { mo.disconnect(); window.removeEventListener('keydown', keys, true); for (const n of took) { n.inert = false; n.removeAttribute('data-covered'); } };
}
function put(doc, label, css) {
  el = doc.createElement('div'); el.id = 'passcover'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label);
  el.style.cssText = 'position:fixed;inset:0;z-index:200;background:#0b0e14;color:#e8ecf4;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box;font:600 22px/1.3 system-ui;' + css;
  return el;
}
function up(doc) { if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); doc.body.append(el); off = shield(el, doc); }

export function showCover(text = 'Pass the device', {doc = document, onDone = () => {}} = {}) {
  if (el) return el;
  put(doc, 'Pass the device', 'touch-action:manipulation;user-select:none');
  const msg = doc.createElement('div'); msg.innerHTML = '<div id="passtext"></div><div style="margin-top:16px;font:400 15px/1.3 system-ui;color:#9aa6bd">Double-tap when you have the device: Got it</div>';
  msg.firstChild.textContent = text; el.append(msg);
  let last = 0;
  const hit = () => { const n = Date.now(); if (n - last < 600) hideCover(onDone); last = n; };
  el.addEventListener('click', hit); el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.shiftKey) hideCover(onDone); });
  up(doc); return el;
}
/** "Pass the phone to Bob": Bob's button takes it, and there is a way back for whoever still holds it. A second call changes the names. */
export function showPass({to, from = '', onGo, onStay}, doc = document) {
  if (el && !el.hasAttribute('data-pass')) hideCover();
  const sig = JSON.stringify([to, from]);
  if (el && el.dataset.pass === sig) return el;
  hideCover(); put(doc, `Pass the phone to ${to}`, 'user-select:none'); el.dataset.pass = sig;
  const box = doc.createElement('div'); box.style.cssText = 'display:grid;gap:16px;justify-items:center;max-width:100%';
  const h = doc.createElement('h2'); h.style.cssText = 'margin:0;font:600 24px/1.3 system-ui;color:#e8ecf4;text-transform:none;letter-spacing:normal;overflow-wrap:anywhere'; h.textContent = `Pass the phone to ${to}`;
  const button = (label, css, run) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = 'min-height:48px;max-width:100%;padding:8px 20px;border-radius:12px;font:600 17px/1.3 system-ui;cursor:pointer;' + css; b.addEventListener('click', run); return b; };
  box.append(h, button(`I am ${to}`, 'border:0;background:#6ea8fe;color:#0b0e14;min-width:200px', onGo));
  if (from) box.append(button(`I am still ${from}`, 'border:1px solid #47618a;background:none;color:#e8ecf4;margin-top:24px', onStay));
  el.append(box); up(doc); return el;
}
export function hideCover(onDone) { if (el) { el.remove(); el = null; if (off) off(); off = null; try { if (onDone) onDone(); } catch {} } }
