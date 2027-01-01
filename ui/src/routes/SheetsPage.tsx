import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getMap, getSheets } from '../api'
import { cfg, sheetUrl } from '../config'
import { W, UI_LANG } from '../i18n'
import type { SceneInfo, SheetFile } from '../types'
import { OfflineLine } from '../components/OfflineLine'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function sceneOfSheet(name: string, scenes: SceneInfo[]): string {
  const body = name.replace(/^sheet-/i, '').replace(/\.jpg$/i, '')
  const sorted = [...scenes].sort((a, b) => String(b.id).length - String(a.id).length)
  for (const sc of sorted) {
    const id = String(sc.id)
    if (new RegExp(`(?:^|[-_.\\s])${esc(id)}(?:$|[-_.\\s])`, 'i').test(body)) return id
  }
  const m = body.match(/(?:^|[-_.\s])(s\d+[a-z]?)(?:$|[-_.\s])/i)
  if (m) return m[1].toUpperCase()
  return body.split(/[-_.\s]/)[0] || '?'
}

type Row = { scene: string; title: string; sheets: SheetFile[]; newest: number }

export function SheetsPage() {
  useEffect(() => { document.documentElement.lang = UI_LANG === 'pt' ? 'pt-BR' : 'en' }, [])
  useEffect(() => { document.title = `${W.shotSheets} · Retake` }, [])
  const sheetsQ = useQuery({ queryKey: ['sheets'], queryFn: getSheets, staleTime: 0, refetchInterval: 10_000 })
  const mapQ = useQuery({ queryKey: ['map'], queryFn: getMap, staleTime: 20_000 })
  const mapScenes = useMemo(() => (mapQ.data?.parts || []).flatMap((p) => p.scenes || []), [mapQ.data])
  const rows = useMemo(() => {
    const byScene = new Map<string, Row>()
    const byId = new Map(mapScenes.map((s) => [String(s.id).toLowerCase(), s]))
    for (const s of sheetsQ.data?.sheets || []) {
      const scene = sceneOfSheet(s.name, mapScenes)
      const key = scene.toLowerCase()
      const hit = byId.get(key)
      let row = byScene.get(key)
      if (!row) {
        row = { scene: hit?.id || scene, title: hit?.title || '', sheets: [], newest: s.mtime }
        byScene.set(key, row)
      }
      row.sheets.push(s)
      row.newest = Math.max(row.newest, s.mtime)
    }
    const out = [...byScene.values()]
    for (const r of out) r.sheets.sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name))
    out.sort((a, b) => b.newest - a.newest || a.scene.localeCompare(b.scene))
    return out
  }, [sheetsQ.data, mapScenes])

  if (!sheetsQ.data) return <div className="loading">{W.loading}<OfflineLine /></div>
  return (
    <div className="home-page sheets-page">
      <header className="top home-top">
        <a className="home-link" href="#/">{W.back}</a>
        <div className="home-title">{cfg.title || 'Retake'}</div>
        <span style={{ flex: 1 }} />
      </header>
      <OfflineLine />
      <main className="home-main">
        <div className="secthead sheets-head">
          <h2>{W.shotSheets}</h2>
          <span className="lockcount">{W.sheetsHint}</span>
        </div>
        {rows.length === 0 ? (
          <div className="nonotes sheets-empty">{W.noSheets}</div>
        ) : rows.map((row) => (
          <section key={row.scene} className="sheet-row" data-scene={row.scene}>
            <div className="sheet-row-head">
              <b>{row.scene}{row.title ? ` · ${row.title}` : ''}</b>
              <small>{row.sheets.length}</small>
            </div>
            <div className="sheet-row-pics">
              {row.sheets.map((s) => {
                const url = sheetUrl(s.name)
                return (
                  <figure key={s.name} className="sheet-fig">
                    <a href={url} target="_blank" rel="noopener" data-sheet={s.name} aria-label={s.name}>
                      <img src={url} alt={s.name} loading="lazy" decoding="async" />
                    </a>
                    <figcaption>{s.name}</figcaption>
                  </figure>
                )
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}
