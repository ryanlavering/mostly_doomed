// Shared leak oracle for table specs and agent playtests (docs/playtest). A name is a LEAK on a player seat when it shows up in that seat's DOM, game JSON or op log while the board does not show the token for it (no `pos` entry for 'm:<name>'). Use after every DM action:
//   const leaks = await findLeaks([b, c], ['Orc', 'Troll']);  expect(leaks).toEqual([]);
// `pos` is public, so a revealed token is allowed (and stays allowed once seen). Hidden rows need their token placed visibly first (monsterWithheld), so a row name alone is a leak too.
export async function findLeaks(seats, names) {
  const out = [];
  for (const [i, p] of seats.entries()) {
    const r = await p.evaluate(ns => {
      const t = window.__pdTable; if (!t) return null;
      const v = t.view(), pos = (v.game && v.game.pos) || {};
      const where = {
        dom: (document.querySelector('#tabledrawer') || document.body).innerText || '',
        game: JSON.stringify(v.game || {}),
        log: JSON.stringify([...t.ops.values()]),
        store: localStorage.getItem('md.game_table/v1') || '',
      };
      const hits = [];
      const seen = (window.__leakSeen = window.__leakSeen || new Set()); for (const k of Object.keys(pos)) seen.add(k);   // once public, a name stays in the log for good: that is not a leak
      for (const n of ns) { if (pos['m:' + n] || seen.has('m:' + n)) continue; for (const [w, s] of Object.entries(where)) if (s.includes(n)) hits.push({ name: n, where: w }); }
      return hits;
    }, names);
    for (const h of r || []) out.push({ seat: i, ...h });
  }
  return out;
}
