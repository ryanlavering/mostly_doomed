/* A box that folds and is drawn anew with the table. Whether it is open is noted at the tap itself: the browser tells of it a moment later ("toggle"), and a redraw in between closed it again, for good. */
/** Handlers for a <details>: `set(open)` stores it. */
export const folds = set => ({
  onclick: ev => { const s = ev.target.closest('summary'); if (s && s.parentNode === ev.currentTarget) set(!ev.currentTarget.open); },
  ontoggle: ev => { if (ev.target === ev.currentTarget && ev.target.isConnected) set(ev.target.open); },
});
