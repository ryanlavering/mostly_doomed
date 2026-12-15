import {chromium} from '/home/ryan/code/pretty_dice/node_modules/@playwright/test/index.mjs'
const URL = 'http://localhost:8130/index.html'
const browser = await chromium.launch()
const mk = async n => { const c = await browser.newContext(); const p = await c.newPage(); p.on('pageerror', e => console.log(n, 'ERR', e.message)); p.on('console', m => m.type()==='error' && console.log(n,'console', m.text().slice(0,160))); await p.goto(URL); return p }
const [A,B,C] = [await mk('A'), await mk('B'), await mk('C')]
const sleep = ms => new Promise(r=>setTimeout(r,ms))
await A.locator('input[type=text]').fill('Ann'); await A.getByRole('button',{name:'Start table'}).click()
await A.waitForFunction(()=>document.querySelector('.modal textarea.code')?.value.includes('TBL1.'))
async function join(p, host, name){ await p.getByRole('button',{name:'Join table'}).click(); await p.locator('.modal input[type=text]').fill(name); await p.locator('.modal textarea.code').fill(await host.locator('.modal textarea.code').inputValue()); await host.getByRole('button',{name:'Confirm'}).click({timeout:60000}) }
await join(B,A,'Bo'); await A.getByRole('button',{name:'Done'}).click()
await B.getByRole('button',{name:'Add players'}).click()
await B.waitForFunction(()=>document.querySelector('.modal textarea.code')?.value.includes('TBL1.'))
await join(C,B,'Cy'); await B.getByRole('button',{name:'Done'}).click();
const dump = async (n,p)=>console.log(n, await p.evaluate(()=>({peers:[...__table.peers].length, ops:[...__table.ops.values()].map(o=>o.a.slice(0,4)+':'+o.s+':'+o.k), online:[...__table.online].length, members: __table.view().members.map(m=>m.name)})))
for (const t of [5,15,30]) { await sleep(t*1000/ (t===5?1:2)); console.log('--', t); for (const [n,p] of [['A',A],['B',B],['C',C]]) await dump(n,p) }
await browser.close()
