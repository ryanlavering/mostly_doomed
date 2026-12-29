/* MD-165: the time in milliseconds, but never the same twice on this device: what was done after a snapshot must be later than it, also on a machine that does both within one millisecond. */
let last = 0;
export const later = () => (last = Math.max(last + 1, Date.now()));
