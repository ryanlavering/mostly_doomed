// Client for the playtest session:  node scripts/playtest/pt.mjs <command> [--name x --x 3 ...]   (prints JSON)
import http from 'node:http';
const [cmd, ...rest] = process.argv.slice(2), a = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2), v = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : 'true'; a[k] = v; }
const port = +(process.env.PT_PORT || 8788);
const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/' }, res => { let b = ''; res.on('data', c => b += c); res.on('end', () => { try { const j = JSON.parse(b); if (j.aria && !a.full) j.aria = j.aria.split('\n').slice(0, 90).join('\n'); { const aria = j.aria; delete j.aria; console.log(JSON.stringify(j, null, 1)); if (aria) console.log('--- visible controls ---\n' + aria); } } catch { console.log(b); } }); });
req.on('error', e => { console.error('no session on port ' + port + ': ' + e.message); process.exit(1); });
req.end(JSON.stringify({ cmd, args: a }));
