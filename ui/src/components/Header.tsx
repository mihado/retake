import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, PanelRight, MoreHorizontal, ListVideo } from 'lucide-react'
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
  const hasFilm = !!(scene?.film || scene?.films?.length || here?.films?.length)
  const filmAvailable = !!scene?.film
  const filmNote = !filmAvailable && lang === 'eng'
    ? ((here?.films?.length || scene?.films?.length) ? W.filmInVi : W.noEnglishFilm)
    : ''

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

  useLayoutEffect(() => {
    if (!mapOpen) return
    const place = () => {
      const trig = snowRef.current, nav = mapRef.current
      if (!trig || !nav) return
      const r = trig.getBoundingClientRect()
      const vw = window.innerWidth, vh = window.innerHeight
      const width = Math.min(560, vw - 24)
      const left = Math.max(12, Math.min(r.left, Math.max(12, vw - width - 12)))
      const top = r.bottom + 6
      nav.style.left = `${left}px`
      nav.style.top = `${top}px`
      nav.style.right = 'auto'
      nav.style.maxHeight = `${Math.max(120, vh - top - 12)}px`
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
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
              ref: snowRef,
              onClick: () => setMapOpen((v) => !v),
            },
            {
              key: 'next', round: true, disabled: !next, title: W.nextScene, ariaLabel: W.nextScene,
              label: <ChevronRight size={16} strokeWidth={2} />, onClick: () => next && go(next.id),
            },
          ]}
        />
        {hasFilm && (
          <>
            <ButtonGroup
              className="view-group"
              attached
              ariaLabel={`${W.board} / ${W.reel}`}
              options={[
                {
                  key: 'board', text: W.board, active: !snap.filmMode, title: W.board,
                  onClick: () => {
                    const rawFilm = /^#\/[^/?]+\/film(?:[/?]|$)/.test(location.hash || '')
                    if (!snap.filmMode && !rawFilm) return
                    location.hash = `#/${vid}`
                  },
                },
                {
                  key: 'film', text: W.reel, active: filmAvailable && snap.filmMode,
                  title: filmAvailable ? W.reel : filmNote,
                  ariaLabel: filmAvailable ? W.reel : `${W.reel} — ${filmNote}`,
                  disabled: !filmAvailable,
                  onClick: () => { if (!filmAvailable || snap.filmMode) return; location.hash = `#/${vid}/film` },
                },
              ]}
            />
            {filmNote && <span className="film-note" title={filmNote}>{filmNote}</span>}
          </>
        )}
        {script.bilingual && (
          <select
            className="hdr-select lang-select"
            aria-label={W.language}
            title={W.language}
            value={lang}
            onChange={(e) => { const l = e.target.value as 'vie' | 'eng'; if (l !== lang) onLang(l) }}
          >
            {Object.entries(LANGS).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="bgbtn hdr-playall"
          title={W.playAllTitle}
          aria-label={W.playAll}
          onClick={startAll}
        >
          <ListVideo size={16} strokeWidth={2} />
          <span className="bgt hdr-playall-label">{W.playAll}</span>
        </button>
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
            {boardVersions.length > 1 && (
              <>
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
                <DropdownMenuSeparator />
              </>
            )}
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
