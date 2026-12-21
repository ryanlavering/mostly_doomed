// Join a run's log.jsonl into timeline.md: for each command, why it was done, what was expected, the clicks / scrolls / ops that followed, the game state after, and the screenshot.
//   node scripts/playtest/timeline.mjs <run-dir>
import fs from 'node:fs';
import path from 'node:path';
const run = path.resolve(process.argv[2]), rows = fs.readFileSync(path.join(run, 'log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const out = [`# Playtest timeline: ${path.basename(run)}`, '', '```json', fs.readFileSync(path.join(run, 'scenario.json'), 'utf8').slice(0, 600), '```', ''];
let cur = null; const flush = () => { if (cur) out.push(...cur.lines, ''); cur = null; };
for (const r of rows) {
  const sec = (r.t / 1000).toFixed(1) + 's';
  if (r.kind === 'cmd') { flush(); const { expect, why, shot, ...a } = r.args || {}; cur = { lines: [`## ${r.n}. \`${r.cmd}\` ${JSON.stringify(a)}  (${sec})`] };
    if (why) cur.lines.push(`- **why:** ${why}`); if (expect) cur.lines.push(`- **expected:** ${expect}`); }
  else if (r.kind === 'event' && cur) { const d = r.k === 'op' ? `op ${r.op} ${r.d}` : r.k === 'scroll' ? `scroll ${r.el} top=${r.top} left=${r.left}` : r.k === 'click' ? `click ${r.target}` : r.k === 'pointerdown' ? `${r.type} down @${r.x},${r.y} on ${r.target}` : r.k === 'key' ? `key ${r.key}` : r.k === 'change' ? `change ${r.target} = ${r.value}` : null; if (d) cur.lines.push(`  - ${d}`); }
  else if (r.kind === 'result' && cur) { if (r.error) cur.lines.push(`- **ERROR:** ${r.error}`); else { if (r.game) cur.lines.push(`- state: enc=${JSON.stringify(r.game.enc)} pos=${JSON.stringify(r.game.pos)} loot=${JSON.stringify(r.game.loot)} found=${JSON.stringify(r.game.found)}`); if (r.file) cur.lines.push(`- ![shot](${r.file})`); } }
  else if (r.kind === 'note') { const l = `- **${r.noteKind}** (${sec}): ${r.text}`; (cur ? cur.lines : out).push(l); }
  else if (r.kind === 'console' || r.kind === 'pageerror') { const l = `- ⚠ ${r.kind} ${r.type || ''}: ${r.text}`; (cur ? cur.lines : out).push(l); }
}
flush(); fs.writeFileSync(path.join(run, 'timeline.md'), out.join('\n')); console.log(path.join(run, 'timeline.md'), out.length, 'lines');
