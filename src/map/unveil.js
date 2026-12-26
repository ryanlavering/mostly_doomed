/* MD-106 (owner, 2026-12-26: "Torch and dark vision should update each token position as they move."). The state has a walker at the end of the walk at once, and the squares seen on the way are known at once.
   The picture takes its time: sight and light go with the token (motion.js, `onTheWay`), and a square that has just become known stays black until the token has come to where it sees it. Pure, and only this device's picture. */
export function unveiling() {
  let board = null, shown = new Set();
  return {
    /** known: the squares ('x,y') the map shows; gone: those of them nobody sees from where the tokens are drawn now; walking: is anybody of the party on the way? Returns the squares to keep black. */
    see({ board: b, known, gone, walking }) {
      if (b !== board || !walking) { board = b; shown = new Set(known); return new Set(); }
      const veil = new Set(); for (const c of known) if (!shown.has(c)) { if (gone.has(c)) veil.add(c); else shown.add(c); } return veil;
    },
  };
}
