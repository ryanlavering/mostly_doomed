// Client of play.mjs. An action: node scripts/playtest/act.mjs <<'X' ... X     Others: act.mjs look | buttons | shot --tag t | bug --level major --text "..." | reload | end   (--on player)
import http from 'node:http';
import fs from 'node:fs';
const [cmd = 'act', ...r] = process.argv.slice(2), a = { cmd }; for (let i = 0; i < r.length; i += 2) a[r[i].replace(/^--/, '')] = r[i + 1];
if (cmd === 'act') a.text = fs.readFileSync(0, 'utf8');
const q = http.request({ host: '127.0.0.1', port: +(process.env.PT_PORT || 8808), method: 'POST' }, s => { s.setEncoding('utf8'); s.on('data', d => process.stdout.write(d)); }); q.on('error', e => { console.error('no playtest session: ' + e.message); process.exit(1); }); q.end(JSON.stringify(a));
