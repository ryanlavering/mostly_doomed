// Generic table UI: start / join / add players / leave / close, plus a slot for the game panel. No game knowledge beyond the panel callback.
import {Table, parseInvite} from './table.js'
import {drawQR, decodeBlob, cameraAvailable, startScan} from './qr.js'

const $ = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v)
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c))
  return e
}

export function mountTable({root, appId, game, renderGame, net, base = location.origin + location.pathname, key, makeRoom}) {
  root.classList.add('gt')
  const table = new Table({appId, game, base, net, key, makeRoom})
  const modals = []
  let nameVal = (() => { try { return localStorage.getItem('game_table/name') || '' } catch { return '' } })()
  const saveName = n => { nameVal = n; try { localStorage.setItem('game_table/name', n) } catch {} }

  // ---- modal helper ----
  function modal(content, {onClose} = {}) {
    const back = $('div', {class: 'gt modal-back'})
    const box = $('div', {class: 'modal'}, content)
    back.append(box); document.body.append(back)
    const m = {close() { back.remove(); modals.splice(modals.indexOf(m), 1); onClose?.() }}
    modals.push(m)
    return m
  }
  const toast = msg => { const t = $('div', {class: 'gt toast'}, msg); document.body.append(t); setTimeout(() => t.remove(), 3500) }

  // ---- actions ----
  async function doStart() {
    const name = nameVal.trim() || 'Host'
    try { await table.start(name); showInvite() } catch (e) { toast(e.message) }
  }

  async function showInvite() {
    let invite = null, m
    const canvas = $('canvas', {class: 'qr'})
    const text = $('textarea', {readonly: true, rows: 3, class: 'code', 'aria-label': 'Invite code'})
    const note = $('div', {class: 'muted'}, 'Preparing invite…')
    const copy = async what => {
      try {
        if (what === 'text') await navigator.clipboard.writeText(text.value)
        else await navigator.clipboard.write([new ClipboardItem({'image/png': new Promise(r => canvas.toBlob(r, 'image/png'))})])
        toast('Copied')
      } catch { toast(what === 'text' ? 'Select the text and copy it.' : 'Press and hold the image to save or copy it.') }
    }
    const share = navigator.share ? $('button', {onclick: () => navigator.share({title: 'Join my table', url: invite.url}).catch(() => {})}, 'Share…') : null
    m = modal([
      $('h2', {}, 'Add players'),
      $('p', {class: 'muted'}, 'Have them scan this with their phone camera, or choose Join table and paste the code. You will be asked to confirm each person.'),
      canvas, note, text,
      $('div', {class: 'row'}, $('button', {onclick: () => copy('text')}, 'Copy code'), $('button', {onclick: () => copy('image')}, 'Copy image'), share),
      $('div', {class: 'row'}, $('button', {class: 'primary', onclick: () => m.close()}, 'Done'))
    ], {onClose: () => invite?.close()})
    try {
      invite = await table.createInvite()
      if (!modals.includes(m)) { invite.close(); return }
      drawQR(canvas, invite.url); text.value = invite.url; note.textContent = 'Invite is open while this window is open.'
    } catch (e) { note.textContent = 'Could not open an invite: ' + e.message }
  }

  function showJoin(prefill = '') {
    let stopScan = null, busy = false
    const name = $('input', {type: 'text', placeholder: 'Your name', value: nameVal, maxlength: 24, autocomplete: 'nickname'})
    const code = $('textarea', {rows: 3, class: 'code', placeholder: 'Paste the invite code or link here'})
    const status = $('div', {class: 'muted', 'aria-live': 'polite'})
    const video = $('video', {class: 'scan', hidden: true})
    const stop = () => { stopScan?.(); stopScan = null; video.hidden = true }
    const go = async text => {
      if (busy) return
      if (!parseInvite(text)) { status.textContent = 'No table invite found in that.'; return }
      if (!name.value.trim()) { status.textContent = 'Enter your name first.'; name.focus(); return }
      busy = true; stop(); saveName(name.value.trim())
      status.textContent = 'Contacting the table…'
      const off = table.on('state', () => { if (table.status) status.textContent = table.status })
      const slow = setTimeout(() => { if (busy) status.textContent = 'Still waiting. If the host already tapped Done on the invite, ask them to tap Add players again, then rejoin.' }, 15000)   // a closed invite never answers (run 10 P2)
      try { await table.join(text, name.value.trim()); history.replaceState(null, '', location.pathname); m.close() } catch (e) { status.textContent = e.message; busy = false } finally { off(); clearTimeout(slow) }
    }
    const fromImage = async blob => {
      status.textContent = 'Reading image…'
      try { const t = await decodeBlob(blob); t && parseInvite(t) ? (code.value = t, go(t)) : (status.textContent = 'Could not find a QR code in that image.') }
      catch { status.textContent = 'Could not read that image.' }
    }
    const file = $('input', {type: 'file', accept: 'image/*', hidden: true, onchange: () => file.files[0] && fromImage(file.files[0])})
    const scanBtn = cameraAvailable() ? $('button', {onclick: async () => {
      if (stopScan) return stop()
      try { video.hidden = false; stopScan = await startScan(video, t => { stop(); code.value = t; go(t) }); status.textContent = 'Point the camera at the QR code.' }
      catch { video.hidden = true; status.textContent = 'Camera not available. Use a photo or paste instead.' }
    }}, 'Scan with camera') : null
    const onPaste = e => {
      const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'))
      if (f) { e.preventDefault(); fromImage(f) }
    }
    document.addEventListener('paste', onPaste)
    code.addEventListener('input', () => parseInvite(code.value) && go(code.value))
    // whoever came by a link or a scanned code has the code already: only the name is asked, and the rest is a tap away
    const byCode = $('div', {'data-bycode': ''},
      $('div', {class: 'row'}, scanBtn, $('button', {onclick: () => file.click()}, 'Choose photo'), file),
      video, code,
      $('p', {class: 'muted'}, 'You can also paste a screenshot of the QR code anywhere in this window.'))
    const other = prefill ? $('button', {onclick: () => { byCode.style.display = ''; other.remove() }}, 'Use another code') : null
    if (prefill) byCode.style.display = 'none'
    name.addEventListener('keydown', e => { if (e.key === 'Enter' && code.value) { e.preventDefault(); go(code.value) } })
    const m = modal([
      $('h2', {}, 'Join table'), name, byCode, status,
      $('div', {class: 'row'}, $('button', {class: 'primary', onclick: () => go(code.value)}, 'Join'), other, $('button', {onclick: () => { m.close() }}, 'Cancel'))
    ], {onClose: () => { stop(); document.removeEventListener('paste', onPaste)}})
    if (prefill) { code.value = prefill; if (name.value.trim()) go(prefill); else status.textContent = 'Say who you are, then press Join.' }
    return m
  }

  function confirmDialog(title, body, yes, {danger = false} = {}) {
    return new Promise(res => {
      const m = modal([$('h2', {}, title), $('p', {}, body), $('div', {class: 'row'},
        $('button', {class: danger ? 'danger' : 'primary', onclick: () => { m.close(); res(true) }}, yes),
        $('button', {onclick: () => { m.close(); res(false) }}, 'Cancel'))])
    })
  }

  table.on('join-request', req => {
    const m = modal([$('h2', {}, 'Join request'), $('p', {}, `${req.name} wants to join. Confirm?`), $('div', {class: 'row'},
      $('button', {class: 'primary', onclick: () => { req.approve(); m.close(); toast(`${req.name} confirmed`) }}, 'Confirm'),
      $('button', {onclick: () => { req.deny(); m.close() }}, 'Decline'))])
  })

  // ---- render ----
  let membersOpen = null
  /** The panel is rebuilt on every state change; keep whoever is scrolling the page where they were (the rebuild empties it first, and a layout read in between clamps the scroll to the top: the panel "jumps"). */
  const scroller = () => { for (let e = root.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e } return null }
  let heldRender = 0, pressed = 0
  // a button being pressed stays where it is until the click has landed: a rebuild between press and release replaces it, and the browser then drops the click
  root.addEventListener('pointerdown', e => { pressed = e.target.closest && e.target.closest('button, summary, label, input[type=checkbox]') ? Date.now() : 0 }, true)
  root.addEventListener('click', () => { pressed = 0 }, true)
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { setTimeout(() => { pressed = 0 }, 60) }, true)
  // a drop-down whose list is open stays too: replacing it shuts the list under the person's finger. The list is open from the press until a choice, a press or key elsewhere, or 15 s (a phone does not say when its list is dismissed)
  let picking = null
  const isPicking = () => !!picking && picking.el.isConnected && Date.now() - picking.at < 15000
  root.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('select'); if (el && !el.disabled && !(isPicking() && picking.el === el)) picking = {el, at: Date.now()}; else picking = null }, true)
  root.addEventListener('keydown', e => { if (e.target.tagName === 'SELECT' && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.target.disabled) { if (e.key !== 'Enter' || !isPicking()) picking = {el: e.target, at: Date.now()}; else picking = null } else picking = null }, true)
  for (const ev of ['change', 'focusout']) root.addEventListener(ev, e => { if (picking && e.target === picking.el) picking = null }, true)
  document.addEventListener('pointerdown', e => { if (!root.contains(e.target)) picking = null }, true)
  let took = 0, drawn = 0, due = 0, frame = 0
  function render() {
    clearTimeout(due); cancelAnimationFrame(frame); due = frame = 0
    // an element marked data-hold="<time>" is in the middle of a gesture (painting a map): nothing around it may move until it ends, or the rest of the stroke lands somewhere else. Four seconds without news and the mark no longer counts.
    const hold = root.querySelector('[data-hold]')
    if ((hold && Date.now() - Number(hold.dataset.hold) < 4000) || (pressed && Date.now() - pressed < 2000) || isPicking()) { if (!heldRender) heldRender = setTimeout(() => { heldRender = 0; render() }, pressed ? 80 : 250); return }
    const began = performance.now(), sc = scroller(), top = sc ? sc.scrollTop : 0
    // a control marked data-keep="<key>" keeps what the person chose or typed (and the focus) through the rebuild; without it a redraw between choosing and tapping silently put the default back
    // `own` is the value the game itself drew: when that has changed (a roll, another device) the game's new value stands, unless the person is typing in it
    const own = e => e.tagName === 'SELECT' ? ([...e.options].find(o => o.defaultSelected) || {value: ''}).value : e.defaultValue
    const kept = new Map([...root.querySelectorAll('[data-keep]')].map(e => [e.dataset.keep, {v: e.value, own: own(e), focus: e === document.activeElement, a: e.selectionStart, b: e.selectionEnd}]))
    const was = document.activeElement, label = was && was.tagName === 'SELECT' && !was.dataset.keep && root.contains(was) ? was.getAttribute('aria-label') : null
    renderNow()
    if (label) { const same = [...root.querySelectorAll('select[aria-label]')].filter(e => e.getAttribute('aria-label') === label); if (same.length === 1) same[0].focus({preventScroll: true}) }
    for (const e of root.querySelectorAll('[data-keep]')) {
      const k = kept.get(e.dataset.keep); if (!k) continue
      if (e.tagName === 'SELECT' ? own(e) === k.own && [...e.options].some(o => o.value === k.v) : k.focus || own(e) === k.own) e.value = k.v
      if (k.focus) { e.focus({preventScroll: true}); if (k.a != null) try { e.setSelectionRange(k.a, k.b) } catch {} }
    }
    if (sc && sc.scrollTop !== top) sc.scrollTop = top
    drawn = performance.now(); took = drawn - began
  }
  function renderNow() {
    const v = table.view()
    if (!table.active || !v.ready || v.closed) root.replaceChildren()
    if (!table.active) return root.append(home())
    if (!v.ready) return root.append($('div', {class: 'card'}, $('p', {}, 'Connecting and syncing…'), $('p', {class: 'muted'}, 'If this stays here, nobody else from the table is online right now.'), $('button', {onclick: leave}, 'Leave')))
    if (v.closed) return root.append($('div', {class: 'card'}, $('h2', {}, v.title), $('p', {}, 'This table has been closed.'), $('button', {class: 'primary', onclick: () => table.forget()}, 'Done')))
    const roster = $('div', {class: 'card'}, (() => {
        // on a phone the roster folds to one line so the game (the map) comes into view; the choice survives re-renders
        const open = membersOpen != null ? membersOpen : !(matchMedia('(max-width:600px)').matches || (v.game && v.game.map))   // folded on a phone, and once a game board is up (it needs the screen)
        const body = [
          $('ul', {class: 'members'}, v.members.map(m => $('li', {},
            $('span', {class: 'dot ' + (m.online ? 'on' : 'off'), title: m.online ? 'connected' : 'not connected'}),
            $('span', {class: 'who'}, m.name + (m.me ? ' (you)' : '')),
            m.host ? $('span', {class: 'badge host'}, 'host') : null,
            v.iAmHost && !m.me ? $('button', {class: 'small', onclick: async () => { if (await confirmDialog('Hand over host?', `${m.name} will become the host and can close the table.${table.game && table.game.hostNote ? ' ' + table.game.hostNote : ''}`, 'Hand over')) table.submit('handoff', {to: m.uid}) }}, 'Make host') : null))),
          $('div', {class: 'row'}, $('button', {onclick: showInvite}, 'Add players'), $('button', {onclick: leave}, 'Leave'),
            v.iAmHost ? $('button', {class: 'danger', onclick: async () => { if (await confirmDialog('Close table?', 'This ends the table for everyone.', 'Close table', {danger: true})) table.submit('close') }}, 'Close table') : null)]
        const d = $('details', {class: 'roster', ...(open ? {open: ''} : {})},
          $('summary', {}, $('span', {class: 'between'}, $('h2', {}, v.title), $('span', {class: 'badge'}, (v.iAmHost ? 'Host' : 'Player') + ' · ' + v.members.filter(m => m.online).length + ' here'))), ...body)
        d.querySelector('summary').addEventListener('click', () => { membersOpen = !d.open })   // the click runs before the element flips
        return d })())
    const panel = renderGame ? renderGame({table, view: v, $}) : null
    // a game can lay the table out itself: a panel with takeRoster() places the roster card, and one that is already on screen is not moved (a canvas in it keeps its touches)
    if (panel && panel.takeRoster) {
      panel.takeRoster(roster)
      if (panel.parentNode === root) { for (const c of [...root.childNodes]) if (c !== panel) c.remove() } else root.replaceChildren(panel)
    } else root.replaceChildren(...[roster, panel].filter(Boolean))
  }

  async function leave() {
    const picks = table.game && typeof table.game.leaveChoices === 'function' ? table.game.leaveChoices(table.view()) : [];   // a game can offer to hand its role over first: [{uid, name}]
    if (picks.length && typeof table.game.leaveHandoff === 'function') {
      const r = await new Promise(res => { const m = modal([$('h2', {}, 'Hand over before you leave?'), $('p', {}, 'You run this table. Pick who takes over; you leave once they accept.'),
        ...picks.slice(0, 5).map(p => $('div', {class: 'row'}, $('button', {class: 'primary', 'data-handoff': p.uid, onclick: () => { m.close(); res(p) }}, 'Hand over to ' + p.name + ' and leave'))),
        $('div', {class: 'row'}, $('button', {class: 'danger', onclick: () => { m.close(); res('anyway') }}, 'Leave without handing over'), $('button', {onclick: () => { m.close(); res(null) }}, 'Cancel'))]) })
      if (!r) return
      if (r !== 'anyway') { try { table.game.leaveHandoff(table, r.uid); toast(`Offer sent to ${r.name}. You leave when they accept.`) } catch (e) { toast('Could not send the offer: ' + e.message) } return }
    }
    const note = table.game && typeof table.game.leaveNote === 'function' ? table.game.leaveNote(table.view()) : '';   // a game can warn when this person leaving leaves others without something they need
    if (await confirmDialog('Leave table?', (note ? note + ' ' : '') + (table.view().members.some(m => !m.me && m.online) ? 'Others stay at the table. You can rejoin with a new invite.' : 'You can rejoin with a new invite.'), 'Leave', note ? {danger: true} : undefined)) table.leave()
  }

  function home() {
    const name = $('input', {type: 'text', placeholder: 'Your name', value: nameVal, maxlength: 24, autocomplete: 'nickname', oninput: () => saveName(name.value)})
    return $('div', {class: 'card'}, $('h2', {}, 'Table'), $('p', {class: 'muted'}, 'Start a table on this device, or join one that someone else started. No account and no server of ours.'),
      name,
      $('div', {class: 'row'}, $('button', {class: 'primary', onclick: () => { saveName(name.value.trim()); doStart() }}, 'Start table'), $('button', {onclick: () => { saveName(name.value.trim()); showJoin() }}, 'Join table')))
  }

  // Said once, in a line that stays until it is put away and stops nothing
  const told = new Set()
  function say(text) {
    if (!text || told.has(text)) return
    told.add(text)
    const line = $('div', {class: 'gt notice', role: 'status'}, $('span', {}, text), $('button', {onclick: () => line.remove()}, 'OK'))
    document.body.append(line)
  }
  table.on('state', () => { const v = table.view(); if (v.persistError) say('This device is full. The game goes on, but a reload loses it.'); say(v.versionNote) })
  /* Many actions in a row (a scene that opens, computer players) are drawn once, in the next frame. Where drawing is slow, at least as much time as it took is left free before the next, for what moves on the board. What the page itself asks for (a tap, a choice) is drawn at once, with all that waited. */
  const soon = () => {
    if (due || frame) return
    const wait = Math.min(250, Math.max(0, drawn + took - performance.now()))
    const go = () => { due = 0; if (document.hidden) return render(); frame = requestAnimationFrame(() => { frame = 0; render() }); due = setTimeout(render, 200) }   // the frame may never come (a page behind another)
    if (wait > 4) due = setTimeout(go, wait); else go()
  }
  table.on('state', how => { if (how && how.ops) soon(); else render() })
  render()
  table.resume().then(ok => { if (!ok) fromHash() }).catch(e => { console.error(e); toast('Could not resume the table: ' + e.message) })
  function fromHash() {
    if (parseInvite(location.hash) && !table.active) showJoin(decodeURIComponent(location.hash.slice(1)))
  }
  addEventListener('hashchange', fromHash)
  return table
}
