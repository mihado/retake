import type { Shape } from './drawing'

const PREFIX = 'retake-new-v1'

const noteKey = (vid: string, lang: string, target: string) => `${PREFIX}:note-draft:${vid}:${lang}:${target}`
const lineKey = (vid: string, lang: string, lineId: string) => `${PREFIX}:line-draft:${vid}:${lang}:${lineId}`

export type NoteDraft = { text: string; strokes: Shape[] }

export function loadNoteDraft(vid: string, lang: string, target: string): NoteDraft | null {
  try {
    const raw = localStorage.getItem(noteKey(vid, lang, target))
    if (!raw) return null
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return null
    return { text: typeof d.text === 'string' ? d.text : '', strokes: Array.isArray(d.strokes) ? d.strokes : [] }
  } catch { return null }
}

export function saveNoteDraft(vid: string, lang: string, target: string, draft: NoteDraft) {
  try {
    if (!draft.text && !draft.strokes.length) localStorage.removeItem(noteKey(vid, lang, target))
    else localStorage.setItem(noteKey(vid, lang, target), JSON.stringify(draft))
  } catch { /* storage full or off */ }
}

export function clearNoteDraft(vid: string, lang: string, target: string) {
  try { localStorage.removeItem(noteKey(vid, lang, target)) } catch { /* ignore */ }
}

export function loadLineDraft(vid: string, lang: string, lineId: string): string | null {
  try { return localStorage.getItem(lineKey(vid, lang, lineId)) } catch { return null }
}

export function saveLineDraft(vid: string, lang: string, lineId: string, text: string) {
  try {
    if (text == null || text === '') localStorage.removeItem(lineKey(vid, lang, lineId))
    else localStorage.setItem(lineKey(vid, lang, lineId), text)
  } catch { /* ignore */ }
}

export function clearLineDraft(vid: string, lang: string, lineId: string) {
  try { localStorage.removeItem(lineKey(vid, lang, lineId)) } catch { /* ignore */ }
}

export function clearLineDraftIfMatches(vid: string, lang: string, lineId: string, text: string) {
  try {
    const got = localStorage.getItem(lineKey(vid, lang, lineId))
    if (got != null && got.trim() === text.trim()) localStorage.removeItem(lineKey(vid, lang, lineId))
  } catch { /* ignore */ }
}
