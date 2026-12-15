// QR draw/decode helpers (DOM). Camera is optional: photo, pasted image and pasted text all go through the same decoder.
import {jsQR, qrcode} from '../../vendor/table-vendor.js'

export function drawQR(canvas, text, px = 300) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make()
  const n = qr.getModuleCount(), margin = 4, scale = Math.max(2, Math.floor(px / (n + 2 * margin)))
  canvas.width = canvas.height = (n + 2 * margin) * scale
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#000'
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect((k + margin) * scale, (r + margin) * scale, scale, scale)
}

const work = document.createElement('canvas')
function decodeSource(src, w, h, max = 1000) {
  const s = Math.min(1, max / Math.max(w, h))
  work.width = Math.max(1, Math.round(w * s)); work.height = Math.max(1, Math.round(h * s))
  const c = work.getContext('2d', {willReadFrequently: true})
  c.drawImage(src, 0, 0, work.width, work.height)
  const img = c.getImageData(0, 0, work.width, work.height)
  return jsQR(img.data, img.width, img.height, {inversionAttempts: 'attemptBoth'})?.data || null
}

export async function decodeBlob(blob) {
  const bmp = await createImageBitmap(blob)
  try { return decodeSource(bmp, bmp.width, bmp.height) || decodeSource(bmp, bmp.width, bmp.height, 600) } finally { bmp.close?.() }
}

export const cameraAvailable = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext)

export async function startScan(video, onText) {
  const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}}, audio: false})
  video.srcObject = stream; video.setAttribute('playsinline', ''); video.muted = true
  await video.play()
  let on = true
  const tick = () => {
    if (!on) return
    if (video.readyState >= 2 && video.videoWidth) {
      const t = decodeSource(video, video.videoWidth, video.videoHeight, 700)
      if (t) { onText(t); return }
    }
    setTimeout(() => requestAnimationFrame(tick), 120)
  }
  tick()
  return () => { on = false; stream.getTracks().forEach(t => t.stop()); video.srcObject = null }
}
