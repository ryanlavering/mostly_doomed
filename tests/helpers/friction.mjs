// v5.3 UX friction audit: run on a page in a given UI state; returns findings (small touch targets, clipped text, controls off screen, sideways scroll).
export const audit = (page, { min = 40, root = '#tabledrawer' } = {}) => page.evaluate(({ min, root }) => {
  const r = document.querySelector(root), rr = r ? r.getBoundingClientRect() : null, out = [], vw = innerWidth, vh = innerHeight;
  if (!r || r.hidden) return out;
  const label = e => (e.getAttribute('aria-label') || e.textContent || e.title || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30);
  for (const e of r.querySelectorAll('button, select, input:not([type=file]), [role=button], a[href]')) {
    const b = e.getBoundingClientRect(); if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue;
    const inScroll = e.closest('[style*="overflow:auto"]');
    if (b.height < min && !(e.type === 'checkbox')) out.push({ kind: 'small-target', what: label(e), h: Math.round(b.height), w: Math.round(b.width) });
    if (b.right > rr.right + 1 && !inScroll) out.push({ kind: 'clipped-control', what: label(e) });
    if (e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON') out.push({ kind: 'clipped-text', what: label(e) });
  }
  if (r.scrollWidth > r.clientWidth + 1) out.push({ kind: 'sideways-scroll', by: r.scrollWidth - r.clientWidth });
  const seen = new Set(); return out.filter(f => { const k = f.kind + f.what; if (seen.has(k)) return false; seen.add(k); return true; });
}, { min, root });
