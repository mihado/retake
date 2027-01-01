import { useEffect, useState } from 'react'
import { W } from '../i18n'

type Back = { hash: string; item: string; line?: string | null }

export function WayBack() {
  const [from, setFrom] = useState<Back | null>(null)
  useEffect(() => {
    const check = () => {
      try {
        const raw = sessionStorage.getItem('retake-back')
        const d = raw ? JSON.parse(raw) : null
        const h = location.hash || '#/'
        if (d && h.startsWith(`#/${d.item}`)) setFrom(d)
        else if (!d) setFrom(null)
      } catch { setFrom(null) }
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])
  if (!from) return null
  return (
    <button
      id="backTo"
      className="btn small primary backto"
      type="button"
      onClick={() => {
        try { sessionStorage.removeItem('retake-back') } catch { /* ignore */ }
        setFrom(null)
        location.hash = from.hash
      }}
    >{W.backThere}</button>
  )
}
