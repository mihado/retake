import { diffWords } from 'diff'
import type { FilmData, Line, Note, SceneScript, Shot, Verdict, Wording } from '../types'
import type { VoiceReq } from '../api'

export type Shape = { dur: number; peaks: number[] }
export type Shapes = Map<string, Shape>

export const same = (t?: string) => String(t || '').normalize('NFC').replace(/\s+/g, ' ').trim()

export function joined(x: Line, without: string) {
  return (x.parts || []).filter(([k]) => k !== without).map(([, t]) => t).join(' ')
}

export function changed(x: Line, translation?: string) {
  return !translation && (x.kind === 'cut' || !!(x.parts && x.parts.length))
}

export function oldWords(x: Line) {
  return x.kind === 'cut' ? x.text || joined(x, '+')
    : x.parts?.length ? joined(x, '+')
      : x.earlier?.length ? (x.earlier[x.earlier.length - 1].was || x.text || '')
        : x.text || ''
}

export function changedByUs(x: Line, verdicts: Record<string, Verdict>, agent?: string): boolean {
  if (x.kind === 'cut') return false
  if (verdicts[x.id]?.verdict) return false
  const earlier = x.earlier || []
  const old = oldWords(x)
  const realChange = diffWords(old, x.text || '').some((p) => p.added || p.removed)
  if (earlier.length) return !!agent && earlier[earlier.length - 1].who === agent && realChange
  return !!(x.parts && x.parts.length) && (realChange || !old)
}

export const mineNow = (x: Line, wording: Record<string, Wording>) => wording[x.id]?.own || ''

export function nowText(x: Line, wording: Record<string, Wording>, verdicts: Record<string, Verdict>, translation?: string) {
  return mineNow(x, wording) || (x.kind !== 'cut' && (changed(x, translation) || !!x.earlier?.length) && verdicts[x.id]?.verdict === 'old' ? oldWords(x) : x.text) || ''
}

export const takeOf = (x: Line, wording: Record<string, Wording>) => wording[x.id]?.take ?? (+(x.take || 0))
export const hasOld = (x: Line) => changed(x) || (!!x.earlier?.length && x.kind !== 'cut')

export function nowSaid(x: Line, wording: Record<string, Wording>, verdicts: Record<string, Verdict>): VoiceReq {
  const w = wording[x.id]
  const mine = mineNow(x, wording)
  const which = mine ? 'text' : (hasOld(x) && x.kind !== 'cut' && verdicts[x.id]?.verdict === 'old' ? 'old' : 'new')
  const take = w?.take ?? (hasOld(x) && x.kind !== 'cut' && verdicts[x.id]?.verdict === 'old' ? 0 : takeOf(x, wording))
  return {
    line: x.id,
    ...(w?.say_as ? { how: w.say_as } : {}),
    which,
    ...(mine ? { text: mine } : {}),
    take,
  }
}

export const voiceKey = (req: VoiceReq) => JSON.stringify(req)

export function lineOf(data: SceneScript, id: string | number): Line | undefined {
  return data.lines.find((x) => String(x.id) === String(id))
}

export function lineLength(x: Line, wording: Record<string, Wording>, verdicts: Record<string, Verdict>, shapes: Shapes, translation?: string) {
  const key = voiceKey(nowSaid(x, wording, verdicts))
  const made = shapes.get(key)
  if (x.kind === 'pause') return wording[x.id]?.pause_before ?? (+(x.secs || 1.5))
  return made?.dur || Math.max(1, nowText(x, wording, verdicts, translation).length / 14)
}

export type TimedShot = { s: Shot; t: number; end: number; idx: number }
export type TimedLine = { x: Line; start: number; dur: number; end: number; silence: number; over: number }

export type TimingCtx = {
  data: SceneScript
  wording: Record<string, Wording>
  verdicts: Record<string, Verdict>
  shapes: Shapes
  board?: string
}

const onBoard = (ctx: TimingCtx, s: Shot) => !ctx.board || (s.board || '') === ctx.board

export function shotsAt(ctx: TimingCtx): TimedShot[] {
  const { data, wording, verdicts, shapes } = ctx
  let t = 0
  const out: TimedShot[] = []
  data.shots.forEach((s, idx) => {
    if (!onBoard(ctx, s)) return
    const said = (s.lines || []).map((id) => lineOf(data, id)).filter(Boolean) as Line[]
    const sum = said.reduce((a, x) => {
      const denom = Math.max(1, (x.shots || []).filter((i) => String(i).startsWith(`${s.board || ''}`)).length)
      return a + (lineLength(x, wording, verdicts, shapes, data.translation) + 0.35) / denom
    }, 0)
    const last = s.gap ? (sum || 1) : Math.max(+(s.secs || 3), sum)
    const a = { s, t, end: t + last, idx }
    t = a.end
    out.push(a)
  })
  return out
}

const linesOf = (ctx: TimingCtx, track: string) =>
  ctx.data.lines.filter((x) => (x.track || '') === track && x.kind !== 'cut' && x.kind !== 'sound')

export function timing(ctx: TimingCtx, track = ''): TimedLine[] {
  const { data, wording, verdicts, shapes } = ctx
  const shots = shotsAt(ctx)
  const by = new Map(shots.map((a) => [String(a.s.id), a]))
  let end = 0
  return linesOf(ctx, track).map((x, k) => {
    const ids = (x.shots || []).map(String)
    const first = ids.find((i) => by.has(i))
    const floor = Math.max(0, first ? (by.get(first)?.t ?? 0) : 0)
    const lastId = ids.filter((i) => by.has(i)).at(-1)
    const last = lastId ? by.get(lastId) : undefined
    const asked = wording[x.id]?.pause_before
    const start = Math.max(floor, asked != null ? end + asked : k ? end + 0.35 : 0)
    const dur = lineLength(x, wording, verdicts, shapes, data.translation)
    const silence = start - end
    end = start + dur
    return { x, start, dur, end, silence, over: last && end - last.end > 0.3 ? end - last.end : 0 }
  })
}

export function totalTime(ctx: TimingCtx, track = ''): number {
  const shots = shotsAt(ctx)
  const tl = timing(ctx, track)
  return Math.max(shots.at(-1)?.end || 0, tl.at(-1)?.end || 0)
}

export function shotNow(shots: TimedShot[], time: number): TimedShot | undefined {
  // a time written in the address with two decimals can sit a floating-point hair before a shot boundary
  return shots.find((a) => time < a.end - 1e-6) || shots.at(-1)
}

export function shotName(ctx: TimingCtx, ids: string[]): string {
  const nums = ids.map(String).map((id) => {
    const sc = ctx.data.shots.find((s) => String(s.id) === id)
    return sc ? String(sc.num ?? '') : ''
  }).filter((i) => i !== '')
  return nums.length > 1 ? `shots ${nums.join(' and ')}` : nums.length ? `shot ${nums[0]}` : ''
}

// picture at time t inside a shot: from the board's `at`, else an even share each
export function pictureIndex(a: TimedShot, t: number, held?: { k: number } | null): number {
  const files = a.s.images || []
  if (!files.length) return -1
  if (held) return Math.max(0, Math.min(files.length - 1, held.k))
  const into = t - a.t
  if (a.s.at && a.s.at.length) {
    return Math.max(0, a.s.at.findLastIndex((v) => v <= into + 0.001))
  }
  return Math.max(0, Math.min(files.length - 1, Math.floor((into / Math.max(0.1, a.end - a.t)) * files.length)))
}

export function displayToken(a: TimedShot, k: number): string {
  const files = a.s.images || []
  const token = files[k] || ''
  const cleans = a.s.cleans || []
  return (cleans.length ? (cleans.length === files.length ? cleans[k] : cleans[0]) : '') || token
}

export type ShotSpan = { id: string; name: string; base: number; end: number }

export function clipRanges(ctx: TimingCtx): ShotSpan[] {
  const seen = new Set<string>()
  const out: ShotSpan[] = []
  for (const a of shotsAt(ctx)) {
    const c = a.s
    if (!c.clip) continue
    const baseId = c.clip_base || c.id
    const key = `${baseId}|${c.clip}`
    if (seen.has(key)) continue
    seen.add(key)
    const all = shotsAt(ctx)
    const base = all.find((x) => x.s.id === baseId) || a
    const parts = all.filter((x) => x.s.clip === c.clip && (x.s.clip_base || x.s.id) === baseId)
    out.push({ id: baseId, name: c.clip, base: base.t, end: Math.max(...parts.map((x) => x.end)) })
  }
  return out
}

export type FilmRow = { cellId: string; start: number; end: number; approx: boolean; filmIdx: number }

export function buildFilmRows(ctx: TimingCtx, filmData: FilmData | null, filmDur: number): FilmRow[] {
  const fs = filmData?.shots || []
  if (!fs.length) return []
  const rows = shotsAt(ctx)
  const norm = (x?: string) => String(x || '').split(' · ')[0].trim().toLowerCase()
  const out: FilmRow[] = []
  rows.forEach((a, i) => {
    const title = norm(a.s.title || a.s.name || '')
    let idx = fs.findIndex(([, n]) => norm(n) === title)
    let approx = false
    if (idx < 0 && fs.length === rows.length) { idx = i; approx = true }
    if (idx < 0) {
      const total = totalTime(ctx) || 1
      const target = (a.t / total) * (filmDur || 1)
      idx = fs.reduce((best, f, j) => (Math.abs(f[0] - target) < Math.abs(fs[best][0] - target) ? j : best), 0)
      approx = true
    }
    const start = +fs[idx][0]
    const end = idx + 1 < fs.length ? +fs[idx + 1][0] : (filmDur || start + (+(a.s.secs || 3)))
    out.push({ cellId: String(a.s.id), start, end, approx, filmIdx: idx })
  })
  out.sort((a, b) => a.start - b.start)
  return out
}

export function filmRowAt(rows: FilmRow[], t: number): FilmRow | null {
  let cur: FilmRow | null = null
  for (const r of rows) if (r.start <= t + 0.03) cur = r
  return cur || rows[0] || null
}

export type NoteMark = { t: number; n: Note; gone: boolean }

export const fileOf = (image?: string) => String(image || '').split('~').pop() || ''

/** the raw picture file a note is written on (what the old page stores in note.pic) */
export function pictureFile(a: TimedShot, k: number): string {
  const files = a.s.images || []
  return fileOf(files[k] || '')
}

export function noteSpot(ctx: TimingCtx, n: Note): { cell: Shot | null; k: number; t: number | null; old?: boolean; gone: boolean } | null {
  const cells = ctx.data.shots.filter((s) => !s.gap && (s.images || []).length)
  if (!cells.length) return null
  const hasPic = !!n.pic
  let cell = n.shot != null ? cells.find((s) => String(s.id) === String(n.shot)) : undefined
  if (!cell && n.of) cell = cells.find((s) => s.name === n.of)
  let k = hasPic && cell ? (cell.images || []).findIndex((m) => fileOf(m) === n.pic) : -1
  if (hasPic && k < 0) {
    const other = cells.find((s) => (s.images || []).some((m) => fileOf(m) === n.pic))
    if (other) { cell = other; k = (cell.images || []).findIndex((m) => fileOf(m) === n.pic) }
  }
  if (!cell) return hasPic ? { cell: null, k: 0, t: n.t ?? null, gone: true } : null
  const a = shotsAt(ctx).find((x) => x.s.id === cell!.id)
  if (!a) return null
  if (!hasPic) return { cell, k: 0, t: a.t, old: true, gone: false }
  const gone = k < 0
  if (gone) k = 0
  const len = Math.max(1, (cell.images || []).length)
  const dur = Math.max(0.01, a.end - a.t)
  const given = n.into != null && Number.isFinite(+n.into) ? +n.into : null
  const at = cell.at && cell.at.length === len ? cell.at[k] : (k / len) * dur
  const into = Math.max(0, Math.min(Math.max(0, dur - 0.001), given ?? at))
  return { cell, k, t: a.t + into, gone }
}

export function noteMarks(ctx: TimingCtx, notes: Note[]): NoteMark[] {
  const out: NoteMark[] = []
  const tl = timing(ctx)
  for (const n of notes) {
    let spot: ReturnType<typeof noteSpot> = null
    let t: number | null = null
    if (n.shot != null || n.pic != null || n.of != null || n.of) {
      spot = noteSpot(ctx, n)
      if (spot && spot.t != null) t = spot.t
    }
    if (t == null && n.line_id != null) {
      const line = ctx.data.lines.find((x) => String(x.id) === String(n.line_id))
      if (line) {
        const r = tl.find((r) => r.x === line)
        t = r ? r.start : (line.t0 ?? null)
      }
    }
    if (t == null && n.t != null) t = +n.t
    if (t != null) out.push({ t, n, gone: !!spot?.gone })
  }
  return out
}

export function pictureTimes(ctx: TimingCtx): number[] {
  const list: number[] = []
  for (const a of shotsAt(ctx)) {
    const files = a.s.images || []
    if (!files.length || a.s.gap) continue
    const len = files.length
    const dur = Math.max(0.01, a.end - a.t)
    for (let k = 0; k < len; k++) {
      list.push(a.t + (a.s.at && a.s.at.length === len ? a.s.at[k] : (k / len) * dur))
    }
  }
  return list.sort((x, y) => x - y)
}

export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
