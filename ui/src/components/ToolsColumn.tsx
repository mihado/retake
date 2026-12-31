const TOOLS = [
  { id: 'pen', key: 'P', en: 'Pencil', pt: 'Caneta', svg: <path d="M4 20l1-4L16 5l3 3L8 19z" /> },
  { id: 'arrow', key: 'A', en: 'Arrow', pt: 'Seta', svg: <><path d="M5 19L19 5" /><path d="M10 5h9v9" /></> },
  { id: 'box', key: 'R', en: 'Box', pt: 'Caixa', svg: <rect x="4" y="6" width="16" height="12" rx="1" /> },
  { id: 'circle', key: 'E', en: 'Oval', pt: 'Oval', svg: <ellipse cx="12" cy="12" rx="8.5" ry="6.5" /> },
]
const COLORS = [
  { c: '#FF4D3A', en: 'Red', pt: 'Vermelho' },
  { c: '#FFD23F', en: 'Yellow', pt: 'Amarelo' },
  { c: '#3AD1FF', en: 'Blue', pt: 'Azul' },
]

export function ToolsColumn({ pt }: { pt: boolean }) {
  return (
    <aside className="toolcol" aria-label={pt ? 'Ferramentas de desenho' : 'Drawing tools'}>
      {TOOLS.map((t, i) => (
        <button
          key={t.id}
          className={`tcol-tb${i === 1 ? ' on' : ''}`}
          type="button"
          disabled
          title={`${pt ? t.pt : t.en} (${t.key})`}
          aria-label={`${pt ? t.pt : t.en} (${t.key})`}
          aria-pressed={i === 1}
        >
          <svg viewBox="0 0 24 24">{t.svg}</svg>
        </button>
      ))}
      <span className="tcol-sep" />
      {COLORS.map((c, i) => (
        <button
          key={c.c}
          className={`tcol-sw${i === 0 ? ' on' : ''}`}
          type="button"
          disabled
          style={{ ['--c' as string]: c.c } as React.CSSProperties}
          title={pt ? c.pt : c.en}
          aria-label={pt ? c.pt : c.en}
          aria-pressed={i === 0}
        />
      ))}
      <span className="tcol-sep" />
      <button
        className="tcol-tb tcol-undo"
        type="button"
        disabled
        title={pt ? 'Desfazer o último desenho (⌘Z)' : 'Undo last drawing (⌘Z)'}
        aria-label={pt ? 'Desfazer o último desenho (⌘Z)' : 'Undo last drawing (⌘Z)'}
      >
        <svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></svg>
      </button>
    </aside>
  )
}
