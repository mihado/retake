import { useEffect, useRef, useState } from 'react'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { SceneScript } from '../types'
import { W } from '../i18n'

type Props = {
  engine: SceneEngine
  snap: EngineSnap
  script: SceneScript
  onHelp: () => void
}

export function StageArea({ engine, snap, script, onHelp }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const clipRef = useRef<HTMLVideoElement | null>(null)
  const filmRef = useRef<HTMLVideoElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const timeRef = useRef<HTMLSpanElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [quietOpen, setQuietOpen] = useState(false)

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
          className="bstage"
          style={{ ['--bar' as string]: barRatio }}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button')) return
            engine.toggle()
          }}
        >
          <img ref={imgRef} className="bpic" alt="" draggable={false} hidden />
          <video ref={clipRef} muted playsInline preload="none" hidden />
          <video ref={filmRef} playsInline preload="metadata" hidden={!snap.filmMode} />
          <svg ref={svgRef} className="bdir" aria-hidden="true" />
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
          <canvas ref={canvasRef} />
        </div>
        <div className="bchanges">
          <button className="cbtn" type="button" title={W.prev} aria-label={W.prev} onClick={() => engine.jumpBar(-1)}>‹</button>
          <button className="cbtn" type="button" title={W.next} aria-label={W.next} onClick={() => engine.jumpBar(1)}>›</button>
        </div>
        <div className="tc"><span ref={timeRef}>0:00 / 0:00</span></div>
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
                  onClick={() => { engine.toggleDir(); }}
                >{W.dirNotes} (N)</button>
                <button className="btn small" type="button" title="?" onClick={onHelp}>?</button>
              </div>
            </div>
          )}
        </>
      )}
      {snap.voiceNotice ? <div className="bunder">{snap.voiceNotice}</div> : null}
    </div>
  )
}
