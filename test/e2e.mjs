// Three isolated browser profiles against the real public relays. Run: npm run serve (other shell) then npm test.
import {chromium} from '/home/ryan/code/pretty_dice/node_modules/@playwright/test/index.mjs'
const URL = process.env.URL || 'http://localhost:8130/index.html'
const T = 60000
const browser = await chromium.launch()
const mk = async name => { const ctx = await browser.newContext(); const p = await ctx.newPage(); p.on('pageerror', e => console.log(name, 'PAGEERROR', e.message)); await p.goto(URL); return p }
const [A, B, C] = [await mk('A'), await mk('B'), await mk('C')]
const step = s => console.log('•', s)
const members = async p => (await p.locator('.members .who').allTextContents()).map(s => s.replace(' (you)', '')).sort()
const until = async (fn, what, ms = T) => { const t = Date.now(); for (;;) { try { if (await fn()) return } catch {} if (Date.now() - t > ms) throw new Error('timeout: ' + what); await new Promise(r => setTimeout(r, 300)) } }

async function join(p, host, name) {
  await p.getByRole('button', {name: 'Join table'}).click()
  await p.locator('.modal input[type=text]').fill(name)
  const code = await host.locator('.modal textarea.code').inputValue()
  await p.locator('.modal textarea.code').fill(code)           // auto-joins on valid code
  await host.getByRole('button', {name: 'Confirm'}).click({timeout: T})
}

step('A starts table')
await A.locator('input[type=text]').fill('Ann'); await A.getByRole('button', {name: 'Start table'}).click()
await until(async () => (await A.locator('.modal textarea.code').inputValue()).includes('TBL1.'), 'A invite')
step('B joins via A (confirm prompt)'); await join(B, A, 'Bo')
await A.getByRole('button', {name: 'Done'}).click()
await until(async () => (await members(B)).length === 2, 'B sees 2')
step('C joins via B'); await B.getByRole('button', {name: 'Add players'}).click()
await until(async () => (await B.locator('.modal textarea.code').inputValue()).includes('TBL1.'), 'B invite')
await join(C, B, 'Cy'); await B.getByRole('button', {name: 'Done'}).click()
for (const [n, p] of [['A', A], ['B', B], ['C', C]]) await until(async () => (await members(p)).join() === 'Ann,Bo,Cy', n + ' sees Ann,Bo,Cy').catch(async e => { console.log(n, 'has', await members(p), await p.evaluate(() => [window.__table.peers.size, [...window.__table.ops.values()].map(o => o.k)])); throw e })
step('all three see the same member list; presence dots:')
await until(async () => (await A.locator('.dot.on').count()) === 3, 'A sees all online')

step('game: start round, everyone rolls (tie roll-offs handled)')
await A.getByRole('button', {name: 'Start round'}).click()
await until(async () => {
  for (const p of [A, B, C]) { const b = p.getByRole('button', {name: 'Roll', exact: true}); if (await b.count()) await b.click() }
  return (await A.locator('.winner').count()) === 1
}, 'winner on A', 90000)
const win = t => t.locator('.winner').textContent()
await until(async () => (await win(B)) === (await win(A)) && (await win(C)) === (await win(A)), 'same winner everywhere')
step('winner everywhere: ' + await win(A))

step('C reloads and resumes without a new invite'); await C.reload()
await until(async () => (await members(C)).join() === 'Ann,Bo,Cy', 'C resumed')
await until(async () => (await A.locator('.dot.on').count()) === 3, 'C back online on A')

step('C leaves'); await C.getByRole('button', {name: 'Leave'}).click(); await C.getByRole('button', {name: 'Leave'}).last().click()
await until(async () => (await members(A)).join() === 'Ann,Bo', 'A sees C gone')
await until(async () => (await C.getByRole('button', {name: 'Start table'}).count()) === 1, 'C back home')

step('A hands host to B; B closes'); 
await A.getByRole('button', {name: 'Make host'}).first().click(); await A.getByRole('button', {name: 'Hand over'}).click()
await until(async () => (await B.getByRole('button', {name: 'Close table'}).count()) === 1, 'B is host')
await B.getByRole('button', {name: 'Close table'}).click(); await B.getByRole('button', {name: 'Close table'}).last().click()
await until(async () => (await A.getByText('has been closed').count()) === 1, 'A sees closed')
console.log('E2E OK')
await browser.close()
