/* PD-348.13: while the DM is designing (no encounter running), what line of sight shows is provisional: move the party and the fog is worked out again as if they had just entered.
   Pure. Cells the DM revealed by hand are never in `losSeen`, so they stay revealed; `losSeen` is only what sight showed. Once the encounter starts, sight's reveals are kept (losSeen is cleared by the caller). */

/** `unrevealed`: cells still fogged; `losSeen`: cells sight has shown so far; `seen`: Set of cells the party sees now. Returns the new {unrevealed, losSeen, changed}. */
export function designFog(unrevealed, losSeen, seen) {
  const base = new Set([...(unrevealed || []), ...(losSeen || [])]), nowSeen = [], fog = [];
  for (const c of base) (seen.has(c) ? nowSeen : fog).push(c);
  const was = new Set(losSeen || []), prevFog = new Set(unrevealed || []);
  const changed = nowSeen.length !== was.size || fog.length !== prevFog.size || nowSeen.some(c => !was.has(c)) || fog.some(c => !prevFog.has(c));
  return {unrevealed: fog, losSeen: nowSeen, changed};
}
