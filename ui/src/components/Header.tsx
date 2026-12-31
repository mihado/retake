import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, PanelRight } from 'lucide-react'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { SceneMap, SceneScript } from '../types'
import { W, LANGS } from '../i18n'
import { author, oldPageHref, ROOT_HREF, BASE } from '../config'
import { clock } from '../engine/timing'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './ui/dropdown-menu'

type Props = {
  script: SceneScript
  map: SceneMap | null
  engine: SceneEngine
  snap: EngineSnap
  vid: string
  lang: 'vie' | 'eng'
  onLang: (l: 'vie' | 'eng') => void
  sideOpen: boolean
  onToggleSide: () => void
  onHelp: () => void
}

export function Header({ script, map, engine, snap, vid, lang, onLang, sideOpen, onToggleSide, onHelp }: Props) {
  const [mapOpen, setMapOpen] = useState(false)
  const mapRef = useRef<HTMLDivElement | null>(null)
  const snowRef = useRef<HTMLButtonElement | null>(null)
  const all = (map?.parts || []).flatMap((p) => p.scenes)
  const sceneId = script.scene?.id || ''
  const here = all.find((s) => s.id === sceneId) || all.find((s) => `scene-${s.id.toLowerCase()}` === vid)
  const idx = here ? all.indexOf(here) : -1
  const prev = idx > 0 ? all[idx - 1] : null
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null
  const scene = script.scene
  const lock = (here?.lock || scene?.lock || '') as string

  useEffect(() => {
    if (!mapOpen) return
    const down = (e: PointerEvent) => {
      const t = e.target as Node
      if (mapRef.current?.contains(t) || snowRef.current?.contains(t)) return
      setMapOpen(false)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key, true)
    }
  }, [mapOpen])

  useEffect(() => {
    if (!mapOpen) return
    mapRef.current?.querySelector('.mrow.here')?.scrollIntoView({ block: 'center' })
  }, [mapOpen])

  const go = (id: string) => {
    setMapOpen(false)
    const h = `#/scene-${id.toLowerCase()}`
    if (location.hash !== h) location.hash = h
  }

  const chgN = snap.changedTimes.length
  const chgCur = snap.changedIndex
  const boardVersions = scene?.board_versions || []
  const hereBoard = +(location.hash.match(/[?&]board=(\d+)/) || [])[1] || scene?.board_version || boardVersions.at(-1) || 1

  return (
    <>
      <header className="top">
        <button
          className="iconbtn"
          title={W.back}
          aria-label={W.back}
          onClick={() => { location.href = ROOT_HREF }}
        >
          <ChevronLeft />
        </button>
        <div className="scenenav">
          <button
            className="sstep"
            title={W.prevScene}
            aria-label={W.prevScene}
            disabled={!prev}
            onClick={() => prev && go(prev.id)}
          >‹</button>
          <button
            ref={snowRef}
            className="snow"
            type="button"
            aria-expanded={mapOpen}
            aria-label={`${W.scenes}: ${here ? `${here.id} · ${here.title}` : script.title}`}
            title={W.scenes}
            onClick={() => setMapOpen((v) => !v)}
          >
            {here ? here.id : sceneId || script.title}
            <span className="long"> · {here ? here.title : script.title.replace(/^S\d+\w? · /, '')}</span>
            <span className="caret">▾</span>
          </button>
          <button
            className="sstep"
            title={W.nextScene}
            aria-label={W.nextScene}
            disabled={!next}
            onClick={() => next && go(next.id)}
          >›</button>
        </div>
        <span className="spacer" />
        {chgN > 0 && (
          <div className="chg-nav" title={W.changedLines}>
            <button className="chgbtn chgprev" title={W.prevChange} aria-label={W.prevChange} onClick={() => engine.jumpChanged(-1)}>‹</button>
            <button
              className="chgbtn chgnow"
              title={W.changedLines}
              onClick={() => { if (chgCur >= 0) engine.gotoChanged(snap.changedIds[chgCur]) }}
            >
              {chgCur >= 0 ? clock(snap.changedTimes[chgCur]) : W.changesShort(chgN)}
            </button>
            {chgCur >= 0 && <span className="chgcount">{chgCur + 1}/{chgN}</span>}
            <button className="chgbtn chgnext" title={W.nextChange} aria-label={W.nextChange} onClick={() => engine.jumpChanged(1)}>›</button>
          </div>
        )}
        <div className="slock" role="group" aria-label={W.locked}>
          <button
            className={`btn small${lock === 'locked' ? ' on' : ''}`}
            type="button"
            disabled
            aria-pressed={lock === 'locked'}
            title={W.locked}
          >{lock === 'locked' ? W.locked : W.lockIt}</button>
          <button
            className={`btn small${lock === 'not yet' ? ' on' : ''}`}
            type="button"
            disabled
            aria-pressed={lock === 'not yet'}
          >{W.notYet}</button>
        </div>
        <button
          className="iconbtn"
          title={W.notesPanel}
          aria-label={W.notesPanel}
          aria-pressed={sideOpen}
          onClick={onToggleSide}
        >
          <PanelRight />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="iconbtn" title={W.menu} aria-label={W.menu}>⋯</DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="menu-content">
            <DropdownMenuItem
              title={W.playAllTitle}
              onClick={() => { engine.play() }}
            >▶ {W.playAll}</DropdownMenuItem>
            {(scene?.films?.length || scene?.film) && (
              <div className="menu-row tabs" role="group">
                <button
                  className={!snap.filmMode ? 'on' : ''}
                  aria-pressed={!snap.filmMode}
                  onClick={() => { if (location.hash !== `#/${vid}`) location.hash = `#/${vid}` }}
                >{W.board}</button>
                <button
                  className={snap.filmMode ? 'on' : ''}
                  aria-pressed={snap.filmMode}
                  onClick={() => { if (location.hash !== `#/${vid}/film`) location.hash = `#/${vid}/film` }}
                >▶ {W.reel}</button>
              </div>
            )}
            {boardVersions.length > 1 && (
              <div className="menu-row" role="group">
                <span>{W.version}</span>
                {boardVersions.map((v, i) => (
                  <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {i > 0 && <span style={{ opacity: .5 }}>|</span>}
                    <button
                      className={v === hereBoard ? 'on' : ''}
                      aria-pressed={v === hereBoard}
                      onClick={() => {
                        location.hash = `#/${vid}${v === scene?.board_version ? '' : `?board=${v}`}`
                      }}
                    >{v}</button>
                  </span>
                ))}
              </div>
            )}
            {script.bilingual && (
              <div className="menu-row" role="group" aria-label={W.language}>
                <span>{W.language}</span>
                {(['vie', 'eng'] as const).map((l) => (
                  <button
                    key={l}
                    className={lang === l ? 'on' : ''}
                    aria-pressed={lang === l}
                    onClick={() => { if (lang !== l) onLang(l) }}
                  >{LANGS[l]}</button>
                ))}
              </div>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => {}}>
              {W.who}{author() ? `: ${author()}` : ''}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { engine.toggleDir() }}>
              {W.dirNotes} (N)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onHelp}>{W.help}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => { window.location.href = oldPageHref(location.hash) }}>
              {W.oldPage}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {mapOpen && (
        <nav className="scenemap" ref={mapRef} aria-label={W.scenes}>
          {map?.parts.map((p) => (
            <div key={p.id}>
              <h3>{p.id} · {p.title}</h3>
              {p.scenes.map((s) => {
                const isHere = s.id === sceneId || `scene-${s.id.toLowerCase()}` === vid
                const state = (v?: string) => <span className={`mstate ${v || 'none'}`} />
                return (
                  <button
                    key={s.id}
                    className={`mrow${isHere ? ' here' : ''}`}
                    aria-current={isHere ? 'true' : undefined}
                    onClick={() => go(s.id)}
                  >
                    <span className="mname">
                      {s.id} · {s.title}
                      {s.secs ? <small>{clock(s.secs)}</small> : null}
                      {s.news ? <small className="nws">{W.news(s.news)}</small> : null}
                    </span>
                    {state(s.words)}
                    {state(s.pictures)}
                    {s.films?.length ? (
                      <span
                        className="mwatch"
                        role="link"
                        title={`${W.watch}: ${s.id}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setMapOpen(false)
                          location.hash = `#/${vidOf(s.id)}/film`
                        }}
                      >▶</span>
                    ) : state(s.film)}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
      )}
    </>
  )
}

export const vidOf = (id: string) => `scene-${id.toLowerCase()}`
void BASE
