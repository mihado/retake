import { useEffect, useState } from 'react'
import { BASE, cfg } from '../config'
import { W } from '../i18n'

/** A quiet line when a newer build has been put up: reload only when the person clicks it. Drafts stay on the page. */
export function VersionWatch() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    const mine = cfg.build
    if (!mine) return
    let alive = true
    const check = async () => {
      try {
        const r = await fetch(`${BASE}/new/build.json`, { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json() as { build?: string }
        if (alive && j.build && j.build !== mine) setStale(true)
      } catch { /* offline or old server: keep quiet */ }
    }
    check()
    const id = window.setInterval(check, 5000)
    return () => { alive = false; window.clearInterval(id) }
  }, [])
  if (!stale) return null
  return (
    <div className="new-version" role="status">
      <button type="button" onClick={() => window.location.reload()}>{W.newVersion}</button>
    </div>
  )
}
