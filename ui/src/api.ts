import { BASE, author, browserId } from './config'
import type {
  FilmResponse, ListData, NotesResponse, PeaksInfo, PeaksResponse, SceneMap, SceneScript,
  ScriptResponse, SheetsResponse, WaveData,
} from './types'

// ---------------------------------------------------------------- is the server answering?
// A quiet line says so in the page; the page itself never turns into an error screen.
let offline = false
const connListeners = new Set<() => void>()
export function subscribeConnection(cb: () => void) {
  connListeners.add(cb)
  return () => { connListeners.delete(cb) }
}
export function isOffline() { return offline }
function setOffline(v: boolean) {
  if (offline === v) return
  offline = v
  for (const cb of [...connListeners]) cb()
}
if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => setOffline(true))
}
async function fetchTracked(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    const r = await fetch(input, init)
    if (r.status >= 500) setOffline(true)
    else setOffline(false)
    return r
  } catch (e) {
    setOffline(true)
    throw e
  }
}

function headers(): Record<string, string> {
  return {
    'X-Retake-Browser': browserId(),
    'X-Retake-Name': encodeURIComponent(author()),
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const r = await fetchTracked(BASE + path, { cache: 'no-store', headers: headers() })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error((j as { error?: string }).error || String(r.status)), { status: r.status, body: j })
  return j as T
}

export async function apiPostJson<T>(path: string, body: unknown): Promise<T> {
  const r = await fetchTracked(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers() },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error((j as { error?: string }).error || String(r.status)), { status: r.status, body: j })
  return j as T
}

export const getMap = () => apiGet<SceneMap>('/api/map')

export const getProject = () => apiGet<{ title: string; videos: { id: string; title: string; latest?: number; kind?: string; versions?: unknown[]; notes?: { total?: number } }[] }>('/api/project')
export const getList = () => apiGet<Record<string, unknown>>('/api/list')
export const getListData = () => apiGet<ListData>('/api/list')
export const getSheets = () => apiGet<SheetsResponse>('/api/sheets')

export function scriptPath(vid: string, lang: 'vie' | 'eng', board?: string) {
  const q = new URLSearchParams()
  if (lang === 'eng') q.set('script_lang', 'en')
  if (vid.startsWith('scene-') && board) q.set('board', board)
  return `/api/script/${vid}/1${q.size ? `?${q}` : ''}`
}

export const getScript = (vid: string, lang: 'vie' | 'eng', board?: string) =>
  apiGet<ScriptResponse>(scriptPath(vid, lang, board))

export function notesPath(vid: string, lang: 'vie' | 'eng', board?: string) {
  const q = new URLSearchParams()
  if (vid.startsWith('scene-')) q.set('script_lang', lang === 'eng' ? 'en' : 'vi')
  if (vid.startsWith('scene-') && board) q.set('board', board)
  return `/api/notes/${vid}${q.size ? `?${q}` : ''}`
}

export const getNotes = (vid: string, lang: 'vie' | 'eng', board?: string) =>
  apiGet<NotesResponse>(notesPath(vid, lang, board))

export function peaksPath(vid: string, lang: 'vie' | 'eng', board?: string) {
  const q = new URLSearchParams()
  if (lang === 'eng') q.set('script_lang', 'en')
  if (vid.startsWith('scene-') && board) q.set('board', board)
  return `/api/peaks/${vid}${q.size ? `?${q}` : ''}`
}

export const getPeaks = (vid: string, lang: 'vie' | 'eng', board?: string) =>
  apiGet<PeaksResponse>(peaksPath(vid, lang, board))

const filmCache = new Map<string, Promise<FilmResponse>>()
const waveCache = new Map<string, Promise<WaveData>>()
export const getFilm = (id: string, v: number) => {
  const key = `${id}/${v}`
  let p = filmCache.get(key)
  if (!p) {
    if (filmCache.size > 80) filmCache.clear()
    p = apiGet<FilmResponse>(`/api/film/${id}/${v}`).catch((e) => { filmCache.delete(key); throw e })
    filmCache.set(key, p)
  }
  return p
}

export const getWave = (id: string, v: number, audio?: number) => {
  const a = audio && audio > 0 ? `?a=${audio}` : ''
  const key = `${id}/${v}${a}`
  let p = waveCache.get(key)
  if (!p) {
    if (waveCache.size > 80) waveCache.clear()
    p = apiGet<WaveData>(`/api/wave/${id}/${v}${a}`).catch((e) => { waveCache.delete(key); throw e })
    waveCache.set(key, p)
  }
  return p
}

export type VoiceReq = { line: string; how?: string; which: string; text?: string; take?: number }

export async function fetchVoice(vid: string, version: number, lang: 'vie' | 'eng', board: string | undefined, req: VoiceReq, signal?: AbortSignal) {
  let r: Response
  try {
    r = await fetch(`${BASE}/api/voice/${vid}`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', ...headers() },
      body: JSON.stringify({
        version,
        script_lang: lang === 'eng' ? 'en' : undefined,
        ...(board ? { board_version: +board } : {}),
        ...req,
      }),
    })
    setOffline(false)
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') setOffline(true)
    throw e
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error((j as { error?: string }).error || r.statusText)
  }
  const buf = await r.arrayBuffer()
  const dv = new DataView(buf)
  const rate = dv.getUint32(24, true)
  const pcm = new Int16Array(buf, 44)
  const step = rate / 20
  const peaks: number[] = []
  for (let i = 0; i < pcm.length; i += step) {
    let p = 0
    for (let j = i; j < Math.min(pcm.length, i + step); j += 4) p = Math.max(p, Math.abs(pcm[j]))
    peaks.push(p / 32768)
  }
  return {
    url: URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })),
    dur: pcm.length / rate,
    peaks,
  }
}

export function decodePeaks(peaks: Record<string, PeaksInfo> | undefined): Map<string, { dur: number; peaks: number[] }> {
  const out = new Map<string, { dur: number; peaks: number[] }>()
  for (const [id, info] of Object.entries(peaks || {})) {
    if (!info || typeof info.peaks !== 'string') continue
    try {
      const bin = atob(info.peaks)
      const arr = new Array<number>(bin.length)
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i) / 255
      out.set(id, { dur: +info.dur || 0, peaks: arr })
    } catch { /* ignore bad shape */ }
  }
  return out
}

export type { SceneScript }
