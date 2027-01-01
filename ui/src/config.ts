export type PageKind = 'scene' | 'clip' | 'picture' | 'front' | 'sheets'
export type RetakeConfig = {
  base: string
  title: string
  owner?: boolean
  pages?: Partial<Record<PageKind, 'old' | 'new' | string>>
  preview?: boolean
  readOnly?: boolean
  oldBase?: string
  newBase?: string
  build?: string
}

declare global {
  interface Window {
    RETAKE?: RetakeConfig
  }
}

function deriveBase(): string {
  const p = location.pathname.replace(/\/(new|old)\/?$/, '/')
  return p.endsWith('/') ? p.slice(0, -1) : p
}

export const cfg: RetakeConfig = window.RETAKE ?? {
  base: deriveBase(),
  title: 'Retake',
  pages: { scene: 'new', clip: 'old', picture: 'old', front: 'old', sheets: 'old' },
  preview: true,
}

export const BASE = cfg.base.replace(/\/$/, '')
export const PREVIEW = !!cfg.preview
export const READ_ONLY = !!cfg.readOnly
export const PAGES: Record<PageKind, string> = {
  scene: cfg.pages?.scene ?? 'old',
  clip: cfg.pages?.clip ?? 'old',
  picture: cfg.pages?.picture ?? 'old',
  front: cfg.pages?.front ?? 'old',
  sheets: cfg.pages?.sheets ?? 'old',
}
export const OLD_BASE = (cfg.oldBase ?? BASE).replace(/\/$/, '')
export const OLD_ENTRY = `${BASE}/old`
export const ROOT_HREF = `${BASE}/#/`
export const NEW_BASE = (cfg.newBase ?? `${BASE}/new`).replace(/\/$/, '')

export function allowNew(kind: PageKind): boolean {
  // The preview address (/new/) shows every kind that has a new page.
  if (PREVIEW) return true
  return PAGES[kind] === 'new'
}

export function oldPageHref(hash = location.hash): string {
  return `${OLD_ENTRY}/${hash || '#/'}`
}

// The visitor's name and browser id are the same keys the old page uses, so notes and
// verdicts written in either page belong to the same person.
export function author(): string {
  try { return localStorage.getItem('retake-author') || '' } catch { return '' }
}
export function browserId(): string {
  try {
    const got = localStorage.getItem('retake-browser') || ''
    if (/^[A-Za-z0-9_-]{16,64}$/.test(got)) return got
    const b = new Uint8Array(16)
    crypto.getRandomValues(b)
    const id = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    localStorage.setItem('retake-browser', id)
    return id
  } catch { return 'browser-0000000000000000' }
}
export function scriptLang(): 'vie' | 'eng' {
  try { return localStorage.getItem('retake-lang') === 'eng' ? 'eng' : 'vie' } catch { return 'vie' }
}
export function rememberScriptLang(l: 'vie' | 'eng') {
  try { localStorage.setItem('retake-lang', l) } catch {}
}

export const scriptPreviewUrl = (vid: string, token: string, hash?: string) =>
  hash ? `${BASE}/preview/${hash}/${vid}/1/${encodeURIComponent(token)}`
    : `${BASE}/shot/${vid}/1/${encodeURIComponent(token)}`
export const clipPreviewUrl = (vid: string, name: string, hash?: string) =>
  hash ? `${BASE}/preview/clip/${hash}/${vid}/${encodeURIComponent(name)}`
    : `${BASE}/clip/${vid}/${encodeURIComponent(name)}`

export const smallUrl = (h: string) => `${BASE}/small/${h}`
export const thumbUrl = (id: string, v: number | string) => `${BASE}/thumb/${id}/${v}`
export const posterUrl = (id: string, v: number | string) => `${BASE}/poster/${id}/${v}`
export const attachUrl = (id: string, file: string) => `${BASE}/attach/${id}/${encodeURIComponent(file)}`
export const reviewUrl = (path: string) => `${BASE}/${path.replace(/^\//, '')}`
export const sheetUrl = (name: string) => `${BASE}/sheet/${encodeURIComponent(name)}`
