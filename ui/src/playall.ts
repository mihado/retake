// Play all, scene after scene: one shared plan across route changes (the app is a hash router, so this module lives).
export type PlayScene = { id: string; films?: string[] }

const norm = (id: string) => String(id || '').replace(/^scene-/i, '').toLowerCase()
const listeners = new Set<() => void>()
let active = false
let order: PlayScene[] = []
let pending = ''
let current = ''

function emit() { for (const cb of [...listeners]) cb() }
export function subscribePlayAll(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export function playAllActive() { return active }
export function playAllPendingFor(sceneId: string) { return active && pending === norm(sceneId) }
export function sceneHash(sc: PlayScene) {
  const sid = `scene-${norm(sc.id)}`
  return `#/${sid}${(sc.films || []).length ? '/film' : ''}`
}
export function startPlayAll(scenes: PlayScene[], fromId?: string) {
  if (!scenes.length) return
  order = scenes.map((s) => ({ id: s.id, films: s.films || [] }))
  active = true
  const sc = (fromId && scenes.find((s) => norm(s.id) === norm(fromId))) || scenes[0]
  pending = norm(sc.id)
  current = pending
  emit()
  const hash = sceneHash(sc)
  if (location.hash !== hash) location.hash = hash
}
export function cancelPlayAll() {
  if (!active && !pending) return
  active = false
  pending = ''
  current = ''
  emit()
}
/** the scene has loaded and is the one play all is waiting for: take the pending start (true once) */
export function playAllTake(sceneId: string): boolean {
  if (!active || pending !== norm(sceneId)) return false
  pending = ''
  current = norm(sceneId)
  emit()
  return true
}
export function playAllNext(sceneId: string): PlayScene | null {
  if (!active) return null
  const cur = norm(sceneId || current)
  const i = order.findIndex((s) => norm(s.id) === cur)
  if (i >= 0 && i + 1 < order.length) return order[i + 1]
  if (pending && pending !== cur) {
    const p = order.find((s) => norm(s.id) === pending)
    if (p) return p
  }
  return null
}
export function playAllEnded(sceneId: string) {
  if (!active || pending) return
  const cur = norm(sceneId || current)
  const i = order.findIndex((s) => norm(s.id) === cur)
  if (i < 0 || i + 1 >= order.length) { cancelPlayAll(); return }
  const next = order[i + 1]
  pending = norm(next.id)
  current = pending
  emit()
  const hash = sceneHash(next)
  if (location.hash !== hash) location.hash = hash
}
