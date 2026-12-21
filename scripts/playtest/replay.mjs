// Replay a recorded run on a fresh browser with the same scenario: node scripts/playtest/replay.mjs <old-run-dir> <new-run-dir> [--root <dir>]
// It starts a session, re-sends every recorded command in order (same args, so same clicks), and writes a new log and screenshots to compare.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import http from 'node:http';
const a = process.argv.slice(2), ri = a.indexOf('--root'), root = ri < 0 ? process.cwd() : a.splice(ri, 2)[1];
const [oldRun, newRun] = a, scen = JSON.parse(fs.readFileSync(path.join(oldRun, 'scenario.json'), 'utf8')).name;
const cmds = fs.readFileSync(path.join(oldRun, 'log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r.kind === 'cmd' && r.cmd !== 'end');
const here = path.dirname(new URL(import.meta.url).pathname);
const sess = spawn('node', [path.join(here, 'session.mjs'), scen, newRun, '--root', root, '--port', '8790', '--web', '8791'], { stdio: 'inherit' });
const send = (cmd, args) => new Promise((res, rej) => { const rq = http.request({ host: '127.0.0.1', port: 8790, method: 'POST', path: '/' }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => res(JSON.parse(b))); }); rq.on('error', rej); rq.end(JSON.stringify({ cmd, args })); });
for (let i = 0; i < 40; i++) { try { await send('snap', {}); break; } catch { await new Promise(r => setTimeout(r, 500)); } }
for (const c of cmds) { const r = await send(c.cmd, c.args); console.log(c.n, c.cmd, r.error ? 'ERROR ' + r.error : 'ok'); }
await send('end', {}); console.log('replayed', cmds.length, 'commands into', newRun);
