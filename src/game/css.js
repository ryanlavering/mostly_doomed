/** Load a stylesheet of the game's own once, from the module that needs it. */
export function css(url) {
  const href = String(url); if (typeof document === 'undefined' || document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l);
}
