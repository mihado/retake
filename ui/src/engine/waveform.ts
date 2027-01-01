import type { SceneEngine } from './player'
import * as T from './timing'

const NOTE_COLOUR = (n: { status?: string }) => ({ open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' } as Record<string, string>)[n.status || ''] || '#2F6BFF'

export function drawWaveform(e: SceneEngine, g: CanvasRenderingContext2D, w: number, h: number, d: number) {
  const { ink, fill, muted, acc } = e.colors
  const PAD = 6
  const X = (t: number) => PAD + (Math.max(0, Math.min(d, t)) / d) * (w - 2 * PAD)
  const head = e.filmMode ? e.filmTime() : e.time
  const px = X(head)
  g.fillStyle = muted
  g.globalAlpha = 0.45
  if (e.filmMode) { for (const r of e.filmRows) g.fillRect(Math.round(X(r.start)), 0, 1, 5) }
  else { for (const a of e.shots) g.fillRect(Math.round(X(a.t)), 0, 1, 5) }
  g.globalAlpha = 1
  const mid = h / 2, amp = Math.max(10, h / 2 - 2)
  const bar = (x: number, val: number) => {
    const a = Math.max(1, Math.min(1, val) * amp)
    g.fillStyle = ink
    g.globalAlpha = x <= px ? 0.95 : 0.26
    g.fillRect(x, mid - a, 1.5, a * 2)
  }
  if (e.filmMode) {
    const pk = e.filmWave?.peaks || []
    const rate = e.filmWave?.rate || 20
    if (pk.length) {
      let mx = 0
      for (const p of pk) if (p > mx) mx = p
      if (mx <= 0) mx = 1
      for (let x = Math.floor(PAD); x < w - PAD; x += 2) {
        const ta = ((x - PAD) / (w - 2 * PAD)) * d, tb = ((x + 2 - PAD) / (w - 2 * PAD)) * d
        const k0 = Math.max(0, Math.floor(ta * rate)), k1 = Math.min(pk.length, Math.max(k0 + 1, Math.ceil(tb * rate)))
        let p = 0
        for (let k = k0; k < k1; k++) p = Math.max(p, pk[k] || 0)
        bar(x, p / mx)
      }
    }
  } else {
    let pmax = 0
    const peaksOf: { t0: number; dur: number; peaks: number[] | null }[] = []
    for (const r of e.timed) {
      if (r.x.kind !== 'say' || r.x.translation === 'missing') continue
      const made = e.shapes.get(T.voiceKey(T.nowSaid(r.x, e.wording, e.verdicts)))
      const peaks = made?.peaks || null
      if (peaks) for (const p of peaks) if (p > pmax) pmax = p
      peaksOf.push({ t0: r.start, dur: r.dur, peaks })
    }
    if (pmax <= 0) pmax = 1
    for (const s of peaksOf) {
      const x0 = X(s.t0), x1 = X(s.t0 + s.dur)
      if (x1 < PAD || x0 > w - PAD) continue
      if (!s.peaks) {
        g.fillStyle = fill
        g.fillRect(Math.max(PAD, x0), mid - 1, Math.max(1, Math.min(w - PAD, x1) - Math.max(PAD, x0) - 1), 2)
        continue
      }
      const xa = Math.max(PAD, Math.floor(x0)), xb = Math.min(w - PAD, x1)
      for (let x = xa; x < xb; x += 2) {
        const ta = ((x - PAD) / (w - 2 * PAD)) * d, tb = ((x + 2 - PAD) / (w - 2 * PAD)) * d
        const k0 = Math.max(0, Math.floor(((ta - s.t0) / s.dur) * s.peaks.length))
        const k1 = Math.min(s.peaks.length, Math.max(k0 + 1, Math.ceil(((tb - s.t0) / s.dur) * s.peaks.length)))
        let p = 0
        for (let k = k0; k < k1; k++) p = Math.max(p, s.peaks[k])
        bar(x, p / pmax)
      }
    }
  }
  g.globalAlpha = 1
  e.barMarks = []
  const marks = e.filmMode ? e.filmNoteMarks() : e.marksCache
  for (const m of marks) {
    const x = X(m.t), y = 7
    if (x < PAD - 6 || x > w - PAD + 6) continue
    const col = NOTE_COLOUR(m.n)
    const full = m.n.status === 'open' || m.n.status === 'still_there'
    g.globalAlpha = m.gone ? 0.5 : 1
    g.beginPath()
    g.arc(x, y, e.openLineId != null && m.n.line_id === e.openLineId ? 4.5 : 3.5, 0, Math.PI * 2)
    g.lineWidth = 1.4
    if (full) { g.fillStyle = col; g.fill() } else { g.strokeStyle = col; g.stroke() }
    g.globalAlpha = 1
    e.barMarks.push({ x, y, n: m.n, t: m.t })
  }
  g.fillStyle = acc
  g.fillRect(px - 1, 0, 2, h)
  g.beginPath()
  g.moveTo(px - 5, 0)
  g.lineTo(px + 5, 0)
  g.lineTo(px + 5, 5)
  g.lineTo(px, 10)
  g.lineTo(px - 5, 5)
  g.closePath()
  g.fill()
}
