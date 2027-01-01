import { fetchVoice, type VoiceReq } from '../api'

export type VoiceMade = { url: string; dur: number; peaks: number[] }

// Blob URLs live for the page's lifetime: every view shares these entries, so a view
// closing must not revoke them.
const made = new Map<string, VoiceMade>()
const going = new Map<string, Promise<VoiceMade>>()

export function voiceCacheKey(vid: string, version: number, lang: 'vie' | 'eng', board: string | undefined, req: VoiceReq) {
  return JSON.stringify([vid, version, lang, board || '', req])
}

export function peekVoice(key: string): VoiceMade | null {
  return made.get(key) || null
}

export function loadVoice(vid: string, version: number, lang: 'vie' | 'eng', board: string | undefined, req: VoiceReq, signal?: AbortSignal): Promise<VoiceMade> {
  const key = voiceCacheKey(vid, version, lang, board, req)
  const had = made.get(key)
  if (had) return Promise.resolve(had)
  let p = going.get(key)
  if (!p) {
    p = fetchVoice(vid, version, lang, board, req, signal).then(
      (m) => { made.set(key, m); going.delete(key); return m },
      (e) => { going.delete(key); throw e },
    )
    going.set(key, p)
  }
  return p
}
