import { diffWords } from 'diff'
import { useState } from 'react'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { Line, Note, SceneScript, Verdict, Wording } from '../types'
import { W } from '../i18n'
import { scriptPreviewUrl } from '../config'
import * as T from '../engine/timing'

type Props = {
  script: SceneScript
  vid: string
  snap: EngineSnap
  engine: SceneEngine
  notes: Note[]
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  agent: string
  onSelectLine: (id: string) => void
  onOpenNote: (n: Note) => void
}

const NOTE_COL = (n: Note) => ({ open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' } as Record<string, string>)[n.status || ''] || '#2F6BFF'
const short = (t: string, n = 5) => {
  const w = t.replace(/\s+/g, ' ').trim().split(' ')
  return w.length > n ? `${w.slice(0, n).join(' ')}…` : w.join(' ')
}

function languageMark(x: Line, translation?: string) {
  if (!translation) return null
  if (x.translation === 'older') return <> <small className="langmark">{W.oldEnglish}</small></>
  if (x.translation === 'missing') return <> <small className="langmark">{W.missingEnglish}</small></>
  return null
}

function LineWords({ x, verdicts, wording, translation, scriptLang }: { x: Line; verdicts: Record<string, Verdict>; wording: Record<string, Wording>; translation?: string; scriptLang: string }) {
  const v = verdicts[x.id]?.verdict
  const mine = T.mineNow(x, wording)
  if (mine) return <p className="words" lang={scriptLang}>{mine}{languageMark(x, translation)}</p>
  if (!x.parts?.length || v) {
    return (
      <p className="words" lang={x.translation === 'missing' ? 'vi' : scriptLang}>
        {v === 'old' ? T.oldWords(x) : x.text || ''}
        {languageMark(x, translation)}
      </p>
    )
  }
  // words before and now come from jsdiff (PARTS.md)
  const diff = diffWords(T.oldWords(x), x.text || '')
  return (
    <p className="words" lang={scriptLang}>
      {diff.map((part, i) => {
        if (part.added) return <ins key={i}>{part.value}</ins>
        if (part.removed) return <del key={i}>{part.value}</del>
        return <span key={i}>{part.value}</span>
      })}
      {languageMark(x, translation)}
    </p>
  )
}

function ScriptLine({ x, idx, isChanged, opened, who, notes, verdicts, wording, translation, scriptLang, onSelect, onOpenNote }: {
  x: Line
  idx: number
  isChanged: boolean
  opened: boolean
  who: string
  notes: Note[]
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  translation?: string
  scriptLang: string
  onSelect: () => void
  onOpenNote: (n: Note) => void
}) {
  const [diff, setDiff] = useState(false)
  const now = T.nowText(x, wording, verdicts, translation)
  const oldText = x.parts?.filter((p) => p[0] === '-').map((p) => p[1]).join(' ') || (x.earlier?.at(-1)?.was ?? '')

  return (
    <div
      className={`bsline ${x.kind || ''}${opened ? ' opened' : ''}${isChanged ? ' news' : ''}`}
      data-id={x.id}
      data-idx={idx}
      onClick={(e) => {
        e.stopPropagation()
        if (window.getSelection()?.toString()) return
        onSelect()
      }}
    >
      {who && <span className="swho">{who}</span>}
      {x.kind === 'pause' ? (
        <span className="bspause">{W.pause} {Math.round((+(x.secs || 1.5)) * 10) / 10} s</span>
      ) : x.kind === 'cut' ? (
        <del className="gone">{T.oldWords(x)}</del>
      ) : isChanged ? (
        <p className="words" lang={scriptLang}>{now}{languageMark(x, translation)}</p>
      ) : (
        <LineWords x={x} verdicts={verdicts} wording={wording} translation={translation} scriptLang={scriptLang} />
      )}
      {isChanged && (
        <button
          className="chgmark"
          type="button"
          title={W.changedLineTitle}
          aria-label={W.changedLineTitle}
          onClick={(e) => { e.stopPropagation(); setDiff((v) => !v) }}
        >•</button>
      )}
      {isChanged && diff && (
        <div className="chgdiff" onClick={(e) => e.stopPropagation()}>
          {oldText && <p><b>{W.before}</b> {oldText}</p>}
          <p><b>{W.now}</b> {now}</p>
          {x.why && <p className="whyline">{x.why}</p>}
        </div>
      )}
      {notes.length > 0 && (
        <span className="bsdots" style={{ display: 'inline-flex', gap: 3, marginLeft: 6, verticalAlign: 'middle' }}>
          {notes.slice(-4).map((n) => (
            <span
              key={n.id}
              className="bdot"
              style={{ width: 8, height: 8, borderRadius: '50%', display: 'inline-block', background: NOTE_COL(n), cursor: 'pointer' }}
              title={`${n.author || ''}: ${short(n.text || '')}`}
              onClick={(e) => { e.stopPropagation(); onOpenNote(n) }}
            />
          ))}
        </span>
      )}
    </div>
  )
}

export function ScriptRows({ script, vid, snap, engine, notes, verdicts, wording, agent, onSelectLine, onOpenNote }: Props) {
  const lineIndex = new Map(script.lines.map((x, i) => [String(x.id), i]))
  const lineStart = new Map<string, string>()
  for (const sh of script.shots) {
    for (const id of sh.lines || []) {
      if (!lineStart.has(String(id))) lineStart.set(String(id), String(sh.id))
    }
  }
  const narrator = script.lines.some((y) => y.kind === 'say' && !y.speaker) ? '' : script.lines.find((y) => y.speaker)?.speaker
  const speakerOf = (x: Line, idx: number) => {
    if (x.kind !== 'say' || !x.speaker || x.speaker === narrator) return ''
    const before = script.lines.slice(0, idx).reverse().find((y) => y.kind === 'say')
    return before?.speaker === x.speaker ? '' : x.speaker
  }
  const s = script.scene
  const spokenLines = script.lines.filter((x) => x.kind === 'say').length
  const englishLines = script.lines.filter((x) => x.kind === 'say' && x.translation !== 'missing').length
  const notesByLine = new Map<string, Note[]>()
  const notesByShot = new Map<string, Note[]>()
  for (const n of notes) {
    if (n.line_id != null) {
      const k = String(n.line_id)
      if (!notesByLine.has(k)) notesByLine.set(k, [])
      notesByLine.get(k)!.push(n)
    } else if (n.shot != null) {
      const k = String(n.shot)
      if (!notesByShot.has(k)) notesByShot.set(k, [])
      notesByShot.get(k)!.push(n)
    }
  }

  return (
    <div className="bslist">
      <div className="bslisthead">
        <span>{s?.shots ? W.sceneSum(s.shots, s.drawn || 0, s.lines || 0) : W.noPictures(s?.lines || script.lines.length)}</span>
        {script.translation && !snap.filmMode && englishLines < spokenLines && (
          <span className="langcov" title={W.coverageHint}>{W.linesWithEnglish(englishLines, spokenLines)}</span>
        )}
        {(script.boards?.length || 0) > 1 && (
          <div className="bsboardtabs">
            {script.boards!.map((b, i) => (
              <button key={b.id} className={`btn small${i === 0 ? ' on' : ''}`} type="button">{b.id} · {b.title}</button>
            ))}
          </div>
        )}
      </div>
      {script.shots.map((sh, i) => {
        const active = String(sh.id) === snap.activeShot
        const tok = (sh.cleans?.length ? sh.cleans[0] : '') || (sh.images || [])[0] || ''
        const secs = Math.round((+(sh.secs || 0)) * 10) / 10
        const list = (sh.lines || [])
          .map((id) => T.lineOf(script, id))
          .filter((x): x is Line => !!x && (!lineStart.get(String(x.id)) || lineStart.get(String(x.id)) === String(sh.id)))
          .sort((a, b) => (lineIndex.get(String(a.id)) ?? 1e9) - (lineIndex.get(String(b.id)) ?? 1e9))
        const shotNotes = notesByShot.get(String(sh.id)) || []
        return (
          <div
            key={sh.id}
            className={`bsrow${active ? ' on' : ''}`}
            data-shot={sh.id}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('.bsline,button,a')) return
              if (window.getSelection()?.toString()) return
              engine.selectShot(String(sh.id))
              engine.openLine(null)
            }}
          >
            <div className="bsrow-h">
              <span className="bsnum">{sh.num ?? (i + 1)}</span>
              <span className="bssecs">{secs.toFixed(1)} s</span>
              {shotNotes.length > 0 && (
                <span className="bsdots" style={{ display: 'inline-flex', gap: 3 }}>
                  {shotNotes.slice(-3).map((n) => (
                    <span
                      key={n.id}
                      className="bdot"
                      style={{ width: 8, height: 8, borderRadius: '50%', display: 'inline-block', background: NOTE_COL(n), cursor: 'pointer' }}
                      title={`${n.author || ''}: ${short(n.text || '')}`}
                      onClick={(e) => { e.stopPropagation(); onOpenNote(n) }}
                    />
                  ))}
                </span>
              )}
            </div>
            <div className={`bspic${sh.gap || !tok ? ' gap' : ''}`}>
              {sh.gap || !tok ? W.noPicture : (
                <img
                  alt=""
                  loading="lazy"
                  decoding="async"
                  src={scriptPreviewUrl(vid, tok, script.previews?.[tok])}
                />
              )}
            </div>
            <div className="bslines">
              {list.length === 0 ? (
                !sh.gap && <p className="nowords">{W.noWords(secs.toFixed(1))}</p>
              ) : list.map((x) => {
                const idx = lineIndex.get(String(x.id)) ?? 0
                const isChanged = T.changedByUs(x, verdicts, agent)
                return (
                  <ScriptLine
                    key={x.id}
                    x={x}
                    idx={idx}
                    isChanged={isChanged}
                    opened={snap.openLineId === x.id}
                    who={speakerOf(x, idx)}
                    notes={notesByLine.get(String(x.id)) || []}
                    verdicts={verdicts}
                    wording={wording}
                    translation={script.translation}
                    scriptLang={script.lang === 'en' ? 'en' : 'vi'}
                    onSelect={() => onSelectLine(x.id)}
                    onOpenNote={onOpenNote}
                  />
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

