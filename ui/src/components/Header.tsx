import { useEffect, useRef, useState } from 'react'
import { Captions, ChevronLeft, ChevronRight, ChevronDown, PanelRight, MoreHorizontal } from 'lucide-react'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { SceneMap, SceneScript } from '../types'
import { W, LANGS } from '../i18n'
import { allowNew, author, oldPageHref, ROOT_HREF, BASE, READ_ONLY } from '../config'
import { cancelPlayAll, startPlayAll } from '../playall'
import { clock } from '../engine/timing'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { ButtonGroup } from './ButtonGroup'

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
  lockValue: string
  onLock: (choice: string) => void
  onWho: () => void
  fixes?: { total: number; index: number; onPrev: () => void; onNext: () => void; onShow: () => void }
}

export function Header({ script, map, engine, snap, vid, lang, onLang, sideOpen, onToggleSide, onHelp, lockValue, onLock, onWho, fixes }: Props) {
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
  const lock = lockValue || ((here?.lock || scene?.lock || '') as string)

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
    cancelPlayAll()
    const h = `#/scene-${id.toLowerCase()}`
    if (location.hash !== h) location.hash = h
  }
  const goFront = () => {
    cancelPlayAll()
    if (allowNew('front')) location.hash = '#/'
    else location.href = ROOT_HREF
  }
  const startAll = () => {
    const scenes = all.map((s) => ({ id: s.id, films: s.films || [] }))
    if (scenes.length) startPlayAll(scenes, vid.replace(/^scene-/i, ''))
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
          onClick={goFront}
        >
          <ChevronLeft size={18} strokeWidth={2} />
        </button>
        <ButtonGroup
          className="scene-group"
          ariaLabel={`${W.scenes}: ${here ? `${here.id} · ${here.title}` : script.title}`}
          options={[
            {
              key: 'prev', round: true, disabled: !prev, title: W.prevScene, ariaLabel: W.prevScene,
              label: <ChevronLeft size={16} strokeWidth={2} />, onClick: () => prev && go(prev.id),
            },
            {
              key: 'now', wide: true, active: mapOpen, title: W.scenes, ariaLabel: `${W.scenes}: ${here ? `${here.id} · ${here.title}` : script.title}`,
              text: `${here ? here.id : sceneId || script.title}${here?.title ? ` · ${here.title}` : ''}`,
              label: <ChevronDown size={14} strokeWidth={2} />,
              onClick: () => setMapOpen((v) => !v),
            },
            {
              key: 'next', round: true, disabled: !next, title: W.nextScene, ariaLabel: W.nextScene,
              label: <ChevronRight size={16} strokeWidth={2} />, onClick: () => next && go(next.id),
            },
          ]}
        />
        {chgN > 0 && (
          <ButtonGroup
            className="chg-group"
            ariaLabel={W.changedLines}
            options={[
              {
                key: 'prev', round: true, title: W.prevChange, ariaLabel: W.prevChange,
                label: <ChevronLeft size={16} strokeWidth={2} />, onClick: () => engine.jumpChanged(-1),
              },
              {
                key: 'now', wide: true, title: W.changedLines,
                text: chgCur >= 0 ? `${clock(snap.changedTimes[chgCur])} ${chgCur + 1}/${chgN}` : W.changesShort(chgN),
                onClick: () => { if (chgCur >= 0) engine.gotoChanged(snap.changedIds[chgCur]) },
              },
              {
                key: 'next', round: true, title: W.nextChange, ariaLabel: W.nextChange,
                label: <ChevronRight size={16} strokeWidth={2} />, onClick: () => engine.jumpChanged(1),
              },
            ]}
          />
        )}
        {fixes && fixes.total > 0 && (
          <ButtonGroup
            className="fix-group"
            ariaLabel={W.fixes}
            options={[
              { key: 'prev', round: true, title: W.prevFix, ariaLabel: W.prevFix, label: <ChevronLeft size={16} strokeWidth={2} />, onClick: fixes.onPrev },
              {
                key: 'now', wide: true, title: W.fixes,
                text: fixes.index >= 0 ? W.fixN(fixes.index + 1, fixes.total) : `${W.fixes} ${fixes.total}`,
                onClick: fixes.onShow,
              },
              { key: 'next', round: true, title: W.nextFix, ariaLabel: W.nextFix, label: <ChevronRight size={16} strokeWidth={2} />, onClick: fixes.onNext },
            ]}
          />
        )}
        <ButtonGroup
          className="lock-group"
          ariaLabel={W.locked}
          options={[
            {
              key: 'locked', text: lock === 'locked' ? W.locked : W.lockIt, active: lock === 'locked',
              disabled: READ_ONLY || lock === 'locked', title: W.locked,
              onClick: () => { if (!READ_ONLY && lock !== 'locked') onLock('locked') },
            },
            {
              key: 'notyet', text: W.notYet, active: lock === 'not yet',
              disabled: READ_ONLY || lock === 'not yet',
              onClick: () => { if (!READ_ONLY && lock !== 'not yet') onLock('not yet') },
            },
          ]}
        />
        {!snap.filmMode && script.shots.length > 0 && (
          <button
            className={`iconbtn${snap.dirOn ? ' on' : ''}`}
            type="button"
            title={W.legends}
            aria-label={W.legends}
            aria-pressed={snap.dirOn}
            onClick={() => engine.toggleDir()}
          >
            <Captions size={18} strokeWidth={2} />
          </button>
        )}
        <button
          className="iconbtn"
          title={W.notesPanel}
          aria-label={W.notesPanel}
          aria-pressed={sideOpen}
          aria-expanded={sideOpen}
          onClick={onToggleSide}
        >
          <PanelRight size={18} strokeWidth={2} />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="iconbtn" title={W.menu} aria-label={W.menu}><MoreHorizontal size={18} strokeWidth={2} /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="menu-content">
            <DropdownMenuItem
              title={W.playAllTitle}
              onClick={startAll}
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
            <DropdownMenuItem onClick={onWho}>
              {W.who}{author() ? `: ${author()}` : ''}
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
                          cancelPlayAll()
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
