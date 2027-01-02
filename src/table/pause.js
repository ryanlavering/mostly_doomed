/* PD-348.34: the DM pauses the game; a player raises a hand in the same spot. Pure (no DOM).
   g.halt = true while paused (absent otherwise); g.hands = {uid: true}. While paused no player and no automation makes a move: the DM alone can still put things right. */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
/** What a paused table does not take from anybody but the DM. Answers, votes, rolls, sheets and seats still go through. */
export const HELD_OPS = new Set(['g/strike', 'g/move', 'g/queue', 'g/endturn', 'g/eact', 'g/act', 'g/stance', 'g/ready', 'g/react', 'g/rebuke', 'g/parry', 'g/legend', 'g/pull', 'g/cast', 'g/power', 'g/boon', 'g/lamp', 'g/hit', 'g/tpl', 'g/hand', 'g/tend', 'g/carry', 'g/out', 'g/take', 'g/search', 'g/featlook', 'g/provoke', 'g/trade', 'g/petbuy', 'g/petcall', 'g/exam', 'g/dreq', 'g/try', 'g/dsave', 'g/decl', 'g/unstep']);
/** What a player reads who tries anyway (P17-2). */
export const PAUSED = 'Paused by the DM: that did not happen. Do it again when the game goes on.';
export const handsUp = g => Object.keys(g.hands || {});
export function reducePause(g, op, ctx, h) {   // h: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm;
  switch (op.k) {
    case 'g/pause': { if (!isDM || !!g.halt === (d.on === true)) return g; const {halt: _h, ...rest} = g; return d.on === true ? {...g, halt: true} : rest; }
    case 'g/raise': {   // up: for oneself; down: one's own, or anybody's for the DM
      const uid = isDM && typeof d.uid === 'string' ? d.uid : a, up = d.up === true, has = !!(g.hands || {})[uid];
      if (up === has || (up && (uid !== a || isDM || !ctx.isActive(a)))) return g;
      const {[uid]: _u, ...rest} = g.hands || {}; return {...g, hands: up ? {...rest, [uid]: true} : rest};
    }
    default: return g.halt && !isDM && HELD_OPS.has(op.k) ? g : undefined;
  }
}
