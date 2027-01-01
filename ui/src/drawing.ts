import { getStroke } from 'perfect-freehand'
export type Shape =
  | { type: 'pen'; color: string; pts: [number, number][] }
  | { type: 'arrow' | 'box' | 'circle'; color: string; a: [number, number]; b: [number, number] }

export type DrawTool = 'pen' | 'arrow' | 'box' | 'circle'

export function paintStrokes(g: CanvasRenderingContext2D, strokes: Shape[], w: number, h: number, lw?: number) {
  g.lineWidth = lw ?? Math.max(2, w / 260)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const s of strokes) {
    g.strokeStyle = g.fillStyle = s.color
    g.beginPath()
    if (s.type === 'pen') {
      // the pencil is perfect-freehand (PARTS.md): an outline from the same points the server keeps
      if (s.pts.length < 2) continue
      const px = s.pts.map(([x, y]) => [x * w, y * h] as [number, number])
      const outline = getStroke(px, { size: Math.max(3, w * 0.007), thinning: 0.6, smoothing: 0.5, streamline: 0.5, simulatePressure: true })
      if (outline.length > 2) {
        g.beginPath()
        g.moveTo(outline[0][0], outline[0][1])
        for (let i = 1; i < outline.length; i++) {
          const p0 = outline[i - 1], p1 = outline[i]
          g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        }
        g.closePath()
        g.fillStyle = s.color
        g.fill()
      }
      continue
    }
    const [ax, ay] = [s.a[0] * w, s.a[1] * h]
    const [bx, by] = [s.b[0] * w, s.b[1] * h]
    if (s.type === 'box') g.strokeRect(ax, ay, bx - ax, by - ay)
    else if (s.type === 'circle') {
      g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, 7)
      g.stroke()
    } else {
      g.moveTo(ax, ay)
      g.lineTo(bx, by)
      g.stroke()
      const a = Math.atan2(by - ay, bx - ax)
      const r = g.lineWidth * 4
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(bx - r * Math.cos(a - 0.45), by - r * Math.sin(a - 0.45))
      g.lineTo(bx - r * Math.cos(a + 0.45), by - r * Math.sin(a + 0.45))
      g.fill()
    }
  }
}

export function drawStrokesToCanvas(canvas: HTMLCanvasElement, strokes: Shape[]) {
  const box = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const w = Math.max(1, Math.round(box.width)), h = Math.max(1, Math.round(box.height))
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const g = canvas.getContext('2d')
  if (!g) return
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  paintStrokes(g, strokes, w, h, Math.max(2.2, w / 380))
}

/** a JPEG of the picture on screen with the drawing on it (what the editor sees) */
export function snapshotPicture(img: HTMLImageElement | null | undefined, strokes: Shape[]): string | null {
  if (!img || !img.naturalWidth || !img.naturalHeight) return null
  const vw = img.naturalWidth, vh = img.naturalHeight
  const s = Math.min(1, 1280 / Math.max(vw, vh))
  const W = Math.round(vw * s), H = Math.round(vh * s)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  if (!g) return null
  try {
    g.drawImage(img, 0, 0, W, H)
    paintStrokes(g, strokes, W, H, Math.max(3, W / 200))
    return cv.toDataURL('image/jpeg', 0.86)
  } catch {
    return null
  }
}

/** a JPEG of the video frame on screen with the drawing on it */
export function snapshotVideo(video: HTMLVideoElement | null | undefined, strokes: Shape[]): string | null {
  if (!video || !video.videoWidth || !video.videoHeight) return null
  const vw = video.videoWidth, vh = video.videoHeight
  const s = Math.min(1, 1280 / Math.max(vw, vh))
  const W = Math.round(vw * s), H = Math.round(vh * s)
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const g = cv.getContext('2d')
  if (!g) return null
  try {
    g.drawImage(video, 0, 0, W, H)
    paintStrokes(g, strokes, W, H, Math.max(3, W / 200))
    return cv.toDataURL('image/jpeg', 0.86)
  } catch { return null }
}
