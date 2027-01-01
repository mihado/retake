import type { SceneEngine } from './player'
import type * as T from './timing'

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e
}

export function applyCameraOn(e: SceneEngine, a: T.TimedShot, t: number) {
    const img = e.imgEl
    const clip = e.dom?.clip
    const clear = () => {
      if (img && img.style.transform) { img.style.transform = ''; img.style.transformOrigin = '' }
      if (clip && clip.style.transform) { clip.style.transform = ''; clip.style.transformOrigin = '' }
    }
    const s = a.s, cam = s.camera
    if (!e.playing || !cam || !cam.from || !cam.to || cam.move === 'hold') { clear(); return }
    const dur = Math.max(0.01, (cam.at?.[1] ?? (a.end - a.t)) - (cam.at?.[0] ?? 0))
    const local = (t - a.t) - (cam.at?.[0] ?? 0)
    let p = Math.max(0, Math.min(1, local / dur))
    if (cam.ease === 'in-out') p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
    const A = cam.from, B = cam.to
    const mix = (i: number) => (+A[i] || 0) + ((+B[i] || 0) - (+A[i] || 0)) * p
    const x = mix(0), y = mix(1), w = Math.max(0.01, mix(2)), h = Math.max(0.01, mix(3))
    const tr = `translate(${(-x / w) * 100}%, ${(-y / h) * 100}%) scale(${1 / w}, ${1 / h})`
    for (const e of [img, clip]) {
      if (!e) continue
      e.style.transformOrigin = '0 0'
      e.style.transform = tr
    }
  }

export function drawDirOn(e: SceneEngine, a: T.TimedShot | null) {
  const svg = e.dom?.svg
  if (!svg) return
  while (svg.firstChild) svg.removeChild(svg.firstChild)
  const on = !e.filmMode && e.dirOn && !e.playing && !!a
  if (!on || !a) { svg.style.display = 'none'; return }
  const s = a.s
  const stage = e.dom!.stage
  const w = stage.clientWidth, h = stage.clientHeight
  if (!w || !h) { svg.style.display = 'none'; return }
  svg.style.display = 'block'
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  const r = { x: 0, y: 0, w, h }
  const P = (x: number, y: number): [number, number] => [r.x + (+x || 0) * r.w, r.y + (+y || 0) * r.h]
  const fs = Math.max(10, Math.min(15, Math.min(r.w, r.h) * 0.026))
  const chip = (x: number, y: number, text: string, color = '#fff', bg = 'rgba(18,18,20,.82)', align: 'left' | 'right' | 'center' = 'left', parent: Element = svg): [number, number, number, number] => {
    const pad = fs * 0.5, cw = text.length * fs * 0.56 + pad * 2, ch = fs * 1.55
    let px = x, py = y
    if (align === 'right') px -= cw; else if (align === 'center') px -= cw / 2
    px = Math.max(r.x + 4, Math.min(r.x + r.w - cw - 4, px))
    py = Math.max(r.y + 4, Math.min(r.y + r.h - ch - 4, py))
    parent.append(svgEl('rect', { x: px, y: py, width: cw, height: ch, rx: 4, fill: bg }))
    const t = svgEl('text', { x: px + pad, y: py + ch * 0.7, fill: color, 'font-size': fs, 'font-family': 'system-ui, sans-serif', 'font-weight': 600 })
    t.textContent = text
    parent.append(t)
    return [px, py, cw, ch]
  }
  const head = (x1: number, y1: number, x2: number, y2: number, color: string, width = 2.6, dash = '', parent: Element = svg, hl = Math.max(9, fs * 0.65)) => {
    if (Math.hypot(x2 - x1, y2 - y1) < 2) return
    const ang = Math.atan2(y2 - y1, x2 - x1)
    const bx = x2 - Math.cos(ang) * hl, by = y2 - Math.sin(ang) * hl
    const line = (col: string, lw: number) => svgEl('line', { x1, y1, x2: bx, y2: by, stroke: col, 'stroke-width': lw, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) })
    parent.append(line('rgba(255,255,255,.9)', width + 2.4), line(color, width))
    const nx = -Math.sin(ang), ny = Math.cos(ang), hw = hl * 0.46
    const pts: [number, number][] = [[x2, y2], [bx + nx * hw, by + ny * hw], [bx - nx * hw, by - ny * hw]]
    parent.append(svgEl('polygon', { points: pts.map((p) => p.map((v) => +v.toFixed(1)).join(',')).join(' '), fill: color, stroke: 'rgba(255,255,255,.95)', 'stroke-width': 1.5 }))
  }
  const cam = s.camera
  if (cam && cam.from && cam.to && cam.move !== 'hold') {
    const A = cam.from, B = cam.to
    const fr = (arr: number[]) => [r.x + arr[0] * r.w, r.y + arr[1] * r.h, arr[2] * r.w, arr[3] * r.h]
    for (const [arr, strong] of [[A, true], [B, false]] as [number[], boolean][]) {
      if (!arr) continue
      const [x, y, cw, ch] = fr(arr)
      const col = strong ? '#3AD1FF' : 'rgba(58,209,255,.55)'
      const rect = (stroke: string, sw: number) => svgEl('rect', { x, y, width: cw, height: ch, fill: 'none', stroke, 'stroke-width': sw, 'stroke-dasharray': strong ? `${fs * 0.6} ${fs * 0.4}` : `${fs * 0.3} ${fs * 0.4}`, rx: 2 })
      svg.append(rect('rgba(255,255,255,.85)', strong ? 4.2 : 3), rect(col, strong ? 2.4 : 1.5))
    }
    for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const ax = r.x + (A[0] + cx * A[2]) * r.w, ay = r.y + (A[1] + cy * A[3]) * r.h
      const bx = r.x + (B[0] + cx * B[2]) * r.w, by = r.y + (B[1] + cy * B[3]) * r.h
      head(ax, ay, bx, by, '#3AD1FF', 2.2)
    }
  }
  const layerY = (l: { what?: string; speed?: number; to?: string }, i: number) => {
    const t = String(l.what || '').toLowerCase()
    let y = 0.58
    if (/(water|lake|river|sea|wave|rapids|stream|white water|reflection|hull)/.test(t)) y = 0.78
    else if (/(hill|mountain|mist|cloud|sky|rain|forest|tree|roof|horizon|far)/.test(t)) y = 0.31
    else if (/(ground|earth|road|path|floor|bank|grass|field|gravel|shore)/.test(t)) y = 0.72
    else if (/(fire|smoke|lamp|light|ember)/.test(t)) y = 0.52
    return Math.max(0.12, Math.min(0.88, y + (i % 2 ? 0.08 : 0) - (i > 2 ? 0.06 : 0)))
  }
  const placed: number[][] = []
  const overlaps = (a2: number[], b: number[], m = 4) => !(a2[0] + a2[2] + m <= b[0] || b[0] + b[2] + m <= a2[0] || a2[1] + a2[3] + m <= b[1] || b[1] + b[3] + m <= a2[1])
  const figureWords = /\b(anya|grandmother|grandfather|father|mother|uncle|aunt|sister|brother|man|woman|boy|girl|baby|child|children|people|person|figure|someone|soldier|men|women|villager|boatman|she|he|they|him|her)\b/i
  const placeMoveLabel = (text: string, x1: number, y1: number, x2: number, y2: number, isFigure: boolean) => {
    const pad = fs * 0.5, cw = text.length * fs * 0.56 + pad * 2, ch = fs * 1.55
    const ang = Math.atan2(y2 - y1, x2 - x1), cx0 = Math.cos(ang), sy0 = Math.sin(ang)
    const away = [-cx0, -sy0], p1 = [-sy0, cx0], p2 = [sy0, -cx0]
    const dirs = [away, p1, p2, [away[0] * 0.7 + p1[0] * 0.7, away[1] * 0.7 + p1[1] * 0.7], [away[0] * 0.7 + p2[0] * 0.7, away[1] * 0.7 + p2[1] * 0.7], [p1[0] * 0.7 + cx0 * 0.7, p1[1] * 0.7 + sy0 * 0.7], [p2[0] * 0.7 + cx0 * 0.7, p2[1] * 0.7 + sy0 * 0.7]]
    const gaps = isFigure ? [50, 66, 84, 102, 118] : [12, 20, 32, 45, 110, 120]
    for (const gap of gaps) for (const [dx, dy] of dirs) {
      const len = Math.hypot(dx, dy)
      if (len < 0.2) continue
      const nx = dx / len, ny = dy / len, ext = Math.abs(nx) * cw / 2 + Math.abs(ny) * ch / 2
      const cx = x1 + nx * (gap + ext), cy = y1 + ny * (gap + ext), box = [cx - cw / 2, cy - ch / 2, cw, ch]
      if (box[0] < r.x + 4 || box[1] < r.y + 4 || box[0] + cw > r.x + r.w - 4 || box[1] + ch > r.y + r.h - 4) continue
      if (placed.some((b) => overlaps(box, b))) continue
      placed.push(box)
      return { box, gap }
    }
    const cx = Math.max(r.x + 4 + cw / 2, Math.min(r.x + r.w - 4 - cw / 2, x1 + 16)), cy = Math.max(r.y + 4 + ch / 2, Math.min(r.y + r.h - 4 - ch / 2, y1))
    const box = [cx - cw / 2, cy - ch / 2, cw, ch]
    placed.push(box)
    return { box, gap: 16 }
  }
  for (const m of s.moves || []) {
    if (!m || !m.from || !m.to) continue
    const [x1, y1] = P(m.from[0], m.from[1]), [x2, y2] = P(m.to[0], m.to[1])
    const g = svgEl('g')
    const ttl = svgEl('title')
    ttl.textContent = [m.who, m.how].filter(Boolean).join(': ') || 'start'
    g.append(ttl)
    head(x1, y1, x2, y2, '#FF4D3A', 3.4, '', g, 18)
    g.append(svgEl('circle', { cx: x1, cy: y1, r: 4.5, fill: '#FF4D3A', stroke: '#fff', 'stroke-width': 1.5 }))
    const dur = Math.max(0, (+(m.at?.[1] ?? 0)) - (+(m.at?.[0] ?? 0)))
    const text = `start${dur > 0 ? ` · ${dur.toFixed(1)} s` : ''}`
    const isFigure = figureWords.test(String(m.who || ''))
    const { box, gap } = placeMoveLabel(text, x1, y1, x2, y2, isFigure)
    chip(box[0], box[1], text, '#fff', 'rgba(255,77,58,.92)', 'left', g)
    if (isFigure || gap > 26) {
      const ex = Math.max(box[0], Math.min(box[0] + box[2], x1))
      const ey = Math.max(box[1], Math.min(box[1] + box[3], y1))
      const seg = (col: string, lw: number) => svgEl('line', { x1: ex, y1: ey, x2: x1, y2: y1, stroke: col, 'stroke-width': lw, 'stroke-linecap': 'round' })
      g.append(seg('rgba(255,255,255,.75)', 2.6), seg('#74777c', 1.2))
    }
    svg.append(g)
  }
  ;(s.layers || []).forEach((l, i) => {
    if (!l) return
    const dir = String(l.to || 'right').toLowerCase()
    const sp = `${l.what || ''} ${l.speed != null ? `${l.speed} %/s` : ''}`.trim()
    const pad = fs * 0.5, tw = sp.length * fs * 0.56 + pad * 2, th = fs * 1.55, margin = 8, ahl = Math.max(8, fs * 0.55)
    if (dir === 'left' || dir === 'right') {
      const y = r.y + r.h * layerY(l, i)
      const right = dir === 'right'
      const bx = right ? r.x + r.w - margin - tw : r.x + margin
      const by = Math.max(r.y + margin, Math.min(r.y + r.h - margin - th, y - th / 2))
      const cy = by + th / 2, ar = Math.max(16, fs * 1.4)
      chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left')
      if (right) head(bx - ar - 4, cy, bx - 4, cy, '#FFD23F', 2.2, '', svg, ahl)
      else head(bx + tw + 4, cy, bx + tw + ar + 4, cy, '#FFD23F', 2.2, '', svg, ahl)
    } else if (dir === 'up' || dir === 'down') {
      const down = dir === 'down'
      const x = r.x + r.w * (0.18 + 0.16 * (i % 4))
      const bx = Math.max(r.x + margin, Math.min(r.x + r.w - margin - tw - 24, x - tw / 2))
      const by = down ? r.y + r.h - margin - th : r.y + margin
      const cy = by + th / 2, ar = Math.max(16, fs * 1.4), ax = bx + tw + 8
      chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left')
      if (down) head(ax, cy - ar / 2, ax, cy + ar / 2, '#FFD23F', 2.2, '', svg, ahl)
      else head(ax, cy + ar / 2, ax, cy - ar / 2, '#FFD23F', 2.2, '', svg, ahl)
    }
  })
  const dur = Number(a.end - a.t) || Number(s.secs) || 0
  const parts = [s.size, s.angle, s.lens, cam?.move, dur ? `${dur.toFixed(1)} s` : ''].map((v) => String(v || '').trim()).filter(Boolean)
  if (parts.length) chip(r.x + fs * 0.7, r.y + r.h - fs * 2.25, parts.join(' · '), '#fff', 'rgba(18,18,20,.82)')
}
