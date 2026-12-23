// Seeded random numbers and ranges with no other code behind them (PD-475: util.js needs three, play.html does not).
export const mulberry32 = a => () => { a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
export const range = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);
