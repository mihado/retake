import { useEffect, useRef, useState } from 'react'
import { Captions } from 'lucide-react'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { SceneScript } from '../types'
import { W } from '../i18n'
import { drawStrokesToCanvas, type DrawTool, type Shape } from '../drawing'

type Props = {
  engine: SceneEngine
  snap: EngineSnap
  script: SceneScript
  onHelp: () => void
  tool: DrawTool
  color: string
  strokes: Shape[]
  savedStrokes?: Shape[]
  onStrokes: (s: Shape[]) => void
  onStartDrawing: () => void
  canDraw?: boolean
}

export function StageArea({ engine, snap, script, onHelp, tool, color, strokes, savedStrokes = [], onStrokes, onStartDrawing, canDraw = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const clipRef = useRef<HTMLVideoElement | null>(null)
  const filmRef = useRef<HTMLVideoElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const timeRef = useRef<HTMLSpanElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const drawRef = useRef<HTMLCanvasElement | null>(null)
  const downRef = useRef<{ x: number; y: number; moved: boolean; stroke: Shape | null; id: number } | null>(null)
  const [quietOpen, setQuietOpen] = useState(false)
  const strokesRef = useRef(strokes)
  strokesRef.current = strokes
  const savedRef = useRef(savedStrokes)
  savedRef.current = savedStrokes

  useEffect(() => {
    if (!canvasRef.current || !imgRef.current || !clipRef.current || !filmRef.current || !svgRef.current || !timeRef.current || !stageRef.current) return
    engine.attach({
      canvas: canvasRef.current,
      img: imgRef.current,
      clip: clipRef.current,
      film: filmRef.current,
      svg: svgRef.current,
      timeNow: timeRef.current,
      stage: stageRef.current,
    })
    return () => { engine.destroy() }
  }, [engine])

  // the drawing layer over the picture (outside React's picture: redrawn when strokes or picture change);
  // a selected note's saved drawing is painted under the draft, on the board and on the film
  useEffect(() => {
    const c = drawRef.current
    if (!c) return
    drawStrokesToCanvas(c, [...savedStrokes, ...strokes])
  }, [strokes, savedStrokes, snap.shownToken, snap.filmMode, snap.activeShot, snap.filmRow])
  useEffect(() => {
    const onResize = () => { if (drawRef.current) drawStrokesToCanvas(drawRef.current, [...savedRef.current, ...strokesRef.current]) }
    window.addEventListener('resize', onResize)
    const id = window.setInterval(onResize, 1000)
    return () => { window.removeEventListener('resize', onResize); window.clearInterval(id) }
  }, [])

  const pointAt = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect()
    return [
      +Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))).toFixed(4),
      +Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))).toFixed(4),
    ] as [number, number]
  }
  const preview = (all: Shape[]) => {
    if (drawRef.current) drawStrokesToCanvas(drawRef.current, [...savedRef.current, ...all])
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const stage = stageRef.current
    if (!stage) return
    if (snap.playing) {
      // a tap on the picture while it plays stops it; nothing is drawn
      engine.pause()
      downRef.current = null
      return
    }
    if (!canDraw) {
      engine.play()
      return
    }
    try { stage.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    const p = pointAt(e)
    const stroke: Shape = tool === 'pen'
      ? { type: 'pen', color, pts: [p] }
      : { type: tool, color, a: p, b: p }
    downRef.current = { x: e.clientX, y: e.clientY, moved: false, stroke, id: e.pointerId }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = downRef.current
    if (!d || !d.stroke) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) {
      d.moved = true
      onStartDrawing()      // a drawing belongs to the picture: the line selection is let go
      engine.pause()
    }
    if (!d.moved) return
    const p = pointAt(e)
    if (d.stroke.type === 'pen') {
      const last = d.stroke.pts[d.stroke.pts.length - 1]
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.004) d.stroke.pts.push(p)
    } else {
      d.stroke.b = p
    }
    preview([...strokesRef.current, d.stroke])
  }

  const finish = (e: React.PointerEvent) => {
    const d = downRef.current
    downRef.current = null
    const stage = stageRef.current
    if (stage) { try { stage.releasePointerCapture(e.pointerId) } catch { /* ignore */ } }
    if (!d) return
    if (!d.moved) {
      // a click on the picture while stopped starts playing
      preview(strokesRef.current)
      engine.play()
      return
    }
    const s = d.stroke
    if (s) {
      const ok = s.type === 'pen' ? s.pts.length >= 2 : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.01
      if (ok) onStrokes([...strokesRef.current, s])
      else preview(strokesRef.current)
    }
  }

  const cancel = (e: React.PointerEvent) => {
    downRef.current = null
    try { stageRef.current?.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
    preview(strokesRef.current)
  }

  const shot = script.shots.find((s) => String(s.id) === snap.activeShot) || null
  const showQuiet = !!shot && !snap.filmMode
  const cam = shot?.camera || {}
  const camTxt = [shot?.angle, shot?.lens, cam.move && cam.move !== 'hold' ? cam.move : ''].filter(Boolean).join(' · ')
  const quietText = shot ? [shot.size, camTxt || cam.move || '', shot.staging].filter(Boolean).join(' · ') : ''
  const scene = script.scene
  const ratio = scene?.view ? `${scene.view.w} / ${scene.view.h}` : '1280 / 582'
  const barRatio = snap.filmMode ? '16 / 9' : ratio

  return (
    <div className="bstick">
      <div className="bstageWrap" style={{ ['--ratio' as string]: snap.filmMode ? '1.7778' : String((scene?.view?.w || 1280) / (scene?.view?.h || 582)) }}>
        <div
          ref={stageRef}
          className={`bstage${!snap.playing && !snap.filmMode ? ' paused' : ''}${snap.filmMode ? ' film' : ''}`}
          aria-label={snap.filmMode ? W.reel : W.picture}
          style={{ ['--bar' as string]: barRatio, cursor: snap.playing || !canDraw ? 'pointer' : 'crosshair' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={cancel}
        >
          <img ref={imgRef} className="bpic" alt="" draggable={false} hidden />
          <video ref={clipRef} muted playsInline preload="none" hidden />
          <video ref={filmRef} playsInline preload="metadata" hidden={!snap.filmMode} />
          <canvas ref={drawRef} className="bdraw" aria-hidden="true" />
          <svg ref={svgRef} className="bdir" aria-hidden="true" />
          {!snap.filmMode && script.shots.length > 0 && (
            <button
              className={`iconbtn stage-legends${snap.dirOn ? ' on' : ''}`}
              type="button"
              title={W.legends}
              aria-label={W.legends}
              aria-pressed={snap.dirOn}
              onClick={() => engine.toggleDir()}
            >
              <Captions size={18} strokeWidth={2} />
            </button>
          )}
          {!snap.shownToken && !snap.clipReady && !snap.filmMode && (
            <span className="bnone">{W.noPicture}</span>
          )}
        </div>
      </div>
      <div className="bbar">
        <button
          className="play"
          type="button"
          title={W.playPause}
          aria-label={W.playPause}
          aria-pressed={snap.playing}
          onClick={(e) => { e.stopPropagation(); engine.toggle() }}
        >
          <svg className="i-play" viewBox="0 0 16 16"><path d="M4 2.2v11.6L13.6 8z" /></svg>
          <svg className="i-pause" viewBox="0 0 16 16"><path d="M3.5 2h3.2v12H3.5zM9.3 2h3.2v12H9.3z" /></svg>
        </button>
        <select
          className="speed"
          title={W.speed}
          aria-label={W.speed}
          value={String(snap.rate)}
          onChange={(e) => engine.setRate(+e.target.value)}
        >
          {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
        </select>
        <div className="bwavewrap">
          <canvas ref={canvasRef} role="img" aria-label={W.timeline} />
        </div>
        <div className="tc"><span ref={timeRef}>0:00 / 0:00</span></div>
        {snap.filmMode && (
          <button
            className="fullscreen-btn"
            type="button"
            title={W.fullScreen}
            aria-label={W.fullScreen}
            onClick={(e) => { e.stopPropagation(); (stageRef.current?.parentElement || stageRef.current)?.requestFullscreen?.() }}
          >⛶</button>
        )}
      </div>
      {showQuiet && shot && (
        <>
          <button
            className="bquiet"
            type="button"
            title={shot.title || ''}
            onClick={() => setQuietOpen((v) => !v)}
          >{quietText}</button>
          {quietOpen && (
            <div className="bquietpanel" onClick={(e) => e.stopPropagation()}>
              {[
                [W.dirStaging, shot.staging],
                [W.dirActing, shot.acting],
                [W.dirRather, shot.rather],
                [W.dirWhy, shot.why],
                ['→', shot.into],
              ].filter(([, t]) => !!t).map(([label, text]) => (
                <div className="bqrow" key={label}><b>{label}</b><span>{text}</span></div>
              ))}
              {(shot.moves || []).map((m, i) => {
                if (!m) return null
                const dur = Math.max(0, (+(m.at?.[1] ?? 0)) - (+(m.at?.[0] ?? 0)))
                return (
                  <div className="bqmove" key={i}>
                    {`${W.startHere}${m.who ? ` · ${m.who}` : ''}${m.how ? ` — ${m.how}` : ''}${dur ? ` (${dur.toFixed(1)} s)` : ''}`}
                  </div>
                )
              })}
              <div className="bqbar">
                <button
                  className={`btn small${snap.dirOn ? ' on' : ''}`}
                  type="button"
                  aria-pressed={snap.dirOn}
                  onClick={() => { engine.toggleDir() }}
                >{W.dirNotes}</button>
                <button className="btn small" type="button" title="?" onClick={onHelp}>?</button>
              </div>
            </div>
          )}
        </>
      )}
      {(snap.making || snap.voiceNotice) ? <div className="bunder voicewait" role="status">{snap.making || snap.voiceNotice}</div> : null}
    </div>
  )
}
