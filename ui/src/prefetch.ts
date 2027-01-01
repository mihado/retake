import { BASE } from './config'
import { getFilm, getNotes, getPeaks, getScript, getWave } from './api'
import { peaksQueryKey, queryClient, scriptQueryKey } from './data'
import * as T from './engine/timing'
import { loadVoice } from './engine/voiceCache'
import { playAllNext } from './playall'
import type { Line, Verdict, Wording } from './types'

// loaded once per next scene; the next route finds script, peaks, notes, first pictures and first voices ready
const done = new Set<string>()

export function prefetchNextScene(curVid: string, lang: 'vie' | 'eng') {
  const next = playAllNext(curVid)
  if (!next) return
  const nid = `scene-${String(next.id).replace(/^scene-/i, '').toLowerCase()}`
  const key = `${nid}|${lang}`
  if (done.has(key)) return
  done.add(key)
  void (async () => {
    try {
      const [sr] = await Promise.all([
        queryClient.fetchQuery({ queryKey: scriptQueryKey(nid, lang, undefined), queryFn: () => getScript(nid, lang, undefined), staleTime: 20_000 }),
        queryClient.fetchQuery({
          queryKey: ['notes', nid, lang, ''],
          queryFn: async () => (await getNotes(nid, lang, undefined)).notes,
          staleTime: 0,
        }).catch(() => null),
        queryClient.fetchQuery({ queryKey: peaksQueryKey(nid, lang, undefined), queryFn: () => getPeaks(nid, lang, undefined), staleTime: 20_000 }).catch(() => null),
      ])
      const script = sr?.script
      if (!script) return
      const wording: Record<string, Wording> = sr.wording || {}
      const verdicts: Record<string, Verdict> = sr.verdicts || {}
      const say: Line[] = (script.lines || []).filter((x) => x.kind === 'say' && x.translation !== 'missing').slice(0, 2)
      for (const x of say) {
        const req = T.nowSaid(x, wording, verdicts)
        loadVoice(nid, 1, lang, undefined, req).catch(() => {})
      }
      const film = script.scene?.film
      if (film?.id && film?.v) {
        getFilm(film.id, film.v).catch(() => null)
        getWave(film.id, film.v, film.a).catch(() => null)
        const v = document.createElement('video')
        v.preload = 'metadata'
        v.src = `${BASE}/media/${film.id}/${film.v}${film.a ? `?a=${film.a}` : ''}`
      }
      const pm = script.previews || {}
      const imgs: string[] = []
      for (const sh of script.shots || []) {
        for (const tok of [...(sh.cleans || []), ...(sh.images || [])]) {
          if (tok && !imgs.includes(tok)) imgs.push(tok)
        }
      }
      for (const tok of imgs.slice(0, 4)) {
        const h = pm[tok]
        const url = h ? `${BASE}/preview/${h}/${nid}/1/${encodeURIComponent(tok)}` : `${BASE}/shot/${nid}/1/${encodeURIComponent(tok)}`
        const im = new Image()
        im.src = url
      }
    } catch {
      done.delete(key)
    }
  })()
}
