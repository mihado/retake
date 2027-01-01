import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getListData, getMap } from '../api'
import { bringBackItem } from '../data'
import { allowNew, attachUrl, BASE, cfg, oldPageHref, smallUrl, thumbUrl, reviewUrl } from '../config'
import { W, UI_LANG } from '../i18n'
import { clock } from '../engine/timing'
import type { ListAsk, ListData, ListItem, SceneInfo } from '../types'
import { cancelPlayAll, startPlayAll } from '../playall'
import { OfflineLine } from '../components/OfflineLine'
import { OldRedirect } from './ScenePage'

const TO_LOOK = /a picture to look at,\s*no answer needed/i
const isToLook = (r: ListItem) => TO_LOOK.test(r.text || '')
const lookDescription = (r: ListItem) => (r.text || '').replace(/^a picture to look at,\s*no answer needed:\s*/i, '')

function sceneLabelFor(o: { id?: string; title?: string; text?: string; page?: string; pic?: string | null; of?: string | null; shot?: string | null } | null | undefined) {
  if (!o) return ''
  const sid = o.id || o.page || ''
  const m0 = String(sid).match(/^(?:scene-)?(S\d+[a-z]?)\b/i) || String(o.page || '').match(/^scene-(s\d+[a-z]?)\b/i)
  if (m0) return m0[1].toUpperCase()
  const text = [o.title, o.text, o.pic, o.of, o.shot].filter(Boolean).join(' ')
  const m = text.match(/\bS(\d+[a-z]?)[-\s]/i)
  return m ? `S${m[1].toUpperCase()}` : ''
}

function askTitle(a: ListAsk) {
  const generic = (c: string) => /^(yes|no|yeah|nope|good|almost|not yet|not|maybe|done|ok|a|b|c|d|1|2|3|sim|não|bom|quase|ainda não|feito)$/i.test(String(c).trim())
  const ch = (a.choices || []).map((x) => String(x).trim()).filter(Boolean)
  if (ch.length >= 2 && !ch.slice(0, 2).some(generic) && ch[0].length + ch[1].length <= 62) {
    const t = `${ch[0]} or ${ch[1]}`
    return t.charAt(0).toUpperCase() + t.slice(1)
  }
  const q = String(a.question || a.title || '').replace(/\s+/g, ' ').trim()
  const first = q.split(/(?<=[.?!])\s/)[0] || q
  return first.length > 80 ? `${first.slice(0, 77).trimEnd()}…` : first
}

type Media = { kind: 'img' | 'bg' | 'video'; src: string; poster?: string; ph?: string; alt?: string }

function itemMedia(row: ListItem, mediaRow?: ListItem): Media | null {
  const r = mediaRow || row
  const ph = sceneLabelFor(r) || sceneLabelFor(row)
  if (r.picture) return { kind: 'img', src: r.small ? smallUrl(r.small) : reviewUrl(r.picture), ph, alt: row.title || '' }
  if (r.kind === 'film' || row.kind === 'film') {
    if (row.thumb && row.version != null) return { kind: 'img', src: thumbUrl(row.id, row.version), ph, alt: row.title || '' }
    return row.version != null ? { kind: 'video', src: `${BASE}/media/${row.id}/${row.version}`, ph, alt: row.title || '' } : null
  }
  if (r.small) return { kind: 'img', src: smallUrl(r.small), ph, alt: row.title || '' }
  if (row.picture) return { kind: 'img', src: reviewUrl(row.picture), ph, alt: row.title || '' }
  if (row.thumb && row.version != null) return { kind: 'bg', src: thumbUrl(row.id, row.version), ph }
  if (row.kind === 'picture' && row.version != null) return { kind: 'img', src: `${BASE}/media/${row.id}/${row.version}`, ph, alt: row.title || '' }
  return null
}

function askMedia(a: ListAsk): Media | null {
  const atts = a.attach || []
  const pic = atts.find((x) => x.kind === 'picture')
  if (pic?.file) return { kind: 'img', src: attachUrl(a.id, pic.file), ph: sceneLabelFor(a) }
  const film = atts.find((x) => x.kind === 'film')
  if (film?.file) return { kind: 'video', src: attachUrl(a.id, film.file), ph: sceneLabelFor(a) }
  if (a.picture) return { kind: 'img', src: a.small ? smallUrl(a.small) : reviewUrl(a.picture), ph: sceneLabelFor(a) }
  if (a.thumb && a.version != null) return { kind: 'bg', src: thumbUrl(a.id, a.version), ph: sceneLabelFor(a) }
  return null
}

function MediaBox({ m }: { m: Media | null }) {
  if (!m) return <div className="th placeholder" aria-hidden="true" />
  if (m.kind === 'bg') return <div className="th bg" style={{ backgroundImage: `url("${encodeURI(m.src)}")` }} role="img" aria-label={m.alt || ''}>{m.ph ? <span className="ph">{m.ph}</span> : null}</div>
  if (m.kind === 'video') {
    return (
      <div className="th">
        {m.ph ? <span className="ph">{m.ph}</span> : null}
        <video muted playsInline preload="metadata" poster={m.poster} src={m.src} onClick={(e) => e.stopPropagation()} />
      </div>
    )
  }
  return <div className="th">{m.ph && !m.alt ? <span className="ph">{m.ph}</span> : null}<img src={m.src} alt={m.alt || ''} loading="lazy" decoding="async" /></div>
}

type NeedCard = {
  key: string
  kind: string
  id?: string
  href: string
  title: string
  text?: string
  meta?: string
  media: Media | null
}

function DiscardedSection({ rows, onDone }: { rows: ListItem[]; onDone: () => void }) {
  const [busy, setBusy] = useState('')
  if (!rows.length) return null
  return (
    <section className="home-discarded" aria-label={W.discardedN(rows.length)}>
      <div className="secthead"><h2 className="quiet-head">{W.discardedN(rows.length)}</h2></div>
      <div className="discardedlist">
        {rows.map((r) => (
          <div className="discardedrow" key={r.id} data-id={r.id}>
            <span className="discardedtitle">{r.title}</span>
            {r.discarded?.why ? <span className="gonewhy">{r.discarded.why}</span> : null}
            <button
              className="btn small" type="button" aria-label={`${W.bringBack} ${r.title}`} disabled={busy === r.id}
              onClick={async () => {
                setBusy(r.id)
                try { await bringBackItem('front', r.id); await onDone() } finally { setBusy('') }
              }}
            >{W.bringBack}</button>
          </div>
        ))}
      </div>
    </section>
  )
}

function FrontView({ data, scenes, map, onChanged }: { data: ListData; scenes: SceneInfo[]; map: { title: string; parts: { id: string; title: string; scenes: SceneInfo[] }[] } | null; onChanged: () => void }) {
  const rowsById = useMemo(() => {
    const m = new Map<string, ListItem>()
    for (const r of [...data.items, ...data.older, ...data.replaced, ...(data.discarded || []), ...(data.main ? [data.main] : [])]) m.set(r.id, r)
    return m
  }, [data])
  const items = (data.items || []).filter((r) => !/^sheet-/i.test(r.id))
  const older = (data.older || []).filter((r) => !/^sheet-/i.test(r.id))
  const asks = data.asks || []

  const lookItems = items.filter(isToLook)
  const lookIds = new Set(lookItems.map((r) => r.id))
  const cards: NeedCard[] = []
  const needIds = new Set<string>()
  const usedAsk = new Set<string>()
  for (const r of items) {
    if (isToLook(r)) continue
    if (r.kind === 'question' && !r.choices?.length) continue
    if (r.choices?.length && !r.answer) {
      needIds.add(r.id)
      cards.push({ key: `item:${r.id}`, kind: `row-i ${r.kind || ''}`, id: r.id, href: `#/${r.id}`, title: r.title, text: r.text, meta: r.version ? `v${r.version}` : '', media: itemMedia(r, r) })
    }
    for (const q of r.questions || []) {
      const old = rowsById.get(q.id)
      if (!old || !old.choices?.length || old.answer) continue
      needIds.add(old.id)
      cards.push({ key: `q:${old.id}`, kind: `row-i ${old.kind || 'question'}`, id: old.id, href: `#/${old.id}`, title: old.title, text: old.text, meta: old.version ? `v${old.version}` : '', media: itemMedia(old, r) })
    }
  }
  for (const a of asks) {
    if (a.id === 'script-part-2' && (a.note === 46 || a.note === 47)) continue
    const k = `${a.id}#${a.note}.${a.reply}`
    if (usedAsk.has(k)) continue
    usedAsk.add(k)
    const meta = !a.page && (a.kind === 'film' || a.kind === 'sound') && a.t != null ? clock(a.t) : ''
    cards.push({
      key: `ask:${k}`, kind: `ask-i ${a.kind || ''}`, href: a.page ? `#/${a.page}/note/${a.note}` : `#/${a.id}/note/${a.note}`,
      title: askTitle(a), text: a.question, meta, media: askMedia(a),
    })
  }

  const storyQuestions = items.filter((r) => r.kind === 'question' && !r.choices?.length && !r.answer && !isToLook(r))
  const questionIds = new Set(storyQuestions.map((r) => r.id))
  const done = items.filter((r) => r.answer && !r.questions && !isToLook(r) && r.kind !== 'question')
  const doneIds = new Set(done.map((r) => r.id))
  const rest = items.filter((r) => r.kind !== 'question' && !isToLook(r) && !needIds.has(r.id) && !doneIds.has(r.id))
  const main = data.main || null
  const discarded = (data.discarded || []).filter((r) => !/^sheet-/i.test(r.id))
  const olderCount = rest.length + done.length + older.length + (main ? 1 : 0)

  const go = (href: string) => { cancelPlayAll(); location.hash = href }
  const playAll = () => { startPlayAll(scenes.map((sc) => ({ id: sc.id, films: sc.films || [] }))) }

  const rowContent = (r: ListItem) => (
    <>
      <b className="oldtitle">{r.title}</b>
      {r.text ? <span className="oldtext">{r.text}</span> : null}
      <span className="oldmeta">
        {r.kind ? <span>{r.kind}</span> : null}
        {r.version ? <span>v{r.version}</span> : null}
        {r.open ? <span>{W.openN(r.open)}</span> : null}
        {r.fixed ? <span>{W.toCheck(r.fixed)}</span> : null}
        {r.seen === false && r.kind !== 'question' ? <span className="new">{W.isNew}</span> : null}
      </span>
    </>
  )

  return (
    <div className="home-page">
      <header className="top home-top">
        <div className="home-title">{map?.title || data.film?.title || cfg.title || 'Retake'}</div>
        <span style={{ flex: 1 }} />
        <a className="home-link" href="#/sheets" onClick={() => cancelPlayAll()}>{W.shotSheets}</a>
        <a className="home-link" href={oldPageHref('#/')}>{W.oldPage}</a>
      </header>
      <OfflineLine />
      <main className="home-main">
        <section className="home-scenes" aria-label={W.scenes}>
          <div className="secthead">
            <h2>{W.scenes}</h2>
            <span className="lockcount">{W.lockedCount(scenes.filter((s) => s.lock === 'locked').length, scenes.length)}</span>
            <button className="btn primary home-playall" type="button" onClick={playAll} disabled={!scenes.length}>▶ {W.playAllTop}</button>
          </div>
          <div className="scene-grid">
            {scenes.map((sc) => {
              const sid = `scene-${String(sc.id).toLowerCase()}`
              const locked = sc.lock === 'locked'
              const src = sc.small ? smallUrl(sc.small) : sc.first ? `${BASE}/shot/${sid}/1/${encodeURIComponent(sc.first)}` : ''
              return (
                <a
                  key={sc.id}
                  className={`scene-card${locked ? ' locked' : ''}`}
                  href={`#/${sid}`}
                  onClick={() => cancelPlayAll()}
                  data-scene={sc.id}
                >
                  <div className="sc-thumb">
                    {src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <span className="sc-ph">{sc.id}</span>}
                  </div>
                  <div className="sc-meta">
                    <b className="sc-name">{sc.id} · {sc.title}</b>
                    <span className="sc-len">{sc.secs ? clock(sc.secs) : ''}</span>
                    <span className="sc-tags">
                      {locked ? <span className="sc-tag locked">{W.locked}</span> : null}
                      {sc.lock === 'not yet' ? <span className="sc-tag notyet">{W.notYet}</span> : null}
                      {!sc.seen ? <span className="sc-tag new">{W.isNew}</span> : null}
                    </span>
                  </div>
                </a>
              )
            })}
          </div>
        </section>

        {cards.length > 0 && (
          <section className="home-needs" aria-label={W.needsHead}>
            <div className="secthead"><h2>{W.needsHead}</h2></div>
            <div className="needcards">
              {cards.map((c) => (
                <div
                  key={c.key}
                  className={`needcard ${c.kind}`}
                  role="link"
                  tabIndex={0}
                  data-id={c.id || ''}
                  onClick={() => go(c.href)}
                  onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); go(c.href) } }}
                >
                  <MediaBox m={c.media} />
                  <div className="b">
                    <span className="ti needtitle">{c.title}</span>
                    {c.text ? <div className="li">{c.text}</div> : null}
                    {c.meta ? <div className="me">{c.meta}</div> : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {lookItems.length > 0 && (
          <section className="home-look" aria-label={W.toLookAt}>
            <div className="secthead"><h2 className="quiet-head">{W.toLookAt}</h2></div>
            <div className="looklist">
              {lookItems.map((r) => {
                const m = itemMedia(r, r)
                const src = m && m.kind !== 'video' ? m.src : ''
                return (
                  <div
                    key={r.id}
                    className="lookrow"
                    role="link"
                    tabIndex={0}
                    data-id={r.id}
                    onClick={() => go(`#/${r.id}`)}
                    onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); go(`#/${r.id}`) } }}
                  >
                    <span className="lookth">{src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <span className="ph">{sceneLabelFor(r)}</span>}</span>
                    <span className="lookbody">
                      <b>{r.title}</b>
                      <small>{lookDescription(r)}</small>
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {storyQuestions.length > 0 && (
          <section className="home-questions" aria-label={W.storyQuestions}>
            <div className="secthead"><h2 className="quiet-head">{W.storyQuestions}</h2></div>
            <div className="qlist">
              {storyQuestions.map((r) => (
                <div key={r.id} className="storyq"><b>{r.title}</b>{r.text ? <span>{r.text}</span> : null}</div>
              ))}
            </div>
          </section>
        )}

        <DiscardedSection rows={discarded} onDone={onChanged} />

        <details className="home-older">
          <summary>{W.olderN(olderCount)}</summary>
          <div className="olderbody">
            {main ? (
              <div className="oldrow" role="link" tabIndex={0} data-id={main.id} onClick={() => go(`#/${main.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') go(`#/${main.id}`) }}>
                {rowContent(main)}
              </div>
            ) : null}
            {rest.map((r) => (
              <div key={r.id} className="oldrow" role="link" tabIndex={0} data-id={r.id} onClick={() => go(`#/${r.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') go(`#/${r.id}`) }}>
                {rowContent(r)}
              </div>
            ))}
            {done.length > 0 && <h3 className="oldsub">{W.answered}</h3>}
            {done.map((r) => (
              <div key={r.id} className="oldrow done" role="link" tabIndex={0} data-id={r.id} onClick={() => go(`#/${r.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') go(`#/${r.id}`) }}>
                <b className="oldtitle">{r.title}</b>
                <span className="oldchoice">{r.answer?.choice || ''}{r.answer?.taken ? ' ✓' : ''}</span>
              </div>
            ))}
            {older.length > 0 && <h3 className="oldsub">{W.olderN(older.length)}</h3>}
            {older.map((r) => (
              <div
                key={r.id}
                className={`oldrow${r.kind === 'question' ? ' q' : ''}`}
                role={r.kind === 'question' ? undefined : 'link'}
                tabIndex={r.kind === 'question' ? undefined : 0}
                data-id={r.id}
                onClick={() => { if (r.kind !== 'question') go(`#/${r.id}`) }}
                onKeyDown={(e) => { if (e.key === 'Enter' && r.kind !== 'question') go(`#/${r.id}`) }}
              >
                {rowContent(r)}
              </div>
            ))}
          </div>
        </details>
      </main>
    </div>
  )
}

export function FrontPage() {
  const allowed = allowNew('front')
  useEffect(() => { document.documentElement.lang = UI_LANG === 'pt' ? 'pt-BR' : 'en' }, [])
  const listQ = useQuery({ queryKey: ['list'], queryFn: getListData, staleTime: 0, refetchInterval: 10_000 })
  const mapQ = useQuery({ queryKey: ['map'], queryFn: getMap, staleTime: 20_000 })
  useEffect(() => {
    document.title = `${W.scenes} · Retake`
  }, [])
  if (!allowed) return <OldRedirect />
  if (!listQ.data) return <div className="loading">{W.loading}<OfflineLine /></div>
  const data = listQ.data
  const scenes = (data.film?.parts || []).flatMap((p) => p.scenes || [])
  return <FrontView data={data} scenes={scenes} map={mapQ.data || null} onChanged={() => { listQ.refetch().catch(() => {}) }} />
}
